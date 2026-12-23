/* The website version of Mould Maker: what the Android app did for the page, done by the browser.
   Loaded before the page's own scripts. build.py points the page's file saving here. */
(function () {
'use strict';
const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = TABLE[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
// plain zip, no squeezing: browsers block or ask about several downloads at once, so a set goes as one file
function zip(files) {
  const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  const parts = [], dir = []; let at = 0, dirLen = 0;
  for (const [name, , data] of files) {
    const n = new TextEncoder().encode(name), sum = crc(data);
    const head = (sig, extra) => { const b = new Uint8Array((extra ? 46 : 30) + n.length), v = new DataView(b.buffer); let o = 0; const s = x => { v.setUint16(o, x, true); o += 2; }, l = x => { v.setUint32(o, x, true); o += 4; };
      l(sig); if (extra) s(20); s(20); s(0x0800); s(0); s(time); s(date); l(sum); l(data.length); l(data.length); s(n.length); s(0); if (extra) { s(0); s(0); s(0); l(0); l(at); } b.set(n, o); return b; };
    const a = head(0x04034b50, false), c = head(0x02014b50, true);
    dir.push(c); dirLen += c.length; parts.push(a, data); at += a.length + data.length;
  }
  const e = new Uint8Array(22), v = new DataView(e.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, dirLen, true); v.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e], { type: 'application/zip' });
}
function download(blob, name) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; a.style.display = 'none'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120000);
}
function save(files) {
  if (files.length === 1) { const [name, mime, data] = files[0]; download(new Blob([data], { type: mime }), name); return 'Downloaded ' + name; }
  const main = (files.find(f => /plate|insert/.test(f[0])) || files[0])[0].replace(/\.[^.]+$/, '') + '.zip';
  download(zip(files), main); return `Downloaded ${main} with ${files.length} files in it`;
}
function send(files, how) {                 // same call as the app's: false saves, true shares, 'backup' is the app's daily copy
  if (how === 'backup') return '';
  if (how !== true) { if (/^mould-maker-backup-/.test(files[0][0])) { try { localStorage.setItem('mould.weblast', new Date().toISOString()); } catch (e) {} const n = document.querySelector('#autoNote'); if (n) n.textContent = lastBackup(); } return save(files); }
  let list = null; try { list = files.map(([n, t, d]) => new File([d], n, { type: t })); } catch (e) {}
  if (!list || !navigator.canShare || !navigator.canShare({ files: list })) return 'This browser cannot share these files. ' + save(files) + '.';
  navigator.share({ files: list }).catch(e => { if (e.name !== 'AbortError') { const m = save(files); if (window.MouldUI) window.MouldUI.toast(m); } });
  return '';
}
function lastBackup() {
  const t = localStorage.getItem('mould.weblast'); if (!t) return 'No backup saved from this browser yet.';
  return 'Last backup from this browser: ' + new Date(t).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) + '.';
}
window.MouldWeb = { send, lastBackup, zip };

// Back: close a sheet or step back in the page, as in the app; at the Bench it leaves the site
addEventListener('load', () => {
  history.pushState({ mould: 1 }, '');
  addEventListener('popstate', () => { if (window.MouldBack && window.MouldBack()) history.pushState({ mould: 1 }, ''); else history.back(); });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});      // ask the browser not to clear the moulds when space is short
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
});
})();
