import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  RESULT_TRANSLATE_CACHE_KEY,
  buildResultSrsCard,
  createQuickTranslateCache,
  extractContextSentence,
  fetchQuickTranslateCached,
  getWrongObjectiveQuestions,
  gradeGuidedRetryAnswers,
  isWordAlreadyInSrs,
  normalizeQuickTranslatePhrase
} from '../src/utils/resultReviewHelpers.js';
import { upsertSrsCardIntoList } from '../src/utils/srsEngine.js';

function createMemStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('Guided Retry filters only wrong/blank/partial questions and NEVER mutates original attempt', () => {
  const questions = [
    {
      id: 'q1',
      questionNumber: 1,
      type: 'tfng',
      question: '1. Bees pollinate most food crops.',
      options: ['TRUE', 'FALSE', 'NOT GIVEN'],
      correctAnswer: 'TRUE',
      passageIdx: 0
    },
    {
      id: 'q2',
      questionNumber: 2,
      type: 'fill',
      question: '2. The study lasted for ______ years.',
      correctAnswer: 'five',
      passageIdx: 0
    },
    {
      id: 'q3',
      questionNumber: 3,
      type: 'mcq',
      question: '3. Choose the correct option.',
      options: ['A. Alpha', 'B. Beta', 'C. Gamma'],
      correctAnswer: 'B. Beta',
      passageIdx: 0
    },
    {
      id: 'q4',
      questionNumber: 4,
      questionEndNumber: 5,
      type: 'mcq',
      question: '4-5. Choose TWO letters.',
      options: ['A. Solar', 'B. Wind', 'C. Coal', 'D. Gas'],
      correctAnswers: ['A. Solar', 'B. Wind'],
      passageIdx: 0
    }
  ];

  const attempt = {
    id: 'att_1',
    testId: 'test_r1',
    scores: { reading: { raw: 2, total: 5, band: 5.5 } },
    answers: {
      q1: 'TRUE',
      q2: 'three',
      q3: '',
      q4: ['A. Solar', 'C. Coal']
    }
  };
  const attemptSnapshot = JSON.stringify(attempt);

  const wrongItems = getWrongObjectiveQuestions(questions, attempt.answers, 'passageIdx');
  assert.deepEqual(wrongItems.map(i => i.question.id), ['q2', 'q3', 'q4']);
  assert.equal(wrongItems[0].dispLabel, 'Câu 2');
  assert.equal(wrongItems[2].dispLabel, 'Câu 4-5');
  assert.equal(wrongItems[2].earnedPoints, 1);
  assert.equal(wrongItems[2].maxPoints, 2);

  // Student retries: fixes q2 & q4, leaves q3 wrong
  const retryAnswers = {
    q2: 'Five',
    q3: 'A. Alpha',
    q4: ['A. Solar', 'B. Wind']
  };
  const graded = gradeGuidedRetryAnswers(wrongItems, retryAnswers);
  assert.equal(graded.fixedCount, 2);
  assert.equal(graded.totalWrongCount, 3);
  assert.equal(graded.earnedPointsTotal, 3);
  assert.equal(graded.maxPointsTotal, 4);
  assert.equal(graded.perQuestion.q2.isCorrect, true);
  assert.equal(graded.perQuestion.q3.isCorrect, false);
  assert.equal(graded.perQuestion.q4.isCorrect, true);

  // Verify zero mutation of original attempt object or scores
  assert.equal(JSON.stringify(attempt), attemptSnapshot);
});

test('Quick-Translate phrase normalizer and context sentence extractor handle punctuation and bounds', () => {
  assert.deepEqual(normalizeQuickTranslatePhrase('  "ubiquitous."  '), {
    phrase: 'ubiquitous',
    key: 'ubiquitous'
  });
  assert.deepEqual(normalizeQuickTranslatePhrase('long-term environmental impact'), {
    phrase: 'long-term environmental impact',
    key: 'long-term environmental impact'
  });
  assert.equal(normalizeQuickTranslatePhrase('one two three four five six seven'), null);
  assert.equal(normalizeQuickTranslatePhrase('12345'), null);
  assert.equal(normalizeQuickTranslatePhrase(''), null);

  const para =
    'Early maps were hand drawn. Today, satellite imaging offers an unprecedented perspective on urban sprawl. Future cities will rely on these datasets.';
  const ctx = extractContextSentence(para, 'unprecedented perspective', 280);
  assert.equal(ctx, 'Today, satellite imaging offers an unprecedented perspective on urban sprawl.');

  const longPara = `${'word '.repeat(80)}sustainable infrastructure ${'more '.repeat(80)}.`;
  const longCtx = extractContextSentence(longPara, 'sustainable infrastructure', 140);
  assert.ok(longCtx.length <= 140);
  assert.ok(longCtx.toLowerCase().includes('sustainable infrastructure'));
});

test('Quick-Translate cache deduplicates requests across casing/whitespace and persists to sessionStorage without caching errors', async () => {
  const storage = createMemStorage();
  const cache = createQuickTranslateCache({ storage, maxEntries: 5 });
  let calls = 0;

  const mockFetch = async () => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          phrase: 'urban sprawl',
          meaningVi: 'sự mở rộng đô thị tự phát',
          ipa: '/ˈɜːrbən sprɔːl/',
          usageTip: 'Dùng trong chủ đề Cities.'
        })
      };
    }
    return {
      ok: false,
      json: async () => ({ ok: false, error: 'Rate limit' })
    };
  };

  const r1 = await fetchQuickTranslateCached({
    phrase: 'Urban Sprawl',
    contextSentence: 'Urban sprawl increases commute times.',
    cache,
    fetchImpl: mockFetch
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.fromCache, false);
  assert.equal(calls, 1);

  // Same phrase with different casing & spaces -> cache hit, 0 extra fetch
  const r2 = await fetchQuickTranslateCached({
    phrase: '  urban   sprawl  ',
    cache,
    fetchImpl: mockFetch
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.fromCache, true);
  assert.equal(r2.meaningVi, 'sự mở rộng đô thị tự phát');
  assert.equal(calls, 1);

  // Fresh cache instance hydrates from sessionStorage
  assert.ok(storage.getItem(RESULT_TRANSLATE_CACHE_KEY));
  const hydratedCache = createQuickTranslateCache({ storage });
  assert.equal(hydratedCache.has('URBAN SPRAWL'), true);

  // Failed response must NEVER be cached
  const rErr = await fetchQuickTranslateCached({
    phrase: 'temporary glitch',
    cache,
    fetchImpl: mockFetch
  });
  assert.equal(rErr.ok, false);
  assert.equal(cache.has('temporary glitch'), false);
});

test('SRS card builder stores meaning, IPA, context, correct source, and blocks duplicates', () => {
  const existing = [];
  assert.equal(isWordAlreadyInSrs(existing, 'Urban Sprawl'), false);

  const card = buildResultSrsCard({
    phrase: 'urban sprawl',
    meaningVi: 'đô thị hóa lan rộng',
    ipa: '/ˈɜːrbən sprɔːl/',
    contextSentence: 'Urban sprawl increases traffic congestion.',
    skill: 'reading',
    testTitle: 'CAM 18 Reading Test 1'
  });
  assert.equal(card.source, 'exam_reading');
  assert.equal(card.context, 'Urban sprawl increases traffic congestion.');
  assert.equal(card.meaning.includes('đô thị hóa lan rộng'), true);
  assert.equal(card.meaning.includes('—'), false);

  const first = upsertSrsCardIntoList(existing, card, 1000);
  assert.equal(first.isNew, true);
  assert.equal(first.list.length, 1);
  assert.equal(isWordAlreadyInSrs(first.list, '  URBAN   SPRAWL '), true);

  const listeningCard = buildResultSrsCard({
    phrase: 'commuter train',
    meaningVi: 'tàu đi làm',
    skill: 'listening'
  });
  assert.equal(listeningCard.source, 'exam_listening');
});

test('Static contracts: Guided Retry stays local & heavy views/modals are lazy-loaded', () => {
  const root = process.cwd();
  const resultViewSrc = fs.readFileSync(path.join(root, 'src/pages/ResultView.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  const globalModalsSrc = fs.readFileSync(path.join(root, 'src/components/modals/GlobalModals.jsx'), 'utf8');
  const gameArenaSrc = fs.readFileSync(path.join(root, 'src/pages/GameArena.jsx'), 'utf8');
  const skillWsSrc = fs.readFileSync(path.join(root, 'src/components/teacher/SkillQuestionWorkspace.jsx'), 'utf8');

  // ResultView must never call UPSERT_ATTEMPT or dispatch server updates in Guided Retry
  assert.equal(resultViewSrc.includes('UPSERT_ATTEMPT'), false);
  assert.equal(resultViewSrc.includes('dispatchSyncAction'), false);
  assert.equal(resultViewSrc.includes('data-quick-translate-bar="true"'), true);
  assert.equal(resultViewSrc.includes('guided-retry-workspace'), true);

  // Lazy splits via lazyWithRetry
  for (const name of [
    'SkillPracticeHub',
    'ExamMode',
    'ResultView',
    'StudentProfile',
    'SpeakingExamRoom',
    'TeacherDashboard',
    'GameArena',
    'ExamBuilder',
    'AccountSecurityModal',
    'MailConfigModal',
    'PaymentConfigModal',
    'AdminTitleManagerModal',
    'CoverCheckoutModal',
    'RealExamPricingModal'
  ]) {
    assert.match(appSrc, new RegExp(`const\\s+${name}\\s*=\\s*lazyWithRetry\\(`), `${name} must use lazyWithRetry in App.jsx`);
  }
  assert.match(globalModalsSrc, /const\s+TeacherGradingModal\s*=\s*lazyWithRetry\(/);
  assert.match(globalModalsSrc, /const\s+GameVocabBankModal\s*=\s*lazyWithRetry\(/);
  assert.match(gameArenaSrc, /const\s+KnightDragonGame\s*=\s*lazyWithRetry\(/);
  assert.match(skillWsSrc, /const\s+AiExamExtractorPanel\s*=\s*lazyWithRetry\(/);
});
