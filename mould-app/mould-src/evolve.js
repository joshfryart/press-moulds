// Evolve engine: grows new designs out of a design you like, from a barely visible polish to a wild leap.
// A design state goes in, changed copies and short notes come out. No DOM. Looks are judged by the caller's `judge`
// (pic, diff, press, and grace: how pretty), so a step is as big as it LOOKS, not as big as its numbers.
// Every kid has a short plain `note` for its tile and a long exact `why`.
// A candidate is a list of ops with fixed random choices and one shared strength s; s is tuned until the look fits.
(function (G) {
  const C = G.MouldCore, MIX = G.MouldMix, MV = () => G.MouldMoves;
  const clone = o => JSON.parse(JSON.stringify(o));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rd = (v, d) => { const k = 10 ** (d === undefined ? 4 : d); return Math.round(v * k) / k; };
  const fmtN = v => (+(Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) < 0.1 ? v.toFixed(4) : v.toFixed(3))).toString();
  const nice = v => (+(+v).toPrecision(2)).toString();          // for notes
  const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);
  const pick = (a, rnd) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
  const int = (a, b, rnd) => a + Math.floor(rnd() * (b - a + 1));
  const sgn = rnd => rnd() < 0.5 ? -1 : 1;
  const MAXT = 460;                                               // longest formula a kid may have

  const GROUPS = [
    { k: 'form', name: 'Shape idea', hint: 'the formula itself' },
    { k: 'nums', name: 'Numbers', hint: 'numbers and sliders' },
    { k: 'sym', name: 'Repeats', hint: 'how many petals or copies' },
    { k: 'flow', name: 'Flow', hint: 'twist, swirl, waves, stretch' },
    { k: 'zoom', name: 'Zoom', hint: 'zoom and turn' },
    { k: 'extras', name: 'Extras', hint: 'rings, echoes, middle design' },
    { k: 'line', name: 'Line look', hint: 'line width, raised or carved' },
    { k: 'outline', name: 'Outline', hint: 'earring shape' },
  ];
  const MOVE_G = { sym: 'sym', twist: 'flow', swirl: 'flow', bulge: 'flow', wave: 'flow', ripple: 'flow', petal: 'flow', stretch: 'flow', echo: 'extras', ring: 'extras' };

  // ---------------------------------------------------------------- numbers
  // a number nudged: whole numbers of 2 or more step by whole numbers, others scale by up to +-35% (big: +-70%)
  function nudge(v, rnd, big) {
    const k = big ? 2 : 1;
    if (Number.isInteger(v) && Math.abs(v) >= 2) { const d = Math.max(1, Math.round(Math.abs(v) * 0.3 * k)); const n = v + Math.round((rnd() * 2 - 1) * d); return n === v ? v + (rnd() < 0.5 ? -1 : 1) || v + 1 : n; }
    const f = 1 + (rnd() * 2 - 1) * 0.35 * k; return rd(v * f, 3) || rd(rnd() * 2 - 1, 3);
  }
  // numbers in the formula text that are safe to change: not part of a name (x2), not a power (^2), not 0
  function numbers(text) {
    const out = [], re = /\d*\.?\d+(?:e[-+]?\d+)?/gi; let m;
    while ((m = re.exec(text))) {
      const i = m.index, before = text.slice(0, i).replace(/\s+$/, ''), prev = before.slice(-1);
      if (/[A-Za-z_]/.test(text[i - 1] || '') || /[A-Za-z_]/.test(text[i + m[0].length] || '')) continue;
      if (prev === '^') continue;
      const v = parseFloat(m[0]); if (!isFinite(v) || v === 0) continue;
      out.push({ i, n: m[0].length, v });
    }
    return out;
  }
  // the same, but also 2t and 4theta, and powers of abs(...), which may take any value
  function scan(text) {
    const out = [], re = /(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi; let m;
    while ((m = re.exec(text))) {
      const i = m.index, before = text.slice(0, i).replace(/\s+$/, ''), prev = before.slice(-1);
      if (/[A-Za-z_]/.test(text[i - 1] || '')) continue;
      const v = parseFloat(m[0]); if (!isFinite(v) || v === 0) continue;
      let pow = false;
      if (prev === '^') {
        const b = before.slice(0, -1).replace(/\s+$/, ''); if (b.slice(-1) !== ')') continue;
        let d = 0, j = b.length - 1; for (; j >= 0; j--) { if (b[j] === ')') d++; else if (b[j] === '(' && !--d) break; }
        if (!/abs\s*$/i.test(b.slice(0, Math.max(0, j)))) continue; pow = true;
      }
      const ang = !pow && /^\s*\*?\s*(theta|θ|t\b|atan2)/.test(text.slice(i + m[0].length));
      const neg = prev === '-' && /[(,=]\s*$/.test(before.slice(0, -1));
      out.push({ i, n: m[0].length, v, pow, ang, neg });
    }
    return out;
  }
  const put = (text, L) => { let s = text; for (const c of L.slice().sort((a, b) => b.i - a.i)) s = s.slice(0, c.i) + fmtN(c.v) + s.slice(c.i + c.n); return s; };
  const skel = t => String(t || '').replace(/\s+/g, '').replace(/=-(?=[\d.])/g, '=').replace(/(^|[^A-Za-z_\d.])(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi, '$1#');

  // ---------------------------------------------------------------- formula text from the parsed tree
  const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
  function show(e, sub, p) {       // sub: {name: text or number}
    p = p || 0; let s, q;
    switch (e.t) {
      case 'num': return e.c ? (e.c === 'E' ? 'e' : e.c) : (e.v < 0 ? '(' + fmtN(e.v) + ')' : fmtN(e.v));
      case 'var': { const v = sub && sub[e.n]; if (v === undefined) return e.n; if (typeof v === 'number') return v < 0 ? '(' + fmtN(v) + ')' : fmtN(v); return /^[\w.]+$/.test(v) || /^\w+\([^()]*\)$/.test(v) ? v : '(' + v + ')'; }
      case 'fn': return e.f + '(' + e.args.map(a => show(a, sub, 0)).join(', ') + ')';
      case 'neg': s = '-' + show(e.a, sub, 3); q = 1.5; break;
      default: q = PREC[e.o]; {
        const a = show(e.a, sub, e.o === '^' ? 5 : q), b = show(e.b, sub, e.o === '^' ? 5 : q + (e.o === '-' || e.o === '/' ? 0.6 : 0.1));
        s = e.o === '*' ? a + '*' + b : e.o === '^' || e.o === '/' ? a + e.o + b : a + ' ' + e.o + ' ' + b;
      }
    }
    return q < p ? '(' + s + ')' : s;
  }
  // ---------------------------------------------------------------- words for a tile
  // where the petals of a polar curve are and how they look: {n, wide, low}. null when it has none
  function petals(st, sp) {
    sp = sp || parseOf(st); if (!sp || sp.kind !== 'polar') return null; const P = pvals(st, sp), d = domOf(st, sp).theta.map(Number), N = Math.min(3000, Math.round(360 * Math.max(1, (d[1] - d[0]) / 2 / Math.PI))), R = []; let mx = 0;
    for (let i = 0; i < N; i++) { const v = call(sp.funcs[0], [d[0] + (d[1] - d[0]) * i / N, ...P]); if (!isFinite(v)) return null; R.push(v); mx = Math.max(mx, Math.abs(v)); } if (!(mx > 0)) return null;
    const at = []; let wide = 0, low = 1; for (let i = 0; i < N; i++) { const v = Math.abs(R[i]) / mx; if (v > 0.6) wide++; low = Math.min(low, v); if (v > 0.45 && v >= Math.abs(R[(i + N - 1) % N]) / mx && v > Math.abs(R[(i + 1) % N]) / mx) { const a = (((d[0] + (d[1] - d[0]) * i / N) * 180 / Math.PI + (R[i] < 0 ? 180 : 0)) % 360 + 360) % 360; if (!at.some(b => Math.abs(((a - b + 540) % 360) - 180) < 5)) at.push(a); } }
    return { n: at.length, wide: wide / N, low };
  }
  // what a changed number did, by eye: petals first, then how the two pictures differ
  function look(a, b, pa, pb) {
    const p = petals(a), q = p && p.n > 2 && p.n < 25 ? petals(b) : null;
    if (q) { if (q.n !== p.n && q.n > 2 && q.n < 25) return q.n + ' petals'; const w = (q.wide - p.wide) / 0.03, l = (q.low - p.low) / 0.06; if (Math.max(Math.abs(w), Math.abs(l)) > 0.35) return Math.abs(w) >= Math.abs(l) ? (w > 0 ? 'fatter petals' : 'thinner petals') : l > 0 ? 'softer petals' : 'deeper petals'; }
    const x = pa && pa.gr, y = pb && pb.gr, L = []; const put = (v, up, dn) => { if (isFinite(v)) L.push([Math.abs(v), v > 0 ? up : dn]); };
    if (x && y) { put((y.size - x.size) / 0.09, 'bigger', 'smaller'); if (x.len && y.len) put(Math.log(y.len / x.len) / 0.17, 'busier', 'calmer'); put(Math.log((y.ink + 0.01) / (x.ink + 0.01)) / 0.12, 'fuller', 'airier'); }
    else if (pa && pb && pa.ink && pb.ink) put(Math.log(pb.ink / pa.ink) / 0.12, 'fuller', 'airier');
    L.sort((i, j) => j[0] - i[0]); return !L.length || L[0][0] < 0.3 ? 'reshaped' : L[0][0] < 0.8 ? 'a bit ' + L[0][1] : L[0][1];
  }
  const T = (kind, x) => kind + '|' + x;

  // ---------------------------------------------------------------- what can change in a design
  const memo = new Map();
  const parseOf = st => { if (st.baked || st.art) return null; try { return C.parse(st.text || ''); } catch (e) { return null; } };
  const domOf = (st, sp) => Object.assign({}, sp.domain, (st.domain || {})[sp.kind] || {});
  const pvals = (st, sp) => sp.params.map(p => (st.params && isFinite(+st.params[p])) ? +st.params[p] : 1);
  const psub = (st, sp) => { const o = {}; pvals(st, sp).forEach((v, i) => { o[sp.params[i]] = v; }); return o; };
  const call = (f, a) => { try { const v = f(...a); return typeof v === 'number' ? v : NaN; } catch (e) { return NaN; } };
  // does the curve meet itself: for curves start against end, for x, y formulas both sides of the angle seam (y = 0)
  function seams(st, sp) {
    const P = pvals(st, sp), d = domOf(st, sp), out = [];
    if (sp.kind === 'polar' || sp.kind === 'parametric') {
      const [a, b] = d[sp.axes[0]].map(Number);
      const at = u => { if (sp.kind === 'polar') { const r = call(sp.funcs[0], [u, ...P]); return [r * Math.cos(u), r * Math.sin(u)]; } return [call(sp.funcs[0], [u, ...P]), call(sp.funcs[1], [u, ...P])]; };
      let ext = 1e-9; for (let i = 0; i < 40; i++) { const q = at(a + (b - a) * i / 40); if (isFinite(q[0] + q[1])) ext = Math.max(ext, Math.hypot(q[0], q[1])); }
      const p = at(a), q = at(b), p1 = at(a + 1e-3), q1 = at(b + 1e-3);
      out.push(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.012 * ext && Math.hypot(p1[0] - q1[0], p1[1] - q1[1]) < 0.012 * ext);
    } else if (sp.kind === 'implicit' || sp.kind === 'surface') {
      const x0 = +d.x[0], w = d.x[1] - x0, e = w * 1e-8;
      for (let i = 0; i < 12; i++) { const x = x0 + w * (i + 0.37) / 12, u = call(sp.funcs[0], [x, e, ...P]), v = call(sp.funcs[0], [x, -e, ...P]); out.push(Math.abs(u - v) < 1e-3); }
    }
    return out;
  }
  const holds = (st, sp, was) => { let s; try { s = seams(st, sp || C.parse(st.text)); } catch (e) { return false; } return was.every((w, i) => !w || s[i]); };
  // info: kind, spec and knobs. A knob is one number (all its equal copies together) or slider. crit = it must step in whole
  // numbers or the curve no longer closes
  function info(st) {
    if (st.art) return { kind: 'art', sp: null, knobs: [], crit: [], cont: [], order: 0 };
    if (st.baked) return { kind: 'baked', sp: null, knobs: [], crit: [], cont: [], order: symOf(st) };
    const key = JSON.stringify([st.text, st.params, st.domain, (st.moves || []).filter(m => m.k === 'sym')]);
    if (memo.has(key)) return memo.get(key);
    const sp = parseOf(st); if (!sp) return { kind: 'bad', sp: null, knobs: [], crit: [], cont: [], order: 0 };
    const was = seams(st, sp), knobs = [], by = new Map();
    if (!/ceil|floor[^]*floor|mod\([^]*floor|floor[^]*mod\(/.test(st.text)) for (const n of scan(st.text)) {
      const k = T(n.v, n.pow ? 'p' : n.ang ? 'a' : ''); if (by.has(k)) { by.get(k).at.push(n); continue; }
      const q = { v: n.v, at: [n], pow: n.pow, ang: n.ang, neg: n.neg }; by.set(k, q); knobs.push(q);
    }
    for (const p of sp.params) knobs.push({ v: (st.params && isFinite(+st.params[p])) ? +st.params[p] : 1, p, at: [], ang: new RegExp('\\b' + p + '\\s*\\*?\\s*(theta|t\\b|atan2)').test(st.text) });
    for (const q of knobs) { const t = setKnob(st, q, q.v + 0.137); q.crit = (q.ang && (Number.isInteger(q.v) || Number.isInteger(2 * q.v) && /atan2/.test(st.text))) || !holds(t, null, was); }
    let order = symOf(st);
    if (!order) {
      const w = knobs.filter(q => q.crit && q.ang && Number.isInteger(q.v)).map(q => sp.kind === 'parametric' ? (q.neg ? -q.v : q.v) - 1 : q.v).filter(Boolean);
      order = w.length ? Math.abs(w.reduce(gcd)) : 0; if (order < 2) order = 0;
      if (!order && /0\.866/.test(st.text)) order = 6;
    }
    const out = { kind: sp.kind, sp, knobs, was, crit: knobs.filter(q => q.crit), cont: knobs.filter(q => !q.crit), order };
    if (memo.size > 300) memo.clear(); memo.set(key, out); return out;
  }
  const symOf = st => { const m = (st.moves || []).find(q => q.k === 'sym'); return m ? +m.n || 0 : 0; };
  function setKnob(st, q, v) {
    const o = Object.assign({}, st);
    if (q.p) o.params = Object.assign({}, st.params, { [q.p]: rd(v) }); else o.text = put(st.text, q.at.map(a => ({ i: a.i, n: a.n, v })));
    return o;
  }
  const setKnobs = (st, L) => {      // [[knob, value]] together, text positions stay right
    const o = Object.assign({}, st), ch = []; let ps = null;
    for (const [q, v] of L) if (q.p) { ps = ps || Object.assign({}, st.params); ps[q.p] = rd(v); } else for (const a of q.at) ch.push({ i: a.i, n: a.n, v });
    if (ps) o.params = ps; if (ch.length) o.text = put(st.text, ch); return o;
  };
  const setDom = (st, kind, d) => { const o = Object.assign({}, st); o.domain = Object.assign({}, st.domain, { [kind]: d }); return o; };
  const mvs = st => Array.isArray(st.moves) ? st.moves : [];
  const tidy = L => { const M = MV(); L = L.slice(0, 4); return M && M.clean ? M.clean(L) : L; };
  // where a new move goes: waves and stretch before the kaleidoscope (the copies stay equal), turns after it, rings last
  const RANK = { wave: 0, stretch: 0, sym: 1, petal: 2, bulge: 2, ripple: 2, twist: 3, swirl: 3, echo: 4, ring: 5 };
  function addMove(st, m) { const L = mvs(st).slice(); let i = L.length; while (i > 0 && RANK[L[i - 1].k] > RANK[m.k]) i--; L.splice(i, 0, m); return Object.assign({}, st, { moves: tidy(L) }); }
  const LIM = { twist: 180, swirl: 180, bulge: 0.8, wave: 0.25, ripple: 0.2, petal: 0.45, stretch: 0.5 };
  const AMP = { twist: [12, 75], swirl: [14, 95], bulge: [0.1, 0.55], wave: [0.02, 0.13], ripple: [0.02, 0.1], petal: [0.04, 0.3], stretch: [0.05, 0.32] };
  const WORD = { twist: 'twist', swirl: 'swirl', bulge: 'bulge', wave: 'wave', ripple: 'ripple', petal: 'lobes', stretch: 'stretch', sym: 'mirrors', echo: 'echo', ring: 'ring' };
  const ADDED = { twist: ['twisted', 'twisted'], swirl: ['swirled', 'swirled'], bulge: ['bigger middle', 'smaller middle'], wave: ['wavy', 'wavy'], ripple: ['rippled', 'rippled'], petal: ['lobed', 'lobed'], stretch: ['stretched', 'stretched'] };
  const round = ctx => { const g = ctx && ctx.g0; return g && g.sym > 0.78 && g.rot > 0.65 && g.n > 1 ? g.n : 0; };      // how many times the parent repeats round
  const POS = { wave: 1, ripple: 1, petal: 1 };                  // amounts that only go up from 0
  // a signed amount for a move. Minus on an only-up move means half a wave on, so it passes 0 without a jump
  function amt(m, a) {
    const L = LIM[m.k], o = Object.assign({}, m); a = clamp(a, -L, L);
    if (POS[m.k] && a < 0) { o.a = -a; o.p = ((+m.p || 0) + 180) % 360; } else o.a = a;
    o.a = rd(o.a, m.k === 'twist' || m.k === 'swirl' ? 2 : 4); return o;
  }
  function fresh(k, order, rnd) {
    switch (k) {
      case 'wave': return { k, a: 0, f: int(1, 3, rnd), d: pick([0, 45, 90, 135], rnd), p: pick([0, 90], rnd) };
      case 'ripple': return { k, a: 0, f: int(1, 3, rnd), p: pick([0, 90, 180], rnd) };
      case 'petal': return { k, a: 0, n: clamp(order || int(3, 8, rnd), 2, 12), p: pick([0, 180], rnd) };
      case 'stretch': return { k, a: 0, d: pick([0, 45, 90], rnd) };
      default: return { k, a: 0 };
    }
  }

  // ---------------------------------------------------------------- formulas made from formulas
  // typical size of a field over its range: {mid, abs (median |F|), slope}
  function stat(f, P, d) {
    const v = [], g = [], N = 24, hx = (d.x[1] - d.x[0]) / 2, hy = (d.y[1] - d.y[0]) / 2, cx = (+d.x[0] + +d.x[1]) / 2, cy = (+d.y[0] + +d.y[1]) / 2, e = 1e-3;
    const at = (x, y) => call(f, [cx + hx * x, cy + hy * y, ...P]);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = -1 + 2 * (i + 0.5) / N, y = -1 + 2 * (j + 0.5) / N, a = at(x, y); if (!isFinite(a)) continue; v.push(a); const s = Math.hypot(at(x + e, y) - a, at(x, y + e) - a) / e; if (isFinite(s)) g.push(s); }
    if (v.length < 20) return null;
    v.sort((a, b) => a - b); g.sort((a, b) => a - b); const ab = v.map(Math.abs).sort((a, b) => a - b);
    return { lo: v[Math.floor(v.length * 0.05)], hi: v[Math.floor(v.length * 0.95)], abs: ab[ab.length >> 1] || 1, slope: g[g.length >> 1] || 1 };
  }
  // contour lines between low and high that leave about `lines` lines across the pendant
  const bandsFor = (q, lines) => clamp(Math.round(2 * lines * (q.hi - q.lo) / (2 * q.slope)) / 2, 1, 5);
  const NUMRHS = /^([\s\S]*)=\s*(-?\s*(?:\d+\.?\d*|\.\d+))\s*$/;
  // F of an x, y formula as text, sliders filled in
  function fieldText(st, sp, sub) {
    const e = sp.exprs[0], S = Object.assign(psub(st, sp), sub || {});
    return e.t === 'bin' && e.o === '-' && e.b.t === 'num' && e.b.v === 0 ? show(e.a, S, 0) : show(e, S, 0);
  }
  // any formula design as an x, y field in [-1,1]: x, y formulas as they are, height maps as contour lines, closed polar
  // curves as nested rings of the shape. null when it has no such form
  function asField(st, sp, rings) {
    if (!sp) return null;
    const d = domOf(st, sp);
    if (sp.kind === 'implicit' || sp.kind === 'surface') {
      const cx = (+d.x[0] + +d.x[1]) / 2, cy = (+d.y[0] + +d.y[1]) / 2, h = Math.max(d.x[1] - d.x[0], d.y[1] - d.y[0]) / 2;
      const lin = (v, c) => fmtN(h) + ' ' + v + (Math.abs(c) < 1e-6 ? '' : (c > 0 ? ' + ' : ' - ') + fmtN(Math.abs(c)));
      let s = Math.abs(h - 1) < 1e-6 && !cx && !cy ? fieldText(st, sp) : fieldText(st, sp, { x: lin('x', cx), y: lin('y', cy) });
      if (sp.kind === 'surface') { const q = stat(sp.funcs[0], pvals(st, sp), d); if (!q || q.hi - q.lo < 1e-6) return null; s = 'cos(' + fmtN(Math.min(rings || 3, bandsFor(q, 8)) * Math.PI / (q.hi - q.lo)) + ' (' + s + (q.lo > 0 ? ' - ' : ' + ') + fmtN(Math.abs(q.lo)) + '))'; }
      return s;
    }
    if (sp.kind === 'polar') {
      const P = pvals(st, sp); let mx = 0, mean = 0; const f = u => call(sp.funcs[0], [u, ...P]);
      for (let i = 0; i < 90; i++) { const u = -Math.PI + i / 90 * 2 * Math.PI, a = f(u), b = f(u + 2 * Math.PI); if (!isFinite(a) || Math.abs(a - b) > 1e-2 * (1 + Math.abs(a))) return null; mx = Math.max(mx, Math.abs(a)); mean += a / 90; }
      if (!(mx > 0)) return null;
      const amp = 0.34 / Math.max(mx - Math.abs(mean), 0.35 * mx), body = show(sp.exprs[0], Object.assign(psub(st, sp), { theta: 'atan2(y, x)' }), 0);
      return 'sin(' + fmtN((rings || 5) * Math.PI) + ' (sqrt(x^2 + y^2) - ' + fmtN(amp) + ' (' + body + ')))';
    }
    return null;
  }
  const U = { x: [-1, 1], y: [-1, 1] };
  // any curve as x(t), y(t) with t from 0 to 1, about 1 in size
  function asCurve(st, sp) {
    if (!sp || !['polar', 'parametric', 'explicit'].includes(sp.kind)) return null;
    const a = sp.axes[0], d = domOf(st, sp)[a].map(Number), S = psub(st, sp), P = pvals(st, sp);
    const u = Math.abs(d[0]) < 1e-9 ? fmtN(d[1]) + ' t' : fmtN(d[1] - d[0]) + ' t' + (d[0] < 0 ? ' - ' : ' + ') + fmtN(Math.abs(d[0]));
    S[a] = u; let L; try { L = C.sample(sp, st.params || {}, domOf(st, sp), 300).lines; } catch (e) { return null; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const l of L) for (const p of l) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const h = Math.max(x1 - x0, y1 - y0) / 2; if (!(h > 1e-9) || !isFinite(h)) return null;
    let X, Y;
    if (sp.kind === 'parametric') { X = show(sp.exprs[0], S, 2); Y = show(sp.exprs[1], S, 2); }
    else if (sp.kind === 'polar') { const r = show(sp.exprs[0], S, 2); X = r + '*cos(' + u + ')'; Y = r + '*sin(' + u + ')'; }
    else { X = '(' + u + ')'; Y = show(sp.exprs[0], S, 2); }
    return { X, Y, h, P, len: X.length + Y.length };
  }
  const reform = (st, kind, text, d, nm) => { const o = Object.assign({}, st, { text, params: {}, baked: null }); o.domain = Object.assign({}, st.domain, { [kind]: clone(d) }); return o; };
  const layerOf = (st, name) => {     // a design as a mix layer: its formula when that says it all, else its lines
    const sp = parseOf(st), plain = sp && sp.kind !== 'surface' && !MIX.has(st) && !mvs(st).length;
    if (plain) return MIX.newLayer(name || 'Layer', st.text, st.params, clone(domOf(st, sp)));
    let s = st; if (sp && sp.kind === 'surface') { const f = asField(st, sp); if (!f || f.length > MAXT) return null; s = reform(st, 'implicit', f + ' = 0', U); }
    const own = MIX.own(s);
    let b; try { b = MIX.bake(s, 700, 0.05); } catch (e) { return null; }
    const Ly = MIX.newLayer(name || 'Layer', '', {}, null, own ? b.lines : MIX.unit(b.lines).map(l => l.map(p => [rd(p[0]), rd(p[1])]))); let f = ''; try { f = MIX.formulaOf(st); } catch (e) {} Ly.form = f || null; return Ly;
  };
  const canMix = I => I.kind !== 'surface' && I.kind !== 'bad' && I.kind !== 'art';

  // ---------------------------------------------------------------- ops
  // each: g group, w(I, far, st) weight, mk(st, I, rnd, far, ctx) -> {set(st, s) -> st, note(st, s) } or null. fix: no strength to tune
  const up = (a, b, x) => clamp((x - a) / (b - a), 0, 1);          // 0 below a, 1 above b
  const OPS = {
    'nums.number': { g: 'nums', w: (I, f) => I.cont.length ? 3.2 - f : 0, mk(st, I, rnd, f) {
      const n = Math.min(I.cont.length, 1 + (rnd() < 0.25 + f * 0.5 ? 1 : 0) + (rnd() < f * 0.5 ? 1 : 0)), L = I.cont.slice(), ch = [];
      while (ch.length < n) ch.push(L.splice(Math.floor(rnd() * L.length), 1)[0]);
      const mag = ch.map(() => sgn(rnd) * lerp(0.08, 0.6, f) * (0.6 + 0.8 * rnd()));
      const val = (q, i, s) => { const m = mag[i] * s; if (Math.abs(q.v) < 0.05) return q.v + m; return q.v * (m > 0 ? 1 + m : 1 / (1 - m)); };
      return { set: (o, s) => setKnobs(o, ch.map((q, i) => [q, clamp(val(q, i, s), -400, 400)])), note: () => null, why: s => ch.map((q, i) => (q.p ? q.p + ' ' : '') + nice(q.v) + ' → ' + nice(val(q, i, s))).join(', ') };
    } },
    'nums.level': { g: 'nums', w: (I, f, st) => I.kind === 'implicit' && NUMRHS.test(st.text) && !/floor/.test(st.text) ? 1.3 : 0, mk(st, I, rnd, f) {
      const q = stat(I.sp.funcs[0], pvals(st, I.sp), domOf(st, I.sp)); if (!q) return null;
      const m = NUMRHS.exec(st.text), v0 = parseFloat(m[2].replace(/\s/g, '')), dir = sgn(rnd) * q.abs * lerp(0.15, 0.7, f), to = s => v0 + clamp(dir * s, -1.1 * q.abs, 1.1 * q.abs);
      // only the last number changes, so it can go with a change of other numbers
      return { late: true, set: (o, s) => { const k = NUMRHS.exec(o.text); return k ? Object.assign({}, o, { text: k[1] + '= ' + fmtN(to(s)) }) : o; }, note: () => v0 === 0 ? 'lines opened' : 'lines moved', why: s => (v0 === 0 ? 'crossings opened: level ' : 'lines shifted: level ') + nice(v0) + ' → ' + nice(to(s)) };
    } },
    'sym.count': { g: 'sym', fix: true, w: (I, f) => I.crit.some(q => q.v >= 1) ? 2.6 * up(0.28, 0.5, f) : 0, mk(st, I, rnd, f) {
      const c = I.crit.filter(q => q.v >= 1 && (q.ang || q.p || q.at.length > 1)); if (!c.length) return null; const q = pick(c, rnd), far = f > 0.7 ? 4 : f > 0.5 ? 2 : 1;
      for (let t = 0; t < 6; t++) {
        let d = int(1, far, rnd) * sgn(rnd); if (I.kind === 'parametric' && I.order > 1 && rnd() < 0.75) d = I.order * sgn(rnd);
        const v = q.v + d; if (v < (I.kind === 'polar' || q.v > 2 ? 2 : 1) || v > 16) continue; const o = setKnob(st, q, v); if (!holds(o, null, I.was)) continue;
        const word = I.kind === 'polar' && I.crit.length < 3 ? ' petals' : I.kind === 'implicit' ? ' arms' : ' loops', n = Number.isInteger(q.v) ? [q.v, v] : [nice(q.v), nice(v)];
        const pt = I.kind === 'polar' ? petals(o) : null, pw = I.kind === 'polar' ? petals(st) : null, more = v > q.v ? 'more' : 'fewer';
        return { set: o2 => setKnobs(o2, [[q, v]]), note: () => pt && pw && pt.n !== pw.n && pt.n > 1 && pt.n < 25 ? pt.n + ' petals' : I.kind === 'implicit' && q.ang && I.crit.length < 2 && Number.isInteger(v) ? v + ' arms' : I.kind === 'polar' ? null : more + (I.kind === 'implicit' ? (q.ang ? ' arms' : ' lines') : ' loops'), why: () => n[0] + ' → ' + n[1] + word };
      } return null;
    } },
    'sym.kaleido': { g: 'sym', fix: true, w: (I, f, st) => mvs(st).some(m => m.k === 'sym') || mvs(st).length > 3 ? 0 : 2.4 * up(0.5, 0.8, f) * (I.order > 2 ? 0.45 : 1.3), mk(st, I, rnd) {
      const n = pick([3, 4, 4, 5, 5, 6, 6, 6, 8], rnd), m = { k: 'sym', n, m: rnd() < 0.85 ? 1 : 0, a: int(0, 11, rnd) * 15 };
      return { set: o => addMove(o, m), note: () => n + (m.m ? ' mirror slices' : ' turned copies'), why: () => n + '-way ' + (m.m ? 'mirrors' : 'turns') + ' added' };
    } },
    'sym.wedge': { g: 'sym', w: (I, f, st) => mvs(st).some(m => m.k === 'sym') ? 2 : 0, mk(st, I, rnd, f) {      // slide the mirrored slice
      const d = sgn(rnd) * lerp(4, 40, f); return { set: (o, s) => Object.assign({}, o, { moves: mvs(o).map(m => m.k === 'sym' ? Object.assign({}, m, { a: rd((((+m.a || 0) + d * s) % 360 + 360) % 360, 2) }) : m) }), note: () => 'other slice', why: s => 'mirror slice turned ' + Math.round(d * s) + '°' };
    } },
    'sym.ways': { g: 'sym', fix: true, w: (I, f, st) => mvs(st).some(m => m.k === 'sym') ? 2 * up(0.35, 0.6, f) : 0, mk(st, I, rnd, f) {
      const n0 = symOf(st); if (f > 0.6 && rnd() < 0.3) return { set: o => Object.assign({}, o, { moves: mvs(o).filter(m => m.k !== 'sym') }), note: () => 'mirrors off' };
      const n = clamp(n0 + sgn(rnd) * int(1, f > 0.7 ? 3 : 1, rnd), 2, 12); if (n === n0) return null;
      return { set: o => Object.assign({}, o, { moves: mvs(o).map(m => m.k === 'sym' ? Object.assign({}, m, { n }) : m) }), note: () => n + ' mirror slices', why: () => n0 + ' → ' + n + ' mirrors' };
    } },
    'zoom.zoom': { g: 'zoom', w: I => ['implicit', 'surface', 'explicit'].includes(I.kind) ? 2 : 0, mk(st, I, rnd, f, ctx) {
      const z = (hint(ctx, 'zoom') || (rnd() < 0.62 ? -1 : 1)) * lerp(0.06, 0.6, f), d = domOf(st, I.sp);
      return { set: (o, s) => { const n = {}, k = Math.exp(clamp(z * s, -1.4, 0.8)); for (const a of Object.keys(d)) { const c = (+d[a][0] + +d[a][1]) / 2, h = (d[a][1] - d[a][0]) / 2 * k; n[a] = [rd(c - h), rd(c + h)]; } return setDom(o, I.kind, n); }, note: () => z < 0 ? 'zoomed in' : 'zoomed out', why: s => 'zoom ' + Math.round(100 / Math.exp(clamp(z * s, -1.4, 0.8))) + '%' };
    } },
    'zoom.shift': { g: 'zoom', w: (I, f, st, ctx) => (round(ctx) && !symOf(st) ? (f > 0.7 ? 0.4 : 0.12) : 1) * ((I.kind === 'implicit' || I.kind === 'surface') ? (mvs(st).some(m => m.k === 'sym') ? 1.6 : 0.35 + 0.4 * f) : 0), mk(st, I, rnd, f) {
      const a = rnd() * 2 * Math.PI, d0 = domOf(st, I.sp), k = lerp(0.04, 0.4, f), dx = Math.cos(a) * k * (d0.x[1] - d0.x[0]) / 2, dy = Math.sin(a) * k * (d0.y[1] - d0.y[0]) / 2;
      return { late: true, set: (o, s) => { const d = Object.assign({}, d0, (o.domain || {})[I.kind]); return setDom(o, I.kind, { x: d.x.map(v => rd(+v + dx * s)), y: d.y.map(v => rd(+v + dy * s)) }); }, note: () => 'slid over', why: () => 'pattern slid across' };
    } },
    'zoom.turn': { g: 'zoom', w: (I, f) => 0.7 - 0.6 * up(0.1, 0.5, f), mk(st, I, rnd, f) {
      const d = sgn(rnd) * lerp(3, 50, f) * (I.order > 4 ? 0.6 : 1); return { set: (o, s) => Object.assign({}, o, { rotate_deg: rd(((+o.rotate_deg || 0) + clamp(d * s, -90, 90) + 540) % 360 - 180, 1) }), note: s => Math.abs(d * s) < 25 ? 'turned a bit' : 'turned', why: s => 'turned ' + Math.round(clamp(d * s, -90, 90)) + '°' };
    } },
    'zoom.layer1': { g: 'zoom', w: (I, f, st) => MIX.has(st) && I.kind !== 'surface' ? 1 : 0, mk(st, I, rnd, f) {
      const z = sgn(rnd) * lerp(0.05, 0.5, f); return { set: (o, s) => Object.assign({}, o, { mix_zoom: rd(clamp((+o.mix_zoom || 100) * Math.exp(z * s), 30, 250), 1) }), note: () => z > 0 ? 'back bigger' : 'back smaller' };
    } },
    'form.wave': { g: 'form', w: (I, f) => ['polar', 'parametric', 'implicit', 'surface', 'explicit'].includes(I.kind) ? 2 * up(0.12, 0.45, f) : 0, mk(st, I, rnd, f, ctx) {      // one more wave in the formula
      const ro = round(ctx), od = I.order || ro, sp = I.sp, d = domOf(st, sp), P = pvals(st, sp); let m;
      const a0 = lerp(0.05, 0.4, f), kk = od > 1 && rnd() < (ro ? 0.95 : 0.75) ? od * pick([1, 2, 2, 3], rnd) : int(2, f > 0.6 ? 12 : 8, rnd), k = Math.min(kk, 18);
      if (I.kind === 'polar') {
        if (!(m = /^\s*r\s*=\s*([\s\S]+)$/.exec(st.text))) return null; let R = 0; for (let i = 0; i < 60; i++) { const v = Math.abs(call(sp.funcs[0], [+d.theta[0] + i / 60 * (d.theta[1] - d.theta[0]), ...P])); if (isFinite(v)) R = Math.max(R, v); }
        const fn = pick(['cos', 'cos', 'sin'], rnd); return { late: true, set: (o, s) => Object.assign({}, o, { text: o.text.replace(/\s+$/, '') + ' + ' + fmtN(a0 * R * s) + ' ' + fn + '(' + k + ' theta)' }), note: () => k + ' small waves', why: s => k + ' waves of ' + nice(a0 * R * s) + ' added' };
      }
      if (I.kind === 'parametric') {
        if (st.text.split(',').length !== 2 || !/^\s*x\s*=[^,]+,\s*y\s*=[^,]+$/.test(st.text)) return null; const L = C.sample(sp, st.params || {}, d, 200).lines; let R = 0; for (const l of L) for (const p of l) R = Math.max(R, Math.hypot(p[0], p[1]));
        const n = I.order > 1 ? 1 + I.order * pick([1, -1, 2, -2], rnd) : k * sgn(rnd), q = n < 0 ? ['- ', -n] : ['+ ', n];
        return { late: true, set: (o, s) => { const [x, y] = o.text.split(','), c = fmtN(a0 * 0.7 * R * s); return Object.assign({}, o, { text: x.trim() + ' + ' + c + ' cos(' + q[1] + ' t), ' + y.trim() + ' ' + q[0] + c + ' sin(' + q[1] + ' t)' }); }, note: () => 'small loops', why: () => Math.abs(n) + ' little loops added' };
      }
      if (I.kind === 'explicit') {
        const ax = sp.axes[0]; if (!/^\s*y\s*=/.test(st.text)) return null; const w = d[ax][1] - d[ax][0], ff = 2 * Math.PI * int(2, 6, rnd) / w, L = C.sample(sp, st.params || {}, d, 200).lines; let R = 0; for (const l of L) for (const p of l) R = Math.max(R, Math.abs(p[1]));
        return { late: true, set: (o, s) => Object.assign({}, o, { text: o.text + ' + ' + fmtN(a0 * R * s) + ' sin(' + fmtN(ff) + ' ' + ax + ')' }), note: () => 'small waves', why: () => 'one more wave added' };
      }
      const q = stat(sp.funcs[0], P, d); if (!q) return null; const h = (d.x[1] - d.x[0]) / 2, w = fmtN(Math.PI * pick([1, 1.5, 2, 2.5], rnd) / h);
      const term = pick(od > 2 || (I.kind === 'surface' && rnd() < 0.5) ? ['cos(' + w + ' sqrt(x^2 + y^2))', 'cos(' + (od || 6) + ' atan2(y, x))'] : ['cos(' + w + ' sqrt(x^2 + y^2))', 'cos(' + w + ' x) cos(' + w + ' y)', 'cos(' + w + ' x)', 'sin(' + w + ' (x + y))'], rnd), amp = q.abs * a0 * 2, sg = sgn(rnd) < 0 ? ' - ' : ' + ';
      const name = /sqrt/.test(term) ? 'ripples' : /atan2/.test(term) ? 'rays' : 'soft waves';
      if (I.kind === 'surface') return { late: true, set: (o, s) => Object.assign({}, o, { text: o.text + sg + fmtN(amp * s) + ' ' + term }), note: () => name, why: () => name + ' added' };
      return { late: true, set: (o, s) => { const i = o.text.indexOf('='); return Object.assign({}, o, { text: i < 0 ? o.text + sg + fmtN(amp * s) + ' ' + term : o.text.slice(0, i).trim() + sg + fmtN(amp * s) + ' ' + term + ' ' + o.text.slice(i) }); }, note: () => name, why: () => name + ' added' };
    } },
    'form.swap': { g: 'form', fix: true, w: (I, f, st) => I.sp && I.kind !== 'parametric' && /\b(sin|cos)\b/.test(st.text) ? 0.7 * up(0.45, 0.75, f) : 0, mk(st, I, rnd) {
      const L = []; st.text.replace(/\b(sin|cos)\b/g, (m, a, i) => { L.push([i, m]); return m; }); const [i, m] = pick(L, rnd), to = m === 'sin' ? 'cos' : 'sin', o0 = Object.assign({}, st, { text: st.text.slice(0, i) + to + st.text.slice(i + 3) });
      if (!holds(o0, null, I.was)) return null; return { first: true, set: o => Object.assign({}, o, { text: o0.text }), note: () => null, why: () => m + ' became ' + to };
    } },
    'form.bands': { g: 'form', solo: true, w: (I, f) => I.kind === 'implicit' ? 1.5 * up(0.6, 0.85, f) : I.kind === 'surface' ? 2 * up(0.5, 0.75, f) : 0, mk(st, I, rnd) {      // several contour lines in place of one
      const d = domOf(st, I.sp), q = stat(I.sp.funcs[0], pvals(st, I.sp), d); if (!q) return null; const n = bandsFor(q, pick([5, 6, 7, 8], rnd)), F = fieldText(st, I.sp); if (F.length > 400) return null;
      const k = n * Math.PI / Math.max(1e-6, q.hi - q.lo), ph = rnd() < 0.5 ? 0 : 0.5;
      return { first: true, set: o => reform(o, 'implicit', 'sin(' + fmtN(k) + ' (' + F + ')' + (ph ? ' + 0.8' : '') + ') = 0', d), note: () => 'contour lines' };
    } },
    'form.rings': { g: 'form', solo: true, w: (I, f) => I.kind === 'polar' ? 2.2 * up(0.6, 0.9, f) : 0, mk(st, I, rnd) {      // nested rings of the same shape
      const n = pick([3, 4, 4, 5], rnd), F = asField(st, I.sp, n); if (!F || F.length > MAXT - 8) return null; return { first: true, set: o => reform(o, 'implicit', F + ' = 0', U), note: () => 'nested shapes' };
    } },
    'form.sum': { g: 'form', solo: true, w: (I, f) => I.kind === 'implicit' ? 1.6 * up(0.45, 0.8, f) : 0, mk(st, I, rnd, f, ctx) {      // melted with another x, y design
      const r = newBase(ctx, ['implicit']); if (!r) return null; const sb = C.parse(r.text), rs = { text: r.text, params: r.params, domain: r.domain ? { implicit: r.domain } : {} };
      const m = melt(st, I.sp, rs, sb); if (!m) return null; const t0 = lerp(0.2, 0.6, f); return { first: true, set: (o, s) => m(o, clamp(t0 * s, 0.03, 0.8)), note: () => 'melted with new' };
    } },
    'form.new': { g: 'form', solo: true, fix: true, base: true, w: (I, f) => I.kind === 'baked' || I.kind === 'art' ? 0 : 4.5 * up(0.72, 1, f), mk(st, I, rnd, f, ctx) {
      const r = newBase(ctx, I.kind === 'surface' ? ['surface', 'implicit'] : ['polar', 'parametric', 'implicit', 'implicit', 'explicit']); if (!r) return null;
      const k = C.parse(r.text).kind; return { first: true, set: o => { let n = Object.assign({}, o, { text: r.text, params: clone(r.params || {}) }); if (r.domain) n = setDom(n, k, clone(r.domain)); else if (n.domain && n.domain[k]) { n.domain = Object.assign({}, n.domain); delete n.domain[k]; }
        if (k === 'explicit' && !mvs(n).some(m => m.k === 'sym') && !has(ctx, 'sym')) n = addMove(n, { k: 'sym', n: 6, m: 1, a: 0 }); return n; }, note: () => 'new shape', why: () => 'new base formula' };
    } },
    'extras.ring': { g: 'extras', fix: true, w: (I, f, st) => mvs(st).some(m => m.k === 'ring') ? 0.8 * up(0.3, 0.5, f) : mvs(st).length > 3 ? 0 : 1.1 * up(0.3, 0.55, f), mk(st, I, rnd, f) {
      const i = mvs(st).findIndex(m => m.k === 'ring'); if (i >= 0) return rnd() < 0.5 ? { set: o => Object.assign({}, o, { moves: mvs(o).filter(m => m.k !== 'ring') }), note: () => 'no ring' } : { set: o => Object.assign({}, o, { moves: mvs(o).map(m => m.k === 'ring' ? Object.assign({}, m, { n: m.n >= 3 ? 1 : m.n + 1 }) : m) }), note: () => mvs(st)[i].n >= 3 ? 'one ring' : mvs(st)[i].n + 1 === 2 ? 'two rings' : 'three rings' };
      const m = { k: 'ring', n: rnd() < 0.65 ? 1 : 2, r: pick([0.97, 0.97, 0.9], rnd), g: pick([0.13, 0.16], rnd) }; return { set: o => addMove(o, m), note: () => m.n > 1 ? 'two rings' : 'ring round it' };
    } },
    'extras.echo': { g: 'extras', fix: true, w: (I, f, st) => mvs(st).some(m => m.k === 'echo') ? 0.7 * up(0.3, 0.5, f) : mvs(st).length > 3 || !['polar', 'parametric'].includes(I.kind) ? 0 : 0.75 * up(0.5, 0.8, f), mk(st, I, rnd, f) {
      const e = mvs(st).find(m => m.k === 'echo'); if (e) return { set: o => Object.assign({}, o, { moves: mvs(o).filter(m => m.k !== 'echo') }), note: () => 'no copies inside' };
      const m = { k: 'echo', n: int(2, 3, rnd), s: pick([0.5, 0.55, 0.6, 0.66], rnd), a: I.order > 1 && rnd() < 0.6 ? rd(180 / I.order, 1) : pick([0, 0, 15, 30], rnd) }; return { set: o => addMove(o, m), note: () => 'copies inside', why: () => (m.n - 1) + ' smaller inside, each ' + Math.round(m.s * 100) + '%' };
    } },
    'extras.middle': { g: 'extras', w: (I, f, st) => canMix(I) && (st.layers || []).length < 1 ? 1.3 * up(0.55, 0.85, f) : 0, mk(st, I, rnd, f, ctx) {
      const r = newBase(ctx, ['polar', 'polar', 'parametric', 'implicit']); if (!r) return null; const Ly = MIX.newLayer('Middle', r.text, r.params, r.domain); const fills = C.parse(r.text).kind === 'implicit', z0 = int(28, 42, rnd);
      return { set: (o, s) => { const L = clone(Ly); L.size = Math.round(clamp(z0 * Math.sqrt(s), 24, 60)); L.zoom = fills ? Math.max(72, L.size) : Math.round(L.size * 0.8); return Object.assign({}, o, { layers: (o.layers || []).concat([L]) }); }, note: () => 'new middle' };
    } },
    'extras.layer': { g: 'extras', w: (I, f, st) => MIX.has(st) && I.kind !== 'surface' ? 2.2 : 0, mk(st, I, rnd, f) {
      const i = Math.floor(rnd() * st.layers.length), L0 = st.layers[i], ops = L0.win === 'all' ? ['zoom', 'turn', 'num'] : L0.win === 'fade' ? ['soft', 'zoom', 'turn', 'num'] : ['size', 'zoom', 'turn', 'num', 'place'];
      if (f > 0.55) ops.push('off'); const what = pick(ops, rnd), g = sgn(rnd), m = lerp(0.07, 0.5, f), a = rnd() * 2 * Math.PI, N = L0.lines ? [] : scan(L0.text || '').filter(q => !q.ang && !(Number.isInteger(q.v) && /theta|\bt\b/.test(L0.text))), q = N.length ? pick(N, rnd) : null;
      if (what === 'num' && !q) return null; const lay = fn => (o, s) => Object.assign({}, o, { layers: o.layers.map((L, j) => j === i ? fn(Object.assign({}, L), s) : L) });
      switch (what) {
        case 'off': return { set: o => Object.assign({}, o, { layers: o.layers.filter((_, j) => j !== i) }), note: () => 'front piece off' };
        case 'num': return { set: lay((L, s) => { L.text = put(L0.text, [{ i: q.i, n: q.n, v: q.v * Math.exp(g * m * s) }]); return L; }), note: () => 'front changed' };
        case 'turn': return { set: lay((L, s) => { L.turn = rd(((+L.turn || 0) + g * m * 90 * s + 540) % 360 - 180, 1); return L; }), note: () => 'front turned' };
        case 'place': return { set: lay((L, s) => { L.x = rd(clamp((+L.x || 0) + Math.cos(a) * m * 60 * s, -80, 80), 1); L.y = rd(clamp((+L.y || 0) + Math.sin(a) * m * 60 * s, -80, 80), 1); return L; }), note: () => 'front moved' };
        default: { const R = { soft: [5, 100, 50], size: [12, 90, 35], zoom: [15, 250, 60] }[what]; return { set: lay((L, s) => { L[what] = rd(clamp((+L[what] || R[2]) * Math.exp(g * m * s), R[0], R[1]), 1); return L; }), note: () => what === 'soft' ? 'softer fade' : (what === 'size' ? 'middle ' : 'front ') + (g > 0 ? 'bigger' : 'smaller') }; }
      }
    } },
    'line.width': { g: 'line', side: true, w: () => 0.5, mk(st, I, rnd, f) {
      const v = +st.line_mm || 0.8, dir = v > 1.3 ? -1 : v < 0.72 ? 1 : sgn(rnd), d = dir * lerp(0.1, 0.4, f) * (0.7 + 0.6 * rnd()), to = s => rd(clamp(v + d * s, 0.6, 1.6), 2); return { set: (o, s) => Object.assign({}, o, { line_mm: to(s) }), note: () => d > 0 ? 'thicker lines' : 'finer lines', why: s => 'lines ' + v + ' → ' + to(s) + ' mm' };
    } },
    'line.style': { g: 'line', side: true, fix: true, w: (I, f) => 0.3 * up(0.7, 0.9, f), mk: st => { const c = st.style === 'carved'; return { set: o => Object.assign({}, o, { style: c ? 'raised' : 'carved' }), note: () => c ? 'raised lines' : 'carved lines' }; } },
    'outline.ear': { g: 'outline', side: true, fix: true, w: (I, f, st, ctx) => st.ptype === 'ear6' && ctx.ears && ctx.ears.length > 1 ? 0.8 * up(0.3, 0.6, f) : 0, mk(st, I, rnd, f, ctx) {
      const L = ctx.ears.map(e => typeof e === 'string' ? e : e.name).filter(n => n && n !== st.ear); if (!L.length) return null; const n = pick(L, rnd); return { set: o => Object.assign({}, o, { ear: n }), note: () => n + ' outline' };
    } },
    // the next ones only play when the kids must lean one way (ctx.lean)
    'line.lean': { g: 'line', lean: true, w: (I, f, st, ctx) => { const h = hint(ctx, 'line'), v = +st.line_mm || 0.8; return h && I.kind !== 'surface' && (h > 0 ? v < 1.55 : v > 0.63) ? 9 : 0; }, mk(st, I, rnd, f, ctx) {
      const h = hint(ctx, 'line'), v = +st.line_mm || 0.8, room = h > 0 ? 1.6 - v : v - 0.6, to = rd(v + h * clamp(room * lerp(0.15, 0.9, f) * (0.6 + 0.8 * rnd()), Math.min(room, 0.04), room), 2); return { set: o => Object.assign({}, o, { line_mm: to }), note: () => h > 0 ? 'bolder' : 'finer', why: () => 'lines ' + v + ' → ' + to + ' mm' };
    } },
    'sym.step': { g: 'sym', lean: true, fix: true, w: (I, f, st, ctx) => hint(ctx, 'sym') && (I.crit.some(q => q.v >= 1) || symOf(st) || mvs(st).some(m => m.k === 'petal')) ? 3 : 0, mk(st, I, rnd, f, ctx) {      // more or fewer of what repeats
      const h = hint(ctx, 'sym'), top = 1 + Math.round(f * 3), L = I.crit.filter(q => q.v >= 1 && (q.ang || q.p || q.at.length > 1)); if (symOf(st)) L.push('sym', 'sym'); if (mvs(st).some(m => m.k === 'petal')) L.push('petal');
      const what = L.length ? pick(L, rnd) : null; if (!what) return null; const word = h > 0 ? 'more ' : 'fewer ';
      if (typeof what === 'string') { const m0 = mvs(st).find(m => m.k === what), n = clamp((+m0.n || 5) + h * int(1, top, rnd), 2, 12); if (n === +m0.n) return null; return { set: o => Object.assign({}, o, { moves: mvs(o).map(m => m.k === what ? Object.assign({}, m, { n }) : m) }), note: () => what === 'sym' ? n + ' mirror slices' : n + ' lobes', why: () => m0.n + ' → ' + n + (what === 'sym' ? ' mirrors' : ' lobes') }; }
      for (let t = 0; t < 6; t++) { const d = h * (I.kind === 'parametric' && I.order > 1 && t < 3 ? I.order : int(1, top, rnd)), v = q => q.v + d, o = setKnob(st, what, v(what)); if (v(what) < 1 || v(what) > 18 || !holds(o, null, I.was)) continue;
        const a = petals(st, I.sp), b = petals(o); if (a && b && (b.n - a.n) * h < 0) continue; return { set: o2 => setKnobs(o2, [[what, v(what)]]), note: () => a && b && b.n !== a.n && b.n > 1 && b.n < 40 ? b.n + ' petals' : word + (I.kind === 'implicit' ? (what.ang ? 'arms' : 'lines') : I.kind === 'polar' ? 'turns' : I.kind === 'surface' ? 'bumps' : 'loops'), why: () => nice(what.v) + ' → ' + nice(v(what)) }; }
      return null;
    } },
    'sym.off': { g: 'sym', lean: true, fix: true, w: (I, f, st, ctx) => hint(ctx, 'sym') < 0 && symOf(st) ? 1.2 * up(0.3, 0.6, f) : 0, mk: () => ({ set: o => Object.assign({}, o, { moves: mvs(o).filter(m => m.k !== 'sym') }), note: () => 'mirrors off' }) },
    'sym.even': { g: 'sym', lean: true, fix: true, w: (I, f, st, ctx) => (ctx.lean === 'even' || ctx.lean === 'more') && !symOf(st) && mvs(st).length < 4 ? 4 : 0, mk(st, I, rnd, f, ctx) {      // copies made round the middle, near what repeats already
      const g = ctx.g0, n0 = g && g.rot > 0.4 && g.n > 1 ? g.n : 0, n = n0 && ctx.lean === 'even' && rnd() < 0.5 ? n0 : pick(ctx.lean === 'more' ? [3, 4, 5, 6, 8, 10].filter(q => q > n0 || q > 8) : [2, 3, 4, 5, 6, 8], rnd), a = g && rnd() < 0.6 ? Math.round((((g.axis || 0) - (+st.rotate_deg || 0) + (rnd() < 0.5 ? 90 / n : 0)) % 360 + 540) % 360 - 180) : int(0, 11, rnd) * 15, m = { k: 'sym', n, m: 1, a };
      return { set: o => addMove(o, m), note: () => n + ' mirror slices', why: () => n + ' mirror slices added' };
    } },
    'flow.calm': { g: 'flow', lean: true, w: (I, f, st, ctx) => (ctx.lean === 'even' || ctx.lean === 'calmer') && mvs(st).some(m => AMP[m.k]) ? 3 : 0, mk(st, I, rnd) {      // some of the bends let go
      const L = mvs(st).filter(m => AMP[m.k]), m0 = pick(L, rnd), to = s => +m0.a * clamp(1 - 0.5 * s, 0, 1); return { set: (o, s) => Object.assign({}, o, { moves: mvs(o).map(m => m.k === m0.k ? Object.assign({}, m, { a: rd(to(s)) }) : m).filter(m => m.k !== m0.k || +m.a) }), note: s => to(s) ? (m0.k === 'petal' ? 'softer lobes' : 'less ' + WORD[m0.k]) : 'no ' + WORD[m0.k], why: s => WORD[m0.k] + ' ' + nice(+m0.a) + ' → ' + nice(to(s)) };
    } },
    'extras.less': { g: 'extras', lean: true, fix: true, w: (I, f, st, ctx) => (ctx.lean === 'calmer' || ctx.lean === 'fewer') && (mvs(st).some(m => m.k === 'echo' || m.k === 'ring') || (st.layers || []).length) ? 1.6 : 0, mk(st, I, rnd) {
      const L = mvs(st).filter(m => m.k === 'echo' || m.k === 'ring').map(m => m.k); if ((st.layers || []).length) L.push('top'); const k = pick(L, rnd); return { set: o => k === 'top' ? Object.assign({}, o, { layers: o.layers.slice(0, -1) }) : Object.assign({}, o, { moves: mvs(o).filter(m => m.k !== k) }), note: () => k === 'top' ? 'front piece off' : k === 'echo' ? 'no copies inside' : 'no ring' };
    } },
    'form.tip': { g: 'form', lean: true, w: (I, f, st, ctx) => (ctx.lean === 'rounder' || ctx.lean === 'spikier') && I.sp && st.text.length < 300 && /\b(sin|cos)\s*\(/.test(st.text) ? 5 : 0, mk(st, I, rnd, f, ctx) {      // waves with pointed tops, or with flat round ones
      const T0 = [], re = /\b(sin|cos)\s*\(/g; let m; while ((m = re.exec(st.text))) { let d = 1, j = re.lastIndex; for (; j < st.text.length && d; j++) d += st.text[j] === '(' ? 1 : st.text[j] === ')' ? -1 : 0; T0.push([m.index, j]); }
      const L = T0.filter(([a, b], i) => !T0.some(([c, d], j) => j !== i && c < a && d >= b)); if (!L.length) return null; const on = rnd() < 0.55 ? L : L.filter(() => rnd() < 0.5), use = on.length ? on : [pick(L, rnd)], sp = ctx.lean === 'spikier', gap = rnd() < 0.5 ? 1 : 0.6;
      const wrap1 = (t, s) => { if (sp) { const k = rd(clamp(1 - Math.exp(-1.6 * gap * s * lerp(0.6, 2.2, f)), 0.05, 0.999), 3); return fmtN(1 / Math.asin(k)) + ' asin(' + fmtN(k) + ' ' + t + ')'; } const k = rd(clamp(2.2 * gap * s * lerp(0.4, 1.6, f), 0.05, 6), 3); return fmtN(1 / Math.atan(k)) + ' atan(' + fmtN(k) + ' ' + t + ')'; };
      const at = s => { let x = st.text; for (const [a, b] of use.slice().reverse()) { const l = x.slice(0, a), z = /[\w.)]\s*$/.test(l) ? '' : ''; x = l + z + '(' + wrap1(x.slice(a, b), s) + ')' + x.slice(b); } return x; }; if (at(1).length > MAXT) return null;
      return { first: true, set: (o, s) => Object.assign({}, o, { text: at(s) }), note: () => sp ? 'pointier' : 'softer curves', why: () => sp ? 'waves made pointed' : 'waves made rounder' };
    } },
  };
  // flow moves: one op to add each kind, one to change it when it is there
  for (const k of Object.keys(AMP)) {
    const base = { twist: 1.2, swirl: 1, bulge: 0.8, wave: 0.8, ripple: 0.7, petal: 0.9, stretch: 0.5 }[k];
    OPS['flow.' + k] = { g: 'flow', w: (I, f, st, ctx) => mvs(st).some(m => m.k === k) ? 1.8 * base : (k === 'wave' || k === 'stretch') && round(ctx) && !symOf(st) ? (f > 0.7 ? 0.35 : f >= 0.35 ? 0.2 : 0.06) * base : (k === 'wave' || k === 'stretch') && I.order > 2 && I.kind !== 'implicit' && !symOf(st) ? 0.3 * base : mvs(st).length > 3 ? 0 : base * lerp(0.55, 1.15, f), mk(st, I, rnd, f, ctx) {
      const i = mvs(st).findIndex(m => m.k === k), A = lerp(AMP[k][0], AMP[k][1], f) * (0.7 + 0.6 * rnd());
      if (i >= 0) { const m0 = mvs(st)[i], v0 = +m0.a || 0, more = Math.abs(v0) > 0.8 * LIM[k] ? -1 : hint(ctx, 'flow') || sgn(rnd), dir = more * (v0 < 0 ? -1 : 1);
        return { set: (o, s) => Object.assign({}, o, { moves: mvs(o).map(m => m.k === k ? amt(m0, v0 + dir * A * s) : m) }), note: () => k === 'bulge' ? (dir > 0 ? 'bigger middle' : 'smaller middle') : k === 'petal' ? (more > 0 ? 'deeper lobes' : 'softer lobes') : (more > 0 ? 'more ' : 'less ') + WORD[k], why: s => WORD[k] + ' ' + nice(v0) + ' → ' + nice(v0 + dir * A * s) }; }
      const ro = round(ctx), m = fresh(k, ro || I.order, rnd), dir = POS[k] ? 1 : k === 'bulge' ? (rnd() < 0.65 ? 1 : -1) : sgn(rnd); if (f > 0.65 && (k === 'wave' || k === 'ripple')) m.f = int(1, 4, rnd);
      // a wave or a stretch would lame a round flower: often do it to one petal and copy that round
      const g = ctx && ctx.g0, fold = ro && (k === 'wave' || k === 'stretch') && f >= 0.35 && mvs(st).length < 3 && !symOf(st) && !st.mirror && !has(ctx, 'sym') && g.balance > 0.85 && rnd() < 0.8 ? { k: 'sym', n: ro, m: 1, a: Math.round((((g.axis || 0) - (+st.rotate_deg || 0) + 90 / ro) % 360 + 540) % 360 - 180) } : null;
      return { set: (o, s) => { const n = addMove(o, amt(m, dir * A * s)); return fold ? addMove(n, fold) : n; }, note: () => (f < 0.25 && k !== 'bulge' ? 'a bit ' : '') + ADDED[k][dir > 0 ? 0 : 1], why: s => WORD[k] + ' ' + nice(dir * A * s) + ' added' + (fold ? ', ' + ro + ' mirror slices' : '') };
    } };
  }
  // ---------------------------------------------------------------- leaning: all kids go one way from the parent
  // t: how fitting each op is (a whole group when only the group is named), d: which way it should go, m: what is measured
  // on the picture and the way it must move. Ops that are not named only come along as a second, smaller change
  const LEAN = {
    calmer: { name: 'Calmer', m: 'busy', up: -1, d: { zoom: -1, sym: -1, flow: -1 }, t: { 'zoom.zoom': 3, 'sym.step': 2, 'sym.off': 1, 'extras.less': 2, 'flow.calm': 1, 'flow.stretch': 1.2, 'flow.bulge': 1, 'flow.petal': 0.7, 'nums.number': 1.8, 'nums.level': 0.8, 'extras.layer': 0.4, 'sym.wedge': 0.6 } },
    busier: { name: 'Busier', m: 'busy', up: 1, d: { zoom: 1, sym: 1, flow: 1 }, t: { 'zoom.zoom': 2.5, 'sym.step': 2, 'sym.kaleido': 1, 'form.wave': 1.4, 'form.bands': 1, 'form.rings': 1, 'flow.twist': 1, 'flow.swirl': 1.2, 'flow.wave': 1, 'flow.ripple': 1, 'flow.petal': 0.6, 'extras.ring': 0.8, 'extras.echo': 1, 'extras.middle': 0.7, 'nums.number': 0.6 } },
    bolder: { name: 'Bolder', m: 'line', up: 1, d: { line: 1, zoom: -1, sym: -1, flow: -1 }, t: { 'line.lean': 3, 'zoom.zoom': 3, 'sym.step': 1.5, 'nums.number': 1, 'flow.bulge': 1, 'flow.stretch': 1 } },
    finer: { name: 'Finer', m: 'line', up: -1, d: { line: -1, zoom: 1, sym: 1, flow: 1 }, t: { 'line.lean': 3, 'zoom.zoom': 3, 'sym.step': 1.5, 'nums.number': 1, 'form.wave': 1, 'flow.swirl': 1, 'flow.wave': 1 } },
    rounder: { name: 'Rounder', m: 'sharp', up: -1, d: { flow: -1, zoom: -1 }, t: { 'form.tip': 1.2, 'nums.level': 2, 'nums.number': 1.2, 'flow.bulge': 1, 'flow.stretch': 0.6, 'flow.swirl': 0.8, 'flow.ripple': 0.8, 'flow.petal': 1, 'flow.wave': 0.7, 'zoom.zoom': 1, 'sym.off': 1, 'sym.wedge': 1 } },
    spikier: { name: 'Spikier', m: 'sharp', up: 1, d: { flow: 1, zoom: 1, sym: 1 }, t: { 'form.tip': 1.6, 'nums.number': 1, 'sym.kaleido': 1.2, 'sym.step': 0.8, 'flow.petal': 1.4, 'flow.bulge': 1, 'flow.stretch': 0.6, 'flow.ripple': 0.6, 'nums.level': 0.6, 'zoom.zoom': 1, 'sym.wedge': 1 } },
    even: { name: 'More even', m: 'even', up: 1, d: { flow: -1 }, t: { 'sym.even': 1.5, 'flow.calm': 1, 'sym.ways': 1, 'sym.wedge': 0.8, 'nums.number': 0.8, 'zoom.shift': 0.5, 'flow.petal': 0.5, 'flow.bulge': 0.5, 'extras.ring': 0.5 } },
    flow: { name: 'More flow', m: 'flow', up: 1, d: { flow: 1 }, t: { 'flow.twist': 2.4, 'flow.swirl': 2.4, 'flow.wave': 1.6, 'flow.ripple': 1 } },
    more: { name: 'More petals', m: 'count', up: 1, d: { sym: 1, zoom: 1, flow: 1 }, t: { 'sym.step': 4, 'sym.kaleido': 1.5, 'sym.even': 1, 'zoom.zoom': 2, 'extras.echo': 1, 'form.rings': 0.6, 'flow.swirl': 0.3 } },
    fewer: { name: 'Fewer petals', m: 'count', up: -1, d: { sym: -1, zoom: -1, flow: -1 }, t: { 'sym.step': 4, 'sym.off': 1.5, 'extras.less': 2, 'zoom.zoom': 2.5, 'flow.bulge': 0.4, 'nums.level': 0.5, 'nums.number': 0.4, 'sym.wedge': 1, 'flow.stretch': 0.5 } },
  };
  const LEANS = Object.keys(LEAN).map(k => ({ k, name: LEAN[k].name }));
  const hint = (ctx, g) => { const L = ctx && LEAN[ctx.lean]; return (L && L.d[g]) || 0; };
  // how much edge there is, and how many separate shapes the lines close in (or bumps and dips, on a soft one)
  function eye(pic) {
    if (!pic || !pic.rel) return null; if (pic.eye) return pic.eye; const { w, rel, art, soft } = pic, N = w * w, M = new Uint8Array(N); let e = 0, a = 0;
    for (let k = w; k < N; k++) { if (!art[k]) continue; a++; if (art[k - 1]) e += Math.abs(rel[k] - rel[k - 1]); if (art[k - w]) e += Math.abs(rel[k] - rel[k - w]); M[k] = soft ? (rel[k] > 0.62 ? 2 : rel[k] < 0.38 ? 1 : 0) : (pic.carved ? rel[k] > 0.6 : rel[k] < 0.4) ? 1 : 0; }
    let n = 0; const F = []; for (let k0 = 0; k0 < N; k0++) { const v = M[k0]; if (!v) continue; let c = 0; F.push(k0); M[k0] = 0; while (F.length) { const k = F.pop(); c++; for (const q of [k - 1, k + 1, k - w, k + w]) if (M[q] === v) { M[q] = 0; F.push(q); } } if (c > 5) n++; }
    return (pic.eye = { busy: e / (a || 1), cells: n });
  }
  // share of a line's turning that is done in sharp corners, in steps of about 1/22 of the design
  function sharp(st) {
    let o = st, L; const sp = parseOf(st); try { if (sp && sp.kind === 'surface') { const d = domOf(st, sp), q = stat(sp.funcs[0], pvals(st, sp), d); o = reform(st, 'implicit', fieldText(st, sp) + ' = ' + fmtN(q.lo + 0.7 * (q.hi - q.lo)), d); } L = MIX.sample(o, 420, { grid: 48 }).lines; } catch (e) { return NaN; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const l of L) for (const p of l) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } const h = Math.max(x1 - x0, y1 - y0) / 44; if (!(h > 0)) return NaN; let all = 0, hard = 0;
    for (const l of L) { let px = NaN, py = 0, a0 = NaN; for (const p of l) { if (px !== px) { px = p[0]; py = p[1]; continue; } const dx = p[0] - px, dy = p[1] - py, r = Math.hypot(dx, dy); if (r < h) continue; const a = Math.atan2(dy, dx); if (a0 === a0) { let t = Math.abs(a - a0); if (t > Math.PI) t = 2 * Math.PI - t; all += t; hard += t * up(0.2, 1, t); } a0 = a; px = p[0]; py = p[1]; } }
    return hard / (all + 0.8);
  }
  const bend = st => mvs(st).reduce((a, m) => a + (['twist', 'swirl', 'wave', 'ripple'].includes(m.k) ? Math.abs(+m.a || 0) / AMP[m.k][1] : 0), 0);
  // how long the lines are, in the circle round the design (a small picture can not tell once lines sit close)
  function run(st) {
    let L; try { L = MIX.sample(st, 420, { grid: 48 }).lines; } catch (e) { return NaN; } let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const l of L) for (const p of l) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const h = Math.max(x1 - x0, y1 - y0) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let s = 0; if (!(h > 0)) return NaN; for (const l of L) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (Math.hypot(b[0] - cx, b[1] - cy) <= h * 1.02) s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s / h;
  }
  // the one number a lean looks at. NaN when it can not be told
  function gauge(lean, st, pic) {
    const L = LEAN[lean], e = eye(pic); if (!L) return NaN;
    switch (L.m) {
      case 'busy': return e ? pic.soft ? Math.log(e.busy + 1e-4) : (Math.log(e.busy + 1e-4) + Math.log(run(st) + 1e-4)) / 2 : NaN;      // what the eye sees, and what is really there
      case 'line': return NaN;      // see leanOk: it depends on what the parent has room for
      case 'sharp': return sharp(st);
      case 'even': { const g = pic && pic.gr; return g ? 0.5 * g.sym + 0.25 * (g.rot + g.mir) : NaN; }
      case 'flow': return bend(st);
      default: return e ? e.cells : NaN;      // see leanMiss: a known count goes first
    }
  }
  // what is known to repeat: petals or waves of the formula, mirror slices, copies inside, lobes
  function reps(st) {
    const I = info(st), n = k => { const m = mvs(st).find(q => q.k === k); return m ? +m.n || 1 : 0; }; let b = 0;
    if (I.kind === 'polar') { const p = petals(st, I.sp); b = p && p.n > 1 && p.n < 40 ? p.n : 0; }
    else if (I.kind === 'explicit') { const d = domOf(st, I.sp)[I.sp.axes[0]].map(Number), P = pvals(st, I.sp); let y1 = NaN, up0 = 0; for (let i = 0; i <= 240; i++) { const y = call(I.sp.funcs[0], [d[0] + (d[1] - d[0]) * i / 240, ...P]), u = Math.sign(y - y1); if (u) { if (up0 && u !== up0) b++; up0 = u; } y1 = y; } }
    else b = I.crit.reduce((a, q) => a + Math.abs(q.v), 0);
    return [b, n('sym') || 1, n('echo') || 1, n('petal'), I.kind === 'implicit' || I.kind === 'surface' ? (d => d.x[1] - d.x[0])(domOf(st, I.sp)) : 0];
  }
  // does b go the way of the lean from a? By how much it is short: 0 = yes
  function leanMiss(lean, a, pa, b, pb, f, ga) {
    const L = LEAN[lean]; let up1 = L.up, x, y, need;
    if (L.m === 'line') { const v = +a.line_mm || 0.8, w = +b.line_mm || 0.8, soft = pa && pa.soft; if (!soft && Math.abs(w - v) > 0.015) return (w - v) * up1 > 0 ? 0 : 1; if (!soft && !(up1 > 0 ? v >= 1.55 : v <= 0.63)) return 1; const p = eye(pa), q = eye(pb); if (!p || !q) return 0; x = Math.log(p.busy + 1e-4); y = Math.log(q.busy + 1e-4); up1 = -up1; need = 0.03; }      // no room left, or a soft surface: wider or closer ridges
    else { x = ga; y = gauge(lean, b, pb); if (x !== x || y !== y) return 0; need = { busy: lerp(0.02, 0.07, f), sharp: lerp(0.005, 0.025, f), even: lerp(0.01, 0.05, f), flow: 0.03, count: Math.max(1, x * 0.05) }[L.m]; if (L.m === 'even') { if (y >= 0.95) return 0; } }
    if (L.m === 'count') { const A = reps(a), B = reps(b), same = skel(a.text) === skel(b.text) || parseOf(b) && ['polar', 'explicit'].includes(parseOf(b).kind); let u = 0, d = 0; A.forEach((v, i) => { if (i === 0 && (!same || !v || !B[0])) return; if (i === 4 && (!same || !(x > 4) || Math.abs(B[i] / v - 1) < 0.03)) return;      // an all-over pattern shows more of itself in a wider view
      if ((B[i] - v) * up1 > 0) u++; else if (B[i] !== v) d++; }); if (d) return 1; if (u) return A[4] !== B[4] && (y - x) * up1 < -0.2 * x - 1 ? 0.5 : 0; if (x < 2) { x = Math.log(eye(pa).busy + 1e-4); y = Math.log(eye(pb).busy + 1e-4); need = 0.03; } }
    if (lean === 'rounder' && y <= 0.05) return 0;      // hardly a corner left
    const z = (y - x) * up1; return z >= need ? 0 : clamp((need - z) / need, 0.2, 1);
  }
  // for the caller: is b, seen as pb, really calmer (busier, ...) than a?
  const leans = (lean, a, pa, b, pb) => leanMiss(lean, a, pa, b, pb, 0, LEAN[lean].m === 'line' ? 0 : gauge(lean, a, pa)) === 0;
  const FLIP = ['nums.number', 'nums.level', 'zoom.shift', 'zoom.turn', 'sym.wedge'];      // the other way round is as good, and the words stay true
  const has = (ctx, g) => { const k = ctx && ctx.keep; return !k ? false : k.has ? k.has(g) : k.includes(g); };
  function newBase(ctx, kinds) {
    const R = (ctx && ctx.randomFormula) || (G.MouldRandom && G.MouldRandom.randomFormula); if (!R) return null; const want = pick(kinds, ctx.rnd || Math.random);
    for (let t = 0; t < 40; t++) { let r; try { r = R(); const k = C.parse(r.text).kind; if (k !== want || r.text.length > 300) continue; } catch (e) { continue; } return r; } return null;
  }
  // two x, y fields melted into one formula: (state, share of b) -> state. null when the text would be too long
  function melt(a, sa, b, sb) {
    const da = domOf(a, sa), db = domOf(b, sb), qa = stat(sa.funcs[0], pvals(a, sa), da), qb = stat(sb.funcs[0], pvals(b, sb), db); if (!qa || !qb) return null;
    const mid = (d, x) => (+d[x][0] + +d[x][1]) / 2, k = Math.max(db.x[1] - db.x[0], db.y[1] - db.y[0]) / Math.max(da.x[1] - da.x[0], da.y[1] - da.y[0]);
    const lin = v => { const c = mid(db, v) - k * mid(da, v); return (Math.abs(k - 1) < 1e-3 ? v : fmtN(k) + ' ' + v) + (Math.abs(c) < 1e-3 ? '' : (c > 0 ? ' + ' : ' - ') + fmtN(Math.abs(c))); };
    const A = fieldText(a, sa), B = fieldText(b, sb, Math.abs(k - 1) < 1e-3 && lin('x') === 'x' && lin('y') === 'y' ? null : { x: lin('x'), y: lin('y') }); if (A.length + B.length > MAXT - 30) return null;
    const r = qa.slope / qb.slope; return (o, t) => reform(o, 'implicit', fmtN(1 - t) + ' (' + A + ') + ' + fmtN(t * r) + ' (' + B + ') = 0', da);
  }

  // ---------------------------------------------------------------- how big a step should look
  // judge.diff between parent and kid: lo..hi is fine, mid is the aim. Grows smoothly with far
  function target(far) { const f = clamp(+far || 0, 0, 1), mid = 0.07 + 0.46 * f + 0.17 * f * f; return { mid, lo: mid * 0.66, hi: f > 0.85 ? 1 : mid * 1.5 + 0.02 }; }
  const ART = () => G.MouldEvoArt, isArt = st => !!(ART() && ART().drawn(st));
  const keyOf = st => isArt(st) ? 'art' + ART().key(st) + (st.style || '') : JSON.stringify([st.text, st.params, st.domain, st.layers, st.mix_zoom, st.rotate_deg, st.moves || [], st.line_mm, st.style, st.ear, st.baked ? st.baked.id || st.baked.lines.length : 0]);
  function usable(st) { if (!st || (st.text || '').length > MAXT + 20) return false; if (!st.baked && !isArt(st)) try { C.parse(st.text); } catch (e) { return false; } return true; }

  // ops with their random choices made -> {at(s) -> st, note(s), ops, tune}
  function build(st, picks) {
    const L = picks.slice().sort((a, b) => (b.o.first ? 1 : 0) - (a.o.first ? 1 : 0) || (a.o.late ? 1 : 0) - (b.o.late ? 1 : 0));
    return { ops: picks.map(p => p.key), tune: picks.some(p => !OPS[p.key] || !OPS[p.key].fix), picks,
      at: s => { let o = Object.assign({}, st); for (const p of L) o = p.o.set(o, s); return o; },
      note: (s, o, pa, pb) => say(picks.slice().sort((a, b) => (SEEN[b.key] || SEEN[b.key.split('.')[0]]) - (SEEN[a.key] || SEEN[a.key.split('.')[0]])).map(p => p.o.note(s) || (o ? look(st, o, pa, pb) : 'reshaped'))),
      why: s => picks.map(p => p.o.why ? p.o.why(s) : p.o.note(s)).filter(Boolean).join(', ') };
  }
  // how much an op strikes the eye: the tile names the strongest one first
  const SEEN = { 'form.new': 10, form: 9, 'form.wave': 5.5, 'form.swap': 4, 'sym.kaleido': 9.5, sym: 8, 'sym.wedge': 5, extras: 7, 'extras.ring': 5.2, flow: 6, 'flow.bulge': 5, 'flow.ripple': 5.4, nums: 5.3, zoom: 5.1, 'zoom.turn': 1, 'zoom.shift': 3, line: 2, 'line.lean': 12, 'line.style': 7.5, outline: 6.5 };
  function say(L) { L = L.filter((x, i) => x && L.indexOf(x) === i); if (L.length > 1) L = L.filter(x => x !== 'reshaped'); return !L.length ? 'reshaped' : L.length > 1 && (L[0] + ', ' + L[1]).length <= 18 ? L[0] + ', ' + L[1] : L[0]; }
  function weights(st, ctx, I, f) {
    const out = []; for (const key of Object.keys(OPS)) { const op = OPS[key]; if (has(ctx, op.g)) continue; if (op.solo && op.base && (has(ctx, 'nums') || has(ctx, 'sym'))) continue; if (op.solo && !op.base && (has(ctx, 'nums') || has(ctx, 'sym') || has(ctx, 'zoom'))) continue;
      const w = op.w(I, f, st, ctx) * ((ctx.taste || {})[key] || 1) * (ctx.lean ? leanW(ctx, key) : 1); if (w > 0) out.push([key, w]); } return out;
  }
  // named ops as the table says (more when they worked before in this set), others only a little
  const leanW = (ctx, k) => { const t = LEAN[ctx.lean].t[k]; return t ? t * (ctx.hit && ctx.hit[k] || 1) : ['form.new', 'form.sum', 'sym.count', 'sym.ways', 'sym.kaleido', 'line.width', 'extras.echo', 'form.rings', 'form.bands', 'zoom.zoom'].includes(k) ? 0 : 0.35; };
  const DEEP = ['form.new', 'form.rings', 'form.sum', 'form.bands', 'sym.kaleido', 'extras.middle', 'extras.echo'];
  function draw(st, ctx, I, f, avoid) {
    const rnd = ctx.rnd; let W = weights(st, ctx, I, f), g = f; while (!W.length && g < 1) W = weights(st, ctx, I, g = Math.min(1, g + 0.2)); if (!W.length) return null;      // so much is kept that only bigger steps are left
    const T1 = ctx.lean && W.some(([k]) => LEAN[ctx.lean].t[k]) ? LEAN[ctx.lean].t : null, n = 1 + (T1 && T1['line.lean'] ? 1 : 0) + (rnd() < up(0.15, 0.6, f) * 0.75 ? 1 : 0) + (rnd() < up(0.45, 1, f) * 0.6 ? 1 : 0) + (rnd() < up(0.8, 1, f) * 0.3 ? 1 : 0), main = W.some(([k]) => !OPS[k].side), deep = !T1 && rnd() < 0.85 * up(0.72, 1, f) && W.some(([k]) => DEEP.includes(k)), picks = [];
    for (let t = 0; t < n * 4 && picks.length < n; t++) {
      const pool = W.filter(([k]) => { const op = OPS[k]; if (picks.some(p => p.key === k)) return false; if (T1 ? !picks.length && !T1[k] : !picks.length && main && op.side) return false; if (T1 && !picks.length && T1['line.lean'] && k !== 'line.lean' && W.some(q => q[0] === 'line.lean')) return false; if (T1) { if ((k === 'sym.step' || k === 'form.tip') && picks.some(p => ['nums', 'form'].includes(OPS[p.key].g) || p.key.startsWith('sym.'))) return false; if (picks.some(p => p.key === 'form.tip' || p.key === 'sym.step') && (['nums', 'form', 'sym'].includes(op.g))) return false; if (k.startsWith('sym.') && picks.some(p => ['sym.even', 'sym.off', 'sym.kaleido', 'sym.step'].includes(p.key))) return false; if (op.g === 'flow' && picks.some(p => p.key === 'flow.calm') || k === 'flow.calm' && picks.some(p => OPS[p.key].g === 'flow')) return false; if (k === 'extras.less' && picks.some(p => OPS[p.key].g === 'extras') || op.g === 'extras' && picks.some(p => p.key === 'extras.less')) return false; }
        if (picks.some(p => OPS[p.key].solo) && (op.solo || ['form', 'nums'].includes(op.g) || k === 'sym.count' || k.startsWith('zoom.z') || k === 'zoom.shift')) return false; if (picks.length && op.solo) return false; if (deep && !picks.length && !DEEP.includes(k)) return false;
        if (picks.some(p => p.key === 'form.swap') && ['nums', 'form'].includes(op.g)) return false; if (k === 'form.swap' && picks.some(p => ['nums', 'form'].includes(OPS[p.key].g) || p.key === 'sym.count')) return false; if (k === 'sym.count' && picks.some(p => p.key === 'nums.number' || p.key === 'form.swap')) return false; if (k === 'nums.number' && picks.some(p => p.key === 'sym.count')) return false;
        return true; }).map(([k, w]) => [k, w * (avoid && avoid[k] ? 1 / (1 + (ctx.lean ? 0.7 : 1.6) * avoid[k]) : 1)]);
      let r = rnd() * pool.reduce((a, q) => a + q[1], 0), key = null; for (const [k, w] of pool) if ((r -= w) <= 0) { key = k; break; } if (!key) break;
      let o = null; try { o = OPS[key].mk(st, I, rnd, T1 && picks.length ? f * 0.5 : f, ctx); } catch (e) {} if (o) picks.push({ key, o }); else if (T1) W = W.filter(q => q[0] !== key);
    }
    return picks.length ? build(st, picks) : null;
  }

  // tune a candidate until it looks right. Returns the best {st, note, d, pic, tries, miss}
  function tune(cand, st, ctx, pic0, band, max, way) {
    let s = way || 1, lo = 0, hi = 0, best = null, tries = 0; const J = ctx.judge;
    for (let t = 0; t < max; t++) {
      let o = null, pic = null; try { o = cand.at(s); if (usable(o)) { tries++; pic = J.pic(o); } } catch (e) { pic = null; }
      if (!pic) { if (!cand.tune) break; hi = s; s = lo ? (lo + hi) / 2 : s * 0.4; continue; }
      const d = pic0 ? J.diff(pic0, pic) : band.mid, miss = d < band.lo ? (band.lo - d) / band.lo : d > band.hi ? (d - band.hi) / band.hi : 0;
      if (!best || miss < best.miss) best = { st: o, s, d, pic, miss };
      if (!miss || !cand.tune) break;
      if (d < band.lo) { lo = s; s = hi ? (lo + hi) / 2 : s * clamp(band.mid / Math.max(d, 1e-3), 1.4, 4); if (Math.abs(s) > 12) break; }
      else { hi = s; s = lo ? (lo + hi) / 2 : s * clamp(band.mid / d, 0.12, 0.7); }
    }
    if (best) { best.pic0 = pic0; best.cand = cand; best.ops = cand.ops; } return Object.assign(best || { st: null }, { tries });
  }
  // words are made at the end, for the one that is kept
  const tell = k => { k.note = k.cand.note(k.s, k.st, k.pic0, k.pic) || 'reshaped'; k.why = (k.cand.why ? k.cand.why(k.s) : '') || k.note; if (k.closer) k.why += ', zoomed in'; return k; };
  // the same word twice in a set: name another thing that changed, when there is one
  function other(k, st, names) {
    if (!names.includes(k.note)) return k.note; const L = []; if (k.cand.picks) for (const p of k.cand.picks) { const w = p.o.note(k.s); if (w) L.push(w); } const v = look(st, k.st, k.pic0, k.pic); if (v !== 'reshaped') L.push(v); const n = L.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) L.push(L[i] + ', ' + L[j]); return L.find((w, i) => (i < n || w.split(', ')[0] !== w.split(', ')[1]) && w.length <= 20 && !names.includes(w) && !/^(\S+ )*(\w+), (a bit )?\2$/.test(w)) || k.note;
  }
  const graceOf = (J, pic) => { if (!J || !J.grace || !pic) return null; try { const g = J.grace(pic); return g === null || g === undefined ? null : typeof g === 'object' ? g : pic.gr || { score: +g }; } catch (e) { return null; } };
  function norm(ctx) { const c = Object.assign({ far: 0.4, rnd: Math.random, taste: {}, liked: [] }, ctx); c.far = clamp(+c.far || 0, 0, 1); if (!LEAN[c.lean]) c.lean = null; return c; }

  // the last step, carried on: the same numbers move the same way again
  function further(last, f) {
    const { from, to } = last || {}; if (!from || !to || to.art) return null; const parts = [];
    const lin = (a, b, s) => b + (b - a) * s;
    if (skel(from.text) === skel(to.text) && !to.baked) {
      const I = info(to), A = scan(from.text), B = scan(to.text); if (A.length === B.length && I.sp) {
        const ch = []; B.forEach((q, i) => { if (Math.abs(q.v - A[i].v) > 1e-6) { const kn = I.knobs.find(k => k.at.some(z => z.i === q.i)); if (kn && !ch.some(c => c[0] === kn)) ch.push([kn, A[i].v]); } });
        for (const p of I.sp.params) { const a = +(from.params || {})[p], kn = I.knobs.find(k => k.p === p); if (isFinite(a) && kn && Math.abs(a - kn.v) > 1e-6) ch.push([kn, a]); }
        const val = (k, a, s) => k.crit ? (f < 0.3 ? k.v : clamp(k.v + Math.sign(k.v - a), 1, 18)) : lin(a, k.v, s), go = ch.filter(([k]) => !k.crit || (f >= 0.3 && holds(setKnob(to, k, k.v + Math.sign(k.v - ch.find(c => c[0] === k)[1])), null, I.was)));
        const C1 = go.filter(c => !c[0].crit), C2 = go.filter(c => c[0].crit); if (C1.length) parts.push(['nums', (o, s) => setKnobs(o, C1.map(([k, a]) => [k, val(k, a, s)]))]); if (C2.length) parts.push(['sym', o => { const n = setKnobs(to, C2.map(([k, a]) => [k, val(k, a, 1)])); return C1.length ? o : Object.assign({}, o, { text: n.text, params: n.params }); }]);
        const ma = NUMRHS.exec(from.text), mb = NUMRHS.exec(to.text); if (ma && mb) { const a = parseFloat(ma[2].replace(/\s/g, '')), b = parseFloat(mb[2].replace(/\s/g, '')); if (Math.abs(a - b) > 1e-6 && (a <= 0 || b <= 0)) parts.push(['nums', (o, s) => { const k = NUMRHS.exec(o.text); return Object.assign({}, o, { text: k[1] + '= ' + fmtN(lin(a, b, s)) }); }]); }
        const da = domOf(from, I.sp), db = domOf(to, I.sp); if (['implicit', 'surface', 'explicit'].includes(I.kind) && JSON.stringify(da) !== JSON.stringify(db)) parts.push(['zoom', (o, s) => { const d = {}; for (const x of Object.keys(db)) { const ca = (+da[x][0] + +da[x][1]) / 2, cb = (+db[x][0] + +db[x][1]) / 2, ha = (da[x][1] - da[x][0]) / 2, hb = (db[x][1] - db[x][0]) / 2, h = hb * clamp((hb / ha) ** s, 0.25, 3), c = lin(ca, cb, s); d[x] = [rd(c - h), rd(c + h)]; } return setDom(o, I.kind, d); }]);
      }
    }
    const da = ((+to.rotate_deg || 0) - (+from.rotate_deg || 0) + 540) % 360 - 180; if (Math.abs(da) > 0.2) parts.push(['zoom', (o, s) => Object.assign({}, o, { rotate_deg: rd(((+to.rotate_deg || 0) + da * s + 540) % 360 - 180, 1) })]);
    for (const m of mvs(to)) if (AMP[m.k]) { const w = mvs(from).find(q => q.k === m.k), a = w ? +w.a : 0, flip = w && POS[m.k] && ((+w.p || 0) !== (+m.p || 0)) ? -1 : 1, d = +m.a - a * flip; if (Math.abs(d) > 1e-4 && Math.abs(+m.a) < LIM[m.k] * 0.98) parts.push(['flow', (o, s) => Object.assign({}, o, { moves: mvs(o).map(q => q.k === m.k ? amt(m, +m.a + d * s) : q) })]); }
    if (Math.abs((+to.line_mm || 0.8) - (+from.line_mm || 0.8)) > 0.01) parts.push(['line', (o, s) => Object.assign({}, o, { line_mm: rd(clamp(lin(+from.line_mm || 0.8, +to.line_mm || 0.8, s), 0.6, 1.6), 2) })]);
    return parts.length ? parts : null;
  }
  // which locked parts a kid would touch: groups whose text differs
  function parts(st, g) {
    const sp = parseOf(st);
    switch (g) {
      case 'form': return st.baked ? 'baked' + (st.baked.id || st.baked.lines.length) : skel(st.text);
      case 'nums': { if (st.baked || !sp) return ''; const I = info(st); return JSON.stringify([I.cont.map(q => [q.p || 0, q.v]), (NUMRHS.exec(st.text) || [])[2] || '']); }
      case 'sym': return JSON.stringify([st.baked || !sp ? 0 : info(st).crit.map(q => q.v), mvs(st).filter(m => m.k === 'sym')]);
      case 'flow': return JSON.stringify(mvs(st).filter(m => MOVE_G[m.k] === 'flow'));
      case 'zoom': return JSON.stringify([+st.rotate_deg || 0, +st.mix_zoom || 100, sp && ['implicit', 'surface', 'explicit'].includes(sp.kind) ? domOf(st, sp) : 0]);
      case 'extras': return JSON.stringify([st.layers || [], mvs(st).filter(m => MOVE_G[m.k] === 'extras')]);
      case 'line': return JSON.stringify([+st.line_mm || 0.8, st.style || 'raised']);
      default: return String(st.ear || '');
    }
  }
  function respects(a, b, ctx) { for (const { k } of GROUPS) if (has(ctx, k)) { if (k === 'zoom' && skel(a.text) !== skel(b.text)) { if ((+a.rotate_deg || 0) !== (+b.rotate_deg || 0) || (+a.mix_zoom || 100) !== (+b.mix_zoom || 100)) return false; continue; } if ((k === 'nums' || k === 'sym') && skel(a.text) !== skel(b.text) && b.text.length > a.text.length && !has(ctx, 'form')) continue; if (parts(a, k) !== parts(b, k)) return false; } return true; }

  const waiter = ctx => ctx.tick || (typeof setTimeout === 'function' ? () => new Promise(r => setTimeout(r, 0)) : () => Promise.resolve());
  const pressOf = (J, pic) => { try { return J.press ? J.press(pic) : { ok: true, score: 1 }; } catch (e) { return { ok: true, score: 1 }; } };

  // n kids, one at a time. onKid(i, kid); stops when alive() is false. Returns the kids made
  async function brood(st0, ctx0, n, onKid, alive) {
    const ctx = norm(ctx0), st = st0, out = [], J = ctx.judge, tick = waiter(ctx), f = ctx.far; if (isArt(st)) return ART().brood(st, ctx, n, onKid, alive, { ways }); if (st.art) return out;
    const I = info(st), pic0 = J.pic(st), easy = ctx.easy !== false, pr0 = pic0 ? pressOf(J, pic0) : { ok: true, score: 1 }, band = target(f), seen = new Set([keyOf(st)]), used = {}; let total = 0;
    const roles = Array.from({ length: n }, () => 'new'), names = []; if (ctx.lean) ctx.hit = {}; else { if (ctx.last && ctx.last.from && ctx.last.to && n > 1) roles[1] = 'further'; if (ctx.liked && ctx.liked.length && f >= 0.35 && n > 2) roles[Math.min(n - 1, 4)] = 'toward'; }
    ctx.g0 = graceOf(J, pic0); const pretty = ctx.g0 ? ctx.g0.score : 0, want = ctx.g0 ? lerp(pretty - 0.03, clamp(pretty, 0.62, 0.8), up(0.1, 0.5, f)) : 0, odd = i => f > 0.7 && (i === 2 || i === 6);      // one or two of a wild set may be odd
    const gl = ctx.lean ? (LEAN[ctx.lean].m === 'line' ? 0 : gauge(ctx.lean, st, pic0)) : 0; let dud = 0;      // dud: kids in a row that could not go that way
    const bare = clamp((pr0.ink || 0) * 0.6, 0.1, 0.16);
    const goodPress = pic => { const p = easy || pic.ink !== undefined ? pressOf(J, pic) : null; if (p && p.ink !== undefined && p.ink < bare && p.ink < (pr0.ink || 1) * 0.75) return 0.12 + (bare - p.ink); if (!easy) return 0; return p.ok ? 0 : p.score >= pr0.score - 0.02 ? (pr0.ok ? 0 : 0.14) : clamp(pr0.score - p.score, 0.05, 1); };
    for (let i = 0; i < n; i++) {
      let best = null, how = roles[i], tries = 0; const makers = how === 'toward' ? towards(st, pick(ctx.liked, ctx.rnd), ctx, I) : null;
      for (let t = 0; t < (!ctx.lean ? 14 : dud > 1 ? 6 : 9); t++) {
        await tick(); if (alive && !alive()) return out;
        // small steps vary round the aim, so a set is not all the same size
        const m = band.mid * lerp(0.8, 1.2, ctx.rnd()), b = { lo: band.lo, hi: band.hi, mid: clamp(m, band.lo * 1.1, band.hi * 0.9) }; let cand = null;
        if (how === 'further') { const P = t < 2 ? (further(ctx.last, f) || []).filter(p => !has(ctx, p[0])) : []; if (P.length) cand = { ops: P.map(p => p[0] + '.further'), tune: true, at: s => { let o = Object.assign({}, st); for (const p of P) o = p[1](o, s); return o; }, note: () => 'same way again', why: () => 'the last step, carried on' }; else how = 'new'; }
        else if (how === 'toward') { cand = makers.shift() || null; if (!cand) how = 'new'; }
        if (!cand) cand = draw(st, ctx, I, f, used) || (ctx.lean ? draw(st, Object.assign({}, ctx, { lean: null }), I, f, used) : null); if (!cand) { if (t > 3) break; continue; }
        let k = tune(cand, st, ctx, pic0, b, ctx.lean ? 3 : t < 6 ? 4 : 3), off = 0; tries += k.tries; if (!k.st) continue;
        if (ctx.lean) {      // does it go the way that was asked?
          const test = q => { graceOf(J, q.pic); return leanMiss(ctx.lean, st, pic0, q.st, q.pic, f, gl); }; off = test(k);
          if (off && cand.ops.every(o => FLIP.includes(o))) { const q = tune(cand, st, ctx, pic0, b, 2, -k.s); tries += q.tries; if (q.st && q.miss <= k.miss + 0.3) { const o2 = test(q); if (o2 < off) { k = q; off = o2; } } }
          for (const o of cand.ops.slice(0, 1)) ctx.hit[o] = clamp((ctx.hit[o] || 1) * (off ? 0.45 : 1.25), 0.1, 2);
        }
        if (seen.has(keyOf(k.st)) || !respects(st, k.st, ctx)) continue;
        const g0 = graceOf(J, k.pic), lack = g => g ? Math.max(0, (odd(i) ? 0.35 : want) - g.score) : 0, u0 = lack(g0); if (best && u0 > 0.02 && u0 * 1.9 > best.cost) { if (tries > 11 && best.cost < 2.5) break; continue; }      // plainer than what we have: no need to look closer
        let bad = goodPress(k.pic);
        // too crowded: a closer look at the same pattern is often just right
        const far1 = pr0.ok ? b.hi : Math.max(b.hi, 0.6); for (const z of pr0.ok ? [0.68] : [0.68, 0.48, 0.34]) if (bad && (f >= 0.45 || !pr0.ok) && !has(ctx, 'zoom') && (!ctx.lean || (!pr0.ok && /calmer|bolder|fewer/.test(ctx.lean)))) { const sp = parseOf(k.st); if (sp && sp.kind === 'implicit') { const d = domOf(k.st, sp), nd = {}; for (const a of ['x', 'y']) { const c = (+d[a][0] + +d[a][1]) / 2, h = (d[a][1] - d[a][0]) / 2 * z; nd[a] = [rd(c - h), rd(c + h)]; }
          const o = setDom(k.st, 'implicit', nd); let p = null; try { p = J.pic(o); tries++; } catch (e) {} if (p) { const b2 = goodPress(p), d2 = pic0 ? J.diff(pic0, p) : b.mid; if (b2 < bad && d2 <= far1 && d2 >= b.lo) { k.st = o; k.pic = p; k.d = d2; k.miss = 0; k.closer = true; bad = b2; } } } }
        const need = Math.min(band.mid * 0.5, 0.3); let near = 1; for (const q of out) near = Math.min(near, J.diff(q.pic, k.pic)); const twin = out.length && near < need ? (need - near) / need : 0;
        const ugly = k.closer ? lack(graceOf(J, k.pic)) : u0;
        const cost = twin * 0.5 + (ugly > 0.02 ? ugly * 1.9 : 0) + off * 2 + (off ? 2.5 : 0) + Math.min(k.miss, 3) * (ctx.lean ? 0.3 : how === 'further' && k.d > 0.03 ? 0.1 : 1) + bad * 3 + (k.d < 0.004 && !cand.ops.some(o => /line|outline/.test(o)) ? 2 : 0); if (!best || cost < best.cost) best = Object.assign(k, { cost, how, off });
        if (cost < 1e-9 || (t >= 2 && cost < 0.15) || (t >= 4 && cost < 0.32) || (how === 'further' && cost < 0.4) || (t >= 6 && cost < 0.6)) break; if (tries > 11 && best && best.cost < 2.5) break; if (ctx.lean && best && (best.off ? tries > 15 : tries > 5 || best.cost < 0.4)) break;
      }
      total += tries; if (!best) continue;
      if (ctx.lean) dud = best.off ? dud + 1 : 0; tell(best); best.note = other(best, st, names); names.push(best.note); const kid = { st: best.st, note: best.note, why: best.why, ops: best.ops, how: best.how, d: rd(best.d, 3), tries }; kid.st.moves = mvs(kid.st); if (!kid.st.moves.length && st.moves === undefined) delete kid.st.moves;
      kid.st = clone(kid.st); seen.add(keyOf(kid.st)); for (const o of kid.ops) used[o] = (used[o] || 0) + 1; out.push(Object.assign({ pic: best.pic }, kid)); if (onKid) onKid(out.length - 1, kid);
    }
    const res = out.map(k => { const o = Object.assign({}, k); delete o.pic; return o; }); res.tries = total; return res;
  }
  // one candidate, tuned
  function kid(st, ctx0) {
    const ctx = norm(ctx0); if (st.art) return null; const I = info(st), pic0 = ctx.judge ? ctx.judge.pic(st) : null; ctx.g0 = graceOf(ctx.judge, pic0); let best = null;
    for (let t = 0; t < 8; t++) { const c = draw(st, ctx, I, ctx.far); if (!c) continue; const k = ctx.judge ? tune(c, st, ctx, pic0, target(ctx.far), 4) : { st: c.at(1), s: 1, cand: c, ops: c.ops, miss: 0 }; if (!k.st || !respects(st, k.st, ctx)) continue; if (!best || k.miss < best.miss) best = k; if (!k.miss) break; }
    return best ? { st: clone(tell(best).st), note: best.note, why: best.why, ops: best.ops, how: 'new' } : null;
  }

  // ---------------------------------------------------------------- taste
  function learn(taste, shown, picked) {
    const t = Object.assign({}, taste || {}), on = new Set((picked && picked.ops) || []), off = {}; for (const k of shown || []) if (k !== picked) for (const o of k.ops || []) off[o] = (off[o] || 0) + 1;
    for (const o of on) if (OPS[o]) t[o] = (t[o] || 1) * 1.35; for (const o of Object.keys(off)) if (OPS[o] && !on.has(o)) t[o] = (t[o] || 1) * 0.94 ** Math.min(off[o], 3);
    for (const o of Object.keys(t)) t[o] = rd(clamp(t[o] * 0.98 + 0.02, 0.3, 3.5), 3); return t;      // slowly forgets
  }

  // ---------------------------------------------------------------- glide: two smooth directions under a finger
  function glide(st0, ctx0) {
    if (isArt(st0)) return ART().glide(st0, ctx0);
    const ctx = norm(ctx0), st = clone(st0), J = ctx.judge, I = info(st), rnd = ctx.rnd, aim = Math.min(0.75, target(ctx.far).mid * 2), genes = [], pic0 = J ? J.pic(st) : null; ctx.g0 = graceOf(J, pic0); const ro = round(ctx), pet = petals(st, I.sp), taste = ctx.taste || {};
    // a number is named by what it does to the picture
    const numName = q => { if (pet && pet.n > 2 && pet.n < 25) { const p = petals(setKnobs(st, [[q, q.v * 1.25]])); if (p && Math.abs(p.wide - pet.wide) / 0.03 >= Math.abs(p.low - pet.low) / 0.06) return 'petal width'; return 'petal depth'; } return { parametric: 'loop size', explicit: 'wave shape' }[I.kind] || 'shape'; };
    const add = (g, name, w, amp, set, key) => { if (!has(ctx, g)) genes.push({ g, name, w: w * (taste[key || g + '.' + name] || 1), amp, set }); };
    if (!st.art) {
      for (const q of I.cont) if (q.v !== 0) add('nums', numName(q), 1.3, 0.35, (o, u) => setKnobs(o, [[q, q.v * Math.exp(clamp(u, -2, 2))]]));
      if (['implicit', 'surface', 'explicit'].includes(I.kind)) { const d = domOf(st, I.sp); add('zoom', 'zoom', 1.6, 0.4, (o, u) => { const n = {}; for (const a of Object.keys(d)) { const c = (+d[a][0] + +d[a][1]) / 2, h = (d[a][1] - d[a][0]) / 2 * Math.exp(clamp(-u, -1.2, 1)); n[a] = [c - h, c + h]; } return setDom(o, I.kind, n); }); }
      for (const k of Object.keys(AMP)) { const m0 = mvs(st).find(m => m.k === k); if (!m0 && mvs(st).length > 2) continue; const m = m0 || fresh(k, ro || I.order, rnd), v0 = +m.a || 0, raw = (a) => { const o = amt(m, a); o.a = Math.abs(clamp(a, -LIM[k], LIM[k])) * (o.a < 0 ? -1 : 1); return o; };
        add('flow', k === 'bulge' ? 'middle size' : WORD[k], { twist: 1.6, swirl: 1.2, bulge: 1.2, wave: 0.9, ripple: 0.8, petal: 1.2, stretch: 0.7 }[k] * (m0 ? 1.3 : (k === 'wave' || k === 'stretch') && ro && !symOf(st) ? 0.2 : 1), lerp(AMP[k][0], AMP[k][1], 0.5), (o, u) => m0 ? Object.assign({}, o, { moves: mvs(o).map(q => q.k === k ? raw(v0 + u) : q) }) : Math.abs(u) < 1e-9 ? o : addMove(o, raw(u)), 'flow.' + k); }
      if (mvs(st).some(m => m.k === 'sym')) add('sym', 'mirror slice', 1.4, 20, (o, u) => Object.assign({}, o, { moves: mvs(o).map(m => m.k === 'sym' ? Object.assign({}, m, { a: ((+m.a || 0) + u + 720) % 360 }) : m) }));
      if (MIX.has(st) && I.kind !== 'surface') add('extras', 'front size', 1, 0.3, (o, u) => Object.assign({}, o, { layers: o.layers.map((L, i) => i ? L : Object.assign({}, L, { zoom: clamp((+L.zoom || 60) * Math.exp(u), 15, 250) })) }));
      add('zoom', 'turn', 0.35, 25, (o, u) => Object.assign({}, o, { rotate_deg: ((+st.rotate_deg || 0) + u + 540) % 360 - 180 }));
      add('line', 'line width', 0.02, 0.3, (o, u) => Object.assign({}, o, { line_mm: clamp((+st.line_mm || 0.8) + u, 0.6, 1.6) }));
    }
    const ax = [], tried = [], pics = o => { try { return J.pic(o); } catch (e) { return null; } }, d = o => { const p = pics(o); return p ? J.diff(pic0, p) : null; };
    // try some ways: each must keep changing over the whole drag, look different to each side, not jump, and stay pretty
    for (let t = 0; t < 16 && genes.length && tried.filter(g => g.cost < 0.25).length < 2 && (t < 7 || tried.length < 2); t++) {
      let r = rnd() * genes.reduce((a, g) => a + g.w, 0), i = 0; for (; i < genes.length - 1; i++) if ((r -= genes[i].w) <= 0) break; const g = genes.splice(i, 1)[0];
      if (tried.some(x => x.g === g.g && x.cost < 0.25) && genes.length > 3 && rnd() < 0.7) continue; if (!pic0) { tried.push(Object.assign(g, { s: g.amp, cost: 0 })); continue; }
      let s = g.amp, P = null, M = null, a = 0, b = 0; for (let q = 0; q < 4; q++) { const p1 = pics(g.set(st, s)), m1 = pics(g.set(st, -s)); if (!p1 || !m1) { s *= 0.5; continue; } P = p1; M = m1; a = J.diff(pic0, P); b = J.diff(pic0, M); g.s = s; const m = (a + b) / 2; if ((m > aim * 1.3 || m < aim * 0.75) && q < 3) s *= clamp(aim / Math.max(m, 0.01), 0.3, 2.5); else break; }
      if (!P || Math.max(a, b) < 0.35 * aim) continue; const e = d(g.set(st, g.s * 0.03)), e2 = d(g.set(st, -g.s * 0.03)); if (e === null || e2 === null || Math.max(e, e2) > 0.3 * aim) continue;      // it jumps: not for dragging
      const h1 = d(g.set(st, g.s / 2)), h2 = d(g.set(st, -g.s / 2)), ga = graceOf(J, P), gb = graceOf(J, M), low = (v, w) => Math.max(0, w - (v || 0) / aim);
      g.cost = low(Math.min(a, b), 0.5) * 2 + low(Math.min(h1 || 0, h2 || 0), 0.25) * 2 + low(J.diff(P, M), 0.7) + (ga && gb ? Math.max(0, Math.min(0.7, ctx.g0.score) - (ga.score + gb.score) / 2) * 1.6 : 0) + (g.w < 0.5 ? 0.15 : 0); tried.push(g);
    }
    tried.sort((x, y) => x.cost - y.cost); for (const g of tried) if (ax.length < 2 && !(ax.length && (ax[0].name === g.name ? tried.some(x => x.name !== g.name && x.cost < g.cost + 0.4) : ax[0].g === g.g && tried.some(x => x.g !== ax[0].g && x.cost < g.cost + 0.15)))) ax.push({ g: g.g, name: ax.length && ax[0].name === g.name ? (g.name === 'shape' ? 'size' : 'shape') : g.name, s: g.s, set: g.set });
    const at = (u, v) => { u = +u || 0; v = +v || 0; let o = Object.assign({}, st); if (ax[0] && u) o = ax[0].set(o, u * ax[0].s); if (ax[1] && v) o = ax[1].set(o, v * ax[1].s); return clone(o); };
    return { at, labels: [ax[0] ? ax[0].name : '', ax[1] ? ax[1].name : ''] };
  }

  // ---------------------------------------------------------------- blends of two designs
  const lerpMoves = (A, B, t) => {
    const L = []; for (const m of A) { const q = B.find(x => x.k === m.k); if (AMP[m.k]) { if (q) { const n = Object.assign({}, t < 0.5 ? m : q); n.a = rd(lerp(+m.a, +q.a, t)); L.push(n); } else if (t < 0.92) L.push(amt(m, +m.a * (1 - t))); } else if (t < 0.5 || (q && t < 0.5)) L.push(m); }
    for (const q of B) if (!A.some(m => m.k === q.k)) { if (AMP[q.k]) { if (t > 0.08) L.push(amt(q, +q.a * t)); } else if (t >= 0.5) L.push(q); } else if (!AMP[q.k] && t >= 0.5) L.push(q);
    return tidy(L.sort((x, y) => RANK[x.k] - RANK[y.k]));
  };
  const looks = (o, a, b, t) => { const da = ((+b.rotate_deg || 0) - (+a.rotate_deg || 0) + 540) % 360 - 180; return Object.assign({}, o, { moves: lerpMoves(mvs(a), mvs(b), t), rotate_deg: rd((+a.rotate_deg || 0) + da * t, 1), line_mm: rd(lerp(+a.line_mm || 0.8, +b.line_mm || 0.8, t), 2), style: (t < 0.5 ? a : b).style || a.style }); };
  const BASE = ['text', 'params', 'domain', 'layers', 'mix_zoom', 'baked', 'depth1'];
  const baseOf = (keep, src) => { const o = Object.assign({}, keep); for (const k of BASE) if (src[k] !== undefined) o[k] = clone(src[k]); else delete o[k]; o.art = null; return o; };
  // ways to join a and b: {name, at(t) -> st, ops, lo, hi (the shares it suits)}
  function ways(a0, b0) {
    const a = a0, b = b0, W = []; if (!a || !b) return W; if (a.art || b.art) return ART() ? ART().ways(a, b, lerpMoves) : W;
    const sa = parseOf(a), sb = parseOf(b), one = !MIX.has(a) && !MIX.has(b), way = (name, at, ops, lo, hi, w) => W.push({ name, at, ops, lo: lo || 0, hi: hi === undefined ? 1 : hi, w: w || 1 });
    if (one && sa && sb) {
      if (sa.kind === sb.kind && skel(a.text) === skel(b.text)) {      // same formula, other numbers: slide between them
        const I = info(a), J = info(b), A = scan(a.text), B = scan(b.text); if (A.length === B.length) way('in between', t => { let o = Object.assign({}, a, { text: put(a.text, A.map((q, i) => { const kn = I.knobs.find(k => k.at.some(z => z.i === q.i)); return { i: q.i, n: q.n, v: kn && kn.crit ? Math.round(lerp(q.v, B[i].v, t)) : lerp(q.v, B[i].v, t) }; })) }); o.params = {}; for (const p of sa.params) { const x = pvals(a, sa)[sa.params.indexOf(p)], y = pvals(b, sb)[sb.params.indexOf(p)], kn = I.knobs.find(k => k.p === p); o.params[p] = kn && kn.crit ? Math.round(lerp(x, y, t)) : rd(lerp(x, y, t)); }
          const da = domOf(a, sa), db = domOf(b, sb), d = {}; for (const x of Object.keys(da)) d[x] = [0, 1].map(i => rd(lerp(+da[x][i], +db[x][i], t))); if (holds(o, null, I.was) || !['polar', 'parametric'].includes(sa.kind)) o = setDom(o, sa.kind, d); return looks(o, a, b, t); }, ['nums.number'], 0, 1, 3);
      }
      if (sa.kind === 'surface' && sb.kind === 'surface') { const da = domOf(a, sa), db = domOf(b, sb), qa = stat(sa.funcs[0], pvals(a, sa), da), qb = stat(sb.funcs[0], pvals(b, sb), db), k = (db.x[1] - db.x[0]) / (da.x[1] - da.x[0]); if (qa && qb) { const A = fieldText(a, sa), B = fieldText(b, sb, Math.abs(k - 1) < 1e-3 ? null : { x: fmtN(k) + ' x', y: fmtN(k) + ' y' }), r = (qa.hi - qa.lo) / Math.max(1e-6, qb.hi - qb.lo); if (A.length + B.length < MAXT - 30) way('melted together', t => looks(reform(a, 'surface', 'z = ' + fmtN(1 - t) + ' (' + A + ') + ' + fmtN(t * r) + ' (' + B + ')', da), a, b, t), ['form.sum'], 0, 1, 3); } }
      const ca = asCurve(a, sa), cb = asCurve(b, sb);
      if (ca && cb) {      // one curve sliding into the other
        if (sa.kind === 'polar' && sb.kind === 'polar' && JSON.stringify(domOf(a, sa)) === JSON.stringify(domOf(b, sb))) way('in between', t => looks(reform(a, 'polar', 'r = ' + fmtN((1 - t) / ca.h) + ' (' + show(sa.exprs[0], psub(a, sa), 0) + ') + ' + fmtN(t / cb.h) + ' (' + show(sb.exprs[0], psub(b, sb), 0) + ')', domOf(a, sa)), a, b, t), ['form.sum'], 0, 1, 3);
        else if (sa.kind === 'parametric' && sb.kind === 'parametric' && JSON.stringify(domOf(a, sa)) === JSON.stringify(domOf(b, sb))) way('in between', t => { const p = fmtN((1 - t) / ca.h), q = fmtN(t / cb.h), g = i => p + ' (' + show(sa.exprs[i], psub(a, sa), 0) + ') + ' + q + ' (' + show(sb.exprs[i], psub(b, sb), 0) + ')'; return looks(reform(a, 'parametric', 'x = ' + g(0) + ', y = ' + g(1), domOf(a, sa)), a, b, t); }, ['form.sum'], 0, 1, 3);
        else if (ca.len + cb.len < MAXT - 60) way('in between', t => { const p = fmtN((1 - t) / ca.h), q = fmtN(t / cb.h); return looks(reform(a, 'parametric', 'x = ' + p + ' ' + wrap(ca.X) + ' + ' + q + ' ' + wrap(cb.X) + ', y = ' + p + ' ' + wrap(ca.Y) + ' + ' + q + ' ' + wrap(cb.Y), { t: [0, 1] }), a, b, t); }, ['form.sum'], 0, 1, 2);
      }
      if (sa.kind === 'implicit' && sb.kind === 'implicit') {
        const m = melt(a, sa, b, sb); if (m) way('melted together', t => looks(m(a, t), a, b, t), ['form.sum'], 0, 1, 3);
        way('melted together', t => { const L = MIX.newLayer('Blend', b.text, b.params, clone(domOf(b, sb))); Object.assign(L, { win: 'fade', dir: 'even', soft: Math.round(t * 100), zoom: 100, ring: false, blend: 'morph' }); return looks(Object.assign({}, a, { layers: [L] }), a, b, t); }, ['form.sum'], 0, 1, m ? 0.4 : 3);
      } else if (!(ca && cb) && !(sa.kind === 'surface' && sb.kind === 'surface')) {      // turn both into x, y fields and melt those
        const fa = asField(a, sa, 4), fb = asField(b, sb, 4); if (fa && fb && fa.length + fb.length < MAXT) { const A = { text: fa + ' = 0', params: {}, domain: { implicit: U } }, B = { text: fb + ' = 0', params: {}, domain: { implicit: U } }; try { const m = melt(A, C.parse(A.text), B, C.parse(B.text)); if (m) way('melted together', t => looks(m(a, t), a, b, t), ['form.sum'], 0.15, 0.85, 2); } catch (e) {} }
      }
    }
    const asBase = s => { const sp = parseOf(s); if (sp && sp.kind === 'surface') { const f = asField(s, sp, 3); return f && f.length < MAXT ? reform(Object.assign({}, s, { layers: [] }), 'implicit', f + ' = 0', U) : null; } return s; };
    const on = (base, top, L) => { const o = baseOf(a, base); return Object.assign(o, { layers: (o.layers || []).slice(0, MIX.MAX - 1).concat([L]), moves: clone(mvs(base)), rotate_deg: base.rotate_deg || 0, line_mm: base.line_mm || a.line_mm, style: base.style || a.style }); }; let la, lb; const LA = () => la === undefined ? (la = layerOf(a, 'Design A')) : la, LB = () => lb === undefined ? (lb = layerOf(b, 'Design B')) : lb, xa = asBase(a), xb = asBase(b);
    // moves on the whole mix also bend the top design, so a base with moves is fine as it is
    const mid = (base, L, z) => on(base, null, Object.assign(clone(L), { win: 'circle', size: Math.round(z), zoom: L.text && C.parse(L.text).kind === 'implicit' ? Math.round(Math.max(72, z)) : Math.round(z * 0.98), ring: true, gap: true })), half = (base, L, win) => on(base, null, Object.assign(clone(L), { win, zoom: 100, ring: true, gap: true })), fade = (base, L, dir, soft) => on(base, null, Object.assign(clone(L), { win: 'fade', dir, soft, zoom: 100, size: 50, ring: false }));
    if (xa) { way('B in the middle', t => LB() && mid(xa, LB(), lerp(26, 80, t)), ['extras.middle'], 0, 0.55, 1.4); way('half A, half B', t => LB() && half(xa, LB(), 'bottom'), ['extras.middle'], 0.35, 0.65); way('A fades to B', t => LB() && fade(xa, LB(), 'tb', 50), ['extras.middle'], 0.35, 0.65, 0.8); way('B round the edge', t => LB() && fade(xa, LB(), 'out', 30), ['extras.middle'], 0.4, 0.7, 0.5); }
    if (xb) { way('A in the middle', t => LA() && mid(xb, LA(), lerp(80, 26, t)), ['extras.middle'], 0.45, 1, 1.4); way('half B, half A', t => LA() && half(xb, LA(), 'right'), ['extras.middle'], 0.35, 0.65, 0.6); }
    if (mvs(b).length && JSON.stringify(mvs(a)) !== JSON.stringify(mvs(b))) way('A with B’s flow', t => Object.assign({}, a, { moves: clone(mvs(b)), line_mm: b.line_mm || a.line_mm }), ['flow.twist'], 0, 0.5, 1.5);
    if (mvs(a).length && JSON.stringify(mvs(a)) !== JSON.stringify(mvs(b))) way('B with A’s flow', t => Object.assign(baseOf(a, b), { rotate_deg: b.rotate_deg || 0 }), ['flow.twist'], 0.5, 1, 1.5);
    return W;
  }
  const PLAIN = { 'B behind A': 'other behind', 'A behind B': 'this one behind', 'B inside A’s shapes': 'other in its shapes', 'A inside B’s shapes': 'this in its shapes', 'B round the rim': 'other round the rim', 'A round the rim': 'this round the rim', 'B in a round frame': 'other in a frame', 'split by a wave': 'split by a wave', 'A on top, B below': 'top and bottom', 'B pressed in behind A': 'other pressed in', 'A pressed in behind B': 'this pressed in', 'B low behind': 'other raised behind', 'B cut in behind': 'other cut in behind', 'A low behind': 'this raised behind', 'A cut in behind': 'this cut in behind', 'corner to corner': 'corner to corner', 'B in the middle': 'other in the middle', 'A in the middle': 'this in the middle', 'half A, half B': 'top and bottom', 'half B, half A': 'side by side', 'A fades to B': 'fades to the other', 'B round the edge': 'other at the edge', 'A with B’s flow': 'its flow on this one', 'B with A’s flow': 'this flow on other' };
  const MELT = { 'in between': 1, 'melted together': 1 }, INSIDE = { 'B in the middle': 'other', 'A in the middle': 'this' };
  // the second one of a kind says how it differs from the first
  function tellBlend(k, out) {
    const q = out.find(o => o.name === k.name), taken = w => out.some(o => o.note === w); if (q && INSIDE[k.name]) { const big = INSIDE[k.name] === 'other' ? k.s > q.s : k.s < q.s; return INSIDE[k.name] + (big ? ' big' : ' small') + ' inside'; }
    if (!taken(k.note)) return k.note; const p = k.s < out.find(o => o.note === k.note).s ? 'this one' : 'the other'; return MELT[k.name] ? 'more of ' + p : k.note;
  }
  const long = n => n.replace(/\bA\b/g, 'this one').replace(/\bB\b/g, 'the other');
  const wrap = s => '(' + s + ')';
  // a kid that leans to a liked design: the ways to join, small share, only through parts that are not locked
  function towards(st, like, ctx, I) {
    const f = ctx.far; if (!like || like.art || keyOf(like) === keyOf(st)) return []; let W = []; try { W = ways(st, like); } catch (e) {} const t0 = lerp(0.12, 0.65, f), rnd = ctx.rnd;
    return W.filter(w => w.lo <= t0 && w.hi >= Math.min(t0, 0.5)).map(w => [w, rnd() ** (1 / w.w)]).sort((p, q) => q[1] - p[1]).slice(0, 4)
      .map(([w]) => ({ ops: w.ops, tune: w.hi - w.lo > 0.4, at: s => clone(w.at(clamp(t0 * s, 0.03, 0.9))), note: () => ({ 'B in the middle': 'liked in the middle', 'A in the middle': 'inside a liked one', 'half A, half B': 'half a liked one', 'half B, half A': 'half a liked one', 'A with B’s flow': 'a liked flow' })[w.name] || 'like a liked one', why: () => long(w.name) + ', other = a liked one' }));
  }
  // n blends, from nearest a to nearest b. Pen drawings join as pictures, see evoart.js
  async function blend(a, b, ctx0, n, onKid, alive) {
    const ctx = norm(ctx0), J = ctx.judge, tick = waiter(ctx), W = ways(a, b), out = [], pa = J.pic(a), pb = J.pic(b), used = {}, easy = ctx.easy !== false, soft = W.length && W.filter(w => w.good).length > 3; let total = 0;      // soft: pictures joined, each way has its own best share
    const p0 = easy ? Math.min(pa ? pressOf(J, pa).score : 1, pb ? pressOf(J, pb).score : 1) : 0;
    const share = p => { const x = pa ? J.diff(pa, p) : 0.5, y = pb ? J.diff(pb, p) : 0.5; return x + y > 1e-6 ? x / (x + y) : 0.5; }; let prev = 0;
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? soft ? lerp(0.34, 0.66, i / (n - 1)) : lerp(0.16, 0.84, i / (n - 1)) : 0.5; let best = null; const pool = W.filter(w => t >= w.lo - 0.02 && t <= w.hi + 0.02), free = L => L.filter(w => (used[w.name] || 0) < (MELT[w.name] || INSIDE[w.name] ? 2 : 1)), twice = L => L.filter(w => (used[w.name] || 0) < 2);      // no way more than twice, those that come out the same each time only once
      for (let k = 0, lost = 0; k < 5 && lost < 12; k++) {
        await tick(); if (alive && !alive()) return out; const P = [free(pool), free(W), twice(pool), twice(W), W].find(L => L.length); if (!P) break;
        const wt = w => w.w / (1 + (MELT[w.name] ? 0.7 : 3) * (used[w.name] || 0)); let r = ctx.rnd() * P.reduce((q, w) => q + wt(w), 0), w = P[P.length - 1]; for (const q of P) if ((r -= wt(q)) <= 0) { w = q; break; }
        const g0 = w.good ? w.good[0] : 0.04, g1 = w.good ? w.good[1] : 0.96; let s = clamp(t + (ctx.rnd() - 0.5) * 0.12, Math.max(0.05, g0), Math.min(0.95, g1)), o = null, pic = null, z = 0;
        for (let q = 0; q < 2; q++) { try { o = w.at(s); total++; pic = o && usable(o) ? J.pic(o) : null; } catch (e) { pic = null; } if (!pic) break; z = share(pic); if (w.hi - w.lo < 0.9 || Math.abs(z - t) < 0.14) break; s = clamp(s + (t - z) * 0.7, g0, g1); }
        if (!pic) { k--; lost++; W.splice(W.indexOf(w), 1); const j = pool.indexOf(w); if (j >= 0) pool.splice(j, 1); continue; }
        let near = 1; for (const q of out) near = Math.min(near, J.diff(q.pic, pic)); near = Math.min(near, pa ? J.diff(pa, pic) : 1, pb ? J.diff(pb, pic) : 1); const pr = easy ? pressOf(J, pic) : { ok: true, score: 1 };
        const g = graceOf(J, pic), cost = (g ? Math.max(0, 0.5 - g.score) * 0.7 : 0) + (near < 0.1 ? (0.1 - near) * 12 : 0) + (pr.ok || pr.score >= p0 - 0.05 ? 0 : 0.6 + p0 - pr.score) + Math.max(0, prev - z - (soft ? 0.15 : 0.01)) * (soft ? 1.5 : 6) + Math.max(0, Math.abs(z - t) - 0.2) * 1.5;
        if (!best || cost < best.cost) best = { st: o, s, note: PLAIN[w.name] || (Math.abs(s - 0.5) < 0.1 ? 'half and half' : s < 0.5 ? 'mostly this one' : 'mostly the other'), why: long(w.name) + ', ' + Math.round(s * 100) + '% the other', ops: w.ops, how: 'blend', pic, cost, z, name: w.name, share: rd(z, 3) }; if (cost < 0.05 || (k > 1 && cost < 0.15)) break;
      }
      if (!best) continue; best.note = tellBlend(best, out); used[best.name] = (used[best.name] || 0) + 1; prev = Math.max(prev, best.z); out.push(best); const k = { st: clone(best.st), note: best.note, why: best.why, ops: best.ops, how: 'blend', share: best.share }; best.kid = k; if (onKid) onKid(out.length - 1, k);
    }
    const res = out.map(k => k.kid); res.tries = total; return res;
  }

  // ways to slide all the way from a to b: [{name, at(0..1)}], real melts first. Only ways that draw half way
  const flowIn = (o, t) => { o.moves = mvs(o).map(m => m.a !== undefined && m.k !== 'sym' && m.k !== 'echo' ? Object.assign({}, m, { a: +(m.a * t).toFixed(3) }) : m); };      // the bend grows with the slider
  const RUN = { 'half A, half B': (o, t, L) => { if (L) L.y = Math.round(lerp(-85, 70, t)); }, 'half B, half A': (o, t, L) => { if (L) L.x = Math.round(lerp(-85, 85, t)); }, 'A fades to B': (o, t, L) => { if (L) L.y = Math.round(lerp(-120, 100, t)); }, 'B round the edge': (o, t, L) => { if (L) L.size = Math.round(lerp(110, 12, t)); },
    'A with B’s flow': flowIn, 'B with A’s flow': (o, t) => flowIn(o, 1 - t) };
  function morph(a, b, J) {
    const W = ways(a, b), seen = new Set(), O = [];
    W.sort((p, q) => (q.hi - q.lo > 0.6 ? 1 : 0) - (p.hi - p.lo > 0.6 ? 1 : 0) || q.w - p.w);
    for (const w of W) { const name = PLAIN[w.name] || w.name; if (seen.has(name) || O.length > (isArt(a) || isArt(b) ? 9 : 5)) continue; const run = RUN[w.name], at = t => { const o = clone(w.at(lerp(Math.max(w.lo, 0.01), Math.min(w.hi, 0.99), t))); if (o && run) run(o, t, (o.layers || [])[(o.layers || []).length - 1]); return o; }; let ok = false; try { const o = at(0.5); ok = o && usable(o) && !!J.pic(o); } catch (e) {} if (ok) { seen.add(name); O.push({ name, at }); } }
    return O;
  }
  // a plain name for one number of a formula
  // plain name for a number's slider, from what it does to the picture
  function numName(st, q, J) {
    const nm = numName0(st, q); if (nm !== 'shape number' || !J) return nm;
    let a, b; try { a = J.pic(st); b = J.pic(setKnobs(st, [[q, q.v * 1.3]])); graceOf(J, a); graceOf(J, b); } catch (e) { return nm; } const x = a && a.gr, y = b && b.gr; if (!x || !y) return nm;
    const L = [['size', Math.abs(y.size - x.size) / 0.09], ['detail', x.len && y.len ? Math.abs(Math.log(y.len / x.len)) / 0.17 : 0], ['fullness', Math.abs(Math.log((y.ink + 0.01) / (x.ink + 0.01))) / 0.12]].filter(p => isFinite(p[1])).sort((i, j) => j[1] - i[1]);
    return L.length && L[0][1] > 0.35 ? L[0][0] : 'bend';
  }
  function numName0(st, q) { const I = info(st), p0 = I.kind === 'polar' ? petals(st) : null; if (p0 && p0.n > 2 && p0.n < 25) { const p = petals(setKnobs(st, [[q, q.v * 1.25]])); return p && Math.abs(p.wide - p0.wide) / 0.03 >= Math.abs(p.low - p0.low) / 0.06 ? 'petal width' : 'petal depth'; } return { parametric: 'loop size', explicit: 'wave shape' }[I.kind] || 'shape number'; }

  // a name for a saved shape: a word of its own and what it is, like Ember flower. The same shape always gets the same first try
  const WORDS = 'Amber Anise Ash Aspen Autumn Basil Bay Birch Bramble Breeze Briar Brook Cedar Cinder Clay Cloud Clove Cobalt Comet Copper Coral Cove Crimson Dawn Delta Dew Drift Dusk Echo Elm Ember Fable Fawn Feather Fern Finch Fjord Flint Frost Garnet Ginger Glade Golden Grove Harbour Harvest Hazel Heather Heron Hollow Honey Indigo Iris Island Ivory Ivy Jade Jasper Juniper Kelp Lagoon Lantern Lark Laurel Lilac Linen Lunar Maple Marigold Marsh Meadow Mellow Mint Misty Moss Myrtle Nectar North Nova Oak Ochre Olive Onyx Opal Orchard Otter Pebble Pepper Petrel Pine Plum Poppy Prairie Quartz Quiet Rain Raven Reed River Robin Rowan Ruby Rustic Saffron Sage Sandy Scarlet Shadow Silver Sky Slate Solar Sparrow Spruce Storm Summer Sunny Tawny Teal Thistle Thyme Tidal Topaz Umber Velvet Violet Walnut Wild Willow Winter Wren'.split(' ');
  function nameFor(st, taken, fam) {
    const I = info(st), p = I.kind === 'polar' ? petals(st) : null, noun = I.kind === 'art' ? 'drawing' : (fam && fam !== 'Start' ? fam.toLowerCase() : '') || { polar: p && p.n > 2 && p.n < 25 ? 'flower' : 'loop', parametric: 'knot', explicit: 'wave', surface: 'hills', scalar: 'hills', baked: 'mix' }[I.kind] || (I.order > 2 ? 'rosette' : 'pattern');
    let h = 7; for (const c of keyOf(st)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    for (let i = 0; i < WORDS.length; i++) { const n = WORDS[(h + i) % WORDS.length] + ' ' + noun; if (!taken.has(n.toLowerCase())) return n; }
    return WORDS[h % WORDS.length] + ' ' + noun;
  }

  G.MouldEvolve = { artMap: (st, seed, o) => ART().map(st, seed, o, lerpMoves), morph, nameFor, numName, numbers, nudge, GROUPS, LEANS, leans, gauge, target, kid, brood, learn, glide, blend, parts, OPS: Object.keys(OPS), info, keyOf, addMove, setKnob };
})(typeof window !== 'undefined' ? window : globalThis);
