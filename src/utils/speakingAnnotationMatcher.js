/**
 * Accurate context-aware annotation matcher for IELTS Speaking verbatim transcripts.
 * Matches `contextBefore + exactText` first so repeated words in a sentence highlight
 * the exact target occurrence without index drift.
 */
import {
  buildCriterionNextTimeTip,
  sanitizeSpeakingExplanationVi
} from './speakingAiEngine.js';

/**
 * Splits a word/phrase replacement into tight inline diff pieces (like luyennoi.com):
 * - "play" -> "plays"  => { mode: 'suffix_add', stem: 'play', added: 's' }
 * - "plays" -> "play"  => { mode: 'suffix_del', stem: 'play', removed: 's' }
 * - "are" -> "is"      => { mode: 'replace', removed: 'are', added: 'is' }
 */
export function splitInlineCorrectionDiff(exactText = '', correction = '') {
  const orig = String(exactText || '');
  const corr = String(correction || '');
  if (!orig || !corr) {
    return { mode: corr ? 'replace' : 'delete', removed: orig, added: corr };
  }
  if (
    !/\s/.test(orig) &&
    !/\s/.test(corr) &&
    orig.length >= 2 &&
    corr.length > orig.length &&
    corr.toLowerCase().startsWith(orig.toLowerCase()) &&
    corr.length - orig.length <= 4
  ) {
    return {
      mode: 'suffix_add',
      stem: orig,
      added: corr.slice(orig.length)
    };
  }
  if (
    !/\s/.test(orig) &&
    !/\s/.test(corr) &&
    corr.length >= 2 &&
    orig.length > corr.length &&
    orig.toLowerCase().startsWith(corr.toLowerCase()) &&
    orig.length - corr.length <= 4
  ) {
    return {
      mode: 'suffix_del',
      stem: orig.slice(0, corr.length),
      removed: orig.slice(corr.length)
    };
  }
  return { mode: 'replace', removed: orig, added: corr };
}

function escapeRegexChars(str = '') {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isWordChar(ch = '') {
  return /[a-zA-Z0-9']/.test(ch);
}

/**
 * Find the best character range [start, end) of `annotation.exactText` inside `transcript`,
 * guided by `annotation.contextBefore` and skipping already claimed intervals.
 */
function findAnnotationRange(transcript, annotation, usedRanges = []) {
  const exactText = String(annotation?.exactText || annotation?.original || '').trim();
  if (!transcript || !exactText) return null;

  const lowerTx = transcript.toLowerCase();
  const lowerNeedle = exactText.toLowerCase();
  const rawCtxBefore = String(annotation?.contextBefore || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const ctxTokens = rawCtxBefore
    .split(/\s+/)
    .map(t => t.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, ''))
    .filter(Boolean);

  const overlapsUsed = (start, end) =>
    usedRanges.some(r => start < r.end && end > r.start);

  const matches = [];
  let cursor = 0;
  while (cursor < lowerTx.length) {
    const idx = lowerTx.indexOf(lowerNeedle, cursor);
    if (idx === -1) break;
    const end = idx + lowerNeedle.length;
    const prevCh = idx > 0 ? lowerTx[idx - 1] : ' ';
    const nextCh = end < lowerTx.length ? lowerTx[end] : ' ';
    const cleanLeft = !isWordChar(prevCh) || !isWordChar(lowerNeedle[0]);
    const cleanRight = !isWordChar(nextCh) || !isWordChar(lowerNeedle[lowerNeedle.length - 1]);

    if (cleanLeft && cleanRight && !overlapsUsed(idx, end)) {
      let score = 0;
      if (rawCtxBefore) {
        const prefixWindow = lowerTx
          .slice(Math.max(0, idx - Math.max(40, rawCtxBefore.length + 18)), idx)
          .replace(/\s+/g, ' ')
          .trim();
        if (prefixWindow.endsWith(rawCtxBefore)) {
          score += 100;
        } else if (ctxTokens.length > 0) {
          const prefixWords = prefixWindow
            .split(/\s+/)
            .map(t => t.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, ''))
            .filter(Boolean);
          // Count matching trailing tokens in reverse order
          let matchedTail = 0;
          for (let k = 1; k <= Math.min(ctxTokens.length, prefixWords.length); k += 1) {
            if (ctxTokens[ctxTokens.length - k] === prefixWords[prefixWords.length - k]) {
              matchedTail += 1;
            } else {
              break;
            }
          }
          if (matchedTail > 0) {
            score += 40 + matchedTail * 15;
          } else {
            // Partial overlap in nearby preceding words
            const overlap = ctxTokens.filter(t => prefixWords.slice(-6).includes(t)).length;
            score += overlap * 8;
          }
        }
      }
      matches.push({ start: idx, end, score });
    }
    cursor = idx + 1;
  }

  if (matches.length === 0) {
    // Soft fallback: collapse internal whitespace when matching multi-word exactText
    const words = exactText.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      const flexRe = new RegExp(words.map(escapeRegexChars).join('\\s+'), 'gi');
      let m;
      while ((m = flexRe.exec(transcript)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (!overlapsUsed(start, end)) {
          matches.push({ start, end, score: 1 });
        }
      }
    }
  }

  if (matches.length === 0) return null;
  matches.sort((a, b) => b.score - a.score || a.start - b.start);
  return matches[0];
}

/**
 * Split `transcript` into ordered plain-text and annotation segments for inline UI rendering.
 *
 * @param {string} transcript
 * @param {Array<{exactText?: string, original?: string, contextBefore?: string, type?: string, correction?: string, corrected?: string, ipa?: string, explanation?: string, reason?: string}>} annotations
 * @returns {{ segments: Array<object>, unmatchedAnnotations: Array<object> }}
 */
export function matchAnnotationsToSegments(transcript = '', annotations = []) {
  const text = String(transcript || '');
  const list = Array.isArray(annotations)
    ? annotations
        .map((ann, idx) => {
          if (!ann || typeof ann !== 'object') return null;
          const exactText = String(ann.exactText || ann.original || '').trim();
          if (!exactText) return null;
          const rawType = String(ann.type || '').trim().toLowerCase();
          const correction = String(ann.correction ?? ann.corrected ?? '').trim();
          const normalizedType = ['delete', 'replace', 'pronunciation', 'fluency'].includes(rawType)
            ? rawType
            : correction
            ? 'replace'
            : 'delete';
          return {
            id: ann.id || `ann_${idx}`,
            exactText,
            contextBefore: String(ann.contextBefore || ''),
            type: normalizedType,
            correction,
            ipa: String(ann.ipa || '').trim(),
            explanation: sanitizeSpeakingExplanationVi(ann.explanation || ann.reason || '', {
              exactText,
              correction,
              type: normalizedType
            }),
            originalIndex: idx
          };
        })
        .filter(Boolean)
    : [];

  if (!text || list.length === 0) {
    return {
      segments: text ? [{ type: 'text', text }] : [],
      unmatchedAnnotations: list
    };
  }

  // Resolve annotations with explicit contextBefore first so they claim their exact slot before ambiguous ones
  const prioritized = [...list].sort((a, b) => {
    const aHasCtx = a.contextBefore.trim().length > 0 ? 1 : 0;
    const bHasCtx = b.contextBefore.trim().length > 0 ? 1 : 0;
    if (bHasCtx !== aHasCtx) return bHasCtx - aHasCtx;
    return b.exactText.length - a.exactText.length || a.originalIndex - b.originalIndex;
  });

  const claimed = [];
  const matchedIds = new Set();

  for (const ann of prioritized) {
    const hit = findAnnotationRange(text, ann, claimed);
    if (hit) {
      claimed.push({ start: hit.start, end: hit.end, annotation: ann });
      matchedIds.add(ann.originalIndex);
    }
  }

  claimed.sort((a, b) => a.start - b.start);

  const segments = [];
  let pos = 0;
  for (const item of claimed) {
    if (item.start > pos) {
      segments.push({ type: 'text', text: text.slice(pos, item.start) });
    }
    segments.push({
      type: 'annotation',
      text: text.slice(item.start, item.end),
      annotation: item.annotation
    });
    pos = item.end;
  }
  if (pos < text.length) {
    segments.push({ type: 'text', text: text.slice(pos) });
  }

  return {
    segments,
    unmatchedAnnotations: list.filter(ann => !matchedIds.has(ann.originalIndex))
  };
}

/**
 * Compare a spoken recognition transcript against a target English phrase for pronunciation practice.
 */
export function evaluatePronunciationPractice(targetPhrase = '', spokenTranscript = '') {
  const cleanTokens = str =>
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const targetWords = cleanTokens(targetPhrase);
  const spokenWords = cleanTokens(spokenTranscript);
  const spokenSet = new Set(spokenWords);

  if (targetWords.length === 0) {
    return { scorePct: 0, passed: false, words: [] };
  }

  const words = targetWords.map((word, idx) => {
    const exactPos = spokenWords[idx] === word;
    const matched = exactPos || spokenSet.has(word);
    return { word, matched };
  });

  const matchedCount = words.filter(w => w.matched).length;
  const scorePct = Math.round((matchedCount / targetWords.length) * 100);
  return {
    scorePct,
    passed: scorePct >= 80,
    words
  };
}

/**
 * Normalize either new structured `aiSpeakingDetail`, per-recording `aiDetail`,
 * or older graded recordings into question views (returns [] for purely legacy plain-text attempts).
 */
export function buildNormalizedSpeakingViews({ attempt = null, aiSpeakingDetail = null } = {}) {
  const rootDetail = aiSpeakingDetail || attempt?.aiSpeakingDetail || null;
  const recs = Array.isArray(attempt?.speakingRecordings) ? attempt.speakingRecordings : [];

  const views = [];

  if (recs.length > 0) {
    recs.forEach((rec, idx) => {
      const qFromRoot = Array.isArray(rootDetail?.questions)
        ? rootDetail.questions.find(q => String(q?.questionId || '') === String(rec?.questionId || '')) ||
          rootDetail.questions[idx]
        : null;
      const qDetail = rec?.aiDetail || qFromRoot || null;
      const hasStructured = Boolean(
        qDetail &&
          (qDetail.verbatimTranscript ||
            qDetail.criteria ||
            qDetail.improvedVersions ||
            (Array.isArray(qDetail.vocabCards) && qDetail.vocabCards.length > 0))
      );
      const hasLegacyStructured = Boolean(
        rec?.transcript ||
          rec?.upgradedSample ||
          (Array.isArray(rec?.grammarVocabularyFixes) && rec.grammarVocabularyFixes.length > 0) ||
          (Array.isArray(rec?.vocabularyUpgrades) && rec.vocabularyUpgrades.length > 0)
      );

      if (hasStructured) {
        const flAnns = Array.isArray(qDetail.criteria?.fluency?.annotations) ? qDetail.criteria.fluency.annotations : [];
        const lrAnns = Array.isArray(qDetail.criteria?.lexical?.annotations) ? qDetail.criteria.lexical.annotations : [];
        const grAnns = Array.isArray(qDetail.criteria?.grammar?.annotations) ? qDetail.criteria.grammar.annotations : [];
        const prAnns = Array.isArray(qDetail.criteria?.pronunciation?.annotations) ? qDetail.criteria.pronunciation.annotations : [];
        const flSummary = String(qDetail.criteria?.fluency?.summary || rec.fluencyMetrics?.comment || '').trim();
        const lrSummary = String(qDetail.criteria?.lexical?.summary || '').trim();
        const grSummary = String(qDetail.criteria?.grammar?.summary || rec.feedback || '').trim();
        const prSummary = String(qDetail.criteria?.pronunciation?.summary || '').trim();
        const sentenceImps =
          Array.isArray(qDetail.sentenceImprovements) && qDetail.sentenceImprovements.length > 0
            ? qDetail.sentenceImprovements
            : Array.isArray(rec.sentenceImprovements)
            ? rec.sentenceImprovements
            : [];

        views.push({
          questionId: rec.questionId || `q_${idx + 1}`,
          part: rec.part || qDetail.part || 1,
          prompt: rec.prompt || qDetail.prompt || `Câu hỏi Speaking ${idx + 1}`,
          audioUrl: rec.audioUrl || '',
          durationSec: Number(rec.durationSec) || 0,
          overallBand: Number(qDetail.overallBand ?? rec.band ?? rootDetail?.overallBand ?? 0),
          hasAudio: Boolean(qDetail.hasAudio ?? rootDetail?.hasAudio ?? Boolean(rec.audioUrl)),
          acousticEngine: qDetail.acousticEngine || rootDetail?.acousticEngine || (rec.audioUrl ? 'gemini_multimodal' : 'transcript_only'),
          verbatimTranscript: String(qDetail.verbatimTranscript || rec.transcript || rec.clientTranscript || '').trim(),
          criteria: {
            fluency: {
              band: Number(qDetail.criteria?.fluency?.band ?? rec.criteria?.fc ?? rootDetail?.criteria?.fluency?.band ?? 0),
              summary: flSummary,
              nextTimeTip: String(qDetail.criteria?.fluency?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('fluency', flAnns, flSummary),
              annotations: flAnns
            },
            lexical: {
              band: Number(qDetail.criteria?.lexical?.band ?? rec.criteria?.lr ?? rootDetail?.criteria?.lexical?.band ?? 0),
              summary: lrSummary,
              nextTimeTip: String(qDetail.criteria?.lexical?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('lexical', lrAnns, lrSummary),
              annotations: lrAnns
            },
            grammar: {
              band: Number(qDetail.criteria?.grammar?.band ?? rec.criteria?.gra ?? rootDetail?.criteria?.grammar?.band ?? 0),
              summary: grSummary,
              nextTimeTip: String(qDetail.criteria?.grammar?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('grammar', grAnns, grSummary),
              annotations: grAnns
            },
            pronunciation: {
              band: Number(qDetail.criteria?.pronunciation?.band ?? rec.criteria?.pr ?? rootDetail?.criteria?.pronunciation?.band ?? 0),
              summary: prSummary,
              nextTimeTip: String(qDetail.criteria?.pronunciation?.nextTimeTip || '').trim() || buildCriterionNextTimeTip('pronunciation', prAnns, prSummary),
              annotations: prAnns
            }
          },
          sentenceImprovements: sentenceImps,
          improvedVersions: qDetail.improvedVersions || {
            sample: { label: 'Mẫu', text: String(rec.upgradedSample || '') },
            concise: { label: 'Gọn gàng', text: String(rec.naturalSample || rec.upgradedSample || '') },
            natural: { label: 'Tự nhiên', text: String(rec.naturalSample || rec.upgradedSample || '') },
            originalIdea: { label: 'Giữ ý gốc', text: String(rec.upgradedSample || '') }
          },
          vocabCards: Array.isArray(qDetail.vocabCards) ? qDetail.vocabCards : []
        });
      } else if (hasLegacyStructured) {
        const fixes = Array.isArray(rec.grammarVocabularyFixes) ? rec.grammarVocabularyFixes : [];
        const toAnns = (critCode, fallbackType) =>
          fixes
            .filter(f => String(f?.criterion || 'gra').toLowerCase() === critCode)
            .map(f => ({
              exactText: f.original,
              contextBefore: '',
              type: f.corrected ? fallbackType : 'delete',
              correction: f.corrected || '',
              explanation: sanitizeSpeakingExplanationVi(f.reason || '', {
                exactText: f.original,
                correction: f.corrected || '',
                type: f.corrected ? fallbackType : 'delete',
                criterion: critCode
              })
            }));
        const upgrades = Array.isArray(rec.vocabularyUpgrades) ? rec.vocabularyUpgrades : [];
        const baseCrit = rec.criteria || attempt?.scores?.speaking?.criteria || attempt?.speakingAiDetails?.criteria || {};
        const flAnns = toAnns('fc', 'fluency');
        const lrAnns = toAnns('lr', 'replace');
        const grAnns = toAnns('gra', 'replace');
        const prAnns = toAnns('pr', 'pronunciation');
        const flSum = String(rec.fluencyMetrics?.comment || attempt?.speakingAiDetails?.criteriaEvidence?.fc || '').trim();
        const lrSum = String(attempt?.speakingAiDetails?.criteriaEvidence?.lr || '').trim();
        const grSum = String(rec.feedback || attempt?.speakingAiDetails?.criteriaEvidence?.gra || '').trim();
        const prSum = String(attempt?.speakingAiDetails?.criteriaEvidence?.pr || attempt?.speakingAiDetails?.audioMissingNote || '').trim();
        views.push({
          questionId: rec.questionId || `q_${idx + 1}`,
          part: rec.part || 1,
          prompt: rec.prompt || `Câu hỏi Speaking ${idx + 1}`,
          audioUrl: rec.audioUrl || '',
          durationSec: Number(rec.durationSec) || 0,
          overallBand: Number(rec.band ?? attempt?.scores?.speaking?.band ?? 0),
          hasAudio: Boolean(attempt?.speakingAiDetails?.hasAudioBinary ?? Boolean(rec.audioUrl)),
          acousticEngine: attempt?.speakingAiDetails?._gradedMode === 'azure_hybrid' ? 'azure_hybrid' : (rec.audioUrl ? 'gemini_multimodal' : 'transcript_only'),
          verbatimTranscript: String(rec.transcript || rec.clientTranscript || '').trim(),
          criteria: {
            fluency: {
              band: Number(baseCrit.fc ?? rec.band ?? 0),
              summary: flSum,
              nextTimeTip: buildCriterionNextTimeTip('fluency', flAnns, flSum),
              annotations: flAnns
            },
            lexical: {
              band: Number(baseCrit.lr ?? rec.band ?? 0),
              summary: lrSum,
              nextTimeTip: buildCriterionNextTimeTip('lexical', lrAnns, lrSum),
              annotations: lrAnns
            },
            grammar: {
              band: Number(baseCrit.gra ?? rec.band ?? 0),
              summary: grSum,
              nextTimeTip: buildCriterionNextTimeTip('grammar', grAnns, grSum),
              annotations: grAnns
            },
            pronunciation: {
              band: Number(baseCrit.pr ?? rec.band ?? 0),
              summary: prSum,
              nextTimeTip: buildCriterionNextTimeTip('pronunciation', prAnns, prSum),
              annotations: prAnns
            }
          },
          sentenceImprovements: Array.isArray(rec.sentenceImprovements) ? rec.sentenceImprovements : [],
          improvedVersions: {
            sample: { label: 'Mẫu', text: String(rec.upgradedSample || '') },
            concise: { label: 'Gọn gàng', text: String(rec.naturalSample || rec.upgradedSample || '') },
            natural: { label: 'Tự nhiên', text: String(rec.naturalSample || rec.upgradedSample || '') },
            originalIdea: { label: 'Giữ ý gốc', text: String(rec.upgradedSample || '') }
          },
          vocabCards: upgrades.map(u => ({
            phrase: String(u.upgraded || u.phrase || '').trim(),
            meaningVi: String(u.meaning || u.meaningVi || '').trim(),
            ipa: String(u.ipa || '').trim(),
            example: ''
          })).filter(c => c.phrase)
        });
      }
    });
  }

  if (views.length === 0 && rootDetail && (rootDetail.verbatimTranscript || rootDetail.criteria)) {
    views.push({
      questionId: 'overall',
      part: 1,
      prompt: attempt?.testTitle || 'IELTS Speaking',
      audioUrl: '',
      durationSec: 0,
      overallBand: Number(rootDetail.overallBand ?? attempt?.scores?.speaking?.band ?? 0),
      hasAudio: Boolean(rootDetail.hasAudio),
      acousticEngine: rootDetail.acousticEngine || (rootDetail.hasAudio ? 'gemini_multimodal' : 'transcript_only'),
      verbatimTranscript: String(rootDetail.verbatimTranscript || '').trim(),
      criteria: {
        fluency: rootDetail.criteria?.fluency || { band: 0, summary: '', annotations: [] },
        lexical: rootDetail.criteria?.lexical || { band: 0, summary: '', annotations: [] },
        grammar: rootDetail.criteria?.grammar || { band: 0, summary: '', annotations: [] },
        pronunciation: rootDetail.criteria?.pronunciation || { band: 0, summary: '', annotations: [] }
      },
      improvedVersions: rootDetail.improvedVersions || {
        sample: { label: 'Mẫu', text: '' },
        concise: { label: 'Gọn gàng', text: '' },
        natural: { label: 'Tự nhiên', text: '' },
        originalIdea: { label: 'Giữ ý gốc', text: '' }
      },
      vocabCards: Array.isArray(rootDetail.vocabCards) ? rootDetail.vocabCards : []
    });
  }

  return views;
}
