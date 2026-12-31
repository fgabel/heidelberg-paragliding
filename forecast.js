// Loads the forecast from Open-Meteo (DWD ICON) and turns it into the shape the screens use.

export const MAP = { lonMin: 8.6, lonMax: 8.78, latMax: 49.484, latMin: 49.352 };
const SPOTS = { OE: [49.464278, 8.679333], KS: [49.40393, 8.7268], GH: [49.371371, 8.64208], LS: [49.460223, 8.666341], LK: [49.420771, 8.738058] };
const PRESSURE = [1000, 975, 950, 925, 900, 850], ALOFT = ['950hPa', '925hPa', '900hPa'];
const API = 'https://api.open-meteo.com/v1/forecast';
const CACHE = 'forecast-v1';

const lerp = (a, b, i, n) => a + ((b - a) * i) / (n - 1);
const GRID = Array.from({ length: 25 }, (_, i) => [
  lerp(MAP.latMax, MAP.latMin, Math.floor(i / 5), 5), lerp(MAP.lonMin, MAP.lonMax, i % 5, 5)]);

const cloudVars = PRESSURE.flatMap(p => [`cloud_cover_${p}hPa`, `geopotential_height_${p}hPa`]);
const windVars = ['10m', ...ALOFT].flatMap(l => [`wind_speed_${l}`, `wind_direction_${l}`]);
const gridVars = ['wind_gusts_10m', ...windVars, ...cloudVars];
const spotVars = ['wind_gusts_10m', 'wind_speed_10m', 'wind_direction_10m', 'wind_speed_950hPa', 'wind_direction_950hPa',
  'precipitation', 'weather_code', 'cloud_cover', 'cloud_cover_low', 'temperature_2m', 'dew_point_2m', 'shortwave_radiation', ...cloudVars];

const url = (points, vars, daily = '') => `${API}?latitude=${points.map(p => p[0].toFixed(5))}&longitude=${points.map(p => p[1].toFixed(5))}`
  + `&hourly=${vars}${daily}&forecast_days=8&timezone=Europe%2FBerlin&models=icon_seamless`;

const num = v => (Number.isFinite(v) ? v : null);
const round = (v, step = 1) => (Number.isFinite(v) ? Math.round(v / step) * step : null);

// Height where cloud cover first reaches 50 %, or 2000 when there is none below about 1500 m.
export function cloudBase(h, i) {
  let pz = null, pc = null, seen = 0;
  for (const p of PRESSURE) {
    const z = h[`geopotential_height_${p}hPa`]?.[i], c = h[`cloud_cover_${p}hPa`]?.[i];
    if (!Number.isFinite(z) || !Number.isFinite(c)) continue;
    seen++;
    if (z > 110 && c >= 50) {
      const v = pz === null || pz < 110 || c === pc ? z : pz + ((z - pz) * (50 - pc)) / (c - pc);
      return round(Math.min(Math.max(v, 110), z), 10);
    }
    pz = z; pc = c;
  }
  return seen >= 4 ? 2000 : null;
}

export function process(grid, spots, fetched) {
  const S = Object.fromEntries(Object.keys(SPOTS).map((k, i) => [k, spots[i].hourly]));
  const time = S.GH.time, at = new Map(time.map((t, i) => [t, i])), sun = spots[2].daily;
  const days = sun.time.map((date, n) => {
    const clock = t => +t.slice(11, 13) + +t.slice(14, 16) / 60;
    const rise = clock(sun.sunrise[n]), set = clock(sun.sunset[n]), hours = [];
    // Only full daylight hours; launches are allowed from 8:00 until sunset.
    for (let h = 8; h < 22; h++) if (h >= rise && h + 1 <= set && at.has(`${date}T${String(h).padStart(2, '0')}:00`)) hours.push(h);
    const idx = hours.map(h => at.get(`${date}T${String(h).padStart(2, '0')}:00`));
    const night = [0, 1, 2, 3, 4, 5, 6, 7].map(h => at.get(`${date}T0${h}:00`)).filter(i => i !== undefined);
    const mean = v => night.reduce((s, i) => s + (S.LK[v][i] ?? 100), 0) / (night.length || 1);
    const calmClear = night.length > 0 && mean('cloud_cover') < 60 && mean('wind_speed_950hPa') < 20;
    const hour = (s, l, i, h) => {
      const t = S.GH.temperature_2m[i], td = S.GH.dew_point_2m[i];
      return { w: round(s.wind_speed_10m[i]), d: num(s.wind_direction_10m[i]), g: round(s.wind_gusts_10m[i]), r: num(s.precipitation[i]),
        aw: round(s.wind_speed_950hPa[i]), ad: num(s.wind_direction_950hPa[i]), base: cloudBase(s, i),
        lcl: t == null || td == null ? null : round(106 + 125 * (t - td), 10), low: num(s.cloud_cover_low[i]), sun: round(s.shortwave_radiation[i]),
        lw: round(l.wind_speed_10m[i]), ld: num(l.wind_direction_10m[i]), lg: round(l.wind_gusts_10m[i]),
        storm: (s.weather_code[i] ?? 0) >= 95, drain: calmClear && h <= 11 };
    };
    const uv = (p, l, i) => {
      const w = p.hourly[`wind_speed_${l}`][i] ?? 0, a = ((p.hourly[`wind_direction_${l}`][i] ?? 0) * Math.PI) / 180;
      return [round(-w * Math.sin(a), 0.1), round(-w * Math.cos(a), 0.1)].map(v => +v.toFixed(1));
    };
    return {
      date, hours, sunset: sun.sunset[n].slice(11), spots: {
        OE: idx.map((i, j) => hour(S.OE, S.LS, i, hours[j])), KS: idx.map((i, j) => hour(S.KS, S.LK, i, hours[j])), GH: idx.map((i, j) => hour(S.GH, S.GH, i, hours[j])) },
      wind: ['10m', ...ALOFT].map(l => idx.map(i => grid.flatMap(p => uv(p, l, i)))),
      gust: idx.map(i => grid.map(p => round(p.hourly.wind_gusts_10m[i]) ?? 0)),
      base: idx.map(i => grid.map(p => cloudBase(p.hourly, i) ?? 2000)),
    };
  });
  return { fetched, days };
}

async function get(u) {
  const res = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Forecast service answered ${res.status}`);
  return res.json();
}

export function cached() {
  try { return JSON.parse(localStorage.getItem(CACHE)); } catch { return null; }
}

export async function load() {
  const [grid, spots] = await Promise.all([get(url(GRID, gridVars)), get(url(Object.values(SPOTS), spotVars, '&daily=sunrise,sunset'))]);
  const data = process(grid, spots, Date.now());
  try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch { /* storage full or blocked: the app still works online */ }
  return data;
}

// Date and hour in Heidelberg, whatever the phone's time zone is.
export function nowInBerlin(ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(ms).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, minute: +p.minute };
}

// The next 7 days that still have a daylight hour left.
export function upcoming(data, now = nowInBerlin()) {
  return data.days.filter(d => d.date > now.date || (d.date === now.date && d.hours.some(h => h > now.hour)))
    .map(d => ({ ...d, from: d.date === now.date ? now.hour + 1 : 0 })).filter(d => d.hours.length).slice(0, 7);
}
