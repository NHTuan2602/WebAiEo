import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';
import { buildHighlightScopeKey, segmentTextWithHighlights } from '../src/utils/examUiHelpers.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function make600RealisticTests() {
  const out = [];
  for (let i = 0; i < 600; i += 1) {
    out.push({
      id: `daily_test_${i + 1}`,
      title: `Daily IELTS Practice #${i + 1} — Academic Reading & Writing`,
      testMode: 'single_skill',
      visibility: 'public',
      examCategory: 'daily',
      reading: {
        passages: [
          {
            title: `Passage ${i + 1}: Historical Development of Urban Transport`,
            passageText:
              `Paragraph A. Over the past century, researchers examining urban infrastructure in city ${i + 1} have discovered ` +
              `remarkable parallels between public transit density, commuter productivity, and environmental sustainability. ` +
              `In particular, longitudinal datasets across twenty metropolitan hubs demonstrate that integrated rail corridors ` +
              `consistently outperform road expansion in reducing peak congestion while elevating neighborhood air quality.`
          }
        ],
        questions: [
          {
            id: `q_${i}_1`,
            type: 'mcq',
            text: `What is the main finding regarding urban infrastructure in city ${i + 1}?`,
            options: ['Integrated rail reduces congestion', 'Road expansion is always faster', 'Transit density has no impact', 'Air quality declines'],
            correct: 'A'
          }
        ]
      }
    });
  }
  return out;
}

test('End-to-end verification: Egress scope split, Spaceship lives lock, RAM 2GB, Threaded Feedback 2-way, Scoped Highlights', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-5tasks-test-'));
  const tmpStateFile = path.join(tmpDir, 'sync-state.json');

  const seededState = {
    version: 50,
    catalogVersion: 5,
    liveVersion: 50,
    gameVersion: 10,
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
      teacher_nhu: {
        username: 'teacher_nhu',
        name: 'Ms. Như',
        role: 'teacher',
        tokenVersion: 1,
        passwordHash: makeScryptHash('TeacherPass!2026')
      },
      student_an: {
        username: 'student_an',
        name: 'Nguyễn An',
        role: 'student',
        tokenVersion: 1,
        passwordHash: makeScryptHash('StudentPass!2026')
      }
    },
    rooms: {
      '8888': {
        pin: '8888',
        pass: 'ielts',
        status: 'LOBBY',
        maxPlayers: 30,
        lobbyPlayers: {},
        liveMatch: {},
        players: {}
      }
    },
    tests: make600RealisticTests(),
    attempts: [],
    adminFeedbacks: [],
    notifications: []
  };
  fs.writeFileSync(tmpStateFile, JSON.stringify(seededState), 'utf8');

  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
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
    assert.equal(resp.status, 200);
    return (resp.headers.get('set-cookie') || '').split(';')[0];
  };

  const dispatch = async (cookie, type, payload) => {
    const resp = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ type, payload })
    });
    const text = await resp.text();
    const json = JSON.parse(text);
    return { status: resp.status, json, rawBytes: Buffer.byteLength(text, 'utf8') };
  };

  try {
    const adminCookie = await loginAs('tuanpro123s', 'AdminPass!2026');
    const teacherCookie = await loginAs('teacher_nhu', 'TeacherPass!2026');
    const studentCookie = await loginAs('student_an', 'StudentPass!2026');

    // =========================================================================
    // 1. EGRESS PAYLOAD BENCHMARK & CATALOG vs LIVE SCOPE SPLIT
    // =========================================================================
    const fullResp = await fetch(`${baseUrl}/api/sync/state?scope=full`, { headers: { Cookie: studentCookie } });
    const fullText = await fullResp.text();
    const fullRawBytes = Buffer.byteLength(fullText, 'utf8');
    const fullGzipBytes = zlib.gzipSync(Buffer.from(fullText, 'utf8')).length;
    const fullSnap = JSON.parse(fullText);
    assert.ok(fullSnap.tests.length >= 600, `Expected >=600 tests, got ${fullSnap.tests.length}`);

    const catResp1 = await fetch(`${baseUrl}/api/sync/state?scope=catalog`, { headers: { Cookie: studentCookie } });
    const catEtag = catResp1.headers.get('etag');
    const catSnap1 = await catResp1.json();
    const initialCatalogVersion = catSnap1.catalogVersion;
    assert.equal(catSnap1.tests.length, fullSnap.tests.length);
    assert.ok(catEtag);

    // 2nd catalog call with ETag -> 304 Not Modified (0 bytes!)
    const catResp304 = await fetch(`${baseUrl}/api/sync/state?scope=catalog`, {
      headers: { Cookie: studentCookie, 'If-None-Match': catEtag }
    });
    assert.equal(catResp304.status, 304);

    // Lightweight live & game state sizes
    const liveResp = await fetch(`${baseUrl}/api/sync/state?scope=live`, { headers: { Cookie: studentCookie } });
    const liveText = await liveResp.text();
    const liveRawBytes = Buffer.byteLength(liveText, 'utf8');
    const liveGzipBytes = zlib.gzipSync(Buffer.from(liveText, 'utf8')).length;
    const liveSnap = JSON.parse(liveText);
    assert.equal(liveSnap.tests, undefined, 'scope=live MUST NOT include 600+ tests');

    const gameResp = await fetch(`${baseUrl}/api/sync/state?scope=game`, { headers: { Cookie: studentCookie } });
    const gameText = await gameResp.text();
    const gameRawBytes = Buffer.byteLength(gameText, 'utf8');
    const gameGzipBytes = zlib.gzipSync(Buffer.from(gameText, 'utf8')).length;
    const gameSnap = JSON.parse(gameText);
    assert.equal(gameSnap.tests, undefined, 'scope=game MUST NOT include 600+ tests');
    assert.ok(gameRawBytes < fullRawBytes * 0.05, `Expected game payload <5% of full payload (${gameRawBytes} vs ${fullRawBytes})`);
    assert.ok(liveRawBytes < fullRawBytes * 0.1, `Expected live payload <10% of full payload (${liveRawBytes} vs ${fullRawBytes})`);

    console.log(
      `[Egress Benchmark 600 Tests] Full: ${(fullRawBytes / 1024).toFixed(1)} KB raw (${(fullGzipBytes / 1024).toFixed(1)} KB gz) -> ` +
      `Live: ${(liveRawBytes / 1024).toFixed(1)} KB raw (${(liveGzipBytes / 1024).toFixed(1)} KB gz) -> ` +
      `Game: ${(gameRawBytes / 1024).toFixed(1)} KB raw (${(gameGzipBytes / 1024).toFixed(1)} KB gz)`
    );

    // Submitting an attempt MUST NOT bump catalogVersion and MUST NOT return 600 tests
    const submitRes = await dispatch(studentCookie, 'UPSERT_ATTEMPT', {
      attempt: {
        id: 'att_test_1',
        testId: 'daily_test_1',
        studentId: 'student_an',
        studentName: 'Nguyễn An',
        answers: { q_0_1: 'A' },
        durationSec: 120
      }
    });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.json.snapshot.catalogVersion, initialCatalogVersion);
    assert.equal(submitRes.json.snapshot.tests, undefined);

    // =========================================================================
    // 2. SPACESHIP ONLINE LIVES & ELIMINATION ANTI-EXPLOIT
    // =========================================================================
    const join1 = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({ pin: '8888', pass: 'ielts' })
    });
    assert.equal(join1.status, 200);
    const join1Json = await join1.json();
    assert.equal(join1Json.snapshot.tests, undefined, '/game/join must return lightweight game scope');

    // Teacher starts match -> lives = 3, eliminated = false
    const startRes = await dispatch(teacherCookie, 'START_GAME', { pin: '8888' });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.json.snapshot.catalogVersion, initialCatalogVersion);
    assert.equal(startRes.json.snapshot.rooms['8888'].liveMatch.student_an.lives, 3);
    assert.equal(startRes.json.snapshot.rooms['8888'].liveMatch.student_an.eliminated, false);

    // Student loses 1 life (lives -> 2), leaves, rejoins, and tries to spoof lives = 3
    await dispatch(studentCookie, 'UPDATE_LIVE_SCORE', {
      pin: '8888',
      username: 'student_an',
      entry: { name: 'Nguyễn An', score: 150, lives: 2, round: 1, progressText: 'Vòng 1/4' }
    });
    await dispatch(studentCookie, 'LEAVE_LOBBY', { pin: '8888', username: 'student_an' });

    const rejoinMid = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({ pin: '8888', pass: 'ielts' })
    });
    assert.equal(rejoinMid.status, 200);
    const rejoinMidJson = await rejoinMid.json();
    assert.equal(rejoinMidJson.myMatchState.lives, 2);
    assert.equal(rejoinMidJson.myMatchState.eliminated, false);

    // Attempting to send lives: 3 MUST remain clamped at 2!
    const healAttempt = await dispatch(studentCookie, 'UPDATE_LIVE_SCORE', {
      pin: '8888',
      username: 'student_an',
      entry: { name: 'Nguyễn An', score: 150, lives: 3, round: 1 }
    });
    assert.equal(healAttempt.json.snapshot.rooms['8888'].liveMatch.student_an.lives, 2);

    // Student loses all remaining lives (lives -> 0, eliminated -> true)
    const elimRes = await dispatch(studentCookie, 'UPDATE_LIVE_SCORE', {
      pin: '8888',
      username: 'student_an',
      entry: { name: 'Nguyễn An', score: 150, lives: 0, round: 1, finished: true, outcome: 'LOST' }
    });
    assert.equal(elimRes.json.snapshot.rooms['8888'].liveMatch.student_an.lives, 0);
    assert.equal(elimRes.json.snapshot.rooms['8888'].liveMatch.student_an.eliminated, true);

    // Student leaves and rejoins trying to revive & score 9999 -> BLOCKED!
    await dispatch(studentCookie, 'LEAVE_LOBBY', { pin: '8888', username: 'student_an' });
    const rejoinElim = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({ pin: '8888', pass: 'ielts' })
    });
    assert.equal(rejoinElim.status, 200);
    const rejoinElimJson = await rejoinElim.json();
    assert.equal(rejoinElimJson.myMatchState.lives, 0);
    assert.equal(rejoinElimJson.myMatchState.eliminated, true);

    const reviveAttempt = await dispatch(studentCookie, 'UPDATE_LIVE_SCORE', {
      pin: '8888',
      username: 'student_an',
      entry: { name: 'Nguyễn An', score: 9999, lives: 3, round: 2, finished: false, outcome: null }
    });
    const lockedEntry = reviveAttempt.json.snapshot.rooms['8888'].liveMatch.student_an;
    assert.equal(lockedEntry.lives, 0);
    assert.equal(lockedEntry.eliminated, true);
    assert.equal(lockedEntry.finished, true);
    assert.equal(lockedEntry.score, 150);

    // Teacher resets lobby & starts fresh match -> lives restored to 3
    await dispatch(teacherCookie, 'RESET_LOBBY', { pin: '8888' });
    const restartRes = await dispatch(teacherCookie, 'START_GAME', { pin: '8888' });
    assert.equal(restartRes.json.snapshot.rooms['8888'].liveMatch.student_an.lives, 3);
    assert.equal(restartRes.json.snapshot.rooms['8888'].liveMatch.student_an.eliminated, false);

    // =========================================================================
    // 3. RAM THRESHOLD = 2048 MB (2 GB)
    // =========================================================================
    const sysStatsResp = await fetch(`${baseUrl}/api/sync/admin/system-stats`, {
      headers: { Cookie: adminCookie }
    });
    assert.equal(sysStatsResp.status, 200);
    const sysStats = await sysStatsResp.json();
    assert.equal(sysStats.system.ramThresholdMb, 2048);

    // =========================================================================
    // 4. THREADED FEEDBACK CHAT + 2-WAY NOTIFICATIONS
    // =========================================================================
    const fbSubmit = await dispatch(studentCookie, 'SUBMIT_ADMIN_FEEDBACK', {
      category: 'feature',
      content: 'Em muốn có chế độ dark mode cho Reading ạ!',
      isPrivate: false
    });
    assert.equal(fbSubmit.status, 200);
    assert.equal(fbSubmit.json.snapshot.catalogVersion, initialCatalogVersion, 'Feedback MUST NOT bump catalogVersion');
    const createdFb = fbSubmit.json.snapshot.adminFeedbacks[0];
    assert.ok(createdFb?.id);
    assert.equal(createdFb.messages.length, 1);
    assert.equal(createdFb.unreadByAdmin, true);

    // Admin sees feedback notification
    const adminLive1 = await (await fetch(`${baseUrl}/api/sync/state?scope=live`, { headers: { Cookie: adminCookie } })).json();
    assert.ok(adminLive1.notifications.some(n => n.type === 'feedback' && n.feedbackId === createdFb.id));

    // Admin replies in thread -> Student receives feedback notification & unreadByAuthor = true
    const adminReply = await dispatch(adminCookie, 'REPLY_ADMIN_FEEDBACK', {
      feedbackId: createdFb.id,
      text: 'Cảm ơn An! Admin đã cập nhật dark mode rồi nhé.'
    });
    assert.equal(adminReply.status, 200);
    assert.equal(adminReply.json.snapshot.catalogVersion, initialCatalogVersion);
    const fbAfterAdmin = adminReply.json.snapshot.adminFeedbacks.find(f => f.id === createdFb.id);
    assert.equal(fbAfterAdmin.messages.length, 2);
    assert.equal(fbAfterAdmin.unreadByAdmin, false);
    assert.equal(fbAfterAdmin.unreadByAuthor, true);

    const stuLive1 = await (await fetch(`${baseUrl}/api/sync/state?scope=live`, { headers: { Cookie: studentCookie } })).json();
    assert.ok(stuLive1.notifications.some(n => n.type === 'feedback' && n.feedbackId === createdFb.id));

    // Student replies back continuously -> 3 messages, unreadByAdmin = true again, Admin notified again
    const stuReply = await dispatch(studentCookie, 'REPLY_ADMIN_FEEDBACK', {
      feedbackId: createdFb.id,
      text: 'Em thấy đẹp lắm rồi ạ, cảm ơn thầy/cô!'
    });
    assert.equal(stuReply.status, 200);
    const fbAfterStu = stuReply.json.snapshot.adminFeedbacks.find(f => f.id === createdFb.id);
    assert.equal(fbAfterStu.messages.length, 3);
    assert.equal(fbAfterStu.unreadByAdmin, true);
    assert.equal(fbAfterStu.unreadByAuthor, false);

    // Mark read by Admin
    const markReadRes = await dispatch(adminCookie, 'MARK_FEEDBACK_READ', { feedbackId: createdFb.id });
    assert.equal(markReadRes.status, 200);
    assert.equal(markReadRes.json.snapshot.adminFeedbacks.find(f => f.id === createdFb.id).unreadByAdmin, false);

    // Verify catalogVersion STILL unchanged after all game + attempt + feedback actions, and catalog still 304!
    const catRespStill304 = await fetch(`${baseUrl}/api/sync/state?scope=catalog`, {
      headers: { Cookie: teacherCookie, 'If-None-Match': (await fetch(`${baseUrl}/api/sync/state?scope=catalog`, { headers: { Cookie: teacherCookie } })).headers.get('etag') }
    });
    assert.equal(catRespStill304.status, 304);

    // Now Teacher adds a test -> catalogVersion MUST increment!
    const addTestRes = await dispatch(teacherCookie, 'UPSERT_TEST', {
      test: { id: 'new_test_601', title: 'New Test 601', visibility: 'public', testMode: 'single_skill' }
    });
    assert.equal(addTestRes.status, 200);
    assert.equal(addTestRes.json.snapshot.catalogVersion, initialCatalogVersion + 1);
  } finally {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('5. Reading highlights strictly stay scoped to exact selected range (no cross-word auto-highlight on passage)', () => {
  const questionOptionA = 'they react more quickly to fear than humans.';
  const questionOptionB = 'they are more influenced by fear than humans.';
  const passageText = 'Hence, they have turned their attention to another primate. When they began their studies, they knew that they would find answers.';

  const optAScope = buildHighlightScopeKey('reading:q:blk1', questionOptionA);
  const optBScope = buildHighlightScopeKey('reading:q:blk1', questionOptionB);
  const passageScope = buildHighlightScopeKey('reading:p0:block-1', passageText);

  const highlights = [
    { id: 1, text: 'they', color: '#fef08a', scopeKey: optAScope, startOffset: 0, endOffset: 4 }
  ];

  // Option A highlights ONLY its own [0, 4)
  const runsA = segmentTextWithHighlights(questionOptionA, highlights, optAScope);
  assert.equal(runsA.filter(r => r.color).length, 1);
  assert.equal(runsA[0].text, 'they');
  assert.equal(runsA[0].color, '#fef08a');

  // Option B has ZERO highlights
  const runsB = segmentTextWithHighlights(questionOptionB, highlights, optBScope);
  assert.equal(runsB.filter(r => r.color).length, 0);

  // Reading Passage (containing 4x "they") has ZERO highlights!
  const runsP = segmentTextWithHighlights(passageText, highlights, passageScope);
  assert.equal(runsP.filter(r => r.color).length, 0);
});
