import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './anti-ai-reset.css'
import { installCanvasRoundRectPolyfill } from './utils/canvasCompat.js'
import { purgeLegacyHeavyStorage } from './utils/safeStorage.js'
import { cleanupReloadQueryParams } from './utils/appVersionGuard.js'
import App from './App.jsx'
import AppErrorBoundary from './components/common/AppErrorBoundary.jsx'

// Immediately free legacy 5MB+ localStorage caches (ielts_users_db_v2, ielts_tests, ielts_attempts, etc.) before React mounts
purgeLegacyHeavyStorage();
cleanupReloadQueryParams();

installCanvasRoundRectPolyfill();

// Prevent browser extensions (Translate / Dark Reader / Cốc Cốc AI DOM wrappers) from crashing React reconciliation
if (typeof Node !== 'undefined' && typeof Node.prototype?.removeChild === 'function') {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function patchedRemoveChild(child) {
    if (child && child.parentNode !== this) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[DOMGuard] Skipped removeChild on detached/extension-wrapped node.');
      }
      return child;
    }
    return originalRemoveChild.apply(this, arguments);
  };
}
if (typeof Node !== 'undefined' && typeof Node.prototype?.insertBefore === 'function') {
  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function patchedInsertBefore(newNode, referenceNode) {
    if (referenceNode && referenceNode.parentNode !== this) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[DOMGuard] Skipped insertBefore on detached/extension-wrapped reference node.');
      }
      return newNode;
    }
    return originalInsertBefore.apply(this, arguments);
  };
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw-offline.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
