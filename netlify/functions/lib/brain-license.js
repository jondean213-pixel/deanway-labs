// One-time brain purchase licenses.
// Brains have no invoice, so the proven invoice flow (handleInvoicePaid) cannot
// issue their keys. Instead a paid Checkout Session (mode "payment") issues a
// brain key, keyed by the session id. Brain keys NEVER expire (exp: null) —
// a brain is bought once and owned outright, like the download itself.
import { createHash } from "node:crypto";
import { PLANS, linePriceId, signKey, b64u, priceIdsForPlan } from "./license-core.js";

// A brain plan is a one-time purchase: usd_one_time set. (Its stripe_price is
// null until the price is created in Stripe; skip those — they can never match
// a real line item.)
const BRAIN_BY_PRICE = Object.fromEntries(
  Object.entries(PLANS)
    .filter(([, p]) => p.usd_one_time != null)
    .flatMap(([name, p]) => priceIdsForPlan(p).map((id) => [id, name])),
);

// Store layout additions (Blobs "quietos-licenses"):
//   sess/<session id> -> lid   (one brain license per Checkout Session)
//   pl/<lid>          -> unsigned payload JSON (same record of truth as invoices)
//
// issueBrainKey(session, store, signer, priceIds?)
//   session: a Stripe Checkout Session object, already fetched and verified paid.
//   priceIds: the session's line-item price ids. Pass them in when the caller
//     already fetched line items from Stripe; otherwise they are read from
//     session.line_items.data (if present).
// Returns {status:"not_brain"} when no line item matches a brain plan,
// {status:"issued"|"already_issued", key, plan, download_url} otherwise.
// download_url is the plan's Google Drive shareable link for the brain's GGUF
// file — null until the file is uploaded to Drive and the link is filled in.
export async function issueBrainKey(session, store, signer, priceIds = null) {
  const ids = priceIds ?? (session.line_items?.data ?? []).map(linePriceId).filter(Boolean);
  const priceId = ids.find((id) => BRAIN_BY_PRICE[id]);
  if (!priceId) return { status: "not_brain" };
  const plan = BRAIN_BY_PRICE[priceId];

  // Idempotent: one brain license per session; the payload is deterministic.
  const existingLid = await store.get(`sess/${session.id}`);
  if (existingLid) {
    const raw = await store.get(`pl/${existingLid}`);
    if (raw) {
      return {
        status: "already_issued",
        key: signKey(JSON.parse(raw), signer),
        plan,
        display_name: PLANS[plan].display_name,
        lid: existingLid,
        download_url: PLANS[plan].download_url ?? null,
      };
    }
  }

  const payload = {
    v: 1,
    lid: b64u(createHash("sha256").update(`brain:${session.id}`).digest().subarray(0, 16)),
    sub: String(session.customer ?? session.customer_email ?? "guest"),
    plan,
    prod: PLANS[plan].products,
    iat: Number(session.created),
    exp: null, // Brain keys never expire — one-time purchase, owned outright.
    feat: PLANS[plan].feat,
  };
  await store.set(`pl/${payload.lid}`, JSON.stringify(payload));
  await store.set(`sess/${session.id}`, payload.lid);
  return {
    status: "issued",
    key: signKey(payload, signer),
    plan,
    display_name: PLANS[plan].display_name,
    lid: payload.lid,
    download_url: PLANS[plan].download_url ?? null,
  };
}
