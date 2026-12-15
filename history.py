"""Hourly station history in SQLite, and the model bias learned from it.

The server records every station reading once per hour. From the last 7 days it learns how far
the CAMS model's PM2.5 and PM10 sit from each station (median log ratio), so the map can correct
forecast hours too, not only the current hour.
"""
import datetime
import json
import math
import os
import sqlite3
import statistics
import threading
import urllib.parse

IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
SCHEMA = """
CREATE TABLE IF NOT EXISTS obs (
  station TEXT NOT NULL, ts TEXT NOT NULL,          -- ts: IST hour, 'YYYY-MM-DDTHH:00'
  lat REAL, lon REAL, aqi REAL, pm25 REAL, pm10 REAL,
  scale TEXT, avg24 INTEGER, src TEXT,
  PRIMARY KEY (station, ts)
);
CREATE INDEX IF NOT EXISTS obs_ts ON obs(ts);
"""


def ist_hour(iso):
    t = datetime.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    if t.tzinfo is None:
        t = t.replace(tzinfo=IST)
    return t.astimezone(IST).strftime("%Y-%m-%dT%H:00")


def km(lat1, lon1, lat2, lon2):
    r = math.pi / 180
    a = math.sin((lat2 - lat1) * r / 2) ** 2 + math.cos(lat1 * r) * math.cos(lat2 * r) * math.sin((lon2 - lon1) * r / 2) ** 2
    return 12742 * math.asin(math.sqrt(a))


class History:
    def __init__(self, path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.lock = threading.Lock()
        with self.lock:
            self.db.executescript(SCHEMA)

    def add(self, stations):
        rows = []
        for s in stations:
            if s.get("aqi") is None or not s.get("time"):
                continue
            try:
                ts = ist_hour(s["time"])
            except ValueError:
                continue
            rows.append((s["name"], ts, s["lat"], s["lon"], s["aqi"], s.get("pm25"), s.get("pm10"),
                         s.get("scale"), 1 if s.get("avg24") else 0, s.get("src")))
        with self.lock:
            cur = self.db.executemany("INSERT OR IGNORE INTO obs VALUES (?,?,?,?,?,?,?,?,?,?)", rows)
            self.db.commit()
        return cur.rowcount

    def stats(self):
        with self.lock:
            n, first, last, st = self.db.execute(
                "SELECT COUNT(*), MIN(ts), MAX(ts), COUNT(DISTINCT station) FROM obs").fetchone()
        return {"rows": n, "first": first, "last": last, "stations": st}

    def series(self, lat, lon, hours=168, max_km=10):
        since = (datetime.datetime.now(IST) - datetime.timedelta(hours=hours)).strftime("%Y-%m-%dT%H:00")
        with self.lock:
            pts = self.db.execute("SELECT station, AVG(lat), AVG(lon), MAX(scale) FROM obs WHERE ts >= ? GROUP BY station", (since,)).fetchall()
        if not pts:
            return None
        d, name, slat, slon, scale = min((km(lat, lon, a, b), s, a, b, sc) for s, a, b, sc in pts)
        if d > max_km:
            return {"station": None, "km": round(d, 1)}
        with self.lock:
            rows = self.db.execute("SELECT ts, aqi, pm25 FROM obs WHERE station = ? AND ts >= ? ORDER BY ts", (name, since)).fetchall()
        return {"station": name, "km": round(d, 2), "lat": slat, "lon": slon, "scale": scale,
                "series": [{"ts": t, "aqi": a, "pm25": p} for t, a, p in rows]}

    def bias(self, fetch_json, days=7, min_n=12):
        """Median log(observed / model) for PM2.5 and PM10 at each station over the last `days`."""
        since = (datetime.datetime.now(IST) - datetime.timedelta(days=days)).strftime("%Y-%m-%dT%H:00")
        with self.lock:
            rows = self.db.execute(
                "SELECT station, lat, lon, ts, pm25, pm10, avg24 FROM obs WHERE ts >= ? ORDER BY station, ts", (since,)).fetchall()
        by = {}
        for st, la, lo, ts, p25, p10, a24 in rows:
            by.setdefault(st, {"lat": la, "lon": lo, "obs": []})["obs"].append((ts, p25, p10, a24))
        names = sorted(n for n, v in by.items() if len(v["obs"]) >= min_n)
        if not names:
            return {"stations": [], "hours": 0}
        # model at the station points, same hours (Open-Meteo keeps the past 7+ days)
        q = urllib.parse.urlencode({
            "latitude": ",".join("%.4f" % by[n]["lat"] for n in names),
            "longitude": ",".join("%.4f" % by[n]["lon"] for n in names),
            "hourly": "pm2_5,pm10", "past_days": days + 1, "forecast_days": 1, "timezone": "Asia/Kolkata"})
        data = fetch_json("https://air-quality-api.open-meteo.com/v1/air-quality?" + q)
        data = data if isinstance(data, list) else [data]
        out, total = [], 0
        for n, loc in zip(names, data):
            h = loc["hourly"]
            idx = {t: i for i, t in enumerate(h["time"])}
            series = {"pm25": h["pm2_5"], "pm10": h["pm10"]}
            ratios = {"pm25": [], "pm10": []}
            for ts, p25, p10, a24 in by[n]["obs"]:
                i = idx.get(ts)
                if i is None:
                    continue
                for key, obs in (("pm25", p25), ("pm10", p10)):
                    s = series[key]
                    if a24:   # CPCB values are 24 h means: compare with the model's 24 h mean
                        win = [x for x in s[max(0, i - 23):i + 1] if x is not None]
                        mod = sum(win) / len(win) if len(win) >= 18 else None
                    else:
                        mod = s[i]
                    if obs and obs > 1 and mod and mod > 1:
                        ratios[key].append(math.log(obs / mod))
            if len(ratios["pm25"]) >= min_n:
                total += len(ratios["pm25"])
                out.append({
                    "name": n, "lat": by[n]["lat"], "lon": by[n]["lon"], "n": len(ratios["pm25"]),
                    "pm2_5": max(-1.5, min(1.5, statistics.median(ratios["pm25"]))),
                    "pm10": max(-1.5, min(1.5, statistics.median(ratios["pm10"]))) if len(ratios["pm10"]) >= min_n else None,
                })
        return {"stations": out, "hours": total}
