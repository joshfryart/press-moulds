// Evolve screen: a place to wander through shapes. Grow (tap the best of 8), Glide (drag, the shape flows under the finger),
// Blend (cross two designs). Every step stays on a trail you can go back to and branch from; hearts keep the good ones.
// A drawing works the same way: evoart.js bends the picture itself, and it becomes a plain drawing again when you keep it.
// The engine is evolve.js, the clay pictures and the easy-to-press check are evoview.js, the design itself lives in ui.js.
(function () {
'use strict';
const EVO = window.MouldEvolve, VIEW = window.MouldEvoView, MAP = window.MouldEvoMap, ART = window.MouldEvoArt, MOVES = window.MouldMoves, MIX = window.MouldMix, RND = window.MouldRandom, C = window.MouldCore;
const UI = () => window.MouldUI, KEY = 'mould.evo', KEYH = 'mould.evo.hearts', MAXN = 150, MAXB = 700000;
const FIELDS = ['text', 'params', 'domain', 'layers', 'mix_zoom', 'rotate_deg', 'moves', 'baked', 'depth1', 'style', 'line_mm', 'amp_mm', 'fill_pct', 'mirror', 'off_x', 'off_y', 'top', 'ptype', 'ear'];
const copy = o => JSON.parse(JSON.stringify(o));
const take = st => { const o = {}; for (const k of FIELDS) if (st[k] !== undefined) o[k] = copy(st[k]); if (o.baked) delete o.baked.undo; if (!o.moves) o.moves = []; o.art = st.art || null; o.fx = st.art ? copy(st.fx || {}) : null; return o; };
const h = (tag, at, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; };
const icon = n => { const s = document.createElement('span'); s.className = 'xi'; s.innerHTML = `<svg class="ic"><use href="#i-${n}"/></svg>`; return s; };
const wait = () => new Promise(r => setTimeout(r, 0));

// ---------- what is kept between visits: the trail (a tree of steps), hearts, settings
let D = { nodes: {}, cur: null, liked: [], far: 35, keep: [], easy: true, steer: true, taste: null, mode: 'grow', n: 0 };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.nodes) { D = Object.assign(D, s); unpack(s.blobs || {}, Object.values(D.nodes)); } } catch (e) {}
try { const s = JSON.parse(localStorage.getItem(KEYH) || 'null'); if (s && s.liked) { D.liked = s.liked; unpack(s.blobs || {}, D.liked); } } catch (e) {}
if (!D.nodes[D.cur]) D.cur = null;
function artIn(st) { const m = (st.fx || {}).mix; return m ? [st, m.a, m.b] : [st]; }      // everywhere a state may hold a drawing
function unpack(blobs, list) { for (const o of list) if (o.st) { for (const q of artIn(o.st)) if (typeof q.art === 'string') q.art = blobs[q.art] || null; if (typeof o.st.baked === 'string') o.st.baked = blobs[o.st.baked] || null; if (Array.isArray(o.st.layers)) o.st.layers = o.st.layers.map(l => l && typeof l.lines === 'string' ? (blobs[l.lines] ? Object.assign({}, l, { lines: blobs[l.lines] }) : null) : l).filter(Boolean); } delete D.blobs; }
const blobId = L => { let a = 0, b = 0; for (const l of L) for (const q of l) { a = (a * 31 + Math.round(q[0] * 1e5)) % 1e9; b = (b * 37 + Math.round(q[1] * 1e5)) % 1e9; } return 'l' + L.length + '_' + a + '_' + b; };
let saveT = 0, warned = false;
function lift(list, blobs) {      // big fixed line sets (baked, traced) are stored once
  return list.map(o => {
    if (o.st.art) { const put = q => { if (!q.art) return q; const id = ART.artId(q.art); blobs[id] = q.art; return Object.assign({}, q, { art: id }); }, m = (o.st.fx || {}).mix, st = put(o.st); if (m) st.fx = Object.assign({}, st.fx, { mix: Object.assign({}, m, { a: put(m.a), b: put(m.b) }) }); return Object.assign({}, o, { st }); }
    const b = o.st.baked, ly = o.st.layers || [], big = l => l && Array.isArray(l.lines) && l.lines.length && Array.isArray(l.lines[0]); if (!b && !ly.some(big)) return o; const st = Object.assign({}, o.st);
    if (b) { st.baked = b.id || 'b' + b.lines.length; blobs[st.baked] = b; } if (ly.some(big)) st.layers = ly.map(l => { if (!big(l)) return l; const id = blobId(l.lines); blobs[id] = l.lines; return Object.assign({}, l, { lines: id }); });
    return Object.assign({}, o, { st });
  });
}
let full = false; const heartStr = L => { const blobs = {}, liked = lift(L, blobs); return JSON.stringify({ liked, blobs }); };
function pack() { const blobs = {}, nodes = {}; for (const n of lift(Object.values(D.nodes), blobs)) nodes[n.id] = n; const s = JSON.stringify(Object.assign({}, D, { nodes, liked: [], blobs })), sets = Object.keys(blobs).length, big = sets ? JSON.stringify(blobs).length : 0; full = s.length - big > MAXB || (sets > 1 && big > 6e5); return s; }
function store() { clearTimeout(saveT); saveT = setTimeout(storeNow, 250); }
function storeNow() {
  clearTimeout(saveT); let ok = true;
  try { localStorage.setItem(KEYH, heartStr(D.liked)); } catch (e) { ok = false; }
  prune(MAXN); let s = pack(); for (let k = 0; full && k < 12; k++) { prune(Math.floor(Object.keys(D.nodes).length * 0.7)); s = pack(); }
  try { localStorage.setItem(KEY, s); } catch (e) { try { prune(20); localStorage.setItem(KEY, pack()); } catch (e2) { ok = false; } }
  if (!ok && !warned) { warned = true; UI().toast('Phone storage for the app is full. Hearts and trail may not be kept'); }
}
const kidsOf = id => Object.values(D.nodes).filter(n => n.p === id).sort((a, b) => a.t - b.t);
const pathTo = id => { const o = []; for (let n = D.nodes[id]; n; n = D.nodes[n.p]) o.unshift(n); return o; };
function prune(max) {     // glide steps and the oldest tips go first, hearted ones last; the way to where you are always stays
  const safe = new Set(pathTo(D.cur).map(n => n.id)); let ids = Object.keys(D.nodes); const hk = new Set(D.liked.map(l => keyOf(l.st))), rank = i => D.nodes[i].t + (hk.has(keyOf(D.nodes[i].st)) ? 2e6 : /^glide/.test(D.nodes[i].note) ? 0 : 1e6);
  while (ids.length > max) {
    const par = new Set(ids.map(i => D.nodes[i].p)), tip = ids.filter(i => !par.has(i) && !safe.has(i)).sort((a, b) => rank(a) - rank(b))[0];
    if (tip) delete D.nodes[tip];
    else { const p = pathTo(D.cur); if (p.length < 3) break; delete D.nodes[p[0].id]; p[1].p = null; safe.delete(p[0].id); }
    ids = Object.keys(D.nodes);
  }
}
const cur = () => D.nodes[D.cur];
function addNode(st, note, p, extra) { const id = 's' + (++D.n).toString(36); D.nodes[id] = Object.assign({ id, p: p || null, st: take(st), note: note || '', t: D.n }, extra || {}); D.cur = id; store(); return D.nodes[id]; }

// ---------- pictures
const cache = new Map(); let cachePx = 0;      // up to about 40 MB of pictures
const keyOf = st => EVO.keyOf(st) + '|' + [st.top, st.ptype, st.fill_pct, st.mirror, st.off_x, st.off_y, st.amp_mm, st.depth1].join();
function pic(st, px) {       // cached canvas of a design
  const k = px + '|' + keyOf(st); let c = cache.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = px; try { VIEW.draw(c, st, { look: 'clay' }); } catch (e) {} if (px > 400) return c; cache.set(k, c); cachePx += px * px; while (cachePx > 1e7) { const o = cache.keys().next().value; cachePx -= cache.get(o).width ** 2; cache.delete(o); } }
  else { cache.delete(k); cache.set(k, c); }
  return c;
}
function put(cv, st, px) { cv.width = cv.height = px; cv.getContext('2d').drawImage(pic(st, px), 0, 0); }
const lazy = []; let lazyOn = false;      // small pictures fill in one by one so the screen never waits
function later(cv, st, px) { if (cache.has(px + '|' + keyOf(st))) { put(cv, st, px); return; } lazy.push([cv, st, px]); if (!lazyOn) { lazyOn = true; setTimeout(drain, 30); } }
function drain() { const t0 = performance.now(); while (lazy.length && performance.now() - t0 < 14) { const [cv, st, px] = lazy.shift(); if (cv.isConnected) put(cv, st, px); } if (lazy.length) setTimeout(drain, 16); else lazyOn = false; }
const judge = { pic: st => { try { return VIEW.mini(st, 72); } catch (e) { return null; } }, diff: (a, b) => VIEW.diff(a, b), press: p => VIEW.press(p), grace: p => VIEW.grace(p) };
const hard = st => { const p = judge.pic(st); return !p || !judge.press(p).ok; };
const ears = () => { try { return window.V5B.earShapes().filter(e => !e.soon).map(e => e.name); } catch (e) { return []; } };
function ctx(far) {
  const c = cur(), p = c && D.nodes[c.p];
  return { far, keep: D.keep, rnd: Math.random, judge, taste: D.steer ? D.taste : null, liked: D.steer ? D.liked.map(l => l.st) : [], easy: D.easy, ears: ears(), randomFormula: RND.randomFormula, tick: wait,
    lean: D.lean || null, last: D.steer && p && c.ops ? { from: p.st, to: c.st, ops: c.ops } : null };
}
const FAR = [[8, 'Tiny'], [30, 'Small'], [55, 'Medium'], [80, 'Big'], [101, 'Wild']], farName = v => FAR.find(f => v < f[0])[1];
const FARSAY = { Tiny: 'polish the same shape', Small: 'close relatives', Medium: 'fresh takes on it', Big: 'far cousins', Wild: 'anything can happen' };

// ---------- the screen
let R = null, el = {}, run = 0, kids = [], mate = null, glide = null;
function open() {
  const st = UI().state();
  if (ART.portrait(st)) { UI().toast('Portraits can\'t evolve, faces would bend. Drawings, formulas and traces can'); return; }
  if (!st.baked && !st.art) try { C.parse(st.text); } catch (e) { UI().toast('Fix the formula first'); return; }
  const now = take(ART.start(st)), same = Object.values(D.nodes).find(n => keyOf(n.st) === keyOf(now));
  if (D.src === keyOf(now) && cur()) {} else if (same) D.cur = same.id; else addNode(now, 'start', null);      // left without Use: carry on where you were
  D.src = keyOf(now); store();
  build(); setMode(D.mode === 'blend' || !el ? 'grow' : D.mode);
}
function close() { if (!R) return; settle(); run++; stopDrift(); storeNow(); R.remove(); R = null; document.body.classList.remove('xopen'); if (fresh1) { fresh1 = false; LIB().renderAll(); } }
function build() {
  if (R) R.remove(); el = {};
  R = h('div', { class: 'xp', id: 'explore' },
    h('div', { class: 'xhead' },
      h('button', { class: 'icon', id: 'xClose', 'aria-label': 'Close Evolve', onclick: close }, icon('back')),
      h('div', { class: 'xt' }, h('b', {}, 'Evolve'), el.where = h('small', {})),
      h('button', { class: 'chip', id: 'xHearts', onclick: heartsSheet }, icon('heart'), el.hn = h('span', {}, '0')),
      h('button', { class: 'chip on', id: 'xUse', onclick: use }, icon('check'), 'Use')),
    h('div', { class: 'seg xseg', role: 'tablist' }, [['grow', 'Grow'], ['map', 'Map'], ['glide', 'Glide'], ['tune', 'Tune'], ['blend', 'Blend']].map(([k, n]) => h('button', { 'data-m': k, role: 'tab', onclick: () => { settle(); setMode(k); } }, n))),
    el.stage = h('div', { class: 'xstage' }),
    el.info = h('div', { class: 'xinfo' }),
    el.far = h('div', { class: 'xfar' }),
    el.lean = h('div', { class: 'xlean', id: 'xLean' }),
    el.acts = h('div', { class: 'xacts' }),
    h('div', { class: 'xsaved', hidden: true }),
    h('div', { class: 'xtrailbox' }, el.trail = h('div', { class: 'xtrail', id: 'xTrail' }), h('button', { class: 'xall', id: 'xTree', onclick: treeSheet, 'aria-label': 'Show the whole trail' }, icon('tree'), 'All')));
  document.body.append(R); document.body.classList.add('xopen'); news = [];
}
function setMode(m) {
  D.mode = m; store(); run++; stopDrift(); lazy.length = 0;
  R.querySelectorAll('.xseg button').forEach(b => { b.classList.toggle('on', b.dataset.m === m); b.setAttribute('aria-selected', b.dataset.m === m); });
  farUI(); leanUI(); trail(); head();
  gs = null; mp = null; tn = null; R.dataset.m = m;
  ({ grow: growUI, map: mapUI, glide: glideUI, tune: tuneUI, blend: blendUI })[m]();
}
function head() { const c = cur(); el.where.textContent = `step ${pathTo(D.cur).length}, ${Object.keys(D.nodes).length} saved on the trail`; el.hn.textContent = D.liked.length; }
// what is on screen right now: may be a drag, a slider or a spot on the map that is not a step yet
const shown = () => (gs && gs.now && (gs.u || gs.v || glide.home) && !gs.kept ? gs.now : tn && tn.dirty ? tn.st : mp && mp.sel ? mp.sel.st : cur().st);
function settle() {      // makes it a step, so nothing you saw and used is lost
  if (!R) return; stopDrift();
  if (gs) { if (glide && glide.home && !gs.moved && !gs.kept) { gs.kept = true; addNode(gs.st, 'mirror slices', D.cur); } else rest(true); } else if (tn && tn.dirty) tuneKeep(); else if (mp && mp.sel) { mapKeep(); }
}
function info(txt) {
  const st = shown(), on = liked(st), h0 = !(mp && !mp.sel) && !(D.mode === 'grow' && sets[atSet] && sets[atSet].fresh) && hard(st);
  el.info.classList.toggle('nosel', !!(mp && !mp.sel));
  el.info.replaceChildren(h('span', { class: 'xnote' }, txt, h0 && !(mp && !mp.sel) && !(D.mode === 'blend' && !tn) ? h('button', { class: 'xhard', id: 'xEasier', onclick: easier }, 'Fine lines, may stick. Make it easier') : null), h('button', { class: 'xheart' + (on ? ' on' : ''), id: 'xHeart', 'aria-label': on ? 'Remove heart' : 'Heart this one', onclick: () => { heart(shown(), mp && mp.sel ? mp.sel.name.toLowerCase() : tn && tn.dirty ? tn.name : cur().note); info(txt); trail(); if (mp) mp.dirty = true; } }, icon('heart')), D.mode === 'grow' || D.mode === 'blend' && !tn ? '' : saveBtn('xsave', shown, famNow, true));
}
async function easier() {      // a close relative with thicker, wider spaced lines
  settle(); const from = D.cur, st = cur().st, c = ctx(0.3); c.keep = ['form', 'sym', 'flow', 'line', 'outline']; c.easy = true; c.taste = null; c.liked = []; c.last = null; const me = ++run; let best = null, bs = -1; const p0 = judge.pic(st), pr = p0 ? judge.press(p0) : { score: 0 };
  info('Looking for an easier one…'); await wait();
  const sp = !st.baked && !st.art && (() => { try { return C.parse(st.text); } catch (e) { return null; } })(), key = sp && sp.kind, dom = key === 'implicit' ? (st.domain || {})[key] || sp.domain : null;
  if (dom) for (const z of [0.72, 0.52, 0.37, 0.27, 0.19, 0.14, 0.1]) {     // first try: the same shape, seen closer
    const d = {}; for (const ax of Object.keys(dom)) { const m = (dom[ax][0] + dom[ax][1]) / 2, w = (dom[ax][1] - dom[ax][0]) / 2 * z; d[ax] = [m - w, m + w]; }
    const s2 = Object.assign(copy(st), { domain: Object.assign({}, st.domain, { [key]: d }) }), p = judge.pic(s2), q = p && judge.press(p); if (q && q.score + (q.ok ? 1 : 0) > bs) { bs = q.score + (q.ok ? 1 : 0); best = { st: s2 }; } if (bs >= 1) break;
  }
  if (bs < 1) for (const far of [0.25, 0.55]) { c.far = far; await EVO.brood(st, c, 8, (i, k) => { const p = judge.pic(k.st), q = p && judge.press(p); if (q && q.score + (q.ok ? 1 : 0) > bs) { bs = q.score + (q.ok ? 1 : 0); best = k; } }, () => me === run && R); if (bs >= 1) break; }
  if (me !== run || !R) return; if (D.cur !== from || cur().st !== st || shown() !== st) { info('Stopped looking: you moved on.'); return; } if (!best || (bs < 1 && bs <= pr.score)) { setMode(D.mode); UI().toast('Could not find an easier one close by. Try zooming or thinner lines in Tune'); return; }
  addNode(best.st, 'easier to press', D.cur); setMode(D.mode); UI().toast(bs >= 1 ? 'Easier to press now. The one before is on the trail' : 'A little easier. The one before is on the trail');
}
const liked = st => { const k = keyOf(st); return D.liked.find(l => keyOf(l.st) === k); };
function heart(st, note) {
  const o = liked(st); if (o) D.liked = D.liked.filter(l => l !== o); else { const nh = { id: 'h' + (++D.n).toString(36), st: take(st), note: note || '' }; if (heartStr([nh].concat(D.liked)).length > 1.3e6) { UI().toast('Hearts are full. Take a heart off an old one first'); return; } D.liked.unshift(nh); if (D.liked.length > 200) { D.liked.pop(); UI().toast('200 hearts is the most. The oldest one was let go'); } }
  head(); store(); UI().toast(o ? 'Heart removed. Tap it again to put it back' : D.steer ? 'Hearted. New shapes lean this way sometimes' : 'Hearted');
}
// ---------- save to Moulds from here: named by itself, in the Evolve group. Tap again to take it back out
const LIB = () => window.MouldLib, GROUP = 'Evolve', kept = new WeakMap(); let fresh1 = false, news = [];
function inMoulds(st) {
  if (st.art) { const id = ART.bakeId(st, true); return LIB().db().moulds.find(m => m.evo && m.state && m.state.art && m.state.art.id === id); }
  const k = keyOf(st); return LIB().db().moulds.find(m => { if (!m.evo || !m.state || m.state.art) return false; let q = kept.get(m); if (!q || q.at !== m.updated) kept.set(m, q = { at: m.updated, k: keyOf(m.state) }); return q.k === k; });
}
const plain = st => { if (!st.art) return st; const o = ART.bake(st, true); delete o.mended; return o; };      // a changed drawing as a drawing of its own, thin spots fixed
let busy = false;
async function saveIt(st, fam) {
  while (busy) await wait(); if (st.art && !inMoulds(st)) { busy = true; UI().toast('Fixing thin spots…'); await wait(); await wait(); busy = false; }
  if (!judge.pic(st)) { UI().toast('Nothing to save here yet'); return; } const m = inMoulds(st);
  if (m) UI().toast(LIB().dropNew(m) ? 'Took ' + m.name + ' out of Moulds' : m.name + ' is already in Moulds');
  else { const n = LIB().keepNew(plain(take(st)), EVO.nameFor(st, new Set(LIB().db().moulds.map(q => q.name.toLowerCase())), fam), GROUP); if (n) UI().toast('Saved ' + n.name + ' to Moulds, Evolve group'); }
  if (m) news = news.filter(id => id !== m.id); else { const n = inMoulds(st); if (n) news.push(n.id); }
  fresh1 = true; marks(); savedBar();
}
function savedBar() {
  const b = R && R.querySelector('.xsaved'); if (!b) return; const L = news.map(id => LIB().db().moulds.find(m => m.id === id)).filter(Boolean), n = L.length;
  b.hidden = !n; if (!n) return;
  b.replaceChildren(h('span', {}, h('b', {}, n + ' saved'), 'Named, in Moulds'), h('button', { class: 'big', onclick: () => { close(); window.MouldPlate.fill(L); } }, n === 1 ? 'Print it' : `Print these ${n}`));
}
const marks = () => R && R.querySelectorAll('.xsv').forEach(b => b._mark && b._mark());
function saveBtn(cls, get, fam, words) {      // a corner button, or a chip with words
  const b = h('button', { class: cls + ' xsv', onclick: e => { e.stopPropagation(); saveIt(get(), fam && fam()); } });
  b._mark = () => { const on = !!inMoulds(get()); if (b._on === on) return; b._on = on; b.classList.toggle('on', on); b.setAttribute('aria-label', on ? 'Saved in Moulds. Tap to take it out' : 'Save to Moulds'); b.replaceChildren(icon(on ? 'check' : 'plus'), words ? (on ? 'Saved' : 'Save') : ''); };
  b._mark(); return b;
}
const famNow = () => mp && mp.sel ? mp.sel.name : '';
function leanUI() {      // which way the next 8 go: any way, or all a little calmer, bolder...
  if (D.mode === 'glide' && cur().st.art) { moodUI(); return; }
  if (D.mode !== 'grow' || !EVO.LEANS) { el.lean.replaceChildren(); return; } const x = el.lean.scrollLeft;
  el.lean.replaceChildren(...[{ k: '', name: 'Any way' }].concat(EVO.LEANS.filter(q => !cur().st.art || ART.LEANS.includes(q.k))).map(q => h('button', { class: 'chip' + ((D.lean || '') === q.k ? ' on' : ''), 'data-lean': q.k, 'aria-pressed': (D.lean || '') === q.k, onclick: () => { D.lean = q.k === D.lean ? '' : q.k; store(); leanUI(); grow(); } }, q.name))); el.lean.scrollLeft = x;
}
function farUI() {
  const glideM = D.mode !== 'grow', TT = { grow: 'How far to go', glide: 'How much a drag changes', map: 'How fast shapes change' }[D.mode];
  if (!TT) { el.far.replaceChildren(); return; }
  const nm = h('b', {}, farName(D.far)), say = h('small', {}, FARSAY[farName(D.far)]);
  const rg = h('input', { type: 'range', min: 0, max: 100, step: 1, id: 'xFar', 'aria-label': 'How far to go' }); rg.value = D.far;
  rg.oninput = () => { D.far = +rg.value; nm.textContent = farName(D.far); say.textContent = glideM ? '' : FARSAY[farName(D.far)]; };
  rg.onchange = () => { store(); if (D.mode === 'grow') grow(); else if (D.mode === 'glide') { rest(true); newGlide(); } else { settle(); const m = mp && mp.m, L = mp && mp.map.lands(m.x - 6, m.y - 6, m.x + 6, m.y + 6).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0]; if (m) { m.step = D.far / 100; for (const n of Object.values(D.nodes)) if (n.map === m.key) delete n.at; mapUI(); const f = L && L.name !== 'Start' && mp.map.find(L.name); if (f) { mp.m.x = f.x; mp.m.y = f.y; } else mp.m.x = mp.m.y = 0; mp.ring = null; mp.dirty = true; } } };
  if (glideM) say.textContent = '';
  el.far.replaceChildren(h('div', { class: 'xfl' }, h('span', {}, TT), h('span', {}, nm, ' ', say)), rg);
}
const act = (id, ic, name, fn, on) => h('button', { class: 'chip' + (on ? ' on' : ''), id, onclick: fn }, ic ? icon(ic) : null, name);
const keepAct = () => { const n = D.keep.length; return act('xKeep', 'lock', n ? 'Lock ' + n : 'Lock', keepSheet, n > 0); };

// ---------- trail strip: the way here, then the last way onward from here
function trail() {
  const c = cur(); if (!c) return; const line = pathTo(D.cur); let n = c, k; while ((k = kidsOf(n.id)).length) { n = k[k.length - 1]; line.push(n); }
  el.trail.replaceChildren(...line.map(n => { const cv = h('canvas', {}), nk = kidsOf(n.p).length;
    const b = h('button', { class: 'xt1' + (n.id === D.cur ? ' on' : '') + (n.t > c.t && line.indexOf(n) > line.indexOf(c) ? ' next' : ''), 'aria-label': n.note || 'step', onclick: () => go(n.id) }, cv, liked(n.st) ? h('i', { class: 'xh' }, icon('heart')) : null, n.p && nk > 1 ? h('i', { class: 'xb' }, nk) : null);
    later(cv, n.st, 96); return b; }));
  const on = el.trail.querySelector('.on'); if (on) el.trail.scrollLeft = on.offsetLeft - el.trail.clientWidth / 2 + 28;
  head();
}
function go(id) { if (!D.nodes[id]) return; settle(); D.cur = id; store(); setMode(D.mode); }

// ---------- Grow: where you are in the middle, 8 new ones around it
const RING = [0, 1, 2, 5, 8, 7, 6, 3];
function tileGrid(mid) {
  const g = h('div', { class: 'xgrid' }), t = [];
  for (let i = 0; i < 9; i++) { const b = h('button', { class: 'xtile wait' + (mid && i === 4 ? ' mid' : ''), 'data-i': i }, h('canvas', {}), h('small', {})); t.push(b); g.append(h('div', { class: 'xcell' }, b)); }
  return { g, t };
}
let tiles = null;
const tpx = () => Math.min(360, Math.round((R.clientWidth / 3) * Math.min(2.6, devicePixelRatio || 1)));
const sets = []; let atSet = -1;            // the last sets of 8, so a shape you only saw can be found again
function growUI() {
  el.acts.replaceChildren(h('button', { class: 'chip xsq', id: 'xLast', 'aria-label': 'The 8 before these', onclick: lastSet }, icon('undo')), h('button', { class: 'chip xsq', id: 'xNext', 'aria-label': 'The 8 after these', onclick: nextSet }, icon('redo')), act('xMore', 'spark', '8 more', () => grow(sets[atSet] && sets[atSet].fresh)), keepAct(), act('xJump', 'dice', 'New', () => grow(true)));
  let k = sets.length - 1; while (k >= 0 && !(sets[k].from === D.cur && !sets[k].fresh && sets[k].key === setKey() && sets[k].kids.filter(Boolean).length > 5)) k--;
  if (k >= 0) showSet(k); else grow();
}
const setKey = () => [D.far, D.keep, D.easy, D.lean].join();
const nextSet = () => { if (atSet >= sets.length - 1) return; run++; const s = sets[atSet + 1]; if (D.nodes[s.from]) D.cur = s.from; showSet(atSet + 1); trail(); };
const lastBtn = () => { const f = R && R.querySelector('#xNext'); if (f) f.disabled = atSet >= sets.length - 1; const b = R && R.querySelector('#xLast'); if (b) b.disabled = atSet < 1; };
function lastSet() { if (atSet < 1) return; run++; const s = sets[atSet - 1]; if (D.nodes[s.from]) D.cur = s.from; showSet(atSet - 1); trail(); }
function fill(t, st, note) { t.classList.remove('wait'); put(t.firstChild, st, tpx()); t.lastChild.textContent = note || ''; const w = t.parentNode, o = w.querySelector('.xsv'); if (o) o.remove(); w.append(saveBtn('xcorn', () => st)); }
function mid(t) { const c = cur(); fill(t[4], c.st, 'you are here'); t[4].classList.toggle('hard', hard(c.st)); t[4].onclick = () => peek(c.st, c.note, null); info(c.note === 'start' || !c.note ? 'Tap one and 8 more grow from it. Hold for a bigger look. + saves it to Moulds.' : cap(c.note)); }
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
function showKid(t, i, k, fresh) {
  const b = t[RING[i]]; if (!b) return; fill(b, k.st, k.how === 'toward' ? '♥ ' + k.note : k.note); if (k.hard === undefined) k.hard = hard(k.st); b.classList.toggle('hard', k.hard);
  press(b, () => pick(k, fresh), () => peek(k.st, k.note, () => pick(k, fresh), k.why));
}
function showSet(n) {
  run++; atSet = n; const s = sets[n], { g, t } = tileGrid(true); tiles = t; kids = s.kids; el.stage.replaceChildren(g); mid(t); s.kids.forEach((k, i) => k && showKid(t, i, k, s.fresh));
  t.forEach(b => { if (b.classList.contains('wait')) { b.classList.remove('wait'); b.disabled = true; } }); lastBtn();
}
async function grow(fresh) {
  const me = ++run, alive = () => me === run && R, c = cur(); kids = [];
  for (let k = sets.length - 1; k >= 0; k--) if (sets[k].kids.filter(Boolean).length < 4) sets.splice(k, 1);
  sets.push({ from: c.id, fresh: !!fresh, key: setKey(), kids }); if (sets.length > 24) sets.shift(); atSet = sets.length - 1; lastBtn();
  const mine = kids, { g, t } = tileGrid(true); tiles = t; el.stage.replaceChildren(g); mid(t);
  await wait(); if (!alive()) return;
  const onKid = (i, k) => { if (!alive()) return; mine[i] = k; showKid(t, i, k, fresh); };
  if (fresh) { info('8 fresh starts. Tap one to begin from there.'); await starts(onKid, alive); }
  else await EVO.brood(c.st, ctx(D.far / 100), 8, onKid, alive);
  if (!alive()) return;
  t.forEach(b => { if (b.classList.contains('wait')) { b.classList.remove('wait'); b.disabled = true; } });
  if (!mine.some(Boolean)) info('Nothing left to change. Unlock something in Lock, or go further.');
}
async function starts(onKid, alive) {      // 8 fresh designs that have nothing to do with this one
  const pics = [], n = {}; let i = 0;
  for (let k = 0; i < 8 && k < 90 && alive(); k++) {
    await wait(); let r; try { r = RND.randomFormula(); const sp = C.parse(r.text), st = Object.assign(take(cur().st), { text: r.text, params: r.params || {}, domain: r.domain ? { [sp.kind]: r.domain } : {}, layers: [], moves: [], baked: null, art: null, fx: null, mix_zoom: 100, rotate_deg: 0 });
      const p = judge.pic(st); if (!p || (D.easy && k < 70 && !judge.press(p).ok) || (k < 50 && VIEW.grace(p).score < 0.55) || pics.some(q => judge.diff(p, q) < 0.35) || (k < 70 && (n[sp.kind] || 0) >= (sp.kind === 'implicit' ? 3 : /surf|scal/.test(sp.kind) ? 1 : 2))) continue; n[sp.kind] = (n[sp.kind] || 0) + 1;
      pics.push(p); onKid(i++, { st, note: { polar: 'a flower line', implicit: 'an all-over pattern', parametric: 'a looping line', explicit: 'one line', surface: 'soft hills', scalar: 'soft hills' }[sp.kind] || 'new start', ops: [], how: 'new' }); } catch (e) {}
  }
}
function press(b, tap, hold) {       // tap or press and hold
  let t = 0, held = false; b.onpointerdown = () => { held = false; clearTimeout(t); t = setTimeout(() => { held = true; if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {} hold(); }, 420); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => clearTimeout(t); b.oncontextmenu = e => e.preventDefault(); b.onclick = () => { if (held) { held = false; return; } tap(); };
}
function pick(k, fresh) {
  if (D.steer && !fresh && k.ops && k.ops.length) D.taste = EVO.learn(D.taste, kids.filter(Boolean), k);
  addNode(k.st, k.note, fresh ? null : D.cur, k.ops && k.ops.length ? { ops: k.ops } : null); trail(); grow();
}

// ---------- Glide: one big picture, a drag flows it in two directions. Letting go keeps the place as a step
let gs = null, pairs = [];
function moodUI() {      // what a drag changes on a drawing: anything, or one kind of thing
  const L = ART.moods(cur().st, D.keep), now = L.some(m => m.k === D.mood) ? D.mood : '', x = el.lean.scrollLeft;
  el.lean.replaceChildren(...L.map(m => h('button', { class: 'chip' + (now === m.k ? ' on' : ''), 'data-mood': m.k || 'any', 'aria-pressed': now === m.k, onclick: () => { if (now === m.k) return; rest(true); D.mood = m.k; store(); newGlide(); moodUI(); trail(); } }, m.name))); el.lean.scrollLeft = x;
}
function glideUI() {
  const cv = h('canvas', { class: 'xbig', id: 'xBig' }), lab = h('div', { class: 'xlab' }), dot = h('i', { class: 'xdot' });
  el.stage.replaceChildren(h('div', { class: 'xgl' }, h('div', { class: 'xpad' }, cv, dot), lab));
  el.acts.replaceChildren(act('xDrift', 'play', 'Drift', drift), act('xTurn', 'spark', 'New ways', () => { rest(true); newGlide(true); UI().toast('Dragging now changes other things'); }), keepAct());
  gs = { cv, lab, dot, u: 0, v: 0, px: 240, raf: 0, node: null }; newGlide();
  let last = null;
  cv.onpointerdown = e => { if (driftT) { stopDrift(); rest(); } try { cv.setPointerCapture(e.pointerId); } catch (er) {} last = [e.clientX, e.clientY]; };
  cv.onpointermove = e => { if (!last) return; const w = cv.clientWidth * 0.62; move((e.clientX - last[0]) / w, -(e.clientY - last[1]) / w); last = [e.clientX, e.clientY]; };
  cv.onpointerup = cv.onpointercancel = () => { if (!last) return; last = null; rest(); };
}
function newGlide(other) {      // other: asked for new ways, so not the ones you just had
  if (!gs) return; const c = cur(); gs.u = gs.v = 0; gs.node = null; gs.from = c.id;
  const old = glide && glide.mood; glide = EVO.glide(c.st, Object.assign(ctx(Math.max(0.04, D.far / 100)), { mood: D.mood || '', recent: pairs, other: !!other && old === 'mirror' })); gs.st = gs.now = glide.home || c.st; gs.moved = false;
  if (glide.pair) { pairs = pairs.filter(p => p !== glide.pair).concat(glide.pair).slice(-4); }
  gs.kept = false; gs.lab.replaceChildren(...[['↔', 0], ['↕', 1]].filter(q => glide.labels[q[1]]).map(q => h('span', {}, h('b', {}, q[0]), ' ' + glide.labels[q[1]])));
  info(glide.stop && !glide.pair ? 'Everything is locked. Tap Lock to free something.' : 'Drag slowly. The shape flows under your finger.' + (glide.stop ? ' The middle is where you started.' : '')); drawGlide(true);
}
function move(du, dv) {
  if (glide.stop && !glide.pair) return; const far = glide.stop ? 1 : 1.4; gs.u = Math.max(-far, Math.min(far, gs.u + du)); gs.v = Math.max(-far, Math.min(far, gs.v + dv)); gs.moved = true;
  if (!gs.raf) gs.raf = requestAnimationFrame(() => { gs.raf = 0; if (R && D.mode === 'glide') drawGlide(false); });
}
function drawGlide(fine) {
  const st = gs.u || gs.v ? glide.at(gs.u, gs.v) : gs.st, W = Math.round(gs.cv.clientWidth * Math.min(2.4, devicePixelRatio || 1)) || 480, px = fine ? Math.min(760, W) : gs.px; gs.now = st; if (!fine) gs.kept = false;
  const t0 = performance.now(), c = document.createElement('canvas'); c.width = c.height = px;
  try { if (!VIEW.draw(c, st, { look: 'clay', draft: !fine })) return; } catch (e) { return; }
  gs.cv.width = gs.cv.height = W; const g = gs.cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, W);
  if (!fine) { const ms = performance.now() - t0; gs.px = Math.max(130, Math.min(420, Math.round(gs.px * (ms > 34 ? 0.85 : ms < 16 ? 1.08 : 1)))); }
  gs.dot.style.left = 50 + gs.u * 32 + '%'; gs.dot.style.top = 50 - gs.v * 32 + '%';
}
const EDGE = 1.12, HOME = 0.09;
function rest(quiet) {        // finger up: this place becomes one step on the trail
  if (!gs || !gs.now || gs.kept) return;
  if (glide.stop && gs.moved && Math.hypot(gs.u, gs.v) < HOME && !driftT) {      // let go near the middle: back at the start, and no step for it
    gs.u = gs.v = 0; gs.moved = false; if (gs.node && D.cur === gs.node && D.nodes[gs.from]) { if (!kidsOf(gs.node).length && !liked(cur().st)) delete D.nodes[gs.node]; gs.node = null; D.cur = gs.from; store(); trail(); } drawGlide(true); gs.kept = !glide.home; if (!quiet) info('Back at the start.'); return; }
  if (!(gs.u || gs.v)) return; gs.kept = true; const w = [Math.abs(gs.u) > 0.08 && glide.labels[0], Math.abs(gs.v) > 0.08 && glide.labels[1]].filter(Boolean).join(' and '), note = 'glide' + (w ? ': ' + w : '');
  const own = gs.node && D.cur === gs.node && !kidsOf(gs.node).length && !liked(cur().st);      // one drag after another from the same start stays one step
  if (own) { Object.assign(D.nodes[gs.node], { st: take(gs.now), note }); store(); } else gs.node = addNode(gs.now, note, D.cur).id;
  if (quiet) return; if (glide.stop ? driftT && Math.max(Math.abs(gs.u), Math.abs(gs.v)) >= 0.999 : Math.hypot(gs.u, gs.v) > EDGE) newGlide(); else drawGlide(true);
  trail(); info(cap(note));
}
let driftT = 0, dv = null;
function drift() {        // moves on its own, slowly turning; tap again to stop
  if (driftT) { stopDrift(); rest(); return; }
  const b = R.querySelector('#xDrift'); if (b) { b.classList.add('on'); b.replaceChildren(icon('pause'), 'Stop'); }
  let a = Math.random() * 6.28, t0 = performance.now();
  const step = () => { if (!R || D.mode !== 'glide') { driftT = 0; return; } const t = performance.now(), dt = Math.min(0.12, (t - t0) / 1000); t0 = t; a += (Math.random() - 0.5) * 0.7 * dt;
    move(Math.cos(a) * 0.3 * dt, Math.sin(a) * 0.3 * dt); if (glide.stop ? Math.max(Math.abs(gs.u), Math.abs(gs.v)) >= 0.999 : Math.hypot(gs.u, gs.v) > EDGE) { rest(); } driftT = setTimeout(step, 40); };
  driftT = setTimeout(step, 10);
}
function stopDrift() { if (!driftT) return; clearTimeout(driftT); driftT = 0; const b = R && R.querySelector('#xDrift'); if (b) { b.classList.remove('on'); b.replaceChildren(icon('play'), 'Drift'); } }

// ---------- Map: an endless field of shapes. Close by are relatives, further out other lands. Drag to wander, tap to stop at one
let mp = null;
function mapUI() {      // the map you last had on this branch stays, with your place on it. Only New map makes another
  const c = cur(), way = pathTo(D.cur).reverse(); let m = null; D.maps = (D.maps || []).filter(q => D.nodes[q.root]);
  for (const n of way) { m = D.maps.find(q => q.key === n.map) || D.maps.filter(q => q.root === n.id).pop(); if (m) break; }
  if (!m || D.newMap) { m = { key: 'm' + (++D.n).toString(36), root: c.id, seed: Math.floor(Math.random() * 1e6), step: D.far / 100, x: 0, y: 0, z: 80 }; D.maps.push(m); if (D.maps.length > 8) D.maps.shift(); D.newMap = false; }
  if (c.map === m.key && c.at && !(Math.abs(m.x - c.at[0]) < 3 && Math.abs(m.y - c.at[1]) < 3)) { m.x = c.at[0]; m.y = c.at[1]; } store();
  const cv = h('canvas', { class: 'xmapcv', id: 'xMapCv' }); el.stage.replaceChildren(h('div', { class: 'xmapw' }, cv));
  mp = { m, cv, map: (D.nodes[m.root].st.art ? EVO.artMap : MAP.make)(D.nodes[m.root].st, m.seed, { step: 0.3 + 0.7 * m.step }), cells: new Map(), sel: null, dirty: true, vx: 0, vy: 0, far: 0 }; mapActs();
  if (D.nodes[m.root].st.art) { const own = {}, fix = mp.map.fix; for (const n of Object.values(D.nodes)) if (n.map === m.key && n.at) own[n.at.join()] = n;      // a drawing you kept from a spot stays on that spot, whatever the map would draw there now
    mp.map.fix = (i, j, J) => { const n = own[i + ',' + j]; return n ? { st: n.st, name: n.note ? n.note[0].toUpperCase() + n.note.slice(1) : 'Kept', land: '', home: false } : fix(i, j, J); }; }
  if (c.map === m.key && c.at) mp.ring = c.at; info('Drag to wander. Tap a shape to stop there.');
  const pts = new Map(); let mv = 0, t0 = 0, last = 0, pinch = 0, hold = 0;
  cv.onpointerdown = e => { try { cv.setPointerCapture(e.pointerId); } catch (er) {} pts.set(e.pointerId, [e.clientX, e.clientY]); mp.vx = mp.vy = 0; if (pts.size === 1) { mv = 0; t0 = performance.now(); clearTimeout(hold); hold = setTimeout(() => { if (mv < 8 && pts.size === 1 && mp) { mv = 99; const q = cellAt(e); selCell(q); peek(mp.sel.st, mp.sel.name, () => { mapKeep(); setMode('grow'); }); } }, 450); } else { pinch = span(pts); mv = 99; } };
  cv.onpointermove = e => { const p = pts.get(e.pointerId); if (!p || !mp) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; mv += Math.hypot(dx, dy); pts.set(e.pointerId, [e.clientX, e.clientY]); if (mv > 8) clearTimeout(hold); if (mv < 6) return;
    if (pts.size === 1) { m.x -= dx / m.z; m.y -= dy / m.z; const t = performance.now(), dt = Math.max(8, t - last); last = t; mp.vx = mp.vx * 0.6 - 0.4 * dx / m.z / dt; mp.vy = mp.vy * 0.6 - 0.4 * dy / m.z / dt; }
    else { const s2 = span(pts); m.x -= dx / m.z / pts.size; m.y -= dy / m.z / pts.size; m.z = Math.max(50, Math.min(190, m.z * s2 / (pinch || s2))); pinch = s2; mp.vx = mp.vy = 0; } mp.dirty = true; };
  cv.onpointerup = cv.onpointercancel = e => { clearTimeout(hold); if (!pts.delete(e.pointerId) || !mp) return; if (performance.now() - last > 60) mp.vx = mp.vy = 0; if (e.type === 'pointerup' && mv < 8) { selCell(cellAt(e)); } else store(); };
  mapLoop();
}
const span = pts => { const a = [...pts.values()]; return Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); };
function mapActs() {
  const away = mp && Math.hypot(mp.m.x, mp.m.y) > 4;
  el.acts.replaceChildren(mp.sel ? act('xGrowHere', 'spark', 'Grow from this', () => { mapKeep(); setMode('grow'); }, true) : act('xNewMap', 'dice', 'New map', () => { settle(); D.newMap = true; mapUI(); }), act('xFind', 'search', 'Go to…', landSheet), act('xHome', 'home', 'Start', () => fly(0, 0)));
  el.acts.lastChild.disabled = !away; mp.away = away;
}
const cellAt = e => { const r = mp.cv.getBoundingClientRect(); return [Math.round(mp.m.x + (e.clientX - r.left - r.width / 2) / mp.m.z), Math.round(mp.m.y + (e.clientY - r.top - r.height / 2) / mp.m.z)]; };
const unsel = () => { if (!mp || !mp.sel) return; mp.sel = null; mp.ring = null; mp.dirty = true; mapActs(); info('Drag to wander. Tap a shape to stop there.'); };
function selCell(q) { if (mp.sel && mp.sel.at[0] === q[0] && mp.sel.at[1] === q[1]) { unsel(); return; } const c = mp.map.fix(q[0], q[1], judge); mp.sel = { at: q, st: Object.assign(take(cur().st), take(c.st)), name: c.name }; mp.ring = q; mp.dirty = true; mapActs(); info(q[0] || q[1] ? c.name : 'Where you started'); }
function mapKeep() { const s = mp && mp.sel; if (!s) return; mp.sel = null; if (keyOf(s.st) !== keyOf(cur().st)) addNode(s.st, s.name.toLowerCase(), D.cur, { map: mp.m.key, at: s.at }); trail(); }
function fly(x, y, pickEnd) { const m = mp.m, x0 = m.x, y0 = m.y, d = Math.hypot(x - x0, y - y0), T = Math.min(1500, 350 + d * 45), t0 = performance.now(); mp.vx = mp.vy = 0; const me = mp; unsel();
  const f = () => { if (mp !== me) return; const t = Math.min(1, (performance.now() - t0) / T), e = t * t * (3 - 2 * t); m.x = x0 + (x - x0) * e; m.y = y0 + (y - y0) * e; mp.dirty = true; if (t < 1) requestAnimationFrame(f); else { if (pickEnd) selCell([Math.round(x), Math.round(y)]); else mapActs(); store(); } }; f(); }
function mapLoop() {
  const me = mp; let t1 = performance.now();
  const f = () => {
    if (mp !== me || !R) return; requestAnimationFrame(f); const m = mp.m, t = performance.now(), dt = Math.min(50, t - t1); t1 = t;
    if (Math.abs(mp.vx) + Math.abs(mp.vy) > 0.0004 && !mp.held) { m.x += mp.vx * dt; m.y += mp.vy * dt; const k = Math.pow(0.994, dt); mp.vx *= k; mp.vy *= k; mp.dirty = true; }
    const W = mp.cv.clientWidth, H = mp.cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!W) return; if (mp.cv.width !== Math.round(W * dpr)) { mp.cv.width = Math.round(W * dpr); mp.cv.height = Math.round(H * dpr); mp.dirty = true; }
    const nx = W / 2 / m.z + 0.6, ny = H / 2 / m.z + 0.6, want = [];
    for (let j = Math.ceil(m.y - ny); j <= m.y + ny; j++) for (let i = Math.ceil(m.x - nx); i <= m.x + nx; i++) { const c0 = mp.cells.get(i + ',' + j); if (!c0 || (c0.q.width < m.z * dpr * 0.62 && c0.q.width < 200)) want.push([i, j, Math.hypot(i - m.x, j - m.y)]); }
    if (want.length) { want.sort((a, b) => a[2] - b[2]); const px = Math.max(96, Math.min(200, Math.round(m.z * dpr * 0.94)));
      do { const [i, j] = want.shift(); let c = null; try { c = mp.map.fix(i, j, judge); } catch (e) {} const q = document.createElement('canvas'); q.width = q.height = px; if (c) try { VIEW.draw(q, c.st, { look: 'clay' }); } catch (e) {} const old = mp.cells.get(i + ',' + j); mp.cells.set(i + ',' + j, { q, t: old ? 0 : t, land: c && c.name }); } while (want.length && performance.now() - t < 12);
      if (mp.cells.size > 700) for (const k of mp.cells.keys()) { const [i, j] = k.split(','); if (Math.hypot(i - m.x, j - m.y) > 14) mp.cells.delete(k); if (mp.cells.size < 500) break; } mp.dirty = true; }
    if (mp.sel && !mp.held && (Math.abs(mp.sel.at[0] - m.x) > nx + 0.2 || Math.abs(mp.sel.at[1] - m.y) > ny + 0.2)) unsel();
    if (!mp.dirty) return; mp.dirty = false; if ((Math.hypot(m.x, m.y) > 4) !== mp.away) mapActs();
    const g = mp.cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const s = m.z * 0.94, css = getComputedStyle(R), acc = css.getPropertyValue('--accent').trim() || '#F0AE47';
    for (let j = Math.ceil(m.y - ny); j <= m.y + ny; j++) for (let i = Math.ceil(m.x - nx); i <= m.x + nx; i++) {
      const x = W / 2 + (i - m.x) * m.z, y = H / 2 + (j - m.y) * m.z, c = mp.cells.get(i + ',' + j);
      if (c) { const a = Math.min(1, (t - c.t) / 180 + 0.2); g.globalAlpha = a; g.drawImage(c.q, x - s / 2, y - s / 2, s, s); g.globalAlpha = 1; if (a < 1) mp.dirty = true; } else { g.fillStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.arc(x, y, s * 0.32, 0, 7); g.fill(); }
      const on = mp.ring && mp.ring[0] === i && mp.ring[1] === j; if (on || (!i && !j)) { g.strokeStyle = acc; g.lineWidth = on ? 3 : 1.5; if (!on) g.setLineDash([4, 4]); g.beginPath(); if (g.roundRect) g.roundRect(x - m.z / 2 + 2, y - m.z / 2 + 2, m.z - 4, m.z - 4, 12); else g.rect(x - m.z / 2 + 2, y - m.z / 2 + 2, m.z - 4, m.z - 4); g.stroke(); g.setLineDash([]); }
    }
    g.font = '650 13px Bric, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const L of mp.map.lands(m.x - nx, m.y - ny, m.x + nx, m.y + ny)) { const x = W / 2 + (L.x - m.x) * m.z, y = H / 2 + (L.y - m.y) * m.z + m.z / 2, w = g.measureText(L.name).width + 18; if (x < -w || x > W + w) continue; g.fillStyle = 'rgba(8,14,10,.78)'; g.beginPath(); if (g.roundRect) g.roundRect(x - w / 2, y - 12, w, 24, 12); else g.rect(x - w / 2, y - 12, w, 24); g.fill(); g.fillStyle = '#fff'; g.fillText(L.name, x, y + 1); }
  };
  requestAnimationFrame(f);
}
function landSheet() {
  sheet('Go to a land', b => { b.append(h('p', { class: 'hint' }, 'Each land is one family of shapes. Tap one and the map flies there.')); const row = h('div', { class: 'xlands' }); b.append(row);
    row.className = 'xpick'; const me = mp, L = [...new Set(me.map.KINDS || MAP.KINDS)].map(n => [n, me.map.find(n)]).filter(q => q[1]).sort((a, b) => a[0] < b[0] ? -1 : 1);
    for (const [n, f] of L) { const cv = h('canvas', {}); row.append(h('button', { onclick: () => { shut(); fly(f.x, f.y, true); } }, cv, h('small', {}, n))); let c = null; Object.defineProperty(cv, '_st', { configurable: true, get: () => (c = c || me.map.fix(Math.round(f.x), Math.round(f.y), judge).st), set() {} }); lazyIn(cv, null, 130); } });
}

// ---------- Tune: every number and every shape move on its own slider, with the shape live on top
let tn = null;
function tuneUI() {
  const cv = h('canvas', { class: 'xtcv', id: 'xTuneCv' }), list = h('div', { class: 'xtl', id: 'xTuneList' }); el.stage.replaceChildren(h('div', { class: 'xtune' }, cv, list)); el.acts.replaceChildren(act('xBack1', 'undo', 'Undo', tuneBack), act('xTuneGrow', 'spark', 'Grow from this', () => { settle(); setMode('grow'); }));
  tn = { st: copy(cur().st), good: copy(cur().st), hist: [], name: 'tuned by hand', cv, list, dirty: false, node: null, px: 260, raf: 0 }; tuneList(); tuneDraw(true); info('Slide slowly. The shape changes as you go.');
}
function tuneDraw(fine) {
  if (!tn) return; const W = Math.round(tn.cv.clientWidth * Math.min(2.4, devicePixelRatio || 1)) || 500, px = fine ? Math.min(700, W) : tn.px, t0 = performance.now(), c = document.createElement('canvas'); c.width = c.height = px;
  let ok = null; try { ok = VIEW.draw(c, tn.st, { look: 'clay' }); } catch (e) {} if (!ok) { info('That setting draws nothing. Slide back a little.'); return; }
  tn.cv.width = tn.cv.height = W; const g = tn.cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, W);
  clearTimeout(tn.later); if (fine && tn.st.art && !tn.st.baked && !(tn.slow > 450)) { const me = tn, s = tn.st; tn.later = setTimeout(() => { if (tn !== me || tn.st !== s || busy) return; const t1 = performance.now(); try { const o = ART.bake(s, true); if (o.mended && VIEW.draw(c, o, { look: 'clay' })) { g.clearRect(0, 0, W, W); g.drawImage(c, 0, 0, W, W); } } catch (e) {} tn.slow = performance.now() - t1; }, 450); }      // at rest: the shape as it will be kept, thin spots fixed
  if (!fine) { const ms = performance.now() - t0; tn.px = Math.max(130, Math.min(420, Math.round(tn.px * (ms > 34 ? 0.85 : ms < 16 ? 1.08 : 1)))); }
}
function tuneBack() {      // one slide back at a time
  if (!tn || !tn.hist.length) { UI().toast('Nothing to undo here'); return; } tn.st = tn.good = tn.hist.pop(); tn.dirty = true;
  if (!tn.hist.length && tn.node && D.cur === tn.node && D.nodes[tn.node].p && D.nodes[D.nodes[tn.node].p] && keyOf(D.nodes[D.nodes[tn.node].p].st) === keyOf(tn.st) && !kidsOf(tn.node).length && !liked(cur().st)) { const p = D.nodes[tn.node].p; delete D.nodes[tn.node]; D.cur = p; tn.node = null; tn.dirty = false; store(); trail(); } else tuneKeep();
  tuneList(); tuneDraw(true); info('Went back one slide.');
}
function tuneSet(st, done) { tn.st = st; tn.dirty = true; if (done) { if (hollow(st)) { tn.st = tn.good; tn.dirty = false; if (tn.list) tuneList(); tuneDraw(true); info('That drew nothing, so it went back.'); return; } tn.hist.push(tn.good); if (tn.hist.length > 60) tn.hist.shift(); const was = tn.list && EVO.info(tn.good).knobs.length; tn.good = st; tuneKeep(); if (tn.list && EVO.info(st).knobs.length !== was) tuneList(); tuneDraw(true); info(cap(tn.name)); } else if (!tn.raf) tn.raf = requestAnimationFrame(() => { if (tn) { tn.raf = 0; tuneDraw(false); } }); }
function tuneKeep() { if (!tn || !tn.dirty) return; if (hollow(tn.st)) { tn.st = copy(cur().st); tn.dirty = false; return; } tn.dirty = false; if (tn.node && D.cur === tn.node && !kidsOf(tn.node).length && !liked(cur().st)) { Object.assign(D.nodes[tn.node], { st: take(tn.st), note: tn.name }); store(); } else tn.node = addNode(tn.st, tn.name, D.cur).id; trail(); }
const hollow = st => !judge.pic(st);
function sl(name, v, lo, hi, step, set, say) {
  const o = h('output', {}, say ? say(v) : fmt(v)), rg = h('input', { type: 'range', min: lo, max: hi, step, 'aria-label': name }); rg.value = v;
  rg.oninput = () => { o.textContent = say ? say(+rg.value) : fmt(+rg.value); tuneSet(set(+rg.value), false); }; rg.onchange = () => tuneSet(set(+rg.value), true);
  const nud = d => { rg.value = +rg.value + d * Math.max(+step, (hi - lo) / 60); rg.oninput(); rg.onchange(); };
  return h('div', { class: 'xsl' }, h('span', {}, name, o), h('div', {}, h('button', { 'aria-label': name + ' down', onclick: () => nud(-1) }, '−'), rg, h('button', { 'aria-label': name + ' up', onclick: () => nud(1) }, '+')));
}
const fmt = v => String(Math.round(v * 100) / 100), pct = v => Math.round(v * 100) + '%', deg = v => Math.round(v) + '°';
// Tune for a drawing: where it sits, its lines, flips and mirrors, then the shape moves. Every group can go back to how it was drawn
function artTune(st, setK, moves) {
  const f = st.fx || {}, near = (v, z, d) => Math.abs(v - z) < d ? z : v, fx = (key, snap) => x => ART.setFx(tn.st, { [key]: snap ? near(x, 0, snap) : x }), sgn = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%', off = say => v => Math.abs(v) < 0.005 ? 'as drawn' : say(v), two = (lo, hi) => off(v => Math.round(Math.abs(v) * 100) + '% ' + (v < 0 ? lo : hi)), R = ART.slideRoom(st), lr = f.lr ? -1 : 1, ud = f.ud ? -1 : 1, slide = (key, way) => x => ART.slideIn(ART.setFx(tn.st, { [key]: near(x, 0, 0.015) * way }));
  const head = (name, gone) => h('div', { class: 'xmv' }, h('b', {}, name), h('button', { class: 'chip', 'aria-label': 'Reset ' + name.toLowerCase(), onclick: () => { const q = gone(tn.st); if (keyOf(q) !== keyOf(tn.st)) tuneSet(q, true); tuneList(); } }, 'Reset')), wipe = (...ks) => q => { const o = {}; for (const k of ks) o[k] = k === 'zoom' ? 1 : 0; return ART.setFx(q, o); };
  const out = [head('Size and place', q => Object.assign(wipe('zoom', 'dx', 'dy', 'wide')(q), { rotate_deg: 0 })),
    sl('Size', ART.zoomOf(st), 0.5, 2.5, 0.01, x => ART.slideIn(ART.setFx(tn.st, { zoom: near(x, 1, 0.025), dx: tn.good.fx.dx || 0, dy: tn.good.fx.dy || 0 })), pct), sl('Wide or tall', +f.wide || 0, -0.3, 0.3, 0.01, fx('wide', 0.015), two('taller', 'wider')), sl('Turn', +st.rotate_deg || 0, -180, 180, 1, x => setK('rotate_deg')(near(x, 0, 2.5)), deg),
    sl('Slide across', (f.dx || 0) * lr, -R, R, 0.01, slide('dx', lr), pct), sl('Slide up', (f.dy || 0) * ud, -R, R, 0.01, slide('dy', ud), pct),
    head('Lines', wipe('thick', 'edge', 'tall', 'even', 'inside')), sl('Line thickness', ART.thickOf(st), Math.min(-0.16, ART.thickOf(st)), Math.max(0.32, ART.thickOf(st)), 0.01, fx('thick', 0.015), off(v => (v > 0 ? '+' : '') + (Math.round(v * 200) / 100) + ' mm')), sl('Line edges', +f.edge || 0, -1, 1, 0.02, fx('edge', 0.03), two('crisper', 'softer')),
    sl('Height', +f.tall || 0, -0.6, 1, 0.02, fx('tall', 0.03), two('lower', 'bolder')), sl('Even out heights', +f.even || 0, 0, 1, 0.02, fx('even'), off(pct)), sl('Inside of shapes', +f.inside || 0, -1, 1, 0.02, fx('inside', 0.03), two('emptied', 'filled'))];
  if (f.mix && f.mix.k !== 'cut') out.push(sl('How much of the other', f.mix.t, 0.02, 0.98, 0.02, x => ART.setFx(tn.st, { mix: Object.assign({}, tn.st.fx.mix, { t: x }) }), pct));
  const pickOne = (key, v) => { tuneSet(ART.setFx(tn.st, { [key]: v }), true); tuneList(); };
  out.push(head('Flip and mirror', wipe('lr', 'ud', 'half', 'flip')), h('div', { class: 'xlands' }, [['lr', 'Flip left and right'], ['ud', 'Flip upside down'], ['flip', 'Pressed in']].map(([k, n]) => h('button', { class: 'chip' + (f[k] ? ' on' : ''), id: k === 'flip' ? 'xFlip' : null, 'aria-pressed': !!f[k], onclick: () => pickOne(k, f[k] ? 0 : 1) }, n))),
    h('p', { class: 'hint' }, 'Copy one half onto the other'), h('div', { class: 'xlands' }, ['Off', 'Left half', 'Right half', 'Top half', 'Bottom half'].map((n, i) => h('button', { class: 'chip' + ((+f.half || 0) === i ? ' on' : ''), 'aria-pressed': (+f.half || 0) === i, onclick: () => pickOne('half', i) }, n))));
  return out.concat(moves);
}
const MV_NAME = { a: 'strength', n: 'how many', f: 'how many waves', d: 'direction', p: 'shift', s: 'size', r: 'size', g: 'gap', m: 'mirror' };
function tuneList() {
  const L = tn.list, st = tn.st, I = EVO.info(st), out = []; const top = L.scrollTop, used = {}, uniq = n => (used[n] = (used[n] || 0) + 1) > 1 ? n + ' ' + used[n] : n;
  let k = 0; const knobs = (I.crit || []).concat(I.cont || []).slice(0, 9);
  if (knobs.length) out.push(h('h3', {}, 'Shape numbers'));
  for (const q of knobs) {
    const den = q.crit && q.ang ? [1, 2, 3, 4, 5, 6].find(d => Math.abs(q.v * d - Math.round(q.v * d)) < 0.002) || 0 : 0, cr = q.crit && Number.isInteger(q.v), idx = I.knobs.indexOf(q), v = q.v, a = Math.max(Math.abs(v), 0.2), name = cr && q.ang ? (++k > 1 ? 'Repeats ' + k : 'Repeats') : cap(uniq(EVO.numName ? EVO.numName(st, q, judge) : 'shape'));
    if (den > 1) { out.push(sl(++k > 1 ? 'Repeats ' + k : 'Repeats', Math.round(v * den), v < 0 ? -Math.max(12, 2 * den) : 1, v < 0 ? -1 : Math.max(16, Math.round(v * den * 1.6)), 1, x => reset(idx, x / den))); continue; }
    out.push(cr ? sl(name, v, v < 0 ? Math.min(-12, v * 2) : 1, v < 0 ? -1 : Math.max(12, v * 2), 1, x => reset(idx, x)) : sl(name, v, Math.round((q.p ? v - a * 1.6 : Math.max(v - a * 1.6, a * 0.03)) * 1000) / 1000, Math.round((v + a * 1.6) * 1000) / 1000, a > 4 ? 0.05 : 0.01, x => reset(idx, x)));
  }
  out.push(h('h3', {}, 'Shape moves'));
  (st.moves || []).forEach((m, i) => { const K = MOVES.KINDS[m.k]; if (!K) return;
    out.push(h('div', { class: 'xmv' }, h('b', {}, K.name), h('button', { class: 'chip', onclick: () => { const s2 = copy(tn.st); s2.moves.splice(i, 1); tuneSet(s2, true); tuneList(); } }, 'Take off')));
    for (const [key, r] of Object.entries(K.num)) { if (key === 'm') continue; const ang = r[1] === 180, setM = x => { const s2 = copy(tn.st); s2.moves[i][key] = x; return s2; }; out.push(sl(MV_NAME[key] === 'strength' ? 'Strength' : cap(MV_NAME[key] || key), +m[key] || 0, r[0], r[1], r[2], setM, ang ? deg : r[2] === 1 ? null : key === 'f' ? null : pct)); } });
  const have = new Set((st.moves || []).map(m => m.k)); if ((st.moves || []).length < MOVES.MAX) out.push(h('div', { class: 'xlands' }, Object.entries(MOVES.KINDS).filter(([q]) => !have.has(q)).map(([q, K]) => h('button', { class: 'chip', 'data-add': q, onclick: () => { const m = { k: q }; for (const [key, r] of Object.entries(K.num)) m[key] = r[3]; if (q === 'sym') m.m = 1; tuneSet(EVO.addMove(tn.st, m), true); tuneList(); } }, '+ ' + K.name))));
  else out.push(h('p', { class: 'hint' }, 'Four moves is the most. Take one off to add another.'));
  out.push(h('h3', {}, 'Whole shape'));
  const kind = I.sp && I.sp.kind, setK = key => x => Object.assign({}, tn.st, { [key]: x });
  if (st.art) { L.replaceChildren(...artTune(st, setK, out.slice(0, -1))); L.scrollTop = top; return; }
  if (I.sp && (kind === 'implicit' || kind === 'surface')) { const d0 = copy(C.domainOf ? C.domainOf(I.sp, (st.domain || {})[kind]) : Object.assign({}, I.sp.domain || {}, (st.domain || {})[kind] || {})); if (d0.x && d0.y) out.push(sl('Zoom', 100, 40, 250, 1, x => { const z = 100 / x, q = r => { const m = (+r[0] + +r[1]) / 2, w = (+r[1] - +r[0]) / 2 * z; return [m - w, m + w]; }; return Object.assign({}, tn.st, { domain: Object.assign({}, tn.st.domain, { [kind]: Object.assign({}, d0, { x: q(d0.x), y: q(d0.y) }) }) }); }, v => Math.round(v) + '%')); }
  if (st.fill_pct) out.push(sl('Size', +st.fill_pct, 50, 130, 1, setK('fill_pct'), v => Math.round(v) + '%'));
  out.push(sl('Turn', +st.rotate_deg || 0, -180, 180, 1, setK('rotate_deg'), deg), sl('Line width', +st.line_mm || 0.8, 0.5, 1.6, 0.05, setK('line_mm'), v => (Math.round(v * 100) / 100) + ' mm'));
  L.replaceChildren(...out); L.scrollTop = top;
}
function reset(idx, x) {      // always from the last kept shape, so a drag past another number can't swap or join them
  const K = EVO.info(tn.good).knobs, q = K[idx]; if (!q) return tn.st; if (!q.crit && K.some(o => o !== q && !o.p === !q.p && Math.abs(o.v - x) < 5e-4)) x += 0.002; return EVO.setKnob(tn.good, q, x);
}

// ---------- Blend: this design in one corner, another in the far corner, 7 in between
const mixes = new Map(); let mix = null;      // the sets of 7 seen for each pair, so a mix you only saw can be found again
function mixOf() { const k = D.cur + '|' + keyOf(mate.st) + '|' + [D.keep, D.easy].join(); if (!mixes.has(k)) { mixes.set(k, { sets: [], at: -1 }); if (mixes.size > 12) mixes.delete(mixes.keys().next().value); } return mix = mixes.get(k); }
function blendUI() {
  el.acts.replaceChildren(...[mate && !D.morph ? h('button', { class: 'chip xsq', id: 'xMixBack', 'aria-label': 'The 7 before these', onclick: () => blendGo(-1) }, icon('undo')) : null, act('xMate', 'moulds', mate ? 'Other' : 'Pick a design', mateSheet), mate ? act('xSwap', 'spark', D.morph ? 'Mix 7' : '7 more', () => { settle(); if (D.morph) { D.morph = false; setMode('blend'); } else blendGo(1); }) : null, mate && !D.morph ? act('xMorph', 'play', 'Slide', () => { D.morph = true; store(); setMode('blend'); }) : null].filter(Boolean));
  if (mate && D.morph) morphUI(); else if (mate) blendGo(); else { el.stage.replaceChildren(h('div', { class: 'xempty' }, h('p', {}, 'Cross this design with another one: a heart, an old step, one of your moulds, or a surprise.'), h('button', { class: 'big', id: 'xPickMate', onclick: mateSheet }, 'Pick a design to blend with'))); info('Blend takes two designs.'); }
}
// one long slider from this design to the other: stop anywhere, letting go keeps the place as a step
function morphUI() {
  const A = copy(cur().st), B = copy(mate.st), nmB = mate.note || 'the other'; let W = []; try { W = EVO.morph(A, B, judge); } catch (e) {}
  if (!W.length) { D.morph = false; UI().toast('These two can\'t slide into each other. Here are 7 mixes'); setMode('blend'); return; }
  let k = 0, t = 0; const cv = h('canvas', { class: 'xtcv', id: 'xMorphCv' }), a = h('canvas', {}), b = h('canvas', {}), rg = h('input', { type: 'range', min: 0, max: 100, step: 0.5, id: 'xMorphT', 'aria-label': 'From this design to the other' }); rg.value = 0;
  el.stage.replaceChildren(h('div', { class: 'xgl' }, h('div', { class: 'xpad' }, cv))); tn = { st: A, good: A, hist: [], name: 'between the two', cv, list: null, dirty: false, node: null, px: 260, raf: 0 };
  el.far.replaceChildren(h('div', { class: 'xmo' }, h('button', { 'aria-label': 'This design', onclick: () => set(0) }, a), rg, h('button', { 'aria-label': nmB, onclick: () => set(1) }, b))); later(a, A, 96); later(b, B, 96);
  const at = () => t <= 0.01 ? copy(A) : t >= 0.99 ? copy(B) : W[k].at(t), go = done => { t = +rg.value / 100; let st = null; try { st = at(); } catch (e) {} if (st) tuneSet(mine(Object.assign(take(A), take(st)), A), done); }, set = v => { rg.value = v * 100; go(true); };
  rg.oninput = () => go(false); rg.onchange = () => go(true);
  const chips = () => el.lean.replaceChildren(...W.map((w, i) => h('button', { class: 'chip' + (i === k ? ' on' : ''), 'data-way': i, onclick: () => { k = i; chips(); if (t > 0.01 && t < 0.99) go(true); else set(0.5); } }, cap(w.name)))); chips();
  tuneDraw(true); info('Slide from this one to the other. Stop where you like it.');
}
async function blendGo(way) {      // 1: new mixes (or the next set after going back), -1: the set before, none: the last set seen
  const M = mixOf(); M.sets = M.sets.filter(q => q.filter(Boolean).length > 3); M.at = Math.min(M.at + (way || 0), M.sets.length); if (M.at < 0) M.at = 0; const old = M.sets[M.at]; if (M.sets.length > 8) { M.sets.shift(); M.at--; }
  const bk = R.querySelector('#xMixBack'); if (bk) bk.disabled = M.at < 1;
  const me = ++run, alive = () => me === run && R, c = cur(); kids = old || []; const set = kids, { g, t } = tileGrid(false); el.stage.replaceChildren(g);
  fill(t[0], c.st, 'this one'); t[0].classList.add('mid'); fill(t[8], mate.st, mate.note || 'the other'); t[8].classList.add('mid'); t[0].onclick = () => peek(c.st, 'this one', null); t[8].onclick = mateSheet;
  info('Between the two orange ones: 7 mixes. Tap one you like.'); await wait(); if (!alive()) return; if (!old) M.sets[M.at] = set;
  const show = (i, k) => { if (!alive()) return; const b = t[i + 1]; if (!b || i > 6) return; set[i] = k; fill(b, k.st, k.note); b.classList.toggle('hard', k.hard === undefined ? k.hard = hard(k.st) : k.hard);
    const goTo = () => { addNode(k.st, k.note, D.cur); setMode('grow'); }; press(b, goTo, () => peek(k.st, k.note, goTo, k.why)); };
  if (old) old.forEach((k, i) => k && show(i, k)); else await EVO.blend(c.st, mate.st, ctx(0.5), 7, show, alive);
  if (alive()) t.forEach(b => { if (b.classList.contains('wait')) { b.classList.remove('wait'); b.disabled = true; } });
}
const mine = (st, me) => { const o = Object.assign({}, st); for (const k of ['ptype', 'ear', 'top', 'amp_mm', 'fill_pct', 'off_x', 'off_y', 'mirror', 'style']) if (me[k] !== undefined) o[k] = me[k]; return o; };      // a partner lends its picture, never its kind of piece
function mateSheet() {
  const L = [], c = cur(), okArt = st => !st.art || (ART.fits(st.art, c.st) && !ART.portrait(st)); D.liked.filter(l => okArt(l.st)).forEach(l => L.push(['Hearts', l.st, l.note || 'heart']));
  Object.values(D.nodes).filter(n => n.id !== D.cur && okArt(n.st)).sort((a, b) => b.t - a.t).slice(0, 12).forEach(n => L.push(['From the trail', n.st, n.note || 'step']));
  const db = window.MouldLib && window.MouldLib.db();
  if (db) for (const m of db.moulds) { const st = Object.assign({}, UI().DEF || {}, m.state || {}, { text: m.text || (m.state || {}).text }); if (!st.text && !st.baked && !st.art || !okArt(st)) continue; if (!st.baked && !st.art) try { C.parse(st.text); } catch (e) { continue; } for (const k of ['top', 'ptype', 'ear']) st[k] = c.st[k]; L.push(['Your moulds', take(ART.start(st)), m.name]); }
  sheet('Blend with', b => {
    b.append(h('button', { class: 'big alt', id: 'xSurprise', onclick: async () => { shut(); info('Finding a surprise…'); await starts1(); } }, icon('dice'), 'Surprise me'));
    let grp = '', grid; for (const [g, st, name] of L) { if (g !== grp) { grp = g; b.append(h('h3', {}, g)); b.append(grid = h('div', { class: 'xpick' })); }
      const cv = h('canvas', {}); grid.append(h('button', { onclick: () => { mate = { st: mine(st, c.st), note: name }; shut(); setMode('blend'); } }, cv, h('small', {}, name))); lazyIn(cv, st, 110); }
  });
}
async function starts1() { let got = null; const me = run; await starts((i, k) => { if (!got) got = k; }, () => me === run && !got && R); if (got) { mate = { st: got.st, note: 'surprise' }; setMode('blend'); } }

// ---------- sheets: bigger look, hearts, keep, whole trail
let SH = null, seen = null;
function lazyIn(cv, st, px) { if (!seen) seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); later(e.target, e.target._st, e.target._px); } }), { rootMargin: '200px' }); cv._st = st; cv._px = px; seen.observe(cv); }
function sheet(title, fillIn, back) {
  shut(); const b = h('div', { class: 'xbody' });
  SH = h('div', { class: 'xsheet', onclick: e => { if (e.target === SH) done(); } }, h('div', { class: 'xcard', role: 'dialog', 'aria-label': title }, h('div', { class: 'xsh' }, h('h2', {}, title), h('button', { class: 'chip', id: 'xDone', onclick: done }, 'Done')), b));
  SH._back = back; R.append(SH); fillIn(b); return b;
}
function shut() { if (SH) { SH.remove(); SH = null; } }
function done() { const b = SH && SH._back; shut(); if (b) b(); }
function peek(st, note, goTo, why, back) {
  sheet(cap(note) || 'This design', b => {
    const cv = h('canvas', { class: 'xpeek' }); b.append(cv); put(cv, st, Math.min(760, Math.round(R.clientWidth * 0.8 * Math.min(2.4, devicePixelRatio || 1))));
    const p = judge.pic(st), pr = p ? judge.press(p) : { ok: false };
    b.append(h('p', { class: 'hint' }, pr.ok ? (why && why !== note ? cap(why) + '. ' : '') + 'Looks easy to press.' : 'Has thin lines or tight gaps. It may stick or miss detail in clay.'));
    const like = act('xPeekHeart', 'heart', liked(st) ? 'Hearted' : 'Heart', () => { heart(st, note); like.replaceChildren(icon('heart'), liked(st) ? 'Hearted' : 'Heart'); like.classList.toggle('on', !!liked(st)); trail(); if (keyOf(st) === keyOf(shown())) info(cap(cur().note)); }, liked(st));
    b.append(h('div', { class: 'btns' }, goTo ? h('button', { class: 'big', id: 'xGo', onclick: () => { shut(); goTo(); } }, 'Go this way') : null, saveBtn('chip', () => st, () => back || goTo ? '' : famNow(), true), like, act('xPeekBlend', 'spark', 'Blend with…', () => { shut(); if (goTo) { mate = { st, note }; setMode('blend'); } else { setMode('blend'); mateSheet(); } })));
  }, back);
}
function heartsSheet() {
  sheet('Hearts', b => {
    if (!D.liked.length) { b.append(h('p', { class: 'hint' }, 'Nothing here yet. Tap the heart by the shape you are on, or hold any shape and heart it.')); return; }
    const g = h('div', { class: 'xpick' }); b.append(g);
    for (const l of D.liked) { const cv = h('canvas', {}); g.append(h('button', { onclick: () => peek(l.st, l.note || 'Heart', () => { const n = Object.values(D.nodes).find(n => keyOf(n.st) === keyOf(l.st)); if (n) go(n.id); else { settle(); addNode(l.st, l.note || 'from hearts', D.cur); setMode('grow'); } }, null, heartsSheet) }, cv, h('small', {}, l.note || ''))); lazyIn(cv, l.st, 180); }
  });
}
function keepSheet() {
  sheet('Lock parts of the shape', b => {
    b.append(h('p', { class: 'hint' }, 'What you turn on stays as it is. Everything else may change.'));
    const ear = cur().st.ptype === 'ear6';
    for (const g of EVO.GROUPS) if (cur().st.art ? ART.GROUPS.includes(g.k) : g.k !== 'outline' || ear) b.append(tog(g.name, g.hint, D.keep.includes(g.k), v => { D.keep = D.keep.filter(k => k !== g.k); if (v) D.keep.push(g.k); }, 'xk-' + g.k));
    b.append(h('h3', {}, 'New shapes'), tog('Easy to press', 'skip thin lines and tight gaps', D.easy, v => { D.easy = v; }, 'xEasy'), tog('Follow my taste', 'lean toward what you pick and heart', D.steer, v => { D.steer = v; }, 'xSteer'));
    if (D.taste) b.append(h('button', { class: 'chip', onclick: e => { D.taste = null; store(); e.target.remove(); UI().toast('Starting fresh on your taste'); } }, 'Forget my taste'));
  });
  const old = JSON.stringify([D.keep, D.easy, D.steer]), s0 = SH, w = setInterval(() => { if (SH === s0) return; clearInterval(w); if (R && old !== JSON.stringify([D.keep, D.easy, D.steer])) { settle(); store(); setMode(D.mode); } }, 120);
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
    b.append(h('button', { class: 'chip', id: 'xClear', onclick: e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to clear it all'; return; } const st = cur().st; D.nodes = {}; addNode(st, 'start', null); shut(); setMode(D.mode); UI().toast('Trail cleared. Hearts stay'); } }, 'Clear the trail'));
  });
}
async function use() {
  settle(); const st = cur().st;
  if (st.art) { if (busy) return; busy = true; info('Fixing thin spots…'); await wait(); await wait(); try { const o = ART.bake(st, true); if (R) close(); UI().useArt(o.art, { amp: o.amp_mm }); D.src = keyOf(take(ART.start(UI().state()))); storeNow(); UI().toast((o.mended ? 'Thin spots fixed. ' : '') + 'This is your design now. Undo brings the old one back'); } finally { busy = false; } return; }
  D.src = keyOf(st); close(); UI().useDesign(copy(st)); UI().toast('This is your design now. Save it on Finish. Undo brings the old one back');
}

const go1 = document.querySelector('#fromEvolve'); if (go1) go1.onclick = open;
window.MouldExplore = { open, close, back: () => { if (!R) return false; if (SH) done(); else close(); return true; }, data: () => D, peekState: () => cur() && cur().st };
})();
