// mix check: windows, fades (morph and dashes), bake, mixing on top of a bake -> one clean v6 insert each
// node mould-src/mixtest.mjs [px]   OUT=dir writes height maps (name.H float32 + name.json) for pictures
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
globalThis.window = globalThis;
for (const f of ['core.js', 'v5b.js', 'mix.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B, X = globalThis.MouldMix;
await V.init(factory);
V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
const px = +(process.argv[2] || 0.1), out = process.env.OUT;
const F = {
  hex: ['cos(x) + cos(0.5 x + 0.866 y) + cos(-0.5 x + 0.866 y) = 0', { x: [-12, 12], y: [-12, 12] }],
  chl: ['cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0', { x: [-3.1416, 3.1416], y: [-3.1416, 3.1416] }],
  moi: ['sin(x^2 + y^2) = 0', { x: [-6, 6], y: [-6, 6] }],
  qc: ['cos(x) + cos(0.309 x + 0.951 y) + cos(-0.809 x + 0.588 y) + cos(-0.809 x - 0.588 y) + cos(0.309 x - 0.951 y) = 0', { x: [-16, 16], y: [-16, 16] }],
  rose: ['r = cos(5 theta)', null],
};
const L = (k, o) => Object.assign(X.newLayer(k, F[k][0], {}, F[k][1]), o);
const st = (k, layers) => { const sp = C.parse(F[k][0]); return { text: F[k][0], params: {}, domain: { [sp.kind]: F[k][1] }, rotate_deg: 0, layers }; };
const mixes = [
  ['circle', st('hex', [L('rose', { win: 'circle', size: 42, zoom: 40, y: -5 })])],
  ['halves', st('chl', [L('moi', { win: 'bottom', y: 5, zoom: 110 })])],
  ['left-right-band', st('qc', [L('moi', { win: 'right', zoom: 100 }), L('rose', { win: 'band', size: 30, zoom: 30 })])],
  ['morph-down', st('chl', [L('hex', { win: 'fade', dir: 'tb', soft: 70, zoom: 100 })])],
  ['morph-middle', st('moi', [L('qc', { win: 'fade', dir: 'in', size: 50, soft: 45, zoom: 100 })])],
  ['dash-fade', st('hex', [L('rose', { win: 'fade', dir: 'lr', soft: 60, blend: 'dash', zoom: 80 })])],
  ['three-way', st('hex', [L('chl', { win: 'fade', dir: 'tb', y: 33, soft: 40, zoom: 100 }), L('qc', { win: 'fade', dir: 'tb', y: -33, soft: 40, zoom: 100 })])],
  ['fade-plus-window', st('chl', [L('qc', { win: 'fade', dir: 'out', size: 55, soft: 40, zoom: 100 }), L('rose', { win: 'circle', size: 30, zoom: 26 })])],
];
let bad = 0;
const check = (n, smp) => {
  const b = V.build(smp, Object.assign({ style: 'raised', amp_mm: 0.6, line_mm: 0.8, px }, V.v6Opts('full')), true), i = b.info;
  console.log(n, 'lines', smp.lines.length, 'ml', i.ml.toFixed(2), 'bodies', i.bodies, 'wall over hole', i.wallTop.toFixed(2), b.warn.join('; '), smp.warnings.join('; '));
  if (i.bodies !== 1 || i.wallTop < 1.4) { console.log('  BAD'); bad++; }
  if (!smp.lines.every(l => l.every(p => Math.abs(p[0]) <= 1.0001 && Math.abs(p[1]) <= 1.0001))) { console.log('  line outside frame'); bad++; }
  if (out) { const f = b.field; fs.writeFileSync(`${out}/${n}.H`, Buffer.from(new Float32Array(f.H).buffer)); fs.writeFileSync(`${out}/${n}.json`, JSON.stringify({ nx: f.g.nx, ny: f.g.ny, px: f.g.px })); }
  V.free(b.face);
};
for (const [n, s] of mixes) {
  check(n, X.sample(s, 1500));
  const k = X.bake(s, 3000); check(n + '-baked', X.sample({ text: s.text, baked: { id: 'b', lines: k.lines, from: [] } }, 0));
}
// mix on top of a bake, and a baked mix as a layer
const k0 = X.bake(mixes[3][1], 3000);
check('on-bake', X.sample({ text: F.chl[0], baked: { id: 'b', lines: k0.lines, from: [] }, layers: [L('rose', { win: 'circle', size: 30, zoom: 26, y: 40 })] }, 1500));
check('bake-as-layer', X.sample(st('moi', [Object.assign(X.newLayer('baked', F.chl[0], {}, null, k0.lines), { win: 'oval', size: 40, zoom: 80 })]), 1500));
// with no layers the mix is the plain sample
const s0 = { text: F.hex[0], params: {}, domain: { implicit: F.hex[1] } };
if (JSON.stringify(X.sample(s0, 600).lines) !== JSON.stringify(C.sample(C.parse(F.hex[0]), {}, F.hex[1], 600).lines)) { console.log('no-layer sample differs'); bad++; }
// closed loops survive a bake (thinning once dropped them)
const ring = X.bake(st('hex', [L('rose', { win: 'circle', size: 40, zoom: 30 })]), 3000);
if (!ring.lines.some(l => l.length > 20 && Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 1e-3)) { console.log('closed loops lost in bake'); bad++; }
if (bad) { console.log('MIX FAILED', bad); process.exit(1); }
console.log('mix OK');
