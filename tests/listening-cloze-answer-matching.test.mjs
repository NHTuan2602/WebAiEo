import test from 'node:test';
import assert from 'node:assert/strict';
import { isObjectiveAnswerCorrect, getObjectiveAnswerScore } from '../src/utils/examHelpers.js';
import { resolveQuestionForBlank } from '../src/utils/clozeHelpers.js';

const fillQ = (correctAnswer, type = 'fill') => ({
  id: 'q1',
  type,
  questionNumber: 1,
  blankNum: 1,
  options: [],
  correctAnswer
});

test('Listening cloze: optional parentheses (the) library, book(s), (£)15, 14(th) October, (a/the) park', () => {
  assert.equal(isObjectiveAnswerCorrect(fillQ('(the) library'), 'library'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(the) library'), 'the library'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(the) library'), 'The Library.'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(the) library'), 'a library'), false);

  assert.equal(isObjectiveAnswerCorrect(fillQ('book(s)'), 'book'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('book(s)'), 'books'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('child(ren)'), 'child'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('child(ren)'), 'children'), true);

  assert.equal(isObjectiveAnswerCorrect(fillQ('(£)15'), '15'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(£)15'), '£15'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(£)15'), '£15.00'), true);

  assert.equal(isObjectiveAnswerCorrect(fillQ('(a/the) park'), 'park'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(a/the) park'), 'a park'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(a/the) park'), 'the park'), true);
});

test('Listening cloze: alternatives with /, |, ;, and "or"', () => {
  assert.equal(isObjectiveAnswerCorrect(fillQ('15 or fifteen'), '15'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('15 or fifteen'), 'fifteen'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('bicycle / bike'), 'bike'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('bicycle / bike'), 'bicycle'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('centre; center'), 'center'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(a) discount | discounts'), 'discount'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(a) discount | discounts'), 'a discount'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('(a) discount | discounts'), 'discounts'), true);
});

test('Listening cloze: numbers, written numbers, thousands separators, currency & percentages', () => {
  assert.equal(isObjectiveAnswerCorrect(fillQ('1,500'), '1500'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('1500'), '1,500'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('1500'), '1 500'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('15'), 'fifteen'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('twenty-five'), '25'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('two hundred and fifty'), '250'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('£15'), '15'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('15'), '£15.00'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('£15'), '15 pounds'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('$250'), '250'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('20%'), '20'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('20%'), '20 percent'), true);
  // Different currencies must NOT match
  assert.equal(isObjectiveAnswerCorrect(fillQ('£15'), '$15'), false);
  assert.equal(isObjectiveAnswerCorrect(fillQ('20%'), '£20'), false);
});

test('Listening cloze: times, dates, ordinals, phone numbers & postcodes', () => {
  assert.equal(isObjectiveAnswerCorrect(fillQ('04:45'), '4:45'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('04:45'), '4.45'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('9.30 am'), '9:30 a.m.'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('9.30 am'), '09:30'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('4 pm'), '4:00pm'), true);
  // Mismatched am vs pm must NOT match
  assert.equal(isObjectiveAnswerCorrect(fillQ('9.30 am'), '9:30 pm'), false);

  assert.equal(isObjectiveAnswerCorrect(fillQ('14 October'), '14th October'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('14 October'), 'October 14'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('14 October'), 'Oct 14th'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('14 October'), '14th of October'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('14 October'), '15 October'), false);

  assert.equal(isObjectiveAnswerCorrect(fillQ('1st'), 'first'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('twenty-first'), '21st'), true);

  assert.equal(isObjectiveAnswerCorrect(fillQ('07789 234 512'), '07789234512'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('07789 234 512'), '07789-234-512'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('WS17 8GP'), 'WS178GP'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('WS178GP'), 'ws17 8gp'), true);
});

test('Listening cloze: UK vs US spelling, hyphens, ampersand, diacritics & punctuation', () => {
  assert.equal(isObjectiveAnswerCorrect(fillQ('colour'), 'color'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('centre'), 'center'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('organisation'), 'organization'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('travelling'), 'traveling'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('theatre'), 'theater'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('programme'), 'program'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('full-time'), 'full time'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('e-mail'), 'email'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('fish and chips'), 'fish & chips'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ('cafe'), 'café'), true);
  assert.equal(isObjectiveAnswerCorrect(fillQ("children's"), 'children’s'), true);
});

test('Listening cloze: blocks false-positive single-letter shorthand on fill blanks while preserving matching/MCQ shorthand', () => {
  assert.equal(isObjectiveAnswerCorrect(fillQ('a hotel'), 'a'), false);
  assert.equal(isObjectiveAnswerCorrect(fillQ('I like'), 'i'), false);
  assert.equal(isObjectiveAnswerCorrect(fillQ('IV drips'), 'iv'), false);

  // Matching / choice shorthand still works
  const matchQ = {
    id: 'm1',
    type: 'matching',
    questionNumber: 15,
    options: ['A. Library', 'B. Museum', 'C. Theatre'],
    correctAnswer: 'B'
  };
  assert.equal(getObjectiveAnswerScore(matchQ, 'B. Museum'), 1);
  assert.equal(getObjectiveAnswerScore(matchQ, 'B'), 1);
});

test('resolveQuestionForBlank rescues uniquely numbered Listening cloze question when trackIdx is misaligned', () => {
  const qs = [
    { id: 'lq1', type: 'fill', blankNum: 1, questionNumber: 1, trackIdx: 0, correctAnswer: 'park' },
    { id: 'lq11', type: 'fill', blankNum: 11, questionNumber: 11, trackIdx: 0, correctAnswer: 'museum' }
  ];
  const resolved = resolveQuestionForBlank(qs, 11, 'trackIdx', 1);
  assert.ok(resolved);
  assert.equal(resolved.id, 'lq11');
});
