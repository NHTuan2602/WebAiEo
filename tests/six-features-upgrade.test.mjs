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
  matchAnswerKeyBundlesToListeningDrafts,
  parseMultiTestAnswerKeyBlocks,
  parseMultiTestAnswerKeyFromSpreadsheet,
  splitMultiTestListeningDocxBlocks,
  splitMultiTestListeningPdfPages
} from '../src/utils/bulkListeningMultiParser.js';
import {
  KNIGHT_CHARACTER_SKINS,
  normalizeKnightRpgProfile
} from '../src/constants/knightRpgData.js';
import {
  KNIGHT_PVP_DAILY_RECOVERY_CAP,
  KNIGHT_PVP_MAX_REPUTATION,
  KNIGHT_PVP_MIN_REPUTATION_TO_PLAY,
  KNIGHT_PVP_RANK_TIERS,
  applyCampaignReputationRecovery,
  applyPvpForfeitReputationPenalty,
  getKnightPvpRankProgress,
  getKnightPvpRankTier,
  normalizeKnightPvpProfile
} from '../src/constants/knightPvpData.js';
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

  // 3. Accept READY_CHECK -> enter PLAYING -> forfeit mid-match -> deducts -1 reputation (10 -> 4 over 6 forfeits)!
  for (let drop = 0; drop < 6; drop += 1) {
    const f = await postAction('KNIGHT_PVP_FIND_MATCH', {
      topicId: 'core',
      topicLabel: 'IELTS Core',
      equippedSkin: 'chill_guy_hands_pocket',
      spawnNpcNow: true
    });
    assert.equal(f.status, 200);
    const mId = f.snap.knightPvpRealtime.activeMatch.id;
    const acc = await postAction('KNIGHT_PVP_ACCEPT_READY', { matchId: mId });
    assert.equal(acc.snap.knightPvpRealtime.activeMatch.status, 'PLAYING');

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
  await postAction('KNIGHT_PVP_ACCEPT_READY', { matchId: promoMatchId });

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
