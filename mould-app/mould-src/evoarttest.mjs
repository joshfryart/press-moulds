// Evolving a drawing: node evoarttest.mjs
import { readFileSync } from 'fs';
globalThis.window = globalThis;
for (const f of ['core', 'earshapes', 'v5b', 'pen-core', 'moves', 'mix', 'random', 'evoview', 'evoart', 'evolve', 'evomap']) (0, eval)(readFileSync(new URL('./' + f + '.js', import.meta.url), 'utf8'));
const P = MouldPenCore, V = MouldEvoView, E = MouldEvolve, A = MouldEvoArt, { d: DIA, t: TOL } = V5B.RELEASE;
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const judge = { pic: st => { try { return V.mini(st, 72); } catch (e) { console.log('pic', e.message); return null; } }, diff: V.diff, press: V.press, grace: V.grace };
// a lopsided flower with a stem and dots, as heights
const make = (on, id, sz) => { const T = P.template(on, V5B), k = P.PX / P.APX, w = Math.ceil(T.w * k), h = Math.ceil(T.h * k), H = new Int8Array(w * h), s = sz || 1, c = on.ptype === 'ear6' ? [0, 0] : [-1, 1];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (T.x0 + (i + 0.5) * P.APX - c[0]) / s, y = (T.y1 - (j + 0.5) * P.APX - c[1]) / s, r = Math.hypot(x, y), a = Math.atan2(y, x), e = 4 + 2 * Math.cos(5 * a + 0.4) + 0.5 * Math.cos(a); let v = Math.abs(r - e) < 0.5 ? 60 : r < 1.3 ? 48 : 0; if (y < -5 && y > -12 && Math.abs(x - 1 - 0.1 * y) < 0.45) v = 60; if (Math.hypot(x - 7, y + 6) < 0.8 || Math.hypot(x + 7, y + 4) < 0.7) v = -40; H[j * w + i] = v; }
  return { v: 1, id, w, h, px: P.APX, x0: T.x0, y1: T.y1, on: T.st, data: P.encode(H, w, h) }; };
const base = { text: 'x = 0', params: {}, domain: {}, layers: [], moves: [], line_mm: 0.8, amp_mm: 0.6, fill_pct: 92, style: 'raised', ptype: 'pendant', top: 'band' };
const art = make({ ptype: 'pendant', top: 'band' }, 'one'), st0 = Object.assign({}, base, { art }), st = A.start(st0), plain = judge.pic(st0);
ok(plain && V.diff(plain, judge.pic(st)) < 0.02, 'opening a drawing changes nothing'); ok(A.bake(st, true).art === art, 'an untouched drawing stays as it is');
ok(!A.portrait(st0) && A.portrait({ art: { id: 'portrait1', data: 'x' } }), 'portraits are known');
const ctx = (far, o) => Object.assign({ far, rnd: rng(Math.round(far * 100) + 3), judge, tick: () => Promise.resolve(), randomFormula: MouldRandom.randomFormula, liked: [], keep: [] }, o);
const thin = o => P.check(P.fromArt(o.art, P.template(o.art.on, V5B), 0.6), DIA, TOL).spots.length, notes = new Set(), ms = [];
let wild = null, was = 0; for (const far of [0.05, 0.3, 0.55, 0.8, 1]) {
  const c = ctx(far), t0 = performance.now(), K = await E.brood(st, c, 8), ds = K.map(k => V.diff(plain, judge.pic(k.st))); ms.push(Math.round((performance.now() - t0) / 8)); const m = ds.reduce((a, b) => a + b, 0) / 8;
  ok(K.length === 8, 'eight kids at ' + far + ': ' + K.length); ok(m > was, 'further goes further ' + far + ' ' + m.toFixed(3)); was = m; ok(new Set(K.map(k => E.keyOf(k.st))).size === K.length, 'no twins'); ok(K.every(k => judge.pic(k.st).ink > plain.ink * 0.3), 'none nearly empty'); K.forEach(k => notes.add(k.note)); ok(K.every(k => k.note && k.st.art && k.st.fx), 'kids are drawings');
  if (far === 0.8) wild = K; }
// kept ones: plain drawings, thin spots gone, same look, same name each time
let sum = 0; for (const k of wild.slice(0, 5)) { const o = A.bake(k.st, true); ok(!o.fx && !o.moves.length && o.art.id !== 'one' && o.art.id === A.bakeId(k.st, true), 'baked plain'); const left = thin(o); sum += left; ok(V.diff(judge.pic(k.st), judge.pic(o)) < 0.55, 'baked looks the same ' + k.note + ' ' + V.diff(judge.pic(k.st), judge.pic(o)).toFixed(2)); }
ok(sum === 0, 'thin spots left: ' + sum);
{ const b = A.bake(Object.assign({}, st, { moves: [{ k: 'twist', a: 40 }] })), q = A.sample(Object.assign({}, st, { moves: [{ k: 'twist', a: 40 }] })), s = P.sample(b.art); let w = 0; for (let i = 0; i < 400; i++) { const x = (i % 20) - 9.5, y = Math.floor(i / 20) - 11; if (Math.abs(q.heightAt(x, y) - s.heightAt(x, y)) > 0.5) w++; } ok(w < 12, 'baked heights follow, off at ' + w); }
// locks, leans, the last step again, a liked one
{ const K = await E.brood(st, ctx(0.7, { keep: ['flow', 'sym', 'extras', 'line'] }), 8); ok(K.length && K.every(k => !k.st.moves.length && !k.st.fx.thick && !k.st.fx.mix), 'locks hold'); }
for (const lean of A.LEANS) { const K = await E.brood(st, ctx(0.5, { lean }), 4); ok(K.length >= 3, 'lean ' + lean + ' gives ' + K.length); if (lean === 'bolder') ok(K.some(k => k.st.fx.thick > 0 || k.st.fx.zoom > 1), 'bolder is bolder'); }
{ const to = Object.assign({}, st, { moves: [{ k: 'twist', a: 15 }] }), K = await E.brood(to, ctx(0.3, { last: { from: st, to, ops: ['flow.twist'] } }), 3); ok(K[1] && K[1].how === 'further' && K[1].st.moves[0].a > 15, 'the last step carries on'); const L = await E.brood(st, ctx(0.6, { liked: [wild[0].st] }), 6); ok(L.some(k => k.how === 'toward'), 'leans to a liked one ' + L.map(k => k.how + k.d)); }
// glide
{ const g = E.glide(st, ctx(0.4)), p = judge.pic(g.at(0.5, 0.5)); ok(g.labels[0] && g.labels[1] && g.labels[0] !== g.labels[1], 'two ways to drag: ' + g.labels); ok(V.diff(plain, judge.pic(g.at(0, 0))) < 0.02 && V.diff(plain, p) > 0.04, 'dragging changes it'); let j = 0, a = plain; for (let i = 1; i <= 10; i++) { const b = judge.pic(g.at(i / 10, 0)); j = Math.max(j, V.diff(a, b)); a = b; } ok(j < 0.3, 'no jumps ' + j.toFixed(2)); }
// blend and slide: with a formula, both ways round, with another drawing, with itself changed
const maths = Object.assign({}, base, { text: 'sin(5 x) + sin(5 y) = 0', domain: { implicit: { x: [-1.6, 1.6], y: [-1.6, 1.6] } } }), other = A.start(Object.assign({}, base, { art: make({ ptype: 'pendant', top: 'band' }, 'two', 0.75) }));
for (const [a, b, nm] of [[st, maths, 'drawing and formula'], [maths, st, 'formula and drawing'], [st, other, 'two drawings'], [wild.find(k => k.st.fx.mix)?.st || E.morph(st, maths, judge)[0].at(0.5), maths, 'a mix with a formula'], [st, wild[1].st, 'one with its own kid']]) {
  const K = await E.blend(a, b, ctx(0.5), 7); ok(K.length >= 6 && K.every(k => k.st.art && judge.pic(k.st)), 'blend ' + nm + ': ' + K.length); ok(new Set(K.map(k => k.note)).size >= 4, 'told apart ' + nm); const M = E.morph(a, b, judge); ok(M.length >= 3 && M.every(m => judge.pic(m.at(0.2)) && judge.pic(m.at(0.8))), 'slide ' + nm + ': ' + M.map(m => m.name).join(', ')); }
{ const o = A.bake(E.morph(st, maths, judge)[0].at(0.4), true); ok(thin(o) === 0 && judge.pic(o).ink > 0.05, 'a blend keeps a gap you can press'); }
// map
{ const m = E.artMap(st, 77, { step: 0.6 }), t0 = performance.now(); let empty = 0, c = 0; ok(m.at(0, 0).home && m.at(0, 0).st === st, 'home in the middle'); for (let j = -9; j <= 9; j += 3) for (let i = -9; i <= 9; i += 3) { const q = m.fix(i, j, judge), p = judge.pic(q.st); c++; if (!p || p.ink < plain.ink * 0.3) empty++; } ok(empty === 0, 'map spots nearly empty: ' + empty + ' of ' + c); ms.push(Math.round((performance.now() - t0) / c)); ok(m.KINDS.length > 12 && m.KINDS.filter(k => m.find(k)).length === m.KINDS.length, 'every land can be found'); ok(m.lands(-8, -8, 8, 8).some(l => l.name === 'Start'), 'lands listed'); const f = m.find('Mirrors'), near = V.diff(judge.pic(m.at(f.x, f.y).st), judge.pic(m.at(f.x + 1, f.y).st)); ok(near < 0.75, 'neighbours are alike ' + near.toFixed(2)); }
// an earring
{ const e = Object.assign({}, base, { ptype: 'ear6', ear: 'Circle', art: make({ ptype: 'ear6', ear: 'Circle' }, 'ear', 0.6) }), s = A.start(e), K = await E.brood(s, ctx(0.5), 4); ok(K.length === 4 && A.bake(K[0].st, true).art.on.ptype === 'ear6', 'earring drawings too'); ok(A.fits(art, st) && !A.fits(art, e) && !A.fits(e.art, st), 'knows which piece a drawing is for'); }
ok(/drawing$/.test(E.nameFor(st, new Set())), 'named a drawing');
console.log(notes.size + ' kinds of note, ms per kid at each size and per map spot:', ms.join(' ')); // map lands: every land on two drawings and an earring, always the same, never weak, and what a spot gives can be grown, slid and baked
{ const ear = A.start(Object.assign({}, base, { ptype: 'ear6', ear: 'Circle', art: make({ ptype: 'ear6', ear: 'Circle' }, 'ear', 0.8) })), grown = new Set(); for (const [nm, s] of [['one', st], ['two', other], ['ear', ear]]) {
  const m = E.artMap(s, 9, { step: 0.6 }), m2 = E.artMap(JSON.parse(JSON.stringify(s)), 9, { step: 0.6 }), p0 = judge.pic(s); for (const k of m.KINDS) { const f = m.find(k), c = f && m.fix(f.x, f.y, judge), p = c && judge.pic(c.st); ok(p && p.ink > Math.min(0.5 * p0.ink, 0.09), k + ' has enough drawn on ' + nm + ' ' + (p && p.ink.toFixed(3))); if (!p) continue;
    ok(A.key(c.st) === A.key(m2.fix(f.x, f.y, judge).st), k + ' is the same each time'); const back = JSON.parse(JSON.stringify(c.st)); ok(A.bakeId(back, true) === A.bakeId(c.st, true), k + ' keeps its name when saved'); if (nm === 'one') ok(c.st.moves.length < 5 && V.diff(p0, p) > 0.06, k + ' is a change ' + V.diff(p0, p).toFixed(2));
    const l = c.st.fx.land; if (nm === 'one' && l && !grown.has(l.k)) { grown.add(l.k); const o = A.bake(c.st, true); ok(!o.fx && V.diff(p, judge.pic(o)) < 0.6 && thin(o) < 2, k + ' can be kept'); const K = await E.brood(c.st, ctx(0.3), 3); ok(K.length === 3 && K.some(q => q.st.fx.land && q.st.fx.land.k === l.k), k + ' can grow'); ok(judge.pic(E.glide(c.st, ctx(0.4)).at(0.3, 0.3)), k + ' can glide'); } } }
  ok(grown.size === 6, 'all layouts tried ' + [...grown]); }
console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ' + n + ' passed'); process.exit(bad ? 1 : 0);
