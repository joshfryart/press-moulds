// Mix: up to 3 designs on one pendant. Layer 1 is the main formula (whole front); st.layers holds up to 2 more,
// each with its own formula, a window (whole, circle, oval, top half, bottom half), size, pattern zoom, place and turn.
// Everything is put in one unit frame ([-1,1], the same frame the relief uses), upper layers clear room under them,
// and the joined lines go to the engine as one design.
(function (G) {
  const C = G.MouldCore;
  const WINS = [['all', 'Whole'], ['circle', 'Circle'], ['oval', 'Oval'], ['top', 'Top half'], ['bottom', 'Bottom half']];
  const MAX = 2;            // extra layers (3 with the main one)
  const GAP = 0.06;         // room cleared round an upper layer (unit frame, about 0.7 mm)
  const newLayer = (name, text, params, domain) => ({ name: name || 'Layer', text, params: Object.assign({}, params || {}), domain: domain || null,
    win: 'circle', size: 35, zoom: 60, x: 0, y: 0, turn: 0, ring: true, gap: true });
  const has = st => !!(st && Array.isArray(st.layers) && st.layers.length);
  const fin = L => L.map(l => l.filter(p => isFinite(p[0]) && isFinite(p[1]))).filter(l => l.length > 1);
  function unit(L) {        // bbox -> [-1,1], like the relief does for a single design
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of L) for (const p of l) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const c = [(x0 + x1) / 2, (y0 + y1) / 2], h = Math.max(x1 - c[0], y1 - c[1]) || 1;
    return L.map(l => l.map(p => [(p[0] - c[0]) / h, (p[1] - c[1]) / h]));
  }
  const place = (L, s, deg, dx, dy) => { const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    return L.map(l => l.map(([x, y]) => [s * (x * ca - y * sa) + dx, s * (x * sa + y * ca) + dy])); };
  // window of a layer in the unit frame
  function win(Ly) {
    const r = Math.max(0.05, (+Ly.size || 35) / 100), cx = (+Ly.x || 0) / 100, cy = (+Ly.y || 0) / 100;
    if (Ly.win === 'circle') return { t: 'circle', cx, cy, rx: r, ry: r };
    if (Ly.win === 'oval') return { t: 'oval', cx, cy, rx: r * 1.35, ry: r * 0.75 };
    if (Ly.win === 'top') return { t: 'top', cy };
    if (Ly.win === 'bottom') return { t: 'bottom', cy };
    return { t: 'all' };
  }
  const inWin = (w, x, y, g = 0) => w.t === 'all' ? true : w.t === 'top' ? y >= w.cy - g : w.t === 'bottom' ? y <= w.cy + g
    : ((x - w.cx) / (w.rx + g)) ** 2 + ((y - w.cy) / (w.ry + g)) ** 2 <= 1;
  function ringOf(w) {
    if (w.t === 'top' || w.t === 'bottom') return [[[-1, w.cy], [1, w.cy]]];
    if (w.t === 'all') return [];
    const P = []; for (let i = 0; i <= 160; i++) { const a = i / 160 * 2 * Math.PI; P.push([w.cx + w.rx * Math.cos(a), w.cy + w.ry * Math.sin(a)]); }
    return [P];
  }
  function cut(L, keep) {   // split lines where keep() turns false
    const out = [];
    for (const l of L) { let cur = []; for (const p of l) { if (keep(p[0], p[1])) cur.push(p); else { if (cur.length > 1) out.push(cur); cur = []; } } if (cur.length > 1) out.push(cur); }
    return out;
  }
  function sampleOne(text, params, dom, n) {
    const sp = C.parse(text || '');
    if (sp.kind === 'surface') throw new Error('a z = design can\'t be a layer: pick a line design');
    return C.sample(sp, params || {}, dom || undefined, n);
  }
  // st -> sampled design ready for the engine. With layers, the main turn is done here (send rotate 0 to the engine)
  function sample(st, n) {
    const sp = C.parse(st.text || ''), main = C.sample(sp, st.params || {}, (st.domain || {})[sp.kind], n);
    if (!has(st) || sp.kind === 'surface') return main;
    const warn = main.warnings.slice();
    const parts = [{ L: place(unit(fin(main.lines)), 1, +st.rotate_deg || 0, 0, 0), w: { t: 'all' }, Ly: { ring: false, gap: false } }];
    for (const Ly of st.layers.slice(0, MAX)) {
      try {
        const s = sampleOne(Ly.text, Ly.params, Ly.domain, n), w = win(Ly), z = Math.max(0.1, (+Ly.zoom || 60) / 100);
        const cx = w.t === 'all' || w.t === 'top' || w.t === 'bottom' ? (+Ly.x || 0) / 100 : w.cx, cy = w.t === 'all' ? (+Ly.y || 0) / 100 : w.t === 'top' || w.t === 'bottom' ? 0 : w.cy;
        const L = place(unit(fin(s.lines)), z, +Ly.turn || 0, cx, cy);
        if (L.length) parts.push({ L, w, Ly });
        for (const m of s.warnings) warn.push((Ly.name || 'layer') + ': ' + m);
      } catch (e) { warn.push((Ly.name || 'layer') + ': ' + e.message); }
    }
    let lines = [];
    parts.forEach((P, i) => {
      let L = cut(P.L, (x, y) => inWin(P.w, x, y) && Math.abs(x) <= 1 && Math.abs(y) <= 1);
      for (const U of parts.slice(i + 1)) if (U.w.t !== 'all' && U.Ly.gap) L = cut(L, (x, y) => !inWin(U.w, x, y, GAP));
      lines.push(...L);
      if (P.Ly.ring) lines.push(...cut(ringOf(P.w), (x, y) => Math.abs(x) <= 1 && Math.abs(y) <= 1));
    });
    if (!lines.length) throw new Error('nothing to draw: the layers cover each other');
    lines.push([[-1, -1], [-1, -0.9995]], [[1, 1], [1, 0.9995]]);   // keep the frame the same as the main design alone
    return { kind: sp.kind, lines, closed: [], surf: null, warnings: warn };
  }
  // layer window outline, for drawing on the layout pad
  G.MouldMix = { WINS, MAX, newLayer, has, sample, win, inWin, ringOf, unit, fin, place };
})(window);
