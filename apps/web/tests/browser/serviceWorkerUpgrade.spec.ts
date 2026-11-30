import { expect, type Page, test } from '@playwright/test';
import { preview } from 'vite';

// The worker only reports ready once the GPU has drawn the prewarmed field, which takes about a
// minute on the software GPU of headless Chromium.
const LIVE_FIELD_TIMEOUT = 120_000;
// A deploy changes the worker only through its cache version, so build B is build A renamed.
const NEXT_CACHE = 'devtoolora-0123456789ab';

function cacheName(script: string): string {
  const match = script.match(/"(devtoolora-[0-9a-f]{12})"/);

  if (!match?.[1]) throw new Error('The service worker has no versioned cache name.');

  return match[1];
}

async function waitForController(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;

    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        });
      });
    }
  });
}

// A server of its own swaps the worker the way a deploy does, since Playwright cannot route the
// browser's update check. Its own origin also keeps this test's caches away from other tests.
async function startDeployServer(getScript: () => string) {
  const requested: string[] = [];
  const server = await preview({
    configFile: 'apps/web/vite.preview.config.ts',
    logLevel: 'silent',
    plugins: [
      {
        configurePreviewServer(previewServer) {
          previewServer.middlewares.use((request, response, next) => {
            const path = request.url?.split('?')[0] ?? '';

            requested.push(path);

            if (path !== '/sw.js') return next();

            response.setHeader('Cache-Control', 'no-cache');
            response.setHeader('Content-Type', 'text/javascript');
            response.end(getScript());
          });
        },
        name: 'swap-service-worker',
      },
    ],
    preview: { host: '127.0.0.1', port: 0 },
  });
  const origin = server.resolvedUrls?.local[0];

  if (!origin) throw new Error('The deploy preview server has no URL.');

  return { close: () => server.close(), origin, requested };
}

function readWorkerState(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const keys = await caches.keys();

    return {
      caches: keys.filter((key) => key.startsWith('devtoolora-')).sort(),
      isControlled:
        navigator.serviceWorker.controller !== null &&
        navigator.serviceWorker.controller === registration?.active,
      isWaiting: registration?.waiting !== null || registration?.installing !== null,
      state: registration?.active?.state,
    };
  });
}

test('a new deploy takes over an open tab on a normal reload', async ({ page }) => {
  test.setTimeout(LIVE_FIELD_TIMEOUT + 60_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  const buildA = await (await page.request.get('/sw.js')).text();
  const previousCache = cacheName(buildA);
  let script = buildA;
  const server = await startDeployServer(() => script);

  try {
    await page.goto(server.origin);

    // Generations left behind by workers that waited for every tab to close.
    await page.evaluate(async () => {
      await caches.open('devtoolora-aaaaaaaaaaaa');
      await caches.open('devtoolora-bbbbbbbbbbbb');
    });

    await waitForController(page);
    script = buildA.replace(previousCache, NEXT_CACHE);
    server.requested.length = 0;
    await page.reload();

    await expect
      .poll(() => readWorkerState(page), { timeout: 30_000 })
      .toEqual({
        caches: ['devtoolora-assets', NEXT_CACHE].sort(),
        isControlled: true,
        isWaiting: false,
        state: 'activated',
      });

    // Build B ships the same hashed assets, so the upgrade downloads none of them again.
    const precached = new Set(buildA.match(/\/assets\/[^"]+/g));

    expect(server.requested.filter((path) => precached.has(path))).toEqual([]);

    await expect(page.locator('canvas.devtoolora[data-ready="true"]')).toBeVisible({
      timeout: LIVE_FIELD_TIMEOUT,
    });
  } finally {
    await server.close();
  }
});

test('reloads once when a stale chunk fails to load', async ({ page }) => {
  await page.goto('/');
  await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });

  const reloaded = page.waitForEvent('load');

  await page.evaluate(() =>
    setTimeout(() => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))),
  );

  await reloaded;
  await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });

  // A second failure right after the reload is left to the error UI instead of looping.
  const isPrevented = await page.evaluate(() => {
    const event = new Event('vite:preloadError', { cancelable: true });

    window.dispatchEvent(event);

    return event.defaultPrevented;
  });

  expect(isPrevented).toBe(false);
});
