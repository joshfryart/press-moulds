// Bench layout check: starts from data shaped like version 0.1.214 saved it, makes sure the update changes none of it,
// then walks print > press > bake > card > sell the way a thumb does, counting taps, and takes screenshots.
export async function flow(b, url, out, errs) {
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), dl = []; p.on('download', d => dl.push(d.suggestedFilename())); p.on('pageerror', e => errs.push('flow: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('flow: ' + m.text()); });
  const up = () => p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && window.MouldUI.ready(), null, { timeout: 120000 });
  const snap = async (n, full) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}.png`, fullPage: !!full });
    const w = await p.evaluate(() => { const on = e => e.offsetParent && e.getClientRects().length, box = [...document.querySelectorAll('#p-bench button, #p-create button, #mouldPage button, #p-shop button, #sheet button, #nav button, .appbar button, #libPlate button')].filter(on);
      return { wide: document.documentElement.scrollWidth - innerWidth, small: box.filter(e => { const r = e.getBoundingClientRect(); return r.height < 44 && !e.closest('.grip, .grip *') && !e.classList.contains('grip'); }).map(e => (e.textContent || e.id).trim().slice(0, 24) + ' ' + Math.round(e.getBoundingClientRect().height)).slice(0, 6) }; });
    if (w.wide > 0) errs.push(`flow ${n}: page is ${w.wide}px too wide`); if (w.small.length) console.log('small buttons on', n, w.small.join(' | ')); };
  const db = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('mould.db')); d.five = d.moulds.find(m => m.id === 'm0'); return d; });
  let taps = 0; const tap = async sel => { taps++; await p.locator(sel).first().click(); await p.waitForTimeout(250); };
  const count = {}, done = (job, want) => { count[job] = taps; if (taps !== want) errs.push(`flow: ${job} took ${taps} taps, not ${want}`); taps = 0; };
  const must = (ok, what) => { if (!ok) errs.push('flow: ' + what); };
  await p.goto('file:///tmp/mould-blank.html'); await p.evaluate(() => { for (const k of ['mould.seed', 'mould.seed3', 'mould.seed4']) localStorage.setItem(k, '1'); });     // smoke.mjs says why this is no init script
  await p.goto(url); await up();

  // ---- the update: every value 0.1.214 saved must still be there, unchanged
  const old = await p.evaluate(() => {
    const st = window.MouldUI.state(), day = 864e5, now = Date.now(), iso = d => new Date(now - d * day).toISOString().slice(0, 10);
    const T = ['r = 1 + 0.2 cos(5 theta)', 'r = cos(7/4 theta)', 'r = cos(3 theta)', 'r = 1 + 0.5 cos(8 theta)', 'r = cos(5/3 theta)', 'r = 1 + 0.35 cos(6 theta)'];
    const M = (i, name, group, x) => Object.assign({ id: 'm' + i, name, group, text: T[i % T.length], state: Object.assign({}, st, { text: T[i % T.length], params: {}, domain: {} }), stock: 0, inserts: 0, price: 25, notes: 'note ' + i, card: '', created: now - 60 * day, updated: now - 50 * day, ml: 1.9, clay_g: 4.2, size: [28, 32, 7], clay: 'Polymer clay' }, x);
    const db = { moulds: [M(0, 'Five petal', 'Flowers', { stock: 6, inserts: 2 }), M(1, 'Slow rose', 'Flowers', { stock: 1, inserts: 1, price: 30, colls: ['Spring'] }), M(2, 'Clover', 'Leaves', { inserts: 1 }), M(3, 'Sun wheel', 'Leaves', { inserts: 2 }), M(4, 'Knot rose', 'Flowers', { inserts: 1, price: 0 }), M(5, 'Six sided', 'Leaves')],
      groups: ['Flowers', 'Leaves'], sales: [{ id: 's1', date: iso(9), mouldId: 'm0', name: 'Five petal', qty: 2, price: 25, where: 'Ko-fi', note: 'gift' }, { id: 's2', date: iso(40), mouldId: '', name: 'Loose bead', qty: 1, price: 8, where: 'Market', note: '' }],
      parts: [{ id: 'p1', name: 'Bottom half (v6)', qty: 2 }], presses: [{ id: 'q1', date: iso(12), mouldId: 'm0', name: 'Five petal', good: 8, bad: 1, note: '', release: 'clean' }, { id: 'q2', date: iso(11), mouldId: 'm1', name: 'Slow rose', good: 1, bad: 0, note: '' }],
      prints: [{ id: 'r1', date: iso(14), kind: 'insert', mouldId: 'm0', partId: '', name: 'Five petal insert', ml: 1.9, result: 'Good', note: '' }], rollers: [], cur: 'm0', costs: { clayPrice: 4, cord: 1.5, low: 1 }, clays: [{ id: 'c1', name: 'Polymer clay', temp: 275, unit: 'F', min6: 15, dens: 1.35 }], plate: { w: 140, h: 88, gap: 1.6, v6: true } };
    const keep = { 'mould.look': 'light', 'mould.cardfmt': 'sheet', 'mould.libview': 'gallery', 'mould.lastDesign': 'shape', 'mould.bake': JSON.stringify({ clay: 'Polymer clay', mm: 7, end: 0, text: '', rang: true }) };
    for (const [k, v] of Object.entries(keep)) localStorage.setItem(k, v);
    localStorage.setItem('mould.db', JSON.stringify(db)); return { db, keep };
  });
  await p.reload(); await up(); await p.waitForTimeout(800);
  for (const n of ['create', 'library', 'shop', 'bench']) { await p.click(`#nav button[data-nav="${n}"]`); await p.waitForTimeout(300); }
  const now = await p.evaluate(ks => ({ db: JSON.parse(localStorage.getItem('mould.db')), keep: Object.fromEntries(ks.map(k => [k, localStorage.getItem(k)])) }), Object.keys(old.keep));
  const lost = []; const same = (a, z, at) => { if (a && typeof a === 'object') { if (!z || typeof z !== 'object' || (Array.isArray(a) && a.length !== z.length)) lost.push(at); else for (const k of Object.keys(a)) same(a[k], z[k], at + '.' + k); } else if (a !== z) lost.push(`${at}: ${a} became ${z}`); };
  same(old.db, now.db, 'db'); same(old.keep, now.keep, 'settings');
  console.log('update from 0.1.214:', now.db.moulds.length, 'moulds,', now.db.sales.length, 'sales,', lost.length, 'values changed'); must(!lost.length, 'update changed saved data: ' + lost.slice(0, 5).join('; '));
  const line = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#p-bench [data-stage]')].map(b => [b.dataset.stage, +b.querySelector('b').textContent])));
  const L0 = await line(); console.log('line:', JSON.stringify(L0)); must(L0.print === 0 && L0.press === 3 && L0.bake === 0 && L0.card === 7 && L0.sell === 7, 'first Bench counts wrong ' + JSON.stringify(L0));
  await snap('b1-bench-first');

  // ---- one Evolve shape to a print file
  const grown = () => p.waitForFunction(() => document.querySelectorAll('#explore .xtile').length === 9 && !document.querySelector('#explore .xtile.wait'), null, { timeout: 90000 });
  await tap('#nav [data-nav="create"]'); await snap('b2-create'); await tap('#p-create [data-door="evolve"]'); await grown();
  await tap('#explore .xcorn >> nth=1'); await snap('b3-evolve-saved'); await tap('#explore .xsaved .big');
  await p.waitForSelector('#plateSave'); const d0 = dl.length; await tap('#plateSave'); done('One Evolve shape to a print file', 5);
  await p.waitForFunction(() => /on the plate|Could not/.test((document.querySelector('#plateMsg') || {}).textContent || ''), null, { timeout: 300000 }); await p.waitForTimeout(1200);
  must(dl.slice(d0).some(n => /^plate-.*\.stl$/.test(n)), 'plate file not saved');
  await p.click('#nav [data-nav="bench"]'); const L1 = await line(); must(L1.print === 0, 'a mould on a plate is still listed to print'); await snap('b4-bench-plate-out');
  await p.click('#p-bench .plateout .chip:text-is("Not printed")'); await p.waitForTimeout(300); must((await line()).print === 1 && (await db()).prints.length === 1, 'plate dropped, but the mould did not come back');

  // ---- six on a plate
  await tap('#nav [data-nav="create"]'); await tap('#p-create [data-door="evolve"]'); await grown(); await p.click('#explore .xseg [data-m="grow"]'); await grown();
  await p.waitForTimeout(300); const free = await p.evaluate(() => [...document.querySelectorAll('#explore .xcorn')].map((b, i) => [i, b.classList.contains('on')]).filter(x => !x[1]).map(x => x[0]));
  for (const i of free.slice(0, 6)) await tap(`#explore .xcorn >> nth=${i}`);
  await tap('#explore .xsaved .big'); await p.waitForSelector('#plateSave'); await p.waitForTimeout(3200); await snap('b5-plate'); await tap('#plateSave'); done('Six Evolve shapes on one plate', 10);
  await p.waitForFunction(() => /on the plate|Could not/.test((document.querySelector('#plateMsg') || {}).textContent || ''), null, { timeout: 300000 });
  const said = await p.textContent('#plateMsg'); console.log('plate of six:', said); must(/^6 inserts/.test(said), 'plate of six: ' + said);
  await p.click('#nav [data-nav="bench"]'); await p.waitForTimeout(400); await snap('b6-bench-busy');
  await p.click('#p-bench .plateout .chip:text-is("Some failed")'); await p.locator('#sheet .kv button[aria-label="Less"]').first().click(); await snap('b7-some-failed'); await p.click('#sheet .big'); await p.waitForTimeout(400);
  { const d = await db(), six = d.moulds.filter(m => m.group === 'Evolve'); must(d.prints.filter(r => r.result === 'Good').length === 6 && d.prints.filter(r => r.result === 'Failed').length === 1 && six.filter(m => m.inserts === 1).length === 5, 'plate log wrong'); }
  await p.waitForTimeout(3000); await snap('b8-bench-next', true);

  // ---- press six, bake, cards, sale
  await tap('#p-bench .job.press .go'); await snap('b9-press-sheet'); await tap('#pressAdd'); done('Log six pressed pieces', 2);
  { const d = await db(), q = d.presses[d.presses.length - 1]; must(q.good === 6 && q.raw && d.moulds.find(m => m.id === q.mouldId).stock === 6 && (await line()).bake === 6, 'press not logged'); }
  await p.click('#p-bench .job.bake .go'); await p.waitForTimeout(1300); const left = await p.textContent('#p-bench .bakeleft'); must(/^1[78]:\d\d$/.test(left) && (await line()).bake === 0, 'bake row: ' + left); await snap('b10-bench-baking');
  await p.click('#p-bench .job.run .go'); await p.click('#p-bench .job.run .go'); await p.waitForTimeout(300); must((await line()).bake === 6, 'stopping early did not put the pieces back'); await p.click('#benchBaked'); await p.waitForTimeout(300);
  const L2 = await line(); must(L2.bake === 0 && L2.card === 13 && L2.sell === 13, 'line after baking ' + JSON.stringify(L2));
  await p.waitForTimeout(3200); await tap('#nav [data-nav="library"]'); await snap('b11-moulds'); await tap('#libList .gal button[title="Five petal"]'); await snap('b12-mould-page'); await tap('#mouldPage [data-job="card"]'); await snap('b13-card-sheet'); const d1 = dl.length; await tap('#cardMake'); done('Cards for one mould', 4);
  await p.waitForTimeout(2500); must(dl.slice(d1).some(n => /^five-petal-kraft.*\.pdf$/.test(n)) && (await db()).five.carded === 6, 'cards not made: ' + dl.slice(d1)); await snap('b14-mould-carded', true);
  for (const t of ['money', 'stock', 'history', 'edit']) { await p.click(`#mpTabs [data-sub="${t}"]`); await p.waitForTimeout(150); must(await p.locator('#mpBody').isVisible(), 'mould page row ' + t); } await p.click('#mpTabs [data-sub="history"]'); await snap('b15-mould-history', true);
  await p.click('#mouldPage [data-job="sell"]'); await snap('b16-sell-sheet'); must(await p.evaluate(() => { window.MouldBack(); return !document.querySelector('#sheet') && document.body.dataset.page === 'mpage'; }), 'Back did not close the sheet first');
  await p.evaluate(() => window.MouldBack()); must(await p.evaluate(() => document.body.dataset.page) === 'library', 'Back from a mould');
  await tap('#nav [data-nav="shop"]'); await tap('.stile[aria-label^="Five petal"]'); await snap('b17-sell'); await tap('#shopMarket .till .big'); done('Record a sale', 3);
  { const d = await db(), v = d.sales[d.sales.length - 1]; must(d.sales.length === 3 && v.price === 25 && v.where === 'Market' && d.five.stock === 5 && d.five.carded === 5, 'sale not recorded'); }
  await p.click('#shopMarket .chip:text-is("Undo last sale")'); await p.waitForTimeout(300); { const d = await db(); must(d.sales.length === 2 && d.five.stock === 6 && d.five.carded === 6, 'undo did not put it back'); }
  await tap('#nav [data-nav="create"]'); await tap('#createLast .go'); done('Back to the last shape', 2); must(await p.evaluate(() => document.body.dataset.area) === 'design', 'Carry on did not open the design');
  await p.click('#nav [data-nav="create"]'); await p.click('#p-create [data-door="mould"]'); await p.waitForTimeout(3000); await snap('b18-pick'); await p.locator('#libList .gal button[title="Clover"]').click(); await p.waitForTimeout(800); must(await p.evaluate(() => document.body.dataset.page) === 'design' && await p.inputValue('#dname') === 'Clover', 'From a mould did not open it');

  // ---- Type and Group rows on Print, Press and Cards: they only narrow the list, picks and ticks stay
  await p.evaluate(() => { const L = window.MouldLib, m = L.db().moulds.find(x => x.id === 'm3'); m.state = Object.assign({}, m.state, { ptype: 'ear6' }); L.save(); localStorage.setItem('mould.pick', '{}'); L.renderAll(); });
  const at = async s => { await p.evaluate(x => { window.MouldNav.reveal(x); window.scrollTo(0, 0); }, s); await p.waitForTimeout(300); };
  const pk = (host, t) => p.locator(`${host} .pk .chip`).filter({ hasText: new RegExp('^' + t + '\\d*$') }).first().click(), names = s => p.locator(s).allTextContents();
  const has = (l, n) => l.some(x => x.includes(n)), top = s => p.evaluate(x => { document.querySelector(x).scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }, s);
  await at('#libPlate'); if (!await p.locator('#plateAdd').evaluate(e => e.open)) await p.click('#plateAdd summary');
  await p.waitForSelector('#plateAdd .pk'); await top('#plateAdd'); await snap('b24-pick-print-all');
  { const l0 = await names('#plateAdd .prow .t'); await pk('#plateAdd', 'Leaves'); const l = await names('#plateAdd .prow .t'); must(l.length && l.length < l0.length && has(l, 'Clover') && !has(l, 'Slow rose'), 'Print: Leaves shows ' + l.join(', ')); }
  await p.locator('#plateAdd .prow').filter({ hasText: 'Clover' }).locator('button[aria-label="More"]').click(); await p.waitForTimeout(300); await pk('#plateAdd', 'Flowers'); await top('#libPlate'); await snap('b25-pick-print-group');
  const whole = async (host, at) => must(await p.evaluate(s => { const r = document.querySelectorAll(s + ' .pkr .chips')[1], a = r.querySelector('.on').getBoundingClientRect(), b = r.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; }, host), at + ': the chosen group is cut off');
  await whole('#plateAdd', 'Print');
  must(await p.evaluate(() => JSON.parse(localStorage.getItem('mould.pick')).m2) === 1 && has(await names('#libPlate > .prow .t'), 'Clover'), 'Print: changing group lost a pick');
  await pk('#plateAdd', '# Spring'); { const l = await names('#plateAdd .prow .t'); must(l.length === 1 && has(l, 'Slow rose'), 'Print: collection shows ' + l.join(', ')); }
  await pk('#plateAdd', 'All'); await p.locator('#plateAdd .pkr').nth(1).locator('.chip').first().click(); await pk('#plateAdd', 'Earrings'); { const l = await names('#plateAdd .prow .t'); must(l.length === 1 && has(l, 'Sun wheel'), 'Print: Earrings shows ' + l.join(', ')); }
  await top('#plateAdd'); await snap('b26-pick-print-earrings');
  await at('#makePress'); must((await names('#makePress select option')).length > 6, 'Press: Print choice leaked over'); await pk('#makePress', 'Leaves'); await whole('#makePress', 'Press'); await top('#makePress'); await snap('b27-pick-press');
  { const l = await names('#makePress select option'); must(l.length === 3 && !has(l, 'rose') && ['m2', 'm3', 'm5'].includes(await p.locator('#makePress select').inputValue()), 'Press: Leaves shows ' + l.join(', ')); }
  await at('#libCards'); await p.evaluate(() => window.MouldCards.pick('m0')); await pk('#libCards', 'Leaves'); await p.locator('#libCards .item[data-id="m2"] input').check(); await pk('#libCards', 'Flowers');
  must(await p.locator('#libCards .item[data-id="m2"] input').isChecked() && await p.locator('#libCards .item[data-id="m0"] input').isChecked() && /2 cards/.test(await p.locator('#libCards button.big').first().textContent()), 'Cards: changing group lost a tick');
  must(await p.locator('#libCards .item[data-id="m5"]').count() === 0, 'Cards: Flowers still shows a leaf'); await whole('#libCards', 'Cards'); await top('#libCards'); await snap('b28-pick-cards', true);
  must(await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('mould.pickers')); return o.print.type === 'earring' && o.press.grp === 'Leaves' && o.cards.grp === 'Flowers'; }), 'picker choice not remembered');
  await p.setViewportSize({ width: 360, height: 700 }); await at('#libPlate'); await top('#plateAdd'); await snap('b29-pick-small'); await p.setViewportSize({ width: 412, height: 900 });
  await p.evaluate(() => { localStorage.setItem('mould.look', 'dark'); window.MouldLook(); });
  await p.waitForTimeout(3000); await p.click('#nav [data-nav="bench"]'); await snap('b19-dark-bench'); await p.click('#nav [data-nav="create"]'); await snap('b20-dark-create'); await p.click('#nav [data-nav="library"]'); await p.locator('#libList .gal button[title="Slow rose"]').click(); await snap('b21-dark-mould');
  await p.setViewportSize({ width: 360, height: 700 }); await snap('b22-small-mould'); await p.click('#mpBack'); await p.click('#nav [data-nav="bench"]'); await snap('b23-small-bench');
  must(await p.evaluate(() => { window.MouldNav.page('make'); return !/nullnull/.test(document.body.innerText + document.querySelector('#libCards').textContent); }), 'null shows on the cards page');
  console.log('taps:', JSON.stringify(count));
  await ctx.close(); await stock(b, url, out, errs);
}

// Sell > Stock with a full set of moulds: the wall, one mould's sheet, counting, the low strip in Money, press parts. Counts here are made up.
export async function stock(b, url, out, errs) {
  const p = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, hasTouch: true })).newPage(), must = (ok, what) => { if (!ok) errs.push('stock: ' + what); };
  p.on('pageerror', e => errs.push('stock: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('stock: ' + m.text()); });
  const up = () => p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && window.MouldUI.ready(), null, { timeout: 120000 });
  const drawn = () => p.waitForFunction(() => [...document.querySelectorAll('canvas.pic')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0; }).every(e => e.dataset.drawn), null, { timeout: 90000 }).catch(() => errs.push('stock: some pictures did not draw'));
  const snap = async n => { await p.waitForTimeout(500); await drawn(); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${n}.png` });
    const w = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight, small: [...document.querySelectorAll('#shopStock button, #shopParts button, #sheet button:not(.grip)')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.textContent.trim().slice(0, 20)).slice(0, 5) }));
    console.log(n, JSON.stringify(w)); must(w.wide <= 0, `${n} is ${w.wide}px too wide`); must(!w.small.length, `${n}: small buttons ${w.small}`); };
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('mould.db'))), nums = () => p.$$eval('#shopStock .kcount b', l => l.map(e => +e.textContent)), open = async t => { await p.click('#nav button[data-nav="shop"]'); await p.click(`[data-tabs="shop"] [data-sub="${t}"]`); await p.waitForTimeout(300); };
  await p.goto(url); await up(); await open('stock'); must(await p.locator('#shopStock .kfold').count() === 1 && /Nothing in stock yet/.test(await p.textContent('#shopStock')), 'empty stock page'); await snap('s0-empty');
  const want = await p.evaluate(() => {
    const DB = JSON.parse(localStorage.getItem('mould.db')), day = new Date().toISOString().slice(0, 10); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    const base = DB.moulds[DB.moulds.length - 1]; for (let i = 0; i < 46; i++) { const k = 2 + i % 12, text = [`r = 1 + 0.${2 + i % 5} cos(${k} theta)`, `r = cos(${k}/${1 + i % 3 * 2} theta)`, `sin(${k} x) + sin(${2 + i % 7} y) = 0`][i % 3]; DB.moulds.push(Object.assign({}, base, { id: 'x' + i, name: 'Test ' + (i + 1), group: 'Tests', text, state: Object.assign({}, base.state, { text, params: {}, domain: {} }) })); }
    DB.moulds.forEach((m, i) => { const a = r(), q = a < .2 ? 1 + Math.floor(r() * 2) : a < .45 ? 3 + Math.floor(r() * 7) : 0, was = q || a < .62; m.stock = q; m.inserts = was ? 1 + (r() < .3 ? 1 : 0) : 0; m.price = 25; const n = 1 + Math.floor(r() * 4);
      if (was) { DB.presses.push({ id: 'p' + i, date: day, mouldId: m.id, name: m.name, good: q + n, bad: i % 9 ? 0 : 1, note: '' }); DB.sales.push({ id: 's' + i, date: day, mouldId: m.id, name: m.name, qty: n, price: 25, where: 'Market', note: '' }); } });
    DB.parts = [['Handle', 2], ['Post', 3], ['Bottom half (v6)', 4], ['Bottom half (Arch earring)', 1], ['Plunger', 2], ['Lock pin', 5]].map(([name, qty], i) => ({ id: 'q' + i, name, qty }));
    localStorage.setItem('mould.db', JSON.stringify(DB)); localStorage.setItem('mould.look', 'dark'); const M = DB.moulds; return [M.reduce((a, m) => a + m.stock, 0), M.filter(m => m.stock && m.stock < 3).length, M.filter(m => m.stock > 2).length, M.filter(m => !m.stock && m.inserts).length, M.length];
  });
  await p.reload(); await up(); await open('stock'); console.log('stock seeded:', JSON.stringify(want));
  must(JSON.stringify(await nums()) === JSON.stringify(want.slice(0, 4)), 'counts bar shows ' + await nums()); must(await p.locator('#shopStock .kt').count() === want[1] + want[2], 'wall is missing pieces'); await snap('s1-wall');
  await p.evaluate(() => scrollTo(0, 99999)); await snap('s2-wall-bottom'); await p.evaluate(() => scrollTo(0, 0));
  // one mould: more pieces, one printed mould less, on to the next, wall and totals follow
  const t = p.locator('#shopStock .kt').nth(1), id = await t.getAttribute('data-id'), was = (await db()).moulds.find(m => m.id === id); await t.click(); await snap('s3-sheet');
  const plus = p.locator('#sheet button[aria-label="More"]'); for (let i = 0; i < 3; i++) await plus.first().click(); await p.locator('#sheet button[aria-label="Less"]').nth(1).click();
  { const m = (await db()).moulds.find(m => m.id === id); must(m.stock === was.stock + 3 && m.inserts === was.inserts - 1, 'sheet did not save the counts'); }
  const n1 = await p.textContent('#sheet h2'); await p.click('#sheet .chip:text-is("Next")'); must(await p.textContent('#sheet h2') !== n1 && /^3 of/.test(await p.textContent('#sheet .kpn span')), 'Next did not move on');
  await p.locator('#sheet .grip').click(); await p.waitForTimeout(600); must((await nums())[0] === want[0] + 3 && (await nums())[1] === want[1] - 1, 'wall did not follow the sheet');
  // counting
  await p.click('#countGo'); const first = p.locator('#shopStock .kt').nth(2), id2 = await first.getAttribute('data-id'), s2 = (await db()).moulds.find(m => m.id === id2).stock;
  for (let i = 0; i < 4; i++) { await first.locator('.kadd').click(); await p.waitForTimeout(i === 1 ? 600 : 30); } await first.locator('.kless').click(); await p.waitForTimeout(600);
  must((await db()).moulds.find(m => m.id === id2).stock === s2 + 3 && await p.locator('#shopStock .kt').nth(2).getAttribute('data-id') === id2, 'counting lost a tap or moved a tile'); await snap('s4-count');
  await p.evaluate(() => scrollTo(0, 500)); await snap('s5-count-scrolled'); must(await p.evaluate(() => { const r = document.querySelector('#countDone').getBoundingClientRect(); return r.top >= 0 && r.bottom < 200; }), 'Done scrolled away while counting'); await p.click('#countDone'); await p.waitForTimeout(300); must((await nums())[0] === want[0] + 6, 'count total wrong');
  await p.click('#countGo'); await p.click('#nav button[data-nav="bench"]'); await open('stock'); must(await p.locator('#countGo').count() === 1, 'leaving the page did not end the count');
  await p.click('#shopStock .kcount button >> nth=3'); must(await p.locator('#shopStock .kt').count() === want[3], 'Out filter wrong'); await snap('s6-out'); await p.click('#shopStock .kcount button >> nth=0');
  for (const f of ['out', 'none']) await p.locator('#shopStock .kfold').nth(f === 'out' ? 0 : 1).click(); must(await p.locator('#shopStock .kt').count() === want[4], 'folded rows do not hold the rest');
  await open('money'); await p.locator('.kstrip').scrollIntoViewIfNeeded(); await snap('s7-money-low'); await p.locator('.kstrip .kt').first().click(); must(await p.locator('#sheet .kv').count() === 2, 'low strip does not open the sheet'); await p.click('#sheet .act:has-text("Sell")'); must(await p.locator('#sellAdd').isVisible(), 'Sell on the sheet'); await p.evaluate(() => window.MouldSheet.close());
  await p.evaluate(() => { window.MouldNav.reveal('#shopParts').scrollIntoView({ block: 'start' }); scrollBy(0, -40); }); await snap('s8-parts');
  await p.locator('#shopParts button[aria-label="More"]').first().click(); must((await db()).parts[0].qty === 3, 'part count not saved'); await p.click('#shopParts .chip:text-is("Edit")'); await p.fill('#shopParts input', 'Test part'); await p.click('#shopParts .chip:text-is("Add part")'); must((await db()).parts.length === 7, 'part not added'); await snap('s9-parts-edit');
  await p.evaluate(() => { localStorage.setItem('mould.look', 'light'); window.MouldLook(); }); await p.setViewportSize({ width: 360, height: 700 }); await open('stock'); await snap('s10-light-small');
  await p.context().close();
}
