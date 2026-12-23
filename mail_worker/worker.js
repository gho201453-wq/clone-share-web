/**
 * Cloudflare Email Worker cho Mail Ao @ledinhlinh.cv
 * - Nhan email den qua Cloudflare Email Routing (Catch-all *@ledinhlinh.cv)
 * - Luu vao KV namespace MAIL_KV (tu xoa sau 24h)
 * - Cung cap JSON API GET /api/inbox?email=xxx@ledinhlinh.cv cho web & CLONE SHARE
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function extractOtp(text) {
  const m = String(text || "").match(/\b(\d{6})\b/);
  return m ? m[1] : "";
}

export default {
  async email(message, env, ctx) {
    const to = String(message.to || "").toLowerCase().trim();
    const from = String(message.from || "").trim();
    const subject = message.headers.get("subject") || "(Khong tieu de)";
    const raw = await new Response(message.raw).text();
    const body = raw.split(/\r?\n\r?\n/).slice(1).join("\n\n").slice(0, 3000);
    const otp = extractOtp(subject + " " + body);

    const key = `inbox:${to}`;
    const existing = (await env.MAIL_KV.get(key, "json")) || [];
    existing.unshift({
      from,
      subject,
      text: body,
      otp,
      date: new Date().toISOString(),
    });
    await env.MAIL_KV.put(key, JSON.stringify(existing.slice(0, 20)), { expirationTtl: 86400 });
  },

  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS });
    }
    const url = new URL(request.url);
    if (url.pathname === "/api/inbox") {
      const email = (url.searchParams.get("email") || "").toLowerCase().trim();
      if (!email) {
        return new Response(JSON.stringify({ error: "Missing email" }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
      }
      const key = `inbox:${email}`;
      if (request.method === "DELETE") {
        await env.MAIL_KV.delete(key);
        return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
      }
      const messages = (await env.MAIL_KV.get(key, "json")) || [];
      return new Response(JSON.stringify({ email, messages }), {
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }
    return new Response("ledinhlinh.cv Mail API OK", { headers: CORS });
  },
};
