import { lazy } from 'react';

const RETRY_STORAGE_KEY = 'ielts_chunk_reload_retry_v1';

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '');
  return (
    err?.name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg)
  );
}

export function lazyWithRetry(importer, chunkName = 'view') {
  return lazy(async () => {
    try {
      const mod = await importer();
      try {
        sessionStorage.removeItem(`${RETRY_STORAGE_KEY}:${chunkName}`);
      } catch (_err) {}
      return mod;
    } catch (err) {
      if (typeof window !== 'undefined' && isChunkLoadError(err)) {
        const key = `${RETRY_STORAGE_KEY}:${chunkName}`;
        let alreadyRetried = false;
        try {
          alreadyRetried = sessionStorage.getItem(key) === '1';
          if (!alreadyRetried) {
            sessionStorage.setItem(key, '1');
          }
        } catch (_err) {}
        if (!alreadyRetried) {
          window.location.reload();
          return new Promise(() => {});
        }
      }
      throw err;
    }
  });
}
