(function () {
'use strict';
const C = window.MouldCore, GLV = window.MouldGL, RND = window.MouldRandom, P5 = window.V5B;
const $ = s => document.querySelector(s);
const MIX = window.MouldMix;
const EXAMPLES = [
  ['Flower', 'r = a + b cos(k theta)', { a: 1, b: 1, k: 5 }],
  ['Rose', 'r = a*cos(5 theta)', { a: 1 }],
  ['Spirograph', 'x = a cos(t) + cos(b t), y = a sin(t) - sin(b t)', { a: 3, b: 4 }],
  ['Lissajous', 'x = cos(3 t), y = sin(5 t)', {}],
  ['Wave', 'y = a sin(b x)', { a: 1, b: 1 }],
  ['Squircle', 'x^4 + y^4 = r^4', { r: 3 }],
  ['Ring', 'x^2 + y^2 = r^2', { r: 3 }],
  ['Bumps', 'z = a sin(x) cos(y)', { a: 1 }],
  ['Ripples', 'z = cos(a sqrt(x^2 + y^2))', { a: 3 }],
  ['Heart', 'x = 16 sin(t)^3, y = 13 cos(t) - 5 cos(2t) - 2 cos(3t) - cos(4t)', {}],
  ['Butterfly', 'r = exp(sin(theta)) - 2cos(4theta) + sin((2theta - pi)/24)^5', {}],
  // line patterns that fill the whole front (each with its own drawing range)
  ['Chladni', 'cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0', {}, { x: [-3.1416, 3.1416], y: [-3.1416, 3.1416] }],
  ['Two stones', 'cos(5 sqrt((x - 1)^2 + y^2)) + cos(5 sqrt((x + 1)^2 + y^2)) = 0', {}, { x: [-4, 4], y: [-4, 4] }],
  ['Quasicrystal', 'cos(x) + cos(0.309 x + 0.951 y) + cos(-0.809 x + 0.588 y) + cos(-0.809 x - 0.588 y) + cos(0.309 x - 0.951 y) = 0', {}, { x: [-16, 16], y: [-16, 16] }],
  ['Hex weave', 'cos(x) + cos(0.5 x + 0.866 y) + cos(0.5 x - 0.866 y) = -0.95', {}, { x: [-12, 12], y: [-12, 12] }],
  ['Truchet', 'min(sqrt(abs(floor(2 mod(sin(12.99 floor(x) + 78.23 floor(y)) 437.5, 1)) - mod(x, 1))^2 + mod(y, 1)^2), sqrt((1 - abs(floor(2 mod(sin(12.99 floor(x) + 78.23 floor(y)) 437.5, 1)) - mod(x, 1)))^2 + (1 - mod(y, 1))^2)) = 0.5', {}, { x: [-3.5, 3.5], y: [-3.5, 3.5] }],
  ['Inversion', 'sin(6 x / (x^2 + y^2 + 0.5)) sin(6 y / (x^2 + y^2 + 0.5)) = 0', {}, { x: [-3, 3], y: [-3, 3] }],
  ['Hyperbolas', 'sin(1.6 (x^2 - y^2)) sin(3.2 x y) = 0', {}, { x: [-3, 3], y: [-3, 3] }],
  ['Two poles', 'sin(4 atan2(2 y, x^2 + y^2 - 1)) sin(1.5 ln(((x - 1)^2 + y^2 + 0.05) / ((x + 1)^2 + y^2 + 0.05))) = 0', {}, { x: [-3, 3], y: [-3, 3] }],
  ['Sunflower', 'sin(5 atan2(y, x) - 2.5 sqrt(x^2 + y^2)) sin(8 atan2(y, x) + 4 sqrt(x^2 + y^2)) = 0', {}, { x: [-3, 3], y: [-3, 3] }],
  ['Guilloche', 'sin(9 (sqrt(x^2 + y^2) + 0.12 sin(7 atan2(y, x)))) = 0', {}, { x: [-3.2, 3.2], y: [-3.2, 3.2] }],
  ['Moire', 'sin(6 sqrt((x - 0.7)^2 + y^2)) sin(6 sqrt((x + 0.7)^2 + y^2)) = 0', {}, { x: [-3, 3], y: [-3, 3] }],
  ['Disc web', 'sin(3.5 atanh(min(sqrt(x^2 + y^2), 0.95))) sin(6 atan2(y, x)) = 0', {}, { x: [-1, 1], y: [-1, 1] }],
  ['Star lattice', 'sin(x) sin(0.5 x + 0.866 y) sin(0.5 x - 0.866 y) = 0', {}, { x: [-9, 9], y: [-9, 9] }],
];
// clay types are edited on Make (bake.js keeps them in the saved data); before that loads, these two stand in
const CLAY0 = [{ name: 'Polymer clay', dens: 1.35 }, { name: 'Earthenware', dens: 1.7 }];
const clayList = () => (window.MouldBake && window.MouldBake.clays()) || CLAY0;
const clayDens = n => { const L = clayList(); return +(L.find(c => c.name === n) || L[0]).dens || 1.35; };
const COL = { insert: [1, 0.79, 0.16], half: [0.62, 0.58, 0.95], post: [0.37, 0.83, 0.91], piece: [0.96, 0.78, 0.6] };

const DEF = { text: EXAMPLES[0][1], params: Object.assign({}, EXAMPLES[0][2]), domain: {}, page: 'design', view: 'piece',
  ptype: 'pendant', shape: 'V6', top: 'band', style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0,
  ear: 'Arch', extra: 15, clay: 'Polymer clay', inc_half: true, inc_post: false, inc_bed: false, inc_stamp: false, inc_rod: true, inc_wand: false, stamp_mm: 10, stamp_shape: 'round', layers: [], mix_zoom: 100, moves: [], baked: null, art: null, depth1: 'high' };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mould.v5b') || '{}')); } catch (e) { S = Object.assign({}, DEF); }
if (!['piece', 'insert', 'half'].includes(S.view)) S.view = 'piece';
// v6: pendant (one outline) or earring (Dec 21 2026: 16 x 23 mm shapes, one per press). Older saved settings (other types,
// outlines, hole sizes, the old v5b earrings with no ear shape) open as a v6 pendant
const earOk = n => { const e = (P5.earShapes() || []).find(x => x.name === n); return !!e && !e.soon; };
const isEar = st => !!st && st.ptype === 'ear6' && earOk(st.ear);
function settle() { if (!isEar(S)) { S.ptype = 'pendant'; if (!earOk(S.ear)) S.ear = 'Arch'; } S.shape = 'V6'; if (!['band', 'full'].includes(S.top)) S.top = 'band'; }
settle();
const persist = () => { const put = () => localStorage.setItem('mould.v5b', JSON.stringify(S)); try { put(); } catch (e) { try { localStorage.removeItem('mould.evo'); put(); } catch (e2) {} } };
let spec = null, last = null, ready = false;
const viewer = new GLV.Viewer($('#cv'));

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 3200); }
const fmt = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toString();
const busy = (on, msg) => { $('#busy').style.display = on ? 'block' : 'none'; $('#note').textContent = on && msg ? msg : ''; };

// ---------- controls
function slider(host, key, label, lo, hi, step, unit, onch, get, set) {
  get = get || (() => S[key]); set = set || (v => { S[key] = v; });
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<label>${label}<small>${unit || ''}</small></label><input class="num" type="number" inputmode="decimal" step="${step}"><input type="range" min="${lo}" max="${hi}" step="${step}">`;
  const num = row.querySelector('.num'), rng = row.querySelector('[type=range]');
  const show = () => { num.value = fmt(get(), 3); rng.value = get(); };
  rng.addEventListener('input', () => { set(+rng.value); num.value = fmt(+rng.value, 3); onch(); });
  num.addEventListener('change', () => { const v = parseFloat(num.value); if (isFinite(v)) { set(Math.min(hi, Math.max(lo, v))); show(); onch(); } else show(); });
  show(); host.appendChild(row); return row;
}
function toggle(host, key, label, sub, onch) {
  const d = document.createElement('label'); d.className = 'tog';
  d.innerHTML = `<span>${label}${sub ? `<small>${sub}</small>` : ''}</span><span class="sw"><input type="checkbox"><i></i></span>`;
  const cb = d.querySelector('input'); cb.checked = !!S[key];
  cb.addEventListener('change', () => { S[key] = cb.checked; onch(); });
  host.appendChild(d); return d;
}
function chips(host, opts, key, onch) {
  const ch = document.createElement('div'); ch.className = 'chips'; ch.style.margin = '2px 0 8px';
  for (const [v, label] of opts) {
    const b = document.createElement('button'); b.className = 'chip' + (S[key] === v ? ' on' : ''); b.textContent = label;
    b.onclick = () => { S[key] = v; ch.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); onch(); };
    ch.appendChild(b);
  }
  host.appendChild(ch);
}

function buildParamUI() {
  const host = $('#params'); host.innerHTML = '';
  $('#pcard').style.display = spec && spec.params.length ? '' : 'none';
  if (!spec) return;
  for (const p of spec.params) {
    if (!isFinite(S.params[p])) S.params[p] = 1;
    slider(host, p, p, -5, 5, 0.01, '', schedule, () => S.params[p], v => { S.params[p] = v; });
  }
  const dh = $('#domain'); dh.innerHTML = '';
  for (const a of spec.axes) {
    const r = (S.domain[spec.kind] && S.domain[spec.kind][a]) || spec.domain[a];
    const row = document.createElement('div'); row.className = 'dom';
    row.innerHTML = `<b>${a}</b><input class="num" type="number" step="0.1" value="${fmt(r[0], 3)}"><input class="num" type="number" step="0.1" value="${fmt(r[1], 3)}">`;
    const [i0, i1] = row.querySelectorAll('input');
    const ch = () => { const a0 = parseFloat(i0.value), a1 = parseFloat(i1.value); if (isFinite(a0) && isFinite(a1) && a0 !== a1) { S.domain[spec.kind] = Object.assign({}, S.domain[spec.kind], { [a]: [Math.min(a0, a1), Math.max(a0, a1)] }); schedule(); } };
    i0.addEventListener('change', ch); i1.addEventListener('change', ch);
    dh.appendChild(row);
  }
}

// earring shape picker: one tile per outline (grey = needs a wider insert top first, not ready)
function earTile(e, on) {
  const b = document.createElement('button'); b.className = 'etile' + (on ? ' on' : ''); b.disabled = !!e.soon;
  const cv = document.createElement('canvas'), dp = devicePixelRatio || 1; cv.width = 40 * dp; cv.height = 52 * dp;
  const g = cv.getContext('2d'), [x0, y0, x1, y1] = earBox(e), k = Math.min(36 / (x1 - x0), 48 / (y1 - y0)) * dp, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const X = x => cv.width / 2 + (x - cx) * k, Y = y => cv.height / 2 - (y - cy) * k;
  g.beginPath(); e.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.closePath();
  g.fillStyle = e.soon ? '#E2D9C9' : '#C9A57E'; g.fill(); g.lineWidth = dp; g.strokeStyle = e.soon ? '#B8AD9C' : '#8A6A48'; g.stroke();
  g.beginPath(); g.arc(X(e.hole[0]), Y(e.hole[1]), Math.max(1.5 * dp, P5.EAR.R * k), 0, 7); g.fillStyle = '#FBF8F2'; g.fill(); g.stroke();
  b.append(cv, Object.assign(document.createElement('small'), { textContent: e.name + (e.soon ? ' · soon' : '') }));
  b.setAttribute('aria-label', e.name + (e.soon ? ', not ready yet' : ''));
  return b;
}
function buildEarShapeUI(host) {
  const h0 = document.createElement('div'); h0.className = 'lbl'; h0.textContent = 'Earring shape'; host.appendChild(h0);
  const grid = document.createElement('div'); grid.className = 'egrid';
  for (const e of P5.earShapes()) {
    const b = earTile(e, e.name === S.ear);
    if (!e.soon) b.onclick = () => { if (S.ear === e.name) return; S.ear = e.name; buildShapeUI(); buildFilesUI(); schedule(); };
    grid.appendChild(b);
  }
  host.appendChild(grid);
  const th = document.createElement('p'); th.className = 'hint';
  th.textContent = `16 × 23 mm, ${fmt(P5.EAR.T, 1)} mm thick, ${fmt(2 * P5.EAR.R, 1)} mm hook hole. Grey shapes come later: they need a wider insert top first.`;
  host.appendChild(th);
  const h2 = document.createElement('div'); h2.className = 'lbl'; h2.textContent = 'Pattern'; host.appendChild(h2);
  chips(host, [['raised', 'Raised'], ['carved', 'Carved']], 'style', schedule);
  if (S.amp_mm > P5.EAR.A_MAX) S.amp_mm = P5.EAR.A_MAX;
  slider(host, 'amp_mm', 'Relief', 0.2, P5.EAR.A_MAX, 0.05, 'mm', schedule);
}
function buildShapeUI() {
  const host = $('#shapeCard'); host.innerHTML = '';
  if (isEar(S)) { buildEarShapeUI(host); patternSliders(host); return; }
  const h0 = document.createElement('div'); h0.className = 'lbl'; h0.textContent = 'Top of the pendant'; host.appendChild(h0);
  chips(host, [['band', 'Plain band'], ['full', 'Art over the band']], 'top', () => { buildShapeUI(); schedule(); });
  const th = document.createElement('p'); th.className = 'hint';
  th.textContent = S.top === 'full' ? 'The art runs top to bottom, over the cord hole too. No band shows. The clay over the hole stays 1.65 mm or more.'
    : 'A smooth band across the top, over the cord hole. The art sits below it.';
  host.appendChild(th);
  const h2 = document.createElement('div'); h2.className = 'lbl'; h2.textContent = 'Pattern'; host.appendChild(h2);
  chips(host, [['raised', 'Raised'], ['carved', 'Carved']], 'style', schedule);
  slider(host, 'amp_mm', 'Relief', 0.2, 0.8, 0.05, 'mm', schedule);
  patternSliders(host);
}
function patternSliders(host) {
  if (S.art) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = (S.art.map ? 'Made from a map.' : 'Hand drawn.') + ' Size, turn and line width live in the pen studio.'; host.appendChild(p); return; }
  slider(host, 'fill_pct', 'Size', 40, 130, 1, '%', schedule);
  if (spec && spec.kind !== 'surface') slider(host, 'line_mm', 'Line width', 0.4, 2.5, 0.05, 'mm', schedule);
  slider(host, 'rotate_deg', 'Rotate', -180, 180, 1, '°', schedule);
  slider(host, 'off_x', 'Move ←→', -8, 8, 0.1, 'mm', schedule);
  slider(host, 'off_y', 'Move ↓↑', -8, 8, 0.1, 'mm', schedule);
  const cb = document.createElement('button'); cb.className = 'chip'; cb.textContent = 'Center'; cb.style.margin = '8px 0 4px';
  cb.onclick = () => { S.off_x = 0; S.off_y = 0; buildShapeUI(); schedule(); };
  host.appendChild(cb);
  toggle(host, 'mirror', 'Mirror', '', schedule);
}

function buildClayUI() {
  const host = $('#clayCard'); host.innerHTML = '';
  const ch = document.createElement('div'); ch.className = 'chips'; ch.style.margin = '10px 0 0';
  const names = clayList().map(c => c.name); if (!names.includes(S.clay)) S.clay = names[0];
  for (const k of names) {
    const b = document.createElement('button'); b.className = 'chip' + (S.clay === k ? ' on' : ''); b.textContent = k;
    b.onclick = () => { S.clay = k; buildClayUI(); showInfo(); persist(); }; ch.appendChild(b);
  }
  host.appendChild(ch);
  slider(host, 'extra', 'Extra', 0, 50, 1, '%', () => { showInfo(); persist(); });
}
function buildFilesUI() {
  const host = $('#filesCard'); host.innerHTML = '';
  if (isEar(S)) {
    const p = document.createElement('p'); p.className = 'hint'; p.style.margin = '0'; p.textContent = 'Earring insert is always saved: the design face and the hook pin.'; host.appendChild(p);
    toggle(host, 'inc_half', S.ear + ' bottom half', `the knife in the shape of ${S.ear}. Print it once and use it for every ${S.ear} design`, persist);
    toggle(host, 'inc_post', 'Post', 'the one you have fits: no need to print it again', persist);
    return;
  }
  const p = document.createElement('p'); p.className = 'hint'; p.style.margin = '0'; p.textContent = 'Insert is always saved.'; host.appendChild(p);
  toggle(host, 'inc_half', 'v6 bottom half', 'twists onto your handle, with the 2 guide holes for the rod. Same for every v6 design', persist);
  toggle(host, 'inc_post', 'Post', 'the one you have fits: no need to print it again', persist);
  toggle(host, 'inc_rod', 'Hole rod', 'pushes through the guide holes and makes the cord hole. A 2.5 mm steel rod or knitting needle works too', persist);
  const t = document.createElement('div'); t.className = 'lbl'; t.textContent = 'Finishing tools'; host.appendChild(t);
  toggle(host, 'inc_stamp', 'Logo stamp', 'press it into the back while the pendant is still in the mould', () => { persist(); buildFilesUI(); });
  if (S.inc_stamp) {
    slider(host, 'stamp_mm', 'Logo stamp width', 5, 16, 0.5, 'mm', persist);
    chips(host, [['round', 'Round stamp'], ['square', 'Square stamp']], 'stamp_shape', persist);
  }
  toggle(host, 'inc_bed', 'Back bed', 'holds this design face down, rod in the side slots, while you smooth the back', persist);
  toggle(host, 'inc_wand', 'Edge wand', 'rounds the sharp back edge and smooths it', persist);
}

function buildExamples() {
  const host = $('#examples'); host.innerHTML = '';
  for (const [name, text, params, dom] of EXAMPLES) {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = name;
    b.onclick = () => { dropBake(); S.text = text; $('#eq').value = text; S.params = Object.assign({}, S.params, params);
      try { const k = C.parse(text).kind; if (dom) S.domain[k] = JSON.parse(JSON.stringify(dom)); else delete S.domain[k]; } catch (e) {}
      reparse(); };
    host.appendChild(b);
  }
}

// ---------- mix: up to 3 designs on one pendant (layer 1 = the formula above, up to 2 more), fades, bake
let layerSel = 0, padFinal = false, curPad = null;
const esc = s => String(s == null ? '' : s).replace(/[<&]/g, '');
// the formula a saved design really shows (card formula if he set one). Mixed, baked and traced designs keep an old
// base formula in m.text, so cards and listings ask here instead. '' = not known.
function lookForm(name, depth) {
  if ((depth || 0) > 3) return null;
  const db = window.MouldLib ? window.MouldLib.db() : null, m = db && db.moulds.find(x => x.name === name);
  if (m) return formulaOfMould(m, (depth || 0) + 1) || null;
  const ex = EXAMPLES.find(e => e[0] === name); return ex ? ex[1] : null;
}
function formulaOfMould(m, depth) {
  if (!m) return '';
  if (m.card != null && String(m.card).trim()) return String(m.card).trim();
  const st = Object.assign({}, m.state || {}); st.text = m.text || st.text || '';
  return MIX.formulaOf(st, lookForm, depth || 0);
}
function layerFromMould(m) {   // a saved design as a layer; mixed or baked ones come in as fixed lines
  const st = Object.assign({}, DEF, m.state || {}, { text: m.text || (m.state || {}).text });
  if (MIX.drawn(st)) return null;
  if (MIX.own(st)) { const b = MIX.bake(st, 1500); return Object.assign(MIX.newLayer(m.name, st.text, st.params, null, b.lines), { form: formulaOfMould(m) || null }); }
  const sp = C.parse(st.text); if (sp.kind === 'surface') return null;
  return MIX.newLayer(m.name, st.text, st.params, (st.domain || {})[sp.kind]);
}
function randomLayer() {
  for (let k = 0; k < 12; k++) { const r = RND.randomFormula();
    try { const sp = C.parse(r.text); if (sp.kind === 'surface') continue; if (!C.sample(sp, r.params, r.domain, 600).lines.length) continue; return MIX.newLayer('Random', r.text, r.params, r.domain); } catch (e) {} }
  return null;
}
function layerChoices() {     // [label, () => layer] for the picker: Random, saved designs, chips
  const out = [['Random design', randomLayer]];
  const db = window.MouldLib ? window.MouldLib.db() : null;
  if (db) for (const m of db.moulds) {
    const st = m.state || {}, text = m.text || st.text; if (!text) continue;
    try { if (MIX.drawn(st)) continue; if (!MIX.own(st) && C.parse(text).kind === 'surface') continue; } catch (e) { continue; }
    out.push([(m.group && m.group !== 'No group' ? m.group + ': ' : 'Saved: ') + m.name + (MIX.own(st) ? ' (mix)' : ''), () => layerFromMould(m)]);
  }
  for (const [name, text, params, dom] of EXAMPLES) {
    try { if (C.parse(text).kind === 'surface') continue; } catch (e) { continue; }
    out.push(['Chip: ' + name, () => MIX.newLayer(name, text, params, dom)]);
  }
  return out;
}
function layerPicker(label, onpick) {
  const sel = document.createElement('select'); sel.className = 'num'; sel.style.cssText = 'width:100%;min-height:44px;margin:6px 0';
  const ch = layerChoices();
  sel.innerHTML = `<option value="">${esc(label)}</option>` + ch.map((c, i) => `<option value="${i}">${esc(c[0])}</option>`).join('');
  sel.onchange = () => { if (sel.value === '') return; let Ly = null; try { Ly = ch[+sel.value][1](); } catch (e) {} sel.value = ''; if (!Ly) { toast('That design could not be used, try another'); return; } onpick(Ly); };
  return sel;
}
const lsketch = Ly => { try {
  if (Ly.lines) { const cv = document.createElement('canvas'); cv.width = cv.height = 120; drawSketch(cv, { lines: Ly.lines }); return cv.toDataURL('image/png'); }
  return sketch({ text: Ly.text, params: Ly.params, domain: { [C.parse(Ly.text).kind]: Ly.domain } }, 120); } catch (e) { return ''; } };
const DEPTH_OPTS = MIX.DEPTHS.map(d => [d[0], d[1]]);
const depthName = d => d && d !== 'high' ? ', ' + (MIX.DEPTHS.find(x => x[0] === d) || ['', '', 0])[1].toLowerCase() : '';
const winName = Ly => Ly.win === 'fade' ? 'Fades in, ' + ((MIX.DIRS.find(d => d[0] === Ly.dir) || ['', ''])[1]).toLowerCase() : (MIX.WINS.find(w => w[0] === Ly.win) || ['', 'Whole'])[1];
// one tap layouts: set the windows of the first layers, add random designs where a layer is missing
const LAYOUTS = [
  ['Circle in the middle', [{ win: 'circle', size: 40, zoom: 45, x: 0, y: 0 }]],
  ['Top and bottom', [{ win: 'bottom', y: 0, zoom: 100, x: 0 }]],
  ['Left and right', [{ win: 'right', x: 0, zoom: 100, y: 0 }]],
  ['Fade down', [{ win: 'fade', dir: 'tb', y: 0, soft: 70, zoom: 100, blend: 'morph' }]],
  ['Fade from the middle', [{ win: 'fade', dir: 'in', size: 35, soft: 45, x: 0, y: 0, zoom: 100, blend: 'morph' }]],
  ['Three stripes', [{ win: 'band', y: 0, size: 35, zoom: 100, x: 0 }, { win: 'bottom', y: -40, zoom: 100, x: 0 }]],
  ['Two windows', [{ win: 'circle', size: 28, zoom: 30, x: 0, y: 45 }, { win: 'oval', size: 36, zoom: 60, x: 0, y: -45 }]],
  ['Three-way fade', [{ win: 'fade', dir: 'tb', y: 33, soft: 40, zoom: 100, blend: 'morph' }, { win: 'fade', dir: 'tb', y: -33, soft: 40, zoom: 100, blend: 'morph' }]],
];
function useLayout(set) {
  commit();
  set.forEach((o, i) => {
    if (!S.layers[i]) { const Ly = randomLayer(); if (!Ly) return; S.layers.push(Ly); }
    Object.assign(S.layers[i], { turn: 0, ring: o.win !== 'fade', gap: true }, o);
  });
  layerSel = Math.min(1, S.layers.length); buildLayersUI(); schedule();
}
function doBake() {
  let b; try { b = MIX.bake(S, 3000); } catch (e) { toast('Could not bake: ' + e.message); return; }
  commit();
  const names = [S.baked ? 'Earlier bake' : (spec ? 'Formula' : 'Layer 1')].concat(S.layers.map(l => l.name || 'Layer'));
  const forms = MIX.partsOf(S.baked || spec ? S : Object.assign({}, S, { text: '' }), lookForm);   // what the card prints
  S.baked = { id: Date.now().toString(36), lines: b.lines, depths: b.depths, from: names, forms, undo: { layers: S.layers, mix_zoom: S.mix_zoom, rotate_deg: S.rotate_deg, moves: S.moves, baked: S.baked ? { id: S.baked.id, lines: S.baked.lines, depths: S.baked.depths, from: S.baked.from, forms: S.baked.forms } : null } };
  S.layers = []; S.moves = []; S.mix_zoom = 100; S.rotate_deg = 0; layerSel = 0; padFinal = true;
  toast(`Baked into one design: ${b.lines.length} lines` + (b.specks ? `, ${b.specks} tiny bits removed` : ''));
  buildParamUI(); buildShapeUI(); buildLayersUI(); schedule();
}
function unBake() {
  if (!S.baked) return; commit();
  const u = S.baked.undo || {};
  S.layers = u.layers || []; S.mix_zoom = u.mix_zoom || 100; S.rotate_deg = u.rotate_deg || 0; S.moves = u.moves || []; S.baked = u.baked || null; layerSel = 0; padFinal = false;
  buildParamUI(); buildShapeUI(); buildLayersUI(); schedule();
}
function dropBake(typed) { if (!typed) S.moves = []; if (S.art) { S.art = null; drawnUI(); buildShapeUI(); buildLayersUI(); toast('Started a new design. Undo brings the drawing back'); } if (S.baked) { S.baked = null; S.layers = []; toast('Started a new design. Undo brings the baked one back'); } }
const mapNote = a => a.map ? `From a map: ${a.map.name}. ${window.MouldMapCore.credit(a.map).join(', ')}` : '';
const drawnUI = () => { document.body.classList.toggle('drawn', MIX.drawn(S)); const c = $('#drawnCard'); if (c) { c.hidden = !S.art; if (window.MouldPen) window.MouldPen.card(c, S.art); if (S.art && S.art.map && window.MouldMaps && c.lastChild) { c.querySelector('h2').textContent = 'From a map'; const b = document.createElement('button'); b.className = 'chip'; b.id = 'mapsAgain'; b.textContent = 'Change the view'; b.style.cssText = 'display:flex;margin-top:8px'; b.onclick = () => window.MouldMaps.edit(S.art); c.lastChild.append(b); } } };
// shape moves that came with an evolved design (twist, petals, rings...): each can be taken off here
function movesUI() {
  const c = $('#movesCard'); if (!c) return; const m = Array.isArray(S.moves) ? S.moves : []; c.hidden = !m.length || MIX.drawn(S); c.replaceChildren(); if (c.hidden) return;
  const t = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div'); t.textContent = 'Shape moves'; p.className = 'hint'; p.textContent = 'From Evolve. Tap one to take it off.'; row.className = 'chips'; row.style.flexWrap = 'wrap';
  m.forEach((mv, i) => { const b = document.createElement('button'); b.className = 'chip on'; b.textContent = window.MouldMoves.label([mv]) + '  ×'; b.onclick = () => { commit(); S.moves = S.moves.filter((x, k) => k !== i); movesUI(); schedule(); toast('Taken off. Undo brings it back'); }; row.append(b); });
  c.append(t, p, row);
}
function buildLayersUI() {
  drawnUI(); movesUI();
  const host = $('#layersCard'); if (!host) return; host.innerHTML = '';
  if (!Array.isArray(S.layers)) S.layers = [];
  document.body.classList.toggle('baked', !!(S.baked && S.baked.lines));
  if (S.art) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = (S.art.map ? 'This design comes from a map.' : 'This design is drawn by hand.') + ' Mixing works with formula designs. To add more, open the drawing in the pen studio.'; host.append(p); return; }
  const h = document.createElement('h2'); h.style.margin = '0'; h.textContent = S.baked ? 'Baked design' : 'Mix designs'; host.append(h);
  const hint = t => host.append(Object.assign(document.createElement('p'), { className: 'hint', textContent: t }));
  if (!S.baked && spec && spec.kind === 'surface') { hint('Mixing works with line designs. This formula is a z = surface.'); return; }
  if (S.baked) hint(`One fixed design from ${S.baked.from.join(' + ')}. Line width, relief, size and turn still work on the Shape step. You can mix more designs on top of it.`);
  else hint('Put up to 2 more designs on this pendant, in a window or fading in. Then bake them into one design.');
  // quick layouts
  const ql = document.createElement('div'); ql.className = 'chips scroll'; ql.style.margin = '4px -16px 8px';
  for (const [name, set] of LAYOUTS) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = name; b.onclick = () => useLayout(set); ql.append(b); }
  host.append(ql);
  if (layerSel > S.layers.length) layerSel = S.layers.length;
  const grid = document.createElement('div'); grid.className = 'vgrid'; host.append(grid);
  const tile = (i, name, sub, url) => {
    const b = document.createElement('button'); b.className = 'vtile' + (i === layerSel ? ' lsel' : '');
    b.innerHTML = (url ? `<img src="${url}" alt="" style="width:100%;aspect-ratio:1">` : '<div style="aspect-ratio:1"></div>') + `<small><b>${i + 1}. ${esc(name)}</b><br>${esc(sub)}</small>`;
    b.onclick = () => { layerSel = i; buildLayersUI(); }; grid.append(b);
  };
  tile(0, S.baked ? 'Baked' : 'Formula', 'Whole front' + (S.layers.length ? depthName(S.depth1) : ''), sketch(S.baked ? { text: S.text, baked: S.baked } : { text: S.text, params: S.params, domain: S.domain }, 120));
  S.layers.forEach((Ly, i) => tile(i + 1, Ly.name || 'Layer', winName(Ly) + depthName(Ly.depth), lsketch(Ly)));
  if (S.layers.length < MIX.MAX) {
    const add = document.createElement('div'); add.className = 'vtile'; add.style.alignContent = 'center';
    add.append(Object.assign(document.createElement('small'), { textContent: 'Add a design' }), layerPicker('+ Pick one', Ly => { commit(); S.layers.push(Ly); layerSel = S.layers.length; buildLayersUI(); schedule(); }));
    grid.append(add);
  }
  const pad = layerPad(layerSel ? S.layers[layerSel - 1] : null); curPad = pad;
  const panel = document.createElement('div'); panel.style.marginTop = '12px'; host.append(panel);
  const ch2 = () => { pad.draw(); schedule(); };
  const sl = (o, key, label, lo, hi, step, unit) => slider(panel, key, label, lo, hi, step, unit, ch2, () => +o[key] || 0, v => { o[key] = v; });
  const chipRow = (label, opts, get, set) => {
    const lab = document.createElement('div'); lab.className = 'lbl'; lab.textContent = label; panel.append(lab);
    const row = document.createElement('div'); row.className = 'chips'; row.style.margin = '2px 0 8px';
    for (const [v, name] of opts) { const b = document.createElement('button'); b.className = 'chip' + (get() === v ? ' on' : ''); b.textContent = name;
      b.onclick = () => { commit(); set(v); buildLayersUI(); schedule(); }; row.append(b); }
    panel.append(row);
  };
  if (layerSel === 0) {
    if (S.layers.length) {
      panel.append(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'Layer 1 covers the whole front. Fading layers blend into it. Tap a window on the pad to pick its layer.' }));
      sl(S, 'mix_zoom', 'Layer 1 pattern size', 30, 250, 1, '%');
      if (!(S.baked && S.baked.depths)) chipRow('Depth', DEPTH_OPTS, () => S.depth1 || 'high', v => { S.depth1 = v; });
    }
  } else {
    const Ly = S.layers[layerSel - 1];
    const t = document.createElement('div'); t.className = 'eqbar'; t.style.margin = '0';
    t.innerHTML = `<b>Layer ${layerSel + 1}: ${esc(Ly.name || 'Layer')}</b><div class="sp"></div>`;
    const btn = (txt, fn, dis) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = txt; b.disabled = !!dis; b.onclick = fn; t.append(b); };
    btn('Back', () => { commit(); const i = layerSel - 1; [S.layers[i - 1], S.layers[i]] = [S.layers[i], S.layers[i - 1]]; layerSel--; buildLayersUI(); schedule(); }, layerSel < 2);
    btn('Front', () => { commit(); const i = layerSel - 1; [S.layers[i + 1], S.layers[i]] = [S.layers[i], S.layers[i + 1]]; layerSel++; buildLayersUI(); schedule(); }, layerSel >= S.layers.length);
    btn('Remove', () => { commit(); S.layers.splice(layerSel - 1, 1); layerSel = 0; buildLayersUI(); schedule(); });
    panel.append(t);
    panel.append(layerPicker('Swap for another design', N => { commit(); for (const k of ['name', 'text', 'params', 'domain']) Ly[k] = N[k]; if (N.lines) Ly.lines = N.lines; else delete Ly.lines; buildLayersUI(); schedule(); }));
    chipRow('Depth', DEPTH_OPTS, () => Ly.depth || 'high', v => { Ly.depth = v; });
    chipRow('Shows', MIX.WINS, () => Ly.win, v => { Ly.win = v; if (v === 'fade') { Ly.ring = false; if (!Ly.zoom || Ly.zoom < 80) Ly.zoom = 100; } if (['top', 'bottom', 'left', 'right', 'band'].includes(v) && Math.abs(v === 'left' || v === 'right' ? Ly.x : Ly.y) > 60) { Ly.x = 0; Ly.y = 0; } });
    if (Ly.win === 'fade') {
      chipRow('Fade', MIX.DIRS, () => Ly.dir || 'tb', v => { Ly.dir = v; });
      const canMorph = !Ly.lines && spec && spec.kind === 'implicit' && (() => { try { return C.parse(Ly.text).kind === 'implicit'; } catch (e) { return false; } })();
      chipRow('Blend', [['morph', 'Morph lines'], ['dash', 'Dashes']], () => (Ly.blend === 'dash' || !canMorph) ? 'dash' : 'morph', v => { Ly.blend = v; if (v === 'morph' && !canMorph) toast('Morph needs two x, y formulas, like cos(x) + cos(y) = 0'); });
      if (Ly.dir === 'in' || Ly.dir === 'out') sl(Ly, 'size', 'Middle size', 2, 120, 1, '%');
      else if (Ly.dir === 'lr') sl(Ly, 'x', 'Fade place ←→', -90, 90, 1, '%');
      else sl(Ly, 'y', 'Fade place ↓↑', -90, 90, 1, '%');
      sl(Ly, 'soft', 'Fade width', 4, 100, 1, '%');
      sl(Ly, 'zoom', 'Pattern size', 15, 250, 1, '%');
      sl(Ly, 'turn', 'Turn', -180, 180, 1, '°');
    } else {
      if (Ly.win === 'circle' || Ly.win === 'oval') sl(Ly, 'size', 'Window size', 8, 95, 1, '%');
      if (Ly.win === 'band') sl(Ly, 'size', 'Band height', 8, 95, 1, '%');
      sl(Ly, 'zoom', 'Pattern size', 15, 250, 1, '%');
      sl(Ly, 'x', Ly.win === 'left' || Ly.win === 'right' ? 'Split line ←→' : 'Move ←→', -90, 90, 1, '%');
      sl(Ly, 'y', Ly.win === 'top' || Ly.win === 'bottom' ? 'Split line ↓↑' : Ly.win === 'band' ? 'Band place ↓↑' : 'Move ↓↑', -90, 90, 1, '%');
      sl(Ly, 'turn', 'Turn', -180, 180, 1, '°');
      const tg = (key, label, sub) => { const d = document.createElement('label'); d.className = 'tog';
        d.innerHTML = `<span>${label}<small>${sub}</small></span><span class="sw"><input type="checkbox"><i></i></span>`;
        const cb = d.querySelector('input'); cb.checked = !!Ly[key]; cb.onchange = () => { Ly[key] = cb.checked; ch2(); }; panel.append(d); };
      if (Ly.win !== 'all') { tg('ring', 'Line around it', 'a line along the window edge'); tg('gap', 'Clear a gap under it', 'the designs below stop about 0.7 mm short'); }
    }
  }
  // pad + final look
  const pv = document.createElement('div'); pv.className = 'chips'; pv.style.margin = '10px 0 0';
  for (const [v, name] of [[false, 'Layout'], [true, 'Final look']]) { const b = document.createElement('button'); b.className = 'chip' + (padFinal === v ? ' on' : ''); b.textContent = name;
    b.onclick = () => { padFinal = v; buildLayersUI(); }; pv.append(b); }
  host.append(pv, pad.el);
  // bake
  const bk = document.createElement('div'); bk.style.marginTop = '8px';
  if (S.layers.length) {
    const b = document.createElement('button'); b.className = 'big'; b.id = 'bakeMix'; b.textContent = 'Bake into one design'; b.onclick = doBake; bk.append(b);
    bk.append(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'Joins the layers into one set of lines and drops bits too small to press. Undo or Unbake brings the layers back.' }));
  }
  if (S.baked) { const b = document.createElement('button'); b.className = 'big alt'; b.id = 'unbakeMix'; b.textContent = 'Unbake'; b.onclick = unBake; bk.append(b); }
  host.append(bk);
}
// final look: the pendant top as the engine made it, lit from the top left; release spots in red (thin tall lines) and blue (thin deep grooves)
function finalImage(fld, rel) {
  const g = fld.g, { nx, ny, px } = g, H = fld.H2, cv = document.createElement('canvas'); cv.width = nx; cv.height = ny;
  const c = cv.getContext('2d'), im = c.createImageData(nx, ny), d = im.data, L = [-0.5, 0.6, 0.62], ln = Math.hypot(...L);
  for (let r = 0; r < ny; r++) for (let cc = 0; cc < nx; cc++) {
    const k = r * nx + cc, o = 4 * ((ny - 1 - r) * nx + cc);
    if (!fld.M[k]) { d[o + 3] = 0; continue; }
    const gx = (H[Math.min(k + 1, r * nx + nx - 1)] - H[Math.max(k - 1, r * nx)]) / (2 * px), gy = (H[Math.min(k + nx, g.N - 1)] - H[Math.max(k - nx, 0)]) / (2 * px);
    const sh = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / ln / Math.hypot(gx, gy, 1)), t = 0.25 + 0.8 * Math.pow(sh, 1.2);
    let col = [214 * t, 196 * t, 170 * t];
    const m = rel && rel.map ? rel.map[k] : 0;
    if (m === 1) col = [225, 50, 45]; else if (m === 2) col = [45, 120, 245];
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  return { cv, x0: -15.5 - px / 2, y1: (ny - 1) * px - 15.5 + px / 2, w: nx * px, h: ny * px };
}
// layout pad: flat top view of the pendant with the mix. Tap a window to pick its layer, drag to move it, pinch to resize
function layerPad(Ly) {
  const el = document.createElement('canvas'); el.style.cssText = 'width:100%;max-width:340px;aspect-ratio:1;display:block;margin:6px auto;touch-action:none;border-radius:12px;background:var(--stage)';
  let lines = null;
  const frame = () => {   // unit frame -> pendant mm (tool frame), same as the engine
    const o = popt(0.15), s = (+o.art_r) * o.fill_pct / 100, k = 1 - (o.line_mm / s) / 2;
    return { s: s * k, ox: (+o.off_x || 0) + (+o.art_cx || 0), oy: (+o.off_y || 0) + (+o.art_cy || 0), mir: !!o.mirror, lw: +o.line_mm || 0.8 };
  };
  function draw() {
    const W = el.width = el.clientWidth * (devicePixelRatio || 1) || 600, H = el.height = W, g = el.getContext('2d');
    const F = frame(), mm = W / 36, X = u => W / 2 + (F.ox + F.s * (F.mir ? -u : u)) * mm, Y = v => H / 2 - (F.oy - 1.5 + F.s * v) * mm;
    g.clearRect(0, 0, W, H);
    const fld = last && last.b && last.b.field;
    if (fld && padFinal) {
      const fi = finalImage(fld, last.b.info.release);
      g.imageSmoothingEnabled = true; g.drawImage(fi.cv, W / 2 + fi.x0 * mm, H / 2 - (fi.y1 - 1.5) * mm, fi.w * mm, fi.h * mm);
      g.fillStyle = '#F0AE47'; g.font = `${Math.round(W / 26)}px sans-serif`;
      const rs = last.b.info.release; g.fillText(`final look: ${fmt(F.lw, 1)} mm lines` + (rs && rs.spots.length ? ` · ${rs.spots.length} release spot${rs.spots.length > 1 ? 's' : ''}` : ''), W * 0.04, H * 0.96);
      return;
    }
    if (fld) { const gg = fld.g; g.fillStyle = padFinal ? 'rgb(214,196,170)' : 'rgba(200,180,150,.22)';
      for (let q = 0; q < gg.N; q++) if (fld.M[q]) g.fillRect(W / 2 + gg.X[q] * mm, H / 2 - (gg.Y[q] - 1.5) * mm - gg.px * mm, gg.px * mm + 0.6, gg.px * mm + 0.6); }
    if (!lines) try { lines = MIX.sample(S, 900).lines.filter(l => !MIX.isCorner(l)); } catch (e) { lines = []; }
    // fade shading for the picked layer
    if (!padFinal && Ly && Ly.win === 'fade') { const n = 40; g.fillStyle = '#F0AE47';
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = -1 + 2 * (j + 0.5) / n, v = -1 + 2 * (i + 0.5) / n, t = MIX.fadeT(Ly, u, v);
        if (t > 0.02) { g.globalAlpha = t * 0.28; const x0 = X(u - 1 / n), x1 = X(u + 1 / n); g.fillRect(Math.min(x0, x1), Y(v + 1 / n), Math.abs(x1 - x0) + 0.5, Math.abs(Y(v - 1 / n) - Y(v + 1 / n)) + 0.5); } }
      g.globalAlpha = 1; }
    g.strokeStyle = padFinal ? '#6b5238' : (getComputedStyle(document.body).getPropertyValue('--on-stage-muted') || '#999');
    g.lineWidth = padFinal ? Math.max(1, F.lw * mm) : Math.max(1, W / 220); g.lineJoin = g.lineCap = 'round';
    for (const L of lines) { g.beginPath(); L.forEach(([u, v], i) => i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))); g.stroke(); }
    if (!padFinal && Ly && Ly.win !== 'fade') {
      const w = MIX.win(Ly); g.strokeStyle = '#F0AE47'; g.lineWidth = Math.max(2, W / 120); g.setLineDash([W / 50, W / 80]);
      for (const L of (w.t === 'all' ? [[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]] : MIX.ringOf(w))) { g.beginPath(); L.forEach(([u, v], i) => i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))); g.stroke(); }
      g.setLineDash([]);
    }
    g.fillStyle = padFinal ? '#F0AE47' : '#F0AE47'; g.font = `${Math.round(W / 26)}px sans-serif`;
    g.fillText(padFinal ? `final look: ${fmt(F.lw, 1)} mm lines` : Ly ? 'drag to move · pinch to resize' : 'tap a window to pick it', W * 0.04, H * 0.96);
  }
  const toUnit = (cx, cy) => { const r = el.getBoundingClientRect(), F = frame(), W = r.width, mm = W / 36;
    const px = cx - r.left, py = cy - r.top; let u = ((px - W / 2) / mm - F.ox) / F.s; if (F.mir) u = -u; return [u, ((W / 2 - py) / mm + 1.5 - F.oy) / F.s]; };
  const P = new Map(); let pinch = null, moved = false, start = null;
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); pinch = null; if (P.size === 1) start = [e.clientX, e.clientY]; });
  el.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; const old = P.get(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]);
    if (!Ly || padFinal) return;
    if (P.size === 1 && start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 6 && !moved) return;   // still a tap
    const F = frame(), per = (36 / el.clientWidth) / F.s * 100;   // css px -> % of the unit frame
    if (P.size === 1) { Ly.x = Math.max(-90, Math.min(90, Ly.x + (e.clientX - old[0]) * per * (F.mir ? -1 : 1))); Ly.y = Math.max(-90, Math.min(90, Ly.y - (e.clientY - old[1]) * per)); }
    else { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) { const f = d / pinch;
        if (Ly.win === 'circle' || Ly.win === 'oval' || Ly.win === 'band' || (Ly.win === 'fade' && (Ly.dir === 'in' || Ly.dir === 'out'))) Ly.size = Math.max(2, Math.min(120, Ly.size * f));
        else if (Ly.win === 'fade') Ly.soft = Math.max(4, Math.min(100, Ly.soft * f));
        else Ly.zoom = Math.max(15, Math.min(250, Ly.zoom * f)); }
      pinch = d; }
    for (const k of ['x', 'y', 'size', 'zoom', 'soft']) Ly[k] = Math.round(Ly[k]);
    moved = true; draw();
  });
  const up = e => {
    const wasTap = P.size === 1 && !moved && start; P.delete(e.pointerId); pinch = null;
    if (wasTap && e.type === 'pointerup') {   // tap: pick the top layer whose window holds the point
      const [u, v] = toUnit(e.clientX, e.clientY); let pick = 0;
      S.layers.forEach((L2, i) => { if (L2.win === 'fade' ? MIX.fadeT(L2, u, v) > 0.5 : MIX.inWin(MIX.win(L2), u, v)) pick = i + 1; });
      if (pick !== layerSel) { layerSel = pick; buildLayersUI(); }
      return;
    }
    if (!P.size && moved) { moved = false; commit(); buildLayersUI(); schedule(); }
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  requestAnimationFrame(draw);
  return { el, draw: () => { lines = null; draw(); } };
}

// ---------- build
// v6 makes pendants only. Moulds and sales saved before v6 keep their type: these names label them in the shop and lists
const PTYPES = {
  pendant: { name: 'Pendant', many: 'pendants', one: 'pendant', cord: true },
  ear6: { name: 'Earrings', many: 'earrings', one: 'pair', pair: true },
  earring: { name: 'Earrings', many: 'earrings', one: 'pair', pair: true, old: true },
  charm: { name: 'Charm', many: 'charms', one: 'charm', old: true },
  magnet: { name: 'Magnet', many: 'fridge magnets', one: 'fridge magnet', nobail: true, tool: 'magnet', nofind: true, old: true },
  ornament: { name: 'Ornament', many: 'ornaments', one: 'ornament', cord: true, old: true },
  button: { name: 'Button', many: 'buttons', one: 'button', nobail: true, tool: 'button', nofind: true, old: true },
};
const ptypeOf = st => isEar(st) ? PTYPES.ear6 : PTYPES[st && st.ptype] || PTYPES.pendant;
const curKey = () => isEar(S) ? 'EAR:' + S.ear : 'V6';
const sharedNow = () => isEar(S) ? P5.earDie(S.ear) : P5.shared('V6');
const earOf = st => P5.earShapes().find(x => x.name === st.ear);
function earBox(e) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of e.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; }
const buildFor = (st, smp, px, fit) => isEar(st) ? P5.earBuild(smp, optsFor(st, px), fit) : P5.build(smp, optsFor(st, px), fit);
function optsFor(st, px) {
  if (isEar(st)) { const b = earBox(earOf(st));
    return { ear: st.ear, style: st.style, amp_mm: Math.min(st.amp_mm, P5.EAR.A_MAX), line_mm: st.line_mm, fill_pct: st.fill_pct, rotate_deg: MIX.own(st) ? 0 : st.rotate_deg, mirror: st.mirror,
      off_x: st.off_x, off_y: st.off_y, px, art_r: P5.EAR.ART_R, art_cx: (b[0] + b[2]) / 2, art_cy: (b[1] + b[3]) / 2 }; }
  return Object.assign({ style: st.style, amp_mm: st.amp_mm, line_mm: st.line_mm, fill_pct: st.fill_pct, rotate_deg: MIX.own(st) ? 0 : st.rotate_deg, mirror: st.mirror,
    off_x: st.off_x, off_y: st.off_y, px }, P5.v6Opts(st.top));
}
function popt(px) { return optsFor(S, px); }
function domain() { return spec ? S.domain[spec.kind] : null; }
function sampleNow(n) { return MIX.sample(S, n); }

function reparse() {
  movesUI();
  const err = $('#err');
  try { spec = C.parse(S.text); err.textContent = ''; $('#kind').textContent = spec.kind; }
  catch (e) { spec = null; err.textContent = e.message; }
  buildParamUI(); buildShapeUI(); buildLayersUI(); schedule();
}

// undo / redo: every change to the design (formula, sliders, outline, size…) is a step
const snap = () => { const st = Object.assign({}, S); delete st.page; delete st.view; return JSON.stringify(st); };
const hist = [], fut = []; let cur = null, histT = 0;
function commit() {
  clearTimeout(histT); const s = snap();
  if (cur !== null && s !== cur) { hist.push(cur); if (hist.length > 60) hist.shift(); fut.length = 0; }
  cur = s; undoBtns();
}
function undoBtns() { const u = $('#undo'), r = $('#redo'); if (u) u.disabled = !hist.length && snap() === cur; if (r) r.disabled = !fut.length; }

let timer = 0;
function schedule() { clearTimeout(histT); histT = setTimeout(commit, 700); if ($('#undo')) $('#undo').disabled = false; persist(); clearTimeout(timer); busy(true); timer = setTimeout(preview, 160); }

const halfCache = {};
function preview() {
  if (!spec || !ready) { if (!ready) busy(true, 'Setting up v6 parts…'); return; }
  const fresh = !halfCache['blank' + curKey()];
  if (fresh) busy(true, isEar(S) ? 'Setting up earring parts…' : 'Setting up v6 parts…');
  setTimeout(() => {
    try {
      const smp = sampleNow(1500);
      const b = buildFor(S, smp, 0.15, false);
      halfCache['blank' + curKey()] = true;
      if (last && last.b && last.b.face !== b.face) P5.free(last.b.face);   // free the old preview's engine memory
      last = { b, smp }; crashes = 0;
      $('#err').textContent = smp.warnings.join('; ');
      show();
      if (curPad && padFinal && curPad.el.isConnected) curPad.draw();
    } catch (e) { engineFail(e, true); }
    busy(false);
  }, fresh ? 40 : 0);
}
// a bad or heavy formula keeps the last good preview on screen; if the engine itself died, start a new one
let crashes = 0, engineArgs = null;
const plainErr = e => String((e && e.message) || e || 'unknown problem').replace(/\.?\s*Build with -s\w+ for more info\.?/i, '').trim();
function engineFail(e, fromPreview) {
  if (P5.dead(e)) { restartEngine(fromPreview); return; }
  $('#err').textContent = "Can't build this one: " + plainErr(e) + (last ? '. The last good preview stays on screen.' : '');
}
async function restartEngine(retry) {
  if (!engineArgs) { $('#err').textContent = 'The 3D engine stopped. Close and reopen the app.'; return; }
  ready = false; last = null; for (const k of Object.keys(halfCache)) delete halfCache[k];
  crashes++; busy(true, 'Restarting the 3D engine…');
  try {
    await P5.reset(...engineArgs); P5.setDisc(window.V5B_DISC); ready = true;
    if (retry && crashes < 2) { preview(); return; }
    busy(false);
    $('#err').textContent = retry ? 'This formula is too heavy for the 3D engine. Try a smaller range, a lower number in it, or a thinner line. The last good preview stays on screen.'
      : 'The 3D engine ran out of room, so it restarted. Please try again.';
  } catch (e) { busy(false); $('#err').textContent = 'Could not restart the 3D engine. Close and reopen the app.'; }
}

function pieceOf(f) {          // clay pendant: top surface H (+ DZ)
  const { g, H2, M } = f, Hp = new Float32Array(g.N);
  for (let k = 0; k < g.N; k++) Hp[k] = M[k] ? H2[k] + f.dz : 0;
  return GLV.pieceMesh({ H: Hp, nx: g.nx, ny: g.ny, px: g.px });
}
function halfView(b) {         // bottom half cut in half, insert seated, post screwed in
  const key = 'half' + curKey();
  return P5.scoped(() => {
    if (!halfCache[key]) {
      const sp = sharedNow(), M = P5.M.Manifold, keep = M.cube([60, 80, 60]).translate([0, -40, -10]);
      halfCache[key] = { die: P5.meshOf(sp.die.intersect(keep)), post: P5.meshOf(sp.post.intersect(keep)) };
    }
    const h = halfCache[key];
    return [[h.die, COL.half], [P5.meshOf(b.face.intersect(P5.M.Manifold.cube([60, 80, 60]).translate([0, -40, -10]))), COL.insert], [h.post, COL.post]];
  });
}
function show() {
  if (!last) return;
  const b = last.b;
  if (S.view !== 'half' && viewer.mode === 'half') { viewer.mode = ''; viewer.yaw = -0.5; viewer.pitch = 0.75; }
  if (S.view === 'insert') { try { viewer.set(P5.scoped(() => P5.meshOf(P5.flip(b.face, P5.ZB))), COL.insert); } catch (e) { engineFail(e); return; } }
  else if (S.view === 'half') {
    const go = () => { const fresh = viewer.mode !== 'half'; viewer.set(halfView(b)); if (fresh) { viewer.mode = 'half'; viewer.yaw = -1.25; viewer.pitch = 1.25; viewer.draw(); } };
    if (!halfCache['half' + curKey()]) { busy(true, 'Building bottom half…'); setTimeout(() => { try { go(); } catch (e) { engineFail(e); } busy(false); }, 40); }
    else try { go(); } catch (e) { engineFail(e); }
    showInfo(); return;
  } else viewer.set(pieceOf(b.field), COL.piece);
  showInfo();
}

function clayOf(info) {
  const v = info.clay_cm3 * 1000 * (1 + S.extra / 100), g = v / 1000 * clayDens(S.clay);
  return { g, d: Math.cbrt(6 * v / Math.PI) };
}
function sizeOf(field) {         // pendant width and height in mm
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const g = field.g; for (let k = 0; k < g.N; k++) if (field.M[k]) { x0 = Math.min(x0, g.X[k]); x1 = Math.max(x1, g.X[k]); y0 = Math.min(y0, g.Y[k]); y1 = Math.max(y1, g.Y[k]); }
  return [x1 - x0 + g.px, y1 - y0 + g.px];
}
const ICON_OK = '<svg class="ic" aria-label="OK"><use href="#i-check"/></svg>', ICON_NO = '<svg class="ic" aria-label="Check"><use href="#i-alert"/></svg>';
function showInfo() {
  if (!last) return;
  const { info, warn, field } = last.b, cl = clayOf(info);
  const [w, h] = sizeOf(field);
  $('#stat').innerHTML = `<span><b>${fmt(w, 1)}×${fmt(h, 1)}</b> mm</span><span><b>${fmt(cl.g, 1)}</b> g clay</span><span><b>${fmt(info.ml, 1)}</b> ml resin</span>` +
    (warn.length ? `<span class="no"><svg class="ic" style="width:16px;height:16px;vertical-align:-3px"><use href="#i-alert"/></svg> ${warn.length} to check</span>` : '');
  const rows = isEar(S) ? [
    [true, 'Press', `v6 handle, ${S.ear} bottom half (the knife is the earring shape)`],
    [true, 'Earring', `${S.ear}, ${fmt(w, 1)} × ${fmt(h, 1)} mm, ${fmt(info.rim, 1)} mm thick`],
    [info.hookWall >= P5.EAR.WALL_MIN, 'Hook hole', `${fmt(2 * P5.EAR.R, 1)} mm, made by the pin on the insert. Clay ${fmt(info.hookWall, 2)} mm round it`],
    [info.minClay >= 3, 'Thinnest clay', fmt(info.minClay, 2) + ' mm'],
    [info.slope <= 70, 'Steepest wall', fmt(info.slope, 0) + '°'],
  ] : [
    [true, 'Press', 'v6, twist-on bottom half'],
    [true, 'Pendant', `${fmt(w, 1)} × ${fmt(h, 1)} mm, ${fmt(info.rim, 1)} mm thick, ${S.top === 'full' ? 'art over the band' : 'plain band'}`],
    [info.wallTop >= 1.4, 'Cord hole', `${fmt(2 * P5.V6.HR, 1)} mm, side to side. Clay ${fmt(info.wallTop, 2)} mm over it, ${fmt(info.wallBack, 2)} under, ${fmt(info.clayAbove, 1)} above`],
    [info.sheet <= info.rim + 0.1, 'Clay sheet', fmt(info.sheet, 2) + ` mm (rails ${fmt(info.rim - 0.1, 1)})`],
    [info.slope <= 70, 'Steepest wall', fmt(info.slope, 0) + '°'],
    [info.skin >= 0.8, 'Resin over thread', fmt(info.skin, 1) + ' mm'],
  ];
  const rc = info.release || { spots: [], ridges: 0, grooves: 0 };
  rows.push([!rc.spots.length, 'Release', rc.spots.length ? [rc.ridges ? `${rc.ridges} red: thin, tall lines may stick or tear` : '', rc.grooves ? `${rc.grooves} blue: thin, deep grooves may not fill` : ''].filter(Boolean).join('. ') + '. Widen lines, lower the relief, or space lines out.' : 'no thin, deep spots for clay to stick in']);
  for (const m of warn) if (!/sheet|Steep|thread|cord hole|Release/.test(m)) rows.push([false, 'Check', m]);
  for (const m of (last.saveWarn || [])) rows.push([false, 'Saved file', m]);
  const nBad = rows.filter(r => !r[0]).length, sum = $('#checksSum');
  if (sum) { sum.innerHTML = nBad ? `<svg class="ic no"><use href="#i-alert"/></svg><span>${nBad} to check<small class="muted" style="display:block;font-weight:400">Tap to see what</small></span>`
    : `<svg class="ic ok"><use href="#i-check"/></svg><span>Ready to print<small class="muted" style="display:block;font-weight:400">All ${rows.length + 1} checks pass</small></span>`;
    const box = $('#checksBox'); if (box && nBad && !box.dataset.seen) { box.open = true; box.dataset.seen = '1'; } }
  $('#checks').innerHTML = rows.map(([ok, what, d]) => `<tr><td class="${ok ? 'ok' : 'no'}">${ok ? ICON_OK : ICON_NO}</td><td><b>${what}</b> ${d}</td></tr>`).join('') +
    `<tr><td class="ok">${ICON_OK}</td><td><b>Fit + thin lines</b> checked at print quality when saving</td></tr>`;
  const rm = $('#relMap');
  if (rm) { rm.replaceChildren(); if (rc.spots.length && field) {
    const fi = finalImage(field, rc), cv = document.createElement('canvas'), W = 640; cv.width = cv.height = W; cv.style.cssText = 'width:100%;max-width:320px;display:block;margin:8px auto 0;border-radius:12px;background:var(--stage)';
    const g = cv.getContext('2d'), mm = W / 36; g.drawImage(fi.cv, W / 2 + fi.x0 * mm, W / 2 - (fi.y1 - 1.5) * mm, fi.w * mm, fi.h * mm); rm.append(cv); } }
  $('#clay').innerHTML = `<b>${fmt(cl.g, 2)} g</b> clay${isEar(S) ? ' per earring' : ''} · one <b>${fmt(cl.d, 1)} mm</b> ball, or roll a ${fmt(info.sheet, 1)} mm sheet`;
}

// ---------- files
function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; }
const USE = `Hand press v6: print and use
- Print the insert back down, design up. No supports, 0.05 layers.
- Flush the blind thread hole in the back with IPA before curing.
- The insert goes into the v6 bottom half's knife tube from below, narrow end to the guide holes. It must drop in and fall out by its own weight.
- Hold it up, put the post in from the top, screw it in with a coin (clockwise), snug.
- Twist the bottom half onto the handle (2 lugs). Same handle and post as v5b.
- Clay: roll between the 6.9 mm rails. Cornstarch on the insert, the knife and the rod.
- Press the handle down hard, right to the tile.
- Cord hole: push the hole rod in through one guide hole in the side of the bottom half, through the clay and out the other side. Pull it back out with a slight twist.
- Logo: while the pendant is still in the mould, press the logo stamp into the middle of the back.
- Push the post head: the insert slides down 7.8 mm and pushes the pendant out.
- New design: unscrew the post, swap the insert. Bottom half, post, handle and plunger stay.`;
const ROD_USE = `Hole rod
- Print it standing: flat grip on the plate, rod up. No supports.
- It is 2.76 mm and slides through the 3 mm guide holes. A 2.5 mm steel rod or a 2.5 mm knitting needle works too.`;
const STAMP_USE = `Logo stamp
- Print it standing: handle on the plate, logo up. No supports.
- Press it into the middle of the back while the pendant is still in the mould. The logo goes about 0.6 mm in and reads right in the clay (dot bottom right).
- The middle of the back is well below the cord hole, so the hole is safe.`;
const BED_USE = `Back bed
- Print flat side down. No supports.
- Once the pendant is out, put the hole rod back through its cord hole and lay it face down in the bed: the rod rests in the two side slots and keeps the hole round.
- The back stands 0.3 mm above the bed: smooth it with a finger, a roller or the wand's paddle resting on the bed.
- Dust the bed with cornstarch so the face lets go.`;
const WAND_USE = `Edge wand (use it after the pendant is out)
- Blade end: three round notches, marked by dots on the grip. 1 dot = small round (0.8 mm), 2 dots = 1.2 mm, 3 dots = big round (1.6 mm).
- Hold the blade upright, put a notch over the sharp back edge the knife leaves and pull it all the way round. The edge comes out rounded. Light passes, cornstarch helps.
- Paddle end (thin round tip): smooths backs and edges, and lifts a soft pendant off the tile.
- Print lying flat, flat side down.`;
const stl = m => C.stl(P5.tidy(P5.meshOf(m)));
const EAR_USE = `Earring press (v6 handle): print and use
- One earring per press. The bottom half is the knife, in the earring's shape: print it once per shape and use it for every design in that shape.
- Print the bottom half neck down, the insert back down (design and hook pin up). No supports, 0.05 layers.
- Flush the blind thread hole in the back of the insert with IPA before curing.
- The insert goes into the bottom half's knife from below. It must drop in and fall out by its own weight.
- Hold it up, put the post in from the top, screw it in with a coin (clockwise), snug.
- Twist the bottom half onto the handle (2 lugs). Same handle and post as the pendant.
- Clay: roll a 4 mm sheet. Cornstarch on the insert and the knife.
- Press the handle down hard, right to the tile. The pin on the insert makes the hook hole.
- Push the post head: the insert slides down and pushes the earring out. Make two for a pair.
- New design: unscrew the post, swap the insert.`;
function makeEarFiles(step) {
  const smp = sampleNow(4000);
  step('Building insert…');
  const b = P5.earBuild(smp, popt(0.05), true);
  if (b.info.overlap > 1e-3) throw new Error('insert hits the bottom half or post');
  if (b.info.bodies !== 1) throw new Error('insert is not one piece');
  if (last) { last.saveWarn = b.warn.filter(m => /Release/.test(m)); showInfo(); }
  const base = (($('#dname').value || '').trim().replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, '-') || 'earring') + '-' + stamp();
  const files = [[base + '-' + S.ear.toLowerCase() + '-earring-insert.stl', 'model/stl', stl(P5.flip(b.face, P5.ZB))]];
  if (S.inc_half || S.inc_post) {
    step('Building bottom half…');
    const sp = P5.earDie(S.ear);
    if (S.inc_half) files.push([S.ear.toLowerCase() + '-earring-bottom-half.stl', 'model/stl', stl(P5.flip(sp.die, P5.ZDT))]);
    if (S.inc_post) files.push(['v6-post.stl', 'model/stl', stl(P5.flip(sp.post, P5.ZDT + P5.STROKE + P5.HEAD_T))]);
  }
  const cl = clayOf(b.info), i = b.info;
  const notes = [...(S.art ? [mapNote(S.art) || 'Drawn by hand in the pen studio'] : [`Formula: ${S.text}`, `Kind: ${spec.kind}`, `Sliders: ${spec.params.map(p => p + ' = ' + fmt(S.params[p], 3)).join(', ') || 'none'}`]),
    `${S.ear} earring, 16 x 23 mm, ${fmt(i.rim, 1)} mm thick. ${S.style === 'carved' ? 'Carved' : 'Raised'} ${Math.min(S.amp_mm, P5.EAR.A_MAX)} mm, size ${S.fill_pct}%, rotate ${S.rotate_deg} deg, moved ${S.off_x}/${S.off_y} mm${S.mirror ? ', mirrored' : ''}${spec.kind !== 'surface' ? ', line ' + S.line_mm + ' mm' : ''}`,
    `Insert: ${fmt(i.ml, 2)} ml resin, ${b.face.numTri()} triangles. Fit: overlap with bottom half/post ${fmt(i.overlap, 4)} mm3 over the full ${P5.STROKE} mm stroke.`,
    `Hook hole ${fmt(2 * P5.EAR.R, 1)} mm, clay ${fmt(i.hookWall, 2)} mm round it. Thinnest clay ${fmt(i.minClay, 2)} mm. Clay (${S.clay}): ${fmt(cl.g, 2)} g per earring (+${S.extra}%).`,
    ...(b.warn.length ? ['Warnings: ' + b.warn.join(' ')] : []), '', EAR_USE, '', 'Made with Mould Maker, v6 earring press.'].join('\n');
  files.push([base + '-notes.txt', 'text/plain', new TextEncoder().encode(notes + '\n')]);
  return files;
}
function makeFiles(step) {
  if (isEar(S)) return makeEarFiles(step);
  const smp = sampleNow(4000);
  step('Building insert…');
  const b = P5.build(smp, popt(0.05), true);
  if (b.info.overlap > 1e-3) throw new Error('insert hits the bottom half or post');
  if (b.info.wallTop < 1.4) throw new Error(`only ${fmt(b.info.wallTop, 1)} mm of clay over the cord hole: use the plain band or less relief`);
  if (last) { last.saveWarn = b.warn.filter(m => /lines|Grooves/.test(m)); showInfo(); }
  const base = (($('#dname').value || '').trim().replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, '-') || 'v6') + '-' + stamp();
  const files = [[base + '-v6-insert.stl', 'model/stl', stl(P5.flip(b.face, P5.ZB))]];
  if (S.inc_half || S.inc_post) {
    step('Building bottom half…');
    const sp = P5.shared('V6');
    if (S.inc_half) files.push(['v6-bottom-half.stl', 'model/stl', stl(P5.flip(sp.die, P5.ZDT))]);
    if (S.inc_post) files.push(['v6-post.stl', 'model/stl', stl(P5.flip(sp.post, P5.ZDT + P5.STROKE + P5.HEAD_T))]);
  }
  if (S.inc_rod) { step('Building hole rod…'); files.push(['v6-hole-rod.stl', 'model/stl', stl(P5.holeRod())]); }
  let bed = null, logo = null;
  if (S.inc_stamp) { step('Building logo stamp…'); logo = P5.logoStamp(S.stamp_mm, S.stamp_shape); files.push([`logo-stamp-${S.stamp_mm}mm-${S.stamp_shape}.stl`, 'model/stl', stl(logo.tool)]); }
  if (S.inc_bed) { step('Building back bed…'); bed = P5.backBed(b.field, { guide: false, logo: false }); files.push([base + '-back-bed.stl', 'model/stl', stl(bed.bed)]); }
  if (S.inc_wand) { step('Building edge wand…'); files.push(['edge-wand.stl', 'model/stl', stl(P5.wand())]); }
  const cl = clayOf(b.info), i = b.info;
  const notes = [...(S.art ? [mapNote(S.art) || 'Drawn by hand in the pen studio'] : [`Formula: ${S.text}`, `Kind: ${spec.kind}`, `Sliders: ${spec.params.map(p => p + ' = ' + fmt(S.params[p], 3)).join(', ') || 'none'}`]),
    `v6 pendant, ${S.top === 'full' ? 'art over the band' : 'plain band'}. ${S.style === 'carved' ? 'Carved' : 'Raised'} ${S.amp_mm} mm, size ${S.fill_pct}%, rotate ${S.rotate_deg} deg, moved ${S.off_x}/${S.off_y} mm${S.mirror ? ', mirrored' : ''}${spec.kind !== 'surface' ? ', line ' + S.line_mm + ' mm' : ''}`,
    `Insert: ${fmt(i.ml, 2)} ml resin, ${b.face.numTri()} triangles. Fit: overlap with bottom half/post ${fmt(i.overlap, 4)} mm3 over the full ${P5.STROKE} mm stroke.`,
    `Pendant: ${fmt(i.rim, 1)} mm at the rim, sheet ${fmt(i.sheet, 2)} mm. Cord hole ${fmt(2 * P5.V6.HR, 1)} mm side to side: clay ${fmt(i.wallTop, 2)} mm over it, ${fmt(i.wallBack, 2)} mm under it, ${fmt(i.clayAbove, 1)} mm above it. Clay (${S.clay}): ${fmt(cl.g, 2)} g (+${S.extra}%).`,
    ...(b.warn.length ? ['Warnings: ' + b.warn.join(' ')] : []), '', USE, '',
    ...(S.inc_rod ? [ROD_USE, ''] : []),
    ...(logo ? [`Logo stamp ${S.stamp_mm} mm ${S.stamp_shape}: logo ${fmt(logo.logo_mm[0], 1)} x ${fmt(logo.logo_mm[1], 1)} mm, lines ${fmt(logo.line, 2)} mm.`, STAMP_USE, ''] : []),
    ...(bed ? [BED_USE + (bed.warn.length ? '\n' + bed.warn.join(' ') : ''), ''] : []),
    ...(S.inc_wand ? [WAND_USE, ''] : []), 'Made with Mould Maker, v6 press.'].join('\n');
  files.push([base + '-notes.txt', 'text/plain', new TextEncoder().encode(notes + '\n')]);
  return files;
}
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }

function deliver(share) {
  if (!spec || !ready) { toast(ready ? 'Fix the formula first' : 'Still setting up'); return; }
  if (share === 'github' && !(window.MouldGH && MouldGH.ready())) { toast('Set up GitHub first, in Settings'); reveal('#ghCard'); const d = $('#ghCard details'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } return; }
  const btns = [$('#saveFiles'), $('#shareFiles'), $('#ghFiles')]; btns.forEach(b => b.disabled = true);
  const step = m => { $('#saveMsg').textContent = m; };
  step('Building at print quality…');
  setTimeout(async () => {
    try {
      const files = P5.scoped(() => makeFiles(step));
      const msg = share === 'github' ? await MouldGH.send(files, ($('#dname').value || '').trim() || 'v6', step) : sendFiles(files, share);
      step(msg); if (msg) toast(msg);
    } catch (e) { if (P5.dead(e)) { step('The 3D engine ran out of room, so it restarted. Please try again.'); restartEngine(false); } else step((share === 'github' ? 'Not sent: ' : 'Could not build: ') + plainErr(e)); }
    btns.forEach(b => b.disabled = false);
  }, 30);
}

// ---------- sketches: a quick flat drawing of a design, for variations and the mould gallery
function drawSketch(cv, smp) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  if (smp.art) { const n = Math.min(W, H), im = g.createImageData(n, n); im.data.set(window.MouldPenCore.thumb(smp.art, n, P5)); g.putImageData(im, (W - n) >> 1, (H - n) >> 1); return; }
  if (smp.surf) {
    const { Z, m } = smp.surf; let lo = Infinity, hi = -Infinity;
    for (const v of Z) if (isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const im = g.createImageData(m, m), d = im.data;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      const v = Z[(m - 1 - i) * m + j], t = isFinite(v) && hi > lo ? (v - lo) / (hi - lo) : 0, o = 4 * (i * m + j);
      d[o] = 40 + 215 * t; d[o + 1] = 30 + 170 * t; d[o + 2] = 60 + 40 * t; d[o + 3] = isFinite(v) ? 255 : 0;
    }
    const c = document.createElement('canvas'); c.width = c.height = m; c.getContext('2d').putImageData(im, 0, 0);
    g.save(); g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) / 2 - 2, 0, 7); g.clip(); g.drawImage(c, 0, 0, W, H); g.restore();
    return;
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const L of smp.lines) for (const [x, y] of L) if (isFinite(x) && isFinite(y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (!(x1 >= x0)) return;
  const k = (Math.min(W, H) - 12) / Math.max(x1 - x0, y1 - y0, 1e-9), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  g.strokeStyle = '#FFC929'; g.lineWidth = Math.max(1.5, W / 70); g.lineJoin = g.lineCap = 'round';
  for (const L of smp.lines) {
    g.beginPath(); let pen = false;
    for (const [x, y] of L) {
      if (!isFinite(x) || !isFinite(y)) { pen = false; continue; }
      const X = W / 2 + (x - cx) * k, Y = H / 2 - (y - cy) * k;
      pen ? g.lineTo(X, Y) : g.moveTo(X, Y); pen = true;
    }
    g.stroke();
  }
}
const sketchCache = new Map();
function sketch(st, size = 160) {     // saved design -> picture (data URL), or '' if it does not draw
  const key = size + '|' + JSON.stringify([st.text, st.params, st.domain, st.layers || null, st.moves && st.moves.length ? st.moves : null, st.mix_zoom || 100, st.rotate_deg || 0, st.baked ? st.baked.id || st.baked.lines.length : null, st.art ? st.art.id + st.art.data.length + st.art.data.slice(-16) : null]);
  if (sketchCache.has(key)) return sketchCache.get(key);
  let url = '';
  try {
    const smp = MIX.sample(st, 700);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; drawSketch(cv, smp); url = cv.toDataURL('image/png');
  } catch (e) {}
  sketchCache.set(key, url); return url;
}

const fin1 = v => (isFinite(+v) ? +v : 1);

// ---------- one insert from a saved mould design, for the print plate (every design is made as a v6 pendant)
function insertFor(st0) {
  if (!ready) throw new Error('still setting up');
  try { return P5.scoped(() => insertFor0(st0)); }
  catch (e) { if (P5.dead(e)) { restartEngine(false); throw new Error('the 3D engine ran out of room and restarted, please try again'); } throw e; }
}
function insertFor0(st0) {
  const st = Object.assign({}, DEF, st0), sp = C.parse(st.text);
  if (!['band', 'full'].includes(st.top)) st.top = 'band';
  const smp = MIX.sample(st, 4000);
  const b = buildFor(st, smp, 0.05, true);
  if (b.info.overlap > 1e-3) throw new Error('insert hits the bottom half or post');
  return { mesh: P5.tidy(P5.meshOf(P5.flip(b.face, P5.ZB))), ml: b.info.ml, shape: isEar(st) ? 'EAR:' + st.ear : 'V6' };
}
// lay inserts out in rows on the build plate (w x h mm), gap mm apart; returns one mesh, centred on the plate
function plate(meshes, w, h, gap) {   // tries the inserts as they are, then turned sideways (90°), and keeps the way that fits
  const box = (m, rot) => { let a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.pos.length; i += 3) { const x = rot ? -m.pos[i + 1] : m.pos[i], y = rot ? m.pos[i] : m.pos[i + 1], z = m.pos[i + 2];
      a = [Math.min(a[0], x), Math.min(a[1], y), Math.min(a[2], z)]; b = [Math.max(b[0], x), Math.max(b[1], y), Math.max(b[2], z)]; } return [a, b]; };
  const lay = rot => {
    const place = []; let x = 0, y = 0, rowH = 0, W = 0, fit = 0;
    for (const m of meshes) { const [a, b] = box(m, rot), bw = b[0] - a[0], bh = b[1] - a[1];
      if (x > 0 && x + bw > w + 1e-6) { x = 0; y += rowH + gap; rowH = 0; }
      if (bw > w + 1e-6 || y + bh > h + 1e-6) return { fit };
      place.push([x - a[0], y - a[1], -a[2]]); W = Math.max(W, x + bw); x += bw + gap; rowH = Math.max(rowH, bh); fit++; }
    return { fit, place, W, Ht: y + rowH, rot };
  };
  const A = lay(false), B = A.place ? null : lay(true), L = A.place ? A : B;
  if (!L.place) throw new Error(`only ${Math.max(A.fit, B.fit)} fit on a ${w} x ${h} mm plate`);
  const { place, W, Ht, rot } = L, nv = meshes.reduce((s, m) => s + m.pos.length, 0), ni = meshes.reduce((s, m) => s + m.idx.length, 0);
  const pos = new Float32Array(nv), idx = new Uint32Array(ni); let po = 0, io = 0;
  meshes.forEach((m, i) => {
    const [dx, dy, dz] = place[i], base = po / 3;
    for (let k = 0; k < m.pos.length; k += 3) { const x = rot ? -m.pos[k + 1] : m.pos[k], y = rot ? m.pos[k] : m.pos[k + 1];
      pos[po++] = x + dx - W / 2; pos[po++] = y + dy - Ht / 2; pos[po++] = m.pos[k + 2] + dz; }
    for (let k = 0; k < m.idx.length; k++) idx[io++] = m.idx[k] + base;
  });
  return { pos, idx, size: [W, Ht], sideways: !!rot };
}

// ---------- Pendant / Earring switch (Start step)
function ptypeSeg() {
  const ear = isEar(S);
  document.querySelectorAll('#ptypeSeg button').forEach(b => b.classList.toggle('on', (b.dataset.t === 'earring') === ear));
  const pv = document.querySelector('.vtabs .pill[data-v="piece"]'); if (pv) pv.textContent = ear ? 'Earring' : 'Pendant';
}
document.querySelectorAll('#ptypeSeg button').forEach(b => b.onclick = () => {
  const want = b.dataset.t === 'earring'; if (want === isEar(S)) return;
  commit(); S.ptype = want ? 'ear6' : 'pendant'; settle();
  if (want && S.amp_mm > P5.EAR.A_MAX) S.amp_mm = P5.EAR.A_MAX;
  if (last && last.b) P5.free(last.b.face); last = null; ptypeSeg(); buildShapeUI(); buildFilesUI(); schedule();
  toast(want ? `Earring: ${S.ear}. Pick the shape on the Shape step` : 'Pendant');
});
ptypeSeg();

// ---------- hooks for lib.js (mould library, stock and sales)
function sendFiles(files, share) {          // files: [[name, mime, Uint8Array]]; share: false saves, true shares, 'backup' = Backups folder
  const A = window.MouldApp;
  if (!A) { if (share === 'backup') return ''; for (const [name, mime, data] of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; a.click(); } return 'Downloaded ' + files.length + ' files'; }
  A.reset();
  for (const [name, mime, data] of files) {
    A.begin(name, mime);
    for (let i = 0; i < data.length; i += 3 * 1024 * 512) A.chunk(b64(data.subarray(i, i + 3 * 1024 * 512)));
    A.end();
  }
  return (share === 'backup' ? A.saveBackup() : share === 'photos' ? A.savePhotos() : share === 'gallery' ? A.saveGallery() : share ? A.share() : A.save()) || '';
}
window.MouldUI = {
  revive: e => { if (!P5.dead(e)) return false; restartEngine(false); return true; },
  slider, formulaOf: m => formulaOfMould(m),
  useLines: (lines, name) => {        // a traced photo (or other ready lines) becomes the design, like a bake; Unbake/undo bring the old one back
    commit();
    S.baked = { id: Date.now().toString(36), lines, from: [name], forms: [null], undo: { layers: S.layers, mix_zoom: S.mix_zoom, rotate_deg: S.rotate_deg, moves: S.moves, baked: S.baked ? { id: S.baked.id, lines: S.baked.lines, depths: S.baked.depths, from: S.baked.from, forms: S.baked.forms } : null } };
    S.layers = []; S.moves = []; S.mix_zoom = 100; S.rotate_deg = 0; layerSel = 0; padFinal = true;
    toast(`${name}: ${lines.length} lines are now the design. Unbake or undo brings the old one back`);
    buildParamUI(); buildShapeUI(); buildLayersUI(); schedule(); window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  engine: () => ready, DEF,
  useDesign: st => {                  // the Evolve screen hands back a design; undo brings the old one back
    commit(); const u = S.baked && st.baked && S.baked.id === st.baked.id ? S.baked.undo : null;
    for (const k of Object.keys(st)) if (k in DEF) S[k] = st[k]; if (u) S.baked.undo = u;
    S.art = null; layerSel = 0; padFinal = false; settle(); ptypeSeg(); $('#eq').value = S.text; buildShapeUI(); buildFilesUI(); reparse(); commit(); page('design'); window.scrollTo(0, 0);
  },
  peek(art, amp) {          // the pressed clay and the insert for a drawing, without touching the design on screen
    const on = art.on, st = Object.assign({}, S, { ptype: on.ptype, ear: on.ear || S.ear, top: on.top || S.top, baked: null, layers: [], mix_zoom: 100, art, amp_mm: amp, style: 'raised', mirror: false, off_x: 0, off_y: 0, rotate_deg: 0 });
    let b; try { b = buildFor(st, MIX.sample(st, 1500), 0.12, false); if (b.field.ear) { const { g, M, ear } = b.field, r2 = P5.EAR.R ** 2; for (let k = 0; k < g.N; k++) if ((g.X[k] - ear.hole[0]) ** 2 + (g.Y[k] - ear.hole[1]) ** 2 < r2) M[k] = 0; }     // show the hook hole
      return { clay: [pieceOf(b.field), COL.piece], insert: [P5.scoped(() => P5.meshOf(P5.flip(b.face, P5.ZB))), COL.insert] }; }
    catch (e) { if (P5.dead(e)) restartEngine(false); throw e; } finally { if (b && b.face && !(last && last.b && last.b.face === b.face)) try { P5.free(b.face); } catch (e) {} }
  },
  useArt: (art, o) => {               // a pen studio drawing becomes the design; undo brings the old one back
    commit();
    Object.assign(S, { art, baked: null, layers: [], moves: [], mix_zoom: 100, rotate_deg: 0, off_x: 0, off_y: 0, mirror: false, style: 'raised', ptype: art.on.ptype, amp_mm: o.amp });
    if (art.on.ptype === 'ear6') S.ear = art.on.ear; else S.top = art.on.top;
    layerSel = 0; padFinal = false; settle(); if (!spec) { S.text = DEF.text; $('#eq').value = S.text; }
    if (last && last.b) P5.free(last.b.face); last = null;
    ptypeSeg(); buildFilesUI(); reparse(); page('design'); window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  renameClay: (a, b) => { if (S.clay === a) { S.clay = b; persist(); } },
  clayUI: () => { buildClayUI(); if (last) showInfo(); },
  ptype: st => ptypeOf(st), PTYPES,
  state: () => { const st = JSON.parse(JSON.stringify(S)); delete st.page; delete st.view; return st; },
  apply: st => {
    for (const k of Object.keys(DEF)) if (k in st && k !== 'page' && k !== 'view') S[k] = JSON.parse(JSON.stringify(st[k]));
    if (!Array.isArray(st.layers)) S.layers = []; if (!Array.isArray(st.moves)) S.moves = []; layerSel = 0;
    if (!st.art) S.art = null;
    const was = ptypeOf(st);
    if (!isEar(st)) S.ptype = 'pendant';
    settle(); ptypeSeg();
    if (was.old) toast(`Old ${was.name.toLowerCase()} design: opened as a v6 pendant`);
    $("#eq").value = S.text; buildShapeUI(); buildFilesUI(); buildExamples(); reparse(); page("design");
  },
  setName: n => { $('#dname').value = n; },
  name: () => ($('#dname').value || '').trim(),
  toast, sendFiles, page: p => page(p),
  measure: () => last ? { ml: last.b.info.ml, clay_g: clayOf(last.b.info).g, size: sizeOf(last.b.field), clay: S.clay } : null,
  sketch, insertFor, plate, stl: C.stl, ready: () => ready, USE,
};

// ---------- wiring
// Design steps Start / Mix / Shape / Finish sit under Create, with Draw and Roller; a mould's own page sits under Moulds; Settings opens from the gear
const DESIGN = ['design', 'mix', 'shape', 'save'];
const areaOf = p => DESIGN.includes(p) ? 'design' : p === 'mpage' ? 'library' : p;
// bottom nav: Bench (with Print / Press / Cards), Create (with every way to make a design), Moulds, Sell
const navOf = p => DESIGN.includes(p) || p === 'draw' || p === 'roller' || p === 'maps' || p === 'create' ? 'create' : p === 'make' || p === 'bench' ? 'bench' : p === 'mpage' ? 'library' : p;
const TITLE = { create: 'Create', design: 'Design', draw: 'Draw', roller: 'Roller', maps: 'Maps', library: 'Moulds', shop: 'Sell', settings: 'Settings' };
let backTo = 'bench';
function page(p) {
  const was = S.page;
  if (!document.getElementById('p-' + p)) p = 'bench';
  if (window.MouldSheet) window.MouldSheet.close();
  if (window.MouldFull) window.MouldFull.clear();
  if (p !== 'library' && window.MouldLib && window.MouldLib.endPick) window.MouldLib.endPick();
  if (p === 'settings' && was !== 'settings') backTo = was || 'bench';
  S.page = p; persist();
  if (DESIGN.includes(p)) try { localStorage.setItem('mould.lastDesign', p); } catch (e) {}
  document.body.dataset.area = areaOf(p); document.body.dataset.page = p;
  document.querySelectorAll('#steps button').forEach(b => { b.classList.toggle('on', b.dataset.p === p); b.setAttribute('aria-selected', b.dataset.p === p); });
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.nav === navOf(p)));
  const mk = document.querySelector('.mark'); if (mk) mk.textContent = TITLE[p] || 'Mould Maker';
  document.querySelectorAll('.page').forEach(s => s.classList.toggle('on', s.id === 'p-' + p));
  if (was !== p && (areaOf(was) !== areaOf(p) || !DESIGN.includes(p))) window.scrollTo(0, 0);
  if (p === 'draw' && window.MouldPen) window.MouldPen.home();
  if (p === 'roller' && window.MouldRoller) window.MouldRoller.home();
  if (p === 'maps' && window.MouldMaps) window.MouldMaps.home();
  if (window.MouldLib) { if (!DESIGN.includes(p)) window.MouldLib.renderAll(); else if (p === 'save' && window.MouldLib.renderLibSave) window.MouldLib.renderLibSave(); }
}
document.querySelectorAll('#steps button').forEach(b => b.onclick = () => page(b.dataset.p));
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { page(b.dataset.nav); if (b.dataset.nav === 'shop') setTab('shop', 'today'); });
$('#find').onclick = () => { page('library'); const f = document.querySelector('#libFind'); if (f) f.focus(); };
$('#gear').onclick = () => page(S.page === 'settings' ? backTo : 'settings');
$('#setBack').onclick = () => page(backTo);
// tabs inside a page (Make: Print / Press / Cards, Shop: Today / Sales / Money / Stock); the last one picked stays
function setTab(group, name) {
  const bar = document.querySelector(`.tabs[data-tabs="${group}"]`); if (!bar) return;
  const btns = [...bar.querySelectorAll('button')];
  if (!btns.some(b => b.dataset.sub === name)) name = btns[0].dataset.sub;
  btns.forEach(b => { const on = b.dataset.sub === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  bar.closest('.page').querySelectorAll('[data-tab]').forEach(e => e.classList.toggle('tabhide', e.dataset.tab !== name));
  try { localStorage.setItem('mould.tab.' + group, name); } catch (e) {}
}
document.querySelectorAll('.tabs[data-tabs]').forEach(bar => {
  const g = bar.dataset.tabs;
  bar.querySelectorAll('button').forEach(b => b.onclick = () => { setTab(g, b.dataset.sub); window.scrollTo(0, 0); });
  setTab(g, localStorage.getItem('mould.tab.' + g) || '');
});
// show a card wherever it lives: its page, its tab, any folded section around it
function reveal(sel) {
  const el = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!el) return null;
  const pg = el.closest('.page'); if (pg && S.page !== pg.id.slice(2)) page(pg.id.slice(2));
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    if (e.dataset && e.dataset.tab) { const bar = e.closest('.page').querySelector('.tabs[data-tabs]'); if (bar) setTab(bar.dataset.tabs, e.dataset.tab); }
    if (e.tagName === 'DETAILS') e.open = true;
  }
  return el;
}
window.MouldNav = { reveal, setTab, page: p => page(p) };
// Android Back: close a sheet or the market screen, leave Settings or a mould's page, step back through a design to Create, then to Bench; only then leave the app.
window.MouldBack = () => {
  if (window.MouldSheet && window.MouldSheet.close()) return true;
  if (window.MouldFull && window.MouldFull.back()) return true;
  if (window.MouldExplore && window.MouldExplore.back()) return true;
  if (window.MouldPenBack && window.MouldPenBack()) return true;
  const mk = document.querySelector('#market .mhead .chip'); if (mk) { mk.click(); return true; }
  if (S.page === 'settings') { page(backTo); return true; }
  if (S.page === 'mpage') { page('library'); return true; }
  if (DESIGN.includes(S.page)) { page(S.page === 'design' ? 'create' : 'design'); return true; }
  if (S.page === 'maps' && window.MouldMaps && window.MouldMaps.back()) return true;
  if (S.page === 'draw' || S.page === 'roller' || S.page === 'maps') { page('create'); return true; }
  if (S.page !== 'bench') { page('bench'); return true; }
  return false;
};
// Look: Auto (follows the phone), Light, Dark
const LOOKS = { auto: 'Auto, follows the phone', light: 'Light', dark: 'Dark' };
function applyLook() {
  const L = localStorage.getItem('mould.look') || 'auto', A = window.MouldApp;
  const dark = L === 'dark' || (L === 'auto' && (A && A.isNight ? A.isNight() : matchMedia('(prefers-color-scheme: dark)').matches));
  document.documentElement.dataset.look = dark ? 'dark' : 'light';
  try { if (A && A.setBars) A.setBars(dark); } catch (e) {}
}
function buildLookUI() {
  const host = $('#setLook'); if (!host) return; host.innerHTML = '';
  const t = document.createElement('h2'); t.textContent = 'Look'; host.append(t);
  const L = localStorage.getItem('mould.look') || 'auto', ch = document.createElement('div'); ch.className = 'chips';
  for (const [k, name] of [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]) {
    const b = document.createElement('button'); b.className = 'chip' + (k === L ? ' on' : ''); b.textContent = name;
    b.onclick = () => { try { localStorage.setItem('mould.look', k); } catch (e) {} applyLook(); buildLookUI(); toast('Look: ' + LOOKS[k]); };
    ch.append(b);
  }
  const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Auto follows the phone: dark at night, light in the day.';
  host.append(ch, p);
}
buildLookUI();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
window.MouldLook = applyLook;
applyLook();
document.querySelectorAll('.vtabs .pill').forEach(b => b.onclick = () => {
  S.view = b.dataset.v; persist();
  document.querySelectorAll('.vtabs .pill').forEach(x => x.classList.toggle('on', x === b)); show();
});
$('#reset').onclick = () => viewer.reset();
$('#rand').onclick = () => {
  commit();
  let r = null;
  for (let k = 0; k < 6; k++) {          // skip the rare one that gives nothing to draw
    r = RND.randomFormula();
    try {
      const sp = C.parse(r.text), sm = C.sample(sp, r.params, r.domain, 600);
      if (sm.kind === 'surface' ? !Array.prototype.some.call(sm.surf.Z, isFinite) : !sm.lines.length) throw 0;
      break;
    } catch (e) { r = null; }
  }
  if (!r) return;
  dropBake(); S.text = r.text; $('#eq').value = r.text; S.params = Object.assign({}, S.params, r.params);
  const sp = C.parse(r.text); if (r.domain) S.domain[sp.kind] = r.domain; else delete S.domain[sp.kind];
  reparse();
};
function restore(snapTxt) {
  const st = JSON.parse(snapTxt);
  for (const k of Object.keys(DEF)) if (k in st) S[k] = st[k];
  if (!Array.isArray(st.layers)) S.layers = []; if (!Array.isArray(st.moves)) S.moves = []; if (layerSel > S.layers.length) layerSel = 0;
  settle(); ptypeSeg(); $('#eq').value = S.text; buildShapeUI(); buildFilesUI(); buildExamples(); reparse(); clearTimeout(histT); cur = snap(); undoBtns();
}
$('#undo').onclick = () => {
  commit(); const h = hist.pop(); if (!h) { toast('Nothing to go back to'); return; }
  fut.push(cur); restore(h);
};
$('#redo').onclick = () => {
  commit(); const h = fut.pop(); if (!h) { toast('Nothing to redo'); return; }
  hist.push(cur); restore(h);
};
$('#fromPhoto').onclick = () => {
  const c = $('#traceCard'); c.classList.add('on');
  const d = c.querySelector('details'); if (d) d.open = true;
  const f = $('#traceFile'); if (f) f.click();
  c.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
$('#saveFiles').onclick = () => deliver(false);
$('#shareFiles').onclick = () => deliver(true);
$('#ghFiles').onclick = () => deliver('github');
let eqT = 0;
$('#eq').addEventListener('input', () => { dropBake(true); S.text = $('#eq').value; clearTimeout(eqT); eqT = setTimeout(reparse, 350); });

$('#eq').value = S.text;
document.querySelectorAll('.vtabs .pill').forEach(x => x.classList.toggle('on', x.dataset.v === S.view));
buildExamples(); buildClayUI(); buildFilesUI(); page('bench'); reparse(); cur = snap(); undoBtns();

// manifold (wasm) arrives from the module script at the end of the page
busy(true, 'Setting up v6 parts…');
window.__mfReady = async factory => {
  try {
    const bin = Uint8Array.from(atob(window.MF_WASM), c => c.charCodeAt(0));
    engineArgs = [factory, bin]; await P5.init(factory, bin); P5.setDisc(window.V5B_DISC);
    ready = true; preview();
  } catch (e) { busy(false); $('#err').textContent = 'Could not start the 3D engine: ' + e.message; }
};
if (window.__mfFactory) window.__mfReady(window.__mfFactory);
})();
