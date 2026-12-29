/* Pendant display cards: one print-ready PDF page per mould, its name (bold, underlined) and its card formula (italic)
   at the top, the JoshFry.art mark at the bottom. Matches the Vistaprint files from Dec 2026:
   jewelry tag 2.75 x 3.76 in (folds; bottom half printed upside down) and flat 3 x 4.5 in. Pages are 300 dpi with bleed.
   Formula text: ^{...} or ^x raises, _{...} or _x lowers. */
(function () {
'use strict';
const UI = window.MouldUI, LIB = window.MouldLib;
const $ = s => document.querySelector(s);
const COL = { bg: '#D8BB92', name: '#2A2622', formula: '#3E3832', brand: '#2A2A2A', small: '#5E5850' };
// Positions in px at 300 dpi, measured from the approved files. footer: logo top, brand baseline, two small-line baselines.
const FORMATS = {
  tag: { label: 'Jewelry tag 2.75 × 3.76 (folds)', file: 'jewelry-tag-2.75x3.76', W: 911, H: 1214, fold: true,
    nameBase: 242, underY: 251, formBase: 306, foot: { logo: 230, brand: 437, l1: 486, l2: 519 } },
  flat: { label: 'Flat 3 × 4.5', file: 'flat-3x4.5', W: 987, H: 1437, fold: false,
    nameBase: 232, underY: 241, formBase: 296, foot: { logo: 1041, brand: 1246, l1: 1293, l2: 1326 } },
  // Home print: kraft cardstock 6.5 x 4.5 in, fed landscape, three 2.17 x 4.5 in cards side by side, cut by hand.
  // No background (the paper is the colour), dark ink only, text kept well inside each card and the printer's edge.
  sheet: { label: 'Kraft sheet, 3 per 6.5 × 4.5', file: 'kraft-3-per-sheet-6.5x4.5', W: 650, H: 1350, per: 3, pad: 60, kraft: true,
    nameBase: 250, underY: 259, formBase: 316, foot: { logo: 975, brand: 1175, l1: 1219, l2: 1251 } },
};
// Phone printing can't pick a 6.5 x 4.5 page, so the same sheet goes on a 5 x 7 in page (a size phones list).
// The 4.5 x 6.5 card stock goes into the manual feed slot short edge first: the slot centres it side to side and
// printing starts at the leading edge, so the sheet sits turned upright, centred across, at the top of the page.
FORMATS.sheet57 = Object.assign({}, FORMATS.sheet, { label: 'Kraft sheet on 5 × 7 page (phone)', file: 'kraft-3-per-sheet-on-5x7-page', on57: true });
const P57 = { W: 1500, H: 2100, x: 75, y: 0 };   // 5 x 7 in at 300 dpi; the 4.5 x 6.5 stock = 1350 x 1950 px at (75, 0)
function onPage57(octx, src) {
  octx.fillStyle = '#FFFFFF'; octx.fillRect(0, 0, P57.W, P57.H);
  octx.save(); octx.translate(P57.x + src.height, P57.y); octx.rotate(Math.PI / 2); octx.drawImage(src, 0, 0); octx.restore();
}
// plain-paper test page: a box 3 mm inside the 4.5 x 6.5 edge and an arrow for the end that feeds first
function testPage57(octx) {
  octx.fillStyle = '#FFFFFF'; octx.fillRect(0, 0, P57.W, P57.H);
  const i = 35, w = 1350, hh = 1950;
  octx.strokeStyle = '#555'; octx.lineWidth = 3; octx.strokeRect(P57.x + i, P57.y + i, w - 2 * i, hh - 2 * i);
  octx.fillStyle = '#222'; octx.textAlign = 'center'; octx.font = font('bold', 60);
  octx.fillText('↑ This end in first', P57.x + w / 2, P57.y + 200);
  octx.font = font('reg', 44);
  ['Test on plain paper cut to 4.5 × 6.5 in.', 'The box should sit 3 mm in from every edge.', 'Even gaps all round = the cards will line up.']
    .forEach((t, k) => octx.fillText(t, P57.x + w / 2, P57.y + 900 + k * 70));
}
const INK = { name: '#141210', formula: '#1E1B18', brand: '#141210', small: '#2A2622' };
const SIZE = { name: 43, formula: 34, brand: 58, small: 25, logoW: 118, bleed: 43, side: 70 };
const FONT = { bold: '700 %px CardInter', reg: '400 %px CardInter', math: '%px CardStix' };
const font = (k, px) => FONT[k].replace('%', px.toFixed(1));

let fmt = localStorage.getItem('mould.cardfmt') || 'tag';
if (!FORMATS[fmt]) fmt = 'tag';
const picked = new Set();
let logo = null;
const ready = (async () => {
  logo = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = window.CARD_LOGO; });
  await Promise.all([font('bold', 40), font('reg', 20), font('math', 30)].map(f => document.fonts.load(f, 'Aa⌊πσ')));
})();

// ---------- text helpers
function spaced(ctx, text, ls) {           // width with letter spacing (em fraction of current font size)
  const px = parseFloat(ctx.font.match(/([\d.]+)px/)[1]);
  return ctx.measureText(text).width + ls * px * Math.max(0, [...text].length - 1);
}
function drawSpaced(ctx, text, cx, y, ls) {
  const px = parseFloat(ctx.font.match(/([\d.]+)px/)[1]);
  let x = cx - spaced(ctx, text, ls) / 2;
  for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + ls * px; }
}
function parseFormula(s) {                 // -> [{t, lvl}] with lvl 0 normal, 1 raised, -1 lowered
  const out = []; let i = 0, buf = '';
  const flush = () => { if (buf) out.push({ t: buf, lvl: 0 }); buf = ''; };
  while (i < s.length) {
    const c = s[i];
    if ((c === '^' || c === '_') && i + 1 < s.length) {
      flush(); const lvl = c === '^' ? 1 : -1;
      if (s[i + 1] === '{') { const j = s.indexOf('}', i + 2); const end = j < 0 ? s.length : j; out.push({ t: s.slice(i + 2, end), lvl }); i = end + 1; }
      else { const ch = [...s.slice(i + 1)][0]; out.push({ t: ch, lvl }); i += 1 + ch.length; }
    } else { buf += c; i++; }
  }
  flush(); return out;
}
function formulaRuns(ctx, parts, px) {
  return parts.map(p => { const sz = p.lvl ? px * 0.66 : px; ctx.font = font('math', sz); return Object.assign({ sz, w: ctx.measureText(p.t).width }, p); });
}
const runsW = runs => runs.reduce((a, r) => a + r.w, 0);
// Layered designs: formulaOf joins the parts with '  &  '. Each part gets its own line, all at one size so they match.
// A part too long for its line at 26 px is split at the space nearest its middle (the second half is the same part).
// bottom = the lowest baseline allowed (above the logo, or above the fold on the tag): shrink until it all fits.
function drawFormula(ctx, text, cx, base, maxW, bottom) {
  const MINW = 26, GAP = 0.5, LH = 1.35;
  const lines = [];
  String(text).split(/\s{2}&\s{2}/).map(t => t.trim()).filter(Boolean).forEach((t, k) => {
    const full = runsW(formulaRuns(ctx, parseFormula(t), SIZE.formula));
    let sp = [...t.matchAll(/ /g)].map(m => m.index);
    // break between whole pieces when it can: ') (' first, then before '=' or '(', then any space
    for (const ok of [i => t[i - 1] === ')' && t[i + 1] === '(', i => t[i + 1] === '=' || t[i + 1] === '(']) { const g = sp.filter(ok); if (g.length) { sp = g; break; } }
    if (full * MINW / SIZE.formula > maxW && sp.length) {
      const m = sp.reduce((a, i) => Math.abs(i - t.length / 2) < Math.abs(a - t.length / 2) ? i : a);
      lines.push({ t: t.slice(0, m), first: k > 0 }, { t: t.slice(m + 1), first: false });
    } else lines.push({ t, first: k > 0 });
  });
  if (!lines.length) return;
  let px = SIZE.formula;
  for (const l of lines) { const w = runsW(formulaRuns(ctx, parseFormula(l.t), SIZE.formula)); if (w > maxW) px = Math.min(px, SIZE.formula * maxW / w); }
  const height = p => lines.reduce((h, l, i) => h + (i ? p * LH + (l.first ? p * GAP : 0) : 0), 0);
  if (bottom && base + height(px) > bottom) px *= (bottom - base) / height(px);
  let y = base;
  lines.forEach((l, i) => {
    if (i) y += px * LH + (l.first ? px * GAP : 0);
    const runs = formulaRuns(ctx, parseFormula(l.t), px); let x = cx - runsW(runs) / 2;
    for (const r of runs) { ctx.font = font('math', r.sz); ctx.fillText(r.t, x, y + (r.lvl > 0 ? -0.48 : r.lvl < 0 ? 0.2 : 0) * px); x += r.w; }
  });
}

// ---------- one card
function drawCard(ctx, f, name, formula, credit) {
  const { W, H } = f, cx = W / 2, maxW = W - 2 * (f.pad != null ? f.pad : SIZE.bleed + SIZE.side), C = f.kraft ? INK : COL;
  ctx.save(); if (!f.kraft) { ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H); }
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  // name, bold and underlined
  let px = SIZE.name; ctx.font = font('bold', px);
  let nw = ctx.measureText(name).width; if (nw > maxW) { px *= maxW / nw; ctx.font = font('bold', px); nw = ctx.measureText(name).width; }
  ctx.fillStyle = C.name; ctx.fillText(name, cx - nw / 2, f.nameBase);
  ctx.fillRect(cx - nw / 2 - 2, f.underY, nw + 4, 3);
  // formula, italic
  if (formula) { ctx.fillStyle = C.formula; drawFormula(ctx, formula, cx, f.formBase, maxW, (f.fold ? H / 2 : f.foot.logo) - 40); }
  // a map asks for its makers to be named on what is sold
  if (credit && credit.length) { ctx.fillStyle = C.formula; let y = formula ? (f.fold ? H / 2 : f.foot.logo) - 36 : f.formBase - 14; for (const t of credit) { let z = 23; ctx.font = font('reg', z); const w = ctx.measureText(t).width; if (w > maxW) { z *= maxW / w; ctx.font = font('reg', z); } ctx.fillText(t, cx - ctx.measureText(t).width / 2, y); y += 29; } }
  // footer: logo, JoshFry.art, HANDMADE IN / GRAND BAY-WESTFIELD, NB. On the tag it is turned upside down for the fold.
  if (f.fold) { ctx.translate(W, H); ctx.rotate(Math.PI); }
  const ft = f.foot;
  if (logo) ctx.drawImage(logo, cx - SIZE.logoW / 2, ft.logo, SIZE.logoW, SIZE.logoW * logo.height / logo.width);
  ctx.fillStyle = C.brand; ctx.font = font('bold', SIZE.brand); drawSpaced(ctx, 'JoshFry.art', cx, ft.brand, 0.02);
  ctx.fillStyle = C.small; ctx.font = font('reg', SIZE.small);
  drawSpaced(ctx, 'HANDMADE IN', cx, ft.l1, 0.14); drawSpaced(ctx, 'GRAND BAY-WESTFIELD, NB', cx, ft.l2, 0.14);
  ctx.restore();
}
// A whole sheet: up to `per` cards side by side, thin dotted cut lines between them. bg only for the on-screen preview.
function drawSheet(ctx, f, cards, bg) {
  const W = f.W * f.per, H = f.H;
  ctx.fillStyle = bg || '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  cards.forEach((t, i) => { ctx.save(); ctx.translate(i * f.W, 0); drawCard(ctx, f, t.name, t.formula, t.credit); ctx.restore(); });
  ctx.fillStyle = '#3A3530';
  for (let i = 1; i < f.per; i++) for (let y = 0; y < H; y += 24) ctx.fillRect(i * f.W - 1, y, 2, 12);
}
// formula from the design itself: a mix, bake or photo trace keeps an old formula in m.text, so ask the design page
const cardText = m => ({ name: m.name, formula: (window.MouldUI && window.MouldUI.formulaOf) ? window.MouldUI.formulaOf(m)
  : (m.card != null && m.card.trim()) ? m.card.trim() : (m.text || ''), credit: window.MouldMapCore ? window.MouldMapCore.credit(window.MouldMapCore.mapOf(m.state)) : [] });

// ---------- PDF: one JPEG page per card, page size = card with bleed
function pdf(jpegs, W, H) {
  const pw = (W * 72 / 300).toFixed(2), ph = (H * 72 / 300).toFixed(2), enc = new TextEncoder();
  const chunks = [], offs = []; let len = 0;
  const put = b => { if (typeof b === 'string') b = enc.encode(b); chunks.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); for (const b of [].concat(body)) put(b); put('\nendobj\n'); };
  const n = jpegs.length, kids = jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  jpegs.forEach((j, i) => {
    const p = 3 + i * 3, im = p + 1, cs = p + 2, draw = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${cs} 0 R >>`);
    obj(im, [`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>\nstream\n`, j, '\nendstream']);
    obj(cs, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  const total = 3 + n * 3, xref = len;
  put(`xref\n0 ${total}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}
async function makeTest57() {
  await ready;
  const c = Object.assign(document.createElement('canvas'), { width: P57.W, height: P57.H }); testPage57(c.getContext('2d'));
  const url = c.toDataURL('image/jpeg', 0.95), bin = atob(url.slice(url.indexOf(',') + 1));
  const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return pdf([b], P57.W, P57.H);
}
async function makeFile(moulds) {
  await ready;
  const f = FORMATS[fmt], cv = document.createElement('canvas'); cv.width = f.W * (f.per || 1); cv.height = f.H;
  const ctx = cv.getContext('2d'), jpegs = [];
  const jpeg = (c = cv) => { const url = c.toDataURL('image/jpeg', 0.95), bin = atob(url.slice(url.indexOf(',') + 1));
    const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; };
  if (f.per) {
    const out = f.on57 ? Object.assign(document.createElement('canvas'), { width: P57.W, height: P57.H }) : cv;
    for (let i = 0; i < moulds.length; i += f.per) {
      drawSheet(ctx, f, moulds.slice(i, i + f.per).map(cardText));
      if (f.on57) onPage57(out.getContext('2d'), cv);
      jpegs.push(jpeg(out));
    }
    return pdf(jpegs, out.width, out.height);
  }
  const seen = new Map();                 // the same mould twice (one card per piece) draws once
  for (const m of moulds) {
    if (seen.has(m.id)) { jpegs.push(seen.get(m.id)); continue; }
    const t = cardText(m); drawCard(ctx, f, t.name, t.formula, t.credit);
    const url = cv.toDataURL('image/jpeg', 0.95), bin = atob(url.slice(url.indexOf(',') + 1));
    const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); jpegs.push(b); seen.set(m.id, b);
  }
  return pdf(jpegs, f.W, f.H);
}

// ---------- Moulds page card
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'style') e.style.cssText = v; else if (k in e) e[k] = v; else e.setAttribute(k, v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
async function preview(cv, m) {
  await ready; const f = FORMATS[fmt]; cv.width = f.W * (f.per || 1); cv.height = f.H;
  cv.style.width = f.per ? '300px' : '150px';
  const ms = Array.isArray(m) ? m : m ? [m] : [], ts = ms.length ? ms.map(cardText) : [{ name: 'Mould name', formula: 'r = 1 + 0.2 cos 5t' }];
  if (f.per) drawSheet(cv.getContext('2d'), f, ts.slice(0, f.per), '#C8A57A');
  else drawCard(cv.getContext('2d'), f, ts[0].name, ts[0].formula, ts[0].credit);
}
// cards made count towards the pieces that need one (Bench) and the mould's own page
function made(ms) { for (const m of new Set(ms)) { window.MouldStage.addCards(m, ms.filter(x => x === m).length); } LIB.save(); LIB.renderAll(); }
async function make(list) {            // from the Bench and a mould's page: [{ m, n }] in the format last used
  const ms = list.flatMap(x => Array(x.n).fill(x.m)); if (!ms.length) return;
  const data = await makeFile(ms), f = FORMATS[fmt], one = list.length === 1;
  const nm = one ? ms[0].name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'card' : 'cards';
  const msg = UI.sendFiles([[`${nm}-${f.file}.pdf`, 'application/pdf', data]], false); made(ms); return msg;
}
function render() {
  const host = $('#libCards'); if (!host) return;
  const DB = LIB.db(), list = DB.moulds.slice().sort((a, b) => a.name.localeCompare(b.name));
  for (const id of [...picked]) if (!list.some(m => m.id === id)) picked.delete(id);
  if (!picked.size && DB.cur && list.some(m => m.id === DB.cur)) picked.add(DB.cur);
  const cv = h('canvas', { style: 'width:150px;border-radius:4px;box-shadow:0 2px 8px #0005;display:block;margin:6px auto' });
  const chosen = () => list.filter(m => picked.has(m.id));
  const btn = h('button', { class: 'big' });
  const sheets = n => FORMATS[fmt].per ? `, ${Math.ceil(n / FORMATS[fmt].per)} sheet${Math.ceil(n / FORMATS[fmt].per) === 1 ? '' : 's'}` : '';
  const label = () => { const n = chosen().length; btn.textContent = n ? `Make card file (${n} card${n === 1 ? '' : 's'}${sheets(n)}, PDF)` : 'Tick a mould first'; btn.disabled = !n; };
  btn.onclick = async () => {
    const ms = chosen(); if (!ms.length) return;
    btn.disabled = true; btn.textContent = 'Making…';
    try {
      const data = await makeFile(ms), f = FORMATS[fmt];
      const nm = ms.length === 1 ? ms[0].name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'card' : 'cards';
      const msg = UI.sendFiles([[`${nm}-${f.file}.pdf`, 'application/pdf', data]], false); UI.toast(msg || 'Saved'); made(ms); return;
    } catch (e) { UI.toast('Could not make the card: ' + e.message); }
    label();
  };
  const stockList = () => list.flatMap(m => Array(Math.max(0, m.stock | 0)).fill(m));
  const all = h('button', { class: 'big alt', style: 'margin-top:8px' });
  const allLabel = () => { const n = stockList().length; all.textContent = n ? `One card for every piece in stock (${n}${sheets(n)})` : 'No pieces in stock yet'; all.disabled = !n; };
  all.onclick = async () => {
    const ms = stockList(); if (!ms.length) return;
    all.disabled = true; all.textContent = 'Making…';
    try {
      const data = await makeFile(ms), f = FORMATS[fmt];
      const msg = UI.sendFiles([[`cards-all-stock-${f.file}.pdf`, 'application/pdf', data]], false); UI.toast(msg || 'Saved'); made(ms); return;
    } catch (e) { UI.toast('Could not make the cards: ' + e.message); }
    allLabel();
  };
  const fchips = h('div', { class: 'chips' }, Object.entries(FORMATS).map(([k, f]) => h('button', { class: 'chip' + (k === fmt ? ' on' : ''), onclick: () => { fmt = k; localStorage.setItem('mould.cardfmt', k); render(); } }, f.label)));
  const row = m => {
    const box = h('input', { type: 'checkbox', checked: picked.has(m.id), onchange: () => { box.checked ? picked.add(m.id) : picked.delete(m.id); label(); preview(cv, chosen().length ? chosen() : m); } });
    return h('label', { class: 'item', 'data-id': m.id, style: 'display:flex;gap:10px;align-items:center;padding:8px 10px' }, box,
      h('span', { style: 'flex:1;min-width:0' }, h('b', {}, m.name), h('small', { style: 'display:block;opacity:.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, cardText(m).formula || 'No formula known (traced or mixed). Set one: Edit > Card formula')));
  };
  // the group you are looking at, with ticks from other groups kept above it
  const rows = h('div', {}), pk = LIB.picker('cards', () => lay()), lay = () => {
    const mine = list.filter(pk.fits), far = list.filter(m => picked.has(m.id) && !pk.fits(m));
    rows.replaceChildren(...(far.length ? [h('div', { class: 'lbl' }, 'Ticked in other groups'), ...far.map(row), h('div', { class: 'lbl' }, 'In this group')] : []), ...(mine.length ? mine.map(row) : [h('p', { class: 'hint' }, 'No mould fits. Tap All.')]));
  };
  lay();
  host.replaceChildren(...[h('h2', {}, 'Pendant cards'),
    h('p', { class: 'hint' }, 'Print file for the card each pendant goes on: name and formula on top, JoshFry.art on the bottom. Set the card formula under Edit.'),
    fchips, FORMATS[fmt].on57 ? h('p', { class: 'hint' }, 'Printing from the phone: paper size 5 × 7 in, scale 100% (Actual size), media type Thick. Put one 4.5 × 6.5 sheet in the manual feed slot, short edge first, printing side up, guides snug. Print the test page on plain paper cut to 4.5 × 6.5 first. Cut on the dotted lines.')
      : FORMATS[fmt].per ? h('p', { class: 'hint' }, 'Kraft sheet: set the printer to a custom 6.5 × 4.5 in paper, feed it sideways, print at 100% (Actual size). Cut on the dotted lines. Three cards per sheet.') : null,
    FORMATS[fmt].on57 ? h('button', { class: 'chip', id: 'cardTest57', onclick: async () => {
      try { const msg = UI.sendFiles([['card-test-page-5x7.pdf', 'application/pdf', await makeTest57()]], false); UI.toast(msg || 'Saved'); } catch (e) { UI.toast('Could not make the test page: ' + e.message); } } }, 'Test page (plain paper)') : null,
    cv, ...(list.length ? [pk.el, rows] : [h('p', { class: 'hint' }, 'Save a mould first.')]), btn, all].filter(Boolean));
  label(); allLabel(); preview(cv, chosen());
}
function pick(id) { picked.clear(); picked.add(id); render(); const c = $('#libCards'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
window.MouldCards = { make, format: v => { if (v && FORMATS[v]) { fmt = v; localStorage.setItem('mould.cardfmt', v); render(); } return fmt; }, render, pick, makeFile, makeTest57, drawCard, FORMATS };
render();
})();
