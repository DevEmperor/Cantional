// Service worker: keeps the app usable without a network connection.
// The file list is filled in at build time (see vite.config.ts).
const VERSION = '__VERSION__';
const PRECACHE = "__PRECACHE__";
const CACHE = 'cantional-' + VERSION;
// Text recognition and the PDF reader are loaded only when a PDF or photo is imported (about 8 MB): kept
// here once used, across app updates, under the version of the recognition files (/ocr/<version>/).
const OCR = '__OCR__';
const ON_DEMAND = 'cantional-on-demand';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // Keep the version before this one as well: a page still open with it (on a stand, for hours)
        // can then load the parts it has not opened yet, such as the editor. Older ones go.
        const older = keys
          .filter((k) => k.startsWith('cantional-') && k !== CACHE && k !== ON_DEMAND)
          .sort((a, b) => parseInt(b.slice(10), 36) - parseInt(a.slice(10), 36));
        return Promise.all(older.slice(1).map((k) => caches.delete(k)));
      })
      // Recognition files of an earlier version go.
      .then(() => caches.open(ON_DEMAND))
      .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => new URL(r.url).pathname.startsWith('/ocr/') && !new URL(r.url).pathname.startsWith(OCR)).map((r) => c.delete(r)))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    // Network first for pages, so updates arrive; the cached shell when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/', copy));
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || new Response('Offline', { status: 503 }))),
    );
    return;
  }
  // Built files have hashed names: cache first. Those not in the first visit (the PDF reader, text
  // recognition) are kept once fetched, so a second import works offline too.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && (url.pathname.startsWith('/ocr/') || url.pathname.startsWith('/assets/'))) {
            const copy = res.clone();
            caches.open(url.pathname.startsWith('/ocr/') ? ON_DEMAND : CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
