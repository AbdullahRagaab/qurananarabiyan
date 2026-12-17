/* Service worker: offline Quran reader + app shell cache, and push notifications. */
const CACHE = 'qa-v5';
// Only the small files are fetched up front. The full Quran text is 1.37 MB, so it is
// cached the first time the mushaf, the tafsir or the wird page asks for it.
const QURAN_FILES = ['/quran/surahs.json', '/quran/pages.json', '/dua/duas-v2.json', '/adhkar/v1.json'];
// The small files a section needs just to open: the reciter list (62 KB) and the hadith
// collections list (1 KB). Without them the reciters page and the hadith page show their
// "could not load" message the moment the network goes. Everything heavier stays as it was:
// each hadith collection and the search index are cached the first time they are read, or by
// the one-time download button on the hadith page.
const SHELL_DATA = ['/data/reciters-v1.json', '/hadith/v1/meta.json'];
// The app's own small images: the launch screen, the loading screen and the favicons. They used
// to be plain network files, so with the network gone the launch screen showed a broken image.
// They are cached at install and served cache-first, the same way the built assets are.
const BRAND_ICONS = [
  '/icon-192-v3.png', '/icon-512-v3.png', '/icon-maskable-512-v3.png',
  '/apple-touch-icon-v2.png', '/favicon-v2.ico', '/icon-16-v2.png', '/icon-32-v2.png', '/icon-48-v2.png',
];
// The face the printed page is set in (45 KB). It is fetched up front, like the icons, so the
// page draws in its own type even when the phone is offline.
const MUSHAF_FONT = '/fonts/amiri-quran-arabic.woff2';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async (c) => {
        await c.addAll([...QURAN_FILES, ...SHELL_DATA]).catch(() => {});
        await Promise.all([...BRAND_ICONS, MUSHAF_FONT].map((u) => c.add(u).catch(() => {})));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !k.startsWith('qa-audio')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Test hook: lets a page tell the worker to behave as if the network is down.
let simulateOffline = false;
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'simulate-offline') simulateOffline = !!event.data.on;
});
const net = (req) => (simulateOffline ? Promise.reject(new TypeError('offline')) : fetch(req));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch the API or other sites

  // Quran text and built assets never change for a given URL: cache first.
  if (url.pathname.startsWith('/quran/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/adhkar/') || url.pathname.startsWith('/dua/') || url.pathname.startsWith('/tafsir/muyassar/') || url.pathname.startsWith('/hadith/v1/') || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/data/') || BRAND_ICONS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || net(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  // Pages: network first, fall back to the cached app shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      net(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/index.html', copy)); }
        return res;
      }).catch(() => caches.match('/index.html').then((hit) => hit || Response.error()))
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'قرآناً عربياً', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'قرآناً عربياً';
  const options = {
    body: data.body || '',
    icon: '/icon-192-v3.png',
    badge: '/icon-192-v3.png',
    dir: 'rtl',
    lang: 'ar',
    tag: data.tag || 'quran-academy',
    data: { url: data.url || '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes(self.location.origin) && 'focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
