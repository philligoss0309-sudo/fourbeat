const CACHE = 'fourbeat-shell-v32';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './dancers/dancer-dismal-1.png?v=5',
  './dancers/dancer-dismal-2.png?v=5',
  './dancers/dancer-dismal-3.png?v=5',
  './dancers/dancer-dismal-4.png?v=5',
  './dancers/dancer-dismal-5.png?v=5',
  './dancers/dancer-dismal-6.png?v=5',
  './dancers/dancer-neutral-1.png?v=5',
  './dancers/dancer-neutral-2.png?v=5',
  './dancers/dancer-neutral-3.png?v=5',
  './dancers/dancer-neutral-4.png?v=5',
  './dancers/dancer-neutral-5.png?v=5',
  './dancers/dancer-neutral-6.png?v=5',
  './dancers/dancer-high-1.png?v=5',
  './dancers/dancer-high-2.png?v=5',
  './dancers/dancer-high-3.png?v=5',
  './dancers/dancer-high-4.png?v=5',
  './dancers/dancer-high-5.png?v=5',
  './dancers/dancer-high-6.png?v=5',
  './dancers/dancer-high-7.png?v=5',
  './dancers/dancer-high-8.png?v=5',
  './dancers/dancer-high-9.png?v=5',
  './dancers/dancer-high-10.png?v=5',
  './dancers/dancer-high-11.png?v=5',
  './dancers/dancer-high-12.png?v=5',
  './dancers/dancer-peak-1.png?v=5',
  './dancers/dancer-peak-2.png?v=5',
  './dancers/dancer-peak-3.png?v=5',
  './dancers/dancer-peak-4.png?v=5',
  './dancers/dancer-peak-5.png?v=5',
  './dancers/dancer-peak-6.png?v=5',
  './dancers/dancer-peak-7.png?v=5',
  './dancers/dancer-peak-8.png?v=5',
  './dancers/dancer-peak-9.png?v=5',
  './dancers/dancer-peak-10.png?v=5',
  './dancers/dancer-peak-11.png?v=5',
  './dancers/dancer-peak-12.png?v=5',
  './dancers/dancer-peak-13.png?v=5',
  './dancers/dancer-peak-14.png?v=5',
  './dancers/dancer-peak-15.png?v=5',
  './dancers/dancer-peak-16.png?v=5',
  './dancers/ginger-dismal-1.png?v=6',
  './dancers/ginger-dismal-2.png?v=6',
  './dancers/ginger-dismal-3.png?v=6',
  './dancers/ginger-dismal-4.png?v=6',
  './dancers/ginger-dismal-5.png?v=6',
  './dancers/ginger-dismal-6.png?v=6',
  './dancers/ginger-neutral-1.png?v=6',
  './dancers/ginger-neutral-2.png?v=6',
  './dancers/ginger-neutral-3.png?v=6',
  './dancers/ginger-neutral-4.png?v=6',
  './dancers/ginger-neutral-5.png?v=6',
  './dancers/ginger-neutral-6.png?v=6',
  './dancers/ginger-high-1.png?v=6',
  './dancers/ginger-high-2.png?v=6',
  './dancers/ginger-high-3.png?v=6',
  './dancers/ginger-high-4.png?v=6',
  './dancers/ginger-high-5.png?v=6',
  './dancers/ginger-high-6.png?v=6',
  './dancers/ginger-high-7.png?v=6',
  './dancers/ginger-high-8.png?v=6',
  './dancers/ginger-high-9.png?v=6',
  './dancers/ginger-high-10.png?v=6',
  './dancers/ginger-high-11.png?v=6',
  './dancers/ginger-high-12.png?v=6',
  './dancers/ginger-peak-1.png?v=6',
  './dancers/ginger-peak-2.png?v=6',
  './dancers/ginger-peak-3.png?v=6',
  './dancers/ginger-peak-4.png?v=6',
  './dancers/ginger-peak-5.png?v=6',
  './dancers/ginger-peak-6.png?v=6',
  './dancers/ginger-peak-7.png?v=6',
  './dancers/ginger-peak-8.png?v=6',
  './dancers/ginger-peak-9.png?v=6',
  './dancers/ginger-peak-10.png?v=6',
  './dancers/ginger-peak-11.png?v=6',
  './dancers/ginger-peak-12.png?v=6',
  './dancers/ginger-peak-13.png?v=6',
  './dancers/ginger-peak-14.png?v=6',
  './dancers/ginger-peak-15.png?v=6',
  './dancers/ginger-peak-16.png?v=6',
  './dancers/cherry-dismal-1.png?v=3',
  './dancers/cherry-dismal-2.png?v=3',
  './dancers/cherry-dismal-3.png?v=3',
  './dancers/cherry-dismal-4.png?v=3',
  './dancers/cherry-dismal-5.png?v=3',
  './dancers/cherry-dismal-6.png?v=3',
  './dancers/cherry-neutral-1.png?v=3',
  './dancers/cherry-neutral-2.png?v=3',
  './dancers/cherry-neutral-3.png?v=3',
  './dancers/cherry-neutral-4.png?v=3',
  './dancers/cherry-neutral-5.png?v=3',
  './dancers/cherry-neutral-6.png?v=3',
  './dancers/cherry-high-1.png?v=3',
  './dancers/cherry-high-2.png?v=3',
  './dancers/cherry-high-3.png?v=3',
  './dancers/cherry-high-4.png?v=3',
  './dancers/cherry-high-5.png?v=3',
  './dancers/cherry-high-6.png?v=3',
  './dancers/cherry-high-7.png?v=3',
  './dancers/cherry-high-8.png?v=3',
  './dancers/cherry-high-9.png?v=3',
  './dancers/cherry-high-10.png?v=3',
  './dancers/cherry-high-11.png?v=3',
  './dancers/cherry-high-12.png?v=3',
  './dancers/cherry-peak-1.png?v=3',
  './dancers/cherry-peak-2.png?v=3',
  './dancers/cherry-peak-3.png?v=3',
  './dancers/cherry-peak-4.png?v=3',
  './dancers/cherry-peak-5.png?v=3',
  './dancers/cherry-peak-6.png?v=3',
  './dancers/cherry-peak-7.png?v=3',
  './dancers/cherry-peak-8.png?v=3',
  './dancers/cherry-peak-9.png?v=3',
  './dancers/cherry-peak-10.png?v=3',
  './dancers/cherry-peak-11.png?v=3',
  './dancers/cherry-peak-12.png?v=3',
  './dancers/cherry-peak-13.png?v=3',
  './dancers/cherry-peak-14.png?v=3',
  './dancers/cherry-peak-15.png?v=3',
  './dancers/cherry-peak-16.png?v=3',
  './dancers/sage-dismal-1.png?v=3',
  './dancers/sage-dismal-2.png?v=3',
  './dancers/sage-dismal-3.png?v=3',
  './dancers/sage-dismal-4.png?v=3',
  './dancers/sage-dismal-5.png?v=3',
  './dancers/sage-dismal-6.png?v=3',
  './dancers/sage-neutral-1.png?v=3',
  './dancers/sage-neutral-2.png?v=3',
  './dancers/sage-neutral-3.png?v=3',
  './dancers/sage-neutral-4.png?v=3',
  './dancers/sage-neutral-5.png?v=3',
  './dancers/sage-neutral-6.png?v=3',
  './dancers/sage-high-1.png?v=3',
  './dancers/sage-high-2.png?v=3',
  './dancers/sage-high-3.png?v=3',
  './dancers/sage-high-4.png?v=3',
  './dancers/sage-high-5.png?v=3',
  './dancers/sage-high-6.png?v=3',
  './dancers/sage-high-7.png?v=3',
  './dancers/sage-high-8.png?v=3',
  './dancers/sage-high-9.png?v=3',
  './dancers/sage-high-10.png?v=3',
  './dancers/sage-high-11.png?v=3',
  './dancers/sage-high-12.png?v=3',
  './dancers/sage-peak-1.png?v=3',
  './dancers/sage-peak-2.png?v=3',
  './dancers/sage-peak-3.png?v=3',
  './dancers/sage-peak-4.png?v=3',
  './dancers/sage-peak-5.png?v=3',
  './dancers/sage-peak-6.png?v=3',
  './dancers/sage-peak-7.png?v=3',
  './dancers/sage-peak-8.png?v=3',
  './dancers/sage-peak-9.png?v=3',
  './dancers/sage-peak-10.png?v=3',
  './dancers/sage-peak-11.png?v=3',
  './dancers/sage-peak-12.png?v=3',
  './dancers/sage-peak-13.png?v=3',
  './dancers/sage-peak-14.png?v=3',
  './dancers/sage-peak-15.png?v=3',
  './dancers/sage-peak-16.png?v=3',
  './portraits/neon-bust.png?v=5',
  './jackets/jacket-neon.png?v=5',
  './portraits/ginger-bust.png?v=6',
  './jackets/jacket-ginger.png?v=6',
  './portraits/cherry-bust.png?v=3',
  './jackets/jacket-cherry.png?v=3',
  './portraits/sage-bust.png?v=3',
  './jackets/jacket-sage.png?v=3',
  './audio/vocals/countdown-3.mp3',
  './audio/vocals/countdown-2.mp3',
  './audio/vocals/countdown-1.mp3',
  './audio/vocals/countdown-go.mp3',
  './audio/vocals/neon-hype-1.mp3',
  './audio/vocals/neon-peak-1.mp3',
  './audio/vocals/ginger-hype-1.mp3',
  './audio/vocals/ginger-peak-1.mp3',
  './audio/vocals/cherry-hype-1.mp3',
  './audio/vocals/cherry-peak-1.mp3',
  './audio/vocals/sage-hype-1.mp3',
  './audio/vocals/sage-peak-1.mp3',
  './audio/tracks/neon-01-hyperdrive-neon.mp3?v=2',
  './audio/tracks/neon-02-overclocked-rush.mp3?v=2',
  './audio/tracks/ginger-01-booty-bounce-blueprint.mp3?v=2',
  './audio/tracks/ginger-02-subwoofer-rodeo.mp3?v=2',
  './audio/tracks/cherry-01-midnight-velvet.mp3?v=2',
  './audio/tracks/cherry-02-crimson-afterhours.mp3?v=2',
  './audio/tracks/sage-01-sunlit-liquid.mp3?v=2',
  './audio/tracks/sage-02-barefoot-drift.mp3?v=2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

async function pruneStaleVersionedEntries(cache) {
  const expectedByPath = new Map();
  for (const rel of SHELL) {
    try {
      const u = new URL(rel, self.location.href);
      if (u.searchParams.has('v')) {
        expectedByPath.set(u.pathname, u.search);
      }
    } catch {
      /* ignore */
    }
  }
  const reqs = await cache.keys();
  await Promise.all(
    reqs.map((req) => {
      try {
        const u = new URL(req.url);
        const expectedSearch = expectedByPath.get(u.pathname);
        if (expectedSearch && u.search !== expectedSearch) {
          return cache.delete(req);
        }
      } catch {
        /* ignore */
      }
      return Promise.resolve(false);
    }),
  );
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => caches.open(CACHE).then(pruneStaleVersionedEntries))
      .then(() => self.clients.claim()),
  );
});

async function store(request, response) {
  if (response && (response.ok || response.type === 'opaque') && (response.type === 'basic' || response.type === 'cors' || response.type === 'opaque')) {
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
  const isGoogleFont = url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com';
  if (url.origin !== self.location.origin && !isGoogleFont) return;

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
