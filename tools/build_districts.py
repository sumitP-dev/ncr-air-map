#!/usr/bin/env python3
"""One-time build of public/districts.geojson: NCR district boundaries from OpenStreetMap.

Looks each district up on Nominatim (1 request per second, per its usage policy) and keeps the
administrative boundary polygon, simplified to about 300 m. Re-run if district boundaries change:
    python3 tools/build_districts.py
"""
import json
import os
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "districts.geojson")
UA = "ncr-air-map/1.0 (one-time district boundary build)"

# NCR constituent areas (NCR Planning Board). Rajasthan's Alwar and Bharatpur area is listed with the
# districts carved from it in 2023, in case OpenStreetMap maps them separately.
NCR = {
    "Delhi": ["Central Delhi", "East Delhi", "New Delhi", "North Delhi", "North East Delhi", "North West Delhi",
              "Shahdara", "South Delhi", "South East Delhi", "South West Delhi", "West Delhi"],
    "Haryana": ["Faridabad", "Gurugram", "Nuh", "Rohtak", "Sonipat", "Rewari", "Jhajjar", "Panipat", "Palwal",
                "Bhiwani", "Charkhi Dadri", "Mahendragarh", "Jind", "Karnal"],
    "Uttar Pradesh": ["Meerut", "Ghaziabad", "Gautam Buddha Nagar", "Bulandshahr", "Baghpat", "Hapur", "Shamli",
                      "Muzaffarnagar"],
    "Rajasthan": ["Alwar", "Bharatpur", "Khairthal-Tijara", "Deeg", "Kotputli-Behror"],
}


def get(params):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r:
        return json.loads(r.read())


def rnd(coords):
    if isinstance(coords[0], (int, float)):
        return [round(coords[0], 4), round(coords[1], 4)]
    return [rnd(c) for c in coords]


def main():
    feats, missing = [], []
    for state, names in NCR.items():
        for name in names:
            res = []
            for q in ("%s district, %s, India" % (name, state), "%s, %s, India" % (name, state)):
                res = get({"q": q, "format": "jsonv2", "polygon_geojson": 1, "polygon_threshold": 0.003,
                           "addressdetails": 1, "limit": 5, "countrycodes": "in"})
                time.sleep(1.1)
                res = [r for r in res if r.get("addresstype") in ("state_district", "county", "district")
                       and (r.get("address") or {}).get("state") == state
                       and (r.get("geojson") or {}).get("type") in ("Polygon", "MultiPolygon")]
                if res:
                    break
            if not res:
                missing.append("%s (%s)" % (name, state))
                print("  missing:", name, state)
                continue
            r = res[0]
            feats.append({"type": "Feature", "id": len(feats), "properties": {
                "name": name, "state": state, "osm": "%s/%s" % (r.get("osm_type"), r.get("osm_id")),
            }, "geometry": {"type": r["geojson"]["type"], "coordinates": rnd(r["geojson"]["coordinates"])}})
            print("  ok: %-22s %-14s %s" % (name, state, r.get("display_name", "")[:60]))
    with open(OUT, "w") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, separators=(",", ":"))
    print("wrote %d districts to %s (%d KB); missing: %s" % (len(feats), OUT, os.path.getsize(OUT) // 1024, ", ".join(missing) or "none"))


if __name__ == "__main__":
    main()
