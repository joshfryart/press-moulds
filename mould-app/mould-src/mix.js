// Mix: up to 3 designs on one pendant. Layer 1 is the main formula (whole front); st.layers holds up to 2 more.
// A layer shows in a window (whole, circle, oval, halves, band) or fades into layer 1 (morph or dashes).
// Everything lives in one unit frame ([-1,1], the same frame the relief uses). Fades join layer 1 first, windows
// sit on top in order, upper windows clear room under them. Bake turns the mix into one fixed set of lines (st.baked).
// Shape moves (st.moves, see moves.js) come last, on the finished flat picture. A single design is turned (rotate_deg)
// after its moves; in a mix the turn is still layer 1's own, before them.
(function (G) {
  const C = G.MouldCore;
  const WINS = [['all', 'Whole'], ['circle', 'Circle'], ['oval', 'Oval'], ['top', 'Top half'], ['bottom', 'Bottom half'],
    ['left', 'Left half'], ['right', 'Right half'], ['band', 'Band'], ['fade', 'Fade in']];
  const DIRS = [['tb', 'Top to bottom'], ['lr', 'Left to right'], ['in', 'Middle out'], ['out', 'Edge in'], ['even', 'Even blend']];
  const DEPTHS = [['high', 'Raised', 1], ['low', 'Raised low', 0.5], ['carved', 'Carved in', -0.6]];
  const dval = d => (DEPTHS.find(x => x[0] === d) || DEPTHS[0])[2];
  const tag = (L, d) => { for (const l of L) l.d = d; return L; };
  const MAX = 2;            // extra layers (3 with the main one)
  const GAP = 0.06;         // room cleared round an upper layer (unit frame, about 0.7 mm)
  const DASH = 0.07;        // dash fade step (unit frame, about 0.9 mm)
  const newLayer = (name, text, params, domain, lines) => Object.assign({ name: name || 'Layer', text, params: Object.assign({}, params || {}), domain: domain || null,
    win: 'circle', size: 35, zoom: 60, x: 0, y: 0, turn: 0, ring: true, gap: true, dir: 'tb', soft: 50, blend: 'morph' }, lines ? { lines } : {});
  const has = st => !!(st && Array.isArray(st.layers) && st.layers.length);
  const baked = st => !!(st && st.baked && Array.isArray(st.baked.lines) && st.baked.lines.length);
  const drawn = st => !!(st && st.art && st.art.data);   // a pen studio drawing
  const moved = st => !!(st && Array.isArray(st.moves) && st.moves.length && G.MouldMoves && !drawn(st));   // has shape moves
  const own = st => has(st) || baked(st) || drawn(st) || moved(st);       // MIX draws it (and does the turn itself)
  const fin = L => L.map(l => { const n = l.filter(p => isFinite(p[0]) && isFinite(p[1])); if (l.d !== undefined) n.d = l.d; return n; }).filter(l => l.length > 1);
  // the formulas a design really shows, for cards and listings. Mixes and bakes keep st.text as the old base
  // formula, so it can't be trusted alone. A part is null when nobody knows its formula (photo trace, old random layer).
  // look(name, depth) finds the formula of a saved design or chip by name (for bakes made before forms were kept).
  function partsOf(st, look, depth) {
    const text = String(st.text || '').trim();
    let parts;
    if (baked(st)) {
      const b = st.baked;
      if (Array.isArray(b.forms)) parts = b.forms.slice();
      else parts = (b.from || []).filter(n => n !== 'Layer 1')
        .map(n => n === 'Formula' ? (text || null) : (n === 'Earlier bake' || n === 'Photo trace') ? null : (look ? look(n, depth || 0) : null));
    } else parts = text ? [text] : [];
    if (has(st)) for (const Ly of st.layers) parts.push(Ly.form !== undefined ? (Ly.form || null) : Ly.lines ? null : (String(Ly.text || '').trim() || null));
    return parts;
  }
  function formulaOf(st, look, depth) {   // '' when any part is unknown: better no formula on a card than a wrong one
    if (drawn(st)) return '';
    const parts = partsOf(st || {}, look, depth);
    if (!parts.length || parts.some(x => !x)) return '';
    const f = parts.filter((x, i, a) => a.indexOf(x) === i).join('  &  '), mv = moved(st) ? G.MouldMoves.label(st.moves) : '';
    return mv ? f + '  ·  ' + mv : f;
  }
  const bakedLines = b => b.lines.map((l, i) => { const n = l.slice(); n.d = b.depths ? b.depths[i] : 1; return n; });
  const depthsOf = L => L.some(l => l.d !== undefined && l.d !== 1) ? L.map(l => (l.d === undefined ? 1 : l.d)) : null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  function frameOf(L) {      // bbox -> centre and half size (the relief's own normalising)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of L) for (const p of l) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (!isFinite(x0)) return { c: [0, 0], h: 1 };
    const c = [(x0 + x1) / 2, (y0 + y1) / 2]; return { c, h: Math.max(x1 - c[0], y1 - c[1]) || 1 };
  }
  function unit(L, f) { f = f || frameOf(L); return L.map(l => l.map(p => [(p[0] - f.c[0]) / f.h, (p[1] - f.c[1]) / f.h])); }
  const place = (L, s, deg, dx, dy) => { const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    return L.map(l => { const n = l.map(([x, y]) => [s * (x * ca - y * sa) + dx, s * (x * sa + y * ca) + dy]); if (l.d !== undefined) n.d = l.d; return n; }); };
  // window of a layer in the unit frame
  function win(Ly) {
    const r = Math.max(0.05, (+Ly.size || 35) / 100), cx = (+Ly.x || 0) / 100, cy = (+Ly.y || 0) / 100;
    switch (Ly.win) {
      case 'circle': return { t: 'circle', cx, cy, rx: r, ry: r };
      case 'oval': return { t: 'oval', cx, cy, rx: r * 1.35, ry: r * 0.75 };
      case 'top': case 'bottom': return { t: Ly.win, cy };
      case 'left': case 'right': return { t: Ly.win, cx };
      case 'band': return { t: 'band', cy, h: r * 0.6 };
      case 'fade': return { t: 'fade' };
      default: return { t: 'all' };
    }
  }
  // where a layer's pattern is centred
  function centre(Ly, w) {
    const x = (+Ly.x || 0) / 100, y = (+Ly.y || 0) / 100;
    switch (w.t) {
      case 'all': return [x, y];
      case 'circle': case 'oval': return [w.cx, w.cy];
      case 'top': case 'bottom': return [x, 0];
      case 'band': return [x, w.cy];
      case 'left': case 'right': return [0, y];
      default: return [0, 0];
    }
  }
  const inWin = (w, x, y, g = 0) => {
    switch (w.t) {
      case 'all': case 'fade': return true;
      case 'top': return y >= w.cy - g; case 'bottom': return y <= w.cy + g;
      case 'left': return x <= w.cx + g; case 'right': return x >= w.cx - g;
      case 'band': return Math.abs(y - w.cy) <= w.h + g;
      default: return ((x - w.cx) / (w.rx + g)) ** 2 + ((y - w.cy) / (w.ry + g)) ** 2 <= 1;
    }
  };
  function ringOf(w, E = 1) {
    if (w.t === 'top' || w.t === 'bottom') return [[[-E, w.cy], [E, w.cy]]];
    if (w.t === 'left' || w.t === 'right') return [[[w.cx, -E], [w.cx, E]]];
    if (w.t === 'band') return [[[-E, w.cy + w.h], [E, w.cy + w.h]], [[-E, w.cy - w.h], [E, w.cy - w.h]]];
    if (w.t === 'all' || w.t === 'fade') return [];
    const P = []; for (let i = 0; i <= 160; i++) { const a = i / 160 * 2 * Math.PI; P.push([w.cx + w.rx * Math.cos(a), w.cy + w.ry * Math.sin(a)]); }
    return [P];
  }
  // fade weight of a layer at a point: 0 = layer 1 only, 1 = this layer only
  function fadeT(Ly, x, y) {
    const w = clamp((+Ly.soft || 50) / 100, 0.04, 1) * 2, cx = (+Ly.x || 0) / 100, cy = (+Ly.y || 0) / 100, R = Math.max(0.02, (+Ly.size || 35) / 100);
    switch (Ly.dir) {
      case 'even': return clamp(isFinite(+Ly.soft) ? +Ly.soft / 100 : 0.5, 0, 1);   // the same share everywhere
      case 'lr': return smooth((x - cx) / w + 0.5);
      case 'in': return 1 - smooth((Math.hypot(x - cx, y - cy) - R) / w + 0.5);
      case 'out': return smooth((Math.hypot(x - cx, y - cy) - R) / w + 0.5);
      default: return smooth((cy - y) / w + 0.5);     // top to bottom
    }
  }
  function cut(L, keep) {   // split lines where keep() turns false
    const out = [];
    for (const l of L) { let cur = []; cur.d = l.d; for (const p of l) { if (keep(p[0], p[1])) cur.push(p); else { if (cur.length > 1) out.push(cur); cur = []; cur.d = l.d; } } if (cur.length > 1) out.push(cur); }
    return out;
  }
  const hash = n => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  function dash(L, frac, seed) {   // keep each DASH-long step with chance frac() at its start: a stipple fade
    const out = [];
    L.forEach((l, li) => {
      let cur = [], s = 0, k = -1, keep = false; cur.d = l.d;
      for (let i = 0; i < l.length; i++) {
        if (i) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
        const kk = Math.floor(s / DASH);
        if (kk !== k) { k = kk; const f = frac(l[i][0], l[i][1]); keep = f >= 0.999 || (f > 0.001 && f > hash(k * 7.13 + li * 131.7 + seed * 977.1)); }
        if (keep) cur.push(l[i]); else { if (cur.length > 1) out.push(cur); cur = []; cur.d = l.d; }
      }
      if (cur.length > 1) out.push(cur);
    });
    return out;
  }
  // an x, y formula drawn K times wider than its range, with the frame of the plain picture (same scale as without moves).
  // fills: the pattern runs off the edge of its range; if not, it is one figure and only the plain range counts
  function wide(sp, params, dom, n, grid, K) {
    const d = Object.assign({}, sp.domain, dom || {}), cx = (d.x[0] + d.x[1]) / 2, cy = (d.y[0] + d.y[1]) / 2, hx = Math.abs(d.x[1] - d.x[0]) / 2, hy = Math.abs(d.y[1] - d.y[0]) / 2, h = Math.max(hx, hy) || 1;
    const s = C.sample(sp, params || {}, { x: [cx - K * h, cx + K * h], y: [cy - K * h, cy + K * h] }, n, grid || Math.min(480, Math.round(320 * K))), all = fin(s.lines);
    const near = box(all, cx, cy, hx, hy), e = 0.02; let l = 0, r = 0, b = 0, t = 0;
    for (const q of near) for (const p of q) { if (p[0] < cx - hx * (1 - e)) l = 1; if (p[0] > cx + hx * (1 - e)) r = 1; if (p[1] < cy - hy * (1 - e)) b = 1; if (p[1] > cy + hy * (1 - e)) t = 1; }
    const fills = l + r + b + t > 1;
    return { lines: fills ? all : near, fr: frameOf(near), fills, warnings: s.warnings };
  }
  const box = (L, cx, cy, hx, hy) => [(x, y) => x - cx + hx, (x, y) => cx + hx - x, (x, y) => y - cy + hy, (x, y) => cy + hy - y].reduce((a, f) => G.MouldMoves.clip(a, f), L);
  // fixed lines that fill the frame (points in at least 3 corners) carry on mirrored outside it, so moves show no bare edge
  function spread(L, E) {
    const c = [0, 0, 0, 0]; for (const l of L) for (const p of l) if (Math.abs(p[0]) > 0.75 && Math.abs(p[1]) > 0.75) c[(p[0] > 0 ? 1 : 0) + (p[1] > 0 ? 2 : 0)] = 1;
    if (c[0] + c[1] + c[2] + c[3] < 3) return { L, fills: false };
    const out = []; for (const i of [0, -1, 1]) for (const j of [0, -1, 1]) out.push(...(i || j ? box(L.map(l => { const n = l.map(p => [i ? 2 * i - p[0] : p[0], j ? 2 * j - p[1] : p[1]]); if (l.d !== undefined) n.d = l.d; return n; }), 0, 0, E, E) : L));
    return { L: out, fills: true };
  }
  // the moves on a finished picture -> ready for the engine: moved, turned, cut to the frame, frame kept by the corners
  function finish(st, smp, o, deg) {
    const m = G.MouldMoves.apply(smp, st.moves, o); let L = m.lines.map((l, i) => { l.d = m.depths ? m.depths[i] : 1; return l; });
    if (deg) L = place(L, 1, deg, 0, 0);
    L = box(L, 0, 0, 1, 1);
    if (!L.length) throw new Error('nothing to draw: the moves push it all out of view');
    const dep = depthsOf(L);
    return Object.assign({ kind: smp.kind, lines: L.concat(CORNERS()), closed: [], surf: null, warnings: smp.warnings || [] }, dep ? { depths: dep.concat([1, 1]) } : {});
  }
  // a single design with moves
  function solo(st, n, grid, rot) {
    const step = grid && grid < 200 ? 0.03 : 0.02, E = G.MouldMoves.reach(st.moves);
    if (baked(st)) { const q = spread(bakedLines(st.baked), E); return finish(st, { kind: 'baked', lines: q.L, warnings: [] }, { bounded: !q.fills, step }, rot); }
    const sp = C.parse(st.text || ''), dom = Object.assign({}, sp.domain, (st.domain || {})[sp.kind] || {}), deg = st.mirror ? -rot : rot;   // the engine mirrors last; without moves it turns last
    if (sp.kind === 'surface') {
      const P = sp.params.map(p => (st.params && isFinite(+st.params[p])) ? +st.params[p] : 1), fn = sp.funcs[0], cx = (dom.x[0] + dom.x[1]) / 2, cy = (dom.y[0] + dom.y[1]) / 2, h = Math.max(Math.abs(dom.x[1] - dom.x[0]), Math.abs(dom.y[1] - dom.y[0])) / 2 || 1;
      const m = grid || 220, src = (x, y) => { try { const v = fn(cx + x * h, cy + y * h, ...P); return typeof v === 'number' && isFinite(v) ? v : NaN; } catch (e) { return NaN; } };
      const ax = Float64Array.from({ length: m }, (_, i) => -1 + 2 * i / (m - 1)), Z = G.MouldMoves.heights(src, st.moves, m, deg);
      return { kind: 'surface', lines: [], closed: [], surf: { xs: ax, ys: ax.slice(), Z, m }, warnings: Z.some(v => isFinite(v)) ? [] : ['no real values in this range'] };
    }
    if (sp.kind === 'implicit') {
      const w = wide(sp, st.params, dom, n, grid, E); if (!w.lines.length) return { kind: sp.kind, lines: [], closed: [], surf: null, warnings: w.warnings.length ? w.warnings : ['nothing to draw in this range'] };
      return finish(st, { kind: sp.kind, lines: unit(w.lines, w.fr), warnings: w.warnings }, { closedFigure: !w.fills, step }, deg);
    }
    const s = C.sample(sp, st.params || {}, dom, n), raw = fin(s.lines); if (!raw.length) return s;
    const fr = frameOf(raw);
    if (sp.kind !== 'explicit') { const k = smooth((Math.hypot(fr.c[0], fr.c[1]) / fr.h - 0.3) / 0.3); fr.c = [fr.c[0] * k, fr.c[1] * k]; }   // a figure drawn round 0, 0 keeps that as its middle (5 petals stay even)
    return finish(st, { kind: sp.kind, lines: unit(raw, fr), warnings: s.warnings }, { closedFigure: true, step }, deg);
  }
  // one design, sampled and put in the unit frame. For an x, y formula it also keeps a field (value / slope) at frame points
  function part(text, params, dom, n, lines, z, deg, dx, dy, grid, E = 1) {   // E > 1: draw out to there (moves need it)
    if (lines) return { L: place(fin(lines), z, deg, dx, dy), f: null, warnings: [] };
    const sp = C.parse(text || '');
    if (sp.kind === 'surface') throw new Error('a z = design can\'t be mixed: pick a line design');
    const K = E > 1 && sp.kind === 'implicit' && z > 0.999 ? (E + Math.max(Math.abs(dx), Math.abs(dy))) / z : 1;
    const s = K > 1 ? wide(sp, params, dom, n, grid, K) : C.sample(sp, params || {}, dom || undefined, n, grid), raw = fin(s.lines), fr = s.fr || frameOf(raw);
    const L = place(unit(raw, fr), z, deg, dx, dy);
    let f = null;
    if (sp.kind === 'implicit') {
      const P = sp.params.map(p => (params && isFinite(+params[p])) ? +params[p] : 1), fn = sp.funcs[0];
      const a = -deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      const raw0 = (x, y) => { const u = (x - dx) / z, v = (y - dy) / z, X = u * ca - v * sa, Y = u * sa + v * ca;
        try { const r = fn(X * fr.h + fr.c[0], Y * fr.h + fr.c[1], ...P); return typeof r === 'number' ? r : NaN; } catch (e) { return NaN; } };
      // scale by the typical slope so every formula counts about the same near its lines (value / slope ~ distance)
      const g = [], e = 1e-3;
      for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
        const x = -1 + 2 * (j + 0.5) / 40, y = -1 + 2 * (i + 0.5) / 40, v = raw0(x, y);
        const m = Math.hypot((raw0(x + e, y) - v) / e, (raw0(x, y + e) - v) / e);
        if (isFinite(m) && m > 0) g.push(m);
      }
      g.sort((p, q) => p - q);
      const sc = g.length ? g[g.length >> 1] : 1;
      f = (x, y) => raw0(x, y) / sc;
    }
    return { L, f, warnings: s.warnings, fills: !!s.fills };
  }
  function contour(F, grid, E = 1) {   // zero lines of a blended field over the frame
    const s = C.sample({ kind: 'implicit', params: [], funcs: [F], domain: { x: [-1.01 * E, 1.01 * E], y: [-1.01 * E, 1.01 * E] } }, {}, null, 0, grid || (E > 1 ? Math.min(480, Math.round(320 * E)) : undefined));
    return fin(s.lines);
  }
  const inFrame = (x, y) => Math.abs(x) <= 1 && Math.abs(y) <= 1;
  const CORNERS = () => [[[-1, -1], [-1, -0.9995]], [[1, 1], [1, 0.9995]]];   // keep the frame the same as the main design alone
  // st -> sampled design ready for the engine. With layers or a bake, the main turn is done here (send rotate 0 to the engine)
  // opts.grid: cells across for x, y formulas and surfaces (small = fast draft)
  function sample(st, n, opts) {
    const grid = opts && opts.grid ? Math.max(24, Math.round(opts.grid)) : undefined, mv = moved(st), E = mv && has(st) ? G.MouldMoves.reach(st.moves) : 1;
    const mz = clamp((+st.mix_zoom || 100) / 100, 0.1, 4), rot = +st.rotate_deg || 0;
    if (drawn(st)) return st.fx && G.MouldEvoArt ? G.MouldEvoArt.sample(st) : G.MouldPenCore.sample(st.art);
    if (mv && !has(st)) return solo(st, n, grid, rot);
    if (baked(st) && !has(st)) {
      const B = bakedLines(st.baked), L = rot ? cut(place(B, 1, rot, 0, 0), inFrame) : B, dep = depthsOf(L);
      return Object.assign({ kind: 'baked', lines: L.concat(CORNERS()), closed: [], surf: null, warnings: [] }, dep ? { depths: dep.concat([1, 1]) } : {});
    }
    const sp = baked(st) ? { kind: 'baked' } : C.parse(st.text || ''), dom = (st.domain || {})[sp.kind];
    if (sp.kind === 'surface' && mv) return solo(Object.assign({}, st, { layers: [] }), n, grid, rot);
    if (!has(st) || sp.kind === 'surface') return C.sample(sp, st.params || {}, dom, n, grid);
    const warn = [];
    const d1 = dval(st.depth1);
    let fixed = baked(st) ? bakedLines(st.baked) : null, open = false;   // open: the pattern goes on outside the frame
    if (fixed && E > 1 && mz > 0.999) { const q = spread(fixed, (E * 1.42) / mz); fixed = q.L; open = q.fills; }
    const main = part(st.text, st.params, dom, n, fixed, mz, rot, 0, 0, grid, E);
    open = open || !!main.fills;
    if (!baked(st) || !st.baked.depths) tag(main.L, d1);
    warn.push(...main.warnings);
    const fades = [], wins = [];
    for (const Ly of st.layers.slice(0, MAX)) {
      try {
        const w = win(Ly), z = Math.max(0.1, (+Ly.zoom || 60) / 100), [cx, cy] = centre(Ly, w);
        const p = part(Ly.text, Ly.params, Ly.domain, n, Ly.lines, z, +Ly.turn || 0, cx, cy, grid, E);
        for (const m of p.warnings) warn.push((Ly.name || 'layer') + ': ' + m);
        if (!p.L.length) continue;
        if (p.fills && w.t !== 'circle' && w.t !== 'oval') open = true;
        tag(p.L, dval(Ly.depth));
        (w.t === 'fade' ? fades : wins).push(Object.assign(p, { w, Ly }));
      } catch (e) { warn.push((Ly.name || 'layer') + ': ' + e.message); }
    }
    // layer 1 with its fades
    let base = main.L;
    if (fades.length) {
      const morph = fades.filter(q => q.Ly.blend !== 'dash' && q.f && main.f), dashed = fades.filter(q => !morph.includes(q));
      if (fades.some(q => q.Ly.blend !== 'dash' && !(q.f && main.f))) warn.push('morph needs layer 1 and the fade layer to be x, y formulas (like cos(x) + cos(y) = 0), so it fades with dashes');
      const tAll = (x, y) => { let t = 0; for (const q of fades) t += fadeT(q.Ly, x, y); return t; };
      const share = (q, x, y) => { const t = tAll(x, y), a = fadeT(q.Ly, x, y); return t > 1 ? a / t : a; };
      const dashShare = (x, y) => { let d = 0; for (const q of dashed) d += share(q, x, y); return d; };
      if (morph.length) {
        // layer 1 keeps its own share plus the dashed fades' share, so morph lines thin out under dashed layers
        const F = (x, y) => { let m = 0, v = 0; for (const q of morph) { const a = share(q, x, y); m += a; v += q.f(x, y) * a; } return v + main.f(x, y) * Math.max(0, 1 - m); };
        base = tag(contour(F, grid, E), d1);
        if (dashed.length) base = dash(base, (x, y) => 1 - dashShare(x, y), 1);
      } else base = dash(main.L, (x, y) => 1 - dashShare(x, y), 1);
      dashed.forEach((q, i) => { base = base.concat(dash(q.L, (x, y) => share(q, x, y), 2 + i)); });
    }
    const parts = [{ L: base, w: { t: 'all' }, Ly: { ring: false, gap: false } }].concat(wins);
    const inE = E > 1 ? (x, y) => Math.abs(x) <= E && Math.abs(y) <= E : inFrame;
    let lines = [];
    parts.forEach((P, i) => {
      let L = cut(P.L, (x, y) => inWin(P.w, x, y) && inE(x, y));
      for (const U of parts.slice(i + 1)) if (U.w.t !== 'all' && U.Ly.gap) L = cut(L, (x, y) => !inWin(U.w, x, y, GAP));
      lines.push(...L);
      if (P.Ly.ring) lines.push(...tag(cut(ringOf(P.w, E), inE), dval(P.Ly.depth)));
    });
    if (!lines.length) throw new Error('nothing to draw: the layers cover each other');
    if (mv) return finish(st, { kind: sp.kind, lines, warnings: warn }, { bounded: !open, step: grid && grid < 200 ? 0.03 : 0.02 }, 0);
    const dep = depthsOf(lines);
    return Object.assign({ kind: sp.kind, lines: lines.concat(CORNERS()), closed: [], surf: null, warnings: warn }, dep ? { depths: dep.concat([1, 1]) } : {});
  }
  // bake: the mix as one fixed set of lines. Drops specks (pieces too short to press), thins the points, rounds them
  function rdp(l, eps) {
    if (l.length < 3) return l;
    const keep = new Uint8Array(l.length); keep[0] = keep[l.length - 1] = 1;
    const st = [[0, l.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let md = 0, mi = -1;
      const [ax, ay] = l[a], [bx, by] = l[b], dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
      for (let i = a + 1; i < b; i++) { const e = d > 1e-9 ? Math.abs((l[i][0] - ax) * dy - (l[i][1] - ay) * dx) / d : Math.hypot(l[i][0] - ax, l[i][1] - ay); if (e > md) { md = e; mi = i; } }
      if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return l.filter((_, i) => keep[i]);
  }
  const len = l => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
  const isCorner = l => l.length === 2 && Math.abs(Math.abs(l[0][0]) - 1) < 1e-9 && Math.abs(Math.abs(l[0][1]) - 1) < 1e-9;
  function bake(st, n, minLen) {   // shape moves are baked in: the caller clears st.moves with the layers and the turn
    const s = sample(st, n || 3000);
    let specks = 0; const lines = [], deps = [];
    s.lines.forEach((l, i) => {
      if (isCorner(l)) return;
      if (len(l) < (minLen || 0.035)) { specks++; return; }
      lines.push(rdp(l, 0.0012).map(p => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4])); deps.push(s.depths ? s.depths[i] : 1);
    });
    if (!lines.length) throw new Error('nothing left to bake');
    return Object.assign({ lines, specks, points: lines.reduce((a, l) => a + l.length, 0), warnings: s.warnings }, deps.some(d => d !== 1) ? { depths: deps } : {});
  }
  G.MouldMix = { partsOf, formulaOf, WINS, DIRS, DEPTHS, MAX, newLayer, has, baked, drawn, moved, own, sample, bake, win, inWin, ringOf, fadeT, unit, fin, place, isCorner };
})(typeof window !== 'undefined' ? window : globalThis);
