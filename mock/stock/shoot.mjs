// Pictures of stock screen ideas, drawn over the real app page with made-up counts. Changes nothing in the app.
import { chromium } from 'playwright'; import fs from 'fs'; import { pathToFileURL } from 'url';
const [, , page, out] = process.argv, b = await chromium.launch({ channel: process.env.PW_CHANNEL, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, hasTouch: true })).newPage(), errs = [];
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
const up = () => p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && window.MouldUI.ready(), null, { timeout: 120000 });
await p.goto(pathToFileURL(page).href); await up();
const forms = fs.readFileSync('formulas.txt', 'utf8').split(/\n\s*\n/).map(x => x.trim().split('\n').map(s => s.trim())).filter(x => /^\d+\./.test(x[0]) && x[1]).map(x => ({ name: x[0].replace(/^\d+\.\s*/, ''), text: x[1], range: x[2] && x[2].startsWith('range') ? JSON.parse(x[2].slice(6)) : null }));
console.log('formulas', forms.length);
const n = await p.evaluate(forms => {
  const DB = JSON.parse(localStorage.getItem('mould.db')), base = DB.moulds[DB.moulds.length - 1], ears = window.V5B.earShapes().filter(e => !e.soon).map(e => e.name), have = new Set(DB.moulds.map(m => m.name.toLowerCase()));
  const add = (name, group, text, dom, x) => { if (have.has(name.toLowerCase())) return; have.add(name.toLowerCase()); const st = Object.assign(JSON.parse(JSON.stringify(base.state)), { text, params: {}, domain: dom || {} }, x || {}); DB.moulds.push(Object.assign({}, base, { id: 'x' + DB.moulds.length, name, group, text, state: st, notes: '' })); };
  for (const f of forms) { const k = f.range && ('t' in f.range ? 'parametric' : 'theta' in f.range ? 'polar' : 'implicit'); add(f.name, 'Patterns', f.text, k ? { [k]: k === 'polar' ? f.range.theta : f.range } : {}); }
  [['Five petal', 'r = 1 + 0.2 cos(5 theta)'], ['Clover', 'r = cos(3 theta)'], ['Sun wheel', 'r = 1 + 0.5 cos(8 theta)'], ['Slow rose', 'r = cos(7/4 theta)'], ['Garnet flower', 'r = 1 + 0.6 cos(6 theta)'], ['Aspen flower', 'r = cos(2 theta)'], ['Lark flower', 'r = cos(5 theta)'], ['Knot rose', 'r = cos(5/3 theta)']].forEach(([a, t]) => add(a, 'Flowers', t));
  const et = ['r = cos(3 theta)', 'r = 1 + 0.5 cos(8 theta)', 'sin(4 x) sin(4 y) = 0', 'r = cos(2 theta)', 'r = 1 + 0.35 cos(6 theta)', 'r = cos(5 theta)', 'sin(5 y) = 0', 'r = cos(7/4 theta)'];
  et.forEach((t, i) => add(ears[i % ears.length] + ' earring', 'Earrings', t, null, { ptype: 'ear6', ear: ears[i % ears.length] }));
  // made-up counts, the same every run
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, day = new Date().toISOString().slice(0, 10); DB.presses = []; DB.prints = []; DB.sales = [];
  DB.moulds.forEach((m, i) => { const a = r(), q = a < .2 ? 1 + Math.floor(r() * 2) : a < .45 ? 3 + Math.floor(r() * 7) : 0, was = q || a < .62; m.stock = q; m.inserts = was ? 1 + (r() < .3 ? 1 : 0) : 0; m.price = 25; m.carded = 0;
    if (was) DB.presses.push({ id: 'p' + i, date: day, mouldId: m.id, name: m.name, good: q + 3, bad: 0, note: '' }), DB.sales.push({ id: 's' + i, date: day, mouldId: m.id, name: m.name, qty: 3, price: 25, where: 'Market', note: '' }); });
  DB.groups = [...new Set(DB.moulds.map(m => m.group))]; DB.parts = [['Handle', 2], ['Post', 3], ['Bottom half (v6)', 4], ['Bottom half (Arch)', 1], ['Plunger', 2], ['Lock pin', 5]].map(([name, qty], i) => ({ id: 'q' + i, name, qty }));
  localStorage.setItem('mould.db', JSON.stringify(DB)); localStorage.setItem('mould.look', 'dark'); localStorage.setItem('mould.parts', '1');
  return { all: DB.moulds.length, inStock: DB.moulds.filter(m => m.stock).length, groups: DB.groups };
}, forms);
console.log(JSON.stringify(n)); await p.reload(); await up();
const open = async tab => { await p.click('#nav button[data-nav="shop"]'); await p.click(`[data-tabs="shop"] [data-sub="${tab}"]`); };
const drawn = () => p.waitForFunction(() => { const c = [...document.querySelectorAll('canvas.pic')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && r.left < innerWidth; }); return c.every(e => e.dataset.drawn); }, null, { timeout: 120000 }).catch(() => console.log('some pictures not drawn'));
const snap = async name => { await p.waitForTimeout(400); await drawn(); await p.waitForTimeout(300); const h = await p.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth]); console.log(name, 'height', h[0], 'width', h[1]); await p.screenshot({ path: `${out}/${name}.png` }); };
await open('stock'); await snap('0-now-stock'); await open('money'); await snap('0-now-money');
await p.addStyleTag({ path: 'proto.css' }); await p.addScriptTag({ path: 'proto.js' });
const mode = async (m, o) => { await p.evaluate(([m, o]) => { window.MouldSheet.close(); window.proto(m, o); window.scrollTo(0, 0); }, [m, o || {}]); };
await open('stock');
await mode('wall'); await snap('a1-wall'); await p.evaluate(() => scrollTo(0, 9999)); await snap('a1b-wall-bottom'); await p.evaluate(() => scrollTo(0, 0));
await p.click('#shopStock .wt >> nth=1'); await snap('a2-sheet');
await mode('wall', { count: true }); await p.click('#shopStock .wt >> nth=2'); await p.click('#shopStock .wt >> nth=2'); await snap('a3-count');
await mode('shelf'); await snap('b1-shelf'); await p.evaluate(() => { document.querySelectorAll('.srow')[1].scrollLeft = 260; }); await snap('b2-shelf-slid');
await mode('drawer'); await snap('c1-drawers'); await p.click('#shopStock .drawer >> nth=1'); await snap('c2-open');
await open('money'); await p.evaluate(() => { window.protoLow(); const l = document.querySelector('#lowStrip'); l.scrollIntoView({ block: 'center' }); }); await snap('d1-low');
await open('stock'); await mode('parts'); await snap('d2-parts');
console.log('errors', errs.slice(0, 8)); await b.close();
