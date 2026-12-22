// Strictly English-only TTS engine for IELTS Speaking & Vocabulary audio.
// Priority 1: Server MP3 TTS (/api/sync/tts, locked to English).
// Priority 2: Browser window.speechSynthesis ONLY when a verified en-(GB|US|AU|CA|NZ) voice exists.
// NEVER falls back to OS default / vi-VN voices.

const VIETNAMESE_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const STRICT_ENGLISH_VOICE_LANG_RE = /^en[-_](GB|US|AU|CA|NZ)(?:[-_]|$)/i;
const FORBIDDEN_VIETNAMESE_VOICE_NAME_RE = /vietnam|tiếng việt|microsoft\s+an\b|\bvi[-_]vn\b/i;

const VIETNAMESE_LABEL_PREFIX_RE =
  /^(?:(?:part\s*[123]|p[123])\s*[·•\-–—:|/]\s*)?(?:câu(?:\s+hỏi)?\s*\d*(?:\s*\/\s*\d+)?|chủ\s*đề|lời\s*dẫn(?:\s*giám\s*khảo)?|gợi\s*ý(?:\s*ôn\s*tập)?|đáp\s*án\s*mẫu|bài\s*mẫu|hướng\s*dẫn)\s*[:\-–—·•]?\s*/i;

const ALLOWED_ENGLISH_LOCALES = {
  'en-gb': 'en-GB',
  'en-us': 'en-US',
  'en-au': 'en-AU',
  'en-ca': 'en-CA',
  'en-nz': 'en-NZ',
  en: 'en-GB'
};

export function normalizeEnglishTtsLang(rawLang = 'en-GB') {
  const normalized = String(rawLang || '')
    .trim()
    .replace(/_/g, '-')
    .toLowerCase();
  if (ALLOWED_ENGLISH_LOCALES[normalized]) {
    return ALLOWED_ENGLISH_LOCALES[normalized];
  }
  const shortLocale = normalized.slice(0, 5);
  if (ALLOWED_ENGLISH_LOCALES[shortLocale]) {
    return ALLOWED_ENGLISH_LOCALES[shortLocale];
  }
  return 'en-GB';
}

export function containsVietnameseDiacritics(text = '') {
  return VIETNAMESE_DIACRITIC_RE.test(String(text || ''));
}

/**
 * Cleans Speaking prompt / model answer text before sending to English TTS:
 * - Removes markdown emphasis and bullet markers
 * - Strips Vietnamese labels/prefixes ("Part 1 · Câu 1:", "Câu hỏi:", "Chủ đề:", etc.)
 * - Strips parenthetical Vietnamese notes (e.g. "(Nghe trực tiếp Audio)", "(Gợi ý: ...)")
 * - Drops standalone Vietnamese-only instruction lines
 */
export function sanitizeEnglishTtsText(rawText = '') {
  const input = String(rawText || '');
  if (!input.trim()) return '';

  const lines = input
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(rawLine => {
      let line = rawLine
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^\s*[•▪▸‣*\-–—]+\s+/, '')
        .trim();

      // Strip repeated Vietnamese labels/prefixes at start of line
      let prev = '';
      while (line && line !== prev) {
        prev = line;
        line = line.replace(VIETNAMESE_LABEL_PREFIX_RE, '').trim();
      }

      // Strip parenthetical / bracketed Vietnamese notes while preserving English parentheticals
      line = line.replace(/\(([^()]{1,160})\)/g, (full, inner) =>
        containsVietnameseDiacritics(inner) ? ' ' : full
      );
      line = line.replace(/\[([^[\]]{1,160})\]/g, (full, inner) =>
        containsVietnameseDiacritics(inner) ? ' ' : full
      );

      line = line.replace(/\s+/g, ' ').trim();
      if (!line) return '';

      // Drop standalone Vietnamese instruction lines (contains Vietnamese diacritics and lacks real English words)
      if (containsVietnameseDiacritics(line)) {
        const words = line.split(/\s+/).filter(Boolean);
        const viWords = words.filter(w => containsVietnameseDiacritics(w)).length;
        const asciiEnglishWords = words.filter(
          w => /^[A-Za-z][A-Za-z'-]{1,}$/.test(w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ''))
        ).length;
        if (viWords >= 2 || (viWords >= 1 && asciiEnglishWords < 3)) {
          return '';
        }
        // Mixed line where a single Vietnamese token leaked in: strip Vietnamese words
        line = words.filter(w => !containsVietnameseDiacritics(w)).join(' ').trim();
      }

      return line;
    })
    .filter(Boolean);

  return lines.join('. ').replace(/\.\s*\./g, '.').replace(/\s+/g, ' ').trim();
}

/**
 * Splits English text into clean <= maxLen chunks at sentence/clause/word boundaries
 * so /api/sync/tts and Web Speech play long prompts & model answers without truncation.
 */
export function splitTextForTtsChunks(text = '', maxLen = 170) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const limit = Math.max(40, Number(maxLen) || 170);
  if (clean.length <= limit) return [clean];

  const sentences = clean.match(/[^.!?]+(?:[.!?]+|$)/g) || [clean];
  const chunks = [];
  let current = '';

  const flushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed) chunks.push(trimmed);
    current = '';
  };

  const pushLongSegment = segment => {
    const seg = segment.trim();
    if (!seg) return;
    if (seg.length <= limit) {
      chunks.push(seg);
      return;
    }
    // Split on comma / semicolon / colon first
    const clauses = seg.split(/(?<=[,;:])\s+/);
    let buf = '';
    for (const clause of clauses) {
      if (!clause) continue;
      if ((buf ? `${buf} ${clause}` : clause).length <= limit) {
        buf = buf ? `${buf} ${clause}` : clause;
        continue;
      }
      if (buf) {
        chunks.push(buf.trim());
        buf = '';
      }
      if (clause.length <= limit) {
        buf = clause;
      } else {
        const words = clause.split(/\s+/);
        for (const word of words) {
          if (!word) continue;
          if ((buf ? `${buf} ${word}` : word).length <= limit) {
            buf = buf ? `${buf} ${word}` : word;
          } else {
            if (buf) chunks.push(buf.trim());
            buf = word.length > limit ? word.slice(0, limit) : word;
          }
        }
      }
    }
    if (buf.trim()) chunks.push(buf.trim());
  };

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= limit) {
      current = candidate;
    } else {
      flushCurrent();
      if (sentence.length <= limit) {
        current = sentence;
      } else {
        pushLongSegment(sentence);
      }
    }
  }
  flushCurrent();
  return chunks;
}

/**
 * Strictly verifies a SpeechSynthesisVoice is a genuine English voice
 * (en-GB / en-US / en-AU / en-CA / en-NZ) and NOT Vietnamese / OS fallback.
 */
export function isStrictEnglishVoice(voice) {
  if (!voice || typeof voice !== 'object') return false;
  const lang = String(voice.lang || '').trim();
  const name = String(voice.name || '').trim();
  const uri = String(voice.voiceURI || '').trim();
  if (!STRICT_ENGLISH_VOICE_LANG_RE.test(lang)) return false;
  if (FORBIDDEN_VIETNAMESE_VOICE_NAME_RE.test(name) || FORBIDDEN_VIETNAMESE_VOICE_NAME_RE.test(uri)) {
    return false;
  }
  return true;
}

export function pickStrictEnglishVoice(voices = [], preferredLocale = 'en-GB') {
  const list = Array.isArray(voices) ? voices : [];
  const englishVoices = list.filter(isStrictEnglishVoice);
  if (!englishVoices.length) return null;

  const pref = normalizeEnglishTtsLang(preferredLocale).toLowerCase();
  const scoreVoice = v => {
    const lang = String(v.lang || '').replace(/_/g, '-').toLowerCase();
    const name = String(v.name || '').toLowerCase();
    let score = 0;
    if (lang === pref || lang.startsWith(`${pref}-`)) score += 65;
    else if (lang.startsWith('en-gb')) score += 52;
    else if (lang.startsWith('en-us')) score += 48;
    else score += 25;

    if (/natural|neural|google|libby|ryan|sonia|daniel|serena|samantha|aria|jenny|guy|karen|moira|tessa/i.test(name)) {
      score += 30;
    }
    if (/microsoft/i.test(name) && !/vietnam|microsoft\s+an\b/i.test(name)) {
      score += 12;
    }
    if (v.localService) score += 6;
    return score;
  };

  return [...englishVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
}

/**
 * Awaits voiceschanged if getVoices() is initially empty, then picks a verified English voice.
 * Returns null if no real English voice is available on the device.
 */
export function waitForStrictEnglishVoice(
  synth = typeof window !== 'undefined' ? window.speechSynthesis : null,
  { preferredLocale = 'en-GB', timeoutMs = 800 } = {}
) {
  if (!synth || typeof synth.getVoices !== 'function') {
    return Promise.resolve(null);
  }
  const initialVoices = synth.getVoices() || [];
  const immediate = pickStrictEnglishVoice(initialVoices, preferredLocale);
  if (immediate) return Promise.resolve(immediate);
  // If browser already loaded voices and NONE are English (e.g. Vietnamese Windows with only Microsoft An),
  // fail immediately without waiting or falling back to OS default.
  if (initialVoices.length > 0) return Promise.resolve(null);

  return new Promise(resolve => {
    let settled = false;
    let timer = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      try {
        synth.removeEventListener?.('voiceschanged', onVoicesChanged);
      } catch {
        // ignore
      }
      const latest = synth.getVoices?.() || [];
      resolve(pickStrictEnglishVoice(latest, preferredLocale));
    };
    const onVoicesChanged = () => {
      const latest = synth.getVoices?.() || [];
      if (latest.length > 0) finish();
    };
    try {
      synth.addEventListener?.('voiceschanged', onVoicesChanged);
    } catch {
      // ignore
    }
    timer = setTimeout(finish, Math.max(100, Number(timeoutMs) || 800));
  });
}

let activeTtsSeq = 0;
let activeAudioEl = null;
let activeWatchdogTimer = null;

function clearActiveWatchdog() {
  if (activeWatchdogTimer) {
    clearTimeout(activeWatchdogTimer);
    activeWatchdogTimer = null;
  }
}

function stopActiveAudioEl() {
  if (!activeAudioEl) return;
  try {
    activeAudioEl.onended = null;
    activeAudioEl.onerror = null;
    activeAudioEl.onplaying = null;
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
  } catch {
    // ignore
  }
  activeAudioEl = null;
}

export function stopEnglishTts(synth = typeof window !== 'undefined' ? window.speechSynthesis : null) {
  activeTtsSeq += 1;
  clearActiveWatchdog();
  stopActiveAudioEl();
  if (synth && typeof synth.cancel === 'function') {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
  }
}

export function buildServerTtsUrl(text, lang = 'en-GB') {
  const safeLang = normalizeEnglishTtsLang(lang);
  const clean = sanitizeEnglishTtsText(text);
  if (!clean) return '';
  return `/api/sync/tts?text=${encodeURIComponent(clean)}&lang=${encodeURIComponent(safeLang)}`;
}

/**
 * Plays English speech strictly in English:
 * 1. Priority 1: Server MP3 TTS (/api/sync/tts, chunked cleanly, locked to English).
 * 2. Priority 2: Browser window.speechSynthesis ONLY if a verified en-(GB|US|AU|CA|NZ) voice exists.
 * 3. NEVER calls speechSynthesis.speak() without a verified English voice (blocks vi-VN / Microsoft An).
 * 4. On total failure, invokes onFail({ reason }) so the caller can reveal English text + Replay button.
 */
export function speakEnglishAudio({
  text = '',
  lang = 'en-GB',
  rate = 0.96,
  preferServerTts = true,
  voiceWaitTimeoutMs = 800,
  onStart = null,
  onEnd = null,
  onFail = null,
  AudioCtor = typeof Audio !== 'undefined' ? Audio : null,
  synthObj = typeof window !== 'undefined' ? window.speechSynthesis : null,
  UtteranceCtor = typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null
} = {}) {
  stopEnglishTts(synthObj);
  const seq = activeTtsSeq;
  const safeLang = normalizeEnglishTtsLang(lang);
  const cleanText = sanitizeEnglishTtsText(text);

  if (!cleanText) {
    Promise.resolve().then(() => {
      if (seq === activeTtsSeq) onFail?.({ reason: 'empty_text' });
    });
    return { seq, cancel: () => stopEnglishTts(synthObj) };
  }

  const isStale = () => seq !== activeTtsSeq;
  const chunks = splitTextForTtsChunks(cleanText, 170);
  if (!chunks.length) {
    Promise.resolve().then(() => {
      if (!isStale()) onFail?.({ reason: 'empty_text' });
    });
    return { seq, cancel: () => stopEnglishTts(synthObj) };
  }

  let notifiedStart = false;
  const emitStart = source => {
    if (notifiedStart || isStale()) return;
    notifiedStart = true;
    onStart?.({ source, lang: safeLang });
  };

  const runBrowserEnglishFallback = async (startChunkIdx = 0, serverReason = 'server_tts_failed') => {
    if (isStale()) return;
    if (!synthObj || typeof synthObj.speak !== 'function' || typeof UtteranceCtor !== 'function') {
      if (!isStale()) onFail?.({ reason: serverReason || 'no_tts_available' });
      return;
    }

    const englishVoice = await waitForStrictEnglishVoice(synthObj, {
      preferredLocale: safeLang,
      timeoutMs: voiceWaitTimeoutMs
    });

    if (isStale()) return;

    // HARD GUARD: NEVER call speechSynthesis.speak() if no genuine English voice exists on device!
    if (!englishVoice || !isStrictEnglishVoice(englishVoice)) {
      onFail?.({ reason: 'no_english_voice', serverReason });
      return;
    }

    const speakChunkAt = idx => {
      if (isStale()) return;
      if (idx >= chunks.length) {
        clearActiveWatchdog();
        onEnd?.({ source: 'browser_english_voice', voiceName: englishVoice.name, lang: englishVoice.lang });
        return;
      }

      try {
        const utter = new UtteranceCtor(chunks[idx]);
        utter.voice = englishVoice;
        utter.lang = englishVoice.lang;
        utter.rate = Math.min(1.3, Math.max(0.65, Number(rate) || 0.96));
        utter.volume = 1;

        let chunkStarted = false;
        let chunkFinished = false;

        const finishChunk = () => {
          if (chunkFinished || isStale()) return;
          chunkFinished = true;
          clearActiveWatchdog();
          speakChunkAt(idx + 1);
        };

        utter.onstart = () => {
          if (isStale()) return;
          chunkStarted = true;
          clearActiveWatchdog();
          emitStart('browser_english_voice');
        };
        utter.onend = finishChunk;
        utter.onerror = ev => {
          if (chunkFinished || isStale()) return;
          chunkFinished = true;
          clearActiveWatchdog();
          const errCode = String(ev?.error || '').toLowerCase();
          if (errCode === 'canceled' || errCode === 'interrupted') return;
          onFail?.({ reason: `speech_error_${errCode || 'unknown'}`, serverReason });
        };

        if (synthObj.paused && typeof synthObj.resume === 'function') {
          try {
            synthObj.resume();
          } catch {
            // ignore
          }
        }
        synthObj.speak(utter);

        // If browser speech silently fails to start within 1400ms, abort and trigger onFail
        clearActiveWatchdog();
        activeWatchdogTimer = setTimeout(() => {
          if (!chunkStarted && !chunkFinished && !isStale()) {
            try {
              synthObj.cancel?.();
            } catch {
              // ignore
            }
            onFail?.({ reason: 'speech_start_timeout', serverReason });
          }
        }, 1400);
      } catch {
        clearActiveWatchdog();
        if (!isStale()) onFail?.({ reason: 'speech_exception', serverReason });
      }
    };

    speakChunkAt(startChunkIdx);
  };

  const runServerTts = () => {
    if (!preferServerTts || typeof AudioCtor !== 'function') {
      runBrowserEnglishFallback(0, 'audio_unavailable');
      return;
    }

    const playChunkAt = idx => {
      if (isStale()) return;
      if (idx >= chunks.length) {
        clearActiveWatchdog();
        stopActiveAudioEl();
        onEnd?.({ source: 'server_tts', lang: safeLang });
        return;
      }

      const url = `/api/sync/tts?text=${encodeURIComponent(chunks[idx])}&lang=${encodeURIComponent(safeLang)}`;
      let settled = false;
      let startedThisChunk = false;

      const handleChunkFailure = reason => {
        if (settled || isStale()) return;
        settled = true;
        clearActiveWatchdog();
        stopActiveAudioEl();
        // On iPhone/Safari autoplay block (NotAllowedError), browser speechSynthesis is ALSO blocked
        // without a fresh user gesture — fail immediately so the UI reveals the English prompt + "Nghe lại"
        // button and unlocks the microphone without stalling!
        if (reason === 'autoplay_blocked') {
          onFail?.({ reason: 'autoplay_blocked', source: 'server_tts' });
          return;
        }
        runBrowserEnglishFallback(idx, reason);
      };

      try {
        stopActiveAudioEl();
        const audio = new AudioCtor(url);
        activeAudioEl = audio;
        audio.preload = 'auto';
        audio.volume = 1;
        // Keep natural playback rate near 1.0 unless caller explicitly requested slow pronunciation (e.g. 0.75)
        const targetRate = Number(rate) || 0.96;
        if (targetRate < 0.88 || targetRate > 1.08) {
          try {
            audio.playbackRate = Math.min(1.25, Math.max(0.7, targetRate));
          } catch {
            // ignore
          }
        }

        audio.onplaying = () => {
          if (isStale()) return;
          startedThisChunk = true;
          clearActiveWatchdog();
          emitStart('server_tts');
        };
        audio.onended = () => {
          if (settled || isStale()) return;
          settled = true;
          clearActiveWatchdog();
          playChunkAt(idx + 1);
        };
        audio.onerror = () => handleChunkFailure('server_tts_audio_error');

        // Timeout guard if server TTS stalls before playing
        clearActiveWatchdog();
        activeWatchdogTimer = setTimeout(() => {
          if (!startedThisChunk && !settled && !isStale()) {
            handleChunkFailure('server_tts_timeout');
          }
        }, 7000);

        const playPromise = audio.play?.();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (isStale()) return;
              startedThisChunk = true;
              clearActiveWatchdog();
              emitStart('server_tts');
            })
            .catch(err => {
              const name = String(err?.name || '');
              if (name === 'AbortError' && isStale()) return;
              handleChunkFailure(name === 'NotAllowedError' ? 'autoplay_blocked' : 'server_tts_play_rejected');
            });
        }
      } catch {
        handleChunkFailure('server_tts_exception');
      }
    };

    playChunkAt(0);
  };

  runServerTts();
  return { seq, cancel: () => stopEnglishTts(synthObj) };
}
