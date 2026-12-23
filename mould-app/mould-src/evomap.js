// Evolve map: an endless atlas of shapes. Every whole-number cell (i, j) is one design; neighbours are relatives, far cells are strangers.
// Lands are scattered points on a coarse lattice, each with one family of shapes. Inside a land three slow directions move the
// family's numbers; near a border the two lands melt together, or one grows out of the other's middle. Cell (0, 0) is the start design.
// make(st, seed, {step 0..1}) -> { at(i, j), lands(i0, j0, i1, j1), find(name), fix(i, j, judge) }. No DOM, no Math.random: same input, same map.
(function (G) {
  'use strict';
  const C = G.MouldCore, EVO = G.MouldEvolve, MIX = G.MouldMix;
  const clone = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, TAU = 2 * Math.PI;
  const n = v => { const s = +(+v).toFixed(3); return s < 0 ? '(' + s + ')' : String(s || 0); };   // a number inside a formula
  const sg = v => (v < 0 ? ' - ' : ' + ') + n(Math.abs(v));
  // hash of whole numbers -> 0..1, always the same for the same input
  function hash(s, a, b, c) { let h = Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(a | 0, 0xcc9e2d51); h = Math.imul(h ^ (h >>> 15), 0x1b873593) ^ Math.imul(b | 0, 0x27d4eb2f); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) ^ Math.imul(c | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function noise(s, x, y, c) { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), h = (a, b) => hash(s, a, b, c) * 2 - 1; return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); }

  // ---------- families. Fields: a formula in x, y over [-1, 1], about 1 high, whose zero lines are the ridges. Lines sit 0.2 or more apart
  // (about 2.4 mm), so they press. v, w, z: the slow directions (about -1..1). h(k): fixed random picks of this land.
  const R = 'sqrt(x^2 + y^2)', A = 'atan2(y, x)', R2 = '(x^2 + y^2)', step = (v, lo, hi) => Math.round(clamp(lerp(lo, hi, (v + 1) / 2), lo, hi));
  const heart = (s) => 'sqrt(x^2 + (' + n(s) + ' y + 0.12 - 0.62 sqrt(abs(x)))^2)';
  const hole = (k, a) => ' - ' + n(a || 1.6) + ' exp(-' + n(k) + ' ' + R2 + ')';                      // clears the middle where many arms meet
  const poly = (m, turn) => 'cos(mod(' + A + sg(turn || 0) + ', ' + n(TAU / m) + ') - ' + n(Math.PI / m) + ')';
  const waves = (m, k, ph) => Array.from({ length: m }, (_, i) => { const a = Math.PI * i / m, c = k * Math.cos(a), s = k * Math.sin(a); return 'cos(' + n(c) + ' x' + sg(s) + ' y' + (ph ? sg(ph(i)) : '') + ')'; }).join(' + ');
  const F = [
    // round ones (r: they keep their middle)
    { name: 'Petals', r: 1, f: (v, w, z, h) => { const m = step(v, 4, 9), a = 0.1 + 0.09 * (w + 1); return 'cos(' + n(12.5 + 2 * z) + ' ' + R + ' (1 + ' + n(a) + ' cos(' + m + ' ' + A + ')) + ' + n(3 * h(1)) + ')'; } },
    { name: 'Spirals', r: 1, f: (v, w, z, h) => { const m = step(v, 2, 6), d = h(1) < 0.5 ? -1 : 1; return 'cos(' + m + ' ' + A + sg(d * (4 + 3 * w)) + ' ' + R + sg(z) + ')' + hole(26 - 3 * m); } },
    { name: 'Sunflowers', r: 1, f: (v, w, z) => { const m = step(v, 3, 5), k = 5.2 + 1.5 * w; return '1.5 sin(' + m + ' ' + A + ' - ' + n(k) + ' ' + R + sg(0.6 * z) + ') sin(' + m + ' ' + A + ' + ' + n(k) + ' ' + R + sg(-0.6 * z) + ')' + hole(17 - 2 * m, 1.3); } },
    { name: 'Stars', r: 1, f: (v, w, z) => { const m = step(v, 5, 8); return 'cos(' + n(11 + 2 * z) + ' ' + R + ' (1 + ' + n(0.24 + 0.12 * w) + ' abs(cos(' + n(m / 2) + ' ' + A + '))) + 1)'; } },
    { name: 'Suns', r: 1, f: (v, w, z) => { const m = step(v, 6, 11); return 'cos(' + m + ' ' + A + sg(1.2 * w) + ' sin(' + n(5 + z) + ' ' + R + '))' + ' - 3 exp(-' + n(3.7 + 0.8 * z) + ' ' + R2 + ') + 4.4 exp(-' + n(13 + 2 * z) + ' ' + R2 + ')'; } },
    { name: 'Lace', r: 1, f: (v, w, z) => { const m = step(v, 5, 9), k = 10 + 1.5 * z; return '0.8 cos(' + n(k) + ' ' + R + ') + ' + n(0.75 + 0.2 * w) + ' cos(' + m + ' ' + A + ') cos(' + n(k / 2) + ' ' + R + ') (1 - exp(-7 ' + R2 + '))'; } },
    { name: 'Dahlias', r: 1, f: (v, w, z) => { const m = step(v, 5, 9), k = 9.5 + 1.5 * z; return 'cos(' + n(k) + ' ' + R + ' - ' + n(1.5 + 0.4 * w) + ' abs(sin(' + n(m / 2) + ' ' + A + ' + ' + n(1.5708) + ' floor(' + n(k / TAU) + ' ' + R + '))))'; } },
    { name: 'Gems', r: 1, f: (v, w, z) => { const m = step(v, 3, 8); return 'cos(' + n(12 + 2 * z) + ' ' + R + ' ' + poly(m, m === 3 || m === 5 ? 1.5708 : 0) + sg(0.5 + w) + ')'; } },
    { name: 'Webs', r: 1, f: (v, w, z) => { const m = step(v, 3, 5), k = 10 + 1.5 * w; return '1.3 cos(' + m + ' ' + A + ') cos(' + n(k) + ' ' + R + ' (1 + ' + n(0.1 + 0.05 * z) + ' cos(' + 2 * m + ' ' + A + ')))' + hole(16, 1.1); } },
    { name: 'Snowflakes', r: 1, f: (v, w, z) => { const k = 8.5 + 1.5 * z; return n(0.55) + ' (' + waves(3, k) + ') + ' + n(0.35 + 0.3 * v) + ' cos(6 ' + A + ') + ' + n(0.3 * w) + ' cos(' + n(k * 1.2) + ' ' + R + ')'; } },
    { name: 'Rosettes', r: 1, f: (v, w, z, h) => { const m = h(1) < 0.6 ? 5 : 7, k = (m === 5 ? 9.2 : 9.5) + 1.6 * z; return n(0.42) + ' (' + waves(m, k) + sg(0.7 * v) + ') + ' + n(0.2 * w) + ' cos(' + 2 * m + ' ' + A + ')'; } },
    { name: 'Hearts', r: 1, f: (v, w, z) => 'cos(' + n(11.5 + 2 * v) + ' ' + heart(1.05 + 0.15 * w) + sg(1 + 1.2 * z) + ')' },
    { name: 'Drops', r: 1, f: (v, w, z) => 'cos(' + n(11 + 1.5 * v) + ' (sqrt(' + n(1.5 + 0.4 * w) + ' x^2 + (y + 0.15)^2) + ' + n(0.3 + 0.12 * z) + ' y))' },
    { name: 'Eyes', r: 1, f: (v, w, z) => 'cos(' + n(10 + 1.5 * v) + ' sqrt((abs(y) + ' + n(0.35 + 0.15 * w) + ' x^2)^2 + ' + n(0.22 + 0.08 * z) + ' x^2))' },
    { name: 'Shells', r: 1, f: (v, w, z, h) => { const m = step(v, 1, 3), d = h(1) < 0.5 ? -1 : 1; return 'cos(' + m + ' ' + A + sg(d * (10 + 1.5 * z)) + ' ' + R + '^' + n(0.85 + 0.15 * w) + ')'; } },
    { name: 'Pillows', r: 1, f: (v, w, z) => { const p = n(clamp(Math.exp(0.8 + 0.75 * v), 0.9, 5)); return 'cos(' + n(11.5 + 1.5 * z) + ' (abs(x)^' + p + ' + abs(y)^' + p + ')^' + n(1 / +p) + sg(1.5 * w) + ')'; } },
    { name: 'Moons', r: 1, f: (v, w, z) => 'cos(' + n(11 + 1.5 * v) + ' (' + R + ' + ' + n(0.35 + 0.15 * w) + ' x' + sg(0.25 * z) + ' y))' },
    { name: 'Clovers', r: 1, f: (v, w, z) => { const m = step(v, 3, 5); return 'cos(' + n(7.6 + 1.2 * z) + ' ' + R + '/(' + n(0.6 - 0.08 * w) + ' + ' + n(0.4 + 0.08 * w) + ' abs(cos(' + n(m / 2) + ' (' + A + ' - 1.571)))^0.8) + 0.6)'; } },
    { name: 'Blossoms', r: 1, f: (v, w, z) => { const m = v < 0.1 ? 6 : 8, c = (m === 6 ? 0.5 : 0.58) + 0.05 * w, r = c * (m === 6 ? 0.86 + 0.08 * z : 0.62 + 0.05 * z), a = q => '(mod(' + A + sg(q) + ', ' + n(2 * TAU / m) + ') - ' + n(TAU / m) + ')', d = q => '(sqrt(' + R2 + ' + ' + n(c * c) + ' - ' + n(2 * c) + ' ' + R + ' cos(' + a(q) + ')) - ' + n(r) + ')'; return '14 ' + d(0) + ' ' + d(TAU / m) + (m === 8 ? ' (1 - 1.7 exp(-14 ' + R2 + '))' : ''); } },
    // all-over ones
    { name: 'Bubbles', f: (v, w, z) => { const k = 8 + 1.5 * v; return n(0.62) + ' (' + waves(3, k, i => [0, 0.5, -0.5][i] * w) + ' + ' + n(0.75 + 0.2 * z) + ')'; } },
    { name: 'Honeycomb', f: (v, w, z) => { const k = 8.5 + 1.5 * v; return n(0.6) + ' (' + waves(3, k) + ' - ' + n(0.35 + 0.25 * z) + ') + ' + n(0.25 * w) + ' cos(' + n(k * 1.7) + ' x)'; } },
    { name: 'Nets', f: (v, w, z) => { const k = 6 + 1.2 * v; return n(0.62) + ' (cos(' + n(k) + ' x) + cos(' + n(k * (1 + 0.12 * z)) + ' y) + ' + n(0.5 + 0.35 * w) + ' cos(' + n(2 * k) + ' x) cos(' + n(k) + ' y))'; } },
    { name: 'Tiles', f: (v, w, z) => { const a = Math.PI * step(v, 1, 3), b = a + Math.PI * step(w, 1, 2); return n(0.75) + ' (cos(' + n(a) + ' x) cos(' + n(b) + ' y) + cos(' + n(b) + ' x) cos(' + n(a) + ' y)) + ' + n(0.22 * z) + ' cos(' + n(6) + ' ' + R + ')'; } },
    { name: 'Waves', flow: 1, f: (v, w, z) => 'sin(' + n(11 + 2 * v) + ' (y + ' + n(0.17 + 0.09 * w) + ' sin(' + n(4.5 + z) + ' x)))' },
    { name: 'Dunes', flow: 1, f: (v, w, z) => 'sin(' + n(11) + ' (y + ' + n(0.2 + 0.05 * w) + ' sin(' + n(3 + v) + ' x + ' + n(1 + z) + ') + ' + n(0.12) + ' sin(3.1 y - 2.3 x)))' },
    { name: 'Marble', flow: 1, f: (v, w, z) => 'sin(' + n(9) + ' (0.6 x + 0.8 y + ' + n(0.22 + 0.08 * w) + ' sin(3.7 x - 1.8 y' + sg(1.5 * v) + ') + ' + n(0.16 + 0.06 * z) + ' sin(2.6 x + 4.1 y)))' },
    { name: 'Ripples', f: (v, w, z) => { const k = n(11.5 + 1.5 * v), d = n(0.5 + 0.22 * w); return n(0.75) + ' (cos(' + k + ' sqrt((x - ' + d + ')^2 + y^2)) + cos(' + k + ' sqrt((x + ' + d + ')^2 + y^2))' + sg(0.3 * z) + ')'; } },
    { name: 'Wood', flow: 1, f: (v, w, z) => 'cos(' + n(11.5) + ' (sqrt((x - 0.3)^2 + ' + n(0.35 + 0.15 * w) + ' (y - 0.15)^2) + ' + n(0.1 + 0.05 * z) + ' sin(4.4 y' + sg(v) + ')))' },
    { name: 'Coral', flow: 1, f: (v, w, z, h) => { const k = 10.5 + v; return n(0.55) + ' (' + waves(6, k, i => 6.28 * h(i + 1) + [w, -w, z, -z, 0.7 * w, 0.7 * z][i] * 1.4) + ')'; } },
    { name: 'Islands', flow: 1, f: (v, w, z, h) => { const p = i => n(1.1 * h(i) - 0.55 + 0.25 * [v, w, z, -v, -w, -z][i - 1]); return 'cos(' + n(3.6) + ' ln(1/((x - ' + p(1) + ')^2 + (y - ' + p(2) + ')^2 + 0.03) + 1/((x - ' + p(3) + ')^2 + (y - ' + p(4) + ')^2 + 0.03) + 1/((x - ' + p(5) + ')^2 + (y - ' + p(6) + ')^2 + 0.03)))'; } },
    { name: 'Leaves', f: (v, w, z) => { const k = 11 + 1.5 * v; return 'cos(' + n(k) + ' (y - ' + n(0.75 + 0.35 * w) + ' abs(x)^' + n(0.85 + 0.2 * z) + ')) - 2.2 exp(-60 x^2)'; } },
    { name: 'Ferns', f: (v, w, z) => 'cos(' + n(11 + v) + ' (y - ' + n(0.35 + 0.1 * w) + ' abs(sin(' + n(3.6 + 0.6 * z) + ' x))^0.8))' },
    { name: 'Zigzags', flow: 1, f: (v, w, z) => 'sin(' + n(11.5 + 1.5 * v) + ' (y + ' + n(0.17 + 0.05 * w) + ' asin(0.98 sin(' + n(5 + 1.2 * z) + ' x))))' },
    { name: 'Magnets', f: (v, w, z) => { const d = n(0.55 + 0.12 * w), k = step(v, 3, 5); return 'cos(' + k + ' (atan2(y, x - ' + d + ') + ' + (1) + ' atan2(y, x + ' + d + '))' + sg(1.2 * z) + ' x) - 1.6 exp(-22 ((abs(x) - ' + d + ')^2 + y^2))'; } },
    { name: 'Weave', f: (v, w, z) => { const k = n(8.5 + v); return 'sin(' + k + ' (x + ' + n(0.1 + 0.05 * w) + ' sin(' + n(4.2 + z) + ' y))) + sin(' + k + ' (y + ' + n(0.1 + 0.05 * w) + ' sin(' + n(4.2 + z) + ' x)))'; } },
    { name: 'Scales', f: (v, w, z) => { const s = 1.55 + 0.2 * v, X = 'mod(' + n(s) + ' x + 0.5 mod(floor(' + n(s * 1.3) + ' y + 8), 2) + 8.5, 1)', Y = 'mod(' + n(s * 1.3) + ' y + 8, 1)'; return 'cos(' + n(5.8 + 0.4 * w) + ' sqrt((2 ' + X + ' - 1)^2 + ' + Y + '^2)' + sg(0.5 * z) + ')'; } },
    { name: 'Loops', f: (v, w, z, h) => { const s = n(1.75 + 0.35 * v), X = '(' + s + ' x' + sg(7 + 0.5 * w) + ')', Y = '(' + s + ' y' + sg(3 + 0.5 * z) + ')', u = 'abs(floor(2 mod(sin(12.99 floor' + X + ' + 78.23 floor' + Y + ' + ' + n(40 * h(1)) + ') 437.5, 1)) - mod' + X.replace(/\)$/, ', 1)') + ')', q = 'mod' + Y.replace(/\)$/, ', 1)'); return '3 (min(' + u + '^2 + ' + q + '^2, (1 - ' + u + ')^2 + (1 - ' + q + ')^2) - 0.25)'; } },
  ];
  // single lines: x and y as formulas of the angle u, k turns to close
  const pol = r => u => { const q = '(' + r(u) + ')'; return [q + ' cos(' + u + ')', q + ' sin(' + u + ')']; };
  const L_ = [
    { name: 'Roses', c: (v, w, z) => { const m = step(v, 4, 7); return { k: 1, at: pol(u => '0.7 + ' + n(0.27 + 0.07 * w) + ' cos(' + m + ' ' + u + ') + ' + n(0.07 * z) + ' cos(' + 2 * m + ' ' + u + ')'), echo: 3 }; } },
    { name: 'Ribbons', c: (v, w, z) => { const m = step(v, 3, 7); return { k: 1, at: u => { const g = (f, s) => f + '(' + u + ')' + s + n(0.62 + 0.14 * w) + ' ' + f + '(' + (m - 1) + ' ' + u + ') + ' + n(0.12 * z) + ' ' + f + '(' + (m + 1) + ' ' + u + ')'; return [g('cos', ' + '), g('sin', ' - ')]; } }; } },
    { name: 'Knots', c: (v, w, z) => { const q = [[5, 2], [7, 3], [8, 3], [7, 2]][step(v, 0, 3)]; return { k: q[1], at: pol(u => '0.66 + ' + n(0.24 + 0.08 * w) + ' cos(' + n(q[0]) + '/' + q[1] + ' ' + u + ') + ' + n(0.05 * z) + ' cos(' + 2 * q[0] + '/' + q[1] + ' ' + u + ')') }; } },
    { name: 'Butterflies', c: (v, w, z) => ({ k: 1, at: u => { const r = '(exp(cos(' + u + ')) - ' + n(2 + 0.3 * v) + ' cos(4 ' + u + ')' + sg(0.35 * w) + ' cos(2 ' + u + ')' + sg(0.25 * z) + ')'; return ['0.35 sin(' + u + ') ' + r, '0.35 cos(' + u + ') ' + r]; } }) },
  ];
  const FAM = F.concat(L_);
  FAM.forEach((q, i) => { q.id = i; });

  // ---------- the start design as a land of its own
  const swap = (s, name, by) => s.replace(new RegExp('(?<![A-Za-z_])' + name + '(?![A-Za-z_0-9(])', 'g'), ' ' + by), parse = t => { try { return C.parse(t); } catch (e) { return null; } };
  const domOf = (st, sp) => Object.assign({}, sp.domain, (st.domain || {})[sp.kind] || {});
  // body of a start design over [-1, 1], as high and steep as the families. null when it has no such form
  function homeField(st, sp, W) {
    if (!sp || (sp.kind !== 'implicit' && sp.kind !== 'surface') || (st.layers || []).length) return null;
    let t = st.text; for (const p of sp.params) if (/^[a-z]\w*$/i.test(p)) t = swap(t, p, '(' + n(isFinite(+(st.params || {})[p]) ? +st.params[p] : 1) + ')');
    const d = domOf(st, sp), lin = q => { const c = (+d[q][0] + +d[q][1]) / 2, k = (d[q][1] - d[q][0]) / 2 / W; return Math.abs(k - 1) < 1e-6 && Math.abs(c) < 1e-6 ? q : '(' + n(k) + ' ' + q + (Math.abs(c) < 1e-6 ? '' : sg(c)) + ')'; };
    t = swap(swap(t, 'x', lin('x')), 'y', lin('y')).replace(/\s+/g, ' ');
    let body; if (sp.kind === 'surface') body = t.replace(/^\s*z\s*=/, '').trim(); else { const i = t.indexOf('='), b = t.slice(i + 1).trim(); body = i < 0 ? t : t.slice(0, i).trim() + (/^0(\.0*)?$/.test(b) ? '' : ' - (' + b + ')'); }
    const q = parse('(' + body + ') = 0'); if (!q || q.kind !== 'implicit' || q.params.length) return null;
    const V = [], S = []; for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) { const x = W * (-0.93 + i / 7), y = W * (-0.93 + j / 7), a = q.funcs[0](x, y), b = q.funcs[0](x + 1e-3, y), c = q.funcs[0](x, y + 1e-3); if (isFinite(a + b + c)) { V.push(a); S.push(Math.hypot(b - a, c - a) * 1e3); } }
    if (V.length < 60) return null; V.sort((a, b) => a - b); S.sort((a, b) => a - b);
    const lo = V[Math.floor(V.length * 0.04)], hi = V[Math.floor(V.length * 0.96)], sl = S[S.length >> 1]; if (!(hi - lo > 1e-6)) return null;
    if (sp.kind === 'surface') return { text: 'cos(' + n(3 * Math.PI / (hi - lo)) + ' (' + body + sg(-lo) + '))', z: body, zk: 2 / (hi - lo) };
    return { text: n(clamp(7 / Math.max(sl, 1e-3), 1e-2, 50)) + ' (' + body + ')' };
  }
  // y = f(x): one line is bare, so away from the start it is stacked up and down the face
  function homeStack(st, sp, W, k) {
    if (!sp || sp.kind !== 'explicit' || (st.layers || []).length || !/^\s*y\s*=/.test(st.text)) return null;
    let t = st.text.replace(/^\s*y\s*=/, '').trim(); for (const p of sp.params) t = swap(t, p, '(' + n(isFinite(+(st.params || {})[p]) ? +st.params[p] : 1) + ')');
    const d = domOf(st, sp).x.map(Number), h = (d[1] - d[0]) / 2, c = (d[0] + d[1]) / 2, P = sp.params.map(p => isFinite(+(st.params || {})[p]) ? +st.params[p] : 1); let lo = 1e18, hi = -1e18, up = 0, last = NaN;
    for (let i = 0; i <= 80; i++) { const y = sp.funcs[0](d[0] + i / 80 * 2 * h, ...P); if (!isFinite(y)) continue; lo = Math.min(lo, y); hi = Math.max(hi, y); if (isFinite(last)) up = Math.max(up, Math.abs(y - last) * 40 / h); last = y; } if (!(hi > lo)) return null;
    const m = Math.min(0.45 / (hi - lo), 1.6 / Math.max(up, 1e-6) / h);
    const o = { text: 'cos(' + n(k) + ' (y - ' + String(+m.toPrecision(3)) + ' (' + swap(t, 'x', '(' + n(h / W) + ' x' + sg(c) + ')') + sg(-(lo + hi) / 2) + ')) + 1.571)' }; return parse(o.text + ' = 0') ? o : null;
  }
  function homeCurve(st, sp) {
    if (!sp || (sp.kind !== 'polar' && sp.kind !== 'parametric') || (st.layers || []).length) return null;
    const ax = sp.axes[0], d = domOf(st, sp)[ax].map(Number), k = (d[1] - d[0]) / TAU; if (!(k > 0) || Math.abs(d[0]) > 1e-6) return null;
    let t = st.text; for (const p of sp.params) t = swap(t, p, '(' + n(isFinite(+(st.params || {})[p]) ? +st.params[p] : 1) + ')');
    let P; try { P = C.sample(sp, st.params || {}, domOf(st, sp), 160).lines; } catch (e) { return null; } let m = 0; for (const l of P) for (const q of l) m = Math.max(m, Math.abs(q[0]), Math.abs(q[1])); if (!(m > 0) || !isFinite(m)) return null;
    const c = n(1 / m); let at;
    if (sp.kind === 'polar') { const b = t.replace(/^\s*r\s*=/, ''); if (b.includes('=')) return null; at = pol(u => c + ' (' + swap(b, 'theta', '(' + u + ')').trim() + ')'); }
    else { const q = /^\s*x\s*=([\s\S]+?),\s*y\s*=([\s\S]+)$/.exec(t); if (!q) return null; at = u => [q[1], q[2]].map(s => c + ' (' + swap(s, 't', '(' + u + ')').trim() + ')'); }
    return { k, at };
  }

  const KEEP = ['top', 'ptype', 'ear', 'style', 'line_mm', 'amp_mm', 'fill_pct', 'mirror', 'off_x', 'off_y', 'depth1'];
  const RANK = { wave: 0, stretch: 0, sym: 1, petal: 2, bulge: 2, ripple: 2, twist: 3, swirl: 3, echo: 4, ring: 5 }, TOP = { twist: 180, swirl: 180, bulge: 0.8 };

  function make(st0, seed, opts) {
    opts = opts || {}; seed = (Math.floor(+seed || 0) ^ 0x5bd1e995) | 0;
    const st = clone(st0), step_ = clamp(opts.step === undefined ? 0.4 : +opts.step || 0, 0, 1), S = lerp(9, 3, step_ ** 0.8), H = (a, b, c) => hash(seed, a, b, c), N = FAM.length;
    const WIDE = clamp(0.3 * S, 1.1, 2.4), WD = st.ptype === 'ear6' ? 1.45 : 1, spread = lerp(1.15, 1.9, step_);   // border width in cells; an earring shows more of the pattern; how far a land wanders
    const order = FAM.map((_, i) => [H(i, 77, 5), i]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
    const base = clone(st); for (const k of ['moves', 'baked', 'art', 'layers', 'text', 'params', 'domain']) delete base[k];
    const sp0 = st.baked || st.art ? null : parse(st.text || ''), info = !st.baked && !st.art && EVO ? EVO.info(st) : { cont: [], knobs: [], kind: '' };
    const lands = new Map();
    function land(a, b) {
      const key = a + ',' + b; if (lands.has(key)) return lands.get(key);
      const home = !a && !b, jit = 0.33, L = { a, b, home, id: home ? 'home' : 'L' + key, x: home ? 0 : (a + (H(a, b, 1) - 0.5) * 2 * jit) * S, y: home ? 0 : (b + (H(a, b, 2) - 0.5) * 2 * jit) * S, rank: H(a, b, 3), h: k => H(a, b, 40 + k) };
      if (home) { L.name = 'Start'; const g = info.cont.filter(q => Math.abs(q.v) > 1e-6), i = Math.floor(H(0, 0, 9) * g.length); L.g = g.length > 1 ? [g[i], g[(i + 1 + Math.floor(H(0, 0, 8) * (g.length - 1))) % g.length]] : g; }
      else {
        const p = (a * 7 + b * 16 + Math.floor(H(a, b, 4) * 4)) % N; L.f = FAM[order[(p + N) % N]]; L.name = L.f.name;
        // flowing families are often folded round into a kaleidoscope: calmer, more like jewellery
        if (L.f.flow && H(a, b, 5) < 0.55) { L.sym = { n: 3 + Math.floor(H(a, b, 6) * 4), a: Math.floor(H(a, b, 7) * 12) * 15 }; L.name = 'Mirrored ' + L.name.toLowerCase(); }
      }
      const t = H(a, b, 10) * TAU, f = H(a, b, 11) < 0.5 ? -1 : 1; L.dir = [Math.cos(t), Math.sin(t), -f * Math.sin(t), f * Math.cos(t)];
      if (lands.size > 4000) lands.clear(); lands.set(key, L); return L;
    }
    // the slow directions of a land at a cell: 0, 0, 0 at its middle
    function slow(L, i, j) { const x = (i - L.x) / S * spread, y = (j - L.y) / S * spread, d = L.dir, v = clamp(x * d[0] + y * d[1], -1.3, 1.3), w = clamp(x * d[2] + y * d[3], -1.3, 1.3); return [v, w, clamp(0.9 * (noise(seed, i / S * 0.8, j / S * 0.8, 21) - (L.home ? noise(seed, 0, 0, 21) : 0)), -1, 1)]; }
    // how much a flow is present here: the same slow weather over the whole map, zero over the start
    const wind = (i, j, c) => { const q = noise(seed, i / S * 0.62 + 0.31, j / S * 0.62 + 0.17, c), d = Math.hypot(i, j) / S; return Math.sign(q) * smooth((Math.abs(q) - 0.18) / 0.6) * smooth(d / 0.9); };

    // one land's own look at a cell -> {field | curve, moves, st (home)}
    function look(L, i, j, vw) {
      const [v, w, z] = vw || slow(L, i, j);
      if (L.home) {
        let o = clone(st), txt = o.text; const mv = clone(st.moves || []);
        if (info.cont.length && !st.baked && !st.art) { L.g.forEach((q, k) => { const m = Math.exp((k ? w : v) * 0.32); if (q.p) o.params = Object.assign({}, o.params, { [q.p]: +(q.v * m).toFixed(4) }); });
          const ch = []; L.g.forEach((q, k) => { if (!q.p) for (const a of q.at) ch.push([a.i, a.n, q.v * Math.exp((k ? w : v) * 0.32)]); }); ch.sort((a, b) => b[0] - a[0]); for (const [a, l, x] of ch) txt = txt.slice(0, a) + String(+x.toFixed(4)) + txt.slice(a + l); o.text = txt; if (!parse(txt)) o = clone(st); }
        if (sp0 && (sp0.kind === 'implicit' || sp0.kind === 'surface')) { const d = domOf(st, sp0), e = {}; for (const a of Object.keys(d)) { const c = (+d[a][0] + +d[a][1]) / 2, k = (d[a][1] - d[a][0]) / 2 * Math.exp(0.5 * z); e[a] = [+(c - k).toFixed(4), +(c + k).toFixed(4)]; } o.domain = Object.assign({}, o.domain, { [sp0.kind]: e }); }
        const few = !info.cont.length || st.baked, add = (k, a) => { const q = mv.find(m => m.k === k); if (q) q.a = clamp((+q.a || 0) + a, -TOP[k], TOP[k]); else if (mv.length < 4 && Math.abs(a) > 1e-3) mv.push({ k, a }); };
        add('twist', (few ? 60 : 32) * v); add('bulge', (few ? 0.5 : 0.25) * w); if (few) add('swirl', 60 * z); mv.sort((a, b) => RANK[a.k] - RANK[b.k]);
        const pile = homeStack(o, sp0 && parse(o.text), WD, 11 + 1.5 * z); if (pile) return { field: pile, moves: mv, turn: +st.rotate_deg || 0 };
        return { st: o, moves: mv, turn: +st.rotate_deg || 0, sp: sp0 && parse(o.text) };
      }
      const f = L.f, mv = []; if (L.sym) mv.push({ k: 'sym', n: L.sym.n, m: 1, a: ((L.sym.a + 26 * w + 540) % 360) - 180 });
      const r = f.r || L.sym, tw = wind(i, j, 31) * (f.c ? 55 : r ? 70 : 60), bu = wind(i, j, 32) * 0.4; if (Math.abs(tw) > 1) mv.push({ k: 'twist', a: tw }); if (Math.abs(bu) > 0.01 && !f.c) mv.unshift({ k: 'bulge', a: bu });
      const o = { moves: mv.sort((a, b) => RANK[a.k] - RANK[b.k]), turn: 0 };
      if (f.f) o.field = { text: f.f(v, w, z, L.h) }; else { o.curve = f.c(v, w, z, L.h); if (o.curve.echo && L.h(9) < 0.75) mv.push({ k: 'echo', n: o.curve.echo, s: 0.62, a: 0 }); }
      return o;
    }
    const wear = (o, m, turn) => { const q = Object.assign(clone(base), { layers: [], params: {}, mix_zoom: 100, baked: null, art: null }, o); q.moves = tidy(m); q.rotate_deg = +(turn || 0).toFixed(1); return q; };
    const tidy = m => { const L = m.slice(0, 4).map(q => { const o = {}; for (const k in q) o[k] = typeof q[k] === 'number' ? +q[k].toFixed(3) : q[k]; return o; }); return G.MouldMoves ? G.MouldMoves.clean(L) : L; };
    const U = () => ({ x: [-WD, WD], y: [-WD, WD] });
    const ofField = (t, m, turn) => wear({ text: t + ' = 0', domain: Object.assign({}, st.domain, { implicit: U() }) }, m, turn);
    const turns = (k, s) => n(k) === '1' ? 't' : s ? n(k) + ' t' : '(' + n(k) + ' t)';
    const ofCurve = (c, m, turn) => { const [x, y] = c.at('t'); return wear({ text: 'x = ' + x + ', y = ' + y, domain: Object.assign({}, st.domain, { parametric: { t: [0, +(TAU * c.k).toFixed(4)] } }) }, m, turn); };
    const plain = o => o.st ? Object.assign(o.st, { moves: tidy(o.moves), rotate_deg: o.turn }) : o.field ? ofField(o.field.text, o.moves, o.turn) : ofCurve(o.curve, o.moves, o.turn);
    // moves of two lands, share t of the second: amounts slide, folds and copies change over half way
    function mixMoves(A, B, t) { const L = []; for (const k of Object.keys(RANK)) { const p = A.find(m => m.k === k), q = B.find(m => m.k === k); if (!p && !q) continue; if (k === 'sym' || k === 'echo' || k === 'ring' || (p && p.f)) { const x = t < 0.5 ? p : q; if (x) L.push(x); continue; } const x = Object.assign({}, t < 0.5 ? p || q : q || p); x.a = lerp(p ? p.a : 0, q ? q.a : 0, t); if (Math.abs(x.a) > 1e-3) L.push(x); } return L.sort((a, b) => RANK[a.k] - RANK[b.k]).slice(0, 4); }
    // t: share of B (0..1), a border look that passes smoothly from one to the other
    function join(LA, LB, i, j, t) {
      const A = look(LA, i, j), B = look(LB, i, j), hm = A.st ? A : B.st ? B : null;
      if (hm) { const f = homeField(hm.st, hm.sp, WD), c = f ? null : homeCurve(hm.st, hm.sp); hm.field = f; hm.curve = c; if (f && f.text.length > 300) hm.field = null; }
      const M = mixMoves(A.moves, B.moves, t), turn = lerp(A.turn, B.turn, t), near = t < 0.5 ? A : B, far = t < 0.5 ? B : A, s = Math.min(t, 1 - t);
      if (A.field && B.field) {
        if (hm && hm.field.z && (hm === near)) { const o = hm === A ? B : A, q = hm === A ? t : 1 - t; const z = 'z = ' + n((1 - q) * hm.field.zk) + ' (' + hm.field.z + ') + ' + n(0.9 * q) + ' (' + o.field.text + ')'; if (z.length < 470) return wear({ text: z, domain: Object.assign({}, st.domain, { surface: U() }) }, M, turn); }
        const ra = LA.home ? 0 : !!(LA.f.r || LA.sym), rb = LB.home ? 0 : !!(LB.f.r || LB.sym), a = A.field.text, b = B.field.text;
        if (a.length + b.length < 410) {
          if ((ra || rb) && !(LA.home || LB.home)) {                                                 // one opens in the middle of the other. The same one from both sides of the border
            const inA = ra !== rb ? ra : LA.rank < LB.rank, inn = inA ? a : b, out = inA ? b : a, q = inA ? t : 1 - t, r = lerp(1.25, 0.12, q);
            if (hash(seed ^ 0x51ab, LA.a + LB.a, LA.b + LB.b, 3) < 0.7) { const rr = lerp(1.12, 0.14, q); return ofField('9 (' + R + ' - ' + n(rr) + ') ((' + out + ') + ((' + inn + ') - (' + out + '))/(1 + exp(60 (' + R + ' - ' + n(rr) + '))))', M, turn); }      // a medallion: a ring between the two
            return ofField('(' + out + ') + ((' + inn + ') - (' + out + '))/(1 + exp(9 (' + R + ' - ' + n(r) + ')))', M, turn);
          }
          return ofField(n(1 - t) + ' (' + a + ') + ' + n(t) + ' (' + b + ')', M, turn);
        }
      }
      if (A.curve && B.curve) { const c = A.curve, d = B.curve, p = c.at(turns(c.k)), q = d.at(turns(d.k)), g = k => n(1 - t) + ' (' + p[k] + ') + ' + n(t) + ' (' + q[k] + ')', x = 'x = ' + g(0) + ', y = ' + g(1); if (x.length < 470) return wear({ text: x, domain: Object.assign({}, st.domain, { parametric: { t: [0, +TAU.toFixed(4)] } }) }, M, turn); }
      // else the smaller share sits in the middle of the bigger one and grows
      const o = plain(near), sp = near.st ? near.sp : 1; if (s > 0.12 && MIX && !far.st && !(sp && sp.kind === 'surface') && !(near.st && st.art) && (o.layers || []).length < 2) {
        const one = far.field ? { text: far.field.text + ' = 0', d: U() } : (() => { const q = ofCurve(far.curve, []); return { text: q.text, d: q.domain.parametric }; })(), size = Math.round(lerp(24, 58, (s - 0.12) / 0.38));
        o.layers = (o.layers || []).concat([Object.assign(MIX.newLayer(t < 0.5 ? LB.name : LA.name, one.text, {}, one.d), { win: 'circle', size, zoom: far.field ? 90 : Math.round(size * 0.9), ring: true, gap: true })]);
        o.moves = tidy(mixMoves(near.moves, [], s).filter(m => m.k !== 'echo'));
      }
      return o;
    }
    function where(i, j) {
      const a = Math.round(i / S), b = Math.round(j / S); let p = null, q = null, dp = 1e18, dq = 1e18;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const L = land(a + x, b + y), d = Math.hypot(i - L.x, j - L.y) * (L.home ? 0.85 : 1); if (d < dp) { q = p; dq = dp; p = L; dp = d; } else if (d < dq) { q = L; dq = d; } }
      return { p, q, t: 0.5 * (1 - smooth((dq - dp) / WIDE)) };
    }
    const cache = new Map(), fixed = new Map(), keep = (m, k, v) => { if (m.size > 3000) m.clear(); m.set(k, v); return v; }, copy = c => ({ st: clone(c.st), land: c.land, name: c.name, home: c.home });
    const valid = o => o.baked || o.art || ((o.text || '').length <= 480 && !!parse(o.text));
    function cell(i, j) {
      i = Math.round(+i || 0); j = Math.round(+j || 0); const key = i + ',' + j; if (cache.has(key)) return cache.get(key);
      const { p, q, t } = where(i, j), out = { land: p.id, name: p.name, home: !i && !j };
      if (out.home) out.st = clone(st0); else {
        try { out.st = t > 0.06 ? join(p, q, i, j, t) : plain(look(p, i, j)); if (!valid(out.st)) out.st = null; } catch (e) { out.st = null; }
        if (!out.st) try { out.st = plain(look(p, i, j)); if (!valid(out.st)) out.st = clone(st); } catch (e) { out.st = clone(st); }
        if (out.st.moves && !out.st.moves.length) out.st.moves = [];
      }
      return keep(cache, key, out);
    }
    const at = (i, j) => copy(cell(i, j));
    // the same cell, nudged when it draws nothing, is crowded or would tear. judge(st) -> {ok, score, ink} or null; or {pic, press}
    function fix(i, j, judge) {
      const c = cell(i, j), key = Math.round(i) + ',' + Math.round(j); if (c.home || !judge) return copy(c); if (fixed.has(key)) return copy(fixed.get(key));
      const J = o => { try { const r = judge.press ? judge.press(judge.pic(o)) : judge(o); return r || null; } catch (e) { return null; } }, bare = r => r && r.ink !== undefined ? clamp((0.13 - r.ink) / 0.05, 0, 1) : 0, val = r => r ? (r.ok ? 2 : 0) + (+r.score || 0) - 1.5 * bare(r) : -1;
      const zoomed = (o, k) => { const p = o.baked ? null : parse(o.text); if (!p || p.kind !== 'implicit') return null; const d = domOf(o, p), e = {}; for (const a of ['x', 'y']) { const m = (+d[a][0] + +d[a][1]) / 2, h = (d[a][1] - d[a][0]) / 2 * k; e[a] = [+(m - h).toFixed(4), +(m + h).toFixed(4)]; } return Object.assign(clone(o), { domain: Object.assign({}, o.domain, { implicit: e }) }); };
      let best = c.st, r = J(c.st), b = val(r); const { p } = where(i, j), sl = slow(p, i, j), few = bare(r) > 0;
      const T = [() => zoomed(c.st, few ? 1.2 : 0.86), () => zoomed(c.st, few ? 1.4 : 0.74), () => Object.assign(clone(c.st), { moves: (c.st.moves || []).filter(m => m.k === 'sym') }), () => plain(look(p, i, j)), () => { const o = plain(look(p, i, j, sl.map(v => v * 0.4))); return p.home ? o : zoomed(o, 0.85) || o; }];
      for (let k = 0; k < T.length && b < 2; k++) { let o = null; try { o = T[k](); } catch (e) {} if (!o || !valid(o)) continue; const q = val(J(o)); if (q > b + 1e-9) { b = q; best = o; } }
      if (b < 0) best = clone(st);
      return copy(keep(fixed, key, Object.assign({}, c, { st: best })));
    }
    function list(i0, j0, i1, j1) { const out = [], a0 = Math.floor(Math.min(i0, i1) / S) - 1, a1 = Math.ceil(Math.max(i0, i1) / S) + 1, b0 = Math.floor(Math.min(j0, j1) / S) - 1, b1 = Math.ceil(Math.max(j0, j1) / S) + 1;
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const L = land(a, b); if (L.x >= Math.min(i0, i1) - 0.5 && L.x <= Math.max(i0, i1) + 0.5 && L.y >= Math.min(j0, j1) - 0.5 && L.y <= Math.max(j0, j1) + 0.5) out.push({ x: L.x, y: L.y, name: L.name, id: L.id }); } return out; }
    // the nearest land of a kind, for "take me to"
    function find(name) { const w = String(name || '').toLowerCase(); let best = null, bd = 1e18; for (let b = -14; b <= 14; b++) for (let a = -14; a <= 14; a++) { const L = land(a, b), d = L.x * L.x + L.y * L.y; if (d < bd && !L.home && L.name.toLowerCase().includes(w)) { bd = d; best = L; } } return best ? { x: Math.round(best.x), y: Math.round(best.y), name: best.name, id: best.id } : null; }
    return { at, fix, lands: list, find, size: S };
  }
  G.MouldEvoMap = { make, KINDS: FAM.map(f => f.name) };
})(typeof window !== 'undefined' ? window : globalThis);
