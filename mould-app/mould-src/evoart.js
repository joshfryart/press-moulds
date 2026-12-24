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
  const fxKey = f => f ? [rd(f.zoom || 1), rd(f.dx || 0), rd(f.dy || 0), f.flip ? 1 : 0, cellsOf(f.thick), f.mix ? [f.mix.k, rd(f.mix.t), lean1(f.mix.a), lean1(f.mix.b)] : 0] : 0;
  function key(st) { return JSON.stringify([artId(st.art), mvs(st), rd(+st.rotate_deg || 0, 1), fxKey(st.fx)]); }
  const cellsOf = t => Math.round((+t || 0) / 0.08);              // thickness goes in steps of one cell

  // ---------------------------------------------------------------- height maps on the drawing's own grid
  function frame(art) {      // middle and radius of the face, mm
    if ((art.on || {}).ptype !== 'ear6') return { cx: 0, cy: -1.5, R: 12.6 };
    const a = art.w * art.px / 2, b = art.h * art.px / 2; return { cx: art.x0 + a, cy: art.y1 - b, R: Math.sqrt(Math.max(1, a - 0.8) * Math.max(1, b - 0.8)) };
  }
  const grids = new Map(), LRU = 14;
  function keep(k, make) { let v = grids.get(k); if (v) { grids.delete(k); grids.set(k, v); return v; } v = make(); grids.set(k, v); while (grids.size > LRU) grids.delete(grids.keys().next().value); return v; }
  function read(g) {      // grid -> height at (x, y) mm
    const { V, w, h, px, x0, y1 } = g; return (x, y) => {
      const fx = (x - x0) / px - 0.5, fy = (y1 - y) / px - 0.5, i = Math.floor(fx), j = Math.floor(fy); if (!(i >= 0 && j >= 0 && i < w - 1 && j < h - 1)) return 0;
      const u = fx - i, v = fy - j, k = j * w + i; return ((V[k] * (1 - u) + V[k + 1] * u) * (1 - v) + (V[k + w] * (1 - u) + V[k + w + 1] * u) * v) / 60; };
  }
  function fillGrid(like, f) { const { w, h, px, x0, y1 } = like, V = new Int8Array(w * h); for (let j = 0, k = 0; j < h; j++) { const y = y1 - (j + 0.5) * px; for (let i = 0; i < w; i++, k++) V[k] = Math.round(60 * clamp(f(x0 + (i + 0.5) * px, y), -1, 1)); } return { V, w, h, px, x0, y1 }; }
  // thicker: every cell takes the strongest height within n cells. thinner: the weakest
  function swell(g, n) {
    const { V, w, h } = g, r = Math.abs(n), O = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if ((x || y) && x * x + y * y <= r * r + 0.5) O.push([x, y, y * w + x]); const Q = V.slice();
    for (let j = r; j < h - r; j++) for (let i = r; i < w - r; i++) { const k = j * w + i, v = V[k], a = Math.abs(v); if (!v) continue;
      if (n > 0) { if (a > 6) { if (i && Math.abs(V[k - 1]) >= a && Math.abs(V[k + 1]) >= a && Math.abs(V[k - w]) >= a && Math.abs(V[k + w]) >= a) continue; for (const o of O) { const q = k + o[2]; if (Math.abs(Q[q]) < a) Q[q] = v; } } }
      else { let m = v; for (const o of O) { const q = V[k + o[2]]; if (q * v <= 0) { m = 0; break; } if (Math.abs(q) < Math.abs(m)) m = q; } Q[k] = m; } }
    return Object.assign({}, g, { V: Q });
  }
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
    const A = raster(m.a, art), B = raster(m.b, art), F = frame(art), t = clamp(+m.t || 0, 0, 1), a = read(A), b = read(B), g = GAPMM / 2;
    if (m.k === 'cut' || m.k === 'low') { const N = keep('n' + JSON.stringify(art.on || 0) + lean1(m.a), () => ({ V: room(A, GAPMM) })).V, z = m.k === 'cut' ? -CUT * clamp(0.35 + t, 0, 1) : lerp(0.25, 1, t), V = new Int8Array(A.V.length); for (let k = 0; k < V.length; k++) V[k] = N[k] ? A.V[k] : Math.round(z * Math.abs(B.V[k])); return Object.assign({}, A, { V }); }
    if (m.k === 'mid') { const r = lerp(0.36, 0.88, t) * F.R, z = F.R * 0.97 / (r - g); return fillGrid(art, (x, y) => { const q = Math.hypot(x - F.cx, y - F.cy); return q < r - g ? b((x - F.cx) * z + F.cx, (y - F.cy) * z + F.cy) : q > r + g ? a(x, y) : 0; }); }
    const c = m.k === 'side' ? 1 : m.k === 'top' ? 0 : 0.79, s = m.k === 'side' ? 0 : m.k === 'top' ? -1 : -0.61, e = lerp(1.05, -1.05, t) * F.R;      // a straight border that sweeps across
    return fillGrid(art, (x, y) => { const d = (x - F.cx) * c + (y - F.cy) * s - e; return d < -g ? a(x, y) : d > g ? b(x, y) : 0; });
  }
  function base(st) {      // the picture before it is bent
    const f = st.fx || {}, n = cellsOf(f.thick), m = f.mix; if (!n && !m) return keep('a' + artId(st.art), () => ({ V: P().cells(st.art), w: st.art.w, h: st.art.h, px: st.art.px, x0: st.art.x0, y1: st.art.y1 }));
    const mk = () => m ? keep('m' + artId(st.art) + JSON.stringify([m.k, rd(m.t), lean1(m.a), lean1(m.b)]), () => joinGrid(m, st.art)) : base({ art: st.art });
    return n ? keep('t' + n + artId(st.art) + JSON.stringify(fxKey({ mix: m })), () => swell(mk(), n)) : mk();
  }
  function live(st) {      // height at (x, y) mm with every change on
    const src = read(base(st)), f = st.fx || {}, L = mvs(st), F = frame(st.art), back = L.length ? MV().back(L) : null, a = (+st.rotate_deg || 0) * RAD, c = Math.cos(a), s = Math.sin(a), z = F.R / clamp(+f.zoom || 1, 0.2, 6), g = f.flip ? -1 : 1, dx = (+f.dx || 0) * F.R, dy = (+f.dy || 0) * F.R;
    return (x, y) => { let u = (x - F.cx) / F.R, v = (y - F.cy) / F.R, q = 0; const u1 = c * u + s * v; v = c * v - s * u; u = u1; if (back) { const p = back(u, v); u = p[0]; v = p[1]; q = p[2] || 0; }
      const h = g * src(u * z - dx + F.cx, v * z - dy + F.cy); return q > Math.abs(h) ? q : h; };
  }
  const sample = st => ({ kind: 'drawing', lines: [], closed: [], surf: null, art: st.art, heightAt: live(st), warnings: [] });
  const untouched = st => { const f = st.fx || {}; return !mvs(st).length && !(+st.rotate_deg) && !f.mix && !cellsOf(f.thick) && !f.flip && Math.abs((f.zoom || 1) - 1) < 1e-3 && !f.dx && !f.dy; };
  const bakeId = (st, mend) => untouched(st) ? st.art.id : 'e' + hash(key(st) + (mend ? 'm' : ''));      // the same shape always gets the same name
  // changes -> a plain drawing. mend: thin spots made fit to press (the same check the drawing screen has)
  function bake(st, mend) {
    const done = art => { const o = Object.assign({}, st, { art, moves: [], rotate_deg: 0 }); delete o.fx; return o; }; if (untouched(st)) return done(st.art);
    const g = fillGrid(st.art, live(st)), id = bakeId(st, mend); let art = { v: 1, id, w: g.w, h: g.h, px: g.px, x0: g.x0, y1: g.y1, on: st.art.on, data: P().encode(g.V, g.w, g.h) }, spots = 0;
    if (mend && G.V5B && G.V5B.RELEASE) { const { d, t } = G.V5B.RELEASE, doc = P().fromArt(art, P().template(st.art.on, G.V5B), +st.amp_mm || 0.6); let c = P().check(doc, d, t); spots = c.spots.length;
      if (spots) { for (let i = 0; i < 2 && c.spots.some(q => q.kind === 1); i++) { doc.filter('thick'); c = P().check(doc, d, t); } for (let i = 0; i < 2 && c.spots.length; i++) { P().mend(doc, d, t); c = P().check(doc, d, t); } art = P().toArt(doc, id); } }
    const o = done(art); o.mended = spots; return o;
  }
  // a state inside a mix: only what draws it. One that is a mix itself is made into a plain drawing first, so mixes never nest
  function part(s) { s = start(s); if (drawn(s)) { const q = s.fx.mix ? start(bake(s)) : s; return { art: q.art, moves: mvs(q), rotate_deg: +q.rotate_deg || 0, fx: q.fx }; } const o = {}; for (const k of PIC) if (s[k] !== undefined) o[k] = s[k]; return o; }
  function blank(st) { const T = P().template({ ptype: st.ptype, ear: st.ear, top: st.top }, G.V5B), k = P().PX / P().APX, w = Math.ceil(T.w * k), h = Math.ceil(T.h * k); return { v: 1, id: 'blank' + hash(JSON.stringify(T.st)), w, h, px: P().APX, x0: T.x0, y1: T.y1, on: T.st, data: P().encode(new Int8Array(w * h), w, h) }; }
  const fits = (art, st) => { const o = (art && art.on) || {}, ear = st.ptype === 'ear6'; return !!art && (o.ptype === 'ear6') === ear && (ear ? o.ear === st.ear : (o.top || 'band') === (st.top || 'band')); };      // drawn on the same kind of piece
  const mixed = (me, a, b, k, t) => { const art = fits(a.art, me) ? a.art : fits(b.art, me) ? b.art : blank(me); return Object.assign({}, me, { art, moves: [], rotate_deg: 0, layers: [], baked: null, style: 'raised', off_x: 0, off_y: 0, mirror: false, fx: { mix: { a, b, k, t: rd(t) } } }); };

  // ---------------------------------------------------------------- what can change: ops with fixed choices and one strength s
  const AMP = { twist: [8, 55], swirl: [14, 95], bulge: [0.08, 0.5], wave: [0.015, 0.1], ripple: [0.012, 0.065], petal: [0.03, 0.2], stretch: [0.05, 0.3] };
  const LIM = { twist: 90, swirl: 140, bulge: 0.65, wave: 0.16, ripple: 0.1, petal: 0.28, stretch: 0.42 }, W0 = { twist: 1.2, swirl: 1.2, bulge: 1, wave: 1, ripple: 0.7, petal: 0.5, stretch: 0.8 };
  const WORD = { twist: ['twisted', 'more twist', 'less twist'], swirl: ['swirled', 'more swirl', 'less swirl'], bulge: ['bigger middle', 'bigger middle', 'smaller middle'], wave: ['wavy', 'wavier', 'calmer waves'], ripple: ['rippled', 'more ripple', 'less ripple'], petal: ['lobed', 'deeper lobes', 'softer lobes'], stretch: ['stretched', 'more stretch', 'less stretch'] };
  const setFx = (st, o) => Object.assign({}, st, { fx: Object.assign({}, st.fx, o) }), setMv = (st, f) => Object.assign({}, st, { moves: MV().clean(f(mvs(st).slice())) }), hasMv = (st, k) => mvs(st).some(m => m.k === k);
  const RANK = { wave: 0, stretch: 0, sym: 1, petal: 2, bulge: 2, ripple: 2, twist: 3, swirl: 3, echo: 4, ring: 5 };
  const add = (st, m) => setMv(st, L => { let i = L.length; while (i > 0 && RANK[L[i - 1].k] > RANK[m.k]) i--; L.splice(i, 0, m); return L; });
  const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
  function fresh(k, rnd) { switch (k) { case 'wave': return { k, a: 0, f: int(1, 3, rnd), d: pick([0, 45, 90, 135], rnd), p: pick([0, 90], rnd) }; case 'ripple': return { k, a: 0, f: int(1, 3, rnd), p: pick([0, 90, 180], rnd) }; case 'petal': return { k, a: 0, n: int(3, 7, rnd), p: pick([0, 180], rnd) }; case 'stretch': return { k, a: 0, d: pick([0, 45, 90, 135], rnd) }; default: return { k, a: 0 }; } }
  // a signed amount; minus on waves means half a wave on, so it passes 0 without a jump
  const amt = (m, a) => { const o = Object.assign({}, m); a = clamp(a, -LIM[m.k], LIM[m.k]); if ((m.k === 'wave' || m.k === 'ripple' || m.k === 'petal') && a < 0) { o.a = -a; o.p = wrap((+m.p || 0) + 180); } else o.a = a; o.a = rd(o.a, m.k === 'twist' || m.k === 'swirl' ? 2 : 4); return o; };
  const zoomOf = st => (st.fx || {}).zoom || 1, thickOf = st => (st.fx || {}).thick || 0, room4 = st => mvs(st).length < 4;
  // dir: which way a lean asks for. Each op: g group, w(st, f) weight, mk -> { set(st, s), note(s), fix }
  const OPS = {
    'sym.kaleido': { g: 'sym', w: (st, f) => hasMv(st, 'sym') || !room4(st) ? 0 : 2.6 * up(0.42, 0.75, f), mk(st, f, rnd, dir) {
      const n = pick(dir > 0 ? [5, 6, 8, 10] : [2, 3, 4, 5, 5, 6, 6, 8], rnd), m = { k: 'sym', n, m: rnd() < 0.85 ? 1 : 0, a: int(-11, 12, rnd) * 15 }, dx = rnd() < 0.6 ? (rnd() - 0.5) * 0.7 : 0, dy = rnd() < 0.6 ? (rnd() - 0.5) * 0.7 : 0;
      return { fix: true, set: o => { const q = add(o, m); return dx || dy ? setFx(q, { dx: rd((o.fx.dx || 0) + dx), dy: rd((o.fx.dy || 0) + dy) }) : q; }, note: () => n + (m.m ? ' mirror slices' : ' turned copies') }; } },
    'sym.wedge': { g: 'sym', w: st => hasMv(st, 'sym') ? 2.2 : 0, mk(st, f, rnd) { const d = sgn(rnd) * lerp(4, 40, f); return { set: (o, s) => setMv(o, L => L.map(m => m.k === 'sym' ? Object.assign({}, m, { a: rd(wrap(+m.a + d * s), 2) }) : m)), note: () => 'other slice' }; } },
    'sym.ways': { g: 'sym', w: (st, f) => hasMv(st, 'sym') ? 1.8 * up(0.3, 0.6, f) : 0, mk(st, f, rnd, dir) {
      const n0 = mvs(st).find(m => m.k === 'sym').n; if (dir <= 0 && rnd() < 0.2 && f > 0.5) return { fix: true, set: o => setMv(o, L => L.filter(m => m.k !== 'sym')), note: () => 'mirrors off' };
      const n = clamp(n0 + (dir || sgn(rnd)) * int(1, f > 0.6 ? 3 : 1, rnd), 2, 12); return n === n0 ? null : { fix: true, set: o => setMv(o, L => L.map(m => m.k === 'sym' ? Object.assign({}, m, { n }) : m)), note: () => n + ' mirror slices' }; } },
    'zoom.zoom': { g: 'zoom', w: () => 1.1, mk(st, f, rnd, dir) { const z0 = zoomOf(st), d = (dir || (z0 > 1.6 ? -1 : z0 < 0.8 ? 1 : sgn(rnd))) * lerp(0.05, 0.5, f); return { set: (o, s) => setFx(o, { zoom: rd(clamp(z0 * Math.exp(d * s), 0.55, 2.6)) }), note: () => d > 0 ? 'closer' : 'smaller' }; } },
    'zoom.shift': { g: 'zoom', w: (st, f) => hasMv(st, 'sym') || hasMv(st, 'echo') ? 1.8 : 0.3, mk(st, f, rnd) { const a = rnd() * 6.283, k = lerp(0.03, 0.35, f), sx = Math.cos(a) * k, sy = Math.sin(a) * k; return { set: (o, s) => setFx(o, { dx: rd(clamp((st.fx.dx || 0) + sx * s, -0.7, 0.7)), dy: rd(clamp((st.fx.dy || 0) + sy * s, -0.7, 0.7)) }), note: () => 'slid over' }; } },
    'zoom.turn': { g: 'zoom', w: (st, f) => 0.8 - 0.65 * f, mk(st, f, rnd) { const d = sgn(rnd) * lerp(3, 45, f); return { set: (o, s) => Object.assign({}, o, { rotate_deg: rd(wrap((+st.rotate_deg || 0) + clamp(d * s, -120, 120)), 1) }), note: s => Math.abs(d * s) < 25 ? 'turned a bit' : 'turned' }; } },
    'extras.ring': { g: 'extras', w: (st, f) => hasMv(st, 'ring') ? 0.6 : room4(st) ? 0.8 * up(0.3, 0.55, f) : 0, mk(st, f, rnd) { if (hasMv(st, 'ring')) return { fix: true, set: o => setMv(o, L => L.filter(m => m.k !== 'ring')), note: () => 'no ring' }; const n = rnd() < 0.7 ? 1 : 2; return { fix: true, set: o => add(o, { k: 'ring', n, r: 0.95, g: 0.14 }), note: () => n > 1 ? 'two rings' : 'ring round it' }; } },
    'extras.echo': { g: 'extras', w: (st, f) => hasMv(st, 'echo') ? 0.7 : room4(st) ? 0.8 * up(0.45, 0.75, f) : 0, mk(st, f, rnd) { if (hasMv(st, 'echo')) return { fix: true, set: o => setMv(o, L => L.filter(m => m.k !== 'echo')), note: () => 'no copies inside' }; const m = { k: 'echo', n: 2, s: pick([0.5, 0.55, 0.6], rnd), a: pick([0, 15, 30, 45, 180], rnd) }; return { fix: true, set: o => add(o, m), note: () => 'copy inside' }; } },
    'extras.middle': { g: 'extras', w: (st, f) => st.fx.mix ? 0 : 1.7 * up(0.5, 0.85, f), mk(st, f, rnd, dir, ctx) { const b = ground(ctx, rnd); if (!b) return null; const k = pick(['cut', 'cut', 'low', 'mid'], rnd), a = part(st), t = k === 'mid' ? 0.86 : k === 'cut' ? 0.5 : 0.25; return { fix: true, first: true, set: () => k === 'mid' ? mixed(st, b, a, 'mid', t) : mixed(st, a, b, k, t), note: () => k === 'mid' ? 'inside a pattern' : 'on a pattern' }; } },
    'line.width': { g: 'line', side: true, w: () => 0.9, mk(st, f, rnd, dir) { const v = thickOf(st), d = (dir || (v > 0.3 ? -1 : v < -0.05 ? 1 : rnd() < 0.7 ? 1 : -1)) * lerp(0.1, 0.4, f), to = s => rd(clamp(v + d * s, -0.24, 0.64), 2); return cellsOf(to(1)) === cellsOf(v) ? null : { set: (o, s) => setFx(o, { thick: to(s) }), note: () => d > 0 ? 'thicker' : 'finer' }; } },
    'line.style': { g: 'line', side: true, w: (st, f) => 0.5 * up(0.55, 0.9, f), mk(st) { const c = !!st.fx.flip; return { fix: true, set: o => setFx(o, { flip: c ? 0 : 1 }), note: () => c ? 'raised again' : 'pressed in' }; } },
    'flow.calm': { g: 'flow', w: () => 0, mk(st, f, rnd) { const L = mvs(st).filter(m => AMP[m.k]); if (!L.length) return null; const m0 = pick(L, rnd); return { set: (o, s) => setMv(o, Q => Q.map(m => m.k === m0.k ? amt(m0, m0.a * clamp(1 - 0.5 * s, 0, 1)) : m).filter(m => !AMP[m.k] || Math.abs(m.a) > 1e-3)), note: () => WORD[m0.k][2] }; } },
  };
  for (const k of Object.keys(AMP)) OPS['flow.' + k] = { g: 'flow', w: (st, f) => hasMv(st, k) ? 1.7 * W0[k] : room4(st) ? W0[k] * lerp(0.7, 1.1, f) : 0, mk(st, f, rnd, dir) {
    const m0 = mvs(st).find(m => m.k === k), A = lerp(AMP[k][0], AMP[k][1], f) * (0.7 + 0.6 * rnd());
    if (m0) { const v = +m0.a || 0, more = Math.abs(v) > 0.8 * LIM[k] ? -1 : dir || sgn(rnd), d = more * (v < 0 ? -1 : 1); return { set: (o, s) => setMv(o, L => L.map(m => m.k === k ? amt(m0, v + d * A * s) : m)), note: () => k === 'bulge' ? WORD[k][d > 0 ? 1 : 2] : WORD[k][more > 0 ? 1 : 2] }; }
    const m = fresh(k, rnd), d = k === 'bulge' && rnd() < 0.6 ? 1 : sgn(rnd); return { set: (o, s) => add(o, amt(m, d * A * s)), note: () => k === 'bulge' ? WORD[k][d > 0 ? 1 : 2] : (f < 0.25 ? 'a bit ' : '') + WORD[k][0] }; } };
  const SEEN = { sym: 9, 'extras.middle': 10, 'extras.echo': 8, extras: 6, 'line.style': 7, flow: 5, 'sym.wedge': 5, 'zoom.zoom': 4, line: 3, 'zoom.shift': 3, zoom: 1 }, seen = k => SEEN[k] || SEEN[k.split('.')[0]];
  // leans that make sense on a drawing: op -> [weight, way it should go]
  const LEAN = {
    calmer: { 'zoom.zoom': [2, 1], 'flow.calm': [3, 0], 'sym.ways': [2, -1], 'flow.bulge': [0.8, 1], 'extras.ring': [0, 0] }, busier: { 'sym.kaleido': [2, 1], 'sym.ways': [2, 1], 'extras.echo': [1.5, 1], 'extras.middle': [1.6, 1], 'extras.ring': [1, 1], 'zoom.zoom': [1, -1], 'flow.swirl': [0.6, 1] },
    bolder: { 'line.width': [4, 1], 'zoom.zoom': [1.6, 1] }, finer: { 'line.width': [3, -1], 'zoom.zoom': [2, -1] }, even: { 'sym.kaleido': [4, 0], 'sym.wedge': [1, 0], 'flow.calm': [1, 0], 'extras.ring': [0.6, 0] },
    flow: { 'flow.twist': [2, 1], 'flow.swirl': [2.4, 1], 'flow.wave': [1.6, 1], 'flow.ripple': [1, 1] }, more: { 'sym.kaleido': [3, 1], 'sym.ways': [4, 1], 'extras.echo': [1, 1] }, fewer: { 'sym.ways': [4, -1], 'zoom.zoom': [2, 1], 'flow.calm': [0.6, 0] } };
  const GROUND = ['cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0', 'sin(6 x) + sin(6 y) = 0', 'cos(9 sqrt(x^2 + y^2)) = 0', 'sin(7 x + 1.2 sin(4 y)) = 0', 'cos(12 atan2(y, x)) = 0', 'sin(5 x) sin(5 y) = 0.2'], UX = { x: [-1.6, 1.6], y: [-1.6, 1.6] };
  function ground(ctx, rnd) {      // an all-over pattern that presses well
    const J = ctx && ctx.judge, R = ctx && ctx.randomFormula; if (R && rnd() < 0.6) for (let i = 0; i < 25; i++) { try { const r = R(); if (G.MouldCore.parse(r.text).kind !== 'implicit' || r.text.length > 200) continue; const s = { text: r.text, params: r.params || {}, domain: r.domain ? { implicit: r.domain } : {}, layers: [], moves: [], line_mm: 0.9, style: 'raised', fill_pct: 92 }, p = J && J.pic(s); if (p && J.press(p).ok) return s; } catch (e) {} }
    return { text: pick(GROUND, rnd), params: {}, domain: { implicit: UX }, layers: [], moves: [], line_mm: 0.9, style: 'raised', fill_pct: 92 };
  }

  // ---------------------------------------------------------------- Grow
  const target = far => { const f = clamp(+far || 0, 0, 1), mid = 0.07 + 0.46 * f + 0.17 * f * f; return { mid, lo: mid * 0.66, hi: f > 0.85 ? 1 : mid * 1.5 + 0.02 }; };
  const inkOf = p => p && isFinite(p.ink) ? p.ink : 0;
  function draw(st, f, ctx, used) {
    const rnd = ctx.rnd, lock = ctx.keep || [], T = LEAN[ctx.lean], taste = ctx.taste || {}, picks = [], n = 1 + (rnd() < 0.75 * up(0.12, 0.55, f) ? 1 : 0) + (rnd() < 0.6 * up(0.45, 1, f) ? 1 : 0);
    const W = Object.keys(OPS).filter(k => !(lock.has ? lock.has(OPS[k].g) : lock.includes(OPS[k].g))).map(k => [k, T ? (T[k] ? T[k][0] : 0.12 * OPS[k].w(st, f)) : OPS[k].w(st, f) * (taste[k] || 1)]).filter(q => q[1] > 0); if (!W.length) return null;
    for (let t = 0; t < 12 && picks.length < n; t++) {
      const main = W.some(([k]) => T ? T[k] : !OPS[k].side), L = W.filter(([k]) => !picks.some(p => p.key === k || (p.key.startsWith('sym.') && k.startsWith('sym.'))) && !(main && !picks.length && (T ? !T[k] : OPS[k].side))).map(([k, w]) => [k, w / (1 + 1.4 * (used[k] || 0))]); if (!L.length) break;
      let r = rnd() * L.reduce((a, q) => a + q[1], 0), key = L[L.length - 1][0]; for (const [k, w] of L) if ((r -= w) <= 0) { key = k; break; }
      if (T && T[key] && (key === 'sym.ways' || key === 'sym.wedge') && !hasMv(st, 'sym') || (key === 'sym.kaleido' && hasMv(st, 'sym')) || (/kaleido|echo|flow\.(?!calm)/.test(key) && !room4(st) && !hasMv(st, key.split('.')[1]))) { W.splice(W.findIndex(q => q[0] === key), 1); if (!W.length) break; continue; }
      const o = OPS[key].mk(st, picks.length ? f * 0.6 : f, rnd, T && T[key] ? T[key][1] : 0, ctx); if (o) picks.push({ key, o }); else { W.splice(W.findIndex(q => q[0] === key), 1); if (!W.length) break; }
    }
    if (!picks.length) return null; const L = picks.slice().sort((a, b) => (b.o.first ? 1 : 0) - (a.o.first ? 1 : 0));
    return { ops: picks.map(p => p.key), tune: picks.some(p => !p.o.fix), at: s => L.reduce((o, p) => p.o.set(o, s), st), say: s => { const w = picks.slice().sort((a, b) => seen(b.key) - seen(a.key)).map(p => p.o.note(s)).filter((x, i, a) => a.indexOf(x) === i); return [w.length > 1 && (w[0] + ', ' + w[1]).length <= 20 ? w[0] + ', ' + w[1] : w[0], w.join(', ')]; } };
  }
  const lerpFx = (A, B, t, lerpMoves) => { const a = A.fx || {}, b = B.fx || {}, d = wrap((+B.rotate_deg || 0) - (+A.rotate_deg || 0)); return Object.assign({}, A, { rotate_deg: rd(wrap((+A.rotate_deg || 0) + d * t), 1), moves: MV().clean(lerpMoves(mvs(A), mvs(B), t)), fx: Object.assign({}, a, { zoom: rd(Math.exp(lerp(Math.log(a.zoom || 1), Math.log(b.zoom || 1), t))), dx: rd(lerp(a.dx || 0, b.dx || 0, t)), dy: rd(lerp(a.dy || 0, b.dy || 0, t)), thick: rd(lerp(a.thick || 0, b.thick || 0, t), 2), flip: (t < 0.5 ? a : b).flip ? 1 : 0, mix: (t < 0.5 ? a : b).mix }) }); };
  // the last step carried on: what grew keeps growing
  function further(last, st) {
    if (!last || !drawn(last.from) || !drawn(last.to) || artId(last.from.art) !== artId(last.to.art)) return null; const { from, to } = last, P1 = [];
    for (const m of mvs(to)) if (AMP[m.k]) { const w = mvs(from).find(q => q.k === m.k), half = w && (m.k === 'wave' || m.k === 'ripple' || m.k === 'petal') && Math.abs(wrap((+w.p || 0) - (+m.p || 0))) > 90 ? -1 : 1, d = +m.a - (w ? +w.a * half : 0); if (Math.abs(d) > 1e-3 && Math.abs(m.a) < LIM[m.k] * 0.97) P1.push((o, s) => setMv(o, L => L.map(q => q.k === m.k ? amt(m, +m.a + d * s) : q))); }
    const a = from.fx || {}, b = to.fx || {}, r = wrap((+to.rotate_deg || 0) - (+from.rotate_deg || 0)); if (Math.abs(r) > 0.5) P1.push((o, s) => Object.assign({}, o, { rotate_deg: rd(wrap((+to.rotate_deg || 0) + r * s), 1) }));
    const z = (b.zoom || 1) / (a.zoom || 1); if (Math.abs(z - 1) > 0.01) P1.push((o, s) => setFx(o, { zoom: rd(clamp((b.zoom || 1) * z ** s, 0.55, 2.6)) })); if ((b.dx || 0) !== (a.dx || 0) || (b.dy || 0) !== (a.dy || 0)) P1.push((o, s) => setFx(o, { dx: rd(clamp((b.dx || 0) + ((b.dx || 0) - (a.dx || 0)) * s, -0.7, 0.7)), dy: rd(clamp((b.dy || 0) + ((b.dy || 0) - (a.dy || 0)) * s, -0.7, 0.7)) }));
    return P1.length ? { ops: ['flow.further'], tune: true, at: s => P1.reduce((o, f) => f(o, s), st), say: () => ['same way again', 'the last step, carried on'] } : null;
  }
  const waiter = ctx => ctx.tick || (typeof setTimeout === 'function' ? () => new Promise(r => setTimeout(r, 0)) : () => Promise.resolve());
  function toward(st, like, f, rnd, H) {      // borrows from a hearted one: its bends, or the picture itself
    if (!like || key2(like) === key2(st)) return null; const W = H.ways(st, like).filter(w => !/this one|A in/.test(w.name)); if (!W.length) return null; const w = pick(W, rnd), t0 = lerp(0.2, 0.55, f); if (w.lo > t0 + 0.2) return null; return { ops: w.ops, tune: w.hi - w.lo > 0.6, at: s => w.at(clamp(t0 * s, 0.05, 0.85)), say: () => ['like a liked one', 'leans to one you hearted'] };
  }
  const key2 = st => drawn(st) ? key(st) : JSON.stringify([st.text, st.params, st.domain, mvs(st), st.baked ? st.baked.id : 0]);
  async function brood(st0, ctx0, n, onKid, alive, H) {
    const st = start(st0), ctx = Object.assign({ far: 0.4, rnd: Math.random, liked: [] }, ctx0), J = ctx.judge, rnd = ctx.rnd, f = clamp(+ctx.far || 0, 0, 1), band = target(f), out = [], names = [], used = {}, keys = new Set([key(st)]), tick = waiter(ctx), pic0 = J.pic(st), ink0 = inkOf(pic0); if (!LEAN[ctx.lean]) ctx.lean = null; let total = 0;
    for (let i = 0; i < n; i++) {
      let best = null;
      for (let t = 0, tries = 0; t < 12 && tries < 16; t++) {
        await tick(); if (alive && !alive()) return out; const mid = clamp(band.mid * lerp(0.8, 1.2, rnd()), band.lo * 1.1, band.hi * 0.9); let c = null, how = 'new';
        if (!ctx.lean && !t) { if (i === 1 && n > 1 && ctx.last) { c = further(ctx.last, st); if (c) how = 'further'; } else if (i === 4 && ctx.liked && ctx.liked.length && f >= 0.35) { try { c = toward(st, pick(ctx.liked, rnd), f, rnd, H); } catch (e) {} if (c) how = 'toward'; } }
        c = c || draw(st, f, ctx, used); if (!c) { if (t > 3) break; continue; }
        let s = 1, lo = 0, hi = 0, k = null;
        for (let q = 0; q < 4; q++) { let o = null, p = null; try { o = c.at(s); tries++; p = J.pic(o); } catch (e) {} if (!p) { if (!c.tune) break; hi = s; s *= 0.4; continue; } const d = pic0 ? J.diff(pic0, p) : mid, miss = d < band.lo ? (band.lo - d) / band.lo : d > band.hi ? (d - band.hi) / band.hi : 0; if (!k || miss < k.miss) k = { st: o, s, d, miss, pic: p }; if (!miss || !c.tune) break;
          if (d < band.lo) { lo = s; s = hi ? (lo + hi) / 2 : s * clamp(mid / Math.max(d, 1e-3), 1.4, 4); if (s > 12) break; } else { hi = s; s = lo ? (lo + hi) / 2 : s * clamp(mid / d, 0.12, 0.7); } }
        if (!k || keys.has(key(k.st))) continue; const ink = inkOf(k.pic), bare = Math.max(0, Math.min(0.55 * ink0, 0.12) - ink) / (ink0 || 1), solid = Math.max(0, ink - Math.max(0.6, ink0 * 1.3));
        let near = 1; for (const q of out) near = Math.min(near, J.diff(q.pic, k.pic)); const need = Math.min(band.mid * 0.5, 0.3), g = J.grace ? J.grace(k.pic) : null, g0 = J.grace && pic0 ? J.grace(pic0) : null;
        const cost = Math.min(k.miss, 3) * (how === 'further' ? 0.2 : how === 'toward' ? 0.4 : 1) + (near < need && out.length ? 0.6 * (need - near) / need : 0) + bare * 6 + solid * 4 + (g && g0 ? Math.max(0, Math.min(0.5, g0.score) - g.score) * 0.8 : 0) + (k.d < 0.004 ? 2 : 0);
        if (!best || cost < best.cost) best = Object.assign(k, { cost, how, c }); if (cost < 0.05 || (how !== 'new' && cost < 0.35) || (t > 1 && cost < 0.18) || (t > 4 && cost < 0.4)) break;
      }
      if (!best) continue; const [note, why] = best.c.say(best.s), more = why.split(', '), nm = !names.includes(note) ? note : more.find(w => !names.includes(w)) || (more.length > 1 && !names.includes(more.slice(0, 2).join(', ')) ? more.slice(0, 2).join(', ') : note); names.push(nm);
      const kid = { st: best.st, note: nm, why, ops: best.c.ops, how: best.how, d: rd(best.d) }; keys.add(key(best.st)); for (const o of kid.ops) used[o] = (used[o] || 0) + 1; out.push(Object.assign({ pic: best.pic }, kid)); if (onKid) onKid(out.length - 1, kid);
    }
    return out.map(k => { const o = Object.assign({}, k); delete o.pic; return o; });
  }

  // ---------------------------------------------------------------- Glide: things a finger can drag. add(group, name, weight, amount, set(st, u), key)
  function genes(st, rnd, add1) {
    const names = { twist: 'twist', swirl: 'swirl', bulge: 'middle size', wave: 'wave', ripple: 'ripple', petal: 'lobes', stretch: 'stretch' }, raw = (m, a) => amt(m, a);
    for (const k of Object.keys(AMP)) { const m0 = mvs(st).find(m => m.k === k); if (!m0 && mvs(st).length > 2) continue; const m = m0 || fresh(k, rnd), v = m0 ? +m0.a : 0; add1('flow', names[k], W0[k] * (m0 ? 1.4 : 1), lerp(AMP[k][0], AMP[k][1], 0.5), (o, u) => m0 ? setMv(o, L => L.map(q => q.k === k ? raw(m0, v + u) : q)) : Math.abs(u) < 1e-9 ? o : add(o, raw(m, u)), 'flow.' + k); }
    const z = zoomOf(st), t = thickOf(st), f = st.fx; add1('zoom', 'size', 1, 0.3, (o, u) => setFx(o, { zoom: clamp(z * Math.exp(u), 0.5, 2.8) }), 'zoom.zoom'); add1('zoom', 'turn', 0.4, 25, (o, u) => Object.assign({}, o, { rotate_deg: wrap((+st.rotate_deg || 0) + u) }), 'zoom.turn');
    if (hasMv(st, 'sym')) { add1('sym', 'mirror slice', 1.8, 20, (o, u) => setMv(o, L => L.map(m => m.k === 'sym' ? Object.assign({}, m, { a: wrap(+m.a + u) }) : m)), 'sym.wedge'); add1('zoom', 'slide', 1.6, 0.2, (o, u) => setFx(o, { dx: clamp((f.dx || 0) + u, -0.8, 0.8) }), 'zoom.shift'); }
    if (f.mix && f.mix.k !== 'cut') add1('extras', 'how much of each', 1.5, 0.2, (o, u) => setFx(o, { mix: Object.assign({}, f.mix, { t: clamp(rd(f.mix.t + u, 2), 0.02, 0.98) }) }), 'extras.middle');
  }

  // ---------------------------------------------------------------- Blend: ways to join a and b, at least one of them a drawing
  function ways(a0, b0, lerpMoves) {
    const W = [], a = start(a0), b = start(b0), way = (name, at, ops, lo, hi, w) => W.push({ name, at, ops, lo, hi, w }); if (portrait(a) || portrait(b)) return W; let pa, pb; const A = () => pa || (pa = part(a)), B = () => pb || (pb = part(b)), M = ['extras.middle'];
    if (drawn(a) && drawn(b) && artId(a.art) === artId(b.art) && JSON.stringify((a.fx.mix || 0).a ? fxKey({ mix: a.fx.mix }) : 0) === JSON.stringify((b.fx.mix || 0).a ? fxKey({ mix: b.fx.mix }) : 0)) way('in between', t => lerpFx(a, b, t, lerpMoves), ['flow.twist'], 0, 1, 4);
    way('B low behind', t => mixed(a, A(), B(), 'low', t), M, 0, 0.75, 2); way('B cut in behind', t => mixed(a, A(), B(), 'cut', t), M, 0, 0.6, 2); way('A low behind', t => mixed(a, B(), A(), 'low', 1 - t), M, 0.35, 1, 1.4); if (drawn(b)) way('A cut in behind', t => mixed(a, B(), A(), 'cut', 1 - t), M, 0.45, 1, 1.4);
    way('B in the middle', t => mixed(a, A(), B(), 'mid', t), M, 0, 1, 1.4); way('A in the middle', t => mixed(a, B(), A(), 'mid', 1 - t), M, 0, 1, 1.6);
    way('corner to corner', t => mixed(a, A(), B(), 'corner', t), M, 0.2, 0.8, 1); way('half A, half B', t => mixed(a, A(), B(), 'top', t), M, 0.2, 0.8, 0.9); way('half B, half A', t => mixed(a, A(), B(), 'side', t), M, 0.2, 0.8, 0.7);
    if (drawn(a) && mvs(b).length && JSON.stringify(mvs(a)) !== JSON.stringify(mvs(b))) way('A with B’s flow', t => Object.assign({}, a, { moves: MV().clean(mvs(b)) }), ['flow.twist'], 0, 0.5, 1.5);
    return W;
  }

  // ---------------------------------------------------------------- Map: lands of one kind of change each, home in the middle
  const LANDS = [['Twist', (v, w) => [{ k: 'twist', a: v * 75 }]], ['Swirl', (v, w) => [{ k: 'swirl', a: v * 115 }]], ['Waves', (v, w) => [{ k: 'wave', a: Math.abs(v) * 0.12, f: 1.5 + w, d: v > 0 ? 0 : 90, p: 0 }]], ['Ripples', (v, w) => [{ k: 'ripple', a: Math.abs(v) * 0.075, f: 2.5 + w, p: v > 0 ? 0 : 180 }]],
    ['Big middle', v => [{ k: 'bulge', a: Math.abs(v) * 0.6 }]], ['Lobes', (v, w, L) => [{ k: 'petal', a: Math.abs(v) * 0.24, n: 3 + L.n % 5, p: v > 0 ? 0 : 180 }]], ['Stretched', v => [{ k: 'stretch', a: Math.abs(v) * 0.36, d: v > 0 ? 45 : -45 }]],
    ['Mirrors', (v, w, L) => [{ k: 'sym', n: 2 + L.n % 4, m: 1, a: rd(v * 120, 1) }], (v, w) => ({ dx: v * 0.35, dy: w * 0.35 })], ['Rosettes', (v, w, L) => [{ k: 'sym', n: 6 + L.n % 5, m: 1, a: rd(v * 90, 1) }], (v, w) => ({ dx: v * 0.45, dy: w * 0.45 })], ['Pinwheels', (v, w, L) => [{ k: 'sym', n: 3 + L.n % 4, m: 0, a: rd(v * 120, 1) }, { k: 'swirl', a: w * 80 }], (v, w) => ({ dx: v * 0.3, dy: 0 })],
    ['Copies inside', (v, w) => [{ k: 'echo', n: 2, s: 0.55, a: rd(v * 90, 1) }]], ['Ringed', (v, w) => [{ k: 'twist', a: v * 40 }, { k: 'ring', n: 1, r: 0.95, g: 0.14 }]], ['Close up', () => [], (v, w) => ({ zoom: 1.35 + 0.5 * Math.abs(v), dx: v * 0.3, dy: w * 0.3 })], ['Thick', () => [], v => ({ thick: 0.16 + 0.4 * Math.abs(v), zoom: 1 + 0.15 * v })], ['Pressed in', (v, w) => [{ k: 'twist', a: v * 35 }], () => ({ flip: 1 })],
    ['On a pattern', (v, w) => [{ k: 'twist', a: v * 25 }], (v, w, L, st) => ({ mix: L.mix || (L.mix = { a: part(st), b: { text: GROUND[L.n % GROUND.length], params: {}, domain: { implicit: UX }, layers: [], moves: [], line_mm: 0.9, style: 'raised', fill_pct: 92 }, k: L.n % 3 ? 'cut' : 'low', t: 0.45 }) })]];
  function rng(...a) { let h = 2166136261; for (const v of a) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); } h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  function noise(seed, x, y) { const i = Math.floor(x), j = Math.floor(y), s = v => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), g = (a, b) => rng(seed, i + a, j + b) * 2 - 1; return clamp(1.5 * lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v), -1, 1); }
  function mapOf(st0, seed, opts, lerpMoves) {
    const st = start(st0), S = lerp(10, 4.6, clamp(((opts || {}).step || 0.6), 0, 1)), lands = new Map(), made = new Map(), free = 4 - mvs(st).length;
    function land(a, b) { const k = a + ',' + b; let L = lands.get(k); if (L) return L; if (!a && !b) L = { home: true, name: 'Start', x: 0, y: 0, n: 0 }; else { const o = Math.floor(rng(seed, 9) * LANDS.length), i = ((a * 5 + b * 7 + o + (rng(seed, a, b, 1) < 0.3 ? 1 : 0)) % LANDS.length + LANDS.length) % LANDS.length; L = { f: LANDS[i], name: LANDS[i][0], n: Math.floor(rng(seed, a, b, 2) * 60), x: a * S + (rng(seed, a, b, 3) - 0.5) * S * 0.5, y: b * S + (rng(seed, a, b, 4) - 0.5) * S * 0.5 }; } lands.set(k, L); return L; }
    function look(L, i, j, cut) {      // the drawing as this land wears it
      if (L.home) { const d = Math.hypot(i, j) / S; return d < 0.01 ? st : Object.assign({}, st, { rotate_deg: rd(wrap((+st.rotate_deg || 0) + noise(seed + 1, i / 5, j / 5) * 30 * Math.min(1, d * 1.5)), 1), fx: Object.assign({}, st.fx, { zoom: rd(zoomOf(st) * Math.exp(noise(seed + 2, i / 5, j / 5) * 0.18)) }) }); }
      const q = v => (v < 0 ? -1 : 1) * lerp(0.3, 1, Math.abs(v)) * (cut || 1), v = q(noise(seed + 3, i / 3.5 + 0.31, j / 3.5 + 0.17)), w = q(noise(seed + 4, i / 4 + 0.57, j / 4 + 0.71)); let o = st;
      for (const m of L.f[1](v, w, L)) { const have = mvs(o).find(p => p.k === m.k); o = have ? setMv(o, Q => Q.map(p => p.k === m.k ? m : p)) : mvs(o).length < 4 ? add(o, m) : o; }
      if (L.f[2]) { const x = L.f[2](v, w, L, st); if (x.mix) o = Object.assign({}, mixed(st, x.mix.a, x.mix.b, x.mix.k, x.mix.t), { moves: MV().clean(L.f[1](v, w, L)) }); else { const e = {}; for (const k of Object.keys(x)) e[k] = k === 'zoom' ? rd(clamp(zoomOf(st) * x.zoom, 0.5, 3)) : k === 'flip' ? (st.fx.flip ? 0 : 1) : rd(x[k]); o = setFx(o, e); } }
      return o;
    }
    function where(i, j) { const a = Math.round(i / S), b = Math.round(j / S); let p = null, q = null, dp = 1e9, dq = 1e9; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const L = land(a + x, b + y), d = Math.hypot(i - L.x, j - L.y) * (L.home ? 1.8 : 1); if (d < dp) { q = p; dq = dp; p = L; dp = d; } else if (d < dq) { q = L; dq = d; } } return { p, q, t: 0.5 * (1 - up(0, 1.6, dq - dp)) }; }
    function at(i, j) { i = Math.round(+i || 0); j = Math.round(+j || 0); const k = i + ',' + j; let c = made.get(k); if (c) return c; const { p, q, t } = where(i, j); let s = !i && !j ? st : look(p, i, j); if ((i || j) && t > 0.05) { const o = look(q, i, j); if (!(s.fx.mix || o.fx.mix)) s = lerpFx(s, o, t, lerpMoves); } c = { st: s, name: !i && !j ? 'Start' : p.name, land: p.name, home: !i && !j }; if (made.size > 3000) made.clear(); made.set(k, c); return c; }
    const good = new Map(); let ink0 = null;
    function fix(i, j, J) {      // a spot that came out nearly empty is pulled back toward the drawing
      const c = at(i, j); if (c.home || !J || !J.pic) return c; const k = Math.round(i) + ',' + Math.round(j); if (good.has(k)) return good.get(k); if (ink0 === null) ink0 = inkOf(J.pic(st)); let o = c; const { p } = where(Math.round(i), Math.round(j)), bad = s => { const v = J.pic(s); return !v || inkOf(v) < Math.min(0.5 * ink0, 0.1); };
      if (bad(c.st)) for (const cut of [0.6, 0.3, 0.1]) { const s = look(p, Math.round(i), Math.round(j), cut); if (!bad(s)) { o = Object.assign({}, c, { st: s }); break; } if (cut === 0.1) o = Object.assign({}, c, { st }); } if (good.size > 3000) good.clear(); good.set(k, o); return o;
    }
    const all = (a0, b0, a1, b1) => { const L = []; for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) L.push(land(a, b)); return L; };
    return { at, fix, size: S, KINDS: LANDS.map(l => l[0]).sort(), lands: (x0, y0, x1, y1) => all(Math.floor(x0 / S) - 1, Math.floor(y0 / S) - 1, Math.ceil(x1 / S) + 1, Math.ceil(y1 / S) + 1).filter(L => L.x >= x0 - 0.5 && L.x <= x1 + 0.5 && L.y >= y0 - 0.5 && L.y <= y1 + 0.5).map(L => ({ x: L.x, y: L.y, name: L.name })),
      find: name => { let r = null, d = 1e9; for (const L of all(-9, -9, 9, 9)) if (!L.home && L.name === name && Math.hypot(L.x, L.y) < d) { d = Math.hypot(L.x, L.y); r = L; } return r && { x: Math.round(r.x), y: Math.round(r.y), name }; } };
  }
  G.MouldEvoArt = { on, drawn, portrait, start, key, artId, sample, live, bake, bakeId, fits, zoomOf, thickOf, brood, genes, ways, part, mixed, map: mapOf, untouched, LEANS: Object.keys(LEAN), GROUPS: ['sym', 'flow', 'zoom', 'extras', 'line'], setFx, OPS: Object.keys(OPS) };
})(typeof window !== 'undefined' ? window : globalThis);
