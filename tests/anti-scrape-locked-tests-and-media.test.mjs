import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProductionServer } from '../server.js';

function makeHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

async function startTempServer(t) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-antiscrape-'));
  const stateFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  const mediaDir = path.join(tmpDir, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });

  // Seed 4 tiny PNG files in local media dir
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
  const MED_AVATAR = 'med_000000000000000000000001.png';
  const MED_FREE = 'med_000000000000000000000002.png';
  const MED_PAID = 'med_000000000000000000000003.png';
  const MED_PASS = 'med_000000000000000000000004.png';
  const MED_MOCK300 = 'med_000000000000000000000005.png';
  const mediaIds = [MED_AVATAR, MED_FREE, MED_PAID, MED_PASS, MED_MOCK300];
  for (const id of mediaIds) {
    fs.writeFileSync(path.join(mediaDir, `${id}.bin`), pngBytes);
    fs.writeFileSync(
      path.join(mediaDir, `${id}.meta.json`),
      JSON.stringify({ mediaId: id, mimeType: 'image/png', sizeBytes: pngBytes.length })
    );
  }

  const initialState = {
    version: 1,
    catalogVersion: 1,
    liveVersion: 1,
    gameVersion: 1,
    seeded: true,
    classes: {
      cls_alpha: { id: 'cls_alpha', name: 'Alpha', studentUsernames: ['stu_alpha'] }
    },
    users: {
      teacher_demo: {
        username: 'teacher_demo',
        name: 'Teacher Demo',
        role: 'teacher',
        passwordHash: makeHash('TeacherPass123'),
        tokenVersion: 1
      },
      stu_alpha: {
        username: 'stu_alpha',
        name: 'Student Alpha',
        role: 'student',
        passwordHash: makeHash('StudentPass123'),
        tokenVersion: 1,
        realExamCredits: 2,
        purchasedTestIds: []
      },
      stu_past: {
        username: 'stu_past',
        name: 'Student Past Attempt',
        role: 'student',
        passwordHash: makeHash('StudentPass123'),
        tokenVersion: 1,
        realExamCredits: 0,
        purchasedTestIds: []
      }
    },
    tests: [
      {
        id: 't_free_public',
        title: 'Free Public Full Exam',
        visibility: 'public',
        testMode: 'full_exam',
        priceVnd: 0,
        allowViewAnswers: false,
        sectionOrder: ['listening', 'reading', 'writing'],
        sectionDurations: { listening: 30, reading: 60, writing: 60 },
        listening: {
          tracks: [{ id: 'tr1', title: 'Part 1', imageUrl: '/api/sync/media/med_000000000000000000000002.png', clozeText: 'Note {{1}}' }],
          questions: [{ id: 'q1', type: 'fill', blankNum: 1, question: 'Free Q1', correctAnswer: 'apple' }]
        },
        reading: {
          passages: [{ id: 'p1', title: 'Free Passage', passageText: 'Free passage text visible.', clozeText: '' }],
          questions: [{ id: 'rq1', type: 'tfng', question: 'Free RQ1', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'TRUE' }]
        },
        writing: {
          task1: { prompt: 'Free task 1 prompt', imageUrl: '/api/sync/media/med_000000000000000000000002.png' },
          task2: { prompt: 'Free task 2 prompt' }
        }
      },
      {
        id: 't_paid_100k',
        title: 'Real Exam 100k Secret',
        visibility: 'public',
        testMode: 'full_exam',
        examCategory: 'real_exam',
        priceVnd: 100000,
        allowViewAnswers: false,
        sectionOrder: ['listening', 'reading', 'writing'],
        sectionDurations: { listening: 30, reading: 60, writing: 60 },
        listening: {
          tracks: [{ id: 'trp1', title: 'Part 1', imageUrl: '/api/sync/media/med_000000000000000000000003.png', clozeText: 'Paid {{1}}' }],
          questions: [
            { id: 'pq1', type: 'fill', blankNum: 1, question: 'Paid secret Q1', correctAnswer: 'secret' },
            { id: 'pq2', type: 'fill', blankNum: 2, question: 'Paid secret Q2', correctAnswer: 'hidden' }
          ]
        },
        reading: {
          passages: [{ id: 'pp1', title: 'Paid Secret Passage', passageText: 'SUPER SECRET PAID PASSAGE TEXT', clozeText: '' }],
          questions: [{ id: 'prq1', type: 'tfng', question: 'Paid RQ1', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'FALSE' }]
        },
        writing: {
          task1: { prompt: 'SUPER SECRET PAID TASK 1 PROMPT', imageUrl: '/api/sync/media/med_000000000000000000000003.png' },
          task2: { prompt: 'SUPER SECRET PAID TASK 2 PROMPT' }
        }
      },
      {
        id: 't_pass_exam',
        title: 'Password Protected Exam',
        visibility: 'public',
        testMode: 'full_exam',
        examPassword: 'OPEN99',
        priceVnd: 0,
        allowViewAnswers: false,
        sectionOrder: ['listening', 'reading', 'writing'],
        sectionDurations: { listening: 30, reading: 60, writing: 60 },
        reading: {
          passages: [{ id: 'pass_p1', title: 'Locked Pass Passage', passageText: 'LOCKED PASSWORD PASSAGE CONTENT', clozeText: '' }],
          questions: [{ id: 'pass_q1', type: 'mcq', question: 'Locked MCQ', options: ['A', 'B'], correctAnswer: 'A' }]
        },
        writing: {
          task1: { prompt: 'LOCKED PASSWORD TASK 1', imageUrl: '/api/sync/media/med_000000000000000000000004.png' },
          task2: { prompt: 'LOCKED PASSWORD TASK 2' }
        }
      },
      {
        id: 't_mock_300k',
        title: 'Periodic Mock 300k',
        visibility: 'public',
        testMode: 'full_exam',
        examCategory: 'periodic_mock',
        priceVnd: 300000,
        allowViewAnswers: false,
        sectionOrder: ['listening', 'reading', 'writing'],
        sectionDurations: { listening: 30, reading: 60, writing: 60 },
        reading: {
          passages: [{ id: 'mp1', title: 'Mock Passage', passageText: 'MOCK 300K PASSAGE CONTENT', clozeText: '' }],
          questions: [{ id: 'mq1', type: 'tfng', question: 'Mock Q1', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'TRUE' }]
        },
        writing: {
          task1: { prompt: 'MOCK 300K TASK 1', imageUrl: '/api/sync/media/med_000000000000000000000005.png' },
          task2: { prompt: 'MOCK 300K TASK 2' }
        }
      }
    ],
    attempts: [
      {
        id: 'att_past_mock',
        testId: 't_mock_300k',
        testTitle: 'Periodic Mock 300k',
        studentId: 'stu_past',
        studentUsername: 'stu_past',
        studentName: 'Student Past Attempt',
        testMode: 'full_exam',
        overallBand: 6.5,
        scores: { reading: { raw: 26, total: 40, band: 6.5 } }
      }
    ],
    rooms: {},
    paymentOrders: [],
    paymentTransactions: []
  };

  fs.writeFileSync(stateFile, JSON.stringify(initialState, null, 2));

  const prevDisableBoot = process.env.DISABLE_BOOT_TELEGRAM;
  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({ port: 0, host: '127.0.0.1', persistFile: stateFile, notifier: null });
  await new Promise(resolve => server.once('listening', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(async () => {
    process.env.DISABLE_BOOT_TELEGRAM = prevDisableBoot;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  return { baseUrl };
}

function getCookieHeader(res) {
  const setCookie = res.headers.getSetCookie?.() || [];
  return setCookie.map(c => c.split(';')[0]).join('; ');
}

test('Anti-scrape Level 1 + Level 3 + robots.txt end-to-end', async (t) => {
  const { baseUrl } = await startTempServer(t);

  // 1. robots.txt blocks /api/ and /assets/
  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  const robotsText = await robotsRes.text();
  assert.match(robotsText, /Disallow:\s*\/api\//);
  assert.match(robotsText, /Disallow:\s*\/assets\//);

  // 2. Unauthenticated visitor: empty state, 401 exam media, 200 public avatar/UI media
  const anonState = await (await fetch(`${baseUrl}/api/sync/state`)).json();
  assert.deepEqual(anonState.tests, []);
  assert.deepEqual(anonState.users, {});

  const anonPaidMedia = await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000003.png`);
  assert.equal(anonPaidMedia.status, 401);

  const anonAvatarMedia = await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000001.png`);
  assert.equal(anonAvatarMedia.status, 200);

  // 3. Self-registered Guest: sees free exam content, REDACTED paid & password exams, 403 on locked media
  const regRes = await fetch(`${baseUrl}/api/sync/auth/register-guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'guest_scraper', name: 'Guest', password: 'Password123' })
  });
  assert.equal(regRes.status, 200);
  const guestCookie = getCookieHeader(regRes);

  const guestCatRes = await fetch(`${baseUrl}/api/sync/catalog`, {
    headers: { Cookie: guestCookie }
  });
  assert.equal(guestCatRes.status, 200);
  const guestCatEtag = guestCatRes.headers.get('etag');
  const guestCat = await guestCatRes.json();

  const gFree = guestCat.tests.find(x => x.id === 't_free_public');
  const gPaid = guestCat.tests.find(x => x.id === 't_paid_100k');
  const gPass = guestCat.tests.find(x => x.id === 't_pass_exam');
  assert.ok(gFree && gPaid && gPass);

  // Free test unchanged
  assert.equal(gFree.contentLocked, false);
  assert.equal(gFree.reading.passages[0].passageText, 'Free passage text visible.');
  assert.equal(gFree.writing.task1.prompt, 'Free task 1 prompt');

  // Paid 100k test strictly redacted while keeping safe counts
  assert.equal(gPaid.contentLocked, true);
  assert.equal(gPaid.listening.questionCount, 2);
  assert.equal(gPaid.reading.questionCount, 1);
  assert.equal(gPaid.listening.questions.length, 0);
  assert.equal(gPaid.reading.passages.length, 0);
  assert.equal(gPaid.reading.passageText, '');
  assert.equal(gPaid.writing.task1.prompt, '');
  assert.equal(gPaid.writing.task1.imageUrl, '');
  assert.equal(gPaid.writing.task2.prompt, '');

  // Password test strictly redacted
  assert.equal(gPass.contentLocked, true);
  assert.equal(gPass.hasExamPassword, true);
  assert.equal(gPass.examPassword, '');
  assert.equal(gPass.reading.passages.length, 0);
  assert.equal(gPass.writing.task1.prompt, '');
  assert.equal(gPass.writing.task1.imageUrl, '');

  // Media permissions for guest
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000002.png`, { headers: { Cookie: guestCookie } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000003.png`, { headers: { Cookie: guestCookie } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000004.png`, { headers: { Cookie: guestCookie } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000001.png`, { headers: { Cookie: guestCookie } })).status, 200);

  // 4. Wrong password rejected; right password returns full unlocked test immediately & refreshes ETag + media
  const wrongPassRes = await fetch(`${baseUrl}/api/sync/exam/verify-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: guestCookie },
    body: JSON.stringify({ testId: 't_pass_exam', password: 'WRONG' })
  });
  assert.equal(wrongPassRes.status, 403);

  const okPassRes = await fetch(`${baseUrl}/api/sync/exam/verify-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: guestCookie },
    body: JSON.stringify({ testId: 't_pass_exam', password: 'OPEN99' })
  });
  assert.equal(okPassRes.status, 200);
  const okPassBody = await okPassRes.json();
  assert.equal(okPassBody.test?.id, 't_pass_exam');
  assert.equal(okPassBody.test?.contentLocked, false);
  assert.equal(okPassBody.test?.reading?.passages?.[0]?.passageText, 'LOCKED PASSWORD PASSAGE CONTENT');
  assert.equal(okPassBody.test?.reading?.questions?.[0]?.correctAnswer, undefined); // keys still stripped before submit!

  // Conditional catalog fetch with OLD ETag must NOT return stale 304
  const afterPassCatRes = await fetch(`${baseUrl}/api/sync/catalog`, {
    headers: { Cookie: guestCookie, 'If-None-Match': guestCatEtag || '' }
  });
  assert.equal(afterPassCatRes.status, 200);
  const afterPassCat = await afterPassCatRes.json();
  assert.equal(afterPassCat.tests.find(x => x.id === 't_pass_exam')?.reading?.passages?.[0]?.passageText, 'LOCKED PASSWORD PASSAGE CONTENT');
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000004.png`, { headers: { Cookie: guestCookie } })).status, 200);

  // 5. Student redeeming credit on 100k test receives patchedTests immediately + 200 on paid media
  const stuLogin = await fetch(`${baseUrl}/api/sync/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'stu_alpha', password: 'StudentPass123' })
  });
  assert.equal(stuLogin.status, 200);
  const stuCookie = getCookieHeader(stuLogin);
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000003.png`, { headers: { Cookie: stuCookie } })).status, 403);

  const redeemRes = await fetch(`${baseUrl}/api/sync/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
    body: JSON.stringify({ type: 'REDEEM_REAL_EXAM_CREDIT', payload: { testId: 't_paid_100k' } })
  });
  assert.equal(redeemRes.status, 200);
  const redeemBody = await redeemRes.json();
  const patchedPaid = redeemBody.snapshot?.patchedTests?.find(x => x.id === 't_paid_100k');
  assert.ok(patchedPaid);
  assert.equal(patchedPaid.contentLocked, false);
  assert.equal(patchedPaid.reading.passages[0].passageText, 'SUPER SECRET PAID PASSAGE TEXT');
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000003.png`, { headers: { Cookie: stuCookie } })).status, 200);

  // 6. Student with past submitted attempt on Mock 300k can still review exam & media (ResultView safe)
  const pastLogin = await fetch(`${baseUrl}/api/sync/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'stu_past', password: 'StudentPass123' })
  });
  assert.equal(pastLogin.status, 200);
  const pastCookie = getCookieHeader(pastLogin);
  const pastCat = await (await fetch(`${baseUrl}/api/sync/catalog`, { headers: { Cookie: pastCookie } })).json();
  const pastMock = pastCat.tests.find(x => x.id === 't_mock_300k');
  assert.equal(pastMock?.contentLocked, false);
  assert.equal(pastMock?.reading?.passages?.[0]?.passageText, 'MOCK 300K PASSAGE CONTENT');
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000005.png`, { headers: { Cookie: pastCookie } })).status, 200);

  // 7. Teacher always sees full content & all media
  const teacherLogin = await fetch(`${baseUrl}/api/sync/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'teacher_demo', password: 'TeacherPass123' })
  });
  assert.equal(teacherLogin.status, 200);
  const teacherCookie = getCookieHeader(teacherLogin);
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000003.png`, { headers: { Cookie: teacherCookie } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000004.png`, { headers: { Cookie: teacherCookie } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/sync/media/med_000000000000000000000005.png`, { headers: { Cookie: teacherCookie } })).status, 200);
});
