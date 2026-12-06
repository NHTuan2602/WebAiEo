import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  extractRomanHeadingsListFromText,
  groupQuestionsForRendering,
  repairMatchingHeadingsOptionsForPassage
} from '../src/utils/examUiHelpers.js';
import { createPersistentSyncStore } from '../syncPlugin.js';

test('extractRomanHeadingsListFromText parses multi-line wrapped & inline List of Headings', () => {
  const multiline = `Choose the correct heading for each paragraph from the list of headings below.
List of Headings
i. Why it is necessary to explain the meaning of the word
celebrity
ii. The influence of non-human celebrities on societies
iii. The impact of broadcasting on concepts of celebrity
iv. Creativity having greater value`;

  const res1 = extractRomanHeadingsListFromText(multiline);
  assert.equal(res1.headings.length, 4);
  assert.equal(res1.headings[0], 'i. Why it is necessary to explain the meaning of the word celebrity');
  assert.equal(res1.headings[3], 'iv. Creativity having greater value');
  assert.match(res1.cleanedText, /Choose the correct heading/i);

  const inline = 'Choose the correct heading. List of Headings: i. First idea; ii. Second idea; iii. Third idea';
  const res2 = extractRomanHeadingsListFromText(inline);
  assert.equal(res2.headings.length, 3);
  assert.equal(res2.headings[1], 'ii. Second idea');
});

test('repairMatchingHeadingsOptionsForPassage upgrades bare Roman options into wordBoxGroup with full headings', () => {
  const bareQuestions = [
    {
      id: 'q14',
      questionNumber: 14,
      type: 'matching_headings',
      instruction:
        'Choose the correct heading for each paragraph from the list of headings below.\nList of Headings:\ni. First heading text\nii. Second heading text\niii. Third heading text\niv. Fourth heading text',
      question: 'Paragraph A',
      options: ['i', 'ii', 'iii', 'iv'],
      correctAnswer: 'IV'
    },
    {
      id: 'q15',
      questionNumber: 15,
      type: 'matching_headings',
      question: 'Paragraph B',
      options: ['i', 'ii', 'iii', 'iv'],
      correctAnswer: 'ii'
    },
    {
      id: 'q16',
      questionNumber: 16,
      type: 'matching_headings',
      question: 'Paragraph C',
      options: ['i', 'ii', 'iii', 'iv'],
      correctAnswer: 'i'
    }
  ];

  const repaired = repairMatchingHeadingsOptionsForPassage(bareQuestions, '');
  assert.equal(repaired[0].options.length, 4);
  assert.equal(repaired[0].options[0], 'i. First heading text');
  assert.equal(repaired[0].correctAnswer, 'iv. Fourth heading text');
  assert.equal(repaired[1].correctAnswer, 'ii. Second heading text');

  const grouped = groupQuestionsForRendering(repaired, 13);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].kind, 'wordBoxGroup', 'Matching Headings with full text must render as wordBoxGroup, never bare matrix');
  assert.equal(grouped[0].options.length, 4);
});

test('Server boot idempotently repairs Reading 10 (A study of western celebrity) missing headings & 13 answer keys', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-reading10-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const brokenReading10 = {
    version: 5,
    catalogVersion: 3,
    seeded: true,
    tests: [
      {
        id: 'test-reading-10',
        title: 'Reading 10 - A study of western celebrity',
        testMode: 'single_skill',
        focusSkill: 'reading',
        reading: {
          passages: [
            {
              title: 'A study of western celebrity',
              passageText:
                'In our celebrity-obsessed culture, TV shows, internet blogs, and even newspapers are often full of the latest news, gossip and scandals about current celebrities.\n\nA. It seems that our current society...'
            }
          ],
          questions: [
            { id: 'q14', questionNumber: 14, passageIdx: 0, type: 'matching_headings', question: 'Paragraph A', options: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], correctAnswer: '' },
            { id: 'q15', questionNumber: 15, passageIdx: 0, type: 'matching_headings', question: 'Paragraph B', options: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], correctAnswer: '' },
            { id: 'q16', questionNumber: 16, passageIdx: 0, type: 'matching_headings', question: 'Paragraph C', options: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], correctAnswer: '' },
            { id: 'q17', questionNumber: 17, passageIdx: 0, type: 'matching_headings', question: 'Paragraph D', options: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], correctAnswer: '' },
            { id: 'q18', questionNumber: 18, passageIdx: 0, type: 'matching_headings', question: 'Paragraph E', options: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], correctAnswer: '' },
            { id: 'q19', questionNumber: 19, passageIdx: 0, type: 'matching_headings', question: 'Paragraph F', options: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], correctAnswer: '' },
            { id: 'q20', questionNumber: 20, passageIdx: 0, type: 'matching_headings', question: 'Paragraph G', options: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], correctAnswer: '' },
            { id: 'q21', questionNumber: 21, passageIdx: 0, type: 'matching_features', question: 'Statement 21', options: ['A Ancient Rome', 'B Medieval Europe', 'C Renaissance', 'D 18th Century'], correctAnswer: '' },
            { id: 'q22', questionNumber: 22, passageIdx: 0, type: 'matching_features', question: 'Statement 22', options: ['A Ancient Rome', 'B Medieval Europe', 'C Renaissance', 'D 18th Century'], correctAnswer: '' },
            { id: 'q23', questionNumber: 23, passageIdx: 0, type: 'matching_features', question: 'Statement 23', options: ['A Ancient Rome', 'B Medieval Europe', 'C Renaissance', 'D 18th Century'], correctAnswer: '' },
            { id: 'q24', questionNumber: 24, passageIdx: 0, type: 'fill', question: '24. Blank one', options: [], correctAnswer: '' },
            { id: 'q25', questionNumber: 25, passageIdx: 0, type: 'fill', question: '25. Blank two', options: [], correctAnswer: '' },
            { id: 'q26', questionNumber: 26, passageIdx: 0, type: 'fill', question: '26. Blank three', options: [], correctAnswer: '' }
          ]
        }
      }
    ]
  };
  fs.writeFileSync(dataFile, JSON.stringify(brokenReading10, null, 2));

  try {
    const boot1 = createPersistentSyncStore(dataFile);
    assert.equal(boot1.store.catalogVersion, 4, 'catalogVersion must bump when broken test is repaired on boot');
    const fixed = boot1.store.tests.find(t => t.id === 'test-reading-10');
    const qs = fixed.reading.questions;

    // All 7 heading questions now have full 10-item List of Headings and exact keys X, VI, V, II, IV, VIII, III
    assert.equal(qs[0].options.length, 10);
    assert.equal(qs[0].options[0], 'i. Why it is necessary to explain the meaning of the word celebrity');
    assert.equal(qs[0].options[9], 'x. The original definition of celebrity');
    assert.equal(qs[0].correctAnswer, 'x. The original definition of celebrity');
    assert.equal(qs[1].correctAnswer, 'vi. The advantages of celebrity status in the ancient world');
    assert.equal(qs[2].correctAnswer, 'v. Admiration for physical achievement');
    assert.equal(qs[3].correctAnswer, 'ii. The influence of non-human celebrities on societies');
    assert.equal(qs[4].correctAnswer, 'iv. Creativity having greater value');
    assert.equal(qs[5].correctAnswer, 'viii. Literacy and widespread celebrity');
    assert.equal(qs[6].correctAnswer, 'iii. The impact of broadcasting on concepts of celebrity');

    // Q21-23 -> D, A, C (canonicalized to matching_features options)
    assert.equal(qs[7].correctAnswer, 'D 18th Century');
    assert.equal(qs[8].correctAnswer, 'A Ancient Rome');
    assert.equal(qs[9].correctAnswer, 'C Renaissance');

    // Q24-26 -> newspapers, appearance, audience
    assert.equal(qs[10].correctAnswer, 'newspapers');
    assert.equal(qs[11].correctAnswer, 'appearance');
    assert.equal(qs[12].correctAnswer, 'audience');

    // Verify ExamQuestionList grouping renders List of Headings box (wordBoxGroup)
    const grouped = groupQuestionsForRendering(qs.slice(0, 7), 13);
    assert.equal(grouped[0].kind, 'wordBoxGroup');

    // Second boot must be idempotent (no catalogVersion bump)
    const boot2 = createPersistentSyncStore(dataFile);
    assert.equal(boot2.store.catalogVersion, 4, 'Second boot must not bump catalogVersion again');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
