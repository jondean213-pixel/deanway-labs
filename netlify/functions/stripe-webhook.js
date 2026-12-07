// v1 handler for POST /api/license/stripe-webhook.
// Stripe sends invoice.paid (QuietOS subscriptions) and
// checkout.session.completed (one-time brain purchases) here.
// Live site deploys from GitHub, so Netlify injects the Blobs context and
// plain getStore("quietos-licenses") works — no token workaround needed.
import { getStore } from "@netlify/blobs";
import { handleInvoicePaid, verifyStripeSignature, signerFromEnv, linePriceId } from "./lib/license-core.js";
import { issueBrainKey } from "./lib/brain-license.js";

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const blobStore = () => {
  const store = getStore("quietos-licenses");
  return {
    get: (k) => store.get(k),
    set: (k, v) => store.set(k, v),
  };
};

async function stripeLineItemPriceIds(sessionId) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY not set");
  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sessionId}/line_items`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!r.ok) throw new Error("stripe line items lookup failed");
  const j = await r.json();
  return (j.data ?? []).map(linePriceId).filter(Boolean);
}

export const handler = async (event) => {
  const raw = event.body ?? "";
  const sig = event.headers?.["stripe-signature"] ?? event.headers?.["Stripe-Signature"] ?? "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) return json(500, { status: "not_configured" });
  if (!verifyStripeSignature(raw, sig, webhookSecret)) {
    return { statusCode: 400, headers: { "Content-Type": "text/plain" }, body: "bad signature" };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { statusCode: 400, headers: { "Content-Type": "text/plain" }, body: "bad json" };
  }

  let signer;
  try {
    signer = signerFromEnv((k) => process.env[k]);
  } catch {
    return json(500, { status: "not_configured" });
  }

  const store = blobStore();
  try {
    if (parsed.type === "invoice.paid") {
      const r = await handleInvoicePaid(parsed, store, signer);
      if (r.status === "unknown_price") console.error("license: paid invoice with no QuietOS price", r.detail);
      return json(200, { status: r.status });
    }

    if (parsed.type === "checkout.session.completed") {
      const session = parsed.data.object;
      if (session.mode !== "payment" || session.payment_status !== "paid") {
        return json(200, { status: "ignored" });
      }
      const priceIds = await stripeLineItemPriceIds(session.id);
      const r = await issueBrainKey(session, store, signer, priceIds);
      if (r.status === "not_brain") return json(200, { status: "ignored" });
      return json(200, { status: r.status });
    }

    // Unknown event types are never an error — Stripe must not retry them.
    return json(200, { status: "ignored" });
  } catch (e) {
    console.error("license: webhook failed", e);
    return { statusCode: 500, headers: { "Content-Type": "text/plain" }, body: "issue failed" };
  }
};
