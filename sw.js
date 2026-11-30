'use strict';
const CACHE = 'the-list-v39';

self.addEventListener('install', e => {
  // cache:'reload' bypasses the browser's HTTP cache so a new version never
  // stores a stale copy of the page.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(
    ['index.html', 'icon-192.png'].map(u => new Request(u, { cache: 'reload' }))
  )));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  return self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Only serve/cache same-origin requests (app shell).
  // External API calls (GitHub, fonts, CDN) go straight to network — no SW cache.
  if (!e.request.url.startsWith(self.location.origin)) return;
  // Live data must always come from the network (and not pile up in the cache).
  if (new URL(e.request.url).pathname.endsWith('/data.json')) return;
  // The page itself: network first (always the latest version when online),
  // cached copy only when offline.
  const isPage = e.request.mode === 'navigate' ||
    new URL(e.request.url).pathname.endsWith('.html');
  if (isPage) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' }).then(resp => {
        if (resp && resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE).then(c => c.put('index.html', clone));
        }
        return resp;
      }).catch(() => caches.match('index.html'))
    );
    return;
  }
  // Icons and other static files: cache first.
  e.respondWith(
    caches.match(e.request).then(cached => {
      return cached || fetch(e.request).then(resp => {
        if (!resp || resp.status !== 200 || resp.type === 'opaque') return resp;
        const clone = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
        return resp;
      });
    })
  );
});

// ── PUSH NOTIFICATION HANDLER ──
self.addEventListener('push', e => {
  const data = e.data ? e.data.json() : {};
  e.waitUntil(
    self.registration.showNotification(data.title || 'THE LIST 📈', {
      body:     data.body  || '',
      icon:     'icon-192.png',
      badge:    'icon-192.png',
      vibrate:  [300, 100, 300],
      tag:      'dividend-alert',
      renotify: true,
      data:     { url: self.registration.scope }
    })
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus();
      }
      return clients.openWindow(self.registration.scope);
    })
  );
});
