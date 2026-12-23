// node evotest.mjs: the evolve engine on many designs: kids at every distance, locks, look bands, glide, blends, taste
import fs from 'fs'; import vm from 'vm';
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ctx = { console, Math, JSON, crypto: { getRandomValues: a => { a[0] = Math.floor(rnd() * 4294967296); return a; } } }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['core.js', 'random.js', 'moves.js', 'mix.js', 'evoview.js', 'evolve.js']) vm.runInContext(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
const C = ctx.MouldCore, MIX = ctx.MouldMix, EVO = ctx.MouldEvolve;
let bad = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { bad++; if (bad < 40) console.log('FAIL ' + m); } return c; };
const counts = st => JSON.stringify([EVO.info(st).crit.map(q => q.v), (st.moves || []).filter(m => m.k === 'sym').map(m => m.n)]);
const plain = s => typeof s === 'string' && s.length > 1 && s.length <= 20 && !/→|new:|theta|\+|\d\.\d|\b[A-Zb-z]\b/.test(s);      // words for a small tile: no formula letters or long numbers
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// a small judge: lines on 48 x 48 squares, blurred
const N = 48;
function pic(st) {
  let s; try { s = MIX.sample(st, 900, { grid: 90 }); } catch (e) { return null; }
  const A = new Float64Array(N * N), a = MIX.own(st) ? 0 : (+st.rotate_deg || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); let ink = 0;
  if (s.surf) { const { Z, m } = s.surf; let lo = 1e9, hi = -1e9; for (const v of Z) if (isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } if (!(hi > lo)) return null;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const v = Z[Math.floor((i + 0.5) / N * m) * m + Math.floor((j + 0.5) / N * m)]; A[i * N + j] = isFinite(v) ? (v - lo) / (hi - lo) : 0; } ink = 1; }
  else { if (!s.lines.length) return null; const L = MIX.own(st) ? s.lines : MIX.unit(MIX.fin(s.lines));
    for (const l of L) { if (MIX.isCorner(l)) continue; for (let i = 1; i < l.length; i++) { const [x0, y0] = l[i - 1], [x1, y1] = l[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * N / 3)); if (n > 400) continue;
      for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n, X = x * ca - y * sa, Y = x * sa + y * ca; if (X * X + Y * Y > 1.3) continue; const u = (X * 0.82 + 1) / 2 * N - 0.5, v = (Y * 0.82 + 1) / 2 * N - 0.5, j = Math.floor(u), q = Math.floor(v); for (let d = 0; d < 4; d++) { const e = (q + (d >> 1)) * N + j + (d & 1), z = (d & 1 ? u - j : 1 - u + j) * (d >> 1 ? v - q : 1 - v + q); if (z > A[e]) A[e] = z; } } } } }
  if (s.surf === null) for (const v of A) ink += v; if (!(ink > 0)) return null;
  const w = (st.line_mm || 0.8) / 0.8, B = new Float64Array(N * N); for (let i = 1; i < N - 1; i++) for (let j = 1; j < N - 1; j++) { let t = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) t += A[(i + y) * N + j + x] * (y ? 1 : 2) * (x ? 1 : 2); B[i * N + j] = t / 16 * w; }
  return { B, ink: s.surf ? 0.3 : ink / (N * N) };
}
function diff(a, b) { let d = 0, s = 0; for (let k = 0; k < a.B.length; k++) { d += (a.B[k] - b.B[k]) ** 2; s += a.B[k] ** 2 + b.B[k] ** 2; } return Math.min(1, Math.sqrt(d / (s || 1))); }
const press = p => ({ ok: p.ink < 0.5, score: Math.max(0, 1 - p.ink), ink: 0.3 });
const judge = { pic, diff, press }, tick = () => Promise.resolve(), CTX = o => Object.assign({ far: 0.4, rnd, judge, taste: {}, liked: [], tick }, o);

const D = { params: {}, domain: {}, layers: [], mix_zoom: 100, rotate_deg: 0, ptype: 'pendant', ear: 'Arch', clay: 'Earthenware', fill_pct: 92, line_mm: 0.8, style: 'raised' }, sq = h => ({ x: [-h, h], y: [-h, h] });
const mk = (text, params, dom, more) => Object.assign({}, D, { text, params: params || {}, domain: dom ? { [C.parse(text).kind]: dom } : {} }, more);
const P = {
  rose: mk('r = cos(4 theta)'), flower: mk('r = a + b cos(k theta)', { a: 1, b: 1, k: 5 }), frac: mk('r = cos(5/3 theta)', {}, { theta: [0, 18.85] }),
  spiro: mk('x = 5 cos(t) + 2 cos(1.6667 t), y = 5 sin(t) - 2 sin(1.6667 t)', {}, { t: [0, 18.8496] }), heart: mk('x = 16 sin(t)^3, y = 13 cos(t) - 5 cos(2t) - 2 cos(3t) - cos(4t)'),
  wave: mk('y = a sin(b x)', { a: 1, b: 1 }), hex: mk('cos(x) + cos(0.5 x + 0.866 y) + cos(0.5 x - 0.866 y) = -0.95', {}, sq(12)), chladni: mk('cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0', {}, sq(3.1416)),
  sun: mk('sin(5 atan2(y, x) - 2.5 sqrt(x^2 + y^2)) sin(8 atan2(y, x) + 4 sqrt(x^2 + y^2)) = 0', {}, sq(3)), squircle: mk('x^4 + y^4 = r^4', { r: 3 }), surf: mk('z = a sin(x) cos(y)', { a: 1 }),
  truchet: mk('min(sqrt(abs(floor(2 mod(sin(12.99 floor(x) + 78.23 floor(y)) 437.5, 1)) - mod(x, 1))^2 + mod(y, 1)^2), sqrt((1 - abs(floor(2 mod(sin(12.99 floor(x) + 78.23 floor(y)) 437.5, 1)) - mod(x, 1)))^2 + (1 - mod(y, 1))^2)) = 0.5', {}, sq(3.5)),
};
P.mix = Object.assign({}, P.chladni, { layers: [MIX.newLayer('Rose', 'r = cos(4 theta)', {}, null)] });
const bk = MIX.bake(P.mix, 900); P.baked = Object.assign({}, D, { text: 'r = 1', baked: { id: 'b1', lines: bk.lines, from: ['Chladni'], forms: [null] } });
P.moved = Object.assign({}, P.flower, { moves: [{ k: 'sym', n: 4, m: 1, a: 10 }, { k: 'twist', a: 40 }] });
P.ear = Object.assign({}, P.rose, { ptype: 'ear6' }); const ears = ['Arch', 'Drop', 'Round'];

const names = Object.keys(P), FAR = [0, 0.25, 0.5, 0.75, 1], all = {}; let tries = 0, kids = 0, t0 = Date.now();
for (const f of FAR) { all[f] = []; for (const n of names) {
  const st = P[n], before = JSON.stringify(st), p0 = pic(st), L = [], K = await EVO.brood(st, CTX({ far: f, ears }), 6, (i, k) => { ok(i === L.length, 'order'); L.push(k); });
  ok(K.length === 6 && L.length === 6, n + ' ' + f + ': ' + K.length + ' kids'); ok(JSON.stringify(st) === before, n + ' input changed'); tries += K.tries; kids += K.length;
  const pics = []; for (const k of K) {
    const p = pic(k.st); if (!ok(!!p, n + ' ' + f + ' does not draw: ' + k.st.text)) continue; const d = diff(p0, p); all[f].push(d); pics.push(p);
    ok(k.st.text.length <= 480, n + ' text ' + k.st.text.length); ok(plain(k.note) && k.why && !/undefined|NaN/.test(k.why), n + ' note ' + k.note + ' / ' + k.why); ok(k.ops.length > 0 && k.how, 'ops');
    for (const key of ['ptype', 'clay', 'fill_pct']) ok(k.st[key] === st[key], n + ' lost ' + key); ok(k.st.line_mm >= 0.6 && k.st.line_mm <= 1.6, 'line'); if (n !== 'ear') ok(k.st.ear === st.ear, 'ear');
    if (f < 0.2) ok(d < 0.45 && counts(k.st) === counts(st), n + ' tiny step too big: ' + k.note + ' ' + d.toFixed(2));
  }
  for (let i = 0; i < pics.length; i++) for (let j = 0; j < i; j++) ok(diff(pics[i], pics[j]) > 0.002, n + ' ' + f + ' twins: ' + K[i].note + ' = ' + K[j].note);
} const T = EVO.target(f), m = med(all[f]); console.log('far', f, 'aim', T.mid.toFixed(2), 'median', m.toFixed(2)); ok(m >= T.lo * 0.95 && m <= T.hi * 1.05, 'band at ' + f); }
for (let i = 1; i < FAR.length; i++) ok(med(all[FAR[i]]) > med(all[FAR[i - 1]]), 'steps grow at ' + FAR[i]);
console.log(kids + ' kids, ' + (tries / kids).toFixed(2) + ' tries each, ' + ((Date.now() - t0) / kids).toFixed(1) + ' ms each'); ok(tries / kids < 4.5, 'tries');

// curves that closed still close
for (const n of ['rose', 'flower', 'frac', 'spiro', 'heart']) for (const k of await EVO.brood(P[n], CTX({ far: 0.6, keep: ['flow', 'extras'] }), 8)) if (!k.ops.some(o => /form\.(new|rings)/.test(o))) { const I = EVO.info(k.st), s = MIX.sample(Object.assign({}, k.st, { moves: [], layers: [] }), 2000).lines; ok(s.length !== 1 || Math.hypot(s[0][0][0] - s[0][s[0].length - 1][0], s[0][0][1] - s[0][s[0].length - 1][1]) < 0.05 * Math.max(...s[0].map(p => Math.hypot(p[0], p[1]))), n + ' is open: ' + k.st.text + ' ' + I.kind); }

// locks: a kept part comes out the same (a new wave may bring its own numbers when only the numbers are kept)
const G = EVO.GROUPS.map(g => g.k);
for (const n of ['flower', 'hex', 'surf', 'mix', 'moved', 'baked', 'ear']) for (const f of [0.2, 0.8]) {
  for (const g of G) { const K = await EVO.brood(P[n], CTX({ far: f, keep: [g], ears }), 2); ok(K.length === 2, n + ' keep ' + g + ' gave ' + K.length); for (const k of K) { const grown = (g === 'nums' || g === 'sym') && k.ops.includes('form.wave'), fresh = g === 'zoom' && k.ops.includes('form.new'); ok(grown || fresh || EVO.parts(k.st, g) === EVO.parts(P[n], g), n + ' keep ' + g + ' broken by ' + k.ops); if (grown && g === 'nums') ok(k.st.params.a === P[n].params.a && k.st.params.b === P[n].params.b, 'sliders'); } }
  for (const g of G) { if ((g === 'outline' && n !== 'ear') || (g === 'form' && n === 'baked') || (g === 'nums' && !EVO.info(P[n]).cont.length)) continue; const K = await EVO.brood(P[n], CTX({ far: f, keep: new Set(G.filter(x => x !== g)), ears }), 2); ok(K.length > 0, n + ' only ' + g + ' gave none'); for (const k of K) for (const x of G) if (x !== g && !(g === 'form' && (x === 'nums' || x === 'sym'))) ok(EVO.parts(k.st, x) === EVO.parts(P[n], x), n + ' only ' + g + ' touched ' + x); }
}
ok((await EVO.brood(P.rose, CTX({ keep: G }), 3)).length === 0, 'all locked'); ok((await EVO.brood(Object.assign({}, D, { text: 'r = 1', art: { data: 'x' } }), CTX({}), 3)).length === 0, 'drawing');
let alive = 0; ok((await EVO.brood(P.rose, CTX({}), 6, () => alive++, () => alive < 2)).length === 2, 'stops when told');

// further and toward
const step = Object.assign({}, P.flower, { params: { a: 1.3, b: 1, k: 5 } }), K1 = await EVO.brood(step, CTX({ far: 0.5, last: { from: P.flower, to: step, ops: ['nums.number'] }, liked: [P.hex] }), 8);
const fu = K1.find(k => k.how === 'further'); ok(fu && fu.st.params.a > 1.3 && fu.st.params.b === 1, 'further'); ok(K1.some(k => k.how === 'toward'), 'toward');

// taste
let taste = {}; const shown = [{ ops: ['flow.twist'] }, { ops: ['nums.number'] }, { ops: ['zoom.turn', 'flow.twist'] }]; for (let i = 0; i < 30; i++) taste = EVO.learn(taste, shown, shown[0]);
ok(taste['flow.twist'] > 2 && taste['flow.twist'] <= 3.5 && taste['nums.number'] < 0.8 && taste['nums.number'] >= 0.3, 'taste ' + JSON.stringify(taste)); JSON.parse(JSON.stringify(taste));
const share = async t => { let c = 0; for (let i = 0; i < 5; i++) for (const k of await EVO.brood(P.hex, CTX({ far: 0.4, taste: t }), 6)) c += k.ops.includes('flow.twist') ? 1 : 0; return c; }; { const a = await share({}), b = await share({ 'flow.twist': 3.5 }); ok(b > a, 'taste steers: ' + a + ' -> ' + b); }

// glide: starts exactly here, moves without jumps, whole numbers stay
for (const n of names) {
  const st = P[n], g = EVO.glide(st, CTX({ far: 0.4 })); ok(g.labels[0], n + ' glide has no direction'); ok(g.labels.every(l => !l || plain(l)) && g.labels[0] !== g.labels[1], n + ' glide names ' + g.labels); ok(EVO.keyOf(g.at(0, 0)) === EVO.keyOf(st), n + ' glide middle'); const big = [];
  for (const ax of [0, 1]) { if (!g.labels[ax]) continue; let last = null; const run = []; for (let i = -12; i <= 12; i++) { const o = ax ? g.at(0, i / 12) : g.at(i / 12, 0), p = pic(o); if (!ok(!!p, n + ' glide blank ' + g.labels[ax])) continue; ok(EVO.parts(o, 'form') === EVO.parts(st, 'form') && JSON.stringify(EVO.info(o).crit.map(q => q.v)) === JSON.stringify(EVO.info(st).crit.map(q => q.v)), n + ' glide moved a whole number'); if (last) run.push(diff(last, p)); last = p; if (Math.abs(i) === 12) big.push(diff(pic(st), p)); } ok(Math.max(...run) < 0.6, n + ' glide jumps on ' + g.labels[ax] + ' ' + Math.max(...run).toFixed(2)); }
  ok(Math.max(...big) > 0.2, n + ' glide barely moves');
}

// blends for every pair of kinds
let nb = 0; const tb = Date.now(); const some = ['rose', 'flower', 'spiro', 'wave', 'hex', 'surf', 'truchet', 'mix', 'baked', 'moved'];
for (const a of some) for (const b of some) if (some.indexOf(a) < some.indexOf(b)) { const ja = JSON.stringify([P[a], P[b]]), K = await EVO.blend(P[a], P[b], CTX({}), 4); nb += K.length; ok(K.length === 4, a + ' x ' + b + ': ' + K.length + ' blends'); ok(JSON.stringify([P[a], P[b]]) === ja, 'blend changed its input');
  for (const k of K) { ok(!!pic(k.st), a + ' x ' + b + ' blank: ' + k.note); ok(k.st.text.length <= 500 && (k.st.moves || []).length <= 4 && (k.st.layers || []).length <= 2 && plain(k.note) && k.why, a + ' x ' + b + ' ' + k.note); } if (K.length > 2) ok(K[0].share < K[K.length - 1].share + 0.02, a + ' x ' + b + ' order ' + K.map(k => k.share)); }
console.log(nb + ' blends, ' + ((Date.now() - tb) / nb).toFixed(1) + ' ms each');
// with the real pictures and the eye for beauty: kids are prettier than without it, tiny steps stay as pretty, the time is fair
{ const V = ctx.MouldEvoView, J0 = { pic: st => { try { return V.mini(st, 72); } catch (e) { return null; } }, diff: V.diff, press: V.press }, J1 = Object.assign({ grace: p => V.grace(p) }, J0), sc = st => V.grace(V.mini(st, 72)).score, mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  for (const f of [0.1, 0.6]) { const A = [], B = [], ms = [0, 0]; for (const n of ['flower', 'hex', 'sun', 'spiro', 'squircle']) for (const q of [0, 1]) { const t = Date.now(), K = await EVO.brood(P[n], CTX({ far: f, judge: q ? J1 : J0 }), 6); ms[q] += Date.now() - t; ok(K.length === 6, n + ' ' + f + ' real judge'); for (const k of K) { (q ? B : A).push(sc(k.st)); ok(plain(k.note), n + ' note ' + k.note); if (q && f < 0.2) ok(sc(k.st) > sc(P[n]) - 0.2, n + ' got ugly in a tiny step: ' + k.why); } }
    console.log('grace at', f, 'without', mean(A).toFixed(2), 'with', mean(B).toFixed(2), 'time x' + (ms[1] / ms[0]).toFixed(2)); ok(mean(B) > mean(A) + (f > 0.5 ? 0.04 : -0.02), 'grace helps at ' + f); ok(ms[1] < 2.2 * ms[0] + 300, 'grace is slow'); }
  for (const n of ['flower', 'hex', 'spiro', 'surf', 'moved']) { const g = EVO.glide(P[n], CTX({ far: 0.35, judge: J1 })), p0 = J0.pic(P[n]); for (const ax of [0, 1]) if (g.labels[ax]) { const at = u => J0.pic(ax ? g.at(0, u) : g.at(u, 0)), L = at(-1), R = at(1); ok(V.diff(p0, at(0.5)) > 0.06 && V.diff(p0, at(-0.5)) > 0.06 && V.diff(p0, L) > 0.13 && V.diff(p0, R) > 0.13, n + ' glide ' + g.labels[ax] + ' does little'); ok(V.diff(L, R) > 0.13, n + ' glide ' + g.labels[ax] + ' same both ways'); } }
}
// leaning: tap a way and the kids go that way, on every kind of design; blends of many kinds; words
{ const V = ctx.MouldEvoView, J = { pic: st => { try { return V.mini(st, 72); } catch (e) { return null; } }, diff: V.diff, press: V.press, grace: V.grace }, see = st => { const p = J.pic(st); J.grace(p); return p; };
  const kinds = { rose: 'polar', spiro: 'parametric', hex: 'implicit', surf: 'surface', wave: 'explicit', baked: 'baked', mix: 'layers', moved: 'moves' }, F = { polar: 0.6, parametric: 0.6, implicit: 0.25, surface: 0.6, explicit: 0.6, baked: 0.25, layers: 0.25, moves: 0.6 }, ms = [0, 0]; let weak = 0;
  for (const n of Object.keys(kinds)) { const t = Date.now(); await EVO.brood(P[n], CTX({ far: F[kinds[n]], judge: J }), 8); ms[0] += Date.now() - t; }
  ok(EVO.LEANS.map(l => l.name).join() === 'Calmer,Busier,Bolder,Finer,Rounder,Spikier,More even,More flow,More petals,Fewer petals', 'lean names');
  for (const { k } of EVO.LEANS) { const row = [], li = EVO.LEANS.findIndex(l => l.k === k), use = Object.keys(kinds).filter((_, i) => (i + li * 3) % 8 < 3); let all = 0; for (const n of use) { const t = Date.now(), K = await EVO.brood(P[n], CTX({ far: F[kinds[n]], judge: J, lean: k }), 8); ms[1] += Date.now() - t; ok(K.length === 8, n + ' ' + k + ': ' + K.length + ' kids');
      const p0 = see(P[n]), pics = K.map(q => see(q.st)), c = K.filter((q, i) => EVO.leans(k, P[n], p0, q.st, pics[i])).length; row.push(kinds[n] + ' ' + c); all += c; if (c < 6) weak++; ok(c >= 4, n + ' ' + k + ' only ' + c + ' of 8'); ok(new Set(K.map(q => EVO.keyOf(q.st))).size === K.length, 'lean twins'); for (const q of K) ok(plain(q.note) && !/less lobes/.test(q.note), n + ' ' + k + ' note ' + q.note);
      // the same thing asked in another way, straight from the design or the picture
      if (k === 'bolder' || k === 'finer') if (n !== 'surf') ok(K.filter(q => k === 'bolder' ? q.st.line_mm > P[n].line_mm : q.st.line_mm < P[n].line_mm).length >= 6, n + ' ' + k + ' line'); if (k === 'even') ok(pics.filter(p => p.gr.sym >= p0.gr.sym - 0.03).length >= 6, n + ' even'); if (k === 'busier' && ['rose', 'spiro', 'wave'].includes(n)) ok(med(pics.map(p => p.gr.len)) > p0.gr.len, n + ' busier length'); }
    console.log('lean', k.padEnd(8), row.join(', ')); ok(all >= 19, k + ' ' + all + ' of 24'); }
  console.log('lean time x' + (ms[1] / 3.75 / ms[0]).toFixed(2) + ', under 6 of 8: ' + weak + ' of 30'); ok(weak <= 2, 'weak leans ' + weak); ok(ms[1] / 3.75 < 1.6 * ms[0] + 100, 'leans are slow');
  // locks hold with a lean, nothing hangs
  for (const { k } of EVO.LEANS) for (const n of ['calmer', 'finer', 'spikier', 'more'].includes(k) ? ['baked'] : ['flower']) { const keep = { bolder: ['line'], finer: ['line'], flow: ['flow'], more: ['sym'], fewer: ['sym'] }[k] || ['form', 'flow'], K = await EVO.brood(P[n], CTX({ far: 0.5, judge: J, lean: k, keep }), 2); for (const q of K) for (const g of keep) ok(q.ops.includes('form.wave') || EVO.parts(q.st, g) === EVO.parts(P[n], g), n + ' ' + k + ' broke ' + g + ' by ' + q.ops); ok(K.length > 0, n + ' ' + k + ' locked gave none'); ok((await EVO.brood(P[n], CTX({ judge: J, lean: k, keep: EVO.GROUPS.map(g => g.k) }), 2)).length === 0, 'all locked lean'); }
  // blends: at least 4 ways among 7, none more than twice, each with its own words
  let few = 9; for (const [a, b] of [['rose', 'flower'], ['flower', 'hex'], ['hex', 'chladni'], ['wave', 'surf'], ['baked', 'moved'], ['flower', 'flower2']]) { const B = b === 'flower2' ? Object.assign({}, P.flower, { params: { a: 1, b: 3, k: 7 } }) : P[b], K = await EVO.blend(P[a], B, CTX({ judge: J }), 7), w = K.map(k => k.why.replace(/, \d+%.*/, '')), n = new Set(w).size; few = Math.min(few, n);
    ok(K.length === 7 && n >= 4, a + ' x ' + b + ' only ' + n + ' kinds'); ok(w.every(x => w.filter(y => y === x).length < 3), a + ' x ' + b + ' same kind 3 times'); ok(new Set(K.map(k => k.note)).size === 7 && K.every(k => plain(k.note)), a + ' x ' + b + ' notes ' + K.map(k => k.note)); }
  console.log('blend kinds, fewest:', few);
  let dup = 0, tot = 0; for (const n of ['flower', 'hex', 'moved', 'mix']) for (const f of [n === 'hex' ? 0.6 : 0.15]) { const K = await EVO.brood(P[n], CTX({ far: f, judge: J }), 8); tot += 8; dup += 8 - new Set(K.map(k => k.note)).size; for (const k of K) ok(!/less lobes/.test(k.note), 'less lobes'); } console.log('same words in a set:', dup, 'of', tot); ok(dup <= tot * 0.12, 'too many same notes');
}
console.log('checks', checks, 'failed', bad, 'in', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
if (bad) { console.log('evolve FAILED'); process.exit(1); } else console.log('evolve OK');
