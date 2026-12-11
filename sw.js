
const CACHE_NAME = 'wave-v3';

const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json'
];

// Install the updated Wave app shell.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async cache => {
        for (const file of APP_FILES) {
          try {
            await cache.add(file);
          } catch (error) {
            console.warn('Wave cache skipped:', file, error);
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});

// Remove old Wave caches and activate the new service worker.
self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(name => name.startsWith('wave-') && name !== CACHE_NAME)
          .map(name => caches.delete(name))
      );

      await self.clients.claim();
    })()
  );
});

// Network first, with cached content available when offline.
self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Do not intercept requests to Supabase or other external services.
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();

          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, copy);
          });
        }

        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);

        if (cached) return cached;

        // Show the app shell if a page is requested while offline.
        if (request.mode === 'navigate') {
          return caches.match('./index.html');
        }

        return new Response('You are offline. Please reconnect and try again.', {
          status: 503,
          headers: {
            'Content-Type': 'text/plain'
          }
        });
      })
  );
});
