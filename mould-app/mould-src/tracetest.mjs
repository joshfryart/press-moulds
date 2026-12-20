// photo trace: node tracetest.mjs   (synthetic picture: dark disc + dark square on light paper)
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
globalThis.window = globalThis;
for (const f of ['core.js', 'v5b.js', 'mix.js', 'trace.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const T = globalThis.MouldTrace, V = globalThis.V5B, X = globalThis.MouldMix;
await V.init(factory); V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
const w = 300, h = 220, rgba = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const k = 4 * (y * w + x); let v = 235 + ((x * 7 + y * 13) % 11) - 5;                        // light paper with noise
  if (Math.hypot(x - 90, y - 110) < 55) v = 40;                                               // dark disc
  if (x > 170 && x < 260 && y > 60 && y < 160) v = Math.hypot(x - 215, y - 110) < 20 ? 230 : 90;   // grey square with a light hole
  rgba[k] = rgba[k + 1] = rgba[k + 2] = v; rgba[k + 3] = 255;
}
const g = T.grey(rgba, w, h);
let bad = 0;
for (const o of [{ mode: 'outline', level: 50, detail: 60, minBit: 20 }, { mode: 'bands', bands: 3, detail: 60, minBit: 20 }, { mode: 'outline', level: 50, detail: 100, minBit: 0 }]) {
  const L = T.trace(g, w, h, Object.assign({ bands: 3, level: 50 }, o));
  const closed = L.filter(l => Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 0.02).length;
  const inFrame = L.every(l => l.every(p => Math.abs(p[0]) <= 1.001 && Math.abs(p[1]) <= 1.001));
  const smp = X.sample({ baked: { lines: L }, layers: [] }, 1500);
  const b = V.build(smp, Object.assign({ style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0, px: 0.1 }, V.v6Opts('band')), false);
  console.log(o.mode, o.detail, 'lines', L.length, 'closed', closed, 'points', L.reduce((a, l) => a + l.length, 0), 'inFrame', inFrame, 'ml', b.info.ml.toFixed(2), b.warn.join(' | '));
  if (!L.length || !inFrame || (o.mode === 'outline' && o.detail === 60 && (L.length < 3 || closed < 3))) bad++;
  V.free(b.face);
}
// a disc traced at 50%: centre of the longest loop near the disc centre (x 90 -> -0.4, y 110 -> 0)
const L = T.trace(g, w, h, { mode: 'outline', level: 50, detail: 60, minBit: 20, bands: 3 });
const d = L.find(l => { const cx = l.reduce((a, p) => a + p[0], 0) / l.length, cy = l.reduce((a, p) => a + p[1], 0) / l.length; return Math.abs(cx + 0.4) < 0.05 && Math.abs(cy) < 0.05; });
console.log('disc loop', d ? d.length + ' points' : 'missing');
if (!d) bad++;
console.log(bad ? 'trace FAILED ' + bad : 'trace OK');
process.exit(bad ? 1 : 0);
