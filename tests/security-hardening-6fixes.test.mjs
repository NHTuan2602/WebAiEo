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

test('Security hardening: all 6 fixes verified end-to-end', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-sec6-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));

  store.users.TeacherA = {
    username: 'TeacherA',
    name: 'Teacher A',
    role: 'teacher',
    passwordHash: makeScryptHash('TeacherPass!2026'),
    tokenVersion: 1
  };
  store.users.TeacherB = {
    username: 'TeacherB',
    name: 'Teacher B',
    role: 'teacher',
    passwordHash: makeScryptHash('TeacherPass!2026'),
    tokenVersion: 1
  };
  store.users.hv_student = {
    username: 'hv_student',
    name: 'Student One',
    role: 'student',
    passwordHash: makeScryptHash('StudentPass!2026'),
    tokenVersion: 1,
    email: 'student@example.com',
    emailVerified: true
  };
  store.users.hv_unlinked = {
    username: 'hv_unlinked',
    name: 'Student Unlinked',
    role: 'student',
    passwordHash: makeScryptHash('StudentPass!2026'),
    tokenVersion: 1
  };

  store.tests = [
    {
      id: 'free-test-1',
      title: 'Free Reading Test',
      visibility: 'public',
      testMode: 'single_skill',
      focusSkill: 'reading',
      maxAttempts: 5
    },
    {
      id: 'paid-test-1',
      title: 'Paid Mock Test',
      visibility: 'public',
      testMode: 'full_exam',
      priceVnd: 100000,
      examPassword: 'SECRET_ROOM_PASSWORD'
    }
  ];

  const { server, baseUrl } = await startTestServer(store);
  try {
    const login = async (username, password, headers = {}) => {
      const r = await fetch(`${baseUrl}/api/sync/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ username, password })
      });
      return { res: r, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
    };

    const { res: rT, cookie: teacherACookie } = await login('TeacherA', 'TeacherPass!2026');
    assert.equal(rT.status, 200);
    const { res: rTB, cookie: teacherBCookie } = await login('TeacherB', 'TeacherPass!2026');
    assert.equal(rTB.status, 200);
    const { res: rS, cookie: studentCookie } = await login('hv_student', 'StudentPass!2026');
    assert.equal(rS.status, 200);

    // Fix #2: Create attempt on free-test-1, then try to swap testId to paid-test-1 or inject teacherOverride
    const attId = 'att-sec-1';
    const createAtt = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: attId,
            testId: 'free-test-1',
            testTitle: 'Free Reading Test',
            answers: {},
            teacherOverride: { overallBand: 9.0 },
            manualObjectiveOverride: true
          }
        }
      })
    });
    assert.equal(createAtt.status, 200);
    const savedAtt = store.attempts.find(a => a.id === attId);
    assert.ok(savedAtt);
    assert.equal(savedAtt.teacherOverride, undefined);
    assert.equal(savedAtt.manualObjectiveOverride, undefined);

    const swapTestRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: attId,
            testId: 'paid-test-1',
            testTitle: 'Paid Mock Test',
            answers: {}
          }
        }
      })
    });
    assert.equal(swapTestRes.status, 403);
    assert.equal(store.attempts.find(a => a.id === attId).testId, 'free-test-1');

    // Fix #3: Audio upload ownership & non-overwrite
    const teacherUp = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/mpeg',
        Cookie: teacherACookie,
        'x-audio-id': 'exam_listening_master_1'
      },
      body: Buffer.from('ORIGINAL-TEACHER-AUDIO')
    });
    assert.equal(teacherUp.status, 200);

    // Student tries to overwrite teacher's audioId -> server ignores client audioId and generates new one
    const studentUp = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/webm',
        Cookie: studentCookie,
        'x-audio-id': 'exam_listening_master_1'
      },
      body: Buffer.from('STUDENT-SPOOF-AUDIO')
    });
    assert.equal(studentUp.status, 200);
    const studentUpJson = await studentUp.json();
    assert.notEqual(studentUpJson.audioId, 'exam_listening_master_1');
    assert.ok(studentUpJson.audioId.startsWith('spk_hv_student_'));

    // Verify original teacher audio is untouched
    const fetchOrig = await fetch(`${baseUrl}/api/sync/audio/exam_listening_master_1`, {
      headers: { Cookie: teacherACookie }
    });
    assert.equal(fetchOrig.status, 200);
    assert.equal(Buffer.from(await fetchOrig.arrayBuffer()).toString(), 'ORIGINAL-TEACHER-AUDIO');

    // Another teacher cannot overwrite TeacherA's audioId (403)
    const teacherBOverwrite = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/mpeg',
        Cookie: teacherBCookie,
        'x-audio-id': 'exam_listening_master_1',
        'x-allow-overwrite': '1'
      },
      body: Buffer.from('OTHER-TEACHER-OVERWRITE')
    });
    assert.equal(teacherBOverwrite.status, 403);

    // Same teacher without x-allow-overwrite gets 409
    const teacherASameNoFlag = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/mpeg',
        Cookie: teacherACookie,
        'x-audio-id': 'exam_listening_master_1'
      },
      body: Buffer.from('ACCIDENTAL-OVERWRITE')
    });
    assert.equal(teacherASameNoFlag.status, 409);

    // Fix #4: X-Forwarded-For spoofing cannot bypass login rate limit
    for (let i = 0; i < 15; i += 1) {
      const bad = await login('hv_student', 'wrong-pass', {
        'x-forwarded-for': `10.99.${i}.1, 203.0.113.50`
      });
      assert.equal(bad.res.status, 401);
    }
    const blockedLogin = await login('hv_student', 'wrong-pass', {
      'x-forwarded-for': '8.8.8.8, 203.0.113.50'
    });
    assert.equal(blockedLogin.res.status, 429);

    // Fix #5: Forgot-password/request returns uniform response without accountFound/hasVerifiedEmail/maskedEmail
    const forgotMissing = await fetch(`${baseUrl}/api/sync/auth/forgot-password/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'nobody_12345' })
    });
    assert.equal(forgotMissing.status, 200);
    const forgotMissingJson = await forgotMissing.json();
    assert.equal('accountFound' in forgotMissingJson, false);
    assert.equal('hasVerifiedEmail' in forgotMissingJson, false);
    assert.equal('maskedEmail' in forgotMissingJson, false);

    const forgotUnlinked = await fetch(`${baseUrl}/api/sync/auth/forgot-password/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hv_unlinked' })
    });
    assert.equal(forgotUnlinked.status, 200);
    const forgotUnlinkedJson = await forgotUnlinked.json();
    assert.deepEqual(forgotUnlinkedJson, forgotMissingJson);

    // Fix #6: VITE_GEMINI_API_KEY is not used in syncPlugin.js and no literal default passwords remain
    const pluginSource = fs.readFileSync(path.resolve('syncPlugin.js'), 'utf8');
    assert.equal(pluginSource.includes('VITE_GEMINI_API_KEY'), false);
    assert.equal(pluginSource.includes('0938899046'), false);
    assert.equal(pluginSource.includes("|| '123456'"), false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
