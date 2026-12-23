/* Bake timer and clay types. Clay types live in the saved data (so backups keep them): name, oven temp (°F or °C),
   minutes per 6 mm of thickness (0 = no timer, e.g. kiln clay) and density (g/cm³, for the clay weight on Design).
   The timer runs from an end time kept in localStorage, and the app sets a phone alarm that rings even when it is closed. */
(function () {
'use strict';
const L = window.MouldLib, UI = window.MouldUI;
const { h, chip, twoTap, field, uid } = L.kit;
const $ = s => document.querySelector(s);
const hint = t => h('p', { class: 'hint' }, t);
const KEY = 'mould.bake';
const CLAY0 = () => [{ id: uid(), name: 'Polymer clay', temp: 275, unit: 'F', min6: 15, dens: 1.35 }, { id: uid(), name: 'Earthenware', temp: 0, unit: 'F', min6: 0, dens: 1.7 }];

function clays() {
  const DB = L.db();
  if (!Array.isArray(DB.clays) || !DB.clays.length) { DB.clays = CLAY0(); L.save(); }
  return DB.clays;
}
const num = (v, d) => { const x = parseFloat(v); return isFinite(x) ? x : d; };
const mins = (c, t) => Math.max(1, Math.ceil(c.min6 * t / 6));
const tempTxt = c => c.temp ? `${c.temp}°${c.unit || 'F'}` : '';
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };

let st; try { st = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { st = {}; }
st = Object.assign({ clay: '', mm: 7, end: 0, text: '', rang: true }, st);
const keep = () => localStorage.setItem(KEY, JSON.stringify(st));
let tick = 0, editing = null;

function beep() {
  try { navigator.vibrate && navigator.vibrate([500, 250, 500, 250, 500]); } catch (e) {}
  try {
    const A = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < 3; i++) { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = 880; o.connect(g); g.connect(A.destination);
      const t0 = A.currentTime + i * 0.45; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3); o.start(t0); o.stop(t0 + 0.32); }
    setTimeout(() => A.close(), 2000);
  } catch (e) {}
}
// pieces pressed and not baked yet go in with the timer; stopping early puts them back on the list
function putIn() { const ids = []; for (const p of L.db().presses) if (p.raw) { ids.push(p.id); delete p.raw; } st.batch = ids; if (ids.length) L.save(); }
function takeOut() { if (!(st.batch || []).length) return; for (const p of L.db().presses) if (st.batch.includes(p.id)) p.raw = true; st.batch = []; L.save(); }
function start(c) {
  putIn();
  const m = mins(c, st.mm);
  st.end = Date.now() + m * 60000; st.rang = false; st.text = `${c.name}, ${st.mm} mm thick, ${m} min${c.temp ? ' at ' + tempTxt(c) : ''}.`; keep();
  const A = window.MouldApp; let how = '';
  if (A && typeof A.bakeAlarm === 'function') { try { how = A.bakeAlarm(st.end, 'Take the clay out: ' + st.text); } catch (e) {} }
  UI.toast(how === 'close' ? `Timer set: ${m} min. The phone may ring a minute or so late.` : `Timer set: ${m} min. Your phone will ring when it's done.`);
  L.renderAll();
}
function stop(msg) {
  if (st.end > Date.now()) takeOut(); else st.batch = [];
  st.end = 0; st.rang = true; keep();
  const A = window.MouldApp; if (A && typeof A.bakeCancel === 'function') try { A.bakeCancel(); } catch (e) {}
  if (msg) UI.toast(msg); L.renderAll();
}
function add(min) {
  if (!st.end) return; st.end += min * 60000; keep();
  const A = window.MouldApp; if (A && typeof A.bakeAlarm === 'function') try { A.bakeAlarm(st.end, 'Take the clay out: ' + st.text); } catch (e) {}
  render();
}
function onTick() {
  const left = st.end - Date.now(), el = $('#bakeLeft');
  if (st.end && left <= 0 && !st.rang) { st.rang = true; st.batch = []; keep(); beep(); UI.toast('Bake done. Take the clay out.'); L.renderAll(); return; }
  document.querySelectorAll('.bakeleft').forEach(e => { e.textContent = fmt(left); });
  if (el) el.textContent = st.end && left > 0 ? fmt(left) : 'Done';
}

function editor(c) {
  const name = h('input', { value: c.name, placeholder: 'Clay name' });
  const temp = h('input', { type: 'number', inputMode: 'decimal', value: c.temp || '', placeholder: 'e.g. 275' });
  const m6 = h('input', { type: 'number', inputMode: 'decimal', step: '0.5', value: c.min6 || '', placeholder: '0 = no timer' });
  const dens = h('input', { type: 'number', inputMode: 'decimal', step: '0.01', value: c.dens, placeholder: 'g per cm³' });
  let unit = c.unit || 'F';
  const uc = h('div', { class: 'chips' }, ['F', 'C'].map(u => { const b = chip('°' + u, () => { unit = u; uc.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); }, u === unit ? 'on' : ''); return b; }));
  return h('div', { class: 'ed' }, field('Name', name),
    h('div', { class: 'two' }, field('Oven temp', temp), field('Unit', uc)),
    h('div', { class: 'two' }, field('Minutes per 6 mm', m6), field('Density (g/cm³)', dens)),
    h('div', { class: 'btns' },
      chip('Save', () => {
        const n = name.value.trim(); if (!n) { UI.toast('Give the clay a name'); name.focus(); return; }
        if (clays().some(x => x !== c && x.name.toLowerCase() === n.toLowerCase())) { UI.toast('There is already a clay with that name'); return; }
        const old = c.name;
        Object.assign(c, { name: n, temp: num(temp.value, 0), unit, min6: Math.max(0, num(m6.value, 0)), dens: Math.max(0.1, num(dens.value, 1.35)) });
        if (!c.id) { c.id = uid(); clays().push(c); }
        if (st.clay === old) { st.clay = n; keep(); }
        if (UI.renameClay) UI.renameClay(old, n);
        editing = null; L.save(); L.renderAll(); UI.toast('Saved ' + n);
      }, 'on'),
      chip('Cancel', () => { editing = null; render(); }),
      c.id && clays().length > 1 ? twoTap('Delete', () => {
        L.db().clays = clays().filter(x => x !== c); editing = null; L.save(); L.renderAll(); UI.toast('Deleted ' + c.name);
      }) : null));
}

function render() {
  const host = $('#makeBake'); if (!host) return;
  const list = clays(), timed = list.filter(c => c.min6 > 0);
  let c = timed.find(x => x.name === st.clay) || timed[0];
  host.replaceChildren(h('h2', {}, 'Bake timer'));
  if (st.end && Date.now() < st.end) {
    host.append(h('div', { class: 'big3', style: 'grid-template-columns:1fr' }, h('div', {}, h('b', { id: 'bakeLeft', style: 'font-size:2.2rem' }, fmt(st.end - Date.now())), h('span', {}, st.text))),
      h('div', { class: 'btns', style: 'margin-top:10px' }, chip('+1 min', () => add(1)), chip('+5 min', () => add(5)), twoTap('Stop timer', () => stop('Timer stopped'))));
  } else if (!timed.length) {
    host.append(hint('No clay has a bake time yet. Add minutes per 6 mm to a clay below.'));
  } else {
    if (st.end && st.rang && Date.now() - st.end < 30 * 60000) host.append(h('p', { class: 'hint', style: 'color:var(--ink)' }, 'Done: ' + st.text));
    const ch = h('div', { class: 'chips' }, timed.map(x => chip(x.name, () => { st.clay = x.name; keep(); render(); }, x === c ? 'on' : '')));
    const mm = h('input', { type: 'number', inputMode: 'decimal', step: '0.5', min: '1', value: st.mm });
    const line = h('p', { class: 'hint', style: 'color:var(--ink);font-size:1rem' });
    const upd = () => { st.mm = Math.max(1, num(mm.value, 7)); keep(); line.textContent = `Bake${c.temp ? ' at ' + tempTxt(c) : ''} for ${mins(c, st.mm)} min (${c.min6} min per 6 mm).`; };
    mm.oninput = upd; upd();
    host.append(ch, h('div', { class: 'ed' }, field('Thickness (mm)', mm)), line,
      h('div', { class: 'btns' }, chip('Start timer', () => start(c), 'on')));
  }
  // clay types
  host.append(h('div', { class: 'lbl', style: 'margin-top:14px' }, 'Clay types'),
    hint('Temp and minutes per 6 mm set the timer. Density sets the clay weight on Design.'));
  for (const x of list) {
    if (editing === x) { host.append(editor(x)); continue; }
    host.append(h('div', { class: 'item' }, h('div', { class: 'head' },
      h('div', { class: 't' }, h('div', {}, x.name), h('small', {}, [x.min6 > 0 ? `${tempTxt(x) || 'no temp'}, ${x.min6} min per 6 mm` : 'no timer', `${x.dens} g/cm³`].join(' · '))),
      chip('Change', () => { editing = x; render(); }))));
  }
  if (editing && !editing.id) host.append(editor(editing));
  else host.append(h('div', { class: 'btns', style: 'margin-top:8px' }, chip('Add clay', () => { editing = { name: '', temp: 275, unit: 'F', min6: 15, dens: 1.35 }; render(); })));
  clearInterval(tick); if (st.end && Date.now() < st.end) tick = setInterval(onTick, 1000);
}
// catch the end when the app comes back to the front
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (st.end && !st.rang && Date.now() >= st.end) onTick(); else if (st.end) render(); } });

const clayNow = () => { const T = clays().filter(c => c.min6 > 0); return T.find(x => x.name === st.clay) || T[0] || null; };
window.MouldBake = { clays, render, start, stop, fmt, clay: clayNow, left: () => Math.max(0, st.end - Date.now()),
  about: () => { const c = clayNow(); return c ? { c, min: mins(c, st.mm), mm: st.mm, temp: tempTxt(c) } : null; } };
L.hooks.push(render, () => UI.clayUI && UI.clayUI());
render(); if (UI.clayUI) UI.clayUI();
if (st.end && !st.rang && Date.now() >= st.end) onTick();
})();
