/**
 * Hybrid Acoustic Layer (Option 1): Azure AI Speech Pronunciation Assessment REST adapter
 * + luyennoi-style acoustic-to-IELTS-band calibration.
 * Gracefully degrades to null when AZURE_SPEECH_KEY / AZURE_SPEECH_REGION are not configured
 * or when audio format is not accepted by Azure REST endpoint (so Gemini Multimodal Audio takes over seamlessly).
 */

export function getAzureSpeechConfig(store = null) {
  const key = String(
    store?.aiConfig?.azureSpeechKey ||
    process.env.AZURE_SPEECH_KEY ||
    ''
  ).trim();
  const region = String(
    store?.aiConfig?.azureSpeechRegion ||
    process.env.AZURE_SPEECH_REGION ||
    ''
  ).trim().toLowerCase();
  return { key, region, configured: Boolean(key && region) };
}

export function isAzureSpeechConfigured(store = null) {
  return getAzureSpeechConfig(store).configured;
}

function roundHalfBand(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(Math.max(0, Math.min(9.0, n)) * 2 + 1e-9) / 2;
}

/**
 * Map Azure 0..100 Pronunciation Accuracy/Prosody composite to IELTS Band 0..9.
 * Calibrated against real acoustic GOP distributions (similar to luyennoi.com pronunScore2Band9).
 */
export function mapAcousticPronunToBand(accuracyScore, prosodyScore = null) {
  const acc = Number(accuracyScore);
  if (!Number.isFinite(acc) || acc <= 0) return null;
  const hasProsody = Number.isFinite(Number(prosodyScore)) && Number(prosodyScore) > 0;
  const composite01 = hasProsody
    ? (acc * 0.72 + Number(prosodyScore) * 0.28) / 100
    : acc / 100;
  const rawBand = 3.0 + ((composite01 - 0.483) / 0.367) * 6.0;
  return roundHalfBand(Math.max(2.0, Math.min(9.0, rawBand)));
}

/**
 * Map Azure 0..100 FluencyScore + pause count to IELTS Band 0..9.
 */
export function mapAcousticFluencyToBand(fluencyScore, longPauseCount = 0) {
  const fl = Number(fluencyScore);
  if (!Number.isFinite(fl) || fl <= 0) return null;
  const baseBand = 3.0 + ((fl / 100 - 0.48) / 0.42) * 6.0;
  const pausePenalty = Math.min(1.5, Math.max(0, Number(longPauseCount) || 0) * 0.15);
  return roundHalfBand(Math.max(2.0, Math.min(9.0, baseBand - pausePenalty)));
}

/**
 * Resolve Azure REST Content-Type header for supported audio buffers.
 * Azure REST STT accepts WAV (PCM) and OGG (Opus). WebM/MP3 return null so caller falls back cleanly.
 */
function resolveAzureContentType(mimeType = '', buffer = null) {
  const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
  const isRiffWav =
    Buffer.isBuffer(buffer) &&
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE';
  if (isRiffWav || clean === 'audio/wav' || clean === 'audio/wave' || clean === 'audio/x-wav') {
    return 'audio/wav; codecs=audio/pcm; samplerate=16000';
  }
  const isOgg =
    Buffer.isBuffer(buffer) &&
    buffer.length >= 4 &&
    buffer.subarray(0, 4).toString('ascii') === 'OggS';
  if (isOgg || clean === 'audio/ogg') {
    return 'audio/ogg; codecs=opus';
  }
  return '';
}

/**
 * Call Azure AI Speech Pronunciation Assessment REST API for a single audio buffer.
 * Returns normalized acoustic metrics + word-level pronunciation annotations, or null if unavailable.
 */
export async function assessPronunciationWithAzure({
  buffer,
  mimeType = '',
  referenceText = '',
  store = null,
  fetchImpl = (...args) => fetch(...args)
} = {}) {
  const cfg = getAzureSpeechConfig(store);
  if (!cfg.configured || !Buffer.isBuffer(buffer) || buffer.length < 256) {
    return null;
  }
  const contentType = resolveAzureContentType(mimeType, buffer);
  if (!contentType) {
    return null;
  }

  const paParams = {
    ReferenceText: String(referenceText || '').trim().slice(0, 1500),
    GradingSystem: 'HundredMark',
    Granularity: 'Phoneme',
    Dimension: 'Comprehensive',
    EnableMiscue: false,
    EnableProsodyAssessment: true
  };
  const paHeader = Buffer.from(JSON.stringify(paParams), 'utf8').toString('base64');
  const endpoint = `https://${encodeURIComponent(cfg.region)}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18_000);
  timer.unref?.();

  try {
    const resp = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': cfg.key,
        'Content-Type': contentType,
        Accept: 'application/json',
        'Pronunciation-Assessment': paHeader
      },
      body: buffer,
      signal: controller.signal
    });
    if (!resp.ok) {
      return null;
    }
    const data = await resp.json().catch(() => null);
    const best = Array.isArray(data?.NBest) ? data.NBest[0] : null;
    if (!best) return null;

    const pa = best.PronunciationAssessment || best;
    const accuracyScore = Number(pa.AccuracyScore ?? 0);
    const fluencyScore = Number(pa.FluencyScore ?? 0);
    const prosodyScore = Number(pa.ProsodyScore ?? 0);
    const pronScore = Number(pa.PronScore ?? accuracyScore);
    const words = Array.isArray(best.Words) ? best.Words : [];

    let longPauseCount = 0;
    const pronunciationAnnotations = [];
    const wordList = words.map(w => String(w?.Word || '').trim());

    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      if (!w) continue;
      if (i > 0) {
        const prev = words[i - 1];
        const prevEnd = (Number(prev?.Offset) || 0) + (Number(prev?.Duration) || 0);
        const curStart = Number(w.Offset) || 0;
        // Azure ticks = 100ns -> 450ms = 4,500,000 ticks
        if (curStart - prevEnd >= 4_500_000) {
          longPauseCount += 1;
        }
      }
      const wPa = w.PronunciationAssessment || w;
      const wAcc = Number(wPa.AccuracyScore ?? 100);
      const errType = String(wPa.ErrorType || 'None');
      const wordText = String(w.Word || '').trim();
      if (wordText && (wAcc < 72 || (errType !== 'None' && errType !== 'Insertion')) && pronunciationAnnotations.length < 8) {
        const contextBefore = wordList.slice(Math.max(0, i - 3), i).join(' ');
        const weakPhonemes = Array.isArray(w.Phonemes)
          ? w.Phonemes
              .filter(p => Number((p.PronunciationAssessment || p).AccuracyScore ?? 100) < 65)
              .map(p => `/${p.Phoneme}/`)
              .slice(0, 3)
          : [];
        pronunciationAnnotations.push({
          exactText: wordText,
          contextBefore: contextBefore ? `${contextBefore} ` : '',
          type: 'pronunciation',
          correction: wordText,
          ipa: weakPhonemes.length > 0 ? weakPhonemes.join(' ') : '',
          explanation:
            weakPhonemes.length > 0
              ? `Phát âm chưa rõ (${Math.round(wAcc)}/100), chú ý âm ${weakPhonemes.join(', ')}.`
              : `Độ rõ phát âm thấp (${Math.round(wAcc)}/100) — cần chú ý âm cuối và trọng âm.`
        });
      }
    }

    return {
      provider: 'azure_speech',
      transcript: String(best.Display || data.DisplayText || '').trim(),
      accuracyScore,
      fluencyScore,
      prosodyScore,
      pronScore,
      longPauseCount,
      mappedPronunBand: mapAcousticPronunToBand(accuracyScore, prosodyScore),
      mappedFluencyBand: mapAcousticFluencyToBand(fluencyScore, longPauseCount),
      pronunciationAnnotations
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function roundWholeCriterionBand(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(9, Math.max(1, Math.round(n)));
}

/**
 * Calibrate final IELTS criteria bands by blending acoustic metrics (when available)
 * with LLM criteria scores and enforcing cross-criterion ceiling rules.
 * All 4 individual IELTS Speaking criteria are rounded to whole integers (1..9, or 0 if empty).
 */
export function calibrateHybridSpeakingCriteria({
  llmCriteria = {},
  acousticAggregate = null,
  hasAudioBinary = false,
  globalCap = 9.0
} = {}) {
  const rawFc = Number(llmCriteria.fc ?? 0);
  const rawLr = Number(llmCriteria.lr ?? 0);
  const rawGra = Number(llmCriteria.gra ?? 0);
  let fc = roundWholeCriterionBand(rawFc);
  let lr = roundWholeCriterionBand(rawLr);
  let gra = roundWholeCriterionBand(rawGra);
  let pr = roundWholeCriterionBand(llmCriteria.pr ?? 0);

  if (acousticAggregate && hasAudioBinary) {
    if (Number.isFinite(acousticAggregate.mappedPronunBand) && acousticAggregate.mappedPronunBand > 0) {
      // Blend 65% real acoustic score + 35% LLM holistic assessment
      pr = pr > 0
        ? roundWholeCriterionBand(acousticAggregate.mappedPronunBand * 0.65 + pr * 0.35)
        : roundWholeCriterionBand(acousticAggregate.mappedPronunBand);
    }
    if (Number.isFinite(acousticAggregate.mappedFluencyBand) && acousticAggregate.mappedFluencyBand > 0) {
      // Merge acoustic Fluency (45%) + LLM Coherence & Discourse (55%)
      fc = fc > 0
        ? roundWholeCriterionBand(acousticAggregate.mappedFluencyBand * 0.45 + fc * 0.55)
        : roundWholeCriterionBand(acousticAggregate.mappedFluencyBand);
    }
  }

  // Enforce strict global cap first
  const intGlobalCap = Math.max(0, Math.floor(Number(globalCap) + 1e-9));
  if (intGlobalCap <= 0) {
    return { fc: 0, lr: 0, gra: 0, pr: 0 };
  }
  fc = Math.min(fc, intGlobalCap);
  lr = Math.min(lr, intGlobalCap);
  gra = Math.min(gra, intGlobalCap);

  if (!hasAudioBinary) {
    // Only cap Pronunciation <= 5 when NO real audio binary was available
    pr = Math.min(pr, Math.min(intGlobalCap, 5));
  } else {
    // When audio IS present: apply cross-criterion realism cap (PR <= 7 if any other criterion < 6)
    pr = Math.min(pr, intGlobalCap);
    const hasSubSix =
      fc < 6 ||
      lr < 6 ||
      gra < 6 ||
      (Number.isFinite(rawFc) && rawFc > 0 && rawFc < 6) ||
      (Number.isFinite(rawLr) && rawLr > 0 && rawLr < 6) ||
      (Number.isFinite(rawGra) && rawGra > 0 && rawGra < 6);
    if (hasSubSix) {
      pr = Math.min(pr, 7);
    }
  }

  return { fc, lr, gra, pr };
}
