import { Component } from 'react';
import ServerMaintenanceOverlay from './ServerMaintenanceOverlay';
import { buildCacheBustedReloadUrl } from '../../utils/appVersionGuard';
import { consumeChunkReloadBudget, isChunkLoadError } from '../../utils/lazyWithRetry';

function extractComponentHint(componentStack = '') {
  const lines = String(componentStack || '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .map(l => {
      if (l.startsWith('at ') || l.startsWith('in ')) return l;
      // Safari / WebKit format: "ComponentName@https://.../assets/index-xxx.js:1:234"
      const atIdx = l.indexOf('@');
      if (atIdx > 0) return `at ${l.slice(0, atIdx)}`;
      return '';
    })
    .filter(Boolean);
  return lines.slice(0, 3).join(' → ');
}

function readCurrentCrashContext() {
  if (typeof window === 'undefined') return { view: '', bundle: '' };
  let view = '';
  try {
    const navRaw = localStorage.getItem('ielts_nav_session_v1');
    if (navRaw) {
      const parsed = JSON.parse(navRaw);
      if (parsed?.view) view = String(parsed.view);
    }
  } catch {
    // Ignore storage read errors
  }
  let bundle = '';
  try {
    const scriptEl = document.querySelector('script[src*="/assets/index-"]');
    const src = scriptEl?.getAttribute('src') || '';
    const m = src.match(/index-[^/?#]+\.js/);
    if (m) bundle = m[0];
  } catch {
    // Ignore DOM query errors
  }
  return { view, bundle };
}

function resetPersistedViewState() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('ielts_nav_session_v1');
    // Remove only corrupt/stale builder drafts, preserving exam drafts & auth
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith('ielts_builder_draft_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
  try {
    const targetUrl = `${window.location.pathname || '/'}?_recover=${Date.now()}`;
    window.location.replace(targetUrl);
  } catch {
    window.location.reload();
  }
}

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      crashDetails: null
    };
  }

  static getDerivedStateFromError(error) {
    const name = String(error?.name || 'Error').slice(0, 60);
    const message = String(error?.message || 'Unknown render error').slice(0, 260);
    const ctx = readCurrentCrashContext();
    return {
      hasError: true,
      crashDetails: {
        summary: `${name}: ${message}`,
        componentHint: '',
        stackPreview: String(error?.stack || '').split('\n').slice(0, 4).join('\n').slice(0, 420),
        view: ctx.view,
        bundle: ctx.bundle
      }
    };
  }

  componentDidCatch(error, info) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[AppErrorBoundary] Unhandled React error:', error, info);
    }
    const componentHint = extractComponentHint(info?.componentStack || '');
    const ctx = readCurrentCrashContext();
    const summary = `${String(error?.name || 'Error').slice(0, 60)}: ${String(error?.message || 'Unknown render error').slice(0, 260)}`;
    const stackPreview = String(error?.stack || '').split('\n').slice(0, 5).join('\n').slice(0, 500);

    this.setState(prev => ({
      crashDetails: {
        ...(prev.crashDetails || {}),
        summary,
        componentHint,
        stackPreview,
        view: ctx.view,
        bundle: ctx.bundle
      }
    }));

    const chunkError = isChunkLoadError(error);
    if (
      chunkError &&
      typeof window !== 'undefined' &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      const budget = consumeChunkReloadBudget(`boundary:${ctx.view || 'root'}`);
      if (budget.allowed) {
        const bustedUrl = buildCacheBustedReloadUrl(window.location.href, Date.now().toString(36), '_chunk_retry');
        try {
          window.location.replace(bustedUrl);
        } catch {
          window.location.reload();
        }
        return;
      }
    }

    // Best-effort client crash telemetry so server logs record exact production stack traces
    try {
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        const payload = JSON.stringify({
          summary,
          componentHint,
          stack: stackPreview,
          view: ctx.view,
          bundle: ctx.bundle,
          isChunkError: chunkError,
          href: String(window.location?.pathname || '/').slice(0, 120),
          userAgent: String(navigator?.userAgent || '').slice(0, 180)
        });
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/client-crash', blob);
        } else {
          fetch('/api/client-crash', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true
          }).catch(() => {});
        }
      }
    } catch {
      // Never throw inside error boundary telemetry
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <ServerMaintenanceOverlay
          mode="crash"
          isCrash={true}
          crashDetails={this.state.crashDetails}
          onRetry={() => {
            if (typeof window !== 'undefined') {
              const bustedUrl = buildCacheBustedReloadUrl(window.location.href, Date.now().toString(36), '_recover');
              try {
                window.location.replace(bustedUrl);
              } catch {
                window.location.reload();
              }
            }
          }}
          onResetView={resetPersistedViewState}
        />
      );
    }
    return this.props.children;
  }
}
