import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  buildNormalizedSpeakingViews,
  evaluatePronunciationPractice,
  matchAnnotationsToSegments,
  splitInlineCorrectionDiff
} from '../src/utils/speakingAnnotationMatcher.js';
import {
  normalizeSpeakingEvaluation,
  sanitizeSpeakingExplanationVi
} from '../src/utils/speakingAiEngine.js';
import {
  calibrateHybridSpeakingCriteria,
  mapAcousticFluencyToBand,
  mapAcousticPronunToBand
} from '../azurePronunciationService.js';
import { attachSyncMiddleware, createPersistentSyncStore } from '../syncPlugin.js';

function makeScryptHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

test('matchAnnotationsToSegments highlights exact occurrence of repeated words using contextBefore', () => {
  const transcript =
    'Obviously I prefer staying in the car in traffic, because it is really impolite to sleep in this bus and face with um r dangers or even harassment in there.';

  // Notice "in" appears 4 times ("staying in", "car in", "sleep in", "harassment in").
  // contextBefore "to sleep " MUST target ONLY the 3rd "in"!
  const annotations = [
    {
      exactText: 'in',
      contextBefore: 'to sleep ',
      type: 'replace',
      correction: 'on',
      explanation: "Dùng giới từ 'on a bus' thay vì 'in'."
    },
    {
      exactText: 'with um r',
      contextBefore: 'and face ',
      type: 'delete',
      correction: '',
      explanation: 'Lặp âm và ngập ngừng kéo dài khi tìm từ.'
    },
    {
      exactText: 'harassment',
      contextBefore: 'or even ',
      type: 'pronunciation',
      ipa: '/ˈhær.əs.mənt/',
      explanation: 'Nhấn trọng âm chưa rõ ở âm tiết đầu.'
    }
  ];

  const { segments, unmatchedAnnotations } = matchAnnotationsToSegments(transcript, annotations);
  assert.equal(unmatchedAnnotations.length, 0);

  const annSegs = segments.filter(s => s.type === 'annotation');
  assert.equal(annSegs.length, 3);
  assert.equal(annSegs[0].text, 'in');
  assert.equal(annSegs[0].annotation.correction, 'on');
  assert.equal(annSegs[1].text, 'with um r');
  assert.equal(annSegs[2].text, 'harassment');
  assert.equal(annSegs[2].annotation.ipa, '/ˈhær.əs.mənt/');

  // Reconstructed text must match original transcript 100% verbatim
  assert.equal(segments.map(s => s.text).join(''), transcript);
  // First segment before the "in" annotation must end with "to sleep "
  assert.ok(segments[0].text.endsWith('to sleep '));
});

test('evaluatePronunciationPractice computes word match percentage cleanly', () => {
  const full = evaluatePronunciationPractice('do your own thing', 'Do your own thing');
  assert.equal(full.scorePct, 100);
  assert.equal(full.passed, true);

  const partial = evaluatePronunciationPractice('keep an eye on', 'keep an on');
  assert.equal(partial.scorePct, 75);
  assert.equal(partial.passed, false);
});

test('Speaking evaluation WITH audio removes Pronunciation <= 5.0 cap and populates full aiSpeakingDetail', () => {
  const sampleRecs = [
    {
      questionId: 'q_p3_1',
      part: 3,
      prompt: 'Would you rather be in a car or a bus in a traffic jam?',
      durationSec: 34,
      hasAudioBinary: true,
      clientTranscript: ''
    }
  ];

  const mockParsed = {
    overallBand: 6.5,
    criteria: { fc: 6.0, lr: 7.0, gra: 7.0, pr: 7.0 },
    criteriaEvidence: {
      fc: 'Tốc độ ổn nhưng còn ngập ngừng nhẹ.',
      lr: 'Từ vựng chủ đề giao thông khá tốt.',
      gra: 'Một vài lỗi giới từ nhỏ.',
      pr: 'Phát âm rõ ràng, ngữ điệu tự nhiên từ audio gốc.'
    },
    overallFeedback: 'Bài nói tốt, truyền đạt rõ ý.',
    strengths: ['Phát triển ý rõ ràng'],
    improvements: ['Giảm từ đệm um/uh'],
    questionEvaluations: [
      {
        questionId: 'q_p3_1',
        transcript:
          'Obviously I would prefer staying in the car when the traffic congestion happens because in my private vehicle I have more privacy and can relax easily during long delays.',
        isInvalidSpeech: false,
        isOffTopic: false,
        band: 6.5,
        criteria: { fc: 6.0, lr: 7.0, gra: 7.0, pr: 7.0 },
        feedback: 'Cần sửa lỗi giới từ.',
        criteriaAnnotations: {
          fluency: { summary: 'Hơi ngập ngừng nhẹ.', annotations: [] },
          lexical: { summary: 'Từ vựng ổn.', annotations: [] },
          grammar: { summary: 'Ngữ pháp tốt.', annotations: [] },
          pronunciation: { summary: 'Phát âm rõ.', annotations: [] }
        },
        improvedVersions: {
          sample: { label: 'Mẫu', text: "Honestly, I'd rather be in a car so I can **do your own thing**." },
          concise: { label: 'Gọn gàng', text: "I'd pick a car for **personal space**." },
          natural: { label: 'Tự nhiên', text: "To be fair, a car lets me **take a nap**." },
          originalIdea: { label: 'Giữ ý gốc', text: "I'd stay in my car to **keep an eye on** my things." }
        },
        vocabCards: [
          {
            phrase: 'do your own thing',
            meaningVi: 'Làm việc theo ý mình',
            ipa: '/duː jɔːr əʊn θɪŋ/',
            example: 'You can do your own thing.'
          }
        ]
      }
    ]
  };

  // Case A: WITH real audio -> PR = 7.0 (NOT capped at 5.0!), no audioMissingNote
  const withAudio = normalizeSpeakingEvaluation({
    parsed: mockParsed,
    recordings: sampleRecs,
    usedModel: 'gemini-2.5-flash',
    gradedMode: 'gemini_audio'
  });
  assert.equal(withAudio.hasAudioBinary, true);
  assert.equal(withAudio.criteria.pr, 7.0);
  assert.equal(withAudio.audioMissingNote, '');
  assert.equal(withAudio.aiSpeakingDetail.hasAudio, true);
  assert.equal(withAudio.aiSpeakingDetail.criteria.pronunciation.band, 7.0);
  assert.equal(withAudio.aiSpeakingDetail.improvedVersions.sample.label, 'Mẫu');
  assert.equal(withAudio.aiSpeakingDetail.improvedVersions.concise.label, 'Gọn gàng');
  assert.equal(withAudio.aiSpeakingDetail.improvedVersions.natural.label, 'Tự nhiên');
  assert.equal(withAudio.aiSpeakingDetail.improvedVersions.originalIdea.label, 'Giữ ý gốc');
  assert.ok(withAudio.aiSpeakingDetail.vocabCards.length >= 1);

  // Case B: WITHOUT audio -> PR strictly capped <= 5.0 + audioMissingNote preserved
  const withoutAudio = normalizeSpeakingEvaluation({
    parsed: mockParsed,
    recordings: [{ ...sampleRecs[0], hasAudioBinary: false }],
    usedModel: 'gemini-2.5-flash',
    gradedMode: 'gemini_transcript_only'
  });
  assert.equal(withoutAudio.hasAudioBinary, false);
  assert.ok(withoutAudio.criteria.pr <= 5.0);
  assert.ok(withoutAudio.audioMissingNote.includes('5.0'));
  assert.equal(withoutAudio.aiSpeakingDetail.hasAudio, false);
});

test('Azure Hybrid acoustic calibration maps scores cleanly and enforces cross-criterion PR <= 7.0 cap', () => {
  const prBand = mapAcousticPronunToBand(85, 82);
  assert.ok(prBand >= 7.0 && prBand <= 9.0);
  const flBand = mapAcousticFluencyToBand(78, 1);
  assert.ok(flBand >= 6.0 && flBand <= 8.5);

  // If grammar < 6.0, PR is capped at <= 7.0 even with strong acoustic score
  const calibrated = calibrateHybridSpeakingCriteria({
    llmCriteria: { fc: 6.5, lr: 6.5, gra: 5.5, pr: 8.0 },
    acousticAggregate: { mappedPronunBand: 8.5, mappedFluencyBand: 7.0 },
    hasAudioBinary: true,
    globalCap: 9.0
  });
  assert.equal(calibrated.pr, 7.0);
});

test('buildNormalizedSpeakingViews degrades safely for legacy plain-text attempts and adapts older graded attempts', () => {
  // Pure legacy plain-text attempt (no aiSpeakingDetail, no transcript) -> returns [] so fallback UI renders cleanly
  const legacyAttempt = {
    id: 'att_legacy_1',
    teacherFeedback: 'Bài nói ổn, cần chú ý ngữ pháp thì quá khứ.',
    scores: { speaking: { band: 6.0 } },
    speakingRecordings: [{ questionId: 'q1', part: 1, prompt: 'Do you work or study?', audioUrl: '/api/sync/audio/old_1' }]
  };
  assert.equal(buildNormalizedSpeakingViews({ attempt: legacyAttempt }).length, 0);

  // Older graded attempt with grammarVocabularyFixes + upgradedSample -> synthesizes structured view
  const olderGraded = {
    id: 'att_old_2',
    scores: { speaking: { band: 6.5, criteria: { fc: 6.0, lr: 6.5, gra: 6.5, pr: 7.0 } } },
    speakingRecordings: [
      {
        questionId: 'q1',
        part: 1,
        prompt: 'Do you like public transport?',
        audioUrl: '/api/sync/audio/old_2',
        transcript: 'I very like taking the bus.',
        band: 6.5,
        grammarVocabularyFixes: [
          { original: 'very like', corrected: 'really enjoy', reason: 'Collocation', criterion: 'lr' }
        ],
        upgradedSample: 'I **really enjoy** commuting by bus.'
      }
    ]
  };
  const adapted = buildNormalizedSpeakingViews({ attempt: olderGraded });
  assert.equal(adapted.length, 1);
  assert.equal(adapted[0].criteria.lexical.annotations.length, 1);
  assert.equal(adapted[0].improvedVersions.sample.text, 'I **really enjoy** commuting by bus.');
});

test('Sanitizes generic English "Minor grammatical error." into concrete Vietnamese & supports suffix inline diff', () => {
  const tx = 'Public awareness play a big role and public are ready to drop the worst habits.';
  const anns = [
    { exactText: 'play', contextBefore: 'awareness ', type: 'replace', correction: 'plays', explanation: 'Minor grammatical error.' },
    { exactText: 'are', contextBefore: 'public ', type: 'replace', correction: 'is', explanation: 'Grammar error.' },
    { exactText: 'the', contextBefore: 'drop ', type: 'delete', correction: '', explanation: 'Minor grammatical error' }
  ];
  const { segments } = matchAnnotationsToSegments(tx, anns);
  const annSegs = segments.filter(s => s.type === 'annotation');
  assert.equal(annSegs.length, 3);
  for (const s of annSegs) {
    assert.ok(!/minor grammatical error/i.test(s.annotation.explanation), 'Must never leak generic English error');
    assert.ok(s.annotation.explanation.length > 15, 'Must produce actionable Vietnamese explanation');
  }
  assert.ok(/đuôi -s/i.test(annSegs[0].annotation.explanation));
  assert.ok(/hòa hợp chủ ngữ/i.test(annSegs[1].annotation.explanation));
  assert.ok(/Thừa mạo từ/i.test(annSegs[2].annotation.explanation));

  assert.deepEqual(splitInlineCorrectionDiff('play', 'plays'), { mode: 'suffix_add', stem: 'play', added: 's' });
  assert.deepEqual(splitInlineCorrectionDiff('plays', 'play'), { mode: 'suffix_del', stem: 'play', removed: 's' });
  assert.deepEqual(splitInlineCorrectionDiff('are', 'is'), { mode: 'replace', removed: 'are', added: 'is' });
  assert.ok(/ngữ pháp/i.test(sanitizeSpeakingExplanationVi('Minor grammatical error.', { exactText: 'go', correction: 'went', type: 'replace' })));
});

test('Multi-question normalizeSpeakingEvaluation + buildNormalizedSpeakingViews preserves all 4 graded questions & nextTimeTip', () => {
  const recs = [1, 2, 3, 4].map(n => ({
    questionId: `q_${n}`,
    part: n === 3 ? 2 : n === 4 ? 3 : 1,
    prompt: `Speaking question #${n}?`,
    durationSec: 25,
    hasAudioBinary: true,
    clientTranscript: `I think question number ${n} play an important role in daily life because people learn many useful skills.`
  }));
  const parsed = {
    overallBand: 6.5,
    criteria: { fc: 6.5, lr: 6.5, gra: 6.0, pr: 7.0 },
    questionEvaluations: recs.map(r => ({
      questionId: r.questionId,
      transcript: r.clientTranscript,
      band: 6.5,
      criteria: { fc: 6.5, lr: 6.5, gra: 6.0, pr: 7.0 },
      feedback: 'Cần sửa chia động từ.',
      criteriaAnnotations: {
        grammar: {
          summary: 'Còn sót chia động từ số ít.',
          annotations: [{ exactText: 'play', correction: 'plays', type: 'replace', explanation: 'Minor grammatical error.' }]
        }
      },
      improvedVersions: {
        sample: { label: 'Mẫu', text: 'This **plays an indispensable role** in everyday life.' }
      }
    }))
  };
  const evaluated = normalizeSpeakingEvaluation({ parsed, recordings: recs, usedModel: 'test', gradedMode: 'gemini_audio' });
  assert.equal(evaluated.questionEvaluations.length, 4);
  assert.equal(evaluated.aiSpeakingDetail.questions.length, 4);
  for (const q of evaluated.questionEvaluations) {
    assert.ok(q.aiDetail.criteria.grammar.nextTimeTip.length > 5);
    assert.ok(!/minor grammatical error/i.test(q.aiDetail.criteria.grammar.annotations[0].explanation));
  }
  const views = buildNormalizedSpeakingViews({
    attempt: { speakingRecordings: evaluated.questionEvaluations, aiSpeakingDetail: evaluated.aiSpeakingDetail }
  });
  assert.equal(views.length, 4);
  assert.ok(views.every(v => v.criteria.grammar.nextTimeTip.includes('đuôi -s')));
});

test('POST /api/sync/speaking/quick-translate enforces auth, validation, and in-memory cache', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-qt-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));
  store.users.hv_qt = {
    username: 'hv_qt',
    name: 'Student QT',
    role: 'student',
    tokenVersion: 1,
    passwordHash: makeScryptHash('StudentPass!2026')
  };

  const middlewares = [];
  const sseClients = new Set();
  attachSyncMiddleware({ use: (route, fn) => middlewares.push({ route, fn }) }, store, sseClients, () => {});
  const server = http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0];
    const match = middlewares.find(m => pathname === m.route || pathname.startsWith(m.route + '/'));
    if (match) {
      req.originalUrl = rawUrl;
      req.url = rawUrl.slice(match.route.length) || '/';
      match.fn(req, res, () => {
        res.statusCode = 404;
        res.end('Not found');
      });
      return;
    }
    res.statusCode = 404;
    res.end('Not found');
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    // 1. Unauthenticated -> 401
    const unauthed = await fetch(`${baseUrl}/api/sync/speaking/quick-translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phrase: 'personal space' })
    });
    assert.equal(unauthed.status, 401);

    // 2. Login student
    const loginRes = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hv_qt', password: 'StudentPass!2026' })
    });
    assert.equal(loginRes.status, 200);
    const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];

    // 3. Too long (> 8 words) -> 400
    const tooLong = await fetch(`${baseUrl}/api/sync/speaking/quick-translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ phrase: 'one two three four five six seven eight nine ten' })
    });
    assert.equal(tooLong.status, 400);

    // 4. First request -> 200 (cached: false)
    const first = await fetch(`${baseUrl}/api/sync/speaking/quick-translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ phrase: 'personal space', contextSentence: 'I would have more personal space.' })
    });
    assert.equal(first.status, 200);
    const firstJson = await first.json();
    assert.equal(firstJson.ok, true);
    assert.equal(firstJson.phrase, 'personal space');
    assert.equal(firstJson.cached, false);

    // 5. Second request (different case) -> 200 from cache (cached: true)
    const second = await fetch(`${baseUrl}/api/sync/speaking/quick-translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ phrase: 'Personal Space' })
    });
    assert.equal(second.status, 200);
    const secondJson = await second.json();
    assert.equal(secondJson.ok, true);
    assert.equal(secondJson.cached, true);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
