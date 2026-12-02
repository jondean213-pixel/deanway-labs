// POST /api/license/stripe-webhook  (Stripe sends invoice.paid here). Draft v0.3, not live.
// Netlify env vars: STRIPE_WEBHOOK_SECRET, QOS_SIGNING_KEY (raw Ed25519 seed, base64url), QOS_SIGNING_KID (e.g. k1). Set as secret; never in the repo.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";
import { handleInvoicePaid, verifyStripeSignature, signerFromEnv } from "../lib/license-core.mts";

export default async (req: Request) => {
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), Netlify.env.get("STRIPE_WEBHOOK_SECRET")!)) {
    return new Response("bad signature", { status: 400 });
  }
  const store = getStore("quietos-licenses");
  try {
    const r = await handleInvoicePaid(JSON.parse(raw), {
      get: (k) => store.get(k),
      set: async (k, v) => { await store.set(k, v); },
    }, signerFromEnv((k) => Netlify.env.get(k)));
    if (r.status === "unknown_price") console.error("license: paid invoice with no QuietOS price", r.detail);
    return Response.json({ status: r.status });
  } catch (e) {
    console.error("license: issue failed", e);
    return new Response("issue failed", { status: 500 }); // Stripe retries for up to 3 days
  }
};

export const config: Config = { path: "/api/license/stripe-webhook", method: "POST" };
