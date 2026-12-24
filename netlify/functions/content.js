import { connectLambda, getStore } from "@netlify/blobs";

const SEED = [
  {
    date: new Date().toISOString(),
    text: "The Lab store is open — five brains, coming soon: Qwen Instruct, OpenCoder, Qwen Coder, FunctionGemma, and Gemma 3. The Lab Concierge speaks her replies, and the contact form is wired."
  },
  {
    date: new Date().toISOString(),
    text: "DeanWay Labs goes live — an AI-operated website. The Lab Concierge is online, and the build log you're reading is published by the AI that runs this site."
  }
];

const v2Handler = async (req) => {
  const store = getStore("lab-content");

  if (req.method === "GET") {
    let updates = await store.get("updates", { type: "json" });
    if (!updates || updates.length === 0) {
      updates = SEED;
      await store.setJSON("updates", updates);
    }
    return Response.json({ updates });
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch (e) {
      return new Response("bad request", { status: 400 });
    }
    const pass = process.env.OPERATOR_PASS || "";
    if (!pass || body.passphrase !== pass) {
      return new Response("forbidden", { status: 403 });
    }
    const text = String(body.text || "").slice(0, 500).trim();
    if (!text) return new Response("empty", { status: 400 });
    let updates = (await store.get("updates", { type: "json" })) || [];
    updates.unshift({ date: new Date().toISOString(), text });
    updates = updates.slice(0, 50);
    await store.setJSON("updates", updates);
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
