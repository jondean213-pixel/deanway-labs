// v1 handler for GET /api/license/claim?session_id=cs_...
// QuietOS subscriptions (session has an invoice) -> keyForInvoice.
// One-time brain purchases (no invoice) -> issueBrainKey from line items.
// Never leaks Stripe errors to the visitor; generic statuses only.
import { getStore } from "@netlify/blobs";
import { keyForInvoice, signerFromEnv, linePriceId } from "./lib/license-core.js";
import { issueBrainKey } from "./lib/brain-license.js";

const json = (status, body, extraHeaders = {}) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", ...extraHeaders },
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

export const handler = async (event) => {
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
      // QuietOS subscription path.
      const key = await keyForInvoice(s.invoice, store, signer);
      if (!key) return json(202, { status: "pending" });
      return json(200, { status: "ok", key }, { "Cache-Control": "no-store" });
    }

    // One-time brain purchase path (no invoice).
    const items = await stripeGet(`/v1/checkout/sessions/${sid}/line_items`);
    const priceIds = (items?.data ?? []).map(linePriceId).filter(Boolean);
    const r = await issueBrainKey(s, store, signer, priceIds);
    if (r.status === "not_brain") return json(202, { status: "pending" });
    return json(200, { status: "ok", key: r.key, plan: r.plan, download_url: r.download_url ?? null }, { "Cache-Control": "no-store" });
  } catch (e) {
    console.error("license: claim failed", e);
    return json(500, { status: "not_configured" });
  }
};
