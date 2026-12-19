"""CPCB real-time station data (data.gov.in) and AQI conversions shared by the server.

The data.gov.in resource "Real time Air Quality Index from various locations" reports, for each
station and pollutant, min/max/avg values that are CPCB AQI *sub-indices*, not concentrations
(CO comes as e.g. 68, impossible in mg/m3). We invert them with the CPCB breakpoints to get
concentrations. avg_value is treated as the sub-index of the averaging period CPCB uses for that
pollutant (24 h for PM, NO2, SO2, NH3; 8 h for CO and O3).
"""
import datetime
import json
import urllib.parse

RESOURCE = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69"
STATES = ["Delhi", "Haryana", "Uttar Pradesh", "Rajasthan"]
NCR_BOX = (26.6, 75.3, 30.1, 78.6)   # south, west, north, east
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))

IDX = [0, 50, 100, 200, 300, 400, 500]
CPCB_BP = {
    "pm25": [0, 30, 60, 90, 120, 250, 380],
    "pm10": [0, 50, 100, 250, 350, 430, 510],
    "no2": [0, 40, 80, 180, 280, 400, 520],
    "so2": [0, 40, 80, 380, 800, 1600, 2400],
    "co": [0, 1, 2, 10, 17, 34, 51],          # mg/m3
    "o3": [0, 50, 100, 168, 208, 748, 1000],
    "nh3": [0, 200, 400, 800, 1200, 1800, 2400],
}
POLLUTANT = {"PM2.5": "pm25", "PM10": "pm10", "NO2": "no2", "SO2": "so2", "CO": "co", "OZONE": "o3", "NH3": "nh3"}
# US EPA breakpoints (pre-2024 PM2.5 table), to turn WAQI's US AQI back into ug/m3
US_BP = {
    "pm25": [(0, 12, 0, 50), (12.1, 35.4, 51, 100), (35.5, 55.4, 101, 150), (55.5, 150.4, 151, 200),
             (150.5, 250.4, 201, 300), (250.5, 350.4, 301, 400), (350.5, 500.4, 401, 500)],
    "pm10": [(0, 54, 0, 50), (55, 154, 51, 100), (155, 254, 101, 150), (255, 354, 151, 200),
             (355, 424, 201, 300), (425, 504, 301, 400), (505, 604, 401, 500)],
}


def cpcb_sub_to_conc(sub, key):
    if sub is None:
        return None
    c = CPCB_BP[key]
    for k in range(1, len(IDX)):
        if sub <= IDX[k]:
            return c[k - 1] + (sub - IDX[k - 1]) / (IDX[k] - IDX[k - 1]) * (c[k] - c[k - 1])
    return c[-1]


def us_to_conc(aqi, key):
    if aqi is None:
        return None
    for cl, ch, il, ih in US_BP[key]:
        if aqi <= ih:
            return cl + (aqi - il) / (ih - il) * (ch - cl)
    cl, ch, il, ih = US_BP[key][-1]
    return cl + (aqi - il) / (ih - il) * (ch - cl)


def parse_time(iso):
    """Seconds since the epoch for a station's ISO time (0 if missing)."""
    try:
        return datetime.datetime.fromisoformat(iso).timestamp()
    except (TypeError, ValueError):
        return 0


def in_box(lat, lon):
    s, w, n, e = NCR_BOX
    return s <= lat <= n and w <= lon <= e


def _num(v):
    try:
        x = float(v)
        return x if x >= 0 else None
    except (TypeError, ValueError):
        return None


def fetch_records(fetch, api_key):
    """All records for the NCR states, paging through the API."""
    out = []
    for state in STATES:
        offset, total = 0, None
        while total is None or offset < total:
            url = "https://api.data.gov.in/resource/%s?%s" % (RESOURCE, urllib.parse.urlencode({
                "api-key": api_key, "format": "json", "limit": 500, "offset": offset,
                "filters[state]": state}))
            body, _ = fetch(url)
            d = json.loads(body)
            if d.get("status") not in (None, "ok") and "records" not in d:
                raise RuntimeError("data.gov.in: %s" % (d.get("message") or d.get("error") or d.get("status")))
            recs = d.get("records") or []
            out.extend(recs)
            total = int(d.get("total") or 0)
            if not recs:
                break
            offset += len(recs)
            if offset > 5000:   # safety stop
                break
    return out


def stations(fetch, api_key):
    """CPCB stations inside NCR, in the same shape as the WAQI ones."""
    by = {}
    for r in fetch_records(fetch, api_key):
        lat, lon = _num(r.get("latitude")), _num(r.get("longitude"))
        key = POLLUTANT.get((r.get("pollutant_id") or "").upper())
        if lat is None or lon is None or not key or not in_box(lat, lon):
            continue
        st = by.setdefault(r.get("station"), {
            "name": r.get("station"), "city": r.get("city"), "state": r.get("state"),
            "lat": lat, "lon": lon, "time": None, "subs": {}})
        try:
            t = datetime.datetime.strptime(r.get("last_update", ""), "%d-%m-%Y %H:%M:%S").replace(tzinfo=IST)
            st["time"] = max(st["time"] or t.isoformat(), t.isoformat())
        except ValueError:
            pass
        v = _num(r.get("avg_value"))
        if v is not None:
            st["subs"][key] = v
    out = []
    for st in by.values():
        subs = st.pop("subs")
        # CPCB rule: AQI needs at least 3 pollutants, one of them PM2.5 or PM10
        aqi = round(max(subs.values())) if len(subs) >= 3 and ("pm25" in subs or "pm10" in subs) else None
        dom = max(subs, key=subs.get) if subs else None
        st.update({
            "aqi": aqi, "dom": dom, "scale": "in", "avg24": True, "src": "cpcb",
            "pm25": cpcb_sub_to_conc(subs.get("pm25"), "pm25"),
            "pm10": cpcb_sub_to_conc(subs.get("pm10"), "pm10"),
            "subs": subs,
        })
        if st["time"]:
            out.append(st)
    return out
