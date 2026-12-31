import test from 'node:test';
import assert from 'node:assert/strict';
import { tailwindInto, neckar, allowed, judgeRide, rideView, windOk, length } from '../ride.js';

const DATES = ['2026-04-15', '2026-04-16', '2026-04-17', '2026-04-18', '2026-04-19'];
// Five flat days, sunrise 06:30, sunset 20:15. at = { 'day hour': { r, t, w, g } } changes single hours.
function data(base = {}, at = {}) {
  const b = { t: 10, r: 0, w: 10, g: 18, d: 225, c: 1, ...base }, time = DATES.flatMap(d => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`)), h = {};
  for (const k in b) h[k] = time.map((_, i) => { const x = at[`${Math.floor(i / 24)} ${i % 24}`]; return x && k in x ? x[k] : b[k]; });
  return { time, h, date: DATES, day: { rise: DATES.map(d => `${d}T06:30`), set: DATES.map(d => `${d}T20:15`) } };
}
const range = (day, a, b, o) => Object.fromEntries(Array.from({ length: b - a + 1 }, (_, i) => [`${day} ${a + i}`, o]));
const day = (d, now) => judgeRide(d, DATES[1], now);

test('ride length: nothing at 5°, 1 hour above it, 15 minutes per degree, all day above 18°', () => {
  assert.deepEqual([4.9, 5, 5.1, 6, 10, 17.9, 18, 18.1].map(allowed), [0, 0, 4, 5, 9, 16, 17, Infinity]);
  assert.equal(allowed(NaN), 0); assert.equal(length(9), '2 h 15 min'); assert.equal(length(4), '1 h');
  assert.equal(day(data({ t: 10 })).best.q, 9); assert.equal(day(data({ t: 5 })).best, null);
  assert.equal(day(data({ t: 22 })).best.allDay, true);
});
test('any rain makes the road wet for 12 hours', () => {
  const d = day(data({}, { '1 2': { r: 0.1 } })); assert.equal(d.hours.find(x => x.dry).h, 14); assert.ok(d.best.from >= 14);
  assert.equal(day(data({}, { '0 23': { r: 3 } })).hours.find(x => x.dry).h, 11); // rain from the evening before counts
  assert.equal(day(data({}, { '1 7': { r: 1 }, '1 15': { r: 1 } })).blocked, 'wet');
});
test('a ride ends before the rain starts', () => {
  const d = day(data({ t: 25 }, range(1, 15, 24, { r: 2 }))); assert.equal(d.best.to, 14); assert.match(d.why, /Rain from 14:00/);
});
test('wind from 20 and gusts from 40 km/h rule a ride out', () => {
  assert.ok(windOk(19.9, 39.9)); assert.ok(!windOk(20, 10)); assert.ok(!windOk(10, 40)); assert.ok(!windOk(10, undefined)); assert.ok(!windOk(null, null));
  assert.equal(day(data({ g: 39 })).best.q, 9);
  const g = day(data({ w: 15, g: 45 })); assert.equal(g.best, null); assert.equal(g.blocked, 'wind'); assert.match(g.why, /gusts reach 45 km\/h/);
  assert.match(day(data({ w: 26, g: 45 })).why, /wind reaches 26 km\/h/);
  const later = day(data({ t: 25 }, range(1, 11, 23, { g: 50 }))); assert.equal(later.best.to, 11); assert.match(later.why, /before gusts reach 40/);
});
test('rides stay between sunrise and sunset, and today starts now', () => {
  const d = day(data({ t: 25 })); assert.equal(d.best.from, 6.5); assert.equal(d.best.to, 20.25);
  const t = day(data({ t: 25 }), 18.1); assert.equal(t.best.from, 18.25); assert.equal(t.best.allDay, false);
  assert.equal(day(data({ t: 25 }), 19.5).best, null); assert.equal(day(data(), 21).over, true);
});
test('missing values never allow a ride', () => {
  for (const k of ['t', 'r', 'w', 'g']) for (const v of [null, undefined]) assert.equal(day(data({ [k]: v })).best, null, `${k} ${v}`);
});
test('New Year 2027: today and Friday wet, Saturday 0.1 degrees short', () => {
  const at = { '1 5': { r: 0.1 }, '1 11': { r: 0.1 }, '1 21': { r: 0.1 }, '2 8': { r: 0.1 }, ...range(2, 14, 23, { r: 2 }), '3 0': { r: 0.3 }, '3 15': { t: 4.9 } };
  const d = data({ t: 4 }, at); d.day = { rise: DATES.map(x => `${x}T08:21`), set: DATES.map(x => `${x}T16:35`) };
  const v = rideView(d, { date: DATES[1], hour: 14, minute: 50 });
  assert.equal(v.title, 'No road ride through Saturday'); assert.equal(v.sub, 'Saturday comes closest. It misses 5° by 0.1°.'); assert.equal(v.wet, true);
  assert.deepEqual(v.days.map(d => d.why), ['Drizzle until 11:00, so the road stays wet past sunset.', 'Drizzle until 08:00, then rain from 13:00.', 'Dry from 12:00, but only 4.9°.']);
});
test('the title names the longest ride', () => {
  const v = rideView(data({ t: 10 }, range(2, 0, 23, { t: 21 })), { date: DATES[1], hour: 8, minute: 0 });
  assert.equal(v.title, 'Ride all day on Friday'); assert.match(v.sub, /Today and Saturday work too/);
  assert.equal(rideView(data(), { date: '2026-08-01', hour: 8, minute: 0 }), null); assert.equal(rideView(null, { date: DATES[1], hour: 8, minute: 0 }), null);
});
test('Neckar valley: west wind sends you into the Odenwald, east wind out of it', () => {
  const x = (h, w, d) => ({ h, w, d }), way = (d, w = 15) => neckar(x(10, w, d), x(12, w, d), true).way;
  assert.deepEqual([270, 300, 240].map(d => way(d)), ['into', 'into', 'into']); assert.deepEqual([90, 120, 60].map(d => way(d)), ['out', 'out', 'out']);
  assert.equal(way(270, 2), null); assert.equal(way(7), null); assert.equal(way(187), null); // calm, or straight across the valley
  assert.ok(tailwindInto(10, 277) > 8.5 && tailwindInto(10, 277) <= 10); assert.ok(tailwindInto(10, 97) < -8.5);
  const turn = neckar(x(9, 12, 270), x(15, 12, 90), true); assert.equal(turn.way, 'both'); assert.match(turn.text, /going in at 09:00.*coming out at 15:00/);
  assert.match(neckar(x(9, 12, 270), x(9, 12, 270), false).text, /^Tailwind of about 11 km\/h at 09:00\.$/);
  assert.equal(neckar(null, null, false), null); assert.equal(neckar({ h: 9, w: 10 }, x(9, 5, 90), true), null);
});
test('out of the valley uses the wind at the end of the ride', () => {
  const d = day(data({ t: 12, d: 7 }, range(1, 9, 23, { d: 90 }))); assert.equal(d.valley.way, 'out'); assert.match(d.valley.text, /come home through the valley/);
  assert.doesNotMatch(d.why, /tailwind/);
});
test('hills must be above 5° too, or the advice is to stay in the valley', () => {
  const run = (hill, o = {}, at = {}) => { const d = data({ t: 12, d: 270, w: 12, ...o }, at); d.hill = typeof hill === 'function' ? d.time.map((_, i) => hill(i % 24)) : hill; return day(d); }, flat = v => data().time.map(() => v);
  const warm = run(flat(5.1)); assert.equal(warm.valley.way, 'into'); assert.match(warm.valley.text, /home over the hills\.$/);
  const cold = run(flat(5)); assert.equal(cold.valley.title, 'Stay in the Neckar valley'); assert.match(cold.valley.text, /Only 5\.0° on the hills\. Tailwind.*going in/);
  assert.deepEqual([cold.best.q, cold.best.from], [warm.best.q, warm.best.from]); // the ride itself still counts
  assert.match(run(flat(2), { d: 90 }).valley.text, /Headwind going in, tailwind.*coming back/); assert.match(run(flat(-2), { w: 2 }).valley.text, /Only −2\.0° on the hills\. Hardly any wind/);
  assert.match(run(h => (h < 5 ? 0 : 7)).valley.text, /ice in the shade/);
  for (const gap of [null, undefined, flat(null)]) assert.match(run(gap).valley.text, /hill temperature is missing/);
});
