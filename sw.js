// Bump VERSION whenever a shell file changes.
const VERSION = 'v11';
const CACHE = `unm-${VERSION}`;
const PHOTOS = 'unm-photos'; // extra photos survive updates; their files never change name
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/fonts.css', 'assets/fonts/quicksand.ttf',
  'js/app.js', 'js/catalog.js', 'js/map.js', 'js/nav.js', 'js/icons.js', 'js/offline.js', 'js/planner.js', 'js/store.js', 'js/util.js', 'js/weather.js',
  'js/filters.js', 'js/picks.js', 'js/family.js', 'js/views/family.js', 'js/views/picks.js', 'js/views/chips.js', 'js/geo.js', 'js/views/position.js', 'js/insights.js', 'js/install.js', 'js/links.js', 'js/share.js', 'js/toast.js', 'js/update.js',
  'js/views/place.js', 'js/views/share.js', 'js/views/common.js', 'js/views/coach.js', 'js/views/create.js', 'js/views/credits.js', 'js/views/home.js', 'js/views/swipe.js', 'js/views/trip.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'vendor/leaflet/images/layers.png', 'vendor/leaflet/images/layers-2x.png', 'vendor/leaflet/images/marker-icon.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'data/places.json',
];
const OPTIONAL = ['data/matrix.json', 'data/basemap.json', 'assets/3d/index.json', 'assets/3d/LICENSE', 'assets/fonts/OFL-quicksand.txt'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const fresh = (url) => new Request(url, { cache: 'reload' });
    await cache.addAll(SHELL.map(fresh));
    let images = [];
    try {
      const places = await (await cache.match('data/places.json')).json();
      images = [...new Set(places.map((p) => p.photo?.src).filter((s) => typeof s === 'string' && s.startsWith('img/')))];
    } catch { /* no images to store */ }
    try {
      const list = await (await fetch(fresh('assets/3d/index.json'))).json();
      images.push(...Object.values(list).map((v) => v.file));
    } catch { /* icons are cached on first use instead */ }
    // One missing file must not break the installation.
    await Promise.allSettled([...OPTIONAL, ...images].map((url) => cache.add(fresh(url))));
  })());
});

// A new version waits until the person accepts it.
self.addEventListener('message', (event) => { if (event.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('unm-') && n !== CACHE && n !== PHOTOS).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

async function networkFirst(request, fallback) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const hit = (await cache.match(request, { ignoreSearch: true })) || (fallback && await cache.match(fallback));
    if (hit) return hit;
    throw error;
  }
}

async function cacheFirst(request, name = CACHE) {
  const cache = await caches.open(name);
  const hit = (await cache.match(request)) || (await caches.match(request));
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Map tiles and weather APIs are left to the browser.
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') event.respondWith(networkFirst(request, 'index.html'));
  else if (url.pathname.includes('/data/')) event.respondWith(networkFirst(request));
  else if (url.pathname.includes('/img/g/')) event.respondWith(cacheFirst(request, PHOTOS));
  else event.respondWith(cacheFirst(request));
});
