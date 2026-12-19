// Page smoke test: loads the built mould page in headless Chrome, builds Disc and Heart parts, saves files (with back bed, stamp guide and edge wand), keeps a mould, records a sale,
// makes cards, logs pressed pieces and a print, adds a photo, writes screenshots.
// Usage: node tools/smoke.mjs app/src/main/assets/mould/index.html OUTDIR
import { chromium } from 'playwright';
const url = 'file://' + process.argv[2];
const b = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ acceptDownloads: true, viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.addInitScript(() => { window.__glLost = []; addEventListener('webglcontextlost', e => window.__glLost.push(performance.now() | 0), true); });
await p.goto(url);
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
console.log('stat:', await p.textContent('#stat'), '| err:', await p.textContent('#err'));
const gl3 = await p.evaluate(() => { const c = document.querySelector('#cv'), g = c.getContext('webgl'); const px = new Uint8Array(4);
  if (g) g.readPixels(c.width >> 1, c.height >> 1, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, gl: !!g, lost: g ? g.isContextLost() : null, lostAt: window.__glLost, mid: [...px] }; });
console.log('3D view:', JSON.stringify(gl3));
if (!gl3.gl || gl3.lost || !gl3.mid[3]) errs.push('3D view did not draw: ' + JSON.stringify(gl3));
await p.screenshot({ path: process.argv[3] + '/1-formula.png' });
await p.click('.vtabs .pill[data-v="half"]'); await p.waitForTimeout(8000);
await p.screenshot({ path: process.argv[3] + '/2-half.png' });
await p.click('#steps button[data-p="shape"]'); await p.click('#shapeCard .chip:text-is("Heart")'); await p.waitForTimeout(15000);
console.log('heart err:', await p.textContent('#err'));
const holeOn = await p.locator('#shapeCard .chip.on:text-is("5.5 mm")').count();
console.log('cord hole 5.5 on:', holeOn);
if (!holeOn) errs.push('pendant cord hole is not 5.5 mm by default');
await p.screenshot({ path: process.argv[3] + '/3-heart-half.png' });
await p.click('#steps button[data-p="save"]');
const dl = []; p.on('download', d => dl.push(d.suggestedFilename()));
await p.click('#filesCard .tog:has-text("Back bed")'); await p.click('#filesCard .tog:has-text("Edge wand")'); await p.waitForTimeout(300);
await p.click('#saveFiles'); await p.waitForFunction(() => /Downloaded|Could not/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 180000 });
await p.waitForTimeout(1500);
console.log('save:', await p.textContent('#saveMsg'), dl);
if (dl.some(n => /bottom-half/.test(n) && !/hole5\.5/.test(n))) errs.push('bottom half file is not the 5.5 mm hole one');
await p.screenshot({ path: process.argv[3] + '/4-save.png' });
// Moulds: keep this design; Shop: add 2 pieces, sell 1
await p.click('#nav button[data-nav="library"]');
await p.fill('#libSave input[placeholder="Name"]', 'Test heart');
await p.fill('#libSave input[placeholder="Group"]', 'Hearts');
await p.click('#libSave button.big.alt');
await p.waitForSelector('#libList .item');
await p.screenshot({ path: process.argv[3] + '/5-moulds.png' });
await p.click('#nav button[data-nav="shop"]');
const more = p.locator('#shopStock .item .step').first().locator('button[aria-label="More"]');
await more.click(); await more.click();
await p.click('#shopSale .chip:text-is("Record sale")');
await p.waitForTimeout(500);
const db = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
console.log('moulds:', db.moulds.map(m => `${m.name}/${m.group} stock ${m.stock}`), 'sales:', db.sales.length);
await p.screenshot({ path: process.argv[3] + '/6-shop.png', fullPage: true });
// Pendant cards: set a card formula, make the jewelry-tag and flat PDFs
await p.click('#nav button[data-nav="library"]');
await p.click('#libList .chip:text-is("Edit")');
await p.fill('#libList textarea[placeholder^="e.g."]', 'z = e^{πik/12}(0.58 + 0.42 cos t + 0.15i sin t)');
await p.click('#libList .chip:text-is("Save changes")');
await p.waitForTimeout(800);
if ((await p.textContent('#libCards')).includes('[object')) errs.push('cards list shows [object]');
await p.locator('#libCards').screenshot({ path: process.argv[3] + '/7-cards.png' });
for (const k of ['tag', 'flat', 'sheet']) {
  if (k === 'flat') { await p.click('#libCards .chip:has-text("Flat")'); await p.waitForTimeout(500); }
  if (k === 'sheet') { await p.click('#libCards .chip:has-text("Kraft sheet")'); await p.waitForTimeout(800); await p.locator('#libCards').screenshot({ path: process.argv[3] + '/7b-kraft-sheet.png' }); }
  const wait = p.waitForEvent('download', { timeout: 60000 });
  await p.click('#libCards button.big');
  const d = await wait; await d.saveAs(process.argv[3] + '/card-' + k + '.pdf');
  console.log('card file:', d.suggestedFilename());
  if (k === 'sheet') {
    const pdfTxt = (await import('fs')).readFileSync(process.argv[3] + '/card-sheet.pdf').toString('latin1');
    const mb = (pdfTxt.match(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/) || []).slice(1).join('x');
    console.log('kraft sheet page:', mb, 'pt');
    if (mb !== '468.00x324.00' || !/kraft-3-per-sheet-6\.5x4\.5/.test(d.suggestedFilename())) errs.push('kraft sheet wrong: ' + mb);
  }
}
// Make: press 6 good + 1 reject, log a good insert print; then add a photo to the mould
await p.click('#nav button[data-nav="make"]');
const rej = p.locator('#makePress .step').nth(1).locator('button[aria-label="More"]'); await rej.click();
await p.click('#makePress .chip:text-is("Add to stock")');
await p.waitForTimeout(300);
await p.click('#makePrint .chip:text-is("Log print")');
await p.waitForTimeout(500);
await p.screenshot({ path: process.argv[3] + '/8-make.png', fullPage: true });
await p.click('#nav button[data-nav="library"]');
await p.click('#libList .chip:text-is("Edit")');
const fc = p.waitForEvent('filechooser');
await p.click('#libList .chip:text-is("Add photo")');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4UWGDFTEMLQkAQfNfAVTFtrMAAAAASUVORK5CYII=', 'base64');
await (await fc).setFiles({ name: 'pendant.png', mimeType: 'image/png', buffer: png });
await p.waitForSelector('#libList .item img', { timeout: 10000 }).catch(() => errs.push('photo did not show'));
await p.locator('#libList').screenshot({ path: process.argv[3] + '/9-photo.png' });
const db2 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
const m2 = db2.moulds[0];
console.log('make:', `stock ${m2.stock}, printed ${m2.inserts}, presses ${db2.presses.length}, prints ${db2.prints.length}, ml ${m2.ml}, clay ${m2.clay_g}`);
if (m2.stock !== 7 || m2.inserts !== 1 || db2.presses.length !== 1 || db2.presses[0].bad !== 1 || db2.prints.length !== 1) errs.push('make page check failed');
// Money: set costs, import a sales file twice (second time adds nothing)
await p.click('#nav button[data-nav="shop"]');
await p.click('#shopCosts summary');
await p.locator('#shopCosts input').nth(0).fill('4'); await p.locator('#shopCosts input').nth(0).dispatchEvent('change');
await p.locator('#shopCosts input').nth(2).fill('1.5'); await p.locator('#shopCosts input').nth(2).dispatchEvent('change');
const csv = Buffer.from('Date,Item Name,Quantity,Received\n2026-12-10,Test heart,2,40.00\n"2026-12-11","Mystery, blue",1,CA$15.00\n');
for (const round of [1, 2]) {
  const fc2 = p.waitForEvent('filechooser');
  await p.click('#shopImport button:has-text("Pick a sales file")');
  await (await fc2).setFiles({ name: 'orders.csv', mimeType: 'text/csv', buffer: csv });
  await p.waitForSelector('#shopImport .chip:has-text("Add ")');
  if (round === 1) { await p.locator('#shopImport').screenshot({ path: process.argv[3] + '/10-import.png' }); await p.click('#shopImport .chip:has-text("Add 2 sales")'); }
  else { console.log('import again:', await p.textContent('#shopImport .chip:has-text("Add ")')); await p.click('#shopImport .chip:text-is("Cancel")'); }
  await p.waitForTimeout(400);
}
await p.locator('#shopMoney').screenshot({ path: process.argv[3] + '/11-money.png' });
const db3 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
console.log('money:', db3.sales.map(s => `${s.qty}x${s.name} ${s.price} cost ${s.cost}`), 'stock', db3.moulds[0].stock, 'costs', JSON.stringify(db3.costs));
if (db3.sales.length !== 3 || db3.moulds[0].stock !== 5 || (db3.sales.find(s => s.name === 'Mystery, blue') || {}).price !== 15) errs.push('import check failed');
if (db3.costs.clayPrice !== 4 || db3.costs.cord !== 1.5) errs.push('costs not kept');
if (!(db3.sales.find(s => s.name === 'Mystery, blue') || {}).cost) errs.push('imported sale has no cost');
if (/null/.test(await p.textContent('#shopMoney'))) errs.push('money card shows null');
// Q4: price helper, collections, bulk listings, year summary + CSV
await p.click('#nav button[data-nav="library"]');
if (!(await p.locator('#libList .chip:text-is("Save changes")').count())) await p.click('#libList .chip:text-is("Edit")');
const helper = await p.locator('#libList .hint:has-text("Price helper")').textContent().catch(() => '');
console.log('price helper:', helper);
if (!/Price helper: \S+/.test(helper)) errs.push('no price helper');
await p.locator('#libList input[placeholder="e.g. Spring, Wedding"]').fill('Spring, Wedding, Spring');
await p.click('#libList .chip:text-is("Save changes")'); await p.waitForTimeout(400);
const colls = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')).moulds[0].colls);
console.log('collections:', colls);
if (JSON.stringify(colls) !== '["Spring","Wedding"]') errs.push('collections not kept');
await p.locator('#libColls .item:has-text("Spring") .chip:text-is("Listings")').click();
const bulk = await p.locator('#libColls textarea').inputValue();
await p.locator('#libColls').screenshot({ path: process.argv[3] + '/28-collections.png' });
if (bulk.length < 20) errs.push('bulk listing empty');
await p.locator('#libColls .item:has-text("Spring") .chip:text-is("Show")').click();
if (await p.inputValue('#libFind') !== 'Spring') errs.push('collection Show did not filter');
await p.fill('#libFind', ''); await p.dispatchEvent('#libFind', 'input');
await p.click('#nav button[data-nav="shop"]');
const yr = await p.textContent('#shopYear');
await p.locator('#shopYear').screenshot({ path: process.argv[3] + '/29-year.png' });
if (!/2026/.test(yr) || /NaN|null|undefined/.test(yr) || !/By type/.test(yr)) errs.push('year card wrong: ' + yr.slice(0, 200));
const dly = dl.length;
await p.click('#shopYear button:has-text("spreadsheet")'); await p.waitForTimeout(1500);
console.log('year csv:', dl.slice(dly));
if (!dl.slice(dly).some(f => /mould-maker-year-\d{4}\.csv/.test(f))) errs.push('no year csv');
// Week 3: variations, undo/redo, gallery, print plate
await p.click('#nav button[data-nav="design"]'); await p.click('#steps button[data-p="design"]');
const pv = () => p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('mould.v5b')).params));
const before = await pv();
await p.click('#varsGo'); await p.waitForSelector('#vars .vtile');
const nv = await p.locator('#vars .vtile').count();
await p.locator('#vars').screenshot({ path: process.argv[3] + '/12-variations.png' });
await p.locator('#vars .vtile').first().click(); await p.waitForTimeout(500);
const picked = await pv();
await p.click('#undo'); await p.waitForTimeout(500); const undone = await pv();
await p.click('#redo'); await p.waitForTimeout(500); const redone = await pv();
console.log('variations:', nv, 'before', before, 'picked', picked, 'undo', undone, 'redo', redone);
if (nv !== 6 || picked === before || undone !== before || redone !== picked) errs.push('variations or undo failed');
await p.click('#nav button[data-nav="library"]');
await p.click('#libView .chip:text-is("Gallery")');
await p.waitForSelector('#libList .gal button');
const gal = await p.locator('#libList .gal img').count();
await p.locator('#libList').screenshot({ path: process.argv[3] + '/13-gallery.png' });
await p.click('#libView .chip:text-is("List")');
const plus = p.locator('#libPlate .step').first().locator('button[aria-label="More"]');
await plus.click(); await plus.click();
const before3 = dl.length;
await p.click('#libPlate button.big:text-is("Save plate file")');
await p.waitForFunction(() => /on the plate|Could not/.test((document.querySelector('#plateMsg') || {}).textContent || ''), null, { timeout: 300000 });
await p.waitForTimeout(1500);
const plateMsg = await p.textContent('#plateMsg');
await p.locator('#libPlate').screenshot({ path: process.argv[3] + '/14-plate.png' });
await p.click('#libPlate .chip:has-text("Log these")'); await p.waitForTimeout(400);
const db4 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
console.log('gallery tiles with pictures:', gal, '| plate:', plateMsg, dl.slice(before3), '| prints', db4.prints.length, 'inserts', db4.moulds[0].inserts);
if (!gal || !dl.slice(before3).some(n => /^plate-.*\.stl$/.test(n)) || db4.prints.length !== db3.prints.length + 2 || db4.moulds[0].inserts !== 3) errs.push('gallery or plate failed');
// Week 4: market screen, cards for all stock, listing text
await p.click('#nav button[data-nav="shop"]');
await p.click('#shopMarket button.big');
await p.waitForSelector('#market .mtile');
await p.locator('#market .mtile').first().click(); await p.locator('#market .mtile').first().click();
await p.screenshot({ path: process.argv[3] + '/15-market.png' });
await p.click('#market .mbar button.big'); await p.waitForTimeout(400);
const db5 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
await p.click('#market .chip:text-is("Undo last sale")'); await p.waitForTimeout(400);
const db6 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
await p.click('#market .chip:text-is("Close")');
console.log('market: sold', db5.sales.length - db4.sales.length, 'stock', db5.moulds[0].stock, 'market sales', db5.sales.filter(s => s.where === 'Market').length, '| after undo sales', db6.sales.length, 'stock', db6.moulds[0].stock);
if (db5.sales.length !== db4.sales.length + 1 || db5.moulds[0].stock !== db4.moulds[0].stock - 2 || db6.sales.length !== db4.sales.length || db6.moulds[0].stock !== db4.moulds[0].stock) errs.push('market failed');
await p.click('#nav button[data-nav="library"]');
const before4 = dl.length;
await p.click('#libCards button.big.alt'); await p.waitForTimeout(4000);
await p.locator('#libList .chip:text-is("Listing")').first().click();
const listing = await p.inputValue('#libList textarea.listing');
await p.locator('#libList textarea.listing').screenshot({ path: process.argv[3] + '/16-listing.png' });
console.log('cards all stock:', dl.slice(before4), '| listing:', JSON.stringify(listing));
if (!dl.slice(before4).some(n => /^cards-all-stock-.*\.pdf$/.test(n)) || !/Test heart: handmade clay pendant/.test(listing) || !/Size: about/.test(listing)) errs.push('cards or listing failed');
if (db.moulds.length !== 1 || db.moulds[0].stock !== 1 || db.sales.length !== 1 || db.moulds[0].group !== 'Hearts') errs.push('library/shop check failed');
// New look: Back steps to Design, then dark look screenshots of Shop and Formula
await p.click('#nav button[data-nav="shop"]');
if (!(await p.evaluate(() => window.MouldBack()))) errs.push('back did not step to Design');
if (await p.evaluate(() => document.body.dataset.area) !== 'design') errs.push('back did not open Design');
await p.waitForTimeout(600); await p.screenshot({ path: process.argv[3] + '/17-light-design.png' });
await p.evaluate(() => { localStorage.setItem('mould.look', 'dark'); window.MouldLook(); });
await p.waitForTimeout(400);
await p.screenshot({ path: process.argv[3] + '/18-dark-design.png' });
await p.click('#nav button[data-nav="shop"]'); await p.waitForTimeout(400);
await p.screenshot({ path: process.argv[3] + '/19-dark-shop.png' });
await p.click('#nav button[data-nav="library"]'); await p.waitForTimeout(400);
await p.screenshot({ path: process.argv[3] + '/20-dark-moulds.png' });
// Product types: earrings (pair, mirrored second insert) and a charm, built from the Heart outline
await p.click('#nav button[data-nav="design"]'); await p.click('#steps [data-p="shape"]');
await p.click('#shapeCard .chip:has-text("Earrings")'); await p.click('.vtabs .pill[data-v="piece"]');
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && /Earring/.test(document.querySelector('.vtabs .pill[data-v="piece"]').textContent), null, { timeout: 120000 });
await p.waitForTimeout(3000);
console.log('earrings stat:', await p.textContent('#stat'), '| err:', await p.textContent('#err'));
await p.screenshot({ path: process.argv[3] + '/21-earrings.png' });
await p.click('#steps [data-p="save"]');
await p.click('#filesCard .tog:has-text("Back bed")'); await p.click('#filesCard .tog:has-text("Edge wand")');
const dl0 = dl.length; await p.click('#saveFiles');
await p.waitForFunction(() => /Downloaded|Could not/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 240000 }); await p.waitForTimeout(1500);
const eFiles = dl.slice(dl0); console.log('earring files:', eFiles, await p.textContent('#saveMsg'));
if (!eFiles.some(f => /insert-left/.test(f)) || !eFiles.some(f => /insert-right/.test(f))) errs.push('earrings: no left/right inserts ' + eFiles.join(','));
await p.click('#steps [data-p="shape"]'); await p.click('#shapeCard .chip:text-is("Charm")'); await p.click('.vtabs .pill[data-v="half"]');
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && /Charm/.test(document.querySelector('.vtabs .pill[data-v="piece"]').textContent), null, { timeout: 120000 });
await p.waitForTimeout(8000);
console.log('charm stat:', await p.textContent('#stat'), '| err:', await p.textContent('#err'));
await p.screenshot({ path: process.argv[3] + '/22-charm-half.png' });
await p.click('.vtabs .pill[data-v="piece"]'); await p.waitForTimeout(3000);
await p.screenshot({ path: process.argv[3] + '/23-charm.png' });
// Q2 types: magnet (pocket press + texture plate), button (hole poker), ornament
const pick = async (name) => {
  await p.click('#steps [data-p="shape"]'); await p.click(`#shapeCard .chip:text-is("${name}")`); await p.click('.vtabs .pill[data-v="piece"]');
  await p.waitForFunction(n => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('.vtabs .pill[data-v="piece"]').textContent === n, name, { timeout: 120000 });
  await p.waitForTimeout(3000);
  console.log(name + ' stat:', await p.textContent('#stat'), '| err:', await p.textContent('#err'));
};
const saveAll = async (label) => {
  const d0 = dl.length; await p.click('#saveFiles');
  await p.waitForFunction(() => /Downloaded|Could not/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 240000 }); await p.waitForTimeout(1500);
  const f = dl.slice(d0); console.log(label + ' files:', f, await p.textContent('#saveMsg')); return f;
};
const ensure = async (label, key, on) => {
  const cur = await p.evaluate(k => !!JSON.parse(localStorage.getItem('mould.v5b') || '{}')[k], key);
  if (cur !== on) { await p.click(`#filesCard .tog:has-text("${label}")`); await p.waitForTimeout(300); }
};
await pick('Magnet');
if (!/For fridge magnets/.test(await p.textContent('#examples'))) errs.push('magnet: no ideas row');
if (!/Hex/.test(JSON.parse(await p.evaluate(() => localStorage.getItem('mould.v5b'))).shape)) errs.push('magnet: own look not applied');
await p.screenshot({ path: process.argv[3] + '/24-magnet.png' });
await p.click('#steps [data-p="save"]');
if (!/magnet press/.test(await p.textContent('#filesCard'))) errs.push('magnet: no magnet press option');
await ensure('Back bed', 'inc_bed', true); await ensure('Texture plate', 'inc_tex', true); await p.waitForTimeout(1500);
console.log('texture:', await p.textContent('#texMsg'));
await p.screenshot({ path: process.argv[3] + '/25-save-texture.png', fullPage: true });
const mFiles = await saveAll('magnet');
if (!mFiles.some(f => /pocket-press/.test(f)) || !mFiles.some(f => /texture-plate/.test(f))) errs.push('magnet: no pocket press or texture plate ' + mFiles.join(','));
await ensure('Texture plate', 'inc_tex', false);
await pick('Button');
await p.screenshot({ path: process.argv[3] + '/26-button.png' });
await p.click('#steps [data-p="save"]'); await ensure('Back bed', 'inc_bed', true); await p.click('#filesCard .chip:text-is("4 holes")');
const bFiles = await saveAll('button');
if (!bFiles.some(f => /hole-poker/.test(f))) errs.push('button: no hole poker ' + bFiles.join(','));
await pick('Ornament');
await p.screenshot({ path: process.argv[3] + '/27-ornament.png' });
console.log("errors:", errs);
if (errs.length || dl.length < 3) process.exit(1);
await b.close();
