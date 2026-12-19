(function () {
'use strict';
const C = window.MouldCore, GLV = window.MouldGL, RND = window.MouldRandom, P5 = window.V5B;
const $ = s => document.querySelector(s);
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
];
const CLAYS = { 'Polymer clay': 1.35, 'Earthenware': 1.7 };
const COL = { insert: [1, 0.79, 0.16], half: [0.62, 0.58, 0.95], post: [0.37, 0.83, 0.91], piece: [0.96, 0.78, 0.6] };

const DEF = { text: EXAMPLES[0][1], params: Object.assign({}, EXAMPLES[0][2]), domain: {}, page: 'design', view: 'piece',
  ptype: 'pendant', shape: 'Disc', style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0,
  extra: 15, clay: 'Polymer clay', inc_half: true, inc_post: true, hole_pendant: 5.5, hole_ornament: 2.5, hole_earring: 2.5, hole_charm: 2.5, inc_bed: false, inc_wand: false, stamp_mm: 10, stamp_shape: 'round', mag_d: 10, mag_t: 2, holes: 2, inc_tex: false, tex_w: 100, tex_h: 60, tex_tile: 20, tex_depth: 0.6, tex_line: 0.8, tex_style: 'raised', tex_layout: 'auto', tex_join: false, tex_frame: 4, looks: {}, out_src: 'own', out_text: 'r = 1 + 0.3 cos(6 theta)' };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mould.v5b') || '{}')); } catch (e) { S = Object.assign({}, DEF); }
if (!['piece', 'insert', 'half'].includes(S.view)) S.view = 'piece';
const persist = () => { try { localStorage.setItem('mould.v5b', JSON.stringify(S)); } catch (e) {} };
// cord hole (mm) for a product type: one setting per type, pendants default to 5.5 (2 mm cord, lark's head)
const HOLES = [[2.5, '2.5 mm'], [4, '4 mm'], [5.5, '5.5 mm']];
const holeFor = st => { const t = (st && st.ptype) || 'pendant'; return ptypeOf(st).nobail ? 2.5 : +S['hole_' + t] || 2.5; };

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

// each product type keeps its own outline, line, relief and size: leaving a type saves them, coming back restores them
const LOOK_KEYS = ['shape', 'line_mm', 'amp_mm', 'fill_pct', 'style'];
let lookType = null;
function switchLook() {
  const from = lookType || 'pendant', to = S.ptype; if (from === to) return;
  S.looks = Object.assign({}, S.looks);
  S.looks[from] = Object.fromEntries(LOOK_KEYS.map(k => [k, S[k]]));
  Object.assign(S, PT().look || {}, S.looks[to] || {});
  lookType = to;
}
function buildShapeUI() {
  if (lookType === null) lookType = S.ptype;
  const host = $('#shapeCard'); host.innerHTML = '';
  const h0 = document.createElement('div'); h0.className = 'lbl'; h0.textContent = 'Make'; host.appendChild(h0);
  chips(host, Object.entries(PTYPES).map(([k, t]) => [k, t.pair ? t.name + ' (pair)' : t.name]), 'ptype', () => { switchLook(); buildShapeUI(); buildFilesUI(); buildExamples(); pillName(); schedule(); });
  if (PT().hint) { const ph = document.createElement('p'); ph.className = 'hint'; ph.textContent = PT().hint; host.appendChild(ph); }
  if (!PT().nobail) {
    const hl = document.createElement('div'); hl.className = 'lbl'; hl.textContent = PT().cord ? 'Cord hole' : 'Hang hole'; host.appendChild(hl);
    chips(host, HOLES, 'hole_' + S.ptype, () => { persist(); schedule(); });
    const hh = document.createElement('p'); hh.className = 'hint'; hh.id = 'holeHint';
    hh.textContent = '5.5 mm fits 2 mm cord tied with a lark\'s head (4 strands). 4 mm fits 1.5 mm cord. 2.5 mm is the old size, for a jump ring. The bottom half changes with it.';
    host.appendChild(hh);
  }
  const h = document.createElement('div'); h.className = 'lbl'; h.textContent = 'Outline'; host.appendChild(h);
  chips(host, P5.SHAPES.map(s => [s, s === 'Disc' ? 'Disc (v5b)' : s]).concat([['Custom', 'Custom']]), 'shape', () => { buildShapeUI(); schedule(); });
  if (S.shape === 'Custom') {
    chips(host, [['own', 'Own formula'], ['pattern', 'Same as pattern']], 'out_src', () => { buildShapeUI(); schedule(); });
    if (S.out_src === 'own') {
      const ta = document.createElement('textarea'); ta.rows = 1; ta.spellcheck = false; ta.value = S.out_text; ta.style.minHeight = '44px';
      let t = 0; ta.addEventListener('input', () => { S.out_text = ta.value; clearTimeout(t); t = setTimeout(schedule, 400); });
      host.appendChild(ta);
      const ex = document.createElement('div'); ex.className = 'chips scroll';
      for (const [n, f] of [['Star', 'r = 1 + 0.35 cos(5 theta)'], ['Cog', 'r = 1 + 0.12 tanh(6 cos(10 theta))'], ['Shield', 'x = sin(t), y = 1.15 cos(t) + 0.25 cos(2t) - 0.1'],
        ['Leaf', 'x = 0.55 sin(t) (1 - 0.2 cos(t)), y = cos(t)'], ['Clover', 'r = 1 + 0.5 cos(4 theta)'], ['Squircle', 'x^4 + y^4 = 1'], ['Blob', 'r = 2 + sin(3 theta) + 0.4 cos(5 theta)']]) {
        const b = document.createElement('button'); b.className = 'chip'; b.textContent = n; b.onclick = () => { S.out_text = f; ta.value = f; schedule(); }; ex.appendChild(b);
      }
      host.appendChild(ex);
    }
    const n = document.createElement('p'); n.className = 'hint'; n.id = 'outHint';
    n.textContent = 'Any closed curve. Centred and sized to the press; bottom half and insert follow it.'; host.appendChild(n);
  }
  const h2 = document.createElement('div'); h2.className = 'lbl'; h2.textContent = 'Pattern'; host.appendChild(h2);
  chips(host, [['raised', 'Raised'], ['carved', 'Carved']], 'style', schedule);
  slider(host, 'amp_mm', 'Relief', 0.2, 0.8, 0.05, 'mm', schedule);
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
  for (const k of Object.keys(CLAYS)) {
    const b = document.createElement('button'); b.className = 'chip' + (S.clay === k ? ' on' : ''); b.textContent = k;
    b.onclick = () => { S.clay = k; buildClayUI(); showInfo(); persist(); }; ch.appendChild(b);
  }
  host.appendChild(ch);
  slider(host, 'extra', 'Extra', 0, 50, 1, '%', () => { showInfo(); persist(); });
}
function buildFilesUI() {
  const host = $('#filesCard'); host.innerHTML = '';
  const p = document.createElement('p'); p.className = 'hint'; p.style.margin = '0'; p.textContent = 'Insert is always saved.'; host.appendChild(p);
  toggle(host, 'inc_half', 'Bottom half', 'twists onto the handle, one per outline', persist);
  toggle(host, 'inc_post', 'Post', 'same for every insert', persist);
  const t = document.createElement('div'); t.className = 'lbl'; t.textContent = 'Finishing tools'; host.appendChild(t);
  const tool = PT().tool;
  toggle(host, 'inc_bed', tool === 'magnet' ? 'Back bed + magnet press' : tool === 'button' ? 'Back bed + hole poker' : 'Back bed + logo stamp',
    tool === 'magnet' ? 'holds the magnet face down and presses a pocket the magnet fits in' : tool === 'button' ? 'holds the button face down and pokes the thread holes in the same spot every time'
      : 'holds this design face down while you smooth the back, then stamps your logo in the same spot', () => { persist(); buildFilesUI(); });
  if (S.inc_bed && tool === 'magnet') {
    slider(host, 'mag_d', 'Magnet width', 6, 20, 0.5, 'mm', persist);
    slider(host, 'mag_t', 'Magnet thickness', 1, 5, 0.1, 'mm', persist);
  } else if (S.inc_bed && tool === 'button') {
    chips(host, [[2, '2 holes'], [4, '4 holes']], 'holes', persist);
  } else if (S.inc_bed) {
    slider(host, 'stamp_mm', 'Logo stamp width', 5, 22, 0.5, 'mm', persist);
    chips(host, [['round', 'Round stamp'], ['square', 'Square stamp']], 'stamp_shape', persist);
  }
  toggle(host, 'inc_wand', 'Edge wand', 'rounds and smooths edges, same for every shape', persist);
  const tx = document.createElement('div'); tx.className = 'lbl'; tx.textContent = 'Texture plate'; host.appendChild(tx);
  toggle(host, 'inc_tex', 'Texture plate', 'this design as repeating tiles on a flat plate: roll a clay sheet on it', () => { persist(); buildFilesUI(); });
  if (S.inc_tex) {
    const redo = () => { persist(); texPreview(); };
    slider(host, 'tex_w', 'Plate width', 30, 130, 1, 'mm', redo);
    slider(host, 'tex_h', 'Plate height', 20, 72, 1, 'mm', redo);
    slider(host, 'tex_tile', 'Tile size', 5, 40, 0.5, 'mm', redo);
    slider(host, 'tex_depth', 'Depth', 0.2, 1.5, 0.05, 'mm', redo);
    if (spec && spec.kind !== 'surface') slider(host, 'tex_line', 'Line width', 0.4, 2.5, 0.05, 'mm', redo);
    chips(host, [['raised', 'Raised lines'], ['carved', 'Carved lines']], 'tex_style', redo);
    chips(host, [['auto', 'Best fit'], ['grid', 'Grid'], ['brick', 'Brick'], ['mirror', 'Mirror']], 'tex_layout', redo);
    if (spec && spec.kind !== 'surface') toggle(host, 'tex_join', 'Join lines', 'the drawing fills each tile and runs on into the next', redo);
    slider(host, 'tex_frame', 'Edge frame', 0, 10, 0.5, 'mm', redo);
    const tr = document.createElement('div'); tr.className = 'chips scroll'; tr.style.margin = '2px 0 6px';
    const tl = document.createElement('span'); tl.className = 'lbl'; tl.style.cssText = 'margin:0 4px 0 2px;align-self:center'; tl.textContent = 'Try:'; tr.appendChild(tl);
    for (const [n, f] of TEX_IDEAS) {
      const b = document.createElement('button'); b.className = 'chip'; b.textContent = n;
      b.onclick = () => { S.text = f; $('#eq').value = f; reparse(); buildFilesUI(); };
      tr.appendChild(b);
    }
    host.appendChild(tr);
    const cv = document.createElement('canvas'); cv.id = 'texCv'; cv.width = 600; cv.height = 340;
    cv.style.cssText = 'width:100%;border-radius:12px;background:var(--surface-2,#0000);margin:6px 0 2px';
    host.appendChild(cv);
    const n = document.createElement('p'); n.className = 'hint'; n.id = 'texMsg'; host.appendChild(n);
    texPreview();
  }
}
const TEX_IDEAS = [['Weave', 'z = sin(x) + sin(y)'], ['Scales', 'z = abs(sin(x)) + abs(sin(y + x/2))'], ['Herringbone', 'z = abs(sin(x + abs(sin(y))))'],
  ['Dots', 'z = cos(3 x) cos(3 y)'], ['Waves', 'y = sin(x)'], ['Petals', 'r = cos(3 theta)']];
function texOpts() { return { w: S.tex_w, h: S.tex_h, tile: S.tex_tile, depth: S.tex_depth, line_mm: S.tex_line, style: S.tex_style, layout: S.tex_layout, join: S.tex_join, frame: S.tex_frame }; }
let texT = 0;
function texPreview() {
  clearTimeout(texT);
  texT = setTimeout(() => {
    const cv = $('#texCv'), msg = $('#texMsg'); if (!cv || !spec) return;
    try {
      const t = window.MouldTex.build(sampleNow(1500), texOpts());
      window.MouldTex.draw(cv, t);
      msg.textContent = `${fmt(t.w, 0)} × ${fmt(t.h, 0)} mm, ${fmt(t.tile, 1)} mm tiles (${t.layout}), ${fmt(window.MouldTex.BASE + t.depth, 1)} mm thick${t.frame ? `, ${fmt(t.frame, 1)} mm frame` : ''}. Light = high.`;
    } catch (e) { msg.textContent = e.message; }
  }, 200);
}

function buildExamples() {
  const host = $('#examples'); host.innerHTML = '';
  const ideas = PT().ideas || [];
  if (ideas.length) { const l = document.createElement('span'); l.className = 'lbl'; l.style.cssText = 'margin:0 4px 0 2px;align-self:center;white-space:nowrap'; l.textContent = 'For ' + PT().many + ':'; host.appendChild(l); }
  for (const [name, text, params] of ideas.concat(ideas.length ? [['', '', null]] : [], EXAMPLES)) {
    if (!text) { const d = document.createElement('span'); d.style.cssText = 'flex:none;width:1px;align-self:stretch;background:var(--border,#8884);margin:4px 6px'; host.appendChild(d); continue; }
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = name;
    b.onclick = () => { S.text = text; $('#eq').value = text; S.params = Object.assign({}, S.params, params); reparse(); };
    host.appendChild(b);
  }
}

// ---------- build
// product types: the same press makes smaller pieces too. Size is the share of the pendant outline; rim is the
// thickness at the edge (mm). Earrings come as a pair: a second insert with the design mirrored.
const PTYPES = {
  pendant: { name: 'Pendant', many: 'pendants', one: 'pendant', s: 1, rim: 7, cord: true, hint: '',
    look: { shape: 'Disc', line_mm: 0.8, amp_mm: 0.6, fill_pct: 92 } },
  earring: { name: 'Earrings', many: 'earrings', one: 'pair', s: 0.7, rim: 4, pair: true, hint: 'Earrings: 70% of the pendant size, 4 mm thick. You get a left and a right insert (mirror images), and a hole for the ear wire ring.',
    look: { shape: 'Drop', line_mm: 0.7, amp_mm: 0.6, fill_pct: 95 },
    ideas: [['Petals', 'r = cos(3 theta)', {}], ['Leaf', 'x = sin(t)^3, y = cos(t) - 0.4 cos(2t) - 0.2 cos(3t)', {}], ['Feather', 'y = a sin(b x) exp(-x^2/9)', { a: 1, b: 3 }], ['Spiral', 'x = t cos(t), y = t sin(t)', {}]] },
  charm: { name: 'Charm', many: 'charms', one: 'charm', s: 0.55, rim: 4, hint: 'Charm: about half the pendant size, 4 mm thick, with a hole for a jump ring. Some outlines come out a bit bigger, so the post has room in the middle.',
    look: { shape: 'Disc', line_mm: 1.0, amp_mm: 0.7, fill_pct: 90 },
    ideas: [['Star', 'r = 1 + 0.45 cos(5 theta)', {}], ['Clover', 'r = abs(cos(2 theta))', {}], ['Moon', 'x^2 + y^2 = 4', {}], ['Dots', 'z = cos(3 x) cos(3 y)', {}]] },
  magnet: { name: 'Magnet', many: 'fridge magnets', one: 'fridge magnet', s: 1, rim: 5.5, nobail: true, tool: 'magnet', nofind: true, hint: 'Fridge magnet: pendant size, 5.5 mm thick, no hang hole. Turn on Back bed on the Save page to get a press that makes the magnet pocket.',
    look: { shape: 'Hex', line_mm: 1.1, amp_mm: 0.8, fill_pct: 92 },
    ideas: [['Sunburst', 'r = 1 + 0.25 cos(12 theta)', {}], ['Mandala', 'r = cos(6 theta) + 0.5', {}], ['Scales', 'z = abs(sin(x)) + abs(sin(y + x/2))', {}], ['Dots', 'z = cos(3 x) cos(3 y)', {}]] },
  ornament: { name: 'Ornament', many: 'ornaments', one: 'ornament', s: 1, rim: 5, cord: true, hint: 'Ornament: pendant size (about 28 mm, the most this press makes), 5 mm thick, with a hole for a ribbon or hook.',
    look: { shape: 'Flower', line_mm: 0.8, amp_mm: 0.7, fill_pct: 95 },
    ideas: [['Snowflake', 'r = 1 + 0.3 cos(6 theta) + 0.15 cos(18 theta)', {}], ['Star', 'r = 1 + 0.45 cos(5 theta)', {}], ['Bell', 'x = sin(t), y = 1.2 cos(t) + 0.3 cos(2 t)', {}], ['Rings', 'z = cos(a sqrt(x^2 + y^2))', { a: 4 }]] },
  button: { name: 'Button', many: 'buttons', one: 'button', s: 0.7, rim: 4, nobail: true, tool: 'button', nofind: true, hint: 'Button: 70% of the pendant size, 4 mm thick. Turn on Back bed on the Save page to get a poker that makes the 2 or 4 thread holes. The middle is a flat well with a raised ring round it, like a shop button.',
    look: { shape: 'Disc', line_mm: 0.8, amp_mm: 0.5, fill_pct: 100 },
    ideas: [['Daisy', 'r = 1 + 0.35 cos(8 theta)', {}], ['Sunburst', 'r = 1 + 0.25 cos(12 theta)', {}], ['Rings', 'z = cos(a sqrt(x^2 + y^2))', { a: 4 }], ['Weave', 'z = sin(x) + sin(y)', {}]] },
};
const ptypeOf = st => PTYPES[st && st.ptype] || PTYPES.pendant;
const PT = () => ptypeOf(S);
function pillName() { const b = document.querySelector('.vtabs .pill[data-v="piece"]'); if (b) b.textContent = PT().pair ? 'Earring' : PT().name; }
// outline key for a product: the base outline, scaled (and grown a little if the post needs more room)
function sizeKey(base, ptype, flip) {
  const t = PTYPES[ptype] || PTYPES.pendant;
  if (t.s >= 1 && !t.nobail) return { key: base, s: 1, oy: 0 };
  let err;
  const tries = []; for (let s = t.s; s <= 1.0001; s += 0.05) tries.push(s);
  for (let s = t.s - 0.05; s >= 0.5; s -= 0.05) tries.push(s);   // too big for the press without a bail: go smaller
  for (const s of tries) { try { return P5.sized(base, Math.round(s * 100) / 100, flip, t.nobail); } catch (e) { err = e; } }
  throw err;
}
let curKey = 'Disc', curBase = 'Disc', size = { s: 1, oy: 0 }, outWarn = [];
function optsFor(st, key, sz, px) {
  return { shape: key, style: st.style, amp_mm: st.amp_mm, line_mm: st.line_mm, fill_pct: st.fill_pct * sz.s, rotate_deg: st.rotate_deg, mirror: st.mirror,
    off_x: st.off_x * sz.s, off_y: st.off_y * sz.s + sz.oy, t_rim: ptypeOf(st).rim, well: ptypeOf(st).tool === 'button', hole_mm: holeFor(st), px };
}
function popt(px) { return optsFor(S, curKey, size, px); }
// the other earring of a pair: the whole design mirrored left to right
function mirrorOpts(o, key) { return Object.assign({}, o, { shape: key, mirror: !o.mirror, rotate_deg: -o.rotate_deg, off_x: -o.off_x }); }
function domain() { return spec ? S.domain[spec.kind] : null; }
function sampleNow(n) { return C.sample(spec, S.params, domain(), n); }
// outline -> shape key (built-ins keep their name, Custom is fitted from a formula or from the pattern curve)
function resolveShape() {
  outWarn = [];
  baseShape();
  size = sizeKey(curBase, S.ptype); curKey = size.key;
  if (size.s > PT().s + 0.001) outWarn.push(`Made at ${Math.round(size.s * 100)}% so the post has room in the middle.`);
  else if (size.s < PT().s - 0.001) outWarn.push(`Made at ${Math.round(size.s * 100)}% so it fits the press.`);
}
function baseShape() {
  if (S.shape !== 'Custom') { curBase = P5.SHAPES.includes(S.shape) ? S.shape : 'Disc'; return; }
  let sm;
  if (S.out_src === 'pattern') { if (spec.kind === 'surface') throw new Error('Outline needs a curve: the pattern is a surface. Use Own formula.'); sm = sampleNow(1500); }
  else { const os = C.parse(S.out_text); if (os.kind === 'surface') throw new Error('Outline needs a curve, not z = …'); sm = C.sample(os, {}, null, 1500); }
  const o = P5.fitOutline(sm.lines); curBase = o.key; outWarn = o.warn;
}

function reparse() {
  const err = $('#err');
  try { spec = C.parse(S.text); err.textContent = ''; $('#kind').textContent = spec.kind; }
  catch (e) { spec = null; err.textContent = e.message; }
  buildParamUI(); buildShapeUI(); schedule();
  const v = $('#vars'); if (v) v.replaceChildren();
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
  if (!spec || !ready) { if (!ready) busy(true, 'Setting up v5b parts…'); return; }
  pillName();
  try { resolveShape(); } catch (e) { $('#err').textContent = e.message; busy(false); return; }
  const fresh = !halfCache['blank' + curKey];
  if (fresh) busy(true, 'Setting up ' + S.shape + ' parts…');
  setTimeout(() => {
    try {
      const smp = sampleNow(1500);
      const b = P5.build(smp, popt(0.15), false);
      halfCache['blank' + curKey] = true;
      last = { b, smp };
      $('#err').textContent = smp.warnings.join('; ');
      show();
      if (S.inc_tex) texPreview();
    } catch (e) { $('#err').textContent = e.message; last = null; viewer.set({ pos: new Float32Array(0), idx: new Uint32Array(0) }, [1, 1, 1]); $('#stat').innerHTML = ''; }
    busy(false);
  }, fresh ? 40 : 0);
}

function pieceOf(f) {          // clay pendant: top surface H (+ DZ), bail hole where the pin goes
  const { g, H2, M } = f, Hp = new Float32Array(g.N), hole = !P5.noBail(f.opt.shape);
  P5.setHole(f.opt.hole_mm); const pin = P5.pin();
  for (let k = 0; k < g.N; k++) Hp[k] = M[k] && (!hole || Math.hypot(g.X[k] - pin.x, g.Y[k] - pin.y) > pin.r) ? H2[k] + f.dz : 0;
  return GLV.pieceMesh({ H: Hp, nx: g.nx, ny: g.ny, px: g.px });
}
function halfView(b) {         // bottom half cut in half, insert seated, post screwed in
  const key = 'half' + curKey + '#' + holeFor(S);
  if (!halfCache[key]) {
    const sp = P5.shared(curKey, holeFor(S)), M = P5.M.Manifold, keep = M.cube([60, 80, 60]).translate([0, -40, -10]);
    halfCache[key] = { die: P5.meshOf(sp.die.intersect(keep)), post: P5.meshOf(sp.post.intersect(keep)) };
  }
  const h = halfCache[key];
  return [[h.die, COL.half], [P5.meshOf(b.face.intersect(P5.M.Manifold.cube([60, 80, 60]).translate([0, -40, -10]))), COL.insert], [h.post, COL.post]];
}
function show() {
  if (!last) return;
  const b = last.b;
  if (S.view !== 'half' && viewer.mode === 'half') { viewer.mode = ''; viewer.yaw = -0.5; viewer.pitch = 0.75; }
  if (S.view === 'insert') viewer.set(P5.meshOf(P5.flip(b.face, P5.ZB)), COL.insert);
  else if (S.view === 'half') {
    const go = () => { const fresh = viewer.mode !== 'half'; viewer.set(halfView(b)); if (fresh) { viewer.mode = 'half'; viewer.yaw = -1.25; viewer.pitch = 1.25; viewer.draw(); } };
    if (!halfCache['half' + curKey + '#' + holeFor(S)]) { busy(true, 'Building bottom half…'); setTimeout(() => { try { go(); } catch (e) { $('#err').textContent = e.message; } busy(false); }, 40); }
    else go();
    showInfo(); return;
  } else viewer.set(pieceOf(b.field), COL.piece);
  showInfo();
}

function clayOf(info) {
  const v = info.clay_cm3 * 1000 * (1 + S.extra / 100), g = v / 1000 * CLAYS[S.clay];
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
  const rows = [
    [true, 'Press', 'v5b, twist-on bottom half'],
    [true, PT().name, `${fmt(w, 1)} × ${fmt(h, 1)} mm, ${S.shape}${size.s < 1 ? ' at ' + Math.round(size.s * 100) + '%' : ''}, ${fmt(info.rim, 1)} mm thick${PT().pair ? ', left and right' : ''}`],
    [info.sheet <= info.rim + 0.1, 'Clay sheet', fmt(info.sheet, 2) + ` mm (rails ${fmt(info.rim - 0.1, 1)})`],
    [info.slope <= 70, 'Steepest wall', fmt(info.slope, 0) + '°'],
    [info.skin >= 0.8, 'Resin over thread', fmt(info.skin, 1) + ' mm'],
  ];
  for (const m of warn) if (!/sheet|Steep|thread/.test(m)) rows.push([false, 'Check', m]);
  for (const m of outWarn) rows.push([false, 'Outline', m]);
  for (const m of (last.saveWarn || [])) rows.push([false, 'Saved file', m]);
  $('#checks').innerHTML = rows.map(([ok, what, d]) => `<tr><td class="${ok ? 'ok' : 'no'}">${ok ? ICON_OK : ICON_NO}</td><td><b>${what}</b> ${d}</td></tr>`).join('') +
    `<tr><td class="ok">${ICON_OK}</td><td><b>Fit + thin lines</b> checked at print quality when saving</td></tr>`;
  $('#clay').innerHTML = `<b>${fmt(cl.g, 2)} g</b> clay · one <b>${fmt(cl.d, 1)} mm</b> ball, or roll a ${fmt(info.sheet, 1)} mm sheet`;
}

// ---------- files
function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; }
const USE = `Hand press v5b: print and fit
- Print the insert back down, design up. No supports, 0.05 layers.
- Flush the blind thread hole in the back with IPA before curing.
- Insert goes into the bottom half's knife tube from below, bail tab to the pin. It must drop in and fall out by its own weight.
- Hold it up, put the post in from the top, screw it in with a coin (clockwise), snug.
- Twist the bottom half onto the handle (2 lugs).
- Push the post head: the insert slides down 7.8 mm and falls back when you turn it over.
- New design: unscrew the post, swap the insert. Bottom half, post, handle and plunger stay.
- Clay: roll between the 6.9 rails, cornstarch on the insert, knife and pin.`;
const BED_USE = `Back bed and stamp guide
- Print the bed flat side down, the stamp guide flat side down (as saved). No supports needed on the bed.
- Press the pendant as usual. While it is still soft, lay it face down in the bed, cord hole over the small pin.
- The back stands 0.3 mm above the bed: smooth it with a finger, a roller or the wand's paddle resting on the bed.
- Put the stamp guide on the two pegs and press the logo stamp through the hole until its collar sits on the guide: the logo goes 0.6 mm in, in the same spot every time.
- Logo stamp: print it standing, handle on the plate, logo up, no supports. It reads right in the clay (dot bottom right). It works by hand without the guide too.
- Dust the bed with cornstarch so the face lets go.`;
const MAG_USE = `Back bed and magnet pocket press
- Print the bed, the guide and the pocket press flat side down (as saved). No supports.
- Press the magnet as usual. While it is still soft, lay it face down in the bed.
- Put the guide on the two pegs, push the pocket press through the hole until its cap sits on the guide: the pocket is the magnet's size plus a little room.
- Bake, then glue the magnet into the pocket (super glue or two-part epoxy).
- Dust the bed and the press with cornstarch so the clay lets go.`;
const BTN_USE = `Back bed and hole poker
- Print the bed, the guide and the poker flat side down (as saved). No supports.
- Press the button as usual. While it is still soft, lay it face down in the bed.
- Put the guide on the two pegs, push the poker through until its cap sits on the guide: the pins go right through, into the holes in the bed.
- Lift the guide straight up, then the button. Clean the holes from the front with a needle if they closed.
- Dust the bed and the pins with cornstarch.`;
const TEX_USE = `Texture plate
- Print flat side down, straight on the build plate. No supports.
- Dust the plate with cornstarch. Lay a rolled clay sheet on it and roll once, firmly, with an acrylic roller.
- The flat frame round the edge is the same height as the pattern top: let the roller ride on it for an even press.
- Peel the sheet off: it carries the pattern the other way round (raised on the plate = sunk in the clay).
- Cut shapes from the sheet with cutters, or press it in the press like any other clay.`;
const WAND_USE = `Edge wand
- Paddle end (thin round tip): smooth backs and edges, lift a pendant off the tile.
- Blade end: three rounded inside corners, marked by dots on the grip. 1 dot = 0.8 mm, 2 dots = 1.2 mm (middle notch), 3 dots = 1.6 mm.
- Hold the blade upright, set the corner over the pendant's sharp back edge and pull it round the edge. Light passes, cornstarch helps.
- Print lying flat, flat side down.`;
function makeFiles(step) {
  const smp = sampleNow(4000);
  step('Building insert…');
  const b = P5.build(smp, popt(0.05), true);
  if (b.info.overlap > 1e-3) throw new Error('insert hits the bottom half or post');
  if (last) { last.saveWarn = b.warn.filter(m => /lines|Grooves/.test(m)); showInfo(); }
  const base = (($('#dname').value || '').trim().replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, '-') || 'v5b') + '-' + stamp();
  const pair = PT().pair, halfName = k => `v5b-bottom-half-${k.toLowerCase().replace(/[:@]/g, '-')}${holeFor(S) !== 2.5 ? '-hole' + holeFor(S) : ''}.stl`;
  const files = [[base + (pair ? '-insert-left.stl' : '-insert.stl'), 'model/stl', C.stl(P5.tidy(P5.meshOf(P5.flip(b.face, P5.ZB))))]];
  let key2 = curKey;
  if (pair) {
    step('Building the other earring…');
    if (!P5.symmetric(curKey)) key2 = sizeKey(curBase, S.ptype, true).key;
    const b2 = P5.build(smp, mirrorOpts(popt(0.05), key2), true);
    if (b2.info.overlap > 1e-3) throw new Error('right insert hits the bottom half or post');
    files.push([base + '-insert-right.stl', 'model/stl', C.stl(P5.tidy(P5.meshOf(P5.flip(b2.face, P5.ZB))))]);
  }
  if (S.inc_half || S.inc_post) {
    step('Building bottom half…');
    const sp = P5.shared(curKey, holeFor(S));
    if (S.inc_half) files.push([halfName(curKey), 'model/stl', C.stl(P5.tidy(P5.meshOf(P5.flip(sp.die, P5.ZDT))))]);
    if (S.inc_half && key2 !== curKey) files.push([halfName(key2), 'model/stl', C.stl(P5.tidy(P5.meshOf(P5.flip(P5.shared(key2, holeFor(S)).die, P5.ZDT))))]);
    if (S.inc_post) files.push(['v5b-post.stl', 'model/stl', C.stl(P5.tidy(P5.meshOf(P5.flip(sp.post, P5.ZDT + P5.STROKE + P5.HEAD_T))))]);
  }
  let bedInfo = null;
  if (S.inc_bed) {
    step('Building back bed…');
    const kind = PT().tool || 'stamp';
    const r = P5.backBed(b.field, { stamp_mm: S.stamp_mm, stamp_shape: S.stamp_shape, kind, mag_d: S.mag_d, mag_t: S.mag_t, holes: S.holes });
    files.push([base + '-back-bed.stl', 'model/stl', C.stl(P5.tidy(P5.meshOf(r.bed)))]);
    files.push([base + (kind === 'stamp' ? '-stamp-guide.stl' : '-guide.stl'), 'model/stl', C.stl(P5.tidy(P5.meshOf(P5.flip(r.guide, r.guideT))))]);
    if (r.tool) files.push([kind === 'stamp' ? `logo-stamp-${S.stamp_mm}mm-${S.stamp_shape}.stl` : base + (kind === 'magnet' ? '-pocket-press.stl' : '-hole-poker.stl'), 'model/stl', C.stl(P5.tidy(P5.meshOf(r.tool)))]);
    bedInfo = Object.assign({ kind }, r);
  }
  if (S.inc_tex) {
    step('Building texture plate…');
    const t = window.MouldTex.build(smp, texOpts());
    files.push([base + '-texture-plate.stl', 'model/stl', C.stl(window.MouldTex.mesh(t))]);
  }
  if (S.inc_wand) { step('Building edge wand…'); files.push(['edge-wand.stl', 'model/stl', C.stl(P5.tidy(P5.meshOf(P5.wand())))]); }
  const cl = clayOf(b.info), i = b.info;
  const notes = [`Formula: ${S.text}`, `Kind: ${spec.kind}`, `Sliders: ${spec.params.map(p => p + ' = ' + fmt(S.params[p], 3)).join(', ') || 'none'}`,
    `Outline: ${S.shape === 'Custom' ? 'Custom (' + (S.out_src === 'pattern' ? 'pattern curve' : S.out_text) + ')' : S.shape}. ${S.style === 'carved' ? 'Carved' : 'Raised'} ${S.amp_mm} mm, size ${S.fill_pct}%, rotate ${S.rotate_deg} deg, moved ${S.off_x}/${S.off_y} mm${S.mirror ? ', mirrored' : ''}${spec.kind !== 'surface' ? ', line ' + S.line_mm + ' mm' : ''}`,
    `Insert: ${fmt(i.ml, 2)} ml resin, ${b.face.numTri()} triangles. Fit: overlap with bottom half/post ${fmt(i.overlap, 4)} mm3 over the full ${P5.STROKE} mm stroke.`,
    `${PT().name}: ${fmt(i.rim, 1)} mm at the rim, sheet ${fmt(i.sheet, 2)} mm${size.s < 1 ? `, ${Math.round(size.s * 100)}% of the pendant outline` : ''}. Clay (${S.clay}): ${fmt(cl.g, 2)} g (+${S.extra}%)${pair ? ' each' : ''}.`,
    ...(pair ? [key2 === curKey ? 'Pair: left and right inserts are mirror images and use the same bottom half.' : 'Pair: left and right inserts are mirror images. The outline is not symmetric, so each has its own bottom half (the -m file is for the right one).'] : []),
    ...(b.warn.length ? ['Warnings: ' + b.warn.join(' ')] : []), '', USE.replace('6.9 rails', fmt(i.rim - 0.1, 1) + ' mm rails'), '',
    ...(bedInfo ? [(bedInfo.kind === 'magnet' ? `Back bed: magnet ${S.mag_d} x ${S.mag_t} mm.` : bedInfo.kind === 'button' ? `Back bed: ${S.holes} button holes.` : `Back bed: logo stamp ${S.stamp_mm} mm ${S.stamp_shape}${bedInfo.logo ? `, logo ${fmt(bedInfo.logo.mm[0], 1)} x ${fmt(bedInfo.logo.mm[1], 1)} mm, lines ${fmt(bedInfo.logo.line, 2)} mm` : ''}.`)
      + (bedInfo.warn.length ? ' ' + bedInfo.warn.join(' ') : ''), bedInfo.kind === 'magnet' ? MAG_USE : bedInfo.kind === 'button' ? BTN_USE : BED_USE, ''] : []),
    ...(S.inc_wand ? [WAND_USE, ''] : []),
    ...(S.inc_tex ? [`Texture plate: ${S.tex_w} x ${S.tex_h} mm, ${S.tex_tile} mm tiles, ${S.tex_depth} mm deep, ${S.tex_style === 'carved' ? 'carved' : 'raised'}, ${S.tex_layout === 'auto' ? 'best fit' : S.tex_layout} layout${S.tex_frame ? ', ' + S.tex_frame + ' mm frame' : ''}.`, TEX_USE, ''] : []), 'Made with Mould Maker (v5b geometry from stamp-cutter/v5b/build_v5.py).'].join('\n');
  files.push([base + '-notes.txt', 'text/plain', new TextEncoder().encode(notes + '\n')]);
  return files;
}
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }

function deliver(share) {
  if (!spec || !ready) { toast(ready ? 'Fix the formula first' : 'Still setting up'); return; }
  const btns = [$('#saveFiles'), $('#shareFiles')]; btns.forEach(b => b.disabled = true);
  const step = m => { $('#saveMsg').textContent = m; };
  step('Building at print quality…');
  setTimeout(() => {
    try {
      const files = makeFiles(step);
      const msg = sendFiles(files, share);
      step(msg); if (msg) toast(msg);
    } catch (e) { step('Could not build: ' + e.message); }
    btns.forEach(b => b.disabled = false);
  }, 30);
}

// ---------- sketches: a quick flat drawing of a design, for variations and the mould gallery
function drawSketch(cv, smp) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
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
  const key = size + '|' + JSON.stringify([st.text, st.params, st.domain]);
  if (sketchCache.has(key)) return sketchCache.get(key);
  let url = '';
  try {
    const sp = C.parse(st.text || ''), smp = C.sample(sp, st.params || {}, (st.domain || {})[sp.kind], 700);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; drawSketch(cv, smp); url = cv.toDataURL('image/png');
  } catch (e) {}
  sketchCache.set(key, url); return url;
}

// ---------- variations: six nearby slider settings to pick from
function nudge(v, rnd) {
  if (Number.isInteger(v) && Math.abs(v) >= 2) { const d = Math.max(1, Math.round(Math.abs(v) * 0.3)); return v + Math.round((rnd() * 2 - 1) * d) || v + 1; }
  const f = 1 + (rnd() * 2 - 1) * 0.35; return Math.round(v * f * 1000) / 1000 || Math.round((rnd() * 2 - 1) * 1000) / 1000;
}
function renderVars() {
  const host = $('#vars'); if (!host) return;
  host.replaceChildren();
  if (!spec) return;
  if (!spec.params.length) { host.append(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'This formula has no sliders to vary. Add a letter like a or k, or try Random.' })); return; }
  const grid = document.createElement('div'); grid.className = 'vgrid'; host.append(grid);
  for (let n = 0; n < 6; n++) {
    const pv = Object.assign({}, S.params);
    for (const p of spec.params) pv[p] = nudge(fin1(S.params[p]), Math.random);
    const b = document.createElement('button'); b.className = 'vtile';
    const cv = document.createElement('canvas'); cv.width = cv.height = 180; b.append(cv);
    const lab = document.createElement('small'); lab.textContent = spec.params.map(p => p + ' ' + fmt(pv[p], 2)).join(' · '); b.append(lab);
    try { drawSketch(cv, C.sample(spec, pv, domain(), 700)); } catch (e) { continue; }
    b.onclick = () => { commit(); S.params = pv; buildParamUI(); schedule(); toast('Picked ' + lab.textContent); renderVars(); };
    grid.append(b);
  }
}
const fin1 = v => (isFinite(+v) ? +v : 1);

// ---------- one insert from a saved mould design, for the print plate
function shapeKeyFor(st, sp) {
  if (st.shape !== 'Custom') return P5.SHAPES.includes(st.shape) ? st.shape : 'Disc';
  let sm;
  if (st.out_src === 'pattern') { if (sp.kind === 'surface') throw new Error('its outline needs a curve'); sm = C.sample(sp, st.params, (st.domain || {})[sp.kind], 1500); }
  else { const os = C.parse(st.out_text || DEF.out_text); if (os.kind === 'surface') throw new Error('its outline needs a curve'); sm = C.sample(os, {}, null, 1500); }
  return P5.fitOutline(sm.lines).key;
}
function insertFor(st0) {
  if (!ready) throw new Error('still setting up');
  const st = Object.assign({}, DEF, st0), sp = C.parse(st.text), base = shapeKeyFor(st, sp), sz = sizeKey(base, st.ptype);
  const smp = C.sample(sp, st.params, (st.domain || {})[sp.kind], 4000), o = optsFor(st, sz.key, sz, 0.05);
  const b = P5.build(smp, o, true);
  if (b.info.overlap > 1e-3) throw new Error('insert hits the bottom half or post');
  const r = { mesh: P5.tidy(P5.meshOf(P5.flip(b.face, P5.ZB))), ml: b.info.ml, shape: st.shape === 'Custom' ? 'Custom' : base };
  if (ptypeOf(st).pair) {     // earrings: the right one goes on the plate too
    const k2 = P5.symmetric(sz.key) ? sz.key : sizeKey(base, st.ptype, true).key, b2 = P5.build(smp, mirrorOpts(o, k2), true);
    if (b2.info.overlap > 1e-3) throw new Error('right insert hits the bottom half or post');
    r.mesh2 = P5.tidy(P5.meshOf(P5.flip(b2.face, P5.ZB))); r.ml += b2.info.ml;
  }
  return r;
}
// lay inserts out in rows on the build plate (w x h mm), gap mm apart; returns one mesh, centred on the plate
function plate(meshes, w, h, gap) {
  const boxes = meshes.map(m => { let a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], m.pos[i + k]); b[k] = Math.max(b[k], m.pos[i + k]); } return [a, b]; });
  const place = []; let x = 0, y = 0, rowH = 0, W = 0;
  boxes.forEach(([a, b], i) => {
    const bw = b[0] - a[0], bh = b[1] - a[1];
    if (x > 0 && x + bw > w) { x = 0; y += rowH + gap; rowH = 0; }
    if (bw > w || y + bh > h) throw new Error(`only ${i} fit on a ${w} x ${h} mm plate`);
    place.push([x - a[0], y - a[1], -a[2]]); W = Math.max(W, x + bw); x += bw + gap; rowH = Math.max(rowH, bh);
  });
  const Ht = y + rowH, nv = meshes.reduce((s, m) => s + m.pos.length, 0), ni = meshes.reduce((s, m) => s + m.idx.length, 0);
  const pos = new Float32Array(nv), idx = new Uint32Array(ni); let po = 0, io = 0;
  meshes.forEach((m, i) => {
    const [dx, dy, dz] = place[i], base = po / 3;
    for (let k = 0; k < m.pos.length; k += 3) { pos[po++] = m.pos[k] + dx - W / 2; pos[po++] = m.pos[k + 1] + dy - Ht / 2; pos[po++] = m.pos[k + 2] + dz; }
    for (let k = 0; k < m.idx.length; k++) idx[io++] = m.idx[k] + base;
  });
  return { pos, idx, size: [W, Ht] };
}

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
  return (share === 'backup' ? A.saveBackup() : share ? A.share() : A.save()) || '';
}
window.MouldUI = {
  ptype: st => ptypeOf(st), PTYPES,
  state: () => { const st = JSON.parse(JSON.stringify(S)); delete st.page; delete st.view; return st; },
  apply: st => {
    for (const k of Object.keys(DEF)) if (k in st && k !== 'page' && k !== 'view') S[k] = JSON.parse(JSON.stringify(st[k]));
    if (!P5.SHAPES.includes(S.shape) && S.shape !== 'Custom') S.shape = 'Disc';
    if (!PTYPES[st.ptype]) S.ptype = 'pendant';
    lookType = S.ptype; $('#eq').value = S.text; buildFilesUI(); buildExamples(); reparse(); page('design');
  },
  setName: n => { $('#dname').value = n; },
  name: () => ($('#dname').value || '').trim(),
  toast, sendFiles, page: p => page(p),
  measure: () => last ? { ml: last.b.info.ml, clay_g: clayOf(last.b.info).g, size: sizeOf(last.b.field), clay: S.clay } : null,
  sketch, insertFor, plate, stl: C.stl, ready: () => ready, USE,
};

// ---------- wiring
const DESIGN = ['design', 'shape', 'save'];
const areaOf = p => DESIGN.includes(p) ? 'design' : p;
function page(p) {
  const was = S.page;
  S.page = p; persist();
  if (DESIGN.includes(p)) try { localStorage.setItem('mould.lastDesign', p); } catch (e) {}
  document.body.dataset.area = areaOf(p);
  document.querySelectorAll('#steps button').forEach(b => { b.classList.toggle('on', b.dataset.p === p); b.setAttribute('aria-selected', b.dataset.p === p); });
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.nav === areaOf(p)));
  document.querySelectorAll('.page').forEach(s => s.classList.toggle('on', s.id === 'p-' + p));
  if (was !== p && areaOf(was) !== areaOf(p)) window.scrollTo(0, 0);
  if (!DESIGN.includes(p) && window.MouldLib) window.MouldLib.renderAll();
}
document.querySelectorAll('#steps button').forEach(b => b.onclick = () => page(b.dataset.p));
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => {
  const a = b.dataset.nav;
  page(a === 'design' ? (DESIGN.includes(S.page) ? 'design' : (localStorage.getItem('mould.lastDesign') || 'design')) : a);
});
// Android Back: close the market screen, then go back to Design, then Formula; only then leave the app.
window.MouldBack = () => {
  const mk = document.querySelector('#market .mhead .chip'); if (mk) { mk.click(); return true; }
  if (!DESIGN.includes(S.page)) { page(localStorage.getItem('mould.lastDesign') || 'design'); return true; }
  if (S.page !== 'design') { page('design'); return true; }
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
$('#look').onclick = () => {
  const order = ['auto', 'light', 'dark'], L = localStorage.getItem('mould.look') || 'auto', nx = order[(order.indexOf(L) + 1) % 3];
  try { localStorage.setItem('mould.look', nx); } catch (e) {}
  applyLook(); toast('Look: ' + LOOKS[nx]);
};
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
  S.text = r.text; $('#eq').value = r.text; S.params = Object.assign({}, S.params, r.params);
  const sp = C.parse(r.text); if (r.domain) S.domain[sp.kind] = r.domain; else delete S.domain[sp.kind];
  reparse();
};
function restore(snapTxt) {
  const st = JSON.parse(snapTxt);
  for (const k of Object.keys(DEF)) if (k in st) S[k] = st[k];
  lookType = S.ptype; $('#eq').value = S.text; buildFilesUI(); buildExamples(); reparse(); clearTimeout(histT); cur = snap(); undoBtns();
}
$('#undo').onclick = () => {
  commit(); const h = hist.pop(); if (!h) { toast('Nothing to go back to'); return; }
  fut.push(cur); restore(h);
};
$('#redo').onclick = () => {
  commit(); const h = fut.pop(); if (!h) { toast('Nothing to redo'); return; }
  hist.push(cur); restore(h);
};
$('#varsGo').onclick = renderVars;
$('#saveFiles').onclick = () => deliver(false);
$('#shareFiles').onclick = () => deliver(true);
let eqT = 0;
$('#eq').addEventListener('input', () => { S.text = $('#eq').value; clearTimeout(eqT); eqT = setTimeout(reparse, 350); });

$('#eq').value = S.text;
document.querySelectorAll('.vtabs .pill').forEach(x => x.classList.toggle('on', x.dataset.v === S.view));
buildExamples(); buildClayUI(); buildFilesUI(); page(S.page === 'mould' ? 'shape' : (S.page || 'design')); reparse(); cur = snap(); undoBtns();

// manifold (wasm) arrives from the module script at the end of the page
busy(true, 'Setting up v5b parts…');
window.__mfReady = async factory => {
  try {
    const bin = Uint8Array.from(atob(window.MF_WASM), c => c.charCodeAt(0));
    await P5.init(factory, bin); P5.setDisc(window.V5B_DISC);
    ready = true; preview();
  } catch (e) { busy(false); $('#err').textContent = 'Could not start the 3D engine: ' + e.message; }
};
if (window.__mfFactory) window.__mfReady(window.__mfFactory);
})();
