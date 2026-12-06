import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentQuestionTypeWeaknessStats,
  classifyIeltsQuestionType,
  computeAttemptQuestionTypeBreakdown,
  parseAttemptTimestampMs
} from '../src/utils/studentWeaknessAnalytics.js';

test('classifyIeltsQuestionType maps canonical & legacy IELTS Reading/Listening types and separates TFNG vs YNNG', () => {
  assert.equal(
    classifyIeltsQuestionType({ type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'] }, 'reading'),
    'tfng'
  );
  assert.equal(
    classifyIeltsQuestionType({ type: 'tfng', options: ['YES', 'NO', 'NOT GIVEN'] }, 'reading'),
    'ynng'
  );
  assert.equal(classifyIeltsQuestionType({ type: 'ynng' }, 'reading'), 'ynng');
  assert.equal(classifyIeltsQuestionType({ type: 'matching_heading' }, 'reading'), 'matching_headings');
  assert.equal(classifyIeltsQuestionType({ type: 'matching_info' }, 'reading'), 'matching_information');
  assert.equal(classifyIeltsQuestionType({ type: 'matching_grid' }, 'reading'), 'matching_information');
  assert.equal(classifyIeltsQuestionType({ type: 'mcq_multi' }, 'listening'), 'mcq');
  assert.equal(classifyIeltsQuestionType({ type: 'fill_blank' }, 'reading'), 'fill');
  assert.equal(classifyIeltsQuestionType({ type: 'fill_blank' }, 'listening'), 'form_completion');
  assert.equal(classifyIeltsQuestionType({ type: 'diagram_label' }, 'listening'), 'map_diagram');
  assert.equal(classifyIeltsQuestionType({ type: 'diagram_label' }, 'reading'), 'diagram_label');
});

test('parseAttemptTimestampMs parses epoch ms, ISO dates, and Vietnam HH:mm DD/MM/YYYY strings', () => {
  assert.equal(parseAttemptTimestampMs({ submittedAtMs: 1765000000000 }), 1765000000000);
  const vnMs = parseAttemptTimestampMs({ submittedAt: '08:30 06/12/2026' });
  assert.equal(vnMs, Date.UTC(2026, 11, 6, 1, 30, 0));
  const isoMs = parseAttemptTimestampMs({ submittedAt: '2026-12-01T10:00:00.000Z' });
  assert.equal(isoMs, Date.parse('2026-12-01T10:00:00.000Z'));
});

test('buildStudentQuestionTypeWeaknessStats computes per-type accuracy, multi-slot MCQs, weaknesses, and missed examples', () => {
  const nowMs = Date.UTC(2026, 11, 6, 12, 0, 0);
  const readingTest = {
    id: 'test-r1',
    title: 'Cam 19 Reading Test 1',
    testMode: 'single_skill',
    focusSkill: 'reading',
    reading: {
      questions: [
        { id: 'r1', questionNumber: 1, type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'TRUE', question: 'Statement 1' },
        { id: 'r2', questionNumber: 2, type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'FALSE', question: 'Statement 2' },
        { id: 'r3', questionNumber: 3, type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'NOT GIVEN', question: 'Statement 3' },
        { id: 'r4', questionNumber: 4, type: 'matching_headings', options: ['i', 'ii', 'iii'], correctAnswer: 'ii', question: 'Paragraph A' },
        { id: 'r5', questionNumber: 5, type: 'matching_headings', options: ['i', 'ii', 'iii'], correctAnswer: 'iii', question: 'Paragraph B' },
        { id: 'r6', questionNumber: 6, type: 'summary_box', options: ['A sun', 'B wind', 'C water'], correctAnswer: 'B wind', question: 'Blank 6' },
        {
          id: 'r7',
          questionNumber: 7,
          questionEndNumber: 8,
          type: 'mcq',
          requiredSelections: 2,
          options: ['A. Alpha', 'B. Beta', 'C. Gamma', 'D. Delta'],
          correctAnswers: ['A. Alpha', 'C. Gamma'],
          question: 'Choose TWO letters'
        }
      ]
    }
  };

  const listeningTest = {
    id: 'test-l1',
    title: 'Cam 19 Listening Test 1',
    testMode: 'single_skill',
    focusSkill: 'listening',
    listening: {
      questions: [
        { id: 'l1', questionNumber: 1, type: 'form_completion', correctAnswer: 'classic', question: 'Model name' },
        { id: 'l2', questionNumber: 2, type: 'form_completion', correctAnswer: '45', question: 'Age' },
        { id: 'l3', questionNumber: 16, type: 'map_diagram', options: ['A', 'B', 'C', 'D'], correctAnswer: 'B', question: 'Bus stop' },
        { id: 'l4', questionNumber: 17, type: 'map_diagram', options: ['A', 'B', 'C', 'D'], correctAnswer: 'D', question: 'Train station' }
      ]
    }
  };

  const attempts = [
    {
      id: 'att-r1',
      testId: 'test-r1',
      testTitle: readingTest.title,
      testMode: 'single_skill',
      focusSkill: 'reading',
      submittedAtMs: nowMs - 2 * 24 * 60 * 60 * 1000,
      submittedAt: '10:00 04/12/2026',
      answers: {
        r1: 'TRUE',      // ok
        r2: 'NOT GIVEN', // wrong
        r3: 'FALSE',     // wrong -> tfng: 1/3 (33%)
        r4: 'i',         // wrong
        r5: 'i',         // wrong -> matching_headings: 0/2 (0%)
        r6: 'B',         // ok -> summary_box: 1/1 (100%)
        r7: ['A. Alpha', 'B. Beta'] // 1/2 slots -> mcq: 1/2 (50%)
      }
    },
    {
      id: 'att-l1',
      testId: 'test-l1',
      testTitle: listeningTest.title,
      testMode: 'single_skill',
      focusSkill: 'listening',
      submittedAtMs: nowMs - 10 * 24 * 60 * 60 * 1000,
      submittedAt: '10:00 26/11/2026',
      answers: {
        l1: 'CLASSIC', // ok
        l2: '45',      // ok -> form_completion: 2/2 (100%)
        l3: 'B',       // ok
        l4: 'A'        // wrong -> map_diagram: 1/2 (50%)
      }
    }
  ];

  const stats = buildStudentQuestionTypeWeaknessStats({
    attempts,
    tests: [readingTest, listeningTest],
    skillFilter: 'all',
    daysFilter: 0,
    sortBy: 'weakest',
    nowMs
  });

  assert.equal(stats.analyzedAttemptCount, 2);
  // Reading: 3 + 2 + 1 + 2 = 8 slots; Listening: 2 + 2 = 4 slots -> 12 total, 6 correct (50%)
  assert.equal(stats.totalQuestionsAnalyzed, 12);
  assert.equal(stats.totalCorrectSlots, 6);
  assert.equal(stats.overallAccuracyPct, 50);

  // Weakest first: matching_headings (0%), tfng (33%), mcq/map_diagram (50%), summary_box/form_completion (100%)
  assert.equal(stats.items[0].typeId, 'matching_headings');
  assert.equal(stats.items[0].accuracyPct, 0);
  assert.equal(stats.items[0].level, 'critical');
  assert.equal(stats.items[0].missedExamples.length, 2);
  assert.equal(stats.items[0].missedExamples[0].correctAnswer, 'ii');

  const tfngRow = stats.items.find(i => i.typeId === 'tfng');
  assert.equal(tfngRow.correctSlots, 1);
  assert.equal(tfngRow.totalSlots, 3);
  assert.equal(tfngRow.accuracyPct, 33);

  const mcqRow = stats.items.find(i => i.typeId === 'mcq');
  assert.equal(mcqRow.correctSlots, 1);
  assert.equal(mcqRow.totalSlots, 2);
  assert.equal(mcqRow.accuracyPct, 50);
  assert.equal(mcqRow.level, 'warning');

  assert.equal(stats.strongestType.typeId, 'form_completion');
  assert.equal(stats.strongestType.accuracyPct, 100);

  // 7-day filter keeps only Reading attempt (2 days ago), drops Listening (10 days ago)
  const last7 = buildStudentQuestionTypeWeaknessStats({
    attempts,
    tests: [readingTest, listeningTest],
    skillFilter: 'all',
    daysFilter: 7,
    nowMs
  });
  assert.equal(last7.analyzedAttemptCount, 1);
  assert.equal(last7.listeningStats.totalSlots, 0);
  assert.equal(last7.readingStats.totalSlots, 8);

  // Skill filter: Listening only
  const listeningOnly = buildStudentQuestionTypeWeaknessStats({
    attempts,
    tests: [readingTest, listeningTest],
    skillFilter: 'listening',
    daysFilter: 0,
    nowMs
  });
  assert.equal(listeningOnly.items.length, 2);
  assert.ok(listeningOnly.items.every(i => i.skill === 'listening'));
});

test('falls back cleanly to server-precomputed questionTypeBreakdown when answer keys are stripped & skips untouched legacy attempts', () => {
  const fullKeyedTest = {
    id: 'mock-1',
    title: 'Full Mock Test (Locked Keys)',
    testMode: 'full_exam',
    reading: {
      questions: [
        { id: 'q1', type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'TRUE' },
        { id: 'q2', type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'FALSE' },
        { id: 'q3', type: 'summary_nobox', correctAnswer: 'energy' }
      ]
    },
    listening: {
      questions: [
        { id: 'lq1', type: 'mcq', options: ['A. One', 'B. Two'], correctAnswer: 'A. One' }
      ]
    }
  };

  const studentAttempt = {
    id: 'att-locked-1',
    testId: 'mock-1',
    testTitle: fullKeyedTest.title,
    testMode: 'full_exam',
    submittedAtMs: Date.UTC(2026, 11, 5, 8, 0, 0),
    answers: {
      q1: 'TRUE',
      q2: 'TRUE',
      q3: 'energy'
      // Listening untouched -> should NOT create fake 0% Listening bar
    }
  };

  const breakdown = computeAttemptQuestionTypeBreakdown(fullKeyedTest, studentAttempt);
  assert.deepEqual(breakdown, {
    reading: {
      tfng: [1, 2],
      summary_nobox: [1, 1]
    }
  });

  // Stripped test sent to student viewer (no correctAnswer fields)
  const strippedTest = {
    ...fullKeyedTest,
    reading: {
      questions: fullKeyedTest.reading.questions.map(({ correctAnswer: _c, ...rest }) => rest)
    },
    listening: {
      questions: fullKeyedTest.listening.questions.map(({ correctAnswer: _c, ...rest }) => rest)
    }
  };

  const sanitizedAttemptWithBreakdown = {
    ...studentAttempt,
    questionTypeBreakdown: breakdown
  };

  const legacyEmptyAttempt = {
    id: 'att-legacy-empty',
    testId: 'mock-1',
    testMode: 'full_exam',
    submittedAtMs: Date.UTC(2026, 11, 4, 8, 0, 0),
    answers: {},
    scores: { reading: { raw: 30, total: 40, band: 7.0 } }
  };

  const stats = buildStudentQuestionTypeWeaknessStats({
    attempts: [sanitizedAttemptWithBreakdown, legacyEmptyAttempt],
    tests: [strippedTest],
    nowMs: Date.UTC(2026, 11, 6, 12, 0, 0)
  });

  assert.equal(stats.analyzedAttemptCount, 1);
  assert.equal(stats.totalQuestionsAnalyzed, 3);
  assert.equal(stats.totalCorrectSlots, 2);
  assert.equal(stats.listeningStats.totalSlots, 0);
  const tfng = stats.items.find(i => i.typeId === 'tfng');
  assert.equal(tfng.accuracyPct, 50);
  assert.equal(tfng.missedExamples.length, 0); // Zero key leakage on locked tests
});

test('computes positive trendDeltaPct when student improves across chronological attempts', () => {
  const baseMs = Date.UTC(2026, 11, 1, 10, 0, 0);
  const attempts = [
    {
      id: 'a-old',
      testId: 't1',
      testTitle: 'Test 1',
      testMode: 'single_skill',
      focusSkill: 'reading',
      submittedAtMs: baseMs,
      questionTypeBreakdown: { reading: { tfng: [1, 4] } } // 25%
    },
    {
      id: 'a-new',
      testId: 't2',
      testTitle: 'Test 2',
      testMode: 'single_skill',
      focusSkill: 'reading',
      submittedAtMs: baseMs + 3 * 24 * 60 * 60 * 1000,
      questionTypeBreakdown: { reading: { tfng: [3, 4] } } // 75%
    }
  ];

  const stats = buildStudentQuestionTypeWeaknessStats({
    attempts,
    tests: [],
    nowMs: baseMs + 5 * 24 * 60 * 60 * 1000
  });

  assert.equal(stats.items.length, 1);
  assert.equal(stats.items[0].accuracyPct, 50);
  assert.equal(stats.items[0].trendDeltaPct, 50); // 75% - 25% = +50%
  assert.equal(stats.items[0].recentTests[0].testTitle, 'Test 2');
});

test('Server E2E: locked test (allowViewAnswers=false) strips keys for student but exposes safe questionTypeBreakdown for both new & legacy attempts', async () => {
  const crypto = await import('node:crypto');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { createProductionServer } = await import('../server.js');
  const { createTelegramNotifier } = await import('../telegramNotifier.js');

  const makeScryptHash = (plain) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-weakness-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const lockedTest = {
    id: 'locked-reading-weakness-1',
    title: 'Locked Reading TFNG + Headings',
    testMode: 'single_skill',
    focusSkill: 'reading',
    visibility: 'public',
    allowViewAnswers: false,
    reading: {
      passages: [{ title: 'Passage 1', text: 'Sample text.' }],
      questions: [
        { id: 'lr1', passageIdx: 0, questionNumber: 1, type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'TRUE', question: 'Q1' },
        { id: 'lr2', passageIdx: 0, questionNumber: 2, type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'FALSE', question: 'Q2' },
        { id: 'lr3', passageIdx: 0, questionNumber: 3, type: 'matching_headings', options: ['i', 'ii', 'iii'], correctAnswer: 'ii', question: 'Q3' }
      ]
    }
  };

  // Seed a student + locked test + 1 legacy attempt (no persisted questionTypeBreakdown yet!)
  const seedStore = {
    version: 1,
    users: {
      hv_weakness_1: {
        username: 'hv_weakness_1',
        name: 'Học Viên Test',
        role: 'student',
        passwordHash: makeScryptHash('pass123')
      }
    },
    tests: [lockedTest],
    attempts: [
      {
        id: 'att-legacy-locked-1',
        studentId: 'hv_weakness_1',
        studentName: 'Học Viên Test',
        testId: lockedTest.id,
        testTitle: lockedTest.title,
        testMode: 'single_skill',
        focusSkill: 'reading',
        teacherGraded: true,
        submittedAtMs: Date.now() - 4 * 24 * 60 * 60 * 1000,
        submittedAt: '09:00 02/12/2026',
        answers: { lr1: 'TRUE', lr2: 'FALSE', lr3: 'i' }, // tfng: 2/2, matching_headings: 0/1
        scores: { reading: { raw: 2, total: 3, band: 6.0 } },
        overallBand: 6.0
      }
    ],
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
    const data = await res.json();
    const setCookie = (res.headers.get('set-cookie') || '').split(';')[0];
    return { status: res.status, data, cookie: setCookie };
  };

  try {
    const stuLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'hv_weakness_1', password: 'pass123' }
    });
    assert.equal(stuLogin.status, 200);
    const stuCookie = stuLogin.cookie;
    assert.ok(stuCookie, 'Must receive student session cookie');

    // Submit a brand new attempt on the same locked test
    const submitRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: stuCookie,
      body: {
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: 'att-stu-weak-2',
            testId: lockedTest.id,
            testTitle: lockedTest.title,
            testMode: 'single_skill',
            focusSkill: 'reading',
            answers: { lr1: 'TRUE', lr2: 'TRUE', lr3: 'ii' } // tfng: 1/2, matching_headings: 1/1
          }
        }
      }
    });
    assert.equal(submitRes.status, 200);

    // Pull full snapshot as student -> keys stripped, BOTH legacy & new attempts expose safe breakdown
    const snapRes = await apiCall('/api/sync/state?scope=full', { cookie: stuCookie });
    assert.equal(snapRes.status, 200);
    const snap = snapRes.data;

    const returnedTest = (snap.tests || []).find(t => t.id === lockedTest.id);
    assert.ok(returnedTest, 'Locked test present in student catalog');
    assert.equal(returnedTest.reading.questions[0].correctAnswer, undefined, 'Answer key must remain stripped');

    const legacyAtt = (snap.attempts || []).find(a => a.id === 'att-legacy-locked-1');
    const newAtt = (snap.attempts || []).find(a => a.id === 'att-stu-weak-2');
    assert.deepEqual(legacyAtt?.questionTypeBreakdown, {
      reading: { tfng: [2, 2], matching_headings: [0, 1] }
    });
    assert.deepEqual(newAtt?.questionTypeBreakdown, {
      reading: { tfng: [1, 2], matching_headings: [1, 1] }
    });

    const weakness = buildStudentQuestionTypeWeaknessStats({
      attempts: [newAtt, legacyAtt],
      tests: [returnedTest]
    });
    // Combined: tfng 3/4 (75%), matching_headings 1/2 (50%), trend matching_headings: 0% -> 100% = +100%
    assert.equal(weakness.analyzedAttemptCount, 2);
    assert.equal(weakness.totalQuestionsAnalyzed, 6);
    assert.equal(weakness.totalCorrectSlots, 4);
    assert.equal(weakness.items[0].typeId, 'matching_headings');
    assert.equal(weakness.items[0].accuracyPct, 50);
    assert.equal(weakness.items[0].trendDeltaPct, 100);
    assert.equal(weakness.items[0].missedExamples.length, 0);
    assert.equal(weakness.items[1].typeId, 'tfng');
    assert.equal(weakness.items[1].accuracyPct, 75);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
