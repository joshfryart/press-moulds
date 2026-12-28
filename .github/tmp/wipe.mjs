// does a page's storage survive a reload? old app vs new app, many times
import { chromium } from 'playwright';
const [, , name, file, mode] = process.argv, url = 'file://' + file;
const b = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
console.log(name, mode, 'chrome', b.version());
b.on('disconnected', () => console.log('browser gone'));
let bad = 0, n = 0; const end = Date.now() + 150000;
while (Date.now() < end && n < 400) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
  if (mode === 'seeded') await ctx.addInitScript(() => { for (const k of ['mould.seed', 'mould.seed3', 'mould.seed4']) localStorage.setItem(k, '1'); });
  if (mode === 'guard') await ctx.addInitScript(() => { if (location.protocol !== 'file:' || sessionStorage.getItem('t')) return; sessionStorage.setItem('t', '1'); for (const k of ['mould.seed', 'mould.seed3', 'mould.seed4']) localStorage.setItem(k, '1'); });
  const p = await ctx.newPage(); if (mode === 'side') { await p.goto('file:///tmp/pw/blank.html'); await p.evaluate(() => { for (const k of ['mould.seed', 'mould.seed3', 'mould.seed4']) localStorage.setItem(k, '1'); }); }
  if (mode === 'read') await ctx.addInitScript(() => { localStorage.getItem('zzz'); });
  p.on('crash', () => console.log('page crash'));
  const up = () => p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && window.MouldUI.ready(), null, { timeout: 120000 });
  const wait = [0, 0, 50, 400, 1500][n % 5];
  await p.goto(url); await up();
  const a = await p.evaluate(() => { localStorage.setItem('probe.a', 'x'); localStorage.setItem('probe.big', 'y'.repeat(20000)); return Object.keys(localStorage).length; });
  if (wait) await p.waitForTimeout(wait);
  await p.reload();
  const first = await p.evaluate(() => [localStorage.getItem('probe.a'), Object.keys(localStorage).length]);
  await up(); const later = await p.evaluate(() => [localStorage.getItem('probe.a'), Object.keys(localStorage).length]);
  n++; if (first[0] !== 'x' || later[0] !== 'x') { bad++; console.log(name, mode, 'LOST try', n, 'wait', wait, 'before', a, 'after', first, later); }
  await ctx.close();
}
console.log('RESULT', name, mode, process.env.TAG, bad, 'lost of', n); await b.close();
