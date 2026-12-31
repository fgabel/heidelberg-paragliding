// Weather for the Heidelberg page: loading, clothing advice and the sentences above the charts.
import { USUAL_HIGH } from './usual.js';
import { compass, angleOff } from './rules.js';

const PLACE = 'latitude=49.41&longitude=8.69&timezone=Europe%2FBerlin';
const HILLS = 'latitude=49.45&longitude=8.78&elevation=450&timezone=Europe%2FBerlin'; // Odenwald climbs above the Neckar valley
const CACHE = 'weather-v1';
const HOURLY = { t: 'temperature_2m', f: 'apparent_temperature', r: 'precipitation', p: 'precipitation_probability', c: 'weather_code', w: 'wind_speed_10m', g: 'wind_gusts_10m', d: 'wind_direction_10m', s: 'shortwave_radiation' };
const DAILY = { hi: 'temperature_2m_max', lo: 'temperature_2m_min', rise: 'sunrise', set: 'sunset', sun: 'sunshine_duration', light: 'daylight_duration', r: 'precipitation_sum' };
const POLLEN = { alder: 'alder_pollen', birch: 'birch_pollen', grass: 'grass_pollen', mugwort: 'mugwort_pollen', ragweed: 'ragweed_pollen' };
const pick = (from, names) => Object.fromEntries(Object.entries(names).map(([k, v]) => [k, from[v] ?? []]));
const ok = Number.isFinite;
export const deg = v => String(Math.round(v) + 0).replace('-', '−');
const top = list => { const v = list.filter(ok); return v.length ? Math.max(...v) : null; };
const low = list => { const v = list.filter(ok); return v.length ? Math.min(...v) : null; };

async function get(u, as = 'json') {
  const res = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Weather service answered ${res.status}`);
  return res[as]();
}

export async function loadWeather() {
  // Only the forecast is needed. Air and solar data are extras, so the page still works when one of them is down.
  const extra = p => p.catch(() => null);
  const [main, air, kp, spots, top450] = await Promise.all([
    get(`https://api.open-meteo.com/v1/forecast?${PLACE}&models=icon_seamless&forecast_days=8&past_days=1&current=${[HOURLY.t, HOURLY.f, HOURLY.c, HOURLY.w, HOURLY.g, HOURLY.d]}&hourly=${Object.values(HOURLY)}&daily=${Object.values(DAILY)}`),
    extra(get(`https://air-quality-api.open-meteo.com/v1/air-quality?${PLACE}&forecast_days=4&hourly=european_aqi,uv_index,${Object.values(POLLEN)}`)),
    extra(get('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json')),
    extra(get('https://services.swpc.noaa.gov/text/daily-solar-indices.txt', 'text')),
    extra(get(`https://api.open-meteo.com/v1/forecast?${HILLS}&models=icon_seamless&forecast_days=8&past_days=1&hourly=${HOURLY.t}`)),
  ]);
  const last = spots?.trim().split('\n').at(-1).trim().split(/\s+/);
  const data = { fetched: Date.now(), time: main.hourly.time, h: pick(main.hourly, HOURLY), date: main.daily.time, day: pick(main.daily, DAILY), current: { time: main.current.time, ...pick(main.current, HOURLY) },
    hill: top450 && main.hourly.time.map(t => top450.hourly.temperature_2m[top450.hourly.time.indexOf(t)] ?? null),
    air: air && { time: air.hourly.time, aqi: air.hourly.european_aqi, uv: air.hourly.uv_index, pollen: pick(air.hourly, POLLEN) },
    kp: Array.isArray(kp) ? kp.filter(k => k.time_tag >= new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 19)).map(k => [k.time_tag, +k.kp]) : null,
    sunspots: last && /^\d{4}$/.test(last[0]) && +last[4] >= 0 ? +last[4] : null };
  try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch { /* storage full or blocked */ }
  return data;
}
export function cachedWeather() { try { return JSON.parse(localStorage.getItem(CACHE)); } catch { return null; } }

const weekday = date => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${date}T12:00Z`));
export const partOfDay = stamp => { const h = +stamp.slice(11, 13), d = weekday(stamp.slice(0, 10)); return h < 6 ? `early ${d}` : `${d} ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}`; };

const SKY = [[0, 'Clear'], [1, 'Mostly clear'], [2, 'Partly cloudy'], [3, 'Overcast'], [48, 'Foggy'], [57, 'Drizzle'], [67, 'Rain'], [77, 'Snow'], [82, 'Showers'], [86, 'Snow showers'], [99, 'Thunderstorm']];
export const skyWord = (code, gust) => { const s = SKY.find(x => code <= x[0])?.[1]; return !s ? 'Weather' : code < 95 && gust >= 40 ? `${s} and gusty` : s; };

// What to wear. now = {f, g} at this moment, soon = next 3 hours {r, p, uv}, later = {f, hour} the coldest feels-like in the next 6 hours.
export function wear(now, soon, later) {
  const { f, g } = now, wind = g >= 35, tier = v => (v < 0 ? 0 : v < 6 ? 1 : v < 12 ? 2 : v < 18 ? 3 : v < 24 ? 4 : 5);
  const n = tier(f), title = [`Wear a winter coat, hat and gloves`, `Wear a ${wind ? 'windproof' : 'warm'} jacket and a hat`, `Wear a ${wind ? 'windproof ' : ''}jacket over a jumper`, `Wear a ${wind ? 'windproof' : 'light'} jacket`, 'A T-shirt is enough', 'Dress as light as you can'][n];
  const jacket = ['jacket', ['Winter coat', wind ? 'Windproof jacket' : 'Warm jacket', wind ? 'Windproof jacket' : 'Jacket', wind ? 'Windproof jacket' : 'Light jacket'][n]];
  const items = [[jacket, ['hat', 'Hat'], ['glove', 'Gloves'], ['jumper', 'Warm jumper']], [jacket, ['jumper', 'Warm jumper'], ['hat', 'Hat']], [jacket, ['jumper', 'Jumper'], ['shoe', 'Closed shoes']],
    [jacket, ['shirt', 'T-shirt'], ['shoe', 'Closed shoes']], [['shirt', 'T-shirt'], ['shorts', 'Shorts or light trousers']], [['shirt', 'T-shirt'], ['shorts', 'Shorts'], ['bottle', 'Water']]][n];
  const wet = soon.r >= 0.3, maybe = !wet && (soon.r >= 0.1 || soon.p >= 50), flip = g >= 40, text = [];
  if (wet || maybe) {
    items.length = Math.min(items.length, 3);
    items.push(flip ? ['noumbrella', 'Skip the umbrella'] : ['umbrella', wet ? 'Umbrella' : 'Small umbrella']);
    if (flip) text.push(`Gusts of ${Math.round(g)} km/h would flip an umbrella. ${wet ? 'Take a waterproof with a hood.' : 'A hood is enough for a little drizzle.'}`);
    else text.push(wet ? `${soon.snow ? 'Snow' : 'Rain'} is due within 3 hours.` : 'A few drops are possible in the next 3 hours.');
  }
  if (soon.uv >= 3) { items.length = Math.min(items.length, 3); items.push(['glasses', 'Sunglasses']); text.push('Use sunscreen.'); }
  if (later && tier(later.f) < n) text.push(`Out at ${later.hour}? It will feel like ${deg(later.f)}°, so ${['add gloves', 'take a hat', 'take a jumper', 'take a jacket', 'take a light layer'][tier(later.f)]}.`);
  return { title, items, text: text.join(' ') || (n < 2 ? 'No rain expected in the next 3 hours.' : 'No rain expected in the next 3 hours, so leave the umbrella at home.') };
}

export function tempTitle(t, time) {
  const hi = top(t), lo = low(t);
  if (hi === null) return 'Temperature';
  if (hi - lo < 3) return `Steady around ${deg((hi + lo) / 2)}°`;
  const fall = t[0] - lo >= hi - t[0], v = fall ? lo : hi;
  return `${fall ? 'Down' : 'Up'} to ${deg(v)}° by ${partOfDay(time[t.indexOf(v)])}`;
}

const FROM = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' };
export const from = d => FROM[compass(d)];
// The clearest turn away from the wind now, or null. Light wind is ignored because its direction wanders.
export function windTurn(w, d, time) {
  let best = null;
  d.forEach((v, i) => { if (!ok(v) || !ok(d[0]) || !(w[i] >= 8)) return; const a = angleOff(v, d[0]); if (a >= 60 && a > (best?.a ?? 0)) best = { a, i }; });
  return best && `It turns from ${from(d[0])} to ${from(d[best.i])} ${partOfDay(time[best.i]).startsWith('early') ? '' : 'on '}${partOfDay(time[best.i])}.`;
}
export function windTitle(w, g, d, time) {
  const m = top(g);
  if (m === null) return 'Wind';
  if (m >= 50) return `Gusts up to ${Math.round(m)} km/h ${partOfDay(time[g.indexOf(m)]).startsWith('early') ? '' : 'on '}${partOfDay(time[g.indexOf(m)])}`;
  return top(w) < 10 ? 'Light winds' : `Wind from the ${from(d[0])}, gusts up to ${Math.round(m)} km/h`;
}

// Hourly rain is the sum of the hour before the time stamp, so index 0 (already fallen) is left out.
export function rainTitle(r, p, time) {
  const next = r.slice(1), sum = next.reduce((a, v) => a + (v ?? 0), 0), m = top(next);
  if (m === null) return 'Rain';
  if (sum < 0.3) return top(p.slice(1)) >= 50 ? 'A few drops at most' : 'Dry for the next 48 hours';
  const when = partOfDay(time[next.indexOf(m)]), much = sum >= 10 ? Math.round(sum) : sum.toFixed(1);
  return `${much} mm of rain, mostly ${when.startsWith('early') ? when : `on ${when}`}`;
}

// The nicest 2 daylight hours to be outside: dry first, then calm, then mild.
export function outside(h, start, end) {
  let best = null;
  for (let i = start; i + 2 <= end; i++) {
    const at = [i, i + 1], after = [i + 1, i + 2];
    if (!at.every(k => h.s[k + 1] > 0) || ![...at, ...after].every(k => ok(h.r[k]) && ok(h.g[k]) && ok(h.f[k]))) continue;
    const score = after.reduce((a, k) => a + h.r[k] * 3 + (h.p[k] ?? 50) / 50, 0) + at.reduce((a, k) => a + h.g[k] / 60 + Math.abs(h.f[k] - 18) / 25, 0);
    if (!best || score < best.score) best = { i, score, wet: after.some(k => h.r[k] >= 0.3) };
  }
  return best;
}

export function usualHigh(date) {
  const n = (Date.UTC(2024, +date.slice(5, 7) - 1, +date.slice(8, 10)) - Date.UTC(2024, 0, 1)) / 864e5;
  return USUAL_HIGH[n];
}
export const airWord = v => (v < 20 ? 'Good air' : v < 40 ? 'Fair air' : v < 60 ? 'Moderate air' : v < 80 ? 'Poor air' : 'Very poor air');
export const stormWord = kp => (kp >= 8 ? 'Severe solar storm' : kp >= 7 ? 'Strong solar storm' : kp >= 6 ? 'Moderate solar storm' : kp >= 5 ? 'Minor solar storm' : kp >= 4 ? 'Restless sun' : 'Quiet sun');
// Riding west along the Neckar: positive means wind in your face.
export const headwindWest = (w, d) => w * Math.cos(((d - 270) * Math.PI) / 180);

// Everything the page shows, for one moment. clock is Heidelberg time {date, hour, minute}. Returns null when the forecast does not cover it.
export function view(data, clock) {
  const stamp = `${clock.date}T${String(clock.hour).padStart(2, '0')}:00`, i0 = data?.time?.indexOf(stamp) ?? -1, n = data?.date?.indexOf(clock.date) ?? -1;
  if (i0 < 0 || n < 0 || i0 + 24 >= data.time.length) return null;
  const end = Math.min(i0 + 48, data.time.length - 1), cut = a => a.slice(i0, end + 1), h = Object.fromEntries(Object.entries(data.h).map(([k, v]) => [k, cut(v)])), time = cut(data.time);
  if (!ok(h.t[0]) || !ok(h.f[0])) return null;
  const mins = s => +s.slice(11, 13) * 60 + +s.slice(14, 16), nowMin = clock.hour * 60 + clock.minute, cur = data.current;
  // The values for this very moment are only used while they are fresh; an old forecast falls back to its own hourly value.
  const fresh = cur?.time?.slice(0, 10) === clock.date && Math.abs(nowMin - mins(cur.time)) <= 60, now = {};
  for (const k of ['t', 'f', 'w', 'g', 'd', 'c']) now[k] = fresh && ok(cur[k]) ? cur[k] : h[k][0];
  const rise = mins(data.day.rise[n]), set = mins(data.day.set[n]);
  const uvAt = date => (data.air ? top(data.air.uv.filter((_, i) => data.air.time[i].startsWith(date))) : null);
  const airI = data.air ? data.air.time.indexOf(stamp) : -1;
  const soon = { r: top(h.r.slice(1, 4)) ?? 0, p: top(h.p.slice(1, 4)) ?? 0, snow: h.c.slice(0, 4).some(c => (c >= 71 && c <= 77) || c === 85 || c === 86), uv: airI >= 0 ? top(data.air.uv.slice(airI, airI + 3)) ?? 0 : 0 };
  const six = h.f.slice(1, 7), lf = low(six), later = lf === null ? null : { f: lf, hour: time[six.indexOf(lf) + 1].slice(11) };
  const from0 = Date.now(), kp = data.kp?.filter(k => { const t = Date.parse(`${k[0]}Z`); return t > from0 - 3 * 3600e3 && t < from0 + 24 * 3600e3; }).map(k => k[1]) ?? [];
  const pollen = airI >= 0 ? Object.entries(data.air.pollen).map(([k, v]) => [k, top(v.slice(airI, airI + 12)) ?? 0]).sort((a, b) => b[1] - a[1])[0] : null;
  const days = data.date.map((date, i) => ({ date, ...Object.fromEntries(Object.entries(data.day).map(([k, v]) => [k, v[i]])) })).slice(n, n + 7);
  return { time, h, now, n, days, clock, rise, set, nowMin, yesterday: data.day.light[n - 1], light: nowMin >= rise && nowMin < set, soon, later,
    uv: [uvAt(days[0].date), days[1] ? uvAt(days[1].date) : null], aqi: airI >= 0 ? data.air.aqi[airI] : null, pollen, kp: top(kp), sunspots: data.sunspots };
}
