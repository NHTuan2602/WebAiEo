import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

import { createProductionServer } from '../server.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function httpRaw(baseUrl, reqPath, { method = 'GET', cookie = '', body = null, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(reqPath, baseUrl);
    const payload = body !== null ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (cookie) reqHeaders.Cookie = cookie;
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        headers: reqHeaders
      },
      res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          let buf = Buffer.concat(chunks);
          const enc = String(res.headers['content-encoding'] || '').toLowerCase();
          try {
            if (enc === 'br' && buf.length > 0) buf = zlib.brotliDecompressSync(buf);
            else if (enc === 'gzip' && buf.length > 0) buf = zlib.gunzipSync(buf);
          } catch {}
          const text = buf.toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text,
            rawLength: chunks.reduce((s, c) => s + c.length, 0),
            json
          });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function extractSessionCookie(headers) {
  const setCookie = headers?.['set-cookie'] || [];
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie];
  for (const c of arr) {
    const m = String(c).match(/(ielts_session=[^;]+)/);
    if (m) return m[1];
  }
  return '';
}

test('GET /api/sync/daily/team-scoreboard RBAC, sorting, ETag/304, and zero state bloat', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-daily-scoreboard-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const baseTs = Date.now() - 3600_000;

  const seedState = {
    version: 1,
    seeded: true,
    classes: {
      class_a: {
        id: 'class_a',
        name: 'Lớp IELTS 6.5',
        color: 'teal',
        studentUsernames: ['stu_a1', 'stu_a2', 'stu_a3', 'guest_in_a', 'susp_in_a']
      },
      class_b: {
        id: 'class_b',
        name: 'Lớp IELTS 7.5',
        color: 'indigo',
        studentUsernames: ['stu_b1', 'stu_b2']
      }
    },
    users: {
      teacher_main: {
        username: 'teacher_main',
        name: 'Ms. Nhu',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('teach12345')
      },
      stu_a1: {
        username: 'stu_a1',
        name: 'An Nguyen',
        role: 'student',
        passwordHash: makeScryptHash('pass12345')
      },
      stu_a2: {
        username: 'stu_a2',
        name: 'Binh Tran',
        role: 'student',
        passwordHash: makeScryptHash('pass12345')
      },
      stu_a3: {
        username: 'stu_a3',
        name: 'Chi Le',
        role: 'student',
        passwordHash: makeScryptHash('pass12345')
      },
      stu_b1: {
        username: 'stu_b1',
        name: 'Dung Pham',
        role: 'student',
        passwordHash: makeScryptHash('pass12345')
      },
      stu_b2: {
        username: 'stu_b2',
        name: 'Em Hoang',
        role: 'student',
        passwordHash: makeScryptHash('pass12345')
      },
      stu_unassigned: {
        username: 'stu_unassigned',
        name: 'Phong Vo',
        role: 'student',
        passwordHash: makeScryptHash('pass12345')
      },
      guest_in_a: {
        username: 'guest_in_a',
        name: 'Khach La',
        role: 'student',
        isGuest: true,
        passwordHash: makeScryptHash('pass12345')
      },
      susp_in_a: {
        username: 'susp_in_a',
        name: 'Bi Khoa',
        role: 'student',
        suspended: true,
        suspendedReason: 'Test',
        passwordHash: makeScryptHash('pass12345')
      }
    },
    tests: [
      {
        id: 'daily_read_1',
        title: 'Daily Reading SHW 1',
        testMode: 'single_skill',
        focusSkill: 'reading',
        examCategory: 'daily_zone',
        isPublic: true,
        assignedClassIds: ['class_a'],
        reading: { passages: [], questions: [] }
      },
      {
        id: 'daily_list_1',
        title: 'Daily Listening 1',
        testMode: 'single_skill',
        focusSkill: 'listening',
        examCategory: 'daily_zone',
        isPublic: true,
        assignedClassIds: ['class_a', 'class_b'],
        listening: { tracks: [], questions: [] }
      },
      {
        id: 'daily_write_1',
        title: 'Daily Writing Task 1',
        testMode: 'single_skill',
        focusSkill: 'writing',
        examCategory: 'daily_zone',
        isPublic: true,
        assignedClassIds: ['class_a'],
        writing: { task1Prompt: 'Chart' }
      },
      {
        id: 'full_exam_1',
        title: 'Full Mock Test',
        testMode: 'full_exam',
        isPublic: true
      }
    ],
    attempts: [
      // Daily Reading: stu_a2 (12/13 earlier) beats stu_a1 best (12/13 later), stu_a1 has 2 attempts, stu_b1 (13/13) leads global
      {
        id: 'att_r1_old',
        testId: 'daily_read_1',
        testMode: 'single_skill',
        focusSkill: 'reading',
        studentId: 'stu_a1',
        studentName: 'An Nguyen',
        scores: { reading: { raw: 9, total: 13, band: null } },
        overallBand: null,
        teacherGraded: true,
        submittedAtMs: baseTs + 1000,
        durationSeconds: 600
      },
      {
        id: 'att_r1_best',
        testId: 'daily_read_1',
        testMode: 'single_skill',
        focusSkill: 'reading',
        studentId: 'stu_a1',
        studentName: 'An Nguyen',
        scores: { reading: { raw: 12, total: 13, band: null } },
        overallBand: null,
        teacherGraded: true,
        submittedAtMs: baseTs + 5000,
        durationSeconds: 500
      },
      {
        id: 'att_r2',
        testId: 'daily_read_1',
        testMode: 'single_skill',
        focusSkill: 'reading',
        studentId: 'stu_a2',
        studentName: 'Binh Tran',
        scores: { reading: { raw: 12, total: 13, band: null } },
        overallBand: null,
        teacherGraded: true,
        submittedAtMs: baseTs + 2000,
        durationSeconds: 550
      },
      {
        id: 'att_rb1',
        testId: 'daily_read_1',
        testMode: 'single_skill',
        focusSkill: 'reading',
        studentId: 'stu_b1',
        studentName: 'Dung Pham',
        scores: { reading: { raw: 13, total: 13, band: null } },
        overallBand: null,
        teacherGraded: true,
        submittedAtMs: baseTs + 3000,
        durationSeconds: 480
      },
      // Guest & suspended attempts must be excluded
      {
        id: 'att_r_guest',
        testId: 'daily_read_1',
        testMode: 'single_skill',
        focusSkill: 'reading',
        studentId: 'guest_in_a',
        studentName: 'Khach La',
        scores: { reading: { raw: 13, total: 13, band: null } },
        teacherGraded: true,
        submittedAtMs: baseTs + 500
      },
      // Daily Listening
      {
        id: 'att_l1',
        testId: 'daily_list_1',
        testMode: 'single_skill',
        focusSkill: 'listening',
        studentId: 'stu_a1',
        studentName: 'An Nguyen',
        scores: { listening: { raw: 30, total: 40, band: 7.0 } },
        overallBand: 7.0,
        teacherGraded: true,
        submittedAtMs: baseTs + 1000,
        durationSeconds: 1500
      },
      {
        id: 'att_l2',
        testId: 'daily_list_1',
        testMode: 'single_skill',
        focusSkill: 'listening',
        studentId: 'stu_a2',
        studentName: 'Binh Tran',
        scores: { listening: { raw: 35, total: 40, band: 8.0 } },
        overallBand: 8.0,
        teacherGraded: true,
        submittedAtMs: baseTs + 2000,
        durationSeconds: 1400
      },
      // Daily Writing: stu_a1 teacherGraded 7.0, stu_a2 AI draft 6.5 (hidden from students!), stu_a3 waiting
      {
        id: 'att_w1',
        testId: 'daily_write_1',
        testMode: 'single_skill',
        focusSkill: 'writing',
        studentId: 'stu_a1',
        studentName: 'An Nguyen',
        scores: { writing: { overallBand: 7.0 } },
        overallBand: 7.0,
        teacherGraded: true,
        submittedAtMs: baseTs + 1000
      },
      {
        id: 'att_w2_ai_draft',
        testId: 'daily_write_1',
        testMode: 'single_skill',
        focusSkill: 'writing',
        studentId: 'stu_a2',
        studentName: 'Binh Tran',
        scores: { writing: { overallBand: 6.5 } },
        overallBand: 6.5,
        aiGraded: true,
        teacherGraded: false,
        submittedAtMs: baseTs + 2000
      },
      {
        id: 'att_w3_pending',
        testId: 'daily_write_1',
        testMode: 'single_skill',
        focusSkill: 'writing',
        studentId: 'stu_a3',
        studentName: 'Chi Le',
        scores: {},
        overallBand: null,
        teacherGraded: false,
        submittedAtMs: baseTs + 3000
      }
    ]
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');

  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated & invalid params
    assert.equal((await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_read_1')).status, 401);

    const teacherCookie = extractSessionCookie(
      (await httpRaw(baseUrl, '/api/sync/auth/login', { method: 'POST', body: { username: 'teacher_main', password: 'teach12345' } })).headers
    );
    const stuA1Cookie = extractSessionCookie(
      (await httpRaw(baseUrl, '/api/sync/auth/login', { method: 'POST', body: { username: 'stu_a1', password: 'pass12345' } })).headers
    );
    const guestCookie = extractSessionCookie(
      (await httpRaw(baseUrl, '/api/sync/auth/login', { method: 'POST', body: { username: 'guest_in_a', password: 'pass12345' } })).headers
    );

    assert.equal((await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_read_1', { cookie: guestCookie })).status, 403);
    assert.equal((await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=full_exam_1', { cookie: teacherCookie })).status, 400);
    assert.equal((await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=missing', { cookie: teacherCookie })).status, 404);
    assert.equal((await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard', { cookie: teacherCookie })).status, 400);

    // 2. Student RBAC on Daily Reading (attempts to peek class_b and __unassigned__ MUST be ignored/locked to class_a)
    const stuPeekB = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_read_1&classId=class_b', {
      cookie: stuA1Cookie,
      headers: { 'Accept-Encoding': 'br, gzip' }
    });
    assert.equal(stuPeekB.status, 200);
    assert.equal(stuPeekB.json.selectedTeamId, 'class_a');
    assert.deepEqual(stuPeekB.json.teams.map(t => t.id), ['class_a']);
    assert.equal(stuPeekB.json.teams[0].totalMembers, 3, 'Guest & suspended MUST be excluded from totalMembers');
    assert.equal(stuPeekB.json.submitted.length, 2);
    assert.equal(stuPeekB.json.submitted[0].username, 'stu_a2', 'Earlier tie submission ranks #1');
    assert.equal(stuPeekB.json.submitted[0].band, null, 'Daily Reading MUST stay raw-only');
    assert.equal(stuPeekB.json.submitted[1].username, 'stu_a1');
    assert.equal(stuPeekB.json.submitted[1].attemptCount, 2);
    assert.equal(stuPeekB.json.submitted[1].isCurrentUser, true);
    assert.deepEqual(stuPeekB.json.notSubmitted, [], 'Students MUST NOT receive unsubmitted peer list');
    assert.equal(stuPeekB.json.notSubmittedCount, 1);
    assert.equal(stuPeekB.json.globalTop10[0].username, 'stu_b1');
    assert.equal(stuPeekB.json.globalTop10.some(r => r.username === 'guest_in_a'), false);

    // Attempt __unassigned__ peek as student
    const stuPeekUn = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_read_1&classId=__unassigned__', {
      cookie: stuA1Cookie
    });
    assert.equal(stuPeekUn.status, 200);
    assert.equal(stuPeekUn.json.selectedTeamId, 'class_a');

    // 3. ETag -> 304 Not Modified
    const etag = stuPeekB.headers.etag;
    assert.ok(etag && etag.startsWith('W/"dts-'), `Expected ETag, got ${etag}`);
    const stu304 = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_read_1&classId=class_a', {
      cookie: stuA1Cookie,
      headers: { 'If-None-Match': etag }
    });
    assert.equal(stu304.status, 304);
    assert.equal(stu304.rawLength, 0);

    // 4. Teacher sees all classes + unassigned + full notSubmitted list
    const teachReadA = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_read_1&classId=class_a', {
      cookie: teacherCookie
    });
    assert.equal(teachReadA.status, 200);
    assert.deepEqual(teachReadA.json.teams.map(t => t.id), ['class_a', 'class_b', '__unassigned__']);
    assert.deepEqual(teachReadA.json.notSubmitted.map(s => s.username), ['stu_a3']);

    const teachReadUn = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_read_1&classId=__unassigned__', {
      cookie: teacherCookie
    });
    assert.equal(teachReadUn.status, 200);
    assert.equal(teachReadUn.json.selectedTeamId, '__unassigned__');
    assert.deepEqual(teachReadUn.json.notSubmitted.map(s => s.username), ['stu_unassigned']);

    // 5. Daily Listening sorting by Band desc
    const teachList = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_list_1&classId=class_a', {
      cookie: teacherCookie
    });
    assert.equal(teachList.status, 200);
    assert.equal(teachList.json.submitted[0].username, 'stu_a2');
    assert.equal(teachList.json.submitted[0].band, 8.0);
    assert.equal(teachList.json.submitted[0].correctCount, 35);
    assert.equal(teachList.json.submitted[1].username, 'stu_a1');
    assert.equal(teachList.json.submitted[1].band, 7.0);

    // 6. Daily Writing security parity: student CANNOT see unapproved AI draft band; teacher sees exact AI đã chấm
    const stuWrite = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_write_1', {
      cookie: stuA1Cookie
    });
    assert.equal(stuWrite.status, 200);
    const wA1Stu = stuWrite.json.submitted.find(r => r.username === 'stu_a1');
    const wA2Stu = stuWrite.json.submitted.find(r => r.username === 'stu_a2');
    const wA3Stu = stuWrite.json.submitted.find(r => r.username === 'stu_a3');
    assert.equal(wA1Stu.band, 7.0);
    assert.equal(wA1Stu.gradingStatus, 'GV đã duyệt');
    assert.equal(wA2Stu.band, null, 'Unapproved AI draft MUST be hidden from students');
    assert.equal(wA2Stu.gradingStatus, 'Chờ GV chấm');
    assert.equal(wA3Stu.gradingStatus, 'Chờ GV chấm');

    const teachWrite = await httpRaw(baseUrl, '/api/sync/daily/team-scoreboard?testId=daily_write_1&classId=class_a', {
      cookie: teacherCookie
    });
    assert.equal(teachWrite.status, 200);
    const wA2Teach = teachWrite.json.submitted.find(r => r.username === 'stu_a2');
    assert.equal(wA2Teach.band, 6.5);
    assert.equal(wA2Teach.gradingStatus, 'AI đã chấm');

    // 7. Zero bloat in /api/sync/state
    const stateRes = await httpRaw(baseUrl, '/api/sync/state', { cookie: stuA1Cookie });
    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.text.includes('teamScoreboard'), false);
    assert.equal(stateRes.text.includes('globalTop10'), false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Static contracts: DailyTeamScoreboard mounted & EssayTown V4 pumpkin label updated', () => {
  const root = process.cwd();
  const compSrc = fs.readFileSync(path.join(root, 'src/components/common/DailyTeamScoreboard.jsx'), 'utf8');
  assert.equal(compSrc.includes('/api/sync/daily/team-scoreboard'), true);
  assert.equal(compSrc.includes('If-None-Match'), true);
  assert.equal(compSrc.includes('Bảng điểm theo Team / Lớp'), true);
  assert.equal(compSrc.includes('Top 10 Toàn Trung Tâm'), true);

  const resultSrc = fs.readFileSync(path.join(root, 'src/pages/ResultView.jsx'), 'utf8');
  assert.equal(resultSrc.includes('DailyTeamScoreboard'), true);
  assert.equal(resultSrc.includes('isDailyLrwTest'), true);

  const teacherSrc = fs.readFileSync(path.join(root, 'src/pages/TeacherDashboard.jsx'), 'utf8');
  assert.equal(teacherSrc.includes('DailyTeamScoreboard'), true);
  assert.equal(teacherSrc.includes('open-daily-scoreboard-'), true);

  const etDataSrc = fs.readFileSync(path.join(root, 'src/constants/essayTownData.js'), 'utf8');
  assert.equal(etDataSrc.includes("shortLabel: 'Vùng 4: Bí ngô'"), true);
});
