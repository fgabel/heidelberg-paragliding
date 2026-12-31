// Road cycling rules: dry road, warm enough, not too windy, daylight. Times are hours of the day, so 14.25 is 14:15.
export const RIDE = { warm: 5, hills: 5, ice: 1, allDay: 18, wind: 20, gust: 40, dryHours: 12 };
const ok = Number.isFinite, RAIN = 0.1; // mm in an hour; the smallest amount the forecast reports
export const hhmm = t => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`;
export const length = q => [q >= 4 && `${Math.floor(q / 4)} h`, q % 4 && `${(q % 4) * 15} min`].filter(Boolean).join(' ');
const clockHour = s => +s.slice(11, 13) + +s.slice(14, 16) / 60, quarter = t => Math.ceil(t * 4 - 1e-9) / 4;
const weekday = date => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${date}T12:00Z`));

// Quarter hours of riding for an average temperature: 1 hour above 5°, 15 minutes more per full degree, no limit above 18°.
export const allowed = t => (!(t > RIDE.warm) ? 0 : t > RIDE.allDay ? Infinity : 4 + Math.floor(t - RIDE.warm + 1e-9));
export const windOk = (w, g) => ok(w) && ok(g) && w < RIDE.wind && g < RIDE.gust;

// Coldest hour on the hills during that part of the ride, at 450 m. Frost there in the 12 hours before means ice in the shade.
function hillCheck(on) {
  const t = on.map(x => x.hill);
  if (!t.length || !t.every(ok)) return { note: ' The hill temperature is missing, so check it before you climb.' };
  const min = Math.min(...t);
  return min > RIDE.hills ? { note: on.some(x => x.frost) ? ' Watch for ice in the shade up there.' : '' } : { cold: `${min.toFixed(1).replace('-', '−')}°` };
}

// The Neckar valley from Heidelberg to Neckarsteinach: direction of travel into the Odenwald and km, per stretch (river course from OpenStreetMap).
const NECKAR = [[89, 3.4], [132, 3.2], [71, 3.1]], KM = NECKAR.reduce((s, [, km]) => s + km, 0);
export const tailwindInto = (w, d) => NECKAR.reduce((s, [way, km]) => s + w * Math.cos(((d + 180 - way) * Math.PI) / 180) * km, 0) / KM;
// Into the Odenwald you are in the valley during the first hour, out of it during the last. Below 3 km/h it makes no difference.
// The hills are the other part of the loop. They must be above 5° as well, or the advice is to stay in the valley.
export function neckar(first, last, ride, on = []) {
  if (![first?.w, first?.d, last?.w, last?.d].every(ok)) return null;
  const into = tailwindInto(first.w, first.d), out = -tailwindInto(last.w, last.d), kmh = v => `about ${Math.round(v)} km/h`, at = x => `at ${hhmm(x.h)}`;
  if (Math.max(into, out) < 3 && ride) { const h = hillCheck(on); return h.cold ? { way: 'both', title: 'Stay in the Neckar valley', text: `Only ${h.cold} on the hills. Hardly any wind in the valley.` } : { way: null, title: 'Neckar valley: either way', text: `Hardly any tailwind in either direction.${h.note}` }; }
  if (Math.max(into, out) < 3) return { way: null, title: 'Neckar valley: either way', text: `Hardly any tailwind ${at(first)}.` };
  if (into >= 3 && out >= 3) return { way: 'both', title: 'Neckar valley: there and back', text: `The wind turns for you. Tailwind of ${kmh(into)} going in ${at(first)} and ${kmh(out)} coming out ${at(last)}.` };
  const way = into > out ? 'into' : 'out', hills = ride ? hillCheck(on.length > 1 ? (way === 'into' ? on.slice(1) : on.slice(0, -1)) : on) : null;
  if (hills?.cold) return { way: 'both', title: 'Stay in the Neckar valley', text: `Only ${hills.cold} on the hills. ${way === 'into' ? `Tailwind of ${kmh(into)} going in ${at(first)}, headwind coming back.` : `Headwind going in, tailwind of ${kmh(out)} coming back ${at(last)}.`}` };
  return { way, title: `Neckar valley: ${way === 'into' ? 'into' : 'out of'} the Odenwald`, text: !ride ? `Tailwind of ${kmh(Math.max(into, out))} ${at(first)}.`
    : way === 'into' ? `Tailwind of ${kmh(into)} ${at(first)}. Start in the valley and come home over the hills.${hills.note}` : `Tailwind of ${kmh(out)} ${at(last)}. Start over the hills and come home through the valley.${hills.note}` };
}

// One day. A forecast value for 14:00 holds until 15:00, except rain, which is the sum of the hour before.
export function judgeRide(data, date, now = null) {
  const b = data.time.indexOf(`${date}T00:00`), n = data.date.indexOf(date), { t, r, w, g, d, c } = data.h;
  if (b < 0 || n < 0) return null;
  const rise = clockHour(data.day.rise[n]), set = clockHour(data.day.set[n]), start = now === null ? rise : Math.max(rise, now);
  const rain = h => r[b + h], wetAt = h => !(ok(rain(h)) && rain(h) < RAIN); // unknown counts as wet
  const hours = Array.from({ length: 24 }, (_, h) => {
    let dry = !wetAt(h + 1); for (let k = 0; k < RIDE.dryHours; k++) if (wetAt(h - k)) dry = false;
    return { h, t: t[b + h], w: w[b + h], g: g[b + h], d: d[b + h], hill: data.hill?.[b + h], high: data.hill?.[b + h] > RIDE.hills, frost: (data.hill ?? []).slice(Math.max(0, b + h - 12), b + h + 1).some(x => ok(x) && x <= RIDE.ice), dry, warm: t[b + h] > RIDE.warm, calm: windOk(w[b + h], g[b + h]) };
  });
  const day = { date, rise, set, start, hours: hours.slice(Math.floor(start), Math.ceil(set)), best: null, over: start >= set };
  if (day.over) return { ...day, hours: [], wind: null, top: null, why: `The sun set at ${hhmm(set)}.` };

  // Longest ride that fits; between equally long ones the calmer.
  for (const s of new Set([quarter(start), ...hours.map(x => x.h).filter(h => h >= start)])) {
    for (let q = 4; s + q / 4 <= set; q++) {
      const on = hours.slice(Math.floor(s), Math.ceil(s + q / 4));
      if (!on.every(x => x.dry && x.warm && x.calm)) break;
      const mean = k => on.reduce((sum, x) => sum + x[k], 0) / on.length, max = allowed(mean('t'));
      if (q > max) continue;
      const m = mean('w');
      if (!day.best || q > day.best.q || (q === day.best.q && m < day.best.m)) day.best = { from: s, to: s + q / 4, q, m, on, allDay: max === Infinity && q >= 24 };
    }
  }
  const strength = x => Math.max(x.w / RIDE.wind, x.g / RIDE.gust), windiest = list => list.reduce((a, x) => (strength(x) > strength(a) ? x : a));
  const known = day.hours.filter(x => ok(x.t) && ok(x.w) && ok(x.g));
  if (!known.length) return { ...day, wind: null, top: null, why: 'The forecast has gaps on this day.' };
  day.top = known.reduce((a, x) => (x.t > a.t ? x : a)); day.wind = day.top;
  const dry = known.filter(x => x.dry), good = dry.filter(x => x.warm);
  const kind = list => (list.some(h => (c[b + h] >= 71 && c[b + h] <= 77) || c[b + h] === 85 || c[b + h] === 86) ? 'Snow' : Math.max(...list.map(rain)) < 0.5 ? 'Drizzle' : 'Rain');
  if (day.best) {
    const { from, to, on } = day.best, next = hours[Math.ceil(to)], none = day.best.m < 5 ? ' Hardly any wind.' : '';
    day.wind = windiest(on);
    const tip = next && next.h < set && !next.dry && ok(rain(next.h + 1)) ? `${kind([next.h + 1])} from ${hhmm(next.h)}.` : next && next.h < set && !next.calm ? `Be back before ${next.w >= RIDE.wind ? 'the wind passes 20' : 'gusts reach 40'} km/h.`
      : '';
    return { ...day, valley: neckar(on[0], on.at(-1), true, on), why: `${hhmm(from)} to ${hhmm(to)}.${tip ? ` ${tip}` : none}` };
  }
  if (!dry.length) {
    const wet = Array.from({ length: 24 + 12 }, (_, i) => i - 12).filter(h => rain(h) >= RAIN), past = wet.filter(h => h <= Math.ceil(start) && h > start - 13), next = wet.filter(h => h > Math.ceil(start) && h <= Math.ceil(set));
    const all = [...past, ...next], last = all.at(-1);
    if (!all.length) return { ...day, blocked: 'gap', why: 'The rain forecast has gaps on this day.' };
    // The last break of at least three dry hours that is still ahead splits "until" from "again".
    const gap = all.findLastIndex((h, i) => i && h - all[i - 1] > 3 && h > Math.ceil(start)), hour = h => (h < 0 ? `${hhmm(h + 24)} the evening before` : hhmm(h));
    const first = kind(gap > 0 ? all.slice(0, gap) : all), again = gap > 0 && kind(all.slice(gap)), then = again && again !== first ? `then ${again.toLowerCase()}` : 'and again';
    return { ...day, blocked: 'wet', why: gap > 0 ? `${first} until ${hour(all[gap - 1])}, ${then} from ${hhmm(all[gap] - 1)}.`
      : last >= Math.ceil(set) ? `${first} until sunset.` : `${first} until ${hour(last)}, so the road stays wet past sunset.` };
  }
  const since = dry[0].h > start ? `Dry from ${hhmm(dry[0].h)}` : dry.length === known.length ? 'Dry' : 'Dry at first';
  if (!good.length) { const max = Math.max(...dry.map(x => x.t)); return { ...day, blocked: 'cold', short: RIDE.warm - max, why: `${since}, but only ${max.toFixed(1).replace('-', '−')}°.` }; }
  if (!good.some(x => x.calm)) {
    const x = day.wind = windiest(good), strong = x.w >= RIDE.wind;
    return { ...day, blocked: 'wind', why: `Dry and warm enough, but ${strong ? 'wind reaches' : 'gusts reach'} ${Math.round(strong ? x.w : x.g)} km/h.` };
  }
  return { ...day, blocked: 'short', why: 'Road, temperature and wind never fit together for a full hour of daylight.' };
}

export function rideView(data, clock) {
  if (!data?.time || !data?.date) return null;
  const n = data.date.indexOf(clock.date), now = clock.hour + clock.minute / 60;
  if (n < 0) return null;
  const days = data.date.slice(n, n + 3).map((date, i) => { const j = judgeRide(data, date, i ? null : now); return j && { ...j, valley: j.valley ?? neckar(j.wind, j.wind, false), name: i ? weekday(date) : 'Today' }; }).filter(Boolean);
  if (!days.length) return null;
  const b = data.time.indexOf(`${clock.date}T00:00`), wet = Array.from({ length: RIDE.dryHours }, (_, k) => data.h.r[b + clock.hour - k]).some(x => x >= RAIN);
  const on = d => (d.name === 'Today' ? 'today' : `on ${d.name}`), rides = days.filter(d => d.best), best = rides.reduce((a, d) => (!a || d.best.q > a.best.q ? d : a), null);
  let title, sub;
  if (best) {
    const rest = rides.filter(d => d !== best).map(d => d.name);
    title = `Ride ${best.best.allDay ? 'all day' : length(best.best.q)} ${on(best)}`;
    sub = `${hhmm(best.best.from)} to ${hhmm(best.best.to)}.${rest.length ? ` ${rest.join(' and ').replace(' and Today', ' and today')} ${rest.length > 1 ? 'work' : 'works'} too.` : ''}`;
  } else {
    title = `No road ride through ${weekday(days.at(-1).date)}`;
    const close = days.filter(d => d.blocked === 'cold' && d.short < 1).sort((x, y) => x.short - y.short)[0], open = days.filter(d => !d.over);
    sub = close ? `${close.name} comes closest. It misses 5° by ${Math.max(0.1, close.short).toFixed(1)}°.` : open.every(d => d.blocked === 'wet') ? 'The roads stay wet.' : open.every(d => d.blocked === 'cold') ? 'It stays too cold.' : open.every(d => d.blocked === 'wind') ? 'It stays too windy.' : 'See below what rules out each day.';
  }
  return { days, title, sub, wet, clock, night: now < days[0].rise || now >= days[0].set };
}
