import { html, render, useState, useEffect, useMemo, useRef } from './vendor/preact-htm.js';
import { KEYS, NAMES, DEFAULTS, LAUNCH_DIR, judge, judgeDay, strength, compass, windDir, angleOff } from './rules.js';
import { load, cached, upcoming, nowInBerlin } from './forecast.js';
import { WindMap, windAt, windColor, SKY, css } from './windmap.js';
import { XY } from './terrain.js';
import { loadWeather, cachedWeather, view as weatherView } from './weather.js';
import { Valley } from './valley.js';
import { rideView } from './ride.js';
import { Cycling } from './cycling.js';

const WORDS = ['No', 'Maybe', 'Go'];
const ICONS = ['M4 4L12 12M12 4L4 12', 'M2 9C4 5 6 5 8 8C10 11 12 11 14 7', 'M3 8.5L6.5 12L13 4.5'];
const HOUR = 3600e3;
const Mark = ({ level, size = 12 }) => html`<svg width=${size} height=${size} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[level]} /></svg>`;
const Dot = ({ level }) => html`<span class=${`dot l${level}`} role="img" aria-label=${WORDS[level]}><${Mark} level=${level} /></span>`;
const Pill = ({ on, pick, children }) => html`<button class="pill" aria-pressed=${!!on} onClick=${pick}>${children}</button>`;
const fmt = (date, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(`${date}T12:00Z`));
const short = d => fmt(d, { weekday: 'short' }), long = d => fmt(d, { weekday: 'long' }), dm = d => fmt(d, { day: 'numeric', month: 'short' });
const span = w => `${w[0]} to ${w[1]} h`;

const store = {
  read(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: keep going without saving */ } },
};
const copy = o => JSON.parse(JSON.stringify(o));
function savedLimits() {
  const L = copy(DEFAULTS), s = store.read('limits-v1', {});
  for (const k of KEYS) for (const f in L[k]) if (Number.isFinite(s?.[k]?.[f])) L[k][f] = s[k][f];
  return L;
}
const readRoute = () => { const [view = 'weather', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean); return { view, rest }; };

function Week({ days, verdicts, limits, open, setOpen }) {
  const find = (ks, level) => ks.flatMap(k => days.map((d, i) => ({ k, i, d, v: verdicts[k][i] }))).filter(x => x.v.level === level)
    .sort((a, b) => (level === 2 ? a.i - b.i : b.v.length * 10 - b.v.reasons.length - (a.v.length * 10 - a.v.reasons.length)))[0];
  const go = find(['OE', 'KS'], 2), maybe = find(['OE', 'KS'], 1), gh = find(['GH'], 2) || find(['GH'], 1);
  return html`<div class="stack"><div class="soft">Heidelberg, next 7 days</div>
    <h1>${go ? `Fly ${NAMES[go.k]} on ${long(go.d.date)}` : maybe ? html`No clear launch day.<br />Watch ${long(maybe.d.date)}.` : 'No launch days this week'}</h1>
    <div>${gh ? `${gh.v.level === 2 ? 'Best ground handling:' : 'Ground handling: maybe'} ${long(gh.d.date)}, ${span(gh.v.window)}.` : 'No ground handling window this week.'}</div></div>
    <div class="week"><div></div><div class="head">Ölberg<span>Schriesheim</span></div><div class="head">Königstuhl<span>Heidelberg</span></div><div class="head">Ground<span>handling</span></div>
    ${days.map((d, i) => html`<button class="day" data-date=${d.date} aria-expanded=${open === d.date} aria-controls=${`map-${d.date}`} aria-label=${`Wind map for ${long(d.date)}`} onClick=${() => setOpen(open === d.date ? '' : d.date)}>${short(d.date)}<span>${dm(d.date)}</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${open === d.date ? 'M3 10.5L8 5.5L13 10.5' : 'M3 5.5L8 10.5L13 5.5'} /></svg></button>${KEYS.map(k => {
      const v = verdicts[k][i], sub = v.level === 2 ? span(v.window) : v.reasons[0];
      return html`<button class=${`cell l${v.level}`} aria-label=${`${NAMES[k]}, ${long(d.date)}: ${WORDS[v.level]}, ${sub}`} onClick=${() => { location.hash = `#/day/${k}/${d.date}`; }}><b><${Dial} k=${k} h=${d.spots[k][d.hours.indexOf(v.best)]} L=${limits[k]} size=${36} />${WORDS[v.level]}</b><span>${sub}</span></button>`;
    })}${open === d.date && html`<${DayMap} key=${d.date} day=${d} best=${Object.fromEntries(KEYS.map(k => [k, verdicts[k][i]]))} limits=${limits} />`}`)}</div>
    <div class="small">At the best hour, the thick blue arrow is wind and the thin dark one is gusts, pointing where the wind blows. Past the ring means over your limit. Green is the allowed direction, amber is Maybe.</div>
    <div class="small">Tap a date for its wind map, or a verdict for the details. Full daylight hours only. Go needs two good hours in a row. This helps you plan; the decision at launch stays yours.</div>`;
}

// Wind dial. Both arrows start in the centre and point where the wind blows to: thick blue is wind, thin dark is gusts.
// The ring is the pilot's limit for each, so an arrow that passes it is too strong. Green is the allowed direction, amber counts as Maybe;
// both are drawn on the downwind side, where a good arrow ends up. The ground handling field takes wind from any side.
const arc = (c, t) => { const p = a => [20 * Math.sin(a * Math.PI / 180), -20 * Math.cos(a * Math.PI / 180)].map(x => x.toFixed(1)).join(' '); return `M0 0L${p(c - t)}A20 20 0 0 1 ${p(c + t)}Z`; };
function Dial({ k, h, L, size, label }) {
  const dir = h ? windDir(h) : null, ok = Number.isFinite(dir);
  const reach = (v, limit) => Math.max(9, Math.min(1.4, v / limit) * 20);
  const wind = n => `M-2.6 0V${8 - n}H-7L0 ${-n}L7 ${8 - n}H2.6V0Z`, gust = n => `M0 0V${-n}M-4 ${4.5 - n}L0 ${-n}L4 ${4.5 - n}`;
  return html`<svg class="dialsvg" width=${size} height=${size} viewBox="-26 -26 52 52" fill="none" role=${label ? 'img' : null} aria-label=${label} aria-hidden=${label ? null : 'true'}>
    <circle r="20" fill=${k === 'GH' ? '#8FD0B8' : '#fff'} />
    ${k !== 'GH' && html`<path d=${arc(LAUNCH_DIR[k] + 180, L.tol + 15)} fill="#FFD778" /><path d=${arc(LAUNCH_DIR[k] + 180, L.tol)} fill="#5DB897" />`}
    <circle r="20" stroke="#14252E" stroke-width="2" />
    ${ok && html`<g transform=${`rotate(${dir + 180})`}>
      ${Number.isFinite(h.w) && html`<path d=${wind(reach(h.w, L.wind))} fill="#2467B3" />`}
      ${Number.isFinite(h.g) && html`<path d=${gust(reach(h.g, L.gust))} stroke="#14252E" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />`}
    </g>`}
  </svg>`;
}
function WindNote({ k, h, hour, L }) {
  const dir = windDir(h), s = strength(k, h, L);
  if (!Number.isFinite(dir) || s === null) return null;
  const over = [h.w > L.wind && 'wind', h.g > L.gust && 'gusts', k !== 'GH' && h.aw > L.aloft && 'wind aloft'].filter(Boolean);
  const off = k === 'GH' ? 0 : angleOff(dir, LAUNCH_DIR[k]);
  return html`<div class="dial"><${Dial} k=${k} h=${h} L=${L} size=${112} label=${`Wind from ${compass(dir)}, ${dir} degrees, ${s > 1 ? 'over' : 'within'} your limits`} />
    <div class="stack"><strong>Wind from ${compass(dir)} at ${hour}:00</strong><div>${k === 'GH' ? 'Any side can work. You want it soft and steady.' : off <= L.tol ? 'Straight up the launch.' : off <= L.tol + 15 ? 'Slightly cross. Expect turbulence in the clearing.' : 'Crosswind. Rotor is likely in the launch clearing.'}</div><div>${over.length ? `Over your limit: ${over.join(', ')}.` : 'Strength is within your limits.'}</div></div></div>`;
}

function Day({ k, days, index, verdicts, limits }) {
  const [chosen, setChosen] = useState(null);
  const d = days[index], v = verdicts[k][index], list = d.spots[k];
  const pick = chosen ?? v.best ?? d.hours.at(-1);
  const i = d.hours.indexOf(pick), j = v.all[i];
  const title = v.level ? `${WORDS[v.level]}, ${span(v.window)}` : k === 'GH' ? 'Not a day for it' : 'Do not launch';
  const why = v.level === 2 ? 'Every check passes in this window.' : `${v.level ? 'Borderline' : 'Because of'}: ${v.reasons.slice(0, 3).join(', ').toLowerCase()}.`;
  const move = n => { location.replace(`#/day/${k}/${days[(index + n + days.length) % days.length].date}`); };
  const Arrow = ({ n, label, path }) => html`<button class="icon" aria-label=${label} onClick=${() => move(n)}><svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d=${path} /></svg></button>`;
  return html`<div class="row"><a href="#/week" style="font-weight:600;text-decoration:none;padding:12px 16px 12px 0">Back to week</a><div class="row"><${Arrow} n=${-1} label="Previous day" path="M10 3L5 8L10 13" /><${Arrow} n=${1} label="Next day" path="M6 3L11 8L6 13" /></div></div>
    <div class=${`verdict l${v.level}`}><strong>${NAMES[k]}, ${long(d.date)} ${dm(d.date)}</strong><h1 class="big"><${Mark} level=${v.level} size=${24} />${title}</h1><div>${why}</div></div>
    <div class="hours">${d.hours.map((h, n) => html`<button class=${h < d.from ? 'past' : ''} aria-pressed=${h === pick} aria-label=${`${h}:00, ${WORDS[v.all[n].level]}, wind ${list[n].w}, gusts ${list[n].g}`} onClick=${() => setChosen(h)}>
      <b>${h}</b><${Dot} level=${v.all[n].level} /><svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2V13M4 9L8 14L12 9" transform=${`rotate(${windDir(list[n]) ?? 0} 8 8)`} fill="none" stroke="#14252E" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg><strong>${list[n].w ?? '?'}</strong><span class="soft">${list[n].g ?? '?'}</span></button>`)}</div>
    <div class="small">Opens at the best hour. Bold is wind, grey is gusts, both in km/h.</div>
    <${WindNote} k=${k} h=${list[i]} hour=${pick} L=${limits[k]} />
    <div class="checks">${j.checks.map(c => html`<div><${Dot} level=${c[1]} /><b>${c[0]}</b><span>${c[2]}</span></div>`)}</div>
    <button class="btn" onClick=${() => { location.hash = `#/limits/${k}`; }}>Change my limits</button>`;
}


// Opens under a date in the week. Shows wind, gusts or cloud base for that day.
function DayMap({ day, best, limits }) {
  // Start with the spot that has the best verdict; launches win a tie.
  const top = KEYS.reduce((a, k) => (best[k].level > best[a].level ? k : a), 'OE'), [focus, setFocus] = useState(top);
  const hour = best[focus].best ?? day.hours.at(-1), box = useRef();
  const [layer, setLayer] = useState('wind'), [level, setLevel] = useState(1);
  const i = day.hours.indexOf(hour);
  useEffect(() => {
    // Bring the pressed date to the top so the map is in view.
    box.current.previousElementSibling?.parentElement.querySelector(`[data-date="${day.date}"]`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);
  const spots = KEYS.map(k => {
    const h = day.spots[k][i], j = judge(k, h, limits[k]), bad = j.checks.find(c => c[1] === j.level), a = windAt(day, i, level, k);
    const tag = layer === 'base' ? (h.base === null ? 'No data' : h.base >= 1500 ? 'No low cloud' : `Cloud at ${h.base} m`) : layer === 'gust' ? `Gusts ${h.g ?? '?'} km/h` : level === 0 ? `${h.w ?? '?'} km/h ${h.d === null ? '' : compass(h.d)}` : `${a.speed} km/h ${compass(a.dir)}`;
    return { k, level: j.level, why: j.level === 2 ? 'All checks pass' : `${bad[0]}: ${bad[2]}`, tag };
  });
  const mark = ({ k, level }) => html`<g transform=${`translate(${XY[k]})`}><circle r="12" fill=${['#E1E8EB', '#FFC845', '#0B7A5B'][level]} stroke="#14252E" stroke-width="2" /><path transform="translate(-8 -8)" d=${ICONS[level]} stroke=${level === 2 ? '#fff' : '#14252E'} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></g>`;
  const pct = (v, of) => `${(v / of) * 100}%`;
  const at = { OE: `left:${pct(XY.OE[0] + 18, 358)};top:${pct(XY.OE[1] - 17, 400)}`, KS: `right:${pct(358 - XY.KS[0] + 18, 358)};top:${pct(XY.KS[1] - 10, 400)}`, GH: `left:${pct(XY.GH[0] + 18, 358)};top:${pct(XY.GH[1] - 40, 400)}` };
  const legend = layer === 'base' ? [['In cloud', [250, 252, 253]], ['Under 370 m', SKY[0][1]], ['to 590 m', SKY[1][1]], ['to 690 m', SKY[2][1]], ['Higher', SKY[3][1]]] : [0, 10, 20, 30, 45, 65].map(v => [v === 65 ? '65 km/h' : v, windColor(v)]);
  return html`<section class="daymap" id=${`map-${day.date}`} ref=${box} aria-label=${`Wind map for ${long(day.date)}`}>
    <div class="seg">${[['wind', 'Wind'], ['gust', 'Gusts'], ['base', 'Cloud base']].map(([k, n]) => html`<${Pill} on=${layer === k} pick=${() => setLayer(k)}>${n}<//>`)}</div>
    <${WindMap} day=${day} i=${i} layer=${layer} level=${level} marks=${spots.map(mark)}>
      ${spots.map(s => html`<div class="chip" style=${at[s.k]}><strong>${NAMES[s.k]}</strong><br />${s.tag}</div>`)}
      ${layer === 'wind' && html`<div class="heights">${[['1000 m', 3], ['750 m', 2], ['500 m', 1], ['Ground', 0]].map(([n, l]) => html`<${Pill} on=${level === l} pick=${() => setLevel(l)}>${n}<//>`)}</div>`}
    <//>
    <div class="legend">${legend.map(([t, c]) => html`<div style=${`background:${css(c)};color:${c[0] + c[1] + c[2] < 400 ? '#fff' : '#14252E'}`}>${t}</div>`)}</div>
    <div class="stack"><strong>Best hour for</strong><div class="seg">${KEYS.map(k => html`<${Pill} on=${focus === k} pick=${() => setFocus(k)}>${k === 'GH' ? 'Ground' : NAMES[k]}<br />${best[k].best === null ? 'Over' : `${best[k].best}:00`}<//>`)}</div></div>
    <div class="spots">${spots.map(s => html`<div><${Dot} level=${s.level} /><b>${s.k === 'GH' ? 'Ground' : NAMES[s.k]}</b><span>${s.why}</span></div>`)}</div>
    <div class="small">The forecast grid is too coarse to see wind inside the Neckar valley.</div></section>`;
}

const Slider = ({ name, value, min, max, step = 1, show, note, set }) => html`<label class="slider"><span class="row"><span>${name}</span><output>${show}</output></span><input type="range" min=${min} max=${max} step=${step} value=${value} onInput=${e => set(+e.target.value)} />${note && html`<span class="small">${note}</span>`}</label>`;

const LISTS = {
  OE: { place: 'Schriesheim', station: ['https://holfuy.com/en/weather/524', 'Open the Ölberg wind station'], window: 'Launch wind should come from 240° to 290°.',
    warn: ['Stay below 700 m near launch', 'Safety zone from 700 to 1100 m between Strahlenburg and Schauenburg. Never enter it.'],
    todo: [['briefing', 'Briefing done', 'Carry the signed confirmation'], ['tower', 'Mannheim Tower informed', html`Before flying starts: <a href="tel:+496214193920">0621 41939-20</a>`], ['member', 'Club member at launch', 'Needed for a guest’s first flight of the day'], ['log', 'Flight logbook entry', 'Before every flight'], ['igc', 'Tracker recording', 'IGC track with altitude is mandatory'], ['kit', 'Tree rescue kit', 'Sling, carabiner, cord and whistle in reach']] },
  KS: { place: 'Heidelberg', station: ['https://kurpfaelzer-gleitschirmflieger.de/?p=wetter', 'Open the Königstuhl wind station'], window: 'The clearing often makes the wind look better than it is.',
    warn: ['Cross the Neckar only with 50 m in hand', 'Below 50 m over the Boschwiese, land there.'],
    todo: [['briefing', 'Briefing and tree rescue course done', 'Required before your first flight here'], ['rail', 'Bergbahn informed', html`Before flying starts: <a href="tel:+49622122796">06221 22796</a>`], ['member', 'Club member at launch', 'Guests only fly with a member present'], ['log', 'Flight registered', 'A member enters you in the digital logbook'], ['valley', 'Landing wind checked', 'No easterly wind from 10 km/h'], ['kit', 'Tree rescue kit and charged phone', 'Sling, carabiner, weighted cord and whistle in reach']] },
};
function Flight() {
  const today = nowInBerlin().date, [k, setK] = useState('OE'), S = LISTS[k];
  const [done, setDone] = useState(() => { const s = store.read('checklist-v1', null); return s?.date === today ? s.done : {}; });
  const toggle = id => { const n = { ...done, [id]: !done[id] }; setDone(n); store.write('checklist-v1', { date: today, done: n }); };
  return html`<h1>Flight day</h1><div class="seg">${['OE', 'KS'].map(x => html`<${Pill} on=${x === k} pick=${() => setK(x)}>${NAMES[x]}<//>`)}</div>
    <div class="dark"><strong>Check the live wind</strong><div>${S.window}</div><a class="btn" href=${S.station[0]} target="_blank" rel="noopener noreferrer">${S.station[1]}</a></div>
    <div class="verdict l1"><strong>${S.warn[0]}</strong><div>${S.warn[1]}</div></div>
    <div class="todo"><h2 style="margin-bottom:8px">Before you launch</h2>${S.todo.map(([id, t, n]) => html`<label key=${k + id}><input type="checkbox" checked=${!!done[k + id]} onChange=${() => toggle(k + id)} /><span><b>${t}</b><span>${n}</span></span></label>`)}</div>
    <div class="small">From the club rules, read in December 2026. Ticks reset every day. Emergency: <a href="tel:112">112</a></div>`;
}

function Limits({ k, days, verdicts, limits, setLimits, reset }) {
  const L = limits[k], G = k === 'GH', S = (name, f, min, max, note, show = v => `${v} km/h`, step = 1) => html`<${Slider} key=${k + f} name=${name} value=${L[f]} min=${min} max=${max} step=${step} show=${show(L[f])} note=${note} set=${v => setLimits(k, { [f]: v })} />`;
  return html`<h1>My limits</h1><div>Set these to your licence, wing and experience. They are saved on this device and used on every screen.</div>
    <div class="seg">${KEYS.map(x => html`<${Pill} on=${x === k} pick=${() => location.replace(`#/limits/${x}`)}>${x === 'GH' ? 'Ground' : NAMES[x]}<//>`)}</div>
    <div class="preview">${days.map((d, i) => html`<div>${short(d.date)}<span class=${`sq l${verdicts[k][i].level}`} role="img" aria-label=${WORDS[verdicts[k][i].level]}><${Mark} level=${verdicts[k][i].level} size=${16} /></span></div>`)}</div>
    ${S('Highest wind', 'wind', 8, 30, `Up to ${G ? 4 : 5} km/h over counts as Maybe.`)}
    ${S('Highest gusts', 'gust', 10, 40, `Up to ${G ? 5 : 7} km/h over counts as Maybe.`)}
    ${G ? S('Gusts above the wind', 'spread', 2, 15, 'Small means smooth, laminar air. Up to 4 km/h over counts as Maybe.')
      : html`${S('Wind aloft', 'aloft', 10, 40, 'At about 550 m. Up to 8 km/h over counts as Maybe.')}${S('Wind direction', 'tol', 5, 40, `Either side of ${LAUNCH_DIR[k]}°. A further 15° counts as Maybe.`, v => `± ${v}°`)}`}
    ${k === 'KS' && html`${S('Easterly valley wind', 'east', 4, 20, 'No from here. Maybe from half of it.')}${S('Glide of your wing', 'glide', 6, 10, 'For the landing check.', v => `${v} to 1`, 0.5)}`}
    <button class="btn" onClick=${() => reset(k)}>Reset ${G ? 'ground handling' : NAMES[k]} to the starting values</button>
    <div class="small">Forecast: Open-Meteo (CC BY 4.0), DWD ICON model. River: © OpenStreetMap contributors. Terrain: Mapzen terrain tiles.</div>`;
}

// Screens inside the Paragliding tab.
const FLYING = [['week', 'Week'], ['flight', 'Flight day'], ['limits', 'Limits']];
function App() {
  const [route, setRoute] = useState(readRoute), [data, setData] = useState(cached), [weather, setWeather] = useState(cachedWeather), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [limits, saveLimits] = useState(savedLimits), [clock, setClock] = useState(nowInBerlin), [open, setOpen] = useState('');
  const update = async () => {
    setBusy(true);
    // The two forecasts load side by side; one failing does not hold back the other.
    const [fly, sky] = await Promise.allSettled([load(), loadWeather()]);
    if (fly.value) setData(fly.value); if (sky.value) setWeather(sky.value);
    setError(fly.value && sky.value ? '' : navigator.onLine ? 'The forecast could not be loaded.' : 'You are offline.');
    setClock(nowInBerlin());
    setBusy(false);
  };
  useEffect(() => {
    const go = () => { setRoute(readRoute()); scrollTo(0, 0); };
    const wake = () => { if (document.hidden) return; setClock(nowInBerlin()); if (cachedWeather()?.hill === undefined || Date.now() - Math.min(cached()?.fetched ?? 0, cachedWeather()?.fetched ?? 0) > HOUR) update(); };
    addEventListener('hashchange', go); addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
    const t = setInterval(wake, 10 * 60e3), tick = setInterval(() => { if (!document.hidden) setClock(nowInBerlin()); }, 60e3); wake();
    return () => { removeEventListener('hashchange', go); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); clearInterval(t); clearInterval(tick); };
  }, []);
  const setLimits = (k, o) => saveLimits(old => { const n = { ...old, [k]: { ...old[k], ...o } }; store.write('limits-v1', n); return n; });
  const days = useMemo(() => { try { return data ? upcoming(data, clock) : []; } catch { return []; } }, [data, clock.date, clock.hour]);
  const verdicts = useMemo(() => Object.fromEntries(KEYS.map(k => [k, days.map(d => judgeDay(k, d.spots[k], d.hours, limits[k], d.from))])), [days, limits]);
  const now = useMemo(() => { try { return weatherView(weather, clock); } catch { return null; } }, [weather, clock]);
  const ride = useMemo(() => { try { return rideView(weather, clock); } catch { return null; } }, [weather, clock]);
  const { view, rest } = route, common = { days, verdicts, limits, setLimits }, flying = view === 'day' || FLYING.some(t => t[0] === view);
  const from = (flying ? data : weather)?.fetched, age = from ? (Date.now() - from) / HOUR : 0, stamp = from && new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(from);
  const notice = html`<div class=${`notice ${age > 6 ? 'warn' : ''}`} role="status"><span>${error && `${error} `}${age > 6 ? 'Old forecast, from' : 'Forecast from'} ${stamp}</span><button style="font-weight:600;min-height:44px;text-decoration:underline" disabled=${busy} onClick=${update}>${busy ? 'Updating' : 'Update'}</button></div>`;
  const empty = html`<h1>${busy ? 'Loading the forecast' : 'No forecast yet'}</h1><div>${busy ? 'This takes a few seconds.' : error || 'Try again when you are online.'}</div>${!busy && html`<button class="btn" onClick=${update}>Try again</button>`}`;
  const nav = html`<nav aria-label="Pages"><div><a href="#/weather" aria-current=${flying || view === 'cycling' ? null : 'page'}>Weather</a><a href="#/week" aria-current=${flying ? 'page' : null}>Paragliding</a><a href="#/cycling" aria-current=${view === 'cycling' ? 'page' : null}>Cycling</a></div></nav>`;
  if (view === 'cycling') return html`${ride ? html`<${Cycling} v=${ride}>${notice}<//>` : html`<main>${empty}</main>`}${nav}`;
  if (!flying) return html`${now ? html`<${Valley} v=${now}>${notice}<//>` : html`<main>${empty}</main>`}${nav}`;
  let screen;
  if (view === 'flight') screen = html`<${Flight} />`;
  else if (!days.length) screen = empty;
  else {
    if (view === 'limits') screen = html`<${Limits} ...${common} k=${KEYS.includes(rest[0]) ? rest[0] : 'OE'} reset=${k => setLimits(k, copy(DEFAULTS[k]))} />`;
    else if (view === 'day' && KEYS.includes(rest[0])) screen = html`<${Day} key=${rest.join()} ...${common} k=${rest[0]} index=${Math.max(0, days.findIndex(d => d.date === rest[1]))} />`;
    else screen = html`<${Week} ...${common} open=${open} setOpen=${setOpen} />`;
  }
  return html`<main>${view !== 'day' && html`<div class="seg" role="navigation" aria-label="Paragliding">${FLYING.map(([v, n]) => html`<a class="pill" href=${`#/${v}`} aria-current=${view === v ? 'page' : null}>${n}</a>`)}</div>`}
    ${screen}${days.length > 0 && view !== 'flight' && notice}</main>${nav}`;
}
document.getElementById('app').textContent = '';
render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* works without it, just not offline */ });
