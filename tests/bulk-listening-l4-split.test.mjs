import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyListeningUploadFiles,
  isLikelyAnswerKeyFilename,
  matchAudioItemsToListeningDrafts,
  matchAnswerKeyBundlesToListeningDrafts,
  matchListeningTestBoundaryHeader,
  splitMultiTestListeningDocxBlocks,
  splitMultiTestListeningPdfPages
} from '../src/utils/bulkListeningMultiParser.js';

test('matchListeningTestBoundaryHeader accepts LISTENING 1..N & localized headers while rejecting prose false positives', () => {
  // Accepted headers
  const l1 = matchListeningTestBoundaryHeader('LISTENING 1');
  assert.equal(l1?.testNumber, 1);
  assert.equal(l1?.title, 'LISTENING 1');

  const l5 = matchListeningTestBoundaryHeader('LISTENING 5');
  assert.equal(l5?.testNumber, 5);
  assert.equal(l5?.title, 'LISTENING 5');

  const daily = matchListeningTestBoundaryHeader('DAILY LISTENING 3: Additional baggage allowance');
  assert.equal(daily?.testNumber, 3);
  assert.match(daily?.title || '', /LISTENING 3/i);
  assert.match(daily?.shortTitle || '', /Additional baggage/i);

  const vi = matchListeningTestBoundaryHeader('ĐỀ NGHE 2');
  assert.equal(vi?.testNumber, 2);

  const exam = matchListeningTestBoundaryHeader('EXAM 4');
  assert.equal(exam?.testNumber, 4);

  const set1 = matchListeningTestBoundaryHeader('SET 1');
  assert.equal(set1?.testNumber, 1);

  // Rejected prose false positives
  assert.equal(matchListeningTestBoundaryHeader('Listening 10 minutes daily'), null);
  assert.equal(matchListeningTestBoundaryHeader('Listening 2 is harder than listening 1.'), null);
  assert.equal(matchListeningTestBoundaryHeader('1. Listening 2'), null);
  assert.equal(matchListeningTestBoundaryHeader('Test 1 is easier than test 2.'), null);
  assert.equal(matchListeningTestBoundaryHeader('Set 1 table below for details.'), null);
});

test('splitMultiTestListeningPdfPages splits 15-page DAILY LIS (SH4) L4.pdf structure into 5 distinct Listening tests', () => {
  const pad = (label) => `${label} question prompt details and instructions. `.repeat(8);
  const pageTexts = [
    { pageNumber: 1, text: `LISTENING 1\nSECTION 2 Questions 11-20\nQuestions 11-15\nComplete the notes below.\nKINNEY HOTEL\n${pad('Kinney')}` },
    { pageNumber: 2, text: `Questions 16-20\nLabel the plan below.\nGROUND FLOOR OF KINNEY HOTEL\nSECTION 3 Questions 21-30\nTHE LIFE AND WORK OF LOUIS BRAILLE\n${pad('Braille')}` },
    { pageNumber: 3, text: `SECTION 4 Questions 31-40\n3 UNSOLVED MYSTERIES\n${pad('Art')}` },
    { pageNumber: 4, text: `LISTENING 2\nSECTION 1 Questions 1-10\nQuestions 1-4\nComplete the form below.\nSTUDENT INFORMATION\n${pad('Student')}` },
    { pageNumber: 5, text: `SECTION 3 Questions 21-30\nSTARBUCKS INVASION\n${pad('Starbucks')}` },
    { pageNumber: 6, text: `SECTION 4 Questions 31-40\nSECOND LANGUAGE ACQUISITION\n${pad('SLA')}` },
    { pageNumber: 7, text: `LISTENING 3\nSECTION 1 Questions 1-10\nComplete the note below.\nAdditional baggage allowance\n${pad('Baggage')}` },
    { pageNumber: 8, text: `SECTION 3 Questions 21-30\nLEATHER MANUFACTURING PROCESS\n${pad('Leather')}` },
    { pageNumber: 9, text: `SECTION 4 Questions 31-40\nLION vs. TIGER\n${pad('Lion')}` },
    { pageNumber: 10, text: `LISTENING 4\nSECTION 1 Questions 1-10\nComplete the form below.\nVivaldi Department Store Lost Property Report\n${pad('Vivaldi')}` },
    { pageNumber: 11, text: `SECTION 3 Questions 21-30\n${pad('Whales')}` },
    { pageNumber: 12, text: `SECTION 4 Questions 31-40\nCONFIRMATION BIAS\n${pad('Bias')}` },
    { pageNumber: 13, text: `LISTENING 5\nSECTION 1 Questions 1-10\nComplete the form below.\nRosemary and Thyme Pub\n${pad('Pub')}` },
    { pageNumber: 14, text: `Hilton Park\nSECTION 3 Questions 21-30\n${pad('Hilton')}` },
    { pageNumber: 15, text: `SECTION 4 Questions 31-40\nUNDERSTAND AN ASTEROID\n${pad('Asteroid')}` }
  ];

  const segments = splitMultiTestListeningPdfPages(pageTexts, 'Bản sao của L4.pdf');
  assert.equal(segments.length, 5, 'Should split L4.pdf into exactly 5 tests');
  assert.deepEqual(
    segments.map(s => `${s.startPage}-${s.endPage}`),
    ['1-3', '4-6', '7-9', '10-12', '13-15']
  );
  assert.match(segments[0].title, /LISTENING 1.*KINNEY HOTEL/i);
  assert.match(segments[1].title, /LISTENING 2.*STUDENT INFORMATION/i);
  assert.match(segments[2].title, /LISTENING 3.*Additional baggage allowance/i);
  assert.match(segments[3].title, /LISTENING 4.*Vivaldi Department Store/i);
  assert.match(segments[4].title, /LISTENING 5.*Rosemary and Thyme Pub/i);
});

test('splitMultiTestListeningPdfPages and splitMultiTestListeningDocxBlocks split headerless tests on Section 4 -> Section 1 cycle reset', () => {
  const blockText = (label) => `${label} question text details and instructions. `.repeat(8);
  const pdfPages = [
    { pageNumber: 1, text: `SECTION 1 Questions 1-10\nAlpha Form\n${blockText('Alpha1')}` },
    { pageNumber: 2, text: `SECTION 4 Questions 31-40\nAlpha Lecture\n${blockText('Alpha4')}` },
    { pageNumber: 3, text: `SECTION 1 Questions 1-10\nBeta Form\n${blockText('Beta1')}` },
    { pageNumber: 4, text: `SECTION 4 Questions 31-40\nBeta Lecture\n${blockText('Beta4')}` }
  ];
  const pdfSegs = splitMultiTestListeningPdfPages(pdfPages, 'no_headers.pdf');
  assert.equal(pdfSegs.length, 2, 'Headerless PDF should split into 2 tests on Section 4 -> Section 1');
  assert.deepEqual(pdfSegs.map(s => `${s.startPage}-${s.endPage}`), ['1-2', '3-4']);

  const docxBlocks = [
    { type: 'text', text: `SECTION 1 Questions 1-10\nFirst Test\n${blockText('One')}` },
    { type: 'text', text: `SECTION 4 Questions 31-40\n${blockText('OneEnd')}` },
    { type: 'text', text: `SECTION 1 Questions 1-10\nSecond Test\n${blockText('Two')}` },
    { type: 'image', name: 'map.png', mimeType: 'image/png', byteSize: 2048, dataUrl: 'data:image/png;base64,AAAA' }
  ];
  const docxSegs = splitMultiTestListeningDocxBlocks(docxBlocks, 'no_headers.docx');
  assert.equal(docxSegs.length, 2, 'Headerless DOCX should split into 2 tests on Section 4 -> Section 1');
  assert.equal(docxSegs[0].images.length, 0);
  assert.equal(docxSegs[1].images.length, 1);
});

test('Audio and Answer Key matchers strip repeated Vietnamese copy prefixes and match via parts[0] snippet', () => {
  const makeDraft = (id, title, part0Title, part0Context) => ({
    id,
    title,
    sourceLabel: `Bản sao của L4.pdf (Đề ${id})`,
    parts: [
      {
        title: part0Title,
        contextText: part0Context,
        clozeText: '',
        questions: [{ type: 'fill', questionNumber: 1, blankNum: 1, question: '1. Q', correctAnswer: '' }]
      }
    ]
  });

  // Deliberately give draft 1 a Section-2-derived title ("LISTENING 1 - KINNEY HOTEL") while parts[0] has the image-extracted form title
  const drafts = [
    makeDraft('d1', 'LISTENING 1 - KINNEY HOTEL', 'Part 1', 'Cianfanelli Property Loss/Damage Report Form'),
    makeDraft('d2', 'LISTENING 2 - STUDENT INFORMATION', 'Part 1', 'STUDENT INFORMATION'),
    makeDraft('d3', 'LISTENING 3 - Additional baggage allowance', 'Part 1', 'Additional baggage allowance'),
    makeDraft('d4', 'LISTENING 4 - Vivaldi Department Store Lost Property Report', 'Part 1', 'Vivaldi Department Store Lost Property Report'),
    makeDraft('d5', 'LISTENING 5 - Rosemary and Thyme Pub', 'Part 1', 'Rosemary and Thyme Pub')
  ];

  // Shuffled MP3s with single & repeated "Bản sao của " prefixes
  const audios = [
    { audioUrl: '/m/pub.mp3', audioFileName: 'Bản sao của  Rosemary and Thyme Pub.mp3' },
    { audioUrl: '/m/vivaldi.mp3', audioFileName: 'Bản sao của Vivaldi Department Store Lost Property Report.mp3' },
    { audioUrl: '/m/prop.mp3', audioFileName: 'Bản sao của Bản sao của  PROPERTY LOSS.mp3' },
    { audioUrl: '/m/bag.mp3', audioFileName: 'Bản sao của  ADDITIONAL BAGGAGE ALLOWANCE.mp3' },
    { audioUrl: '/m/stu.mp3', audioFileName: 'Bản sao của  STUDENT INFORMATION.mp3' }
  ];

  const audioMatched = matchAudioItemsToListeningDrafts(drafts, audios);
  assert.equal(audioMatched.matchedCount, 5);
  assert.equal(audioMatched.drafts[0].audioUrl, '/m/prop.mp3', 'PROPERTY LOSS.mp3 must match LISTENING 1 via parts[0] snippet');
  assert.equal(audioMatched.drafts[1].audioUrl, '/m/stu.mp3');
  assert.equal(audioMatched.drafts[2].audioUrl, '/m/bag.mp3');
  assert.equal(audioMatched.drafts[3].audioUrl, '/m/vivaldi.mp3');
  assert.equal(audioMatched.drafts[4].audioUrl, '/m/pub.mp3');

  // Shuffled answer key bundles
  const keyBundles = [
    { title: 'Rosemary and Thyme Pub', answerCount: 1, keyText: '1. pub_ans' },
    { title: 'Cianfanelli Property Loss/Damage Report Form', answerCount: 1, keyText: '1. prop_ans' },
    { title: 'Additional baggage allowance', answerCount: 1, keyText: '1. bag_ans' },
    { title: 'Vivaldi Department Store Lost Property Report', answerCount: 1, keyText: '1. vivaldi_ans' },
    { title: 'STUDENT INFORMATION', answerCount: 1, keyText: '1. stu_ans' }
  ];

  const keyMatched = matchAnswerKeyBundlesToListeningDrafts(drafts, keyBundles);
  assert.equal(keyMatched.matchedDraftCount, 5);
  assert.equal(keyMatched.drafts[0].parts[0].questions[0].correctAnswer, 'prop_ans');
  assert.equal(keyMatched.drafts[1].parts[0].questions[0].correctAnswer, 'stu_ans');
  assert.equal(keyMatched.drafts[2].parts[0].questions[0].correctAnswer, 'bag_ans');
  assert.equal(keyMatched.drafts[3].parts[0].questions[0].correctAnswer, 'vivaldi_ans');
  assert.equal(keyMatched.drafts[4].parts[0].questions[0].correctAnswer, 'pub_ans');
});

test('classifyListeningUploadFiles auto-sorts DAILY LIS (SH4) folder into exam PDF, answer key DOCX, and 5 MP3s', () => {
  assert.equal(isLikelyAnswerKeyFilename('Bản sao của Bản sao của ans lis L4.docx'), true);
  assert.equal(isLikelyAnswerKeyFilename('ĐÁP ÁN L7.docx'), true);
  assert.equal(isLikelyAnswerKeyFilename('answer_key_L6.pdf'), true);
  assert.equal(isLikelyAnswerKeyFilename('Bản sao của L4.pdf'), false);
  assert.equal(isLikelyAnswerKeyFilename('Listening 4.pdf'), false);
  assert.equal(isLikelyAnswerKeyFilename('TEST 6.docx'), false);
  assert.equal(isLikelyAnswerKeyFilename('Kinney Hotel.pdf'), false);

  const files = [
    { name: 'Bản sao của L4.pdf', type: 'application/pdf' },
    { name: 'Bản sao của Bản sao của ans lis L4.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    { name: 'Bản sao của  ADDITIONAL BAGGAGE ALLOWANCE.mp3', type: 'audio/mpeg' },
    { name: 'Bản sao của  PROPERTY LOSS.mp3', type: 'audio/mpeg' },
    { name: 'Bản sao của  Rosemary and Thyme Pub.mp3', type: 'audio/mpeg' },
    { name: 'Bản sao của  STUDENT INFORMATION.mp3', type: 'audio/mpeg' },
    { name: 'Bản sao của Vivaldi Department Store Lost Property Report.mp3', type: 'audio/mpeg' }
  ];

  const sorted = classifyListeningUploadFiles(files);
  assert.equal(sorted.examFiles.length, 1);
  assert.equal(sorted.examFiles[0].name, 'Bản sao của L4.pdf');
  assert.equal(sorted.answerKeyFiles.length, 1);
  assert.equal(sorted.answerKeyFiles[0].name, 'Bản sao của Bản sao của ans lis L4.docx');
  assert.equal(sorted.misplacedAnswerKeyFiles.length, 1);
  assert.equal(sorted.audioFiles.length, 5);
  assert.equal(sorted.rejectedLegacyDocFiles.length, 0);
});
