/* Play Lab offline worker. Keeps a copy of every file the app needs on this device, so the app
   opens and runs with no service. VERSION changes whenever one of those files changes; the browser
   then fetches the new set in the background and the app offers to reload. */
const VERSION = '2bd54a009a82';
const CACHE = 'playlab-' + VERSION;
const FILES = ['./', 'sync.js', 'manifest.webmanifest', 'vendor/fonts.css', 'vendor/jspdf.umd.min.js', 'vendor/three.min.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'vendor/fonts/barlow-latin-400-normal.woff2', 'vendor/fonts/barlow-latin-500-normal.woff2', 'vendor/fonts/barlow-latin-600-normal.woff2', 'vendor/fonts/barlow-latin-700-normal.woff2', 'vendor/fonts/big-shoulders-display-latin-600-normal.woff2', 'vendor/fonts/big-shoulders-display-latin-800-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('playlab-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const shell = () => caches.match('./', { cacheName: CACHE });
  /* The server pages (sync, connecting a device) always go to the network. With no service, show the app. */
  if (/\.php$/.test(url.pathname)) {
    if (req.mode === 'navigate') e.respondWith(fetch(req).catch(shell));
    return;
  }
  if (req.mode === 'navigate') { e.respondWith(shell().then(r => r || fetch(req))); return; }
  e.respondWith(caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then(r => r || fetch(req)));
});
