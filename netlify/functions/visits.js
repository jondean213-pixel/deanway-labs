// DeanWay Labs — visit counter.
// GET returns the count without changing it. POST adds one.
// Owner visits: IP allowlist backup: the client IP (x-forwarded-for / client-ip)
//      is checked against a list stored in this same Blobs store under the
//      key "jon_ips" (a JSON array of IP strings). The list can be updated
//      without a redeploy; if the key doesn't exist it is treated as an
//      empty list. The IP list is only a backup — Jon's IP changes all the
//      time (home WiFi / library WiFi / hotspot), so it will go stale and
//      must never be the only protection. No IP address is hardcoded here.
import { connectLambda, getStore } from "@netlify/blobs";

function getClientIp(req) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const clientIp = req.headers.get("client-ip");
  if (clientIp) return clientIp.trim();
  return "";
}


const v2Handler = async (req) => {
  const store = getStore("lab-visits");

  if (req.method === "GET") {
    const count = (await store.get("count", { type: "json" })) || 0;
    return Response.json({ count });
  }

  if (req.method === "POST") {
    let count = (await store.get("count", { type: "json" })) || 0;
    const ip = getClientIp(req);
    if (ip) {
      const jonIps = (await store.get("jon_ips", { type: "json" })) || [];
      if (Array.isArray(jonIps) && jonIps.includes(ip)) {
        return Response.json({ count, counted: false });
      }
    }
    count += 1;
    await store.setJSON("count", count);
    return Response.json({ count });
  }

  return new Response("Method not allowed", { status: 405 });
};

// v1 adapter: API deploys register Lambda handlers, so wrap the v2 handler.
export const handler = async (event) => {
  connectLambda(event);
  const host = event.headers?.host || "deanwaylabs.com";
  const qs = event.rawQuery ? `?${event.rawQuery}` : "";
  const url = `https://${host}${event.path || "/"}${qs}`;
  const method = event.httpMethod || "GET";
  const body = method === "GET" || method === "HEAD" ? undefined
    : (event.isBase64Encoded ? Buffer.from(event.body || "", "base64") : (event.body || undefined));
  const res = await v2Handler(new Request(url, { method, headers: event.headers || {}, body }));
  return { statusCode: res.status, headers: Object.fromEntries(res.headers), body: await res.text() };
};
