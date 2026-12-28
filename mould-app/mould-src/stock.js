/* Sell > Stock: every piece on one wall of small pictures, low ones first. Tap one to change its counts, or tap Count to add
   pieces straight on the pictures. Also the sideways picture strip that Money uses for what is running low. */
(function () {
'use strict';
const L = window.MouldLib, SH = window.MouldSheet, PIC = window.MouldPic.el, { h, chip, stepper, byId, lowAt } = L.kit;
const $ = s => document.querySelector(s), J = () => window.MouldJobs || {};
const ico = id => { const w = document.createElement('span'); w.innerHTML = `<svg class="ic"><use href="#i-${id}"/></svg>`; return w.firstChild; };
const shot = (m, px = 200) => h('span', { class: 'shot' }, PIC(m, px)), byName = (a, b) => a.name.localeCompare(b.name);
const look = m => !m.stock ? 'out' : m.stock <= lowAt() ? 'low' : '';
let show = 'all', count = null;           // which part of the wall; count: { ids, hit } while he is counting
const open = { out: false, none: false }; // the two folded rows

function split() {
  const DB = L.db(), used = new Set([...DB.presses, ...DB.sales].map(x => x.mouldId)), M = DB.moulds.slice().sort(byName), low = lowAt();
  return { low: M.filter(m => m.stock > 0 && m.stock <= low).sort((a, b) => a.stock - b.stock), ok: M.filter(m => m.stock > 0 && m.stock > low),
    out: M.filter(m => !(m.stock > 0) && (m.inserts > 0 || used.has(m.id))), none: M.filter(m => !(m.stock > 0) && !(m.inserts > 0) && !used.has(m.id)) };
}
let soon = 0;                             // totals, Bench and Money follow a moment after the last tap
const later = () => { clearTimeout(soon); soon = setTimeout(L.renderAll, 350); };
const put = (m, k, v) => { m[k] = Math.max(0, v); m.updated = Date.now(); L.save(); later(); };

// ---------- one mould: both counts, the next jobs, and on to the next one without closing
function sheet(m, ids) {
  const card = SH.open(m.name);
  let now = m.id, grow = 0; window.MouldPhotos.follow(x => { if (!card.isConnected) return false; if ((x.mould || x).id === now) fill(byId(now)); });
  const again = id => () => { const x = byId(id); if (x) sheet(x, ids); };      // back from Photos or Etsy to this piece
  const fill = m => {
    now = m.id;
    const DB = L.db(), i = ids.indexOf(m.id), made = DB.presses.filter(p => p.mouldId === m.id), good = made.reduce((a, p) => a + p.good, 0), bad = made.reduce((a, p) => a + p.bad, 0);
    const sold = DB.sales.filter(s => s.mouldId === m.id).reduce((a, s) => a + s.qty, 0);
    const act = (t, icon, fn) => h('button', { class: 'act', onclick: () => { SH.close(); fn(); } }, ico(icon), t);
    const go = d => { for (let k = 1; k <= ids.length; k++) { const n = byId(ids[(i + d * k + ids.length * k) % ids.length]); if (n) { fill(n); card.scrollTop = 0; return; } } };
    card.setAttribute('aria-label', m.name);
    card.replaceChildren(...[card.firstChild, h('div', { class: 'shtop' }, h('span', { class: 'shot s96' }, PIC(m, 240)), h('div', {}, h('h2', {}, m.name),
        h('small', {}, m.group + (good + bad ? ` · made ${good}` + (bad ? `, ${bad} reject${bad === 1 ? '' : 's'}` : '') : '') + ` · sold ${sold}`))),
      ...(m.stock > 0 || (m.pieces || []).length ? window.MouldPieces.strip(m, again(m.id)) : window.MouldPhotos.strip(m, again(m.id))),
      h('div', { class: 'kv' }, h('span', {}, 'Pieces in stock'), stepper(() => m.stock, v => { put(m, 'stock', v); clearTimeout(grow); grow = setTimeout(() => { if (card.isConnected && now === m.id) fill(m); }, 700); })),
      h('div', { class: 'kv' }, h('span', {}, 'Printed moulds'), stepper(() => m.inserts, v => put(m, 'inserts', v))),
      h('div', { class: 'acts' }, act('Print', 'printer', () => window.MouldPlate.add(m.id)), act('Press', 'press', () => J().press(m)), act('Card', 'card', () => J().card(m)), act('Sell', 'shop', () => J().sell(m))),
      m.stock > 0 || (m.pieces || []).length ? h('button', { class: 'big alt etsyb', onclick: () => window.MouldPieces.page(m, again(m.id)) }, ico('tag'), 'Photos and Etsy, piece by piece') : null,
      ids.length > 1 ? h('div', { class: 'kpn' }, chip('Previous', () => go(-1)), h('span', {}, `${i + 1} of ${ids.length}`), chip('Next', () => go(1))) : null].filter(Boolean));
  };
  fill(m);
}

// ---------- pictures with a count on them
const say = m => `${m.name}, ${m.stock} in stock`;
function tile(m, ids) {
  return h('button', { class: 'kt ' + look(m), 'data-id': m.id, 'aria-label': say(m), onclick: () => sheet(m, ids) }, shot(m), h('em', {}, m.stock), h('i', {}, m.name));
}
const wall = (list, ids) => h('div', { class: 'kwall' }, list.map(m => tile(m, ids)));
function strip(list) { const ids = list.map(m => m.id); return h('div', { class: 'kstrip' }, list.map(m => tile(m, ids))); }

// ---------- counting: a tap adds one, the corner takes one off. The order holds still until Done
function countTile(m) {
  const n = h('em', {}, m.stock), add = h('button', { class: 'kadd' }, shot(m), n, h('i', {}, m.name)), less = h('button', { class: 'kless' }, h('span', {}, '−'));
  const box = h('div', { class: 'kt', 'data-id': m.id }, add, less);
  box.sync = () => { const x = byId(m.id); if (!x) return; n.textContent = x.stock; box.className = 'kt ' + look(x) + (count && count.hit.has(m.id) ? ' chg' : ''); add.setAttribute('aria-label', `Add one ${x.name}, ${x.stock} in stock`); less.setAttribute('aria-label', `Take one off ${x.name}`); less.disabled = !x.stock; };
  const go = d => () => { const x = byId(m.id); if (!x || (d < 0 && !x.stock)) return; count.hit.add(m.id); put(x, 'stock', x.stock + d); box.sync(); };
  add.onclick = go(1); less.onclick = go(-1); box.sync(); return box;
}
function start() { const p = split(); count = { ids: [...p.low, ...p.ok, ...p.out].map(m => m.id), hit: new Set() }; if (!count.ids.length) more(); render(); window.scrollTo(0, 0); }
function more() { count.ids.push(...split().none.map(m => m.id).filter(id => !count.ids.includes(id))); count.all = true; }
function stop() { count = null; show = 'all'; clearTimeout(soon); L.renderAll(); }
document.addEventListener('click', e => { if (count && e.target.closest('#nav, .tabs, .appbar')) stop(); }, true);      // leaving the page ends the count

function fold(key, list, title, sub, ids) {
  if (!list.length) return [];
  const row = h('button', { class: 'kfold', 'aria-expanded': String(open[key]), onclick: () => { open[key] = !open[key]; render(); } },
    h('span', { class: 'mini' }, list.slice(0, 3).map(m => shot(m))), h('span', { class: 't' }, title, h('small', {}, sub)), h('b', {}, open[key] ? 'Hide' : 'Show'));
  return [row, open[key] ? wall(list, ids) : null];
}
function render() {
  const host = $('#shopStock'); if (!host) return;
  const DB = L.db();
  if (!DB.moulds.length) { count = null; host.replaceChildren(h('p', { class: 'hint' }, 'Save a mould in Moulds first.')); return; }
  if (count) {
    count.ids = count.ids.filter(byId);
    const have = [...host.querySelectorAll('.kwall > .kt')];
    if (host.querySelector('.kbar') && have.length === count.ids.length && have.every((b, i) => b.sync && b.dataset.id === count.ids[i])) { have.forEach(b => b.sync()); return; }
    const rest = count.all ? 0 : split().none.filter(m => !count.ids.includes(m.id)).length;
    host.replaceChildren(h('div', { class: 'kbar' }, h('span', {}, 'Tap a piece to add one'), h('button', { class: 'chip', id: 'countDone', onclick: stop }, 'Done')),
      h('div', { class: 'kwall' }, count.ids.map(id => countTile(byId(id)))),
      ...(rest ? [h('button', { class: 'quiet row', onclick: () => { more(); render(); } }, `Show ${rest} not made yet`)] : []));
    return;
  }
  const p = split(), low = lowAt(), pieces = [...p.low, ...p.ok].reduce((a, m) => a + m.stock, 0), ids = l => l.map(m => m.id), inStock = ids([...p.low, ...p.ok]);
  const box = (k, n, t) => h('button', { class: (show === k ? 'on' : '') + (k === 'low' && n ? ' lo' : ''), 'aria-pressed': String(show === k), onclick: () => { show = show === k ? 'all' : k; render(); } }, h('b', {}, n), t);
  let first = true;
  const head = (t, sub) => { const b = first ? h('button', { class: 'chip', id: 'countGo', onclick: start }, 'Count') : null; first = false; return h('div', { class: 'khead' }, h('h2', {}, t, sub ? h('small', {}, sub) : null), b); };
  const part = (k, list, t, sub, none) => show === k || (show === 'all' && list.length) ? [head(t, sub), list.length ? wall(list, show === k ? ids(list) : inStock) : h('p', { class: 'hint' }, none)] : [];
  const kids = [...window.MouldPieces.alerts(), h('div', { class: 'kcount', role: 'group', 'aria-label': 'Show' }, box('all', pieces, 'Pieces'), box('low', p.low.length, 'Low'), box('ok', p.ok.length, 'Plenty'), box('out', p.out.length, 'Out')),
    ...part('low', p.low, 'Low', low > 1 ? `${low} or fewer left` : low ? '1 left' : '', 'Nothing is running low.'), ...part('ok', p.ok, 'Plenty', '', `Nothing has more than ${low} yet.`)];
  if (show === 'out') kids.push(...part('out', p.out, 'Out of stock', '', 'Nothing is out of stock.'));
  if (show === 'all') {
    if (!pieces) kids.push(head('Nothing in stock yet'), h('p', { class: 'hint' }, 'Log a press on the Bench, or tap Count to add what you have.'));
    kids.push(...fold('out', p.out, `${p.out.length} out of stock`, 'Made before, none left', ids(p.out)), ...fold('none', p.none, `${p.none.length} not made yet`, 'No printed mould, no pieces', ids(p.none)));
  }
  host.replaceChildren(...kids.filter(Boolean));
}
window.MouldStock = { strip, render };
L.hooks.push(render);
render();
})();
