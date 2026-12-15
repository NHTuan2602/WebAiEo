/**
 * Client-side deployed build version detection & safe auto-reload guard.
 * Ensures every student/teacher tab refreshes onto the newest production build
 * without interrupting an active IELTS exam, Speaking recording, or Test Builder session.
 */

export const RELOADED_BUILD_SESSION_KEY = 'ielts_reloaded_build_id_v1';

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

export async function performHardReloadForBuild(targetBuildId, { force = false } = {}) {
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
  window.location.reload();
  return true;
}
