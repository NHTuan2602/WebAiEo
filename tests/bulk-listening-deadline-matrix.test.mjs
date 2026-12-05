import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';
import {
  buildBulkDestinationFolderOptions,
  buildDailyListeningTestObjects
} from '../src/utils/dailyBulkListeningHelpers.js';
import {
  applyAnswerKeyTextToQuestions,
  parseAnswerKeyText
} from '../src/utils/clozeHelpers.js';
import {
  buildScopedNavParts,
  countExamQuestionSlots,
  resolveScopedItemsAndQuestions,
  sanitizeExamQuestionRanges
} from '../src/utils/examUiHelpers.js';
import {
  computeClassDeadlineMatrix,
  computeClassItemAnalysis,
  countClassOfficialStudents,
  formatClassDisplayName
} from '../src/utils/teacherAnalytics.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

test('VIỆC 1: Bulk Listening Folder Picker & Test Builder (no audio required)', () => {
  const dailyCustomFolders = [
    { id: 'fld_l8', name: 'L8', tabKey: 'listening', parentId: 'listening_shw' },
    { id: 'fld_l8_hw', name: 'Week 2', tabKey: 'listening', parentId: 'fld_l8' },
    { id: 'fld_w1_extra', name: 'Extra Maps', tabKey: 'writing_task1', parentId: 'w1_map' }
  ];

  const options = buildBulkDestinationFolderOptions({
    mode: 'listening',
    dailyCustomFolders,
    dailyFolderLabels: {}
  });

  const optL8 = options.find(o => o.value === 'custom::fld_l8');
  const optWeek2 = options.find(o => o.value === 'custom::fld_l8_hw');
  assert.ok(optL8, 'Should include nested custom folder L8');
  assert.equal(optL8.subCategory, 'listening_shw');
  assert.equal(optL8.customFolderId, 'fld_l8');
  assert.match(optL8.pathLabel, /SuperHomework Listening > L8/);
  assert.ok(optWeek2, 'Should include deeply nested Week 2 folder');
  assert.equal(optWeek2.subCategory, 'listening_shw');
  assert.equal(optWeek2.depth, 3);
  assert.equal(options.some(o => o.value === 'custom::fld_w1_extra'), false, 'Must not leak writing folders into listening');

  const draftItems = [
    {
      id: 'draft_l_1',
      selected: true,
      title: 'Cambridge 18 Test 1 Listening',
      sourceLabel: 'cam18-t1.pdf',
      durationMinutes: 30,
      parts: [
        {
          title: 'Part 1: Transport Survey',
          audioUrl: '',
          transcript: 'Good morning, could I ask you a few questions about transport?',
          clozeText: 'Type of transport used: [1]',
          questions: [
            {
              type: 'fill',
              blankNum: 1,
              questionNumber: 1,
              question: 'Type of transport used',
              correctAnswer: 'bicycle'
            }
          ]
        }
      ]
    }
  ];

  const built = buildDailyListeningTestObjects(draftItems, {
    hashtags: '#DailyZone, #L8',
    subCategory: optL8.subCategory,
    customFolderId: optL8.customFolderId
  });

  assert.equal(built.length, 1);
  const t = built[0];
  assert.equal(t.focusSkill, 'listening');
  assert.equal(t.testMode, 'single_skill');
  assert.equal(t.examCategory, 'daily_zone');
  assert.equal(t.dailySubCategory, 'listening_shw');
  assert.equal(t.dailyCustomFolderId, 'fld_l8');
  assert.equal(t.listening.audioUrl, '', 'Audio URL must be allowed to stay empty for later upload');
  assert.equal(t.listening.tracks.length, 1);
  assert.equal(t.listening.tracks[0].audioUrl, '');
  assert.match(t.listening.tracks[0].transcript, /transport/);
  assert.ok(t.listening.questions.length >= 1);
  assert.equal(t.listening.questions[0].correctAnswer, 'bicycle');

  // Regression guard: DailyWritingBulkModal must use paginateItems().pageItems (never .items)
  const modalSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/teacher/DailyWritingBulkModal.jsx'),
    'utf8'
  );
  assert.equal(
    /paginated[A-Za-z0-9_]*\.items\b/.test(modalSource),
    false,
    'DailyWritingBulkModal must access .pageItems from paginateItems(), never .items'
  );
  assert.match(modalSource, /paginatedL\.pageItems\.map\(/);
});

test('Regression: 40Q Listening test with hallucinated questionEndNumber stays strictly 40 (never 95/101) while keeping Choose TWO MCQs', () => {
  // Simulate THE SUNRISE HOTEL: 40 single-slot questions where AI copied group end numbers (10, 26, 30, 40) into questionEndNumber
  const sunriseTracks = [
    { id: 'p1', title: 'Part 1' },
    { id: 'p2', title: 'Part 2' },
    { id: 'p3', title: 'Part 3' },
    { id: 'p4', title: 'Part 4' }
  ];
  const sunriseQuestions = [];
  for (let n = 1; n <= 40; n += 1) {
    const trackIdx = Math.floor((n - 1) / 10);
    const isSingleMcq = (n >= 1 && n <= 6) || (n >= 16 && n <= 20);
    const isMatching = n >= 27 && n <= 30;
    const type = isSingleMcq ? 'mcq' : isMatching ? 'matching' : 'fill';
    // Inject exact AI hallucinations that caused 40 -> 95/101 explosion:
    let bogusEnd;
    if (n >= 7 && n <= 10) bogusEnd = 10;
    else if (n >= 21 && n <= 26) bogusEnd = 26;
    else if (n >= 27 && n <= 30) bogusEnd = 30;
    else if (n >= 34 && n <= 40) bogusEnd = 40;
    else if (n >= 1 && n <= 6) bogusEnd = 6; // even on single MCQ overlapping next question!

    sunriseQuestions.push({
      id: `q_${n}`,
      trackIdx,
      type,
      questionNumber: n,
      ...(bogusEnd ? { questionEndNumber: bogusEnd } : {}),
      question: `${n}. Prompt ${n}`,
      options: isSingleMcq ? ['A', 'B', 'C'] : isMatching ? ['A First', 'B Third', 'C Fourth'] : [],
      correctAnswer: isSingleMcq ? 'A' : 'test'
    });
  }

  assert.equal(countExamQuestionSlots(sunriseQuestions), 40, 'Slot count must be strictly 40, not 95/101');
  const resolvedSunrise = resolveScopedItemsAndQuestions({
    items: sunriseTracks,
    allQuestions: sunriseQuestions,
    hasScopedQs: true,
    scopeField: 'trackIdx'
  });
  const allDisplayNums = resolvedSunrise.flatMap(g => g.entries.map(e => e.displayNum));
  assert.deepEqual(
    allDisplayNums,
    Array.from({ length: 40 }, (_, i) => i + 1),
    'Display numbers must run strictly 1..40 without jumps (no 68, 75, 81, 95)'
  );
  const allEndNums = resolvedSunrise.flatMap(g => g.entries.map(e => e.endNum));
  assert.deepEqual(allEndNums, allDisplayNums, 'No single-slot question should carry questionEndNumber > displayNum');

  const navSunrise = buildScopedNavParts({
    items: sunriseTracks,
    allQuestions: sunriseQuestions,
    hasScopedQs: true,
    scopeField: 'trackIdx',
    multiLabelPrefix: 'PART',
    singleLabel: 'LISTENING'
  });
  const totalNavSlotsSunrise = navSunrise.reduce((sum, p) => sum + p.navQuestions.length, 0);
  assert.equal(totalNavSlotsSunrise, 40, 'Bottom nav bar total slots must be 40, not 95');
  assert.deepEqual(navSunrise.map(p => p.navQuestions.length), [10, 10, 10, 10]);

  // Simulate Courses at Henbridge College: 37 cards where 11-12, 13-14, 15-16 are legitimate Choose TWO MCQs -> MUST count 40 slots!
  const henbridgeQuestions = [];
  for (let n = 1; n <= 10; n += 1) {
    henbridgeQuestions.push({ id: `h_${n}`, trackIdx: 0, type: 'fill', questionNumber: n, question: `Q${n}` });
  }
  for (const [s, e] of [[11, 12], [13, 14], [15, 16]]) {
    henbridgeQuestions.push({
      id: `h_${s}_${e}`,
      trackIdx: 1,
      type: 'mcq',
      questionNumber: s,
      questionEndNumber: e,
      requiredSelections: 2,
      instruction: 'Choose TWO correct options.',
      question: `${s}-${e} Which TWO things?`,
      options: ['A', 'B', 'C', 'D', 'E'],
      correctAnswers: ['A', 'C']
    });
  }
  for (let n = 17; n <= 20; n += 1) {
    henbridgeQuestions.push({ id: `h_${n}`, trackIdx: 1, type: 'map_diagram', questionNumber: n, questionEndNumber: 20, question: `Map ${n}` });
  }
  for (let n = 21; n <= 30; n += 1) {
    henbridgeQuestions.push({ id: `h_${n}`, trackIdx: 2, type: n <= 25 ? 'mcq' : 'matching', questionNumber: n, questionEndNumber: n <= 25 ? 25 : 30, question: `P3 ${n}` });
  }
  for (let n = 31; n <= 40; n += 1) {
    henbridgeQuestions.push({ id: `h_${n}`, trackIdx: 3, type: 'fill', questionNumber: n, questionEndNumber: 40, question: `P4 ${n}` });
  }

  assert.equal(countExamQuestionSlots(henbridgeQuestions), 40, '37 cards with three Choose TWO MCQs must equal 40 IELTS slots');
  const sanitizedHen = sanitizeExamQuestionRanges(henbridgeQuestions, 'trackIdx');
  const q11 = sanitizedHen.find(q => q.id === 'h_11_12');
  const q17 = sanitizedHen.find(q => q.id === 'h_17');
  assert.equal(q11.questionEndNumber, 12, 'Valid Choose TWO 11-12 must be preserved');
  assert.equal(q17.questionEndNumber, undefined, 'Non-MCQ map_diagram must have bogus questionEndNumber removed');

  const navHen = buildScopedNavParts({
    items: sunriseTracks,
    allQuestions: henbridgeQuestions,
    hasScopedQs: true,
    scopeField: 'trackIdx',
    multiLabelPrefix: 'PART',
    singleLabel: 'LISTENING'
  });
  const totalNavSlotsHen = navHen.reduce((sum, p) => sum + p.navQuestions.length, 0);
  assert.equal(totalNavSlotsHen, 40, 'Henbridge bottom nav total slots must be strictly 40');
  assert.deepEqual(navHen.map(p => p.navQuestions.length), [10, 10, 10, 10]);
});

test('Regression: Quick Answer Key parser handles 40 bare lines including 04:45, 30, NO, QUIET, MAP, Choose TWO & fills 40/40 slots', () => {
  const user40Keys = [
    'MISSING', 'WS178GP', 'CLASSIC', 'PT9475', 'TOP', '04:45', 'GCOOPER45', 'HELPFUL', 'WEIGHT', 'SMALL',
    'A', 'E', 'D', 'B', 'B', 'D', 'C', 'E', 'A', 'C',
    'A', 'B', 'B', 'C', '30', 'DROP OUT', 'ENGINEERING', 'TEACHERS', 'SIGNIFICANT', 'EXAMS',
    'UNIVERSITY', 'LOBBY', 'WALL', 'ANGLES', 'SHARP', 'THINNER', 'SPORT', 'SHOWROOMS', 'ENERGY', 'PEAKED'
  ].join('\n');

  const parsed = parseAnswerKeyText(user40Keys);
  assert.equal(parsed.size, 40, 'Must parse all 40 lines cleanly without dropping or shifting at 04:45');
  assert.equal(parsed.get(4), 'PT9475', 'Q4 must NOT be overwritten by 04:45');
  assert.equal(parsed.get(6), '04:45', 'Q6 must stay exact time "04:45"');
  assert.equal(parsed.get(25), '30');
  assert.equal(parsed.get(40), 'PEAKED');

  // Tricky bare answers: NO, NORTH, QUIET, QUARTER, MAP, SUMMARY, 15 minutes, 6.30, 14-16
  const trickyBare = ['NO', 'NORTH', 'QUIET', '15 minutes', 'MAP', '6.30', '14-16', 'SUMMARY'].join('\n');
  const parsedTricky = parseAnswerKeyText(trickyBare);
  assert.equal(parsedTricky.size, 8);
  assert.deepEqual(
    Array.from(parsedTricky.values()),
    ['NO', 'NORTH', 'QUIET', '15 minutes', 'MAP', '6.30', '14-16', 'SUMMARY']
  );

  // Horizontal tab row & CRLF/CR newlines & 4-col Word table
  const crOnly = 'MISSING\rWS178GP\r04:45\rPEAKED';
  assert.equal(parseAnswerKeyText(crOnly).size, 4);
  const horizontalRow = 'MISSING\tWS178GP\t04:45\t30\tPEAKED';
  assert.equal(parseAnswerKeyText(horizontalRow).size, 5);
  const fourColTable = '1\tMISSING\t21\tA\n2\tWS178GP\t22\tB';
  const parsedTable = parseAnswerKeyText(fourColTable);
  assert.equal(parsedTable.get(1), 'MISSING');
  assert.equal(parsedTable.get(21), 'A');
  assert.equal(parsedTable.get(22), 'B');

  // Apply user40Keys to a 37-card / 40-slot test (with 15-16, 17-18, 19-20 Choose TWO MCQs)
  const testQuestions = [];
  for (let n = 1; n <= 10; n += 1) {
    testQuestions.push({ id: `q_${n}`, trackIdx: 0, type: 'fill', blankNum: n, questionNumber: n, options: [], correctAnswer: '' });
  }
  for (let n = 11; n <= 14; n += 1) {
    testQuestions.push({ id: `q_${n}`, trackIdx: 1, type: 'map_diagram', questionNumber: n, options: ['A', 'B', 'C', 'D', 'E', 'F'], correctAnswer: '' });
  }
  for (const [s, e] of [[15, 16], [17, 18], [19, 20]]) {
    testQuestions.push({
      id: `q_${s}_${e}`,
      trackIdx: 1,
      type: 'mcq',
      questionNumber: s,
      questionEndNumber: e,
      requiredSelections: 2,
      options: ['A opt', 'B opt', 'C opt', 'D opt', 'E opt'],
      correctAnswer: '',
      correctAnswers: []
    });
  }
  for (let n = 21; n <= 24; n += 1) {
    testQuestions.push({ id: `q_${n}`, trackIdx: 2, type: 'mcq', questionNumber: n, requiredSelections: 1, options: ['A x', 'B y', 'C z'], correctAnswer: '', correctAnswers: [] });
  }
  for (let n = 25; n <= 40; n += 1) {
    testQuestions.push({ id: `q_${n}`, trackIdx: n <= 30 ? 2 : 3, type: 'fill', blankNum: n, questionNumber: n, options: [], correctAnswer: '' });
  }

  const applied = applyAnswerKeyTextToQuestions(user40Keys, testQuestions, 'trackIdx', 0, { allScopes: true });
  assert.equal(applied.matchedCount, 37, 'All 37 question cards updated');
  assert.equal(applied.matchedSlots, 40, 'All 40 IELTS question slots filled');
  assert.equal(applied.totalSlots, 40);
  assert.equal(applied.updated.find(q => q.id === 'q_6').correctAnswer, '04:45');
  assert.deepEqual(applied.updated.find(q => q.id === 'q_15_16').correctAnswers, ['B opt', 'D opt']);
  assert.deepEqual(applied.updated.find(q => q.id === 'q_17_18').correctAnswers, ['C opt', 'E opt']);
  assert.deepEqual(applied.updated.find(q => q.id === 'q_19_20').correctAnswers, ['A opt', 'C opt']);
  assert.equal(applied.updated.find(q => q.id === 'q_25').correctAnswer, '30');
  assert.equal(applied.updated.find(q => q.id === 'q_40').correctAnswer, 'PEAKED');

  // Verify ExamBuilder single-skill tab header uses countExamQuestionSlots (40 câu) instead of .length (37 câu)
  const builderSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/ExamBuilder.jsx'), 'utf8');
  assert.equal(
    /2\. Nội Dung & Câu Hỏi (?:Listening|Reading) \(\$\{testForm\.(?:listening|reading)\?\.questions\?\.length/.test(builderSrc),
    false,
    'ExamBuilder single-skill tab must use countExamQuestionSlots, never raw .questions.length'
  );
});

test('VIỆC 3: Ma Trận Hạn Nộp counts studentUsernames accurately & avoids duplicate "Lớp Lớp"', () => {
  assert.equal(formatClassDisplayName('Lớp 246'), 'Lớp 246');
  assert.equal(formatClassDisplayName('lớp 357 (1)'), 'lớp 357 (1)');
  assert.equal(formatClassDisplayName('246'), 'Lớp 246');
  assert.equal(formatClassDisplayName('  '), 'Lớp học');

  const usersDb = {
    teacher_nhu: { username: 'teacher_nhu', name: 'Ms. Như', role: 'teacher' },
    hv_an: { username: 'hv_an', name: 'An Nguyễn', role: 'student' },
    hv_binh: { username: 'hv_binh', name: 'Bình Trần', role: 'student' },
    hv_chi: { username: 'hv_chi', name: 'Chi Lê', role: 'student' }
  };

  const classesDb = {
    cls_246: { id: 'cls_246', name: 'Lớp 246', studentUsernames: ['hv_an'] },
    cls_357: { id: 'cls_357', name: 'Lớp 357 (1)', studentUsernames: ['HV_BINH', 'hv_chi', 'deleted_ghost'] }
  };

  const officialStudents = Object.values(usersDb).filter(u => u.role === 'student');
  assert.equal(countClassOfficialStudents(classesDb.cls_246, officialStudents), 1);
  assert.equal(countClassOfficialStudents(classesDb.cls_357, officialStudents), 2);

  const tests = [
    {
      id: 't_read_1',
      title: 'Reading SHW 1',
      visibility: 'public',
      testMode: 'single_skill',
      focusSkill: 'reading',
      assignedClassIds: ['cls_246'],
      scheduleMode: 'deadline_lock',
      openAt: '2026-12-01T01:00:00.000Z',
      dueAt: '2026-12-20T16:59:00.000Z',
      reading: {
        passages: [{ title: 'P1', passageText: 'Sample reading passage' }],
        questions: [{ id: 'rq_1', type: 'mcq', question: 'Q1', options: ['A', 'B'], correctAnswer: 'A', passageIdx: 0 }]
      }
    }
  ];

  const matrix246 = computeClassDeadlineMatrix({
    selectedClassId: 'cls_246',
    classesDb,
    studentAccounts: officialStudents,
    tests,
    attempts: [],
    nowMs: Date.parse('2026-12-05T10:00:00.000Z')
  });

  assert.equal(matrix246.rows.length, 1, 'Lớp 246 must list 1 student, not 0');
  assert.equal(matrix246.summary.studentCount, 1);
  assert.equal(matrix246.rows[0].student.username, 'hv_an');
  assert.equal(matrix246.columns.length, 1);

  const matrix357 = computeClassDeadlineMatrix({
    selectedClassId: 'cls_357',
    classesDb,
    studentAccounts: officialStudents,
    tests,
    attempts: [],
    nowMs: Date.parse('2026-12-05T10:00:00.000Z')
  });
  assert.equal(matrix357.rows.length, 2, 'Lớp 357 (1) must list 2 valid students');
  assert.equal(matrix357.summary.studentCount, 2);

  const analysis246 = computeClassItemAnalysis({
    selectedClassId: 'cls_246',
    classesDb,
    studentAccounts: officialStudents,
    tests,
    attempts: [
      {
        id: 'att_1',
        studentId: 'hv_an',
        testId: 't_read_1',
        submittedAt: '2026-12-05T09:00:00.000Z',
        answers: { rq_1: 'B' }
      },
      {
        id: 'att_other',
        studentId: 'hv_binh',
        testId: 't_read_1',
        submittedAt: '2026-12-05T09:00:00.000Z',
        answers: { rq_1: 'B' }
      }
    ]
  });
  assert.equal(analysis246.analyzedAttemptCount, 1, 'Item analysis for Lớp 246 must include only hv_an');
});

test('VIỆC 1 + 2 E2E Server: UPSERT_TESTS_BULK (Listening) & ASSIGN_FOLDER_CLASSES with Deadlines + VN Notification', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-3tasks-test-'));
  const tmpStateFile = path.join(tmpDir, 'sync-state.json');

  const seededState = {
    version: 10,
    catalogVersion: 2,
    liveVersion: 10,
    gameVersion: 1,
    users: {
      teacher_nhu: {
        username: 'teacher_nhu',
        name: 'Ms. Như',
        role: 'teacher',
        tokenVersion: 1,
        passwordHash: makeScryptHash('TeacherPass!2026')
      },
      hv_an: {
        username: 'hv_an',
        name: 'An Nguyễn',
        role: 'student',
        tokenVersion: 1,
        passwordHash: makeScryptHash('StudentPass!2026')
      }
    },
    classes: {
      cls_246: {
        id: 'cls_246',
        name: 'Lớp 246',
        studentUsernames: ['hv_an']
      }
    },
    tests: [
      {
        id: 't_shw_1',
        title: 'SHW Reading 1',
        visibility: 'private',
        scheduleMode: 'flexible',
        openAt: null,
        dueAt: null,
        assignedClassIds: []
      },
      {
        id: 't_shw_2',
        title: 'SHW Reading 2',
        visibility: 'private',
        scheduleMode: 'flexible',
        openAt: null,
        dueAt: null,
        assignedClassIds: []
      }
    ],
    attempts: [],
    notifications: [],
    dailyCustomFolders: [{ id: 'fld_l8', name: 'L8', tabKey: 'listening', parentId: 'listening_shw' }]
  };

  fs.writeFileSync(tmpStateFile, JSON.stringify(seededState, null, 2), 'utf8');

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

  try {
    // Login as teacher
    const loginRes = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'teacher_nhu', password: 'TeacherPass!2026' })
    });
    assert.equal(loginRes.status, 200);
    const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
    assert.ok(cookie);

    // 1. Bulk insert Listening test with empty audioUrl into custom folder L8
    const builtListening = buildDailyListeningTestObjects(
      [
        {
          id: 'd1',
          selected: true,
          title: 'Listening L8 Practice 1',
          sourceLabel: 'L8-1.pdf',
          durationMinutes: 25,
          parts: [
            {
              title: 'Part 1',
              audioUrl: '',
              transcript: 'Welcome to the library.',
              clozeText: 'Library opens at [1] am.',
              questions: [{ type: 'fill', blankNum: 1, questionNumber: 1, question: 'Opening hour', correctAnswer: '9' }]
            }
          ]
        }
      ],
      { subCategory: 'listening_shw', customFolderId: 'fld_l8' }
    );

    const bulkRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        type: 'UPSERT_TESTS_BULK',
        payload: { tests: builtListening }
      })
    });
    assert.equal(bulkRes.status, 200);
    const bulkJson = await bulkRes.json();
    assert.ok(bulkJson.snapshot.catalogVersion > 2, 'UPSERT_TESTS_BULK must bump catalogVersion');

    // 2. Assign folder with deadline_lock + openAt/dueAt in 1 single action
    // 2026-12-10T01:00:00.000Z -> 08:00 10/12/2026 (UTC+7)
    // 2026-12-15T16:59:00.000Z -> 23:59 15/12/2026 (UTC+7)
    const openAtIso = '2026-12-10T01:00:00.000Z';
    const dueAtIso = '2026-12-15T16:59:00.000Z';
    const assignRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        type: 'ASSIGN_FOLDER_CLASSES',
        payload: {
          testIds: ['t_shw_1', 't_shw_2'],
          assignedClassIds: ['cls_246'],
          mode: 'replace',
          publish: true,
          notify: true,
          folderLabel: 'SuperHomework Reading 1',
          scheduleAction: 'deadline_lock',
          scheduleMode: 'deadline_lock',
          openAt: openAtIso,
          dueAt: dueAtIso
        }
      })
    });
    assert.equal(assignRes.status, 200);

    // Fetch full state and verify both tests + single notification
    const stateRes = await fetch(`${baseUrl}/api/sync/state`, {
      headers: { Cookie: cookie }
    });
    assert.equal(stateRes.status, 200);
    const state = await stateRes.json();

    const savedL = state.tests.find(x => x.title === 'Listening L8 Practice 1');
    assert.ok(savedL);
    assert.equal(savedL.dailyCustomFolderId, 'fld_l8');
    assert.equal(savedL.listening.audioUrl, '');

    const t1 = state.tests.find(x => x.id === 't_shw_1');
    const t2 = state.tests.find(x => x.id === 't_shw_2');
    for (const t of [t1, t2]) {
      assert.equal(t.visibility, 'public');
      assert.deepEqual(t.assignedClassIds, ['cls_246']);
      assert.equal(t.scheduleMode, 'deadline_lock');
      assert.equal(t.openAt, Date.parse(openAtIso));
      assert.equal(t.dueAt, Date.parse(dueAtIso));
    }

    // Login as student hv_an (member of cls_246) to verify student receives the consolidated notification
    const stuLoginRes = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hv_an', password: 'StudentPass!2026' })
    });
    assert.equal(stuLoginRes.status, 200);
    const stuCookie = (stuLoginRes.headers.get('set-cookie') || '').split(';')[0];

    const stuStateRes = await fetch(`${baseUrl}/api/sync/state`, {
      headers: { Cookie: stuCookie }
    });
    assert.equal(stuStateRes.status, 200);
    const stuState = await stuStateRes.json();

    assert.equal(state.sentNotifications.length, 1, 'Teacher sentNotifications must contain 1 consolidated notification');
    assert.equal(stuState.notifications.length, 1, 'Student hv_an in Lớp 246 must receive 1 consolidated notification');
    const notif = stuState.notifications[0];
    assert.match(notif.message, /08:00 10\/12\/2026/, 'Notification must contain VN open time');
    assert.match(notif.message, /23:59 15\/12\/2026/, 'Notification must contain VN due time');
    assert.match(notif.message, /Lớp 246/);
    assert.equal(notif.message.includes('Lớp Lớp'), false, 'Must NOT duplicate "Lớp Lớp" prefix');

    // 3. Switch schedule to flexible (24/7) and confirm openAt/dueAt cleared + notification text
    const flexRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        type: 'ASSIGN_FOLDER_CLASSES',
        payload: {
          testIds: ['t_shw_1', 't_shw_2'],
          assignedClassIds: ['cls_246'],
          mode: 'replace',
          publish: true,
          notify: true,
          folderLabel: 'SuperHomework Reading 1',
          scheduleAction: 'flexible',
          scheduleMode: 'flexible',
          openAt: null,
          dueAt: null
        }
      })
    });
    assert.equal(flexRes.status, 200);

    const stateRes2 = await fetch(`${baseUrl}/api/sync/state`, {
      headers: { Cookie: cookie }
    });
    const state2 = await stateRes2.json();
    const t1Flex = state2.tests.find(x => x.id === 't_shw_1');
    assert.equal(t1Flex.scheduleMode, 'flexible');
    assert.equal(t1Flex.openAt, null);
    assert.equal(t1Flex.dueAt, null);

    const stuStateRes2 = await fetch(`${baseUrl}/api/sync/state`, {
      headers: { Cookie: stuCookie }
    });
    const stuState2 = await stuStateRes2.json();
    assert.match(stuState2.notifications[0].message, /Mở tự do 24\/7/);

    // 4. Hide BOTH folder tests -> folder notification must disappear immediately!
    for (const tid of ['t_shw_1', 't_shw_2']) {
      const hideRes = await fetch(`${baseUrl}/api/sync/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ type: 'TOGGLE_TEST_VISIBILITY', payload: { testId: tid } })
      });
      assert.equal(hideRes.status, 200);
    }

    const stuHiddenRes = await fetch(`${baseUrl}/api/sync/state`, { headers: { Cookie: stuCookie } });
    const stuHidden = await stuHiddenRes.json();
    assert.equal(stuHidden.notifications.length, 0, 'Notifications for hidden tests must be hidden for students');

    const teacherHiddenRes = await fetch(`${baseUrl}/api/sync/state`, { headers: { Cookie: cookie } });
    const teacherHidden = await teacherHiddenRes.json();
    assert.equal(teacherHidden.sentNotifications.length, 0, 'Hidden test notifications must also be hidden in sentNotifications');

    // 5. Un-hide t_shw_1 -> notification reappears; then rename teacher & rename test -> notification updates live!
    const unhideRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ type: 'TOGGLE_TEST_VISIBILITY', payload: { testId: 't_shw_1' } })
    });
    assert.equal(unhideRes.status, 200);

    const renameUserRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        type: 'UPSERT_USER',
        payload: {
          username: 'teacher_nhu',
          user: { username: 'teacher_nhu', name: 'Cô Như IELTS', role: 'teacher' }
        }
      })
    });
    assert.equal(renameUserRes.status, 200);

    const renameTestRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        type: 'UPSERT_TEST',
        payload: {
          test: {
            id: 't_shw_1',
            title: 'SHW Reading 1 (Bản Mới)',
            visibility: 'public',
            assignedClassIds: ['cls_246'],
            scheduleMode: 'flexible'
          }
        }
      })
    });
    assert.equal(renameTestRes.status, 200);

    const stuAfterRenameRes = await fetch(`${baseUrl}/api/sync/state`, { headers: { Cookie: stuCookie } });
    const stuAfterRename = await stuAfterRenameRes.json();
    assert.ok(stuAfterRename.notifications.length >= 1, 'Re-published test notifications must reappear');
    assert.ok(
      stuAfterRename.notifications.every(n => n.createdByName === 'Cô Như IELTS'),
      'All notifications by renamed teacher must update createdByName'
    );
    assert.ok(
      stuAfterRename.notifications.every(n => !String(n.message || '').includes('Ms. Như') && String(n.message || '').includes('Cô Như IELTS')),
      'Notification message text must replace old teacher name with new teacher name'
    );
    assert.ok(
      stuAfterRename.notifications.some(n => String(n.message || '').includes('SHW Reading 1 (Bản Mới)')),
      'Notification message must reflect renamed test title'
    );

    // 6. Delete t_shw_1 -> orphaned notification must be hidden automatically
    const delRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ type: 'DELETE_TEST', payload: { testId: 't_shw_1' } })
    });
    assert.equal(delRes.status, 200);

    const stuAfterDelRes = await fetch(`${baseUrl}/api/sync/state`, { headers: { Cookie: stuCookie } });
    const stuAfterDel = await stuAfterDelRes.json();
    assert.equal(
      stuAfterDel.notifications.some(n => n.testId === 't_shw_1'),
      false,
      'Deleted test notification must never remain visible'
    );
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
