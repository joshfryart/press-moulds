// Evolve view: a fast flat stand-in for the pressed clay, for the explorer's tiles. Same outline, fit and line profile as
// the real build (v5b relief / field / earField), drawn straight into a small height picture. No 3D engine needed.
// field(st, px) -> pic; paint / toImage / draw show it; press(pic) guesses if it would press well; diff(a, b) how far apart two look;
// grace(pic) how pretty it looks.
(function (G) {
  'use strict';
  const FIELD = 2.9, RIM_W = 1.5, RIM_H = 3.8, RI = 12.5;      // v5b.js constants (the test compares with a real build)
  const V6F = { ART_R: 15.5, ART_CY: 2, BAND_CY: -1.5, BAND_Y: 10.8, BAND_W: 1.2 };
  const EARF = { T: 4, MARGIN: 0.9, FADE: 0.4, HOLE_CLR: 1.9, R: 0.8, ART_R: 15.5, A_MAX: 0.5 };
  const BLUR = 0.09, PAD = 0.7;                                // mm: the build's own softening; room round the outline
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = (v, d) => (v === undefined || v === null || !isFinite(+v)) ? d : +v;
  const smooth = t => t * t * (3 - 2 * t);
  const isEar = st => !!(st && st.ptype === 'ear6');

  // ---------- outline (kept: it only changes with the size and the shape)
  function v6Pts() {
    if (G.MouldPenCore && G.MouldPenCore.v6Pts) return G.MouldPenCore.v6Pts();
    const a = Math.asin(5 / 9), P = [];                        // hull of a 14 mm circle and a 9 mm circle 9 mm above it
    for (let i = 0; i <= 160; i++) { const t = Math.PI - a + (Math.PI + 2 * a) * i / 160; P.push([14 * Math.cos(t), 14 * Math.sin(t)]); }
    for (let i = 0; i <= 100; i++) { const t = a + (Math.PI - 2 * a) * i / 100; P.push([9 * Math.cos(t), 9 + 9 * Math.sin(t)]); }
    return P;
  }
  const geos = new Map();
  function geo(st, px) {
    const ear = isEar(st) ? (G.EAR_SHAPES || (G.V5B && G.V5B.earShapes()) || []).find(e => e.name === st.ear) : null;
    if (isEar(st) && !ear) throw new Error('unknown earring shape: ' + st.ear);
    const key = px + '|' + (ear ? ear.name : 'v6');
    if (geos.has(key)) return geos.get(key);
    const P = ear ? ear.pts : v6Pts();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const size = Math.max(x1 - x0, y1 - y0) + 2 * PAD * (ear ? 0.75 : 1), mm = size / px, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, N = px * px;
    const X = new Float32Array(px), Y = new Float32Array(px), dr = new Float32Array(N), hole = ear ? new Float32Array(N).fill(9) : null;
    for (let i = 0; i < px; i++) { X[i] = cx + (i + 0.5 - px / 2) * mm; Y[i] = cy - (i + 0.5 - px / 2) * mm; }
    // distance to the outline (mm, + inside), exact near it and capped at CAP
    const CAP = 2.6, d2 = new Float32Array(N).fill(CAP * CAP);
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, ay] = P[j], ex = P[i][0] - ax, ey = P[i][1] - ay, ll = ex * ex + ey * ey || 1e-12;
      const c0 = Math.max(0, Math.floor((Math.min(ax, ax + ex) - CAP - X[0]) / mm)), c1 = Math.min(px - 1, Math.ceil((Math.max(ax, ax + ex) + CAP - X[0]) / mm));
      const r0 = Math.max(0, Math.floor((Y[0] - Math.max(ay, ay + ey) - CAP) / mm)), r1 = Math.min(px - 1, Math.ceil((Y[0] - Math.min(ay, ay + ey) + CAP) / mm));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const qx = X[c] - ax, qy = Y[r] - ay, t = clamp((qx * ex + qy * ey) / ll, 0, 1), u = qx - t * ex, v = qy - t * ey, d = u * u + v * v, k = r * px + c;
        if (d < d2[k]) d2[k] = d;
      }
    }
    for (let r = 0; r < px; r++) {                             // inside: even-odd along each row
      const y = Y[r], cr = [];
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y)) cr.push((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]); }
      cr.sort((a, b) => a - b); let q = 0;
      for (let c = 0; c < px; c++) { while (q < cr.length && cr[q] <= X[c]) q++; const d = Math.sqrt(d2[r * px + c]); dr[r * px + c] = q & 1 ? d : -d; }
    }
    const mask = new Uint8Array(N), art = new Uint8Array(N), fade = ear ? new Float32Array(N) : null; let area = 0;
    for (let k = 0; k < N; k++) {
      mask[k] = dr[k] > 0 ? 1 : 0;
      if (ear) {
        const dh = Math.hypot(X[k % px] - ear.hole[0], Y[(k / px) | 0] - ear.hole[1]); hole[k] = dh - EARF.R;
        fade[k] = clamp((dr[k] - EARF.MARGIN) / EARF.FADE, 0, 1) * clamp((dh - EARF.HOLE_CLR) / EARF.FADE, 0, 1);
        if (dh < EARF.R) mask[k] = 0;
      }
      art[k] = ear ? (fade[k] > 0 ? 1 : 0) : dr[k] > RIM_W - 0.5 ? 1 : 0; area += art[k];
    }
    const g = { key, ear, px, mm, X, Y, dr, hole, mask, art, fade, area, cx, cy };
    if (geos.size > 12) geos.delete(geos.keys().next().value);
    geos.set(key, g); return g;
  }

  // ---------- line profile: height (0..1) by squared distance, already softened by the build's blur and a little by the pixel
  const LN = 256, luts = new Map();
  function lut(hl, sig) {
    const key = hl.toFixed(4) + '|' + sig.toFixed(4);
    if (luts.has(key)) return luts.get(key);
    const R = hl + 2.2 * sig, T = new Float32Array(LN + 2), M = 24;
    let ws = 0; const w = []; for (let i = -M; i <= M; i++) { const v = Math.exp(-0.5 * (3 * i / M) ** 2); w.push(v); ws += v; }
    for (let q = 0; q <= LN; q++) { const d = R * Math.sqrt(q / LN); let a = 0;
      for (let i = -M; i <= M; i++) { const u = (d + 3 * sig * i / M) / hl; if (u > -1 && u < 1) a += w[i + M] * Math.sqrt(1 - u * u); }
      T[q] = a / ws; }
    const e = T[LN]; for (let q = 0; q <= LN; q++) T[q] = Math.max(0, T[q] - e);
    const o = { T, R, k: LN / (R * R) };
    if (luts.size > 60) luts.clear();
    luts.set(key, o); return o;
  }

  const levels = px => px <= 100 ? { n: 900, grid: 84 } : px <= 170 ? { n: 1500, grid: 116 } : { n: 3000, grid: 240 };

  // hundreds of tiny loose bits mean grain finer than the sampling can follow: it draws as speckle and grabs the clay
  function speck(ls) {
    if (!ls || ls.length <= 60) return false; let len = 0, R = 1e-9;
    for (const l of ls) for (const q of l) R = Math.max(R, Math.abs(q[0] - ls[0][0][0]), Math.abs(q[1] - ls[0][0][1]));
    for (const l of ls) for (let i = 1; i < l.length; i++) len += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
    return len / ls.length / R < 0.13;       // R is between half and all of the picture's width
  }
  // opts: { n, grid, smp (already sampled) }
  function field(st, px, opts) {
    opts = opts || {}; px = Math.round(px || 128);
    const MIX = G.MouldMix, L = levels(px), t0 = now();
    const smp = opts.smp || MIX.sample(st, opts.n || L.n, { grid: opts.grid || L.grid });
    const t1 = now(), g = geo(st, px), { mm, X, Y, art, dr } = g, N = px * px, ear = g.ear;
    const band = !ear && st.top !== 'full', carved = st.style === 'carved';
    const amp = ear ? clamp(Math.min(num(st.amp_mm, 0.5), EARF.A_MAX), 0.1, EARF.A_MAX) : clamp(num(st.amp_mm, 0.6), 0.1, 0.8);
    const artR = ear ? EARF.ART_R : band ? RI : V6F.ART_R, s = artR * num(st.fill_pct, 92) / 100, line = num(st.line_mm, 0.8);
    const turn = MIX && MIX.own(st) ? 0 : num(st.rotate_deg, 0), a = -turn * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), mir = st.mirror ? -1 : 1;
    const ox = num(st.off_x, 0) + (ear ? g.cx : 0), oy = num(st.off_y, 0) + (ear ? g.cy : band ? V6F.BAND_CY : V6F.ART_CY);
    const rel = new Float32Array(N);
    if (smp.kind === 'drawing') {
      const sg = carved ? -1 : 1, tg = G.MouldPenCore && G.MouldPenCore.tunnelGuard, V6 = G.V5B ? G.V5B.V6 : { TY: 13.6, HR: 1.4 };
      for (let k = 0; k < N; k++) if (art[k]) { const y = Y[(k / px) | 0]; let v = sg * smp.heightAt(mir * X[k % px], y); if (v < 0) v = ear || !tg ? v * 0.96 : Math.max(v, tg(y, V6) - 1); rel[k] = v; }
    } else if (smp.surf) surface(smp.surf, rel, g, { s, ca, sa, mir, ox, oy, carved });
    else {
      lines(smp, rel, g, { s, ca, sa, mir, ox, oy, line, sig: Math.hypot(BLUR, (opts.sharp === undefined ? 0.3 : opts.sharp) * mm) });
      if (carved) for (let k = 0; k < N; k++) if (art[k]) rel[k] = 1 - rel[k];
    }
    const H = new Float32Array(N); let ink = 0;
    if (ear) for (let k = 0; k < N; k++) { if (art[k]) { H[k] = EARF.T - amp * g.fade[k] * (1 - rel[k]); ink += carved ? 1 - rel[k] : Math.abs(rel[k]); } else H[k] = EARF.T; }
    else for (let r = 0, k = 0; r < px; r++) {
      const u = band ? smooth(clamp((Y[r] - (V6F.BAND_Y - V6F.BAND_W / 2)) / V6F.BAND_W, 0, 1)) : 0;
      for (let c = 0; c < px; c++, k++) {
        const d = dr[k]; if (d <= 0) continue;
        if (art[k]) { ink += (1 - u) * (carved ? 1 - rel[k] : Math.abs(rel[k])); if (u) rel[k] = rel[k] * (1 - u) + u; }
        let h = d > RIM_W * 0.85 ? FIELD + amp * rel[k] : 0;
        if (d < RIM_W) { const t = 2 * d / RIM_W - 1, b = FIELD - 0.2 + (RIM_H - FIELD + 0.2) * Math.sqrt(Math.max(0, 1 - t * t)); if (b > h) h = b; }
        H[k] = h;
      }
    }
    // the press check wants the lines crisp and at one set scale, so it draws them once more on its own grid (about 1 ms)
    const again = opts.sharp === undefined ? () => field(st, Math.round(px * mm / PR.MM), { smp, sharp: 0 }) : null;
    return { again, drawing: smp.kind === 'drawing', speck: !smp.surf && smp.kind !== 'drawing' && speck(smp.lines), w: px, h: px, px, mm, x0: X[0], y0: Y[0], mask: g.mask, art, H, rel, dr, geo: g, ink: ink / (g.area || 1), soft: !!smp.surf, amp, line, carved, band, ear: !!ear, style: carved ? 'carved' : 'raised',
      warnings: smp.warnings || [], ms: { sample: t1 - t0, draw: now() - t1 } };
  }
  const now = () => (G.performance && G.performance.now ? G.performance.now() : Date.now());

  function lines(smp, rel, g, o) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const L of smp.lines || []) for (let i = 0; i < L.length; i++) { const x = L[i][0], y = L[i][1]; if (!isFinite(x) || !isFinite(y)) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!(x1 >= x0)) throw new Error('nothing to draw in this range');
    const { px, mm, art } = g, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, half = Math.max(x1 - cx, y1 - cy) || 1, w = o.line / o.s, k = smp.mm ? 1 : o.s * (1 - w / 2) / half;
    // design -> picture pixels in one step
    const A = smp.mm ? [1, 0, 0, 0, 1, 0] : [k * o.mir * o.ca, k * o.sa, o.ox - k * (o.mir * o.ca * cx + o.sa * cy), -k * o.mir * o.sa, k * o.ca, o.oy + k * (o.mir * o.sa * cx - o.ca * cy)];
    const im = 1 / mm, X0 = g.X[0], Y0 = g.Y[0], neg = smp.depths && smp.depths.some(d => d < 0) ? new Float32Array(rel.length) : null;
    const MIN = 0.45, MIN2 = MIN * MIN;                        // px: points closer than this say nothing new
    (smp.lines || []).forEach((L, li) => {
      const dep = smp.depths ? +smp.depths[li] || 1 : 1, wd = smp.widths ? +smp.widths[li] || 1 : 1, B = dep < 0 ? neg : rel;
      const T = lut(o.line / 2 * wd, o.sig), R = T.R * im, R2 = R * R, tk = T.k * mm * mm, tab = T.T;
      let ax = NaN, ay = 0, n = 0, lx = NaN, ly = 0;
      const seg = (ax, ay, bx, by) => {
        const ex = bx - ax, ey = by - ay, ll = ex * ex + ey * ey, il = ll > 0 ? 1 / ll : 0;
        let r0 = Math.ceil((ay < by ? ay : by) - R), r1 = Math.floor((ay > by ? ay : by) + R), c0 = Math.ceil((ax < bx ? ax : bx) - R), c1 = Math.floor((ax > bx ? ax : bx) + R);
        if (r0 < 0) r0 = 0; if (c0 < 0) c0 = 0; if (r1 >= px) r1 = px - 1; if (c1 >= px) c1 = px - 1;
        if (c1 - c0 > 4 * R + 6 && Math.abs(ey) > 1e-6) {      // long slanted line: only the cells near it in each row
          const ix = ex / ey, sp = R * Math.sqrt(1 + ix * ix) + 1;
          for (let r = r0; r <= r1; r++) { const m = ax + (r - ay) * ix; row(r, Math.max(c0, Math.floor(m - sp)), Math.min(c1, Math.ceil(m + sp)), ax, ay, ex, ey, il); }
        } else for (let r = r0; r <= r1; r++) row(r, c0, c1, ax, ay, ex, ey, il);
      };
      const row = (r, c0, c1, ax, ay, ex, ey, il) => {
        const qy = r - ay, o_ = r * px;
        for (let c = c0; c <= c1; c++) {
          const qx = c - ax; let t = (qx * ex + qy * ey) * il; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const u = qx - t * ex, v = qy - t * ey, d = u * u + v * v;
          if (d >= R2) continue;
          const f = d * tk, i = f | 0, h = dep * (tab[i] + (tab[i + 1] - tab[i]) * (f - i)), q = o_ + c;
          if (dep > 0 ? h > B[q] : h < B[q]) B[q] = h;
        }
      };
      for (let i = 0; i < L.length; i++) {
        const x = L[i][0], y = L[i][1]; if (!isFinite(x) || !isFinite(y)) continue;
        const X = (A[0] * x + A[1] * y + A[2] - X0) * im, Y = (Y0 - (A[3] * x + A[4] * y + A[5])) * im;
        n++; lx = X; ly = Y;
        if (n === 1) { ax = X; ay = Y; continue; }
        const dx = X - ax, dy = Y - ay; if (dx * dx + dy * dy < MIN2) continue;
        seg(ax, ay, X, Y); ax = X; ay = Y;
      }
      if (n > 1 && (lx !== ax || ly !== ay)) seg(ax, ay, lx, ly);
    });
    for (let q = 0; q < rel.length; q++) rel[q] = art[q] ? rel[q] + (neg ? neg[q] : 0) : 0;
  }

  function surface(sf, rel, g, o) {
    const { xs, ys, m } = sf; let Z = sf.Z, bad = 0, any = false;
    for (let k = 0; k < m * m; k++) if (isFinite(Z[k])) any = true; else bad++;
    if (!any) throw new Error('surface has no real values in this range');
    if (bad) {                                                 // holes take the nearest real value, a ring at a time
      Z = Float64Array.from(Z); let F = []; for (let k = 0; k < m * m; k++) if (isFinite(Z[k])) F.push(k); else Z[k] = NaN;
      while (F.length) { const E = []; for (const k of F) { const c = k % m, v = Z[k];
        if (c > 0 && Z[k - 1] !== Z[k - 1]) { Z[k - 1] = v; E.push(k - 1); } if (c < m - 1 && Z[k + 1] !== Z[k + 1]) { Z[k + 1] = v; E.push(k + 1); }
        if (k >= m && Z[k - m] !== Z[k - m]) { Z[k - m] = v; E.push(k - m); } if (k < m * m - m && Z[k + m] !== Z[k + m]) { Z[k + m] = v; E.push(k + m); } } F = E; }
    }
    const { px, X, Y, art } = g, mx = (xs[0] + xs[m - 1]) / 2, my = (ys[0] + ys[m - 1]) / 2, half = Math.max(Math.abs(xs[m - 1] - xs[0]), Math.abs(ys[m - 1] - ys[0])) / 2 || 1;
    const dx = (xs[m - 1] - xs[0]) / (m - 1), dy = (ys[m - 1] - ys[0]) / (m - 1), pick = [], step = Math.max(1, Math.floor(g.area / 3000)); let n = 0;
    for (let k = 0; k < rel.length; k++) {
      if (!art[k]) continue;
      const x = X[k % px] - o.ox, y = Y[(k / px) | 0] - o.oy, u = o.mir * (x * o.ca - y * o.sa) / o.s, v = (x * o.sa + y * o.ca) / o.s;
      const fj = clamp((mx + u * half - xs[0]) / dx, 0, m - 1), fi = clamp((my + v * half - ys[0]) / dy, 0, m - 1), j = Math.min(fj | 0, m - 2), i = Math.min(fi | 0, m - 2), tj = fj - j, ti = fi - i, q = i * m + j;
      const z = (Z[q] * (1 - tj) + Z[q + 1] * tj) * (1 - ti) + (Z[q + m] * (1 - tj) + Z[q + m + 1] * tj) * ti;
      rel[k] = z; if (n++ % step === 0) pick.push(z);
    }
    const S = Float64Array.from(pick).sort(), lo = S[Math.round((S.length - 1) * 0.01)], hi = S[Math.round((S.length - 1) * 0.99)];
    for (let k = 0; k < rel.length; k++) if (art[k]) { const t = hi > lo ? clamp((rel[k] - lo) / (hi - lo), 0, 1) : 0.5; rel[k] = o.carved ? 1 - t : t; }
  }

  // ---------- picture
  // look: 'clay' (default), 'dark' (a touch brighter rim, for the dark theme), 'light', 'stone'
  const LOOKS = {
    clay: { lo: [92, 44, 28], mid: [196, 120, 84], hi: [255, 226, 196], sky: 0.20 },
    dark: { lo: [84, 42, 30], mid: [205, 128, 90], hi: [255, 230, 202], sky: 0.27 },
    light: { lo: [104, 54, 36], mid: [198, 124, 90], hi: [255, 228, 200], sky: 0.17 },
    stone: { lo: [52, 50, 54], mid: [168, 164, 160], hi: [250, 248, 242], sky: 0.2 },
  };
  function box(A, w, h, r, T, O) {                             // box blur, radius r px, edges held
    const n = 2 * r + 1;
    for (let y = 0; y < h; y++) { const o = y * w; let s = A[o] * (r + 1); for (let i = 1; i <= r; i++) s += A[o + Math.min(i, w - 1)];
      for (let x = 0; x < w; x++) { T[o + x] = s / n; const p = x + r + 1, q = x - r; s += A[o + (p < w ? p : w - 1)] - A[o + (q > 0 ? q : 0)]; } }
    const S = new Float64Array(w); for (let x = 0; x < w; x++) S[x] = T[x] * (r + 1);
    for (let i = 1; i <= r; i++) { const o = Math.min(i, h - 1) * w; for (let x = 0; x < w; x++) S[x] += T[o + x]; }
    for (let y = 0; y < h; y++) { const o = y * w, p = Math.min(y + r + 1, h - 1) * w, q = Math.max(y - r, 0) * w; for (let x = 0; x < w; x++) { O[o + x] = S[x] / n; S[x] += T[p + x] - T[q + x]; } }
    return O;
  }
  const grain = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) & 255) / 255 - 0.5; };
  function paint(pic, dst, look) {
    if (dst && dst.putImageData) { const im = dst.createImageData(pic.w, pic.h); paint(pic, im.data, look); dst.putImageData(im, 0, 0); return dst; }
    const K = LOOKS[look] || LOOKS.clay, { w, h, mm, H, dr } = pic, hole = pic.geo.hole, N = w * h, edge = pic.ear ? EARF.T : FIELD;
    const S = new Float32Array(N), T = new Float32Array(N), O = new Float32Array(N);
    // a rounded clay edge in place of the sharp drop, so the outline catches the light softly
    const RD = pic.ear ? 0.75 : 0.55;
    for (let k = 0; k < N; k++) { let d = dr[k]; if (hole && hole[k] < d) d = hole[k];
      const t = clamp(d / RD, 0, 1), e = Math.sqrt(1 - (1 - t) * (1 - t)); S[k] = d > 0 ? (H[k] || edge) - (1 - e) * RD * 1.1 : edge - RD * 1.1; }
    if (mm < 0.13) S.set(box(S, w, h, 1, T, O));               // big picture: takes the hard step inside the rim off
    const br = Math.max(1, Math.round(0.5 / mm)); box(box(S, w, h, br, T, O), w, h, br, T, O);   // near average (twice = round): dips are darker, tops lighter
    const low = pic.ear ? EARF.T - pic.amp : FIELD, wide = pic.soft ? 0.30 : 0.10;    // higher clay is lighter too; soft z = shapes need it most
    const lx = -0.50, ly = 0.58, lz = 0.64, hx = -0.275, hy = 0.32, hz = 0.906, gz = 1.25 / (2 * mm), sz = w < 200 ? 0.6 : 1.7;
    const [l0, l1, l2] = K.lo, [m0, m1, m2] = K.mid, [h0, h1, h2] = K.hi;
    for (let r = 0, k = 0; r < h; r++) for (let c = 0; c < w; c++, k++) {
      let d = dr[k]; if (hole && hole[k] < d) d = hole[k];
      const al = d / mm + 0.5, o = 4 * k;
      if (al <= 0) { dst[o] = dst[o + 1] = dst[o + 2] = dst[o + 3] = 0; continue; }
      const xl = c ? k - 1 : k, xr = c < w - 1 ? k + 1 : k, yu = r ? k - w : k, yd = r < h - 1 ? k + w : k;
      const gx = (S[xr] - S[xl]) * gz, gy = (S[yu] - S[yd]) * gz, il = 1 / Math.sqrt(1 + gx * gx + gy * gy);
      const nl = (lz - gx * lx - gy * ly) * il, dif = nl > 0 ? nl : 0;
      let sp = (hz - gx * hx - gy * hy) * il; sp = sp > 0 ? sp * sp : 0; sp *= sp; sp *= sp; sp *= sp * sp;   // soft, waxy
      const ao = clamp((S[k] - O[k]) * 1.1, -0.42, 0.24), fall = 0.05 * (1 - (c / w + r / h));
      let v = 0.05 + K.sky * il + dif * 0.60 + ao * 0.72 + (clamp((S[k] - low) / pic.amp, 0, 1) - 0.4) * wide + fall + grain((c / sz) | 0, (r / sz) | 0) * 0.022;
      v = v < 0 ? 0 : v > 1 ? 1 : v;
      // shade -> clay -> light, then the sheen
      let R, Gg, B;
      if (v < 0.58) { const t = v / 0.58; R = l0 + (m0 - l0) * t; Gg = l1 + (m1 - l1) * t; B = l2 + (m2 - l2) * t; }
      else { const t = (v - 0.58) / 0.42; R = m0 + (h0 - m0) * t; Gg = m1 + (h1 - m1) * t; B = m2 + (h2 - m2) * t; }
      const g_ = sp * 16; dst[o] = R + g_; dst[o + 1] = Gg + g_; dst[o + 2] = B + g_; dst[o + 3] = al >= 1 ? 255 : al * 255;
    }
    return dst;
  }
  function toImage(pic, look) { return { data: paint(pic, new Uint8ClampedArray(pic.w * pic.h * 4), look), w: pic.w, h: pic.h }; }
  // browser helper: draws st on a canvas (square picture, centred), gives the pic back, or null when it does not draw
  function draw(cv, st, opts) {
    opts = opts || {};
    const g = cv.getContext('2d'), n = Math.min(cv.width, cv.height); g.clearRect(0, 0, cv.width, cv.height);
    let pic; try { pic = opts.pic && opts.pic.px === n ? opts.pic : field(st, n, opts); } catch (e) { return null; }
    const im = g.createImageData(n, n); paint(pic, im.data, opts.look); g.putImageData(im, (cv.width - n) >> 1, (cv.height - n) >> 1);
    return pic;
  }

  // ---------- would it press well? The build's own release check rolls a flat 0.7 mm disc over the clay; this does the same
  // with 12 points on the disc's edge, read between pixels, so it works on a rough grid.
  // The rough grid reads line tops and sides a little steep, so T is higher than the build's 0.36 mm: set on 150 random designs.
  const PR = { R: 0.35, T: 0.44, EMPTY: 0.06, FULL: 0.8, OK: 0.3, MM: 0.21 };
  function rolled(A, w, idx, mm, mx, out) {
    const n = 12, D = new Int32Array(n), W = new Float32Array(4 * n), q = PR.R / mm;
    for (let i = 0; i < n; i++) { const x = q * Math.cos(i * Math.PI / 6 + 0.13), y = q * Math.sin(i * Math.PI / 6 + 0.13), fx = Math.floor(x), fy = Math.floor(y), tx = x - fx, ty = y - fy;
      D[i] = fy * w + fx; W[4 * i] = (1 - tx) * (1 - ty); W[4 * i + 1] = tx * (1 - ty); W[4 * i + 2] = (1 - tx) * ty; W[4 * i + 3] = tx * ty; }
    const s = mx ? 1 : -1;
    for (let j = 0; j < idx.length; j++) { const k = idx[j]; let v = s * A[k];
      for (let i = 0; i < n; i++) { const p = k + D[i], u = s * (A[p] * W[4 * i] + A[p + 1] * W[4 * i + 1] + A[p + w] * W[4 * i + 2] + A[p + w + 1] * W[4 * i + 3]); if (u > v) v = u; }
      out[k] = s * v; }
    return out;
  }
  function press(pic) {
    if (pic.pr) return pic.pr;
    if (pic.drawing) return (pic.pr = { ok: true, score: 1, thin: 9, gap: 9, ink: pic.ink, why: '' });      // shading reads as thin lines here. A drawing gets its own check, and a fix, when it is kept
    const p = pic.again ? pic.again() : pic, o = judge(p, pic.ink); pic.again = null;
    return (pic.pr = o);
  }
  function judge(pic, ink) {
    const { w, mm, H, dr, geo: g } = pic, N = w * w, lim = pic.ear ? EARF.MARGIN : RIM_W + 0.3;
    if (!g.pi) { const a = [], b = []; for (let k = 0; k < N; k++) { if (dr[k] > lim) a.push(k); if (dr[k] > lim - 0.45) b.push(k); } g.pi = Int32Array.from(a); g.pw = Int32Array.from(b); }
    const A = g.pi, B = g.pw, m2 = mm * mm; let thin = 0, gap = 0;
    const lo = rolled(H, w, B, mm, false, H.slice()), op = rolled(lo, w, A, mm, true, new Float32Array(N));
    const hi = rolled(H, w, B, mm, true, H.slice()), cl = rolled(hi, w, A, mm, false, new Float32Array(N));
    for (let j = 0; j < A.length; j++) { const k = A[j]; if (H[k] - op[k] > PR.T) thin++; else if (cl[k] - H[k] > PR.T) gap++; }
    thin *= m2; gap *= m2;
    const bad = thin + gap, why = [];
    let score = Math.exp(-bad / 2.5);
    if (thin > PR.OK) why.push('thin tall lines'); if (gap > PR.OK) why.push('narrow deep gaps');
    if (ink < PR.EMPTY) { why.push('almost empty'); score *= clamp(ink / PR.EMPTY, 0, 1) * 0.5; }
    else if (ink > PR.FULL) { why.push('too crowded'); score *= 0.5; }
    if (pic.speck) { why.push('very fine grain'); score *= 0.3; }
    const ok = !pic.speck && bad <= PR.OK && ink >= PR.EMPTY && ink <= PR.FULL;
    if (!ok && !why.length) why.push(thin > gap ? 'thin tall lines' : 'narrow deep gaps');
    return { ok, score, thin, gap, ink, why: why.join(', ') };
  }

  // ---------- how different do two look? 0 same, about 1 unrelated. Blurred relief on two small grids over the outline.
  const LV = [16, 34];
  function sig(pic) {
    if (pic.sig) return pic.sig;
    const { w, rel, art, geo: g } = pic, out = [];
    let y1 = 0; if (pic.band) while (y1 < w && g.Y[y1] > V6F.BAND_Y - V6F.BAND_W) y1++;   // the plain band is the same on all: leave it out
    for (const n of LV) {
      const s = new Float32Array(n * n), c = new Float32Array(n * n), f = n / w;
      for (let y = y1, k = y1 * w; y < w; y++) { const v = (y + 0.5) * f - 0.5, i = Math.floor(v), tv = v - i;
        for (let x = 0; x < w; x++, k++) { if (!art[k]) continue; const u = (x + 0.5) * f - 0.5, j = Math.floor(u), tu = u - j, z = rel[k];
          for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= n || J >= n) continue; const q = I * n + J, wt = (a ? tv : 1 - tv) * (b ? tu : 1 - tu); s[q] += wt * z; c[q] += wt; } } }
      const min = 0.3 / (f * f), A = new Float32Array(n * n), M = new Uint8Array(n * n);
      for (let q = 0; q < n * n; q++) if (c[q] > min) { A[q] = s[q] / c[q]; M[q] = 1; }
      const S = new Float32Array(n * n);                       // light 3 x 3 blur inside the outline
      for (let q = 0; q < n * n; q++) { if (!M[q]) continue; let t = 0, tw = 0; const x = q % n, y = (q / n) | 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const I = y + a, J = x + b; if (I < 0 || J < 0 || I >= n || J >= n || !M[I * n + J]) continue; const wt = (a ? 1 : 2) * (b ? 1 : 2); t += wt * A[I * n + J]; tw += wt; } S[q] = t / tw; }
      let m = 0, v = 0, e = 0; for (let q = 0; q < n * n; q++) if (M[q]) { m += S[q]; e++; } m /= e || 1; for (let q = 0; q < n * n; q++) if (M[q]) v += (S[q] - m) ** 2;
      out.push({ n, S, M, v: v / (e || 1) });
    }
    return (pic.sig = out);
  }
  function diff(a, b) {
    const A = sig(a), B = sig(b); let out = 0;
    for (let l = 0; l < LV.length; l++) {
      const P = A[l], Q = B[l], n = P.n; let best = Infinity;
      const at = (dy, dx) => { let s = 0, c = 0; for (let y = Math.max(0, -dy); y < n - Math.max(0, dy); y++) for (let x = Math.max(0, -dx); x < n - Math.max(0, dx); x++) { const p = y * n + x, q = p + dy * n + dx; if (P.M[p] && Q.M[q]) { const d = P.S[p] - Q.S[q]; s += d * d; c++; } } return c ? s / c : 1; };
      if (l === 0) best = at(0, 0); else for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) best = Math.min(best, at(dy, dx) * (dx || dy ? 1.08 : 1));
      out += (l ? 0.55 : 0.45) * Math.sqrt(best / (P.v + Q.v + 4e-4));
    }
    if (a.geo.ear !== b.geo.ear || a.band !== b.band) out += 0.15;
    return clamp(0.65 * out, 0, 1);                           // small steps stay under 0.15, strangers sit near 0.7 to 1
  }

  // ---------- is it pretty? A quick eye over the small picture: does it repeat round or mirror, is it balanced and well
  // spread, do its lines end somewhere sensible, is there room between them. All parts 0..1; loose and clutter are bad.
  const GA = 120, GR = 13, NS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
  function grace(pic) {
    if (pic.gr) return pic.gr;
    const { w, mm, rel, art, geo: g, carved, soft } = pic, N = w * w, cx = pic.ear ? g.cx : 0, cy = pic.ear ? g.cy : pic.band ? V6F.BAND_CY : V6F.ART_CY;
    const R = pic.ear ? Math.sqrt(g.area / Math.PI) * mm * 1.05 : RI - 0.3, top = pic.band ? V6F.BAND_Y - V6F.BAND_W / 2 : 99, C0 = (cx - g.X[0]) / mm, R0 = (g.Y[0] - cy) / mm, Rp = R / mm;
    if (!g.gi) { const a = []; for (let k = 0; k < N; k++) if (art[k] && g.Y[(k / w) | 0] < top && Math.hypot(k % w - C0, ((k / w) | 0) - R0) <= Rp) a.push(k); g.gi = Int32Array.from(a); g.gm = new Uint8Array(N); for (const k of a) g.gm[k] = 1; }
    const gi = g.gi, gm = g.gm, A = new Float32Array(N); for (let j = 0; j < gi.length; j++) { const k = gi[j]; A[k] = carved ? 1 - rel[k] : Math.min(1, Math.abs(rel[k])); }
    // round the face: rings of points, read from a slightly blurred copy so a near miss still counts
    const B = box(A, w, w, 1, new Float32Array(N), new Float32Array(N)), P = new Float32Array(GR * GA), W = new Float32Array(GR * GA); let m = 0, ws = 0;
    if (!g.gp) { const T = g.gp = { c: new Int32Array(GR * GA).fill(-1), f: new Float32Array(4 * GR * GA) }; for (let i = 0; i < GR; i++) { const r = Rp * (i + 1) / (GR + 0.6); for (let a = 0; a < GA; a++) {      // where each point sits, kept with the outline
      const t = a * 2 * Math.PI / GA, x = C0 + r * Math.cos(t), y = R0 - r * Math.sin(t), c = Math.floor(x), q = Math.floor(y), u = x - c, v = y - q, o = i * GA + a; if (!gm[Math.round(y) * w + Math.round(x)]) continue;
      T.c[o] = q * w + c; T.f[4 * o] = (1 - u) * (1 - v); T.f[4 * o + 1] = u * (1 - v); T.f[4 * o + 2] = (1 - u) * v; T.f[4 * o + 3] = u * v; } } }
    const pc = g.gp.c, pf = g.gp.f; for (let o = 0; o < GR * GA; o++) { const k = pc[o]; if (k < 0) continue; const i = (o / GA | 0) + 1; P[o] = B[k] * pf[4 * o] + B[k + 1] * pf[4 * o + 1] + B[k + w] * pf[4 * o + 2] + B[k + w + 1] * pf[4 * o + 3]; W[o] = i; m += P[o] * i; ws += i; }
    m /= ws || 1; let v0 = 0; for (let o = 0; o < P.length; o++) if (W[o]) v0 += W[o] * (P[o] - m) ** 2; v0 = v0 / (ws || 1) + 1e-5;
    const like = (d, flip, j) => { let s = 0, c = 0; for (let i = j - 1; i < GR; i += j) { const o = i * GA, wi = i + 1; for (let a = 0; a < GA; a += j) { let b = flip ? d - a : a + d; if (b < 0) b += GA; else if (b >= GA) b -= GA; if (W[o + a] && W[o + b]) { const z = P[o + a] - P[o + b]; s += wi * z * z; c += wi; } } } return c ? 1 - s / c / (2 * v0) : 0; };
    let rot = -1, n = 0, mir = -1, axis = 0;
    for (const k of NS) { const s = like(Math.round(GA / k), false, 1) + (k > 2 ? 0.02 : -0.04); if (s > rot + (n && k % n === 0 ? -0.05 : 0)) { rot = Math.max(rot, s); n = k; } }
    let h0 = 0; for (let h = 0; h < GA; h += 2) { const s = like(h, true, 2); if (s > mir) { mir = s; h0 = h; } }
    mir = -1; for (let q = h0 - 1; q <= h0 + 1; q++) { const h = (q + GA) % GA, s = like(h, true, 1); if (s > mir) { mir = s; axis = h * 180 / GA; } }
    rot = clamp(rot, 0, 1); mir = clamp(mir, 0, 1);
    const sq = v => clamp((v - 0.2) / 0.62, 0, 1), sym = Math.max(sq(rot), 0.86 * sq(0.95 * mir));     // two halves alike is good, repeating round is better
    // balance: middle of the ink against the middle of the face
    let sx = 0, sy = 0, si = 0; for (let j = 0; j < gi.length; j++) { const k = gi[j], z = A[k]; sx += z * (k % w - C0); sy += z * (((k / w) | 0) - R0); si += z; }
    const ink = si / (gi.length || 1), off = si ? Math.hypot(sx, sy) / si / Rp : 1, balance = clamp(1.12 - off * 4, 0, 1);
    if (soft) return (pic.gr = { score: clamp(0.45 + 0.4 * sym + 0.15 * balance, 0, 1), sym, balance, fill: 1, loose: 0, clutter: 0, n, axis, rot, mir, ink, len: 0, size: 1, even: 1 });
    // even: ink in 7 x 7 patches, how much it varies (a flowing field is even though it does not repeat)
    const Q = new Float32Array(49), qn = new Float32Array(49); for (let j = 0; j < gi.length; j++) { const k = gi[j], x = clamp(((k % w - C0) / Rp + 1) * 3.5, 0, 6.99) | 0, y = clamp((((k / w) | 0) - R0) / Rp * 3.5 + 3.5, 0, 6.99) | 0; Q[y * 7 + x] += A[k]; qn[y * 7 + x]++; }
    let qm = 0, qv = 0, qc = 0, bare = 0; const big = Math.max(...qn) * 0.6; for (let q = 0; q < 49; q++) if (qn[q] > big) { const z = Q[q] / qn[q]; qm += z; qc++; if (z < 0.04) bare++; } qm /= qc || 1; for (let q = 0; q < 49; q++) if (qn[q] > big) qv += (Q[q] / qn[q] - qm) ** 2;
    const even = clamp(1.35 - Math.sqrt(qv / (qc || 1)) / (qm + 0.02) * 1.5, 0, 1);
    // thin to one pixel wide, then count ends, little bits and line length
    const S = new Uint8Array(N), big2 = Rp * Rp; let L = []; for (let j = 0; j < gi.length; j++) { const k = gi[j]; if (A[k] > 0.42) { S[k] = 1; L.push(k); } }
    const D = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];      // round a pixel, clockwise
    for (let pass = 0, still = 0; pass < 24 && still < 2; pass++) { const kill = [];
      for (const k of L) { const a = S[k + D[0]], b = S[k + D[1]], c = S[k + D[2]], d = S[k + D[3]], e = S[k + D[4]], f = S[k + D[5]], h = S[k + D[6]], i = S[k + D[7]], q = a + b + c + d + e + f + h + i; if (q < 2 || q > 6) continue;
        const t = (!a && b) + (!b && c) + (!c && d) + (!d && e) + (!e && f) + (!f && h) + (!h && i) + (!i && a); if (t !== 1) continue; if (pass & 1 ? (a && c && h) || (a && e && h) : (a && c && e) || (c && e && h)) continue; kill.push(k); }
      for (const k of kill) S[k] = 0; if (kill.length) { L = L.filter(k => S[k]); still = 0; } else still++; }
    let ends = 0, cut = 0, bits = 0, rad = 0, inner = 0; const rim = k => { for (const d of D) if (!gm[k + 2 * d] || !gm[k + d]) return true; return false; };
    for (const k of L) { let q = 0, t = 0, p = S[k + D[7]]; for (const d of D) { const z = S[k + d]; q += z; t += !p && z; p = z; } const x = k % w - C0, y = ((k / w) | 0) - R0; rad = Math.max(rad, x * x + y * y); if (x * x + y * y < 0.3 * big2) inner++; if (q <= 1 || (q === 2 && t === 1)) { if (rim(k)) cut++; else ends++; } }
    const seen = new Uint8Array(N); for (const k0 of L) if (!seen[k0]) { const F = [k0]; let c = 0, edge = false; seen[k0] = 1; while (F.length) { const k = F.pop(); c++; if (!edge && rim(k)) edge = true; for (const d of D) if (S[k + d] && !seen[k + d]) { seen[k + d] = 1; F.push(k + d); } } if (c * mm < 3) bits += edge ? 0.5 : 1; else if (c * mm < 5.5) bits += edge ? 0.15 : 0.4; }
    const len = L.length * mm, space = len ? gi.length * mm * mm / len : 99;      // mm: typical room from line to line
    // how much of the face is close to a line, and does it reach far enough out
    let far = 0; { const F = new Float32Array(N); for (const k of L) F[k] = 1; const rr = Math.round(2.6 / mm), M = box(F, w, w, rr, new Float32Array(N), new Float32Array(N)); for (let j = 0; j < gi.length; j++) if (M[gi[j]] < 1e-4) far++; } far /= gi.length || 1;
    const size = Math.sqrt(rad) / Rp, fill = clamp(1.15 - 1.5 * far, 0, 1) * clamp((size - 0.35) / 0.4, 0, 1) * clamp(ink / 0.12, 0, 1) * (inner ? 1 : 0.7);
    // ends that repeat round the face look meant, stray ones do not; lines run off the edge are fine on an all-over pattern
    const meant = 1 - 0.65 * sym, per = 12 / Math.max(25, len), loose = clamp((ends * per * 0.42 + bits * per * 0.6 + cut * per * 0.5 * (1 - even)) * meant, 0, 1);
    const clutter = clamp((2.5 - space) / 1.1, 0, 1) * (1 - 0.45 * sym);
    const order = Math.max(sym, 0.72 * even * (1 - loose) * (1 - clutter));
    const score = clamp((0.12 + 0.88 * order) * (0.45 + 0.55 * balance) * (0.3 + 0.7 * fill) * (1 - 0.6 * loose) * (1 - 0.6 * clutter), 0, 1);
    return (pic.gr = { score, sym, balance, fill, loose, clutter, n, axis, rot, mir, ink, len, size, even, ends, cut, bits, space });
  }
  const mini = (st, px) => field(st, px || 80, { n: 800, grid: 72 });

  G.MouldEvoView = { field, paint, toImage, draw, press, diff, grace, mini, LOOKS: Object.keys(LOOKS), PRESS: PR };
})(typeof window !== 'undefined' ? window : globalThis);
