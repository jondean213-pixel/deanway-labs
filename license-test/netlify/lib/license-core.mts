// QuietOS license issuer core (draft v0.3, Hark for Roman's review, 2026-11-20). Not live; Jon approves before release.
// Pure logic, no network: canon/sign/verify, Stripe signature check, invoice -> key. Node's built-in crypto only (no npm deps).
// Runs on Netlify Functions (Node). The private signing key lives only in a Netlify environment variable.
// v0.3 key rotation: the store keeps the unsigned payload of every license; keys are signed on demand with the CURRENT
// signer {kid, seed}. Rotating = changing two env vars. Every claim/refresh after that hands out keys under the new kid.
import { createHash, createHmac, createPrivateKey, createPublicKey, sign as edSign, verify as edVerify, timingSafeEqual } from "node:crypto";
import plansFile from "../../plans.json" with { type: "json" };

export const PREFIX = "QOS1";
type Plan = { products: string[]; usd_month: number | null; stripe_price: string | null; feat: string[] };
export const PLANS = plansFile.plans as Record<string, Plan>;
export const PLAN_BY_PRICE: Record<string, string> = Object.fromEntries(
  Object.entries(PLANS).filter(([, p]) => p.stripe_price).map(([name, p]) => [p.stripe_price as string, name]),
);

export const b64u = (b: Buffer | Uint8Array) => Buffer.from(b).toString("base64url");
export const unb64u = (s: string) => Buffer.from(s, "base64url");

// Canonical JSON: sorted keys at every level, no spaces, ASCII only. Byte-identical to Python canon() (cross-check test).
export function canon(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return "{" + Object.keys(o).sort().map((k) => JSON.stringify(k) + ":" + canon(o[k])).join(",") + "}";
  }
  const s = JSON.stringify(v);
  if (/[^\x00-\x7f]/.test(s)) throw new Error("payload must be ASCII");
  return s;
}

// Raw 32-byte Ed25519 seed/public key (base64url) -> Node KeyObject, via fixed DER prefixes.
const PK8 = Buffer.from("302e020100300506032b657004220420", "hex");
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const privKey = (seedB64: string) => createPrivateKey({ key: Buffer.concat([PK8, unb64u(seedB64)]), format: "der", type: "pkcs8" });
const pubKey = (pkB64: string) => createPublicKey({ key: Buffer.concat([SPKI, unb64u(pkB64)]), format: "der", type: "spki" });

export type Signer = { kid: string; seed: string };
export type Keyring = Record<string, string>; // kid -> public key (base64url)

export function signKey(payload: Record<string, unknown>, signer: Signer): string {
  const body = Buffer.from(canon({ ...payload, kid: signer.kid }));
  return `${PREFIX}.${b64u(body)}.${b64u(edSign(null, body, privKey(signer.seed)))}`;
}

// Returns the payload if genuine under the keyring (kid read from the signed payload), else null.
export function verifyKey(key: string, ring: Keyring, revoked: string[] = []): Record<string, any> | null {
  const parts = key.trim().split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) return null;
  const body = unb64u(parts[1]);
  try {
    const p = JSON.parse(body.toString());
    const pk = ring[p?.kid];
    if (!pk || revoked.includes(p.kid)) return null;
    return edVerify(null, body, pubKey(pk), unb64u(parts[2])) ? p : null;
  } catch { return null; }
}

// Stripe webhook signature (same scheme as stripe.webhooks.constructEvent), 5-minute tolerance.
export function verifyStripeSignature(raw: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=", 2)).filter((p) => p.length === 2).map(([k, v]) => [k, v])) as Record<string, string>;
  const t = Number(parts.t);
  if (!t || Math.abs(nowSec - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${raw}`).digest();
  return header.split(",").filter((p) => p.startsWith("v1=")).some((p) => {
    const got = Buffer.from(p.slice(3), "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

// Reads the price id on an invoice line in both Stripe API shapes (Roman's point 5):
// older versions: line.price.id; newer (2025+): line.pricing.price_details.price.
export function linePriceId(line: any): string | null {
  return line?.price?.id ?? line?.pricing?.price_details?.price ?? line?.plan?.id ?? null;
}

export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export type IssueResult =
  | { status: "issued" | "already_issued"; key: string; invoice: string }
  | { status: "ignored" | "unknown_price"; detail: string };

// Store layout (Netlify Blobs "quietos-licenses"):
//   inv/<invoice id>       -> lid                       (one license per invoice, T13)
//   pl/<lid>               -> unsigned payload JSON     (the record of truth; never contains a kid)
//   latest/<sub>/<plan>    -> lid of the newest license (renewals, T14)
async function payloadFor(store: Store, lid: string): Promise<Record<string, any> | null> {
  const raw = await store.get(`pl/${lid}`);
  return raw ? JSON.parse(raw) : null;
}

// Key for an invoice, signed by the current signer. Used by the claim page.
export async function keyForInvoice(invoiceId: string, store: Store, signer: Signer): Promise<string | null> {
  const lid = await store.get(`inv/${invoiceId}`);
  const p = lid ? await payloadFor(store, lid) : null;
  return p ? signKey(p, signer) : null;
}

// invoice.paid is the only event acted on: it fires on the first payment and on every renewal.
// Failed payments and cancellations need no action: no new key arrives, so the key's 2-week fade runs on the device.
export async function handleInvoicePaid(event: any, store: Store, signer: Signer): Promise<IssueResult> {
  if (event?.type !== "invoice.paid") return { status: "ignored", detail: String(event?.type) };
  const inv = event.data.object;
  const line = (inv.lines?.data ?? []).find((l: any) => PLAN_BY_PRICE[linePriceId(l) ?? ""]);
  if (!line) return { status: "unknown_price", detail: (inv.lines?.data ?? []).map(linePriceId).join(",") };
  const plan = PLAN_BY_PRICE[linePriceId(line)!];

  // Idempotent (T13): one license per invoice; the payload is deterministic and Ed25519 is deterministic.
  const existingLid = await store.get(`inv/${inv.id}`);
  if (existingLid) return { status: "already_issued", key: signKey((await payloadFor(store, existingLid))!, signer), invoice: inv.id };

  const payload = {
    v: 1,
    lid: b64u(createHash("sha256").update(String(inv.id)).digest().subarray(0, 16)),
    sub: String(inv.customer),
    plan,
    prod: PLANS[plan].products,
    iat: Number(inv.status_transitions?.paid_at ?? inv.created),
    exp: Number(line.period?.end),
    feat: PLANS[plan].feat,
  };
  if (!payload.exp) throw new Error("invoice line has no period end");
  await store.set(`pl/${payload.lid}`, JSON.stringify(payload));
  await store.set(`inv/${inv.id}`, payload.lid);
  const prevLid = await store.get(`latest/${payload.sub}/${plan}`);
  const prev = prevLid ? await payloadFor(store, prevLid) : null;
  if (!prev || prev.exp < payload.exp) await store.set(`latest/${payload.sub}/${plan}`, payload.lid);
  return { status: "issued", key: signKey(payload, signer), invoice: inv.id };
}

// Refresh / re-request: the device sends the key it holds.
// refreshRing = every kid DeanWay ever issued under, retired ones included, so a customer holding a key from a
// rotated-out (even leaked) kid can still come back and get a fresh one. Safe because the presented payload must
// match, byte for byte, a license in our own store: a key forged with a leaked private key has no record and is refused.
// Returns the newest license for the same customer and plan, signed by the current signer.
export async function refreshKey(
  currentKey: string, store: Store, refreshRing: Keyring, signer: Signer,
): Promise<{ status: "newer" | "resigned" | "current" | "invalid"; key?: string }> {
  const p = verifyKey(currentKey, refreshRing);
  if (!p) return { status: "invalid" };
  const { kid, ...presented } = p;
  const record = await payloadFor(store, String(p.lid));
  if (!record || canon(record) !== canon(presented)) return { status: "invalid" };
  const latestLid = await store.get(`latest/${p.sub}/${p.plan}`);
  const latest = (latestLid && (await payloadFor(store, latestLid))) || record;
  if (latest.exp > record.exp) return { status: "newer", key: signKey(latest, signer) };
  if (kid !== signer.kid) return { status: "resigned", key: signKey(record, signer) };
  return { status: "current" };
}

// Env helpers shared by the functions.
export function signerFromEnv(get: (k: string) => string | undefined): Signer {
  const kid = get("QOS_SIGNING_KID"), seed = get("QOS_SIGNING_KEY");
  if (!kid || !seed) throw new Error("QOS_SIGNING_KID / QOS_SIGNING_KEY not set");
  return { kid, seed };
}
export function ringFromEnv(get: (k: string) => string | undefined): Keyring {
  return JSON.parse(get("QOS_PUBLIC_KEYS") ?? "{}");
}
