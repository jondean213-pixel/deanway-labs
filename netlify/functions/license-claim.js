// v1 handler for GET /api/license/claim?session_id=cs_...
// QuietOS subscriptions (session has an invoice) -> keyForInvoice, with a
// direct-from-invoice issue fallback so delivery does not depend on the
// webhook having arrived (or existing yet). Renewals still need the webhook.
// One-time purchases (no invoice) -> issueBrainKey from line items.
// Fractional AI subscriptions -> {status:"onboarding"}, never a key.
// Never leaks Stripe errors to the visitor; generic statuses only. Never log a key.
import { connectLambda, getStore } from "@netlify/blobs";
import { keyForInvoice, handleInvoicePaid, signerFromEnv, linePriceId, PLANS, FRACTIONAL_BY_PRICE } from "./lib/license-core.js";
import { FRACTIONAL } from "./lib/plans.js";
import { issueBrainKey } from "./lib/brain-license.js";

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body),
});

const blobStore = () => {
  const store = getStore("quietos-licenses");
  return {
    get: (k) => store.get(k),
    set: (k, v) => store.set(k, v),
  };
};

async function stripeGet(path) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY not set");
  const r = await fetch(`https://api.stripe.com${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!r.ok) return null;
  return r.json();
}

const onboarding = (plan) =>
  json(200, { status: "onboarding", plan, display_name: FRACTIONAL[plan]?.display_name ?? plan });

export const handler = async (event) => {
  connectLambda(event);
  const sid = event.queryStringParameters?.session_id ?? "";
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid)) return json(400, { status: "bad_request" });
  if (!process.env.STRIPE_SECRET_KEY) return json(500, { status: "not_configured" });

  let signer;
  try {
    signer = signerFromEnv((k) => process.env[k]);
  } catch {
    return json(500, { status: "not_configured" });
  }

  let s;
  try {
    s = await stripeGet(`/v1/checkout/sessions/${sid}`);
  } catch {
    return json(500, { status: "not_configured" });
  }
  if (!s) return json(404, { status: "not_found" });
  if (s.status !== "complete" || s.payment_status !== "paid") return json(402, { status: "not_paid" });

  const store = blobStore();
  try {
    if (s.invoice) {
      // Subscription path (QuietOS or Fractional).
      const existing = await keyForInvoice(s.invoice, store, signer);
      if (existing) {
        // Plan is inside the signed payload; decode the body segment only.
        let plan = null;
        try { plan = JSON.parse(Buffer.from(existing.split(".")[1], "base64url").toString()).plan; } catch {}
        return json(200, {
          status: "ok", key: existing, plan,
          display_name: PLANS[plan]?.display_name ?? plan, download_url: null,
        });
      }
      // Webhook has not issued (yet, or no endpoint configured): issue
      // directly from the paid invoice. Same deterministic payload/store as
      // the webhook path, so whichever runs second is already_issued.
      const inv = await stripeGet(`/v1/invoices/${s.invoice}`);
      if (!inv) return json(202, { status: "pending" });
      if (inv.status !== "paid") return json(202, { status: "pending" });
      const r = await handleInvoicePaid(
        { type: "invoice.paid", data: { object: inv } }, store, signer,
      );
      if (r.status === "fractional") return onboarding(r.plan);
      if (r.status === "unknown_price") return json(202, { status: "pending" });
      return json(200, {
        status: "ok", key: r.key, plan: r.plan,
        display_name: PLANS[r.plan]?.display_name ?? r.plan, download_url: null,
      });
    }

    // One-time purchase path (no invoice).
    const items = await stripeGet(`/v1/checkout/sessions/${sid}/line_items`);
    const priceIds = (items?.data ?? []).map(linePriceId).filter(Boolean);
    const fracId = priceIds.find((id) => FRACTIONAL_BY_PRICE[id]);
    if (fracId) return onboarding(FRACTIONAL_BY_PRICE[fracId]);
    const r = await issueBrainKey(s, store, signer, priceIds);
    if (r.status === "not_brain") return json(202, { status: "pending" });
    return json(200, {
      status: "ok", key: r.key, plan: r.plan, display_name: r.display_name,
      download_url: r.download_url ?? null,
    });
  } catch (e) {
    console.error("license: claim failed", e);
    return json(500, { status: "not_configured" });
  }
};
