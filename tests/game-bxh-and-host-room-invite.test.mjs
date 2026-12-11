import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { attachSyncMiddleware, createPersistentSyncStore } from '../syncPlugin.js';
import { buildSpaceShooterLeaderboardRows } from '../src/utils/examHelpers.js';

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

test('Game BXH: all classes compete together, student outside Top 10 gets exact rank without leaking total count', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-bxh-top10-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));
  const nowMs = Date.now();

  store.users.teacher_ms = {
    username: 'teacher_ms',
    name: 'Ms. Như',
    role: 'teacher',
    passwordHash: makeScryptHash('Teacher!2026'),
    tokenVersion: 1
  };

  // Seed 15 students across 2 classes + unassigned
  const clsA = [];
  const clsB = [];
  store.gamePracticeLeaderboard = [];
  store.knightPvpLeaderboard = [];

  for (let i = 1; i <= 15; i += 1) {
    const uname = `stu_${String(i).padStart(2, '0')}`;
    const score = 20000 - i * 1000; // stu_01 = 19000 (#1), ..., stu_14 = 6000 (#14), stu_15 = 5000 (#15)
    store.users[uname] = {
      username: uname,
      name: `Học Viên ${i}`,
      role: 'student',
      passwordHash: makeScryptHash('Student!2026'),
      tokenVersion: 1
    };
    if (i <= 7) clsA.push(uname);
    else if (i <= 14) clsB.push(uname);

    store.gamePracticeLeaderboard.push({
      id: `gpr_space_${uname}`,
      username: uname,
      name: `Học Viên ${i}`,
      gameType: 'space_shooter',
      topicId: 'core',
      topicLabel: 'IELTS Core',
      mode: 'full_4',
      score,
      lastScore: score,
      accuracyPct: 95,
      updatedAtMs: nowMs
    });
    store.gamePracticeLeaderboard.push({
      id: `gpr_knight_${uname}`,
      username: uname,
      name: `Học Viên ${i}`,
      gameType: 'knight_rpg',
      topicId: 'core',
      topicLabel: 'Hành Trình Đồ Long',
      mode: 'knight_full_4',
      score: score + 500,
      lastScore: score + 500,
      accuracyPct: 96,
      updatedAtMs: nowMs
    });
    store.knightPvpLeaderboard.push({
      id: `pvp_${uname}`,
      username: uname,
      name: `Học Viên ${i}`,
      rp: 2000 - i * 50,
      wins: 20 - i,
      losses: i,
      updatedAtMs: nowMs
    });
  }

  store.classes.cls_a = { id: 'cls_a', name: 'IELTS 6.5', studentUsernames: clsA };
  store.classes.cls_b = { id: 'cls_b', name: 'IELTS 7.5', studentUsernames: clsB };

  const { server, baseUrl } = await startTestServer(store);
  try {
    // Student #14 (in cls_b) checks game leaderboard
    const stu14Cookie = await loginAs(baseUrl, 'stu_14', 'Student!2026');
    const res14 = await fetch(`${baseUrl}/api/sync/state?scope=game`, { headers: { Cookie: stu14Cookie } });
    assert.equal(res14.status, 200);
    const snap14 = await res14.json();

    const spaceEntries14 = snap14.gamePracticeLeaderboard.filter(e => e.gameType === 'space_shooter');
    const knightEntries14 = snap14.gamePracticeLeaderboard.filter(e => e.gameType === 'knight_rpg');
    const pvpEntries14 = snap14.knightPvpLeaderboard;

    // Must contain Top 10 (including cls_a students with real names) + stu_14 at rank 14 => 11 entries, NEVER 15!
    assert.equal(spaceEntries14.length, 11, 'Space Shooter should return Top 10 + self outside Top 10');
    assert.equal(spaceEntries14[0].username, 'stu_01');
    assert.equal(spaceEntries14[0].name, 'Học Viên 1', 'Cross-class top player must show real name');
    assert.equal(spaceEntries14[0].rank, 1);
    const selfSpace14 = spaceEntries14.find(e => e.username === 'stu_14');
    assert.ok(selfSpace14);
    assert.equal(selfSpace14.rank, 14);
    assert.equal(spaceEntries14.find(e => e.username === 'stu_15'), undefined, 'Must not leak total player count / #15');

    assert.equal(knightEntries14.length, 11, 'Knight Dragon should return Top 10 + self outside Top 10');
    assert.equal(knightEntries14.find(e => e.username === 'stu_14')?.rank, 14);
    assert.equal(knightEntries14.find(e => e.username === 'stu_15'), undefined);

    assert.equal(pvpEntries14.length, 11, 'Knight PvP should return Top 10 + self outside Top 10');
    assert.equal(pvpEntries14[0].name, 'Học Viên 1');
    assert.equal(pvpEntries14.find(e => e.username === 'stu_14')?.rank, 14);
    assert.equal(pvpEntries14.find(e => e.username === 'stu_15'), undefined);

    // Client helper buildSpaceShooterLeaderboardRows(..., limit: 0) preserves server rank 14
    const uiRows14 = buildSpaceShooterLeaderboardRows({
      gamePracticeLeaderboard: snap14.gamePracticeLeaderboard,
      roomsDb: snap14.rooms,
      usersDb: {},
      weekStartMs: nowMs - 60_000,
      currentUser: { username: 'stu_14', name: 'Học Viên 14', role: 'student' },
      limit: 0
    });
    assert.equal(uiRows14.length, 11);
    assert.equal(uiRows14[10].username, 'stu_14');
    assert.equal(uiRows14[10].rank, 14);

    // Student #3 (inside Top 10) receives ONLY 10 entries per board
    const stu03Cookie = await loginAs(baseUrl, 'stu_03', 'Student!2026');
    const res03 = await fetch(`${baseUrl}/api/sync/state?scope=game`, { headers: { Cookie: stu03Cookie } });
    const snap03 = await res03.json();
    assert.equal(snap03.gamePracticeLeaderboard.filter(e => e.gameType === 'space_shooter').length, 10);
    assert.equal(snap03.gamePracticeLeaderboard.filter(e => e.gameType === 'knight_rpg').length, 10);
    assert.equal(snap03.knightPvpLeaderboard.length, 10);
  } finally {
    store._stopChatSweep?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Host can directly add online student to room and send passwordless one-click invite', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-host-invite-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));

  store.users.teacher_host = {
    username: 'teacher_host',
    name: 'Ms. Như',
    role: 'teacher',
    passwordHash: makeScryptHash('Teacher!2026'),
    tokenVersion: 1
  };
  store.users.stu_late = {
    username: 'stu_late',
    name: 'Học Viên Vào Trễ',
    role: 'student',
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };
  store.users.stu_invited = {
    username: 'stu_invited',
    name: 'Học Viên Được Mời',
    role: 'student',
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };
  store.users.stu_stranger = {
    username: 'stu_stranger',
    name: 'Học Viên Chưa Mời',
    role: 'student',
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };
  store.rooms['686868'] = {
    pin: '686868',
    name: 'Phòng Từ Vựng Lớp 7.0',
    pass: 'secret99',
    teacher: 'teacher_host',
    status: 'LOBBY',
    startedAt: null,
    lobbyPlayers: {
      teacher_host: { username: 'teacher_host', name: 'Ms. Như', role: 'teacher', ready: true, approved: true }
    },
    liveMatch: {}
  };

  const { server, baseUrl } = await startTestServer(store);
  try {
    const teacherCookie = await loginAs(baseUrl, 'teacher_host', 'Teacher!2026');
    const lateCookie = await loginAs(baseUrl, 'stu_late', 'Student!2026');
    const invitedCookie = await loginAs(baseUrl, 'stu_invited', 'Student!2026');
    const strangerCookie = await loginAs(baseUrl, 'stu_stranger', 'Student!2026');

    // 1. Online students endpoint works for teacher & rejects student
    const stuOnlineCheck = await fetch(`${baseUrl}/api/sync/game/online-students`, {
      headers: { Cookie: lateCookie }
    });
    assert.equal(stuOnlineCheck.status, 403);

    const onlineRes = await fetch(`${baseUrl}/api/sync/game/online-students`, {
      headers: { Cookie: teacherCookie }
    });
    assert.equal(onlineRes.status, 200);
    const onlineData = await onlineRes.json();
    assert.ok(onlineData.onlineUsernames.includes('stu_late'), 'Logged-in student must appear in onlineUsernames');

    // 2. Host directly adds stu_late into the room
    const addRes = await fetch(`${baseUrl}/api/sync/game/host-add-players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ pin: '686868', usernames: ['stu_late'] })
    });
    assert.equal(addRes.status, 200);
    const addData = await addRes.json();
    assert.deepEqual(addData.addedUsernames, ['stu_late']);
    assert.equal(store.rooms['686868'].lobbyPlayers.stu_late.approved, true);
    assert.equal(store.rooms['686868'].lobbyPlayers.stu_late.ready, true);
    assert.equal(store.rooms['686868'].lobbyPlayers.stu_late.addedByHost, true);

    // 3. Host sends one-click invite to stu_invited
    const inviteRes = await fetch(`${baseUrl}/api/sync/game/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ pin: '686868', usernames: ['stu_invited'] })
    });
    assert.equal(inviteRes.status, 200);
    const inviteData = await inviteRes.json();
    assert.equal(inviteData.invitedCount, 1);
    assert.ok(inviteData.inviteToken);

    // Verify room snapshot for uninvited student does NOT expose pass or inviteTokens
    const strangerGameRes = await fetch(`${baseUrl}/api/sync/state?scope=game`, {
      headers: { Cookie: strangerCookie }
    });
    const strangerGameSnap = await strangerGameRes.json();
    assert.equal(strangerGameSnap.rooms['686868'].pass, undefined);
    assert.equal(strangerGameSnap.rooms['686868'].inviteTokens, undefined);

    // Uninvited student still blocked without password
    const strangerJoinRes = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: strangerCookie },
      body: JSON.stringify({ pin: '686868', pass: '' })
    });
    assert.equal(strangerJoinRes.status, 403);

    // Invited student sees notification with roomPin + inviteToken and joins WITHOUT password!
    const invitedLiveRes = await fetch(`${baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: invitedCookie }
    });
    const invitedLiveSnap = await invitedLiveRes.json();
    const inviteNotif = (invitedLiveSnap.notifications || []).find(n => n.roomPin === '686868');
    assert.ok(inviteNotif, 'Invited student must receive room invite notification');
    assert.ok(inviteNotif.inviteToken, 'Notification must carry inviteToken for one-click passwordless join');

    const invitedJoinRes = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: invitedCookie },
      body: JSON.stringify({ pin: '686868', pass: '', inviteToken: inviteNotif.inviteToken, viaInvite: true })
    });
    assert.equal(invitedJoinRes.status, 200);
    const invitedJoinData = await invitedJoinRes.json();
    assert.ok(invitedJoinData.room.lobbyPlayers.stu_invited);
    assert.equal(invitedJoinData.room.lobbyPlayers.stu_invited.approved, true);
    assert.equal(invitedJoinData.room.lobbyPlayers.stu_invited.ready, true);

    // 4. Even after room starts PLAYING, teacher can add a late student directly into liveMatch
    store.rooms['686868'].status = 'PLAYING';
    store.rooms['686868'].startedAt = Date.now();
    const lateMidGameAdd = await fetch(`${baseUrl}/api/sync/game/host-add-players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ pin: '686868', usernames: ['stu_stranger'] })
    });
    assert.equal(lateMidGameAdd.status, 200);
    assert.ok(store.rooms['686868'].liveMatch.stu_stranger, 'Late-added student during PLAYING must get liveMatch slot');
  } finally {
    store._stopChatSweep?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('High-combo 600k+ and 1M+ game scores are saved without 500k truncation while tiny-run spoofs stay capped', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-high-score-600k-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));
  const futureVipMs = Date.now() + 30 * 24 * 60 * 60 * 1000;

  store.users.stu_pro = {
    username: 'stu_pro',
    name: 'Pro Player',
    role: 'student',
    aieoVipExpiresAt: futureVipMs,
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };
  store.users.stu_cheater = {
    username: 'stu_cheater',
    name: 'Cheater',
    role: 'student',
    aieoVipExpiresAt: futureVipMs,
    passwordHash: makeScryptHash('Student!2026'),
    tokenVersion: 1
  };

  const { server, baseUrl } = await startTestServer(store);
  try {
    const proCookie = await loginAs(baseUrl, 'stu_pro', 'Student!2026');
    const cheatCookie = await loginAs(baseUrl, 'stu_cheater', 'Student!2026');

    // Legit 160-question Space Shooter high-combo run: 648,500 points (previously truncated to 500,000!)
    const spaceRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: proCookie },
      body: JSON.stringify({
        type: 'SUBMIT_PRACTICE_GAME_SCORE',
        payload: {
          username: 'stu_pro',
          matchId: 'space_648k',
          topicId: 'core',
          topicLabel: 'IELTS Core',
          mode: 'full_4',
          gameType: 'space_shooter',
          score: 648500,
          passedCount: 160,
          totalCount: 160,
          gameCompleted: true
        }
      })
    });
    assert.equal(spaceRes.status, 200);
    const spaceData = await spaceRes.json();
    const spaceRow = (spaceData.snapshot?.gamePracticeLeaderboard || []).find(
      e => e.username === 'stu_pro' && e.gameType === 'space_shooter'
    );
    assert.ok(spaceRow);
    assert.equal(spaceRow.score, 648500, '648,500 Space Shooter score must NOT be truncated to 500,000');

    // Legit 240-question Knight Dragon high-combo run: 1,250,000 points
    const knightRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: proCookie },
      body: JSON.stringify({
        type: 'SUBMIT_PRACTICE_GAME_SCORE',
        payload: {
          username: 'stu_pro',
          matchId: 'knight_1250k',
          topicId: 'core',
          topicLabel: 'IELTS Core',
          mode: 'knight_full_4',
          gameType: 'knight_rpg',
          score: 1250000,
          passedCount: 240,
          totalCount: 240,
          gameCompleted: true,
          knightRpgProfile: { bestScore: 1250000, monstersSlain: 240, dragonsSlain: 4 }
        }
      })
    });
    assert.equal(knightRes.status, 200);
    const knightRow = (store.gamePracticeLeaderboard || []).find(
      e => e.username === 'stu_pro' && e.gameType === 'knight_rpg'
    );
    assert.ok(knightRow);
    assert.equal(knightRow.score, 1250000);
    assert.equal(store.users.stu_pro.knightRpgProfile.bestScore, 1250000);

    // Spoofed 648,500 score with only 2 passed questions must still be capped by comboAwareCap
    const cheatRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cheatCookie },
      body: JSON.stringify({
        type: 'SUBMIT_PRACTICE_GAME_SCORE',
        payload: {
          username: 'stu_cheater',
          matchId: 'cheat_2q',
          topicId: 'core',
          topicLabel: 'IELTS Core',
          mode: 'full_4',
          gameType: 'space_shooter',
          score: 648500,
          passedCount: 2,
          totalCount: 2,
          gameCompleted: true
        }
      })
    });
    assert.equal(cheatRes.status, 200);
    const cheatRow = (store.gamePracticeLeaderboard || []).find(e => e.username === 'stu_cheater');
    assert.ok(cheatRow && cheatRow.score < 20000, 'Spoofed score on 2 questions must remain clamped');
  } finally {
    store._stopChatSweep?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
