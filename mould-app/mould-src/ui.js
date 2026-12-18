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
  shape: 'Disc', style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 92, rotate_deg: 0, mirror: false, off_x: 0, off_y: 0,
  extra: 15, clay: 'Polymer clay', inc_half: true, inc_post: true, out_src: 'own', out_text: 'r = 1 + 0.3 cos(6 theta)' };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mould.v5b') || '{}')); } catch (e) { S = Object.assign({}, DEF); }
if (!['piece', 'insert', 'half'].includes(S.view)) S.view = 'piece';
const persist = () => { try { localStorage.setItem('mould.v5b', JSON.stringify(S)); } catch (e) {} };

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

function buildShapeUI() {
  const host = $('#shapeCard'); host.innerHTML = '';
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
}

function buildExamples() {
  const host = $('#examples'); host.innerHTML = '';
  for (const [name, text, params] of EXAMPLES) {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = name;
    b.onclick = () => { S.text = text; $('#eq').value = text; S.params = Object.assign({}, S.params, params); reparse(); };
    host.appendChild(b);
  }
}

// ---------- build
let curKey = 'Disc', outWarn = [];
function popt(px) { return { shape: curKey, style: S.style, amp_mm: S.amp_mm, line_mm: S.line_mm, fill_pct: S.fill_pct, rotate_deg: S.rotate_deg, mirror: S.mirror, off_x: S.off_x, off_y: S.off_y, px }; }
function domain() { return spec ? S.domain[spec.kind] : null; }
function sampleNow(n) { return C.sample(spec, S.params, domain(), n); }
// outline -> shape key (built-ins keep their name, Custom is fitted from a formula or from the pattern curve)
function resolveShape() {
  outWarn = [];
  if (S.shape !== 'Custom') { curKey = P5.SHAPES.includes(S.shape) ? S.shape : 'Disc'; return; }
  let sm;
  if (S.out_src === 'pattern') { if (spec.kind === 'surface') throw new Error('Outline needs a curve: the pattern is a surface. Use Own formula.'); sm = sampleNow(1500); }
  else { const os = C.parse(S.out_text); if (os.kind === 'surface') throw new Error('Outline needs a curve, not z = …'); sm = C.sample(os, {}, null, 1500); }
  const o = P5.fitOutline(sm.lines); curKey = o.key; outWarn = o.warn;
}

function reparse() {
  const err = $('#err');
  try { spec = C.parse(S.text); err.textContent = ''; $('#kind').textContent = spec.kind; }
  catch (e) { spec = null; err.textContent = e.message; }
  buildParamUI(); buildShapeUI(); schedule();
}

let timer = 0;
function schedule() { persist(); clearTimeout(timer); busy(true); timer = setTimeout(preview, 160); }

const halfCache = {};
function preview() {
  if (!spec || !ready) { if (!ready) busy(true, 'Setting up v5b parts…'); return; }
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
    } catch (e) { $('#err').textContent = e.message; last = null; viewer.set({ pos: new Float32Array(0), idx: new Uint32Array(0) }, [1, 1, 1]); $('#stat').innerHTML = ''; }
    busy(false);
  }, fresh ? 40 : 0);
}

function pieceOf(f) {          // clay pendant: top surface H (+ DZ), bail hole where the pin goes
  const { g, H2, M } = f, Hp = new Float32Array(g.N);
  for (let k = 0; k < g.N; k++) Hp[k] = M[k] && Math.hypot(g.X[k] - 0, g.Y[k] - 15.52) > 1.25 ? H2[k] + P5.DZ : 0;
  return GLV.pieceMesh({ H: Hp, nx: g.nx, ny: g.ny, px: g.px });
}
function halfView(b) {         // bottom half cut in half, insert seated, post screwed in
  const key = 'half' + curKey;
  if (!halfCache[key]) {
    const sp = P5.shared(curKey), M = P5.M.Manifold, keep = M.cube([60, 80, 60]).translate([0, -40, -10]);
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
    if (!halfCache['half' + curKey]) { busy(true, 'Building bottom half…'); setTimeout(() => { try { go(); } catch (e) { $('#err').textContent = e.message; } busy(false); }, 40); }
    else go();
    showInfo(); return;
  } else viewer.set(pieceOf(b.field), COL.piece);
  showInfo();
}

function clayOf(info) {
  const v = info.clay_cm3 * 1000 * (1 + S.extra / 100), g = v / 1000 * CLAYS[S.clay];
  return { g, d: Math.cbrt(6 * v / Math.PI) };
}
function showInfo() {
  if (!last) return;
  const { info, warn, field } = last.b, cl = clayOf(info);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const g = field.g; for (let k = 0; k < g.N; k++) if (field.M[k]) { x0 = Math.min(x0, g.X[k]); x1 = Math.max(x1, g.X[k]); y0 = Math.min(y0, g.Y[k]); y1 = Math.max(y1, g.Y[k]); }
  const w = x1 - x0 + g.px, h = y1 - y0 + g.px;
  $('#stat').innerHTML = `<span><b>${fmt(w, 1)}×${fmt(h, 1)}</b> mm</span><span><b>${fmt(cl.g, 1)}</b> g clay</span><span><b>${fmt(info.ml, 1)}</b> ml resin</span>` +
    (warn.length ? `<span class="no">⚠ ${warn.length}</span>` : '');
  const rows = [
    [true, 'Press', 'v5b, twist-on bottom half'],
    [true, 'Pendant', `${fmt(w, 1)} × ${fmt(h, 1)} mm, ${S.shape}`],
    [info.sheet <= 7.1, 'Clay sheet', fmt(info.sheet, 2) + ' mm (rails 6.9)'],
    [info.slope <= 70, 'Steepest wall', fmt(info.slope, 0) + '°'],
    [info.skin >= 0.8, 'Resin over thread', fmt(info.skin, 1) + ' mm'],
  ];
  for (const m of warn) if (!/sheet|Steep|thread/.test(m)) rows.push([false, 'Check', m]);
  for (const m of outWarn) rows.push([false, 'Outline', m]);
  for (const m of (last.saveWarn || [])) rows.push([false, 'Saved file', m]);
  $('#checks').innerHTML = rows.map(([ok, what, d]) => `<tr><td class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '!'}</td><td><b>${what}</b> ${d}</td></tr>`).join('') +
    `<tr><td class="ok">✓</td><td><b>Fit + thin lines</b> checked at print quality when saving</td></tr>`;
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
function makeFiles(step) {
  const smp = sampleNow(4000);
  step('Building insert…');
  const b = P5.build(smp, popt(0.05), true);
  if (b.info.overlap > 1e-3) throw new Error('insert hits the bottom half or post');
  if (last) { last.saveWarn = b.warn.filter(m => /lines|Grooves/.test(m)); showInfo(); }
  const base = (($('#dname').value || '').trim().replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, '-') || 'v5b') + '-' + stamp();
  const files = [[base + '-insert.stl', 'model/stl', C.stl(P5.meshOf(P5.flip(b.face, P5.ZB)))]];
  if (S.inc_half || S.inc_post) {
    step('Building bottom half…');
    const sp = P5.shared(curKey);
    if (S.inc_half) files.push([`v5b-bottom-half-${curKey.toLowerCase().replace(':', '-')}.stl`, 'model/stl', C.stl(P5.meshOf(P5.flip(sp.die, P5.ZDT)))]);
    if (S.inc_post) files.push(['v5b-post.stl', 'model/stl', C.stl(P5.meshOf(P5.flip(sp.post, P5.ZDT + P5.STROKE + P5.HEAD_T)))]);
  }
  const cl = clayOf(b.info), i = b.info;
  const notes = [`Formula: ${S.text}`, `Kind: ${spec.kind}`, `Sliders: ${spec.params.map(p => p + ' = ' + fmt(S.params[p], 3)).join(', ') || 'none'}`,
    `Outline: ${S.shape === 'Custom' ? 'Custom (' + (S.out_src === 'pattern' ? 'pattern curve' : S.out_text) + ')' : S.shape}. ${S.style === 'carved' ? 'Carved' : 'Raised'} ${S.amp_mm} mm, size ${S.fill_pct}%, rotate ${S.rotate_deg} deg, moved ${S.off_x}/${S.off_y} mm${S.mirror ? ', mirrored' : ''}${spec.kind !== 'surface' ? ', line ' + S.line_mm + ' mm' : ''}`,
    `Insert: ${fmt(i.ml, 2)} ml resin, ${b.face.numTri()} triangles. Fit: overlap with bottom half/post ${fmt(i.overlap, 4)} mm3 over the full ${P5.STROKE} mm stroke.`,
    `Pendant: 7.0 mm at the rim, sheet ${fmt(i.sheet, 2)} mm. Clay (${S.clay}): ${fmt(cl.g, 2)} g (+${S.extra}%).`,
    ...(b.warn.length ? ['Warnings: ' + b.warn.join(' ')] : []), '', USE, '', 'Made with Mould Maker (v5b geometry from stamp-cutter/v5b/build_v5.py).'].join('\n');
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
      const A = window.MouldApp;
      if (A) {
        A.reset();
        for (const [name, mime, data] of files) {
          A.begin(name, mime);
          for (let i = 0; i < data.length; i += 3 * 1024 * 512) A.chunk(b64(data.subarray(i, i + 3 * 1024 * 512)));
          A.end();
        }
        const msg = share ? A.share() : A.save();
        step(msg || ''); if (msg) toast(msg);
      } else {
        for (const [name, mime, data] of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; a.click(); }
        step('Downloaded ' + files.length + ' files');
      }
    } catch (e) { step('Could not build: ' + e.message); }
    btns.forEach(b => b.disabled = false);
  }, 30);
}

// ---------- my designs
function savedList() { try { return JSON.parse(localStorage.getItem('mould.saved') || '[]'); } catch (e) { return []; } }
function renderSaved() {
  const host = $('#savedList'), L = savedList(); host.innerHTML = L.length ? '' : '<p class="hint">Nothing kept yet.</p>';
  L.forEach((d, i) => {
    const r = document.createElement('div'); r.className = 'saved';
    r.innerHTML = `<div class="t"><div><b></b></div><small></small></div><button class="chip">Open</button><button class="x" aria-label="Delete">×</button>`;
    r.querySelector('b').textContent = d.name; r.querySelector('small').textContent = d.state.text;
    r.querySelector('.chip').onclick = () => {
      for (const k of Object.keys(DEF)) if (k in d.state && k !== 'page' && k !== 'view') S[k] = d.state[k];
      if (!P5.SHAPES.includes(S.shape) && S.shape !== 'Custom') S.shape = 'Disc';
      $('#eq').value = S.text; $('#dname').value = d.name; buildFilesUI(); reparse(); toast('Opened ' + d.name);
    };
    r.querySelector('.x').onclick = () => { const L2 = savedList(); L2.splice(i, 1); localStorage.setItem('mould.saved', JSON.stringify(L2)); renderSaved(); };
    host.appendChild(r);
  });
}
$('#keep').onclick = () => {
  const name = ($('#dname').value || '').trim() || ('Design ' + (savedList().length + 1));
  const st = Object.assign({}, S); delete st.page; delete st.view;
  const L = savedList().filter(d => d.name !== name); L.unshift({ name, state: st }); localStorage.setItem('mould.saved', JSON.stringify(L.slice(0, 60)));
  $('#dname').value = name; renderSaved(); toast('Kept ' + name);
};

// ---------- wiring
function page(p) {
  S.page = p; persist();
  document.querySelectorAll('#steps button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  document.querySelectorAll('.page').forEach(s => s.classList.toggle('on', s.id === 'p-' + p));
}
document.querySelectorAll('#steps button').forEach(b => b.onclick = () => page(b.dataset.p));
document.querySelectorAll('.vtabs .pill').forEach(b => b.onclick = () => {
  S.view = b.dataset.v; persist();
  document.querySelectorAll('.vtabs .pill').forEach(x => x.classList.toggle('on', x === b)); show();
});
$('#reset').onclick = () => viewer.reset();
const hist = [];
$('#rand').onclick = () => {
  hist.push({ text: S.text, params: Object.assign({}, S.params), domain: JSON.parse(JSON.stringify(S.domain)) }); if (hist.length > 30) hist.shift();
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
$('#undo').onclick = () => {
  const h = hist.pop(); if (!h) { toast('Nothing to go back to'); return; }
  S.text = h.text; S.params = h.params; S.domain = h.domain; $('#eq').value = h.text; reparse();
};
$('#saveFiles').onclick = () => deliver(false);
$('#shareFiles').onclick = () => deliver(true);
let eqT = 0;
$('#eq').addEventListener('input', () => { S.text = $('#eq').value; clearTimeout(eqT); eqT = setTimeout(reparse, 350); });

$('#eq').value = S.text;
document.querySelectorAll('.vtabs .pill').forEach(x => x.classList.toggle('on', x.dataset.v === S.view));
buildExamples(); buildClayUI(); buildFilesUI(); renderSaved(); page(S.page === 'mould' ? 'shape' : (S.page || 'design')); reparse();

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
