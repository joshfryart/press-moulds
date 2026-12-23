/* Mould maker core: parse an equation, sample it, build heightmaps, mould block, meshes, STL, SVG.
   Port of press-moulds/equation-playground (core.py + geometry.py + clay.py), simplified for a phone. */
(function (G) {
'use strict';
const TWO_PI = 2 * Math.PI;
const AXES = ['x', 'y', 'z', 't', 'theta', 'r'];
const H_EPS = 1e-6;

class EqError extends Error {}

// ------------------------------------------------------------------ parsing
const UNI = { 'π': 'pi', 'θ': 'theta', 'φ': 'phi', 'ϕ': 'phi', 'α': 'alpha', 'β': 'beta', 'ω': 'omega', 'λ': 'lam',
  'μ': 'mu', 'σ': 'sigma', 'τ': 'tau', '²': '^2', '³': '^3', '⁄': '/', '×': '*', '·': '*', '⋅': '*', '−': '-',
  '–': '-', '÷': '/' };
const FRAC = { '½': '(1/2)', '⅓': '(1/3)', '⅔': '(2/3)', '¼': '(1/4)', '¾': '(3/4)', '⅕': '(1/5)', '⅛': '(1/8)' };
const FN = {
  sin: ['Math.sin', 1], cos: ['Math.cos', 1], tan: ['Math.tan', 1], cot: ['F.cot', 1], sec: ['F.sec', 1], csc: ['F.csc', 1],
  asin: ['Math.asin', 1], acos: ['Math.acos', 1], atan: ['Math.atan', 1], atan2: ['Math.atan2', 2],
  arcsin: ['Math.asin', 1], arccos: ['Math.acos', 1], arctan: ['Math.atan', 1],
  sinh: ['Math.sinh', 1], cosh: ['Math.cosh', 1], tanh: ['Math.tanh', 1],
  asinh: ['Math.asinh', 1], acosh: ['Math.acosh', 1], atanh: ['Math.atanh', 1],
  arcsinh: ['Math.asinh', 1], arccosh: ['Math.acosh', 1], arctanh: ['Math.atanh', 1],
  exp: ['Math.exp', 1], log: ['F.log', -2], ln: ['F.log', 1], sqrt: ['Math.sqrt', 1], cbrt: ['Math.cbrt', 1],
  abs: ['Math.abs', 1], Abs: ['Math.abs', 1], floor: ['Math.floor', 1], ceil: ['Math.ceil', 1], ceiling: ['Math.ceil', 1],
  sign: ['Math.sign', 1], sgn: ['Math.sign', 1], Heaviside: ['F.hv', 1], heaviside: ['F.hv', 1],
  min: ['Math.min', 0], max: ['Math.max', 0], Min: ['Math.min', 0], Max: ['Math.max', 0], Mod: ['F.mod', 2], mod: ['F.mod', 2],
};
const CONST = { pi: Math.PI, e: Math.E, E: Math.E };
const F = {
  cot: x => 1 / Math.tan(x), sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x),
  log: (x, b) => b === undefined ? Math.log(x) : Math.log(x) / Math.log(b),
  hv: x => x > 0 ? 1 : x < 0 ? 0 : 0.5,
  mod: (a, b) => a - b * Math.floor(a / b),
  pow(b, e) {
    if (b < 0 && !Number.isInteger(e)) {           // real odd roots: x^(1/3), x^(2/3) ...
      for (const q of [3, 5, 7, 9, 11]) {
        const p = e * q, rp = Math.round(p);
        if (Math.abs(p - rp) < 1e-9) return ((rp & 1) ? -1 : 1) * Math.pow(-b, e);
      }
    }
    return Math.pow(b, e);
  },
};

function normalise(s) {
  s = String(s).replace(/[​-‏⁠-⁤﻿­]/g, '');
  let o = '';
  for (const ch of s) o += UNI[ch] !== undefined ? UNI[ch] : FRAC[ch] !== undefined ? FRAC[ch] : ch;
  return o;
}

function tokenize(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const rest = s.slice(i); let m;
    if ((m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(rest))) {
      const v = parseFloat(m[0]);
      if (!isFinite(v)) throw new EqError('number too large');
      out.push({ t: 'num', v }); i += m[0].length; continue;
    }
    if ((m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(rest))) { out.push({ t: 'id', v: m[0] }); i += m[0].length; continue; }
    if (rest.startsWith('**')) { out.push({ t: 'op', v: '^' }); i += 2; continue; }
    if ('+-*/^,='.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    if ('([{'.includes(c)) { out.push({ t: 'op', v: '(' }); i++; continue; }
    if (')]}'.includes(c)) { out.push({ t: 'op', v: ')' }); i++; continue; }
    throw new EqError('unexpected "' + c + '"');
  }
  return out;
}

class Parser {
  constructor(toks) { this.k = toks; this.i = 0; }
  peek() { return this.k[this.i]; }
  isOp(v) { const t = this.peek(); return t && t.t === 'op' && t.v === v; }
  next() { return this.k[this.i++]; }
  expect(v) { if (!this.isOp(v)) throw new EqError(v === ')' ? 'missing )' : 'expected ' + v); this.i++; }
  startsPrimary() { const t = this.peek(); return t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && t.v === '(')); }
  expr() {
    let a = this.term();
    while (this.isOp('+') || this.isOp('-')) { const o = this.next().v; a = { t: 'bin', o, a, b: this.term() }; }
    return a;
  }
  term() {
    let a = this.unary();
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) { const o = this.next().v; a = { t: 'bin', o, a, b: this.unary() }; }
      else if (this.startsPrimary()) a = { t: 'bin', o: '*', a, b: this.power() };
      else return a;
    }
  }
  unary() {
    if (this.isOp('-')) { this.next(); return { t: 'neg', a: this.unary() }; }
    if (this.isOp('+')) { this.next(); return this.unary(); }
    return this.power();
  }
  power() {
    const b = this.primary();
    if (this.isOp('^')) { this.next(); return { t: 'bin', o: '^', a: b, b: this.unary() }; }
    return b;
  }
  primary() {
    const t = this.next();
    if (!t) throw new EqError('equation ends too soon');
    if (t.t === 'num') return { t: 'num', v: t.v };
    if (t.t === 'op') {
      if (t.v === '(') { const e = this.expr(); this.expect(')'); return e; }
      throw new EqError('unexpected "' + t.v + '"');
    }
    const name = t.v;
    if (FN[name]) {
      let ex = null;
      if (this.isOp('^')) { this.next(); ex = this.primary(); }
      let args;
      if (this.isOp('(')) {
        this.next(); args = [this.expr()];
        while (this.isOp(',')) { this.next(); args.push(this.expr()); }
        this.expect(')');
      } else if (this.startsPrimary() || this.isOp('-')) args = [this.isOp('-') ? this.unary() : this.power()];
      else throw new EqError(name + ' needs a value, like ' + name + '(x)');
      const n = FN[name][1];
      if (n > 0 && args.length !== n) throw new EqError(name + ' takes ' + n + ' value' + (n > 1 ? 's' : ''));
      if (n === -2 && args.length > 2) throw new EqError(name + ' takes 1 or 2 values');
      let node = { t: 'fn', f: name, args };
      if (ex) node = { t: 'bin', o: '^', a: node, b: ex };
      return node;
    }
    if (CONST[name] !== undefined) return { t: 'num', v: CONST[name], c: name };
    return { t: 'var', n: name };
  }
}

function parseSide(s) {
  const toks = tokenize(s);
  if (!toks.length) throw new EqError('one side of the equation is empty');
  const p = new Parser(toks); const e = p.expr();
  if (p.i < toks.length) { const t = toks[p.i]; throw new EqError(t.v === ')' ? 'too many )' : 'unexpected "' + t.v + '"'); }
  return e;
}

function splitTop(text, seps) {
  const parts = []; let depth = 0, cur = '';
  for (const ch of text) {
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    if (depth === 0 && seps.includes(ch)) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts;
}

function parsePart(p) {
  const sides = splitTop(p, '=');
  if (sides.length > 2) throw new EqError('only one = per equation');
  if (sides.length === 1) return [null, parseSide(sides[0])];
  return [parseSide(sides[0]), parseSide(sides[1])];
}

function names(e, s = new Set()) {
  if (!e) return s;
  if (e.t === 'var') s.add(e.n);
  else if (e.t === 'bin') { names(e.a, s); names(e.b, s); }
  else if (e.t === 'neg') names(e.a, s);
  else if (e.t === 'fn') e.args.forEach(a => names(a, s));
  return s;
}
const isVar = (e, n) => e && e.t === 'var' && e.n === n;

function gen(e) {
  switch (e.t) {
    case 'num': return '(' + e.v + ')';
    case 'var': return 'v_' + e.n;
    case 'neg': return '(-' + gen(e.a) + ')';
    case 'fn': return FN[e.f][0] + '(' + e.args.map(gen).join(',') + ')';
    case 'bin': return e.o === '^' ? 'F.pow(' + gen(e.a) + ',' + gen(e.b) + ')' : '(' + gen(e.a) + e.o + gen(e.b) + ')';
  }
}

function compile(e, args) {
  const src = 'return function(' + args.map(a => 'v_' + a).join(',') + '){return ' + gen(e) + ';}';
  return new Function('F', src)(F);
}

function make(text, kind, axes, exprs, domain) {
  const free = new Set();
  exprs.forEach(e => names(e, free));
  const params = [...free].filter(n => !axes.includes(n)).sort();
  const args = axes.concat(params);
  const funcs = exprs.map(e => compile(e, args));
  return { text, kind, axes, params, exprs, funcs, domain };
}

function parse(text) {
  if (text == null || !String(text).trim()) throw new EqError('enter an equation');
  if (String(text).length > 500) throw new EqError('equation too long');
  const parts = splitTop(normalise(text), ',;\n').map(s => s.trim()).filter(Boolean);
  if (!parts.length) throw new EqError('enter an equation');
  if (parts.length > 2) throw new EqError('not supported: more than two equations');
  const parsed = parts.map(parsePart);
  if (parsed.length === 2) {
    const sides = {};
    for (const [l, r] of parsed) {
      const k = isVar(l, 'x') ? 'x' : isVar(l, 'y') ? 'y' : null;
      if (!k || sides[k]) throw new EqError('use x = f(t), y = g(t)');
      const n = names(r);
      if (n.has('x') || n.has('y')) throw new EqError('parametric: right sides must not contain x or y');
      sides[k] = r;
    }
    return make(text, 'parametric', ['t'], [sides.x, sides.y], { t: [0, TWO_PI] });
  }
  const [lhs, rhs] = parsed[0];
  const rn = names(rhs);
  if (lhs) {
    if (isVar(lhs, 'r') && !rn.has('x') && !rn.has('y')) return make(text, 'polar', ['theta'], [rhs], { theta: [0, TWO_PI] });
    if (isVar(lhs, 'z') && !rn.has('z')) return make(text, 'surface', ['x', 'y'], [rhs], { x: [-5, 5], y: [-5, 5] });
    if (isVar(lhs, 'y') && !rn.has('y')) return make(text, 'explicit', ['x'], [rhs], { x: [-10, 10] });
    const all = names(lhs, new Set(rn));
    if (all.has('x') || all.has('y'))
      return make(text, 'implicit', ['x', 'y'], [{ t: 'bin', o: '-', a: lhs, b: rhs }], { x: [-10, 10], y: [-10, 10] });
    throw new EqError('equation needs x or y (or r = f(theta), z = f(x, y))');
  }
  if (rn.has('y')) return make(text, 'implicit', ['x', 'y'], [rhs], { x: [-10, 10], y: [-10, 10] });
  if (!rn.has('x')) {
    const only = ['t', 'theta'].filter(a => rn.has(a));
    if (only.length === 1) return make(text, 'explicit', [only[0]], [rhs], { [only[0]]: [0, TWO_PI] });
  }
  return make(text, 'explicit', ['x'], [rhs], { x: [-10, 10] });
}

// ------------------------------------------------------------------ sampling
function median(a) { const b = Float64Array.from(a).sort(); const n = b.length; return n ? (n & 1 ? b[n >> 1] : 0.5 * (b[n / 2 - 1] + b[n / 2])) : NaN; }
function pct(a, p) { const b = Float64Array.from(a).sort(); if (!b.length) return NaN; const k = (b.length - 1) * p / 100, f = Math.floor(k), c = Math.min(f + 1, b.length - 1); return b[f] + (b[c] - b[f]) * (k - f); }
const fin = Number.isFinite;

function linspace(a, b, n) { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = a + (b - a) * i / (n - 1); return o; }

function polylines(P, breaks) {
  // P: array of [x, y]; breaks[i] true breaks between i and i+1. Returns {lines, closed}
  const lines = [], closed = []; let cur = [];
  const flush = () => { if (cur.length >= 2) { lines.push(cur); closed.push(isClosed(cur)); } cur = []; };
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (!fin(p[0]) || !fin(p[1])) { flush(); continue; }
    cur.push(p);
    if (breaks && i < breaks.length && breaks[i]) flush();
  }
  flush();
  return { lines, closed };
}
function isClosed(L) {
  const a = L[0], b = L[L.length - 1];
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const p of L) { lo[0] = Math.min(lo[0], p[0]); lo[1] = Math.min(lo[1], p[1]); hi[0] = Math.max(hi[0], p[0]); hi[1] = Math.max(hi[1], p[1]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]);
  return L.length > 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1e-6 * diag + 1e-9;
}

function splitJumps1d(y, ymid, breaks) {
  const n = y.length, dy = [];
  for (let i = 0; i < n - 1; i++) { const d = Math.abs(y[i + 1] - y[i]); if (fin(d)) dy.push(d); }
  if (dy.length < 3) return;
  const med = median(dy);
  const ys = Array.from(y).filter(fin);
  const span = Math.max(pct(ys, 95) - pct(ys, 5), 1e-12);
  for (let i = 0; i < n - 1; i++) {
    const d = Math.abs(y[i + 1] - y[i]); if (!fin(d)) continue;
    const big = d > 20 * med + 1e-12 * span, flip = y[i] * y[i + 1] < 0, avg = 0.5 * (y[i] + y[i + 1]);
    const off = !(Math.abs(ymid[i] - avg) <= span);
    const step = d > 5 * med + 1e-12 * span && Math.abs(ymid[i] - avg) > 0.3 * d;
    if ((big && flip) || off || step) breaks[i] = 1;
  }
}
function splitJumps2d(P, breaks) {
  const d = [];
  for (let i = 0; i < P.length - 1; i++) { const v = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); d.push(v); }
  const ok = d.filter(fin); if (ok.length < 3) return;
  const med = median(ok);
  const xs = P.map(p => p[0]).filter(fin), ys = P.map(p => p[1]).filter(fin);
  const diag = Math.max(Math.hypot(pct(xs, 95) - pct(xs, 5), pct(ys, 95) - pct(ys, 5)), 1e-12);
  for (let i = 0; i < d.length; i++) if (fin(d[i]) && d[i] > 50 * med + 1e-12 * diag && d[i] > 0.25 * diag) breaks[i] = 1;
}

function ev(f, args) { try { const v = f(...args); return typeof v === 'number' ? v : NaN; } catch (e) { return NaN; } }

function sample(spec, pv, domain, n = 2000, grid) {   // grid: cells across for x, y formulas (320) and surfaces (220)
  const dom = Object.assign({}, spec.domain, domain || {});
  const P = spec.params.map(p => (pv && fin(+pv[p])) ? +pv[p] : 1);
  const warns = []; let res;
  const k = spec.kind;
  if (k === 'explicit') {
    const a = spec.axes[0], u = linspace(dom[a][0], dom[a][1], n), f = spec.funcs[0];
    const y = new Float64Array(n), ym = new Float64Array(n - 1);
    for (let i = 0; i < n; i++) y[i] = ev(f, [u[i], ...P]);
    for (let i = 0; i < n - 1; i++) ym[i] = ev(f, [0.5 * (u[i] + u[i + 1]), ...P]);
    const br = new Uint8Array(n - 1); splitJumps1d(y, ym, br);
    res = polylines(Array.from(u, (x, i) => [x, y[i]]), br);
  } else if (k === 'parametric' || k === 'polar') {
    const a = spec.axes[0], u = linspace(dom[a][0], dom[a][1], n); const Pt = [];
    for (let i = 0; i < n; i++) {
      if (k === 'parametric') Pt.push([ev(spec.funcs[0], [u[i], ...P]), ev(spec.funcs[1], [u[i], ...P])]);
      else { const r = ev(spec.funcs[0], [u[i], ...P]); Pt.push([r * Math.cos(u[i]), r * Math.sin(u[i])]); }
    }
    const br = new Uint8Array(n - 1); splitJumps2d(Pt, br);
    res = polylines(Pt, br);
  } else if (k === 'implicit') {
    res = implicit(spec, P, dom, grid || 320, warns);
  } else if (k === 'surface') {
    const m = grid || 220, xs = linspace(dom.x[0], dom.x[1], m), ys = linspace(dom.y[0], dom.y[1], m);
    const Z = new Float64Array(m * m); let any = false;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const v = ev(spec.funcs[0], [xs[j], ys[i], ...P]); Z[i * m + j] = v; if (fin(v)) any = true; }
    if (!any) warns.push('no real values in this range');
    return { kind: k, lines: [], closed: [], surf: { xs, ys, Z, m }, warnings: warns };
  }
  if (!res.lines.length && !warns.length) warns.push('nothing to draw in this range');
  return { kind: k, lines: res.lines, closed: res.closed, surf: null, warnings: warns };
}

function implicit(spec, P, dom, m, warns) {
  const xs = linspace(dom.x[0], dom.x[1], m), ys = linspace(dom.y[0], dom.y[1], m), f = spec.funcs[0];
  const Fv = new Float64Array(m * m); let mn = Infinity, mx = -Infinity; const absv = [];
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    const v = ev(f, [xs[j], ys[i], ...P]); Fv[i * m + j] = v;
    if (fin(v)) { mn = Math.min(mn, v); mx = Math.max(mx, v); absv.push(Math.abs(v)); }
  }
  if (!absv.length) { warns.push('no real values in this range'); return { lines: [], closed: [] }; }
  if (mn > 0 || mx < 0) return { lines: [], closed: [] };
  const tol = 0.1 * median(absv) + 1e-12;
  // marching squares; edge points keyed by edge id: horizontal edge (i,j)-(i,j+1) = 2*(i*m+j), vertical (i,j)-(i+1,j) = 2*(i*m+j)+1
  const pts = new Map(); const adj = new Map();
  const ept = (id) => {
    let p = pts.get(id); if (p) return p;
    const c = id >> 1, i = Math.floor(c / m), j = c % m, h = !(id & 1);
    const i2 = h ? i : i + 1, j2 = h ? j + 1 : j;
    const a = Fv[i * m + j], b = Fv[i2 * m + j2], t = a / (a - b);
    p = [xs[j] + (xs[j2] - xs[j]) * t, ys[i] + (ys[i2] - ys[i]) * t]; pts.set(id, p); return p;
  };
  const link = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); };
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < m - 1; j++) {
    const v0 = Fv[i * m + j], v1 = Fv[i * m + j + 1], v2 = Fv[(i + 1) * m + j + 1], v3 = Fv[(i + 1) * m + j];
    if (!(fin(v0) && fin(v1) && fin(v2) && fin(v3))) continue;
    const c = (v0 > 0 ? 1 : 0) | (v1 > 0 ? 2 : 0) | (v2 > 0 ? 4 : 0) | (v3 > 0 ? 8 : 0);
    if (c === 0 || c === 15) continue;
    const eB = 2 * (i * m + j), eT = 2 * ((i + 1) * m + j), eL = 2 * (i * m + j) + 1, eR = 2 * (i * m + j + 1) + 1;
    const segs = {
      1: [[eL, eB]], 2: [[eB, eR]], 3: [[eL, eR]], 4: [[eR, eT]], 6: [[eB, eT]], 7: [[eL, eT]], 8: [[eT, eL]],
      9: [[eT, eB]], 11: [[eT, eR]], 12: [[eR, eL]], 13: [[eR, eB]], 14: [[eB, eL]],
    };
    let s = segs[c];
    if (c === 5 || c === 10) {
      const ctr = (v0 + v1 + v2 + v3) / 4 > 0;
      if (c === 5) s = ctr ? [[eL, eT], [eB, eR]] : [[eL, eB], [eR, eT]];
      else s = ctr ? [[eB, eL], [eT, eR]] : [[eB, eR], [eT, eL]];
    }
    for (const [a, b] of s) link(a, b);
  }
  // walk chains
  const seen = new Set(); const raw = [];
  const walk = (start) => {
    const chain = [start]; seen.add(start); let prev = -1, cur = start;
    for (;;) {
      const nb = adj.get(cur).filter(x => x !== prev && !seen.has(x));
      if (!nb.length) { if (adj.get(cur).includes(start) && chain.length > 2) chain.push(start); break; }
      prev = cur; cur = nb[0]; seen.add(cur); chain.push(cur);
    }
    return chain;
  };
  for (const [id, nb] of adj) if (nb.length === 1 && !seen.has(id)) raw.push(walk(id));
  for (const id of adj.keys()) if (!seen.has(id)) raw.push(walk(id));
  const lines = [], closed = [];
  for (const ch of raw) {
    if (ch.length < 2) continue;
    const L = ch.map(ept);
    let bad = false; const Pm = L.map(p => { const v = ev(f, [p[0], p[1], ...P]); if (!(Math.abs(v) <= tol)) { bad = true; return [NaN, NaN]; } return p; });
    if (bad) { const r = polylines(Pm); lines.push(...r.lines); closed.push(...r.closed); }
    else { lines.push(L); closed.push(ch[0] === ch[ch.length - 1]); }
  }
  return { lines, closed };
}

// ------------------------------------------------------------------ geometry helpers
function edt2(mask, nx, ny) {
  // squared Euclidean distance (in pixels^2) from each pixel to the nearest pixel where mask is 1
  const INF = 1e20, D = new Float64Array(nx * ny);
  const n = Math.max(nx, ny), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const dt = (len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  };
  for (let j = 0; j < nx; j++) {
    for (let i = 0; i < ny; i++) f[i] = mask[i * nx + j] ? 0 : INF;
    dt(ny); for (let i = 0; i < ny; i++) D[i * nx + j] = d[i];
  }
  for (let i = 0; i < ny; i++) {
    for (let j = 0; j < nx; j++) f[j] = D[i * nx + j];
    dt(nx); for (let j = 0; j < nx; j++) D[i * nx + j] = d[j];
  }
  return D;
}

function profile(d, r, h, tanw) {
  if (d >= r) return 0;
  const q = d / r, z = Math.min(h * Math.sqrt(Math.max(0, 1 - q * q)), (r - d) * tanw);
  return z > H_EPS ? z : 0;
}

function fitLines(lines, size) {
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const L of lines) for (const p of L) { lo[0] = Math.min(lo[0], p[0]); lo[1] = Math.min(lo[1], p[1]); hi[0] = Math.max(hi[0], p[0]); hi[1] = Math.max(hi[1], p[1]); }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  const s = span > 1e-12 ? size / span : 1, cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
  return lines.map(L => L.map(p => [(p[0] - cx) * s, (p[1] - cy) * s]));
}

function HM(H, nx, ny, px, info) { return { H, nx, ny, px, info: info || {} }; }

function com(H, nx, ny, x0, y0, px) {
  let w = 0, sx = 0, sy = 0;
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) { const h = H[i * nx + j]; if (h > 0) { w += h; sx += h * j; sy += h * i; } }
  return [x0 + sx / w * px, y0 + sy / w * px];
}

function crop(hm, x0, y0, padmm) {
  const { H, nx, ny, px } = hm; let i0 = ny, i1 = -1, j0 = nx, j1 = -1;
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) if (H[i * nx + j] > 0) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  if (i1 < 0) throw new EqError('nothing to build');
  const k = Math.ceil(padmm / px - 1e-9), nnx = j1 - j0 + 1 + 2 * k, nny = i1 - i0 + 1 + 2 * k;
  const O = new Float32Array(nnx * nny);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) O[(i - i0 + k) * nnx + (j - j0 + k)] = H[i * nx + j];
  return { hm: HM(O, nnx, nny, px, hm.info), x0: x0 + (j0 - k) * px, y0: y0 + (i0 - k) * px, di: i0 - k, dj: j0 - k };
}

const DEF_FORM = { size: 40, sw: 1.8, sh: 1.2, draft: 20, loop: true, loop_od: 5, loop_id: 1.8, loop_h: 1.5, relief: 3 };

function curveHeightmap(lines, opt, px) {
  const r = opt.sw / 2, tanw = Math.tan((90 - opt.draft) * Math.PI / 180);
  if (opt.loop && !(opt.loop_id > 0 && opt.loop_id < opt.loop_od - 0.8)) throw new EqError('loop hole must be at least 0.8 mm smaller than the loop');
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const L of lines) for (const p of L) { lo[0] = Math.min(lo[0], p[0]); lo[1] = Math.min(lo[1], p[1]); hi[0] = Math.max(hi[0], p[0]); hi[1] = Math.max(hi[1], p[1]); }
  if (!fin(lo[0])) throw new EqError('no curve to build');
  let pad = r + 2 * px; if (opt.loop) pad += opt.loop_od + 0.5;
  const x0 = lo[0] - pad, y0 = lo[1] - pad;
  const nx = Math.floor((hi[0] - lo[0] + 2 * pad) / px) + 2, ny = Math.floor((hi[1] - lo[1] + 2 * pad) / px) + 2;
  if (nx * ny > 9e6) throw new EqError('too fine for the phone: make it smaller');
  const D = new Float32Array(nx * ny).fill(1e9);
  const R = r + px;
  for (const L of lines) for (let s = 0; s < L.length - 1; s++) {
    const ax = L[s][0], ay = L[s][1], bx = L[s + 1][0], by = L[s + 1][1];
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
    const ja = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / px)), jb = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R - x0) / px));
    const ia = Math.max(0, Math.floor((Math.min(ay, by) - R - y0) / px)), ib = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + R - y0) / px));
    for (let i = ia; i <= ib; i++) {
      const y = y0 + i * px;
      for (let j = ja; j <= jb; j++) {
        const x = x0 + j * px;
        let t = l2 > 0 ? ((x - ax) * vx + (y - ay) * vy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - ax - t * vx, dy = y - ay - t * vy, d = Math.sqrt(dx * dx + dy * dy), k = i * nx + j;
        if (d < D[k]) D[k] = d;
      }
    }
  }
  let H = new Float32Array(nx * ny); let any = false;
  for (let k = 0; k < H.length; k++) { H[k] = profile(D[k], r, opt.sh, tanw); if (H[k] > 0) any = true; }
  if (!any) throw new EqError('nothing to build');
  let ctr = null;
  if (opt.loop) { const o = addLoop(H, nx, ny, x0, y0, px, opt, tanw); H = o.H; ctr = o.ctr; }
  const c = crop(HM(H, nx, ny, px), x0, y0, 0.5);
  const info = { kind: 'curve', sw: opt.sw, sh: opt.sh, draft: opt.draft };
  if (ctr) { info.loop_rc = [Math.round((ctr[1] - c.y0) / px), Math.round((ctr[0] - c.x0) / px)]; info.loop_id = opt.loop_id; info.loop_od = opt.loop_od; }
  c.hm.info = info;
  return c.hm;
}

function addLoop(Hs, nx, ny, x0, y0, px, opt, tanw) {
  const od = opt.loop_od, idd = opt.loop_id, rh = idd / 2, rc = (od + idd) / 4, rw = (od - idd) / 4;
  const c0 = com(Hs, nx, ny, x0, y0, px); let xc = c0[0];
  const pts = [];
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) if (Hs[i * nx + j] > 0) pts.push([x0 + j * px, y0 + i * px]);
  let H = Hs, ctr = null;
  for (let it = 0; it < 4; it++) {
    const by = c0[1]; let best = -Infinity;
    for (const p of pts) { const lat = p[0] - xc, s = p[1] - by; if (Math.abs(lat) < rh && s > 0) best = Math.max(best, s + Math.sqrt(rh * rh - lat * lat)); }
    if (best === -Infinity) for (const p of pts) { const lat = p[0] - xc, s = p[1] - by; if (Math.abs(lat) < rh) best = Math.max(best, s + Math.sqrt(rh * rh - lat * lat)); }
    if (best === -Infinity) { let top = -Infinity; for (const p of pts) if (p[1] > top) { top = p[1]; xc = p[0]; } best = top - by + rh; }
    ctr = [xc, by + best + px / 2];
    H = Float32Array.from(Hs);
    const ja = Math.max(0, Math.floor((ctr[0] - od / 2 - x0) / px) - 2), jb = Math.min(nx - 1, Math.ceil((ctr[0] + od / 2 - x0) / px) + 2);
    const ia = Math.max(0, Math.floor((ctr[1] - od / 2 - y0) / px) - 2), ib = Math.min(ny - 1, Math.ceil((ctr[1] + od / 2 - y0) / px) + 2);
    for (let i = ia; i <= ib; i++) for (let j = ja; j <= jb; j++) {
      const d = Math.hypot(x0 + j * px - ctr[0], y0 + i * px - ctr[1]), k = i * nx + j;
      H[k] = Math.max(H[k], profile(Math.abs(d - rc), rw, opt.loop_h, tanw));
      if (d < rh) H[k] = 0;
    }
    const xn = com(H, nx, ny, x0, y0, px)[0];
    if (Math.abs(xn - xc) < px) break;
    xc = xn;
  }
  return { H, ctr };
}

function surfaceHeightmap(surf, opt, px) {
  const { xs, ys, Z, m } = surf; const tanw = Math.tan((90 - opt.draft) * Math.PI / 180);
  let fi0 = m, fi1 = -1, fj0 = m, fj1 = -1, zmin = Infinity, zmax = -Infinity;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const v = Z[i * m + j]; if (fin(v)) { fi0 = Math.min(fi0, i); fi1 = Math.max(fi1, i); fj0 = Math.min(fj0, j); fj1 = Math.max(fj1, j); zmin = Math.min(zmin, v); zmax = Math.max(zmax, v); } }
  if (fi1 < 0) throw new EqError('surface is empty (all values undefined)');
  const bx0 = xs[fj0], bx1 = xs[fj1], by0 = ys[fi0], by1 = ys[fi1];
  const span = Math.max(bx1 - bx0, by1 - by0), s = span > 0 ? opt.size / span : 1;
  const w = (bx1 - bx0) * s, h = (by1 - by0) * s;
  const nx = Math.floor(w / px + 0.5) + 1, ny = Math.floor(h / px + 0.5) + 1;
  const dx = (xs[m - 1] - xs[0]) / (m - 1), dy = (ys[m - 1] - ys[0]) / (m - 1);
  const H = new Float32Array(nx * ny), mask = new Uint8Array(nx * ny);
  const hmin = Math.min(0.6, opt.relief);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const fx = (bx0 + j * px / s - xs[0]) / dx, fy = (by0 + i * px / s - ys[0]) / dy;
    const j0 = Math.max(0, Math.min(m - 2, Math.floor(fx))), i0 = Math.max(0, Math.min(m - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - j0)), ty = Math.max(0, Math.min(1, fy - i0));
    let acc = 0, wsum = 0, fw = 0;
    const cs = [[i0, j0, (1 - tx) * (1 - ty)], [i0, j0 + 1, tx * (1 - ty)], [i0 + 1, j0, (1 - tx) * ty], [i0 + 1, j0 + 1, tx * ty]];
    for (const [a, b, wt] of cs) { const v = Z[a * m + b]; if (fin(v)) { acc += v * wt; wsum += wt; fw += wt; } }
    if (fw >= 0.5 && wsum > 0) {
      const t = zmax > zmin ? (acc / wsum - zmin) / (zmax - zmin) : 1;
      H[i * nx + j] = hmin + Math.max(0, Math.min(1, t)) * (opt.relief - hmin); mask[i * nx + j] = 1;
    }
  }
  // draft the footprint edge: distance to outside (padded by one ring of outside)
  const pnx = nx + 2, pny = ny + 2, out = new Uint8Array(pnx * pny).fill(1);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) if (mask[i * nx + j]) out[(i + 1) * pnx + j + 1] = 0;
  const E = edt2(out, pnx, pny);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const k = i * nx + j; if (!mask[k]) continue;
    H[k] = Math.min(H[k], Math.sqrt(E[(i + 1) * pnx + j + 1]) * px * tanw);
    if (H[k] <= H_EPS) H[k] = 0;
  }
  const c = crop(HM(H, nx, ny, px), -w / 2, -h / 2, 0.5);
  c.hm.info = { kind: 'surface', relief: opt.relief, draft: opt.draft };
  return c.hm;
}

// ------------------------------------------------------------------ mould
const DEF_MOULD = { wall: 3, margin: 4, pad: 4, land: 0.8, gutter_w: 1.6, gutter_d: 0.8, chamfer: 0.5, pair: true, gap: 1,
  lid_t: 5, fit: false, fit_w: 60, fit_l: 60, fix_h: 0, custom: false, overflow: true, vents: 4, pockets: true, pocket_land: 0.6, pocket_min: 0.3 };
const VENT_W = 1.2;

function label4(free, nx, ny) {
  const lab = new Int32Array(nx * ny); let n = 0; const st = new Int32Array(nx * ny);
  for (let s = 0; s < nx * ny; s++) {
    if (!free[s] || lab[s]) continue;
    n++; let top = 0; st[top++] = s; lab[s] = n;
    while (top) {
      const k = st[--top], i = (k / nx) | 0, j = k - i * nx;
      if (j > 0 && free[k - 1] && !lab[k - 1]) { lab[k - 1] = n; st[top++] = k - 1; }
      if (j < nx - 1 && free[k + 1] && !lab[k + 1]) { lab[k + 1] = n; st[top++] = k + 1; }
      if (i > 0 && free[k - nx] && !lab[k - nx]) { lab[k - nx] = n; st[top++] = k - nx; }
      if (i < ny - 1 && free[k + nx] && !lab[k + nx]) { lab[k + nx] = n; st[top++] = k + nx; }
    }
  }
  return { lab, n };
}

function cavity(hm, opt) {
  // pad the form by opt.pad, compute relief (gutter, pockets) and vents. Returns D (cavity depth), vents.
  const { px } = hm;
  const k = Math.round(opt.pad / px), nx = hm.nx + 2 * k, ny = hm.ny + 2 * k;
  const H = new Float32Array(nx * ny);
  for (let i = 0; i < hm.ny; i++) for (let j = 0; j < hm.nx; j++) H[(i + k) * nx + j + k] = hm.H[i * hm.nx + j];
  const M = new Uint8Array(nx * ny), free = new Uint8Array(nx * ny);
  for (let s = 0; s < M.length; s++) { M[s] = H[s] > 0 ? 1 : 0; free[s] = 1 - M[s]; }
  const D2 = edt2(M, nx, ny), dist = new Float32Array(nx * ny);
  for (let s = 0; s < M.length; s++) dist[s] = Math.sqrt(D2[s]) * px;
  const { lab, n } = label4(free, nx, ny);
  const outside = new Set();
  for (let j = 0; j < nx; j++) { outside.add(lab[j]); outside.add(lab[(ny - 1) * nx + j]); }
  for (let i = 0; i < ny; i++) { outside.add(lab[i * nx]); outside.add(lab[i * nx + nx - 1]); }
  outside.delete(0);
  let hole = -1;
  if (hm.info.loop_rc) { const r = hm.info.loop_rc[0] + k, c = hm.info.loop_rc[1] + k; if (r >= 0 && r < ny && c >= 0 && c < nx && !M[r * nx + c]) hole = lab[r * nx + c]; }
  const R = new Float32Array(nx * ny); let pockets = 0, enclosed = 0;
  const gd = opt.gutter_d;
  if (opt.pockets) {
    const area = new Float64Array(n + 1);
    for (let s = 0; s < M.length; s++) { const l = lab[s]; if (l && !outside.has(l) && l !== hole && dist[s] > opt.pocket_land) area[l] += px * px; }
    for (let l = 1; l <= n; l++) if (!outside.has(l) && l !== hole) { enclosed++; if (area[l] >= opt.pocket_min) pockets++; }
    for (let s = 0; s < M.length; s++) { const l = lab[s]; if (l && !outside.has(l) && l !== hole && dist[s] > opt.pocket_land && area[l] >= opt.pocket_min) R[s] = gd; }
  }
  const vents = [];
  if (opt.overflow) {
    for (let s = 0; s < M.length; s++) if (outside.has(lab[s]) && dist[s] > opt.land && dist[s] <= opt.land + opt.gutter_w) R[s] = gd;
    // straight vents from the gutter ring to the box edge, one per direction, clear of the form
    const hw = Math.max(1, Math.round(VENT_W / px / 2));
    const ok = new Uint8Array(nx * ny);
    for (let s = 0; s < M.length; s++) ok[s] = (outside.has(lab[s]) && dist[s] > opt.land) ? 1 : 0;
    const ringR = opt.land + opt.gutter_w / 2;
    let ci = 0, cj = 0, cn = 0;
    for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) if (M[i * nx + j]) { ci += i; cj += j; cn++; }
    ci /= cn; cj /= cn;
    const dirs = [['+y', 1, 0], ['-y', -1, 0], ['+x', 0, 1], ['-x', 0, -1]];
    const want = Math.max(0, Math.min(4, opt.vents | 0));
    for (const [name, di, dj] of dirs.slice(0, want)) {
      let best = null;
      for (let i = hw; i < ny - hw; i++) for (let j = hw; j < nx - hw; j++) {
        const s = i * nx + j;
        if (!ok[s] || Math.abs(dist[s] - ringR) > 0.75 * px) continue;
        if (di * (i - ci) + dj * (j - cj) <= 0) continue;
        // path clear?
        let clear = true, len = 0;
        for (let a = i, b = j; a >= 0 && a < ny && b >= 0 && b < nx; a += di, b += dj, len++) {
          for (let w = -hw; w <= hw && clear; w++) { const aa = di ? a : a + w, bb = dj ? b : b + w; if (aa < 0 || aa >= ny || bb < 0 || bb >= nx || !ok[aa * nx + bb]) clear = false; }
          if (!clear) break;
        }
        if (!clear) continue;
        const lat = di ? Math.abs(j - cj) : Math.abs(i - ci), cost = len + 2 * lat;
        if (!best || cost < best.cost) best = { cost, i, j };
      }
      if (best) {
        vents.push({ dir: name, i: best.i, j: best.j });
        for (let a = best.i, b = best.j; a >= 0 && a < ny && b >= 0 && b < nx; a += di, b += dj)
          for (let w = -hw; w <= hw; w++) { const aa = di ? a : a + w, bb = dj ? b : b + w; R[aa * nx + bb] = gd; }
      }
    }
  }
  let hmax = 0; const Dp = new Float32Array(nx * ny);
  for (let s = 0; s < M.length; s++) { Dp[s] = H[s] + R[s]; if (H[s] > hmax) hmax = H[s]; }
  return { D: Dp, nx, ny, px, hmax, vents, pockets, enclosed, H, M, dist };
}

function mould(hm, opt) {
  opt = Object.assign({}, DEF_MOULD, opt || {});
  const cv = cavity(hm, opt), px = hm.px;
  let T = cv.hmax + opt.wall;
  const fixWarn = [];
  if (opt.fix_h > 0) { if (opt.fix_h - cv.hmax < 1) fixWarn.push('only ' + (opt.fix_h - cv.hmax).toFixed(1) + ' mm under the cavity'); T = opt.fix_h; }
  const m0 = Math.round(opt.margin / px), g = Math.round(opt.gap / px), { nx, ny } = cv;
  const ncav = opt.pair ? 2 : 1;
  const warnings = fixWarn;
  const innerX = ncav * nx + (ncav - 1) * g;
  let mx = m0, my = m0;
  if (opt.fit && opt.fit_w > 0 && opt.fit_l > 0) {     // insert must match the press pocket
    const tx = Math.round(opt.fit_w / px) + 1, ty = Math.round(opt.fit_l / px) + 1;
    if (tx < innerX + 2 || ty < ny + 2) warnings.push('too big for the ' + opt.fit_w + ' × ' + opt.fit_l + ' mm insert');
    else { mx = Math.floor((tx - innerX) / 2); my = Math.floor((ty - ny) / 2); }
  }
  const m = my;
  let BY = ny + 2 * my, BX = innerX + 2 * mx, sx = 1, sy = 1;
  if (opt.fit && opt.fit_w > 0 && opt.fit_l > 0 && !warnings.length) {
    BX = Math.max(BX, Math.round(opt.fit_w / px) + 1); BY = Math.max(BY, Math.round(opt.fit_l / px) + 1);
    sx = opt.fit_w / ((BX - 1) * px); sy = opt.fit_l / ((BY - 1) * px);   // exact outside size
  }
  const Z = new Float32Array(BX * BY).fill(T);
  const cr = mx + nx + g;
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const d = cv.D[i * nx + j];
    Z[(m + i) * BX + mx + j] = T - d;
    if (opt.pair) Z[(m + i) * BX + cr + (nx - 1 - j)] = T - d;
  }
  // vents continue through margin to the block edge (or to a shared channel in the gap)
  const hw = Math.max(1, Math.round(VENT_W / px / 2)), vz = T - opt.gutter_d;
  const lower = (i0, i1, j0, j1) => { for (let i = Math.max(0, i0); i <= Math.min(BY - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(BX - 1, j1); j++) { const s = i * BX + j; if (Z[s] > vz) Z[s] = vz; } };
  let gapChan = false;
  const cavs = [{ c0: mx, mir: false }].concat(opt.pair ? [{ c0: cr, mir: true }] : []);
  for (const v of cv.vents) for (const { c0, mir } of cavs) {
    let dir = v.dir; const jj = mir ? nx - 1 - v.j : v.j;
    if (mir && dir === '+x') dir = '-x'; else if (mir && dir === '-x') dir = '+x';
    const I = m + v.i, J = c0 + jj;
    if (dir === '+y') lower(I, BY - 1, J - hw, J + hw);
    if (dir === '-y') lower(0, I, J - hw, J + hw);
    if (dir === '+x') { const end = opt.pair && !mir ? mx + nx + (g >> 1) : BX - 1; lower(I - hw, I + hw, J, end); if (opt.pair && !mir) gapChan = true; }
    if (dir === '-x') { const st = opt.pair && mir ? mx + nx + (g >> 1) : 0; lower(I - hw, I + hw, st, J); if (opt.pair && mir) gapChan = true; }
  }
  if (gapChan) { const gc = mx + nx + (g >> 1); lower(0, BY - 1, gc - hw, gc + hw); }
  let vol = 0; for (let s = 0; s < Z.length; s++) vol += Z[s];
  vol *= px * px;
  if (opt.wall < 2) warnings.push('wall under 2 mm: the block may flex');
  return { Z, nx: BX, ny: BY, px, T, sx, sy, chamfer: opt.chamfer, vol, lid_t: opt.lid_t, vents: cv.vents.length, pockets: cv.pockets,
    enclosed: cv.enclosed, warnings, cav: cv };
}

// ------------------------------------------------------------------ meshes
function gridSolid(Z, nx, ny, px, ch, merge) {
  // heightmap top, vertical sides, chamfered bottom edge, flat fan bottom.
  // merge: equal-height cell blocks become one fan through their perimeter vertices that other parts use (no T-gaps).
  const pos = [], idx = [];
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) pos.push(j * px, i * px, Z[i * nx + j]);
  const id = (i, j) => i * nx + j, cw = nx - 1;
  const used = new Uint8Array(cw * (ny - 1)), act = new Uint8Array(nx * ny), rects = [];
  const flat = (i, j) => { const a = Z[id(i, j)]; return Z[id(i, j + 1)] === a && Z[id(i + 1, j)] === a && Z[id(i + 1, j + 1)] === a; };
  const quad = (i, j) => { const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j + 1), d = id(i + 1, j); idx.push(a, b, c, a, c, d); act[a] = act[b] = act[c] = act[d] = 1; };
  for (let i = 0; i < ny - 1; i++) for (let j = 0; j < nx - 1; j++) {
    if (used[i * cw + j]) continue;
    if (merge && flat(i, j)) {
      const z = Z[id(i, j)]; let w = 1;
      while (j + w < nx - 1 && !used[i * cw + j + w] && flat(i, j + w) && Z[id(i, j + w)] === z) w++;
      let h = 1;
      outer: while (i + h < ny - 1) { for (let q = 0; q < w; q++) if (used[(i + h) * cw + j + q] || !flat(i + h, j + q) || Z[id(i + h, j + q)] !== z) break outer; h++; }
      for (let a = 0; a < h; a++) for (let q = 0; q < w; q++) used[(i + a) * cw + j + q] = 1;
      if (w === 1 && h === 1) { quad(i, j); continue; }
      rects.push([i, j, w, h, z]); act[id(i, j)] = act[id(i, j + w)] = act[id(i + h, j)] = act[id(i + h, j + w)] = 1;
    } else { used[i * cw + j] = 1; quad(i, j); }
  }
  for (let j = 0; j < nx; j++) { act[id(0, j)] = act[id(ny - 1, j)] = 1; }
  for (let i = 0; i < ny; i++) { act[id(i, 0)] = act[id(i, nx - 1)] = 1; }
  for (const [i, j, w, h, z] of rects) {
    const ring = [];
    for (let q = 0; q < w; q++) if (act[id(i, j + q)]) ring.push(id(i, j + q));
    for (let a = 0; a < h; a++) if (act[id(i + a, j + w)]) ring.push(id(i + a, j + w));
    for (let q = w; q > 0; q--) if (act[id(i + h, j + q)]) ring.push(id(i + h, j + q));
    for (let a = h; a > 0; a--) if (act[id(i + a, j)]) ring.push(id(i + a, j));
    if (ring.length === 4) { idx.push(ring[0], ring[1], ring[2], ring[0], ring[2], ring[3]); continue; }
    const ctr = pos.length / 3; pos.push((j + w / 2) * px, (i + h / 2) * px, z);
    for (let q = 0; q < ring.length; q++) idx.push(ctr, ring[q], ring[(q + 1) % ring.length]);
  }
  const rt = [];
  for (let j = 0; j < nx - 1; j++) rt.push(id(0, j));
  for (let i = 0; i < ny - 1; i++) rt.push(id(i, nx - 1));
  for (let j = nx - 1; j > 0; j--) rt.push(id(ny - 1, j));
  for (let i = ny - 1; i > 0; i--) rt.push(id(i, 0));
  const K = rt.length, W = (nx - 1) * px, Hh = (ny - 1) * px, base = pos.length / 3;
  for (let q = 0; q < K; q++) { const v = rt[q]; pos.push(pos[3 * v], pos[3 * v + 1], ch); }
  for (let q = 0; q < K; q++) { const v = rt[q]; pos.push(ch + pos[3 * v] * (W - 2 * ch) / W, ch + pos[3 * v + 1] * (Hh - 2 * ch) / Hh, 0); }
  pos.push(W / 2, Hh / 2, 0);
  const im = q => base + q, il = q => base + K + q, ic = base + 2 * K;
  for (let q = 0; q < K; q++) {
    const n1 = (q + 1) % K;
    idx.push(rt[n1], rt[q], im(q), rt[n1], im(q), im(n1));
    idx.push(im(n1), im(q), il(q), im(n1), il(q), il(n1));
    idx.push(il(n1), il(q), ic);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

function mouldMesh(md, merge) {
  const m = gridSolid(md.Z, md.nx, md.ny, md.px, md.chamfer, merge);
  if (md.sx !== 1 || md.sy !== 1) for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] *= md.sx; m.pos[i + 1] *= md.sy; }
  return m;
}

function boxMesh(w, h, t) {
  const p = [0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0, 0, 0, t, w, 0, t, w, h, t, 0, h, t];
  const f = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  return { pos: new Float32Array(p), idx: new Uint32Array(f) };
}

function stl(mesh) {
  const { pos, idx } = mesh, n = idx.length / 3;
  const buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf);
  const head = 'Mould Maker';
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
  dv.setUint32(80, n, true);
  let o = 84;
  for (let t = 0; t < n; t++) {
    const a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true); o += 12;
    for (const v of [a, b, c]) { dv.setFloat32(o, pos[v], true); dv.setFloat32(o + 4, pos[v + 1], true); dv.setFloat32(o + 8, pos[v + 2], true); o += 12; }
    o += 2;
  }
  return new Uint8Array(buf);
}

function meshVolume(mesh) {
  const { pos, idx } = mesh; let v = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  return v / 6;
}

function edgeCheck(mesh) {
  // every edge used exactly twice, in opposite directions -> closed, consistently oriented
  const { idx } = mesh, e = new Map(); const nv = mesh.pos.length / 3;
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + (k + 1) % 3], key = a * nv + b;
    e.set(key, (e.get(key) || 0) + 1);
  }
  let bad = 0;
  for (const [key, c] of e) { const a = Math.floor(key / nv), b = key % nv; if (c !== 1 || e.get(b * nv + a) !== 1) bad++; }
  return bad;
}

function svg(lines, stroke) {
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const L of lines) for (const p of L) { lo[0] = Math.min(lo[0], p[0]); lo[1] = Math.min(lo[1], p[1]); hi[0] = Math.max(hi[0], p[0]); hi[1] = Math.max(hi[1], p[1]); }
  if (!fin(lo[0])) { lo = [0, 0]; hi = [1, 1]; }
  const m = stroke, x0 = lo[0] - m, y0 = -hi[1] - m, w = hi[0] - lo[0] + 2 * m, h = hi[1] - lo[1] + 2 * m;
  const paths = lines.map(L => {
    let d = 'M' + L.map(p => p[0].toFixed(3) + ' ' + (-p[1]).toFixed(3)).join(' L');
    const a = L[0], b = L[L.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) d += ' Z';
    return '<path d="' + d + '"/>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w.toFixed(3) + 'mm" height="' + h.toFixed(3) + 'mm" viewBox="' +
    [x0, y0, w, h].map(v => v.toFixed(3)).join(' ') + '">\n<g fill="none" stroke="black" stroke-width="' + stroke.toFixed(3) +
    '" stroke-linecap="round" stroke-linejoin="round">\n' + paths.join('\n') + '\n</g>\n</svg>\n';
}

// ------------------------------------------------------------------ clay
function clay(hm, extraPct, density, maxD) {
  let s = 0; for (let k = 0; k < hm.H.length; k++) s += hm.H[k];
  const cavity = s * hm.px * hm.px, c = cavity * (1 + extraPct / 100);
  const ballV = d => Math.PI * d * d * d / 6;
  const n = Math.max(1, Math.ceil(c / ballV(maxD) - 1e-9));
  const d = Math.cbrt(6 * (c / n) / Math.PI);
  return { cavity_mm3: cavity, clay_mm3: c, grams: c / 1000 * density, n, d };
}

// ------------------------------------------------------------------ one-call build
function form(spec, params, domain, fopt, px, n) {
  const smp = sample(spec, params, domain, n);
  let hm, lines = [];
  if (smp.kind === 'surface') hm = surfaceHeightmap(smp.surf, fopt, px);
  else {
    if (!smp.lines.length) throw new EqError(smp.warnings[0] || 'nothing to draw in this range');
    lines = fitLines(smp.lines, fopt.size);
    hm = curveHeightmap(lines, fopt, px);
  }
  return { smp, lines, hm };
}

function checks(hm, fopt, mo, md) {
  const rows = [];
  const add = (ok, what, detail) => rows.push({ ok, what, detail });
  const wmm = (hm.nx - 1) * hm.px, hmm = (hm.ny - 1) * hm.px;
  add(true, 'Size', (wmm - 1).toFixed(1) + ' × ' + (hmm - 1).toFixed(1) + ' mm');
  if (hm.info.kind === 'curve') {
    add(fopt.sw >= 1.0, 'Strand width', fopt.sw.toFixed(1) + ' mm' + (fopt.sw < 1 ? ': under 1 mm may break' : ''));
    if (fopt.loop) add(fopt.loop_id >= 1.2, 'Loop hole', fopt.loop_id.toFixed(1) + ' mm' + (fopt.loop_id < 1.2 ? ': tight for a jump ring' : ''));
  } else add(true, 'Relief height', fopt.relief.toFixed(1) + ' mm');
  add(fopt.draft >= 3, 'Draft angle', fopt.draft.toFixed(0) + '°' + (fopt.draft < 3 ? ': clay may stick' : ''));
  const floor = md ? md.T - md.cav.hmax : mo.wall;
  add(floor >= 2, 'Resin under cavity', floor.toFixed(1) + ' mm' + (floor < 2 ? ': may flex' : ''));
  if (md) {
    for (const w of md.warnings) add(false, 'Insert', w);
    add(true, 'Lower half', ((md.nx - 1) * md.px * md.sx).toFixed(1) + ' × ' + ((md.ny - 1) * md.px * md.sy).toFixed(1) + ' × ' + md.T.toFixed(1) + ' mm');
    if (mo.overflow) add(md.vents > 0, 'Overflow vents', md.vents + (md.vents ? '' : ': no clear path; trim flash by hand'));
    if (md.enclosed) add(true, 'Closed gaps', md.enclosed + (mo.pockets ? ', ' + md.pockets + ' relief pockets' : ''));
  }
  return rows;
}

G.MouldCore = { edt2, parse, sample, form, mould, mouldMesh, gridSolid, boxMesh, stl, svg, clay, checks, meshVolume, edgeCheck, fitLines,
  EqError, DEF_FORM, DEF_MOULD, AXES };
})(typeof window !== 'undefined' ? window : globalThis);
