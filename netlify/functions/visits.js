// DeanWay Labs — visit counter.
// GET returns the count without changing it. POST adds one.
// Jon's own visits are never counted: the site skips the POST when the
// visitor's browser carries the dwl_jon flag (set by visiting with ?jon=1).
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore("lab-visits");

  if (req.method === "GET") {
    const count = (await store.get("count", { type: "json" })) || 0;
    return Response.json({ count });
  }

  if (req.method === "POST") {
    let count = (await store.get("count", { type: "json" })) || 0;
    count += 1;
    await store.setJSON("count", count);
    return Response.json({ count });
  }

  return new Response("Method not allowed", { status: 405 });
};
