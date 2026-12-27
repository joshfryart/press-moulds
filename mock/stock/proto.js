(function () {
const L = window.MouldLib, { h, chip, stepper } = L.kit, PIC = window.MouldPic.el, LOW = 2, $ = s => document.querySelector(s);
const pic = m => h('span', { class: 'shot' }, PIC(m, 200)), by = (a, z) => a.name.localeCompare(z.name), sum = l => l.reduce((a, m) => a + m.stock, 0);
const made = m => m.inserts > 0 || m.stock > 0, st = m => m.stock > LOW ? '' : m.stock ? 'low' : 'out';
const parts = () => { const M = L.db().moulds.slice().sort(by); return { low: M.filter(m => m.stock && m.stock <= LOW).sort((a, z) => a.stock - z.stock), ok: M.filter(m => m.stock > LOW), out: M.filter(m => !m.stock && made(m)), none: M.filter(m => !made(m)) }; };
const tile = (m, fn, x) => h('button', { class: 'wt ' + st(m) + (x && x.chg ? ' chg' : ''), onclick: fn, 'aria-label': `${m.name}, ${m.stock} in stock` }, pic(m), h('em', {}, m.stock), x && x.minus ? h('span', { class: 'minus' }, '−') : null, h('i', {}, m.name));
const small = l => l.filter((m, i) => i < 3).map(pic);
const fold = (l, t, sub) => h('button', { class: 'fold' }, h('span', { class: 'mini' }, small(l)), h('span', { class: 't' }, t, h('small', {}, sub)), chip('Show', () => {}));
function sheet(m, list) {
  const i = list.indexOf(m), go = d => sheet(list[(i + d + list.length) % list.length], list), set = k => v => { m[k] = v; };
  window.MouldSheet.open(m.name, h('div', { class: 'shtop' }, h('span', { class: 'shot s96' }, PIC(m, 240)), h('div', {}, h('h2', {}, m.name), h('small', {}, m.group + ' · sold 3'))),
    h('div', { class: 'kv' }, h('span', {}, 'Pieces in stock'), stepper(() => m.stock, set('stock'))), h('div', { class: 'kv' }, h('span', {}, 'Printed moulds'), stepper(() => m.inserts, set('inserts'))),
    h('div', { class: 'acts', style: 'grid-template-columns:repeat(4,1fr)' }, ...[['Print', 'printer'], ['Press', 'press'], ['Card', 'card'], ['Sell', 'shop']].map(([t, ic]) => { const b = h('button', { class: 'act' }); b.innerHTML = `<svg class="ic"><use href="#i-${ic}"/></svg>${t}`; return b; })),
    h('div', { class: 'pn' }, chip('Last', () => go(-1)), h('span', {}, `${i + 1} of ${list.length}`), chip('Next', () => go(1))));
}
const counts = (p, on) => h('div', { class: 'sc' }, [['Pieces', sum(p.low) + sum(p.ok), 'all'], ['Low', p.low.length, 'low'], ['Plenty', p.ok.length, 'ok'], ['Out', p.out.length, 'out']].map(([t, n, k]) => h('button', { class: (k === on ? 'on ' : '') + (k === 'low' ? 'lo' : '') }, h('b', {}, n), t)));
const draw = {
  wall(host, o) {
    const p = parts(), all = [...p.low, ...p.ok], c = !!o.count, chg = o.chg || (o.chg = new Set()), hit = m => c ? () => { m.stock++; chg.add(m); proto('wall', o); } : () => sheet(m, all), T = l => h('div', { class: 'wall' }, l.map(m => tile(m, hit(m), { minus: c, chg: chg.has(m) })));
    if (c) { const a = o.order || (o.order = [...all, ...p.out]); host.append(h('div', { class: 'cbar' }, h('span', {}, 'Tap a piece to add one'), chip('Done', () => {})), T(a)); return; }
    host.append(counts(p, 'all'), h('div', { class: 'wh' }, h('span', {}, 'Low ', h('small', {}, '1 or 2 left')), chip('Count', () => {})), T(p.low), h('div', { class: 'wh' }, h('span', {}, 'Plenty')), T(p.ok), fold(p.out, `${p.out.length} out of stock`, 'Mould is printed, press more'), fold(p.none, `${p.none.length} not made yet`, 'No printed mould, no pieces'));
  },
  shelf(host) {
    const p = parts(), M = L.db().moulds; host.append(counts(p, 'all'));
    for (const g of [...new Set(M.map(m => m.group))].sort((a, z) => sum(M.filter(m => m.group === z)) - sum(M.filter(m => m.group === a)))) {
      const l = M.filter(m => m.group === g && made(m)).sort((a, z) => z.stock - a.stock || by(a, z)), lo = l.filter(m => m.stock && m.stock <= LOW).length; if (!l.length) continue;
      host.append(h('div', { class: 'shelf' }, h('div', { class: 'wh' }, h('span', {}, g), h('small', {}, `${sum(l)} pieces` + (lo ? `, ${lo} low` : ''))), h('div', { class: 'srow' }, l.map(m => tile(m, () => sheet(m, l))))));
    }
  },
  drawer(host, o) {
    const p = parts(), M = L.db().moulds, gs = [...new Set(M.map(m => m.group))].map(g => [g, M.filter(m => m.group === g && made(m)).sort((a, z) => z.stock - a.stock || by(a, z))]).filter(x => x[1].length);
    if (o.g) { const l = gs.find(x => x[0] === o.g)[1]; host.append(h('div', { class: 'wh' }, h('span', {}, chip('Back', () => {}), '  ' + o.g), h('small', {}, `${sum(l)} pieces`)), h('div', { class: 'dg' }, l.map(m => { const t = tile(m, () => sheet(m, l)); return h('div', {}, t, h('div', { class: 'pm' }, h('button', {}, '−'), h('button', {}, '+'))); }))); return; }
    const d = (name, l, sub) => h('button', { class: 'drawer', onclick: () => proto('drawer', { g: name }) }, h('div', { class: 'four' }, l.slice(0, 4).map(pic)), h('b', {}, name), h('small', {}, sub));
    host.append(counts(p, 'all'), h('div', { class: 'drawers' }, gs.map(([g, l]) => { const lo = l.filter(m => m.stock && m.stock <= LOW).length; return d(g, l, [`${sum(l)} pieces`, lo ? h('u', {}, ` · ${lo} low`) : '']); })));
  },
  parts(host) { host.append(h('div', { class: 'wh' }, h('span', {}, 'Press parts')), h('div', { class: 'parts' }, L.db().parts.map(x => h('div', { class: 'part' }, h('b', { class: 'n' }, x.name), stepper(() => x.qty, v => { x.qty = v; }))))); },
};
window.proto = (mode, o = {}) => { const host = $('#shopStock'); host.classList.add('pro'); host.replaceChildren(); draw[mode](host, o); };
window.protoLow = () => { const p = parts(), l = [...p.out, ...p.low], card = $('#shopMoney'), lbl = [...card.querySelectorAll('.lbl')].find(e => /Running low/.test(e.textContent)); if (!lbl) return; while (lbl.nextSibling) lbl.nextSibling.remove();
  lbl.id = 'lowStrip'; lbl.textContent = `Running low: ${l.length}`; const r = h('div', { class: 'srow' }, l.map(m => tile(m, () => sheet(m, l)))); lbl.after(r); };
})();
