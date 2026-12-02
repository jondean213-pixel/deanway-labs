// GET /api/license/claim?session_id=cs_...  The buyer's key, shown on the thank-you page right after Checkout.
// No email service needed. Draft v0.3, not live. Netlify env vars: STRIPE_SECRET_KEY (restricted key, read Checkout Sessions only), QOS_SIGNING_KID, QOS_SIGNING_KEY.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";
import { keyForInvoice, signerFromEnv } from "../lib/license-core.mts";

export default async (req: Request) => {
  const sid = new URL(req.url).searchParams.get("session_id") ?? "";
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid)) return Response.json({ status: "bad_request" }, { status: 400 });
  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sid}`, {
    headers: { Authorization: `Bearer ${Netlify.env.get("STRIPE_SECRET_KEY")}` },
  });
  if (!r.ok) return Response.json({ status: "not_found" }, { status: 404 });
  const s = await r.json();
  if (s.status !== "complete" || s.payment_status !== "paid" || !s.invoice) return Response.json({ status: "not_paid" }, { status: 402 });
  const store = getStore("quietos-licenses");
  const key = await keyForInvoice(s.invoice, { get: (k) => store.get(k), set: async (k, v) => { await store.set(k, v); } }, signerFromEnv((k) => Netlify.env.get(k)));
  if (!key) return Response.json({ status: "pending" }, { status: 202 }); // webhook not in yet; the page retries
  return Response.json({ status: "ok", key }, { headers: { "Cache-Control": "no-store" } });
};

export const config: Config = { path: "/api/license/claim", method: "GET" };
