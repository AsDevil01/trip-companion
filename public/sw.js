// Keeps the app itself on the phone so it opens without signal. Trip data is saved by the app (see lib/offline.ts);
// this worker only stores the app's own files. Requests to other sites (the database, maps, photos) pass straight through.
const VERSION = 'tc-shell-v2';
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
  // Invite links: small pages that go straight on to /join/… Never saved as if they were the app.
  if (url.pathname.startsWith('/to/')) return;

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

// Trip reminders sent by the app's server (see lib/push.ts). Tapping one opens the trip.
self.addEventListener('push', (e) => {
  let m = {};
  try {
    m = e.data ? e.data.json() : {};
  } catch {
    m = { body: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(m.title || 'Trip Companion', {
      body: m.body || '',
      tag: m.tag || undefined,
      data: { url: typeof m.url === 'string' && m.url.startsWith('/') ? m.url : '/' },
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
          await c.focus();
          if ('navigate' in c) return c.navigate(url).catch(() => self.clients.openWindow(url));
          return;
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
