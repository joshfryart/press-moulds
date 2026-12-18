// Page smoke test: loads the built mould page in headless Chrome, builds Disc and Heart parts, saves files, writes 4 screenshots.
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
console.log("errors:", errs);
if (errs.length || dl.length < 3) process.exit(1);
await b.close();
