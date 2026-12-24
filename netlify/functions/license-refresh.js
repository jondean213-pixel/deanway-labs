// v1 handler for POST /api/license/refresh  {"key": "QOS1..."} -> newest key.
// Port of the test-site license-refresh.mts, same behavior: verify against the
// QOS_PUBLIC_KEYS ring, return newer/resigned/current/invalid.
import { connectLambda, getStore } from "@netlify/blobs";
import { refreshKey, signerFromEnv, ringFromEnv } from "./lib/license-core.js";

const json = (status, body, extraHeaders = {}) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", ...extraHeaders },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  connectLambda(event);
  let body;
  try { body = JSON.parse(event.body ?? ""); } catch { return json(400, { status: "bad_request" }); }
  if (typeof body?.key !== "string" || body.key.length > 2000) return json(400, { status: "bad_request" });
  if (!process.env.QOS_PUBLIC_KEYS) return json(500, { status: "not_configured" });

  let signer;
  try {
    signer = signerFromEnv((k) => process.env[k]);
  } catch {
    return json(500, { status: "not_configured" });
  }

  const store = getStore("quietos-licenses");
  const r = await refreshKey(
    body.key,
    { get: (k) => store.get(k), set: (k, v) => store.set(k, v) },
    ringFromEnv((k) => process.env[k]),
    signer
  );
  return json(r.status === "invalid" ? 400 : 200, r, { "Cache-Control": "no-store" });
};
