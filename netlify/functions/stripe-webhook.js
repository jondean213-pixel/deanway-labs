// v1 handler for POST /api/license/stripe-webhook.
// Stripe sends invoice.paid (QuietOS + Fractional subscriptions) and
// checkout.session.completed (one-time purchases + subscription starts) here.
// Live site deploys from GitHub, so Netlify injects the Blobs context and
// plain getStore("quietos-licenses") works — no token workaround needed.
// Fractional AI never issues a license key (see lib/plans.js FRACTIONAL).
// Optional email backup (lib/email-backup.js) is disabled unless env is set;
// the success page is the primary key delivery. Never log a key.
import { connectLambda, getStore } from "@netlify/blobs";
import { handleInvoicePaid, verifyStripeSignature, signerFromEnv, linePriceId, PLANS, FRACTIONAL_BY_PRICE } from "./lib/license-core.js";
import { FRACTIONAL } from "./lib/plans.js";
import { issueBrainKey } from "./lib/brain-license.js";
import { sendBackupEmail, buildKeyEmail, buildOnboardingEmail, emailConfigured } from "./lib/email-backup.js";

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

// Best-effort backup email, once per license (mail/<lid> marker). Runs on
// already_issued too: the claim page often issues first, and the buyer who
// closed that page still needs the emailed copy. Failure never fails the
// webhook — the key exists and is claimable; Stripe must not retry for mail.
async function maybeEmailKey(store, { lid, to, plan, key, downloadUrl }) {
  if (!emailConfigured() || !lid || !key) return;
  try {
    if (await store.get(`mail/${lid}`)) return;
    const { subject, text } = buildKeyEmail({
      planName: PLANS[plan]?.display_name ?? plan,
      key,
      downloadUrl,
    });
    const r = await sendBackupEmail({ to, subject, text });
    if (r.status === "sent") await store.set(`mail/${lid}`, new Date().toISOString());
  } catch (e) {
    console.error("license: backup email failed", e?.message ?? e);
  }
}

async function maybeEmailOnboarding(store, { sessionId, to, plan }) {
  if (!emailConfigured()) return;
  try {
    if (await store.get(`mail/onboarding/${sessionId}`)) return;
    const { subject, text } = buildOnboardingEmail({
      planName: FRACTIONAL[plan]?.display_name ?? plan,
    });
    const r = await sendBackupEmail({ to, subject, text });
    if (r.status === "sent") await store.set(`mail/onboarding/${sessionId}`, new Date().toISOString());
  } catch (e) {
    console.error("license: onboarding email failed", e?.message ?? e);
  }
}

export const handler = async (event) => {
  connectLambda(event);
  // Signature is over the exact raw body; decode first if Netlify base64'd it.
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body ?? "", "base64").toString("utf8")
    : (event.body ?? "");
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

  // Unknown event types are never an error — Stripe must not retry them,
  // even if the signer env is missing.
  if (parsed.type !== "invoice.paid" && parsed.type !== "checkout.session.completed") {
    return json(200, { status: "ignored" });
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
      const inv = parsed.data.object;
      const r = await handleInvoicePaid(parsed, store, signer);
      if (r.status === "unknown_price") console.error("license: paid invoice with no QuietOS price", r.detail);
      if (r.status === "fractional") return json(200, { status: "onboarding", plan: r.plan });
      // Email the key copy on the first subscription payment only; renewals
      // reach the device through license-refresh, no monthly key email.
      if ((r.status === "issued" || r.status === "already_issued") &&
          inv.billing_reason !== "subscription_cycle") {
        await maybeEmailKey(store, {
          lid: r.lid, to: inv.customer_email, plan: r.plan, key: r.key, downloadUrl: false,
        });
      }
      return json(200, { status: r.status });
    }

    // checkout.session.completed
    const session = parsed.data.object;
    const email = session.customer_details?.email ?? session.customer_email ?? null;

    if (session.mode === "subscription") {
      // QuietOS keys come from invoice.paid, not here. Fractional gets no key
      // ever — only the optional onboarding email. Best-effort: a lookup
      // failure here must not make Stripe retry a completed checkout.
      try {
        const priceIds = await stripeLineItemPriceIds(session.id);
        const fracId = priceIds.find((id) => FRACTIONAL_BY_PRICE[id]);
        if (fracId) {
          const plan = FRACTIONAL_BY_PRICE[fracId];
          await maybeEmailOnboarding(store, { sessionId: session.id, to: email, plan });
          return json(200, { status: "onboarding", plan });
        }
      } catch (e) {
        console.error("license: subscription checkout lookup failed", e?.message ?? e);
      }
      return json(200, { status: "ignored" });
    }

    if (session.mode !== "payment" || session.payment_status !== "paid") {
      return json(200, { status: "ignored" });
    }
    const priceIds = await stripeLineItemPriceIds(session.id);
    const r = await issueBrainKey(session, store, signer, priceIds);
    if (r.status === "not_brain") return json(200, { status: "ignored" });
    await maybeEmailKey(store, {
      lid: r.lid, to: email, plan: r.plan, key: r.key, downloadUrl: r.download_url ?? null,
    });
    return json(200, { status: r.status });
  } catch (e) {
    console.error("license: webhook failed", e);
    return { statusCode: 500, headers: { "Content-Type": "text/plain" }, body: "issue failed" };
  }
};
