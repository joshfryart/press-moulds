import { chromium } from 'playwright';
const url = 'file://' + process.argv[2], O = process.argv[3];
const b = await chromium.launch({ channel: 'chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
const T0 = Date.now(), log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a);
async function phone(scheme, setup) {
  const c = await b.newContext({ viewport: { width: 412, height: 840 }, deviceScaleFactor: 2, colorScheme: scheme || 'light', hasTouch: true, isMobile: true }), p = await c.newPage();
  p.on('pageerror', e => { errs.push(e.message); log('ERR', e.message); }); p.on('console', m => { if (m.type() === 'error') log('console', m.text()); });
  await p.goto(url); await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && document.querySelector('#stat')?.textContent.length > 0, null, { timeout: 120000 });
  return p;
}
const step = async (n, f) => { try { await f(); log('ok', n); } catch (e) { log('FAIL', n, e.message.split('\n')[0]); errs.push(n); } };
const p = await phone('light');
const shot = (n, q = p) => q.screenshot({ path: `${O}/${n}.png` });
const grown = (q = p) => q.waitForFunction(() => document.querySelectorAll('#explore .xtile').length === 9 && !document.querySelector('#explore .xtile.wait'), null, { timeout: 90000 });
const far = (v, q = p) => q.evaluate(v => { const r = document.querySelector('#xFar'); r.value = v; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); }, v);
const kid = (i, q = p) => q.locator('#explore .xtile:not(.mid):not([disabled])').nth(i).tap();
const evo = (q = p) => q.evaluate(() => JSON.parse(localStorage.getItem('mould.db')).moulds.filter(m => m.group === 'Evolve').map(m => m.name));
const must = (c, m) => { if (!c) throw new Error(m); };
import { readFileSync } from 'fs';
const art = JSON.parse(readFileSync('lab-art.json', 'utf8')), ready = q => q.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 });
const load = async q => { await q.evaluate(a => window.MouldUI.useArt(a, { amp: 0.6 }), art); await q.waitForTimeout(1200); await ready(q); }, tab = async (m, q = p) => { await q.tap(`.xseg [data-m="${m}"]`); await q.waitForTimeout(700); };
const cnt = () => p.evaluate(() => window.MouldLib.db().moulds.filter(m => m.group === 'Evolve').map(m => [m.name, !!m.state.art, !!m.state.fx, !!m.state.art && m.state.art.id]));
const slide = (sel, i, v) => p.locator(sel).nth(i).evaluate((r, v) => { r.value = +r.min + (r.max - r.min) * v; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); }, v);
await step('earlier glide', async () => { await load(p); await p.tap('#fromEvolve'); await grown(); await p.tap('.xseg [data-m="glide"]'); await p.waitForTimeout(500); await p.tap('#xUse'); await p.waitForTimeout(1500); await load(p); });
await step('smoke block', async () => { const process = { argv: [0, 0, 0, O] };
  { const st = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mould.v5b')); return { id: s.art && s.art.id, fx: s.fx, moves: (s.moves || []).length }; }), was = await st(), saved = () => p.evaluate(() => window.MouldLib.db().moulds.filter(m => m.group === 'Evolve').map(m => [m.name, !!m.state.art, !!m.state.fx]));
    await p.click('#fromEvolve'); await p.waitForSelector('#explore', { timeout: 8000 }); await p.click('.xseg [data-m="grow"]'); await grown(); const k = await p.locator('#explore .xtile:not(.mid):not([disabled])').count(); await p.screenshot({ path: process.argv[3] + '/39-evolve-drawing.png' });
    const n0 = (await saved()).length; await p.locator('#explore .xcorn').nth(2).click(); await p.waitForFunction(() => document.querySelectorAll('#explore .xcorn.on').length === 1, null, { timeout: 60000 }); const s1 = await saved(); await p.locator('#explore .xcorn').nth(2).click(); await p.waitForTimeout(300); const n2 = (await saved()).length;
    await p.locator('#explore .xtile:not(.mid):not([disabled])').first().click(); await grown(); await p.click('#xUse'); await p.waitForFunction(() => !document.querySelector('#explore'), null, { timeout: 60000 }); await p.waitForTimeout(1500); await p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none', null, { timeout: 120000 }); const now = await st(), er = await p.textContent('#err');
    console.log('evolved drawing:', k, 'kids, saved', JSON.stringify(s1.filter(q => q[1])), JSON.stringify(was), '->', JSON.stringify(now), er); if (k < 7 || s1.length !== n0 + 1 || n2 !== n0 || !s1.some(q => q[1] && !q[2]) || !now.id || now.id === was.id || now.fx || now.moves || /fail|error|Abort/i.test(er)) errs.push('evolving a drawing failed'); }
});
log(errs.length ? 'ERRORS ' + JSON.stringify(errs) : 'ALL OK'); await b.close();
