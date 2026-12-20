import { createElement, lazy, useEffect, useState } from 'react';
import {
  buildCacheBustedReloadUrl,
  getClientBuildId,
  isBuildUpdateAvailable
} from './appVersionGuard.js';

export const RETRY_STORAGE_KEY = 'ielts_chunk_reload_retry_v2';
const LEGACY_RETRY_STORAGE_KEY = 'ielts_chunk_reload_retry_v1';
const RELOAD_BUDGET_WINDOW_MS = 90 * 1000;
const MAX_AUTO_RELOADS_PER_WINDOW = 2;
const IN_PLACE_RETRY_DELAYS_MS = [450, 1100];

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '');
  return (
    err?.name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /Unable to preload CSS for/i.test(msg) ||
    /Failed to load module script/i.test(msg) ||
    (err?.name === 'TypeError' && /^Load failed$/i.test(msg.trim()))
  );
}

function defaultSleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function getStorageSafe(explicitStorage = null) {
  if (explicitStorage) return explicitStorage;
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function readChunkReloadBudget(chunkName = 'view', { storage = null, nowMs = Date.now() } = {}) {
  const store = getStorageSafe(storage);
  const key = `${RETRY_STORAGE_KEY}:${chunkName}`;
  if (!store) return { count: 0, ts: 0, expired: true };
  try {
    const raw = store.getItem(key);
    if (!raw) return { count: 0, ts: 0, expired: true };
    const parsed = JSON.parse(raw);
    const ts = Number(parsed?.ts) || 0;
    const count = Math.max(0, Math.floor(Number(parsed?.count) || 0));
    if (!ts || nowMs - ts >= RELOAD_BUDGET_WINDOW_MS) {
      return { count: 0, ts: 0, expired: true };
    }
    return { count, ts, expired: false };
  } catch {
    return { count: 0, ts: 0, expired: true };
  }
}

export function consumeChunkReloadBudget(chunkName = 'view', { storage = null, nowMs = Date.now() } = {}) {
  const store = getStorageSafe(storage);
  const key = `${RETRY_STORAGE_KEY}:${chunkName}`;
  const prev = readChunkReloadBudget(chunkName, { storage: store, nowMs });
  if (prev.count >= MAX_AUTO_RELOADS_PER_WINDOW) {
    return { allowed: false, count: prev.count };
  }
  const nextCount = prev.count + 1;
  const windowStart = prev.expired ? nowMs : prev.ts;
  if (store) {
    try {
      store.setItem(key, JSON.stringify({ count: nextCount, ts: windowStart }));
    } catch {
      // If sessionStorage is blocked (strict Safari Private Mode), allow only once via window memory guard
      if (typeof window !== 'undefined') {
        if (window.__ieltsChunkReloadedFallback) {
          return { allowed: false, count: MAX_AUTO_RELOADS_PER_WINDOW };
        }
        window.__ieltsChunkReloadedFallback = true;
      }
    }
  }
  return { allowed: true, count: nextCount };
}

export function clearChunkReloadBudget(chunkName = 'view', { storage = null } = {}) {
  const store = getStorageSafe(storage);
  if (!store) return;
  try {
    store.removeItem(`${RETRY_STORAGE_KEY}:${chunkName}`);
    store.removeItem(`${LEGACY_RETRY_STORAGE_KEY}:${chunkName}`);
  } catch {}
}

async function fetchServerBuildIdSafe(fetchImpl, timeoutMs = 2500) {
  if (typeof fetchImpl !== 'function') return '';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl('/api/version', {
      cache: 'no-store',
      ...(controller ? { signal: controller.signal } : {})
    });
    if (!res?.ok) return '';
    const data = await res.json().catch(() => null);
    return String(data?.buildId || '').trim();
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function triggerCacheBustedReload(chunkName, buildIdHint = '') {
  if (typeof window === 'undefined') return;
  const token = buildIdHint
    ? `${String(buildIdHint).slice(0, 12)}-${Date.now().toString(36)}`
    : `${String(chunkName || 'v').slice(0, 10)}-${Date.now().toString(36)}`;
  const targetUrl = buildCacheBustedReloadUrl(window.location.href, token, '_chunk_retry');
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker?.getRegistration) {
      navigator.serviceWorker.getRegistration().then(reg => reg?.update?.()).catch(() => {});
    }
  } catch {}
  try {
    window.location.replace(targetUrl);
  } catch {
    window.location.reload();
  }
}

function navigateSafelyToHome(chunkName) {
  clearChunkReloadBudget(chunkName);
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('ielts_nav_session_v1');
  } catch {}
  const targetUrl = buildCacheBustedReloadUrl(`${window.location.pathname || '/'}`, Date.now().toString(36), '_recover');
  try {
    window.location.replace(targetUrl);
  } catch {
    window.location.href = '/';
  }
}

/**
 * Inline resilient fallback rendered inside `<Suspense>` only when all automatic
 * retries & cache-busted reloads were exhausted (e.g. phone lost 4G/Wi-Fi).
 * Keeps `<App />` mounted and avoids false-positive full-app crash alerts.
 */
function createChunkRecoveryComponent(chunkName, error) {
  const detailMsg = String(error?.message || error || 'Module load failed').slice(0, 160);
  return function ChunkLoadRecoveryCard() {
    const [reloading, setReloading] = useState(false);
    const [isOffline, setIsOffline] = useState(() =>
      typeof navigator !== 'undefined' && navigator.onLine === false
    );

    const handleManualReload = () => {
      if (reloading) return;
      setReloading(true);
      clearChunkReloadBudget(chunkName);
      triggerCacheBustedReload(chunkName);
    };

    useEffect(() => {
      if (typeof window === 'undefined') return undefined;
      const onOnline = () => {
        setIsOffline(false);
        setReloading(true);
        clearChunkReloadBudget(chunkName);
        triggerCacheBustedReload(chunkName);
      };
      const onOffline = () => setIsOffline(true);
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }, []);

    return createElement(
      'div',
      {
        role: 'alert',
        'data-testid': 'chunk-load-recovery-card',
        className: 'min-h-[60vh] flex items-center justify-center p-4 sm:p-8'
      },
      createElement(
        'div',
        {
          className:
            'w-full max-w-md rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] shadow-lg p-6 text-center space-y-4'
        },
        createElement(
          'div',
          {
            className:
              'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-500/30'
          },
          isOffline ? 'Mất kết nối mạng tạm thời' : 'Kết nối tải trang bị gián đoạn'
        ),
        createElement(
          'h2',
          { className: 'text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#FAFAFA]' },
          'Không thể tải màn hình này ngay lúc này'
        ),
        createElement(
          'p',
          { className: 'text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed' },
          isOffline
            ? 'Thiết bị của bạn đang mất mạng. Trang sẽ tự động tải lại ngay khi có Wi-Fi / 4G trở lại.'
            : 'Mạng vừa chập chờn hoặc hệ thống vừa cập nhật phiên bản mới. Hãy bấm tải lại để nhận bản mới nhất — dữ liệu đăng nhập vẫn được giữ nguyên.'
        ),
        createElement(
          'div',
          { className: 'flex flex-wrap items-center justify-center gap-2 pt-1' },
          createElement(
            'button',
            {
              type: 'button',
              disabled: reloading,
              onClick: handleManualReload,
              className:
                'px-4 py-2 rounded-lg bg-[#0369A1] hover:bg-[#075985] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors'
            },
            reloading ? 'Đang tải lại...' : 'Tải lại ngay'
          ),
          createElement(
            'button',
            {
              type: 'button',
              onClick: () => navigateSafelyToHome(chunkName),
              className:
                'px-4 py-2 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] dark:bg-[#27272A] dark:hover:bg-[#3F3F46] text-[#0F172A] dark:text-[#FAFAFA] text-xs sm:text-sm font-bold transition-colors'
            },
            'Về Trang Chủ'
          )
        ),
        createElement(
          'p',
          { className: 'text-[11px] font-mono text-[#64748B] dark:text-[#71717A] truncate' },
          `${chunkName}: ${detailMsg}`
        )
      )
    );
  };
}

/**
 * Core resilient dynamic-import loader (purely injectable for unit tests).
 * 1) Tries importer().
 * 2) On chunk/module fetch error:
 *    - Checks /api/version to detect post-deploy stale build immediately.
 *    - If same build & online, retries in-place with backoff (beats transient Wi-Fi blips).
 *    - If still failing while online & within 90s reload budget, triggers cache-busted reload
 *      (beats Safari/WebKit negative module-map cache & stale WebView HTML cache).
 *    - If offline or reload budget exhausted, renders inline recovery card instead of
 *      crashing the whole React tree & firing false-positive crash telemetry.
 */
export async function loadChunkWithRetry(
  importer,
  {
    chunkName = 'view',
    storage = null,
    sleep = defaultSleep,
    retryDelaysMs = IN_PLACE_RETRY_DELAYS_MS,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
    clientBuildId = getClientBuildId(),
    isDev = Boolean(import.meta.env?.DEV),
    isOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
    canHardReload = typeof window !== 'undefined',
    onHardReload = (name, buildIdHint) => triggerCacheBustedReload(name, buildIdHint),
    now = () => Date.now()
  } = {}
) {
  let lastErr = null;
  try {
    const mod = await importer();
    clearChunkReloadBudget(chunkName, { storage });
    return mod;
  } catch (err) {
    lastErr = err;
    if (!isChunkLoadError(err)) {
      throw err;
    }
  }

  const onlineNow = Boolean(isOnline());
  let serverBuildId = '';
  let newerBuildDetected = false;

  if (onlineNow && !isDev && clientBuildId) {
    serverBuildId = await fetchServerBuildIdSafe(fetchImpl);
    newerBuildDetected = isBuildUpdateAvailable(serverBuildId, clientBuildId, { isDev });
  }

  // Only retry in-place when online and server is still on the same build
  if (onlineNow && !newerBuildDetected) {
    for (const delayMs of retryDelaysMs) {
      if (delayMs > 0) await sleep(delayMs);
      if (!isOnline()) break;
      try {
        const mod = await importer();
        clearChunkReloadBudget(chunkName, { storage });
        return mod;
      } catch (retryErr) {
        lastErr = retryErr;
        if (!isChunkLoadError(retryErr)) {
          throw retryErr;
        }
      }
    }
  }

  // Reload with cache-busting query string (clears WebKit negative module cache & stale HTML)
  if (canHardReload && isOnline()) {
    const budget = consumeChunkReloadBudget(chunkName, { storage, nowMs: now() });
    if (budget.allowed) {
      onHardReload(chunkName, serverBuildId);
      return new Promise(() => {});
    }
  }

  if (typeof console !== 'undefined' && console.warn) {
    console.warn(`[lazyWithRetry] Chunk "${chunkName}" failed after retries:`, lastErr?.message || lastErr);
  }

  return {
    default: createChunkRecoveryComponent(chunkName, lastErr)
  };
}

export function lazyWithRetry(importer, chunkName = 'view') {
  return lazy(() => loadChunkWithRetry(importer, { chunkName }));
}
