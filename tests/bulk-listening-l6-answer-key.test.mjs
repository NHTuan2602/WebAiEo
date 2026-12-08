import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchAnswerKeyBundlesToListeningDrafts,
  parseMultiTestAnswerKeyBlocks
} from '../src/utils/bulkListeningMultiParser.js';

const test1Rows = [
  ['1', '692411'], ['2', 'RAINBOW COMMUNICATIONS'], ['3', 'PLAIN WHITE'], ['4', 'TWO BOXES'],
  ['5', 'LIGHT BLUE'], ['6', '10 PACKS'], ['7', 'DISKS'], ['8', 'WALL CALENDAR'],
  ['9', 'CATALOGUE'], ['10', 'BEFORE 11:30'], ['11', 'ROYAL MUSEUM'], ['12', "QUEEN'S PARK ROAD"],
  ['13', '10TH DECEMBER'], ['14', 'METAL WORK'], ['15', 'GARDEN VEGETABLES'], ['16', 'COLOURED STONES'],
  ['17', 'WHITE PAPER'], ['18', 'FACE TO FACE'], ['19', 'PENCIL DRAWING'], ['20', 'ALL MATERIALS'],
  ['21', '40 MILLION'], ['22', 'DOGS'], ['23', 'ATE PLANTS'], ['24', 'C'],
  ['25', 'A'], ['26', 'E'], ['27', 'B'], ['28', 'D'],
  ['29', 'B'], ['30', 'E'], ['31', 'C'], ['32', 'B'],
  ['33', 'C'], ['34', 'B'], ['35', 'A'], ['36', 'C'],
  ['37', 'THE FIRST PERSON'], ['38', 'HELIUM'], ['39', 'LOST PLANET'], ['40', 'GRAVITY']
];

const test2Answers = [
  'CLASSIC', 'JONATHAN', '21ST JANUARY', 'ISLAND', '1', 'QUEEN', '02046751222', 'TUTOR',
  'MOTHER', '1000', 'C', 'B', 'A', 'A', 'GARDENING ARTS', 'PEAR',
  'THE WATERMILL', 'REFRESHMENTS', 'RIVER COTTON', 'STRAWBERRIES', 'LONDON MUSEUM', 'TELEPHONE INTERVIEWS', '90', 'CERAMIC',
  'PERU', 'SURFACE', 'LOCAL CLAY', 'DRIED', 'SORTING', 'THE RICH', 'C', 'A',
  'A', 'B', 'C', 'A', 'A', 'B', 'B', 'D'
];

const test3Answers = [
  'unfriendly', 'noisy', '23.50', 'insects', 'bathrooms', 'party', 'Shadforth', 'towel',
  'breakfast', 'kitchen', 'B', 'A', 'C', 'B', 'A', 'A',
  'E', 'C', 'F', 'A', 'A', 'B', 'A', 'B',
  'A', 'A', 'background', 'theory', 'cost', 'time', 'religion', 'nature',
  'flight', 'stars', 'practical', 'education', 'king', 'entertainment', 'opera', 'electricity'
];

const test4Answers = [
  '3000 words', 'SURPRISE', '16', '1st august', 'comp4ss', 'post', 'authors', 'online',
  'public', 'spain', 'water', 'ride', 'noon', 'sharks', 'birthday', 'government',
  'quiz', 'E', 'C', 'B', 'B', 'D', 'maths', 'theory',
  'engines', 'seminars', 'A', 'B', 'C', 'C', 'supportive', 'attention',
  'steps', 'consistent', 'graphics', 'tone', 'silence', 'verbs', 'REPEAT', 'predicting'
];

const test5AnswersWithBlank10 = [
  'wife', 'staff', 'students', '10th December', '6', 'dictionaries', 'maker', 'tapes',
  'photos', '', 'B', 'A', 'A', 'A', 'B', '180',
  'nearest station', 'local history', '690', 'walking club', '20 balloons', 'measurement', 'rock', 'crystals',
  'string', 'white light', 'H', 'B', 'E', 'C', '795', 'tail',
  'floor', 'smell', 'A', 'A', 'B', 'B', 'B', 'E'
];

function make40QDraft(title) {
  const parts = [0, 1, 2, 3].map(pIdx => ({
    title: `Part ${pIdx + 1}`,
    questions: Array.from({ length: 10 }, (_, i) => {
      const qNum = pIdx * 10 + i + 1;
      return {
        id: `q_${qNum}`,
        questionNumber: qNum,
        type: 'fill',
        question: `Question ${qNum}`,
        correctAnswer: ''
      };
    })
  }));
  return { title, sourceLabel: 'TỔNG 5 TEST CỦA L6.docx', parts };
}

test('PDF plain-text 5-test L6 answer key (1 numbered + 4 unnumbered 1-col tables) splits into all 5 bundles & matches 199/200 answers', async () => {
  const pdfText = [
    'Millennium Office Supplies',
    'CUSTOMER ORDER FORM',
    ...test1Rows.map(([n, a]) => `${n} ${a}`),
    'BANK ACCOUNT OPENING FORM',
    ...test2Answers,
    'Hostel accommodation',
    ...test3Answers,
    'Writing competition',
    ...test4Answers,
    'Goodbye Party for John',
    ...test5AnswersWithBlank10.filter(Boolean)
  ].join('\n');

  const bundles = await parseMultiTestAnswerKeyBlocks([{ type: 'text', text: pdfText }], {
    fallbackTitle: 'L6-key'
  });

  assert.equal(bundles.length, 5, 'Should split into all 5 test bundles');
  assert.equal(bundles[0].answerCount, 40);
  assert.equal(bundles[1].answerCount, 40);
  assert.equal(bundles[2].answerCount, 40);
  assert.equal(bundles[3].answerCount, 40);
  assert.equal(bundles[4].answerCount, 39);
  assert.equal(bundles[2].answersMap.get(1), 'unfriendly');
  assert.equal(bundles[2].answersMap.get(40), 'electricity');
  assert.equal(bundles[3].answersMap.get(1), '3000 words');
  assert.equal(bundles[3].answersMap.get(40), 'predicting');
  assert.equal(bundles[4].answersMap.get(1), 'wife');

  const drafts = [
    make40QDraft('TEST 6 Millennium Office Supplies CUSTOMER ORDER FORM'),
    make40QDraft('TEST 7 - BANK ACCOUNT OPENING FORM'),
    make40QDraft('TEST 8 Hostel accommodation'),
    make40QDraft('TEST 9 Writing competition'),
    make40QDraft('TEST 10 Goodbye Party for John')
  ];
  const matched = matchAnswerKeyBundlesToListeningDrafts(drafts, bundles);
  assert.equal(matched.matchedDraftCount, 5);
  assert.equal(matched.totalAnswersApplied, 199);
  assert.equal(matched.drafts[0].matchedKeyCount, 40);
  assert.equal(matched.drafts[1].matchedKeyCount, 40);
  assert.equal(matched.drafts[2].matchedKeyCount, 40);
  assert.equal(matched.drafts[3].matchedKeyCount, 40);
  assert.equal(matched.drafts[4].matchedKeyCount, 39);
});

test('DOCX table-block 5-test L6 answer key preserves exact Q11..Q40 numbering across blank row #10 in Goodbye Party for John', async () => {
  const docxBlocks = [
    { type: 'text', text: 'Millennium Office Supplies' },
    { type: 'text', text: 'CUSTOMER ORDER FORM' },
    { type: 'table', rows: test1Rows },
    { type: 'text', text: 'BANK ACCOUNT OPENING FORM' },
    { type: 'table', rows: test2Answers.map(a => [a]) },
    { type: 'text', text: 'Hostel accommodation' },
    { type: 'table', rows: test3Answers.map(a => [a]) },
    { type: 'text', text: 'Writing competition' },
    { type: 'table', rows: test4Answers.map(a => [a]) },
    { type: 'text', text: 'Goodbye Party for John' },
    { type: 'table', rows: test5AnswersWithBlank10.map(a => [a]) }
  ];

  const bundles = await parseMultiTestAnswerKeyBlocks(docxBlocks, { fallbackTitle: 'L6-key' });
  assert.equal(bundles.length, 5);
  assert.equal(bundles[0].title, 'Millennium Office Supplies CUSTOMER ORDER FORM');
  assert.equal(bundles[2].title, 'Hostel accommodation');
  assert.equal(bundles[3].title, 'Writing competition');
  assert.equal(bundles[4].title, 'Goodbye Party for John');

  // Verify Q10 is blank while Q9 = "photos", Q11 = "B", Q21 = "20 balloons", Q40 = "E" (zero off-by-1 shift!)
  assert.equal(bundles[4].answersMap.get(9), 'photos');
  assert.equal(bundles[4].answersMap.has(10), false);
  assert.equal(bundles[4].answersMap.get(11), 'B');
  assert.equal(bundles[4].answersMap.get(21), '20 balloons');
  assert.equal(bundles[4].answersMap.get(40), 'E');
});
