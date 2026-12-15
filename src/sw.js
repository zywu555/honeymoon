'use strict';
// Keeps the page, its font and the stock souvenir photos on the phone, so the site opens with no network. Trip data is saved separately
// by the page itself (IndexedDB), and only after a signed-in load. Google requests are never touched here.
const CACHE = 'honeymoon-shell-/*VERSION*/';
// The stock souvenir photos (a few hundred KB) are saved too, so the shopping lists keep their pictures offline.
const SHELL = ['./', './/*FONT_URL*/', /*SOUVENIR_URLS*/];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('honeymoon-shell-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// The page: try the network first (so updates show up), but fall back to the saved copy when offline or after 5 seconds.
async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('slow network')), 5000)),
    ]);
    if (response.ok) await cache.put('./', response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match('./');
    if (saved) return saved;
    throw error;
  }
}

// Dish photos: saved on the phone the first time they are seen, so they still show with no network.
async function dishPhoto(request) {
  const cache = await caches.open('honeymoon-dishes');
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (new URL(request.url).pathname.includes('/dishes/')) event.respondWith(dishPhoto(request));
  else event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
});
