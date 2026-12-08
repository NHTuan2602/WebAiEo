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

function buildSeededState() {
  return {
    version: 80,
    catalogVersion: 4,
    liveVersion: 15,
    gameVersion: 5,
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
      teacher_wave5: {
        username: 'teacher_wave5',
        name: 'Ms. Như',
        role: 'teacher',
        tokenVersion: 1,
        passwordHash: makeScryptHash('TeacherPass!2026')
      },
      student_w5: {
        username: 'student_w5',
        name: 'Lê Hoàng Nam',
        role: 'student',
        tokenVersion: 1,
        purchasedTestIds: ['test_mock_w5_300k'],
        passwordHash: makeScryptHash('StudentPass!2026')
      }
    },
    tests: [
      {
        id: 'test_daily_writing_w5',
        title: 'Daily Writing Task 2 — Forensic Test',
        testMode: 'single_skill',
        focusSkill: 'writing',
        examCategory: 'daily_zone',
        writingTaskScope: 'task2',
        priceVnd: 0,
        maxAttempts: 0,
        antiCheatEnabled: true,
        visibility: 'public',
        sectionOrder: ['writing'],
        sectionDurations: { writing: 40 },
        writing: {
          task1: { prompt: '' },
          task2: { prompt: 'Some people believe technology isolates people. Discuss both views.' }
        }
      },
      {
        id: 'test_mock_w5_300k',
        title: 'Mock Test Định Kỳ Restart Resilience (300k)',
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
          passages: [{ id: 'p1', title: 'P1', passageText: 'Sample passage' }],
          questions: [{ id: 'rq_w5', type: 'tfng', passageIdx: 0, text: 'Q1', correctAnswer: 'TRUE' }]
        },
        listening: { tracks: [], questions: [] },
        writing: { task1: { prompt: 'T1' }, task2: { prompt: 'T2' } }
      }
    ],
    rooms: {
      '777777': {
        pin: '777777',
        status: 'PLAYING',
        matchId: 'match_777777_w5',
        startedAt: Date.now() - 5000,
        lobbyPlayers: {
          student_w5: { username: 'student_w5', name: 'Lê Hoàng Nam', ready: true }
        },
        liveMatch: {},
        players: {},
        questionSolves: {}
      }
    },
    attempts: []
  };
}

async function bootServer(tmpStateFile) {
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

  const close = async () => {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
  };

  return { baseUrl, loginAs, close };
}

test('1. Writing Forensics: snapshots written only to /forensics/<attemptId>.json, stripped from sync-state.json, RBAC 403 for student & 200 for teacher, cleaned on delete', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-wave5-forensic-'));
  const tmpStateFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  fs.writeFileSync(tmpStateFile, JSON.stringify(buildSeededState()), 'utf8');
  const srv = await bootServer(tmpStateFile);

  try {
    const teacherCookie = (await srv.loginAs('teacher_wave5', 'TeacherPass!2026')).cookie;
    const studentCookie = (await srv.loginAs('student_w5', 'StudentPass!2026')).cookie;

    const attemptId = 'att_w5_writing_playback_01';
    const essayFinal = Array.from({ length: 140 }, (_, i) => `word${i}`).join(' ');
    const snapToken = 'UNIQUE_SNAPSHOT_MILESTONE_TOKEN_987654';

    const submitRes = await fetch(`${srv.baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: attemptId,
            testId: 'test_daily_writing_w5',
            testTitle: 'Daily Writing Task 2 — Forensic Test',
            testMode: 'single_skill',
            focusSkill: 'writing',
            answers: { w2: essayFinal },
            durationSeconds: 300,
            writingForensic: {
              summary: {
                totalKeystrokes: 850,
                backspaceCount: 102,
                burstInsertCount: 2,
                activeDurationSec: 240
              },
              snapshots: [
                { tSec: 0, task1Text: '', task2Text: `Intro ${snapToken}`, wordCount: 2 },
                { tSec: 30, task1Text: '', task2Text: `Intro ${snapToken} body paragraph one`, wordCount: 5 },
                { tSec: 60, task1Text: '', task2Text: essayFinal, wordCount: 140 }
              ]
            }
          }
        }
      })
    });
    assert.equal(submitRes.status, 200);

    // 1a. Separate forensic playback file MUST exist in <persistDir>/forensics/<attemptId>.json
    const forensicFilePath = path.join(tmpDir, 'forensics', `${attemptId}.json`);
    assert.equal(fs.existsSync(forensicFilePath), true, 'Forensic playback file must be written separately');
    const savedForensicDisk = JSON.parse(fs.readFileSync(forensicFilePath, 'utf8'));
    assert.equal(savedForensicDisk.snapshots.length, 3);
    assert.match(savedForensicDisk.snapshots[0].task2Text, /UNIQUE_SNAPSHOT_MILESTONE_TOKEN_987654/);

    // 1b. Main lexiprep-sync-state.json MUST NOT contain raw snapshot text or writingForensic array
    const mainStateRaw = fs.readFileSync(tmpStateFile, 'utf8');
    assert.equal(mainStateRaw.includes(snapToken), false, 'Snapshots MUST NOT bloat main sync-state.json');
    const mainStateJson = JSON.parse(mainStateRaw);
    const savedAtt = mainStateJson.attempts.find(a => a.id === attemptId);
    assert.ok(savedAtt);
    assert.equal(savedAtt.writingForensic, undefined);
    assert.equal(savedAtt.forensicSummary?.hasPlayback, true);
    assert.equal(savedAtt.forensicSummary?.totalKeystrokes, 850);
    assert.equal(savedAtt.forensicSummary?.backspaceRatio, 12);
    assert.equal(savedAtt.forensicSummary?.burstInsertCount, 2);
    assert.equal(savedAtt.forensicSummary?.riskLevel, 'suspect');

    // 1c. /api/sync/state MUST NOT ship snapshots
    const liveStateRes = await fetch(`${srv.baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: teacherCookie }
    });
    const liveStateRaw = await liveStateRes.text();
    assert.equal(liveStateRaw.includes(snapToken), false);

    // 1d. Student calling /writing-playback MUST get 403
    const studentPlaybackRes = await fetch(
      `${srv.baseUrl}/api/sync/attempts/${encodeURIComponent(attemptId)}/writing-playback`,
      { headers: { Cookie: studentCookie } }
    );
    assert.equal(studentPlaybackRes.status, 403);

    // 1e. Path traversal attempt MUST be blocked (400) even for teacher
    const traversalRes = await fetch(
      `${srv.baseUrl}/api/sync/attempts/${encodeURIComponent('..%2Flexiprep-sync-state')}/writing-playback`,
      { headers: { Cookie: teacherCookie } }
    );
    assert.equal(traversalRes.status, 400);

    // 1f. Teacher calling /writing-playback gets 200 with full snapshots
    const teacherPlaybackRes = await fetch(
      `${srv.baseUrl}/api/sync/attempts/${encodeURIComponent(attemptId)}/writing-playback`,
      { headers: { Cookie: teacherCookie } }
    );
    assert.equal(teacherPlaybackRes.status, 200);
    const playbackJson = await teacherPlaybackRes.json();
    assert.equal(playbackJson.ok, true);
    assert.equal(playbackJson.snapshots.length, 3);
    assert.equal(playbackJson.snapshots[2].wordCount, 140);

    // 1g. Deleting the attempt cleans up /forensics/<attemptId>.json
    const delRes = await fetch(`${srv.baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'DELETE_ATTEMPT',
        payload: { attemptId }
      })
    });
    assert.equal(delRes.status, 200);
    assert.equal(fs.existsSync(forensicFilePath), false, 'Deleting attempt must clean up forensic file');
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('2. Game Arena UPDATE_LIVE_SCORE: blocks over-cap score jumps & sub-350ms speed spam while keeping fast legitimate solves intact', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-wave5-game-'));
  const tmpStateFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  fs.writeFileSync(tmpStateFile, JSON.stringify(buildSeededState()), 'utf8');
  const srv = await bootServer(tmpStateFile);

  try {
    const studentCookie = (await srv.loginAs('student_w5', 'StudentPass!2026')).cookie;
    const sendLive = async (entry, solveEvent = null) => {
      const resp = await fetch(`${srv.baseUrl}/api/sync/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({
          type: 'UPDATE_LIVE_SCORE',
          payload: {
            pin: '777777',
            username: 'student_w5',
            entry,
            ...(solveEvent ? { solveEvent } : {})
          }
        })
      });
      assert.equal(resp.status, 200);
      const data = await resp.json();
      return data.snapshot?.rooms?.['777777']?.liveMatch?.student_w5;
    };

    // Legit Solve #1 (Round 1, +180 base + 60 firstBonus = 240)
    const m1 = await sendLive(
      { name: 'Lê Hoàng Nam', round: 1, wordIdx: 1, streak: 1, lives: 3, clientBaseScore: 180, score: 180 },
      { questionKey: '1:apple', word: 'apple', reactionMs: 950 }
    );
    assert.equal(m1.clientBaseScore, 180);
    assert.equal(m1.score, 240);
    assert.equal(m1.antiCheatFlags, 0);

    // Wait 420ms -> Legit fast Solve #2 (Round 1 combo 1, +200 base -> total base 380 + 120 firstBonus = 500)
    await new Promise(r => setTimeout(r, 420));
    const m2 = await sendLive(
      { name: 'Lê Hoàng Nam', round: 1, wordIdx: 2, streak: 2, lives: 3, clientBaseScore: 380, score: 440 },
      { questionKey: '1:banana', word: 'banana', reactionMs: 420 }
    );
    assert.equal(m2.clientBaseScore, 380);
    assert.equal(m2.score, 500);
    assert.equal(m2.antiCheatFlags, 0);

    // Immediate (<350ms) speed spam Solve #3 -> MUST be ignored, score stays 500!
    const mSpam = await sendLive(
      { name: 'Lê Hoàng Nam', round: 1, wordIdx: 3, streak: 3, lives: 3, clientBaseScore: 570, score: 690 },
      { questionKey: '1:cherry', word: 'cherry', reactionMs: 300 }
    );
    assert.equal(mSpam.clientBaseScore, 380, 'Sub-350ms spam must NOT increase clientBaseScore');
    assert.equal(mSpam.score, 500, 'Sub-350ms spam must NOT increase score or grant firstBonus');
    assert.equal(mSpam.antiCheatFlags, 1);

    // Wait 420ms -> Over-ceiling delta cheat (+9000 on Round 1!) -> MUST be ignored, score stays 500!
    await new Promise(r => setTimeout(r, 420));
    const mCheatCap = await sendLive(
      { name: 'Lê Hoàng Nam', round: 1, wordIdx: 4, streak: 3, lives: 3, clientBaseScore: 9380, score: 9500 },
      { questionKey: '1:dragon', word: 'dragon', reactionMs: 800 }
    );
    assert.equal(mCheatCap.clientBaseScore, 380, 'Over-ceiling delta must NOT be accepted');
    assert.equal(mCheatCap.score, 500, 'Score must remain at previous valid value');
    assert.equal(mCheatCap.antiCheatFlags, 2);

    // Wait 420ms -> Subsequent legitimate solve STILL works cleanly (no room crash)
    await new Promise(r => setTimeout(r, 420));
    const mValidAfter = await sendLive(
      { name: 'Lê Hoàng Nam', round: 1, wordIdx: 5, streak: 3, lives: 3, clientBaseScore: 590, score: 710 },
      { questionKey: '1:eagle', word: 'eagle', reactionMs: 700 }
    );
    assert.equal(mValidAfter.clientBaseScore, 590);
    assert.equal(mValidAfter.score, 770); // 590 base + 180 (3 * 60 firstBonus)
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('3. Mock Test 300k Active Session Sidecar: survives server restart with extraSeconds & violations intact, while heartbeats NEVER write sidecar', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-wave5-restart-'));
  const tmpStateFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  const sidecarFile = path.join(tmpDir, 'active-exam-sessions.json');
  fs.writeFileSync(tmpStateFile, JSON.stringify(buildSeededState()), 'utf8');

  // --- Boot Server #1 ---
  const srv1 = await bootServer(tmpStateFile);
  let dev1Cookie = '';
  let sessionId = '';
  let expectedDeadlineMs = 0;

  try {
    const teacherCookie = (await srv1.loginAs('teacher_wave5', 'TeacherPass!2026')).cookie;
    const dev1 = await srv1.loginAs('student_w5', 'StudentPass!2026');
    assert.equal(dev1.status, 200);
    dev1Cookie = dev1.cookie;

    // Start Mock Test 300k
    const startRes = await fetch(`${srv1.baseUrl}/api/sync/exam/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
      body: JSON.stringify({ testId: 'test_mock_w5_300k', currentSkill: 'reading' })
    });
    const startJson = await startRes.json();
    assert.equal(startJson.ok, true);
    sessionId = startJson.session.examSessionId;
    assert.equal(fs.existsSync(sidecarFile), true, 'Sidecar active-exam-sessions.json must be created');

    // Record 2 violations
    for (let i = 1; i <= 2; i++) {
      const vRes = await fetch(`${srv1.baseUrl}/api/sync/exam/session/violation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
        body: JSON.stringify({
          examSessionId: sessionId,
          testId: 'test_mock_w5_300k',
          event: `Out-tab before restart #${i}`,
          category: 'focus',
          severity: 'high',
          countTabSwitch: true
        })
      });
      assert.equal(vRes.status, 200);
    }

    // Teacher adds +10 minutes (600s)
    const addRes = await fetch(`${srv1.baseUrl}/api/sync/proctor/add-time`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ examSessionId: sessionId, minutes: 10 })
    });
    const addJson = await addRes.json();
    assert.equal(addJson.ok, true);
    assert.equal(addJson.extraSeconds, 600);
    expectedDeadlineMs = addJson.serverDeadlineMs;

    // Heartbeat MUST NOT write to sidecarFile OR main state file
    await new Promise(r => setTimeout(r, 300));
    const sidecarMtimeBefore = fs.statSync(sidecarFile).mtimeMs;
    const stateMtimeBefore = fs.statSync(tmpStateFile).mtimeMs;
    const hbRes = await fetch(`${srv1.baseUrl}/api/sync/exam/session/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
      body: JSON.stringify({
        examSessionId: sessionId,
        testId: 'test_mock_w5_300k',
        currentSkill: 'reading',
        remainingSeconds: 4000,
        draftSnapshot: { answers: { rq_w5: 'TRUE' }, skill: 'reading', timeRemaining: 4000 }
      })
    });
    assert.equal(hbRes.status, 200);
    await new Promise(r => setTimeout(r, 300));
    assert.equal(fs.statSync(sidecarFile).mtimeMs, sidecarMtimeBefore, 'Heartbeat MUST NOT rewrite active-exam-sessions.json');
    assert.equal(fs.statSync(tmpStateFile).mtimeMs, stateMtimeBefore, 'Heartbeat MUST NOT rewrite lexiprep-sync-state.json');
  } finally {
    await srv1.close();
  }

  // --- Boot Server #2 (simulating container restart mid-exam!) ---
  const srv2 = await bootServer(tmpStateFile);
  try {
    const teacherCookie2 = (await srv2.loginAs('teacher_wave5', 'TeacherPass!2026')).cookie;

    // Live Monitor on Server #2 MUST immediately show the restored Mock Test 300k session with extraSeconds=600 & 2 violations
    const liveRes = await fetch(`${srv2.baseUrl}/api/sync/proctor/live-sessions`, {
      headers: { Cookie: teacherCookie2 }
    });
    assert.equal(liveRes.status, 200);
    const liveJson = await liveRes.json();
    assert.equal(liveJson.sessions.length, 1);
    const restored = liveJson.sessions[0];
    assert.equal(restored.examSessionId, sessionId);
    assert.equal(restored.extraSeconds, 600);
    assert.equal(restored.serverDeadlineMs, expectedDeadlineMs);
    assert.equal(restored.tabSwitchCount, 2);
    assert.equal(restored.violationCount, 2);

    // Device 2 trying to login after restart is STILL blocked (boundSid preserved!)
    const dev2Blocked = await srv2.loginAs('student_w5', 'StudentPass!2026');
    assert.equal(dev2Blocked.status, 403);
    assert.equal(dev2Blocked.data.code, 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE');

    // Device 1's existing cookie STILL passes F5 and submits with both pre-restart violations preserved!
    const dev1Submit = await fetch(`${srv2.baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dev1Cookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: 'att_w5_after_restart',
            testId: 'test_mock_w5_300k',
            testTitle: 'Mock Test Định Kỳ Restart Resilience (300k)',
            answers: { rq_w5: 'TRUE' },
            antiCheatLogs: [],
            tabSwitchCount: 0,
            durationSeconds: 300
          }
        }
      })
    });
    assert.equal(dev1Submit.status, 200);

    const stateAfter = await (await fetch(`${srv2.baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: teacherCookie2 }
    })).json();
    const saved = (stateAfter.attempts || []).find(a => a.id === 'att_w5_after_restart');
    assert.ok(saved);
    assert.equal(saved.tabSwitchCount, 2);
    assert.equal(saved.antiCheatLogs.length, 2);

    // Sidecar now has 0 active sessions after submit
    const sidecarAfter = JSON.parse(fs.readFileSync(sidecarFile, 'utf8'));
    assert.equal(sidecarAfter.sessions.length, 0);
  } finally {
    await srv2.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4. Writing Forensic edge cases: restoredFromDraft avoids false suspect flag & ExamMode guards historyUndo/historyRedo + sessionStorage continuity', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-wave5-edge-'));
  const tmpStateFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  fs.writeFileSync(tmpStateFile, JSON.stringify(buildSeededState()), 'utf8');
  const srv = await bootServer(tmpStateFile);

  try {
    const teacherCookie = (await srv.loginAs('teacher_wave5', 'TeacherPass!2026')).cookie;
    const studentCookie = (await srv.loginAs('student_w5', 'StudentPass!2026')).cookie;

    const essayLong = Array.from({ length: 160 }, (_, i) => `essayword${i}`).join(' ');
    const submitRes = await fetch(`${srv.baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: 'att_w5_restored_draft_normal',
            testId: 'test_daily_writing_w5',
            testTitle: 'Daily Writing Task 2 — Forensic Test',
            testMode: 'single_skill',
            focusSkill: 'writing',
            answers: { w2: essayLong },
            durationSeconds: 120,
            writingForensic: {
              summary: {
                // Only 40 keystrokes recorded after F5/draft restore of a 160-word essay
                totalKeystrokes: 40,
                backspaceCount: 0,
                burstInsertCount: 0,
                restoredFromDraft: true,
                activeDurationSec: 90
              },
              snapshots: [
                { tSec: 0, task1Text: '', task2Text: essayLong, wordCount: 160 }
              ]
            }
          }
        }
      })
    });
    assert.equal(submitRes.status, 200);

    const stateRes = await fetch(`${srv.baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: teacherCookie }
    });
    const stateJson = await stateRes.json();
    const att = (stateJson.attempts || []).find(a => a.id === 'att_w5_restored_draft_normal');
    assert.ok(att);
    assert.equal(att.forensicSummary?.restoredFromDraft, true);
    assert.equal(att.forensicSummary?.riskLevel, 'normal', 'Restored draft must NOT falsely trigger suspect/watch');

    // Static contract check on ExamMode.jsx for historyUndo / historyRedo & sessionStorage continuity
    const examModeSrc = fs.readFileSync(path.resolve('src/pages/ExamMode.jsx'), 'utf8');
    assert.match(examModeSrc, /historyUndo/);
    assert.match(examModeSrc, /historyRedo/);
    assert.match(examModeSrc, /ielts_writing_forensic_v1:/);
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
