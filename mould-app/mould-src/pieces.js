/* Single pieces: every handmade piece is its own thing, so each one in stock can have its own number, photos, price, Etsy listing and sale.
   m.pieces = [{ id, n, pics, coverOf, etsy, price: only if it differs, sold: { sale, date, where } }]. m.stock stays the count that everything else uses.
   Pieces with nothing on them yet ("blank") come and go with that count. One with photos or a listing never goes by itself: if the count drops
   below them, the app asks which ones are gone.
   view(m, p) is a piece dressed as a mould: photos, words and the draft are its own, everything else comes from its mould. So Photos and Etsy work on both. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI, F = window.MouldFull, P = window.MouldPhotos, PH = L.photos, ico = P.ico, { h, chip, twoTap, field, today, money } = L.kit;
const $ = s => document.querySelector(s), E = () => window.MouldEtsy, J = () => window.MouldJobs || {}, MOST = 120, OWN = ['id', 'pics', 'coverOf', 'etsy', 'price', 'updated', 'sold', 'n'];
const s_ = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`, all = m => Array.isArray(m.pieces) ? m.pieces : [];

const seen = new WeakMap();
function view(m, p) {
  let v = seen.get(p); if (v && v.mould === m) return v;
  v = new Proxy(m, {
    get: (t, k) => k === 'mould' ? m : k === 'piece' ? p : k === 'pieces' ? undefined : k === 'name' ? `${m.name} No. ${p.n}` : k === 'stock' ? (p.sold ? 0 : 1) : k === 'price' ? (p.price != null ? p.price : m.price) : OWN.includes(k) ? p[k] : m[k],
    set: (t, k, x) => { p[k] = x; return true; }, deleteProperty: (t, k) => { delete p[k]; return true; }, has: (t, k) => k in p || k in m,
  });
  seen.set(p, v); return v;
}
const full = p => !!((p.pics && p.pics.length) || PH.get(p.id) || p.price != null || (p.etsy && (p.etsy.id || p.etsy.listed || p.etsy.maybe)));
const here = m => all(m).filter(p => !p.sold), over = m => Math.max(0, here(m).filter(full).length - (m.stock || 0));      // how many are gone without the app knowing which
function sync(m) {                        // blanks follow the count
  const want = Math.min(MOST, m.stock || 0); let l = here(m), n = l.length, ch = false;
  if (n > want) for (const p of l.slice().reverse()) if (n > want && !full(p)) { m.pieces.splice(m.pieces.indexOf(p), 1); n--; ch = true; }
  if (n < want) { if (!Array.isArray(m.pieces)) m.pieces = []; let k = m.pieces.reduce((a, p) => Math.max(a, p.n), 0); while (n++ < want) m.pieces.push({ id: L.kit.uid(), n: ++k }); ch = true; }
  if (ch) L.save();
}
const list = m => { sync(m); return here(m).map(p => view(m, p)); }, gone = m => all(m).filter(p => p.sold).map(p => view(m, p));
const find = id => { for (const m of L.db().moulds) for (const p of all(m)) if (p.id === id) return view(m, p); return null; };
const each = () => L.db().moulds.flatMap(m => all(m).map(p => view(m, p)));
const known = m => here(m).some(full);    // worth asking which one it was
function cover(m) { const l = all(m); for (const p of l) if (!p.sold && PH.get(p.id)) return PH.get(p.id); for (const p of l) if (PH.get(p.id)) return PH.get(p.id); return ''; }
const stillUp = v => !!(v.sold && v.sold.where !== 'Etsy' && v.etsy && (v.etsy.id || v.etsy.listed) && !v.etsy.gone && !v.etsy.down);

// ---------- a sale names its pieces: rec.pieces are their ids, rec.nos the numbers to read
function name(rec, m, ids) { const l = here(m).filter(p => ids.includes(p.id)); delete rec.pieces; delete rec.nos; if (l.length) { rec.pieces = l.map(p => p.id); rec.nos = l.map(p => p.n); } return rec; }
function take(m, rec) { if (!rec || !rec.pieces) return; let up = 0; for (const p of here(m)) if (rec.pieces.includes(p.id)) { p.sold = { sale: rec.id, date: rec.date, where: rec.where }; if (stillUp(view(m, p))) up++; } if (up) setTimeout(() => UI.toast(up === 1 ? 'That piece is still on Etsy. Take it down so it does not sell twice.' : `${up} of those are still on Etsy. Take them down so they do not sell twice.`), 2600); }
function give(m, rec) { if (rec) for (const p of all(m)) if (p.sold && p.sold.sale === rec.id) delete p.sold; }

// ---------- pictures with a number on them
const status = v => { if (v.sold) return ['Sold', '']; const e = v.etsy || {}; if (!P.list(v).length) return ['No photo', '']; const [t, c] = E().status(v); return e.listed && c === 'y' ? ['Listed', 'y'] : e.id && c === 'y' ? ['Draft', 'y'] : c === 'w' ? [/price/.test(t) ? 'No price' : 'Look', 'w'] : ['Ready', '']; };
function tile(v, fn, on) {
  const l = P.list(v), [t, c] = status(v), o = { class: 'pt' + (l.length ? '' : ' none') + (on ? ' on' : ''), 'data-piece': v.id, 'aria-label': `${v.name}, ${t}`, onclick: () => fn(v) }; if (on !== undefined) o['aria-pressed'] = String(!!on);
  return h('button', o, h('span', { class: 'ps' }, l.length ? P.img(v, l[0]) : ico(on === undefined ? 'plus' : 'photo'), on ? h('span', { class: 'pk' }, ico('check')) : null), h('b', {}, 'No. ' + v.n), h('small', { class: c }, t));
}
const grid = (l, fn, on) => h('div', { class: 'pgrid' }, l.map(v => tile(v, fn, on ? on(v) : undefined)));

// which ones? used by every way to sell. sel is a Set of ids; also counts pieces that sale already has
function chooser(m, sel, change, sale) {
  const l = () => { sync(m); return all(m).filter(p => !p.sold || (sale && p.sold.sale === sale)).filter(p => full(p) || sel.has(p.id)).map(p => view(m, p)); };
  const box = h('div', { class: 'pchoose' }), draw = () => { const x = l(); box.replaceChildren(...(x.length ? [h('div', { class: 'lbl' }, 'Which one?'), grid(x, v => { sel.has(v.id) ? sel.delete(v.id) : sel.add(v.id); draw(); change(); }, v => sel.has(v.id))] : [])); };
  box.redraw = draw; draw(); return box;
}
const trim = (sel, q) => { while (sel.size > q) sel.delete([...sel].pop()); };

// ---------- one piece
function one(v0, done) {
  const id = v0.id;
  F.open(v0.name, () => {
    const v = find(id); if (!v) return [h('p', { class: 'hint' }, 'This piece is gone.')]; const m = v.mould, l = P.list(v), e = v.etsy || {};
    const pics = h('div', { class: 'g4' }, l.map((x, i) => h('button', { class: i ? '' : 'cov', 'aria-label': `Photo ${i + 1}`, onclick: () => P.page(v, x) }, P.img(v, x))), l.length < P.MAX && !v.sold ? P.addBtn(() => l.length ? P.pick(v) : P.page(v)) : null);
    if (v.sold) return [stillUp(v) ? upBar(v) : null, h('div', { class: 'okb' }, ico('check'), h('div', {}, v.sold.where ? `Sold, ${v.sold.where}` : 'Gone', h('small', {}, v.sold.date))), l.length ? pics : null,
      v.sold.sale ? h('p', { class: 'hint' }, 'To take the sale back, delete it under Sell, Sales.') : h('button', { class: 'big alt', onclick: () => { delete v.piece.sold; m.stock++; m.updated = Date.now(); L.save(); L.renderAll(); F.draw(); } }, 'Put it back in stock'),
      h('div', { class: 'btns' }, twoTap('Delete this piece and its photos', () => { drop(v); F.back(); }))];
    const pr = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', id: 'pcPrice', value: v.piece.price != null ? v.piece.price : '', placeholder: m.price ? `${m.price} like the rest` : '0.00', oninput: ev => { const x = parseFloat(ev.target.value); if (x > 0) v.price = x; else delete v.piece.price; L.save(); } });
    return [pics, l.length ? null : h('p', { class: 'hint' }, `Add photos of this exact piece. They stay with No. ${v.n}.`), h('div', { class: 'ed' }, field('Price of this one', pr)),
      h('button', { class: 'big', id: 'pcEtsy', onclick: () => E().page(v) }, ico('tag'), E().label(v)), h('button', { class: 'big alt', id: 'pcSell', onclick: () => { F.clear(); J().sell(m, [id]); } }, ico('shop'), 'Sold this one'),
      h('div', { class: 'btns' }, twoTap('Remove, it broke or I kept it', () => { drop(v); m.stock = Math.max(0, m.stock - 1); m.updated = Date.now(); L.save(); L.renderAll(); F.back(); }))];
  }, done);
}
function drop(v) { const m = v.mould; if (v.etsy && v.etsy.id && !v.sold) UI.toast('Its Etsy draft is still there. Delete that on Etsy.'); P.wipe(v); m.pieces = all(m).filter(p => p !== v.piece); L.save(); }
function upBar(v) {
  return h('div', { class: 'amb up', 'data-up': v.id }, h('div', {}, `${v.name} sold, but it is still on Etsy`, h('small', {}, 'Take it down there so it does not sell twice.')),
    h('div', { class: 'btns' }, v.etsy.id ? chip('Open on Etsy', () => E().open(v)) : null, chip('It is down now', () => { v.etsy.down = true; L.save(); L.renderAll(); F.draw(); }, 'on')));
}

// ---------- all the pieces of one mould
function adopt(m) {                       // photos or a draft from before pieces were single: they go on the first piece with nothing on it
  const e = m.etsy || {}, had = P.list(m).length, t = list(m).find(v => !full(v.piece)); if (!t || !(had || e.id || e.listed)) return null;
  const go = async () => {
    try {
      if (had) { await P.own(m); const c = PH.get(m.id); t.piece.pics = m.pics; t.piece.coverOf = m.coverOf; if (c) await PH.set(t.id, c); delete m.pics; delete m.coverOf; await PH.del(m.id); }
      if (e.id || e.listed || e.maybe) { const x = t.piece.etsy = {}; for (const k of ['id', 'sent', 'bad', 'maybe', 'mayPic', 'listed', 'gone']) if (e[k] !== undefined) { x[k] = e[k]; delete e[k]; } if (x.id) UI.toast('Set that listing’s quantity to 1 on Etsy.'); }
    } catch (er) { UI.toast('Could not move them: ' + er.message); }
    m.updated = Date.now(); L.save(); L.renderAll(); F.draw();
  };
  return h('div', { class: 'amb' }, had ? `${s_(had, 'photo')} from before ${had === 1 ? 'is' : 'are'} not on a piece yet` : 'The Etsy listing from before is not on a piece yet', h('div', { class: 'btns' }, chip(`Put ${had === 1 || !had ? 'it' : 'them'} on No. ${t.n}`, go, 'on')));
}
let showGone = false;
function page(m0, done) {
  const id = m0.id;
  F.open(m0.name + ' pieces', () => {
    const m = L.kit.byId(id); if (!m) return []; const l = list(m), sold = gone(m), miss = over(m), pics = l.filter(v => P.list(v).length), up = sold.filter(stillUp), n = k => l.filter(v => v.etsy && v.etsy[k]).length, can = l.filter(v => E().sendable(v));
    const line = [s_(l.length, 'piece'), `${pics.length} with photos`, n('listed') ? `${n('listed')} listed` : '', sold.length ? `${sold.length} sold` : ''].filter(Boolean).join(', ');
    if (miss) return [h('div', { class: 'amb', id: 'pcMiss' }, `${s_(miss, 'piece')} sold or gone. Which ${miss === 1 ? 'one' : 'ones'}?`, h('small', {}, `Stock says ${m.stock || 0}, but ${l.length} have photos or a listing.`)), grid(l, v => { v.piece.sold = { sale: null, date: today(), where: '' }; m.updated = Date.now(); L.save(); L.renderAll(); F.draw(); }, () => false),
      h('button', { class: 'big alt', onclick: () => { m.stock = l.length; m.updated = Date.now(); L.save(); L.renderAll(); F.draw(); } }, `None, I still have all ${l.length}`)];
    return [h('p', { class: 'hint', id: 'pcLine' }, line), ...up.map(upBar), adopt(m), l.length ? grid(l, v => P.list(v).length ? one(v) : P.page(v, null, null)) : h('p', { class: 'hint' }, 'None in stock. Press some on the Bench, or set the count in Stock.'),
      m.stock > MOST ? h('p', { class: 'hint' }, `The first ${MOST} show here.`) : null,
      E().canSend() ? h('button', { class: 'big', id: 'pcSend', disabled: !can.length, onclick: () => E().bulk(m.name, () => list(m)) }, can.length ? `Make ${s_(can.length, 'Etsy draft')}` : 'No drafts to make yet') : null,
      h('button', { class: 'big alt', id: 'pcWords', onclick: () => E().words(m) }, 'Words and price for all of them'),
      E().canSet() ? h('button', { class: 'big ghost', onclick: () => E().settings() }, 'Set up drafts in one tap') : null,
      sold.length ? h('button', { class: 'quiet row', id: 'pcGone', onclick: () => { showGone = !showGone; F.draw(); } }, showGone ? 'Hide sold' : `Show ${sold.length} sold`) : null, sold.length && showGone ? grid(sold, v => one(v)) : null];
  }, done);
}
// the row on a mould's sheet in Stock
function strip(m, done) {
  const l = list(m), pics = l.filter(v => P.list(v).length).length, show = l.slice().sort((a, b) => (P.list(b).length ? 1 : 0) - (P.list(a).length ? 1 : 0) || a.n - b.n).slice(0, 4), miss = over(m);
  return [h('div', { class: 'khead pich' }, h('h2', {}, 'Pieces', h('small', {}, miss ? 'say which ones sold' : pics ? `${pics} of ${l.length} with photos` : 'no photos yet')), h('button', { class: 'chip', id: 'pcOpen', onclick: () => page(m, done) }, l.length > 4 ? `All ${l.length}` : 'Open')),
    grid(show, v => miss ? page(m, done) : P.list(v).length ? one(v, done) : P.page(v, null, done))];
}
// on top of the Stock wall: what needs him
function alerts() {
  const out = [];
  for (const m of L.db().moulds) { const k = over(m); if (k) out.push(h('button', { class: 'amb tap', onclick: () => page(m) }, `${m.name}: ${s_(k, 'piece')} sold or gone. Tap to say which.`)); }
  for (const v of each()) if (stillUp(v)) out.push(upBar(v));
  return out;
}
window.MouldPieces = { list, gone, find, each, known, over, cover, name, take, give, chooser, trim, page, one, strip, alerts, tile, grid, all, full, views: m => all(m).map(p => view(m, p)) };
})();
