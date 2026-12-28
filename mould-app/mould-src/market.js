/* Tap to sell: tap a piece for each one sold, then Sold records it (stock and cards go down). It sits on the Sell page,
   with a full-screen version for a market table. Undo takes the last sale back. Nothing leaves the phone. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI, MM = () => window.MouldMoney;
const { h, chip, byId, today, uid, money, WHERE } = L.kit;
const $ = s => document.querySelector(s);
const hint = t => h('p', { class: 'hint' }, t);
let basket = {};                       // mould id -> count
let lastBatch = null;                  // { ids: [sale ids] }
let open = false;

const WKEY = 'mould.where'; let where = localStorage.getItem(WKEY) || 'Market'; if (!WHERE.includes(where)) where = 'Market';
function todayTotals(DB) {
  const t = today(), ss = DB.sales.filter(s => s.date === t && (!open || s.where === 'Market'));
  return { n: ss.reduce((a, s) => a + s.qty, 0), sum: ss.reduce((a, s) => a + s.qty * s.price, 0) };
}

function tidy() { for (const id of Object.keys(basket)) { const m = byId(id); if (!m || basket[id] <= 0) delete basket[id]; else basket[id] = Math.min(basket[id], m.stock); if (!basket[id]) delete basket[id]; } }
const inBasket = () => Object.values(basket).reduce((a, v) => a + v, 0);
const basketSum = () => Object.entries(basket).reduce((a, [id, q]) => a + q * ((byId(id) || {}).price || 0), 0);
function renderCard() {
  const DB = L.db(), host = $('#shopMarket'); if (!host) return;
  tidy(); const t = todayTotals(DB), list = window.MouldStage.inStock(), n = inBasket();
  const top = $('#sellToday'); if (top) top.textContent = t.n ? `Today: ${t.n} sold, ${money(t.sum)}` : 'No sales yet today';
  host.replaceChildren();
  if (!list.length && !lastBatch) { host.append(h('div', { class: 'card' }, hint('Nothing in stock. Press some on the Bench first.'))); }
  else {
    host.append(h('div', { class: 'chips', style: 'margin:4px 0' }, WHERE.map(w => chip(w, () => { where = w; localStorage.setItem(WKEY, w); renderCard(); }, w === where ? 'on' : ''))),
      h('div', { class: 'sgrid' }, list.map(m => { const q = basket[m.id] || 0, left = m.stock - q;
        return h('button', { class: 'stile' + (q ? ' on' : ''), 'aria-label': `${m.name}, ${left} left` + (q ? `, ${q} picked` : ''), onclick: () => { if (left <= 0) { UI.toast(`No more ${m.name} in stock`); return; } basket[m.id] = q + 1; renderCard(); } },
          h('span', { class: 'shot' }, window.MouldPic.el(m)), q ? h('span', { class: 'cnt' }, String(q)) : null, h('b', {}, m.name), h('small', {}, (m.price ? money(m.price) : 'no price') + `, ${left} left`)); })));
    if (n) host.append(h('div', { class: 'till' }, ...lines(renderCard), h('div', { class: 'split' }, h('button', { class: 'big', onclick: sold }, `Sold ${n} for ${money(basketSum())}`), chip('Clear', () => { basket = {}; renderCard(); }))));
    else if (lastBatch) host.append(h('div', { class: 'till' }, chip('Undo last sale', undo)));
  }
  host.append(h('button', { class: 'big alt', onclick: () => { open = true; renderScreen(); } }, 'Open market screen'));
  if (open) renderScreen();
}
const lines = again => Object.entries(basket).map(([id, q]) => { const m = byId(id); return h('div', { class: 'bline' },
  h('span', {}, `${q} × ${m.name}`), h('span', {}, money(q * (m.price || 0))),
  h('button', { class: 'chip', 'aria-label': 'Take one out', onclick: () => { basket[id] = q - 1; again(); } }, '−')); });

function renderScreen() {
  let scr = $('#market');
  if (!open) { if (scr) scr.remove(); document.body.style.overflow = ''; return; }
  if (!scr) { scr = h('div', { id: 'market', class: 'market' }); document.body.append(scr); }
  document.body.style.overflow = 'hidden';
  const DB = L.db(), t = todayTotals(DB);
  tidy();
  const list = DB.moulds.filter(m => m.stock > 0 || basket[m.id]).sort((a, b) => a.name.localeCompare(b.name));
  const n = inBasket(), sum = basketSum();
  const tiles = list.map(m => {
    const q = basket[m.id] || 0, left = m.stock - q;
    return h('button', { class: 'mtile' + (q ? ' on' : ''), disabled: left <= 0 && !q, onclick: () => {
      if (left <= 0) { UI.toast(`No more ${m.name} in stock`); return; }
      basket[m.id] = q + 1; renderScreen();
    } },
      h('span', { class: 'shot' }, window.MouldPic.el(m)),
      q ? h('span', { class: 'cnt' }, String(q)) : null,
      h('b', {}, m.name), h('small', {}, (m.price ? money(m.price) : 'no price') + ` · ${left} left`));
  });
  scr.replaceChildren(
    h('div', { class: 'mhead' }, h('h1', {}, 'Market'), h('span', { class: 'muted' }, t.n ? `Today: ${t.n} sold · ${money(t.sum)}` : 'No market sales today yet'),
      h('button', { class: 'chip', onclick: () => { open = false; renderScreen(); L.renderAll(); } }, 'Close')),
    list.length ? h('div', { class: 'mgrid' }, tiles) : hint('Nothing in stock. Press some on the Bench first.'),
    h('div', { class: 'mbar' },
      n ? h('div', {}, lines(renderScreen)) : hint(lastBatch ? 'Sale recorded. Tap Undo if that was a mistake.' : 'Tap a pendant to add it.'),
      h('div', { class: 'two' },
        n ? chip('Clear', () => { basket = {}; renderScreen(); }) : lastBatch ? chip('Undo last sale', undo) : h('span'),
        h('button', { class: 'big', disabled: !n, onclick: sold }, n ? `Sold ${n} · ${money(sum)}` : 'Sold'))));
}

function sold() {
  const DB = L.db(), d = today(), batch = { ids: [] };
  for (const [id, q] of Object.entries(basket)) {
    const m = byId(id); if (!m || !q) continue;
    let rec = { id: uid(), date: d, mouldId: m.id, name: m.name, qty: q, price: m.price || 0, where: open ? 'Market' : where, note: '' };
    if (MM()) rec = MM().stamp(rec, m);
    DB.sales.push(rec); window.MouldStage.take(m, q, rec);
    batch.ids.push(rec.id);
  }
  const n = Object.values(basket).reduce((a, v) => a + v, 0), sum = DB.sales.filter(s => batch.ids.includes(s.id)).reduce((a, s) => a + s.qty * s.price, 0);
  basket = {}; lastBatch = batch; L.save(); L.renderAll();
  UI.toast(`Sold ${n} for ${money(sum)}`);
}
function undo() {
  if (!lastBatch) return;
  const DB = L.db();
  for (const s of DB.sales) if (lastBatch.ids.includes(s.id)) { const m = byId(s.mouldId); if (m) window.MouldStage.give(m, s.qty, s); }
  DB.sales = DB.sales.filter(s => !lastBatch.ids.includes(s.id));
  lastBatch = null; L.save(); L.renderAll(); UI.toast('Took the last sale back');
}

// ---------- listing text for a mould, to paste into Ko-fi or anywhere else (copied, never posted)
function plainFormula(s) { return (s || '').replace(/\^\{([^}]*)\}/g, (a, x) => x.length > 1 ? `^(${x})` : '^' + x).replace(/_\{([^}]*)\}/g, '_$1'); }
function listingText(m) {
  const f = plainFormula(UI.formulaOf ? UI.formulaOf(m) : (m.card || m.text || (m.state && m.state.text)));
  const clay = (m.clay || (m.state && m.state.clay) || 'Polymer clay').toLowerCase();
  const pt = UI.ptype(m.state || {});
  return [`${m.name}: handmade clay ${pt.pair ? 'earrings' : pt.one}`, '',
    `Each ${pt.one} is pressed by hand in a mould I designed from a math formula` + (f ? ':' : '.'), ...(f ? [f] : []), '',
    ...(m.size ? [`Size: about ${m.size[0]} x ${m.size[1]} mm.`] : []),
    `Made from ${clay}.`,
    ...(m.price ? [`Price: ${money(m.price)}`] : []),
    ...(m.stock > 1 ? [`${m.stock} available.`] : m.stock === 1 ? ['One available.'] : []), '',
    'Made by hand, so each one is a little different.'].join('\n');
}
async function copyText(ta) {
  try { await navigator.clipboard.writeText(ta.value); return true; } catch (e) {}
  try { ta.focus(); ta.select(); return document.execCommand('copy'); } catch (e) { return false; }
}
function listingPanel(m) {
  const ta = h('textarea', { class: 'listing', value: listingText(m), style: 'min-height:200px;font-family:Bric,sans-serif' });
  return h('div', { class: 'ed' }, h('span', { class: 'fl' }, 'Listing text (change anything, then copy and paste it into Ko-fi or wherever you sell)'), ta,
    h('div', { class: 'btns' }, chip('Copy', async () => { UI.toast(await copyText(ta) ? 'Copied' : 'Could not copy. Press and hold the text to copy it.'); }, 'on'),
      chip('Start again', () => { ta.value = listingText(m); })));
}

window.MouldMarket = { listingPanel, listingText, copyText, plainFormula };
L.hooks.push(renderCard);
L.renderAll();                         // Listing chips and this card appear at once
})();
