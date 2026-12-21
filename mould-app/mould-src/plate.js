/* Print plate: several mould inserts laid out in one print file, for one resin run.
   Each insert is built from its saved design, the same way Save builds a single one. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI;
const { h, chip, stepper, field, today, uid } = L.kit;
const $ = s => document.querySelector(s);
const hint = t => h('p', { class: 'hint' }, t);
const pick = {};                       // mould id -> how many on the plate
const built = new Map();               // saved design -> insert mesh (so Save then Share does not build twice)
let lastPlate = null;                  // [{ m, n, ml }] of the plate just made, for logging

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
  host.replaceChildren(h('h2', {}, 'Print plate'), hint('Put several mould inserts in one print file. Pick how many of each, then save the file for your slicer.'));
  const list = DB.moulds.filter(m => stateOf(m).text).sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) { host.append(hint('Save a mould with a design first.')); return; }
  for (const id of Object.keys(pick)) if (!list.some(m => m.id === id)) delete pick[id];
  const total = () => list.reduce((s, m) => s + (pick[m.id] || 0), 0);
  const count = h('b', {}, '');
  const syncCount = () => { const t = total(); count.textContent = t ? `${t} insert${t === 1 ? '' : 's'} picked` : 'None picked yet'; };
  host.append(h('div', { class: 'list' }, list.map(m => h('div', { class: 'item' }, h('div', { class: 'head' }, L.thumb(m, 40),
    h('div', { class: 't' }, h('div', {}, m.name), h('small', {}, m.ml ? `about ${Math.round(m.ml * 10) / 10} ml resin` : m.group)),
    stepper(() => pick[m.id] || 0, v => { pick[m.id] = Math.min(12, v); syncCount(); }))))));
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
        const done2 = out => { lastPlate = done; msg.textContent = said + (out ? ' ' + out : ''); render(); $('#plateMsg').textContent = msg.textContent; };
        if (share === 'github') MouldGH.send(files, 'plates', t => { msg.textContent = t; }).then(done2, e => { msg.textContent = 'Not sent: ' + e.message; host.querySelectorAll('button.big').forEach(b => b.disabled = false); });
        else done2(UI.sendFiles(files, share));
      } catch (e) { msg.textContent = 'Could not make the plate: ' + e.message; host.querySelectorAll('button.big').forEach(b => b.disabled = false); }
    };
    next();
  };
  syncCount();
  host.append(h('p', {}, count), h('div', { class: 'two' }, h('button', { class: 'big', onclick: go(false) }, 'Save plate file'), h('button', { class: 'big alt', onclick: go(true) }, 'Share')),
    h('button', { class: 'big alt', id: 'plateGh', onclick: () => window.MouldGH && MouldGH.ready() ? go('github')() : UI.toast('Set up GitHub first: Make a design › Save › GitHub settings') }, 'Send to GitHub'), msg);
  if (lastPlate) {
    const n = lastPlate.reduce((s, d) => s + d.n, 0);
    host.append(chip(`Log these ${n} prints as good`, () => {
      const DB2 = L.db();
      for (const d of lastPlate) for (let k = 0; k < d.n; k++) {
        DB2.prints.push({ id: uid(), date: today(), kind: 'insert', mouldId: d.m.id, partId: '', name: d.m.name, ml: Math.round(d.ml * 100) / 100, result: 'Good', note: 'Print plate' });
        const m = DB2.moulds.find(x => x.id === d.m.id); if (m) m.inserts += 1;
      }
      lastPlate = null; L.save(); L.renderAll(); UI.toast(`Logged ${n} good prints`);
    }, 'on'));
  }
}
L.hooks.push(render);
// from a mould's own page: one more of it on the plate, then show the plate (Make › Print)
window.MouldPlate = { add: id => { pick[id] = Math.min(12, (pick[id] || 0) + 1); if (window.MouldNav) MouldNav.reveal('#libPlate'); render();
  const c = $('#libPlate'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); UI.toast('Added to the print plate'); } };
})();
