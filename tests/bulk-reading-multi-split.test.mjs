import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchReadingPassageHeader,
  matchReadingPreambleLine,
  splitMultiPassageReadingDocxBlocks,
  splitMultiPassageReadingPdfPages
} from '../src/utils/bulkReadingMultiParser.js';
import {
  buildBulkDestinationFolderOptions,
  buildDailyReadingTestObjects
} from '../src/utils/dailyBulkListeningHelpers.js';

function padBody(label) {
  return `${label} `.repeat(18).trim();
}

test('matchReadingPassageHeader recognizes R1:..R16 with and without colon and rejects mid-sentence refs', () => {
  assert.equal(matchReadingPassageHeader('R1: What makes a musical expert?')?.num, 1);
  assert.equal(matchReadingPassageHeader('R11 Mungo Lady and Mungo Man')?.num, 11);
  assert.equal(matchReadingPassageHeader('R12 The attraction of video games')?.num, 12);
  assert.equal(matchReadingPassageHeader('R16 Hunting Perfume in Madagascar')?.num, 16);
  assert.equal(matchReadingPassageHeader('READING TEST 2: Global Trade')?.num, 2);
  assert.equal(matchReadingPassageHeader('Đề đọc 3: Renewable Energy')?.num, 3);

  assert.equal(matchReadingPassageHeader('Reading Passage 1 below.'), null);
  assert.equal(matchReadingPassageHeader('Reading Passage 2 has six sections, A–F.'), null);
  assert.equal(matchReadingPassageHeader('Based on Reading Passage 1, choose TRUE or FALSE.'), null);
  assert.equal(matchReadingPassageHeader('| R1: Col | Value |'), null);
});

test('matchReadingPreambleLine matches READING PASSAGE and You should spend lines', () => {
  assert.equal(matchReadingPreambleLine('READING PASSAGE 1'), true);
  assert.equal(matchReadingPreambleLine('READING PASSAGE 2'), true);
  assert.equal(matchReadingPreambleLine('Reading Passage 3 You should spend about 20 minutes on Question 27-40'), true);
  assert.equal(matchReadingPreambleLine('READING PASSAGE You should spend about 20 minutes on Questions 1-14, which are based on Reading Passage 1 below.'), true);
  assert.equal(matchReadingPreambleLine('You should spend about 20 minutes on Questions 15-27, which are based on Reading Passage 1 below.'), true);
  assert.equal(matchReadingPreambleLine('Questions 14–19'), false);
});

test('splitMultiPassageReadingDocxBlocks cleanly splits R1..R16 including R12 pre-title headings and R16 trailing diagram image', () => {
  const blocks = [
    { type: 'text', text: 'R1: What makes a musical expert?' },
    { type: 'text', text: padBody('Musical expertise research') },
    { type: 'text', text: 'R2: The nature and aims of archaeology' },
    { type: 'text', text: padBody('Archaeology field studies') },
    { type: 'text', text: 'R3: Olive Oil Production' },
    { type: 'text', text: padBody('Mediterranean olive oil') },
    { type: 'text', text: 'READING PASSAGE You should spend about 20 minutes on Questions 1-14, which are based on Reading Passage 1 below.' },
    { type: 'text', text: 'R4: Inside the mind of a fan: How watching sport affects the brain' },
    { type: 'text', text: padBody('Watching sport brain activity') },
    { type: 'text', text: 'You should spend about 20 minutes on Questions 15-27, which are based on Reading Passage 1 below.' },
    { type: 'text', text: 'R5: The history of the British wool industry' },
    { type: 'text', text: padBody('British wool manufacturing history') },
    { type: 'text', text: 'You should spend about 20 minutes on Questions 28-40, which are based on Reading Passage 1 below.' },
    { type: 'text', text: 'R6: Flying the Coast' },
    { type: 'text', text: padBody('Coastal aviation history') },
    { type: 'text', text: 'READING PASSAGE 1' },
    { type: 'text', text: 'You should spend about 20 minutes on Questions 1–13, which are based on Reading Passage 1 below.' },
    { type: 'text', text: 'R7: Sydney Opera House' },
    { type: 'text', text: padBody('Sydney harbour architectural design') },
    { type: 'text', text: 'R8: The story of silk' },
    { type: 'text', text: padBody('Silk road trade history') },
    { type: 'text', text: 'R9: Ensuring our future food supply' },
    { type: 'text', text: padBody('Global agriculture food security') },
    { type: 'text', text: 'Reading Passage 3 You should spend about 20 minutes on Question 27-40' },
    { type: 'text', text: 'R10: The tuatara – past and future' },
    { type: 'text', text: padBody('New Zealand reptile conservation') },
    { type: 'text', text: 'H extinction' },
    { type: 'text', text: 'R11 Mungo Lady and Mungo Man' },
    { type: 'text', text: padBody('Lake Mungo ancient human remains') },
    { type: 'text', text: '13. Bowler has criticised the research methods used by Thorne.' },
    // R12 edge case: READING PASSAGE 2 + Questions 14-19 List of Headings BEFORE R12 title
    { type: 'text', text: 'READING PASSAGE 2' },
    { type: 'text', text: 'You should spend about 20 minutes on Questions 14–26, which are based on Reading Passage 2 on pages 7 and 8.' },
    { type: 'text', text: 'Questions 14–19' },
    { type: 'text', text: 'Reading Passage 2 has six sections, A–F.' },
    { type: 'text', text: 'Choose the correct heading for each section from the list of headings below.' },
    { type: 'table', text: '| List of Headings |\n| i. Being able to experiment without consequences |' },
    { type: 'text', text: 'R12 The attraction of video games' },
    { type: 'text', text: padBody('Video games design motives and psychology') },
    { type: 'text', text: 'READING PASSAGE 3' },
    { type: 'text', text: 'You should spend about 20 minutes on Questions 27–40, which are based on Reading Passage 3 on pages 10 and 11.' },
    { type: 'text', text: 'R13 Blind to Change' },
    { type: 'text', text: padBody('Change blindness visual perception') },
    { type: 'text', text: 'R14 The history of salt' },
    { type: 'text', text: padBody('Salt preservation ancient trade') },
    { type: 'text', text: 'R15 Rubber' },
    { type: 'text', text: padBody('Natural rubber vulcanisation industry') },
    { type: 'text', text: 'R16 Hunting Perfume in Madagascar' },
    { type: 'text', text: padBody('Perfume hunters Madagascar rainforest') },
    { type: 'text', text: 'Questions 11-13 Label the diagram below.' },
    { type: 'image', name: 'image1.png', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }
  ];

  const segments = splitMultiPassageReadingDocxBlocks(blocks, 'SUPERHOMEWORK_11.docx');
  assert.equal(segments.length, 16);
  assert.equal(segments[0].title, 'R1: What makes a musical expert?');
  assert.equal(segments[10].title, 'R11 Mungo Lady and Mungo Man');
  assert.equal(segments[10].rawText.includes('Questions 14–19'), false);
  assert.equal(segments[10].rawText.includes('List of Headings'), false);
  assert.equal(segments[11].title, 'R12 The attraction of video games');
  assert.equal(segments[11].rawText.includes('Questions 14–19'), true);
  assert.equal(segments[11].rawText.includes('List of Headings'), true);
  assert.equal(segments[15].title, 'R16 Hunting Perfume in Madagascar');
  assert.equal(segments[15].images.length, 1);
  assert.equal(segments[15].images[0].name, 'image1.png');
});

test('splitMultiPassageReadingPdfPages splits mid-page R11 on page 41, keeps R12 headings on page 46, and ignores blank page 66', () => {
  const pages = Array.from({ length: 66 }, () => '');
  pages[0] = `R1: What makes a musical expert?\n${padBody('Music')}`;
  pages[5] = `R2: The nature and aims of archaeology\n${padBody('Archaeology')}`;
  pages[10] = `R3: Olive Oil Production\n${padBody('Olive oil')}`;
  pages[15] = `READING PASSAGE\nR4: Inside the mind of a fan\n${padBody('Sport brain')}`;
  pages[19] = `You should spend about 20 minutes on Questions 15-27, which are based on Reading Passage 1 below.\nR5: The history of the British wool industry\n${padBody('British wool')}`;
  pages[23] = `You should spend about 20 minutes on Questions 28-40, which are based on Reading Passage 1 below.\nR6: Flying the Coast\n${padBody('Aviation')}`;
  pages[26] = `READING PASSAGE 1\nYou should spend about 20 minutes on Questions 1–13.\nR7: Sydney Opera House\n${padBody('Opera house')}`;
  pages[30] = `R8: The story of silk\n${padBody('Silk')}`;
  pages[34] = `R9: Ensuring our future food supply\n${padBody('Food supply')}`;
  pages[37] = `Reading Passage 3 You should spend about 20 minutes on Question 27-40\nR10: The tuatara – past and future\n${padBody('Tuatara conservation')}`;
  // Page 41 (index 40): R10 ends mid-page, R11 starts right below H extinction
  pages[40] = `G evolution\nH extinction\nR11 Mungo Lady and Mungo Man\n${padBody('Lake Mungo archaeology')}`;
  // Page 46 (index 45): READING PASSAGE 2 + Questions 14-19 List of Headings BEFORE R12 title
  pages[45] = [
    'READING PASSAGE 2',
    'You should spend about 20 minutes on Questions 14–26, which are based on Reading Passage 2 on pages 7 and 8.',
    'Questions 14–19',
    'Reading Passage 2 has six sections, A–F.',
    'List of Headings',
    'i. Being able to experiment without consequences',
    'R12 The attraction of video games',
    padBody('Video games attraction')
  ].join('\n');
  pages[49] = `READING PASSAGE 3\nYou should spend about 20 minutes on Questions 27–40.\nR13 Blind to Change\n${padBody('Change blindness')}`;
  pages[54] = `R14 The history of salt\n${padBody('Salt history')}`;
  pages[58] = `R15 Rubber\n${padBody('Rubber')}`;
  pages[61] = `R16 Hunting Perfume in Madagascar\n${padBody('Madagascar perfume')}`;
  pages[64] = `Questions 11-13 Label the diagram below.`;
  pages[65] = '   \n\t  '; // blank trailing page 66

  const segments = splitMultiPassageReadingPdfPages(pages, 'SHW11.pdf');
  assert.equal(segments.length, 16);

  const r10 = segments[9];
  const r11 = segments[10];
  const r12 = segments[11];
  const r16 = segments[15];

  assert.equal(r10.endPage, 41);
  assert.equal(r10.rawText.includes('Mungo Lady'), false);
  assert.equal(r10.rawText.includes('H extinction'), true);

  assert.equal(r11.startPage, 41);
  assert.equal(r11.rawText.includes('H extinction'), false);
  assert.equal(r11.rawText.includes('Questions 14–19'), false);

  assert.equal(r12.startPage, 46);
  assert.equal(r12.title, 'R12 The attraction of video games');
  assert.equal(r12.rawText.includes('List of Headings'), true);

  assert.equal(r16.title, 'R16 Hunting Perfume in Madagascar');
  assert.equal(r16.endPage, 65);
});

test('buildBulkDestinationFolderOptions supports mode=reading with SHW 1..14 and nested custom folders', () => {
  const options = buildBulkDestinationFolderOptions({
    mode: 'reading',
    dailyCustomFolders: [
      { id: 'rf_1', tabKey: 'reading', parentId: 'shw_11', name: 'Đợt T12' },
      { id: 'rf_2', tabKey: 'reading', parentId: 'rf_1', name: 'R1-R16' }
    ],
    dailyFolderLabels: {
      shw_11: 'SuperHomework 11 (Custom)'
    }
  });

  assert.ok(options.some(o => o.value === 'builtin::shw_1' && o.subCategory === 'shw_1'));
  assert.ok(options.some(o => o.value === 'builtin::shw_14' && o.subCategory === 'shw_14'));
  const shw11 = options.find(o => o.value === 'builtin::shw_11');
  assert.equal(shw11?.label, 'SuperHomework 11 (Custom)');

  const nested = options.find(o => o.value === 'custom::rf_2');
  assert.ok(nested);
  assert.equal(nested.subCategory, 'shw_11');
  assert.equal(nested.customFolderId, 'rf_2');
  assert.equal(nested.depth, 3);
});

test('buildDailyReadingTestObjects produces valid Daily Zone single-skill Reading tests with cloze & diagram image', () => {
  const built = buildDailyReadingTestObjects(
    [
      {
        selected: true,
        title: 'R16 Hunting Perfume in Madagascar',
        durationMinutes: 20,
        sourceLabel: 'SHW11.docx • Bài 16/16',
        passages: [
          {
            title: 'R16 Hunting Perfume in Madagascar',
            passageText: 'A Madagascar rainforest holds rare botanical fragrances.',
            clozeText: 'Questions 11-12\nLabel the diagram.\n• Top tube: {{11}}\n• Collector dish: {{12}}',
            questions: [
              {
                questionNumber: 1,
                type: 'tfng',
                question: '1. Synthetic scents are used by manufacturers today.',
                options: ['TRUE', 'FALSE', 'NOT GIVEN'],
                correctAnswer: ''
              },
              {
                questionNumber: 11,
                blankNum: 11,
                type: 'diagram_label',
                question: '11. Top tube',
                imageUrl: 'data:image/png;base64,ABC123',
                correctAnswer: ''
              },
              {
                questionNumber: 12,
                blankNum: 12,
                type: 'diagram_label',
                question: '12. Collector dish',
                imageUrl: 'data:image/png;base64,ABC123',
                correctAnswer: ''
              }
            ]
          }
        ]
      }
    ],
    {
      hashtags: ['#DailyZone', '#SHW11'],
      subCategory: 'shw_11',
      customFolderId: 'rf_2'
    }
  );

  assert.equal(built.length, 1);
  const t = built[0];
  assert.equal(t.testMode, 'single_skill');
  assert.equal(t.focusSkill, 'reading');
  assert.equal(t.examCategory, 'daily_zone');
  assert.equal(t.dailySubCategory, 'shw_11');
  assert.equal(t.dailyCustomFolderId, 'rf_2');
  assert.deepEqual(t.sectionOrder, ['reading']);
  assert.equal(t.sectionDurations.reading, 20);
  assert.equal(t.allowViewAnswers, true);
  assert.equal(t.reading.passages.length, 1);
  assert.equal(t.reading.questions.length, 3);
  assert.equal(t.reading.questions[1].imageUrl, 'data:image/png;base64,ABC123');
});
