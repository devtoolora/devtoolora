import assert from 'node:assert/strict';
import { describe, it, vi } from 'vitest';
import { reloadOnStaleChunk } from '../src/lib/reloadOnStaleChunk';
import { blockedStorage } from './blockedStorage';

function memoryStorage(): Storage {
  const values = new Map<string, string>();

  return {
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: () => null,
    get length() {
      return values.size;
    },
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

describe('reloadOnStaleChunk', () => {
  it('reloads once and not again within ten seconds', () => {
    const storage = memoryStorage();
    const reload = vi.fn();

    assert.equal(
      reloadOnStaleChunk(() => storage, reload, 100_000),
      true,
    );

    assert.equal(
      reloadOnStaleChunk(() => storage, reload, 109_999),
      false,
    );

    assert.equal(reload.mock.calls.length, 1);
  });

  it('reloads again once the interval has passed', () => {
    const storage = memoryStorage();
    const reload = vi.fn();

    reloadOnStaleChunk(() => storage, reload, 100_000);

    assert.equal(
      reloadOnStaleChunk(() => storage, reload, 110_000),
      true,
    );

    assert.equal(reload.mock.calls.length, 2);
  });

  it('never reloads without session storage', () => {
    const reload = vi.fn();

    assert.equal(reloadOnStaleChunk(blockedStorage, reload), false);

    assert.equal(
      reloadOnStaleChunk(() => {
        throw new DOMException('denied', 'SecurityError');
      }, reload),
      false,
    );

    assert.equal(reload.mock.calls.length, 0);
  });
});
