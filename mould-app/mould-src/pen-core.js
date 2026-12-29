/* Pen studio engine: a layered height drawing on a pendant or earring template. No screen code here (runs in Node too).
   Heights are -1..1: +1 = full raise, 0 = the plain face, -1 = full cut. Each layer keeps p (height x cover) and a (cover), so
   layers stack like paint: drawing at height 0 flattens what is under it. One cell is PX mm. Row 0 is the top. */
(function (G) {
'use strict';
const PX = 0.05, APX = 0.08;                 // drawing cell, saved-art cell (mm). The engine blurs by 0.09 mm, so 0.08 keeps all it can use
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- templates
function inPoly(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j];
  if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function dist2poly(P, x, y) { let m = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], ex = b[0] - a[0], ey = b[1] - a[1], ll = ex * ex + ey * ey;
  const t = ll ? clamp(((x - a[0]) * ex + (y - a[1]) * ey) / ll, 0, 1) : 0, dx = x - a[0] - t * ex, dy = y - a[1] - t * ey, d = dx * dx + dy * dy; if (d < m) m = d; } return Math.sqrt(m); }
function thinPoly(P, eps) { const o = []; for (const q of P) { const l = o[o.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > eps) o.push(q); } return o; }
// v6 pendant outline: the hull of the 14 mm circle and the small top circle (same rule as v5b.js outline('V6'))
function v6Pts() { const R = 14, r = 9, c = 9, a = Math.asin((R - r) / c), P = [];
  for (let i = 0; i <= 80; i++) { const t = a + (Math.PI - 2 * a) * i / 80; P.push([r * Math.cos(t), c + r * Math.sin(t)]); }
  for (let i = 0; i <= 160; i++) { const t = Math.PI - a + (Math.PI + 2 * a) * i / 160; P.push([R * Math.cos(t), R * Math.sin(t)]); } return P; }
const tcache = {};
// st: { ptype, ear, top }. Gives the blank: outline distance, base height (mm) and how much of the art shows at each cell
function template(st, P5) {
  const ear = st.ptype === 'ear6', key = ear ? 'ear:' + st.ear : 'v6:' + (st.top === 'full' ? 'full' : 'band');
  if (tcache[key]) return tcache[key];
  const E = P5.EAR, V6 = P5.V6, e = ear ? P5.earShapes().find(x => x.name === st.ear) : null;
  if (ear && !e) throw new Error('unknown earring shape: ' + st.ear);
  const P = thinPoly(ear ? e.pts : v6Pts(P5), 0.12), pad = 0.8;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const w = Math.ceil((x1 - x0) / PX), h = Math.ceil((y1 - y0) / PX), N = w * h;
  const dr = new Float32Array(N), base = new Float32Array(N), live = new Float32Array(N), cut = new Float32Array(N).fill(1);
  // distance on a coarse grid, then smooth between (fast, and exact enough for 0.05 mm cells)
  const q = 4, cw = Math.ceil(w / q) + 2, ch = Math.ceil(h / q) + 2, D = new Float32Array(cw * ch);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const x = x0 + (i * q + 0.5) * PX, y = y1 - (j * q + 0.5) * PX, d = dist2poly(P, x, y); D[j * cw + i] = inPoly(P, x, y) ? d : -d; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const fi = i / q, fj = j / q, a = fi | 0, b = fj | 0, u = fi - a, v = fj - b, o = b * cw + a, k = j * w + i;
    const d = dr[k] = (D[o] * (1 - u) + D[o + 1] * u) * (1 - v) + (D[o + cw] * (1 - u) + D[o + cw + 1] * u) * v;
    const x = x0 + (i + 0.5) * PX, y = y1 - (j + 0.5) * PX;
    if (d <= 0) continue;
    if (ear) {
      const dh = Math.hypot(x - e.hole[0], y - e.hole[1]);
      live[k] = clamp((d - E.MARGIN) / E.FADE, 0, 1) * clamp((dh - E.HOLE_CLR) / E.FADE, 0, 1);
      base[k] = dh < E.R ? 0 : E.T; if (dh < E.R) live[k] = 0;
    } else {
      const t = clamp(d / 1.5, 0, 1), bead = P5.FIELD - 0.2 + (P5.RIM_H - P5.FIELD + 0.2) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
      const band = st.top === 'full' ? 0 : smooth((y - (V6.BAND_Y - V6.BAND_W / 2)) / V6.BAND_W);
      base[k] = (d < 1.5 ? Math.max(bead, d > 1.275 ? P5.FIELD : 0) : P5.FIELD); live[k] = d < 1.3 ? 0 : (1 - band) * clamp((d - 1.3) / 0.2, 0, 1);
      if (band > 0) base[k] = Math.max(base[k], P5.FIELD + 0.6 * band * (d >= 1.3 ? 1 : 0));
      cut[k] = 1 - tunnelGuard(y, V6);
    }
  }
  return tcache[key] = { key, ear, name: ear ? st.ear + ' earring' : st.top === 'full' ? 'Pendant, art over the band' : 'Pendant, plain band',
    st: { ptype: ear ? 'ear6' : 'pendant', ear: st.ear, top: st.top === 'full' ? 'full' : 'band' }, P, hole: ear ? e.hole : null, holeR: E.R, w, h, N, x0, y1, dr, base, live, cut, amax: ear ? E.A_MAX : P5.A_MAX };
}
// nothing may be cut in over the cord tunnel: the clay there is only 1.65 mm thick. 1 = no cutting, 0 = free
const tunnelGuard = (y, V6) => clamp((V6.HR + 1.2 - Math.abs(y - V6.TY)) / 0.8, 0, 1);

// ---------------------------------------------------------------- brush tips. t = distance / radius (0..1) -> cover
const PROF = {
  round: t => Math.sqrt(Math.max(0, 1 - t * t)),
  flat: (t, r) => { const e = clamp(3 / Math.max(r, 1), 0.05, 0.7); return t < 1 - e ? 1 : smooth((1 - t) / e); },   // about 0.15 mm slope at the edge
  soft: t => (1 - t * t) * (1 - t * t),
  sharp: t => 1 - t,
  groove: t => { const u = Math.abs(t - 0.68) / 0.32; return u < 1 ? Math.sqrt(1 - u * u) : 0; },       // two lines side by side
};
const TIPS = [
  { id: 'round', name: 'Round', prof: 'round' }, { id: 'flat', name: 'Flat top', prof: 'flat' }, { id: 'soft', name: 'Soft', prof: 'soft' },
  { id: 'sharp', name: 'Sharp ridge', prof: 'sharp' }, { id: 'groove', name: 'Double line', prof: 'groove' },
  { id: 'chisel', name: 'Calligraphy', prof: 'flat', ratio: 0.28, angle: 45 },
];

// ---------------------------------------------------------------- textures: (x, y) in mm, g = repeat in mm -> 0..1
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const wave1 = t => 0.5 + 0.5 * Math.cos(2 * Math.PI * t), ridge = t => { const u = Math.abs(t - Math.round(t)) * 2; return u < 0.62 ? Math.sqrt(1 - (u / 0.62) ** 2) : 0; };
const PATS = {
  solid: ['Plain', () => 1],
  lines: ['Lines', (x, y, g) => ridge((x + y) / g / 1.414)],
  cross: ['Hatch', (x, y, g) => Math.max(ridge((x + y) / g / 1.414), ridge((x - y) / g / 1.414))],
  dots: ['Dots', (x, y, g) => { const j = Math.round(y / (g * 0.866)), i = Math.round(x / g - (j & 1) / 2), d = Math.hypot(x - (i + (j & 1) / 2) * g, y - j * g * 0.866) / (g * 0.42); return d < 1 ? Math.sqrt(1 - d * d) : 0; }],
  scales: ['Scales', (x, y, g) => { let v = 0; for (let j = Math.floor(y / (g / 2)) - 1; j <= Math.floor(y / (g / 2)) + 2; j++) { const o = (j & 1) / 2, i = Math.round(x / g - o), d = Math.hypot(x - (i + o) * g, y - j * g / 2) / (g * 0.56); if (d < 1 && y <= j * g / 2 + g * 0.1) { v = 0.15 + 0.85 * d; break; } } return v; }],
  waves: ['Waves', (x, y, g) => ridge((y + 0.35 * g * Math.sin(2 * Math.PI * x / g / 2.4)) / g)],
  brick: ['Bricks', (x, y, g) => { const j = Math.floor(y / g), u = x / (2 * g) + (j & 1) / 2, a = Math.abs(u - Math.round(u)) * 2 * g, b = Math.abs(y / g - Math.round(y / g)) * g; return smooth((Math.min(a, b) - 0.22) / 0.2); }],
  weave: ['Weave', (x, y, g) => { const i = Math.floor(x / g), j = Math.floor(y / g), u = x / g - i, v = y / g - j; return (i + j) & 1 ? Math.sin(Math.PI * u) * (0.55 + 0.45 * Math.sin(Math.PI * v)) : Math.sin(Math.PI * v) * (0.55 + 0.45 * Math.sin(Math.PI * u)); }],
  hammer: ['Hammered', (x, y, g) => { const i = Math.floor(x / g), j = Math.floor(y / g); let m = 9; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const d = Math.hypot((i + a + hash(i + a, j + b)) * g - x, (j + b + hash(j + b + 57, i + a)) * g - y); if (d < m) m = d; } return clamp((m / g) ** 2 * 1.5, 0, 1); }],
  bark: ['Bark', (x, y, g) => { const n = Math.sin(y / g * 1.7 + 2 * Math.sin(x / g * 0.9)) * 0.28 + Math.sin(y / g * 4.1 + x) * 0.07; return ridge(x / g + n); }],
};

// ---------------------------------------------------------------- document
let uid = 1;
class Doc {
  constructor(T, amp) {
    this.T = T; this.w = T.w; this.h = T.h; this.N = T.N; this.amp = Math.min(amp || 0.6, T.amax);
    this.layers = []; this.cur = 0; this.sel = null; this.sym = { mode: 'none', n: 6, x: null, y: null };
    this.und = []; this.red = []; this.bytes = 0; this.dirty = null; this.rev = 0;
    this.H = new Float32Array(this.N); this.add('Layer 1');
    this.addQuiet = false;
  }
  get L() { return this.layers[this.cur]; }
  blank(name) { return { id: uid++, name, p: new Float32Array(this.N), a: new Float32Array(this.N), vis: true, op: 1, mode: 'normal', lock: false }; }
  add(name) { const L = this.blank(name || 'Layer ' + (this.layers.length + 1)); this.layers.splice(this.layers.length ? this.cur + 1 : 0, 0, L); this.cur = this.layers.indexOf(L); return L; }
  touch(r) { this.rev++; r = r || [0, 0, this.w, this.h]; const d = this.dirty; this.dirty = d ? [Math.min(d[0], r[0]), Math.min(d[1], r[1]), Math.max(d[2], r[2]), Math.max(d[3], r[3])] : r.slice(); }
  clip(r) { return [clamp(Math.floor(r[0]), 0, this.w), clamp(Math.floor(r[1]), 0, this.h), clamp(Math.ceil(r[2]), 0, this.w), clamp(Math.ceil(r[3]), 0, this.h)]; }
  // --- undo: each step keeps what changed, before and after
  push(step) { this.und.push(step); this.bytes += step.bytes || 0; for (const s of this.red) this.bytes -= s.bytes || 0; this.red = [];
    while (this.und.length > 1 && (this.und.length > 80 || this.bytes > 9e7)) this.bytes -= this.und.shift().bytes || 0; }
  undo() { const s = this.und.pop(); if (!s) return null; s.undo(); this.red.push(s); this.cur = clamp(this.cur, 0, this.layers.length - 1); this.touch(); return s.name; }
  redo() { const s = this.red.pop(); if (!s) return null; s.redo(); this.und.push(s); this.cur = clamp(this.cur, 0, this.layers.length - 1); this.touch(); return s.name; }
  grab(L, r) { const [a, b, c, d] = r, W = c - a, o = { r, p: new Float32Array(W * (d - b)), a: new Float32Array(W * (d - b)) };
    for (let j = b; j < d; j++) { o.p.set(L.p.subarray(j * this.w + a, j * this.w + c), (j - b) * W); o.a.set(L.a.subarray(j * this.w + a, j * this.w + c), (j - b) * W); } return o; }
  put(L, o) { const [a, b, c, d] = o.r, W = c - a; for (let j = b; j < d; j++) { L.p.set(o.p.subarray((j - b) * W, (j - b + 1) * W), j * this.w + a); L.a.set(o.a.subarray((j - b) * W, (j - b + 1) * W), j * this.w + a); } }
  // change one layer's pixels inside r with fn, as one undo step. before: grabbed copy when the pixels were changed already
  edit(name, r, fn, before, L) {
    L = L || this.L; r = this.clip(r); if (r[2] <= r[0] || r[3] <= r[1]) return;
    const b = before || this.grab(L, r); if (fn) fn(L, r); const e = this.grab(L, r);
    this.push({ name, bytes: (b.p.length + e.p.length) * 8, undo: () => this.put(L, b), redo: () => this.put(L, e) }); this.touch(r);
  }
  // change the layer list or its settings as one step
  struct(name, fn) {
    const snap = () => ({ L: this.layers.map(l => ({ l, name: l.name, vis: l.vis, op: l.op, mode: l.mode, lock: l.lock })), cur: this.cur });
    const back = s => { this.layers = s.L.map(q => Object.assign(q.l, { name: q.name, vis: q.vis, op: q.op, mode: q.mode, lock: q.lock })); this.cur = s.cur; };
    const a = snap(); fn(); const b = snap(); this.push({ name, bytes: 0, undo: () => back(a), redo: () => back(b) }); this.touch();
  }
  // --- layers to one height field (only inside r)
  flat(r) {
    const { w, H } = this, [x0, y0, x1, y1] = r;
    for (let j = y0; j < y1; j++) H.fill(0, j * w + x0, j * w + x1);
    for (const L of this.layers) { if (!L.vis || L.op <= 0) continue; const { p, a, op, mode } = L;
      for (let j = y0; j < y1; j++) for (let k = j * w + x0, e = j * w + x1; k < e; k++) { const ak = a[k]; if (ak <= 0) continue; const c = ak * op;
        if (mode === 'normal') H[k] = p[k] * op + H[k] * (1 - c);
        else if (mode === 'add') H[k] += p[k] * op;
        else { const v = p[k] / ak; H[k] += (Math[mode === 'high' ? 'max' : 'min'](H[k], v) - H[k]) * c; } } }
    for (let j = y0; j < y1; j++) for (let k = j * w + x0, e = j * w + x1; k < e; k++) H[k] = clamp(H[k], -this.T.cut[k], 1);
    return H;
  }
  // --- symmetry: every point -> its copies ([x, y, mirrored angle sign, turn])
  copies() {
    const s = this.sym, cx = s.x == null ? this.w / 2 : s.x, cy = s.y == null ? this.h / 2 : s.y, out = [[1, 0, 0, 1, 0, 0]];
    const about = (a, b, c, d) => [a, b, c, d, cx - a * cx - b * cy, cy - c * cx - d * cy];
    if (s.mode === 'lr') out.push(about(-1, 0, 0, 1)); else if (s.mode === 'tb') out.push(about(1, 0, 0, -1));
    else if (s.mode === 'quad') out.push(about(-1, 0, 0, 1), about(1, 0, 0, -1), about(-1, 0, 0, -1));
    else if (s.mode === 'radial' || s.mode === 'mandala') { out.length = 0; for (let i = 0; i < s.n; i++) { const t = 2 * Math.PI * i / s.n, c = Math.cos(t), q = Math.sin(t); out.push(about(c, -q, q, c)); if (s.mode === 'mandala') out.push(about(-c, -q, -q, c)); } }
    return out;
  }
  // --- strokes. b: { tip, r (cells), height (-1..1), op, erase }. The whole stroke covers once, however often it crosses itself
  begin(b) {
    const L = this.L; this.st = { b, L, p0: L.p.slice(), a0: L.a.slice(), cov: new Float32Array(this.N), val: new Float32Array(this.N), r: null, cp: this.copies(), last: null, s: 0 };
  }
  to(x, y, r, v) {      // next stroke point (cells), radius (cells) and height there
    const S = this.st; if (!S) return; r = Math.max(r, 0.6); const l = S.last || [x, y, r, v]; let box = null;
    for (const m of S.cp) { const f = q => [m[0] * q[0] + m[1] * q[1] + m[4], m[2] * q[0] + m[3] * q[1] + m[5]], A = f(l), B = f([x, y]);
      const bb = this.seg(A[0], A[1], l[2], l[3], B[0], B[1], r, v); if (bb) { this.mix(bb); box = box ? [Math.min(box[0], bb[0]), Math.min(box[1], bb[1]), Math.max(box[2], bb[2]), Math.max(box[3], bb[3])] : bb; } }
    S.last = [x, y, r, v];
    if (box) { S.r = S.r ? [Math.min(S.r[0], box[0]), Math.min(S.r[1], box[1]), Math.max(S.r[2], box[2]), Math.max(S.r[3], box[3])] : box; this.touch(box); }
  }
  seg(ax, ay, ra, va, bx, by, rb, vb) {
    const S = this.st, tip = S.b.tip, prof = PROF[S.b.erase ? 'flat' : tip.prof], R = Math.max(ra, rb) + 1, { w, h } = this, { cov, val } = S;
    const bb = this.clip([Math.min(ax, bx) - R, Math.min(ay, by) - R, Math.max(ax, bx) + R + 1, Math.max(ay, by) + R + 1]); if (bb[2] <= bb[0] || bb[3] <= bb[1]) return null;
    const an = (tip.angle || 0) * Math.PI / 180, ca = Math.cos(an), sa = -Math.sin(an), ir = 1 / (tip.ratio || 1), an0 = tip.ratio ? 1 : 0;
    const tx = (x, y) => an0 ? [x * ca + y * sa, (-x * sa + y * ca) * ir] : [x, y];
    const [ex, ey] = tx(bx - ax, by - ay), ll = ex * ex + ey * ey;
    for (let j = bb[1]; j < bb[3]; j++) for (let i = bb[0]; i < bb[2]; i++) {
      let qx = i + 0.5 - ax, qy = j + 0.5 - ay; if (an0) { const a = qx * ca + qy * sa; qy = (-qx * sa + qy * ca) * ir; qx = a; }
      let t = ll > 0 ? (qx * ex + qy * ey) / ll : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = qx - t * ex, dy = qy - t * ey, r = ra + (rb - ra) * t, d = Math.sqrt(dx * dx + dy * dy) / r; if (d >= 1) continue;
      const c = prof(d, r), k = j * w + i; if (c > cov[k]) { cov[k] = c; val[k] = va + (vb - va) * t; }
    }
    return bb;
  }
  mix(bb) {
    const S = this.st, { p, a } = S.L, { p0, a0, cov, val } = S, op = S.b.op == null ? 1 : S.b.op, sel = this.sel, er = S.b.erase, w = this.w, pat = S.b.pat, T = this.T;
    for (let j = bb[1]; j < bb[3]; j++) for (let k = j * w + bb[0], e = j * w + bb[2]; k < e; k++) {
      let c = cov[k] * op; if (sel) c *= sel[k]; if (c <= 0) continue;
      if (er) { p[k] = p0[k] * (1 - c); a[k] = a0[k] * (1 - c); } else { const v = pat ? val[k] * pat(T.x0 + ((k % w) + 0.5) * PX, T.y1 - (((k / w) | 0) + 0.5) * PX) : val[k], o = p0[k];      // same way up: the higher one wins where lines meet, so joins do not pile up
        p[k] = v > 0 && o > 0 && v >= o ? Math.max(o, v * c) : v < 0 && o < 0 && v <= o ? Math.min(o, v * c) : v * c + o * (1 - c); a[k] = c + a0[k] * (1 - c); }
    }
  }
  solid(P, v) {     // fill a closed shape as part of the stroke under way
    const S = this.st; if (!S) return; for (const m of S.cp) { const Q = P.map(q => [m[0] * q[0] + m[1] * q[1] + m[4], m[2] * q[0] + m[3] * q[1] + m[5]]), bb = this.maskPoly(Q, (k) => { if (S.cov[k] < 1) { S.cov[k] = 1; S.val[k] = v; } }); if (!bb) continue; this.mix(bb);
      S.r = S.r ? [Math.min(S.r[0], bb[0]), Math.min(S.r[1], bb[1]), Math.max(S.r[2], bb[2]), Math.max(S.r[3], bb[3])] : bb; this.touch(bb); }
  }
  maskPoly(Q, fn) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of Q) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } const bb = this.clip([a, b, c + 1, d + 1]); if (bb[2] <= bb[0] || bb[3] <= bb[1]) return null;
    for (let j = bb[1]; j < bb[3]; j++) { const y = j + 0.5, xs = []; for (let i = 0, n = Q.length; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n]; if ((p[1] > y) !== (q[1] > y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); } xs.sort((x, z) => x - z);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(bb[0], Math.ceil(xs[i] - 0.5)); x < bb[2] && x + 0.5 <= xs[i + 1]; x++) fn(j * this.w + x); } return bb; }
  // --- sculpting on this layer: smooth, push (smear along the stroke), grow (build up or sink a little each pass)
  sculpt(kind, x, y, r, f, side) {
    const S = this.st; if (!S) return; const l = S.last; S.last = [x, y, r, f]; const steps = l ? Math.max(1, Math.ceil(Math.hypot(x - l[0], y - l[1]) / Math.max(1.5, r / 4))) : kind === 'push' ? 0 : 1;
    for (let s = 1; s <= steps; s++) { const t = s / steps, ax = l ? l[0] + (x - l[0]) * t : x, ay = l ? l[1] + (y - l[1]) * t : y, dx = l ? (x - l[0]) / steps : 0, dy = l ? (y - l[1]) / steps : 0;
      for (const m of S.cp) { const bb = this.clip([m[0] * ax + m[1] * ay + m[4] - r - 1, m[2] * ax + m[3] * ay + m[5] - r - 1, m[0] * ax + m[1] * ay + m[4] + r + 2, m[2] * ax + m[3] * ay + m[5] + r + 2]); if (bb[2] <= bb[0] || bb[3] <= bb[1]) continue;
        this.dab(kind, S.L, m[0] * ax + m[1] * ay + m[4], m[2] * ax + m[3] * ay + m[5], r, f, side, m[0] * dx + m[1] * dy, m[2] * dx + m[3] * dy, bb); S.r = S.r ? [Math.min(S.r[0], bb[0]), Math.min(S.r[1], bb[1]), Math.max(S.r[2], bb[2]), Math.max(S.r[3], bb[3])] : bb; this.touch(bb); } }
  }
  dab(kind, L, cx, cy, r, f, side, dx, dy, bb) {
    const { w, h, sel } = this, W = bb[2] - bb[0], g = this.grab(L, bb), { p, a } = L, rr = 1 / (r * r), Q = Math.max(1, Math.round(r / 5)), q = [Q, Math.max(1, Q >> 1), 1][this.st.n = ((this.st.n || 0) + 1) % 3];   // mixed steps, so smoothing leaves no weave pattern
   
    for (let j = bb[1]; j < bb[3]; j++) for (let i = bb[0]; i < bb[2]; i++) { const ex = i + 0.5 - cx, ey = j + 0.5 - cy, d2 = (ex * ex + ey * ey) * rr; if (d2 >= 1) continue; const k = j * w + i; let c = (1 - d2) * (1 - d2) * f; if (sel) c *= sel[k]; if (c <= 0) continue;
      const u = i - bb[0], v = j - bb[1], H1 = bb[3] - bb[1], at = (A, x, y) => A[clamp(y, 0, H1 - 1) * W + clamp(x, 0, W - 1)];
      if (kind === 'grow') { const s = 0.09 * c; p[k] = clamp(p[k] + side * s, -1, 1); a[k] = Math.min(1, Math.max(a[k] + s * (1 - a[k]) * 3, Math.abs(p[k]))); }
      else if (kind === 'smooth') { let sp = 0, sa = 0; for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { sp += at(g.p, u + e * q, v + b * q); sa += at(g.a, u + e * q, v + b * q); } const m = Math.min(1, c * 0.8); p[k] += (sp / 9 - p[k]) * m; a[k] += (sa / 9 - a[k]) * m; }
      else { const x = u - dx * c, y = v - dy * c, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, bl = A => (at(A, x0, y0) * (1 - fx) + at(A, x0 + 1, y0) * fx) * (1 - fy) + (at(A, x0, y0 + 1) * (1 - fx) + at(A, x0 + 1, y0 + 1) * fx) * fy; p[k] = bl(g.p); a[k] = bl(g.a); } }
  }
  // --- selection: which cells tools may change. how: set, add, sub
  select(Q, how) { const o = this.sel, n = how === 'set' || !o ? new Float32Array(this.N) : new Float32Array(o); if (how === 'sub' && !o) n.fill(1); if (Q instanceof Uint8Array) for (let k = 0; k < this.N; k++) { if (Q[k]) n[k] = how === 'sub' ? 0 : 1; } else this.maskPoly(Q, k => { n[k] = how === 'sub' ? 0 : 1; }); this.setSel(n.some(v => v > 0) ? n : null); }
  setSel(n) { const o = this.sel; this.sel = n; this.push({ name: n ? 'Selection' : 'Deselect', bytes: n ? this.N * 4 : 0, undo: () => { this.sel = o; }, redo: () => { this.sel = n; } }); this.rev++; }
  invert() { const n = new Float32Array(this.N); for (let k = 0; k < this.N; k++) n[k] = this.T.live[k] > 0 ? 1 - (this.sel ? this.sel[k] : 0) : 0; this.setSel(n); }
  // --- a loose piece (moved selection, stamp, words) that can be dragged, turned and sized before it is set down
  lift(src, o) { const L = this.L; this.fl = Object.assign({ L, src, b0: { p: L.p.slice(), a: L.a.slice() }, x: this.w / 2, y: this.h / 2, s: 1, r: 0, flip: 1, k: 1, box: null, all: null, sym: false, name: 'Move' }, o); const F = this.fl;
    if (o.cut) { for (let k = 0; k < this.N; k++) { const c = 1 - (this.sel ? this.sel[k] : 1); L.p[k] *= c; L.a[k] *= c; } F.all = [0, 0, this.w, this.h]; this.touch(); } F.base = { p: L.p.slice(), a: L.a.slice() }; this.place(); }
  liftSel(copy) { const { sel, w, L } = this; let a = Infinity, b = Infinity, c = -1, d = -1; for (let k = 0; k < this.N; k++) if (L.a[k] > 0.01 && (!sel || sel[k] > 0)) { const i = k % w, j = (k / w) | 0; a = Math.min(a, i); c = Math.max(c, i); b = Math.min(b, j); d = Math.max(d, j); } if (c < 0) return false; a--; b--; c += 2; d += 2;
    const W = c - a, H = d - b, p = new Float32Array(W * H), q = new Float32Array(W * H); for (let j = Math.max(b, 0); j < Math.min(d, this.h); j++) for (let i = Math.max(a, 0); i < Math.min(c, w); i++) { const k = j * w + i, m = sel ? sel[k] : 1, o = (j - b) * W + i - a; p[o] = L.p[k] * m; q[o] = L.a[k] * m; }
    this.lift({ w: W, h: H, p, a: q }, { x: (a + c) / 2, y: (b + d) / 2, cut: !copy, name: copy ? 'Copy' : 'Move' }); return true; }
  place() {
    const F = this.fl; if (!F) return; const { w } = this, { L, base, src } = F; if (F.box) { const r = F.box; for (let j = r[1]; j < r[3]; j++) { const a = j * w + r[0], b = j * w + r[2]; L.p.set(base.p.subarray(a, b), a); L.a.set(base.a.subarray(a, b), a); } this.touch(r); }
    let U = null; const ca = Math.cos(F.r) * F.s, sa = Math.sin(F.r) * F.s; for (const m of F.sym ? this.copies() : [[1, 0, 0, 1, 0, 0]]) {
      // source -> doc: flip, scale, turn, move, then the symmetry copy
      const A = [m[0] * ca * F.flip + m[1] * sa * F.flip, -m[0] * sa + m[1] * ca, m[2] * ca * F.flip + m[3] * sa * F.flip, -m[2] * sa + m[3] * ca, m[0] * F.x + m[1] * F.y + m[4], m[2] * F.x + m[3] * F.y + m[5]], D = A[0] * A[3] - A[1] * A[2], hw = src.w / 2, hh = src.h / 2;
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) { const X = A[0] * x + A[1] * y + A[4], Y = A[2] * x + A[3] * y + A[5]; a = Math.min(a, X); c = Math.max(c, X); b = Math.min(b, Y); d = Math.max(d, Y); } const bb = this.clip([a - 1, b - 1, c + 2, d + 2]); if (bb[2] <= bb[0] || bb[3] <= bb[1]) continue;
      for (let j = bb[1]; j < bb[3]; j++) for (let i = bb[0]; i < bb[2]; i++) { const X = i + 0.5 - A[4], Y = j + 0.5 - A[5], u = (A[3] * X - A[1] * Y) / D + hw - 0.5, v = (-A[2] * X + A[0] * Y) / D + hh - 0.5, x = Math.floor(u), y = Math.floor(v); if (x < 0 || y < 0 || x >= src.w - 1 || y >= src.h - 1) continue; const fx = u - x, fy = v - y, o = y * src.w + x, q = (1 - fx) * (1 - fy), e = fx * (1 - fy), f = (1 - fx) * fy, g = fx * fy;
        const al = src.a[o] * q + src.a[o + 1] * e + src.a[o + src.w] * f + src.a[o + src.w + 1] * g; if (al <= 0.002) continue; const k = j * w + i; L.p[k] = F.k * (src.p[o] * q + src.p[o + 1] * e + src.p[o + src.w] * f + src.p[o + src.w + 1] * g) + L.p[k] * (1 - al); L.a[k] = al + L.a[k] * (1 - al); }
      this.touch(bb); U = U ? [Math.min(U[0], bb[0]), Math.min(U[1], bb[1]), Math.max(U[2], bb[2]), Math.max(U[3], bb[3])] : bb; }
    F.box = U;
  }
  land(ok) { const F = this.fl; if (!F) return; this.fl = null; const { L } = F, r = [0, 0, this.w, this.h]; if (!ok) { L.p.set(F.b0.p); L.a.set(F.b0.a); this.touch(); return; }
    const u = F.all || F.box; if (u) this.edit(F.name, F.all ? r : u, null, this.grab(F.b0, F.all ? r : u), L); if (F.name === 'Move' && this.sel) this.setSel(null); }
  again() { const S = this.st; if (!S) return; if (S.r) { const w = this.w; for (let j = S.r[1]; j < S.r[3]; j++) { const a = j * w + S.r[0], b = j * w + S.r[2]; S.L.p.set(S.p0.subarray(a, b), a); S.L.a.set(S.a0.subarray(a, b), a); S.cov.fill(0, a, b); } this.touch(S.r); } S.r = null; S.last = null; }
  // cells joined to (x, y) with about the same height, on the part that can be drawn on
  region(x, y, tol) {
    const { w, h, N, H, T } = this; if (x < 0 || y < 0 || x >= w || y >= h || T.live[y * w + x] < 0.5) return null;
    this.flat([0, 0, w, h]); const m = new Uint8Array(N), q = new Int32Array(N), h0 = H[y * w + x]; let a = 0, b = 0; q[b++] = y * w + x; m[q[0]] = 1;
    const ok = k => !m[k] && T.live[k] > 0 && Math.abs(H[k] - h0) <= tol;
    while (a < b) { const k = q[a++], i = k % w; if (i > 0 && ok(k - 1)) { m[k - 1] = 1; q[b++] = k - 1; } if (i < w - 1 && ok(k + 1)) { m[k + 1] = 1; q[b++] = k + 1; } if (k >= w && ok(k - w)) { m[k - w] = 1; q[b++] = k - w; } if (k < N - w && ok(k + w)) { m[k + w] = 1; q[b++] = k + w; } }
    return m;
  }
  fill(x, y, v, pat) {
    const m = this.region(x, y, 0.12); if (!m) return false; for (const c of this.copies()) { const X = Math.floor(c[0] * (x + 0.5) + c[1] * (y + 0.5) + c[4]), Y = Math.floor(c[2] * (x + 0.5) + c[3] * (y + 0.5) + c[5]); if (X < 0 || Y < 0 || X >= this.w || Y >= this.h || m[Y * this.w + X]) continue; const o = this.region(X, Y, 0.12); if (o) for (let k = 0; k < this.N; k++) if (o[k]) m[k] = 1; }
    const { w, h, N, H, T } = this, near = new Uint8Array(m), R = 8, h0 = H[y * w + x];   // run up under the soft edge of the lines round it
    let src = m; for (let s = 0; s < R; s++) { const o = new Uint8Array(src); for (let j = 1; j < h - 1; j++) for (let k = j * w + 1, e = k + w - 2; k < e; k++) if (!src[k] && (src[k - 1] || src[k + 1] || src[k - w] || src[k + w])) { o[k] = 1; near[k] = 1; } src = o; }
    const sel = this.sel; this.edit('Fill', [0, 0, w, h], L => { for (let k = 0; k < N; k++) { if (!near[k]) continue; const c = sel ? sel[k] : 1, u = pat ? v * pat(T.x0 + ((k % w) + 0.5) * PX, T.y1 - (((k / w) | 0) + 0.5) * PX) : v; if (!m[k] && ((v > 0 ? H[k] >= u : H[k] <= u) || Math.abs(H[k] - h0) > 0.5)) continue; L.p[k] = u * c + L.p[k] * (1 - c); L.a[k] = c + L.a[k] * (1 - c); } }); return true;
  }
  // height ramp: full height where the drag starts, down to nothing where it ends. In the selection, or the closed area under the start
  ramp(x0, y0, x1, y1, v) {
    const { T, w, h } = this, E = this.copies().map(c => [c[0] * x0 + c[1] * y0 + c[4], c[2] * x0 + c[3] * y0 + c[5], c[0] * x1 + c[1] * y1 + c[4], c[2] * x1 + c[3] * y1 + c[5]]), L2 = (x1 - x0) ** 2 + (y1 - y0) ** 2; if (L2 < 100) return false;
    const far = i => E.reduce((m, e) => Math.max(m, (e[i] - E[0][i]) ** 2 + (e[i + 1] - E[0][i + 1]) ** 2), 0), q0 = far(0) >= far(2) * 0.25 ? 0 : 2;     // each spot follows the copy whose start is nearest (its end, when the starts sit close together)
    const at = (X, Y) => { let b = E[0], d = Infinity; if (E.length > 1) for (const e of E) { const q = (X - e[q0]) ** 2 + (Y - e[q0 + 1]) ** 2; if (q < d) { d = q; b = e; } } return 1 - clamp(((X - b[0]) * (b[2] - b[0]) + (Y - b[1]) * (b[3] - b[1])) / L2, 0, 1); };
    const S = this.sel; if (S) { this.edit('Ramp', [0, 0, w, h], L => { for (let k = 0; k < this.N; k++) { const c = S[k]; if (c > 0) { L.p[k] = v * at(k % w, (k / w) | 0) * c + L.p[k] * (1 - c); L.a[k] = c + L.a[k] * (1 - c); } } }); return true; }
    return this.fill(Math.floor(x0), Math.floor(y0), v, (x, y) => at((x - T.x0) / PX, (T.y1 - y) / PX)) && (this.und[this.und.length - 1].name = 'Ramp');
  }
  // whole layer (or the selection in it): flip raised and lowered, thicker, thinner, softer
  filter(kind) {
    const { w, h, N, sel } = this, S = this.L, P = S.p, A = S.a; let p = new Float32Array(N), a = new Float32Array(N); if (!A.some((v, k) => v > 0.01 && (!sel || sel[k] > 0))) return false;
    if (kind === 'flip') for (let k = 0; k < N; k++) { p[k] = -P[k]; a[k] = A[k]; }
    else if (kind === 'soft') { p.set(P); a.set(A); for (let n = 0; n < 3; n++) for (const [st, len, cnt, nx] of [[1, w, h, w], [w, h, w, 1]]) for (const F of [p, a]) { const o = new Float32Array(len); for (let c = 0; c < cnt; c++) { const b = c * nx; let s = 0; const g = i => F[b + clamp(i, 0, len - 1) * st]; for (let i = -2; i <= 2; i++) s += g(i); for (let i = 0; i < len; i++) { o[i] = s / 5; s += g(i + 3) - g(i - 2); } for (let i = 0; i < len; i++) F[b + i * st] = o[i]; } } }
    else { const D = [], R = 2; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R + 0.5) D.push([i, j]); const up = kind === 'thick';     // 0.1 mm each side
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; let bp = P[k], ba = A[k]; for (const [i, j] of D) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (up ? Math.abs(P[q]) > Math.abs(bp) : Math.abs(P[q]) < Math.abs(bp)) bp = P[q]; if (up ? A[q] > ba : A[q] < ba) ba = A[q]; } p[k] = bp; a[k] = ba; } }
    if (sel) for (let k = 0; k < N; k++) { const c = sel[k]; p[k] = P[k] + (p[k] - P[k]) * c; a[k] = A[k] + (a[k] - A[k]) * c; }
    this.edit({ flip: 'Swap raised and lowered', soft: 'Softer', thick: 'Thicker', thin: 'Thinner' }[kind], [0, 0, w, h], L => { L.p.set(p); L.a.set(a); }); return true;
  }
  end(name) { const S = this.st; this.st = null; if (!S || !S.r) return false; const r = S.r, b = this.grab({ p: S.p0, a: S.a0 }, r); this.edit(name || (S.b.erase ? 'Eraser' : 'Brush'), r, null, b, S.L); return true; }
  cancel() { const S = this.st; this.st = null; if (S && S.r) { S.L.p.set(S.p0); S.L.a.set(S.a0); this.touch(S.r); } }
  dup() { this.struct('Copy layer', () => { const o = this.L, L = this.add(o.name + ' copy'); L.p.set(o.p); L.a.set(o.a); L.op = o.op; L.mode = o.mode; }); }
  drop() { if (this.layers.length < 2) return false; this.struct('Delete layer', () => { this.layers.splice(this.cur, 1); this.cur = Math.max(0, this.cur - 1); }); return true; }
  shift(d) { const i = this.cur, j = i + d; if (j < 0 || j >= this.layers.length) return; this.struct('Move layer', () => { const L = this.layers.splice(i, 1)[0]; this.layers.splice(j, 0, L); this.cur = j; }); }
  join(all) {       // this layer onto the one below, or everything visible into one. The clay looks the same after
    const lo = all ? 0 : this.cur - 1, hi = all ? this.layers.length : this.cur + 1; if (lo < 0 || hi - lo < 2) return false;
    this.struct(all ? 'Flatten' : 'Merge down', () => {
      const part = this.layers.slice(lo, hi).filter(l => l.vis), M = this.blank(this.layers[lo].name), keep = this.layers; if (all) M.name = 'Drawing'; else if (!part.length) return;
      this.layers = part; const cut = this.T.cut; this.T.cut = this.ones || (this.ones = new Float32Array(this.N).fill(1)); this.flat([0, 0, this.w, this.h]); this.T.cut = cut;
      for (let k = 0; k < this.N; k++) { let a = 0; for (const l of part) a = l.a[k] * l.op + a * (1 - l.a[k] * l.op); M.p[k] = this.H[k]; M.a[k] = a; }
      this.layers = keep.slice(0, lo).concat([M], all ? [] : keep.slice(hi)); this.cur = lo; });
    return true;
  }
  clear() { this.edit('Clear', [0, 0, this.w, this.h], L => { if (!this.sel) { L.p.fill(0); L.a.fill(0); } else for (let k = 0; k < this.N; k++) { L.p[k] *= 1 - this.sel[k]; L.a[k] *= 1 - this.sel[k]; } }); }
  empty() { return !this.layers.some(L => L.a.some(v => v > 0.01)); }
}

// ---------------------------------------------------------------- will it print and press? Same rule as the app's own release check: a ridge thinner than
// the disc, or a groove narrower than it, and deeper than tol. Done on 0.1 mm cells. kind: 1 thin ridge, 2 narrow groove
function rankf(Z, w, h, D, max) { const o = new Float32Array(Z.length); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let v = max ? -Infinity : Infinity;
  for (const [a, b] of D) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= w || y >= h) continue; const q = Z[y * w + x]; if (max ? q > v : q < v) v = q; } o[j * w + i] = v; } return o; }
const discOf = r => { const D = [], n = Math.floor(r); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= r * r + 0.01) D.push([i, j]); return D; };
function check(doc, dia, tol) {
  const { T, amp } = doc, w = doc.w >> 1, h = doc.h >> 1, N = w * h, Z = new Float32Array(N), L = new Float32Array(N); doc.flat([0, 0, doc.w, doc.h]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, l = 0; for (const k of [0, 1, doc.w, doc.w + 1]) { const q = 2 * j * doc.w + 2 * i + k; s += doc.H[q] * T.live[q]; l += T.live[q]; } Z[j * w + i] = amp * s / 4; L[j * w + i] = l / 4; }
  const D = discOf(dia / 2 / 0.1), op = rankf(rankf(Z, w, h, D, false), w, h, D, true), cl = rankf(rankf(Z, w, h, D, true), w, h, D, false), kind = new Uint8Array(N), out = { w, h, Z, op, cl, kind, spots: [], thin: 0, narrow: 0 };
  for (let k = 0; k < N; k++) if (L[k] > 0.9) kind[k] = Z[k] - op[k] > tol ? 1 : cl[k] - Z[k] > tol ? 2 : 0;
  const seen = new Uint8Array(N); for (let k0 = 0; k0 < N; k0++) { if (!kind[k0] || seen[k0]) continue; const st = [k0], all = [k0], kd = kind[k0]; seen[k0] = 1; let sx = 0, sy = 0;
    while (st.length) { const k = st.pop(); sx += k % w; sy += (k / w) | 0; for (const q of [k - 1, k + 1, k - w, k + w]) if (q >= 0 && q < N && kind[q] === kd && !seen[q]) { seen[q] = 1; st.push(q); all.push(q); } }
    if (all.length < 9) { for (const k of all) kind[k] = 0; continue; } out.spots.push({ kind: kd, x: 2 * sx / all.length, y: 2 * sy / all.length, n: all.length }); if (kd === 1) out.thin++; else out.narrow++; }
  return out;
}
// lower thin lines and make narrow gaps shallower until the rule is met, on a layer of its own (so it can be switched off or undone)
function mend(doc, dia, tol) {
  const { w, h, N, T, amp } = doc, A = new Float32Array(N); doc.flat([0, 0, w, h]); A.set(doc.H); const H0 = new Float32Array(A); let last = null;
  for (let pass = 0; pass < 3; pass++) {
    const c = check({ T, amp, w, h, H: A, flat() {} }, dia, tol); if (!c.spots.length) break; const t = tol * 0.88, cw = c.w, ch = c.h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (T.live[k] <= 0) continue; const fx = clamp(x / 2 - 0.25, 0, cw - 1.001), fy = clamp(y / 2 - 0.25, 0, ch - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, o = j * cw + i;
      const at = G_ => (G_[o] * (1 - u) + G_[o + 1] * u) * (1 - v) + (G_[o + cw] * (1 - u) + G_[o + cw + 1] * u) * v; A[k] = clamp(A[k], (at(c.cl) - t) / amp, (at(c.op) + t) / amp); }
  }
  let any = 0; for (let k = 0; k < N; k++) if (Math.abs(A[k] - H0[k]) > 0.01) any++;
  if (!any) return 0;
  const top = doc.cur; doc.struct('Fix thin spots', () => { doc.cur = doc.layers.length - 1; const L = doc.add('Thin spots fixed'); for (let k = 0; k < N; k++) if (Math.abs(A[k] - H0[k]) > 0.01) { L.p[k] = A[k]; L.a[k] = 1; } doc.cur = top; });
  return any;
}

// ---------------------------------------------------------------- picture of the clay: shaded like the real piece, r = rectangle to redraw
function shade(doc, img, r, o) {
  const { T, H, w, h, amp } = doc, [x0, y0, x1, y1] = r, D = img.data, k2 = 1 / (2 * PX), tint = o && o.tint, W = x1 - x0;
  const gnd = T.ear ? -amp : 0;                              // earring: the plain face sits one relief below its edge
  const Z = k => T.base[k] + T.live[k] * (gnd + amp * H[k]);
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const k = j * w + i, q = ((j - y0) * W + (i - x0)) * 4;
    if (T.dr[k] <= 0 || T.base[k] <= 0) { D[q + 3] = 0; continue; }
    const l = i > 0 && T.base[k - 1] > 0 ? k - 1 : k, rr = i < w - 1 && T.base[k + 1] > 0 ? k + 1 : k, u = j > 0 && T.base[k - w] > 0 ? k - w : k, d = j < h - 1 && T.base[k + w] > 0 ? k + w : k;
    const gx = (Z(rr) - Z(l)) * k2, gy = (Z(d) - Z(u)) * k2, n = 1 / Math.sqrt(1 + gx * gx + gy * gy);
    const lit = Math.max(0, (gx * 0.5 + gy * 0.6 + 0.75) * n) / 0.75, sp = Math.pow(Math.max(0, (gx * 0.3 + gy * 0.36 + 1) * n / 1.1), 24) * 14;
    const v = H[k] * T.live[k], s = 0.3 + 0.7 * lit; let R = 206, g = 160, b = 122;
    if (tint) { if (v > 0) { R += 40 * v; g += 26 * v; b -= 30 * v; } else { R += 88 * v; g += 62 * v; b += 26 * v; } }
    else { const m = 1 + 0.1 * v; R *= m; g *= m; b *= m; }
    const f = T.live[k] < 0.5 ? 0.86 : 1;
    D[q] = (R * s + sp) * f; D[q + 1] = (g * s + sp) * f; D[q + 2] = (b * s + sp) * f; D[q + 3] = 255 * clamp(T.dr[k] / PX, 0, 1);
  }
}

// small picture of a saved drawing (size x size RGBA), for library tiles
function thumb(art, size, P5) {
  const T0 = art.on || {}, ear = T0.ptype === 'ear6', e = ear ? P5.earShapes().find(x => x.name === T0.ear) : null, P = e ? e.pts : v6Pts(), f = sampler(art), D = new Uint8ClampedArray(size * size * 4);
  const Wm = art.w * art.px, Hm = art.h * art.px, k = Math.max(Wm, Hm) / size, ox = art.x0 - (size * k - Wm) / 2, oy = art.y1 + (size * k - Hm) / 2;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const x = ox + (i + 0.5) * k, y = oy - (j + 0.5) * k, q = (j * size + i) * 4; if (!inPoly(P, x, y)) continue; if (e && Math.hypot(x - e.hole[0], y - e.hole[1]) < 0.8) continue;
    const v = f(x, y), gx = (f(x + k / 2, y) - f(x - k / 2, y)) / k * 0.5, gy = (f(x, y + k / 2) - f(x, y - k / 2)) / k * 0.5, n = 1 / Math.sqrt(1 + gx * gx + gy * gy), l = 0.35 + 0.65 * Math.max(0, (gx * 0.5 - gy * 0.6 + 0.75) * n) / 0.75;
    D[q] = (206 + 45 * v) * l; D[q + 1] = (160 + 30 * v) * l; D[q + 2] = (122 - 20 * v) * l; D[q + 3] = 255; }
  return D;
}

// ---------------------------------------------------------------- small coder for saved art (adaptive binary range coder), so a drawing fits in the phone's storage
// a flat shape (alpha 0..255) -> height source. edge: dome, flat, line (only a band along the edge, bw cells wide)
function shapeSrc(alpha, w, h, edge, bw, edt) {
  const out = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) out[k] = alpha[k] < 128 ? 1 : 0; const D = edt(out, w, h).D, p = new Float32Array(w * h), a = new Float32Array(w * h); let mx = 0; for (const d of D) if (d > mx) mx = d; const R = Math.max(3, edge === 'dome' ? mx * 0.75 : 3);
  for (let k = 0; k < w * h; k++) { const d = D[k]; if (d <= 0) continue; if (edge === 'line') { const t = Math.abs(d - bw / 2) / (bw / 2); if (t >= 1) continue; p[k] = a[k] = Math.sqrt(1 - t * t); } else { const t = Math.min(1, d / R); a[k] = Math.min(1, d / 2.5); p[k] = edge === 'dome' ? Math.sqrt(1 - (1 - t) * (1 - t)) : a[k]; } }
  if (edge === 'dome') for (let n = 0; n < 4; n++) for (const st of [1, w]) { const q = p.slice(); for (let k = st * 2; k < w * h - st * 2; k++) if (a[k] >= 1) p[k] = (q[k - 2 * st] + q[k - st] + q[k] + q[k + st] + q[k + 2 * st]) / 5; }      // round off the creases
  return { w, h, p, a };
}
const TOP = 0x1000000, NC = 9;
const bucket = v => { v = Math.abs(v); return v === 0 ? 0 : v < 2 ? 1 : v < 6 ? 2 : v < 16 ? 3 : 4; };
function models() { return { z: new Uint16Array(256).fill(1024), t: new Uint16Array(NC * 256).fill(1024) }; }
function ctxOf(V, w, i, j) { const k = j * w + i, L = i ? V[k - 1] : 0, U_ = j ? V[k - w] : 0, C = i && j ? V[k - w - 1] : 0, R = j && i < w - 1 ? V[k - w + 1] : 0;
  const mx = Math.max(L, U_), mn = Math.min(L, U_), pr = C >= mx ? mn : C <= mn ? mx : L + U_ - C, act = Math.abs(L - C) + Math.abs(U_ - C) + Math.abs(U_ - R);
  return [pr, act === 0 ? (pr === 0 ? 0 : pr >= 60 || pr <= -60 ? 1 : 2) : 2 + bucket(act)]; }
function encode(V, w, h) {      // V: Int8Array of -60..60
  const out = [], M = models().t; let low = 0, range = 0xFFFFFFFF, cache = 0, cs = 1;
  const shift = () => { if (low < 0xFF000000 || low > 0xFFFFFFFF) { const c = low > 0xFFFFFFFF ? 1 : 0; let t = cache; do { out.push((t + c) & 255); t = 255; } while (--cs); cache = Math.floor(low / TOP) & 255; } cs++; low = (low % TOP) * 256; };
  const bit = (m, b) => { const p = M[m], bd = (range >>> 11) * p; if (!b) { range = bd; M[m] = p + ((2048 - p) >> 4); } else { low += bd; range -= bd; M[m] = p - (p >> 4); } while (range < TOP) { range = (range * 256) >>> 0; shift(); } };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [pr, c] = ctxOf(V, w, i, j); let d = V[j * w + i] - pr; const s = (d < 0 ? -2 * d - 1 : 2 * d) & 255;
    let n = 1; for (let q = 7; q >= 0; q--) { const b = (s >> q) & 1; bit(c * 256 + n, b); n = n * 2 + b; } }
  for (let i = 0; i < 5; i++) shift();
  let s = ''; for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode.apply(null, out.slice(i, i + 8192)); return btoa(s);
}
function decode(txt, w, h) {
  const B = atob(txt), V = new Int8Array(w * h), M = models().t; let pos = 1, code = 0, range = 0xFFFFFFFF;
  const nx = () => pos < B.length ? B.charCodeAt(pos++) : 0; for (let i = 0; i < 4; i++) code = (code * 256 + nx()) >>> 0;
  const bit = m => { const p = M[m], bd = (range >>> 11) * p; let b; if (code < bd) { range = bd; M[m] = p + ((2048 - p) >> 4); b = 0; } else { code = (code - bd) >>> 0; range -= bd; M[m] = p - (p >> 4); b = 1; } while (range < TOP) { range = (range * 256) >>> 0; code = (code * 256 + nx()) >>> 0; } return b; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [pr, c] = ctxOf(V, w, i, j); let n = 1; for (let q = 0; q < 8; q++) n = n * 2 + bit(c * 256 + n); n &= 255; V[j * w + i] = pr + (n & 1 ? -((n + 1) >> 1) : n >> 1); }
  return V;
}
// drawing -> the small record kept in a saved mould, and back
function toArt(doc, id) {
  doc.flat([0, 0, doc.w, doc.h]);
  const { T, H } = doc, w = Math.ceil(doc.w * PX / APX), h = Math.ceil(doc.h * PX / APX), V = new Int8Array(w * h), f = APX / PX;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, n = 0; const a = Math.floor(i * f), b = Math.max(a + 1, Math.ceil((i + 1) * f)), c = Math.floor(j * f), d = Math.max(c + 1, Math.ceil((j + 1) * f));
    for (let y = c; y < d && y < doc.h; y++) for (let x = a; x < b && x < doc.w; x++) { const k = y * doc.w + x, wt = (Math.min(x + 1, (i + 1) * f) - Math.max(x, i * f)) * (Math.min(y + 1, (j + 1) * f) - Math.max(y, j * f)); s += (T.live[k] > 0 ? H[k] : 0) * wt; n += wt; }
    V[j * w + i] = n ? Math.round(60 * clamp(s / n, -1, 1)) : 0; }
  return { v: 1, id: id || Date.now().toString(36), w, h, px: APX, x0: T.x0, y1: T.y1, on: T.st, ...(doc.map ? { map: doc.map } : {}), data: encode(V, w, h) };
}
// the whole drawing with its layers, for the phone's own store
const pack = d => ({ v: 1, st: d.T.st, amp: d.amp, cur: d.cur, sym: Object.assign({}, d.sym), w: d.w, h: d.h, ...(d.map ? { map: d.map } : {}), layers: d.layers.map(l => { const p = new Int8Array(d.N), a = new Uint8Array(d.N); for (let k = 0; k < d.N; k++) { p[k] = Math.round(127 * clamp(l.p[k], -1, 1)); a[k] = Math.round(255 * l.a[k]); } return { name: l.name, vis: l.vis, op: l.op, mode: l.mode, lock: l.lock, p, a }; }) });
function unpack(o, P5) { const T0 = template(o.st, P5), d = new Doc(T0, +o.amp > 0 ? Math.min(+o.amp, T0.amax || 1) : 0.6); if (d.w !== o.w || d.h !== o.h) throw new Error('drawn on another blank'); d.layers = o.layers.map(l => { const n = d.blank(String(l.name || 'Layer').slice(0, 40)); n.vis = l.vis !== false; n.lock = l.lock === true; n.op = Number.isFinite(l.op) ? clamp(l.op, 0, 1) : 1; n.mode = ['normal', 'add', 'high', 'low'].includes(l.mode) ? l.mode : 'normal'; for (let k = 0; k < d.N; k++) { n.p[k] = l.p[k] / 127; n.a[k] = l.a[k] / 255; } return n; }); d.cur = clamp(o.cur | 0, 0, d.layers.length - 1); const y = o.sym || {}, num = v => Number.isFinite(v) ? v : null; if (['none', 'lr', 'tb', 'quad', 'radial', 'mandala'].includes(y.mode)) d.sym.mode = y.mode; d.sym.n = clamp(Math.round(+y.n) || 6, 2, 16); d.sym.x = num(y.x); d.sym.y = num(y.y); if (o.map && typeof o.map === 'object') d.map = o.map; d.touch(); return d; }
// packed small for the phone's store and the backup file: each layer's two planes, squeezed, as text
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }, un64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const pipe = async (u, z) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(z)).arrayBuffer());
async function squeeze(o) { const can = typeof CompressionStream === 'function'; return Object.assign({}, o, { layers: await Promise.all(o.layers.map(async l => { const u = new Uint8Array(l.p.length * 2); u.set(new Uint8Array(l.p.buffer, l.p.byteOffset, l.p.length)); u.set(l.a, l.p.length); const r = { name: l.name, vis: l.vis, op: l.op, mode: l.mode, lock: l.lock }; r[can ? 'z' : 'raw'] = b64(can ? await pipe(u, new CompressionStream('deflate-raw')) : u); return r; })) }); }
async function swell(o) { const N = o.w * o.h; if (!(N > 0 && N < 4e6) || !Array.isArray(o.layers) || !o.layers.length || o.layers.length > 8) throw new Error('not a drawing'); return Object.assign({}, o, { layers: await Promise.all(o.layers.map(async l => { const u = l.z ? await pipe(un64(l.z), new DecompressionStream('deflate-raw')) : un64(l.raw); if (u.length !== 2 * N) throw new Error('damaged drawing'); return Object.assign({}, l, { p: new Int8Array(u.buffer, 0, N), a: u.subarray(N) }); })) }); }
const dec = new Map();
function cells(art) { const k = art.id + '|' + art.data.length + '|' + art.data.slice(-24); let V = dec.get(k); if (!V) { V = decode(art.data, art.w, art.h); if (dec.size > 12) dec.delete(dec.keys().next().value); dec.set(k, V); } return V; }
function sampler(art) {        // (x, y) in mm -> height -1..1
  const V = cells(art), { w, h, px, x0, y1 } = art;
  return (x, y) => { const fx = (x - x0) / px - 0.5, fy = (y1 - y) / px - 0.5, i = Math.floor(fx), j = Math.floor(fy); if (i < -1 || j < -1 || i >= w || j >= h) return 0; const u = fx - i, v = fy - j;
    const g = (a, b) => a < 0 || b < 0 || a >= w || b >= h ? 0 : V[b * w + a]; return ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v) / 60; };
}
const has = st => !!(st && st.art && st.art.data);
const sample = art => ({ kind: 'drawing', lines: [], closed: [], surf: null, art, heightAt: sampler(art), warnings: [] });
function fromArt(art, T, amp) {    // a saved drawing back on a template, as one layer (when its layers are not on this phone)
  const d = new Doc(T, amp), L = d.L, s = sampler(art); for (let j = 0; j < T.h; j++) for (let i = 0; i < T.w; i++) { const v = s(T.x0 + (i + 0.5) * PX, T.y1 - (j + 0.5) * PX); if (Math.abs(v) > 0.012) { const k = j * T.w + i; L.p[k] = v; L.a[k] = 1; } } if (art.map) d.map = art.map; d.touch(); return d;
}
G.MouldPenCore = { PX, APX, clamp, smooth, template, tunnelGuard, PROF, TIPS, PATS, shapeSrc, Doc, shade, encode, decode, check, mend, toArt, fromArt, pack, unpack, squeeze, swell, cells, sampler, sample, has, thumb, v6Pts };
})(typeof window !== 'undefined' ? window : globalThis);
