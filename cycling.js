// The Cycling page: how long you can ride today and on the next two days.
import { html } from './vendor/preact-htm.js';
import { Txt, useWidth, fmt } from './valley.js';
import { from as windFrom } from './weather.js';
import { RIDE, hhmm, length } from './ride.js';

const INK = '#16303A', SOFT = '#4B626B', RED = '#A33B26', GO = '#0B7A5B', OFF = '#DCE4E6', r0 = v => String(Math.round(v) + 0).replace('-', '−');

// sky top, sky bottom, far hills, near hills, fields, front, road, puddles
const LOOKS = { wet: ['#8FAAB6', '#DCE6E8', '#7C9C9F', '#3F6A68', '#5E7F62', '#4E6F56', '#3E4F58', '#B9D2DB'], dry: ['#86C3E4', '#E4F2F6', '#8DB7A6', '#4B8468', '#8DB45F', '#76A04E', '#8A9094'], night: ['#0B1C2C', '#35566B', '#2A4552', '#1C3640', '#20382F', '#182D27', '#0F1D25', '#5F8193'] };
function Road({ v }) {
  const [a, b, far, near, field, front, road, water] = LOOKS[v.night ? 'night' : v.wet ? 'wet' : 'dry'];
  return html`<svg class="scene" viewBox="0 0 390 300" preserveAspectRatio="xMidYMax slice" role="img" aria-label=${`${v.wet ? 'Wet' : 'Dry'} road through the hills`}>
    <defs><linearGradient id="roadsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color=${a} /><stop offset="1" stop-color=${b} /></linearGradient></defs>
    <rect x="-200" y="-100" width="790" height="400" fill="url(#roadsky)" />${!v.night && !v.wet && html`<circle cx="338" cy="150" r="22" fill="#FFD25E" />`}
    <path d="M-200 230L0 206C50 178 100 190 160 170C230 148 310 176 390 160L590 140V300H-200Z" fill=${far} /><path d="M-200 220L0 214C70 196 130 214 200 204C270 194 320 180 390 190L590 200V300H-200Z" fill=${near} />
    <path d="M-200 226H0C120 214 270 216 390 220H590V300H-200Z" fill=${field} /><path d="M-200 270L0 258C90 236 150 232 210 222L390 236L590 250V300H-200Z" fill=${front} />
    <path d="M214 219C190 228 300 236 262 252C236 264 150 276 110 300H330C330 280 352 262 330 246C312 234 206 228 222 219Z" fill=${road} /><path d="M284 241C292 248 284 254 272 261M258 269C246 277 236 285 228 300" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="9 8" opacity=${v.night ? 0.6 : 1} />
    ${v.wet && html`<path d="M296 262C312 260 326 263 322 268C312 272 290 268 296 262ZM168 284C186 279 212 283 204 290C190 296 158 292 168 284ZM286 289C300 286 318 289 312 295C298 299 278 295 286 289Z" fill=${water} />`}
  </svg>`;
}

// Both arrows start in the centre and point where the wind blows to. The ring is the limit: 20 km/h for wind, 40 for gusts.
function Ring({ x }) {
  const reach = (v, limit) => Math.max(10, Math.min(v / limit, 1.6) * 26), n = reach(x.w, RIDE.wind), m = reach(x.g, RIDE.gust);
  return html`<svg width="92" height="92" viewBox="-45 -45 90 90" role="img" aria-label=${`Wind ${r0(x.w)} km/h from the ${windFrom(x.d)}, gusts ${r0(x.g)}. ${x.calm ? 'Within' : 'Over'} your limits.`} style="display:block">
    <circle r="26" fill="#fff" stroke=${INK} stroke-width="2" />${Number.isFinite(x.d) && html`<g transform=${`rotate(${(x.d + 180) % 360})`}><path d=${`M-2.6 0V${8 - n}H-7L0 ${-n}L7 ${8 - n}H2.6V0Z`} fill="#2467B3" /><path d=${`M0 0V${-m}M-4.5 ${5 - m}L0 ${-m}L4.5 ${5 - m}`} fill="none" stroke=${INK} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></g>`}
  </svg>`;
}

const temps = l => { const t = l.map(x => x.t), lo = Math.min(...t), hi = Math.max(...t); return hi <= 6 ? `up to ${hi.toFixed(1).replace('-', '−')}°` : r0(lo) === r0(hi) ? `${r0(hi)}°` : `${r0(lo)} to ${r0(hi)}°`; };
const winds = (l, good) => { const w = Math.max(...l.map(x => x.w)), g = Math.max(...l.map(x => x.g)); return good ? `up to ${r0(w)} km/h` : w >= RIDE.wind ? `${r0(w)} km/h` : `gusts ${r0(g)}`; };
const ROWS = [['Road', 'dry', (l, good, start) => (!good ? 'Wet' : l[0].h > start ? `Dry from ${hhmm(l[0].h)}` : 'Dry')], ['Temp', 'warm', temps], ['Wind', 'calm', winds]];
const HILLS = ['Hills', 'high', l => temps(l.map(x => ({ t: x.hill })))];
function Strip({ d, W }) {
  const L = 50, X = t => L + ((t - d.start) / (d.set - d.start)) * (W - L), wide = s => s.length * 7.1, top = d.best ? 29 : 0, rows = d.hours.every(x => Number.isFinite(x.hill)) ? [...ROWS, HILLS] : ROWS, H = top + rows.length * 29, b = d.best;
  const ride = b && (wide(length(b.q)) + 8 < X(b.to) - X(b.from) ? (wide(`${hhmm(b.from)} to ${hhmm(b.to)}`) + 8 < X(b.to) - X(b.from) ? `${hhmm(b.from)} to ${hhmm(b.to)}` : length(b.q)) : '');
  const now = d.name === 'Today' && d.start > d.rise, ticks = Array.from({ length: 7 }, (_, i) => (i + 1) * 3).filter(h => X(h) > L + 52 && X(h) < W - 52).filter((h, i, all) => all.length < 2 || X(all[1]) - X(all[0]) > 26 || i % 2 === 0);
  return html`<svg width=${W} height=${H + 22} viewBox=${`0 0 ${W} ${H + 22}`} role="img" aria-label="Road, temperature and wind until sunset, and the temperature on the hills. Green hours meet your rule." style="display:block;overflow:visible">
    ${b && html`<${Txt} x="0" y="18" size="14" a="start" w="700" fill=${INK}>Ride<//><rect x=${X(b.from)} y="0" width=${X(b.to) - X(b.from)} height="25" rx="5" fill=${INK} />${ride && html`<${Txt} x=${(X(b.from) + X(b.to)) / 2} y="17" w="700" fill="#fff">${ride}<//>`}`}
    ${rows.map(([name, key, say], k) => { const y = top + k * 29, runs = [];
      for (const x of d.hours) { const l = runs.at(-1); if (l && l[0][key] === x[key]) l.push(x); else runs.push([x]); }
      return html`<${Txt} x="0" y=${y + 18} size="14" a="start" w="600" fill=${INK}>${name}<//>${runs.map(l => { const good = l[0][key], x0 = X(Math.max(l[0].h, d.start)), w = Math.max(1, X(Math.min(l.at(-1).h + 1, d.set)) - x0 - 2);
        const full = l.some(x => !Number.isFinite(x.t) || !Number.isFinite(x.w) || !Number.isFinite(x.g)) ? '–' : say(l, good, d.start), text = [full, full.replace(/ from.*/, ''), full.replace(/up to | km\/h/g, '')].find(s => wide(s) + 4 <= w);
        return html`<rect x=${x0} y=${y} width=${w} height="25" rx=${Math.min(5, w / 2)} fill=${good ? GO : OFF} />${text && html`<${Txt} x=${x0 + w / 2} y=${y + 17} w="600" fill=${good ? '#fff' : '#3A4D57'}>${text}<//>`}`; })}`; })}
    <${Txt} x=${L} y=${H + 16} a="start" w=${now ? 700 : 400} fill=${now ? INK : SOFT}>${now ? 'Now' : hhmm(d.rise)}<//><${Txt} x=${W} y=${H + 16} a="end">${hhmm(d.set)}<//>
    ${ticks.map(h => html`<${Txt} x=${X(h)} y=${H + 16}>${String(h).padStart(2, '0')}<//>`)}
  </svg>`;
}

// Ride length by temperature, with each day's warmest hour.
function Scale({ days, W }) {
  const X = t => (t / 22) * W, Y = q => 124 - (q / 17) * 62, marks = days.filter(d => d.top).map(d => [fmt(d.date, { weekday: 'short' }), d.top.t]).sort((a, b) => a[1] - b[1]);
  const at = t => Math.min(Math.max(X(t), 6), W - 20), xs = []; for (const [, t] of marks) xs.push(Math.max(at(t), 20, (xs.at(-1) ?? -99) + 46));
  xs.forEach((x, i) => { xs[i] = Math.min(x, W - 20 - 46 * (xs.length - 1 - i)); });
  const steps = Array.from({ length: 13 }, (_, k) => `H${X(6 + k)}V${Y(5 + k)}`).join('');
  return html`<svg width=${W} height="164" viewBox=${`0 0 ${W} 164`} role="img" aria-label="Ride length grows from 1 hour above 5 degrees to all day above 18 degrees" style="display:block;overflow:visible">
    <path d=${`M${X(5)} 124V${Y(4)}${steps}V48H${W}V124Z`} fill=${GO} /><rect x="0" y="119" width=${X(5) - 2} height="5" fill="#B9C6CB" />
    ${[[0, 'No ride'], [5, '1 h'], [10, '2 h 15'], [15, '3 h 30']].map(([t, s]) => html`<${Txt} x=${X(t)} y="142" a=${t ? 'middle' : 'start'}>${t}°<//><${Txt} x=${X(t)} y="160" a=${t ? 'middle' : 'start'} w="700" fill=${INK}>${s}<//>`)}
    <${Txt} x=${W} y="142" a="end">over 18°<//><${Txt} x=${W} y="160" a="end" w="700" fill=${INK}>All day<//>
    ${marks.map(([n, t], i) => html`<path d=${`M${xs[i]} 36L${at(t)} 46V124`} fill="none" stroke=${RED} stroke-width="2" /><circle cx=${at(t)} cy="124" r="5" fill=${RED} stroke="#fff" stroke-width="2" /><${Txt} x=${xs[i]} y="14" size="14" w="700" fill=${RED}>${n}<//><${Txt} x=${xs[i]} y="30" w="600" fill=${RED}>${t.toFixed(1).replace('-', '−')}°<//>`)}
  </svg>`;
}

// The valley's course from Heidelberg (left) to Neckarsteinach (right), with an arrow the way to ride.
const COURSE = [[8, 24], [37, 24], [58, 42], [83, 33]];
function Valley({ way }) {
  const head = ([x, y], [px, py]) => `translate(${x} ${y}) rotate(${(Math.atan2(y - py, x - px) * 180) / Math.PI})`, tips = [[COURSE[3], COURSE[2], 'into'], [COURSE[0], COURSE[1], 'out']].filter(t => way === t[2] || way === 'both');
  return html`<svg width="92" height="62" viewBox="0 0 92 62" aria-hidden="true" style="display:block;flex:none;overflow:visible"><path d=${`M${COURSE.map(p => p.join(' ')).join('L')}`} fill="none" stroke=${way ? GO : '#8FA3AB'} stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
    ${tips.map(([p, q]) => html`<path transform=${head(p, q)} d="M9 0L-5 -9V9Z" fill=${GO} />`)}<${Txt} x="0" y="11" size="12" a="start">Heidelberg<//><${Txt} x="92" y="60" size="12" a="end">Odenwald<//></svg>`;
}

export function Cycling({ v, children }) {
  const W = useWidth() - 32, { clock } = v;
  return html`<main class="valley cycling">
    <header class=${v.night ? 'night' : ''}><${Road} v=${v} /><div class="hero"><div>Road cycling, ${fmt(clock.date, { weekday: 'long' })} ${hhmm(clock.hour + clock.minute / 60)}</div><h1>${v.title}</h1><p>${v.sub}</p></div></header>
    ${v.days.map((d, i) => html`<section key=${d.date} class=${i === 1 ? 'mist' : ''}><div class="ride"><div><div><strong>${d.name}</strong> <span class="tiny">${fmt(d.date, { day: 'numeric', month: 'long' })}</span></div>
      <h2 class=${d.best ? 'yes' : ''}>${d.best ? (d.best.allDay ? 'All day' : length(d.best.q)) : 'No ride'}</h2><p>${d.why}</p></div>
      ${d.wind && html`<div class="ring"><${Ring} x=${d.wind} /><strong>${r0(d.wind.w)} km/h</strong><span>Gusts ${r0(d.wind.g)}</span><span>at ${hhmm(d.wind.h)}</span></div>`}</div>
      ${!d.over && html`<${Strip} d=${d} W=${W} />`}${d.valley && html`<div class="neckar"><div><strong>${d.valley.title}</strong><span>${d.valley.text}</span></div><${Valley} way=${d.valley.way} /></div>`}</section>`)}
    <section class="mist"><h2>Each extra degree adds 15 min</h2><${Scale} days=${v.days} W=${W} /><p class="tiny">Red lines are each day’s warmest daylight hour. The ride length uses the average temperature on the way.</p>
      <p class="tiny">In the ring, the thick arrow is wind (limit 20 km/h) and the thin one is gusts (limit 40 km/h). An arrow past the ring is too strong. Any rain in the 12 hours before counts as a wet road.</p>
      <p class="tiny">Hills shows the temperature at 450 m. At 5° or less the ride still counts, but stay in the valley. Neckar valley means Heidelberg to Neckarsteinach. The forecast does not see the valley’s own wind, which can blow out of the valley on clear mornings.</p>${children}</section>
  </main>`;
}
