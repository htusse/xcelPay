/* XcelPay offline support: the app shell and its files are cached, so XcelPay opens without
   a connection. Pages always try the network first, so a new version shows as soon as it is online. */
const VERSION = 'xcelpay-v1';
const SHELL = `${VERSION}-shell`;
const FILES = `${VERSION}-files`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './index.html', './manifest.json', './favicon.ico', './logo192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: network first, falling back to the cached app shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Built files have content hashes in their names, so a cached copy never goes stale.
  if (url.pathname.includes('/static/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(FILES).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  // Everything else (icons, manifest): cached copy straight away, refreshed in the background.
  event.respondWith(
    caches.match(req).then((hit) => {
      const live = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(FILES).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || live;
    })
  );
});
