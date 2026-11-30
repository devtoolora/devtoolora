const RELOAD_KEY = 'devtoolora:stale-chunk-reload';
// A chunk that still fails after a fresh load is left to the error UI instead of reloading again.
const RELOAD_INTERVAL_MS = 10_000;

// Reloads at most once per interval; without session storage it never reloads, so it never loops.
export function reloadOnStaleChunk(
  getStorage: () => Storage,
  reload: () => void,
  now = Date.now(),
): boolean {
  try {
    const storage = getStorage();

    if (now - Number(storage.getItem(RELOAD_KEY)) < RELOAD_INTERVAL_MS) return false;

    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    return false;
  }

  reload();

  return true;
}

// A tab from an older deploy can request chunks the host no longer serves; a fresh load fixes it.
export function listenForStaleChunks(): () => void {
  const handlePreloadError = (event: Event): void => {
    if (
      reloadOnStaleChunk(
        () => window.sessionStorage,
        () => window.location.reload(),
      )
    ) {
      event.preventDefault();
    }
  };

  window.addEventListener('vite:preloadError', handlePreloadError);

  return () => window.removeEventListener('vite:preloadError', handlePreloadError);
}
