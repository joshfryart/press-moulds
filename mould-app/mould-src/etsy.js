/* Etsy: the words, price and photos of a piece ready to copy over (works anywhere, no sign-in), a tick-off list for a collection,
   and, in the app once Etsy is set up, drafts made straight in his shop. The app never publishes: a draft is seen by nobody until he does that on Etsy.
   The key and the sign-in are kept by the app itself, locked away from this page (Etsy.kt); this page only asks for things by name and gets the answer.
   m.etsy = { title, desc, tags, price: only what he changed; id: the draft; sent: { photo: its Etsy number }; bad: { photo: why };
              section: his shop section, on a mould only; down: sold somewhere else and taken off Etsy again;
              maybe: a create with no answer; mayPic: a photo with no answer; listed: true }
   m is a mould, or one piece of it (pieces.js): a piece is always one listing of one, with its own photos, and takes the words of its mould with its number added. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI, F = window.MouldFull, P = window.MouldPhotos, MM = window.MouldMoney, { h, chip, twoTap, field, money } = L.kit, ico = P.ico, PC = window.MouldPieces, byId = id => L.kit.byId(id) || PC.find(id);
const $ = s => document.querySelector(s), hint = t => h('p', { class: 'hint' }, t), A = () => window.MouldApp, can = () => !!(A() && A().etsyState);
const SHOP = 'https://www.etsy.com/your/shops/me/tools/listings', DRAFTS = SHOP + '/state:draft', EDIT = 'https://www.etsy.com/your/shops/me/listing-editor/edit/', KEYS = 'https://www.etsy.com/developers/your-apps', RETURN = 'https://joshfryart.github.io/press-moulds/etsy.html';
const s_ = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

// ---------- asking the app
let n = 0; const wait = {};
window.__etsy = (id, ok, txt) => { const w = wait[id]; if (!w) return; delete wait[id]; let j = {}; try { j = JSON.parse(txt); } catch (e) {} if (ok) w[0](j); else { const e = new Error(j.error || 'Etsy did not answer'); e.status = j.status || 0; e.sure = !!j.sure; e.signIn = !!j.signIn; e.hard = !e.sure || e.signIn || !e.status; w[1](e); } };
const ask = (op, o, b64) => new Promise((res, rej) => { const id = 'e' + ++n; wait[id] = [res, rej]; A().etsyCall(id, op, JSON.stringify(o || {}), b64 || ''); });
const state = () => { if (!can()) return {}; try { return JSON.parse(A().etsyState()); } catch (e) { return {}; } };
const conf = () => { const DB = L.db(); return DB.etsy && typeof DB.etsy === 'object' ? DB.etsy : (DB.etsy = {}); };
const ready = () => { const s = state(), c = conf(); return !!(s.keys && s.signed && c.ship && (c.ready || !((c.lists || {}).ready || []).length)); };      // Etsy refuses a draft with no shipping or no time
const pickFirst = () => { const c = conf(); return !c.ship ? 'Pick your shipping first.' : ready() ? '' : 'Pick how fast you send first.'; };

// ---------- weight and size. A shipping profile that works out the postage itself ("calculated") only takes a listing that has both.
// He types them once for a kind of piece (conf().size.pendant); a design can have its own (m.etsy.size). Never guessed.
const SIZE = [['g', 'Weight, grams'], ['l', 'Length, cm'], ['w', 'Width, cm'], ['h', 'Thickness, cm']], fullSize = z => !!z && SIZE.every(([k]) => z[k] > 0);
const prof = () => ((conf().lists || {}).ship || []).find(x => String(x.id) === String(conf().ship)), calc = () => !!(prof() || {}).calc;
const kindSize = k => (conf().size || {})[k], sizeOf = m => { const d = m.piece ? m.mould : m, own = d.etsy && d.etsy.size; return fullSize(own) ? own : kindSize(kind(m).one); };
const noSize = m => calc() && !(m.etsy && m.etsy.id) && !fullSize(sizeOf(m));
const CALC = 'Your Etsy shipping works out the postage itself, so it needs a weight and size.';
const sizeWords = z => `${z.g} g, ${z.l} x ${z.w} x ${z.h} cm`;
function sizeForm(z, keep, id) { return h('div', { class: 'ed' }, h('div', { class: 'two', id }, SIZE.map(([k, t]) => field(t, h('input', { type: 'number', inputMode: 'decimal', step: '0.1', min: '0', id: `${id}-${k}`, value: (z || {})[k] || '', oninput: ev => { const v = parseFloat(ev.target.value); keep(k, v > 0 ? v : 0); L.save(); } }))))); }
function sizeCard(k, then) {             // for every piece of this kind
  const c = conf(), all = c.size || (c.size = {});
  return h('div', { class: 'card', id: 'etSize' }, h('h3', {}, `Weight and size of one ${k}`), hint(`Weigh and measure it on its card, ready to pack. Every ${k} uses this.`), sizeForm(all[k], (f, v) => { (all[k] || (all[k] = {}))[f] = v; then(); }, 'etz'));
}
// Etsy's own words made plain. all = the shop's set-up is the trouble, so every piece would get the same answer
const TALK = [
  [/calculated shipping|item_weight|item_length|item_width|item_height|item_dimensions/i, () => { const p = prof(); if (p) p.calc = true; L.save(); return CALC; }],
  [/readiness|processing (profile|time)/i, () => ((conf().lists || {}).ready || []).length ? 'Etsy needs to know how fast you send. Pick a time under Ready in.' : 'Etsy needs to know how fast you send. Add a processing profile on Etsy, then tap Read my shop again in Etsy settings.'],
  [/shipping[ _]profile/i, () => 'Etsy does not take that shipping any more. Open Etsy settings, tap Read my shop again, then pick one.'],
  [/return[ _]polic/i, () => 'Etsy wants a return policy. Set one on Etsy under Settings, then try again.'],
];
function talk(e) { if (e.status === 400) for (const [re, f] of TALK) if (re.test(e.message)) { e.message = f(); e.all = true; break; } return e; }
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const go = url => { if (A() && A().openEtsy) A().openEtsy(url); else window.open(url, '_blank', 'noopener'); };

// ---------- the words, inside Etsy's limits
const kind = m => UI.ptype(m.state || {});
const plain = t => t.replace(/&/g, 'and').replace(/[%:+$^`]/g, ' ').replace(/\s+/g, ' ').trim();
const cut = (t, n) => { if (t.length <= n) return t; const c = t.slice(0, n + 1), i = c.lastIndexOf(' '); return c.slice(0, i > n / 2 ? i : n).trim(); };
const tagList = t => [...new Set(t.split(',').map(x => x.replace(/[^\p{L}\p{N} '’™©®-]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean))];
const mapOf = m => window.MouldMapCore.mapOf(m && m.state);
// the map's makers must be named where it is sold, also when the words were changed by hand
const named = (m, t) => mapOf(m) && !/openstreetmap/i.test(t) ? t.trimEnd() + '\n\n' + window.MouldMapCore.credit(mapOf(m)).join(', ') + '.' : t;
const OWN = {
  title: m => { const p = kind(m); return cut(plain(`${m.name} clay ${p.pair ? 'earrings' : p.one}, handmade ${mapOf(m) ? 'map' : 'math art'} ${p.pair ? 'jewelry' : p.one === 'pendant' ? 'necklace' : 'gift'}`), 140); },
  desc: m => window.MouldMarket.listingText(m).split('\n').filter(l => !/^Price: |available\.$/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').replace('\nMade from ', (kind(m).one === 'pendant' ? '\nOn a leather cord.' : '') + '\nMade from '),
  tags: m => { const p = kind(m), nm = plain(m.name).toLowerCase(); return ['clay ' + (p.pair ? 'earrings' : p.one), ...(mapOf(m) ? ['map', 'street map', 'handmade', 'city'] : ['math art', 'handmade', 'geometric']), ...(p.one === 'pendant' ? ['leather cord'] : []), 'polymer clay', 'unique gift', ...(nm.length <= 20 ? [nm] : [])].join(', '); },
  price: m => m.price || 0,
};
const made = (m, k) => {                 // what stands there before he changes it on this one
  const up = m.piece && m.mould.etsy; if (k === 'price') return m.piece && m.piece.price != null ? m.piece.price : up && up.price != null ? up.price : OWN.price(m);
  if (!m.piece) return OWN[k](m); if (k === 'title') return up && up.title != null ? cut(up.title, 128) + ' No. ' + m.n : OWN.title(m);
  if (k === 'desc') return up && up.desc != null ? up.desc : OWN.desc(m).replace(/Made by hand, so each one is a little different\.$/, 'Made by hand, so each one is different. The photos show the exact piece you get.');
  return up && up.tags != null ? up.tags : OWN.tags(m.mould);
};
const val = (m, k) => { const e = m.etsy || {}; return e[k] != null ? e[k] : made(m, k); };
const section = m => {                   // the shop section all pieces of a mould go in: his pick, or the one with the same name
  const d = m.piece ? m.mould : m, l = (conf().lists || {}).sections || [], own = d.etsy && d.etsy.section, low = t => String(t).trim().toLowerCase();
  if (own != null) return l.find(x => x.id === own) || null; return l.find(x => low(x.name) === low(d.name)) || l.find(x => (d.colls || []).some(c => low(c) === low(x.name))) || null;
};
function put(m, k, v) { const e = m.etsy || (m.etsy = {}); if (k === 'price') { delete e.price; if (v > 0) m.price = v; else if (m.piece) delete m.piece.price; else m.price = 0; m.updated = Date.now(); L.save(); return; } if (v === made(m, k) || (k !== 'price' && !String(v).trim())) delete e[k]; else e[k] = v; m.updated = Date.now(); L.save(); }
function wrong(m) {                      // what stops a draft, in his words
  const t = val(m, 'title').trim(), tags = tagList(val(m, 'tags')), many = ['%', ':', '&', '+'].find(c => t.split(c).length > 2);
  if (!P.list(m).length) return 'Needs a photo';
  if (!(val(m, 'price') > 0)) return 'Needs a price';
  if (t.length > 140) return `Title is ${t.length} letters, Etsy takes 140`;
  if (/[$^`]/.test(t)) return 'Title cannot have $, ^ or `'; if (many) return `Title can have only one ${many}`;
  if (tags.length > 13) return `${tags.length} tags, Etsy takes 13`;
  const long = tags.find(x => x.length > 20); if (long) return `Tag too long: ${long}`;
  return '';
}
const left = m => { const e = m.etsy || {}; return P.list(m).slice(0, 20).filter(id => !(e.sent || {})[id]); };
function status(m) {                     // [words, y good / w needs him]
  const e = m.etsy || {}, k = e.id ? left(m).length : 0;
  if (e.id && k) return [Object.keys(e.bad || {}).length ? `Draft made, ${s_(k, 'photo')} did not send` : `Draft made, ${s_(k, 'photo')} to send`, 'w'];
  if (e.listed) return ['Listed on Etsy', 'y']; if (e.id) return ['Draft on Etsy', 'y'];
  const w = wrong(m); return w ? [w, 'w'] : [s_(P.list(m).length, 'photo') + ', ready', ''];
}
const label = m => { const e = m.etsy || {}; return e.listed ? 'Listed on Etsy' : e.id ? 'Draft on Etsy' : 'List on Etsy'; };

// ---------- sending one piece. Every step is written down before the next, so a stop halfway never makes a second draft
const same = t => { const d = document.createElement('textarea'); d.innerHTML = String(t || '').replace(/</g, '&lt;'); return d.value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); };
let sending = false;
async function sendOne(m, qty, step) {
  const e = m.etsy || (m.etsy = {}), c = conf(), note = () => { m.updated = Date.now(); L.save(); };
  if (!e.id) {
    const bad = wrong(m) || pickFirst(); if (bad) throw new Error(bad);
    if (noSize(m)) { const er = new Error(CALC); er.all = true; throw er; }
    const title = val(m, 'title').trim();
    if (e.maybe) {                       // last time Etsy never answered: look before making another
      step('Checking Etsy for the last try…');
      const d = (await ask('drafts')).drafts.find(d => same(d.title) === same(e.maybe.title) && d.made * 1000 > e.maybe.at - 180000 && ![...L.db().moulds, ...PC.each()].some(x => x.etsy && String(x.etsy.id) === String(d.id)));
      if (d) { e.id = String(d.id); e.sent = {}; } delete e.maybe; note();
    }
    if (!e.id) {
      step('Making the draft…'); e.maybe = { title, at: Date.now() }; note();
      try {
        const r = await ask('create', { title, description: named(m, val(m, 'desc')), price: (+val(m, 'price')).toFixed(2), quantity: m.piece ? 1 : Math.min(999, Math.max(1, qty || m.stock || 1)), tags: tagList(val(m, 'tags')), ship: c.ship, ready: c.ready || 0, section: (section(m) || {}).id || 0, size: fullSize(sizeOf(m)) ? sizeOf(m) : null,
          pair: !!kind(m).pair, kind: kind(m).one, materials: [(m.clay || (m.state && m.state.clay) || 'Polymer clay').replace(/[^\p{L}\p{N} ]/gu, ' '), ...(kind(m).one === 'pendant' ? ['Leather cord'] : [])] });
        e.id = String(r.id); e.sent = {}; e.bad = {}; delete e.listed; delete e.maybe; note();
      } catch (er) { if (er.sure) { delete e.maybe; note(); } throw talk(er); }
    }
  }
  e.sent = e.sent || {}; e.bad = {}; const all = P.list(m).slice(0, 20), todo = left(m); let stop = null;
  if (todo.length && e.mayPic) {         // a photo that may have landed: count what the draft has
    const on = (await ask('images', { id: e.id })).images.filter(i => !Object.values(e.sent).map(String).includes(String(i.id)));
    if (on.length && todo.includes(e.mayPic)) e.sent[e.mayPic] = on[on.length - 1].id; delete e.mayPic; note();
  }
  for (const id of left(m)) {
    step(`Sending photo ${all.indexOf(id) + 1} of ${all.length}…`);
    try {
      const b = await P.bytes(m, id); e.mayPic = id; note();
      const r = await ask('image', { id: e.id, rank: all.indexOf(id) + 1, name: `${P.slug(m)}-${all.indexOf(id) + 1}.jpg` }, b64(b)); e.sent[id] = r.id; delete e.mayPic; note();
    } catch (er) {
      if (er.sure) delete e.mayPic; e.bad[id] = er.message; note();
      if (er.status === 404) { stop = new Error('That draft is no longer on Etsy. Make a new one.'); e.gone = true; note(); break; }
      if (er.hard) { stop = er; break; }                  // no internet or signed out: the rest would fail too
    }
  }
  const k = left(m).length; if (stop) throw stop; if (k) throw new Error(`${s_(k, 'photo')} did not send. ${Object.values(e.bad)[0] || ''}`.trim());
}

// ---------- one piece
const photos = m => { const l = P.list(m); return h('div', { class: 'g4' }, l.slice(0, 20).map((x, i) => h('button', { class: i ? '' : 'cov', 'aria-label': `Photo ${i + 1}`, onclick: () => P.page(m, x) }, P.img(m, x))), l.length < P.MAX ? P.addBtn(() => l.length ? P.pick(m) : P.page(m)) : null); };
const copyBtn = (what, get) => chip('Copy', async () => { const t = h('textarea', { value: get(), style: 'position:fixed;opacity:0;top:0' }); document.body.append(t); const ok = await window.MouldMarket.copyText(t); t.remove(); UI.toast(ok ? what + ' copied' : 'Could not copy. Hold the text to copy it.'); });
const cost = k => { const e = MM.costs().etsy; return h('div', { class: 'amb' }, `Publishing ${k > 1 ? `all ${k} later ` : ''}costs $${(k * e.list).toFixed(2)} USD on Etsy, about ${money(k * e.list * e.rate)}. ${k > 1 ? 'Each listing' : 'The listing'} runs 4 months.`); };
async function gallery(m) {
  try { const l = P.list(m), fs = await P.toFiles(m, l), msg = UI.sendFiles(fs, A() && A().saveGallery ? 'gallery' : false); UI.toast(msg || `${s_(l.length, 'photo')} saved`); } catch (e) { UI.toast('Could not save: ' + e.message); }
}
function pickers() {                     // shipping and time, from his shop
  const c = conf(), o = c.lists || {}, sel = (k, list, id) => { const s = h('select', { id }, h('option', { value: '' }, 'Pick one'), (list || []).map(x => h('option', { value: x.id }, x.name))); s.value = c[k] || ''; s.onchange = () => { c[k] = s.value; L.save(); F.draw(); }; return s; };
  return [field('Shipping', sel('ship', o.ship, 'etShip')), (o.ready || []).length ? field('Ready in', sel('ready', o.ready, 'etReady')) : h('span')];
}
function page(m0, done) {
  const id = m0.id; let qty = m0.stock || 1, msg = '', sizing = false, why = ''; if (can() && state().signed) look();
  F.open('List on Etsy', () => {
    const m = byId(id); if (!m) return []; const e = m.etsy || {}, l = P.list(m), st = state(), nl = left(m).length;
    const run = async () => { if (sending) return; sending = true; msg = 'Starting…'; why = ''; F.draw(); await look(); const btn = t => { msg = t; const b = $('#etSend'); if (b) b.textContent = t; };
      try { await sendOne(m, qty, btn); UI.toast('Draft made on Etsy'); msg = ''; } catch (er) { msg = ''; why = er.message; if (!er.all) UI.toast(er.message); } sending = false; L.renderAll(); F.draw(); };
    const listed = h('button', { class: 'big ghost', id: 'etListed', onclick: () => { const e = m.etsy || (m.etsy = {}); e.listed = !e.listed; L.save(); L.renderAll(); F.draw(); } }, e.listed ? 'Not listed any more' : 'I published it, tick it off');
    if (e.id) {
      const bad = Object.keys(e.bad || {}).length;
      return [h('div', { class: nl ? 'amb' : 'okb', id: 'etDone' }, nl ? null : ico('check'), h('div', {}, e.gone ? 'That draft is no longer on Etsy' : nl ? status(m)[0] : e.listed ? 'Listed on Etsy' : `Draft made, ${s_(l.length, 'photo')} sent`, h('small', {}, nl && bad ? Object.values(e.bad)[0] : `${m.name}, ${money(val(m, 'price'))}`))), photos(m),
        nl && !e.gone ? h('button', { class: 'big', id: 'etSend', disabled: sending || !ready(), onclick: run }, sending ? msg : bad ? 'Try again' : `Send ${s_(nl, 'new photo')}`) : null,
        h('button', { class: nl ? 'big alt' : 'big', onclick: () => go(EDIT + e.id) }, e.listed ? 'Open on Etsy' : 'Open on Etsy to publish'), e.listed ? null : cost(1), listed,
        hint('Change the words, price or photo order on Etsy from here on. The app does not touch them again.'),
        h('div', { class: 'btns' }, twoTap('Make a new draft instead', () => { for (const k of ['id', 'sent', 'bad', 'mayPic', 'listed', 'gone']) delete e[k]; L.save(); L.renderAll(); F.draw(); }))];
    }
    const on = can() && st.signed, need = on && noSize(m), no = h('p', { class: 'hint', id: 'etWrong' }), check = () => { const w = wrong(m); no.textContent = w ? w + '.' : ''; const b = $('#etSend'); if (b && !sending) b.disabled = !!w || !ready() || noSize(m); const y = $('#etWhy'); if (y) y.hidden = (need || why === CALC) && !noSize(m); };
    const inp = (k, tag, o) => h(tag, Object.assign({ value: k === 'price' ? (val(m, k) || '') : val(m, k), id: 'et-' + k, oninput: ev => { put(m, k, k === 'price' ? parseFloat(ev.target.value) || 0 : ev.target.value); check(); } }, o));
    const ti = inp('title', 'input', {}), de = inp('desc', 'textarea', { style: 'font-family:Bric,sans-serif;min-height:150px' }), ta = inp('tags', 'textarea', { style: 'font-family:Bric,sans-serif;min-height:74px' }),
      pr = inp('price', 'input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0' }), qt = h('input', { type: 'number', inputMode: 'numeric', step: '1', min: '1', value: qty, id: 'et-qty', oninput: ev => { qty = parseInt(ev.target.value) || 1; } });
    const row = (t, el, tall) => h('div', { class: 'cpf' + (tall ? ' tall' : '') }, field(t, el), copyBtn(t.split(',')[0], () => el.value));
    if (need) sizing = true;
    setTimeout(check, 0);
    return [need || why ? h('div', { class: 'amb', id: 'etWhy' }, why || CALC, need ? h('small', {}, 'Type them once below.') : null) : null, need || (on && sizing && calc()) ? sizeCard(kind(m).one, check) : null,
      h('p', { class: 'hint' }, m.name + (m.piece ? ', one of a kind' : m.stock ? `, ${m.stock} in stock` : ', none in stock')), photos(m),
      h('div', { class: 'ed' }, row('Title', ti), row('Description', de, true), row('Price', pr), m.piece ? null : row('Quantity', qt), row('Tags, up to 13', ta, true), on ? h('div', { class: 'two' }, ...pickers()) : null, on ? secPick(m) : null), on && !sizing ? sizeLine(m, () => { sizing = true; F.draw(); }) : null, no,
      st.currency && st.currency !== 'CAD' ? h('div', { class: 'amb' }, `Your Etsy shop uses ${st.currency}, so the price goes in as ${st.currency}.`) : null,
      e.maybe ? h('div', { class: 'amb' }, 'The last try had no answer from Etsy. The app looks for that draft first, so you do not get two.') : null,
      on ? h('button', { class: 'big', id: 'etSend', disabled: sending || !ready(), onclick: run }, sending ? msg : 'Make Etsy draft') : null,
      on ? hint(pickFirst() || 'Nobody sees a draft. You publish it on Etsy yourself.') : null,
      h('div', { class: 'two', style: 'margin-top:12px' }, h('button', { class: on ? 'big alt' : 'big', disabled: !l.length, onclick: () => gallery(m) }, ico('save'), 'Save photos'), h('button', { class: 'big alt', onclick: () => go(SHOP) }, 'Open Etsy')),
      on ? null : hint('Copy each part over by hand: no keys or sign-in. Works for Ko-fi too.'), can() && !on ? h('button', { class: 'big ghost', onclick: () => settings() }, 'Set up drafts in one tap') : null, listed];
  }, done);
}

const sizeLine = (m, change) => calc() && fullSize(sizeOf(m)) ? h('div', { class: 'cpf', id: 'etSizeLine' }, h('p', { class: 'hint', style: 'margin:0;align-self:center' }, `Each ${kind(m).one}: ${sizeWords(sizeOf(m))}`), chip('Change', change)) : null;
// the shop section, for all pieces of a mould at once
function secPick(m) {
  const d = m.piece ? m.mould : m, l = (conf().lists || {}).sections || [], now = section(m);
  if (!l.length) return hint(`To keep them together in your shop, make a section called ${d.name} on Etsy, then tap Read my shop again in Etsy settings.`);
  const s = h('select', { id: 'etSec' }, h('option', { value: '' }, 'No section'), l.map(x => h('option', { value: x.id }, x.name))); s.value = now ? now.id : ''; s.onchange = () => { (d.etsy || (d.etsy = {})).section = s.value; L.save(); F.draw(); };
  return field(`Shop section, for every ${d.name}`, s);
}
// the words every piece of a mould starts from
function words(m0) {
  const id = m0.id;
  F.open(m0.name + ' words', () => {
    const m = byId(id); if (!m) return []; const own = (m.etsy || {}).size || {}, any = kindSize(kind(m).one), no = h('p', { class: 'hint', id: 'etWrong' }), say = () => { const t = val(m, 'title').length, tags = tagList(val(m, 'tags')), long = tags.find(x => x.length > 20); no.textContent = t > 128 ? `Title is ${t} letters. Keep it to 128 so the number fits.` : tags.length > 13 ? `${tags.length} tags, Etsy takes 13.` : long ? `Tag too long: ${long}.` : ''; };
    const inp = (k, tag, o) => h(tag, Object.assign({ value: k === 'price' ? (val(m, k) || '') : val(m, k), id: 'et-' + k, oninput: ev => { put(m, k, k === 'price' ? parseFloat(ev.target.value) || 0 : ev.target.value); say(); } }, o)), big = 'font-family:Bric,sans-serif;min-height:';
    setTimeout(say, 0);
    return [hint(`Every ${m.name} starts with these. Each piece adds its number to the title. You can still change one piece on its own page.`), h('div', { class: 'ed' }, field('Title', inp('title', 'input', {})), field('Description', inp('desc', 'textarea', { style: big + '150px' })), field(`Price of every ${m.name}, here and on Etsy`, inp('price', 'input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0' })), field('Tags, up to 13', inp('tags', 'textarea', { style: big + '74px' })), can() && state().signed ? secPick(m) : null), no,
      can() && state().signed && calc() ? h('details', { class: 'card', id: 'etOwn', open: fullSize(own) }, h('summary', {}, `${m.name} weighs or measures different`), hint(fullSize(any) ? `Fill all four, or leave empty to use ${sizeWords(any)}, like every ${kind(m).one}.` : `Fill all four, or leave empty to use the same as every ${kind(m).one}.`), sizeForm(own, (f, v) => { const e = m.etsy || (m.etsy = {}); (e.size || (e.size = {}))[f] = v; if (!SIZE.some(([k]) => e.size[k])) delete e.size; m.updated = Date.now(); }, 'eto')) : null, hint('Drafts already on Etsy do not change.')];
  }, () => L.renderAll());
}

// ---------- a collection: tick off, or send the whole set
const inSet = name => L.db().moulds.filter(m => (m.colls || []).includes(name)).sort((a, b) => a.name.localeCompare(b.name));
function row(m, lead, tail, words) { const [t, c] = words || status(m); return h('div', { class: 'crow', 'data-id': m.id }, lead, h('button', { class: 'cv', 'aria-label': `Photos of ${m.name}`, onclick: () => P.page(m) }, P.list(m).length ? P.img(m, P.list(m)[0]) : ico('photo')), h('div', { class: 'tx' }, m.name, h('small', {}, `${val(m, 'price') ? money(val(m, 'price')) : 'No price'}` + (m.piece ? '' : ` · ${m.stock} in stock`)), h('small', { class: c }, t)), tail); }
const tick = (on, t, fn, off) => h('button', { class: 'tk', role: 'checkbox', 'aria-checked': String(on), 'aria-label': t, disabled: !!off, onclick: fn }, h('i', {}, on ? ico('check') : null));
const done = m => !!(m.etsy && m.etsy.id && !left(m).length), listedNow = m => !!(m.etsy && m.etsy.listed);
const sendable = m => !m.sold && !done(m) && !(m.etsy && m.etsy.gone) && !(listedNow(m) && !m.etsy.id) && (!wrong(m) || !!(m.etsy && m.etsy.id));
const old = m => !!(m.etsy && (m.etsy.id || m.etsy.listed));                                   // one listing for the whole mould, from before pieces were single
const units = name => inSet(name).flatMap(m => [...(old(m) ? [m] : []), ...PC.list(m)]);      // every listing the collection needs
function set(name) {
  F.open(name, () => {
    const l = inSet(name), on = can() && state().signed, u = units(name), listed = u.filter(listedNow).length, go2 = u.filter(sendable).length;
    if (!l.length) return [hint('Nothing in this collection yet. Open a mould, Edit, and type the name under Collections.')];
    return [hint('Each piece is its own listing. Open a mould to see its pieces.'),
      ...l.map(m => { const p = PC.list(m), k = f => p.filter(f).length, ph = k(v => P.list(v).length), li = k(listedNow), dr = k(v => done(v) && !listedNow(v)), face = p.find(v => P.list(v).length) || m;
        return h('div', { class: 'crow', 'data-id': m.id }, h('button', { class: 'cv', 'aria-label': `Pieces of ${m.name}`, onclick: () => PC.page(m) }, P.list(face).length ? P.img(face, P.list(face)[0]) : ico('photo')),
          h('div', { class: 'tx' }, m.name, h('small', {}, p.length ? `${s_(p.length, 'piece')}, ${ph} with photos` : 'None in stock'), li || dr ? h('small', { class: 'y' }, [li ? `${li} listed` : '', dr ? s_(dr, 'draft') : ''].filter(Boolean).join(', ')) : null), chip('Open', () => PC.page(m))); }),
      h('p', { class: 'hint', id: 'setCount' }, `${listed} of ${s_(u.length, 'piece')} listed.`), on ? h('button', { class: 'big', id: 'setGo', onclick: () => bulk(name, () => units(name)) }, go2 ? `Make ${s_(go2, 'Etsy draft')}` : 'Make Etsy drafts') : can() ? h('button', { class: 'big ghost', onclick: () => settings() }, 'Set up drafts in one tap') : null];
  });
}
function bulk(name, get) {                // send many: the pieces that are ready, one draft each
  const off = new Set(), said = {}, mine = new Set(), sizing = new Set(); let ran = false, now = '', why = ''; look();
  F.open(name + ' to Etsy', () => {
    const l = get().filter(m => !m.sold), show = l.filter(m => sendable(m) || mine.has(m.id)), go2 = l.filter(m => sendable(m) && !off.has(m.id)), had = l.filter(m => done(m) && !mine.has(m.id)).length, bare = l.filter(m => !P.list(m).length && !old(m)).length, stuck = l.filter(m => P.list(m).length && !sendable(m) && !done(m) && !listedNow(m)), failed = Object.keys(said).length;
    const run = async list => { if (sending) return; sending = true; ran = true; why = ''; now = 'Starting…'; for (const x of off) delete said[x]; F.draw(); await look(); for (const m of list) { delete said[m.id]; mine.add(m.id); }
      for (const [i, m] of list.entries()) { now = `${m.name}, ${i + 1} of ${list.length}…`; F.draw();
        try { await sendOne(m, 0, t => { const b = $('#setSend'); if (b) b.textContent = `${m.name}: ${t}`; }); } catch (e) { said[m.id] = e.message; if (e.all) { for (const x of list.slice(i + 1)) said[x.id] = e.message; break; } if (e.hard && list.length > i + 1) { for (const x of list.slice(i + 1)) said[x.id] = 'Not sent yet'; break; } } }
      const w = [...new Set(Object.values(said))]; why = w.length === 1 && Object.keys(said).length > 1 ? w[0] : ''; sending = false; now = ''; L.renderAll(); F.draw(); if (failed0()) $('#pp').scrollTo(0, 0); };
    const failed0 = () => Object.keys(said).length, need = [...new Set(go2.filter(noSize).map(m => kind(m).one))]; need.forEach(k => sizing.add(k)); const able = () => ready() && !go2.some(noSize), check = () => { const b = $('#setSend'); if (b && !sending) b.disabled = !able(); const y = $('#setNeed'); if (y) y.hidden = !go2.some(noSize); const z = $('#setWhy'); if (z && why === CALC) z.textContent = go2.some(noSize) ? CALC : 'Weight and size are in. Send them again below.'; };
    const made = show.filter(done).length, secs = [...new Set(go2.map(m => (section(m) || {}).name).filter(Boolean))];
    return [ran && !sending ? h('div', { class: failed ? 'amb' : 'okb', id: 'setDone' }, failed ? null : ico('check'), h('div', {}, made || !failed ? `${made} of ${s_(show.filter(m => mine.has(m.id) && (done(m) || !off.has(m.id))).length, 'draft')} on Etsy` : 'No drafts made yet', h('small', { id: 'setWhy' }, why || (made ? 'Nobody sees them until you publish' : 'See why under each piece')))) : hint(show.length ? 'One draft for each piece. Untick any you want to leave out.' : 'Nothing to send yet. Add photos to a piece first.'),
      need.length && why !== CALC ? h('div', { class: 'amb', id: 'setNeed' }, CALC) : null, ...(sending || !calc() ? [] : [...sizing].map(k => sizeCard(k, check))),
      ...show.map(m => { const d = done(m), f = why ? '' : said[m.id], long = f && f.length > 40; const el = row(m, tick(d || !off.has(m.id), `Send ${m.name}`, () => { off.has(m.id) ? off.delete(m.id) : off.add(m.id); F.draw(); }, d || sending), f && !sending ? chip('Try again', () => run([m])) : null, f && !sending ? [long ? 'Not made' : f, 'w'] : said[m.id] && !sending ? ['Not made', 'w'] : d ? null : off.has(m.id) ? ['Left out', ''] : null); if (long && !sending) el.append(h('small', { class: 'w why' }, f)); return el; }),
      ...stuck.map(m => row(m, null, chip('Open', () => page(m)))),
      bare || had ? h('p', { class: 'hint', id: 'setRest' }, [bare ? `${s_(bare, 'piece')} ${bare === 1 ? 'has' : 'have'} no photo yet, so ${bare === 1 ? 'it is' : 'they are'} left out.` : '', had ? `${had} already on Etsy.` : ''].filter(Boolean).join(' ')) : null,
      h('div', { class: 'ed' }, h('div', { class: 'two' }, ...pickers())), pickFirst() ? hint(pickFirst()) : null, go2.length && !sizing.size ? sizeLine(go2[0], () => { sizing.add(kind(go2[0]).one); F.draw(); $('#etSize').scrollIntoView({ block: 'center' }); }) : null, secs.length ? hint(`Goes in your shop section${secs.length > 1 ? 's' : ''} ${secs.join(', ')}.`) : null,
      go2.length || sending ? h('button', { class: 'big', id: 'setSend', style: 'margin-top:16px', disabled: sending || !able(), onclick: () => run(go2) }, sending ? now : `Make ${s_(go2.length, 'Etsy draft')}`) : null,
      made || had ? h('button', { class: go2.length ? 'big alt' : 'big', onclick: () => go(DRAFTS) }, 'Open drafts on Etsy') : null, go2.length || made ? cost(go2.length + show.filter(m => done(m) && !listedNow(m)).length || 1) : null, hint('Ones already made are skipped if you send again, so no doubles.')];
  });
}

// ---------- Etsy settings
let busy = '', lookAt = 0, looking = null;
function look() {                        // reads his shipping again when it may be old: he may have changed it on Etsy. No answer is fine, Etsy still says no itself
  const c = conf(), l = (c.lists || {}).ship || [], known = l.length && l.every(x => x.calc !== undefined);
  if (looking) return looking; if (!can() || !state().signed || (known && Date.now() - lookAt < 6e5)) return Promise.resolve();
  const was = JSON.stringify(c.lists); return looking = ask('load').then(r => { lookAt = Date.now(); took(r); if (JSON.stringify(c.lists) !== was && !sending && $('#pp') && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) F.draw(); }).catch(() => {}).then(() => { looking = null; });
}
function took(r) {
  const c = conf(); c.lists = { ship: r.ship, ready: r.ready, sections: r.sections || [] };
  for (const k of ['ship', 'ready']) if (!(r[k] || []).some(x => String(x.id) === String(c[k]))) c[k] = (r[k] || []).length === 1 ? String(r[k][0].id) : ''; L.save();
}
async function loadShop(say) {
  busy = 'Reading your shop…'; F.draw();
  try { const r = await ask('load'); lookAt = Date.now(); took(r); if (say) UI.toast('Signed in to ' + (r.shop || 'your shop')); if (!r.ship.length) UI.toast('Your shop has no shipping profile yet. Make one on Etsy, then tap Read my shop again.'); }
  catch (e) { UI.toast(e.message); }
  busy = ''; L.renderAll(); F.draw();
}
window.__etsyIn = (ok, msg) => { if (ok) loadShop(true); else { UI.toast(msg || 'Etsy sign-in did not finish'); F.draw(); } renderCard(); };
function settings() {
  let edit = false;
  F.open('Etsy settings', () => {
    const s = state(), o = conf().lists || {}, key = (id, t) => h('input', { id, type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: t, style: '-webkit-text-security:disc' });
    const k1 = key('etKey', 'Paste it here'), k2 = key('etSecret', 'Paste it here');
    return [h('div', { class: 'okb' }, ico('lock'), h('div', {}, 'Your key stays on this phone', h('small', {}, 'Left out of backups, the website and GitHub'))),
      h('div', { class: 'card' }, h('h3', {}, '1. Your Etsy app key'), s.keys && !edit ? h('div', { class: 'cpf' }, h('p', { class: 'hint', style: 'margin:0' }, 'Saved. The app never shows it again.'), chip('Change', () => { edit = true; F.draw(); }))
        : h('div', { class: 'ed' }, hint('You make this on Etsy, once, after your shop is open. Pick Create a seller app and name it Mould Maker. Then open that app, tap Edit your callback URLs and paste this:'), h('div', { class: 'cpf' }, h('small', { style: 'overflow-wrap:anywhere;align-self:center' }, RETURN), copyBtn('Address', () => RETURN)), h('button', { class: 'big alt', onclick: () => go(KEYS) }, 'Open Etsy’s app page'),
          field('Keystring', k1), field('Shared secret', k2), h('button', { class: 'big', id: 'etKeep', onclick: () => { const a = k1.value.trim(), b = k2.value.trim(); if (!a || !b) { UI.toast('Paste both parts'); return; } const er = A().etsyKeys(a, b); if (er) UI.toast(er); else { edit = false; UI.toast('Key saved'); } renderCard(); F.draw(); } }, 'Save key'))),
      h('div', { class: 'card' }, h('h3', {}, '2. Sign in to your shop'), s.signed ? hint(`Signed in${s.shop ? ' to ' + s.shop : ''}.`) : hint('Opens Etsy in your browser, then comes back here.'), h('button', { class: s.signed ? 'big alt' : 'big', id: 'etIn', disabled: !s.keys, onclick: () => { const er = A().etsySignIn(); if (er) UI.toast(er); } }, s.signed ? 'Sign in again' : 'Sign in on Etsy')),
      h('div', { class: 'card' }, h('h3', {}, '3. Pick once'), s.signed ? h('div', { class: 'ed' }, h('div', { class: 'two' }, ...pickers()), h('button', { class: 'big alt', disabled: !!busy, onclick: () => loadShop() }, busy || 'Read my shop again')) : hint('Your shipping profile and how fast you send. Both come from your shop after you sign in.')),
      hint('Etsy asks you to sign in again after 90 days without use.'), s.keys ? h('div', { class: 'btns' }, twoTap('Forget my key and sign-in', () => { A().etsyForget(); delete conf().lists; edit = false; L.save(); renderCard(); F.draw(); })) : null];
  });
}
function renderCard() {
  const host = $('#etsyCard'); if (!host) return; const s = state();
  host.replaceChildren(h('button', { class: 'setrow', id: 'etsyGo', onclick: () => can() ? settings() : UI.toast('Drafts on Etsy need the app. Here you can copy each listing over.') }, h('span', {}, 'Etsy', h('small', {}, !can() ? 'Drafts need the app' : s.signed ? `Signed in${s.shop ? ' to ' + s.shop : ''}` : s.keys ? 'Key saved, sign in next' : 'Send drafts to your shop')), ico('next')));
}
window.MouldEtsy = { page, words, set, bulk, section, sendable, canSend: () => can() && state().signed, canSet: () => can() && !state().signed, open: m => go(EDIT + m.etsy.id), settings, label, status, sendOne, wrong, val };
L.hooks.push(renderCard); L.renderAll();
})();
