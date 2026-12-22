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
  const N = w * h, R = new Float32Array(N), Gc = new Float32Array(N), B = new Float32Array(N), L = new Float32Array(N);
  for (let k = 0; k < N; k++) { const r = rgba[4 * k], g = rgba[4 * k + 1], b = rgba[4 * k + 2]; R[k] = r; Gc[k] = g; B[k] = b; L[k] = (r * 19595 + g * 38470 + b * 7471 + 0x8000) >> 16; }
  const S = DSIZE, x = new Float32Array(3 * S * S), mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  [R, Gc, B].forEach((C, i) => { const r = resize(C, w, h, S, S, true); for (let k = 0; k < S * S; k++) x[i * S * S + k] = (r[k] / 255 - mean[i]) / sd[i]; });
  const gr = resize(L, w, h, NX, NY, true); for (let k = 0; k < gr.length; k++) gr[k] /= 255;
  return { x, grey: gr };
}

// ---------------------------------------------------------------- filters (scipy.ndimage style: reflect edges, truncate 4 sigma)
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
function slopeFix(H, nx, ny, maxdeg = 55, it = 60) {
  const t = Math.tan(maxdeg * Math.PI / 180) * PX, refl = (i, n) => { while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - i - 1; return i; };
  H = Float64Array.from(H);
  for (let i = 0; i < it; i++) {
    const S = slopeLen(H, nx, ny), bad = new Uint8Array(nx * ny); let any = false;
    for (let k = 0; k < S.length; k++) if (S[k] > t) { bad[k] = 1; any = true; }
    if (!any) break;
    const D = dilateCross(dilateCross(bad, nx, ny), nx, ny), ks = [], vs = [];
    for (let k = 0; k < D.length; k++) if (D[k]) {
      const x = k % nx, y = (k - x) / nx; let a = 0;
      for (let dy = -4; dy <= 4; dy++) { const o = refl(y + dy, ny) * nx; let b = 0; for (let dx = -4; dx <= 4; dx++) b += G1[dx + 4] * H[o + refl(x + dx, nx)]; a += G1[dy + 4] * b; }
      ks.push(k); vs.push(a);
    }
    for (let j = 0; j < ks.length; j++) H[ks[j]] = vs[j];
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
  const nx = NX, ny = NY, N = nx * ny, ins = inside(), th = 0.42, top = TOP;
  await say('depth'); const d = resize(dep, DSIZE, DSIZE, nx, ny, false);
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
      out[q + 3] = 255; } }
  return { rgba: out, w: ow, h: oh };
}

// ---------------------------------------------------------------- onto the pen studio's blank (v6, art over the band) as a drawing layer
// heights -1..1 on the template cells: 0 mm -> -1 (0.8 mm below the plain face), 1.8 mm -> +1, so the relief uses the whole
// depth the pendant allows. Over the cord tunnel nothing may cut in, so there the floor rises to 0 on a soft 3 mm ramp
// (not a step), and the relief above it is squeezed to fit.
const floorC = new WeakMap();
function floorOf(T) {
  if (floorC.has(T)) return floorC.get(T);
  const g = Float64Array.from(T.cut, c => 1 - c), b = gauss(g, T.w, T.h, 1.5 / 0.05), lo = new Float32Array(T.N);
  for (let k = 0; k < T.N; k++) lo[k] = -(1 - Math.max(g[k], Math.min(1, 2 * b[k])));
  floorC.set(T, lo); return lo;
}
function toLayer(H, T) {
  const P = new Float32Array(T.N), lo = floorOf(T);
  for (let j = 0; j < T.h; j++) for (let i = 0; i < T.w; i++) {
    const x = T.x0 + (i + 0.5) * 0.05, y = T.y1 - (j + 0.5) * 0.05, fx = x / PX + NX / 2 - 0.5, fy = NY / 2 - 0.5 - (y - 2) / PX;
    const c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r, g = (cc, rr) => H[clamp(rr, 0, NY - 1) * NX + clamp(cc, 0, NX - 1)];
    const h = (g(c, r) * (1 - u) + g(c + 1, r) * u) * (1 - v) + (g(c, r + 1) * (1 - u) + g(c + 1, r + 1) * u) * v, k = j * T.w + i;
    P[k] = T.live[k] > 0 ? clamp(lo[k] + (1 - lo[k]) * h / TOP, -T.cut[k], 1) : 0;
  }
  return P;
}

G.MouldPortraitCore = { cropRGBA, NX, NY, PX, TOP, DSIZE, CROP, cropFor, eyesOf, cropEyes, toCrop, toPhoto, inside, resize, inputs, gauss, bilateral, slopeFix, poisson, sculpt, finish, photoNotes, subjectShare, toLayer, pctl, opening, closing };
})(typeof window !== 'undefined' ? window : globalThis);
