// Bench layout check: starts from data shaped like version 0.1.214 saved it, makes sure the update changes none of it,
// then walks print > press > bake > card > sell the way a thumb does, counting taps, and takes screenshots.
export async function flow(b, url, out, errs) {
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { for (const k of ['mould.seed', 'mould.seed3', 'mould.seed4']) localStorage.setItem(k, '1'); });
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
  await p.evaluate(() => { localStorage.setItem('mould.look', 'dark'); window.MouldLook(); });
  await p.waitForTimeout(3000); await p.click('#nav [data-nav="bench"]'); await snap('b19-dark-bench'); await p.click('#nav [data-nav="create"]'); await snap('b20-dark-create'); await p.click('#nav [data-nav="library"]'); await p.locator('#libList .gal button[title="Slow rose"]').click(); await snap('b21-dark-mould');
  await p.setViewportSize({ width: 360, height: 700 }); await snap('b22-small-mould'); await p.click('#mpBack'); await p.click('#nav [data-nav="bench"]'); await snap('b23-small-bench');
  must(await p.evaluate(() => { window.MouldNav.page('make'); return !/nullnull/.test(document.body.innerText + document.querySelector('#libCards').textContent); }), 'null shows on the cards page');
  console.log('taps:', JSON.stringify(count));
  await ctx.close();
}
