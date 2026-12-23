// node mould-src/evoviewtest.mjs [n]: the fast clay picture against the real build. Same place and shape, press guess, diff scale, speed.
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
globalThis.window = globalThis;
let seed = 2024; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = Math.floor(rnd() * 4294967296); return a; } } });
for (const f of ['core.js', 'earshapes.js', 'v5b.js', 'pen-core.js', 'moves.js', 'mix.js', 'random.js', 'evoview.js']) if (fs.existsSync(here + f)) (0, eval)(fs.readFileSync(here + f, 'utf8').replace('G.V5B = {', 'G.V5B = { field0: field, release0: releaseCheck,'));   // the raw height map, without the slow 3D part
const C = globalThis.MouldCore, V = globalThis.V5B, X = globalThis.MouldMix, E = globalThis.MouldEvoView, R = globalThis.MouldRandom;
await V.init(factory); V.setDisc(JSON.parse(fs.readFileSync(here + 'hand_press_disc.json')));
let bad = 0; const need = (ok, m) => { if (!ok) { bad++; console.log('  BAD: ' + m); } };
const base = { ptype: 'pendant', top: 'band', style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0, params: {}, domain: {}, layers: [], mix_zoom: 100 };
const mk = (text, dom, o) => Object.assign({}, base, { text, domain: dom ? { [C.parse(text).kind]: dom } : {} }, o);
const opts = (st, px) => { const o = { style: st.style, amp_mm: st.amp_mm, line_mm: st.line_mm, fill_pct: st.fill_pct, rotate_deg: X.own(st) ? 0 : st.rotate_deg, mirror: st.mirror, off_x: st.off_x, off_y: st.off_y, px };
  return st.ptype === 'ear6' ? Object.assign(o, { ear: st.ear, amp_mm: Math.min(st.amp_mm, 0.5) }) : Object.assign(o, V.v6Opts(st.top)); };
const build = (st, smp, px) => { const b = (st.ptype === 'ear6' ? V.earBuild : V.build)(smp, opts(st, px)); V.free(b.face); return b; };
const sq = L => ({ x: [-L, L], y: [-L, L] });

// 1. same ridges in the same place as the real height map (quick 128 px draft and 360 px picture)
const chl = 'cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0';
const D = [['rose, turned', mk('r = cos(5 theta)', null, { rotate_deg: 25 })], ['chladni', mk(chl, sq(3.1416))], ['carved, moved, mirrored', mk('r = 1 + 0.4 cos(7 theta) + 0.2 sin(theta)', null, { style: 'carved', mirror: true, off_x: 1.5, off_y: -2, fill_pct: 70 })],
  ['z waves', mk('z = sin(1.3 x) cos(1.1 y)')], ['no band', mk('x = sin(3 t), y = sin(4 t)', null, { top: 'full' })], ['earring', mk('r = cos(4 theta)', null, { ptype: 'ear6', ear: 'Arch', amp_mm: 0.5 })],
  ['mix', mk(chl, sq(3.1416), { layers: [X.newLayer('Rose', 'r = cos(4 theta)', {}, null)] })]];
for (const [name, st] of D) {
  const F = build(st, X.sample(st, 3000), 0.08).field, g = F.g, res = [];
  for (const px of [128, 360]) {
    const f = E.field(st, px), mid = f.ear ? 4 - f.amp / 2 : 2.9 + f.amp / 2; let i = 0, u = 0, e = 0;
    // each real cell takes the picture's height read between pixels
    for (let q = 0; q < g.N; q++) { if (!(F.dr[q] > 1.8)) continue;
      const cx = (g.X[q] - f.x0) / f.mm, cy = (f.y0 - g.Y[q]) / f.mm, c = Math.floor(cx), r = Math.floor(cy), a = cx - c, b = cy - r, k = r * px + c, h = (f.H[k] * (1 - a) + f.H[k + 1] * a) * (1 - b) + (f.H[k + px] * (1 - a) + f.H[k + px + 1] * a) * b;
      const A = h > mid, B = F.H[q] > mid; i += A && B; u += A || B; if (F.dr[q] < 2.4) e = Math.max(e, Math.abs(f.dr[Math.round(cy) * px + Math.round(cx)] - F.dr[q])); }
    res.push(i / u); need(i / u >= (px > 200 ? 0.9 : 0.8), name + ' does not match at ' + px); need(e < 0.75 * f.mm + 0.1, name + ' outline off by ' + e.toFixed(2) + ' mm');
  }
  console.log('match', name.padEnd(24), '128 px', res[0].toFixed(3), ' 360 px', res[1].toFixed(3));
}

// 2. press guess against the real release check: fine = at most 1 mm2 of risky spots (one long thin line is a single spot)
let n = 0, agree = 0, okBad = 0, thinN = 0, okN = 0, noOk = 0;
for (let i = 0, N = +(process.argv[2] || 20); i < N; i++) {
  const r = R.randomFormula(), st = mk(r.text, r.domain); st.params = r.params; if (i % 4 === 3) st.line_mm = 0.5;
  try { const smp = X.sample(st, 3000), spots = V.release0(V.field0(smp, opts(st, 0.07))).spots.reduce((a, q) => a + q.area, 0), f = E.field(st, 96), p = E.press(f), real = spots <= 1, mine = p.thin + p.gap <= E.PRESS.OK; if (i % 4 === 3) thinN++;
    n++; agree += real === mine; okN += mine; okBad += mine && !real; noOk += !mine && real; } catch (e) { if (!/nothing to draw|no real/.test(e.message)) throw e; }
}
console.log(`press: agrees ${agree} of ${n}; said fine ${okN}, of those ${okBad} not; said bad but fine ${noOk}; ${thinN} had 0.5 mm lines`);
need(agree / n >= 0.75, 'press guess'); 
const empty = E.press(E.field(mk('r = 1'), 96)), thin = E.press(E.field(mk('x = cos(t), y = sin(t)', null, { line_mm: 0.4, amp_mm: 0.8 }), 96)), rose = E.press(E.field(mk('r = 1 + 0.4 cos(5 theta)'), 96));
console.log('one ring', JSON.stringify(empty), '\n0.4 mm line', JSON.stringify(thin), '\nflower', JSON.stringify(rose));
need(!thin.ok, 'thin line passes'); need(rose.ok, 'plain flower fails');

// 3. diff scale
const pairs = [['same', 'r = 1 + 0.6 cos(5 theta)', 'r = 1 + 0.6 cos(5 theta)'], ['2% number', 'r = 1 + 0.6 cos(5 theta)', 'r = 1 + 0.612 cos(5 theta)'], ['10% number', 'r = 1 + 0.6 cos(5 theta)', 'r = 1 + 0.66 cos(5 theta)'],
  ['2% grid', chl, chl.replace(/5/g, '5.1'), sq(3.1416)], ['10% grid', chl, chl.replace(/5/g, '5.5'), sq(3.1416)], ['one petal more', 'r = 1 + 0.6 cos(5 theta)', 'r = 1 + 0.6 cos(6 theta)'],
  ['unrelated', 'r = 1 + 0.6 cos(5 theta)', 'x = sin(3 t), y = sin(4 t)'], ['unrelated 2', 'r = cos(3 theta)', 'r = theta', null], ['twist 20', chl, 0, sq(3.1416)], ['turn 5', chl, 1, sq(3.1416)]];
const sc = {};
for (const [name, a, b, dom] of pairs) {
  const A = mk(a, dom), B = typeof b === 'string' ? mk(b, dom) : Object.assign({}, A, b ? { rotate_deg: 5 } : { moves: [{ k: 'twist', a: 20 }] });
  sc[name] = E.diff(E.mini(A), E.mini(B)); console.log('diff', name.padEnd(16), sc[name].toFixed(3), name === 'twist 20' && !globalThis.MouldMoves ? '(moves.js not here yet)' : '');
}
{ const P = []; for (let i = 0; P.length < 24; i++) { const r = R.randomFormula(); try { P.push(E.mini(Object.assign(mk(r.text, r.domain), { params: r.params }))); } catch (e) {} }
  const d = []; for (let i = 0; i < 24; i++) for (let j = 0; j < i; j++) d.push(E.diff(P[i], P[j])); d.sort((a, b) => a - b); console.log('diff random pairs: low 10%', d[d.length / 10 | 0].toFixed(2), 'middle', d[d.length >> 1].toFixed(2)); }
need(sc.same === 0, 'same is not 0'); need(sc['2% number'] < sc['10% number'] && sc['10% number'] < sc['one petal more'] && sc['2% number'] < 0.3 && sc.unrelated > 0.6, 'diff order');
need(Math.abs(E.diff(E.field(mk(chl, sq(3.1416)), 128), E.mini(mk(chl, sq(3.1416))))) < 0.25, 'diff across sizes');

// grace: whole flowers and patterns over lame, bare, broken ones; a flowing field sits between
{ const gr = (t, dom, o) => E.grace(E.mini(mk(t, dom, o), 72)), show = (n, g) => { console.log('grace', n.padEnd(16), g.score.toFixed(2), 'sym', g.sym.toFixed(2), 'loose', g.loose.toFixed(2), 'n', g.n); return g.score; };
  const fl = gr('r = 1 + cos(5 theta)'), a = show('flower', fl), b = show('lame flower', gr('r = 1 + cos(5 theta)', null, { moves: [{ k: 'wave', a: 0.15, f: 2, d: 45, p: 0 }, { k: 'stretch', a: 0.3, d: 30 }] })), c = show('grid', gr(chl, sq(3.1416))), d = show('wave field', gr('sin(3 y + 1.5 sin(1.2 x)) = 0', sq(3))), e = show('spiral', gr('r = theta', { theta: [0, 18.85] })), f = show('lone blob', gr('r = 2 + 0.7 sin(3 theta) + 0.5 cos(5 theta) + 0.6 sin(2 theta)')), h = show('one bare line', gr('y = 0.1 x')), i = show('small dot', gr('r = 1', null, { fill_pct: 25 }));
  need(a > 0.72 && c > 0.6 && a > b + 0.2 && d > f && e > f && d > 0.35 && e > 0.35 && h < 0.4 && i < 0.4, 'grace order'); need(fl.n === 5, 'counts petals ' + fl.n);
  const P = D.map(q => E.mini(q[1], 72)); let t = performance.now(); for (let r = 0; r < 20; r++) for (const p of P) { p.gr = null; const g = E.grace(p); for (const k of ['score', 'sym', 'balance', 'fill', 'loose', 'clutter']) if (!(g[k] >= 0 && g[k] <= 1)) need(false, 'grace ' + k + ' ' + g[k]); } t = (performance.now() - t) / 20 / P.length; console.log('grace', t.toFixed(2), 'ms'); need(t < 4, 'grace is slow'); }

// 4. speed (without the sampling)
for (const px of [80, 128, 360]) {
  const S = D.map(d => d[1]), P = S.map(s => X.sample(s, px > 200 ? 3000 : 1500, { grid: px > 200 ? 240 : 116 })), buf = new Uint8ClampedArray(px * px * 4); let tf = 0, tp = 0, tr = 0, ts = 0, k = 0;
  for (let r = 0; r < 12; r++) S.forEach((s, i) => { const t0 = performance.now(), f = E.field(s, px, { smp: P[i] }), t1 = performance.now(); E.paint(f, buf); const t2 = performance.now(); E.press(f); const t3 = performance.now(); if (r > 3) { tf += t1 - t0; tp += t2 - t1; tr += t3 - t2; k++; } });
  for (const s of S) { const t = performance.now(); if (px === 80) E.mini(s); else E.field(s, px); ts += performance.now() - t; }
  console.log(`${px} px: field ${(tf / k).toFixed(1)} ms, paint ${(tp / k).toFixed(1)} ms, press ${(tr / k).toFixed(1)} ms; field with sampling ${(ts / S.length).toFixed(1)} ms`);
  need((tf + tp) / k < (px > 200 ? 60 : 15), 'slow at ' + px);
}
if (bad) { console.log('evoview FAILED', bad); process.exit(1); }
console.log('evoview OK');
