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

let o = Object.assign({}, R.DEF, { own: [] }), view = 'clay', cv = null, viewer = null, ui = {}, timer = 0, art = null, last = null, busy = false, made = false, seenArt = '';
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') for (const k of Object.keys(o)) if (typeof s[k] === typeof o[k]) o[k] = s[k]; if (s && s.id) o.id = s.id; } catch (e) {}
if (!Array.isArray(o.own)) o.own = [];
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
const moulds = () => { try { return G.MouldLib.db().moulds.filter(m => m && m.id && (m.text || (m.state && (m.state.text || m.state.art || m.state.baked)))); } catch (e) { return []; } };
const stateOf = m => Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' });
const artCache = new Map();
function artOf(m, n) {             // a saved mould as a motif: its lines, or its drawn height
  const st = stateOf(m), key = m.id + '|' + n + '|' + JSON.stringify(st).length + '|' + st.text; if (artCache.has(key)) return artCache.get(key);
  let a = null; try { const s = MIX.sample(st, n); if (s.heightAt) a = { heightAt: s.heightAt, half: 16 }; else { const L = s.lines.filter(l => !MIX.isCorner(l)); if (L.length) a = { lines: L }; } } catch (e) {}
  if (artCache.size > 60) artCache.clear(); artCache.set(key, a); return a;
}
function source() { if (o.src !== 'art') return null; const m = moulds().find(x => x.id === o.id); return m ? artOf(m, 1200) : null; }

/* ---------- pictures ---------- */
function paintTile(c, q, a, wmm, hmm) {
  const W = c.width = 184, H = c.height = 116, t = R.tile(q, a, 0.22), nx = Math.round(wmm / 0.22), ny = Math.round(hmm / 0.22), Z = new Float32Array(nx * ny), sg = q.style === 'pressed' ? -1 : 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) Z[j * nx + i] = sg * q.depth * t.H[Math.floor(j * 0.22 / t.py) % t.ny * t.nx + Math.floor(i * 0.22 / t.px) % t.nx];
  c.getContext('2d').putImageData(new ImageData(R.shade({ Z, nx, ny, res: 0.22, dy: 0.22 }, W, H, q), W, H), 0, 0);
}
function drawClay() {
  const c = ui.clay, len = last.f.C * 1.06, st = R.strip(o, last.f, len, 0.16), W = 1100, H = Math.round(W * o.W / len); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.putImageData(new ImageData(R.shade(st, W, H, o), W, H), 0, 0);
}
const COL = { roller: [0.62, 0.72, 0.66], grip: [0.42, 0.5, 0.47], clay: [0.9, 0.7, 0.56], rail: [0.55, 0.6, 0.66] };
function refresh(slow) { clearTimeout(timer); keep(); timer = setTimeout(update, slow ? 160 : 10); }
function update() {
  if (!made) return; art = source();
  try {
    if (o.src === 'art' && !art) { say('Pick one of your moulds below.', true); last = null; return; }
    const t = R.tile(o, art, 0.22), f = R.field(o, t), k = R.checks(o, t, f); last = { t, f, k }; stats(); if (view === 'clay') drawClay(); else show3d();
  } catch (e) { say('Could not draw this one: ' + e.message, true); }
}
function show3d() {
  if (!UI.ready()) { say('Setting up the 3D part…'); setTimeout(() => view !== 'clay' && made && show3d(), 600); return; }
  if (!viewer) { viewer = new G.MouldGL.Viewer(ui.cv3); viewer.yaw = 0.5; viewer.pitch = 1.0; viewer.zoom = 0.72; }
  try { const b = R.build(o, art, 0.35); if (view === 'use') viewer.set(R.scene(o, b, 78, COL)); else viewer.set(b.plates[Math.min(ui.pl || 0, b.plates.length - 1)].mesh, COL.roller); stats(b); }
  catch (e) { fail(e); }
}
function fail(e) { say('Could not build it: ' + (e && e.message || e), true); }
function say(t, bad) { ui.msg.textContent = t || ''; ui.msg.style.color = bad ? 'var(--ink)' : ''; }
const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
function stats(b) {
  const k = last.k, d = last.f.d; say('');
  ui.stat.innerHTML = `<span><b>${k.repeats}</b> repeats round</span><span>one turn <b>${k.C.toFixed(0)} mm</b></span><span>push <b>${k.effort}</b></span>` + (b ? `<span>resin <b>${Object.values(b.ml).reduce((a, x) => a + x, 0).toFixed(0)} ml</b></span><span><b>${b.plates.length}</b> plate${b.plates.length > 1 ? 's' : ''}</span>` : '');
  const okay = [`Repeat is ${k.tw.toFixed(1)} mm and meets itself at the join`, `Roller ${(2 * d.Rmax).toFixed(1)} mm across, ${d.L.toFixed(0)} mm long`];
  ui.chk.replaceChildren(...k.list.map(c => { const r = el('div', 'chk'); r.innerHTML = ic('alert') + '<span></span>'; r.lastChild.textContent = c.m; return r; }), ...okay.map(m => { const r = el('div', 'chk'); r.innerHTML = ic('check') + '<span></span>'; r.lastChild.textContent = m; return r; }));
  ui.save.forEach(x => { x.disabled = busy || k.list.some(c => c.lvl === 'bad'); });
}

/* ---------- controls ---------- */
function seg(host, list, get, set) { const s = el('div', 'seg'); for (const [k, n] of list) { const b = btn('', n, () => { set(k); s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.k === get())); }); b.dataset.k = k; b.classList.toggle('on', get() === k); s.append(b); } host.append(s); return s; }
const sl = (host, key, label, lo, hi, step, unit) => UI.slider(host, key, label, lo, hi, step, unit, () => refresh(true), () => o[key], v => { o[key] = v; });
function card(title) { const c = el('div', 'card'); if (title) c.append(el('div', 'lbl', title)); return c; }
const thumbs = [];
function buildPick() {
  const c = ui.pick; c.replaceChildren(el('div', 'lbl', 'Pattern')); seg(c, [['pat', 'Built in'], ['art', 'My moulds'], ['own', 'Draw']], () => o.src, k => { o.src = k; buildPick(); buildSize(); refresh(); });
  thumbs.length = 0;
  if (o.src === 'own') { ownPad(c); return; }
  const g = el('div', 'rgrid'), list = o.src === 'pat' ? R.PATS.map(p => ({ id: p.k, n: p.n })) : moulds().map(m => ({ id: m.id, n: m.name || 'Mould', m }));
  if (!list.length) c.append(el('p', 'hint', 'No saved moulds yet. Save a design first, or use a built-in pattern.'));
  if (o.src === 'art' && list.length && !list.some(x => x.id === o.id)) o.id = list[0].id;
  for (const x of list) { const b = btn('rt', '', () => { if (o.src === 'pat') o.pat = x.id; else o.id = x.id; g.querySelectorAll('.rt').forEach(y => y.classList.toggle('on', y === b)); buildSize(); refresh(); }), cvs = el('canvas'); b.dataset.pat = x.id; b.append(cvs, el('span', '', x.n)); b.classList.toggle('on', x.id === (o.src === 'pat' ? o.pat : o.id)); g.append(b);
    thumbs.push(() => { const q = Object.assign({}, R.DEF, o.src === 'pat' ? { pat: x.id, style: o.style } : { src: 'art', motif: 13, gap: 2, lay: 'grid', line: 0.8, style: o.style }), a = x.m ? artOf(x.m, 500) : null; if (x.m && !a) return; const w = 34; paintTile(cvs, q, a, w, w * 58 / 92); }); }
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
  if (o.src === 'pat') sl(c, 'size', 'Pattern size', 50, 250, 5, '%'); else sl(c, 'motif', o.src === 'own' ? 'Tile size' : 'Design size', 6, 40, 0.5, 'mm');
  if (o.src === 'art') { sl(c, 'gap', 'Gap', 0, 20, 0.5, 'mm'); sl(c, 'turn', 'Turn', -180, 180, 5, '°'); seg(c, [['half', 'Half step'], ['grid', 'Straight'], ['flip', 'Flip every 2nd']], () => o.lay, k => { o.lay = k; refresh(); }); }
  const p = R.PATS.find(q => q.k === o.pat); if (!(o.src === 'pat' && p && p.soft)) { sl(c, 'line', 'Line width', 0.5, 4, 0.1, 'mm'); seg(c, [['flat', 'Flat lines'], ['round', 'Round lines']], () => o.edge, k => { o.edge = k; refresh(); }); }
  sl(c, 'depth', 'Depth', 0.3, 2, 0.05, 'mm');
  if (o.src === 'pat' && p && p.make) c.append(btn('chip', 'Another one like this', () => { o.seed = o.seed % 9999 + 1; refresh(); }));
}
function buildRoller() {
  const c = ui.body; c.replaceChildren(el('div', 'lbl', 'Roller'));
  sl(c, 'W', 'Pattern width', 20, 100, 1, 'mm'); sl(c, 'D', 'Roller across', 24, 80, 1, 'mm');
  seg(c, [['grips', 'With grips'], ['bare', 'Roller only']], () => o.hold, k => { o.hold = k; refresh(); });
  sl(c, 'rail', 'Side rails (clay thickness)', 0, 8, 0.5, 'mm');
  const d = el('details'); d.append(el('summary', '', 'Fit and strength')); sl(d, 'fit', 'Gap round the grips', 0.15, 0.6, 0.05, 'mm'); sl(d, 'wall', 'Wall', 2, 5, 0.25, 'mm'); sl(d, 'draft', 'Side slope', 10, 45, 1, '°');
  c.append(d, btn('chip', 'Back to normal sizes', () => { for (const k of ['D', 'W', 'wall', 'fit', 'draft', 'rail', 'hold', 'depth', 'line']) o[k] = R.DEF[k]; buildSize(); buildRoller(); refresh(); }));
}
const nameOf = () => (o.src === 'pat' ? (R.PATS.find(p => p.k === o.pat) || {}).n : o.src === 'own' ? 'My drawing' : (moulds().find(m => m.id === o.id) || {}).name || 'design').trim();
const HOW = ['Print at 0.05 mm layers (0.03 for finer sides), straight on the plate, no supports. The parts already stand the right way up.', 'Wash the inside of the roller and the grips well. Let it dry, then cure it standing up, turned once.',
  'Slide the roller on the long grip and screw the short grip on until it stops. The roller must still spin.', 'Dust the roller and the clay with cornstarch. Lay the clay between the rails, a little thicker than them.', 'Roll once, slowly, one way only, with the ends on the rails. A second pass doubles the pattern.'];
function save(share) {
  if (busy) return; if (!UI.ready()) { UI.toast('Still setting up'); return; } if (share === 'github' && !(G.MouldGH && G.MouldGH.ready())) { UI.toast('Set up GitHub first: Settings › GitHub settings'); return; }
  busy = true; ui.save.forEach(b => b.disabled = true); say('Building the print files…');
  setTimeout(() => { let p; try {
    const b = R.build(o, source(), 0.12), k = R.checks(o, b.tile, b.field), base = 'roller-' + nameOf().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40), n = b.plates.length;
    for (const q of b.plates) if (G.MouldCore.edgeCheck(q.mesh) !== 0) throw new Error('the print file did not close'); if (b.plates.some(q => q.big)) throw new Error('a part is bigger than the plate');
    const ml = Object.values(b.ml).reduce((a, x) => a + x, 0), notes = [`Pattern roller: ${nameOf()}`, `Roller ${(2 * b.field.d.Rmax).toFixed(1)} mm across, ${b.field.d.L.toFixed(0)} mm long. ${k.repeats} repeats of ${k.tw.toFixed(2)} mm, one turn is ${k.C.toFixed(1)} mm.`, `Design ${o.style === 'pressed' ? 'pressed into' : 'standing up on'} the clay, ${o.depth} mm.`, `Resin about ${ml.toFixed(0)} ml.`, ...b.plates.map((q, i) => `Plate ${i + 1}: ${q.names.join(', ')}. ${q.z.toFixed(0)} mm tall.`), '', ...HOW.map((t, i) => `${i + 1}. ${t}`), '', 'Made with Mould Maker.'].join('\n');
    const files = b.plates.map((q, i) => [`${base}${n > 1 ? '-plate-' + (i + 1) : ''}.stl`, 'model/stl', UI.stl(q.mesh)]); files.push([base + '-notes.txt', 'text/plain', new TextEncoder().encode(notes + '\n')]);
    const said = `${n} print file${n > 1 ? 's' : ''}, about ${ml.toFixed(0)} ml resin.`; p = share === 'github' ? G.MouldGH.send(files, 'rollers', say).then(t => said + ' ' + (t || '')) : Promise.resolve(said + ' ' + (UI.sendFiles(files, share) || ''));
  } catch (e) { p = Promise.reject(e); }
    p.then(t => { busy = false; if (last) stats(); say(t); }, e => { busy = false; if (last) stats(); fail(e); }); }, 40);
}
function make() {
  const host = document.getElementById('p-roller'); if (!host) return; made = true;
  const head = el('div', 'phead'); head.append(el('h2', '', 'Pattern roller'));
  const v = el('div', 'view rview'), tabs = el('div', 'vtabs'); ui.clay = el('canvas', 'clay'); ui.cv3 = el('canvas'); ui.cap = el('div', 'cap');
  const setView = k => { view = k; tabs.querySelectorAll('.pill').forEach(b => b.classList.toggle('on', b.dataset.v === k)); ui.clay.style.display = k === 'clay' ? '' : 'none'; ui.cv3.style.display = k === 'clay' ? 'none' : ''; ui.cap.textContent = k === 'clay' ? 'The clay after one full turn' : k === 'use' ? 'Rolling. Drag to turn it' : 'How it prints'; };
  for (const [k, n] of [['clay', 'Clay'], ['use', 'Roller'], ['plate', 'Print plate']]) { const b = btn('pill', n, () => { setView(k); update(); }); b.dataset.v = k; tabs.append(b); }
  v.append(ui.clay, ui.cv3, ui.cap, tabs); ui.stat = el('div', 'stat'); ui.msg = el('p', 'hint');
  ui.pick = card(); ui.size = card(); ui.body = card(); const chk = card('Checks'); ui.chk = el('div'); chk.append(ui.chk);
  const files = card('Print files for the Mars 5'), row = el('div', 'row3'); ui.save = [btn('big', 'Save', () => save(false)), btn('big alt', 'Share', () => save(true)), btn('big alt', 'GitHub', () => save('github'))]; ui.save[0].id = 'rollSave'; row.append(...ui.save); files.append(row, ui.msg);
  const how = el('details'); how.append(el('summary', '', 'How to print it and roll with it')); const ol = el('ol'); HOW.forEach(t => ol.append(el('li', '', t))); how.append(ol); files.append(how);
  host.replaceChildren(head, v, ui.stat, ui.pick, ui.size, ui.body, chk, files); setView('clay'); buildPick(); buildSize(); buildRoller();
}
G.MouldRoller = { home() { const n = moulds().map(m => m.id + (m.name || '')).join(); if (!made) { make(); seenArt = n; } else if (n !== seenArt) { seenArt = n; artCache.clear(); if (o.src === 'art') buildPick(); } update(); }, state: () => o, view: () => view };
if (document.body.dataset.page === 'roller') setTimeout(() => G.MouldRoller.home(), 0);      // the app opened on this page
})(typeof window !== 'undefined' ? window : globalThis);
