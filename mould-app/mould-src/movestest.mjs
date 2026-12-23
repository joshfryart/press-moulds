// shape moves check: no moves = same picture, every move on every kind of design is finite, in the frame and glides,
// real inserts build in one body. node mould-src/movestest.mjs [px]
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
globalThis.window = globalThis;
for (const f of ['core.js', 'v5b.js', 'moves.js', 'mix.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B, X = globalThis.MouldMix, W = globalThis.MouldMoves;
await V.init(factory); V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
let bad = 0; const fail = m => { console.log('  BAD', m); bad++; };
const HEX = 'cos(x) + cos(0.5 x + 0.866 y) + cos(0.5 x - 0.866 y) = -0.95', CHL = 'cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0';
const st = (text, dom, o) => { const k = C.parse(text).kind; return Object.assign({ text, params: {}, domain: dom ? { [k]: dom } : {}, layers: [], mix_zoom: 100, rotate_deg: 0 }, o); };
const hexD = { x: [-12, 12], y: [-12, 12] }, chlD = { x: [-3.1416, 3.1416], y: [-3.1416, 3.1416] };
const D = {
  polar: st('r = 1 + 0.6 cos(5 theta)'), parametric: st('x = cos(t) + 0.5 cos(4 t); y = sin(t) - 0.5 sin(4 t)', { t: [0, 6.2832] }), explicit: st('y = sin(2 x) + 0.4 sin(7 x)', { x: [-6, 6] }),
  implicit: st(HEX, hexD), figure: st('(x^2 + y^2)^2 - 2 (x^2 - y^2) = 1', { x: [-2, 2], y: [-2, 2] }), surface: st('z = sin(3 x) cos(2 y)', { x: [-3, 3], y: [-3, 3] }),
  mix: st(CHL, chlD, { layers: [Object.assign(X.newLayer('Rose', 'r = cos(5 theta)', {}, null), { size: 40, zoom: 38 })] }),
  morph: st(CHL, chlD, { layers: [Object.assign(X.newLayer('Hex', HEX, {}, hexD), { win: 'fade', dir: 'even', soft: 50, zoom: 100 })] }),
};
{ const b = X.bake(D.mix, 1500); D.baked = st(CHL, chlD, { baked: { id: 'b', lines: b.lines, from: [] } }); }
// 1. no moves: the same lines as the plain sample
for (const k of ['polar', 'parametric', 'explicit', 'implicit', 'figure', 'surface']) {
  const s = D[k], sp = C.parse(s.text), a = JSON.stringify(C.sample(sp, {}, s.domain[sp.kind], 700));
  if (JSON.stringify(X.sample(s, 700)) !== a || JSON.stringify(X.sample(Object.assign({ moves: [] }, s), 700)) !== a) fail('no moves differs: ' + k);
}
for (const k of ['mix', 'baked', 'morph']) if (JSON.stringify(X.sample(D[k], 700)) !== JSON.stringify(X.sample(Object.assign({}, D[k], { moves: [] }), 700)) || X.own(st(HEX)) ) fail('no moves differs: ' + k);
// 2. a small picture of a sample: soft lines, or heights 0..1
const R = 64;
function pic(s) {
  if (s.surf) { const { Z, m } = s.surf; let lo = Infinity, hi = -Infinity; for (const v of Z) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const o = new Float32Array(R * R); for (let i = 0; i < R; i++) for (let j = 0; j < R; j++) o[i * R + j] = (Z[Math.floor((i + 0.5) / R * m) * m + Math.floor((j + 0.5) / R * m)] - lo) / (hi - lo || 1); return o; }
  const o = new Float32Array(R * R), w = 1.6;
  for (const l of s.lines) { if (X.isCorner(l)) continue; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * R) + 1;
    for (let q = 0; q <= n; q++) { const x = (a[0] + (b[0] - a[0]) * q / n + 1) / 2 * R - 0.5, y = (a[1] + (b[1] - a[1]) * q / n + 1) / 2 * R - 0.5;
      for (let r = Math.max(0, Math.ceil(y - w)); r <= Math.min(R - 1, y + w); r++) for (let c = Math.max(0, Math.ceil(x - w)); c <= Math.min(R - 1, x + w); c++) { const v = 1 - Math.hypot(c - x, r - y) / w; if (v > o[r * R + c]) o[r * R + c] = v; } } } }
  return o;
}
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const M = {
  sym: [{ k: 'sym', n: 6, m: 1, a: 20 }, 'a'], symTurn: [{ k: 'sym', n: 5, m: 0, a: 20 }, 'a'], twist: [{ k: 'twist', a: 90 }, 'a'], swirl: [{ k: 'swirl', a: -120 }, 'a'], bulge: [{ k: 'bulge', a: 0.6 }, 'a'], pinch: [{ k: 'bulge', a: -0.7 }, 'a'],
  wave: [{ k: 'wave', a: 0.15, f: 2, d: 30, p: 10 }, 'a'], ripple: [{ k: 'ripple', a: 0.1, f: 3, p: 0 }, 'a'], petal: [{ k: 'petal', a: 0.35, n: 5, p: 0 }, 'a'], stretch: [{ k: 'stretch', a: 0.35, d: 45 }, 'a'],
  echo: [{ k: 'echo', n: 3, s: 0.6, a: 30 }, 's'], ring: [{ k: 'ring', n: 2, r: 0.95, g: 0.12 }, 'r'],
};
const asDrawn = d => { const s = X.sample(d, 900, { grid: 230 }); return s.surf || X.own(d) ? s : Object.assign(s, { lines: X.unit(X.fin(s.lines)) }); };   // in the frame the engine puts it in
let worst = [0, ''];
for (const [dn, d] of Object.entries(D)) for (const [mn, [m, key]] of Object.entries(M)) {
  const name = dn + ' ' + mn, go = q => X.sample(Object.assign({}, d, { moves: [q] }), 900, { grid: 160 });
  try {
    const s = go(m), r = W.KINDS[m.k].num[key], step = (r[1] - r[0]) / 2880;
    if (s.surf) { if (!s.surf.Z.every(isFinite)) fail(name + ' height not finite'); }
    else {
      let n = 0; for (const l of s.lines) for (const p of l) { n++; if (!(Math.abs(p[0]) <= 1.0001 && Math.abs(p[1]) <= 1.0001)) { fail(name + ' outside the frame'); break; } }
      if (n < 60) fail(name + ' nearly empty');
      if (s.depths && s.depths.length !== s.lines.length) fail(name + ' depths');
    }
    const p = pic(s), e = diff(p, pic(go(Object.assign({}, m, { [key]: m[key] + step })))); let on = 0; for (const v of p) on += v; on /= p.length;
    if (on < 0.02) fail(name + ' bare'); const rel = e / on; if (rel > worst[0]) worst = [rel, name];
    if (rel > 0.06) fail(name + ' jumps ' + rel.toFixed(3));
    // starting from nothing: a tiny amount leaves the picture as it was
    if (key === 'a' && m.k !== 'sym') { const z = diff(pic(go(Object.assign({}, m, { a: 1e-4 }))), pic(asDrawn(d))); if (z / on > (s.surf ? 0.04 : 0.1)) fail(name + ' does not start from the plain picture ' + (z / on).toFixed(3)); }
  } catch (e) { fail(name + ': ' + e.message); }
}
console.log('biggest change for one small step', worst[0].toFixed(3), worst[1]);
// the turn: after the moves for a single design, same way round as the engine's own
for (const mirror of [false, true]) {
  const o = { style: 'raised', amp_mm: 0.6, line_mm: 0.8, px: 0.3, mirror }, s = Object.assign({}, D.surface, { rotate_deg: 35, mirror }), go = (smp, rot) => V.build(smp, Object.assign({}, o, V.v6Opts('full'), { rotate_deg: rot, mirror }), false).field.H;
  const a = go(X.sample(s, 0), 35), b = go(X.sample(Object.assign({ moves: [{ k: 'twist', a: 0 }] }, s), 0), 0), e = diff(a, b); console.log('turned surface, mirror', mirror, 'mean height change', e.toFixed(4)); if (e > 0.03) fail('turn differs');
}
// 3. words, clean, bake
if (W.clean([{ k: 'sym', n: 99, a: 200 }, { k: 'x' }, null, 5, { k: '__proto__' }, { k: 'twist', a: 'q' }, { k: 'wave' }, { k: 'ring' }, { k: 'echo' }]).map(m => m.k + (m.n || '') + (m.k === 'sym' ? m.a : '')).join() !== 'sym12-160,twist,wave,ring1') fail('clean');
const two = [{ k: 'twist', a: 40 }, { k: 'sym', n: 6, m: 1, a: 0 }];
if (W.label(two) !== 'twist 40°, 6-fold mirror') fail('label ' + W.label(two));
if (X.formulaOf(Object.assign({}, D.polar, { moves: two })) !== D.polar.text + '  ·  twist 40°, 6-fold mirror' || X.formulaOf({ text: '', moves: two }) !== '') fail('formula text');
{ const k = X.bake(Object.assign({}, D.implicit, { moves: two }), 1500), e = diff(pic(X.sample(Object.assign({}, D.implicit, { moves: two }), 1500)), pic(X.sample(st(HEX, hexD, { baked: { id: 'z', lines: k.lines, from: [] } }), 0))); if (e > 0.02) fail('bake differs ' + e); }
let sd = 5; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
for (let i = 0; i < 60; i++) { const ks = Object.keys(D), k = ks[i % ks.length], mv = [W.rand(rnd), W.rand(rnd), W.rand(rnd)].slice(0, 1 + i % 3); if (JSON.stringify(W.clean(mv)) !== JSON.stringify(mv)) fail('rand not clean'); try { X.sample(Object.assign({}, D[k], { moves: mv }), 600, { grid: 100 }); } catch (e) { fail(k + ' ' + W.label(mv) + ': ' + e.message); } }
// 4. speed
for (const [n, k, mv] of [['plain x, y', 'implicit', []], ['x, y + 2 moves', 'implicit', two], ['mix + 2 moves', 'mix', two], ['polar + 2 moves', 'polar', two], ['surface + 2 moves', 'surface', two]]) {
  const t = g => { const q = Object.assign({}, D[k], { moves: mv }); X.sample(q, 1500, g && { grid: g }); const a = performance.now(); for (let i = 0; i < 4; i++) X.sample(q, g === 120 ? 600 : 1500, g && { grid: g }); return ((performance.now() - a) / 4).toFixed(0) + ' ms'; };
  console.log(n.padEnd(20), 'grid 120:', t(120), ' grid 320:', t(320), ' full:', t(0));
}
// 5. real inserts
const px = +(process.argv[2] || 0.12);
for (const [k, mv] of [['polar', [M.twist[0], M.ring[0]]], ['implicit', [M.sym[0], M.petal[0]]], ['surface', [M.swirl[0], M.sym[0], M.ring[0]]], ['mix', [M.wave[0]]], ['baked', [M.bulge[0], M.echo[0]]]]) {
  const b = V.build(X.sample(Object.assign({}, D[k], { moves: mv, rotate_deg: 15 }), 1500), Object.assign({ style: 'raised', amp_mm: 0.6, line_mm: 0.8, px }, V.v6Opts('full')), true), i = b.info;
  console.log(k, '|', W.label(mv), '| bodies', i.bodies, 'wall over hole', i.wallTop.toFixed(2), b.warn.join('; ')); if (i.bodies !== 1 || i.wallTop < 1.4) fail('insert'); V.free(b.face);
}
if (bad) { console.log('MOVES FAILED', bad); process.exit(1); }
console.log('moves OK');
