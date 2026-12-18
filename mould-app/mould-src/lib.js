/* Moulds and Shop pages: a library of moulds (name, group, equation, design), pieces in stock, printed moulds,
   press parts and a sales log. Everything lives on the phone (localStorage 'mould.db'); Back up writes one JSON file. */
(function () {
'use strict';
const UI = window.MouldUI;
const $ = s => document.querySelector(s);
const KEY = 'mould.db', NOGROUP = 'Ungrouped';
const WHERE = ['Ko-fi', 'Market', 'In person', 'Online', 'Other'];

// ---------- data
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
function blank() {
  return { v: 1, moulds: [], groups: [], sales: [], cur: null,
    parts: ['Handle', 'Plunger', 'Post', 'Bottom half (Disc)'].map(name => ({ id: uid(), name, qty: 0 })) };
}
function load() {
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
  if (!db) {
    db = blank();
    try {                               // designs kept with the old Keep button become moulds in a "Kept" group
      const old = JSON.parse(localStorage.getItem('mould.saved') || '[]');
      for (const d of old) db.moulds.push(newMould(d.name, 'Kept', d.state));
      if (old.length) db.groups.push('Kept');
    } catch (e) {}
  }
  for (const k of ['moulds', 'groups', 'sales', 'parts']) if (!Array.isArray(db[k])) db[k] = [];
  return db;
}
function newMould(name, group, state) {
  const t = Date.now();
  return { id: uid(), name: name || 'Mould', group: group || NOGROUP, text: (state && state.text) || '', state: state || {},
    stock: 0, inserts: 0, price: 0, notes: '', card: '', created: t, updated: t };
}
let DB = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { UI.toast('Could not save: ' + e.message); } };
const byId = id => DB.moulds.find(m => m.id === id);
function groups() {                     // explicit groups first (their order), then any used by moulds
  const g = DB.groups.slice();
  for (const m of DB.moulds) if (!g.includes(m.group)) g.push(m.group);
  if (!g.includes(NOGROUP)) g.push(NOGROUP);
  return g;
}
const money = v => '$' + (Math.round((+v || 0) * 100) / 100).toFixed(2);

// ---------- tiny DOM helpers
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'style') e.style.cssText = v;
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const chip = (label, onclick, cls = '') => h('button', { class: 'chip ' + cls, onclick }, label);
function twoTap(label, act) {           // delete buttons ask for a second tap
  const b = chip(label, () => {
    if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = 'Tap again'; setTimeout(() => { delete b.dataset.arm; b.textContent = label; }, 3000); }
    else act();
  }, 'warn');
  return b;
}
function stepper(get, set, min = 0) {
  const n = h('b', {}, get());
  const go = d => { const v = Math.max(min, get() + d); set(v); n.textContent = v; };
  return h('span', { class: 'step' }, h('button', { onclick: () => go(-1), 'aria-label': 'Less' }, '−'), n, h('button', { onclick: () => go(1), 'aria-label': 'More' }, '+'));
}
function field(label, input) { return h('div', {}, h('span', { class: 'fl' }, label), input); }
function groupList() {
  let dl = $('#groupNames');
  if (!dl) { dl = h('datalist', { id: 'groupNames' }); document.body.append(dl); }
  dl.replaceChildren(...groups().map(g => h('option', { value: g })));
  return 'groupNames';
}

// ---------- Moulds page
const openEd = new Set();
function renderLibSave() {
  const host = $('#libSave'); host.replaceChildren();
  const cur = byId(DB.cur);
  host.append(h('h2', {}, 'Keep this design'));
  if (cur) host.append(h('p', { class: 'hint' }, 'Open now: ', h('b', {}, cur.name), ` (${cur.group})`),
    h('button', { class: 'big', onclick: () => {
      const st = UI.state(); cur.state = st; cur.text = st.text; cur.updated = Date.now(); save(); renderAll(); UI.toast('Updated ' + cur.name);
    } }, 'Update ' + cur.name));
  const name = h('input', { class: 'field', placeholder: 'Name', value: '' });
  const grp = h('input', { class: 'field', placeholder: 'Group', list: groupList(), value: cur ? cur.group : '' });
  host.append(h('div', { class: 'ed' }, h('div', { class: 'two' }, field('Name', name), field('Group', grp)),
    h('button', { class: 'big alt', onclick: () => {
      const n = name.value.trim(); if (!n) { UI.toast('Type a name first'); name.focus(); return; }
      const st = UI.state(), m = newMould(n, grp.value.trim() || NOGROUP, st);
      DB.moulds.unshift(m); DB.cur = m.id; save(); UI.setName(n); renderAll(); UI.toast('Kept ' + n);
    } }, cur ? 'Save as a new mould' : 'Save as a mould')));
}
function mouldItem(m) {
  const badges = h('span', { style: 'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end' },
    h('span', { class: 'badge' + (m.stock ? '' : ' low') }, m.stock + ' in stock'), h('span', { class: 'badge' }, m.inserts + (m.inserts === 1 ? ' mould' : ' moulds')));
  const item = h('div', { class: 'item' },
    h('div', { class: 'head' }, h('div', { class: 't' }, h('div', {}, m.name, m.id === DB.cur ? ' •' : ''), h('small', {}, m.text || '(no equation)')), badges),
    h('div', { class: 'btns', style: 'margin-top:8px' },
      chip('Open', () => openMould(m)),
      chip('Card', () => window.MouldCards && window.MouldCards.pick(m.id)),
      chip(openEd.has(m.id) ? 'Close' : 'Edit', () => { openEd.has(m.id) ? openEd.delete(m.id) : openEd.add(m.id); renderList(); })));
  if (openEd.has(m.id)) item.append(editor(m));
  return item;
}
function editor(m) {
  const name = h('input', { value: m.name }), grp = h('input', { value: m.group }), eq = h('textarea', { value: m.text, spellcheck: false, autocapitalize: 'off' });
  grp.setAttribute('list', groupList());
  const price = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', value: m.price || '' });
  const notes = h('textarea', { value: m.notes || '', style: 'font-family:Bric,sans-serif' });
  const card = h('textarea', { value: m.card || '', placeholder: 'e.g. z = e^{πik/12}(0.58 + 0.42 cos t)', spellcheck: false, autocapitalize: 'off', style: 'min-height:54px' });
  let stock = m.stock, inserts = m.inserts;
  return h('div', { class: 'ed' },
    h('div', { class: 'two' }, field('Name', name), field('Group', grp)),
    field('Equation', eq),
    field('Card formula (printed on the pendant card; ^{ } raises, blank uses the equation)', card),
    h('div', { class: 'two' }, field('Pieces in stock', stepper(() => stock, v => { stock = v; })), field('Printed moulds', stepper(() => inserts, v => { inserts = v; }))),
    h('div', { class: 'two' }, field('Price each', price), h('div')),
    field('Notes', notes),
    h('div', { class: 'btns' },
      chip('Save changes', () => {
        const n = name.value.trim(); if (!n) { UI.toast('Name cannot be empty'); return; }
        m.name = n; m.group = grp.value.trim() || NOGROUP; m.text = eq.value.trim(); m.state = Object.assign({}, m.state, { text: m.text });
        m.stock = stock; m.inserts = inserts; m.price = parseFloat(price.value) || 0; m.notes = notes.value; m.card = card.value.trim(); m.updated = Date.now();
        openEd.delete(m.id); save(); renderAll(); UI.toast('Saved ' + m.name);
      }, 'on'),
      twoTap('Delete', () => {
        DB.moulds = DB.moulds.filter(x => x !== m); if (DB.cur === m.id) DB.cur = null; openEd.delete(m.id);
        save(); renderAll(); UI.toast('Deleted ' + m.name);
      })));
}
function openMould(m) {
  const st = Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' });
  DB.cur = m.id; save(); UI.setName(m.name); UI.apply(st); UI.toast('Opened ' + m.name);
}
function renderList() {
  const host = $('#libList'), q = ($('#libFind').value || '').trim().toLowerCase();
  host.replaceChildren();
  if (!DB.moulds.length) { host.append(h('div', { class: 'card' }, h('p', { class: 'hint' }, 'No moulds yet. Make a design, then save it above.'))); return; }
  for (const g of groups()) {
    const list = DB.moulds.filter(m => m.group === g && (!q || (m.name + ' ' + m.text + ' ' + m.notes).toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) continue;
    const pcs = list.reduce((s, m) => s + m.stock, 0);
    host.append(h('div', { class: 'card' }, h('details', { class: 'grp', open: true },
      h('summary', {}, g, h('small', {}, `${list.length} mould${list.length === 1 ? '' : 's'} · ${pcs} piece${pcs === 1 ? '' : 's'}`)), list.map(mouldItem))));
  }
}
function renderGroups() {
  const host = $('#libGroups'); host.replaceChildren(h('h2', {}, 'Groups'));
  for (const g of groups()) {
    const n = DB.moulds.filter(m => m.group === g).length;
    const inp = h('input', { class: 'field', value: g });
    host.append(h('div', { class: 'item' }, h('div', { style: 'display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center' }, inp, h('span', { class: 'badge' }, n)),
      g === NOGROUP ? h('p', { class: 'hint' }, 'Moulds with no group.') : h('div', { class: 'btns', style: 'margin-top:6px' },
        chip('Rename', () => {
          const to = inp.value.trim(); if (!to || to === g) return;
          for (const m of DB.moulds) if (m.group === g) m.group = to;
          DB.groups = DB.groups.map(x => x === g ? to : x).filter((x, i, a) => a.indexOf(x) === i); save(); renderAll(); UI.toast('Renamed to ' + to);
        }),
        twoTap('Remove group', () => {
          for (const m of DB.moulds) if (m.group === g) m.group = NOGROUP;
          DB.groups = DB.groups.filter(x => x !== g); save(); renderAll(); UI.toast(`Removed ${g}. Its moulds are now ${NOGROUP}.`);
        }))));
  }
  const add = h('input', { class: 'field', placeholder: 'New group name' });
  host.append(h('div', { class: 'ed' }, add, h('div', { class: 'btns' }, chip('Add group', () => {
    const g = add.value.trim(); if (!g) return; if (!DB.groups.includes(g)) DB.groups.push(g); save(); renderAll(); UI.toast('Added ' + g);
  }))));
}

// ---------- backup
function stamp() { return today().replace(/-/g, ''); }
function renderBackup() {
  const host = $('#libBackup'); host.replaceChildren(h('h2', {}, 'Back up'),
    h('p', { class: 'hint' }, 'Moulds, stock and sales stay on this phone and go if the app is uninstalled. Back up first, restore after.'),
    h('button', { class: 'big', onclick: () => {
      const data = new TextEncoder().encode(JSON.stringify(DB, null, 1));
      const msg = UI.sendFiles([[`mould-maker-backup-${stamp()}.json`, 'application/json', data]], false); UI.toast(msg || 'Saved');
    } }, 'Back up to phone'),
    h('button', { class: 'big alt', onclick: () => $('#importFile').click() }, 'Restore from a backup'),
    h('button', { class: 'big ghost', onclick: () => {
      const rows = [['Date', 'Mould', 'Group', 'Qty', 'Price each', 'Total', 'Where', 'Note']].concat(DB.sales.slice().sort((a, b) => a.date.localeCompare(b.date)).map(s => {
        const m = byId(s.mouldId); return [s.date, s.name, m ? m.group : '', s.qty, s.price, (s.qty * s.price).toFixed(2), s.where, s.note || ''];
      }));
      const csv = rows.map(r => r.map(v => { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n') + '\n';
      const msg = UI.sendFiles([[`mould-maker-sales-${stamp()}.csv`, 'text/csv', new TextEncoder().encode(csv)]], false); UI.toast(msg || 'Saved');
    } }, 'Sales as a spreadsheet (CSV)'));
}
$('#importFile').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const inc = JSON.parse(r.result); if (!inc || !Array.isArray(inc.moulds)) throw new Error('not a Mould Maker backup');
      let added = 0;
      for (const k of ['moulds', 'sales', 'parts']) for (const x of inc[k] || []) {   // same id: backup wins; new id: added
        const i = DB[k].findIndex(y => y.id === x.id); if (i >= 0) DB[k][i] = x; else { DB[k].push(x); added++; }
      }
      for (const g of inc.groups || []) if (!DB.groups.includes(g)) DB.groups.push(g);
      save(); renderAll(); UI.toast(`Restored. ${inc.moulds.length} moulds, ${(inc.sales || []).length} sales.`);
    } catch (err) { UI.toast('Could not restore: ' + err.message); }
  };
  r.readAsText(f);
});

// ---------- Shop page
let editSale = null;
function renderTotals() {
  const month = today().slice(0, 7), mine = DB.sales.filter(s => s.date.startsWith(month));
  const sum = L => L.reduce((a, s) => a + s.qty * s.price, 0), qty = L => L.reduce((a, s) => a + s.qty, 0);
  $('#shopTotals').replaceChildren(h('h2', {}, 'Shop'), h('div', { class: 'big3' },
    h('div', {}, h('b', {}, DB.moulds.reduce((a, m) => a + m.stock, 0)), h('span', {}, 'pieces in stock')),
    h('div', {}, h('b', {}, qty(mine)), h('span', {}, 'sold this month, ' + money(sum(mine)))),
    h('div', {}, h('b', {}, money(sum(DB.sales))), h('span', {}, `all time, ${qty(DB.sales)} pieces`))));
}
function renderSale() {
  const host = $('#shopSale'), s = editSale || { mouldId: DB.moulds[0] ? DB.moulds[0].id : '', qty: 1, price: '', date: today(), where: 'Ko-fi', note: '' };
  host.replaceChildren(h('h2', {}, editSale ? 'Change sale' : 'Record a sale'));
  const sel = h('select', {}, DB.moulds.slice().sort((a, b) => a.name.localeCompare(b.name)).map(m => h('option', { value: m.id }, `${m.name} (${m.stock} in stock)`)), h('option', { value: '' }, 'Other (not in Moulds)'));
  sel.value = s.mouldId || '';
  const other = h('input', { placeholder: 'What was sold', value: s.mouldId ? '' : (s.name || '') });
  const price = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', value: s.price === '' ? '' : s.price });
  const fillPrice = () => { const m = byId(sel.value); if (m && m.price && !editSale) price.value = m.price; other.style.display = sel.value ? 'none' : ''; };
  sel.onchange = fillPrice;
  const date = h('input', { type: 'date', value: s.date }), note = h('input', { placeholder: 'Note (optional)', value: s.note || '' });
  let qty = s.qty, where = s.where;
  const wh = h('div', { class: 'chips' }, WHERE.map(w => { const b = chip(w, () => { where = w; wh.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); }, w === where ? 'on' : ''); return b; }));
  host.append(h('div', { class: 'ed' }, field('Mould', sel), other, h('div', { class: 'two' }, field('How many', stepper(() => qty, v => { qty = v; }, 1)), field('Price each', price)),
    field('Date', date), field('Where', wh), note,
    h('div', { class: 'btns' }, chip(editSale ? 'Save sale' : 'Record sale', () => {
      const m = byId(sel.value), name = m ? m.name : other.value.trim();
      if (!name) { UI.toast('Pick a mould or type what was sold'); return; }
      const rec = { id: editSale ? editSale.id : uid(), date: date.value || today(), mouldId: m ? m.id : '', name, qty, price: parseFloat(price.value) || 0, where, note: note.value.trim() };
      if (editSale) { const o = byId(editSale.mouldId); if (o) o.stock += editSale.qty; DB.sales = DB.sales.map(x => x.id === rec.id ? rec : x); }
      else DB.sales.push(rec);
      if (m) m.stock = Math.max(0, m.stock - qty);
      const was = !!editSale; editSale = null; save(); renderAll();
      UI.toast((was ? 'Changed sale: ' : 'Sold ') + `${qty} × ${name}` + (m ? `. ${m.stock} left.` : ''));
    }, 'on'), editSale ? chip('Cancel', () => { editSale = null; renderSale(); }) : null)));
  fillPrice();
}
function renderStock() {
  const host = $('#shopStock'); host.replaceChildren(h('h2', {}, 'Stock'), h('p', { class: 'hint' }, 'Pieces on hand and printed moulds for each mould. Changes save at once.'));
  if (!DB.moulds.length) { host.append(h('p', { class: 'hint' }, 'Save a mould in Moulds first.')); return; }
  for (const m of DB.moulds.slice().sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name))) {
    const set = k => v => { m[k] = v; m.updated = Date.now(); save(); renderTotals(); };
    host.append(h('div', { class: 'item' }, h('div', { class: 'head' }, h('div', { class: 't' }, h('div', {}, m.name), h('small', {}, m.group))),
      h('div', { class: 'two', style: 'margin-top:6px' }, field('Pieces', stepper(() => m.stock, set('stock'))), field('Printed moulds', stepper(() => m.inserts, set('inserts'))))));
  }
}
function renderParts() {
  const host = $('#shopParts'), total = DB.moulds.reduce((a, m) => a + m.inserts, 0);
  host.replaceChildren(h('h2', {}, 'Press parts'), h('p', { class: 'hint' }, `Plus ${total} printed mould inserts (from Stock above).`));
  for (const p of DB.parts) {
    host.append(h('div', { class: 'item' }, h('div', { style: 'display:flex;align-items:center;gap:8px' },
      h('div', { style: 'flex:1;font-weight:700' }, p.name), stepper(() => p.qty, v => { p.qty = v; save(); }),
      twoTap('×', () => { DB.parts = DB.parts.filter(x => x !== p); save(); renderParts(); }))));
  }
  const add = h('input', { class: 'field', placeholder: 'Part name, e.g. Bottom half (Heart)' });
  host.append(h('div', { class: 'ed' }, add, h('div', { class: 'btns' }, chip('Add part', () => {
    const n = add.value.trim(); if (!n) return; DB.parts.push({ id: uid(), name: n, qty: 1 }); save(); renderParts();
  }))));
}
function renderLog() {
  const host = $('#shopLog'); host.replaceChildren(h('h2', {}, 'Sales'));
  if (!DB.sales.length) { host.append(h('p', { class: 'hint' }, 'No sales yet.')); return; }
  for (const s of DB.sales.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 200)) {
    host.append(h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, `${s.qty} × ${s.name}`), h('small', {}, `${s.date} · ${s.where}${s.note ? ' · ' + s.note : ''}`)),
      h('span', { class: 'badge' }, money(s.qty * s.price))),
      h('div', { class: 'btns', style: 'margin-top:6px' },
        chip('Change', () => { editSale = Object.assign({}, s); renderSale(); $('#shopSale').scrollIntoView({ behavior: 'smooth' }); }),
        twoTap('Delete', () => {
          const m = byId(s.mouldId); if (m) m.stock += s.qty;
          DB.sales = DB.sales.filter(x => x.id !== s.id); save(); renderAll(); UI.toast('Deleted sale. Stock put back.');
        }))));
  }
}

function renderAll() { renderLibSave(); renderList(); if (window.MouldCards) window.MouldCards.render(); renderGroups(); renderBackup(); renderTotals(); renderSale(); renderStock(); renderParts(); renderLog(); }
$('#libFind').addEventListener('input', renderList);
document.querySelectorAll('#steps button').forEach(b => b.addEventListener('click', () => { if (b.dataset.p === 'library' || b.dataset.p === 'shop') renderAll(); }));
renderAll();
window.MouldLib = { db: () => DB, save, renderAll };
})();
