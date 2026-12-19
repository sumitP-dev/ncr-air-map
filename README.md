# Delhi NCR air, live

A live 3D air-pollution map of Delhi NCR. It shows hourly AQI as 3D columns on a 2 km grid corrected with live ground stations, plus 3D buildings with a street-level AQI haze, NASA fire hotspots (stubble burning), animated wind and a 72-hour time slider (past 24 h and a 48 h forecast). It covers all of NCR (26.6–30.1° N, 75.3–78.6° E): Delhi on a 2 km grid, and the Haryana, UP and Rajasthan NCR districts on a 5 km grid.

- **Search** any address, sector or landmark in NCR (suggestions appear as you type), or type coordinates such as `28.61, 77.21`. You can also use **My location**.
- **Share**: the address bar always holds the current view (spot, zoom, hour, pollutant and Map or Satellite), so any link opens exactly what you see. **Share this place** in the panel or on the map card opens your phone's share sheet (WhatsApp and others) with the AQI and the link, or copies them on a computer. A link without a chosen hour always shows the current air.
- **Satellite view**: the Map / Satellite switch (top left of the map) puts Esri World Imagery under all the AQI layers, with place labels kept on top. Your choice is remembered. On satellite, the grid is more see-through and the grey 3D buildings are hidden, since the imagery shows the real rooftops. Untick AQI grid for clear imagery.
- **Weather**: the panel and map card show weather for the selected spot and hour: conditions, temperature and feels-like, humidity and dew point, wind and gusts, rain, pressure, mixing height and ventilation index. The ventilation index tells you how well the air can clear pollution. There is also a 3-day chart of temperature, mixing height and rain. Data comes from Open-Meteo, with no key needed, and is cached 3 h per 2 km spot.
- **Stations on screen**: every monitor's name and latest AQI are labelled on the map from zoom 8.5. Where labels would overlap, the worst stations are kept. The Ground stations panel lists all monitors, worst first, with a search box; click one to fly to it.
- **Districts**: borders for 37 NCR districts and a "Districts by AQI" ranking. You can filter it by state. Each district shows its area-averaged map AQI for the selected hour, plus the average of its live CPCB monitors. Click a district for its rank, its range and a "Go to the worst spot" button. **District view** colours and raises whole districts instead of the grid. Boundaries come from OpenStreetMap via `python3 tools/build_districts.py` (run once; the result is `public/districts.geojson`).
- **Click anywhere** on the map: a card shows the area's name (village, sector or locality, with district and PIN code), its AQI and category, the main pollutant, PM2.5, PM10, NO₂, visibility, the worst hour in the next 24 h and the nearest station's reading. Hovering shows the AQI under the cursor.
- **See it with and without pollution**: a side-by-side satellite view of that exact spot with 3D buildings. Left is today's air, with haze drawn from the estimated visibility. Right is the same place in WHO-guideline air. Drag the divider and use the hour slider.

## Run

```bash
cp .env.example .env      # optional: add free keys for stations and fires
python3 server.py         # http://localhost:8000
```

Nothing to install: it needs only Python 3 and a browser. The map and model data also work if you open the page through any static server, but stations and fires need `server.py`, because it holds the keys and proxies the requests.

## Live data

| Layer | Source | Key | Refresh |
|---|---|---|---|
| 3D grid (PM2.5, PM10, NO₂, SO₂, CO, O₃, dust, AOD) | Open-Meteo Air Quality API (CAMS, which takes in satellite data), about 10 km cells | none | hourly model, page re-polls every 15 min |
| Wind (animated particles, Punjab to west UP) | Open-Meteo forecast | none | hourly |
| Satellite imagery (comparison view) | Esri World Imagery (check Esri's terms before public or commercial use) | none | static |
| Place search and area names | OpenStreetMap Nominatim (search, reverse lookup) and Photon (suggestions as you type), through the server (Nominatim limited to 1 request/s; results cached) | none | on demand |
| 3D buildings | OpenFreeMap (OpenStreetMap footprints and heights), zoom 13+ | none | static |
| Ground stations, official (preferred) | CPCB real-time feed on data.gov.in, all NCR monitors in Delhi, Haryana, UP and Rajasthan | `CPCB_API_KEY`, free at https://data.gov.in (sign up, then My Account, then generate API key) | hourly |
| Ground stations, fallback | WAQI `map/bounds` plus each station's feed for PM2.5/PM10 | `WAQI_TOKEN`, free at https://aqicn.org/data-platform/token/ | live |
| Fire hotspots | NASA FIRMS VIIRS NOAA-20, last 48 h | `FIRMS_MAP_KEY`, free at https://firms.modaps.eosdis.nasa.gov/api/map_key/ | about 3 h after each satellite pass |

## How AQI is computed

India's National AQI, with CPCB breakpoints. It uses 24 h means for PM2.5, PM10, NO₂ and SO₂, and 8 h means for CO and O₃, all computed from the model's hourly values (`public/app.js`, `BP`). It is model-based, so it will differ from official station AQI. WAQI station values are on the US EPA scale and are coloured on that scale.

## CPCB stations

The data.gov.in resource reports, for each station and pollutant, CPCB AQI sub-indices (despite the `min_value`/`avg_value` names; CO comes as e.g. 68). `cpcb.py` turns them back into µg/m³ with the CPCB breakpoints and computes each station's AQI by CPCB's rule (at least 3 pollutants, one of them PM2.5 or PM10). The values are 24 h means, so the correction compares them with the model's 24 h mean. If the CPCB feed fails, the server falls back to WAQI.

## History and forecast correction

While `server.py` runs, it records every station's reading once per hour in `data/history.db` (SQLite, nothing to install).
- **Panel chart:** "Past 7 days, measured" shows the nearest recorded station (within 10 km).
- **`/api/bias`:** for each station with at least 12 hours of history, it compares the last 7 days of readings with the model at the same hours (Open-Meteo keeps past days). It then takes the median ratio for PM2.5 and PM10.
- **On the map:** the current hour uses today's live station correction. Further into the forecast (and the past), it blends into this learned correction (`FUSE_DECAY_H`, about 12 h). Before, the forecast fell back to the raw model.

Leave the server running for a day or more to build up useful history.

## Health advice and GRAP

- **Health advice:** CPCB's health statement for the place's AQI category, plus general precautions and the cleanest 3-hour daytime window in the next 48 h. It is not medical advice.
- **GRAP panel:** which Graded Response Action Plan band Delhi's average AQI is in (Stage I 201–300, II 301–400, III 401–450, IV 451+), a summary of each stage's measures, and whether the forecast reaches a higher band. With `CPCB_API_KEY`, the average is over Delhi's CPCB stations, like the official bulletin; without it, it's a map estimate. CAQM declares the official stage.

## With and without pollution: how the haze is drawn

1. Light extinction b_ext (Mm⁻¹) = 10 (clean air) + 3.75·f(RH)·PM2.5 + 0.6·(PM10 − PM2.5), where f(RH) = (1 − RH)^−0.5, capped at 4.
2. Visual range V = 3912 / b_ext km (Koschmieder relation).
3. For each screen row, the slant distance d from the camera to the ground is worked out from pitch, zoom and field of view. The haze opacity there is 1 − exp(−3.912·d / V).
4. "Without pollution" uses PM2.5 15 and PM10 45 µg/m³ (WHO 2021 24-hour guidelines) at the same humidity.

This is an illustration based on physics, not a photograph. The satellite imagery is always a clear day.

## Station correction (fusion)

The CAMS model is smooth and often reads low in Delhi's winter. For each station that reported in the last 3 h:
1. WAQI's PM2.5/PM10 US-AQI values are converted back to µg/m³ (US EPA breakpoints).
2. It takes the log ratio of measured to modelled concentration at the station.
3. Those ratios are spread over a 2 km grid with Gaussian weights (about 6 km reach, `FUSE_KM`). Away from stations they blend back to the raw model (`FUSE_W0`), and the correction fades over about 12 h into past and forecast hours (`FUSE_DECAY_H`).
4. AQI is then recomputed from the corrected 24 h means.

The Ground stations panel shows a leave-one-out check: each station is predicted from the others, and the median PM2.5 error is given before and after correction. Untick "Station-corrected" to see the raw 10 km model.

## "Sources" panel

Live feeds don't measure sector shares such as "vehicles 21%"; those come from source-apportionment studies. Instead, the panel shows live signals for each likely source:
- fires upwind of Delhi on the current wind (stubble burning)
- wind speed (dispersion)
- dust and the PM2.5/PM10 ratio
- NO₂ and CO (traffic and combustion)
- SO₂ (coal, industry and power plants)

## Files

- `cpcb.py`: CPCB feed and AQI conversions. `history.py`: SQLite history and bias learning. `data/history.db` is created on first run.
- `server.py`: static server plus `/api/config`, `/api/stations`, `/api/firms` (10-minute cache) and `/api/om/*` (Open-Meteo, 1-hour cache to stay inside the free 10k-calls/day limit)
- `public/index.html`, `public/style.css`, `public/app.js`: MapLibre GL 4.7.1 with CARTO dark basemap, no build step

## Ideas to extend

- Sentinel-5P NO₂ satellite overlay via Copernicus or Google Earth Engine tiles.
- Store hourly snapshots (e.g. SQLite) to show history beyond 48 h.

## Put it online (Render)

The server is ready for public use:
- It only accepts the Open-Meteo requests the app makes, and only for the map area.
- It caps uncached Open-Meteo calls at 8,000 a day, below the free limit (`OPEN_METEO_DAILY_BUDGET`).
- It rate-limits each visitor (`API_RATE_PER_MIN`, default 240).
- Its response cache has a fixed maximum size.
- It compresses responses and sends basic security headers.
- It never shows keys in errors or logs.
- It answers a health check at `/healthz`.

1. Push this folder to a GitHub repository. `.env` and `data/` are git-ignored, so your keys stay local.
2. In Render: **New → Blueprint**, then pick the repository. Render reads `render.yaml` and asks for `CPCB_API_KEY`, `FIRMS_MAP_KEY` and `WAQI_TOKEN`; paste them there.
3. Render builds the `Dockerfile` and gives you a public `https://ncr-air-map-….onrender.com` address. Each push to GitHub redeploys it.

The free plan sleeps after 15 idle minutes, so the next visitor waits about a minute. It also starts the station history again after each restart. The starter plan stays on, and with the `disk` block in `render.yaml` enabled it keeps the history.

The same Dockerfile runs anywhere. Use `docker run -p 8000:8000 --env-file .env -v ncr-data:/data <image>`, behind an HTTPS proxy. Set `TRUST_PROXY=0` if nothing sits in front of it.

Third-party services this public site relies on:
- **OpenStreetMap Nominatim (search):** allows light use only. The server caches lookups and keeps to 1 request a second.
- **Esri World Imagery:** for production use, Esri expects an ArcGIS account.
- **CARTO basemaps:** free for non-commercial use.
- **Open-Meteo:** free for non-commercial use.

For commercial use or heavy traffic, move to the paid plans of these services.

