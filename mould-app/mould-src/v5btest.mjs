import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
for (const f of ['core.js', 'v5b.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B;
await V.init(factory);
V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
const shapes = process.argv[2] ? process.argv[2].split(',') : ['Disc'];
const px = +(process.argv[3] || 0.06);
let t = Date.now();
for (const sh of shapes) {
  const sp = V.shared(sh);
  console.log(sh, 'die ml', (sp.die.volume() / 1000).toFixed(2), 'post ml', (sp.post.volume() / 1000).toFixed(2), 'bbox', JSON.stringify(sp.die.boundingBox()), Date.now() - t, 'ms'); t = Date.now();
  for (const [n, txt, style] of [['rose', 'r = 1 + cos(5 theta)', 'carved'], ['waves', 'z = a sin(3x) cos(3y)', 'raised']]) {
    const smp = C.sample(C.parse(txt), {}, null, 600);
    const b = V.build(smp, { shape: sh, style, px }, true);
    const i = b.info;
    console.log(' ', n, 'ml', i.ml.toFixed(2), 'pinFaceZ', i.pinFaceZ, 'skin', i.skin.toFixed(2), 'sheet', i.sheet.toFixed(2), 'clay', i.clay_cm3.toFixed(2), 'slope', i.slope.toFixed(1),
      'bodies', i.bodies, 'overlap', i.overlap.toExponential(1), 'bbox', i.bbox.map(v => v.toFixed(2)).join(','), b.warn, Date.now() - t, 'ms'); t = Date.now();
    if (process.env.OUT) fs.writeFileSync(`${process.env.OUT}/${sh}_${n}.json`, JSON.stringify(V.meshOf(V.flip(b.face, V.ZB)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v));
  }
  { const b = V.build(C.sample(C.parse('r = 1 + cos(5 theta)'), {}, null, 600), { shape: sh, style: 'carved', px }, false), r = V.backBed(b.field, {});
    console.log('  back bed ml', (r.bed.volume() / 1000).toFixed(2), 'bodies', r.bed.decompose().length, 'guide ml', (r.guide.volume() / 1000).toFixed(2), 'bodies', r.guide.decompose().length, 'top', r.zt.toFixed(2), r.warn);
    if (r.bed.decompose().length !== 1 || r.guide.decompose().length !== 1) throw new Error('back bed or guide is not one body'); }
  if (process.env.OUT) { fs.writeFileSync(`${process.env.OUT}/${sh}_die.json`, JSON.stringify(V.meshOf(V.flip(sp.die, V.ZDT)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v)); }
}
{ const w = V.wand(); console.log('edge wand ml', (w.volume() / 1000).toFixed(2), 'bodies', w.decompose().length); if (w.decompose().length !== 1) throw new Error('wand is not one body'); }
if (process.env.CUSTOM) {
  for (const txt of process.env.CUSTOM.split(';')) {
    const o = V.fitOutline(C.sample(C.parse(txt), {}, null, 1500).lines);
    const sp = V.shared(o.key);
    const b = V.build(C.sample(C.parse('r = 1 + cos(5 theta)'), {}, null, 600), { shape: o.key, px: 0.08 }, true);
    console.log('custom', txt, o.key, o.ring.length, 'pts die', (sp.die.volume() / 1000).toFixed(2), 'face', b.info.ml.toFixed(2), 'bodies', b.info.bodies, 'overlap', b.info.overlap.toExponential(1), b.warn, o.warn);
    if (process.env.OUT) { const n = txt.replace(/[^a-z0-9]/gi, '').slice(0, 12);
      fs.writeFileSync(`${process.env.OUT}/C_${n}_die.json`, JSON.stringify(V.meshOf(V.flip(sp.die, V.ZDT)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v));
      fs.writeFileSync(`${process.env.OUT}/C_${n}_rose.json`, JSON.stringify(V.meshOf(V.flip(b.face, V.ZB)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v)); }
  }
}
