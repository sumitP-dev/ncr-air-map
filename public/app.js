{
// ---------- grids ----------
// Model source grids (Open-Meteo / CAMS): fine core over Delhi, coarser over the rest of NCR.
const CORE_SRC = { lat0: 28.2, lon0: 76.7, step: 0.1, nlat: 10, nlon: 11 };
const OUT_SRC  = { lat0: 26.6, lon0: 75.3, step: 0.2, nlat: 19, nlon: 18 };
// Derived, station-corrected fields. Cell edges line up: the core box 28.15–29.15 N, 76.65–77.75 E
// is cut out of the outer field exactly.
const FCORE = { lat0: 28.16, lon0: 76.66, step: 0.02, nlat: 50, nlon: 55 };
const FOUT  = { lat0: 26.625, lon0: 75.325, step: 0.05, nlat: 70, nlon: 66 };
const CORE_BOX = { s: 28.15, n: 29.15, w: 76.65, e: 77.75 };
const NCR_BOX = { s: 26.6, n: 30.1, w: 75.3, e: 78.6 };
const WIND = { lat0: 26.5, lon0: 73.5, step: 0.5, nlat: 12, nlon: 12 };   // Punjab to west UP

const DELHI = [28.61, 77.21];
const REFRESH_MS = 15 * 60 * 1000;
const FRESH_H = 3, FUSE_KM = 6, FUSE_W0 = 0.25, FUSE_DECAY_H = 12;
const POLL = ['pm2_5', 'pm10', 'nitrogen_dioxide', 'sulphur_dioxide', 'carbon_monoxide', 'ozone'];
const PM = ['pm2_5', 'pm10'];
const EXTRA = ['dust', 'aerosol_optical_depth'];
const LABEL = { pm2_5: 'PM2.5', pm10: 'PM10', nitrogen_dioxide: 'NO₂', sulphur_dioxide: 'SO₂', carbon_monoxide: 'CO', ozone: 'O₃', aqi: 'AQI' };
const IDX = [0, 50, 100, 200, 300, 400, 500];
const BP = {
  pm2_5:            { c: [0, 30, 60, 90, 120, 250, 380],    avg: 24, unit: 'µg/m³' },
  pm10:             { c: [0, 50, 100, 250, 350, 430, 510],  avg: 24, unit: 'µg/m³' },
  nitrogen_dioxide: { c: [0, 40, 80, 180, 280, 400, 520],   avg: 24, unit: 'µg/m³' },
  sulphur_dioxide:  { c: [0, 40, 80, 380, 800, 1600, 2400], avg: 24, unit: 'µg/m³' },
  carbon_monoxide:  { c: [0, 1, 2, 10, 17, 34, 51],         avg: 8,  unit: 'mg/m³', k: 0.001 },
  ozone:            { c: [0, 50, 100, 168, 208, 748, 1000], avg: 8,  unit: 'µg/m³' },
};
const CATS = [
  [50, 'Good', '#3fb950'], [100, 'Satisfactory', '#a3d65c'], [200, 'Moderate', '#f2d635'],
  [300, 'Poor', '#f59b2c'], [400, 'Very poor', '#e5413b'], [Infinity, 'Severe', '#c2185b'],
];
const CLEAN = { pm2_5: 15, pm10: 45 };   // WHO 2021 24-hour guideline levels
const PLACE_SETS = {
  delhi: [
    ['Connaught Place', 28.6315, 77.2167], ['Anand Vihar', 28.6469, 77.3159], ['ITO', 28.6289, 77.2410],
    ['Punjabi Bagh', 28.6683, 77.1167], ['Rohini', 28.7325, 77.1197], ['Narela', 28.8526, 77.0929],
    ['Dwarka', 28.5921, 77.0460], ['Okhla', 28.5308, 77.2713], ['Jahangirpuri', 28.7259, 77.1633],
    ['Wazirpur', 28.6997, 77.1655], ['Bawana', 28.7998, 77.0336], ['Mundka', 28.6823, 77.0313],
    ['Lodhi Road', 28.5918, 77.2273], ['Vivek Vihar', 28.6720, 77.3152], ['Najafgarh', 28.6090, 76.9855],
  ],
  ncr: [
    ['New Delhi', 28.6139, 77.2090], ['Noida', 28.5355, 77.3910], ['Greater Noida', 28.4744, 77.5040],
    ['Ghaziabad', 28.6692, 77.4538], ['Gurugram', 28.4595, 77.0266], ['Faridabad', 28.4089, 77.3178],
    ['Sonipat', 28.9931, 77.0151], ['Bahadurgarh', 28.6920, 76.9240], ['Meerut', 28.9845, 77.7064],
    ['Panipat', 29.3909, 76.9635], ['Karnal', 29.6857, 76.9905], ['Rohtak', 28.8955, 76.6066],
    ['Jhajjar', 28.6063, 76.6565], ['Rewari', 28.1990, 76.6190], ['Palwal', 28.1440, 77.3260],
    ['Nuh', 28.1024, 77.0011], ['Hapur', 28.7306, 77.7759], ['Bulandshahr', 28.4070, 77.8498],
    ['Baghpat', 28.9448, 77.2183], ['Muzaffarnagar', 29.4727, 77.7085], ['Shamli', 29.4497, 77.3123],
    ['Jind', 29.3159, 76.3159], ['Bhiwani', 28.7930, 76.1390], ['Alwar', 27.5530, 76.6346],
    ['Bharatpur', 27.2152, 77.4930],
  ],
};
const ALL_PLACES = [...PLACE_SETS.delhi, ...PLACE_SETS.ncr];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- state ----------
const S = {
  times: [], nowIdx: 0, t: 0, start: 0, end: 0, modelLoaded: false,
  core: [], outer: [],           // model points: { raw:{var:[]}, sub:{var:[]} }
  fc: null, fo: null,            // derived fields: { sub:{var:Float32Array}, aqi, dom }
  resid: { pm2_5: [], pm10: [] }, check: null,
  bias: { pm2_5: [], pm10: [] }, biasInfo: null,   // learned from server history: corrects forecast hours
  stSource: null, hist: null,
  wind: [], windTimes: [], wti: -1,
  stations: [], fires: [], cfg: { waqi: false, firms: false },
  metric: 'aqi', fuse: true, scale: 40, windOn: true, placeSet: 'ncr',
  sel: { name: 'Connaught Place', lat: 28.6315, lon: 77.2167 },
  playing: null,
};

// ---------- shareable links ----------
// The URL hash records the view, so a copied link opens the same spot, hour and layers:
// #at=28.6315,77.2167&z=13.5&h=2026-12-19T14:00&show=pm2_5&map=sat&name=Connaught%20Place
// Without h the link always shows the current hour; with it, that exact hour if it is still in range.
function readLink(hash = location.hash) {
  const p = new URLSearchParams(hash.slice(1)), o = {};
  const at = (p.get('at') || '').split(',').map(Number);
  if (at.length === 2 && at.every(Number.isFinite) && inBox(NCR_BOX, at[0], at[1])) { o.lat = at[0]; o.lon = at[1]; }
  const z = +p.get('z'); if (z >= 5 && z <= 19) o.zoom = z;
  const h = p.get('h'); if (/^\d{4}-\d\d-\d\dT\d\d:00$/.test(h || '')) o.hour = h;
  const m = p.get('show'); if (m && [...document.querySelectorAll('#metric option')].some(x => x.value === m)) o.metric = m;
  const b = p.get('map'); if (b === 'sat' || b === 'map') o.map = b;
  const n = (p.get('name') || '').trim().slice(0, 80); if (n) o.name = n;
  return o;
}

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cat = v => CATS.find(c => Math.round(v) <= c[0]);
const fmt = (v, d = 0) => v == null || isNaN(v) ? '—' : v.toFixed(d);
const status = (msg, err) => { const el = $('status'); el.textContent = msg; el.className = err ? 'err' : ''; };
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const inBox = (b, lat, lon) => lat >= b.s && lat <= b.n && lon >= b.w && lon <= b.e;
// the view from a shared link (see readLink)
const LINK = readLink();
if (LINK.lat != null) S.sel = { name: LINK.name || `${LINK.lat.toFixed(4)}° N, ${LINK.lon.toFixed(4)}° E`, lat: LINK.lat, lon: LINK.lon };
if (LINK.metric) { S.metric = LINK.metric; document.getElementById('metric').value = LINK.metric; }
if (LINK.map) try { localStorage.setItem('basemap', LINK.map); } catch {}

function subIndex(v, c) {
  if (v == null || isNaN(v)) return null;
  for (let k = 1; k < c.length; k++) if (v <= c[k]) return IDX[k - 1] + (v - c[k - 1]) / (c[k] - c[k - 1]) * (IDX[k] - IDX[k - 1]);
  return 500;
}
function rolling(arr, w) {
  const out = new Array(arr.length).fill(null), need = Math.ceil(w * 0.75);
  let s = 0, n = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] != null) { s += arr[i]; n++; }
    const o = i - w;
    if (o >= 0 && arr[o] != null) { s -= arr[o]; n--; }
    if (n >= need) out[i] = s / n;
  }
  return out;
}
function istHour(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:00`;
}
function timeLabel(s) {
  const [d, h] = s.split('T');
  const dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + h + ' IST';
}
function bearing(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180, y = Math.sin((lon2 - lon1) * r) * Math.cos(lat2 * r);
  const x = Math.cos(lat1 * r) * Math.sin(lat2 * r) - Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function km(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
const compass = d => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(d / 22.5) % 16];
const ago = iso => { const h = (Date.now() - Date.parse(iso)) / 3.6e6; return isNaN(h) ? '' : h < 1 ? `${Math.max(1, Math.round(h * 60))} min ago` : `${Math.round(h)} h ago`; };

// ---------- interpolation ----------
function gridPoints(g) {
  const pts = [];
  for (let i = 0; i < g.nlat; i++) for (let j = 0; j < g.nlon; j++) pts.push([+(g.lat0 + i * g.step).toFixed(4), +(g.lon0 + j * g.step).toFixed(4)]);
  return pts;
}
function weights(g, lat, lon) {
  const fi = Math.min(Math.max((lat - g.lat0) / g.step, 0), g.nlat - 1), fj = Math.min(Math.max((lon - g.lon0) / g.step, 0), g.nlon - 1);
  const i0 = Math.floor(fi), j0 = Math.floor(fj), i1 = Math.min(i0 + 1, g.nlat - 1), j1 = Math.min(j0 + 1, g.nlon - 1);
  const a = fi - i0, b = fj - j0;
  return [[i0 * g.nlon + j0, (1 - a) * (1 - b)], [i0 * g.nlon + j1, (1 - a) * b], [i1 * g.nlon + j0, a * (1 - b)], [i1 * g.nlon + j1, a * b]];
}
function blend(ws, get) {
  let s = 0, w = 0;
  for (const [i, wt] of ws) { if (!wt) continue; const v = get(i); if (v != null && !isNaN(v)) { s += v * wt; w += wt; } }
  return w ? s / w : null;
}
function nearestIdx(g, lat, lon) {
  const i = Math.round(Math.min(Math.max((lat - g.lat0) / g.step, 0), g.nlat - 1)), j = Math.round(Math.min(Math.max((lon - g.lon0) / g.step, 0), g.nlon - 1));
  return i * g.nlon + j;
}
const isCore = (lat, lon) => inBox(CORE_BOX, lat, lon);
const srcFor = (lat, lon) => isCore(lat, lon) ? [CORE_SRC, S.core] : [OUT_SRC, S.outer];
const fieldFor = (lat, lon) => isCore(lat, lon) ? [FCORE, S.fc] : [FOUT, S.fo];
function fval(F, i, t, m) {
  const a = m === 'aqi' ? F.aqi : F.sub[m], x = a[i * S.times.length + t];
  return isNaN(x) ? null : x;
}
function sample(lat, lon, t, m = S.metric) {
  const [g, F] = fieldFor(lat, lon);
  return F ? blend(weights(g, lat, lon), i => fval(F, i, t, m)) : null;
}
function rawModel(lat, lon, t, v) {
  const [g, D] = srcFor(lat, lon);
  return D.length ? blend(weights(g, lat, lon), i => D[i].raw[v][t]) : null;
}
// How much of today's station correction applies at hour t. CPCB readings are 24 h means, so they
// describe the whole past day: full strength over that window, fading only beyond it.
function decay(t) {
  const lo = S.stSource === 'cpcb' ? S.nowIdx - 23 : S.nowIdx;
  const gap = t > S.nowIdx ? t - S.nowIdx : t < lo ? lo - t : 0;
  return Math.exp(-gap / FUSE_DECAY_H);
}
function corrFrom(list, lat, lon, skip = -1) {
  let s = 0, w = 0;
  const dLat = FUSE_KM * 3 / 111;
  list.forEach((p, k) => {
    if (k === skip || Math.abs(p.lat - lat) > dLat || Math.abs(p.lon - lon) > dLat * 1.2) return;
    const d = km(lat, lon, p.lat, p.lon), wt = Math.exp(-((d / FUSE_KM) ** 2));
    s += wt * p.r; w += wt;
  });
  return s / (w + FUSE_W0);
}
function model24(lat, lon, t, v) {
  let s = 0, n = 0;
  for (let u = Math.max(0, t - 23); u <= t; u++) { const x = rawModel(lat, lon, u, v); if (x != null) { s += x; n++; } }
  return n >= 18 ? s / n : null;
}
// Correction at hour t: today's station residuals near "now", fading into what history has learned.
function corrPair(lat, lon, v) {
  if (!S.fuse || !PM.includes(v)) return [0, 0];
  return [S.resid[v].length ? corrFrom(S.resid[v], lat, lon) : 0, S.bias[v].length ? corrFrom(S.bias[v], lat, lon) : 0];
}
const corrAt = (c, d) => c[0] * d + c[1] * (1 - d);
function rawAt(lat, lon, t, v) {
  const m = rawModel(lat, lon, t, v);
  if (m == null) return m;
  const c = corrPair(lat, lon, v);
  return c[0] || c[1] ? m * Math.exp(corrAt(c, decay(t))) : m;
}

// ---------- data ----------
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 120)}`);
  return r.json();
}
// Open-Meteo through the server (cached for everyone), or straight from the browser when the server
// can't reach it: Open-Meteo limits shared cloud addresses such as Render's, but each visitor's own
// address has its own free allowance.
const OM_DIRECT = { aq: 'https://air-quality-api.open-meteo.com/v1/air-quality?', wx: 'https://api.open-meteo.com/v1/forecast?' };
async function omGet(kind, q) {
  if (S.cfg.offline) return getJSON(OM_DIRECT[kind] + q);
  try { return await getJSON(`/api/om/${kind}?${q}`); }
  catch (err) {
    if (/^4\d\d /.test(err.message) && !/^429 /.test(err.message)) throw err;   // a bad request fails the same way direct
    return getJSON(OM_DIRECT[kind] + q);
  }
}

function processLoc(loc) {
  const raw = {}, sub = {};
  for (const v of [...POLL, ...EXTRA]) raw[v] = loc.hourly[v];
  for (const v of POLL) {
    const k = BP[v].k || 1;
    sub[v] = rolling(raw[v].map(x => x == null ? null : x * k), BP[v].avg).map(x => subIndex(x, BP[v].c));
  }
  return { raw, sub };
}
async function loadGrid(g) {
  const pts = gridPoints(g);
  const q = new URLSearchParams({
    latitude: pts.map(p => p[0]).join(','), longitude: pts.map(p => p[1]).join(','),
    hourly: [...POLL, ...EXTRA].join(','), past_days: 2, forecast_days: 3, timezone: 'Asia/Kolkata',
  });
  const data = await omGet('aq', q);
  return Array.isArray(data) ? data : [data];
}
async function loadModel() {
  const [core, outer] = await Promise.all([loadGrid(CORE_SRC), loadGrid(OUT_SRC)]);
  S.times = core[0].hourly.time;
  S.core = core.map(processLoc);
  S.outer = outer.map(processLoc);
  S.nowIdx = Math.max(0, S.times.indexOf(istHour()));
  S.start = Math.max(0, S.nowIdx - 24);
  S.end = Math.min(S.times.length - 1, S.nowIdx + 48);
  if (!S.modelLoaded) { const i = LINK.hour ? S.times.indexOf(LINK.hour) : -1; S.t = i >= S.start && i <= S.end ? i : S.nowIdx; }
  S.t = Math.min(Math.max(S.t, S.start), S.end);
  S.modelLoaded = true;
  for (const id of ['hour', 'cmp-hour']) { const h = $(id); h.min = S.start; h.max = S.end; h.value = S.t; }
}

async function loadWind() {
  const pts = gridPoints(WIND);
  const q = new URLSearchParams({
    latitude: pts.map(p => p[0]).join(','), longitude: pts.map(p => p[1]).join(','),
    hourly: 'wind_speed_10m,wind_direction_10m,relative_humidity_2m', past_days: 2, forecast_days: 3, timezone: 'Asia/Kolkata',
  });
  const data = await omGet('wx', q);
  const list = Array.isArray(data) ? data : [data];
  S.windTimes = list[0].hourly.time;
  const r = Math.PI / 180;
  S.wind = list.map((loc, i) => {
    const spd = loc.hourly.wind_speed_10m, dir = loc.hourly.wind_direction_10m;
    return {
      lat: pts[i][0], lon: pts[i][1], spd, dir, rh: loc.hourly.relative_humidity_2m,
      u: spd.map((s, k) => s == null ? null : -s * Math.sin(dir[k] * r)),
      v: spd.map((s, k) => s == null ? null : -s * Math.cos(dir[k] * r)),
    };
  });
}
async function loadConfig() {
  try { S.cfg = await getJSON('/api/config'); } catch { S.cfg = { waqi: false, firms: false, offline: true }; }
}
// Stations come from the server already in µg/m³: official CPCB (India AQI scale, 24 h means) or WAQI (US scale, hourly).
async function loadStations() {
  if (!S.cfg.stations) return;
  const d = await getJSON('/api/stations');
  if (d.status !== 'ok') throw new Error(d.error || 'stations');
  S.stSource = d.source;
  S.stations = d.data.map(s => ({
    lat: +s.lat, lon: +s.lon, aqi: s.aqi == null ? NaN : Math.round(+s.aqi), name: s.name || 'Station', time: s.time || '',
    state: s.state, scale: s.scale, avg24: !!s.avg24, dom: s.dom,
    pm25: s.pm25 == null ? null : +s.pm25, pm10: s.pm10 == null ? null : +s.pm10,
    fresh: (Date.now() - Date.parse(s.time)) / 3.6e6 <= FRESH_H,
  })).filter(s => Number.isFinite(s.aqi) && Number.isFinite(s.lat));
}
async function loadBias() {
  if (S.cfg.offline) return;
  const d = await getJSON('/api/bias');
  S.bias = { pm2_5: [], pm10: [] };
  for (const s of d.stations) for (const v of PM) if (s[v] != null) S.bias[v].push({ lat: s.lat, lon: s.lon, r: s[v] });
  S.biasInfo = d.stations.length ? { stations: d.stations.length, hours: d.hours } : null;
}
async function loadFires() {
  if (!S.cfg.firms) return;
  const r = await fetch('/api/firms?bbox=73.5,26.5,79,32.6&days=2');
  if (!r.ok) throw new Error('FIRMS ' + r.status);
  const lines = (await r.text()).trim().split('\n');
  const head = lines.shift().split(',');
  const [la, lo, fr, dd, tt, cf] = ['latitude', 'longitude', 'frp', 'acq_date', 'acq_time', 'confidence'].map(n => head.indexOf(n));
  if (la < 0) throw new Error('FIRMS: ' + head.join(',').slice(0, 80));
  S.fires = lines.map(l => l.split(',')).map(c => ({ lat: +c[la], lon: +c[lo], frp: +c[fr] || 0, date: c[dd], time: c[tt], conf: c[cf] }))
    .filter(f => Number.isFinite(f.lat) && f.conf !== 'l');
}

// ---------- station fusion ----------
function computeResiduals() {
  S.resid = { pm2_5: [], pm10: [] };
  for (const s of S.stations) {
    if (!s.fresh || !inBox(NCR_BOX, s.lat, s.lon)) continue;
    for (const [v, obs] of [['pm2_5', s.pm25], ['pm10', s.pm10]]) {
      const mod = s.avg24 ? model24(s.lat, s.lon, S.nowIdx, v) : rawModel(s.lat, s.lon, S.nowIdx, v);
      if (obs > 1 && mod > 1) S.resid[v].push({ lat: s.lat, lon: s.lon, r: Math.max(-1.5, Math.min(1.5, Math.log(obs / mod))), obs, mod });
    }
  }
  const L = S.resid.pm2_5;
  if (L.length >= 5) {
    const rawErr = L.map(p => Math.abs(p.mod - p.obs) / p.obs);
    const fusedErr = L.map((p, k) => Math.abs(p.mod * Math.exp(corrFrom(L, p.lat, p.lon, k)) - p.obs) / p.obs);
    S.check = { n: L.length, bias: median(L.map(p => p.mod / p.obs)) - 1, raw: median(rawErr), fused: median(fusedErr) };
  } else S.check = null;
}
function computeField(def, src, data) {
  const T = S.times.length, n = def.nlat * def.nlon;
  const F = { sub: {}, aqi: new Float32Array(n * T).fill(NaN), dom: new Uint8Array(n * T) };
  for (const v of POLL) F.sub[v] = new Float32Array(n * T).fill(NaN);
  const dec = S.times.map((_, t) => decay(t));
  const hourly = new Array(T);
  for (let i = 0; i < def.nlat; i++) for (let j = 0; j < def.nlon; j++) {
    const c = i * def.nlon + j, lat = def.lat0 + i * def.step, lon = def.lon0 + j * def.step, ws = weights(src, lat, lon), base = c * T;
    for (const v of POLL) {
      const out = F.sub[v];
      if (PM.includes(v)) {
        const corr = corrPair(lat, lon, v), on = corr[0] || corr[1];
        for (let t = 0; t < T; t++) {
          const m = blend(ws, g => data[g].raw[v][t]);
          hourly[t] = m == null ? null : on ? m * Math.exp(corrAt(corr, dec[t])) : m;
        }
        const avg = rolling(hourly, BP[v].avg);
        for (let t = 0; t < T; t++) { const s = subIndex(avg[t], BP[v].c); if (s != null) out[base + t] = s; }
      } else {
        for (let t = 0; t < T; t++) { const s = blend(ws, g => data[g].sub[v][t]); if (s != null) out[base + t] = s; }
      }
    }
    for (let t = 0; t < T; t++) {
      let best = NaN, who = 0;
      for (let k = 0; k < POLL.length; k++) { const x = F.sub[POLL[k]][base + t]; if (!isNaN(x) && (isNaN(best) || x > best)) { best = x; who = k; } }
      F.aqi[base + t] = best; F.dom[base + t] = who;
    }
  }
  return F;
}
function computeFields() {
  if (!S.core.length) return;
  S.fc = computeField(FCORE, CORE_SRC, S.core);
  S.fo = computeField(FOUT, OUT_SRC, S.outer);
}
function domAt(lat, lon, t) {
  const [g, F] = fieldFor(lat, lon);
  const c = nearestIdx(g, lat, lon) * S.times.length + t;
  return isNaN(F.aqi[c]) ? null : POLL[F.dom[c]];
}

// ---------- wind & visibility ----------
function windVal(lat, lon, ti, key) {
  if (ti < 0 || !S.wind.length) return null;
  if (!inBox({ s: WIND.lat0, n: WIND.lat0 + (WIND.nlat - 1) * WIND.step, w: WIND.lon0, e: WIND.lon0 + (WIND.nlon - 1) * WIND.step }, lat, lon)) return null;
  return blend(weights(WIND, lat, lon), i => S.wind[i][key][ti]);
}
function windUV(lat, lon, ti) {
  const u = windVal(lat, lon, ti, 'u'), v = windVal(lat, lon, ti, 'v');
  return u == null || v == null ? null : [u, v];
}
function windAt(lat, lon, t) {
  const uv = windUV(lat, lon, S.windTimes.indexOf(S.times[t]));
  if (!uv) return null;
  return { spd: Math.hypot(uv[0], uv[1]), dir: (Math.atan2(-uv[0], -uv[1]) * 180 / Math.PI + 360) % 360 };
}
const rhAt = (lat, lon, t) => windVal(lat, lon, S.windTimes.indexOf(S.times[t]), 'rh');
// Visual range in km: IMPROVE-style extinction from PM and humidity, then Koschmieder (V = 3.912 / b_ext).
function visibilityKm(pm25, pm10, rh) {
  const f = Math.min(4, Math.pow(1 - Math.min(rh ?? 60, 95) / 100, -0.5));
  const bext = 10 + 3.75 * f * (pm25 || 0) + 0.6 * Math.max(0, (pm10 || 0) - (pm25 || 0));   // Mm⁻¹
  return Math.min(80, 3912 / bext);
}

// ---------- geometry ----------
function square(lat, lon, half, inset) {
  const a = half - inset;
  return [[[lon - a, lat - a], [lon + a, lat - a], [lon + a, lat + a], [lon - a, lat + a], [lon - a, lat - a]]];
}
function circle(lat, lon, rKm, n = 14) {
  const ring = [];
  for (let k = 0; k <= n; k++) {
    const th = (k / n) * 2 * Math.PI;
    ring.push([lon + (rKm / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.cos(th), lat + (rKm / 110.57) * Math.sin(th)]);
  }
  return [ring];
}
// One reusable feature list for the whole NCR: Delhi core at 2 km, the rest at 5 km.
const CELLS = [];
gridPoints(FCORE).forEach(([lat, lon], i) => CELLS.push({ core: true, i, lat, lon, w: FCORE.step ** 2, f: { type: 'Feature', id: CELLS.length, properties: { v: 0 }, geometry: { type: 'Polygon', coordinates: square(lat, lon, FCORE.step / 2, 0.0012) } } }));
gridPoints(FOUT).forEach(([lat, lon], i) => {
  if (isCore(lat, lon)) return;
  CELLS.push({ core: false, i, lat, lon, w: FOUT.step ** 2, f: { type: 'Feature', id: CELLS.length, properties: { v: 0 }, geometry: { type: 'Polygon', coordinates: square(lat, lon, FOUT.step / 2, 0.003) } } });
});
const GRID_FC = { type: 'FeatureCollection', features: CELLS.map(c => c.f) };
function gridGeoJSON() {
  for (const c of CELLS) { const v = fval(c.core ? S.fc : S.fo, c.i, S.t, S.metric); c.f.properties.v = v == null ? 0 : Math.round(v); }
  return GRID_FC;
}
function stationsGeoJSON(rKm) {
  return { type: 'FeatureCollection', features: S.stations.map((s, id) => ({ type: 'Feature', id,
    properties: { aqi: s.aqi, scale: s.scale || 'us', name: s.name, time: s.time, pm25: s.pm25 == null ? '' : Math.round(s.pm25), stale: !s.fresh },
    geometry: { type: 'Polygon', coordinates: circle(s.lat, s.lon, rKm) } })) };
}
function firesGeoJSON() {
  return { type: 'FeatureCollection', features: S.fires.map(f => ({ type: 'Feature', properties: { frp: f.frp, when: `${f.date} ${f.time.padStart(4, '0').replace(/(..)(..)/, '$1:$2')} UTC` }, geometry: { type: 'Point', coordinates: [f.lon, f.lat] } })) };
}
function windGeoJSON() {
  const ti = S.wti;
  return { type: 'FeatureCollection', features: ti < 0 ? [] : S.wind.map(w => ({ type: 'Feature', properties: { rot: (w.dir[ti] + 180) % 360, spd: w.spd[ti] }, geometry: { type: 'Point', coordinates: [w.lon, w.lat] } })) };
}

// ---------- main map ----------
// Colours switch exactly at the CPCB category boundaries, so every colour matches the legend.
const catStep = prop => ['step', ['round', ['get', prop]], '#3fb950', 51, '#a3d65c', 101, '#f2d635', 201, '#f59b2c', 301, '#e5413b', 401, '#c2185b'];
const aqiColor = catStep('v');
const usColor = ['case', ['get', 'stale'], '#5b6470',
  ['==', ['get', 'scale'], 'in'], catStep('aqi'),
  ['step', ['get', 'aqi'], '#3fb950', 51, '#f2d635', 101, '#f59b2c', 151, '#e5413b', 201, '#9b4dca', 301, '#7e0023']];
const gridHeight = () => ['*', ['get', 'v'], S.scale];
const stHeight = () => ['+', 2000, ['*', ['get', 'aqi'], S.scale * 1.15]];
const ST_ZOOM = 12.3;
const BUILDINGS = (color, minzoom) => ({
  id: 'buildings', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom,
  filter: ['!=', ['get', 'hide_3d'], true], paint: {
    'fill-extrusion-color': color,
    'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], minzoom, 0, minzoom + 0.7, ['coalesce', ['get', 'render_height'], 6]],
    'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
    'fill-extrusion-opacity': 0.92 } });

// ---------- phone layout: bottom sheet and layers menu ----------
const MOBILE = matchMedia('(max-width: 760px), (max-height: 500px) and (max-width: 1000px)');   // phones, portrait or landscape
const LANDSCAPE = matchMedia('(max-height: 500px) and (orientation: landscape) and (max-width: 1000px)');   // side panel, no sheet
let sheetState = 'peek';
function peekHeight() {
  // the sheet's peek shows the handle, place name and the big AQI number
  const panel = $('panel'), big = $('place').querySelector('.big');   // relative, so the sheet's position doesn't matter
  return Math.round(big.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + panel.scrollTop + 12);
}
// Changing map padding mid-flight cancels the flight, so only apply real changes, and wait while it moves.
function setPad(p) {
  const cur = map.getPadding();
  if (['top', 'bottom', 'left', 'right'].every(k => Math.abs((cur[k] || 0) - p[k]) < 2)) return;
  if (map.isMoving()) { map.once('moveend', () => setPad(p)); return; }
  map.setPadding(p);
}
function layoutMobile() {
  if (!MOBILE.matches) { document.documentElement.style.removeProperty('--peek'); setPad({ top: 0, bottom: 0, left: 0, right: 0 }); return; }
  if (LANDSCAPE.matches) { setPad({ top: 10, bottom: $('controls').offsetHeight + 10, left: 0, right: 0 }); return; }
  const peek = Math.max(118, Math.min(190, peekHeight()));
  document.documentElement.style.setProperty('--peek', peek + 'px');
  setPad({ top: 40, bottom: peek + $('controls').offsetHeight + 10, left: 0, right: 0 });
}
function sheetTo(state) {
  if (!MOBILE.matches || LANDSCAPE.matches) return;
  sheetState = state;
  const panel = $('panel');
  panel.classList.toggle('half', state === 'half');
  panel.classList.toggle('full', state === 'full');
  if (state !== 'full') panel.scrollTop = 0;
  $('sheet-handle').setAttribute('aria-label', state === 'full' ? 'Show the map' : 'Show more details');
  $('sheet-handle').setAttribute('aria-expanded', String(state !== 'peek'));
}
function initSheet() {
  const panel = $('panel');
  let drag = null, suppressClick = false;
  const peekPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--peek')) || 150;
  const stops = () => { const H = panel.offsetHeight; return { full: 0, half: Math.round(H * 0.45), peek: H - peekPx() }; };
  const offset = () => new DOMMatrixReadOnly(getComputedStyle(panel).transform).m42;
  const setY = y => { const st = stops(); panel.style.transform = `translateY(${Math.max(0, Math.min(st.peek, y))}px)`; };
  // Snap to the nearest stop, or to the next one in the direction of a quick flick.
  const snap = (pos, v, moved) => {
    const st = stops(), order = ['full', 'half', 'peek'], from = order.indexOf(sheetState);
    let target;
    if (v > 0.3 || (moved > 40 && v >= 0)) target = order.find(k => st[k] > pos + 8) || 'peek';          // pulled down
    else if (v < -0.3 || (moved < -40 && v <= 0)) target = [...order].reverse().find(k => st[k] < pos - 8) || 'full';   // pushed up
    else target = order.reduce((a, k) => Math.abs(st[k] - pos) < Math.abs(st[a] - pos) ? k : a, order[from]);
    panel.classList.remove('dragging'); panel.style.transform = '';
    sheetTo(target);
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 350);
  };
  const begin = (y, onHandle) => {
    drag = { y0: y, y, base: offset(), mode: null, onHandle, samples: [[performance.now(), y]] };
  };
  const toSheet = y => { drag.mode = 'sheet'; drag.y0 = y; drag.base = offset(); panel.classList.add('dragging'); };   // y: where the sheet starts following
  const follow = y => {
    setY(drag.base + (y - drag.y0));
    drag.samples.push([performance.now(), y]);
    if (drag.samples.length > 6) drag.samples.shift();
  };
  const finish = () => {
    if (!drag) return;
    if (drag.mode === 'sheet') {
      const a = drag.samples[0], b = drag.samples[drag.samples.length - 1];
      snap(offset(), (b[1] - a[1]) / Math.max(16, b[0] - a[0]), offset() - drag.base);
    }
    drag = null;
  };
  const usable = t => MOBILE.matches && !LANDSCAPE.matches && !t.closest('input, select, textarea, .maplibregl-map');

  // Touch: drag anywhere on the sheet. When the sheet is fully open, the content scrolls first and
  // the sheet only follows a downward drag once the content is scrolled back to the top.
  panel.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || !usable(e.target)) { drag = null; return; }
    const t = e.touches[0];
    begin(t.clientY, !!e.target.closest('#sheet-handle'));
    drag.x0 = t.clientX;
  }, { passive: true });
  panel.addEventListener('touchmove', e => {
    if (!drag || e.touches.length !== 1) return;
    const t = e.touches[0], dy = t.clientY - drag.y0, dx = t.clientX - drag.x0;
    if (!drag.mode) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      if (Math.abs(dx) > Math.abs(dy)) { drag.mode = 'none'; return; }   // sideways: let lists and charts have it
      if (drag.onHandle || sheetState !== 'full' || (panel.scrollTop <= 0 && dy > 0)) toSheet(drag.y0);   // count from the first touch
      else drag.mode = 'scroll';
    }
    if (drag.mode === 'scroll' && panel.scrollTop <= 0 && t.clientY > drag.y) toSheet(t.clientY);   // scrolled to the top, keep pulling down
    drag.y = t.clientY;
    if (drag.mode === 'sheet') { e.preventDefault(); follow(t.clientY); }
  }, { passive: false });
  panel.addEventListener('touchend', finish);
  panel.addEventListener('touchcancel', () => { if (drag?.mode === 'sheet') { panel.classList.remove('dragging'); panel.style.transform = ''; sheetTo(sheetState); } drag = null; });

  // Mouse (narrow desktop windows): drag by the handle or the place header.
  for (const z of [$('sheet-handle'), $('place')]) {
    z.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || !usable(e.target) || e.target.closest('button:not(#sheet-handle), a')) return;
      begin(e.clientY, true); z.setPointerCapture(e.pointerId);
    });
    z.addEventListener('pointermove', e => {
      if (!drag || e.pointerType !== 'mouse') return;
      if (!drag.mode && Math.abs(e.clientY - drag.y0) > 6) toSheet(e.clientY);
      if (drag.mode === 'sheet') follow(e.clientY);
    });
    z.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') finish(); });
  }
  // taps (and Enter/Space on the handle): peek -> half -> full -> peek; tapping the place header opens it
  $('sheet-handle').addEventListener('click', () => { if (!suppressClick) sheetTo(sheetState === 'peek' ? 'half' : sheetState === 'half' ? 'full' : 'peek'); });
  $('place').addEventListener('click', e => { if (MOBILE.matches && !suppressClick && sheetState === 'peek' && !e.target.closest('button, a')) sheetTo('half'); });
  $('layers-btn').addEventListener('click', () => {
    const open = $('controls').classList.toggle('open');
    $('layers-btn').setAttribute('aria-expanded', String(open));
    if (open) sheetTo('peek');
  });
  for (const q of [MOBILE, LANDSCAPE]) q.addEventListener('change', () => { $('panel').classList.remove('half', 'full'); sheetState = 'peek'; layoutMobile(); setTimeout(() => map.resize(), 50); });
  addEventListener('resize', () => layoutMobile());
  const ro = new ResizeObserver(() => layoutMobile());
  ro.observe($('place')); ro.observe($('controls'));
}

const map = new maplibregl.Map({
  container: 'map',
  style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  center: LINK.lat != null ? [LINK.lon, LINK.lat] : [77.05, 28.35], zoom: LINK.lat != null ? LINK.zoom ?? 13.5 : 7.6,
  pitch: LINK.lat != null ? 60 : 52, bearing: -12, maxPitch: 75, antialias: true,
  attributionControl: { compact: true },
});
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
if (location.hash === '#debug') window.__ncr = { map, S, CATS, sheetTo };   // test hook only
initSheet();
setTimeout(layoutMobile, 0);
const foldCredits = m => m.once('load', () => { if (MOBILE.matches) m.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); });
foldCredits(map);
const pinEl = () => { const d = document.createElement('div'); d.className = 'pin'; return d; };
const selMarker = new maplibregl.Marker({ element: pinEl() });

function arrowImage() {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const x = c.getContext('2d');
  x.strokeStyle = '#cfe3ff'; x.fillStyle = '#cfe3ff'; x.lineWidth = 4; x.lineCap = 'round';
  x.beginPath(); x.moveTo(24, 42); x.lineTo(24, 12); x.stroke();
  x.beginPath(); x.moveTo(24, 4); x.lineTo(14, 18); x.lineTo(34, 18); x.closePath(); x.fill();
  return x.getImageData(0, 0, 48, 48);
}

const mapReady = new Promise(res => map.on('load', res));
mapReady.then(() => {
  map.addImage('arrow', arrowImage());
  const empty = { type: 'FeatureCollection', features: [] };
  for (const id of ['grid', 'stations', 'stations-sm', 'fires', 'wind']) map.addSource(id, { type: 'geojson', data: empty });
  // Satellite basemap: Esri World Imagery under everything, with the dark map's labels kept on top.
  BASE_LAYERS = map.getStyle().layers.filter(l => l.type !== 'background' && l.type !== 'symbol').map(l => l.id);
  map.addSource('sat-main', SAT_STYLE.sources.sat);
  map.addLayer({ id: 'sat-main', type: 'raster', source: 'sat-main', layout: { visibility: 'none' },
    paint: { 'raster-fade-duration': 150 } }, BASE_LAYERS[0]);
  map.addSource('ofm', { type: 'vector', url: 'https://tiles.openfreemap.org/planet' });

  map.addLayer({ id: 'grid-flat', type: 'fill', source: 'grid', paint: {
    'fill-color': aqiColor, 'fill-antialias': false,
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 12.8, 0.3] } });
  map.addLayer(BUILDINGS(['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#262d38', 30, '#3c4757', 90, '#6b7a90'], 12.5));
  map.addLayer({ id: 'grid', type: 'fill-extrusion', source: 'grid', paint: {
    'fill-extrusion-color': aqiColor, 'fill-extrusion-height': gridHeight(), 'fill-extrusion-vertical-gradient': true,
    'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0.82, 12.8, 0] } });
  map.addSource('districts', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'dist-fill', type: 'fill-extrusion', source: 'districts', layout: { visibility: 'none' }, paint: {
    'fill-extrusion-color': catStep('aqi'),
    'fill-extrusion-height': ['*', ['get', 'aqi'], S.scale], 'fill-extrusion-opacity': 0.85 } });
  map.addLayer({ id: 'dist-line', type: 'line', source: 'districts', paint: {
    'line-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#f59b2c', '#ffffff'],
    'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3, 1.1],
    'line-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 1, 0.45] } });
  map.addLayer({ id: 'stations', type: 'fill-extrusion', source: 'stations', maxzoom: ST_ZOOM, paint: {
    'fill-extrusion-color': usColor, 'fill-extrusion-height': stHeight(), 'fill-extrusion-opacity': 0.95 } });
  map.addLayer({ id: 'stations-sm', type: 'fill-extrusion', source: 'stations-sm', minzoom: ST_ZOOM, paint: {
    'fill-extrusion-color': usColor, 'fill-extrusion-height': ['+', 150, ['*', ['get', 'aqi'], 1.2]], 'fill-extrusion-opacity': 0.95 } });
  // Station names and readings, drawn on the map. Worst stations win where labels collide.
  map.addSource('st-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'st-labels', type: 'symbol', source: 'st-labels', minzoom: 8.5, layout: {
    'text-field': ['format', ['get', 'label'], { 'font-scale': 0.95 }, '\n', {}, ['get', 'reading'], { 'font-scale': 0.85, 'text-color': ['get', 'col'] }],
    'text-font': ['Montserrat SemiBold', 'Open Sans Bold', 'Noto Sans Regular'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 8.5, 10, 12, 12, 15, 14],
    'text-anchor': 'bottom', 'text-offset': [0, -0.6], 'text-max-width': 9,
    'symbol-sort-key': ['-', 0, ['get', 'aqi']], 'text-padding': 4 },
    paint: { 'text-color': '#e8edf3', 'text-halo-color': 'rgba(10,13,18,0.92)', 'text-halo-width': 1.6,
      'text-opacity': ['case', ['get', 'stale'], 0.55, 1] } });
  map.addLayer({ id: 'fires', type: 'circle', source: 'fires', paint: {
    'circle-color': '#ff6a00', 'circle-opacity': 0.85, 'circle-stroke-color': '#ffd28a', 'circle-stroke-width': 0.6,
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['interpolate', ['linear'], ['get', 'frp'], 0, 1.5, 50, 4], 10, ['interpolate', ['linear'], ['get', 'frp'], 0, 4, 50, 10]] } });
  map.addLayer({ id: 'wind', type: 'symbol', source: 'wind', layout: {
    visibility: REDUCED ? 'visible' : 'none',
    'icon-image': 'arrow', 'icon-rotate': ['get', 'rot'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true,
    'icon-size': ['interpolate', ['linear'], ['get', 'spd'], 0, 0.3, 25, 0.9] }, paint: { 'icon-opacity': 0.75 } });

  map.on('click', e => {
    const f = map.queryRenderedFeatures(e.point, { layers: ['stations', 'stations-sm', 'fires'] })[0];
    if (f?.layer.id.startsWith('stations')) {
      const st = S.stations[f.id];
      if (st) return select(st.name.split(',')[0] + ' station', st.lat, st.lon, false, { station: st });
    }
    if (f?.layer.id === 'fires') {
      const p = f.properties;
      return popup(e.lngLat, [['Fire hotspot', true], [`Fire radiative power ${p.frp} MW`], [`Seen ${p.when}`]]);
    }
    const { lat, lng } = e.lngLat;
    if (!inBox(NCR_BOX, lat, lng)) {
      return popup(e.lngLat, [['Outside the map area', true], ['This map covers Delhi NCR: 26.6–30.1° N, 75.3–78.6° E.']]);
    }
    select(null, lat, lng);
  });
  for (const l of ['grid', 'grid-flat', 'stations', 'stations-sm', 'fires']) {
    map.on('mouseenter', l, () => map.getCanvas().style.cursor = 'pointer');
    map.on('mouseleave', l, () => map.getCanvas().style.cursor = '');
  }
  selMarker.setLngLat([S.sel.lon, S.sel.lat]).addTo(map);
  if (!REDUCED) startParticles();
});
function popup(at, lines) {
  const d = document.createElement('div');
  for (const [t, b] of lines) { const e = document.createElement(b ? 'b' : 'div'); e.textContent = t; d.appendChild(e); }
  new maplibregl.Popup({ closeButton: true, maxWidth: '260px' }).setLngLat(at).setDOMContent(d).addTo(map);
}

// ---------- animated wind particles ----------
function startParticles() {
  const cv = document.createElement('canvas');
  cv.className = 'wind-cv';
  map.getCanvasContainer().insertAdjacentElement('afterend', cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, P = [], moving = false;
  const B = { s: WIND.lat0, n: WIND.lat0 + (WIND.nlat - 1) * WIND.step, w: WIND.lon0, e: WIND.lon0 + (WIND.nlon - 1) * WIND.step };
  function spawn(p) {
    const b = map.getBounds();
    const s = Math.max(b.getSouth(), B.s), n = Math.min(b.getNorth(), B.n), w = Math.max(b.getWest(), B.w), e = Math.min(b.getEast(), B.e);
    if (s >= n || w >= e) { p.lat = NaN; return p; }
    p.lat = s + Math.random() * (n - s); p.lon = w + Math.random() * (e - w);
    p.age = 0; p.life = 40 + Math.random() * 70;
    return p;
  }
  function resize() {
    dpr = devicePixelRatio || 1;
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    P = Array.from({ length: Math.min(2600, Math.round(W * H / 650)) }, () => spawn({}));
    P.forEach(p => p.age = Math.random() * p.life);
  }
  resize();
  map.on('resize', resize);
  map.on('movestart', () => moving = true);
  map.on('moveend', () => { moving = false; P.forEach(spawn); });
  function frame() {
    requestAnimationFrame(frame);
    if (!S.windOn || S.wti < 0 || !$('cmp').hidden) { ctx.clearRect(0, 0, cv.width, cv.height); return; }
    if (moving) ctx.clearRect(0, 0, cv.width, cv.height);
    else {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = 'rgba(0,0,0,0.9)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    const c = map.getCenter(), cp = map.project(c), q = map.unproject([cp.x + 1, cp.y]);
    const k = 0.11 * Math.abs(q.lng - c.lng);
    ctx.beginPath();
    for (const p of P) {
      if (isNaN(p.lat) || ++p.age > p.life) { spawn(p); continue; }
      const uv = windUV(p.lat, p.lon, S.wti);
      if (!uv) { spawn(p); continue; }
      const a = map.project([p.lon, p.lat]);
      p.lon += uv[0] * k / Math.cos(p.lat * Math.PI / 180);
      p.lat += uv[1] * k;
      const b = map.project([p.lon, p.lat]);
      if (a.x < 0 || a.y < 0 || a.x > W || a.y > H) continue;
      ctx.moveTo(a.x * dpr, a.y * dpr); ctx.lineTo(b.x * dpr, b.y * dpr);
    }
    ctx.strokeStyle = 'rgba(214,232,255,0.85)';
    ctx.lineWidth = 1.2 * dpr;
    ctx.stroke();
  }
  requestAnimationFrame(frame);
}

// ---------- with / without pollution ----------
let BASE_LAYERS = [];
function setBasemap(mode) {
  const sat = mode === 'sat';
  S.base = mode;
  try { localStorage.setItem('basemap', mode); } catch {}
  document.querySelectorAll('#basemap button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === mode)));
  if (!map.getLayer('sat-main')) return;
  vis('sat-main', sat);
  for (const id of BASE_LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', sat ? 'none' : 'visible');
  // let the ground show through the AQI layers on imagery
  map.setPaintProperty('grid', 'fill-extrusion-opacity', ['interpolate', ['linear'], ['zoom'], 11.5, sat ? 0.42 : 0.82, 12.8, 0]);
  map.setPaintProperty('grid-flat', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 11.5, 0, 12.8, sat ? 0.18 : 0.3]);
  // Real rooftops are in the imagery, so grey 3D blocks are hidden on satellite and come back on the map.
  const bld = $('lyr-bld');
  if (sat && bld.checked) { bld.dataset.was = '1'; bld.checked = false; vis('buildings', false); }
  if (!sat && bld.dataset.was) { delete bld.dataset.was; bld.checked = true; vis('buildings', true); }
  map.setPaintProperty('dist-line', 'line-opacity', ['case', ['boolean', ['feature-state', 'sel'], false], 1, sat ? 0.7 : 0.45]);
}
const SAT_STYLE = {
  version: 8,
  sources: {
    sat: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    ofm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
  },
  layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
};
let CMP = null;
function conditions(lat, lon, t) {
  const pm25 = rawAt(lat, lon, t, 'pm2_5'), pm10 = rawAt(lat, lon, t, 'pm10'), rh = rhAt(lat, lon, t);
  return { pm25, pm10, rh, aqi: sample(lat, lon, t, 'aqi'), vis: visibilityKm(pm25, pm10, rh), visClean: visibilityKm(CLEAN.pm2_5, CLEAN.pm10, rh) };
}
function initCompare() {
  const opts = { style: SAT_STYLE, center: [S.sel.lon, S.sel.lat], zoom: 15.3, pitch: 72, bearing: map.getBearing(), maxPitch: 75, antialias: true, attributionControl: { compact: true } };
  const A = new maplibregl.Map({ container: 'cmpA', ...opts });
  const B = new maplibregl.Map({ container: 'cmpB', ...opts });
  foldCredits(A); foldCredits(B);
  const markers = [A, B].map(m => new maplibregl.Marker({ element: pinEl() }).setLngLat([S.sel.lon, S.sel.lat]).addTo(m));
  for (const m of [A, B]) m.on('load', () => m.addLayer(BUILDINGS(['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#cfc7b8', 60, '#e8e2d6'], 13.5)));
  const hz = [A, B].map(m => { const d = document.createElement('div'); d.className = 'haze'; m.getCanvasContainer().insertAdjacentElement('afterend', d); return d; });
  let lock = false;
  const sync = (a, b) => a.on('move', () => {
    if (lock) return;
    lock = true; b.jumpTo({ center: a.getCenter(), zoom: a.getZoom(), bearing: a.getBearing(), pitch: a.getPitch() }); lock = false;
    drawHaze();
  });
  sync(A, B); sync(B, A);
  A.on('resize', drawHaze);
  CMP = { A, B, hz, markers, x: 0.5 };

  const stage = $('cmp-stage'), bar = $('cmp-bar');
  const setX = x => {
    CMP.x = Math.min(0.98, Math.max(0.02, x));
    const px = CMP.x * stage.clientWidth;
    bar.style.left = px + 'px';
    $('cmpB').style.clipPath = `inset(0 0 0 ${px}px)`;
    bar.setAttribute('aria-valuenow', Math.round(CMP.x * 100));
  };
  CMP.setX = setX;
  bar.addEventListener('pointerdown', e => { bar.setPointerCapture(e.pointerId); bar.dataset.drag = '1'; });
  bar.addEventListener('pointermove', e => { if (bar.dataset.drag) setX((e.clientX - stage.getBoundingClientRect().left) / stage.clientWidth); });
  bar.addEventListener('pointerup', () => delete bar.dataset.drag);
  bar.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') setX(CMP.x - 0.05); if (e.key === 'ArrowRight') setX(CMP.x + 0.05); });
  new ResizeObserver(() => setX(CMP.x)).observe(stage);
  setX(0.5);
}
// Haze by distance: each screen row looks at the ground at a known slant distance from the camera;
// transmittance there is exp(-3.912 d / V). Rows above the horizon show sky (or smog).
function hazeGradient(m, V, rgb, sky) {
  const H = m.getContainer().clientHeight || 600, lat = m.getCenter().lat;
  const pitch = m.getPitch() * Math.PI / 180;
  const focal = 1.5 * H;                                                 // MapLibre's default 36.87° field of view
  const mpp = 40075016.686 * Math.cos(lat * Math.PI / 180) / (512 * 2 ** m.getZoom());
  const alt = focal * mpp * Math.cos(pitch) / 1000;                     // camera height, km
  const stops = [];
  const N = 28;
  for (let k = 0; k <= N; k++) {
    const y = (k / N) * H;
    const down = Math.PI / 2 - pitch + Math.atan((y - H / 2) / focal);  // ray angle below horizontal
    let col;
    if (down <= 0.004) col = sky(Math.max(0, Math.min(1, -down / 0.25)));
    else {
      const d = alt / Math.sin(down);
      const a = 1 - Math.exp(-3.912 * d / V);
      col = `rgba(${rgb},${a.toFixed(3)})`;
    }
    stops.push(`${col} ${y.toFixed(0)}px`);
  }
  return `linear-gradient(to bottom, ${stops.join(',')})`;
}
function drawHaze() {
  if (!CMP || $('cmp').hidden) return;
  const c = conditions(S.sel.lat, S.sel.lon, S.t);
  const smog = '189,178,156', clean = '206,225,242';
  CMP.hz[0].style.background = hazeGradient(CMP.A, c.vis, smog, k => `rgb(${Math.round(200 - 30 * k)},${Math.round(190 - 28 * k)},${Math.round(168 - 22 * k)})`);
  CMP.hz[1].style.background = hazeGradient(CMP.B, c.visClean, clean, k => `rgb(${Math.round(214 - 110 * k)},${Math.round(232 - 72 * k)},${Math.round(247 - 20 * k)})`);
  const s = Math.max(0, Math.min(1, 1 - c.vis / 25));
  CMP.A.getCanvas().style.filter = `saturate(${(1 - 0.55 * s).toFixed(2)}) contrast(${(1 - 0.25 * s).toFixed(2)}) sepia(${(0.25 * s).toFixed(2)})`;
  CMP.B.getCanvas().style.filter = 'saturate(1.08)';
}
function updateCompare() {
  if (!CMP || $('cmp').hidden) return;
  const { lat, lon, name } = S.sel, c = conditions(lat, lon, S.t), k = cat(c.aqi ?? 0);
  $('cmp-title').textContent = name;
  $('cmp-sub').textContent = `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E · humidity ${fmt(c.rh)}%`;
  $('cmp-when').textContent = timeLabel(S.times[S.t]) + (S.t === S.nowIdx ? ' · now' : S.t > S.nowIdx ? ' · forecast' : '');
  $('cmp-hour').value = S.t;
  $('cmp-a').textContent = `AQI ${fmt(c.aqi)} (${k[1]}) · PM2.5 ${fmt(c.pm25)} µg/m³\nVisibility about ${fmt(c.vis, c.vis < 10 ? 1 : 0)} km`;
  $('cmp-b').textContent = `WHO guideline air · PM2.5 ${CLEAN.pm2_5} µg/m³\nVisibility about ${fmt(c.visClean)} km`;
  drawHaze();
}
function openCompare() {
  $('cmp').hidden = false;
  if (!CMP) initCompare();
  else {
    for (const m of [CMP.A, CMP.B]) m.resize();
    CMP.A.jumpTo({ center: [S.sel.lon, S.sel.lat], zoom: 15.3, pitch: 72 });
    CMP.markers.forEach(mk => mk.setLngLat([S.sel.lon, S.sel.lat]));
    CMP.setX(CMP.x);
  }
  updateCompare();
  $('cmp-close').focus();
}
function closeCompare() { $('cmp').hidden = true; $('see').focus(); }

// ---------- health advice, GRAP, measured history ----------
const stAqi = s => s.scale === 'in' ? `AQI ${s.aqi} (CPCB)` : `US AQI ${s.aqi}`;
const US_CATS = [[50, 'Good', '#3fb950'], [100, 'Moderate', '#f2d635'], [150, 'Unhealthy for sensitive groups', '#f59b2c'], [200, 'Unhealthy', '#e5413b'], [300, 'Very unhealthy', '#9b4dca'], [Infinity, 'Hazardous', '#7e0023']];
const stCat = s => s.scale === 'in' ? cat(s.aqi) : US_CATS.find(c => s.aqi <= c[0]);
// CPCB's health statement for each AQI category, then general precautions (not medical advice).
const HEALTH = [
  { short: 'Minimal health impact.', say: 'Minimal impact.', do: ['A good time for outdoor exercise and airing out your home.'] },
  { short: 'Sensitive people may feel minor breathing discomfort.', say: 'Minor breathing discomfort to sensitive people.', do: ['People with asthma, heart or lung disease: keep long or hard outdoor exercise short.'] },
  { short: 'Discomfort for people with asthma or heart disease, children and older adults.', say: 'Breathing discomfort to people with lung disease such as asthma, and discomfort to people with heart disease, children and older adults.',
    do: ['Children, older adults and people with heart or lung disease: cut down on long or heavy outdoor activity.', 'Keep reliever medicines handy if you have asthma.'] },
  { short: 'Breathing discomfort for most people on long exposure. Wear an N95 outdoors.', say: 'Breathing discomfort to people on prolonged exposure, and discomfort to people with heart disease.',
    do: ['Everyone: cut down on long or heavy outdoor activity; sensitive groups avoid it.', 'Wear a well-fitted N95 or FFP2 mask outdoors. Cloth and surgical masks do little against PM2.5.', 'Keep windows shut at the worst hours; run an air purifier if you have one.'] },
  { short: 'Risk of respiratory illness on long exposure. Avoid outdoor exercise.', say: 'Respiratory illness to people on prolonged exposure. The effect may be more pronounced in people with lung and heart diseases.',
    do: ['Avoid outdoor exercise. Sensitive groups should stay indoors as far as possible.', 'N95 or FFP2 mask outdoors; keep windows shut and purifiers on.', 'Avoid adding smoke indoors: incense, mosquito coils, frying with the kitchen closed.'] },
  { short: 'Affects healthy people too. Stay indoors where possible.', say: 'Affects healthy people and seriously impacts those with existing diseases. Effects may be felt even during light physical activity.',
    do: ['Stay indoors as much as possible, windows shut, purifiers on.', 'N95 or FFP2 mask for any time outside; postpone outdoor exercise.', 'Seek medical help for chest pain, breathlessness or asthma that is getting worse.'] },
];
const GRAP = [
  { stage: 'I', name: 'Poor', from: 201, to: 300, do: 'Dust control at construction and demolition sites, no open burning of waste, checks on visibly polluting vehicles, mechanised road sweeping and water sprinkling.' },
  { stage: 'II', name: 'Very poor', from: 301, to: 400, do: 'Adds: no coal or firewood in hotels, restaurants and eateries; diesel generators only for emergencies; higher parking fees and more bus and metro services to cut private car use.' },
  { stage: 'III', name: 'Severe', from: 401, to: 450, do: 'Adds: most construction and demolition stopped; BS-III petrol and BS-IV diesel cars restricted in Delhi and nearby NCR districts; primary classes may move to online or hybrid.' },
  { stage: 'IV', name: 'Severe+', from: 451, to: 500, do: 'Adds: non-essential trucks kept out of Delhi; all construction stopped, including public projects; schools may go hybrid; governments may allow 50% work from home.' },
];
const grapFor = aqi => aqi == null ? null : [...GRAP].reverse().find(g => aqi >= g.from) || null;
function delhiAvg(t) {
  const xs = PLACE_SETS.delhi.map(([, la, lo]) => sample(la, lo, t, 'aqi')).filter(v => v != null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
function renderHealth() {
  const { lat, lon } = S.sel, ms = measuredSel(), aqi = ms && ms.scale === 'in' ? ms.aqi : sample(lat, lon, S.t, 'aqi'), i = CATS.indexOf(cat(aqi ?? 0)), h = HEALTH[i];
  // cleanest 3-hour daytime window (06–21 IST) in the next 48 h
  let best = null;
  for (let t = S.nowIdx; t + 2 <= S.end; t++) {
    const hr = +S.times[t].slice(11, 13);
    if (hr < 6 || hr > 18) continue;
    const vs = [t, t + 1, t + 2].map(u => sample(lat, lon, u, 'aqi'));
    if (vs.some(v => v == null)) continue;
    const m = (vs[0] + vs[1] + vs[2]) / 3;
    if (!best || m < best[0]) best = [m, t];
  }
  $('health').innerHTML = `<p class="say" style="border-color:${CATS[i][2]}"><b>${esc(CATS[i][1])}.</b> ${esc(h.say)}</p><ul>${h.do.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
    + (best ? `<p class="note"><b>${best[0] > 200 ? 'Least-bad' : 'Best'} time outdoors in the next 48 h:</b> ${esc(timeLabel(S.times[best[1]]).replace(' IST', ''))}–${esc(S.times[best[1] + 3]?.slice(11) || '')} IST, AQI about ${fmt(best[0])} (${esc(cat(best[0])[1])})${best[0] > 200 ? '. Even then the air is unhealthy, so keep time outside short.' : '.'}</p>` : '')
    + '<p class="note">General guidance, not medical advice.</p>';
}
function renderGrap() {
  let avg, src;
  const dl = S.stSource === 'cpcb' ? S.stations.filter(s => s.fresh && s.state === 'Delhi') : [];
  if (dl.length >= 5) { avg = dl.reduce((a, s) => a + s.aqi, 0) / dl.length; src = `average of ${dl.length} CPCB stations in Delhi now`; }
  else { avg = delhiAvg(S.nowIdx); src = S.stSource === 'cpcb' ? 'map estimate for Delhi now' : 'map estimate for Delhi now; add CPCB_API_KEY for the station average CAQM uses'; }
  const g = grapFor(avg);
  let peak = null;
  for (let t = S.nowIdx; t <= S.end; t++) { const v = delhiAvg(t); if (v != null && (!peak || v > peak[0])) peak = [v, t]; }
  const gp = peak && grapFor(peak[0]);
  const steps = GRAP.map(x => `<span class="${g && x.stage === g.stage ? 'on' : ''}">Stage ${x.stage}<small>${x.from}${x.to < 500 ? '–' + x.to : '+'}</small></span>`).join('');
  $('grap').innerHTML = `<div class="grap-steps">${steps}</div>`
    + `<p><b>Delhi AQI ${fmt(avg)}</b> (${esc(src)}): ${g ? `in the <b>Stage ${g.stage}</b> band.` : 'below the Stage I band (201+).'}</p>`
    + (g ? `<p class="note">${esc(g.do)}</p>` : '')
    + (gp && (!g || gp.stage !== g.stage) ? `<p class="note">Forecast: could reach the Stage ${gp.stage} band around ${esc(timeLabel(S.times[peak[1]]))} (map estimate about ${fmt(peak[0])}).</p>` : '')
    + '<p class="note">Stages build on each other. CAQM declares the official stage from CPCB\'s daily bulletin: <a href="https://caqm.nic.in" target="_blank" rel="noopener">caqm.nic.in</a>.</p>';
}
let histTimer = 0, histId = 0;
function loadHistory() {
  clearTimeout(histTimer);
  if (S.cfg.offline || !S.cfg.stations) { S.hist = null; renderHistory(); return; }
  histTimer = setTimeout(async () => {
    const my = ++histId;
    try {
      const d = await getJSON(`/api/history?lat=${S.sel.lat}&lon=${S.sel.lon}&hours=168`);
      if (my === histId) { S.hist = d; renderHistory(); }
    } catch { /* history is optional */ }
  }, 250);
}
function renderHistory() {
  const svg = $('hist'), note = $('hist-note'), d = S.hist;
  svg.innerHTML = '';
  if (!d) { svg.style.display = 'none'; note.textContent = S.cfg.stations ? 'Loading measured history…' : 'Add a station key (CPCB_API_KEY or WAQI_TOKEN) and the server will start recording hourly readings.'; return; }
  const near = d.near, st = d.stats;
  if (!near || !near.station || !near.series?.length) {
    svg.style.display = 'none';
    note.textContent = st.rows ? `No recorded station within 10 km of this spot yet. The server has ${st.rows} readings from ${st.stations} stations since ${st.first.replace('T', ' ')} IST.`
      : 'The server records station readings every 15 minutes while it runs. A chart appears here after the first readings come in.';
    return;
  }
  svg.style.display = '';
  const W = svg.clientWidth || 340, H = 96, pad = 16, now = Date.now(), span = 168 * 3.6e6;
  const bw = W / 168, max = Math.max(200, ...near.series.map(p => p.aqi || 0));
  const col = v => near.scale === 'in' ? cat(v)[2] : (v <= 50 ? '#3fb950' : v <= 100 ? '#f2d635' : v <= 150 ? '#f59b2c' : v <= 200 ? '#e5413b' : v <= 300 ? '#9b4dca' : '#7e0023');
  let out = near.series.map(p => {
    const x = W - ((now - Date.parse(p.ts + ':00+05:30')) / span) * W, h = (p.aqi / max) * (H - pad - 6);
    return x < 0 ? '' : `<rect x="${(x - bw).toFixed(1)}" y="${(H - pad - h).toFixed(1)}" width="${Math.max(1, bw - 0.5).toFixed(1)}" height="${h.toFixed(1)}" fill="${col(p.aqi)}"/>`;
  }).join('');
  out += `<text x="0" y="${H - 3}" fill="#97a1ae" font-size="11">7 days ago</text><text x="${W}" y="${H - 3}" fill="#97a1ae" font-size="11" text-anchor="end">now</text>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = out;
  const hrs = near.series.length;
  note.textContent = `${near.station}, ${fmt(near.km, 1)} km away · ${hrs} hourly readings recorded (${near.scale === 'in' ? 'CPCB, India AQI' : 'WAQI, US AQI'}). The server keeps adding one per hour while it runs.`;
}

// ---------- districts ----------
// Boundaries: OpenStreetMap (tools/build_districts.py). District AQI = area-weighted mean of the grid
// cells whose centres fall inside; stations inside give a measured average alongside.
const D = { list: [], fc: null, cellOf: null, sel: null, rows: [] };
function ringsOf(g) { return g.type === 'Polygon' ? g.coordinates : g.coordinates.flat(); }
function inPoly(lon, lat, d) {
  if (lon < d.bb[0] || lon > d.bb[2] || lat < d.bb[1] || lat > d.bb[3]) return false;
  let inside = false;
  for (const ring of d.rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const districtAt = (lat, lon) => D.list.find(d => inPoly(lon, lat, d)) || null;
async function loadDistricts() {
  const fc = await getJSON('districts.geojson');
  D.fc = fc;
  D.list = fc.features.map((f, k) => {
    const rings = ringsOf(f.geometry), pts = rings.flat();
    const bb = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
    f.id = k; f.properties.aqi = 0;
    return { k, name: f.properties.name, state: f.properties.state, rings, bb };
  });
  D.cellOf = new Int16Array(CELLS.length).fill(-1);
  CELLS.forEach((c, i) => { const d = districtAt(c.lat, c.lon); if (d) D.cellOf[i] = d.k; });
}
const STATE_SHORT = { Delhi: 'DL', Haryana: 'HR', 'Uttar Pradesh': 'UP', Rajasthan: 'RJ' };
function districtStats(t) {
  const acc = D.list.map(() => ({ s: 0, w: 0, min: Infinity, max: -Infinity, at: null }));
  CELLS.forEach((c, i) => {
    const k = D.cellOf[i]; if (k < 0) return;
    const v = fval(c.core ? S.fc : S.fo, c.i, t, 'aqi'); if (v == null) return;
    const a = acc[k]; a.s += v * c.w; a.w += c.w;
    if (v < a.min) a.min = v;
    if (v > a.max) { a.max = v; a.at = [c.lat, c.lon]; }
  });
  const st = D.list.map(() => []);
  for (const s of S.stations) if (s.fresh) { const d = districtAt(s.lat, s.lon); if (d) st[d.k].push(s); }
  return D.list.map((d, k) => ({ ...d, aqi: acc[k].w ? acc[k].s / acc[k].w : null, min: acc[k].min, max: acc[k].max, worst: acc[k].at,
    st: st[k].length, stAqi: st[k].length ? st[k].reduce((x, s) => x + s.aqi, 0) / st[k].length : null, scale: st[k][0]?.scale }));
}
function renderDistricts() {
  if (!D.list.length || !S.fc) return;
  D.rows = districtStats(S.t);
  D.fc.features.forEach((f, k) => { f.properties.aqi = D.rows[k].aqi == null ? 0 : Math.round(D.rows[k].aqi); });
  if (map.getSource('districts')) map.getSource('districts').setData(D.fc);
  const filt = $('dist-set').value;
  const ranked = [...D.rows].filter(r => r.aqi != null).sort((a, b) => b.aqi - a.aqi);
  const rows = ranked.filter(r => filt === 'all' || r.state === filt);
  $('districts').innerHTML = rows.map(r => `<div class="bar dist${D.sel === r.k ? ' sel' : ''}" data-k="${r.k}" tabindex="0" role="button">`
    + `<span>${esc(r.name)} <small>${STATE_SHORT[r.state] || ''}</small></span>`
    + `<div class="track"><div class="fill" style="width:${Math.min(100, r.aqi / 5)}%;background:${cat(r.aqi)[2]}"></div></div>`
    + `<span class="v">${fmt(r.aqi)}</span>`
    + (r.st ? `<small class="meas">${r.st} station${r.st > 1 ? 's' : ''}: measured ${r.scale === 'in' ? 'AQI' : 'US AQI'} ${fmt(r.stAqi)}</small>` : '') + '</div>').join('')
    + `<p class="note">Map AQI averaged over each district for the selected hour, ranked worst first (${ranked.length} districts). "Measured" is the average of the district's live monitors right now. Click a district to zoom to it.</p>`;
  if (D.sel != null && dcard) dcard.setDOMContent(districtCard(D.sel));
}
let dcard = null;
function districtCard(k) {
  const r = D.rows[k], ranked = [...D.rows].filter(x => x.aqi != null).sort((a, b) => b.aqi - a.aqi);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const root = el('div', 'card'), k2 = cat(r.aqi ?? 0);
  root.append(el('b', 'card-name', `${r.name} district`), el('div', 'card-sub', `${r.state} · ranked ${ranked.indexOf(r) + 1} of ${ranked.length} in NCR (worst first)`));
  const big = el('div', 'card-big'), n = el('span', 'card-aqi', fmt(r.aqi)), b = el('span', 'card-cat', k2[1]);
  n.style.color = k2[2]; b.style.background = k2[2]; big.append(n, b);
  root.append(big, el('div', 'card-sub', `District average, ${timeLabel(S.times[S.t])}`));
  const g = el('div', 'card-grid');
  g.append(el('span', null, 'Range in district'), el('b', null, `${fmt(r.min)}–${fmt(r.max)}`));
  g.append(el('span', null, 'Live monitors'), el('b', null, r.st ? `${r.st}, measured ${r.scale === 'in' ? 'AQI' : 'US AQI'} ${fmt(r.stAqi)}` : 'none reporting'));
  root.append(g, el('div', 'card-health', HEALTH[CATS.indexOf(k2)].short));
  const row = el('div', 'card-btns');
  if (r.worst) {
    const b1 = el('button', 'primary', 'Go to the worst spot'); b1.type = 'button';
    b1.onclick = () => { dcard?.remove(); select(null, r.worst[0], r.worst[1], true); };
    row.append(b1);
  }
  root.append(row);
  return root;
}
function selectDistrict(k) {
  if (D.sel != null) map.setFeatureState({ source: 'districts', id: D.sel }, { sel: false });
  D.sel = k;
  map.setFeatureState({ source: 'districts', id: k }, { sel: true });
  sheetTo('peek');
  const d = D.list[k];
  card?.remove(); dcard?.remove();
  map.fitBounds([[d.bb[0], d.bb[1]], [d.bb[2], d.bb[3]]], { padding: MOBILE.matches ? { top: 260, bottom: 30, left: 20, right: 20 } : { top: 330, bottom: 250, left: 40, right: 40 }, pitch: 0, bearing: 0, duration: 1600 });
  map.once('moveend', () => {
    const r = D.rows[k], at = r.worst && inPoly((d.bb[0] + d.bb[2]) / 2, (d.bb[1] + d.bb[3]) / 2, d) ? [(d.bb[1] + d.bb[3]) / 2, (d.bb[0] + d.bb[2]) / 2] : r.worst;
    if (!at) return;
    const y = map.project([at[1], at[0]]).y, free = $('controls').offsetTop - y;
    dcard = new maplibregl.Popup({ maxWidth: '320px', offset: 10, className: 'aqi-card', focusAfterOpen: false, anchor: y > free ? 'bottom' : 'top' })
      .setLngLat([at[1], at[0]]).setDOMContent(districtCard(k)).addTo(map);
    dcard.on('close', () => { dcard = null; });
  });
  renderDistricts();
}

// ---------- rendering ----------
function renderMap() {
  if (!S.fc || !map.getSource('grid')) return;
  map.getSource('grid').setData(gridGeoJSON());
  map.getSource('wind').setData(windGeoJSON());
}
function renderStatic() {
  if (!map.getSource('stations')) return;
  map.getSource('stations').setData(stationsGeoJSON(0.45));
  map.getSource('stations-sm').setData(stationsGeoJSON(0.05));
  map.getSource('st-labels').setData({ type: 'FeatureCollection', features: S.stations.filter(s => s.aqi != null).map(s => ({ type: 'Feature',
    properties: { label: s.name.split(',')[0].replace(/\s*-\s*(DPCC|CPCB|IMD|HSPCB|UPPCB|RSPCB|IITM)$/i, ''),
      reading: `${s.scale === 'in' ? 'AQI' : 'US AQI'} ${s.aqi}${s.fresh ? '' : ' · old'}`, col: stCat(s)[2], aqi: s.aqi, stale: !s.fresh },
    geometry: { type: 'Point', coordinates: [s.lon, s.lat] } })) });
  map.getSource('fires').setData(firesGeoJSON());
}
function renderLegend() {
  const n = S.resid.pm2_5.length;
  const grid = !S.fuse ? 'Raw model' : (n ? `Corrected with ${n} live ${S.stSource === 'cpcb' ? 'CPCB' : ''} stations` : 'Model (no fresh stations)')
    + (S.fuse && S.biasInfo ? `, forecast corrected from ${S.biasInfo.hours} hours of history` : '');
  $('legend').innerHTML = CATS.map((c, i) => `<span><i style="background:${c[2]}"></i>${c[1]} ${i ? CATS[i - 1][0] + 1 : 0}${c[0] < 999 ? '–' + c[0] : '+'}</span>`).join('')
    + `<span>${esc(grid)} · Delhi 2 km, rest of NCR 5 km · height = ${S.metric === 'aqi' ? 'AQI' : esc(LABEL[S.metric]) + ' sub-index'} · zoom in for buildings</span>`;
}
function nearestStation(lat, lon) {
  let best = null, bd = Infinity;
  for (const s of S.stations) { const d = km(lat, lon, s.lat, s.lon); if (d < bd) { bd = d; best = s; } }
  return best ? { s: best, d: bd } : null;
}
// A selected monitor leads with what it measured, but only for "now": its reading is the latest 24 h
// average, so past and forecast hours fall back to the map for that hour.
const measuredSel = () => S.sel.station && S.t === S.nowIdx && S.sel.station.aqi != null ? S.sel.station : null;
// ---------- weather at the selected spot ----------
const WX_VARS = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m', 'precipitation',
  'precipitation_probability', 'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m',
  'wind_gusts_10m', 'boundary_layer_height', 'uv_index', 'is_day'];
const WMO = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle',
  53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Violent showers',
  85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' };
const WX = { cache: new Map(), pending: new Set() };
const wxKey = (lat, lon) => `${(Math.round(lat * 50) / 50).toFixed(2)},${(Math.round(lon * 50) / 50).toFixed(2)}`;   // ~2 km
function wxFor(lat, lon) {
  const key = wxKey(lat, lon);
  if (WX.cache.has(key)) return WX.cache.get(key);
  if (!WX.pending.has(key)) {
    WX.pending.add(key);
    const [la, lo] = key.split(',');
    const q = new URLSearchParams({ latitude: la, longitude: lo, hourly: WX_VARS.join(','), daily: 'sunrise,sunset',
      past_days: 2, forecast_days: 3, timezone: 'Asia/Kolkata' });
    omGet('wx', q).then(d => {
      const h = d.hourly, idx = new Map(h.time.map((t, i) => [t, i]));
      WX.cache.set(key, { h, idx, daily: d.daily, elev: d.elevation });
      const { lat: sl, lon: so } = S.sel;
      if (wxKey(sl, so) === key) { renderWeather(); updateCard(); }
    }).catch(e => { WX.cache.set(key, { error: e.message }); renderWeather(); })
      .finally(() => WX.pending.delete(key));
  }
  return null;
}
// One hour of weather at a spot, or null while it loads.
function wxAt(lat, lon, t) {
  const w = wxFor(lat, lon);
  if (!w || w.error) return w;
  const i = w.idx.get(S.times[t]);
  if (i == null) return null;
  const o = {}; for (const v of WX_VARS) o[v] = w.h[v]?.[i];
  o.vent = o.boundary_layer_height != null && o.wind_speed_10m != null ? o.boundary_layer_height * o.wind_speed_10m / 3.6 : null;
  return o;
}
const dispersion = v => v == null ? null : v < 2000 ? ['Very poor', '#e5413b', 'pollution is trapped near the ground'] : v < 6000 ? ['Poor', '#f59b2c', 'pollution clears slowly']
  : v < 12000 ? ['Moderate', '#f2d635', 'some clearing'] : ['Good', '#3fb950', 'pollution disperses well'];
function renderWeather() {
  const { lat, lon } = S.sel, el = $('weather'), w = wxAt(lat, lon, S.t);
  if (!w) { el.innerHTML = '<p class="note">Loading weather…</p>'; $('wx-trend').innerHTML = ''; $('wx-note').textContent = ''; return; }
  if (w.error) { el.innerHTML = `<p class="note">Weather unavailable (${esc(w.error)}).</p>`; return; }
  const d = dispersion(w.vent), spread = w.temperature_2m - w.dew_point_2m;
  const tiles = [
    ['Conditions', WMO[w.weather_code] || '—', `Cloud ${fmt(w.cloud_cover)}%${w.uv_index != null && w.is_day ? ' · UV ' + fmt(w.uv_index, 1) : ''}`],
    ['Temperature', `${fmt(w.temperature_2m, 1)} °C`, `Feels like ${fmt(w.apparent_temperature, 1)} °C`],
    ['Humidity', `${fmt(w.relative_humidity_2m)}%`, `Dew point ${fmt(w.dew_point_2m, 1)} °C`],
    ['Wind', `${fmt(w.wind_speed_10m)} km/h ${w.wind_speed_10m >= 1 ? 'from ' + compass(w.wind_direction_10m) : ''}`, `Gusts ${fmt(w.wind_gusts_10m)} km/h`],
    ['Rain', `${fmt(w.precipitation, 1)} mm`, w.precipitation_probability != null ? `${fmt(w.precipitation_probability)}% chance this hour` : 'this hour'],
    ['Pressure', `${fmt(w.pressure_msl)} hPa`, 'At sea level'],
    ['Mixing height', `${fmt(w.boundary_layer_height)} m`, 'Depth pollution mixes into'],
    ['Ventilation', d ? `<span style="color:${d[1]}">${d[0]}</span>` : '—', w.vent != null ? `${fmt(w.vent)} m²/s: ${d[2]}` : ''],
  ];
  el.innerHTML = '<div class="wx-grid">' + tiles.map(([k, v, sub]) => `<div class="wx"><span>${esc(k)}</span><b>${v}</b><small>${esc(sub)}</small></div>`).join('') + '</div>';
  const notes = [];
  if (w.weather_code === 45 || w.weather_code === 48 || (spread < 2 && w.relative_humidity_2m > 90)) notes.push('Fog or mist likely: moist air swells PM2.5 particles into thick smog.');
  else if (w.relative_humidity_2m > 75) notes.push('Humid air makes the haze thicker than PM2.5 alone suggests.');
  if (w.precipitation >= 1) notes.push('Rain washes particles out of the air, so expect AQI to drop.');
  const day = (S.times[S.t] || '').slice(0, 10), di = WX.cache.get(wxKey(lat, lon))?.daily?.time?.indexOf(day);
  const dl = WX.cache.get(wxKey(lat, lon)).daily;
  if (di >= 0 && dl.sunrise) notes.push(`Sunrise ${dl.sunrise[di].slice(11)}, sunset ${dl.sunset[di].slice(11)} IST.`);
  $('wx-note').textContent = notes.join(' ');
  renderWxTrend();
}
function renderWxTrend() {
  const svg = $('wx-trend'), W = svg.clientWidth || 340, H = 96, pad = 16;
  const w = WX.cache.get(wxKey(S.sel.lat, S.sel.lon));
  if (!w || w.error) { svg.innerHTML = ''; return; }
  const xs = []; for (let t = S.start; t <= S.end; t++) { const i = w.idx.get(S.times[t]); xs.push(i == null ? null : [w.h.temperature_2m[i], w.h.precipitation[i] || 0, w.h.boundary_layer_height[i]]); }
  const temps = xs.filter(Boolean).map(x => x[0]); if (!temps.length) return;
  const lo = Math.floor(Math.min(...temps) - 1), hi = Math.ceil(Math.max(...temps) + 1), bw = W / xs.length;
  const y = v => 8 + (hi - v) / (hi - lo) * (H - pad - 8), xm = k => (k + 0.5) * bw;
  const rain = xs.map((x, k) => x && x[1] > 0 ? `<rect x="${(k * bw).toFixed(1)}" y="${(H - pad - Math.min(30, x[1] * 6)).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${Math.min(30, x[1] * 6).toFixed(1)}" fill="#4aa3ff" opacity="0.7"/>` : '').join('');
  const blMax = Math.max(500, ...xs.filter(Boolean).map(x => x[2] || 0));
  const bl = xs.map((x, k) => x && x[2] != null ? `${xm(k).toFixed(1)},${(H - pad - (x[2] / blMax) * (H - pad - 8)).toFixed(1)}` : null).filter(Boolean).join(' ');
  const line = xs.map((x, k) => x ? `${xm(k).toFixed(1)},${y(x[0]).toFixed(1)}` : null).filter(Boolean).join(' ');
  const nx = xm(S.nowIdx - S.start), sx = xm(S.t - S.start);
  svg.innerHTML = rain + `<polyline points="${bl}" fill="none" stroke="#8b95a3" stroke-width="1" stroke-dasharray="3 3"/>`
    + `<polyline points="${line}" fill="none" stroke="#f59b2c" stroke-width="2"/>`
    + `<line x1="${nx}" x2="${nx}" y1="4" y2="${H - pad}" stroke="#fff" stroke-width="1" opacity="0.6"/>`
    + `<circle cx="${sx}" cy="${y(xs[S.t - S.start]?.[0] ?? lo)}" r="3.5" fill="#f59b2c" stroke="#fff"/>`
    + `<text x="2" y="12" fill="#8b95a3" font-size="10">${hi} °C</text><text x="2" y="${H - pad - 2}" fill="#8b95a3" font-size="10">${lo} °C</text>`
    + `<text x="${W - 2}" y="${H - 3}" fill="#8b95a3" font-size="10" text-anchor="end">orange: temperature · dashed: mixing height · blue: rain</text>`;
}

function renderPlace() {
  const { lat, lon, name } = S.sel, t = S.t;
  const aqi = sample(lat, lon, t, 'aqi');
  const c = cat(aqi ?? 0);
  $('p-name').textContent = name;
  $('p-area').textContent = areaLine(S.sel);
  $('p-when').textContent = timeLabel(S.times[t]) + (t === S.nowIdx ? ' · now' : t > S.nowIdx ? ' · forecast' : ' · past');
  const ms = measuredSel(), mc = ms ? stCat(ms) : c;
  $('p-aqi').textContent = ms ? String(ms.aqi) : fmt(aqi);
  $('p-aqi').style.color = mc[2];
  $('p-cat').textContent = mc[1];
  $('p-cat').style.background = mc[2];
  const dom = domAt(lat, lon, t), ns = nearestStation(lat, lon), cond = conditions(lat, lon, t);
  let line = dom ? `Main pollutant: ${LABEL[dom]}. AQI on India's CPCB scale, ${S.fuse && S.resid.pm2_5.length ? 'model corrected with live stations' : 'model only'}. Visibility about ${fmt(cond.vis, cond.vis < 10 ? 1 : 0)} km.` : '';
  if (ms) line = `Measured by this station, ${ms.scale === 'in' ? "India CPCB scale, 24 h average" : 'US EPA AQI'}, ${ago(ms.time)}. The map's estimate for this spot is ${fmt(aqi)} (${c[1]}): the map averages each 2 km cell with nearby monitors, so it is smoother than any single station. ` + line;
  else if (S.sel.station) line += ` This station's latest measured reading is ${stAqi(S.sel.station)} (${ago(S.sel.station.time)}); the figure above is the map for the selected hour.`;
  if (!S.sel.station && ns && ns.d < 15) line += ` Nearest station: ${ns.s.name.split(',')[0]}, ${fmt(ns.d, 1)} km away, ${stAqi(ns.s)}, PM2.5 ${fmt(ns.s.pm25)} µg/m³ (${ago(ns.s.time)}).`;
  $('p-dom').textContent = line;

  $('pollutants').innerHTML = POLL.map(v => {
    const s = sample(lat, lon, t, v), r = rawAt(lat, lon, t, v), raw = r == null ? null : r * (BP[v].k || 1);
    return `<div class="bar"><span>${LABEL[v]}</span><div class="track"><div class="fill" style="width:${Math.min(100, (s ?? 0) / 5)}%;background:${cat(s ?? 0)[2]}"></div></div><span class="v">${fmt(raw, v === 'carbon_monoxide' ? 2 : 0)} ${BP[v].unit}</span></div>`;
  }).join('') + '<p class="note">Bars show each pollutant\'s AQI sub-index (full bar = 500). Values are this hour; the index uses 24 h or 8 h means.</p>';

  const w = windAt(DELHI[0], DELHI[1], t), sig = [];
  if (S.cfg.firms) {
    const up = w ? S.fires.filter(f => Math.abs(((bearing(DELHI[0], DELHI[1], f.lat, f.lon) - w.dir + 540) % 360) - 180) <= 35) : [];
    sig.push(['Crop and stubble fires', `${S.fires.length} hotspots across Punjab, Haryana and west UP in the last 48 h (${S.fires.filter(f => f.lat > 29.4).length} north of 29.4° N). ${up.length} lie upwind of Delhi on the current wind.`]);
  } else sig.push(['Crop and stubble fires', 'Off. Add FIRMS_MAP_KEY to .env to plot NASA fire hotspots and count those upwind of Delhi.']);
  if (w) sig.push(['Wind and dispersion', `From the ${compass(w.dir)} at ${fmt(w.spd)} km/h at Delhi. ${w.spd < 5 ? 'Very weak, so pollution builds up near the ground' : w.spd < 10 ? 'Weak, so pollution clears slowly' : 'Moderate, which helps disperse pollution'}.`]);
  sig.push(['Dust', `${fmt(rawModel(lat, lon, t, 'dust'))} µg/m³ of mineral dust in the model. PM2.5 is ${cond.pm10 ? fmt(Math.min(100, 100 * cond.pm25 / cond.pm10)) : '—'}% of PM10: a high share means combustion smoke, a low one means coarse dust.`]);
  sig.push(['Traffic and combustion', `NO₂ ${fmt(rawModel(lat, lon, t, 'nitrogen_dioxide'))} µg/m³ and CO ${fmt(rawModel(lat, lon, t, 'carbon_monoxide') / 1000, 2)} mg/m³ here. Both come mainly from vehicles and burning fuel.`]);
  sig.push(['Industry and power plants', `SO₂ ${fmt(rawModel(lat, lon, t, 'sulphur_dioxide'))} µg/m³, mostly from coal and heavy-oil burning. Aerosol optical depth ${fmt(rawModel(lat, lon, t, 'aerosol_optical_depth'), 2)}.`]);
  $('signals').innerHTML = sig.map(([h, b]) => `<div class="sig"><b>${esc(h)}</b><span>${esc(b)}</span></div>`).join('');
  renderTrend(); renderHealth(); renderWeather();
}
function renderTrend() {
  const svg = $('trend'), W = svg.clientWidth || 340, H = 110, pad = 18;
  const { lat, lon } = S.sel;
  const xs = []; for (let t = S.start; t <= S.end; t++) xs.push([t, sample(lat, lon, t, 'aqi')]);
  const max = Math.max(200, ...xs.map(x => x[1] ?? 0));
  const bw = W / xs.length;
  const y = v => H - pad - (v / max) * (H - pad - 8);
  let out = xs.map(([t, v], k) => v == null ? '' : `<rect x="${(k * bw).toFixed(1)}" y="${y(v).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${(H - pad - y(v)).toFixed(1)}" fill="${cat(v)[2]}" opacity="${t > S.nowIdx ? 0.55 : 1}"/>`).join('');
  const nx = (S.nowIdx - S.start + 0.5) * bw, sx = (S.t - S.start + 0.5) * bw;
  out += `<line x1="${nx}" x2="${nx}" y1="4" y2="${H - pad}" stroke="#97a1ae" stroke-dasharray="3 3"/>`;
  out += `<line x1="${sx}" x2="${sx}" y1="0" y2="${H - pad}" stroke="#fff" stroke-width="2"/>`;
  out += `<text x="${Math.min(nx + 4, W - 30)}" y="${H - 3}" fill="#97a1ae" font-size="11">now</text><text x="0" y="${H - 3}" fill="#97a1ae" font-size="11">−24 h</text><text x="${W}" y="${H - 3}" fill="#97a1ae" font-size="11" text-anchor="end">+48 h</text>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = out;
}
function renderPlaces() {
  const rows = PLACE_SETS[S.placeSet].map(([n, la, lo]) => [n, sample(la, lo, S.t, 'aqi')]).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  $('places').innerHTML = rows.map(([n, v]) => `<div class="bar${n === S.sel.name ? ' sel' : ''}" data-n="${esc(n)}" tabindex="0" role="button"><span>${esc(n)}</span><div class="track"><div class="fill" style="width:${Math.min(100, (v ?? 0) / 5)}%;background:${cat(v ?? 0)[2]}"></div></div><span class="v">${fmt(v)}</span></div>`).join('')
    + '<p class="note">AQI at each place for the selected hour. Click one to fly down to street level.</p>';
}
function renderStations() {
  const el = $('stations');
  if (S.cfg.offline) { el.innerHTML = '<p class="note">Open the map through <code>python3 server.py</code> to turn on stations and fires.</p>'; return; }
  if (!S.cfg.stations) { el.innerHTML = '<p class="note">Off. Add a free data.gov.in key as <code>CPCB_API_KEY</code> (official CPCB stations) or a WAQI token as <code>WAQI_TOKEN</code> to <code>.env</code>, then restart the server.</p>'; return; }
  if (!S.stations.length) { el.innerHTML = '<p class="note">No station readings returned yet.</p>'; return; }
  const fresh = S.stations.filter(s => s.fresh);
  let html = '';
  if (S.check) {
    const k = S.check;
    html += `<div class="check"><div><b>${fmt(100 * k.raw)}%</b><span>raw model error</span></div><div><b class="acc">${fmt(100 * k.fused)}%</b><span>after station correction</span></div></div>`
      + `<p class="note">Median PM2.5 error at ${k.n} stations, each predicted from the others (leave-one-out). Right now the raw model reads about ${fmt(Math.abs(100 * k.bias))}% ${k.bias < 0 ? 'low' : 'high'} compared with ground monitors.</p>`;
  }
  const q = (S.stFilter || '').trim().toLowerCase();
  const list = [...S.stations].filter(s => s.aqi != null && (!q || (s.name + ' ' + (s.city || '') + ' ' + (s.state || '')).toLowerCase().includes(q)))
    .sort((a, b) => (b.fresh - a.fresh) || b.aqi - a.aqi);
  html += `<input id="st-q" class="st-q" type="search" placeholder="Find a station (${S.stations.length} in NCR)" value="${esc(S.stFilter || '')}" aria-label="Find a station">`
    + `<div class="st-list">` + (list.length ? list.map(s => { const c = stCat(s);
      return `<div class="bar st${s.fresh ? '' : ' old'}" data-i="${S.stations.indexOf(s)}" tabindex="0" role="button" title="${esc(s.name)}">`
        + `<span class="st-name">${esc(s.name.split(',')[0])}<small>${esc(s.city || s.state || '')}${s.fresh ? '' : ' · ' + esc(ago(s.time))}</small></span>`
        + `<div class="track"><div class="fill" style="width:${Math.min(100, s.aqi / 5)}%;background:${s.fresh ? c[2] : '#5b6470'}"></div></div>`
        + `<span class="v">${s.aqi}</span></div>`; }).join('') : '<p class="note">No station matches.</p>') + '</div>'
    + `<p class="note">${fresh.length} of ${S.stations.length} NCR monitors reported in the last ${FRESH_H} h (grey ones are older), worst first. Click one to go to it. ${S.stSource === 'cpcb' ? 'Official CPCB feed, India AQI scale, 24 h averages.' : 'WAQI feed, US EPA AQI scale.'} Latest reading whatever hour is selected.</p>`;
  el.innerHTML = html;
}
function renderAll() {
  if (!S.fc) return;
  S.wti = S.windTimes.indexOf(S.times[S.t]);
  $('when').textContent = timeLabel(S.times[S.t]);
  $('hour').value = S.t;
  renderMap(); renderPlace(); renderPlaces(); renderGrap(); renderDistricts(); updateCompare(); updateCard();
}
// Select a point: name it (given, or looked up), update the panel, and open the AQI card on the map.
let lookupId = 0, card = null;
function select(name, lat, lon, fly, opts = {}) {
  lat = +lat; lon = +lon;
  const near = ALL_PLACES.map(([n, la, lo]) => [n, km(lat, lon, la, lo)]).sort((a, b) => a[1] - b[1])[0];
  S.sel = { name: name || (near[1] < 1 ? near[0] : `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E`), lat, lon, info: null, looking: !name && !S.cfg.offline, station: opts.station || null };
  selMarker.setLngLat([lon, lat]);
  if (map.getSource('grid')) selMarker.addTo(map);
  renderPlace(); renderPlaces(); updateCompare(); loadHistory(); writeLink();
  if (fly) {
    card?.remove();
    map.flyTo({ center: [lon, lat], offset: [0, MOBILE.matches ? 0 : 170], zoom: Math.max(map.getZoom(), 13.5), pitch: 60, bearing: map.getBearing(), duration: 2000 });
    if (opts.card !== false) map.once('moveend', () => showCard());
  } else if (opts.card !== false) showCard();
  if (S.cfg.offline) return;
  const my = ++lookupId;
  getJSON(`/api/reverse?lat=${lat}&lon=${lon}`).then(info => {
    if (my !== lookupId) return;
    S.sel.info = info; S.sel.looking = false;
    if (!name && (info.area || info.city)) { S.sel.name = info.area || info.city; writeLink(); }
    renderPlace(); renderPlaces(); updateCard(); updateCompare();
  }).catch(() => { if (my === lookupId) { S.sel.looking = false; updateCard(); } });
}
function areaLine(sel) {
  const i = sel.info;
  if (!i) return sel.looking ? 'Finding area name…' : `${sel.lat.toFixed(4)}° N, ${sel.lon.toFixed(4)}° E`;
  return [i.city !== sel.name ? i.city : null, i.district !== i.city ? i.district : null, i.state, i.postcode].filter(Boolean).join(', ');
}
function cardDOM() {
  const { lat, lon, name } = S.sel, t = S.t;
  const c = conditions(lat, lon, t), k = cat(c.aqi ?? 0), dom = domAt(lat, lon, t), ns = nearestStation(lat, lon);
  let peak = null;
  for (let u = t; u <= Math.min(S.end, t + 24); u++) { const v = sample(lat, lon, u, 'aqi'); if (v != null && (!peak || v > peak[0])) peak = [v, u]; }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const root = el('div', 'card');
  root.append(el('b', 'card-name', name), el('div', 'card-sub', areaLine(S.sel)));
  const big = el('div', 'card-big');
  const st = measuredSel();
  if (st) {
    // A clicked monitor: lead with what it measured, on its own scale.
    const sc = stCat(st), n = el('span', 'card-aqi', String(st.aqi)), badge = el('span', 'card-cat', sc[1]);
    n.style.color = sc[2]; badge.style.background = sc[2];
    big.append(n, badge);
    root.append(big, el('div', 'card-sub', `Measured ${st.scale === 'in' ? 'AQI, India CPCB scale, 24 h average' : 'US EPA AQI (WAQI)'} · ${ago(st.time)}${st.dom ? ' · mainly ' + (LABEL[{ pm25: 'pm2_5', pm10: 'pm10', no2: 'nitrogen_dioxide', so2: 'sulphur_dioxide', co: 'carbon_monoxide', o3: 'ozone' }[st.dom]] || st.dom.toUpperCase()) : ''}${st.fresh ? '' : ' · older than 3 h'}`));
    root.append(el('div', 'card-sub', `Map estimate for this spot at ${timeLabel(S.times[t])}: AQI ${fmt(c.aqi)} (${k[1]})`));
  } else {
    const n = el('span', 'card-aqi', fmt(c.aqi)); n.style.color = k[2];
    const badge = el('span', 'card-cat', k[1]); badge.style.background = k[2];
    big.append(n, badge);
    root.append(big, el('div', 'card-sub', `${timeLabel(S.times[t])}${t === S.nowIdx ? ' · now' : t > S.nowIdx ? ' · forecast' : ''}${dom ? ' · mainly ' + LABEL[dom] : ''}`));
  }
  const grid = el('div', 'card-grid');
  const wx = wxAt(lat, lon, t), wxRows = wx && !wx.error ? [
    ['Weather', `${WMO[wx.weather_code] || '—'}, ${fmt(wx.temperature_2m, 1)} °C`],
    ['Humidity · wind', `${fmt(wx.relative_humidity_2m)}% · ${fmt(wx.wind_speed_10m)} km/h ${wx.wind_speed_10m >= 1 ? compass(wx.wind_direction_10m) : ''}`],
    ['Dispersion', dispersion(wx.vent)?.[0] || '—']] : [['Weather', 'loading…']];
  for (const [lbl, val] of [['PM2.5', `${fmt(c.pm25)} µg/m³`], ['PM10', `${fmt(c.pm10)} µg/m³`], ['NO₂', `${fmt(rawModel(lat, lon, t, 'nitrogen_dioxide'))} µg/m³`], ['Visibility', `about ${fmt(c.vis, c.vis < 10 ? 1 : 0)} km`], ...wxRows])
    grid.append(el('span', null, lbl), el('b', null, val));
  root.append(grid);
  const hk = st && st.scale === 'in' ? cat(st.aqi) : k;   // a clicked CPCB monitor sets the advice level
  root.append(el('div', 'card-health', HEALTH[CATS.indexOf(hk)].short));
  if (peak) root.append(el('div', 'card-sub', `Next 24 h: worst about ${fmt(peak[0])} (${cat(peak[0])[1]}), ${timeLabel(S.times[peak[1]])}`));
  if (ns && ns.d < 15) {
    const st = ns.s, where = ns.d < 0.3 ? 'Station here' : `Nearest station: ${st.name.split(',')[0]}, ${fmt(ns.d, 1)} km`;
    root.append(el('div', 'card-sub', `${where} · measured ${stAqi(st)}${st.pm25 != null ? `, PM2.5 about ${fmt(st.pm25)} µg/m³` : ''} (${ago(st.time)}${st.fresh ? '' : ', too old for correction'})`));
  }
  const row = el('div', 'card-btns');
  const b1 = el('button', 'primary', 'With and without pollution'); b1.type = 'button'; b1.onclick = openCompare;
  const b2 = el('button', null, 'All details'); b2.type = 'button';
  b2.onclick = () => { $('place').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' }); $('see').focus({ preventScroll: true }); };
  const b3 = el('button', null, 'Share'); b3.type = 'button'; b3.onclick = () => share(b3);
  row.append(b1, b2, b3);
  root.append(row);
  return root;
}
function showCard() {
  if (!S.fc || !$('cmp').hidden) return;
  card?.remove();
  if (MOBILE.matches) { card = null; sheetTo('peek'); return; }   // on phones the bottom sheet is the card
  // The controls panel covers the bottom of the map, so open the card above the pin when space below is short.
  const y = map.project([S.sel.lon, S.sel.lat]).y, free = $('controls').offsetTop - y;
  card = new maplibregl.Popup({ maxWidth: '320px', offset: 16, className: 'aqi-card', focusAfterOpen: false, anchor: free < 360 && y > free ? 'bottom' : 'top' })
    .setLngLat([S.sel.lon, S.sel.lat]).setDOMContent(cardDOM()).addTo(map);
  card.on('close', () => { card = null; });
}
function updateCard() { if (card) card.setDOMContent(cardDOM()); }

// ---------- search ----------
const shortName = s => s.split(',').slice(0, 2).join(',').trim();
const COORD = /^\s*(\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(\d{1,3}(?:\.\d+)?)\s*$/;
let found = [], suggestTimer = 0, suggestId = 0;
// Place suggestions: through the server (cached), or straight from Photon in the browser when the
// server can't reach it (Photon limits some shared cloud addresses, such as Render's).
async function suggestions(q) {
  try { return await getJSON('/api/suggest?q=' + encodeURIComponent(q)); } catch {}
  const d = await getJSON('https://photon.komoot.io/api/?' + new URLSearchParams({ q, bbox: '75.3,26.6,78.6,30.1', limit: 8, lang: 'en' }));
  const seen = new Set(), out = [];
  for (const f of d.features || []) {
    const p = f.properties || {};
    const name = [...new Set([p.name, p.district || p.locality, p.city || p.county, p.state].filter(Boolean))].join(', ');
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] });
  }
  return out.slice(0, 6);
}
function showResults(list, msg) {
  const box = $('results');
  found = list;
  box.hidden = false;
  box.innerHTML = msg ? `<p>${esc(msg)}</p>` : list.map((r, i) => `<button type="button" data-i="${i}">${esc(r.name)}</button>`).join('');
}
function pick(r) {
  $('results').hidden = true;
  $('q').blur();   // close the phone keyboard so the map and reading are visible
  $('q').value = shortName(r.name);
  select(shortName(r.name), r.lat, r.lon, true);
}
$('results').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pick(found[+b.dataset.i]); });
$('results').addEventListener('keydown', e => {
  const bs = [...$('results').querySelectorAll('button')], i = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); bs[Math.min(i + 1, bs.length - 1)]?.focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); i <= 0 ? $('q').focus() : bs[i - 1].focus(); }
  if (e.key === 'Escape') { $('results').hidden = true; $('q').focus(); }
});
$('q').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' && !$('results').hidden) { e.preventDefault(); $('results').querySelector('button')?.focus(); }
  if (e.key === 'Escape') $('results').hidden = true;
});
$('q').addEventListener('input', () => {
  clearTimeout(suggestTimer);
  const q = $('q').value.trim();
  if (q.length < 3 || COORD.test(q) || S.cfg.offline) { if (!q) $('results').hidden = true; return; }
  suggestTimer = setTimeout(async () => {
    const my = ++suggestId;
    try {
      const res = await suggestions(q);
      if (my !== suggestId || $('q').value.trim() !== q) return;
      res.length ? showResults(res) : showResults([], 'No suggestions yet. Press Enter for a full search.');
    } catch { /* suggestions are optional; Enter still runs a full search */ }
  }, 300);
});
$('search').addEventListener('submit', async e => {
  e.preventDefault();
  clearTimeout(suggestTimer); suggestId++;
  const q = $('q').value.trim();
  const m = q.match(COORD);
  if (m) {
    const lat = +m[1], lon = +m[2];
    if (!inBox(NCR_BOX, lat, lon)) return showResults([], 'Those coordinates are outside NCR (26.6–30.1° N, 75.3–78.6° E).');
    $('results').hidden = true;
    $('q').blur();
    return select(null, lat, lon, true);
  }
  if (!q) { $('q').focus(); return showResults([], 'Type a place first: a locality, sector, landmark or "lat, lon".'); }
  if (q.length < 2) return showResults([], 'Type at least 2 letters.');
  if (S.cfg.offline) return showResults([], 'Search needs python3 server.py.');
  showResults([], 'Searching…');
  try {
    let res = await getJSON('/api/geocode?q=' + encodeURIComponent(q));
    // Nominatim is strict about spelling and word order; fall back to the type-ahead index
    if (!res.length && q.length >= 3) res = await suggestions(q).catch(() => []);
    if (!res.length) return showResults([], 'No match inside NCR. Check the spelling, or try a nearby locality, sector, landmark or "lat, lon".');
    if (res.length === 1) return pick(res[0]);
    showResults(res);
  } catch (err) { showResults([], 'Search failed: ' + err.message); }
});
document.addEventListener('click', e => { if (!e.target.closest('#search')) $('results').hidden = true; });


// ---------- hover readout ----------
const hover = $('hover');
if (matchMedia('(pointer: fine)').matches) {
  let pending = null;
  map.on('mousemove', e => {
    pending = e;
    requestAnimationFrame(() => {
      if (!pending || !S.fc) return;
      const { lat, lng } = pending.lngLat, p = pending.point; pending = null;
      if (!inBox(NCR_BOX, lat, lng)) { hover.hidden = true; return; }
      const v = sample(lat, lng, S.t, 'aqi'), k = cat(v ?? 0);
      hover.hidden = false;
      hover.style.transform = `translate(${p.x + 14}px, ${p.y + 14}px)`;
      hover.firstChild.style.background = k[2];
      const dd = districtAt(lat, lng);
      hover.lastChild.textContent = `AQI ${fmt(v)} · ${k[1]}${dd ? ' · ' + dd.name + ' district' : ''} · click for details`;
    });
  });
  map.getCanvas().addEventListener('mouseleave', () => hover.hidden = true);
  map.on('movestart', () => hover.hidden = true);
}

$('locate').addEventListener('click', () => {
  if (!navigator.geolocation) return status('This browser cannot share its location.', true);
  status('Finding your location…');
  navigator.geolocation.getCurrentPosition(p => {
    const { latitude: lat, longitude: lon } = p.coords;
    if (!inBox(NCR_BOX, lat, lon)) return status('Your location is outside the NCR area this map covers.', true);
    select('My location', lat, lon, true);
    status('Showing air quality at your location.');
  }, err => status('Location not available: ' + err.message, true), { enableHighAccuracy: true, timeout: 10000 });
});

// ---------- controls ----------
const setHour = t => { S.t = t; renderAll(); if (!S.playing) writeLink(); };
$('hour').addEventListener('input', e => setHour(+e.target.value));
$('cmp-hour').addEventListener('input', e => setHour(+e.target.value));
$('play').addEventListener('click', () => {
  if (S.playing) { clearInterval(S.playing); S.playing = null; $('play').textContent = 'Play'; writeLink(); return; }
  $('play').textContent = 'Pause';
  S.playing = setInterval(() => setHour(S.t >= S.end ? S.start : S.t + 1), 600);
});
$('metric').addEventListener('change', e => { S.metric = e.target.value; renderLegend(); renderMap(); writeLink(); });
$('fuse').addEventListener('change', e => { S.fuse = e.target.checked; status('Recomputing…'); setTimeout(() => { computeFields(); renderLegend(); renderAll(); status(S.fuse ? 'Showing the station-corrected map.' : 'Showing the raw model.'); }, 20); });
$('scale').addEventListener('input', e => {
  S.scale = +e.target.value;
  map.setPaintProperty('grid', 'fill-extrusion-height', gridHeight());
  map.setPaintProperty('stations', 'fill-extrusion-height', stHeight());
  map.setPaintProperty('dist-fill', 'fill-extrusion-height', ['*', ['get', 'aqi'], S.scale]);
});
const vis = (layer, on) => map.getLayer(layer) && map.setLayoutProperty(layer, 'visibility', on ? 'visible' : 'none');
$('lyr-grid').addEventListener('change', e => { vis('grid', e.target.checked); vis('grid-flat', e.target.checked); });
document.querySelectorAll('#basemap button').forEach(b => b.addEventListener('click', () => { setBasemap(b.dataset.m); writeLink(); }));
$('lyr-bld').addEventListener('change', e => vis('buildings', e.target.checked));
$('lyr-dline').addEventListener('change', e => vis('dist-line', e.target.checked));
$('lyr-dfill').addEventListener('change', e => {
  const on = e.target.checked;
  vis('dist-fill', on); vis('grid', !on && $('lyr-grid').checked); vis('grid-flat', !on && $('lyr-grid').checked);
});
$('dist-set').addEventListener('change', renderDistricts);
$('districts').addEventListener('click', e => { const r = e.target.closest('[data-k]'); if (r) selectDistrict(+r.dataset.k); });
$('districts').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.closest('[data-k]')?.click(); });
$('stations').addEventListener('input', e => {
  if (e.target.id !== 'st-q') return;
  S.stFilter = e.target.value; renderStations();
  const q = $('st-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length);
});
$('stations').addEventListener('click', e => {
  const r = e.target.closest('[data-i]'); if (!r) return;
  const st = S.stations[+r.dataset.i];
  select(st.name.split(',')[0] + ' station', st.lat, st.lon, true, { station: st });
});
$('stations').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.closest('[data-i]')?.click(); });
$('lyr-st').addEventListener('change', e => { vis('stations', e.target.checked); vis('stations-sm', e.target.checked); vis('st-labels', e.target.checked); });
$('lyr-fire').addEventListener('change', e => vis('fires', e.target.checked));
$('lyr-wind').addEventListener('change', e => { S.windOn = e.target.checked; if (REDUCED) vis('wind', e.target.checked); });
$('overview').addEventListener('click', () => map.flyTo({ center: [77.05, 28.35], zoom: 7.6, pitch: 52, bearing: -12, duration: 1800 }));
$('delhi').addEventListener('click', () => map.flyTo({ center: [77.2, 28.62], zoom: 9.6, pitch: 58, bearing: -18, duration: 1800 }));
$('punjab').addEventListener('click', () => map.fitBounds([[73.6, 27.0], [78.8, 32.4]], { pitch: 40, bearing: 0, duration: 1800 }));
$('pl-set').addEventListener('change', e => { S.placeSet = e.target.value; renderPlaces(); });
$('places').addEventListener('click', e => {
  const r = e.target.closest('[data-n]'); if (!r) return;
  const p = ALL_PLACES.find(x => x[0] === r.dataset.n); select(p[0], p[1], p[2], true);
});
$('places').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.closest('[data-n]')?.click(); });
$('see').addEventListener('click', () => S.fc && openCompare());
$('cmp-close').addEventListener('click', closeCompare);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('cmp').hidden) closeCompare(); });
const trendObserver = new ResizeObserver(() => S.fc && renderTrend());
trendObserver.observe($('trend'));

// ---------- link + share ----------
function linkHash() {
  const { lat, lon, name } = S.sel, p = [`at=${lat.toFixed(4)},${lon.toFixed(4)}`, `z=${map.getZoom().toFixed(1)}`];
  if (S.times[S.t] && S.t !== S.nowIdx) p.push('h=' + S.times[S.t]);
  if (S.metric !== 'aqi') p.push('show=' + S.metric);
  if (S.base === 'sat') p.push('map=sat');
  if (name && !name.includes('° N')) p.push('name=' + encodeURIComponent(name));
  return '#' + p.join('&');
}
let linkTimer = 0;
// replaceState keeps the address bar current without filling the Back history.
function writeLink() {
  clearTimeout(linkTimer);
  linkTimer = setTimeout(() => { try { history.replaceState(null, '', linkHash()); } catch {} }, 300);
}
// After the first visit the address follows the map as it moves, but only once someone has picked a spot.
map.on('moveend', () => { if (location.hash.startsWith('#at=')) writeLink(); });
async function share(btn) {
  if (!S.fc) return;
  const url = location.origin + location.pathname + linkHash(), { lat, lon, name } = S.sel;
  const st = measuredSel(), v = st && st.scale === 'in' ? st.aqi : sample(lat, lon, S.t, 'aqi'), k = cat(v ?? 0);
  const when = S.t === S.nowIdx ? 'now' : `${S.t > S.nowIdx ? 'forecast for' : 'on'} ${timeLabel(S.times[S.t])}`;
  const text = `Air quality at ${name}: AQI ${fmt(v)} (${k[1]}) ${when}.`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Delhi NCR air, live', text, url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }   // closed the share sheet: nothing to do
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    const was = btn.textContent;
    btn.textContent = 'Link copied'; setTimeout(() => { btn.textContent = was; }, 2000);
    status('Link copied. Paste it anywhere to share this view.');
  } catch { window.prompt('Copy this link:', url); }
}
$('share').addEventListener('click', e => share(e.currentTarget));
// A link pasted into an open tab
window.addEventListener('hashchange', () => {
  const L = readLink();
  const m = L.metric || 'aqi';   // what the link leaves out goes back to the defaults: AQI, now
  if (m !== S.metric) { S.metric = m; $('metric').value = m; renderLegend(); renderMap(); }
  if (L.map) setBasemap(L.map);
  const i = L.hour ? S.times.indexOf(L.hour) : S.nowIdx;
  S.t = i >= S.start && i <= S.end ? i : S.nowIdx; $('hour').value = S.t; renderAll();
  if (L.lat != null) select(L.name || null, L.lat, L.lon, true);
});

// ---------- boot / refresh ----------
async function refresh() {
  const errs = [];
  status('Fetching live data for all of NCR…');
  await Promise.all([
    loadModel().catch(e => errs.push('model: ' + e.message)),
    loadWind().catch(e => errs.push('wind: ' + e.message)),
    loadStations().catch(e => errs.push('stations: ' + e.message)),
    loadFires().catch(e => errs.push('fires: ' + e.message)),
    loadBias().catch(() => { S.biasInfo = null; }),
  ]);
  if (S.core.length) { computeResiduals(); computeFields(); }
  renderLegend(); renderStations(); renderAll(); loadHistory();
  mapReady.then(() => { renderStatic(); renderMap(); renderDistricts(); let m = 'map'; try { m = localStorage.getItem('basemap') || 'map'; } catch {} setBasemap(m); });
  const at = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  const parts = [`Model run to ${S.times.length ? timeLabel(S.times[S.nowIdx]) : '—'}`];
  if (S.cfg.stations) parts.push(`${S.stations.filter(s => s.fresh).length} live ${S.stSource === 'cpcb' ? 'CPCB' : 'WAQI'} stations`);
  if (S.cfg.firms) parts.push(`${S.fires.length} fire hotspots`);
  status(errs.length ? `Some sources failed (${errs.join('; ')}). Retrying in 15 min.` : `${parts.join(' · ')} · refreshed ${at} IST, again every 15 min`, errs.length > 0);
}

(async () => {
  await Promise.all([loadConfig(), loadDistricts().catch(e => console.warn('districts:', e.message))]);
  await refresh();
  if (LINK.lat != null) {
    mapReady.then(() => select(LINK.name || null, LINK.lat, LINK.lon, false));
    if (LINK.hour && S.times[S.t] !== LINK.hour) status('The hour in this link has passed out of the 72-hour window, so the map shows now.');
  }
  setInterval(refresh, REFRESH_MS);
})();
}
