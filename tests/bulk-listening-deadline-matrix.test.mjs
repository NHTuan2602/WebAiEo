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
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
