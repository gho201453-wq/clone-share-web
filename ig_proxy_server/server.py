"""
Backend xoay Proxy cho Check Live Instagram (ledinhlinh.cv/check-ig/)
- Trien khai mien phi len Render / Railway / VPS
- Dat bien moi truong IG_PROXIES (moi dong 1 proxy dang host:port:user:pass)
"""

import asyncio
import json
import os
import queue as std_queue
import random
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import aiohttp
import requests
from requests.adapters import HTTPAdapter
from flask import Flask, Response, jsonify, make_response, request, stream_with_context

app = Flask(__name__)

ALLOWED_ORIGINS = {
    "https://ledinhlinh.cv",
    "https://www.ledinhlinh.cv",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
}
UPSTREAM_URL = "https://tools.dvpro.vn/check_usname_instagram/api.php"
MAX_WORKERS = int(os.getenv("MAX_WORKERS", "150"))

_SESSION = requests.Session()
_ADAPTER = HTTPAdapter(pool_connections=200, pool_maxsize=200, max_retries=0)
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


_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, list[float]] = {}
RATE_LIMIT_MAX = int(os.getenv("RATE_LIMIT_MAX", "120"))
RATE_LIMIT_WINDOW = int(os.getenv("RATE_LIMIT_WINDOW", "60"))


@app.before_request
def _rate_limit_guard():
    if request.method == "OPTIONS" or request.path == "/":
        return None
    ip = (request.headers.get("CF-Connecting-IP") or request.headers.get("X-Forwarded-For") or request.remote_addr or "unknown").split(",")[0].strip()
    now = time.time()
    cutoff = now - RATE_LIMIT_WINDOW
    with _RATE_LOCK:
        hits = [t for t in _RATE_BUCKETS.get(ip, []) if t > cutoff]
        if len(hits) >= RATE_LIMIT_MAX:
            _RATE_BUCKETS[ip] = hits
            return add_cors(make_response(jsonify({"ok": False, "error": "Quá nhiều yêu cầu, vui lòng thử lại sau vài giây."}), 429))
        hits.append(now)
        _RATE_BUCKETS[ip] = hits
        if len(_RATE_BUCKETS) > 2000:
            for k in list(_RATE_BUCKETS.keys())[:500]:
                if not _RATE_BUCKETS[k] or _RATE_BUCKETS[k][-1] <= cutoff:
                    _RATE_BUCKETS.pop(k, None)
    return None


def add_cors(resp):
    origin = request.headers.get("Origin", "")
    if origin in ALLOWED_ORIGINS or origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:"):
        resp.headers["Access-Control-Allow-Origin"] = origin
    else:
        resp.headers["Access-Control-Allow-Origin"] = "https://ledinhlinh.cv"
    resp.headers["Vary"] = "Origin"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return resp


IG_PROFILE_URL = "https://www.instagram.com/{username}/"
IG_BOT_UAS = [
    "WhatsApp/2.23.20.0",
    "Discordbot/2.0",
    "TelegramBot (like TwitterBot)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
]
USERNAME_RE = re.compile(r"^[A-Za-z0-9._]{1,30}$")
MAX_CONCURRENCY = int(os.getenv("MAX_CONCURRENCY", "100"))
MAX_BATCH = int(os.getenv("MAX_BATCH", "600"))

_loop_lock = threading.Lock()
_bg_loop = None
_aio_session = None


def _get_loop() -> asyncio.AbstractEventLoop:
    global _bg_loop
    if _bg_loop is not None:
        return _bg_loop
    with _loop_lock:
        if _bg_loop is None:
            loop = asyncio.new_event_loop()
            t = threading.Thread(target=loop.run_forever, daemon=True)
            t.start()
            _bg_loop = loop
    return _bg_loop


async def _get_aio_session() -> aiohttp.ClientSession:
    global _aio_session
    if _aio_session is None or _aio_session.closed:
        conn = aiohttp.TCPConnector(
            limit=160,
            limit_per_host=140,
            ttl_dns_cache=300,
            keepalive_timeout=30,
            enable_cleanup_closed=True,
        )
        timeout = aiohttp.ClientTimeout(total=4.0, connect=2.0, sock_read=2.5)
        _aio_session = aiohttp.ClientSession(
            connector=conn,
            timeout=timeout,
            cookie_jar=aiohttp.DummyCookieJar(),
        )
    return _aio_session


async def check_one_async(session: aiohttp.ClientSession, sem: asyncio.Semaphore, username: str, proxies_list: list[str]) -> dict:
    if not username or not USERNAME_RE.match(username):
        return {"username": username, "status": "die"}

    u_low = username.lower()
    url = IG_PROFILE_URL.format(username=username)
    die_votes = 0
    async with sem:
        for attempt in range(4):
            ua = IG_BOT_UAS[(hash(username) + attempt) % len(IG_BOT_UAS)]
            px = proxies_list[(hash(username) + attempt) % len(proxies_list)] if proxies_list else None
            try:
                async with session.get(
                    url,
                    headers={"User-Agent": ua, "Accept-Language": "en-US,en;q=0.9"},
                    proxy=px,
                    allow_redirects=True,
                ) as r:
                    final_url = str(r.url).lower()
                    if "/accounts/login" in final_url:
                        continue
                    if r.status == 404:
                        return {"username": username, "status": "die"}
                    if r.status != 200:
                        continue
                    buf = bytearray()
                    found_head_end = False
                    async for chunk in r.content.iter_chunked(16384):
                        if not chunk:
                            break
                        buf.extend(chunk)
                        if b"</head>" in buf:
                            found_head_end = True
                            break
                        if len(buf) >= 163840:
                            break
                    hl = buf.decode("utf-8", errors="ignore").lower()
                    if 'property="og:title"' in hl:
                        if (
                            f"&#064;{u_low}" in hl
                            or f"@{u_low}" in hl
                            or "instagram profile" in hl
                            or "instagram photos and videos" in hl
                        ):
                            return {"username": username, "status": "live"}
                    if found_head_end and "login" not in final_url:
                        die_votes += 1
                        if die_votes >= 2:
                            return {"username": username, "status": "die"}
            except Exception:
                continue
    return {"username": username, "status": "error"}


async def _check_batch_async(usernames: list[str], proxies_list: list[str]) -> list[dict]:
    session = await _get_aio_session()
    sem = asyncio.Semaphore(MAX_CONCURRENCY)
    return await asyncio.gather(*(check_one_async(session, sem, u, proxies_list) for u in usernames))


FB_UID_RE = re.compile(r'fb://profile/(\d{1,20})|"(?:userID|entity_id|profile_id|owning_profile_id)"\s*:\s*"(\d{1,20})"')


_FB_ANCHORS_1000 = [
    (100000000000000, 1246406400),  # 2009-07-01
    (100001000000000, 1272672000),  # 2010-05-01
    (100002000000000, 1296518400),  # 2011-02-01
    (100003000000000, 1317427200),  # 2011-10-01
    (100004000000000, 1338508800),  # 2012-06-01
    (100005000000000, 1356998400),  # 2013-01-01
    (100006000000000, 1370044800),  # 2013-06-01
    (100007000000000, 1383264000),  # 2013-11-01
    (100008000000000, 1398902400),  # 2014-05-01
    (100009000000000, 1422748800),  # 2015-02-01
    (100010000000000, 1438387200),  # 2015-08-01
    (100012000000000, 1462060800),  # 2016-05-01
    (100015000000000, 1483228800),  # 2017-01-01
    (100022000000000, 1504224000),  # 2017-09-01
    (100028000000000, 1530403200),  # 2018-07-01
    (100035000000000, 1551398400),  # 2019-03-01
    (100046000000000, 1577836800),  # 2020-01-01
    (100058000000000, 1604188800),  # 2020-11-01
    (100070000000000, 1625097600),  # 2021-07-01
    (100082000000000, 1651363200),  # 2022-05-01
    (100095000000000, 1685577600),  # 2023-06-01
]
_FB_ANCHORS_615 = [
    (61550000000000, 1690848000),  # 2023-08-01
    (61555000000000, 1701388800),  # 2023-12-01
    (61560000000000, 1717200000),  # 2024-06-01
    (61566000000000, 1727740800),  # 2024-10-01
    (61572000000000, 1738368000),  # 2025-02-01
    (61579000000000, 1754006400),  # 2025-08-01
    (61586000000000, 1769904000),  # 2026-02-01
    (61594000000000, 1788220800),  # 2026-09-01
    (61598000000000, 1798156800),  # 2026-12-25
]


def _estimate_fb_year(uid: str) -> str:
    if not uid or not uid.isdigit():
        return ""
    import datetime as _dt
    n = int(uid)
    if n < 100000000:
        return "~2004–2008"
    anchors = _FB_ANCHORS_615 if uid.startswith("615") else (_FB_ANCHORS_1000 if uid.startswith("1000") else None)
    if not anchors:
        return ""
    if n <= anchors[0][0]:
        ts = anchors[0][1]
    elif n >= anchors[-1][0]:
        ts = anchors[-1][1]
    else:
        ts = anchors[-1][1]
        for i in range(len(anchors) - 1):
            u0, t0 = anchors[i]
            u1, t1 = anchors[i + 1]
            if u0 <= n <= u1:
                ratio = (n - u0) / max(1, (u1 - u0))
                ts = int(t0 + ratio * (t1 - t0))
                break
    d = _dt.datetime.fromtimestamp(ts, tz=_dt.timezone.utc)
    return f"~{d.month:02d}/{d.year}"


async def _fetch_fb_profile_info(session: aiohttp.ClientSession, uid: str, fallback_name: str = "", req_token: str = "", req_cookie: str = "", friends_only: bool = False) -> dict:
    info = {
        "name": fallback_name,
        "username": "",
        "birthday": "",
        "gender": "",
        "locale": "",
        "verified": False,
        "relationship": "",
        "updated_time": "",
        "created": "",
        "friends": None,
        "followers": None,
        "location": "",
    }
    token = "" if (friends_only or (req_cookie and not req_token)) else (req_token or os.getenv("FB_BAIT_TOKEN", "")).strip()
    cookie = (req_cookie or os.getenv("FB_BAIT_COOKIE", "")).strip()
    if cookie:
        cookie = re.sub(r"(xs=)([^;]+)", lambda m: m.group(1) + m.group(2).replace(":", "%3A"), cookie, flags=re.I)
        # Loai bo cac cap cookie chua ky tu JSON dac biet (vd: alsfid={"id":...}) gay loi header
        clean_parts = []
        for _p in cookie.split(";"):
            _p = _p.strip()
            if not _p or "=" not in _p:
                continue
            _k, _v = _p.split("=", 1)
            if _k.strip().lower() == "locale":
                continue
            if "{" in _v or '"' in _v:
                continue
            clean_parts.append(f"{_k.strip()}={_v.strip()}")
        clean_parts.append("locale=en_US")
        cookie = "; ".join(clean_parts)
    if not uid or not uid.isdigit():
        return info
    hdrs = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
    }
    if cookie:
        hdrs["Cookie"] = cookie
    if token and cookie:
        # Chay song song Graph API + Web Profile HTML cung luc (nhanh gap 2 lan!)
        async def _do_graph():
            field_sets = [
                "id,name,username,birthday,gender,is_verified,relationship_status,updated_time,subscribers.limit(0).summary(true),friends.limit(0).summary(true),location,hometown,locale",
                "id,name,username,birthday,gender,is_verified,relationship_status,updated_time,location,hometown,locale",
            ]
            for fields in field_sets:
                url = f"https://graph.facebook.com/{uid}?fields={fields}&access_token={token}"
                try:
                    async with session.get(url, headers=hdrs, timeout=aiohttp.ClientTimeout(total=8)) as r:
                        if r.status != 200:
                            continue
                        data = await r.json(content_type=None)
                        if not isinstance(data, dict) or data.get("error"):
                            continue
                        if data.get("name"):
                            info["name"] = str(data.get("name"))
                        if data.get("username"):
                            info["username"] = str(data.get("username"))
                        if data.get("locale"):
                            info["locale"] = str(data.get("locale"))
                        info["verified"] = bool(data.get("is_verified"))
                        if data.get("relationship_status"):
                            info["relationship"] = str(data.get("relationship_status"))
                        if data.get("updated_time"):
                            info["updated_time"] = str(data.get("updated_time"))[:10]
                        info["birthday"] = str(data.get("birthday") or "")
                        g = str(data.get("gender") or "").lower()
                        info["gender"] = "Nam" if g == "male" else ("Nữ" if g == "female" else g)
                        fr = (data.get("friends") or {}).get("summary") or {}
                        if "total_count" in fr and int(fr.get("total_count") or 0) > 0:
                            info["friends"] = fr.get("total_count")
                        sub = (data.get("subscribers") or {}).get("summary") or {}
                        if "total_count" in sub and int(sub.get("total_count") or 0) > 0:
                            info["followers"] = sub.get("total_count")
                        loc = (data.get("location") or {}).get("name") or (data.get("hometown") or {}).get("name") or ""
                        if loc:
                            info["location"] = str(loc)
                        break
                except Exception:
                    continue

        async def _do_web():
            try:
                prof_url = f"https://www.facebook.com/profile.php?id={uid}"
                prof_hdrs = {
                    **hdrs,
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    "Sec-Fetch-Dest": "document",
                    "Sec-Fetch-Mode": "navigate",
                    "Sec-Fetch-Site": "none",
                    "Sec-Fetch-User": "?1",
                    "Upgrade-Insecure-Requests": "1",
                }
                async with session.get(prof_url, headers=prof_hdrs, timeout=aiohttp.ClientTimeout(total=18)) as r:
                    if r.status == 200:
                        txt = await r.text(errors="ignore")
                        if '"USER_ID":"0"' in txt or '"ACTOR_ID":"0"' in txt:
                            info["cookie_dead"] = True
                        if not info["username"]:
                            u_path = str(r.url.path or "").strip("/")
                            if u_path and u_path != "profile.php" and "/" not in u_path and not u_path.isdigit():
                                info["username"] = u_path
                        pos = 0
                        while True:
                            idx = txt.find('"profile_social_context":', pos)
                            if idx == -1:
                                break
                            sc_chunk = txt[idx:idx + 1500]
                            for tm in re.finditer(r'"text":"([^"]+)"', sc_chunk):
                                raw_t = tm.group(1)
                                try:
                                    t_val = json.loads('"' + raw_t + '"')
                                except Exception:
                                    t_val = raw_t
                                mf_sc = re.match(r'^([\d,\.]+[KkMm]?)\s+(?:friends?|người bạn|bạn bè)', t_val, re.I)
                                if mf_sc and info["friends"] is None:
                                    info["friends"] = mf_sc.group(1)
                                mfol_sc = re.match(r'^([\d,\.]+[KkMm]?)\s+(?:followers?|người theo dõi)', t_val, re.I)
                                if mfol_sc and info["followers"] is None:
                                    info["followers"] = mfol_sc.group(1)
                            pos = idx + 25
                        if not info["created"]:
                            idx_j = txt.find("Joined ")
                            if idx_j != -1:
                                mj = re.match(r"Joined\s+([A-Za-z]+\s+\d{4})", txt[idx_j:idx_j + 40])
                                if mj:
                                    info["created"] = mj.group(1)
                        if not info["location"]:
                            idx_l = txt.find("Lives in ")
                            if idx_l != -1:
                                mloc = re.match(r'Lives in\s+([^"\\<]{2,50})', txt[idx_l:idx_l + 70])
                                if mloc:
                                    info["location"] = mloc.group(1).strip()
            except Exception:
                pass

        await asyncio.gather(_do_graph(), _do_web())
        if not info["created"]:
            info["created"] = _estimate_fb_year(uid)
        return info

    if token:
        field_sets = [
            "id,name,username,birthday,gender,is_verified,relationship_status,updated_time,subscribers.limit(0).summary(true),friends.limit(0).summary(true),location,hometown,locale",
            "id,name,username,birthday,gender,is_verified,relationship_status,updated_time,location,hometown,locale",
        ]
        for fields in field_sets:
            url = f"https://graph.facebook.com/{uid}?fields={fields}&access_token={token}"
            try:
                async with session.get(url, headers=hdrs, timeout=aiohttp.ClientTimeout(total=8)) as r:
                    if r.status != 200:
                        continue
                    data = await r.json(content_type=None)
                    if not isinstance(data, dict) or data.get("error"):
                        continue
                    if data.get("name"):
                        info["name"] = str(data.get("name"))
                    if data.get("username"):
                        info["username"] = str(data.get("username"))
                    if data.get("locale"):
                        info["locale"] = str(data.get("locale"))
                    info["verified"] = bool(data.get("is_verified"))
                    if data.get("relationship_status"):
                        info["relationship"] = str(data.get("relationship_status"))
                    if data.get("updated_time"):
                        info["updated_time"] = str(data.get("updated_time"))[:10]
                    info["birthday"] = str(data.get("birthday") or "")
                    g = str(data.get("gender") or "").lower()
                    info["gender"] = "Nam" if g == "male" else ("Nữ" if g == "female" else g)
                    fr = (data.get("friends") or {}).get("summary") or {}
                    if "total_count" in fr and int(fr.get("total_count") or 0) > 0:
                        info["friends"] = fr.get("total_count")
                    sub = (data.get("subscribers") or {}).get("summary") or {}
                    if "total_count" in sub and int(sub.get("total_count") or 0) > 0:
                        info["followers"] = sub.get("total_count")
                    loc = (data.get("location") or {}).get("name") or (data.get("hometown") or {}).get("name") or ""
                    info["location"] = str(loc)
                    break
            except Exception:
                continue

    # Scrape real friends, followers, location & Joined date from logged-in profile HTML when cookie is configured
    if cookie and (not info["created"] or info["friends"] is None or not info["location"]):
        try:
            prof_url = f"https://www.facebook.com/profile.php?id={uid}"
            prof_hdrs = {
                **hdrs,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Sec-Fetch-Dest": "document",
                "Sec-Fetch-Mode": "navigate",
                "Sec-Fetch-Site": "none",
                "Sec-Fetch-User": "?1",
                "Upgrade-Insecure-Requests": "1",
            }
            async with session.get(prof_url, headers=prof_hdrs, timeout=aiohttp.ClientTimeout(total=18)) as r:
                if r.status == 200:
                    txt = await r.text(errors="ignore")
                    if '"USER_ID":"0"' in txt or '"ACTOR_ID":"0"' in txt:
                        info["cookie_dead"] = True
                    if not info["username"]:
                        u_path = str(r.url.path or "").strip("/")
                        if u_path and u_path != "profile.php" and "/" not in u_path and not u_path.isdigit():
                            info["username"] = u_path
                    if not info["name"]:
                        needle = f'"id":"{uid}"'
                        pos = 0
                        while True:
                            idx = txt.find(needle, pos)
                            if idx == -1:
                                break
                            win = txt[max(0, idx - 120):idx + 220]
                            mn = re.search(r'"name":"([^"]+)"', win)
                            if mn:
                                try:
                                    info["name"] = json.loads('"' + mn.group(1) + '"')
                                except Exception:
                                    info["name"] = mn.group(1)
                                break
                            pos = idx + len(needle)
                    if not info["gender"]:
                        idx_g = txt.find(f'"id":"{uid}"')
                        if idx_g != -1:
                            g_win = txt[max(0, idx_g - 200):idx_g + 400]
                            mg = re.search(r'"gender"\s*:\s*"(MALE|FEMALE)"', g_win, re.I)
                            if mg:
                                info["gender"] = "Nam" if mg.group(1).upper() == "MALE" else "Nữ"
                    if not info["location"]:
                        for loc_key in ('"current_city":{"id":', '"hometown":{"id":'):
                            idx_c = txt.find(loc_key)
                            if idx_c != -1:
                                mc = re.search(r'"name":"([^"]+)"', txt[idx_c:idx_c + 250])
                                if mc:
                                    try:
                                        info["location"] = json.loads('"' + mc.group(1) + '"')
                                    except Exception:
                                        info["location"] = mc.group(1)
                                    break
                    if not info["relationship"]:
                        for rel_key, rel_label in (
                            ('"Single"', "Single"),
                            ('"Married"', "Married"),
                            ('"In a relationship"', "In a relationship"),
                            ('"Engaged"', "Engaged"),
                            ('"\\u0110\\u1ed9c th\\u00e2n"', "Độc thân"),
                            ('"\\u0110\\u00e3 k\\u1ebft h\\u00f4n"', "Đã kết hôn"),
                        ):
                            if rel_key in txt:
                                info["relationship"] = rel_label
                                break
                    pos = 0
                    while True:
                        idx = txt.find('"profile_social_context":', pos)
                        if idx == -1:
                            break
                        sc_chunk = txt[idx:idx + 1500]
                        for tm in re.finditer(r'"text":"([^"]+)"', sc_chunk):
                            raw_t = tm.group(1)
                            try:
                                t_val = json.loads('"' + raw_t + '"')
                            except Exception:
                                t_val = raw_t
                            mf_sc = re.match(r'^([\d,\.]+[KkMm]?)\s+(?:friends?|người bạn|bạn bè)', t_val, re.I)
                            if mf_sc and info["friends"] is None:
                                info["friends"] = mf_sc.group(1)
                            mfol_sc = re.match(r'^([\d,\.]+[KkMm]?)\s+(?:followers?|người theo dõi)', t_val, re.I)
                            if mfol_sc and info["followers"] is None:
                                info["followers"] = mfol_sc.group(1)
                        pos = idx + 25
                    if not info["created"]:
                        idx_j = txt.find("Joined ")
                        if idx_j != -1:
                            mj = re.match(r"Joined\s+([A-Za-z]+\s+\d{4})", txt[idx_j:idx_j + 40])
                            if mj:
                                info["created"] = mj.group(1)
                    if not info["location"]:
                        idx_l = txt.find("Lives in ")
                        if idx_l != -1:
                            mloc = re.match(r'Lives in\s+([^"\\<]{2,50})', txt[idx_l:idx_l + 70])
                            if mloc:
                                info["location"] = mloc.group(1).strip()
        except Exception:
            pass
    if not info["created"]:
        info["created"] = _estimate_fb_year(uid)
    return info


async def resolve_uid_one(session: aiohttp.ClientSession, sem: asyncio.Semaphore, raw_item: str, proxies_list: list[str], req_token: str = "", req_cookie: str = "", friends_only: bool = False) -> dict:
    q = str(raw_item or "").strip()
    uid = ""
    slug = ""
    fallback_name = ""
    m_id = re.search(r"(?:[?&]id=|facebook\.com/profile\.php\?id=)(\d{4,20})", q, re.I)
    if m_id:
        uid = m_id.group(1)
        slug = uid
    elif re.match(r"^\d{4,20}$", q):
        uid = q
        slug = q
    else:
        slug = re.sub(r"^.*?(?:www\.|m\.|mbasic\.|web\.)?(?:facebook|fb)\.com/", "", q, flags=re.I)
        slug = slug.split("?")[0].split("#")[0].strip("/").split("/")[0]
        if not slug:
            return {"query": q, "slug": "", "uid": ""}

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
        url = f"https://www.facebook.com/{slug}"
        bait_cookie = (req_cookie or os.getenv("FB_BAIT_COOKIE", "")).strip()
        if bait_cookie:
            bait_cookie = re.sub(r"(xs=)([^;]+)", lambda m: m.group(1) + m.group(2).replace(":", "%3A"), bait_cookie, flags=re.I)
        m_bait = re.search(r"c_user=(\d+)", bait_cookie)
        bait_uid = m_bait.group(1) if m_bait else ""
        async with sem:
            attempts = [
                (None, hdrs),
                (random.choice(proxies_list) if proxies_list else None, hdrs),
            ]
            if bait_cookie:
                attempts.append((None, {**hdrs, "Cookie": bait_cookie}))
            for px, req_hdrs in attempts:
                try:
                    async with session.get(url, headers=req_hdrs, proxy=px, allow_redirects=True) as r:
                        if r.status != 200:
                            continue
                        buf = bytearray()
                        async for chunk in r.content.iter_chunked(32768):
                            if not chunk:
                                break
                            buf.extend(chunk)
                            txt = buf.decode("utf-8", errors="ignore")
                            if not fallback_name:
                                mt = re.search(r'<meta\s+property="og:title"\s+content="([^"]+)"', txt, re.I) or re.search(r"<title>([^<]+)</title>", txt, re.I)
                                if mt:
                                    import html as _html
                                    cand = _html.unescape(mt.group(1)).replace(" | Facebook", "").strip()
                                    cl = cand.lower()
                                    if cand and not any(bad in cl for bad in ("log in", "login", "đăng nhập", "sign up")) and cl != "facebook":
                                        fallback_name = cand
                            for mm in FB_UID_RE.finditer(txt):
                                cand_uid = mm.group(1) or mm.group(2)
                                if cand_uid and cand_uid != bait_uid:
                                    uid = cand_uid
                                    break
                            if uid or len(buf) >= 500000:
                                break
                    if uid:
                        break
                except Exception:
                    continue

    if not uid:
        return {"query": q, "slug": slug, "uid": ""}

    async with sem:
        info = await _fetch_fb_profile_info(session, uid, fallback_name=fallback_name, req_token=req_token, req_cookie=req_cookie, friends_only=friends_only)
    return {"query": q, "slug": slug, "uid": uid, **info}


async def _resolve_uid_batch(items: list[str], proxies_list: list[str], req_token: str = "", req_cookie: str = "", friends_only: bool = False) -> list[dict]:
    session = await _get_aio_session()
    sem = asyncio.Semaphore(50)
    return await asyncio.gather(*(resolve_uid_one(session, sem, it, proxies_list, req_token=req_token, req_cookie=req_cookie, friends_only=friends_only) for it in items))


async def check_fb_one_async(session: aiohttp.ClientSession, sem: asyncio.Semaphore, uid: str, proxies_list: list[str]) -> dict:
    if not uid or not uid.isdigit():
        return {"uid": uid, "status": "die"}
    url = f"https://www.facebook.com/profile.php?id={uid}"
    hdrs = {
        "User-Agent": "WhatsApp/2.23.20.0",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    }
    async with sem:
        for attempt in range(3):
            px = proxies_list[(hash(uid) + attempt) % len(proxies_list)] if (attempt > 0 and proxies_list) else None
            try:
                async with session.get(url, headers=hdrs, proxy=px, allow_redirects=False) as r:
                    loc = (r.headers.get("Location") or "").lower()
                    if r.status in (301, 302):
                        if loc and "/login" not in loc and "/checkpoint" not in loc and "cookie" not in loc:
                            return {"uid": uid, "status": "live"}
                        if "/login" in loc or "cookie" in loc:
                            continue
                        return {"uid": uid, "status": "die"}
                    if r.status == 404:
                        return {"uid": uid, "status": "die"}
                    if r.status == 200:
                        return {"uid": uid, "status": "die"}
            except Exception:
                continue
        # Fallback to Graph API picture if all profile.php attempts were blocked
        try:
            async with session.get(f"https://graph.facebook.com/{uid}/picture?type=normal", allow_redirects=False) as r:
                loc = (r.headers.get("Location") or "").lower()
                is_die = (not loc) or ("static.xx.fbcdn.net" in loc) or ("c5yt7cqf3zu" in loc)
                return {"uid": uid, "status": "die" if is_die else "live"}
        except Exception:
            pass
    return {"uid": uid, "status": "die"}


async def _check_fb_batch_async(uids: list[str], proxies_list: list[str]) -> list[dict]:
    session = await _get_aio_session()
    sem = asyncio.Semaphore(MAX_CONCURRENCY)
    return await asyncio.gather(*(check_fb_one_async(session, sem, u, proxies_list) for u in uids))


@app.route("/", methods=["GET"])
def health():
    proxies = load_proxies()
    return add_cors(jsonify({
        "ok": True,
        "proxies_loaded": len(proxies),
        "has_bait_token": bool(os.getenv("FB_BAIT_TOKEN", "").strip()),
        "has_bait_cookie": bool(os.getenv("FB_BAIT_COOKIE", "").strip()),
    }))


@app.route("/api/ig-check", methods=["POST", "OPTIONS"])
def ig_check():
    if request.method == "OPTIONS":
        return add_cors(make_response("", 204))

    body = request.get_json(force=True, silent=True) or {}
    raw_list = body.get("usernames")
    if not isinstance(raw_list, list) or not raw_list:
        return add_cors(make_response(jsonify({"ok": False, "error": "Danh sách username trống."}), 400))

    usernames = [str(u or "").strip().lstrip("@") for u in raw_list if str(u or "").strip()][:MAX_BATCH]
    proxies_list = load_proxies()

    fut = asyncio.run_coroutine_threadsafe(_check_batch_async(usernames, proxies_list), _get_loop())
    results = fut.result(timeout=55)

    return add_cors(jsonify({"ok": True, "taskStatus": "done", "results": results}))


@app.route("/api/ig-check-stream", methods=["POST", "OPTIONS"])
def ig_check_stream():
    if request.method == "OPTIONS":
        return add_cors(make_response("", 204))

    body = request.get_json(force=True, silent=True) or {}
    raw_list = body.get("usernames")
    if not isinstance(raw_list, list) or not raw_list:
        return add_cors(make_response(jsonify({"ok": False, "error": "Danh sách username trống."}), 400))

    usernames = [str(u or "").strip().lstrip("@") for u in raw_list if str(u or "").strip()][:MAX_BATCH]
    proxies_list = load_proxies()
    q = std_queue.Queue()

    async def _stream_runner():
        try:
            session = await _get_aio_session()
            sem = asyncio.Semaphore(MAX_CONCURRENCY)
            tasks = [asyncio.create_task(check_one_async(session, sem, u, proxies_list)) for u in usernames]
            for fut in asyncio.as_completed(tasks):
                try:
                    res = await fut
                except Exception:
                    res = {"username": "", "status": "error"}
                q.put(res)
        finally:
            q.put(None)

    asyncio.run_coroutine_threadsafe(_stream_runner(), _get_loop())

    def generate():
        yield f"data: {json.dumps({'type': 'start', 'total': len(usernames)})}\n\n"
        while True:
            try:
                item = q.get(timeout=45)
            except std_queue.Empty:
                break
            if item is None:
                break
            yield f"data: {json.dumps(item)}\n\n"
        yield 'data: {"type":"done"}\n\n'

    resp = Response(stream_with_context(generate()), mimetype="text/event-stream")
    resp.headers["Cache-Control"] = "no-cache"
    resp.headers["X-Accel-Buffering"] = "no"
    return add_cors(resp)


@app.route("/api/fb-check", methods=["POST", "OPTIONS"])
def fb_check():
    if request.method == "OPTIONS":
        return add_cors(make_response("", 204))
    body = request.get_json(force=True, silent=True) or {}
    raw_uids = body.get("uids") or []
    if not isinstance(raw_uids, list) or not raw_uids:
        return add_cors(make_response(jsonify({"ok": False, "error": "Danh sách UID trống."}), 400))
    uids = [str(x or "").strip() for x in raw_uids if str(x or "").strip()][:MAX_BATCH]
    proxies_list = load_proxies()
    fut = asyncio.run_coroutine_threadsafe(_check_fb_batch_async(uids, proxies_list), _get_loop())
    results = fut.result(timeout=45)
    return add_cors(jsonify({"ok": True, "results": results}))


@app.route("/api/get-uid", methods=["POST", "OPTIONS"])
def get_uid():
    if request.method == "OPTIONS":
        return add_cors(make_response("", 204))
    body = request.get_json(force=True, silent=True) or {}
    raw_items = body.get("items") or body.get("links") or []
    if not isinstance(raw_items, list) or not raw_items:
        return add_cors(make_response(jsonify({"ok": False, "error": "Danh sách liên kết trống."}), 400))
    items = [str(x or "").strip() for x in raw_items if str(x or "").strip()][:50]
    req_token = str(body.get("token") or "").strip()
    req_cookie = str(body.get("cookie") or "").strip()
    friends_only = bool(body.get("friends_only"))
    proxies_list = load_proxies()
    fut = asyncio.run_coroutine_threadsafe(_resolve_uid_batch(items, proxies_list, req_token=req_token, req_cookie=req_cookie, friends_only=friends_only), _get_loop())
    results = fut.result(timeout=45)
    return add_cors(jsonify({"ok": True, "results": results}))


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
