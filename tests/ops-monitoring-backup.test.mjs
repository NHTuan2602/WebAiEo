import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  encryptBackupPayload,
  decryptBackupPayload,
  runEncryptedBackupToR2,
  computeMsUntilNextVietnamTime
} from '../backupService.js';
import { createTelegramNotifier } from '../telegramNotifier.js';
import { computeMsUntilNextVietnamEvenHour } from '../systemTelemetry.js';
import { createProductionServer } from '../server.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

test('1. Backup round-trip: gzip + AES-256-GCM encrypt/decrypt matches 100% and rejects wrong secret or tampering', async () => {
  const originalState = {
    version: 3127,
    users: {
      tuanpro123s: { username: 'tuanpro123s', name: 'Quản Trị Hệ Thống', isSuperAdmin: true },
      hs01: { username: 'hs01', name: 'Nguyễn Văn Ánh', role: 'student', targetBand: 7.5 }
    },
    tests: [{ id: 't1', title: 'Mock Test T12 — Reading & Listening', reading: { passages: [{ text: 'Tiếng Việt có dấu 100%' }] } }],
    attempts: [{ id: 'a1', username: 'hs01', score: 34 }]
  };
  const originalJson = JSON.stringify(originalState);
  const secret = 'super-strong-backup-secret-2026!';

  const encryptedA = encryptBackupPayload(originalJson, secret);
  const encryptedB = encryptBackupPayload(originalJson, secret);

  // Random salt + random IV must produce distinct ciphertexts for identical input
  assert.notEqual(encryptedA.toString('hex'), encryptedB.toString('hex'));
  // Plaintext strings must NOT appear inside encrypted output
  assert.equal(encryptedA.includes(Buffer.from('tuanpro123s')), false);
  assert.equal(encryptedA.includes(Buffer.from('Nguyễn Văn Ánh')), false);

  // Correct secret recovers exact original JSON
  const decryptedJson = decryptBackupPayload(encryptedA, secret);
  assert.equal(decryptedJson, originalJson);
  assert.deepEqual(JSON.parse(decryptedJson), originalState);

  // Wrong secret MUST throw
  assert.throws(
    () => decryptBackupPayload(encryptedA, 'wrong-backup-secret'),
    /Decryption failed/i
  );

  // Tampered ciphertext MUST fail GCM authTag verification
  const tampered = Buffer.from(encryptedA);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(
    () => decryptBackupPayload(tampered, secret),
    /Decryption failed/i
  );

  // Missing BACKUP_SECRET must block upload and skip safely
  const prevSecret = process.env.BACKUP_SECRET;
  delete process.env.BACKUP_SECRET;
  try {
    const skippedRes = await runEncryptedBackupToR2({
      persistFile: path.join(os.tmpdir(), 'nonexistent-state.json'),
      secret: ''
    });
    assert.equal(skippedRes.ok, false);
    assert.equal(skippedRes.skipped, true);
  } finally {
    if (prevSecret !== undefined) process.env.BACKUP_SECRET = prevSecret;
  }

  // Schedule math sanity (Vietnam UTC+7)
  const next0300 = computeMsUntilNextVietnamTime(3, 0, Date.UTC(2026, 11, 5, 19, 30, 0)); // 02:30 VN -> 30m later
  assert.equal(next0300.delayMs, 30 * 60 * 1000);
  const nextEven = computeMsUntilNextVietnamEvenHour(Date.UTC(2026, 11, 5, 3, 15, 0)); // 10:15 VN -> 12:00 VN (105m)
  assert.equal(nextEven.delayMs, 105 * 60 * 1000);
});

test('2. Telegram notifier: degrades safely without token and deduplicates repeated errors for 5 minutes', async () => {
  // Missing config must never crash
  const unconfigured = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
  });
  assert.equal(unconfigured.isConfigured(), false);
  const skipRes = await unconfigured.notifyCriticalError({
    source: 'TestError',
    message: 'No crash without token'
  });
  assert.equal(skipRes.ok, false);
  assert.equal(skipRes.skipped, true);

  // Configured with mock fetch + controllable clock
  let fakeNow = Date.UTC(2026, 11, 5, 3, 0, 0);
  const sentPayloads = [];
  const mockFetch = async (_url, opts) => {
    sentPayloads.push(JSON.parse(opts.body));
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ ok: true, result: { message_id: sentPayloads.length } })
    };
  };

  const notifier = createTelegramNotifier({
    getConfig: () => ({ botToken: 'test-token', chatId: '123456789', threadId: '' }),
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
    defaultCooldownMs: 5 * 60 * 1000
  });

  // First alert sends
  const r1 = await notifier.notifyCriticalError({
    source: 'PersistError',
    message: 'ENOSPC disk full',
    dedupKey: 'disk_full'
  });
  assert.equal(r1.ok, true);
  assert.equal(sentPayloads.length, 1);

  // Duplicate alerts within 5 minutes are throttled
  fakeNow += 60 * 1000;
  const r2 = await notifier.notifyCriticalError({
    source: 'PersistError',
    message: 'ENOSPC disk full',
    dedupKey: 'disk_full'
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.throttled, true);
  assert.equal(r2.suppressedCount, 1);

  fakeNow += 60 * 1000;
  const r3 = await notifier.notifyCriticalError({
    source: 'PersistError',
    message: 'ENOSPC disk full',
    dedupKey: 'disk_full'
  });
  assert.equal(r3.ok, false);
  assert.equal(r3.throttled, true);
  assert.equal(r3.suppressedCount, 2);
  assert.equal(sentPayloads.length, 1);

  // Different dedupKey goes through immediately
  const rDiff = await notifier.notifyCriticalError({
    source: 'BackupError',
    message: 'R2 timeout',
    dedupKey: 'backup_err'
  });
  assert.equal(rDiff.ok, true);
  assert.equal(sentPayloads.length, 2);

  // After 5-minute window expires, original key sends again with collapsed count note
  fakeNow += 4 * 60 * 1000; // total 6 min since r1
  const r4 = await notifier.notifyCriticalError({
    source: 'PersistError',
    message: 'ENOSPC disk full',
    dedupKey: 'disk_full'
  });
  assert.equal(r4.ok, true);
  assert.equal(sentPayloads.length, 3);
  assert.match(sentPayloads[2].text, /\+2/);
});

test('3. Admin endpoints: GET /api/sync/admin/system-stats returns accurate telemetry and blocks non-admin users with 403', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-ops-test-'));
  const tmpStateFile = path.join(tmpDir, 'sync-state.json');

  const seededState = {
    version: 10,
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Quản Trị Hệ Thống',
        role: 'teacher',
        isSuperAdmin: true,
        hiddenFromTeacher: true,
        tokenVersion: 1,
        passwordHash: makeScryptHash('AdminPass!2026')
      },
      teacher_demo: {
        username: 'teacher_demo',
        name: 'Giáo Viên Demo',
        role: 'teacher',
        tokenVersion: 1,
        passwordHash: makeScryptHash('TeacherPass!2026')
      },
      student_demo: {
        username: 'student_demo',
        name: 'Học Viên Demo',
        role: 'student',
        tokenVersion: 1,
        passwordHash: makeScryptHash('StudentPass!2026')
      }
    },
    tests: [],
    attempts: []
  };
  fs.writeFileSync(tmpStateFile, JSON.stringify(seededState), 'utf8');

  let testMsgCalls = 0;
  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: 'mock-tok', chatId: '999999', threadId: '' }),
    fetchImpl: async () => {
      testMsgCalls += 1;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, result: { message_id: testMsgCalls } })
      };
    }
  });

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: tmpStateFile,
    notifier: mockNotifier
  });

  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const loginAs = async (username, password) => {
    const resp = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    assert.equal(resp.status, 200, `Expected 200 login for ${username}`);
    const setCookie = resp.headers.get('set-cookie') || '';
    const cookiePair = setCookie.split(';')[0];
    assert.ok(cookiePair.includes('='), `Expected session cookie for ${username}`);
    return cookiePair;
  };

  try {
    // 3a. Unauthenticated -> 403
    const anonRes = await fetch(`${baseUrl}/api/sync/admin/system-stats`);
    assert.equal(anonRes.status, 403);

    // 3b. Student -> 403 on all admin ops endpoints
    const studentCookie = await loginAs('student_demo', 'StudentPass!2026');
    const studentStatsRes = await fetch(`${baseUrl}/api/sync/admin/system-stats`, {
      headers: { Cookie: studentCookie }
    });
    assert.equal(studentStatsRes.status, 403);

    const studentBackupRes = await fetch(`${baseUrl}/api/sync/admin/backup-now`, {
      method: 'POST',
      headers: { Cookie: studentCookie }
    });
    assert.equal(studentBackupRes.status, 403);

    const studentTgRes = await fetch(`${baseUrl}/api/sync/admin/telegram-test`, {
      method: 'POST',
      headers: { Cookie: studentCookie }
    });
    assert.equal(studentTgRes.status, 403);

    // 3c. Regular non-admin teacher -> 403
    const teacherCookie = await loginAs('teacher_demo', 'TeacherPass!2026');
    const teacherStatsRes = await fetch(`${baseUrl}/api/sync/admin/system-stats`, {
      headers: { Cookie: teacherCookie }
    });
    assert.equal(teacherStatsRes.status, 403);

    // 3d. Super Admin -> 200 with accurate online users & traffic counters
    const adminCookie = await loginAs('tuanpro123s', 'AdminPass!2026');
    const adminStatsRes = await fetch(`${baseUrl}/api/sync/admin/system-stats`, {
      headers: { Cookie: adminCookie }
    });
    assert.equal(adminStatsRes.status, 200);
    const statsJson = await adminStatsRes.json();

    assert.equal(statsJson.ok, true);
    assert.ok(statsJson.online.count >= 3, `Expected >=3 online users (student, teacher, admin), got ${statsJson.online.count}`);
    assert.ok(statsJson.peaks.today >= statsJson.online.count);
    assert.ok(statsJson.traffic.last2h.requests >= 6);
    assert.ok(statsJson.traffic.today.requests >= statsJson.traffic.last2h.requests);
    assert.ok(statsJson.system.ramRssMb > 0);
    assert.equal(statsJson.telegram.configured, true);
    assert.ok(statsJson.online.users.some(u => u.username === 'tuanpro123s' && u.isSuperAdmin === true));
    assert.ok(statsJson.online.users.some(u => u.username === 'student_demo' && u.role === 'student'));

    // 3e. Admin telegram-test works
    const tgTestRes = await fetch(`${baseUrl}/api/sync/admin/telegram-test`, {
      method: 'POST',
      headers: { Cookie: adminCookie }
    });
    assert.equal(tgTestRes.status, 200);
    const tgJson = await tgTestRes.json();
    assert.equal(tgJson.ok, true);
    assert.equal(testMsgCalls, 1);

    // 3f. Admin backups list endpoint works
    const backupsRes = await fetch(`${baseUrl}/api/sync/admin/backups`, {
      headers: { Cookie: adminCookie }
    });
    assert.equal(backupsRes.status, 200);
    const backupsJson = await backupsRes.json();
    assert.equal(backupsJson.ok, true);
    assert.ok(Array.isArray(backupsJson.backups));
  } finally {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
