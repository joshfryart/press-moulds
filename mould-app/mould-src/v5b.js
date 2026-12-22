/* Hand press v5b parts: equation -> face plate (mould insert), plus the twist-on die (bottom half) and post.
   Port of press-moulds equation-playground/hand_press.py (geometry from stamp-cutter/v5b/build_v5.py), using manifold-3d (wasm).
   All mm. USE FRAME: z = 0 is the tile, tool axis x = y = 0, bail tab toward +y. Parts are flipped to print orientation on export. */
(function (G) {
'use strict';
let M = null, Manifold, CrossSection;

// ---------------------------------------------------------------- v5b constants (build_v5.py, do not change unless the die changes)
const T_RIM = 7.0, H_RIM = 3.8, DZ = T_RIM - H_RIM;
const TIP = 0.25, BORE_OFF = 0.11, WALL = 2.6, TIPW = 0.28;
const BEV = Math.round((WALL - TIPW) / Math.tan(30 * Math.PI / 180) * 100) / 100;
const CLR_FACE = 0.20, CLR_POST = 0.15, CLR_PINF = 0.20, CLR_THR = 0.20;
const ZB = 14.5, RC0 = 13.2, LAND = 1.2, RELIEF = 0.3, ROOF_GAP = 0.2, STROKE = 7.8;
const POST_R = 6.0, HEAD_R = 7.5, HEAD_T = 3.0;
const THR_R = 3.3, THR_D = 0.75, THR_P = 1.5, THR_L = 4.1, THR_HOLE = 4.5, THR_TIP_R = 0.8;
const SLOT_W = 1.6, SLOT_D = 1.8;
const PIN_Z1 = 8.3, PIN_Z2 = 9.6, PIN_F0 = ZB - 3.6, PIN_F1 = ZB - 3.0, PINH_CSK0 = ZB - 3.9;
let PIN_R = 1.25, PIN_RT = 1.6, PIN_RF = 2.2, PINH_UP = 1.8, PINH_CSK_R = 3.4;   // cord hole 2.5 mm (v5b); setHole() widens them
const LEG_R0 = 18.6, LEG_R = 1.4, LEG_ANG = [30, 150, 270];
const NECK_R = 13.0, ZN = ZB + 3.0, LUG_R = 15.2, LUG_HALF = 30.0, PLAY = 0.30, LIP_RI = 13.6;
const ZR = ZN + 0.2, ZLIP = ZR + 1.5, ZLC = ZLIP + PLAY, ZDT = ZN + 6.5;
const RIDGE_A = -24.0, RIDGE_H = 0.35, CH = 0.4, RIMW_EDGE = 0.9, LIPF = 0.3, ERO = 0.2, NSEG = 96;
const R_DISC = 14.0, FIELD = 2.9, RIM_W = 1.5, RIM_H = 3.8, A_MAX = 0.8, RI = R_DISC - RIM_W;
const BAIL_H = 3.5;
let BAIL_C = [0.0, 15.6], BAIL_R = 3.3, PIN = [0.0, 15.52];
// cord hole size. v5b makes 2.5 mm. A wider hole (thick cord, lark's head) grows the pin, the bail ring and the insert's
// pin hole by the same amount and moves them up, so the hole bottom and the clay wall round it stay as v5b.
const BAIL0_TOP = 15.6 + 3.3;
let HOLE = 2.5, dH = 0;
function setHole(mm) {
  mm = Math.round(Math.min(6, Math.max(2.5, +mm || 2.5)) * 10) / 10;
  if (mm === HOLE) return HOLE;
  HOLE = mm; dH = mm / 2 - 1.25;
  PIN_R = 1.25 + dH; PIN_RT = 1.6 + dH; PIN_RF = 2.2 + dH; PINH_UP = 1.8 + dH; PINH_CSK_R = 3.4 + dH;
  BAIL_R = 3.3 + dH; BAIL_C = [0.0, 15.6 + dH]; PIN = [0.0, 15.52 + dH];
  return HOLE;
}
const hk = k => HOLE === 2.5 ? k : k + '#h' + HOLE;   // cache key: shape + hole
const ENV_R = 14.05;                  // every outline stays inside this circle (bail tab apart): legs, cone and handle stay as v5b

// ---------------------------------------------------------------- outlines (bottom half bore = pendant shape)
const DISC = { xy: null };            // v5b disc bore outline (hand_press_disc.json), set by setDisc()
function ring(n, f) { const o = []; for (let i = 0; i < n; i++) o.push(f(2 * Math.PI * i / n)); return o; }
function hullPts(P) {                 // 2d convex hull (monotone chain), CCW
  P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const SHAPES = {
  Disc: null,
  Oval: () => ring(160, t => [11.5 * Math.cos(t), 14 * Math.sin(t)]),
  Drop: () => hullPts(ring(160, t => [11 * Math.cos(t), 3 + 11 * Math.sin(t)]).concat([[0, -14]])),
  Heart: () => {
    const P = ring(240, t => [16 * Math.pow(Math.sin(t), 3), 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]);
    let k = 1, y0 = 0;
    for (let it = 0; it < 30; it++) {  // largest scale whose points all sit inside ENV_R once the tip is at y = -13.6
      const ymin = Math.min(...P.map(p => p[1])) * k; y0 = -13.6 - ymin;
      const r = Math.max(...P.map(p => Math.hypot(p[0] * k, p[1] * k + y0)));
      k *= (ENV_R - 0.1) / r;
    }
    return P.map(p => [p[0] * k, p[1] * k + y0]);
  },
  Hex: () => ring(6, t => [14 * Math.cos(t + Math.PI / 2), 14 * Math.sin(t + Math.PI / 2)]),
  Flower: () => ring(300, t => { const r = 11.2 + 2.8 * Math.cos(5 * (t - Math.PI / 2)); return [r * Math.cos(t), r * Math.sin(t)]; }),
};

// custom outlines: any closed curve, centred and scaled to the v5b envelope (bail tab, pin, legs, lugs unchanged)
const THREAD_KEEP = 3.5 + 1.2 + 0.1;   // thread hole + wall + face clearance (mm from the axis)
const custom = {}, raw = {};          // raw: custom outline before its neck (for smaller product sizes)
const isDisc = shape => shape === 'Disc' || (!SHAPES[shape] && !custom[shape]);
function topAtAxis(P) {           // highest point where the outline crosses x = 0 (bail tab starts just below it)
  let t = -Infinity;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length];
    if ((a[0] <= 0) !== (b[0] <= 0)) t = Math.max(t, a[1] + (b[1] - a[1]) * (0 - a[0]) / (b[0] - a[0])); }
  return isFinite(t) ? t : 4;
}
const shapePts = shape => custom[shape] || SHAPES[shape]();
// ---------------------------------------------------------------- v6: tall pendant, cord tunnel side to side near the top, no bail tab
// Outline: hull of a 14 mm circle on the axis and a 9 mm circle 9 mm above it (28 wide, 32 tall). The cord tunnel (2.8 mm)
// runs along x at y = TY, z = TZ: 3 mm of clay above it and 1.65 mm or more above and below it at the thinnest face.
// A rod goes in through two guide holes in the bottom half's knife tube while the clay is still in the mould.
const V6 = { key: 'V6', TY: 13.6, TZ: 3.05, HR: 1.4, GUIDE_R: 1.5, ROD_R: 1.38, SLOT_R: 1.55, BAND_Y: 10.8, BAND_W: 1.2, ART_R: 15.5, ART_CY: 2.0, BAND_CY: -1.5 };
custom.V6 = hullPts(ring(192, t => [14 * Math.cos(t), 14 * Math.sin(t)]).concat(ring(160, t => [9 * Math.cos(t), 9 + 9 * Math.sin(t)])));
custom.V6.nobail = true;
const isV6 = shape => shape === 'V6';
const tunnel = (len, r, z = V6.TZ, seg = 64) => Manifold.cylinder(len, r, r, seg).rotate([0, 90, 0]).translate([-len / 2, V6.TY, z]);
const WELL_R = 3.2;                     // button well radius (mm): the thread holes sit inside it
const noBail = shape => !!(custom[shape] && custom[shape].nobail);   // magnets, buttons: no bail tab, no cord hole
function fitOutline(lines) {
  const rings = (lines || []).map(L => L.filter(p => isFinite(p[0]) && isFinite(p[1]))).filter(L => L.length >= 3);
  if (!rings.length) throw new Error('outline: nothing to draw');
  {                                   // pre-fit to ~mm size and drop near-duplicate points (clipper dislikes 1e-6 steps)
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const L of rings) for (const [x, y] of L) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    const k = 28 / (Math.max(b - a, d - c) || 1), mx = (a + b) / 2, my = (c + d) / 2;
    for (let i = 0; i < rings.length; i++) {
      const o = [];
      for (const [x, y] of rings[i]) { const q = [(x - mx) * k, (y - my) * k]; const l = o[o.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.01) o.push(q); }
      if (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.01) o.pop();
      rings[i] = o;
    }
  }
  // non-zero fill done by hand (both windings unioned), so any loop direction and self-crossing curves work
  let cs = new CrossSection([]);
  for (const L of rings) if (L.length >= 3) cs = cs.add(new CrossSection([L])).add(new CrossSection([L.slice().reverse()]));
  if (cs.isEmpty()) throw new Error('outline must be a closed curve');
  cs = cs.offset(0.6, 'Round', 2, 48).offset(-0.6, 'Round', 2, 48);   // close hairline gaps so touching lobes join (flowers, roses)
  const parts = cs.decompose(); parts.sort((a, b) => b.area() - a.area());
  let P = parts[0].toPolygons().map(r => Array.from(r, v => [v[0], v[1]])).sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)))[0];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let rmax = 0;
  for (const [x, y] of P) rmax = Math.max(rmax, Math.hypot(x - cx, y - cy));
  const k = (ENV_R - 0.15) / rmax;
  P = P.map(([x, y]) => [(x - cx) * k, (y - cy) * k]);
  P = poly(P).simplify(0.01).toPolygons().map(r => Array.from(r, v => [v[0], v[1]])).sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)))[0];
  const P0 = P;
  {                                   // neck up to the bail, so the bail joins the pendant whatever the outline does near the top
    const ty = Math.min(12, topAtAxis(P) - 1);
    if (ty < 12) P = poly(P).add(poly([[-1.8, ty], [1.8, ty], [1.8, BAIL_C[1]], [-1.8, BAIL_C[1]]])).toPolygons()
      .map(r => Array.from(r, v => [v[0], v[1]])).sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)))[0];
  }
  const ar = Math.abs(area2(P)), warn = [];
  if (ar < 120) warn.push('Outline is small or thin: the pendant may be weak.');
  let h = 0; for (const [x, y] of P) h = (h * 31 + Math.round(x * 100) * 7 + Math.round(y * 100)) | 0;
  const key = 'Custom:' + (h >>> 0).toString(36);
  custom[key] = P; raw[key] = P0;
  return { key, ring: P, warn };
}

// smaller products (earrings, charms): the same outline scaled by s and moved up under the bail, with a neck to it.
// The bail, pin and cord hole stay as v5b, so the bottom half still fits the handle. flip mirrors it left to right
// (the other earring of a pair). Returns the new outline key and where the old centre went (for the pattern).
function sized(base, s, flip, nobail) {
  const key = base + '@' + Math.round(s * 100) + (flip ? 'm' : '') + (nobail ? 'b' : '');
  if (custom[key]) return { key, s, oy: custom[key].oy };
  let P = isDisc(base) ? ring(160, t => [R_DISC * Math.cos(t), R_DISC * Math.sin(t)]) : (raw[base] || SHAPES[base]());
  const top = Math.max(...P.map(p => p[1])), bot = Math.min(...P.map(p => p[1]));
  // with a bail: up under the bail. Without: centred on the press axis
  let oy = nobail ? -(top + bot) / 2 * s : BAIL_C[1] - BAIL_R + 0.5 - top * s;
  // the post screws into the middle of the insert: keep a 1.2 mm wall round the thread hole by moving the piece down
  const core = poly(ring(64, t => [THREAD_KEEP * Math.cos(t), THREAD_KEEP * Math.sin(t)])), at = y0 => poly(P.map(([x, y]) => [x * s, y * s + y0]));
  if (!nobail) for (let i = 0; i < 80 && core.subtract(at(oy)).area() > 0.01; i++) oy -= 0.25;
  else if (core.subtract(at(oy)).area() > 0.01) {      // no bail: slide up or down to the spot that has room for the post
    const y0 = oy, fits = y => core.subtract(at(y)).area() <= 0.01 && Math.max(...P.map(([x, yy]) => Math.hypot(x * s, yy * s + y))) <= ENV_R + 0.05;
    for (let i = 1; i <= 40; i++) { if (fits(y0 + i * 0.25)) { oy = y0 + i * 0.25; break; } if (fits(y0 - i * 0.25)) { oy = y0 - i * 0.25; break; } }
  }
  if (core.subtract(at(oy)).area() > 0.01) throw new Error('this outline is too small or thin at that size: the post needs room in the middle');
  P = P.map(([x, y]) => [(flip ? -x : x) * s, y * s + oy]);
  if (area2(P) < 0) P.reverse();
  if (!nobail) {
    const ty = Math.min(BAIL_C[1] - BAIL_R - 1, topAtAxis(P) - 1);
    P = poly(P).add(poly([[-1.8, ty], [1.8, ty], [1.8, BAIL_C[1]], [-1.8, BAIL_C[1]]])).simplify(0.01).toPolygons()
      .map(r => Array.from(r, v => [v[0], v[1]])).sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)))[0];
  }
  if (Math.max(...P.map(p => Math.hypot(p[0], p[1]))) > ENV_R + 0.05 && nobail) throw new Error('too big for the press at that size');
  custom[key] = P; P.oy = oy; P.nobail = !!nobail;
  return { key, s, oy };
}
// is an outline its own mirror image? (then one bottom half makes both earrings of a pair)
function symmetric(key) {
  const p = outline(key), q = p.mirror([1, 0]);
  return p.subtract(q).area() + q.subtract(p).area() < 0.02 * p.area();
}

// ---------------------------------------------------------------- small geometry helpers (build_print.py)
const area2 = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const ccw = P => area2(P) < 0 ? P.slice().reverse() : P;
const poly = P => new CrossSection([ccw(P)], 'Positive');
const ext = (c, z0, z1) => Manifold.extrude(c, z1 - z0).translate([0, 0, z0]);
const rev = (prof, seg = NSEG) => Manifold.revolve(poly(prof), seg);
const cyl = (r, z0, z1, x = 0, y = 0, seg = NSEG) => Manifold.cylinder(z1 - z0, r, r, seg).translate([x, y, z0]);
const bx = (x0, x1, y0, y1, z0, z1) => Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);
const U = list => Manifold.union(list.filter(Boolean));
const rotz = (s, d) => s.rotate([0, 0, d]);
const buf = (c, d) => c.offset(d, 'Round', 2, 64);          // shapely buffer, 16 segs per quarter

function band(outline, zr, n = 32, extEnds = 0) {
  // outline swept with a body of revolution r(z) (Minkowski sum, convex runs of r(z) hulled per edge)
  const c = ring(n, t => [Math.cos(t), Math.sin(t)]);
  const sl = []; for (let i = 0; i < zr.length - 1; i++) sl.push((zr[i + 1][1] - zr[i][1]) / (zr[i + 1][0] - zr[i][0]));
  const runs = []; let cur = [0];
  for (let i = 1; i < zr.length - 1; i++) { if (sl[i] > sl[i - 1] + 1e-9) { runs.push(cur.concat([i])); cur = [i]; } else cur.push(i); }
  runs.push(cur.concat([zr.length - 1]));
  const out = [];
  const rings = outline.toPolygons();
  for (const run of runs) {
    let pts = run.map(i => zr[i]);
    const d0 = run[0] > 0 ? 0.05 : extEnds, d1 = run[run.length - 1] < zr.length - 1 ? 0.05 : extEnds;
    if (d0) pts = [[pts[0][0] - d0, Math.max(pts[0][1] - d0 * sl[run[0]], 0)]].concat(pts);
    if (d1) { const L = pts[pts.length - 1]; pts = pts.concat([[L[0] + d1, Math.max(L[1] + d1 * sl[run[run.length - 1] - 1], 0)]]); }
    const tool = p => { const o = []; for (const [z, r] of pts) { if (r > 1e-9) for (const q of c) o.push([p[0] + r * q[0], p[1] + r * q[1], z]); else o.push([p[0], p[1], z]); } return o; };
    for (const R of rings) {
      const T = R.map(tool);
      for (let i = 0; i < T.length; i++) out.push(Manifold.hull(T[i].concat(T[(i + 1) % T.length])));
    }
  }
  return U(out);
}
const erodeCut = (outline, zr) => band(buf(outline, ERO), zr.map(([z, r]) => [z, r + ERO]), 32, 0.1);
const offsetSolid = (outline, zr) => ext(outline, zr[0][0], zr[zr.length - 1][0]).add(band(outline, zr));
const underCone = (zAt, r0, zlow = -2, R = 45) => rev([[0, zlow], [R, zlow], [R, zAt - (R - r0)], [r0, zAt], [0, zAt]]);
// the 45 deg cone, plus (wide cord hole) a 45 deg cone round the bail so the bigger bail gets the same headroom as v5b's.
// Stays under ZN, where the handle starts, and keeps 45 deg sides so it still prints without supports.
function env(zAt, r0) {
  const c = underCone(zAt, r0);
  if (!dH) return c;
  const K = zAt + r0 - BAIL0_TOP + BAIL_R;
  return c.add(rev([[0, -2], [K + 2, -2], [0, K]]).translate([BAIL_C[0], BAIL_C[1], 0]));
}
function sector(a0, a1, z0, z1, R = 40) {
  const n = Math.max(3, Math.floor(Math.abs(a1 - a0) / 3) + 2), P = [[0, 0]];
  for (let i = 0; i < n; i++) { const t = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180; P.push([R * Math.cos(t), R * Math.sin(t)]); }
  return ext(poly(P), z0, z1);
}
function thread(rmin, rmax, z0, L, pitch = THR_P) {
  const P = ring(96, t => { const r = rmin + (rmax - rmin) * (1 - Math.abs(t / Math.PI - 1)); return [r * Math.cos(t), r * Math.sin(t)]; });
  return Manifold.extrude(poly(P), L, Math.floor(L / pitch * 48), 360 * L / pitch).rotate([0, 0, 360 * z0 / pitch]).translate([0, 0, z0]);
}
function clean(part) { const d = part.decompose(); d.sort((a, b) => Math.abs(b.volume()) - Math.abs(a.volume())); return d[0]; }
const flip = (part, ztop) => part.rotate([180, 0, 0]).translate([0, 0, ztop]);

// ---------------------------------------------------------------- raster helpers (scipy.ndimage stand-ins)
function edt1(f, n, d, v, z, idxIn, idxOut) {   // Felzenszwalb 1d squared EDT, also carries the nearest source index
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    if (f[q] === Infinity) continue;
    if (f[v[k]] === Infinity) { v[k] = q; continue; }
    let s;
    while (true) { s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); if (s <= z[k] && k > 0) k--; else break; }
    if (s <= z[k] && k === 0) { v[0] = q; z[1] = Infinity; continue; }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  if (f[v[0]] === Infinity) { for (let q = 0; q < n; q++) { d[q] = Infinity; idxOut[q] = -1; } return; }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; idxOut[q] = idxIn[v[k]]; }
}
// distance (in px units) from every cell to the nearest `src` cell, and that cell's flat index
function edtIdx(src, nx, ny) {
  const N = nx * ny, D = new Float64Array(N), I = new Int32Array(N);
  const m = Math.max(nx, ny), f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  const ii = new Int32Array(m), io = new Int32Array(m);
  for (let x = 0; x < nx; x++) {
    for (let y = 0; y < ny; y++) { const k = y * nx + x; f[y] = src[k] ? 0 : Infinity; ii[y] = k; }
    edt1(f, ny, d, v, z, ii, io);
    for (let y = 0; y < ny; y++) { D[y * nx + x] = d[y]; I[y * nx + x] = io[y]; }
  }
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) { f[x] = D[y * nx + x]; ii[x] = I[y * nx + x]; }
    edt1(f, nx, d, v, z, ii, io);
    for (let x = 0; x < nx; x++) { D[y * nx + x] = Math.sqrt(d[x]); I[y * nx + x] = io[x]; }
  }
  return { D, I };
}
function gauss(A, nx, ny, sigma) {    // ndimage.gaussian_filter, mode reflect, truncate 4
  const r = Math.ceil(4 * sigma), w = new Float64Array(2 * r + 1); let s = 0;
  for (let i = -r; i <= r; i++) { w[i + r] = Math.exp(-0.5 * i * i / (sigma * sigma)); s += w[i + r]; }
  for (let i = 0; i < w.length; i++) w[i] /= s;
  const refl = (i, n) => { while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - i - 1; return i; };
  const T = new Float64Array(A.length), O = new Float64Array(A.length);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let a = 0; for (let k = -r; k <= r; k++) a += w[k + r] * A[y * nx + refl(x + k, nx)]; T[y * nx + x] = a; }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let a = 0; for (let k = -r; k <= r; k++) a += w[k + r] * T[refl(y + k, ny) * nx + x]; O[y * nx + x] = a; }
  return O;
}
function pctl(a, p) { const b = Float64Array.from(a).sort(); const k = (b.length - 1) * p / 100, f = Math.floor(k), c = Math.min(f + 1, b.length - 1); return b[f] + (b[c] - b[f]) * (k - f); }
function rasterIn(P, X, Y, N) {        // point-in-polygon mask (even-odd) for grid cell centres
  const m = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    const x = X[k], y = Y[k]; let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    m[k] = c;
  }
  return m;
}

// ---------------------------------------------------------------- pattern + pendant height map
const DEF = { t_rim: T_RIM, shape: 'Disc', style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0, px: 0.05, well: false, hole_mm: 2.5, band: false, band_y: V6.BAND_Y, band_w: V6.BAND_W, art_r: 0, art_cx: 0, art_cy: 0 };
// v6 pendant options. top 'band': plain band over the tunnel, art below it. top 'full': art top to bottom, no band
const v6Opts = top => top === 'full' ? { shape: 'V6', t_rim: T_RIM, band: false, art_r: V6.ART_R, art_cx: 0, art_cy: V6.ART_CY }
  : { shape: 'V6', t_rim: T_RIM, band: true, art_r: RI, art_cx: 0, art_cy: V6.BAND_CY };

function grid(px) {
  const x0 = -15.5, y0 = -15.5, x1 = 15.5, y1 = Math.max(20.5, Math.ceil(BAIL_C[1] + BAIL_R + 1.6));
  const nx = Math.round((x1 - x0) / px) + 1, ny = Math.round((y1 - y0) / px) + 1, N = nx * ny;
  const X = new Float64Array(N), Y = new Float64Array(N);
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) { X[r * nx + c] = c * px - (-x0); Y[r * nx + c] = r * px - (-y0); }
  return { X, Y, nx, ny, N, cx: -x0, cy: -y0, px };
}

// bore outline (CrossSection, tool frame) for a shape; non-disc shapes get the v5b bail tab so the pin and bail stay
function outlineCS(shape) {
  if (isDisc(shape) && !dH) return poly(DISC.xy);
  const pts = isDisc(shape) ? DISC.xy : shapePts(shape), ty = custom[shape] ? Math.min(12, topAtAxis(pts) - 1) : isDisc(shape) ? 12 : 4;
  if (noBail(shape)) return poly(pts).simplify(0.002);
  const rb = BAIL_R - 0.03, hw = BAIL_R - 0.25;
  const circ = poly(ring(96, t => [BAIL_C[0] + rb * Math.cos(t), BAIL_C[1] + rb * Math.sin(t)]));
  const tab = custom[shape] ? circ : circ.add(poly([[-hw, ty], [hw, ty], [hw, BAIL_C[1]], [-hw, BAIL_C[1]]]));
  const o = poly(pts).add(tab);
  return (dH ? o.offset(0.8, 'Round', 2, 48).offset(-0.8, 'Round', 2, 48) : o).simplify(0.002);   // wide hole: round the inside corners
}

function relief(smp, g, opt, inside) {
  const s = (+opt.art_r || RI) * opt.fill_pct / 100, a = -opt.rotate_deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const ox = (+opt.off_x || 0) + (+opt.art_cx || 0), oy = (+opt.off_y || 0) + (+opt.art_cy || 0);   // pattern centre (mm), moved by hand
  const r = new Float64Array(g.N);
  if (smp.kind === 'drawing') {             // pen studio: heights drawn on this very blank, -1..1, already in mm (no fit, turn or move)
    const sg = opt.style === 'carved' ? -1 : 1;
    for (let k = 0; k < g.N; k++) if (inside[k]) { let v = sg * smp.heightAt(opt.mirror ? -g.X[k] : g.X[k], g.Y[k]);
      if (v < 0) v = opt.art_r ? v * 0.96 : Math.max(v, G.MouldPenCore.tunnelGuard(g.Y[k], V6) - 1);   // no cutting in over the cord tunnel; an earring stays 3 mm or more
      r[k] = v; }
    return r;
  }
  if (smp.kind === 'surface') {
    const { xs, ys, Z, m } = smp.surf;
    const fin = new Uint8Array(m * m); let any = false;
    for (let k = 0; k < m * m; k++) if (isFinite(Z[k])) { fin[k] = 1; any = true; }
    if (!any) throw new Error('surface has no real values in this range');
    const { I } = edtIdx(fin, m, m), Zf = new Float64Array(m * m);
    for (let k = 0; k < m * m; k++) Zf[k] = Z[I[k]];
    const mx = (xs[0] + xs[m - 1]) / 2, my = (ys[0] + ys[m - 1]) / 2;
    const half = Math.max(Math.abs(xs[m - 1] - xs[0]), Math.abs(ys[m - 1] - ys[0])) / 2 || 1;
    const dx = (xs[m - 1] - xs[0]) / (m - 1), dy = (ys[m - 1] - ys[0]) / (m - 1);
    const zs = [], ks = [];
    for (let k = 0; k < g.N; k++) {
      if (!inside[k]) continue;
      const X_ = g.X[k] - ox, Y_ = g.Y[k] - oy;
      let u = (X_ * ca - Y_ * sa) / s; const v = (X_ * sa + Y_ * ca) / s;
      if (opt.mirror) u = -u;
      const fj = Math.min(Math.max((mx + u * half - xs[0]) / dx, 0), m - 1), fi = Math.min(Math.max((my + v * half - ys[0]) / dy, 0), m - 1);
      const j0 = Math.min(Math.floor(fj), m - 2), i0 = Math.min(Math.floor(fi), m - 2), tj = fj - j0, ti = fi - i0;
      const z = (Zf[i0 * m + j0] * (1 - tj) + Zf[i0 * m + j0 + 1] * tj) * (1 - ti) + (Zf[(i0 + 1) * m + j0] * (1 - tj) + Zf[(i0 + 1) * m + j0 + 1] * tj) * ti;
      zs.push(z); ks.push(k);
    }
    const lo = pctl(zs, 1), hi = pctl(zs, 99);
    for (let i = 0; i < ks.length; i++) r[ks[i]] = hi > lo ? Math.min(Math.max((zs[i] - lo) / (hi - lo), 0), 1) : 0.5;
  } else {
    const dep0 = smp.depths || null, wid0 = smp.widths || null;   // per-line depth and width (x line_mm)
    const lines = (smp.lines || []).map((L, i) => { const n = L.filter(p => isFinite(p[0]) && isFinite(p[1])); n.d = dep0 ? +dep0[i] || 1 : 1; n.w = wid0 ? +wid0[i] || 1 : 1; return n; }).filter(L => L.length >= 2);
    if (!lines.length) throw new Error('nothing to draw in this range');
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const L of lines) for (const p of L) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const c = [(x0 + x1) / 2, (y0 + y1) / 2], half = Math.max(x1 - c[0], y1 - c[1]) || 1;
    const w = opt.line_mm / s, k = (1 - w / 2) / half, hw = w / 2 * s;   // hw: half line width in mm (tool frame)
    // pattern unit frame -> tool frame (rotation + mirror are isometries, so distances scale by s)
    const toTool = smp.mm ? (U_, V_) => [U_, V_]   // smp.mm: lines already in tool mm (test strip), no fit, turn or move
      : (U_, V_) => { const u = opt.mirror ? -U_ : U_; return [ox + s * (u * ca + V_ * sa), oy + s * (-u * sa + V_ * ca)]; };
    const unit = smp.mm ? p => [p[0], p[1]] : p => [(p[0] - c[0]) * k, (p[1] - c[1]) * k];
    // one distance map per depth (raised 1, raised low 0.5, carved in < 0): raised lines take the highest, carved lines cut into them
    const groups = new Map(); for (const L of lines) { if (!groups.has(L.d)) groups.set(L.d, []); groups.get(L.d).push(L); }
    const pos = new Float64Array(g.N), neg = new Float64Array(g.N);
    for (const [dep, GL] of groups) {
    const D = new Float64Array(g.N).fill(Infinity);
    for (const L of GL) {
      const Q = L.map(p => toTool(...unit(p))), hl = hw * L.w;
      for (let i = 0; i < Q.length - 1; i++) {
        const [ax, ay] = Q[i], [bx_, by] = Q[i + 1], ex = bx_ - ax, ey = by - ay, ll = ex * ex + ey * ey;
        const c0 = Math.max(0, Math.floor((Math.min(ax, bx_) - hl + g.cx) / g.px)), c1 = Math.min(g.nx - 1, Math.ceil((Math.max(ax, bx_) + hl + g.cx) / g.px));
        const r0 = Math.max(0, Math.floor((Math.min(ay, by) - hl + g.cy) / g.px)), r1 = Math.min(g.ny - 1, Math.ceil((Math.max(ay, by) + hl + g.cy) / g.px));
        for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
          const q = rr * g.nx + cc, px_ = g.X[q] - ax, py = g.Y[q] - ay;
          const t = ll > 0 ? Math.min(Math.max((px_ * ex + py * ey) / ll, 0), 1) : 0;
          const dd = Math.hypot(px_ - t * ex, py - t * ey) / hl;   // in half-widths
          if (dd < D[q]) D[q] = dd;
        }
      }
    }
    for (let q = 0; q < g.N; q++) if (inside[q]) { const d = Math.min(D[q], 2), v = dep * Math.sqrt(Math.max(0, 1 - d * d)); if (v > pos[q]) pos[q] = v; if (v < neg[q]) neg[q] = v; }
    }
    for (let q = 0; q < g.N; q++) if (inside[q]) r[q] = pos[q] + neg[q];
  }
  if (opt.style === 'carved') for (let q = 0; q < g.N; q++) r[q] = inside[q] ? 1 - r[q] : 0;
  return r;
}

// field: pendant top height map H (H units: field 2.9, relief <= +0.8, rim bead 3.8, bail 3.5) and the extended Hx for the face
function field(smp, opt) {
  opt = Object.assign({}, DEF, opt);
  const g = grid(opt.px), { N, nx, ny, X, Y, px } = g;
  // dr: distance inside the main outline (mm). Disc: exact, like hand_press.pendant_H
  const dr = new Float64Array(N);
  if (isDisc(opt.shape)) for (let k = 0; k < N; k++) dr[k] = R_DISC - Math.hypot(X[k], Y[k]);
  else {
    const main = shapePts(opt.shape), inM = rasterIn(main, X, Y, N), out = new Uint8Array(N);
    for (let k = 0; k < N; k++) out[k] = !inM[k];
    const a = edtIdx(out, nx, ny).D, b = edtIdx(inM, nx, ny).D;
    for (let k = 0; k < N; k++) dr[k] = inM[k] ? a[k] * px - px / 2 : -(b[k] * px - px / 2);
  }
  const inside = new Uint8Array(N);
  for (let k = 0; k < N; k++) inside[k] = dr[k] > RIM_W - 0.5;
  const rel = relief(smp, g, opt, inside);
  if (opt.band) {                         // v6 plain band over the cord tunnel: level with the pattern top, soft ramp into it
    for (let k = 0; k < N; k++) if (inside[k]) {
      const u = Math.min(Math.max((Y[k] - (opt.band_y - opt.band_w / 2)) / opt.band_w, 0), 1), w = u * u * (3 - 2 * u);
      rel[k] = rel[k] * (1 - w) + w;
    }
  }
  if (opt.well) {                         // button: flat well round the holes, a raised ring round the well, pattern outside it
    for (let k = 0; k < N; k++) {
      const rr = Math.hypot(X[k], Y[k]), ring = Math.sqrt(Math.max(0, 1 - ((rr - WELL_R - 0.45) / 0.45) ** 2));
      if (inside[k] && rr < WELL_R + 1.4) rel[k] = rr < WELL_R ? 0 : Math.max(rr > WELL_R + 0.9 ? rel[k] * Math.min(1, (rr - WELL_R - 0.9) / 0.5) : 0, ring);
    }
  }
  const amp = Math.min(Math.max(opt.amp_mm, 0.1), A_MAX);
  let h = new Float64Array(N); for (let k = 0; k < N; k++) h[k] = FIELD + amp * rel[k];
  h = gauss(h, nx, ny, 0.09 / px);
  const H = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const d = dr[k], t = Math.min(Math.max(d / RIM_W, 0), 1);
    const bead = d > 0 ? FIELD - 0.2 + (RIM_H - FIELD + 0.2) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) : 0;
    let v = d > RIM_W * 0.85 ? h[k] : 0;
    if (d > 0 && d < RIM_W) v = Math.max(v, bead);
    const rb = Math.hypot(X[k] - BAIL_C[0], Y[k] - BAIL_C[1]);
    const bail = noBail(opt.shape) ? 0 : rb < BAIL_R ? BAIL_H * Math.pow(Math.min(Math.max((BAIL_R - rb) / 0.5, 0), 1), 0.5) : 0;
    H[k] = Math.max(v, bail);
  }
  // edge_mod: vertical side, LIPF flat + CH x 45 deg chamfer at the edge
  const Mk = new Uint8Array(N), notM = new Uint8Array(N);
  for (let k = 0; k < N; k++) { Mk[k] = H[k] > 0; notM[k] = !Mk[k]; }
  const dE = edtIdx(notM, nx, ny).D, inner = new Uint8Array(N);
  for (let k = 0; k < N; k++) { dE[k] *= px; inner[k] = dE[k] >= RIMW_EDGE; }
  const nI = edtIdx(inner, nx, ny).I, H2 = new Float64Array(N);
  for (let k = 0; k < N; k++) if (Mk[k]) H2[k] = Math.max(H[nI[k]] - Math.min(Math.max(CH + LIPF - dE[k], 0), CH), H[k]);
  const nM = edtIdx(Mk, nx, ny).I, Hx = new Float64Array(N);
  for (let k = 0; k < N; k++) Hx[k] = H2[nM[k]];
  return { g, H, H2, M: Mk, Hx, dr, opt, dz: Math.min(T_RIM, Math.max(3.8, +opt.t_rim || T_RIM)) - H_RIM };
}

function heightfieldSolid(Z, g, ztop) {
  const { nx, ny, px, cx, cy } = g, N = nx * ny;
  const loop = [];
  for (let c = 0; c < nx - 1; c++) loop.push(c);
  for (let r = 0; r < ny - 1; r++) loop.push(r * nx + nx - 1);
  for (let c = nx - 1; c > 0; c--) loop.push((ny - 1) * nx + c);
  for (let r = ny - 1; r > 0; r--) loop.push(r * nx);
  const K = loop.length, V = new Float32Array((N + K + 1) * 3);
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) { const k = r * nx + c; V[k * 3] = c * px - cx; V[k * 3 + 1] = r * px - cy; V[k * 3 + 2] = Z[k]; }
  for (let j = 0; j < K; j++) { const s = loop[j]; V[(N + j) * 3] = V[s * 3]; V[(N + j) * 3 + 1] = V[s * 3 + 1]; V[(N + j) * 3 + 2] = ztop; }
  V[(N + K) * 3] = ((nx - 1) * px) / 2 - cx; V[(N + K) * 3 + 1] = ((ny - 1) * px) / 2 - cy; V[(N + K) * 3 + 2] = ztop;
  const F = new Uint32Array(((nx - 1) * (ny - 1) * 2 + K * 3) * 3); let o = 0;
  for (let r = 0; r < ny - 1; r++) for (let c = 0; c < nx - 1; c++) {
    const a = r * nx + c, b = a + 1, d = a + nx, cc = d + 1;
    F[o++] = a; F[o++] = cc; F[o++] = b; F[o++] = a; F[o++] = d; F[o++] = cc;
  }
  for (let j = 0; j < K; j++) {
    const jn = (j + 1) % K;
    F[o++] = loop[j]; F[o++] = loop[jn]; F[o++] = N + jn;
    F[o++] = loop[j]; F[o++] = N + jn; F[o++] = N + j;
    F[o++] = N + j; F[o++] = N + jn; F[o++] = N + K;
  }
  const s = new Manifold(new M.Mesh({ numProp: 3, vertProperties: V, triVerts: F }));
  if (s.status() !== 'NoError' || !(s.volume() > 0)) throw new Error('face height field is not a valid solid (' + s.status() + ')');
  return s;
}

// ---------------------------------------------------------------- parts
// pattern-free part of the face plate (outline prism, edge relief, back cone, pin hole, thread hole): cached per shape + pin face z
const blanks = {};
function faceBlank(p, key, zf, dz = DZ) {
  const k = hk(key) + '|' + zf.toFixed(3) + '|' + dz.toFixed(2);
  if (blanks[k]) return blanks[k];
  return persist(() => scoped(() => faceBlank0(p, key, k, zf, dz), r => [r.s]));
}
function faceBlank0(p, key, k, zf, dz) {
  const F0 = buf(p, BORE_OFF - CLR_FACE), zlip = dz + H_RIM - CH;
  let s = ext(F0, 0, ZB).subtract(erodeCut(F0, [[zlip + LAND, 0], [zlip + LAND + RELIEF, RELIEF], [ZB + 0.01, RELIEF]])).intersect(env(ZB, RC0));
  const rf = PIN_R + CLR_PINF, z1 = zf + 1.2;
  const ph = rev([[0, 0], [rf, 0], [rf, z1], [PINH_UP, z1 + PINH_UP - rf], [PINH_UP, PINH_CSK0],
    [PINH_CSK_R, PINH_CSK0 + PINH_CSK_R - PINH_UP], [PINH_CSK_R, ZB + 1], [0, ZB + 1]], 64).translate([PIN[0], PIN[1], 0]);
  const rmin = THR_R - THR_D + CLR_THR, rcrest = rmin + 0.15, zt = ZB - THR_HOLE, zend = zt - (rcrest - THR_TIP_R), rmaj = THR_R + CLR_THR;
  let th = U([thread(rmin, rmaj, zt, THR_HOLE + 0.2), cyl(rcrest, zend, ZB + 0.2)])
    .intersect(rev([[0, zend], [THR_TIP_R, zend], [rmaj + 1, zend + rmaj + 1 - THR_TIP_R], [rmaj + 1, ZB + 1], [0, ZB + 1]]));
  th = th.add(rev([[0, ZB - (rmaj + 0.2 - rcrest) - 0.01], [rcrest, ZB - (rmaj + 0.2 - rcrest)], [rmaj + 0.2, ZB], [rmaj + 0.2, ZB + 1], [0, ZB + 1]]));
  return (blanks[k] = { s: (noBail(key) ? s : s.subtract(ph)).subtract(th), zend });
}

function facePlate(p, key, f, simplify = 0.004) {
  const { g, Hx } = f;
  const zf = noBail(key) ? f.dz : Hx[Math.round((PIN[1] + g.cy) / g.px) * g.nx + Math.round((PIN[0] + g.cx) / g.px)] + f.dz;
  const bl = faceBlank(p, key, zf, f.dz);
  const Z = new Float32Array(Hx.length); for (let k = 0; k < Z.length; k++) Z[k] = Hx[k] + f.dz;
  let s = heightfieldSolid(Z, g, ZB).intersect(bl.s);
  if (simplify) s = s.simplify(simplify);
  return { part: clean(s), holeEndZ: Math.round(bl.zend * 100) / 100, pinFaceZ: Math.round(zf * 100) / 100 };
}

function die(p, pin = true) {
  const B = buf(p, BORE_OFF);
  const tube = offsetSolid(B, [[TIP, TIPW], [TIP + BEV, WALL], [ZN, WALL]]);
  // leg bridge reaches in to the knife tube; for shapes narrower than the disc it runs further in (never into the bore)
  const bore = ext(B, -1, ZN + 1);
  const legs = LEG_ANG.map(a => rotz(U([Manifold.cylinder(0.4, LEG_R - 0.4, LEG_R, 48), cyl(LEG_R, 0.4, ZN, 0, 0, 48)]).translate([LEG_R0, 0, 0]), a)
    .add(rotz(bx(6, LEG_R0, -0.8, 0.8, TIP + BEV + 0.7, ZN), a).subtract(bore)));
  const outer = U([tube].concat(legs)).intersect(env(ZN, NECK_R));
  const cav = ext(B, -1, ZB).intersect(env(ZB, RC0 + ROOF_GAP));
  const neck = rev([[0, ZN - 1.5], [NECK_R, ZN - 1.5], [NECK_R, ZDT - 0.5], [NECK_R - 0.5, ZDT], [0, ZDT]]);
  const lug = rev([[NECK_R - 1, ZLC - (LIP_RI - NECK_R + 1)], [LUG_R, ZLC + LUG_R - LIP_RI], [LUG_R, ZDT - 0.5], [LUG_R - 0.5, ZDT], [NECK_R - 1, ZDT]]);
  const rd = ext(poly([[NECK_R - 0.5, -0.55], [NECK_R, -0.55], [NECK_R + RIDGE_H, -0.15], [NECK_R + RIDGE_H, 0.15], [NECK_R, 0.55], [NECK_R - 0.5, 0.55]]), ZN - 0.4, ZLC + 0.1);
  const lugs = U([0, 180].map(k => rotz(lug.intersect(sector(-LUG_HALF, LUG_HALF, 0, 40)).add(rotz(rd, RIDGE_A)), k)));
  const pn = rev([[0, 0], [PIN_R - 0.3, 0], [PIN_R, 0.3], [PIN_R, PIN_Z1], [PIN_RT, PIN_Z2], [PIN_RT, PIN_F0], [PIN_RF, PIN_F1], [PIN_RF, ZN], [0, ZN]], 64)
    .translate([PIN[0], PIN[1], 0]).intersect(env(ZN, NECK_R));
  const hole = rev([[0, ZB - 1], [POST_R + CLR_POST, ZB - 1], [POST_R + CLR_POST, ZDT - 0.5], [POST_R + CLR_POST + 0.5, ZDT], [POST_R + CLR_POST + 0.5, ZDT + 1], [0, ZDT + 1]]);
  return clean((pin ? outer.subtract(cav).add(neck).add(lugs).add(pn) : outer.subtract(cav).add(neck).add(lugs)).subtract(hole));
}

function post() {
  const zh0 = ZDT + STROKE, zh1 = zh0 + HEAD_T;
  const body = rev([[0, ZB], [THR_R + 0.3, ZB], [POST_R - 0.2, ZB], [POST_R, ZB + 0.2], [POST_R, zh0], [HEAD_R, zh0], [HEAD_R, zh1 - 0.5], [HEAD_R - 0.5, zh1], [0, zh1]]);
  const z0 = ZB - THR_L;
  const th = thread(THR_R - THR_D, THR_R, z0, THR_L + 0.3).intersect(rev([[0, z0], [THR_R - THR_D - 0.1, z0], [THR_R - 0.15, z0 + THR_D - 0.05], [THR_R - 0.15, ZB + 0.3], [0, ZB + 0.3]]));
  const P = [];
  for (const x of [-HEAD_R - 1, HEAD_R + 1]) for (const [y, z] of [[-SLOT_W / 2, zh1 + 1], [SLOT_W / 2, zh1 + 1], [SLOT_W / 2, zh1 - SLOT_D + SLOT_W / 2], [0, zh1 - SLOT_D], [-SLOT_W / 2, zh1 - SLOT_D + SLOT_W / 2]]) P.push([x, y, z]);
  return clean(body.add(th).subtract(Manifold.hull(P)));
}

// ---------------------------------------------------------------- finishing tools: back bed (+ stamp guide) and edge wand
// Back bed: the pendant lies face down in a bed shaped from its own face, so the pattern is held while the back is
// smoothed. The back stands BED_PROUD above the bed top. A guide plate sits on two pegs and centres the logo stamp.
const BED_FLOOR = 2.0, BED_PROUD = 0.3, BED_CLR = 0.15, BED_MARGIN = 6.0, PEG_R = 1.5, PEG_H = 2.5, PEG_X = 17.5;
const GUIDE_T = 3.0, GUIDE_GAP = 1.2, GUIDE_CLR = 0.2, MAG_CLR = 0.15, POKE_R = 0.8;
// kind 'stamp': guide centres a logo stamp. 'magnet': guide + pocket press that pushes a pocket for a round magnet
// (mag_d x mag_t mm). 'button': guide + poker with 2 or 4 pins that make the thread holes (bed has holes under them).
function backBed(f, p, o = {}) {
  const st = Object.assign({ stamp_mm: 10, stamp_shape: 'round', kind: 'stamp', mag_d: 10, mag_t: 2, holes: 2 }, o);
  const { g, H2, M: Mk, dr } = f, { N, nx, ny, px, X, Y } = g;
  const T = new Float64Array(N); let tmax = 0;
  for (let k = 0; k < N; k++) if (Mk[k]) { T[k] = H2[k] + f.dz; tmax = Math.max(tmax, T[k]); }
  const zt = BED_FLOOR + tmax - BED_PROUD;
  const near = edtIdx(Mk, nx, ny), Zc = new Float32Array(N);
  for (let k = 0; k < N; k++) Zc[k] = near.D[k] * px <= BED_CLR + 1e-9 ? zt + BED_PROUD - T[near.I[k]] : zt + 0.5;
  // stamp centre: centre of the largest circle inside the main shape (bail tab left out)
  let kb = -1; for (let k = 0; k < N; k++) if (Mk[k] && (kb < 0 || dr[k] > dr[kb])) kb = k;
  const sc = [X[kb], Y[kb]], room = dr[kb];
  const foot = CrossSection.hull([buf(p, BED_MARGIN)]);
  const fb = foot.bounds(), pegX = Math.min(PEG_X, -fb.min[0] - 2.2, fb.max[0] - 2.2);
  const pegs = [-pegX, pegX].map(x => [x, sc[1]]);
  let bed = ext(foot, 0, zt).subtract(heightfieldSolid(Zc, g, zt + 2));
  if (isV6(f.opt.shape)) {                // rod rests in two side slots, so the cord tunnel stays open while the back is smoothed
    const zh = zt + BED_PROUD - V6.TZ;
    bed = bed.subtract(tunnel(90, V6.SLOT_R, zh)).subtract(bx(-45, 45, V6.TY - V6.SLOT_R, V6.TY + V6.SLOT_R, zh, zt + 5));
  }
  const withGuide = st.guide !== false;
  if (!noBail(f.opt.shape)) bed = bed.add(cyl(PIN_R - 0.2, BED_FLOOR - 0.5, zt + BED_PROUD - 0.05, PIN[0], PIN[1], 32));   // keeps the cord hole open
  const pins = st.kind !== 'button' ? [] : (+st.holes === 4 ? [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]] : [[-1.6, 0], [1.6, 0]]);
  for (const [x, y] of pins) bed = bed.subtract(cyl(POKE_R + 0.3, 0.6, zt + 2, sc[0] + x, sc[1] + y, 32));
  if (withGuide) for (const [x, y] of pegs) bed = bed.add(cyl(PEG_R, zt - 0.1, zt + PEG_H - 0.3, x, y, 48)).add(rev([[0, zt + PEG_H - 0.31], [PEG_R, zt + PEG_H - 0.31], [PEG_R - 0.3, zt + PEG_H], [0, zt + PEG_H]], 48).translate([x, y, 0]));
  bed = clean(bed);
  // guide plate, use frame: its bottom rests on the bed top (z = zt)
  const sd = st.kind === 'button' ? 2 * (2.3 + POKE_R + GUIDE_CLR) : (st.kind === 'magnet' ? +st.mag_d + 2 * MAG_CLR : st.stamp_mm) + 2 * GUIDE_CLR;
  const hole = st.kind === 'button' ? CrossSection.union(pins.map(([x, y]) => poly(ring(32, t => [x + (POKE_R + GUIDE_CLR) * Math.cos(t), y + (POKE_R + GUIDE_CLR) * Math.sin(t)]))))
    : st.stamp_shape === 'square' && st.kind === 'stamp'
    ? buf(new CrossSection([[[-sd / 2 + 0.6, -sd / 2 + 0.6], [sd / 2 - 0.6, -sd / 2 + 0.6], [sd / 2 - 0.6, sd / 2 - 0.6], [-sd / 2 + 0.6, sd / 2 - 0.6]]], 'Positive'), 0.6)
    : poly(ring(96, t => [sd / 2 * Math.cos(t), sd / 2 * Math.sin(t)]));
  let guide = ext(foot, 0, GUIDE_T).subtract(ext(buf(p, 1.0), -1, GUIDE_GAP)).subtract(ext(hole.translate(sc), -1, GUIDE_T + 1));
  for (const [x, y] of pegs) guide = guide.subtract(cyl(PEG_R + GUIDE_CLR, -1, GUIDE_T + 1, x, y, 48));
  guide = clean(guide);
  const warn = [];
  if (st.kind === 'magnet' && sd / 2 > room - 1.0) warn.push(`Magnet is ${st.mag_d} mm: the back has room for about ${Math.floor((2 * (room - 1.0) - 2 * MAG_CLR - 2 * GUIDE_CLR) * 2) / 2} mm at its centre.`);
  else if (st.kind === 'stamp' && sd / 2 > room - 1.0) warn.push(`Stamp is ${st.stamp_mm} mm: the back has room for about ${Math.floor((2 * (room - 1.0) - 2 * GUIDE_CLR) * 2) / 2} mm at its centre.`);
  // tool that goes through the guide; cap rests on the guide top. Print frame: cap on the plate, pins or stem up.
  let tool = null, logo = null;
  if (st.kind === 'stamp' && st.logo !== false) { logo = logoStamp(st.stamp_mm, st.stamp_shape); tool = logo.tool; }
  const tmin = (() => { let m = Infinity; for (let k = 0; k < N; k++) if (Mk[k] && Math.hypot(X[k] - sc[0], Y[k] - sc[1]) < 4) m = Math.min(m, T[k]); return m; })();
  if (st.kind === 'magnet') {
    const depth = +st.mag_t + 0.2, L = GUIDE_T - BED_PROUD + depth, r = +st.mag_d / 2 + MAG_CLR;
    tool = cyl(r + 3, 0, 3, 0, 0, 96).add(cyl(r, 2.9, 3 + L, 0, 0, 96));
    if (depth > tmin - 1.2) warn.push(`Pocket is ${depth.toFixed(1)} mm deep but the piece is only ${tmin.toFixed(1)} mm there: use a thinner magnet.`);
  } else if (st.kind === 'button') {
    const L = GUIDE_T - BED_PROUD + tmin + 0.8;
    tool = cyl(7, 0, 3, 0, 0, 64);
    for (const [x, y] of pins) tool = tool.add(cyl(POKE_R, 2.9, 3 + L, x, y, 32)).add(rev([[0, 3 + L - 0.01], [POKE_R, 3 + L - 0.01], [POKE_R - 0.35, 3 + L + 0.5], [0, 3 + L + 0.5]], 32).translate([x, y, 0]));
    if (sd / 2 > room - 1.0) warn.push('The holes sit close to the edge: the button may be too small.');
  }
  // mirror: the pendant is turned face down into the bed
  return { bed: bed.mirror([1, 0, 0]), guide: withGuide ? guide.mirror([1, 0, 0]) : null, tool: tool && clean(tool), logo: logo && { mm: logo.logo_mm, line: logo.line, depth: logo.depth }, zt, guideT: GUIDE_T, stamp: [-sc[0], sc[1]], warn };
}

// Logo from the signature cap (signature_cap.stl, Dec 19): stroke outlines, clay view (dot bottom right), mm, flat x,y lists.
const LOGO = [[-2.163,-5.494,-2.43,-5.48,-2.45,-5.46,-2.53,-5.46,-2.55,-5.44,-2.69,-5.42,-2.77,-5.38,-2.81,-5.38,-2.87,-5.34,-2.91,-5.34,-3.07,-5.26,-3.11,-5.22,-3.17,-5.2,-3.27,-5.12,-3.29,-5.12,-3.47,-4.96,-3.49,-4.96,-3.717,-4.714,-3.717,-4.694,-3.777,-4.634,-3.777,-4.614,-3.857,-4.514,-3.877,-4.454,-3.917,-4.414,-3.957,-4.334,-3.957,-4.294,-3.997,-4.234,-4.017,-4.134,-4.057,-4.053,-4.057,-3.994,-4.077,-3.974,-4.077,-3.874,-4.097,-3.854,-4.097,-3.454,-4.077,-3.434,-4.077,-3.334,-4.057,-3.314,-4.057,-3.254,-4.017,-3.173,-3.997,-3.073,-3.857,-2.794,-3.777,-2.694,-3.777,-2.673,-3.717,-2.613,-3.717,-2.593,-3.617,-2.494,-3.617,-2.474,-3.39,-2.246,-3.37,-2.246,-3.25,-2.126,-3.23,-2.126,-3.15,-2.046,-3.07,-2.006,-3.01,-1.946,-2.93,-1.906,-2.77,-1.786,-2.71,-1.766,-2.67,-1.726,-2.61,-1.706,-2.57,-1.666,-2.39,-1.586,-2.35,-1.546,-1.99,-1.366,-1.95,-1.366,-1.77,-1.266,-1.73,-1.266,-1.59,-1.186,-1.55,-1.186,-1.35,-1.086,-1.31,-1.086,-1.21,-1.026,-1.17,-1.026,-1.01,-0.946,-0.91,-0.926,-0.75,-0.846,-0.65,-0.826,-0.59,-0.786,-0.55,-0.786,-0.497,-0.753,-0.477,-0.713,-0.51,-0.68,-0.65,-0.62,-0.69,-0.58,-0.79,-0.54,-0.83,-0.5,-0.93,-0.46,-0.97,-0.42,-1.07,-0.38,-1.11,-0.34,-1.21,-0.3,-1.25,-0.26,-1.41,-0.18,-1.45,-0.14,-1.61,-0.06,-1.65,-0.02,-1.71,-0,-1.75,0.04,-1.81,0.06,-1.91,0.14,-1.97,0.16,-2.13,0.28,-2.19,0.3,-2.35,0.42,-2.37,0.42,-2.49,0.52,-2.63,0.6,-2.75,0.7,-2.77,0.7,-2.83,0.76,-2.85,0.76,-2.99,0.88,-3.01,0.88,-3.09,0.96,-3.11,0.96,-3.33,1.16,-3.35,1.16,-3.51,1.32,-3.53,1.32,-3.817,1.607,-3.817,1.626,-4.057,1.886,-4.057,1.906,-4.117,1.967,-4.117,1.987,-4.177,2.046,-4.257,2.186,-4.297,2.226,-4.317,2.286,-4.357,2.327,-4.517,2.646,-4.537,2.746,-4.577,2.806,-4.597,2.927,-4.617,2.947,-4.637,3.106,-4.657,3.126,-4.657,3.246,-4.677,3.266,-4.677,3.666,-4.657,3.686,-4.657,3.806,-4.637,3.827,-4.637,3.887,-4.617,3.907,-4.617,3.967,-4.597,3.987,-4.557,4.147,-4.517,4.206,-4.517,4.246,-4.457,4.366,-4.417,4.406,-4.397,4.466,-4.357,4.506,-4.317,4.586,-4.157,4.766,-4.157,4.786,-3.91,5.014,-3.89,5.014,-3.83,5.074,-3.75,5.114,-3.65,5.194,-3.37,5.334,-3.33,5.334,-3.31,5.354,-3.27,5.354,-3.25,5.374,-3.21,5.374,-3.13,5.414,-2.99,5.434,-2.97,5.454,-2.87,5.454,-2.85,5.474,-2.63,5.474,-2.61,5.494,-2.55,5.494,-2.53,5.474,-2.31,5.474,-2.29,5.454,-2.19,5.454,-2.17,5.434,-2.11,5.434,-2.03,5.394,-1.97,5.394,-1.91,5.354,-1.87,5.354,-1.59,5.214,-1.55,5.174,-1.47,5.134,-1.41,5.074,-1.39,5.074,-1.27,4.954,-1.25,4.954,-1.003,4.687,-1.003,4.666,-0.883,4.526,-0.883,4.506,-0.803,4.406,-0.783,4.346,-0.743,4.306,-0.543,3.907,-0.543,3.867,-0.463,3.706,-0.463,3.666,-0.423,3.606,-0.403,3.506,-0.383,3.487,-0.363,3.387,-0.343,3.367,-0.343,3.327,-0.323,3.306,-0.323,3.246,-0.283,3.166,-0.263,3.026,-0.243,3.006,-0.223,2.867,-0.203,2.847,-0.203,2.786,-0.183,2.766,-0.183,2.686,-0.163,2.666,-0.143,2.487,-0.123,2.467,-0.123,2.387,-0.103,2.367,-0.103,2.266,-0.083,2.246,-0.063,2.026,-0.043,2.006,-0.043,1.906,-0.01,1.874,0.01,1.874,0.043,1.906,0.043,2.006,0.063,2.026,0.063,2.126,0.083,2.146,0.083,2.246,0.103,2.266,0.103,2.367,0.123,2.387,0.123,2.467,0.143,2.487,0.143,2.566,0.163,2.586,0.163,2.666,0.183,2.686,0.183,2.766,0.203,2.786,0.223,2.927,0.243,2.947,0.243,3.006,0.263,3.026,0.263,3.086,0.283,3.106,0.283,3.166,0.323,3.246,0.323,3.306,0.343,3.327,0.383,3.487,0.403,3.506,0.423,3.606,0.463,3.666,0.483,3.766,0.803,4.406,0.883,4.506,0.883,4.526,0.943,4.586,0.943,4.607,1.003,4.666,1.003,4.687,1.25,4.954,1.27,4.954,1.39,5.074,1.41,5.074,1.47,5.134,1.55,5.174,1.59,5.214,1.87,5.354,1.91,5.354,1.97,5.394,2.09,5.414,2.11,5.434,2.17,5.434,2.19,5.454,2.29,5.454,2.31,5.474,2.53,5.474,2.55,5.494,2.61,5.494,2.63,5.474,2.85,5.474,2.87,5.454,2.97,5.454,2.99,5.434,3.13,5.414,3.21,5.374,3.25,5.374,3.27,5.354,3.31,5.354,3.33,5.334,3.37,5.334,3.49,5.274,3.65,5.194,3.81,5.074,3.83,5.074,4.157,4.786,4.157,4.766,4.257,4.666,4.257,4.647,4.317,4.586,4.357,4.506,4.397,4.466,4.557,4.147,4.597,3.987,4.617,3.967,4.617,3.907,4.637,3.887,4.637,3.827,4.657,3.806,4.657,3.686,4.677,3.666,4.677,3.266,4.657,3.246,4.657,3.126,4.637,3.106,4.617,2.947,4.597,2.927,4.577,2.806,4.537,2.746,4.517,2.646,4.357,2.327,4.317,2.286,4.297,2.226,4.257,2.186,4.177,2.046,4.057,1.906,4.057,1.886,3.817,1.626,3.817,1.607,3.35,1.16,3.33,1.16,3.01,0.88,2.99,0.88,2.93,0.82,2.91,0.82,2.85,0.76,2.83,0.76,2.77,0.7,2.69,0.66,2.63,0.6,2.49,0.52,2.43,0.46,2.29,0.38,2.25,0.34,2.23,0.34,2.19,0.3,2.13,0.28,1.97,0.16,1.91,0.14,1.81,0.06,1.65,-0.02,1.61,-0.06,1.45,-0.14,1.41,-0.18,1.35,-0.2,1.21,-0.3,1.11,-0.34,1.07,-0.38,0.97,-0.42,0.937,-0.453,0.937,-0.493,0.95,-0.506,1.07,-0.506,1.09,-0.486,1.19,-0.486,1.21,-0.466,1.31,-0.466,1.33,-0.446,1.41,-0.446,1.43,-0.426,1.51,-0.426,1.53,-0.406,1.61,-0.406,1.63,-0.386,1.69,-0.386,1.71,-0.366,1.77,-0.366,1.79,-0.346,1.93,-0.326,2.01,-0.286,2.07,-0.286,2.09,-0.266,2.13,-0.266,2.15,-0.246,2.31,-0.206,2.39,-0.166,2.55,-0.126,2.71,-0.046,2.75,-0.046,2.89,0.034,2.93,0.034,3.33,0.234,3.37,0.274,3.53,0.354,3.61,0.354,3.69,0.314,3.757,0.207,3.757,0.127,3.737,0.087,3.65,-0,3.59,-0.02,3.55,-0.06,2.99,-0.34,2.95,-0.34,2.89,-0.38,2.85,-0.38,2.75,-0.44,2.65,-0.46,2.59,-0.5,2.55,-0.5,2.47,-0.54,2.43,-0.54,2.41,-0.56,2.37,-0.56,2.35,-0.58,2.31,-0.58,2.23,-0.62,2.17,-0.62,2.09,-0.66,2.03,-0.66,2.01,-0.68,1.87,-0.7,1.85,-0.72,1.79,-0.72,1.77,-0.74,1.71,-0.74,1.69,-0.76,1.61,-0.76,1.59,-0.78,1.53,-0.78,1.51,-0.8,1.41,-0.8,1.39,-0.82,1.31,-0.82,1.29,-0.84,1.03,-0.86,1.01,-0.88,0.87,-0.88,0.817,-0.913,0.83,-0.966,1.05,-1.066,1.09,-1.106,1.57,-1.346,1.61,-1.386,1.77,-1.466,1.81,-1.506,1.87,-1.526,1.97,-1.606,2.11,-1.686,2.15,-1.726,2.17,-1.726,2.23,-1.786,2.25,-1.786,2.31,-1.846,2.33,-1.846,2.39,-1.906,2.41,-1.906,2.51,-2.006,2.53,-2.006,2.897,-2.374,2.897,-2.394,2.957,-2.454,2.957,-2.474,3.017,-2.533,3.057,-2.613,3.097,-2.653,3.217,-2.894,3.237,-2.994,3.277,-3.073,3.277,-3.133,3.297,-3.153,3.297,-3.254,3.317,-3.274,3.317,-3.553,3.297,-3.573,3.297,-3.673,3.277,-3.694,3.257,-3.814,3.217,-3.874,3.217,-3.914,3.157,-4.034,3.077,-4.134,3.077,-4.154,2.977,-4.254,2.977,-4.273,2.81,-4.42,2.79,-4.42,2.69,-4.5,2.57,-4.56,2.53,-4.56,2.41,-4.62,2.35,-4.62,2.33,-4.64,2.23,-4.64,2.21,-4.66,1.91,-4.66,1.89,-4.64,1.81,-4.64,1.79,-4.62,1.73,-4.62,1.71,-4.6,1.61,-4.58,1.37,-4.46,1.25,-4.36,1.23,-4.36,0.943,-4.074,0.943,-4.053,0.863,-3.974,0.863,-3.954,0.743,-3.794,0.723,-3.734,0.683,-3.694,0.483,-3.294,0.483,-3.254,0.423,-3.153,0.403,-3.053,0.363,-2.994,0.363,-2.954,0.343,-2.934,0.323,-2.834,0.283,-2.754,0.283,-2.714,0.243,-2.633,0.243,-2.573,0.223,-2.553,0.223,-2.513,0.183,-2.434,0.163,-2.294,0.143,-2.274,0.143,-2.214,0.103,-2.133,0.103,-2.073,0.07,-2.04,0.05,-2.04,0.017,-2.073,0.017,-2.153,-0.003,-2.173,-0.003,-2.294,-0.023,-2.314,-0.023,-2.414,-0.043,-2.434,-0.043,-2.533,-0.063,-2.553,-0.063,-2.633,-0.083,-2.653,-0.083,-2.754,-0.103,-2.774,-0.123,-2.954,-0.143,-2.974,-0.143,-3.033,-0.163,-3.053,-0.163,-3.133,-0.183,-3.153,-0.183,-3.214,-0.203,-3.234,-0.203,-3.294,-0.223,-3.314,-0.223,-3.374,-0.263,-3.454,-0.283,-3.573,-0.303,-3.593,-0.303,-3.653,-0.343,-3.734,-0.363,-3.834,-0.403,-3.894,-0.423,-3.994,-0.463,-4.053,-0.463,-4.093,-0.543,-4.234,-0.543,-4.273,-0.603,-4.393,-0.643,-4.434,-0.683,-4.534,-0.723,-4.574,-0.743,-4.634,-0.903,-4.834,-0.903,-4.853,-1.13,-5.08,-1.19,-5.14,-1.21,-5.14,-1.27,-5.2,-1.29,-5.2,-1.39,-5.28,-1.59,-5.38,-1.63,-5.38,-1.69,-5.42,-1.75,-5.42,-1.83,-5.46,-1.91,-5.46,-1.93,-5.48,-2.15,-5.48],
  [2.09,-4.306,2.11,-4.286,2.25,-4.286,2.27,-4.266,2.37,-4.246,2.53,-4.166,2.57,-4.126,2.59,-4.126,2.783,-3.934,2.823,-3.854,2.863,-3.814,2.883,-3.734,2.903,-3.714,2.903,-3.673,2.923,-3.653,2.943,-3.513,2.943,-3.254,2.923,-3.234,2.923,-3.153,2.863,-3.033,2.863,-2.994,2.803,-2.874,2.723,-2.774,2.683,-2.694,2.603,-2.613,2.603,-2.593,2.29,-2.28,2.27,-2.28,2.17,-2.18,2.15,-2.18,2.01,-2.06,1.93,-2.02,1.65,-1.82,1.59,-1.8,1.45,-1.7,1.35,-1.66,1.31,-1.62,1.17,-1.56,1.13,-1.52,0.85,-1.38,0.33,-1.12,0.29,-1.12,0.257,-1.153,0.277,-1.173,0.297,-1.354,0.317,-1.374,0.317,-1.433,0.337,-1.453,0.337,-1.533,0.357,-1.553,0.357,-1.614,0.377,-1.633,0.377,-1.713,0.397,-1.733,0.397,-1.793,0.417,-1.814,0.417,-1.874,0.437,-1.893,0.437,-1.953,0.457,-1.973,0.457,-2.033,0.477,-2.053,0.477,-2.113,0.497,-2.133,0.517,-2.274,0.557,-2.354,0.557,-2.414,0.577,-2.434,0.597,-2.533,0.617,-2.553,0.617,-2.613,0.657,-2.694,0.657,-2.734,0.697,-2.794,0.737,-2.954,0.777,-3.013,0.777,-3.053,1.037,-3.573,1.117,-3.673,1.157,-3.754,1.217,-3.814,1.217,-3.834,1.45,-4.066,1.47,-4.066,1.59,-4.166,1.75,-4.246,1.87,-4.266,1.89,-4.286,2.03,-4.286,2.05,-4.306],
  [-2.03,-5.126,-2.01,-5.106,-1.93,-5.106,-1.91,-5.086,-1.85,-5.086,-1.83,-5.066,-1.73,-5.046,-1.61,-4.986,-1.57,-4.946,-1.49,-4.906,-1.43,-4.846,-1.41,-4.846,-1.197,-4.634,-1.197,-4.614,-1.117,-4.534,-1.117,-4.514,-1.037,-4.414,-1.017,-4.353,-0.977,-4.313,-0.817,-3.994,-0.817,-3.954,-0.737,-3.794,-0.737,-3.754,-0.717,-3.734,-0.697,-3.633,-0.677,-3.613,-0.657,-3.513,-0.617,-3.434,-0.597,-3.294,-0.557,-3.214,-0.557,-3.153,-0.537,-3.133,-0.537,-3.053,-0.517,-3.033,-0.517,-2.974,-0.497,-2.954,-0.497,-2.874,-0.477,-2.854,-0.477,-2.794,-0.457,-2.774,-0.457,-2.673,-0.437,-2.653,-0.437,-2.573,-0.417,-2.553,-0.397,-2.334,-0.377,-2.314,-0.377,-2.214,-0.357,-2.194,-0.357,-2.093,-0.337,-2.073,-0.317,-1.793,-0.297,-1.773,-0.277,-1.493,-0.257,-1.473,-0.257,-1.334,-0.237,-1.314,-0.237,-1.153,-0.217,-1.133,-0.217,-1.094,-0.25,-1.06,-0.29,-1.06,-0.45,-1.14,-0.55,-1.16,-0.61,-1.2,-0.71,-1.22,-0.87,-1.3,-0.91,-1.3,-0.97,-1.34,-1.01,-1.34,-1.07,-1.38,-1.11,-1.38,-1.31,-1.48,-1.35,-1.48,-1.45,-1.54,-1.49,-1.54,-1.63,-1.62,-1.67,-1.62,-2.31,-1.94,-2.35,-1.98,-2.55,-2.08,-2.59,-2.12,-2.61,-2.12,-2.77,-2.24,-2.85,-2.28,-2.99,-2.4,-3.01,-2.4,-3.323,-2.694,-3.323,-2.714,-3.483,-2.894,-3.643,-3.173,-3.643,-3.214,-3.683,-3.274,-3.703,-3.394,-3.723,-3.414,-3.723,-3.533,-3.743,-3.553,-3.743,-3.754,-3.723,-3.774,-3.723,-3.894,-3.703,-3.914,-3.703,-3.974,-3.683,-3.994,-3.663,-4.093,-3.563,-4.294,-3.523,-4.334,-3.503,-4.393,-3.443,-4.454,-3.443,-4.474,-3.13,-4.786,-3.11,-4.786,-2.95,-4.906,-2.71,-5.026,-2.67,-5.026,-2.61,-5.066,-2.47,-5.086,-2.45,-5.106,-2.35,-5.106,-2.33,-5.126],
  [0.27,-0.406,0.43,-0.326,0.47,-0.286,0.57,-0.246,0.61,-0.206,0.71,-0.166,0.75,-0.126,0.85,-0.086,0.89,-0.046,0.99,-0.006,1.03,0.034,1.09,0.054,1.23,0.154,1.33,0.194,1.37,0.234,1.43,0.254,1.53,0.334,1.69,0.414,1.85,0.534,1.91,0.554,2.19,0.754,2.33,0.834,2.39,0.894,2.47,0.934,2.69,1.114,2.71,1.114,2.77,1.174,2.79,1.174,2.87,1.254,2.89,1.254,2.97,1.334,2.99,1.334,3.33,1.654,3.35,1.654,3.683,2.006,3.683,2.026,3.783,2.126,3.783,2.146,3.883,2.266,3.883,2.286,3.943,2.347,3.963,2.407,4.063,2.546,4.163,2.746,4.163,2.786,4.203,2.847,4.203,2.887,4.223,2.907,4.223,2.947,4.263,3.026,4.263,3.086,4.283,3.106,4.283,3.206,4.303,3.226,4.303,3.387,4.323,3.407,4.323,3.526,4.303,3.546,4.303,3.706,4.283,3.726,4.283,3.806,4.263,3.827,4.263,3.887,4.243,3.907,4.223,4.006,4.043,4.346,3.983,4.406,3.983,4.426,3.77,4.64,3.67,4.74,3.65,4.74,3.53,4.84,3.17,5.02,3.13,5.02,3.05,5.06,2.99,5.06,2.97,5.08,2.91,5.08,2.89,5.1,2.77,5.1,2.75,5.12,2.41,5.12,2.39,5.1,2.19,5.08,2.17,5.06,2.01,5.02,1.81,4.92,1.71,4.84,1.69,4.84,1.63,4.78,1.61,4.78,1.297,4.466,1.297,4.446,1.217,4.366,1.217,4.346,1.097,4.187,1.077,4.126,1.037,4.086,0.937,3.887,0.897,3.806,0.897,3.766,0.837,3.666,0.837,3.626,0.797,3.566,0.777,3.467,0.737,3.407,0.717,3.286,0.677,3.206,0.677,3.166,0.657,3.146,0.637,3.026,0.617,3.006,0.617,2.947,0.597,2.927,0.597,2.867,0.577,2.847,0.577,2.786,0.557,2.766,0.557,2.706,0.537,2.686,0.537,2.606,0.517,2.586,0.497,2.407,0.477,2.387,0.477,2.286,0.457,2.266,0.457,2.186,0.437,2.166,0.417,1.926,0.397,1.906,0.397,1.787,0.377,1.767,0.357,1.467,0.337,1.447,0.337,1.267,0.317,1.247,0.317,1.067,0.297,1.047,0.297,0.847,0.277,0.827,0.277,0.607,0.257,0.587,0.257,0.327,0.237,0.307,0.237,0.007,0.217,-0.013,0.217,-0.313,0.197,-0.333,0.197,-0.373,0.23,-0.406],
  [-0.23,-0.406,-0.197,-0.373,-0.197,-0.333,-0.217,-0.313,-0.217,-0.013,-0.237,0.007,-0.237,0.307,-0.257,0.327,-0.257,0.587,-0.277,0.607,-0.297,1.047,-0.317,1.067,-0.317,1.247,-0.337,1.267,-0.337,1.447,-0.357,1.467,-0.357,1.607,-0.377,1.626,-0.397,1.906,-0.417,1.926,-0.437,2.166,-0.457,2.186,-0.457,2.266,-0.477,2.286,-0.477,2.387,-0.497,2.407,-0.517,2.586,-0.537,2.606,-0.537,2.686,-0.557,2.706,-0.557,2.766,-0.577,2.786,-0.597,2.927,-0.617,2.947,-0.617,3.006,-0.657,3.086,-0.657,3.146,-0.677,3.166,-0.677,3.206,-0.717,3.286,-0.717,3.347,-0.777,3.467,-0.777,3.506,-0.837,3.626,-0.837,3.666,-0.897,3.766,-0.897,3.806,-1.037,4.086,-1.077,4.126,-1.097,4.187,-1.217,4.346,-1.217,4.366,-1.297,4.446,-1.297,4.466,-1.61,4.78,-1.63,4.78,-1.69,4.84,-1.71,4.84,-1.81,4.92,-2.07,5.04,-2.17,5.06,-2.19,5.08,-2.27,5.08,-2.29,5.1,-2.39,5.1,-2.41,5.12,-2.75,5.12,-2.77,5.1,-2.89,5.1,-2.91,5.08,-2.97,5.08,-2.99,5.06,-3.05,5.06,-3.13,5.02,-3.17,5.02,-3.53,4.84,-3.65,4.74,-3.67,4.74,-3.79,4.62,-3.983,4.426,-3.983,4.406,-4.043,4.346,-4.223,4.006,-4.243,3.907,-4.263,3.887,-4.263,3.827,-4.283,3.806,-4.283,3.726,-4.303,3.706,-4.303,3.546,-4.323,3.526,-4.323,3.407,-4.303,3.387,-4.303,3.226,-4.283,3.206,-4.283,3.106,-4.263,3.086,-4.263,3.026,-4.243,3.006,-4.203,2.847,-4.163,2.786,-4.163,2.746,-4.063,2.546,-3.963,2.407,-3.943,2.347,-3.883,2.286,-3.883,2.266,-3.783,2.146,-3.783,2.126,-3.683,2.026,-3.683,2.006,-3.35,1.654,-3.33,1.654,-2.99,1.334,-2.97,1.334,-2.79,1.174,-2.77,1.174,-2.71,1.114,-2.69,1.114,-2.47,0.934,-2.39,0.894,-2.33,0.834,-2.19,0.754,-1.97,0.594,-1.95,0.594,-1.91,0.554,-1.85,0.534,-1.69,0.414,-1.53,0.334,-1.33,0.194,-1.23,0.154,-1.19,0.114,-1.03,0.034,-0.99,-0.006,-0.75,-0.126,-0.71,-0.166,-0.47,-0.286,-0.43,-0.326,-0.27,-0.406],
  [2.037,-3.533,1.83,-3.54,1.75,-3.5,1.643,-3.374,1.623,-3.294,1.623,-3.173,1.643,-3.153,1.643,-3.113,1.663,-3.073,1.77,-2.966,1.83,-2.946,1.87,-2.946,1.89,-2.926,1.99,-2.926,2.01,-2.946,2.09,-2.966,2.197,-3.073,2.237,-3.153,2.237,-3.334,2.197,-3.414,2.11,-3.5]];
const LOGO_W = 0.38;                     // stroke width on the cap (mm)
// Small hand stamp of the logo. Print frame: handle base on the plate, logo on top.
// Collar rests on the stamp guide top; the face then sits level with the back (0.3 proud of the bed) and the logo goes 0.6 mm in.
function logoStamp(stamp_mm = 10, shape = 'round') {
  const sd = +stamp_mm, rel = 0.6, LF = GUIDE_T - BED_PROUD;
  const rings = LOGO.map(a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], -a[i + 1]]); return o; });   // y flipped: print frame is the press pose turned over
  let w = 0, h = 0, rm = 0;
  for (const r of rings) for (const [x, y] of r) { w = Math.max(w, 2 * Math.abs(x)); h = Math.max(h, 2 * Math.abs(y)); rm = Math.max(rm, Math.hypot(x, y)); }
  const m = 0.6, s = shape === 'square' ? Math.min((sd - 2 * m) / w, (sd - 2 * m) / h) : (sd / 2 - m) / rm;
  const grow = Math.max(0, (0.6 - LOGO_W * s) / 2);      // keep lines at least 0.6 mm wide
  let logo = new CrossSection(rings, 'EvenOdd').scale([s, s]);
  if (grow > 0) logo = logo.offset(grow, 'Round', 2, 32);
  const headCS = shape === 'square'
    ? buf(new CrossSection([[[-sd / 2 + 0.6, -sd / 2 + 0.6], [sd / 2 - 0.6, -sd / 2 + 0.6], [sd / 2 - 0.6, sd / 2 - 0.6], [-sd / 2 + 0.6, sd / 2 - 0.6]]], 'Positive'), 0.6)
    : poly(ring(96, t => [sd / 2 * Math.cos(t), sd / 2 * Math.sin(t)]));
  const zc = 15, cr = sd / 2 + 3, zf = zc + 3 + LF;
  const handle = Manifold.hull([cyl(5.5, 0, 0.6, 0, 0, 64), cyl(6.2, 0.6, 1.6, 0, 0, 64), cyl(4.6, zc - 0.5, zc + 0.5, 0, 0, 64)]);
  const collar = Manifold.hull([cyl(cr - 0.4, zc, zc + 0.01, 0, 0, 96), cyl(cr, zc + 0.4, zc + 2.6, 0, 0, 96), cyl(cr - 0.4, zc + 3 - 0.01, zc + 3, 0, 0, 96)]);
  const head = ext(headCS, zc + 2.9, zf), relief = ext(logo, zf - 0.1, zf + rel);
  return { tool: clean(U([handle, collar, head, relief])), logo_mm: [w * s + 2 * grow, h * s + 2 * grow], scale: s, line: LOGO_W * s + 2 * grow, depth: rel };
}

// Edge wand: grip, a flat paddle (smooths backs and edges) and a thin blade with three rounded inside corners
// (R 0.8, 1.2, 1.6) that round the cut edge when dragged around it. Each bite has two rounded corners. Lies flat: z = 0 is the print plate.
const WAND_R = [0.8, 1.2, 1.6];
function wand() {
  const rr = (x0, x1, w, r) => buf(new CrossSection([[[x0 + r, -w / 2 + r], [x1 - r, -w / 2 + r], [x1 - r, w / 2 - r], [x0 + r, w / 2 - r]]], 'Positive'), r);
  const grip = Manifold.hull([ext(rr(0.8, 49.2, 8.4, 2.2), 0, 5), ext(rr(0, 50, 10, 3), 0.8, 4.2)]);
  // paddle: 3 mm at the grip, 0.8 mm at its round tip
  const paddle = Manifold.hull([ext(rr(-0.5, 6, 10, 2), 0, 3), ext(poly(ring(64, t => [-20 + 8 * Math.cos(t), 8 * Math.sin(t)])), 0, 0.8)]);
  // blade 2 mm thick, 26 wide, 18 long past the grip. Three end bites, 4 wide x 4 deep, with rounded inside corners:
  // R 0.8 at +y, R 1.2 in the middle, R 1.6 at -y. Prongs between bites stay 4 mm wide.
  const L0 = 48, L1 = 66, W = 26, BT = 2.0;
  let blade = Manifold.hull([ext(rr(L0, L1, W, 1.5), 0, BT), ext(rr(L0 - 4, L0, 10, 3), 0, 3)]);
  const bite = (yc, r) => {
    const x0 = L1 - 4, y0 = yc - 2, y1 = yc + 2;
    let c = new CrossSection([[[x0, y0], [L1 + 1, y0], [L1 + 1, y1], [x0, y1]]], 'Positive');
    for (const [cy, syn] of [[y0, 1], [y1, -1]]) {
      const sq = new CrossSection([[[x0, cy], [x0 + r, cy], [x0 + r, cy + syn * r], [x0, cy + syn * r]]], 'Positive');
      c = c.subtract(sq.subtract(poly(ring(48, t => [x0 + r + r * Math.cos(t), cy + syn * r + r * Math.sin(t)]))));
    }
    return ext(c, -1, BT + 4);
  };
  blade = blade.subtract(bite(8, WAND_R[0])).subtract(bite(0, WAND_R[1])).subtract(bite(-8, WAND_R[2]));
  // size dots on the grip top: 1, 2, 3 dots next to the R 0.8, R 1.2, R 1.6 bites
  let w = U([grip, paddle, blade]);
  const dot = (x, y) => Manifold.sphere(0.6, 24).translate([x, y, 5]);
  const dots = [dot(40, 2.8), dot(40, 0.7), dot(40, -0.7), dot(40, -2.8), dot(38.6, -2.8), dot(41.4, -2.8)];
  w = w.subtract(U(dots));
  return clean(w);
}

// v6 hole rod: makes the cord tunnel. Goes in through one guide hole in the knife tube, through the clay, out the other.
// Prints standing: flat grip on the plate, rod up, round tip. 2.76 mm, so it slides through the 3.0 mm guide holes.
function holeRod() {
  const L = 44, r = V6.ROD_R;
  const grip = Manifold.hull([cyl(6, 0, 0.6, 0, 0, 64), cyl(6.5, 0.6, 4.4, 0, 0, 64), cyl(5.5, 5, 5.01, 0, 0, 64)]);
  const flats = bx(-10, 10, 4, 10, -1, 7).add(bx(-10, 10, -10, -4, -1, 7));   // two flats so it does not roll on the table
  const neck = Manifold.hull([cyl(3, 4.9, 5, 0, 0, 48), cyl(r, 9, 9.01, 0, 0, 48)]);
  return clean(U([grip.subtract(flats), neck, cyl(r, 9, L, 0, 0, 48), Manifold.sphere(r, 32).translate([0, 0, L])]));
}

// ---------------------------------------------------------------- checks
function opened(mask, nx, ny, w, px) {    // largest patch (mm2) lost when mask is opened with a w-wide disc
  const k = Math.max(1, Math.round(w / 2 / px)), offs = [];
  for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) if (x * x + y * y <= k * k) offs.push([x, y]);
  const N = nx * ny, er = new Uint8Array(N), op = new Uint8Array(N);
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
    let ok = 1;
    for (const [x, y] of offs) { const rr = r + y, cc = c + x; if (rr < 0 || rr >= ny || cc < 0 || cc >= nx || !mask[rr * nx + cc]) { ok = 0; break; } }
    er[r * nx + c] = ok;
  }
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) if (er[r * nx + c]) for (const [x, y] of offs) { const rr = r + y, cc = c + x; if (rr >= 0 && rr < ny && cc >= 0 && cc < nx) op[rr * nx + cc] = 1; }
  const rem = new Uint8Array(N); for (let q = 0; q < N; q++) rem[q] = mask[q] && !op[q];
  const lab = new Int32Array(N); let best = 0;
  for (let q = 0; q < N; q++) {
    if (!rem[q] || lab[q]) continue;
    let n = 0; const st = [q]; lab[q] = 1;
    while (st.length) { const p = st.pop(); n++; const r = (p / nx) | 0, c = p % nx;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const rr = r + dr, cc = c + dc; if (rr < 0 || rr >= ny || cc < 0 || cc >= nx) continue; const t = rr * nx + cc; if (rem[t] && !lab[t]) { lab[t] = 1; st.push(t); } } }
    best = Math.max(best, n);
  }
  return best * px * px;
}

function checkField(f) {
  const { g, H, M: Mk, Hx, dr, opt, dz } = f, { N, nx, ny, px, X, Y } = g;
  let sH = 0, sM = 0, clay = 0;
  for (let k = 0; k < N; k++) if (Mk[k]) { sH += H[k]; sM++; clay += H[k] + dz; }
  const meanT = sH / sM + dz;
  let slope = 0; const inner = new Uint8Array(N);
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
    const k = r * nx + c; inner[k] = dr[k] > RIM_W + 0.3;
    if (!inner[k]) continue;
    const gx = (c > 0 && c < nx - 1) ? (H[k + 1] - H[k - 1]) / (2 * px) : 0, gy = (r > 0 && r < ny - 1) ? (H[k + nx] - H[k - nx]) / (2 * px) : 0;
    slope = Math.max(slope, Math.hypot(gx, gy));
  }
  slope = Math.atan(slope) * 180 / Math.PI;
  const lvl = FIELD + Math.min(opt.amp_mm, A_MAX) / 2, hi = new Uint8Array(N), lo = new Uint8Array(N);
  for (let k = 0; k < N; k++) { hi[k] = inner[k] && H[k] > lvl; lo[k] = inner[k] && H[k] <= lvl; }
  // thin-line test needs the print grid (0.05 mm, like hand_press); a coarse preview grid would raise false alarms
  const fine = px <= 0.06, thinHi = fine ? opened(hi, nx, ny, 0.5, px) : null, thinLo = fine ? opened(lo, nx, ny, 0.5, px) : null;
  let zThr = -Infinity; for (let k = 0; k < N; k++) if (Math.hypot(X[k], Y[k]) < THR_R + 1) zThr = Math.max(zThr, Hx[k] + dz);
  const out = { meanT, rim: dz + H_RIM, sheet: meanT * 1.05, clay_cm3: clay * px * px / 1000, slope, thinHi, thinLo, zThr };
  const warn = [];
  if (slope > 70) warn.push(`Steep walls ${slope.toFixed(0)}°: clay may stick. Lower relief or widen lines.`);
  if (fine && thinHi > 0.5) warn.push('Raised lines under 0.5 mm: may tear. Widen lines.');
  if (fine && thinLo > 0.5) warn.push('Grooves under 0.5 mm: fragile face ridge. Widen lines.');
  if (out.sheet > dz + H_RIM + 0.1) warn.push(`Needs a ${out.sheet.toFixed(2)} mm sheet: thicker than the ${(dz + H_RIM - 0.1).toFixed(1)} rails.`);
  return { info: out, warn };
}

// release check: spots where clay is likely to stick or tear when it comes out of the mould.
// A flat disc RCH_D wide is rolled over the pendant top (grey opening / closing). Raised clay narrower than the disc and
// taller than RCH_T sits in a deep, narrow slot of the mould (sticks, tears); a groove like that needs a thin, tall resin fin
// (clay may not fill it, the fin may break). Spots smaller than RCH_A mm2 are ignored.
const RCH_D = 0.7, RCH_T = 0.36, RCH_A = 0.06;
function disc(r) { const o = []; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r + 0.5) o.push([i, j]); return o; }
function rank(A, nx, ny, D, mx) {        // min (mx false) or max filter over disc offsets D
  const out = new Float64Array(A.length);
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
    let v = mx ? -Infinity : Infinity;
    for (const [i, j] of D) { const rr = r + i, cc = c + j; if (rr < 0 || cc < 0 || rr >= ny || cc >= nx) continue; const a = A[rr * nx + cc]; if (mx ? a > v : a < v) v = a; }
    out[r * nx + c] = v;
  }
  return out;
}
function releaseCheck(f) {
  const { g, H, dr } = f, { N, nx, ny, px } = g, D = disc(Math.max(1, Math.round(RCH_D / 2 / px)));
  const open = rank(rank(H, nx, ny, D, false), nx, ny, D, true), close = rank(rank(H, nx, ny, D, true), nx, ny, D, false);
  const kind = new Uint8Array(N);       // 1 = tall thin ridge, 2 = deep thin groove
  let worst = 0;
  for (let k = 0; k < N; k++) {
    if (!(dr[k] > RIM_W + 0.3)) continue;
    const up = H[k] - open[k], dn = close[k] - H[k];
    if (up > RCH_T) kind[k] = 1; else if (dn > RCH_T) kind[k] = 2;
    worst = Math.max(worst, up, dn);
  }
  // group into spots; drop the tiny ones from the map too
  const seen = new Uint8Array(N), spots = [];
  for (let k0 = 0; k0 < N; k0++) {
    if (!kind[k0] || seen[k0]) continue;
    const kd = kind[k0], st = [k0], px_ = []; seen[k0] = 1; let sx = 0, sy = 0;
    while (st.length) { const k = st.pop(); px_.push(k); sx += g.X[k]; sy += g.Y[k]; const r = (k / nx) | 0, c = k % nx;
      for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) { if (rr < 0 || cc < 0 || rr >= ny || cc >= nx) continue; const q = rr * nx + cc; if (kind[q] === kd && !seen[q]) { seen[q] = 1; st.push(q); } } }
    const area = px_.length * px * px;
    if (area >= RCH_A) spots.push({ kind: kd, x: sx / px_.length, y: sy / px_.length, area });
    else for (const k of px_) kind[k] = 0;
  }
  return { spots, map: kind, worst, ridges: spots.filter(s => s.kind === 1).length, grooves: spots.filter(s => s.kind === 2).length };
}

// overlap of the face with the die over the whole stroke and with the post (mm3, 0 = fits)
function fitCheck(face, D, PO) {
  let worst = 0;
  // the insert sits snug against the die roof at rest (coplanar contact), so test from 1 micron down
  for (const s of [0.001, STROKE / 2, STROKE]) worst = Math.max(worst, D.intersect(face.translate([0, 0, -s])).volume());
  worst = Math.max(worst, face.intersect(PO).volume());
  return worst;
}

// ---------------------------------------------------------------- mesh out
function meshOf(part) {
  const m = part.getMesh(), np = m.numProp, nv = m.vertProperties.length / np, pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { pos[i * 3] = m.vertProperties[i * np]; pos[i * 3 + 1] = m.vertProperties[i * np + 1]; pos[i * 3 + 2] = m.vertProperties[i * np + 2]; }
  return { pos, idx: Uint32Array.from(m.triVerts) };
}

// print clean-up: weld vertices closer than tol and drop the sliver triangles that collapse (manifold leaves a few
// near-zero-area slivers that some slicers flag). Keeps the original mesh if the result would not be closed.
function tidy(mesh, tol = 1e-3) {
  const { pos, idx } = mesh, nv = pos.length / 3, key = new Map(), remap = new Uint32Array(nv), out = [];
  for (let i = 0; i < nv; i++) {
    const k = Math.round(pos[3 * i] / tol) + ',' + Math.round(pos[3 * i + 1] / tol) + ',' + Math.round(pos[3 * i + 2] / tol);
    let j = key.get(k); if (j === undefined) { j = out.length / 3; key.set(k, j); out.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); }
    remap[i] = j;
  }
  const tri = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]];
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  const edges = new Map();
  for (let t = 0; t < tri.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = tri[t + e], b = tri[t + (e + 1) % 3], k = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    edges.set(k, (edges.get(k) || 0) + 1);
  }
  for (const c of edges.values()) if (c !== 2) return { pos, idx, dropped: 0, kept: true };
  return { pos: Float32Array.from(out), idx: Uint32Array.from(tri), dropped: (idx.length - tri.length) / 3 };
}

const cache = {}, outlines = {};
const outline = shape => outlines[hk(shape)] || (outlines[hk(shape)] = persist(() => outlineCS(shape)));
function shared(shape, hole) {           // die + post for a shape (post is the same for all)
  if (hole !== undefined) setHole(hole);
  const k = hk(shape);
  if (!cache[k]) persist(() => scoped(() => { let d = die(outline(shape), !noBail(shape)); if (isV6(shape)) d = clean(d.subtract(tunnel(90, V6.GUIDE_R))); cache[k] = { die: d }; return d; }, d => [d]));
  if (!cache.post) cache.post = persist(() => scoped(post, p => [p]));
  return { die: cache[k].die, post: cache.post };
}

// one call: face plate (+ checks) for a sampled formula. opt.px: 0.05 print, ~0.15 preview
function build(smp, opt, withFit) { return scoped(() => build0(smp, opt, withFit), r => [r.face]); }
function build0(smp, opt, withFit) {
  opt = Object.assign({}, DEF, opt);
  setHole(opt.hole_mm);
  const p = outline(opt.shape), f = field(smp, opt);
  const fp = facePlate(p, opt.shape, f, opt.px >= 0.1 ? 0 : 0.004);
  const { info, warn } = checkField(f);
  info.holeEndZ = fp.holeEndZ; info.pinFaceZ = fp.pinFaceZ; info.skin = fp.holeEndZ - info.zThr;
  if (info.skin < 0.8) warn.push(`Only ${info.skin.toFixed(1)} mm resin over the thread hole. Lower the relief.`);
  info.ml = fp.part.volume() / 1000;
  const bb = fp.part.boundingBox(); info.bbox = [bb.min[0], bb.min[1], bb.min[2], bb.max[0], bb.max[1], bb.max[2]];
  info.bodies = fp.part.decompose().length;
  if (isV6(opt.shape)) {                  // clay walls round the cord tunnel: thinnest face over it, and under it (back)
    const { g, H2, M: Mk } = f; let top = Infinity;
    for (let k = 0; k < g.N; k++) if (Mk[k] && Math.abs(g.Y[k] - V6.TY) <= V6.HR && f.dr[k] > RIM_W) top = Math.min(top, H2[k] + f.dz);
    info.wallTop = top - V6.TZ - V6.HR; info.wallBack = V6.TZ - V6.HR; info.clayAbove = Math.max(...custom.V6.map(q => q[1])) - V6.TY - V6.HR;
    if (info.wallTop < 1.4) warn.push(`Only ${info.wallTop.toFixed(1)} mm of clay over the cord hole. Use the plain band or less relief.`);
  }
  const rc = releaseCheck(f); info.release = rc;
  if (rc.ridges) warn.push(`Release: ${rc.ridges} spot${rc.ridges > 1 ? 's' : ''} where thin, tall lines may stick or tear. Widen those lines or lower them.`);
  if (rc.grooves) warn.push(`Release: ${rc.grooves} spot${rc.grooves > 1 ? 's' : ''} with thin, deep grooves the clay may not fill. Widen or raise them.`);
  if (withFit) { const sp = shared(opt.shape); info.overlap = fitCheck(fp.part, sp.die, sp.post); if (info.overlap > 1e-3) warn.push('Face hits the die or post: do not print.'); }
  return { face: fp.part, info, warn, field: f };
}

// ---------------------------------------------------------------- wasm memory
// manifold objects live in wasm memory and are only freed by .delete(). Every object made while a scope is open
// is tracked; when the scope ends, all of them are freed except what the caller keeps. Cached parts are made outside scopes.
let ARENA = null;
const own1 = o => { if (ARENA && o && typeof o === 'object' && typeof o.delete === 'function' && typeof o.isDeleted === 'function') ARENA.add(o); };
const own = r => { if (ARENA) { if (Array.isArray(r)) r.forEach(own1); else own1(r); } return r; };
function free(o) { try { if (o && typeof o.delete === 'function' && !o.isDeleted()) o.delete(); } catch (e) {} }
function scoped(fn, keepOf) {
  const prev = ARENA, A = new Set(); ARENA = A; let r, ok = false;
  try { r = fn(); ok = true; } finally {
    ARENA = prev;
    const keep = new Set(ok && keepOf ? keepOf(r).filter(Boolean) : []);
    for (const o of A) if (!keep.has(o)) free(o);
    if (prev) for (const o of keep) prev.add(o);
  }
  return r;
}
function persist(fn) { const prev = ARENA; ARENA = null; try { return fn(); } finally { ARENA = prev; } }
function wrapAll(obj, names) {
  for (const n of names) { const f = obj[n]; if (typeof f !== 'function' || f.__own) continue;
    const w = function (...a) { return own(f.apply(this, a)); }; w.__own = true;
    for (const k of Object.getOwnPropertyNames(f)) if (!(k in w)) try { w[k] = f[k]; } catch (e) {}
    try { w.prototype = f.prototype; } catch (e) {}
    try { Object.defineProperty(w, Symbol.hasInstance, { get: () => t => t instanceof f }); } catch (e) {}
    obj[n] = w; }
}
function track(Mod) {
  for (const C of [Mod.Manifold, Mod.CrossSection]) {
    const proto = Object.getPrototypeOf(C.prototype);
    wrapAll(proto, Object.getOwnPropertyNames(proto).filter(n => n !== 'constructor' && n !== 'delete' && n !== 'isDeleted' && n !== 'clone' && !n.startsWith('_') && typeof proto[n] === 'function'));
    wrapAll(C, Object.getOwnPropertyNames(C).filter(n => typeof C[n] === 'function' && !['length', 'name', 'prototype'].includes(n)));
  }
  wrapAll(Mod, ['Manifold', 'CrossSection']);
}

async function init(factory, wasmBinary) {
  if (M) return M;
  M = await factory(wasmBinary ? { wasmBinary } : {});
  M.setup(); track(M); Manifold = M.Manifold; CrossSection = M.CrossSection;
  return M;
}
// after a wasm abort the module is dead: drop it and every cached part, then start a fresh one
async function reset(factory, wasmBinary) {
  M = null; ARENA = null;
  for (const o of [blanks, cache, outlines]) for (const k of Object.keys(o)) delete o[k];
  return init(factory, wasmBinary);
}
const dead = e => !!e && (e instanceof WebAssembly.RuntimeError || /Aborted\(|memory access out of bounds|unreachable|Cannot enlarge memory|out of memory/i.test(String(e.message || e)));

// ---------------------------------------------------------------- v6 earring (Dec 21 2026): one earring per press
// 16 x 23 mm outlines (earshapes.js, window.EAR_SHAPES), 4 mm thick, 1.6 mm hook hole made by a pin on the insert.
// Same handle, post, stroke and insert thread as the v6 pendant. The bottom half is the knife, so each shape has its own.
// The face is flat at z = EAR.T; the design is cut into it (clay top H <= T), fading out EAR.MARGIN in from the edge
// and leaving a flat ring round the hook pin.
const EAR = { T: 4.0, MARGIN: 0.9, FADE: 0.4, HOLE_CLR: 1.9, R: 0.8, ART_R: 15.5, A_MAX: 0.5, WALL_MIN: 1.6 };
const earList = () => (G.EAR_SHAPES || []);
const earShape = name => earList().find(e => e.name === name) || null;
const earKey = name => 'EAR:' + name;
const earPoly = name => outlines[earKey(name)] || (outlines[earKey(name)] = persist(() => poly(earShape(name).pts).simplify(0.002)));
function earDie(name) {                 // knife in the earring's shape, twists onto the v5b handle. No pin, no guide holes
  const k = earKey(name);
  if (!cache[k]) persist(() => scoped(() => { const d = die(earPoly(name), false); cache[k] = { die: d }; return d; }, d => [d]));
  if (!cache.post) cache.post = persist(() => scoped(post, p => [p]));
  return { die: cache[k].die, post: cache.post };
}
function earBlank(name) {               // insert without its face: slides in the knife, thread hole in the back
  const k = earKey(name) + '|blank';
  if (blanks[k]) return blanks[k];
  return persist(() => scoped(() => {
    const p = earPoly(name), F0 = buf(p, BORE_OFF - CLR_FACE), zlip = EAR.T - CH;
    let s = ext(F0, EAR.T, ZB).subtract(erodeCut(F0, [[zlip + LAND, 0], [zlip + LAND + RELIEF, RELIEF], [ZB + 0.01, RELIEF]])).intersect(env(ZB, RC0));
    const rmin = THR_R - THR_D + CLR_THR, rcrest = rmin + 0.15, zt = ZB - THR_HOLE, zend = zt - (rcrest - THR_TIP_R), rmaj = THR_R + CLR_THR;
    let th = U([thread(rmin, rmaj, zt, THR_HOLE + 0.2), cyl(rcrest, zend, ZB + 0.2)])
      .intersect(rev([[0, zend], [THR_TIP_R, zend], [rmaj + 1, zend + rmaj + 1 - THR_TIP_R], [rmaj + 1, ZB + 1], [0, ZB + 1]]));
    th = th.add(rev([[0, ZB - (rmaj + 0.2 - rcrest) - 0.01], [rcrest, ZB - (rmaj + 0.2 - rcrest)], [rmaj + 0.2, ZB], [rmaj + 0.2, ZB + 1], [0, ZB + 1]]));
    const e = earShape(name), R = EAR.R;
    const pin = rev([[0, 0.1], [R - 0.2, 0.1], [R, 0.3], [R, EAR.T - 0.4], [R + 0.4, EAR.T], [R + 0.4, EAR.T + 0.2], [0, EAR.T + 0.2]], 48).translate([e.hole[0], e.hole[1], 0]);
    return (blanks[k] = { s: s.subtract(th), pin, zend });
  }, r => [r.s, r.pin]));
}
function earField(smp, opt) {
  const e = earShape(opt.ear); if (!e) throw new Error('unknown earring shape: ' + opt.ear);
  const px = opt.px, g = grid(px), { N, nx, ny, X, Y } = g, P = e.pts, hole = e.hole, T = EAR.T;
  const inM = rasterIn(P, X, Y, N), outM = new Uint8Array(N); for (let k = 0; k < N; k++) outM[k] = !inM[k];
  const dA = edtIdx(outM, nx, ny).D, dr = new Float64Array(N);
  for (let k = 0; k < N; k++) dr[k] = inM[k] ? dA[k] * px - px / 2 : -1;
  const w = new Float64Array(N), inside = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    const dh = Math.hypot(X[k] - hole[0], Y[k] - hole[1]);
    const a = Math.min(Math.max((dr[k] - EAR.MARGIN) / EAR.FADE, 0), 1), b = Math.min(Math.max((dh - EAR.HOLE_CLR) / EAR.FADE, 0), 1);
    w[k] = a * b; inside[k] = w[k] > 0;
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const amp = Math.min(Math.max(+opt.amp_mm || 0.5, 0.1), EAR.A_MAX);
  const rel = relief(smp, g, Object.assign({}, opt, { art_r: EAR.ART_R, art_cx: (x0 + x1) / 2, art_cy: (y0 + y1) / 2 }), inside);
  let H = new Float64Array(N); for (let k = 0; k < N; k++) H[k] = T - amp * w[k] * (1 - rel[k]);
  H = gauss(H, nx, ny, 0.09 / px);
  const M = new Uint8Array(N), H2 = new Float64Array(N);
  for (let k = 0; k < N; k++) { if (!inside[k]) H[k] = T; M[k] = inM[k]; H2[k] = inM[k] ? H[k] : 0; }
  return { g, H, H2, M, Hx: H, dr, opt, dz: 0, ear: e, amp };
}
function earBuild(smp, opt, withFit) { return scoped(() => earBuild0(smp, opt, withFit), r => [r.face]); }
function earBuild0(smp, opt, withFit) {
  opt = Object.assign({}, DEF, opt);
  const f = earField(smp, opt), { g, H, M: Mk, dr } = f, { N, nx, ny, px } = g, T = EAR.T, e = f.ear;
  const bl = earBlank(opt.ear);
  const Z = new Float32Array(N); for (let k = 0; k < N; k++) Z[k] = H[k];
  let hf = heightfieldSolid(Z, g, T + 0.6).intersect(ext(buf(earPoly(opt.ear), -0.5), T - 2, T + 0.6));
  if (opt.px < 0.1) hf = hf.simplify(0.004);
  const face = clean(bl.s.add(hf).add(bl.pin));
  // checks
  let clay = 0, sH = 0, sM = 0, minH = Infinity, slope = 0;
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
    const k = r * nx + c; if (!Mk[k]) continue;
    clay += H[k]; sH += H[k]; sM++; minH = Math.min(minH, H[k]);
    if (dr[k] > EAR.MARGIN && c > 0 && c < nx - 1 && r > 0 && r < ny - 1) slope = Math.max(slope, Math.hypot((H[k + 1] - H[k - 1]) / (2 * px), (H[k + nx] - H[k - nx]) / (2 * px)));
  }
  const hk_ = Math.round((e.hole[1] + g.cy) / px) * nx + Math.round((e.hole[0] + g.cx) / px);
  const info = { ear: e.name, rim: T, meanT: sH / sM, sheet: T, minClay: minH,
    slope: Math.atan(slope) * 180 / Math.PI, hookWall: dr[hk_] - EAR.R, ml: face.volume() / 1000, bodies: face.decompose().length };
  info.clay_cm3 = Math.max(0, clay * px * px - Math.PI * EAR.R * EAR.R * T) / 1000;
  const bb = face.boundingBox(); info.bbox = [bb.min[0], bb.min[1], bb.min[2], bb.max[0], bb.max[1], bb.max[2]];
  const warn = [];
  if (info.slope > 70) warn.push(`Steep walls ${info.slope.toFixed(0)}°: clay may stick. Lower relief or widen lines.`);
  if (info.hookWall < EAR.WALL_MIN) warn.push(`Only ${info.hookWall.toFixed(1)} mm of clay round the hook hole.`);
  const drm = new Float64Array(N); for (let k = 0; k < N; k++) drm[k] = dr[k] > EAR.MARGIN ? 10 : 0;
  const rc = releaseCheck({ g, H, dr: drm }); info.release = rc;
  if (rc.ridges) warn.push(`Release: ${rc.ridges} spot${rc.ridges > 1 ? 's' : ''} where thin, tall lines may stick or tear. Widen those lines or lower them.`);
  if (rc.grooves) warn.push(`Release: ${rc.grooves} spot${rc.grooves > 1 ? 's' : ''} with thin, deep grooves the clay may not fill. Widen or raise them.`);
  if (withFit) { const sp = earDie(opt.ear); info.overlap = fitCheck(face, sp.die, sp.post); if (info.overlap > 1e-3) warn.push('Insert hits the bottom half or post: do not print.'); }
  return { face, info, warn, field: f };
}
G.V5B = { V6, v6Opts, holeRod, isV6, init, reset, dead, scoped, free, tidy, fitOutline, sized, symmetric, noBail, backBed: (f, o) => { setHole(f.opt.hole_mm); return backBed(f, outline(f.opt.shape), o); }, setHole, hole: () => HOLE, pin: () => ({ x: PIN[0], y: PIN[1], r: PIN_R }), wand, logoStamp, setDisc: d => { DISC.xy = d.xy; }, build, shared, flip, meshOf, outlineCS, SHAPES: Object.keys(SHAPES), DEF,
  ZB, ZDT, STROKE, HEAD_T, T_RIM, DZ, FIELD, RIM_H, A_MAX,
  edt: edtIdx, RELEASE: { d: RCH_D, t: RCH_T }, EAR, earShapes: () => earList(), earBuild, earDie,
  get M() { return M; } };
})(typeof window !== 'undefined' ? window : globalThis);
