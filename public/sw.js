const CACHE = 'fourbeat-shell-v13';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './portraits/neon-bust.png',
  './jackets/jacket-neon.png',
  './portraits/ginger-bust.png',
  './jackets/jacket-ginger.png',
  './portraits/cherry-bust.png',
  './jackets/jacket-cherry.png',
  './portraits/sage-bust.png',
  './jackets/jacket-sage.png',
  './dancers/dancer-dismal-sheet.webp',
  './dancers/dancer-neutral-sheet.webp',
  './dancers/dancer-high-sheet.webp',
  './dancers/dancer-peak-sheet.webp',
  './dancers/ginger-dismal-1.png',
  './dancers/ginger-dismal-2.png',
  './dancers/ginger-dismal-3.png',
  './dancers/ginger-dismal-4.png',
  './dancers/ginger-dismal-5.png',
  './dancers/ginger-dismal-6.png',
  './dancers/ginger-neutral-1.png',
  './dancers/ginger-neutral-2.png',
  './dancers/ginger-neutral-3.png',
  './dancers/ginger-neutral-4.png',
  './dancers/ginger-neutral-5.png',
  './dancers/ginger-neutral-6.png',
  './dancers/ginger-high-1.png',
  './dancers/ginger-high-2.png',
  './dancers/ginger-high-3.png',
  './dancers/ginger-high-4.png',
  './dancers/ginger-high-5.png',
  './dancers/ginger-high-6.png',
  './dancers/ginger-peak-1.png',
  './dancers/ginger-peak-2.png',
  './dancers/ginger-peak-3.png',
  './dancers/ginger-peak-4.png',
  './dancers/ginger-peak-5.png',
  './dancers/ginger-peak-6.png',
  './dancers/cherry-dismal-1.png',
  './dancers/cherry-dismal-2.png',
  './dancers/cherry-dismal-3.png',
  './dancers/cherry-dismal-4.png',
  './dancers/cherry-dismal-5.png',
  './dancers/cherry-dismal-6.png',
  './dancers/cherry-neutral-1.png',
  './dancers/cherry-neutral-2.png',
  './dancers/cherry-neutral-3.png',
  './dancers/cherry-neutral-4.png',
  './dancers/cherry-neutral-5.png',
  './dancers/cherry-neutral-6.png',
  './dancers/cherry-high-1.png',
  './dancers/cherry-high-2.png',
  './dancers/cherry-high-3.png',
  './dancers/cherry-high-4.png',
  './dancers/cherry-high-5.png',
  './dancers/cherry-high-6.png',
  './dancers/cherry-peak-1.png',
  './dancers/cherry-peak-2.png',
  './dancers/cherry-peak-3.png',
  './dancers/cherry-peak-4.png',
  './dancers/cherry-peak-5.png',
  './dancers/cherry-peak-6.png',
  './audio/barks/menu-open.mp3',
  './audio/barks/locked.mp3',
  './audio/barks/equipped.mp3',
  './audio/barks/new-character-unlocked.mp3',
  './audio/barks/char-neon.mp3',
  './audio/barks/char-ginger.mp3',
  './audio/barks/char-cherry.mp3',
  './audio/barks/start.mp3',
  './dancers/sage-dismal-1.png',
  './dancers/sage-dismal-2.png',
  './dancers/sage-dismal-3.png',
  './dancers/sage-dismal-4.png',
  './dancers/sage-dismal-5.png',
  './dancers/sage-dismal-6.png',
  './dancers/sage-neutral-1.png',
  './dancers/sage-neutral-2.png',
  './dancers/sage-neutral-3.png',
  './dancers/sage-neutral-4.png',
  './dancers/sage-neutral-5.png',
  './dancers/sage-neutral-6.png',
  './dancers/sage-high-1.png',
  './dancers/sage-high-2.png',
  './dancers/sage-high-3.png',
  './dancers/sage-high-4.png',
  './dancers/sage-high-5.png',
  './dancers/sage-high-6.png',
  './dancers/sage-peak-1.png',
  './dancers/sage-peak-2.png',
  './dancers/sage-peak-3.png',
  './dancers/sage-peak-4.png',
  './dancers/sage-peak-5.png',
  './dancers/sage-peak-6.png',
  './audio/barks/char-sage.mp3',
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
