/* Print plate: several mould inserts laid out in one print file, for one resin run.
   Each insert is built from its saved design, the same way Save builds a single one. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI;
const { h, chip, stepper, field, today, uid } = L.kit;
const $ = s => document.querySelector(s);
const hint = t => h('p', { class: 'hint' }, t);
let pick = {};                         // mould id -> how many on the plate, kept if the app closes
try { pick = JSON.parse(localStorage.getItem('mould.pick') || '{}') || {}; } catch (e) {}
const keepPick = () => { try { localStorage.setItem('mould.pick', JSON.stringify(pick)); } catch (e) {} };
let adding = false;                    // the full list of moulds is open
const built = new Map();               // saved design -> insert mesh (so Save then Share does not build twice)
const ST = () => window.MouldStage;

const stateOf = m => Object.assign({}, m.state, { text: m.text || (m.state && m.state.text) || '' });
// Elegoo Mars 5 screen is about 143 x 90 mm; 140 x 88 with 1.6 mm gaps fits 12 v6 inserts turned sideways (4 x 3)
function settings(DB) {
  const P = DB.plate;
  if (!P || typeof P !== 'object' || (P.w === 140 && P.h === 77 && P.gap === 3 && !P.v6)) DB.plate = { w: 140, h: 88, gap: 1.6, v6: true };   // old 8-insert default moves to the full Mars 5 size
  return DB.plate;
}
function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; }

function render() {
  const DB = L.db(), host = $('#libPlate'); if (!host) return;
  const ps = settings(DB);
  host.replaceChildren(h('h2', {}, 'Print plate'), hint('Several moulds in one print file. Save it for your slicer.'));
  const list = DB.moulds.filter(m => stateOf(m).text).sort((a, b) => a.name.localeCompare(b.name));
  for (const id of Object.keys(pick)) if (!pick[id] || !list.some(m => m.id === id)) delete pick[id];
  waiting(host);
  if (!list.length) { host.append(hint('Save a mould with a design first.')); return; }
  const on = list.filter(m => pick[m.id]), spots = m => { const t = m.state && UI.ptype(m.state); return t && t.pair && !t.old ? 2 : 1; };
  const total = on.reduce((s, m) => s + pick[m.id] * spots(m), 0), full = ps.w === 140 && ps.h === 88;
  const set = m => v => { pick[m.id] = Math.min(12, v); if (!pick[m.id]) delete pick[m.id]; keepPick(); render(); };
  const cells = on.flatMap(m => Array(pick[m.id] * spots(m)).fill(m));
  host.append(h('div', { class: 'tray', 'aria-hidden': 'true' }, Array.from({ length: Math.max(12, cells.length) }, (_, i) => { const c = document.createElement('i'); if (cells[i]) c.append(window.MouldPic.el(cells[i], 120)); return c; })),
    h('p', { id: 'plateCount', style: 'margin:0 0 6px' }, h('b', {}, total ? (full ? `${total} of 12 spots filled` : `${total} insert${total === 1 ? '' : 's'} picked`) : 'Nothing on the plate yet')));
  const row = m => h('div', { class: 'prow' }, h('span', { class: 'shot s44' }, window.MouldPic.el(m, 120)), h('span', { class: 't' }, m.name, m.ml ? h('small', {}, `about ${Math.round(m.ml * 10) / 10} ml resin`) : null), stepper(() => pick[m.id] || 0, set(m)));
  host.append(...on.map(row));
  const rest = list.filter(m => !pick[m.id]), more = h('details', { id: 'plateAdd', open: adding || !on.length }, h('summary', {}, on.length ? 'Add from Moulds' : 'Pick from Moulds'));
  const rows = h('div', { class: 'list' }), pk = L.picker('print', () => fillRows(), list);
  const fillRows = () => { const l = rest.filter(pk.fits); rows.replaceChildren(...(l.length ? l.map(row) : [hint(list.some(pk.fits) ? 'All of these are on the plate.' : 'No mould fits. Tap All.')])); };
  const fill = () => { if (more.open && more.childElementCount === 1) { fillRows(); more.append(pk.el, rows); } };
  fill(); more.ontoggle = () => { adding = more.open; fill(); }; host.append(more);
  const w = h('input', { type: 'number', inputMode: 'decimal', value: ps.w, min: '20' }), hh = h('input', { type: 'number', inputMode: 'decimal', value: ps.h, min: '20' });
  const sizeLbl = h('summary', {}, '');
  const syncSize = () => { sizeLbl.textContent = `Plate size: ${ps.w} x ${ps.h} mm (tap to change)`; };
  const keep = () => { ps.w = Math.max(20, parseFloat(w.value) || 140); ps.h = Math.max(20, parseFloat(hh.value) || 88); L.save(); syncSize(); };
  w.onchange = keep; hh.onchange = keep; syncSize();
  host.append(h('details', {}, sizeLbl, h('div', { class: 'two' }, field('Width (mm)', w), field('Depth (mm)', hh)),
    hint('140 x 88 mm fits the Elegoo Mars 5 screen (about 143 x 90 mm). Inserts are about 28 x 32 mm. Up to 12 fit, turned sideways in 4 rows of 3.')));
  const msg = h('p', { class: 'hint', id: 'plateMsg' }, '');
  const go = share => () => {
    const items = list.filter(m => pick[m.id]).map(m => ({ m, n: pick[m.id] }));
    if (!items.length) { UI.toast('Pick at least one insert'); return; }
    if (!UI.ready()) { UI.toast('Still setting up'); return; }
    host.querySelectorAll('button.big').forEach(b => b.disabled = true);
    const meshes = [], done = [], fails = [];
    let i = 0;
    const next = () => {
      if (i >= items.length) return finish();
      const { m, n } = items[i++]; msg.textContent = `Building ${i} of ${items.length}: ${m.name}…`;
      setTimeout(() => {
        try {
          const key = JSON.stringify(stateOf(m));
          if (!built.has(key)) built.set(key, UI.insertFor(stateOf(m)));
          const r = built.get(key);
          for (let k = 0; k < n; k++) { meshes.push(r.mesh); if (r.mesh2) meshes.push(r.mesh2); }
          done.push({ m, n, ml: r.ml });
        } catch (e) { fails.push(`${m.name}: ${e.message}`); }
        next();
      }, 30);
    };
    const finish = () => {
      try {
        if (!meshes.length) throw new Error(fails.join('; '));
        const pl = UI.plate(meshes, ps.w, ps.h, ps.gap == null ? 1.6 : ps.gap);
        const n = meshes.length, ml = done.reduce((s, d) => s + d.ml * d.n, 0);
        const base = 'plate-' + stamp();
        const notes = [`Print plate: ${n} insert${n === 1 ? '' : 's'}, ${Math.round(pl.size[0])} x ${Math.round(pl.size[1])} mm, about ${Math.round(ml * 10) / 10} ml resin.`,
          ...done.map(d => `- ${d.n} x ${d.m.name} (${d.m.text || d.m.state.text})`),
          ...(fails.length ? ['', 'Left out: ' + fails.join('; ')] : []), '', UI.USE, '', 'Made with Mould Maker.'].join('\n');
        const files = [[base + '.stl', 'model/stl', UI.stl(pl)], [base + '-notes.txt', 'text/plain', new TextEncoder().encode(notes + '\n')]];
        const said = `${n} insert${n === 1 ? '' : 's'} on the plate, about ${Math.round(ml * 10) / 10} ml resin.` + (fails.length ? ' Left out: ' + fails.join('; ') + '.' : '');
        const done2 = out => { remember(done); msg.textContent = said + (out ? ' ' + out : ''); L.renderAll(); $('#plateMsg').textContent = msg.textContent; };
        if (share === 'github') MouldGH.send(files, 'plates', t => { msg.textContent = t; }).then(done2, e => { msg.textContent = 'Not sent: ' + e.message; host.querySelectorAll('button.big').forEach(b => b.disabled = false); });
        else done2(UI.sendFiles(files, share));
      } catch (e) { msg.textContent = 'Could not make the plate: ' + e.message; host.querySelectorAll('button.big').forEach(b => b.disabled = false); }
    };
    next();
  };
  host.append(h('div', { class: 'split' }, h('button', { class: 'big', id: 'plateSave', onclick: go(false) }, 'Save plate file'), h('button', { class: 'big alt', onclick: go(true) }, 'Share')),
    h('button', { class: 'big alt', id: 'plateGh', onclick: () => window.MouldGH && MouldGH.ready() ? go('github')() : UI.toast('Set up GitHub first: Settings › GitHub') }, 'Send to GitHub'), msg);
}
// a plate that was saved waits here and on the Bench until you say how it printed
const sig = its => its.map(i => i.id + 'x' + i.n).sort().join();
const count = p => p.items.reduce((s, d) => s + d.n, 0);
function remember(done) {
  const items = done.map(d => ({ id: d.m.id, name: d.m.name, n: d.n, ml: Math.round(d.ml * 100) / 100 }));
  if (!ST().plates().some(p => sig(p.items) === sig(items))) ST().addPlate({ id: uid(), date: today(), items });      // Save then Share is still one plate
}
function log(p, good) {                // good: how many of each came out well; the rest are logged as failed
  const DB = L.db(); let ok = 0, bad = 0;
  p.items.forEach((d, i) => {
    const m = DB.moulds.find(x => x.id === d.id), g = good ? good[i] : d.n;
    for (let k = 0; k < d.n; k++) {
      const fine = k < g; fine ? ok++ : bad++;
      DB.prints.push({ id: uid(), date: today(), kind: 'insert', mouldId: d.id, partId: '', name: d.name, ml: d.ml, result: fine ? 'Good' : 'Failed', note: 'Print plate' });
      if (fine && m) { m.inserts += 1; m.updated = Date.now(); }
    }
  });
  settle(p); UI.toast(`Logged ${ok} good print${ok === 1 ? '' : 's'}` + (bad ? `, ${bad} failed` : ''));
}
function settle(p) { if (sig(Object.keys(pick).map(id => ({ id, n: pick[id] }))) === sig(p.items)) { pick = {}; keepPick(); } window.MouldSheet.close(); ST().dropPlate(p); L.save(); L.renderAll(); }
function some(p) {
  const good = p.items.map(d => d.n);
  window.MouldSheet.open('How the plate printed', h('div', { class: 'shtop' }, h('div', {}, h('h2', {}, 'How many came out good?'), h('small', {}, 'The rest are logged as failed.'))),
    p.items.map((d, i) => h('div', { class: 'kv' }, h('span', {}, d.name), stepper(() => good[i], v => { good[i] = Math.min(d.n, v); }))),
    h('button', { class: 'big', onclick: () => log(p, good) }, 'Log this plate'));
}
function plateRow(p) {
  const n = count(p);
  return h('div', { class: 'say plateout' }, h('div', {}, h('b', {}, `${n} on a plate, saved ${p.date === today() ? 'today' : p.date}`), h('small', {}, p.items.slice(0, 3).map(d => d.name).join(', ') + (p.items.length > 3 ? '…' : '')),
    h('div', { class: 'btns', style: 'margin-top:8px' }, h('button', { class: 'chip on', onclick: () => log(p) }, n === 1 ? 'It came out good' : `Log these ${n} as good`), chip(n === 1 ? 'It failed' : 'Some failed', () => some(p)), chip('Not printed', () => { settle(p); UI.toast('Plate dropped. Nothing logged.'); }))));
}
function waiting(host) { for (const p of ST().plates()) host.append(plateRow(p)); }
function show() { if (window.MouldNav) MouldNav.reveal('#libPlate'); render(); window.scrollTo(0, 0); }
// new moulds from the Bench, or the ones just saved in Evolve: up to 12 on the plate, then show it
function fill(list) {
  const last = ST().plates().some(p => sig(p.items) === sig(Object.keys(pick).map(id => ({ id, n: pick[id] })))); if (last) pick = {};
  let n = Object.values(pick).reduce((a, v) => a + v, 0);
  for (const m of list) { if (n >= ST().SPOTS) break; if (!pick[m.id]) { pick[m.id] = 1; n++; } }
  keepPick(); adding = false; show();
}
L.hooks.push(render);
// from a mould's own page: one more of it on the plate, then show the plate (Make › Print)
window.MouldPlate = { row: plateRow, fill, show, add: id => { pick[id] = Math.min(12, (pick[id] || 0) + 1); keepPick(); show(); UI.toast('Added to the print plate'); } };
})();
