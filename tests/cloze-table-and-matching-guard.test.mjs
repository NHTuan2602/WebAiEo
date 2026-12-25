import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isInlineClozeQuestion,
  parseClozeLines,
  reassembleMultilinePipeTableRows,
  resolveQuestionForBlank
} from '../src/utils/clozeHelpers.js';
import {
  repairClozeDoubleGapNumberShift,
  repairInlineWordBoxAndFlowchart
} from '../src/utils/geminiGrader.js';

test('parseClozeLines reassembles multi-line Markdown pipe tables like 3 UNSOLVED MYSTERIES cleanly into 1 table', () => {
  const brokenTableCloze = [
    '3 UNSOLVED MYSTERIES THAT CONFOUNDED THE ART WORLD',
    '| Artwork | Facts |',
    '| --- | --- |',
    '| The In-The-Garden painting | • The painting was concealed under another painting.',
    '• The hidden painting was a portrait of a young lady who was reading and enjoying her afternoon {{31}} .',
    '• The artist was thought to be a {{32}} before the Depression.',
    '• It was speculated that making the second painting over the first one was how the artist managed to {{33}} or store his paintings. |',
    '| Christ of Patience statue | • The statue was found to have real human teeth.',
    '• It was supposed that certain human parts had been donated according to a {{34}} tradition.',
    '• The human teeth from the statue were revealed by {{35}} .',
    '• More interestingly, the teeth are not {{36}} until people look at the inside part on purpose.',
    '• Researchers are on an attempt to identify the donor’s age and {{37}} . |',
    '| Mona Lisa-the other ones | • The second Mona Lisa painting was made with a difference in {{38}} compared to the original one.',
    '• The third Mona Lisa (Isleworth Mona Lisa) had been painted around 100 years prior to the other two.',
    '• With different material used for the painting, it is still a question regarding whether Da Vinci wanted to employ a new {{39}} or it was the work of another creator.',
    '• The two paintings have sparked ongoing {{40}} among experts. |'
  ].join('\n');

  const reassembled = reassembleMultilinePipeTableRows(brokenTableCloze.split('\n'));
  assert.equal(reassembled.length, 6, 'Should fold 16 broken lines into 1 heading + 1 header + 1 sep + 3 single-line rows');

  const parsed = parseClozeLines(brokenTableCloze, { preserveLineBreaks: true });
  const tables = parsed.filter(item => item.kind === 'table');
  assert.equal(tables.length, 1, 'Expected exactly 1 unified table block');
  assert.equal(tables[0].bodyRows.length, 3, 'Expected 3 artwork rows inside the table');

  // Verify ALL blanks 31..40 live inside the table and zero stray pipe characters leaked outside
  const rawPipeOutside = parsed
    .filter(item => item.kind !== 'table')
    .some(item => (item.segments || []).some(s => s.type === 'text' && s.value.includes('|')));
  assert.equal(rawPipeOutside, false, 'Zero raw pipe characters should leak outside the table');

  const tableBlankNums = [];
  tables[0].bodyRows.forEach(row => {
    row.cells.forEach(cellLines => {
      cellLines.forEach(cl => {
        cl.segments.forEach(s => {
          if (s.type === 'blank') tableBlankNums.push(s.blankNum);
        });
      });
    });
  });
  assert.deepEqual(tableBlankNums, [31, 32, 33, 34, 35, 36, 37, 38, 39, 40]);
});

test('repairClozeDoubleGapNumberShift fixes Louis Braille double-gap shift and protects Matching Q27-30', () => {
  const clozeText = [
    'Questions 21-26',
    'Complete the notes below.',
    'Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.',
    'THE LIFE AND WORK OF LOUIS BRAILLE',
    '• lost his vision due to {{21}}.',
    '• impressed by Louis {{22}} and intelligence.',
    '• The handcrafted books were {{23}} and {{24}}.',
    '• means for {{25}} to communicate silently at night.',
    '• Used thirty-six {{26}} that represented sounds.',
    '• Has 63 possible {{27}} of dots.'
  ].join('\n');

  const matchOpts = [
    'A. invented an automotive feature that improves drivers safety',
    'B. developed his own reading method based on the Braille system',
    'C. had a system similar to Braille under his name',
    'D. created a weapon that led to the success of many battles',
    'E. his invention had a huge impact on ocean exploration',
    'F. discovered production and shipping methods'
  ];

  const questions = [
    { id: 'q21', type: 'fill', questionNumber: 21, blankNum: 21, question: '21. vision', options: [] },
    { id: 'q22', type: 'fill', questionNumber: 22, blankNum: 22, question: '22. impressed', options: [] },
    { id: 'q23', type: 'fill', questionNumber: 23, blankNum: 23, question: '23. books', options: [] },
    { id: 'q24', type: 'fill', questionNumber: 24, blankNum: 24, question: '24. books extra', options: [] },
    { id: 'q25', type: 'fill', questionNumber: 25, blankNum: 25, question: '25. means', options: [] },
    { id: 'q26', type: 'fill', questionNumber: 26, blankNum: 26, question: '26. cells', options: [] },
    { id: 'q27_extra', type: 'fill', questionNumber: 27, blankNum: 27, question: '27. dots', options: [] },
    { id: 'q27_match', type: 'matching', questionNumber: 27, question: '27. Dr. James Gale', options: matchOpts },
    { id: 'q28_match', type: 'matching', questionNumber: 28, question: '28. William Moon', options: matchOpts },
    { id: 'q29_match', type: 'matching', questionNumber: 29, question: '29. Ralph Teetor', options: matchOpts },
    { id: 'q30_match', type: 'matching', questionNumber: 30, question: '30. Mohannad Abudayyah', options: matchOpts }
  ];

  const shifted = repairClozeDoubleGapNumberShift(clozeText, questions);
  assert.ok(shifted.clozeText.includes('{{23}}.') && !shifted.clozeText.includes('{{27}}'), 'Blanks should shift back to 21..26');
  assert.ok(shifted.clozeText.includes('{{26}} of dots'), 'Last blank should become {{26}}');

  const repaired = repairInlineWordBoxAndFlowchart(shifted.clozeText, shifted.questions);
  const fillQs = repaired.questions.filter(q => q.type === 'fill');
  const matchingQs = repaired.questions.filter(q => q.type === 'matching');

  assert.equal(fillQs.length, 6, 'Should keep exactly 6 fill questions (Q21-26)');
  assert.deepEqual(fillQs.map(q => q.questionNumber), [21, 22, 23, 24, 25, 26]);
  assert.ok(fillQs.every(q => q.options.length === 0), 'Note Completion fills MUST NOT receive A-F matching options');

  assert.equal(matchingQs.length, 4, 'All 4 Matching questions (Q27-30) MUST remain intact');
  assert.deepEqual(matchingQs.map(q => q.question), [
    '27. Dr. James Gale',
    '28. William Moon',
    '29. Ralph Teetor',
    '30. Mohannad Abudayyah'
  ]);
  assert.ok(matchingQs.every(q => q.options.length === 6));
});

test('repairInlineWordBoxAndFlowchart still propagates A-H options on legitimate Flowchart with Word Box', () => {
  const clozeText = [
    'Questions 26-30',
    'Complete the flow-chart below.',
    'Choose FIVE answers from the box, A-F.',
    'A. ask questions',
    'B. complete a worksheet',
    'C. review notes',
    'Step 1: {{26}}',
    '↓',
    'Step 2: {{27}}'
  ].join('\n');

  const qs = [
    { id: 'f26', type: 'fill', questionNumber: 26, blankNum: 26, question: '26', options: [] },
    { id: 'f27', type: 'fill', questionNumber: 27, blankNum: 27, question: '27', options: [] }
  ];

  const repaired = repairInlineWordBoxAndFlowchart(clozeText, qs);
  assert.ok(repaired.questions.every(q => q.type === 'flowchart_completion'));
  assert.ok(repaired.questions.every(q => q.options.length === 3));
});

test('isInlineClozeQuestion and resolveQuestionForBlank strictly exclude standalone matching questions', () => {
  const legacyBadMatch = {
    id: 'm27',
    type: 'matching',
    blankNum: 27,
    questionNumber: 27,
    trackIdx: 2,
    question: 'Dr. James Gale',
    options: ['A. one', 'B. two']
  };
  assert.equal(isInlineClozeQuestion(legacyBadMatch), false);
  assert.equal(resolveQuestionForBlank([legacyBadMatch], 27, 'trackIdx', 2), null);
});
