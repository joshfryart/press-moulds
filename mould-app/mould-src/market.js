/* Market day: a full-screen till. Tap a pendant to put it in the basket, tap Sold to record the sale
   (Where = Market, stock goes down). Undo takes the last sale back. Nothing leaves the phone. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI, MM = () => window.MouldMoney;
const { h, chip, byId, today, uid, money } = L.kit;
const $ = s => document.querySelector(s);
const hint = t => h('p', { class: 'hint' }, t);
let basket = {};                       // mould id -> count
let lastBatch = null;                  // { ids: [sale ids], stock: { mouldId: qty } }
let open = false;

const picture = m => L.photos.get(m.id) || (UI.sketch ? UI.sketch(Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' }), 200) : '');
function todayTotals(DB) {
  const t = today(), ss = DB.sales.filter(s => s.date === t && s.where === 'Market');
  return { n: ss.reduce((a, s) => a + s.qty, 0), sum: ss.reduce((a, s) => a + s.qty * s.price, 0) };
}

function renderCard() {
  const DB = L.db(), host = $('#shopMarket'); if (!host) return;
  const t = todayTotals(DB);
  host.replaceChildren(h('h2', {}, 'Market day'),
    hint('A big-button screen for selling at a market. Tap a piece for each one sold, then tap Sold.' + (t.n ? ` Today so far: ${t.n} sold, ${money(t.sum)}.` : '')),
    h('button', { class: 'big', onclick: () => { open = true; renderScreen(); } }, 'Open market screen'));
  if (open) renderScreen();
}

function renderScreen() {
  let scr = $('#market');
  if (!open) { if (scr) scr.remove(); document.body.style.overflow = ''; return; }
  if (!scr) { scr = h('div', { id: 'market', class: 'market' }); document.body.append(scr); }
  document.body.style.overflow = 'hidden';
  const DB = L.db(), t = todayTotals(DB);
  for (const id of Object.keys(basket)) { const m = byId(id); if (!m || basket[id] <= 0) delete basket[id]; else basket[id] = Math.min(basket[id], m.stock); if (!basket[id]) delete basket[id]; }
  const list = DB.moulds.filter(m => m.stock > 0 || basket[m.id]).sort((a, b) => a.name.localeCompare(b.name));
  const n = Object.values(basket).reduce((a, v) => a + v, 0);
  const sum = Object.entries(basket).reduce((a, [id, q]) => a + q * ((byId(id) || {}).price || 0), 0);
  const tiles = list.map(m => {
    const q = basket[m.id] || 0, left = m.stock - q, pic = picture(m);
    return h('button', { class: 'mtile' + (q ? ' on' : ''), disabled: left <= 0 && !q, onclick: () => {
      if (left <= 0) { UI.toast(`No more ${m.name} in stock`); return; }
      basket[m.id] = q + 1; renderScreen();
    } },
      pic ? h('img', { src: pic, alt: '' }) : h('div', { class: 'noimg' }, m.name.slice(0, 1)),
      q ? h('span', { class: 'cnt' }, String(q)) : null,
      h('b', {}, m.name), h('small', {}, (m.price ? money(m.price) : 'no price') + ` · ${left} left`));
  });
  const lines = Object.entries(basket).map(([id, q]) => { const m = byId(id); return h('div', { class: 'bline' },
    h('span', {}, `${q} × ${m.name}`), h('span', {}, money(q * (m.price || 0))),
    h('button', { class: 'chip', 'aria-label': 'Take one out', onclick: () => { basket[id] = q - 1; renderScreen(); } }, '−')); });
  scr.replaceChildren(
    h('div', { class: 'mhead' }, h('h1', {}, 'Market'), h('span', { class: 'muted' }, t.n ? `Today: ${t.n} sold · ${money(t.sum)}` : 'No market sales today yet'),
      h('button', { class: 'chip', onclick: () => { open = false; renderScreen(); L.renderAll(); } }, 'Close')),
    list.length ? h('div', { class: 'mgrid' }, tiles) : hint('Nothing in stock. Add pressed pieces on the Make page first.'),
    h('div', { class: 'mbar' },
      n ? h('div', {}, lines) : hint(lastBatch ? 'Sale recorded. Tap Undo if that was a mistake.' : 'Tap a pendant to add it.'),
      h('div', { class: 'two' },
        n ? chip('Clear', () => { basket = {}; renderScreen(); }) : lastBatch ? chip('Undo last sale', undo) : h('span'),
        h('button', { class: 'big', disabled: !n, onclick: sold }, n ? `Sold ${n} · ${money(sum)}` : 'Sold'))));
}

function sold() {
  const DB = L.db(), d = today(), batch = { ids: [], stock: {} };
  for (const [id, q] of Object.entries(basket)) {
    const m = byId(id); if (!m || !q) continue;
    let rec = { id: uid(), date: d, mouldId: m.id, name: m.name, qty: q, price: m.price || 0, where: 'Market', note: '' };
    if (MM()) rec = MM().stamp(rec, m);
    DB.sales.push(rec); m.stock = Math.max(0, m.stock - q);
    batch.ids.push(rec.id); batch.stock[m.id] = q;
  }
  const n = Object.values(basket).reduce((a, v) => a + v, 0), sum = DB.sales.filter(s => batch.ids.includes(s.id)).reduce((a, s) => a + s.qty * s.price, 0);
  basket = {}; lastBatch = batch; L.save(); L.renderAll();
  UI.toast(`Sold ${n} for ${money(sum)}`);
}
function undo() {
  if (!lastBatch) return;
  const DB = L.db();
  DB.sales = DB.sales.filter(s => !lastBatch.ids.includes(s.id));
  for (const [id, q] of Object.entries(lastBatch.stock)) { const m = byId(id); if (m) m.stock += q; }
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

window.MouldMarket = { listingPanel, listingText };
L.hooks.push(renderCard);
L.renderAll();                         // Listing chips and this card appear at once
})();
