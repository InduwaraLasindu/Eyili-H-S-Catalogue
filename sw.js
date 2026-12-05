const release = '20261205-2';
const shellName = 'eyili-catalogue-shell-' + release;
const photosName = 'eyili-catalogue-photos-v1';
const shellPaths = [
  './', './index.html', './styles.css', './theme.css', './enhanced.css', './theme.js', './app.js',
  './search.js', './voice.js', './tools-ui.js', './catalogue-tools.js', './offline.js',
  './catalogue.config.js', './catalogue.json', './packing.js', './assets/bricolage.woff2', './assets/eyili-home-and-style.webp', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './catalogue-qr.png', './assets/facebook-qr.png', './screensaver.js', './display-clock.js', './screensaver.css'
];
const scope = new URL('./', self.location.href);
const shellUrls = new Set(shellPaths.map(path => {
  const url = new URL(path, scope);
  if (/\.(?:js|css)$/.test(path) || path === './catalogue.json') url.searchParams.set('v', release);
  return url.href;
}));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellName);
    await cache.addAll([...shellUrls].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('eyili-catalogue-shell-') && key !== shellName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cachedPhoto(request) {
  try {
    const cache = await caches.open(photosName);
    const hit = await cache.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch {
    return Response.error();
  }
}

async function cachedShell(cache, key) {
  const response = await cache.match(key);
  if (!response) return null;
  if (!new URL(key).pathname.endsWith('/catalogue.json')) return response;
  const headers = new Headers(response.headers);
  headers.set('X-Eyili-Cached', '1');
  headers.delete('Content-Encoding');
  headers.delete('Content-Length');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function networkWithCache(request, key) {
  let cache;
  try { cache = await caches.open(shellName); }
  catch { return fetch(request); }
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) {
      await cache.put(key, response.clone()).catch(() => {});
      return response;
    }
    return (await cachedShell(cache, key)) || response;
  } catch {
    return (await cachedShell(cache, key)) || Response.error();
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const relative = url.pathname.slice(scope.pathname.length);
  if (/^assets\/\d{3,6}\.webp$/.test(relative)) {
    event.respondWith(cachedPhoto(request));
    return;
  }
  if (request.mode === 'navigate' && (relative === '' || relative === 'index.html')) {
    event.respondWith(networkWithCache(request, scope.href));
    return;
  }
  if (shellUrls.has(url.href)) event.respondWith(networkWithCache(request, url.href));
});
