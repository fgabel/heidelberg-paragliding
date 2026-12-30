// Go / Maybe / No rules. Pure functions, no browser code, so they can be tested with Node.
// Levels: 0 = No, 1 = Maybe, 2 = Go. Wind in km/h, heights in metres above sea level.

export const KEYS = ['OE', 'KS', 'GH'];
export const NAMES = { OE: 'Ölberg', KS: 'Königstuhl', GH: 'Ground handling' };
export const LAUNCH_ALT = { OE: 370, KS: 540 };
export const LAUNCH_DIR = { OE: 265, KS: 270 }; // middle of the launch window
export const LANDING_ALT = 140;    // Königstuhl landing at Stift Neuburg
export const BOSCHWIESE_ALT = 239; // last landing field before the Neckar
export const VALLEY_TOP = 400;     // assumed top of the valley wind

// Starting limits. `east` was set by the pilot: No from 10 km/h, Maybe from half of that.
export const DEFAULTS = {
  OE: { wind: 20, gust: 25, tol: 25, aloft: 25, min: 0 },
  KS: { wind: 18, gust: 22, tol: 15, aloft: 22, min: 4, east: 10, glide: 8, speed: 38 },
  GH: { wind: 14, gust: 18, spread: 6, min: 5 },
};

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass = d => POINTS[Math.round((((d % 360) + 360) % 360) / 45) % 8];
export const angleOff = (a, b) => Math.abs((((a - b + 540) % 360) + 360) % 360 - 180);
const upTo = (v, limit, slack) => (v <= limit ? 2 : v <= limit + slack ? 1 : 0);

// In very light wind the surface direction is noise, so use the wind at launch height.
export const windDir = h => (h.w < 5 ? h.ad : h.d);

// Club route: launch, Bismarckhöhe, Boschwiese, landing. [metres, heading]
const LEGS = [[647, 18], [622, 22], [782, 29]];

// Still-air style glide along the route with the given wind. Ignores lift and sink.
export function flyRoute({ aw, ad, vw, vd, glide, speed, top = VALLEY_TOP }) {
  let z = LAUNCH_ALT.KS, x = 0;
  const path = [[0, z]], legEnd = [];
  for (const [len, heading] of LEGS) {
    for (let s = 0; s < len; s += 20) {
      const step = Math.min(20, len - s), inValley = z < top;
      const w = inValley ? vw : aw, a = (((inValley ? vd : ad) - heading) * Math.PI) / 180;
      const ground = Math.sqrt(Math.max(0, speed ** 2 - (w * Math.sin(a)) ** 2)) - w * Math.cos(a);
      z -= (step * (speed / glide)) / Math.max(ground, 2);
      x += step;
      path.push([x, z]);
    }
    legEnd.push(z);
  }
  return { path, bosch: legEnd[1] - BOSCHWIESE_ALT, spare: legEnd[2] - LANDING_ALT };
}

export const isEasterly = d => d >= 20 && d <= 160;

export function reachLevel(vw, vd, flight, eastLimit) {
  const east = isEasterly(vd);
  if (flight.bosch < 50 || flight.spare < 60 || (east && vw >= eastLimit)) return 0;
  if (flight.bosch < 80 || flight.spare < 100 || (east && vw >= eastLimit / 2)) return 1;
  return 2;
}

const NEEDED = {
  OE: ['w', 'd', 'g', 'r', 'aw', 'ad', 'base', 'lcl', 'low', 'lw', 'ld', 'lg'],
  KS: ['w', 'd', 'g', 'r', 'aw', 'ad', 'base', 'lcl', 'low', 'lw', 'ld', 'lg'],
  GH: ['w', 'd', 'g', 'r', 'sun'],
};

function cloudCheck(h, alt) {
  const damp = h.lcl < alt + 150 && h.low >= 50;
  const level = h.base >= alt + 150 ? (damp ? 1 : 2) : h.base >= alt + 50 ? 1 : h.lcl < alt ? 0 : 1;
  const text = h.base < 2000 ? `About ${h.base} m, launch is ${alt} m`
    : damp ? 'Clear in model, damp air below' : 'No low cloud layer';
  return ['Cloud base', level, text];
}

// One hour at one spot. Returns the worst level and every check as [name, level, text].
export function judge(key, h, L) {
  if (!h || NEEDED[key].some(f => !Number.isFinite(h[f]))) {
    return { level: 0, checks: [['No data', 0, 'The forecast is incomplete for this hour']] };
  }
  const c = [], ground = key === 'GH';
  if (!ground) {
    const dir = windDir(h), mid = LAUNCH_DIR[key], off = angleOff(dir, mid);
    c.push(['Direction', off <= L.tol ? 2 : off <= L.tol + 15 ? 1 : 0,
      `${compass(dir)} ${Math.round(dir)}°, want ${mid - L.tol}° to ${mid + L.tol}°`]);
  }
  c.push(['Wind', h.w < L.min ? (!ground || h.w >= L.min - 2 ? 1 : 0) : upTo(h.w, L.wind, ground ? 4 : 5),
    `${h.w} km/h, ${h.w < L.min ? `want at least ${L.min}` : `limit ${L.wind}`}`]);
  c.push(['Gusts', upTo(h.g, L.gust, ground ? 5 : 7), `${h.g} km/h, limit ${L.gust}`]);
  if (ground) {
    c.push(['Steadiness', upTo(h.g - h.w, L.spread, 4), `Gusts ${h.g - h.w} over the wind, limit ${L.spread}`]);
    c.push(['Thermals', upTo(h.sun, 300, 200), h.sun <= 300 ? 'Weak sun, air stays calm' : `Sun ${h.sun} W/m², expect bumps`]);
  }
  c.push(['Rain', h.storm ? 0 : h.r <= 0 ? 2 : h.r <= 0.1 ? 1 : 0,
    h.storm ? 'Thunderstorm forecast' : h.r > 0 ? `${h.r} mm in the hour` : 'Dry']);
  if (!ground) {
    c.push(['Wind aloft', upTo(h.aw, L.aloft, 8), `${h.aw} km/h ${compass(h.ad)}, limit ${L.aloft}`]);
    c.push(cloudCheck(h, LAUNCH_ALT[key]));
    const gusts = upTo(h.lg, L.gust, 7);
    if (key === 'KS') {
      const f = flyRoute({ aw: h.aw, ad: h.ad, vw: h.lw, vd: h.ld, glide: L.glide, speed: L.speed });
      const level = Math.min(reachLevel(h.lw, h.ld, f, L.east), gusts, h.drain ? 1 : 2);
      c.push(['Landing', level, h.drain ? 'Easterly valley wind likely'
        : `${Math.round(f.spare)} m spare, ${compass(h.ld)} ${h.lw}, gusts ${h.lg}`]);
    } else {
      c.push(['Landing', gusts, `${compass(h.ld)} ${h.lw} km/h, gusts ${h.lg}`]);
    }
  }
  return { level: Math.min(...c.map(x => x[1])), checks: c };
}

// How strong the wind is against the pilot's limits. Above 1 means at least one limit is exceeded.
export function strength(key, h, L) {
  const parts = [[h?.w, L.wind], [h?.g, L.gust], ...(key === 'GH' ? [] : [[h?.aw, L.aloft]])];
  return parts.every(([v]) => Number.isFinite(v)) ? Math.max(...parts.map(([v, limit]) => v / limit)) : null;
}

// The most suitable hour: best verdict, then most checks passed, then the lightest wind for the limits.
function bestHour(key, list, all, hours, L, from, to) {
  const c = hours.map((hour, i) => ({ hour, i })).filter(x => x.hour >= from && x.hour < to).map(x => ({ ...x, level: all[x.i].level,
    share: all[x.i].checks.reduce((n, k) => n + k[1], 0), strong: strength(key, list[x.i], L) ?? Infinity }));
  c.sort((a, b) => b.level - a.level || b.share - a.share || (a.strong === b.strong ? 0 : a.strong - b.strong) || Math.abs(a.hour - 12) - Math.abs(b.hour - 12));
  return c.length ? c[0].hour : null;
}

// Longest run of at least two consecutive hours at or above a level.
function longestRun(judged, hours, level) {
  let best = null, start = -1;
  for (let i = 0; i <= judged.length; i++) {
    const good = i < judged.length && judged[i].level >= level && (start < 0 || hours[i] === hours[i - 1] + 1);
    if (good) { if (start < 0) start = i; continue; }
    if (start >= 0 && i - start >= 2 && (!best || i - start > best[1] - best[0])) best = [start, i];
    start = i < judged.length && judged[i].level >= level ? i : -1;
  }
  return best;
}

function reasons(judged, level) {
  const n = {};
  for (const j of judged) for (const [name, l] of j.checks) if (l <= level) n[name] = (n[name] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}

// A whole day at one spot. `hours` are clock hours matching `list`; hours before `from` are over.
export function judgeDay(key, list, hours, L, from = 0) {
  const all = list.map(h => judge(key, h, L));
  const skip = hours.filter(h => h < from).length, judged = all.slice(skip), hrs = hours.slice(skip);
  if (!judged.length) return { level: 0, window: null, all, reasons: ['Over'], length: 0, best: null };
  for (const level of [2, 1]) {
    const run = longestRun(judged, hrs, level);
    if (run) {
      const window = [hrs[run[0]], hrs[run[1] - 1] + 1];
      return { level, window, all, length: run[1] - run[0], best: bestHour(key, list, all, hours, L, ...window),
        reasons: level === 2 ? [] : reasons(judged.slice(...run), 1) };
    }
  }
  const why = reasons(judged, 0);
  return { level: 0, window: null, all, length: 0, best: bestHour(key, list, all, hours, L, from, 24), reasons: why.length ? why : ['Too short'] };
}
