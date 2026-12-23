// Shape moves: warps and copies for a finished flat design (fold round, twist, bulge, wave, petals, copies, rings).
// Everything works in the unit frame ([-1,1], 1 is about 14 mm). Lines are moved point by point; surfaces are read
// through the way back (back()). Every amount is smooth: a tiny change of a number is a tiny change of the picture.
(function (G) {
  const PI = Math.PI, RAD = PI / 180, MAX = 4, HALF = 0.03;   // HALF: half a line width (0.4 mm) for circles on surfaces
  // num: key -> [low, high, step, default]
  const KINDS = {
    sym: { name: 'Fold round', num: { n: [2, 12, 1, 6], m: [0, 1, 1, 1], a: [-180, 180, 1, 0] } },
    twist: { name: 'Twist', num: { a: [-180, 180, 1, 40] } },
    swirl: { name: 'Swirl', num: { a: [-180, 180, 1, 60] } },
    bulge: { name: 'Bulge', num: { a: [-0.8, 0.8, 0.01, 0.4] } },
    wave: { name: 'Wave', num: { a: [0, 0.25, 0.005, 0.08], f: [1, 8, 0.1, 2], d: [-180, 180, 1, 0], p: [-180, 180, 1, 0] } },
    ripple: { name: 'Ripple', num: { a: [0, 0.2, 0.005, 0.06], f: [1, 8, 0.1, 3], p: [-180, 180, 1, 0] } },
    petal: { name: 'Petals', num: { a: [0, 0.45, 0.005, 0.2], n: [2, 12, 1, 6], p: [-180, 180, 1, 0] } },
    stretch: { name: 'Stretch', num: { a: [-0.5, 0.5, 0.01, 0.2], d: [-180, 180, 1, 0] } },
    echo: { name: 'Copies inside', num: { n: [2, 5, 1, 2], s: [0.4, 0.85, 0.01, 0.6], a: [-180, 180, 1, 30] } },
    ring: { name: 'Rings', num: { n: [1, 3, 1, 1], r: [0.5, 1, 0.01, 0.95], g: [0.08, 0.2, 0.005, 0.12] } },
  };
  const whole = key => key === 'n' || key === 'm';
  const isAngle = r => r[0] === -180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wraps = (k, key) => !((k === 'twist' || k === 'swirl') && key === 'a');   // a turn amount stops at its end, a direction goes round
  function clean(moves) {
    const out = [];
    for (const m of Array.isArray(moves) ? moves : []) {
      const K = m && typeof m === 'object' && Object.prototype.hasOwnProperty.call(KINDS, m.k) ? KINDS[m.k] : null; if (!K) continue;
      const q = { k: m.k };
      for (const key in K.num) {
        const r = K.num[key]; let v = m[key] === null || m[key] === '' || !isFinite(+m[key]) ? r[3] : +m[key];
        if (isAngle(r) && wraps(m.k, key) && (v > 180 || v < -180)) v = ((v + 180) % 360 + 360) % 360 - 180;
        v = clamp(v, r[0], r[1]); q[key] = whole(key) ? Math.round(v) : v;
      }
      out.push(q); if (out.length === MAX) break;
    }
    return out;
  }
  const n0 = v => String(Math.round(v)), pc = v => Math.round(v * 100) + '%';
  function label(moves) {
    return clean(moves).map(m => {
      switch (m.k) {
        case 'sym': return m.n + '-fold ' + (m.m ? 'mirror' : 'turn');
        case 'twist': case 'swirl': return m.k + ' ' + n0(m.a) + '°';
        case 'bulge': return (m.a < 0 ? 'pinch ' : 'bulge ') + pc(Math.abs(m.a));
        case 'wave': case 'ripple': return m.k + ' ' + pc(m.a) + ' × ' + Math.round(m.f * 10) / 10;
        case 'petal': return m.n + ' petals ' + pc(m.a);
        case 'stretch': return 'stretch ' + pc(m.a) + ' at ' + n0(m.d) + '°';
        case 'echo': return m.n + ' sizes, each ' + pc(m.s) + ', turned ' + n0(m.a) + '°';
        default: return m.n + (m.n > 1 ? ' rings' : ' ring');
      }
    }).join(', ');
  }
  function rand(rnd) {   // one random move, kept off the wild ends
    rnd = rnd || Math.random;
    const ks = Object.keys(KINDS), k = ks[Math.floor(rnd() * ks.length) % ks.length], m = { k }, u = (a, b) => a + (b - a) * rnd(), sg = () => (rnd() < 0.5 ? -1 : 1);
    for (const key in KINDS[k].num) { const r = KINDS[k].num[key]; m[key] = u(r[0], r[1]); }
    if (k === 'sym') { m.n = 3 + Math.floor(rnd() * 6); m.m = rnd() < 0.8 ? 1 : 0; }
    if (k === 'twist') m.a = sg() * u(15, 90);
    if (k === 'swirl') m.a = sg() * u(25, 140);
    if (k === 'bulge') m.a = sg() * u(0.2, 0.7);
    if (k === 'wave') { m.a = u(0.04, 0.16); m.f = u(1, 4); }
    if (k === 'ripple') { m.a = u(0.03, 0.12); m.f = u(1, 4); }
    if (k === 'petal') { m.a = u(0.08, 0.32); m.n = 3 + Math.floor(rnd() * 6); }
    if (k === 'stretch') m.a = sg() * u(0.1, 0.35);
    if (k === 'echo') { m.n = rnd() < 0.7 ? 2 : 3; m.s = u(0.55, 0.78); }
    if (k === 'ring') { m.n = 1 + Math.floor(rnd() * 2); m.r = u(0.85, 1); }
    for (const key in m) if (key !== 'k') { const st = KINDS[k].num[key][2]; m[key] = Math.round(Math.round(m[key] / st) * st * 1e4) / 1e4; }
    return clean([m])[0];
  }

  // ---- the point maps: fwd moves a point, inv is the way back
  const soft = (a, k, top) => a / Math.sqrt(1 + (a * k / top) ** 2);   // eases an amount off before its waves get too steep
  function solve(f) {   // way back through a rising radius map
    return r => { let lo = 0, hi = Math.max(3, r * 3); for (let i = 0; i < 34; i++) { const c = (lo + hi) / 2; if (f(c) < r) lo = c; else hi = c; } return (lo + hi) / 2; };
  }
  const radial = f => { const g = solve(f), go = h => (x, y) => { const r = Math.hypot(x, y); if (r < 1e-9) return [x, y]; const q = h(r) / r; return [x * q, y * q]; }; return { fwd: go(f), inv: go(g), back: g }; };
  const turnBy = g => { const go = s => (x, y) => { const a = s * g(x * x + y * y), c = Math.cos(a), q = Math.sin(a); return [x * c - y * q, x * q + y * c]; }; return { fwd: go(1), inv: go(-1) }; };
  function warp(m) {
    switch (m.k) {
      case 'twist': return turnBy(q => m.a * RAD * 1.5 * q / (1 + 0.5 * q));                       // a at the rim, eases off outside
      case 'swirl': return turnBy(q => (q < 1 ? m.a * RAD * (1 - q) * (1 - q) : 0));
      case 'bulge': {
        const b = 0.65 * m.a, s = (1 - b) / (1 + b);                                               // slope at the rim
        return radial(r => (r <= 1 ? r * (1 + b) / (1 + b * r * r) : r + (s - 1) * (r - 1) * Math.exp(-3 * (r - 1))));
      }
      case 'ripple': {
        const k = PI * m.f, a = soft(m.a, k, 0.6), p = m.p * RAD;
        return Object.assign(radial(r => r + a * Math.sin(k * r + p) * r * r / (r * r + 0.06)), { far: a });
      }
      case 'wave': {
        const k = PI * m.f, a = soft(m.a, k, 1.8), c = Math.cos(m.d * RAD), s = Math.sin(m.d * RAD), p = m.p * RAD;
        const go = g => (x, y) => { const q = g * a * Math.sin(k * (y * c - x * s) + p); return [x + q * c, y + q * s]; };
        return { fwd: go(1), inv: go(-1), far: a };
      }
      case 'petal': {
        const a = soft(m.a, m.n, 3), p = m.p * RAD, f = (x, y) => 1 + a * Math.cos(m.n * Math.atan2(y, x) + p);
        return { fwd: (x, y) => { const q = f(x, y); return [x * q, y * q]; }, inv: (x, y) => { const q = f(x, y); return [x / q, y / q]; }, grow: 1 / (1 - a) };
      }
      case 'stretch': {
        const c = Math.cos(m.d * RAD), s = Math.sin(m.d * RAD), go = g => { const e = Math.exp(g * m.a); return (x, y) => { const u = (x * c + y * s) * e, v = (y * c - x * s) / e; return [u * c - v * s, u * s + v * c]; }; };
        return { fwd: go(1), inv: go(-1), grow: Math.exp(Math.abs(m.a)) };
      }
    }
    return null;
  }

  // ---- lines
  const like = (n, l) => { n.d = l.d; n.w = l.w; return n; };
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  function fine(L, step) {   // no piece longer than step, so a bend stays round
    return L.map(l => {
      const n = [l[0]];
      for (let i = 1; i < l.length; i++) {
        const a = l[i - 1], b = l[i], k = Math.min(400, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
        for (let j = 1; j < k; j++) n.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
        n.push(b);
      }
      return like(n, l);
    });
  }
  function clip(L, f) {   // keep where f(x, y) >= 0, cut exactly on f = 0
    const out = [], E = -1e-9;
    for (const l of L) {
      const own = []; let cur = [], p = l[0], v = f(p[0], p[1]); const in0 = v >= E;
      if (in0) cur.push(p);
      for (let i = 1; i < l.length; i++) {
        const q = l[i], w = f(q[0], q[1]);
        if ((v >= E) !== (w >= E)) { const t = clamp(v / (v - w), 0, 1); cur.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
        if (w >= E) cur.push(q); else if (cur.length) { own.push(cur); cur = []; }
        p = q; v = w;
      }
      if (cur.length) own.push(cur);
      if (own.length > 1 && in0 && v >= E && same(l[0], l[l.length - 1])) { const a = own.pop(); own[0] = a.concat(own[0].slice(1)); }   // a loop: its two ends are one piece
      for (const c of own) if (c.length > 1) out.push(like(c, l));
    }
    return out;
  }
  function stitch(L) {   // join pieces that end on the same point (fold seams)
    const at = new Map(), key = (p, l) => Math.round(p[0] * 1e6) + ',' + Math.round(p[1] * 1e6) + ',' + l.d + ',' + l.w, used = new Uint8Array(L.length), out = [];
    const put = (k, i) => { const a = at.get(k); if (a) a.push(i); else at.set(k, [i]); };
    L.forEach((l, i) => { put(key(l[0], l), i); put(key(l[l.length - 1], l), i); });
    const grow = (cur, l) => { for (;;) {
      const k = key(cur[cur.length - 1], l), a = at.get(k), j = a ? a.find(x => !used[x]) : undefined; if (j === undefined) return;
      used[j] = 1; const q = L[j], pts = key(q[0], q) === k ? q : q.slice().reverse(); for (let i = 1; i < pts.length; i++) cur.push(pts[i]);
    } };
    L.forEach((l, i) => { if (used[i]) return; used[i] = 1; const cur = l.slice(); grow(cur, l); cur.reverse(); grow(cur, l); out.push(like(cur, l)); });
    return out;
  }
  const mapL = (L, f) => L.map(l => like(l.map(p => f(p[0], p[1])), l));
  function sym(L, m) {   // m = 1: n mirrored pairs (2n half wedges), so every n joins up; m = 0: n turned wedges
    const N = m.m ? 2 * m.n : m.n, h = PI / N, a = m.a * RAD, x0 = Math.cos(a - h), y0 = Math.sin(a - h), x1 = Math.cos(a + h), y1 = Math.sin(a + h);
    let W = clip(L, (x, y) => x0 * y - y0 * x); if (N > 2) W = clip(W, (x, y) => y1 * x - x1 * y);
    const out = [];
    for (let i = 0; i < N; i++) {
      const flip = m.m && (i & 1), t = flip ? 2 * a + 2 * h * i : 2 * h * i, c = Math.cos(t), s = Math.sin(t);
      out.push(...(flip ? mapL(W, (x, y) => [x * c + y * s, x * s - y * c]) : i ? mapL(W, (x, y) => [x * c - y * s, x * s + y * c]) : W));
    }
    return stitch(out);
  }
  const maxR = L => { let r = 0; for (const l of L) for (const p of l) r = Math.max(r, p[0] * p[0] + p[1] * p[1]); return Math.sqrt(r); };
  const ECHO_GAP = 0.05;
  function echo(L, m, closed) {
    const R = closed ? maxR(L) || 1 : 1, out = [];
    for (let k = 0; k < m.n; k++) {
      const z = Math.pow(m.s, k), rk = z * R, ri = rk * m.s + ECHO_GAP, t = k * m.a * RAD, c = z * Math.cos(t), s = z * Math.sin(t);
      let Q = k ? mapL(L, (x, y) => [x * c - y * s, x * s + y * c]) : L;
      if (k && !closed) Q = clip(Q, (x, y) => rk * rk - x * x - y * y);
      if (k < m.n - 1) Q = clip(Q, (x, y) => x * x + y * y - ri * ri);
      out.push(...Q);
    }
    return out;
  }
  function ring(L, m, closed) {
    const ri = m.r - (m.n - 1) * m.g; let out;
    if (closed) { const z = ri / (maxR(L) || 1); out = mapL(L, (x, y) => [x * z, y * z]); }      // a single figure is fitted inside, not cut
    else out = clip(L, (x, y) => ri * ri - x * x - y * y);
    for (let i = 0; i < m.n; i++) { const r = m.r - i * m.g, P = []; for (let j = 0; j <= 200; j++) { const t = (j % 200) / 200 * 2 * PI; P.push([r * Math.cos(t), r * Math.sin(t)]); } P.d = 1; P.w = 1; out.push(P); }
    return out;
  }
  function fit(L, onlyShrink) {   // box back to the unit frame
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of L) for (const p of l) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (!isFinite(x0)) return L;
    if (onlyShrink) { const z = Math.max(1, -x0, x1, -y0, y1); return z > 1 ? mapL(L, (x, y) => [x / z, y / z]) : L; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, h = Math.max(x1 - cx, y1 - cy) || 1;
    return mapL(L, (x, y) => [(x - cx) / h, (y - cy) / h]);
  }
  const plain = v => v === undefined || v === 1;
  // smp in the unit frame -> a new one. o.closedFigure: one figure on a bare ground, refitted to the frame at the end;
  // o.bounded: nothing lives outside the frame (shrunk back if it outgrew it); o.step: longest piece before a bend.
  // Lines may still reach outside the frame: the caller cuts them.
  function apply(smp, moves, o) {
    o = o || {}; moves = clean(moves); if (!moves.length) return smp;
    if (smp.surf) return Object.assign({}, smp, { surf: applySurf(smp.surf, moves) });
    const step = o.step || 0.02; let closed = !!o.closedFigure, bounded = closed || !!o.bounded, ringed = false;
    let L = (smp.lines || []).filter(l => l.length > 1).map((l, i) => { const n = l.slice(); n.d = smp.depths ? smp.depths[i] : l.d === undefined ? 1 : l.d; n.w = smp.widths ? smp.widths[i] : 1; return n; });
    for (const m of moves) {
      const w = warp(m);
      if (w) L = mapL(fine(L, step), w.fwd);
      else if (m.k === 'sym') L = sym(L, m);
      else if (m.k === 'echo') L = echo(fine(L, step), m, closed && !ringed);
      else { L = ring(fine(L, step), m, closed && !ringed); ringed = bounded = true; }
    }
    if (bounded) L = fit(L, ringed || !closed);
    const out = Object.assign({}, smp, { lines: L, closed: L.map(l => same(l[0], l[l.length - 1])) });
    if (L.some(l => !plain(l.d))) out.depths = L.map(l => (l.d === undefined ? 1 : l.d)); else delete out.depths;
    if (L.some(l => !plain(l.w))) out.widths = L.map(l => (l.w === undefined ? 1 : l.w)); else delete out.widths;
    return out;
  }

  // ---- the way back: where in the unmoved design a point of the finished picture comes from.
  // Gives [x, y], or [x, y, q] on a ring or outside it (q = height 0..1 instead of the design).
  function back(moves) {
    const fs = clean(moves).map(m => {
      const w = warp(m); if (w) return w.inv;
      if (m.k === 'sym') { const N = m.m ? 2 * m.n : m.n, h = PI / N, a = m.a * RAD; return (x, y) => {
        let t = Math.atan2(y, x) - a; const i = Math.round(t / (2 * h)); t -= 2 * h * i; if (m.m && (i & 1)) t = -t;
        const r = Math.hypot(x, y); return [r * Math.cos(a + t), r * Math.sin(a + t)]; }; }
      if (m.k === 'echo') return (x, y) => { let r = Math.hypot(x, y), k = 0; while (k < m.n - 1 && r <= m.s) { r /= m.s; k++; }
        const t = -k * m.a * RAD, z = Math.pow(m.s, -k), c = z * Math.cos(t), s = z * Math.sin(t); return [x * c - y * s, x * s + y * c]; };
      return (x, y) => { const r = Math.hypot(x, y), ri = m.r - (m.n - 1) * m.g; let q = 0;
        for (let i = 0; i < m.n; i++) q = Math.max(q, Math.sqrt(Math.max(0, 1 - ((r - m.r + i * m.g) / HALF) ** 2)));
        return r > ri || q > 0 ? [x, y, q] : [x, y]; };
    }).reverse();
    return (x, y) => { let p = [x, y]; for (const f of fs) { p = f(p[0], p[1]); if (p.length > 2) return p; } return p; };
  }
  function overlay(at, rows) {   // rows: [value or NaN, ring height or undefined] -> one height list; rings span the design's own range
    const v = []; for (let i = 0; i < at.length; i++) if (rows[i] === undefined && isFinite(at[i])) v.push(at[i]);
    v.sort((a, b) => a - b); const lo = v.length ? v[Math.floor(v.length * 0.01)] : 0, hi = v.length ? v[Math.floor((v.length - 1) * 0.99)] : 1;
    for (let i = 0; i < at.length; i++) if (rows[i] !== undefined) at[i] = lo + rows[i] * (hi - lo || 1);
    return at;
  }
  // heights on an m x m grid over the unit frame, read from src(x, y) through the moves (and a last turn of deg)
  function heights(src, moves, m, deg) {
    const f = back(moves), a = -(deg || 0) * RAD, c = Math.cos(a), s = Math.sin(a), Z = new Float64Array(m * m), Q = new Array(m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      const x = -1 + 2 * j / (m - 1), y = -1 + 2 * i / (m - 1), p = f(x * c - y * s, x * s + y * c), k = i * m + j;
      if (p.length > 2) { Q[k] = p[2]; Z[k] = 0; } else Z[k] = src(p[0], p[1]);
    }
    return overlay(Z, Q);
  }
  function applySurf(sf, moves) {   // a ready grid (its box is the unit frame): read between its points, held at its edges
    const { xs, ys, Z, m } = sf, mx = (xs[0] + xs[m - 1]) / 2, my = (ys[0] + ys[m - 1]) / 2, h = Math.max(Math.abs(xs[m - 1] - xs[0]), Math.abs(ys[m - 1] - ys[0])) / 2 || 1;
    const src = (u, v) => {
      const fj = clamp((mx + u * h - xs[0]) / (xs[m - 1] - xs[0]) * (m - 1), 0, m - 1), fi = clamp((my + v * h - ys[0]) / (ys[m - 1] - ys[0]) * (m - 1), 0, m - 1);
      const j = Math.min(Math.floor(fj), m - 2), i = Math.min(Math.floor(fi), m - 2), tj = fj - j, ti = fi - i;
      return (Z[i * m + j] * (1 - tj) + Z[i * m + j + 1] * tj) * (1 - ti) + (Z[(i + 1) * m + j] * (1 - tj) + Z[(i + 1) * m + j + 1] * tj) * ti;
    };
    const ax = c => Float64Array.from({ length: m }, (_, i) => c + h * (-1 + 2 * i / (m - 1)));
    return { xs: ax(mx), ys: ax(my), Z: heights(src, moves, m, 0), m };
  }
  // how far out a pattern has to be drawn so that no move pulls a bare edge into view
  function reach(moves) {
    let R = 1.15;
    for (const m of clean(moves).reverse()) { const w = warp(m); if (!w) continue; if (m.k === 'bulge') R = w.back(R); R = R * (w.grow || 1) + (w.far || 0); }
    return clamp(R + 0.05, 1.45, 2.2);
  }
  G.MouldMoves = { KINDS, MAX, apply, label, rand, clean, back, heights, reach, clip };
})(typeof window !== 'undefined' ? window : globalThis);
