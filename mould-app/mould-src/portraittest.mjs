// Portrait check: the round 7 recipe (portrait-core.js) on a made-up head runs, stays inside the pendant and 1.8 mm,
// and lands on the Draw blank as a drawing the design can use. node mould-src/portraittest.mjs
import fs from 'fs';
const here = new URL('.', import.meta.url).pathname;
for (const f of ['earshapes.js', 'core.js', 'v5b.js', 'pen-core.js', 'portrait-core.js']) (0, eval)(fs.readFileSync(here + f, 'utf8').replace('window.EAR_SHAPES', 'globalThis.EAR_SHAPES'));
const P = globalThis.MouldPortraitCore, C = globalThis.MouldPenCore, V = globalThis.V5B;
const fail = m => { throw new Error(m); };
const { NX, NY, DSIZE } = P;
// crop rule round trip
const c = P.cropFor(223, 100.5, 45), e = P.eyesOf(c);
if (Math.abs(e.ex - 223) > 1e-9 || Math.abs(e.ey - 100.5) > 1e-9 || Math.abs(e.d - 45) > 1e-9) fail('crop round trip');
if (Math.abs(c.w / c.h - 28 / 32) > 1e-9) fail('crop shape');
// marked eyes: level eyes give the same crop as the face finder's rule; a tilted pair turns the crop so both eyes land on the marks
{ const a = P.cropEyes({ x: 200.5, y: 100.5 }, { x: 245.5, y: 100.5 });
  for (const k of ['x', 'y', 'w', 'h']) if (Math.abs(a[k] - c[k]) > 1e-9) fail('level eyes crop ' + k);
  const th = 0.4, L = { x: 300 - 30 * Math.cos(th), y: 200 - 30 * Math.sin(th) }, R = { x: 300 + 30 * Math.cos(th), y: 200 + 30 * Math.sin(th) };
  const t2 = P.cropEyes(L, R), qL = P.toCrop(t2, L), qR = P.toCrop(t2, R), eu = 0.5 / P.CROP.H * 32 / 28, ev = 0.5 - P.CROP.DY / P.CROP.H;
  if (Math.abs(t2.a - th) > 1e-9 || Math.abs(qL.u - (0.5 - eu)) > 1e-9 || Math.abs(qR.u - (0.5 + eu)) > 1e-9 || Math.abs(qL.v - ev) > 1e-9 || Math.abs(qR.v - ev) > 1e-9) fail('tilted eyes crop');
  const back = P.toPhoto(t2, qL.u, qL.v); if (Math.hypot(back.x - L.x, back.y - L.y) > 1e-9) fail('crop point round trip');
  const t3 = P.cropEyes(L, R, { tilt: 0.1, zoom: 1.5, off: [0.1, -0.05] }); if (Math.abs(t3.a - 0.3) > 1e-9 || Math.abs(t3.h - 1.5 * a.h * 60 / 45) > 1e-6) fail('tilt and zoom');
  // a turned crop samples the turned picture: a bar along the eye line comes out level
  const W2 = 400, H2 = 400, im = new Uint8ClampedArray(W2 * H2 * 4).fill(255);
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const X = x - 300, Y = y - 200, along = X * Math.cos(th) + Y * Math.sin(th), across = -X * Math.sin(th) + Y * Math.cos(th); if (Math.abs(across) < 3 && Math.abs(along) < 40) im.fill(0, (y * W2 + x) * 4, (y * W2 + x) * 4 + 3); }
  const o = P.cropRGBA(im, W2, H2, t2, 320), row = Math.round(ev * o.h); let dark = 0, off = 0;
  for (let i = 0; i < o.w; i++) { if (o.rgba[(row * o.w + i) * 4] < 128) dark++; if (o.rgba[((row + 12) * o.w + i) * 4] < 128) off++; }
  if (dark < 0.15 * o.w || off > 0) fail('turned crop ' + dark + ' ' + off); }
// a made-up photo: light head on a dark ground, two eyes and a mouth
const W = 210, H = 240, rgba = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = (y * W + x) * 4, r = ((x - 105) / 62) ** 2 + ((y - 115) / 80) ** 2;
  let v = r < 1 ? 200 - 40 * r : 40; if (((x - 82) ** 2 + (y - 100) ** 2) < 49 || ((x - 128) ** 2 + (y - 100) ** 2) < 49) v = 50; if (Math.abs(y - 160) < 3 && Math.abs(x - 105) < 18) v = 90;
  rgba[q] = v; rgba[q + 1] = v * 0.9; rgba[q + 2] = v * 0.8; rgba[q + 3] = 255; }
const cr = P.cropRGBA(rgba, W, H, { x: -10, y: -10, w: W + 20, h: (W + 20) * 32 / 28 }, 300);
if (cr.w !== 263 || cr.h !== 300) fail('crop size ' + cr.w + 'x' + cr.h);
const { x, grey } = P.inputs(cr.rgba, cr.w, cr.h);
if (x.length !== 3 * DSIZE * DSIZE || grey.length !== NX * NY) fail('input sizes');
// made-up depth: a head shaped dome (what the depth model gives: near = high)
const dep = new Float32Array(DSIZE * DSIZE);
for (let y = 0; y < DSIZE; y++) for (let x2 = 0; x2 < DSIZE; x2++) { const r = ((x2 - 259) / 150) ** 2 + ((y - 280) / 190) ** 2; dep[y * DSIZE + x2] = r < 1 ? 5 + 3 * Math.sqrt(1 - r) : 1 + y / DSIZE; }
let t = Date.now(); const stages = [];
const s = await P.sculpt(dep, grey, w => { stages.push(w); });
const Hm = await P.finish(s.H, w => { stages.push(w); });
const ms = Date.now() - t;
if (stages.join() !== 'depth,detail,solve,shape,finish,smooth') fail('stages ' + stages);
const ins = P.inside(); let mx = 0, out = 0, face = 0;
for (let k = 0; k < Hm.length; k++) { if (!(Hm[k] >= 0)) fail('bad height'); mx = Math.max(mx, Hm[k]); if (!ins[k] && Hm[k] !== 0) out++; }
for (let y = 0; y < NY; y++) for (let x2 = 0; x2 < NX; x2++) if (((x2 - 280) / 125) ** 2 + ((y - 360) / 165) ** 2 < 0.8) face = Math.max(face, Hm[y * NX + x2]);
if (mx > 1.8 + 1e-9) fail('too high ' + mx);
if (out) fail(out + ' cells outside the pendant');
if (Math.abs(face - 1.8) > 0.02) fail('face top ' + face);
const share = P.subjectShare(s.mask); if (share < 0.8) fail('subject ' + share);
// onto the Draw blank
const T = C.template({ ptype: 'pendant', top: 'full' }, V), L = P.toLayer(Hm, T);
let lo = 9, hi = -9; for (let k = 0; k < T.N; k++) { if (L[k] < -T.cut[k] - 1e-6 || L[k] > 1) fail('layer range'); if (!T.live[k] && L[k]) fail('dead cell'); lo = Math.min(lo, L[k]); hi = Math.max(hi, L[k]); }
if (hi < 0.95) fail('layer top ' + hi);
const d = new C.Doc(T, 0.8); d.L.p.set(L); d.L.a.fill(1); d.touch();
const art = C.toArt(d, 'portrait-test');
if (!art || art.on.ptype !== 'pendant' || art.on.top !== 'full') fail('art');
// Tank's steps: close-ups, unstretch, found lines, pupils, border; a fake depth tool that gives the same dome for any box
{ const runs = [], says = [], run = async xx => { runs.push(xx.length); return dep; };
  const g2 = p => { const q = P.toCrop({ x: -10, y: -10, w: W + 20, h: (W + 20) * 32 / 28, a: 0 }, p); return { x: q.u * NX, y: q.v * NY }; };
  const e2 = { L: g2({ x: 82, y: 100 }), R: g2({ x: 128, y: 100 }) };
  for (const pet of [false, true]) { runs.length = 0; says.length = 0;
    const b = await P.prepare(cr.rgba, cr.w, cr.h, e2, run, { pet, say: async (w, n) => { says.push(n ? w + ':' + n : w); } });
    if (runs.length !== 4 || runs.some(n => n !== 3 * DSIZE * DSIZE)) fail('model runs ' + runs);
    if (!says.includes('read') || !says.includes('close:eyeL') || !says.includes('close:nose') || says[says.length - 1] !== 'find') fail('steps ' + says);
    for (const k of ['lines', 'edges']) if (!b[k] || b[k].length !== NX * NY) fail('found ' + k);
    if (!b.lines.some(v => v > 0.1)) fail('no lines found (mouth bar)');
    for (const f of [{}, { lines: 0, edges: 0, marks: 0, pupils: 0 }, { lines: 1, edges: 1, marks: 1, pupils: 1, edge: 'border' }]) {
      const r = P.features(b, f); let top = 0;
      for (let k = 0; k < r.H.length; k++) { if (!(r.H[k] >= 0)) fail('bad height ' + JSON.stringify(f)); if (!ins[k] && r.H[k]) fail('outside ' + JSON.stringify(f)); top = Math.max(top, r.H[k]); }
      if (top > 1.8 + 1e-9 || top < 0.5) fail('top ' + top + ' ' + JSON.stringify(f));
      if (f.lines === 1 && r.eyes.length !== 2) fail('pupils'); }
    // sliders are fast: the slow part is kept
    const t1 = Date.now(); for (let i = 0; i < 3; i++) P.features(b, { lines: i / 3 }); const per = (Date.now() - t1) / 3; if (per > 4000) fail('slider too slow ' + per);
    const Hb = P.features(b, { edge: 'border' }).H, Hp = P.features(b, { edge: 'plain' }).H;
    let ring = 0; for (let k = 0; k < Hb.length; k++) if (ins[k] && Hb[k] > Hp[k] + 0.3) ring++; if (ring < 1000) fail('border ring ' + ring); }
}
// photo notes
if (P.photoNotes(new Float32Array(100).fill(0.05), 10, 10).length < 1) fail('dark photo note');
if (P.photoNotes(Float32Array.from({ length: 100 }, (_, i) => i % 2 ? 0.2 : 0.8), 10, 10, 60).length) fail('good photo gave a note');
console.log(`portrait ok: ${ms} ms, face top ${face.toFixed(2)} mm, subject ${share.toFixed(2)}, layer ${lo.toFixed(2)}..${hi.toFixed(2)}, art ${art.w}x${art.h}`);
