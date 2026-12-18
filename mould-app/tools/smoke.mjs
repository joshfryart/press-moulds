// Page smoke test: loads the built mould page in headless Chrome, builds Disc and Heart parts, saves files, keeps a mould, records a sale, writes 6 screenshots.
// Usage: node tools/smoke.mjs app/src/main/assets/mould/index.html OUTDIR
import { chromium } from 'playwright';
const url = 'file://' + process.argv[2];
const b = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ acceptDownloads: true, viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(url);
await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
console.log('stat:', await p.textContent('#stat'), '| err:', await p.textContent('#err'));
await p.screenshot({ path: process.argv[3] + '/1-formula.png' });
await p.click('.vtabs .pill[data-v="half"]'); await p.waitForTimeout(8000);
await p.screenshot({ path: process.argv[3] + '/2-half.png' });
await p.click('#steps button[data-p="shape"]'); await p.click('#shapeCard .chip:text-is("Heart")'); await p.waitForTimeout(15000);
console.log('heart err:', await p.textContent('#err'));
await p.screenshot({ path: process.argv[3] + '/3-heart-half.png' });
await p.click('#steps button[data-p="save"]');
const dl = []; p.on('download', d => dl.push(d.suggestedFilename()));
await p.click('#saveFiles'); await p.waitForFunction(() => /Downloaded|Could not/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 180000 });
await p.waitForTimeout(1500);
console.log('save:', await p.textContent('#saveMsg'), dl);
await p.screenshot({ path: process.argv[3] + '/4-save.png' });
// Moulds: keep this design; Shop: add 2 pieces, sell 1
await p.click('#steps button[data-p="library"]');
await p.fill('#libSave input[placeholder="Name"]', 'Test heart');
await p.fill('#libSave input[placeholder="Group"]', 'Hearts');
await p.click('#libSave button.big.alt');
await p.waitForSelector('#libList .item');
await p.screenshot({ path: process.argv[3] + '/5-moulds.png' });
await p.click('#steps button[data-p="shop"]');
const more = p.locator('#shopStock .item .step').first().locator('button[aria-label="More"]');
await more.click(); await more.click();
await p.click('#shopSale .chip:text-is("Record sale")');
await p.waitForTimeout(500);
const db = await p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
console.log('moulds:', db.moulds.map(m => `${m.name}/${m.group} stock ${m.stock}`), 'sales:', db.sales.length);
await p.screenshot({ path: process.argv[3] + '/6-shop.png', fullPage: true });
// Pendant cards: set a card formula, make the jewelry-tag and flat PDFs
await p.click('#steps button[data-p="library"]');
await p.click('#libList .chip:text-is("Edit")');
await p.fill('#libList textarea[placeholder^="e.g."]', 'z = e^{πik/12}(0.58 + 0.42 cos t + 0.15i sin t)');
await p.click('#libList .chip:text-is("Save changes")');
await p.waitForTimeout(800);
if ((await p.textContent('#libCards')).includes('[object')) errs.push('cards list shows [object]');
await p.locator('#libCards').screenshot({ path: process.argv[3] + '/7-cards.png' });
for (const k of ['tag', 'flat']) {
  if (k === 'flat') { await p.click('#libCards .chip:has-text("Flat")'); await p.waitForTimeout(500); }
  const wait = p.waitForEvent('download', { timeout: 60000 });
  await p.click('#libCards button.big');
  const d = await wait; await d.saveAs(process.argv[3] + '/card-' + k + '.pdf');
  console.log('card file:', d.suggestedFilename());
}
if (db.moulds.length !== 1 || db.moulds[0].stock !== 1 || db.sales.length !== 1 || db.moulds[0].group !== 'Hearts') errs.push('library/shop check failed');
console.log("errors:", errs);
if (errs.length || dl.length < 3) process.exit(1);
await b.close();
