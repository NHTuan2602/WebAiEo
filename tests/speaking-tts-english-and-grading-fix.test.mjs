import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isStrictEnglishVoice,
  normalizeEnglishTtsLang,
  pickStrictEnglishVoice,
  sanitizeEnglishTtsText,
  speakEnglishAudio,
  splitTextForTtsChunks,
  stopEnglishTts
} from '../src/utils/englishTts.js';
import { buildSpeakingExaminerLeadIn } from '../src/utils/speakingExaminerScript.js';
import {
  SPEAKING_NON_ENGLISH_REASON,
  SPEAKING_NO_SPEECH_REASON,
  buildSpeakingExaminerPrompt,
  normalizeSpeakingEvaluation
} from '../src/utils/speakingAiEngine.js';
import {
  detectAudioMimeFromBuffer,
  loadAudioBufferForGrading
} from '../syncPlugin.js';
import { createProductionServer } from '../server.js';

function makeScryptHash(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

test('PART 1 — Strict English TTS sanitization, lang locking, chunking & examiner lead-in cleanup', () => {
  assert.equal(normalizeEnglishTtsLang('vi'), 'en-GB');
  assert.equal(normalizeEnglishTtsLang('vi-VN'), 'en-GB');
  assert.equal(normalizeEnglishTtsLang('fr-FR'), 'en-GB');
  assert.equal(normalizeEnglishTtsLang(''), 'en-GB');
  assert.equal(normalizeEnglishTtsLang('en-US'), 'en-US');
  assert.equal(normalizeEnglishTtsLang('en_gb'), 'en-GB');
  assert.equal(normalizeEnglishTtsLang('en-AU'), 'en-AU');

  const cleaned = sanitizeEnglishTtsText(
    'Part 1 · Câu 1: **Are you living** in an apartment or a flat? (Nghe trực tiếp Audio)\nGợi ý ôn tập: Hãy trả lời dài hơn 2 câu.'
  );
  assert.equal(cleaned, 'Are you living in an apartment or a flat?');
  assert.ok(!/Câu|Nghe|Gợi ý/i.test(cleaned));

  // Regression: English questions with Vietnamese proper nouns / food / accented loanwords or inline VN translation
  // MUST NOT be wiped out to empty string!
  assert.equal(
    sanitizeEnglishTtsText('Do you like visiting Hà Nội or Đà Nẵng during Tết holiday?'),
    'Do you like visiting Ha Noi or Da Nang during Tet holiday?'
  );
  assert.equal(
    sanitizeEnglishTtsText('Have you ever been to a café with your fiancé?'),
    'Have you ever been to a cafe with your fiance?'
  );
  assert.equal(
    sanitizeEnglishTtsText('What do you like most about this place? - Bạn thích điều gì nhất ở nơi này?'),
    'What do you like most about this place?'
  );
  assert.equal(
    sanitizeEnglishTtsText('Phần 2: Describe a traditional dish like phở or bánh mì in Việt Nam.'),
    'Describe a traditional dish like pho or banh mi in Viet Nam.'
  );

  const longSample =
    'Currently, I live in a cosy two-bedroom apartment located on the outskirts of the city. Although it is quite far from the downtown area, I genuinely appreciate the tranquil atmosphere and the abundance of green spaces nearby, which really helps me unwind after an exhausting day at work.';
  const chunks = splitTextForTtsChunks(longSample, 140);
  assert.ok(chunks.length >= 2, 'Long model answer must split into multiple clean chunks');
  for (const c of chunks) {
    assert.ok(c.length <= 140, `Chunk exceeded 140 chars: ${c.length}`);
  }
  assert.equal(chunks.join(' '), longSample);

  // Examiner lead-in MUST NOT speak "IELTS MOCK TEST T7.26" or Vietnamese topic names
  const lead = buildSpeakingExaminerLeadIn({
    item: {
      id: 'sp_p1_q1',
      part: 1,
      topic: 'Chủ đề: Nhà ở và cuộc sống',
      prompt: 'Part 1 · Câu 1: Are you living in an apartment or a flat?'
    },
    index: 0,
    items: [
      {
        id: 'sp_p1_q1',
        part: 1,
        topic: 'Chủ đề: Nhà ở và cuộc sống',
        prompt: 'Part 1 · Câu 1: Are you living in an apartment or a flat?'
      }
    ],
    testTitle: 'IELTS MOCK TEST T7.26'
  });
  assert.ok(!/MOCK TEST|T7\.26|Chủ đề|Nhà ở|Câu 1/i.test(lead.fullSpokenText), `Leaked Vietnamese/test code: ${lead.fullSpokenText}`);
  assert.match(lead.fullSpokenText, /your daily life and interests/i);
  assert.match(lead.fullSpokenText, /Are you living in an apartment or a flat\?/);
});

test('PART 1 — Strict browser voice filter & speakEnglishAudio NEVER invokes speechSynthesis with vi-VN or OS default', async () => {
  const viVoices = [
    { name: 'Microsoft An - Vietnamese (Vietnam)', lang: 'vi-VN', localService: true },
    { name: 'Google Tiếng Việt', lang: 'vi-VN', localService: false }
  ];
  assert.equal(isStrictEnglishVoice(viVoices[0]), false);
  assert.equal(pickStrictEnglishVoice(viVoices, 'en-GB'), null);

  const mixedVoices = [
    ...viVoices,
    { name: 'Microsoft Libby Online (Natural) - English (United Kingdom)', lang: 'en-GB', localService: false },
    { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false }
  ];
  const picked = pickStrictEnglishVoice(mixedVoices, 'en-GB');
  assert.equal(picked?.lang, 'en-GB');
  assert.match(picked?.name || '', /Libby/i);

  // Case A: Server TTS fails AND device ONLY has Vietnamese voices -> MUST NEVER call synth.speak(), MUST trigger onFail
  let speakCalls = 0;
  const fakeFailingAudioUrls = [];
  class FailingAudio {
    constructor(url) {
      this.url = url;
      fakeFailingAudioUrls.push(url);
    }
    play() {
      return Promise.reject(new Error('Network offline'));
    }
    pause() {}
  }
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  const viOnlySynth = {
    getVoices: () => viVoices,
    speak: () => {
      speakCalls += 1;
    },
    cancel: () => {}
  };

  const failResultA = await new Promise(resolve => {
    speakEnglishAudio({
      text: 'Part 1 · Câu 2: What do you like most about this place?',
      lang: 'vi-VN', // even if misconfigured as vi-VN, MUST coerce to en-GB
      preferServerTts: true,
      AudioCtor: FailingAudio,
      synthObj: viOnlySynth,
      UtteranceCtor: FakeUtterance,
      onFail: info => resolve(info)
    });
  });
  assert.equal(speakCalls, 0, 'MUST NEVER call speechSynthesis.speak() when only vi-VN voice exists');
  assert.equal(failResultA.reason, 'no_english_voice');
  // Initial request + 1 automatic transient retry
  assert.equal(fakeFailingAudioUrls.length, 2);
  assert.match(fakeFailingAudioUrls[0], /\/api\/sync\/tts\?.*lang=en-GB/);
  assert.match(fakeFailingAudioUrls[1], /&r=1$/);
  assert.ok(!/C%C3%A2u|lang=vi/i.test(fakeFailingAudioUrls[0]));

  // Case A2: Long 350-char Part 1 Intro + Q1 plays in ONE single /api/sync/tts request (no chunk-2 Safari block)
  // AND recovers cleanly if attempt 0 fails transiently while attempt 1 succeeds!
  const flakyUrls = [];
  class FlakyOnceAudio {
    constructor(url) {
      this.url = url;
      this.duration = 14.5;
      flakyUrls.push(url);
    }
    play() {
      if (flakyUrls.length === 1) {
        return Promise.reject(new Error('Transient Wi-Fi reset'));
      }
      setTimeout(() => {
        this.onloadedmetadata?.();
        this.onplaying?.();
        setTimeout(() => this.onended?.(), 15);
      }, 5);
      return Promise.resolve();
    }
    pause() {}
  }
  let capturedDur = 0;
  const longPart1Prompt =
    "Good morning. My name is IELTS Examiner. Can you tell me your full name, please? Thank you. Now, in this first part, I'd like to ask you some questions about yourself. Let's talk about your hometown. Are you living in an apartment or a flat?";
  const retrySuccess = await new Promise((resolve, reject) => {
    speakEnglishAudio({
      text: longPart1Prompt,
      lang: 'en-GB',
      preferServerTts: true,
      AudioCtor: FlakyOnceAudio,
      synthObj: viOnlySynth,
      UtteranceCtor: FakeUtterance,
      onDuration: d => {
        capturedDur = d;
      },
      onEnd: info => resolve(info),
      onFail: err => reject(new Error(`Expected retry recovery, got failure: ${JSON.stringify(err)}`))
    });
  });
  assert.equal(retrySuccess.source, 'server_tts');
  assert.equal(capturedDur, 14.5);
  assert.equal(flakyUrls.length, 2, 'Should fail once, retry once, and play entire 240-char prompt in 1 single MP3');
  assert.ok(decodeURIComponent(flakyUrls[0]).includes('Are you living in an apartment or a flat?'));

  // Case B: Server TTS fails AND getVoices() is initially empty [] -> waits for voiceschanged -> picks en-GB voice!
  let voicesReady = false;
  const listeners = new Set();
  const spokenUtterances = [];
  const asyncEnglishSynth = {
    getVoices: () => (voicesReady ? mixedVoices : []),
    addEventListener: (ev, fn) => {
      if (ev === 'voiceschanged') listeners.add(fn);
    },
    removeEventListener: (ev, fn) => {
      if (ev === 'voiceschanged') listeners.delete(fn);
    },
    speak: utter => {
      spokenUtterances.push(utter);
      setTimeout(() => {
        utter.onstart?.();
        utter.onend?.();
      }, 10);
    },
    cancel: () => {}
  };

  setTimeout(() => {
    voicesReady = true;
    listeners.forEach(fn => fn());
  }, 30);

  const endResultB = await new Promise((resolve, reject) => {
    speakEnglishAudio({
      text: 'Do you prefer living in a house or an apartment?',
      lang: 'en-GB',
      preferServerTts: true,
      voiceWaitTimeoutMs: 400,
      AudioCtor: FailingAudio,
      synthObj: asyncEnglishSynth,
      UtteranceCtor: FakeUtterance,
      onEnd: info => resolve(info),
      onFail: err => reject(new Error(`Unexpected failure: ${JSON.stringify(err)}`))
    });
  });
  assert.equal(spokenUtterances.length, 1);
  assert.equal(spokenUtterances[0].voice.lang, 'en-GB');
  assert.equal(endResultB.source, 'browser_english_voice');
  stopEnglishTts(asyncEnglishSynth);

  // Case C: iPhone/Safari autoplay block (NotAllowedError) -> MUST fail immediately with reason 'autoplay_blocked'
  // without stalling on Web Speech or calling speechSynthesis.speak() so the mic unlocks & English text reveals!
  let safariSpeakCalls = 0;
  class SafariBlockedAudio {
    constructor(url) {
      this.url = url;
    }
    play() {
      const err = new Error('The request is not allowed by the user agent or the platform in the current context.');
      err.name = 'NotAllowedError';
      return Promise.reject(err);
    }
    pause() {}
  }
  const safariSynth = {
    getVoices: () => mixedVoices,
    speak: () => {
      safariSpeakCalls += 1;
    },
    cancel: () => {}
  };
  const t0 = Date.now();
  const failResultC = await new Promise(resolve => {
    speakEnglishAudio({
      text: 'Describe a place you enjoy visiting.',
      lang: 'en-GB',
      preferServerTts: true,
      AudioCtor: SafariBlockedAudio,
      synthObj: safariSynth,
      UtteranceCtor: FakeUtterance,
      onFail: info => resolve(info)
    });
  });
  const elapsedMs = Date.now() - t0;
  assert.equal(failResultC.reason, 'autoplay_blocked');
  assert.equal(safariSpeakCalls, 0, 'Safari NotAllowedError must NOT fall through to blocked speechSynthesis');
  assert.ok(elapsedMs < 300, `Safari autoplay fail should unlock UI/mic immediately (<300ms), took ${elapsedMs}ms`);
});

test('PART 1 & 2 — Server /api/sync/tts locks English + audio loader validates magic bytes/R2/local + /grade-speaking surfaces errors', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ielts-speaking-tts-fix-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const initialState = {
    version: 1,
    catalogVersion: 1,
    liveVersion: 1,
    gameVersion: 1,
    users: {
      teacher1: {
        username: 'teacher1',
        passwordHash: makeScryptHash('TeacherPass123!'),
        role: 'teacher',
        name: 'Ms. Nhu'
      },
      student1: {
        username: 'student1',
        passwordHash: makeScryptHash('StudentPass123!'),
        role: 'student',
        name: 'Kim Ngan'
      }
    },
    tests: [],
    attempts: [],
    classes: [],
    rooms: {}
  };
  fs.writeFileSync(stateFile, JSON.stringify(initialState), 'utf8');

  // Direct unit tests for detectAudioMimeFromBuffer & loadAudioBufferForGrading
  const fakeWebm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(512, 0x11)]);
  const fakeMp4 = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]), Buffer.alloc(512, 0x22)]);
  const fakeMp3 = Buffer.concat([Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x21'), Buffer.alloc(512, 0x33)]);
  const fakeWav = Buffer.concat([Buffer.from('RIFF\x24\x02\x00\x00WAVEfmt '), Buffer.alloc(512, 0x44)]);
  const fakeOgg = Buffer.concat([Buffer.from('OggS\x00\x02'), Buffer.alloc(512, 0x55)]);
  const fakeHtmlErr = Buffer.from('<!DOCTYPE html><html><body>404 Not Found from CDN proxy error page padding...</body></html>'.repeat(6));
  const fakeJsonErr = Buffer.from(JSON.stringify({ ok: false, error: 'Missing object', padding: 'x'.repeat(300) }));

  assert.equal(detectAudioMimeFromBuffer(fakeWebm), 'audio/webm');
  assert.equal(detectAudioMimeFromBuffer(fakeMp4, 'application/octet-stream'), 'audio/mp4');
  assert.equal(detectAudioMimeFromBuffer(fakeMp3), 'audio/mpeg');
  assert.equal(detectAudioMimeFromBuffer(fakeWav), 'audio/wav');
  assert.equal(detectAudioMimeFromBuffer(fakeOgg), 'audio/ogg');
  assert.equal(detectAudioMimeFromBuffer(fakeHtmlErr, 'audio/webm'), null, 'HTML error page must be rejected');
  assert.equal(detectAudioMimeFromBuffer(fakeJsonErr, 'audio/webm'), null, 'JSON error payload must be rejected');

  // Test loadAudioBufferForGrading loading from local store (_audioMem & _audioDir) via audioUrl fallback (even when audioId is omitted!)
  const fakeStore = {
    _audioMem: new Map([
      [
        'spk_test_q1',
        {
          buffer: fakeMp4,
          meta: { mimeType: 'application/octet-stream', username: 'student1' }
        }
      ]
    ])
  };
  const loadedFromUrl = await loadAudioBufferForGrading(fakeStore, {
    audioUrl: '/api/sync/audio/spk_test_q1'
  });
  assert.ok(Buffer.isBuffer(loadedFromUrl.audioBuffer));
  assert.equal(loadedFromUrl.resolvedMime, 'audio/mp4', 'Must sniff MP4 magic bytes cleanly instead of audio/webm');

  // Also verify loading from local disk _audioDir
  const localAudioDir = path.join(tmpDir, 'audio-local');
  fs.mkdirSync(localAudioDir, { recursive: true });
  fs.writeFileSync(path.join(localAudioDir, 'spk_disk_q2.bin'), fakeWebm);
  fs.writeFileSync(
    path.join(localAudioDir, 'spk_disk_q2.meta.json'),
    JSON.stringify({ audioId: 'spk_disk_q2', mimeType: 'audio/webm;codecs=opus', username: 'student1' })
  );
  const loadedFromDisk = await loadAudioBufferForGrading(
    { _audioDir: localAudioDir },
    { audioId: 'spk_disk_q2' }
  );
  assert.ok(Buffer.isBuffer(loadedFromDisk.audioBuffer));
  assert.equal(loadedFromDisk.resolvedMime, 'audio/webm');

  // Intercept global fetch for deterministic server tests (Google TTS + HTTPS audio fallback + Gemini 503)
  const originalFetch = globalThis.fetch;
  const capturedTtsUrls = [];
  globalThis.fetch = async (url, init) => {
    const s = String(url || '');
    if (s.startsWith('https://translate.google.com/translate_tts')) {
      capturedTtsUrls.push(s);
      return new Response(fakeMp3, {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' }
      });
    }
    if (s === 'https://cdn.example.test/audio/html-broken.webm') {
      return new Response(fakeHtmlErr, {
        status: 200,
        headers: { 'content-type': 'text/html' }
      });
    }
    if (s === 'https://cdn.example.test/audio/safari-clip.m4a') {
      return new Response(fakeMp4, {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' }
      });
    }
    if (s.includes('generativelanguage.googleapis.com')) {
      return new Response(JSON.stringify({ error: { message: 'Service temporarily overloaded' } }), {
        status: 503,
        headers: { 'content-type': 'application/json' }
      });
    }
    return originalFetch(url, init);
  };

  const prevGeminiKey = process.env.GEMINI_API_KEY;
  const prevDisableTg = process.env.DISABLE_BOOT_TELEGRAM;
  process.env.GEMINI_API_KEY = 'AIzaSyFakeTestKeyForUnitErrorSurfacing12345';
  process.env.DISABLE_BOOT_TELEGRAM = '1';

  let prod = null;
  try {
    // Test HTTPS fallback rejects HTML error page & accepts real MP4 binary with accurate MIME
    const rejectedHtml = await loadAudioBufferForGrading(
      { _audioMem: new Map() },
      { audioUrl: 'https://cdn.example.test/audio/html-broken.webm', mimeType: 'audio/webm' }
    );
    assert.equal(rejectedHtml.audioBuffer, null, 'HTML 200 response must not be accepted as audio');

    const acceptedR2Mp4 = await loadAudioBufferForGrading(
      { _audioMem: new Map() },
      { audioUrl: 'https://cdn.example.test/audio/safari-clip.m4a', mimeType: 'application/octet-stream' }
    );
    assert.ok(Buffer.isBuffer(acceptedR2Mp4.audioBuffer));
    assert.equal(acceptedR2Mp4.resolvedMime, 'audio/mp4');

    prod = createProductionServer({ port: 0, host: '127.0.0.1', persistFile: stateFile });
    await new Promise(resolve => prod.once('listening', resolve));
    const { port } = prod.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Unauthenticated /api/sync/tts -> 401
    const unauthTts = await originalFetch(`${baseUrl}/api/sync/tts?text=Hello&lang=en`);
    assert.equal(unauthTts.status, 401);

    // 2. Login as student1 and call /api/sync/tts with lang=vi + Vietnamese label prefix -> MUST force en-GB and strip label
    const stuLogin = await originalFetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'student1', password: 'StudentPass123!' })
    });
    assert.equal(stuLogin.status, 200);
    const stuCookie = (stuLogin.headers.get('set-cookie') || '').split(';')[0];

    const ttsResp = await originalFetch(
      `${baseUrl}/api/sync/tts?text=${encodeURIComponent('Part 1 · Câu 1: Are you living in an apartment or a flat?')}&lang=vi`,
      { headers: { Cookie: stuCookie } }
    );
    assert.equal(ttsResp.status, 200);
    assert.equal(ttsResp.headers.get('content-type'), 'audio/mpeg');
    assert.equal(ttsResp.headers.get('x-tts-lang'), 'en-GB');
    assert.equal(ttsResp.headers.get('x-tts-cache'), 'MISS');
    assert.equal(capturedTtsUrls.length, 1);
    assert.match(capturedTtsUrls[0], /tl=en-GB/);
    assert.ok(!/tl=vi/i.test(capturedTtsUrls[0]), 'Server TTS must NEVER request tl=vi');
    assert.ok(!/C%C3%A2u/i.test(capturedTtsUrls[0]), 'Server TTS must strip Vietnamese prefixes');

    // 2b. Repeat request hits SHA-256 LRU cache (ZERO extra upstream fetches) + supports Safari 206 byte-range probe
    const ttsHitResp = await originalFetch(
      `${baseUrl}/api/sync/tts?text=${encodeURIComponent('Are you living in an apartment or a flat?')}&lang=en-GB`,
      { headers: { Cookie: stuCookie } }
    );
    assert.equal(ttsHitResp.status, 200);
    assert.equal(ttsHitResp.headers.get('accept-ranges'), 'bytes');
    assert.equal(ttsHitResp.headers.get('x-tts-cache'), 'HIT');
    assert.equal(capturedTtsUrls.length, 1, 'LRU cache HIT must NOT hit Google TTS again');

    // Safari / iOS WKWebView byte-range probe (Range: bytes=0-1 -> 206 Partial Content + Vary: Range)
    const ttsRangeResp = await originalFetch(
      `${baseUrl}/api/sync/tts?text=${encodeURIComponent('Are you living in an apartment or a flat?')}&lang=en-GB`,
      { headers: { Cookie: stuCookie, Range: 'bytes=0-1' } }
    );
    assert.equal(ttsRangeResp.status, 206);
    assert.equal(ttsRangeResp.headers.get('vary'), 'Range');
    assert.match(ttsRangeResp.headers.get('content-range') || '', /^bytes 0-1\/\d+$/);
    const rangeBytes = Buffer.from(await ttsRangeResp.arrayBuffer());
    assert.equal(rangeBytes.length, 2);

    // 2c. 10 concurrent requests for a brand-new question coalesce into EXACTLY 1 upstream call (anti-429 for 30-student classroom)
    const burstText = 'What kind of accommodation would you like to live in in the future?';
    const burstBefore = capturedTtsUrls.length;
    const burstResponses = await Promise.all(
      Array.from({ length: 10 }, () =>
        originalFetch(`${baseUrl}/api/sync/tts?text=${encodeURIComponent(burstText)}&lang=en-GB`, {
          headers: { Cookie: stuCookie }
        })
      )
    );
    for (const r of burstResponses) {
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('content-type'), 'audio/mpeg');
    }
    assert.equal(
      capturedTtsUrls.length - burstBefore,
      1,
      '10 concurrent classroom requests for the same prompt must coalesce into 1 upstream TTS call'
    );

    // 3. Login as teacher1 and trigger POST /api/sync/grade-speaking when Gemini returns 503
    //    -> MUST return HTTP 503 (ok:false), NEVER HTTP 200 with fake 0.0 / 2.0 fallback scores!
    const teachLogin = await originalFetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'teacher1', password: 'TeacherPass123!' })
    });
    assert.equal(teachLogin.status, 200);
    const teachCookie = (teachLogin.headers.get('set-cookie') || '').split(';')[0];

    const gradeErrResp = await originalFetch(`${baseUrl}/api/sync/grade-speaking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teachCookie },
      body: JSON.stringify({
        testTitle: 'IELTS MOCK TEST T7.26',
        partMode: 'full',
        recordings: [
          {
            questionId: 'q1',
            part: 1,
            prompt: 'Are you living in an apartment or a flat?',
            durationSec: 21,
            inlineAudioBase64: fakeWebm.toString('base64'),
            mimeType: 'audio/webm'
          }
        ]
      })
    });
    assert.ok([502, 503].includes(gradeErrResp.status), `Expected 502/503 on AI outage, got ${gradeErrResp.status}`);
    const gradeErrBody = await gradeErrResp.json();
    assert.equal(gradeErrBody.ok, false);
    assert.match(String(gradeErrBody.error || ''), /AI Chấm Lại Từ Ghi Âm/i);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;
    if (prevDisableTg === undefined) delete process.env.DISABLE_BOOT_TELEGRAM;
    else process.env.DISABLE_BOOT_TELEGRAM = prevDisableTg;
    if (prod) await new Promise(resolve => prod.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('PART 2 — Reproduces IELTS MOCK TEST T7.26 (23 questions: 10 valid English + 8 Vietnamese + 5 silent): NO 2.0 collapse and clear 0.0 reasons', () => {
  // Check prompt distinguishes silence vs Vietnamese speech explicitly
  const promptText = buildSpeakingExaminerPrompt({
    testTitle: 'IELTS MOCK TEST T7.26',
    partMode: 'full',
    recordings: [
      {
        questionId: 'q1',
        part: 1,
        prompt: 'Are you living in an apartment or a flat?',
        durationSec: 21,
        hasAudioBinary: true
      }
    ]
  });
  assert.match(promptText, /speechStatus/i);
  assert.match(promptText, /non_english/i);
  assert.match(promptText, /no_speech/i);
  assert.match(promptText, new RegExp(SPEAKING_NO_SPEECH_REASON.replace(/[()]/g, '\\$&')));
  assert.match(promptText, new RegExp(SPEAKING_NON_ENGLISH_REASON.replace(/[/]/g, '\\/')));

  const validIndices = new Set([1, 5, 6, 7, 9, 10, 11, 12, 15, 16]); // Exact 10 non-zero questions from screenshot 1
  const vietnameseIndices = new Set([2, 3, 4, 8, 13, 14, 17, 18]); // 8 Vietnamese answers (including Q2 0:08 from screenshot 2)
  // Remaining 5 (19..23) are silent / legacy "Chưa có giọng nói rõ ràng"

  const recordings = [];
  const parsedQuestionEvaluations = [];

  for (let i = 1; i <= 23; i += 1) {
    const qid = `sp_q_${i}`;
    const part = i <= 11 ? 1 : i === 12 ? 2 : 3;
    recordings.push({
      questionId: qid,
      part,
      prompt: i === 1 ? 'Are you living in an apartment or a flat?' : i === 2 ? 'What do you like most about this place?' : `Speaking question ${i}`,
      durationSec: validIndices.has(i) ? 21 : vietnameseIndices.has(i) ? 8 : 6,
      hasAudioBinary: true
    });

    if (validIndices.has(i)) {
      parsedQuestionEvaluations.push({
        questionId: qid,
        speechStatus: 'valid_english',
        transcript:
          'Currently I am living in a small apartment with my family near the city center and I really enjoy how convenient it is because we can easily walk to local markets and cafes on weekends.',
        isInvalidSpeech: false,
        isOffTopic: false,
        band: 6.0,
        criteria: { fc: 6, lr: 6, gra: 5, pr: 6 },
        feedback: 'Trả lời rõ ràng, có lý do và ví dụ cụ thể.'
      });
    } else if (vietnameseIndices.has(i)) {
      parsedQuestionEvaluations.push({
        questionId: qid,
        speechStatus: 'non_english',
        transcript: 'Em không nghe rõ câu hỏi cô ơi, giọng đọc bị tiếng Việt khó nghe quá.',
        isInvalidSpeech: true,
        isOffTopic: false,
        band: 0,
        criteria: { fc: 0, lr: 0, gra: 0, pr: 0 },
        feedback: SPEAKING_NON_ENGLISH_REASON
      });
    } else {
      // Simulate legacy Gemini phrasing "Chưa có giọng nói rõ ràng" on silent clips
      parsedQuestionEvaluations.push({
        questionId: qid,
        transcript: 'Chưa có giọng nói rõ ràng',
        isInvalidSpeech: true,
        isOffTopic: false,
        band: 0,
        criteria: { fc: 0, lr: 0, gra: 0, pr: 0 },
        feedback: 'Chưa có giọng nói rõ ràng'
      });
    }
  }

  // Even if LLM mistakenly returned low global criteria = 2 due to the 13 invalid questions,
  // normalizeSpeakingEvaluation MUST preserve the 10 valid English questions in 4.0-8.0 and compute honest global criteria!
  const result = normalizeSpeakingEvaluation({
    recordings,
    usedModel: 'gemini-2.5-flash',
    gradedMode: 'gemini_audio',
    parsed: {
      overallBand: 2.0,
      criteria: { fc: 2, lr: 2, gra: 2, pr: 2 },
      overallFeedback: 'Tổng hợp kết quả chấm 23 câu Speaking.',
      questionEvaluations: parsedQuestionEvaluations
    }
  });

  // 1. Verify ALL 10 valid English questions were NOT crushed to 2.0!
  for (const idx of validIndices) {
    const q = result.questionEvaluations[idx - 1];
    assert.equal(q.speechStatus, 'valid_english', `Q${idx} should be valid_english`);
    assert.ok(q.band >= 5.5 && q.band <= 8.0, `Q${idx} band must stay authentic (expected 5.5-8.0), got ${q.band}`);
    assert.deepEqual(q.criteria, { fc: 6, lr: 6, gra: 5, pr: 6 }, `Q${idx} criteria must not collapse to 2/2/2/2`);
  }

  // 2. Verify ALL 8 Vietnamese questions score 0.0 with explicit Vietnamese reason (NOT "chưa có giọng nói rõ ràng")
  for (const idx of vietnameseIndices) {
    const q = result.questionEvaluations[idx - 1];
    assert.equal(q.speechStatus, 'non_english', `Q${idx} must be non_english`);
    assert.equal(q.band, 0);
    assert.deepEqual(q.criteria, { fc: 0, lr: 0, gra: 0, pr: 0 });
    assert.ok(q.feedback.includes(SPEAKING_NON_ENGLISH_REASON), `Q${idx} feedback must state Vietnamese reason, got: ${q.feedback}`);
    assert.ok(!/chưa có giọng nói rõ ràng/i.test(q.feedback));
    assert.match(q.transcript, /Em không nghe rõ/);
  }

  // 3. Verify ALL 5 silent / "Chưa có giọng nói rõ ràng" questions score 0.0 with explicit silence/micro reason
  for (let idx = 19; idx <= 23; idx += 1) {
    const q = result.questionEvaluations[idx - 1];
    assert.equal(q.speechStatus, 'no_speech', `Q${idx} must be no_speech`);
    assert.equal(q.band, 0);
    assert.deepEqual(q.criteria, { fc: 0, lr: 0, gra: 0, pr: 0 });
    assert.ok(q.feedback.includes(SPEAKING_NO_SPEECH_REASON), `Q${idx} feedback must state silence/micro reason, got: ${q.feedback}`);
    assert.ok(!/chưa có giọng nói rõ ràng/i.test(q.transcript));
  }

  // 4. Verify Global Speaking Tổng & 4 whole-integer criteria:
  //    - 10/23 valid English questions = 43.5% (< 50%) -> individual 10 questions stay Band 6.0 (FC=6, LR=6, GRA=5, PR=6),
  //      validEnglishSummary.avgBand = 6.0 for teacher reference, AND Speaking Tổng is fairly capped at 5.0 (NEVER 2.0, NEVER 7.0!).
  assert.equal(result.validEnglishSummary?.validCount, 10);
  assert.equal(result.validEnglishSummary?.totalCount, 23);
  assert.equal(result.validEnglishSummary?.avgBand, 6.0);
  assert.deepEqual(result.validEnglishSummary?.avgCriteria, { fc: 6, lr: 6, gra: 5, pr: 6 });
  assert.equal(result.validEnglishSummary?.completenessCapApplied, true);
  assert.deepEqual(result.criteria, { fc: 5, lr: 5, gra: 5, pr: 5 });
  assert.equal(result.overallBand, 5.0);
  assert.match(result.overallFeedback, /10\/23 câu trả lời tiếng Anh hợp lệ/);
  assert.match(result.overallFeedback, /Band 6\.0/);
  assert.match(result.overallFeedback, /8 câu phát hiện tiếng Việt/);
  assert.match(result.overallFeedback, /5 câu không thu được giọng nói/);

  // 4b. Anti-gaming check: ONLY 2/23 Part 1 questions answered at Band 7.0 (< 15%) + 21 blank/Vietnamese
  //     -> Q1 & Q2 keep authentic Band 7.0 individually, validEnglishSummary.avgBand = 7.0,
  //        BUT global Speaking Tổng MUST be capped <= 3.0 so students cannot game Band 6.5-7.0 by skipping 21 questions!
  const gamingRecs = [];
  const gamingEvals = [];
  for (let i = 1; i <= 23; i += 1) {
    const qid = `gm_q_${i}`;
    gamingRecs.push({
      questionId: qid,
      part: i <= 11 ? 1 : i === 12 ? 2 : 3,
      prompt: `Question ${i}`,
      durationSec: i <= 2 ? 24 : 5,
      hasAudioBinary: true
    });
    if (i <= 2) {
      gamingEvals.push({
        questionId: qid,
        speechStatus: 'valid_english',
        transcript:
          'I genuinely enjoy living in my neighborhood because it combines peaceful tree-lined streets with convenient public transport links, allowing me to commute effortlessly to university every single morning.',
        band: 7.0,
        criteria: { fc: 7, lr: 7, gra: 7, pr: 7 }
      });
    } else {
      gamingEvals.push({
        questionId: qid,
        speechStatus: 'no_speech',
        transcript: '(Không thu được giọng nói — kiểm tra lại micro)',
        band: 0,
        criteria: { fc: 0, lr: 0, gra: 0, pr: 0 }
      });
    }
  }
  const gamingRes = normalizeSpeakingEvaluation({
    recordings: gamingRecs,
    usedModel: 'gemini-2.5-flash',
    gradedMode: 'gemini_audio',
    parsed: {
      overallBand: 7.0,
      criteria: { fc: 7, lr: 7, gra: 7, pr: 7 },
      questionEvaluations: gamingEvals
    }
  });
  assert.equal(gamingRes.questionEvaluations[0].band, 7.0, 'Answered Q1 keeps authentic Band 7.0');
  assert.equal(gamingRes.questionEvaluations[1].band, 7.0, 'Answered Q2 keeps authentic Band 7.0');
  assert.equal(gamingRes.validEnglishSummary?.avgBand, 7.0);
  assert.ok(gamingRes.overallBand <= 3.0, `2/23 answered must NOT receive Band 6.5-7.0 overall; got ${gamingRes.overallBand}`);
  assert.equal(gamingRes.overallBand, 3.0);
  assert.match(gamingRes.overallFeedback, /Band 7\.0/);
  assert.match(gamingRes.overallFeedback, /giới hạn công bằng tối đa Band 3\.0/);

  // 4c. 5/23 answered at Band 6.5 (21.7%, < 30%) -> Speaking Tổng capped at 4.0 while 5 answered Qs keep Band 6.5
  const partial22Recs = gamingRecs.map((r, idx) => ({ ...r, durationSec: idx < 5 ? 22 : 4 }));
  const partial22Evals = gamingEvals.map((ev, idx) =>
    idx < 5
      ? {
          ...gamingEvals[0],
          questionId: ev.questionId,
          band: 6.5,
          criteria: { fc: 7, lr: 6, gra: 6, pr: 7 }
        }
      : ev
  );
  const partial22Res = normalizeSpeakingEvaluation({
    recordings: partial22Recs,
    usedModel: 'gemini-2.5-flash',
    gradedMode: 'gemini_audio',
    parsed: {
      overallBand: 6.5,
      criteria: { fc: 7, lr: 6, gra: 6, pr: 7 },
      questionEvaluations: partial22Evals
    }
  });
  assert.equal(partial22Res.questionEvaluations[0].band, 6.5);
  assert.equal(partial22Res.validEnglishSummary?.avgBand, 6.5);
  assert.equal(partial22Res.overallBand, 4.0);

  // 4d. 14/23 answered at Band 6.5 (60.9%, >= 50%) -> ZERO completeness cap, Speaking Tổng = 6.5!
  const majorityRecs = gamingRecs.map((r, idx) => ({ ...r, durationSec: idx < 14 ? 22 : 4 }));
  const majorityEvals = gamingEvals.map((ev, idx) =>
    idx < 14
      ? {
          ...gamingEvals[0],
          questionId: ev.questionId,
          band: 6.5,
          criteria: { fc: 7, lr: 6, gra: 6, pr: 7 }
        }
      : ev
  );
  const majorityRes = normalizeSpeakingEvaluation({
    recordings: majorityRecs,
    usedModel: 'gemini-2.5-flash',
    gradedMode: 'gemini_audio',
    parsed: {
      overallBand: 6.5,
      criteria: { fc: 7, lr: 6, gra: 6, pr: 7 },
      questionEvaluations: majorityEvals
    }
  });
  assert.equal(majorityRes.validEnglishSummary?.completenessCapApplied, false);
  assert.equal(majorityRes.overallBand, 6.5);

  // 5. Verify all-Vietnamese submission -> 0.0 with explicit Vietnamese reason
  const allVi = normalizeSpeakingEvaluation({
    recordings: [{ questionId: 'q1', part: 1, durationSec: 12, hasAudioBinary: true }],
    parsed: {
      overallBand: 0,
      criteria: { fc: 0, lr: 0, gra: 0, pr: 0 },
      questionEvaluations: [
        {
          questionId: 'q1',
          transcript: 'Em không hiểu câu hỏi này là gì hết á cô ơi',
          band: 0,
          criteria: { fc: 0, lr: 0, gra: 0, pr: 0 }
        }
      ]
    }
  });
  assert.equal(allVi.overallBand, 0);
  assert.equal(allVi.questionEvaluations[0].speechStatus, 'non_english');
  assert.ok(allVi.questionEvaluations[0].feedback.includes(SPEAKING_NON_ENGLISH_REASON));
  assert.ok(allVi.overallFeedback.includes(SPEAKING_NON_ENGLISH_REASON));
});
