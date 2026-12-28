/* Shared by Bench, Moulds, a mould's page and Sell: clay pictures, where each mould is on the line
   print > press > bake > card > sell, and the bottom sheet. Everything is worked out from the saved data;
   the few new marks (skip, raw, carded, cardsMade, sale.cards) are extras that older versions ignore. */
(function () {
'use strict';
const LIB = () => window.MouldLib, UI = window.MouldUI, DB = () => LIB().db();

// ---------- pictures: his photo if there is one, else the pressed clay look, else the line sketch. Drawn when they come on screen
const done = new WeakMap(), jobs = []; let busy = false;
const stOf = m => Object.assign({}, UI.DEF || {}, m.state || {}, { text: m.text || (m.state && m.state.text) || '' });
function paint(m, px) {
  const key = m.state || m, had = done.get(key), tag = (m.text || '') + '|' + px;
  if (had && had.tag === tag) return had.cv;
  const cv = document.createElement('canvas'); cv.width = cv.height = px; let ok = false;
  try { const st = stOf(m); if (!st.art && window.MouldEvoView) { window.MouldEvoView.draw(cv, st, { look: 'clay' }); const d = cv.getContext('2d').getImageData(px >> 1, px >> 1, 1, 1).data; ok = d[3] > 0; } } catch (e) {}
  if (!ok) return null;
  done.set(key, { tag, cv }); return cv;
}
function put(c, src) { c.width = c.height = src.width; c.getContext('2d').drawImage(src, 0, 0); c.dataset.drawn = '1'; }
function work() {
  const j = jobs.shift(); if (!j) { busy = false; return; }
  if (j.c.isConnected) { const s = paint(j.m, j.px); if (s) put(j.c, s); else sketch(j.c, j.m); }
  setTimeout(work, 0);
}
function sketch(c, m) {
  const u = UI.sketch ? UI.sketch(Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' }), 240) : ''; if (!u) return;
  const i = new Image(); i.onload = () => { c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); c.dataset.drawn = '1'; }; i.src = u;
}
const eye = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; eye.unobserve(e.target); jobs.push(e.target._job); if (!busy) { busy = true; setTimeout(work, 0); } }), { rootMargin: '160px' });
function el(m, px = 200, cls = '') {
  const u = LIB() && (LIB().photos.get(m.id) || (window.MouldPieces && !m.piece ? window.MouldPieces.cover(m) : ''));
  if (u) { const i = new Image(); i.src = u; i.alt = ''; i.className = 'pic ' + cls; return i; }
  const c = document.createElement('canvas'); c.width = c.height = 8; c.className = 'pic ' + cls; c.setAttribute('aria-hidden', 'true');
  const had = done.get(m.state || m); if (had && had.tag === (m.text || '') + '|' + px) put(c, had.cv); else { c._job = { c, m, px }; eye.observe(c); }
  return c;
}
window.MouldPic = { el };

// ---------- the line
const SEEDED = ['Old designs', 'New pattern types', 'New 40 picks'], NEW_DAYS = 30, SPOTS = 12, KEYP = 'mould.plates';
let plates = []; try { plates = JSON.parse(localStorage.getItem(KEYP) || '[]'); if (!Array.isArray(plates)) plates = []; } catch (e) {}
const keepPlates = () => { try { localStorage.setItem(KEYP, JSON.stringify(plates)); } catch (e) {} };
const has = m => !!(m.text || (m.state && (m.state.text || m.state.baked || m.state.art)));
const plateOf = id => plates.find(p => p.items.some(i => i.id === id));
const num = v => Math.max(0, +v || 0);
function printed(m) { return DB().prints.some(r => r.kind === 'insert' && r.mouldId === m.id && r.result !== 'Failed'); }
const isNew = m => has(m) && !m.skip && !m.inserts && !m.stock && !SEEDED.includes(m.group) && Date.now() - (m.created || 0) < NEW_DAYS * 864e5
  && !plateOf(m.id) && !printed(m) && !DB().presses.some(p => p.mouldId === m.id) && !DB().sales.some(s => s.mouldId === m.id);
const toPrint = () => DB().moulds.filter(isNew).sort((a, b) => (b.created || 0) - (a.created || 0));
const toPress = () => DB().moulds.filter(m => m.inserts > 0 && !(m.stock > 0)).sort((a, b) => (b.updated || 0) - (a.updated || 0));
const rawList = () => DB().presses.filter(p => p.raw && p.good > 0);
const rawN = () => rawList().reduce((a, p) => a + p.good, 0);
const carded = m => Math.min(num(m.carded), num(m.stock));
const rawOf = m => rawList().reduce((a, p) => a + (p.mouldId === m.id ? p.good : 0), 0);
const noCard = m => Math.max(0, num(m.stock) - carded(m) - rawOf(m));      // baked and still without a card
const toCard = () => DB().moulds.filter(m => noCard(m) > 0).sort((a, b) => a.name.localeCompare(b.name));
const inStock = () => DB().moulds.filter(m => m.stock > 0).sort((a, b) => a.name.localeCompare(b.name));
const sum = (L, f) => L.reduce((a, x) => a + f(x), 0);
const counts = () => ({ print: toPrint().length, press: toPress().length, bake: rawN(), card: sum(toCard(), noCard), sell: sum(inStock(), m => m.stock) });
function addCards(m, n) { m.carded = Math.min(num(m.stock), carded(m) + n); m.cardsMade = num(m.cardsMade) + n; }
// a sale takes pieces off stock, with their cards; taking it back returns both
function take(m, q, rec) { const c = Math.min(q, carded(m)); m.stock = Math.max(0, num(m.stock) - q); m.carded = Math.max(0, num(m.carded) - c); if (rec && c) rec.cards = c; if (window.MouldPieces) window.MouldPieces.take(m, rec); }
function give(m, q, rec) { m.stock = num(m.stock) + q; if (rec && rec.cards) m.carded = num(m.carded) + rec.cards; if (window.MouldPieces) window.MouldPieces.give(m, rec); }
const cardsMade = m => Math.max(num(m.cardsMade), carded(m));
window.MouldStage = { counts, isNew, toPrint, toPress, rawList, rawN, carded, noCard, toCard, inStock, addCards, take, give, cardsMade, plateOf, SPOTS,
  plates: () => plates, addPlate(p) { plates.unshift(p); plates = plates.slice(0, 6); keepPlates(); }, dropPlate(p) { plates = plates.filter(x => x !== p && x.id !== p.id); keepPlates(); } };

// ---------- bottom sheet: one at a time, closed by the dark part, the grip, or Back
let S = null, was = null;
function close() { if (!S) return false; const s = S; S = null; s.remove(); document.body.classList.remove('shopen'); if (was && was.isConnected) was.focus({ preventScroll: true }); return true; }
function open(label, ...kids) {
  close(); was = document.activeElement; const t = document.getElementById('toast'); if (t) t.classList.remove('on');
  const grip = document.createElement('button'); grip.className = 'grip'; grip.setAttribute('aria-label', 'Close'); grip.onclick = close;
  const card = document.createElement('div'); card.className = 'shcard'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', label); card.tabIndex = -1;
  card.append(grip, ...kids.flat().filter(Boolean));
  S = document.createElement('div'); S.className = 'shback'; S.id = 'sheet'; S.onclick = e => { if (e.target === S) close(); }; S.append(card);
  document.body.append(S); document.body.classList.add('shopen'); card.focus({ preventScroll: true });
  let y0 = null; grip.onpointerdown = e => { y0 = e.clientY; }; grip.onpointermove = e => { if (y0 !== null && e.clientY - y0 > 60) { y0 = null; close(); } };
  return card;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S) close(); });
window.MouldSheet = { open, close };
})();
