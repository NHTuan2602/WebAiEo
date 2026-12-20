/**
 * Client-side deployed build version detection & safe auto-reload guard.
 * Ensures every student/teacher tab refreshes onto the newest production build
 * without interrupting an active IELTS exam, Speaking recording, or Test Builder session.
 */

export const RELOADED_BUILD_SESSION_KEY = 'ielts_reloaded_build_id_v1';
const TRANSIENT_RELOAD_QUERY_PARAMS = ['_v', '_chunk_retry', '_recover'];

export function getClientBuildId() {
  try {
    // Injected at build time by vite.config.js (`define.__APP_BUILD_ID__`)
    // eslint-disable-next-line no-undef
    return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__.trim() : '';
  } catch {
    return '';
  }
}

export function isBuildUpdateAvailable(serverBuildId, clientBuildId, { isDev = false } = {}) {
  if (isDev) return false;
  const sId = String(serverBuildId || '').trim();
  const cId = String(clientBuildId || '').trim();
  if (!sId || !cId) return false;
  return sId !== cId;
}

export function isProtectedWorkState({
  view = '',
  gameSubState = '',
  hasOpenGradingModal = false
} = {}) {
  if (view === 'EXAM_MODE' || view === 'SPEAKING_EXAM_ROOM' || view === 'EXAM_BUILDER') {
    return true;
  }
  if (hasOpenGradingModal) {
    return true;
  }
  if (
    view === 'GAME_ARENA' &&
    (gameSubState === 'PLAYING' || gameSubState === 'COUNTDOWN' || gameSubState === 'TRANSITION')
  ) {
    return true;
  }
  return false;
}

export function hasAlreadyReloadedForBuild(targetBuildId, storage = null) {
  const clean = String(targetBuildId || '').trim();
  if (!clean) return false;
  const store = storage || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
  if (!store) return false;
  try {
    return store.getItem(RELOADED_BUILD_SESSION_KEY) === clean;
  } catch {
    return false;
  }
}

/**
 * Build a same-origin URL with a fresh cache-busting query token so iOS Safari /
 * Zalo / Messenger WebViews bypass stale cached index.html & negative module-map state.
 */
export function buildCacheBustedReloadUrl(rawHref, token = '', paramName = '_v') {
  const safeParam = String(paramName || '_v').trim() || '_v';
  const safeToken = String(token || Date.now().toString(36)).trim().slice(0, 40);
  try {
    const parsed = new URL(String(rawHref || '/'), 'https://placeholder.local');
    TRANSIENT_RELOAD_QUERY_PARAMS.forEach(k => parsed.searchParams.delete(k));
    parsed.searchParams.set(safeParam, safeToken);
    if (/^https?:\/\//i.test(String(rawHref || ''))) {
      return parsed.toString();
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    const sep = String(rawHref || '/').includes('?') ? '&' : '?';
    return `${rawHref || '/'}${sep}${encodeURIComponent(safeParam)}=${encodeURIComponent(safeToken)}`;
  }
}

/** Strip transient cache-busting query parameters from the URL bar after a reload. */
export function cleanupReloadQueryParams() {
  if (typeof window === 'undefined' || !window.history?.replaceState) return false;
  try {
    const parsed = new URL(window.location.href);
    let changed = false;
    TRANSIENT_RELOAD_QUERY_PARAMS.forEach(k => {
      if (parsed.searchParams.has(k)) {
        parsed.searchParams.delete(k);
        changed = true;
      }
    });
    if (!changed) return false;
    const nextUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    window.history.replaceState(window.history.state, '', nextUrl);
    return true;
  } catch {
    return false;
  }
}

export async function performHardReloadForBuild(targetBuildId, { force = false, paramName = '_v' } = {}) {
  if (typeof window === 'undefined') return false;
  const clean = String(targetBuildId || '').trim();
  if (!force && clean && hasAlreadyReloadedForBuild(clean)) {
    return false;
  }
  if (clean) {
    try {
      sessionStorage.setItem(RELOADED_BUILD_SESSION_KEY, clean);
    } catch {}
  }
  // Best-effort Service Worker update check (capped at 350ms so reload never hangs)
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker?.getRegistration) {
      await Promise.race([
        navigator.serviceWorker.getRegistration().then(reg => reg?.update?.()).catch(() => {}),
        new Promise(resolve => setTimeout(resolve, 350))
      ]);
    }
  } catch {}
  try {
    const token = clean ? `${clean.slice(0, 16)}-${Date.now().toString(36)}` : Date.now().toString(36);
    const bustedUrl = buildCacheBustedReloadUrl(window.location.href, token, paramName);
    window.location.replace(bustedUrl);
  } catch {
    window.location.reload();
  }
  return true;
}
