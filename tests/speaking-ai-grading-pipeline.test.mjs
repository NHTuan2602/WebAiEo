import assert from 'node:assert/strict';
import {
  buildSpeakingExaminerPrompt,
  buildTranscriptCorrectionSegments,
  normalizeSpeakingEvaluation,
  simulateAISpeakingGrading
} from '../src/utils/speakingAiEngine.js';

// 1. Verify examiner prompt requests inline criterion fixes, sentenceImprovements, upgradedSample, naturalSample & collocations
const prompt = buildSpeakingExaminerPrompt({
  testTitle: 'IELTS Speaking Traffic Jam',
  partMode: 'part3',
  recordings: [
    {
      questionId: 'q1',
      part: 3,
      prompt: 'Would you prefer staying in a car or a bus during a traffic jam?',
      durationSec: 42,
      hasAudioBinary: true,
      clientTranscript: 'Obviously I prefer staying in a car because you can sleep in this and face with um a lot of dangers.'
    }
  ]
});
assert.ok(prompt.includes('"criterion"'), 'Prompt should request criterion tag on inline fixes');
assert.ok(prompt.includes('"sentenceImprovements"'), 'Prompt should request sentenceImprovements');
assert.ok(prompt.includes('"naturalSample"'), 'Prompt should request naturalSample');

// 2. Verify normalizeSpeakingEvaluation preserves criterion tags, sentenceImprovements, naturalSample, and collocations
const normalized = normalizeSpeakingEvaluation({
  recordings: [
    {
      questionId: 'q1',
      part: 3,
      prompt: 'Would you prefer staying in a car or a bus during a traffic jam?',
      durationSec: 42,
      hasAudioBinary: true,
      clientTranscript: 'Obviously I prefer staying in a car because you can sleep in this and face with um a lot of dangers.'
    }
  ],
  usedModel: 'google/gemini-2.5-flash',
  gradedMode: 'gemini_audio',
  parsed: {
    overallBand: 6.5,
    criteria: { fc: 6.0, lr: 7.0, gra: 6.5, pr: 6.5 },
    overallFeedback: 'Good ideas with minor preposition and filler issues.',
    strengths: ['Clear preference and reasoning.'],
    improvements: ['Remove filler words and fix preposition after face.'],
    questionEvaluations: [
      {
        questionId: 'q1',
        transcript: 'Obviously I prefer staying in a car because you can sleep in this and face with um a lot of dangers.',
        band: 6.5,
        criteria: { fc: 6.0, lr: 7.0, gra: 6.5, pr: 6.5 },
        feedback: 'Cần bỏ giới từ "with" sau "face" và giảm từ đệm "um".',
        grammarVocabularyFixes: [
          { original: 'face with um', corrected: 'face', reason: 'Động từ face không đi với giới từ with và cần bỏ từ đệm um.', criterion: 'gra' }
        ],
        sentenceImprovements: [
          {
            original: 'You can face with um a lot of dangers.',
            improved: 'There is a greater risk of theft or harassment in a crowded space.',
            reason: 'Dùng cấu trúc danh từ tự nhiên hơn ở Band 7.5+.'
          }
        ],
        vocabularyUpgrades: [
          { basic: 'do whatever you want', upgraded: 'do your own thing', ipa: '/duː jɔːr əʊn θɪŋ/', meaning: 'làm việc theo ý mình' },
          { basic: 'watch your stuff', upgraded: 'keep an eye on your belongings', ipa: '', meaning: 'để mắt đến đồ đạc cá nhân' }
        ],
        upgradedSample: 'Honestly, I would rather be in a car during a traffic jam because you can **do your own thing** and **keep an eye on your belongings**.',
        naturalSample: 'To be honest, being in my own car is way nicer because I can just **do my own thing**.'
      }
    ]
  }
});

const q1 = normalized.questionEvaluations[0];
assert.equal(q1.grammarVocabularyFixes[0].criterion, 'gra');
assert.equal(q1.sentenceImprovements.length, 1);
assert.equal(q1.vocabularyUpgrades.length, 2);
assert.ok(q1.upgradedSample.includes('**do your own thing**'));
assert.ok(q1.naturalSample.includes('**do my own thing**'));

// Verify inline segment builder matches the error cleanly
const segRes = buildTranscriptCorrectionSegments(q1.transcript, q1.grammarVocabularyFixes);
assert.ok(segRes.segments.some(s => s.type === 'correction' && s.matchedText === 'face with um'));

// 3. Verify simulateAISpeakingGrading does NOT say "cần cấu hình Gemini API" when fallbackReason is provided
const fb = simulateAISpeakingGrading({
  testTitle: 'Speaking Test',
  partMode: 'part1',
  fallbackReason: 'OpenRouter API lỗi (503): upstream busy',
  recordings: [
    {
      questionId: 'q1',
      part: 1,
      prompt: 'Do you like reading?',
      durationSec: 35,
      hasAudioBinary: false,
      clientTranscript: 'Yes I really enjoy reading books in my free time because it helps me relax after a long day at school and learn new vocabulary every single week.'
    }
  ]
});
assert.ok(!fb.questionEvaluations[0].feedback.includes('cần cấu hình Gemini API'), 'Must not blame missing Gemini API key when real error reason exists');
assert.ok(fb.questionEvaluations[0].feedback.includes('OpenRouter API lỗi (503)'), 'Should surface actual API error reason');

console.log('OK: all speaking AI grading pipeline tests passed');
