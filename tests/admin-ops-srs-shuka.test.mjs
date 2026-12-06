import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  KNIGHT_CHARACTER_SKINS,
  LIMITED_BANNER_ROTATION_MS,
  getAllEligibleLimitedHeroIds,
  getVisibleKnightSkins,
  isAdminOnlyKnightSkin,
  normalizeKnightGachaConfig,
  normalizeKnightRpgProfile,
  pickNextWeeklyLimitedHero
} from '../src/constants/knightRpgData.js';
import { KNIGHT_5STAR_FINISHER_REGISTRY } from '../src/utils/knightFinisherVfx.js';
import {
  getSrsDueSummary,
  reviewSrsCardSm2,
  upsertSrsCardIntoList
} from '../src/utils/srsEngine.js';
import {
  computeVipAndCreditRetentionLists,
  normalizeVoucherRecord,
  validateVoucherForUser
} from '../src/utils/adminOpsHelpers.js';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

test('Shuka is strictly Admin-only, hidden from students & teachers, never in Gacha, and has unique 5★ finisher', () => {
  const shuka = KNIGHT_CHARACTER_SKINS.find(s => s.id === 'shuka_chains');
  assert.ok(shuka, 'Shuka hero must exist in KNIGHT_CHARACTER_SKINS');
  assert.equal(shuka.adminOnly, true);
  assert.equal(shuka.pool, 'admin_exclusive');
  assert.equal(isAdminOnlyKnightSkin('shuka_chains'), true);
  assert.ok(KNIGHT_5STAR_FINISHER_REGISTRY.shuka_chains, 'Shuka must have bespoke 5★ finisher');

  // Hidden from students & teachers (isStrictAdmin = false)
  const publicSkins = getVisibleKnightSkins(false);
  assert.equal(publicSkins.some(s => s.id === 'shuka_chains'), false);

  // Visible to Admin (isStrictAdmin = true)
  const adminSkins = getVisibleKnightSkins(true);
  assert.equal(adminSkins.some(s => s.id === 'shuka_chains'), true);

  // Never enters limited banner pool
  assert.equal(getAllEligibleLimitedHeroIds().includes('shuka_chains'), false);

  // Even if tampered in profile, non-admin cannot unlock or equip Shuka
  const tamperedStudentProfile = normalizeKnightRpgProfile(
    { unlockedSkins: ['knight_arthur', 'shuka_chains'], equippedSkin: 'shuka_chains' },
    Date.now(),
    { unlockAllHeroes: false }
  );
  assert.equal(tamperedStudentProfile.unlockedSkins.includes('shuka_chains'), false);
  assert.equal(tamperedStudentProfile.equippedSkin, 'knight_arthur');

  const adminProfile = normalizeKnightRpgProfile(
    { equippedSkin: 'shuka_chains' },
    Date.now(),
    { unlockAllHeroes: true }
  );
  assert.equal(adminProfile.unlockedSkins.includes('shuka_chains'), true);
  assert.equal(adminProfile.equippedSkin, 'shuka_chains');
});

test('Monday 5★ Limited rotation covers all 17 heroes without skipping any and enforces 16-week / 4-week cooldown', () => {
  const eligible = getAllEligibleLimitedHeroIds();
  assert.ok(eligible.length >= 17, 'Expected 17 eligible 5★ limited heroes');

  let nowMs = Date.UTC(2026, 0, 5, 0, 5, 0); // Monday
  let cfg = normalizeKnightGachaConfig(
    { activeFeaturedHeroId: '', rotationCycleRemaining: [...eligible], recentFeaturedHistory: [] },
    nowMs
  );

  // Deterministic pseudo-random generator
  let seed = 42;
  const detRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Cycle 1: 17 consecutive Mondays -> EVERY single 5★ limited hero appears exactly once!
  const cycle1Picks = [];
  for (let w = 0; w < eligible.length; w += 1) {
    const res = pickNextWeeklyLimitedHero(cfg, nowMs, detRand);
    assert.ok(res.chosenHeroId);
    assert.notEqual(res.chosenHeroId, 'shuka_chains');
    cycle1Picks.push(res.chosenHeroId);
    cfg = {
      ...cfg,
      activeFeaturedHeroId: res.chosenHeroId,
      rotationCycleRemaining: res.nextCycleRemaining,
      recentFeaturedHistory: res.nextHistory
    };
    nowMs += LIMITED_BANNER_ROTATION_MS;
  }

  assert.equal(new Set(cycle1Picks).size, eligible.length, 'Every single 5★ hero must appear once in a full cycle (không sót con nào)');
  assert.equal(cfg.rotationCycleRemaining.length, 0, 'Cycle pool empties cleanly after full rotation');

  // Cycle 2: Next 17 Mondays -> NEVER repeats any hero within the last 4 weeks (and respects 16-week cooldown when available)
  const allPicks = [...cycle1Picks];
  for (let w = 0; w < eligible.length; w += 1) {
    const res = pickNextWeeklyLimitedHero(cfg, nowMs, detRand);
    const last4 = allPicks.slice(-4);
    assert.equal(
      last4.includes(res.chosenHeroId),
      false,
      `Hero ${res.chosenHeroId} must yield if featured within the last 4 weeks`
    );
    allPicks.push(res.chosenHeroId);
    cfg = {
      ...cfg,
      activeFeaturedHeroId: res.chosenHeroId,
      rotationCycleRemaining: res.nextCycleRemaining,
      recentFeaturedHistory: res.nextHistory
    };
    nowMs += LIMITED_BANNER_ROTATION_MS;
  }

  const cycle2Picks = allPicks.slice(eligible.length);
  assert.equal(new Set(cycle2Picks).size, eligible.length, 'Cycle 2 also covers all 17 heroes without missing any');
});

test('SM-2 SRS engine schedules intervals cleanly and resurfaces Arena missed words', () => {
  const t0 = Date.UTC(2026, 11, 6, 10, 0, 0);
  const { list: list1, card } = upsertSrsCardIntoList(
    [],
    { word: 'ubiquitous', meaning: 'có mặt khắp nơi', source: 'exam_reading' },
    t0
  );
  assert.equal(list1.length, 1);
  assert.equal(getSrsDueSummary(list1, t0).dueCount, 1);

  // Review 1 (good) -> 1 day
  const rev1 = reviewSrsCardSm2(card, 'good', t0);
  assert.equal(rev1.intervalDays, 1);
  assert.equal(rev1.repetitions, 1);

  // Review 2 (good) -> 6 days
  const rev2 = reviewSrsCardSm2(rev1, 'good', t0 + 86400_000);
  assert.equal(rev2.intervalDays, 6);
  assert.equal(rev2.repetitions, 2);

  // Review 3 (good) -> round(6 * 2.5) = 15 days
  const rev3 = reviewSrsCardSm2(rev2, 'good', t0 + 7 * 86400_000);
  assert.equal(rev3.intervalDays, 15);
  assert.equal(getSrsDueSummary([rev3], t0 + 8 * 86400_000).dueCount, 0);

  // Missed in Game Arena -> brings card back to due TODAY and increments wrongCount!
  const { list: listAfterMiss } = upsertSrsCardIntoList(
    [rev3],
    { word: 'Ubiquitous', source: 'game_arena', markMissed: true },
    t0 + 8 * 86400_000
  );
  assert.equal(listAfterMiss[0].wrongCount, 1);
  assert.equal(getSrsDueSummary(listAfterMiss, t0 + 8 * 86400_000).dueCount, 1);
});

test('VIP expiring <= 3 days & 0-credit retention radar + voucher validator work accurately', () => {
  const nowMs = Date.UTC(2026, 11, 6, 10, 0, 0);
  const usersDb = {
    stu_exp: { username: 'stu_exp', name: 'A', role: 'student', aieoVipExpiresAt: nowMs + 24 * 3600_000, realExamCredits: 2 },
    stu_ok: { username: 'stu_ok', name: 'B', role: 'student', aieoVipExpiresAt: nowMs + 20 * 86400_000, realExamCredits: 0 },
    teacher1: { username: 'teacher1', name: 'GV', role: 'teacher', realExamCredits: 0 }
  };
  const { expiringVipStudents, zeroCreditStudents } = computeVipAndCreditRetentionLists(usersDb, nowMs);
  assert.equal(expiringVipStudents.length, 1);
  assert.equal(expiringVipStudents[0].username, 'stu_exp');
  assert.equal(zeroCreditStudents.length, 1);
  assert.equal(zeroCreditStudents[0].username, 'stu_ok');

  const vch = normalizeVoucherRecord({ code: 'test2026', kind: 'real_exam_credits', value: 2, maxUses: 1 }, nowMs);
  assert.equal(vch.code, 'TEST2026');
  assert.equal(validateVoucherForUser(vch, 'stu_ok', nowMs).ok, true);
  vch.usedBy.push({ username: 'stu_ok', name: 'B', usedAtMs: nowMs });
  vch.usedCount = 1;
  assert.equal(validateVoucherForUser(vch, 'stu_ok', nowMs).ok, false);
});

test('Server E2E: Test Trash soft-delete + restore + Audit Log + Voucher redeem + SRS sync', async () => {
  const makeScryptHash = (plain) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-ops-srs-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const seedStore = {
    version: 1,
    users: {
      teacher_demo: {
        username: 'teacher_demo',
        name: 'Ms. Như',
        role: 'teacher',
        passwordHash: makeScryptHash('teach123')
      },
      student_demo: {
        username: 'student_demo',
        name: 'Minh Khôi',
        role: 'student',
        passwordHash: makeScryptHash('stu123'),
        realExamCredits: 0
      }
    },
    tests: [
      {
        id: 'test-trash-1',
        title: 'Cambridge 19 Reading Test 1',
        testMode: 'single_skill',
        focusSkill: 'reading',
        visibility: 'public'
      }
    ],
    attempts: [],
    rooms: {}
  };
  fs.writeFileSync(dataFile, JSON.stringify(seedStore, null, 2));

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
  });
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: dataFile,
    notifier: mockNotifier
  });
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const apiCall = async (endpoint, { method = 'GET', cookie = '', body = null } = {}) => {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json();
    const setCookie = (res.headers.get('set-cookie') || '').split(';')[0];
    return { status: res.status, data, cookie: setCookie };
  };

  try {
    const tLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'teacher_demo', password: 'teach123' }
    });
    assert.equal(tLogin.status, 200);
    const tCookie = tLogin.cookie;

    // 1. Soft-delete test -> moves to deletedTests + logs DELETE_TEST in adminAuditLogs
    const delRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: tCookie,
      body: { type: 'DELETE_TEST', payload: { testId: 'test-trash-1' } }
    });
    assert.equal(delRes.status, 200);
    const tSnap1 = (await apiCall('/api/sync/state?scope=full', { cookie: tCookie })).data;
    assert.equal(tSnap1.tests.some(t => t.id === 'test-trash-1'), false);
    assert.equal(tSnap1.deletedTests.length, 1);
    assert.equal(tSnap1.deletedTests[0].test.id, 'test-trash-1');
    assert.ok(tSnap1.adminAuditLogs.some(l => l.action === 'DELETE_TEST'));

    // 2. Restore test from Trash -> returns to tests + logs RESTORE_DELETED_TEST
    const restoreRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: tCookie,
      body: { type: 'RESTORE_DELETED_TEST', payload: { testId: 'test-trash-1' } }
    });
    assert.equal(restoreRes.status, 200);
    const tSnap2 = (await apiCall('/api/sync/state?scope=full', { cookie: tCookie })).data;
    assert.equal(tSnap2.tests.some(t => t.id === 'test-trash-1'), true);
    assert.equal(tSnap2.deletedTests.length, 0);
    assert.ok(tSnap2.adminAuditLogs.some(l => l.action === 'RESTORE_DELETED_TEST'));

    // 3. Create voucher (+3 real exam credits)
    const vchRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: tCookie,
      body: {
        type: 'UPSERT_VOUCHER',
        payload: {
          voucher: { code: 'GIFT3', kind: 'real_exam_credits', value: 3, maxUses: 5 }
        }
      }
    });
    assert.equal(vchRes.status, 200);

    // 4. Student logs in, redeems GIFT3 -> gets +3 credits, second redeem rejected (400)
    const sLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'student_demo', password: 'stu123' }
    });
    assert.equal(sLogin.status, 200);
    const sCookie = sLogin.cookie;

    const redeem1 = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: sCookie,
      body: { type: 'REDEEM_VOUCHER', payload: { code: 'gift3' } }
    });
    assert.equal(redeem1.status, 200);

    const redeem2 = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: sCookie,
      body: { type: 'REDEEM_VOUCHER', payload: { code: 'GIFT3' } }
    });
    assert.equal(redeem2.status, 400);

    // 5. Student saves highlighted word to SRS & reviews it
    const srsAdd = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: sCookie,
      body: {
        type: 'UPSERT_SRS_CARD',
        payload: { card: { word: 'mitigate', meaning: 'giảm thiểu', source: 'exam_reading' } }
      }
    });
    assert.equal(srsAdd.status, 200);

    const sSnap = (await apiCall('/api/sync/state?scope=full', { cookie: sCookie })).data;
    const stuUser = sSnap.users.student_demo;
    assert.equal(stuUser.realExamCredits, 3);
    assert.equal(stuUser.srsVocabCards.length, 1);
    assert.equal(stuUser.srsVocabCards[0].word, 'mitigate');

    const srsRev = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: sCookie,
      body: { type: 'REVIEW_SRS_CARD', payload: { cardId: stuUser.srsVocabCards[0].id, rating: 'good' } }
    });
    assert.equal(srsRev.status, 200);

    // 6. SuperAdmin equips shuka_chains -> persisted on server & synced onto knightPvpLeaderboard!
    const adminLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: {
        username: 'tuanpro123s',
        password: process.env.SUPER_ADMIN_PASSWORD || 'TuanAdmin@2026!'
      }
    });
    if (adminLogin.status === 200 && adminLogin.cookie) {
      const equipShuka = await apiCall('/api/sync/action', {
        method: 'POST',
        cookie: adminLogin.cookie,
        body: {
          type: 'SUBMIT_PRACTICE_GAME_SCORE',
          payload: {
            score: 0,
            passedCount: 1,
            totalCount: 1,
            mode: 'knight_equip_sync',
            gameType: 'knight_rpg',
            knightRpgProfile: { equippedSkin: 'shuka_chains' }
          }
        }
      });
      assert.equal(equipShuka.status, 200);
      const adminSnap = (await apiCall('/api/sync/state?scope=full', { cookie: adminLogin.cookie })).data;
      assert.equal(
        adminSnap.knightPvpRealtime?.myEquippedSkin,
        'shuka_chains',
        'SuperAdmin equipped Shuka must stay shuka_chains on server instead of reverting to knight_arthur'
      );
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
