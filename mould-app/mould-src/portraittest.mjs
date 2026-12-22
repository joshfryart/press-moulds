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
// photo notes
if (P.photoNotes(new Float32Array(100).fill(0.05), 10, 10).length < 1) fail('dark photo note');
if (P.photoNotes(Float32Array.from({ length: 100 }, (_, i) => i % 2 ? 0.2 : 0.8), 10, 10, 60).length) fail('good photo gave a note');
console.log(`portrait ok: ${ms} ms, face top ${face.toFixed(2)} mm, subject ${share.toFixed(2)}, layer ${lo.toFixed(2)}..${hi.toFixed(2)}, art ${art.w}x${art.h}`);
