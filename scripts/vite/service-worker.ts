import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Runs in the browser like serviceWorker. Hashed assets already cached by an earlier build are
// kept, so a deploy downloads only the new ones; pages are fetched again for every build.
async function precacheBuild(
  cacheName: string,
  assetCacheName: string,
  appShell: string[],
): Promise<void> {
  const [pageCache, assetCache] = await Promise.all([
    caches.open(cacheName),
    caches.open(assetCacheName),
  ]);
  const present = new Set(
    (await assetCache.keys()).map((request) => new URL(request.url).pathname),
  );

  await Promise.allSettled(
    appShell.map((url) => {
      if (!url.startsWith('/assets/')) return pageCache.add(url);

      return present.has(url) ? undefined : assetCache.add(url);
    }),
  );
}

// Runs in the browser like serviceWorker. Tabs still on the old build lose its chunks here;
// reloadOnStaleChunk moves them to this one.
async function dropOldBuilds(
  cacheName: string,
  assetCacheName: string,
  assets: Set<string>,
): Promise<void> {
  const assetCache = await caches.open(assetCacheName);
  const stale = (await assetCache.keys()).filter(
    (request) => !assets.has(new URL(request.url).pathname),
  );
  const isOld = (key: string) =>
    key.startsWith('devtoolora-') && key !== cacheName && key !== assetCacheName;

  await Promise.all([
    ...stale.map((request) => assetCache.delete(request)),
    ...(await caches.keys()).filter(isOld).map((key) => caches.delete(key)),
  ]);
}

// Runs in the browser: serviceWorkerSource ships this function's text, so it may only use its
// parameters and service worker globals.
function serviceWorker(
  cacheName: string,
  appShell: string[],
  precache: typeof precacheBuild,
  dropOldCaches: typeof dropOldBuilds,
): void {
  const worker = self as unknown as ServiceWorkerGlobalScope;
  // Hashed assets never change, so they share one cache across builds and a deploy downloads only
  // the new ones. Every other URL keeps its name across deploys and lives in this build's cache.
  const assetCacheName = 'devtoolora-assets';
  const assets = new Set(appShell.filter((url) => url.startsWith('/assets/')));
  const fromCache = (name: string, request: RequestInfo): Promise<Response | undefined> =>
    caches.open(name).then((cache) => cache.match(request, { ignoreVary: true }));

  function fromNetwork(name: string, request: Request): Promise<Response> {
    return fetch(request).then((response) => {
      // A 404 or a partial 206 (wasm range requests) must never be served from the cache.
      if (response.status !== 200) return response;

      const copy = response.clone();

      void caches.open(name).then((cache) => cache.put(request, copy));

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
    event.waitUntil(precache(cacheName, assetCacheName, appShell).then(() => worker.skipWaiting()));
  });

  worker.addEventListener('activate', (event) => {
    event.waitUntil(
      dropOldCaches(cacheName, assetCacheName, assets)
        .catch(() => undefined)
        .then(() => worker.clients.claim()),
    );
  });

  worker.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.method !== 'GET' || url.origin !== worker.location.origin) return;

    if (assets.has(url.pathname)) {
      event.respondWith(
        fromCache(assetCacheName, request).then(
          (cached) => cached ?? fromNetwork(assetCacheName, request),
        ),
      );

      return;
    }

    const fallback = () =>
      fromCache(cacheName, request).then((cached) =>
        request.mode === 'navigate' && !cached
          ? fromCache(cacheName, '/__spa-fallback.html')
          : cached,
      );

    event.respondWith(fromNetwork(cacheName, request).catch(() => fallback().then(replayable)));
  });
}

export function serviceWorkerSource(precache: string[], cacheVersion: string): string {
  const cacheName = JSON.stringify(`devtoolora-${cacheVersion}`);

  return `(${serviceWorker.toString()})(${cacheName}, ${JSON.stringify(precache)}, ${precacheBuild.toString()}, ${dropOldBuilds.toString()});\n`;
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
