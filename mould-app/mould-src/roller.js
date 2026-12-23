/* Rollers: a pattern that wraps round a roller with no seam. Pick or draw a pattern, see the rolled clay and the roller, save print files.
   Engine in roller-core.js; this file is the screen. */
(function (G) {
'use strict';
if (typeof document === 'undefined' || !G.MouldUI) return;
const R = G.MouldRollerCore, UI = G.MouldUI, V5 = G.V5B, MIX = G.MouldMix, KEY = 'mould.roller';
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const btn = (cls, txt, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.onclick = fn; return b; };
const css = el('style'); css.textContent = `
#p-roller .rgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; margin: 10px 0 4px; }
#p-roller .rt { border: 1px solid var(--outline); border-radius: 12px; background: var(--surface); color: var(--ink); padding: 5px 5px 6px; display: grid; gap: 4px; font: var(--t-small); text-align: center; min-width: 0; }
#p-roller .rt canvas { width: 100%; height: 58px; border-radius: 8px; display: block; background: var(--surface-2); } #p-roller .rt span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#p-roller .rt.on { background: var(--pc); border: 2px solid var(--primary); color: var(--on-pc); padding: 4px 4px 5px; }
#p-roller .rview { position: sticky; top: 0; z-index: 3; height: 34vh; min-height: 220px; background: var(--stage); }
#p-roller .rview canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; } #p-roller .rview .clay { object-fit: contain; }
#p-roller .rview .cap { position: absolute; left: 12px; right: 12px; bottom: 8px; color: var(--on-stage-muted); font: var(--t-small); pointer-events: none; text-align: center; }
#p-roller .seg { grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); margin: 4px 0 10px; }
#p-roller .own { width: 100%; aspect-ratio: 1; max-height: 60vh; border-radius: 12px; touch-action: none; display: block; margin: 8px auto; border: 1px solid var(--outline); }
#p-roller .chk { display: flex; gap: 8px; align-items: flex-start; margin: 8px 0 0; font: var(--t-small); font-size: .875rem; } #p-roller .chk svg { flex: none; width: 20px; height: 20px; }
#p-roller ol { margin: 6px 0 0; padding-left: 20px; } #p-roller li { margin: 6px 0; font: var(--t-small); font-size: .875rem; }`;
document.head.append(css);

let o = R.tidy({ text: 'made by hand' }), view = 'clay', cv = null, viewer = null, ui = {}, timer = 0, art = null, last = null, busy = false, made = false, seenArt = '';
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') o = R.tidy(s); } catch (e) {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
const moulds = () => { try { return G.MouldLib.db().moulds.filter(m => m && m.id && (m.text || (m.state && (m.state.text || m.state.art || m.state.baked)))); } catch (e) { return []; } };
const stateOf = m => Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' });
const artCache = new Map(), sum = t => { let a = 2166136261, b = 5381; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0; } return a + '.' + b + '.' + t.length; };
function artOf(m, n) {             // a saved mould as a motif: its lines, or its drawn height
  const st = stateOf(m), key = n + '|' + sum(JSON.stringify(st));      // every change to the mould counts, not only its length
  if (artCache.has(key)) return artCache.get(key);
  let a = null; try { const s = MIX.sample(st, n); if (s.heightAt) a = { heightAt: s.heightAt, half: 16 }; else { const L = s.lines.filter(l => !MIX.isCorner(l)); if (L.length) a = { lines: L }; } } catch (e) {}
  if (artCache.size > 60) artCache.clear(); artCache.set(key, a); return a;
}
const FACES = { plain: '700 200px Bric, sans-serif', round: '400 200px Bagel, Bric, sans-serif', slant: 'italic 400 200px CardStix, Georgia, serif' };
let faces = 0; try { if (document.fonts) for (const f of Object.values(FACES)) document.fonts.load(f, 'Abc').then(() => { faces++; wordKey = ''; if (made && o.src === 'text') refresh(); }, () => {}); } catch (e) {}
let wordArt = null, wordKey = '';
function words() {              // the words as a coverage picture, cropped to the ink; height = letter height
  const t = o.text.trim(), key = o.face + '|' + t; if (!t) return null; if (key === wordKey) return wordArt;
  const c = el('canvas'), x = c.getContext('2d', { willReadFrequently: true }); const F = FACES[o.face] || FACES.plain; x.font = F; const wide = x.measureText(t).width, px = Math.min(200, 200 * 5600 / Math.max(1, wide)), G2 = F.replace('200px', px.toFixed(1) + 'px'); c.width = Math.ceil(wide * px / 200) + 200; c.height = 360; x.font = G2; x.textBaseline = 'middle'; x.fillText(t, 100, 180);
  const D = x.getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (D[(j * c.width + i) * 4 + 3] > 100) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  wordKey = key; if (x1 < 0) return wordArt = null; const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) m[j * w + i] = D[((j + y0) * c.width + i + x0) * 4 + 3] / 255;
  return wordArt = { m, w, h, asp: w / h };
}
const theMould = () => o.mould || moulds().find(x => x.id === o.id);      // a kept roller carries its own copy of the mould
function source() { if (o.src === 'text') return words(); if (o.src !== 'art') return null; const m = theMould(); return m ? artOf(m, 1200) : null; }

/* ---------- pictures ---------- */
function paintTile(c, q, a, wmm, hmm) {
  const W = c.width = 184, H = c.height = 116, t = R.tile(q, a, 0.22), nx = Math.round(wmm / t.px), ny = Math.round(hmm / t.py), Z = new Float32Array(nx * ny), sg = q.style === 'pressed' ? -1 : 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) Z[j * nx + i] = sg * q.depth * t.H[j % t.ny * t.nx + i % t.nx];
  c.getContext('2d').putImageData(new ImageData(R.shade({ Z, nx, ny, res: t.px, dy: t.py }, W, H, q), W, H), 0, 0);
}
function drawClay() {
  const c = ui.clay, len = last.f.C * 1.06, st = R.strip(o, last.f, len, 0.16), W = 1100, H = Math.round(W * o.W / len); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.putImageData(new ImageData(R.shade(st, W, H, o), W, H), 0, 0);
  const n = cuts(x, len, W, H); ui.cap.textContent = CAP.clay + (n ? `. Room for ${n} ${o.cut === 'V6' ? 'pendant' : 'earring'}${n > 1 ? 's' : ''}` : o.cut ? '. Too narrow for that piece' : '');
}
const CAP = { clay: 'The clay after one full turn', use: 'Rolling. Drag to turn it', plate: 'How it prints' };
let v6 = null;
function cutter() {             // outline of a finished piece, mm
  if (o.cut === 'V6') { if (!v6 && UI.ready()) try { v6 = V5.scoped(() => { const P = V5.outlineCS('V6').toPolygons(); return P.sort((a, b) => b.length - a.length)[0].map(p => [p[0], p[1]]); }, () => []); } catch (e) {} return v6; }
  if (o.cut === 'ear') { const L = (V5.earShapes() || []).filter(e => !e.soon), e = L.find(x => x.name === UI.state().ear) || L[0]; return e && e.pts; } return null;
}
function cuts(x, len, W, H) {
  const P = cutter(); if (!P) return 0; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [a, b] of P) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
  const w = x1 - x0, h = y1 - y0, g = 2.5, nx = Math.floor((len + g) / (w + g)), ny = Math.floor((o.W + g) / (h + g)), k = W / len; if (nx < 1 || ny < 1) return 0;
  const p = new Path2D(), ox = (len - nx * (w + g) + g) / 2, oy = (o.W - ny * (h + g) + g) / 2; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { P.forEach(([a, b], q) => { const X = (ox + i * (w + g) + a - x0) * k, Y = H - (oy + j * (h + g) + b - y0) * k; q ? p.lineTo(X, Y) : p.moveTo(X, Y); }); p.closePath(); }
  x.save(); const all = new Path2D(p); all.rect(0, 0, W, H); x.fillStyle = 'rgba(251,248,242,.62)'; x.fill(all, 'evenodd'); x.lineWidth = 3; x.strokeStyle = '#6e3c1e'; x.stroke(p); x.restore(); return nx * ny;
}
const COL = { roller: [0.62, 0.72, 0.66], grip: [0.42, 0.5, 0.47], clay: [0.9, 0.7, 0.56], rail: [0.55, 0.6, 0.66] };
function refresh(slow) { clearTimeout(timer); keep(); timer = setTimeout(update, slow ? 160 : 10); }
function update() {
  if (!made) return; art = source();
  try {
    if (o.src === 'art' && !art) { say(o.id && moulds().length ? 'That mould is gone or has no lines. Pick another one below.' : 'Pick one of your moulds below.', true); ui.save.forEach(b => b.disabled = true); last = null; return; }
    if (o.src === 'text' && !art) { say('Type a word first.', true); ui.save.forEach(b => b.disabled = true); last = null; return; }
    const t = R.tile(o, art, 0.22), f = R.field(o, t), k = R.checks(o, t, f); last = { t, f, k }; stats(); if (view === 'clay') drawClay(); else show3d();
  } catch (e) { last = null; ui.save.forEach(b => b.disabled = true); say('Could not draw this one: ' + e.message, true); }
}
function show3d() {
  if (!UI.ready()) { say('Setting up the 3D part…'); setTimeout(() => view !== 'clay' && made && show3d(), 600); return; }
  if (!viewer) { viewer = new G.MouldGL.Viewer(ui.cv3); viewer.yaw = 0.5; viewer.pitch = 1.0; viewer.zoom = 0.72; }
  try { const b = R.build(o, art, 0.35); if (view === 'use') viewer.set(R.scene(o, b, 78, COL)); else viewer.set(b.plates[Math.min(ui.pl || 0, b.plates.length - 1)].mesh, COL.roller); stats(b); }
  catch (e) { fail(e); }
}
function fail(e) { if (UI.revive && UI.revive(e)) { say('The 3D engine ran out of room, so it restarted. Please try again.', true); return; } say('Could not build it: ' + (e && e.message || e), true); }
function say(t, bad) { ui.msg.textContent = t || ''; ui.msg.style.color = bad ? 'var(--ink)' : ''; }
const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
function stats(b) {
  ui.how.replaceChildren(...how().map(t => el('li', '', t)));
  const k = last.k, d = last.f.d; say('');
  ui.stat.innerHTML = `<span><b>${k.repeats}</b> repeats round</span><span>one turn <b>${k.C.toFixed(0)} mm</b></span><span>push <b>${k.effort}</b></span>` + (b ? `<span>resin <b>${Object.values(b.ml).reduce((a, x) => a + x, 0).toFixed(0)} ml</b></span><span><b>${b.plates.length}</b> plate${b.plates.length > 1 ? 's' : ''}</span><span><b>${Math.round(Math.max(...b.plates.map(q => q.z)) / 0.05)}</b> layers at 0.05</span>` : '');
  const okay = [`Repeat is ${k.tw.toFixed(1)} mm and meets itself at the join`, `Roller ${(2 * d.Rmax).toFixed(1)} mm across, ${d.L.toFixed(0)} mm long`];
  if (o.src !== 'text' && k.off > 0.02 && k.off <= 0.15) okay.push(`${o.src === 'pat' ? 'Pattern' : 'Design'} comes out at ${k.real.toFixed(o.src === 'pat' ? 0 : 1)} ${k.unit}, so it joins`);
  if (o.src === 'art' && art && art.heightAt) okay.push(`${last.t.dug ? 'Lowered' : 'Raised'} parts of this design come out ${o.style === 'pressed' ? 'sunk into' : 'standing up on'} the clay`);
  okay.push(...k.notes);
  if (o.src === 'art' && o.lay === 'all') okay.push(last.t.cell.rep ? 'This design repeats by itself, so there is no mirror line' : 'No repeat of its own, so every second one is mirrored. Half step has no mirror line');
  ui.chk.replaceChildren(...k.list.map(c => { const r = el('div', 'chk'); r.innerHTML = ic('alert') + '<span></span>'; r.lastChild.textContent = c.m; return r; }), ...okay.map(m => { const r = el('div', 'chk'); r.innerHTML = ic('check') + '<span></span>'; r.lastChild.textContent = m; return r; }));
  ui.save.forEach(x => { x.disabled = busy || k.list.some(c => c.lvl === 'bad'); });
}

/* ---------- controls ---------- */
function seg(host, list, get, set) { const s = el('div', 'seg'); for (const [k, n] of list) { const b = btn('', n, () => { set(k); s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.k === get())); }); b.dataset.k = k; b.classList.toggle('on', get() === k); s.append(b); } host.append(s); return s; }
const sl = (host, key, label, lo, hi, step, unit) => UI.slider(host, key, label, lo, hi, step, unit, () => refresh(true), () => o[key], v => { o[key] = v; });
function card(title) { const c = el('div', 'card'); if (title) c.append(el('div', 'lbl', title)); return c; }
let fitDepth = 0; const bestFit = () => { try { if (o.depth === fitDepth) o.depth = R.DEF.depth; const q = R.suggest(o, source()); if (q) { Object.assign(o, q); fitDepth = q.depth || 0; } } catch (e) {} };      // size, layout, line width and depth at which this design stays open and rolls easily
const thumbs = [];
function buildPick() {
  const c = ui.pick; c.replaceChildren(el('div', 'lbl', 'Pattern')); seg(c, [['pat', 'Built in'], ['art', 'My moulds'], ['text', 'Words'], ['own', 'Draw']], () => o.src, k => { o.src = k; buildPick(); buildSize(); refresh(); });
  thumbs.length = 0;
  if (o.src === 'own') { ownPad(c); return; }
  if (o.src === 'text') { const f = el('input'); f.type = 'text'; f.maxLength = 40; f.value = o.text; f.id = 'rollText'; f.setAttribute('aria-label', 'Words on the roller'); f.style.width = '100%'; f.oninput = () => { o.text = f.value; refresh(true); }; c.append(f, el('p', 'hint', 'They read the right way round in the clay. The roller itself is mirrored for you.')); seg(c, [['plain', 'Plain'], ['round', 'Round'], ['slant', 'Slanted']], () => o.face, k => { o.face = k; refresh(); }); return; }
  const g = el('div', 'rgrid'), list = o.src === 'pat' ? R.PATS.map(p => ({ id: p.k, n: p.n })) : moulds().map(m => ({ id: m.id, n: m.name || 'Mould', m }));
  if (!list.length) c.append(el('p', 'hint', 'No saved moulds yet. Save a design first, or use a built-in pattern.'));
  if (o.src === 'art' && list.length && !o.id) { o.id = list[0].id; bestFit(); }
  if (o.src === 'art' && o.mould) c.append(el('p', 'hint', `This kept roller uses its own copy of ${o.mould.name || 'the mould'}. Tap a mould to change it.`));
  for (const x of list) { const b = btn('rt', '', () => { if (o.src === 'pat') o.pat = x.id; else { o.id = x.id; delete o.mould; bestFit(); } g.querySelectorAll('.rt').forEach(y => y.classList.toggle('on', y === b)); buildSize(); refresh(); }), cvs = el('canvas'); b.dataset.pat = x.id; b.append(cvs, el('span', '', x.n)); b.classList.toggle('on', x.id === (o.src === 'pat' ? o.pat : o.mould ? '' : o.id)); g.append(b);
    thumbs.push(() => { const q = Object.assign({}, R.DEF, o.src === 'pat' ? { pat: x.id, style: o.style } : { src: 'art', motif: 30, gap: 3, lay: 'grid', line: 0.9, style: o.style }), a = x.m ? artOf(x.m, 500) : null; if (x.m && !a) return; const w = 34; paintTile(cvs, q, a, w, w * 58 / 92); }); }
  c.append(g); const run = () => { const f = thumbs.shift(); if (!f || !g.isConnected) return; try { f(); } catch (e) {} setTimeout(run, 4); }; setTimeout(run, 60);
}
function ownPad(host) {         // draw on one tile; the eight copies round it show how it meets itself
  const c = el('canvas', 'own'); c.width = c.height = 720; const x = c.getContext('2d'), Z = 1.7; let cur = null;
  const paint = () => { x.fillStyle = '#e9c3a4'; x.fillRect(0, 0, 720, 720); const s = 720 / Z, off = (720 - s) / 2; x.lineCap = x.lineJoin = 'round';
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { x.strokeStyle = a || b ? 'rgba(110,60,30,.35)' : '#6e3c1e'; for (const q of o.own) { x.lineWidth = Math.max(2, o.line * (q.w || 1) / (o.motif * 1.6) * s); x.beginPath(); q.p.forEach(([u, v], i) => { const X = off + (u + a) * s, Y = off + (1 - v - b) * s; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); if (q.p.length === 1) { const [u, v] = q.p[0]; x.lineTo(off + (u + a) * s + 0.1, off + (1 - v - b) * s); } x.stroke(); } }
    x.setLineDash([8, 8]); x.lineWidth = 2; x.strokeStyle = 'rgba(60,40,30,.6)'; x.strokeRect(off, off, s, s); x.setLineDash([]); };
  const at = e => { const r = c.getBoundingClientRect(), s = 1 / Z, u = (e.clientX - r.left) / r.width, v = 1 - (e.clientY - r.top) / r.height; return [(u - (1 - s) / 2) / s, (v - (1 - s) / 2) / s]; };
  c.onpointerdown = e => { e.preventDefault(); c.setPointerCapture(e.pointerId); cur = { p: [at(e)], w: 1 }; o.own.push(cur); paint(); };
  c.onpointermove = e => { if (!cur) return; const p = at(e), q = cur.p[cur.p.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.008) { cur.p.push(p.map(v => Math.round(v * 1e4) / 1e4)); paint(); } };
  c.onpointerup = c.onpointercancel = () => { if (cur) { cur = null; refresh(); } };
  const row = el('div', 'chips'); row.append(btn('chip', 'Undo', () => { o.own.pop(); paint(); refresh(); }), btn('chip', 'Mirror it', () => { o.own.push(...o.own.map(q => ({ w: q.w, p: q.p.map(([u, v]) => [1 - u, v]) }))); paint(); refresh(); }), btn('chip', 'Clear', () => { o.own = []; paint(); refresh(); }));
  host.append(el('p', 'hint', 'Draw inside the dashed box. Lines that leave one side come back on the other, so it always joins.'), c, row); ui.paintOwn = paint; paint();
}
function buildSize() {
  const c = ui.size; c.replaceChildren(el('div', 'lbl', 'Look'));
  seg(c, [['pressed', 'Pressed in'], ['raised', 'Stands up']], () => o.style, k => { o.style = k; buildPick(); refresh(); });
  if (o.src === 'pat') sl(c, 'size', 'Pattern size', 50, 250, 5, '%'); else sl(c, 'motif', o.src === 'own' ? 'Tile size' : o.src === 'text' ? 'Letter height' : 'Design size', 6, 80, 0.5, 'mm');
  if (o.src === 'art') { const a = source(); if (a && a.lines) c.append(btn('chip', 'Best fit', () => { bestFit(); buildSize(); refresh(); })); if (o.lay !== 'all') sl(c, 'gap', 'Gap', 0, 20, 0.5, 'mm'); sl(c, 'turn', 'Turn', -180, 180, 5, '°'); seg(c, [['half', 'Half step'], ['grid', 'Straight'], ['flip', 'Flipped'], ['all', 'All over']], () => o.lay, k => { o.lay = k; if (k === 'all' && o.motif < 22) o.motif = 28; buildSize(); refresh(); }); }
  if (o.src === 'text') { sl(c, 'gap', 'Gap', 0, 20, 0.5, 'mm'); seg(c, [['half', 'Half step'], ['grid', 'Straight'], ['flip', 'Both ways up']], () => o.lay === 'all' ? 'half' : o.lay, k => { o.lay = k; refresh(); }); sl(c, 'depth', 'Depth', 0.3, 2, 0.05, 'mm'); return; }
  const p = R.PATS.find(q => q.k === o.pat); if (!(o.src === 'pat' && p && p.soft)) { if (!(o.src === 'pat' && p && p.fixed)) sl(c, 'line', 'Line width', 0.5, 4, 0.1, 'mm'); seg(c, [['flat', 'Flat lines'], ['round', 'Round lines']], () => o.edge, k => { o.edge = k; refresh(); }); }
  sl(c, 'depth', 'Depth', 0.3, 2, 0.05, 'mm');
  if (o.src === 'pat' && p && p.make) c.append(btn('chip', 'Another one like this', () => { o.seed = o.seed % 9999 + 1; refresh(); }));
}
function buildRoller() {
  const c = ui.body; c.replaceChildren(el('div', 'lbl', 'Roller'));
  const SZ = { s: [28, 30], m: [38, 50], l: [50, 80] }, szOf = () => Object.keys(SZ).find(k => SZ[k][0] === o.D && SZ[k][1] === o.W) || '';
  seg(c, [['s', 'Small'], ['m', 'Normal'], ['l', 'Big']], szOf, k => { [o.D, o.W] = SZ[k]; buildRoller(); refresh(); });
  sl(c, 'W', 'Pattern width', 20, 100, 1, 'mm'); sl(c, 'D', 'Roller across', 24, 80, 1, 'mm');
  seg(c, [['grips', 'With grips'], ['bare', 'Roller only']], () => o.hold, k => { o.hold = k; buildRoller(); refresh(); });
  sl(c, 'rail', 'Side rails (clay thickness)', 0, 8, 0.5, 'mm');
  const d = el('details'); d.append(el('summary', '', 'Fit and strength')); sl(d, 'fit', 'Gap round the grips', 0.15, 0.6, 0.05, 'mm'); sl(d, 'wall', 'Wall', 2, 5, 0.25, 'mm'); sl(d, 'draft', 'Side slope', 10, 45, 1, '°');
  if (o.hold === 'grips') d.append(el('p', 'hint', 'New resin or new settings? Print this first: a ring, a screw and a nut. The ring must spin on both, and the screw must turn in by hand. Tight: more gap. Wobbly: less.'), btn('chip', 'Save a small fit test', fitTest));
  c.append(d, btn('chip', 'Back to normal sizes', () => { for (const k of ['size', 'D', 'W', 'wall', 'fit', 'draft', 'rail', 'hold', 'depth', 'line']) o[k] = R.DEF[k]; if (o.src === 'art') bestFit(); buildSize(); buildRoller(); refresh(); }));
}
const nameOf = () => (o.src === 'pat' ? (R.PATS.find(p => p.k === o.pat) || {}).n : o.src === 'own' ? 'My drawing' : o.src === 'text' ? o.text.trim() || 'Words' : (theMould() || {}).name || 'design').trim();
const how = () => ['Print at 0.05 mm layers (0.02 works too, but takes 2.5 times the layers), straight on the plate, no supports. The parts already stand the right way up.', `Wash the inside of the roller${o.hold === 'grips' ? ' and the grips' : ''} well. Let it dry, then cure it standing up, turned once.`,
  o.hold === 'grips' ? 'Slide the roller on the long grip and screw the short grip on until it stops. The roller must still spin.' : 'Roll it under flat hands, one on each plain end.', o.rail > 0 ? 'Dust the roller and the clay with cornstarch. Lay the clay between the rails, a little thicker than them.' : 'Dust the roller and the clay with cornstarch. There are no rails, so keep the push even.',
  `Roll once, slowly, one way only${o.rail > 0 ? ', with the ends on the rails' : ''}. A second pass doubles the pattern.`];
function save(share) {
  if (busy) return; if (!UI.ready()) { UI.toast('Still setting up'); return; } if (share === 'github' && !(G.MouldGH && G.MouldGH.ready())) { UI.toast('Set up GitHub first: Settings › GitHub settings'); return; }
  busy = true; ui.save.forEach(b => b.disabled = true); say('Building the print files…');
  setTimeout(() => { let p; try {
    const b = R.build(o, source(), 0.12), k = R.checks(o, b.tile, b.field), base = 'roller-' + (nameOf().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || (o.src === 'text' ? 'words' : 'design')), n = b.plates.length, stop = k.list.find(c => c.lvl === 'bad'); if (stop) throw new Error(stop.m);
    for (const q of b.plates) if (G.MouldCore.edgeCheck(q.mesh) !== 0) throw new Error('the print file did not close'); if (b.plates.some(q => q.big)) throw new Error('a part is bigger than the plate');
    const ml = Object.values(b.ml).reduce((a, x) => a + x, 0), notes = [`Pattern roller: ${nameOf()}`, `Roller ${(2 * b.field.d.Rmax).toFixed(1)} mm across, ${b.field.d.L.toFixed(0)} mm long. ${k.repeats} repeats of ${k.tw.toFixed(2)} mm, one turn is ${k.C.toFixed(1)} mm.`, `Design ${o.style === 'pressed' ? 'pressed into' : 'standing up on'} the clay, ${o.depth} mm.`, `Resin about ${ml.toFixed(0)} ml.`, ...b.plates.map((q, i) => `Plate ${i + 1}: ${q.names.join(', ')}. ${q.z.toFixed(0)} mm tall.`), '', ...how().map((t, i) => `${i + 1}. ${t}`), '', 'Made with Mould Maker.'].join('\n');
    const files = b.plates.map((q, i) => [`${base}${n > 1 ? '-plate-' + (i + 1) : ''}.stl`, 'model/stl', UI.stl(q.mesh)]); files.push([base + '-notes.txt', 'text/plain', new TextEncoder().encode(notes + '\n')]);
    const said = `${n} print file${n > 1 ? 's' : ''}, about ${ml.toFixed(0)} ml resin.`; p = share === 'github' ? G.MouldGH.send(files, 'rollers', say).then(t => said + ' ' + (t || '')) : Promise.resolve(said + ' ' + (UI.sendFiles(files, share) || ''));
  } catch (e) { p = Promise.reject(e); }
    p.then(t => { busy = false; if (last) stats(); say(t); }, e => { busy = false; if (last) stats(); fail(e); }); }, 40);
}
function fitTest() {
  if (busy) return; if (!UI.ready()) { UI.toast('Still setting up'); return; }
  try { const b = R.fitTest(o); if (G.MouldCore.edgeCheck(b.plates[0].mesh) !== 0) throw new Error('the print file did not close'); UI.toast(`Fit test, about ${b.ml.toFixed(0)} ml. ` + (UI.sendFiles([[`roller-fit-test-gap-${o.fit.toFixed(2)}.stl`, 'model/stl', UI.stl(b.plates[0].mesh)]], false) || '')); } catch (e) { fail(e); UI.toast('Could not build it: ' + (e && e.message || e)); }
}
function make() {
  const host = document.getElementById('p-roller'); if (!host) return; made = true;
  const head = el('div', 'phead'); head.append(el('h2', '', 'Pattern roller'));
  const v = el('div', 'view rview'), tabs = el('div', 'vtabs'); ui.clay = el('canvas', 'clay'); ui.cv3 = el('canvas'); ui.cap = el('div', 'cap');
  const setView = k => { view = k; tabs.querySelectorAll('.pill').forEach(b => b.classList.toggle('on', b.dataset.v === k)); ui.clay.style.display = k === 'clay' ? '' : 'none'; ui.cv3.style.display = k === 'clay' ? 'none' : ''; ui.cap.textContent = CAP[k]; };
  for (const [k, n] of [['clay', 'Clay'], ['use', 'Roller'], ['plate', 'Print plate']]) { const b = btn('pill', n, () => { setView(k); update(); }); b.dataset.v = k; tabs.append(b); }
  v.append(ui.clay, ui.cv3, ui.cap, tabs); ui.stat = el('div', 'stat'); ui.msg = el('p', 'hint');
  ui.cut = el('div'); seg(ui.cut, [['', 'Whole strip'], ['V6', 'Pendants'], ['ear', 'Earrings']], () => o.cut, k => { o.cut = k; if (view !== 'clay') setView('clay'); refresh(); });
  ui.kept = card('Kept rollers'); ui.pick = card(); ui.size = card(); ui.body = card(); const chk = card('Checks'); ui.chk = el('div'); chk.append(ui.chk);
  const files = card('Print files for the Mars 5'), row = el('div', 'row3'); ui.save = [btn('big', 'Save', () => save(false)), btn('big alt', 'Share', () => save(true)), btn('big alt', 'GitHub', () => save('github'))]; ui.save[0].id = 'rollSave'; row.append(...ui.save); files.append(row, btn('chip', 'Keep this roller', keepRoller), ui.msg);
  const tips = el('details'); tips.append(el('summary', '', 'How to print it and roll with it')); ui.how = el('ol'); tips.append(ui.how); files.append(tips);
  host.replaceChildren(head, v, ui.stat, ui.cut, ui.kept, ui.pick, ui.size, ui.body, chk, files); setView('clay'); buildAll(); buildKept();
}
function buildAll() { buildPick(); buildSize(); buildRoller(); }
/* ---------- kept rollers: in the library file, so backups carry them ---------- */
const kept = () => { try { const d = G.MouldLib.db(); return Array.isArray(d.rollers) ? d.rollers : (d.rollers = []); } catch (e) { return []; } };
const clean = R.tidy;
function keepRoller() {
  if (!last) { UI.toast('Nothing to keep yet'); return; } const L = kept(), st = clean(o), t = Date.now(); if (st.src !== 'art') delete st.mould; else if (!st.mould) { const m = theMould(); if (m) st.mould = JSON.parse(JSON.stringify({ name: m.name || '', state: stateOf(m) })); } let n = nameOf(), k = 2; while (L.some(x => x.name === n)) n = nameOf() + ' ' + k++;
  L.unshift({ id: 'r' + t.toString(36) + Math.floor(Math.random() * 1e6).toString(36), name: n, state: st, created: t, updated: t }); G.MouldLib.save(); buildKept(); UI.toast('Kept: ' + n);
}
function buildKept() {
  const L = kept(); ui.kept.style.display = L.length ? '' : 'none'; ui.kept.replaceChildren(el('div', 'lbl', 'Kept rollers')); const g = el('div', 'rgrid'), todo = [];
  for (const r of L) { const b = btn('rt', '', () => { o = clean(r.state); buildAll(); refresh(); UI.toast(r.name); }), c = el('canvas'), x = btn('chip', 'Remove', () => { if (x.dataset.sure) { const D = kept(), i = D.indexOf(r); if (i >= 0) D.splice(i, 1); G.MouldLib.save(); buildKept(); } else { x.dataset.sure = 1; x.textContent = 'Sure?'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 3000); } }), w = el('div'); w.style.cssText = 'display:grid;gap:4px;min-width:0'; b.append(c, el('span', '', r.name)); w.append(b, x); g.append(w);
    todo.push(() => { const q = clean(r.state), was = o; let a = null; try { o = q; a = source(); } finally { o = was; } if ((q.src === 'art' || q.src === 'text') && !a) return; paintTile(c, q, a, 34, 34 * 58 / 92); }); }
  ui.kept.append(g); const run = () => { const f = todo.shift(); if (!f || !g.isConnected) return; try { f(); } catch (e) {} setTimeout(run, 4); }; setTimeout(run, 80);
}
G.MouldRoller = { home() { const n = moulds().map(m => m.id + (m.name || '')).join(); if (!made) { make(); seenArt = n; } else if (n !== seenArt) { seenArt = n; artCache.clear(); if (o.src === 'art') buildPick(); } if (made) buildKept(); update(); }, state: () => o, view: () => view };
if (document.body.dataset.page === 'roller') setTimeout(() => G.MouldRoller.home(), 0);      // the app opened on this page
})(typeof window !== 'undefined' ? window : globalThis);
