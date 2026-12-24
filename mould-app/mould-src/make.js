/* Make page: pressed pieces (good ones go into stock, rejects are counted) and a print log
   (which part, resin used, did it fit). A good print adds a printed mould or a press part. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI;
const { h, chip, twoTap, stepper, field, byId, today, uid } = L.kit;
const $ = s => document.querySelector(s);
const RESULTS = ['Good', 'Needs fix', 'Failed'];
// how the clay came out of the mould: rated on each press; styles that stick drop out of Random
const REL = [['clean', 'Clean'], ['some', 'Some sticking'], ['stuck', 'Stuck or tore']];
const relName = k => (REL.find(r => r[0] === k) || [0, ''])[1];
const RSCORE = { clean: 1, some: -1, stuck: -2 };
function relStats(DB) {             // per mould and per formula style: counts and a score
  const per = new Map(), sty = new Map(), RND = window.MouldRandom;
  for (const p of DB.presses) {
    if (!p.release) continue;
    const m = byId(p.mouldId), t = m ? ((m.state && m.state.text) || m.text) : '';
    const a = per.get(p.mouldId) || { name: m ? m.name : p.name, clean: 0, some: 0, stuck: 0, score: 0 }; a[p.release]++; a.score += RSCORE[p.release]; per.set(p.mouldId, a);
    if (t && RND) { const k = RND.sig(t); sty.set(k, (sty.get(k) || 0) + RSCORE[p.release]); }
  }
  return { per, sty };
}
function setSkip(DB) {
  const RND = window.MouldRandom; if (!RND || !RND.setSkip) return 0;
  const bad = new Set([...relStats(DB).sty].filter(([, v]) => v < 0).map(([k]) => k));
  RND.setSkip(bad.size ? t => bad.has(RND.sig(t)) : null);
  return bad.size;
}
const ml = v => (Math.round((+v || 0) * 10) / 10) + ' ml';
const hint = t => h('p', { class: 'hint' }, t);
const byDate = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id);

function mouldSelect(DB, val, fits) {
  const only = DB.moulds.filter(m => !fits || fits(m)), sel = h('select', {}, !only.length ? h('option', { value: '' }, 'No mould fits. Tap All.') : only.sort((a, b) => a.name.localeCompare(b.name)).map(m => h('option', { value: m.id }, `${m.name} (${m.stock} in stock)`)));
  const has = id => only.some(m => m.id === id);
  sel.value = has(val) ? val : has(DB.cur) ? DB.cur : only.length ? sel.options[0].value : '';
  return sel;
}

// ---------- pressed pieces
let pr = { mouldId: '', good: 6, bad: 0 };
function renderPress() {
  const DB = L.db(), host = $('#makePress'); if (!host) return;
  host.replaceChildren(h('h2', {}, 'Pressed pieces'), hint('Good pieces go into stock. Rejects are counted, so you can see which moulds give trouble.'));
  if (!DB.moulds.length) { host.append(hint('Save a mould in Moulds first.')); return; }
  const pk = L.picker('press', () => { const was = sel.value; sel.replaceChildren(...mouldSelect(DB, was || pr.mouldId, pk.fits).children); if ([...sel.options].some(o => o.value === was)) sel.value = was; });
  const sel = mouldSelect(DB, pr.mouldId, pk.fits), date = h('input', { type: 'date', value: today() }), note = h('input', { placeholder: 'Note (optional)' });
  let good = pr.good, bad = pr.bad, rel = '';
  const relRow = h('div', { class: 'chips' }, REL.map(([k, t]) => { const b = chip(t, () => { rel = rel === k ? '' : k; relRow.querySelectorAll('.chip').forEach((x, i) => x.classList.toggle('on', REL[i][0] === rel)); }); return b; }));
  host.append(pk.el, h('div', { class: 'ed' }, field('Mould', sel),
    h('div', { class: 'two' }, field('Good', stepper(() => good, v => { good = v; })), field('Rejects', stepper(() => bad, v => { bad = v; }))),
    field('How it came out of the mould (optional)', relRow),
    field('Date', date), note,
    h('div', { class: 'btns' }, chip('Add to stock', () => {
      const m = byId(sel.value); if (!m) { UI.toast('Pick a mould'); return; }
      if (!good && !bad) { UI.toast('Nothing to add'); return; }
      DB.presses.push(Object.assign({ id: uid(), date: date.value || today(), mouldId: m.id, name: m.name, good, bad, note: note.value.trim() }, rel ? { release: rel } : {}, good && window.MouldBake && window.MouldBake.clay() ? { raw: true } : {}));
      m.stock += good; m.updated = Date.now(); pr = { mouldId: m.id, good, bad: 0 };
      L.save(); L.renderAll(); UI.toast(`Added ${good} ${m.name} to stock. ${m.stock} now.`);
    }, 'on'))));
  const nSkip = setSkip(DB), { per } = relStats(DB);
  if (per.size) {
    host.append(h('div', { class: 'lbl', style: 'margin-top:12px' }, 'How moulds release'));
    for (const a of [...per.values()].sort((x, y) => x.score - y.score)) host.append(h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, a.name), h('small', {}, REL.filter(([k]) => a[k]).map(([k, t]) => `${a[k]} ${t.toLowerCase()}`).join(' · '))),
      h('span', { class: 'badge' + (a.score < 0 ? ' low' : '') }, a.score < 0 ? 'Sticks' : 'Releases'))));
    if (nSkip) host.append(hint(`Random now skips ${nSkip} pattern style${nSkip === 1 ? '' : 's'} that stuck.`));
  }
  const list = DB.presses.slice().sort(byDate).slice(0, 30);
  if (list.length) host.append(h('div', { class: 'lbl', style: 'margin-top:12px' }, 'Recent'));
  for (const p of list) {
    host.append(h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, `${p.good} good${p.bad ? `, ${p.bad} reject${p.bad === 1 ? '' : 's'}` : ''} · ${p.name}`), h('small', {}, p.date + (p.release ? ' · ' + relName(p.release).toLowerCase() : '') + (p.note ? ' · ' + p.note : ''))),
      twoTap('Delete', () => {
        const m = byId(p.mouldId); if (m) m.stock = Math.max(0, m.stock - p.good);
        DB.presses = DB.presses.filter(x => x.id !== p.id); L.save(); L.renderAll(); UI.toast('Deleted. Stock taken back off.');
      }))));
  }
}

// ---------- print log
let pt = { what: 'insert', mouldId: '', result: 'Good' };
function guessMl(DB, what, m) {
  if (what === 'insert') {
    if (m && m.id === DB.cur && UI.measure) { const x = UI.measure(); if (x) return Math.round(x.ml * 10) / 10; }
    return m && m.ml ? Math.round(m.ml * 10) / 10 : '';
  }
  const p = DB.parts.find(x => x.id === what), n = p ? p.name.toLowerCase() : '';
  return n.startsWith('bottom half') ? 8.2 : n.startsWith('post') ? 2.6 : '';
}
function effect(DB, r, sign) {          // a good print adds a printed mould or a press part; deleting it takes it back
  if (r.result !== 'Good') return;
  if (r.kind === 'insert') { const m = byId(r.mouldId); if (m) m.inserts = Math.max(0, m.inserts + sign); }
  else if (r.kind === 'part') { const p = DB.parts.find(x => x.id === r.partId); if (p) p.qty = Math.max(0, p.qty + sign); }
}
function renderPrint() {
  const DB = L.db(), host = $('#makePrint'); if (!host) return;
  const month = today().slice(0, 7), mine = DB.prints.filter(r => r.date.startsWith(month));
  const sumMl = L2 => L2.reduce((a, r) => a + (+r.ml || 0), 0), bad = DB.prints.filter(r => r.result !== 'Good').length;
  host.replaceChildren(h('h2', {}, 'Prints'),
    hint('Log each print. A good insert adds a printed mould; a good press part adds to Press parts below.'),
    h('div', { class: 'big3' },
      h('div', {}, h('b', {}, ml(sumMl(mine))), h('span', {}, 'resin this month')),
      h('div', {}, h('b', {}, ml(sumMl(DB.prints))), h('span', {}, `all time, ${DB.prints.length} print${DB.prints.length === 1 ? '' : 's'}`)),
      h('div', {}, h('b', {}, bad), h('span', {}, 'failed or needed a fix'))));
  if (pt.what !== 'insert' && pt.what !== 'other' && !DB.parts.some(p => p.id === pt.what)) pt.what = 'insert';
  const opts = [['insert', 'Mould insert']].concat(DB.parts.map(p => [p.id, p.name]), [['other', 'Something else']]);
  const whatSel = h('select', {}, opts.map(([v, t]) => h('option', { value: v }, t))); whatSel.value = pt.what;
  const sel = DB.moulds.length ? mouldSelect(DB, pt.mouldId) : h('select', {}, h('option', { value: '' }, 'No moulds yet'));
  const other = h('input', { placeholder: 'What was printed' });
  const resin = h('input', { type: 'number', inputMode: 'decimal', step: '0.1', min: '0', placeholder: 'ml' });
  const date = h('input', { type: 'date', value: today() }), note = h('input', { placeholder: 'Note, e.g. tight fit, sanded the lug' });
  let result = pt.result;
  const res = h('div', { class: 'chips' }, RESULTS.map(w => { const b = chip(w, () => { result = w; res.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); }, w === result ? 'on' : ''); return b; }));
  const mouldRow = field('Mould', sel);
  const sync = () => {
    pt.what = whatSel.value; mouldRow.style.display = pt.what === 'insert' ? '' : 'none'; other.style.display = pt.what === 'other' ? '' : 'none';
    resin.value = guessMl(DB, pt.what, byId(sel.value));
  };
  whatSel.onchange = sync; sel.onchange = () => { pt.mouldId = sel.value; sync(); };
  host.append(h('div', { class: 'ed' }, field('What', whatSel), mouldRow, other,
    h('div', { class: 'two' }, field('Resin used (ml)', resin), field('Date', date)), field('How did it come out', res), note,
    h('div', { class: 'btns' }, chip('Log print', () => {
      const kind = pt.what === 'insert' ? 'insert' : pt.what === 'other' ? 'other' : 'part';
      const m = kind === 'insert' ? byId(sel.value) : null, p = kind === 'part' ? DB.parts.find(x => x.id === pt.what) : null;
      const name = m ? m.name + ' insert' : p ? p.name : other.value.trim();
      if (kind === 'insert' && !m) { UI.toast('Save a mould in Moulds first'); return; }
      if (!name) { UI.toast('Type what was printed'); other.focus(); return; }
      const r = { id: uid(), date: date.value || today(), kind, mouldId: m ? m.id : '', partId: p ? p.id : '', name, ml: parseFloat(resin.value) || 0, result, note: note.value.trim() };
      DB.prints.push(r); effect(DB, r, +1); pt.result = 'Good';
      L.save(); L.renderAll();
      UI.toast(`Logged ${name} (${result.toLowerCase()})` + (result === 'Good' ? (m ? `. ${m.inserts} printed.` : p ? `. ${p.qty} now.` : '') : ''));
    }, 'on'))));
  sync();
  const list = DB.prints.slice().sort(byDate).slice(0, 30);
  if (list.length) host.append(h('div', { class: 'lbl', style: 'margin-top:12px' }, 'Recent'));
  for (const r of list) {
    host.append(h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, r.name), h('small', {}, `${r.date}${r.ml ? ' · ' + ml(r.ml) : ''}${r.note ? ' · ' + r.note : ''}`)),
      h('span', { class: 'badge' + (r.result === 'Good' ? '' : ' low') }, r.result)),
      h('div', { class: 'btns', style: 'margin-top:6px' }, twoTap('Delete', () => {
        effect(DB, r, -1); DB.prints = DB.prints.filter(x => x.id !== r.id); L.save(); L.renderAll(); UI.toast('Deleted print');
      }))));
  }
}

L.hooks.push(renderPress, renderPrint);
renderPress(); renderPrint();
})();
