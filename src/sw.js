// Keeps a copy of the app on the phone, so it opens inside a store with a weak signal or none.
// The build fills in the version and the file list (see vite.config.ts).
const PREFIX = 'penny-aisle-';
const CACHE = PREFIX + '__VERSION__';
/** Prices have a cache of their own, which outlives new versions of the app. */
const PRICES = PREFIX + 'prices';
const FILES = ['__FILES__'];
const PATIENCE_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  // Other apps on the same site have their own caches; only clear old copies of this one.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== PRICES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(newestFirst(request, CACHE, './index.html'));
  else if (url.pathname.includes('/data/')) event.respondWith(newestFirst(request, PRICES));
  else event.respondWith(savedFirst(request));
});

/** The page and the prices: the newest if the network answers soon, the saved copy if not. */
async function newestFirst(request, name, key = request) {
  const cache = await caches.open(name);
  const saved = await cache.match(key);
  // Ask the site itself, not the browser's own cache, which can be ten minutes behind.
  const fresh = fetch(request, { cache: 'no-cache' }).then((res) => {
    if (res.ok && name === PRICES) cache.put(key, res.clone());
    return res;
  });
  if (!saved) return fresh;
  const late = new Promise((resolve) => setTimeout(() => resolve(saved), PATIENCE_MS));
  return Promise.race([fresh.then((res) => (res.ok ? res : saved)).catch(() => saved), late]);
}

/** Scripts, styles and pictures: the saved copy first, since their names change with their contents. */
async function savedFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreSearch: true });
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}
