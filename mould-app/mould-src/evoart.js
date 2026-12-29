// Evolving a drawing. A drawing is a height map with no formula, so Evolve bends the picture itself: the shape moves,
// zoom, slide, turn, thicker or thinner, raised or cut, and joining it with another design. While you explore, a state
// keeps the untouched drawing (st.art) and the changes (st.moves, st.rotate_deg, st.fx). bake() turns that into a new
// plain drawing with thin spots mended, and the rest of the app never sees fx. No DOM.
// fx: { zoom, dx, dy (parts of the face), flip, thick (mm), mix: { a, b, k, t } }
(function (G) {
  const P = () => G.MouldPenCore, MV = () => G.MouldMoves, VIEW = () => G.MouldEvoView, RAD = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, rd = (v, d) => { const k = 10 ** (d === undefined ? 3 : d); return Math.round(v * k) / k; };
  const up = (a, b, x) => clamp((x - a) / (b - a), 0, 1), pick = (a, rnd) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))], int = (a, b, rnd) => a + Math.floor(rnd() * (b - a + 1)), sgn = rnd => rnd() < 0.5 ? -1 : 1;
  const INK = 0.12;                                                // height that counts as drawn
  const drawn = st => !!(st && st.art && st.art.data), on = st => drawn(st) && !!st.fx;
  const portrait = st => drawn(st) && /^portrait/.test(String(st.art.id));
  const mvs = st => Array.isArray(st.moves) ? st.moves : [];
  const PIC = ['text', 'params', 'domain', 'layers', 'mix_zoom', 'rotate_deg', 'moves', 'baked', 'depth1', 'style', 'line_mm', 'fill_pct', 'mirror', 'off_x', 'off_y'];
  // any state -> one Evolve can work on. A saved drawing may carry old moves or a turn that the app never showed
  function start(st) { return !drawn(st) || st.fx ? st : Object.assign({}, st, { fx: st.style === 'carved' ? { flip: 1 } : {}, style: 'raised', moves: [], rotate_deg: 0, layers: [], baked: null }); }

  // ---------------------------------------------------------------- names for caches
  function hash(s) { let a = 7, b = 11; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 31 + c) >>> 0; b = (b * 131 + c) >>> 0; } return a.toString(36) + b.toString(36); }
  const ids = new Map();
  function artId(art) { const k = art.id + '|' + art.data.length + '|' + art.data.slice(-24); let v = ids.get(k); if (!v) { v = 'd' + hash(art.data + art.w + 'x' + art.h + JSON.stringify(art.on || 0)); if (ids.size > 400) ids.clear(); ids.set(k, v); } return v; }
  const lean1 = s => s ? (drawn(s) ? key(s) : JSON.stringify(PIC.map(k => s[k]))) : 0;
  const fxKey = f => { if (!f) return 0; const o = [rd(f.zoom || 1), rd(f.dx || 0), rd(f.dy || 0), f.flip ? 1 : 0, rd((+f.thick || 0) / 0.08, 1), f.mix ? [f.mix.k, rd(f.mix.t), lean1(f.mix.a), lean1(f.mix.b)] : 0], x = tuneKey(f); if (x) o.push(x); return o.concat(decoKey(f.deco), f.land ? [['land', landKey(f.land)]] : []); };
  const TUNES = ['inside', 'edge', 'even', 'tall', 'wide'], TURNS = ['lr', 'ud', 'half'];      // Tune's own changes: numbers with 0 = as drawn, and choices
  const tuneKey = f => { const o = {}; let any = 0; for (const k of TUNES) { const v = rd(+f[k] || 0, 2); if (v) { o[k] = v; any = 1; } } for (const k of TURNS) if (f[k]) { o[k] = f[k]; any = 1; } return any ? o : 0; };
  function key(st) { return JSON.stringify([artId(st.art), mvs(st), rd(+st.rotate_deg || 0, 1), fxKey(st.fx)]); }
  const cellsOf = t => Math.round((+t || 0) / 0.08);              // thickness goes in steps of one cell

  // ---------------------------------------------------------------- height maps on the drawing's own grid
  function frame(art) {      // middle and radius of the face, mm
    if ((art.on || {}).ptype !== 'ear6') return { cx: 0, cy: -1.5, R: 12.6 };
    const a = art.w * art.px / 2, b = art.h * art.px / 2; return { cx: art.x0 + a, cy: art.y1 - b, R: Math.sqrt(Math.max(1, a - 0.8) * Math.max(1, b - 0.8)) };
  }
  const grids = new Map(), LRU = 14;
  function keep(k, make) { let v = grids.get(k); if (v) { grids.delete(k); grids.set(k, v); return v; } v = make(); grids.set(k, v); while (grids.size > LRU) grids.delete(grids.keys().next().value); return v; }
  function read(g) {      // grid -> height at (x, y) mm. A smooth curve through the cells (quadratic spline), so edges stay clean when enlarged
    const { V, w, h, px, x0, y1 } = g, ip = 1 / px, ax = -x0 * ip, ay = y1 * ip; return (x, y) => {
      const fx = x * ip + ax, fy = ay - y * ip, i = Math.floor(fx), j = Math.floor(fy); if (!(i >= 1 && j >= 1 && i < w - 1 && j < h - 1)) return 0;
      const u = fx - i, v = fy - j, a = 0.5 * (1 - u) * (1 - u), c = 0.5 * u * u, b = 1 - a - c, d = 0.5 * (1 - v) * (1 - v), f = 0.5 * v * v, k = j * w + i, p = k - w, q = k + w;
      return ((V[p - 1] * a + V[p] * b + V[p + 1] * c) * d + (V[k - 1] * a + V[k] * b + V[k + 1] * c) * (1 - d - f) + (V[q - 1] * a + V[q] * b + V[q + 1] * c) * f) / 60; };
  }
  function fillGrid(like, f) { const { w, h, px, x0, y1 } = like, V = new Int8Array(w * h); for (let j = 0, k = 0; j < h; j++) { const y = y1 - (j + 0.5) * px; for (let i = 0; i < w; i++, k++) V[k] = Math.round(60 * clamp(f(x0 + (i + 0.5) * px, y), -1, 1)); } return { V, w, h, px, x0, y1 }; }
  // the same with each cell averaged over its middle and corners, so bends, seams and shrunk lines keep soft edges
  function fillSoft(like, f) {
    const { w, h, px, x0, y1 } = like, N = w * h, V = new Int8Array(N), A = new Float32Array(N), C = new Float32Array((w + 1) * (h + 1)).fill(9), at = (i, j) => { const k = j * (w + 1) + i; return C[k] < 9 ? C[k] : C[k] = f(x0 + i * px, y1 - j * px); };
    for (let j = 0, k = 0; j < h; j++) { const y = y1 - (j + 0.5) * px; for (let i = 0; i < w; i++, k++) A[k] = f(x0 + (i + 0.5) * px, y); }
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { let v = A[k]; if ((i && Math.abs(A[k - 1] - v) > 0.03) || (i < w - 1 && Math.abs(A[k + 1] - v) > 0.03) || (j && Math.abs(A[k - w] - v) > 0.03) || (j < h - 1 && Math.abs(A[k + w] - v) > 0.03)) v = 0.5 * v + 0.125 * (at(i, j) + at(i + 1, j) + at(i, j + 1) + at(i + 1, j + 1)); V[k] = Math.round(60 * clamp(v, -1, 1)); }
    return { V, w, h, px, x0, y1 };
  }
  // one cell more: every cell takes the highest of its neighbours (4 or 8). Taking turns makes a round brush
  function step1(A, B, w, h, all, span) {      // span: first and last cell to do in each row
    B.set(A); for (let j = 1; j < h - 1; j++) for (let k = j * w + (span ? span[2 * j] : 1), e = j * w + (span ? span[2 * j + 1] : w - 1); k < e; k++) { let v = A[k], q = A[k - 1]; if (q > v) v = q; q = A[k + 1]; if (q > v) v = q; q = A[k - w]; if (q > v) v = q; q = A[k + w]; if (q > v) v = q;
      if (all) { q = A[k - w - 1]; if (q > v) v = q; q = A[k - w + 1]; if (q > v) v = q; q = A[k + w - 1]; if (q > v) v = q; q = A[k + w + 1]; if (q > v) v = q; } B[k] = v; } return B;
  }
  const sq = i => Math.round(0.414 * i) > Math.round(0.414 * (i - 1));
  function dil(A, w, h, r, span) {      // highest within r cells; r may be a fraction
    const n = Math.floor(r + 1e-6), f = r - n; let a = Float32Array.from(A), b = new Float32Array(a.length); for (let i = 1; i <= n; i++) { step1(a, b, w, h, sq(i), span); const t = a; a = b; b = t; }
    if (f > 0.01) { step1(a, b, w, h, sq(n + 1), span); for (let k = 0; k < a.length; k++) a[k] += (b[k] - a[k]) * f; } return a;
  }
  const neg = A => { for (let k = 0; k < A.length; k++) A[k] = -A[k]; return A; }, ero = (A, w, h, r, span) => neg(dil(neg(Float32Array.from(A)), w, h, r, span));
  function blur(A, w, h, r, n) {      // box blur of 2r+1 cells, n times
    r = Math.round(r); if (r < 1) return A; let a = A, b = new Float32Array(A.length); const m = 1 / (2 * r + 1);
    for (let t = 0; t < (n || 2); t++) for (const [st, len, cnt, nx] of [[1, w, h, w], [w, h, w, 1]]) { for (let c = 0; c < cnt; c++) { const o = c * nx, z = len - 1; let s = 0; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, z) * st]; for (let i = 0; i < len; i++) { b[o + i * st] = s * m; s += a[o + Math.min(z, i + r + 1) * st] - a[o + Math.max(0, i - r) * st]; } } const q = a === A ? new Float32Array(A.length) : a; a = b; b = q; } return a;
  }
  // where a space between two lines has its middle, spread to the least a press can fill: thicker lines stop there
  function gaps(g) {
    const { V, w, h, px } = g, T = INK * 60, S = new Uint8Array(w * h), M = new Float32Array(w * h); for (let k = 0; k < S.length; k++) S[k] = Math.abs(V[k]) > T ? 1 : 0; if (!G.V5B || !G.V5B.edt || !S.includes(1)) return M;
    const { D, I } = G.V5B.edt(S, w, h), lo = 0.8 / px; for (let j = 1; j < h - 1; j++) for (let k = j * w + 1, e = k + w - 2; k < e; k++) { const d = D[k]; if (!d || d > 16) continue; const a = I[k], x = a % w, y = (a / w) | 0; for (const q of [k + 1, k + w]) { const b = I[q], u = b % w - x, v = ((b / w) | 0) - y; if (u * u + v * v > Math.max(lo * lo, 3 * d * d)) M[k] = 1; } }
    const Q = blur(dil(M, w, h, 4.5), w, h, 2, 2); for (let k = 0; k < Q.length; k++) Q[k] = 0.9 * up(0.35, 0.8, Q[k]); return Q;      // short spurs fade out, long gaps stay
  }
  const parts = V => { const p = new Float32Array(V.length), m = new Float32Array(V.length); let any = false; for (let k = 0; k < V.length; k++) if (V[k] > 0) p[k] = V[k]; else if (V[k] < 0) { m[k] = -V[k]; any = true; } return [p, any ? m : null]; };
  const both = (p, m) => { if (m) for (let k = 0; k < p.length; k++) if (m[k]) p[k] -= m[k] * Math.max(0, 1 - p[k] / 20); return p; };      // raised wins over pressed, with a soft border
  // thicker lines grow until only a gap is left. Finer ones shrink, but a line that would vanish stays as it is
  function swell(g, mm, gapOf) {
    const { V, w, h, px } = g, r = Math.abs(mm) / px, M = mm > 0 ? gapOf() : null;
    const one = A => { if (!A) return null; if (mm > 0) { const B = dil(A, w, h, r); for (let k = 0; k < B.length; k++) if (B[k] > A[k]) B[k] = Math.max(A[k], B[k] * (1 - Math.min(1, M[k]))); return B; }
      const B = ero(A, w, h, r), O = dil(B, w, h, r + 1); for (let k = 0; k < B.length; k++) { const a = A[k]; if (a > 0) B[k] = lerp(B[k], a, up(0.45, 0.85, 1 - O[k] / a)); } return B; };
    const [p, m] = parts(V); const Q = both(one(p), one(m)), S = blur(Q, w, h, 1, 1), t = Math.min(0.7, r); for (let k = 0; k < Q.length; k++) Q[k] = lerp(Q[k], S[k], t); return Object.assign({}, g, { V: Q });
  }
  // the inside of closed shapes. v < 0: fades to the outside line alone. v > 0: a low solid ground behind the lines
  function insides(g) {
    const { V, w, h, px } = g, N = w * h, ink = new Float32Array(N); for (let k = 0; k < N; k++) ink[k] = Math.abs(V[k]) > 15 ? 1 : 0; const W = ero(dil(ink, w, h, 2), w, h, 2), out = new Uint8Array(N), q = new Int32Array(N); let a = 0, b = 1; out[0] = 1;
    while (a < b) { const k = q[a++], i = k % w; for (const n of [i ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) if (n >= 0 && n < N && !out[n] && !W[n]) { out[n] = 1; q[b++] = n; } }
    const F = new Float32Array(N); for (let k = 0; k < N; k++) F[k] = out[k] ? 0 : 1; const e = 0.8 / px, B = ero(F, w, h, e); return { F: blur(F, w, h, 1, 1), B: blur(B, w, h, 1, 2) };      // F: everything inside the outline, B: the same without the outline itself
  }
  function inside(g, v, of) {
    const { F, B } = of(), Q = new Float32Array(g.V.length); for (let k = 0; k < Q.length; k++) { const o = g.V[k]; if (v > 0) { const f = 32 * v * F[k]; Q[k] = o >= 0 ? Math.max(o, f) : lerp(o, f, Math.min(1, v) * F[k]); } else { const rim = Math.max(0, F[k] - B[k]); Q[k] = lerp(o, Math.max(o, 60 * rim), Math.min(1, -2 * v) * F[k]) * (1 + v * B[k]); } } return Object.assign({}, g, { V: Q });
  }
  // softer: rounded all over, as tall as before. crisper: steep sides and a flat top
  const tops = new WeakMap();
  function edges(g, v) {
    const { V, w, h } = g, N = V.length, Q = new Float32Array(N);
    if (v > 0) { const one = (A, i) => { if (!A) return null; const r = 1 + 3 * v, n = Math.floor(r), f = r - n, a = blur(A, w, h, n, 2), b = f > 0.01 ? blur(A, w, h, n + 1, 2) : a, S = new Float32Array(N), t = Math.min(1, 4 * v); for (let k = 0; k < N; k++) S[k] = lerp(A[k], a[k] + (b[k] - a[k]) * f, t); let mem = tops.get(V); if (!mem) tops.set(V, mem = []); const T0 = mem[i] || (mem[i] = blur(dil(A, w, h, 5), w, h, 2, 1)), T1 = blur(dil(S, w, h, 5), w, h, 2, 1); for (let k = 0; k < N; k++) S[k] = Math.min(60, S[k] * clamp(T0[k] / (T1[k] + 1), 1, 2)); return S; }; const [p, m] = parts(V); return Object.assign({}, g, { V: both(one(p, 0), one(m, 1)) }); }
    const hi = dil(V, w, h, 3), lo = ero(V, w, h, 3), c = -v; for (let k = 0; k < N; k++) { const d = hi[k] - lo[k]; if (d < 1) { Q[k] = V[k]; continue; } let t = clamp((V[k] - lo[k]) / d, 0, 1); t = clamp((t - 0.5) * 2.6 + 0.5, 0, 1); t = t * t * (3 - 2 * t); Q[k] = lerp(V[k], lo[k] + d * t, c * Math.min(1, d / 12)); } return Object.assign({}, g, { V: Q });
  }
  function level(g, v) {      // faint parts come up to the height of the rest
    const { V, w, h } = g, A = new Float32Array(V.length), Q = new Float32Array(V.length); for (let k = 0; k < A.length; k++) A[k] = Math.abs(V[k]); const T = blur(dil(A, w, h, 5), w, h, 3, 2); for (let k = 0; k < A.length; k++) { const t = T[k]; Q[k] = clamp(V[k] * lerp(1, clamp(54 / Math.max(t, 1), 1, 6), v * up(5, 14, t)), -60, 60); } return Object.assign({}, g, { V: Q });
  }
  function tallness(g, v) { const Q = new Float32Array(g.V.length); for (let k = 0; k < Q.length; k++) { const o = g.V[k]; Q[k] = v < 0 ? o * (1 + v) : o + v * o * (1 - Math.abs(o) / 60); } return Object.assign({}, g, { V: Q }); }
  function room(g, mm) {      // 1 where a cell is within mm of something drawn
    const { V, w, h, px } = g, r = Math.round(mm / px), T = INK * 60, M = new Uint8Array(w * h), O = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) O.push(y * w + x);
    const ink = k => Math.abs(V[k]) > T; for (let j = r; j < h - r; j++) for (let i = r; i < w - r; i++) { const k = j * w + i; if (!ink(k)) continue; M[k] = 1; if (ink(k - 1) && ink(k + 1) && ink(k - w) && ink(k + w)) continue; for (const o of O) M[k + o] = 1; } return M;
  }
  // a partner (drawing or formula) as heights on this grid
  function raster(s, art) {
    return keep('r' + [art.w, art.h, JSON.stringify(art.on || 0), lean1(s)].join('|'), () => {
      if (drawn(s)) { const f = live(s), A = frame(art), B = frame(s.art), k = B.R / A.R, own = Math.abs(k - 1) < 0.02 && Math.abs(A.cx - B.cx) + Math.abs(A.cy - B.cy) < 0.05; return fillGrid(art, own ? f : (x, y) => f((x - A.cx) * k + B.cx, (y - A.cy) * k + B.cy)); }
      const p = VIEW().field(Object.assign({}, s, art.on, { art: null, fx: null, style: 'raised' }), 420), w = p ? p.w : 0; if (!p) return fillGrid(art, () => 0);
      return fillGrid(art, (x, y) => { const fx = (x - p.x0) / p.mm, fy = (p.y0 - y) / p.mm, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= w - 1 || j >= w - 1) return 0; const u = fx - i, v = fy - j, k = j * w + i; const q = (p.rel[k] * (1 - u) + p.rel[k + 1] * u) * (1 - v) + (p.rel[k + w] * (1 - u) + p.rel[k + w + 1] * u) * v; return q < 0.04 ? 0 : q; });
    });
  }
  const CUT = 0.6, GAPMM = 0.7;
  // two designs in one. t: how much of b. Every way keeps a gap between the two that a press can fill
  function joinGrid(m, art) {
    if (JOIN[m.k]) return JOIN[m.k](m, art, clamp(+m.t || 0, 0, 1));
    const A = raster(m.a, art), B = raster(m.b, art), F = frame(art), t = clamp(+m.t || 0, 0, 1), a = read(A), b = read(B), g = GAPMM / 2;
    if (m.k === 'cut' || m.k === 'low') { const N = keep('n' + JSON.stringify(art.on || 0) + lean1(m.a), () => ({ V: room(A, GAPMM) })).V, z = m.k === 'cut' ? -CUT * clamp(0.35 + t, 0, 1) : lerp(0.25, 1, t), V = new Int8Array(A.V.length); for (let k = 0; k < V.length; k++) V[k] = N[k] ? A.V[k] : Math.round(z * Math.abs(B.V[k])); return Object.assign({}, A, { V }); }
    if (m.k === 'mid') { const r = lerp(0.36, 0.88, t) * F.R, z = F.R * 0.97 / (r - g); return fillGrid(art, (x, y) => { const q = Math.hypot(x - F.cx, y - F.cy); return q < r - g ? b((x - F.cx) * z + F.cx, (y - F.cy) * z + F.cy) : q > r + g ? a(x, y) : 0; }); }
    const c = m.k === 'side' ? 1 : m.k === 'top' ? 0 : 0.79, s = m.k === 'side' ? 0 : m.k === 'top' ? -1 : -0.61, e = lerp(1.05, -1.05, t) * F.R;      // a straight border that sweeps across
    return fillGrid(art, (x, y) => { const d = (x - F.cx) * c + (y - F.cy) * s - e; return d < -g ? a(x, y) : d > g ? b(x, y) : 0; });
  }
  // --- newer ways to join. m.a is t = 0, m.b is t = 1. The old kinds above stay as they are for saved mixes
  const hyp = (x, y) => Math.sqrt(x * x + y * y);
  const held = new Map(); function hold(k, make) { let v = held.get(k); if (v) held.delete(k); else v = make(); held.set(k, v); if (held.size > 26) held.delete(held.keys().next().value); return v; }      // what both designs need at every step of the slider
  const ras = (s, art) => hold('r' + [art.w, art.h, JSON.stringify(art.on || 0), lean1(s)].join('|'), () => raster(s, art));
  function far(M, w, h, px) {      // mm from every cell to the nearest marked one
    const D = new Float32Array(w * h), BIG = 1e6; for (let i = 0; i < w; i++) { let d = BIG; for (let j = 0, k = i; j < h; j++, k += w) { d = M[k] ? 0 : d + 1; D[k] = d; } d = BIG; for (let j = h - 1, k = j * w + i; j >= 0; j--, k -= w) { d = M[k] ? 0 : d + 1; if (d < D[k]) D[k] = d; } }
    const v = new Int32Array(w), z = new Float64Array(w + 1), f = new Float64Array(w); for (let j = 0; j < h; j++) { const o = j * w; let n = -1; for (let q = 0; q < w; q++) { const e = Math.min(D[o + q], 3000), g = e * e; f[q] = g; let s = -Infinity; while (n >= 0) { const p = v[n]; s = (g + q * q - f[p] - p * p) / (2 * (q - p)); if (s > z[n]) break; n--; } if (n < 0) s = -Infinity; n++; v[n] = q; z[n] = s; z[n + 1] = Infinity; } n = 0; for (let q = 0; q < w; q++) { while (z[n + 1] < q) n++; const e = q - v[n]; D[o + q] = Math.sqrt(e * e + f[v[n]]) * px; } }
    return D;
  }
  function pieces(w, h, is) {      // connected parts: L = number of the part per cell (0 none), S = cells in each
    const L = new Int32Array(w * h), S = [0], Q = new Int32Array(w * h); for (let k0 = 0; k0 < L.length; k0++) { if (L[k0] || !is(k0)) continue; const id = S.length; let n = 0, e = 0; Q[e++] = k0; L[k0] = id; while (n < e) { const k = Q[n++], i = k % w; if (i > 0 && !L[k - 1] && is(k - 1)) { L[k - 1] = id; Q[e++] = k - 1; } if (i < w - 1 && !L[k + 1] && is(k + 1)) { L[k + 1] = id; Q[e++] = k + 1; } if (k >= w && !L[k - w] && is(k - w)) { L[k - w] = id; Q[e++] = k - w; } if (k < L.length - w && !L[k + w] && is(k + w)) { L[k + w] = id; Q[e++] = k + w; } } S.push(e); }
    return { L, S };
  }
  // what is solid in a picture: its lines, the areas they close in, and how far every cell is from them
  function shape(s, art) {
    return hold('s' + JSON.stringify(art.on || 0) + art.w + lean1(s), () => {
      const g = ras(s, art), { V, w, h, px } = g, F = frame(art), face = Math.PI * F.R * F.R / px / px, line = new Uint8Array(w * h), solid = new Uint8Array(w * h), hole = new Uint8Array(w * h); for (let k = 0; k < V.length; k++) if (Math.abs(V[k]) > 28) line[k] = 1;
      const b = pieces(w, h, k => !line[k]), rim = b.L[0] || 0, big = 6 / px / px; let shut = 0, sum = 0; for (let k = 0; k < V.length; k++) { const q = b.L[k], n = b.S[q]; if (q && q !== rim && n < face * 0.3) { solid[k] = 1; sum++; if (n > big) { hole[k] = 1; shut++; } } else if (Math.abs(V[k]) > INK * 60) { solid[k] = 1; sum++; } }
      if (sum > face * 0.6) for (let k = 0; k < V.length; k++) solid[k] = Math.abs(V[k]) > INK * 60 ? 1 : 0;
      return { w, h, px, x0: g.x0, y1: g.y1, hole, shut: shut / face, D: far(solid, w, h, px) };
    });
  }
  const readF = (g, D) => { const { w, h, px, x0, y1 } = g; return (x, y) => { const i = Math.round((x - x0) / px - 0.5), j = Math.round((y1 - y) / px - 0.5); return i >= 0 && j >= 0 && i < w && j < h ? D[j * w + i] : 99; }; };
  // a partner's heights. A formula's picture has the plain band in it: mirror the pattern over it, so it can be moved about
  function pure(s, art) {
    const g = ras(s, art), o = art.on || {}; if (drawn(s) || o.ptype === 'ear6' || o.top === 'full') return g;      // the band starts at y = 10.8, soft over 1.2 mm
    return hold('p' + JSON.stringify(o) + art.w + lean1(s), () => { const { w, h, px, y1 } = g, V = g.V.slice(), n = Math.ceil((y1 - 10.1) / px); for (let j = 0; j < n; j++) { const q = Math.min(h - 1, 2 * n - j); V.copyWithin(j * w, q * w, q * w + w); } return Object.assign({}, g, { V }); });
  }
  const bolder = (s, art, n) => n ? hold('b' + n + JSON.stringify(art.on || 0) + art.w + lean1(s), () => swell(pure(s, art), n * 0.08, () => gaps(pure(s, art)))) : pure(s, art);
  const fat = z => z > 0.9 ? 0 : z > 0.72 ? 1 : z > 0.55 ? 2 : 3;      // a design made smaller gets its lines back
  // a design made smaller and moved: z size, (x, y) where its middle goes, in parts of the face
  function placed(s, art, z, x, y) { const F = frame(art), f = read(bolder(s, art, fat(z))), cx = F.cx + x * F.R, cy = F.cy + y * F.R; return (u, v) => f((u - cx) / z + F.cx, (v - cy) / z + F.cy); }
  function middle(s, art) { return hold('c' + JSON.stringify(art.on || 0) + art.w + lean1(s), () => { const g = ras(s, art), F = frame(art), { V, w, h, px } = g; let a = 1e9, b = -1, c = 1e9, d = -1; for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) if (Math.abs(V[k]) > 20) { if (i < a) a = i; if (i > b) b = i; if (j < c) c = j; if (j > d) d = j; } return b < 0 ? [0, 0] : [(g.x0 + (a + b + 1) / 2 * px - F.cx) / F.R, (g.y1 - (c + d + 1) / 2 * px - F.cy) / F.R]; }); }
  // the same, but a pattern stays full size (it fills any space), and a drawing goes by its real middle, as far as c (0 to 1) says
  function face(s, art, z, x, y, c) { if (!drawn(s)) return read(ras(s, art)); const q = c ? middle(s, art) : [0, 0]; return placed(s, art, z, x - q[0] * z * (c || 0), y - q[1] * z * (c || 0)); }
  // each cell goes to one design: d < 0 is a, d > 0 is b, with a raised line between. Bits the line would cut off too short are left out
  function split(art, a, b, d, o) {
    const e = 0.42, px2 = art.px / 2, { w, h, px, x0, y1 } = art, V = new Int8Array(w * h), W = new Uint8Array(w * h), cut = new Uint8Array(w * h);
    for (let j = 0, k = 0; j < h; j++) { const y = y1 - (j + 0.5) * px; for (let i = 0; i < w; i++, k++) { const x = x0 + (i + 0.5) * px, q = d(x, y); const u = clamp((e + px2 - Math.abs(q)) / art.px, 0, 1); if (u) W[k] = Math.round(60 * u); if (u === 1) continue; const v = q < 0 ? a(x, y) : b(x, y); V[k] = Math.round(60 * clamp(v, -1, 1)); if (V[k] && Math.abs(q) < e + 0.14) cut[k] = 1; } }
    const { L, S } = pieces(w, h, k => Math.abs(V[k]) > 7), hit = new Uint8Array(S.length); for (let k = 0; k < V.length; k++) if (cut[k]) hit[L[k]] = 1; const least = ((o && o.least) || 3) / px / px; for (let k = 0; k < V.length; k++) { const q = L[k]; if (q && hit[q] && S[q] < least) V[k] = 0; if (W[k] > Math.abs(V[k])) V[k] = W[k]; }
    return { V, w, h, px, x0, y1 };
  }
  function back(m, art, t, up1) {
    const S = shape(m.a, art), F = frame(art), z = lerp(1, 0.46, t), f = placed(m.a, art, z, 0, 0), D = readF(S, S.D), b = face(m.b, art, lerp(1.2, 1, up(0.5, 1, t)), 0, 0), gap = lerp(2.6, up1 ? (drawn(m.b) ? 1.15 : 0.95) : 0.8, up(0, 0.35, t)), H = up1 ? lerp(0.4, 0.85, up(0.4, 1, t)) : -0.65;
    return split(art, f, (x, y) => H * Math.abs(b(x, y)), (x, y) => z * D((x - F.cx) / z + F.cx, (y - F.cy) / z + F.cy) < gap ? -9 : 9, { least: 8 });
  }
  function slice(s, art, wd) {      // the slice of a drawing with the most in its outer part, for mirroring round the rim
    return hold('w' + rd(wd) + JSON.stringify(art.on || 0) + art.w + lean1(s), () => { const f = read(ras(s, art)), F = frame(art), N = 72, L = []; for (let i = 0; i < N; i++) { let n = 0; const w = i / N * 2 * Math.PI; for (let q = 0.46; q < 0.95; q += 0.03) if (Math.abs(f(F.cx + q * F.R * Math.cos(w), F.cy + q * F.R * Math.sin(w))) > INK) n += q; L.push(n); } let b = 0, bn = -1; const k = Math.max(1, Math.round(wd / (2 * Math.PI) * N)); for (let i = 0; i < N; i++) { let n = 0; for (let j = 0; j < k; j++) n += L[(i + j) % N]; if (n > bn) { bn = n; b = i; } } return b / N * 2 * Math.PI; });
  }
  const JOIN = {
    // b behind a: a in front, whole, with a clear edge round it. b comes in from the rim, then a gets smaller
    behind: (m, art, t) => back(m, art, t, 1),
    press: (m, art, t) => back(m, art, t, 0),
    // b only inside the closed shapes of a
    fill(m, art, t) { const S = shape(m.a, art), F = frame(art), z = lerp(1, 1.7, up(0.5, 1, t)), f = placed(m.a, art, z, 0, 0), O = readF(S, S.hole), b = read(ras(m.b, art)), H = lerp(0.5, 0.95, up(0, 0.5, t));
      return split(art, f, (x, y) => H * b(x, y), (x, y) => { const u = (x - F.cx) / z + F.cx, v = (y - F.cy) / z + F.cy; return O(u, v) && O(u, v) < 9 ? 9 : -9; }, {}); },
    // a raised S line with a design on each side, each moved over into its own part
    yin(m, art, t) { const F = frame(art), k = lerp(-1.05, 1.05, t), half = q => { const w = (q + 1) / 2, z = clamp(w * 1.32, 0.56, 1); return { z, c: up(1, 0.7, z), x: (1 - w) }; }, A = half(-k), B = half(k), e = 0.36 * (1 - k * k), y = 0.62 * e, a = face(m.a, art, A.z, -A.x * 0.72, y, A.c), b = face(m.b, art, B.z, B.x * 0.72, -y, B.c);
      return split(art, a, b, (x, y) => { const u = (x - F.cx) / F.R, v = (y - F.cy) / F.R; return (u + k - e * Math.sin(v * 2.8)) * F.R / hyp(1, e * 2.8 * Math.cos(v * 2.8)); }); },
    horizon(m, art, t) { const F = frame(art), k = lerp(-1.05, 1.05, t), half = q => { const w = (q + 1) / 2, z = clamp(w * 1.2, 0.56, 1); return { z, c: up(1, 0.7, z), x: (1 - w) }; }, A = half(-k), B = half(k), a = face(m.a, art, A.z, 0, A.x * 0.86, A.c), b = face(m.b, art, B.z, 0, -B.x * 0.84, B.c);
      return split(art, a, b, (x, y) => { const u = (x - F.cx) / F.R, v = (y - F.cy) / F.R; return (k * 0.95 - v + 0.07 * Math.sin(u * 5)) * F.R / hyp(1, 0.35 * Math.cos(u * 5)); }); },
    // b whole in a round frame that starts small at the lower right and grows
    badge(m, art, t) { const F = frame(art), r = t < 0.55 ? lerp(0.36, 0.62, t / 0.55) : lerp(0.62, 1.12, (t - 0.55) / 0.45), q = Math.max(0, 0.95 - r), cx = F.cx + 0.68 * q * F.R, cy = F.cy - 0.68 * q * F.R, e = up(0, 0.55, t), a = face(m.a, art, lerp(1, 0.78, e), -0.2 * e, 0.24 * e), b = placed(m.b, art, clamp(r * 0.92, drawn(m.b) ? 0 : 0.7, 1), (cx - F.cx) / F.R, (cy - F.cy) / F.R);
      return split(art, a, b, (x, y) => r * F.R - hyp(x - cx, y - cy)); },
    // a in a round frame in the middle, b mirrored round the rim
    rim(m, art, t) { const F = frame(art), r = lerp(0.96, 0.4, t ** 0.7), a = placed(m.a, art, Math.max(r * 0.94, drawn(m.a) ? 0 : 0.7), 0, 0), b0 = read(ras(m.b, art)), n = 6, wd = Math.PI / n, w0 = drawn(m.b) ? slice(m.b, art, wd) : 0, b = !drawn(m.b) ? b0 : (x, y) => { const X = x - F.cx, Y = y - F.cy, q = hyp(X, Y); let w = Math.atan2(Y, X) - Math.PI / 2; w = Math.abs(w - 2 * wd * Math.round(w / (2 * wd))) + w0; return b0(F.cx + q * Math.cos(w), F.cy + q * Math.sin(w)); };
      return split(art, a, b, (x, y) => hyp(x - F.cx, y - F.cy) - r * F.R); },
  };
  function base(st) {      // the picture before it is bent
    const f = st.fx || {}, m = f.mix, id = artId(st.art), raw = () => keep('a' + id, () => ({ V: P().cells(st.art), w: st.art.w, h: st.art.h, px: st.art.px, x0: st.art.x0, y1: st.art.y1 }));
    let k = m ? 'm' + id + JSON.stringify([m.k, rd(m.t), lean1(m.a), lean1(m.b)]) : 'a' + id, g = m ? () => keep(k0, () => joinGrid(m, st.art)) : raw; const k0 = k, first = g;
    const then = (name, v, f2) => { if (!v) return; const prev = g; k += '|' + name + v; const at = k; g = () => keep(at, () => f2(prev(), v)); };
    then('i', rd(+f.inside || 0, 2), (q, v) => inside(q, v, () => keep('I' + k0, () => insides(first())))); const kt = k, pre = g; then('t', rd((+f.thick || 0) / 0.08, 1) * 0.08, (q, v) => swell(q, v, () => keep('G' + kt, () => gaps(pre()))));
    then('e', rd(+f.edge || 0, 2), edges); then('l', rd(+f.even || 0, 2), level); then('h', rd(+f.tall || 0, 2), tallness); return g();
  }
  function live0(st) {      // height at (x, y) mm with every change on
    const src = read(base(st)), f = st.fx || {}, L = mvs(st), F = frame(st.art), back = L.length ? MV().back(L) : null, a = (+st.rotate_deg || 0) * RAD, c = Math.cos(a), s = Math.sin(a), z = F.R / clamp(+f.zoom || 1, 0.2, 6), g = f.flip ? -1 : 1, dx = (+f.dx || 0) * F.R, dy = (+f.dy || 0) * F.R, w0 = clamp(+f.wide || 0, -0.5, 0.5), wx = Math.exp(0.5 * Math.abs(w0) - w0), wy = Math.exp(0.5 * Math.abs(w0) + w0), hf = +f.half || 0, lr = f.lr ? -1 : 1, ud = f.ud ? -1 : 1, land = f.land ? landAt(f.land) : null;
    return (x, y) => { let u = (x - F.cx) / F.R, v = (y - F.cy) / F.R, q = 0; if (hf) { if (hf === 1) u = -Math.abs(u); else if (hf === 2) u = Math.abs(u); else if (hf === 3) v = Math.abs(v); else v = -Math.abs(v); } u *= lr * wx; v *= ud * wy; const u1 = c * u + s * v; v = c * v - s * u; u = u1; if (land) { const p = land(u, v); if (!p) return 0; if (p.length > 2) return p[2]; u = p[0]; v = p[1]; } if (back) { const p = back(u, v); u = p[0]; v = p[1]; q = p[2] || 0; }
      const h = g * src(u * z - dx + F.cx, v * z - dy + F.cy); return q > Math.abs(h) ? q : h; };
  }
  // ---- what goes round and over the finished picture (fx.deco): flop (left and right swapped), fold { a, s, o } one clean mirror,
  // lay (several whole copies), edge (a frame, the picture is fitted inside), back (a quiet pattern behind, with a calm gap)
  const DK = ['flop', 'fold', 'lay', 'edge', 'back'], decoKey = d => { const o = d ? DK.filter(k => d[k]).map(k => [k, d[k].k ? [d[k].k, rd(+d[k].t || 0), rd(+d[k].h || 0)] : k === 'fold' ? [rd(d.fold.a), d.fold.s, rd(d.fold.o)] : d[k]]) : []; return o.length ? [o] : []; };
  const shapes = new Map(), CELL = 0.3;
  // a rough look at a picture: which cells have ink, and the circle it sits in
  function rough(k, f, F) {
    let v = shapes.get(k); if (v) { shapes.delete(k); shapes.set(k, v); return v; } const h = Math.ceil(F.R * 1.12 / CELL), n = 2 * h + 1, I = new Uint8Array(n * n); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, c = 0;
    for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) { const x = (i - h) * CELL, y = (h - j) * CELL; if (Math.hypot(x, y) > F.R * 1.12 || Math.abs(f(x + F.cx, y + F.cy)) <= INK) continue; I[q] = 1; c++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!c) { x0 = y0 = -F.R; x1 = y1 = F.R; } const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let r = 0; if (c) for (let q = 0; q < I.length; q++) if (I[q]) r = Math.max(r, Math.hypot((q % n - h) * CELL - cx, (h - (q / n | 0)) * CELL - cy)); v = { I, n, h, cx, cy, r: Math.max(r + 0.3, F.R * 0.3), wide: x1 - x0, tall: y1 - y0, ink: c }; shapes.set(k, v); while (shapes.size > 24) shapes.delete(shapes.keys().next().value); return v;
  }
  function away(M, n) {      // cells -> distance in mm to the nearest marked cell
    const D = new Float32Array(n * n), a = CELL, b = CELL * 1.4142; for (let q = 0; q < D.length; q++) D[q] = M[q] ? 0 : 99;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const q = j * n + i; D[q] = Math.min(D[q], D[q - 1] + a, D[q - n] + a, D[q - n - 1] + b, D[q - n + 1] + b); }
    for (let j = n - 2; j > 0; j--) for (let i = n - 2; i > 0; i--) { const q = j * n + i; D[q] = Math.min(D[q], D[q + 1] + a, D[q + n] + a, D[q + n + 1] + b, D[q + n - 1] + b); } return D;
  }
  function even(D, n) { for (let t = 0; t < 2; t++) { const O = D.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1, q = j * n + 1; i < n - 1; i++, q++) D[q] = (4 * O[q] + 2 * (O[q - 1] + O[q + 1] + O[q - n] + O[q + n]) + O[q - n - 1] + O[q - n + 1] + O[q + n - 1] + O[q + n + 1]) / 16; } return D; }
  const readAt = (D, n, h) => (x, y) => { const u = clamp(x / CELL + h, 0, n - 1.001), v = clamp(h - y / CELL, 0, n - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * n + i; return (D[k] * (1 - p) + D[k + 1] * p) * (1 - q) + (D[k + n] * (1 - p) + D[k + n + 1] * p) * q; };
  function calm(v) {      // where a pattern may go: outside the picture, off its lines, not in narrow corners. a: mm from the picture, b: mm from that room
    if (v.a) return v; const { I, n, h } = v, D = away(I, n), W = new Uint8Array(n * n), seen = new Uint8Array(n * n), T = 1.9; const free = q => D[q] > T;
    for (let q0 = 0; q0 < W.length; q0++) if (!seen[q0] && free(q0)) { const S = [q0]; let edge = 0; seen[q0] = 1; for (let i = 0; i < S.length; i++) { const q = S[i], x = q % n, y = q / n | 0; if (!x || !y || x === n - 1 || y === n - 1) { edge = 1; continue; } for (const e of [1, -1, n, -n]) if (!seen[q + e] && free(q + e)) { seen[q + e] = 1; S.push(q + e); } } if (edge && S.length > 90) for (const q of S) W[q] = 1; }
    v.a = readAt(even(D, n), n, h); v.b = readAt(even(away(W, n), n), n, h); return v;
  }
  const hump = (d, w) => { d = Math.abs(d) / w; return d >= 1 ? 0 : Math.sqrt(1 - d * d * d); }, near1 = (v, p) => v - p * Math.round(v / p), TAU = Math.PI * 2;
  // quiet patterns, mm from the middle of the face -> 0..1. v.a: distance to the picture
  const spots = (p, r, ok) => (x, y) => { const j = Math.round(y / (p * 0.866)); let b = 0; for (let e = -1; e <= 1; e++) { const o = ((j + e) & 1) * p / 2, cx = Math.round((x - o) / p) * p + o, cy = (j + e) * p * 0.866, q = r * (((Math.round(cx / p * 2) * 7 + (j + e) * 3) % 5 + 5) % 5 < 2 && ok.two ? 0.72 : 1), d = Math.hypot(x - cx, y - cy); if (d < q && ok(cx, cy, q)) b = Math.max(b, hump(d, q)); } return b; };
  const BACK = {
    dots: ['dots behind', v => { const ok = (x, y, r) => v.b(x, y) < 0.6 && v.a(x, y) > r + 0.75; ok.two = false; return spots(2.35, 0.62, ok); }, 1], rays: ['rays behind', () => (x, y) => { const r = Math.hypot(x, y), n = r > 6.2 ? 30 : 15, t = Math.atan2(x, y); return r < 2.4 ? 0 : hump(Math.sin(near1(t, TAU / n)) * r, 0.42) * (n > 15 ? up(6.2, 6.7, r) || (Math.abs(near1(t, TAU / 15)) < TAU / 60 ? 1 : 0) : 1); }],
    waves: ['waves behind', () => (x, y) => hump(near1(y + 0.5 * Math.sin(x * 1.25), 2.1) * 0.86, 0.44)], scales: ['scales behind', () => (x, y) => { const p = 3.6, q = 1.8; let j = Math.floor(y / q); for (let e = -1; e <= 1; e++) { const o = ((j + e) & 1) * p / 2, cx = Math.round((x - o) / p) * p + o, d = Math.hypot(x - cx, y - (j + e) * q); if (d <= p / 2 + 0.05 && y >= (j + e) * q - 0.01) return Math.max(hump(d - p / 2 + 0.36, 0.42), 0); } return 0; }],
    hatch: ['hatching behind', () => (x, y) => hump(near1((x + y) * 0.7071, 1.85), 0.42)], rings: ['rings behind', () => (x, y) => hump(near1(Math.hypot(x, y) - 1, 2.1), 0.44)], echo: ['ripples round it', v => (x, y) => { const d = v.a(x, y) - 1.35; return d < -0.6 ? 0 : hump(near1(d, 2.1), 0.5); }, 1], halo: ['outline round it', v => (x, y) => hump(v.a(x, y) - 1.35, 0.46), 1] };
  // frames: r mm from the middle, t the angle from the top. in: how much of the face is left for the picture
  const EDGE = {
    rope: ['rope frame', 0.83, (R, r, t) => { const c = R * 0.915, w = 0.95, n = Math.round(TAU * c / 1.95), q = near1(t * c + (r - c) * 0.9, TAU * c / n); return hump(r - c, w) * hump(q, 0.92); }], beads: ['bead frame', 0.84, (R, r, t) => { const c = R * 0.92, n = Math.round(TAU * c / 2.15), q = near1(t, TAU / n); return hump(Math.hypot(r * Math.cos(q) - c, r * Math.sin(q)), 0.74); }],
    lace: ['lace frame', 0.79, (R, r, t) => { const n = 18, c = R * 0.86, a = c * Math.sin(Math.PI / n), q = near1(t, TAU / n), x = r * Math.cos(q) - c * Math.cos(Math.PI / n), y = r * Math.sin(q), d = Math.hypot(x, y); return Math.max(x > -0.1 ? hump(d - a + 0.1, 0.42) : 0, hump(r - c + 0.35, 0.42)); }],
    leaves: ['leaf frame', 0.745, (R, r, t) => { const c = R * 0.88, n = 20; let b = hump(r - c, 0.4); const T = Math.abs(t); for (let e = -1; e <= 1; e++) { const q = (Math.round(T * n / TAU - 0.5) + e + 0.5) * TAU / n; if (q < 0.1 || q > Math.PI - 0.1) continue; for (const o of [-1, 1]) { const x = r * Math.sin(T - q), y = (r * Math.cos(T - q) - c) * o - 0.72, u = x * 0.8 - y * 0.6, w = x * 0.6 + y * 0.8, d = Math.hypot(u / 1.25, w / 0.55); if (d < 1) b = Math.max(b, Math.sqrt(1 - d * d * d)); } } return b; }],
    sun: ['sun frame', 0.75, (R, r, t) => { const n = 24, q = Math.abs(near1(t, TAU / n)) * r, a = R * 0.79, z = R * 0.965; return Math.max(hump(r - a, 0.42), r > a && r < z ? hump(q, 0.75 * (z - r) / (z - a) + 0.14) : 0); }], ring: ['ring frame', 0.86, (R, r) => hump(r - R * 0.92, 0.5)], double: ['double ring', 0.79, (R, r) => Math.max(hump(r - R * 0.93, 0.48), hump(r - R * 0.83, 0.42))] };
  const LAY = { pair: 'a pair', turn: 'head to tail', three: 'three of them' };
  function places(k, R, v) {      // whole copies: [middle x, y, room, turn, mirrored]
    const ring = (n, a0) => { const s = Math.sin(Math.PI / n), r = 0.97 * R * s / (1 + s); return Array.from({ length: n }, (_, i) => { const a = a0 + i * TAU / n; return [(R * 0.97 - r) * Math.sin(a), (R * 0.97 - r) * Math.cos(a), r, -a, 0]; }); };
    if (k === 'three') return ring(3, 0);
    const up1 = v.tall > v.wide * 1.05, a = (up1 ? v.wide : v.tall) / 2 + 0.5, b = (up1 ? v.tall : v.wide) / 2, z = Math.min(0.72, 0.97 * R / Math.hypot(2 * a, b * 0.8)), d = a * z, turn = k === 'turn'; return up1 ? [[-d, 0, z * v.r, 0, 0], [d, 0, z * v.r, turn ? Math.PI : 0, turn ? 0 : 1]] : [[0, d, z * v.r, 0, 0], [0, -d, z * v.r, turn ? Math.PI : 0, turn ? 0 : 1]];
  }
  function live(st) {
    const f0 = live0(st), d = (st.fx || {}).deco; if (!d || !decoKey(d).length) return f0; const F = frame(st.art), own = key(Object.assign({}, st, { fx: Object.assign({}, st.fx, { deco: 0 }) })), kOf = L => own + JSON.stringify(decoKey(L)); let f = f0;
    if (d.flop) { const g = f; f = (x, y) => g(2 * F.cx - x, y); }
    if (d.fold) { const g = f, a = d.fold.a * RAD, c = Math.cos(a), s = Math.sin(a), o = d.fold.o * F.R; f = (x, y) => { x -= F.cx; y -= F.cy; const u = x * c + y * s, w = y * c - x * s, q = d.fold.s * Math.abs(u) + o; return g(q * c - w * s + F.cx, q * s + w * c + F.cy); }; }
    if (d.lay) { const g = f, v = rough(kOf({ flop: d.flop, fold: d.fold }), f, F), L = places(d.lay, F.R, v).map(p => [p[0], p[1], v.r / p[2], Math.cos(p[3]), Math.sin(p[3]), p[4] ? -1 : 1, (p[2] + 0.4) ** 2]);
      f = (x, y) => { x -= F.cx; y -= F.cy; let b = 0; for (const p of L) { const u = x - p[0], w = y - p[1]; if (u * u + w * w > p[6]) continue; const h = g((u * p[3] + w * p[4]) * p[2] * p[5] + v.cx + F.cx, (w * p[3] - u * p[4]) * p[2] + v.cy + F.cy); if (Math.abs(h) > Math.abs(b)) b = h; } return b; }; }
    const E = EDGE[d.edge]; if (E) { const g = f, v = rough(kOf({ flop: d.flop, fold: d.fold, lay: d.lay }), f, F), S = F.R * ((st.art.on || {}).ptype === 'ear6' ? 1 : 0.94), z = Math.max(1, v.r / ((E[1] - 0.03) * S)), q = up(0.5, 0.95, v.r / S / E[1]), ri = E[1] * S; f = (x, y) => { x -= F.cx; y -= F.cy; const r = Math.hypot(x, y); return r > ri ? E[2](S, r, Math.atan2(x, y)) : g(x * z + v.cx * q + F.cx, y * z + v.cy * q + F.cy); }; }
    const B = d.back && BACK[d.back.k]; if (B) { const g = f, v = calm(rough(kOf({ flop: d.flop, fold: d.fold, lay: d.lay, edge: d.edge }), f, F)), p = B[1](v), h = +d.back.h || 0.6, own1 = d.back.k === 'halo'; f = (x, y) => { const q = g(x, y); if (Math.abs(q) > INK) return q; x -= F.cx; y -= F.cy; const m = d.back.k === 'dots' ? 1 : own1 ? up(1.5, 1.1, v.b(x, y)) : up(1.05, 0.75, v.b(x, y)); if (!m) return q; const w = h * m * p(x, y); return Math.abs(w) > Math.abs(q) ? w : q; }; }
    return f;
  }
  // how far it can slide with part of it still on the face, and the slides brought back inside that
  const slideRoom = st => rd(hasMv(st, 'sym') || (st.fx || {}).half ? 0.8 : Math.min(0.8, 0.75 / zoomOf(st)), 2);
  const slideIn = st => { const R = slideRoom(st), f = st.fx || {}, dx = clamp(+f.dx || 0, -R, R), dy = clamp(+f.dy || 0, -R, R); return dx === (f.dx || 0) && dy === (f.dy || 0) ? st : setFx(st, { dx, dy }); };
  const sample = st => ({ kind: 'drawing', lines: [], closed: [], surf: null, art: st.art, heightAt: live(st), warnings: [] });
  const untouched = st => { const f = st.fx || {}; return !mvs(st).length && !(+st.rotate_deg) && !f.mix && !rd((+f.thick || 0) / 0.08, 1) && !f.flip && Math.abs((f.zoom || 1) - 1) < 1e-3 && !f.dx && !f.dy && !tuneKey(f) && !decoKey(f.deco).length && !f.land; };
  const bakeId = (st, mend) => untouched(st) ? st.art.id : 'e' + hash(key(st) + (mend ? 'm' : ''));      // the same shape always gets the same name
  // ---------------------------------------------------------------- thin spots made fit to press, on the drawing's own cells
  const lands0 = new Map();
  function ground0(art) {      // the blank under the drawing: height without art, how much art shows, how deep it may cut
    const T = P().template(art.on || {}, G.V5B), k = T.key + '|' + art.w + 'x' + art.h; let o = lands0.get(k); if (o) return o; const { w, h } = art, N = w * h, z = art.px / P().PX; o = { base: new Float32Array(N), live: new Float32Array(N), cut: new Float32Array(N).fill(1), chk: new Uint8Array(N), gnd: T.ear ? -1 : 0, amax: T.amax };
    for (let j = 0, q = 0; j < h; j++) for (let i = 0; i < w; i++, q++) { const x = Math.min(T.w - 1, Math.floor((i + 0.5) * z)), y = Math.min(T.h - 1, Math.floor((j + 0.5) * z)), n = y * T.w + x; o.base[q] = T.base[n]; o.live[q] = T.live[n]; o.cut[q] = T.cut[n]; o.chk[q] = T.live[n] > 0.9 ? 1 : 0; }
    o.span = new Int32Array(2 * h); for (let j = 0; j < h; j++) { let a = w, b = -1; for (let y = Math.max(0, j - 12); y <= Math.min(h - 1, j + 12); y += 3) for (let i = 0; i < w; i++) if (o.live[y * w + i] > 0) { if (i < a) a = i; if (i > b) b = i; } if (b >= 0) { o.span[2 * j] = Math.max(1, a - 10); o.span[2 * j + 1] = Math.min(w - 1, b + 11); } }
    lands0.set(k, o); return o;
  }
  function fit(g, art, amp) {
    const B = ground0(art), { w, h } = g, N = w * h, { d, t: tol } = G.V5B.RELEASE, t = tol * 0.94, tc = tol * 0.84, r = Math.round(d / 2 / g.px - 0.3), a = Math.min(amp, B.amax || 1) / 60, v = Float32Array.from(g.V), Z = new Float32Array(N); let spots = 0, flat = false;      // flat: a last look without the rim, the way the drawing screen checks
    for (let i = 0; i < 9; i++) { const base = k => flat ? 0 : B.base[k];
      for (let k = 0; k < N; k++) Z[k] = base(k) + B.live[k] * a * (60 * B.gnd + Math.max(v[k], -60 * B.cut[k])); const O = dil(ero(Z, w, h, r, B.span), w, h, r, B.span), C = ero(dil(Z, w, h, r, B.span), w, h, r, B.span), hot = new Uint8Array(N); let n = 0;
      for (let k = 0; k < N; k++) if (B.chk[k]) { if (Z[k] - O[k] > t) { hot[k] = 1; n++; } else if (C[k] - Z[k] > t) { hot[k] = 2; n++; } }
      const big = n > 8 ? blobs(hot, w, h) : 0; if (!i || flat) spots = Math.max(spots, big); if (!big) { if (flat) break; flat = true; continue; }
      if (i < 4) {      // first the lines near a thin spot a little wider, all alike so none turns knobbly. Then those lines lower, evenly along their length
        const p = new Float32Array(N), m = new Float32Array(N), wide = i < 2 && !flat; let a1 = false, a2 = false; for (let k = 0; k < N; k++) { const o = v[k]; if (hot[k] === 1 && o > 0) { p[k] = wide ? 1 : clamp((Z[k] - O[k] - tc) / (B.live[k] * a * o + 0.01), 0, 0.8); a1 = true; } else if (hot[k] === 2 && o < 0) { m[k] = wide ? 1 : clamp((C[k] - Z[k] - tc) / (-B.live[k] * a * o + 0.01), 0, 0.8); a2 = true; } }
        if (a1 || a2) { const [A, M] = parts(v); for (const [X, m0, any] of [[A, p, a1], [M, m, a2]]) { if (!X || !any) continue; const W = wide ? blur(dil(m0, w, h, 11, B.span), w, h, 5, 2) : blur(dil(m0, w, h, 8, B.span), w, h, 4, 2), X1 = wide ? dil(X, w, h, 1.2, B.span) : null; for (let k = 0; k < N; k++) { const f = W[k]; if (f > 0) X[k] = wide ? lerp(X[k], X1[k], f) : X[k] * (1 - f); } } both(A, M); v.set(A); if (wide) continue; }
        for (let k = 0; k < N; k++) Z[k] = base(k) + B.live[k] * a * (60 * B.gnd + Math.max(v[k], -60 * B.cut[k])); }
      const D = new Float32Array(N); for (let k = 0; k < N; k++) { const l = B.live[k]; if (l < 0.3) continue; const z = clamp(Z[k], C[k] - tc, O[k] + tc); if (z !== Z[k]) D[k] = (clamp((z - base(k)) / (l * a) - 60 * B.gnd, -60, 60) - v[k]) * up(0.3, 0.8, l); }      // what is left: cut to the limit, with soft edges at first
      const E = i < 5 ? blur(D, w, h, 2, 2) : i < 7 ? blur(D, w, h, 1, 1) : D, q = i < 5 ? 1.7 : i < 7 ? 1.3 : 1; for (let k = 0; k < N; k++) if (E[k]) v[k] += q * E[k];
    }
    const V = new Int8Array(N); for (let k = 0; k < N; k++) V[k] = Math.round(v[k]); return { V: spots ? V : g.V, spots };
  }
  function blobs(M, w, h) { const seen = new Uint8Array(M.length); let n = 0; for (let k0 = 0; k0 < M.length; k0++) { if (!M[k0] || seen[k0]) continue; const L = [k0]; seen[k0] = 1; for (let i = 0; i < L.length; i++) for (const q of [L[i] - 1, L[i] + 1, L[i] - w, L[i] + w]) if (M[q] === M[k0] && !seen[q]) { seen[q] = 1; L.push(q); } if (L.length > 8) n++; } return n; }
  // changes -> a plain drawing. mend: thin spots made fit to press (the same check the drawing screen has)
  const baked = new Map();
  function bake(st, mend) {
    const done = art => { const o = Object.assign({}, st, { art, moves: [], rotate_deg: 0 }); delete o.fx; return o; }; if (untouched(st)) return done(st.art);
    const id = bakeId(st, mend), memo = id + '|' + (mend ? +st.amp_mm || 0.6 : 0), had = baked.get(memo); if (had) { const o = done(had.art); o.mended = had.spots; return o; } const g = fillSoft(st.art, live(st)); let spots = 0; if (mend && G.V5B && G.V5B.RELEASE) { const q = fit(g, st.art, +st.amp_mm || 0.6); g.V = q.V; spots = q.spots; }
    const art = { v: 1, id, w: g.w, h: g.h, px: g.px, x0: g.x0, y1: g.y1, on: st.art.on, data: P().encode(g.V, g.w, g.h) }, from = G.MouldMapCore && G.MouldMapCore.mapOf(st); if (from) art.map = from;      // the map's credit goes along
    if (baked.size > 7) baked.delete(baked.keys().next().value); baked.set(memo, { art, spots }); const o = done(art); o.mended = spots; return o;
  }
  // a state inside a mix: only what draws it. One that is a mix itself is made into a plain drawing first, so mixes never nest
  function part(s) { s = start(s); if (drawn(s)) { const q = s.fx.mix ? start(bake(s)) : s; return { art: q.art, moves: mvs(q), rotate_deg: +q.rotate_deg || 0, fx: q.fx }; } const o = {}; for (const k of PIC) if (s[k] !== undefined) o[k] = s[k]; return o; }
  function blank(st) { const T = P().template({ ptype: st.ptype, ear: st.ear, top: st.top }, G.V5B), k = P().PX / P().APX, w = Math.ceil(T.w * k), h = Math.ceil(T.h * k); return { v: 1, id: 'blank' + hash(JSON.stringify(T.st)), w, h, px: P().APX, x0: T.x0, y1: T.y1, on: T.st, data: P().encode(new Int8Array(w * h), w, h) }; }
  const fits = (art, st) => { const o = (art && art.on) || {}, ear = st.ptype === 'ear6'; return !!art && (o.ptype === 'ear6') === ear && (ear ? o.ear === st.ear : (o.top || 'band') === (st.top || 'band')); };      // drawn on the same kind of piece
  const mixed = (me, a, b, k, t) => { const art = fits(a.art, me) ? a.art : fits(b.art, me) ? b.art : blank(me); return Object.assign({}, me, { art, moves: [], rotate_deg: 0, layers: [], baked: null, style: 'raised', off_x: 0, off_y: 0, mirror: false, fx: { mix: { a, b, k, t: rd(t) } } }); };

  // ---------------------------------------------------------------- what can change: ops with fixed choices and one strength s
  const AMP = { twist: [8, 50], swirl: [14, 85], bulge: [0.08, 0.5], wave: [0.02, 0.12], ripple: [0.018, 0.075], petal: [0.04, 0.2], stretch: [0.05, 0.3] };
  const LIM = { twist: 90, swirl: 140, bulge: 0.65, wave: 0.16, ripple: 0.1, petal: 0.28, stretch: 0.42 }, W0 = { twist: 1.2, swirl: 1.2, bulge: 1, wave: 1, ripple: 0.7, petal: 0.35, stretch: 0.8 };
  const WORD = { twist: ['twisted', 'more twist', 'less twist'], swirl: ['swirled', 'more swirl', 'less swirl'], bulge: ['bigger middle', 'bigger middle', 'smaller middle'], wave: ['wavy', 'wavier', 'calmer waves'], ripple: ['rippled', 'more ripple', 'less ripple'], petal: ['lobed', 'deeper lobes', 'softer lobes'], stretch: ['stretched', 'more stretch', 'less stretch'] };
  const setFx = (st, o) => Object.assign({}, st, { fx: Object.assign({}, st.fx, o) }), setMv = (st, f) => Object.assign({}, st, { moves: MV().clean(f(mvs(st).slice())) }), hasMv = (st, k) => mvs(st).some(m => m.k === k);
  const RANK = { wave: 0, stretch: 0, sym: 1, petal: 2, bulge: 2, ripple: 2, twist: 3, swirl: 3, echo: 4, ring: 5 };
  const add = (st, m) => setMv(st, L => { let i = L.length; while (i > 0 && RANK[L[i - 1].k] > RANK[m.k]) i--; L.splice(i, 0, m); return L; });
  const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
  function fresh(k, rnd) { switch (k) { case 'wave': return { k, a: 0, f: int(1, 3, rnd), d: pick([0, 45, 90, 135], rnd), p: pick([0, 90], rnd) }; case 'ripple': return { k, a: 0, f: int(1, 3, rnd), p: pick([0, 90, 180], rnd) }; case 'petal': return { k, a: 0, n: int(3, 7, rnd), p: pick([0, 180], rnd) }; case 'stretch': return { k, a: 0, d: pick([0, 45, 90, 135], rnd) }; default: return { k, a: 0 }; } }
  // a signed amount; minus on waves means half a wave on, so it passes 0 without a jump
  const amt = (m, a) => { const o = Object.assign({}, m); a = clamp(a, -LIM[m.k], LIM[m.k]); if ((m.k === 'wave' || m.k === 'ripple' || m.k === 'petal') && a < 0) { o.a = -a; o.p = wrap((+m.p || 0) + 180); } else o.a = a; o.a = rd(o.a, m.k === 'twist' || m.k === 'swirl' ? 2 : 4); return o; };
  const zoomOf = st => (st.fx || {}).zoom || 1, thickOf = st => (st.fx || {}).thick || 0, room4 = st => mvs(st).length < 4;
  const small = st => (st.art.on || {}).ptype === 'ear6';      // an earring has no room for a frame or a fine pattern
  const decoOf = st => (st.fx || {}).deco || {}, setDeco = (o, d) => setFx(o, { deco: Object.assign({}, decoOf(o), d) });
  // ---- good mirrors: try many on a rough copy and keep the ones that catch real parts of the drawing
  function glance(st) { return rough(key(st) + 'g', live(st), frame(st.art)); }
  const inkAt = (v, x, y) => { const i = Math.round(x / CELL) + v.h, j = v.h - Math.round(y / CELL); return i >= 0 && j >= 0 && i < v.n && j < v.n ? v.I[j * v.n + i] : 0; };
  const RN = 21, RS = 1 / RN, RG = []; for (let j = -RN; j <= RN; j++) for (let i = -RN; i <= RN; i++) RG.push([i * RS, j * RS, Math.hypot(i, j) * RS, Math.atan2(j, i)]);
  function rateInk(f, n) {      // f(x, y, r, angle) -> ink on the finished face, unit circle. n: how often scraps repeat
    const w = 2 * RN + 1, M = new Uint8Array(w * w), B = [0, 0, 0, 0, 0], C = [0, 0, 0, 0, 0]; let ink = 0, all = 0, rim = 0, sx = 0, sy = 0; for (let k = 0; k < RG.length; k++) { const g = RG[k]; if (g[2] >= 1) continue; const b = Math.min(4, g[2] * 5 | 0); all++; C[b]++; if (f(g[0], g[1], g[2], g[3])) { M[k] = 1; ink++; B[b]++; sx += g[0]; sy += g[1]; if (g[2] > 0.93) rim++; } }
    if (!ink) return -9; let bits = 0, big = 0; for (let k0 = 0; k0 < M.length; k0++) if (M[k0] === 1) { const S = [k0]; M[k0] = 2; for (let i = 0; i < S.length; i++) { const k = S[i]; for (const d of [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1]) if (M[k + d] === 1) { M[k + d] = 2; S.push(k + d); } } if (S.length < 7) bits++; big = Math.max(big, S.length); }
    let cover = 0; for (let b = 0; b < 5; b++) cover += up(0.02, 0.12, B[b] / C[b]) * (b === 4 ? 0.6 : 1); const i = ink / all; return cover / 4.6 + 0.35 * up(0.08, 0.26, i) - 0.7 * up(0.48, 0.7, i) + 0.4 * Math.sqrt(big / ink) - 0.5 * Math.min(1.5, bits / n) - 1.2 * rim / ink - 0.8 * up(0.08, 0.35, Math.hypot(sx, sy) / ink);
  }
  function best3(L, rnd) { L.sort((a, b) => b.r - a.r); const q = L.filter(o => o.r > L[0].r - 0.25).slice(0, 3); return pick(q, rnd); }
  function facet(st, f, rnd, dir) {      // a mirror wheel: an inked spot of the drawing is slid under the slice
    const v = glance(st), F = frame(st.art), P0 = [], L = []; for (let q = 0; q < v.I.length; q++) if (v.I[q]) P0.push(q); if (!P0.length) return null; const has0 = mvs(st).length > 0, N = dir > 0 ? [5, 6, 8, 10] : dir < 0 ? [2, 3, 4] : [3, 4, 5, 5, 6, 6, 8];
    for (let t = 0; t < 16; t++) { const n = pick(N, rnd), m = rnd() < 0.85 ? 1 : 0, a = int(-11, 12, rnd) * 15, q = P0[Math.floor(rnd() * P0.length)], x = (q % v.n - v.h) * CELL / F.R, y = (v.h - (q / v.n | 0)) * CELL / F.R, r0 = lerp(0.3, 0.65, rnd()), go = t < 5 || has0 ? 0 : 1, dx = go * clamp(r0 * Math.cos(a * RAD) - x, -0.55, 0.55), dy = go * clamp(r0 * Math.sin(a * RAD) - y, -0.55, 0.55), h = Math.PI / (m ? 2 * n : n);
      L.push({ n, m, a, dx: rd(dx), dy: rd(dy), r: rateInk((x, y, r, g) => { g -= a * RAD; const i = Math.round(g / (2 * h)); g -= 2 * h * i; if (m && (i & 1)) g = -g; g += a * RAD; return inkAt(v, (r * Math.cos(g) - dx) * F.R, (r * Math.sin(g) - dy) * F.R); }, (m ? 2 : 1) * n) }); }
    return best3(L, rnd);
  }
  function halves(st, rnd) {      // one clean mirror, standing up or lying down like water, where it cuts something worth doubling
    const v = glance(st), F = frame(st.art), L = [], full = v.ink; let low = 1; for (let q = 0; q < v.I.length; q++) if (v.I[q]) low = Math.min(low, (v.h - (q / v.n | 0)) * CELL / F.R); for (const a of [0, 90]) for (const s of [1, -1]) for (let t = 0; t < 7; t++) { const o = a ? (t > 5 ? low - 0.03 : -0.5 + t * 0.1) : (t - 3) * 0.12; let axis = 0, far = 0, got = 0; if (a && s < 0) continue;
      for (let q = 0; q < v.I.length; q++) if (v.I[q]) { const x = (q % v.n - v.h) * CELL / F.R, y = (v.h - (q / v.n | 0)) * CELL / F.R, u = (a ? y : x) - o; if (Math.abs(u) < 0.03) axis++; if (u * s < 0) continue; got++; far = Math.max(far, Math.hypot(u, a ? x : y)); } if (got < 0.3 * full) continue;
      const z = Math.min(1.2, (a ? 0.88 : 0.93) / far); if (z < 0.64) continue; L.push({ a, s, o: rd(o * z), z: rd(z), r: rateInk((x, y) => { const u = (s * Math.abs(a ? y : x)) / z + o; return a ? inkAt(v, x / z * F.R, u * F.R) : inkAt(v, u * F.R, y / z * F.R); }, 2) + 0.5 * got / full - (a ? 1.6 * up(3, 12, axis) : 1.2 * up(5, 16, axis)) }); }
    const a = rnd() < 0.55 ? 0 : 90, Q = L.filter(o => o.a === a); return Q.length ? best3(Q, rnd) : L.length ? best3(L, rnd) : null;
  }
  // how hard the bends squeeze the lines (1 = not at all, 2 = half as wide) and how much of the drawing is still on the face
  function bent(st) {
    const L = mvs(st).filter(m => AMP[m.k]), src = read(base(st)), F = frame(st.art), g = MV().back(L), a = (+st.rotate_deg || 0) * RAD, c = Math.cos(a), s = Math.sin(a), f = st.fx || {}, z = 1 / (f.zoom || 1), E = 0.02, Q = []; let seen = 0;
    for (let y = -0.96; y < 1; y += 0.08) for (let x = -0.96; x < 1; x += 0.08) { if (x * x + y * y > 0.97) continue; const u = c * x + s * y, v = c * y - s * x, p = L.length ? g(u, v) : [u, v]; if (Math.abs(src((p[0] * z - (f.dx || 0)) * F.R + F.cx, (p[1] * z - (f.dy || 0)) * F.R + F.cy)) <= INK) continue; if (!L.length) { seen += z * z; continue; }
      const q = g(u + E, v), r = g(u, v + E), A = (q[0] - p[0]) / E, B = (r[0] - p[0]) / E, C = (q[1] - p[1]) / E, D = (r[1] - p[1]) / E, t = A * A + B * B + C * C + D * D, d = Math.abs(A * D - B * C); seen += d * z * z; Q.push(Math.sqrt((t + Math.sqrt(Math.max(0, t * t - 4 * d * d))) / 2)); }
    Q.sort((p, q) => p - q); return { squeeze: Q.length ? Q[Math.floor(Q.length * 0.8)] : 1, seen };
  }
  // dir: which way a lean asks for. Each op: g group, w(st, f) weight, mk -> { set(st, s), note(s), fix }
  const OPS = {
    'sym.kaleido': { g: 'sym', w: (st, f) => hasMv(st, 'sym') || !room4(st) ? 0 : 2.6 * up(0.42, 0.75, f), mk(st, f, rnd, dir) {
      const c = facet(st, f, rnd, dir); if (!c) return null; const n = c.n, m = { k: 'sym', n, m: c.m, a: c.a }, dx = c.dx, dy = c.dy;
      return { fix: true, set: o => { let q = add(o, m); if (decoOf(q).fold || decoOf(q).lay) q = setDeco(q, { fold: 0, lay: 0 }); return dx || dy ? setFx(q, { dx: rd((o.fx.dx || 0) + dx), dy: rd((o.fx.dy || 0) + dy) }) : q; }, note: () => n + (m.m ? ' mirror slices' : ' turned copies') }; } },
    'sym.fold': { g: 'sym', w: (st, f) => decoOf(st).fold ? 0.4 : hasMv(st, 'sym') || decoOf(st).lay ? 0 : 1.7 * up(0.15, 0.45, f), mk(st, f, rnd) { if (decoOf(st).fold) return { fix: true, set: o => setDeco(o, { fold: 0 }), note: () => 'mirror off' }; const c = halves(st, rnd); return c && { fix: true, set: o => setDeco(setFx(o, { zoom: rd(zoomOf(o) * c.z), thick: Math.max(thickOf(o), c.z < 0.72 ? 0.24 : c.z < 0.85 ? 0.08 : -1) }), { fold: { a: c.a, s: c.s, o: c.o } }), note: () => c.a ? 'water mirror' : 'mirrored' }; } },
    'sym.copies': { g: 'sym', w: (st, f) => decoOf(st).lay ? 0.5 : hasMv(st, 'sym') || hasMv(st, 'echo') || st.fx.mix || decoOf(st).back ? 0 : 1.1 * up(0.4, 0.65, f), mk(st, f, rnd) { if (decoOf(st).lay) return { fix: true, set: o => setDeco(o, { lay: 0 }), note: () => 'just one' }; const k = pick(small(st) ? ['pair', 'turn'] : ['pair', 'turn', 'three', 'three'], rnd); return { fix: true, set: o => setFx(setDeco(o, { lay: k }), { thick: Math.max(thickOf(o), 0.24) }), note: () => LAY[k] }; } },
    'sym.wedge': { g: 'sym', w: st => hasMv(st, 'sym') ? 2.2 : 0, mk(st, f, rnd) { const d = sgn(rnd) * lerp(4, 40, f); return { set: (o, s) => setMv(o, L => L.map(m => m.k === 'sym' ? Object.assign({}, m, { a: rd(wrap(+m.a + d * s), 2) }) : m)), note: () => 'other slice' }; } },
    'sym.ways': { g: 'sym', w: (st, f) => hasMv(st, 'sym') ? 1.8 * up(0.3, 0.6, f) : 0, mk(st, f, rnd, dir) {
      const n0 = mvs(st).find(m => m.k === 'sym').n; if (dir <= 0 && rnd() < 0.2 && f > 0.5) return { fix: true, set: o => setMv(o, L => L.filter(m => m.k !== 'sym')), note: () => 'mirrors off' };
      const n = clamp(n0 + (dir || sgn(rnd)) * int(1, f > 0.6 ? 3 : 1, rnd), 2, 12); return n === n0 ? null : { fix: true, set: o => setMv(o, L => L.map(m => m.k === 'sym' ? Object.assign({}, m, { n }) : m)), note: () => n + ' mirror slices' }; } },
    'zoom.zoom': { g: 'zoom', w: () => 1.1, mk(st, f, rnd, dir) { const z0 = zoomOf(st), d = (dir || (z0 > 1.6 ? -1 : z0 < 0.97 ? 1 : rnd() < 0.75 ? 1 : -1)) * lerp(0.05, 0.5, f); return { set: (o, s) => setFx(o, { zoom: rd(clamp(z0 * Math.exp(d * s), Math.min(z0, 0.75), Math.max(z0, hasMv(st, 'sym') ? 2.6 : 1.7))) }), note: () => d > 0 ? 'closer' : 'smaller' }; } },
    'zoom.shift': { g: 'zoom', w: (st, f) => hasMv(st, 'sym') || hasMv(st, 'echo') ? 1.8 : 0.3, mk(st, f, rnd) { const a = rnd() * 6.283, k = lerp(0.03, 0.35, f), sx = Math.cos(a) * k, sy = Math.sin(a) * k; return { set: (o, s) => setFx(o, { dx: rd(clamp((st.fx.dx || 0) + sx * s, -0.7, 0.7)), dy: rd(clamp((st.fx.dy || 0) + sy * s, -0.7, 0.7)) }), note: () => 'slid over' }; } },
    'zoom.turn': { g: 'zoom', w: (st, f) => 0.8 - 0.65 * f, mk(st, f, rnd) { const d = sgn(rnd) * lerp(3, 45, f); return { set: (o, s) => Object.assign({}, o, { rotate_deg: rd(wrap((+st.rotate_deg || 0) + clamp(d * s, -120, 120)), 1) }), note: s => Math.abs(d * s) < 25 ? 'turned a bit' : 'turned' }; } },
    'zoom.flop': { g: 'zoom', w: () => 0.45, mk(st) { const c = decoOf(st).flop; return { fix: true, set: o => setDeco(o, { flop: c ? 0 : 1 }), note: () => 'left and right swapped' }; } },
    'extras.edge': { g: 'extras', w: (st, f) => hasMv(st, 'ring') || small(st) ? 0 : 1.7 * up(0.2, 0.45, f), mk(st, f, rnd) { const c = decoOf(st).edge, k = pick(Object.keys(EDGE).filter(q => q !== c), rnd); if (small(st)) return null; if (c && rnd() < 0.3) return { fix: true, set: o => setDeco(o, { edge: 0 }), note: () => 'no frame' }; return { fix: true, set: o => setFx(setDeco(o, { edge: k }), { thick: Math.max(thickOf(o), EDGE[k][1] < 0.8 ? 0.16 : 0.08) }), note: () => EDGE[k][0] }; } },
    'extras.back': { g: 'extras', w: (st, f) => 2 * up(0.2, 0.5, f), mk(st, f, rnd) { const c = decoOf(st).back, k = pick((small(st) ? ['halo', 'echo'] : Object.keys(BACK)).filter(q => !c || q !== c.k), rnd), h = rnd() < 0.65 ? 0.6 : -0.6; if (c && rnd() < 0.3) return { fix: true, set: o => setDeco(o, { back: 0 }), note: () => 'plain behind' }; return { fix: true, set: o => setDeco(o, { back: { k, h: k === 'halo' ? 0.8 : h } }), note: () => BACK[k][0] }; } },
    'extras.ring': { g: 'extras', w: (st, f) => hasMv(st, 'ring') ? 0.6 : 0, mk(st, f, rnd) { if (hasMv(st, 'ring')) return { fix: true, set: o => setMv(o, L => L.filter(m => m.k !== 'ring')), note: () => 'no ring' }; return null; } },
    'extras.echo': { g: 'extras', w: (st, f) => hasMv(st, 'echo') ? 0.7 : room4(st) && hasMv(st, 'sym') ? 0.8 * up(0.45, 0.75, f) : 0, mk(st, f, rnd) { if (hasMv(st, 'echo')) return { fix: true, set: o => setMv(o, L => L.filter(m => m.k !== 'echo')), note: () => 'no copies inside' }; if (!hasMv(st, 'sym')) return null;      // it cuts a plain drawing to bits, on a mirror wheel it is pretty
      const m = { k: 'echo', n: 2, s: pick([0.5, 0.55, 0.6], rnd), a: pick([0, 15, 30, 45, 180], rnd) }; return { fix: true, set: o => add(o, m), note: () => 'copy inside' }; } },
    'extras.middle': { g: 'extras', w: (st, f) => st.fx.mix ? 0 : 0.8 * up(0.5, 0.85, f), mk(st, f, rnd, dir, ctx) { const b = ground(ctx, rnd); if (!b) return null; const a = part(st), L = ['press', 'press', 'behind', 'rim', 'rim']; try { if (shape(a, st.art).shut > 0.12) L.push('fill', 'fill'); } catch (e) {} const k = pick(L, rnd), t = { press: 0.36, behind: 0.42, rim: 0.4, fill: 0.5 }[k]; return { fix: true, first: true, set: () => mixed(st, a, b, k, t), note: () => ({ rim: 'pattern round it', fill: 'pattern in its shapes' })[k] || 'on a pattern' }; } },
    'line.width': { g: 'line', side: true, w: () => 0.9, mk(st, f, rnd, dir) { const v = thickOf(st), d = (dir || (v > 0.3 ? -1 : v < -0.05 ? 1 : rnd() < 0.7 ? 1 : -1)) * lerp(0.1, 0.4, f), to = s => rd(clamp(v + d * s, -0.24, Math.max(v, 0.5)), 2); return cellsOf(to(1)) === cellsOf(v) ? null : { set: (o, s) => setFx(o, { thick: to(s) }), note: () => d > 0 ? 'thicker' : 'finer' }; } },
    'line.style': { g: 'line', side: true, w: (st, f) => 0.5 * up(0.55, 0.9, f), mk(st, f, rnd, dir, ctx) { const c = !!st.fx.flip, d = decoOf(st), L = ctx.keep || [], more = !c && !small(st) && !d.edge && !d.back && !hasMv(st, 'ring') && !(L.has ? L.has('extras') : L.includes('extras')), k = more && (rnd() < 0.5 ? { edge: pick(['rope', 'beads', 'lace', 'sun'], rnd) } : { back: { k: pick(['dots', 'rays', 'scales', 'echo', 'halo'], rnd), h: 0.6 } }); return { fix: true, set: o => { const q = setFx(o, { flip: c ? 0 : 1 }); return k ? setDeco(q, k) : q; }, note: () => c ? 'raised again' : k ? 'pressed in, ' + (k.edge ? 'framed' : k.back.k === 'halo' ? 'outlined' : k.back.k === 'echo' ? 'ripples' : k.back.k) : 'pressed in' }; } },
    'flow.calm': { g: 'flow', w: () => 0, mk(st, f, rnd) { const L = mvs(st).filter(m => AMP[m.k]); if (!L.length) return null; const m0 = pick(L, rnd); return { set: (o, s) => setMv(o, Q => Q.map(m => m.k === m0.k ? amt(m0, m0.a * clamp(1 - 0.5 * s, 0, 1)) : m).filter(m => !AMP[m.k] || Math.abs(m.a) > 1e-3)), note: () => WORD[m0.k][2] }; } },
  };
  for (const k of Object.keys(AMP)) OPS['flow.' + k] = { g: 'flow', w: (st, f) => hasMv(st, k) ? 1.7 * W0[k] : room4(st) ? W0[k] * lerp(0.7, 1.1, f) : 0, mk(st, f, rnd, dir) {
    const m0 = mvs(st).find(m => m.k === k), A = lerp(AMP[k][0], AMP[k][1], f) * (0.7 + 0.6 * rnd());
    if (m0) { const v = +m0.a || 0, more = Math.abs(v) > 0.8 * LIM[k] ? -1 : dir || sgn(rnd), d = more * (v < 0 ? -1 : 1); return { set: (o, s) => setMv(o, L => L.map(m => m.k === k ? amt(m0, v + d * A * s) : m)), note: () => k === 'bulge' ? WORD[k][d > 0 ? 1 : 2] : WORD[k][more > 0 ? 1 : 2] }; }
    const m = fresh(k, rnd), d = k === 'bulge' && rnd() < 0.6 ? 1 : sgn(rnd); return { set: (o, s) => add(o, amt(m, d * A * s)), note: () => k === 'bulge' ? WORD[k][d > 0 ? 1 : 2] : (f < 0.25 ? 'a bit ' : '') + WORD[k][0] }; } };
  const SEEN = { 'extras.edge': 8.2, 'extras.back': 8.4, 'zoom.flop': 5.5, sym: 9, 'extras.middle': 10, 'extras.echo': 8, extras: 6, 'line.style': 7, flow: 5, 'sym.wedge': 5, 'zoom.zoom': 4, line: 3, 'zoom.shift': 3, zoom: 1 }, seen = k => SEEN[k] || SEEN[k.split('.')[0]];
  // leans that make sense on a drawing: op -> [weight, way it should go]
  const LEAN = {
    calmer: { 'sym.fold': [1.2, 0], 'zoom.zoom': [2, 1], 'flow.calm': [3, 0], 'sym.ways': [2, -1], 'flow.bulge': [0.8, 1], 'extras.ring': [0, 0] }, busier: { 'sym.kaleido': [2, 1], 'sym.ways': [2, 1], 'extras.echo': [1.5, 1], 'extras.middle': [0.5, 1], 'extras.back': [3, 1], 'extras.edge': [1.6, 1], 'sym.copies': [0.8, 1], 'extras.ring': [0, 0], 'zoom.zoom': [1, -1], 'flow.swirl': [0.6, 1] },
    bolder: { 'line.width': [4, 1], 'zoom.zoom': [1.6, 1] }, finer: { 'line.width': [3, -1], 'zoom.zoom': [2, -1] }, even: { 'sym.fold': [3, 0], 'extras.edge': [1, 0], 'sym.kaleido': [3, 0], 'sym.wedge': [1, 0], 'flow.calm': [1, 0], 'extras.ring': [0, 0] },
    flow: { 'flow.twist': [2, 1], 'flow.swirl': [2.4, 1], 'flow.wave': [1.6, 1], 'flow.ripple': [1, 1] }, more: { 'sym.copies': [2, 1], 'extras.back': [1, 1], 'sym.kaleido': [3, 1], 'sym.ways': [4, 1], 'extras.echo': [1, 1] }, fewer: { 'sym.ways': [4, -1], 'zoom.zoom': [2, 1], 'flow.calm': [0.6, 0] } };
  const GROUND = ['cos(9 x) + cos(9 y) = 1', 'sin(6 x) + sin(6 y) = 0', 'cos(9 sqrt(x^2 + y^2)) = 0', 'sin(9 y + 0.8 sin(7 x)) = 0', 'cos(12 atan2(y, x)) = 0', 'sin(8 x + 8 y) = 0'], UX = { x: [-1.6, 1.6], y: [-1.6, 1.6] };
  function ground(ctx, rnd) {      // an all-over pattern that presses well
    return { text: pick(GROUND, rnd), params: {}, domain: { implicit: UX }, layers: [], moves: [], line_mm: 0.9, style: 'raised', fill_pct: 92 };
  }

  // ---------------------------------------------------------------- Grow
  const target = far => { const f = clamp(+far || 0, 0, 1), mid = 0.07 + 0.46 * f + 0.17 * f * f; return { mid, lo: mid * lerp(0.66, 0.85, up(0.85, 1, f)), hi: f > 0.85 ? 1 : mid * 1.5 + 0.02 }; };
  const inkOf = p => p && isFinite(p.ink) ? p.ink : 0;
  function draw(st, f, ctx, used) {
    const rnd = ctx.rnd, lock = ctx.keep || [], T = LEAN[ctx.lean], taste = ctx.taste || {}, picks = [], n = 1 + (rnd() < 0.75 * up(0.12, 0.55, f) ? 1 : 0) + (rnd() < 0.6 * up(0.45, 1, f) ? 1 : 0);
    const W = Object.keys(OPS).filter(k => !(lock.has ? lock.has(OPS[k].g) : lock.includes(OPS[k].g))).map(k => [k, T ? (T[k] ? T[k][0] : 0.12 * OPS[k].w(st, f)) : OPS[k].w(st, f) * (taste[k] || 1)]).filter(q => q[1] > 0); if (!W.length) return null;
    for (let t = 0; t < 12 && picks.length < n; t++) {
      const main = W.some(([k]) => T ? T[k] : !OPS[k].side), L = W.filter(([k]) => !picks.some(p => p.key === k || (p.key.startsWith('sym.') && k.startsWith('sym.')) || (p.key.startsWith('extras.') && k.startsWith('extras.')) || (p.key === 'line.style' && k.startsWith('extras.')) || (k === 'line.style' && p.key.startsWith('extras.')) || (p.key === 'sym.copies' && /echo|middle/.test(k)) || (k === 'sym.copies' && /echo|middle/.test(p.key))) && !(main && !picks.length && (T ? !T[k] : OPS[k].side))).map(([k, w]) => [k, w / (1 + (OPS[k].g === 'flow' ? 1.4 : 3) * (used[k] || 0))]); if (!L.length) break;
      let r = rnd() * L.reduce((a, q) => a + q[1], 0), key = L[L.length - 1][0]; for (const [k, w] of L) if ((r -= w) <= 0) { key = k; break; }
      if (T && T[key] && (key === 'sym.ways' || key === 'sym.wedge') && !hasMv(st, 'sym') || (key === 'sym.kaleido' && hasMv(st, 'sym')) || (/kaleido|echo|flow\.(?!calm)/.test(key) && !room4(st) && !hasMv(st, key.split('.')[1]))) { W.splice(W.findIndex(q => q[0] === key), 1); if (!W.length) break; continue; }
      const o = OPS[key].mk(st, picks.length ? f * 0.6 : f, rnd, T && T[key] ? T[key][1] : 0, ctx); if (o) picks.push({ key, o }); else { W.splice(W.findIndex(q => q[0] === key), 1); if (!W.length) break; }
    }
    if (!picks.length) return null; const L = picks.slice().sort((a, b) => (b.o.first ? 1 : 0) - (a.o.first ? 1 : 0));
    return { ops: picks.map(p => p.key), tune: picks.some(p => !p.o.fix), low: f >= 0.25 && picks.some(p => /^flow\.(?!calm)/.test(p.key)) ? 0.6 : 0, free: picks.some(p => /^zoom\.(zoom|shift)|^sym\.|middle/.test(p.key)), at: s => L.reduce((o, p) => p.o.set(o, s), st), say: s => { const w = picks.slice().sort((a, b) => seen(b.key) - seen(a.key)).map(p => p.o.note(s)).filter((x, i, a) => a.indexOf(x) === i); return [w.length > 1 && (w[0] + ', ' + w[1]).length <= 20 ? w[0] + ', ' + w[1] : w[0], w.join(', ')]; } };
  }
  const tuneLerp = (a, b, t) => { const o = {}; for (const k of TUNES) if (a[k] || b[k]) o[k] = rd(lerp(+a[k] || 0, +b[k] || 0, t), 2); for (const k of TURNS) if (a[k] || b[k]) o[k] = (t < 0.5 ? a : b)[k] || 0; return o; };
  const lerpFx = (A, B, t, lerpMoves) => { const a = A.fx || {}, b = B.fx || {}, d = wrap((+B.rotate_deg || 0) - (+A.rotate_deg || 0)); return Object.assign({}, A, { rotate_deg: rd(wrap((+A.rotate_deg || 0) + d * t), 1), moves: MV().clean(lerpMoves(mvs(A), mvs(B), t)), fx: Object.assign({}, a, { zoom: rd(Math.exp(lerp(Math.log(a.zoom || 1), Math.log(b.zoom || 1), t))), dx: rd(lerp(a.dx || 0, b.dx || 0, t)), dy: rd(lerp(a.dy || 0, b.dy || 0, t)), thick: rd(lerp(a.thick || 0, b.thick || 0, t), 2), flip: (t < 0.5 ? a : b).flip ? 1 : 0, mix: (t < 0.5 ? a : b).mix, deco: (t < 0.5 ? a : b).deco }, tuneLerp(a, b, t), a.land || b.land ? { land: (t < 0.5 ? a : b).land } : {}) }); };
  // the last step carried on: what grew keeps growing
  function further(last, st) {
    if (!last || !drawn(last.from) || !drawn(last.to) || artId(last.from.art) !== artId(last.to.art)) return null; const { from, to } = last, P1 = [];
    for (const m of mvs(to)) if (AMP[m.k]) { const w = mvs(from).find(q => q.k === m.k), half = w && (m.k === 'wave' || m.k === 'ripple' || m.k === 'petal') && Math.abs(wrap((+w.p || 0) - (+m.p || 0))) > 90 ? -1 : 1, d = +m.a - (w ? +w.a * half : 0); if (Math.abs(d) > 1e-3 && Math.abs(m.a) < LIM[m.k] * 0.97) P1.push((o, s) => setMv(o, L => L.map(q => q.k === m.k ? amt(m, +m.a + d * s) : q))); }
    const a = from.fx || {}, b = to.fx || {}, r = wrap((+to.rotate_deg || 0) - (+from.rotate_deg || 0)); if (Math.abs(r) > 0.5) P1.push((o, s) => Object.assign({}, o, { rotate_deg: rd(wrap((+to.rotate_deg || 0) + r * s), 1) }));
    const z = (b.zoom || 1) / (a.zoom || 1); if (Math.abs(z - 1) > 0.01) P1.push((o, s) => setFx(o, { zoom: rd(clamp((b.zoom || 1) * z ** s, 0.55, Math.max(b.zoom || 1, hasMv(to, 'sym') ? 2.6 : 1.7))) })); if ((b.dx || 0) !== (a.dx || 0) || (b.dy || 0) !== (a.dy || 0)) P1.push((o, s) => setFx(o, { dx: rd(clamp((b.dx || 0) + ((b.dx || 0) - (a.dx || 0)) * s, -0.7, 0.7)), dy: rd(clamp((b.dy || 0) + ((b.dy || 0) - (a.dy || 0)) * s, -0.7, 0.7)) }));
    return P1.length ? { ops: ['flow.further'], tune: true, at: s => P1.reduce((o, f) => f(o, s), st), say: () => ['same way again', 'the last step, carried on'] } : null;
  }
  const waiter = ctx => ctx.tick || (typeof setTimeout === 'function' ? () => new Promise(r => setTimeout(r, 0)) : () => Promise.resolve());
  function toward(st, like, f, rnd, H) {      // borrows from a hearted one: its bends, or the picture itself
    if (!like || key2(like) === key2(st)) return null; const W = H.ways(st, like).filter(w => !/this one|A in/.test(w.name)); if (!W.length) return null; const w = pick(W, rnd), t0 = lerp(0.2, 0.55, f); if (w.lo > t0 + 0.2) return null; return { ops: w.ops, tune: w.hi - w.lo > 0.6, at: s => w.at(clamp(t0 * s, 0.05, 0.85)), say: () => ['like a liked one', 'leans to one you hearted'] };
  }
  const key2 = st => drawn(st) ? key(st) : JSON.stringify([st.text, st.params, st.domain, mvs(st), st.baked ? st.baked.id : 0]);
  // bends must not push the drawing off the face: it gets a little smaller instead
  function snug(o, c, b, b0, fixed) { const ok = st => !(hasMv(st, 'sym') || hasMv(st, 'echo') || decoOf(st).lay || decoOf(st).fold) && !st.fx.mix; if (fixed || c.free || !ok(o)) return o; for (let i = 0; i < 3 && b.seen < 0.9 * b0.seen; i++) { o = setFx(o, { zoom: rd(zoomOf(o) * 0.93) }); b = bent(o); } return o; }
  async function brood(st0, ctx0, n, onKid, alive, H) {
    const st = start(st0), ctx = Object.assign({ far: 0.4, rnd: Math.random, liked: [] }, ctx0), J = ctx.judge, rnd = ctx.rnd, f = clamp(+ctx.far || 0, 0, 1), band = target(f), out = [], names = [], used = {}, keys = new Set([key(st)]), tick = waiter(ctx), pic0 = J.pic(st), ink0 = inkOf(pic0), b0 = bent(st), noZoom = (ctx.keep || []).has ? ctx.keep.has('zoom') : (ctx.keep || []).includes('zoom'), top = Math.max(b0.squeeze * 1.15, lerp(1.4, 2.05, f)); if (!LEAN[ctx.lean]) ctx.lean = null; let total = 0;
    for (let i = 0; i < n; i++) {
      let best = null;
      for (let t = 0, tries = 0; t < 12 && tries < 16; t++) {
        await tick(); if (alive && !alive()) return out; const mid = clamp(band.mid * lerp(0.8, 1.2, rnd()), band.lo * 1.1, band.hi * 0.9); let c = null, how = 'new';
        if (!ctx.lean && !t) { if (i === 1 && n > 1 && ctx.last) { c = further(ctx.last, st); if (c) how = 'further'; } else if (i === 4 && ctx.liked && ctx.liked.length && f >= 0.35) { try { c = toward(st, pick(ctx.liked, rnd), f, rnd, H); } catch (e) {} if (c) how = 'toward'; } }
        c = c || draw(st, f, ctx, used); if (!c) { if (t > 3) break; continue; }
        let s = 1, lo = 0, hi = 0, k = null;
        for (let q = 0; q < 4; q++) { let o = null, p = null; try { o = c.at(s); const b = bent(o); const top1 = decoOf(o).lay ? 1.25 : Math.max(1.2, (hasMv(o, 'sym') ? Math.min(top, 1.6) : top) * Math.min(1, zoomOf(o) / 0.9)); if (c.tune && b.squeeze > top1 && q < 3) { hi = s; s = lo ? (lo + hi) / 2 : s * 0.62; continue; } o = snug(o, c, b, b0, noZoom); tries++; p = J.pic(o); if (p) p.over = Math.max(0, b.squeeze - top1); } catch (e) {} if (!p) { if (!c.tune) break; hi = s; s *= 0.4; continue; } const d = pic0 ? J.diff(pic0, p) : mid, miss = d < band.lo ? (band.lo - d) / band.lo : d > band.hi ? (d - band.hi) / band.hi : 0; if (!k || miss < k.miss) k = { st: o, s, d, miss, pic: p }; if (!miss || !c.tune) break;
          if (d < band.lo) { lo = s; s = hi ? (lo + hi) / 2 : s * clamp(mid / Math.max(d, 1e-3), 1.4, 4); if (s > 12) break; } else { hi = s; if (s <= (c.low || 0)) { k.miss *= 0.3; break; } s = Math.max(c.low || 0, lo ? (lo + hi) / 2 : s * clamp(mid / d, 0.12, 0.7)); } }
        if (!k || keys.has(key(k.st))) continue; const ink = inkOf(k.pic), bare = Math.max(0, Math.min(0.55 * ink0, 0.12) - ink) / (ink0 || 1), solid = Math.max(0, ink - Math.max(0.6, ink0 * 1.3));
        let near = 1; for (const q of out) near = Math.min(near, J.diff(q.pic, k.pic)); const need = Math.min(band.mid * 0.5, 0.3), g = J.grace ? J.grace(k.pic) : null, g0 = J.grace && pic0 ? J.grace(pic0) : null;
        const cost = Math.min(k.miss, 3) * (how === 'further' ? 0.2 : how === 'toward' ? 0.4 : 2) + (near < need && out.length ? 0.6 * (need - near) / need : 0) + bare * 6 + solid * 4 + (g && g0 ? Math.max(0, Math.min(0.5, g0.score) - g.score) * 0.8 : 0) + (k.d < 0.004 ? 2 : 0) + (k.pic.over || 0) * 1.5 + (k.pic.lost || 0);
        if (!best || cost < best.cost) best = Object.assign(k, { cost, how, c }); if (cost < 0.05 || (how !== 'new' && cost < 0.35) || (t > 1 && cost < 0.18) || (t > 4 && cost < 0.4)) break;
      }
      if (!best) continue; const [note, why] = best.c.say(best.s), more = why.split(', '), nm = !names.includes(note) ? note : more.find(w => !names.includes(w)) || (more.length > 1 && !names.includes(more.slice(0, 2).join(', ')) ? more.slice(0, 2).join(', ') : note); names.push(nm);
      const kid = { st: best.st, note: nm, why, ops: best.c.ops, how: best.how, d: rd(best.d) }; keys.add(key(best.st)); for (const o of kid.ops) used[o] = (used[o] || 0) + 1; out.push(Object.assign({ pic: best.pic }, kid)); if (onKid) onKid(out.length - 1, kid);
    }
    return out.map(k => { const o = Object.assign({}, k); delete o.pic; return o; });
  }

  // ---------------------------------------------------------------- Glide: things a finger can drag, in pairs that go well together
  // a mood is a set of pairs. '' takes from all over. Each thing: { g group, k key, name, cap [minus, plus], set(st, u), need free places for moves }
  const PAIRS = {
    bend: ['bow twist', 'swirl middle', 'lobes twist', 'sway stretch', 'bloom swirl', 'whirl bow', 'ripple twist', 'bow stretch', 'waves middle', 'swirl bow'],
    place: ['size turn', 'across updown', 'size across'], mirror: ['slice deep', 'slice size', 'slice swirl', 'slice bloom', 'slice twist'],
    lines: ['width turn', 'width sway', 'width middle', 'width bow', 'width twist'],
    '': ['twist size', 'swirl size', 'bow turn', 'bloom turn', 'lobes swirl', 'sway size', 'bow twist', 'whirl size', 'stretch turn', 'middle twist', 'width swirl'], sym: ['slice deep', 'slice swirl', 'slice size', 'slice bloom', 'deep twist'], mix: ['share size', 'share twist', 'share bow', 'share turn'] };
  const MOODS = [{ k: '', name: 'Any way' }, { k: 'bend', name: 'Bend', g: 'flow' }, { k: 'mirror', name: 'Mirror', g: 'sym' }, { k: 'place', name: 'Size and place', g: 'zoom' }, { k: 'lines', name: 'Lines', g: 'line' }];
  function genes(st, rnd, add1, still) {
    const f = st.fx, a = (+st.rotate_deg || 0) * RAD, c = Math.cos(a), s = Math.sin(a), z0 = zoomOf(st), has = k => mvs(st).find(m => m.k === k), of = o => o.fx || {};
    // a bend with some of its choices set. One that is there already goes on from where it is
    const bend = (o, k, m, u) => { if (Math.abs(u) < 1e-9) return o; const q = mvs(o).find(w => w.k === k); return q ? setMv(o, L => L.map(w => w.k === k ? amt(w, (+w.a || 0) + u) : w)) : add(o, amt(m, u)); };
    const one = (key, name, k, m, cap, w, wt) => { const m0 = has(k), v = m0 ? +m0.a || 0 : 0; add1('flow', name, w * (m0 ? 1.4 : 1), [Math.min(cap, LIM[k] + v), Math.min(cap, LIM[k] - v)], (o, u) => wt ? firm(bend(o, k, m, u), wt * (Math.abs(v + u) - Math.abs(v))) : bend(o, k, m, u), 'flow.' + k, key, m0 ? 0 : 1); };
    // lines keep their weight when the picture gets smaller or is squeezed
    const firm = (o, q) => q > 0.02 ? setFx(o, { thick: rd(clamp((+of(o).thick || 0) + q, -0.24, 0.72), 3) }) : o, way = pick([0, 90], rnd), n = pick([3, 4, 5, 5, 6, 6], rnd), half = pick([0, 180], rnd);
    one('twist', 'twist', 'twist', { k: 'twist', a: 0 }, 62, 1.2); one('swirl', 'swirl', 'swirl', { k: 'swirl', a: 0 }, 115, 1.2, 0.0011); one('middle', 'middle size', 'bulge', { k: 'bulge', a: 0 }, 0.62, 1);
    if (!has('wave')) { one('bow', 'bow', 'wave', { k: 'wave', a: 0, f: 1, d: way, p: 90 }, 0.17, 1.2); one('sway', 'sway', 'wave', { k: 'wave', a: 0, f: 1, d: way, p: 0 }, 0.17, 1); } else { one('bow', 'waves', 'wave', null, 0.12, 1); one('sway', 'waves', 'wave', null, 0.12, 1); }
    one('waves', 'waves', 'wave', { k: 'wave', a: 0, f: pick([2, 2.5, 3], rnd), d: pick([0, 90], rnd), p: 0 }, 0.075, 0.8); one('ripple', 'ripple', 'ripple', { k: 'ripple', a: 0, f: pick([2, 2.5], rnd), p: 0 }, 0.06, 0.6); one('lobes', 'lobes', 'petal', { k: 'petal', a: 0, n, p: half }, 0.2, 0.8);
    { const m0 = has('stretch'), v = m0 ? +m0.a : 0; add1('flow', 'stretch', 1, [Math.min(0.32, LIM.stretch + v), Math.min(0.32, LIM.stretch - v)], (o, u) => firm(bend(o, 'stretch', { k: 'stretch', a: 0, d: way }, u), (Math.abs(v + u) - Math.abs(v)) * 0.45), 'flow.stretch', 'stretch', m0 ? 0 : 1); }
    if (!has('petal') && !has('bulge')) add1('flow', 'bloom', 1.1, [1, 1], (o, u) => bend(bend(o, 'petal', { k: 'petal', a: 0, n, p: 0 }, u * 0.16), 'bulge', { k: 'bulge', a: 0 }, u * 0.4), 'flow.petal', 'bloom', 2);
    if (!has('twist') && !has('swirl')) add1('flow', 'whirl', 1.1, [1, 1], (o, u) => bend(bend(o, 'twist', { k: 'twist', a: 0 }, u * 50), 'swirl', { k: 'swirl', a: 0 }, -u * 105), 'flow.swirl', 'whirl', 2);
    add1('zoom', 'size', 1.2, [Math.max(0.01, Math.log(z0 / 0.55)), Math.max(0.01, Math.log(2.6 / z0))], (o, u) => { const z = clamp(zoomOf(o) * Math.exp(u), 0.5, 2.8); return firm(setFx(o, { zoom: rd(z, 4) }), 0.62 * (Math.max(1, 1 / z) - Math.max(1, 1 / z0))); }, 'zoom.zoom', 'size', 0);
    add1('zoom', 'turn', 0.8, [90, 90], (o, u) => Object.assign({}, o, { rotate_deg: rd(wrap((+o.rotate_deg || 0) + u), 2) }), 'zoom.turn', 'turn', 0);
    // the picture goes with the finger, also when it is turned or closer
    const go = (o, x, y) => setFx(o, { dx: rd(clamp((+of(o).dx || 0) + (c * x + s * y) / z0, -0.9, 0.9), 4), dy: rd(clamp((+of(o).dy || 0) + (c * y - s * x) / z0, -0.9, 0.9), 4) });
    add1('zoom', 'move sideways', 0.7, [0.4, 0.4], (o, u) => go(o, u, 0), 'zoom.shift', 'across', 0); add1('zoom', 'move up and down', 0.7, [0.4, 0.4], (o, u) => go(o, 0, u), 'zoom.shift', 'updown', 0);
    const S = has('sym'); if (S) { const b = (+S.a || 0) * RAD; add1('sym', 'mirror slice', 1.8, [300 / S.n, 300 / S.n], (o, u) => setMv(o, L => L.map(m => m.k === 'sym' ? Object.assign({}, m, { a: rd(wrap(+m.a + u), 2) }) : m)), 'sym.wedge', 'slice', 0);
      add1('zoom', 'out from the middle', 1.4, [0.5, 0.5], (o, u) => setFx(o, { dx: rd(clamp((+of(o).dx || 0) + u * Math.cos(b), -0.9, 0.9), 4), dy: rd(clamp((+of(o).dy || 0) + u * Math.sin(b), -0.9, 0.9), 4) }), 'zoom.shift', 'deep', 0); }
    // finer: the picture opens up while its lines stay as wide as a press needs
    add1('line', 'finer or bolder', 1, [still ? clamp(thickOf(st) + 0.24, 0.01, 0.6) : 0.4, clamp(0.6 - thickOf(st), 0.01, 0.6)], (o, u) => u < 0 && !still ? setFx(o, { zoom: rd(clamp(zoomOf(o) * Math.exp(-u), 0.5, 2.8), 4), thick: rd(Math.max(-0.24, (+of(o).thick || 0) + 0.35 * u), 3) }) : setFx(o, { thick: rd(clamp((+of(o).thick || 0) + u, -0.24, 0.72), 3) }), 'line.width', 'width', 0);
    if (f.mix) add1('extras', 'how much of each', 1.5, [f.mix.t - 0.02, 0.98 - f.mix.t], (o, u) => setFx(o, { mix: Object.assign({}, f.mix, { t: clamp(rd(f.mix.t + u, 2), 0.02, 0.98) }) }), 'extras.middle', 'share', 0);
  }
  // how a changed drawing would press and read, without drawing it: how much of it is still on the face (kept), and how much of
  // what shows is thin, blown up or squeezed. Read from where a net of points on the face comes from
  const NET = 34, CO = 18;
  function lay(st) {      // widths of the lines before any bend, and where the drawing is
    const n = cellsOf((st.fx || {}).thick); return keep('l' + n + artId(st.art) + JSON.stringify(fxKey({ mix: (st.fx || {}).mix })), () => { const g = base(st), { V, w, h, px } = g, F = frame(st.art), C = new Float32Array(CO * CO); let A = 0, E = 0, T = INK * 60;
      for (let j = 1; j < h - 1; j++) for (let i = 1, k = j * w + 1; i < w - 1; i++, k++) { if (Math.abs(V[k]) <= T) continue; A++; if (Math.abs(V[k - 1]) <= T) E++; if (Math.abs(V[k + 1]) <= T) E++; if (Math.abs(V[k - w]) <= T) E++; if (Math.abs(V[k + w]) <= T) E++; const x = Math.floor(((g.x0 + (i + 0.5) * px - F.cx) / F.R + 1) / 2 * CO), y = Math.floor(((g.y1 - (j + 0.5) * px - F.cy) / F.R + 1) / 2 * CO); if (x >= 0 && y >= 0 && x < CO && y < CO) C[y * CO + x]++; }
      let sum = 0; for (const v of C) sum += v; return { C, sum: sum || 1, wide: E ? clamp(2.55 * A / E * px, 0.3, 1.4) : 1, edge: E }; });
  }
  function fitness(st) {
    const L0 = lay(st), near = Math.max(1, zoomOf(st)), src = read(base(st)), f = st.fx || {}, L = mvs(st), F = frame(st.art), back = L.length ? MV().back(L) : null, a = (+st.rotate_deg || 0) * RAD, c = Math.cos(a), s = Math.sin(a), z = 1 / clamp(+f.zoom || 1, 0.2, 6), dx = +f.dx || 0, dy = +f.dy || 0, U = new Float32Array(NET * NET), W = new Float32Array(NET * NET).fill(9), I = new Uint8Array(NET * NET), seen = new Uint8Array(CO * CO), step = 2 / (NET - 1);
    for (let j = 0, k = 0; j < NET; j++) for (let i = 0; i < NET; i++, k++) { const x = -1 + i * step, y = -1 + j * step; if (x * x + y * y > 1.02) continue; let u = c * x + s * y, v = c * y - s * x; if (back) { const p = back(u, v); if (p.length > 2) continue; u = p[0]; v = p[1]; } u = u * z - dx; v = v * z - dy; U[k] = u; W[k] = v; I[k] = Math.abs(src(u * F.R + F.cx, v * F.R + F.cy)) > INK ? 1 : 0;
      const q = Math.floor((v + 1) / 2 * CO), p = Math.floor((u + 1) / 2 * CO); if (q >= 0 && p >= 0 && q < CO && p < CO) seen[q * CO + p] = 1; }
    let n = 0, thin = 0, big = 0, tight = 0, kept = 0; for (let k = 0; k < CO * CO; k++) if (seen[k]) kept += L0.C[k];
    for (let j = 0; j < NET - 1; j++) for (let i = 0; i < NET - 1; i++) { const k = j * NET + i; if (!I[k] || W[k] === 9 || W[k + 1] === 9 || W[k + NET] === 9) continue; const p = (U[k + 1] - U[k]) / step, q = (W[k + 1] - W[k]) / step, r = (U[k + NET] - U[k]) / step, t = (W[k + NET] - W[k]) / step, e = p * p + q * q + r * r + t * t, d = Math.abs(p * t - q * r); if (e > 60) continue;
      const hi = Math.sqrt((e + Math.sqrt(Math.max(0, e * e - 4 * d * d))) / 2), lo = d / (hi || 1); n++; if (L0.wide / hi < 0.58) thin++; if (hi > 2.1) tight++; if (hi < 0.52 || (lo < 0.36 && hi < 0.9)) big++; }
    n = n || 1; return { kept: hasMv(st, 'sym') ? n / NET / NET : kept / L0.sum, edge: L0.edge, wide: L0.wide * near, thin: thin / n, big: big / n, tight: tight / n };
  }
  // is it still the drawing, clean enough to press? h0: how it was at the start of the drag
  const reads = (h, h0, f) => h.kept >= h0.kept * lerp(0.93, 0.74, f) && h.thin <= h0.thin + 0.1 + 0.05 * f && h.big <= h0.big + 0.12 + 0.12 * f && h.tight <= h0.tight + 0.1 && h.edge >= h0.edge * 0.8 && h.wide >= Math.min(h0.wide, 0.66);      // filled in holes lose their edge
  const STEPS = 6;
  // one thing measured: how far it may go each way, and which amount belongs to each part of the drag, so that the same finger travel changes the picture the same
  function gaugeOf(g, st, J, pic0, h0, f, aim) {
    const side = d => { const cap = g.cap[d < 0 ? 0 : 1], T = [[0, 0]]; let len = 0, prev = pic0, u0 = 0, step = cap * lerp(0.07, 0.17, f);
      for (let i = 0; i < STEPS + 3 && len < aim && u0 < cap; i++) { let u = Math.min(cap, u0 + step), o = g.set(st, d * u); if (!reads(fitness(o), h0, f)) { u = u0 + (u - u0) / 2; o = g.set(st, d * u); if (u - u0 < cap * 0.015 || !reads(fitness(o), h0, f)) break; } const p = J.pic(o); if (!p) break; const ink = inkOf(p), i0 = inkOf(pic0); if (ink < 0.5 * i0 || ink > Math.max(0.55, i0 * 1.6)) break;
        const q = J.diff(prev, p); if (q > 0.3) { if (i > STEPS) return { len: 0, T }; step = (u - u0) * 0.45; continue; }       // too much at once: look closer. It still jumps: not for dragging
        len += q; u0 = u; prev = p; T.push([len, u]); step = clamp(step * clamp(aim / 5 / Math.max(q, 0.004), 0.5, 2.2), cap * 0.03, cap * 0.4); }
      return { len, T, pic: prev }; };
    const m = side(-1), p = side(1); return Object.assign(g, { m, p, fair: Math.min(m.len, p.len) / aim });
  }
  const amount = (g, t, aim) => { const s = t < 0 ? g.m : g.p, L = Math.min(s.len, aim), at = Math.min(1, Math.abs(t)) * L; for (let i = 1; i < s.T.length; i++) if (at <= s.T[i][0] + 1e-9) { const a = s.T[i - 1], b = s.T[i]; return (t < 0 ? -1 : 1) * lerp(a[1], b[1], b[0] > a[0] ? (at - a[0]) / (b[0] - a[0]) : 1); } return (t < 0 ? -1 : 1) * s.T[s.T.length - 1][1]; };
  function mirrorHome(st, J, rnd, still) {      // Mirror on a plain drawing starts from its best looking slices, on one it has already from another count
    const old = mvs(st).find(m => m.k === 'sym'), ns = [2, 3, 4, 5, 5, 6, 6, 8].filter(n => !old || n !== old.n), pic0 = J.pic(st), i0 = inkOf(pic0); let best = null;
    for (let i = 0; i < 9; i++) { const n = pick(ns, rnd), m = { k: 'sym', n, m: 1, a: int(-11, 12, rnd) * 15 }, d = still ? 0 : pick([0, 0.2, 0.35, 0.5], rnd), b = m.a * RAD; let o = old ? setMv(st, L => L.map(q => q.k === 'sym' ? m : q)) : add(st, m); if (!old) o = setFx(o, { dx: rd((+st.fx.dx || 0) - d * Math.cos(b)), dy: rd((+st.fx.dy || 0) - d * Math.sin(b)) });
      const p = J.pic(o); if (!p) continue; const ink = inkOf(p), s = (J.grace ? J.grace(p).score : 0.5) - 3 * Math.max(0, 0.95 * i0 - ink) / (i0 || 1) - 2 * Math.max(0, ink - Math.max(0.45, 1.3 * i0)); if (!best || s > best.s) best = { o, s }; }
    if (!best || still) return best && best.o; const hAt = live(best.o), F = frame(st.art); let all = 0, r = 1;      // a small one is opened up to fill the face
    const N = []; for (let i = 20; i > 0; i--) { let c = 0; for (let a = 0; a < 72; a++) if (Math.abs(hAt(F.cx + i / 20 * F.R * Math.cos(a / 72 * 6.2832), F.cy + i / 20 * F.R * Math.sin(a / 72 * 6.2832))) > INK) c++; N.push(c * i); all += c * i; } let sum = 0; for (let i = 0; i < 20; i++) { sum += N[i]; if (sum > 0.06 * all) { r = (20 - i) / 20; break; } }
    return r < 0.78 ? setFx(best.o, { zoom: rd(clamp(zoomOf(best.o) * Math.min(1.6, 0.86 / r), 0.55, 2.6)) }) : best.o;
  }
  function moods(st0, lock) { const st = start(st0), L = lock || []; return MOODS.filter(m => !m.g || !L.includes(m.g) && (m.k !== 'mirror' || hasMv(st, 'sym') || room4(st))); }
  // two smooth directions under a finger. ctx.mood: which pairs, ctx.recent: pairs not to offer again yet
  function glide(st0, ctx) {
    const J = ctx.judge, rnd = ctx.rnd || Math.random, f = clamp(+ctx.far || 0, 0, 1), aim = lerp(0.1, 0.72, f), lock = ctx.keep || [], taste = ctx.taste || {}, recent = ctx.recent || [], last = (recent[recent.length - 1] || '').split(' ').filter(k => k && k !== 'slice' && k !== 'width' && k !== 'share'), ok = moods(st0, lock).some(m => m.k === ctx.mood), mood = ok ? ctx.mood || '' : ''; let st = start(st0), home = null;
    if (mood === 'mirror' && (!hasMv(st, 'sym') || ctx.other)) { home = mirrorHome(st, J, rnd, lock.has ? lock.has('zoom') : lock.includes('zoom')); if (home) st = home; }
    const G1 = {}; genes(st, rnd, (g, name, w, cap, set, key, k, need) => { if (!(lock.has ? lock.has(g) : lock.includes(g)) && mvs(st).length + need <= 4) G1[k] = { g, name, w: w * (taste[key] || 1), cap, set, key, k, need }; }, lock.has ? lock.has('zoom') : lock.includes('zoom'));
    let P0 = (PAIRS[mood] || []).slice(); if (!mood) { if (hasMv(st, 'sym')) P0 = PAIRS.sym.concat(P0.slice(0, 5)); if (st.fx.mix) P0 = PAIRS.mix.concat(P0.slice(0, 5)); }
    const good = q => q[0] && q[1] && mvs(st).length + q[0].need + q[1].need <= 4, list = L => L.map(n => ({ n, q: n.split(' ').map(k => G1[k]) })).filter(p => good(p.q)); let L = list(P0); if (!L.length) L = list([].concat(...Object.values(PAIRS))); if (!L.length) { const k = Object.values(G1); if (k.length) L = [{ n: k[0].k, q: [k[0], k[1]].filter(Boolean) }]; }
    const pic0 = J.pic(st), h0 = fitness(st), done = {}, meas = g => done[g.k] || (done[g.k] = gaugeOf(g, st, J, pic0, h0, f, g.aim = g.k === 'width' ? Math.max(aim, 0.3) : aim)); let best = null;
    for (let t = 0; t < 4 && L.length && pic0; t++) {
      const W = L.map(p => p.q.reduce((a, g) => a * g.w, 1) * (recent.includes(p.n) ? 0.02 : 1) * (last.some(k => p.n.split(' ').includes(k)) ? 0.3 : 1)); let r = rnd() * W.reduce((a, b) => a + b, 0), i = 0; for (; i < L.length - 1; i++) if ((r -= W[i]) <= 0) break; const p = L.splice(i, 1)[0], q = p.q.map(meas), s = Math.min(...q.map(g => g.fair)) - (recent.includes(p.n) ? 0.3 : 0); if (!best || s > best.s) best = { s, n: p.n, q }; if (s > 0.6) break; }
    const ax = best ? best.q.filter(g => g.m.len + g.p.len > 0.02) : [], set = (u, v, k) => { let o = st; [u, v].forEach((t, i) => { if (ax[i] && t) o = ax[i].set(o, amount(ax[i], t * k, ax[i].aim)); }); return o; };
    // both at once can be too much where each alone is fine: corners are pulled in until they read
    const cor = {}; for (const a of [-1, 1]) for (const b of [-1, 1]) { let k = 1; if (ax[1]) while (k > 0.5 && !reads(fitness(set(a, b, k)), h0, Math.min(1, f + 0.15))) k -= 0.1; cor[a + ',' + b] = k; }
    const REST = 0.045, soft = t => { t = clamp(+t || 0, -1, 1); return Math.sign(t) * Math.max(0, Math.abs(t) - REST) / (1 - REST); };      // near the start line nothing moves, so the start is easy to find again
    const at = (u, v) => { u = soft(u); v = soft(v); if (!u && !v) return st; const k = 1 - (1 - cor[(u < 0 ? -1 : 1) + ',' + (v < 0 ? -1 : 1)]) * Math.min(1, 1.6 * Math.min(Math.abs(u), Math.abs(v))); return set(u, v, k); };
    return { at, labels: [ax[0] ? ax[0].name : '', ax[1] ? ax[1].name : ''], pair: best ? best.n : '', home, mood, stop: 1 };
  }

  // ---------------------------------------------------------------- Blend: ways to join a and b, at least one of them a drawing
  function ways(a0, b0, lerpMoves) {
    const W = [], a = start(a0), b = start(b0), way = (name, at, ops, lo, hi, w, good) => W.push({ name, at, ops, lo, hi, w, good }); if (portrait(a) || portrait(b)) return W; let pa, pb; const A = () => pa || (pa = part(a)), B = () => pb || (pb = part(b)), M = ['extras.middle'];
    if (drawn(a) && drawn(b) && artId(a.art) === artId(b.art) && JSON.stringify((a.fx.mix || 0).a ? fxKey({ mix: a.fx.mix }) : 0) === JSON.stringify((b.fx.mix || 0).a ? fxKey({ mix: b.fx.mix }) : 0)) way('in between', t => lerpFx(a, b, t, lerpMoves), ['flow.twist'], 0, 1, 4);
    const join = (name, k, w) => way(name, t => mixed(a, A(), B(), k, t), M, 0, 1, w, [0.28, 0.72]), swap = (name, k, w) => way(name, t => mixed(a, B(), A(), k, 1 - t), M, 0, 1, w, [0.28, 0.72]), roomy = s => { try { return shape(part(s), s.art).shut > 0.12; } catch (e) { return false; } };      // best first. good: the shares where both designs show well
    if (drawn(a)) join('B behind A', 'behind', 2); if (drawn(a) && !drawn(b) && roomy(a)) join('B inside A’s shapes', 'fill', 1.9); if (drawn(b) && !drawn(a) && roomy(b)) swap('A inside B’s shapes', 'fill', 1.9);
    join('B round the rim', 'rim', 1.8); join('B in a round frame', 'badge', 1.7); join('split by a wave', 'yin', 1.6); if (drawn(b)) swap('A behind B', 'behind', 1.5); swap('A round the rim', 'rim', 1.4); join('A on top, B below', 'horizon', 1.3); if (drawn(a)) join('B pressed in behind A', 'press', 1.2); else swap('A pressed in behind B', 'press', 1.2);
    if (drawn(a) && mvs(b).length && JSON.stringify(mvs(a)) !== JSON.stringify(mvs(b))) way('A with B’s flow', t => Object.assign({}, a, { moves: MV().clean(mvs(b)) }), ['flow.twist'], 0, 0.5, 1.5);
    return W;
  }

  // ---------------------------------------------------------------- Layouts for the Map: the whole drawing set out in a new way (fx.land)
  // Works in face units (1 = edge of the round face). c: [x, y, r] is the circle that holds the drawing.
  // { k: 'set', c, n, a, h } n copies in a circle, each turned a, h: whole set turned
  // { k: 'pair', c, a, w } two copies side by side; { k: 'big', c, a, w, h } one big and two small; { k: 'four', c, a, w, h } four upright copies
  // { k: 'half', a, x, y, s } one side of a line through (x, y) and its mirror; { k: 'edge', e, n, c, a, r } the drawing small, with a border round it
  const LINE = 0.041;                                              // half a line, 0.52 mm
  const landKey = L => Object.keys(L).sort().map(k => [k, Array.isArray(L[k]) ? L[k].map(v => rd(v)) : typeof L[k] === 'number' ? rd(L[k]) : L[k]]);
  function discs(L) {      // where the copies go: [x, y, radius, turn, mirrored]
    const O = [], a = (+L.a || 0) * RAD, h = (+L.h || 0) * RAD, n = L.n | 0, E = 0.97;
    if (L.k === 'set') { const s = Math.sin(Math.PI / n), r = E * s / (1 + s), d = E - r; for (let i = 0; i < n; i++) { const t = Math.PI / 2 + h - i * 2 * Math.PI / n; O.push([d * Math.cos(t), d * Math.sin(t), r * 0.97, t - Math.PI / 2 + a, 0]); } }
    if (L.k === 'pair') for (const s of [-1, 1]) O.push([s * E / 2 * Math.cos(h), s * E / 2 * Math.sin(h), E * 0.5, s < 0 ? a : L.w ? -a : a + Math.PI, L.w && s > 0]);
    if (L.k === 'big') { const g = L.w ? -1 : 1; O.push([0, 0.4 * g, 0.55, a, 0], [-0.377, -0.458 * g, 0.365, a, 0], [0.377, -0.458 * g, 0.365, -a, 1]); for (const o of O) { const x = o[0]; o[0] = x * Math.cos(h) - o[1] * Math.sin(h); o[1] = x * Math.sin(h) + o[1] * Math.cos(h); } }
    if (L.k === 'four') { const r = E / (1 + Math.SQRT2); for (let i = 0; i < 4; i++) { const t = h + Math.PI / 4 + i * Math.PI / 2, m = i & 1; O.push([Math.SQRT2 * r * Math.cos(t), Math.SQRT2 * r * Math.sin(t), r * 0.97, L.w && m ? -a : a, L.w && m]); } }
    return O;
  }
  const FIT = 1 / 0.94;      // a little room between a layout and the rim
  function landAt(L) {      // a point of the finished face -> a point of the drawing, [x, y, height] on a border, or null for bare ground
    const c = L.c || [0, 0, 1], a = (+L.a || 0) * RAD, ca = Math.cos(a), sa = Math.sin(a);
    if (L.k === 'half') { const z = 1 / (+L.s || 1); return (u, v) => { u = Math.abs(u) * z; v *= z; return [L.x + ca * u - sa * v, L.y + sa * u + ca * v]; }; }
    if (L.k === 'edge') {
      const n = L.n, r0 = L.r, dome = d => Math.sqrt(Math.max(0, 1 - (d / LINE) * (d / LINE))), W = 2 * Math.PI / n, z = c[2] / r0, TA = Math.PI / 2;
      const line = (r, t, lo, hi, g, dg) => { const p = lo + (hi - lo) * g(t), q = (hi - lo) * dg(t) / Math.max(0.3, r); return dome(Math.abs(r - p) / Math.sqrt(1 + q * q)); };
      const pet = t => Math.abs(Math.cos(n * t / 2)), dpet = t => n / 2 * Math.abs(Math.sin(n * t / 2)), tri = t => Math.abs(((t / W) % 1 + 1) % 1 * 2 - 1), dtri = () => 2 / W, sn = t => 0.5 + 0.5 * Math.sin(n * t / 2), dsn = t => n / 4 * Math.cos(n * t / 2);
      return (u, v) => { u *= FIT; v *= FIT; const r = Math.hypot(u, v); if (r < r0) { const x = u * z, y = v * z; return [c[0] + ca * x + sa * y, c[1] + ca * y - sa * x]; } if (r > 1.02) return null; const t = Math.atan2(v, u) - TA; let q = 0;
        if (L.e === 'petal') q = line(r, t, r0 + 0.05, 0.92, pet, dpet); else if (L.e === 'star') q = line(r, t, r0 + 0.05, 0.93, tri, dtri); else if (L.e === 'braid') q = Math.max(line(r, t, r0 + 0.07, 0.92, sn, dsn), line(r, t + W, r0 + 0.07, 0.92, sn, dsn));
        else { const i = Math.round(t / W), d = Math.abs(Math.sin(t - i * W)) * r, e = i & 1 ? 0.86 : 0.92; q = Math.max(dome(Math.hypot(d, Math.max(0, r - e, r0 + 0.12 - r))), dome(Math.abs(r - r0 - 0.045))); }
        return q > 0 ? [0, 0, q] : null; };
    }
    const D = discs(L).map(d => [d[0], d[1], d[2] * d[2], c[2] / d[2], Math.cos(d[3]), Math.sin(d[3]), d[4] ? -1 : 1]);
    return (u, v) => { u *= FIT; v *= FIT; for (const d of D) { const x = u - d[0], y = v - d[1]; if (x * x + y * y > d[2]) continue; const p = (x * d[4] + y * d[5]) * d[3] * d[6], q = (y * d[4] - x * d[5]) * d[3]; return [c[0] + p, c[1] + q]; } return null; };
  }
  function circle(st) {      // the circle that holds the drawing, small loose specks left out
    return keepOn('c' + key(st), () => {
      const f = live(st), F = frame(st.art), n = 64, M = new Uint8Array(n * n), at = i => ((i + 0.5) / n * 2 - 1) * 1.02; let all = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = at(i), y = at(j); if (x * x + y * y < 1.02 && Math.abs(f(F.cx + x * F.R, F.cy + y * F.R)) > 0.2) { M[j * n + i] = 1; all++; } }
      const big = []; for (let k = 0; k < n * n; k++) if (M[k] === 1) { const Q = [k]; M[k] = 2; for (let h = 0; h < Q.length; h++) { const p = Q[h], i = p % n, j = (p - i) / n; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const I = i + a, J = j + b; if (I >= 0 && J >= 0 && I < n && J < n && M[J * n + I] === 1) { M[J * n + I] = 2; Q.push(J * n + I); } } } if (Q.length > 0.05 * all) for (const p of Q) big.push([at(p % n), at(Math.floor(p / n))]); }
      if (big.length < 12) return [0, 0, 1]; let x = 0, y = 0, r = 0; for (let i = 1; i < 160; i++) { let b = null, d = -1; for (const p of big) { const q = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (q > d) { d = q; b = p; } } r = Math.sqrt(d); x += (b[0] - x) / (i + 1); y += (b[1] - y) / (i + 1); }
      r = 0; for (const p of big) r = Math.max(r, Math.hypot(p[0] - x, p[1] - y)); return [rd(x), rd(y), rd(clamp(r + 0.04, 0.3, 1.1))];
    });
  }

  // ---------------------------------------------------------------- Map: lands of one kind of change each, home in the middle
  // A bending land gives moves. A laid out one tries a few settings on this drawing, keeps the best, and wanders a little round them
  const some = (n, f) => Array.from({ length: n }, (_, i) => { let k = 0; return f(i, (a, b) => a + (b - a) * rng(4711, i, ++k)); }), near = (v, a, b) => rd(clamp(v, a, b));
  const fatter = (st, scale) => rd(clamp((0.7 / scale - 0.85) / 2, 0, 0.48) + thickOf(st), 2);      // small copies get thicker lines so they still press
  const upright = (n, a) => rd(wrap(90 - a - 90 / n), 1);       // turns a mirrored round so that it stands straight
  const slices = n => u => ({ n: n[Math.min(n.length - 1, Math.floor(u(0, n.length)))], a: Math.round(u(-180, 180)), dx: rd(u(-0.5, 0.5)), dy: rd(u(-0.5, 0.5)), zoom: rd(u(0.85, 1.35)) });
  const sliced = (st, p, v, w, z) => { const a = p.a + v * 14, M = [{ k: 'sym', n: p.n, m: 1, a: rd(wrap(a), 1) }]; if (p.s) M.push({ k: 'twist', a: rd(p.s + z * 14, 1) }); return { moves: M, turn: upright(p.n, a), fx: { dx: rd(p.dx + w * 0.09), dy: rd(p.dy + z * 0.09), zoom: rd(zoomOf(st) * p.zoom * (1 + 0.08 * w)) } }; };
  const laid = f => (st, p, v, w, z) => { const L = Object.assign({ c: circle(st) }, f(p, v, w, z)), t = L.turn || 0; delete L.turn; return { land: L, turn: t, moves: L.k === 'edge' ? [{ k: 'twist', a: rd(w * 34, 1) }] : [], fx: { thick: fatter(st, (L.k === 'edge' ? L.r : (L.k === 'big' ? 0.44 : discs(L)[0][2])) / L.c[2]) } }; };
  const edged = (e, ns, r) => ({ name: '', tries: () => ns.map(n => ({ n })), look: laid((p, v, w, z) => ({ k: 'edge', e, n: p.n, r: rd(r + 0.02 * w), a: rd(v * 24, 1), turn: 0 })) });
  const BACKS = ['cos(18 atan2(y, x)) = 0', 'sin(9 x) sin(9 y) = 0', 'cos(10 atan2(y, x) + 9 sqrt(x^2 + y^2)) = 0'];      // backgrounds that press well
  const LANDS = [
    { name: 'Twist', bend: (v, w) => [{ k: 'twist', a: v * 60 }, { k: 'bulge', a: 0.14 + 0.14 * w }] }, { name: 'Swirl', bend: (v, w) => [{ k: 'swirl', a: v * 85 }, { k: 'stretch', a: 0.1 * w, d: 45 }] },
    { name: 'Waves', bend: (v, w, z, L) => [{ k: 'wave', a: Math.abs(v) * 0.16, f: 1.6 + 0.5 * w, d: L.n & 2 ? 90 : 0, p: z * 50 }] }, { name: 'Big middle', bend: (v, w) => [{ k: 'bulge', a: 0.1 + Math.abs(v) * 0.5 }, { k: 'twist', a: w * 14 }] },
    { name: 'Lobes', bend: (v, w, z, L) => [{ k: 'petal', a: Math.abs(v) * 0.26, n: 3 + L.n % 4, p: z * 70 + 90 }] }, { name: 'Leaning', bend: (v, w) => [{ k: 'stretch', a: Math.abs(v) * 0.42, d: v > 0 ? 45 : -45 }, { k: 'bulge', a: 0.12 * w }] },
    { name: 'Half mirror', tries: () => some(24, (i, u) => ({ a: Math.round((i & 1 ? 180 : 0) + (i % 4 > 1 ? u(-30, 30) : u(-90, 90))), x: rd(u(-0.45, 0.45)), y: rd(u(-0.45, 0.45)), s: rd(u(0.85, 1.25)) })), look: (st, p, v, w, z) => ({ land: { k: 'half', a: rd(p.a + v * 10, 1), x: rd(p.x + w * 0.07), y: rd(p.y + z * 0.07), s: p.s }, turn: 0, fx: {} }) },
    { name: 'Mirrors', tries: () => some(24, (i, u) => slices([2, 3, 3, 4])(u)), look: sliced }, { name: 'Rosettes', tries: () => some(24, (i, u) => slices([5, 6, 6, 7, 8])(u)), look: sliced },
    { name: 'Pinwheels', tries: () => some(24, (i, u) => Object.assign(slices([3, 4, 5, 6, 7])(u), { s: Math.round((i & 1 ? 1 : -1) * u(35, 60)) })), look: sliced },
    { name: 'Kaleidoscope', bare: true, tries: () => some(24, (i, u) => Object.assign(slices([4, 5, 6, 6, 8])(u), { e: i % 3 })), look: (st, p, v, w, z) => { const o = sliced(st, p, v, w, z); return Object.assign(o, { land: { k: 'edge', e: ['petal', 'braid', 'star'][p.e], n: p.e === 1 ? 4 * p.n > 20 ? 2 * p.n : 4 * p.n : p.n > 6 ? 2 * p.n : p.n < 6 ? 3 * p.n : 12, c: [0, 0, 0.95], a: 0, r: 0.77 } }); } },
    { name: 'Wreath', tries: () => [3, 4, 5].flatMap(n => [0, 90, 180].map(a => ({ n, a }))), look: laid((p, v, w, z) => ({ k: 'set', n: p.n, a: rd(p.a + v * 48, 1), h: rd(z * 34, 1) })) },
    { name: 'Pair', tries: () => [[0, 1, 0], [25, 1, 0], [-25, 1, 0], [0, 0, 0]].map(([a, w, h]) => ({ a, w, h })), look: laid((p, v, w, z) => ({ k: 'pair', a: rd(p.a + v * 18, 1), w: p.w, h: rd(p.h + z * 12, 1) })) },
    { name: 'Big and small', tries: () => [0, 1].flatMap(w => [0, 20, -20].map(a => ({ w, a }))), look: laid((p, v, w, z) => ({ k: 'big', a: rd(p.a + v * 20, 1), h: rd(z * 16, 1), w: p.w })) },
    { name: 'Four of them', tries: () => [0, 45].flatMap(h => [0, 1].map(w => ({ h, w }))), look: laid((p, v, w, z) => ({ k: 'four', a: rd(v * 26, 1), h: rd(p.h + z * 12, 1), w: p.w })) },
    Object.assign(edged('petal', [10, 12, 14], 0.77), { name: 'Petal edge' }), Object.assign(edged('star', [12, 14, 16], 0.77), { name: 'Star edge' }), Object.assign(edged('rays', [24, 28, 32], 0.72), { name: 'Sun rays' }), Object.assign(edged('braid', [12, 16], 0.76), { name: 'Braid edge' }),
    { name: 'Close up', tries: () => some(12, (i, u) => ({ zoom: rd(u(1.35, 2)), dx: rd(u(-0.6, 0.6)), dy: rd(u(-0.6, 0.6)) })), look: (st, p, v, w, z) => ({ fx: { zoom: rd(zoomOf(st) * p.zoom * (1 + 0.12 * z)), dx: rd(p.dx + 0.12 * v), dy: rd(p.dy + 0.12 * w) }, turn: rd(z * 14, 1) }) },
    { name: 'Pressed in', bend: (v, w) => [{ k: 'twist', a: v * 35 }, { k: 'bulge', a: 0.2 + 0.15 * w }], flip: true },
    { name: 'On a pattern', sure: true, tries: () => [[0, 'low'], [1, 'mid'], [2, 'mid']].map(([g, k]) => ({ g, k })), look: (st, p, v, w, z, L) => { const A = part(st), B = { text: BACKS[p.g], params: {}, domain: { implicit: UX }, layers: [], moves: [], line_mm: 0.9, style: 'raised', fill_pct: 92 }, mid = p.k === 'mid'; return { mix: { a: mid ? B : A, b: mid ? A : B, k: p.k, t: mid ? 0.62 : 0.45 }, moves: [{ k: 'twist', a: rd(v * 22, 1) }, { k: 'bulge', a: rd(0.18 * w) }], turn: rd(z * 14, 1), fx: {} }; } },
  ];
  function rng(...a) { let h = 2166136261; for (const v of a) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); } h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  function noise(seed, x, y) { const i = Math.floor(x), j = Math.floor(y), s = v => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), g = (a, b) => rng(seed, i + a, j + b) * 2 - 1; return clamp(1.5 * lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v), -1, 1); }
  const kept = new Map(); function keepOn(k, make) { let v = kept.get(k); if (v === undefined) { v = make(); if (kept.size > 300) kept.clear(); kept.set(k, v); } return v; }
  // puts a look on the drawing. What the drawing already carries stays, except where the look needs the room
  function wear(st, o) {
    let q = o.mix ? Object.assign({}, mixed(st, o.mix.a, o.mix.b, o.mix.k, o.mix.t)) : st; for (const m of o.moves || []) q = hasMv(q, m.k) ? setMv(q, L => L.map(p => p.k === m.k ? m : p)) : room4(q) ? add(q, m) : q;
    const e = Object.assign({}, o.fx); if (o.land) e.land = o.land; if (Object.keys(e).length) q = setFx(q, e); return o.turn ? Object.assign({}, q, { rotate_deg: rd(wrap((+q.rotate_deg || 0) + o.turn), 1) }) : q;
  }
  function rate(st, ink0, L0, soft) {      // how good a spot looks, 0 to 1. ok: worth showing at all
    let p = null; try { p = VIEW().mini(st, 72); } catch (e) {} if (!p) return { v: -1, ok: false }; const g = VIEW().grace(p), few = up(0, Math.max(0.09, 0.75 * ink0), p.ink), much = up(0.55, 0.36, p.ink);
    return { v: g.score * 0.6 + 0.4 * g.fill * g.balance + 0.3 * up(0.5, 0.85, g.size) - 0.35 * g.loose - 0.5 * g.clutter - Math.min(0.3, 0.02 * g.cut) - Math.min(0.2, 0.015 * g.bits) + 0.35 * few + 0.35 * much, ok: few > 0.8 && g.fill > 0.5 && g.balance > 0.5 && g.loose < Math.max(0.6, L0 + (soft ? 0.15 : 0.12)), pic: p };
  }
  function quick(st, bare) {      // a fast first look: is there some of the drawing near the middle, half way and further out, and not too much
    const f = live(bare ? setFx(st, { land: 0 }) : st), F = frame(st.art), I = [0, 0, 0], C = [0, 0, 0]; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) { const x = (i - 9.5) / 10, y = (j - 9.5) / 10, r = Math.hypot(x, y); if (r > 0.95) continue; const b = r < 0.36 ? 0 : r < 0.68 ? 1 : 2; C[b]++; if (Math.abs(f(F.cx + x * F.R, F.cy + y * F.R)) > INK) I[b]++; }
    let s = 0; for (let b = 0; b < 3; b++) { const q = I[b] / C[b]; s += [0.7, 1, 1][b] * (up(0, 0.22, q) - up(0.45, 0.75, q)); } return s;
  }
  function best(st, F, ink0, L0) {      // the best few settings of a land for this drawing. Tried once, then remembered
    return keepOn(F.name + key(st), () => { let T = F.tries(st); if (F.sure) return T; if (T.length > 13) T = T.map(p => [quick(wear(st, F.look(st, p, 0, 0, 0)), !!F.bare), p]).sort((a, b) => b[0] - a[0]).slice(0, 13).map(q => q[1]); const L = T.map(p => { const k = F.look(st, p, 0, 0, 0), s = wear(st, F.bare ? Object.assign(k, { land: 0 }) : k), r = rate(s, ink0, L0); return { p, v: r.v, ok: r.ok, pic: r.pic }; }).filter(q => q.pic).sort((a, b) => b.v - a.v), O = []; for (const q of L) if (!O.length || (O.length < 3 && q.ok && q.v > O[0].v - 0.15 && O.every(o => VIEW().diff(o.pic, q.pic) > 0.2))) O.push(q); return O.map(q => q.p); });
  }
  function mapOf(st0, seed, opts, lerpMoves) {
    const st = start(st0), S = lerp(10, 4.6, clamp(((opts || {}).step || 0.6), 0, 1)), lands = new Map(), made = new Map(), N = LANDS.length; let i0 = null, l0 = 0; const ink0 = () => { if (i0 === null) { const p = VIEW().mini(st, 72); i0 = inkOf(p); l0 = p ? VIEW().grace(p).loose : 0; } return i0; };
    function land(a, b) { const k = a + ',' + b; let L = lands.get(k); if (L) return L; if (!a && !b) L = { home: true, name: 'Start', x: 0, y: 0, n: 0 }; else { const o = Math.floor(rng(seed, 9) * N), i = ((a * 5 + b * 9 + o) % N + N) % N; L = { f: LANDS[i], name: LANDS[i].name, n: Math.floor(rng(seed, a, b, 2) * 60), x: a * S + (rng(seed, a, b, 3) - 0.5) * S * 0.5, y: b * S + (rng(seed, a, b, 4) - 0.5) * S * 0.5 }; } lands.set(k, L); return L; }
    function look(L, i, j, cut) {      // the drawing as this land wears it. cut: 1 all of the wandering, 0 none
      const c = cut === undefined ? 1 : cut, go = (n, x, y, d) => noise(seed + n, i / d + x, j / d + y) * c, v = go(3, 0.31, 0.17, 3.5), w = go(4, 0.57, 0.71, 4), z = go(5, 0.13, 0.43, 4.5);
      if (L.home) { const d = Math.min(1, 0.62 + 0.6 * Math.hypot(i, j) / S), v = go(3, 0.31, 0.17, 2.2), w = go(4, 0.57, 0.71, 2.4), z = go(5, 0.13, 0.43, 2.6); return !i && !j ? st : wear(st, { moves: free(st) ? [{ k: 'twist', a: rd(v * 44 * d, 1) }, { k: 'bulge', a: rd(0.4 * w * d) }] : [], turn: rd(z * 34 * d, 1), fx: { zoom: rd(zoomOf(st) * Math.exp(z * 0.16 * d)) } }); }
      const F = L.f; if (F.bend) { const s = (L.n & 1 ? 1 : -1) * lerp(0.38, 1, (v + 1) / 2) * (0.55 + 0.45 * c); return wear(st, { moves: F.bend(s, w, z, L), turn: rd(z * 8, 1), fx: F.flip ? { flip: st.fx.flip ? 0 : 1 } : {} }); }
      const P = best(st, F, ink0(), l0); return P.length ? wear(st, F.look(st, P[L.n % P.length], v, w, z, L)) : st;
    }
    const free = s => mvs(s).length < 3 && !hasMv(s, 'twist') && !hasMv(s, 'bulge'), soft = L => L.home || !!(L.f.bend && !L.f.flip);
    function where(i, j) { const a = Math.round(i / S), b = Math.round(j / S); let p = null, q = null, dp = 1e9, dq = 1e9; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const L = land(a + x, b + y), d = Math.hypot(i - L.x, j - L.y) * (L.home ? 1.8 : 1); if (d < dp) { q = p; dq = dp; p = L; dp = d; } else if (d < dq) { q = L; dq = d; } } return { p, q, t: 0.5 * (1 - up(0, 2.2, dq - dp)) }; }
    function at(i, j) { i = Math.round(+i || 0); j = Math.round(+j || 0); const k = i + ',' + j; let c = made.get(k); if (c) return c; const { p, q, t } = where(i, j); let s = !i && !j ? st : look(p, i, j); if ((i || j) && t > 0.05 && soft(p) && soft(q)) s = lerpFx(s, look(q, i, j), t, lerpMoves); c = { st: s, name: !i && !j ? 'Start' : p.name, land: p.name, home: !i && !j }; if (made.size > 3000) made.clear(); made.set(k, c); return c; }
    const good = new Map();
    function fix(i, j, J) {      // a weak spot is pulled back toward the heart of its land, which is known to be good
      const c = at(i, j); if (c.home || !J || !J.pic) return c; i = Math.round(i); j = Math.round(j); const k = i + ',' + j; if (good.has(k)) return good.get(k); let o = c, r = rate(c.st, ink0(), l0, true);
      if (!r.ok) { const { p } = where(i, j); for (const cut of [0.5, 0]) { const s = look(p, i, j, cut), q = rate(s, ink0(), l0, true); if (q.v > r.v) { o = Object.assign({}, c, { st: s }); r = q; } if (q.ok) break; } } if (good.size > 3000) good.clear(); good.set(k, o); return o;
    }
    const all = (a0, b0, a1, b1) => { const L = []; for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) L.push(land(a, b)); return L; };
    return { at, fix, size: S, KINDS: LANDS.map(l => l.name).sort(), lands: (x0, y0, x1, y1) => all(Math.floor(x0 / S) - 1, Math.floor(y0 / S) - 1, Math.ceil(x1 / S) + 1, Math.ceil(y1 / S) + 1).filter(L => L.x >= x0 - 0.5 && L.x <= x1 + 0.5 && L.y >= y0 - 0.5 && L.y <= y1 + 0.5).map(L => ({ x: L.x, y: L.y, name: L.name })),
      find: name => { let r = null, d = 1e9; for (const L of all(-9, -9, 9, 9)) if (!L.home && L.name === name && Math.hypot(L.x, L.y) < d) { d = Math.hypot(L.x, L.y); r = L; } return r && { x: Math.round(r.x), y: Math.round(r.y), name }; } };
  }
  G.MouldEvoArt = { on, drawn, portrait, start, key, artId, sample, live, bake, bakeId, fits, zoomOf, thickOf, brood, genes, glide, moods, ways, part, mixed, map: mapOf, untouched, LEANS: Object.keys(LEAN), GROUPS: ['sym', 'flow', 'zoom', 'extras', 'line'], setFx, OPS: Object.keys(OPS), bent, slideRoom, slideIn };
})(typeof window !== 'undefined' ? window : globalThis);
