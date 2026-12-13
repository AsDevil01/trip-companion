// Keeps the app itself on the phone so it opens without signal. Trip data is saved by the app (see lib/offline.ts);
// this worker only stores the app's own files. Requests to other sites (the database, maps, photos) pass straight through.
const VERSION = 'tc-shell-v1';
const SHELL = ['/', '/manifest.json', '/icons/icon-192.png', '/apple-touch-icon.png'];
const MAX_FILES = 80;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Old code bundles pile up after each update; keep the newest few dozen files.
async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_FILES; i++) await cache.delete(keys[i]);
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  // Pages: the newest from the network when it answers in time, else the saved app.
  if (req.mode === 'navigate') {
    e.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const live = fetch(req).then((res) => {
          if (res && res.ok) cache.put('/', res.clone());
          return res;
        });
        live.catch(() => {});
        try {
          return await Promise.race([live, timeout(6000)]);
        } catch {
          // Slow or no signal: the saved app, or keep waiting if nothing is saved yet.
          const saved = await cache.match('/');
          if (saved) return saved;
          return live.catch(() => Response.error());
        }
      })(),
    );
    return;
  }

  // Code, fonts and images have their content in their name, so a saved copy is always right.
  const fixed = url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/') || /\.(js|css|woff2?|ttf|otf|png|jpg|jpeg|svg|webp|ico)$/.test(url.pathname);
  if (fixed) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok) {
          await cache.put(req, res.clone());
          trim(cache);
        }
        return res;
      })(),
    );
  }
});

// The app asks how much is saved, to show it on the You tab.
self.addEventListener('message', (e) => {
  if (e.data === 'tc-status') {
    caches
      .open(VERSION)
      .then((c) => c.keys())
      .then((k) => e.source && e.source.postMessage({ type: 'tc-status', files: k.length }));
  }
});
