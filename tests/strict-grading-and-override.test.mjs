import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildSpeakingExaminerPrompt,
  normalizeSpeakingEvaluation,
  simulateAISpeakingGrading
} from '../src/utils/speakingAiEngine.js';
import {
  AI_TASK_MAX_TOKENS,
  buildWritingGradingPrompt,
  normalizeWritingAnalysisPayload,
  resolveTaskMaxOutputTokens,
  simulateAIWritingGrading
} from '../src/utils/geminiGrader.js';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

test('VIỆC 1 — Speaking strict prompt has 4 criteria, 0.5-1.0 stricter calibration, verbatim evidence & no-audio PR warning', () => {
  const promptNoAudio = buildSpeakingExaminerPrompt({
    testTitle: 'Speaking Test 1',
    partMode: 'part1',
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        prompt: 'Do you enjoy reading books?',
        durationSec: 18,
        hasAudioBinary: false,
        clientTranscript: 'Yes I very like reading book every day.'
      }
    ]
  });

  assert.match(promptNoAudio, /0\.5 to 1\.0 band STRICTER/i);
  assert.match(promptNoAudio, /Fluency and Coherence/i);
  assert.match(promptNoAudio, /Lexical Resource/i);
  assert.match(promptNoAudio, /Grammatical Range and Accuracy/i);
  assert.match(promptNoAudio, /Pronunciation/i);
  assert.match(promptNoAudio, /0\.0 to 3\.0/i);
  assert.match(promptNoAudio, /criteriaEvidence/i);
  assert.match(promptNoAudio, /TRANSCRIPT-ONLY/i);
  assert.match(promptNoAudio, /NEVER invent a high Pronunciation score/i);

  const promptWithAudio = buildSpeakingExaminerPrompt({
    testTitle: 'Speaking Test 1',
    partMode: 'part1',
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        prompt: 'Do you enjoy reading books?',
        durationSec: 20,
        hasAudioBinary: true,
        clientTranscript: ''
      }
    ]
  });
  assert.match(promptWithAudio, /REAL AUDIO ATTACHED/i);
  assert.match(promptWithAudio, /ending sounds/i);
});

test('VIỆC 1 — Speaking caps empty, gibberish, repeated, ultra-short, off-topic & no-audio Pronunciation strictly', () => {
  // 1. Empty / silent -> 0.0
  const emptyRes = simulateAISpeakingGrading({
    testTitle: 'Empty Test',
    recordings: [{ questionId: 'q1', part: 1, durationSec: 0, hasAudioBinary: false, clientTranscript: '' }]
  });
  assert.equal(emptyRes.overallBand, 0);

  // 2. Gibberish / random smash even if Gemini tries to give 7.5 -> hard capped <= 2.0
  const gibRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 15,
        hasAudioBinary: true,
        clientTranscript: 'asdfghjkl zxcvbnm qqqqqq bcdfghj'
      }
    ],
    parsed: {
      overallBand: 7.5,
      criteria: { fc: 7.5, lr: 7.5, gra: 7.5, pr: 7.5 },
      questionEvaluations: [{ questionId: 'q1', transcript: 'asdfghjkl zxcvbnm qqqqqq bcdfghj', band: 7.5 }]
    }
  });
  assert.ok(gibRes.overallBand <= 2.5, `Expected gibberish <= 2.5, got ${gibRes.overallBand}`);
  assert.equal(gibRes.strictCapApplied, true);

  // 3. Repeated meaningless words -> hard capped <= 2.5
  const repRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 20,
        hasAudioBinary: true,
        clientTranscript: 'good good good good good good good good good good'
      }
    ],
    parsed: {
      overallBand: 7.0,
      criteria: { fc: 7, lr: 7, gra: 7, pr: 7 },
      questionEvaluations: [{ questionId: 'q1', transcript: 'good good good good good good good good good good', band: 7 }]
    }
  });
  assert.ok(repRes.overallBand <= 2.5, `Expected repetitive speech <= 2.5, got ${repRes.overallBand}`);

  // 4. Ultra-short answer -> hard capped <= 3.0
  const shortRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 4,
        hasAudioBinary: true,
        clientTranscript: 'Yes I like football.'
      }
    ],
    parsed: {
      overallBand: 7.5,
      criteria: { fc: 7.5, lr: 7.5, gra: 7.5, pr: 7.5 },
      questionEvaluations: [{ questionId: 'q1', transcript: 'Yes I like football.', band: 7.5 }]
    }
  });
  assert.ok(shortRes.overallBand <= 3.0, `Expected ultra-short <= 3.0, got ${shortRes.overallBand}`);

  // 5. Off-topic flagged by AI -> hard capped <= 3.0
  const offTopicRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 30,
        hasAudioBinary: true,
        clientTranscript: 'I bought a new bicycle yesterday and rode it down the street near my house with my cousin and then ate noodles.'
      }
    ],
    parsed: {
      overallBand: 7.0,
      criteria: { fc: 7, lr: 7, gra: 7, pr: 7 },
      questionEvaluations: [
        {
          questionId: 'q1',
          transcript: 'I bought a new bicycle yesterday and rode it down the street near my house with my cousin and then ate noodles.',
          isOffTopic: true,
          band: 7
        }
      ]
    }
  });
  assert.ok(offTopicRes.overallBand <= 3.0, `Expected off-topic <= 3.0, got ${offTopicRes.overallBand}`);

  // 6. Transcript-only mode (no real audio binary) -> PR capped <= 5.0 and limitation note present
  const noAudioRes = normalizeSpeakingEvaluation({
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        durationSec: 35,
        hasAudioBinary: false,
        clientTranscript:
          'Honestly I genuinely enjoy reading historical biographies because they offer insightful perspectives into how leaders navigated complex decisions during times of crisis and social transformation.'
      }
    ],
    parsed: {
      overallBand: 7.0,
      criteria: { fc: 7.0, lr: 7.0, gra: 7.0, pr: 8.0 },
      questionEvaluations: [
        {
          questionId: 'q1',
          transcript:
            'Honestly I genuinely enjoy reading historical biographies because they offer insightful perspectives into how leaders navigated complex decisions during times of crisis and social transformation.',
          band: 7.0,
          criteria: { fc: 7.0, lr: 7.0, gra: 7.0, pr: 8.0 }
        }
      ]
    }
  });
  assert.ok(noAudioRes.criteria.pr <= 5.0, `Expected transcript-only PR <= 5.0, got ${noAudioRes.criteria.pr}`);
  assert.ok(noAudioRes.audioMissingNote.length > 10, 'Expected explicit audioMissingNote');
  assert.equal(noAudioRes._gradedMode, 'gemini_transcript_only');
});

test('VIỆC 2 — Writing strict prompt & programmatic guardrails enforce low caps for junk, copy, under-length & missing Overview', () => {
  const promptText = buildWritingGradingPrompt({
    task1Prompt: 'The chart shows renewable energy usage in four countries between 2000 and 2020.',
    task1Text: 'Short sample.',
    task2Prompt: 'Some people believe universities should focus on practical skills rather than theory. Discuss both views.',
    task2Text: 'Short essay.'
  });
  assert.match(promptText, /0\.5 to 1\.0 band STRICTER/i);
  assert.match(promptText, /Task Achievement/i);
  assert.match(promptText, /Task Response/i);
  assert.match(promptText, /Coherence & Cohesion/i);
  assert.match(promptText, /Lexical Resource/i);
  assert.match(promptText, /Grammatical Range & Accuracy/i);
  assert.match(promptText, /TA MUST NOT EXCEED Band 5/i);
  assert.match(promptText, /S-V agreement/i);

  // 1. Gibberish Writing -> capped <= 2.0 even if model returns 8
  const gibWriting = normalizeWritingAnalysisPayload(
    {
      task1Criteria: { ta: 8, cc: 8, lr: 8, gra: 8 },
      task2Criteria: { tr: 8, cc: 8, lr: 8, gra: 8 }
    },
    {
      task1Text: 'asdfghjkl qwertyuiop zxcvbnm aaaaaa bcdfghjkl',
      task2Text: 'asdfghjkl qwertyuiop zxcvbnm aaaaaa bcdfghjkl',
      w1Count: 5,
      w2Count: 5
    }
  );
  assert.ok(gibWriting.task1Band <= 2.0 && gibWriting.task2Band <= 2.0 && gibWriting.overallBand <= 2.0);

  // 2. Prompt copying -> capped <= 3.0 & TA/TR <= 2
  const prompt2 =
    'Some people believe that governments should invest more money in public transportation than in building new roads to reduce traffic congestion in major cities.';
  const copiedRes = normalizeWritingAnalysisPayload(
    {
      task2Criteria: { tr: 7, cc: 7, lr: 7, gra: 7 }
    },
    {
      task2Prompt: prompt2,
      task2Text: `${prompt2} ${prompt2}`,
      w2Count: 48
    }
  );
  assert.ok(copiedRes.task2Band <= 3.0, `Expected copied prompt <= 3.0, got ${copiedRes.task2Band}`);
  assert.ok(copiedRes.task2Criteria.tr <= 2, `Expected copied prompt TR <= 2, got ${copiedRes.task2Criteria.tr}`);

  // 3. Under word count (<150 Task 1, <250 Task 2) -> capped <= 4.5
  const shortT1 = Array.from({ length: 100 }, (_, i) => `word${i}`).join(' ') + ' overall rising trend.';
  const shortT2 = Array.from({ length: 160 }, (_, i) => `essay${i}`).join(' ') + ' education matters.';
  const underRes = normalizeWritingAnalysisPayload(
    {
      task1Criteria: { ta: 8, cc: 8, lr: 8, gra: 8 },
      task2Criteria: { tr: 8, cc: 8, lr: 8, gra: 8 }
    },
    {
      task1Text: shortT1,
      task2Text: shortT2,
      w1Count: 103,
      w2Count: 162
    }
  );
  assert.ok(underRes.task1Band <= 4.0, `Expected <120 words T1 <= 4.0, got ${underRes.task1Band}`);
  assert.ok(underRes.task2Band <= 4.0, `Expected <190 words T2 <= 4.0, got ${underRes.task2Band}`);

  // 4. Task 1 missing Overview -> TA strictly <= 5 even when essay has >= 150 words
  const noOverviewT1 =
    'The bar chart illustrates electricity production from coal, gas, nuclear, and wind across four European countries in 2010 and 2020. ' +
    'In Germany, coal stood at 40 percent in 2010 before declining to 28 percent ten years later, while wind rose from 12 percent to 31 percent. ' +
    'France relied heavily on nuclear energy at 74 percent in 2010 and 69 percent in 2020, whereas gas represented only 6 percent and 8 percent respectively. ' +
    'In Spain, wind accounted for 18 percent in 2010 and climbed to 34 percent by 2020, while coal dropped sharply from 22 percent down to 5 percent. ' +
    'Italy generated 45 percent from gas in 2010 and 49 percent in 2020, with nuclear remaining at zero percent in both surveyed years and wind expanding steadily from 4 percent to 14 percent over the decade.';
  const noOverviewRes = normalizeWritingAnalysisPayload(
    {
      task1Flags: { missingOverview: true },
      task1Criteria: { ta: 8, cc: 7, lr: 7, gra: 7 }
    },
    {
      task1Text: noOverviewT1,
      w1Count: 155
    }
  );
  assert.ok(noOverviewRes.task1Criteria.ta <= 5, `Expected missing overview TA <= 5, got ${noOverviewRes.task1Criteria.ta}`);

  // 5. Bullet-point essay -> capped <= 4.5, CC <= 4
  const bulletText = [
    '- First reason is cost of living in cities.',
    '- Second reason is traffic congestion every morning.',
    '- Third reason is pollution affecting children health.',
    '- Fourth reason is lack of affordable public parks.',
    '- Fifth reason is overcrowded public hospitals.'
  ].join('\n');
  const bulletRes = simulateAIWritingGrading({
    _task1Prompt: '',
    task1Text: '',
    _task2Prompt: 'Discuss urban problems.',
    task2Text: bulletText
  });
  assert.ok(bulletRes.task2Band <= 4.5 && bulletRes.task2Criteria.cc <= 4);

  // 6. Proofreading focus: removes sentenceAnalysis / revised essays / vocab bank / structure upgrades AND catches basic typos & S-V / plural slips
  assert.doesNotMatch(promptText, /"sentenceAnalysis"/);
  assert.doesNotMatch(promptText, /"revisedTask1"/);
  assert.doesNotMatch(promptText, /"vocabularyUpgrades"/);
  assert.doesNotMatch(promptText, /"sentenceStructureUpgrades"/);
  assert.match(promptText, /ZERO-MISS SPELLING & GRAMMAR PROOFREADING/i);

  const sampleEssayWithTypos =
    'The given bar chart illustrates the porpotion of users in both genders aged 15 to 24 engaging in six online activities. ' +
    'Overall, it is apparent that females accounts for the vast majority of those using e-mail, while both genders express a distaste for resreach and education. ' +
    'Focusing first on e-mail activites, women and men stands out with the most subtantial users. ' +
    'As for games, it exhibits a marginal discrepancy by 6 percentage point, whilst the equipvalent porpotion for online shopping trails behind.';
  const proofRes = simulateAIWritingGrading({
    _task1Prompt: 'Chart of online activities by gender.',
    task1Text: sampleEssayWithTypos,
    _task2Prompt: '',
    task2Text: ''
  });
  assert.deepEqual(proofRes.sentenceAnalysis, []);
  assert.equal(proofRes.revisedTask1, '');
  assert.equal(proofRes.revisedTask2, '');
  assert.deepEqual(proofRes.vocabularyUpgrades, []);
  assert.deepEqual(proofRes.sentenceStructureUpgrades, []);
  const spottedWrongs = proofRes.spellingGrammarNotes.map(n => n.wrong.toLowerCase());
  assert.ok(spottedWrongs.includes('porpotion'), 'Must catch typo porpotion');
  assert.ok(spottedWrongs.includes('resreach'), 'Must catch typo resreach');
  assert.ok(spottedWrongs.includes('activites'), 'Must catch typo activites');
  assert.ok(spottedWrongs.includes('subtantial'), 'Must catch typo subtantial');
  assert.ok(spottedWrongs.includes('equipvalent'), 'Must catch typo equipvalent');
  assert.ok(spottedWrongs.includes('females accounts'), 'Must catch S-V error females accounts');
  assert.ok(spottedWrongs.includes('men stands'), 'Must catch S-V error men stands');
  assert.ok(spottedWrongs.includes('6 percentage point'), 'Must catch plural unit error 6 percentage point');
  assert.ok(spottedWrongs.includes('users in both genders'), 'Must catch preposition error users in both genders');
});

test('VIỆC 3 — Server E2E: TEACHER_OVERRIDE_ATTEMPT_SCORE updates 4 criteria + IELTS rounding, blocks students (403), notifies student, preserves AI original & keeps catalogVersion unchanged', async () => {
  const makeScryptHash = plain => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-override-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const seedStore = {
    version: 1,
    catalogVersion: 7,
    users: {
      teacher_demo: {
        username: 'teacher_demo',
        name: 'Ms. Như',
        role: 'teacher',
        passwordHash: makeScryptHash('teach123')
      },
      student_demo: {
        username: 'student_demo',
        name: 'Gia Bảo',
        role: 'student',
        passwordHash: makeScryptHash('stu123')
      }
    },
    tests: [],
    attempts: [
      {
        id: 'att_sp_1',
        testId: 'test_sp_1',
        testTitle: 'Speaking Mock 01',
        testMode: 'single_skill',
        focusSkill: 'speaking',
        studentId: 'student_demo',
        studentName: 'Gia Bảo',
        teacherGraded: false,
        aiGraded: true,
        overallBand: 7.5,
        scores: {
          speaking: {
            band: 7.5,
            criteria: { fc: 7.5, lr: 7.5, gra: 7.5, pr: 7.5 }
          }
        },
        speakingAiDetails: {
          criteria: { fc: 7.5, lr: 7.5, gra: 7.5, pr: 7.5 },
          overallFeedback: 'Nhận xét gốc của AI Speaking.'
        },
        teacherFeedback: 'Nhận xét gốc của AI Speaking.'
      },
      {
        id: 'att_wr_1',
        testId: 'test_wr_1',
        testTitle: 'Writing Full Mock 01',
        testMode: 'single_skill',
        focusSkill: 'writing',
        writingTaskScope: 'both',
        studentId: 'student_demo',
        studentName: 'Gia Bảo',
        teacherGraded: false,
        aiGraded: true,
        overallBand: 6.5,
        scores: {
          writing: { task1Band: 6.0, task2Band: 6.5, overallBand: 6.5 }
        },
        aiDetails: {
          task1Band: 6.0,
          task2Band: 6.5,
          overallBand: 6.5,
          task1Criteria: { ta: 6, cc: 6, lr: 6, gra: 6, comment: 'AI T1' },
          task2Criteria: { tr: 7, cc: 6, lr: 6, gra: 7, comment: 'AI T2' },
          feedback: 'Nhận xét gốc của AI Writing.'
        },
        teacherFeedback: 'Nhận xét gốc của AI Writing.'
      }
    ],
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

  const apiCall = async (endpoint, { method = 'GET', cookie = '', body = null } = {}) => {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const setCookie = res.headers.get('set-cookie') || '';
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json, setCookie };
  };

  try {
    const teacherLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'teacher_demo', password: 'teach123' }
    });
    assert.equal(teacherLogin.status, 200);
    const teacherCookie = teacherLogin.setCookie.split(';')[0];

    const studentLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'student_demo', password: 'stu123' }
    });
    assert.equal(studentLogin.status, 200);
    const studentCookie = studentLogin.setCookie.split(';')[0];

    const beforeState = await apiCall('/api/sync/state?scope=live', { cookie: teacherCookie });
    const initialCatalogVersion = beforeState.json.catalogVersion;

    // 1. Student MUST get 403 Forbidden
    const stuForbidden = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: studentCookie,
      body: {
        type: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        payload: {
          attemptId: 'att_sp_1',
          speaking: { criteria: { fc: 9, lr: 9, gra: 9, pr: 9 } },
          teacherNote: 'Hack'
        }
      }
    });
    assert.equal(stuForbidden.status, 403);

    // 2. Teacher overrides Speaking 4 criteria: (6.5 + 6.0 + 6.5 + 6.0)/4 = 6.25 -> IELTS rounds to 6.5!
    const spOverride1 = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: teacherCookie,
      body: {
        type: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        payload: {
          attemptId: 'att_sp_1',
          speaking: {
            criteria: { fc: 6.5, lr: 6.0, gra: 6.5, pr: 6.0 },
            useManualOverall: false
          },
          teacherNote: 'Em nói còn ngập ngừng ở Part 2 và thiếu ending sound /s/.'
        }
      }
    });
    assert.equal(spOverride1.status, 200);
    assert.deepEqual(spOverride1.json.changedScopes, ['attempts', 'notifications']);
    assert.equal(spOverride1.json.snapshot.catalogVersion, initialCatalogVersion, 'catalogVersion MUST NOT increment');

    const attSp1 = spOverride1.json.snapshot.attempts.find(a => a.id === 'att_sp_1');
    assert.equal(attSp1.overallBand, 6.5);
    assert.equal(attSp1.scores.speaking.band, 6.5);
    assert.deepEqual(attSp1.scores.speaking.criteria, { fc: 6.5, lr: 6.0, gra: 6.5, pr: 6.0 });
    assert.equal(attSp1.aiOriginalScores.speaking.band, 7.5, 'Original AI speaking score must be preserved');
    assert.equal(attSp1.teacherOverrideNote, 'Em nói còn ngập ngừng ở Part 2 và thiếu ending sound /s/.');
    assert.equal(attSp1.speakingAiDetails.overallFeedback, 'Nhận xét gốc của AI Speaking.', 'AI feedback must stay separate & intact');
    assert.equal(attSp1.teacherGraded, true);

    // Verify student received lightweight notification
    const stuState = await apiCall('/api/sync/state?scope=live', { cookie: studentCookie });
    assert.ok(
      (stuState.json.notifications || []).some(
        n => String(n.title || '').includes('Speaking Mock 01') && String(n.message || '').includes('6.5')
      ),
      'Student must receive notification about teacher override'
    );

    // 3. Test 0.75 -> 1.0 IELTS rounding: (6.5 + 7.0 + 6.5 + 7.0)/4 = 6.75 -> 7.0!
    const spOverride2 = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: teacherCookie,
      body: {
        type: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        payload: {
          attemptId: 'att_sp_1',
          speaking: {
            criteria: { fc: 6.5, lr: 7.0, gra: 6.5, pr: 7.0 },
            useManualOverall: false
          },
          teacherNote: 'Cập nhật lại sau khi nghe kỹ Part 3.'
        }
      }
    });
    assert.equal(spOverride2.status, 200);
    const attSp2 = spOverride2.json.snapshot.attempts.find(a => a.id === 'att_sp_1');
    assert.equal(attSp2.overallBand, 7.0);
    // Original AI score must STILL be 7.5 (not overwritten by first override!)
    assert.equal(attSp2.aiOriginalScores.speaking.band, 7.5);

    // 4. Teacher overrides Writing 4 criteria (Task 1 & Task 2) + manual overall band
    const wrOverride = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: teacherCookie,
      body: {
        type: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        payload: {
          attemptId: 'att_wr_1',
          writing: {
            writingTaskScope: 'both',
            task1Criteria: { ta: 5.0, cc: 5.5, lr: 5.0, gra: 5.5 }, // avg 5.25 -> 5.5
            task2Criteria: { tr: 5.5, cc: 6.0, lr: 5.5, gra: 6.0 }, // avg 5.75 -> 6.0
            useManualOverall: true,
            manualOverall: 5.5
          },
          teacherNote: 'Task 1 thiếu Overview rõ, Task 2 cần dẫn chứng sâu hơn.'
        }
      }
    });
    assert.equal(wrOverride.status, 200);
    assert.equal(wrOverride.json.snapshot.catalogVersion, initialCatalogVersion, 'catalogVersion MUST STILL stay unchanged');
    const attWr = wrOverride.json.snapshot.attempts.find(a => a.id === 'att_wr_1');
    assert.equal(attWr.scores.writing.task1Band, 5.5);
    assert.equal(attWr.scores.writing.task2Band, 6.0);
    assert.equal(attWr.scores.writing.overallBand, 5.5);
    assert.equal(attWr.overallBand, 5.5);
    assert.equal(attWr.aiOriginalScores.writing.overallBand, 6.5);
    assert.equal(attWr.aiDetails.feedback, 'Nhận xét gốc của AI Writing.');
    assert.equal(attWr.teacherOverrideNote, 'Task 1 thiếu Overview rõ, Task 2 cần dẫn chứng sâu hơn.');

    // 5. LỖI 1 regression: Teacher edits 4 Task 1 criteria from AI 5/5/5/5 -> 7/7/6/5 (avg 6.25 -> 6.5),
    //    saves & reloads fresh state from server -> 4 criteria MUST remain 7/7/6/5 and total 6.5 (never reset to 5/5/5/5)
    const wrOverride2 = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: teacherCookie,
      body: {
        type: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        payload: {
          attemptId: 'att_wr_1',
          writing: {
            writingTaskScope: 'task1',
            task1Criteria: { ta: 7, cc: 7, lr: 6, gra: 5 },
            useManualOverall: false
          },
          teacherNote: 'Điều chỉnh 4 tiêu chí Task 1 lên 7/7/6/5.'
        }
      }
    });
    assert.equal(wrOverride2.status, 200);
    const reloadedState = await apiCall('/api/sync/state?scope=live', { cookie: teacherCookie });
    const reloadedWr = reloadedState.json.attempts.find(a => a.id === 'att_wr_1');
    assert.deepEqual(reloadedWr.teacherOverride.writing.task1Criteria, { ta: 7, cc: 7, lr: 6, gra: 5 });
    assert.deepEqual(reloadedWr.scores.writing.task1Criteria, { ta: 7, cc: 7, lr: 6, gra: 5 });
    assert.equal(reloadedWr.aiDetails.task1Criteria.ta, 7);
    assert.equal(reloadedWr.aiDetails.task1Criteria.cc, 7);
    assert.equal(reloadedWr.aiDetails.task1Criteria.lr, 6);
    assert.equal(reloadedWr.aiDetails.task1Criteria.gra, 5);
    assert.equal(reloadedWr.scores.writing.task1Band, 6.5);
    assert.equal(reloadedWr.overallBand, 6.5);
    // And verify persisted JSON on disk also keeps all 4 criteria intact
    const persistedDisk = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    const diskWr = persistedDisk.attempts.find(a => a.id === 'att_wr_1');
    assert.deepEqual(diskWr.teacherOverride.writing.task1Criteria, { ta: 7, cc: 7, lr: 6, gra: 5 });

    // 6. LỖI 2 regression: max_tokens for Writing & Speaking MUST be >= 6000 (8192) and never clamped by stale 2500 request
    assert.ok(AI_TASK_MAX_TOKENS.grade_writing >= 6000, `Expected grade_writing >= 6000, got ${AI_TASK_MAX_TOKENS.grade_writing}`);
    assert.ok(AI_TASK_MAX_TOKENS.grade_speaking >= 6000, `Expected grade_speaking >= 6000, got ${AI_TASK_MAX_TOKENS.grade_speaking}`);
    assert.equal(resolveTaskMaxOutputTokens('grade_writing', 2500), AI_TASK_MAX_TOKENS.grade_writing);
    assert.equal(resolveTaskMaxOutputTokens('grade_speaking', 2500), AI_TASK_MAX_TOKENS.grade_speaking);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
