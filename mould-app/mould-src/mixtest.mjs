// mix check: 4 mixes of 2-3 designs -> one clean v6 insert each (one body, art over the band)
// node mould-src/mixtest.mjs [px]
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
globalThis.window = globalThis;
for (const f of ['core.js', 'v5b.js', 'mix.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B, X = globalThis.MouldMix;
await V.init(factory);
V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
const px = +(process.argv[2] || 0.1);
const F = {
  hex: ['cos(x) + cos(0.5 x + 0.866 y) + cos(-0.5 x + 0.866 y) = 0', { x: [-12, 12], y: [-12, 12] }],
  web: ['r = 1 + cos(5 theta)', null],
  chl: ['cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0', { x: [-3.1416, 3.1416], y: [-3.1416, 3.1416] }],
  moi: ['sin(x^2 + y^2) = 0', { x: [-6, 6], y: [-6, 6] }],
  sun: ['r = 1 + cos(5 theta)', null],
};
const L = (k, o) => Object.assign(X.newLayer(k, F[k][0], {}, F[k][1]), o);
const mixes = [
  ['hex + circle', 'hex', [L('web', { win: 'circle', size: 42, zoom: 40, y: -5 })]],
  ['top + bottom', 'chl', [L('moi', { win: 'bottom', y: 5, zoom: 110, ring: true })]],
  ['2 windows', 'hex', [L('sun', { win: 'circle', size: 30, zoom: 28, y: 42 }), L('chl', { win: 'oval', size: 40, zoom: 70, y: -45, turn: 30 })]],
  ['no ring, no gap', 'chl', [L('web', { win: 'circle', size: 38, zoom: 30, x: 25, y: 20, ring: false, gap: false })]],
];
let bad = 0;
for (const [n, main, layers] of mixes) {
  const sp = C.parse(F[main][0]), st = { text: F[main][0], params: {}, domain: { [sp.kind]: F[main][1] }, rotate_deg: 0, layers };
  const smp = X.sample(st, 1500);
  const b = V.build(smp, Object.assign({ style: 'raised', amp_mm: 0.6, px }, V.v6Opts('full')), true), i = b.info;
  console.log(n, 'lines', smp.lines.length, 'ml', i.ml.toFixed(2), 'bodies', i.bodies, 'wall over hole', i.wallTop.toFixed(2), b.warn.join('; '));
  if (i.bodies !== 1) bad++;
  if (!smp.lines.every(l => l.every(p => Math.abs(p[0]) <= 1.0001 && Math.abs(p[1]) <= 1.0001))) { console.log('  line outside frame'); bad++; }
}
// with no layers the mix is the plain sample
const s0 = { text: F.hex[0], params: {}, domain: { implicit: F.hex[1] } };
const a = X.sample(s0, 600), c = C.sample(C.parse(F.hex[0]), {}, F.hex[1], 600);
if (JSON.stringify(a.lines) !== JSON.stringify(c.lines)) { console.log('no-layer sample differs'); bad++; }
// a z = surface can't be a layer
try { X.sample({ text: F.hex[0], params: {}, domain: {}, layers: [X.newLayer('z', 'z = sin(x)', {}, null)] }, 300); console.log('surface layer: accepted (warned)'); } catch (e) { console.log('surface layer refused:', e.message); }
if (bad) { console.log('MIX FAILED', bad); process.exit(1); }
console.log('mix OK');
