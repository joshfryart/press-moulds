import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
for (const f of ['core.js', 'v5b.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B;
await V.init(factory);
V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
const shapes = process.argv[2] ? process.argv[2].split(',') : ['Disc'];
const px = +(process.argv[3] || 0.06), HOLE = +process.env.HOLE || 2.5;   // HOLE: cord hole mm
let t = Date.now();
for (const sh of shapes) {
  const sp = V.shared(sh, HOLE);
  console.log(sh, 'die ml', (sp.die.volume() / 1000).toFixed(2), 'post ml', (sp.post.volume() / 1000).toFixed(2), 'bbox', JSON.stringify(sp.die.boundingBox()), Date.now() - t, 'ms'); t = Date.now();
  for (const [n, txt, style] of [['rose', 'r = 1 + cos(5 theta)', 'carved'], ['waves', 'z = a sin(3x) cos(3y)', 'raised']]) {
    const smp = C.sample(C.parse(txt), {}, null, 600);
    const b = V.build(smp, { shape: sh, style, px, hole_mm: HOLE }, true);
    const i = b.info;
    console.log(' ', n, 'ml', i.ml.toFixed(2), 'pinFaceZ', i.pinFaceZ, 'skin', i.skin.toFixed(2), 'sheet', i.sheet.toFixed(2), 'clay', i.clay_cm3.toFixed(2), 'slope', i.slope.toFixed(1),
      'bodies', i.bodies, 'overlap', i.overlap.toExponential(1), 'bbox', i.bbox.map(v => v.toFixed(2)).join(','), b.warn, Date.now() - t, 'ms'); t = Date.now();
    if (process.env.OUT) fs.writeFileSync(`${process.env.OUT}/${sh}_${n}.json`, JSON.stringify(V.meshOf(V.flip(b.face, V.ZB)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v));
  }
  { const b = V.build(C.sample(C.parse('r = 1 + cos(5 theta)'), {}, null, 600), { shape: sh, style: 'carved', px, hole_mm: HOLE }, false), r = V.backBed(b.field, {});
    console.log('  back bed ml', (r.bed.volume() / 1000).toFixed(2), 'bodies', r.bed.decompose().length, 'guide ml', (r.guide.volume() / 1000).toFixed(2), 'bodies', r.guide.decompose().length, 'top', r.zt.toFixed(2), r.warn);
    if (r.bed.decompose().length !== 1 || r.guide.decompose().length !== 1) throw new Error('back bed or guide is not one body'); }
  if (process.env.OUT) { fs.writeFileSync(`${process.env.OUT}/${sh}_die.json`, JSON.stringify(V.meshOf(V.flip(sp.die, V.ZDT)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v)); }
}
for (const [mm, sh] of [[10, 'round'], [8, 'square'], [14, 'round']]) {
  const L = V.logoStamp(mm, sh), t = L.tool, bb = t.boundingBox();
  // press pose: turned over. The last slice above the tip is the logo as it lands in the clay: the dot (smallest island) must be bottom right
  const pr = V.flip(t, bb.max[2]), cs = pr.slice(0.3).decompose().map(c => ({ a: c.area(), b: c.bounds() })).sort((a, b) => a.a - b.a), d = cs[0].b;
  const dx = (d.min[0] + d.max[0]) / 2, dy = (d.min[1] + d.max[1]) / 2;
  console.log('logo stamp', mm, sh, 'ml', (t.volume() / 1000).toFixed(2), 'bodies', t.decompose().length, 'logo', L.logo_mm.map(v => v.toFixed(1)).join('x'), 'line', L.line.toFixed(2), 'dot at', dx.toFixed(2), dy.toFixed(2), 'islands', cs.length);
  if (t.decompose().length !== 1) throw new Error('logo stamp is not one body');
  if (!(dx > 0 && dy < 0)) throw new Error('logo dot is not bottom right in the clay');
}
{ const w = V.wand(); console.log('edge wand ml', (w.volume() / 1000).toFixed(2), 'bodies', w.decompose().length); if (w.decompose().length !== 1) throw new Error('wand is not one body'); }
if (process.env.CUSTOM) {
  for (const txt of process.env.CUSTOM.split(';')) {
    const o = V.fitOutline(C.sample(C.parse(txt), {}, null, 1500).lines);
    const sp = V.shared(o.key, HOLE);
    const b = V.build(C.sample(C.parse('r = 1 + cos(5 theta)'), {}, null, 600), { shape: o.key, px: 0.08, hole_mm: HOLE }, true);
    console.log('custom', txt, o.key, o.ring.length, 'pts die', (sp.die.volume() / 1000).toFixed(2), 'face', b.info.ml.toFixed(2), 'bodies', b.info.bodies, 'overlap', b.info.overlap.toExponential(1), b.warn, o.warn);
    if (process.env.OUT) { const n = txt.replace(/[^a-z0-9]/gi, '').slice(0, 12);
      fs.writeFileSync(`${process.env.OUT}/C_${n}_die.json`, JSON.stringify(V.meshOf(V.flip(sp.die, V.ZDT)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v));
      fs.writeFileSync(`${process.env.OUT}/C_${n}_rose.json`, JSON.stringify(V.meshOf(V.flip(b.face, V.ZB)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v)); }
  }
}
if (process.env.SIZED) {   // smaller products: SIZED="Heart:0.7:4,Disc:0.55:4" (outline:scale:rim mm)
  for (const it of process.env.SIZED.split(',')) {
    const [base, sc, tr] = it.split(':'), o = V.sized(base, +sc, false), sp = V.shared(o.key, HOLE);
    for (const [n, txt, style] of [['rose', 'r = 1 + cos(5 theta)', 'carved'], ['waves', 'z = a sin(3x) cos(3y)', 'raised']]) {
      const b = V.build(C.sample(C.parse(txt), {}, null, 600), { shape: o.key, style, px, t_rim: +tr, fill_pct: 92 * o.s, off_y: o.oy, hole_mm: HOLE }, true), i = b.info;
      console.log('sized', it, o.key, n, 'sym', V.symmetric(o.key), 'die', (sp.die.volume() / 1000).toFixed(2), 'face ml', i.ml.toFixed(2), 'rim', i.rim.toFixed(1), 'sheet', i.sheet.toFixed(2), 'skin', i.skin.toFixed(2),
        'bodies', i.bodies, 'overlap', i.overlap.toExponential(1), 'bbox', i.bbox.map(v => v.toFixed(1)).join(','), b.warn);
      if (i.bodies !== 1 || i.overlap > 1e-3) throw new Error('sized insert does not fit');
      if (process.env.OUT) fs.writeFileSync(`${process.env.OUT}/S_${base}${sc}_${n}.json`, JSON.stringify(V.meshOf(V.flip(b.face, V.ZB)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v));
    }
    const r = V.backBed(V.build(C.sample(C.parse('r = 1 + cos(5 theta)'), {}, null, 600), { shape: o.key, px, t_rim: +tr, hole_mm: HOLE }, false).field, {});
    console.log('  bed bodies', r.bed.decompose().length, 'guide bodies', r.guide.decompose().length, r.warn);
    if (process.env.OUT) fs.writeFileSync(`${process.env.OUT}/S_${base}${sc}_die.json`, JSON.stringify(V.meshOf(V.flip(sp.die, V.ZDT)), (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v));
  }
}
if (process.env.NOBAIL) {   // bail-less pieces: NOBAIL="Disc:1:5.5:magnet,Heart:0.7:4:button"
  for (const it of process.env.NOBAIL.split(',')) {
    const [base, sc, tr, kind] = it.split(':'), o = V.sized(base, +sc, false, true), sp = V.shared(o.key, HOLE);
    const b = V.build(C.sample(C.parse('r = 1 + cos(5 theta)'), {}, null, 600), { shape: o.key, style: 'carved', px, t_rim: +tr, fill_pct: 92 * o.s, off_y: o.oy, well: kind === 'button' }, true), i = b.info;
    const r = V.backBed(b.field, { kind, mag_d: 10, mag_t: 2, holes: 4 });
    console.log('nobail', it, o.key, 'die', (sp.die.volume() / 1000).toFixed(2), 'face', i.ml.toFixed(2), 'bodies', i.bodies, 'overlap', i.overlap.toExponential(1), 'bbox', i.bbox.map(v => v.toFixed(1)).join(','), b.warn,
      '| bed', r.bed.decompose().length, 'guide', r.guide.decompose().length, 'tool', r.tool ? r.tool.decompose().length + ' ' + (r.tool.volume() / 1000).toFixed(2) + 'ml' : '-', r.warn);
    if (i.bodies !== 1 || i.overlap > 1e-3 || r.bed.decompose().length !== 1 || r.guide.decompose().length !== 1 || (r.tool && r.tool.decompose().length !== 1)) throw new Error('bail-less part check failed');
  }
}
