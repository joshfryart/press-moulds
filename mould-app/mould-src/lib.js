/* Moulds and Shop pages: a library of moulds (name, group, equation, design), pieces in stock, printed moulds,
   press parts and a sales log. Everything lives on the phone (localStorage 'mould.db'); Back up writes one JSON file. */
(function () {
'use strict';
const UI = window.MouldUI;
const $ = s => document.querySelector(s);
const KEY = 'mould.db', NOGROUP = 'Ungrouped';
const WHERE = ['Ko-fi', 'Etsy', 'Market', 'In person', 'Online', 'Other'];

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
  for (const k of LISTS) if (!Array.isArray(db[k])) db[k] = [];
  return db;
}
const LISTS = ['moulds', 'groups', 'sales', 'parts', 'presses', 'prints', 'rollers'];
function newMould(name, group, state) {
  const t = Date.now();
  return { id: uid(), name: name || 'Mould', group: group || NOGROUP, text: (state && state.text) || '', state: state || {},
    stock: 0, inserts: 0, price: 0, notes: '', card: '', created: t, updated: t };
}
let DB = load();
// ---------- old designs: added once to the library as saved v6 designs, never twice, never over his own
const OLD = [
  { name: 'Crosshatch disc', notes: 'From your old v5b crosshatch insert (Dec 18 file). Same quilted lines over the whole face, rebuilt as a formula for v6.',
    st: { text: 'sin(a (x + y)) sin(a (x - y)) = 0', params: { a: 0.55 }, domain: {}, top: 'full', style: 'carved', amp_mm: 0.6, line_mm: 0.9, fill_pct: 96, rotate_deg: -10 } },
  { name: 'Kelvin wake', notes: 'From your Kelvin wake earring mould: x = a cos t (1 + sin² t), y = a cos² t sin t, 4 crests.',
    st: { text: 'x = (1 + floor(t/2.3)) cos(mod(t, 2.3) - 1.15) (1 + sin(mod(t, 2.3) - 1.15)^2), y = (1 + floor(t/2.3)) cos(mod(t, 2.3) - 1.15)^2 sin(mod(t, 2.3) - 1.15)', params: {},
      domain: { parametric: { t: [0, 9.199] } }, top: 'band', style: 'raised', amp_mm: 0.6, line_mm: 0.8, fill_pct: 85, rotate_deg: -90 } },
  { name: 'Bouncy spiral', notes: 'From your bouncy spiral earring mould: the 2.5 turn spiral. The pendant edge is the frame.',
    st: { text: 'r = a theta', params: { a: 1 }, domain: { polar: { theta: [0, 15.7] } }, top: 'band', style: 'raised', amp_mm: 0.6, line_mm: 0.9, fill_pct: 92, rotate_deg: 0 } },
];
(function fixCross() {   // 0.1.50 seeded the crosshatch at 100%: thin edge bits. Move our untouched copy to 96%.
  if (localStorage.getItem('mould.seed2') === '1') return;
  let n = 0;
  for (const m of DB.moulds) if (m.group === 'Old designs' && m.name === 'Crosshatch disc' && m.state && m.state.fill_pct === 100 && m.state.text === OLD[0].st.text) { m.state.fill_pct = 96; n++; }
  try { if (n) localStorage.setItem(KEY, JSON.stringify(DB)); localStorage.setItem('mould.seed2', '1'); } catch (e) {}
})();
(function addOld() {
  if (localStorage.getItem('mould.seed') === '1') return;
  const has = m => DB.moulds.some(x => (x.name || '').trim().toLowerCase() === m.name.toLowerCase() || (x.text || '').replace(/\s/g, '') === m.st.text.replace(/\s/g, ''));
  let n = 0;
  for (const o of OLD) {
    if (has(o)) continue;
    const st = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', art: null, layers: [] }, JSON.parse(JSON.stringify(o.st)));
    const m = newMould(o.name, 'Old designs', st); m.notes = o.notes; DB.moulds.push(m); n++;
  }
  if (n && !DB.groups.includes('Old designs')) DB.groups.push('Old designs');
  try { if (n) localStorage.setItem(KEY, JSON.stringify(DB)); localStorage.setItem('mould.seed', '1'); } catch (e) {}
})();
(function fixCrossDesign() {  // Dec 20: his Crosshatch disc entry held a Random rose (card said r = cos(7/4 theta)), not the grid on his pendants.
  // Put the crosshatch grid back (his Dec 19 print: carved 0.6 mm, line 1.35 mm, -10 deg), keep stock/sales/photo, keep the other design as its own mould. Once.
  if (localStorage.getItem('mould.cardfix1') === '1') return;
  const ns = x => String(x || '').replace(/\s/g, '').toLowerCase(), want = ns(OLD[0].st.text);
  let n = 0; const add = [];
  for (const m of DB.moulds) {
    if (ns(m.name) !== 'crosshatchdisc') continue;
    const shows = UI.formulaOf ? UI.formulaOf(Object.assign({}, m, { card: '' })) : (m.text || '');
    if (ns(shows).includes(want)) continue;
    const keep = newMould(m.name + ' (old copy)', m.group, JSON.parse(JSON.stringify(m.state || {})));
    keep.text = m.text || ''; keep.notes = 'The design that was saved in Crosshatch disc. Kept on Dec 20 when the crosshatch grid went back.'; add.push(keep);
    m.state = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', art: null, layers: [], baked: null },
      JSON.parse(JSON.stringify(OLD[0].st)), { line_mm: 1.35, fill_pct: 100 });
    m.text = OLD[0].st.text;
    const c = ns(m.card); if (!c || c.includes('theta') || c === ns(keep.text)) m.card = '';   // a card formula he typed himself stays
    m.updated = Date.now(); n++;
  }
  DB.moulds.push(...add);
  try { if (n) localStorage.setItem(KEY, JSON.stringify(DB)); localStorage.setItem('mould.cardfix1', '1'); } catch (e) {}
  if (n) setTimeout(() => UI.toast('Crosshatch disc has its crosshatch grid back. The other design is kept as "Crosshatch disc (old copy)"'), 1500);
})();
// ---------- new pattern types (Dec 20 sheet): added once as saved designs, never twice, never over his own
const NEWT = [
  { name: "Chladni plate", notes: "From the Dec 20 sheet of new pattern types (number 1).",
    st: {"text":"cos(5 x) cos(2 y) - cos(2 x) cos(5 y) = 0","params":{},"domain":{"implicit":{"x":[-3.1416,3.1416],"y":[-3.1416,3.1416]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Two-stone ripples", notes: "From the Dec 20 sheet of new pattern types (number 2).",
    st: {"text":"cos(5 sqrt((x - 1)^2 + y^2)) + cos(5 sqrt((x + 1)^2 + y^2)) = 0","params":{},"domain":{"implicit":{"x":[-4,4],"y":[-4,4]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Quasicrystal", notes: "From the Dec 20 sheet of new pattern types (number 3).",
    st: {"text":"cos(x) + cos(0.309 x + 0.951 y) + cos(-0.809 x + 0.588 y) + cos(-0.809 x - 0.588 y) + cos(0.309 x - 0.951 y) = 0","params":{},"domain":{"implicit":{"x":[-16,16],"y":[-16,16]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Hex weave", notes: "From the Dec 20 sheet of new pattern types (number 4).",
    st: {"text":"cos(x) + cos(0.5 x + 0.866 y) + cos(0.5 x - 0.866 y) = -0.95","params":{},"domain":{"implicit":{"x":[-12,12],"y":[-12,12]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Truchet arcs", notes: "From the Dec 20 sheet of new pattern types (number 5).",
    st: {"text":"min(sqrt(abs(floor(2 mod(sin(12.99 floor(x) + 78.23 floor(y)) 437.5, 1)) - mod(x, 1))^2 + mod(y, 1)^2), sqrt((1 - abs(floor(2 mod(sin(12.99 floor(x) + 78.23 floor(y)) 437.5, 1)) - mod(x, 1)))^2 + (1 - mod(y, 1))^2)) = 0.5","params":{},"domain":{"implicit":{"x":[-3.5,3.5],"y":[-3.5,3.5]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Inversion grid", notes: "From the Dec 20 sheet of new pattern types (number 6).",
    st: {"text":"sin(9 x / (x^2 + y^2 + 0.3)) sin(9 y / (x^2 + y^2 + 0.3)) = 0","params":{},"domain":{"implicit":{"x":[-3,3],"y":[-3,3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Hyperbola grid", notes: "From the Dec 20 sheet of new pattern types (number 7).",
    st: {"text":"sin(1.6 (x^2 - y^2)) sin(3.2 x y) = 0","params":{},"domain":{"implicit":{"x":[-3,3],"y":[-3,3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Two-pole web", notes: "From the Dec 20 sheet of new pattern types (number 8).",
    st: {"text":"sin(5 atan2(2 y, x^2 + y^2 - 1)) sin(2.2 ln(((x - 1)^2 + y^2) / ((x + 1)^2 + y^2))) = 0","params":{},"domain":{"implicit":{"x":[-3,3],"y":[-3,3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Sunflower spirals", notes: "From the Dec 20 sheet of new pattern types (number 9).",
    st: {"text":"sin(8 atan2(y, x) - 4 sqrt(x^2 + y^2)) sin(13 atan2(y, x) + 6.5 sqrt(x^2 + y^2)) = 0","params":{},"domain":{"implicit":{"x":[-3,3],"y":[-3,3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Guilloche rings", notes: "From the Dec 20 sheet of new pattern types (number 10).",
    st: {"text":"sin(9 (sqrt(x^2 + y^2) + 0.12 sin(7 atan2(y, x)))) = 0","params":{},"domain":{"implicit":{"x":[-3.2,3.2],"y":[-3.2,3.2]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Topo map", notes: "From the Dec 20 sheet of new pattern types (number 11).",
    st: {"text":"sin(20 (exp(-((x - 0.8)^2 + (y - 0.6)^2)) + 0.8 exp(-((x + 1)^2 + (y + 0.7)^2) / 0.8) - 0.4 exp(-((x + 0.6)^2 + (y - 1.2)^2) / 0.5))) = 0","params":{},"domain":{"implicit":{"x":[-3,3],"y":[-3,3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Harmonograph", notes: "From the Dec 20 sheet of new pattern types (number 12).",
    st: {"text":"x = exp(-0.045 t) (sin(2.01 t + 1.6) + 0.35 sin(5 t)), y = exp(-0.045 t) (sin(3 t) + 0.35 sin(4.98 t + 1))","params":{},"domain":{"parametric":{"t":[0,32]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Moire rings", notes: "From the Dec 20 sheet of new pattern types (number 13).",
    st: {"text":"sin(6 sqrt((x - 0.7)^2 + y^2)) sin(6 sqrt((x + 0.7)^2 + y^2)) = 0","params":{},"domain":{"implicit":{"x":[-3,3],"y":[-3,3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Disc web", notes: "From the Dec 20 sheet of new pattern types (number 14).",
    st: {"text":"sin(3.5 atanh(min(sqrt(x^2 + y^2), 0.95))) sin(6 atan2(y, x)) = 0","params":{},"domain":{"implicit":{"x":[-1,1],"y":[-1,1]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Star lattice", notes: "From the Dec 20 sheet of new pattern types (number 15).",
    st: {"text":"sin(x) sin(0.5 x + 0.866 y) sin(0.5 x - 0.866 y) = 0","params":{},"domain":{"implicit":{"x":[-9,9],"y":[-9,9]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },

];
(function addNew() {
  if (localStorage.getItem('mould.seed3') === '1') return;
  const G = 'New pattern types';
  const has = m => DB.moulds.some(x => (x.name || '').trim().toLowerCase() === m.name.toLowerCase() || (x.text || '').replace(/\s/g, '') === m.st.text.replace(/\s/g, ''));
  let n = 0;
  for (const o of NEWT) {
    if (has(o)) continue;
    const st = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', art: null, layers: [] }, JSON.parse(JSON.stringify(o.st)));
    const m = newMould(o.name, G, st); m.notes = o.notes; DB.moulds.push(m); n++;
  }
  if (n && !DB.groups.includes(G)) DB.groups.push(G);
  try { if (n) localStorage.setItem(KEY, JSON.stringify(DB)); localStorage.setItem('mould.seed3', '1'); } catch (e) {}
})();
// ---------- his 10 picks from the 40 new designs (Dec 20): added once, never twice, never over his own
const NEW40 = [
  { name: "Whirl of squares", notes: "From the Dec 20 sheet of 40 new designs (number 15).",
    st: {"text":"x = 0.86^floor(t / 6.2832) 0.7071 / cos(mod(t - 0.2 floor(t / 6.2832), 1.5708) - 0.7854) cos(t) + 0 sqrt(mod(t, 6.2832) - 0.02), y = 0.86^floor(t / 6.2832) 0.7071 / cos(mod(t - 0.2 floor(t / 6.2832), 1.5708) - 0.7854) sin(t)","params":{},"domain":{"parametric":{"t":[0,125.66]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Chevrons", notes: "From the Dec 20 sheet of 40 new designs (number 17).",
    st: {"text":"sin(3 (y + abs(mod(x, 2) - 1))) = 0","params":{},"domain":{"implicit":{"x":[-6,6],"y":[-6,6]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Fish scales", notes: "From the Dec 20 sheet of 40 new designs (number 18).",
    st: {"text":"sqrt((mod(x - 0.5 floor(2 y), 1) - 0.5)^2 + (y - 0.5 floor(2 y))^2) = 0.5","params":{},"domain":{"implicit":{"x":[-3,3],"y":[-3,3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Twisted squares", notes: "From the Dec 20 sheet of 40 new designs (number 20).",
    st: {"text":"sin(4 max(abs(x cos(0.35 sqrt(x^2 + y^2)) + y sin(0.35 sqrt(x^2 + y^2))), abs(y cos(0.35 sqrt(x^2 + y^2)) - x sin(0.35 sqrt(x^2 + y^2))))) = 0","params":{},"domain":{"implicit":{"x":[-3.5,3.5],"y":[-3.5,3.5]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Warped grid", notes: "From the Dec 20 sheet of 40 new designs (number 22).",
    st: {"text":"sin(2 (x + 0.6 sin(y))) sin(2 (y + 0.6 sin(x))) = 0","params":{},"domain":{"implicit":{"x":[-6,6],"y":[-6,6]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Seed of life", notes: "From the Dec 20 sheet of 40 new designs (number 23).",
    st: {"text":"(sqrt((x + 1)^2 + (y - 0)^2) - 1) (sqrt((x + 0.5)^2 + (y - 0.866)^2) - 1) (sqrt((x + 0.5)^2 + (y + 0.866)^2) - 1) (sqrt((x - 0)^2 + (y - 0)^2) - 1) (sqrt((x - 0.5)^2 + (y - 0.866)^2) - 1) (sqrt((x - 0.5)^2 + (y + 0.866)^2) - 1) (sqrt((x - 1)^2 + (y - 0)^2) - 1) (sqrt(x^2 + y^2) - 2) = 0","params":{},"domain":{"implicit":{"x":[-2.2,2.2],"y":[-2.2,2.2]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Basket weave", notes: "From the Dec 20 sheet of 40 new designs (number 27).",
    st: {"text":"(1 + sign(sin(x) sin(y))) sin(4 y) + (1 - sign(sin(x) sin(y))) sin(4 x) = 0","params":{},"domain":{"implicit":{"x":[-6.3,6.3],"y":[-6.3,6.3]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Bulge grid", notes: "From the Dec 20 sheet of 40 new designs (number 33).",
    st: {"text":"sin(3 x / (1 + 0.9 exp(-(x^2 + y^2) / 3))) sin(3 y / (1 + 0.9 exp(-(x^2 + y^2) / 3))) = 0","params":{},"domain":{"implicit":{"x":[-4,4],"y":[-4,4]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Globe", notes: "From the Dec 20 sheet of 40 new designs (number 37).",
    st: {"text":"sin(6 asin(y 0.906 + 0.423 sqrt(1 - x^2 - y^2))) sin(6 atan2(x, 0.906 sqrt(1 - x^2 - y^2) - 0.423 y)) = 0","params":{},"domain":{"implicit":{"x":[-1.04,1.04],"y":[-1.04,1.04]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },
  { name: "Wave scales", notes: "From the Dec 20 sheet of 40 new designs (number 38).",
    st: {"text":"sin(25 sqrt((mod(x - 0.5 floor(2 y), 1) - 0.5)^2 + (y - 0.5 floor(2 y))^2)) = 0","params":{},"domain":{"implicit":{"x":[-2,2],"y":[-2,2]}},"top":"full","style":"raised","amp_mm":0.6,"line_mm":0.8,"fill_pct":92,"rotate_deg":0} },

];
(function addNew40() {
  if (localStorage.getItem('mould.seed4') === '1') return;
  const G = 'New 40 picks';
  const has = m => DB.moulds.some(x => (x.name || '').trim().toLowerCase() === m.name.toLowerCase() || (x.text || '').replace(/\s/g, '') === m.st.text.replace(/\s/g, ''));
  let n = 0;
  for (const o of NEW40) {
    if (has(o)) continue;
    const st = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', art: null, layers: [] }, JSON.parse(JSON.stringify(o.st)));
    const m = newMould(o.name, G, st); m.notes = o.notes; DB.moulds.push(m); n++;
  }
  if (n && !DB.groups.includes(G)) DB.groups.push(G);
  try { if (n) localStorage.setItem(KEY, JSON.stringify(DB)); localStorage.setItem('mould.seed4', '1'); } catch (e) {}
})();
const save = () => {
  const put = () => localStorage.setItem(KEY, JSON.stringify(DB));
  let ok = true; try { put(); } catch (e) { try { localStorage.removeItem('mould.evo'); put(); } catch (e2) { ok = false; UI.toast('Could not save: ' + e2.message); } }      // full: the Evolve trail makes room for moulds
  autoSoon(); return ok;
};

// ---------- photos: one picture per mould, kept in IndexedDB (localStorage is too small for pictures)
const PH = (() => {
  const cache = new Map(); let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    if (!window.indexedDB) { rej(new Error('this phone cannot keep photos')); return; }
    const r = indexedDB.open('mould-maker', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction('photos', mode); fn(t.objectStore('photos'));
    t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
  const ready = run('readonly', st => {
    const c = st.openCursor();
    c.onsuccess = () => { const k = c.result; if (k) { cache.set(k.key, k.value); k.continue(); } };
  }).catch(() => {});
  return {
    ready, get: id => cache.get(id), all: () => Object.fromEntries(cache),
    set: (id, url) => { cache.set(id, url); return run('readwrite', st => st.put(url, id)); },
    del: id => { cache.delete(id); return run('readwrite', st => st.delete(id)).catch(() => {}); },
  };
})();
const askPhoto = m => window.MouldPhotos.pick(m);      // photos.js keeps them all; the one here is the cover, small

// ---------- automatic backup: today's file in Downloads › Mould Maker › Backups, rewritten a few seconds after each change
const backupJSON = () => JSON.stringify(Object.assign({}, DB, { photos: PH.all(), drawings: window.MouldPen ? window.MouldPen.all() : [] }), null, 1);
let autoT = 0;
function autoSoon() { clearTimeout(autoT); autoT = setTimeout(autoBackup, 6000); }
function autoBackup() {
  clearTimeout(autoT); autoT = 0;
  const A = window.MouldApp; if (!A || typeof A.saveBackup !== 'function') return;     // only in the app, not in a browser
  if (!DB.moulds.length && !DB.sales.length && !(window.MouldPen && window.MouldPen.all().length)) return;
  const name = `mould-maker-auto-${today().replace(/-/g, '')}.json`;
  const msg = UI.sendFiles([[name, 'application/json', new TextEncoder().encode(backupJSON())]], 'backup');
  if (/^Backed up/.test(msg)) { localStorage.setItem('mould.autolast', new Date().toISOString()); const n = $('#autoNote'); if (n) n.textContent = lastAuto(); }
  else if (msg) localStorage.setItem('mould.autoerr', msg);
}
function lastAuto() {
  const t = localStorage.getItem('mould.autolast');
  if (!t) return 'No automatic backup yet. It runs a few seconds after you change something.';
  const d = new Date(t), p = n => String(n).padStart(2, '0');
  return `Last automatic backup: ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}, in Downloads › Mould Maker › Backups (last 14 days kept).`;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && autoT) autoBackup(); });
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
function renderLibSave() {
  const host = $('#libSave'); host.replaceChildren();
  const cur = byId(DB.cur);
  host.append(h('h2', {}, 'Keep in Moulds'));
  if (!cur) host.append(h('p', { class: 'hint', style: 'margin:-6px 0 4px' }, 'Saves the design, so it gets its own page with stock, sales and cards.'));
  if (cur) host.append(h('p', { class: 'hint' }, 'Open now: ', h('b', {}, cur.name), ` (${cur.group})`),
    h('button', { class: 'big', onclick: () => {
      const st = UI.state(); cur.state = st; cur.text = st.text; measure(cur); cur.updated = Date.now(); save(); renderAll(); UI.toast('Updated ' + cur.name);
    } }, 'Update ' + cur.name));
  const name = h('input', { class: 'field', placeholder: 'Name', value: '' });
  const grp = h('input', { class: 'field', placeholder: 'Group', list: groupList(), value: cur ? cur.group : '' });
  host.append(h('div', { class: 'ed' }, h('div', { class: 'two' }, field('Name', name), field('Group', grp)),
    h('button', { class: 'big alt', onclick: () => {
      const n = name.value.trim(); if (!n) { UI.toast('Type a name first'); name.focus(); return; }
      const st = UI.state(), m = newMould(n, grp.value.trim() || NOGROUP, st); measure(m);
      DB.moulds.unshift(m); DB.cur = m.id; save(); UI.setName(n); renderAll(); UI.toast('Kept ' + n);
    } }, cur ? 'Save as a new mould' : 'Save as a mould')));
}
// a design kept straight from the Evolve screen, without opening it. The lists are drawn again when Evolve closes
function keepNew(st, name, group) {
  const now = UI.state(), names = new Set(DB.moulds.map(m => m.name.toLowerCase())); let n = name; for (let i = 2; names.has(n.toLowerCase()); i++) n = name + ' ' + i;
  const m = newMould(n, group, Object.assign(now, { art: null }, st)), had = DB.groups.includes(group), was = UI.state(); m.evo = true;
  if (['ptype', 'ear', 'top'].every(k => was[k] === m.state[k])) measure(m);      // same blank and thickness as the open design, so close to the same clay and resin
  DB.moulds.unshift(m); if (!had) DB.groups.push(group);
  if (save()) return m;
  DB.moulds = DB.moulds.filter(q => q !== m); if (!had) DB.groups = DB.groups.filter(g => g !== group); return null;
}
function dropNew(m) {      // taken back, but only while nothing was added to it
  if (m.stock || m.inserts || m.notes || m.updated !== m.created || PH.get(m.id) || m.id === DB.cur || JSON.stringify([DB.sales, DB.prints]).includes(m.id)) return false;
  DB.moulds = DB.moulds.filter(q => q !== m); save(); return true;
}
function measure(m) {                  // resin and clay of the open design, kept with the mould for the print log and costs
  const x = UI.measure && UI.measure(); if (x) { m.ml = Math.round(x.ml * 100) / 100; m.clay_g = Math.round(x.clay_g * 100) / 100; m.size = x.size.map(v => Math.round(v * 10) / 10); m.clay = x.clay; }
}
const face = m => PH.get(m.id) || (window.MouldPieces ? window.MouldPieces.cover(m) : '');      // its own photo, or the one of its first piece
const thumb = (m, size = 52) => { const u = face(m); return u ? h('img', { src: u, alt: '', style: `width:${size}px;height:${size}px;object-fit:cover;border-radius:12px;flex:none` }) : null; };
function mouldItem(m) {
  const badges = h('span', { style: 'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end' },
    isEarM(m) ? h('span', { class: 'badge' }, 'Earring') : null,
    m.state && UI.ptype(m.state).old ? h('span', { class: 'badge' }, UI.ptype(m.state).name + ' (old)') : null,
    h('span', { class: 'badge' + (m.stock ? '' : ' low') }, m.stock + ' in stock'), h('span', { class: 'badge' }, m.inserts + (m.inserts === 1 ? ' mould' : ' moulds')));
  const item = h('div', { class: 'item' },
    h('div', { class: 'head', style: 'cursor:pointer', onclick: () => showMould(m) }, h('span', { class: 'shot s56' }, window.MouldPic.el(m)), h('div', { class: 't' }, h('div', {}, m.name, m.id === DB.cur ? ' •' : ''), h('small', {}, m.text || '(no equation)')), badges),
    h('div', { class: 'btns', style: 'margin-top:8px' },
      chip('Open', () => openMould(m)),
      chip('Stock and sales', () => showMould(m, 'stock')),
      chip('Edit', () => showMould(m, 'edit'))));
  return item;
}
function editor(m) {
  const name = h('input', { value: m.name }), grp = h('input', { value: m.group }), eq = h('textarea', { value: m.text, spellcheck: false, autocapitalize: 'off' });
  grp.setAttribute('list', groupList());
  const price = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', value: m.price || '' });
  const clay = h('input', { type: 'number', inputMode: 'decimal', step: '0.1', min: '0', value: m.clay_g ? Math.round(m.clay_g * 10) / 10 : '' });
  const MM = window.MouldMoney, costLine = h('p', { class: 'hint' });
  const showCost = () => {
    if (!MM || !MM.anyCosts()) { costLine.textContent = 'Fill in Costs in Settings (gear, top right) to see what each one costs to make.'; return; }
    const c = MM.costOf(Object.assign({}, m, { clay_g: parseFloat(clay.value) || 0 })), p = parseFloat(price.value) || 0;
    costLine.textContent = `Costs about ${money(c)} to make` + (p ? `, so about ${money(p - c)} profit each before fees.` : '.');
    const pf = MM.priceFor && MM.priceFor(Object.assign({}, m, { clay_g: parseFloat(clay.value) || 0 }));
    const pe = pf && MM.priceFor(Object.assign({}, m, { clay_g: parseFloat(clay.value) || 0 }), 'Etsy');
    sugg.replaceChildren(...(pf ? [`Price helper: ${money(pf.price)} leaves about ${pf.want}% profit` + (pf.fee ? ` after a ${pf.fee}% fee.` : '.') + ' ',
      h('button', { class: 'chip', onclick: () => { price.value = pf.price; showCost(); } }, 'Use ' + money(pf.price)), ...(pe ? [` On Etsy, ${money(pe.price)} does the same after its fees.`] : [])] : []));
  };
  const sugg = h('p', { class: 'hint' });
  price.oninput = showCost; clay.oninput = showCost;
  const colls = h('input', { value: (m.colls || []).join(', '), placeholder: 'e.g. Spring, Wedding' });
  showCost();
  const notes = h('textarea', { value: m.notes || '', style: 'font-family:Bric,sans-serif' });
  const own = UI.formulaOf ? UI.formulaOf(Object.assign({}, m, { card: '' })) : (m.text || '');
  const card = h('textarea', { class: 'cardf', value: m.card || '', placeholder: own ? 'Blank prints: ' + own : 'No formula known for this design (traced or mixed): type the one to print', spellcheck: false, autocapitalize: 'off', style: 'min-height:54px' });
  return h('div', { class: 'ed' },
    h('div', { class: 'two' }, field('Name', name), field('Group', grp)),
    field('Equation', eq),
    field('Card formula (printed on the pendant card; ^{ } raises, blank uses the design\'s own formula)', card),
    h('div', { class: 'two' }, field('Price each', price), field('Clay per piece (g)', clay)), costLine, sugg,
    field('Collections (a mould can be in several; comma between)', colls),
    field('Notes', notes),
    PH.get(m.id) ? h('div', { class: 'btns' }, chip('Photos', () => window.MouldPhotos.page(m))) : null,
    h('div', { class: 'btns' },
      chip('Save changes', () => {
        const n = name.value.trim(); if (!n) { UI.toast('Name cannot be empty'); return; }
        m.name = n; m.group = grp.value.trim() || NOGROUP; m.text = eq.value.trim(); m.state = Object.assign({}, m.state, { text: m.text });
        m.price = parseFloat(price.value) || 0; m.clay_g = parseFloat(clay.value) || 0; m.notes = notes.value; m.card = card.value.trim(); m.updated = Date.now();
        m.colls = colls.value.split(',').map(x => x.trim()).filter((x, i, a) => x && a.indexOf(x) === i);
        save(); renderAll(); UI.toast('Saved ' + m.name);
      }, 'on'),
      twoTap('Delete', () => {
        DB.moulds = DB.moulds.filter(x => x !== m); if (DB.cur === m.id) DB.cur = null; window.MouldPhotos.wipe(m);
        save(); UI.toast('Deleted ' + m.name); if (mpId === m.id) { mpId = null; UI.page('library'); } else renderAll();
      })));
}
function openMould(m) {
  const st = Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' });
  DB.cur = m.id; save(); UI.setName(m.name); UI.apply(st); UI.toast('Opened ' + m.name);
}
let libView = localStorage.getItem('mould.libview') === 'list' ? 'list' : 'gallery';
let fGroup = '', fStock = '', fType = '';
const isEarM = m => { const t = m.state && UI.ptype(m.state); return !!(t && t.pair && !t.old); };
const lowAt = () => { const MM = window.MouldMoney; const v = MM && MM.costs ? +MM.costs().low : NaN; return isFinite(v) ? v : 2; };
const stockBadge = m => h('span', { class: 'badge' + (!m.stock ? ' low' : m.stock <= lowAt() ? ' amber' : '') }, m.stock + ' in stock');
// a tile says where the mould stands: new, printed and waiting to be pressed, or how many are in stock
function galleryTile(m) {
  const st = window.MouldStage, [cls, txt] = m.stock > 0 ? [m.stock <= lowAt() ? 'due' : '', m.stock + ' in stock'] : m.inserts > 0 ? ['due', 'to press'] : st.isNew(m) ? ['new', 'new'] : ['', '0 in stock'];
  return h('button', { onclick: () => picking ? took(m) : showMould(m), title: m.name },
    h('span', { class: 'shot' }, window.MouldPic.el(m)), h('span', { class: 'nm' }, m.name, m.id === DB.cur ? ' •' : ''), h('small', { class: cls }, txt));
}
// Create › From a mould: the next tap opens that mould's design
let picking = false;
function startPick() { picking = true; if (window.MouldNav) MouldNav.page('library'); renderList(); }
function endPick() { if (picking) { picking = false; renderList(); } }
function took(m) { picking = false; openMould(m); }
function shown(m, q) {
  if (fGroup && m.group !== fGroup) return false;
  if (fType === 'pendant' && isEarM(m)) return false;
  if (fType === 'earring' && !isEarM(m)) return false;
  if (fStock === 'in' && !(m.stock > 0)) return false;
  if (fStock === 'low' && m.stock > lowAt()) return false;
  if (fStock === 'nophoto' && face(m)) return false;
  return !q || (m.name + ' ' + m.text + ' ' + m.notes + ' ' + m.group + ' ' + (m.colls || []).join(' ')).toLowerCase().includes(q);
}
function renderList() {
  const host = $('#libList'), q = ($('#libFind').value || '').trim().toLowerCase();
  host.replaceChildren();
  $('#libPick').replaceChildren(...(picking ? [h('div', { class: 'pickbar' }, h('span', {}, 'Tap a mould to change it'), chip('Cancel', () => { endPick(); UI.page('create'); }))] : []));
  const cnt = $('#libCount'); if (cnt) { const pcs = DB.moulds.reduce((a, m) => a + m.stock, 0); cnt.textContent = `${DB.moulds.length} design${DB.moulds.length === 1 ? '' : 's'} · ${pcs} in stock`; }
  const used = groups().filter(g => DB.moulds.some(m => m.group === g));
  if (fGroup && !used.includes(fGroup)) fGroup = '';
  const th = $('#libType'); if (th) th.replaceChildren(...[['', 'All'], ['pendant', 'Pendants'], ['earring', 'Earrings']].map(([k, t]) => chip(t, () => { fType = k; renderList(); }, fType === k ? 'on' : '')));
  const gh = $('#libGrp'); if (gh) gh.replaceChildren(...[['', 'All'], ...used.map(g => [g, g])].map(([k, t]) => chip(t, () => { fGroup = k; renderList(); }, fGroup === k ? 'on' : '')));
  const fh = $('#libFilt'); if (fh) fh.replaceChildren(...[['in', 'In stock'], ['low', 'Low stock'], ['nophoto', 'No photo']].map(([k, t]) => chip(t, () => { fStock = fStock === k ? '' : k; renderList(); }, fStock === k ? 'on' : '')));
  const vh = $('#libView'); vh.replaceChildren(...[['gallery', 'Gallery'], ['list', 'List']].map(([k, t]) =>
    chip(t, () => { libView = k; localStorage.setItem('mould.libview', k); renderList(); }, libView === k ? 'on' : '')));
  if (!DB.moulds.length) { host.append(h('div', { class: 'card' }, h('p', { class: 'hint' }, 'No moulds yet. Make a design, then save it on the Finish step, or save shapes in Evolve.'))); return; }
  const all = DB.moulds.filter(m => shown(m, q));
  if (!all.length) { host.append(h('div', { class: 'card' }, h('p', { class: 'hint' }, 'No mould fits. Tap All, or clear the search.'))); return; }
  if (libView === 'gallery' || picking) {
    host.append(h('div', { class: 'gal g3', style: 'margin:12px 0 90px' }, all.sort((a, b) => a.name.localeCompare(b.name)).map(galleryTile)));
    return;
  }
  for (const g of groups()) {
    const list = all.filter(m => m.group === g).sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) continue;
    const pcs = list.reduce((s, m) => s + m.stock, 0);
    host.append(h('div', { class: 'card' }, h('details', { class: 'grp', open: true },
      h('summary', {}, g, h('small', {}, `${list.length} mould${list.length === 1 ? '' : 's'} · ${pcs} piece${pcs === 1 ? '' : 's'}`)), list.map(mouldItem))));
  }
}
$('#libAdd').onclick = () => { UI.page('save'); const c = $('#libSave'); if (c) setTimeout(() => c.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); };

// ---------- a mould's own page: picture, where it is on the line, Print / Press / Card / Sell, then everything else in rows
let mpId = null, mpTab = '';
const ico = id => { const w = document.createElement('span'); w.innerHTML = `<svg class="ic"><use href="#i-${id}"/></svg>`; return w.firstChild; };
function showMould(m, tab) {
  if (mpId !== m.id) mpTab = '';
  mpId = m.id; if (tab) mpTab = tab;
  if (window.MouldNav) MouldNav.page('mpage'); else renderMouldPage();
  window.scrollTo(0, 0);
}
function renderMouldPage() {
  const host = $('#mouldPage'); if (!host) return;
  const m = byId(mpId);
  if (!m) { host.replaceChildren(h('div', { class: 'phead' }, chip('Back', () => UI.page('library')), h('h2', {}, 'Moulds'))); return; }
  const MM = window.MouldMoney, ST = window.MouldStage, J = window.MouldJobs || {}, photo = PH.get(m.id);
  const sales = DB.sales.filter(s => s.mouldId === m.id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const soldN = sales.reduce((a, s) => a + s.qty, 0), soldT = sales.reduce((a, s) => a + s.qty * s.price, 0);
  const presses = DB.presses.filter(p => p.mouldId === m.id), pressed = Math.max(presses.reduce((a, p) => a + p.good, 0), m.stock + soldN);
  const act = (label, icon, fn, main) => h('button', { class: 'act' + (main ? ' main' : ''), 'data-job': label.toLowerCase(), onclick: fn }, ico(icon), label);
  const dot = (n, t) => h('span', {}, h('b', { class: n ? '' : 'z' }, n), t);
  const past = [...DB.prints.filter(r => r.kind === 'insert' && r.mouldId === m.id).map(r => ({ d: r.date, k: 1, t: r.result === 'Good' ? 'Printed' : 'Print: ' + r.result.toLowerCase(), s: r.note || '' })),
    ...presses.map(p => ({ d: p.date, k: 2, t: `Pressed ${p.good}` + (p.bad ? `, ${p.bad} reject${p.bad === 1 ? '' : 's'}` : ''), s: p.note || '' })),
    ...sales.map(s => ({ d: s.date, k: 3, t: `Sold ${s.qty} for ${money(s.qty * s.price)}`, s: s.where + (s.note ? ' · ' + s.note : '') }))].sort((a, b) => b.d.localeCompare(a.d) || b.k - a.k);
  const next = m.stock > 0 ? (ST.noCard(m) ? 'card' : 'sell') : m.inserts > 0 ? 'press' : 'print';
  const body = h('div', { class: 'card', id: mpTab === 'listing' ? 'mpListing' : 'mpBody' });
  const cost0 = MM && MM.anyCosts() ? MM.costOf(m) : null, price0 = +m.price || 0;
  const ROWS = [['design', 'design', 'Design', m.text || (m.state && m.state.text) || 'Drawing or photo'], ['listing', 'tag', 'Listing text', 'To copy into Ko-fi or anywhere'],
    ['money', 'coin', 'Money', price0 ? `${money(price0)} each` + (cost0 == null ? '' : `, ${money(price0 - cost0)} profit`) : 'No price yet'],
    ['stock', 'list', 'Stock and prints', `${m.stock} in stock, ${m.inserts} printed mould${m.inserts === 1 ? '' : 's'}`], ['edit', 'gear', 'Edit', 'Name, group, price, card, notes'],
    ['history', 'clock', 'History', past.length ? `${past[0].t} · ${past[0].d}` : 'Nothing yet']];
  const rows = h('div', { id: 'mpTabs' }, ROWS.flatMap(([k, icn, t, sub]) => [h('button', { class: 'mrow' + (mpTab === k ? ' on' : ''), 'data-sub': k, ...(k === 'design' ? {} : { 'aria-expanded': String(mpTab === k) }),
    onclick: () => { if (k === 'design') return openMould(m); mpTab = mpTab === k ? '' : k; renderMouldPage(); } }, ico(icn), h('span', {}, h('b', {}, t), h('small', {}, sub)), ico('next')), mpTab === k ? body : null]).filter(Boolean));
  host.replaceChildren(h('div', { class: 'mpg' },
    h('div', { class: 'mphoto' }, window.MouldPic.el(m, 480), h('button', { class: 'icon', id: 'mpBack', 'aria-label': 'Back to Moulds', onclick: () => UI.page('library') }, ico('back')),
      h('button', { class: 'icon', id: 'mpMore', 'aria-label': 'Photo, edit, delete', onclick: () => moreSheet(m) }, ico('more'))),
    h('div', { class: 'mphead' }, h('h2', {}, m.name), h('b', { class: m.stock ? '' : 'out' }, m.stock ? m.stock + ' in stock' : 'None in stock')),
    h('div', {}, h('p', { class: 'mpsub' }, m.group + (price0 ? ' · ' + money(price0) + ' each' : ''))),
    h('div', {}, h('div', { class: 'trail4' }, dot(m.inserts, 'Printed'), dot(pressed, 'Pressed'), dot(ST.cardsMade(m), 'Carded'), dot(soldN, 'Sold'))),
    h('div', { class: 'acts' }, act('Print', 'printer', () => window.MouldPlate && window.MouldPlate.add(m.id), next === 'print'), act('Press', 'press', () => J.press(m), next === 'press'),
      act('Card', 'card', () => J.card(m), next === 'card'), act('Sell', 'shop', () => J.sell(m), next === 'sell')),
    rows));
  if (!mpTab || mpTab === 'design') return;
  if (mpTab === 'listing') { body.append(window.MouldMarket ? window.MouldMarket.listingPanel(m) : ''); return; }
  if (mpTab === 'history') {
    body.append(...(past.length ? past.slice(0, 40).map(x => h('div', { class: 'item' }, h('div', { class: 'head' }, h('div', { class: 't' }, h('div', {}, x.t), h('small', { style: 'font-family:Bric,sans-serif' }, x.d + (x.s ? ' · ' + x.s : '')))))) : [h('p', { class: 'hint' }, 'Prints, presses and sales of this mould show here.')]));
    return;
  }
  if (mpTab === 'stock') {
    const made = presses, good = made.reduce((a, p) => a + p.good, 0), bad = made.reduce((a, p) => a + p.bad, 0);
    const set = k => v => { m[k] = v; m.updated = Date.now(); save(); };
    body.append(h('div', { class: 'two' }, field('Pieces in stock', stepper(() => m.stock, set('stock'))), field('Printed moulds', stepper(() => m.inserts, set('inserts')))),
      h('p', { class: 'hint' }, `Pressed ${good}` + (bad ? `, ${bad} reject${bad === 1 ? '' : 's'}` : '') + ` · Sold ${soldN}` + (made.length && made[made.length - 1].release ? ` · Last press: ${({ clean: 'Clean', some: 'Some sticking', stuck: 'Stuck or tore' })[made[made.length - 1].release] || ''}` : '')),
      h('div', { class: 'item', style: 'margin-top:8px' }, h('div', { class: 'head' }, h('div', { class: 't' }, h('div', {}, 'Record a sale'), h('small', { style: 'font-family:Bric,sans-serif' }, 'Takes it off stock')),
        h('button', { class: 'chip on', onclick: () => J.sell(m) }, 'Sold one'))));
  } else if (mpTab === 'money') {
    const cost = MM && MM.anyCosts() ? MM.costOf(m) : null, price = +m.price || 0;
    body.append(h('div', { class: 'big3' },
      h('div', {}, h('b', {}, price ? money(price) : '–'), h('span', {}, 'price each')),
      h('div', {}, h('b', {}, cost == null ? '–' : money(cost)), h('span', {}, 'to make')),
      h('div', {}, h('b', { style: 'color:var(--primary)' }, cost == null || !price ? '–' : money(price - cost)), h('span', {}, 'profit each'))));
    if (cost == null) body.append(h('p', { class: 'hint' }, 'Fill in Costs in Settings (gear, top right) to see cost and profit.'));
    const pf = MM && MM.priceFor && MM.priceFor(m);
    if (pf) body.append(h('p', { class: 'hint' }, `Price helper: ${money(pf.price)} leaves about ${pf.want}% profit` + (pf.fee ? ` after a ${pf.fee}% fee. ` : '. '),
      chip('Use ' + money(pf.price), () => { m.price = pf.price; m.updated = Date.now(); save(); renderMouldPage(); UI.toast('Price set to ' + money(pf.price)); })));
    body.append(h('div', { class: 'lbl', style: 'margin-top:14px' }, `Sold ${soldN}, ${money(soldT)} in all`),
      ...(sales.length ? sales.slice(0, 20).map(s => h('div', { class: 'item' }, h('div', { class: 'head' },
        h('div', { class: 't' }, h('div', {}, `${s.qty} × ${s.date}`), h('small', { style: 'font-family:Bric,sans-serif' }, s.where + (s.note ? ' · ' + s.note : ''))),
        h('span', { class: 'badge' }, money(s.qty * s.price))))) : [h('p', { class: 'hint' }, 'No sales yet.')]),
      h('p', { class: 'hint' }, 'Change the price or clay weight under Edit.'));
  } else body.append(editor(m));
}
function moreSheet(m) {
  const SH = window.MouldSheet, photo = PH.get(m.id), act = (t, fn, cls) => h('button', { class: 'big ' + (cls || 'alt'), style: 'margin:8px 0', onclick: () => { SH.close(); fn(); } }, t);
  SH.open(m.name, h('div', { class: 'shtop' }, h('div', {}, h('h2', {}, m.name))),
    ...(m.stock > 0 || (m.pieces || []).length ? [act('Pieces, photos and Etsy', () => window.MouldPieces.page(m))] : [act(photo ? 'Photos' : 'Add photo', () => photo ? window.MouldPhotos.page(m) : askPhoto(m)), act('List on Etsy', () => window.MouldEtsy.page(m))]), act('Edit name, price, notes', () => { showMould(m, 'edit'); const b = $('#mpBody'); if (b) b.scrollIntoView({ block: 'center' }); }), act('Open the design', () => openMould(m)));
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
    h('p', { class: 'hint' }, 'Moulds, drawings, cover photos, stock and sales live in this app. The other photos of a piece are not in the backup; each is copied to Downloads › Mould Maker › Photos. Each day a copy is also kept in Downloads, which stays if the app is removed. To get it back, use Restore and pick the newest file in Downloads › Mould Maker › Backups.'),
    h('p', { class: 'hint', id: 'autoNote' }, window.MouldApp ? lastAuto() : 'Automatic backups run in the app.'),
    h('button', { class: 'big', onclick: () => {
      const data = new TextEncoder().encode(backupJSON());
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
      for (const k of LISTS) if (k !== 'groups') for (const x of inc[k] || []) {   // same id: backup wins; new id: added
        const i = DB[k].findIndex(y => y.id === x.id); if (i >= 0) DB[k][i] = x; else { DB[k].push(x); added++; }
      }
      for (const g of inc.groups || []) if (!DB.groups.includes(g)) DB.groups.push(g);
      for (const [k, v] of Object.entries(inc))          // settings (costs, …): backup values fill in
        if (k !== 'photos' && v && typeof v === 'object' && !Array.isArray(v)) DB[k] = Object.assign({}, DB[k], v);
      for (const [id, u] of Object.entries(inc.photos || {})) if (typeof u === 'string' && u.startsWith('data:image/')) PH.set(id, u).catch(() => {});
      if (window.MouldPen) window.MouldPen.bring(inc.drawings).then(n => { if (n) UI.toast(`${n} drawing${n > 1 ? 's' : ''} back in Draw.`); });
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
  $('#shopTotals').replaceChildren(h('h2', {}, 'At a glance'), h('div', { class: 'big3' },
    h('div', {}, h('b', {}, DB.moulds.reduce((a, m) => a + m.stock, 0)), h('span', {}, 'pieces in stock')),
    h('div', {}, h('b', {}, qty(mine)), h('span', {}, 'sold this month, ' + money(sum(mine)))),
    h('div', {}, h('b', {}, money(sum(DB.sales))), h('span', {}, `all time, ${qty(DB.sales)} pieces`))));
}
function renderSale() {
  const host = $('#shopSale'), s = editSale || { mouldId: (DB.moulds[0] ? DB.moulds[0].id : ''), qty: 1, price: '', date: today(), where: 'Ko-fi', note: '' };
  host.replaceChildren(h('h2', {}, editSale ? 'Change sale' : 'Record a sale'));
  const sel = h('select', {}, DB.moulds.slice().sort((a, b) => a.name.localeCompare(b.name)).map(m => h('option', { value: m.id }, `${m.name} (${m.stock} in stock)`)), h('option', { value: '' }, 'Other (not in Moulds)'));
  sel.value = s.mouldId || '';
  const other = h('input', { placeholder: 'What was sold', value: s.mouldId ? '' : (s.name || '') });
  const price = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', value: s.price === '' ? '' : s.price });
  const picked = new Set(s.pieces || []), which = h('div', {});   // single pieces with photos: which ones went
  const ask = () => { const m = byId(sel.value); which.replaceChildren(...(m && window.MouldPieces ? [window.MouldPieces.chooser(m, picked, () => { if (picked.size) { qty = picked.size; howMany.replaceWith(howMany = many()); } sums(); }, editSale && editSale.mouldId === m.id ? editSale.id : null)] : [])); };
  const many = () => stepper(() => qty, v => { qty = v; if (picked.size > qty) { window.MouldPieces.trim(picked, qty); ask(); } sums(); }, 1);
  const fillPrice = () => { const m = byId(sel.value); if (m && m.price && !editSale) price.value = m.price; other.style.display = sel.value ? 'none' : ''; if (sums.on) sums(); };
  sel.onchange = () => { picked.clear(); fillPrice(); ask(); };
  const date = h('input', { type: 'date', value: s.date }), note = h('input', { placeholder: 'Note (optional)', value: s.note || '' });
  let qty = s.qty, where = s.where, buyer = s.buyer || 'ca', ad = !!s.ad;
  const wh = h('div', { class: 'chips' }, WHERE.map(w => { const b = chip(w, () => { where = w; wh.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); etsy(); }, w === where ? 'on' : ''); return b; }));
  let howMany = many();
  // a sale on Etsy: shipping paid and where the buyer is change the fees, shown line by line
  const ship = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', value: s.ship || '', placeholder: '0.00', id: 'saleShip' }), box = h('div', { id: 'saleEtsy' }), out = h('div', {});
  const asRec = () => ({ qty, price: parseFloat(price.value) || 0, where, ship: parseFloat(ship.value) || 0, buyer, ad });
  function sums() { out.replaceChildren(...(where === 'Etsy' && window.MouldMoney ? [window.MouldMoney.breakdown(asRec(), byId(sel.value), editSale)] : [])); }
  function etsy() {
    const on = (t, k) => chip(t, () => { buyer = k; etsy(); }, buyer === k ? 'on' : '');
    box.replaceChildren(...(where === 'Etsy' ? [field('Shipping they paid', ship), h('div', { class: 'chips', role: 'group', 'aria-label': 'Buyer' }, on('Canada', 'ca'), on('US', 'us'), on('Abroad', 'abroad'), chip('From an Etsy ad', () => { ad = !ad; etsy(); }, ad ? 'on' : ''))] : [])); sums();
  }
  ship.oninput = price.oninput = sums;
  host.append(h('div', { class: 'ed' }, field('Mould', sel), other, h('div', { class: 'two' }, field('How many', howMany), field('Price each', price)), which,
    field('Date', date), field('Where', wh), box, note, out,
    h('div', { class: 'btns' }, chip(editSale ? 'Save sale' : 'Record sale', () => {
      const m = byId(sel.value), name = m ? m.name : other.value.trim();
      if (!name) { UI.toast('Pick a mould or type what was sold'); return; }
      let rec = { id: editSale ? editSale.id : uid(), date: date.value || today(), mouldId: m ? m.id : '', name, qty, price: parseFloat(price.value) || 0, where, note: note.value.trim() };
      if (editSale && editSale.imp) rec.imp = editSale.imp;
      if (where === 'Etsy') Object.assign(rec, { ship: asRec().ship, buyer, ad });
      if (window.MouldMoney) rec = window.MouldMoney.stamp(rec, m, editSale);
      if (editSale) { const o = byId(editSale.mouldId); if (o) window.MouldStage.give(o, editSale.qty, editSale); DB.sales = DB.sales.map(x => x.id === rec.id ? rec : x); }
      else DB.sales.push(rec);
      if (m && window.MouldPieces) window.MouldPieces.name(rec, m, [...picked]);
      if (m) window.MouldStage.take(m, qty, rec);
      const was = !!editSale; editSale = null; save(); renderAll();
      UI.toast((was ? 'Changed sale: ' : 'Sold ') + `${qty} × ${name}` + (m ? `. ${m.stock} left.` : ''));
    }, 'on'), editSale ? chip('Cancel', () => { editSale = null; renderSale(); }) : null)));
  fillPrice(); sums.on = true; etsy(); ask();
}
let partsEdit = false;
function renderParts() {
  const host = $('#shopParts'), total = DB.moulds.reduce((a, m) => a + m.inserts, 0);
  host.replaceChildren(h('div', { class: 'khead' }, h('h2', {}, 'Press parts'), DB.parts.length ? chip(partsEdit ? 'Done' : 'Edit', () => { partsEdit = !partsEdit; renderParts(); }) : null),
    h('p', { class: 'hint' }, `Plus ${total} printed mould insert${total === 1 ? '' : 's'}, counted in Sell › Stock.`),
    h('div', { class: 'kparts' }, DB.parts.map(p => h('div', { class: 'kpart' }, h('b', {}, p.name), stepper(() => p.qty, v => { p.qty = v; save(); }),
      partsEdit ? twoTap('Remove', () => { DB.parts = DB.parts.filter(x => x !== p); save(); renderParts(); }) : null))));
  if (DB.parts.length && !partsEdit) return;
  const add = h('input', { class: 'field', placeholder: 'Part name, e.g. Bottom half (Heart)' });
  host.append(h('div', { class: 'ed', style: 'margin-top:12px' }, add, h('div', { class: 'btns' }, chip('Add part', () => {
    const n = add.value.trim(); if (!n) return; DB.parts.push({ id: uid(), name: n, qty: 1 }); save(); renderParts();
  }))));
}
function renderLog() {
  const host = $('#shopLog'); host.replaceChildren(h('h2', {}, 'Sales'));
  if (!DB.sales.length) { host.append(h('p', { class: 'hint' }, 'No sales yet.')); return; }
  for (const s of DB.sales.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 200)) {
    host.append(h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, `${s.qty} × ${s.name}` + (s.nos ? `, No. ${s.nos.join(', ')}` : '')), h('small', {}, `${s.date} · ${s.where}${s.note ? ' · ' + s.note : ''}` +
        (window.MouldMoney && window.MouldMoney.anyCosts() ? ` · ${money(window.MouldMoney.saleProfit(s))} profit` : ''))),
      h('span', { class: 'badge' }, money(s.qty * s.price))),
      h('div', { class: 'btns', style: 'margin-top:6px' },
        chip('Change', () => { editSale = Object.assign({}, s); if (window.MouldNav) MouldNav.reveal('#shopSale'); renderSale(); $('#saleFold').open = true; $('#shopSale').scrollIntoView({ behavior: 'smooth' }); }),
        twoTap('Delete', () => {
          const m = byId(s.mouldId); if (m) window.MouldStage.give(m, s.qty, s);
          DB.sales = DB.sales.filter(x => x.id !== s.id); save(); renderAll(); UI.toast('Deleted sale. Stock put back.');
        }))));
  }
}

const hooks = [];                       // other pages (make.js, …) add their render functions here
function renderAll() {
  renderLibSave(); renderList(); renderMouldPage(); if (window.MouldCards) window.MouldCards.render(); renderGroups(); renderBackup(); renderTotals(); renderSale(); renderParts(); renderLog();
  for (const f of hooks) { try { f(); } catch (e) { console.error(e); } }
}
$('#libFind').addEventListener('input', renderList);
// ---------- Type and Group rows above the long lists on Print, Press and Cards. Each place remembers its own choice
const PKEY = 'mould.pickers', pks = {}; let pkSaved = {}; try { pkSaved = JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) {}
function picker(where, change, list) {        // list: the moulds shown there, when that is not all of them
  const st = pks[where] || (pks[where] = Object.assign({ type: '', grp: '', coll: '' }, pkSaved[where], { x: 0, fit: true }));   // x: how far the Group row is scrolled; fit: bring the chosen chip into view
  const el = h('div', { class: 'pk' }), okT = m => !st.type || (st.type === 'earring') === isEarM(m), okG = m => (!st.grp || m.group === st.grp) && (!st.coll || (m.colls || []).includes(st.coll));
  const set = o => () => { Object.assign(st, o, { fit: true }); pkSaved[where] = { type: st.type, grp: st.grp, coll: st.coll }; try { localStorage.setItem(PKEY, JSON.stringify(pkSaved)); } catch (e) {} draw(); change(); };
  const c = (t, n, on, o) => h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: set(o) }, t, n == null ? null : h('small', {}, n));
  const line = (t, kids) => { const r = h('div', { class: 'chips scroll' }, kids); el.append(h('div', { class: 'pkr', role: 'group', 'aria-label': t }, h('span', {}, t), r)); return r; };
  function draw() {
    const all = list || DB.moulds, gs = groups().filter(g => all.some(m => m.group === g)), cs = [...new Set(all.flatMap(m => m.colls || []))].sort((a, b) => a.localeCompare(b));
    if (st.grp && !gs.includes(st.grp)) st.grp = ''; if (st.coll && !cs.includes(st.coll)) st.coll = '';
    const n = f => all.filter(m => okT(m) && f(m)).length; el.replaceChildren();
    line('Type', [['', 'All'], ['pendant', 'Pendants'], ['earring', 'Earrings']].map(([k, t]) => c(t, null, st.type === k, { type: k })));
    const r = line('Group', [c('All', null, !st.grp && !st.coll, { grp: '', coll: '' }), ...gs.map(g => c(g, n(m => m.group === g), st.grp === g, { grp: g, coll: '' })), ...cs.map(g => c('# ' + g, n(m => (m.colls || []).includes(g)), st.coll === g, { grp: '', coll: g }))]);
    // a hidden page has no width, so place the row whenever it comes into view
    new ResizeObserver(() => { if (!r.clientWidth) return; const on = r.querySelector('.on'); r.scrollLeft = st.x;
      if (st.fit && on) { const a = on.getBoundingClientRect(), b = r.getBoundingClientRect(); if (a.left < b.left + 24) r.scrollLeft -= b.left + 32 - a.left; else if (a.right > b.right - 40) r.scrollLeft += a.right - b.right + 48; st.fit = false; }
      st.x = r.scrollLeft; r.onscroll = () => { if (r.clientWidth) st.x = r.scrollLeft; }; }).observe(r);
  }
  draw(); return { el, fits: m => okT(m) && okG(m) };
}
window.MouldLib = { picker, autoSoon, db: () => DB, save, renderAll, renderLibSave, showMould, openMould, startPick, endPick, hooks, photos: PH, askPhoto, thumb, measure, keepNew, dropNew,
  kit: { h, chip, twoTap, stepper, field, byId, today, uid, money, groups, NOGROUP, WHERE, lowAt } };
renderAll();
PH.ready.then(() => { renderAll(); if (!localStorage.getItem('mould.autolast') || localStorage.getItem('mould.autolast').slice(0, 10) !== new Date().toISOString().slice(0, 10)) autoSoon(); });
})();
