import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createProductionServer } from '../server.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function createSeededState() {
  return {
    version: 50,
    catalogVersion: 5,
    liveVersion: 12,
    gameVersion: 3,
    seeded: true,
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
      teacher_proctor: {
        username: 'teacher_proctor',
        name: 'Ms. Như',
        role: 'teacher',
        tokenVersion: 1,
        passwordHash: makeScryptHash('TeacherPass!2026')
      },
      student_mock: {
        username: 'student_mock',
        name: 'Nguyễn Minh Khôi',
        role: 'student',
        tokenVersion: 1,
        purchasedTestIds: ['test_mock_300k', 'test_real_100k', 'test_mock_300k_force'],
        passwordHash: makeScryptHash('StudentPass!2026')
      },
      student_daily: {
        username: 'student_daily',
        name: 'Trần Gia Hân',
        role: 'student',
        tokenVersion: 1,
        purchasedTestIds: ['test_real_100k'],
        passwordHash: makeScryptHash('DailyPass!2026')
      }
    },
    tests: [
      {
        id: 'test_mock_300k',
        title: 'Mock Test Định Kỳ T12 (300k)',
        testMode: 'full_exam',
        examCategory: 'periodic_mock',
        priceVnd: 300000,
        maxAttempts: 1,
        antiCheatEnabled: true,
        maxViolations: 3,
        visibility: 'public',
        sectionOrder: ['listening', 'reading', 'writing', 'speaking'],
        sectionDurations: { listening: 30, reading: 60, writing: 60, speaking: 14 },
        reading: {
          passages: [{ id: 'p1', title: 'Passage 1', passageText: 'Sample text' }],
          questions: [{ id: 'rq1', type: 'tfng', passageIdx: 0, text: 'Q1', correctAnswer: 'TRUE' }]
        },
        listening: { tracks: [], questions: [] },
        writing: { task1: { prompt: 'T1' }, task2: { prompt: 'T2' } }
      },
      {
        id: 'test_mock_300k_force',
        title: 'Mock Test Force Submit (300k)',
        testMode: 'full_exam',
        examCategory: 'periodic_mock',
        priceVnd: 300000,
        maxAttempts: 1,
        antiCheatEnabled: true,
        maxViolations: 2,
        visibility: 'public',
        sectionOrder: ['reading'],
        sectionDurations: { listening: 1, reading: 1, writing: 1, speaking: 1 },
        reading: {
          passages: [{ id: 'p1', title: 'Passage 1', passageText: 'Sample text' }],
          questions: [{ id: 'rq_fs_1', type: 'tfng', passageIdx: 0, text: 'Q1', correctAnswer: 'FALSE' }]
        },
        listening: { tracks: [], questions: [] },
        writing: { task1: { prompt: 'T1' }, task2: { prompt: 'T2' } }
      },
      {
        id: 'test_real_100k',
        title: 'Đề Thực Chiến 100k',
        testMode: 'full_exam',
        examCategory: 'real_exam',
        priceVnd: 100000,
        maxAttempts: 1,
        antiCheatEnabled: true,
        visibility: 'public',
        sectionOrder: ['reading'],
        sectionDurations: { listening: 30, reading: 60, writing: 60, speaking: 14 },
        reading: {
          passages: [{ id: 'p1', title: 'Passage 1', passageText: 'Sample text' }],
          questions: [{ id: 'rq100', type: 'tfng', passageIdx: 0, text: 'Q1', correctAnswer: 'TRUE' }]
        },
        listening: { tracks: [], questions: [] },
        writing: { task1: { prompt: 'T1' }, task2: { prompt: 'T2' } }
      },
      {
        id: 'test_daily_reading',
        title: 'Daily Reading Practice',
        testMode: 'single_skill',
        focusSkill: 'reading',
        examCategory: 'daily_zone',
        priceVnd: 0,
        maxAttempts: 0,
        antiCheatEnabled: true,
        visibility: 'public',
        sectionOrder: ['reading'],
        sectionDurations: { reading: 15 },
        reading: {
          passages: [{ id: 'p1', title: 'Passage 1', passageText: 'Sample text' }],
          questions: [{ id: 'rq_d1', type: 'tfng', passageIdx: 0, text: 'Q1', correctAnswer: 'TRUE' }]
        }
      }
    ],
    attempts: []
  };
}

async function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-wave4-proctor-'));
  const tmpStateFile = path.join(tmpDir, 'sync-state.json');
  fs.writeFileSync(tmpStateFile, JSON.stringify(createSeededState()), 'utf8');

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: tmpStateFile
  });
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const loginAs = async (username, password, existingCookie = '') => {
    const resp = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(existingCookie ? { Cookie: existingCookie } : {})
      },
      body: JSON.stringify({ username, password })
    });
    const data = await resp.json().catch(() => ({}));
    const setCookie = resp.headers.get('set-cookie') || '';
    const cookie = setCookie ? setCookie.split(';')[0] : '';
    return { status: resp.status, data, cookie };
  };

  const cleanup = async () => {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return { baseUrl, tmpStateFile, loginAs, cleanup };
}

test('1. Mock Test 300k: F5 safe on Device 1, Device 2 blocked, Teacher Reset Device hands over cleanly with preserved violations & draft, client cannot erase server logs', async () => {
  const { baseUrl, tmpStateFile, loginAs, cleanup } = await startTestServer();
  try {
    const teacherLogin = await loginAs('teacher_proctor', 'TeacherPass!2026');
    assert.equal(teacherLogin.status, 200);
    const teacherCookie = teacherLogin.cookie;

    const dev1 = await loginAs('student_mock', 'StudentPass!2026');
    assert.equal(dev1.status, 200);
    const dev1Cookie = dev1.cookie;

    // Start Mock Test 300k on Device 1
    const startRes = await fetch(`${baseUrl}/api/sync/exam/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
      body: JSON.stringify({ testId: 'test_mock_300k', currentSkill: 'reading' })
    });
    assert.equal(startRes.status, 200);
    const startJson = await startRes.json();
    assert.equal(startJson.ok, true);
    assert.equal(startJson.session.enableLiveMonitor, true);
    assert.equal(startJson.session.maxViolations, 3);
    const sessionId = startJson.session.examSessionId;
    assert.ok(sessionId);

    // Simulate F5 on Device 1 (same cookie/sid) -> MUST pass and resume same examSessionId
    const f5SessionRes = await fetch(`${baseUrl}/api/sync/auth/session`, {
      headers: { Cookie: dev1Cookie }
    });
    assert.equal(f5SessionRes.status, 200);
    const f5SessionJson = await f5SessionRes.json();
    assert.equal(f5SessionJson.authenticated, true);
    assert.equal(f5SessionJson.activeExamSession?.examSessionId, sessionId);

    const f5ResumeRes = await fetch(`${baseUrl}/api/sync/exam/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
      body: JSON.stringify({ testId: 'test_mock_300k' })
    });
    assert.equal(f5ResumeRes.status, 200);
    const f5ResumeJson = await f5ResumeRes.json();
    assert.equal(f5ResumeJson.resumed, true);
    assert.equal(f5ResumeJson.session.examSessionId, sessionId);

    // Device 2 tries to login while Mock Test 300k is active on Device 1 -> MUST be blocked 403 EXAM_IN_PROGRESS_ON_OTHER_DEVICE
    const dev2Blocked = await loginAs('student_mock', 'StudentPass!2026');
    assert.equal(dev2Blocked.status, 403);
    assert.equal(dev2Blocked.data.code, 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE');

    // Record 4 violations (exceeding maxViolations: 3) via append-only server endpoint
    for (let i = 1; i <= 4; i++) {
      const vRes = await fetch(`${baseUrl}/api/sync/exam/session/violation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
        body: JSON.stringify({
          examSessionId: sessionId,
          testId: 'test_mock_300k',
          event: `Chuyển tab lần ${i}`,
          category: 'focus',
          severity: 'high',
          skill: 'reading',
          countTabSwitch: true
        })
      });
      assert.equal(vRes.status, 200);
      const vJson = await vRes.json();
      assert.equal(vJson.tabSwitchCount, i);
      if (i >= 3) assert.equal(vJson.exceededThreshold, true);
    }

    // HARD RULE CHECK: Exceeding maxViolations MUST NEVER auto-suspend the student!
    const stateCheckRes = await fetch(`${baseUrl}/api/sync/auth/session`, {
      headers: { Cookie: dev1Cookie }
    });
    assert.equal(stateCheckRes.status, 200);
    const stateCheckJson = await stateCheckRes.json();
    assert.equal(stateCheckJson.user.suspended, false);

    // Flush any debounced loginDay write from earlier loginAs calls before asserting ZERO disk writes on RAM heartbeat
    await new Promise(r => setTimeout(r, 400));
    const statBefore = fs.statSync(tmpStateFile);
    const liveBeforeRes = await fetch(`${baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: teacherCookie }
    });
    const liveBefore = await liveBeforeRes.json();

    // Device 1 sends RAM heartbeat with draftSnapshot
    const hbRes = await fetch(`${baseUrl}/api/sync/exam/session/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
      body: JSON.stringify({
        examSessionId: sessionId,
        testId: 'test_mock_300k',
        currentSkill: 'reading',
        remainingSeconds: 3200,
        draftSnapshot: {
          answers: { rq1: 'TRUE' },
          skill: 'reading',
          timeRemaining: 3200
        }
      })
    });
    assert.equal(hbRes.status, 200);
    const hbJson = await hbRes.json();
    assert.equal(hbJson.monitored, true);

    await new Promise(r => setTimeout(r, 400));
    const statAfter = fs.statSync(tmpStateFile);
    const liveAfterRes = await fetch(`${baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: teacherCookie }
    });
    const liveAfter = await liveAfterRes.json();
    assert.equal(statAfter.mtimeMs, statBefore.mtimeMs, 'Heartbeat must NOT write to disk state JSON');
    assert.equal(liveAfter.liveVersion, liveBefore.liveVersion, 'Heartbeat must NOT bump liveVersion');

    // Teacher adds +10 minutes and verifies deadline/extraSeconds updated
    const addTimeRes = await fetch(`${baseUrl}/api/sync/proctor/add-time`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ examSessionId: sessionId, minutes: 10 })
    });
    assert.equal(addTimeRes.status, 200);
    const addTimeJson = await addTimeRes.json();
    assert.equal(addTimeJson.extraSeconds, 600);

    // Teacher clicks "Đổi máy / Reset phiên"
    const resetRes = await fetch(`${baseUrl}/api/sync/proctor/reset-device`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ examSessionId: sessionId })
    });
    assert.equal(resetRes.status, 200);
    const resetJson = await resetRes.json();
    assert.equal(resetJson.awaitingDeviceRebind, true);

    // Now Device 2 logs in -> MUST SUCCEED and receive preserved deadline, extraSeconds, violations & RAM draft!
    const dev2 = await loginAs('student_mock', 'StudentPass!2026');
    assert.equal(dev2.status, 200);
    assert.equal(dev2.data.activeExamSession?.examSessionId, sessionId);
    assert.equal(dev2.data.activeExamSession?.extraSeconds, 600);
    assert.equal(dev2.data.activeExamSession?.tabSwitchCount, 4);
    assert.equal(dev2.data.activeExamSession?.draftSnapshot?.answers?.rq1, 'TRUE');
    const dev2Cookie = dev2.cookie;

    // Device 1 is now unbound -> trying to submit from Device 1 MUST fail 403 EXAM_IN_PROGRESS_ON_OTHER_DEVICE
    const dev1TamperSubmit = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: 'att_dev1_blocked',
            testId: 'test_mock_300k',
            testTitle: 'Mock Test Định Kỳ T12 (300k)',
            answers: { rq1: 'TRUE' },
            antiCheatLogs: [],
            tabSwitchCount: 0
          }
        }
      })
    });
    assert.equal(dev1TamperSubmit.status, 403);
    const dev1TamperJson = await dev1TamperSubmit.json();
    assert.equal(dev1TamperJson.code, 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE');

    // Device 2 submits while maliciously trying to erase antiCheatLogs: [] and tabSwitchCount: 0 (and omitting examSessionId!)
    const submitRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev2Cookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: 'att_dev2_tampered_logs',
            testId: 'test_mock_300k',
            testTitle: 'Mock Test Định Kỳ T12 (300k)',
            answers: { rq1: 'TRUE' },
            antiCheatLogs: [],
            tabSwitchCount: 0,
            durationSeconds: 120
          }
        }
      })
    });
    assert.equal(submitRes.status, 200);

    // Verify server persisted ALL 4 append-only violations, tabSwitchCount === 4, threshold flag, and serverDurationSeconds!
    const teacherSnapRes = await fetch(`${baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: teacherCookie }
    });
    const teacherSnap = await teacherSnapRes.json();
    const savedAtt = (teacherSnap.attempts || []).find(a => a.id === 'att_dev2_tampered_logs');
    assert.ok(savedAtt, 'Submitted attempt must be saved');
    assert.equal(savedAtt.tabSwitchCount, 4);
    assert.equal(savedAtt.antiCheatLogs.length, 4);
    assert.equal(savedAtt.violationThresholdExceeded, true);
    assert.ok(savedAtt.serverDurationSeconds >= 1);
    assert.equal(savedAtt.lateSubmitSeconds, 0);
    assert.equal(savedAtt.scores?.reading?.raw, 1);

    // After submission, device lock is automatically released -> another device can log in normally
    const postSubmitLogin = await loginAs('student_mock', 'StudentPass!2026');
    assert.equal(postSubmitLogin.status, 200);
  } finally {
    await cleanup();
  }
});

test('2. Non-300k (100k Real Exam & Daily Zone) and idle users: multi-device login works unchanged and NEVER appears in Live Exam Monitor', async () => {
  const { baseUrl, loginAs, cleanup } = await startTestServer();
  try {
    const teacherCookie = (await loginAs('teacher_proctor', 'TeacherPass!2026')).cookie;

    // Two devices log in concurrently while idle -> both 200 OK
    const d1 = await loginAs('student_daily', 'DailyPass!2026');
    const d2 = await loginAs('student_daily', 'DailyPass!2026');
    assert.equal(d1.status, 200);
    assert.equal(d2.status, 200);

    // Start 100k exam on Device 1 -> enableLiveMonitor MUST be false
    const start100k = await fetch(`${baseUrl}/api/sync/exam/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: d1.cookie },
      body: JSON.stringify({ testId: 'test_real_100k' })
    });
    assert.equal(start100k.status, 200);
    const start100kJson = await start100k.json();
    assert.equal(start100kJson.session.enableLiveMonitor, false);

    // Device 3 logs in while student is taking 100k exam -> MUST NOT be blocked!
    const d3 = await loginAs('student_daily', 'DailyPass!2026');
    assert.equal(d3.status, 200);

    // Device 1's original session is STILL valid (not kicked!)
    const d1Check = await fetch(`${baseUrl}/api/sync/auth/session`, {
      headers: { Cookie: d1.cookie }
    });
    const d1CheckJson = await d1Check.json();
    assert.equal(d1CheckJson.authenticated, true);

    // Heartbeat for 100k exam is ignored for monitor
    const hb100k = await fetch(`${baseUrl}/api/sync/exam/session/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: d1.cookie },
      body: JSON.stringify({
        examSessionId: start100kJson.session.examSessionId,
        testId: 'test_real_100k',
        currentSkill: 'reading',
        remainingSeconds: 3000
      })
    });
    const hb100kJson = await hb100k.json();
    assert.equal(hb100kJson.monitored, false);

    // Start Daily Reading exam -> enableLiveMonitor MUST be false
    const startDaily = await fetch(`${baseUrl}/api/sync/exam/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: d2.cookie },
      body: JSON.stringify({ testId: 'test_daily_reading' })
    });
    const startDailyJson = await startDaily.json();
    assert.equal(startDailyJson.session.enableLiveMonitor, false);

    // Live Exam Monitor MUST be empty (ignores 100k and Daily Zone!)
    const liveRes = await fetch(`${baseUrl}/api/sync/proctor/live-sessions`, {
      headers: { Cookie: teacherCookie }
    });
    assert.equal(liveRes.status, 200);
    const liveJson = await liveRes.json();
    assert.equal(liveJson.sessions.length, 0);
  } finally {
    await cleanup();
  }
});

test('3. Role enforcement (403 for students), manual Suspend/Unsuspend/Force-Logout, and Teacher Force-Submit from RAM draft', async () => {
  const { baseUrl, loginAs, cleanup } = await startTestServer();
  try {
    const teacherCookie = (await loginAs('teacher_proctor', 'TeacherPass!2026')).cookie;
    const studentLogin = await loginAs('student_mock', 'StudentPass!2026');
    const studentCookie = studentLogin.cookie;

    // Student starts Mock Test 300k Force-Submit test
    const startRes = await fetch(`${baseUrl}/api/sync/exam/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({ testId: 'test_mock_300k_force' })
    });
    const startJson = await startRes.json();
    const sessionId = startJson.session.examSessionId;

    // Send 1 violation + 1 heartbeat with draft answer
    await fetch(`${baseUrl}/api/sync/exam/session/violation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        examSessionId: sessionId,
        testId: 'test_mock_300k_force',
        event: 'Thoát toàn màn hình',
        category: 'fullscreen',
        severity: 'high',
        countTabSwitch: true
      })
    });
    await fetch(`${baseUrl}/api/sync/exam/session/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        examSessionId: sessionId,
        testId: 'test_mock_300k_force',
        currentSkill: 'reading',
        remainingSeconds: 45,
        draftSnapshot: { answers: { rq_fs_1: 'FALSE' }, skill: 'reading', timeRemaining: 45 }
      })
    });

    // Student MUST receive 403 on ALL proctor & account-lock actions!
    const forbiddenCalls = [
      fetch(`${baseUrl}/api/sync/proctor/live-sessions`, { headers: { Cookie: studentCookie } }),
      fetch(`${baseUrl}/api/sync/proctor/warn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ examSessionId: sessionId, message: 'hack' })
      }),
      fetch(`${baseUrl}/api/sync/proctor/add-time`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ examSessionId: sessionId, minutes: 30 })
      }),
      fetch(`${baseUrl}/api/sync/proctor/reset-device`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ examSessionId: sessionId })
      }),
      fetch(`${baseUrl}/api/sync/proctor/force-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ examSessionId: sessionId, useRamDraftIfOffline: true })
      }),
      fetch(`${baseUrl}/api/sync/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({
          type: 'SET_USER_SUSPENDED',
          payload: { username: 'student_daily', suspended: true, reason: 'hack' }
        })
      }),
      fetch(`${baseUrl}/api/sync/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({
          type: 'FORCE_LOGOUT_USER',
          payload: { username: 'student_daily' }
        })
      })
    ];
    const forbiddenResults = await Promise.all(forbiddenCalls);
    for (const r of forbiddenResults) {
      assert.equal(r.status, 403, `Expected 403 for student calling ${r.url}`);
    }

    // Teacher sees ONLY the Mock Test 300k session on Live Monitor
    const liveRes = await fetch(`${baseUrl}/api/sync/proctor/live-sessions`, {
      headers: { Cookie: teacherCookie }
    });
    const liveJson = await liveRes.json();
    assert.equal(liveJson.sessions.length, 1);
    assert.equal(liveJson.sessions[0].examSessionId, sessionId);
    assert.equal(liveJson.sessions[0].draftAnsweredCount, 1);

    // Teacher sends warning + forces submit from RAM draft (student has no SSE connected)
    const warnRes = await fetch(`${baseUrl}/api/sync/proctor/warn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ examSessionId: sessionId, message: 'Giữ toàn màn hình ngay!' })
    });
    assert.equal(warnRes.status, 200);

    const forceRes = await fetch(`${baseUrl}/api/sync/proctor/force-submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ examSessionId: sessionId, useRamDraftIfOffline: true })
    });
    assert.equal(forceRes.status, 200);
    const forceJson = await forceRes.json();
    assert.equal(forceJson.mode, 'server_draft_submitted');
    assert.equal(forceJson.forcedSubmitByTeacher, true);

    // Verify forced attempt saved with RAM draft answers (scored 1/1) + server violation
    const snapAfterForce = await (await fetch(`${baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: teacherCookie }
    })).json();
    const forcedAtt = (snapAfterForce.attempts || []).find(a => a.id === forceJson.attemptId);
    assert.ok(forcedAtt);
    assert.equal(forcedAtt.forcedSubmitByTeacher, true);
    assert.equal(forcedAtt.scores?.reading?.raw, 1);
    assert.equal(forcedAtt.tabSwitchCount, 1);

    // Session disappears from Live Exam Monitor
    const liveAfterForce = await (await fetch(`${baseUrl}/api/sync/proctor/live-sessions`, {
      headers: { Cookie: teacherCookie }
    })).json();
    assert.equal(liveAfterForce.sessions.length, 0);

    // Teacher manually suspends student_daily with reason -> blocks both existing cookie & new login
    const dailyLogin1 = await loginAs('student_daily', 'DailyPass!2026');
    assert.equal(dailyLogin1.status, 200);

    const suspRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'SET_USER_SUSPENDED',
        payload: { username: 'student_daily', suspended: true, reason: 'Chia sẻ tài khoản' }
      })
    });
    assert.equal(suspRes.status, 200);

    const blockedLogin = await loginAs('student_daily', 'DailyPass!2026');
    assert.equal(blockedLogin.status, 403);
    assert.equal(blockedLogin.data.code, 'ACCOUNT_SUSPENDED');
    assert.match(blockedLogin.data.error, /Chia sẻ tài khoản/);

    // Old cookie is immediately invalidated too (tokenVersion bumped + suspended)
    const oldCookieRes = await fetch(`${baseUrl}/api/sync/auth/session`, {
      headers: { Cookie: dailyLogin1.cookie }
    });
    const oldCookieJson = await oldCookieRes.json();
    assert.equal(oldCookieJson.authenticated, false);

    // Teacher manually unsuspends -> student logs in cleanly again
    const unsuspRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'SET_USER_SUSPENDED',
        payload: { username: 'student_daily', suspended: false, reason: '' }
      })
    });
    assert.equal(unsuspRes.status, 200);

    const relogin = await loginAs('student_daily', 'DailyPass!2026');
    assert.equal(relogin.status, 200);

    // Teacher runs FORCE_LOGOUT_USER -> invalidates relogin cookie immediately
    const forceLogoutRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'FORCE_LOGOUT_USER',
        payload: { username: 'student_daily' }
      })
    });
    assert.equal(forceLogoutRes.status, 200);

    const afterForceLogout = await (await fetch(`${baseUrl}/api/sync/auth/session`, {
      headers: { Cookie: relogin.cookie }
    })).json();
    assert.equal(afterForceLogout.authenticated, false);
  } finally {
    await cleanup();
  }
});
