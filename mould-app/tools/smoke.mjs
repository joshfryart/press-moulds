// Page smoke test: loads the built mould page in headless Chrome, builds v6 parts (plain band and art over the band), saves files (hole rod, back bed, logo stamp, edge wand), keeps a mould, records a sale,
// makes cards, logs pressed pieces and a print, adds a photo, writes screenshots.
// Usage: node tools/smoke.mjs app/src/main/assets/mould/index.html OUTDIR
import { chromium } from 'playwright';
import fs0 from 'fs';
const url = 'file://' + process.argv[2];
const b = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ acceptDownloads: true, viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const errs = [];
// new layout: things live on tabs, the gear page and each mould's own page; show() brings a card into view the way the app does
const show = async sel => { await p.evaluate(s => window.MouldNav.reveal(s), sel); await p.waitForTimeout(200); };
const listView = async () => { await p.click('#nav button[data-nav="library"]'); await p.click('#libView .chip:text-is("List")'); await p.waitForTimeout(200); };
const mouldPage = async tab => { await listView(); await p.locator('#libList .chip:text-is("Stock and sales")').first().click(); await p.waitForSelector('#mouldPage #mpTabs');
  if (tab && await p.getAttribute(`#mpTabs button[data-sub="${tab}"]`, 'aria-expanded') !== 'true') await p.click(`#mpTabs button[data-sub="${tab}"]`); await p.waitForTimeout(200); };
// the ways in since the Bench layout: Create opens the design, Draw and Roller; the Bench opens Print / Press / Cards
const nav = async to => { await p.click(`#nav button[data-nav="${to === 'make' ? 'bench' : 'create'}"]`); await p.click({ design: '#createLast .go', draw: '#p-create [data-door="draw"]', roller: '#createType [data-t="roller"]', make: '#p-bench [data-stage="press"]' }[to]); await p.waitForTimeout(150); }; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.addInitScript(() => { window.addEventListener('error', e => { window.__lastErr = String(e.message) + ' @' + (e.lineno || ''); }); });
await p.addInitScript(() => { window.__glLost = []; addEventListener('webglcontextlost', e => window.__glLost.push(performance.now() | 0), true); });
// Storage is seeded from an empty page first, never from an init script: a script that touches localStorage before the page is up makes Chrome
// drop all of it on about 1 reload in 10 (measured Dec 28: 7 of 74 with the old app, 6 of 75 with the new; 0 of 251 without). sessionStorage too, 12 of 129.
fs0.writeFileSync('/tmp/mould-blank.html', '<p>'); await p.goto('file:///tmp/mould-blank.html');
await p.evaluate(() => { for (const k of ['mould.seed', 'mould.seed3', 'mould.seed4']) localStorage.setItem(k, '1'); });     // old designs are checked at the end
await p.goto(url);
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
if (await p.evaluate(() => document.body.dataset.page) !== 'bench') errs.push('the app does not open on the Bench');
await p.screenshot({ path: process.argv[3] + '/0-bench-empty.png' });
await nav('design'); await p.waitForTimeout(1500);
console.log('stat:', await p.textContent('#stat'), '| err:', await p.textContent('#err'));
const glRead = () => p.evaluate(() => { const c = document.querySelector('#cv'), g = c.getContext('webgl'); const px = new Uint8Array(4);
  if (g) g.readPixels(c.width >> 1, c.height >> 1, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, gl: !!g, lost: g ? g.isContextLost() : null, lostAt: window.__glLost, mid: [...px] }; });
let gl3 = await glRead();
console.log('3D view:', JSON.stringify(gl3));
if (gl3.lost) {   // the CI software GPU sometimes drops the context in the first second; reload once, a second loss still fails
  await p.reload(); await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
  await nav('design'); await p.waitForTimeout(1500); gl3 = await glRead(); console.log('3D view after reload:', JSON.stringify(gl3)); }
if (!gl3.gl || gl3.lost || !gl3.mid[3]) errs.push('3D view did not draw: ' + JSON.stringify(gl3));
await p.screenshot({ path: process.argv[3] + '/1-formula.png' });
await p.click('.vtabs .pill[data-v="half"]'); await p.waitForTimeout(8000);
await p.screenshot({ path: process.argv[3] + '/2-half.png' });
await p.click('#steps button[data-p="shape"]');
const topOn = await p.locator('#shapeCard .chip.on:text-is("Plain band")').count();
if (!topOn) errs.push('v6 top is not Plain band by default');
if (await p.locator('#shapeCard .chip:text-is("Heart")').count()) errs.push('old outlines still shown');
await p.click('#shapeCard .chip:text-is("Art over the band")'); await p.waitForTimeout(15000);
console.log('full art err:', await p.textContent('#err'), '| top:', await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b')).top));
await p.screenshot({ path: process.argv[3] + '/3-full-art.png' });
// mix: add a second design in a circle, drag it on the layout pad, check it builds and is kept
await p.click('#steps button[data-p="mix"]'); await p.waitForTimeout(400);
await p.selectOption('#layersCard select', { label: 'Chip: Rose' }); await p.waitForTimeout(15000);
await p.locator('#layersCard canvas').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
const pad = await p.locator('#layersCard canvas').boundingBox();
if (!pad) errs.push('mix: no layout pad'); else { await p.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await p.mouse.down(); await p.mouse.move(pad.x + pad.width / 2 + 30, pad.y + pad.height / 2 - 20, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(15000); }
const mixSt = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b')).layers);
console.log('mix layers:', JSON.stringify(mixSt && mixSt.map(l => [l.name, l.win, l.x, l.y])), '| err:', await p.textContent('#err'));
if (!mixSt || mixSt.length !== 1 || !(mixSt[0].x > 0) || !(mixSt[0].y > 0)) errs.push('mix layer not added or not moved');
if (/fail|error|Abort/i.test(await p.textContent('#err'))) errs.push('mix preview failed');
await p.locator('#layersCard').screenshot({ path: process.argv[3] + '/3b-mix.png' });
await p.screenshot({ path: process.argv[3] + '/3c-mix-view.png' });
// mix v2: quick fade layout, bake into one design, final look, unbake
await p.click('#layersCard .chip:text-is("Fade down")'); await p.waitForTimeout(20000);
if (/fail|error|Abort/i.test(await p.textContent('#err'))) errs.push('fade preview failed: ' + await p.textContent('#err'));
await p.locator('#layersCard').screenshot({ path: process.argv[3] + '/3d-fade.png' });
await p.click('#bakeMix'); await p.waitForTimeout(20000);
const bk = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mould.v5b')); return { n: s.baked && s.baked.lines && s.baked.lines.length, layers: (s.layers || []).length }; });
console.log('bake:', JSON.stringify(bk), '| err:', await p.textContent('#err'));
if (!(bk.n > 0) || bk.layers !== 0) errs.push('bake did not make one design');
const bf = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mould.v5b')); return { forms: s.baked && s.baked.forms, card: window.MouldUI.formulaOf({ name: 'b', text: s.text, state: s }),
  trace: window.MouldUI.formulaOf({ name: 't', text: 'r = cos(7/4 theta)', state: { text: 'r = cos(7/4 theta)', baked: { lines: [[[0, 0], [1, 1]]], from: ['Photo trace'] } } }) }; });
console.log('baked card formula:', JSON.stringify(bf));
if (!Array.isArray(bf.forms) || !bf.forms.length) errs.push('bake did not keep its formulas');
if (bf.trace !== '') errs.push('photo trace card shows the old formula');
if (/fail|error|Abort/i.test(await p.textContent('#err'))) errs.push('baked preview failed');
await p.locator('#layersCard').screenshot({ path: process.argv[3] + '/3e-baked-final.png' });
await p.click('#unbakeMix'); await p.waitForTimeout(15000);
const ub = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mould.v5b')); return { baked: !!s.baked, layers: (s.layers || []).length }; });
if (ub.baked || !ub.layers) errs.push('unbake did not bring the layers back');
await p.click('#steps button[data-p="save"]');
const dl = []; p.on('download', d => dl.push(d.suggestedFilename()));
await p.click('#filesCard .tog:has-text("Back bed")'); await p.click('#filesCard .tog:has-text("Edge wand")'); await p.click('#filesCard .tog:has-text("Logo stamp")'); await p.waitForTimeout(300);
await p.click('#saveFiles'); await p.waitForFunction(() => /Downloaded|Could not/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 240000 });
await p.waitForTimeout(1500);
console.log('save:', await p.textContent('#saveMsg'), dl);
for (const want of [/v6-insert\.stl$/, /^v6-bottom-half\.stl$/, /^v6-hole-rod\.stl$/, /back-bed\.stl$/, /^logo-stamp-.*\.stl$/, /^edge-wand\.stl$/, /notes\.txt$/])
  if (!dl.some(n => want.test(n))) errs.push('save: missing ' + want);
if (dl.some(n => /guide|v6-post/.test(n))) errs.push('save: has a stamp guide or post it should not');
await p.screenshot({ path: process.argv[3] + '/4-save.png' });
// Keep in Moulds is on the Finish step now; then the Moulds grid; Shop: add 2 pieces, sell 1
await p.fill('#libSave input[placeholder="Name"]', 'Test heart');
await p.fill('#libSave input[placeholder="Group"]', 'Hearts');
await p.click('#libSave button.big.alt');
await p.click('#nav button[data-nav="library"]');
await p.waitForSelector('#libList .gal button');
await p.screenshot({ path: process.argv[3] + '/5-moulds.png' });
await p.locator('#libList .gal button').first().click(); await p.waitForSelector('#mouldPage #mpTabs');
await p.screenshot({ path: process.argv[3] + '/5b-mould-page.png' });
await p.click('#nav button[data-nav="shop"]');
await show('#shopStock');
// a mould with no pieces and no printed mould sits in the folded row: Count, show those, two taps on the picture
if (await p.locator('#countGo').count() !== 1) errs.push('stock: no Count button');
await p.click('#countGo'); const rest = p.locator('#shopStock .quiet:has-text("not made yet")'); if (await rest.count()) await rest.click();
const pic1 = p.locator('#shopStock .kadd[aria-label*="Test heart"]'); await pic1.click(); await pic1.click(); await p.click('#countDone');
await show('#shopSale');
await p.click('#shopSale .chip:text-is("Record sale")');
await p.waitForTimeout(500);
const db = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
console.log('moulds:', db.moulds.map(m => `${m.name}/${m.group} stock ${m.stock}`), 'sales:', db.sales.length);
await p.screenshot({ path: process.argv[3] + '/6-shop.png', fullPage: true });
// Pendant cards: set a card formula, make the jewelry-tag and flat PDFs
await mouldPage('edit');
await p.screenshot({ path: process.argv[3] + '/6b-mould-edit.png', fullPage: true });
await p.fill('#mouldPage textarea.cardf', 'z = e^{πik/12}(0.58 + 0.42 cos t + 0.15i sin t)');
await p.click('#mouldPage .chip:text-is("Save changes")');
await p.waitForTimeout(800);
await p.click('#mouldPage .act:has-text("Card")'); await p.waitForSelector('#sheet #cardMake'); await p.waitForTimeout(300);
await p.click('#sheet .quiet:has-text("Preview")'); await p.waitForTimeout(400);
if (!(await p.locator('#libCards').isVisible())) errs.push('mould page Card did not open the cards');
if ((await p.textContent('#libCards')).includes('[object')) errs.push('cards list shows [object]');
await p.locator('#libCards').screenshot({ path: process.argv[3] + '/7-cards.png' });
for (const k of ['tag', 'flat', 'sheet', 'sheet57']) {
  if (k === 'flat') { await p.click('#libCards .chip:has-text("Flat")'); await p.waitForTimeout(500); }
  if (k === 'sheet') { await p.click('#libCards .chip:text-is("Kraft sheet, 3 per 6.5 × 4.5")'); await p.waitForTimeout(800); await p.locator('#libCards').screenshot({ path: process.argv[3] + '/7b-kraft-sheet.png' }); }
  if (k === 'sheet57') { await p.click('#libCards .chip:has-text("5 × 7 page")'); await p.waitForTimeout(800); await p.locator('#libCards').screenshot({ path: process.argv[3] + '/7c-kraft-5x7.png' }); }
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
  if (k === 'sheet57') {
    const pdfTxt = (await import('fs')).readFileSync(process.argv[3] + '/card-sheet57.pdf').toString('latin1');
    const mb = (pdfTxt.match(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/) || []).slice(1).join('x');
    console.log('kraft on 5x7 page:', mb, 'pt', d.suggestedFilename());
    if (mb !== '360.00x504.00' || !/on-5x7-page/.test(d.suggestedFilename())) errs.push('kraft on 5x7 page wrong: ' + mb);
    const tw = p.waitForEvent('download', { timeout: 60000 }); await p.click('#cardTest57');
    const td = await tw; await td.saveAs(process.argv[3] + '/card-test-5x7.pdf'); console.log('test page:', td.suggestedFilename());
    await p.click('#libCards .chip:text-is("Kraft sheet, 3 per 6.5 × 4.5")'); await p.waitForTimeout(300);
  }
}
// layered design card: one formula per line (3 parts, one long enough to wrap), on the kraft sheet and the tag
{ const shots = await p.evaluate(() => ['sheet', 'tag'].map(k => {
    const f = window.MouldCards.FORMATS[k], c = Object.assign(document.createElement('canvas'), { width: f.W, height: f.H });
    const x = c.getContext('2d'); x.fillStyle = '#C9A57A'; x.fillRect(0, 0, f.W, f.H);
    window.MouldCards.drawCard(x, f, 'Crosshatch layers', 'sin(a (x + y)) sin(a (x - y)) = 0  &  sin(2 (x + 0.6 sin(y))) sin(2 (y + 0.6 sin(x))) = 0  &  (sqrt((x + 1)^2 + y^2) - 1) (sqrt((x - 1)^2 + y^2) - 1) (sqrt(x^2 + y^2) - 2) = 0');
    return c.toDataURL('image/png');
  }));
  const fs = await import('fs');
  shots.forEach((u, i) => fs.writeFileSync(process.argv[3] + '/7d-layered-' + ['sheet', 'tag'][i] + '.png', Buffer.from(u.split(',')[1], 'base64')));
  console.log('layered cards drawn'); }
// Make: press 6 good + 1 reject, log a good insert print; then add a photo to the mould
await nav('make');
await show('#makePress');
const rej = p.locator('#makePress .step').nth(1).locator('button[aria-label="More"]'); await rej.click();
await p.click('#makePress .chip:text-is("Stuck or tore")');
await p.click('#makePress .chip:text-is("Add to stock")');
{ const t = await p.textContent('#makePress'); console.log('release notes:', /How moulds release/.test(t), /Sticks/.test(t), (t.match(/Random now skips \d+/) || [''])[0]);
  if (!/Random now skips 1 pattern style/.test(t)) errs.push('press release rating not used'); }
await p.waitForTimeout(300);
await show('#makePrint');
await p.click('#makePrint .chip:text-is("Log print")');
await p.waitForTimeout(500);
await p.screenshot({ path: process.argv[3] + '/8-make.png', fullPage: true });
// Bake timer: 7 mm polymer clay = 18 min; start, stop; add a clay type and see it on Design
await show('#makeBake');
{ const bl = await p.locator('#makeBake p.hint').first().textContent();
  console.log('bake line:', bl);
  if (!/275°F for 18 min/.test(bl)) errs.push('bake line wrong: ' + bl);
  await p.click('#makeBake .chip:text-is("Start timer")'); await p.waitForTimeout(1200);
  const left = await p.locator('#bakeLeft').textContent(); console.log('bake left:', left);
  if (!/^1[78]:\d\d$/.test(left)) errs.push('timer not running: ' + left);
  await p.click('#makeBake .chip:text-is("Stop timer")'); await p.click('#makeBake .chip:text-is("Tap again")');
  await p.click('#makeBake .chip:text-is("Add clay")');
  await p.locator('#makeBake .ed').last().locator('input').nth(0).fill('Sculpey Souffle');
  await p.locator('#makeBake .ed').last().locator('input').nth(2).fill('30');
  await p.locator('#makeBake .ed').last().locator('.chip:text-is("Save")').click();
  await p.waitForTimeout(300);
  const db = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
  console.log('clays:', db.clays.map(c => `${c.name} ${c.temp}${c.unit} ${c.min6}/6mm ${c.dens}`).join('; '));
  if (db.clays.length !== 3 || !db.clays.some(c => c.name === 'Sculpey Souffle' && c.min6 === 30)) errs.push('clay type not added');
  await p.screenshot({ path: process.argv[3] + '/8b-bake.png', fullPage: true });
  await nav('design').catch(() => {});
  const chips = await p.locator('#clayCard .chip').allTextContents(); console.log('design clay chips:', chips.join(', '));
  if (!chips.includes('Sculpey Souffle')) errs.push('new clay not on Design');
  await nav('make'); }
await mouldPage('stock');
await p.click('#mpMore'); await p.click('#sheet button:text-is("Pieces, photos and Etsy")'); await p.locator('#pp .pt').first().click();      // seven in stock: the photo goes on the first of them
const fc = p.waitForEvent('filechooser'); await p.click('#picMany');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4UWGDFTEMLQkAQfNfAVTFtrMAAAAASUVORK5CYII=', 'base64');
await (await fc).setFiles({ name: 'pendant.png', mimeType: 'image/png', buffer: png });
await p.waitForSelector('#pp .g4 img', { timeout: 10000 }).catch(() => {}); for (let i = 0; i < 3 && await p.locator('#ppBack').count(); i++) await p.click('#ppBack');
await p.waitForSelector('#mouldPage .mphoto img:not(.sk)', { timeout: 10000 }).catch(() => errs.push('photo did not show'));
await p.screenshot({ path: process.argv[3] + '/9-photo.png' });
const db2 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
const m2 = db2.moulds[0];
console.log('make:', `stock ${m2.stock}, printed ${m2.inserts}, presses ${db2.presses.length}, prints ${db2.prints.length}, ml ${m2.ml}, clay ${m2.clay_g}`);
if (m2.stock !== 7 || m2.inserts !== 1 || db2.presses.length !== 1 || db2.presses[0].bad !== 1 || db2.presses[0].release !== 'stuck' || db2.prints.length !== 1) errs.push('make page check failed');
// Money: set costs, import a sales file twice (second time adds nothing)
await show('#shopCosts');
await p.screenshot({ path: process.argv[3] + '/9b-settings.png', fullPage: true });
await p.click('#shopCosts summary');
await p.locator('#shopCosts input').nth(0).fill('4'); await p.locator('#shopCosts input').nth(0).dispatchEvent('change');
await p.locator('#shopCosts input').nth(2).fill('1.5'); await p.locator('#shopCosts input').nth(2).dispatchEvent('change');
const csv = Buffer.from('Date,Item Name,Quantity,Received\n2026-12-10,Test heart,2,40.00\n"2026-12-11","Mystery, blue",1,CA$15.00\n');
await p.click('#setBack');
await show('#shopImport');
for (const round of [1, 2]) {
  const fc2 = p.waitForEvent('filechooser');
  await p.click('#shopImport button:has-text("Pick a sales file")');
  await (await fc2).setFiles({ name: 'orders.csv', mimeType: 'text/csv', buffer: csv });
  await p.waitForSelector('#shopImport .chip:has-text("Add ")');
  if (round === 1) { await p.locator('#shopImport').screenshot({ path: process.argv[3] + '/10-import.png' }); await p.click('#shopImport .chip:has-text("Add 2 sales")'); }
  else { console.log('import again:', await p.textContent('#shopImport .chip:has-text("Add ")')); await p.click('#shopImport .chip:text-is("Cancel")'); }
  await p.waitForTimeout(400);
}
await show('#shopMoney');
await p.locator('#shopMoney').screenshot({ path: process.argv[3] + '/11-money.png' });
const db3 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
console.log('money:', db3.sales.map(s => `${s.qty}x${s.name} ${s.price} cost ${s.cost}`), 'stock', db3.moulds[0].stock, 'costs', JSON.stringify(db3.costs));
if (db3.sales.length !== 3 || db3.moulds[0].stock !== 5 || (db3.sales.find(s => s.name === 'Mystery, blue') || {}).price !== 15) errs.push('import check failed');
if (db3.costs.clayPrice !== 4 || db3.costs.cord !== 1.5) errs.push('costs not kept');
if (!(db3.sales.find(s => s.name === 'Mystery, blue') || {}).cost) errs.push('imported sale has no cost');
if (/null/.test(await p.textContent('#shopMoney'))) errs.push('money card shows null');
// Q4: price helper, collections, bulk listings, year summary + CSV
await mouldPage('edit');
const helper = await p.locator('#mouldPage .hint:has-text("Price helper")').first().textContent().catch(() => '');
console.log('price helper:', helper);
if (!/Price helper: \S+/.test(helper)) errs.push('no price helper');
await p.locator('#mouldPage input[placeholder="e.g. Spring, Wedding"]').fill('Spring, Wedding, Spring');
await p.click('#mouldPage .chip:text-is("Save changes")'); await p.waitForTimeout(400);
await show('#libColls');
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
await show('#shopYear');
const yr = await p.textContent('#shopYear');
await p.locator('#shopYear').screenshot({ path: process.argv[3] + '/29-year.png' });
if (!/2026/.test(yr) || /NaN|null|undefined/.test(yr) || !/By type/.test(yr)) errs.push('year card wrong: ' + yr.slice(0, 200));
const dly = dl.length;
await p.click('#shopYear button:has-text("spreadsheet")'); await p.waitForTimeout(1500);
console.log('year csv:', dl.slice(dly));
if (!dl.slice(dly).some(f => /mould-maker-year-\d{4}\.csv/.test(f))) errs.push('no year csv');
// Week 3: variations, undo/redo, gallery, print plate
await nav('design'); await p.click('#steps button[data-p="design"]');
const pv = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mould.v5b')); return JSON.stringify([s.text, s.params, s.domain, s.layers, s.mix_zoom, s.moves || [], s.rotate_deg, s.line_mm, s.style]); });
const before = await pv();
await p.click('#fromEvolve'); await p.waitForSelector('#explore .xtile');
const grown = () => p.waitForFunction(() => document.querySelectorAll('#explore .xtile').length === 9 && !document.querySelector('#explore .xtile.wait'), null, { timeout: 90000 });
await grown(); const nv = await p.locator('#explore .xtile:not(.mid):not([disabled])').count();
await p.screenshot({ path: process.argv[3] + '/12-evolve.png' });
await p.locator('#explore .xtile:not(.mid):not([disabled])').first().click(); await grown();
await p.click('#xHeart'); if (await p.textContent('#xHearts') !== '1') errs.push('evolve heart not kept');
// save three to Moulds without leaving, take one back out
const evo = () => p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')).moulds.filter(m => m.group === 'Evolve').map(m => m.name));
for (const i of [1, 2, 5]) await p.locator('#explore .xcorn').nth(i).click();
const ev3 = await evo(), on3 = await p.locator('#explore .xcorn.on').count(), at3 = await p.locator('#xTrail .xt1').count(); await p.locator('#explore .xcorn').nth(2).click(); const ev2 = await evo();
console.log('evolve saved:', ev3, 'then', ev2.length); if (ev3.length !== 3 || new Set(ev3).size !== 3 || on3 !== 3 || ev2.length !== 2 || at3 !== 2) errs.push('evolve save to Moulds failed');
for (const i of [1, 5]) await p.locator('#explore .xcorn').nth(i).click(); if ((await evo()).length) errs.push('evolve take out of Moulds failed'); // later steps count the moulds
const steps0 = await p.locator('#xTrail .xt1').count(); if (steps0 !== 2) errs.push('evolve trail has ' + steps0 + ' steps, not 2');
await p.click('.xseg [data-m="glide"]'); await p.waitForTimeout(800);
const bx = await p.locator('#xBig').boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + bx.width * 0.7, bx.y + bx.height * 0.4, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
if (await p.locator('#xTrail .xt1').count() !== 3) errs.push('evolve glide did not keep a step');
await p.screenshot({ path: process.argv[3] + '/12-evolve-glide.png' });
await p.click('#xUse'); await p.waitForTimeout(700); if (await p.locator('#explore').count()) errs.push('evolve did not close');
const picked = await pv();
await p.click('#undo'); await p.waitForTimeout(500); const undone = await pv();
await p.click('#redo'); await p.waitForTimeout(500); const redone = await pv();
console.log('evolve:', nv, 'before', before, 'picked', picked, 'undo', undone, 'redo', redone);
if (nv < 6 || picked === before || undone !== before || redone !== picked) errs.push('evolve or undo failed');
await p.click('#nav button[data-nav="library"]');
await p.click('#libView .chip:text-is("Gallery")');
await p.waitForSelector('#libList .gal button');
await p.waitForTimeout(1500); const gal = await p.locator('#libList .gal img, #libList .gal canvas[data-drawn]').count();
await p.locator('#libList').screenshot({ path: process.argv[3] + '/13-gallery.png' });
await p.click('#libView .chip:text-is("List")');
await show('#libPlate');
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
await show('#shopMarket');
await p.click('#shopMarket button.big');
await p.waitForSelector('#market .mtile');
await p.locator('#market .mtile').first().click(); await p.locator('#sheet .pt').first().click(); await p.locator('#sheet .kv button').last().click(); await p.click('#whichDone');      // the one with a photo and one without
await p.screenshot({ path: process.argv[3] + '/15-market.png' });
await p.click('#market .mbar button.big'); await p.waitForTimeout(400);
const db5 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
await p.click('#market .chip:text-is("Undo last sale")'); await p.waitForTimeout(400);
const db6 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
await p.click('#market .chip:text-is("Close")');
console.log('market: sold', db5.sales.length - db4.sales.length, 'stock', db5.moulds[0].stock, 'market sales', db5.sales.filter(s => s.where === 'Market').length, '| after undo sales', db6.sales.length, 'stock', db6.moulds[0].stock);
if (db5.sales.length !== db4.sales.length + 1 || db5.moulds[0].stock !== db4.moulds[0].stock - 2 || db6.sales.length !== db4.sales.length || db6.moulds[0].stock !== db4.moulds[0].stock) errs.push('market failed');
await show('#libCards');
const before4 = dl.length;
await p.click('#libCards button.big.alt'); await p.waitForTimeout(4000);
await mouldPage();
await p.click('#mpTabs button[data-sub="listing"]');
const listing = await p.inputValue('#mpListing textarea.listing');
await p.locator('#mpListing textarea.listing').screenshot({ path: process.argv[3] + '/16-listing.png' });
console.log('cards all stock:', dl.slice(before4), '| listing:', JSON.stringify(listing));
if (!dl.slice(before4).some(n => /^cards-all-stock-.*\.pdf$/.test(n)) || !/Test heart: handmade clay pendant/.test(listing) || !/Size: about/.test(listing)) errs.push('cards or listing failed');
if (db.moulds.length !== 1 || db.moulds[0].stock !== 1 || db.sales.length !== 1 || db.moulds[0].group !== 'Hearts') errs.push('library/shop check failed');
// New look: Back steps to Design, then dark look screenshots of Shop and Formula
await p.click('#nav button[data-nav="shop"]');
if (!(await p.evaluate(() => window.MouldBack()))) errs.push('back did not step to the Bench');
if (await p.evaluate(() => document.body.dataset.page) !== 'bench') errs.push('back did not open the Bench');
if (await p.evaluate(() => window.MouldBack())) errs.push('back on the Bench must leave the app');
await nav('design'); await p.evaluate(() => { window.MouldBack(); }); if (await p.evaluate(() => document.body.dataset.page) !== 'create') errs.push('back did not step from Design to Create');
await nav('design');
await p.waitForTimeout(600); await p.screenshot({ path: process.argv[3] + '/17-light-design.png' });
await p.evaluate(() => { localStorage.setItem('mould.look', 'dark'); window.MouldLook(); });
await p.waitForTimeout(400);
await p.screenshot({ path: process.argv[3] + '/18-dark-design.png' });
await p.click('#nav button[data-nav="shop"]'); await p.waitForTimeout(400);
await p.screenshot({ path: process.argv[3] + '/19-dark-shop.png' });
await p.click('#nav button[data-nav="library"]'); await p.waitForTimeout(400);
await p.screenshot({ path: process.argv[3] + '/20-dark-moulds.png' });
// Old data: a saved earring design opens as a v6 pendant and its badge says (old)
await p.evaluate(() => { const db = JSON.parse(localStorage.getItem('mould.db')); const st = Object.assign({}, db.moulds[0].state || {}, { ptype: 'earring', shape: 'Heart' });
  db.moulds.push(Object.assign({}, db.moulds[0], { id: 'old1', name: 'Old earrings', state: st })); localStorage.setItem('mould.db', JSON.stringify(db)); });
await p.waitForTimeout(800);
await p.reload();
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
await listView(); await p.waitForTimeout(300);
console.log('after reload:', await p.evaluate(() => ({ db: JSON.parse(localStorage.getItem('mould.db')).moulds.map(m => m.name), shown: [...document.querySelectorAll('section')].filter(x => getComputedStyle(x).display !== 'none').map(x => x.id), items: [...document.querySelectorAll('#libList .item')].map(x => x.textContent.slice(0, 40)), err: window.__lastErr || null })));
const oldItem = p.locator('#libList .item:has-text("Old earrings")');
const badge = await oldItem.locator('.badge').first().textContent().catch(() => '');
console.log('old badge:', badge);
if (!/\(old\)/.test(badge)) errs.push('old type has no (old) badge');
console.log('old item:', await oldItem.count(), await oldItem.first().isVisible().catch(e => e.message), (await oldItem.first().innerHTML().catch(e => e.message)).slice(0, 600), '| page:', await p.evaluate(() => [...document.querySelectorAll('section')].filter(x => getComputedStyle(x).display !== 'none').map(x => x.id).join(',')));
await oldItem.first().locator('.chip:text-is("Open")').click({ timeout: 20000 }); await p.waitForTimeout(8000);
const st2 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b')));
console.log('opened old:', st2.ptype, st2.shape, '| err:', await p.textContent('#err'));
if (st2.ptype !== 'pendant' || st2.shape !== 'V6') errs.push('old design did not open as v6');
await p.screenshot({ path: process.argv[3] + '/21-old-opened.png' });
// Old designs: added once as saved v6 designs in "Old designs", never twice
await p.evaluate(() => { localStorage.setItem('seedtest', '1'); localStorage.removeItem('mould.seed'); localStorage.removeItem('mould.seed3'); localStorage.removeItem('mould.seed4'); });
const nBefore = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')).moulds.length);
for (const round of [1, 2]) {
  await p.reload();
  await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
}
const dbo = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
const olds = dbo.moulds.filter(m => m.group === 'Old designs').map(m => m.name);
console.log('old designs:', olds, 'moulds', nBefore, '->', dbo.moulds.length);
if (JSON.stringify(olds) !== '["Crosshatch disc","Kelvin wake","Bouncy spiral"]' || dbo.moulds.length !== nBefore + 28) errs.push('old designs not added once');
const newt = dbo.moulds.filter(m => m.group === 'New pattern types').length;
console.log('new pattern types:', newt);
if (newt !== 15) errs.push('new pattern types not added once');
const n40 = dbo.moulds.filter(m => m.group === 'New 40 picks').length;
console.log('new 40 picks:', n40);
if (n40 !== 10) errs.push('new 40 picks not added once');
// his Crosshatch disc printed a Random rose on its card: one-time repair puts the crosshatch formula on its card
await p.waitForFunction(() => window.MouldLib && window.MouldLib.db().moulds.some(x => x.name === 'Crosshatch disc'), null, { timeout: 30000 });
const keepX = await p.evaluate(() => { const db = JSON.parse(JSON.stringify(window.MouldLib.db())), m = db.moulds.find(x => x.name === 'Crosshatch disc');
  const keep = { text: m.text, state: m.state }; m.text = 'r = cos(7/4 theta)'; m.state = Object.assign({}, m.state, { text: m.text }); m.card = '';
  localStorage.setItem('mould.db', JSON.stringify(db)); localStorage.removeItem('mould.cardfix1'); return keep; });
await p.reload();
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
await p.waitForFunction(() => window.MouldLib && window.MouldLib.db().moulds.some(x => x.name === 'Crosshatch disc'), null, { timeout: 30000 });
const xc = await p.evaluate(() => { const ms = window.MouldLib.db().moulds, m = ms.find(x => x.name === 'Crosshatch disc'), o = ms.find(x => x.name === 'Crosshatch disc (old copy)');
  return { card: m.card, prints: window.MouldUI.formulaOf(m), line: m.state.line_mm, copy: o && o.text }; });
console.log('crosshatch card repair:', JSON.stringify(xc));
if (!/sin\(a \(x \+ y\)\)/.test(xc.prints || '')) errs.push('Crosshatch disc card still prints the wrong formula');
if (xc.copy !== 'r = cos(7/4 theta)') errs.push('the design saved in Crosshatch disc was not kept');
await p.evaluate(k => { const db = JSON.parse(localStorage.getItem('mould.db')), m = db.moulds.find(x => x.name === 'Crosshatch disc'); m.text = k.text; m.state = k.state;
  db.moulds = db.moulds.filter(x => x.name !== 'Crosshatch disc (old copy)'); localStorage.setItem('mould.db', JSON.stringify(db)); }, keepX);
await p.reload();
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
await listView(); await p.waitForTimeout(300);
for (const n of ['Crosshatch disc', 'Kelvin wake', 'Bouncy spiral']) {
  await p.locator(`#libList .item:has-text("${n}") .chip:text-is("Open")`).click(); await p.waitForTimeout(9000);
  const e = await p.textContent('#err'), st3 = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b')));
  console.log('open', n, '| err:', e, '| stat:', await p.textContent('#stat'));
  if (e.trim() || st3.shape !== 'V6') errs.push('old design did not build: ' + n + ' ' + e);
  await p.screenshot({ path: process.argv[3] + '/30-' + n.replace(/ /g, '-') + '.png' });
  await p.click('#nav button[data-nav="library"]'); await p.waitForTimeout(400);
}
// Send to GitHub: fetch is mocked, nothing goes to the network
await p.evaluate(() => {
  window.__gh = []; const realFetch = window.fetch;
  window.fetch = async (u, o = {}) => {
    if (!String(u).startsWith('https://api.github.com/')) return realFetch(u, o);   // only GitHub's API is mocked (the portrait tool downloads for real)
    const b = o.body ? JSON.parse(o.body) : null, path = u.replace('https://api.github.com/repos/joshfryart/press-moulds', '');
    window.__gh.push([o.method || 'GET', path, b && Array.isArray(b.tree) ? b.tree.map(t => t.path) : null, (o.headers || {}).Authorization]);
    const r = path === '' ? { default_branch: 'main' } : /git\/ref\//.test(path) ? { object: { sha: 'c0' } } : /git\/commits\/c0/.test(path) ? { tree: { sha: 't0' } }
      : /blobs/.test(path) ? { sha: 'b' + window.__gh.length } : /trees/.test(path) ? { sha: 't1' } : /git\/commits$/.test(path) ? { sha: 'c1' } : {};
    return new Response(JSON.stringify(r), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  MouldGH.card(); MouldGH.sync();
});
await nav('design'); await p.waitForTimeout(500);
await p.click('#steps button[data-p="save"]'); await p.fill('#dname', 'Bouncy spiral');
// no token yet: GitHub on Finish says set up and sends you to Settings, where the card is open with a token box
if ((await p.textContent('#ghFiles')).trim() !== 'GitHub: set up') errs.push('github: button does not say set up');
await p.click('#ghFiles'); await p.waitForTimeout(300);
if (await p.evaluate(() => document.body.dataset.page) !== 'settings') errs.push('github: set up did not open Settings');
if (!(await p.locator('#ghToken').isVisible())) errs.push('github: no token box in Settings');
await p.fill('#ghToken', 'test-token'); await p.click('#ghCard button:text-is("Save GitHub settings")'); await p.waitForTimeout(300);
await p.click('#setBack'); await p.waitForTimeout(300);
if (await p.evaluate(() => document.body.dataset.page) !== 'save') errs.push('github: settings Back did not return to Finish');
if ((await p.textContent('#ghFiles')).trim() !== 'GitHub') errs.push('github: button still asks for setup');
await p.click('#ghFiles'); await p.waitForFunction(() => /Sent|Not sent|Could not/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 240000 });
const ghMsg = await p.textContent('#saveMsg'), gh = await p.evaluate(() => window.__gh);
console.log('github:', ghMsg, gh.map(c => c[0] + ' ' + c[1]).join(' | '));
const ghTree = (gh.find(c => c[2]) || [])[2] || [];
console.log('github paths:', ghTree);
if ((await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')).moulds.filter(m => m.state && m.state.layers && m.state.layers.length).map(m => m.name))).some(n => /Bouncy|Kelvin|Crosshatch/.test(n))) errs.push('seeded designs picked up the mix layer');
if (!/^Sent \d+ files/.test(ghMsg)) errs.push('github send failed: ' + ghMsg);
if (!gh.length || gh[gh.length - 1][0] !== 'PATCH' || gh[gh.length - 1][1] !== '/git/refs/heads/main') errs.push('github: no branch update');
if (!ghTree.length || !ghTree.every(x => x.startsWith('prints/Bouncy-spiral/') && !/\d{8}-\d{4}/.test(x)) || !ghTree.some(x => /insert\.stl$/.test(x))) errs.push('github: bad paths');
if (!gh.every(c => c[3] === 'Bearer test-token')) errs.push('github: token not sent');
if ((await p.evaluate(() => localStorage.getItem('mould.db'))).includes('test-token')) errs.push('github token in the mould DB');
await p.screenshot({ path: process.argv[3] + '/31-github.png' });
await show('#libPlate');
if (!(await p.locator('#plateGh').count())) errs.push('plate has no Send to GitHub');
// Photo trace: a drawn picture (disc + ring) traced on the phone becomes the design
{ await nav('design'); await p.click('#steps button[data-p="design"]'); await p.waitForTimeout(400);
  const pic = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d');
    g.fillStyle = '#eee'; g.fillRect(0, 0, 320, 240); g.fillStyle = '#333'; g.beginPath(); g.arc(110, 120, 60, 0, 7); g.fill();
    g.strokeStyle = '#555'; g.lineWidth = 14; g.beginPath(); g.arc(230, 120, 45, 0, 7); g.stroke(); return c.toDataURL('image/png').split(',')[1]; });
  await p.click('#fromPhoto'); await p.waitForSelector('#pickLines', { timeout: 5000 }).catch(() => errs.push('photo pick did not show'));
  const fc2 = p.waitForEvent('filechooser');
  await p.click('#pickLines');
  await (await fc2).setFiles({ name: 'drawing.png', mimeType: 'image/png', buffer: Buffer.from(pic, 'base64') });
  await p.waitForSelector('#traceView', { timeout: 10000 }).catch(() => errs.push('trace view did not show'));
  await p.waitForTimeout(800);
  const tn = await p.textContent('#traceN').catch(() => ''); console.log('trace:', tn);
  await p.locator('#traceCard').screenshot({ path: process.argv[3] + '/32-trace.png' }).catch(() => {});
  await p.click('#traceUse');
  await p.waitForTimeout(500);
  await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b')));
  const e = await p.textContent('#err'); console.log('trace used:', st.baked && st.baked.from, st.baked && st.baked.lines.length, '| err:', e);
  if (!/^[1-9]\d* lines?$/.test(tn) || !st.baked || st.baked.from[0] !== 'Photo trace' || !st.baked.lines.length) errs.push('photo trace failed: ' + tn);
  if ((await p.evaluate(() => JSON.stringify(localStorage))).includes('data:image/png')) errs.push('trace photo kept in storage');
  await p.screenshot({ path: process.argv[3] + '/33-traced.png' }); }
// Earring section: switch to Earring, pick Cat, build the insert, save its files, then back to Pendant
{ await nav('design'); await p.click('#steps button[data-p="design"]'); await p.waitForTimeout(300);
  await p.click('#ptypeSeg button[data-t="earring"]'); await p.waitForTimeout(1500);
  await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 });
  await p.click('#steps button[data-p="shape"]'); await p.waitForTimeout(300);
  const tiles = await p.locator('#shapeCard .etile').count(), soon = await p.locator('#shapeCard .etile:disabled').count();
  console.log('earring tiles:', tiles, 'soon:', soon);
  if (tiles !== 23 || soon !== 4) errs.push('earring shape grid wrong: ' + tiles + '/' + soon);
  await p.click('#shapeCard .etile[aria-label="Cat"]'); await p.waitForTimeout(1500);
  await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 }); await p.waitForTimeout(2500);
  const est = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b'))), ee = await p.textContent('#err');
  console.log('earring:', est.ptype, est.ear, '| stat:', await p.textContent('#stat'), '| err:', ee);
  if (est.ptype !== 'ear6' || est.ear !== 'Cat') errs.push('earring not kept: ' + est.ptype + ' ' + est.ear);
  if (/fail|error|Abort/i.test(ee)) errs.push('earring preview failed: ' + ee);
  await p.screenshot({ path: process.argv[3] + '/34-earring.png' });
  await p.click('#steps button[data-p="save"]'); await p.waitForTimeout(300);
  const n0 = dl.length; await p.evaluate(() => { document.querySelector('#saveMsg').textContent = ''; });
  await p.click('#saveFiles'); await p.waitForFunction(() => /Downloaded|Could not/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 240000 });
  await p.waitForTimeout(1500);
  const edl = dl.slice(n0); console.log('earring save:', await p.textContent('#saveMsg'), edl);
  if (!edl.some(n => /-cat-earring-insert\.stl$/i.test(n))) errs.push('earring: no insert file');
  if (edl.some(n => /v6-insert|hole-rod|back-bed|logo-stamp|edge-wand/.test(n))) errs.push('earring: pendant parts saved');
  await p.screenshot({ path: process.argv[3] + '/35-earring-save.png' });
  await p.click('#nav button[data-nav="library"]'); await p.waitForTimeout(300);
  if (await p.locator('#libType .chip').count() !== 3) errs.push('moulds: no Pendants / Earrings filter');
  await p.click('#libType .chip:text-is("Earrings")'); await p.waitForTimeout(300);
  await p.screenshot({ path: process.argv[3] + '/36-moulds-earrings.png' });
  await p.click('#libType .chip:text-is("All")');
  await nav('design'); await p.click('#steps button[data-p="design"]');
  await p.click('#ptypeSeg button[data-t="pendant"]'); await p.waitForTimeout(1500);
  await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 }); await p.waitForTimeout(2500);
  const pe = await p.textContent('#err'), pst = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b')).ptype);
  console.log('back to pendant:', pst, '| err:', pe);
  if (pst !== 'pendant' || /fail|error|Abort/i.test(pe)) errs.push('switch back to pendant failed: ' + pe); }
// Draw section: blank earring and pendant, pen strokes, the drawing becomes the design, reopen it, back button
{ await nav('draw'); await p.waitForTimeout(500);
  const stroke = pts => p.evaluate(pts => { const st = document.querySelector('#pen .stage'), r = st.getBoundingClientRect(), v = MouldPen.view(), T = MouldPen.doc().T;
    const ev = (t, q) => st.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'pen', isPrimary: true, clientX: r.left + v.x + (q[0] - T.x0) / 0.05 * v.k, clientY: r.top + v.y + (T.y1 - q[1]) / 0.05 * v.k, pressure: t === 'pointerup' ? 0 : 0.6, buttons: t === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', pts[0]); for (const q of pts.slice(1)) ev('pointermove', q); ev('pointerup', pts[pts.length - 1]); }, pts);
  for (const [type, shape, R, pt] of [['ear6', 'Arch', 4, 'ear6'], ['pendant', 'Plain band', 8, 'pendant']]) {
    await nav('draw'); await p.waitForTimeout(300); await p.click(`#p-draw [data-blank="${type}"]`); await p.waitForTimeout(300);
    await p.screenshot({ path: process.argv[3] + `/37-draw-${type}.png` });
    await p.click(`#p-draw [data-shape="${shape}"]`); await p.waitForTimeout(400);
    await stroke(Array.from({ length: 50 }, (_, i) => [R * Math.cos(i * 0.25) * (1 - i / 70), -3 + R * Math.sin(i * 0.25) * (1 - i / 70)])); await p.waitForTimeout(500);
    await p.screenshot({ path: process.argv[3] + `/38-draw-room-${type}.png` });
    await p.click('#penUse'); await p.waitForTimeout(1500); await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 }); await p.waitForTimeout(1500);
    const st = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mould.v5b')); return { ptype: s.ptype, art: !!s.art, page: document.body.dataset.page, err: document.querySelector('#err').textContent }; });
    console.log('drawn', type, JSON.stringify(st)); if (st.ptype !== pt || !st.art || st.page !== 'design' || /fail|error|Abort/i.test(st.err)) errs.push('drawing did not become the design: ' + type); }
  // Evolve on that drawing: 8 kids, one saved and taken out again, one used as the design
  { const st = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mould.v5b')); return { id: s.art && s.art.id, fx: s.fx, moves: (s.moves || []).length }; }), was = await st(), saved = () => p.evaluate(() => window.MouldLib.db().moulds.filter(m => m.group === 'Evolve').map(m => [m.name, !!m.state.art, !!m.state.fx]));
    await p.click('#fromEvolve'); await p.waitForSelector('#explore', { timeout: 8000 }); await p.click('.xseg [data-m="grow"]'); await grown(); const k = await p.locator('#explore .xtile:not(.mid):not([disabled])').count(); await p.screenshot({ path: process.argv[3] + '/39-evolve-drawing.png' });
    const n0 = (await saved()).length; await p.locator('#explore .xcorn').nth(2).click(); await p.waitForFunction(() => document.querySelectorAll('#explore .xcorn.on').length === 1, null, { timeout: 60000 }); const s1 = await saved(); await p.locator('#explore .xcorn').nth(2).click(); await p.waitForTimeout(300); const n2 = (await saved()).length;
    await p.locator('#explore .xtile:not(.mid):not([disabled])').first().click(); await grown(); await p.click('#xUse'); await p.waitForFunction(() => !document.querySelector('#explore'), null, { timeout: 60000 }); await p.waitForTimeout(1500); await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 }); const now = await st(), er = await p.textContent('#err');
    console.log('evolved drawing:', k, 'kids, saved', JSON.stringify(s1.filter(q => q[1])), JSON.stringify(was), '->', JSON.stringify(now), er); if (k < 7 || s1.length !== n0 + 1 || n2 !== n0 || !s1.some(q => q[1] && !q[2]) || !now.id || now.id === was.id || now.fx || now.moves || /fail|error|Abort/i.test(er)) errs.push('evolving a drawing failed'); }
  await nav('draw'); await p.waitForTimeout(600); const n = await p.locator('#p-draw [data-rec]').count();
  await p.click('#penKeep'); await p.waitForTimeout(500); const open = await p.evaluate(() => !!MouldPen.doc()); await p.evaluate(() => MouldBack()); await p.waitForTimeout(800); const pg = await p.evaluate(() => document.body.dataset.page + (MouldPen.doc() ? ' still open' : ''));
  console.log('drawings kept:', n, '| reopened:', open, '| back to:', pg); if (n !== 2 || !open || pg !== 'draw') errs.push('Draw section flow'); }
// Rollers: built-in pattern, 3D views, a saved mould and an own drawing on the roller, print file saved
{ await nav('roller'); await p.waitForTimeout(3500); const say = () => p.evaluate(() => document.querySelector('#p-roller .stat').textContent + ' | ' + [...document.querySelectorAll('#p-roller .chk')].map(x => x.textContent).join('; ') + ' | ' + [...document.querySelectorAll('#p-roller .hint')].map(x => x.textContent).join(' '));
  await p.screenshot({ path: process.argv[3] + '/60-roller.png' }); await p.screenshot({ path: process.argv[3] + '/61-roller-all.png', fullPage: true });
  const fits = async w => { const r = await p.evaluate(() => { const cut = [...document.querySelectorAll('#p-roller button, #nav button, #p-roller .stat span, #p-roller .cap')].filter(x => x.offsetParent && x.scrollWidth > x.clientWidth + 1 && !x.querySelector('canvas')).map(x => x.textContent), c = document.querySelector('#p-roller .clay'), v = document.querySelector('#p-roller .rview').getBoundingClientRect(), t = document.querySelector('#p-roller .vtabs').getBoundingClientRect(), nav = [...document.querySelectorAll('#nav button')].map(x => Math.round(x.getBoundingClientRect().width)); let dark = 0, all = 0; const q = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < q.length; i += 4000) { all++; if (q[i] < 150) dark++; }
      return { wide: document.documentElement.scrollWidth - innerWidth, cut, clay: [c.width, c.height, dark + '/' + all], view: [v.width | 0, v.height | 0], tabs: [t.top - v.top | 0, t.width | 0], nav }; }); console.log('roller layout', w, JSON.stringify(r)); if (r.wide > 0 || r.cut.length) errs.push('roller layout ' + w + ': ' + JSON.stringify(r)); };
  const lit = async w => { const s = await p.locator('#p-roller .rview').screenshot(), n = new Set(); for (let i = 200; i < s.length; i += 97) n.add(s[i]); console.log('roller view', w, s.length, 'bytes'); if (s.length < 9000) errs.push('roller view looks empty: ' + w); };
  await fits('start'); await lit('clay');
  for (const [v, n] of [['use', 62], ['plate', 63]]) { await p.click(`#p-roller .pill[data-v="${v}"]`); await p.waitForTimeout(6000); await p.screenshot({ path: process.argv[3] + `/${n}-roller-${v}.png` }); if (/Could not/.test(await say())) errs.push('roller ' + v + ': ' + await say()); await fits(v); await lit(v); }
  await p.click('#p-roller .pill[data-v="clay"]'); await p.click('#p-roller .rt[data-pat="scallop"]'); await p.waitForTimeout(800); await p.screenshot({ path: process.argv[3] + '/64-roller-scallop.png' });
  for (const [t, n] of [['Pendants', 67], ['Earrings', 68]]) { await p.click(`#p-roller .seg button:text-is("${t}")`); await p.waitForTimeout(700); await p.screenshot({ path: process.argv[3] + `/${n}-roller-cut.png` }); const c = await p.textContent('#p-roller .cap'); console.log(c); await fits(t); if (!/Room for/.test(c)) errs.push('roller cut-outs ' + t + ': ' + c); }
  await p.click('#p-roller .seg button:text-is("Whole strip")'); await p.click('#p-roller .seg button:text-is("Words")'); await p.fill('#rollText', 'wild & slow'); await p.waitForTimeout(900); await p.screenshot({ path: process.argv[3] + '/69-roller-words.png' }); await fits('words'); console.log('roller words:', await say()); if (/Could not|empty/.test(await say())) errs.push('roller words: ' + await say());
  await p.click('#p-roller .chip:text-is("Keep this roller")'); await p.waitForTimeout(500); if (await p.evaluate(() => window.MouldLib.db().rollers.length) !== 1) errs.push('roller not kept');
  await p.click('#p-roller .seg button:text-is("My moulds")'); await p.waitForTimeout(2500); console.log('roller mould:', await say()); await p.screenshot({ path: process.argv[3] + '/65-roller-mould.png', fullPage: true }); if (/Could not|empty/.test(await say())) errs.push('roller from a mould: ' + await say()); await p.click('#p-roller .seg button:text-is("All over")'); await p.waitForTimeout(1200); console.log('roller all over:', await say()); await fits('all over'); if (/Could not|empty/.test(await say())) errs.push('roller all over: ' + await say());
  { const T = await p.evaluate(async () => { const out = [], N = document.querySelectorAll('#p-roller .rt[data-pat]').length; for (let i = 0; i < Math.min(N, 14); i++) { const b = document.querySelectorAll('#p-roller .rt[data-pat]')[i], t = performance.now(); b.click(); await new Promise(r => setTimeout(r, 60)); out.push([b.textContent, Math.round(performance.now() - t), document.querySelector('#rollSave').disabled, /fine detail|empty|Could not/.test(document.querySelector('#p-roller').innerText)]); } return out; }); console.log('roller best fit:', JSON.stringify(T)); for (const [n, , off, bad] of T) if (off || bad) errs.push('roller best fit blocked: ' + n); if (!T.length) errs.push('no moulds to try on the roller'); }      // every tapped mould must come out printable
  await p.click('#p-roller .seg button:text-is("Draw")'); await p.waitForTimeout(400); const c = p.locator('#p-roller .own'); await c.scrollIntoViewIfNeeded(); const r = await c.boundingBox(); await p.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.4); await p.mouse.down(); for (let i = 0; i < 24; i++) await p.mouse.move(r.x + r.width * (0.3 + i * 0.022), r.y + r.height * (0.45 + 0.14 * Math.sin(i / 3))); await p.mouse.up(); await p.waitForTimeout(800); await p.screenshot({ path: process.argv[3] + '/66-roller-draw.png', fullPage: true }); if (/Could not|empty/.test(await say())) errs.push('roller from a drawing: ' + await say());
  const got = p.waitForEvent('download', { timeout: 90000, predicate: d => /\.stl$/.test(d.suggestedFilename()) }).catch(() => null); await p.locator('#rollSave').scrollIntoViewIfNeeded(); await p.click('#rollSave'); const f = await got; await p.waitForTimeout(1500); console.log('roller file:', f && f.suggestedFilename(), '|', await say()); if (!f || !/^roller-.*\.stl$/.test(f.suggestedFilename())) errs.push('roller print file not saved: ' + await say());
  const got2 = p.waitForEvent('download', { timeout: 30000 }).catch(() => null); await p.evaluate(() => { for (const d of document.querySelectorAll('#p-roller details')) d.open = true; }); await p.click('#p-roller .chip:text-is("Save a small fit test")'); const f2 = await got2; console.log('roller fit test:', f2 && f2.suggestedFilename()); if (!f2) errs.push('roller fit test not saved'); await fits('open'); }
// Portrait: a drawn face (no real photo) becomes a raised portrait pendant; the photo is never stored
{ await nav('design'); await p.click('#steps button[data-p="design"]'); await p.waitForTimeout(400);
  const face = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d');
    g.fillStyle = '#8fa7b8'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#5a3d2b'; g.beginPath(); g.ellipse(300, 330, 190, 230, 0, 0, 7); g.fill();
    g.fillStyle = '#d9a982'; g.beginPath(); g.ellipse(300, 400, 160, 210, 0, 0, 7); g.fill(); g.fillRect(240, 580, 120, 140);
    g.fillStyle = '#fff'; for (const x of [235, 365]) { g.beginPath(); g.ellipse(x, 360, 30, 14, 0, 0, 7); g.fill(); }
    g.fillStyle = '#332'; for (const x of [235, 365]) { g.beginPath(); g.arc(x, 360, 10, 0, 7); g.fill(); }
    g.strokeStyle = '#a0705a'; g.lineWidth = 8; g.beginPath(); g.moveTo(300, 380); g.lineTo(285, 450); g.lineTo(312, 455); g.stroke();
    g.strokeStyle = '#9a4b4b'; g.lineWidth = 10; g.beginPath(); g.arc(300, 470, 50, 0.3, 2.8); g.stroke(); return c.toDataURL('image/png').split(',')[1]; });
  await p.click('#fromPhoto'); await p.waitForSelector('#pickPerson', { timeout: 5000 }).catch(() => errs.push('photo pick did not show'));
  await p.locator('#photoPick').screenshot({ path: process.argv[3] + '/34-photo-pick.png' }).catch(() => {});
  await p.click('#pickPerson'); await p.waitForSelector('#portraitPick', { timeout: 5000 }).catch(() => errs.push('portrait card did not show'));
  const fc3 = p.waitForEvent('filechooser'); await p.click('#portraitPick');
  await (await fc3).setFiles({ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(face, 'base64') });
  await p.waitForSelector('#portraitView', { timeout: 10000 }).catch(() => errs.push('portrait view did not show'));
  await p.waitForTimeout(600); await p.locator('#portraitCard').screenshot({ path: process.argv[3] + '/35-portrait-crop.png' }).catch(() => {});
  // own eye mark: drag the L dot a little (the photo turns to fit), lean the head, pick More detail
  await p.evaluate(() => document.querySelector('#portraitView').scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(700);   // the card's smooth scroll must end first, or the drag lands elsewhere
  { const b = await p.locator('#portraitView').boundingBox(), ex = b.x + b.width * (0.5 - 0.5 / 5.11 * 32 / 28), ey = b.y + b.height * (0.5 - 0.28 / 5.11);
    console.log('portrait drag at:', await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '#' + e.id : 'none'; }, [ex, ey]));
    await p.mouse.move(ex, ey); await p.mouse.down(); await p.mouse.move(ex + 4, ey + 12, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(200); }
  console.log('portrait tilt box:', await p.evaluate(() => { const t = document.querySelector('#portraitTilt'), r = t && t.getBoundingClientRect(); return t ? [document.body.dataset.page || '', document.querySelector('#portraitCard').className, r.width, r.height, getComputedStyle(t).display, getComputedStyle(t.parentNode).display].join(' ') : 'none'; }));
  await p.evaluate(() => { const t = document.querySelector('#portraitTilt'); t.value = '8'; t.dispatchEvent(new Event('input', { bubbles: true })); }); await p.click('#portraitCard button[data-detail="1.4"]'); await p.waitForTimeout(300);
  const pst = await p.evaluate(() => [document.querySelector('#portraitFace').textContent, document.querySelector('#portraitTiltN').textContent, document.querySelector('#portraitCard button[data-detail="1.4"]').className]);
  console.log('portrait marks:', pst.join(' | ')); if (!/Eyes marked/.test(pst[0]) || pst[1] !== '8° right' || !/\bon\b/.test(pst[2])) errs.push('portrait eye mark, tilt or detail: ' + pst.join(' | '));
  await p.locator('#portraitCard').screenshot({ path: process.argv[3] + '/35b-portrait-marked.png' }).catch(() => {});
  const t0 = Date.now(); await p.click('#portraitGo');
  await p.waitForFunction(() => document.querySelector('#portraitUse') || window.__portraitErr, null, { timeout: 420000, polling: 1000 }).catch(() => {});
  const ok = (await p.locator('#portraitUse').count()) > 0;
  const perr = await p.evaluate(() => window.__portraitErr ? String(window.__portraitErr.stack || window.__portraitErr) : '');
  console.log('portrait made:', ok, ((Date.now() - t0) / 1000).toFixed(1) + ' s', perr ? '| err: ' + perr : '');
  if (!ok || perr) errs.push('portrait failed: ' + (perr || 'no result'));
  await p.locator('#portraitCard').screenshot({ path: process.argv[3] + '/36-portrait-result.png' }).catch(() => {});
  if (ok) {   // the found details have sliders; a slider or the border redoes only the fast part
    const sl = await p.evaluate(() => [...document.querySelectorAll('#portraitLook input[type=range]')].map(e => e.id + '=' + e.value).join(' '));
    console.log('portrait sliders:', sl); if (!/portraitLook_smooth=\d+/.test(sl) || !/portraitLook_lines=\d+/.test(sl) || !/portraitLook_pupils/.test(sl)) errs.push('portrait sliders missing: ' + sl);
    const t1 = Date.now(); await p.evaluate(() => { const t = document.querySelector('#portraitLook_lines'); t.value = '90'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.click('#portraitEdge_border'); await p.waitForTimeout(600);
    const st2 = await p.evaluate(() => JSON.stringify(window.MouldPortrait.state()));
    console.log('portrait look:', ((Date.now() - t1) / 1000).toFixed(1) + ' s', st2.slice(0, 200));
    const S2 = JSON.parse(st2); if (!S2.result || S2.edge !== 'border' || S2.look.lines !== 90) errs.push('portrait slider/border: ' + st2.slice(0, 200));
    await p.locator('#portraitCard').screenshot({ path: process.argv[3] + '/36b-portrait-border.png' }).catch(() => {});
  }
  if (ok) { await p.click('#portraitUse'); await p.waitForTimeout(500);
    await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(1500);
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.v5b')));
    console.log('portrait used:', st.ptype, st.top, st.amp_mm, !!st.art);
    if (!st.art || st.ptype !== 'pendant' || st.top !== 'full') errs.push('portrait not used as design');
    await p.screenshot({ path: process.argv[3] + '/37-portrait-design.png' }); }
  const ls = await p.evaluate(() => JSON.stringify(localStorage)); if (/data:image\/(png|jpeg)/.test(ls)) errs.push('portrait photo kept in storage'); }
// the Bench line from new shape to sale, counted tap by tap, on data shaped like an older version's
try { await (await import(new URL('../../../../../tools/flow.mjs', url))).flow(b, url, process.argv[3], errs); } catch (e) { errs.push('bench flow stopped: ' + e.message.split('\n').slice(0, 3).join(' ')); }
// photos, the copy pack, Etsy drafts against a stand-in, fees and leather
try { await (await import(new URL('../../../../../tools/etsy.mjs', url))).etsy(b, url, process.argv[3], errs); } catch (e) { errs.push('etsy stopped: ' + e.message.split('\n').slice(0, 3).join(' ')); }
// Maps against made-up map services: search, frame, shape, save, credit, one source down, no internet
try { await (await import(new URL('../../../../../tools/maps.mjs', url))).maps(b, url, process.argv[3], errs); } catch (e) { errs.push('maps stopped: ' + e.message.split('\n').slice(0, 3).join(' ')); }
console.log("errors:", errs);
if (errs.length || dl.length < 3) process.exit(1);
await b.close();
