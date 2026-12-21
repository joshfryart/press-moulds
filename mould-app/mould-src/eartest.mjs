// v6 earring check: every ready shape's bottom half is one body and clears the post; its insert (plain and with Dunes,
// carved 0.5 mm) is one body, clears the bottom half and post over the full stroke, and leaves >= 1.6 mm of clay round the hook.
// node mould-src/eartest.mjs [px] [all]   OUT=dir writes meshes. Without 'all' only a few shapes get a design.
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
for (const f of ['earshapes.js', 'core.js', 'v5b.js']) (0, eval)(fs.readFileSync(here + f, 'utf8').replace('window.EAR_SHAPES', 'globalThis.EAR_SHAPES'));
const C = globalThis.MouldCore, V = globalThis.V5B;
await V.init(factory);
const px = +(process.argv[2] || 0.1), all = process.argv[3] === 'all', out = process.env.OUT;
const save = (n, m) => out && fs.writeFileSync(`${out}/${n}.stl`, C.stl(V.tidy(V.meshOf(m))));
const fail = m => { throw new Error(m); };
const dunes = C.sample(C.parse('2cos( x) + 4cos(3 y) = 0.4'), {}, null, 600);
const plain = { kind: 'implicit', lines: [[[100, 100], [100.1, 100]]] };
const ready = V.earShapes().filter(e => !e.soon);
if (ready.length !== 19) fail('expected 19 ready earring shapes, got ' + ready.length);
let t = Date.now();
for (const [i, e] of ready.entries()) {
  const sp = V.earDie(e.name), db = sp.die.decompose().length;
  let po = 0; for (const s of [0, V.STROKE / 2, V.STROKE]) po = Math.max(po, sp.post.translate([0, 0, -s]).intersect(sp.die).volume());
  if (db !== 1) fail(e.name + ': bottom half is not one body');
  if (po > 1e-3) fail(e.name + ': post hits the bottom half');
  const designs = [['dunes', dunes]]; if (all || i < 3) designs.unshift(['plain', plain]);
  for (const [dn, smp] of (all || i % 4 === 0 ? designs : [])) {
    const b = V.earBuild(smp, { ear: e.name, style: 'carved', amp_mm: 0.5, line_mm: 1.0, fill_pct: 96, rotate_deg: 130, px }, true), I = b.info;
    console.log(e.name, dn, 'die ml', (sp.die.volume() / 1000).toFixed(2), 'insert ml', I.ml.toFixed(2), 'bodies', I.bodies, 'overlap', I.overlap.toExponential(1),
      'hook wall', I.hookWall.toFixed(2), 'min clay', I.minClay.toFixed(2), 'release', I.release.spots.length, 'clay g', (I.clay_cm3 * 1.35).toFixed(2), Date.now() - t, 'ms'); t = Date.now();
    if (I.bodies !== 1) fail(e.name + ': insert is not one body');
    if (I.overlap > 1e-3) fail(e.name + ': insert hits the bottom half or post');
    if (I.hookWall < 1.6) fail(e.name + ': clay round the hook under 1.6 mm');
    save(`${e.name}-${dn}-insert`, V.flip(b.face, V.ZB)); V.free(b.face);
  }
  save(`${e.name}-bottom-half`, V.flip(sp.die, V.ZDT));
}
console.log('earrings ok');
