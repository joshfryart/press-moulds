// Website check: serves the built site under /press-moulds/ as GitHub does, then uses it the way a visitor would.
// Usage: node test.mjs SITEDIR OUTDIR chromium|webkit|firefox phone|desktop
import * as pw from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; const { serve: mapHosts, HOSTS } = await import(process.env.MAP_FIXTURES || '../mould-app/tools/map-fixtures.mjs');
const [, , site, out, engine, size] = process.argv; fs.mkdirSync(out, { recursive: true });
const MIME = { wasm: 'application/wasm', html: 'text/html; charset=utf-8', js: 'text/javascript', webmanifest: 'application/manifest+json', png: 'image/png', txt: 'text/plain' };
const serve = port => new Promise(ok => { const s = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]).replace(/^\/press-moulds\//, ''); if (!f || f.endsWith('/')) f += 'index.html';
  const file = path.join(site, f); if (!file.startsWith(site) || !fs.existsSync(file)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[file.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(file).pipe(r); }); s.listen(port, '127.0.0.1', () => ok(s)); });
let server = await serve(8123); const url = 'http://localhost:8123/press-moulds/';
const errs = [], must = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) errs.push(what); };
const b = await pw[engine].launch(engine === 'chromium' ? { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] } : engine === 'firefox' ? { headless: false, firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': false } } : {});
const view = size === 'phone' ? { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, ...(engine === 'firefox' ? {} : { isMobile: true, hasTouch: true }) } : { viewport: { width: 1280, height: 800 } };
const ctx = await b.newContext({ acceptDownloads: true, colorScheme: 'light', ...view }); ctx.setDefaultTimeout(60000);
let p = await ctx.newPage(), quiet = false, mapsOpen = false;      // only the Maps page may ask another site, and only the map services
const listen = q => { q.on('request', r => { if (/^http/.test(r.url()) && !r.url().startsWith(url) && !(mapsOpen && HOSTS.test(r.url()))) errs.push('asks another site: ' + r.url()); }); q.on('pageerror', e => errs.push('page error: ' + e.message)); q.on('console', m => { if (m.type() === 'error' && !quiet) errs.push('console: ' + m.text()); }); }; listen(p);
const snap = async n => { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${engine}-${size}-${n}.jpg`, type: 'jpeg', quality: 80 });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) errs.push(`${n}: page is ${wide}px too wide`); };
const up = () => p.waitForFunction(() => document.querySelector('#busy')?.style.display === 'none' && window.MouldUI?.ready(), null, { timeout: 180000 });
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('mould.db')));
const nav = async n => { await p.click(`#nav button[data-nav="${n}"]`); await p.waitForTimeout(400); };
const show = async s => { await p.evaluate(x => window.MouldNav.reveal(x), s); await p.waitForTimeout(400); };
const grab = async (act, name) => { const w = p.waitForEvent('download', { timeout: 300000 }); await act(); const d = await w, f = `${out}/${engine}-${size}-${name || d.suggestedFilename()}`; await d.saveAs(f); return { name: d.suggestedFilename(), file: f, size: fs.statSync(f).size }; };
const names = f => execFileSync('python3', ['-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print("\\n".join(z.namelist()))', f]).toString().trim().split('\n');
const step = async (what, fn) => { console.log('--', what); try { await fn(); } catch (e) { errs.push(what + ': ' + String(e.message).split('\n')[0]); console.log('FAIL', what, e.message.slice(0, 400)); await p.screenshot({ path: `${out}/${engine}-${size}-FAIL-${what.replace(/\W+/g, '-')}.jpg`, type: 'jpeg' }).catch(() => {}); } };

await step('open', async () => { await p.goto(url); await up(); must(await p.evaluate(() => document.body.dataset.page) === 'bench', 'opens on the Bench'); await snap('1-bench'); });
await step('design', async () => {
  await nav('create'); await snap('2-create'); await p.click('#createLast .go'); await p.waitForTimeout(3000);
  must(!(await p.textContent('#err')).trim(), 'design has no error'); must(/\d/.test(await p.textContent('#stat')), 'design is measured: ' + await p.textContent('#stat'));
  const why = await p.evaluate(() => { const c = document.createElement('canvas'); let m = ''; c.addEventListener('webglcontextcreationerror', e => m = e.statusMessage); return c.getContext('webgl') ? 'WebGL on' : 'WebGL off: ' + m; }); console.log(why);
  const shades = await p.evaluate(async () => { const c = document.querySelector('#cv'), g = c.getContext('webgl'); if (!g || g.isContextLost()) return 0; const px = new Uint8Array(4), s = new Set(); for (let i = 1; i < 20; i++) for (let k = 1; k < 20; k++) { g.readPixels(c.width * i / 20 | 0, c.height * k / 20 | 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); s.add(px.join()); } return s.size; });
  must(shades > 5, `3D view is drawn (${shades} shades)`); await snap('3-design'); });
await step('save print files', async () => {
  await p.click('#steps button[data-p="save"]'); await p.waitForTimeout(500);
  const d = await grab(() => p.click('#saveFiles')); must(/\.zip$/.test(d.name), 'print files come as one zip: ' + d.name + ' ' + d.size);
  const n = names(d.file); console.log(n.join(', ')); for (const w of [/insert\.stl$/, /bottom-half\.stl$/, /notes\.txt$/]) must(n.some(x => w.test(x)), 'zip has ' + w); await snap('4-saved'); });
await step('keep and stock', async () => {
  const n0 = (await db()).moulds.length; await p.fill('#libSave input[placeholder="Name"]', 'Web test'); await p.fill('#libSave input[placeholder="Group"]', 'Tests'); await p.click('#libSave button.big.alt'); await p.waitForTimeout(600);
  must((await db()).moulds.length === n0 + 1, `mould kept (${n0} to ${n0 + 1})`); await nav('library'); await p.waitForTimeout(2500); await snap('5-moulds'); });
await step('mould page and card', async () => {
  await p.click('#libView .chip:text-is("List")'); await p.fill('#libFind', 'Web test'); await p.waitForTimeout(500); await p.locator('#libList .chip:text-is("Stock and sales")').first().click(); await p.waitForSelector('#mouldPage #mpTabs'); await snap('6-mould');
  await p.click('#mouldPage .act:has-text("Card")'); await p.waitForSelector('#sheet #cardMake'); await p.waitForTimeout(400); await snap('7-card');
  const d = await grab(() => p.click('#cardMake')); must(/\.pdf$/.test(d.name) && fs.readFileSync(d.file).subarray(0, 5).toString() === '%PDF-', 'card PDF saved: ' + d.name);
  if (!(await p.locator('#sheet').count())) await p.click('#mouldPage .act:has-text("Card")'); await p.waitForSelector('#sheet'); await p.goBack(); await p.waitForTimeout(500); must(!(await p.locator('#sheet').count()), 'browser Back closes the sheet'); await p.goBack(); await p.waitForTimeout(500); must(await p.evaluate(() => document.body.dataset.page) === 'library', 'second Back returns to Moulds'); });
await step('no name or town', async () => {
  must(await p.evaluate(() => !/josh ?fry|joshua|grand bay|westfield/i.test(document.documentElement.outerHTML)), 'no name or town in the page');
  const pic = await p.evaluate(() => { const F = window.MouldCards.FORMATS, k = ['tag', 'flat', 'sheet'], c = document.createElement('canvas'); c.width = 80 + k.reduce((a, x) => a + F[x].W + 40, 0); c.height = 80 + Math.max(...k.map(x => F[x].H)); const g = c.getContext('2d'); g.fillStyle = '#999'; g.fillRect(0, 0, c.width, c.height); let x = 40;
    for (const n of k) { g.save(); g.translate(x, 40); if (F[n].kraft) { g.fillStyle = '#C9A57A'; g.fillRect(0, 0, F[n].W, F[n].H); } window.MouldCards.drawCard(g, F[n], 'Five petal', 'r = 1 + 0.5 cos(5θ)'); g.restore(); x += F[n].W + 40; } return c.toDataURL('image/jpeg', 0.85).split(',')[1]; });
  fs.writeFileSync(`${out}/${engine}-${size}-13-cards.jpg`, Buffer.from(pic, 'base64')); });
// its own window with no service worker: behind one, Safari's engine goes past the made-up answers to the real map services
await step('maps', async () => { const c3 = await b.newContext({ ...view, serviceWorkers: 'block' }), old = p; c3.setDefaultTimeout(60000); mapsOpen = true; await mapHosts(c3, { log: [] }); p = await c3.newPage(); listen(p); try { await p.goto(url); await up(); await nav('create'); await p.click('#p-create [data-door="maps"]'); await p.fill('#mapsQ', 'Testhaven'); await p.click('#mapsFind'); await p.waitForSelector('#mapsRes button'); await p.locator('#mapsRes button').first().click(); await p.waitForFunction(() => { const v = window.MouldMaps.view(); return v.waiting === 0 && v.miss === 0; }); await snap('14-maps');
  await p.click('#mapsGo'); await p.waitForSelector('#mapsClay'); await snap('15-maps-clay'); const n = (await db()).moulds.length; await p.click('#mapsSave'); await p.waitForTimeout(500); const m = (await db()).moulds.find(m => m.name === 'Testhaven'); must((await db()).moulds.length === n + 1 && !!m.state.art.map, 'a place is saved with its map credit');
  await p.goBack(); await p.waitForTimeout(500); must(await p.locator('#mapsCv').isVisible(), 'browser Back goes from the clay to the map'); await p.goBack(); await p.waitForTimeout(500); must(await p.evaluate(() => document.body.dataset.page) === 'create', 'then back to Create'); } finally { await c3.close(); p = old; mapsOpen = false; } });
await step('evolve', async () => { await nav('create'); await p.click('#p-create [data-door="evolve"]');
  await p.waitForFunction(() => document.querySelectorAll('#explore .xtile').length === 9 && !document.querySelector('#explore .xtile.wait'), null, { timeout: 180000 }); await snap('8-evolve');
  await p.goBack(); await p.waitForTimeout(500); must(await p.locator('#nav').isVisible() && p.url() === url, 'browser Back leaves Evolve and stays on the site'); });
await step('photo trace and portrait card', async () => { await nav('create'); await p.click('#createLast .go'); await p.click('#steps button[data-p="design"]'); await p.click('#fromPhoto'); await p.waitForSelector('#pickPerson'); await p.click('#pickPerson'); await p.waitForSelector('#portraitPick');
  if (engine === 'firefox') return;                 // the depth tool is slow; Chrome and Safari cover it
  const face = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); const el = (x, y, a, d, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, d, 0, 0, 7); g.fill(); };
    g.fillStyle = '#8fa7b8'; g.fillRect(0, 0, 600, 800); el(300, 330, 190, 230, '#5a3d2b'); el(300, 400, 160, 210, '#d9a982'); g.fillRect(240, 580, 120, 140); for (const x of [235, 365]) { el(x, 360, 30, 14, '#fff'); el(x, 360, 10, 10, '#332'); } el(300, 440, 22, 14, '#a0705a'); el(300, 500, 50, 9, '#9a4b4b'); return c.toDataURL('image/png').split(',')[1]; });
  const fc = p.waitForEvent('filechooser'); await p.click('#portraitPick'); await (await fc).setFiles({ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(face, 'base64') }); await p.waitForSelector('#portraitView');
  const t = Date.now(); await p.click('#portraitGo'); await p.waitForFunction(() => document.querySelector('#portraitUse') || window.__portraitErr, null, { timeout: 600000, polling: 1000 });
  must(await p.locator('#portraitUse').count() > 0, `portrait made from a photo in ${((Date.now() - t) / 1000).toFixed(0)} s ` + await p.evaluate(() => window.__portraitErr ? String(window.__portraitErr) : '')); await snap('9-portrait'); });
let backup;
await step('backup', async () => { await show('#libBackup'); await snap('10-backup'); backup = await grab(() => p.click('#libBackup button:has-text("Save a backup file")')); must(/^mould-maker-backup-\d+\.json$/.test(backup.name), 'backup saved: ' + backup.name); await p.waitForTimeout(300); must(/Last backup from this browser/.test(await p.textContent('#autoNote')), 'last backup date shows'); });
await step('reload keeps it', async () => { await p.reload(); await up(); must((await db()).moulds.some(m => m.name === 'Web test'), 'mould still there after reload'); });
await step('offline', async () => { await p.waitForFunction(async () => { const c = await caches.open('mould-site'); return !!(await c.match('./')); }, null, { timeout: 60000 }); await p.reload(); await up();
  quiet = true; server.closeAllConnections(); await new Promise(r => server.close(r)); await p.reload(); await up(); must(await p.locator('#p-bench').isVisible(), 'opens with no connection'); server = await serve(8123); await p.waitForTimeout(500); quiet = false; });
await step('restore in a clean browser', async () => { const c2 = await b.newContext({ ...view }); c2.setDefaultTimeout(60000); const old = p; p = await c2.newPage(); listen(p); await p.goto(url); await up();
  must(!(await db())?.moulds?.some(m => m.name === 'Web test'), 'a new visitor does not see it'); await show('#libBackup'); await p.setInputFiles('#importFile', backup.file); await p.waitForTimeout(1500); must((await db()).moulds.some(m => m.name === 'Web test'), 'restore brings it back'); { const m = (await db()).moulds; must(m.length === new Set(m.map(x => x.name + x.text)).size, `no mould shows twice after restore (${m.length})`); }
  await p.evaluate(() => { localStorage.setItem('mould.look', 'dark'); window.MouldLook(); }); await nav('library'); await p.waitForTimeout(2500); await snap('11-dark-moulds'); await nav('shop'); await snap('12-dark-sell'); await c2.close(); p = old; });
await b.close(); server.close();
console.log(errs.length ? 'PROBLEMS:\n' + [...new Set(errs)].join('\n') : 'All good'); process.exit(errs.length ? 1 : 0);
