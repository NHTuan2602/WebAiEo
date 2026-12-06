import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildSpaceShooterLeaderboardRows } from '../src/utils/examHelpers.js';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

function makeScryptHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

test('buildSpaceShooterLeaderboardRows includes BOTH teachers and students ranked together by weekly score', () => {
  const nowMs = Date.now();
  const weekStartMs = nowMs - 24 * 60 * 60 * 1000;

  const rows = buildSpaceShooterLeaderboardRows({
    weekStartMs,
    usersDb: {
      msnhu: { username: 'msnhu', name: 'Ms. Như', role: 'teacher' },
      stu_an: { username: 'stu_an', name: 'Nguyễn An', role: 'student' },
      stu_binh: { username: 'stu_binh', name: 'Trần Bình', role: 'student' }
    },
    gamePracticeLeaderboard: [
      {
        username: 'msnhu',
        name: 'Ms. Như',
        gameType: 'space_shooter',
        topicLabel: 'IELTS Core Academic',
        score: 9200,
        accuracyPct: 98,
        updatedAtMs: nowMs
      },
      {
        username: 'stu_an',
        name: 'Nguyễn An',
        gameType: 'space_shooter',
        topicLabel: 'IELTS Core Academic',
        score: 8500,
        accuracyPct: 95,
        updatedAtMs: nowMs
      },
      // Knight RPG entry must NOT leak into Space Shooter BXH
      {
        username: 'stu_binh',
        name: 'Trần Bình',
        gameType: 'knight_rpg',
        mode: 'knight_quest',
        score: 50000,
        updatedAtMs: nowMs
      },
      // Stale previous-week entry must be ignored
      {
        username: 'stu_binh',
        name: 'Trần Bình',
        gameType: 'space_shooter',
        score: 12000,
        updatedAtMs: weekStartMs - 10_000
      }
    ],
    roomsDb: {
      '686868': {
        pin: '686868',
        name: 'Phòng Lớp IELTS 7.0',
        updatedAtMs: nowMs,
        players: {
          stu_binh: {
            username: 'stu_binh',
            name: 'Trần Bình',
            role: 'student',
            score: 8900,
            accuracyPct: 92,
            updatedAtMs: nowMs
          }
        }
      }
    }
  });

  assert.equal(rows.length, 3);
  assert.equal(rows[0].username, 'msnhu');
  assert.equal(rows[0].isTeacher, true);
  assert.equal(rows[0].score, 9200);
  assert.equal(rows[1].username, 'stu_binh');
  assert.equal(rows[1].isTeacher, false);
  assert.equal(rows[1].score, 8900);
  assert.equal(rows[2].username, 'stu_an');
  assert.equal(rows[2].score, 8500);
});

test('E2E: Teacher submits space_shooter practice score and student receives it in game sync leaderboard', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-space-teacher-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const seedStore = {
    version: 1,
    catalogVersion: 1,
    users: {
      teacher_demo: {
        username: 'teacher_demo',
        passwordHash: makeScryptHash('teach123'),
        name: 'Ms. Như',
        role: 'teacher',
        status: 'approved'
      },
      student_demo: {
        username: 'student_demo',
        passwordHash: makeScryptHash('stu123'),
        name: 'Học Viên A',
        role: 'student',
        status: 'approved'
      }
    },
    tests: [],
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
    const setCookie = res.headers.get('set-cookie') || '';
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json, setCookie };
  };

  try {
    const teacherLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'teacher_demo', password: 'teach123' }
    });
    assert.equal(teacherLogin.status, 200);
    const teacherCookie = teacherLogin.setCookie.split(';')[0];

    const submitRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: teacherCookie,
      body: {
        type: 'SUBMIT_PRACTICE_GAME_SCORE',
        payload: {
          matchId: 'space_teacher_e2e_1',
          topicId: 'core',
          topicLabel: 'IELTS Core Academic',
          mode: 'full_4',
          score: 7450,
          passedCount: 16,
          totalCount: 16,
          gameCompleted: true
        }
      }
    });
    assert.equal(submitRes.status, 200);

    const studentLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'student_demo', password: 'stu123' }
    });
    assert.equal(studentLogin.status, 200);
    const studentCookie = studentLogin.setCookie.split(';')[0];

    const syncRes = await apiCall('/api/sync/state?scope=game', {
      cookie: studentCookie
    });
    assert.equal(syncRes.status, 200);
    const teacherEntry = (syncRes.json?.state?.gamePracticeLeaderboard || syncRes.json?.gamePracticeLeaderboard || []).find(
      e => e.username === 'teacher_demo'
    );
    assert.ok(teacherEntry, 'Student scoped game sync must include teacher practice leaderboard entry');
    assert.equal(teacherEntry.gameType, 'space_shooter');
    assert.equal(teacherEntry.score, 7450);

    const ranked = buildSpaceShooterLeaderboardRows({
      gamePracticeLeaderboard: syncRes.json?.state?.gamePracticeLeaderboard || syncRes.json?.gamePracticeLeaderboard || [],
      usersDb: { teacher_demo: { username: 'teacher_demo', name: 'Ms. Như', role: 'teacher' } }
    });
    assert.equal(ranked[0].username, 'teacher_demo');
    assert.equal(ranked[0].isTeacher, true);
    assert.equal(ranked[0].score, 7450);
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
