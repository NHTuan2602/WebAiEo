let cachedEnglishVoice = null;
let voicesListenerBound = false;
let activeUtterance = null;
let speakSeq = 0;
let pendingSpeakTimer = null;
let fallbackWatchdogTimer = null;
let ttsAudioEl = null;
let webSpeechFailureCount = 0;
let forceAudioFallback = false;

function pickBestEnglishVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  if (!voices.length) return null;
  const enVoices = voices.filter(v => /^en(?:[-_]|$)/i.test(String(v.lang || '')));
  if (!enVoices.length) return null;
  const scoreVoice = (v) => {
    const lang = String(v.lang || '').toLowerCase();
    const name = String(v.name || '').toLowerCase();
    let score = 0;
    if (lang === 'en-us' || lang === 'en_us') score += 50;
    else if (lang === 'en-gb' || lang === 'en_gb') score += 40;
    else score += 20;
    if (/natural|google|aria|jenny|guy|samantha|alex|microsoft/i.test(name)) score += 25;
    if (v.localService) score += 10;
    return score;
  };
  const sorted = [...enVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  cachedEnglishVoice = sorted[0] || null;
  return cachedEnglishVoice;
}

function ensureVoicesPreloaded() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  pickBestEnglishVoice();
  if (!voicesListenerBound) {
    voicesListenerBound = true;
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        pickBestEnglishVoice();
      });
    } catch {
      // Ignore browsers without addEventListener on speechSynthesis
    }
  }
}

function stopFallbackAudio() {
  if (!ttsAudioEl) return;
  try {
    ttsAudioEl.pause();
    ttsAudioEl.currentTime = 0;
  } catch {
    // Ignore audio stop errors
  }
}

function playServerTtsAudio(text, seq) {
  if (typeof window === 'undefined' || window.__lexiprepMuted) return;
  if (seq !== speakSeq) return;
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  if (!clean) return;
  try {
    if (!ttsAudioEl) {
      ttsAudioEl = new Audio();
      ttsAudioEl.preload = 'auto';
    }
    stopFallbackAudio();
    const url = `/api/sync/tts?text=${encodeURIComponent(clean)}&lang=en`;
    ttsAudioEl.src = url;
    ttsAudioEl.volume = 1;
    const playPromise = ttsAudioEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay restriction before first user gesture — ignore silently
      });
    }
  } catch {
    // Ignore audio playback errors
  }
}

export function stopSpeakingWord() {
  speakSeq += 1;
  if (pendingSpeakTimer) {
    clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (fallbackWatchdogTimer) {
    clearTimeout(fallbackWatchdogTimer);
    fallbackWatchdogTimer = null;
  }
  stopFallbackAudio();
  activeUtterance = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

export function speakWord(word) {
  if (typeof window === 'undefined' || window.__lexiprepMuted) return;
  const cleanText = String(word || '').replace(/\s+/g, ' ').trim();
  if (!cleanText) return;

  const seq = ++speakSeq;
  if (pendingSpeakTimer) {
    clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (fallbackWatchdogTimer) {
    clearTimeout(fallbackWatchdogTimer);
    fallbackWatchdogTimer = null;
  }
  stopFallbackAudio();

  const hasWebSpeech = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  if (!hasWebSpeech || forceAudioFallback) {
    playServerTtsAudio(cleanText, seq);
    return;
  }

  ensureVoicesPreloaded();
  const synth = window.speechSynthesis;
  const voicesLoaded = (synth.getVoices?.() || []).length > 0;
  const voice = cachedEnglishVoice || pickBestEnglishVoice();

  // If browser finished loading voices and has ZERO English voices, use server MP3 TTS immediately
  if (voicesLoaded && !voice) {
    forceAudioFallback = true;
    playServerTtsAudio(cleanText, seq);
    return;
  }

  const triggerFallback = (hardFailure = false) => {
    if (seq !== speakSeq) return;
    if (fallbackWatchdogTimer) {
      clearTimeout(fallbackWatchdogTimer);
      fallbackWatchdogTimer = null;
    }
    webSpeechFailureCount += 1;
    if (hardFailure || webSpeechFailureCount >= 2) {
      forceAudioFallback = true;
    }
    try {
      synth.cancel();
    } catch {
      // Ignore
    }
    playServerTtsAudio(cleanText, seq);
  };

  const runUtterance = () => {
    if (seq !== speakSeq || window.__lexiprepMuted) return;
    try {
      const utter = new SpeechSynthesisUtterance(cleanText.toLowerCase());
      utter.lang = voice?.lang || 'en-US';
      if (voice) utter.voice = voice;
      utter.rate = 0.9;
      utter.volume = 1;
      activeUtterance = utter;

      let started = false;
      utter.onstart = () => {
        started = true;
        webSpeechFailureCount = 0;
        if (fallbackWatchdogTimer) {
          clearTimeout(fallbackWatchdogTimer);
          fallbackWatchdogTimer = null;
        }
      };
      utter.onend = () => {
        if (activeUtterance === utter) activeUtterance = null;
      };
      utter.onerror = (ev) => {
        if (activeUtterance === utter) activeUtterance = null;
        const errCode = String(ev?.error || '').toLowerCase();
        if (errCode === 'canceled' || errCode === 'interrupted') return;
        const isHard =
          errCode === 'synthesis-unavailable' ||
          errCode === 'language-unavailable' ||
          errCode === 'voice-unavailable' ||
          errCode === 'audio-hardware';
        triggerFallback(isHard);
      };

      // Chromium/Edge/Cốc Cốc often leaves speechSynthesis stuck in paused state
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utter);

      // Watchdog: if Web Speech silently fails to start within 650ms, fall back to server MP3 TTS
      fallbackWatchdogTimer = setTimeout(() => {
        if (!started && seq === speakSeq) {
          triggerFallback(false);
        }
      }, 650);
    } catch {
      triggerFallback(true);
    }
  };

  try {
    const needsCancel = Boolean(synth.speaking || synth.pending);
    if (needsCancel) {
      synth.cancel();
      // Delay speak() by 40ms after cancel() so Chromium does not silently drop the new utterance
      pendingSpeakTimer = setTimeout(runUtterance, 40);
    } else {
      runUtterance();
    }
  } catch {
    triggerFallback(true);
  }
}

let audioCtx = null;

export function playSound(type) {
  if (typeof window !== 'undefined' && window.__lexiprepMuted) return;
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === 'shoot') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(650, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'type_hit') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(850, now + 0.06);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === 'word_clear') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.07);
      osc.frequency.setValueAtTime(783.99, now + 0.14);
      osc.frequency.setValueAtTime(1046.5, now + 0.22);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.38);
      osc.start(now);
      osc.stop(now + 0.38);
    } else if (type === 'wrong') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(80, now + 0.2);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  } catch (_e) {
    // Ignore audio autoplay restrictions
  }
}
