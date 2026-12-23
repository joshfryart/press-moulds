// pattern rollers: every pattern closes round the roller, reads right way round in the clay, and gives closed print files that fit a Mars 5.
// node mould-src/rollertest.mjs [res]   OUT=dir writes the STLs
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
for (const f of ['core.js', 'v5b.js', 'roller-core.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const C = globalThis.MouldCore, V = globalThis.V5B, R = globalThis.MouldRollerCore, res = +(process.argv[2] || 0.2), out = process.env.OUT;
await V.init(factory);
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  FAIL', m); } };
const F = { lines: [[[0, 0], [0, 7], [4.5, 7]], [[0, 3.8], [3, 3.8]]] };    // a letter F: shows any flip
// radius of the finished STL at (theta, z), straight from the triangles
function probe(mesh, D) {
  const { pos, idx } = mesh, cell = new Map(), key = (a, z) => a * 4096 + z, A = 360, Zb = 1;
  for (let t = 0; t < idx.length; t += 3) { let a0 = 1e9, a1 = -1e9, z0 = 1e9, z1 = -1e9, r = 0; const an = [];
    for (let k = 0; k < 3; k++) { const v = idx[t + k] * 3, a = Math.atan2(pos[v + 1], pos[v]); an.push(a); r = Math.max(r, Math.hypot(pos[v], pos[v + 1])); z0 = Math.min(z0, pos[v + 2]); z1 = Math.max(z1, pos[v + 2]); }
    if (r < D.bore + 0.5) continue; const w = Math.max(...an) - Math.min(...an) > Math.PI; for (const a of an) { const b = w && a < 0 ? a + 2 * Math.PI : a; a0 = Math.min(a0, b); a1 = Math.max(a1, b); }
    for (let i = Math.floor(a0 / 2 / Math.PI * A); i <= Math.floor(a1 / 2 / Math.PI * A); i++) for (let j = Math.floor(z0 / Zb); j <= Math.floor(z1 / Zb); j++) { const q = key((i + 2 * A) % A, j); if (!cell.has(q)) cell.set(q, []); cell.get(q).push(t); } }
  return (th, z) => { th = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); const dx = Math.cos(th), dy = Math.sin(th), L = cell.get(key(Math.floor(th / 2 / Math.PI * A), Math.floor(z / Zb))) || []; let best = NaN;
    for (const t of L) { const p = k => { const v = idx[t + k] * 3; return [pos[v], pos[v + 1], pos[v + 2] - z]; }, a = p(0), b = p(1), c = p(2);
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], h = [dy * e2[2], -dx * e2[2], dx * e2[1] - dy * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
      const s = [-a[0], -a[1], -a[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < -1e-4 || u > 1.0001) continue; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (dx * q[0] + dy * q[1]) / det; if (v < -1e-4 || u + v > 1.0001) continue; const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (r > D.bore + 0.4 && !(r < best)) best = r; }
    return best; };
}
const wordF = (() => { const w = 90, h = 140, m = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) m[j * w + i] = i < 28 || j < 28 || (j > 60 && j < 86 && i < 66) ? 1 : 0; return { m, w, h, asp: w / h }; })();      // the page paints words; here the letter F as a picture
// a hexagon weave cut from a bigger sheet: it repeats by itself, 4 pi by 4 pi / sqrt 3
const weave = { lines: [] }; { const N = 480, a = 24 / N, f = (i, j) => { const x = i * a - 12, y = j * a - 12; return Math.cos(x) + Math.cos(0.5 * x + 0.8660254 * y) + Math.cos(0.5 * x - 0.8660254 * y) + 0.95; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)], P = []; [[0, 1, 0, 0, 1, 0], [1, 2, 1, 0, 0, 1], [2, 3, 1, 1, -1, 0], [3, 0, 0, 1, 0, -1]].forEach(([p, q, x, y, dx, dy]) => { if ((v[p] > 0) !== (v[q] > 0)) { const t = v[p] / (v[p] - v[q]); P.push([(i + x + dx * t) * a - 12, (j + y + dy * t) * a - 12]); } }); for (let k = 0; k + 1 < P.length; k += 2) weave.lines.push([P[k], P[k + 1]]); } }
const jobs = [], fitted = new Set(), part = (process.argv[3] || '1/1').split('/').map(Number);      // 2/4 = second quarter of the jobs
for (const p of R.PATS) for (const style of ['pressed', 'raised']) jobs.push([p.n + ' ' + style, { pat: p.k, style }, null]);
jobs.push(['letter F', { src: 'art', motif: 14, gap: 3 }, F], ['letter F raised', { src: 'art', style: 'raised', lay: 'grid', edge: 'round' }, F], ['weave all over', { src: 'art', motif: 26, lay: 'all' }, weave], ['F all over', { src: 'art', motif: 12, lay: 'all', turn: 20 }, F], ['word', { src: 'text', motif: 12, gap: 4 }, wordF], ['word raised both ways', { src: 'text', motif: 12, gap: 4, lay: 'flip', style: 'raised' }, wordF], ['word straight', { src: 'text', motif: 12, gap: 4, lay: 'grid' }, wordF], ['small bare', { D: 26, W: 30, hold: 'bare', rail: 0, depth: 0.6 }, null], ['big', { D: 60, W: 70, size: 160, depth: 1.4, style: 'raised' }, null], ['tall', { D: 30, W: 84, wall: 2.5 }, null]);
for (const [name, set, art] of jobs.filter((_, i) => i % part[1] === part[0] - 1)) {
  const o = Object.assign({}, R.DEF, set), t0 = Date.now(), b = R.build(o, art, res), k = R.checks(o, b.tile, b.field), d = b.field.d, m = b.parts.roller;
  ok(C.edgeCheck(R.rollerMesh(o, b.field)) === 0, 'raw roller open'); ok(C.meshVolume(R.rollerMesh(o, b.field)) > 0, 'inside out');
  for (const [n, q] of Object.entries(b.parts)) { ok(C.edgeCheck(q) === 0, n + ' open edges ' + C.edgeCheck(q)); ok(V.scoped(() => R.solid(q).decompose().length) === 1, n + ' in pieces'); }
  for (const p of b.plates) { ok(!p.big, 'over the plate ' + p.names); const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.mesh.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p.mesh.pos[i]); hi[i % 3] = Math.max(hi[i % 3], p.mesh.pos[i]); } ok(hi[0] - lo[0] <= 140.01 && hi[1] - lo[1] <= 88.01 && hi[2] - lo[2] <= 145.01 && Math.abs(lo[2]) < 1e-3, 'plate size ' + hi); }
  // join: column 0 and column N-1 differ no more than any other neighbours
  const { r, N, rows } = b.field; let jump = 0, most = 0; for (let j = 0; j <= rows; j++) for (let i = 0; i < N; i++) { const e = Math.abs(r[j * N + i] - r[j * N + (i + 1) % N]); if (i === N - 1) jump = Math.max(jump, e); else most = Math.max(most, e); } ok(jump <= most + 1e-6, 'seam step ' + jump);
  // the finished STL against the wanted clay: strip (x, y) must meet the design, not its mirror
  const P = probe(m, d), t = b.tile, sg = o.style === 'pressed' ? 1 : -1; let e2 = 0, f2 = 0, c = 0, worst = 0, miss = 0;
  for (let q = 0; q < 1500; q++) { const i = Math.floor(q * 7919 % N), j = 8 + (q * 104729) % (rows - 16), rr = P(-2 * Math.PI * i / N, R.BAND + j * b.field.dy); if (!(rr > 0)) { miss++; continue; } const w = r[j * N + i], x = r[j * N + (N - i) % N]; e2 += (rr - w) ** 2; f2 += (rr - x) ** 2; worst = Math.max(worst, Math.abs(rr - w)); c++; }
  { const t = b.tile, H = t.H, g = (i, j) => H[(j + 9 * t.ny) % t.ny * t.nx + (i + 9 * t.nx) % t.nx], run = (n, m, get) => { const J = [], K = []; for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let j = 0; j < m; j++) { a += Math.abs(get(i, j) - get(i - 1, j)); c += Math.abs((get(i + 2, j) - get(i + 1, j)) - (get(i - 1, j) - get(i - 2, j))); } J.push(a / m); K.push(c / m); } const inn = A => Math.max(...A.slice(3, -3)), at = A => Math.max(A[0], A[1], A[n - 1]); return [at(J) - 1.3 * inn(J), at(K) - 1.3 * inn(K)]; };      // step and slope over the join are no worse than inside the pattern
    for (const [w, q] of [['round', run(t.nx, t.ny, g)], ['along', run(t.ny, t.nx, (i, j) => g(j, i))]]) ok(q[0] < 0.01 && q[1] < 0.02, `join shows ${w} the roller ` + q.map(v => v.toFixed(3))); if (name.startsWith('weave')) ok(t.cell.rep && Math.abs(t.cell.rep.w - Math.PI / 6) < 1e-3 && Math.abs(t.cell.rep.h - Math.PI / 6 / Math.sqrt(3)) < 1e-3, 'own repeat not found'); }
  ok(miss < 15, 'holes in the surface ' + miss); ok(Math.sqrt(e2 / c) < 0.02, 'STL is off the design by ' + Math.sqrt(e2 / c)); if (art && o.lay !== 'all') ok(Math.sqrt(f2 / c) > 0.1, 'cannot tell mirror');
  let lo = 1e9, hi = 0; for (const v of r) { lo = Math.min(lo, v); hi = Math.max(hi, v); } ok(lo - d.bore >= o.wall - 1e-3, 'wall ' + (lo - d.bore)); ok(hi <= d.Rmax + 1e-3, 'too big');
  const fitKey = [o.D, o.W, o.wall, o.style === 'raised' ? o.depth : 0, o.fit].join(); if (o.hold === 'grips' && !fitted.has(fitKey)) V.scoped(() => {      // put it together: no part may overlap another, and the free play is there
    fitted.add(fitKey); const g = R.gripDims(o), A = R.solid(b.parts['grip-rod']), ro = R.solid(m).translate([0, 0, g.z2 + R.PLAY / 2]), B = R.solid(b.parts['grip-nut']).rotate([180, 0, 0]);
    const zb = g.z2 * 2 + g.L + R.PLAY; let best = 1e9; for (let a = 0; a < 360; a += 15) best = Math.min(best, B.rotate([0, 0, a]).translate([0, 0, zb]).intersect(A).volume());
    ok(best < 0.5, 'screw does not go together ' + best); ok(A.intersect(ro).volume() < 1e-3, 'rod hits roller'); ok(B.translate([0, 0, zb]).intersect(ro).volume() < 1e-3, 'nut hits roller');
    ok(g.fl < o.D / 2 - (o.style === 'pressed' ? 0 : o.depth) - 0.5, 'flange touches the table'); });
  const st = R.strip(o, b.field, b.field.C * 1.2, 0.2); ok(st.Z.every(isFinite), 'strip');
  console.log(name.padEnd(24), `n ${k.repeats} x ${k.tw.toFixed(1)} mm`, k.effort, 'ml', Object.values(b.ml).reduce((a, x) => a + x, 0).toFixed(1), 'plates', b.plates.length, 'tri', (m.idx.length / 3 / 1000).toFixed(0) + 'k', 'worst', worst.toFixed(3), `${Date.now() - t0} ms`, k.list.map(x => x.m.slice(0, 60)).join(' | '));
  if (out) { fs.mkdirSync(out, { recursive: true }); b.plates.forEach((p, i) => fs.writeFileSync(`${out}/${name.replace(/ /g, '-')}-${i + 1}.stl`, C.stl(p.mesh))); }
}
if (part[0] === 1) for (const set of [{}, { D: 30, wall: 2.5 }, { D: 60, style: 'raised' }]) {      // the small fit test: same fits as the real thing
  const o = Object.assign({}, R.DEF, set), b = R.fitTest(o); for (const [n, q] of Object.entries(b.parts)) { ok(C.edgeCheck(q) === 0, 'fit test open ' + n); ok(V.scoped(() => R.solid(q).decompose().length) === 1, 'fit test in pieces ' + n); } ok(b.plates.length === 1 && !b.plates[0].big, 'fit test plate');
  V.scoped(() => { const A = R.solid(b.parts.screw), B = R.solid(b.parts.nut).rotate([180, 0, 0]), top = 6 + 0.2 + R.TH.L + 1.5; let best = 1e9; for (let a = 0; a < 360; a += 15) best = Math.min(best, B.rotate([0, 0, a]).translate([0, 0, top]).intersect(A).volume()); ok(best < 0.5, 'fit test screw jams ' + best); ok(R.solid(b.parts.ring).translate([0, 0, -1]).intersect(A).volume() < 1e-3, 'fit test ring jams'); }); console.log('fit test', b.ml.toFixed(1), 'ml', b.plates[0].z.toFixed(0), 'mm tall'); }
if (part[0] === 1) {        // faults the bug check found: each must stay fixed
  const at = (set, art) => { const o = Object.assign({}, R.DEF, set), t = R.tile(o, art, 0.25), f = R.field(o, t); return { t, f, k: R.checks(o, t, f), bad: re => R.checks(o, t, f).list.some(c => c.lvl === 'bad' && re.test(c.m)) }; };
  const ring = h => (x, y) => Math.abs(Math.hypot(x, y) - 8) < 1.5 ? h : 0, dot = (x, y) => Math.hypot(x, y) < 3 ? -1 : 0, art = f => ({ heightAt: f, half: 16 }), S = { src: 'art', motif: 14 };
  const up = at(S, art(ring(1))), down = at(S, art(ring(-1))), mix = at(S, art((x, y) => ring(1)(x, y) + dot(x, y))); let e = 0; for (let k = 0; k < up.t.H.length; k++) e = Math.max(e, Math.abs(up.t.H[k] - down.t.H[k]));
  ok(e < 1e-6 && down.k.on > 0.05, 'lowered drawing lost'); { const H = mix.t.H; let lo = 1, hi = 0; for (const v of H) { lo = Math.min(lo, v); hi = Math.max(hi, v); } ok(mix.t.both && lo < 0.02 && hi > 0.98 && H.some(v => Math.abs(v - 0.5) < 0.01), 'mixed drawing ' + [lo, hi]); }
  ok(at({ src: 'text', motif: 40, W: 20 }, wordF).bad(/taller/), 'cut letters allowed'); ok(at({ src: 'art', motif: 25, W: 20, lay: 'grid' }, F).bad(/bigger/), 'cut design allowed'); ok(!at({ src: 'text', motif: 12 }, wordF).k.list.some(c => c.lvl === 'bad'), 'good words refused');
  ok(at({ rail: 0.5, depth: 2 }).bad(/rails/), 'deeper than the rails'); ok(at({ pat: 'waves', size: 50, line: 4 }).bad(/fill/), 'solid pattern allowed');
  for (const m of [6, 9, 14, 21, 26]) for (const D of [24, 38, 61, 80]) for (const lay of ['half', 'grid', 'flip']) { const q = R.layout(Object.assign({}, R.DEF, S, { motif: m, D, lay }), F), k = lay === 'grid' ? 1 : 2; ok(Math.abs(q.tw * q.n - Math.PI * D) < 1e-9 && q.tw / k >= m * q.s - 1e-9, 'layout ' + [m, D, lay]); ok(Math.abs(q.s - 1) < 0.01 || 2 * m > Math.PI * D * 0.6, 'design size moved ' + [m, D, lay, q.s]); }
  ok(at({ pat: 'wood', size: 250, D: 24 }).k.list.some(c => /comes out at/.test(c.m)), 'size change not told');
  const z = R.tidy({ D: -5, W: 1e9, own: [null, { p: [[0, 0], 'x'] }], src: 'x', pat: 'nope', depth: NaN, text: 'a'.repeat(99) }); ok(z.D === 24 && z.W === 100 && z.own.length === 1 && z.own[0].p.length === 1 && z.src === 'pat' && z.pat === R.DEF.pat && z.depth === R.DEF.depth && z.text.length === 40, 'bad saved data');
}
// every library design at its best fit: open lines, nothing blocked, whole repeats
(0, eval)(fs.readFileSync(here + 'mix.js', 'utf8')); const MX = globalThis.MouldMix, libs = [...fs.readFileSync(here + 'lib.js', 'utf8').matchAll(/\{ name: "([^"]+)"[^\n]*\n\s*st: (\{.*\}) \},?\n/g)].map(m => [m[1], JSON.parse(m[2])]);
const artOf = st => { const s = MX.sample(st, 900); return { lines: s.lines.filter(l => !MX.isCorner(l)) }; };
ok(libs.length > 20, 'library not read');
libs.forEach(([name, st], i) => { if (i % part[1] !== part[0] - 1) return; for (const size of [{}, { D: 28, W: 30 }]) { const o = Object.assign({}, R.DEF, { src: 'art' }, size), art = artOf(st), q = R.suggest(o, art); ok(q, 'no best fit ' + name); Object.assign(o, q); ok(JSON.stringify(R.tidy(o)) === JSON.stringify(R.tidy(R.tidy(o))) && R.tidy(o).motif === o.motif, 'best fit out of range ' + name);
  const t = R.tile(o, art, 0.25), k = R.checks(o, t, R.field(o, t)), stop = k.list.filter(c => c.lvl === 'bad').map(c => c.m); ok(size.D || (!stop.length && t.lost < 0.3), `best fit of ${name}: lost ${(t.lost || 0).toFixed(2)} ${stop}`); if (size.D && stop.length) console.log('  told on the small roller:', name, stop[0].slice(0, 60)); } });
if (part[0] === 1) { const n = libs.find(l => l[0] === 'Wave scales'), o = Object.assign({}, R.DEF, { src: 'art', motif: 12, line: 1.2 }), t = R.tile(o, artOf(n[1]), 0.25); ok(R.checks(o, t, R.field(o, t)).list.some(c => c.lvl === 'bad' && /fine detail/.test(c.m)), 'empty frame allowed'); }
console.log(bad ? `ROLLERS FAILED (${bad})` : 'rollers OK'); process.exit(bad ? 1 : 0);
