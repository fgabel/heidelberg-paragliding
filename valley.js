// The weather page: Heidelberg picture, clothing, and charts for the next 48 hours.
import { html, useState, useEffect } from './vendor/preact-htm.js';
import { compass } from './rules.js';
import { deg, wear, skyWord, tempTitle, windTitle, windTurn, rainTitle, outside, usualHigh, airWord, stormWord, headwindWest, from } from './weather.js';

const INK = '#16303A', RED = '#A33B26', BLUE = '#2F6173', SOFT = '#4B626B';
const r0 = v => (Number.isFinite(v) ? deg(v) : '–'), ok = Number.isFinite;
export const fmt = (date, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(`${date}T12:00Z`));
const wd = d => fmt(d, { weekday: 'short' }), hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const span = m => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

const ICONS = { jacket: 'M17 7L24 12L31 7L42 15L38 25L35 23V42H13V23L10 25L6 15ZM24 12V42', jumper: 'M17 8C20 13 28 13 31 8L42 16L38 26L35 24V41H13V24L10 26L6 16ZM13 36H35', hat: 'M10 30C10 13 38 13 38 30M7 30H41V39H7ZM24 13V8',
  glove: 'M15 42V22C15 8 31 8 31 21V26L36 21C40 18 44 23 41 27L31 37V42ZM15 35H31', shoe: 'M12 8H25V27L39 32C43 34 43 40 43 40H12ZM12 34H42', shirt: 'M17 9C20 14 28 14 31 9L43 17L38 25L34 22V41H14V22L10 25L5 17Z',
  shorts: 'M11 9H37L41 39H27L24 23L21 39H7ZM11 15H37', bottle: 'M20 6H28V13L32 19V42H16V19L20 13ZM16 27H32', glasses: 'M5 21H43M6 21C6 36 21 36 21 21M27 21C27 36 42 36 42 21',
  umbrella: 'M6 24C8 6 40 6 42 24ZM24 24V38C24 43 17 43 17 38', noumbrella: 'M6 24C8 6 40 6 42 24ZM24 24V38C24 43 17 43 17 38M8 42L40 6' };
const Icon = ({ k }) => html`<svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[k]} /></svg>`;

// ---- picture: the sky follows the weather and the time of day ----
const CLOUD = 'M-60 18C-60 2 -38 -2 -30 4C-24 -16 8 -18 14 0C28 -10 48 -2 46 10C62 8 66 18 60 18Z';
const HOUSES = [[176, 30, 24, '#8E4A38'], [204, 26, 34, '#A65640'], [232, 34, 26, '#7E4030'], [268, 28, 32, '#A65640'], [298, 36, 24, '#8E4A38'], [336, 54, 30, '#A65640']];
const SKY = { night: ['#0B1C2C', '#35566B'], dusk: ['#93A2BC', '#F2C09A'], clear: ['#79B8DC', '#DCEEF4'], grey: ['#7F9FAD', '#CFDCDE'] };
function Scene({ v }) {
  const night = !v.light, edge = Math.min(Math.abs(v.nowMin - v.rise), Math.abs(v.nowMin - v.set)) <= 35, code = v.now.c;
  const clear = code <= 2, wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95, snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const [a, b] = SKY[night && !edge ? 'night' : clear && edge ? 'dusk' : clear ? 'clear' : 'grey'], dark = night && !edge;
  const clouds = code >= 2 || code === undefined ? [[60, 70, 1.3], [300, 48, 1.5], [210, 150, 1.2]] : code === 1 ? [[300, 70, 1]] : [];
  const drops = Array.from({ length: 34 }, (_, i) => [(i * 83) % 400, (i * 57) % 330 + 20]);
  return html`<svg class="scene" viewBox="0 0 390 430" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Heidelberg castle, old town and Old Bridge">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color=${a} /><stop offset="1" stop-color=${b} /></linearGradient></defs>
    <rect x="-200" width="790" height="430" fill="url(#sky)" />
    ${dark && clear && drops.slice(0, 22).map(([x, y]) => html`<circle cx=${x} cy=${y * 0.6} r=${1 + (x % 3) * 0.4} fill="#fff" opacity=".7" />`)}
    ${clear && html`<circle cx="318" cy="92" r=${dark ? 24 : 32} fill=${dark ? '#F4EBCF' : '#FFD25E'} />`}
    ${clouds.map(([x, y, s]) => html`<path transform=${`translate(${x} ${y}) scale(${s})`} d=${CLOUD} fill=${dark ? '#4A6779' : clear ? '#F4F9FB' : '#9DB5BF'} opacity=${dark ? 0.6 : 0.85} />`)}
    <path d="M-200 270C-60 270 0 262 0 262C60 232 110 246 170 222C230 196 300 170 390 176H590V430H-200Z" fill="#7C9C9F" /><path d="M-200 316L0 310C70 300 120 296 180 268C240 240 300 214 390 210H590V430H-200Z" fill="#3F6A68" />
    <path d="M236 268L390 262H590V300H236Z" fill="#2F5452" />
    <path d="M252 268V236H262V228H284V236H292V222L306 210L320 222V240H334V216H352V268ZM356 268V226C356 214 380 214 380 226V268Z" fill="#B4513A" /><path d="M334 216H352V268H343V216ZM306 210L320 222V268H308ZM370 217C378 218 380 222 380 226V268H370Z" fill="#8E3A27" />
    <path d="M-200 340L0 334C120 318 260 300 390 292H590V430H-200Z" fill="#244644" />
    ${HOUSES.map(([x, w, h, c]) => html`<path d=${`M${x} 352V${352 - h}L${x + w / 2} ${339 - h}L${x + w} ${352 - h}V352Z`} fill=${c} />`)}
    <rect x="-200" y="350" width="790" height="80" fill="#4F7F88" /><path d="M0 362H120M210 372H340M40 398H200M250 404H390" stroke="#8FB4B8" stroke-width="2" />
    <path d="M-200 338H262V352H248C244 372 252 380 252 392H232C232 366 192 366 190 392H170C170 364 130 364 128 392H108C108 364 68 364 66 392H46C46 364 6 364 4 392H-200Z" fill="#C46A4E" /><path d="M-200 338H262V343H-200Z" fill="#8E3A27" />
    <path d="M214 338V300H232V338ZM240 338V300H258V338Z" fill="#EDE3D6" /><path d="M211 301C211 284 217 286 223 274C229 286 235 284 235 301ZM237 301C237 284 243 286 249 274C255 286 261 284 261 301Z" fill="#33474D" />
    ${dark && html`<path d="M-200 270C-60 270 0 262 0 262C60 232 110 246 170 222C230 196 300 170 390 176H590V430H-200Z" fill="#0B1C2C" opacity=".55" />`}
    <path d=${`M258 244h5v9h-5zM270 244h5v9h-5zM298 232h5v9h-5zM298 248h5v9h-5zM324 246h5v9h-5zM338 226h4v9h-4zM362 234h4v10h-4z${HOUSES.filter((_, i) => i !== 1 && i !== 2).map(([x, w, h]) => `M${Math.round(x + w * 0.3)} ${356 - h}h5v7h-5zM${Math.round(x + w * 0.6)} ${356 - h}h5v7h-5z`).join('')}`} fill=${dark ? '#FFD98A' : '#F3D9A4'} />
    ${wet && html`<path d=${drops.map(([x, y]) => `M${x} ${y}l-5 16`).join('')} stroke=${dark ? '#A9C6D3' : '#E8F1F3'} stroke-width="2" stroke-linecap="round" opacity=".8" />`}
    ${snow && drops.map(([x, y]) => html`<circle cx=${x} cy=${y} r="3" fill="#fff" />`)}
  </svg>`;
}

// ---- charts: all share one 48 hour axis, with a bar naming each day and a line at midnight ----
const BAR = 30, DAYS = [['#16303A', '#fff'], ['#4C6C77', '#fff'], ['#C3D2D6', '#16303A']];
const line = p => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
const smooth = p => p.map(([x, y], i) => { if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`; const [a, b] = p[i - 1], m = ((a + x) / 2).toFixed(1); return `C${m} ${b.toFixed(1)} ${m} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
export const Txt = ({ x, y, size = 13, fill = SOFT, a = 'middle', w = 400, children }) => html`<text x=${x} y=${y} font-size=${size} font-weight=${w} fill=${fill} text-anchor=${a}>${children}</text>`;
function Chart({ v, W, height, label, children }) {
  const n = v.time.length - 1, X = i => (i / n) * W, hour = i => +v.time[i].slice(11, 13), H = height - 24;
  const night = v.time.map((t, i) => { const d = v.days.find(q => q.date === t.slice(0, 10)), m = +t.slice(11, 13) * 60; return d ? m < +d.rise.slice(11, 13) * 60 + +d.rise.slice(14, 16) || m >= +d.set.slice(11, 13) * 60 + +d.set.slice(14, 16) : false; });
  const runs = []; night.forEach((x, i) => { if (!x) return; const l = runs.at(-1); if (l && l[1] === i) l[1] = i + 1; else runs.push([i, i + 1]); });
  const starts = [0, ...v.time.map((t, i) => (i && i < n && hour(i) === 0 ? i : 0)).filter(Boolean)];
  const days = starts.map((p, k) => { const x = X(p) + (k ? 1.5 : 0), w = X(starts[k + 1] ?? n) - (starts[k + 1] ? 1.5 : 0) - x, date = v.time[p].slice(0, 10);
    return { p, x, w, name: k === 0 ? (w >= 48 ? 'Today' : '') : w >= 84 ? fmt(date, { weekday: 'long' }) : w >= 36 ? wd(date) : '' }; });
  // Nearest place for a centred label of this half width that is inside the chart and off the midnight lines.
  const clear = (x, half) => {
    const lines = starts.slice(1).map(X), at = Math.min(Math.max(x, half), W - half), free = q => q >= half && q <= W - half && lines.every(m => Math.abs(q - m) >= half + 4);
    return [at, ...lines.flatMap(m => [m - half - 4.5, m + half + 4.5])].filter(free).sort((p, q) => Math.abs(p - at) - Math.abs(q - at))[0] ?? at;
  };
  return html`<svg width=${W} height=${height + BAR} viewBox=${`0 ${-BAR} ${W} ${height + BAR}`} role="img" aria-label=${label} style="display:block;overflow:visible">
    ${runs.map(([p, q]) => html`<rect x=${X(p)} y="0" width=${Math.max(0, X(Math.min(q, n)) - X(p))} height=${H} fill="#16303A" opacity=".06" />`)}
    ${days.map((d, k) => html`<rect x=${d.x} y=${-BAR} width=${Math.max(0, d.w)} height="22" rx="4" fill=${DAYS[Math.min(k, 2)][0]} />${d.name && html`<${Txt} x=${d.x + d.w / 2} y=${-BAR + 16} size="14" w="700" fill=${DAYS[Math.min(k, 2)][1]}>${d.name}<//>`}`)}
    ${days.slice(1).map(d => html`<path d=${`M${X(d.p)} ${-BAR}V${H}`} stroke=${INK} stroke-width="1.8" />`)}
    ${children(X, H, clear)}
    ${v.time.map((t, i) => (i === 0 ? html`<${Txt} x="0" y=${height - 4} a="start" w="600">Now<//>` : hour(i) % 6 || X(i) < 46 || i > n - 1 ? null
      : html`<${Txt} x=${X(i)} y=${height - 4} a=${X(i) > W - 14 ? 'end' : 'middle'} fill=${hour(i) ? SOFT : INK} w=${hour(i) ? 400 : 600}>${String(hour(i)).padStart(2, '0')}<//>`))}
  </svg>`;
}
const pts = (list, X, y) => list.map((q, i) => [X(i), ok(q) ? y(q) : null]).filter(p => p[1] !== null);
function Temp({ v, W }) {
  const all = [...v.h.t, ...v.h.f].filter(ok), lo = Math.min(...all), hi = Math.max(...all), y = t => 118 - ((t - lo) / Math.max(6, hi - lo)) * 88, T = v.h.t, n = T.length - 1;
  // Label the start, the lowest and highest points and the end, unless they would sit on top of each other.
  const marks = [0]; for (const i of [T.indexOf(Math.min(...T.filter(ok))), T.indexOf(Math.max(...T.filter(ok))), n, 12, 24, 36]) if (marks.length < 6 && marks.every(m => Math.abs(m - i) >= 7)) marks.push(i);
  return html`<${Chart} v=${v} W=${W} height=${172} label="Temperature and feels-like temperature for the next 48 hours">${(X, H, clear) => { const t = pts(T, X, y), f = pts(v.h.f, X, y); return html`
    <path d=${`${smooth(t)}${line([...f].reverse()).replace('M', 'L')}Z`} fill="#E7C7B8" />
    ${lo < 0 && hi > 0 && html`<path d=${`M0 ${y(0)}H${W}`} stroke=${INK} stroke-dasharray="2 5" opacity=".6" />`}
    <path d=${smooth(t)} fill="none" stroke=${RED} stroke-width="4" stroke-linecap="round" /><path d=${smooth(f)} fill="none" stroke=${BLUE} stroke-width="2.5" stroke-dasharray="1 6" stroke-linecap="round" />
    ${marks.map(i => { const x = clear(X(i), 12); return html`<${Txt} x=${x} y=${y(T[i]) - 11} size="16" fill=${RED} w="700">${r0(T[i])}°<//>${T[i] - v.h.f[i] >= 1.5 && html`<${Txt} x=${x} y=${y(v.h.f[i]) + 21} size="14" fill=${BLUE} w="600">${r0(v.h.f[i])}°<//>`}`; })}`; }}<//>`;
}
function Wind({ v, W }) {
  const { w, g, d } = v.h, max = Math.max(60, ...g.filter(ok)), y = q => 126 - (q / max) * 100, pk = g.indexOf(Math.max(...g.filter(ok)));
  return html`<${Chart} v=${v} W=${W} height=${150} label="Wind direction arrows, wind speed and gusts for the next 48 hours">${(X, H, clear) => html`
    <path d=${`${smooth(pts(g, X, y))}L${W} 126L0 126Z`} fill="#BFD2D6" /><path d=${smooth(pts(w, X, y))} fill="none" stroke=${BLUE} stroke-width="2.5" />
    ${d.map((q, i) => (i % 3 || !ok(q) || !ok(w[i]) ? null : html`<path transform=${`translate(${Math.min(Math.max(X(i), 9), W - 9)} ${y(w[i]) - 17}) rotate(${q + 180})`} d="M0 9V-9M-5 -3L0 -9L5 -3" fill="none" stroke=${INK} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />`))}
    <${Txt} x=${clear(X(pk), 29)} y=${y(g[pk]) - 7} size="14" fill=${INK} w="700">${r0(g[pk])} km/h<//>`}<//>`;
}
function Rain({ v, W }) {
  const R = v.h.r.map((q, i) => (i ? q : null)), m = Math.max(...R.filter(ok), 0), pk = R.indexOf(m), y = q => (q / Math.max(m, 2)) * 74;
  return html`<${Chart} v=${v} W=${W} height=${122} label="Rain per hour for the next 48 hours">${(X, H, clear) => { const b = X(1); return html`
    <path d=${`M0 ${H}H${W}`} stroke="#B5C8CC" stroke-width="2" />
    ${R.map((q, i) => (q >= 0.1 ? html`<rect x=${X(i) - b + 0.8} y=${H - Math.max(y(q), 3)} width=${b - 1.6} height=${Math.max(y(q), 3)} rx="1.5" fill=${q >= 0.3 ? BLUE : '#7FA3AE'} />` : null))}
    ${m >= 0.3 && html`<${Txt} x=${clear(X(pk) - b / 2, 46)} y=${H - y(m) - 8} size="14" fill=${INK} w="700">${m < 1 ? m.toFixed(1) : r0(m)} mm an hour<//>`}`; }}<//>`;
}
const Shine = ({ v, W }) => { const s = v.h.s.map((q, i) => (i ? q : null)), m = Math.max(300, ...s.filter(ok));
  return html`<${Chart} v=${v} W=${W} height=${86} label="Sun strength for the next 48 hours">${(X, H) => s.map((q, i) => (q > 3 ? html`<rect x=${X(i) - X(1)} y=${H - (q / m) * H} width=${X(1) + 0.4} height=${(q / m) * H} fill="#E9A92F" />` : null))}<//>`; };
function Arc({ v, W }) {
  const f = Math.min(1, Math.max(0, (v.nowMin - v.rise) / (v.set - v.rise))), c = W / 2, R = c - 29, at = q => [c - R * Math.cos(Math.PI * q), 112 - 92 * Math.sin(Math.PI * q)], arc = to => Array.from({ length: 41 }, (_, k) => at((to * k) / 40));
  const next = v.nowMin < v.rise ? v.rise - v.nowMin : null, big = v.light ? span(v.set - v.nowMin) : next !== null ? span(next) : 'Sun is down', [x, y] = at(f);
  const t = v.days[1], small = v.light ? 'of daylight left' : next !== null ? 'until sunrise' : t ? `back at ${t.rise.slice(11)}` : '';
  return html`<svg width=${W} height="138" viewBox=${`0 0 ${W} 138`} role="img" aria-label=${`Sunrise ${hm(v.rise)}, sunset ${hm(v.set)}. ${big} ${small}`} style="display:block">
    <path d=${line(arc(1))} fill="none" stroke="#D9B878" stroke-width="3" stroke-dasharray="1 7" stroke-linecap="round" />${v.light && html`<path d=${line(arc(f))} fill="none" stroke="#D9921E" stroke-width="4" stroke-linecap="round" />`}
    <path d=${`M0 112H${W}`} stroke="#B5A98F" stroke-width="1.5" />${v.light && html`<circle cx=${x} cy=${y} r="13" fill="#F2B233" />`}
    <${Txt} x="29" y="132" size="14" fill=${INK} w="600">${hm(v.rise)}<//><${Txt} x=${W - 29} y="132" size="14" fill=${INK} w="600">${hm(v.set)}<//><${Txt} x=${c} y="82" size="24" fill=${INK} w="700">${big}<//><${Txt} x=${c} y="102" size="14">${small}<//></svg>`;
}

const Fact = ({ big, children }) => html`<div class="fact"><strong>${big}</strong><span>${children}</span></div>`;
function sunFacts(v) {
  const s = v.days[0].sun, m = Math.round(s / 60), next = v.days.slice(1).find(d => d.sun >= 3 * 3600), uvDay = v.nowMin < v.set ? 0 : 1, uv = v.uv[uvDay];
  return [m ? [m >= 60 ? `${(s / 3600).toFixed(1)} hours` : `${m} min`, 'of sunshine today'] : ['No sunshine', 'expected today'],
    next ? [fmt(next.date, { weekday: 'long' }), `next sunny day, about ${Math.round(next.sun / 3600)} hours`] : ['Little sun', 'no day with 3 hours of sunshine this week'],
    ok(uv) && [`UV ${uv < 3 ? uv.toFixed(1) : Math.round(uv)}`, `${uv < 3 ? 'no sunscreen needed' : uv < 6 ? 'sunscreen from late morning' : 'stay in the shade around noon'}${uvDay ? ' tomorrow' : ''}`],
    ok(v.kp) && [stormWord(v.kp), `Level ${Math.round(v.kp)} of 9. ${v.kp >= 8 ? 'Northern lights possible here if it is clear.' : 'Too weak for northern lights here.'}${ok(v.sunspots) ? ` ${v.sunspots} sunspots.` : ''}`]].filter(Boolean);
}
function goodFacts(v) {
  const at = s => v.time.indexOf(s), d0 = v.days[0], d1 = v.days[1], mid = d1 ? at(`${d1.date}T00:00`) : -1, usual = usualHigh(d0.date), diff = Math.round(d0.hi - usual), out = [];
  if (mid > 0) out.push(d0.date.endsWith('12-31')
    ? [`${r0(v.h.t[mid])}° at midnight`, `Fireworks: ${v.h.r[mid + 1] >= 0.3 ? 'rain likely' : v.h.p[mid + 1] >= 50 ? 'drizzle possible' : 'dry'}, gusts around ${r0(v.h.g[mid])} km/h`]
    : [`${r0(v.h.t[mid])}° at midnight`, `Feels like ${r0(v.h.f[mid])}°, ${v.h.r[mid + 1] >= 0.3 ? 'with rain' : v.h.p[mid + 1] >= 50 ? 'maybe a few drops' : 'dry'}`]);
  if (ok(diff)) out.push([diff ? `${diff > 0 ? '+' : '−'}${Math.abs(diff)}°` : 'As usual', diff ? `against the usual high of ${r0(usual)}° for this time of year` : `the high of ${r0(d0.hi)}° is normal for this time of year`]);
  const hw = headwindWest(v.now.w, v.now.d);
  out.push(Math.abs(hw) < 10 ? ['Easy cycling', 'Little headwind along the Neckar right now'] : hw > 0 ? ['Headwind west', 'Cycling to Wieblingen is hard, coming home is easy'] : ['Headwind east', 'Cycling to Wieblingen is easy, coming home is hard']);
  const frost = v.days.slice(1).filter(d => d.lo <= 0).map(d => wd(d.date)), hot = v.days.filter(d => d.hi >= 30).map(d => wd(d.date));
  const list = a => (a.length > 3 ? `${a.length} days` : a.join(', ').replace(/, ([^,]*)$/, ' and $1'));
  if (frost.length) out.push([list(frost), 'Frost, so the windscreen may need scraping']); else if (hot.length) out.push([list(hot), '30° or more. Air the flat early.']);
  const gain = Math.round(d0.light - v.yesterday);
  if (ok(gain) && gain) out.push([`${gain > 0 ? '+' : '−'}${Math.abs(gain) >= 60 ? `${Math.floor(Math.abs(gain) / 60)} min${Math.abs(gain) % 60 ? ` ${Math.abs(gain) % 60} s` : ''}` : `${Math.abs(gain)} s`}`, `${gain > 0 ? 'more' : 'less'} daylight than yesterday`]);
  if (ok(v.aqi)) out.push([airWord(v.aqi), `Index ${r0(v.aqi)}, ${v.pollen && v.pollen[1] >= 1 ? `${v.pollen[0]} pollen` : 'no pollen'}`]);
  return out;
}

export function useWidth() {
  const size = () => Math.min(document.documentElement.clientWidth, 480), [w, setW] = useState(size);
  useEffect(() => { const f = () => setW(size()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return w;
}
export function Valley({ v, children }) {
  const W = useWidth() - 32, { now, h, time } = v, look = wear(now, v.soon, v.later), dark = !v.light && Math.min(Math.abs(v.nowMin - v.rise), Math.abs(v.nowMin - v.set)) > 35;
  const out = outside(h, 0, 30), turn = windTurn(h.w, h.d, time), lo = Math.min(...v.days.map(d => d.lo)), hi = Math.max(...v.days.map(d => d.hi)), pct = t => ((t - lo) / Math.max(1, hi - lo)) * 100;
  const outDay = out && time[out.i].slice(0, 10), hh = i => time[i].slice(11);
  return html`<main class="valley">
    <header class=${dark ? 'night' : ''}><${Scene} v=${v} /><div class="hero"><div>Heidelberg, ${fmt(v.clock.date, { weekday: 'long' })} ${hm(v.nowMin)}</div><h1>${r0(now.t)}°</h1><p>${skyWord(now.c, now.g)}<br />Feels like ${r0(now.f)}°</p></div></header>
    <section class="wear"><h2>${look.title}</h2><div class="items">${look.items.map(([k, t]) => html`<div><${Icon} k=${k} /><span>${t}</span></div>`)}</div><p>${look.text}</p></section>
    <section><h2>${tempTitle(h.t, time)}</h2><div class="keys"><span style=${`color:${RED}`}>Temperature</span><span style=${`color:${BLUE}`}>Feels like</span></div><${Temp} v=${v} W=${W} /></section>
    <section class="mist"><h2>${windTitle(h.w, h.g, h.d, time)}</h2><p>Now ${r0(now.w)} km/h from the ${from(now.d)}. ${turn}</p><${Wind} v=${v} W=${W} /><p class="tiny">Arrows point where the wind blows. The line is wind, the grey area is gusts.</p></section>
    <section><h2>${rainTitle(h.r, h.p, time)}</h2><${Rain} v=${v} W=${W} />${out && html`<p>Best time to be outside: ${outDay === v.clock.date ? 'today' : fmt(outDay, { weekday: 'long' })}, ${hh(out.i)} to ${hh(out.i + 2)}${out.wet ? ', but expect rain' : ''}.</p>`}</section>
    <section class="sun"><h2>Sun</h2><${Arc} v=${v} W=${W} /><div class="keys"><span>Sun strength</span></div><${Shine} v=${v} W=${W} /><div class="facts">${sunFacts(v).map(([a, b]) => html`<${Fact} big=${a}>${b}<//>`)}</div></section>
    <section class="deep"><h2>Good to know</h2><div class="facts">${goodFacts(v).map(([a, b]) => html`<${Fact} big=${a}>${b}<//>`)}</div></section>
    <section><h2>Next 7 days</h2><div class="days">${v.days.map((d, i) => html`<div><b>${i ? wd(d.date) : 'Today'}</b><span>${r0(d.lo)}°</span><i><i style=${`left:${pct(d.lo)}%;right:${100 - pct(d.hi)}%`}></i></i><b>${r0(d.hi)}°</b><span>${ok(d.r) ? d.r.toFixed(1) : '–'} mm</span><span>${ok(d.sun) ? r0(d.sun / 3600) : '–'} h</span></div>`)}</div><p class="tiny">Low and high, rain, hours of sun</p>${children}</section>
  </main>`;
}
