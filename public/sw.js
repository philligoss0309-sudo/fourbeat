const CACHE = 'fourbeat-shell-v6';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './dancers/dancer-dismal-1.png',
  './dancers/dancer-dismal-2.png',
  './dancers/dancer-dismal-3.png',
  './dancers/dancer-dismal-4.png',
  './dancers/dancer-dismal-5.png',
  './dancers/dancer-dismal-6.png',
  './dancers/dancer-neutral-1.png',
  './dancers/dancer-neutral-2.png',
  './dancers/dancer-neutral-3.png',
  './dancers/dancer-neutral-4.png',
  './dancers/dancer-neutral-5.png',
  './dancers/dancer-neutral-6.png',
  './dancers/dancer-high-1.png',
  './dancers/dancer-high-2.png',
  './dancers/dancer-high-3.png',
  './dancers/dancer-high-4.png',
  './dancers/dancer-high-5.png',
  './dancers/dancer-high-6.png',
  './dancers/dancer-peak-1.png',
  './dancers/dancer-peak-2.png',
  './dancers/dancer-peak-3.png',
  './dancers/dancer-peak-4.png',
  './dancers/dancer-peak-5.png',
  './dancers/dancer-peak-6.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function store(request, response) {
  if (response && response.ok && response.type === 'basic') {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => store(request, response))
        .catch(async () => (await caches.match('./index.html')) || (await caches.match('./'))),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetched = fetch(request)
        .then((response) => store(request, response))
        .catch(() => cached);
      return cached || fetched;
    }),
  );
});
