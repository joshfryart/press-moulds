/* Bench: what to do next, worked out from the saved data. Print new moulds, press the printed ones, bake, make cards, sell.
   Create: every way to start a design. And the short sheets for pressing, cards and a sale, used here and on a mould's page. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI, ST = window.MouldStage, SH = window.MouldSheet, PIC = window.MouldPic.el;
const { h, chip, stepper, field, today, uid, money, WHERE } = L.kit;
const $ = s => document.querySelector(s);
const ico = id => { const w = document.createElement('span'); w.innerHTML = `<svg class="ic"><use href="#i-${id}"/></svg>`; return w.firstChild; };
const s = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
const shot = (m, cls, px = 160) => h('span', { class: 'shot ' + cls }, PIC(m, px));
const go = sel => window.MouldNav.reveal(sel);
const num = v => { const x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; };

// ---------- short sheets
const top = (m, t, sub) => h('div', { class: 'shtop' }, m ? shot(m, 's96', 240) : null, h('div', {}, h('h2', {}, t), h('small', {}, sub)));
const kv = (t, el) => h('div', { class: 'kv' }, h('span', {}, t), el);
const pickRow = (opts, get, set) => { const r = h('div', { class: 'chips' }, opts.map(([k, t]) => chip(t, () => { set(k); [...r.children].forEach((b, i) => b.classList.toggle('on', opts[i][0] === get())); }, k === get() ? 'on' : ''))); return r; };
const extra = (date, note) => h('details', {}, h('summary', {}, 'Date and note'), h('div', { class: 'ed' }, field('Date', date), field('Note', note)));

function press(m) {
  let good = 6, bad = 0, rel = '';
  const date = h('input', { type: 'date', value: today() }), note = h('input', { placeholder: 'Optional' }), b = window.MouldBake && window.MouldBake.about(), running = b && window.MouldBake.left() > 0;
  const addBtn = h('button', { class: 'big', id: 'pressAdd', onclick: () => add(false) }), sync = () => { addBtn.textContent = good ? `Add ${good} to stock` : bad ? `Log ${s(bad, 'reject')}` : 'Nothing to add'; addBtn.disabled = !good && !bad; };
  const add = bake => {
    if (!good && !bad) { UI.toast('Nothing to add'); return; }
    const p = { id: uid(), date: date.value || today(), mouldId: m.id, name: m.name, good, bad, note: note.value.trim() };
    if (rel) p.release = rel; if (good && b) p.raw = true;
    L.db().presses.push(p); m.stock += good; m.updated = Date.now(); L.save(); SH.close();
    if (bake) window.MouldBake.start(b.c); else { L.renderAll(); UI.toast(`Added ${good} ${m.name}. ${m.stock} in stock.`); }
  };
  sync();
  SH.open('Press ' + m.name, top(m, m.name, `${m.stock} in stock, ${s(m.inserts, 'printed mould')}`),
    kv('Came out good', stepper(() => good, v => { good = v; sync(); })), kv('Rejects', stepper(() => bad, v => { bad = v; sync(); })),
    h('div', { class: 'lbl' }, 'How it came out of the mould'), pickRow([['clean', 'Clean'], ['some', 'Some sticking'], ['stuck', 'Stuck or tore']], () => rel, k => { rel = rel === k ? '' : k; }),
    extra(date, note), addBtn,
    b && !running ? h('button', { class: 'bakebtn', id: 'pressBake', onclick: () => add(true) }, ico('clock'), h('span', {}, h('b', {}, `Add, then bake ${b.min} min`), h('small', {}, `${b.mm} mm thick${b.temp ? ' at ' + b.temp : ''}`)), h('em', {}, 'Start')) : null);
}

function sell(m, ids) {                // ids: the single pieces that went, when he came from one of them
  const PC = window.MouldPieces, picked = new Set(ids || []); let which = null;
  let qty = Math.max(1, picked.size), where = localStorage.getItem('mould.where') || 'Market'; if (!WHERE.includes(where)) where = 'Market';
  const price = h('input', { class: 'field', type: 'number', inputMode: 'decimal', step: '0.01', min: '0', value: (ids && PC.find(ids[0]) || m).price || '', placeholder: '0', 'aria-label': 'Price each' });
  const date = h('input', { type: 'date', value: today() }), note = h('input', { placeholder: 'Optional' });
  const btn = h('button', { class: 'big', id: 'sellAdd', onclick: () => {
    let rec = { id: uid(), date: date.value || today(), mouldId: m.id, name: m.name, qty, price: num(price.value), where, note: note.value.trim() };
    if (window.MouldMoney) rec = window.MouldMoney.stamp(rec, m); PC.name(rec, m, [...picked]);
    L.db().sales.push(rec); ST.take(m, qty, rec); localStorage.setItem('mould.where', where); L.save(); SH.close(); L.renderAll();
    UI.toast(`Sold ${qty} × ${m.name}. ${m.stock} left.`);
  } }), sync = () => { btn.textContent = 'Record sale' + (num(price.value) ? `, ${money(qty * num(price.value))}` : ''); };
  const many = () => stepper(() => qty, v => { qty = v; if (picked.size > qty) { PC.trim(picked, qty); which.redraw(); } sync(); }, 1); let step = many();
  which = PC.chooser(m, picked, () => { qty = Math.max(1, picked.size); step.replaceWith(step = many()); const v = picked.size === 1 && PC.find([...picked][0]); if (v && v.price) price.value = v.price; sync(); });
  price.oninput = sync; sync();
  SH.open('Sell ' + m.name, top(m, m.name, m.stock ? m.stock + ' in stock' : 'None in stock, but the sale still counts'),
    which, kv('How many', step), kv('Price each', price),
    h('div', { class: 'lbl' }, 'Where'), pickRow(WHERE.map(w => [w, w]), () => where, k => { where = k; }), extra(date, note), btn);
}

function card(m) {                     // one mould, or every piece that still needs a card
  const list = m ? [{ m, n: ST.noCard(m) || Math.max(1, m.stock) }] : ST.toCard().map(x => ({ m: x, n: ST.noCard(x) })), C = window.MouldCards;
  const btn = h('button', { class: 'big', id: 'cardMake', onclick: async () => {
    btn.disabled = true; btn.textContent = 'Making…';
    try { const msg = await C.make(list); SH.close(); UI.toast(msg || 'Saved'); } catch (e) { UI.toast('Could not make the cards: ' + e.message); sync(); }
  } });
  const sync = () => { const n = list.reduce((a, x) => a + x.n, 0), f = C.FORMATS[C.format()], k = f.per ? Math.ceil(n / f.per) : 0; btn.disabled = !n; btn.textContent = n ? `Make ${s(n, 'card')}` + (k ? ` on ${s(k, 'sheet')}` : '') : 'No cards to make'; };
  sync();
  SH.open('Cards', m ? top(m, m.name, `${m.stock} in stock, ${ST.carded(m)} with a card`) : top(null, 'Make cards', `For ${s(list.length, 'mould')}. Set how many of each.`),
    list.map(x => kv(m ? 'How many cards' : x.m.name, stepper(() => x.n, v => { x.n = v; sync(); }))),
    h('div', { class: 'lbl' }, 'Card size'), pickRow(Object.entries(C.FORMATS).map(([k, f]) => [k, f.label]), () => C.format(), k => { C.format(k); sync(); }), btn,
    ST.toCard().length ? h('button', { class: 'quiet row', onclick: () => { for (const x of list) x.m.carded = Math.max(ST.carded(x.m), x.m.stock); L.save(); SH.close(); L.renderAll(); UI.toast('Marked as having cards'); } }, m ? 'These have cards already' : 'All of these have cards already') : null,
    h('button', { class: 'quiet row', onclick: () => { SH.close(); go('#libCards'); if (m) C.pick(m.id); } }, 'Preview, test page and other options'));
}
window.MouldJobs = { press, sell, card };

// ---------- Bench
let more = false;
const jobRow = (cls, pic, t, sub, btn, fn, open) => h('div', { class: 'job ' + cls }, pic, h('button', { class: 't', onclick: open || fn }, h('b', {}, t), h('small', {}, sub)), btn ? h('button', { class: 'go', onclick: fn }, btn) : null);
const face = icon => h('span', { class: 'shot s56', style: 'display:grid;place-items:center;background:var(--surface-2);color:var(--primary)' }, ico(icon));
function bench() {
  const host = $('#p-bench'); if (!host) return;
  const c = ST.counts(), news = ST.toPrint(), prs = ST.toPress(), B = window.MouldBake, left = B ? B.left() : 0, about = B && B.about(), stock = ST.inStock(), cards = ST.toCard();
  const cell = (n, t, icon, fn) => h('button', { class: n ? '' : 'zero', 'data-stage': t.toLowerCase(), 'aria-label': `${t}: ${n}`, onclick: fn }, ico(icon), h('b', {}, n), t);
  host.replaceChildren(h('div', { class: 'line' }, cell(c.print, 'Print', 'printer', () => window.MouldPlate.show()), cell(c.press, 'Press', 'press', () => go('#makePress')), cell(c.bake, 'Bake', 'clock', () => go('#makeBake')),
    cell(c.card, 'Card', 'card', () => go('#libCards')), cell(c.sell, 'Sell', 'shop', () => UI.page('shop'))), h('h2', { class: 'ptitle' }, 'Next up'));
  const add = (...k) => host.append(...k.filter(Boolean)); let any = 0;
  if (left > 0) { any++; const r = jobRow('run', face('clock'), 'In the oven', h('span', {}, h('span', { class: 'bakeleft' }, B.fmt(left)), ' left'), 'Stop', () => { if (r.dataset.arm) B.stop('Timer stopped'); else { r.dataset.arm = '1'; r.querySelector('.go').textContent = 'Tap again'; setTimeout(() => { if (r.isConnected) { delete r.dataset.arm; r.querySelector('.go').textContent = 'Stop'; } }, 3000); } }, () => go('#makeBake')); add(r); }
  for (const p of ST.plates()) { any++; add(window.MouldPlate.row(p)); }
  if (news.length) {
    any++; const n = Math.min(news.length, ST.SPOTS);
    add(h('div', { class: 'hero', id: 'benchPrint' }, h('div', { class: 'strip' }, news.slice(0, 6).map(m => shot(m, '', 120))),
      h('div', { class: 'cap' }, h('b', {}, `Print ${s(news.length, 'new mould')}`), h('span', {}, news.length > ST.SPOTS ? `first ${ST.SPOTS} fill a plate` : n === ST.SPOTS ? 'a full plate' : `${n} of ${ST.SPOTS} spots`)),
      h('button', { class: 'big', id: 'benchPlate', onclick: () => window.MouldPlate.fill(news) }, 'Make print plate'),
      h('button', { class: 'quiet', id: 'benchSkip', onclick: () => { for (const m of news) m.skip = true; L.save(); L.renderAll(); UI.toast('Left off the Bench. They stay in Moulds.'); } }, 'Not these')));
  }
  const show = more ? prs : prs.slice(0, 3);
  for (const m of show) { any++; add(jobRow('press', shot(m, 's56'), `Press ${m.name}`, `${s(m.inserts, 'printed mould')}, none in stock`, 'Log it', () => press(m), () => L.showMould(m))); }
  if (prs.length > show.length) add(h('button', { class: 'quiet row', onclick: () => { more = true; bench(); } }, `${prs.length - show.length} more to press`));
  if (c.bake && left <= 0 && about) { any++; add(jobRow('bake', face('clock'), `Bake ${s(c.bake, 'piece')}`, `${about.min} min${about.temp ? ' at ' + about.temp : ''}`, 'Start', () => B.start(about.c), () => go('#makeBake')),
    h('button', { class: 'quiet row', id: 'benchBaked', onclick: () => { for (const p of ST.rawList()) delete p.raw; L.save(); L.renderAll(); UI.toast('Marked as baked'); } }, 'Baked already')); }
  if (c.card) { any++; add(jobRow('cards', shot(cards[0], 's56'), `Make ${s(c.card, 'card')}`, cards.length === 1 ? cards[0].name : `${cards[0].name} and ${cards.length - 1} more`, 'Make', () => card(cards.length === 1 ? cards[0] : null))); }
  if (stock.length) { any++; add(jobRow('sell', shot(stock[0], 's56'), 'Sell', `${s(c.sell, 'piece')} in stock`, 'Open', () => UI.page('shop'))); }
  if (!any) add(h('div', { class: 'calm' }, ico('bench'), h('h2', {}, 'Bench is clear'), h('p', {}, 'Make a design and save it. It shows here, ready to print.'),
    h('button', { class: 'big', onclick: () => door('evolve') }, 'Grow new shapes'), h('button', { class: 'big alt', onclick: () => window.MouldPlate.show() }, 'Pick moulds to print')));
}

// ---------- Create
const typeOf = st => { const t = UI.ptype(st); return t && t.pair && !t.old ? 'earring' : 'pendant'; };
let seen = '', kind = 'pendant';      // follows the open design until you tap the other one
function setKind() { const b = document.querySelector(`#ptypeSeg button[data-t="${kind}"]`); if (b && !b.classList.contains('on')) b.click(); }
function door(d) {
  if (d === 'mould') { L.startPick(); return; }
  if (d === 'maps') { UI.page('maps'); return; }      // always a pendant
  setKind();
  if (d === 'evolve') { UI.page('design'); $('#fromEvolve').click(); }
  else if (d === 'draw') UI.page('draw');
  else if (d === 'photo') { UI.page('design'); $('#fromPhoto').click(); }
  else if (d === 'random') { UI.page('design'); $('#rand').click(); }
  else { UI.page('design'); const f = $('#eq'); if (f) { f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); } }
}
function create() {
  const host = $('#p-create'); if (!host) return;
  const M = L.db().moulds, faces = M.filter(m => m.evo).concat(M).filter((m, i, a) => a.indexOf(m) === i).slice(0, 7), st = UI.state(), nm = UI.name(), ty = typeOf(st); if (ty !== seen) { seen = ty; kind = ty; }
  const tile = (d, t, sub, ...win) => h('button', { class: 'door', 'data-door': d, onclick: () => door(d) }, h('span', { class: 'win' }, ...win), h('b', {}, t), h('small', {}, sub));
  const three = a => a.length ? a.map(m => PIC(m, 120)) : [ico('spark')];
  const last = localStorage.getItem('mould.lastDesign') || 'design';
  host.replaceChildren(
    h('div', { class: 'seg solid', id: 'createType', role: 'group', 'aria-label': 'What to make' }, [['pendant', 'Pendant'], ['earring', 'Earring'], ['roller', 'Roller']].map(([k, t]) => h('button', { class: k === kind ? 'on' : '', 'data-t': k, 'aria-pressed': String(k === kind), onclick: () => { if (k === 'roller') { UI.page('roller'); return; } kind = k; create(); } }, t))),
    h('div', { class: 'doors' }, tile('evolve', 'Evolve', 'Grow shapes by feel', ...three(faces.slice(0, 3))), tile('draw', 'Draw', 'Freehand, symmetry', ico('draw')), tile('photo', 'Photo', 'Trace or portrait', ico('photo')),
      tile('maps', 'Maps', 'A place you pick', ico('map')), tile('formula', 'Formula', 'Type or pick a pattern', h('code', {}, 'r = 1 + 0.2 cos 5t')), tile('random', 'Random', 'Roll a surprise', ico('dice')), tile('mould', 'From a mould', 'Change one you saved', ...three(faces.slice(-3)))),
    h('div', { class: 'job', id: 'createLast' }, h('span', { class: 'shot s56' }, PIC({ id: '', text: st.text, state: Object.assign({}, st) }, 160)), h('button', { class: 't', onclick: () => UI.page(last) }, h('b', {}, 'Carry on'), h('small', {}, nm || 'Your last design')), h('button', { class: 'go', onclick: () => UI.page(last) }, 'Open')));
}
$('#makeBack').onclick = () => UI.page('bench');
L.hooks.push(bench, create);
window.MouldBench = { render: bench, create };
bench(); create();
})();
