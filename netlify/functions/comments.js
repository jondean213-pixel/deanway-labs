// DeanWay Labs — visitor comments.
// New comments are stored as PENDING and never shown publicly until Jon
// approves them. Public GET returns approved comments only. Operator GET
// (with the OPERATOR_PASS passphrase) returns everything, and the operator
// approves by POSTing {passphrase, approve: id}.
import { connectLambda, getStore } from "@netlify/blobs";

const v2Handler = async (req) => {
  const store = getStore("lab-comments");
  const url = new URL(req.url);
  const pass = process.env.OPERATOR_PASS || "";

  if (req.method === "GET") {
    const q = url.searchParams.get("passphrase") || "";
    const list = (await store.get("list", { type: "json" })) || [];
    if (q && pass && q === pass) return Response.json({ comments: list });
    return Response.json({ comments: list.filter((c) => c.approved) });
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch (e) {
      return new Response("bad request", { status: 400 });
    }
    // Approve (operator only).
    if (body.approve) {
      if (!pass || body.passphrase !== pass) {
        return new Response("forbidden", { status: 403 });
      }
      const list = (await store.get("list", { type: "json" })) || [];
      const item = list.find((c) => c.id === String(body.approve));
      if (!item) return new Response("not found", { status: 404 });
      item.approved = true;
      await store.setJSON("list", list);
      return Response.json({ ok: true });
    }
    // New comment: pending by default, never shown until approved.
    const text = String(body.text || "").slice(0, 1000).trim();
    if (!text) return new Response("empty", { status: 400 });
    const list = (await store.get("list", { type: "json" })) || [];
    list.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      date: new Date().toISOString(),
      name: String(body.name || "Visitor").slice(0, 120).trim() || "Visitor",
      text,
      approved: false
    });
    await store.setJSON("list", list.slice(-200));
    return Response.json({ ok: true });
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
