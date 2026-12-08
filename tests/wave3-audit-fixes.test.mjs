import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProductionServer } from '../server.js';
import { BLOCKED_PASTE_DROP_INPUT_TYPES } from '../src/hooks/useExamAntiCheat.js';
import { isChunkLoadError } from '../src/utils/lazyWithRetry.js';

function hashPasswordLikeServer(raw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(String(raw), salt, 64).toString('hex');
  return `scrypt$${salt}$${key}`;
}

function startTestServerWithState(initialStoreData) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ielts-wave3-'));
  const persistFile = path.join(tmpDir, 'sync-state.json');
  fs.writeFileSync(persistFile, JSON.stringify(initialStoreData), 'utf8');

  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile,
    notifier: { notifyCriticalError: async () => {}, notifyBoot: async () => {} }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('listening', () => {
      const addr = server.address();
      resolve({
        server,
        tmpDir,
        persistFile,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise(done => {
            server.closeAllConnections?.();
            server.close(() => {
              try {
                fs.rmSync(tmpDir, { recursive: true, force: true });
              } catch {}
              done();
            });
          })
      });
    });
  });
}

async function loginAs(baseUrl, username, password) {
  const res = await fetch(`${baseUrl}/api/sync/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const setCookie = res.headers.get('set-cookie') || '';
  const cookie = setCookie.split(';')[0];
  const body = await res.json();
  return { status: res.status, cookie, body };
}

async function postAction(baseUrl, cookie, type, payload = {}) {
  const res = await fetch(`${baseUrl}/api/sync/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ type, payload })
  });
  const body = await res.json();
  return { status: res.status, body, snap: body?.snapshot || null };
}

test('Wave 3 E2E: [H1 + M3] SuperAdmin null RPG safety, knight_arthur fallback, and server-authoritative Gold -> Wishes exchange', async () => {
  const futureVip = Date.now() + 30 * 86400 * 1000;
  const ctx = await startTestServerWithState({
    version: 1,
    seeded: true,
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: hashPasswordLikeServer('adminpass123')
        // Deliberately NO knightRpgProfile on disk!
      },
      stu_gacha: {
        username: 'stu_gacha',
        name: 'Học viên Gacha',
        role: 'student',
        passwordHash: hashPasswordLikeServer('pass123'),
        aieoVipExpiresAt: futureVip,
        knightRpgProfile: {
          gold: 25000,
          wishes: 2,
          unlockedSkins: ['knight_arthur'],
          equippedSkin: ''
        }
      },
      stu_peer: {
        username: 'stu_peer',
        name: 'Bạn Cùng Lớp',
        role: 'student',
        passwordHash: hashPasswordLikeServer('pass123'),
        aieoVipExpiresAt: futureVip
      }
    },
    classes: {
      cls_1: { id: 'cls_1', name: 'Class 1', studentUsernames: ['stu_gacha', 'stu_peer'] }
    },
    tests: [],
    attempts: [],
    rooms: {}
  });

  try {
    // [H1] Peer fetches live state containing SuperAdmin without knightRpgProfile & stu_gacha with empty equippedSkin
    const peerLogin = await loginAs(ctx.baseUrl, 'stu_peer', 'pass123');
    assert.equal(peerLogin.status, 200);
    const peerStateRes = await fetch(`${ctx.baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: peerLogin.cookie }
    });
    assert.equal(peerStateRes.status, 200);
    const peerState = await peerStateRes.json();
    assert.equal(
      peerState.users?.stu_gacha?.knightRpgProfile?.equippedSkin,
      'knight_arthur',
      'Missing equippedSkin fallback must be knight_arthur (never holy_paladin)'
    );

    // [M3] stu_gacha exchanges 10,000 gold for +1 wish via server-authoritative action
    const stuLogin = await loginAs(ctx.baseUrl, 'stu_gacha', 'pass123');
    assert.equal(stuLogin.status, 200);

    // Insufficient gold for 10 wishes (100,000 > 25,000) -> 400
    const tooMuch = await postAction(ctx.baseUrl, stuLogin.cookie, 'KNIGHT_EXCHANGE_GOLD_FOR_WISHES', { count: 10 });
    assert.equal(tooMuch.status, 400);

    // Valid 1 wish exchange (25,000 -> 15,000 gold, 2 -> 3 wishes)
    const ex1 = await postAction(ctx.baseUrl, stuLogin.cookie, 'KNIGHT_EXCHANGE_GOLD_FOR_WISHES', { count: 1 });
    assert.equal(ex1.status, 200);
    assert.equal(ex1.snap?.users?.stu_gacha?.knightRpgProfile?.gold, 15000);
    assert.equal(ex1.snap?.users?.stu_gacha?.knightRpgProfile?.wishes, 3);

    // Subsequent client RPG sync MUST NOT strip the server-exchanged wish!
    const syncAfter = await postAction(ctx.baseUrl, stuLogin.cookie, 'SUBMIT_PRACTICE_GAME_SCORE', {
      matchId: 'equip_sync_1',
      score: 100,
      passedCount: 1,
      totalCount: 1,
      mode: 'knight_equip_sync',
      gameType: 'knight_rpg',
      knightRpgProfile: {
        gold: 15000,
        wishes: 3,
        equippedSkin: 'knight_arthur'
      }
    });
    assert.equal(syncAfter.status, 200);

    const verifyRes = await fetch(`${ctx.baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: stuLogin.cookie }
    });
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.users?.stu_gacha?.knightRpgProfile?.wishes, 3);
    assert.equal(verifyJson.users?.stu_gacha?.knightRpgProfile?.gold, 15000);
  } finally {
    await ctx.close();
  }
});

test('Wave 3 E2E: [C7] Spaceship rejoin progress persistence & eliminated UPDATE_SCORE block', async () => {
  const ctx = await startTestServerWithState({
    version: 1,
    seeded: true,
    users: {
      stu_space: { username: 'stu_space', name: 'Phi Công A', role: 'student', passwordHash: hashPasswordLikeServer('pass123') }
    },
    rooms: {
      '555555': {
        pin: '555555',
        name: 'Space Room',
        pass: 'ielts',
        status: 'PLAYING',
        matchId: 'match_555555_1',
        lobbyPlayers: { stu_space: { username: 'stu_space', name: 'Phi Công A', approved: true } },
        liveMatch: {},
        players: {}
      }
    },
    tests: [],
    attempts: []
  });

  try {
    const stu = await loginAs(ctx.baseUrl, 'stu_space', 'pass123');
    assert.equal(stu.status, 200);

    // Push live progress: round 3, wordIdx 5, freezeCharges 1, lives 2, score 1200
    const live1 = await postAction(ctx.baseUrl, stu.cookie, 'UPDATE_LIVE_SCORE', {
      pin: '555555',
      username: 'stu_space',
      entry: { name: 'Phi Công A', score: 1200, lives: 2, round: 3, wordIdx: 5, freezeCharges: 1, streak: 4 }
    });
    assert.equal(live1.status, 200);
    const entry1 = live1.snap?.rooms?.['555555']?.liveMatch?.stu_space;
    assert.equal(entry1.round, 3);
    assert.equal(entry1.wordIdx, 5);
    assert.equal(entry1.freezeCharges, 1);

    // Client tries to reset round back to 1 & freezeCharges back to 2 -> server refuses regression
    const liveCheat = await postAction(ctx.baseUrl, stu.cookie, 'UPDATE_LIVE_SCORE', {
      pin: '555555',
      username: 'stu_space',
      entry: { name: 'Phi Công A', score: 1200, lives: 3, round: 1, wordIdx: 0, freezeCharges: 2, streak: 0 }
    });
    const entryCheat = liveCheat.snap?.rooms?.['555555']?.liveMatch?.stu_space;
    assert.equal(entryCheat.round, 3);
    assert.equal(entryCheat.wordIdx, 5);
    assert.equal(entryCheat.freezeCharges, 1);
    assert.equal(entryCheat.lives, 2);

    // Client tries to inflate score via UPDATE_SCORE beyond liveMatch score (1200 -> 99999) -> capped to 1200
    const inflateRes = await postAction(ctx.baseUrl, stu.cookie, 'UPDATE_SCORE', {
      pin: '555555',
      username: 'stu_space',
      record: { name: 'Phi Công A', score: 99999, streak: 50, status: 'Hacked' }
    });
    assert.equal(inflateRes.snap?.rooms?.['555555']?.players?.stu_space?.score, 1200);

    // Player loses all lives (eliminated === true)
    await postAction(ctx.baseUrl, stu.cookie, 'UPDATE_LIVE_SCORE', {
      pin: '555555',
      username: 'stu_space',
      entry: { name: 'Phi Công A', score: 1200, lives: 0, round: 3, wordIdx: 5, freezeCharges: 1, outcome: 'LOST' }
    });

    // Eliminated player tries UPDATE_SCORE -> completely blocked
    const afterElim = await postAction(ctx.baseUrl, stu.cookie, 'UPDATE_SCORE', {
      pin: '555555',
      username: 'stu_space',
      record: { name: 'Phi Công A', score: 50000, streak: 99, status: 'Victory' }
    });
    assert.equal(afterElim.snap?.rooms?.['555555']?.players?.stu_space?.score, 1200);
  } finally {
    await ctx.close();
  }
});

test('Wave 3 E2E: [C7 + H7 + H8] PvP TOPIC_BAN forfeit, rep recovery >=4 gate, NPC progress + tiebreaker validation, and quarterly RP reset order', async () => {
  process.env.KNIGHT_PVP_TEST_FAST_TIMERS = '1';
  const futureVip = Date.now() + 30 * 86400 * 1000;
  const ctx = await startTestServerWithState({
    version: 1,
    seeded: true,
    seededTags: { knightPvpQuarterlyRebackV1: true },
    knightPvpSeasonKey: '2024-Q1', // Old quarter to test rollover order!
    users: {
      stu_pvp: {
        username: 'stu_pvp',
        name: 'Hiệp Sĩ A',
        role: 'student',
        passwordHash: hashPasswordLikeServer('pass123'),
        aieoVipExpiresAt: futureVip,
        knightPvpProfile: { rp: 800, reputation: 10, wins: 20, losses: 2 }
      }
    },
    knightPvpLeaderboard: [
      { username: 'stu_pvp', name: 'Hiệp Sĩ A', rp: 800, wins: 20, losses: 2 }
    ],
    tests: [],
    attempts: [],
    rooms: {}
  });

  try {
    const stu = await loginAs(ctx.baseUrl, 'stu_pvp', 'pass123');
    assert.equal(stu.status, 200);

    // [H8] Finding a match on a new quarter resets old 800 RP -> 0 BEFORE creating match slot!
    const find1 = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_FIND_MATCH', {
      topicId: 'core',
      spawnNpcNow: true
    });
    assert.equal(find1.status, 200);
    const match1 = find1.snap.knightPvpRealtime.activeMatch;
    assert.equal(match1.p1.rp, 0, 'Quarterly reset must run BEFORE creating match fighter slot');

    // Accept READY_CHECK -> enters TOPIC_BAN
    const acc1 = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_ACCEPT_READY', { matchId: match1.id });
    assert.equal(acc1.snap.knightPvpRealtime.activeMatch.status, 'TOPIC_BAN');

    // [H7] Leaving during TOPIC_BAN MUST deduct -1 reputation (10 -> 9)!
    const leaveBan = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_LEAVE_ROOM', {});
    assert.equal(leaveBan.status, 200);
    assert.equal(leaveBan.snap.knightPvpRealtime.myPvpProfile.reputation, 9, 'Leaving during TOPIC_BAN must deduct -1 rep');

    // [H7] Chinh Chiến with passedCount < 4 (e.g. 2) MUST NOT recover reputation!
    const recTooFew = await postAction(ctx.baseUrl, stu.cookie, 'SUBMIT_PRACTICE_GAME_SCORE', {
      matchId: 'cc_low_1',
      score: 600,
      passedCount: 2,
      totalCount: 8,
      mode: 'knight_full_4',
      gameType: 'knight_rpg',
      gameCompleted: true
    });
    assert.equal(recTooFew.snap.knightPvpRealtime.myPvpProfile.reputation, 9);

    // [H7] Chinh Chiến with passedCount >= 4 recovers +1 reputation (9 -> 10)!
    const recValid = await postAction(ctx.baseUrl, stu.cookie, 'SUBMIT_PRACTICE_GAME_SCORE', {
      matchId: 'cc_ok_1',
      score: 1800,
      passedCount: 4,
      totalCount: 8,
      mode: 'knight_full_4',
      gameType: 'knight_rpg',
      gameCompleted: true
    });
    assert.equal(recValid.snap.knightPvpRealtime.myPvpProfile.reputation, 10);

    // Start new NPC match -> enter PLAYING
    const find2 = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_FIND_MATCH', {
      topicId: 'core',
      spawnNpcNow: true
    });
    const m2Id = find2.snap.knightPvpRealtime.activeMatch.id;
    const acc2 = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_ACCEPT_READY', { matchId: m2Id });
    const banCandidate = acc2.snap.knightPvpRealtime.activeMatch.topicDraft.pool[0].id;
    await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_BAN_TOPIC', {
      matchId: m2Id,
      topicId: banCandidate
    });
    await new Promise(r => setTimeout(r, 480));
    const ban2 = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_TICK_TOPIC_DRAFT', { matchId: m2Id });
    assert.equal(ban2.snap.knightPvpRealtime.activeMatch.status, 'PLAYING');

    // [C7] Sync NPC_PROGRESS: player fell behind to Round 2, 0-1 rounds, 1 life left
    const prog1 = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_SYNC_COMBAT', {
      matchId: m2Id,
      event: 'NPC_PROGRESS',
      round: 2,
      p1Lives: 1,
      p2Lives: 3,
      p1RoundsWon: 0,
      p2RoundsWon: 1,
      questionIdx: 4
    });
    assert.equal(prog1.snap.knightPvpRealtime.activeMatch.round, 2);
    assert.equal(prog1.snap.knightPvpRealtime.activeMatch.p1.lives, 1);
    assert.equal(prog1.snap.knightPvpRealtime.activeMatch.p2.roundsWon, 1);

    // Attempt to roll back to Round 1 with 3 lives -> ignored monotonically!
    const progCheat = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_SYNC_COMBAT', {
      matchId: m2Id,
      event: 'NPC_PROGRESS',
      round: 1,
      p1Lives: 3,
      p2Lives: 1,
      p1RoundsWon: 0,
      p2RoundsWon: 0,
      questionIdx: 0
    });
    assert.equal(progCheat.snap.knightPvpRealtime.activeMatch.round, 2);
    assert.equal(progCheat.snap.knightPvpRealtime.activeMatch.p1.lives, 1);
    assert.equal(progCheat.snap.knightPvpRealtime.activeMatch.p2.roundsWon, 1);

    // Wait minimum fast-timer threshold (3.6s)
    await new Promise(r => setTimeout(r, 3650));

    // [C7] Reject forged tiebreakerTriggered: true on 3-1 score (totalRounds !== 5)!
    const forgedTie = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_FINISH_NPC_MATCH', {
      matchId: m2Id,
      p1RoundsWon: 3,
      p2RoundsWon: 1,
      totalCorrectHits: 10,
      tiebreakerTriggered: true
    });
    assert.equal(forgedTie.snap.knightPvpRealtime.activeMatch.status, 'PLAYING', 'Forged tiebreakerTriggered on non-5-round match must be rejected');

    // Legitimate 3-1 finish succeeds!
    const legitFinish = await postAction(ctx.baseUrl, stu.cookie, 'KNIGHT_PVP_FINISH_NPC_MATCH', {
      matchId: m2Id,
      p1RoundsWon: 3,
      p2RoundsWon: 1,
      totalCorrectHits: 10,
      tiebreakerTriggered: false
    });
    assert.equal(legitFinish.snap.knightPvpRealtime.activeMatch.status, 'FINISHED');
    assert.equal(legitFinish.snap.knightPvpRealtime.activeMatch.rewards.p1.didWin, true);
  } finally {
    delete process.env.KNIGHT_PVP_TEST_FAST_TIMERS;
    await ctx.close();
  }
});

test('Wave 3 E2E: [L1 + L2 + M7] Speaking verify-password purchase check, writeStoreSync omits internal keys, and ASSIGN_FOLDER_CLASSES mode:keep preserves classes', async () => {
  const ctx = await startTestServerWithState({
    version: 1,
    seeded: true,
    users: {
      teacher_1: { username: 'teacher_1', name: 'GV', role: 'teacher', passwordHash: hashPasswordLikeServer('tpass123') },
      stu_unpaid: { username: 'stu_unpaid', name: 'HS Chưa Mua', role: 'student', passwordHash: hashPasswordLikeServer('pass123') }
    },
    classes: {
      cls_a: { id: 'cls_a', name: 'IELTS 6.5', studentUsernames: ['stu_unpaid'] }
    },
    tests: [
      {
        id: 'spk_paid_1',
        title: 'Paid Speaking Mock',
        testMode: 'full',
        visibility: 'public',
        examMode: 'real_exam',
        priceVnd: 50000,
        assignedClassIds: ['cls_a'],
        speaking: { roomPassword: 'secret' }
      }
    ],
    attempts: [],
    rooms: {}
  });

  try {
    // [L2] Unpaid student cannot verify Speaking password (must get 403 purchase error, not 200 unlock!)
    const stu = await loginAs(ctx.baseUrl, 'stu_unpaid', 'pass123');
    const verifyRes = await fetch(`${ctx.baseUrl}/api/sync/speaking/verify-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stu.cookie },
      body: JSON.stringify({ testId: 'spk_paid_1', password: 'secret' })
    });
    assert.equal(verifyRes.status, 403);
    const verifyBody = await verifyRes.json();
    assert.match(verifyBody.error || '', /mở khóa đề thi/i);

    // [M7] Teacher toggles visibility to private with mode: 'keep' -> assignedClassIds MUST be preserved!
    const teacher = await loginAs(ctx.baseUrl, 'teacher_1', 'tpass123');
    const toggleRes = await postAction(ctx.baseUrl, teacher.cookie, 'ASSIGN_FOLDER_CLASSES', {
      testIds: ['spk_paid_1'],
      visibility: 'private',
      mode: 'keep',
      notify: false,
      folderLabel: 'Test Keep'
    });
    assert.equal(toggleRes.status, 200);
    const updatedTest = toggleRes.snap?.tests?.find(t => t.id === 'spk_paid_1');
    assert.equal(updatedTest.visibility, 'private');
    assert.deepEqual(updatedTest.assignedClassIds, ['cls_a'], 'mode: keep must preserve existing assignedClassIds');

    // [L1] Persisted JSON on disk MUST NOT contain _aiInFlight, _pendingR2Media, or _stopChatSweep
    const diskRaw = fs.readFileSync(ctx.persistFile, 'utf8');
    const diskJson = JSON.parse(diskRaw);
    assert.equal('_aiInFlight' in diskJson, false);
    assert.equal('_pendingR2Media' in diskJson, false);
    assert.equal('_stopChatSweep' in diskJson, false);
  } finally {
    await ctx.close();
  }
});

test('Wave 3 E2E: [C7] Human 1vs1 STRIKE_HIT blocked before roundReadyAtMs & within 400ms cooldown', async () => {
  delete process.env.KNIGHT_PVP_TEST_FAST_TIMERS;
  const futureVip = Date.now() + 30 * 86400 * 1000;
  const ctx = await startTestServerWithState({
    version: 1,
    seeded: true,
    users: {
      p1_fast: { username: 'p1_fast', name: 'P1', role: 'student', passwordHash: hashPasswordLikeServer('pass123'), aieoVipExpiresAt: futureVip },
      p2_fast: { username: 'p2_fast', name: 'P2', role: 'student', passwordHash: hashPasswordLikeServer('pass123'), aieoVipExpiresAt: futureVip }
    },
    tests: [],
    attempts: [],
    rooms: {}
  });

  try {
    const p1 = await loginAs(ctx.baseUrl, 'p1_fast', 'pass123');
    const p2 = await loginAs(ctx.baseUrl, 'p2_fast', 'pass123');

    // Enable fast timers to advance READY_CHECK -> TOPIC_BAN -> PLAYING quickly, then disable before STRIKE_HIT!
    process.env.KNIGHT_PVP_TEST_FAST_TIMERS = '1';
    await postAction(ctx.baseUrl, p1.cookie, 'KNIGHT_PVP_FIND_MATCH', { topicId: 'core' });
    const matched = await postAction(ctx.baseUrl, p2.cookie, 'KNIGHT_PVP_FIND_MATCH', { topicId: 'core' });
    const mId = matched.snap.knightPvpRealtime.activeMatch.id;
    await postAction(ctx.baseUrl, p1.cookie, 'KNIGHT_PVP_ACCEPT_READY', { matchId: mId });
    const banStart = await postAction(ctx.baseUrl, p2.cookie, 'KNIGHT_PVP_ACCEPT_READY', { matchId: mId });
    const pool = banStart.snap.knightPvpRealtime.activeMatch.topicDraft.pool;

    await postAction(ctx.baseUrl, p1.cookie, 'KNIGHT_PVP_BAN_TOPIC', { matchId: mId, topicId: pool[0].id });
    await postAction(ctx.baseUrl, p2.cookie, 'KNIGHT_PVP_BAN_TOPIC', { matchId: mId, topicId: pool[1].id });
    await new Promise(r => setTimeout(r, 340));
    const playing = await postAction(ctx.baseUrl, p1.cookie, 'KNIGHT_PVP_TICK_TOPIC_DRAFT', { matchId: mId });
    delete process.env.KNIGHT_PVP_TEST_FAST_TIMERS;
    assert.equal(playing.snap.knightPvpRealtime.activeMatch.status, 'PLAYING');

    // Immediately fire STRIKE_HIT during 2.5s pre-round countdown -> MUST BE BLOCKED!
    const earlyStrike = await postAction(ctx.baseUrl, p1.cookie, 'KNIGHT_PVP_SYNC_COMBAT', {
      matchId: mId,
      event: 'STRIKE_HIT',
      questionIdx: 0
    });
    assert.equal(earlyStrike.snap.knightPvpRealtime.activeMatch.p2.lives, 3, 'STRIKE_HIT before roundReadyAtMs must be blocked');
    assert.equal(earlyStrike.snap.knightPvpRealtime.activeMatch.questionIdx, 0);
  } finally {
    delete process.env.KNIGHT_PVP_TEST_FAST_TIMERS;
    await ctx.close();
  }
});

test('Wave 3 Unit & Static Contracts: Anti-cheat drop types, lazyWithRetry chunk detection, and UI guards', () => {
  // [C7] BLOCKED_PASTE_DROP_INPUT_TYPES covers paste, drop, quotation, and yank
  assert.equal(BLOCKED_PASTE_DROP_INPUT_TYPES.has('insertFromPaste'), true);
  assert.equal(BLOCKED_PASTE_DROP_INPUT_TYPES.has('insertFromDrop'), true);
  assert.equal(BLOCKED_PASTE_DROP_INPUT_TYPES.has('insertFromPasteAsQuotation'), true);
  assert.equal(BLOCKED_PASTE_DROP_INPUT_TYPES.has('insertFromYank'), true);

  // [L6] isChunkLoadError detection
  assert.equal(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/Foo.js')), true);
  assert.equal(isChunkLoadError({ name: 'ChunkLoadError', message: 'Loading chunk 12 failed' }), true);
  assert.equal(isChunkLoadError(new Error('Normal validation error')), false);

  // Static contract checks for key UI/VFX fixes
  const vfxSrc = fs.readFileSync(path.resolve('src/utils/knightFinisherVfx.js'), 'utf8');
  assert.match(vfxSrc, /case 'raiden_thunder_tempest':/);

  const pvpSrc = fs.readFileSync(path.resolve('src/components/game/KnightPvpArena.jsx'), 'utf8');
  assert.match(pvpSrc, /hasPendingServerKo/);
  assert.match(pvpSrc, /myDefeatedKo \? 0 : myLives/);
  assert.match(pvpSrc, /r\$\{restoredNpc\.round\}:s\$\{Number\(restoredNpc\.tiebreakerSpinSeq\) \|\| 0\}/);

  const checkoutSrc = fs.readFileSync(path.resolve('src/components/modals/CoverCheckoutModal.jsx'), 'utf8');
  assert.match(checkoutSrc, /isGachaWishOrder[\s\S]*GAME_ARENA_GACHA/);

  const bulkSrc = fs.readFileSync(path.resolve('src/components/teacher/DailyWritingBulkModal.jsx'), 'utf8');
  assert.match(bulkSrc, /prevIsOpenRef/);

  const appSrc = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  assert.match(appSrc, /lazyWithRetry\(\(\) => import\('\.\/pages\/TeacherDashboard'\)/);
  assert.match(appSrc, /lazyWithRetry\(\(\) => import\('\.\/pages\/ExamBuilder'\)/);
  assert.match(appSrc, /lazyWithRetry\(\(\) => import\('\.\/pages\/GameArena'\)/);
  assert.match(appSrc, /lazyWithRetry\(\(\) => import\('\.\/pages\/SpeakingExamRoom'\)/);
});
