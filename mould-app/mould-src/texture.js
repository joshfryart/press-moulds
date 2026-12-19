/* Texture plate: the design repeated as tiles on a flat rectangle, for texturing clay sheets.
   Lay a clay sheet on the plate and roll over it; cut shapes from the textured sheet. */
(function () {
'use strict';
const C = window.MouldCore;
const PX = 0.2, PXS = 0.3, BASE = 2, CH = 0.4;   // grid step (mm; smooth surfaces need less), plate under the texture (mm), bottom chamfer (mm)
const DEF = { w: 100, h: 60, tile: 20, depth: 0.6, line_mm: 0.8, style: 'raised', layout: 'auto', join: false, frame: 4 };
// layout: grid (plain repeat), brick (every other row moved half a tile), mirror (every other tile flipped, so edges meet)

function pct(a, p) { const b = Float64Array.from(a).sort(); return b.length ? b[Math.min(b.length - 1, Math.max(0, Math.round((b.length - 1) * p / 100)))] : 0; }

// one tile, values 0..1 (1 = high), n x n cells
function tileOf(smp, n, opt) {
  const r = new Float64Array(n * n);
  if (smp.kind === 'surface') {
    const { Z, m } = smp.surf, fin = [];
    for (const v of Z) if (isFinite(v)) fin.push(v);
    if (!fin.length) throw new Error('surface has no real values in this range');
    const lo = pct(fin, 1), hi = pct(fin, 99);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const fi = (i + 0.5) / n * (m - 1), fj = (j + 0.5) / n * (m - 1), i0 = Math.min(Math.floor(fi), m - 2), j0 = Math.min(Math.floor(fj), m - 2);
      const ti = fi - i0, tj = fj - j0, at = (a, b) => { const v = Z[a * m + b]; return isFinite(v) ? v : lo; };
      const z = (at(i0, j0) * (1 - tj) + at(i0, j0 + 1) * tj) * (1 - ti) + (at(i0 + 1, j0) * (1 - tj) + at(i0 + 1, j0 + 1) * tj) * ti;
      r[i * n + j] = hi > lo ? Math.min(Math.max((z - lo) / (hi - lo), 0), 1) : 0.5;
    }
  } else {
    const lines = (smp.lines || []).map(L => L.filter(p => isFinite(p[0]) && isFinite(p[1]))).filter(L => L.length >= 2);
    if (!lines.length) throw new Error('nothing to draw in this range');
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const L of lines) for (const p of L) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const T = n * PX, hw = opt.line_mm / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // join: the drawing fills the tile edge to edge and lines run on into the next tile, so the plate reads as one pattern
    const k = (opt.join ? T / 2 : T / 2 - hw - 0.2) / (Math.max(x1 - cx, y1 - cy) || 1);
    const wrap = v => ((v % n) + n) % n;
    const D = new Float64Array(n * n).fill(Infinity);
    for (const L of lines) {
      const Q = L.map(p => [T / 2 + (p[0] - cx) * k, T / 2 + (p[1] - cy) * k]);
      for (let s = 0; s < Q.length - 1; s++) {
        const [ax, ay] = Q[s], [bx, by] = Q[s + 1], ex = bx - ax, ey = by - ay, ll = ex * ex + ey * ey;
        let c0 = Math.floor((Math.min(ax, bx) - hw) / PX), c1 = Math.ceil((Math.max(ax, bx) + hw) / PX);
        let r0 = Math.floor((Math.min(ay, by) - hw) / PX), r1 = Math.ceil((Math.max(ay, by) + hw) / PX);
        if (!opt.join) { c0 = Math.max(0, c0); c1 = Math.min(n - 1, c1); r0 = Math.max(0, r0); r1 = Math.min(n - 1, r1); }
        for (let i = r0; i <= r1; i++) for (let j = c0; j <= c1; j++) {
          const qx = (j + 0.5) * PX - ax, qy = (i + 0.5) * PX - ay, t = ll > 0 ? Math.min(Math.max((qx * ex + qy * ey) / ll, 0), 1) : 0;
          const d = Math.hypot(qx - t * ex, qy - t * ey), q = wrap(i) * n + wrap(j); if (d < D[q]) D[q] = d;
        }
      }
    }
    for (let q = 0; q < n * n; q++) r[q] = D[q] < hw ? Math.sqrt(1 - (D[q] / hw) ** 2) : 0;
  }
  if (opt.style === 'carved') for (let q = 0; q < n * n; q++) r[q] = 1 - r[q];
  return r;
}

// whole plate: heights in mm, nx x ny points, PX apart
function build(smp, o) {
  const opt = Object.assign({}, DEF, o);
  const w = Math.min(Math.max(+opt.w, 20), 130), h = Math.min(Math.max(+opt.h, 20), 72);
  const px = smp.kind === 'surface' ? PXS : PX;
  const n = Math.max(10, Math.round(Math.min(Math.max(+opt.tile, 4), 60) / px)), tile = tileOf(smp, n, opt);
  const depth = Math.min(Math.max(+opt.depth, 0.1), 2);
  const nx = Math.round(w / px) + 1, ny = Math.round(h / px) + 1, Z = new Float32Array(nx * ny);
  const layout = opt.layout === 'auto' ? (smp.kind === 'surface' ? 'mirror' : opt.join ? 'grid' : 'brick') : opt.layout;
  const fr = Math.min(Math.max(+opt.frame || 0, 0), 10), fc = Math.round(fr / px);   // flat frame round the edge (mm), top height
  const top = BASE + Math.round(depth / 0.01) * 0.01;
  // the tile pattern is centred on the plate
  const oi = Math.round((ny - 1) / 2) % n, oj = Math.round((nx - 1) / 2) % n;
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    if (fc && (i < fc || j < fc || i >= ny - fc || j >= nx - fc)) { Z[i * nx + j] = top; continue; }
    const I = i + n * 64 - oi + (n >> 1), ti = Math.floor(I / n);
    const J = j + n * 64 - oj + (n >> 1) + (layout === 'brick' && ti % 2 ? n >> 1 : 0), tj = Math.floor(J / n);
    let a = I % n, b = J % n;
    if (layout === 'mirror' && ti % 2) a = n - 1 - a;
    if (layout === 'mirror' && tj % 2) b = n - 1 - b;
    Z[i * nx + j] = BASE + Math.round(depth * tile[a * n + b] / 0.01) * 0.01;   // 0.01 mm steps: flat parts merge into big faces
  }
  return { Z, nx, ny, px, w: (nx - 1) * px, h: (ny - 1) * px, tile: n * px, depth, n, tileR: tile, layout, frame: fr };
}

function mesh(t) { return C.gridSolid(t.Z, t.nx, t.ny, t.px, CH, true); }

// flat picture of the plate (light = high)
function draw(cv, t) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, k = Math.min(W / t.w, H / t.h);
  const iw = Math.max(1, Math.round(t.w * k)), ih = Math.max(1, Math.round(t.h * k)), im = g.createImageData(iw, ih), d = im.data;
  for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) {
    const i = Math.min(t.ny - 1, Math.round((ih - 1 - y) / k / t.px)), j = Math.min(t.nx - 1, Math.round(x / k / t.px));
    const v = (t.Z[i * t.nx + j] - BASE) / t.depth, o = 4 * (y * iw + x);
    d[o] = 70 + 180 * v; d[o + 1] = 55 + 160 * v; d[o + 2] = 45 + 110 * v; d[o + 3] = 255;
  }
  g.clearRect(0, 0, W, H); g.putImageData(im, Math.round((W - iw) / 2), Math.round((H - ih) / 2));
}

window.MouldTex = { build, mesh, draw, DEF, BASE };
})();
