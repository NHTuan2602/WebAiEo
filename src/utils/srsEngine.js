// ==========================================
// SPACED REPETITION (SM-2) VOCABULARY ENGINE
// Captures highlighted terms from IELTS Reading/Writing exams & missed words from Game Arena
// ==========================================

export const SRS_MAX_CARDS_PER_USER = 500;
export const SRS_DAY_MS = 24 * 60 * 60 * 1000;
export const SRS_MIN_EASE_FACTOR = 1.3;
export const SRS_DEFAULT_EASE_FACTOR = 2.5;

export const SRS_SOURCE_META = {
  exam_reading: { label: 'Reading', badgeCls: 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60' },
  exam_writing: { label: 'Writing', badgeCls: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60' },
  exam_listening: { label: 'Listening', badgeCls: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/60' },
  game_arena: { label: 'Đấu Trường', badgeCls: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60' },
  manual: { label: 'Tự thêm', badgeCls: 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700' }
};

export function normalizeSrsWordKey(word = '') {
  return String(word || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function normalizeSrsCard(raw = {}, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const word = String(raw.word || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!word) return null;

  const meaning = String(raw.meaning || raw.note || '').trim().slice(0, 320);
  const context = String(raw.context || '').trim().slice(0, 280);
  const topic = String(raw.topic || '').trim().slice(0, 100);
  const source = Object.prototype.hasOwnProperty.call(SRS_SOURCE_META, raw.source)
    ? raw.source
    : 'manual';

  const efRaw = Number(raw.easeFactor);
  const easeFactor = Number.isFinite(efRaw)
    ? Math.max(SRS_MIN_EASE_FACTOR, Math.min(3.5, Math.round(efRaw * 100) / 100))
    : SRS_DEFAULT_EASE_FACTOR;
  const intervalDays = Math.max(0, Math.min(3650, Math.round(Number(raw.intervalDays) || 0)));
  const repetitions = Math.max(0, Math.min(999, Math.floor(Number(raw.repetitions) || 0)));
  const lapses = Math.max(0, Math.min(999, Math.floor(Number(raw.lapses) || 0)));
  const wrongCount = Math.max(0, Math.min(999, Math.floor(Number(raw.wrongCount) || 0)));
  const createdAtMs = Number(raw.createdAtMs) > 0 ? Math.floor(Number(raw.createdAtMs)) : nowMs;
  const dueAtMs = Number(raw.dueAtMs) > 0 ? Math.floor(Number(raw.dueAtMs)) : nowMs;
  const lastReviewedAtMs = Number(raw.lastReviewedAtMs) > 0 ? Math.floor(Number(raw.lastReviewedAtMs)) : 0;

  return {
    id: String(raw.id || `srs_${normalizeSrsWordKey(word).replace(/[^a-z0-9]+/g, '_').slice(0, 32)}_${createdAtMs}`),
    word,
    meaning,
    context,
    topic,
    source,
    easeFactor,
    intervalDays,
    repetitions,
    lapses,
    wrongCount,
    createdAtMs,
    dueAtMs,
    lastReviewedAtMs
  };
}

export function normalizeSrsCardsList(rawList = [], nowMs = Date.now()) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    const card = normalizeSrsCard(item, nowMs);
    if (!card) continue;
    const key = normalizeSrsWordKey(card.word);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(card);
    if (out.length >= SRS_MAX_CARDS_PER_USER) break;
  }
  return out;
}

/**
 * Upsert a captured word into user's SRS deck.
 * If the word already exists: updates meaning/context if newly provided, increments wrongCount when from Arena miss,
 * and brings dueAtMs to `nowMs` when missed in Game Arena so it resurfaces for today's review.
 */
export function upsertSrsCardIntoList(existingList = [], incoming = {}, nowMs = Date.now()) {
  const list = normalizeSrsCardsList(existingList, nowMs);
  const cleanWord = String(incoming?.word || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!cleanWord) return { list, card: null, isNew: false };

  const key = normalizeSrsWordKey(cleanWord);
  const idx = list.findIndex(c => normalizeSrsWordKey(c.word) === key);

  if (idx >= 0) {
    const prev = list[idx];
    const nextMeaning = String(incoming.meaning || incoming.note || '').trim().slice(0, 320) || prev.meaning;
    const nextContext = String(incoming.context || '').trim().slice(0, 280) || prev.context;
    const nextTopic = String(incoming.topic || '').trim().slice(0, 100) || prev.topic;
    const isArenaMiss = incoming.source === 'game_arena' || Boolean(incoming.markMissed);

    const updated = {
      ...prev,
      meaning: nextMeaning,
      context: nextContext,
      topic: nextTopic,
      wrongCount: prev.wrongCount + (isArenaMiss ? 1 : 0),
      dueAtMs: isArenaMiss ? Math.min(prev.dueAtMs, nowMs) : prev.dueAtMs
    };
    const nextList = [...list];
    nextList[idx] = updated;
    return { list: nextList, card: updated, isNew: false };
  }

  const created = normalizeSrsCard(
    {
      ...incoming,
      word: cleanWord,
      wrongCount: incoming.source === 'game_arena' || incoming.markMissed ? 1 : 0,
      createdAtMs: nowMs,
      dueAtMs: nowMs
    },
    nowMs
  );
  if (!created) return { list, card: null, isNew: false };

  const nextList = [created, ...list].slice(0, SRS_MAX_CARDS_PER_USER);
  return { list: nextList, card: created, isNew: true };
}

/**
 * Canonical SM-2 review algorithm.
 * quality:
 *  - 'again' (q=1): reset repetitions to 0, interval = 1 day, EF -= 0.20, lapses++
 *  - 'hard'  (q=3): interval = max(1, round(prev * 1.2)), EF -= 0.15
 *  - 'good'  (q=4): rep 0 -> 1d, rep 1 -> 6d, rep >= 2 -> round(interval * EF)
 *  - 'easy'  (q=5): rep 0 -> 4d, rep >= 1 -> round(interval * EF * 1.3), EF += 0.15
 */
export function reviewSrsCardSm2(card, rating = 'good', nowMs = Date.now()) {
  const base = normalizeSrsCard(card, nowMs);
  if (!base) return null;

  const r = String(rating || 'good').toLowerCase();
  let ef = base.easeFactor;
  let reps = base.repetitions;
  let intervalDays = base.intervalDays;
  let lapses = base.lapses;

  if (r === 'again' || r === '0' || r === '1') {
    reps = 0;
    intervalDays = 1;
    ef = Math.max(SRS_MIN_EASE_FACTOR, Math.round((ef - 0.2) * 100) / 100);
    lapses += 1;
  } else if (r === 'hard' || r === '3') {
    reps = Math.max(1, reps + 1);
    intervalDays = reps === 1 ? 1 : Math.max(2, Math.round(Math.max(1, intervalDays) * 1.2));
    ef = Math.max(SRS_MIN_EASE_FACTOR, Math.round((ef - 0.15) * 100) / 100);
  } else if (r === 'easy' || r === '5') {
    if (reps === 0) {
      intervalDays = 4;
    } else if (reps === 1) {
      intervalDays = 8;
    } else {
      intervalDays = Math.max(intervalDays + 2, Math.round(intervalDays * ef * 1.3));
    }
    reps += 1;
    ef = Math.min(3.5, Math.round((ef + 0.15) * 100) / 100);
  } else {
    // 'good' (standard SM-2 q=4)
    if (reps === 0) {
      intervalDays = 1;
    } else if (reps === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * ef));
    }
    reps += 1;
  }

  return {
    ...base,
    easeFactor: ef,
    repetitions: reps,
    intervalDays,
    lapses,
    lastReviewedAtMs: nowMs,
    dueAtMs: nowMs + intervalDays * SRS_DAY_MS
  };
}

export function previewSm2Intervals(card, nowMs = Date.now()) {
  return {
    again: reviewSrsCardSm2(card, 'again', nowMs)?.intervalDays ?? 1,
    hard: reviewSrsCardSm2(card, 'hard', nowMs)?.intervalDays ?? 1,
    good: reviewSrsCardSm2(card, 'good', nowMs)?.intervalDays ?? 1,
    easy: reviewSrsCardSm2(card, 'easy', nowMs)?.intervalDays ?? 4
  };
}

export function getSrsDueSummary(cards = [], nowMs = Date.now()) {
  const list = normalizeSrsCardsList(cards, nowMs);
  const dueCards = list
    .filter(c => c.dueAtMs <= nowMs)
    .sort((a, b) => a.dueAtMs - b.dueAtMs);
  const masteredCount = list.filter(c => c.repetitions >= 3 && c.intervalDays >= 14).length;
  const learningCount = Math.max(0, list.length - masteredCount);
  return {
    totalCount: list.length,
    dueCount: dueCards.length,
    masteredCount,
    learningCount,
    dueCards,
    allCards: [...list].sort((a, b) => a.dueAtMs - b.dueAtMs)
  };
}
