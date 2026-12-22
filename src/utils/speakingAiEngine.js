/**
 * Shared IELTS Speaking AI Evaluation Engine (Environment-agnostic ES Module)
 * Used by both syncPlugin.js (Node server grading stored audio via Gemini multimodal API)
 * and browser fallback / UI formatting helpers.
 */

export const SPEAKING_AUDIO_MISSING_NOTE =
  'Lưu ý: Phiên chấm này chỉ dựa trên transcript chữ (không có file âm thanh gốc), nên không thể nghe trực tiếp âm cuối/ngữ điệu — điểm Pronunciation bị giới hạn thận trọng (≤ 5.0) và không chấm cao ước đoán.';

export const SPEAKING_NO_SPEECH_REASON = 'Không thu được giọng nói (kiểm tra lại micro)';
export const SPEAKING_NON_ENGLISH_REASON =
  'Phát hiện câu trả lời bằng tiếng Việt / chưa trả lời bằng tiếng Anh';

export function roundSpeakingBand(score) {
  const num = Number(score);
  if (!Number.isFinite(num) || num <= 0) return 0;
  // Standard IELTS rounding to nearest 0.5 band (0.25 -> 0.5, 0.75 -> 1.0)
  const clamped = Math.max(0, Math.min(9.0, num));
  return Math.round(clamped * 2 + 1e-9) / 2;
}

/**
 * Official IELTS Speaking criterion rounding: strictly whole integers 1..9 (0 if empty/silent).
 * Individual criteria (FC, LR, GRA, PR) NEVER use .5 half-bands such as 2.5 or 4.5.
 */
export function roundSpeakingCriterionBand(score) {
  const num = Number(score);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(9, Math.max(1, Math.round(num)));
}

const SPEAKING_FILLER_TOKENS = new Set([
  'uh', 'um', 'umm', 'uhh', 'er', 'err', 'erm', 'ah', 'ahh', 'eh', 'hm', 'hmm', 'mm', 'mmm',
  'oh', 'ok', 'okay', 'yeah', 'yep', 'nah', 'haha', 'hahaha', 'hehe', 'lol', 'test', 'testing',
  'alo', 'hello', 'hi', 'hey', 'one', 'two', 'three', 'abc', 'xyz', 'blah', 'bla'
]);

const NOISE_TRANSCRIPT_PATTERN = /^(\[?\s*\(?\s*(silence|inaudible|noise|music|applause|laughter|no speech|empty|unintelligible|static|blank|không có giọng nói rõ ràng|chưa có giọng nói rõ ràng|không thu được giọng nói(?:\s*\(kiểm tra lại micro\))?|không thu được giọng nói\s*[—\-–]\s*kiểm tra lại micro|chưa thu âm(?:\s*\/\s*không có lời nói)?|không có lời nói|chưa có lời nói|không có giọng nói)\s*\)?\s*\]?[\s.,!?()-]*)+$/i;

const VIETNAMESE_SPEECH_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const NON_ENGLISH_FEEDBACK_HINT_RE =
  /(?:tiếng việt|vietnamese|non[-\s]?english|không phải tiếng anh|chưa trả lời bằng tiếng anh)/i;

function isLikelyGibberishToken(word) {
  const w = String(word || '').toLowerCase();
  if (!w) return true;
  if (/(.)\1{3,}/.test(w)) return true;
  if (w.length >= 5 && !/[aeiouy]/.test(w)) return true;
  if (/(asdf|qwer|zxcv|hjkl|yuio|bnm|fghj|dfgh|jkl|qaz|wsx)/i.test(w)) return true;
  return false;
}

function hasHighNonAsciiRatio(text) {
  const clean = String(text || '').replace(/\s+/g, '');
  if (clean.length < 4) return false;
  const nonAscii = clean.replace(/[\x20-\x7E]/g, '').length;
  return nonAscii / clean.length >= 0.22;
}

function isPlaceholderSpeakingTranscript(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return true;
  return (
    raw.startsWith('(Đã ghi âm') ||
    raw.startsWith('(Đã lưu file ghi âm') ||
    raw.startsWith('(Câu trả lời bằng tiếng Việt') ||
    NOISE_TRANSCRIPT_PATTERN.test(raw)
  );
}

export function extractMeaningfulSpeakingWords(text) {
  const raw = String(text || '').trim();
  if (!raw || NOISE_TRANSCRIPT_PATTERN.test(raw)) return [];
  // Ignore tokens carrying Vietnamese diacritics so Vietnamese words never inflate English word count
  const stripped = raw
    .split(/\s+/)
    .filter(tok => !VIETNAMESE_SPEECH_DIACRITIC_RE.test(tok))
    .join(' ');
  const tokens = stripped.match(/[a-zA-Z]+(?:'[a-zA-Z]+)?/g) || [];
  return tokens
    .map(t => t.toLowerCase())
    .filter(w => w.length >= 2 && !SPEAKING_FILLER_TOKENS.has(w) && !isLikelyGibberishToken(w));
}

export function assessSpeakingInputQuality(recordings = [], questionEvaluations = []) {
  const safeRecs = Array.isArray(recordings) ? recordings : [];
  const evalByQid = new Map(
    (Array.isArray(questionEvaluations) ? questionEvaluations : [])
      .filter(Boolean)
      .map(ev => [String(ev.questionId || ''), ev])
  );

  let totalDurationSec = 0;
  let audioBinaryCount = 0;
  let answeredQuestionCount = 0;
  let validEnglishQuestionCount = 0;
  let substantiveEnglishCount = 0;
  let noSpeechCount = 0;
  let nonEnglishCount = 0;
  let gibberishCount = 0;
  let offTopicCount = 0;
  let invalidSpeechCount = 0;
  let englishAttemptedCount = 0;
  let gibberishTokenTotal = 0;
  let rawAlphaTokenTotal = 0;
  let hasAnyEnglishTranscriptText = false;
  let englishDurationSec = 0;
  const allValidEnglishWords = [];
  const perQuestionCaps = new Map();

  for (let i = 0; i < safeRecs.length; i += 1) {
    const rec = safeRecs[i] || {};
    const qid = String(rec.questionId || `q_${i + 1}`);
    const ev = evalByQid.get(qid) || (Array.isArray(questionEvaluations) ? questionEvaluations[i] : null) || {};
    const dur = Math.max(0, Number(rec.durationSec) || 0);
    const hasAudio = Boolean(rec.hasAudioBinary);
    const rawTx = String(ev.transcript || rec.transcript || rec.clientTranscript || '').trim();
    const isNoiseOnly = Boolean(rawTx && NOISE_TRANSCRIPT_PATTERN.test(rawTx));
    const isPlaceholderTx = isPlaceholderSpeakingTranscript(rawTx);
    const explicitStatus = String(ev.speechStatus || '').trim().toLowerCase();

    totalDurationSec += dur;
    if (hasAudio) audioBinaryCount += 1;

    const rawAlpha = isPlaceholderTx ? [] : (rawTx.match(/[a-zA-Z]+/g) || []);
    const gibCount = rawAlpha.filter(isLikelyGibberishToken).length;
    const meaningful = isPlaceholderTx ? [] : extractMeaningfulSpeakingWords(rawTx);
    const uniqueQ = new Set(meaningful);
    const uniqueRatioQ = meaningful.length > 0 ? uniqueQ.size / meaningful.length : 0;

    const viTokens = isPlaceholderTx
      ? 0
      : rawTx.split(/\s+/).filter(tok => VIETNAMESE_SPEECH_DIACRITIC_RE.test(tok)).length;
    const hasVietnameseOrNonEnglishText =
      !isPlaceholderTx &&
      (hasHighNonAsciiRatio(rawTx) || (viTokens >= 2 && meaningful.length < 5) || (viTokens >= 1 && meaningful.length < 2));
    const feedbackIndicatesNonEnglish =
      Boolean(ev.isInvalidSpeech) && NON_ENGLISH_FEEDBACK_HINT_RE.test(String(ev.feedback || ''));

    const isNonEnglish =
      explicitStatus === 'non_english' ||
      explicitStatus === 'vietnamese' ||
      hasVietnameseOrNonEnglishText ||
      (feedbackIndicatesNonEnglish && meaningful.length < 5);

    const hasSpokenMedia = dur >= 1 && (hasAudio || (!isPlaceholderTx && rawTx.length >= 3));
    const isNoSpeech =
      !isNonEnglish &&
      (explicitStatus === 'no_speech' ||
        explicitStatus === 'silence' ||
        isNoiseOnly ||
        !hasSpokenMedia ||
        (dur < 1 && meaningful.length === 0) ||
        (Boolean(ev.isInvalidSpeech) && isPlaceholderTx));

    const isGibberishOrRepeat =
      !isNonEnglish &&
      !isNoSpeech &&
      (explicitStatus === 'gibberish' ||
        (rawAlpha.length >= 3 && gibCount / rawAlpha.length >= 0.45) ||
        (meaningful.length >= 5 && uniqueRatioQ < 0.28) ||
        (Boolean(ev.isInvalidSpeech) && meaningful.length < 8));

    const aiFlaggedOffTopic = !isNonEnglish && !isNoSpeech && Boolean(ev.isOffTopic);

    let speechStatus = 'valid_english';
    let qCap = 9.0;
    let qReason = '';

    if (isNonEnglish) {
      speechStatus = 'non_english';
      nonEnglishCount += 1;
      invalidSpeechCount += 1;
      qCap = 0;
      qReason = SPEAKING_NON_ENGLISH_REASON;
    } else if (isNoSpeech) {
      speechStatus = 'no_speech';
      noSpeechCount += 1;
      invalidSpeechCount += 1;
      qCap = 0;
      qReason = SPEAKING_NO_SPEECH_REASON;
    } else {
      answeredQuestionCount += 1;
      englishAttemptedCount += 1;
      englishDurationSec += dur;
      rawAlphaTokenTotal += rawAlpha.length;
      gibberishTokenTotal += gibCount;
      if (!isPlaceholderTx) hasAnyEnglishTranscriptText = true;
      allValidEnglishWords.push(...meaningful);

      if (isGibberishOrRepeat) {
        speechStatus = 'gibberish';
        gibberishCount += 1;
        invalidSpeechCount += 1;
        qCap = 2;
        qReason =
          meaningful.length >= 5 && uniqueRatioQ < 0.28
            ? 'Lặp lại cùng một từ/cụm vô nghĩa liên tục.'
            : 'Phát hiện chuỗi từ vô nghĩa / bấm bậy.';
      } else if (aiFlaggedOffTopic) {
        speechStatus = 'off_topic';
        offTopicCount += 1;
        qCap = 3;
        qReason = 'Câu trả lời lạc đề hoàn toàn so với câu hỏi.';
      } else if (!isPlaceholderTx && meaningful.length < 4) {
        speechStatus = 'ultra_short';
        qCap = 2;
        qReason = 'Câu trả lời quá ngắn (dưới 4 từ tiếng Anh có nghĩa).';
      } else if (!isPlaceholderTx && meaningful.length < 8) {
        speechStatus = 'ultra_short';
        qCap = 3;
        qReason = 'Câu trả lời quá cụt, chưa thành ý hoàn chỉnh (dưới 8 từ có nghĩa).';
      } else if (isPlaceholderTx && dur < 4) {
        speechStatus = 'ultra_short';
        qCap = 2;
        qReason = 'Đoạn ghi âm quá ngắn (< 4 giây).';
      } else {
        speechStatus = 'valid_english';
        validEnglishQuestionCount += 1;
        substantiveEnglishCount += 1;
        qCap = 9.0;
      }
    }

    perQuestionCaps.set(qid, {
      maxCap: qCap,
      reason: qReason,
      speechStatus,
      meaningfulWordCount: meaningful.length
    });
  }

  const hasAnyAudioBinary = audioBinaryCount > 0;
  const totalMeaningfulWords = allValidEnglishWords.length;
  const uniqueMeaningfulWords = new Set(allValidEnglishWords).size;
  const uniqueWordRatio = totalMeaningfulWords > 0 ? uniqueMeaningfulWords / totalMeaningfulWords : 0;
  const gibberishRatio = rawAlphaTokenTotal > 0 ? gibberishTokenTotal / rawAlphaTokenTotal : 0;

  let maxBandCap = 9.0;
  let reasonVi = '';

  if (englishAttemptedCount === 0 || (totalDurationSec < 1 && totalMeaningfulWords === 0)) {
    maxBandCap = 0;
    if (nonEnglishCount > 0 && noSpeechCount === 0) {
      reasonVi = `${SPEAKING_NON_ENGLISH_REASON} → điểm 0.0.`;
    } else if (nonEnglishCount > 0 && noSpeechCount > 0) {
      reasonVi = `${SPEAKING_NON_ENGLISH_REASON} (${nonEnglishCount} câu) và ${SPEAKING_NO_SPEECH_REASON} (${noSpeechCount} câu) → điểm 0.0.`;
    } else {
      reasonVi = `${SPEAKING_NO_SPEECH_REASON} → điểm 0.0.`;
    }
  } else if (substantiveEnglishCount === 0) {
    // Only gibberish, repetition, off-topic, or ultra-short English attempts exist
    if (
      (gibberishCount > 0 && gibberishCount >= Math.ceil(englishAttemptedCount * 0.5)) ||
      (rawAlphaTokenTotal >= 4 && gibberishRatio >= 0.45)
    ) {
      maxBandCap = 2;
      reasonVi = 'Bài nói bấm bậy hoặc chứa nội dung vô nghĩa → ép trần tối đa Band 2.0.';
    } else if (totalMeaningfulWords >= 6 && uniqueWordRatio < 0.28) {
      maxBandCap = 2;
      reasonVi = 'Bài nói lặp từ vô nghĩa liên tục (tỷ lệ từ riêng biệt < 28%) → ép trần tối đa Band 2.0.';
    } else if (offTopicCount > 0 && offTopicCount >= Math.ceil(englishAttemptedCount * 0.5)) {
      maxBandCap = 3;
      reasonVi = 'Bài nói lạc đề hoàn toàn so với câu hỏi → ép trần tối đa Band 3.0.';
    } else if (hasAnyEnglishTranscriptText && totalMeaningfulWords < 8) {
      maxBandCap = 2;
      reasonVi = `Bài nói quá ngắn (chỉ ${totalMeaningfulWords} từ tiếng Anh có nghĩa) → ép trần tối đa Band 2.0.`;
    } else if (hasAnyEnglishTranscriptText && totalMeaningfulWords < 15) {
      maxBandCap = 3;
      reasonVi = `Bài nói quá ít nội dung (chỉ ${totalMeaningfulWords} từ có nghĩa, chưa triển khai ý) → ép trần tối đa Band 3.0.`;
    } else if (!hasAnyEnglishTranscriptText && englishDurationSec < 5) {
      maxBandCap = 2;
      reasonVi = `Tổng thời lượng ghi âm quá ngắn (${Math.round(englishDurationSec)}s) → ép trần tối đa Band 2.0.`;
    }
  } else {
    // At least 1 substantive English answer exists: NEVER crush valid English questions to 2.0
    // just because other questions in the same mock test had silence or Vietnamese!
    if (hasAnyEnglishTranscriptText && totalMeaningfulWords < 8) {
      maxBandCap = 2;
      reasonVi = `Bài nói quá ngắn (chỉ ${totalMeaningfulWords} từ tiếng Anh có nghĩa) → ép trần tối đa Band 2.0.`;
    } else if (hasAnyEnglishTranscriptText && totalMeaningfulWords < 15) {
      maxBandCap = 3;
      reasonVi = `Bài nói quá ít nội dung (chỉ ${totalMeaningfulWords} từ có nghĩa, chưa triển khai ý) → ép trần tối đa Band 3.0.`;
    } else if (offTopicCount > 0 && offTopicCount >= Math.ceil(englishAttemptedCount * 0.5)) {
      maxBandCap = 3;
      reasonVi = 'Phần lớn câu trả lời tiếng Anh lạc đề hoàn toàn so với câu hỏi → ép trần tối đa Band 3.0.';
    }
  }

  return {
    hasAnyAudioBinary,
    audioBinaryCount,
    answeredQuestionCount,
    englishAttemptedCount,
    validEnglishQuestionCount,
    substantiveEnglishCount,
    noSpeechCount,
    nonEnglishCount,
    gibberishCount,
    totalDurationSec,
    totalMeaningfulWords,
    uniqueMeaningfulWords,
    uniqueWordRatio,
    maxBandCap,
    prMaxCap: hasAnyAudioBinary ? maxBandCap : Math.min(maxBandCap, 5.0),
    strictCapApplied: maxBandCap < 9.0,
    reasonVi,
    perQuestionCaps
  };
}

export function cleanAudioMimeType(rawMime = '') {
  const lower = String(rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (lower.startsWith('audio/')) return lower;
  return 'audio/webm';
}

export function inferAudioExtension(mimeType = '') {
  const clean = cleanAudioMimeType(mimeType);
  if (clean.includes('mp4') || clean.includes('m4a') || clean.includes('aac')) return 'm4a';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('wav')) return 'wav';
  return 'webm';
}

export function buildSpeakingExaminerPrompt({
  testTitle = '',
  partMode = 'full',
  recordings = [],
  acousticSummary = ''
}) {
  const itemsText = recordings
    .map((rec, idx) => {
      const partTag = rec.part ? `Part ${rec.part}` : 'Speaking';
      const dur = Math.round(Number(rec.durationSec) || 0);
      const hintLine = rec.clientTranscript ? `Draft browser STT caption (may be inaccurate/empty): "${rec.clientTranscript}"` : 'Draft browser STT caption: (none)';
      const audioAttached = rec.hasAudioBinary ? 'YES (actual recorded audio file attached in exact order)' : 'NO (empty / silent / missing audio)';
      const acousticLine = rec.acousticNote ? `\nAcoustic telemetry (Azure Speech): ${rec.acousticNote}` : '';
      return `Question #${idx + 1} [id="${rec.questionId}", ${partTag}${rec.topic ? `, Topic: ${rec.topic}` : ''}, recorded duration: ${dur}s, audio attached: ${audioAttached}]
Prompt: "${rec.prompt || 'General speaking question'}"
${hintLine}${acousticLine}`;
    })
    .join('\n\n');

  const attachedAudioOrder = recordings
    .filter(r => r.hasAudioBinary)
    .map((r, i) => `Audio Attachment #${i + 1} -> questionId "${r.questionId}" (Part ${r.part || 1}, ${Math.round(Number(r.durationSec) || 0)}s)`)
    .join('\n');

  const hasAnyAudioBinary = recordings.some(r => r.hasAudioBinary);
  const acousticBlock = acousticSummary
    ? `\nACOUSTIC PRONUNCIATION TELEMETRY (MEASURED DIRECTLY FROM AUDIO):\n${acousticSummary}\nUse these measured acoustic signals to anchor Pronunciation & Fluency scores and avoid hallucinating pronunciation praise.\n`
    : '';
  const audioModeInstruction = hasAnyAudioBinary
    ? `AUDIO INPUT STATUS: REAL AUDIO ATTACHED. Listen closely to EVERY audio clip for ending sounds (/s/, /z/, /t/, /d/, /ed/), word/sentence stress, intonation flatness, mother-tongue interference, audible hesitation ("uh", "um"), long silences, background noise, and speech clarity. Do NOT artificially cap Pronunciation at 5.0 when real audio is clear and natural — score Pronunciation honestly from 0.0 to 9.0 based on what you actually hear.${acousticBlock}`
    : `AUDIO INPUT STATUS: TRANSCRIPT-ONLY (NO REAL AUDIO ATTACHED). You CANNOT hear the candidate's voice. Therefore:
  - Explicitly note in Vietnamese inside "overallFeedback" and "criteriaEvidence.pr" that real audio was NOT provided so Pronunciation cannot be reliably verified.
  - NEVER invent a high Pronunciation score (7.0-9.0) without hearing audio. Cap "pr" conservatively at <= 5.0.`;

  return `You are a certified, fair, and realistic IELTS Speaking Senior Examiner (IDP / British Council).
REALISTIC IELTS CALIBRATION DIRECTIVE (4.0 – 8.0 AUTHENTIC RANGE):
- Grade FAIRLY and ACCURATELY according to authentic official IELTS Speaking Band Descriptors — calibrate scores to match what a real IDP/British Council examiner would award (realistic 4.0–8.0 band range for genuine attempts).
- Do NOT artificially punish students by grading 0.5 to 1.0 band STRICTER than real IELTS, and do NOT inflate scores either.
- SPEECH-TO-TEXT (STT) TOLERANCE RULE (MANDATORY): Automated transcripts frequently lack punctuation, break sentences awkwardly, misrecognize occasional words from Vietnamese-accented English, or capture light natural spoken fillers ("um", "uh", "like"). ABSOLUTELY DO NOT deduct marks for missing punctuation, capitalization, or obvious STT transcription glitches — evaluate actual communicative clarity, fluency, idea development, vocabulary range, and grammar.

${audioModeInstruction}

HARD ANTI-TROLL / EMPTY / SILENT / NON-ENGLISH CEILING (0.0 to 3.0 ONLY):
- Strictly distinguish these cases per question using "speechStatus" ("valid_english" | "no_speech" | "non_english" | "gibberish"):
  1) SILENT / NO VOICE / BACKGROUND NOISE ONLY -> set "speechStatus": "no_speech", "isInvalidSpeech": true, "band": 0, "criteria": { "fc": 0, "lr": 0, "gra": 0, "pr": 0 }, "transcript": "(Không thu được giọng nói — kiểm tra lại micro)", "feedback": "${SPEAKING_NO_SPEECH_REASON}."
  2) CANDIDATE SPEAKS IN VIETNAMESE / NON-ENGLISH (NOT ANSWERING IN ENGLISH) -> set "speechStatus": "non_english", "isInvalidSpeech": true, "band": 0, "criteria": { "fc": 0, "lr": 0, "gra": 0, "pr": 0 }, write verbatim what the candidate said in Vietnamese in "transcript" (NEVER write "chưa có giọng nói rõ ràng" when you actually hear Vietnamese speech!), and write "feedback": "${SPEAKING_NON_ENGLISH_REASON}."
  3) GIBBERISH / MEANINGLESS REPETITION / OFF-TOPIC / < 15–20 WORDS -> strictly **0.0 to 3.0**; set "speechStatus": "gibberish" (or "isOffTopic": true).
  4) REAL ENGLISH ANSWER -> set "speechStatus": "valid_english", "isInvalidSpeech": false, and grade EVERY valid English question INDEPENDENTLY in the realistic 4.0–8.0 range (whole integers 4, 5, 6, 7, 8). NEVER drag a valid English question down to 2.0 just because another question in the same test was silent or Vietnamese!
  - NEVER award 2.0–3.5 to a student who genuinely answers the question intelligibly in English with >= 15–20 meaningful words!

4 OFFICIAL IELTS SPEAKING CRITERIA (AUTHENTIC ASSESSMENT):
1. fc - Fluency and Coherence:
   - Evaluate ability to keep speaking at length, connect ideas logically, and develop answers with reasons/examples. Light natural fillers ("um", "uh", "like") are normal in Band 5–7 spoken English — only penalize heavy breakdowns, long silences, or constant repetition that disrupt communication.
2. lr - Lexical Resource:
   - Evaluate vocabulary range, paraphrasing, and natural collocations in context. Note repetitive basic words or Vietlish translations constructively without over-penalizing understandable speech.
3. gra - Grammatical Range and Accuracy:
   - Evaluate mix of simple and complex structures alongside real spoken grammatical errors (tenses, S-V agreement, plurals, articles, prepositions). Ignore missing punctuation or STT sentence-boundary artifacts completely.
4. pr - Pronunciation:
   - When real audio is attached: evaluate intelligibility, ending sounds (/s/, /t/, /d/, /ed/), word stress, and sentence intonation fairly. A Vietnamese accent is completely acceptable as long as speech is easily understood.
   - When NO audio is attached: clearly note the limitation and NEVER award > 5.

REALISTIC IELTS BAND ANCHORS (4.0 – 8.0):
- 0.0 – 3.0: ONLY for empty/silent, noise, gibberish, non-English, completely off-topic, or < 15–20 meaningful words failing to answer.
- 4.5 – 5.5: Student answers the basic point with noticeable pauses/hesitation or recurring grammar/vocabulary errors, yet the listener still understands the main message.
- 6.0 – 6.5: Clear answer with logical development/examples; some grammatical or lexical slips occur, but they do not impede communication.
- 7.0 – 8.0: Fluent, natural, well-developed responses with varied topic vocabulary/collocations, flexible complex structures, and clear intelligible pronunciation.

MANDATORY VERBATIM EVIDENCE REQUIREMENT:
- For EVERY criterion (fc, lr, gra, pr) in "criteriaEvidence" AND in "grammarVocabularyFixes", quote **exact verbatim phrases from the candidate's transcript** (in quotation marks) to support your constructive feedback.

SCORING FORMAT (OFFICIAL IELTS WHOLE-INTEGER CRITERIA RULE):
- Every individual criterion ("fc", "lr", "gra", "pr") MUST STRICTLY be a **WHOLE INTEGER** (4, 5, 6, 7, 8, or 9 for valid attempts; 0–3 ONLY when empty/silent/invalid/< 15 words). NEVER output .5 decimals like 2.5, 4.5, or 5.5 for individual criteria!
- "overallBand" = arithmetic mean of the 4 integer criteria rounded using standard IELTS rounding to the nearest 0.5 (.25 -> .5, .75 -> +1.0; 0.0 if silent/empty).
- Test Title: "${testTitle || 'IELTS Speaking Test'}"
- Mode taken: "${partMode}" (${partMode === 'full' ? 'Full Test Parts 1-2-3' : `Quick Part Focus: ${partMode}`})

QUESTIONS EVALUATED:
${itemsText}

ORDER OF AUDIO ATTACHMENTS SENT WITH THIS REQUEST:
${attachedAudioOrder || '(None attached - TRANSCRIPT ONLY)'}

INSTRUCTIONS:
1. MANDATORY COMPLETENESS: You MUST evaluate ALL ${recordings.length} question(s) listed above and return EXACTLY ${recordings.length} objects inside "questionEvaluations" (matching every exact "questionId": ${recordings.map(r => `"${r.questionId}"`).join(', ')}). NEVER stop after question 1!
2. MANDATORY VIETNAMESE EXPLANATIONS (ZERO GENERIC ENGLISH):
   - EVERY "explanation", "reason", "summary", "nextTimeTip", and "feedback" MUST be written in clear, concrete, specific **Vietnamese** explaining WHY it is wrong and HOW to fix it (e.g. "Chủ ngữ số ít 'public awareness' cần chia động từ thêm -s -> 'plays'", "Thừa mạo từ 'a' trước danh từ số nhiều 'ways' -> bỏ 'a'").
   - STRICTLY FORBIDDEN to write generic English labels such as "Minor grammatical error.", "Grammar error.", "Incorrect grammar.", "Lexical error.", "Wrong word.", or "Pronunciation issue.".
3. For EVERY question listed above (matching exact "questionId"):
   - Write an accurate verbatim "transcript" of what the candidate actually said (if truly silent/no voice, write "(Không thu được giọng nói — kiểm tra lại micro)"; if the candidate spoke Vietnamese, transcribe the Vietnamese speech verbatim and set "speechStatus": "non_english" — NEVER label clear Vietnamese speech as "chưa có giọng nói rõ ràng").
   - Set "speechStatus" ("valid_english" | "no_speech" | "non_english" | "gibberish"), "isInvalidSpeech" (boolean), and "isOffTopic" (boolean).
   - Score individual "band" (0.0 - 9.0, 0.5 step) AND per-question "criteria": { "fc": whole integer, "lr": whole integer, "gra": whole integer, "pr": whole integer }.
   - Provide clear, constructive, evidence-backed "feedback" in Vietnamese citing exact phrases from the candidate's utterance.
   - Provide "fluencyMetrics": { "fillerWords": ["um", "uh"], "pauseCount": 2, "paceNote": "...", "comment": "..." }.
   - Provide up to 6 concrete "grammarVocabularyFixes": array of { "original": "exact substring copied verbatim from transcript", "corrected": "natural corrected English replacement", "reason": "giải thích cụ thể bằng tiếng Việt vì sao sai & cách sửa", "criterion": "gra" | "lr" | "fc" | "pr" }. IMPORTANT: "original" MUST match an exact phrase inside "transcript".
   - Provide 2-4 "sentenceImprovements": array of { "original": "câu gốc yếu trong bài nói", "improved": "câu viết lại tự nhiên Band 7.5-8.5 giữ đúng ý học sinh", "reason": "giải thích ngắn bằng tiếng Việt" }.
   - Provide 2-4 "vocabularyUpgrades": array of { "basic": "simple/unnatural phrase used", "upgraded": "natural Band 7.5+ collocation", "ipa": "/.../", "meaning": "nghĩa tiếng Việt" }.
   - Provide "criteriaAnnotations" with 4 keys ("fluency", "lexical", "grammar", "pronunciation"), each containing:
     * "summary": nhận xét ngắn bằng tiếng Việt
     * "nextTimeTip": 1 lời nhắc hành động ngắn gọn cho lần nói sau bằng tiếng Việt (VD: "Sửa đuôi -s, số ít / số nhiều (chú ý phát âm rõ âm cuối)")
     * "annotations": array of inline word/phrase fixes with exactText, contextBefore, type ("replace" | "delete" | "pronunciation" | "fluency"), correction, ipa (if pronunciation), and specific Vietnamese "explanation".
   - Provide "improvedVersions" with 4 keys ("sample" = "Mẫu", "concise" = "Gọn gàng", "natural" = "Tự nhiên", "originalIdea" = "Giữ ý gốc"), wrapping 3-5 high-scoring collocations in **double asterisks**.
   - Provide "vocabCards": 3-5 cards extracted from the improved versions (phrase, short meaningVi, ipa, example).
4. Provide "criteriaEvidence": { "fc": "...", "lr": "...", "gra": "...", "pr": "..." } in Vietnamese, each citing specific verbatim examples from the candidate's answers.
5. Write "overallFeedback" in Vietnamese summarizing the candidate's real IELTS level clearly and encouragingly, plus 1-3 realistic "strengths" (empty array if invalid/empty) and 3-5 concrete "improvements" in Vietnamese.

Return ONLY strictly valid JSON matching this schema (no markdown fences):
{
  "overallBand": 6.0,
  "criteria": {
    "fc": 6,
    "lr": 6,
    "gra": 5,
    "pr": 6
  },
  "criteriaEvidence": {
    "fc": "Trả lời đủ ý chính và có ví dụ, tuy còn hơi ngập ngừng nhẹ ở cụm 'um... I think...'...",
    "lr": "Dùng được từ vựng chủ đề nhưng một số cụm chưa thật tự nhiên như 'very like'...",
    "gra": "Có câu ghép nhưng còn sót chia thì/mạo từ, ví dụ: 'Yesterday I go to a big cities'...",
    "pr": "Phát âm nhìn chung dễ hiểu, cần bật rõ thêm âm cuối /s/, /ed/..."
  },
  "overallFeedback": "Nhận xét tổng quan sát chuẩn giám khảo IELTS thực tế bằng tiếng Việt...",
  "strengths": ["Trả lời đúng trọng tâm, triển khai ý dễ hiểu..."],
  "improvements": ["Lỗi 1 kèm trích dẫn nguyên văn...", "Lỗi 2...", "Lỗi 3..."],
  "questionEvaluations": [
    {
      "questionId": "exact_question_id",
      "speechStatus": "valid_english",
      "transcript": "Verbatim English spoken answer...",
      "isInvalidSpeech": false,
      "isOffTopic": false,
      "band": 6.0,
      "criteria": { "fc": 6, "lr": 6, "gra": 5, "pr": 6 },
      "feedback": "Nhận xét nghiêm khắc bằng tiếng Việt trích đúng câu sai...",
      "fluencyMetrics": {
        "fillerWords": ["um", "uh"],
        "pauseCount": 2,
        "paceNote": "Chậm, hay ngập ngừng giữa câu",
        "comment": "Lặp từ đệm um/uh và ngắt ý khi giải thích..."
      },
      "grammarVocabularyFixes": [
        {
          "original": "very like",
          "corrected": "really enjoy",
          "reason": "Dịch word-by-word từ tiếng Việt; không dùng 'very' trước động từ 'like'.",
          "criterion": "gra"
        }
      ],
      "sentenceImprovements": [
        {
          "original": "Original weak sentence from the student transcript.",
          "improved": "Natural Band 7.5-8.5 rewritten sentence keeping the student's idea.",
          "reason": "Giải thích ngắn gọn lý do cải thiện bằng tiếng Việt."
        }
      ],
      "vocabularyUpgrades": [
        {
          "basic": "saves me time",
          "upgraded": "streamlines my daily commute",
          "ipa": "/ˈstriːmlaɪnz/",
          "meaning": "giúp tối ưu hóa việc đi lại hằng ngày"
        }
      ],
      "upgradedSample": "Natural Band 8+ model response based on the candidate's own ideas, wrapping 3-5 high-scoring collocations in **double asterisks** (e.g. **do your own thing**, **keep an eye on your belongings**).",
      "naturalSample": "Warm, conversational Band 7.5-8.0 natural spoken version keeping the same ideas, also wrapping key natural phrases in **double asterisks**.",
      "criteriaAnnotations": {
        "fluency": {
          "summary": "Nhận xét ngắn gọn tiếng Việt về độ trôi chảy, ngập ngừng, tốc độ nói...",
          "nextTimeTip": "Giảm từ đệm um/uh và giữ nhịp nói đều giữa các mệnh đề",
          "annotations": [
            {
              "exactText": "with um r",
              "contextBefore": "You can face ",
              "type": "delete",
              "correction": "",
              "explanation": "Lặp âm và ngập ngừng kéo dài khi tìm từ."
            }
          ]
        },
        "lexical": {
          "summary": "Nhận xét ngắn gọn tiếng Việt về từ vựng & collocation...",
          "nextTimeTip": "Thay các từ phổ thông bằng cụm collocation tự nhiên theo chủ đề",
          "annotations": [
            {
              "exactText": "big bucket",
              "contextBefore": "like a ",
              "type": "replace",
              "correction": "pickpocket",
              "explanation": "Nhầm từ 'pickpocket' (kẻ móc túi) thành 'big bucket'."
            }
          ]
        },
        "grammar": {
          "summary": "Nhận xét ngắn gọn tiếng Việt về ngữ pháp...",
          "nextTimeTip": "Sửa đuôi -s, số ít / số nhiều và giới từ đi kèm danh từ",
          "annotations": [
            {
              "exactText": "in",
              "contextBefore": "to sleep ",
              "type": "replace",
              "correction": "on",
              "explanation": "Dùng giới từ 'on a bus / on public transport' thay vì 'in'."
            }
          ]
        },
        "pronunciation": {
          "summary": "Nhận xét âm cuối, trọng âm, ngữ điệu nghe trực tiếp từ audio...",
          "nextTimeTip": "Phát âm rõ âm cuối /s/, /t/, /d/ và nhấn đúng trọng âm từ dài",
          "annotations": [
            {
              "exactText": "harassment",
              "contextBefore": "or even ",
              "type": "pronunciation",
              "ipa": "/ˈhær.əs.mənt/",
              "explanation": "Nhấn trọng âm chưa rõ ở âm tiết đầu."
            }
          ]
        }
      },
      "improvedVersions": {
        "sample": { "label": "Mẫu", "text": "Band 8.0+ model answer keeping candidate's exact ideas, wrapping 4-6 strong collocations in **double asterisks**." },
        "concise": { "label": "Gọn gàng", "text": "Clean, concise Band 7.5 version (2-3 crisp sentences) with **key collocations** bolded." },
        "natural": { "label": "Tự nhiên", "text": "Conversational, chill native-like version with **natural phrases** bolded." },
        "originalIdea": { "label": "Giữ ý gốc", "text": "Polished version keeping every single original point from the candidate with minimal restructuring and **upgraded phrases** bolded." }
      },
      "vocabCards": [
        {
          "phrase": "do your own thing",
          "meaningVi": "Làm việc theo ý mình",
          "ipa": "/duː jɔːr əʊn θɪŋ/",
          "example": "You have more privacy and can do your own thing."
        }
      ]
    }
  ]
}`;
}

const FILLER_REGEX = /\b(um+|uh+|er+|ah+|you know|i mean|sort of|kind of|actually|basically|right)\b|\[pause[^\]]*\]/gi;

export function analyzeTranscriptFluency(transcript = '', durationSec = 0) {
  const clean = String(transcript || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const dur = Math.max(0, Number(durationSec) || 0);
  const wpm = dur > 0 && wordCount > 0 ? Math.round((wordCount / dur) * 60) : 0;
  const pauseMatches = clean.match(/\[pause[^\]]*\]|\.{3}/gi) || [];
  const fillerMatches = (clean.match(/\b(um+|uh+|er+|ah+|you know|i mean|sort of|kind of|actually|basically)\b/gi) || []).map(w => w.toLowerCase());
  const fillerCounts = {};
  fillerMatches.forEach(w => {
    fillerCounts[w] = (fillerCounts[w] || 0) + 1;
  });
  const topFillers = Object.entries(fillerCounts).map(([word, count]) => (count > 1 ? `${word} (×${count})` : word));
  const paceLabel =
    wpm === 0
      ? 'Chưa rõ nhịp nói'
      : wpm < 95
      ? 'Chậm - Cần tăng phản xạ nối ý'
      : wpm <= 165
      ? 'Nhịp độ lý tưởng IELTS'
      : 'Khá nhanh - Giữ ngắt nhịp tự nhiên';
  return {
    wordCount,
    wpm,
    pauseCount: pauseMatches.length,
    fillerCount: fillerMatches.length,
    fillerWords: topFillers,
    paceLabel
  };
}

export function buildTranscriptCorrectionSegments(transcript = '', fixes = []) {
  const text = String(transcript || '');
  const fixList = Array.isArray(fixes)
    ? fixes
        .map((f, idx) => ({
          idx,
          original: String(f?.original || '').trim(),
          corrected: String(f?.corrected || '').trim(),
          reason: String(f?.reason || '').trim(),
          criterion: String(f?.criterion || '').trim().toLowerCase()
        }))
        .filter(f => f.original && f.corrected)
    : [];

  if (!text || fixList.length === 0) {
    return {
      segments: text ? [{ type: 'text', text }] : [],
      unmatchedFixes: fixList
    };
  }

  const lowerText = text.toLowerCase();
  const candidates = [];
  const matchedIndices = new Set();

  fixList.forEach(fix => {
    const needle = fix.original.toLowerCase();
    let searchFrom = 0;
    while (searchFrom < lowerText.length) {
      const foundIdx = lowerText.indexOf(needle, searchFrom);
      if (foundIdx === -1) break;
      const beforeChar = foundIdx > 0 ? lowerText[foundIdx - 1] : ' ';
      const afterPos = foundIdx + needle.length;
      const afterChar = afterPos < lowerText.length ? lowerText[afterPos] : ' ';
      const startsClean = !/[a-z0-9]/i.test(beforeChar) || !/[a-z0-9]/i.test(needle[0]);
      const endsClean = !/[a-z0-9]/i.test(afterChar) || !/[a-z0-9]/i.test(needle[needle.length - 1]);
      if (startsClean && endsClean) {
        candidates.push({
          start: foundIdx,
          end: afterPos,
          matchedText: text.slice(foundIdx, afterPos),
          fix
        });
        break;
      }
      searchFrom = foundIdx + 1;
    }
  });

  candidates.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const accepted = [];
  let cursor = 0;
  candidates.forEach(cand => {
    if (cand.start >= cursor) {
      accepted.push(cand);
      matchedIndices.add(cand.fix.idx);
      cursor = cand.end;
    }
  });

  const segments = [];
  let pos = 0;
  accepted.forEach(cand => {
    if (cand.start > pos) {
      segments.push({ type: 'text', text: text.slice(pos, cand.start) });
    }
    segments.push({
      type: 'correction',
      matchedText: cand.matchedText,
      original: cand.fix.original,
      corrected: cand.fix.corrected,
      reason: cand.fix.reason,
      criterion: cand.fix.criterion || '',
      idx: cand.fix.idx
    });
    pos = cand.end;
  });
  if (pos < text.length) {
    segments.push({ type: 'text', text: text.slice(pos) });
  }

  return {
    segments,
    unmatchedFixes: fixList.filter(f => !matchedIndices.has(f.idx))
  };
}

export function buildFluencyHighlightSegments(transcript = '') {
  const text = String(transcript || '');
  if (!text) return [];
  const regex = new RegExp(FILLER_REGEX.source, 'gi');
  const segments = [];
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    segments.push({
      type: token.startsWith('[') ? 'pause' : 'filler',
      text: token
    });
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) });
  }
  return segments;
}

const GENERIC_EN_EXPLANATION_RE = /^(?:minor|small|slight|basic|simple|common|major)?\s*(?:grammatical|grammar|lexical|vocabulary|word\s*choice|fluency|coherence|pronunciation|spelling|syntax|article|preposition|tense)\s*(?:error|mistake|issue|slip|problem|flaw)s?[.!]?$/i;

export function sanitizeSpeakingExplanationVi(rawText = '', { exactText = '', correction = '', type = 'replace', criterion = '' } = {}) {
  const clean = String(rawText || '').trim();
  const isGenericEn = !clean || GENERIC_EN_EXPLANATION_RE.test(clean);
  if (!isGenericEn) return clean.slice(0, 320);

  const orig = String(exactText || '').trim();
  const corr = String(correction || '').trim();
  const lowerOrig = orig.toLowerCase();
  const lowerCorr = corr.toLowerCase();

  if (type === 'delete' || (!corr && orig)) {
    if (/^(um+|uh+|er+|erm|ah+|like|you know|actually|basically)$/i.test(lowerOrig)) {
      return `Từ đệm "${orig}" làm ngắt nhịp nói; nên bỏ để câu trôi chảy và tự nhiên hơn.`;
    }
    if (/^(a|an|the)$/i.test(lowerOrig)) {
      return `Thừa mạo từ "${orig}" trong ngữ cảnh này; nên bỏ để đúng ngữ pháp tiếng Anh.`;
    }
    return `Bỏ "${orig}" vì bị thừa/lặp trong câu, giúp diễn đạt gọn và tự nhiên hơn.`;
  }

  if (type === 'pronunciation') {
    return orig
      ? `Chú ý phát âm rõ âm cuối và trọng âm của từ "${orig}".`
      : 'Chú ý phát âm rõ âm cuối và ngữ điệu tự nhiên hơn.';
  }

  if (type === 'fluency') {
    return orig
      ? `Đoạn "${orig}" hơi ngập ngừng/ngắt ý; nên nối câu mượt hơn và giảm từ đệm.`
      : 'Cần giữ nhịp nói đều hơn và hạn chế ngập ngừng giữa câu.';
  }

  if (orig && corr) {
    if (lowerCorr === `${lowerOrig}s` || lowerCorr === `${lowerOrig}es`) {
      return `Thiếu đuôi -s/-es (chia động từ số ít hoặc danh từ số nhiều): sửa "${orig}" → "${corr}".`;
    }
    if (lowerOrig === `${lowerCorr}s` || lowerOrig === `${lowerCorr}es`) {
      return `Thừa đuôi -s/-es (chia sai số ít / số nhiều): sửa "${orig}" → "${corr}".`;
    }
    if (/^(is|are|was|were|am|has|have|do|does)$/.test(lowerOrig) && /^(is|are|was|were|am|has|have|do|does)$/.test(lowerCorr)) {
      return `Lỗi hòa hợp chủ ngữ – động từ hoặc thì: dùng "${corr}" thay vì "${orig}".`;
    }
    if (/^(in|on|at|to|for|with|of|about|by|from)$/.test(lowerOrig) || /^(in|on|at|to|for|with|of|about|by|from)$/.test(lowerCorr)) {
      return `Sai giới từ đi kèm cụm từ: dùng "${corr}" thay vì "${orig}".`;
    }
    if (/^(a|an|the)$/.test(lowerOrig) || /^(a|an|the)$/.test(lowerCorr)) {
      return `Lỗi mạo từ (a/an/the): dùng "${corr}" thay vì "${orig}".`;
    }
    if (criterion === 'lr' || criterion === 'lexical') {
      return `Từ "${orig}" chưa thật tự nhiên theo collocation; nâng cấp thành "${corr}" để tăng điểm Từ vựng.`;
    }
    return `Cần sửa "${orig}" thành "${corr}" để câu đúng ngữ pháp và tự nhiên hơn.`;
  }

  return 'Cần điều chỉnh lại cấu trúc diễn đạt cho đúng ngữ pháp và tự nhiên hơn.';
}

export function buildCriterionNextTimeTip(critKey, annotations = [], summary = '') {
  const list = Array.isArray(annotations) ? annotations : [];
  if (critKey === 'grammar') {
    const hasPluralOrS = list.some(a => {
      const o = String(a?.exactText || '').toLowerCase();
      const c = String(a?.correction || '').toLowerCase();
      return (o && c && (c === `${o}s` || c === `${o}es` || o === `${c}s` || o === `${c}es`)) || /số ít|số nhiều|đuôi -s/i.test(a?.explanation || '');
    });
    if (hasPluralOrS) return 'Sửa đuôi -s, số ít / số nhiều (chú ý phát âm rõ âm cuối)';
    const hasArticleOrPrep = list.some(a => /mạo từ|giới từ|a\/an\/the/i.test(a?.explanation || ''));
    if (hasArticleOrPrep) return 'Kiểm tra lại mạo từ (a/an/the) và giới từ đi kèm danh từ trước khi nói';
    return list.length > 0
      ? `Chú ý sửa lại lỗi ngữ pháp vừa gặp (VD: "${list[0].exactText}"${list[0].correction ? ` → "${list[0].correction}"` : ''})`
      : 'Giữ chắc chia thì, số ít / số nhiều và thêm 1–2 câu phức tự nhiên';
  }
  if (critKey === 'fluency') {
    const hasFiller = list.some(a => /\b(um|uh|er|like|you know)\b/i.test(a?.exactText || ''));
    if (hasFiller) return 'Giảm từ đệm (um/uh/like), thay bằng ngắt nghỉ ngắn tự nhiên giữa các ý';
    return 'Mở rộng câu trả lời theo cấu trúc Ý chính → Lý do → Ví dụ để tránh ngắt quãng';
  }
  if (critKey === 'lexical') {
    if (list[0]?.exactText && list[0]?.correction) {
      return `Thay cụm phổ thông "${list[0].exactText}" bằng "${list[0].correction}" và dùng collocation đúng ngữ cảnh`;
    }
    return 'Tránh lặp từ cơ bản (good, very, a lot); chèn 2–3 collocation tự nhiên theo chủ đề';
  }
  if (critKey === 'pronunciation') {
    if (list[0]?.exactText) {
      return `Luyện phát âm rõ từ "${list[0].exactText}"${list[0].ipa ? ` (${list[0].ipa})` : ''} và bật rõ âm cuối /s/, /t/, /d/`;
    }
    return 'Bật rõ âm cuối (/s/, /t/, /d/, /ed/) và nhấn trọng âm tự nhiên theo cụm từ';
  }
  return String(summary || '').trim().slice(0, 140);
}

function normalizeSingleAnnotation(ann, fallbackType = 'replace', criterion = '') {
  if (!ann || typeof ann !== 'object') return null;
  const exactText = String(ann.exactText || ann.original || '').trim();
  if (!exactText) return null;
  const rawType = String(ann.type || '').trim().toLowerCase();
  const correction = String(ann.correction ?? ann.corrected ?? '').trim();
  const type = ['delete', 'replace', 'pronunciation', 'fluency'].includes(rawType)
    ? rawType
    : fallbackType;
  return {
    exactText,
    contextBefore: String(ann.contextBefore || '').slice(-60),
    type,
    correction,
    ...(ann.ipa ? { ipa: String(ann.ipa).trim().slice(0, 80) } : {}),
    explanation: sanitizeSpeakingExplanationVi(ann.explanation || ann.reason || '', {
      exactText,
      correction,
      type,
      criterion
    })
  };
}

function buildQuestionAiDetail({
  transcriptText,
  hasAudio,
  acousticEngine,
  qBand,
  qCriteria,
  matched,
  grammarVocabularyFixes,
  sentenceImprovements = [],
  vocabularyUpgrades,
  fluencyMetrics,
  feedback,
  acousticForQ = null
}) {
  const rawCA = matched?.criteriaAnnotations && typeof matched.criteriaAnnotations === 'object'
    ? matched.criteriaAnnotations
    : {};

  const mapFixesForCriterion = (critCode, defaultType) =>
    (Array.isArray(grammarVocabularyFixes) ? grammarVocabularyFixes : [])
      .filter(f => String(f?.criterion || '').toLowerCase() === critCode)
      .map(f =>
        normalizeSingleAnnotation(
          {
            exactText: f.original,
            contextBefore: f.contextBefore || '',
            type: f.corrected ? defaultType : 'delete',
            correction: f.corrected || '',
            explanation: f.reason || ''
          },
          defaultType,
          critCode
        )
      )
      .filter(Boolean);

  const normalizeAnnList = (rawList, fallbackList, defaultType, critCode) => {
    const parsedList = Array.isArray(rawList)
      ? rawList.map(a => normalizeSingleAnnotation(a, defaultType, critCode)).filter(Boolean)
      : [];
    if (parsedList.length > 0) return parsedList.slice(0, 12);
    return fallbackList.slice(0, 12);
  };

  const azurePronAnns = Array.isArray(acousticForQ?.pronunciationAnnotations)
    ? acousticForQ.pronunciationAnnotations.map(a => normalizeSingleAnnotation(a, 'pronunciation', 'pr')).filter(Boolean)
    : [];

  const fluencyAnns = normalizeAnnList(
    rawCA.fluency?.annotations,
    mapFixesForCriterion('fc', 'fluency'),
    'fluency',
    'fc'
  );
  const lexicalAnns = normalizeAnnList(
    rawCA.lexical?.annotations,
    mapFixesForCriterion('lr', 'replace'),
    'replace',
    'lr'
  );
  const grammarAnns = normalizeAnnList(
    rawCA.grammar?.annotations,
    mapFixesForCriterion('gra', 'replace'),
    'replace',
    'gra'
  );
  const pronAnns = normalizeAnnList(
    rawCA.pronunciation?.annotations,
    azurePronAnns.length > 0 ? azurePronAnns : mapFixesForCriterion('pr', 'pronunciation'),
    'pronunciation',
    'pr'
  );

  const rawImp = matched?.improvedVersions && typeof matched.improvedVersions === 'object'
    ? matched.improvedVersions
    : {};
  const sampleText = String(rawImp.sample?.text || matched?.upgradedSample || '').trim();
  const naturalText = String(rawImp.natural?.text || matched?.naturalSample || sampleText).trim();
  const conciseText = String(rawImp.concise?.text || naturalText || sampleText).trim();
  const originalIdeaText = String(rawImp.originalIdea?.text || sampleText || naturalText).trim();

  const improvedVersions = {
    sample: { label: String(rawImp.sample?.label || 'Mẫu'), text: sampleText },
    concise: { label: String(rawImp.concise?.label || 'Gọn gàng'), text: conciseText },
    natural: { label: String(rawImp.natural?.label || 'Tự nhiên'), text: naturalText },
    originalIdea: { label: String(rawImp.originalIdea?.label || 'Giữ ý gốc'), text: originalIdeaText }
  };

  const rawCards = Array.isArray(matched?.vocabCards) ? matched.vocabCards : [];
  const vocabCards = [];
  const seenPhrases = new Set();
  const pushCard = (card) => {
    const phrase = String(card?.phrase || card?.upgraded || '').trim();
    if (!phrase) return;
    const key = phrase.toLowerCase();
    if (seenPhrases.has(key)) return;
    seenPhrases.add(key);
    vocabCards.push({
      phrase,
      meaningVi: String(card?.meaningVi || card?.meaning || '').trim() || 'Cụm từ ăn điểm Band cao',
      ipa: String(card?.ipa || '').trim(),
      example: String(card?.example || '').trim()
    });
  };
  rawCards.forEach(pushCard);
  (Array.isArray(vocabularyUpgrades) ? vocabularyUpgrades : []).forEach(pushCard);
  const boldHits = sampleText.match(/\*\*([^*]{2,60})\*\*/g) || [];
  boldHits.forEach(tok => {
    if (vocabCards.length < 6) {
      pushCard({ phrase: tok.slice(2, -2).trim(), meaningVi: 'Cụm từ / collocation nổi bật trong bài mẫu' });
    }
  });

  const prSummaryFallback = hasAudio
    ? (acousticForQ
        ? `Độ rõ phát âm đo trực tiếp từ audio: ${Math.round(acousticForQ.accuracyScore || 0)}/100 (ngữ điệu ${Math.round(acousticForQ.prosodyScore || 0)}/100).`
        : 'Đánh giá dựa trực tiếp trên file audio gốc của học viên (âm cuối, trọng âm và ngữ điệu).')
    : SPEAKING_AUDIO_MISSING_NOTE;

  const fluencySummary = String(rawCA.fluency?.summary || fluencyMetrics?.comment || fluencyMetrics?.paceNote || '').trim();
  const lexicalSummary = String(rawCA.lexical?.summary || '').trim();
  const grammarSummary = String(rawCA.grammar?.summary || feedback || '').trim();
  const pronSummary = String(rawCA.pronunciation?.summary || prSummaryFallback).trim();

  return {
    overallBand: qBand,
    hasAudio: Boolean(hasAudio),
    acousticEngine,
    verbatimTranscript: transcriptText,
    criteria: {
      fluency: {
        band: qCriteria.fc ?? qBand,
        summary: fluencySummary,
        nextTimeTip: String(rawCA.fluency?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('fluency', fluencyAnns, fluencySummary),
        annotations: fluencyAnns
      },
      lexical: {
        band: qCriteria.lr ?? qBand,
        summary: lexicalSummary,
        nextTimeTip: String(rawCA.lexical?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('lexical', lexicalAnns, lexicalSummary),
        annotations: lexicalAnns
      },
      grammar: {
        band: qCriteria.gra ?? qBand,
        summary: grammarSummary,
        nextTimeTip: String(rawCA.grammar?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('grammar', grammarAnns, grammarSummary),
        annotations: grammarAnns
      },
      pronunciation: {
        band: qCriteria.pr ?? qBand,
        summary: pronSummary,
        nextTimeTip: String(rawCA.pronunciation?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('pronunciation', pronAnns, pronSummary),
        annotations: pronAnns
      }
    },
    sentenceImprovements: Array.isArray(sentenceImprovements) ? sentenceImprovements : [],
    improvedVersions,
    vocabCards: vocabCards.slice(0, 6)
  };
}

export function normalizeSpeakingEvaluation({
  parsed,
  recordings = [],
  usedModel = 'gemini-audio',
  gradedMode = 'gemini_audio',
  acousticByQid = null,
  acousticAggregate = null
}) {
  const recList = Array.isArray(recordings) ? recordings : [];
  const parsedEvalList = Array.isArray(parsed?.questionEvaluations) ? parsed.questionEvaluations : [];
  const parsedEvalMap = new Map(parsedEvalList.map(ev => [String(ev?.questionId || ''), ev]));

  const quality = assessSpeakingInputQuality(recList, parsedEvalList);
  const totalMeaningfulAudio = quality.answeredQuestionCount;
  const globalCap = quality.maxBandCap;
  const prCap = quality.prMaxCap;
  const audioMissingNote = !quality.hasAnyAudioBinary && globalCap > 0 ? SPEAKING_AUDIO_MISSING_NOTE : '';
  const acousticEngine = !quality.hasAnyAudioBinary
    ? 'transcript_only'
    : acousticAggregate
    ? 'azure_hybrid'
    : 'gemini_multimodal';

  const capCriterionBand = (val, limit = globalCap, floorMin = 0) => {
    if (limit <= 0) return 0;
    const intLimit = Math.max(0, Math.floor(Number(limit) + 1e-9));
    if (intLimit <= 0) return 0;
    const rounded = roundSpeakingCriterionBand(val);
    if (rounded <= 0) return floorMin > 0 ? Math.min(floorMin, intLimit) : 0;
    const floored = floorMin > 0 ? Math.max(floorMin, rounded) : rounded;
    return Math.min(floored, intLimit);
  };

  const capOverallBand = (val, limit = globalCap) => {
    const rounded = roundSpeakingBand(val);
    if (limit <= 0) return 0;
    return Math.min(rounded, roundSpeakingBand(limit));
  };

  // Floor at Band 4 for substantive valid responses so harsh model runs never collapse a real answer to 2.5/3.0
  const globalCriterionFloor = totalMeaningfulAudio > 0 && !quality.strictCapApplied && quality.substantiveEnglishCount > 0 ? 4 : 0;

  const rawCrit = parsed?.criteria || {};
  const fallbackBaseFc = capCriterionBand(rawCrit.fc ?? parsed?.overallBand ?? 0, globalCap, globalCriterionFloor);
  const fallbackBaseLr = capCriterionBand(rawCrit.lr ?? parsed?.overallBand ?? 0, globalCap, globalCriterionFloor);
  const fallbackBaseGra = capCriterionBand(rawCrit.gra ?? parsed?.overallBand ?? 0, globalCap, globalCriterionFloor);
  const fallbackBasePr = capCriterionBand(rawCrit.pr ?? parsed?.overallBand ?? 0, prCap, globalCriterionFloor);

  const questionEvaluations = recList.map((rec, idx) => {
    const qid = String(rec.questionId || `q_${idx + 1}`);
    const matched = parsedEvalMap.get(qid) || parsedEvalList[idx] || {};
    const acousticForQ = acousticByQid instanceof Map ? acousticByQid.get(qid) : acousticByQid?.[qid] || null;
    const qCapInfo = quality.perQuestionCaps.get(qid) || {
      maxCap: globalCap,
      reason: '',
      speechStatus: globalCap <= 0 ? 'no_speech' : 'valid_english'
    };
    const speechStatus = qCapInfo.speechStatus || 'valid_english';
    // CRITICAL: Decouple per-question cap from multi-question global cap so silent/Vietnamese answers
    // on other questions NEVER crush a valid English answer down to 2.0!
    const effectiveQCap = recList.length === 1 ? Math.min(globalCap, qCapInfo.maxCap) : qCapInfo.maxCap;
    const effectiveQPrCap = rec.hasAudioBinary ? effectiveQCap : Math.min(effectiveQCap, 5);
    const hasSpokenInput =
      effectiveQCap > 0 &&
      speechStatus !== 'no_speech' &&
      speechStatus !== 'non_english' &&
      (Number(rec.durationSec) || 0) >= 1 &&
      (rec.hasAudioBinary || String(matched.transcript || rec.clientTranscript || '').trim().length >= 3);
    const qCriterionFloor = hasSpokenInput && speechStatus === 'valid_english' && effectiveQCap >= 9.0 ? 4 : 0;

    const rawQCrit = matched.criteria || {};
    let qCriteria = hasSpokenInput
      ? {
          fc: capCriterionBand(rawQCrit.fc ?? matched.band ?? fallbackBaseFc, effectiveQCap, qCriterionFloor),
          lr: capCriterionBand(rawQCrit.lr ?? matched.band ?? fallbackBaseLr, effectiveQCap, qCriterionFloor),
          gra: capCriterionBand(rawQCrit.gra ?? matched.band ?? fallbackBaseGra, effectiveQCap, qCriterionFloor),
          pr: capCriterionBand(rawQCrit.pr ?? matched.band ?? fallbackBasePr, effectiveQPrCap, qCriterionFloor)
        }
      : { fc: 0, lr: 0, gra: 0, pr: 0 };
    if (hasSpokenInput && rec.hasAudioBinary) {
      if (acousticForQ?.mappedPronunBand > 0) {
        qCriteria.pr = capCriterionBand(
          qCriteria.pr > 0 ? acousticForQ.mappedPronunBand * 0.65 + qCriteria.pr * 0.35 : acousticForQ.mappedPronunBand,
          effectiveQCap,
          qCriterionFloor
        );
      }
      if (acousticForQ?.mappedFluencyBand > 0) {
        qCriteria.fc = capCriterionBand(
          qCriteria.fc > 0 ? acousticForQ.mappedFluencyBand * 0.45 + qCriteria.fc * 0.55 : acousticForQ.mappedFluencyBand,
          effectiveQCap,
          qCriterionFloor
        );
      }
      if (qCriteria.fc < 6 || qCriteria.lr < 6 || qCriteria.gra < 6) {
        qCriteria.pr = Math.min(qCriteria.pr, 7);
      }
    }
    const qAvg = roundSpeakingBand((qCriteria.fc + qCriteria.lr + qCriteria.gra + qCriteria.pr) / 4);
    const qBand = hasSpokenInput ? capOverallBand(qAvg > 0 ? qAvg : (matched.band ?? 0), effectiveQCap) : 0;

    const rawMatchedTx = String(matched.transcript || acousticForQ?.transcript || rec.clientTranscript || '').trim();
    const transcriptText =
      speechStatus === 'no_speech'
        ? '(Không thu được giọng nói — kiểm tra lại micro)'
        : speechStatus === 'non_english'
        ? (!rawMatchedTx || NOISE_TRANSCRIPT_PATTERN.test(rawMatchedTx)
            ? '(Câu trả lời bằng tiếng Việt / chưa trả lời bằng tiếng Anh)'
            : rawMatchedTx)
        : (rawMatchedTx || '(Đã ghi âm giọng nói)');

    const computedFluency = analyzeTranscriptFluency(transcriptText, rec.durationSec);
    const rawFm = matched.fluencyMetrics && typeof matched.fluencyMetrics === 'object' ? matched.fluencyMetrics : {};
    const fluencyMetrics = {
      wpm: Number(rawFm.wpm) || computedFluency.wpm,
      fillerCount: Number(rawFm.fillerCount ?? computedFluency.fillerCount) || 0,
      pauseCount: Number(rawFm.pauseCount ?? computedFluency.pauseCount) || 0,
      fillerWords: Array.isArray(rawFm.fillerWords) && rawFm.fillerWords.length > 0
        ? rawFm.fillerWords.map(w => String(w || '').trim()).filter(Boolean).slice(0, 8)
        : computedFluency.fillerWords,
      paceNote: String(rawFm.paceNote || rawFm.paceLabel || computedFluency.paceLabel).trim(),
      comment: String(rawFm.comment || '').trim()
    };

    const vocabularyUpgrades = Array.isArray(matched.vocabularyUpgrades)
      ? matched.vocabularyUpgrades
          .filter(v => v && (v.basic || v.upgraded))
          .slice(0, 5)
          .map(v => ({
            basic: String(v.basic || '').trim(),
            upgraded: String(v.upgraded || '').trim(),
            ipa: String(v.ipa || '').trim(),
            meaning: String(v.meaning || '').trim()
          }))
      : [];

    let qFeedbackWithCap = '';
    if (speechStatus === 'non_english') {
      qFeedbackWithCap = `${SPEAKING_NON_ENGLISH_REASON} (0.0).`;
    } else if (speechStatus === 'no_speech') {
      qFeedbackWithCap = `${SPEAKING_NO_SPEECH_REASON} (0.0).`;
    } else {
      const baseQFeedback = String(
        matched.feedback || 'Câu trả lời đã được đánh giá theo chuẩn giám khảo IELTS thực tế.'
      ).trim();
      qFeedbackWithCap =
        qCapInfo.reason && effectiveQCap <= 3.0 && !baseQFeedback.includes(qCapInfo.reason)
          ? `${baseQFeedback} [${qCapInfo.reason} → giới hạn tối đa Band ${effectiveQCap.toFixed(1)}]`
          : baseQFeedback;
    }

    const inferFixCriterion = (fixObj) => {
      const explicit = String(fixObj?.criterion || '').trim().toLowerCase();
      if (['fc', 'lr', 'gra', 'pr'].includes(explicit)) return explicit;
      const text = `${fixObj?.original || ''} ${fixObj?.reason || ''}`.toLowerCase();
      if (/\b(um|uh|er|erm|pause|ngập ngừng|lặp từ|trôi chảy|mạch lạc|nối ý)\b/.test(text)) return 'fc';
      if (/\b(phát âm|âm cuối|trọng âm|ngữ điệu|pronunciation|stress|intonation)\b/.test(text)) return 'pr';
      if (/\b(collocation|từ vựng|word choice|tự nhiên hơn|lặp từ|paraphrase|lexical)\b/.test(text)) return 'lr';
      return 'gra';
    };

    const sentenceImprovements = Array.isArray(matched.sentenceImprovements)
      ? matched.sentenceImprovements
          .filter(s => s && (s.original || s.improved))
          .slice(0, 5)
          .map(s => ({
            original: String(s.original || '').trim(),
            improved: String(s.improved || '').trim(),
            reason: String(s.reason || '').trim()
          }))
      : [];

    const normalizedFixes = Array.isArray(matched.grammarVocabularyFixes)
      ? matched.grammarVocabularyFixes
          .filter(f => f && (f.original || f.corrected))
          .slice(0, 10)
          .map(f => {
            const crit = inferFixCriterion(f);
            const orig = String(f.original || '').trim();
            const corr = String(f.corrected || '').trim();
            return {
              original: orig,
              corrected: corr,
              reason: sanitizeSpeakingExplanationVi(f.reason || '', {
                exactText: orig,
                correction: corr,
                type: corr ? 'replace' : 'delete',
                criterion: crit
              }),
              criterion: crit
            };
          })
      : [];

    const aiDetail = buildQuestionAiDetail({
      transcriptText,
      hasAudio: Boolean(rec.hasAudioBinary),
      acousticEngine: rec.hasAudioBinary ? (acousticForQ ? 'azure_hybrid' : 'gemini_multimodal') : 'transcript_only',
      qBand,
      qCriteria,
      matched,
      grammarVocabularyFixes: normalizedFixes,
      sentenceImprovements,
      vocabularyUpgrades,
      fluencyMetrics,
      feedback: qFeedbackWithCap,
      acousticForQ
    });

    return {
      questionId: rec.questionId,
      part: rec.part || 1,
      prompt: rec.prompt || '',
      speechStatus,
      transcript: transcriptText,
      isInvalidSpeech: Boolean(speechStatus === 'no_speech' || speechStatus === 'non_english' || speechStatus === 'gibberish' || effectiveQCap <= 2.5),
      isOffTopic: Boolean(matched.isOffTopic || speechStatus === 'off_topic'),
      band: qBand,
      criteria: qCriteria,
      fluencyMetrics,
      feedback: qFeedbackWithCap,
      grammarVocabularyFixes: normalizedFixes,
      sentenceImprovements,
      vocabularyUpgrades,
      upgradedSample: aiDetail.improvedVersions.sample.text || String(matched.upgradedSample || '').trim(),
      naturalSample: aiDetail.improvedVersions.natural.text || String(matched.naturalSample || '').trim(),
      improvedVersions: aiDetail.improvedVersions,
      vocabCards: aiDetail.vocabCards,
      aiDetail
    };
  });

  // Compute global 4 integer criteria cleanly from evaluated questions (avoiding 2.0 collapse when some questions were silent/Vietnamese)
  // AND enforce a fair Speaking Overall completeness ceiling when a candidate skips most questions (prevents gaming 1-2 Qs -> Band 7.0).
  const scoredValidQs = questionEvaluations.filter(q => q.speechStatus === 'valid_english' && q.band > 0);
  const scoredAnyQs = questionEvaluations.filter(q => q.band > 0);

  let fc = 0;
  let lr = 0;
  let gra = 0;
  let pr = 0;
  let validEnglishSummary = null;
  let completenessCapBand = 9.0;
  let completenessCapApplied = false;

  if (totalMeaningfulAudio === 0 || globalCap === 0) {
    fc = 0;
    lr = 0;
    gra = 0;
    pr = 0;
  } else if (recList.length > 1 && scoredValidQs.length > 0) {
    const meanOf = key =>
      scoredValidQs.reduce((sum, q) => sum + (Number(q?.criteria?.[key]) || 0), 0) / scoredValidQs.length;
    const rawValidFc = capCriterionBand(meanOf('fc'), globalCap, globalCriterionFloor);
    const rawValidLr = capCriterionBand(meanOf('lr'), globalCap, globalCriterionFloor);
    const rawValidGra = capCriterionBand(meanOf('gra'), globalCap, globalCriterionFloor);
    let rawValidPr = capCriterionBand(meanOf('pr'), prCap, globalCriterionFloor);
    if (quality.hasAnyAudioBinary && (rawValidFc < 6 || rawValidLr < 6 || rawValidGra < 6)) {
      rawValidPr = Math.min(rawValidPr, 7);
    }
    const validAvgBand = roundSpeakingBand((rawValidFc + rawValidLr + rawValidGra + rawValidPr) / 4);
    const validRatio = recList.length > 0 ? scoredValidQs.length / recList.length : 1;

    // Anti-gaming completeness ceiling ONLY on multi-question tests (>= 4 questions) when < 50% answered in English.
    // Individual valid English questions keep their exact authentic scores (4-8); only Speaking Tổng is capped proportionally.
    if (recList.length >= 4 && validRatio < 0.5) {
      if (validRatio < 0.15) completenessCapBand = 3.0;
      else if (validRatio < 0.3) completenessCapBand = 4.0;
      else completenessCapBand = 5.0;
    }

    const effectiveOverallLimit = Math.min(globalCap, completenessCapBand);
    completenessCapApplied = completenessCapBand < 9.0 && validAvgBand > completenessCapBand;

    fc = completenessCapBand < 9.0 ? capCriterionBand(rawValidFc, effectiveOverallLimit, 0) : rawValidFc;
    lr = completenessCapBand < 9.0 ? capCriterionBand(rawValidLr, effectiveOverallLimit, 0) : rawValidLr;
    gra = completenessCapBand < 9.0 ? capCriterionBand(rawValidGra, effectiveOverallLimit, 0) : rawValidGra;
    pr = completenessCapBand < 9.0 ? capCriterionBand(rawValidPr, Math.min(prCap, effectiveOverallLimit), 0) : rawValidPr;

    validEnglishSummary = {
      validCount: scoredValidQs.length,
      totalCount: recList.length,
      validRatio: Number(validRatio.toFixed(3)),
      avgBand: validAvgBand,
      avgCriteria: { fc: rawValidFc, lr: rawValidLr, gra: rawValidGra, pr: rawValidPr },
      completenessCapApplied,
      completenessCapBand: completenessCapBand < 9.0 ? completenessCapBand : null
    };
  } else if (recList.length > 1 && scoredAnyQs.length > 0) {
    const meanOf = key =>
      scoredAnyQs.reduce((sum, q) => sum + (Number(q?.criteria?.[key]) || 0), 0) / scoredAnyQs.length;
    fc = capCriterionBand(meanOf('fc'), globalCap, 0);
    lr = capCriterionBand(meanOf('lr'), globalCap, 0);
    gra = capCriterionBand(meanOf('gra'), globalCap, 0);
    pr = capCriterionBand(meanOf('pr'), prCap, 0);
  } else {
    fc = fallbackBaseFc;
    lr = fallbackBaseLr;
    gra = fallbackBaseGra;
    pr = fallbackBasePr;
  }

  // Hybrid calibration: blend Azure acoustic metrics when present & apply cross-criterion realism cap (PR <= 7 if any other < 6)
  const effectiveGlobalLimit = Math.min(globalCap, completenessCapBand);
  const effectiveGlobalFloor = completenessCapBand < 9.0 ? 0 : globalCriterionFloor;
  if (totalMeaningfulAudio > 0 && effectiveGlobalLimit > 0 && quality.hasAnyAudioBinary) {
    if (acousticAggregate?.mappedPronunBand > 0) {
      pr = capCriterionBand(
        pr > 0 ? acousticAggregate.mappedPronunBand * 0.65 + pr * 0.35 : acousticAggregate.mappedPronunBand,
        effectiveGlobalLimit,
        effectiveGlobalFloor
      );
    }
    if (acousticAggregate?.mappedFluencyBand > 0) {
      fc = capCriterionBand(
        fc > 0 ? acousticAggregate.mappedFluencyBand * 0.45 + fc * 0.55 : acousticAggregate.mappedFluencyBand,
        effectiveGlobalLimit,
        effectiveGlobalFloor
      );
    }
    if (fc < 6 || lr < 6 || gra < 6) {
      pr = Math.min(pr, 7);
    }
  }

  const avgCriteria = roundSpeakingBand((fc + lr + gra + pr) / 4);
  const rawOverall = Number(parsed?.overallBand);
  const overallBand =
    totalMeaningfulAudio === 0 || effectiveGlobalLimit === 0
      ? 0
      : capOverallBand(avgCriteria > 0 ? avgCriteria : roundSpeakingBand(rawOverall), effectiveGlobalLimit);

  const rawEvidence = parsed?.criteriaEvidence && typeof parsed.criteriaEvidence === 'object' ? parsed.criteriaEvidence : {};
  const criteriaEvidence = {
    fc: String(rawEvidence.fc || '').trim(),
    lr: String(rawEvidence.lr || '').trim(),
    gra: String(rawEvidence.gra || '').trim(),
    pr: String(rawEvidence.pr || '').trim() || audioMissingNote
  };

  let overallFeedback = String(
    parsed?.overallFeedback ||
      (overallBand === 0
        ? quality.reasonVi || `${SPEAKING_NO_SPEECH_REASON}. Hãy kiểm tra micro và trả lời bằng tiếng Anh trước khi nộp.`
        : 'Bài nói đã được AI chấm theo chuẩn giám khảo IELTS thực tế (4 tiêu chí số nguyên, tổng làm tròn mốc 0.5).')
  ).trim();
  if (quality.strictCapApplied && quality.reasonVi && !overallFeedback.includes(quality.reasonVi)) {
    overallFeedback = `[Giới hạn trần điểm nghiêm khắc] ${quality.reasonVi}\n\n${overallFeedback}`;
  } else if (
    quality.substantiveEnglishCount > 0 &&
    (quality.nonEnglishCount > 0 || quality.noSpeechCount > 0 || completenessCapApplied)
  ) {
    const partialParts = [];
    if (quality.nonEnglishCount > 0) {
      partialParts.push(`${quality.nonEnglishCount} câu phát hiện tiếng Việt / không phải tiếng Anh (0.0)`);
    }
    if (quality.noSpeechCount > 0) {
      partialParts.push(`${quality.noSpeechCount} câu không thu được giọng nói (0.0)`);
    }
    const validAvgInfo = validEnglishSummary
      ? ` Điểm trung bình riêng ${validEnglishSummary.validCount}/${validEnglishSummary.totalCount} câu nói tiếng Anh hợp lệ: Band ${validEnglishSummary.avgBand.toFixed(1)} (FC ${validEnglishSummary.avgCriteria.fc} · LR ${validEnglishSummary.avgCriteria.lr} · GRA ${validEnglishSummary.avgCriteria.gra} · PR ${validEnglishSummary.avgCriteria.pr}).`
      : '';
    const capInfo =
      completenessCapApplied && validEnglishSummary
        ? ` Do chỉ hoàn thành ${Math.round(validEnglishSummary.validRatio * 100)}% số câu bằng tiếng Anh (${validEnglishSummary.validCount}/${validEnglishSummary.totalCount} câu), điểm Speaking Tổng được giới hạn công bằng tối đa Band ${completenessCapBand.toFixed(1)} (giáo viên vẫn xem được điểm thực từng câu và có thể điều chỉnh thủ công nếu cần).`
        : '';
    const partialNote = `Lưu ý phân loại chi tiết: ${quality.substantiveEnglishCount}/${recList.length} câu trả lời tiếng Anh hợp lệ được chấm sát chuẩn giám khảo${partialParts.length > 0 ? ` (${partialParts.join('; ')})` : ''}.${validAvgInfo}${capInfo}`;
    if (!overallFeedback.includes('Lưu ý phân loại chi tiết:')) {
      overallFeedback = `${partialNote}\n\n${overallFeedback}`;
    }
  }
  if (audioMissingNote && !overallFeedback.includes('transcript chữ')) {
    overallFeedback = `${overallFeedback}\n\n${audioMissingNote}`;
  }

  const strengths =
    overallBand <= 3.0
      ? []
      : Array.isArray(parsed?.strengths)
      ? parsed.strengths.map(s => String(s || '').trim()).filter(Boolean)
      : [];
  const improvements = Array.isArray(parsed?.improvements)
    ? parsed.improvements.map(s => String(s || '').trim()).filter(Boolean)
    : [];
  if (quality.strictCapApplied && quality.reasonVi && !improvements.some(it => it.includes(quality.reasonVi))) {
    improvements.unshift(quality.reasonVi);
  }
  if (audioMissingNote && !improvements.some(it => it.includes('Pronunciation'))) {
    improvements.push(audioMissingNote);
  }

  const primaryQDetail = questionEvaluations.find(q => q?.aiDetail?.verbatimTranscript)?.aiDetail || questionEvaluations[0]?.aiDetail || null;
  const aggregatedVocabCards = [];
  const seenGlobalPhrases = new Set();
  questionEvaluations.forEach(q => {
    (q?.vocabCards || []).forEach(c => {
      const k = String(c?.phrase || '').toLowerCase();
      if (k && !seenGlobalPhrases.has(k) && aggregatedVocabCards.length < 6) {
        seenGlobalPhrases.add(k);
        aggregatedVocabCards.push(c);
      }
    });
  });

  const aiSpeakingDetail = {
    overallBand,
    hasAudio: quality.hasAnyAudioBinary,
    acousticEngine,
    verbatimTranscript: primaryQDetail?.verbatimTranscript || questionEvaluations.map(q => q.transcript).filter(Boolean).join('\n\n'),
    criteria: {
      fluency: {
        band: fc,
        summary: criteriaEvidence.fc || primaryQDetail?.criteria?.fluency?.summary || '',
        annotations: primaryQDetail?.criteria?.fluency?.annotations || []
      },
      lexical: {
        band: lr,
        summary: criteriaEvidence.lr || primaryQDetail?.criteria?.lexical?.summary || '',
        annotations: primaryQDetail?.criteria?.lexical?.annotations || []
      },
      grammar: {
        band: gra,
        summary: criteriaEvidence.gra || primaryQDetail?.criteria?.grammar?.summary || '',
        annotations: primaryQDetail?.criteria?.grammar?.annotations || []
      },
      pronunciation: {
        band: pr,
        summary: criteriaEvidence.pr || primaryQDetail?.criteria?.pronunciation?.summary || audioMissingNote,
        annotations: primaryQDetail?.criteria?.pronunciation?.annotations || []
      }
    },
    improvedVersions: primaryQDetail?.improvedVersions || {
      sample: { label: 'Mẫu', text: '' },
      concise: { label: 'Gọn gàng', text: '' },
      natural: { label: 'Tự nhiên', text: '' },
      originalIdea: { label: 'Giữ ý gốc', text: '' }
    },
    vocabCards: aggregatedVocabCards,
    questions: questionEvaluations.map(q => ({
      questionId: q.questionId,
      part: q.part,
      prompt: q.prompt,
      ...(q.aiDetail || {})
    }))
  };

  return {
    overallBand,
    criteria: { fc, lr, gra, pr },
    criteriaEvidence,
    overallFeedback,
    strengths,
    improvements,
    questionEvaluations,
    aiSpeakingDetail,
    strictCapApplied: quality.strictCapApplied || completenessCapApplied,
    strictCapReason:
      quality.reasonVi ||
      (completenessCapApplied && validEnglishSummary
        ? `Hoàn thành ${validEnglishSummary.validCount}/${validEnglishSummary.totalCount} câu tiếng Anh (${Math.round(validEnglishSummary.validRatio * 100)}%) → giới hạn Speaking Tổng tối đa Band ${completenessCapBand.toFixed(1)} (TB riêng các câu tiếng Anh: Band ${validEnglishSummary.avgBand.toFixed(1)}).`
        : ''),
    validEnglishSummary,
    hasAudioBinary: quality.hasAnyAudioBinary,
    acousticEngine,
    audioMissingNote,
    _usedModel: usedModel,
    _gradedMode: quality.hasAnyAudioBinary
      ? (acousticEngine === 'azure_hybrid' ? 'azure_hybrid' : gradedMode)
      : (gradedMode === 'gemini_audio' ? 'gemini_transcript_only' : gradedMode)
  };
}

/**
 * Fallback evaluator when no Gemini API Key is configured or offline:
 * Strictly calibrated (conservative ceiling <= 5.5, hard cap 0.0-3.0 on short/junk/gibberish)
 * to avoid ever inflating scores without real AI audio review.
 */
export function simulateAISpeakingGrading({ testTitle = '', partMode = 'full', recordings = [], fallbackReason = '' }) {
  const recList = Array.isArray(recordings) ? recordings : [];
  const cleanFallbackReason = String(fallbackReason || '').trim();
  const validRecs = recList.filter(r => (Number(r.durationSec) || 0) >= 1 && (r.hasAudioBinary || Boolean(r.audioUrl) || String(r.clientTranscript || '').trim().length > 0));

  if (validRecs.length === 0) {
    return normalizeSpeakingEvaluation({
      recordings: recList,
      usedModel: 'built-in-speaking-guard',
      gradedMode: 'fallback',
      parsed: {
        overallBand: 0,
        criteria: { fc: 0, lr: 0, gra: 0, pr: 0 },
        overallFeedback: 'Chưa phát hiện file ghi âm hoặc nội dung nói hợp lệ → Band Speaking 0.0. Hãy bật Micro và trả lời câu hỏi trước khi nộp.',
        strengths: [],
        improvements: ['Cho phép trình duyệt truy cập Micro và nói đủ độ dài câu trả lời (15–30s cho Part 1, 1–2 phút cho Part 2).'],
        questionEvaluations: recList.map(r => ({
          questionId: r.questionId,
          transcript: '(Chưa thu âm)',
          isInvalidSpeech: true,
          band: 0,
          feedback: 'Câu hỏi này chưa có bản thu âm.',
          grammarVocabularyFixes: [],
          upgradedSample: ''
        }))
      }
    });
  }

  let totalWords = 0;
  let totalSec = 0;
  const uniqueLexicon = new Set();
  const advancedConnectors = ['furthermore', 'moreover', 'however', 'nevertheless', 'personally', 'honestly', 'significantly', 'memorable', 'beneficial', 'consequently', 'nowadays', 'especially', 'definitely', 'actually', 'occasionally'];
  let connectorHits = 0;

  const qEvals = recList.map(rec => {
    const dur = Math.max(0, Number(rec.durationSec) || 0);
    const rawTx = String(rec.clientTranscript || '').trim();
    const meaningfulWords = extractMeaningfulSpeakingWords(rawTx);
    const rawWords = rawTx ? rawTx.split(/\s+/).filter(Boolean) : [];
    const hasRecording = dur >= 1 && (rec.hasAudioBinary || Boolean(rec.audioUrl) || rawWords.length > 0);
    if (!hasRecording) {
      return {
        questionId: rec.questionId,
        transcript: '(Chưa thu âm)',
        isInvalidSpeech: true,
        band: 0,
        feedback: 'Chưa có bản thu âm cho câu này → Band 0.0.',
        grammarVocabularyFixes: [],
        upgradedSample: ''
      };
    }

    totalSec += dur;
    totalWords += meaningfulWords.length;
    meaningfulWords.forEach(clean => {
      if (clean.length > 2) uniqueLexicon.add(clean);
      if (advancedConnectors.includes(clean)) connectorHits++;
    });

    // Realistic conservative heuristic (whole-integer criteria; never drops substantive answers below 4)
    let qBand = 2;
    if (rawWords.length > 0) {
      if (meaningfulWords.length < 4) qBand = 2;
      else if (meaningfulWords.length < 15) qBand = 3;
      else if (meaningfulWords.length >= 60 && dur >= 30) qBand = 6;
      else if (meaningfulWords.length >= 30 && dur >= 18) qBand = 5;
      else qBand = 5;
    } else {
      qBand = dur >= 45 ? 5 : dur >= 15 ? 5 : dur >= 6 ? 4 : 2;
    }

    const fm = analyzeTranscriptFluency(rawTx, dur);
    if (fm.fillerCount >= 6 && qBand > 4) qBand -= 1;

    const wpm = dur > 0 && rawWords.length > 0 ? Math.round((rawWords.length / dur) * 60) : null;
    const heuristicFixes = [];
    const heuristicRules = [
      { pat: /\bvery\s+like\b/i, rep: 'really enjoy', why: "Dịch word-by-word từ tiếng Việt; không dùng 'very' đứng trước động từ 'like'." },
      { pat: /\ba\s+lot\s+of\b/i, rep: 'a wide variety of', why: "Từ lặp phổ biến; nên thay bằng collocation học thuật tự nhiên hơn." },
      { pat: /\bvery\s+good\b/i, rep: 'exceptionally beneficial', why: "Tránh lặp 'very good'; dùng tính từ mạnh chính xác ngữ cảnh." },
      { pat: /\bmore\s+easy\b/i, rep: 'much easier', why: "Sai ngữ pháp so sánh hơn: dùng 'easier', không dùng 'more easy'." },
      { pat: /\bmore\s+better\b/i, rep: 'far better', why: "Sai ngữ pháp: không ghép 'more' trước 'better'." },
      { pat: /\bgo\s+to\s+travel\b/i, rep: 'travel / go on a trip', why: "Lỗi Vietlish dịch word-by-word; dùng 'travel' hoặc 'go on a trip'." }
    ];
    if (rawTx) {
      heuristicRules.forEach(rule => {
        const m = rawTx.match(rule.pat);
        if (m) {
          heuristicFixes.push({ original: m[0], corrected: rule.rep, reason: rule.why });
        }
      });
    }
    const minValidCrit = meaningfulWords.length >= 15 || (rawWords.length === 0 && dur >= 6) ? 4 : 2;
    const qCrit = {
      fc: roundSpeakingCriterionBand(Math.max(minValidCrit, qBand)),
      lr: roundSpeakingCriterionBand(Math.max(minValidCrit, qBand)),
      gra: roundSpeakingCriterionBand(Math.max(minValidCrit, qBand - (heuristicFixes.length >= 2 ? 1 : 0))),
      pr: roundSpeakingCriterionBand(Math.max(minValidCrit, rec.hasAudioBinary ? Math.min(6, qBand) : Math.min(5, qBand)))
    };
    return {
      questionId: rec.questionId,
      transcript: rawTx || `(Đã lưu file ghi âm ${Math.round(dur)}s - chờ Gemini API Key để chép lời chính xác)`,
      band: roundSpeakingBand((qCrit.fc + qCrit.lr + qCrit.gra + qCrit.pr) / 4),
      criteria: qCrit,
      fluencyMetrics: {
        ...fm,
        comment: rawTx
          ? `Ghi nhận ~${fm.wpm || 0} từ/phút (${fm.paceLabel}).${fm.fillerCount > 0 ? ` Có ${fm.fillerCount} từ đệm/ngập ngừng (${fm.fillerWords.join(', ')}).` : ' Chưa phát hiện từ đệm thừa lớn trong bản nháp.'}`
          : 'Nhập Google Gemini API Key để AI nghe trực tiếp nhịp điệu, phát âm & điểm ngừng thực tế trong file âm thanh.'
      },
      feedback: rawWords.length > 0
        ? `Ghi âm ${Math.round(dur)}s (${meaningfulWords.length} từ có nghĩa${wpm ? `, ~${wpm} từ/phút` : ''}). ${
            meaningfulWords.length >= 25
              ? cleanFallbackReason
                ? `Điểm dự phòng được chấm thận trọng do lỗi kết nối AI (${cleanFallbackReason}). Bấm "AI Chấm Lại" để chấm sâu.`
                : 'Điểm dự phòng được chấm thận trọng; cần cấu hình API Key AI (OpenRouter / Gemini) trên máy chủ để chấm sâu ngữ pháp, collocation và phát âm.'
              : 'Câu trả lời quá ngắn/ít từ có nghĩa nên bị trừ nặng theo chuẩn giám khảo nghiêm khắc.'
          }`
        : `Đã lưu file ghi âm (${Math.round(dur)} giây). Chấm dự phòng thận trọng theo thời lượng${cleanFallbackReason ? ` (${cleanFallbackReason})` : ' vì chưa có transcript/AI Audio'}.`,
      grammarVocabularyFixes: heuristicFixes,
      sentenceImprovements: [],
      vocabularyUpgrades: [],
      upgradedSample: cleanFallbackReason
        ? `Không thể tạo bài mẫu AI do lỗi tạm thời (${cleanFallbackReason}). Vui lòng bấm "AI Chấm Lại".`
        : 'Cấu hình API Key AI (OpenRouter / Gemini) trong Tài khoản Giáo viên để AI chấm sâu, sửa từng lỗi và gợi ý bài mẫu nâng band.',
      naturalSample: ''
    };
  });

  const nonZeroBands = qEvals.map(e => e.band).filter(b => b > 0);
  const avgQBand = nonZeroBands.length > 0 ? nonZeroBands.reduce((s, b) => s + b, 0) / nonZeroBands.length : 0;
  const completenessFactor = recList.length > 0 ? validRecs.length / recList.length : 1;
  const hasAnyAudio = recList.some(r => r.hasAudioBinary);
  const fc = roundSpeakingCriterionBand(Math.min(6, avgQBand * (0.8 + 0.2 * completenessFactor)));
  const lr = roundSpeakingCriterionBand(Math.min(6, avgQBand + (uniqueLexicon.size >= 40 && connectorHits >= 2 ? 0.5 : 0)));
  const gra = roundSpeakingCriterionBand(Math.min(6, Math.max(0, avgQBand - (totalWords > 0 && totalWords < 25 ? 0.5 : 0))));
  const pr = roundSpeakingCriterionBand(Math.min(hasAnyAudio ? 6 : 5, avgQBand));
  const overall = roundSpeakingBand((fc + lr + gra + pr) / 4);

  return normalizeSpeakingEvaluation({
    recordings: recList,
    usedModel: 'built-in-speaking-heuristic',
    gradedMode: 'fallback',
    parsed: {
      overallBand: overall,
      criteria: { fc, lr, gra, pr },
      overallFeedback: `[Đánh Giá Speaking Dự Phòng - Chuẩn Nghiêm Khắc]: Đã lưu ${validRecs.length}/${recList.length} câu (tổng ${Math.round(totalSec)}s${totalWords > 0 ? `, ${totalWords} từ có nghĩa` : ''}) cho bài "${testTitle || 'IELTS Speaking'}" (${partMode}). Chế độ dự phòng chấm chặt (trần ≤ 5.5) để tránh ảo điểm; cần Gemini Audio hoặc Giáo viên duyệt trực tiếp.`,
      strengths: overall > 3.0 ? [`Đã hoàn thành ${validRecs.length}/${recList.length} câu trả lời (${Math.round(totalSec)}s).`] : [],
      improvements: [
        totalSec < 30 ? 'Thời lượng nói quá ngắn; cần triển khai đủ 20–30s mỗi câu Part 1 và 90–120s cho Part 2.' : 'Cần giảm từ đệm (uh/um), tránh dịch word-by-word và dùng câu phức chính xác thì/mạo từ.',
        'Giáo viên có thể nghe trực tiếp audio hoặc bấm "AI Chấm Lại" khi đã cấu hình Gemini API Key.'
      ],
      questionEvaluations: qEvals
    }
  });
}
