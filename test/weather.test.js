import test from 'node:test';
import assert from 'node:assert/strict';
import { wear, tempTitle, windTitle, windTurn, rainTitle, outside, usualHigh, partOfDay, skyWord, headwindWest, airWord, view } from '../weather.js';

const dry = { r: 0, p: 10, uv: 0 }, icons = w => w.items.map(i => i[0]);
const time = Array.from({ length: 49 }, (_, i) => new Date(Date.UTC(2026, 11, 31, 14 + i)).toISOString().slice(0, 16)); // starts Thursday 14:00
const flat = v => time.map(() => v), put = (v, o) => { const a = flat(v); for (const k in o) a[k] = o[k]; return a; };

test('clothing follows feels-like temperature', () => {
  assert.match(wear({ f: -3, g: 10 }, dry).title, /winter coat, hat and gloves/);
  assert.match(wear({ f: 3, g: 44 }, dry).title, /windproof jacket and a hat/);
  assert.match(wear({ f: 3, g: 10 }, dry).title, /warm jacket/);
  assert.match(wear({ f: 20, g: 10 }, dry).title, /T-shirt/);
  assert.ok(icons(wear({ f: 30, g: 10 }, { ...dry, uv: 7 })).includes('glasses'));
});
test('umbrella only when it rains and the wind allows it', () => {
  assert.ok(icons(wear({ f: 8, g: 20 }, { r: 2, p: 90, uv: 0 })).includes('umbrella'));
  const w = wear({ f: 8, g: 50 }, { r: 2, p: 90, uv: 0 });
  assert.ok(icons(w).includes('noumbrella')); assert.match(w.text, /50 km\/h.*waterproof/);
  assert.ok(!icons(wear({ f: 8, g: 20 }, dry)).some(i => i.includes('umbrella')));
  for (let f = -10; f < 35; f++) for (const uv of [0, 6]) for (const p of [0, 90]) assert.ok(wear({ f, g: 45 }, { r: 0, p, uv }).items.length <= 4);
});
test('snow is called snow, and minus signs are real ones', () => {
  assert.match(wear({ f: -5, g: 10 }, { r: 1, p: 90, uv: 0, snow: true }).text, /Snow is due/); assert.match(wear({ f: 8, g: 10 }, { r: 1, p: 90, uv: 0 }).text, /Rain is due/);
  assert.equal(tempTitle(put(7, { 40: -4 }), time), 'Down to −4° by Saturday morning'); assert.equal(tempTitle(flat(-0.2), time), 'Steady around 0°');
});
test('colder later is mentioned only when it changes what to wear', () => {
  assert.match(wear({ f: 2, g: 10 }, dry, { f: -1, hour: '20:00' }).text, /Out at 20:00.*gloves/);
  assert.doesNotMatch(wear({ f: 5, g: 10 }, dry, { f: 2, hour: '20:00' }).text, /Out at/);
});
test('chart titles say what happens and when', () => {
  assert.equal(partOfDay(time[0]), 'Thursday afternoon'); assert.equal(partOfDay(time[10]), 'early Friday');
  assert.equal(tempTitle(put(7, { 40: 1 }), time), 'Down to 1° by Saturday morning'); assert.equal(tempTitle(flat(5), time), 'Steady around 5°');
  assert.equal(windTitle(flat(15), put(30, { 34: 68 }), flat(250), time), 'Gusts up to 68 km/h early Saturday');
  assert.equal(windTurn(flat(15), put(260, { 24: 144 }), time), 'It turns from west to southeast on Friday afternoon.');
  assert.equal(windTurn(flat(3), put(260, { 24: 144 }), time), null);
  assert.equal(rainTitle(flat(0), flat(5), time), 'Dry for the next 48 hours'); assert.equal(rainTitle(flat(0), flat(80), time), 'A few drops at most');
  assert.equal(rainTitle(put(0, { 0: 9 }), flat(5), time), 'Dry for the next 48 hours');
  assert.equal(rainTitle(put(0, { 26: 5, 27: 6 }), flat(90), time), '11 mm of rain, mostly on Friday afternoon');
});
test('best time outside is dry daylight', () => {
  const h = { r: put(0, { 20: 3, 21: 3 }), p: flat(10), g: flat(20), f: flat(5), s: put(0, { 19: 50, 20: 50, 21: 50, 22: 50, 23: 50, 24: 50 }) };
  const b = outside(h, 0, 48); assert.ok(b.i >= 21 && b.i <= 22); assert.equal(b.wet, false);
  assert.equal(outside({ ...h, s: flat(0) }, 0, 48), null);
});
test('small facts', () => {
  assert.ok(usualHigh('2026-12-31') > 3 && usualHigh('2026-12-31') < 8); assert.ok(usualHigh('2026-07-15') > 24); assert.ok(Number.isFinite(usualHigh('2028-02-29')));
  assert.equal(skyWord(3, 44), 'Overcast and gusty'); assert.equal(skyWord(95, 80), 'Thunderstorm'); assert.equal(airWord(23), 'Fair air');
  assert.ok(headwindWest(20, 270) > 19); assert.ok(headwindWest(20, 90) < -19);
});
test('an old or empty forecast gives nothing instead of wrong values', () => {
  const clock = { date: '2026-12-31', hour: 14, minute: 15 };
  assert.equal(view(null, clock), null); assert.equal(view({ time: ['2026-12-01T00:00'], date: ['2026-12-01'] }, clock), null);
});
