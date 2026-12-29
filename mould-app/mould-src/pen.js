/* Draw: the drawing section. Draw on a blank pendant or earring with the phone's pen. What is drawn becomes raised or lowered clay.
   Engine in pen-core.js; this file is the screen: pick a type and shape, the blank, tools, pen, palm and finger handling. */
(function (G) {
'use strict';
if (typeof document === 'undefined' || !G.MouldUI) return;
const C = G.MouldPenCore, UI = G.MouldUI, P5 = G.V5B, { clamp, PX } = C;
const $ = (s, r) => (r || document).querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const I = {   // tool icons, 24 px line drawings like the rest of the app
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>', erase: '<path d="M8 20l-5-5L13 5l7 7-8 8z"/><path d="M8 10l7 7"/><path d="M8 20h12"/>',
  fill: '<path d="M11 4l8 8-7 7a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3z"/><path d="M5 12h13"/><path d="M20 16s1.5 2 1.5 3a1.5 1.5 0 0 1-3 0c0-1 1.500-3 1.500-3z"/>',
  line: '<path d="M5 19L19 5"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>', oval: '<ellipse cx="12" cy="12" rx="8.500" ry="6.500"/>',
  hand: '<path d="M8 12V6a1.500 1.500 0 0 1 3 0v5V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8a6 6 0 0 1-6 6c-3 0-4-1.500-7-6a1.500 1.500 0 0 1 2.500-1.500z"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', undo: '<path d="M9 6L4 11l5 5"/><path d="M4 11h10a5 5 0 0 1 0 10h-3"/>', redo: '<path d="M15 6l5 5-5 5"/><path d="M20 11H10a5 5 0 0 0 0 10h3"/>',
  up: '<path d="M4 18h16"/><path d="M8 18c0-6 8-6 8 0"/><path d="M12 9V4M9.500 6.500L12 4l2.500 2.500"/>', down: '<path d="M4 8h4c0 7 8 7 8 0h4"/><path d="M12 4v7M9.500 8.500L12 11l2.500-2.500"/>',
  sym: '<path d="M12 3v18" stroke-dasharray="2 3"/><path d="M9 7l-6 10h6zM15 7l6 10h-6z"/>', layers: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 13.500l9 5 9-5"/>', test: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  eye: '<path d="M2.500 12s3.500-6 9.500-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><circle cx="12" cy="12" r="2.500"/>', shut: '<path d="M3 10s3.500 5 9 5 9-5 9-5M6 14l-1.500 2.500M12 15v3M18 14l1.500 2.500"/>',
  okay: '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 12.500l2.500 2.500 4.500-5"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', back: '<path d="M15 5l-7 7 7 7"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
};
Object.assign(I, { ramp: '<path d="M3 19h18V5z"/>', fx: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M5 15l7 4 7-4M18 2v4M16 4h4"/>', drop: '<path d="M14 5l5 5M12.500 6.500l5 5M13 9l-7.500 7.500-1 3 3-1L15 11"/>', smooth: '<path d="M3 15c3-6 6-6 9 0s6 6 9 0" opacity=".45"/><path d="M4 9c5-2 11-2 16 0"/>', push: '<path d="M4 12h12"/><path d="M12 7l5 5-5 5"/><path d="M20.500 6v12"/>', grow: '<path d="M4 17c4 0 4-8 8-8s4 8 8 8"/><path d="M12 3v4M10 5h4"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>', stamp: '<path d="M12 20S4 15 4 9.500A4 4 0 0 1 12 7a4 4 0 0 1 8 2.500C20 15 12 20 12 20z"/>', sbox: '<rect x="4" y="5" width="16" height="14" stroke-dasharray="3 3"/>', soval: '<ellipse cx="12" cy="12" rx="9" ry="7" stroke-dasharray="3 3"/>', lasso: '<path d="M6 16c-6-5 0-11 6-11s11 5 6 9-9 1-10 3 2 3 1 4" stroke-dasharray="3 2.500"/>', wand: '<path d="M4 20L14 10"/><path d="M17 3v4M15 5h4M20 10v3M18.500 11.500h3M10 4v2M9 5h2"/>', chev: '<path d="M6 9l6 6 6-6"/>' });
const icon = n => `<svg class="ic" viewBox="0 0 24 24">${I[n]}</svg>`;

const css = el('style'); css.textContent = `
#pen { position: fixed; inset: 0; z-index: 9; background: var(--bg); color: var(--ink); display: none; flex-direction: column; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
#pen.on { display: flex; }
#pen .pbar { display: flex; align-items: center; gap: 6px; padding: 8px 10px; }
#pen .pbar b { flex: 1; min-width: 0; font: var(--t-label); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } #pen .pbar b small { display: block; font: var(--t-small); color: var(--muted); overflow: hidden; text-overflow: ellipsis; }
#pen .ib { width: 44px; height: 44px; border: 0; border-radius: 12px; background: none; color: var(--ink); display: grid; place-items: center; flex: none; }
#pen .ib:disabled { opacity: .35; } #pen .ib:active { background: var(--surface-2); } #pen .ib.on { background: var(--pc); color: var(--on-pc); }
#pen .use { border: 0; border-radius: 999px; min-height: 44px; padding: 0 16px; background: var(--primary); color: var(--on-primary); font: var(--t-label); flex: none; }
#pen.bare { background: var(--scrim); }
#p-draw .mgrid, #p-draw .egrid { margin: 10px 0; } #p-draw .mtile { justify-items: center; text-align: center; } #p-draw .mtile canvas { width: 120px; height: 130px; } #p-draw .egrid { grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; } #p-draw .etile { padding: 10px 4px 8px; } #p-draw .egrid .etile canvas { width: 64px; height: 74px; } #p-draw .etile small { font: var(--t-small); }
#pen .stage { flex: 1; min-height: 0; position: relative; background: var(--stage); overflow: hidden; touch-action: none; }
#pen .stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
#pen .say { position: absolute; left: 50%; top: 8px; transform: translateX(-50%); width: max-content; max-width: calc(100% - 20px); color: var(--on-stage); background: color-mix(in srgb, var(--stage) 86%, transparent); border-radius: 12px; padding: 6px 12px; font: var(--t-small); text-align: center; text-wrap: balance; pointer-events: none; z-index: 1; } #pen .say:empty { display: none; }
#pen .side { position: absolute; left: 8px; right: 8px; bottom: 8px; display: flex; justify-content: center; gap: 6px; pointer-events: none; } #pen .side .ib { flex: 1 1 0; max-width: 64px; height: 50px; align-content: center; gap: 1px; padding: 0; } #pen .side small { font: var(--t-small); font-size: .66rem; line-height: 1.1; } #pen .side .ib { pointer-events: auto; }
#pen .stage .ib { background: var(--stage-2); color: var(--on-stage); }
#pen .tools { display: flex; overflow-x: auto; gap: 2px; padding: 4px 8px 2px; scrollbar-width: none; }
#pen .tools.cut { mask-image: linear-gradient(90deg, #000 calc(100% - 34px), transparent); -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 34px), transparent); } #pen .opts.cut { mask-image: linear-gradient(#000 calc(100% - 26px), transparent); -webkit-mask-image: linear-gradient(#000 calc(100% - 26px), transparent); }
#pen .tl { flex: 1 0 47px; min-height: 52px; border: 0; border-radius: 12px; background: none; color: var(--ink); display: grid; justify-items: center; align-content: center; gap: 1px; font: var(--t-small); font-size: .7rem; padding: 2px 0; white-space: nowrap; }
#pen .tl .ic { width: 22px; height: 22px; } #pen .tl.on { background: var(--pc); color: var(--on-pc); }
#pen .groups { display: flex; border-top: 1px solid var(--outline-soft); padding: 4px 8px 0; gap: 4px; } #pen .groups button { flex: 1; min-height: 40px; border: 0; background: none; color: var(--muted); font: var(--t-label); border-bottom: 3px solid transparent; } #pen .groups .on { color: var(--ink); border-color: var(--primary); } #pen .groups .fold { flex: 0 0 44px; } #pen.shutp .fold .ic { transform: rotate(180deg); }
#pen.shutp .opts { display: none; } #pen .opts { height: min(292px, 35vh); overflow-y: auto; grid-auto-rows: max-content; align-content: start; } #pen .orow output.warn { color: var(--warn); font-weight: 700; } #pen .pats { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; } #pen .pats button { flex: 0 0 58px; border: 1px solid var(--outline); border-radius: 10px; background: var(--surface); color: var(--ink); font: var(--t-small); font-size: .625rem; padding: 3px 0; display: grid; justify-items: center; gap: 2px; } #pen .pats canvas { width: 46px; height: 30px; border-radius: 5px; } #pen .pats .on { background: var(--pc); border-color: var(--primary); color: var(--on-pc); }
@media (orientation: landscape) and (max-height: 560px) { #pen.room { display: grid; grid-template-columns: minmax(0, 1fr) 330px; grid-template-rows: auto auto auto minmax(0, 1fr); } #pen.room > .pbar { grid-column: 1 / 3; } #pen.room > .stage { grid-column: 1; grid-row: 2 / 5; } #pen.room > .groups, #pen.room > .tools, #pen.room > .opts { grid-column: 2; } #pen.room > .opts { height: auto; min-height: 0; } #pen.room .side { flex-direction: column; left: auto; top: 8px; justify-content: flex-start; } #pen.room .side .ib { flex: 0 1 44px; width: 44px; min-height: 0; } #pen.room .side small { display: none; } #pen.room .say { max-width: calc(100% - 130px); } #pen.shutp.room { grid-template-columns: minmax(0, 1fr) 200px; } }
#pen .peek { position: absolute; inset: 0; z-index: 4; background: var(--stage); display: flex; flex-direction: column; } #pen .peek .pbar { background: var(--bg); padding: 8px 12px; } #pen .phold { flex: 1; min-height: 0; position: relative; } #pen .phold canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
#pen .sheet.lays { max-height: 56%; } #pen .ib.bad { position: relative; } #pen .ib .cnt { position: absolute; right: 3px; top: 3px; min-width: 17px; padding: 0 4px; border-radius: 9px; background: #221503; color: #ffd08a; font: 700 .72rem/17px Bric; text-align: center; box-sizing: border-box; } #pen .orow .pk { width: 40px; min-height: 40px; flex: none; margin: 0 -6px; }
#pen .stamps canvas { width: 40px; height: 40px; } #pen .txt { flex: 1; min-height: 44px; min-width: 0; border: 1px solid var(--outline); border-radius: 10px; background: var(--surface); color: var(--ink); font: 600 1rem Bric; padding: 0 12px; user-select: text; -webkit-user-select: text; }
#pen .opts { padding: 4px 12px 8px; display: grid; gap: 4px; }
#pen .orow { display: flex; align-items: center; gap: 10px; min-height: 40px; }
#pen .orow label { font: var(--t-small); color: var(--muted); width: 52px; flex: none; } #pen .orow output { font: var(--t-small); width: 60px; white-space: nowrap; text-align: right; flex: none; font-variant-numeric: tabular-nums; }
#pen .orow input[type=range] { flex: 1; min-width: 0; }
#pen .orow .seg { flex: 1; margin: 0; } #pen .orow .seg button { min-height: 40px; } #pen .orow .seg .ic { display: inline; width: 20px; height: 20px; }
#pen .chips.scroll { margin: 0 -12px; padding: 2px 12px; gap: 6px; } #pen .chips .chip { min-height: 40px; padding: 0 12px; flex: none; }
#pen .sheet { position: absolute; left: 0; right: 0; bottom: 0; max-height: 72%; overflow: auto; background: var(--surface); border-radius: 18px 18px 0 0; padding: 10px 14px calc(16px + env(safe-area-inset-bottom)); box-shadow: 0 -6px 24px var(--scrim); z-index: 3; }
#pen .sheet h2 { margin: 4px 0 8px; font: var(--t-title, 650 1.1rem Bric); }
#pen .stage .ib.on { background: var(--pc); color: var(--on-pc); } #pen .stage .ib.bad { background: var(--accent); color: var(--on-accent); }
#pen .tips { display: grid; grid-template-columns: repeat(6, 1fr); gap: 5px; } #pen .tips button { border: 1px solid var(--outline); border-radius: 10px; background: var(--surface); color: var(--ink); min-height: 50px; padding: 3px 1px; display: grid; justify-items: center; align-content: center; gap: 1px; font: var(--t-small); font-size: .625rem; line-height: 1.1; } #pen .tips svg { width: 34px; height: 16px; } #pen .tips .on { background: var(--pc); border-color: var(--primary); color: var(--on-pc); }
#pen .orow input[type=range] { height: 40px; }
#pen .lrow { display: grid; grid-template-columns: 44px 48px 1fr 44px; align-items: center; gap: 6px; border: 1px solid var(--outline-soft); border-radius: 12px; padding: 3px; margin: 5px 0; background: var(--surface); width: 100%; color: var(--ink); text-align: left; } #pen .lrow.on { background: var(--pc); color: var(--on-pc); border-color: var(--primary); } #pen .lrow canvas { width: 44px; height: 48px; border-radius: 6px; } #pen .lrow span { font: var(--t-label); } #pen .lrow small { display: block; font: var(--t-small); opacity: .8; }
#pen .lbl { margin: 10px 0 6px; }
#p-draw .recent { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 10px -16px 0; padding: 0 16px; } #p-draw .recent > div { flex: 0 0 116px; position: relative; } #p-draw .recent .etile { width: 100%; height: 100%; align-content: start; } #p-draw .sect + .seg { margin-top: 10px; } #p-draw .recent .etile canvas { width: 84px; height: 84px; } #p-draw .recent .now .etile { border-color: var(--primary); background: var(--pc); color: var(--on-pc); } #p-draw .recent .x { position: absolute; right: 0; top: 0; width: 44px; height: 44px; font-size: 20px; }
#drawnCard, #p-draw .drawn { display: flex; gap: 12px; align-items: center; } #drawnCard[hidden] { display: none; } #drawnCard canvas, #p-draw .drawn canvas { width: 84px; height: 84px; flex: none; }
`; document.head.append(css);

// ---------------------------------------------------------------- state
const SET = Object.assign({ tool: 'pen', side: 1, group: 'draw', size: 1.6, ssize: 3, power: 60, pat: 'solid', pitch: 1.6, solid: false, edge: 'dome', font: 'Bagel', words: '', how: 'set', open: true, height: 100, tip: 'round', press: 'size', steady: 35, finger: 'auto', esize: 2.5, tint: true, feel: 'normal' }, (() => { try { return JSON.parse(localStorage.getItem('mould.pen') || '{}'); } catch (e) { return {}; } })());
const saveSet = () => { try { localStorage.setItem('mould.pen', JSON.stringify(SET)); } catch (e) {} };
let doc = null, artId = null, root = null, ui = {}, view = { k: 1, x: 0, y: 0 }, pic = null, pctx = null, img = null, raf = 0, penSeen = !!SET.penSeen, used = true;

const GROUPS = [['draw', 'Draw', [['pen', 'Pen'], ['erase', 'Eraser'], ['fill', 'Fill'], ['ramp', 'Ramp'], ['line', 'Line'], ['rect', 'Box'], ['oval', 'Circle'], ['hand', 'View']]],
  ['sculpt', 'Sculpt', [['smooth', 'Smooth'], ['push', 'Push'], ['grow', 'Build up'], ['fx', 'Whole layer'], ['erase', 'Eraser']]],
  ['select', 'Select', [['sbox', 'Box'], ['soval', 'Circle'], ['lasso', 'Lasso'], ['wand', 'Same height'], ['hand', 'View']]],
  ['add', 'Add', [['stamp', 'Shapes'], ['text', 'Words']]]];
const SCULPT = ['smooth', 'push', 'grow'], SELECT = ['sbox', 'soval', 'lasso', 'wand'], NEEDS = [...SELECT, 'fx', 'stamp', 'text'];     // no use without their options

let ants = null, antSel = null;
function shell() {
  if (root) return; root = el('div'); root.id = 'pen'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Draw'); document.body.append(root);
  root.addEventListener('contextmenu', e => e.preventDefault());
}
// ---------------------------------------------------------------- step 1: type and shape
function drawBlank(cv, st) {
  const T = C.template(st, P5), W = cv.width, H = cv.height, g = cv.getContext('2d'), k = Math.min((W - 6) / (T.w * PX), (H - 6) / (T.h * PX)), X = x => W / 2 + (x - T.x0 - T.w * PX / 2) * k, Y = y => H / 2 + (T.y1 - T.h * PX / 2 - y) * k;
  const s = getComputedStyle(root), path = P => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.closePath(); };
  path(T.P); g.fillStyle = '#CEA07A'; g.fill(); g.lineWidth = Math.max(1.5, 1.2 * k * 0.5); g.strokeStyle = s.getPropertyValue('--ink'); g.lineWidth = 1.5; g.stroke();
  if (T.hole) { g.beginPath(); g.arc(X(T.hole[0]), Y(T.hole[1]), T.holeR * k, 0, 7); g.fillStyle = s.getPropertyValue('--surface'); g.fill(); g.stroke(); }
  else if (T.st.top === 'band') { g.save(); path(T.P); g.clip(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, W, Y(P5.V6.BAND_Y)); g.restore(); }
}
let pickType = null;
// the Draw page: carry on, your drawings, or a new blank
function pick() { close(); if (document.body.dataset.page === 'draw') home(); else UI.page('draw'); }
function home() {
  shell(); const box = $('#p-draw'); box.replaceChildren(); if (root.classList.contains('room')) return;
  const cur = UI.state(); if (!pickType) pickType = cur.ptype === 'ear6' ? 'ear6' : 'pendant';
  const hd = el('div', 'phead'); hd.append(el('h2', '', 'Draw'), el('span', 'muted', 'Pen or finger')); box.append(hd);
  const now = el('div'), rec = el('div'); box.append(now, rec); recent(rec, cur.art).then(there => { if (cur.art && !there && now.isConnected) { const c = el('div', 'card drawn'); card(c, cur.art, 'On the design now', 'Keep drawing', 'penKeep'); now.append(c); } });
  box.append(el('div', 'sect', 'Start a new one'));
  const seg = el('div', 'seg n2'); seg.setAttribute('role', 'tablist'); for (const [v, t] of [['pendant', 'Pendant'], ['ear6', 'Earring']]) { const on = pickType === v, q = el('button', on ? 'on' : ''); q.innerHTML = '<svg class="ic"><use href="#i-check"/></svg>' + t; q.setAttribute('role', 'tab'); q.setAttribute('aria-selected', on); q.dataset.blank = v; q.onclick = () => { const y = window.scrollY; pickType = v; home(); window.scrollTo(0, y); }; seg.append(q); } box.append(seg);
  const pend = pickType === 'pendant', grid = el('div', pend ? 'mgrid' : 'egrid'); box.append(grid);
  const tile = (name, st) => { const q = el('button', pend ? 'mtile' : 'etile'), cv = el('canvas'); cv.width = pend ? 240 : 128; cv.height = pend ? 260 : 148; drawBlank(cv, st); q.append(cv, el(pend ? 'span' : 'small', '', name)); if (pend) q.append(el('small', '', st.top === 'full' ? 'Draw over the band too' : 'Draw below the band')); q.dataset.shape = name; q.onclick = () => start(st); grid.append(q); };
  if (pend) { tile('Plain band', { ptype: 'pendant', top: 'band' }); tile('Whole front', { ptype: 'pendant', top: 'full' }); }
  else for (const e of P5.earShapes()) if (!e.soon) tile(e.name, { ptype: 'ear6', ear: e.name });
  box.append(el('p', 'hint', pend ? '28 × 32 mm. The cord runs side to side under the band.' : '16 × 23 mm. The hook hole stays clear. You can draw 0.5 mm up or down.'));
}
function card(host, art, title, label, id) {
  host.replaceChildren(); if (!art) return; const cv = el('canvas'); cv.width = cv.height = 168; const im = cv.getContext('2d').createImageData(168, 168); im.data.set(C.thumb(art, 168, P5)); cv.getContext('2d').putImageData(im, 0, 0);
  const d = el('div'), b = el('button', 'chip', label); d.append(el('h2', '', title), b); d.firstChild.style.margin = '0 0 8px'; b.id = id; b.onclick = () => { const s = UI.state(); if (s.art) openArt(s.art, s.amp_mm); }; host.append(cv, d);
}
function start(st) { const T = C.template(st, P5), s = UI.state(); doc = new C.Doc(T, T.ear ? 0.5 : clamp(s.amp_mm || 0.6, 0.3, 0.8)); artId = newId(); usedTail = null; used = true; newer = false; seenRev = -1; room(); }
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5), tailOf = a => a.data.length + a.data.slice(-24);
async function openArt(art, amp) {      // with its layers when this phone still has them and they are the same drawing; else as one layer
  let rec = null; try { rec = await store('readonly', s => s.get(art.id)); } catch (e) {}
  if (rec && rec.tail === tailOf(art)) { openRec(rec, amp); return; }
  doc = C.fromArt(art, C.template(art.on, P5), amp); artId = newId(); usedTail = null; used = true; newer = false; room();
}
async function openRec(rec, amp) { let d; try { d = C.unpack(await C.swell(rec), P5); } catch (e) { UI.toast('This drawing could not be opened'); return; } if (amp > 0) d.amp = Math.min(amp, d.T.amax); doc = d; artId = rec.id; usedTail = rec.tail; used = true; newer = !!rec.newer; room(); }
async function recent(box, art) {       // true when the drawing on the design is one of them
  let L = [], there = false; try { L = await store('readonly', s => s.getAll()); } catch (e) { return false; } if (!L.length || !box.isConnected) return false; L.sort((a, b) => b.when - a.when);
  const isNow = r => !!art && r.id === art.id && r.tail === tailOf(art); L.sort((a, b) => isNow(b) - isNow(a));
  box.append(el('div', 'sect', 'Your drawings')); const g = el('div', 'recent row'); box.append(g);
  for (const r of L) { const d = el('div'), b = el('button', 'etile'), cv = el('canvas'), x = el('button', 'x', '×'); cv.width = cv.height = 152; if (r.thumb) cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.thumb), 152, 152), 0, 0); const on = isNow(r); b.append(cv, el('small', '', on ? (r.newer ? 'Changed since used' : 'On the design') : r.name)); b.dataset.rec = r.id; if (on) { there = true; d.className = 'now'; b.id = 'penKeep'; b.setAttribute('aria-label', r.name + (r.newer ? ', changed since it went on the design' : ', on the design') + '. Keep drawing'); } b.onclick = () => on ? openArt(art, UI.state().amp_mm) : openRec(r); x.setAttribute('aria-label', 'Delete this drawing'); x.onclick = () => ask('Delete this drawing?', [['Delete it', async () => { try { await store('readwrite', s => s.delete(r.id)); mirror.delete(r.id); } catch (e) {} pick(); }, 1], ['Keep it', () => {}]]); d.append(b, x); g.append(d); }
  return there;
}

// ---------------------------------------------------------------- step 2: the drawing room
function room() { guide = null; gmove = place = pickH = false; spots = null;
  shell(); root.className = 'on room'; root.replaceChildren(); ui = {};
  const bar = el('div', 'pbar'), ib = (n, label, fn) => { const b = el('button', 'ib'); b.innerHTML = icon(n); b.setAttribute('aria-label', label); b.onclick = fn; return b; };
  const back = ib('back', 'Back', leave); back.id = 'penBack'; ui.undo = ib('undo', 'Undo', () => { undo(1); }); ui.redo = ib('redo', 'Redo', () => { undo(-1); });
  ui.undo.id = 'penUndo'; ui.redo.id = 'penRedo'; const use = el('button', 'use', 'Use it'); use.id = 'penUse'; use.onclick = useIt;
  const nm = doc.T.name.split(', '), ttl = el('b', '', nm[0]); if (nm[1]) ttl.append(el('small', '', nm[1][0].toUpperCase() + nm[1].slice(1)));
  bar.append(back, ttl, ui.undo, ui.redo, use);
  const stage = ui.stage = el('div', 'stage'); ui.cv = el('canvas'); ui.ov = el('canvas'); ui.say = el('div', 'say'); const side = el('div', 'side');
  ui.sym = ib('sym', 'Mirror', symSheet); ui.lay = ib('layers', 'Layers', laySheet); ui.chk = ib('okay', 'Check thin spots', () => { if (ui.showSpots && !ui.sheet) { ui.showSpots = false; draw(); return; } chkSheet(); }); ui.set = ib('gear', 'Pen setup', setSheet); const pk = ib('eye', 'See it pressed in 3D', peek); pk.id = 'penPeek'; const ft = ib('fit', 'Fit to screen', () => { fitView(); draw(); }); for (const [b, t] of [[pk, '3D'], [ui.sym, 'Mirror'], [ui.lay, 'Layers'], [ui.chk, 'Check'], [ui.set, 'Setup'], [ft, 'Fit']]) { b.append(el('small', '', t)); side.append(b); } ui.side = side;
  ui.sym.id = 'penSym'; ui.lay.id = 'penLay'; ui.chk.id = 'penChk'; ui.set.id = 'penSet'; ui.sym.classList.toggle('on', doc.sym.mode !== 'none'); stage.append(ui.cv, ui.ov, ui.say, side);
  ui.tools = el('div', 'tools'); ui.opts = el('div', 'opts'); ui.opts.onscroll = ui.tools.onscroll = cues; ui.groups = el('div', 'groups'); ui.root2 = root; root.append(bar, stage, ui.groups, ui.tools, ui.opts);
  if (!GROUPS.some(g => g[0] === SET.group && g[2].some(q => q[0] === SET.tool))) { SET.group = 'draw'; SET.tool = 'pen'; }
  pic = el('canvas'); pic.width = doc.w; pic.height = doc.h; pctx = pic.getContext('2d'); doc.touch();
  toolRow(); optRow(); bind(stage); if (G.ResizeObserver) new ResizeObserver(() => { if (ui.stage !== stage || !ui.r || act || pinch || !view.fit || typing()) return; const r = stage.getBoundingClientRect(); if (Math.abs(r.height - ui.r.height) < 1 && Math.abs(r.width - ui.r.width) < 1) return; size(); fitView(); draw(); }).observe(stage);
  requestAnimationFrame(() => { size(); fitView(); ping(); say('This is the clay. Raise stands up, lower sinks in. Two fingers move and zoom.'); say.intro = true; clearTimeout(chkT); chkT = setTimeout(autoCheck, 500); });
}
function undo(d) { shut(); if (act) { stop(true); ping(); return null; } let n; if (doc.fl) { n = 'piece'; doc.land(false); } else { n = d > 0 ? doc.undo() : doc.redo(); used = false; } optRow(); ping(); return n; }
function toolRow() {
  const t = ui.tools; t.replaceChildren(); ui.groups.replaceChildren(); ui.root2.classList.toggle('shutp', !SET.open);
  for (const [id, name, list] of GROUPS) { const b = el('button', SET.group === id ? 'on' : '', name); b.dataset.g = id; b.onclick = () => { settle(); SET.group = id; if (!list.some(q => q[0] === SET.tool)) SET.tool = list[0][0]; const was = SET.open; if (NEEDS.includes(SET.tool)) SET.open = true; saveSet(); toolRow(); optRow(); if (was !== SET.open) reflow(); draw(); }; ui.groups.append(b); }
  const c = el('button', 'fold'); c.innerHTML = icon('chev'); c.setAttribute('aria-label', SET.open ? 'Hide the options' : 'Show the options'); c.onclick = () => { SET.open = !SET.open; saveSet(); toolRow(); reflow(); }; ui.groups.append(c);
  for (const [id, name] of GROUPS.find(g => g[0] === SET.group)[2]) { const b = el('button', 'tl' + (SET.tool === id ? ' on' : '')); b.innerHTML = icon(id); b.append(name); b.dataset.t = id; b.setAttribute('aria-pressed', SET.tool === id); b.onclick = () => { settle(); const again = SET.tool === id; SET.tool = id; if (!SET.open && (again || NEEDS.includes(id))) { SET.open = true; reflow(); } saveSet(); toolRow(); optRow(); draw(); }; t.append(b); }
}
// the panel opened or closed: a view you zoomed keeps its middle, else fit again
function reflow() { requestAnimationFrame(() => { if (!doc || !ui.stage) return; const o = ui.r, v = view, own = !v.fit; size(); if (own && o) view = { k: v.k, x: v.x + (ui.r.width - o.width) / 2, y: v.y + (ui.r.height - o.height) / 2 }; else fitView(); cues(); draw(); }); }
// fade the edge where more tools or options are waiting
function cues() { const t = ui.tools, o = ui.opts; if (!t || !o) return; t.classList.toggle('cut', t.scrollWidth - t.clientWidth - t.scrollLeft > 6); o.classList.toggle('cut', o.scrollHeight - o.clientHeight - o.scrollTop > 6); }
function range(host, label, key, lo, hi, step, fmt, on) { const r = el('div', 'orow'), l = el('label', '', label), i = el('input'), o = el('output'); i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.value = SET[key]; i.setAttribute('aria-label', label); i.dataset.k = key; const show = () => { o.textContent = fmt(SET[key]); }; show();
  i.oninput = () => { SET[key] = +i.value; show(); saveSet(); if (on) on(); if (doc && ['size', 'esize', 'ssize'].includes(key)) { demo = SET[key]; clearTimeout(range.h); range.h = setTimeout(() => { demo = 0; if (doc) draw(); }, 900); draw(); } }; r.append(l, i, o); host.append(r); return r; }
function sideSeg(o) {
  const r = el('div', 'orow'), seg = el('div', 'seg n2'); r.append(seg); for (const [v, name, ic] of [[1, 'Raise', 'up'], [-1, 'Lower', 'down']]) { const b = el('button', SET.side === v ? 'on' : ''); b.innerHTML = icon(ic); b.append(name); b.dataset.side = v; b.onclick = () => { SET.side = v; saveSet(); optRow(); }; seg.append(b); } o.append(r);
}
function optRow() {
  const o = ui.opts, t = SET.tool; o.replaceChildren(); requestAnimationFrame(cues);
  if (gmove && guide) { guideOpts(o); return; }
  if (doc.fl) { pieceOpts(o); return; }
  if (t === 'stamp' || t === 'text') { addOpts(o, t); return; }
  if (SELECT.includes(t)) { selOpts(o); return; }
  if (t === 'fx') { const c = el('div', 'chips'); for (const [k, n] of [['flip', 'Swap raised and lowered'], ['thick', 'Thicker lines'], ['thin', 'Thinner lines'], ['soft', 'Softer']]) { const b = el('button', 'chip', n); b.dataset.fx = k; b.onclick = () => { if (blocked()) return; if (doc.filter(k)) { used = false; ping(); say(k === 'thin' && !doc.L.a.some(v => v > 0.01) ? 'The lines were too thin and are gone. Undo brings them back.' : k === 'flip' ? 'Swapped. Tap again to swap back.' : n + '. Tap again for more, or undo.'); } else say(doc.sel ? 'Nothing on this layer in there.' : 'Nothing on this layer yet.'); }; c.append(b); } o.append(c, el('p', 'hint', doc.sel ? 'Changes only what is inside the dashed line, on this layer.' : `Changes everything on ${doc.L.name}. Each tap is one step: lines change by 0.2 mm.`)); return; }
  if (SCULPT.includes(t)) { if (t === 'grow') sideSeg(o); range(o, 'Size', 'ssize', 1, 10, 0.2, v => v.toFixed(1) + ' mm'); range(o, 'Power', 'power', 10, 100, 5, v => v + '%'); o.append(el('p', 'hint', { smooth: 'Softens edges and bumps on this layer.', push: 'Drags the clay along with the pen, on this layer.', grow: 'Adds or takes a little each time you go over it.' }[t])); return; }
  if (t === 'erase') { range(o, 'Size', 'esize', 0.4, 8, 0.1, v => v.toFixed(1) + ' mm'); o.append(el('p', 'hint', 'Rubs the drawing off, back to plain clay.')); return; }
  if (t === 'hand') { o.append(el('p', 'hint', 'One finger or the pen moves the view. Two fingers zoom.')); return; }
  sideSeg(o);
  let szo = null; const thin = () => SET.size < 0.7 && SET.height / 100 * doc.amp > 0.36, mark = () => { if (szo) { szo.classList.toggle('warn', thin()); szo.textContent = SET.size.toFixed(1) + (thin() ? ' thin' : ' mm'); } };
  if (t !== 'fill' && t !== 'ramp') szo = range(o, 'Size', 'size', 0.4, 6, 0.1, v => v.toFixed(1) + ' mm', () => mark()).lastChild;
  range(o, SET.side > 0 ? 'Height' : 'Depth', 'height', 10, 100, 5, v => (v / 100 * doc.amp).toFixed(2) + ' mm', () => mark()).insertBefore((() => { const b = el('button', 'ib pk'); b.innerHTML = icon('drop'); b.setAttribute('aria-label', 'Take the height from the clay'); b.id = 'penPick'; b.onclick = () => { settle(); pickH = true; say('Tap the clay to take its height.'); }; return b; })(), null); mark();
  if (t !== 'fill' && t !== 'ramp') { const c = el('div', 'tips'); for (const p of C.TIPS) { const b = el('button', SET.tip === p.id ? 'on' : ''); b.innerHTML = tipPic(p); b.append(p.name); b.dataset.tip = p.id; b.onclick = () => { SET.tip = p.id; saveSet(); optRow(); }; c.append(b); } o.append(c); }
  if (t === 'rect' || t === 'oval') { const c = el('div', 'chips'); chipsRow(c, [[false, 'Outline'], [true, 'Filled']], () => SET.solid, v => { SET.solid = v; saveSet(); }); o.append(c.firstChild); }
  if (['pen', 'fill', 'rect', 'oval'].includes(t)) { const c = el('div', 'pats'); for (const id of Object.keys(C.PATS)) { const b = el('button', SET.pat === id ? 'on' : ''), cv = el('canvas'); cv.width = 69; cv.height = 45; patPic(cv, id); b.append(cv, C.PATS[id][0]); b.dataset.pat = id; b.onclick = () => { SET.pat = id; saveSet(); const x = c.scrollLeft; optRow(); const n = ui.opts.querySelector('.pats'); if (n) n.scrollLeft = x; }; c.append(b); } o.append(c);
    if (SET.pat !== 'solid') range(o, 'Repeat', 'pitch', 1, 4, 0.1, v => v.toFixed(1) + ' mm'); }
}
function patPic(cv, id) { const g = cv.getContext('2d'), im = g.createImageData(69, 45), f = C.PATS[id][1]; for (let j = 0; j < 45; j++) for (let i = 0; i < 69; i++) { const v = f(i * 0.09, -j * 0.09, 1.6), q = (j * 69 + i) * 4; im.data[q] = 120 + 125 * v; im.data[q + 1] = 90 + 105 * v; im.data[q + 2] = 66 + 60 * v; im.data[q + 3] = 255; } g.putImageData(im, 0, 0); }
const patFn = () => { if (SET.pat === 'solid') return null; const f = C.PATS[SET.pat][1], g = SET.pitch; return (x, y) => f(x, y, g); };

// ---------------------------------------------------------------- shapes, words and loose pieces
const poly = (g, P) => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }, pol = (n, f) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n - Math.PI / 2, r = f(i, a); return [r * Math.cos(a), r * Math.sin(a)]; }), circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const cut = (g, fn) => { g.globalCompositeOperation = 'destination-out'; fn(); g.globalCompositeOperation = 'source-over'; };
const STAMPS = {        // drawn in a -1..1 box
  Heart: g => { g.beginPath(); g.moveTo(0, 0.85); g.bezierCurveTo(-1.5, -0.15, -0.75, -1.15, 0, -0.45); g.bezierCurveTo(0.75, -1.15, 1.5, -0.15, 0, 0.85); g.fill(); },
  Star: g => poly(g, pol(10, i => i % 2 ? 0.42 : 0.95)), Sparkle: g => { g.beginPath(); g.moveTo(0, -0.95); for (const [x, y] of [[0.95, 0], [0, 0.95], [-0.95, 0], [0, -0.95]]) g.quadraticCurveTo(0, 0, x, y); g.lineWidth = 0.12; g.stroke(); g.fill(); },
  Moon: g => { circ(g, 0, 0, 0.9); cut(g, () => circ(g, 0.42, -0.12, 0.72)); }, Leaf: g => { g.beginPath(); g.moveTo(0, -0.95); g.quadraticCurveTo(0.95, 0, 0, 0.7); g.quadraticCurveTo(-0.95, 0, 0, -0.95); g.fill(); g.lineWidth = 0.13; g.beginPath(); g.moveTo(0, 0.6); g.lineTo(0, 0.95); g.stroke(); cut(g, () => { g.lineWidth = 0.09; g.beginPath(); g.moveTo(0, -0.55); g.lineTo(0, 0.55); g.stroke(); }); },
  Flower: g => { for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.5708; circ(g, 0.52 * Math.cos(a), 0.52 * Math.sin(a), 0.4); } cut(g, () => circ(g, 0, 0, 0.3)); circ(g, 0, 0, 0.18); },
  Drop: g => { g.beginPath(); g.moveTo(0, -0.95); g.bezierCurveTo(0.2, -0.4, 0.7, 0, 0.62, 0.42); g.bezierCurveTo(0.5, 1.05, -0.5, 1.05, -0.62, 0.42); g.bezierCurveTo(-0.7, 0, -0.2, -0.4, 0, -0.95); g.fill(); },
  Paw: g => { g.save(); g.translate(0, 0.38); g.scale(1, 0.82); circ(g, 0, 0, 0.55); g.restore(); for (const [x, y] of [[-0.72, -0.12], [-0.28, -0.6], [0.28, -0.6], [0.72, -0.12]]) circ(g, x, y, 0.23); },
  Sun: g => { circ(g, 0, 0, 0.45); g.lineWidth = 0.15; g.lineCap = 'round'; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(0.66 * Math.cos(a), 0.66 * Math.sin(a)); g.lineTo(0.88 * Math.cos(a), 0.88 * Math.sin(a)); g.stroke(); } },
  Mushroom: g => { g.beginPath(); g.moveTo(-0.92, 0.1); g.bezierCurveTo(-0.85, -1.2, 0.85, -1.2, 0.92, 0.1); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-0.3, 0); g.quadraticCurveTo(-0.22, 0.6, -0.36, 0.92); g.lineTo(0.36, 0.92); g.quadraticCurveTo(0.22, 0.6, 0.3, 0); g.fill(); cut(g, () => { circ(g, -0.35, -0.3, 0.15); circ(g, 0.25, -0.5, 0.13); circ(g, 0.5, -0.12, 0.12); }); },
  Snowflake: g => { g.lineWidth = 0.13; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.9); g.moveTo(-0.26, -0.8); g.lineTo(0, -0.52); g.lineTo(0.26, -0.8); g.stroke(); g.restore(); } },
  Cloud: g => { circ(g, -0.45, 0.15, 0.38); circ(g, 0.05, -0.12, 0.5); circ(g, 0.52, 0.18, 0.36); g.fillRect(-0.45, 0.12, 0.97, 0.41); }, Bolt: g => poly(g, [[0.2, -0.95], [-0.6, 0.12], [-0.08, 0.12], [-0.2, 0.95], [0.6, -0.2], [0.08, -0.2]]),
  Butterfly: g => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.25, -1.05, s * 1.15, -0.95, s * 0.88, -0.15); g.quadraticCurveTo(s * 0.7, 0.1, 0, 0.05); g.fill(); g.beginPath(); g.moveTo(0, 0.02); g.bezierCurveTo(s * 0.85, 0.05, s * 0.8, 0.85, s * 0.38, 0.8); g.quadraticCurveTo(s * 0.15, 0.7, 0, 0.1); g.fill(); } cut(g, () => { g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.1, -0.5); g.lineTo(-0.1, 0.5); g.moveTo(0.1, -0.5); g.lineTo(0.1, 0.5); g.stroke(); }); g.lineWidth = 0.14; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -0.45); g.lineTo(0, 0.5); g.stroke(); },
  Hexagon: g => poly(g, pol(6, () => 0.92)), Spiral: g => { g.lineWidth = 0.17; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 200; i++) { const t = i / 200, a = t * 5 * Math.PI, r = 0.06 + 0.78 * t; g.lineTo(r * Math.cos(a), r * Math.sin(a)); } g.stroke(); },
};
function stampAlpha(name, n) { const cv = el('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'); g.translate(n / 2, n / 2); g.scale(n / 2.1, n / 2.1); STAMPS[name](g); return cv; }
const FONTS = [['Bagel', 'Round'], ['Bric', 'Bold'], ['CardInter', 'Clean'], ['serif', 'Classic']];
let edgeSrc = null;     // what the loose piece was made from, so its edge can change while it is loose
function srcOf(cv) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, a = new Uint8Array(cv.width * cv.height); for (let k = 0; k < a.length; k++) a[k] = d[4 * k + 3]; const E = SET.edge; return C.shapeSrc(a, cv.width, cv.height, E, 0.9 / PX / 1, P5.edt); }
function addPiece(cv, name) {
  if (blocked()) return; settle(); edgeSrc = cv; const T = doc.T, room_ = T.ear ? 0.36 : 0.28, s = Math.min(1, T.w * (name === 'Words' ? (T.ear ? 0.62 : 0.72) : room_) / cv.width);
  doc.lift(srcOf(cv), { name, sym: doc.sym.mode !== 'none', s, k: level(), y: doc.h * (T.ear ? 0.62 : 0.55) }); if (doc.sym.mode === 'none') fitIn(); optRow(); draw(); say('Drag it. Use the round handle to size and turn it.');
}
function fitIn() { const F = doc.fl, ok = () => [[-1, -0.6], [1, -0.6], [-1, 0.6], [1, 0.6]].every(([a, b]) => { const i = Math.floor(F.x + a * F.src.w * F.s / 2), j = Math.floor(F.y + b * F.src.h * F.s / 2); return i > 0 && j > 0 && i < doc.w && j < doc.h && doc.T.live[j * doc.w + i] > 0.5; }); for (let n = 0; n < 20 && !ok(); n++) F.s *= 0.95; doc.place(); }
const blocked = () => { const L = doc.L; if (!L.lock && L.vis) return false; say(L.lock ? 'This layer is locked.' : 'This layer is hidden.'); return true; };
const edgeRow = (o, on) => chipsRow(o, [['dome', 'Rounded'], ['flat', 'Flat'], ['line', 'Outline']], () => SET.edge, v => { SET.edge = v; saveSet(); if (on) on(); });
function addOpts(o, t) {
  sideSeg(o); edgeRow(o);
  if (t === 'stamp') { const c = el('div', 'pats stamps'); for (const n of Object.keys(STAMPS)) { const b = el('button', ''), cv = stampAlpha(n, 60), g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = getComputedStyle(root).getPropertyValue('--ink'); g.fillRect(0, 0, 60, 60); b.append(cv, n); b.dataset.stamp = n; b.onclick = () => addPiece(stampAlpha(n, 260), n); c.append(b); } o.append(c); return; }
  const r = el('div', 'orow'), i = el('input', 'txt'), b = el('button', 'use', 'Add'); i.value = SET.words; i.placeholder = 'Type a word'; i.maxLength = 24; i.id = 'penWords'; b.id = 'penAddWords'; i.oninput = () => { SET.words = i.value; saveSet(); }; i.onblur = () => reflow(); b.onclick = async () => { const w = i.value.trim(); if (!w) return; i.blur(); const f = `700 170px ${SET.font}`; try { await document.fonts.load(f, w); } catch (e) {} const cv = el('canvas'), g = cv.getContext('2d'); const sp = { Bagel: 20, Bric: 22, CardInter: 24, serif: 24 }[SET.font] + 'px'; g.font = f; g.letterSpacing = sp; const m = g.measureText(w); cv.width = Math.ceil(m.width + 40); cv.height = 230; g.font = f; g.letterSpacing = sp; g.textBaseline = 'middle'; g.fillText(w, 20, 118); if (doc) addPiece(cv, 'Words'); }; r.append(i, b);
  o.prepend(r); chipsRow(o, FONTS, () => SET.font, v => { SET.font = v; saveSet(); });
}
function pieceOpts(o) {
  ui.undo.disabled = false;       // undo takes a loose piece away, also on an empty blank
  const F = doc.fl, r = el('div', 'chips'), b = (t, fn, cls) => { const q = el('button', cls || 'chip', t); q.onclick = fn; r.append(q); return q; }, go = () => { doc.place(); draw(); };
  b('Set it down', () => { settle(); }, 'use').id = 'penLand'; b('Cancel', () => { doc.land(false); optRow(); ping(); }); b('Flip', () => { F.flip *= -1; go(); }); b('Set and copy', () => { const n = Object.assign({}, F); doc.land(true); used = false; doc.lift(n.src, { name: 'Copy', sym: n.sym, s: n.s, r: n.r, k: n.k, flip: n.flip, x: n.x + 30, y: n.y + 30 }); optRow(); ping(); }); o.append(r);
  const sl = (label, lo, hi, st, get, set, fmt) => { const q = el('div', 'orow'), i = el('input'), u = el('output', '', fmt(get())); i.type = 'range'; i.min = lo; i.max = hi; i.step = st; i.value = get(); i.setAttribute('aria-label', label); i.oninput = () => { set(+i.value); u.textContent = fmt(+i.value); go(); }; q.append(el('label', '', label), i, u); o.append(q); };
  sl('Size', 2, 40, 0.2, () => F.src.w * F.s * PX, v => { F.s = v / PX / F.src.w; }, v => v.toFixed(1) + ' mm'); sl('Turn', -180, 180, 1, () => Math.round(F.r * 180 / Math.PI), v => { F.r = v * Math.PI / 180; }, v => v + '°');
  if (F.name !== 'Move' && F.name !== 'Copy') sl('Height', -100, 100, 5, () => Math.round(F.k * 100), v => { F.k = v / 100; }, v => (v / 100 * doc.amp).toFixed(2) + ' mm');
  if (edgeSrc && F.name !== 'Move' && F.name !== 'Copy') edgeRow(o, () => { F.src = srcOf(edgeSrc); go(); });
}
function settle() { say(''); gmove = pickH = place = false; if (act) stop(false); if (doc && doc.fl) { doc.land(true); used = false; edgeSrc = null; if (ui.opts) optRow(); ping(); } }
function selOpts(o) {
  chipsRow(o, [['set', 'New'], ['add', 'Add to it'], ['sub', 'Take away']], () => SET.how, v => { SET.how = v; saveSet(); });
  const has = !!doc.sel, r = el('div', 'chips'), b = (t, fn, id) => { const q = el('button', 'chip', t); q.disabled = !has; q.onclick = fn; if (id) q.id = id; r.append(q); return q; };
  b('Move', () => { if (blocked()) return; edgeSrc = null; if (!doc.liftSel(false)) say('Nothing on this layer in there.'); optRow(); draw(); }, 'selMove'); b('Copy', () => { if (blocked()) return; edgeSrc = null; if (!doc.liftSel(true)) say('Nothing on this layer in there.'); optRow(); draw(); }, 'selCopy');
  b('Rub out', () => { if (blocked()) return; doc.clear(); ping(); }); b(SET.side > 0 ? 'Fill raised' : 'Fill lowered', () => { if (blocked()) return; const v = level(), f = patFn(), S = doc.sel; doc.edit('Fill', [0, 0, doc.w, doc.h], L => { for (let k = 0; k < doc.N; k++) if (S[k]) { L.p[k] = f ? v * f(doc.T.x0 + (k % doc.w) * PX, doc.T.y1 - ((k / doc.w) | 0) * PX) : v; L.a[k] = 1; } }); used = false; ping(); });
  b('Inside out', () => { doc.invert(); optRow(); ping(); }); b('Deselect', () => { doc.setSel(null); optRow(); ping(); }, 'selNone'); o.append(r);
  o.append(el('p', 'hint', has ? 'Every tool now works only inside the dashed line.' : { sbox: 'Drag a box round what you want to pick.', soval: 'Drag a circle round what you want to pick.', lasso: 'Draw round what you want to pick.', wand: 'Tap a line or an area. Everything joined to it at that height is picked.' }[SET.tool] || ''));
}
function tipPic(p) { if (p.ratio) return '<svg viewBox="0 0 34 16"><path d="M10 14L24 2l2 2L12 16z" fill="currentColor"/></svg>'; let d = 'M2 14'; for (let i = 0; i <= 30; i++) { const t = Math.abs(i / 15 - 1); d += `L${(2 + i).toFixed(1)} ${(14 - 11 * C.PROF[p.prof](Math.min(t, 0.999), 12)).toFixed(1)}`; } return `<svg viewBox="0 0 34 16"><path d="${d}L32 14z" fill="currentColor" opacity=".85"/></svg>`; }
function say(t, ms) { if (!ui.say) return; ui.say.textContent = t || ''; clearTimeout(say.h); if (t) say.h = setTimeout(() => { if (ui.say) ui.say.textContent = ''; }, ms || 5000); }
function ping() { ui.undo.disabled = !doc.und.length && !doc.fl; ui.redo.disabled = !doc.red.length; draw(); if (seenRev !== doc.rev) { seenRev = doc.rev; later(); } }

// ---------------------------------------------------------------- the phone's own store: every drawing saves itself, layers and all
let seenRev = 0, dbp = null, saveT = 0, chkT = 0;
const idb = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('mould-pen', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; }));
const store = async (mode, fn) => { const db = await idb(); return new Promise((ok, no) => { const t = db.transaction('docs', mode), q = fn(t.objectStore('docs')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('not saved')); }); };
const KEEP = 24;
let usedTail = null, saveFail = false, newer = false;       // newer: drawn on since it was put on the design
async function keep(d, id) {
  if (d.empty()) return; const art = C.toArt(d, id), tail = usedTail, nw = newer = newer || !used, rec = Object.assign(await C.squeeze(C.pack(d)), { id, when: Date.now(), name: d.T.name, tail, newer: nw, thumb: C.thumb(art, 152, P5) });
  try { await store('readwrite', s => s.put(rec)); saveFail = false; mirror.set(id, light(rec)); if (window.MouldLib && MouldLib.autoSoon) MouldLib.autoSoon(); const all = await store('readonly', s => s.getAllKeys()); if (all.length > KEEP) await tidy(); } catch (e) { if (!saveFail) say('This drawing could not be saved on the phone. Tap Use it to keep it.', 8000); saveFail = true; }
}
async function tidy() { const L = []; const db = await idb(); await new Promise(ok => { const r = db.transaction('docs').objectStore('docs').openCursor(); r.onsuccess = () => { const c = r.result; if (c) { L.push([c.value.when, c.key]); c.continue(); } else ok(); }; r.onerror = ok; }); L.sort((a, b) => b[0] - a[0]); for (const [, k] of L.slice(KEEP)) { await store('readwrite', s => s.delete(k)); mirror.delete(k); } }
// the same drawings, ready for the app's backup file (it is written in one go, so they are held here)
const mirror = new Map(), light = r => { const o = Object.assign({}, r); delete o.thumb; return o; };
store('readonly', s => s.getAll()).then(L => { for (const r of L) if (!mirror.has(r.id)) mirror.set(r.id, light(r)); }).catch(() => {});
async function bring(L) {         // drawings out of a backup: same drawing, the newer one wins
  let n = 0; for (const r of Array.isArray(L) ? L.slice(0, 60) : []) { try { if (!r || typeof r.id !== 'string') continue; const have = mirror.get(r.id); if (have && have.when >= r.when) continue; const d = C.unpack(await C.swell(r), P5), art = C.toArt(d, r.id);
    const rec = { v: 1, st: d.T.st, amp: d.amp, cur: d.cur, sym: d.sym, w: d.w, h: d.h, layers: r.layers, ...(r.map ? { map: r.map } : {}), id: r.id, when: +r.when || Date.now(), name: d.T.name, tail: r.tail || null, newer: !!r.newer, thumb: C.thumb(art, 152, P5) }; await store('readwrite', s => s.put(rec)); mirror.set(r.id, light(rec)); n++; } catch (e) {} } await tidy(); return n;
}
function later() { clearTimeout(saveT); saveT = setTimeout(() => { if (doc && act) return later(); flush(); }, 900); clearTimeout(chkT); chkT = setTimeout(autoCheck, 1300); }
function flush() { clearTimeout(saveT); saveT = 0; return saving = doc ? keep(doc, artId) : Promise.resolve(); }
let saving = null;
document.addEventListener('visibilitychange', () => { if (document.hidden && doc && saveT) flush(); });

// ---------------------------------------------------------------- sheets: symmetry, layers, check, settings
function sheet(title) { shut(); const s = ui.sheet = el('div', 'sheet'), r = el('div', 'pbar'), x = el('button', 'chip', 'Done'); r.style.padding = '0'; r.append(el('b', '', title), x); x.onclick = shut; s.append(r); root.append(s); return s; }
function chipsRow(host, list, get, set) { const c = el('div', 'chips'); const go = () => { c.replaceChildren(); for (const [v, t] of list) { const b = el('button', 'chip' + (get() === v ? ' on' : ''), t); b.dataset.v = v; b.onclick = () => { set(v); go(); }; c.append(b); } }; go(); host.append(c); return c; }
function symSheet() { settle();
  const s = sheet('Mirror'), after = () => { ui.sym.classList.toggle('on', doc.sym.mode !== 'none'); draw(); };
  chipsRow(s, [['none', 'Off'], ['lr', 'Left and right'], ['tb', 'Up and down'], ['quad', '4 way'], ['radial', 'Turn around'], ['mandala', 'Mandala']], () => doc.sym.mode, v => { doc.sym.mode = v; if (v === 'radial' || v === 'mandala') { if (doc.sym.y == null && !doc.T.ear) doc.sym.y = (doc.T.y1 - (doc.T.st.top === 'band' ? -1.5 : 1)) / PX; } after(); more(); });
  const box = el('div'); s.append(box); const more = () => { box.replaceChildren(); if (doc.sym.mode === 'radial' || doc.sym.mode === 'mandala') { box.append(el('div', 'lbl', 'How many')); chipsRow(box, [3, 4, 5, 6, 8, 10, 12, 16].map(n => [n, String(n)]), () => doc.sym.n, v => { doc.sym.n = v; after(); }); }
    if (doc.sym.mode !== 'none') { const b = el('button', 'chip', 'Move the centre'); b.style.marginTop = '10px'; b.onclick = () => { shut(); place = true; say('Tap where the centre goes.'); }; const c = el('button', 'chip', 'Centre again'); c.onclick = () => { doc.sym.x = doc.sym.y = null; after(); }; const r = el('div', 'chips'); r.append(b, c); box.append(r); } }; more();
}
let place = false, pickH = false;
const MODES = [['normal', 'Normal'], ['add', 'Add'], ['high', 'Highest wins'], ['low', 'Lowest wins']];
function layPic(L) { const w = 88, h = 96, cv = el('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h), k = Math.max(doc.w / w, doc.h / h), ox = (doc.w - w * k) / 2, oy = (doc.h - h * k) / 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = Math.floor(ox + i * k), y = Math.floor(oy + j * k), q = (j * w + i) * 4; if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) continue; const o = y * doc.w + x; if (doc.T.dr[o] <= 0) continue; const v = L.p[o] * 90; im.data[q] = 150 + v; im.data[q + 1] = 128 + v; im.data[q + 2] = 108 + v * 0.6; im.data[q + 3] = 255; } g.putImageData(im, 0, 0); return cv; }
function laySheet() { settle();
  const s = sheet('Layers'); s.classList.add('lays'); const re = () => { ping(); laySheet(); };
  const top = el('div', 'chips'), btn = (t, fn, off) => { const b = el('button', 'chip', t); b.disabled = !!off; b.onclick = fn; top.append(b); return b; };
  btn('New layer', () => { if (doc.layers.length >= 8) { say('8 layers is the most.'); return; } doc.struct('New layer', () => doc.add(nextName())); re(); }).id = 'layNew';
  btn('Copy', () => { if (doc.layers.length >= 8) return; doc.dup(); re(); }); btn('Merge down', () => { doc.join(); re(); }, doc.cur < 1); btn('Flatten', () => { doc.join(true); re(); }, doc.layers.length < 2); btn('Delete', () => { doc.drop(); re(); }, doc.layers.length < 2); s.append(top);
  for (let i = doc.layers.length - 1; i >= 0; i--) { const L = doc.layers[i], r = el('div', 'lrow' + (i === doc.cur ? ' on' : '')), eye = el('button', 'ib'), nm = el('span', '', L.name), lk = el('button', 'ib'); eye.innerHTML = icon(L.vis ? 'eye' : 'shut'); eye.setAttribute('aria-label', L.vis ? 'Hide layer' : 'Show layer'); eye.onclick = e => { e.stopPropagation(); doc.struct(L.vis ? 'Hide layer' : 'Show layer', () => { L.vis = !L.vis; }); re(); };
    nm.append(el('small', '', [Math.round(L.op * 100) + '%', L.mode !== 'normal' && MODES.find(m => m[0] === L.mode)[1], L.lock && 'locked'].filter(Boolean).join(', '))); lk.innerHTML = `<svg class="ic" viewBox="0 0 24 24"><rect x="6" y="11" width="12" height="8" rx="2"/><path d="M${L.lock ? '8.500 11V8a3.500 3.500 0 0 1 7 0v3' : '8.500 11V8a3.500 3.500 0 0 1 6.500-1.800'}"/></svg>`; lk.style.opacity = L.lock ? 1 : 0.45; lk.setAttribute('aria-label', L.lock ? 'Unlock layer' : 'Lock layer'); lk.onclick = e => { e.stopPropagation(); doc.struct(L.lock ? 'Unlock' : 'Lock', () => { L.lock = !L.lock; }); re(); };
    r.append(eye, layPic(L), nm, lk); r.onclick = () => { doc.cur = Math.min(i, doc.layers.length - 1); laySheet(); }; s.append(r); }
  const L = doc.L, mv = el('div', 'chips'); for (const [t, d] of [['Move up', 1], ['Move down', -1]]) { const b = el('button', 'chip', t); b.disabled = doc.cur + d < 0 || doc.cur + d >= doc.layers.length; b.onclick = () => { doc.shift(d); re(); }; mv.append(b); } s.append(mv);
  const r = el('div', 'orow'), i = el('input'), o = el('output', '', Math.round(L.op * 100) + '%'); i.type = 'range'; i.min = 0; i.max = 100; i.step = 5; i.value = L.op * 100; i.setAttribute('aria-label', 'Layer strength'); const was = L.op; i.oninput = () => { L.op = i.value / 100; o.textContent = i.value + '%'; doc.touch(); draw(); }; i.onchange = () => { const v = i.value / 100; L.op = was; doc.struct('Layer strength', () => { L.op = v; }); re(); }; r.append(el('label', '', 'Strength'), i, o); s.append(r);
  s.append(el('div', 'lbl', 'How it sits on the layers below')); chipsRow(s, MODES, () => L.mode, v => { doc.struct('Layer mode', () => { L.mode = v; }); ping(); }); guideRow(s);
}
// a picture to trace over: only on this screen, never in the drawing, the mould or a backup
let guide = null, gmove = false;
function guideRow(s) {
  s.append(el('div', 'lbl', 'Picture to trace')); const r = el('div', 'chips'), b = (t, fn, id) => { const q = el('button', 'chip', t); q.onclick = fn; q.id = id; r.append(q); };
  b(guide ? 'Pick another' : 'Pick a picture', () => { const i = el('input'); i.type = 'file'; i.accept = 'image/*'; i.id = 'penGuideFile'; i.style.display = 'none'; i.onchange = () => { const f = i.files[0]; i.remove(); if (f) setGuide(f); }; root.append(i); i.click(); }, 'gPick');
  if (guide) { b('Move and size', () => { shut(); settle(); gmove = true; optRow(); draw(); say('Drag the picture. Two fingers size and turn it.'); }, 'gMove'); b('Take it off', () => { guide = null; gmove = false; laySheet(); draw(); }, 'gOff'); } s.append(r);
  if (guide) { const q = el('div', 'orow'), i = el('input'), o = el('output', '', Math.round(guide.op * 100) + '%'); i.type = 'range'; i.min = 0; i.max = 100; i.step = 5; i.value = guide.op * 100; i.setAttribute('aria-label', 'Picture strength'); i.oninput = () => { guide.op = i.value / 100; o.textContent = i.value + '%'; draw(); }; q.append(el('label', '', 'Strength'), i, o); s.append(q); }
  s.append(el('p', 'hint', 'It lies over the clay while you trace. It never goes in the mould and is not saved.'));
}
async function setGuide(f) {
  let im; const url = URL.createObjectURL(f); try { im = new Image(); im.src = url; await im.decode(); } catch (e) { say('That picture could not be opened.'); return; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); } if (!doc) return;
  const q = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), cv = el('canvas'); cv.width = Math.max(1, Math.round(im.naturalWidth * q)); cv.height = Math.max(1, Math.round(im.naturalHeight * q)); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
  shut(); settle(); guide = { cv, op: 0.45, x: doc.w / 2, y: doc.h * 0.56, s: Math.max(doc.w * 0.8 / cv.width, doc.h * 0.6 / cv.height), r: 0 }; gmove = true; optRow(); draw(); say('Drag the picture. Two fingers size and turn it.');
}
function guideOpts(o) {
  const r = el('div', 'chips'), d = el('button', 'use', 'Start tracing'); d.id = 'gDone'; d.onclick = () => { gmove = false; optRow(); draw(); say('Draw over the picture. Change or hide it under Layers.'); }; r.append(d); o.append(r); const G = guide, w = G.cv.width * PX;
  const sl = (label, lo, hi, st, get, set, fmt) => { const q = el('div', 'orow'), i = el('input'), u = el('output', '', fmt(get())); i.type = 'range'; i.min = lo; i.max = hi; i.step = st; i.value = get(); i.setAttribute('aria-label', label); i.oninput = () => { set(+i.value); u.textContent = fmt(+i.value); draw(); }; q.append(el('label', '', label), i, u); o.append(q); };
  sl('Size', 3, 100, 0.5, () => G.s * w, v => { G.s = v / w; }, v => v.toFixed(1) + ' mm'); sl('Turn', -180, 180, 1, () => Math.round(G.r * 180 / Math.PI), v => { G.r = v * Math.PI / 180; }, v => v + '°'); sl('Strength', 0, 100, 5, () => Math.round(G.op * 100), v => { G.op = v / 100; }, v => v + '%');
}
const nextName = () => { let n = doc.layers.length + 1; while (doc.layers.some(l => l.name === 'Layer ' + n)) n++; return 'Layer ' + n; };
const rule = () => ({ d: P5.RELEASE.d, t: P5.RELEASE.t });
let spots = null;
function autoCheck() { if (!doc) return; if (act) { chkT = setTimeout(autoCheck, 800); return; } const q = rule(); spots = C.check(doc, q.d, q.t); ui.chk.classList.toggle('bad', !!spots.spots.length); { let c = ui.chk.querySelector('.cnt'); if (!c) ui.chk.append(c = el('span', 'cnt')); c.textContent = spots.spots.length || ''; ui.chk.setAttribute('aria-label', spots.spots.length ? spots.spots.length + ' thin spots' : 'Check thin spots'); } { const ic = ui.chk.querySelector('.ic'), bad = !!spots.spots.length; if (ic.dataset.bad !== String(bad)) { ic.innerHTML = I[bad ? 'test' : 'okay']; ic.dataset.bad = bad; } } if (ui.showSpots) { if (!spots.spots.length && !ui.sheet) { ui.showSpots = false; say('All red spots are fixed.'); } draw(); } }
function chkSheet() { settle();
  autoCheck(); const s = sheet('Will it print and press?'); ui.showSpots = true; draw(); const n = spots.spots.length; s.classList.add('chk');
  if (!n) s.append(el('p', 'hint', 'Yes. No line is too thin and no gap is too narrow for the resin and the clay.'));
  else { const t = []; if (spots.thin) t.push(`${spots.thin} spot${spots.thin > 1 ? 's' : ''} where a raised line is too thin. The clay can tear there.`); if (spots.narrow) t.push(`${spots.narrow} spot${spots.narrow > 1 ? 's' : ''} where a gap is too narrow. The print can snap there.`); s.append(el('p', 'hint', t.join(' ') + ' They show in red.'));
    const b = el('button', 'big', 'Fix it for me'); b.id = 'penFix'; b.onclick = () => { const q = rule(), m = C.mend(doc, q.d, q.t); ping(); chkSheet(); if (m) say(spots.spots.length ? 'Better. A few spots are left to look at.' : 'Fixed, on a layer of its own.'); }; s.append(b, el('p', 'hint', 'It makes thin lines lower and narrow gaps shallower until they are safe, on a new layer. For full height, draw them wider: 0.7 mm or more. Undo takes it back.')); }
}
let pv = null, pcv = null;
async function peek() {
  settle(); if (doc.empty()) { say('Draw something first.'); return; } shut();
  const box = ui.sheet = el('div', 'peek'), bar = el('div', 'pbar'), t = el('b', '', 'Pressing…'), x = el('button', 'chip', 'Done'), hold = el('div', 'phold'), foot = el('div', 'pbar'); x.id = 'peekDone'; x.onclick = shut; bar.append(t, x); box.append(bar, hold, foot); root.append(box);
  await new Promise(r => setTimeout(r, 60)); if (ui.sheet !== box || !doc) return; let m; try { m = UI.peek(C.toArt(doc, 'peek' + Date.now()), doc.amp); } catch (e) { shut(); say('Could not build the 3D look. Try again in a moment.'); return; }
  if (!pcv) { pcv = el('canvas'); pv = new G.MouldGL.Viewer(pcv); pv.rake = 1; } hold.append(pcv); pv.yaw = -0.25; pv.pitch = 0.6; { const r = hold.getBoundingClientRect(); pv.zoom = clamp(0.72 * r.height / Math.max(1, r.width), 0.75, 1.7) * (doc.T.st.ptype === 'ear6' ? 1.2 : 1); } let which = 'clay';
  const go = () => { t.textContent = which === 'clay' ? 'Pressed clay' : 'Mould insert, it reads backwards'; pv.set(...m[which]); pv.draw(); }; chipsRow(foot, [['clay', 'Clay'], ['insert', 'Mould insert']], () => which, v => { which = v; go(); }); foot.append(el('p', 'hint', 'Drag to turn. Two fingers zoom.')); go();
}
function setSheet() {
  const s = sheet('Pen setup'); s.append(el('div', 'lbl', 'Pressing harder changes')); chipsRow(s, [['size', 'Width'], ['height', 'Height'], ['both', 'Both'], ['off', 'Nothing']], () => SET.press, v => { SET.press = v; saveSet(); });
  s.append(el('div', 'lbl', 'Pen feel')); chipsRow(s, [['light', 'Light hand'], ['normal', 'Normal'], ['firm', 'Firm hand']], () => SET.feel, v => { SET.feel = v; saveSet(); });
  range(s, 'Steady', 'steady', 0, 90, 5, v => v + '%');
  s.append(el('div', 'lbl', 'Fingers')); chipsRow(s, [['auto', 'Draw until a pen is used'], ['on', 'Always draw'], ['off', 'Never draw']], () => SET.finger, v => { SET.finger = v; saveSet(); });
  s.append(el('div', 'lbl', 'Colour')); chipsRow(s, [[true, 'Show high and low'], [false, 'Plain clay']], () => SET.tint, v => { SET.tint = v; saveSet(); doc.touch(); draw(); });
  s.append(el('div', 'lbl', 'Full height')); const A = { amp: doc.amp }, max = doc.T.amax; const c = []; for (let v = 0.3; v <= max + 0.001; v += 0.1) c.push([+v.toFixed(1), v.toFixed(1) + ' mm']); chipsRow(s, c, () => +doc.amp.toFixed(1), v => { doc.amp = v; doc.touch(); used = false; ping(); optRow(); });
  s.append(el('div', 'lbl', 'Two finger tap undoes')); chipsRow(s, [[true, 'On'], [false, 'Off']], () => SET.taps !== false, v => { SET.taps = v; saveSet(); });
  s.append(el('p', 'hint', 'Hold the pen button to rub out. Three finger tap redoes.'));
}

// --- view
const dpr = () => Math.min(window.devicePixelRatio || 1, 2.5);
function size() { if (!ui.stage) return; const r = ui.stage.getBoundingClientRect(), d = dpr(); for (const c of [ui.cv, ui.ov]) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); } ui.r = r; }
const typing = () => !!document.activeElement && document.activeElement.id === 'penWords';
function fitView() { if (!doc || !ui.r) return; const r = ui.r, wide = matchMedia('(orientation: landscape) and (max-height: 560px)').matches, b = wide ? 8 : 60, k = Math.max(0.05, Math.min((r.width - (wide ? 130 : 20)) / doc.w, (r.height - b - 16) / doc.h)); view = { k, x: (r.width - doc.w * k) / 2, y: (r.height - b - doc.h * k) / 2, fit: true }; }
window.addEventListener('resize', () => { if (!doc || !root || !root.classList.contains('on') || !ui.stage) return; if (act) stop(false); fingers.clear(); pinch = null; const w = ui.r && ui.r.width; size(); if (!w || Math.abs(w - ui.r.width) > 1 || (view.fit && !typing())) fitView(); cues(); draw(); });     // the keyboard only changes the height: the view stays put
const toDoc = (x, y) => [(x - ui.r.left - view.x) / view.k, (y - ui.r.top - view.y) / view.k];
function draw() { if (!raf) raf = requestAnimationFrame(paint); }
function paint() {
  raf = 0; if (!doc || !ui.cv) return;
  if (doc.dirty) { let r = doc.clip([doc.dirty[0] - 2, doc.dirty[1] - 2, doc.dirty[2] + 2, doc.dirty[3] + 2]); doc.dirty = null;
    if (r[2] > r[0] && r[3] > r[1]) { doc.flat(r); const w = r[2] - r[0], h = r[3] - r[1]; if (!img || img.width !== w || img.height !== h) img = pctx.createImageData(w, h); C.shade(doc, img, r, { tint: SET.tint }); pctx.putImageData(img, r[0], r[1]); } }
  const g = ui.cv.getContext('2d'), d = dpr(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ui.cv.width, ui.cv.height);
  g.setTransform(d * view.k, 0, 0, d * view.k, d * view.x, d * view.y); g.imageSmoothingEnabled = view.k * d < 3; g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0);
  if (guide && guide.op > 0) { const G = guide; g.save(); if (!gmove) { const P = doc.T.P; g.beginPath(); P.forEach(([x, y], i) => { const X = (x - doc.T.x0) / PX, Y = (doc.T.y1 - y) / PX; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.clip(); } g.globalAlpha = G.op; g.imageSmoothingEnabled = true; g.translate(G.x, G.y); g.rotate(G.r); g.scale(G.s, G.s); g.drawImage(G.cv, -G.cv.width / 2, -G.cv.height / 2); g.restore(); }
  overlay();
}
let hover = null, demo = 0;
function overlay() {
  const g = ui.ov.getContext('2d'), d = dpr(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ui.ov.width, ui.ov.height); g.setTransform(d, 0, 0, d, 0, 0);
  const X = x => view.x + x * view.k, Y = y => view.y + y * view.k;
  if (doc.sym.mode !== 'none') { const m = doc.sym.mode, cx = X(doc.sym.x == null ? doc.w / 2 : doc.sym.x), cy = Y(doc.sym.y == null ? doc.h / 2 : doc.sym.y), R = doc.h * view.k; g.save(); g.setLineDash([5, 6]); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); const n = m === 'radial' ? doc.sym.n : m === 'mandala' ? doc.sym.n * 2 : 0;
    if (m === 'lr' || m === 'quad') { g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); } if (m === 'tb' || m === 'quad') { g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); } for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n - Math.PI / 2; g.moveTo(cx, cy); g.lineTo(cx + R * Math.cos(a), cy + R * Math.sin(a)); } g.stroke(); g.restore(); }
  if (ui.showSpots && spots) { g.fillStyle = 'rgba(255,40,40,.75)'; const q = 2 * view.k, { w, h, kind } = spots; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (kind[j * w + i]) g.fillRect(X(2 * i), Y(2 * j), q + 0.5, q + 0.5); g.strokeStyle = '#ff3b30'; g.lineWidth = 2; for (const s of spots.spots) { g.beginPath(); g.arc(X(s.x), Y(s.y), 14, 0, 7); g.stroke(); } }
  if (doc.sel) { if (antSel !== doc.sel) { antSel = doc.sel; ants = new Path2D(); const { w, h, sel } = doc, on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && sel[j * w + i] > 0.5; for (let j = 0; j <= h; j++) { let s = -1; for (let i = 0; i <= w; i++) { const e = i < w && on(i, j) !== on(i, j - 1); if (e && s < 0) s = i; else if (!e && s >= 0) { ants.moveTo(s, j); ants.lineTo(i, j); s = -1; } } } for (let i = 0; i <= w; i++) { let s = -1; for (let j = 0; j <= h; j++) { const e = j < h && on(i, j) !== on(i - 1, j); if (e && s < 0) s = j; else if (!e && s >= 0) { ants.moveTo(i, s); ants.lineTo(i, j); s = -1; } } } }
    g.save(); g.translate(view.x, view.y); g.scale(view.k, view.k); g.lineWidth = 2 / view.k; g.strokeStyle = '#000'; g.stroke(ants); g.lineWidth = 1.6 / view.k; g.setLineDash([5 / view.k, 5 / view.k]); g.strokeStyle = '#fff'; g.stroke(ants); g.restore(); }
  if (act && act.path && act.path.length > 1) { g.beginPath(); act.path.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.closePath(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.setLineDash([5, 5]); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([]); }
  if (doc.fl) { const F = doc.fl, a = F.src.w * F.s / 2 * view.k, b = F.src.h * F.s / 2 * view.k, h = handle(); g.save(); g.translate(X(F.x), Y(F.y)); g.rotate(F.r); g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.strokeRect(-a, -b, 2 * a, 2 * b); g.restore(); g.beginPath(); g.arc(h[0], h[1], 14, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#2D6A46'; g.stroke(); return; }
  if (demo) { const R = demo / 2 / PX * view.k; g.beginPath(); g.arc(X(doc.w / 2), Y(doc.h * 0.55), R, 0, 7); g.fillStyle = 'rgba(255,255,255,.28)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); return; }
  if (hover && SCULPT.includes(SET.tool)) { g.beginPath(); g.arc(hover[0] - ui.r.left, hover[1] - ui.r.top, SET.ssize / 2 / PX * view.k, 0, 7); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); }
  if (hover && ['pen', 'erase', 'line', 'rect', 'oval'].includes(SET.tool)) { const R = (SET.tool === 'erase' ? SET.esize : SET.size) / 2 / PX * view.k; g.beginPath(); g.arc(hover[0] - ui.r.left, hover[1] - ui.r.top, Math.max(R, 2), 0, 7); g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); g.lineWidth = 1.2; g.strokeStyle = '#fff'; g.stroke(); }
}

// ---------------------------------------------------------------- pen, palm and fingers
const FEEL = { light: 0.55, normal: 0.85, firm: 1.35 };
let act = null, fingers = new Map(), pinch = null, lastPen = 0;
const isPen = e => e.pointerType === 'pen', fingerDraws = () => SET.finger === 'on' || (SET.finger === 'auto' && !penSeen);
function bind(st) {
  act = null; fingers = new Map(); pinch = null; hover = null;
  st.addEventListener('pointerdown', down); st.addEventListener('pointermove', move); st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('pointerleave', () => { hover = null; if (doc) draw(); });
  st.addEventListener('wheel', e => { e.preventDefault(); zoom(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
}
function zoom(cx, cy, f) { const k = clamp(view.k * f, 0.15, 14), x = cx - ui.r.left, y = cy - ui.r.top; f = k / view.k; view = { k, x: x - (x - view.x) * f, y: y - (y - view.y) * f }; draw(); }
function down(e) {
  if (e.target.closest('button')) return; e.preventDefault(); ui.r = ui.stage.getBoundingClientRect();
  if (ui.sheet) { shut(); closedT = e.timeStamp; if (isPen(e)) lastPen = e.timeStamp; else if (e.pointerType === 'touch') fingers.set(e.pointerId, [e.clientX, e.clientY]); return; }       // this touch only closes the sheet
  try { ui.stage.setPointerCapture(e.pointerId); } catch (x) {}
  demo = 0; if (say.intro) { say.intro = false; say(''); }
  if (isPen(e)) {
    if (!penSeen) { penSeen = SET.penSeen = true; saveSet(); if (SET.finger === 'auto') say('Pen found. Your hand can rest on the screen now. Two fingers move and zoom.'); }
    lastPen = e.timeStamp;
    if (pinch) { if (e.timeStamp - pinch.t0 < 400) { view = pinch.v0; const F = gmove && guide ? guide : doc.fl; if (pinch.F0 && F) { Object.assign(F, pinch.F0); if (F !== guide) doc.place(); } } pinch = null; } fingers.clear();       // a resting palm is not a pinch
    if (act && act.id !== e.pointerId) stop(act.touch);                                                    // the pen wins over a palm mark
    go(e); return;
  }
  if (e.pointerType === 'touch') {
    if ((act && !act.touch) || (penSeen && e.timeStamp - lastPen < 500)) return;                           // hand resting while the pen works
    fingers.set(e.pointerId, [e.clientX, e.clientY]); if (Math.max(e.width || 0, e.height || 0) > 45) { palmT = e.timeStamp; if (penSeen && doc.fl) { fingers.delete(e.pointerId); return; } }     // a palm never moves a loose piece
    if (fingers.size === 2) { if (act) stop(e.timeStamp - act.t0 < 350); const [a, b] = [...fingers.values()]; pinch = { t0: e.timeStamp, v0: Object.assign({}, view), d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n: 2, moved: 0 }; return; }
    if (fingers.size > 2) { if (pinch) pinch.n = fingers.size; return; }
    if (!fingerDraws() && SET.tool !== 'hand' && !gmove && !doc.fl) return;
  }
  if (!act) go(e);
}
function force(e) {         // pressure 0..1 after the feel curve. A finger or mouse has none: full
  if (!isPen(e) || SET.press === 'off') return 1; const p = e.pressure || 0; return Math.pow(clamp(p, 0, 1), FEEL[SET.feel] || 0.85); }
const wide = f => SET.press === 'size' || SET.press === 'both' ? 0.25 + 0.95 * f : 1, tall = f => SET.press === 'height' || SET.press === 'both' ? 0.2 + 0.8 * Math.min(1, f * 1.15) : 1;
function go(e) {
  const erase = SET.tool === 'erase' || (isPen(e) && (e.buttons & 34) > 0), tool = isPen(e) && (e.buttons & 34) ? 'erase' : SET.tool, [x, y] = toDoc(e.clientX, e.clientY);
  act = { id: e.pointerId, tool, touch: e.pointerType === 'touch', t0: e.timeStamp, x0: x, y0: y, sx: e.clientX, sy: e.clientY, v0: Object.assign({}, view), f: force(e), p: [x, y], raw: [x, y] };
  if (place) { place = false; doc.sym.x = x; doc.sym.y = y; act = null; say(''); draw(); return; }
  if (pickH) { pickH = false; act = null; const k = Math.floor(y) * doc.w + Math.floor(x), v = x >= 0 && y >= 0 && x < doc.w && y < doc.h && doc.T.live[k] > 0 ? doc.H[k] : 0; if (Math.abs(v) < 0.04) say('That spot is flat.'); else { SET.side = v > 0 ? 1 : -1; SET.height = clamp(Math.round(Math.abs(v) * 20) * 5, 10, 100); saveSet(); optRow(); say('Took ' + (SET.height / 100 * doc.amp).toFixed(2) + ' mm, ' + (v > 0 ? 'raised.' : 'lowered.')); } draw(); return; }
  if (gmove && guide) { act.tool = 'guide'; act.F0 = { x: guide.x, y: guide.y }; return; }
  if (tool === 'hand') return;
  if (doc.fl) { const F = doc.fl, h = handle(), dh = Math.hypot(e.clientX - ui.r.left - h[0], e.clientY - ui.r.top - h[1]), near = dh < 30 && dh < Math.hypot(x - F.x, y - F.y) * view.k; act.tool = 'piece'; act.how = near ? 'turn' : 'move'; act.F0 = { x: F.x, y: F.y, s: F.s, r: F.r, d: Math.hypot(x - F.x, y - F.y) || 1, a: Math.atan2(y - F.y, x - F.x) }; return; }
  if (SELECT.includes(tool)) { if (tool === 'wand') { const m = doc.region(Math.floor(x), Math.floor(y), 0.3); act = null; if (m) { doc.select(m, SET.how); optRow(); ping(); } else say('Tap on the clay.'); return; } act.path = [[x, y]]; return; }
  if (tool === 'fx') { act = null; say('Tap a choice below.'); return; }
  if (tool === 'stamp' || tool === 'text') { act = null; say(tool === 'text' ? 'Type a word below, then tap Add.' : 'Tap a shape below.'); return; }
  if (doc.L.lock || !doc.L.vis) { say(doc.L.lock ? 'This layer is locked.' : 'This layer is hidden.'); act = null; return; }
  if (tool === 'fill') { bucket(x, y); act = null; return; }
  if (tool === 'ramp') { act.path = [[x, y]]; ui.undo.disabled = false; return; }
  doc.begin(brush(erase)); ui.undo.disabled = false; if (tool === 'pen' || tool === 'erase') dab(x, y, act.f); else if (SCULPT.includes(tool)) sculpt(x, y, act.f); draw();
}
const sculpt = (x, y, f) => doc.sculpt(act.tool, x, y, SET.ssize / 2 / PX, SET.power / 100 * (SET.press === 'off' ? 1 : 0.25 + 0.75 * Math.min(1, f * 1.3)), SET.side);
const handle = () => { const F = doc.fl, a = F.src.w * F.s / 2, b = F.src.h * F.s / 2, c = Math.cos(F.r), s = Math.sin(F.r), X = F.x + a * c - b * s, Y = F.y + a * s + b * c; return [clamp(view.x + X * view.k, 22, ui.r.width - 22), clamp(view.y + Y * view.k, 22, ui.r.height - 22)]; };
const brush = erase => ({ tip: erase ? C.TIPS[0] : C.TIPS.find(t => t.id === SET.tip) || C.TIPS[0], erase, pat: erase ? null : patFn() });
const level = () => SET.side * SET.height / 100;
function dab(x, y, f) { const er = act.tool === 'erase', r = (er ? SET.esize : SET.size) / 2 / PX; doc.to(x, y, er ? r : r * wide(f), level() * tall(f)); }
// a fast pen gives points far apart: round the corners between them through the middle of each step
function curve(x, y, f) {
  const a = act.c || [act.x0, act.y0, f], m = act.m || a, n = [(a[0] + x) / 2, (a[1] + y) / 2, (a[2] + f) / 2], r = (act.tool === 'erase' ? SET.esize : SET.size) / 2 / PX, len = Math.hypot(a[0] - m[0], a[1] - m[1]) + Math.hypot(n[0] - a[0], n[1] - a[1]);
  if ((a[0] - m[0]) * (n[0] - a[0]) + (a[1] - m[1]) * (n[1] - a[1]) < 0) { dab(a[0], a[1], a[2]); dab(n[0], n[1], n[2]); act.c = [x, y, f]; act.m = n; return; }       // a sharp turn back keeps its point
  const turn = Math.abs((a[0] - m[0]) * (n[1] - a[1]) - (a[1] - m[1]) * (n[0] - a[0])) / (len || 1), k = turn < 0.15 ? 1 : clamp(Math.ceil(len / Math.max(4, r * 0.5)), 1, 10);
  for (let i = 1; i <= k; i++) { const t = i / k, u = 1 - t; dab(u * u * m[0] + 2 * u * t * a[0] + t * t * n[0], u * u * m[1] + 2 * u * t * a[1] + t * t * n[1], u * u * m[2] + 2 * u * t * a[2] + t * t * n[2]); }
  act.c = [x, y, f]; act.m = n;
}
function move(e) {
  if (isPen(e)) { lastPen = e.timeStamp; hover = [e.clientX, e.clientY]; if (!penSeen && e.buttons === 0) { penSeen = SET.penSeen = true; saveSet(); } } else if (e.pointerType === 'mouse') hover = [e.clientX, e.clientY];
  if (fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && fingers.size >= 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = clamp(pinch.v0.k * d / pinch.d, 0.15, 14), f = k / pinch.v0.k;
      pinch.moved = Math.max(pinch.moved, Math.abs(d - pinch.d), Math.hypot(c[0] - pinch.c[0], c[1] - pinch.c[1])); if (pinch.moved < 8) return;
      if (doc.fl || (gmove && guide)) { const F = gmove && guide ? guide : doc.fl, P = pinch.F0 || (pinch.F0 = { x: F.x, y: F.y, s: F.s, r: F.r }), a1 = Math.atan2(b[1] - a[1], b[0] - a[0]); if (pinch.a == null) pinch.a = a1; F.s = clamp(P.s * d / pinch.d, 0.05, 6); F.r = P.r + a1 - pinch.a; F.x = P.x + (c[0] - pinch.c[0]) / view.k; F.y = P.y + (c[1] - pinch.c[1]) / view.k; if (F !== guide) doc.place(); draw(); return; }
      const ox = pinch.c[0] - ui.r.left, oy = pinch.c[1] - ui.r.top; view = { k, x: c[0] - ui.r.left - (ox - pinch.v0.x) * f, y: c[1] - ui.r.top - (oy - pinch.v0.y) * f }; draw(); return; }
  }
  if (!act || act.id !== e.pointerId) { if (hover) draw(); return; }
  if (act.tool === 'guide') { const [x, y] = toDoc(e.clientX, e.clientY); guide.x = act.F0.x + x - act.x0; guide.y = act.F0.y + y - act.y0; draw(); return; }
  if (act.tool === 'hand') { view = { k: view.k, x: act.v0.x + e.clientX - act.sx, y: act.v0.y + e.clientY - act.sy }; draw(); return; }
  if (act.tool === 'pen' || act.tool === 'erase') {
    const L = e.getCoalescedEvents ? e.getCoalescedEvents() : [], q = 1 - clamp(SET.steady, 0, 95) / 100;
    for (const c of L.length ? L : [e]) { const p = toDoc(c.clientX, c.clientY); act.raw = p; act.f += (force(c) - act.f) * 0.45; act.p = [act.p[0] + (p[0] - act.p[0]) * q, act.p[1] + (p[1] - act.p[1]) * q]; curve(act.p[0], act.p[1], act.f); }
  } else if (act.tool === 'piece') { const F = doc.fl, A = act.F0, [x, y] = toDoc(e.clientX, e.clientY); if (!F) { act = null; return; } if (act.how === 'move') { F.x = A.x + x - act.x0; F.y = A.y + y - act.y0; } else { F.s = clamp(A.s * Math.hypot(x - F.x, y - F.y) / A.d, 0.05, 6); F.r = A.r + Math.atan2(y - F.y, x - F.x) - A.a; const q = Math.PI / 12, n = Math.round(F.r / q) * q; if (Math.abs(F.r - n) < 0.05) F.r = n; } doc.place();
  } else if (SCULPT.includes(act.tool)) { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of L.length ? L : [e]) { const p = toDoc(c.clientX, c.clientY); act.f += (force(c) - act.f) * 0.45; sculpt(p[0], p[1], act.f); }
  } else if (act.path) { const p = toDoc(e.clientX, e.clientY); if (act.tool === 'lasso') act.path.push(p); else if (act.tool === 'ramp') act.path = [[act.x0, act.y0], p]; else act.path = SET.tool === 'sbox' ? [[act.x0, act.y0], [p[0], act.y0], p, [act.x0, p[1]]] : Array.from({ length: 64 }, (_, i) => { const a = i * Math.PI / 32; return [(p[0] + act.x0) / 2 + Math.cos(a) * (p[0] - act.x0) / 2, (p[1] + act.y0) / 2 + Math.sin(a) * (p[1] - act.y0) / 2]; });
  } else shape(e.clientX, e.clientY);
  draw();
}
function shape(cx, cy) {      // line, box, circle: redraw from the start point. Lines snap to 15 degrees when close
  let [x, y] = toDoc(cx, cy); const { x0, y0, tool } = act, r = SET.size / 2 / PX, v = level(); doc.again(); const P = [];
  if (tool === 'line') { const a = Math.atan2(y - y0, x - x0), s = Math.PI / 12, n = Math.round(a / s) * s, d = Math.hypot(x - x0, y - y0); if (Math.abs(a - n) < 0.04) { x = x0 + d * Math.cos(n); y = y0 + d * Math.sin(n); } P.push([x0, y0], [x, y]); }
  else { if (Math.abs(Math.abs(x - x0) - Math.abs(y - y0)) < 0.08 * Math.abs(x - x0)) y = y0 + Math.sign(y - y0) * Math.abs(x - x0);
    if (tool === 'rect') P.push([x0, y0], [x, y0], [x, y], [x0, y], [x0, y0]);
    else { const mx = (x + x0) / 2, my = (y + y0) / 2, a = Math.abs(x - x0) / 2, b = Math.abs(y - y0) / 2, n = clamp(Math.round((a + b) / 3), 24, 160); for (let i = 0; i <= n; i++) P.push([mx + a * Math.cos(2 * Math.PI * i / n), my + b * Math.sin(2 * Math.PI * i / n)]); } }
  for (const p of P) doc.to(p[0], p[1], r, v); if (SET.solid && tool !== 'line') doc.solid(P, v); act.done = P.length > 1;
  say((Math.hypot(x - x0, tool === 'line' ? y - y0 : 0) * PX).toFixed(1) + (tool === 'line' ? ' mm' : ' × ' + (Math.abs(y - y0) * PX).toFixed(1) + ' mm'), 1500);
}
function tail() {       // the curve holds back its last half step: draw it, so lines end where the pen lifted
  if (act.c && (act.tool === 'pen' || act.tool === 'erase')) dab(act.c[0], act.c[1], act.c[2]);
  if (act.tool === 'pen' && act.raw) dab(act.raw[0], act.raw[1], act.f);
}
function stop(drop) { if (!act) return; if (!drop) tail(); const a = act; act = null; if (a.tool === 'guide') { if (drop && guide) { guide.x = a.F0.x; guide.y = a.F0.y; } draw(); return; } if (a.tool === 'hand' || a.tool === 'fill') return; if (a.tool === 'piece') { if (drop && doc.fl) { Object.assign(doc.fl, { x: a.F0.x, y: a.F0.y, s: a.F0.s, r: a.F0.r }); doc.place(); } optRow(); draw(); return; }
  if (a.path && a.tool === 'ramp') { if (!drop && a.path.length > 1) { const [[x0, y0], [x1, y1]] = a.path; if (doc.ramp(x0, y0, x1, y1, level())) { used = false; say(''); } else say('Start on the clay and drag further.'); } ping(); return; }
  if (a.path) { if (!drop && a.path.length > 2) { const P = a.path, xs = P.map(p => p[0]), ys = P.map(p => p[1]); if (Math.max(...xs) - Math.min(...xs) > 4 || Math.max(...ys) - Math.min(...ys) > 4) doc.select(P, SET.how); } optRow(); ping(); return; }
  if (drop) doc.cancel(); else doc.end({ line: 'Line', rect: 'Box', oval: 'Circle', smooth: 'Smooth', push: 'Push', grow: 'Build up' }[a.tool]), used = false; ping(); }
let palmT = -1e9, closedT = -1e9;
function up(e) {
  if (isPen(e)) { lastPen = e.timeStamp; if (hover) { hover = null; if (doc) draw(); } }       // the ring comes back when the pen hovers
  if (fingers.delete(e.pointerId) && pinch) {
    if (fingers.size === 0) { const p = pinch; pinch = null; if (doc.fl || gmove) { optRow(); return; } if (SET.taps !== false && e.timeStamp - lastPen > 1500 && e.timeStamp - palmT > 800 && e.timeStamp - closedT > 700 && e.type === 'pointerup' && p.moved < 8 && e.timeStamp - p.t0 < 300) { const n = undo(p.n > 2 ? -1 : 1); if (n) say((p.n > 2 ? 'Redid ' : 'Undid ') + n.toLowerCase(), 1200); ping(); } }
    return; }
  if (!act || act.id !== e.pointerId) return;
  if (e.type === 'pointercancel' && (act.touch || e.timeStamp - act.t0 < 300)) { stop(true); ping(); return; }          // the phone called it a palm
  if (['line', 'rect', 'oval'].includes(act.tool) && !act.done) { stop(true); return; }
  stop(false);
}
function bucket(x, y) { const n = doc.fill(Math.floor(x), Math.floor(y), level(), patFn()); if (n) used = false; else say('Tap inside a shape on the clay.'); ping(); }

// ---------------------------------------------------------------- done
function useIt() { settle();
  if (doc.empty()) { say('Nothing drawn yet.'); return; }
  const art = C.toArt(doc, artId); usedTail = tailOf(art); used = true; newer = false; const p = flush(); UI.useArt(art, { amp: doc.amp }); p.then(() => {}); close(); UI.toast('Your drawing is the design now');
}
async function leave() { settle(); const d = doc; if (!d) return; await (saveT ? flush() : saving); if (doc !== d) return; if (saveFail && !used) { ask('Leave the drawing? It is not saved.', [['Use it as the design', useIt], ['Leave without it', pick, 1], ['Keep drawing', () => {}]]); return; } const kept = !used && !d.empty(); pick(); if (kept) UI.toast('Kept in Your drawings'); }
function ask(title, opts) { shut(); if (!root.classList.contains('on')) root.className = 'on bare'; const s = ui.sheet = el('div', 'sheet'); s.append(el('h2', '', title)); for (const [t, fn, warn] of opts) { const b = el('button', 'big ' + (warn ? 'ghost' : 'alt'), t); b.onclick = () => { shut(); fn(); }; s.append(b); } root.append(s); }
function shut() { if (ui.sheet && ui.sheet.classList.contains('chk')) { ui.showSpots = !!(spots && spots.spots.length); draw(); if (ui.showSpots) say('Red stays on while you fix it. Tap Check to hide it.'); } if (ui.sheet) { ui.sheet.remove(); ui.sheet = null; if (root.classList.contains('bare')) root.className = ''; return true; } return false; }
function close() { clearTimeout(saveT); clearTimeout(chkT); saveT = 0; if (root) { root.className = ''; root.replaceChildren(); } doc = null; ui = {}; }
G.MouldPenBack = () => { if (!root || !root.classList.contains('on')) return false; if (shut()) return true; const b = $('#penBack', root); if (b) b.click(); return true; };
G.MouldPen = { all: () => [...mirror.values()], bring,
  open: pick, edit: openArt, doc: () => doc, view: () => view,
  card: (host, art) => card(host, art, 'Your drawing', 'Open in Draw', 'penEdit'), home,
};
if (document.body.dataset.page === 'draw') home();
const dc = $('#drawnCard'), s0 = UI.state(); if (dc && s0.art) { document.body.classList.add('drawn'); dc.hidden = false; G.MouldPen.card(dc, s0.art); }
})(window);
