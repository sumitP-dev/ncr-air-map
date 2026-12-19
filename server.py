#!/usr/bin/env python3
"""Local server for the Delhi NCR live air map.

Serves ./public and proxies the two keyed data sources so keys stay out of the
browser and CORS is not an issue:
  /api/config            which optional sources are configured
  /api/stations          ground stations: official CPCB feed (CPCB_API_KEY) or WAQI (WAQI_TOKEN)
  /api/history?lat=&lon=&hours=   hourly readings of the nearest station, from the local history
  /api/bias              model bias learned from the last 7 days of history, per station
  /api/om/aq?..., /api/om/wx?...   Open-Meteo air quality / weather, cached 3 h
                         (keeps the free 10k-calls/day limit safe with many tabs open)
  /api/geocode?q=...     address search inside NCR (OpenStreetMap Nominatim, cached, 1 req/s)
  /api/suggest?q=...     type-ahead place suggestions inside NCR (Photon, cached)
  /api/reverse?lat=&lon= area name for a clicked point (Nominatim reverse, cached, 1 req/s)
  /api/firms?bbox=..&days=..   NASA FIRMS fire hotspots (needs FIRMS_MAP_KEY)

Keys come from the environment or a .env file next to this script. Station readings are
recorded every 15 minutes to data/history.db (SQLite) while the server runs.
Run:  python3 server.py   then open http://localhost:8000
"""
import gzip
import json
import os
import re
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import cpcb
from history import History

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, "public")
CACHE_SECONDS = 600
UA = "ncr-air-map/1.0"


def load_env():
    path = os.path.join(ROOT, ".env")
    if not os.path.exists(path):
        return
    with open(path) as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env()
DATA_DIR = os.environ.get("DATA_DIR") or os.path.join(ROOT, "data")
HIST = History(os.path.join(DATA_DIR, "history.db"))
SECRETS = [v for k, v in os.environ.items() if k in ("CPCB_API_KEY", "WAQI_TOKEN", "FIRMS_MAP_KEY") and v]


def redact(text):
    """Never let a key reach a log line or an error response."""
    text = str(text)
    for v in SECRETS:
        text = text.replace(v, "***").replace(urllib.parse.quote(v), "***")
    return re.sub(r"(api-key|token|key)=[^&\s]+", r"\1=***", text)


class LRU(OrderedDict):
    """Bounded response cache: oldest entries go first, so memory stays flat under public traffic."""
    def __init__(self, max_items=4000, max_bytes=300 << 20):
        super().__init__()
        self.max_items, self.max_bytes, self.bytes, self.lock = max_items, max_bytes, 0, threading.Lock()

    @staticmethod
    def _size(v):
        return sum(len(x) for x in v if isinstance(x, (bytes, str)))

    def get(self, k, default=None):
        with self.lock:
            if k not in self:
                return default
            self.move_to_end(k)
            return OrderedDict.__getitem__(self, k)

    def __setitem__(self, k, v):
        with self.lock:
            if k in self:
                self.bytes -= self._size(OrderedDict.__getitem__(self, k))
            OrderedDict.__setitem__(self, k, v)
            self.move_to_end(k)
            self.bytes += self._size(v)
            while len(self) > self.max_items or self.bytes > self.max_bytes:
                _, old = self.popitem(last=False)
                self.bytes -= self._size(old)


_cache = LRU()


def fetch(url, ttl=CACHE_SECONDS):
    hit = _cache.get(url)
    if hit and time.time() - hit[0] < ttl:
        return hit[1], hit[2]
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        body = r.read()
        ctype = r.headers.get("Content-Type", "application/octet-stream")
    _cache[url] = (time.time(), body, ctype)
    return body, ctype


def waqi_stations(token):
    """WAQI bounds query, then each station's feed for its PM2.5/PM10 readings."""
    s_, w_, n_, e_ = cpcb.NCR_BOX
    url = "https://api.waqi.info/map/bounds?" + urllib.parse.urlencode(
        {"latlng": "%s,%s,%s,%s" % (s_, w_, n_, e_), "networks": "all", "token": token})
    body, _ = fetch(url)
    d = json.loads(body)
    if d.get("status") != "ok":
        raise RuntimeError("WAQI: %s" % d.get("data"))

    def one(st):
        try:
            b, _ = fetch("https://api.waqi.info/feed/@%d/?token=%s" % (st["uid"], urllib.parse.quote(token)))
            f = json.loads(b).get("data") or {}
            iaqi = f.get("iaqi") or {}
            geo = (f.get("city") or {}).get("geo") or [st["lat"], st["lon"]]
            aqi = f.get("aqi")
            return {
                "name": (f.get("city") or {}).get("name") or st["station"]["name"], "state": None,
                "lat": float(geo[0]), "lon": float(geo[1]),
                "aqi": aqi if isinstance(aqi, (int, float)) else None, "dom": f.get("dominentpol"),
                "scale": "us", "avg24": False, "src": "waqi",
                "pm25": cpcb.us_to_conc((iaqi.get("pm25") or {}).get("v"), "pm25"),
                "pm10": cpcb.us_to_conc((iaqi.get("pm10") or {}).get("v"), "pm10"),
                "time": (f.get("time") or {}).get("iso"),
            }
        except Exception:
            return None

    with ThreadPoolExecutor(8) as ex:
        return [r for r in ex.map(one, d["data"]) if r and r["time"]]


_st_cache = {}
CPCB_MIN_STATIONS = int(os.environ.get("CPCB_MIN_STATIONS", "10"))   # NCR has about 80 CPCB monitors
_st_note = {"cpcb": None}   # last CPCB failure reason (keys redacted), shown in /api/config


def station_list():
    """Official CPCB stations when CPCB_API_KEY is set (WAQI as fallback), else WAQI. Cached 10 min."""
    hit = _st_cache.get("v")
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1], hit[2]
    key, token, err = os.environ.get("CPCB_API_KEY", ""), os.environ.get("WAQI_TOKEN", ""), None
    if key:
        try:
            out = ("cpcb", cpcb.stations(fetch, key))
            # data.gov.in sometimes answers "ok" with only part of India loaded (e.g. one state and no
            # NCR at all). Too few recent NCR monitors counts as a failure, so WAQI takes over.
            recent = [s for s in out[1] if time.time() - cpcb.parse_time(s["time"]) < 3 * 3600]
            if len(recent) < CPCB_MIN_STATIONS:
                raise RuntimeError("feed has only %d NCR stations updated in the last 3 h (of %d listed)"
                                   % (len(recent), len(out[1])))
            _st_cache["v"] = (time.time(),) + out
            _st_note["cpcb"] = None
            return out
        except Exception as e:
            err = e
            _st_note["cpcb"] = redact("%s: %s" % (type(e).__name__, e))[:200]
            print("CPCB fetch failed, falling back to WAQI: %s" % redact(e))
    if token:
        out = ("waqi", waqi_stations(token))
        _st_cache["v"] = (time.time(),) + out
        return out
    raise RuntimeError(str(err) if err else "no station source configured")


def collector():
    """Record station readings every 15 minutes (one row per station per hour)."""
    while True:
        try:
            if os.environ.get("CPCB_API_KEY") or os.environ.get("WAQI_TOKEN"):
                src, sts = station_list()
                added = HIST.add(sts)
                if added:
                    print("history: +%d %s readings (%s)" % (added, src, time.strftime("%H:%M")))
        except Exception as e:
            print("history collector: %s" % redact(e))
        time.sleep(900)


def fetch_json(url):
    return json.loads(fetch(url, ttl=10800)[0])


_bias_cache = {}


def bias():
    hit = _bias_cache.get("v")
    if hit and time.time() - hit[0] < 3600:
        return hit[1]
    out = json.dumps(HIST.bias(fetch_json)).encode()
    _bias_cache["v"] = (time.time(), out)
    return out


_geo_lock = threading.Lock()
_geo_last = [0.0]


def geocode(q):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode({
        "format": "jsonv2", "q": q, "viewbox": "75.3,30.1,78.6,26.6", "bounded": 1,
        "limit": 6, "countrycodes": "in"})
    key = "geocode:" + url  # processed result, kept apart from fetch()'s raw cache
    hit = _cache.get(key)
    if hit:
        return hit[1]
    with _geo_lock:  # Nominatim policy: at most one request per second
        wait = 1.1 - (time.time() - _geo_last[0])
        if wait > 0:
            time.sleep(wait)
        body, _ = fetch(url, ttl=86400)
        _geo_last[0] = time.time()
    out = json.dumps([{"name": r.get("display_name", ""), "lat": float(r["lat"]), "lon": float(r["lon"])}
                      for r in json.loads(body)]).encode()
    _cache[key] = (time.time(), out, "application/json")
    return out


def nominatim(url):
    """Rate-limited Nominatim call: the policy allows at most one request per second."""
    hit = _cache.get(url)
    if hit:
        return hit[1]
    with _geo_lock:
        wait = 1.1 - (time.time() - _geo_last[0])
        if wait > 0:
            time.sleep(wait)
        body, _ = fetch(url, ttl=86400)
        _geo_last[0] = time.time()
    return body


def reverse(lat, lon):
    lat, lon = round(lat, 3), round(lon, 3)   # ~100 m: nearby clicks share one lookup
    key = "reverse:%s,%s" % (lat, lon)
    hit = _cache.get(key)
    if hit:
        return hit[1]
    url = "https://nominatim.openstreetmap.org/reverse?" + urllib.parse.urlencode(
        {"format": "jsonv2", "lat": lat, "lon": lon, "zoom": 16, "addressdetails": 1})
    d = json.loads(nominatim(url))
    a = d.get("address") or {}
    area = next((a[k] for k in ("neighbourhood", "suburb", "quarter", "residential", "village", "hamlet",
                                 "town", "road") if a.get(k)), None)
    city = next((a[k] for k in ("city", "town", "county", "state_district") if a.get(k) and a.get(k) != area), None)
    out = json.dumps({
        "area": area, "city": city, "district": a.get("state_district") or a.get("county"),
        "state": a.get("state"), "postcode": a.get("postcode"), "full": d.get("display_name"),
    }).encode()
    _cache[key] = (time.time(), out, "application/json")
    return out


def suggest(q):
    key = "suggest:" + q.lower()
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < 86400:
        return hit[1]
    url = "https://photon.komoot.io/api/?" + urllib.parse.urlencode(
        {"q": q, "bbox": "75.3,26.6,78.6,30.1", "limit": 8, "lang": "en"})
    body, _ = fetch(url, ttl=86400)
    seen, out = set(), []
    for f in json.loads(body).get("features", []):
        p = f.get("properties") or {}
        parts = [p.get("name"), p.get("district") or p.get("locality"), p.get("city") or p.get("county"), p.get("state")]
        name = ", ".join(dict.fromkeys(x for x in parts if x))
        if not name or name in seen:
            continue
        seen.add(name)
        lon, lat = f["geometry"]["coordinates"]
        out.append({"name": name, "lat": lat, "lon": lon})
    body = json.dumps(out[:6]).encode()
    _cache[key] = (time.time(), body, "application/json")
    return body


OM_HOSTS = {"aq": "https://air-quality-api.open-meteo.com/v1/air-quality?",
            "wx": "https://api.open-meteo.com/v1/forecast?"}


# Only the parameters this app sends are passed on, so the proxy cannot be used for arbitrary
# Open-Meteo queries. A daily budget keeps uncached calls under the free 10,000/day limit.
OM_PARAMS = {"latitude", "longitude", "hourly", "daily", "current", "past_days", "forecast_days", "timezone", "domains"}
OM_BUDGET = int(os.environ.get("OPEN_METEO_DAILY_BUDGET", "8000"))
_om_day = {"day": "", "n": 0}
_om_lock = threading.Lock()


def open_meteo(kind, query):
    q = urllib.parse.parse_qs(query, keep_blank_values=False)
    if set(q) - OM_PARAMS:
        raise ValueError("unsupported parameter")
    if not q.get("latitude") or not q.get("longitude"):
        raise ValueError("latitude and longitude required")
    lats, lons = q["latitude"][0].split(","), q["longitude"][0].split(",")
    if len(lats) != len(lons) or len(lats) > 400:
        raise ValueError("too many points")
    for la, lo in zip(lats, lons):
        if not (20 <= float(la) <= 35 and 70 <= float(lo) <= 85):
            raise ValueError("outside the map area")
    url = OM_HOSTS[kind] + urllib.parse.urlencode({k: v[0] for k, v in sorted(q.items())})
    hit = _cache.get(url)
    if not (hit and time.time() - hit[0] < 10800):
        with _om_lock:
            day = time.strftime("%Y-%m-%d")
            if _om_day["day"] != day:
                _om_day.update(day=day, n=0)
            if _om_day["n"] >= OM_BUDGET:
                raise RuntimeError("daily Open-Meteo budget used up, try again later")
            _om_day["n"] += 1
    return fetch(url, ttl=10800)[0]


class RateLimit:
    """Per-visitor token bucket for /api/ calls."""
    def __init__(self, per_min=240, burst=120):
        self.rate, self.burst, self.b, self.lock = per_min / 60.0, burst, {}, threading.Lock()

    def ok(self, ip):
        now = time.time()
        with self.lock:
            if len(self.b) > 20000:
                self.b.clear()
            tokens, last = self.b.get(ip, (self.burst, now))
            tokens = min(self.burst, tokens + (now - last) * self.rate)
            if tokens < 1:
                self.b[ip] = (tokens, now)
                return False
            self.b[ip] = (tokens - 1, now)
            return True


LIMIT = RateLimit(int(os.environ.get("API_RATE_PER_MIN", "240")))
TRUST_PROXY = os.environ.get("TRUST_PROXY", "") == "1"
GZIP_TYPES = ("application/json", "text/", "application/javascript", "application/geo+json", "image/svg+xml")
STATIC_TYPES = {".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
                ".css": "text/css; charset=utf-8", ".geojson": "application/geo+json", ".json": "application/json",
                ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json"}


def num_list(s, n):
    parts = s.split(",")
    if len(parts) != n:
        raise ValueError("bad list")
    return [float(p) for p in parts]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=PUBLIC, **kw)

    def log_message(self, fmt, *args):
        if "/api/" in str(args[0] if args else ""):
            super().log_message(fmt, *args)

    server_version = "ncr-air-map"
    sys_version = ""

    def client_ip(self):
        if TRUST_PROXY:
            fwd = self.headers.get("X-Forwarded-For", "")
            if fwd:
                return fwd.split(",")[0].strip()
        return self.client_address[0]

    def common_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Permissions-Policy", "geolocation=(self), camera=(), microphone=()")

    def send_body(self, code, body, ctype, cache="no-store"):
        if len(body) > 1024 and ctype.startswith(GZIP_TYPES) and "gzip" in self.headers.get("Accept-Encoding", ""):
            body, enc = gzip.compress(body, 6), True
        else:
            enc = False
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", cache)
        if enc:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(body)))
        self.common_headers()
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def static(self, path):
        """Serve a file from ./public only (no directory listings), gzipped when it helps."""
        rel = urllib.parse.unquote(path).lstrip("/") or "index.html"
        full = os.path.realpath(os.path.join(PUBLIC, rel))
        if not full.startswith(os.path.realpath(PUBLIC) + os.sep) or not os.path.isfile(full):
            return self.send_json(404, {"error": "not found"})
        ext = os.path.splitext(full)[1].lower()
        with open(full, "rb") as f:
            body = f.read()
        # HTML always revalidates so visitors get new versions; other files are cached briefly.
        cache = "no-cache" if ext == ".html" else "public, max-age=300"
        return self.send_body(200, body, STATIC_TYPES.get(ext, "application/octet-stream"), cache)

    def do_HEAD(self):
        return self.do_GET()

    def send_json(self, code, obj):
        self.send_body(code, json.dumps(obj).encode(), "application/json")

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/healthz":
            return self.send_json(200, {"ok": True})
        if not u.path.startswith("/api/"):
            return self.static(u.path)
        if not LIMIT.ok(self.client_ip()):
            return self.send_json(429, {"error": "too many requests, slow down"})
        q = urllib.parse.parse_qs(u.query)
        waqi = os.environ.get("WAQI_TOKEN", "")
        firms = os.environ.get("FIRMS_MAP_KEY", "")
        try:
            if u.path == "/api/config":
                cp = os.environ.get("CPCB_API_KEY", "")
                return self.send_json(200, {"waqi": bool(waqi), "firms": bool(firms), "cpcb": bool(cp),
                                            "stations": bool(waqi or cp), "history": HIST.stats(),
                                            "cpcb_error": _st_note["cpcb"]})
            if u.path == "/api/stations":
                src, data = station_list()
                return self.send_json(200, {"status": "ok", "source": src, "data": data})
            if u.path == "/api/history":
                lat, lon = float(q.get("lat", [""])[0]), float(q.get("lon", [""])[0])
                hours = max(6, min(24 * 30, int(q.get("hours", ["168"])[0])))
                return self.send_json(200, {"stats": HIST.stats(), "near": HIST.series(lat, lon, hours)})
            if u.path == "/api/bias":
                return self.send_body(200, bias(), "application/json")
            if u.path == "/api/geocode":
                q = q.get("q", [""])[0].strip()[:120]
                if len(q) < 2:
                    raise ValueError("query too short")
                return self.send_body(200, geocode(q), "application/json")
            if u.path == "/api/suggest":
                q = q.get("q", [""])[0].strip()[:80]
                if len(q) < 3:
                    return self.send_body(200, b"[]", "application/json")
                return self.send_body(200, suggest(q), "application/json")
            if u.path == "/api/reverse":
                lat, lon = float(q.get("lat", [""])[0]), float(q.get("lon", [""])[0])
                if not (26 <= lat <= 31 and 75 <= lon <= 79):
                    raise ValueError("outside NCR")
                return self.send_body(200, reverse(lat, lon), "application/json")
            if u.path.startswith("/api/om/"):
                kind = u.path.rsplit("/", 1)[-1]
                if kind not in OM_HOSTS:
                    raise ValueError("bad source")
                return self.send_body(200, open_meteo(kind, u.query), "application/json")
            if u.path == "/api/firms":
                if not firms:
                    return self.send_json(400, {"error": "FIRMS_MAP_KEY not set"})
                box = num_list(q.get("bbox", [""])[0], 4)
                days = max(1, min(5, int(q.get("days", ["2"])[0])))
                src = q.get("source", ["VIIRS_NOAA20_NRT"])[0]
                if src not in ("VIIRS_NOAA20_NRT", "VIIRS_SNPP_NRT", "VIIRS_NOAA21_NRT", "MODIS_NRT"):
                    raise ValueError("bad source")
                url = "https://firms.modaps.eosdis.nasa.gov/api/area/csv/%s/%s/%s/%d" % (
                    urllib.parse.quote(firms), src, ",".join(map(str, box)), days)
                body, ctype = fetch(url)
                return self.send_body(200, body, "text/csv; charset=utf-8")
            return self.send_json(404, {"error": "unknown endpoint"})
        except ValueError as e:
            return self.send_json(400, {"error": str(e)})
        except Exception as e:  # upstream failure: details go to the log, not to visitors
            self.log_error("upstream error on %s: %s", u.path, redact(e))
            msg = str(e) if "budget" in str(e) else "a data source did not respond, please retry shortly"
            return self.send_json(502, {"error": msg})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "127.0.0.1")   # set HOST=0.0.0.0 on a server or in Docker
    print("Delhi NCR air map on http://%s:%d" % ("localhost" if host == "127.0.0.1" else host, port))
    print("  CPCB stations: %s" % ("on" if os.environ.get("CPCB_API_KEY") else "off (set CPCB_API_KEY)"))
    print("  WAQI stations: %s" % ("on" if os.environ.get("WAQI_TOKEN") else "off (set WAQI_TOKEN)"))
    print("  NASA fires:    %s" % ("on" if os.environ.get("FIRMS_MAP_KEY") else "off (set FIRMS_MAP_KEY)"))
    print("  History:       %d readings from %d stations in %s" % (HIST.stats()["rows"], HIST.stats()["stations"], os.path.join(DATA_DIR, "history.db")))
    threading.Thread(target=collector, daemon=True).start()
    srv = ThreadingHTTPServer((host, port), Handler)
    srv.daemon_threads = True
    srv.serve_forever()
