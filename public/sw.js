const SHELL_CACHE = 'panelbd-shell-v2';
const IMAGE_CACHE = 'pb-product-images-v1';
const MAX_IMAGE_ENTRIES = 120;
const SHELL_ASSETS = ['/', '/index.html', '/manifest.json', '/icon.svg', '/pwa-192x192.png'];

function isImageRequest(request, url) {
  if (request.destination === 'image') return true;
  if (url.pathname.startsWith('/api/media/')) return true;
  if (url.hostname.includes('supabase.co') && url.pathname.includes('/storage/v1/object/public/')) {
    return true;
  }
  return /\.(png|jpe?g|webp|gif|svg|avif|ico)$/i.test(url.pathname);
}

function isSupabaseStoragePublic(url) {
  return url.hostname.includes('supabase.co') && url.pathname.includes('/storage/v1/object/public/');
}

function shouldBypassCache(url) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (url.pathname.startsWith('/auth/callback')) return true;
  if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/media/')) return true;
  if (url.hostname.includes('supabase.co') && !isSupabaseStoragePublic(url)) return true;
  return false;
}

async function trimImageCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_IMAGE_ENTRIES) return;
    const excess = keys.length - MAX_IMAGE_ENTRIES;
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  } catch {
    // Ignore cache trimming errors
  }
}

async function cacheImageResponse(cache, request, response) {
  if (!response || (!response.ok && response.type !== 'opaque')) return;
  try {
    await cache.put(request, response.clone());
    await trimImageCache(cache);
  } catch {
    // Ignore quota or opaque put errors
  }
}

async function handleImageFetch(request, url) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request);
  const isImmutableLocal = url.pathname.startsWith('/api/media/');

  if (cached && isImmutableLocal) {
    return cached;
  }

  const networkPromise = fetch(request)
    .then(async (res) => {
      await cacheImageResponse(cache, request, res);
      return res;
    })
    .catch(() => null);

  if (cached) {
    // Stale-while-revalidate: serve locally right away, refresh silently in background
    networkPromise.catch(() => {});
    return cached;
  }

  const fresh = await networkPromise;
  if (fresh) return fresh;

  return new Response('', { status: 504, statusText: 'Image unavailable offline' });
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((c) => c.addAll(SHELL_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  const validCaches = new Set([SHELL_CACHE, IMAGE_CACHE]);
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !validCaches.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  const data = e.data;
  if (!data || data.type !== 'CACHE_PRODUCT_IMAGES' || !Array.isArray(data.urls)) return;

  const uniqueUrls = Array.from(
    new Set(
      data.urls
        .filter((u) => typeof u === 'string' && u.trim().length > 0)
        .slice(0, 40)
    )
  );
  if (!uniqueUrls.length) return;

  e.waitUntil(
    (async () => {
      const cache = await caches.open(IMAGE_CACHE);
      await Promise.allSettled(
        uniqueUrls.map(async (rawUrl) => {
          try {
            const targetUrl = new URL(rawUrl, self.location.origin);
            if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') return;
            const existing = await cache.match(targetUrl.href);
            if (existing) return;
            const isCrossOrigin = targetUrl.origin !== self.location.origin;
            const req = new Request(targetUrl.href, {
              mode: isCrossOrigin ? 'no-cors' : 'cors',
              credentials: 'omit',
            });
            const res = await fetch(req);
            await cacheImageResponse(cache, targetUrl.href, res);
          } catch {
            // Ignore individual image pre-warm failure
          }
        })
      );
    })()
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;

  let url;
  try {
    url = new URL(e.request.url);
  } catch {
    return;
  }

  if (shouldBypassCache(url)) {
    return;
  }

  // Product & catalog images: dedicated LRU image cache (supports opaque cross-origin + /api/media/ + Supabase Storage)
  if (isImageRequest(e.request, url)) {
    e.respondWith(handleImageFetch(e.request, url));
    return;
  }

  // SPA navigation: Network-First with cached app-shell fallback
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then(async (res) => {
          if (res && res.ok) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put('/index.html', res.clone()).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(e.request)) ||
            (await cache.match('/index.html')) ||
            (await cache.match('/')) ||
            new Response('Offline', { status: 503, statusText: 'Offline' })
          );
        })
    );
    return;
  }

  // Static JS/CSS/fonts/manifest: Stale-While-Revalidate
  e.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(e.request);
      const networkPromise = fetch(e.request)
        .then((res) => {
          if (res && res.ok) {
            cache.put(e.request, res.clone()).catch(() => {});
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        networkPromise.catch(() => {});
        return cached;
      }

      const fresh = await networkPromise;
      return fresh || new Response('', { status: 504, statusText: 'Offline' });
    })
  );
});

// Push notification handler
self.addEventListener('push', (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { body: e.data ? e.data.text() : '' };
  }
  const rawUrl = typeof data.url === 'string' ? data.url.trim() : '/';
  const safePath =
    rawUrl.startsWith('/') && !rawUrl.startsWith('//') && !rawUrl.includes('..') ? rawUrl : '/';
  const isUrgent = data.channel === 'pb_urgent';
  const options = {
    body: data.body || 'নতুন আপডেট আছে!',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: data.tag || 'panelbazaar-push',
    renotify: true,
    requireInteraction: isUrgent,
    data: { url: safePath },
    vibrate: isUrgent ? [300, 120, 300] : [200, 100, 200],
    actions: [{ action: 'open', title: 'Open App' }],
  };
  if (typeof data.image === 'string' && data.image.startsWith('https://')) {
    options.image = data.image;
  }

  const badgeTask =
    self.registration && typeof self.registration.setAppBadge === 'function'
      ? self.registration.setAppBadge().catch(() => {})
      : Promise.resolve();

  e.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || 'Panel Bazaar BD', options),
      badgeTask,
    ])
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const rawUrl =
    e.notification.data && typeof e.notification.data.url === 'string'
      ? e.notification.data.url.trim()
      : '/';
  const safePath =
    rawUrl.startsWith('/') && !rawUrl.startsWith('//') && !rawUrl.includes('..') ? rawUrl : '/';
  const targetUrl = new URL(safePath, self.location.origin).href;

  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            return client.navigate(targetUrl).then(() => client.focus());
          }
          return client.focus();
        }
      }
      return clients.openWindow(targetUrl);
    })
  );
});
