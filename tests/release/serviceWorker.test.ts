import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { serviceWorkerSource } from '../../scripts/vite/service-worker';

type Listener = (event: Record<string, unknown>) => void;
type CacheEntries = Map<string, string>;

const ORIGIN = 'https://example.test';
const CURRENT = 'devtoolora-abc123def456';
const ASSET = '/assets/app-AbCd1234.js';

const ASSETS = 'devtoolora-assets';

const keyOf = (request: string | { url: string }) =>
  new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;

function read(entries: CacheEntries | undefined, request: string | { url: string }) {
  const body = entries?.get(keyOf(request));

  return body === undefined ? undefined : new Response(body);
}

// Runs the shipped source in an empty context, so any reference outside the function fails.
function startWorker(
  precache: string[],
  fetch?: (request: unknown) => Promise<Response>,
  existing: Record<string, Record<string, string>> = {},
) {
  const listeners = new Map<string, Listener>();
  const added: string[] = [];
  const stored: string[] = [];
  const takeovers: string[] = [];
  const store = new Map(
    Object.entries(existing).map(([name, entries]) => [
      name,
      new Map(Object.entries(entries).map(([url, body]) => [keyOf(url), body])),
    ]),
  );

  const open = async (name: string) => {
    const entries = store.get(name) ?? new Map<string, string>();

    store.set(name, entries);

    return {
      add: async (url: string) => {
        added.push(url);
        entries.set(keyOf(url), `precached ${url}`);
      },
      delete: async (request: { url: string }) => entries.delete(keyOf(request)),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
      match: async (request: string | { url: string }) => read(entries, request),
      put: async (request: { url: string }) => void stored.push(request.url),
    };
  };

  const self = {
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    clients: { claim: async () => void takeovers.push('claim') },
    location: { origin: ORIGIN },
    skipWaiting: async () => void takeovers.push('skipWaiting'),
  };

  runInNewContext(serviceWorkerSource(precache, 'abc123def456'), {
    Promise,
    Response,
    Set,
    URL,
    caches: {
      delete: async (key: string) => {
        if (key.endsWith('-locked')) throw new Error(`cannot delete ${key}`);

        store.delete(key);
        takeovers.push(`delete ${key}`);
      },
      keys: async () => [...store.keys()],
      open,
    },
    fetch,
    self,
  });

  const run = async (type: string) => {
    const pending: Promise<unknown>[] = [];

    listeners.get(type)?.({ waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
  };

  const respond = async (path: string, mode = 'cors'): Promise<string> => {
    let pending: Promise<Response> | undefined;

    listeners.get('fetch')?.({
      request: { method: 'GET', mode, url: `${ORIGIN}${path}` },
      respondWith: (response: Promise<Response>) => (pending = response),
    });

    const response = await pending;

    return response?.type === 'error' ? 'error' : ((await response?.text()) ?? 'none');
  };

  return { added, listeners, respond, run, store, stored, takeovers };
}

const offline = async (): Promise<Response> => {
  throw new TypeError('offline');
};

const online = async (request: unknown): Promise<Response> =>
  new Response(`network ${new URL((request as { url: string }).url).pathname}`);

describe('service worker source', () => {
  it('precaches the app shell under the versioned cache name', async () => {
    const { added, run, store } = startWorker(['/', '/tools']);

    await run('install');

    assert.deepEqual(added, ['/', '/tools']);
    assert.deepEqual([...store.keys()], [CURRENT, ASSETS]);
    assert.match(serviceWorkerSource([], 'abc123def456'), /"devtoolora-abc123def456"/);
  });

  it('downloads only new hashed assets and drops the ones the build no longer uses', async () => {
    const kept = '/assets/kept-AbCd1234.js';
    const dropped = '/assets/dropped-AbCd1234.js';
    const added = '/assets/added-AbCd1234.js';
    const worker = startWorker(['/', kept, added], undefined, {
      [ASSETS]: { [kept]: 'cached', [dropped]: 'cached' },
    });

    await worker.run('install');
    await worker.run('activate');

    assert.deepEqual(worker.added, ['/', added]);

    assert.deepEqual([...(worker.store.get(ASSETS)?.keys() ?? [])].sort(), [
      keyOf(added),
      keyOf(kept),
    ]);
  });

  it('takes over open tabs and deletes older generations', async () => {
    const { run, store, takeovers } = startWorker(['/'], undefined, {
      'devtoolora-old': {},
      [CURRENT]: {},
      'other-cache': {},
    });

    await run('install');
    await run('activate');

    assert.deepEqual([...store.keys()], [CURRENT, 'other-cache', ASSETS]);
    assert.deepEqual(takeovers, ['skipWaiting', 'delete devtoolora-old', 'claim']);
  });

  it('takes over open tabs even when cleanup fails', async () => {
    const { run, takeovers } = startWorker(['/'], undefined, { 'devtoolora-locked': {} });

    await run('activate');

    assert.deepEqual(takeovers, ['claim']);
  });

  it('serves hashed assets from the cache first', async () => {
    const worker = startWorker([ASSET], online, { [ASSETS]: { [ASSET]: 'cached' } });

    assert.equal(await worker.respond(ASSET), 'cached');
  });

  it('fetches every other URL from the network first', async () => {
    const worker = startWorker([ASSET], online, {
      [CURRENT]: { [`${ORIGIN}/tools/base64.data`]: 'cached', [`${ORIGIN}/`]: 'cached' },
    });

    assert.equal(await worker.respond('/tools/base64.data'), 'network /tools/base64.data');
    assert.equal(await worker.respond('/', 'navigate'), 'network /');
  });

  it('falls back to the cache while offline', async () => {
    const worker = startWorker([ASSET], offline, {
      [CURRENT]: { [`${ORIGIN}/logo.svg`]: 'cached', '/__spa-fallback.html': 'shell' },
    });

    assert.equal(await worker.respond('/logo.svg'), 'cached');
    assert.equal(await worker.respond('/tools/base64.data'), 'error');
    assert.equal(await worker.respond('/tools/base64', 'navigate'), 'shell');
  });

  it('ignores cross-origin and non-GET requests', () => {
    const { listeners } = startWorker([]);
    let responded = false;
    const respondWith = () => (responded = true);

    listeners.get('fetch')?.({
      request: { method: 'POST', url: 'https://example.test/' },
      respondWith,
    });

    listeners.get('fetch')?.({
      request: { method: 'GET', url: 'https://cdn.test/a.js' },
      respondWith,
    });

    assert.equal(responded, false);
  });

  it('caches only complete successful responses', async () => {
    const statuses: Record<string, number> = { '/a.wasm': 200, '/b.wasm': 206, '/c.wasm': 404 };
    const { listeners, stored } = startWorker([], async (request) => {
      const status = statuses[new URL((request as { url: string }).url).pathname] ?? 500;

      return new Response(status === 206 || status === 200 ? 'x' : null, { status });
    });
    const responses: Promise<unknown>[] = [];

    for (const path of Object.keys(statuses))
      listeners.get('fetch')?.({
        request: { method: 'GET', mode: 'cors', url: `https://example.test${path}` },
        respondWith: (response: Promise<unknown>) => responses.push(response),
      });

    await Promise.all(responses);
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.deepEqual(stored, ['https://example.test/a.wasm']);
  });
});
