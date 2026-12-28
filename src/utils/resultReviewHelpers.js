// ==========================================
// RESULT VIEW HELPERS — QUICK-TRANSLATE CACHE, SRS CAPTURE & GUIDED RETRY
// Strictly client-side pure helpers: NEVER mutate attempt objects or scores.
// ==========================================

import { getObjectiveAnswerMaxScore, getObjectiveAnswerScore } from './examHelpers.js';
import { dedupeCrossScopeGhostQuestions, getQuestionDisplayNumber } from './examUiHelpers.js';
import { normalizeSrsWordKey } from './srsEngine.js';

export const RESULT_TRANSLATE_CACHE_KEY = 'ielts_result_quick_translate_cache_v1';

/**
 * Normalize a highlighted English phrase (1-6 words, Latin letters required).
 * Returns { phrase, key } or null when invalid.
 */
export function normalizeQuickTranslatePhrase(rawText = '') {
  const collapsed = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!collapsed) return null;
  const phrase = collapsed.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '').trim();
  if (phrase.length < 2 || !/[a-zA-Z]/.test(phrase)) return null;
  const words = phrase.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 6) return null;
  return {
    phrase: phrase.slice(0, 120),
    key: phrase.slice(0, 120).toLowerCase()
  };
}

/**
 * Extract the exact sentence containing `phrase` from `containerText`.
 */
export function extractContextSentence(containerText = '', phrase = '', maxLen = 280) {
  const text = String(containerText || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const safeMax = Math.max(40, Math.floor(Number(maxLen) || 280));
  const target = String(phrase || '').replace(/\s+/g, ' ').trim();
  if (!target) {
    return text.length > safeMax ? `${text.slice(0, safeMax - 3).trimEnd()}...` : text;
  }

  const lowerText = text.toLowerCase();
  const lowerTarget = target.toLowerCase();
  const matchIdx = lowerText.indexOf(lowerTarget);
  if (matchIdx === -1) {
    const firstEnd = text.search(/[.!?](?:\s|$)/);
    const snippet = firstEnd >= 0 ? text.slice(0, firstEnd + 1).trim() : text;
    return snippet.length > safeMax ? `${snippet.slice(0, safeMax - 3).trimEnd()}...` : snippet;
  }

  let start = 0;
  for (let i = matchIdx - 1; i >= 0; i -= 1) {
    const ch = text[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === '\n') {
      start = i + 1;
      break;
    }
  }
  while (start < matchIdx && /\s/.test(text[start])) start += 1;

  let end = text.length;
  for (let i = matchIdx + target.length; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === '\n') {
      end = ch === '\n' ? i : i + 1;
      break;
    }
  }
  let sentence = text.slice(start, end).trim();
  if (sentence.length <= safeMax) return sentence;

  // Sentence exceeds maxLen: build balanced window centered around the target phrase.
  const relIdx = Math.max(0, matchIdx - start);
  const avail = Math.max(0, safeMax - target.length - 6);
  const padBefore = Math.floor(avail / 2);
  let winStart = Math.max(0, relIdx - padBefore);
  let winEnd = Math.min(sentence.length, winStart + safeMax - 6);
  if (winEnd - winStart < safeMax - 6) {
    winStart = Math.max(0, winEnd - (safeMax - 6));
  }
  const prefix = winStart > 0 ? '...' : '';
  const suffix = winEnd < sentence.length ? '...' : '';
  const core = sentence.slice(winStart, winEnd).trim();
  return `${prefix}${core}${suffix}`.slice(0, safeMax);
}

function resolveSessionStorageSafe(explicitStorage) {
  if (explicitStorage !== null && explicitStorage !== undefined) return explicitStorage;
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

function normalizeCacheKey(phrase = '') {
  return String(phrase || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * In-memory Map + optional sessionStorage cache for Quick-Translate lookups.
 */
export function createQuickTranslateCache({ storage = null, maxEntries = 150 } = {}) {
  const store = resolveSessionStorageSafe(storage);
  const map = new Map();
  const limit = Math.max(1, Math.floor(Number(maxEntries) || 150));

  if (store && typeof store.getItem === 'function') {
    try {
      const raw = store.getItem(RESULT_TRANSLATE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            const nk = normalizeCacheKey(k);
            if (!nk || !v || typeof v !== 'object') continue;
            map.set(nk, {
              phrase: String(v.phrase || k).trim().slice(0, 120),
              meaningVi: String(v.meaningVi || '').trim().slice(0, 180),
              ipa: String(v.ipa || '').trim().slice(0, 100),
              usageTip: String(v.usageTip || '').trim().slice(0, 240)
            });
            if (map.size >= limit) break;
          }
        }
      }
    } catch {
      // Ignore corrupt sessionStorage entries cleanly
    }
  }

  const persist = () => {
    if (!store || typeof store.setItem !== 'function') return;
    try {
      const obj = {};
      for (const [k, v] of map.entries()) obj[k] = v;
      store.setItem(RESULT_TRANSLATE_CACHE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore quota / private-mode storage errors
    }
  };

  return {
    get(phrase) {
      const key = normalizeCacheKey(phrase);
      if (!key) return null;
      return map.get(key) || null;
    },
    has(phrase) {
      const key = normalizeCacheKey(phrase);
      return Boolean(key && map.has(key));
    },
    set(phrase, entry) {
      const key = normalizeCacheKey(phrase);
      if (!key || !entry || typeof entry !== 'object') return false;
      const clean = {
        phrase: String(entry.phrase || phrase).trim().slice(0, 120),
        meaningVi: String(entry.meaningVi || '').trim().slice(0, 180),
        ipa: String(entry.ipa || '').trim().slice(0, 100),
        usageTip: String(entry.usageTip || '').trim().slice(0, 240)
      };
      if (map.has(key)) map.delete(key);
      map.set(key, clean);
      while (map.size > limit) {
        const oldestKey = map.keys().next().value;
        map.delete(oldestKey);
      }
      persist();
      return true;
    },
    size() {
      return map.size;
    },
    clear() {
      map.clear();
      if (store && typeof store.removeItem === 'function') {
        try {
          store.removeItem(RESULT_TRANSLATE_CACHE_KEY);
        } catch {}
      }
    }
  };
}

/**
 * Fetch Vietnamese translation via /api/sync/speaking/quick-translate with session cache.
 * Never caches failed responses.
 */
export async function fetchQuickTranslateCached({
  phrase,
  contextSentence = '',
  cache = null,
  fetchImpl = globalThis.fetch
} = {}) {
  const norm = normalizeQuickTranslatePhrase(phrase);
  if (!norm) {
    return {
      ok: false,
      error: 'Vui lòng bôi đen cụm từ tiếng Anh (1-6 từ) để dịch nhanh.'
    };
  }
  const cached = cache?.get?.(norm.phrase);
  if (cached) {
    return { ok: true, ...cached, fromCache: true };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'Không có kết nối dịch nhanh trong môi trường này.' };
  }
  try {
    const res = await fetchImpl('/api/sync/speaking/quick-translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phrase: norm.phrase,
        contextSentence: String(contextSentence || '').replace(/\s+/g, ' ').trim().slice(0, 320)
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Không thể dịch cụm từ lúc này.' };
    }
    const entry = {
      phrase: String(data.phrase || norm.phrase).trim().slice(0, 120),
      meaningVi: String(data.meaningVi || '').trim().slice(0, 180) || 'Cụm từ tiếng Anh hữu ích',
      ipa: String(data.ipa || '').trim().slice(0, 100),
      usageTip: String(data.usageTip || '').trim().slice(0, 240)
    };
    cache?.set?.(norm.phrase, entry);
    return { ok: true, ...entry, fromCache: false };
  } catch {
    return { ok: false, error: 'Lỗi mạng khi gọi dịch nhanh.' };
  }
}

export function isWordAlreadyInSrs(existingCards = [], phrase = '') {
  const key = normalizeSrsWordKey(phrase);
  if (!key || !Array.isArray(existingCards)) return false;
  return existingCards.some(card => normalizeSrsWordKey(card?.word || '') === key);
}

export function buildResultSrsCard({
  phrase,
  meaningVi = '',
  ipa = '',
  contextSentence = '',
  skill = 'reading',
  testTitle = ''
} = {}) {
  const norm = normalizeQuickTranslatePhrase(phrase);
  const cleanWord = norm ? norm.phrase : String(phrase || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  const meaningParts = [String(ipa || '').trim(), String(meaningVi || '').trim()].filter(Boolean);
  return {
    word: cleanWord,
    meaning: meaningParts.join(' - ').slice(0, 320),
    context: String(contextSentence || '').replace(/\s+/g, ' ').trim().slice(0, 280),
    topic: String(testTitle || '').trim().slice(0, 100),
    source: skill === 'listening' ? 'exam_listening' : 'exam_reading'
  };
}

function resolveRawAttemptAnswer(question, answersMap = {}) {
  if (!question || !answersMap || typeof answersMap !== 'object') return '';
  if (answersMap[question.id] !== undefined && answersMap[question.id] !== null) {
    return answersMap[question.id];
  }
  if (Array.isArray(question.linkedQuestionIds)) {
    for (const lid of question.linkedQuestionIds) {
      const val = answersMap[lid];
      if (Array.isArray(val) ? val.length > 0 : String(val ?? '').trim().length > 0) {
        return val;
      }
    }
  }
  return '';
}

/**
 * Return wrong/blank/partial objective questions for Guided Retry without mutating inputs.
 */
export function getWrongObjectiveQuestions(questions = [], attemptAnswers = {}, scopeField = 'passageIdx') {
  const deduped = dedupeCrossScopeGhostQuestions(Array.isArray(questions) ? questions : [], scopeField);
  const wrongItems = [];
  deduped.forEach((q, idx) => {
    const rawUserAns = resolveRawAttemptAnswer(q, attemptAnswers);
    const earnedPoints = getObjectiveAnswerScore(q, rawUserAns, attemptAnswers);
    const maxPoints = getObjectiveAnswerMaxScore(q);
    if (earnedPoints < maxPoints) {
      const dispStart = getQuestionDisplayNumber(q, idx + 1);
      const dispEnd = Number(q.questionEndNumber) > dispStart ? Number(q.questionEndNumber) : dispStart;
      const dispLabel = dispEnd > dispStart ? `Câu ${dispStart}-${dispEnd}` : `Câu ${dispStart}`;
      wrongItems.push({
        question: q,
        originalIndex: idx,
        dispLabel,
        earnedPoints,
        maxPoints,
        originalUserAns: Array.isArray(rawUserAns) ? [...rawUserAns] : rawUserAns
      });
    }
  });
  return wrongItems;
}

/**
 * Grade Guided Retry answers purely in memory using the app's canonical objective grader.
 * Never mutates wrongItems or any external attempt object.
 */
export function gradeGuidedRetryAnswers(wrongItems = [], retryAnswersMap = {}) {
  const items = Array.isArray(wrongItems) ? wrongItems : [];
  const answers = retryAnswersMap && typeof retryAnswersMap === 'object' ? retryAnswersMap : {};
  let fixedCount = 0;
  let earnedPointsTotal = 0;
  let maxPointsTotal = 0;
  const perQuestion = {};

  for (const item of items) {
    const q = item?.question;
    if (!q || q.id === undefined || q.id === null) continue;
    const retryRaw = answers[q.id] ?? '';
    const maxPoints = Number(item.maxPoints) > 0 ? Number(item.maxPoints) : getObjectiveAnswerMaxScore(q);
    const retryEarned = getObjectiveAnswerScore(q, retryRaw, answers);
    const isCorrect = retryEarned === maxPoints;
    const isPartial = retryEarned > 0 && retryEarned < maxPoints;
    if (isCorrect) fixedCount += 1;
    earnedPointsTotal += retryEarned;
    maxPointsTotal += maxPoints;
    perQuestion[q.id] = {
      retryRaw: Array.isArray(retryRaw) ? [...retryRaw] : retryRaw,
      retryEarned,
      maxPoints,
      isCorrect,
      isPartial
    };
  }

  return {
    fixedCount,
    totalWrongCount: items.length,
    earnedPointsTotal,
    maxPointsTotal,
    perQuestion
  };
}
