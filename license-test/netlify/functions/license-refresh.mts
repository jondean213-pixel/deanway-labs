// POST /api/license/refresh  {"key": "QOS1..."}  -> newest key for the same customer and plan.
// Used by QuietOS's optional 7-day check (renewals arrive without email) and by a customer who needs the key again.
// Draft v0.3, not live. Netlify env vars: QOS_PUBLIC_KEYS (JSON {kid: public key}, every kid ever issued under), QOS_SIGNING_KID, QOS_SIGNING_KEY.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";
import { refreshKey, signerFromEnv, ringFromEnv } from "../lib/license-core.mts";

export default async (req: Request) => {
  let body: any;
  try { body = await req.json(); } catch { return Response.json({ status: "bad_request" }, { status: 400 }); }
  if (typeof body?.key !== "string" || body.key.length > 2000) return Response.json({ status: "bad_request" }, { status: 400 });
  const store = getStore("quietos-licenses");
  const r = await refreshKey(body.key, { get: (k) => store.get(k), set: async (k, v) => { await store.set(k, v); } }, ringFromEnv((k) => Netlify.env.get(k)), signerFromEnv((k) => Netlify.env.get(k)));
  return Response.json(r, { status: r.status === "invalid" ? 400 : 200, headers: { "Cache-Control": "no-store" } });
};

export const config: Config = { path: "/api/license/refresh", method: "POST" };
