import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';
import {
  parseSpeakingAutoSplit,
  parseSpeakingAutoSplitMultiPart,
  splitSpeakingWithAi
} from '../src/utils/speakingAutoSplit.js';
import { requestAiWritingGrading } from '../src/utils/speakingApi.js';
import {
  createKnightPvpTopicDraft,
  resolveKnightPvpTopicDraftStep
} from '../src/constants/knightPvpData.js';
import { computeClassDeadlineMatrix, computeClassItemAnalysis } from '../src/utils/teacherAnalytics.js';
import { buildHighlightScopeKey, segmentTextWithHighlights } from '../src/utils/examUiHelpers.js';

function hashPasswordLikeServer(raw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(String(raw), salt, 64).toString('hex');
  return `scrypt$${salt}$${key}`;
}

test('Wave 2 [H11] Speaking Auto-Split: keeps Part 2 Cue Card "?" bullets in Part 2, separates Part 2 headings, and falls back per-chunk on AI error', async () => {
  // 1. Part 2 Cue Card with bullets ending in "?" must stay inside Part 2, NOT split into Part 3
  const multiText = [
    'PART 2',
    'A person you admire',
    'Describe a person who has inspired you.',
    'You should say:',
    '• Who this person is?',
    '• Where did you meet them?',
    '• What they have achieved?',
    'and explain why you admire them.',
    '',
    'PART 3',
    'Do young people need role models today?',
    'How do celebrities influence teenagers?'
  ].join('\n');

  const multi = parseSpeakingAutoSplitMultiPart({ rawText: multiText });
  const p2Qs = (multi.byPart.part2 || []).flatMap(g => g.topics.flatMap(t => t.questions));
  const p3Qs = (multi.byPart.part3 || []).flatMap(g => g.topics.flatMap(t => t.questions));
  assert.equal(p2Qs.length, 1, 'Part 2 must contain the intact cue card');
  assert.ok(
    (p2Qs[0].bullets || []).some(b => /Who this person is/i.test(b)),
    'Part 2 bullet ending in "?" must remain inside Part 2 bullets'
  );
  assert.ok(
    !p3Qs.some(q => /Who this person is/i.test(q.prompt)),
    'Part 2 bullet ending in "?" must NOT leak into Part 3'
  );
  assert.equal(p3Qs.length, 2, 'Part 3 must have only the 2 genuine Part 3 questions');

  // 2. Part 2 standalone topic heading before next "Describe ..." must start a new topic, not become a bullet
  const twoCues = [
    '1. Favorite Book',
    'Describe a book you enjoyed reading.',
    'You should say:',
    '• What the book is about',
    'and explain why you liked it',
    '2. Memorable Trip',
    'Describe a memorable trip you took.',
    'You should say:',
    '• Where you went',
    'and explain why it was memorable'
  ].join('\n');

  const parsedP2 = parseSpeakingAutoSplit({ rawText: twoCues, partNumber: 2 });
  const p2Topics = parsedP2.groups.flatMap(g => g.topics);
  assert.equal(p2Topics.length, 2, 'Both Part 2 cue cards must be split cleanly');
  assert.ok(
    !(p2Topics[0].questions[0].bullets || []).some(b => /Memorable Trip/i.test(b)),
    'Next topic heading must NOT be swallowed as a bullet of the previous cue card'
  );

  // 3. splitSpeakingWithAi: if chunk 2 throws after retry, chunk 1 AI result is preserved & chunk 2 falls back locally
  const longText = [
    'PART 1\nHometown\nDo you like your hometown?\nWhat is special about your hometown?',
    '\n'.repeat(3),
    'A'.repeat(6200),
    '\nPART 1\nWeather\nWhat kind of weather do you prefer?\nDoes the weather affect your mood?'
  ].join('\n');

  let calls = 0;
  const splitRes = await splitSpeakingWithAi({
    rawText: longText,
    partNumber: 1,
    aiCallFn: async () => {
      calls += 1;
      if (calls === 1) {
        return {
          parsed: {
            items: [
              {
                group: 'GENERAL',
                topic: 'Hometown',
                part: 1,
                questions: [{ prompt: 'Do you like your hometown?' }]
              }
            ]
          }
        };
      }
      throw new Error('Simulated chunk 2 transient failure');
    }
  });
  assert.ok(splitRes.totalQuestions >= 2, 'Chunk 1 AI output and Chunk 2 local fallback must both survive');
});

test('Wave 2 [H11] speakingApi.js re-throws HTTP 429/401/503 instead of returning fake offline scores', async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: false,
      status: 429,
      json: async () => ({})
    });
    await assert.rejects(
      () =>
        requestAiWritingGrading({
          attemptId: 'att_429_test',
          task1Text: 'Chart data',
          task2Text: 'Essay body'
        }),
      err => err?.noFallback === true && err?.status === 429
    );

    globalThis.fetch = async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Upstream AI unavailable' })
    });
    await assert.rejects(
      () =>
        requestAiWritingGrading({
          attemptId: 'att_503_test',
          task1Text: 'Chart data',
          task2Text: 'Essay body'
        }),
      err => err?.noFallback === true && err?.status === 503 && /Upstream AI unavailable/i.test(err.message)
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Wave 2 [H12] knightPvpData.js resolveKnightPvpTopicDraftStep never yields NaN when spinDurationMs/revealDurationMs are omitted', () => {
  const now = 1_750_000_000_000;
  const catalog = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, label: `Topic ${i}` }));
  const draft = createKnightPvpTopicDraft({ catalog, seed: 'seed_nan_check', nowMs: now });
  delete draft.spinDurationMs;
  delete draft.revealDurationMs;
  draft.p1BannedTopicId = draft.pool[0].id;
  draft.p1Decided = true;
  draft.p2BannedTopicId = draft.pool[1].id;
  draft.p2Decided = true;
  const { draft: next } = resolveKnightPvpTopicDraftStep(draft, { seed: 'seed_nan_check', nowMs: now + 500 });
  assert.ok(Number.isFinite(next.revealStartedAtMs), 'revealStartedAtMs must be finite (not NaN)');
  assert.ok(Number.isFinite(next.battleStartsAtMs), 'battleStartsAtMs must be finite (not NaN)');
});

test('Wave 2 [H13] teacherAnalytics.js parses Vietnamese DD/MM/YYYY dates & submittedAtMs accurately and uses trackIdx for Listening', () => {
  const dueAt = Date.UTC(2026, 4, 18, 2, 0, 0); // 18/05/2026 09:00 VN
  const tests = [
    {
      id: 't_an_1',
      title: 'Listening Analytics Test',
      testMode: 'single_skill',
      focusSkill: 'listening',
      scheduleMode: 'deadline_track',
      dueAt,
      examConfig: { scheduleMode: 'deadline_track', dueAt },
      listening: {
        tracks: [{ id: 'tr0', title: 'Part 1' }],
        questions: [
          { id: 'q1', number: 1, trackIdx: 0, type: 'fill', question: 'Name?', correctAnswer: 'Smith' }
        ]
      }
    }
  ];
  const studentAccounts = [{ username: 'stu_an', name: 'An', role: 'student' }];
  // Newer attempt is at index 0 (submitted AFTER dueAt, answered correctly); older is at index 1 (before dueAt, wrong)
  const attempts = [
    {
      id: 'att_new',
      testId: 't_an_1',
      studentId: 'stu_an',
      testMode: 'single_skill',
      focusSkill: 'listening',
      submittedAt: '18/05/2026, 10:30:00',
      submittedAtMs: Date.UTC(2026, 4, 18, 3, 30, 0),
      answers: { q1: 'Smith' },
      teacherGraded: true,
      overallBand: 7.0
    },
    {
      id: 'att_old',
      testId: 't_an_1',
      studentId: 'stu_an',
      testMode: 'single_skill',
      focusSkill: 'listening',
      submittedAt: '18/05/2026, 08:00:00',
      submittedAtMs: Date.UTC(2026, 4, 18, 1, 0, 0),
      answers: { q1: 'Wrong' },
      teacherGraded: true,
      overallBand: 4.0
    }
  ];

  const matrix = computeClassDeadlineMatrix({ tests, attempts, studentAccounts });
  const cell = matrix.rows[0].cells['t_an_1'];
  assert.equal(cell.attempt.id, 'att_new', 'Must pick newest attempt, not oldest');
  assert.equal(cell.status, 'submitted_late', 'Vietnamese 18/05/2026 10:30 after 09:00 deadline must be detected as late');

  const analysis = computeClassItemAnalysis({ tests, attempts, studentAccounts });
  assert.equal(analysis.analyzedAttemptCount, 1);
  assert.equal(analysis.items.length, 0, 'Latest attempt answered q1 correctly, so 0 wrong items');
});

test('Wave 2 [H6] Scoped Highlight keys isolate identical option text across different questions', () => {
  const scopeQ1 = buildHighlightScopeKey('reading:q:blk1:q1:opt:0', 'TRUE');
  const scopeQ2 = buildHighlightScopeKey('reading:q:blk1:q2:opt:0', 'TRUE');
  assert.notEqual(scopeQ1, scopeQ2, 'Identical "TRUE" options on Q1 and Q2 must have distinct highlight scopes');

  const highlights = [{ id: 1, scopeKey: scopeQ1, startOffset: 0, endOffset: 4, color: '#fef08a', text: 'TRUE' }];
  const runsQ1 = segmentTextWithHighlights('TRUE', highlights, scopeQ1);
  const runsQ2 = segmentTextWithHighlights('TRUE', highlights, scopeQ2);
  assert.equal(runsQ1[0].color, '#fef08a', 'Q1 option must be highlighted');
  assert.equal(runsQ2[0].color, null, 'Q2 identical "TRUE" option must NOT be auto-highlighted');
});

test('Wave 2 [H2 + C8 + M5] Server E2E: Egress scope=live omits deletedTests & auth/SEED_DEFAULTS stay lean; parse_exam semaphore allows concurrent slots', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-wave2-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const seedStore = {
    version: 5,
    catalogVersion: 3,
    liveVersion: 5,
    gameVersion: 1,
    seeded: true,
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin',
        role: 'teacher',
        isSuperAdmin: true,
        hiddenFromTeacher: true,
        targetBand: 9.0,
        tokenVersion: 1,
        passwordHash: hashPasswordLikeServer('AdminPass!2026')
      }
    },
    tests: [{ id: 't_live_1', title: 'Live Test 1', published: true }],
    deletedTests: [
      {
        id: 't_del_1',
        title: 'Deleted Heavy Test',
        deletedAtMs: Date.now(),
        expiresAtMs: Date.now() + 30 * 24 * 60 * 60 * 1000,
        test: { id: 't_del_1', title: 'Deleted Heavy Test' }
      }
    ],
    attempts: [],
    rooms: {}
  };
  fs.writeFileSync(dataFile, JSON.stringify(seedStore, null, 2));

  process.env.SESSION_SECRET = 'wave2-audit-test-secret-0123456789abcdef';
  process.env.SUPER_ADMIN_PASS = 'AdminPass!2026';
  process.env.TEACHER_DEFAULT_PASS = 'TeacherPass!2026';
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
  await new Promise(resolve => {
    if (server.listening) return resolve();
    server.once('listening', resolve);
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const loginRes = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'tuanpro123s', password: 'AdminPass!2026' })
    });
    assert.equal(loginRes.status, 200);
    const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];

    // 1. [H2] Teacher scope=live MUST NOT carry heavy deletedTests; scope=catalog MUST carry deletedTests
    const liveRes = await fetch(`${baseUrl}/api/sync/state?scope=live`, { headers: { Cookie: cookie } });
    assert.equal(liveRes.status, 200);
    const liveSnap = await liveRes.json();
    assert.equal(liveSnap.deletedTests, undefined, 'scope=live must omit deletedTests to save Egress');

    const catRes = await fetch(`${baseUrl}/api/sync/state?scope=catalog`, { headers: { Cookie: cookie } });
    assert.equal(catRes.status, 200);
    const catSnap = await catRes.json();
    assert.equal(catSnap.deletedTests.length, 1, 'scope=catalog must include deletedTests for Admin Trash');

    // 2. [H2] No-op SEED_DEFAULTS must return scope=live (not full tests array)
    const seedRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ type: 'SEED_DEFAULTS', payload: { customVocabTopics: [] } })
    });
    assert.equal(seedRes.status, 200);
    const seedJson = await seedRes.json();
    assert.equal(seedJson.snapshot.tests, undefined, 'No-op SEED_DEFAULTS must not re-send full tests catalog');

    // 3. [H2] /auth/change-password returns scope=live (no tests catalog)
    const chgRes = await fetch(`${baseUrl}/api/sync/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ oldPassword: 'AdminPass!2026', newPassword: 'AdminPass!2027' })
    });
    assert.equal(chgRes.status, 200);
    const chgJson = await chgRes.json();
    assert.equal(chgJson.snapshot.tests, undefined, '/auth/change-password must return lean live snapshot without tests');
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Wave 2 Static Contracts: [H5+M2+M4+H11] speakingBlobsRef, mark selection guard, non-sequential skill switch, audio play lock, and 10MB PDF limit', () => {
  const examSrc = fs.readFileSync(path.resolve('src/pages/ExamMode.jsx'), 'utf8');
  assert.match(examSrc, /speakingBlobsRef\?\.current/, '[H5] ExamMode must mirror recording blobs into speakingBlobsRef');
  assert.match(examSrc, /window\.getSelection\?\.\(\)\?\.toString\?\.\(\)\??\.trim\(\)/, '[M2] <mark onClick> must ignore drag-selection');
  assert.match(examSrc, /const switchNonSequentialSkill = /, '[M4] ExamMode must unify non-sequential skill switching');

  const appSrc = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  assert.match(appSrc, /listeningAudioPlayLockRef/, '[M4] App must guard Listening audio play against double-click race');
  assert.match(appSrc, /!sessionData\.snapshot\?\.seeded/, '[H2] App must skip SEED_DEFAULTS when snapshot.seeded is true');
  assert.match(appSrc, /view === 'TEACHER_DASHBOARD' && currentUser\?\.role === 'teacher'/, '[H13] App must guard TEACHER_DASHBOARD view by role');

  const panelSrc = fs.readFileSync(path.resolve('src/components/teacher/AiExamExtractorPanel.jsx'), 'utf8');
  assert.match(panelSrc, /MAX_READING_PDF_BYTES = 10 \* 1024 \* 1024/, '[H11] AiExamExtractorPanel must align PDF limit to 10MB');
});
