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
MAX_WORKERS = int(os.getenv("MAX_WORKERS", "60"))

_SESSION = requests.Session()
_ADAPTER = HTTPAdapter(pool_connections=80, pool_maxsize=80, max_retries=0)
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


IG_DIRECT_URL = "https://i.instagram.com/api/v1/users/web_profile_info/?username="


def check_one(username: str, proxies_list: list[str]) -> dict:
    # 1. Fast direct Instagram check via residential proxy (~0.2-0.4s)
    if proxies_list:
        for _ in range(2):
            px = random.choice(proxies_list)
            proxy_cfg = {"http": px, "https": px}
            try:
                r = _SESSION.get(
                    IG_DIRECT_URL + username,
                    headers={
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                        "x-ig-app-id": "936619743392459",
                        "Accept": "*/*",
                    },
                    proxies=proxy_cfg,
                    timeout=5,
                )
                if r.status_code == 404:
                    return {"username": username, "status": "die"}
                if r.status_code == 200:
                    d = r.json() if r.content else {}
                    usr = (d.get("data") or {}).get("user")
                    return {"username": username, "status": "live" if usr else "die"}
            except Exception:
                continue

    # 2. Automatic fallback to tools.dvpro.vn via proxy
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
                timeout=6,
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

    body = request.get_json(silent=True) or {}
    raw_list = body.get("usernames")
    if not isinstance(raw_list, list) or not raw_list:
        return add_cors(make_response(jsonify({"ok": False, "error": "Danh sách username trống."}), 400))

    usernames = [str(u or "").strip().lstrip("@") for u in raw_list if str(u or "").strip()][:100]
    proxies_list = load_proxies()

    workers = min(MAX_WORKERS, max(1, len(usernames)))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(lambda u: check_one(u, proxies_list), usernames))

    return add_cors(jsonify({"ok": True, "taskStatus": "done", "results": results}))


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8080"))
    app.run(host="0.0.0.0", port=port)
