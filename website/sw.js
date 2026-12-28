/* Keeps the site working with no signal. Pages: newest from the net first, the kept copy only when offline.
   The portrait tool (38 MB, pinned to one commit, so it never changes) is downloaded once. */
const SITE = 'mould-site', TOOL = 'mould-portrait-tool';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const PINNED = /\/portrait-tool-[0-9a-f]{8}\//;
self.addEventListener('install', e => { e.waitUntil(caches.open(SITE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  if (new URL(r.url).pathname.endsWith('/etsy.html')) return;        // the Etsy sign-in's way back to the app: never kept
  if (PINNED.test(r.url)) {
    e.respondWith(caches.open(TOOL).then(async c => { const hit = await c.match(r.url); if (hit) return hit; const res = await fetch(r); if (res.ok) c.put(r.url, res.clone()).catch(() => {}); return res; }));
  } else if (r.url.startsWith(self.registration.scope)) {
    e.respondWith(caches.open(SITE).then(async c => { const key = r.mode === 'navigate' ? './' : r;
      try { const res = await fetch(r); if (res.ok) c.put(key, res.clone()).catch(() => {}); return res; } catch (err) { const hit = await c.match(key); if (hit) return hit; throw err; } }));
  }
});
