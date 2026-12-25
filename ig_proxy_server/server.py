"""
Backend xoay Proxy cho Check Live Instagram (ledinhlinh.cv/check-ig/)
- Trien khai mien phi len Render / Railway / VPS
- Dat bien moi truong IG_PROXIES (moi dong 1 proxy dang host:port:user:pass)
"""

import os
import random
from concurrent.futures import ThreadPoolExecutor

import requests
from requests.adapters import HTTPAdapter
from flask import Flask, jsonify, make_response, request

app = Flask(__name__)

ALLOWED_ORIGINS = {
    "https://ledinhlinh.cv",
    "https://www.ledinhlinh.cv",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
}
UPSTREAM_URL = "https://tools.dvpro.vn/check_usname_instagram/api.php"
MAX_WORKERS = int(os.getenv("MAX_WORKERS", "100"))

_SESSION = requests.Session()
_ADAPTER = HTTPAdapter(pool_connections=150, pool_maxsize=150, max_retries=0)
_SESSION.mount("http://", _ADAPTER)
_SESSION.mount("https://", _ADAPTER)


def load_proxies() -> list[str]:
    raw = os.getenv("IG_PROXIES", "").strip()
    if not raw:
        return []
    proxies = []
    for line in raw.replace(",", "\n").splitlines():
        s = line.strip()
        if not s:
            continue
        if s.startswith("http://") or s.startswith("https://"):
            proxies.append(s)
            continue
        parts = s.split(":")
        if len(parts) == 4:
            host, port, user, pwd = parts
            proxies.append(f"http://{user}:{pwd}@{host}:{port}")
        elif len(parts) == 2:
            host, port = parts
            proxies.append(f"http://{host}:{port}")
    return proxies


def add_cors(resp):
    origin = request.headers.get("Origin", "")
    if origin in ALLOWED_ORIGINS or origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:"):
        resp.headers["Access-Control-Allow-Origin"] = origin
    else:
        resp.headers["Access-Control-Allow-Origin"] = "https://ledinhlinh.cv"
    resp.headers["Vary"] = "Origin"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return resp


IG_PROFILE_URL = "https://www.instagram.com/{username}/"
IG_BOT_UAS = [
    "WhatsApp/2.23.20.0",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
]


def check_one(username: str, proxies_list: list[str], cookies_list: list[str] = None) -> dict:
    # Invalid IG username format (>30 chars or bad chars) is immediately DIE
    import re as _re
    if not username or len(username) > 30 or not _re.match(r"^[A-Za-z0-9._]+$", username):
        return {"username": username, "status": "die"}

    # 1. Primary: Fast OG-Meta Profile Preview (no cookie needed, zero false DIE)
    # Reads full <head> (up to 160KB). Any proxy login-redirect is retried.
    # Requires 2 consecutive clean non-og:title confirmations before declaring DIE.
    u_low = username.lower()
    die_votes = 0
    for attempt in range(4):
        proxy_cfg = None
        if proxies_list:
            px = random.choice(proxies_list)
            proxy_cfg = {"http": px, "https": px}
        ua = IG_BOT_UAS[attempt % len(IG_BOT_UAS)]
        try:
            with _SESSION.get(
                IG_PROFILE_URL.format(username=username),
                headers={"User-Agent": ua, "Accept-Language": "en-US,en;q=0.9"},
                proxies=proxy_cfg,
                timeout=4.5,
                stream=True,
                allow_redirects=True,
            ) as r:
                if "/accounts/login" in (r.url or "").lower():
                    continue
                if r.status_code == 404:
                    return {"username": username, "status": "die"}
                if r.status_code != 200:
                    continue
                chunks = []
                total = 0
                found_head_end = False
                for ch in r.iter_content(chunk_size=16384, decode_unicode=False):
                    if not ch:
                        break
                    chunks.append(ch)
                    total += len(ch)
                    if b'property="og:title"' in ch:
                        break
                    if b"</head>" in ch:
                        found_head_end = True
                        break
                    if total >= 163840:
                        break
                head_html = b"".join(chunks).decode("utf-8", errors="ignore")
                hl = head_html.lower()
                if 'property="og:title"' in hl:
                    if f"&#064;{u_low}" in hl or f"@{u_low}" in hl or "instagram profile" in hl or "instagram photos and videos" in hl:
                        return {"username": username, "status": "live"}
                if found_head_end and "login" not in (r.url or "").lower():
                    die_votes += 1
                    if die_votes >= 2:
                        return {"username": username, "status": "die"}
        except Exception:
            continue

    # 2. Automatic fallback to upstream via rotating residential proxy
    attempts = 2 if proxies_list else 1
    for _ in range(attempts):
        proxy_cfg = None
        if proxies_list:
            px = random.choice(proxies_list)
            proxy_cfg = {"http": px, "https": px}
        try:
            r = _SESSION.post(
                UPSTREAM_URL,
                json={"username": username},
                headers={
                    "Content-Type": "application/json",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                },
                proxies=proxy_cfg,
                timeout=4,
            )
            if r.status_code == 429:
                continue
            data = r.json() if r.content else {}
            st = str(data.get("status", "")).upper()
            if st == "LIVE":
                return {"username": username, "status": "live"}
            if st == "DIE":
                return {"username": username, "status": "die"}
        except Exception:
            continue
    return {"username": username, "status": "error"}


@app.route("/", methods=["GET"])
def health():
    proxies = load_proxies()
    return add_cors(jsonify({"ok": True, "proxies_loaded": len(proxies)}))


@app.route("/api/ig-check", methods=["POST", "OPTIONS"])
def ig_check():
    if request.method == "OPTIONS":
        return add_cors(make_response("", 204))

    body = request.get_json(force=True, silent=True) or {}
    raw_list = body.get("usernames")
    if not isinstance(raw_list, list) or not raw_list:
        return add_cors(make_response(jsonify({"ok": False, "error": "Danh sách username trống."}), 400))

    usernames = [str(u or "").strip().lstrip("@") for u in raw_list if str(u or "").strip()][:100]
    cookies_list = [str(c).strip() for c in (body.get("cookies") or []) if "sessionid=" in str(c)]
    proxies_list = load_proxies()

    workers = min(MAX_WORKERS, max(1, len(usernames)))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(lambda u: check_one(u, proxies_list, cookies_list), usernames))

    return add_cors(jsonify({"ok": True, "taskStatus": "done", "results": results}))


@app.route("/api/bm-link-check", methods=["POST", "OPTIONS"])
def bm_link_check():
    if request.method == "OPTIONS":
        return add_cors(make_response("", 204))
    body = request.get_json(force=True, silent=True) or {}
    raw_links = body.get("links") or []
    cookie = str(body.get("cookie") or "").strip()
    if cookie:
        import re as _re
        cookie = _re.sub(r"(xs=)([^;]+)", lambda m: m.group(1) + m.group(2).replace(":", "%3A"), cookie, flags=_re.I)
    proxies_list = load_proxies()
    import re
    die_markers = [
        "invitation has expired", "already been accepted", "no longer valid",
        "link is invalid", "lời mời đã hết hạn", "không còn hợp lệ",
        "something went wrong", "page isn't available",
    ]
    def check_link(raw_line):
        m_url = re.search(r"https?://[^\s|]+", str(raw_line or ""), re.I)
        target = m_url.group(0) if m_url else str(raw_line or "").strip()
        m_fb = re.search(r"\b(\d{12,20})\b", str(raw_line or ""))
        fb_id = m_fb.group(1) if m_fb else ""
        px_cfg = None
        if proxies_list:
            px = random.choice(proxies_list)
            px_cfg = {"http": px, "https": px}
        hdrs = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
            "Sec-Fetch-User": "?1",
            "Upgrade-Insecure-Requests": "1",
        }
        fetch_url = target
        if cookie:
            hdrs["Cookie"] = cookie
            if "business.facebook.com/invitation" in fetch_url and "chosen_account_type=" not in fetch_url:
                fetch_url += ("&" if "?" in fetch_url else "?") + "chosen_account_type=1"
        try:
            # Use fresh requests.get (never shared _SESSION cookie jar) and direct IP when cookie is provided
            r = requests.get(fetch_url, headers=hdrs, proxies=(None if cookie else px_cfg), timeout=15, allow_redirects=True)
            html = r.text or ""
            hl = html.lower()
            bm_id = ""
            for pat in [r'"businessID"\s*:\s*"(\d{12,20})"', r'"business_id"\s*:\s*"?(\d{12,20})"?', r'business_id=(\d{12,20})', r'"entity_id"\s*:\s*"?(\d{12,20})"?']:
                mm = re.search(pat, html)
                if mm:
                    bm_id = mm.group(1)
                    break
            if not bm_id:
                bm_id = fb_id
            bm_name = ""
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(r.url or "").query)
            if qs.get("invite_business_name"):
                bm_name = qs["invite_business_name"][0]
            if not bm_name:
                nm = re.search(r'"businessName"\s*:\s*"([^"]+)"', html) or re.search(r'"business_name"\s*:\s*"([^"]+)"', html)
                if nm:
                    bm_name = nm.group(1)
            has_invite_flow = "is_from_invitation_flow=1" in (r.url or "") or bool(qs.get("invite_business_name"))
            is_die = r.status_code in (404, 410) or any(k in hl for k in die_markers)
            status = "die" if is_die else ("live" if (bm_id or has_invite_flow or "invitation" in (r.url or "").lower()) else "die")
            return {"link": target, "finalUrl": r.url or target, "status": status, "bmId": bm_id, "bmName": bm_name, "reason": "Link hết hạn / không hợp lệ" if status == "die" else ""}
        except Exception:
            return {"link": target, "finalUrl": "", "status": "die", "bmId": fb_id, "bmName": "", "reason": "Lỗi kết nối"}

    links = [str(x).strip() for x in raw_links if str(x).strip()][:15]
    with ThreadPoolExecutor(max_workers=min(10, max(1, len(links)))) as pool:
        results = list(pool.map(check_link, links))
    return add_cors(jsonify({"ok": True, "results": results}))


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8080"))
    app.run(host="0.0.0.0", port=port)
