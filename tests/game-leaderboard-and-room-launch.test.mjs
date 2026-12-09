import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  attachSyncMiddleware,
  createPersistentSyncStore
} from '../syncPlugin.js';

function makeScryptHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function startTestServer(store) {
  const middlewares = [];
  const sseClients = new Set();
  attachSyncMiddleware(
    { use: (route, fn) => middlewares.push({ route, fn }) },
    store,
    sseClients,
    () => {}
  );
  const server = http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0];
    const match = middlewares.find(m => pathname === m.route || pathname.startsWith(m.route + '/'));
    if (match) {
      req.originalUrl = rawUrl;
      req.url = rawUrl.slice(match.route.length) || '/';
      match.fn(req, res, () => {
        res.statusCode = 404;
        res.end('Not found');
      });
      return;
    }
    res.statusCode = 404;
    res.end('Not found');
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function loginAs(baseUrl, username, password) {
  const res = await fetch(`${baseUrl}/api/sync/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  assert.equal(res.status, 200, `Login failed for ${username}: ${JSON.stringify(data)}`);
  const setCookie = res.headers.get('set-cookie') || '';
  const cookie = setCookie.split(';')[0];
  assert.ok(cookie, 'Expected session cookie');
  return cookie;
}

test('Bug 1: Dragon Slayer high score updates leaderboard & profile without clamping/pollution', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-dragon-lb-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));

  const futureVipMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
  store.users.teacher_test = {
    username: 'teacher_test',
    name: 'Ms. Test',
    role: 'teacher',
    passwordHash: makeScryptHash('Teacher!2026'),
    tokenVersion: 1
  };
  store.users.hv_dragon = {
    username: 'hv_dragon',
    name: 'Dragon Pro',
    role: 'student',
    aieoVipExpiresAt: futureVipMs,
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };
  store.users.hv_peer = {
    username: 'hv_peer',
    name: 'Class Peer',
    role: 'student',
    aieoVipExpiresAt: futureVipMs,
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };
  store.classes.cls_ielts = {
    id: 'cls_ielts',
    name: 'IELTS 7.0',
    studentUsernames: ['hv_dragon', 'hv_peer']
  };

  // Pre-seed 210 high-score Space Shooter entries to verify Space Shooter never evicts Knight RPG entries
  store.gamePracticeLeaderboard = Array.from({ length: 210 }, (_, idx) => ({
    id: `gpr_space_seed_${idx}`,
    username: `space_bot_${idx}`,
    name: `Space Bot ${idx}`,
    gameType: 'space_shooter',
    topicId: 'core',
    topicLabel: 'Core',
    mode: 'full_4',
    score: 200000 - idx,
    lastScore: 200000 - idx,
    passedCount: 40,
    totalCount: 40,
    accuracyPct: 100,
    runsCount: 1,
    updatedAt: '10:00',
    updatedAtMs: Date.now()
  }));

  const { server, baseUrl } = await startTestServer(store);
  try {
    const studentCookie = await loginAs(baseUrl, 'hv_dragon', 'Student!2026');
    const peerCookie = await loginAs(baseUrl, 'hv_peer', 'Student!2026');
    const teacherCookie = await loginAs(baseUrl, 'teacher_test', 'Teacher!2026');

    // Submit a high-combo 40-question Dragon Slayer run (98,500 points)
    const submitRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        type: 'SUBMIT_PRACTICE_GAME_SCORE',
        payload: {
          username: 'hv_dragon',
          matchId: 'krpg_high_score_1',
          topicId: 'core',
          topicLabel: 'IELTS Core Academic',
          mode: 'knight_full_4',
          gameType: 'knight_rpg',
          score: 98500,
          passedCount: 40,
          totalCount: 40,
          gameCompleted: true,
          knightRpgProfile: {
            gold: 1200,
            keys: 2,
            monstersSlain: 40,
            dragonsSlain: 4,
            bestScore: 98500
          }
        }
      })
    });
    assert.equal(submitRes.status, 200);
    const submitData = await submitRes.json();
    const myRow = (submitData.snapshot?.gamePracticeLeaderboard || []).find(
      e => e.username === 'hv_dragon' && e.gameType === 'knight_rpg'
    );
    assert.ok(myRow, 'Dragon Slayer leaderboard row must be present immediately in response snapshot');
    assert.equal(myRow.score, 98500, 'High-combo score must not be truncated');
    assert.equal(store.users.hv_dragon.knightRpgProfile.bestScore, 98500);

    // Subsequent profile-only sync (equip skin / gacha) must NOT pollute leaderboard or lower bestScore
    const equipRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        type: 'SUBMIT_PRACTICE_GAME_SCORE',
        payload: {
          username: 'hv_dragon',
          topicId: 'core',
          topicLabel: 'IELTS Core Academic',
          mode: 'knight_equip_sync',
          gameType: 'knight_rpg',
          score: 0,
          passedCount: 0,
          totalCount: 1,
          gameCompleted: false,
          knightRpgProfile: {
            equippedSkin: 'knight_arthur',
            bestScore: 5200
          }
        }
      })
    });
    assert.equal(equipRes.status, 200);
    const pollutedRow = (store.gamePracticeLeaderboard || []).find(e => e.mode === 'knight_equip_sync');
    assert.equal(pollutedRow, undefined, 'Profile sync must not write dummy rows to gamePracticeLeaderboard');
    assert.equal(store.users.hv_dragon.knightRpgProfile.bestScore, 98500, 'Profile sync must not reduce weekly bestScore');

    // Classmate and teacher must both see the 98,500 score in game scope snapshot
    const peerGameRes = await fetch(`${baseUrl}/api/sync/state?scope=game`, {
      headers: { Cookie: peerCookie }
    });
    const peerGameSnap = await peerGameRes.json();
    const peerSees = (peerGameSnap.gamePracticeLeaderboard || []).find(
      e => e.username === 'hv_dragon' && e.gameType === 'knight_rpg'
    );
    assert.ok(peerSees && peerSees.score === 98500, 'Same-class peer must see updated Dragon Slayer score');

    const teacherGameRes = await fetch(`${baseUrl}/api/sync/state?scope=game`, {
      headers: { Cookie: teacherCookie }
    });
    const teacherGameSnap = await teacherGameRes.json();
    const teacherSees = (teacherGameSnap.gamePracticeLeaderboard || []).find(
      e => e.username === 'hv_dragon' && e.gameType === 'knight_rpg'
    );
    assert.ok(teacherSees && teacherSees.score === 98500, 'Teacher must see updated Dragon Slayer score');
  } finally {
    store._stopChatSweep?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Bug 2: Space Shooter room approval & START_GAME syncs PLAYING + liveMatch cleanly without rejoin', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-space-room-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));

  store.users.teacher_host = {
    username: 'teacher_host',
    name: 'Host Teacher',
    role: 'teacher',
    passwordHash: makeScryptHash('Teacher!2026'),
    tokenVersion: 1
  };
  store.users.StudentMixed = {
    username: 'StudentMixed',
    name: 'Mixed Case Student',
    role: 'student',
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };
  store.users.guest_user = {
    username: 'guest_user',
    name: 'Guest Account',
    role: 'student',
    isGuest: true,
    passwordHash: makeScryptHash('Guest!2026'),
    tokenVersion: 1
  };
  store.rooms['686868'] = {
    pin: '686868',
    name: 'Phòng Phi Thuyền Live',
    pass: 'ielts',
    teacher: 'teacher_host',
    status: 'LOBBY',
    startedAt: null,
    lobbyPlayers: {
      teacher_host: { username: 'teacher_host', name: 'Host Teacher', role: 'teacher', ready: true, approved: true }
    },
    liveMatch: {}
  };

  const { server, baseUrl } = await startTestServer(store);
  try {
    const teacherCookie = await loginAs(baseUrl, 'teacher_host', 'Teacher!2026');
    const studentCookie = await loginAs(baseUrl, 'StudentMixed', 'Student!2026');
    const guestCookie = await loginAs(baseUrl, 'guest_user', 'Guest!2026');

    // Guest must be rejected cleanly with 403 instead of creating a phantom lobby player
    const guestJoinRes = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: guestCookie },
      body: JSON.stringify({ pin: '686868', pass: 'ielts' })
    });
    assert.equal(guestJoinRes.status, 403);
    assert.equal(store.rooms['686868'].lobbyPlayers.guest_user, undefined);

    // Student joins lobby with PIN + pass
    const joinRes = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({ pin: '686868', pass: 'ielts' })
    });
    assert.equal(joinRes.status, 200);
    const joinData = await joinRes.json();
    assert.equal(joinData.room.status, 'LOBBY');
    assert.ok(joinData.room.lobbyPlayers.StudentMixed, 'Student must appear in room lobbyPlayers');
    const gameVerAfterJoin = joinData.snapshot.gameVersion;

    // Teacher approves student (even with different casing)
    const approveRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'APPROVE_LOBBY_PLAYER',
        payload: { pin: '686868', username: 'studentmixed', approved: true }
      })
    });
    assert.equal(approveRes.status, 200);
    assert.equal(store.rooms['686868'].lobbyPlayers.StudentMixed.approved, true);

    // Teacher starts game
    const startRes1 = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'START_GAME',
        payload: { pin: '686868', startedAt: Date.now() - 5000 }
      })
    });
    assert.equal(startRes1.status, 200);
    const firstStartedAt = store.rooms['686868'].startedAt;
    assert.ok(firstStartedAt > 0);
    assert.ok(store.rooms['686868'].liveMatch.StudentMixed, 'Approved student must be placed into liveMatch on START_GAME');

    // Student polls game state using previous gameVersion -> receives 200 (not 304) with PLAYING & liveMatch
    const studentPollRes = await fetch(`${baseUrl}/api/sync/state?scope=game&v=${gameVerAfterJoin}`, {
      headers: { Cookie: studentCookie }
    });
    assert.equal(studentPollRes.status, 200);
    const studentSnap = await studentPollRes.json();
    const roomForStudent = studentSnap.rooms['686868'];
    assert.equal(roomForStudent.status, 'PLAYING');
    assert.equal(roomForStudent.startedAt, firstStartedAt);
    assert.ok(roomForStudent.liveMatch.StudentMixed);

    // Starting a second round even with an identical/older client timestamp must strictly advance startedAt
    const startRes2 = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'START_GAME',
        payload: { pin: '686868', startedAt: firstStartedAt }
      })
    });
    assert.equal(startRes2.status, 200);
    assert.ok(store.rooms['686868'].startedAt > firstStartedAt, 'Subsequent START_GAME must strictly increase startedAt');
  } finally {
    store._stopChatSweep?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
