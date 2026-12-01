const CACHE_NAME = 'agregados-luz-pwa-v7';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(request, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(request, { cache: 'no-cache', signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Ignorar peticiones externas (Firebase, Google Maps, WhatsApp, etc.)
  if (url.origin !== self.location.origin) return;

  // Network-first con respaldo offline rapido (4s max en senal debil)
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const networkRes = await fetchWithTimeout(req, 4000);
        if (networkRes && networkRes.ok) {
          cache.put(req, networkRes.clone());
          if (req.mode === 'navigate') {
            cache.put('./index.html', networkRes.clone());
          }
        }
        return networkRes;
      } catch (err) {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === 'navigate') {
          const fallbackIndex = (await cache.match('./index.html')) || (await cache.match('./'));
          if (fallbackIndex) return fallbackIndex;
        }
        throw err;
      }
    })()
  );
});
