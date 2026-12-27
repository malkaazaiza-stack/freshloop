// Service worker: lets FRESHLOOP be installed on a phone, work offline
// (except receipt recognition, which downloads its engine), and show notifications.
const CACHE = 'freshloop-v4';
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './js/a11y.js',
  './js/assistant.js',
  './js/app.js',
  './js/config/accessibility.js',
  './js/auth.js',
  './js/components.js',
  './js/dates.js',
  './js/i18n.js',
  './js/icons.js',
  './js/inventory.js',
  './js/notifications.js',
  './js/ocr.js',
  './js/receipt-parser.js',
  './js/server-status.js',
  './js/sha256.js',
  './js/storage.js',
  './js/ui.js',
  './js/views/accessibility.js',
  './js/views/assistant.js',
  './js/views/alerts.js',
  './js/views/auth.js',
  './js/views/dashboard.js',
  './js/views/inventory.js',
  './js/views/profile.js',
  './js/views/scan.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first (so updates show up immediately), cache as offline fallback.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))),
  );
});

// Tapping a notification opens the app on the alerts screen.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const client = list.find((c) => 'focus' in c);
      if (client) {
        client.navigate('./#/alerts');
        return client.focus();
      }
      return self.clients.openWindow('./#/alerts');
    }),
  );
});
