import { chromium } from 'playwright';
const url = 'file://' + process.argv[2], b = await chromium.launch({ channel: 'chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let n = 0, ses = 0, nam = 0; const end = Date.now() + 200000;
while (Date.now() < end) { const ctx = await b.newContext(); await ctx.addInitScript(() => { window.__s = sessionStorage.getItem('t'); window.__n = window.name; }); const p = await ctx.newPage(); await p.goto(url);
  const up = () => p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && window.MouldUI.ready(), null, { timeout: 120000 }); await up();
  await p.evaluate(() => { sessionStorage.setItem('t', 'x'); window.name = 'x'; }); await p.waitForTimeout([0, 300, 1000][n % 3]); await p.reload(); await up();
  const r = await p.evaluate(() => [window.__s, window.__n]); n++; if (r[0] !== 'x') ses++; if (r[1] !== 'x') nam++; await ctx.close(); }
console.log('RESULT session lost', ses, 'window.name lost', nam, 'of', n); await b.close();
