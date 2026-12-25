/**
 * Cloudflare Email Worker cho Mail Ao @ledinhlinh.cv + Server-Side Key Gate
 * - Nhan email den qua Cloudflare Email Routing (Catch-all *@ledinhlinh.cv)
 * - Luu vao KV namespace MAIL_KV (tu xoa sau 1h, max 15 thu, max 4000 ky tu)
 * - Cung cap JSON API GET/DELETE /api/inbox & /api/emails
 * - Cung cap POST /api/verify-download de xac thuc Key va tra ve link .EXE
 */

const RESERVED_PREFIXES = new Set([
  "admin",
  "root",
  "support",
  "postmaster",
  "hostmaster",
  "abuse",
  "security",
  "billing",
]);

const DEFAULT_DOWNLOAD_KEYS = ["CLONESHARE2026", "LEDINHLINH999"];
const GITHUB_RELEASE_URL =
  "https://api.github.com/repos/gho201453-wq/clone-share-updates/releases/latest";

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (origin === "https://ledinhlinh.cv" || origin === "https://www.ledinhlinh.cv") {
    return true;
  }
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }
  return false;
}

function getCorsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function isReservedEmail(email) {
  const prefix = String(email || "").toLowerCase().trim().split("@")[0];
  return RESERVED_PREFIXES.has(prefix);
}

function extractOtp(text) {
  const m = String(text || "").match(/\b(\d{6})\b/);
  return m ? m[1] : "";
}

function jsonResponse(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export default {
  async email(message, env, ctx) {
    const to = String(message.to || "").toLowerCase().trim();
    if (!to || isReservedEmail(to)) {
      return;
    }

    const from = String(message.from || "").trim();
    const subject = message.headers.get("subject") || "(Khong tieu de)";
    const raw = await new Response(message.raw).text();
    const body = raw.split(/\r?\n\r?\n/).slice(1).join("\n\n").slice(0, 4000);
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
    await env.MAIL_KV.put(key, JSON.stringify(existing.slice(0, 15)), {
      expirationTtl: 3600,
    });
  },

  async fetch(request, env) {
    const corsHeaders = getCorsHeaders(request);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);

    // Server-Side Download Key Verification
    if (url.pathname === "/api/verify-download") {
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
      }

      let payload;
      try {
        payload = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
      }

      const inputKey = String((payload && payload.key) || "").trim().toUpperCase();
      if (!inputKey) {
        return jsonResponse(
          { ok: false, error: "Key không hợp lệ hoặc đã hết hạn." },
          403,
          corsHeaders
        );
      }

      let allowedKeys = null;
      try {
        allowedKeys = await env.MAIL_KV.get("download_keys", "json");
      } catch (_) {
        allowedKeys = null;
      }
      if (!Array.isArray(allowedKeys) || allowedKeys.length === 0) {
        allowedKeys = DEFAULT_DOWNLOAD_KEYS;
      }

      const normalizedKeys = allowedKeys.map((k) => String(k || "").trim().toUpperCase());
      if (!normalizedKeys.includes(inputKey)) {
        return jsonResponse(
          { ok: false, error: "Key không hợp lệ hoặc đã hết hạn." },
          403,
          corsHeaders
        );
      }

      try {
        const ghRes = await fetch(GITHUB_RELEASE_URL, {
          headers: {
            "User-Agent": "CloneShare-Server",
            "Accept": "application/vnd.github+json",
          },
        });
        if (!ghRes.ok) {
          return jsonResponse(
            { ok: false, error: "Không thể lấy bản phát hành mới nhất." },
            502,
            corsHeaders
          );
        }
        const data = await ghRes.json();
        const assets = Array.isArray(data.assets) ? data.assets : [];
        const exe = assets.find((a) => /\.exe$/i.test(a.name || "")) || assets[0];
        if (!exe || !exe.browser_download_url) {
          return jsonResponse(
            { ok: false, error: "Không tìm thấy tệp .exe trong bản phát hành." },
            404,
            corsHeaders
          );
        }

        return jsonResponse(
          {
            ok: true,
            url: exe.browser_download_url,
            name: exe.name,
            version: data.tag_name || data.name || "latest",
            size: exe.size || 0,
          },
          200,
          corsHeaders
        );
      } catch (_) {
        return jsonResponse(
          { ok: false, error: "Lỗi máy chủ khi kiểm tra bản phát hành." },
          500,
          corsHeaders
        );
      }
    }

    // Mail Inbox API (/api/inbox & /api/emails)
    if (url.pathname === "/api/inbox" || url.pathname === "/api/emails") {
      const email = (url.searchParams.get("email") || url.searchParams.get("address") || "")
        .toLowerCase()
        .trim();
      if (!email) {
        return jsonResponse({ error: "Missing email" }, 400, corsHeaders);
      }
      if (isReservedEmail(email)) {
        return jsonResponse({ error: "Reserved prefix not allowed" }, 403, corsHeaders);
      }
      const key = `inbox:${email}`;
      if (request.method === "DELETE") {
        await env.MAIL_KV.delete(key);
        return jsonResponse({ ok: true }, 200, corsHeaders);
      }
      const messages = (await env.MAIL_KV.get(key, "json")) || [];
      return jsonResponse({ email, messages }, 200, corsHeaders);
    }

    // Encrypted Short Note Storage API (POST/GET /api/note)
    if (url.pathname === "/api/note") {
      if (request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
        }

        const payload = body && typeof body.payload === "string" ? body.payload : "";
        if (!payload || payload.length > 24000000) {
          return jsonResponse(
            { ok: false, error: "Nội dung ghi chú trống hoặc vượt quá 24MB." },
            400,
            corsHeaders
          );
        }

        const rawTtl = Number(body && body.ttl);
        const ttl =
          !Number.isFinite(rawTtl) || rawTtl <= 0
            ? 86400
            : Math.min(2592000, Math.max(60, Math.floor(rawTtl)));

        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let id = "";
        for (let attempt = 0; attempt < 5; attempt++) {
          const rand = new Uint8Array(10);
          crypto.getRandomValues(rand);
          let cand = "";
          for (let i = 0; i < 10; i++) {
            cand += chars[rand[i] % chars.length];
          }
          const exists = await env.MAIL_KV.get("note:" + cand);
          if (!exists) {
            id = cand;
            break;
          }
        }
        if (!id) {
          return jsonResponse({ ok: false, error: "Không thể tạo mã ghi chú duy nhất." }, 503, corsHeaders);
        }

        const record = {
          payload,
          burn: !!(body && body.burn),
          createdAt: Date.now(),
        };
        await env.MAIL_KV.put("note:" + id, JSON.stringify(record), {
          expirationTtl: ttl,
        });

        return jsonResponse({ ok: true, id }, 200, corsHeaders);
      }

      if (request.method === "GET") {
        // Anti-bruteforce IP rate limit (max 20 lookups / 60s)
        const ip = (request.headers.get("CF-Connecting-IP") || "unknown").slice(0, 45);
        const rlKey = "rl_note:" + ip;
        const rlCount = Number((await env.MAIL_KV.get(rlKey)) || 0);
        if (rlCount >= 20) {
          return jsonResponse({ ok: false, error: "Quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút." }, 429, corsHeaders);
        }
        await env.MAIL_KV.put(rlKey, String(rlCount + 1), { expirationTtl: 60 });

        const id = String(url.searchParams.get("id") || "").trim();
        if (!/^[a-zA-Z0-9]{4,24}$/.test(id)) {
          return jsonResponse({ ok: false, error: "ID ghi chú không hợp lệ." }, 400, corsHeaders);
        }

        const data = await env.MAIL_KV.get("note:" + id, "json");
        if (!data || typeof data.payload !== "string") {
          return jsonResponse(
            { ok: false, error: "Ghi chú không tồn tại hoặc đã tự hủy." },
            404,
            corsHeaders
          );
        }

        if (data.burn === true) {
          await env.MAIL_KV.delete("note:" + id);
        }

        return jsonResponse(
          { ok: true, payload: data.payload, burn: !!data.burn },
          200,
          corsHeaders
        );
      }

      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
    }

    // Instagram Live Checker Proxy API (POST/GET /api/ig-check)
    if (url.pathname === "/api/ig-check") {
      if (request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
        }

        const rawList = body && Array.isArray(body.usernames) ? body.usernames : null;
        if (!rawList || rawList.length === 0) {
          return jsonResponse({ ok: false, error: "Danh sách username trống." }, 400, corsHeaders);
        }

        const rawCookies = body && Array.isArray(body.cookies)
          ? body.cookies.map((c) => String(c || "").trim()).filter((c) => c.includes("sessionid="))
          : [];

        const usernames = rawList
          .map((u) => String(u || "").trim().replace(/^@/, ""))
          .filter((u) => u.length > 0)
          .slice(0, rawCookies.length > 0 ? 40 : 30);

        if (usernames.length === 0) {
          return jsonResponse({ ok: false, error: "Không có username hợp lệ." }, 400, corsHeaders);
        }

        // Turbo Direct IG Mode using user's rotating bait cookie(s) (1000+ IG in seconds!)
        if (rawCookies.length > 0) {
          const results = await Promise.all(
            usernames.map(async (username, idx) => {
              const ck = rawCookies[idx % rawCookies.length];
              const csrfMatch = ck.match(/csrftoken=([^;\s]+)/i);
              const csrf = csrfMatch ? csrfMatch[1] : "";
              try {
                const r = await fetch(
                  "https://i.instagram.com/api/v1/users/web_profile_info/?username=" + encodeURIComponent(username),
                  {
                    headers: {
                      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                      "x-ig-app-id": "936619743392459",
                      "x-csrftoken": csrf,
                      "Cookie": ck,
                      "Accept": "*/*",
                    },
                  }
                );
                if (r.status === 404) return { username, status: "die" };
                if (r.status === 429) return { username, status: "rate_limit" };
                if (r.status === 200) {
                  const d = await r.json().catch(() => ({}));
                  const usr = d && d.data && d.data.user;
                  return { username, status: usr ? "live" : "die" };
                }
                return { username, status: "error" };
              } catch (_) {
                return { username, status: "error" };
              }
            })
          );
          return jsonResponse({ ok: true, taskStatus: "done", mode: "bait", results }, 200, corsHeaders);
        }

        try {
          const results = await Promise.all(
            usernames.map(async (username, idx) => {
              if (!username || username.length > 30 || !/^[A-Za-z0-9._]+$/.test(username)) {
                return { username, status: "die" };
              }
              const uLow = username.toLowerCase();
              const ua = idx % 2 === 0
                ? "WhatsApp/2.23.20.0"
                : "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
              try {
                const r = await fetch("https://www.instagram.com/" + encodeURIComponent(username) + "/", {
                  method: "GET",
                  headers: { "User-Agent": ua, "Accept-Language": "en-US,en;q=0.9" },
                  redirect: "follow",
                });
                if ((r.url || "").toLowerCase().includes("/accounts/login")) {
                  return { username, status: "error" };
                }
                if (r.status === 404) return { username, status: "die" };
                if (r.status !== 200) return { username, status: "error" };
                const reader = r.body && r.body.getReader ? r.body.getReader() : null;
                let headHtml = "";
                let foundHeadEnd = false;
                if (reader) {
                  const dec = new TextDecoder();
                  let total = 0;
                  while (total < 163840) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    total += value.byteLength;
                    const chunk = dec.decode(value, { stream: true });
                    headHtml += chunk;
                    if (chunk.includes('property="og:title"') || chunk.includes("</head>")) {
                      if (chunk.includes("</head>")) foundHeadEnd = true;
                      try { await reader.cancel(); } catch (_) {}
                      break;
                    }
                  }
                } else {
                  headHtml = (await r.text()).slice(0, 163840);
                  foundHeadEnd = headHtml.toLowerCase().includes("</head>");
                }
                const hl = headHtml.toLowerCase();
                if (hl.includes('property="og:title"')) {
                  if (
                    hl.includes("&#064;" + uLow) ||
                    hl.includes("@" + uLow) ||
                    hl.includes("instagram profile") ||
                    hl.includes("instagram photos and videos")
                  ) {
                    return { username, status: "live" };
                  }
                }
                if (foundHeadEnd) return { username, status: "die" };
                return { username, status: "error" };
              } catch (_) {
                return { username, status: "error" };
              }
            })
          );
          return jsonResponse({ ok: true, taskStatus: "done", results }, 200, corsHeaders);
        } catch (_) {
          return jsonResponse({ ok: false, error: "Lỗi kết nối máy chủ kiểm tra." }, 502, corsHeaders);
        }
      }

      if (request.method === "GET") {
        const id = String(url.searchParams.get("id") || "").trim();
        if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) {
          return jsonResponse({ ok: false, error: "Mã phiên kiểm tra không hợp lệ." }, 400, corsHeaders);
        }

        try {
          const upstream = await fetch("https://api.hstockplus.com/api/tools/ig-check/" + id, {
            headers: {
              "Origin": "https://hstockplus.com",
              "Referer": "https://hstockplus.com/instagram-checker",
              "User-Agent": "Mozilla/5.0",
            },
          });
          const data = await upstream.json();
          return jsonResponse(data, upstream.status, corsHeaders);
        } catch (_) {
          return jsonResponse({ ok: false, error: "Lỗi kết nối máy chủ kiểm tra." }, 502, corsHeaders);
        }
      }

      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
    }

    // Facebook Live Checker API (POST /api/fb-check)
    if (url.pathname === "/api/fb-check") {
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
      }

      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
      }

      const rawList = body && Array.isArray(body.uids) ? body.uids : null;
      if (!rawList || rawList.length === 0) {
        return jsonResponse({ ok: false, error: "Danh sách UID trống." }, 400, corsHeaders);
      }

      const uids = rawList
        .map((u) => String(u || "").trim())
        .filter((u) => u.length > 0)
        .slice(0, 50);

      if (uids.length === 0) {
        return jsonResponse({ ok: false, error: "Không có UID hợp lệ." }, 400, corsHeaders);
      }

      const results = await Promise.all(
        uids.map(async (uid) => {
          try {
            const res = await fetch(
              `https://graph.facebook.com/${encodeURIComponent(uid)}/picture?type=normal`,
              {
                method: "GET",
                redirect: "manual",
              }
            );
            const loc = res.headers.get("location") || "";
            const isDie =
              !loc ||
              loc.includes("static.xx.fbcdn.net") ||
              loc.includes("C5yt7Cqf3zU");
            return { uid, status: isDie ? "die" : "live" };
          } catch (_) {
            return { uid, status: "die" };
          }
        })
      );

      return jsonResponse({ ok: true, results }, 200, corsHeaders);
    }

    // Facebook Business Manager Checker Proxy (POST /api/bm-check)
    if (url.pathname === "/api/bm-check") {
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
      }
      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
      }
      const bid = String((body && body.bid) || "").trim();
      const token = String((body && body.token) || "").trim();
      if (!/^\d{10,22}$/.test(bid) || !token) {
        return jsonResponse({ ok: false, error: "Thiếu BM ID hoặc Token EAAG." }, 400, corsHeaders);
      }
      const fullFields = "id,name,created_time,timezone_id,verification_status,allow_page_management_in_www,sharing_eligibility_status,can_create_ad_account,primary_page{name,id},business_users{id,name},owned_ad_accounts{account_id,account_status}";
      const basicFields = "id,name,created_time,timezone_id,verification_status,allow_page_management_in_www,sharing_eligibility_status,can_create_ad_account";
      try {
        let res = await fetch(`https://graph.facebook.com/v20.0/${bid}?fields=${encodeURIComponent(fullFields)}&access_token=${encodeURIComponent(token)}`, { headers: { "User-Agent": "Mozilla/5.0" } });
        let data = await res.json().catch(() => ({}));
        if (!res.ok || data.error) {
          const res2 = await fetch(`https://graph.facebook.com/v20.0/${bid}?fields=${encodeURIComponent(basicFields)}&access_token=${encodeURIComponent(token)}`, { headers: { "User-Agent": "Mozilla/5.0" } });
          const data2 = await res2.json().catch(() => ({}));
          if (res2.ok && !data2.error) {
            res = res2;
            data = data2;
          }
        }
        return jsonResponse({ ok: res.ok && !data.error, status: res.status, data }, 200, corsHeaders);
      } catch (_) {
        return jsonResponse({ ok: false, error: "Không thể kết nối máy chủ Facebook." }, 502, corsHeaders);
      }
    }

    // Facebook Business Manager Invite Link Checker (POST /api/bm-link-check)
    if (url.pathname === "/api/bm-link-check") {
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
      }
      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
      }
      const rawLinks = body && Array.isArray(body.links) ? body.links : null;
      if (!rawLinks || rawLinks.length === 0) {
        return jsonResponse({ ok: false, error: "Danh sách link trống." }, 400, corsHeaders);
      }
      const cookie = String((body && body.cookie) || "").trim();
      const links = rawLinks
        .map((l) => String(l || "").trim())
        .filter((l) => l.length > 0)
        .slice(0, 15);

      if (links.length === 0) {
        return jsonResponse({ ok: false, error: "Không có link hợp lệ." }, 400, corsHeaders);
      }

      const dieMarkers = [
        "invitation has expired",
        "already been accepted",
        "no longer valid",
        "link is invalid",
        "lời mời đã hết hạn",
        "không còn hợp lệ",
        "something went wrong",
        "page isn't available",
        "page isn&#039;t available",
      ];

      const decodeTitle = (str) =>
        String(str || "")
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#039;/g, "'")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/\s+/g, " ")
          .trim();

      const results = await Promise.all(
        links.map(async (rawLine) => {
          const urlMatch = rawLine.match(/https?:\/\/[^\s|]+/i);
          const targetUrl = urlMatch ? urlMatch[0] : (/^(fb\.me|business\.facebook\.com)\//i.test(rawLine) ? "https://" + rawLine.split(/[\s|]/)[0] : rawLine);
          const fallbackIdMatch = rawLine.match(/\b(\d{12,20})\b/);
          const fallbackId = fallbackIdMatch ? fallbackIdMatch[1] : "";

          if (!/^https?:\/\/(www\.)?(fb\.me|business\.facebook\.com|facebook\.com)\//i.test(targetUrl)) {
            return {
              link: targetUrl,
              finalUrl: "",
              status: "die",
              bmId: fallbackId,
              bmName: "",
              reason: "Link không đúng định dạng FB/BM",
            };
          }

          try {
            const headers = {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
              "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
              "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
              "Sec-Fetch-Dest": "document",
              "Sec-Fetch-Mode": "navigate",
              "Sec-Fetch-Site": "none",
              "Upgrade-Insecure-Requests": "1",
            };
            if (cookie) {
              const cleanCk = cookie.replace(/(xs=)([^;]+)/i, (_, p, v) => p + v.replace(/:/g, "%3A"));
              headers["Cookie"] = cleanCk;
            }
            const res = await fetch(targetUrl, {
              redirect: "follow",
              headers,
            });
            const finalUrl = res.url || targetUrl;
            const html = await res.text().catch(() => "");
            const htmlLower = html.toLowerCase();

            // 1. Extract bmId from finalUrl query params
            let bmId = "";
            try {
              const parsedFinal = new URL(finalUrl);
              for (const param of ["business_id", "bm_id", "id"]) {
                const v = (parsedFinal.searchParams.get(param) || "").trim();
                if (/^\d{12,20}$/.test(v)) {
                  bmId = v;
                  break;
                }
              }
            } catch (_) {}

            // 2. Extract bmId from HTML body regex
            if (!bmId && html) {
              const idPatterns = [
                /"businessID"\s*:\s*"(\d{12,20})"/,
                /"business_id"\s*:\s*"?(\d{12,20})"?/,
                /business_id=(\d{12,20})/,
                /"entity_id"\s*:\s*"?(\d{12,20})"?/,
              ];
              for (const re of idPatterns) {
                const m = html.match(re);
                if (m && m[1]) {
                  bmId = m[1];
                  break;
                }
              }
            }

            // 3. Fallback to original input line
            if (!bmId && fallbackId) {
              bmId = fallbackId;
            }

            // Extract bmName
            let bmName = "";
            const nameMatch = html.match(/"businessName"\s*:\s*"([^"]+)"/) || html.match(/"business_name"\s*:\s*"([^"]+)"/);
            if (nameMatch && nameMatch[1]) {
              bmName = nameMatch[1].replace(/\\u([0-9a-fA-F]{4})/g, (_, g) => String.fromCharCode(parseInt(g, 16)));
            } else {
              const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
              if (titleMatch && titleMatch[1]) {
                const t = decodeTitle(titleMatch[1]);
                if (t && !/^(facebook|log in|meta business suite|meta for business|error)/i.test(t)) {
                  bmName = t;
                }
              }
            }

            // Determine status
            let status = "die";
            let reason = "";
            const matchedMarker = dieMarkers.find((m) => htmlLower.includes(m));
            if (res.status === 404 || res.status === 410) {
              status = "die";
              reason = `HTTP ${res.status}`;
            } else if (matchedMarker) {
              status = "die";
              reason = "Link hết hạn / đã dùng / không hợp lệ";
            } else if (
              res.status === 200 &&
              (finalUrl.toLowerCase().includes("business.facebook.com/invitation") ||
                htmlLower.includes("invitation") ||
                htmlLower.includes("business_id"))
            ) {
              status = "live";
              reason = "Link mời hoạt động";
            } else {
              status = "die";
              reason = `HTTP ${res.status}`;
            }

            return {
              link: targetUrl,
              finalUrl,
              status,
              bmId,
              bmName,
              reason,
            };
          } catch (_) {
            return {
              link: targetUrl,
              finalUrl: "",
              status: "die",
              bmId: fallbackId,
              bmName: "",
              reason: "Lỗi kết nối",
            };
          }
        })
      );

      return jsonResponse({ ok: true, results }, 200, corsHeaders);
    }

    // Facebook Get UID API (GET /api/get-uid?q=... & POST /api/get-uid)
    if (url.pathname === "/api/get-uid") {
      const extractSlugOrUid = (raw) => {
        const q = String(raw || "").trim();
        if (!q) return { slug: "", directUid: "" };
        if (/^\d{5,20}$/.test(q)) return { slug: q, directUid: q };

        const profileMatch = q.match(/profile\.php\?[^#]*\bid=(\d{5,20})/i) || q.match(/[?&]id=(\d{5,20})/i);
        if (profileMatch) return { slug: profileMatch[1], directUid: profileMatch[1] };

        let candidate = q;
        if (/^(https?:\/\/|www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.me)\//i.test(q) || /^https?:\/\//i.test(q)) {
          try {
            const parsed = new URL(/^https?:\/\//i.test(q) ? q : "https://" + q);
            const parts = parsed.pathname.split("/").map((p) => p.trim()).filter(Boolean);
            if (parts.length > 0) {
              const lastPart = parts[parts.length - 1];
              if (/^\d{5,20}$/.test(lastPart)) {
                return { slug: lastPart, directUid: lastPart };
              }
              candidate = parts[0];
            } else {
              candidate = "";
            }
          } catch (_) {
            candidate = q.replace(/^https?:\/\/[^/]+\//i, "").split(/[/?#]/)[0];
          }
        } else {
          candidate = q.split(/[/?#]/)[0];
        }

        const slug = candidate.replace(/^@+/, "").trim();
        if (/^\d{5,20}$/.test(slug)) return { slug, directUid: slug };
        return { slug, directUid: "" };
      };

      const resolveOne = async (rawQuery) => {
        const query = String(rawQuery || "").trim();
        const { slug, directUid } = extractSlugOrUid(query);
        if (directUid) {
          return { query, slug, uid: directUid };
        }
        if (!slug) {
          return { query, slug: "", uid: "" };
        }
        try {
          const upstream = await fetch(
            "https://getuid.live/get_uid/" + encodeURIComponent(slug),
            {
              headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Referer": "https://getuid.live/",
              },
            }
          );
          if (!upstream.ok) {
            return { query, slug, uid: "" };
          }
          const data = await upstream.json();
          const uid = data && data.uid ? String(data.uid).trim() : "";
          return { query, slug, uid };
        } catch (_) {
          return { query, slug, uid: "" };
        }
      };

      if (request.method === "GET") {
        const q = String(url.searchParams.get("q") || "").trim();
        if (!q) {
          return jsonResponse({ ok: false, error: "Thiếu tham số q." }, 400, corsHeaders);
        }
        const res = await resolveOne(q);
        return jsonResponse({ ok: true, query: res.query, slug: res.slug, uid: res.uid }, 200, corsHeaders);
      }

      if (request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
        }

        const rawItems = body && Array.isArray(body.items) ? body.items : null;
        if (!rawItems || rawItems.length === 0) {
          return jsonResponse({ ok: false, error: "Danh sách liên kết trống." }, 400, corsHeaders);
        }

        const items = rawItems
          .map((item) => String(item || "").trim())
          .filter((item) => item.length > 0)
          .slice(0, 20);

        if (items.length === 0) {
          return jsonResponse({ ok: false, error: "Không có liên kết hợp lệ." }, 400, corsHeaders);
        }

        const results = await Promise.all(items.map(resolveOne));
        return jsonResponse({ ok: true, results }, 200, corsHeaders);
      }

      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
    }

    // Branded URL Shortener API (POST/GET /api/short)
    if (url.pathname === "/api/short") {
      if (request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
        }

        const targetUrl = String((body && body.url) || "").trim();
        if (!targetUrl || targetUrl.length > 2048 || !/^https?:\/\//i.test(targetUrl)) {
          return jsonResponse(
            { ok: false, error: "Link gốc phải bắt đầu bằng http:// hoặc https:// (tối đa 2048 ký tự)." },
            400,
            corsHeaders
          );
        }
        try {
          new URL(targetUrl);
        } catch (_) {
          return jsonResponse({ ok: false, error: "Định dạng URL không hợp lệ." }, 400, corsHeaders);
        }

        const rawAlias = String((body && body.alias) || "").trim();
        let code = "";
        if (rawAlias) {
          if (!/^[a-zA-Z0-9_-]{3,24}$/.test(rawAlias)) {
            return jsonResponse(
              { ok: false, error: "Đuôi tùy chỉnh chỉ gồm chữ, số, gạch ngang/dưới (3–24 ký tự)." },
              400,
              corsHeaders
            );
          }
          const exists = await env.MAIL_KV.get("short:" + rawAlias);
          if (exists) {
            return jsonResponse(
              { ok: false, error: "Đuôi link này đã có người dùng, hãy chọn tên khác." },
              409,
              corsHeaders
            );
          }
          code = rawAlias;
        } else {
          const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
          for (let attempt = 0; attempt < 6; attempt++) {
            const rand = new Uint8Array(6);
            crypto.getRandomValues(rand);
            let cand = "";
            for (let i = 0; i < 6; i++) {
              cand += chars[rand[i] % chars.length];
            }
            const exists = await env.MAIL_KV.get("short:" + cand);
            if (!exists) {
              code = cand;
              break;
            }
          }
          if (!code) {
            return jsonResponse({ ok: false, error: "Không thể tạo mã rút gọn duy nhất." }, 503, corsHeaders);
          }
        }

        const rawTtl = Number(body && body.ttl);
        const ttl = Number.isFinite(rawTtl) && rawTtl > 0
          ? Math.min(2592000, Math.max(60, Math.floor(rawTtl)))
          : 0;

        const record = {
          url: targetUrl,
          clicks: 0,
          password: String((body && body.password) || "").trim(),
          createdAt: Date.now(),
        };

        if (ttl > 0) {
          await env.MAIL_KV.put("short:" + code, JSON.stringify(record), { expirationTtl: ttl });
        } else {
          await env.MAIL_KV.put("short:" + code, JSON.stringify(record));
        }

        return jsonResponse(
          { ok: true, code, shortUrl: "https://ledinhlinh.cv/s/#" + code },
          200,
          corsHeaders
        );
      }

      if (request.method === "GET") {
        const code = String(url.searchParams.get("code") || "").trim();
        if (!/^[a-zA-Z0-9_-]{3,24}$/.test(code)) {
          return jsonResponse({ ok: false, error: "Mã rút gọn không hợp lệ." }, 400, corsHeaders);
        }

        const data = await env.MAIL_KV.get("short:" + code, "json");
        if (!data || typeof data.url !== "string") {
          return jsonResponse(
            { ok: false, error: "Link rút gọn không tồn tại hoặc đã hết hạn." },
            404,
            corsHeaders
          );
        }

        const info = url.searchParams.get("info");
        if (info === "1") {
          return jsonResponse(
            { ok: true, code, clicks: data.clicks || 0, locked: !!data.password },
            200,
            corsHeaders
          );
        }

        const pw = String(url.searchParams.get("pw") || "").trim();
        if (data.password && pw !== data.password) {
          return jsonResponse(
            { ok: true, locked: true, wrongPw: !!pw, clicks: data.clicks || 0 },
            200,
            corsHeaders
          );
        }

        data.clicks = (data.clicks || 0) + 1;
        await env.MAIL_KV.put("short:" + code, JSON.stringify(data));

        return jsonResponse(
          { ok: true, locked: false, url: data.url, clicks: data.clicks },
          200,
          corsHeaders
        );
      }

      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
    }

    // TikTok No-Watermark Video & Info API (POST /api/tiktok)
    if (url.pathname === "/api/tiktok") {
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
      }

      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
      }

      const targetUrl = String((body && body.url) || "").trim();
      if (
        !targetUrl ||
        !/(?:^|\/\/|\.)(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)(?:\/|$)/i.test(targetUrl)
      ) {
        return jsonResponse(
          { ok: false, error: "Link không hợp lệ. Vui lòng nhập link tiktok.com, vt.tiktok.com hoặc vm.tiktok.com." },
          400,
          corsHeaders
        );
      }

      try {
        const res = await fetch(
          "https://www.tikwm.com/api/?url=" + encodeURIComponent(targetUrl) + "&hd=1",
          {
            headers: {
              "User-Agent": "Mozilla/5.0",
            },
          }
        );
        const json = await res.json().catch(() => null);
        if (json && json.code === 0 && json.data) {
          const d = json.data;
          return jsonResponse(
            {
              ok: true,
              data: {
                id: d.id,
                title: d.title,
                cover: d.cover,
                play: d.play,
                hdplay: d.hdplay || d.play,
                music: d.music,
                music_title: (d.music_info && d.music_info.title) || "",
                duration: d.duration,
                play_count: d.play_count,
                digg_count: d.digg_count,
                comment_count: d.comment_count,
                share_count: d.share_count,
                author: {
                  unique_id: (d.author && d.author.unique_id) || "",
                  nickname: (d.author && d.author.nickname) || "",
                  avatar: (d.author && d.author.avatar) || "",
                },
                images: Array.isArray(d.images) ? d.images : [],
              },
            },
            200,
            corsHeaders
          );
        }
        return jsonResponse(
          { ok: false, error: "Không tìm thấy video TikTok hoặc link không hợp lệ." },
          400,
          corsHeaders
        );
      } catch (_) {
        return jsonResponse(
          { ok: false, error: "Không tìm thấy video TikTok hoặc link không hợp lệ." },
          400,
          corsHeaders
        );
      }
    }

    // Secret Auto-Destruct Chat Room API (GET/POST/DELETE /api/room)
    if (url.pathname === "/api/room") {
      const ROOM_RE = /^[a-zA-Z0-9_-]{4,24}$/;

      if (request.method === "GET") {
        const room = String(url.searchParams.get("room") || "").trim();
        if (!ROOM_RE.test(room)) {
          return jsonResponse({ ok: false, error: "Mã phòng không hợp lệ." }, 400, corsHeaders);
        }
        const messages = (await env.MAIL_KV.get("room:" + room, "json")) || [];
        return jsonResponse({ ok: true, room, messages }, 200, corsHeaders);
      }

      if (request.method === "POST") {
        let body;
        try {
          body = JSON.parse(await request.text());
        } catch (_) {
          return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
        }

        const room = String((body && body.room) || "").trim();
        if (!ROOM_RE.test(room)) {
          return jsonResponse({ ok: false, error: "Mã phòng không hợp lệ." }, 400, corsHeaders);
        }

        const rawType = String((body && body.type) || "text").trim().toLowerCase();
        const allowedTypes = new Set(["text", "sticker", "system", "reply", "img", "vid", "pin", "unpin"]);
        const type = allowedTypes.has(rawType) ? rawType : "text";

        const maxLen = (type === "img" || type === "vid") ? 1800000 : 4000;
        const name = String((body && body.name) || "Ẩn danh").trim().slice(0, 24) || "Ẩn danh";
        const text = String((body && body.text) || "").trim().slice(0, maxLen);
        if (!text && type !== "unpin") {
          return jsonResponse({ ok: false, error: "Tin nhắn không được để trống." }, 400, corsHeaders);
        }

        const rawTtl = Number(body && body.ttl);
        const ttl =
          !Number.isFinite(rawTtl) || rawTtl <= 0
            ? 86400
            : Math.min(2592000, Math.max(3600, Math.floor(rawTtl)));

        const key = "room:" + room;
        const existing = (await env.MAIL_KV.get(key, "json")) || [];
        const id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
        existing.push({ id, name, text, type, ts: Date.now() });
        const messages = existing.slice(-100);
        await env.MAIL_KV.put(key, JSON.stringify(messages), { expirationTtl: ttl });
        return jsonResponse({ ok: true, messages }, 200, corsHeaders);
      }

      if (request.method === "DELETE") {
        const room = String(url.searchParams.get("room") || "").trim();
        if (!ROOM_RE.test(room)) {
          return jsonResponse({ ok: false, error: "Mã phòng không hợp lệ." }, 400, corsHeaders);
        }
        await env.MAIL_KV.delete("room:" + room);
        return jsonResponse({ ok: true }, 200, corsHeaders);
      }

      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
    }

    // WebRTC Signaling API for Secret Room (GET/POST/DELETE /api/room-signal)
    if (url.pathname === "/api/room-signal") {
      const ROOM_RE = /^[a-zA-Z0-9_-]{4,24}$/;
      const ALLOWED_KINDS = new Set(["offer", "answer", "ice", "hangup", "ring"]);

      if (request.method === "GET") {
        const room = String(url.searchParams.get("room") || "").trim();
        if (!ROOM_RE.test(room)) {
          return jsonResponse({ ok: false, error: "Mã phòng không hợp lệ." }, 400, corsHeaders);
        }
        const since = Number(url.searchParams.get("since") || 0) || 0;
        const all = (await env.MAIL_KV.get("sig:" + room, "json")) || [];
        const signals = all.filter((s) => s && Number(s.ts) > since);
        return jsonResponse({ ok: true, signals }, 200, corsHeaders);
      }

      if (request.method === "POST") {
        let body;
        try {
          body = JSON.parse(await request.text());
        } catch (_) {
          return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400, corsHeaders);
        }

        const room = String((body && body.room) || "").trim();
        if (!ROOM_RE.test(room)) {
          return jsonResponse({ ok: false, error: "Mã phòng không hợp lệ." }, 400, corsHeaders);
        }

        const kind = String((body && body.kind) || "").trim().toLowerCase();
        if (!ALLOWED_KINDS.has(kind)) {
          return jsonResponse({ ok: false, error: "Loại tín hiệu không hợp lệ." }, 400, corsHeaders);
        }

        const from = String((body && body.from) || "Ẩn danh").trim().slice(0, 48) || "Ẩn danh";
        const key = "sig:" + room;
        const existing = (await env.MAIL_KV.get(key, "json")) || [];
        const id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
        existing.push({
          id,
          from,
          kind,
          data: body.data !== undefined ? body.data : null,
          ts: Date.now(),
        });
        const signals = existing.slice(-40);
        await env.MAIL_KV.put(key, JSON.stringify(signals), { expirationTtl: 120 });
        return jsonResponse({ ok: true }, 200, corsHeaders);
      }

      if (request.method === "DELETE") {
        const room = String(url.searchParams.get("room") || "").trim();
        if (!ROOM_RE.test(room)) {
          return jsonResponse({ ok: false, error: "Mã phòng không hợp lệ." }, 400, corsHeaders);
        }
        await env.MAIL_KV.delete("sig:" + room);
        return jsonResponse({ ok: true }, 200, corsHeaders);
      }

      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
    }

    return new Response("ledinhlinh.cv Mail API OK", { headers: corsHeaders });
  },
};
