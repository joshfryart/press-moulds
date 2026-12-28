/* Money on the Shop page: what each pendant costs to make, profit per sale and per month, best sellers,
   moulds running low, and importing sales from a spreadsheet file (for example a Ko-fi export). */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI;
const { h, chip, field, byId, today, uid, money, WHERE } = L.kit;
const $ = s => document.querySelector(s);
const PLAIN = WHERE.filter(w => w !== 'Etsy');   // places with one simple fee
const hint = t => h('p', { class: 'hint' }, t);
const DEF = { clayPrice: 0, clayGrams: 56, cord: 0, findings: 0, magnet: 0, card: 0, pack: 0, other: 0, resinPrice: 0, resinMl: 1000, low: 2, margin: 50, fees: {} };
// Etsy's fees for a shop in Canada (Dec 2026), with 15% HST: Etsy adds that to its fees, but not to its share and the card fee when the buyer paid GST/HST.
const ETSY = { list: 0.2, rate: 1.4339, share: 6.5, reg: 0.5, card: 3, cardAway: 4, fixed: 0.25, ad: 15, hst: 15 }, LEATHER = { paid: 0, yards: 0, inches: 36 };
const COST_KEYS = ['clayPrice', 'cord', 'findings', 'magnet', 'card', 'pack', 'other'];

// ---------- costs
function costs() {
  const DB = L.db();
  if (!DB.costs || typeof DB.costs !== 'object') DB.costs = {};
  for (const k of Object.keys(DEF)) if (!(k in DB.costs)) DB.costs[k] = k === 'fees' ? {} : DEF[k];
  if (!DB.costs.fees || typeof DB.costs.fees !== 'object') DB.costs.fees = {};
  DB.costs.etsy = Object.assign({}, ETSY, DB.costs.etsy); DB.costs.leather = Object.assign({}, LEATHER, DB.costs.leather);
  return DB.costs;                      // the same object every time, so edits always land in it
}
const num = v => +v || 0;
const anyCosts = () => { const c = costs(); return COST_KEYS.some(k => num(c[k]) > 0); };
const typeOf = m => UI.ptype((m && m.state) || {});
function costOf(m) {                    // cost to make one piece (a pair of earrings counts as one) from this mould
  const c = costs(), t = typeOf(m), g = num(m && m.clay_g) * (t.pair ? 2 : 1);
  const clay = c.clayGrams > 0 ? g * num(c.clayPrice) / num(c.clayGrams) : 0;
  return clay + (t.cord ? num(c.cord) : 0) + (t.nofind ? 0 : num(c.findings) * (t.pair ? 2 : 1)) + (t.tool === 'magnet' ? num(c.magnet) : 0)
    + num(c.card) + num(c.pack) + num(c.other);
}
// price that leaves the profit you want (a share of the price) after the biggest fee you pay
function priceFor(m, on) {
  const c = costs(), e = c.etsy, etsy = on === 'Etsy', cost = costOf(m) + (etsy && costOf(m) > 0 ? num(e.list) * num(e.rate) * (1 + num(e.hst) / 100) + num(e.fixed) : 0),
    fee = etsy ? num(e.share) + num(e.card) + num(e.reg) * (1 + num(e.hst) / 100) : Math.max(0, ...PLAIN.map(w => num(c.fees[w]))), want = Math.min(Math.max(num(c.margin), 0), 90);
  const left = 1 - want / 100 - fee / 100;
  if (left <= 0.05 || !(cost > 0)) return null;
  return { price: Math.ceil(cost / left * 2) / 2, cost, fee, want };
}
const feePct = where => num(costs().fees[where]);
const saleCost = s => s.cost != null ? s.cost : costOf(byId(s.mouldId));
const cents = v => Math.round(v * 100) / 100;
function etsyFees(s) {                  // each fee in cents, the way Etsy bills it
  const e = costs().etsy, t = s.qty * s.price + num(s.ship), pc = v => cents(t * num(v) / 100);
  const f = { list: cents(s.qty * num(e.list) * num(e.rate)), share: pc(e.share), card: cents(t * num(s.buyer === 'abroad' ? e.cardAway : e.card) / 100 + num(e.fixed)), reg: pc(e.reg), ad: s.ad ? pc(e.ad) : 0 };
  f.hst = cents((f.list + f.reg + f.ad + (s.buyer && s.buyer !== 'ca' ? f.share + f.card : 0)) * num(e.hst) / 100); return f;
}
const addUp = o => cents(Object.values(o).reduce((a, v) => a + num(v), 0));
const saleFee = s => s.fees ? addUp(s.fees) : s.where === 'Etsy' && s.feePct == null ? addUp(etsyFees(s)) : (s.feePct != null ? s.feePct : feePct(s.where)) / 100 * s.qty * s.price;
const saleProfit = s => s.qty * s.price - s.qty * saleCost(s) - saleFee(s);
function stamp(rec, m, was) {           // keep the cost and fee of the day with the sale, once costs are set; Etsy's fees are always known
  if (rec.where === 'Etsy') rec.fees = was && was.fees && ['qty', 'price', 'ship', 'buyer', 'ad', 'where'].every(k => (was[k] || 0) === (rec[k] || 0)) ? was.fees : etsyFees(rec);
  if (!anyCosts()) return rec;
  rec.cost = Math.round(costOf(m) * 10000) / 10000; if (rec.where !== 'Etsy') rec.feePct = feePct(rec.where);
  return rec;
}
function breakdown(rec, m, was) {        // an Etsy sale line by line, down to the profit
  const e = costs().etsy, r = stamp(Object.assign({}, rec), m, was), f = r.fees, set = anyCosts(), made = set ? r.qty * costOf(m) : 0, t = r.qty * r.price;
  const row = (a, v, sub, cls) => h('tr', { class: cls || '' }, h('td', {}, a, sub ? h('small', {}, sub) : null), h('td', {}, v)), less = v => '−' + money(v);
  return h('table', { class: 'sum', id: 'saleSum' }, row(`${r.qty} piece${r.qty === 1 ? '' : 's'}`, money(t)), row('Etsy listing', less(f.list), `${num(e.list).toFixed(2)} USD at ${num(e.rate)}`), row('Etsy’s share', less(f.share), num(e.share) + '%'),
    row('Card fee', less(f.card), `${num(r.buyer === 'abroad' ? e.cardAway : e.card)}% + ${num(e.fixed).toFixed(2)}`), row('Regulatory fee', less(f.reg), num(e.reg) + '%'), f.ad ? row('Etsy ad', less(f.ad), num(e.ad) + '%') : null, f.hst ? row('HST on the fees', less(f.hst), num(e.hst) + '%') : null,
    set ? row('Cost to make', less(made)) : null, row(set ? 'Profit' : 'Left after fees', money(t - addUp(f) - made), r.ship ? 'Counts the shipping they paid as spent on postage' : '', 'tot'));
}
const resinCost = ml => num(costs().resinMl) > 0 ? num(ml) * num(costs().resinPrice) / num(costs().resinMl) : 0;

// ---------- money card: this month, by month, best sellers, running low
function renderMoney() {
  const DB = L.db(), host = $('#shopMoney'); if (!host) return;
  const c = costs(), set = anyCosts(), month = today().slice(0, 7);
  host.replaceChildren(h('h2', {}, 'Money'));
  if (!set) host.append(hint('Fill in Costs in Settings (gear, top right) to see profit. Until then this shows sales only.'));
  const months = {};
  for (const s of DB.sales) {
    const k = s.date.slice(0, 7), o = months[k] || (months[k] = { n: 0, sales: 0, profit: 0, resin: 0 });
    o.n += s.qty; o.sales += s.qty * s.price; o.profit += saleProfit(s);
  }
  for (const r of DB.prints) { const k = r.date.slice(0, 7), o = months[k] || (months[k] = { n: 0, sales: 0, profit: 0, resin: 0 }); o.resin += resinCost(r.ml); }
  const cur = months[month] || { n: 0, sales: 0, profit: 0, resin: 0 };
  host.append(h('div', { class: 'big3' },
    h('div', {}, h('b', {}, money(cur.sales)), h('span', {}, `sales this month, ${cur.n} piece${cur.n === 1 ? '' : 's'}`)),
    h('div', {}, h('b', {}, set ? money(cur.profit) : '–'), h('span', {}, 'profit this month')),
    h('div', {}, h('b', {}, money(cur.resin)), h('span', {}, 'resin printed this month'))));
  const keys = Object.keys(months).sort().reverse().slice(0, 12);
  if (keys.length) {
    const nice = k => new Date(k + '-15').toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    host.append(h('div', { class: 'lbl', style: 'margin-top:12px' }, 'By month'),
      h('table', { class: 'money' }, h('tr', {}, h('th', {}, 'Month'), h('th', {}, 'Sold'), h('th', {}, 'Sales'), h('th', {}, 'Profit')),
        keys.map(k => { const o = months[k]; return h('tr', {}, h('td', {}, nice(k)), h('td', {}, o.n), h('td', {}, money(o.sales)), h('td', {}, set ? money(o.profit - o.resin) : '–')); })),
      ...(set ? [hint('Profit is sales less the cost of each piece sold, fees and resin printed that month.')] : []));
  }
  // by product type: stock on hand and all sales
  const types = {};
  const tOf = m => (m ? typeOf(m) : UI.PTYPES.pendant).name;
  for (const m of DB.moulds) { const o = types[tOf(m)] || (types[tOf(m)] = { stock: 0, n: 0, sales: 0, profit: 0 }); o.stock += m.stock; }
  for (const s of DB.sales) { const k = tOf(byId(s.mouldId)), o = types[k] || (types[k] = { stock: 0, n: 0, sales: 0, profit: 0 }); o.n += s.qty; o.sales += s.qty * s.price; o.profit += saleProfit(s); }
  const tk = Object.keys(types).filter(k => types[k].stock || types[k].n);
  if (tk.length > 1 || (tk.length === 1 && tk[0] !== 'Pendant')) host.append(h('div', { class: 'lbl', style: 'margin-top:12px' }, 'By type'),
    h('table', { class: 'money' }, h('tr', {}, h('th', {}, 'Type'), h('th', {}, 'In stock'), h('th', {}, 'Sold'), h('th', {}, 'Sales'), h('th', {}, 'Profit')),
      tk.sort((a, b) => types[b].sales - types[a].sales).map(k => { const o = types[k]; return h('tr', {}, h('td', {}, k), h('td', {}, o.stock), h('td', {}, o.n), h('td', {}, money(o.sales)), h('td', {}, set ? money(o.profit) : '–')); })),
    hint('All sales so far. A pair of earrings counts as one.'));
  const sold = {};
  for (const s of DB.sales) { const k = s.mouldId || 'n:' + s.name, o = sold[k] || (sold[k] = { name: s.name, n: 0, sales: 0, profit: 0 }); o.n += s.qty; o.sales += s.qty * s.price; o.profit += saleProfit(s); }
  const best = Object.values(sold).sort((a, b) => b.n - a.n || b.sales - a.sales).slice(0, 5);
  if (best.length) host.append(h('div', { class: 'lbl', style: 'margin-top:12px' }, 'Best sellers'),
    ...best.map((o, i) => h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, `${i + 1}. ${o.name}`), h('small', {}, `${o.n} sold · ${money(o.sales)}` + (set ? ` · ${money(o.profit)} profit` : '')))))));
  const made = id => DB.presses.some(p => p.mouldId === id);
  const low = DB.moulds.filter(m => m.stock <= num(c.low) && (sold[m.id] || made(m.id))).sort((a, b) => a.stock - b.stock || ((sold[b.id] || {}).n || 0) - ((sold[a.id] || {}).n || 0));
  host.append(h('div', { class: 'lbl', style: 'margin-top:12px' }, `Running low: ${low.length}`), low.length ? window.MouldStock.strip(low) : hint('Nothing is running low.'),
    hint(`Made or sold before, with ${num(c.low)} or fewer left. Change that number under Costs in Settings.`));
}

// ---------- costs card
function renderCosts() {
  const DB = L.db(), host = $('#shopCosts'); if (!host) return;
  const c = costs();
  const inp = (k, step = '0.01') => { const e = h('input', { type: 'number', inputMode: 'decimal', step, min: '0', value: num(c[k]) || '' }); e.oninput = e.onchange = () => { costs()[k] = parseFloat(e.value) || 0; L.save(); renderMoney(); showEach(); }; return e; };
  const each = h('p', { class: 'hint' });
  const showEach = () => {
    const ms = DB.moulds.filter(m => m.clay_g), avg = ms.length ? ms.reduce((a, m) => a + costOf(m), 0) / ms.length : costOf({});
    const miss = DB.moulds.filter(m => !m.clay_g).length;
    each.textContent = `A piece costs about ${money(avg)} to make` + (ms.length > 1 ? ' on average' : '') + '.' +
      (miss ? ` ${miss} mould${miss === 1 ? ' has' : 's have'} no clay weight yet: open it and tap Update, or type it under Edit.` : '');
  };
  const fees = h('div', { class: 'two' }, PLAIN.map(w => {
    const e = h('input', { type: 'number', inputMode: 'decimal', step: '0.1', min: '0', max: '100', value: num(c.fees[w]) || '' });
    e.oninput = e.onchange = () => { costs().fees[w] = parseFloat(e.value) || 0; L.save(); renderMoney(); };
    return field(w + ' fee %', e);
  }));
  const sub = (o, k, step, after) => { const e = h('input', { type: 'number', inputMode: 'decimal', step, min: '0', value: num(c[o][k]) || (o === 'etsy' ? 0 : '') }); e.oninput = e.onchange = () => { costs()[o][k] = parseFloat(e.value) || 0; if (after) after(); L.save(); renderMoney(); showEach(); }; return e; };
  const cord = inp('cord'), calc = h('div', { class: 'calc', id: 'cordEach' });
  const perCord = () => { const l = costs().leather; return num(l.paid) && num(l.yards) && num(l.inches) ? num(l.paid) / (num(l.yards) * 36) * num(l.inches) : 0; };
  const showCord = () => { const v = perCord(); calc.textContent = v ? money(v) : '–'; }, doCord = () => { const v = perCord(); showCord(); if (v) { costs().cord = cents(v); cord.value = cents(v); } }; showCord();
  host.replaceChildren(h('details', {}, h('summary', {}, 'Costs'),
    hint('What you pay, so the app can work out profit. Leave blank what you do not use. New sales keep the costs of their day.'),
    h('div', { class: 'ed' },
      h('div', { class: 'two' }, field('Clay: price of a block', inp('clayPrice')), field('Grams in a block', inp('clayGrams', '1'))),
      h('div', { class: 'two' }, field('Cord, chain or ribbon (pendants, ornaments)', cord), field('Jump ring or ear wire, each', inp('findings'))),
      h('div', { class: 'two' }, field('Magnet, each (fridge magnets)', inp('magnet')), field('Card, each', inp('card'))),
      h('div', { class: 'two' }, field('Bag and packing, each', inp('pack')), field('Anything else, each', inp('other'))),
      h('div', { class: 'two' }, field('Profit you want (% of price)', inp('margin', '1')), field('Running low at', inp('low', '1'))),
      h('div', { class: 'two' }, field('Resin: price of a bottle', inp('resinPrice')), field('ml in a bottle', inp('resinMl', '1'))),
      h('div', { class: 'lbl' }, 'Work out the leather cord'),
      h('div', { class: 'two' }, field('Paid for all of it', sub('leather', 'paid', '0.01', doCord)), field('Yards in all', sub('leather', 'yards', '1', doCord))),
      h('div', { class: 'two' }, field('Inches per necklace', sub('leather', 'inches', '1', doCord)), h('div', {}, h('span', { class: 'fl' }, 'Each necklace'), calc)),
      h('div', { class: 'lbl' }, 'Fees taken from each sale'), fees,
      h('div', { class: 'lbl', id: 'etsyFees' }, 'Etsy fees'),
      h('div', { class: 'two' }, field('Listing, USD', sub('etsy', 'list', '0.01')), field('1 USD in CAD', sub('etsy', 'rate', '0.0001'))),
      h('div', { class: 'two' }, field('Etsy’s share %', sub('etsy', 'share', '0.1')), field('Regulatory %', sub('etsy', 'reg', '0.1'))),
      h('div', { class: 'two' }, field('Card fee, CA and US %', sub('etsy', 'card', '0.1')), field('Plus, per order', sub('etsy', 'fixed', '0.01'))),
      h('div', { class: 'two' }, field('Card fee, abroad %', sub('etsy', 'cardAway', '0.1')), field('Offsite ad sale %', sub('etsy', 'ad', '1'))),
      h('div', { class: 'two' }, field('HST on Etsy’s fees %', sub('etsy', 'hst', '1')), h('span')),
      hint('Only used for sales marked Etsy. Change any of these when Etsy does. Old sales keep the fees of their day.')),
    each));
  showEach();
}

// ---------- import sales from a CSV file
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  const head = text.slice(0, 2000), d = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim())) rows.push(row); row = []; }
    else f += ch;
  }
  row.push(f); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}
function guess(head, re, not) {
  let best = -1;
  head.forEach((t, i) => { if (best < 0 && re.test(t) && !(not && not.test(t))) best = i; });
  return best;
}
function toDate(v) {
  v = String(v || '').trim();
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (iso) return iso[0];
  const t = Date.parse(v); if (!isNaN(t)) { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
  return '';
}
const toNum = v => { const n = parseFloat(String(v || '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
let imp = null;                          // { name, head, rows, col: {date,item,qty,amount}, where, map: {item: mouldId|''|'skip'}, stock }
function renderImport() {
  const DB = L.db(), host = $('#shopImport'); if (!host) return;
  host.replaceChildren(h('h2', {}, 'Import sales'),
    hint('Pick a spreadsheet file (CSV) of your sales, for example the orders export from your Ko-fi page. You check every row before anything is added.'));
  if (!imp) { host.append(h('button', { class: 'big ghost', onclick: () => $('#csvFile').click() }, 'Pick a sales file (CSV)')); return; }
  const colSel = k => {
    const s = h('select', {}, h('option', { value: -1 }, '(none)'), imp.head.map((t, i) => h('option', { value: i }, t || `Column ${i + 1}`)));
    s.value = imp.col[k]; s.onchange = () => { imp.col[k] = +s.value; renderImport(); }; return s;
  };
  const wh = h('div', { class: 'chips' }, WHERE.map(w => chip(w, () => { imp.where = w; renderImport(); }, w === imp.where ? 'on' : '')));
  const lines = buildLines(DB);
  const items = [...new Set(lines.map(l => l.item))];
  const opts = () => [h('option', { value: '' }, 'Other (not in Moulds)'), h('option', { value: 'skip' }, 'Skip these')]
    .concat(DB.moulds.slice().sort((a, b) => a.name.localeCompare(b.name)).map(m => h('option', { value: m.id }, m.name)));
  const maps = items.slice(0, 60).map(it => {
    const s = h('select', {}, opts()); s.value = imp.map[it] != null ? imp.map[it] : '';
    s.onchange = () => { imp.map[it] = s.value; renderImport(); };
    const n = lines.filter(l => l.item === it).reduce((a, l) => a + l.qty, 0);
    return h('div', {}, h('span', { class: 'fl' }, `${it} (${n})`), s);
  });
  const add = lines.filter(l => imp.map[l.item] !== 'skip' && !l.dup && l.date);
  const total = add.reduce((a, l) => a + l.amount, 0), dups = lines.filter(l => l.dup).length, nodate = lines.filter(l => !l.date).length;
  const stockBox = h('input', { type: 'checkbox', checked: imp.stock, onchange: () => { imp.stock = stockBox.checked; } });
  host.append(h('div', { class: 'ed' },
    h('p', { class: 'hint' }, h('b', {}, imp.name), ` · ${imp.rows.length} rows`),
    h('div', { class: 'two' }, field('Date column', colSel('date')), field('Item column', colSel('item'))),
    h('div', { class: 'two' }, field('Quantity column', colSel('qty')), field('Amount column (total for the row)', colSel('amount'))),
    field('Where these were sold', wh),
    h('div', { class: 'lbl' }, 'Which mould is each item?'), ...maps,
    items.length > 60 ? hint(`Showing the first 60 of ${items.length} items.`) : null,
    h('label', { class: 'tog' }, h('span', {}, 'Take sold pieces off stock'), h('span', { class: 'sw' }, stockBox, h('i'))),
    hint(`${add.length} sales to add, ${money(total)} in all.` + (dups ? ` ${dups} already added before, left out.` : '') + (nodate ? ` ${nodate} with no date, left out.` : '')),
    h('div', { class: 'btns' },
      chip(`Add ${add.length} sales`, () => {
        if (!add.length) { UI.toast('Nothing to add'); return; }
        for (const l of add) {
          const m = byId(imp.map[l.item]);
          const rec = stamp({ id: uid(), date: l.date, mouldId: m ? m.id : '', name: m ? m.name : l.item, qty: l.qty, price: Math.round(l.amount / l.qty * 100) / 100,
            where: imp.where, note: 'imported', imp: l.key }, m);
          DB.sales.push(rec); if (m && imp.stock) window.MouldStage.take(m, l.qty, rec);
        }
        DB.importMap = Object.assign({}, DB.importMap || {}, imp.map);
        const n = add.length; imp = null; L.save(); L.renderAll(); UI.toast(`Added ${n} sales.`);
      }, 'on'),
      chip('Cancel', () => { imp = null; renderImport(); }))));
}
function buildLines(DB) {
  const seen = new Set(DB.sales.map(s => s.imp).filter(Boolean)), c = imp.col;
  return imp.rows.map(r => {
    const item = (c.item >= 0 ? r[c.item] : '').trim() || '(no name)', qty = Math.max(1, Math.round(c.qty >= 0 ? toNum(r[c.qty]) || 1 : 1));
    const amount = c.amount >= 0 ? toNum(r[c.amount]) : 0, date = c.date >= 0 ? toDate(r[c.date]) : '';
    const key = [date, item, qty, amount].join('|');
    return { item, qty, amount, date, key, dup: seen.has(key) };
  });
}
$('#csvFile').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const rows = parseCSV(String(r.result)); if (rows.length < 2) throw new Error('no rows found');
      const head = rows[0].map(t => t.trim()), DB = L.db();
      const col = {
        date: guess(head, /date|time|created/i),
        item: guess(head, /^item|product|title|item name|^name$|description/i, /buyer|supporter|from|email|message|ship/i),
        qty: guess(head, /quantity|qty|count/i),
        amount: guess(head, /received|total|amount|gross|price/i, /fee|tax|shipping/i),
      };
      imp = { name: f.name, head, rows: rows.slice(1), col, where: 'Ko-fi', map: {}, stock: true };
      const known = DB.importMap || {};
      for (const l of buildLines(DB)) if (!(l.item in imp.map)) {
        const m = known[l.item] != null ? known[l.item] : (DB.moulds.find(x => x.name.toLowerCase() === l.item.toLowerCase())
          || DB.moulds.find(x => l.item.toLowerCase().includes(x.name.toLowerCase())) || {}).id || '';
        imp.map[l.item] = m === 'skip' || byId(m) ? m : '';
      }
      renderImport(); $('#shopImport').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { UI.toast('Could not read that file: ' + err.message); }
  };
  r.readAsText(f);
});

window.MouldMoney = { breakdown, etsyFees, addUp, costOf, stamp, saleProfit, saleCost, saleFee, resinCost, anyCosts, priceFor, typeOf, costs };
L.hooks.push(renderMoney, renderCosts, renderImport);
renderMoney(); renderCosts(); renderImport();
})();
