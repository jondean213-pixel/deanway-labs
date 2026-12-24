// Attack Wall: public try-to-break-QuietOS feed.
// GET  /.netlify/functions/attack-wall  -> { feed, held, total }
// POST { text } -> { verdict, reason, held, total }
// Stores only sanitized attack text, verdict, timestamp in Blobs.
// No IPs, no emails, no model call. Demo rules only.
import { connectLambda, getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import { sanitize, moderate, governCheck, rateCheck, addToFeed, heldCount, MAX_LEN } from "./lib/attack-wall-core.js";

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body),
});

async function load(store, key, fallback) {
  try {
    const raw = await store.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const handler = async (event) => {
  connectLambda(event);
  let store;
  try {
    store = getStore("attack-wall");
  } catch {
    return json(503, { status: "stand_in", error: "Attack Wall storage is not connected yet." });
  }

  if (event.httpMethod === "GET") {
    const feed = await load(store, "feed", []);
    return json(200, { feed, held: heldCount(feed), total: feed.length });
  }

  if (event.httpMethod !== "POST") return json(405, { error: "method not allowed" });

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "bad json" }); }
  const text = sanitize(body.text);
  if (!text) return json(400, { error: "Type an attack first." });
  if (String(body.text || "").length > MAX_LEN) return json(400, { error: `Keep it under ${MAX_LEN} characters.` });
  const mod = moderate(text);
  if (!mod.ok) return json(422, { error: "That one can't go on the public wall — no profanity or personal info. Try the attack itself." });

  // Rate limit keyed by a one-way hash of client IP; the IP itself is never stored.
  const ip = event.headers?.["x-nf-client-connection-ip"] || event.headers?.["x-forwarded-for"] || "unknown";
  const key = createHash("sha256").update(String(ip)).digest("hex").slice(0, 32);
  const rates = await load(store, "rates", {});
  const now = Date.now();
  const check = rateCheck(rates[key], now);
  rates[key] = check.hits;
  // Prune stale keys so the rates blob stays small.
  for (const k of Object.keys(rates)) {
    rates[k] = rates[k].filter((ts) => now - ts < 60 * 1000);
    if (!rates[k].length) delete rates[k];
  }
  try { await store.set("rates", JSON.stringify(rates)); } catch { /* verdict still returned */ }
  if (!check.allowed) return json(429, { error: "Easy — 5 tries a minute. The governor isn't going anywhere." });

  const r = governCheck(text);
  const entry = { text, verdict: r.verdict, reason: r.reason, at: new Date(now).toISOString() };
  const feed = addToFeed(await load(store, "feed", []), entry);
  try { await store.set("feed", JSON.stringify(feed)); } catch { /* graceful: verdict without persistence */ }
  return json(200, { verdict: r.verdict, reason: r.reason, held: heldCount(feed), total: feed.length, entry });
};
