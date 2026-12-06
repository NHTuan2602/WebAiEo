import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';
import {
  extractOrderedDocxBlocks,
  getListeningDraftAnswerStats,
  matchAnswerKeyBundlesToListeningDrafts,
  matchAudioItemsToListeningDrafts,
  parseMultiTestAnswerKeyBlocks,
  parseMultiTestAnswerKeyFromSpreadsheet,
  splitMultiTestListeningDocxBlocks,
  splitMultiTestListeningPdfPages
} from '../src/utils/bulkListeningMultiParser.js';
import {
  KNIGHT_CHARACTER_SKINS,
  REVIVE_DECISION_SEC,
  normalizeKnightRpgProfile,
  shouldHideKnightArenaTopHeader
} from '../src/constants/knightRpgData.js';
import {
  KNIGHT_PVP_BAN_PHASE_SEC,
  KNIGHT_PVP_BAN_POOL_SIZE,
  KNIGHT_PVP_DAILY_RECOVERY_CAP,
  KNIGHT_PVP_FREEZE_MS,
  KNIGHT_PVP_MAX_REPUTATION,
  KNIGHT_PVP_MIN_REPUTATION_TO_PLAY,
  KNIGHT_PVP_RANK_TIERS,
  KNIGHT_PVP_ROULETTE_SPIN_MS,
  KNIGHT_PVP_TOPIC_REVEAL_SEC,
  applyCampaignReputationRecovery,
  applyKnightPvpBanChoice,
  applyPvpForfeitReputationPenalty,
  buildKnightPvpTopicCatalog,
  createKnightPvpTopicDraft,
  getKnightPvpRankProgress,
  getKnightPvpRankTier,
  hasKnightPvpClinchedWin,
  normalizeKnightPvpProfile,
  resolveKnightPvpTopicDraftStep
} from '../src/constants/knightPvpData.js';
import { VOCAB_PRESETS } from '../src/constants/seedData.js';
import { KNIGHT_FINISHER_SFX_URL } from '../src/utils/knightFinisherSfx.js';
import { resolveBattleTitleBadgePayload } from '../src/utils/knightBattleTitleHelper.js';
import {
  KNIGHT_5STAR_FINISHER_REGISTRY,
  resolveHeroFinisherSpec
} from '../src/utils/knightFinisherVfx.js';
import {
  buildAnswerKeyMap,
  normalizeReadingAnswerValuesForQuestion,
  repairReadingPdfNumbering,
  resolveTfngOptionsForQuestion
} from '../src/utils/readingNumberRepair.js';
import { matchChoiceOption } from '../src/utils/examHelpers.js';
import { parseAnswerKeyText } from '../src/utils/clozeHelpers.js';
import {
  buildListeningDisplayBlocks,
  cleanListeningTrackContextAndEnrichQuestions,
  groupQuestionsForRendering,
  stripDuplicatedInlineMcqOptionsFromStem
} from '../src/utils/examUiHelpers.js';
import { buildDailyListeningTestObjects } from '../src/utils/dailyBulkListeningHelpers.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

// ==========================================
// VIỆC 1: MULTI-TEST LISTENING SPLIT + MIXED ANSWER KEY AUTO-MATCH
// ==========================================
test('VIỆC 1: Multi-test Listening PDF/DOCX split, mixed image+text answer keys & auto-matching', async () => {
  // 1a. Multi-test PDF splitting including mid-page Test 8 -> Test 9 boundary on page 13
  const pdfPages = [
    { pageNumber: 1, text: 'TEST 6 Millennium Office Supplies CUSTOMER ORDER FORM\nPART 1 Questions 1-10\nAccount number 1 ......\n' + 'x '.repeat(80) },
    { pageNumber: 4, text: 'PART 4 Questions 31-40\nFinal notes on office supplies.' },
    { pageNumber: 5, text: 'TEST 7\nBANK ACCOUNT OPENING FORM\nPART 1 Questions 1-10\nName 1 ......\n' + 'y '.repeat(80) },
    { pageNumber: 9, text: 'TEST 8 Hostel accommodation\nPART 1 Questions 1-10\n' + 'z '.repeat(80) },
    { pageNumber: 13, text: '40. Final item of Test 8.\nTEST 9 Writing competition\nPART 1 Questions 1-10\n' + 'w '.repeat(80) },
    { pageNumber: 17, text: 'TEST 10 Goodbye Party for John\nPART 1 Questions 1-10\n' + 'q '.repeat(80) }
  ];
  const pdfSplit = splitMultiTestListeningPdfPages(pdfPages, 'TONG_5_TEST_L6.pdf');
  assert.equal(pdfSplit.length, 5, 'Should split 5 distinct Listening tests from bundled PDF');
  assert.match(pdfSplit[0].title, /TEST 6/i);
  assert.match(pdfSplit[1].title, /TEST 7.*BANK ACCOUNT/i);
  assert.match(pdfSplit[2].title, /TEST 8.*Hostel/i);
  assert.match(pdfSplit[3].title, /TEST 9.*Writing competition/i);
  assert.equal(pdfSplit[3].startPage, 13, 'TEST 9 must detect mid-page start on page 13');
  assert.match(pdfSplit[4].title, /TEST 10.*Goodbye Party/i);

  // 1b. Multi-test DOCX blocks preserving embedded map image on the exact Test
  const docxBlocks = [
    { type: 'text', text: 'TEST 6 Millennium Office Supplies\n' + 'Part 1 form details '.repeat(12) },
    { type: 'text', text: 'TEST 8 Hostel accommodation\nPART 2\nQuestions 17 - 20\nThe map below has FOUR gaps.' + ' details '.repeat(20) },
    { type: 'image', name: 'image1.png', mimeType: 'image/png', byteSize: 4096, dataUrl: 'data:image/png;base64,AAAA' },
    { type: 'text', text: 'TEST 9 Writing competition\nPART 1 Questions 1-10\n' + 'details '.repeat(20) }
  ];
  const docxSplit = splitMultiTestListeningDocxBlocks(docxBlocks, 'L6.docx');
  assert.equal(docxSplit.length, 3);
  assert.equal(docxSplit[0].images.length, 0);
  assert.equal(docxSplit[1].images.length, 1, 'Embedded Map must stay attached strictly to TEST 8');
  assert.match(docxSplit[1].images[0].nearText, /Questions 17 - 20/);
  assert.equal(docxSplit[2].images.length, 0);

  // 1c. Mixed answer key blocks: Test A has embedded image table (OCR), Test B has 40 plain text rows
  let ocrCalls = 0;
  const keyBlocks = [
    { type: 'text', text: 'TEST Advertisement for Old Laptop' },
    { type: 'image', name: 'key1.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,BBBB' },
    { type: 'text', text: 'TEST THE SUNRISE HOTEL' },
    {
      type: 'table',
      rows: Array.from({ length: 40 }, (_, i) => [`WORD_${i + 1}`])
    }
  ];
  const parsedKeys = await parseMultiTestAnswerKeyBlocks(keyBlocks, {
    ocrImageFn: async (imgs) => {
      ocrCalls += 1;
      assert.equal(imgs.length, 1);
      return Array.from({ length: 40 }, (_, i) => `${i + 1}. OCR_${i + 1}`).join('\n');
    }
  });
  assert.equal(ocrCalls, 1, 'Vision OCR must run ONLY for image-based answer key section');
  assert.equal(parsedKeys.length, 2);
  assert.equal(parsedKeys[0].answerCount, 40);
  assert.equal(parsedKeys[0].usedVisionOcr, true);
  assert.equal(parsedKeys[1].answerCount, 40);
  assert.equal(parsedKeys[1].usedVisionOcr, false);

  // 1d. Spreadsheet CSV answer key parsing
  const csvKeys = await parseMultiTestAnswerKeyFromSpreadsheet({
    csvText: 'TEST Alpha Listening\n1,Garden\n2,145\nTEST Beta Listening\n1,Library\n2,B',
    fileName: 'keys.csv'
  });
  assert.equal(csvKeys.length, 2);
  assert.equal(csvKeys[0].answersMap.get(1), 'Garden');
  assert.equal(csvKeys[1].answersMap.get(2), 'B');

  // 1e. Auto-matching answer key bundles to Listening drafts (out-of-order titles -> matched by title!)
  const make40Draft = (id, title) => ({
    id,
    title,
    sourceLabel: `${title}.pdf`,
    parts: [0, 1, 2, 3].map(pIdx => ({
      title: `Part ${pIdx + 1}`,
      questions: Array.from({ length: 10 }, (_, k) => {
        const qn = pIdx * 10 + k + 1;
        return { type: 'fill', questionNumber: qn, blankNum: qn, question: `${qn}. Q`, correctAnswer: '' };
      })
    }))
  });
  const drafts = [
    make40Draft('d1', 'THE SUNRISE HOTEL'),
    make40Draft('d2', 'Advertisement for Old Laptop')
  ];
  const matched = matchAnswerKeyBundlesToListeningDrafts(drafts, parsedKeys);
  assert.equal(matched.matchedDraftCount, 2);
  assert.equal(matched.totalAnswersApplied, 80);
  assert.equal(matched.drafts[0].parts[0].questions[0].correctAnswer, 'WORD_1');
  assert.equal(matched.drafts[0].parts[3].questions[9].correctAnswer, 'WORD_40');
  assert.equal(matched.drafts[1].parts[0].questions[0].correctAnswer, 'OCR_1');
  assert.equal(matched.drafts[1].parts[3].questions[9].correctAnswer, 'OCR_40');

  // 1f. Verify directly against attached real user .docx samples if present on disk
  const l6Path = 'C:/Users/tuan/.gemini/antigravity/brain/51ae9e96-9428-498d-a95c-6557d3e25e2d/.user_uploaded/media_1796509590796_e73ee803.docx';
  const l8Path = 'C:/Users/tuan/.gemini/antigravity/brain/51ae9e96-9428-498d-a95c-6557d3e25e2d/.user_uploaded/media_1796509278224_6578778f.docx';
  if (fs.existsSync(l6Path) && fs.existsSync(l8Path)) {
    const l6Buf = fs.readFileSync(l6Path);
    const l6Doc = await extractOrderedDocxBlocks(l6Buf.buffer.slice(l6Buf.byteOffset, l6Buf.byteOffset + l6Buf.byteLength), 'L6.docx');
    const l6Segs = splitMultiTestListeningDocxBlocks(l6Doc.blocks, 'L6.docx');
    assert.equal(l6Segs.length, 5);
    assert.equal(l6Segs[2].images.length, 1, 'Real L6 TEST 8 must extract its embedded Map image');

    const l8Buf = fs.readFileSync(l8Path);
    const l8Doc = await extractOrderedDocxBlocks(l8Buf.buffer.slice(l8Buf.byteOffset, l8Buf.byteOffset + l8Buf.byteLength), 'L8.docx');
    const l8Bundles = await parseMultiTestAnswerKeyBlocks(l8Doc.blocks, {
      ocrImageFn: async () => Array.from({ length: 40 }, (_, i) => `${i + 1}. IMG_${i + 1}`).join('\n')
    });
    assert.equal(l8Bundles.length, 5);
    assert.ok(l8Bundles.every(b => b.answerCount === 40), 'All 5 tests in real ĐÁP_ÁN_L8.docx must yield 40 answers');
  }
});

// ==========================================
// VIỆC 2 & 5 (UNIT): REPUTATION + 7-TIER RANKING + HERO SYNC
// ==========================================
test('VIỆC 2 & 5 (Unit): Reputation limits, daily VN recovery cap, 7-tier Ranks & hero sync', () => {
  // Default reputation = 10 for legacy profiles without reputation field
  const legacy = normalizeKnightPvpProfile({ rp: 120, wins: 3, losses: 1 });
  assert.equal(legacy.reputation, KNIGHT_PVP_MAX_REPUTATION);

  // Forfeit deducts -1 down to floor 0
  let p = normalizeKnightPvpProfile({ reputation: 5 });
  p = applyPvpForfeitReputationPenalty(p).nextProfile;
  assert.equal(p.reputation, 4);
  assert.ok(p.reputation < KNIGHT_PVP_MIN_REPUTATION_TO_PLAY);

  // Chinh Chiến recovery: +1 per match, capped at +5/day VN UTC+7, resets next day, max 10
  let repState = normalizeKnightPvpProfile({ reputation: 2 });
  for (let i = 1; i <= 7; i += 1) {
    const res = applyCampaignReputationRecovery(repState, '2026-12-06');
    repState = res.nextProfile;
    if (i <= KNIGHT_PVP_DAILY_RECOVERY_CAP) {
      assert.equal(res.recovered, 1);
    } else {
      assert.equal(res.recovered, 0, 'Must stop recovering after 5/day cap');
    }
  }
  assert.equal(repState.reputation, 7, '2 + 5/day cap = 7');
  assert.equal(repState.reputationRecoveredToday, 5);

  // Next VN day resets daily recovery counter cleanly and caps total at 10
  for (let i = 1; i <= 5; i += 1) {
    const res = applyCampaignReputationRecovery(repState, '2026-12-07');
    repState = res.nextProfile;
  }
  assert.equal(repState.reputation, 10, 'Total reputation never exceeds 10');

  // 7 classic Rank tiers
  assert.equal(KNIGHT_PVP_RANK_TIERS.length, 7);
  assert.deepEqual(
    KNIGHT_PVP_RANK_TIERS.map(t => t.label),
    ['Đồng', 'Bạc', 'Vàng', 'Bạch Kim', 'Kim Cương', 'Cao Thủ', 'Thách Đấu']
  );
  assert.equal(getKnightPvpRankTier(0).label, 'Đồng');
  assert.equal(getKnightPvpRankTier(150).label, 'Bạc');
  assert.equal(getKnightPvpRankTier(350).label, 'Vàng');
  assert.equal(getKnightPvpRankTier(600).label, 'Bạch Kim');
  assert.equal(getKnightPvpRankTier(900).label, 'Kim Cương');
  assert.equal(getKnightPvpRankTier(1250).label, 'Cao Thủ');
  assert.equal(getKnightPvpRankTier(1650).label, 'Thách Đấu');

  const prog = getKnightPvpRankProgress(75);
  assert.equal(prog.currentTier.id, 'bronze');
  assert.equal(prog.nextTier.id, 'silver');
  assert.equal(prog.rpToNext, 75);
  assert.equal(prog.progressPct, 50);

  // Unified equippedSkin / equippedCharacterId normalization
  const rpg = normalizeKnightRpgProfile({
    unlockedSkins: ['knight_arthur', 'chill_guy_hands_pocket'],
    equippedCharacterId: 'chill_guy_hands_pocket'
  });
  assert.equal(rpg.equippedSkin, 'chill_guy_hands_pocket');
  assert.equal(rpg.equippedCharacterId, 'chill_guy_hands_pocket');
});

// ==========================================
// VIỆC 3 & 4: OVERHEAD TITLE STYLE + 27 UNIQUE 5★ FINISHERS + ZERO "SLOW MOTION"
// ==========================================
test('VIỆC 3 & 4: Overhead Title badge resolution, 27 unique 5★ finishers, 4★ default & zero SLOW MOTION text', () => {
  // Title badge payload preserves colors & shimmer flag
  const vipBadge = resolveBattleTitleBadgePayload({
    id: 'vip_gold',
    label: 'Chủ Tịch IELTS',
    icon: '👑',
    isVipBundleTitle: true,
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-400'
  });
  assert.equal(vipBadge.label, 'Chủ Tịch IELTS');
  assert.equal(vipBadge.icon, '👑');
  assert.equal(vipBadge.isShimmer, true);
  assert.ok(vipBadge.borderColor);

  // Every 5★ hero has its OWN unique finisher id & styleKey!
  const fiveStarHeroes = KNIGHT_CHARACTER_SKINS.filter(s => s.starRarity === 5);
  const fourStarHeroes = KNIGHT_CHARACTER_SKINS.filter(s => s.starRarity <= 4);
  assert.ok(fiveStarHeroes.length >= 27, `Expected >= 27 5★ heroes, got ${fiveStarHeroes.length}`);

  const seenIds = new Set();
  const seenStyles = new Set();
  for (const hero of fiveStarHeroes) {
    assert.ok(KNIGHT_5STAR_FINISHER_REGISTRY[hero.id], `Missing 5★ finisher registry entry for ${hero.id}`);
    const spec = resolveHeroFinisherSpec(hero);
    assert.equal(spec.isCustom5Star, true);
    assert.equal(seenIds.has(spec.id), false, `Duplicate finisher id for ${hero.id}`);
    assert.equal(seenStyles.has(spec.styleKey), false, `Duplicate finisher styleKey for ${hero.id}: ${spec.styleKey}`);
    seenIds.add(spec.id);
    seenStyles.add(spec.styleKey);
  }

  // Every 4★ hero stays on the default finisher
  for (const hero4 of fourStarHeroes) {
    const spec4 = resolveHeroFinisherSpec(hero4);
    assert.equal(spec4.isCustom5Star, false);
    assert.equal(spec4.id, 'default_4star');
  }

  // Zero visible "SLOW MOTION" UI strings in KnightPvpArena.jsx
  const pvpSource = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'game', 'KnightPvpArena.jsx'), 'utf8');
  const visibleSlowMoUi = pvpSource
    .split('\n')
    .filter(line => !line.trim().startsWith('//') && !line.trim().startsWith('{/*') && /SLOW\s*-?\s*MOTION/i.test(line));
  assert.deepEqual(visibleSlowMoUi, [], 'Must not render any visible "SLOW MOTION" text in UI');
});

// ==========================================
// VIỆC 6: READING AI ANSWER KEY PRIORITY & NORMALIZATION
// ==========================================
test('VIỆC 6: Reading AI prioritizes printed Answer Key over AI guesses & normalizes TFNG/YNNG/Matching/Fill', () => {
  const answerKey = buildAnswerKeyMap([
    { questionNumber: 1, answers: ['F'] },           // Printed key says FALSE (shorthand F)
    { questionNumber: 2, answers: ['NG'] },          // Printed key says NOT GIVEN (shorthand NG)
    { questionNumber: 3, answers: ['Y'] },           // Y/N/NG question -> YES
    { questionNumber: 4, answers: ['IV.'] },         // Matching headings -> iv
    { questionNumber: 5, answers: ['(C)'] },         // Matching info -> C
    { questionNumber: 6, answers: ['H'] },           // Summary box -> H future
    { questionNumber: 7, answers: ['bread and butter'] }, // Fill with "and" must NOT split!
    { questionNumber: 8, answers: ['B'] },
    { questionNumber: 9, answers: ['D'] }
  ]);

  const rawPassages = [
    {
      title: 'Passage 1',
      passageText: 'A First paragraph.\n\nB Second paragraph.\n\nC Third paragraph.',
      clozeText: 'Summary: {{6}} and {{7}}.',
      questions: [
        // AI guessed wrong inline answer "TRUE", but printed key says F (FALSE) -> Key MUST WIN!
        {
          questionNumber: 1,
          type: 'tfng',
          instruction: 'Do the following statements agree with the information given in Reading Passage 1? Write TRUE, FALSE or NOT GIVEN.',
          question: '1. Statement one',
          options: ['TRUE', 'FALSE', 'NOT GIVEN'],
          correctAnswer: 'TRUE'
        },
        {
          questionNumber: 2,
          type: 'tfng',
          instruction: 'TRUE, FALSE or NOT GIVEN',
          question: '2. Statement two',
          options: [],
          correctAnswer: 'FALSE'
        },
        // YES / NO / NOT GIVEN rubric with wrong default options -> MUST become YES/NO/NOT GIVEN!
        {
          questionNumber: 3,
          type: 'tfng',
          instruction: 'Do the following statements agree with the claims of the writer? Write YES, NO or NOT GIVEN.',
          question: '3. Writer claim',
          options: ['TRUE', 'FALSE', 'NOT GIVEN'],
          correctAnswer: 'NO'
        },
        {
          questionNumber: 4,
          type: 'matching_headings',
          question: '4. Paragraph A',
          options: ['i', 'ii', 'iii', 'iv', 'v'],
          correctAnswer: 'i'
        },
        {
          questionNumber: 5,
          type: 'matching_information',
          question: '5. A mention of early glassmaking',
          options: ['A', 'B', 'C', 'D'],
          correctAnswer: 'A'
        },
        {
          questionNumber: 6,
          blankNum: 6,
          type: 'summary_box',
          question: '6. Looking toward the ____',
          options: ['A past', 'B present', 'H future'],
          correctAnswer: 'A past'
        },
        {
          questionNumber: 7,
          blankNum: 7,
          type: 'fill',
          question: '7. Staple food was ____',
          options: [],
          correctAnswer: 'wrong guess'
        },
        {
          questionNumber: 8,
          questionEndNumber: 9,
          type: 'mcq',
          question: '8-9. Choose TWO letters.',
          options: ['A. Alpha', 'B. Beta', 'C. Gamma', 'D. Delta'],
          requiredSelections: 2,
          correctAnswer: 'A. Alpha',
          correctAnswers: ['A. Alpha', 'C. Gamma']
        }
      ]
    }
  ];

  const repaired = repairReadingPdfNumbering(rawPassages, { answerKey });
  const qs = repaired.passages[0].questions;

  assert.equal(qs[0].correctAnswer, 'FALSE', 'Printed key F must override AI inline guess TRUE');
  assert.deepEqual(qs[0].options, ['TRUE', 'FALSE', 'NOT GIVEN']);
  assert.equal(qs[1].correctAnswer, 'NOT GIVEN', 'Shorthand NG must expand to NOT GIVEN');
  assert.deepEqual(qs[2].options, ['YES', 'NO', 'NOT GIVEN'], 'Writer claims rubric must use YES/NO/NOT GIVEN');
  assert.equal(qs[2].correctAnswer, 'YES', 'Printed key Y must normalize to YES');
  assert.equal(qs[3].correctAnswer, 'iv', 'Roman numeral IV. must match option iv');
  assert.equal(qs[4].correctAnswer, 'C', 'Parenthesized (C) must match option C');
  assert.equal(qs[5].correctAnswer, 'H future', 'Word-box letter H must match canonical "H future"');
  assert.equal(qs[6].correctAnswer, 'bread and butter', 'Fill answer containing "and" must stay intact');
  assert.deepEqual(qs[7].correctAnswers, ['B. Beta', 'D. Delta'], 'Multi-select MCQ range 8-9 must use keys 8 & 9');

  // Direct unit checks
  assert.equal(matchChoiceOption('ng', ['YES', 'NO', 'NOT GIVEN']), 'NOT GIVEN');
  assert.equal(matchChoiceOption('(B)', ['A. One', 'B. Two', 'C. Three']), 'B. Two');
  assert.deepEqual(
    resolveTfngOptionsForQuestion({ instruction: 'Agree with the views of the writer? YES, NO or NOT GIVEN' }),
    ['YES', 'NO', 'NOT GIVEN']
  );
  const fillNorm = normalizeReadingAnswerValuesForQuestion(['colour / color'], { type: 'fill', options: [] });
  assert.equal(fillNorm.correctAnswer, 'colour|color');
});

// ==========================================
// SERVER E2E: VIỆC 2, 3 & 5 (REPUTATION, HERO SYNC, TITLE BADGE, 7-TIER PROMOTION)
// ==========================================
test('Server E2E: 1vs1 Reputation gate & recovery, Hero sync, Overhead title & Rank promotion', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-six-feat-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const futureVip = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const seedStore = {
    version: 1,
    users: {
      student1: {
        username: 'student1',
        name: 'Minh Anh',
        role: 'student',
        passwordHash: makeScryptHash('pass123'),
        aieoVipExpiresAt: futureVip,
        equippedTitleId: 'newbie',
        knightRpgProfile: {
          gold: 500,
          keys: 2,
          unlockedSkins: ['knight_arthur', 'chill_guy_hands_pocket'],
          equippedSkin: 'knight_arthur'
        },
        knightPvpProfile: {
          rp: 130, // Just 20 RP below Silver (150) -> 1 win promotes Đồng -> Bạc!
          peakRp: 130,
          wins: 3,
          losses: 0,
          reputation: 10
        }
      }
    },
    tests: [],
    attempts: [],
    rooms: {}
  };
  fs.writeFileSync(dataFile, JSON.stringify(seedStore, null, 2));

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  process.env.KNIGHT_PVP_TEST_FAST_TIMERS = '1';
  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
  });
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: dataFile,
    notifier: mockNotifier
  });
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    delete process.env.KNIGHT_PVP_TEST_FAST_TIMERS;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // Login student1
  const loginRes = await fetch(`${baseUrl}/api/sync/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'student1', password: 'pass123' })
  });
  assert.equal(loginRes.status, 200);
  const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
  assert.ok(cookie, 'Must receive session cookie');

  const postAction = async (type, payload = {}) => {
    const r = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ type, payload })
    });
    const body = await r.json();
    return { status: r.status, body, snap: body.snapshot || body };
  };

  // 1. Switching hero in Chinh Chiến does NOT deduct reputation & syncs equippedSkin
  const equipRes = await postAction('SUBMIT_PRACTICE_GAME_SCORE', {
    score: 0,
    passedCount: 1,
    totalCount: 1,
    mode: 'knight_equip_sync',
    gameType: 'knight_rpg',
    knightRpgProfile: {
      unlockedSkins: ['knight_arthur', 'chill_guy_hands_pocket'],
      equippedSkin: 'chill_guy_hands_pocket'
    }
  });
  assert.equal(equipRes.status, 200);
  assert.equal(equipRes.snap.knightPvpRealtime.myPvpProfile.reputation, 10, 'Hero switch must NEVER deduct reputation');
  assert.equal(equipRes.snap.knightPvpRealtime.myEquippedSkin, 'chill_guy_hands_pocket');

  // 2. Enter READY_CHECK then leave BEFORE match starts -> ZERO reputation penalty!
  const find1 = await postAction('KNIGHT_PVP_FIND_MATCH', {
    topicId: 'core',
    topicLabel: 'IELTS Core',
    equippedSkin: 'chill_guy_hands_pocket',
    spawnNpcNow: true
  });
  assert.equal(find1.status, 200);
  const match1 = find1.snap.knightPvpRealtime.activeMatch;
  assert.equal(match1.status, 'READY_CHECK');
  assert.equal(match1.p1.skinId, 'chill_guy_hands_pocket', '1vs1 fighter must use exact synced hero from Chinh Chiến');
  assert.ok(match1.p1.titleBadge?.label, '1vs1 fighter slot must carry overhead Title badge');

  const leaveBeforeStart = await postAction('KNIGHT_PVP_LEAVE_ROOM', {});
  assert.equal(leaveBeforeStart.status, 200);
  assert.equal(
    leaveBeforeStart.snap.knightPvpRealtime.myPvpProfile.reputation,
    10,
    'Leaving during READY_CHECK/lobby must NEVER deduct reputation'
  );

  // Helper: advance READY_CHECK -> TOPIC_BAN (6 random topics, ban 1) -> SPINNING/REVEAL -> PLAYING
  const acceptAndCompleteTopicBan = async (matchId, banIdx = 0) => {
    const acc = await postAction('KNIGHT_PVP_ACCEPT_READY', { matchId });
    const banMatch = acc.snap.knightPvpRealtime.activeMatch;
    assert.equal(banMatch.status, 'TOPIC_BAN', 'Accepted match must enter 6-topic Ban-Pick phase');
    assert.equal(banMatch.topicDraft.pool.length, KNIGHT_PVP_BAN_POOL_SIZE, 'Ban-Pick must present 6 random topics');
    const chosenBanId = banMatch.topicDraft.pool[banIdx]?.id || '';
    const afterBan = await postAction('KNIGHT_PVP_BAN_TOPIC', { matchId, topicId: chosenBanId });
    const postBanMatch = afterBan.snap.knightPvpRealtime.activeMatch;
    assert.equal(postBanMatch.topicDraft.p1BannedTopicId, chosenBanId);
    assert.notEqual(
      postBanMatch.topicDraft.selectedTopicId,
      chosenBanId,
      'Final random topic must never be the banned topic'
    );
    await new Promise(r => setTimeout(r, 340));
    const ticked = await postAction('KNIGHT_PVP_TICK_TOPIC_DRAFT', { matchId });
    return ticked;
  };

  // 3. Accept READY_CHECK -> finish TOPIC_BAN -> enter PLAYING -> forfeit mid-match -> deducts -1 reputation (10 -> 4 over 6 forfeits)!
  for (let drop = 0; drop < 6; drop += 1) {
    const f = await postAction('KNIGHT_PVP_FIND_MATCH', {
      topicId: 'core',
      topicLabel: 'IELTS Core',
      equippedSkin: 'chill_guy_hands_pocket',
      spawnNpcNow: true
    });
    assert.equal(f.status, 200);
    const mId = f.snap.knightPvpRealtime.activeMatch.id;
    const playingRes = await acceptAndCompleteTopicBan(mId, drop % 6);
    assert.equal(playingRes.snap.knightPvpRealtime.activeMatch.status, 'PLAYING');

    const forfeit = await postAction('KNIGHT_PVP_LEAVE_ROOM', {});
    assert.equal(forfeit.status, 200);
    assert.equal(
      forfeit.snap.knightPvpRealtime.myPvpProfile.reputation,
      10 - (drop + 1),
      `Forfeit #${drop + 1} during active PLAYING match must deduct -1 reputation`
    );
  }

  // 4. Reputation is now 4 (< 5) -> 1vs1 matchmaking & rooms are BLOCKED (403)!
  const blockedFind = await postAction('KNIGHT_PVP_FIND_MATCH', { topicId: 'core', spawnNpcNow: true });
  assert.equal(blockedFind.status, 403);
  assert.match(blockedFind.body.error, /Uy tín.*4\/10.*Chinh Chiến/i);

  const blockedRoom = await postAction('KNIGHT_PVP_CREATE_ROOM', { topicId: 'core' });
  assert.equal(blockedRoom.status, 403);

  // 5. Completing 1 Chinh Chiến match restores +1 reputation (4 -> 5), unlocking 1vs1!
  const recover1 = await postAction('SUBMIT_PRACTICE_GAME_SCORE', {
    matchId: 'chinh_chien_rec_1',
    score: 2500,
    passedCount: 8,
    totalCount: 8,
    mode: 'knight_full_4',
    gameType: 'knight_rpg',
    gameCompleted: true
  });
  assert.equal(recover1.status, 200);
  assert.equal(recover1.snap.knightPvpRealtime.myPvpProfile.reputation, 5, '1 Chinh Chiến completion restores +1 reputation');

  // 6. Now 1vs1 is unlocked! Start NPC match and verify Rank Promotion (Đồng 130 RP -> Bạc 168 RP)!
  const findPromo = await postAction('KNIGHT_PVP_FIND_MATCH', {
    topicId: 'core',
    topicLabel: 'IELTS Core',
    equippedSkin: 'chill_guy_hands_pocket',
    spawnNpcNow: true
  });
  assert.equal(findPromo.status, 200);
  const promoMatchId = findPromo.snap.knightPvpRealtime.activeMatch.id;
  const promoPlaying = await acceptAndCompleteTopicBan(promoMatchId, 0);
  assert.equal(promoPlaying.snap.knightPvpRealtime.activeMatch.status, 'PLAYING');

  // Wait minimal anti-cheat elapsed threshold (3.6s) before finishing match
  await new Promise(r => setTimeout(r, 3650));

  const finishRes = await postAction('KNIGHT_PVP_FINISH_NPC_MATCH', {
    matchId: promoMatchId,
    p1RoundsWon: 3,
    p2RoundsWon: 1,
    totalCorrectHits: 10,
    totalThunderStrikes: 0,
    totalFreezes: 0,
    tiebreakerTriggered: false
  });
  assert.equal(finishRes.status, 200);
  const reward = finishRes.snap.knightPvpRealtime.activeMatch.rewards.p1;
  assert.equal(reward.didWin, true);
  assert.equal(reward.tierBeforeLabel, 'Đồng');
  assert.equal(reward.tierLabel, 'Bạc');
  assert.equal(reward.rankChange, 'promoted', 'Winning across 150 RP threshold must trigger promotion Đồng -> Bạc');
  assert.equal(reward.reputation, 5, 'Winning ranked match must preserve current reputation without resetting');
  assert.equal(finishRes.snap.knightPvpLeaderboard[0].tierLabel, 'Bạc');
  assert.equal(finishRes.snap.knightPvpLeaderboard[0].skinId, 'chill_guy_hands_pocket');
});

// ==========================================
// REGRESSION: MAP IMAGE PLACEMENT ON Q16-20 & ĐÁP ÁN L7 MULTI-TEST DOCX AUTO-NUMBERING
// ==========================================
function buildMinimalStoredZip(files = []) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const writeU16 = (buf, pos, val) => {
    buf[pos] = val & 0xff;
    buf[pos + 1] = (val >>> 8) & 0xff;
  };
  const writeU32 = (buf, pos, val) => {
    buf[pos] = val & 0xff;
    buf[pos + 1] = (val >>> 8) & 0xff;
    buf[pos + 2] = (val >>> 16) & 0xff;
    buf[pos + 3] = (val >>> 24) & 0xff;
  };

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const dataBytes = typeof f.content === 'string' ? enc.encode(f.content) : new Uint8Array(f.content);

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    writeU32(local, 0, 0x04034b50);
    writeU16(local, 4, 20);
    writeU16(local, 8, 0); // store
    writeU32(local, 18, dataBytes.length);
    writeU32(local, 22, dataBytes.length);
    writeU16(local, 26, nameBytes.length);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    writeU32(central, 0, 0x02014b50);
    writeU16(central, 4, 20);
    writeU16(central, 6, 20);
    writeU16(central, 10, 0);
    writeU32(central, 20, dataBytes.length);
    writeU32(central, 24, dataBytes.length);
    writeU16(central, 28, nameBytes.length);
    writeU32(central, 42, offset);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  writeU32(eocd, 0, 0x06054b50);
  writeU16(eocd, 8, files.length);
  writeU16(eocd, 10, files.length);
  writeU32(eocd, 12, centralSize);
  writeU32(eocd, 16, offset);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const p of localParts) {
    out.set(p, cursor);
    cursor += p.length;
  }
  for (const p of centralParts) {
    out.set(p, cursor);
    cursor += p.length;
  }
  out.set(eocd, cursor);
  return out.buffer;
}

test('Listening Map image projects inline strictly onto Q16-20 map_diagram block instead of above Q11-15', () => {
  const mapUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const tracks = [
    { id: 't1', title: 'Part 1', imageUrl: '' },
    { id: 't2', title: 'Part 2', imageUrl: mapUrl }
  ];
  const questions = [
    // Q11-15 MATCHING (no imageUrl)
    ...['cheapest', 'most convenient', 'most comfortable', 'fastest', 'most frequent service'].map((label, i) => ({
      id: `q${11 + i}`,
      trackIdx: 1,
      questionNumber: 11 + i,
      type: 'matching',
      question: `${11 + i} ${label}`,
      options: ['A tube', 'B train', 'C bus'],
      correctAnswer: 'A'
    })),
    // Q16-20 MAP / DIAGRAM (legacy saved test had imageUrl only on track, not on questions!)
    ...['bus stop', 'train station', 'tube entrance', 'transport ticket office', 'taxi rank'].map((label, i) => ({
      id: `q${16 + i}`,
      trackIdx: 1,
      questionNumber: 16 + i,
      type: 'map_diagram',
      instruction: 'The map has FIVE gaps. Choose the correct letter, A–G, and move it into the suitable place.',
      question: `${16 + i} ${label}`,
      options: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
      correctAnswer: 'B'
    }))
  ];

  const blocks = buildListeningDisplayBlocks({ tracks, questions, activeTrackIdx: 1, showAll: false });
  const qBlock = blocks.find(b => b.kind === 'questions');
  assert.ok(qBlock, 'Part 2 must emit a questions block');

  // ExamMode top-image guard checks whether any block question holds activeTrack.imageUrl
  const activeTrackHasInlineMapImage = blocks.some(
    b => b.kind === 'questions' && Array.isArray(b.questions) && b.questions.some(q => q?.imageUrl === mapUrl)
  );
  assert.equal(activeTrackHasInlineMapImage, true, 'Top-of-part duplicate map above Q11-15 must be hidden');

  // Verify Q11-15 do NOT get the map image, while Q16-20 DO
  const q11To15 = qBlock.questions.filter(q => q.questionNumber >= 11 && q.questionNumber <= 15);
  const q16To20 = qBlock.questions.filter(q => q.questionNumber >= 16 && q.questionNumber <= 20);
  assert.equal(q11To15.every(q => !q.imageUrl), true, 'Q11-15 matching questions must not receive map image');
  assert.equal(q16To20.every(q => q.imageUrl === mapUrl), true, 'Q16-20 map_diagram questions must receive map image');

  // Verify ExamQuestionList grouping puts block.imageUrl strictly on Questions 16-20 matrix
  const grouped = groupQuestionsForRendering(qBlock.questions, qBlock.baseOffset);
  assert.equal(grouped.length, 2, 'Part 2 should render Q11-15 wordBoxGroup and Q16-20 map matrix');
  assert.equal(grouped[0].kind, 'wordBoxGroup');
  assert.equal(grouped[0].imageUrl, '', 'Q11-15 matching group must not render map image');
  assert.equal(grouped[1].kind, 'matrix');
  assert.equal(grouped[1].groupType, 'map_diagram');
  assert.equal(grouped[1].imageUrl, mapUrl, 'Q16-20 MAP / DIAGRAM matrix must display map image inline');

  // Verify pure Cloze-only diagram track keeps top image visible (not swallowed)
  const clozeOnlyBlocks = buildListeningDisplayBlocks({
    tracks: [{ id: 'tc1', title: 'Part 2', imageUrl: mapUrl, clozeText: 'Diagram label: {{16}} and {{17}}' }],
    questions: [
      { id: 'c16', trackIdx: 0, questionNumber: 16, blankNum: 16, type: 'fill', question: '16', correctAnswer: 'gate' },
      { id: 'c17', trackIdx: 0, questionNumber: 17, blankNum: 17, type: 'fill', question: '17', correctAnswer: 'hall' }
    ],
    activeTrackIdx: 0
  });
  const clozeHasInline = clozeOnlyBlocks.some(
    b => b.kind === 'questions' && Array.isArray(b.questions) && b.questions.some(q => q?.imageUrl === mapUrl)
  );
  assert.equal(clozeHasInline, false, 'Cloze-only track must keep top-of-part image visible');
});

test('DOCX <w:numPr> auto-numbered lists + non-TEST 5-test Answer Key (ĐÁP ÁN L7 pattern) + 16.1422', async () => {
  const numberingXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="9">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>
  <w:num w:numId="9"><w:abstractNumId w:val="9"/></w:num>
</w:numbering>`;

  const pText = (t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
  const pNum = (numId, t) =>
    `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;

  const t1Auto1to9 = ['JAMIESON', 'AFTERNOON', 'COMMUNICATION', 'WEEK', '10', 'SUIT', 'PASSPORT', 'PERSONALITY', 'FEEDBACK'];
  const t1Typed10to40 = [
    '10.TIME', '11.A', '12.B', '13.A', '14.C', '15.RIVER', '16.1422', '17.TOP', '18.PASS', '19.STEAM', '20.CAPITAL',
    ...Array.from({ length: 20 }, (_, i) => `${21 + i}.T1ANS${21 + i}`)
  ];
  const t2Auto1to10 = ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'JULIET'];
  const t2Typed11to40 = Array.from({ length: 30 }, (_, i) => `${11 + i}.T2ANS${11 + i}`);
  const t3Bare1to40 = Array.from({ length: 40 }, (_, i) => `T3BARE${i + 1}`);
  const t4Num1to40 = Array.from({ length: 40 }, (_, i) => `${i + 1}. T4ANS${i + 1}`);
  const t5Num1to40 = Array.from({ length: 40 }, (_, i) => `${i + 1}. T5ANS${i + 1}`);

  const docXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
  ${pText('Job Application Form')}
  ${t1Auto1to9.map(x => pNum(1, x)).join('')}
  ${t1Typed10to40.map(pText).join('')}
  ${pText('English Courses For International Students')}
  ${t2Auto1to10.map(x => pNum(2, x)).join('')}
  ${t2Typed11to40.map(pText).join('')}
  ${pText('Local History Museum')}
  ${t3Bare1to40.map(pText).join('')}
  ${pText('University Research Project')}
  ${t4Num1to40.map(pText).join('')}
  ${pText('City Park Renovation')}
  ${t5Num1to40.map(pText).join('')}
</w:body></w:document>`;

  const docxBuffer = buildMinimalStoredZip([
    { name: 'word/numbering.xml', content: numberingXml },
    { name: 'word/document.xml', content: docXml }
  ]);

  const ordered = await extractOrderedDocxBlocks(docxBuffer, 'ĐÁP ÁN L7.docx');
  const bundles = await parseMultiTestAnswerKeyBlocks(ordered.blocks, { fallbackTitle: 'ĐÁP ÁN L7' });

  assert.equal(bundles.length, 5, 'All 5 tests without TEST prefix must split cleanly');
  assert.equal(bundles[0].title, 'Job Application Form');
  assert.equal(bundles[0].answerCount, 40);
  assert.equal(bundles[0].answersMap.get(1), 'JAMIESON', 'Title must NEVER leak into Q1');
  assert.equal(bundles[0].answersMap.get(5), '10', 'Numeric answer under <w:numPr> #5 must stay 10');
  assert.equal(bundles[0].answersMap.get(9), 'FEEDBACK');
  assert.equal(bundles[0].answersMap.get(10), 'TIME');
  assert.equal(bundles[0].answersMap.get(11), 'A');
  assert.equal(bundles[0].answersMap.get(15), 'RIVER');
  assert.equal(bundles[0].answersMap.get(16), '1422', 'Compact 16.1422 must parse as Q16 = 1422, not decimal');
  assert.equal(bundles[0].answersMap.get(17), 'TOP');
  assert.equal(bundles[0].answersMap.get(40), 'T1ANS40');

  assert.equal(bundles[1].title, 'English Courses For International Students');
  assert.equal(bundles[1].answerCount, 40);
  assert.equal(bundles[1].answersMap.get(1), 'ALPHA', 'Restarted <w:numPr> numId=2 must restart at Q1');
  assert.equal(bundles[1].answersMap.get(40), 'T2ANS40');

  assert.equal(bundles[2].title, 'Local History Museum');
  assert.equal(bundles[2].answerCount, 40);
  assert.equal(bundles[2].answersMap.get(1), 'T3BARE1');
  assert.equal(bundles[2].answersMap.get(40), 'T3BARE40');

  assert.equal(bundles[3].title, 'University Research Project');
  assert.equal(bundles[3].answerCount, 40);
  assert.equal(bundles[4].title, 'City Park Renovation');
  assert.equal(bundles[4].answerCount, 40);

  // Match all 5 bundles to 5 drafts coming from 1 combined multi-test file
  const makeDraft = (title, idx) => ({
    id: `d_${idx}`,
    title,
    sourceLabel: `TỔNG_5_TEST_CỦA_L7.docx • Đề ${idx + 1}/5`,
    parts: [0, 1, 2, 3].map(pIdx => ({
      title: `Part ${pIdx + 1}`,
      questions: Array.from({ length: 10 }, (_, k) => ({
        id: `d${idx}_q${pIdx * 10 + k + 1}`,
        questionNumber: pIdx * 10 + k + 1,
        type: 'fill',
        question: `Q${pIdx * 10 + k + 1}`,
        correctAnswer: ''
      }))
    }))
  });

  // Deliberately shuffle draft order to prove sharp title matching beats shared sourceLabel!
  const drafts = [
    makeDraft('City Park Renovation', 0),
    makeDraft('Job Application Form', 1),
    makeDraft('University Research Project', 2),
    makeDraft('English Courses For International Students', 3),
    makeDraft('Local History Museum', 4)
  ];

  const matched = matchAnswerKeyBundlesToListeningDrafts(drafts, bundles);
  assert.equal(matched.matchedDraftCount, 5, 'Every one of the 5 drafts must receive its answer key');
  assert.equal(matched.totalAnswersApplied, 200, 'All 5 x 40 = 200 questions must be filled');

  const jobDraft = matched.drafts.find(d => d.title === 'Job Application Form');
  assert.equal(jobDraft.parts[0].questions[0].correctAnswer, 'JAMIESON');
  assert.equal(jobDraft.parts[1].questions[5].correctAnswer, '1422');
  const engDraft = matched.drafts.find(d => d.title === 'English Courses For International Students');
  assert.equal(engDraft.parts[0].questions[0].correctAnswer, 'ALPHA');
  const parkDraft = matched.drafts.find(d => d.title === 'City Park Renovation');
  assert.equal(parkDraft.parts[0].questions[0].correctAnswer, 'T5ANS1');
});

test('parseAnswerKeyText handles unnumbered 1-10 + leading title before 11.A and preserves bare decimals/times', () => {
  const brokenPaste = [
    'Job Application Form',
    'JAMIESON',
    'AFTERNOON',
    'COMMUNICATION',
    'WEEK',
    '10',
    'SUIT',
    'PASSPORT',
    'PERSONALITY',
    'FEEDBACK',
    'TIME',
    '11.A',
    '12.B',
    '13.A',
    '14.C',
    '15.RIVER',
    '16.1422',
    '17.TOP'
  ].join('\n');
  const parsed = parseAnswerKeyText(brokenPaste);
  assert.equal(parsed.get(1), 'JAMIESON', 'Leading title before 10 bare lines + 11.A must not shift Q1');
  assert.equal(parsed.get(10), 'TIME');
  assert.equal(parsed.get(11), 'A');
  assert.equal(parsed.get(16), '1422');
  assert.equal(parsed.get(17), 'TOP');

  // Bare sequential list with times & decimals must remain untouched
  const bareList = 'MISSING\n04:45\n16.5\n30\nPEAKED';
  const bareParsed = parseAnswerKeyText(bareList);
  assert.equal(bareParsed.get(1), 'MISSING');
  assert.equal(bareParsed.get(2), '04:45');
  assert.equal(bareParsed.get(3), '16.5');
  assert.equal(bareParsed.get(4), '30');
  assert.equal(bareParsed.get(5), 'PEAKED');
});

test('Listening contextText sanitizer removes redundant rubrics, relocates Q15-20 option boxes, and strips duplicate MCQ stems', () => {
  // Case 1: Part 2 redundant Questions 11-14 / 15-20 instructions
  const c1 = cleanListeningTrackContextAndEnrichQuestions({
    contextText:
      'Questions 11 - 14: Choose the correct letter, A, B or C.\nQuestions 15-20: Write ONE WORD AND/OR A NUMBER in each gap.',
    questions: [
      { id: 'q11', questionNumber: 11, type: 'mcq', instruction: 'Choose the correct letter, A, B or C.', question: '11 According to the speaker' }
    ]
  });
  assert.equal(c1.cleanedContextText, '', 'Redundant Questions 11-14 / 15-20 rubrics must be stripped');

  // Case 2: Part 3 enriches Q21-26 instruction with full prompt sentence and clears top box
  const c2 = cleanListeningTrackContextAndEnrichQuestions({
    contextText: [
      'Questions 21-26: What did findings of previous research claim about the personality traits a child is likely to have because of their position in the family? Choose SIX answers from the list below and match the correct letter, A - H to Question 21-26.',
      'Questions 27-28: Choose the correct letter, A, B or C.',
      'Questions 29-30: Choose TWO letters, A-E.'
    ].join('\n'),
    questions: [
      { id: 'q21', questionNumber: 21, type: 'matching', instruction: 'Choose SIX answers from the list below.', question: 'the eldest child', options: ['A outgoing', 'B selfish'] },
      { id: 'q22', questionNumber: 22, type: 'matching', instruction: 'Choose SIX answers from the list below.', question: 'a middle child', options: ['A outgoing', 'B selfish'] }
    ]
  });
  assert.equal(c2.cleanedContextText, '', 'Part 3 redundant top rubrics must be cleared');
  assert.match(c2.questions[0].instruction, /What did findings of previous research claim/, 'Richer Q21-26 prompt must be preserved inside Q21-26 instruction');

  // Case 3: Part 4 standalone Complete the notes rubric
  const c3 = cleanListeningTrackContextAndEnrichQuestions({
    contextText: 'Complete the notes below. Write ONE WORD ONLY in each gap.',
    clozeText: 'Importance: It provides {{31}} and food.',
    questions: [{ id: 'q31', questionNumber: 31, blankNum: 31, type: 'fill', question: '31' }]
  });
  assert.equal(c3.cleanedContextText, '', 'Standalone Complete the notes rubric must be stripped');

  // Case 4: Misplaced Information box for Q15-20 + duplicated inline A/B/C MCQ stem
  const c4 = cleanListeningTrackContextAndEnrichQuestions({
    contextText: [
      'Information box for Q15-20:',
      'A only at weekends',
      'B voluntary donation expected',
      'C not yet available',
      'D help from guests requested',
      'E provided free',
      'F advance booking required',
      'G new equipment',
      'H available on first-come-first-served basis',
      'I special rate for children'
    ].join('\n'),
    questions: [
      {
        id: 'q11',
        questionNumber: 11,
        type: 'mcq',
        question: 'All entry points along the trail A provide secure parking facilities for cars. B are within easy access from public roads. C have a regular shuttle bus service.',
        options: [
          'A provide secure parking facilities for cars.',
          'B are within easy access from public roads.',
          'C have a regular shuttle bus service.'
        ]
      },
      { id: 'q15', questionNumber: 15, type: 'matching', question: 'Picnic area', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] },
      { id: 'q16', questionNumber: 16, type: 'matching', question: 'Bike hire', options: [] }
    ]
  });
  assert.equal(c4.cleanedContextText, '', 'Information box for Q15-20 must be removed from top contextText above Q11-14');
  assert.equal(c4.questions[0].question, 'All entry points along the trail', 'Duplicated inline A/B/C text must be stripped from MCQ stem');
  assert.equal(c4.questions[1].options.length, 9, 'Q15 must receive all 9 A-I full option labels');
  assert.equal(c4.questions[1].options[0], 'A only at weekends');
  assert.equal(c4.questions[2].options[8], 'I special rate for children');

  // Case 5: Genuine non-rubric background context stays intact
  const c5 = cleanListeningTrackContextAndEnrichQuestions({
    contextText: 'You will hear a tour guide speaking to visitors at an open-air museum.',
    questions: []
  });
  assert.equal(c5.cleanedContextText, 'You will hear a tour guide speaking to visitors at an open-air museum.');
  assert.equal(
    stripDuplicatedInlineMcqOptionsFromStem('Short stem', ['A alpha', 'B beta']),
    'Short stem'
  );
});

test('Bulk Listening answer stats (X/40) and multi-Audio auto-matching attach audio onto saved tests', () => {
  const makeDraft = (id, title, filledCount) => ({
    id,
    title,
    sourceLabel: 'L7.docx',
    parts: [
      {
        title: 'Part 1',
        questions: Array.from({ length: 18 }, (_, i) => ({
          questionNumber: i + 1,
          type: 'fill',
          question: `Q${i + 1}`,
          correctAnswer: i < filledCount ? `ANS${i + 1}` : ''
        }))
      },
      {
        title: 'Part 2',
        questions: [
          {
            questionNumber: 19,
            questionEndNumber: 20,
            type: 'mcq',
            requiredSelections: 2,
            question: 'Choose TWO letters',
            options: ['A one', 'B two', 'C three'],
            correctAnswer: filledCount >= 20 ? 'A one' : '',
            correctAnswers: filledCount >= 20 ? ['A one', 'C three'] : []
          },
          ...Array.from({ length: 20 }, (_, i) => ({
            questionNumber: 21 + i,
            type: 'fill',
            question: `Q${21 + i}`,
            correctAnswer: 20 + i < filledCount ? `ANS${21 + i}` : ''
          }))
        ]
      }
    ]
  });

  const drafts = [
    makeDraft('d1', 'Job Application Form', 40),
    makeDraft('d2', 'English Courses For International Students', 25),
    makeDraft('d3', 'Local History Museum', 0)
  ];

  const s1 = getListeningDraftAnswerStats(drafts[0]);
  const s2 = getListeningDraftAnswerStats(drafts[1]);
  const s3 = getListeningDraftAnswerStats(drafts[2]);
  assert.equal(s1.filledSlots, 40);
  assert.equal(s1.totalSlots, 40);
  assert.equal(s1.hasAudio, false);
  assert.equal(s2.filledSlots, 25);
  assert.equal(s2.totalSlots, 40);
  assert.equal(s2.missingSlots, 15);
  assert.equal(s3.filledSlots, 0);
  assert.equal(s3.totalSlots, 40);

  // Auto-match 3 audio files (shuffled + Vietnamese prefix + generic order fallback)
  const audioMatched = matchAudioItemsToListeningDrafts(drafts, [
    { audioUrl: 'https://r2.dev/audio/eng.mp3', audioFileName: 'Bản sao của English Courses For International Students.mp3' },
    { audioUrl: 'https://r2.dev/audio/job.mp3', audioFileName: 'Job Application Form.mp3' },
    { audioUrl: 'https://r2.dev/audio/track3.mp3', audioFileName: 'Track 3.mp3' }
  ]);
  assert.equal(audioMatched.matchedCount, 3);
  assert.equal(getListeningDraftAnswerStats(audioMatched.drafts[0]).audioUrl, 'https://r2.dev/audio/job.mp3');
  assert.equal(getListeningDraftAnswerStats(audioMatched.drafts[1]).audioUrl, 'https://r2.dev/audio/eng.mp3');
  assert.equal(getListeningDraftAnswerStats(audioMatched.drafts[2]).audioUrl, 'https://r2.dev/audio/track3.mp3');

  // Verify buildDailyListeningTestObjects preserves attached audioUrl on track[0] & listening.audioUrl
  const built = buildDailyListeningTestObjects(audioMatched.drafts, { subCategory: 'listening_shw' });
  assert.equal(built.length, 3);
  assert.equal(built[0].listening.audioUrl, 'https://r2.dev/audio/job.mp3');
  assert.equal(built[0].listening.tracks[0].audioFileName, 'Job Application Form.mp3');
  assert.equal(built[1].listening.audioUrl, 'https://r2.dev/audio/eng.mp3');
});

test('1vs1 Arena: 3s wrong-answer freeze, ZingSpeed 6-topic Ban-Pick + 5s no-ban skip + 5s reveal, and custom Finisher MP3', () => {
  // 1. Freeze rule strictly 3 seconds (3000ms)
  assert.equal(KNIGHT_PVP_FREEZE_MS, 3000, 'Wrong answer freeze must be 3 seconds');
  assert.equal(KNIGHT_PVP_BAN_POOL_SIZE, 6);
  assert.equal(KNIGHT_PVP_BAN_PHASE_SEC, 5);
  assert.equal(KNIGHT_PVP_TOPIC_REVEAL_SEC, 5);

  // 2. Custom Finisher KO MP3 exists in public/ and matches KNIGHT_FINISHER_SFX_URL
  const relSfxPath = KNIGHT_FINISHER_SFX_URL.replace(/^\//, '');
  const absSfxPath = path.resolve(process.cwd(), 'public', relSfxPath);
  assert.equal(fs.existsSync(absSfxPath), true, `Finisher SFX asset must exist at ${absSfxPath}`);
  assert.ok(fs.statSync(absSfxPath).size > 10_000, 'Finisher MP3 asset must be non-empty');

  // 3. 6-topic Ban-Pick: both players ban 1 topic -> 4 remain -> ZingSpeed spin -> 5s reveal -> DONE
  const catalog = buildKnightPvpTopicCatalog({ vocabPresets: VOCAB_PRESETS });
  assert.ok(catalog.length >= 10, 'Catalog must include core + vocab presets');

  const t0 = 1_700_000_000_000;
  const draft = createKnightPvpTopicDraft({ catalog, seed: 'match_ban_test_1', nowMs: t0, isNpcOpponent: false });
  assert.equal(draft.pool.length, 6);
  assert.equal(draft.phase, 'BANNING');
  assert.equal(draft.banDeadlineMs - t0, 5000);

  const banA = draft.pool[0].id;
  const banB = draft.pool[1].id;
  const step1 = applyKnightPvpBanChoice(draft, 'p1', banA, { seed: 'match_ban_test_1', nowMs: t0 + 1000 });
  assert.equal(step1.draft.phase, 'BANNING', 'Must wait for P2 before 5s deadline');
  assert.equal(step1.draft.p1BannedTopicId, banA);

  // P2 cannot re-ban the exact topic P1 already banned
  const dupAttempt = applyKnightPvpBanChoice(step1.draft, 'p2', banA, { seed: 'match_ban_test_1', nowMs: t0 + 1500 });
  assert.equal(dupAttempt.changed, false);

  // P2 bans banB -> immediately enters SPINNING with 4 remaining topics!
  const step2 = applyKnightPvpBanChoice(step1.draft, 'p2', banB, { seed: 'match_ban_test_1', nowMs: t0 + 2000 });
  assert.equal(step2.draft.phase, 'SPINNING');
  assert.equal(step2.draft.remainingTopicIds.length, 4);
  assert.equal(step2.draft.remainingTopicIds.includes(banA), false);
  assert.equal(step2.draft.remainingTopicIds.includes(banB), false);
  assert.equal(step2.draft.remainingTopicIds.includes(step2.draft.selectedTopicId), true);
  assert.equal(step2.draft.revealStartedAtMs - step2.draft.spinStartedAtMs, KNIGHT_PVP_ROULETTE_SPIN_MS);
  assert.equal(step2.draft.battleStartsAtMs - step2.draft.revealStartedAtMs, 5000, 'Chosen topic reveal must last exactly 5s');

  // After spin finishes -> REVEAL phase; after +5s -> DONE
  const atReveal = resolveKnightPvpTopicDraftStep(step2.draft, { seed: 'match_ban_test_1', nowMs: step2.draft.revealStartedAtMs });
  assert.equal(atReveal.draft.phase, 'REVEAL');
  const atDone = resolveKnightPvpTopicDraftStep(atReveal.draft, { seed: 'match_ban_test_1', nowMs: step2.draft.battleStartsAtMs });
  assert.equal(atDone.draft.phase, 'DONE');

  // 4. 5-second timeout without banning -> BOTH players auto-skip ban, all 6 topics stay eligible!
  const timeoutDraft = createKnightPvpTopicDraft({ catalog, seed: 'match_timeout_1', nowMs: t0, isNpcOpponent: false });
  const after5s = resolveKnightPvpTopicDraftStep(timeoutDraft, { seed: 'match_timeout_1', nowMs: t0 + 5000 });
  assert.equal(after5s.draft.phase, 'SPINNING');
  assert.equal(after5s.draft.p1BannedTopicId, '', 'No ban within 5s defaults to skipping ban');
  assert.equal(after5s.draft.p2BannedTopicId, '', 'No ban within 5s defaults to skipping ban');
  assert.equal(after5s.draft.remainingTopicIds.length, 6, 'All 6 topics remain eligible when nobody bans');
  assert.ok(after5s.draft.selectedTopicId, 'Final random topic must be picked');
});

test('Arena hides top menu/exit header during active Rank & Chinh Chiến battles and enforces 5s revive decision window', () => {
  assert.equal(REVIVE_DECISION_SEC, 5, 'Chinh Chiến revive decision prompt must give 5 seconds');

  // Visible in lobby / post-match screens
  assert.equal(shouldHideKnightArenaTopHeader({ matchState: 'HUB', pvpMatchStatus: '', isPvpFighting: false }), false);
  assert.equal(shouldHideKnightArenaTopHeader({ matchState: 'GAMEOVER', pvpMatchStatus: '', isPvpFighting: false }), false);
  assert.equal(shouldHideKnightArenaTopHeader({ matchState: 'HUB', pvpMatchStatus: 'FINISHED', isPvpFighting: false }), false);
  assert.equal(shouldHideKnightArenaTopHeader({ matchState: 'HUB', pvpMatchStatus: 'CANCELLED', isPvpFighting: false }), false);

  // Hidden during active Chinh Chiến states
  for (const st of ['PLAYING', 'DEATH_COUNTDOWN', 'REVIVE_PROMPT', 'FINAL_SMASH', 'DEMON_WARNING', 'DEMON_WHEEL', 'DEMON_EXECUTION', 'TRANSITION']) {
    assert.equal(
      shouldHideKnightArenaTopHeader({ matchState: st, pvpMatchStatus: '', isPvpFighting: false }),
      true,
      `Header must hide during Chinh Chiến state ${st}`
    );
  }

  // Hidden during active 1vs1 Rank / Ban-Pick / Ready-Check
  for (const pst of ['READY_CHECK', 'TOPIC_BAN', 'PLAYING']) {
    assert.equal(
      shouldHideKnightArenaTopHeader({ matchState: 'HUB', pvpMatchStatus: pst, isPvpFighting: false }),
      true,
      `Header must hide during 1vs1 PvP state ${pst}`
    );
  }
  assert.equal(
    shouldHideKnightArenaTopHeader({ matchState: 'HUB', pvpMatchStatus: '', isPvpFighting: true }),
    true,
    'Header must hide while isPvpFighting finisher animation is playing'
  );
});

test('1vs1 early clinch win: reaching 3 points at Round 3 (3-0 / 0-3) finishes match immediately without Round 4', async (t) => {
  assert.equal(hasKnightPvpClinchedWin(2, 0), false);
  assert.equal(hasKnightPvpClinchedWin(2, 1), false);
  assert.equal(hasKnightPvpClinchedWin(3, 0), true, '3-0 clinches immediate win');
  assert.equal(hasKnightPvpClinchedWin(0, 3), true, '0-3 clinches immediate win');

  // Server E2E verification on real 2-player human match: P1 wins 3 consecutive rounds (9 strikes) -> FINISHED at Round 3!
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-clinch30-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');
  const futureVip = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const seedStore = {
    version: 1,
    users: {
      p1user: {
        username: 'p1user',
        name: 'Người Chơi 1',
        role: 'student',
        passwordHash: makeScryptHash('pass123'),
        aieoVipExpiresAt: futureVip,
        knightPvpProfile: { rp: 100, reputation: 10 }
      },
      p2user: {
        username: 'p2user',
        name: 'Người Chơi 2',
        role: 'student',
        passwordHash: makeScryptHash('pass123'),
        aieoVipExpiresAt: futureVip,
        knightPvpProfile: { rp: 100, reputation: 10 }
      }
    },
    tests: [],
    attempts: [],
    rooms: {}
  };
  fs.writeFileSync(dataFile, JSON.stringify(seedStore, null, 2));

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  process.env.KNIGHT_PVP_TEST_FAST_TIMERS = '1';
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: dataFile,
    notifier: createTelegramNotifier({ getConfig: () => ({ botToken: '', chatId: '', threadId: '' }) })
  });
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  t.after(async () => {
    delete process.env.KNIGHT_PVP_TEST_FAST_TIMERS;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const login = async (username) => {
    const r = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: 'pass123' })
    });
    return (r.headers.get('set-cookie') || '').split(';')[0];
  };
  const act = async (cookie, type, payload = {}) => {
    const r = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ type, payload })
    });
    const body = await r.json();
    return body.snapshot || body;
  };

  const c1 = await login('p1user');
  const c2 = await login('p2user');
  await act(c1, 'KNIGHT_PVP_FIND_MATCH', { topicId: 'core' });
  const matched = await act(c2, 'KNIGHT_PVP_FIND_MATCH', { topicId: 'core' });
  const matchId = matched.knightPvpRealtime.activeMatch.id;
  await act(c1, 'KNIGHT_PVP_ACCEPT_READY', { matchId });
  await act(c2, 'KNIGHT_PVP_ACCEPT_READY', { matchId });
  await act(c1, 'KNIGHT_PVP_BAN_TOPIC', { matchId, topicId: '' });
  await act(c2, 'KNIGHT_PVP_BAN_TOPIC', { matchId, topicId: '' });
  await new Promise(r => setTimeout(r, 340));
  let snap = await act(c1, 'KNIGHT_PVP_TICK_TOPIC_DRAFT', { matchId });
  assert.equal(snap.knightPvpRealtime.activeMatch.status, 'PLAYING');

  // P1 sweeps Rounds 1, 2, 3 (3 strikes each round = 3-0)
  for (let roundNum = 1; roundNum <= 3; roundNum += 1) {
    assert.equal(snap.knightPvpRealtime.activeMatch.round, roundNum);
    for (let q = 0; q < 3; q += 1) {
      snap = await act(c1, 'KNIGHT_PVP_SYNC_COMBAT', { matchId, event: 'STRIKE_HIT', questionIdx: q });
    }
  }

  const finalMatch = snap.knightPvpRealtime.activeMatch;
  assert.equal(finalMatch.status, 'FINISHED', 'Reaching 3-0 at Round 3 must finish match immediately');
  assert.equal(finalMatch.round, 3, 'Must NOT advance to Round 4 after 3-0 clinch');
  assert.equal(finalMatch.winnerSlot, 'p1');
  assert.equal(finalMatch.p1.roundsWon, 3);
  assert.equal(finalMatch.p2.roundsWon, 0);
  assert.match(finalMatch.finishReason, /Vòng 3.*3 - 0/i);
});
