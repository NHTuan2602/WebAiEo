import test from 'node:test';
import assert from 'node:assert/strict';
import { matchChoiceOption, getQuestionTypesForSkill } from '../src/utils/examHelpers.js';
import {
  buildAnswerKeyMap,
  normalizeReadingAnswerValuesForQuestion,
  repairReadingPdfNumbering
} from '../src/utils/readingNumberRepair.js';
import { applyAnswerKeyTextToQuestions } from '../src/utils/clozeHelpers.js';
import {
  normalizeRawExtractedPassages,
  parseReadingWordLimit,
  isFillAnswerGroundedInPassage,
  solveReadingPassagesWithEvidence,
  finalizeExtractedReadingPassages,
  AI_TASK_MAX_TOKENS
} from '../src/utils/geminiGrader.js';

test('matchChoiceOption handles Paragraph/Section/Heading labels, trailing dots, and punctuation noise', () => {
  const paragraphOpts = ['A', 'B', 'C', 'D', 'E', 'F'];
  assert.equal(matchChoiceOption('Paragraph C', paragraphOpts), 'C');
  assert.equal(matchChoiceOption('Section D.', paragraphOpts), 'D');
  assert.equal(matchChoiceOption('(B)', paragraphOpts), 'B');

  const headings = [
    'i. Why it is necessary to explain the meaning of the word celebrity',
    'ii. The influence of non-human celebrities on societies',
    'iv. Creativity having greater value'
  ];
  assert.equal(matchChoiceOption('iv.', headings), 'iv. Creativity having greater value');
  assert.equal(matchChoiceOption('Heading ii', headings), 'ii. The influence of non-human celebrities on societies');
  assert.equal(
    matchChoiceOption('iv. Creativity having greater value.', headings),
    'iv. Creativity having greater value'
  );

  const tfng = ['YES', 'NO', 'NOT GIVEN'];
  assert.equal(matchChoiceOption('T', tfng), 'YES');
  assert.equal(matchChoiceOption('N', tfng), 'NO');
  assert.equal(matchChoiceOption('N.G.', tfng), 'NOT GIVEN');
});

test('Single-choice MCQ option containing commas or "and" is NEVER split or corrupted', () => {
  const options = [
    'A. lower cost',
    'B. speed and efficiency',
    'C. parents, teachers and students',
    'D. government regulation'
  ];

  // 1. normalizeReadingAnswerValuesForQuestion
  const norm1 = normalizeReadingAnswerValuesForQuestion(['B. speed and efficiency'], {
    type: 'mcq',
    questionNumber: 27,
    options
  });
  assert.equal(norm1.correctAnswer, 'B. speed and efficiency');
  assert.deepEqual(norm1.correctAnswers, ['B. speed and efficiency']);

  const norm2 = normalizeReadingAnswerValuesForQuestion(['C. parents, teachers and students'], {
    type: 'mcq',
    questionNumber: 28,
    options
  });
  assert.equal(norm2.correctAnswer, 'C. parents, teachers and students');
  assert.deepEqual(norm2.correctAnswers, ['C. parents, teachers and students']);

  // 2. normalizeRawExtractedPassages
  const passages = normalizeRawExtractedPassages(
    [
      {
        title: 'Passage 3',
        passageText: 'Sample text',
        questions: [
          {
            questionNumber: 27,
            type: 'mcq',
            question: '27. What is the main advantage mentioned?',
            options,
            correctAnswer: 'B. speed and efficiency'
          },
          {
            questionNumber: 28,
            type: 'mcq',
            question: '28. Who benefits most?',
            options,
            correctAnswer: 'C. parents, teachers and students'
          }
        ]
      }
    ],
    getQuestionTypesForSkill('reading')
  );
  assert.equal(passages[0].questions[0].correctAnswer, 'B. speed and efficiency');
  assert.deepEqual(passages[0].questions[0].correctAnswers, ['B. speed and efficiency']);
  assert.equal(passages[0].questions[1].correctAnswer, 'C. parents, teachers and students');
  assert.deepEqual(passages[0].questions[1].correctAnswers, ['C. parents, teachers and students']);

  // 3. applyAnswerKeyTextToQuestions
  const { updated } = applyAnswerKeyTextToQuestions(
    '27. B. speed and efficiency',
    [
      {
        id: 'q27',
        questionNumber: 27,
        type: 'mcq',
        question: '27. What is the main advantage?',
        options,
        correctAnswer: '',
        requiredSelections: 1
      }
    ]
  );
  assert.equal(updated[0].correctAnswer, 'B. speed and efficiency');
  assert.deepEqual(updated[0].correctAnswers, ['B. speed and efficiency']);
  assert.equal(updated[0].requiredSelections, 1);
});

test('buildAnswerKeyMap + repairReadingPdfNumbering maps range keys ("11-12", questionEndNumber, "B and E") accurately', () => {
  const keyMap = buildAnswerKeyMap([
    { questionNumber: '11-12', answers: ['B', 'E'] },
    { questionNumber: 13, answers: ['TRUE'] },
    { questionNumber: 21, questionEndNumber: 22, answers: ['A and D'] }
  ]);

  assert.deepEqual(keyMap.get(11), ['B']);
  assert.deepEqual(keyMap.get(12), ['E']);
  assert.deepEqual(keyMap.get(13), ['TRUE']);
  assert.deepEqual(keyMap.get(21), ['A']);
  assert.deepEqual(keyMap.get(22), ['D']);

  const { passages } = repairReadingPdfNumbering(
    [
      {
        title: 'Passage 1',
        passageText: 'Long passage text...',
        questions: [
          {
            questionNumber: 11,
            questionEndNumber: 12,
            type: 'mcq',
            question: 'Questions 11-12 Choose TWO letters, A-E.',
            options: ['A. First', 'B. Second', 'C. Third', 'D. Fourth', 'E. Fifth'],
            requiredSelections: 2,
            correctAnswer: 'A. First',
            correctAnswers: ['A. First', 'C. Third']
          },
          {
            questionNumber: 13,
            type: 'tfng',
            question: '13. Sample statement',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            correctAnswer: 'FALSE'
          }
        ]
      }
    ],
    { answerKey: keyMap }
  );

  assert.deepEqual(passages[0].questions[0].correctAnswers, ['B. Second', 'E. Fifth']);
  assert.equal(passages[0].questions[0].correctAnswer, 'B. Second');
  assert.equal(passages[0].questions[1].correctAnswer, 'TRUE');
});

test('parseReadingWordLimit and isFillAnswerGroundedInPassage enforce IELTS exact-word rules', () => {
  assert.deepEqual(parseReadingWordLimit('ONE WORD ONLY'), { maxWords: 1, allowNumber: false });
  assert.deepEqual(parseReadingWordLimit('NO MORE THAN TWO WORDS AND/OR A NUMBER'), { maxWords: 2, allowNumber: true });

  const passage =
    'Archaeologists excavated ancient pottery along the northern riverbank in 1984. The well-preserved kilns produced glazed bowls for local merchants.';
  assert.equal(isFillAnswerGroundedInPassage('pottery', passage), true);
  assert.equal(isFillAnswerGroundedInPassage('well-preserved kilns', passage), true);
  assert.equal(isFillAnswerGroundedInPassage('ceramics', passage), false);
});

test('finalizeExtractedReadingPassages preserves authoritative Answer Key and runs evidence-grounded solver ONLY for missing keys', async () => {
  const samplePassageText =
    'Paragraph A: In the 19th century, urban planners introduced public parks to improve hygiene and provide fresh air for factory workers. ' +
    'Paragraph B: However, funding declined sharply after 1920 when municipal budgets shifted toward highways and industrial docks. ' +
    'Paragraph C: Today, botanists study urban soil microbes inside historic gardens to restore native pollinators.';

  const invokedTasks = [];
  const mockInvokeAi = async ({ taskType, promptText }) => {
    invokedTasks.push({ taskType, promptText });
    return {
      parsed: {
        answers: [
          // Q1 is already in authoritative key (should NOT even be asked, and even if returned, must NEVER overwrite key!)
          { questionNumber: 1, evidenceQuote: 'ignored', answer: 'FALSE' },
          // Q2 is missing key -> solver fixes wrong initial guess "NOT GIVEN" to "FALSE"
          {
            questionNumber: 2,
            evidenceQuote: 'funding declined sharply after 1920 when municipal budgets shifted toward highways',
            answer: 'FALSE'
          },
          // Q3 fill blank missing key -> solver returns grounded 1-word answer "microbes"
          {
            questionNumber: 3,
            evidenceQuote: 'botanists study urban soil microbes inside historic gardens',
            answer: 'microbes'
          },
          // Q4 fill blank -> solver hallucinates 3 words violating ONE WORD ONLY -> must be rejected in favor of grounded original
          {
            questionNumber: 4,
            evidenceQuote: 'urban planners introduced public parks to improve hygiene',
            answer: 'better public hygiene'
          },
          // Q5 matching_information -> solver returns "Paragraph B" -> canonicalized to "B"
          {
            questionNumber: 5,
            evidenceQuote: 'funding declined sharply after 1920',
            answer: 'Paragraph B'
          }
        ]
      }
    };
  };

  const authoritativeKey = buildAnswerKeyMap([{ questionNumber: 1, answers: ['TRUE'] }]);

  const result = await finalizeExtractedReadingPassages({
    passages: [
      {
        title: 'Urban Parks History',
        passageText: samplePassageText,
        clozeText: 'Write ONE WORD ONLY from the passage.\nBotanists examine {{3}} in gardens and planners wanted {{4}}.',
        questions: [
          {
            questionNumber: 1,
            type: 'tfng',
            question: '1. Public parks were created in the 19th century.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            correctAnswer: 'NOT GIVEN'
          },
          {
            questionNumber: 2,
            type: 'tfng',
            question: '2. Park funding increased after 1920.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            correctAnswer: 'NOT GIVEN'
          },
          {
            questionNumber: 3,
            blankNum: 3,
            type: 'fill',
            wordLimit: 'ONE WORD ONLY',
            question: '3. Botanists examine ____ in gardens.',
            options: [],
            correctAnswer: 'bacteria'
          },
          {
            questionNumber: 4,
            blankNum: 4,
            type: 'fill',
            wordLimit: 'ONE WORD ONLY',
            question: '4. Planners wanted ____.',
            options: [],
            correctAnswer: 'hygiene'
          },
          {
            questionNumber: 5,
            type: 'matching_information',
            question: '5. A mention of reduced financial support.',
            options: ['A', 'B', 'C'],
            correctAnswer: 'A'
          }
        ]
      }
    ],
    answerKey: authoritativeKey,
    apiKey: 'mock-key',
    solveMissingWithAi: true,
    _invokeAi: mockInvokeAi
  });

  assert.equal(invokedTasks.length, 1);
  assert.equal(invokedTasks[0].taskType, 'solve_reading');
  assert.equal(AI_TASK_MAX_TOKENS.solve_reading, 8192);
  // Q1 was covered by authoritative key, so it must NOT be sent inside the QUESTIONS TO SOLVE block
  const questionsBlock = invokedTasks[0].promptText.split('--- QUESTIONS TO SOLVE ---')[1]?.split('--- END QUESTIONS ---')[0] || '';
  assert.doesNotMatch(questionsBlock, /"questionNumber": 1\b/);
  assert.match(questionsBlock, /"questionNumber": 2\b/);

  const qs = result.passages[0].questions;
  assert.equal(qs[0].correctAnswer, 'TRUE', 'Authoritative key must always override inline AI guess and never be overwritten by solver');
  assert.equal(qs[1].correctAnswer, 'FALSE', 'Solver must correct wrong TFNG guess when no printed key exists');
  assert.equal(qs[2].correctAnswer, 'microbes', 'Solver must replace ungrounded synonym "bacteria" with exact passage word "microbes"');
  assert.equal(qs[3].correctAnswer, 'hygiene', 'Solver candidate violating ONE WORD ONLY must be rejected in favor of grounded valid answer');
  assert.equal(qs[4].correctAnswer, 'B', 'Solver "Paragraph B" must normalize cleanly to canonical option "B"');
});

test('solveReadingPassagesWithEvidence skips AI call completely when all questions are covered by authoritative Answer Key', async () => {
  let called = 0;
  const key = buildAnswerKeyMap([
    { questionNumber: 1, answers: ['TRUE'] },
    { questionNumber: 2, answers: ['hygiene'] }
  ]);
  const out = await solveReadingPassagesWithEvidence({
    apiKey: 'mock-key',
    passages: [
      {
        title: 'Test',
        passageText: 'A'.repeat(250),
        questions: [
          { questionNumber: 1, type: 'tfng', options: ['TRUE', 'FALSE', 'NOT GIVEN'], correctAnswer: 'TRUE' },
          { questionNumber: 2, type: 'fill', options: [], correctAnswer: 'hygiene' }
        ]
      }
    ],
    answerKey: key,
    _invokeAi: async () => {
      called += 1;
      return { parsed: { answers: [] } };
    }
  });
  assert.equal(called, 0);
  assert.equal(out[0].questions[0].correctAnswer, 'TRUE');
  assert.equal(out[0].questions[1].correctAnswer, 'hygiene');
});
