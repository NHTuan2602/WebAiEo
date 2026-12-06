import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  computeStudentProfileStats,
  getDailyReadingRawStats,
  isDailyReadingRawOnlyAttempt
} from '../src/utils/examHelpers.js';
import {
  createEmptySingleSkillTestForm,
  isDailyWritingTest,
  normalizeExamConfig
} from '../src/constants/seedData.js';
import {
  createPersistentSyncStore,
  enforceDailyWritingAntiCheatOnTest,
  reconcileDailyWritingAntiCheatInStore
} from '../syncPlugin.js';

test('VIỆC 1 & 2: Daily Reading 13/13 does NOT inflate Thực Chiến Mock Test Band or Overall TB', () => {
  const attempts = [
    // Legacy Daily Reading attempt that previously stored band: 9.0 and overallBand: 9.0
    {
      id: 'att-dr-1',
      testMode: 'single_skill',
      focusSkill: 'reading',
      examCategory: 'daily_zone',
      testTitle: 'Reading Passage 1 (13 câu)',
      teacherGraded: true,
      overallBand: 9.0,
      scores: {
        reading: { raw: 13, total: 13, band: 9.0 }
      }
    },
    // New Daily Reading attempt with band: null
    {
      id: 'att-dr-2',
      testMode: 'single_skill',
      focusSkill: 'reading',
      examCategory: 'daily_zone',
      testTitle: 'Reading Passage 2 (14 câu)',
      teacherGraded: true,
      overallBand: null,
      scores: {
        reading: { raw: 11, total: 14, band: null }
      }
    },
    // Daily Listening (full 40q) -> keeps Band normally in Daily Zone, must NOT mix into Mock Test
    {
      id: 'att-dl-1',
      testMode: 'single_skill',
      focusSkill: 'listening',
      examCategory: 'daily_zone',
      testTitle: 'Daily Listening Full Test',
      teacherGraded: true,
      overallBand: 7.5,
      scores: {
        listening: { raw: 33, total: 40, band: 7.5 }
      }
    },
    // Daily Writing -> keeps Band normally in Daily Zone, must NOT mix into Mock Test
    {
      id: 'att-dw-1',
      testMode: 'single_skill',
      focusSkill: 'writing',
      examCategory: 'daily_zone',
      testTitle: 'Daily Writing Task 1',
      teacherGraded: true,
      overallBand: 6.5,
      scores: {
        writing: { task1Band: 6.5, task2Band: null, overallBand: 6.5 }
      }
    },
    // Thực Chiến Mock Test -> ONLY this counts toward Mock Test Band Cao Nhất & Overall TB
    {
      id: 'att-mock-1',
      testMode: 'full_exam',
      focusSkill: null,
      examCategory: 'real_exam',
      testTitle: 'IELTS Mock Test 01',
      teacherGraded: true,
      overallBand: 6.0,
      scores: {
        listening: { raw: 21, total: 40, band: 5.5 },
        reading: { raw: 25, total: 40, band: 6.0 },
        writing: { task1Band: 6.0, task2Band: 6.5, overallBand: 6.5 }
      }
    }
  ];

  // Daily Reading helper checks
  assert.equal(isDailyReadingRawOnlyAttempt(attempts[0]), true);
  assert.equal(isDailyReadingRawOnlyAttempt(attempts[2]), false);
  assert.equal(isDailyReadingRawOnlyAttempt(attempts[4]), false);
  assert.deepEqual(getDailyReadingRawStats(attempts[0]), {
    raw: 13,
    total: 13,
    pct: 100,
    shortLabel: '13/13',
    label: '13/13 câu',
    fullLabel: '13/13 câu (100%)'
  });

  const stats = computeStudentProfileStats(attempts, { isTeacherViewer: false });

  // Thực Chiến Mock Test stats must NEVER be polluted by Daily Reading 9.0 or Daily Listening 7.5
  assert.equal(stats.mockTest.totalAttempts, 1);
  assert.equal(stats.mockTest.highestBand, 6.0);
  assert.equal(stats.mockTest.overallAvg, '6.0');
  assert.equal(stats.mockTest.avgListening, '5.5');
  assert.equal(stats.mockTest.avgReading, '6.0');
  assert.equal(stats.mockTest.avgWriting, '6.5');

  // Daily Zone stats separated cleanly by skill
  assert.equal(stats.dailyZone.totalAttempts, 4);
  assert.equal(stats.dailyZone.reading.count, 2);
  assert.equal(stats.dailyZone.reading.totalRaw, 24);
  assert.equal(stats.dailyZone.reading.totalPossible, 27);
  assert.equal(stats.dailyZone.reading.avgPct, 89);
  assert.equal(stats.dailyZone.reading.bestShortLabel, '13/13');
  assert.equal(stats.dailyZone.reading.bestLabel, '13/13 câu');
  // Daily Listening & Daily Writing keep standard Band
  assert.equal(stats.dailyZone.listening.avgBand, '7.5');
  assert.equal(stats.dailyZone.listening.bestBand, 7.5);
  assert.equal(stats.dailyZone.writing.avgBand, '6.5');
  assert.equal(stats.dailyZone.writing.bestBand, 6.5);
});

test('VIỆC 1: Student with ONLY Daily Reading attempts has null Mock Test Band (no phantom 9.0)', () => {
  const onlyDailyReading = [
    {
      id: 'att-dr-only',
      testMode: 'single_skill',
      focusSkill: 'reading',
      teacherGraded: true,
      overallBand: 9.0,
      scores: { reading: { raw: 13, total: 13, band: 9.0 } }
    }
  ];
  const stats = computeStudentProfileStats(onlyDailyReading);
  assert.equal(stats.mockTest.totalAttempts, 0);
  assert.equal(stats.mockTest.highestBand, null);
  assert.equal(stats.mockTest.overallAvg, null);
  assert.equal(stats.mockTest.avgReading, null);
  assert.equal(stats.dailyZone.reading.bestLabel, '13/13 câu');
});

test('VIỆC 3: Daily Writing (legacy, newly created, bulk-created, and boot migration) enforces Anti-Cheat ON', () => {
  // 1. Legacy Daily Writing test stored in JSON with antiCheatEnabled: false (no explicit teacher opt-out)
  const legacyDailyWriting = {
    id: 'test-dw-legacy',
    title: 'Daily Writing Task 1 Old',
    testMode: 'single_skill',
    focusSkill: 'writing',
    examCategory: 'daily_zone',
    antiCheatEnabled: false,
    allowInternalCopyPaste: true
  };
  assert.equal(isDailyWritingTest(legacyDailyWriting), true);
  const legacyCfg = normalizeExamConfig(legacyDailyWriting);
  assert.equal(legacyCfg.antiCheatEnabled, true);
  assert.equal(legacyCfg.allowInternalCopyPaste, false);

  // 2. Explicit teacher toggle-off is still respected
  const teacherOptOut = {
    ...legacyDailyWriting,
    antiCheatEnabled: false,
    antiCheatExplicitlyDisabled: true
  };
  assert.equal(normalizeExamConfig(teacherOptOut).antiCheatEnabled, false);

  // 3. Newly created Daily Writing form via createEmptySingleSkillTestForm
  const newDailyW1 = createEmptySingleSkillTestForm('writing', { writingTaskScope: 'task1' });
  assert.equal(newDailyW1.antiCheatEnabled, true);
  assert.equal(newDailyW1.allowInternalCopyPaste, false);
  const newDailyReading = createEmptySingleSkillTestForm('reading');
  assert.equal(newDailyReading.antiCheatEnabled, false);

  // 4. Bulk AI Daily Writing Task 1 & Task 2 builders (verified via source check since pdfjs ?url is Vite-only)
  const bulkSrc = fs.readFileSync(path.resolve('src/utils/dailyWritingBulkAi.js'), 'utf8');
  assert.equal(bulkSrc.includes('antiCheatEnabled: false'), false, 'Bulk Daily Writing builders must NOT hardcode antiCheatEnabled: false');
  const antiCheatTrueMatches = bulkSrc.match(/antiCheatEnabled:\s*true/g) || [];
  assert.ok(antiCheatTrueMatches.length >= 2, 'Both Task 1 and Task 2 bulk builders must set antiCheatEnabled: true');

  // 5. Server syncPlugin boot migration upgrades legacy Daily Writing tests & keeps Daily Reading band null
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-test-'));
  const persistFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  try {
    const seedSnapshot = {
      version: 10,
      catalogVersion: 2,
      tests: [
        legacyDailyWriting,
        {
          id: 'test-dr-13',
          title: 'Daily Reading 13q',
          testMode: 'single_skill',
          focusSkill: 'reading',
          examCategory: 'daily_zone',
          antiCheatEnabled: false,
          reading: {
            questions: Array.from({ length: 13 }, (_, i) => ({
              id: `q${i + 1}`,
              type: 'tfng',
              passageIdx: 0,
              correctAnswer: 'TRUE'
            }))
          }
        }
      ],
      attempts: [
        {
          id: 'att-legacy-dr-13',
          testId: 'test-dr-13',
          studentId: 'stu1',
          testMode: 'single_skill',
          focusSkill: 'reading',
          teacherGraded: true,
          overallBand: 9.0,
          answers: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`q${i + 1}`, 'TRUE'])),
          scores: { reading: { raw: 13, total: 13, band: 9.0 } }
        }
      ]
    };
    fs.writeFileSync(persistFile, JSON.stringify(seedSnapshot), 'utf8');

    const { store } = createPersistentSyncStore(persistFile);
    const migratedDw = store.tests.find(t => t.id === 'test-dw-legacy');
    assert.equal(migratedDw.antiCheatEnabled, true);
    assert.equal(migratedDw.allowInternalCopyPaste, false);

    // Daily Reading attempt repaired on boot: keeps 13/13 raw, removes Band conversion
    const repairedDrAtt = store.attempts.find(a => a.id === 'att-legacy-dr-13');
    assert.equal(repairedDrAtt.scores.reading.raw, 13);
    assert.equal(repairedDrAtt.scores.reading.total, 13);
    assert.equal(repairedDrAtt.scores.reading.band, null);
    assert.equal(repairedDrAtt.overallBand, null);
    assert.equal(repairedDrAtt.teacherGraded, true);

    // Idempotency check
    assert.equal(reconcileDailyWritingAntiCheatInStore(store), false);
    assert.equal(enforceDailyWritingAntiCheatOnTest(teacherOptOut).changed, false);
    if (store._gcTimer) clearInterval(store._gcTimer);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
