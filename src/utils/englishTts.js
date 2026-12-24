// Strictly English-only TTS engine for IELTS Speaking & Vocabulary audio.
// Priority 1: Server MP3 TTS (/api/sync/tts, locked to English, single seamless MP3 up to 1000 chars).
// Priority 2: Browser window.speechSynthesis ONLY when a verified en-(GB|US|AU|CA|NZ) voice exists.
// NEVER falls back to OS default / vi-VN voices.
// Uses a single persistent pre-unlocked HTMLAudioElement so iOS/macOS Safari & Mobile Chrome
// never lose autoplay activation between questions or after MediaRecorder stops.

const VIETNAMESE_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const STRICT_ENGLISH_VOICE_LANG_RE = /^en[-_](GB|US|AU|CA|NZ)(?:[-_]|$)/i;
const FORBIDDEN_VIETNAMESE_VOICE_NAME_RE = /vietnam|tiếng việt|microsoft\s+an\b|\bvi[-_]vn\b/i;

const VIETNAMESE_LABEL_PREFIX_RE =
  /^(?:(?:part\s*[123]|p[123]|phần\s*[123])\s*[·•\-–—:|/]\s*)?(?:câu(?:\s+hỏi)?\s*\d*(?:\s*\/\s*\d+)?|phần\s*\d+|chủ\s*đề|lời\s*dẫn(?:\s*giám\s*khảo)?|gợi\s*ý(?:\s*ôn\s*tập)?|đáp\s*án\s*mẫu|bài\s*mẫu|hướng\s*dẫn|trả\s*lời)\s*[:\-–—·•]?\s*/i;

const ALLOWED_ENGLISH_LOCALES = {
  'en-gb': 'en-GB',
  'en-us': 'en-US',
  'en-au': 'en-AU',
  'en-ca': 'en-CA',
  'en-nz': 'en-NZ',
  en: 'en-GB'
};

// Tiny valid 44-byte silent PCM WAV data URI used to unlock Safari/iOS Audio on user gesture
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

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
 * Transliterates accented Latin/Vietnamese characters to clean ASCII equivalents
 * (e.g. "Hà Nội" -> "Ha Noi", "phở" -> "pho", "café" -> "cafe", "Tết" -> "Tet")
 * so genuine English questions mentioning Vietnamese places/food or French loanwords
 * are NEVER wiped out to empty string!
 */
export function transliterateDiacriticsToAscii(text = '') {
  return String(text || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

function countEnglishAndDiacriticWords(segment = '') {
  const words = String(segment || '').trim().split(/\s+/).filter(Boolean);
  let viWords = 0;
  let asciiEnglishWords = 0;
  for (const w of words) {
    if (containsVietnameseDiacritics(w)) {
      viWords += 1;
    } else if (/^[A-Za-z][A-Za-z'-]{1,}$/.test(w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ''))) {
      asciiEnglishWords += 1;
    }
  }
  return { total: words.length, viWords, asciiEnglishWords };
}

/**
 * Cleans Speaking prompt / model answer text before sending to English TTS:
 * - Removes markdown emphasis and bullet markers
 * - Strips Vietnamese labels/prefixes ("Part 1 · Câu 1:", "Câu hỏi:", "Chủ đề:", etc.)
 * - Strips parenthetical Vietnamese notes (e.g. "(Nghe trực tiếp Audio)", "(Gợi ý: ...)")
 * - Strips inline Vietnamese translation suffixes ("Do you like music? - Bạn có thích âm nhạc không?")
 * - Drops standalone Vietnamese-only instruction lines
 * - Preserves English questions that embed Vietnamese proper nouns / loanwords ("Hà Nội", "phở", "Tết", "café")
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
      line = line.replace(/\(([^()]{1,220})\)/g, (full, inner) =>
        containsVietnameseDiacritics(inner) ? ' ' : full
      );
      line = line.replace(/\[([^[\]]{1,220})\]/g, (full, inner) =>
        containsVietnameseDiacritics(inner) ? ' ' : full
      );

      line = line.replace(/\s+/g, ' ').trim();
      if (!line) return '';

      if (containsVietnameseDiacritics(line)) {
        // Handle inline English + separator + Vietnamese translation:
        // e.g. "What do you like most about this place? - Bạn thích điều gì nhất ở nơi này?"
        const sepMatch = line.match(/^(.+?[?!.]|\S.+?)\s+(?:[-–—/|]|=>|->)\s+(.+)$/);
        if (sepMatch) {
          const leftStats = countEnglishAndDiacriticWords(sepMatch[1]);
          const rightStats = countEnglishAndDiacriticWords(sepMatch[2]);
          if (leftStats.asciiEnglishWords >= 2 && rightStats.viWords >= 2 && rightStats.asciiEnglishWords <= 2) {
            line = sepMatch[1].trim();
          } else if (rightStats.asciiEnglishWords >= 2 && leftStats.viWords >= 1 && leftStats.asciiEnglishWords <= 1) {
            line = sepMatch[2].trim();
          }
        }
      }

      if (containsVietnameseDiacritics(line)) {
        const stats = countEnglishAndDiacriticWords(line);
        // Drop standalone Vietnamese instruction/translation lines (predominantly Vietnamese, lacking real English)
        if (stats.asciiEnglishWords < 2 || (stats.viWords >= 3 && stats.viWords >= stats.asciiEnglishWords)) {
          return '';
        }
        // Genuine English sentence containing Vietnamese proper nouns or accented loanwords
        // (e.g. "Do you enjoy visiting Hà Nội or Đà Nẵng?", "at a café with your fiancé")
        // -> transliterate diacritics cleanly to ASCII instead of deleting the question!
        line = transliterateDiacriticsToAscii(line);
      }

      return line.replace(/\s+/g, ' ').trim();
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
let sharedAudioEl = null;
let activeAudioEl = null;
let activeWatchdogTimer = null;
let activeRetryTimer = null;

function clearActiveTimers() {
  if (activeWatchdogTimer) {
    clearTimeout(activeWatchdogTimer);
    activeWatchdogTimer = null;
  }
  if (activeRetryTimer) {
    clearTimeout(activeRetryTimer);
    activeRetryTimer = null;
  }
}

function detachAndPauseAudio(audio) {
  if (!audio) return;
  try {
    audio.onended = null;
    audio.onerror = null;
    audio.onplaying = null;
    audio.onloadedmetadata = null;
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // ignore
  }
}

function stopActiveAudioEl() {
  if (!activeAudioEl) return;
  detachAndPauseAudio(activeAudioEl);
  activeAudioEl = null;
}

/**
 * Unlocks a single persistent HTMLAudioElement synchronously inside a user tap/click handler
 * (e.g. "Bắt đầu phần Speaking", "Dừng Ghi Âm", "Nghe lại") so iOS/macOS Safari, Facebook/Zalo
 * WebView, and Mobile Chrome allow subsequent programmatic auto-advance playback without NotAllowedError.
 */
export function unlockEnglishTtsAudio(AudioCtor = typeof Audio !== 'undefined' ? Audio : null) {
  if (typeof AudioCtor !== 'function') return;
  try {
    if (!sharedAudioEl) {
      sharedAudioEl = new AudioCtor();
      sharedAudioEl.preload = 'auto';
      sharedAudioEl.playsInline = true;
    }
    // Only prime with silent WAV when not currently speaking an active prompt
    if (activeAudioEl === sharedAudioEl && !sharedAudioEl.paused) return;
    const unlockSeq = activeTtsSeq;
    sharedAudioEl.muted = true;
    sharedAudioEl.src = SILENT_WAV_DATA_URI;
    const p = sharedAudioEl.play?.();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (unlockSeq === activeTtsSeq && activeAudioEl !== sharedAudioEl) {
          try {
            sharedAudioEl.pause();
            sharedAudioEl.currentTime = 0;
          } catch {
            // ignore
          }
          sharedAudioEl.muted = false;
        }
      }).catch(() => {
        if (unlockSeq === activeTtsSeq && activeAudioEl !== sharedAudioEl) {
          sharedAudioEl.muted = false;
        }
      });
    } else {
      sharedAudioEl.muted = false;
    }
  } catch {
    // ignore
  }
}

export function stopEnglishTts(synth = typeof window !== 'undefined' ? window.speechSynthesis : null) {
  activeTtsSeq += 1;
  clearActiveTimers();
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
 * 1. Priority 1: Server MP3 TTS (/api/sync/tts, single seamless MP3 up to 1000 chars on a persistent
 *    pre-unlocked Audio element, with 1 automatic retry on transient network/decode errors).
 * 2. Priority 2: Browser window.speechSynthesis ONLY if a verified en-(GB|US|AU|CA|NZ) voice exists.
 * 3. NEVER calls speechSynthesis.speak() without a verified English voice (blocks vi-VN / Microsoft An).
 * 4. On total failure or Safari autoplay block, invokes onFail({ reason }) so the caller can immediately
 *    reveal the English prompt text + "Nghe lại" button and unlock the mic.
 */
export function speakEnglishAudio({
  text = '',
  lang = 'en-GB',
  rate = 0.96,
  preferServerTts = true,
  voiceWaitTimeoutMs = 800,
  onStart = null,
  onDuration = null,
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
  // Server /api/sync/tts concatenates up to 10 Google MP3 chunks (~1600 chars) into ONE seamless CBR MP3!
  // Sending <= 1000 chars per request guarantees every Part 1 / Part 2 / Part 3 prompt plays as ONE continuous
  // audio file on ONE persistent Audio element (zero mid-question transitions & zero chunk-2 Safari blocks!).
  const serverChunks = splitTextForTtsChunks(cleanText, 1000);
  const browserChunks = splitTextForTtsChunks(cleanText, 170);
  if (!serverChunks.length) {
    Promise.resolve().then(() => {
      if (!isStale()) onFail?.({ reason: 'empty_text' });
    });
    return { seq, cancel: () => stopEnglishTts(synthObj) };
  }

  let notifiedStart = false;
  const emitStart = (source, durationSec = 0) => {
    if (isStale()) return;
    if (durationSec > 0 && Number.isFinite(durationSec)) {
      onDuration?.(durationSec);
    }
    if (notifiedStart) return;
    notifiedStart = true;
    onStart?.({ source, lang: safeLang, durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0 });
  };

  const runBrowserEnglishFallback = async (remainingText = cleanText, serverReason = 'server_tts_failed') => {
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

    const fallbackChunks = remainingText === cleanText ? browserChunks : splitTextForTtsChunks(remainingText, 170);
    const speakChunkAt = idx => {
      if (isStale()) return;
      if (idx >= fallbackChunks.length) {
        clearActiveTimers();
        onEnd?.({ source: 'browser_english_voice', voiceName: englishVoice.name, lang: englishVoice.lang });
        return;
      }

      try {
        const utter = new UtteranceCtor(fallbackChunks[idx]);
        utter.voice = englishVoice;
        utter.lang = englishVoice.lang;
        utter.rate = Math.min(1.3, Math.max(0.65, Number(rate) || 0.96));
        utter.volume = 1;

        let chunkStarted = false;
        let chunkFinished = false;

        const finishChunk = () => {
          if (chunkFinished || isStale()) return;
          chunkFinished = true;
          clearActiveTimers();
          speakChunkAt(idx + 1);
        };

        utter.onstart = () => {
          if (isStale()) return;
          chunkStarted = true;
          clearActiveTimers();
          emitStart('browser_english_voice');
        };
        utter.onend = finishChunk;
        utter.onerror = ev => {
          if (chunkFinished || isStale()) return;
          chunkFinished = true;
          clearActiveTimers();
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

        // If browser speech silently fails to start within 1600ms, abort and trigger onFail
        clearActiveTimers();
        activeWatchdogTimer = setTimeout(() => {
          if (!chunkStarted && !chunkFinished && !isStale()) {
            try {
              synthObj.cancel?.();
            } catch {
              // ignore
            }
            onFail?.({ reason: 'speech_start_timeout', serverReason });
          }
        }, 1600);
      } catch {
        clearActiveTimers();
        if (!isStale()) onFail?.({ reason: 'speech_exception', serverReason });
      }
    };

    speakChunkAt(0);
  };

  const runServerTts = () => {
    if (!preferServerTts || typeof AudioCtor !== 'function') {
      runBrowserEnglishFallback(cleanText, 'audio_unavailable');
      return;
    }

    const usePersistentSharedEl = typeof Audio !== 'undefined' && AudioCtor === Audio;

    const playChunkAt = (idx, attempt = 0) => {
      if (isStale()) return;
      if (idx >= serverChunks.length) {
        clearActiveTimers();
        stopActiveAudioEl();
        onEnd?.({ source: 'server_tts', lang: safeLang });
        return;
      }

      const retryParam = attempt > 0 ? `&r=${attempt}` : '';
      const url = `/api/sync/tts?text=${encodeURIComponent(serverChunks[idx])}&lang=${encodeURIComponent(safeLang)}${retryParam}`;
      let settled = false;
      let startedThisChunk = false;

      const handleChunkFailure = reason => {
        if (settled || isStale()) return;
        settled = true;
        clearActiveTimers();
        stopActiveAudioEl();

        // On iPhone/Safari autoplay block (NotAllowedError), browser speechSynthesis is ALSO blocked
        // without a fresh user gesture — fail immediately so the UI reveals the English prompt + "Nghe lại"
        // button and unlocks the microphone without stalling!
        if (reason === 'autoplay_blocked') {
          onFail?.({ reason: 'autoplay_blocked', source: 'server_tts' });
          return;
        }

        // Transient network / decode hiccup -> automatically retry server TTS once after 350ms
        // before falling back to strict browser English voice or revealing prompt text!
        if (attempt < 1 && reason !== 'server_tts_exception') {
          activeRetryTimer = setTimeout(() => {
            if (!isStale()) playChunkAt(idx, attempt + 1);
          }, 350);
          return;
        }

        const remaining = serverChunks.slice(idx).join(' ');
        runBrowserEnglishFallback(remaining, reason);
      };

      try {
        stopActiveAudioEl();
        let audio;
        if (usePersistentSharedEl) {
          if (!sharedAudioEl) {
            sharedAudioEl = new AudioCtor();
            sharedAudioEl.preload = 'auto';
            sharedAudioEl.playsInline = true;
          }
          audio = sharedAudioEl;
          detachAndPauseAudio(audio);
          audio.muted = false;
          audio.src = url;
        } else {
          audio = new AudioCtor(url);
        }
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
        } else {
          try {
            audio.playbackRate = 1.0;
          } catch {
            // ignore
          }
        }

        audio.onloadedmetadata = () => {
          if (isStale()) return;
          const dur = Number(audio.duration);
          if (Number.isFinite(dur) && dur > 0) {
            onDuration?.(dur);
          }
        };
        audio.onplaying = () => {
          if (isStale()) return;
          startedThisChunk = true;
          clearActiveTimers();
          const dur = Number(audio.duration);
          emitStart('server_tts', Number.isFinite(dur) && dur > 0 ? dur : 0);
        };
        audio.onended = () => {
          if (settled || isStale()) return;
          settled = true;
          clearActiveTimers();
          playChunkAt(idx + 1, 0);
        };
        audio.onerror = () => handleChunkFailure('server_tts_audio_error');

        // Timeout guard if server TTS stalls before starting playback (10s allows slow cellular/Wi-Fi)
        clearActiveTimers();
        activeWatchdogTimer = setTimeout(() => {
          if (!startedThisChunk && !settled && !isStale()) {
            handleChunkFailure('server_tts_timeout');
          }
        }, 10000);

        const playPromise = audio.play?.();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (isStale()) return;
              startedThisChunk = true;
              clearActiveTimers();
              const dur = Number(audio.duration);
              emitStart('server_tts', Number.isFinite(dur) && dur > 0 ? dur : 0);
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

    playChunkAt(0, 0);
  };

  runServerTts();
  return { seq, cancel: () => stopEnglishTts(synthObj) };
}
