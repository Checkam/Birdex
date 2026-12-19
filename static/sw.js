const CACHE_NAME = 'birdex-v2.18';
const RUNTIME_CACHE = 'birdex-runtime-v2.18';

// Ressources à mettre en cache lors de l'installation
// NOTE: Only cache own files. CDN resources like tailwindcss.com
// don't send CORS headers, causing cache.addAll to fail atomically.
// CDN resources are handled at runtime with graceful fallback.
// Seuls les fichiers légers et essentiels sont pré-cachés.
// Leaflet (carte) et la liste des oiseaux sont chargés à la demande puis mis en
// cache au runtime (Cache First), pour ne pas alourdir l'installation du SW.
// URL identiques à celles de templates/index.html (versionnées ?v=) : à garder synchro
const PRECACHE_URLS = [
  '/',
  '/static/app.bundle.js?v=3.19',
  '/static/app.css?v=3.19',
  '/static/react.production.min.js?v=18.3.1',
  '/static/react-dom.production.min.js?v=18.3.1',
  '/static/icons/icon-96x96.png',
  '/manifest.json'
]

// Installation du Service Worker
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[Service Worker] Precaching app shell');
        return cache.addAll(PRECACHE_URLS);
      })
      .then(() => self.skipWaiting())
  );
});

// Activation du Service Worker
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME && cacheName !== RUNTIME_CACHE) {
            console.log('[Service Worker] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Stratégies de cache
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Ignorer les requêtes non-http(s) (ex: chrome-extension://, chrome://, moz-extension://...)
  // pour éviter les erreurs "Failed to execute 'put' on 'Cache': Request scheme is unsupported"
  if (!/^https?:$/.test(new URL(request.url).protocol)) {
    return; // Laisser le navigateur gérer directement
  }

  const url = new URL(request.url);

  // Laisser passer les requêtes POST/PUT/DELETE SANS toucher au Service Worker
  // Ne PAS intercepter ces requêtes, les laisser passer directement
  if (request.method !== 'GET') {
    return; // Ne rien faire, laisser le navigateur gérer
  }

  // Stratégie pour les API calls dynamiques (découvertes, auth, etc.): Network Only
  // On ne met PAS en cache ces endpoints pour toujours avoir les données à jour
  if (url.pathname.startsWith('/api/discoveries') ||
      url.pathname.startsWith('/api/auth') ||
      url.pathname.startsWith('/api/theme') ||
      url.pathname.startsWith('/api/photos') ||
      url.pathname.startsWith('/api/share') ||
      url.pathname.startsWith('/api/profiles') ||
      url.pathname.startsWith('/api/profile') ||
      url.pathname.startsWith('/api/story-templates') ||
      url.pathname.startsWith('/api/admin')) {
    event.respondWith(fetch(request));
    return;
  }

  // Photos (/media/<id>/<full|thumb>?s=...) : le contenu d'une URL ne change
  // jamais -> Cache First ; seules les réponses 200 sont mises en cache.
  if (url.pathname.startsWith('/media/')) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const responseClone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, responseClone));
          }
          return response;
        });
      })
    );
    return;
  }

  // Stratégie pour les autres API calls (ex: /api/birds): Cache First avec Network Fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      caches.match(request)
        .then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }

          return fetch(request).then((response) => {
            const responseClone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, responseClone);
            });
            return response;
          });
        })
    );
    return;
  }

  // Stratégie pour les assets statiques et CDN (unpkg only): Cache First
  // tailwindcss CDN is NOT intercepted — it doesn't send CORS headers.
  // Note: React, Babel, Tailwind are now self-hosted under /static/
  if (
    url.pathname.startsWith('/static/') ||
    url.origin.includes('unpkg.com')
  ) {
    event.respondWith(
      caches.match(request)
        .then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }

          return fetch(request).then((response) => {
            // Ne cache que les réponses réussies
            if (!response || response.status !== 200 || response.type === 'error') {
              return response;
            }

            const responseClone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, responseClone);
            });

            return response;
          });
        })
    );
    return;
  }

  // Stratégie par défaut pour les images d'oiseaux et autres: Cache First avec fallback réseau
  if (url.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg)$/i)) {
    event.respondWith(
      caches.match(request)
        .then((cachedResponse) => {
          return cachedResponse || fetch(request).then((response) => {
            const responseClone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, responseClone);
            });
            return response;
          });
        })
    );
    return;
  }

  // Pour toutes les autres requêtes: Network First avec fallback cache
  event.respondWith(
    fetch(request)
      .then((response) => {
        const responseClone = response.clone();
        caches.open(RUNTIME_CACHE).then((cache) => {
          cache.put(request, responseClone);
        });
        return response;
      })
      .catch(() => {
        return caches.match(request);
      })
  );
});

// Gestion des messages du client
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => caches.delete(cacheName))
        );
      })
    );
  }
});

// Gestion de la synchronisation en arrière-plan (si supporté)
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-discoveries') {
    event.waitUntil(
      // Ici on pourrait synchroniser les découvertes en attente
      console.log('[Service Worker] Background sync triggered')
    );
  }
});

// Notification push (préparation pour futures fonctionnalités)
self.addEventListener('push', (event) => {
  const options = {
    body: event.data ? event.data.text() : 'Nouvelle notification de Birdex',
    icon: '/static/icons/icon-192x192.png',
    badge: '/static/icons/icon-72x72.png',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    }
  };

  event.waitUntil(
    self.registration.showNotification('Birdex', options)
  );
});

// Gestion du click sur les notifications
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow('/')
  );
});
