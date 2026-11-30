import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Runs in the browser: serviceWorkerSource ships this function's text, so it may only use its
// parameters and service worker globals.
function serviceWorker(cacheName: string, appShell: string[]): void {
  const worker = self as unknown as ServiceWorkerGlobalScope;
  // Only the hashed assets never change; every other URL keeps its name across deploys.
  const immutable = new Set(appShell.filter((url) => url.startsWith('/assets/')));
  const fromCache = (request: RequestInfo): Promise<Response | undefined> =>
    caches.open(cacheName).then((cache) => cache.match(request, { ignoreVary: true }));

  function fromNetwork(request: Request): Promise<Response> {
    return fetch(request).then((response) => {
      // A 404 or a partial 206 (wasm range requests) must never be served from the cache.
      if (response.status !== 200) return response;

      const copy = response.clone();

      void caches.open(cacheName).then((cache) => cache.put(request, copy));

      return response;
    });
  }

  // A cached canonical URL redirect cannot be replayed as a navigation response.
  function replayable(cached: Response | undefined): Response {
    if (!cached?.redirected) return cached ?? Response.error();

    return new Response(cached.body, cached);
  }

  // A waiting worker would keep open tabs on the old build across deploys, so take over at once.
  worker.addEventListener('install', (event) => {
    event.waitUntil(
      caches
        .open(cacheName)
        .then((cache) => Promise.allSettled(appShell.map((url) => cache.add(url))))
        .then(() => worker.skipWaiting()),
    );
  });

  // Tabs still on the old build lose its chunks here; reloadOnStaleChunk moves them to this one.
  worker.addEventListener('activate', (event) => {
    const isOld = (key: string) => key.startsWith('devtoolora-') && key !== cacheName;

    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter(isOld).map((key) => caches.delete(key))))
        .catch(() => undefined)
        .then(() => worker.clients.claim()),
    );
  });

  worker.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.method !== 'GET' || url.origin !== worker.location.origin) return;

    if (immutable.has(url.pathname)) {
      event.respondWith(fromCache(request).then((cached) => cached ?? fromNetwork(request)));

      return;
    }

    const fallback = () =>
      fromCache(request).then((cached) =>
        request.mode === 'navigate' && !cached ? fromCache('/__spa-fallback.html') : cached,
      );

    event.respondWith(fromNetwork(request).catch(() => fallback().then(replayable)));
  });
}

export function serviceWorkerSource(precache: string[], cacheVersion: string): string {
  const cacheName = JSON.stringify(`devtoolora-${cacheVersion}`);

  return `(${serviceWorker.toString()})(${cacheName}, ${JSON.stringify(precache)});\n`;
}

export function writeServiceWorker(
  outDir: string,
  shellPages: string[],
  isPrecachedAsset: (file: string) => boolean,
): void {
  const assets = readdirSync(join(outDir, 'assets'))
    .filter((file) => /\.(css|m?js)$/.test(file) && isPrecachedAsset(file))
    .sort()
    .map((file) => `/assets/${file}`);
  const precache = [
    ...shellPages,
    // The fetch handler serves this shell for every page not visited yet while offline.
    '/__spa-fallback.html',
    '/manifest.webmanifest',
    ...assets,
  ];
  const cacheHash = createHash('sha256');

  for (const url of precache) {
    const candidate = url === '/' ? join(outDir, 'index.html') : join(outDir, url.slice(1));
    const filePath = statSync(candidate).isDirectory() ? join(candidate, 'index.html') : candidate;

    cacheHash.update(url).update(readFileSync(filePath));
  }

  writeFileSync(
    join(outDir, 'sw.js'),
    serviceWorkerSource(precache, cacheHash.digest('hex').slice(0, 12)),
  );
}
