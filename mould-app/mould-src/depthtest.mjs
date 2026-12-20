// depth per layer + release check: node depthtest.mjs [px]   OUT=dir writes height maps
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
globalThis.window = globalThis;
for (const f of ['core.js', 'v5b.js', 'mix.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B, X = globalThis.MouldMix;
await V.init(factory);
V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
const px = +(process.argv[2] || 0.1), out = process.env.OUT;
const hex = ['cos(x) + cos(0.5 x + 0.866 y) + cos(-0.5 x + 0.866 y) = 0', { x: [-12, 12], y: [-12, 12] }];
const st = (o, layers) => Object.assign({ text: hex[0], params: {}, domain: { implicit: hex[1] }, rotate_deg: 0, layers }, o);
const rose = o => Object.assign(X.newLayer('rose', 'r = cos(5 theta)', {}, null), o);
const opt = (o) => Object.assign({ style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0, px }, V.v6Opts('band'), o);
const cases = [
  ['plain', st({}, []), {}, 0],
  ['rose-low', st({}, [rose({ win: 'circle', size: 40, zoom: 40, depth: 'low' })]), {}, 0],
  ['rose-carved', st({}, [rose({ win: 'circle', size: 40, zoom: 40, depth: 'carved' })]), {}, 0],
  ['base-low-rose-high', st({ depth1: 'low' }, [rose({ win: 'circle', size: 40, zoom: 40 })]), {}, 1],
  ['thin-tall', st({}, []), { line_mm: 0.45, amp_mm: 0.8 }, 1],
];
let bad = 0;
for (const [name, s, o, wantSpots] of cases) {
  const smp = X.sample(s, 1500);
  const b = V.build(smp, opt(o), false);
  const r = b.info.release;
  // height stats inside the rose window
  const f = b.field, g = f.g; let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < g.N; k++) if (f.M[k] && Math.hypot(g.X[k], g.Y[k] + 1) < 3) { lo = Math.min(lo, f.H[k]); hi = Math.max(hi, f.H[k]); }
  console.log(name, 'depths', smp.depths ? [...new Set(smp.depths)].join('/') : '-', 'H centre', lo.toFixed(2), hi.toFixed(2), 'release', r.ridges, r.grooves, 'worst', r.worst.toFixed(2), 'wallTop', b.info.wallTop.toFixed(2), b.warn.join(' | '));
  if (wantSpots ? !(r.ridges + r.grooves) : (r.ridges + r.grooves)) bad++;
  if (out) { fs.mkdirSync(out, { recursive: true }); const Hm = new Float32Array(g.N); for (let k = 0; k < g.N; k++) Hm[k] = f.M[k] ? f.H2[k] : 0;
    fs.writeFileSync(`${out}/${name}.H`, Buffer.from(Hm.buffer)); fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ nx: g.nx, ny: g.ny, px: g.px })); fs.writeFileSync(`${out}/${name}.map`, Buffer.from(r.map.buffer)); }
  V.free(b.face);
}
// bake keeps depths
const bk = X.bake(st({}, [rose({ win: 'circle', size: 40, zoom: 40, depth: 'carved' })]), 1500);
const bs = X.sample({ baked: bk, layers: [] }, 100);
console.log('bake depths', bk.depths ? [...new Set(bk.depths)].join('/') : 'none', 'sample', bs.depths ? 'ok' : 'none');
if (!bk.depths || !bs.depths) bad++;
console.log(bad ? 'depth FAILED' : 'depth OK'); process.exit(bad ? 1 : 0);
