// Animated wind, gust and cloud base map.
import { html, useEffect, useRef } from './vendor/preact-htm.js';
import { DEM, CONTOURS, RIVER, XY } from './terrain.js';

const W = 45, H = 50; // size of the coloured field, one cell per terrain value
export const css = c => `rgb(${c.map(Math.round).join(',')})`;
const RAMP = [[0, [205, 226, 235]], [10, [134, 190, 212]], [20, [72, 140, 190]], [30, [66, 92, 168]], [45, [90, 56, 142]], [65, [92, 22, 84]]];
export const windColor = v => {
  for (let i = 1; i < RAMP.length; i++) if (v <= RAMP[i][0]) {
    const [a, p] = RAMP[i - 1], [b, q] = RAMP[i], t = (v - a) / (b - a);
    return p.map((c, j) => c + (q[j] - c) * t);
  }
  return RAMP.at(-1)[1];
};
export const SKY = [[370, [84, 98, 110]], [590, [132, 148, 160]], [690, [178, 196, 207]], [Infinity, [214, 230, 238]]];
const skyColor = v => SKY.find(s => v < s[0])[1];

// Value at x,y (0 to 1 across the map) from the 5 by 5 forecast grid.
export function mix(a, x, y, step = 1, offset = 0) {
  const X = Math.min(3.999, Math.max(0, x * 4)), Y = Math.min(3.999, Math.max(0, y * 4)), i = X | 0, j = Y | 0, f = X - i, g = Y - j;
  const q = (m, n) => a[(n * 5 + m) * step + offset];
  return q(i, j) * (1 - f) * (1 - g) + q(i + 1, j) * f * (1 - g) + q(i, j + 1) * (1 - f) * g + q(i + 1, j + 1) * f * g;
}
// Cloud base from the coarse grid, pulled towards the values fetched for the three spots.
function baseAt(day, i, x, y) {
  const cap = v => Math.min(v, 900);
  let sum = mix(day.base[i].map(cap), x, y) * 0.25, w = 0.25;
  for (const k of ['OE', 'KS', 'GH']) {
    const b = day.spots[k][i].base;
    if (b === null) continue;
    const e = 3 * Math.exp(-((x - XY[k][0] / 358) ** 2 + (y - XY[k][1] / 400) ** 2) / 0.02);
    sum += cap(b) * e; w += e;
  }
  return sum / w;
}
export const windAt = (day, i, level, k) => {
  const a = day.wind[level][i], x = XY[k][0] / 358, y = XY[k][1] / 400, u = mix(a, x, y, 2), v = mix(a, x, y, 2, 1);
  return { speed: Math.round(Math.hypot(u, v)), dir: (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360 };
};

export function WindMap({ day, i, layer, level, marks, children }) {
  const field = useRef(), flow = useRef(), now = useRef();
  now.current = { uv: day.wind[layer === 'wind' ? level : 0][i], layer };
  useEffect(() => {
    const c = field.current.getContext('2d'), im = c.createImageData(W, H), uv = now.current.uv;
    for (let j = 0; j < H; j++) for (let n = 0; n < W; n++) {
      const x = (n + 0.5) / W, y = (j + 0.5) / H, z = DEM[j][n];
      let k;
      if (layer === 'base') { const b = baseAt(day, i, x, y); k = z >= b ? [250, 252, 253] : skyColor(b); }
      else k = windColor(layer === 'gust' ? mix(day.gust[i], x, y) : Math.hypot(mix(uv, x, y, 2), mix(uv, x, y, 2, 1)));
      const shade = j && n ? Math.max(-14, Math.min(14, (z - DEM[j - 1][n - 1]) * 0.3)) : 0;
      im.data.set([k[0] + shade, k[1] + shade, k[2] + shade, 255], (j * W + n) * 4);
    }
    c.putImageData(im, 0, 0);
  }, [day, i, layer, level]);
  useEffect(() => {
    const c = flow.current.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)'), P = Array.from({ length: 420 }, () => ({ x: Math.random(), y: Math.random(), a: (Math.random() * 70) | 0 }));
    let raf;
    const step = () => {
      const { uv, layer } = now.current;
      c.globalCompositeOperation = 'destination-in'; c.fillStyle = 'rgba(0,0,0,.93)'; c.fillRect(0, 0, 716, 800); c.globalCompositeOperation = 'source-over';
      c.strokeStyle = layer === 'base' ? 'rgba(20,37,46,.55)' : 'rgba(255,255,255,.9)'; c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath();
      for (const p of P) {
        if (p.a++ > 80 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) { p.x = Math.random(); p.y = Math.random(); p.a = 0; }
        const x = p.x + mix(uv, p.x, p.y, 2) * 0.00016, y = p.y - mix(uv, p.x, p.y, 2, 1) * 0.000145;
        c.moveTo(p.x * 716, p.y * 800); c.lineTo(x * 716, y * 800); p.x = x; p.y = y;
      }
      c.stroke();
    };
    const run = () => {
      cancelAnimationFrame(raf); c.clearRect(0, 0, 716, 800);
      if (still.matches) { for (let n = 0; n < 40; n++) step(); return; }
      const loop = () => { step(); raf = requestAnimationFrame(loop); }; loop();
    };
    run(); still.addEventListener('change', run);
    return () => { cancelAnimationFrame(raf); still.removeEventListener('change', run); };
  }, [matchMedia('(prefers-reduced-motion: reduce)').matches ? `${day.date}${i}${layer}${level}` : 0]);
  const leg = (a, b) => html`<path d=${`M${XY[a]}L${XY[b]}`} stroke="#14252E" stroke-width="2.5" stroke-dasharray="4 3" /><rect x=${XY[b][0] - 5} y=${XY[b][1] - 5} width="10" height="10" fill="#fff" stroke="#14252E" stroke-width="2" />`;
  return html`<div class="map">
    <canvas ref=${field} width=${W} height=${H} aria-hidden="true"></canvas>
    <svg viewBox="0 0 358 400" fill="none" aria-hidden="true"><path d=${CONTOURS} stroke="#14252E" stroke-opacity=".28" stroke-width=".9" /><path d=${RIVER} stroke="#14252E" stroke-opacity=".55" stroke-width="3" stroke-linejoin="round" /></svg>
    <canvas ref=${flow} width="716" height="800" role="img" aria-label="Moving lines show the wind over Heidelberg and Schriesheim"></canvas>
    <svg viewBox="0 0 358 400" fill="none" aria-hidden="true">${leg('OE', 'OEland')}${leg('KS', 'KSland')}${marks}</svg>
    ${children}
  </div>`;
}
