/* Collections (Moulds page) and the year summary (Shop page).
   Collections: named sets of moulds, across types and groups. Each one shows its stock and sales,
   and gives listing text for all its pieces at once (copied, never posted).
   Year: sales, fees, costs, resin and profit for one calendar year, by type and by where it sold,
   and a spreadsheet file of it. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI, MM = () => window.MouldMoney, MK = () => window.MouldMarket;
const { h, chip, byId, today, money } = L.kit;
const $ = s => document.querySelector(s);
const hint = t => h('p', { class: 'hint' }, t);
const ALL = '\u0000all';                     // the "everything in stock" row
let openBulk = null, year = null;

// ---------- collections
function collections(DB) {
  const c = {};
  for (const m of DB.moulds) for (const n of m.colls || []) (c[n] = c[n] || []).push(m);
  return c;
}
function bulkText(list) {
  const mk = MK(); if (!mk) return '';
  return list.map(m => mk.listingText(m)).join('\n\n- - -\n\n');
}
function bulkPanel(list, what) {
  const ta = h('textarea', { class: 'listing', value: bulkText(list), style: 'min-height:240px;font-family:Bric,sans-serif' });
  return h('div', { class: 'ed' }, h('span', { class: 'fl' }, `Listing text for ${what} (${list.length}), one after another. Change anything, then copy.`), ta,
    h('div', { class: 'btns' }, chip('Copy all', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) { try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (e2) {} }
      UI.toast(ok ? 'Copied' : 'Could not copy. Press and hold the text to copy it.');
    }, 'on'), chip('Start again', () => { ta.value = bulkText(list); })));
}
function renderColls() {
  const DB = L.db(), host = $('#libColls'); if (!host) return;
  const cs = collections(DB), sold = {};
  for (const s of DB.sales) if (s.mouldId) sold[s.mouldId] = (sold[s.mouldId] || 0) + s.qty;
  const stocked = DB.moulds.filter(m => m.stock > 0).sort((a, b) => a.name.localeCompare(b.name));
  const row = (key, name, list, sub) => {
    const it = h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, name), h('small', {}, sub)),
      h('span', { style: 'display:flex;gap:6px' },
        key === ALL ? null : chip('Show', () => { $('#libFind').value = name; if (window.MouldNav) MouldNav.page('library'); L.renderAll(); $('#libList').scrollIntoView({ behavior: 'smooth', block: 'start' }); }),
        key === ALL ? null : chip('Etsy', () => window.MouldEtsy.set(name)),
        chip(openBulk === key ? 'Close' : 'Listings', () => { openBulk = openBulk === key ? null : key; renderColls(); }, openBulk === key ? 'on' : ''))));
    if (openBulk === key) it.append(list.length ? bulkPanel(list, key === ALL ? 'everything in stock' : name) : hint('Nothing here yet.'));
    return it;
  };
  const names = Object.keys(cs).sort((a, b) => a.localeCompare(b));
  host.replaceChildren(h('h2', {}, 'Collections'),
    hint('A collection is a set of moulds you sell together, like Spring or Wedding. Add a mould to one under Edit. Listings gives the text for all of them at once.'),
    row(ALL, 'Everything in stock', stocked, `${stocked.length} mould${stocked.length === 1 ? '' : 's'} · ${stocked.reduce((a, m) => a + m.stock, 0)} pieces`),
    ...names.map(n => {
      const list = cs[n].slice().sort((a, b) => a.name.localeCompare(b.name));
      const st = list.reduce((a, m) => a + m.stock, 0), sd = list.reduce((a, m) => a + (sold[m.id] || 0), 0);
      const types = [...new Set(list.map(m => UI.ptype(m.state || {}).name))].join(', ');
      return row(n, n, list, `${list.length} mould${list.length === 1 ? '' : 's'} (${types}) · ${st} in stock · ${sd} sold`);
    }),
    ...(names.length ? [] : [hint('No collections yet.')]));
}

// ---------- year summary
function yearData(DB, y) {
  const mm = MM(), set = mm.anyCosts(), d = { n: 0, sales: 0, fees: 0, cost: 0, resin: 0, type: {}, where: {}, month: {}, rows: [] };
  for (const s of DB.sales) {
    if (!s.date || s.date.slice(0, 4) !== y) continue;
    const m = byId(s.mouldId), t = (m ? mm.typeOf(m) : UI.PTYPES.pendant).name, tot = s.qty * s.price;
    const fee = mm.saleFee(s), cost = set ? s.qty * mm.saleCost(s) : 0;
    d.n += s.qty; d.sales += tot; d.fees += fee; d.cost += cost;
    for (const [map, k] of [[d.type, t], [d.where, s.where || 'Other'], [d.month, s.date.slice(0, 7)]]) {
      const o = map[k] || (map[k] = { n: 0, sales: 0, profit: 0 }); o.n += s.qty; o.sales += tot; o.profit += tot - fee - cost;
    }
    d.rows.push([s.date, s.name, t, s.where || '', s.qty, s.price, tot, fee, cost, tot - fee - cost]);
  }
  for (const r of DB.prints) if (r.date && r.date.slice(0, 4) === y) d.resin += mm.resinCost(r.ml);
  d.profit = d.sales - d.fees - d.cost - d.resin; d.set = set;
  d.rows.sort((a, b) => a[0].localeCompare(b[0]));
  return d;
}
function csvOf(y, d) {
  const r2 = v => typeof v === 'number' ? (Math.round(v * 100) / 100).toFixed(2) : v;
  const rows = [[`Mould Maker year ${y}`], ['Pieces sold', d.n], ['Sales', r2(d.sales)], ['Fees', r2(d.fees)], ['Cost of pieces sold', r2(d.cost)], ['Resin printed', r2(d.resin)], ['Profit', r2(d.profit)], [],
    ['Date', 'Item', 'Type', 'Where', 'Qty', 'Price each', 'Total', 'Fee', 'Cost', 'Profit']].concat(d.rows.map(r => r.map((v, i) => i >= 5 ? r2(v) : v)));
  return rows.map(r => r.map(v => { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n') + '\n';
}
function renderYear() {
  const DB = L.db(), host = $('#shopYear'); if (!host || !MM()) return;
  const ys = [...new Set(DB.sales.map(s => (s.date || '').slice(0, 4)).filter(Boolean).concat([today().slice(0, 4)]))].sort().reverse();
  if (!year || !ys.includes(year)) year = ys[0];
  const d = yearData(DB, year), dash = v => d.set ? money(v) : '–';
  const table = (map, head) => {
    const ks = Object.keys(map).sort((a, b) => map[b].sales - map[a].sales);
    return ks.length ? h('table', { class: 'money' }, h('tr', {}, h('th', {}, head), h('th', {}, 'Sold'), h('th', {}, 'Sales'), h('th', {}, 'Profit')),
      ks.map(k => h('tr', {}, h('td', {}, k), h('td', {}, map[k].n), h('td', {}, money(map[k].sales)), h('td', {}, dash(map[k].profit))))) : null;
  };
  const best = Object.entries(d.month).sort((a, b) => b[1].sales - a[1].sales)[0];
  const nice = k => new Date(k + '-15').toLocaleDateString(undefined, { month: 'long' });
  host.replaceChildren(h('h2', {}, 'Year'),
    h('div', { class: 'chips', style: 'margin:4px 0 8px' }, ys.map(y => chip(y, () => { year = y; renderYear(); }, y === year ? 'on' : ''))),
    h('div', { class: 'big3' },
      h('div', {}, h('b', {}, money(d.sales)), h('span', {}, `sales, ${d.n} piece${d.n === 1 ? '' : 's'}`)),
      h('div', {}, h('b', {}, dash(d.profit)), h('span', {}, 'profit')),
      h('div', {}, h('b', {}, best ? nice(best[0]) : '–'), h('span', {}, best ? `best month, ${money(best[1].sales)}` : 'best month'))),
    h('table', { class: 'money', style: 'margin-top:10px' },
      h('tr', {}, h('td', {}, 'Sales'), h('td', {}, money(d.sales))),
      h('tr', {}, h('td', {}, 'Fees'), h('td', {}, '−' + money(d.fees))),
      h('tr', {}, h('td', {}, 'Cost of pieces sold'), h('td', {}, d.set ? '−' + money(d.cost) : '–')),
      h('tr', {}, h('td', {}, 'Resin printed'), h('td', {}, '−' + money(d.resin))),
      h('tr', {}, h('td', {}, h('b', {}, 'Profit')), h('td', {}, h('b', {}, dash(d.profit))))),
    ...(d.set ? [] : [hint('Fill in Costs to see profit.')]),
    ...(d.n ? [h('div', { class: 'lbl', style: 'margin-top:12px' }, 'By type'), table(d.type, 'Type'),
      h('div', { class: 'lbl', style: 'margin-top:12px' }, 'By where it sold'), table(d.where, 'Where')] : [hint(`No sales in ${year} yet.`)]),
    h('button', { class: 'big ghost', style: 'margin-top:12px', onclick: () => {
      const msg = UI.sendFiles([[`mould-maker-year-${year}.csv`, 'text/csv', new TextEncoder().encode(csvOf(year, d))]], false); UI.toast(msg || 'Saved');
    } }, `Year ${year} as a spreadsheet (CSV)`),
    hint('A summary for your own records. Costs are what you set under Costs on the day of each sale.'));
}

window.MouldYear = { yearData, collections, bulkText };
L.hooks.push(renderColls, renderYear);
renderColls(); renderYear();
})();
