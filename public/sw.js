const CACHE = 'fourbeat-shell-v53';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './dancers/dancer-dismal-1.png?v=7',
  './dancers/dancer-dismal-2.png?v=7',
  './dancers/dancer-dismal-3.png?v=7',
  './dancers/dancer-dismal-4.png?v=7',
  './dancers/dancer-dismal-5.png?v=7',
  './dancers/dancer-dismal-6.png?v=7',
  './dancers/dancer-neutral-1.png?v=7',
  './dancers/dancer-neutral-2.png?v=7',
  './dancers/dancer-neutral-3.png?v=7',
  './dancers/dancer-neutral-4.png?v=7',
  './dancers/dancer-neutral-5.png?v=7',
  './dancers/dancer-neutral-6.png?v=7',
  './dancers/dancer-high-1.png?v=7',
  './dancers/dancer-high-2.png?v=7',
  './dancers/dancer-high-3.png?v=7',
  './dancers/dancer-high-4.png?v=7',
  './dancers/dancer-high-5.png?v=7',
  './dancers/dancer-high-6.png?v=7',
  './dancers/dancer-high-7.png?v=7',
  './dancers/dancer-high-8.png?v=7',
  './dancers/dancer-high-9.png?v=7',
  './dancers/dancer-high-10.png?v=7',
  './dancers/dancer-high-11.png?v=7',
  './dancers/dancer-high-12.png?v=7',
  './dancers/dancer-peak-1.png?v=7',
  './dancers/dancer-peak-2.png?v=7',
  './dancers/dancer-peak-3.png?v=7',
  './dancers/dancer-peak-4.png?v=7',
  './dancers/dancer-peak-5.png?v=7',
  './dancers/dancer-peak-6.png?v=7',
  './dancers/dancer-peak-7.png?v=7',
  './dancers/dancer-peak-8.png?v=7',
  './dancers/dancer-peak-9.png?v=7',
  './dancers/dancer-peak-10.png?v=7',
  './dancers/dancer-peak-11.png?v=7',
  './dancers/dancer-peak-12.png?v=7',
  './dancers/dancer-peak-13.png?v=7',
  './dancers/dancer-peak-14.png?v=7',
  './dancers/dancer-peak-15.png?v=7',
  './dancers/dancer-peak-16.png?v=7',
  './dancers/ginger-dismal-1.png?v=7',
  './dancers/ginger-dismal-2.png?v=7',
  './dancers/ginger-dismal-3.png?v=7',
  './dancers/ginger-dismal-4.png?v=7',
  './dancers/ginger-dismal-5.png?v=7',
  './dancers/ginger-dismal-6.png?v=7',
  './dancers/ginger-neutral-1.png?v=7',
  './dancers/ginger-neutral-2.png?v=7',
  './dancers/ginger-neutral-3.png?v=7',
  './dancers/ginger-neutral-4.png?v=7',
  './dancers/ginger-neutral-5.png?v=7',
  './dancers/ginger-neutral-6.png?v=7',
  './dancers/ginger-high-1.png?v=7',
  './dancers/ginger-high-2.png?v=7',
  './dancers/ginger-high-3.png?v=7',
  './dancers/ginger-high-4.png?v=7',
  './dancers/ginger-high-5.png?v=7',
  './dancers/ginger-high-6.png?v=7',
  './dancers/ginger-high-7.png?v=7',
  './dancers/ginger-high-8.png?v=7',
  './dancers/ginger-high-9.png?v=7',
  './dancers/ginger-high-10.png?v=7',
  './dancers/ginger-high-11.png?v=7',
  './dancers/ginger-high-12.png?v=7',
  './dancers/ginger-peak-1.png?v=7',
  './dancers/ginger-peak-2.png?v=7',
  './dancers/ginger-peak-3.png?v=7',
  './dancers/ginger-peak-4.png?v=7',
  './dancers/ginger-peak-5.png?v=7',
  './dancers/ginger-peak-6.png?v=7',
  './dancers/ginger-peak-7.png?v=7',
  './dancers/ginger-peak-8.png?v=7',
  './dancers/ginger-peak-9.png?v=7',
  './dancers/ginger-peak-10.png?v=7',
  './dancers/ginger-peak-11.png?v=7',
  './dancers/ginger-peak-12.png?v=7',
  './dancers/ginger-peak-13.png?v=7',
  './dancers/ginger-peak-14.png?v=7',
  './dancers/ginger-peak-15.png?v=7',
  './dancers/ginger-peak-16.png?v=7',
  './dancers/cherry-dismal-1.png?v=4',
  './dancers/cherry-dismal-2.png?v=4',
  './dancers/cherry-dismal-3.png?v=4',
  './dancers/cherry-dismal-4.png?v=4',
  './dancers/cherry-dismal-5.png?v=4',
  './dancers/cherry-dismal-6.png?v=4',
  './dancers/cherry-neutral-1.png?v=4',
  './dancers/cherry-neutral-2.png?v=4',
  './dancers/cherry-neutral-3.png?v=4',
  './dancers/cherry-neutral-4.png?v=4',
  './dancers/cherry-neutral-5.png?v=4',
  './dancers/cherry-neutral-6.png?v=4',
  './dancers/cherry-high-1.png?v=4',
  './dancers/cherry-high-2.png?v=4',
  './dancers/cherry-high-3.png?v=4',
  './dancers/cherry-high-4.png?v=4',
  './dancers/cherry-high-5.png?v=4',
  './dancers/cherry-high-6.png?v=4',
  './dancers/cherry-high-7.png?v=4',
  './dancers/cherry-high-8.png?v=4',
  './dancers/cherry-high-9.png?v=4',
  './dancers/cherry-high-10.png?v=4',
  './dancers/cherry-high-11.png?v=4',
  './dancers/cherry-high-12.png?v=4',
  './dancers/cherry-peak-1.png?v=4',
  './dancers/cherry-peak-2.png?v=4',
  './dancers/cherry-peak-3.png?v=4',
  './dancers/cherry-peak-4.png?v=4',
  './dancers/cherry-peak-5.png?v=4',
  './dancers/cherry-peak-6.png?v=4',
  './dancers/cherry-peak-7.png?v=4',
  './dancers/cherry-peak-8.png?v=4',
  './dancers/cherry-peak-9.png?v=4',
  './dancers/cherry-peak-10.png?v=4',
  './dancers/cherry-peak-11.png?v=4',
  './dancers/cherry-peak-12.png?v=4',
  './dancers/cherry-peak-13.png?v=4',
  './dancers/cherry-peak-14.png?v=4',
  './dancers/cherry-peak-15.png?v=4',
  './dancers/cherry-peak-16.png?v=4',
  './dancers/sage-dismal-1.png?v=4',
  './dancers/sage-dismal-2.png?v=4',
  './dancers/sage-dismal-3.png?v=4',
  './dancers/sage-dismal-4.png?v=4',
  './dancers/sage-dismal-5.png?v=4',
  './dancers/sage-dismal-6.png?v=4',
  './dancers/sage-neutral-1.png?v=4',
  './dancers/sage-neutral-2.png?v=4',
  './dancers/sage-neutral-3.png?v=4',
  './dancers/sage-neutral-4.png?v=4',
  './dancers/sage-neutral-5.png?v=4',
  './dancers/sage-neutral-6.png?v=4',
  './dancers/sage-high-1.png?v=4',
  './dancers/sage-high-2.png?v=4',
  './dancers/sage-high-3.png?v=4',
  './dancers/sage-high-4.png?v=4',
  './dancers/sage-high-5.png?v=4',
  './dancers/sage-high-6.png?v=4',
  './dancers/sage-high-7.png?v=4',
  './dancers/sage-high-8.png?v=4',
  './dancers/sage-high-9.png?v=4',
  './dancers/sage-high-10.png?v=4',
  './dancers/sage-high-11.png?v=4',
  './dancers/sage-high-12.png?v=4',
  './dancers/sage-peak-1.png?v=4',
  './dancers/sage-peak-2.png?v=4',
  './dancers/sage-peak-3.png?v=4',
  './dancers/sage-peak-4.png?v=4',
  './dancers/sage-peak-5.png?v=4',
  './dancers/sage-peak-6.png?v=4',
  './dancers/sage-peak-7.png?v=4',
  './dancers/sage-peak-8.png?v=4',
  './dancers/sage-peak-9.png?v=4',
  './dancers/sage-peak-10.png?v=4',
  './dancers/sage-peak-11.png?v=4',
  './dancers/sage-peak-12.png?v=4',
  './dancers/sage-peak-13.png?v=4',
  './dancers/sage-peak-14.png?v=4',
  './dancers/sage-peak-15.png?v=4',
  './dancers/sage-peak-16.png?v=4',
  './portraits/neon-bust.png?v=7',
  './portraits/neon-bust-dialogue.png?v=6',
  './jackets/jacket-neon.png?v=7',
  './portraits/ginger-bust.png?v=7',
  './jackets/jacket-ginger.png?v=7',
  './portraits/cherry-bust.png?v=4',
  './jackets/jacket-cherry.png?v=4',
  './portraits/sage-bust.png?v=4',
  './jackets/jacket-sage.png?v=4',
  './dancers/cadence-dismal-1.png?v=2',
  './dancers/cadence-dismal-2.png?v=2',
  './dancers/cadence-dismal-3.png?v=2',
  './dancers/cadence-dismal-4.png?v=2',
  './dancers/cadence-dismal-5.png?v=2',
  './dancers/cadence-dismal-6.png?v=2',
  './dancers/cadence-neutral-1.png?v=2',
  './dancers/cadence-neutral-2.png?v=2',
  './dancers/cadence-neutral-3.png?v=2',
  './dancers/cadence-neutral-4.png?v=2',
  './dancers/cadence-neutral-5.png?v=2',
  './dancers/cadence-neutral-6.png?v=2',
  './dancers/cadence-high-1.png?v=2',
  './dancers/cadence-high-2.png?v=2',
  './dancers/cadence-high-3.png?v=2',
  './dancers/cadence-high-4.png?v=2',
  './dancers/cadence-high-5.png?v=2',
  './dancers/cadence-high-6.png?v=2',
  './dancers/cadence-high-7.png?v=2',
  './dancers/cadence-high-8.png?v=2',
  './dancers/cadence-high-9.png?v=2',
  './dancers/cadence-high-10.png?v=2',
  './dancers/cadence-high-11.png?v=2',
  './dancers/cadence-high-12.png?v=2',
  './dancers/cadence-peak-1.png?v=2',
  './dancers/cadence-peak-2.png?v=2',
  './dancers/cadence-peak-3.png?v=2',
  './dancers/cadence-peak-4.png?v=2',
  './dancers/cadence-peak-5.png?v=2',
  './dancers/cadence-peak-6.png?v=2',
  './dancers/cadence-peak-7.png?v=2',
  './dancers/cadence-peak-8.png?v=2',
  './dancers/cadence-peak-9.png?v=2',
  './dancers/cadence-peak-10.png?v=2',
  './dancers/cadence-peak-11.png?v=2',
  './dancers/cadence-peak-12.png?v=2',
  './dancers/cadence-peak-13.png?v=2',
  './dancers/cadence-peak-14.png?v=2',
  './dancers/cadence-peak-15.png?v=2',
  './dancers/cadence-peak-16.png?v=2',
  './portraits/cadence-bust.png?v=2',
  './jackets/jacket-cadence.png?v=2',
  './dancers/drifa-dismal-1.png?v=1',
  './dancers/drifa-dismal-2.png?v=1',
  './dancers/drifa-dismal-3.png?v=1',
  './dancers/drifa-dismal-4.png?v=1',
  './dancers/drifa-dismal-5.png?v=1',
  './dancers/drifa-dismal-6.png?v=1',
  './dancers/drifa-neutral-1.png?v=1',
  './dancers/drifa-neutral-2.png?v=1',
  './dancers/drifa-neutral-3.png?v=1',
  './dancers/drifa-neutral-4.png?v=1',
  './dancers/drifa-neutral-5.png?v=1',
  './dancers/drifa-neutral-6.png?v=1',
  './dancers/drifa-high-1.png?v=1',
  './dancers/drifa-high-2.png?v=1',
  './dancers/drifa-high-3.png?v=1',
  './dancers/drifa-high-4.png?v=1',
  './dancers/drifa-high-5.png?v=1',
  './dancers/drifa-high-6.png?v=1',
  './dancers/drifa-high-7.png?v=1',
  './dancers/drifa-high-8.png?v=1',
  './dancers/drifa-high-9.png?v=1',
  './dancers/drifa-high-10.png?v=1',
  './dancers/drifa-high-11.png?v=1',
  './dancers/drifa-high-12.png?v=1',
  './dancers/drifa-peak-1.png?v=1',
  './dancers/drifa-peak-2.png?v=1',
  './dancers/drifa-peak-3.png?v=1',
  './dancers/drifa-peak-4.png?v=1',
  './dancers/drifa-peak-5.png?v=1',
  './dancers/drifa-peak-6.png?v=1',
  './dancers/drifa-peak-7.png?v=1',
  './dancers/drifa-peak-8.png?v=1',
  './dancers/drifa-peak-9.png?v=1',
  './dancers/drifa-peak-10.png?v=1',
  './dancers/drifa-peak-11.png?v=1',
  './dancers/drifa-peak-12.png?v=1',
  './dancers/drifa-peak-13.png?v=1',
  './dancers/drifa-peak-14.png?v=1',
  './dancers/drifa-peak-15.png?v=1',
  './dancers/drifa-peak-16.png?v=1',
  './portraits/drifa-bust.png?v=1',
  './jackets/jacket-drifa.png?v=1',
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
  './audio/vocals/cadence-hype-1.mp3',
  './audio/vocals/cadence-peak-1.mp3',
  './audio/vocals/drifa-hype-1.mp3',
  './audio/vocals/drifa-peak-1.mp3',
  './audio/names/char-neon.mp3',
  './audio/names/char-ginger.mp3',
  './audio/names/char-cherry.mp3',
  './audio/names/char-sage.mp3',
  './audio/names/char-cadence.mp3',
  './audio/versus/neon-win-1.mp3',
  './audio/versus/neon-win-2.mp3',
  './audio/versus/neon-win-3.mp3',
  './audio/versus/neon-loss-1.mp3',
  './audio/versus/neon-loss-2.mp3',
  './audio/versus/neon-loss-3.mp3',
  './audio/versus/ginger-win-1.mp3',
  './audio/versus/ginger-win-2.mp3',
  './audio/versus/ginger-win-3.mp3',
  './audio/versus/ginger-loss-1.mp3',
  './audio/versus/ginger-loss-2.mp3',
  './audio/versus/ginger-loss-3.mp3',
  './audio/versus/cherry-win-1.mp3',
  './audio/versus/cherry-win-2.mp3',
  './audio/versus/cherry-win-3.mp3',
  './audio/versus/cherry-loss-1.mp3',
  './audio/versus/cherry-loss-2.mp3',
  './audio/versus/cherry-loss-3.mp3',
  './audio/versus/sage-win-1.mp3',
  './audio/versus/sage-win-2.mp3',
  './audio/versus/sage-win-3.mp3',
  './audio/versus/sage-loss-1.mp3',
  './audio/versus/sage-loss-2.mp3',
  './audio/versus/sage-loss-3.mp3',
  './audio/versus/cadence-win-1.mp3',
  './audio/versus/cadence-win-2.mp3',
  './audio/versus/cadence-win-3.mp3',
  './audio/versus/cadence-loss-1.mp3',
  './audio/versus/cadence-loss-2.mp3',
  './audio/versus/cadence-loss-3.mp3',
  './audio/grades/neon-S-1.mp3',
  './audio/grades/neon-S-2.mp3',
  './audio/grades/neon-S-3.mp3',
  './audio/grades/neon-A-1.mp3',
  './audio/grades/neon-A-2.mp3',
  './audio/grades/neon-A-3.mp3',
  './audio/grades/neon-B-1.mp3',
  './audio/grades/neon-B-2.mp3',
  './audio/grades/neon-B-3.mp3',
  './audio/grades/neon-C-1.mp3',
  './audio/grades/neon-C-2.mp3',
  './audio/grades/neon-C-3.mp3',
  './audio/grades/neon-D-1.mp3',
  './audio/grades/neon-D-2.mp3',
  './audio/grades/neon-D-3.mp3',
  './audio/grades/ginger-S-1.mp3',
  './audio/grades/ginger-S-2.mp3',
  './audio/grades/ginger-S-3.mp3',
  './audio/grades/ginger-A-1.mp3',
  './audio/grades/ginger-A-2.mp3',
  './audio/grades/ginger-A-3.mp3',
  './audio/grades/ginger-B-1.mp3',
  './audio/grades/ginger-B-2.mp3',
  './audio/grades/ginger-B-3.mp3',
  './audio/grades/ginger-C-1.mp3',
  './audio/grades/ginger-C-2.mp3',
  './audio/grades/ginger-C-3.mp3',
  './audio/grades/ginger-D-1.mp3',
  './audio/grades/ginger-D-2.mp3',
  './audio/grades/ginger-D-3.mp3',
  './audio/grades/cherry-S-1.mp3',
  './audio/grades/cherry-S-2.mp3',
  './audio/grades/cherry-S-3.mp3',
  './audio/grades/cherry-A-1.mp3',
  './audio/grades/cherry-A-2.mp3',
  './audio/grades/cherry-A-3.mp3',
  './audio/grades/cherry-B-1.mp3',
  './audio/grades/cherry-B-2.mp3',
  './audio/grades/cherry-B-3.mp3',
  './audio/grades/cherry-C-1.mp3',
  './audio/grades/cherry-C-2.mp3',
  './audio/grades/cherry-C-3.mp3',
  './audio/grades/cherry-D-1.mp3',
  './audio/grades/cherry-D-2.mp3',
  './audio/grades/cherry-D-3.mp3',
  './audio/grades/sage-S-1.mp3',
  './audio/grades/sage-S-2.mp3',
  './audio/grades/sage-S-3.mp3',
  './audio/grades/sage-A-1.mp3',
  './audio/grades/sage-A-2.mp3',
  './audio/grades/sage-A-3.mp3',
  './audio/grades/sage-B-1.mp3',
  './audio/grades/sage-B-2.mp3',
  './audio/grades/sage-B-3.mp3',
  './audio/grades/sage-C-1.mp3',
  './audio/grades/sage-C-2.mp3',
  './audio/grades/sage-C-3.mp3',
  './audio/grades/sage-D-1.mp3',
  './audio/grades/sage-D-2.mp3',
  './audio/grades/sage-D-3.mp3',
  './audio/grades/cadence-S-1.mp3',
  './audio/grades/cadence-S-2.mp3',
  './audio/grades/cadence-S-3.mp3',
  './audio/grades/cadence-A-1.mp3',
  './audio/grades/cadence-A-2.mp3',
  './audio/grades/cadence-A-3.mp3',
  './audio/grades/cadence-B-1.mp3',
  './audio/grades/cadence-B-2.mp3',
  './audio/grades/cadence-B-3.mp3',
  './audio/grades/cadence-C-1.mp3',
  './audio/grades/cadence-C-2.mp3',
  './audio/grades/cadence-C-3.mp3',
  './audio/grades/cadence-D-1.mp3',
  './audio/grades/cadence-D-2.mp3',
  './audio/grades/cadence-D-3.mp3',
  './audio/names/char-drifa.mp3',
  './audio/tracks/neon-01-hyperdrive-neon.mp3?v=2',
  './audio/tracks/neon-02-overclocked-rush.mp3?v=2',
  './audio/tracks/ginger-01-booty-bounce-blueprint.mp3?v=2',
  './audio/tracks/ginger-02-subwoofer-rodeo.mp3?v=2',
  './audio/tracks/cherry-01-midnight-velvet.mp3?v=2',
  './audio/tracks/cherry-02-crimson-afterhours.mp3?v=2',
  './audio/tracks/sage-01-sunlit-liquid.mp3?v=2',
  './audio/tracks/sage-02-barefoot-drift.mp3?v=2',
  './audio/tracks/cadence-02-round-three.mp3?v=2',
  './audio/tracks/cadence-03-split-decision.mp3?v=2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Ginger's selection line was replaced at the same URL, so skip the HTTP cache for it.
      .then((cache) =>
        cache.addAll(SHELL.map((url) => (url === './audio/names/char-ginger.mp3' ? new Request(url, { cache: 'reload' }) : url))),
      )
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
  // Cache Storage rejects 206 Partial Content. Media elements (the chorus
  // preview <audio>) send Range requests, so never try to store a partial
  // response, and never let a cache write failure fail the response itself.
  if (response && response.status !== 206 && !request.headers.has('range') && (response.ok || response.type === 'opaque') && (response.type === 'basic' || response.type === 'cors' || response.type === 'opaque')) {
    try {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    } catch {
      /* quota or unsupported response: still serve it */
    }
  }
  return response;
}

function cacheKeyFor(request) {
  // Range requests are keyed by URL; look the full response up by URL.
  return request.url;
}

async function rangeFromFullResponse(request, full) {
  const range = request.headers.get('range') || '';
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match || !full || full.status !== 200) return null;
  const buffer = await full.clone().arrayBuffer();
  const size = buffer.byteLength;
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!suffix) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  const headers = new Headers(full.headers);
  headers.set('Accept-Ranges', 'bytes');
  if (start >= size || start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, statusText: 'Range Not Satisfiable', headers });
  }
  const slice = buffer.slice(start, end + 1);
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(slice.byteLength));
  return new Response(slice, { status: 206, statusText: 'Partial Content', headers });
}

async function handleRange(request) {
  const cached = await caches.match(cacheKeyFor(request));
  if (cached) {
    const partial = await rangeFromFullResponse(request, cached);
    if (partial) return partial;
  }
  // Not cached yet: fetch the whole file without the Range header so the
  // network answers 200 (cacheable), store it, then slice the requested range.
  const headers = new Headers(request.headers);
  headers.delete('range');
  try {
    const full = await fetch(request.url, { headers, credentials: 'same-origin' });
    if (full && full.status === 200) {
      await store(new Request(request.url), full.clone());
      const partial = await rangeFromFullResponse(request, full);
      if (partial) return partial;
    }
    if (full) return full;
  } catch {
    /* fall through */
  }
  // Last resort: forward the original range request untouched, without caching.
  return fetch(request);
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

  if (request.headers.has('range')) {
    event.respondWith(handleRange(request));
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
