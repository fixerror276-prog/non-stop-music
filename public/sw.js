const CACHE_NAME = 'nonstop-music-webapk-v12.16';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/logo.png',
  '/icon-192.png',
  '/icon-512.png',
  '/css/mochy.css',
  '/js/mochy-audio.js',
  '/js/mochy-lyrics.js',
  '/js/aura-snow.js',
  '/js/mochy-app.js',
  '/otp-auth.js',
  '/js/aura-pwa.js'
];

// Install: Cache complete app shell for full offline support & WebAPK validation
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SW] Cache addAll warning:', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate: Clean up previous cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch: Network First for fresh updates, Cache Fallback for offline WebAPK support
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Bypass cache for manifest, audio streams & dynamic APIs
  if (
    url.pathname.includes('manifest') ||
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('saavncdn') ||
    url.hostname.includes('googlevideo') ||
    url.hostname.includes('googleapis')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.status === 200 && event.request.method === 'GET') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
