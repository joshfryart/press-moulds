/* Portrait engine: a photo of a person -> a raised portrait on the v6 pendant (round 7 recipe, Dec 22).
   No screen code here (runs in Node too). Steps: a depth guess from the depth model (run elsewhere and handed in),
   squeezed into a shallow relief (gradients log-compressed, Poisson solve), the photo's own fine detail added,
   a soft dome on the face, slopes kept under 55 degrees, little spikes clipped. Grid: 560 x 640 cells of 0.05 mm,
   row 0 at the top, x -14..14 mm, y -14..18 mm (the v6 outline). The face is expected in a fixed oval, so the crop
   (cropFor) puts the eyes where round 7 had them. */
(function (G) {
'use strict';
const NX = 560, NY = 640, PX = 0.05, TOP = 1.8, DSIZE = 518;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------------------------------------------------------------- the v6 outline on the grid (same rule as v2.py)
function outlineSD(x, y) { const r1 = 14, r2 = 9, h = 9, ax = Math.abs(x), b = (r1 - r2) / h, a = Math.sqrt(1 - b * b), k = -b * ax + a * y;
  return k < 0 ? Math.hypot(ax, y) - r1 : k > a * h ? Math.hypot(ax, y - h) - r2 : ax * a + y * b - r1; }
let insideC = null;
function inside() { if (insideC) return insideC; const m = new Uint8Array(NX * NY);
  for (let r = 0; r < NY; r++) for (let c = 0; c < NX; c++) m[r * NX + c] = outlineSD((c - NX / 2 + 0.5) * PX, (NY / 2 - r - 0.5) * PX + 2) < 0 ? 1 : 0;
  return insideC = m; }

// ---------------------------------------------------------------- crop: where to cut the photo so the face lands in round 7's oval
// eyes: midpoint (ex, ey) and eye distance d, in photo pixels. Round 7's crop of the test photo: height 5.11 d, centre 0.28 d below the eyes.
const CROP = { H: 5.11, DY: 0.28 };
function cropFor(ex, ey, d) { const h = CROP.H * d, w = h * 28 / 32; return { x: ex - w / 2, y: ey + CROP.DY * d - h / 2, w, h }; }
// and back: the eyes a crop expects (to draw the guide)
function eyesOf(c) { const d = c.h / CROP.H; return { ex: c.x + c.w / 2, ey: c.y + c.h / 2 - CROP.DY * d, d }; }
// From the two eyes the user marked (as seen on screen: L left, R right): the crop turns with the eye line, so a tilted head
// comes out straight. tilt (radians, + leans the head clockwise in the pendant), zoom (x crop size) and off (crop-height units,
// along the turned crop) let the user set it differently. a is the crop's turn (radians).
function cropEyes(L, R, o = {}) {
  const dx = R.x - L.x, dy = R.y - L.y, d = Math.max(12, Math.hypot(dx, dy)), a = Math.atan2(dy, dx) - (o.tilt || 0);
  const h = CROP.H * d * (o.zoom || 1), w = h * 28 / 32, co = Math.cos(a), si = Math.sin(a), off = o.off || [0, 0];
  const X = off[0] * h, Y = CROP.DY * d + off[1] * h, cx = (L.x + R.x) / 2 + co * X - si * Y, cy = (L.y + R.y) / 2 + si * X + co * Y;
  return { x: cx - w / 2, y: cy - h / 2, w, h, a };
}
// photo point <-> crop point (0..1 across, 0..1 down), for drawing the guide and finding what a finger touched
function toCrop(c, p) { const a = c.a || 0, co = Math.cos(a), si = Math.sin(a), X = p.x - c.x - c.w / 2, Y = p.y - c.y - c.h / 2; return { u: (co * X + si * Y) / c.w + 0.5, v: (-si * X + co * Y) / c.h + 0.5 }; }
function toPhoto(c, u, v) { const a = c.a || 0, co = Math.cos(a), si = Math.sin(a), X = (u - 0.5) * c.w, Y = (v - 0.5) * c.h; return { x: c.x + c.w / 2 + co * X - si * Y, y: c.y + c.h / 2 + si * X + co * Y }; }

// ---------------------------------------------------------------- resampling like Pillow (bicubic a = -0.5, wider kernel when shrinking)
function weights(sn, dn) {
  const sc = sn / dn, fs = Math.max(sc, 1), sup = 2 * fs, W = [];
  const cub = x => { x = Math.abs(x); return x < 1 ? ((1.5 * x - 2.5) * x) * x + 1 : x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0; };
  for (let i = 0; i < dn; i++) {
    const c = (i + 0.5) * sc, a = Math.max(0, Math.floor(c - sup + 0.5)), b = Math.min(sn, Math.floor(c + sup + 0.5)), w = []; let s = 0;
    for (let j = a; j < b; j++) { const v = cub((j - c + 0.5) / fs); w.push(v); s += v; }
    W.push({ a, w: w.map(v => s ? v / s : 0) });
  }
  return W;
}
// src: Float32Array (sw x sh, one channel). round8: round and clip to 0..255 after each pass, like Pillow on 8-bit images
function resize(src, sw, sh, dw, dh, round8) {
  const fix = round8 ? v => v < 0 ? 0 : v > 255 ? 255 : Math.round(v) : v => v;
  const wx = weights(sw, dw), wy = weights(sh, dh), T = new Float32Array(dw * sh), O = new Float32Array(dw * dh);
  for (let y = 0; y < sh; y++) for (let x = 0; x < dw; x++) { const { a, w } = wx[x]; let s = 0; for (let k = 0; k < w.length; k++) s += w[k] * src[y * sw + a + k]; T[y * dw + x] = fix(s); }
  for (let y = 0; y < dh; y++) { const { a, w } = wy[y]; for (let x = 0; x < dw; x++) { let s = 0; for (let k = 0; k < w.length; k++) s += w[k] * T[(a + k) * dw + x]; O[y * dw + x] = fix(s); } }
  return O;
}
// rgba (w x h) -> the depth model's input (1 x 3 x 518 x 518, ImageNet mean/std) and the grey photo on the grid (0..1)
function inputs(rgba, w, h) {
  const N = w * h, R = new Float32Array(N), Gc = new Float32Array(N), B = new Float32Array(N), L = new Float32Array(N), Sa = new Float32Array(N), A = new Float32Array(N);
  for (let k = 0; k < N; k++) { const r = rgba[4 * k], g = rgba[4 * k + 1], b = rgba[4 * k + 2], mx = Math.max(r, g, b); R[k] = r; Gc[k] = g; B[k] = b; L[k] = (r * 19595 + g * 38470 + b * 7471 + 0x8000) >> 16; Sa[k] = mx > 8 ? (mx - Math.min(r, g, b)) / mx : 0; A[k] = rgba[4 * k + 3] / 255; }
  const S = DSIZE, x = new Float32Array(3 * S * S), mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  [R, Gc, B].forEach((C, i) => { const r = resize(C, w, h, S, S, true); for (let k = 0; k < S * S; k++) x[i * S * S + k] = (r[k] / 255 - mean[i]) / sd[i]; });
  const gr = resize(L, w, h, NX, NY, true); for (let k = 0; k < gr.length; k++) gr[k] /= 255;
  return { x, grey: gr, sat: resize(Sa, w, h, NX, NY, false), inph: resize(A, w, h, NX, NY, false) };   // sat: how coloured each spot is (white fur 0, brown fur more)
}

// ---------------------------------------------------------------- filters (scipy.ndimage style: reflect edges, truncate 4 sigma)
function gaussBig(A, nx, ny, sig) {   // wide blurs: three box passes (near the same as gauss, far faster for big sigma)
  if (!(sig > 4)) return gauss(A, nx, ny, sig);
  const n = 3, wi = Math.sqrt(12 * sig * sig / n + 1); let wl = Math.floor(wi); if (wl % 2 === 0) wl--; const m = Math.round((12 * sig * sig - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  const refl = (i, L) => { while (i < 0 || i >= L) i = i < 0 ? -i - 1 : 2 * L - i - 1; return i; };
  let S = Float64Array.from(A); const T = new Float64Array(nx * ny);
  const pass = (src, dst, r, along) => { const L = along ? nx : ny, M = along ? ny : nx, st = along ? 1 : nx, ln = along ? nx : 1, k = 1 / (2 * r + 1);
    for (let j = 0; j < M; j++) { const o = j * ln; let acc = 0; for (let i = -r; i <= r; i++) acc += src[o + refl(i, L) * st];
      for (let i = 0; i < L; i++) { dst[o + i * st] = acc * k; acc += src[o + refl(i + r + 1, L) * st] - src[o + refl(i - r, L) * st]; } } };
  for (let i = 0; i < n; i++) { const r = ((i < m ? wl : wl + 2) - 1) / 2; pass(S, T, r, true); pass(T, S, r, false); }
  return S;
}
function gauss(A, nx, ny, sig) {
  if (!(sig > 0)) return Float64Array.from(A);
  const r = Math.floor(4 * sig + 0.5), w = new Float64Array(2 * r + 1); let s = 0;
  for (let i = -r; i <= r; i++) { w[i + r] = Math.exp(-0.5 * i * i / (sig * sig)); s += w[i + r]; }
  for (let i = 0; i < w.length; i++) w[i] /= s;
  const refl = (i, n) => { while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - i - 1; return i; };
  const T = new Float64Array(nx * ny), O = new Float64Array(nx * ny), line = new Float64Array(Math.max(nx, ny) + 2 * r);
  for (let y = 0; y < ny; y++) { for (let i = -r; i < nx + r; i++) line[i + r] = A[y * nx + refl(i, nx)];
    for (let x = 0; x < nx; x++) { let a = 0; for (let k = 0; k <= 2 * r; k++) a += w[k] * line[x + k]; T[y * nx + x] = a; } }
  for (let x = 0; x < nx; x++) { for (let i = -r; i < ny + r; i++) line[i + r] = T[refl(i, ny) * nx + x];
    for (let y = 0; y < ny; y++) { let a = 0; for (let k = 0; k <= 2 * r; k++) a += w[k] * line[y + k]; O[y * nx + x] = a; } }
  return O;
}
// edge-keeping smooth (like skimage denoise_bilateral, grey, zero outside the photo)
function bilateral(A, nx, ny, sc, ss) {
  const R = Math.ceil(3 * ss), O = new Float64Array(nx * ny), sw = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) sw.push(Math.exp(-(dx * dx + dy * dy) / (2 * ss * ss)));
  const c2 = 2 * sc * sc, LUT = new Float64Array(4097); for (let i = 0; i <= 4096; i++) { const d = i / 4096; LUT[i] = Math.exp(-d * d / c2); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const c = A[y * nx + x]; let s = 0, n = 0, q = 0;
    for (let dy = -R; dy <= R; dy++) { const yy = y + dy, row = yy >= 0 && yy < ny;
      for (let dx = -R; dx <= R; dx++, q++) { const xx = x + dx, v = row && xx >= 0 && xx < nx ? A[yy * nx + xx] : 0, d = Math.abs(v - c), wt = sw[q] * LUT[Math.min(4096, (d * 4096) | 0)]; s += wt * v; n += wt; } }
    O[y * nx + x] = s / n;
  }
  return O;
}
// np.gradient (unit spacing): central inside, one-sided at the edges -> slope length
function slopeLen(H, nx, ny) {
  const S = new Float64Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const k = y * nx + x, gx = x === 0 ? H[k + 1] - H[k] : x === nx - 1 ? H[k] - H[k - 1] : (H[k + 1] - H[k - 1]) / 2;
    const gy = y === 0 ? H[k + nx] - H[k] : y === ny - 1 ? H[k] - H[k - nx] : (H[k + nx] - H[k - nx]) / 2;
    S[k] = Math.hypot(gx, gy);
  }
  return S;
}
function dilateCross(M, nx, ny) { const O = new Uint8Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x; O[k] = M[k] || (x > 0 && M[k - 1]) || (x < nx - 1 && M[k + 1]) || (y > 0 && M[k - nx]) || (y < ny - 1 && M[k + nx]) ? 1 : 0; }
  return O; }
// soften only where the slope passes maxdeg (and 2 cells round it), up to it times. Same as blurring all (sigma 1)
// and keeping the blur there, but only those cells are blurred.
const G1 = (() => { const w = []; let s = 0; for (let i = -4; i <= 4; i++) { const v = Math.exp(-0.5 * i * i); w.push(v); s += v; } return w.map(v => v / s); })();
function slopeFix(H, nx, ny, maxdeg = 55, it = 60) {   // (same result as before: after the first pass only cells next to changed ones are looked at again)
  const t = Math.tan(maxdeg * Math.PI / 180) * PX, refl = (i, n) => { while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - i - 1; return i; }, N = nx * ny;
  const sAt = k => { const x = k % nx, y = (k - x) / nx, gx = x === 0 ? H[k + 1] - H[k] : x === nx - 1 ? H[k] - H[k - 1] : (H[k + 1] - H[k - 1]) / 2;
    const gy = y === 0 ? H[k + nx] - H[k] : y === ny - 1 ? H[k] - H[k - nx] : (H[k + nx] - H[k - nx]) / 2; return Math.hypot(gx, gy); };
  H = Float64Array.from(H);
  const mark = new Int32Array(N).fill(-1), grow = (list, tag) => { const o = []; for (const k of list) { const x = k % nx;   // the cross round each cell, once
      for (const q of [k, x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k >= nx ? k - nx : -1, k < N - nx ? k + nx : -1]) if (q >= 0 && mark[q] !== tag) { mark[q] = tag; o.push(q); } } return o; };
  let cand = null, tag = 0;
  for (let i = 0; i < it; i++) {
    const bad = []; if (cand) { for (const k of cand) if (sAt(k) > t) bad.push(k); } else for (let k = 0; k < N; k++) if (sAt(k) > t) bad.push(k);
    if (!bad.length) break;
    const D = grow(grow(bad, ++tag), ++tag), vs = new Float64Array(D.length);
    for (let j = 0; j < D.length; j++) { const k = D[j], x = k % nx, y = (k - x) / nx; let a = 0;
      if (x >= 4 && x < nx - 4 && y >= 4 && y < ny - 4) { for (let dy = -4; dy <= 4; dy++) { const o = k + dy * nx; let b = 0; for (let dx = -4; dx <= 4; dx++) b += G1[dx + 4] * H[o + dx]; a += G1[dy + 4] * b; } }
      else for (let dy = -4; dy <= 4; dy++) { const o = refl(y + dy, ny) * nx; let b = 0; for (let dx = -4; dx <= 4; dx++) b += G1[dx + 4] * H[o + refl(x + dx, nx)]; a += G1[dy + 4] * b; }
      vs[j] = a; }
    for (let j = 0; j < D.length; j++) H[D[j]] = vs[j];
    cand = grow(D, ++tag);
  }
  return H;
}
// flat square min / max filter (size s, reflect edges)
function minmax(A, nx, ny, s, isMax) {
  const r0 = Math.floor(s / 2), r1 = s - 1 - r0, refl = (i, n) => { while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - i - 1; return i; };
  const pick = isMax ? Math.max : Math.min, T = new Float64Array(nx * ny), O = new Float64Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let v = A[y * nx + refl(x - r1, nx)]; for (let d = -r1 + 1; d <= r0; d++) v = pick(v, A[y * nx + refl(x + d, nx)]); T[y * nx + x] = v; }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let v = T[refl(y - r1, ny) * nx + x]; for (let d = -r1 + 1; d <= r0; d++) v = pick(v, T[refl(y + d, ny) * nx + x]); O[y * nx + x] = v; }
  return O;
}
// scipy's size-5 footprint is centred at index 2 (r0 = r1 = 2); opening = max(min(A)), closing = min(max(A))
const opening = (A, nx, ny, s) => minmax(minmax(A, nx, ny, s, false), nx, ny, s, true);
const closing = (A, nx, ny, s) => minmax(minmax(A, nx, ny, s, true), nx, ny, s, false);
function pctl(vals, p) { const b = Float64Array.from(vals).sort(); const k = (b.length - 1) * p / 100, f = Math.floor(k), c = Math.min(f + 1, b.length - 1); return b[f] + (b[c] - b[f]) * (k - f); }

// ---------------------------------------------------------------- Poisson solve with mirror edges (DCT-II, orthonormal)
const dctMats = {};
function dctMat(n) { if (dctMats[n]) return dctMats[n]; const C = new Float64Array(n * n);
  for (let k = 0; k < n; k++) { const s = Math.sqrt((k ? 2 : 1) / n); for (let i = 0; i < n; i++) C[k * n + i] = s * Math.cos(Math.PI * k * (2 * i + 1) / (2 * n)); }
  return dctMats[n] = C; }
function dct2(A, nx, ny, inv) {
  const Cx = dctMat(nx), Cy = dctMat(ny), T = new Float64Array(nx * ny), O = new Float64Array(nx * ny);
  for (let y = 0; y < ny; y++) { const o = y * nx;            // along rows
    for (let k = 0; k < nx; k++) { let s = 0; if (inv) for (let i = 0; i < nx; i++) s += Cx[i * nx + k] * A[o + i]; else { const c = k * nx; for (let i = 0; i < nx; i++) s += Cx[c + i] * A[o + i]; } T[o + k] = s; } }
  for (let k = 0; k < ny; k++) { const ok = k * nx;           // along columns
    for (let i = 0; i < ny; i++) { const c = inv ? Cy[i * ny + k] : Cy[k * ny + i], oi = i * nx; if (c === 0) continue; for (let x = 0; x < nx; x++) O[ok + x] += c * T[oi + x]; } }
  return O;
}
function poisson(gx, gy, nx, ny) {
  const div = new Float64Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x;
    div[k] = (x ? gx[k] - gx[k - 1] : gx[k]) + (y ? gy[k] - gy[k - nx] : gy[k]); }
  const F = dct2(div, nx, ny, false);
  for (let y = 0; y < ny; y++) { const wy = 2 * Math.cos(Math.PI * y / ny) - 2;
    for (let x = 0; x < nx; x++) { const k = y * nx + x; F[k] = k ? F[k] / (wy + 2 * Math.cos(Math.PI * x / nx) - 2) : 0; } }
  return dct2(F, nx, ny, true);
}
function fwd(D, nx, ny) { const gx = new Float64Array(nx * ny), gy = new Float64Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x; if (x < nx - 1) gx[k] = D[k + 1] - D[k]; if (y < ny - 1) gy[k] = D[k + nx] - D[k]; }
  return [gx, gy]; }

// ---------------------------------------------------------------- round 7
// dep: depth model output (518 x 518, larger = nearer); grey: photo on the grid (0..1). say(text) reports the step.
async function sculpt(dep, grey, say = () => {}, o = {}) {
  const det = o.detail || 1;   // 1 = round 7; more lifts the fine lines from the photo's light and smooths less
  const nx = NX, ny = NY, N = nx * ny, ins = inside(), th = o.th || 0.42, top = TOP;
  await say('depth'); const d = o.depGrid || resize(dep, DSIZE, DSIZE, nx, ny, false);   // depGrid: depth already on the grid (close-ups fused, stretch taken out)
  let lo = Infinity, hi = -Infinity; for (const v of d) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > lo)) throw new Error('flat depth');
  const dn = Float64Array.from(d, v => (v - lo) / (hi - lo));
  const m = Float64Array.from(gauss(Float64Array.from(dn, v => v > th ? 1 : 0), nx, ny, 5), v => clamp((v - 0.3) / 0.4, 0, 1));
  let D = Float64Array.from(dn, (v, k) => Math.max(v - th, 0) * m[k] * nx * 0.06);
  D = gauss(D, nx, ny, 1.2);
  let [gx, gy] = fwd(D, nx, ny);
  const a = 0.06;
  for (let k = 0; k < N; k++) { const mag = Math.hypot(gx[k], gy[k]) + 1e-9, att = Math.log1p(mag / a) * a / mag; gx[k] *= att; gy[k] *= att; }
  await say('detail');
  const sm = det > 1 ? bilateral(grey, nx, ny, 0.07 / det, 4 / det) : bilateral(grey, nx, ny, 0.07, 4);
  const s1 = gauss(sm, nx, ny, 1.5), s14 = gauss(sm, nx, ny, 14), g1 = gauss(grey, nx, ny, 1), g4 = gauss(grey, nx, ny, 4), band = new Float64Array(N);
  for (let k = 0; k < N; k++) { const mid = s1[k] - s14[k]; let fine = g1[k] - g4[k]; if (Math.abs(fine) <= 0.02) fine *= 0.3; band[k] = det * Math.tanh(mid * 6) / 6 + 0.45 * det * det * Math.tanh(fine * 8) / 8; }
  const [bx, by] = fwd(band, nx, ny);
  for (let k = 0; k < N; k++) { const w = m[k] * 0.9; gx[k] += bx[k] * w; gy[k] += by[k] * w; }
  await say('solve');
  let H = poisson(gx, gy, nx, ny);
  const bgs = []; for (let k = 0; k < N; k++) if (m[k] < 0.05 && ins[k]) bgs.push(H[k]);
  let bgv; if (bgs.length) bgv = pctl(bgs, 50); else { bgv = Infinity; for (const v of H) bgv = Math.min(bgv, v); }
  for (let k = 0; k < N; k++) { const v = (m[k] > 0.02 ? H[k] - bgv : 0) * clamp(m[k] * 3, 0, 1); H[k] = Math.max(v, 0); }
  H = gauss(H, nx, ny, 0.7);
  await say('shape');
  H = slopeFix(H, nx, ny); for (let k = 0; k < N; k++) H[k] *= ins[k];
  const iv = []; for (let k = 0; k < N; k++) if (ins[k]) iv.push(H[k]);
  const p = pctl(iv, 99.8) || 1;
  for (let k = 0; k < N; k++) H[k] = clamp(H[k] / p * top, 0, top);
  H = slopeFix(H, nx, ny); for (let k = 0; k < N; k++) H[k] *= ins[k];
  return { H, mask: m };
}
let ovalC = null;
function oval() {               // the face oval, its soft weight and the dome: the same for every photo
  if (ovalC) return ovalC; const nx = NX, ny = NY, N = nx * ny, E = new Float64Array(N), Dm = new Float64Array(N), r2 = new Float64Array(N);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x;
    r2[k] = ((x - 280) / 125) ** 2 + ((y - 360) / 165) ** 2; E[k] = r2[k] < 1 ? 1 : 0;
    const r2d = ((x - 280) / 125) ** 2 + ((y - 350) / 155) ** 2; Dm[k] = 0.35 * clamp(1 - r2d / 1.3, 0, 1) ** 2; }
  const Sf = gauss(E, nx, ny, 20); let sfm = 0; for (const v of Sf) sfm = Math.max(sfm, v); for (let k = 0; k < N; k++) Sf[k] /= sfm;
  return ovalC = { r2, Sf, D: gauss(Dm, nx, ny, 10) };
}
// round 7's finish: soft dome on the face oval, face highest point 1.8 mm, slopes again, small spikes clipped
async function finish(H0, say = () => {}) {
  const nx = NX, ny = NY, N = nx * ny, ins = inside(), top = TOP;
  const { r2, Sf, D } = oval();
  const Hi = Float64Array.from(H0, (v, k) => v * ins[k]), Hn = gauss(Hi, nx, ny, 2);
  let H = new Float64Array(N);
  for (let k = 0; k < N; k++) { const Hd = Hi[k] - Hn[k]; H[k] = Math.max(Hn[k] * (0.70 + 0.30 * Sf[k]) + D[k] + Hd * (1.2 - 0.2 * Sf[k]), 0) * ins[k]; }
  await say('finish'); H = slopeFix(H, nx, ny);
  const fmax = () => { let f = 0; for (let k = 0; k < N; k++) if (r2[k] < 0.8 && H[k] > f) f = H[k]; return f || 1; };
  let f = fmax(); for (let k = 0; k < N; k++) H[k] *= top / f;
  f = fmax(); for (let k = 0; k < N; k++) H[k] *= top / f;
  for (let k = 0; k < N; k++) H[k] = clamp(H[k], 0, top);
  await say('smooth'); H = slopeFix(H, nx, ny); for (let k = 0; k < N; k++) H[k] *= ins[k];
  const op = opening(H, nx, ny, 5); for (let k = 0; k < N; k++) H[k] = Math.min(H[k], op[k] + 0.04);
  const cl = closing(H, nx, ny, 5); for (let k = 0; k < N; k++) H[k] = Math.max(H[k], cl[k] - 0.04) * ins[k];
  return H;
}


// ---------------------------------------------------------------- Tank's steps (Dec 22): close-ups, stretch, pupils, light fur, border
// eyes: {L, R} in grid cells (L on the left). d = eye gap in cells.
const smooth3 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function eyeGap(e) { return Math.max(8, Math.hypot(e.R.x - e.L.x, e.R.y - e.L.y)); }
// close-up boxes on the grid: each eye, the nose, the mouth (square cells, clipped to the grid)
function tileBoxes(e) {
  const d = eyeGap(e), mx = (e.L.x + e.R.x) / 2, my = (e.L.y + e.R.y) / 2, out = [];
  const add = (name, cx, cy, sz) => { sz = Math.round(Math.min(sz, NX, NY)); let x0 = Math.round(cx - sz / 2), y0 = Math.round(cy - sz / 2);
    x0 = clamp(x0, 0, NX - sz); y0 = clamp(y0, 0, NY - sz); if (sz >= 48) out.push({ name, x0, y0, sz }); };
  add('eyeL', e.L.x, e.L.y, 0.8 * d); add('eyeR', e.R.x, e.R.y, 0.8 * d);
  add('nose', mx, my + 0.8 * d, 1.1 * d);
  return out;
}
// the model's input for one box of the crop picture (rgba cw x ch maps onto the grid)
function tileInput(rgba, cw, ch, b) {
  const kx = cw / NX, ky = ch / NY, x0 = Math.floor(b.x0 * kx), y0 = Math.floor(b.y0 * ky), w = Math.max(8, Math.round(b.sz * kx)), h = Math.max(8, Math.round(b.sz * ky));
  const sub = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const sx = clamp(x0 + i, 0, cw - 1), sy = clamp(y0 + j, 0, ch - 1), q = (sy * cw + sx) * 4, o = (j * w + i) * 4;
    sub[o] = rgba[q]; sub[o + 1] = rgba[q + 1]; sub[o + 2] = rgba[q + 2]; sub[o + 3] = 255; }
  return inputs(sub, w, h).x;
}
// blend the close-ups' slopes into the whole picture's depth (each close-up fitted to the whole first), low tones kept from the whole
function fuseTiles(base, tiles) {
  const nx = NX, ny = NY, N = nx * ny; let [gx, gy] = fwd(base, nx, ny); const bs = gauss(base, nx, ny, 3);
  let lo = Infinity, hi = -Infinity; for (const v of base) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (const t of tiles) {
    const { x0, y0, sz } = t, d = resize(t.dep, DSIZE, DSIZE, sz, sz, false), ds = gauss(Float64Array.from(d), sz, sz, 3);
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;           // least squares a*tile + b = whole, on the nearer half (the face, not the wall)
    for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) { const r = bs[(y0 + j) * nx + x0 + i]; if (r < lo + 0.45 * (hi - lo)) continue; const v = ds[j * sz + i]; n++; sx += v; sy += r; sxx += v * v; sxy += v * r; }
    if (n < sz * sz * 0.2) continue;
    const den = n * sxx - sx * sx; if (!(den > 1e-9)) continue; const a = (n * sxy - sx * sy) / den; if (!(a > 0)) continue;
    const fw = sz * 0.15;
    for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) {
      const w = smooth3(Math.min(i, j, sz - 1 - i, sz - 1 - j) / fw), k = (y0 + j) * nx + x0 + i, q = j * sz + i;
      const tx = i < sz - 1 ? (d[q + 1] - d[q]) * a : 0, ty = j < sz - 1 ? (d[q + sz] - d[q]) * a : 0;
      gx[k] = gx[k] * (1 - w) + tx * w; gy[k] = gy[k] * (1 - w) + ty * w;
    }
  }
  const G = poisson(gx, gy, nx, ny), df = new Float64Array(N); for (let k = 0; k < N; k++) df[k] = base[k] - G[k];
  const low = gauss(df, nx, ny, 40); for (let k = 0; k < N; k++) G[k] += low[k];
  return G;
}
// take out the close-up stretch: things near the lens (nose) shrink, things further back (ears) grow. Eyes stay put.
// D: depth on the grid (larger = nearer); arrays to move with it. Returns the moved arrays (D first).
function unstretch(D, e, arrs, P = 0.75) {
  const nx = NX, ny = NY, N = nx * ny; let lo = Infinity, hi = -Infinity; for (const v of D) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const dn = Float64Array.from(D, v => (v - lo) / (hi - lo || 1)), c = 5;
  const ez = (e.L && e.R) ? (dn[clamp(Math.round(e.L.y), 0, ny - 1) * nx + clamp(Math.round(e.L.x), 0, nx - 1)] + dn[clamp(Math.round(e.R.y), 0, ny - 1) * nx + clamp(Math.round(e.R.x), 0, nx - 1)]) / 2 : 0.7;
  const s0 = Math.pow((1 + c) / (ez + c), P), sm = gauss(Float64Array.from(dn, v => Math.pow((1 + c) / (v + c), P) / s0), nx, ny, 6);
  const smo = gauss(dn, nx, ny, 8); let best = -1, cx = nx / 2, cy = ny / 2;      // centre: the nearest point (nose)
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const v = smo[y * nx + x]; if (v > best) { best = v; cx = x; cy = y; } }
  const sx = new Float64Array(N), sy = new Float64Array(N);
  const samp = (A, x, y) => { x = clamp(x, 0, nx - 1.001); y = clamp(y, 0, ny - 1.001); const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * nx + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + nx] * (1 - u) + A[k + nx + 1] * u) * v; };
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x, X = x - cx, Y = y - cy; let px = x, py = y;
    for (let it = 0; it < 40; it++) { const s = samp(sm, px, py); px = 0.6 * px + 0.4 * (cx + X / s); py = 0.6 * py + 0.4 * (cy + Y / s); }
    sx[k] = px; sy[k] = py; }
  return arrs.map(A => { const O = new Float64Array(N); for (let k = 0; k < N; k++) O[k] = samp(A, sx[k], sy[k]); return O; });
}
// whole head look for pets: no face oval or dome, the head as the depth tool sees it, highest point TOP
async function finishWhole(H0, say = () => {}) {
  const nx = NX, ny = NY, N = nx * ny, ins = inside(); let H = Float64Array.from(H0, (v, k) => v * ins[k]);
  await say('finish'); H = slopeFix(H, nx, ny);
  const iv = []; for (let k = 0; k < N; k++) if (ins[k] && H[k] > 0) iv.push(H[k]);
  const p = (iv.length ? pctl(iv, 99.7) : 1) || 1; for (let k = 0; k < N; k++) H[k] = clamp(H[k] / p * TOP, 0, TOP);
  await say('smooth'); H = slopeFix(H, nx, ny); for (let k = 0; k < N; k++) H[k] *= ins[k];
  const op = opening(H, nx, ny, 5); for (let k = 0; k < N; k++) H[k] = Math.min(H[k], op[k] + 0.04);
  const cl = closing(H, nx, ny, 5); for (let k = 0; k < N; k++) H[k] = Math.max(H[k], cl[k] - 0.04) * ins[k];
  return H;
}
// light fur raised (pets): the light patches stand 0.2 mm proud with a soft edge, inside the subject only
function lightPatches(H, grey, mask, up = 0.2, sat = null) {
  const nx = NX, ny = NY, N = nx * ny, g = gauss(Float64Array.from(grey, (v, k) => sat ? clamp(v - 0.9 * sat[k] + 0.3, 0, 1) : v), nx, ny, 2), vals = [];
  for (let k = 0; k < N; k++) if (mask[k] > 0.5) vals.push(g[k]);
  if (vals.length < 500) return H;
  const hist = new Float64Array(64); for (const v of vals) hist[clamp(Math.floor(v * 64), 0, 63)]++;   // Otsu split of the subject's tones
  let tot = vals.length, sum = 0; for (let i = 0; i < 64; i++) sum += i * hist[i];
  let wB = 0, sB = 0, best = -1, th = 32; for (let i = 0; i < 64; i++) { wB += hist[i]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += i * hist[i];
    const mB = sB / wB, mF = (sum - sB) / wF, b = wB * wF * (mB - mF) ** 2; if (b > best) { best = b; th = i; } }
  const t = (th + 0.5) / 64, W0 = new Float64Array(N); for (let k = 0; k < N; k++) W0[k] = smooth3((g[k] - t) / 0.08) * clamp(mask[k] * 2 - 0.5, 0, 1);
  const Wg = gauss(W0, nx, ny, 3.5), W = new Float64Array(N); for (let k = 0; k < N; k++) W[k] = smooth3((Wg[k] - 0.5) / 0.3);   // specks gone, edges smooth
  if (up === 'mask') return W;
  const Ws = gauss(W, nx, ny, 2.2), O = new Float64Array(N), Wb = gauss(W, nx, ny, 3), gr = new Float64Array(N); let gm = 0;
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const k = y * nx + x; gr[k] = Math.hypot(Wb[k + 1] - Wb[k - 1], Wb[k + nx] - Wb[k - nx]); if (gr[k] > gm) gm = gr[k]; }
  for (let k = 0; k < N; k++) O[k] = H[k] > 0 ? Math.max(0, H[k] + up * Ws[k] - 0.3 * up * smooth3((gr[k] / (gm || 1) - 0.25) / 0.5) * (1 - Ws[k])) : H[k];   // and a fine line along its edge, on the dark side
  return O;
}
// the edge of a light blaze up the forehead as one clean long groove (Tank's stripe), not the ragged colour edge
function stripeLines(H, b, amt) {   // the blaze (a light stripe up the face, like Tank's): found as one region, then raised a little as a soft step
  const nx = NX, ny = NY, N = nx * ny, e = b.e; if (!e || !b.sat) return H;
  const d = eyeGap(e), mx = Math.round((e.L.x + e.R.x) / 2), my = (e.L.y + e.R.y) / 2, O = Float64Array.from(H);
  const M = b.blaze !== undefined ? b.blaze : (b.blaze = (() => {   // low colour round a seed above the eyes, held to a box between the eyes
    const gs = gauss(b.sat, nx, ny, 2), y0 = Math.max(1, Math.round(my - 1.0 * d)), y1 = Math.min(ny - 2, Math.round(my + 0.45 * d)), x0 = Math.max(1, Math.round(mx - 0.45 * d)), x1 = Math.min(nx - 2, Math.round(mx + 0.45 * d));
    const sy = clamp(Math.round(my - 0.45 * d), 3, ny - 4); if (mx < 3 || mx > nx - 4) return null; let sv = 0, sn = 0; for (let y = sy - 3; y <= sy + 3; y++) for (let x = mx - 3; x <= mx + 3; x++) { sv += gs[y * nx + x]; sn++; } sv /= sn;
    const vals = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) vals.push(gs[y * nx + x]); vals.sort((p, q) => p - q);
    const hi = vals[Math.floor(0.75 * vals.length)]; if (hi - sv < 0.2) return null;   // no clear light stripe: leave the face alone
    const t = sv + 0.25 * (hi - sv), F = new Float64Array(N), st = [sy * nx + mx]; F[st[0]] = 1; let area = 0;
    while (st.length) { const k = st.pop(), x = k % nx, y = (k - x) / nx; area++;
      for (const q of [k - 1, k + 1, k - nx, k + nx]) { const qx = q % nx, qy = (q - qx) / nx; if (qx < x0 || qx > x1 || qy < y0 || qy > y1 || F[q] || gs[q] >= t) continue; F[q] = 1; st.push(q); } }
    if (area > 0.45 * (x1 - x0 + 1) * (y1 - y0 + 1) || area < 0.1 * d * d) return null;   // spilled over the whole face, or only a speck
    let G = gauss(F, nx, ny, 8); for (let k = 0; k < N; k++) G[k] = G[k] > 0.5 ? 1 : 0;   // round off the spurs: long smooth edges, like hand-drawn ones
    G = gauss(G, nx, ny, 3); const yb = Math.max(...Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).filter(y => { for (let x = x0; x <= x1; x++) if (F[y * nx + x]) return true; return false; }));
    for (let y = 0; y < ny; y++) { const f = smooth3((yb - y) / (0.3 * d)); for (let x = 0; x < nx; x++) G[y * nx + x] *= f; }   // fades out toward the nose, like the hand-made one
    return G; })());
  if (!M) return H;
  const Hs = gauss(H, nx, ny, 3);   // on the stripe the fur is calmer (white fur shows less), as on the hand-made one
  for (let k = 0; k < N; k++) if (H[k] > 0 && M[k] > 0) O[k] = H[k] + M[k] * (0.7 * (Hs[k] - H[k]) + 0.28 * amt);
  return O;
}
// the nose leather: the pad round and above the two nostrils, given a fine pebbled skin like a real dog's nose
function noseSkin(H, b, amt) {
  const nx = NX, ny = NY, N = nx * ny, e = b.e; if (!e || !b.grey) return H;
  const d = eyeGap(e), mx = (e.L.x + e.R.x) / 2, my = (e.L.y + e.R.y) / 2;
  if (b.hr && !b.noseH) { const seen = new Uint8Array(N), cs = [];   // the nose from its two nostrils: the two biggest holes in the nose zone, side by side
    for (let k0 = 0; k0 < N; k0++) { if (seen[k0] || b.hr[k0] < 0.3) continue; const st = [k0]; seen[k0] = 1; let c = 0, sx = 0, sy = 0;
      while (st.length) { const k = st.pop(), x = k % nx, y = (k - x) / nx; c++; sx += x; sy += y; for (const q of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (q >= 0 && q < N && !seen[q] && b.hr[q] >= 0.3) { seen[q] = 1; st.push(q); } }
      const x = sx / c, y = sy / c; if (c > 4 && y > my + 0.3 * d && y < my + 1.5 * d && Math.abs(x - mx) < 0.6 * d) cs.push({ c, x, y }); }
    cs.sort((p, q) => q.c - p.c);
    b.noseH = 1; b.nose = null; if (cs.length >= 2) { const [A, B] = cs[0].x < cs[1].x ? [cs[0], cs[1]] : [cs[1], cs[0]], lx = A.x, ly = A.y, rx = B.x, ry = B.y, sp = Math.hypot(rx - lx, ry - ly), cx = (lx + rx) / 2, cy = (ly + ry) / 2 - 0.2 * sp;
      const ok = sp > 0.2 * d && sp < 0.5 * d && Math.abs(ly - ry) < 0.08 * d && Math.max(A.c, B.c) < 3 * Math.min(A.c, B.c) && (ly + ry) / 2 > my + 0.5 * d, M2 = new Float64Array(N), M1 = new Float64Array(N), hb = gauss(b.hr, nx, ny, 3);   // a pair the right size, level and alike only (a raccoon's eye patch and nose ball, a cat's whisker pad fooled it)
      if (ok) for (let k = 0; k < N; k++) { const x = k % nx, y = (k - x) / nx, el = ((x - cx) / (0.9 * sp)) ** 2 + ((y - cy) / (0.7 * sp)) ** 2; M1[k] = smooth3((el - 0.9) / 0.16) * smooth3((1.6 - el) / 0.5); M2[k] = smooth3((1 - el) / 0.4) * (1 - smooth3((hb[k] - 0.04) / 0.2)); } if (ok) { b.nose = M2; b.noseG = { x: cx, y0: (ly + ry) / 2, y1: (ly + ry) / 2 + 0.89 * sp, w: 0.052 * sp, P: M1 }; } } }   // not on the nostrils' rims: they stay smooth and round
  const M = b.nose; if (!M || !(amt > 0)) return H;   // only a nose found from its two nostrils gets pebbles (a guess put them on a cat's cheek)
  const P0 = new Float64Array(N); for (let k = 0; k < N; k++) { let h = (k * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; P0[k] = (h & 1023) / 1023 - 0.5; }
  const a = gauss(P0, nx, ny, 0.9), c = gauss(P0, nx, ny, 2.2); let sd = 0; for (let k = 0; k < N; k++) { a[k] -= c[k]; sd += a[k] * a[k]; } sd = Math.sqrt(sd / N) || 1;
  const O = Float64Array.from(H); for (let k = 0; k < N; k++) if (M[k] > 0.01 && H[k] > 0.05) O[k] = Math.max(0.02, H[k] + 0.007 * amt * M[k] * Math.max(-1.5, Math.min(1.5, a[k] / sd)));
  const G = b.noseG; if (G && G.P) for (let k = 0; k < N; k++) if (O[k] > 0.05) O[k] = Math.max(0.02, O[k] - 0.07 * amt * G.P[k]);   // the muzzle dips just round the pad: a crisp rim (lifting the pad ran into the top)
  if (G) for (let y = Math.floor(G.y0); y <= Math.ceil(G.y1) && y < ny; y++) for (let x = Math.floor(G.x - 6); x <= Math.ceil(G.x + 6); x++) {   // the groove down the middle of the nose, to the lip
    const k = y * nx + x, t = (y - G.y0) / (G.y1 - G.y0), r = (x - G.x) / Math.max(1.2, G.w); if (!(O[k] > 0.05)) continue; O[k] = Math.max(0.02, O[k] - 0.2 * amt * Math.exp(-r * r) * smooth3(t / 0.25) * smooth3((1 - t) / 0.25)); }
  return O;
}
// an almond round the eye (pointed corners, wider than tall): 1 on its edge, less inside. R: its half height
function almond(X, Y, R) { X /= 1.55 * R; Y /= R; return (Math.abs(Y) + Math.sqrt(Y * Y + 4 * X * X)) / 2; }
// pupils: a bowl with its deepest point low, and a small bead for the glint (top left, where the light comes from)
function pupils(H, grey, e, o = {}) {
  if (o.lift && o.calm) o = { ...o, calm: Float64Array.from(o.calm) };
  const LF = new Float64Array(NX * NY);   // how much each point was lifted, so press-safe can look past it
  let BD = null;   // how far each point is from the background, so the eye's lift fades out before the head's edge
  if (o.lift && o.calm) { const nx = NX, ny = NY; BD = new Float32Array(nx * ny); for (let q = 0; q < nx * ny; q++) BD[q] = H[q] > 0 ? 1e9 : 0;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const q = y * nx + x; if (x) BD[q] = Math.min(BD[q], BD[q - 1] + 1); if (y) BD[q] = Math.min(BD[q], BD[q - nx] + 1, x ? BD[q - nx - 1] + 1.41 : 1e9, x < nx - 1 ? BD[q - nx + 1] + 1.41 : 1e9); }
    for (let y = ny - 1; y >= 0; y--) for (let x = nx - 1; x >= 0; x--) { const q = y * nx + x; if (x < nx - 1) BD[q] = Math.min(BD[q], BD[q + 1] + 1); if (y < ny - 1) BD[q] = Math.min(BD[q], BD[q + nx] + 1, x < nx - 1 ? BD[q + nx + 1] + 1.41 : 1e9, x ? BD[q + nx - 1] + 1.41 : 1e9); }
    const dd = eyeGap(e); for (let q = 0; q < nx * ny; q++) BD[q] = smooth3((BD[q] - 0.03 * dd) / (0.1 * dd)); BD = gauss(BD, nx, ny, 4); }   // a soft fade, not the mask's stair steps   // the lift works on its own copy, so a second pass starts clean
  const nx = NX, ny = NY, N = nx * ny, d = eyeGap(e), O = Float64Array.from(H), g = gauss(Float64Array.from(grey), nx, ny, 1), found = [];
  for (const p of [e.L, e.R]) {
    const R0 = Math.round(0.3 * d), cx = Math.round(p.x), cy = Math.round(p.y); let mean = 0, n = 0, mn = 1, mx2 = cx, my2 = cy;
    for (let y = cy - R0; y <= cy + R0; y++) for (let x = cx - R0; x <= cx + R0; x++) { if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const v = g[y * nx + x]; mean += v; n++;
      if ((x - cx) ** 2 + (y - cy) ** 2 < (0.12 * d) ** 2 && v < mn) { mn = v; mx2 = x; my2 = y; } }
    mean /= n || 1; const cut = mn + 0.5 * (mean - mn); let area = 0, ax = 0, ay = 0, axx = 0, ayy = 0;     // the dark spot round the darkest point near the dot
    for (let y = cy - R0; y <= cy + R0; y++) for (let x = cx - R0; x <= cx + R0; x++) { if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      if ((x - mx2) ** 2 + (y - my2) ** 2 < (0.22 * d) ** 2 && g[y * nx + x] < cut) { area++; ax += x; ay += y; axx += x * x; ayy += y * y; } }
    const sx = area ? Math.sqrt(Math.max(1, axx / area - (ax / area) ** 2)) : 1, sy = area ? Math.sqrt(Math.max(1, ayy / area - (ay / area) ** 2)) : 1;
    const tall = o.slit ? clamp((Math.max(sy / sx, o.tallMin || 0) - 1.25) / 0.5, 0, 1) * 1.2 : 0;   // a cat's pupil is taller than wide: narrow the bowl to match
    const r = o.rfix || clamp(Math.sqrt(area / Math.PI), (o.rmin || 0.06) * d, (o.rmax || 0.16) * d), ux = area ? ax / area : mx2, uy = area ? ay / area : my2;
    const deep = o.deep ?? 0.22, bead = o.bead ?? 0.07, ball = o.ball ?? 0, lid = o.lid ?? 0, sock = o.sock ?? 0, RB = (o.rb ?? 1.12) * r;
    if (o.hand) {   // the eye as done by hand for Tank: the calm skin closed over the opening, an eyeball sunk a little under the lids,
      // a big pupil bowl deepest low, the shine dot raised back up near the eyeball, a rolled upper lid and a fold above it
      const side = Math.sign((e.L.x + e.R.x) / 2 - p.x) || 1, k = d / 294, ir = r, a = (o.aw ?? 1.2) * ir, bh = (o.ah ?? 0.86) * ir, pr = (o.pf ?? 0.86) * ir, RB2 = 1.6 * ir, pcx = ux, pcy = uy - (o.pup ?? 0.08) * ir, ext = Math.ceil(a + 22 * k + 3);
      const ec = Math.ceil(1.7 * (a + 20 * k) + 3), cc = Math.round(uy) * nx + Math.round(ux);
      if (o.lift && o.calm && H[cc] > 0) { const want = Math.max(0, o.lift - o.calm[cc]), sg = 0.3 * d, el = Math.ceil(2.2 * sg);   // room for a deep pupil: the eye's mound comes up a little, softly, like the hand-made one
        if (want > 0) for (let y = Math.floor(uy - el); y <= uy + el; y++) for (let x = Math.floor(ux - el); x <= ux + el; x++) { if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const q = y * nx + x; if (!(H[q] > 0)) continue;
          const g2 = Math.exp(-((x - ux) ** 2 + (y - uy) ** 2) / (sg * sg)) * BD[q]; O[q] += want * g2;   // and stays under the top, where the knee would flatten its fur into streaks
          o.calm[q] += want * g2; LF[q] += want * g2; } }   // fades out toward the head's edge
      if (o.calm) for (let y = Math.floor(uy - ec); y <= uy + ec; y++) for (let x = Math.floor(ux - ec); x <= ux + ec; x++) {   // smooth relief round and over the eye
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const q = y * nx + x; if (!(H[q] > 0)) continue;
        const t = Math.hypot((x - ux) / (a + 20 * k), (y - uy) / (bh + 20 * k)); O[q] += smooth3((1.25 - t) / 0.5) * (o.calm[q] - O[q]) - sock * smooth3((1.6 - t) / 0.8); }
      let gx = pcx - 0.3 * pr, gy = pcy - 0.35 * pr, gb = -1, gm = 0, gn = 0;   // the shine dot: where the photo has its glint, else top left
      for (let y = Math.floor(pcy - pr); y <= pcy + pr; y++) for (let x = Math.floor(pcx - pr); x <= pcx + pr; x++) { if (x < 0 || y < 0 || x >= nx || y >= ny || Math.hypot(x - pcx, y - pcy) > 0.8 * pr) continue;
        const v = g[y * nx + x]; gm += v; gn++; if (v > gb) { gb = v; if (Math.hypot(x - pcx, y - pcy) < 0.7 * pr) { gx = x; gy = y; } } }
      if (gn && gb - gm / gn < 0.12) { gx = pcx - 0.3 * pr; gy = pcy - 0.35 * pr; }
      const ap = o.ap ?? 0.38, sq = 1 + tall * (o.slitK ?? 1), c0 = O[Math.round(uy) * nx + Math.round(ux)] || 0, dp = Math.min(deep, Math.max(0.6 * c0, c0 - 0.06));   // never through the floor
      const ey = Math.max(ext, o.brow ? 3.4 * bh : 0), ex = Math.max(ext, o.brow ? 2.6 * a : 0);
      for (let y = Math.floor(uy - ey); y <= uy + ext; y++) for (let x = Math.floor(ux - ex); x <= ux + ex; x++) {
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const q = y * nx + x; if (!(H[q] > 0)) continue;
        const dx = x - ux, dy = y - uy, dist = Math.hypot(dx, dy) + 1e-6, sb = 1 / Math.hypot(dx / dist / a, dy / dist / bh) - dist;   // + inside the opening
        const up = clamp((uy + 8 * k - y) / (16 * k), 0, 1), hb = O[q];
        const taper = 0.35 + 0.65 * clamp(1 - (Math.abs(dx) / (a + 4 * k)) ** 2, 0, 1);   // lids thin out toward the corners
        let notch = 0; if (o.corner) for (const [sd, len, dip] of (o.inner ? [[side, 0.3, 0.35], [-side, 0.25, 0.5]] : [[-side, 0.22, 0.5]])) {   // corner lines: short ones running on from each corner, down and out, like Tank's
          const x0 = ux + sd * 0.92 * a, y0 = uy + 0.12 * bh, x1 = x0 + sd * len * a, y1 = y0 + dip * len * a, vx = x1 - x0, vy = y1 - y0, t = clamp(((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy), 0, 1);
          const dl = Math.hypot(x - x0 - t * vx, y - y0 - t * vy) / ((4.5 - 2 * t) * k); notch -= o.corner * (1 - t) * Math.exp(-dl * dl); }
        if (o.brow) notch += o.brow * Math.exp(-(((x - ux + side * 0.15 * a) / (1.25 * a)) ** 2) - (((y - (uy - 1.9 * bh)) / (0.8 * bh)) ** 2));   // the brow mound over the eye
        const lidH = notch + lid * (Math.exp(-(((sb + 4.5 * k) / (4.6 * k)) ** 2)) * (0.03 + (o.lidUp ?? 0.12) * up) * taper - 0.05 * (o.fold ?? 1) * Math.exp(-(((sb + 15 * k) / (4 * k)) ** 2)) * up);
        const hw = Math.max(1.5 * k, 1.3), w = clamp((sb + hw) / (2 * hw), 0, 1); if (w <= 0) { O[q] = Math.max(0, hb + lidH); continue; }   // at least a couple of cells wide, so the rim doesn't step
        const bl = hb - 0.16 * ball + 0.2 * ball * Math.sqrt(Math.max(0, 1 - (dist / RB2) ** 2));
        const u2 = (x - pcx) * sq / pr, v2 = (y - pcy) / pr - ap, rr = Math.hypot(u2, v2) + 1e-6, cu = u2 / rr, cv = v2 / rr, tb = -ap * cv + Math.sqrt(Math.max(0, 1 - (ap * cu) ** 2));
        const pp = Math.hypot((x - pcx) * sq, y - pcy), pd = pp < pr ? clamp(rr / tb, 0, 1) * pr : pp, qq = clamp((pr + 2 * k - pd) / (pr + 2 * k), 0, 1);
        const irisD = (o.iris ?? 0) * smooth3((ir + 1 - dist) / 2);
        let ev = bl - irisD - dp * (o.flat ? smooth3(qq / o.flat) : 1 - (1 - qq) ** (o.wallP ?? 1.6));   // flat: a steep wall and a flat dark floor, like the hand-made pupil
        const cx2 = x - gx, cy2 = y - gy, c = Math.hypot(cx2 * 0.8 + cy2 * 0.6, (cy2 * 0.8 - cx2 * 0.6) * 0.75), hl = bead * clamp((Math.max((o.glr ?? 4.4) * k, (o.glf ?? 0) * pr, 2.4) - c) / 1.5, 0, 1);   // never smaller than a couple of cells, so it prints
        if (o.dome) { const gr = Math.max((o.glr ?? 4.4) * k, (o.glf ?? 0) * pr, 2.4), t2 = c / gr; if (t2 < 1) ev += bead * Math.min(o.dome, Math.max(0, bl - 0.04 - ev)) * Math.sqrt(1 - t2 * t2); }   // the shine: a round bead standing on the pupil's floor
        else ev = ev * (1 - hl) + (bl - (o.glf ? 0.02 : 0.04)) * hl;
        if (o.groove) { const gw = Math.max(2 * k, 1.6); ev -= o.groove * Math.exp(-(((sb - gw) / gw) ** 2)); }   // a thin groove just inside the lid's roll: the crisp double ring of the hand-made eye
        const v = (hb + lidH) * (1 - w) + (ev + notch) * w; O[q] = v > 0.06 ? v : 0.06 * Math.exp((v - 0.06) / 0.06); }   // a soft floor, no flat cut-off steps
      { const R = Math.ceil(a + 8 * k + 2), x0 = Math.max(1, Math.floor(ux - R)), x1 = Math.min(nx - 2, Math.ceil(ux + R)), y0 = Math.max(1, Math.floor(uy - R)), y1 = Math.min(ny - 2, Math.ceil(uy + R)), W = x1 - x0 + 1;   // one light smoothing pass over the eye: no chipped rims
        for (let pass = 0; pass < (o.passes ?? 0); pass++) { const T = new Float64Array(W * (y1 - y0 + 1));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = y * nx + x; let sm = 0, sw = 0;
            for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q2 = q + j * nx + i; if (!(H[q2] > 0)) continue; const wt = (2 - Math.abs(i)) * (2 - Math.abs(j)); sm += wt * O[q2]; sw += wt; }
            T[(y - y0) * W + x - x0] = sw ? sm / sw : O[q]; }
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = y * nx + x; if (!(H[q] > 0)) continue; const t = Math.hypot((x - ux) / R, (y - uy) / R), f = smooth3((1 - t) / 0.25); O[q] += f * (T[(y - y0) * W + x - x0] - O[q]); } } }
      found.push({ x: ux, y: uy, r, tall: sy / sx }); continue; }
    if (o.calm) { const RC = 2.2 * r; for (let y = Math.floor(uy - RC - 2); y <= uy + RC + 2; y++) for (let x = Math.floor(ux - RC - 2); x <= ux + RC + 2; x++) {   // round the eye: the smooth relief, not the photo's rings
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const k = y * nx + x; if (!(H[k] > 0)) continue;
      const q = Math.hypot(x - ux, (y - uy) * 1.2) / r, w = smooth3((RC / r - q) / 0.6); O[k] = O[k] + w * (o.calm[k] - O[k]) - sock * smooth3((2.4 - q) / 1.3); } }   // a soft socket round it
    if (ball > 0) for (let y = Math.floor(uy - RB - 2); y <= uy + RB + 2; y++) for (let x = Math.floor(ux - 1.8 * RB - 2); x <= ux + 1.8 * RB + 2; x++) {   // the eyeball: a low round dome round the pupil
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const k = y * nx + x; if (!(H[k] > 0)) continue;
      const q = almond(x - ux, y - uy, RB); if (q < 1) O[k] += ball * Math.sqrt(1 - q * q) * smooth3((1 - q) / 0.25); }
    if (lid > 0) for (let y = Math.floor(uy - RB - 2); y <= uy + RB + 2; y++) for (let x = Math.floor(ux - 1.8 * RB - 2); x <= ux + 1.8 * RB + 2; x++) {   // the lids: a fine almond groove round the eyeball
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const k = y * nx + x; if (!(H[k] > 0)) continue;
      const q = almond(x - ux, y - uy, RB), t = (q - 1) / 0.12, up = 0.45 + 0.55 * smooth3((uy + 0.3 * r - y) / (0.5 * r)); if (Math.abs(t) < 1) O[k] = Math.max(0, O[k] - lid * up * (1 - t * t) ** 2); }   // lids: the upper one deeper
    const pr = (o.pupil ?? 1) * r;   // the pupil: a bowl with a steep wall, deepest point a quarter down
    for (let y = Math.floor(uy - r - 2); y <= uy + r + 2; y++) for (let x = Math.floor(ux - r - 2); x <= ux + r + 2; x++) {
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const k = y * nx + x; if (!(H[k] > 0)) continue;
      const q = Math.hypot((x - ux) * (1 + tall), (y - uy - 0.25 * pr) / (1.15 + 0.5 * tall)) / pr, w = o.round ? Math.sqrt(Math.max(0, 1 - q * q)) : smooth3((1 - q) / (o.wall ?? 1));
      const gl = Math.hypot(x - (ux - 0.3 * pr), y - (uy - 0.35 * pr)) / ((o.glr ?? 0.22) * pr);   // the shine dot: bigger on pets so it survives a press
      O[k] = Math.max(0, O[k] - deep * w + bead * Math.max(0, 1 - gl * gl));
    }
    found.push({ x: ux, y: uy, r, tall: sy / sx });
  }
  return { H: O, found, LF };
}
// slim border like Tank's: the face shrinks a little and fades out just inside a flat topped rim with a crisp inner fall
function border(H, o = {}) {
  const nx = NX, ny = NY, N = nx * ny, k0 = o.scale || 0.93, cx = nx / 2, cy = ny / 2 + (o.down || 0) / PX, O = new Float64Array(N);
  const top = o.top ?? 0.6, flat = o.flat ?? 1.6, fall = o.fall ?? 0.5, gap = o.gap ?? 0, fade = o.fade ?? 1.4;
  const samp = (x, y) => { x = clamp(x, 0, nx - 1.001); y = clamp(y, 0, ny - 1.001); const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * nx + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nx] * (1 - u) + H[k + nx + 1] * u) * v; };
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x, dd = -outlineSD((x - NX / 2 + 0.5) * PX, (NY / 2 - y - 0.5) * PX + 2);
    if (dd <= 0) continue; const f = samp(cx + (x - cx) / k0, cy + (y - cy) / k0);
    const rim = dd < flat ? top : top * Math.cos(clamp((dd - flat) / fall, 0, 1) * Math.PI / 2) ** 2, clear = clamp((dd - flat - fall - gap) / fade, 0, 1);
    O[k] = Math.max(f * smooth3(clear), rim); }
  return O;
}
// dark lines in the photo (mouth line, lid lines, the crease under a lip, nostril edges): Hessian ridge strength, 0..1
function darkLines(grey, mask) {
  const nx = NX, ny = NY, N = nx * ny, R = new Float64Array(N);
  for (const sg of [1.2, 2.4, 4]) { const g = gauss(Float64Array.from(grey), nx, ny, sg), s2 = sg * sg;
    for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const k = y * nx + x;
      const xx = g[k - 1] - 2 * g[k] + g[k + 1], yy = g[k - nx] - 2 * g[k] + g[k + nx], xy = (g[k + nx + 1] - g[k + nx - 1] - g[k - nx + 1] + g[k - nx - 1]) / 4;
      const tr = (xx + yy) / 2, l1 = tr + Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy), v = s2 * l1; if (v > R[k]) R[k] = v; } }
  const vals = []; for (let k = 0; k < N; k++) if (mask[k] > 0.5) vals.push(R[k]);
  const p = (vals.length ? pctl(vals, 99.3) : 1) || 1, O = new Float64Array(N);
  for (let k = 0; k < N; k++) { const v = clamp(R[k] / p, 0, 1.3); O[k] = v < 0.25 ? 0 : Math.pow((v - 0.25) / 0.75, 1.2) * clamp(mask[k] * 2 - 0.6, 0, 1); }
  return gauss(O, nx, ny, 0.8);
}
// fur and hair texture from the photo: the detail finer than about 0.15 mm (light strands up, dark gaps down), -1..1,
// off where the subject fades out and on the eyes (the pupils do those). Like Tank's fine boost, done from the photo itself
function fineOf(b) {
  const nx = NX, ny = NY, N = nx * ny, g = Float64Array.from(b.grey), a = gauss(g, nx, ny, 0.7), c = gauss(g, nx, ny, 3), O = new Float64Array(N), vals = [];
  const m = b.near ? Float64Array.from(b.mask, (v, k) => v * b.near[k]) : b.mask, d = b.e ? eyeGap(b.e) : 0;
  for (let k = 0; k < N; k++) { O[k] = (a[k] - c[k]) * clamp(m[k] * 2 - 0.6, 0, 1); if (m[k] > 0.5) vals.push(Math.abs(O[k])); }
  const p = (vals.length ? pctl(vals, 98) : 1) || 1;
  const gs = gauss(g, nx, ny, 2), jxx = new Float64Array(N), jyy = new Float64Array(N), jxy = new Float64Array(N);   // which way the fur runs (structure tensor)
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const k = y * nx + x, gx = gs[k + 1] - gs[k - 1], gy = gs[k + nx] - gs[k - nx]; jxx[k] = gx * gx; jyy[k] = gy * gy; jxy[k] = gx * gy; }
  const Sxx = gauss(jxx, nx, ny, 5), Syy = gauss(jyy, nx, ny, 5), Sxy = gauss(jxy, nx, ny, 5), Ol = new Float64Array(N);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x, th = 0.5 * Math.atan2(2 * Sxy[k], Sxx[k] - Syy[k]) + Math.PI / 2, cx = Math.cos(th), cy = Math.sin(th); let s = 0, w = 0;
    for (let t = -5; t <= 5; t++) { const xx = Math.round(x + t * cx), yy = Math.round(y + t * cy); if (xx < 0 || yy < 0 || xx >= nx || yy >= ny) continue; const wt = 1 - Math.abs(t) / 6; s += wt * O[yy * nx + xx]; w += wt; }
    Ol[k] = w ? s / w : 0; }
  O.set(Ol); vals.length = 0; for (let k = 0; k < N; k++) if (m[k] > 0.5) vals.push(Math.abs(O[k])); const p2 = (vals.length ? pctl(vals, 98) : 1) || 1;
  for (let k = 0; k < N; k++) { let v = clamp(O[k] / p2, -1, 1); if (d) { const x = k % nx, y = (k / nx) | 0;
      for (const q of [b.e.L, b.e.R]) v *= smooth3((Math.hypot(x - q.x, y - q.y) / (0.24 * d) - 1) / 0.25); } O[k] = v; }
  return O;
}
// fur strokes like the hand-made Tank's: fine even lines combed along the way the fur runs (from the photo; where the photo can't tell, away from the nose)
function combOf(b) {
  const nx = NX, ny = NY, N = nx * ny, g = Float64Array.from(b.grey), gs = gauss(g, nx, ny, 2), jxx = new Float64Array(N), jyy = new Float64Array(N), jxy = new Float64Array(N);
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const k = y * nx + x, gx = gs[k + 1] - gs[k - 1], gy = gs[k + nx] - gs[k - nx]; jxx[k] = gx * gx; jyy[k] = gy * gy; jxy[k] = gx * gy; }
  const Sxx = gauss(jxx, nx, ny, 16), Syy = gauss(jyy, nx, ny, 16), Sxy = gauss(jxy, nx, ny, 16), e = b.e, d = e ? eyeGap(e) : 100;
  const ncx = e ? (e.L.x + e.R.x) / 2 : nx / 2, ncy = e ? (e.L.y + e.R.y) / 2 + 0.95 * d : ny / 2, vx = new Float64Array(N), vy = new Float64Array(N);
  for (let k = 0; k < N; k++) { const x = k % nx, y = (k - x) / nx, l1 = Sxx[k] + Syy[k], co = l1 > 1e-12 ? Math.hypot(Sxx[k] - Syy[k], 2 * Sxy[k]) / l1 : 0, th = 0.5 * Math.atan2(2 * Sxy[k], Sxx[k] - Syy[k]) + Math.PI / 2;
    let rx = x - ncx, ry = y - ncy; const rl = Math.hypot(rx, ry) || 1; rx /= rl; ry /= rl; let tx = Math.cos(th), ty = Math.sin(th); if (tx * rx + ty * ry < 0) { tx = -tx; ty = -ty; }   // fur points away from the nose
    const w = smooth3((co - 0.15) / 0.4); let ux = w * tx + (1 - w) * rx, uy = w * ty + (1 - w) * ry; const ul = Math.hypot(ux, uy) || 1; vx[k] = ux / ul; vy[k] = uy / ul; }
  let sd = 12345; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, nz = new Float64Array(N); for (let k = 0; k < N; k++) nz[k] = rnd() - 0.5;
  const ns = gauss(nz, nx, ny, 0.8), O = new Float64Array(N), L = 18, m = b.mask;   // the whole head, evenly (near-only left the upper cheeks bare)
  for (let k = 0; k < N; k++) { if (m[k] < 0.3) continue; const x0 = k % nx, y0 = (k - x0) / nx; let s = ns[k], w = 1;
    for (const sg of [1, -1]) { let x = x0, y = y0; for (let t = 1; t <= L; t++) { const q = (Math.round(y) * nx + Math.round(x)); x += sg * vx[q]; y += sg * vy[q]; if (x < 0 || y < 0 || x > nx - 1 || y > ny - 1) break; const wt = 1 - t / (L + 1); s += wt * ns[Math.round(y) * nx + Math.round(x)]; w += wt; } }
    O[k] = s / w; }
  { const lo = gauss(O, nx, ny, 3); for (let k = 0; k < N; k++) O[k] -= lo[k]; }   // thin strokes, no blotches
  const vals = []; for (let k = 0; k < N; k++) if (m[k] > 0.5) vals.push(Math.abs(O[k])); const p = (vals.length ? pctl(vals, 95) : 1) || 1;
  const me = gauss(Float64Array.from(m, v => v > 0.5 ? 1 : 0), nx, ny, 8);   // fades out toward the head's edge: the outline stays clean
  for (let k = 0; k < N; k++) { let v = clamp(O[k] / p, -1, 1) * smooth3((me[k] - 0.55) / 0.35); if (e) { const x = k % nx, y = (k - x) / nx;
      for (const q of [e.L, e.R]) v *= smooth3((Math.hypot(x - q.x, y - q.y) / (0.3 * d) - 1) / 0.5);
      v *= smooth3((Math.hypot((x - ncx) / 1.3, y - ncy) / (0.25 * d) - 1) / 0.3); } O[k] = v; }   // not on the eyes or the nose pad: up to them, like the hand-made
  return O;
}
// pets: the photo's lines joined up and the faint bits dropped, so a mouth reads as one clean line, not a ragged scribble
function cleanLines(b) {   // pets: short dark specks (spots in the fur, freckles at a blaze's edge) dropped; long lines (mouth, lids, folds) kept
  if (!b.pet || !b.e) return b.lines; if (b.lnC) return b.lnC; const nx = NX, ny = NY, N = nx * ny, L = b.lines, d = eyeGap(b.e), mx = (b.e.L.x + b.e.R.x) / 2, my = (b.e.L.y + b.e.R.y) / 2, seen = new Uint8Array(N), O = Float64Array.from(L), keep = new Float64Array(N);
  for (let k0 = 0; k0 < N; k0++) { if (seen[k0] || L[k0] < 0.15) continue; const comp = [k0], st = [k0]; seen[k0] = 1; let x0 = nx, x1 = 0, y0 = ny, y1 = 0;
    while (st.length) { const k = st.pop(), x = k % nx, y = (k - x) / nx; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const q of [k - 1, k + 1, k - nx, k + nx]) if (q >= 0 && q < N && !seen[q] && L[q] >= 0.15) { seen[q] = 1; st.push(q); comp.push(q); } }
    const cx = (x0 + x1) / 2 - mx, cy = (y0 + y1) / 2 - my, nose = cy > 0.3 * d && cy < 1.5 * d && Math.abs(cx) < 0.6 * d;   // the nose's own short lines (nostril curls, the pad's edge) stay
    if (nose || Math.max(x1 - x0, y1 - y0) >= 0.18 * d) for (const k of comp) keep[k] = 1; }
  const kg = gauss(keep, nx, ny, 2); for (let k = 0; k < N; k++) O[k] = L[k] * clamp(kg[k] * 3, 0, 1);
  return (b.lnC = O);
}
// where the photo's dark lines count in full: the muzzle and mouth (placed from the eyes); elsewhere they count less
function linesZone(b) {
  if (b.zone) return b.zone; const N = NX * NY, Z = new Float64Array(N).fill(1); if (!b.e || !b.pet) return (b.zone = Z);
  const d = eyeGap(b.e), mx = (b.e.L.x + b.e.R.x) / 2, my = (b.e.L.y + b.e.R.y) / 2;
  for (let k = 0; k < N; k++) { const x = k % NX, y = (k / NX) | 0, q = Math.hypot((x - mx) / (0.75 * d), (y - my - 0.95 * d) / (0.95 * d));
    Z[k] = (0.35 + 0.65 * smooth3((1.15 - q) / 0.3)) * (1 - 0.75 * smooth3((y - my - 1.25 * d) / (0.3 * d))); }   // below the mouth: calm, so the chin reads as one clean lip
  return (b.zone = Z);
}
// a nostril is a round dot; a long thin curve is only the rim of a big dark patch (a whole dark nose), not a hole: those are dropped
function roundHoles(O, e) {
  const nx = NX, ny = NY, N = nx * ny, d = eyeGap(e), R = Float64Array.from(O), seen = new Uint8Array(N);
  for (let k0 = 0; k0 < N; k0++) { if (seen[k0] || R[k0] < 0.08) continue; const comp = [k0], st = [k0]; seen[k0] = 1; let x0 = nx, x1 = 0, y0 = ny, y1 = 0;
    while (st.length) { const k = st.pop(), x = k % nx, y = (k - x) / nx; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const q of [k - 1, k + 1, k - nx, k + nx]) if (q >= 0 && q < N && !seen[q] && R[q] >= 0.08) { seen[q] = 1; st.push(q); comp.push(q); } }
    const size = Math.max(x1 - x0, y1 - y0) / d; let sx = 0, sy = 0; for (const k of comp) { const x = k % nx; sx += x; sy += (k - x) / nx; } sx /= comp.length; sy /= comp.length;
    const low = Math.abs(sx - (e.L.x + e.R.x) / 2) > 0.33 * d && sy > (e.L.y + e.R.y) / 2 + 1.0 * d;   // off to the side and low: a mouth corner's shadow, not a nostril (it dug a torn pit)
    if (size > 0.5 || low) for (const k of comp) R[k] = 0; }
  return gauss(R, nx, ny, 1.5);
}
// dark holes near the nose (nostrils), a bowl for each, sized from the eye gap
function darkHoles(grey, mask, e) {
  const nx = NX, ny = NY, N = nx * ny, d = eyeGap(e), s = Math.max(2, 0.05 * d), g = Float64Array.from(grey), a = gauss(g, nx, ny, s), b = gauss(g, nx, ny, s * 2.2), O = new Float64Array(N);
  const mx = (e.L.x + e.R.x) / 2, my = (e.L.y + e.R.y) / 2, vals = [];
  for (let k = 0; k < N; k++) { const x = k % nx, y = (k / nx) | 0, inNose = Math.abs(x - mx) < 0.6 * d && y > my + 0.35 * d && y < my + 1.35 * d; O[k] = inNose && mask[k] > 0.5 ? Math.max(0, b[k] - a[k]) : 0; if (O[k] > 0) vals.push(O[k]); }
  const p = (vals.length ? pctl(vals, 99.5) : 1) || 1; for (let k = 0; k < N; k++) O[k] = smooth3((O[k] / p - 0.35) / 0.5);
  return gauss(O, nx, ny, 1);
}
// outlines where the depth jumps (jaw over chest, lip over chin, ear over cheek): the jump made crisper
function depthEdges(D, mask) {
  const nx = NX, ny = NY, N = nx * ny, a = gauss(D, nx, ny, 2.5), b = gauss(D, nx, ny, 8), E = new Float64Array(N), vals = [];
  for (let k = 0; k < N; k++) { E[k] = (a[k] - b[k]) * clamp(mask[k] * 2 - 0.6, 0, 1); vals.push(Math.abs(E[k])); }
  const p = pctl(vals, 99.5) || 1; for (let k = 0; k < N; k++) { const v = clamp(E[k] / p, -1, 1); E[k] = Math.max(0, v); }   // only the near side raised: cutting the far side left cracks and halos
  return E;
}
// how near each cell is, against the eyes: 1 on the face and what is as near, fading to 0 on the background (couch, wall)
function nearOf(D, mask, e) {
  const nx = NX, ny = NY, N = nx * ny, O = new Float64Array(N).fill(1); if (!e) return O;
  const at = p => { const vs = []; for (let y = Math.round(p.y) - 6; y <= Math.round(p.y) + 6; y++) for (let x = Math.round(p.x) - 6; x <= Math.round(p.x) + 6; x++) if (x >= 0 && y >= 0 && x < nx && y < ny) vs.push(D[y * nx + x]); return vs.length ? pctl(vs, 50) : 1; };
  const bg = []; for (let k = 0; k < N; k += 7) if (mask[k] < 0.3) bg.push(D[k]);
  const de = (at(e.L) + at(e.R)) / 2, db = bg.length > 50 ? pctl(bg, 50) : 0, lo = db + 0.45 * (de - db), hi = db + 0.75 * (de - db);
  if (!(de > db)) return O;
  for (let k = 0; k < N; k++) O[k] = smooth3((D[k] - lo) / (hi - lo || 1));
  return gauss(O, nx, ny, 3);
}
// the subject's whole outline (ears too) from the depth: nearer than the split, joined to the face, holes filled
function silhouette(b, o = {}) {
  if (b.sil && b.silG === (o.grow ?? 0.55)) return b.sil;
  const nx = NX, ny = NY, N = nx * ny, D = gauss(b.D, nx, ny, 1.5), e = b.e, vals = [];
  for (let k = 0; k < N; k += 3) vals.push(D[k]);
  const lo = pctl(vals, 1), hi = pctl(vals, 99), hist = new Float64Array(64);
  for (const v of vals) hist[clamp(Math.floor((v - lo) / (hi - lo || 1) * 64), 0, 63)]++;
  let tot = vals.length, sum = 0; for (let i = 0; i < 64; i++) sum += i * hist[i];
  let wB = 0, sB = 0, best = -1, th = 32; for (let i = 0; i < 64; i++) { wB += hist[i]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = i; } }
  const t = lo + (th + 0.5) / 64 * (hi - lo), S = new Uint8Array(N);
  for (let k = 0; k < N; k++) S[k] = D[k] > t ? 1 : 0;
  const keep = new Uint8Array(N), st = [];   // the part joined to the face
  const sx = Math.round(e ? (e.L.x + e.R.x) / 2 : nx / 2), sy = Math.round(e ? (e.L.y + e.R.y) / 2 + 0.6 * eyeGap(e) : ny / 2), s0 = clamp(sy, 0, ny - 1) * nx + clamp(sx, 0, nx - 1);
  if (S[s0]) { st.push(s0); keep[s0] = 1; }
  while (st.length) { const k = st.pop(), x = k % nx; for (const q of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (q >= 0 && q < N && S[q] && !keep[q]) { keep[q] = 1; st.push(q); } }
  const bgv = []; for (let k = 0; k < N; k += 3) if (D[k] <= t) bgv.push(D[k]);
  const tl = bgv.length > 50 ? pctl(bgv, 50) + (o.grow ?? 0.55) * (t - pctl(bgv, 50)) : t;   // ears and other parts a bit further back, if joined to the head
  const K0 = new Float64Array(N); for (let k = 0; k < N; k++) K0[k] = keep[k];
  const near0 = gauss(K0, nx, ny, Math.max(3, 0.18 * (e ? eyeGap(e) : 100)));   // grow only a little way past the head (ears), not into the room
  for (let k = 0; k < N; k++) { S[k] = D[k] > tl && near0[k] > 0.08 ? 1 : 0; if (keep[k]) st.push(k); }
  while (st.length) { const k = st.pop(), x = k % nx; for (const q of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (q >= 0 && q < N && S[q] && !keep[q]) { keep[q] = 1; st.push(q); } }
  const out = new Uint8Array(N);   // fill holes: flood the outside from the edges
  for (let x = 0; x < nx; x++) for (const y of [0, ny - 1]) { const k = y * nx + x; if (!keep[k] && !out[k]) { out[k] = 1; st.push(k); } }
  for (let y = 0; y < ny; y++) for (const x of [0, nx - 1]) { const k = y * nx + x; if (!keep[k] && !out[k]) { out[k] = 1; st.push(k); } }
  while (st.length) { const k = st.pop(), x = k % nx; for (const q of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (q >= 0 && q < N && !keep[q] && !out[q]) { out[q] = 1; st.push(q); } }
  const F = new Float64Array(N); for (let k = 0; k < N; k++) F[k] = out[k] ? 0 : 1;
  const G = gauss(F, nx, ny, 2.5); for (let k = 0; k < N; k++) G[k] = smooth3((G[k] - 0.5) / 0.3 + 0.5);
  b.sil = gauss(G, nx, ny, 1); b.silT = t; b.silG = o.grow ?? 0.55; return b.sil;
}
// slow part, once per photo: depth (whole, then close-ups), stretch out, the base relief. rgba: the crop picture (cw x ch);
// eyes in grid cells; run(x) -> depth (518 x 518); o: { detail, pet, tiles, unstretch, say }
async function prepare(rgba, cw, ch, e, run, o = {}) {
  const say = o.say || (() => {}), inp = inputs(rgba, cw, ch);
  await say('read'); const dep = await run(inp.x);
  let D = Float64Array.from(resize(dep, DSIZE, DSIZE, NX, NY, false)), grey = Float64Array.from(inp.grey), sat = Float64Array.from(inp.sat), inph = Float64Array.from(inp.inph), used = [];
  if (o.tiles !== false && e) { const tiles = [];
    for (const b of tileBoxes(e)) { await say('close', b.name); tiles.push(Object.assign({ dep: await run(tileInput(rgba, cw, ch, b)) }, b)); used.push(b.name); }
    if (tiles.length) D = fuseTiles(D, tiles); }
  if (o.unstretch !== false && e) [D, grey, sat, inph] = unstretch(D, e, [D, grey, sat, inph]);
  const sc = await sculpt(null, grey, say, { detail: o.detail || 1, depGrid: D, th: o.pet ? 0.25 : 0.42 });
  const H = o.pet ? await finishWhole(sc.H, say) : await finish(sc.H, say);
  await say('find');
  const near = nearOf(D, sc.mask, e), m2 = Float64Array.from(sc.mask, (v, k) => v * near[k]);
  const lines = darkLines(grey, m2), holes = e ? darkHoles(grey, m2, e) : null, edges = depthEdges(D, m2);
  const Hs = bilateral(H, NX, NY, 0.08, 3), out = { H, Hs, D, mask: sc.mask, near, grey, sat, e, pet: !!o.pet, tiles: used, lines, holes, edges, inph };   // the same relief with the small lumps ironed out, edges kept: the Smooth slider blends to it
  out.fine = fineOf(out); return out;
}
// fast part, again on every slider move. f: { lines, edges, marks, pupils } 0..1 each, edge: 'border' or 'plain'
const LOOK = { person: { smooth: 0.3, lines: 0.5, edges: 0.15, marks: 0, pupils: 1, fur: 0.15, comb: 0, depth: 0.3, crisp: 0.5, safe: 0.5 }, pet: { smooth: 0.85, lines: 0.6, edges: 0.5, marks: 0, pupils: 1, fur: 0.3, comb: 0.3, depth: 1.6, crisp: 1, outline: 1, stripe: 1.6, nose: 1, flat: 0.85, safe: 0.5 } };
// steep edges (jaw, ears, head outline) smoothed along their own run, not across: no saw-tooth on the outline, the step stays crisp
function alongEdges(H, nx, ny, amt, L = 5, skip = null) {
  const N = nx * ny, g = gauss(H, nx, ny, 1.2), jxx = new Float64Array(N), jyy = new Float64Array(N), jxy = new Float64Array(N), mg = new Float64Array(N);
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const k = y * nx + x, gx = (g[k + 1] - g[k - 1]) / 2, gy = (g[k + nx] - g[k - nx]) / 2; jxx[k] = gx * gx; jyy[k] = gy * gy; jxy[k] = gx * gy; mg[k] = Math.hypot(gx, gy); }
  const Sxx = gauss(jxx, nx, ny, 3), Syy = gauss(jyy, nx, ny, 3), Sxy = gauss(jxy, nx, ny, 3), M = gauss(mg, nx, ny, 2), O = Float64Array.from(H);
  const at = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, k = y0 * nx + x0; return (1 - fy) * ((1 - fx) * H[k] + fx * H[k + 1]) + fy * ((1 - fx) * H[k + nx] + fx * H[k + nx + 1]); };
  for (let y = L + 1; y < ny - L - 2; y++) for (let x = L + 1; x < nx - L - 2; x++) { const k = y * nx + x, w = amt * smooth3((M[k] - 0.012) / 0.02) * (skip ? 1 - skip[k] : 1); if (w <= 0.01 || !(H[k] > 0)) continue;
    const th = 0.5 * Math.atan2(2 * Sxy[k], Sxx[k] - Syy[k]) + Math.PI / 2, cx = Math.cos(th), cy = Math.sin(th); let s = 0, sw = 0;
    for (let t = -L; t <= L; t++) { const wt = 1 - Math.abs(t) / (L + 1); s += wt * at(x + t * cx, y + t * cy); sw += wt; }
    O[k] = H[k] + w * (s / sw - H[k]); }
  return O;
}
function features(b, f = {}) {
  const nx = NX, ny = NY, N = nx * ny, F = Object.assign({}, b.pet ? LOOK.pet : LOOK.person, f); let H = Float64Array.from(b.H), found = null, LFt = null;
  if (b.Hs && F.smooth > 0) for (let k = 0; k < N; k++) if (b.H[k] > 0) H[k] = Math.max(0, H[k] + F.smooth * (b.Hs[k] - H[k]));
  const calm = b.Hs ? Float64Array.from(b.Hs) : Float64Array.from(H);
  const zone = linesZone(b), ln = cleanLines(b), holes = b.holes && b.e ? (b.hr || (b.hr = roundHoles(b.holes, b.e))) : b.holes; for (let k = 0; k < N; k++) if (b.H[k] > 0.05) H[k] = Math.max(0.02, H[k] - 0.28 * F.lines * ln[k] * zone[k] - (holes ? (b.pet ? 1.0 : 0.45) * F.lines * holes[k] : 0) + 0.3 * F.edges * b.edges[k] * zone[k]);
  if (F.fur > 0) { const fine = b.fine || (b.fine = fineOf(b)); for (let k = 0; k < N; k++) if (b.H[k] > 0.05) H[k] = Math.max(0.02, H[k] + 0.07 * F.fur * fine[k]); }
  if (F.depth > 0) { const g = gaussBig(H, nx, ny, 20), g2 = gauss(H, nx, ny, 2), w = gauss(Float64Array.from(H, (v, k) => v > 0.05 ? (b.mask ? b.mask[k] : 1) : 0), nx, ny, 6);   // only on the subject: the background stays calm   // more depth: the face's own shapes (cheeks, brow, muzzle, fur clumps) stand out more, like the hand-made Tank
    const hb = b.hr ? gauss(b.hr, nx, ny, 3) : null;   // not in the nostrils: they keep their curl
    for (let k = 0; k < N; k++) if (H[k] > 0.05) H[k] = Math.max(0.02, H[k] + F.depth * smooth3((w[k] - 0.5) / 0.5) * (hb ? 1 - smooth3((hb[k] - 0.02) / 0.1) : 1) * (g2[k] - g[k])); }   // the big shapes, not the photo's fine grain (that only made the cheeks blotchy)
  if (F.marks > 0) H = lightPatches(H, b.grey, b.near ? Float64Array.from(b.mask, (v, k) => v * b.near[k]) : b.mask, 0.35 * F.marks, b.sat);
  if (F.pupils > 0 && b.e) { const po = b.pet ? { hand: true, rmin: 0.075, rmax: 0.095, aw: 1.2, ah: 0.86, pf: 0.86, slit: true, deep: 0.75 * F.pupils, bead: Math.min(1, F.pupils), ball: F.pupils, lid: F.pupils, lidUp: 0.2, corner: 0.12 * F.pupils, brow: 0.12 * F.pupils, lift: 0.75, wallP: 2.6, passes: 1, glf: 0.3, dome: 0.4, groove: 0.15 * F.pupils, sock: 0.08 * F.pupils, calm } : { hand: true, rmin: 0.085, rmax: 0.1, aw: 2.1, ah: 0.85, pf: 0.45, iris: 0.08 * F.pupils, fold: 0.5, deep: 0.55 * F.pupils, flat: 0.5, ap: 0.1, lift: 1.0, groove: 0, bead: Math.min(1, F.pupils), dome: 0.5, glf: 0.32, glr: 3.4, ball: 0, lid: 0.5 * F.pupils, sock: 0, calm: F.pupils > 0.3 ? calm : null };
    const pk = [F.smooth, F.lines, F.edges, F.fur, F.depth, F.marks, F.pupils].join(','), pc = b.pupC && b.pupC.k === pk ? b.pupC : null;   // the same face under the eyes: reuse the last eye result (same answer, less work)
    if (pc) { H = Float64Array.from(pc.H); found = pc.found; LFt = pc.LF; } else {
    let p = pupils(H, b.grey, b.e, po), cat = false; if (po.slit) { const t = Math.max(...p.found.map(f => f.tall)); if (t > 1.25) cat = true, p = pupils(H, b.grey, b.e, { ...po, rmin: 0.1, rmax: 0.13, aw: 1.3, ah: 1.0, pf: 0.95, slitK: 2.5, inner: true, corner: 0.08 * F.pupils, brow: 0, deep: 0.5 * F.pupils, tallMin: t }); }   // a cat: a big round eye with a slit pupil   // both eyes alike: one slit pupil means both
    if (po.hand && !cat) p = pupils(H, b.grey, b.e, { ...po, rfix: (p.found[0].r + p.found[1].r) / 2 });   // both eyes the same size
    H = p.H; found = p.found; LFt = p.LF; b.pupC = { k: pk, H: Float64Array.from(H), found, LF: LFt }; }
    for (let k = 0; k < N; k++) H[k] -= LFt[k]; }   // the eye's soft lift goes back on after the outline and background steps, so they don't stripe it
  if (F.comb > 0) { const cb = b.comb || (b.comb = combOf(b)); for (let k = 0; k < N; k++) if (b.H[k] > 0.05) H[k] = Math.max(0.02 - (LFt ? LFt[k] : 0), H[k] + 0.035 * F.comb * cb[k]); }   // (the eye's lift is off here: clamp with it on, or the pupil floors get cut)   // after the eyes: the strokes run right up to the lids, like the hand-made
  if (F.stripe > 0) H = stripeLines(H, b, F.stripe);
  if (F.nose > 0) noseSkin(H, b, 0);   // finds the nose now; its pebbles go on last, past the top bend (which flattened them on the nose tip)
  if (F.outline > 0 && b.D) { const sl = silhouette(b), e = b.e, d = e ? eyeGap(e) : 0, cx = e ? (e.L.x + e.R.x) / 2 : 0, cy = e ? (e.L.y + e.R.y) / 2 : 0;
    for (let k = 0; k < N; k++) { const x = k % NX, y = (k - x) / NX, near = e ? smooth3((1.6 - Math.hypot((x - cx) / 1.3, y - cy) / d) / 0.45) : 1, s = 1 - (1 - sl[k]) * near;   // only the head's own edge: far off (body, table, chair) no step
      H[k] = H[k] * (1 - 0.3 * F.outline * (1 - s)) + 0.22 * F.outline * s; } }   // the whole head and ears stand up as one shape; behind it sinks
  if (F.flat > 0 && b.D) { const sl = gauss(silhouette(b), NX, NY, 4), v = []; for (let k = 0; k < N; k += 2) if (sl[k] < 0.05 && H[k] > 0) v.push(H[k]);   // background: settle it onto one level, so only the subject stands out
    if (v.length > N / 40) { const lv = pctl(v, 40), e = b.e, d = e ? eyeGap(e) : 0, ey = e ? (e.L.y + e.R.y) / 2 : 0;
      for (let k = 0; k < N; k++) { const y = Math.floor(k / NX), low = e ? smooth3((y - ey - 1.0 * d) / (0.4 * d)) : 0, w = F.flat * (1 - smooth3(sl[k] / 0.6)) * (1 - low);   // not below the chin: chest and legs stay as they are
        H[k] = H[k] * (1 - w) + lv * w; } } }
  if (b.inph) { let lo = 1; for (let k = 0; k < N; k++) lo = Math.min(lo, b.inph[k]);   // where the crop runs past the photo: no streaks, only a soft fade
    if (lo < 0.98) { const w = b.inW || (b.inW = gaussBig(b.inph, nx, ny, 16)), v = []; for (let k = 0; k < N; k += 2) if (b.inph[k] > 0.98 && H[k] > 0) v.push(H[k]);
      const flat = v.length ? pctl(v, 25) : 0;   // the photo's own background level: far past the photo the relief settles onto it, flat
      const hw = new Float64Array(N); for (let k = 0; k < N; k++) hw[k] = H[k] * b.inph[k];
      const A = gaussBig(hw, nx, ny, 70), B = b.inB || (b.inB = gaussBig(b.inph, nx, ny, 70));   // near the photo's edge: the nearby heights carried on, blurred (no shelf)
      for (let k = 0; k < N; k++) { const t = smooth3((w[k] - 0.15) / 0.8), c = B[k] > 0.02 ? A[k] / B[k] : flat, f = smooth3(B[k] / 0.015), fill = f * c + (1 - f) * flat;
        H[k] = t * H[k] + (1 - t) * fill; } } }
  if (LFt) for (let k = 0; k < N; k++) H[k] += LFt[k];
  if (F.safe > 0) { const r = 5, mx1 = (A, f) => { const T = new Float64Array(N), O = new Float64Array(N);   // press-safe: slots and grooves too narrow for clay to fill are partly filled
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { let m = A[y * NX + x]; for (let i = Math.max(0, x - r); i <= Math.min(NX - 1, x + r); i++) m = f(m, A[y * NX + i]); T[y * NX + x] = m; }
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { let m = T[y * NX + x]; for (let j = Math.max(0, y - r); j <= Math.min(NY - 1, y + r); j++) m = f(m, T[j * NX + x]); O[y * NX + x] = m; } return O; };
    const H0 = LFt ? Float64Array.from(H, (v, k) => v - LFt[k]) : H, C = gauss(mx1(mx1(H0, Math.max), Math.min), NX, NY, 1.5); if (LFt) for (let k = 0; k < N; k++) C[k] += LFt[k]; const e = b.e, d = e ? eyeGap(e) : 1;   // the eye's soft lift is no groove: look past it
    for (let k = 0; k < N; k++) if (C[k] > H[k]) { const x = k % NX, y = (k - x) / NX, eye = e ? Math.min(Math.hypot(x - e.L.x, y - e.L.y), Math.hypot(x - e.R.x, y - e.R.y)) / d : 9;
      const keep = Math.max(1 - smooth3((eye - 0.3) / 0.15), b.hr ? clamp(b.hr[k] * 3, 0, 1) : 0);   // the eyes and nostrils keep their depth: those are meant to be deep
      H[k] += F.safe * (1 - keep) * (C[k] - H[k]); } }
  if (f.edge === 'border') H = border(H, f.borderOpt || {});
  const kn = 0.82 * TOP, kw = TOP - kn;   // what rises past the top bends over softly (a hard cut left flat patches)
  for (let k = 0; k < N; k++) if (H[k] > kn) H[k] = kn + kw * Math.tanh((H[k] - kn) / kw);
  H = slopeFix(H, nx, ny, 55, 30);
  if (F.crisp > 0) { const hb = b.hr ? gauss(b.hr, nx, ny, 4) : null, nz = F.nose > 0 ? b.nose : null, sk = hb || nz ? Float64Array.from(H, (v, k) => Math.max(nz ? nz[k] : 0, hb ? smooth3((hb[k] - 0.02) / 0.1) : 0)) : null;
    H = alongEdges(H, nx, ny, F.crisp, 5, sk); }   // the nose's pebbles and the nostrils' curls stay
  if (F.nose > 0) H = noseSkin(H, b, F.nose);
  if (found && b.pet) for (const f of found) { const R = Math.ceil(1.9 * f.r + 4), x0 = Math.max(1, Math.floor(f.x - R)), x1 = Math.min(nx - 2, Math.ceil(f.x + R)), y0 = Math.max(1, Math.floor(f.y - R)), y1 = Math.min(ny - 2, Math.ceil(f.y + R)), W = x1 - x0 + 1;   // after the slope limit: soften the creases it leaves round the eye, so the rim isn't stepped
    for (let pass = 0; pass < 1; pass++) { const T = new Float64Array(W * (y1 - y0 + 1));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = y * nx + x; let sm = 0, sw = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q2 = q + j * nx + i; if (!(H[q2] > 0)) continue; const wt = (2 - Math.abs(i)) * (2 - Math.abs(j)); sm += wt * H[q2]; sw += wt; } T[(y - y0) * W + x - x0] = sw ? sm / sw : H[q]; }
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = y * nx + x; if (!(H[q] > 0)) continue; const t = Math.hypot(x - f.x, y - f.y) / R; H[q] += smooth3((1 - t) / 0.3) * (T[(y - y0) * W + x - x0] - H[q]); } } } const ins = inside(); for (let k = 0; k < N; k++) H[k] = clamp(H[k], 0, TOP) * ins[k];
  return { H, eyes: found };
}
async function makeHeight(rgba, cw, ch, e, run, o = {}) { const b = await prepare(rgba, cw, ch, e, run, o); return Object.assign(features(b, o), { base: b, D: b.D, mask: b.mask }); }
// ---------------------------------------------------------------- checks on the photo and on the result
// stats of the crop: light, contrast, sharpness. Words for anything that will make a poor portrait.
function photoNotes(grey, nx, ny, eyesPx) {
  const out = []; let s = 0, s2 = 0; const N = nx * ny;
  for (const v of grey) { s += v; s2 += v * v; }
  const mean = s / N, sd = Math.sqrt(Math.max(0, s2 / N - mean * mean));
  if (mean < 0.18) out.push('The photo is very dark. A brighter photo gives a clearer face.');
  else if (mean > 0.85) out.push('The photo is very bright. Some of the face may wash out.');
  if (sd < 0.07) out.push('The photo is low in contrast. The face may come out soft.');
  if (eyesPx && eyesPx < 28) out.push('The face is small in this photo. A closer photo gives more detail.');
  return out;
}
// subject: share of the oval that the depth model saw as the person (low = it missed the person)
function subjectShare(mask) { let n = 0, s = 0; for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { if (((x - 280) / 125) ** 2 + ((y - 360) / 165) ** 2 < 1) { n++; s += mask[y * NX + x] > 0.5 ? 1 : 0; } } return n ? s / n : 0; }

// the crop as its own picture, edges repeated where the crop runs off the photo (bilinear, out h rows, w = h * 28 / 32)
function cropRGBA(src, sw, sh, c, oh) {
  oh = Math.max(32, Math.round(oh)); const ow = Math.round(oh * 28 / 32), out = new Uint8ClampedArray(ow * oh * 4), kx = c.w / ow, ky = c.h / oh;
  const a = c.a || 0, co = Math.cos(a), si = Math.sin(a), cx = c.x + c.w / 2 - 0.5, cy = c.y + c.h / 2 - 0.5;   // turned crops sample along the turn
  for (let j = 0; j < oh; j++) { const Y = (j + 0.5) * ky - c.h / 2;
    for (let i = 0; i < ow; i++) { const X = (i + 0.5) * kx - c.w / 2, q = (j * ow + i) * 4;
      const fx = clamp(cx + co * X - si * Y, 0, sw - 1), fy = clamp(cy + si * X + co * Y, 0, sh - 1);
      const x0 = Math.floor(fx), x1 = Math.min(x0 + 1, sw - 1), u = fx - x0, y0 = Math.floor(fy), y1 = Math.min(y0 + 1, sh - 1), v = fy - y0;
      for (let ch = 0; ch < 3; ch++) { const a = src[(y0 * sw + x0) * 4 + ch], b = src[(y0 * sw + x1) * 4 + ch], d = src[(y1 * sw + x0) * 4 + ch], e = src[(y1 * sw + x1) * 4 + ch];
        out[q + ch] = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + e * u) * v; }
      const rx = cx + co * X - si * Y, ry = cy + si * X + co * Y, off = Math.max(-rx - 0.5, rx - sw + 0.5, -ry - 0.5, ry - sh + 0.5, 0);   // past the photo's edge: marked clear
      out[q + 3] = Math.round(255 * clamp(1 - off / (2 * Math.max(kx, ky)), 0, 1)); } }
  return { rgba: out, w: ow, h: oh };
}

// ---------------------------------------------------------------- onto the pen studio's blank (v6, art over the band) as a drawing layer
// heights -1..1 on the template cells: 0 mm -> -1 (0.8 mm below the plain face), 1.8 mm -> +1, so the relief uses the whole
// depth the pendant allows. Over the cord tunnel nothing may cut in, so there the floor rises to 0 on a straight, gentle ramp
// (9 mm, level across the width so no curve shows on the forehead), and the relief above it is squeezed to fit: no flat band, no edge.
const floorC = new WeakMap();
function floorOf(T) {
  if (floorC.has(T)) return floorC.get(T);
  // a straight, gentle rise up to the tunnel, the same across the whole width: no curve for the eye to catch
  let jb = 0; for (let k = 0; k < T.N; k++) if (T.live[k] > 0 && T.cut[k] < 0.5) jb = Math.max(jb, Math.floor(k / T.w));
  const L = 9 / 0.05, lo = new Float32Array(T.N);
  for (let k = 0; k < T.N; k++) lo[k] = -(1 - Math.max(1 - T.cut[k], smooth3((jb + L - Math.floor(k / T.w)) / L)));
  floorC.set(T, lo); return lo;
}
function toLayer(H, T) {
  const P = new Float32Array(T.N), lo = floorOf(T);
  for (let j = 0; j < T.h; j++) for (let i = 0; i < T.w; i++) {
    const x = T.x0 + (i + 0.5) * 0.05, y = T.y1 - (j + 0.5) * 0.05, fx = x / PX + NX / 2 - 0.5, fy = NY / 2 - 0.5 - (y - 2) / PX;
    const c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r, g = (cc, rr) => H[clamp(rr, 0, NY - 1) * NX + clamp(cc, 0, NX - 1)];
    const h = (g(c, r) * (1 - u) + g(c + 1, r) * u) * (1 - v) + (g(c, r + 1) * (1 - u) + g(c + 1, r + 1) * u) * v, k = j * T.w + i;
    P[k] = T.live[k] > 0 ? clamp(lo[k] + (1 - lo[k]) * h / TOP, -T.cut[k], 1) : 0;   // squeezed, so the detail stays
  }
  return P;
}

G.MouldPortraitCore = { cropRGBA, NX, NY, PX, TOP, DSIZE, CROP, cropFor, eyesOf, cropEyes, toCrop, toPhoto, inside, resize, inputs, gauss, bilateral, slopeFix, poisson, sculpt, finish, photoNotes, subjectShare, toLayer, pctl, opening, closing, tileBoxes, tileInput, fuseTiles, unstretch, finishWhole, lightPatches, pupils, border, makeHeight, prepare, features, darkLines, darkHoles, depthEdges, fineOf, silhouette, LOOK };
})(typeof window !== 'undefined' ? window : globalThis);
