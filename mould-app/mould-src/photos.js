/* Photos of the finished pieces: up to 20 for each one, kept on the phone at the size Etsy asks for (2,000 px, under 1 MB).
   The first photo is the cover: a small copy of it is the picture used all over the app and the only one that goes in backups.
   The big ones live in their own store ('mould-photos'); m.pics holds their order. The app also puts a copy of each in Downloads.
   Also here: MouldFull, the full-screen page with a Back button that Photos and Etsy use. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI, SH = window.MouldSheet, PH = L.photos, { h, chip, twoTap } = L.kit, PC = () => window.MouldPieces, byId = id => L.kit.byId(id) || (PC() && PC().find(id));      // m is a mould or one piece of it (pieces.js)
const $ = s => document.querySelector(s), MAX = 20, SIDE = 2000, LIMIT = 1e6;
const ico = id => { const w = document.createElement('span'); w.innerHTML = `<svg class="ic"><use href="#i-${id}"/></svg>`; return w.firstChild; };

// ---------- full-screen page: one on top of the other, Back goes down one
const stack = [];
function draw(keep) {
  let p = $('#pp'); const top = stack[stack.length - 1];
  if (!top) { if (p) p.remove(); document.body.classList.remove('ppopen'); return; }
  if (!p) { p = h('div', { id: 'pp', role: 'dialog', 'aria-modal': 'true' }); document.body.append(p); document.body.classList.add('ppopen'); }
  const y = keep ? p.scrollTop : 0; p.setAttribute('aria-label', top.title);
  p.replaceChildren(h('div', { class: 'phead' }, h('button', { class: 'icon', id: 'ppBack', 'aria-label': 'Back', onclick: back }, ico('back')), h('h2', {}, top.title)), ...top.fill().flat().filter(Boolean));
  p.scrollTop = y;
}
function open(title, fill, done) { SH.close(); stack.push({ title, fill, done }); draw(); }
function back() { const t = stack.pop(); if (!t) return false; draw(); if (t.done) t.done(); return true; }
window.MouldFull = { open, back, draw: () => stack.length && draw(true), clear: () => { stack.length = 0; draw(); }, swap: (title, fill) => { const t = stack.pop(); stack.push({ title, fill, done: t && t.done }); draw(); } };

// ---------- the store
const have = new Set(), th = new Map(); let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  if (!window.indexedDB) { rej(new Error('this phone cannot keep photos')); return; }
  const r = indexedDB.open('mould-photos', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('big'); r.result.createObjectStore('th'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const run = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction(['big', 'th'], mode), q = fn(t.objectStore('big'), t.objectStore('th')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error('the phone is full')); }));
const ready = run('readonly', b => b.getAllKeys()).then(k => k.forEach(x => have.add(x))).catch(() => {});

const OLD = 'cover';                      // a photo from before there were several: only the small copy exists
const list = m => { const l = (m.pics || []).filter(id => have.has(id)); return l.length ? l : PH.get(m.id) ? [OLD] : []; };
function img(m, id) {
  const i = h('img', { alt: '', draggable: false }); if (id === OLD) { i.src = PH.get(m.id) || ''; return i; }
  if (th.has(id)) i.src = th.get(id); else run('readonly', (b, t) => t.get(id)).then(u => { if (u) { th.set(id, u); i.src = u; } }).catch(() => {});
  return i;
}
const fromUrl = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
async function bytes(m, id) {
  if (id === OLD) return fromUrl(PH.get(m.id));
  const r = await run('readonly', b => b.get(id)); if (!r) throw new Error('that photo is missing'); return new Uint8Array(r.b);
}
const load = blob => new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('that file is not a picture')); }; i.src = u; });
const fit = (i, k) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c; };
const small = (i, max, q) => fit(i, Math.min(1, max / Math.max(i.width, i.height))).toDataURL('image/jpeg', q);
const jpeg = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('the photo is too big for this phone')), 'image/jpeg', q));
async function big(i) {                   // short side 2,000 px (never blown up), then as sharp as fits under 1 MB
  let k = Math.min(1, SIDE / Math.min(i.width, i.height), 4000 / Math.max(i.width, i.height)), b = null;
  for (;;) { const c = fit(i, k); for (const q of [0.9, 0.84, 0.78, 0.7, 0.62]) { b = await jpeg(c, q); if (b.size < LIMIT) return b; } k *= 0.85; }
}
const pid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), slug = m => (m.name || 'piece').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'piece';
async function keep(i) {
  const id = pid(), b = await (await big(i)).arrayBuffer(), t = small(i, 360, 0.8);
  await run('readwrite', (B, T) => { B.put({ b }, id); T.put(t, id); }); have.add(id); th.set(id, t); return id;
}
async function own(m) {                   // the small old photo joins the row as a real one
  const l = list(m); if (l[0] !== OLD) return l;
  const id = await keep(await load(new Blob([await bytes(m, OLD)], { type: 'image/jpeg' }))); m.pics = [id]; m.coverOf = id; return m.pics;
}
async function cover(m) {                 // the small copy follows the first photo
  const l = list(m), id = l[0]; if (id === OLD) return;
  if (!id) { delete m.coverOf; await PH.del(m.id); return; }
  if (m.coverOf === id && PH.get(m.id)) return;
  await PH.set(m.id, small(await load(new Blob([await bytes(m, id)], { type: 'image/jpeg' })), m.piece ? 480 : 720, m.piece ? 0.78 : 0.82)); m.coverOf = id;
}
const heard = [];                         // open sheets follow a change
function changed(m) { m.updated = Date.now(); if (m.piece) m.mould.updated = m.updated; L.save(); L.renderAll(); for (const f of heard.slice()) if (f(m) === false) heard.splice(heard.indexOf(f), 1); window.MouldFull.draw(); }

// ---------- adding
let into = null, sel = null, busy = '';
function pick(m, cam) { into = m.id; $(cam ? '#camFile' : '#photoFile').click(); }
async function add(m, files) {
  const room = MAX - list(m).length, take = files.slice(0, Math.max(0, room)), fresh = []; let bad = '';
  if (!take.length) { UI.toast(`${m.name} already has ${MAX} photos`); return; }
  try {
    await ready; await own(m);
    for (const [n, f] of take.entries()) {
      busy = take.length > 1 ? `Adding photo ${n + 1} of ${take.length}…` : 'Adding the photo…'; UI.toast(busy);
      try { const id = await keep(await load(f)); m.pics = [...list(m).filter(x => x !== OLD), id]; fresh.push(id); L.save(); } catch (e) { bad = e.message; }
    }
    await cover(m);
  } catch (e) { bad = e.message; }
  busy = ''; if (fresh.length) sel = fresh[0]; changed(m);
  if (fresh.length) copyOut(m, fresh);
  UI.toast(fresh.length ? `${fresh.length === 1 ? 'Photo' : fresh.length + ' photos'} added to ${m.name}` + (bad ? '. One could not be added: ' + bad : files.length > take.length ? `. ${MAX} is the most for one piece` : '') : 'Could not add the photo: ' + bad);
}
async function copyOut(m, ids) {          // the app also keeps a copy in Downloads › Mould Maker › Photos
  const A = window.MouldApp; if (!A || !A.savePhotos) return;
  try { const fs = []; for (const id of ids) fs.push([`${slug(m)}-${id}.jpg`, 'image/jpeg', await bytes(m, id)]); UI.sendFiles(fs, 'photos'); } catch (e) {}
}
for (const id of ['#photoFile', '#camFile']) $(id).addEventListener('change', e => { const fs = [...e.target.files], m = byId(into); e.target.value = ''; if (fs.length && m) add(m, fs); });

async function toFiles(m, ids) { const fs = [], all = list(m); for (const id of ids) fs.push([`${slug(m)}-${all.indexOf(id) + 1}.jpg`, 'image/jpeg', await bytes(m, id)]); return fs; }
async function first(m, id) { const l = await own(m); if (id === OLD) id = l[0]; m.pics = [id, ...l.filter(x => x !== id)]; sel = id; await cover(m); changed(m); }
async function drop(m, id) {
  if (id === OLD) await PH.del(m.id); else { m.pics = list(m).filter(x => x !== id); have.delete(id); th.delete(id); await run('readwrite', (b, t) => { b.delete(id); t.delete(id); }).catch(() => {}); if (!m.pics.length) await PH.del(m.id); }
  if (m.etsy && m.etsy.bad) delete m.etsy.bad[id];
  await cover(m); sel = null; changed(m); UI.toast('Photo removed');
}
function wipe(m) { if (!m.piece && PC()) for (const v of PC().views(m)) wipe(v); const l = (m.pics || []).filter(x => have.has(x)); PH.del(m.id); if (l.length) run('readwrite', (b, t) => { for (const id of l) { b.delete(id); t.delete(id); have.delete(id); } }).catch(() => {}); }

// ---------- hold a photo and drag it to its new place
function sortable(grid, m) {
  let on = null, t = 0, moved = false;
  const cell = e => e.target.closest('[data-pic]'), end = () => { clearTimeout(t); if (!on) return; const ids = [...grid.querySelectorAll('[data-pic]')].map(x => x.dataset.pic); on.classList.remove('drag'); on = null;
    if (moved && ids.join() !== list(m).join()) { m.pics = ids; cover(m).then(() => changed(m)); } };
  grid.addEventListener('pointerdown', e => { const c = cell(e); if (!c || c.dataset.pic === OLD) return; moved = false; const x = e.clientX, y = e.clientY; clearTimeout(t);
    t = setTimeout(() => { on = c; c.classList.add('drag'); if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) {} }, e.pointerType === 'mouse' ? 120 : 280);
    const off = v => { if (!on && Math.hypot(v.clientX - x, v.clientY - y) > 10) { clearTimeout(t); grid.removeEventListener('pointermove', off); } }; grid.addEventListener('pointermove', off); });
  addEventListener('pointermove', grid._mv = e => { if (!grid.isConnected) { removeEventListener('pointermove', grid._mv); removeEventListener('pointerup', end); return; } if (!on) return;
    const o = document.elementFromPoint(e.clientX, e.clientY), c = o && o.closest('[data-pic]'); if (!c || c === on || c.parentNode !== grid) return;
    moved = true; const k = [...grid.children]; k.indexOf(on) < k.indexOf(c) ? c.after(on) : c.before(on); });
  addEventListener('pointerup', end); grid.addEventListener('touchmove', e => { if (on) e.preventDefault(); }, { passive: false });
  grid.addEventListener('contextmenu', e => e.preventDefault()); grid.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  grid.addEventListener('pointercancel', () => { clearTimeout(t); if (on) { on.classList.remove('drag'); on = null; draw(true); } });
}

// ---------- the Photos page
const addBtn = fn => h('button', { class: 'padd', 'aria-label': 'Add photos', onclick: fn }, ico('plus'), 'Add');
function page(m, at, done) {
  sel = at || null; const id = m.id;
  open(m.name + ' photos', () => {
    const m = byId(id); if (!m) return []; const l = list(m), now = l.includes(sel) ? sel : l[0], n = l.indexOf(now) + 1;
    const two = h('div', { class: 'two' }, h('button', { class: 'big', id: 'picCam', onclick: () => pick(m, true) }, ico('photo'), 'Camera'), h('button', { class: 'big alt', id: 'picMany', onclick: () => pick(m) }, 'Pick several'));
    if (!l.length) return [h('div', { class: 'pnone' }, ico('photo'), h('p', {}, 'No photos yet')), two, h('p', { class: 'hint' }, `Up to ${MAX} for each piece. The first one is the cover.`)];
    const hero = h('div', { class: 'phero' + (now === l[0] ? ' cov' : '') }), pic = h('img', { alt: `Photo ${n} of ${l.length}` }); pic.src = now === OLD ? PH.get(m.id) : th.get(now) || ''; hero.append(pic);
    if (now !== OLD) bytes(m, now).then(b => { const u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); pic.onload = pic.onerror = () => URL.revokeObjectURL(u); pic.src = u; }).catch(() => {});
    const grid = h('div', { class: 'g4' }, l.map((x, i) => h('button', { class: (x === now ? 'sel' : '') + (i ? '' : ' cov'), 'data-pic': x, 'aria-label': `Photo ${i + 1}` + (i ? '' : ', cover'), 'aria-pressed': String(x === now), onclick: () => { sel = x; draw(true); } }, img(m, x))), l.length < MAX ? addBtn(() => pick(m)) : null);
    sortable(grid, m);
    return [hero, grid, h('p', { class: 'hint' }, 'The cover goes first on Etsy.' + (l.length > 1 ? ' Hold and drag to change the order.' : '')), two,
      h('div', { class: 'acts3' }, h('button', { class: 'chip', disabled: now === l[0], onclick: () => first(m, now) }, 'Make cover'), chip('Share', async () => { const s = UI.sendFiles(await toFiles(m, [now]), true); if (s) UI.toast(s); }), twoTap('Remove', () => drop(m, now))),
      now === OLD ? h('p', { class: 'hint' }, 'This photo is from before and is small. Etsy likes 2,000 px, so take it again for a listing.')
        : h('p', { class: 'hint' }, 'Kept at up to 2,000 px, the size Etsy asks for.' + (window.MouldApp && window.MouldApp.savePhotos ? ' A copy goes in Downloads › Mould Maker › Photos.' : ''))];
  }, done);
}
// the row on a piece's sheet in Stock
function strip(m, done) {
  const l = list(m), n = Math.min(4, l.length);
  return [h('div', { class: 'khead pich' }, h('h2', {}, 'Photos', h('small', {}, l.length ? `${l.length} of ${MAX}` : 'none yet')), l.length ? chip('Open', () => page(m, null, done)) : null),
    h('div', { class: 'pstrip' }, l.slice(0, n).map((x, i) => h('button', Object.assign({ class: i ? '' : 'cov', 'aria-label': `Photo ${i + 1} of ${m.name}`, onclick: () => page(m, x, done) }, i === 3 && l.length > 4 ? { 'data-more': '+' + (l.length - 4) } : {}), img(m, x))), l.length < MAX ? addBtn(() => l.length ? pick(m) : page(m, null, done)) : null)];
}
window.MouldPhotos = { ready, list, img, bytes, own, add, pick, page, strip, wipe, toFiles, addBtn, slug, OLD, MAX, follow: f => heard.push(f), ico };
ready.then(() => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', L.renderAll) : L.renderAll());
})();
