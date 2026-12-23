// node evomaptest.mjs: the map of shapes: same map every time, start in the middle, smooth travel, everything draws and presses
import fs from 'fs';
globalThis.window = globalThis; const real = Math.random;
for (const f of ['core.js', 'earshapes.js', 'pen-core.js', 'moves.js', 'mix.js', 'random.js', 'evolve.js', 'evoview.js', 'evomap.js']) (0, eval)(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const { MouldEvoMap: MAP, MouldEvoView: V, MouldCore: C, MouldMix: MIX, MouldMoves: MV } = globalThis, t0 = Date.now(), J = JSON.stringify;
let bad = 0, checks = 0; const ok = (c, m) => { checks++; if (!c && ++bad < 30) console.log('FAIL ' + m); return c; };
const D = { ptype: 'pendant', top: 'band', ear: 'Arch', style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0, params: {}, domain: {}, layers: [], mix_zoom: 100 }, sq = h => ({ x: [-h, h], y: [-h, h] });
const mk = (text, params, dom, more) => Object.assign({}, D, { text, params: params || {}, domain: dom ? { [C.parse(text).kind]: dom } : {} }, more);
const P = { rose: mk('r = cos(5 theta)'), flower: mk('r = a + b cos(k theta)', { a: 1, b: 1, k: 5 }), frac: mk('r = cos(5/3 theta)', {}, { theta: [0, 18.85] }), spiro: mk('x = 5 cos(t) + 2 cos(1.6667 t), y = 5 sin(t) - 2 sin(1.6667 t)', {}, { t: [0, 18.8496] }), wave: mk('y = a sin(b x)', { a: 1, b: 1 }),
  hex: mk('cos(x) + cos(0.5 x + 0.866 y) + cos(0.5 x - 0.866 y) = -0.95', {}, sq(12)), squircle: mk('x^4 + y^4 = r^4', { r: 3 }), surf: mk('z = a sin(x) cos(y)', { a: 1 }), carved: mk('cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0', {}, sq(3.1416), { style: 'carved', off_y: -1, rotate_deg: 20, mirror: true }), ear: mk('r = cos(4 theta)', {}, null, { ptype: 'ear6', amp_mm: 0.5 }) };
P.mix = Object.assign({}, P.hex, { layers: [MIX.newLayer('Rose', 'r = cos(4 theta)', {}, null)] }); P.moved = Object.assign({}, P.flower, { moves: [{ k: 'sym', n: 4, m: 1, a: 10 }, { k: 'twist', a: 40 }] });
P.baked = Object.assign({}, D, { text: 'r = 1', baked: { id: 'b1', lines: MIX.bake(P.mix, 900).lines, from: ['Hex'], forms: [null] } });
const pic = o => V.mini(o, 64), judge = { pic, press: V.press }, KEEP = ['top', 'ptype', 'ear', 'style', 'line_mm', 'amp_mm', 'fill_pct', 'mirror', 'off_x', 'off_y'];
Math.random = () => { throw new Error('Math.random used'); };
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1]; let n = 0, good = 0, raw = 0, ta = 0, tm = 0; const seen = new Set(), near = [], far = [];
function check(c, st, what) {
  const s = c.st; ok(c.name && c.name.length < 22 && c.land, what + ' name'); for (const k of KEEP) ok(J(s[k]) === J(st[k]), what + ' lost ' + k);
  if (!s.baked) { let p = null; try { p = C.parse(s.text); } catch (e) {} ok(p && s.text.length <= 480, what + ' text ' + s.text.length); if (p) ok(p.params.every(q => isFinite(+s.params[q])), what + ' sliders'); }
  ok((s.moves || []).length <= 4 && J(MV.clean(s.moves || [])) === J(s.moves || []), what + ' moves'); ok(Array.isArray(s.layers) && s.layers.length <= 2 && isFinite(s.rotate_deg) && isFinite(s.mix_zoom), what + ' fields');
}
let e = 0;
for (const [name, st] of Object.entries(P)) for (const step of [0.15, 0.7]) {
  const before = J(st), seed = 11 + e++ * 97, m = MAP.make(st, seed, { step }), m2 = MAP.make(st, seed, { step }), q = m.at(0, 0); ok(q.home && J(q.st) === before, name + ' start');
  const big = [[1e6, -1e6], [-73210, 999], [2 ** 31, 5]], cells = big.map(([x, y]) => [x + e, y]); for (let k = 0; k < 13; k++) cells.push([(k * 7 + e) % 23 - 11, (k * 5 + e * 3) % 19 - 9]); for (const c of [[1, 0], [0, -1], [2, 2], [-3, 1]]) cells.push(c);
  const later = cells.slice().reverse().map(c => [c, J(m2.at(...c))]);
  for (const [i, j] of cells) {
    const what = name + ' ' + step + ' ' + i + ',' + j, t = performance.now(), a = m.at(i, j), dt = performance.now() - t; ta += dt; tm = Math.max(tm, dt); n++; seen.add(a.name); check(a, st, what);
    ok(later.find(l => l[0][0] === i && l[0][1] === j)[1] === J(a), what + ' not the same twice'); a.st.text = 'junk'; ok(m.at(i, j).st.text !== 'junk', what + ' handed out its own copy');
    let r0 = null; try { r0 = V.press(pic(m.at(i, j).st)); } catch (x) { } raw += r0 && r0.ok ? 1 : 0;
    const f = m.fix(i, j, judge); check(f, st, what + ' fixed'); let p = null; try { p = pic(f.st); } catch (x) { ok(false, what + ' does not draw: ' + x.message); continue; } const pr = V.press(p); good += pr.ok ? 1 : 0; ok(pr.ink > Math.min(0.03, 0.6 * V.press(pic(st)).ink), what + ' blank');
    if (name === 'rose' || name === 'hex' || name === 'flower') { const b = pic(m.fix(i + 1, j, judge).st), c = pic(m.fix(i + 40, j + 25, judge).st); near.push([step, V.diff(p, b)]); far.push(V.diff(p, c)); }
  }
  ok(J(st) === before, name + ' input changed'); if (e % 5 === 0) ok(J(MAP.make(st, seed + 1, { step }).at(9, 9)) !== J(m.at(9, 9)), 'another seed, another map');
}
const slowD = med(near.filter(q => q[0] < 0.5).map(q => q[1])), fastD = med(near.filter(q => q[0] > 0.5).map(q => q[1])), farD = med(far);
console.log('next cell', slowD.toFixed(2), 'slow,', fastD.toFixed(2), 'fast; far cell', farD.toFixed(2)); ok(slowD < fastD && fastD < farD && slowD < 0.6 * farD, 'travel');
const M = MAP.make(P.rose, 5, { step: 0.4 }), L = M.lands(-20, -20, 20, 20); ok(L.length > 15 && L.some(l => l.id === 'home' && !l.x && !l.y), 'lands ' + L.length); let same = 0; for (const l of L) same += M.at(l.x, l.y).land === l.id ? 1 : 0; ok(same > 0.95 * L.length, 'land middles ' + same + ' of ' + L.length);
for (const k of MAP.KINDS) { const f = M.find(k); ok(f && f.name.toLowerCase().includes(k.toLowerCase()), 'find ' + k); }
ok(M.fix(5, 5, () => { throw new Error('x'); }).st, 'a judge that fails'); Math.random = real;
console.log(`${n} cells, ${seen.size} kinds, press ${(raw / n * 100).toFixed(0)}% as they are, ${(good / n * 100).toFixed(0)}% after fix; at ${(ta / n).toFixed(2)} ms, worst ${tm.toFixed(1)}`); ok(good / n >= 0.9, 'press share'); ok(ta / n < 3, 'speed');
console.log('checks', checks, 'failed', bad, 'in', ((Date.now() - t0) / 1000).toFixed(1) + ' s'); if (bad) { console.log('evomap FAILED'); process.exit(1); } else console.log('evomap OK');
