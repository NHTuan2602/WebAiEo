/**
 * Safe browser Storage helpers with QuotaExceededError immunity, automatic eviction of legacy/bloated keys,
 * and strict payload size limits so localStorage stays well under the 5 MB browser quota.
 *
 * Server-backed datasets (usersDb, 600+ tests, attempts, roomsDb, teacherNotes, vocab topics)
 * MUST live in React RAM (hydrated from /api/sync/state) — NEVER persisted to localStorage.
 */

export const LEGACY_HEAVY_STORAGE_KEYS = [
  'ielts_users_db_v2',
  'ielts_tests',
  'ielts_attempts',
  'ielts_rooms_db_v2',
  'ielts_teacher_notes',
  'ielts_custom_vocab_topics_v1',
  'ielts_hidden_preset_vocab_keys_v1',
  'ielts_ai_key'
];

export const EVICTABLE_CACHE_KEYS = [
  ...LEGACY_HEAVY_STORAGE_KEYS,
  'ielts_bulk_listening_drafts_v1',
  'ielts_bulk_writing_import_history_v1'
];

const CRITICAL_STORAGE_PREFIXES = [
  'ielts_exam_draft_',
  'ielts_pending_exam_submit_v1_'
];

const CRITICAL_STORAGE_KEYS = new Set([
  'ielts_current_user',
  'ielts_nav_session_v1',
  'ielts_theme',
  'ielts_remember_password_pref_v1',
  'ielts_remembered_logins_v1',
  'ielts_exam_font_size'
]);

const DEFAULT_MAX_ITEM_BYTES = 512 * 1024; // 512 KB cap per single localStorage entry
const MAX_INLINE_DATA_URI_CHARS = 2048;

export function isQuotaExceededError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  const msg = String(err.message || '');
  const code = Number(err.code);
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    /quota|exceeded|storage.*full/i.test(msg)
  );
}

function getLocalStorageSafe() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Restricted mode / third-party iframe / disabled storage
  }
  return null;
}

function getSessionStorageSafe() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) return window.sessionStorage;
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch {
    // Restricted mode
  }
  return null;
}

function isProtectedStorageKey(key) {
  if (!key) return false;
  if (CRITICAL_STORAGE_KEYS.has(key)) return true;
  return CRITICAL_STORAGE_PREFIXES.some(prefix => key.startsWith(prefix));
}

/**
 * Removes legacy heavy server-backed keys and optional caches to reclaim browser quota.
 * Never deletes active login session, theme, nav state, or in-progress exam drafts.
 */
export function evictNonCriticalStorageCaches({ excludeKey = '', includeBuilderDrafts = false } = {}) {
  const storage = getLocalStorageSafe();
  if (!storage) return 0;
  let removed = 0;

  for (const k of EVICTABLE_CACHE_KEYS) {
    if (k === excludeKey) continue;
    try {
      if (storage.getItem(k) !== null) {
        storage.removeItem(k);
        removed += 1;
      }
    } catch {
      // Ignore individual key errors
    }
  }

  if (includeBuilderDrafts) {
    try {
      const builderKeys = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && k !== excludeKey && k.startsWith('ielts_builder_draft_')) {
          builderKeys.push(k);
        }
      }
      for (const k of builderKeys) {
        try {
          storage.removeItem(k);
          removed += 1;
        } catch {
          // Ignore
        }
      }
    } catch {
      // Ignore
    }
  }

  return removed;
}

/**
 * Produces a lightweight session-only user object (< 4 KB) safe to store in localStorage.
 * Strips secrets, large inline base64 images (avatar/cover), and bulky nested arrays that always hydrate from server.
 */
export function stripHeavyUserFieldsForStorage(user) {
  if (!user || typeof user !== 'object') return null;
  const slim = {};
  const SKIP_KEYS = new Set([
    'pass',
    'password',
    'passwordHash',
    'srsCards',
    'paymentTransactions',
    'attemptHistory',
    'recentAttempts'
  ]);

  for (const [k, v] of Object.entries(user)) {
    if (SKIP_KEYS.has(k)) continue;
    if (typeof v === 'string') {
      if (v.startsWith('data:') && v.length > MAX_INLINE_DATA_URI_CHARS) {
        // Large base64 images (avatar/cover) live on server/R2 — skip localStorage copy
        continue;
      }
      if (v.length > 8192) {
        continue;
      }
    }
    if (k === 'knightRpgProfile' && v && typeof v === 'object') {
      // Knight RPG profile has its own dedicated lightweight storage & server sync
      continue;
    }
    slim[k] = v;
  }

  if (typeof slim.username !== 'string' || !slim.username.trim()) {
    return null;
  }
  return slim;
}

/**
 * Startup garbage collector: clears bloated legacy cache keys left on existing student/teacher browsers
 * and slims down any oversized inline base64 images previously stored inside ielts_current_user.
 */
export function purgeLegacyHeavyStorage() {
  const storage = getLocalStorageSafe();
  if (!storage) return { removedKeys: 0, slimmedUser: false };

  let removedKeys = 0;
  for (const k of LEGACY_HEAVY_STORAGE_KEYS) {
    try {
      if (storage.getItem(k) !== null) {
        storage.removeItem(k);
        removedKeys += 1;
      }
    } catch {
      // Ignore storage access errors
    }
  }

  // Also evict any non-critical orphan key exceeding 1 MB (never touches active exam drafts)
  try {
    const oversizedKeys = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || isProtectedStorageKey(k)) continue;
      try {
        const val = storage.getItem(k);
        if (typeof val === 'string' && val.length > 1024 * 1024) {
          oversizedKeys.push(k);
        }
      } catch {
        // Ignore
      }
    }
    for (const k of oversizedKeys) {
      try {
        storage.removeItem(k);
        removedKeys += 1;
      } catch {
        // Ignore
      }
    }
  } catch {
    // Ignore
  }

  // Slim down legacy ielts_current_user if it contained inline base64 avatar/cover blobs
  let slimmedUser = false;
  try {
    const rawUser = storage.getItem('ielts_current_user');
    if (rawUser && rawUser.length > 12 * 1024) {
      const parsed = JSON.parse(rawUser);
      const slim = stripHeavyUserFieldsForStorage(parsed);
      if (slim) {
        storage.setItem('ielts_current_user', JSON.stringify(slim));
        slimmedUser = true;
      } else {
        storage.removeItem('ielts_current_user');
        removedKeys += 1;
      }
    }
  } catch {
    // Ignore parse/write errors
  }

  return { removedKeys, slimmedUser };
}

export function safeLocalGet(key, fallback = null) {
  const storage = getLocalStorageSafe();
  if (!storage || !key) return fallback;
  try {
    const val = storage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

export function safeLocalRemove(key) {
  const storage = getLocalStorageSafe();
  if (!storage || !key) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function safeLocalSet(key, value, { maxBytes = DEFAULT_MAX_ITEM_BYTES, allowEvictBuilderDrafts = false } = {}) {
  const storage = getLocalStorageSafe();
  if (!storage || !key) return false;
  const strValue = typeof value === 'string' ? value : String(value ?? '');
  if (maxBytes > 0 && strValue.length > maxBytes) {
    // Prevent any single oversized payload from exhausting the 5 MB quota
    return false;
  }
  try {
    storage.setItem(key, strValue);
    return true;
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      return false;
    }
    // Quota exceeded: evict non-critical caches and retry once cleanly
    evictNonCriticalStorageCaches({
      excludeKey: key,
      includeBuilderDrafts: allowEvictBuilderDrafts || isProtectedStorageKey(key)
    });
    try {
      storage.setItem(key, strValue);
      return true;
    } catch {
      // Never throw — server holds authoritative state
      return false;
    }
  }
}

export function safeLocalGetJson(key, fallback = null) {
  const raw = safeLocalGet(key, null);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function safeLocalSetJson(key, value, opts = {}) {
  try {
    const serialized = JSON.stringify(value);
    return safeLocalSet(key, serialized, opts);
  } catch {
    return false;
  }
}

export function safeSessionGet(key, fallback = null) {
  const storage = getSessionStorageSafe();
  if (!storage || !key) return fallback;
  try {
    const val = storage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

export function safeSessionSet(key, value) {
  const storage = getSessionStorageSafe();
  if (!storage || !key) return false;
  const strValue = typeof value === 'string' ? value : String(value ?? '');
  try {
    storage.setItem(key, strValue);
    return true;
  } catch {
    return false;
  }
}

export function safeSessionRemove(key) {
  const storage = getSessionStorageSafe();
  if (!storage || !key) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
