// DeanWay Labs — visit counter.
// GET returns the count without changing it. POST adds one.
// Jon's own visits are never counted, in two layers:
//   1) Cookie (the reliable one): if the request carries a dwl_jon=1 cookie
//      (set by lab.js when Jon visits with ?jon=1, and kept in sync from
//      localStorage on every page load), the POST is ignored and the current
//      count is returned unchanged.
//   2) IP allowlist (a backup): the client IP (x-forwarded-for / client-ip)
//      is checked against a list stored in this same Blobs store under the
//      key "jon_ips" (a JSON array of IP strings). The list can be updated
//      without a redeploy; if the key doesn't exist it is treated as an
//      empty list. The IP list is only a backup — Jon's IP changes all the
//      time (home WiFi / library WiFi / hotspot), so it will go stale and
//      must never be the only protection. No IP address is hardcoded here.
import { getStore } from "@netlify/blobs";

function getClientIp(req) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const clientIp = req.headers.get("client-ip");
  if (clientIp) return clientIp.trim();
  return "";
}

function hasJonCookie(req) {
  const cookie = req.headers.get("cookie") || "";
  return /(?:^|;\s*)dwl_jon=1(?:;|$)/.test(cookie);
}

export default async (req) => {
  const store = getStore("lab-visits");

  if (req.method === "GET") {
    const count = (await store.get("count", { type: "json" })) || 0;
    return Response.json({ count });
  }

  if (req.method === "POST") {
    let count = (await store.get("count", { type: "json" })) || 0;
    // Jon's visit — cookie flag or listed IP: do not increment.
    if (hasJonCookie(req)) {
      return Response.json({ count, counted: false });
    }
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
