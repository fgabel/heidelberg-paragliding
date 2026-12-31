import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, judgeDay, strength, DEFAULTS, flyRoute, reachLevel, compass, angleOff } from '../rules.js';
import { process, cloudBase, upcoming, nowInBerlin } from '../forecast.js';

const good = { w: 10, d: 268, g: 15, r: 0, aw: 15, ad: 268, base: 2000, lcl: 1200, low: 0, sun: 100, lw: 5, ld: 260, lg: 10, storm: false, drain: false };
const soft = { ...good, w: 8, g: 12 };
const lvl = (k, o) => judge(k, { ...(k === 'GH' ? soft : good), ...o }, DEFAULTS[k]).level;
const check = (k, name, o) => judge(k, { ...(k === 'GH' ? soft : good), ...o }, DEFAULTS[k]).checks.find(c => c[0] === name)[1];

test('good conditions are Go everywhere', () => { for (const k of ['OE', 'KS', 'GH']) assert.equal(lvl(k, {}), 2, k); });
test('easterly valley wind: No from 10, Maybe from 5', () => {
  assert.deepEqual([4, 5, 9, 10, 15].map(lw => check('KS', 'Landing', { lw, ld: 90, lg: 12 })), [2, 1, 1, 0, 0]);
  assert.equal(check('KS', 'Landing', { lw: 10, ld: 270, lg: 12 }), 2);
});
test('calm clear night caps Königstuhl at Maybe', () => assert.equal(lvl('KS', { drain: true }), 1));
test('direction windows', () => {
  assert.equal(check('OE', 'Direction', { d: 240 }), 2); assert.equal(check('OE', 'Direction', { d: 230 }), 1); assert.equal(check('OE', 'Direction', { d: 200 }), 0);
  assert.equal(check('KS', 'Direction', { d: 250 }), 1); assert.equal(check('KS', 'Direction', { d: 90 }), 0); assert.equal(check('KS', 'Direction', { d: 360 }), 0);
});
test('ground handling needs soft, smooth air', () => {
  assert.equal(check('GH', 'Steadiness', { w: 10, g: 24 }), 0); assert.equal(lvl('GH', { w: 2, g: 5 }), 0); assert.equal(lvl('GH', { w: 14, g: 18 }), 2);
  assert.equal(check('GH', 'Thermals', { sun: 700 }), 0);
});
test('rain, storm and cloud', () => {
  assert.equal(lvl('OE', { r: 0.4 }), 0); assert.equal(lvl('OE', { storm: true }), 0);
  assert.equal(check('KS', 'Cloud base', { base: 450, lcl: 250, low: 90 }), 0); assert.equal(check('OE', 'Cloud base', { base: 450, lcl: 250, low: 90 }), 1);
});
test('missing values can never be Go', () => { for (const f of ['g', 'base', 'lw', 'aw']) assert.equal(lvl('KS', { [f]: null }), 0, f); });
test('headwind costs height on the route', () => {
  const f = vw => flyRoute({ aw: 0, ad: 0, vw, vd: 45, glide: 8, speed: 38 }).spare;
  assert.ok(f(0) > f(10) && f(10) > f(20) && f(28) < 0);
  const calm = flyRoute({ aw: 0, ad: 0, vw: 0, vd: 0, glide: 8, speed: 38 });
  assert.ok(Math.abs(calm.spare - (400 - 2051 / 8)) < 1); assert.equal(reachLevel(0, 0, calm, 10), 2);
});
test('a Go day needs two good hours in a row, and past hours do not count', () => {
  const bad = { ...good, r: 1 }, H = [9, 10, 11, 12], L = DEFAULTS.OE;
  assert.equal(judgeDay('OE', [good, bad, good, bad], H, L).level, 0);
  const d = judgeDay('OE', [bad, good, good, bad], H, L); assert.equal(d.level, 2); assert.deepEqual(d.window, [10, 12]);
  assert.equal(judgeDay('OE', [bad, good, good, bad], H, L, 11).level, 0);
  assert.deepEqual(judgeDay('OE', [good, good], [9, 10], L, 12).reasons, ['Over']);
});
test('best hour is the calmest hour with the best verdict, inside the window', () => {
  const bad = { ...good, r: 1 }, H = [9, 10, 11, 12], L = DEFAULTS.OE, day = (l, from) => judgeDay('OE', l, H, L, from);
  assert.equal(day([{ ...good, g: 20 }, { ...good, g: 12, aw: 12 }, good, bad]).best, 10);
  assert.equal(day([good, bad, { ...good, g: 24 }, { ...good, g: 23 }]).best, 12);
  assert.equal(day([bad, bad, bad, { ...bad, g: 60 }]).best, 11);
  assert.equal(day([good, good, good, good], 13).best, null); assert.equal(day([bad, bad, bad, bad], 12).best, 12);
});
test('strength is above 1 exactly when a wind limit is exceeded', () => {
  const L = DEFAULTS.OE;
  assert.equal(strength('OE', { ...good, g: 25 }, L), 1); assert.ok(strength('OE', { ...good, g: 26 }, L) > 1); assert.ok(strength('OE', { ...good, aw: 26 }, L) > 1);
  assert.ok(strength('GH', { ...soft, aw: 80 }, DEFAULTS.GH) < 1); assert.equal(strength('OE', { ...good, g: null }, L), null); assert.equal(strength('OE', undefined, L), null);
});
test('angles', () => { assert.equal(compass(359), 'N'); assert.equal(angleOff(350, 10), 20); });

function fake(over = {}) {
  const date = ['2026-07-01', '2026-07-02'], time = date.flatMap(d => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`));
  const hourly = new Proxy({ time }, { get: (t, k) => k in t ? t[k] : k in over ? over[k] : time.map(() => k.startsWith('geopotential') ? { 1000: 120, 975: 330, 950: 550, 925: 770, 900: 1000, 850: 1470 }[k.match(/\d+/)] : k.includes('direction') ? 270 : k.startsWith('cloud') || k === 'precipitation' || k === 'weather_code' ? 0 : k === 'dew_point_2m' ? 5 : 10) });
  return { hourly, daily: { time: date, sunrise: date.map(d => d + 'T05:20'), sunset: date.map(d => d + 'T21:35') } };
}
test('forecast processing', () => {
  const p = over => process(Array(25).fill(fake(over)), Array(5).fill(fake(over)), 0), d = p().days[0];
  assert.equal(d.hours[0], 8); assert.equal(d.hours.at(-1), 20);
  assert.deepEqual(d.wind[0][0].slice(0, 2), [10, 0]); assert.equal(d.spots.KS[0].base, 2000);
  assert.equal(d.spots.KS[0].drain, true); assert.equal(d.spots.KS[4].drain, false);
  assert.equal(p({ wind_gusts_10m: Array(48).fill(null) }).days[0].spots.OE[0].g, null);
  const h = fake({ cloud_cover_950hPa: Array(48).fill(100) }).hourly; assert.equal(cloudBase(h, 0), 440);
  assert.equal(upcoming(p(), { date: '2026-07-01', hour: 21 }).length, 1); assert.equal(upcoming(p(), { date: '2026-07-01', hour: 12 })[0].from, 13);
  assert.deepEqual(nowInBerlin(Date.UTC(2026, 6, 1, 22, 30)), { date: '2026-07-02', hour: 0, minute: 30 });
});
