// Pattern rollers: seamless tile -> height field wrapped on a cylinder -> closed print meshes, plus a rolled strip.
// Frame: strip x runs along the rolling direction, y along the roller. Print frame: the roller stands on its end, axis = z.
// A roller rolled towards +x puts body angle theta = -x / R on strip position x, so the surface is the mirror of the clay.
(function (G) {
'use strict';
const PI = Math.PI, TAU = 2 * PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mod = (a, n) => ((a % n) + n) % n;
const PLATE = { w: 140, h: 88, z: 145 };      // usable part of the Elegoo Mars 5 volume (143.36 x 89.6 x 150 mm)
const BAND = 7, CH = 0.6, NOTCH = 2.6;         // plain end bands (ride on the rails), edge chamfer, drain notch height
const DEF = { src: 'pat', pat: 'vine', size: 100, line: 1, D: 38, W: 50, depth: 0.9, style: 'pressed', edge: 'flat', draft: 25, wall: 3,
  hold: 'grips', fit: 0.3, rail: 4, motif: 14, gap: 3, lay: 'half', turn: 0, seed: 1 };

/* ---------- tile parts: strokes and filled shapes on a torus, all in mm ---------- */
const arc = (cx, cy, r, a0, a1, n = 24) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
const xf = (P, s, a, x, y, fx = 1) => { const c = Math.cos(a) * s, d = Math.sin(a) * s; return P.map(([u, v]) => [x + (u * fx) * c - v * d, y + (u * fx) * d + v * c]); };
const leaf = (L, W, n = 14) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([L * t, W / 2 * Math.pow(Math.sin(PI * Math.pow(t, 0.8)), 0.9)]); } for (let i = n - 1; i > 0; i--) { const t = i / n; o.push([L * t, -W / 2 * Math.pow(Math.sin(PI * Math.pow(t, 0.8)), 0.9)]); } return o; };
const spiral = (r, turns, n = 40) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, a = TAU * turns * t; o.push([r * t * Math.cos(a), r * t * Math.sin(a)]); } return o; };
const wave = (w, amp, n, y0, ph = 0, k = 1) => { const o = []; for (let i = 0; i <= n; i++) o.push([w * i / n, y0 + amp * Math.sin(TAU * k * i / n + ph)]); return o; };
const S = (p, w) => ({ s: p, w }), F = p => ({ f: p }), X = (p, w) => ({ s: p, w, cut: 1 });

/* smooth noise that repeats every (nx, ny) lattice cells */
function noise(seed, nx, ny) {
  let s = (seed * 9301 + 49297) % 233280; const R = new Float32Array(nx * ny).map(() => { s = (s * 9301 + 49297) % 233280; return s / 233280; });
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (u, v) => { const x = mod(u, 1) * nx, y = mod(v, 1) * ny, i = Math.floor(x), j = Math.floor(y), a = f(x - i), b = f(y - j), g = (p, q) => R[mod(q, ny) * nx + mod(p, nx)];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
}
const petals = (n, r0, r1, w, cx, cy, rot = 0) => Array.from({ length: n }, (_, i) => F(xf(leaf(r1 - r0, w), 1, 0, r0, 0).map(p => p)).f).map((p, i) => F(xf(p, 1, rot + TAU * i / n, cx, cy)));

/* Each pattern: cell size in mm at 100 %. parts(lw) gives strokes/shapes; sd(x, y, lw) gives mm inside the design; ht(x, y) a soft height 0..1 */
const PATS = [
  { k: 'vine', n: 'Leafy vine', w: 30, h: 17, parts: () => { const o = [S(wave(30, 3.2, 60, 8.5))]; const at = x => [x, 8.5 + 3.2 * Math.sin(TAU * x / 30)];
      [[2.5, 1.15, 6], [8, 1.9, 5.4], [12.5, 0.55, 6], [17.5, -1.15, 6], [23, -1.9, 5.4], [27.5, -0.55, 6], [5.5, -1.0, 5.6], [20.5, 1.0, 5.6]].forEach(([x, a, l]) => { const p = at(x); o.push(F(xf(leaf(l, 3), 1, a, p[0], p[1])), X(xf([[1.2, 0], [l * 0.72, 0]], 1, a, p[0], p[1]), 0.55)); }); return o; } },
  { k: 'scallop', n: 'Scallops', w: 12, h: 6, sd: (x, y, lw) => { let T = -9; for (let k = -3; k < 5; k++) { const cx = (k & 1) ? 6 : 0, dx = mod(x - cx + 6, 12) - 6, d = Math.hypot(dx, y - k * 3); T = Math.max(T, lw / 2 - Math.abs(d - 6)); if (d <= 6 && y >= k * 3) { for (const r of [3.9, 1.6]) T = Math.max(T, lw / 2 - Math.abs(d - r)); break; } } return T; } },
  { k: 'waves', n: 'Waves', w: 14, h: 4, parts: () => [S(wave(14, 1.3, 40, 2))] },
  { k: 'chevron', n: 'Chevron', w: 10, h: 4.5, parts: () => [S([[0, 0.5], [5, 4], [10, 0.5]])] },
  { k: 'herring', n: 'Herringbone', w: 14, h: 3.6, parts: () => [S([[0.7, 0], [6.3, 3.6 * 1.4]]), S([[7.7, 3.6 * 1.4], [13.3, 0]])] },
  { k: 'honey', n: 'Honeycomb', w: 9, h: 15.588, parts: () => { const o = [], r = 5.196; for (const [cx, cy] of [[0, 0], [4.5, 7.794]]) for (let i = 0; i < 3; i++) o.push(S([[cx + r * Math.sin(TAU * i / 6), cy + r * Math.cos(TAU * i / 6)], [cx + r * Math.sin(TAU * (i + 1) / 6), cy + r * Math.cos(TAU * (i + 1) / 6)]])); return o; } },
  { k: 'quilt', n: 'Quilted', w: 10, h: 10, parts: () => [S([[0, 0], [10, 10]]), S([[0, 10], [10, 0]]), S([[0, 5], [0.01, 5]], 1.9), S([[5, 0], [5.01, 0]], 1.9)] },
  { k: 'dots', n: 'Dots', w: 6, h: 6, parts: () => [S([[0, 0], [0.01, 0]], 2.4), S([[3, 3], [3.01, 3]], 1.6)] },
  { k: 'basket', n: 'Basket weave', w: 15, h: 15, parts: () => { const o = []; for (const [a, b] of [[0, 0], [1, 1]]) for (let i = 0; i < 3; i++) { o.push(S([[a * 7.5 + 1.3, b * 7.5 + 1.25 + i * 2.5], [a * 7.5 + 6.2, b * 7.5 + 1.25 + i * 2.5]], 1.5)); o.push(S([[(1 - a) * 7.5 + 1.25 + i * 2.5, b * 7.5 + 1.3], [(1 - a) * 7.5 + 1.25 + i * 2.5, b * 7.5 + 6.2]], 1.5)); } return o; } },
  { k: 'key', n: 'Greek key', w: 12, h: 13, parts: () => [S([[0, 1.5], [10, 1.5], [10, 9.5], [4, 9.5], [4, 5.5], [7, 5.5]]), S([[0, 1.5], [0, 9.5]].map(p => p)), S([[0, 11.7], [12, 11.7]])].filter((_, i) => i !== 1).concat([S([[10, 1.5], [12, 1.5]])]) },
  { k: 'blossom', n: 'Blossoms', w: 20, h: 20, parts: () => [...petals(5, 1.6, 6.4, 3.6, 5, 5, 0.3), S([[5, 5], [5.01, 5]], 1.7), ...petals(5, 1.6, 6.4, 3.6, 15, 15, 1), S([[15, 15], [15.01, 15]], 1.7), S([[15, 5], [15.01, 5]], 1.7), S([[5, 15], [5.01, 15]], 1.7), F(xf(leaf(3.6, 1.9), 1, 0.8, 16.2, 6.2)), F(xf(leaf(3.6, 1.9), 1, 0.8 + PI, 13.8, 3.8)), F(xf(leaf(3.6, 1.9), 1, 0.8, 6.2, 16.2)), F(xf(leaf(3.6, 1.9), 1, 0.8 + PI, 3.8, 13.8))] },
  { k: 'fern', n: 'Ferns', w: 18, h: 15, parts: () => { const o = []; [[4.5, 0], [13.5, 7.5]].forEach(([x, y]) => { o.push(S([[x, y + 0.6], [x, y + 13.4]], 0.7)); for (let i = 0; i < 5; i++) for (const s of [1, -1]) o.push(F(xf(leaf(4.3 - i * 0.55, 1.5), 1, PI / 2 - s * 1.0, x + s * 0.25, y + 1.2 + i * 2.4))); o.push(F(xf(leaf(2, 1.2), 1, PI / 2, x, y + 12.6))); }); return o; } },
  { k: 'scroll', n: 'Scrolls', w: 18, h: 9, parts: () => { const o = [S(wave(18, 1.6, 40, 4.5))]; const a = xf(spiral(2.7, 1.35), 1, 0, 4.5, 2.1), b = xf(spiral(2.7, 1.35), 1, PI, 13.5, 6.9); o.push(S(a), S(b)); return o; } },
  { k: 'braid', n: 'Braid', w: 18, h: 10.5, sd: (x, y, lw) => { const A = 2.35, hw = 1.25, gap = 0.6, st = [0, 1, 2].map(i => { const p = TAU * (x / 18 + i / 3), m = A * TAU / 18 * Math.cos(p); return [Math.abs(y - 5.25 - A * Math.sin(p)) / Math.sqrt(1 + m * m), Math.sin(2 * p)]; }).sort((a, b) => b[1] - a[1]);
      for (const [d] of st) { if (d < hw) return hw - d; if (d < hw + gap) return hw - d; } return lw / 2 - Math.min(y, 10.5 - y); } },
  { k: 'topo', n: 'Contours', w: 60, h: 50, make: seed => { const a = noise(seed, 5, 4), b = noise(seed + 7, 9, 8), f = (x, y) => (a(x / 60, y / 50) + 0.32 * b(x / 60, y / 50)) * 5.6; return iso(f, 60, 50); } },
  { k: 'wood', n: 'Wood grain', w: 60, h: 40, make: seed => { const a = noise(seed + 3, 3, 6), b = noise(seed + 11, 6, 14), f = (x, y) => y * 14 / 40 * 1 + 2.6 * a(x / 60, y / 40) + 0.7 * b(x / 60, y / 40); return iso(f, 60, 40); } },
  { k: 'hammer', n: 'Hammered', w: 30, h: 25, soft: true, make: seed => { const N = 42; let s = seed * 77 + 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, P = []; for (let t = 0; P.length < N && t < 4000; t++) { const p = [r() * 30, r() * 25]; if (P.every(q => Math.hypot(mod(p[0] - q[0] + 15, 30) - 15, mod(p[1] - q[1] + 12.5, 25) - 12.5) > 3)) P.push(p); }
      return { ht: (x, y) => { let d = 99; for (const q of P) { const e = Math.hypot(mod(x - q[0] + 15, 30) - 15, mod(y - q[1] + 12.5, 25) - 12.5); if (e < d) d = e; } return clamp(1 - d * d / 7.5, 0, 1); } }; } },
  { k: 'ripple', n: 'Soft ribs', w: 5, h: 5, soft: true, ht: x => 0.5 - 0.5 * Math.cos(TAU * x / 5) },
  { k: 'stars', n: 'Stars and moons', w: 20, h: 20, parts: () => { const star = (x, y, r) => { const o = []; for (let i = 0; i < 10; i++) { const a = PI / 2 + PI * i / 5, q = i & 1 ? r * 0.48 : r; o.push([x + q * Math.cos(a), y + q * Math.sin(a)]); } return F(o); }, moon = (x, y, r, a) => F(xf(arc(0, 0, r, 0.75, TAU - 0.75, 40).concat(arc(r * 0.75, 0, r * 0.682, TAU - 1.55, 1.55, 24)), 1, a, x, y)); return [star(5, 5, 3.6), star(15, 15, 3.6), moon(15, 5, 3.6, 0.4), moon(5, 15, 3.6, -0.5), S([[10, 10], [10.01, 10]], 1.4), S([[0, 0], [0.01, 0]], 1.4), S([[10, 0], [10.01, 0]], 1), S([[0, 10], [0.01, 10]], 1)]; } },
];
function iso(f, w, h) {         // lines of equal height as real strokes, so they keep one width however flat the ground is
  const nx = Math.round(w / 0.5), ny = Math.round(h / 0.5), a = w / nx, b = h / ny, A = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) A[j * nx + i] = f(i * a, j * b);
  return { parts: () => { const o = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const jump = (j + 1 === ny ? f(0, h) - f(0, 0) : 0), v = [A[j * nx + i], A[j * nx + (i + 1) % nx], A[(j + 1) % ny * nx + (i + 1) % nx] + jump, A[(j + 1) % ny * nx + i] + jump];
    for (let l = Math.ceil(Math.min(...v)); l <= Math.max(...v); l++) { const P = []; for (const [p, q, x, y, dx, dy] of [[0, 1, 0, 0, 1, 0], [1, 2, 1, 0, 0, 1], [2, 3, 1, 1, -1, 0], [3, 0, 0, 1, 0, -1]]) if ((v[p] >= l) !== (v[q] >= l)) { const t = (l - v[p]) / (v[q] - v[p]); P.push([(i + x + dx * t) * a, (j + y + dy * t) * b]); } for (let k = 0; k + 1 < P.length; k += 2) o.push(S([P[k], P[k + 1]])); } } return o; } };
}

/* ---------- tile raster: signed distance T (mm, > 0 inside the design), periodic both ways ---------- */
function rasterParts(parts, nx, ny, w, h, lw, pad) {    // parts already in final mm
  const T = new Float32Array(nx * ny).fill(-pad), cut = [], px = w / nx, py = h / ny;
  const near = (P, closed, reach, put) => { const n = P.length, m = closed ? n : n - 1;
    for (let q = 0; q < Math.max(1, m); q++) { const a = P[q], b = P[(q + 1) % n] || a, vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy || 1e-12;
      const i0 = Math.floor((Math.min(a[0], b[0]) - reach) / px), i1 = Math.ceil((Math.max(a[0], b[0]) + reach) / px), j0 = Math.floor((Math.min(a[1], b[1]) - reach) / py), j1 = Math.ceil((Math.max(a[1], b[1]) + reach) / py);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * px - a[0], y = j * py - a[1], t = clamp((x * vx + y * vy) / L2, 0, 1), d = Math.hypot(x - vx * t, y - vy * t); if (d <= reach) put(mod(j, ny) * nx + mod(i, nx), d, i, j); } } };
  for (const p of parts) {
    if (p.cut) { cut.push(p); continue; }
    if (p.s) { const hw = (p.w || lw) / 2; near(p.s, false, hw + pad, (k, d) => { const t = hw - d; if (t > T[k]) T[k] = t; }); continue; }
    const P = p.f, D = new Map(), W = 1e6; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    near(P, true, pad, (k, d, i, j) => { const q = j * W + i, o = D.get(q); if (o === undefined || d < o) D.set(q, d); });
    const ins = (x, y) => { let c = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a][1] > y) !== (P[b][1] > y) && x < (P[b][0] - P[a][0]) * (y - P[a][1]) / (P[b][1] - P[a][1]) + P[a][0]) c = !c; return c; };
    for (let j = Math.floor((y0 - pad) / py); j <= Math.ceil((y1 + pad) / py); j++) for (let i = Math.floor((x0 - pad) / px); i <= Math.ceil((x1 + pad) / px); i++) {
      const d = D.get(j * W + i), inn = ins(i * px, j * py); if (d === undefined && !inn) continue;
      const k = mod(j, ny) * nx + mod(i, nx), t = inn ? (d === undefined ? pad : d) : -d; if (t > T[k]) T[k] = t; }
  }
  for (const p of cut) { const hw = (p.w || lw) / 2; near(p.s, false, hw + pad, (k, d) => { const t = d - hw; if (t < T[k]) T[k] = t; }); }
  return T;
}
// height 0..1 from the distance: flat top (or rounded), sides at the draft angle so clay lets go and the print holds
function profile(T, o) {
  const run = o.depth * Math.tan(o.draft * PI / 180), H = new Float32Array(T.length), rr = Math.max(0.3, o.line / 2);
  for (let k = 0; k < T.length; k++) { const t = T[k];
    if (o.edge === 'round') { const u = clamp((t + run) / (rr + run), 0, 1); H[k] = Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u))); }
    else { const u = clamp(1 + t / Math.max(0.02, run), 0, 1); H[k] = u; } }
  return H;
}
// no side steeper than the draft: raise neighbours to h - slope * distance (chamfer distance, wraps both ways)
function relax(H, nx, ny, px, py, o) {
  const k = 1 / (o.depth * Math.tan(o.draft * PI / 180)), a = k * px, b = k * py, c = k * Math.hypot(px, py), A = H;
  const at = (i, j) => mod(j, ny) * nx + mod(i, nx);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i; A[q] = Math.max(A[q], A[at(i - 1, j)] - a, A[at(i, j - 1)] - b, A[at(i - 1, j - 1)] - c, A[at(i + 1, j - 1)] - c); }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const q = j * nx + i; A[q] = Math.max(A[q], A[at(i + 1, j)] - a, A[at(i, j + 1)] - b, A[at(i + 1, j + 1)] - c, A[at(i - 1, j + 1)] - c); }
  }
  return A;
}
/* ---------- where the tile comes from ---------- */
function box(lines) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const l of lines) for (const [x, y] of l) { if (!isFinite(x + y)) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, x1, y0, y1]; }
// o.src: 'pat' built-in | 'art' { lines } or { heightAt } from a saved mould or drawing | 'own' strokes drawn on the tile (0..1)
function cellOf(o, art) {
  if (o.src === 'art' && art && o.lay === 'all') { const q = repeatOf(art, o.turn); return q ? { w: q.w * o.motif, h: q.h * o.motif, m: o.motif, rep: q } : { w: 2 * o.motif, h: 2 * o.motif, m: o.motif }; }      // its own repeat, or mirrored every second time
  if (o.src === 'art' && art) { const m = o.motif + o.gap, half = o.lay === 'half' || o.lay === 'flip'; return { w: half ? 2 * m : m, h: m, half, m, my: m }; }
  if (o.src === 'text') { const a = art ? art.asp : 3, w = a * o.motif + o.gap, h = o.motif + o.gap, half = o.lay !== 'grid'; return { w, h: half ? 2 * h : h, half, gw: w, gh: h }; }      // words read along the roll
  if (o.src === 'own') return { w: o.motif * 1.6, h: o.motif * 1.6 };
  const p = PATS.find(q => q.k === o.pat) || PATS[0], s = o.size / 100; return { w: p.w * s, h: p.h * s, p };
}
function layout(o, art) {        // whole repeats round the roller; the tile is scaled the same both ways, so nothing stretches
  const C = PI * o.D, c = cellOf(o, art); const q0 = C / c.w; let n = Math.max(1, Math.floor(q0)); if (q0 > Math.sqrt(n * (n + 1))) n++; let s = C / n / c.w;      // the count that changes the size least
  if (o.src === 'text') { const ink = c.w - o.gap; if (n > 1 && C / n - ink < o.gap * 0.6) n--; if (C / n - ink >= Math.min(o.gap, 2) * 0.6) { s = 1; c.w = C / n; } else s = C / n / c.w; }      // words keep their size: the gap takes up the slack
  else if (o.src === 'art' && c.my && o.gap > 0) { const q = c.half ? 2 : 1, room = k => C / k / q - o.motif; if (n > 1 && room(n) < o.gap * 0.6) n--; if (room(n) >= Math.min(o.gap, 2) * 0.6) { s = 1; c.m = C / n / q; c.w = C / n; } else s = C / n / c.w; }      // so do designs
  return { C, n, s, tw: C / n, th: c.h * s, cell: c };
}
// a drawing can go below its background (the Lower tool): find how far, so lowered strokes are not lost
function rangeOf(art, hw) { if (art.span) return art.span; let lo = 0, hi = 0; for (let j = 0; j <= 220; j++) for (let i = 0; i <= 220; i++) { const x = (i / 110 - 1) * hw, y = (j / 110 - 1) * hw; if (x * x + y * y > 2 * hw * hw) continue; const h = art.heightAt(x, y); if (h < lo) lo = h; if (h > hi) hi = h; } return art.span = [Math.max(-1, lo), Math.min(1, hi)]; }
function tile(o, art, res) {
  const L = layout(o, art), nx = Math.max(8, Math.round(L.tw / res)), ny = Math.max(8, Math.round(L.th / res)), px = L.tw / nx, py = L.th / ny;
  const run = o.depth * Math.tan(o.draft * PI / 180), pad = run + 0.3, lw = o.line; let H, T = null, soft = false;
  if (o.src === 'art' && art) {
    const c = L.cell, m = c.m * L.s, my = (c.my || c.m) * L.s, R = o.motif * L.s / 2, all = o.lay === 'all', spots = all ? [[m / 2, m / 2, 1, 1], [m * 1.5, m / 2, -1, 1], [m / 2, m * 1.5, 1, -1], [m * 1.5, m * 1.5, -1, -1]] : o.lay === 'half' ? [[m / 2, my / 2, 1], [m * 1.5, my, 1]] : o.lay === 'flip' ? [[m / 2, my / 2, 1], [m * 1.5, my / 2, -1]] : [[m / 2, my / 2, 1]];
    const tr = o.turn * PI / 180;
    if (art.heightAt) { soft = true; const hw = art.half || 14, [lo, hi] = rangeOf(art, hw), dug = lo < -0.05 && hi < 0.05, both = lo < -0.05 && !dug, base = both ? -lo / (hi - lo) : 0; H = new Float32Array(nx * ny).fill(base); L.dug = dug; L.both = both; const hit = both ? new Uint8Array(nx * ny) : null, co = Math.cos(tr), si = Math.sin(tr);
      const far = all ? R : R * 1.42, zoom = all ? hw * 0.7 / R : hw / R;      // all over: only the middle square, a disc has no corners
      for (const [cx, cy, fx, fy = 1] of spots) for (let j = Math.floor((cy - far) / py); j <= (cy + far) / py; j++) for (let i = Math.floor((cx - far) / px); i <= (cx + far) / px; i++) {
        const u = (i * px - cx) * zoom * (all ? fx : 1), v = (j * py - cy) * zoom * fy, x = (u * co + v * si) * (all ? 1 : fx), y = -u * si + v * co, h = art.heightAt(x, y) || 0, z = clamp(dug ? -h : both ? (h - lo) / (hi - lo) : h, 0, 1), k = mod(j, ny) * nx + mod(i, nx); if (both ? !hit[k] || Math.abs(z - base) > Math.abs(H[k] - base) : z > H[k]) H[k] = z; if (both) hit[k] = 1; }
    } else { const B = box(art.lines); for (let w = lw; ; w = Math.max(0.5, w * 0.8)) { const sc = all ? 2 * R * fillOf(art.lines, B, tr) / Math.max(1e-6, B[1] - B[0], B[3] - B[2]) : 2 * (R - w / 2) / Math.max(1e-6, B[1] - B[0], B[3] - B[2]), mx = (B[0] + B[1]) / 2, my = (B[2] + B[3]) / 2, parts = [];
      if (all && L.cell.rep) { const q = L.cell.rep, k = 2 * R / Math.max(1e-6, B[1] - B[0], B[3] - B[2]); for (const l of art.lines) { const P = l.filter(p => isFinite(p[0] + p[1])).map(p => [p[0] - mx, p[1] - my]); if (P.length) for (const c of clipBox(xf(P, k, tr, 0, 0), L.tw / 2, L.th / 2, q.x * 2 * R, q.y * 2 * R)) parts.push(S(thin(c, px))); } }
      else for (const [cx, cy, fx, fy = 1] of spots) for (const l of art.lines) { const P = l.filter(p => isFinite(p[0] + p[1])).map(p => [p[0] - mx, p[1] - my]); if (P.length && all) for (const q of clipBox(xf(P, sc, tr, 0, 0), R)) parts.push(S(thin(q.map(([a, b]) => [cx + a * fx, cy + b * fy]), px))); else if (P.length) parts.push(S(thin(xf(P.map(([a, b]) => [a * fx, b]), sc, tr, cx, cy), px))); }
      T = hollow(rasterParts(parts, nx, ny, L.tw, L.th, w, pad), nx, ny, px, py, w, L); L.lw = w; if (L.lost < 0.2 || w <= 0.5) break; } }      // close lines: draw them thinner before they run into one patch
  } else if (o.src === 'text') { if (!art) throw new Error('type a word first'); T = words(o, art, L, nx, ny, px, py, pad);
  } else if (o.src === 'own') {
    const parts = []; for (const q of (o.own || [])) if (q.p.length) parts.push(S(q.p.map(([a, b]) => [a * L.tw, b * L.th]), (q.w || 1) * lw)); T = rasterParts(parts, nx, ny, L.tw, L.th, lw, pad);
  } else {
    const p = L.cell.p, s = L.s * o.size / 100, g = p.make ? p.make(o.seed) : p;
    if (g.parts) T = rasterParts(g.parts(lw / s).map(q => q.s ? { s: xf(q.s, s, 0, 0, 0), w: q.w ? q.w * s : 0, cut: q.cut } : { f: xf(q.f, s, 0, 0, 0) }), nx, ny, L.tw, L.th, lw, pad), p.make && noSpecks(T, nx, ny, px * py, Math.ceil(pad / Math.min(px, py)), run);
    else { const A = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) A[j * nx + i] = g.sd ? g.sd(i * px / s, j * py / s, lw / s) * s : g.ht(i * px / s, j * py / s); if (g.sd) T = A; else { H = A; soft = true; } }
  }
  if (T) H = profile(T, L.lw ? Object.assign({}, o, { line: L.lw }) : o);
  relax(H, nx, ny, px, py, o);
  return Object.assign(L, { H, nx, ny, px, py, soft });
}
// contour lines leave dots and slivers where the ground is flat: drop marks under 9 mm2, slopes counted, they only prick the clay
function noSpecks(T, nx, ny, a, w, e) {
  const seen = new Uint8Array(T.length), Q = []; for (let s = 0; s < T.length; s++) { if (seen[s] || T[s] <= -e) continue; const C = [s]; seen[s] = 1; Q.push(s);
    while (Q.length) { const k = Q.pop(), i = k % nx, j = (k - i) / nx; for (const q of [j * nx + mod(i + 1, nx), j * nx + mod(i - 1, nx), mod(j + 1, ny) * nx + i, mod(j - 1, ny) * nx + i]) if (!seen[q] && T[q] > -e) { seen[q] = 1; C.push(q); Q.push(q); } }
    if (C.length * a < 9) { for (const k of C) T[k] = -9; for (const k of C) for (let y = -w; y <= w; y++) for (let x = -w; x <= w; x++) { const q = mod((k / nx | 0) + y, ny) * nx + mod(k % nx + x, nx); if (T[q] <= -e) T[q] = -9; } } }      // side slopes of a close neighbour are put back by relax()
  return T;
}
// words: art = { m: coverage 0..1, w, h, asp } painted by the page; every second row steps half a word along ('flip' turns it over too)
function words(o, art, L, nx, ny, px, py, pad) {
  const A = new Float32Array(nx * ny), c = L.cell, wm = art.asp * o.motif * L.s, hm = o.motif * L.s, rows = c.half ? [[L.tw / 2, L.th / 4, 1], [0, L.th * 0.75, o.lay === 'flip' ? -1 : 1]] : [[L.tw / 2, L.th / 2, 1]];
  const cov = (u, v) => { const x = u * art.w - 0.5, y = v * art.h - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, g = (p, q) => p < 0 || q < 0 || p >= art.w || q >= art.h ? 0 : art.m[q * art.w + p]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  for (const [cx, cy, f] of rows) for (let j = Math.floor((cy - hm / 2) / py); j <= (cy + hm / 2) / py; j++) for (let i = Math.floor((cx - wm / 2) / px); i <= (cx + wm / 2) / px; i++) { const u = f * (i * px - cx) / wm + 0.5, v = 0.5 - f * (j * py - cy) / hm, z = cov(u, v), k = mod(j, ny) * nx + mod(i, nx); if (z > A[k]) A[k] = z; }
  const P = Math.ceil(pad / Math.min(px, py)) + 2, W = nx + 2 * P, H = ny + 2 * P, q = (px + py) / 2, inn = new Uint8Array(W * H), out = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = A[mod(j - P, ny) * nx + mod(i - P, nx)] > 0.5 ? 1 : 0; inn[j * W + i] = v; out[j * W + i] = 1 - v; }
  const a = G.MouldCore.edt2(inn, W, H), b = G.MouldCore.edt2(out, W, H), D = new Float32Array(nx * ny), T = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j + P) * W + i + P, z = A[j * nx + i]; D[j * nx + i] = clamp(z > 0.5 ? (Math.sqrt(b[k]) - 0.5) * q : -(Math.sqrt(a[k]) - 0.5) * q, -pad, pad); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let t = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) t += D[mod(j + y, ny) * nx + mod(i + x, nx)] * (x ? 1 : 2) * (y ? 1 : 2); T[j * nx + i] = t / 16; }
  return T;
}
// how much to enlarge a design so its lines fill a whole square: a round one has empty corners, a turned one too
function fillOf(lines, B, tr) { const mx = (B[0] + B[1]) / 2, my = (B[2] + B[3]) / 2, h = Math.max(B[1] - B[0], B[3] - B[2]) / 2 || 1; let far = 0; for (const l of lines) for (const [x, y] of l) if (isFinite(x + y)) far = Math.max(far, Math.hypot(x - mx, y - my)); const disc = far < h * 1.12; return disc ? 1.36 : Math.abs(Math.cos(tr)) + Math.abs(Math.sin(tr)); }
// a design that already repeats (a weave, a lattice): find its own step both ways, as a share of its size, so it runs on with no mirror line
function repeatOf(art, turn) {
  if (!art.lines) return null; const key = turn || 0; art.rep = art.rep || {}; if (key in art.rep) return art.rep[key];
  const N = 360, B = box(art.lines), tr = key * PI / 180, k = N / Math.max(1e-6, B[1] - B[0], B[3] - B[2]), mx = (B[0] + B[1]) / 2, my = (B[2] + B[3]) / 2, A = new Float32Array(N * N), W = 3, parts = [];
  for (const l of art.lines) { const P = l.filter(p => isFinite(p[0] + p[1])).map(p => [p[0] - mx, p[1] - my]); if (P.length) for (const c of clipBox(xf(P, k, tr, 0, 0), N / 2 - W - 1)) parts.push(S(thin(c.map(([a, b]) => [a + N / 2, b + N / 2]), 1))); }
  const T = rasterParts(parts, N, N, N, N, 0.01, W); for (let i = 0; i < T.length; i++) A[i] = clamp(1 + T[i] / W, 0, 1);
  // compare only the part that a turned square still fills
  const c = Math.abs(Math.cos(tr)) + Math.abs(Math.sin(tr)), lo = Math.ceil(N / 2 - N / 2 / c + 6), hi = N - lo, span = hi - lo; let sum = 0, cnt = 0; for (let j = lo; j < hi; j += 2) for (let i = lo; i < hi; i += 2) { sum += A[j * N + i]; cnt++; } const mean = sum / cnt; let v = 0; for (let j = lo; j < hi; j += 2) for (let i = lo; i < hi; i += 2) v += Math.abs(A[j * N + i] - mean); v = v / cnt || 1;
  const off = (dx, dy) => { let e = 0, n = 0; for (let j = lo; j < hi - dy; j += 2) for (let i = lo; i < hi - dx; i++) { e += Math.abs(A[j * N + i] - A[(j + dy) * N + i + dx]); n++; } return e / n / v; };
  const step = dir => { const E = []; const top = Math.floor(span * 0.8); for (let d = 0; d <= top; d++) E.push(d < 8 ? 9 : dir ? off(0, d) : off(d, 0)); const low = d => d > 8 && d < top && E[d] <= E[d - 1] && E[d] <= E[d + 1] && E[d] < 0.3; let best = 0; for (let d = 9; d < top; d++) if (low(d)) { best = d; break; } if (!best) return 0;
    const sub = d => { const a = E[d - 1], b = E[d + 1], m = E[d]; return d + (a === b ? 0 : (a - b) / 2 / (Math.max(a, b) - m)); };      // the misfit grows straight on both sides of the true step
    let p = sub(best); for (let q = 2; q * p < top - 2; q++) { const d = Math.round(q * p); let m = 0; for (const e of [d - 1, d, d + 1]) if (low(e)) m = e; if (!m) break; p = sub(m) / q; } return p; };
  const w = step(0), h = w && step(1); return art.rep[key] = w && h && w < span && h < span ? { w: w / N, h: h / N, x: 0, y: 0 } : null;
}
// where many lines meet they fill in to one solid patch that only squashes clay: open the middle, keep a rim one line wide
function hollow(T, nx, ny, px, py, lw, L) {      // L.lost: the share of the design that has to go
  const q = (px + py) / 2, P = Math.ceil(6 / q), W = nx + 2 * P, H = ny + 2 * P, gap = 0.25, at = f => { const M = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) M[j * W + i] = f(mod(j - P, ny) * nx + mod(i - P, nx)) ? 1 : 0; return M; }, E = G.MouldCore.edt2;
  let d = E(at(k => T[k] > 0), W, H); const near = new Uint8Array(W * H); for (let k = 0; k < near.length; k++) near[k] = Math.sqrt(d[k]) * q > gap ? 1 : 0;      // gaps under 0.5 mm count as filled
  d = E(near, W, H); const need = Math.max(1.5 * lw, lw + 0.5) + gap, deep = new Uint8Array(W * H); let any = 0; for (let k = 0; k < deep.length; k++) if (Math.sqrt(d[k]) * q > need) { deep[k] = 1; any++; } L.lost = 0; if (!any) return T;
  const e = E(deep, W, H), reach = need - lw - gap, O = Float32Array.from(T); let ink = 0, gone = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j + P) * W + i + P, t = Math.sqrt(e[k]) * q - reach; if (T[j * nx + i] > 0) ink++; if (t < O[j * nx + i]) { if (T[j * nx + i] > 0 && t <= 0) gone++; O[j * nx + i] = Math.max(t, -9); } } L.lost = gone / Math.max(1, ink); return O;
}
function clipBox(P, R, Q = R, ox = 0, oy = 0) {         // the pieces of a line inside -R..R, -Q..Q round (ox, oy)
  if (ox || oy) P = P.map(([a, b]) => [a - ox, b - oy]);
  const out = [], lim = [R, Q]; let cur = null; if (P.length === 1) return Math.abs(P[0][0]) <= R && Math.abs(P[0][1]) <= Q ? [P] : [];
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], d = [b[0] - a[0], b[1] - a[1]]; let t0 = 0, t1 = 1; for (const k of [0, 1]) { if (Math.abs(d[k]) < 1e-12) { if (Math.abs(a[k]) > lim[k]) t1 = -1; continue; } const p = (-lim[k] - a[k]) / d[k], q = (lim[k] - a[k]) / d[k]; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
    if (t1 < t0) { cur = null; continue; } const at = t => [a[0] + d[0] * t, a[1] + d[1] * t]; if (!cur || t0 > 0) { cur = [at(t0)]; out.push(cur); } cur.push(at(t1)); if (t1 < 1) cur = null; }
  return out;
}
function thin(P, tol) { const o = [P[0]]; for (let i = 1; i < P.length; i++) { const a = o[o.length - 1]; if (Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) >= tol || i === P.length - 1) o.push(P[i]); } return o; }

/* ---------- the roller ---------- */
const hAt = (t, i, v) => { const y = mod(v / t.py, t.ny), j = Math.floor(y), f = y - j, a = mod(i, t.nx), j0 = j % t.ny, j1 = (j + 1) % t.ny; return t.H[j0 * t.nx + a] * (1 - f) + t.H[j1 * t.nx + a] * f; };
function dims(o) {
  const R = o.D / 2, up = o.style === 'pressed' ? o.depth : 0, down = o.style === 'pressed' ? 0 : o.depth, bore = R - down - o.wall;
  return { R, up, down, bore, L: o.W + 2 * BAND, Rmax: R + up };
}
// slide the pattern along the roller so its two edges cut through as little of it as possible, and stay near the middle
function edgeStart(o, t) {
  const mid = (t.th - o.W) / 2, M = new Float32Array(t.ny); for (let j = 0; j < t.ny; j++) { let a = 0; for (let i = 0; i < t.nx; i++) a += t.H[j * t.nx + i]; M[j] = a / t.nx; }
  const near = v => { let a = 0, n = 0; for (let y = -0.8; y <= 0.81; y += 0.2) { a += M[Math.floor(mod((v + y) / t.py, t.ny))]; n++; } return a / n; }, half = t.th / 2; let best = mid, low = 1e9;
  for (let k = 0; k < 80; k++) { const d = t.th * k / 80, off = Math.min(d % half, half - d % half) / half, c = near(mid + d) + near(mid + d + o.W) + 0.12 * off; if (c < low - 1e-6) { low = c; best = mid + d; } } return best;
}
function field(o, t) {           // radius at column i (strip x), pattern row j (strip y)
  const d = dims(o), N = t.nx * t.n, rows = Math.round(o.W / t.py), dy = o.W / rows, sg = o.style === 'pressed' ? 1 : -1, run = Math.max(0.15, o.depth * Math.tan(o.draft * PI / 180)), A = new Float32Array(N * (rows + 1));
  // words and designs in straight rows: only whole rows, centred, so nothing is cut through at the edges
  const whole = o.src === 'text' ? t.cell.gh * t.s : o.src === 'art' && (o.lay === 'grid' || o.lay === 'flip') ? t.th : 0, nr = whole ? Math.floor((o.W + o.gap * t.s + 0.01) / whole) : 0, v0 = nr ? (nr * whole - o.W) / 2 : edgeStart(o, t);
  for (let j = 0; j <= rows; j++) { const y = j * dy, v = y + v0, e = nr && (v < 0 || v > nr * whole) ? 0 : clamp(Math.min(y, o.W - y) / run, 0, 1); for (let i = 0; i < t.nx; i++) { const r = d.R + sg * o.depth * Math.min(hAt(t, i, v), e); for (let k = 0; k < t.n; k++) A[j * N + k * t.nx + i] = r; } }
  return { r: A, N, rows, dy, C: PI * o.D, d, cutOff: whole > 0 && nr === 0 };
}
function rollerMesh(o, f) {      // closed by construction: rings round the profile, both directions wrap
  const { N, rows, dy, d } = f, Z = [], K = [];
  const ring = (z, r) => { Z.push(z); K.push(r); }, L = d.L, b = d.bore;
  ring(0, b + CH); ring(0, d.R - CH); ring(CH, d.R);
  for (let j = 0; j <= rows; j++) ring(BAND + j * dy, -1 - j);
  ring(L - CH, d.R); ring(L, d.R - CH); ring(L, b + CH); ring(L - CH, b); ring(CH, b);
  const M = Z.length, pos = new Float32Array(3 * N * M), idx = new Uint32Array(6 * N * M), cs = new Float64Array(N), sn = new Float64Array(N);
  for (let i = 0; i < N; i++) { const a = -TAU * i / N; cs[i] = Math.cos(a); sn[i] = Math.sin(a); }
  // three drain notches in the end that stands on the plate: the foot steps up there. A closed tube on the plate would pull a vacuum on the film
  const up = new Float32Array(N), half = 1.6 / d.R; for (let i = 0; i < N; i++) { const a = mod(TAU * i / N + PI / 3, TAU / 3) - PI / 3; if (Math.abs(a) < half) up[i] = NOTCH - 1.4 * Math.abs(a) / half; }      // peaked roof: nothing flat hangs over
  let p = 0, q = 0;
  for (let m = 0; m < M; m++) for (let i = 0; i < N; i++) { const r = K[m] < 0 ? f.r[(-1 - K[m]) * N + i] : K[m]; pos[p++] = r * cs[i]; pos[p++] = r * sn[i]; pos[p++] = m < 3 || m === M - 1 ? Z[m] + up[i] : Z[m]; }
  for (let m = 0; m < M; m++) { const m2 = (m + 1) % M; for (let i = 0; i < N; i++) { const i2 = (i + 1) % N, A = m * N + i, B = m * N + i2, D = m2 * N + i, E = m2 * N + i2; idx[q++] = A; idx[q++] = D; idx[q++] = E; idx[q++] = A; idx[q++] = E; idx[q++] = B; } }
  return { pos, idx };
}
const flat = V => { const o = new Float32Array(V.numVert * 3), a = V.vertProperties, k = V.numProp; for (let i = 0; i < V.numVert; i++) { o[3 * i] = a[k * i]; o[3 * i + 1] = a[k * i + 1]; o[3 * i + 2] = a[k * i + 2]; } return { pos: o, idx: new Uint32Array(V.triVerts) }; };
const solid = m => { const { Manifold, Mesh } = G.V5B.M; return new Manifold(new Mesh({ numProp: 3, vertProperties: m.pos, triVerts: m.idx })); };
const lathe = (P, n = 128) => { const { CrossSection } = G.V5B.M; return new CrossSection([P]).revolve(n); };
// vents for the hollow knobs, same reason as the roller's notches
function notches(rIn, rOut, n = 3) { const { CrossSection } = G.V5B.M, w = 3.2, L = rOut - rIn + 4; return Array.from({ length: n }, (_, i) => { const c = new CrossSection([[[-w / 2, -1], [w / 2, -1], [w / 2, NOTCH - 1.4], [0, NOTCH + 0.2], [-w / 2, NOTCH - 1.4]]]).extrude(L).rotate([90, 0, 90]).translate([rIn - 2, 0, 0]); return c.rotate([0, 0, 360 * i / n]); }); }
function rollerPart(o, f) {
  const m = solid(rollerMesh(o, f));
  return m.simplify ? m.simplify(0.006) : m;
}
/* round one-start thread: an off-centre circle, twisted. No thin crests, prints upright without supports */
const TH = { r: 3.4, e: 0.6, p: 4, L: 11 };
function screw(r, L, extra) { const { CrossSection } = G.V5B.M, n = Math.round(L / 0.25); return CrossSection.circle(r, 64).translate([TH.e, 0]).extrude(L, n, 360 * L / TH.p); }
/* grips: each has a journal that sits in the bore, a flange outside it, and a knob. Grip A carries the rod, grip B screws on.
   The rod shoulder stops the screw, so the roller keeps its end play and turns freely however tight it is. */
const PLAY = 0.6;
function gripDims(o) {
  const d = dims(o), jr = d.bore - o.fit, fl = Math.min(d.R - 1.6, d.bore + 1.8), kr = clamp(d.R - 5, 7, 11 + clamp((d.R - 20) * 0.3, 0, 6)), nr = Math.min(kr - 1, 8.5), jh = 8, H0 = 30;
  const cone = Math.max(0, fl - nr), z1 = H0 + cone, z2 = z1 + 1.6, z3 = z2 + jh, rod = Math.min(5.5, jr - 0.8);
  return { jr, fl, kr, nr, jh, H0, z1, z2, z3, rod, tip: z2 + d.L + PLAY - jh, L: d.L };
}
function grip(o, which) {
  const { Manifold } = G.V5B.M, g = gripDims(o), c = 1;
  let P = [[0, 0], [g.kr - c, 0], [g.kr, c]]; for (let i = 0; i <= 16; i++) { const t = i / 16; P.push([g.kr - (g.kr - g.nr) * (0.5 - 0.5 * Math.cos(PI * t)), c + 3 + (g.H0 - c - 3) * t]); }
  P.push([g.fl, g.z1], [g.fl, g.z2], [g.jr, g.z2], [g.jr, g.z3 - 0.8], [g.jr - 0.8, g.z3], [0, g.z3]);
  let m = lathe(P);
  const ci = g.nr - 2.6, cf = Math.min(ci, 2.8), top = which === 'B' ? g.z3 - TH.L - 2 - ci : g.H0;      // hollow knob with a 45 degree roof and side vents at the plate
  m = m.subtract(lathe([[0, -1], [cf, -1], [cf, 1.2], [ci, 1.2 + ci - cf], [ci, top], [0, top + ci]], 64));      // narrow at the plate: a bigger foot holds a tall part down
  for (const v of notches(cf, g.kr, 2)) m = m.subtract(v);
  const lim = Math.max(g.nr, g.rod + 1.6), hr = Math.min(5, (g.jr - 2.2 - lim) / 2), z0 = g.kr > 11 ? 22 : 0;        // through holes round the rod: less resin, no trapped cup. On a small grip they also flute the knob
  if (hr >= 1.5) for (let at = g.jr - 2.2 - hr; at - hr >= lim - 1e-6; at -= 2 * hr + 2.6) { const n = Math.max(3, Math.floor(TAU * at / (2 * hr + 2.6))); for (let i = 0; i < n; i++) m = m.subtract(Manifold.cylinder(g.z3 + 2, hr, hr, 40).translate([at * Math.cos(TAU * i / n), at * Math.sin(TAU * i / n), z0])); }
  if (which === 'A') {
    m = m.add(lathe([[0, g.z3 - 1], [g.rod, g.z3 - 1], [g.rod, g.tip - 0.5], [g.rod - 0.5, g.tip], [0, g.tip]], 64));
    const lead = lathe([[0, g.tip - 1], [6, g.tip - 1], [6, g.tip + TH.L - 2.2], [TH.r - 1, g.tip + TH.L - 0.5], [0, g.tip + TH.L - 0.5]], 64);
    m = m.add(screw(TH.r, TH.L).translate([0, 0, g.tip - 0.5]).intersect(lead));
  } else {
    m = m.subtract(screw(TH.r + 0.3, TH.L + 1.6).translate([0, 0, g.z3 - TH.L - 1.2])).subtract(lathe([[0, g.z3 - 1.2], [TH.r + 0.3, g.z3 - 1.2], [TH.r + TH.e + 1, g.z3 + 0.2], [TH.r + TH.e + 1, g.z3 + 1], [0, g.z3 + 1]], 64)).subtract(Manifold.cylinder(6, 1.2, 1.2, 24).translate([0, 0, g.z3 - TH.L - 5]));
  }
  return m;
}
function rail(o, L = 136, w = 9) { const { CrossSection } = G.V5B.M, t = o.rail, c = 0.5; return new CrossSection([[[c, 0], [w - c, 0], [w, c], [w, t - c], [w - c, t], [c, t], [0, t - c], [0, c]]]).extrude(L).rotate([90, 0, 0]).rotate([0, 0, 90]); }

/* ---------- lay the parts on the plate ---------- */
function setPlate(o, parts) {   // parts: [{ name, m }], each already standing the way it prints. Shelf packing on 140 x 88
  const gap = 3, B = parts.map(p => { const b = p.m.boundingBox(); return Object.assign({}, p, { b, w: b.max[0] - b.min[0], d: b.max[1] - b.min[1], z: b.max[2] - b.min[2] }); }).sort((a, b) => b.d - a.d || b.w - a.w);
  const plates = []; for (const p of B) { let put = null;
    for (const P of plates) { for (const s of P.sh) if (s.x + p.w <= PLATE.w + 1e-6 && p.d <= s.d + 1e-6) { put = [P, s.x, s.y]; s.x += p.w + gap; break; } if (!put && P.y + p.d <= PLATE.h + 1e-6 && p.w <= PLATE.w) { P.sh.push({ x: p.w + gap, y: P.y, d: p.d }); put = [P, 0, P.y]; P.y += p.d + gap; } if (put) break; }
    if (!put) { const P = { y: p.d + gap, sh: [{ x: p.w + gap, y: 0, d: p.d }], it: [] }; plates.push(P); put = [P, 0, 0]; }
    put[0].it.push({ name: p.name, big: p.w > PLATE.w || p.d > PLATE.h || p.z > PLATE.z, z: p.z, m: p.m.translate([put[1] - p.b.min[0], put[2] - p.b.min[1], -p.b.min[2]]) }); }
  return plates.map(P => P.it);
}
const joinMesh = L => { let v = 0, t = 0; for (const m of L) { v += m.pos.length; t += m.idx.length; } const pos = new Float32Array(v), idx = new Uint32Array(t); v = t = 0; for (const m of L) { pos.set(m.pos, v); for (let i = 0; i < m.idx.length; i++) idx[t + i] = m.idx[i] + v / 3; v += m.pos.length; t += m.idx.length; } return { pos, idx }; };
const GRID = 3e5;               // most points on a roller, so a big one still builds on a phone
function build(o, art, res) {
  res = Math.max(res, Math.sqrt(PI * o.D * o.W / GRID));
  const V = G.V5B, t = tile(o, art, res), f = field(o, t);
  return V.scoped(() => {
    const parts = [{ name: 'roller', m: rollerPart(o, f) }];
    if (o.hold === 'grips') parts.push({ name: 'grip-rod', m: grip(o, 'A') }, { name: 'grip-nut', m: grip(o, 'B') });
    if (o.rail > 0) parts.push({ name: 'rail-1', m: rail(o) }, { name: 'rail-2', m: rail(o) });
    const ml = {}; for (const p of parts) ml[p.name] = p.m.volume() / 1000;
    const plates = setPlate(o, parts).map(it => ({ names: it.map(p => p.name), big: it.some(p => p.big), z: Math.max(...it.map(p => p.z)), mesh: joinMesh(it.map(p => flat(p.m.getMesh()))) }));
    const own = {}; for (const p of parts) own[p.name] = flat(p.m.getMesh());
    return { plates, parts: own, ml, field: f, tile: t };
  }, () => []);
}
// a small print that proves the two fits before the whole roller: a ring with the roller's bore, and both plugs with the real screw
function fitTest(o) {
  o = Object.assign({}, o, { D: Math.min(o.D, 30), style: 'pressed' });      // the gap is the same on a smaller ring, with less resin
  const V = G.V5B, d = dims(o), g = gripDims(o), jr = g.jr, h = 6;
  return V.scoped(() => {
    const { Manifold } = V.M, disc = H => { let m = lathe([[0, 0], [jr - 0.6, 0], [jr, 0.6], [jr, H - 0.6], [jr - 0.6, H], [0, H]]); const hr = Math.min(3.6, (jr - 2.2 - g.rod - 1.6) / 2); if (hr >= 1.5) { const at = jr - 2.2 - hr, n = Math.max(3, Math.min(8, Math.floor(TAU * at / (2 * hr + 2.6)))); for (let i = 0; i < n; i++) m = m.subtract(Manifold.cylinder(H + 2, hr, hr, 40).translate([at * Math.cos(TAU * i / n), at * Math.sin(TAU * i / n), -1])); } return m; };
    const ring = lathe([[d.bore + CH, 0], [d.bore + o.wall - CH, 0], [d.bore + o.wall, CH], [d.bore + o.wall, 8 - CH], [d.bore + o.wall - CH, 8], [d.bore + CH, 8], [d.bore, 8 - CH], [d.bore, CH]]);
    const lead = lathe([[0, h - 1], [6, h - 1], [6, h + TH.L - 1.7], [TH.r - 1, h + TH.L], [0, h + TH.L]], 64), plug = disc(h).add(screw(TH.r, TH.L).translate([0, 0, h - 0.5]).intersect(lead)), H = TH.L + 1.5;
    const nut = disc(H).subtract(screw(TH.r + 0.3, H + 2).translate([0, 0, -1])).subtract(lathe([[0, H - 1.2], [TH.r + 0.3, H - 1.2], [TH.r + TH.e + 1, H + 0.2], [TH.r + TH.e + 1, H + 1], [0, H + 1]], 64));
    const parts = [{ name: 'ring', m: ring }, { name: 'screw', m: plug }, { name: 'nut', m: nut }], own = {}; for (const p of parts) own[p.name] = flat(p.m.getMesh());
    const it = setPlate(o, parts); return { parts: own, ml: parts.reduce((a, p) => a + p.m.volume() / 1000, 0), plates: it.map(q => ({ names: q.map(p => p.name), big: q.some(p => p.big), z: Math.max(...q.map(p => p.z)), mesh: joinMesh(q.map(p => flat(p.m.getMesh()))) })) };
  }, () => []);
}
/* ---------- what the clay looks like after one roll ---------- */
function strip(o, f, len, res, thick) {   // clay height (mm, 0 = top of the plain clay) for len mm of rolling
  const R = f.d.R, nx = Math.round(len / res), step = f.C / f.N, ny = f.rows + 1, Z = new Float32Array(nx * ny).fill(0), sunk = o.style !== 'pressed';
  if (sunk) for (let k = 0; k < Z.length; k++) Z[k] = o.depth * 1.02;          // clay free to rise into the grooves
  // every surface point digs a short path as it swings in and out (q); neighbours along the roll are joined so no column is missed
  const i0 = -Math.ceil(2 / step), i1 = Math.ceil((nx * res + 2) / step);
  for (let j = 0; j < ny; j++) { const row = j * nx; for (let q = -3; q <= 3; q++) { let px = 0, pz = 0;
      for (let i = i0; i <= i1; i++) { const r = f.r[j * f.N + mod(i, f.N)], b = Math.acos(Math.min(1, (R - o.depth) / Math.max(r, R - o.depth + 1e-6))) * q / 3, x = (i * step + R * b - r * Math.sin(b)) / res, z = R - r * Math.cos(b);
        if (i > i0) { const lo = Math.max(0, Math.ceil(Math.min(px, x))), hi = Math.min(nx - 1, Math.floor(Math.max(px, x))), w = x - px; for (let c = lo; c <= hi; c++) { const v = Math.abs(w) < 1e-9 ? Math.min(z, pz) : pz + (z - pz) * (c - px) / w; if (v < Z[row + c]) Z[row + c] = v; } }
        px = x; pz = z; } } }
  if (sunk) for (let k = 0; k < Z.length; k++) if (Z[k] > o.depth) Z[k] = o.depth;
  return { Z, nx, ny, res, dy: f.dy };
}
// clay picture (RGBA): light from the top left, a little shade in the low parts
function shade(st, W, H, o) {
  const D = new Uint8ClampedArray(W * H * 4), { Z, nx, ny, res, dy } = st, at = (x, y) => { const i = clamp(x, 0, nx - 1.001), j = clamp(y, 0, ny - 1.001), a = Math.floor(i), b = Math.floor(j), u = i - a, v = j - b, q = b * nx + a; return (Z[q] * (1 - u) + Z[q + 1] * u) * (1 - v) + (Z[q + nx] * (1 - u) + Z[q + nx + 1] * u) * v; };
  const k = nx / W, l = ny / H, e = Math.max(0.5, k), g = Math.max(0.5, l), dp = Math.max(0.05, o.depth);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i * k, y = (H - 1 - j) * l, z = at(x, y), gx = (at(x + e, y) - at(x - e, y)) / (2 * e * res), gy = (at(x, y + g) - at(x, y - g)) / (2 * g * dy), n = 1 / Math.sqrt(1 + gx * gx + gy * gy);
    const low = clamp((o.style === 'pressed' ? -z : o.depth - z) / dp, 0, 1), L = 0.42 + 0.62 * Math.max(0, (gx * 0.55 - gy * 0.55 + 0.78) * n) - 0.14 * low, q = (j * W + i) * 4;
    D[q] = 226 * L + 14; D[q + 1] = 180 * L + 10; D[q + 2] = 146 * L + 8; D[q + 3] = 255; }
  return D;
}
// the roller put together and lying on the clay after x mm of rolling. Parts are in the print frame.
function lay(m, a, h, y) { const c = Math.cos(a), s = Math.sin(a), p = new Float32Array(m.pos.length); return (x0 => { for (let i = 0; i < p.length; i += 3) { const X = m.pos[i + 1], Zz = m.pos[i]; p[i] = X * c + Zz * s + x0; p[i + 1] = m.pos[i + 2] + y; p[i + 2] = -X * s + Zz * c + h; } return { pos: p, idx: m.idx }; }); }
function sheet(st, x0, y0, z0, thick) {   // clay strip as a closed slab
  const { Z, nx, ny, res, dy } = st, n = nx * ny, pos = new Float32Array(n * 6), idx = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; pos[k] = pos[k + 3 * n] = x0 + i * res; pos[k + 1] = pos[k + 1 + 3 * n] = y0 + j * dy; pos[k + 2] = z0 + thick + Z[j * nx + i]; pos[k + 2 + 3 * n] = z0; }
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx); }
  const side = (a, b) => idx.push(a, a + n, b + n, a, b + n, b); for (let i = 0; i < nx - 1; i++) { side(i + 1, i); side((ny - 1) * nx + i, (ny - 1) * nx + i + 1); } for (let j = 0; j < ny - 1; j++) { side(j * nx, (j + 1) * nx); side((j + 1) * nx + nx - 1, j * nx + nx - 1); }
  return { pos, idx: new Uint32Array(idx) };
}
function scene(o, b, x, col) {
  const R = o.D / 2, th = o.rail || 4, a = x / R, L = b.field.d.L, h = R + th, out = [], put = (m, y) => lay(m, a, h, y)(x);
  out.push([put(b.parts.roller, 0), col.roller]);
  if (b.parts['grip-rod']) { const g = gripDims(o), nut = b.parts['grip-nut'], f = { pos: new Float32Array(nut.pos.length), idx: nut.idx }, zb = g.z2 * 2 + L + PLAY; for (let i = 0; i < f.pos.length; i += 3) { f.pos[i] = nut.pos[i]; f.pos[i + 1] = -nut.pos[i + 1]; f.pos[i + 2] = zb - nut.pos[i + 2]; } out.push([put(b.parts['grip-rod'], -g.z2 - PLAY / 2), col.grip], [put(f, -g.z2 - PLAY / 2), col.grip]); }
  const len = Math.max(30, x), st = strip(o, b.field, len, 0.3); out.push([sheet(st, 0, BAND, 0, th), col.clay]);
  const n = 34, flatSt = { Z: new Float32Array(2 * 2), nx: 2, ny: 2, res: n, dy: o.W }; out.push([sheet(flatSt, len, BAND, 0, th + (o.style === 'pressed' ? 0.05 : o.depth * 0.4)), col.clay]);
  if (b.parts['rail-1']) for (const y of [-5, L - 4]) { const m = b.parts['rail-1'], p = new Float32Array(m.pos); let x0 = 1e9, y0 = 1e9; for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); y0 = Math.min(y0, p[i + 1]); } for (let i = 0; i < p.length; i += 3) { p[i] += -x0 - 5; p[i + 1] += y - y0; } out.push([{ pos: p, idx: m.idx }, col.rail]); }
  return out;
}
/* ---------- best fit: the smallest size at which a saved design keeps its lines apart ---------- */
function suggest(o, art) {
  if (!art || !art.lines) return null; const B = box(art.lines), w = B[1] - B[0], h = B[3] - B[2], big = Math.max(w, h); if (!(big > 0)) return null;
  let len = 0; const hit = [0, 0, 0, 0]; for (const l of art.lines) for (let i = 0; i < l.length; i++) { const [x, y] = l[i]; if (!isFinite(x + y)) continue; if (i && isFinite(l[i - 1][0] + l[i - 1][1])) len += Math.hypot(x - l[i - 1][0], y - l[i - 1][1]); const a = (x - B[0]) / w, b = (y - B[2]) / h; if (Math.min(a, 1 - a) < 0.14 && Math.min(b, 1 - b) < 0.14) hit[(a > 0.5) + 2 * (b > 0.5)] = 1; }
  const sheet = hit[0] + hit[1] + hit[2] + hit[3] > 2 && Math.min(w, h) > big * 0.8, lay = sheet ? 'all' : 'half', top = sheet ? Math.min(60, PI * o.D / 2) : Math.min(40, o.W * 0.7), est = 2.2 * len * big / (w * h);      // about 2.2 mm from line to line
  let best = null, low = 1e9; const seen = new Set();
  for (const f of [0.35, 0.5, 0.7, 1, 1.4]) { let motif = clamp(est * f, sheet ? 18 : 13, top); if (!sheet) { const C = PI * o.D, n = Math.max(1, Math.ceil(C / 2 / (top + 3)), Math.round(C / 2 / (motif + 3))); motif = Math.max(8, C / 2 / n - 3); }      // spaced ones: fill the turn, no wide bare strips
    motif = Math.round(motif * 10) / 10; if (seen.has(motif)) continue; seen.add(motif);
    for (const line of [1, 0.7]) { const q = Object.assign({}, o, { lay, motif, line, gap: 3, turn: 0 }), t = tile(q, art, Math.max(0.3, motif / 90)), k = checks(q, t, field(q, t)), own = sheet ? 1 : (motif / (motif + 3)) ** 2 * w * h / big / big, miss = t.lost * 2 + k.gaps + k.lines + Math.max(0, k.on / own - 0.5) * 2 + (t.lw < line ? 0.05 : 0); if (miss < low - 0.01) { low = miss; best = { lay, motif: sheet ? Math.round(motif * t.s * 10) / 10 : motif, line, gap: 3, turn: 0 }; } if (miss < 0.1) return ease(best, o, art); } }
  return ease(best, o, art);
}
// a full design pushes a lot of clay: make it shallower until it rolls easily, 0.5 mm at the least
function ease(q, o, art) { if (!q || o.style !== 'pressed') return q; const p = Object.assign({}, o, q), t = tile(p, art, Math.max(0.3, q.motif / 90)), k = checks(p, t, field(p, t)); if (k.effort === 'Firm') q.depth = Math.max(0.5, Math.floor(0.47 / k.push * o.depth * 20) / 20); return q; }
/* ---------- checks ---------- */
function checks(o, t, f) {
  const d = f.d, out = [], add = (lvl, m) => out.push({ lvl, m }), H = t.H; let on = 0, vol = 0; for (let k = 0; k < H.length; k++) { if (H[k] > 0.5) on++; vol += H[k]; } on /= H.length; vol = vol / H.length * o.depth;
  const push = o.style === 'pressed' ? vol : o.depth - vol, effort = push < 0.25 ? 'Light' : push < 0.5 ? 'Medium' : 'Firm';
  if (on < 0.002) add('bad', 'The pattern is empty.'); 
  const thinOf = inv => {      // share of the design (or the gaps) narrower than w
    const w = 0.5, r = w / 2, P = 8, nx = t.nx + 2 * P, ny = t.ny + 2 * P, M = new Uint8Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) M[j * nx + i] = (H[mod(j - P, t.ny) * t.nx + mod(i - P, t.nx)] > 0.5) !== inv ? 1 : 0;
    const p = (t.px + t.py) / 2, E = G.MouldCore.edt2(M.map(v => 1 - v), nx, ny), core = new Uint8Array(nx * ny); for (let k = 0; k < core.length; k++) core[k] = Math.sqrt(E[k]) * p > r ? 1 : 0; const E2 = G.MouldCore.edt2(core, nx, ny); let bad = 0, all = 0; for (let j = P; j < ny - P; j++) for (let i = P; i < nx - P; i++) { const k = j * nx + i; if (!M[k]) continue; all++; if (Math.sqrt(E2[k]) * p > r + p) bad++; } return all ? bad / all : 0; };
  if (f.cutOff) add('bad', o.src === 'text' ? 'The letters are taller than the pattern is wide. Make the pattern wider or the letters smaller.' : 'The design is bigger than the pattern is wide, so it would be cut off. Make the pattern wider or the design smaller.');
  else if (o.src === 'art' && t.cell.my && o.motif * t.s > o.W) add('warn', 'The design is bigger than the pattern is wide, so its top and bottom are cut off.');
  const real = o.src === 'pat' ? o.size * t.s : o.motif * t.s, unit = o.src === 'pat' ? '%' : 'mm', asked = o.src === 'pat' ? o.size : o.motif, off = Math.abs(t.s - 1);
  if (o.src !== 'text' && off > 0.15) add('warn', `It comes out at ${real.toFixed(o.src === 'pat' ? 0 : 1)} ${unit}, not ${asked} ${unit}, so that whole repeats fit round this roller. Another size or roller gets closer.`);
  if (t.both) add('warn', 'This drawing has raised and lowered parts, so the whole background is pushed down too. It takes more force.');
  if (o.src === 'text' && t.s < 0.9) add('warn', `The words are longer than one turn, so letters shrink to ${(o.motif * t.s).toFixed(1)} mm. Use a wider roller or fewer words.`);
  if (!t.soft && on > 0.98) add('bad', 'The lines are so thick that they fill everything. Make them thinner or the pattern bigger.');
  else if (!t.soft && on > 0.7) add('warn', 'The lines run together into one patch. Make the design bigger or the lines thinner.');
  const lines = thinOf(false), gaps = thinOf(true);
  if (t.lost > 0.35) add('bad', 'This design has too much fine detail for this size, so it would press as an empty frame. Make it bigger, or tap Best fit.');
  else if (t.lw && t.lw < o.line - 0.04) add('info', `Lines come out ${t.lw.toFixed(1)} mm wide, not ${o.line.toFixed(1)}, so they stay apart`);
  if (!t.soft && lines > 0.04) add('warn', `${Math.round(lines * 100)}% of the design is under 0.5 mm wide. Fine lines fade in clay. Make lines thicker or the pattern bigger.`);
  if (!t.soft && gaps > 0.04) add('warn', `${Math.round(gaps * 100)}% of the gaps are under 0.5 mm. They may fill or clog. Use thinner lines or a bigger pattern.`);
  if (o.rail > 0 && o.style === 'pressed' && o.rail - o.depth <= 0) add('bad', 'The pattern is deeper than the rails, so it would roll on the table. Use thicker rails or less depth.');
  else if (o.rail > 0 && o.style === 'pressed' && o.rail - o.depth < 1) add('warn', `Only ${(o.rail - o.depth).toFixed(1)} mm clay is left under the pattern. Use thicker rails or less depth.`);
  if (effort === 'Firm') add('warn', o.style === 'pressed' ? 'This pushes a lot of clay down. Less depth or thinner lines rolls easier.' : 'Raised designs push the whole background down. "Pressed in" or less depth rolls easier.');
  if (d.bore < 6) add('bad', 'Roller too thin for a hollow middle. Make it wider.');
  if (o.hold === 'grips') { const g = gripDims(o); if (g.tip + TH.L > PLATE.z) add('bad', `The grip rod is ${Math.round(g.tip + TH.L)} mm tall, over the ${PLATE.z} mm limit. Make the roller shorter or use no grips.`); if (g.jr < TH.r + TH.e + 1.8 + 1.5) add('bad', 'Roller too thin for grips. Make it wider or use no grips.'); }
  if (d.L > PLATE.z) add('bad', 'Roller is taller than the printer.'); if (2 * d.Rmax > PLATE.h) add('bad', 'Roller is wider than the plate.');
  return { list: out.filter(c => c.lvl !== 'info'), notes: out.filter(c => c.lvl === 'info').map(c => c.m), lines, gaps, effort, push, on, real, unit, off, repeats: t.n, tw: t.tw, th: t.th, C: f.C };
}
for (const p of PATS) if (['dots', 'basket', 'blossom', 'fern', 'stars'].includes(p.k)) p.fixed = true;      // drawn at set widths: no line width to choose
// saved settings may be old or damaged: keep only what the screen could have made
const LIM = { size: [50, 250], motif: [6, 80], gap: [0, 20], turn: [-180, 180], line: [0.5, 4], depth: [0.3, 2], W: [20, 100], D: [24, 80], rail: [0, 8], fit: [0.15, 0.6], wall: [2, 5], draft: [10, 45], seed: [1, 9999] };
const ONE = { src: ['pat', 'art', 'text', 'own'], style: ['pressed', 'raised'], edge: ['flat', 'round'], lay: ['half', 'grid', 'flip', 'all'], hold: ['grips', 'bare'], pat: PATS.map(p => p.k), face: ['plain', 'round', 'slant'], cut: ['', 'V6', 'ear'] };
function tidy(s) {
  const q = Object.assign({}, DEF, { own: [], text: '', face: 'plain', cut: '' }); if (!s || typeof s !== 'object') return q;
  for (const k of Object.keys(q)) { const v = s[k]; if (LIM[k]) { if (Number.isFinite(v)) q[k] = clamp(v, LIM[k][0], LIM[k][1]); } else if (ONE[k]) { if (ONE[k].includes(v)) q[k] = v; } else if (k === 'text') { if (typeof v === 'string') q.text = v.slice(0, 40); } }
  if (Array.isArray(s.own)) q.own = s.own.filter(a => a && Array.isArray(a.p)).map(a => ({ w: Number.isFinite(a.w) ? clamp(a.w, 0.2, 5) : 1, p: a.p.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(p => [clamp(p[0], -3, 4), clamp(p[1], -3, 4)]) })).filter(a => a.p.length);
  if (typeof s.id === 'string') q.id = s.id; if (s.mould && typeof s.mould === 'object' && s.mould.state) q.mould = JSON.parse(JSON.stringify(s.mould)); return q;
}
G.MouldRollerCore = { tidy, LIM, DEF, PATS, PLATE, BAND, TH, PLAY, layout, suggest, tile, field, dims, gripDims, rollerMesh, rollerPart, grip, rail, build, fitTest, strip, shade, scene, checks, solid, flat, joinMesh, setPlate };
})(typeof window !== 'undefined' ? window : globalThis);
