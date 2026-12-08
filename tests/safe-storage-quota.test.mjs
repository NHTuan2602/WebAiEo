import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LEGACY_HEAVY_STORAGE_KEYS,
  evictNonCriticalStorageCaches,
  isQuotaExceededError,
  purgeLegacyHeavyStorage,
  safeLocalGet,
  safeLocalGetJson,
  safeLocalRemove,
  safeLocalSet,
  safeLocalSetJson,
  stripHeavyUserFieldsForStorage
} from '../src/utils/safeStorage.js';
import {
  saveBuilderDraft,
  saveExamDraft,
  saveNavSession,
  savePendingExamSubmit
} from '../src/utils/sessionPersistence.js';

function createMockStorage({ quotaBytes = Infinity, alwaysThrowQuota = false } = {}) {
  const map = new Map();
  const totalBytes = () => {
    let sum = 0;
    for (const [k, v] of map.entries()) sum += k.length + v.length;
    return sum;
  };
  return {
    _map: map,
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      const str = String(v);
      const prevLen = map.has(k) ? map.get(k).length : 0;
      if (alwaysThrowQuota || totalBytes() - prevLen + k.length + str.length > quotaBytes) {
        const err = new Error(`Failed to execute 'setItem' on 'Storage': Setting the value of '${k}' exceeded the quota.`);
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(k, str);
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    }
  };
}

function withMockBrowserStorage(mockStorage, fn) {
  const prevWindow = globalThis.window;
  const prevLocal = globalThis.localStorage;
  globalThis.window = { localStorage: mockStorage };
  globalThis.localStorage = mockStorage;
  try {
    return fn();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevLocal === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocal;
  }
}

test('isQuotaExceededError recognizes standard browser QuotaExceededError variants', () => {
  const e1 = new Error('Setting the value exceeded the quota');
  e1.name = 'QuotaExceededError';
  assert.equal(isQuotaExceededError(e1), true);

  const e2 = new Error('Firefox quota');
  e2.name = 'NS_ERROR_DOM_QUOTA_REACHED';
  assert.equal(isQuotaExceededError(e2), true);

  const e3 = { code: 22 };
  assert.equal(isQuotaExceededError(e3), true);

  assert.equal(isQuotaExceededError(new Error('Network offline')), false);
});

test('safeLocalSet never throws even when localStorage always throws QuotaExceededError', () => {
  const alwaysFull = createMockStorage({ alwaysThrowQuota: true });
  withMockBrowserStorage(alwaysFull, () => {
    assert.doesNotThrow(() => {
      const ok1 = safeLocalSet('ielts_theme', 'dark');
      assert.equal(ok1, false);
      const ok2 = safeLocalSetJson('ielts_current_user', { username: 'tuanpro123s', role: 'teacher' });
      assert.equal(ok2, false);
      // Session persistence helpers must also stay 100% crash-free
      saveExamDraft('student1', 't1', { skill: 'reading', answers: { 1: 'TRUE' } });
      saveNavSession('student1', { view: 'HOME' });
      savePendingExamSubmit('student1', { id: 'att1', testId: 't1' });
      saveBuilderDraft('teacher1', { testForm: { title: 'Test 1' } });
    });
  });
});

test('safeLocalSet auto-evicts legacy heavy keys on QuotaExceededError and retries cleanly', () => {
  // Simulate a browser whose 500-byte quota is completely clogged by ielts_users_db_v2
  const storage = createMockStorage({ quotaBytes: 500 });
  storage._map.set('ielts_users_db_v2', 'X'.repeat(440));
  storage._map.set('ielts_exam_draft_stu1_t1', JSON.stringify({ skill: 'reading', answers: { 1: 'A' } }));

  withMockBrowserStorage(storage, () => {
    const ok = safeLocalSet('ielts_nav_session_v1', JSON.stringify({ username: 'stu1', view: 'HOME' }));
    assert.equal(ok, true);
    // Bloated legacy key was evicted
    assert.equal(storage.getItem('ielts_users_db_v2'), null);
    // Critical exam draft was preserved untouched!
    assert.ok(storage.getItem('ielts_exam_draft_stu1_t1'));
    assert.ok(safeLocalGet('ielts_nav_session_v1'));
  });
});

test('purgeLegacyHeavyStorage removes all legacy bloated keys & slims base64 user while preserving drafts', () => {
  const storage = createMockStorage();
  for (const key of LEGACY_HEAVY_STORAGE_KEYS) {
    storage._map.set(key, '{"legacy":true}');
  }
  const hugeAvatar = 'data:image/png;base64,' + 'A'.repeat(25000);
  storage._map.set(
    'ielts_current_user',
    JSON.stringify({
      username: 'tuanpro123s',
      name: 'Admin',
      role: 'teacher',
      isSuperAdmin: true,
      avatarUrl: hugeAvatar,
      profileCoverUrl: 'data:image/jpeg;base64,' + 'B'.repeat(40000),
      passwordHash: 'secret_should_strip',
      srsCards: [{ word: 'hello' }]
    })
  );
  storage._map.set('ielts_exam_draft_stu1_t1', '{"skill":"listening","answers":{"1":"cat"}}');
  storage._map.set('ielts_nav_session_v1', '{"username":"tuanpro123s","view":"TEACHER_DASHBOARD"}');
  storage._map.set('ielts_theme', 'dark');

  withMockBrowserStorage(storage, () => {
    const report = purgeLegacyHeavyStorage();
    assert.equal(report.removedKeys, LEGACY_HEAVY_STORAGE_KEYS.length);
    assert.equal(report.slimmedUser, true);

    for (const key of LEGACY_HEAVY_STORAGE_KEYS) {
      assert.equal(storage.getItem(key), null, `expected ${key} to be purged`);
    }

    const slimUser = safeLocalGetJson('ielts_current_user');
    assert.equal(slimUser.username, 'tuanpro123s');
    assert.equal(slimUser.isSuperAdmin, true);
    assert.equal(slimUser.avatarUrl, undefined);
    assert.equal(slimUser.profileCoverUrl, undefined);
    assert.equal(slimUser.passwordHash, undefined);
    assert.equal(slimUser.srsCards, undefined);

    // Active drafts & preferences remain intact
    assert.ok(storage.getItem('ielts_exam_draft_stu1_t1'));
    assert.ok(storage.getItem('ielts_nav_session_v1'));
    assert.equal(storage.getItem('ielts_theme'), 'dark');
  });
});

test('stripHeavyUserFieldsForStorage keeps lightweight identity & URLs while stripping inline base64 and secrets', () => {
  const slim = stripHeavyUserFieldsForStorage({
    username: 'student_01',
    name: 'Minh Anh',
    role: 'student',
    avatarUrl: 'https://cdn.example.com/avatar.webp',
    profileCoverUrl: 'data:image/webp;base64,' + 'Z'.repeat(5000),
    pass: '123456',
    passwordHash: 'scrypt$abc',
    knightRpgProfile: { gold: 999, wishHistory: Array(50).fill({}) },
    realExamCredits: 3
  });
  assert.equal(slim.username, 'student_01');
  assert.equal(slim.avatarUrl, 'https://cdn.example.com/avatar.webp');
  assert.equal(slim.profileCoverUrl, undefined);
  assert.equal(slim.pass, undefined);
  assert.equal(slim.passwordHash, undefined);
  assert.equal(slim.knightRpgProfile, undefined);
  assert.equal(slim.realExamCredits, 3);
});

test('safeLocalSet rejects single oversized payloads exceeding maxBytes without crashing', () => {
  const storage = createMockStorage();
  withMockBrowserStorage(storage, () => {
    const ok = safeLocalSet('some_key', 'A'.repeat(600 * 1024), { maxBytes: 512 * 1024 });
    assert.equal(ok, false);
    assert.equal(storage.getItem('some_key'), null);
    assert.equal(safeLocalRemove('some_key'), true);
    assert.equal(evictNonCriticalStorageCaches(), 0);
  });
});

test('src/App.jsx never writes legacy heavy server datasets to localStorage', () => {
  const appSrc = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  for (const heavyKey of [
    'ielts_users_db_v2',
    'ielts_tests',
    'ielts_attempts',
    'ielts_rooms_db_v2',
    'ielts_teacher_notes',
    'ielts_custom_vocab_topics_v1',
    'ielts_hidden_preset_vocab_keys_v1'
  ]) {
    assert.equal(
      appSrc.includes(`localStorage.setItem('${heavyKey}'`),
      false,
      `App.jsx must not call localStorage.setItem('${heavyKey}', ...)`
    );
    assert.equal(
      appSrc.includes(`safeLocalSet('${heavyKey}'`) || appSrc.includes(`safeLocalSetJson('${heavyKey}'`),
      false,
      `App.jsx must not persist heavy server dataset '${heavyKey}' to localStorage`
    );
  }
});
