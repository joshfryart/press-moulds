// Evolve screen: a place to wander through shapes. Grow (tap the best of 8), Glide (drag, the shape flows under the finger),
// Blend (cross two designs). Every step stays on a trail you can go back to and branch from; hearts keep the good ones.
// The engine is evolve.js, the clay pictures and the easy-to-press check are evoview.js, the design itself lives in ui.js.
(function () {
'use strict';
const EVO = window.MouldEvolve, VIEW = window.MouldEvoView, MIX = window.MouldMix, RND = window.MouldRandom, C = window.MouldCore;
const UI = () => window.MouldUI, KEY = 'mould.evo', MAXN = 150, MAXB = 700000;
const FIELDS = ['text', 'params', 'domain', 'layers', 'mix_zoom', 'rotate_deg', 'moves', 'baked', 'depth1', 'style', 'line_mm', 'amp_mm', 'fill_pct', 'mirror', 'off_x', 'off_y', 'top', 'ptype', 'ear'];
const copy = o => JSON.parse(JSON.stringify(o));
const take = st => { const o = {}; for (const k of FIELDS) if (st[k] !== undefined) o[k] = copy(st[k]); if (o.baked) delete o.baked.undo; if (!o.moves) o.moves = []; o.art = null; return o; };
const h = (tag, at, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; };
const icon = n => { const s = document.createElement('span'); s.className = 'xi'; s.innerHTML = `<svg class="ic"><use href="#i-${n}"/></svg>`; return s; };
const wait = () => new Promise(r => setTimeout(r, 0));

// ---------- what is kept between visits: the trail (a tree of steps), hearts, settings
let D = { nodes: {}, cur: null, liked: [], far: 35, keep: [], easy: true, steer: true, taste: null, mode: 'grow', n: 0 };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.nodes) { D = Object.assign(D, s); unpack(s.blobs || {}); } } catch (e) {}
if (!D.nodes[D.cur]) D.cur = null;
function unpack(blobs) { const put = st => { if (st && typeof st.baked === 'string') st.baked = blobs[st.baked] || null; }; Object.values(D.nodes).forEach(n => put(n.st)); D.liked.forEach(l => put(l.st)); delete D.blobs; }
let saveT = 0;
function pack() {      // big fixed line sets (baked, traced) are stored once
  const blobs = {}, put = o => { const b = o.st.baked; if (!b) return o; const id = b.id || 'b' + b.lines.length; blobs[id] = b; return Object.assign({}, o, { st: Object.assign({}, o.st, { baked: id }) }); };
  const nodes = {}; for (const [k, n] of Object.entries(D.nodes)) nodes[k] = put(n);
  return JSON.stringify(Object.assign({}, D, { nodes, liked: D.liked.map(put), blobs }));
}
function store() { clearTimeout(saveT); saveT = setTimeout(storeNow, 250); }
function storeNow() {
  clearTimeout(saveT); prune(MAXN); let s = pack();
  for (let k = 0; s.length > MAXB && k < 12; k++) { prune(Math.floor(Object.keys(D.nodes).length * 0.7)); s = pack(); }
  try { if (s.length <= MAXB * 2) localStorage.setItem(KEY, s); } catch (e) { try { prune(25); localStorage.setItem(KEY, pack()); } catch (e2) {} }
}
const kidsOf = id => Object.values(D.nodes).filter(n => n.p === id).sort((a, b) => a.t - b.t);
const pathTo = id => { const o = []; for (let n = D.nodes[id]; n; n = D.nodes[n.p]) o.unshift(n); return o; };
function prune(max) {     // oldest tips go first; the way to where you are always stays
  const safe = new Set(pathTo(D.cur).map(n => n.id)); let ids = Object.keys(D.nodes);
  while (ids.length > max) {
    const par = new Set(ids.map(i => D.nodes[i].p)), tip = ids.filter(i => !par.has(i) && !safe.has(i)).sort((a, b) => D.nodes[a].t - D.nodes[b].t)[0];
    if (tip) delete D.nodes[tip];
    else { const p = pathTo(D.cur); if (p.length < 3) break; delete D.nodes[p[0].id]; p[1].p = null; safe.delete(p[0].id); }
    ids = Object.keys(D.nodes);
  }
}
const cur = () => D.nodes[D.cur];
function addNode(st, note, p, extra) { const id = 's' + (++D.n).toString(36); D.nodes[id] = Object.assign({ id, p: p || null, st: take(st), note: note || '', t: D.n }, extra || {}); D.cur = id; store(); return D.nodes[id]; }

// ---------- pictures
const cache = new Map();
const keyOf = st => EVO.keyOf(st) + '|' + [st.top, st.ptype, st.fill_pct, st.mirror, st.off_x, st.off_y, st.amp_mm, st.depth1].join();
function pic(st, px) {       // cached canvas of a design
  const k = px + '|' + keyOf(st); let c = cache.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = px; try { VIEW.draw(c, st, { look: 'clay' }); } catch (e) {} cache.set(k, c); if (cache.size > 260) cache.delete(cache.keys().next().value); }
  return c;
}
function put(cv, st, px) { cv.width = cv.height = px; cv.getContext('2d').drawImage(pic(st, px), 0, 0); }
const lazy = []; let lazyOn = false;      // small pictures fill in one by one so the screen never waits
function later(cv, st, px) { if (cache.has(px + '|' + keyOf(st))) { put(cv, st, px); return; } lazy.push([cv, st, px]); if (!lazyOn) { lazyOn = true; setTimeout(drain, 30); } }
function drain() { const t0 = performance.now(); while (lazy.length && performance.now() - t0 < 14) { const [cv, st, px] = lazy.shift(); if (cv.isConnected) put(cv, st, px); } if (lazy.length) setTimeout(drain, 16); else lazyOn = false; }
const judge = { pic: st => { try { return VIEW.mini(st, 72); } catch (e) { return null; } }, diff: (a, b) => VIEW.diff(a, b), press: p => VIEW.press(p) };
const ears = () => { try { return window.V5B.earShapes().filter(e => !e.soon).map(e => e.name); } catch (e) { return []; } };
function ctx(far) {
  const c = cur(), p = c && D.nodes[c.p];
  return { far, keep: D.keep, rnd: Math.random, judge, taste: D.steer ? D.taste : null, liked: D.steer ? D.liked.map(l => l.st) : [], easy: D.easy, ears: ears(), randomFormula: RND.randomFormula, tick: wait,
    last: D.steer && p && c.ops ? { from: p.st, to: c.st, ops: c.ops } : null };
}
const FAR = [[8, 'Tiny'], [30, 'Small'], [55, 'Medium'], [80, 'Big'], [101, 'Wild']], farName = v => FAR.find(f => v < f[0])[1];
const FARSAY = { Tiny: 'polish the same shape', Small: 'close relatives', Medium: 'new twists on it', Big: 'far cousins', Wild: 'anything can happen' };

// ---------- the screen
let R = null, el = {}, run = 0, kids = [], mate = null, glide = null;
function open() {
  const st = UI().state();
  if (st.art) { UI().toast('Drawings can\'t evolve yet. Start from a formula, a mix or a photo trace'); return; }
  if (!st.baked) try { C.parse(st.text); } catch (e) { UI().toast('Fix the formula first'); return; }
  const now = take(st), same = Object.values(D.nodes).find(n => keyOf(n.st) === keyOf(now));
  if (same) D.cur = same.id; else addNode(now, 'start', null);
  build(); setMode(D.mode === 'blend' ? 'grow' : D.mode);
}
function close() { if (!R) return; run++; stopDrift(); storeNow(); R.remove(); R = null; document.body.classList.remove('xopen'); }
function build() {
  if (R) R.remove(); el = {};
  R = h('div', { class: 'xp', id: 'explore' },
    h('div', { class: 'xhead' },
      h('button', { class: 'icon', id: 'xClose', 'aria-label': 'Close Evolve', onclick: close }, icon('back')),
      h('div', { class: 'xt' }, h('b', {}, 'Evolve'), el.where = h('small', {})),
      h('button', { class: 'chip', id: 'xHearts', onclick: heartsSheet }, icon('heart'), el.hn = h('span', {}, '0')),
      h('button', { class: 'chip on', id: 'xUse', onclick: use }, icon('check'), 'Use')),
    h('div', { class: 'seg xseg', role: 'tablist' }, [['grow', 'Grow'], ['glide', 'Glide'], ['blend', 'Blend']].map(([k, n]) => h('button', { 'data-m': k, role: 'tab', onclick: () => setMode(k) }, n))),
    el.stage = h('div', { class: 'xstage' }),
    el.info = h('div', { class: 'xinfo' }),
    el.far = h('div', { class: 'xfar' }),
    el.acts = h('div', { class: 'xacts' }),
    h('div', { class: 'xtrailbox' }, el.trail = h('div', { class: 'xtrail', id: 'xTrail' }), h('button', { class: 'xall', id: 'xTree', onclick: treeSheet, 'aria-label': 'Show the whole trail' }, icon('tree'), 'All')));
  document.body.append(R); document.body.classList.add('xopen');
}
function setMode(m) {
  D.mode = m; store(); run++; stopDrift(); lazy.length = 0;
  R.querySelectorAll('.xseg button').forEach(b => { b.classList.toggle('on', b.dataset.m === m); b.setAttribute('aria-selected', b.dataset.m === m); });
  farUI(); trail(); head();
  if (m === 'grow') growUI(); else if (m === 'glide') glideUI(); else blendUI();
}
function head() { const c = cur(); el.where.textContent = `step ${pathTo(D.cur).length}, ${Object.keys(D.nodes).length} on the trail`; el.hn.textContent = D.liked.length; }
function info(txt, st) {
  const on = liked(st || cur().st);
  el.info.replaceChildren(h('span', { class: 'xnote' }, txt), h('button', { class: 'xheart' + (on ? ' on' : ''), id: 'xHeart', 'aria-label': on ? 'Remove heart' : 'Heart this one', onclick: () => { heart(cur().st); info(txt); trail(); } }, icon('heart')));
}
const liked = st => { const k = keyOf(st); return D.liked.find(l => keyOf(l.st) === k); };
function heart(st, note) {
  const o = liked(st); if (o) D.liked = D.liked.filter(l => l !== o); else { D.liked.unshift({ id: 'h' + (++D.n).toString(36), st: take(st), note: note || '' }); if (D.liked.length > 60) D.liked.pop(); }
  head(); store(); UI().toast(o ? 'Heart removed' : D.steer ? 'Hearted. New shapes lean this way sometimes' : 'Hearted');
}
function farUI() {
  const glideM = D.mode === 'glide';
  if (D.mode === 'blend') { el.far.replaceChildren(); return; }
  const nm = h('b', {}, farName(D.far)), say = h('small', {}, FARSAY[farName(D.far)]);
  const rg = h('input', { type: 'range', min: 0, max: 100, step: 1, id: 'xFar', 'aria-label': 'How far to go' }); rg.value = D.far;
  rg.oninput = () => { D.far = +rg.value; nm.textContent = farName(D.far); say.textContent = glideM ? '' : FARSAY[farName(D.far)]; };
  rg.onchange = () => { store(); if (D.mode === 'grow') grow(); else newGlide(); };
  if (glideM) say.textContent = '';
  el.far.replaceChildren(h('div', { class: 'xfl' }, h('span', {}, glideM ? 'How much a drag changes' : 'How far to go'), h('span', {}, nm, ' ', say)), rg);
}
const act = (id, ic, name, fn, on) => h('button', { class: 'chip' + (on ? ' on' : ''), id, onclick: fn }, ic ? icon(ic) : null, name);
const keepAct = () => { const n = D.keep.length; return act('xKeep', 'lock', n ? 'Keep ' + n : 'Keep', keepSheet, n > 0); };

// ---------- trail strip: the way here, then the last way onward from here
function trail() {
  const c = cur(); if (!c) return; const line = pathTo(D.cur); let n = c, k; while ((k = kidsOf(n.id)).length) { n = k[k.length - 1]; line.push(n); }
  el.trail.replaceChildren(...line.map(n => { const cv = h('canvas', {}), nk = kidsOf(n.p).length;
    const b = h('button', { class: 'xt1' + (n.id === D.cur ? ' on' : '') + (n.t > c.t && line.indexOf(n) > line.indexOf(c) ? ' next' : ''), 'aria-label': n.note || 'step', onclick: () => go(n.id) }, cv, liked(n.st) ? h('i', { class: 'xh' }, icon('heart')) : null, n.p && nk > 1 ? h('i', { class: 'xb' }, nk) : null);
    later(cv, n.st, 96); return b; }));
  const on = el.trail.querySelector('.on'); if (on) el.trail.scrollLeft = on.offsetLeft - el.trail.clientWidth / 2 + 28;
  head();
}
function go(id) { if (!D.nodes[id]) return; D.cur = id; store(); setMode(D.mode); }

// ---------- Grow: where you are in the middle, 8 new ones around it
const RING = [0, 1, 2, 5, 8, 7, 6, 3];
function tileGrid(mid) {
  const g = h('div', { class: 'xgrid' }), t = [];
  for (let i = 0; i < 9; i++) { const b = h('button', { class: 'xtile wait' + (mid && i === 4 ? ' mid' : ''), 'data-i': i }, h('canvas', {}), h('small', {})); t.push(b); g.append(b); }
  return { g, t };
}
let tiles = null;
const tpx = () => Math.min(360, Math.round((R.clientWidth / 3) * Math.min(2.6, devicePixelRatio || 1)));
function growUI() {
  el.acts.replaceChildren(act('xMore', 'spark', '8 more', () => grow()), keepAct(), act('xJump', 'dice', 'New start', () => grow(true)));
  grow();
}
function fill(t, st, note) { t.classList.remove('wait'); put(t.firstChild, st, tpx()); t.lastChild.textContent = note || ''; }
async function grow(fresh) {
  const me = ++run, alive = () => me === run && R, c = cur(); kids = [];
  const { g, t } = tileGrid(true); tiles = t; el.stage.replaceChildren(g);
  fill(t[4], c.st, 'you are here'); t[4].onclick = () => peek(c.st, c.note, null);
  info(c.note === 'start' || !c.note ? 'Tap the one you like. 8 new ones grow from it.' : c.note);
  await wait(); if (!alive()) return;
  const onKid = (i, k) => { if (!alive()) return; const b = t[RING[i]]; if (!b) return; kids[i] = k; fill(b, k.st, k.how === 'toward' ? '♥ ' + k.note : k.note); press(b, () => pick(k, fresh), () => peek(k.st, k.note, () => pick(k, fresh))); };
  if (fresh) await starts(onKid, alive);
  else await EVO.brood(c.st, ctx(D.far / 100), 8, onKid, alive);
  if (!alive()) return;
  t.forEach(b => { if (b.classList.contains('wait')) { b.classList.remove('wait'); b.disabled = true; } });
  if (!kids.some(Boolean)) info('Nothing left to change. Unlock something in Keep, or go further.');
}
async function starts(onKid, alive) {      // 8 fresh designs that have nothing to do with this one
  const pics = []; let i = 0;
  for (let k = 0; i < 8 && k < 90 && alive(); k++) {
    await wait(); let r; try { r = RND.randomFormula(); const sp = C.parse(r.text), st = Object.assign(take(cur().st), { text: r.text, params: r.params || {}, domain: r.domain ? { [sp.kind]: r.domain } : {}, layers: [], moves: [], baked: null, mix_zoom: 100, rotate_deg: 0 });
      const p = judge.pic(st); if (!p || (D.easy && k < 70 && !judge.press(p).ok) || pics.some(q => judge.diff(p, q) < 0.35)) continue;
      pics.push(p); onKid(i++, { st, note: 'new start', ops: [], how: 'new' }); } catch (e) {}
  }
}
function press(b, tap, hold) {       // tap or press and hold
  let t = 0, held = false; b.onpointerdown = () => { held = false; clearTimeout(t); t = setTimeout(() => { held = true; if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {} hold(); }, 420); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => clearTimeout(t); b.oncontextmenu = e => e.preventDefault(); b.onclick = () => { if (held) { held = false; return; } tap(); };
}
function pick(k, fresh) {
  if (D.steer && !fresh && k.ops && k.ops.length) D.taste = EVO.learn(D.taste, kids.filter(Boolean), k);
  addNode(k.st, k.note, D.cur, k.ops && k.ops.length ? { ops: k.ops } : null); trail(); grow();
}

// ---------- Glide: one big picture, a drag flows it in two directions. Letting go keeps the place as a step
let gs = null;
function glideUI() {
  const cv = h('canvas', { class: 'xbig', id: 'xBig' }), lab = h('div', { class: 'xlab' }), dot = h('i', { class: 'xdot' });
  el.stage.replaceChildren(h('div', { class: 'xpad' }, cv, lab, dot));
  el.acts.replaceChildren(act('xDrift', 'play', 'Drift', drift), act('xTurn', 'spark', 'New ways', () => { newGlide(); UI().toast('Dragging now changes other things'); }), keepAct());
  gs = { cv, lab, dot, u: 0, v: 0, px: 240, raf: 0, node: null }; newGlide();
  let last = null;
  cv.onpointerdown = e => { stopDrift(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} last = [e.clientX, e.clientY]; };
  cv.onpointermove = e => { if (!last) return; const w = cv.clientWidth * 0.62; move((e.clientX - last[0]) / w, -(e.clientY - last[1]) / w); last = [e.clientX, e.clientY]; };
  cv.onpointerup = cv.onpointercancel = () => { if (!last) return; last = null; rest(); };
}
function newGlide() {
  if (!gs) return; const c = cur(); gs.u = gs.v = 0; gs.node = null; gs.from = c.id;
  glide = EVO.glide(c.st, ctx(Math.max(0.04, D.far / 100))); gs.st = c.st;
  gs.lab.replaceChildren(h('span', { class: 'lx' }, glide.labels[0] ? '← ' + glide.labels[0] + ' →' : ''), h('span', { class: 'ly' }, glide.labels[1] ? '← ' + glide.labels[1] + ' →' : ''));
  info('Drag slowly. The shape flows under your finger.'); drawGlide(true);
}
function move(du, dv) {
  gs.u = Math.max(-1.4, Math.min(1.4, gs.u + du)); gs.v = Math.max(-1.4, Math.min(1.4, gs.v + dv));
  if (!gs.raf) gs.raf = requestAnimationFrame(() => { gs.raf = 0; if (R && D.mode === 'glide') drawGlide(false); });
}
function drawGlide(fine) {
  const st = gs.u || gs.v ? glide.at(gs.u, gs.v) : gs.st0 || cur().st, W = Math.round(gs.cv.clientWidth * Math.min(2.4, devicePixelRatio || 1)) || 480, px = fine ? Math.min(760, W) : gs.px; gs.now = st;
  const t0 = performance.now(), c = document.createElement('canvas'); c.width = c.height = px;
  try { if (!VIEW.draw(c, st, { look: 'clay', draft: !fine })) return; } catch (e) { return; }
  gs.cv.width = gs.cv.height = W; const g = gs.cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, W);
  if (!fine) { const ms = performance.now() - t0; gs.px = Math.max(130, Math.min(420, Math.round(gs.px * (ms > 34 ? 0.85 : ms < 16 ? 1.08 : 1)))); }
  gs.dot.style.left = 50 + gs.u * 32 + '%'; gs.dot.style.top = 50 - gs.v * 32 + '%';
}
function rest() {        // finger up: this place becomes (or updates) one step on the trail
  if (!gs || !gs.now || !(gs.u || gs.v)) return; const note = 'glide' + (glide.labels[0] ? ': ' + [Math.abs(gs.u) > 0.08 && glide.labels[0], Math.abs(gs.v) > 0.08 && glide.labels[1]].filter(Boolean).join(', ') : '');
  if (gs.node && D.nodes[gs.node] && D.cur === gs.node && !kidsOf(gs.node).length && !liked(D.nodes[gs.node].st)) { D.nodes[gs.node].st = take(gs.now); D.nodes[gs.node].note = note; store(); }
  else gs.node = addNode(gs.now, note, D.cur).id;
  if (Math.hypot(gs.u, gs.v) > 1.05) { newGlide(); } else drawGlide(true);
  trail(); const p = judge.pic(cur().st); info(p && !judge.press(p).ok ? note + '. Fine lines, may stick' : note);
}
let driftT = 0, dv = null;
function drift() {        // moves on its own, slowly turning; tap again to stop
  if (driftT) { stopDrift(); rest(); return; }
  const b = R.querySelector('#xDrift'); if (b) { b.classList.add('on'); b.replaceChildren(icon('pause'), 'Stop'); }
  let a = Math.random() * 6.28, t0 = performance.now();
  const step = () => { if (!R || D.mode !== 'glide') { driftT = 0; return; } const t = performance.now(), dt = Math.min(0.12, (t - t0) / 1000); t0 = t; a += (Math.random() - 0.5) * 1.6 * dt;
    move(Math.cos(a) * 0.16 * dt, Math.sin(a) * 0.16 * dt); if (Math.hypot(gs.u, gs.v) > 1.02) { rest(); } driftT = setTimeout(step, 40); };
  driftT = setTimeout(step, 10);
}
function stopDrift() { if (!driftT) return; clearTimeout(driftT); driftT = 0; const b = R && R.querySelector('#xDrift'); if (b) { b.classList.remove('on'); b.replaceChildren(icon('play'), 'Drift'); } }

// ---------- Blend: this design in one corner, another in the far corner, 7 in between
function blendUI() {
  el.acts.replaceChildren(act('xMate', 'moulds', mate ? 'Other design' : 'Pick a design', mateSheet), act('xSwap', 'spark', 'Try again', () => mate && blendGo()));
  if (mate) blendGo(); else { el.stage.replaceChildren(h('div', { class: 'xempty' }, h('p', {}, 'Cross this design with another one: a heart, an old step, one of your moulds, or a surprise.'), h('button', { class: 'big', id: 'xPickMate', onclick: mateSheet }, 'Pick a design to blend with'))); info('Blend takes two designs.'); }
}
async function blendGo() {
  const me = ++run, alive = () => me === run && R, c = cur(); kids = []; const { g, t } = tileGrid(false); el.stage.replaceChildren(g);
  fill(t[0], c.st, 'this one'); t[0].classList.add('mid'); fill(t[8], mate.st, mate.note || 'the other'); t[8].classList.add('mid'); t[0].onclick = () => peek(c.st, 'this one', null); t[8].onclick = mateSheet;
  info('Top left is this one, bottom right the other. Tap a mix you like.'); await wait(); if (!alive()) return;
  await EVO.blend(c.st, mate.st, ctx(0.5), 7, (i, k) => { if (!alive()) return; const b = t[i + 1]; if (!b || i > 6) return; kids[i] = k; fill(b, k.st, k.note);
    const goTo = () => { addNode(k.st, 'blend: ' + k.note, D.cur); setMode('grow'); }; press(b, goTo, () => peek(k.st, k.note, goTo)); }, alive);
  if (alive()) t.forEach(b => { if (b.classList.contains('wait')) { b.classList.remove('wait'); b.disabled = true; } });
}
function mateSheet() {
  const L = [], c = cur(); D.liked.forEach(l => L.push(['Hearts', l.st, l.note || 'heart']));
  Object.values(D.nodes).filter(n => n.id !== D.cur).sort((a, b) => b.t - a.t).slice(0, 12).forEach(n => L.push(['From the trail', n.st, n.note || 'step']));
  const db = window.MouldLib && window.MouldLib.db();
  if (db) for (const m of db.moulds) { const st = Object.assign({}, UI().DEF || {}, m.state || {}, { text: m.text || (m.state || {}).text }); if (!st.text && !st.baked || st.art) continue; if (!st.baked) try { C.parse(st.text); } catch (e) { continue; } for (const k of ['top', 'ptype', 'ear']) st[k] = c.st[k]; L.push(['Your moulds', take(st), m.name]); }
  sheet('Blend with', b => {
    b.append(h('button', { class: 'big alt', id: 'xSurprise', onclick: async () => { shut(); info('Finding a surprise…'); await starts1(); } }, icon('dice'), 'Surprise me'));
    let grp = '', grid; for (const [g, st, name] of L) { if (g !== grp) { grp = g; b.append(h('h3', {}, g)); b.append(grid = h('div', { class: 'xpick' })); }
      const cv = h('canvas', {}); grid.append(h('button', { onclick: () => { mate = { st, note: name }; shut(); setMode('blend'); } }, cv, h('small', {}, name))); lazyIn(cv, st, 110); }
  });
}
async function starts1() { let got = null; const me = run; await starts((i, k) => { if (!got) got = k; }, () => me === run && !got && R); if (got) { mate = { st: got.st, note: 'surprise' }; setMode('blend'); } }

// ---------- sheets: bigger look, hearts, keep, whole trail
let SH = null, seen = null;
function lazyIn(cv, st, px) { if (!seen) seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); later(e.target, e.target._st, e.target._px); } }), { rootMargin: '200px' }); cv._st = st; cv._px = px; seen.observe(cv); }
function sheet(title, fillIn) {
  shut(); const b = h('div', { class: 'xbody' });
  SH = h('div', { class: 'xsheet', onclick: e => { if (e.target === SH) shut(); } }, h('div', { class: 'xcard', role: 'dialog', 'aria-label': title }, h('div', { class: 'xsh' }, h('h2', {}, title), h('button', { class: 'chip', id: 'xDone', onclick: shut }, 'Done')), b));
  R.append(SH); fillIn(b); return b;
}
function shut() { if (SH) { SH.remove(); SH = null; } }
function peek(st, note, goTo) {
  sheet(note || 'This design', b => {
    const cv = h('canvas', { class: 'xpeek' }); b.append(cv); put(cv, st, Math.min(760, Math.round(R.clientWidth * 0.8 * Math.min(2.4, devicePixelRatio || 1))));
    const p = judge.pic(st), pr = p ? judge.press(p) : { ok: false };
    b.append(h('p', { class: 'hint' }, pr.ok ? 'Looks easy to press.' : 'Has thin lines or tight gaps. It may stick or miss detail in clay.'));
    const like = act('xPeekHeart', 'heart', liked(st) ? 'Hearted' : 'Heart', () => { heart(st, note); like.replaceChildren(icon('heart'), liked(st) ? 'Hearted' : 'Heart'); like.classList.toggle('on', !!liked(st)); trail(); }, liked(st));
    b.append(h('div', { class: 'btns' }, goTo ? h('button', { class: 'big', id: 'xGo', onclick: () => { shut(); goTo(); } }, 'Go this way') : null, like, act('xPeekBlend', 'spark', 'Blend with…', () => { shut(); if (goTo) { mate = { st, note }; setMode('blend'); } else { setMode('blend'); mateSheet(); } })));
  });
}
function heartsSheet() {
  sheet('Hearts', b => {
    if (!D.liked.length) { b.append(h('p', { class: 'hint' }, 'Nothing here yet. Tap the heart under the shapes, or hold a shape and heart it.')); return; }
    const g = h('div', { class: 'xpick' }); b.append(g);
    for (const l of D.liked) { const cv = h('canvas', {}); g.append(h('button', { onclick: () => peek(l.st, l.note || 'Heart', () => { const n = Object.values(D.nodes).find(n => keyOf(n.st) === keyOf(l.st)); if (n) go(n.id); else { addNode(l.st, l.note || 'from hearts', D.cur); setMode('grow'); } }) }, cv, h('small', {}, l.note || ''))); lazyIn(cv, l.st, 180); }
  });
}
function keepSheet() {
  sheet('Keep these the same', b => {
    b.append(h('p', { class: 'hint' }, 'What you turn on stays as it is. Everything else may change.'));
    const ear = cur().st.ptype === 'ear6';
    for (const g of EVO.GROUPS) if (g.k !== 'outline' || ear) b.append(tog(g.name, g.hint, D.keep.includes(g.k), v => { D.keep = D.keep.filter(k => k !== g.k); if (v) D.keep.push(g.k); }, 'xk-' + g.k));
    b.append(h('h3', {}, 'New shapes'), tog('Easy to press', 'skip thin lines and tight gaps', D.easy, v => { D.easy = v; }, 'xEasy'), tog('Follow my taste', 'lean toward what you pick and heart', D.steer, v => { D.steer = v; }, 'xSteer'));
    if (D.taste) b.append(h('button', { class: 'chip', onclick: e => { D.taste = null; store(); e.target.remove(); UI().toast('Starting fresh on your taste'); } }, 'Forget my taste'));
  });
  const old = JSON.stringify([D.keep, D.easy, D.steer]), s0 = SH, w = setInterval(() => { if (SH === s0) return; clearInterval(w); if (R && old !== JSON.stringify([D.keep, D.easy, D.steer])) { store(); setMode(D.mode); } }, 120);
}
function tog(name, sub, on, set, id) { const c = h('input', { type: 'checkbox', id }); c.checked = on; c.onchange = () => set(c.checked); return h('label', { class: 'tog' }, h('span', {}, name, h('small', {}, sub)), h('span', { class: 'sw' }, c, h('i', {}))); }
function treeSheet() {           // every step as a tree: down = later, side = another way
  sheet('Your trail', b => {
    b.append(h('p', { class: 'hint' }, 'Every step you took. Tap one to go back there and grow a new branch.'));
    const X = {}, Y = {}; let row = 0; const roots = Object.values(D.nodes).filter(n => !D.nodes[n.p]).sort((a, c) => a.t - c.t), S = 66;
    const lay = (n, d) => { const st = [[n, d]]; while (st.length) { const [m, dd] = st.pop(); X[m.id] = dd; const ks = kidsOf(m.id); if (!ks.length) Y[m.id] = row++; else for (let i = ks.length - 1; i >= 0; i--) st.push([ks[i], dd + 1]); } };
    roots.forEach(r => lay(r, 0)); for (const n of Object.values(D.nodes).sort((a, c) => X[c.id] - X[a.id])) if (Y[n.id] === undefined) { const ks = kidsOf(n.id); Y[n.id] = Y[ks[0].id]; }
    const w = (Math.max(...Object.values(X)) + 1) * S, H = row * S, NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', w); svg.setAttribute('height', H);
    for (const n of Object.values(D.nodes)) if (D.nodes[n.p]) { const p = document.createElementNS(NS, 'path'), x0 = X[n.p] * S + 30, y0 = Y[n.p] * S + 30, x1 = X[n.id] * S + 30, y1 = Y[n.id] * S + 30; p.setAttribute('d', `M${x0} ${y0}V${y1 - (y1 > y0 ? 10 : 0)}Q${x0} ${y1} ${x0 + (y1 > y0 ? 10 : 0)} ${y1}H${x1}`); svg.append(p); }
    const map = h('div', { class: 'xmap', style: `width:${w}px;height:${H}px` }, svg), box = h('div', { class: 'xmapbox' }, map); b.append(box);
    for (const n of Object.values(D.nodes)) { const cv = h('canvas', {}); map.append(h('button', { class: 'xt1' + (n.id === D.cur ? ' on' : ''), style: `left:${X[n.id] * S}px;top:${Y[n.id] * S}px`, 'aria-label': n.note, onclick: () => { shut(); go(n.id); } }, cv, liked(n.st) ? h('i', { class: 'xh' }, icon('heart')) : null)); lazyIn(cv, n.st, 96); }
    const c = map.querySelector('.on'); if (c) { box.scrollLeft = c.offsetLeft - 150; box.scrollTop = c.offsetTop - 160; }
    b.append(h('button', { class: 'chip', id: 'xClear', onclick: () => { const st = cur().st; D.nodes = {}; addNode(st, 'start', null); shut(); setMode(D.mode); UI().toast('Trail cleared. Hearts stay'); } }, 'Clear the trail'));
  });
}
function use() { const st = cur().st; close(); UI().useDesign(copy(st)); UI().toast('This is your design now. Save it on Finish. Undo brings the old one back'); }

const go1 = document.querySelector('#fromEvolve'); if (go1) go1.onclick = open;
window.MouldExplore = { open, close, back: () => { if (!R) return false; if (SH) shut(); else close(); return true; }, data: () => D, peekState: () => cur() && cur().st };
})();
