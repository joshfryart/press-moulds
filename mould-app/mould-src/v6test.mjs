// v6 parts check: bottom half (guide holes, handle part unchanged), inserts with plain band and art over the band,
// clay walls round the cord tunnel, back bed with rod slots, hole rod, logo stamp, edge wand.
// node mould-src/v6test.mjs [px]   OUT=dir writes meshes
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
for (const f of ['core.js', 'v5b.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B;
await V.init(factory);
V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
const { Manifold } = V.M, px = +(process.argv[2] || 0.08), out = process.env.OUT;
const save = (n, m) => out && fs.writeFileSync(`${out}/${n}.stl`, C.stl(V.tidy(V.meshOf(m))));
const fail = m => { throw new Error(m); };
let t = Date.now();
const sp = V.shared('V6'), old = V.shared('Disc', 2.5).die;
const big = (z0, z1) => Manifold.cube([200, 200, z1 - z0]).translate([-100, -100, z0]);
const xor = (a, b) => a.subtract(b).volume() + b.subtract(a).volume();
const hx = xor(old.intersect(big(V.ZB + 3, 60)), sp.die.intersect(big(V.ZB + 3, 60)));
let po = 0; for (const s of [0, 3, 6, V.STROKE]) po = Math.max(po, sp.die.translate([0, 0, s]).intersect(sp.post).volume());
console.log('V6 die ml', (sp.die.volume() / 1000).toFixed(2), 'bodies', sp.die.decompose().length, 'handle part vs v5b xor mm3', hx.toFixed(4), 'post overlap', po.toFixed(4), 'bbox', JSON.stringify(sp.die.boundingBox()), Date.now() - t, 'ms'); t = Date.now();
if (sp.die.decompose().length !== 1) fail('die is not one body');
if (hx > 1e-3) fail('handle part changed: would not fit the old handle');
// guide holes open: a rod along the tunnel line misses the die
const rod = Manifold.cylinder(90, V.V6.ROD_R, V.V6.ROD_R, 48).rotate([0, 90, 0]).translate([-45, V.V6.TY, V.V6.TZ]);
const rh = rod.intersect(sp.die).volume(); console.log('rod through guide holes, overlap mm3', rh.toFixed(4)); if (rh > 1e-3) fail('rod hits the bottom half');
save('v6-bottom-half', V.flip(sp.die, V.ZDT)); save('v6-post', V.flip(sp.post, V.ZDT + V.STROKE + V.HEAD_T));
for (const top of ['band', 'full']) for (const [n, txt, style, amp] of [['rose', 'r = 1 + cos(5 theta)', 'carved', 0.6], ['waves', 'z = a sin(3x) cos(3y)', 'raised', 0.8], ['flower', 'r = 1 + cos(5 theta)', 'raised', 0.6]]) {
  const b = V.build(C.sample(C.parse(txt), { a: 1 }, null, 600), Object.assign({ style, amp_mm: amp, px }, V.v6Opts(top)), true), i = b.info;
  console.log(top, n, style, amp, 'ml', i.ml.toFixed(2), 'bodies', i.bodies, 'overlap', i.overlap.toExponential(1), 'wall over hole', i.wallTop.toFixed(2), 'under', i.wallBack.toFixed(2), 'above', i.clayAbove.toFixed(2),
    'sheet', i.sheet.toFixed(2), 'skin', i.skin.toFixed(2), 'slope', i.slope.toFixed(0), b.warn, Date.now() - t, 'ms'); t = Date.now();
  if (i.bodies !== 1 || i.overlap > 1e-3) fail('insert does not fit');
  if (i.wallTop < 1.6 || i.wallBack < 1.6) fail('clay wall round the cord hole under 1.6 mm');
  save(`v6-insert-${top}-${n}`, V.flip(b.face, V.ZB));
  if (n === 'rose') {
    const r = V.backBed(b.field, { guide: false });
    const zh = r.zt + 0.3 - V.V6.TZ, rr = Manifold.cylinder(90, V.V6.ROD_R, V.V6.ROD_R, 48).rotate([0, 90, 0]).translate([-45, V.V6.TY, zh]);
    const hit = rr.intersect(r.bed).volume();
    console.log('  back bed ml', (r.bed.volume() / 1000).toFixed(2), 'bodies', r.bed.decompose().length, 'guide', r.guide, 'rod in slots overlap', hit.toFixed(4), 'top', r.zt.toFixed(2), r.warn);
    if (r.bed.decompose().length !== 1 || r.guide !== null || hit > 1e-3) fail('back bed check failed');
    save(`v6-back-bed-${top}`, r.bed);
  }
}
{ const r = V.holeRod(), bb = r.boundingBox(); console.log('hole rod ml', (r.volume() / 1000).toFixed(2), 'bodies', r.decompose().length, 'bbox', JSON.stringify(bb)); if (r.decompose().length !== 1 || bb.min[2] < -1e-6) fail('hole rod'); save('v6-hole-rod', r); }
for (const [mm, sh] of [[10, 'round'], [8, 'square']]) {
  const L = V.logoStamp(mm, sh), tl = L.tool, bb = tl.boundingBox();
  const pr = V.flip(tl, bb.max[2]), cs = pr.slice(0.3).decompose().map(c => ({ a: c.area(), b: c.bounds() })).sort((a, b) => a.a - b.a), d = cs[0].b;
  const dx = (d.min[0] + d.max[0]) / 2, dy = (d.min[1] + d.max[1]) / 2;
  console.log('logo stamp', mm, sh, 'bodies', tl.decompose().length, 'dot at', dx.toFixed(2), dy.toFixed(2));
  if (tl.decompose().length !== 1 || !(dx > 0 && dy < 0)) fail('logo stamp');
}
{ const w = V.wand(); console.log('edge wand bodies', w.decompose().length); if (w.decompose().length !== 1) fail('wand'); }
console.log('v6 parts OK');
