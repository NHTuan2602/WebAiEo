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

function longPara(seed, repeat = 10) {
  return `${seed} explores detailed historical evidence, modern scientific observations, and long-term cultural consequences across multiple regions. `.repeat(repeat).trim();
}

test('matchReadingPassageHeader recognizes Reading Passage N: Title and Reading Passage <Name>', () => {
  const kakapo = matchReadingPassageHeader('Reading Passage 1: The kākāpō');
  assert.equal(kakapo?.num, 1);
  assert.equal(kakapo?.title, 'The kākāpō');
  assert.equal(kakapo?.kind, 'rp_titled');

  const p14 = matchReadingPassageHeader('Reading Passage 14: How Do We Find Our Way?');
  assert.equal(p14?.num, 14);
  assert.equal(p14?.title, 'How Do We Find Our Way?');
  assert.equal(p14?.kind, 'rp_titled');

  const darwin = matchReadingPassageHeader('Reading Passage Charles Darwin');
  assert.equal(darwin?.num, null);
  assert.equal(darwin?.title, 'Charles Darwin');
  assert.equal(darwin?.kind, 'rp_named');

  assert.equal(matchReadingPassageHeader('Reading Passage 1 below.'), null);
  assert.equal(matchReadingPassageHeader('Reading Passage 2 has six sections, A–F.'), null);
  assert.equal(matchReadingPassageHeader('Reading Passage 3 on pages 10 and 11.'), null);
});

test('matchReadingPreambleLine tolerates OCR typos about minutes and 20 mines', () => {
  assert.equal(
    matchReadingPreambleLine('You should spend about minutes on Questions 14-26, which are based on Read Passage 2 on pages 7 and 8.'),
    true
  );
  assert.equal(
    matchReadingPreambleLine('You should spend about 20 mines on Questions 27-40, which are based on Reading Passage 3 on pages 11 and 12'),
    true
  );
});

test('splitMultiPassageReadingDocxBlocks splits 6.docx-style Reading Passage 1..14: Title into 14 passages', () => {
  const titles = [
    'The kākāpō',
    'Bringing Elms Back to Britain',
    'How Stress Affects Our Judgement',
    'Manatees',
    'Procrastination',
    'Invasion of the Robot Umpires',
    'Frozen Food',
    "Can the planet's coral reefs be saved?",
    'Robots and Us',
    "Georgia O'Keeffe",
    'Adapting to the effects of climate change',
    'A new role for livestock guard dogs',
    'Art in Iron and Steel',
    'How Do We Find Our Way?'
  ];

  const blocks = [];
  titles.forEach((title, idx) => {
    blocks.push({ type: 'text', text: `Reading Passage ${idx + 1}: ${title}` });
    blocks.push({ type: 'text', text: longPara(`Passage ${idx + 1} ${title}`, 8) });
    blocks.push({ type: 'text', text: `Questions ${idx + 1}-${idx + 3} Do the following statements agree with the information given in Reading Passage ${idx + 1}?` });
    blocks.push({ type: 'text', text: `${idx + 1}. Statement about ${title}.` });
  });

  const segments = splitMultiPassageReadingDocxBlocks(blocks, '6.docx');
  assert.equal(segments.length, 14);
  assert.deepEqual(
    segments.map(s => s.title),
    titles
  );
});

test('splitMultiPassageReadingDocxBlocks handles 7.docx typos, subheadings, summary titles, title-only starts, and diagram image', () => {
  const blocks = [
    // 1. Preamble + title
    { type: 'text', text: 'You should spend about 20 minutes on Questions 1-13, which are based on Passage 1 on pages 2 and 3.' },
    { type: 'text', text: 'The history of the Pencil' },
    { type: 'text', text: longPara('Graphite mining in Cumberland') },
    { type: 'text', text: 'Questions 1-6 Do the following statements agree with the information given in Reading Passage 1?' },
    { type: 'text', text: '1. Graphite pencils became widespread.' },
    // 2. Typo preamble ("about minutes") + pre-title List of Headings + "Born to trade"
    { type: 'text', text: 'You should spend about minutes on Questions 14-26, which are based on Read Passage 2 on pages 7 and 8.' },
    { type: 'text', text: 'Questions 14-18 Reading Passage 2 has five paragraphs, A-E.' },
    { type: 'text', text: 'List of Headings' },
    { type: 'text', text: 'i. A natural human talent' },
    { type: 'text', text: 'Born to trade' },
    { type: 'text', text: 'Long before our ancestors had any trappings of civilisation, they had a taste for material goods.' },
    { type: 'text', text: longPara('A Humans are born to trade', 6) },
    { type: 'text', text: longPara('B Once trade gets off the ground', 6) },
    { type: 'text', text: 'Questions 22-26 Complete the summary below.' },
    { type: 'text', text: 'Studies on conformity' },
    { type: 'text', text: 'In the Jennes study, people had to guess how many 31............... were in a container before adjusting estimates.' },
    // 3. Typo preamble ("20 mines") + passage subheadings that must NOT split
    { type: 'text', text: 'You should spend about 20 mines on Questions 27-40, which are based on Reading Passage 3 on pages 11 and 12' },
    { type: 'text', text: 'Starting school later has positive effects on teens' },
    { type: 'text', text: longPara('US school start times research', 5) },
    { type: 'text', text: 'The melatonin shift' },
    { type: 'text', text: longPara('Adolescent sleep biology shifts', 4) },
    { type: 'text', text: 'Schools respond' },
    { type: 'text', text: longPara('District policy changes across states', 4) },
    { type: 'text', text: 'Questions 23-26 Complete the summary below.' },
    { type: 'text', text: 'Choose NO MORE THAN TWO WORDS from the passage for each answer.' },
    { type: 'text', text: 'The iron bridge' },
    { type: 'text', text: longPara('Summary directive prose that follows Complete the summary below', 4) },
    // 4. Title-only passage with "A 2000-year-old..." subtitle (must not misread leading "A " as MCQ option)
    { type: 'text', text: 'The Pyramid of Cestius' },
    { type: 'text', text: 'A 2000-year-old pyramid in the city of Rome has been restored by archaeologists' },
    { type: 'text', text: longPara('Roman pyramid monument restoration', 5) },
    { type: 'text', text: longPara('Carrara marble tomb construction', 5) },
    { type: 'text', text: 'Questions 1-5 Complete the notes below.' },
    { type: 'text', text: '1. Monument built between 18 B.C. and 12 B.C.' },
    // 5. Title-only starting with "A " + trailing diagram image
    { type: 'text', text: 'A decibel Hell (The Effects of Living in a Noisy World)' },
    { type: 'text', text: 'Section A decibel Hell:' },
    { type: 'text', text: longPara('Hazardous sound levels in urban environments', 5) },
    { type: 'text', text: longPara('Occupational safety monitoring for industrial noise', 5) },
    { type: 'text', text: 'Questions 11-13 Label the diagram below.' },
    { type: 'image', name: 'ecme.png', dataUrl: 'data:image/png;base64,XYZ' }
  ];

  const segments = splitMultiPassageReadingDocxBlocks(blocks, '7.docx');
  assert.equal(segments.length, 5);
  assert.deepEqual(
    segments.map(s => s.title),
    [
      'The history of the Pencil',
      'Born to trade',
      'Starting school later has positive effects on teens',
      'The Pyramid of Cestius',
      'A decibel Hell (The Effects of Living in a Noisy World)'
    ]
  );
  assert.equal(segments[1].rawText.includes('List of Headings'), true);
  assert.equal(segments[1].rawText.includes('Studies on conformity'), true);
  assert.equal(segments[2].rawText.includes('The melatonin shift'), true);
  assert.equal(segments[2].rawText.includes('Schools respond'), true);
  assert.equal(segments[2].rawText.includes('The iron bridge'), true);
  assert.equal(segments[4].images.length, 1);
  assert.equal(segments[4].images[0].name, 'ecme.png');
});

test('splitMultiPassageReadingDocxBlocks handles 8.docx repeated preamble and Saving the Bittern post-body preamble', () => {
  const blocks = [
    // 1. Repeated READING PASSAGE 2 across List of Headings
    { type: 'text', text: 'READING PASSAGE 2' },
    { type: 'text', text: 'You should spend about 20 minutes on Questions 14–26, which are based on Reading Passage 2 on pages 7 and 8.' },
    { type: 'text', text: 'Questions 14–19' },
    { type: 'text', text: 'Reading Passage 2 has six paragraphs, A–F.' },
    { type: 'table', text: '| List of Headings |\n| i. Early management ideas |' },
    { type: 'text', text: 'READING PASSAGE 2' },
    { type: 'text', text: 'You should spend about 20 minutes on Questions 14–26, which are based on Reading Passage 2 below.' },
    { type: 'text', text: 'Father of Modern Management' },
    { type: 'text', text: longPara('Peter Drucker management philosophy', 5) },
    { type: 'text', text: longPara('Corporate decentralisation studies', 5) },
    { type: 'text', text: 'Questions 20-26 Do the following statements agree?' },
    { type: 'text', text: '20. Drucker wrote extensively about management.' },
    // 2. Title-only start + post-body preamble ("Saving the Bittern")
    { type: 'text', text: 'Saving the Bittern' },
    { type: 'text', text: longPara('A The bittern British waterbird conservation', 5) },
    { type: 'text', text: longPara('B Reedbed habitat nesting surveys', 5) },
    { type: 'text', text: 'Reading Passage 2 You should spend about 20 minutes on Questions 14-25' },
    { type: 'text', text: 'Questions 14-20 List of Headings' },
    { type: 'text', text: '14. Paragraph A' },
    // 3. Final passage after questions
    { type: 'text', text: 'The Blockbuster Phenomenon: a new museum trend' },
    { type: 'text', text: 'Museums in Australia are adapting their activities.' },
    { type: 'text', text: longPara('A High-profile museum exhibitions', 5) },
    { type: 'text', text: longPara('B Plural funding systems in galleries', 5) },
    { type: 'text', text: 'Questions 1-5 Choose the correct letter.' },
    { type: 'text', text: '1. Museum attendance grew sharply.' }
  ];

  const segments = splitMultiPassageReadingDocxBlocks(blocks, '8.docx');
  assert.equal(segments.length, 3);
  assert.deepEqual(
    segments.map(s => s.title),
    [
      'Father of Modern Management',
      'Saving the Bittern',
      'The Blockbuster Phenomenon: a new museum trend'
    ]
  );
  assert.equal(segments[0].rawText.includes('List of Headings'), true);
  assert.equal(segments[1].rawText.includes('Reading Passage 2 You should spend about 20 minutes on Questions 14-25'), true);
  assert.equal(segments[1].rawText.includes('Questions 14-20 List of Headings'), true);
});

test('splitMultiPassageReadingDocxBlocks handles 9.docx Charles Darwin header, lowercase title, and lowercase numbered matching items', () => {
  const blocks = [
    { type: 'text', text: 'Reading Passage Charles Darwin' },
    { type: 'text', text: 'READING PASSAGE 3 You should spend about 20 minutes on Questions 27-40' },
    { type: 'text', text: longPara('Charles Darwin evolutionary theory and botany', 5) },
    { type: 'text', text: longPara('Natural selection fieldwork observations', 5) },
    { type: 'text', text: 'Questions 38-40 Reading Passage 3 has eight paragraphs, A-H.' },
    { type: 'text', text: '38 an example of the kind of information passed between species' },
    { type: 'text', text: '39 a reference to variations in communication styles between different cultures within one species' },
    { type: 'text', text: '40 ways in which the skills of whales are favorable for the development of culture' },
    // Lowercase title-only passage
    { type: 'text', text: 'sorry-who are you?' },
    { type: 'text', text: longPara('Prosopagnosia face blindness clinical studies', 5) },
    { type: 'text', text: longPara('Visual recognition brain pathways', 5) },
    { type: 'text', text: 'Questions 1-7 Do the following statements agree?' },
    { type: 'text', text: '1. Face blindness affects daily interactions.' },
    // Preceding matching items must not become title of Fishbourne Roman Palace
    { type: 'text', text: 'Fishbourne Roman Palace' },
    { type: 'text', text: 'The largest Roman villa in Britain' },
    { type: 'text', text: longPara('Fishbourne palace archaeological excavations', 5) },
    { type: 'text', text: longPara('Four large wings with colonnaded fronts', 5) }
  ];

  const segments = splitMultiPassageReadingDocxBlocks(blocks, '9.docx');
  assert.equal(segments.length, 3);
  assert.deepEqual(
    segments.map(s => s.title),
    ['Charles Darwin', 'sorry-who are you?', 'Fishbourne Roman Palace']
  );
  assert.equal(segments[0].rawText.includes('39 a reference to variations'), true);
});

test('splitMultiPassageReadingPdfPages splits Reading Passage N: Title and mid-page title-only passages', () => {
  const pages = [
    `Reading Passage 1: The kākāpō\n${longPara('New Zealand flightless parrot conservation', 5)}\nQuestions 1-6\n1. Kakapo lives in New Zealand.`,
    `The Pyramid of Cestius\nA 2000-year-old pyramid in Rome\n${longPara('Roman pyramid monument restoration', 5)}\n${longPara('Carrara marble tomb construction', 5)}\nQuestions 7-10\n7. Pyramid built before 12 B.C.`,
    `   \n\t  `
  ];
  const segments = splitMultiPassageReadingPdfPages(pages, 'bundle.pdf');
  assert.equal(segments.length, 2);
  assert.equal(segments[0].title, 'The kākāpō');
  assert.equal(segments[0].startPage, 1);
  assert.equal(segments[1].title, 'The Pyramid of Cestius');
  assert.equal(segments[1].startPage, 2);
  assert.equal(segments[1].endPage, 2);
});

test('matchReadingPreambleLine and splitter infer clean titles for READING PASSAGE 5..10 preambles', () => {
  assert.equal(
    matchReadingPreambleLine('READING PASSAGE 5 You should spend about 20 minutes on Question 1-13 which are based on Reading Passage 5'),
    true
  );
  assert.equal(matchReadingPreambleLine('READING PASSAGE 6'), true);
  assert.equal(matchReadingPreambleLine('READING PASSAGE 10'), true);
  assert.equal(matchReadingPreambleLine('Reading Passage 14: How Do We Find Our Way?'), false);

  const blocks = [
    { type: 'text', text: 'READING PASSAGE 5 You should spend about 20 minutes on Question 1-13 which are based on Reading Passage 5' },
    { type: 'text', text: 'World Ecotourism in the developing courtiers' },
    { type: 'text', text: 'A' },
    { type: 'text', text: longPara('Ecotourism conservation and local welfare', 5) },
    { type: 'text', text: 'Questions 1-5 Use the information in the passage.' },
    { type: 'text', text: '1. a place to improve local education.' },
    { type: 'text', text: 'READING PASSAGE 6' },
    { type: 'text', text: 'Rainwater Harvesting' },
    { type: 'text', text: longPara('Southern Sri Lanka drought mitigation tanks', 5) },
    { type: 'text', text: 'Questions 1-6 Choose NO MORE THAN THREE WORDS.' },
    { type: 'text', text: '1. Major way locals make a living?' },
    { type: 'text', text: 'READING PASSAGE 8' },
    { type: 'text', text: 'Otter' },
    { type: 'text', text: 'A' },
    { type: 'text', text: longPara('Otters have long thin bodies and short legs', 5) },
    { type: 'text', text: 'Questions 1-9 Which paragraph contains the following information?' },
    { type: 'text', text: '1. vision underwater.' },
    { type: 'text', text: 'READING PASSAGE 10' },
    { type: 'text', text: 'Copy your neighbour' },
    { type: 'text', text: 'A' },
    { type: 'text', text: longPara('Tropical butterfly mimicry rings rainforest diversity', 5) },
    { type: 'text', text: 'Questions 1-5 The reading Passage has seven paragraphs A-I.' },
    { type: 'text', text: '1. Criticism against flight height theory.' }
  ];

  const segments = splitMultiPassageReadingDocxBlocks(blocks, 'extra.docx');
  assert.equal(segments.length, 4);
  assert.deepEqual(
    segments.map(s => s.title),
    [
      'World Ecotourism in the developing courtiers',
      'Rainwater Harvesting',
      'Otter',
      'Copy your neighbour'
    ]
  );
});
