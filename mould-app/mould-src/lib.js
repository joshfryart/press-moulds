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
  for (const k of LISTS) if (!Array.isArray(db[k])) db[k] = [];
  return db;
}
const LISTS = ['moulds', 'groups', 'sales', 'parts', 'presses', 'prints'];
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
    const st = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', layers: [] }, JSON.parse(JSON.stringify(o.st)));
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
    m.state = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', layers: [], baked: null },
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
    const st = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', layers: [] }, JSON.parse(JSON.stringify(o.st)));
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
    const st = Object.assign(UI.state(), { mirror: false, off_x: 0, off_y: 0, ptype: 'pendant', shape: 'V6', layers: [] }, JSON.parse(JSON.stringify(o.st)));
    const m = newMould(o.name, G, st); m.notes = o.notes; DB.moulds.push(m); n++;
  }
  if (n && !DB.groups.includes(G)) DB.groups.push(G);
  try { if (n) localStorage.setItem(KEY, JSON.stringify(DB)); localStorage.setItem('mould.seed4', '1'); } catch (e) {}
})();
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { UI.toast('Could not save: ' + e.message); }
  autoSoon();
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
function shrink(file, max = 720) {     // camera photo -> small JPEG data URL
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('that file is not a picture')); };
    img.src = u;
  });
}
let photoFor = null;
$('#photoFile').addEventListener('change', async e => {
  const f = e.target.files[0], m = byId(photoFor); e.target.value = ''; if (!f || !m) return;
  try { await PH.set(m.id, await shrink(f)); m.updated = Date.now(); save(); renderAll(); UI.toast('Photo added to ' + m.name); }
  catch (err) { UI.toast('Could not add the photo: ' + err.message); }
});
const askPhoto = m => { photoFor = m.id; $('#photoFile').click(); };

// ---------- automatic backup: today's file in Downloads › Mould Maker › Backups, rewritten a few seconds after each change
const backupJSON = () => JSON.stringify(Object.assign({}, DB, { photos: PH.all() }), null, 1);
let autoT = 0;
function autoSoon() { clearTimeout(autoT); autoT = setTimeout(autoBackup, 6000); }
function autoBackup() {
  clearTimeout(autoT); autoT = 0;
  const A = window.MouldApp; if (!A || typeof A.saveBackup !== 'function') return;     // only in the app, not in a browser
  if (!DB.moulds.length && !DB.sales.length) return;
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
const openEd = new Set(), openLst = new Set();
function renderLibSave() {
  const host = $('#libSave'); host.replaceChildren();
  const cur = byId(DB.cur);
  host.append(h('h2', {}, 'Keep this design'));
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
function measure(m) {                  // resin and clay of the open design, kept with the mould for the print log and costs
  const x = UI.measure && UI.measure(); if (x) { m.ml = Math.round(x.ml * 100) / 100; m.clay_g = Math.round(x.clay_g * 100) / 100; m.size = x.size.map(v => Math.round(v * 10) / 10); m.clay = x.clay; }
}
const thumb = (m, size = 52) => { const u = PH.get(m.id); return u ? h('img', { src: u, alt: '', style: `width:${size}px;height:${size}px;object-fit:cover;border-radius:12px;flex:none` }) : null; };
function mouldItem(m) {
  const badges = h('span', { style: 'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end' },
    m.state && UI.ptype(m.state).old ? h('span', { class: 'badge' }, UI.ptype(m.state).name + ' (old)') : null,
    h('span', { class: 'badge' + (m.stock ? '' : ' low') }, m.stock + ' in stock'), h('span', { class: 'badge' }, m.inserts + (m.inserts === 1 ? ' mould' : ' moulds')));
  const item = h('div', { class: 'item' },
    h('div', { class: 'head' }, thumb(m), h('div', { class: 't' }, h('div', {}, m.name, m.id === DB.cur ? ' •' : ''), h('small', {}, m.text || '(no equation)')), badges),
    h('div', { class: 'btns', style: 'margin-top:8px' },
      chip('Open', () => openMould(m)),
      chip('Card', () => window.MouldCards && window.MouldCards.pick(m.id)),
      chip(openEd.has(m.id) ? 'Close' : 'Edit', () => { openEd.has(m.id) ? openEd.delete(m.id) : openEd.add(m.id); renderList(); }),
      window.MouldMarket ? chip(openLst.has(m.id) ? 'Close listing' : 'Listing', () => { openLst.has(m.id) ? openLst.delete(m.id) : openLst.add(m.id); renderList(); }) : null));
  if (openEd.has(m.id)) item.append(editor(m));
  if (openLst.has(m.id) && window.MouldMarket) item.append(window.MouldMarket.listingPanel(m));
  return item;
}
function editor(m) {
  const name = h('input', { value: m.name }), grp = h('input', { value: m.group }), eq = h('textarea', { value: m.text, spellcheck: false, autocapitalize: 'off' });
  grp.setAttribute('list', groupList());
  const price = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', value: m.price || '' });
  const clay = h('input', { type: 'number', inputMode: 'decimal', step: '0.1', min: '0', value: m.clay_g ? Math.round(m.clay_g * 10) / 10 : '' });
  const MM = window.MouldMoney, costLine = h('p', { class: 'hint' });
  const showCost = () => {
    if (!MM || !MM.anyCosts()) { costLine.textContent = 'Fill in Costs on the Shop page to see what each one costs to make.'; return; }
    const c = MM.costOf(Object.assign({}, m, { clay_g: parseFloat(clay.value) || 0 })), p = parseFloat(price.value) || 0;
    costLine.textContent = `Costs about ${money(c)} to make` + (p ? `, so about ${money(p - c)} profit each before fees.` : '.');
    const pf = MM.priceFor && MM.priceFor(Object.assign({}, m, { clay_g: parseFloat(clay.value) || 0 }));
    sugg.replaceChildren(...(pf ? [`Price helper: ${money(pf.price)} leaves about ${pf.want}% profit` + (pf.fee ? ` after a ${pf.fee}% fee.` : '.') + ' ',
      h('button', { class: 'chip', onclick: () => { price.value = pf.price; showCost(); } }, 'Use ' + money(pf.price))] : []));
  };
  const sugg = h('p', { class: 'hint' });
  price.oninput = showCost; clay.oninput = showCost;
  const colls = h('input', { value: (m.colls || []).join(', '), placeholder: 'e.g. Spring, Wedding' });
  showCost();
  const notes = h('textarea', { value: m.notes || '', style: 'font-family:Bric,sans-serif' });
  const own = UI.formulaOf ? UI.formulaOf(Object.assign({}, m, { card: '' })) : (m.text || '');
  const card = h('textarea', { class: 'cardf', value: m.card || '', placeholder: own ? 'Blank prints: ' + own : 'No formula known for this design (traced or mixed): type the one to print', spellcheck: false, autocapitalize: 'off', style: 'min-height:54px' });
  let stock = m.stock, inserts = m.inserts;
  return h('div', { class: 'ed' },
    h('div', { class: 'two' }, field('Name', name), field('Group', grp)),
    field('Equation', eq),
    field('Card formula (printed on the pendant card; ^{ } raises, blank uses the design\'s own formula)', card),
    h('div', { class: 'two' }, field('Pieces in stock', stepper(() => stock, v => { stock = v; })), field('Printed moulds', stepper(() => inserts, v => { inserts = v; }))),
    h('div', { class: 'two' }, field('Price each', price), field('Clay per piece (g)', clay)), costLine, sugg,
    field('Collections (a mould can be in several; comma between)', colls),
    field('Notes', notes),
    h('div', { class: 'btns' }, chip(PH.get(m.id) ? 'Change photo' : 'Add photo', () => askPhoto(m)),
      PH.get(m.id) ? twoTap('Remove photo', () => { PH.del(m.id); m.updated = Date.now(); save(); renderAll(); UI.toast('Photo removed'); }) : null),
    h('div', { class: 'btns' },
      chip('Save changes', () => {
        const n = name.value.trim(); if (!n) { UI.toast('Name cannot be empty'); return; }
        m.name = n; m.group = grp.value.trim() || NOGROUP; m.text = eq.value.trim(); m.state = Object.assign({}, m.state, { text: m.text });
        m.stock = stock; m.inserts = inserts; m.price = parseFloat(price.value) || 0; m.clay_g = parseFloat(clay.value) || 0; m.notes = notes.value; m.card = card.value.trim(); m.updated = Date.now();
        m.colls = colls.value.split(',').map(x => x.trim()).filter((x, i, a) => x && a.indexOf(x) === i);
        openEd.delete(m.id); save(); renderAll(); UI.toast('Saved ' + m.name);
      }, 'on'),
      twoTap('Delete', () => {
        DB.moulds = DB.moulds.filter(x => x !== m); if (DB.cur === m.id) DB.cur = null; openEd.delete(m.id); PH.del(m.id);
        save(); renderAll(); UI.toast('Deleted ' + m.name);
      })));
}
function openMould(m) {
  const st = Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' });
  DB.cur = m.id; save(); UI.setName(m.name); UI.apply(st); UI.toast('Opened ' + m.name);
}
let libView = localStorage.getItem('mould.libview') === 'gallery' ? 'gallery' : 'list';
function galleryTile(m) {
  const pic = PH.get(m.id) || (UI.sketch ? UI.sketch(Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' })) : '');
  return h('button', { onclick: () => openMould(m), title: 'Open ' + m.name },
    pic ? h('img', { src: pic, alt: '' }) : h('div', { style: 'aspect-ratio:1;display:grid;place-items:center' }, '?'),
    h('span', {}, m.name), h('small', { style: 'font-weight:400;opacity:.75' }, m.stock + ' in stock'));
}
function renderList() {
  const host = $('#libList'), q = ($('#libFind').value || '').trim().toLowerCase();
  host.replaceChildren();
  const vh = $('#libView'); vh.replaceChildren(...[['list', 'List'], ['gallery', 'Gallery']].map(([k, t]) =>
    chip(t, () => { libView = k; localStorage.setItem('mould.libview', k); renderList(); }, libView === k ? 'on' : '')));
  if (!DB.moulds.length) { host.append(h('div', { class: 'card' }, h('p', { class: 'hint' }, 'No moulds yet. Make a design, then save it above.'))); return; }
  if (libView === 'gallery') {
    const list = DB.moulds.filter(m => !q || (m.name + ' ' + m.text + ' ' + m.notes + ' ' + m.group + ' ' + (m.colls || []).join(' ')).toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    host.append(h('div', { class: 'card' }, h('p', { class: 'hint', style: 'margin-top:0' }, 'Tap one to open its design.'), h('div', { class: 'gal' }, list.map(galleryTile))));
    return;
  }
  for (const g of groups()) {
    const list = DB.moulds.filter(m => m.group === g && (!q || (m.name + ' ' + m.text + ' ' + m.notes + ' ' + (m.colls || []).join(' ')).toLowerCase().includes(q)))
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
    h('p', { class: 'hint' }, 'Moulds, photos, stock and sales live in this app. Each day a copy is also kept in Downloads, which stays if the app is removed. To get it back, use Restore and pick the newest file in Downloads › Mould Maker › Backups.'),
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
      let rec = { id: editSale ? editSale.id : uid(), date: date.value || today(), mouldId: m ? m.id : '', name, qty, price: parseFloat(price.value) || 0, where, note: note.value.trim() };
      if (editSale && editSale.imp) rec.imp = editSale.imp;
      if (window.MouldMoney) rec = window.MouldMoney.stamp(rec, m);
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
    const made = DB.presses.filter(p => p.mouldId === m.id), good = made.reduce((a, p) => a + p.good, 0), bad = made.reduce((a, p) => a + p.bad, 0);
    const info = m.group + (good + bad ? ` · made ${good}, ${bad} reject${bad === 1 ? '' : 's'} (${Math.round(100 * bad / (good + bad))}%)` : '');
    host.append(h('div', { class: 'item' }, h('div', { class: 'head' }, thumb(m, 40), h('div', { class: 't' }, h('div', {}, m.name), h('small', {}, info))),
      h('div', { class: 'two', style: 'margin-top:6px' }, field('Pieces', stepper(() => m.stock, set('stock'))), field('Printed moulds', stepper(() => m.inserts, set('inserts'))))));
  }
}
function renderParts() {
  const host = $('#shopParts'), total = DB.moulds.reduce((a, m) => a + m.inserts, 0);
  host.replaceChildren(h('h2', {}, 'Press parts'), h('p', { class: 'hint' }, `Plus ${total} printed mould inserts (from Stock above).`));
  for (const p of DB.parts) {
    host.append(h('div', { class: 'item' }, h('div', { style: 'display:flex;align-items:center;gap:8px' },
      h('div', { style: 'flex:1;font-weight:700' }, p.name), stepper(() => p.qty, v => { p.qty = v; save(); }),
      twoTap('Remove', () => { DB.parts = DB.parts.filter(x => x !== p); save(); renderParts(); }))));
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
      h('div', { class: 't' }, h('div', {}, `${s.qty} × ${s.name}`), h('small', {}, `${s.date} · ${s.where}${s.note ? ' · ' + s.note : ''}` +
        (window.MouldMoney && window.MouldMoney.anyCosts() ? ` · ${money(window.MouldMoney.saleProfit(s))} profit` : ''))),
      h('span', { class: 'badge' }, money(s.qty * s.price))),
      h('div', { class: 'btns', style: 'margin-top:6px' },
        chip('Change', () => { editSale = Object.assign({}, s); renderSale(); $('#shopSale').scrollIntoView({ behavior: 'smooth' }); }),
        twoTap('Delete', () => {
          const m = byId(s.mouldId); if (m) m.stock += s.qty;
          DB.sales = DB.sales.filter(x => x.id !== s.id); save(); renderAll(); UI.toast('Deleted sale. Stock put back.');
        }))));
  }
}

const hooks = [];                       // other pages (make.js, …) add their render functions here
function renderAll() {
  renderLibSave(); renderList(); if (window.MouldCards) window.MouldCards.render(); renderGroups(); renderBackup(); renderTotals(); renderSale(); renderStock(); renderParts(); renderLog();
  for (const f of hooks) { try { f(); } catch (e) { console.error(e); } }
}
$('#libFind').addEventListener('input', renderList);
window.MouldLib = { db: () => DB, save, renderAll, hooks, photos: PH, askPhoto, thumb, measure,
  kit: { h, chip, twoTap, stepper, field, byId, today, uid, money, groups, NOGROUP, WHERE } };
renderAll();
PH.ready.then(() => { renderAll(); if (!localStorage.getItem('mould.autolast') || localStorage.getItem('mould.autolast').slice(0, 10) !== new Date().toISOString().slice(0, 10)) autoSoon(); });
})();
