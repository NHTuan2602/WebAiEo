/**
 * Thư viện nhận xét nhanh & bộ xử lý Inline Diff cho chấm Writing / Speaking.
 */

import { safeLocalGetJson, safeLocalSetJson } from './safeStorage.js';

export const TEACHER_SNIPPETS_STORAGE_KEY = 'ielts_teacher_comment_snippets_v1';

export const TEACHER_SNIPPET_CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'GR', label: '[GR] Ngữ pháp' },
  { id: 'LR', label: '[LR] Từ vựng' },
  { id: 'TA_TR', label: '[TA/TR] Trả lời đề' },
  { id: 'CC', label: '[CC] Mạch lạc' },
  { id: 'SP', label: '[SP] Speaking' }
];

export const DEFAULT_TEACHER_SNIPPETS = [
  {
    id: 'ta_w1_overview',
    category: 'TA_TR',
    title: 'Overview W1 thiếu số liệu / xu hướng',
    text: '[TA] Đoạn Overview cần nêu rõ xu hướng chính hoặc nhóm cao nhất/thấp nhất — tránh chỉ liệt kê lại từng mốc hoặc thiếu Overview.'
  },
  {
    id: 'tr_w2_two_part',
    category: 'TA_TR',
    title: 'Task 2 chưa đủ 2 vế đề',
    text: '[TR] Bài viết cần phát triển cân xứng cả hai vế của câu hỏi và thể hiện lập trường rõ ràng ngay từ Mở bài đến Kết bài.'
  },
  {
    id: 'gr_article',
    category: 'GR',
    title: 'Lỗi Mạo từ (a / an / the)',
    text: '[GR] Chú ý lỗi dùng mạo từ (a/an/the) trước danh từ đếm được số ít và danh từ xác định.'
  },
  {
    id: 'gr_sva',
    category: 'GR',
    title: 'Hòa hợp Chủ ngữ - Động từ',
    text: '[GR] Kiểm tra lại hòa hợp Chủ ngữ – Động từ (SV-Agreement), đặc biệt với danh từ số nhiều và mệnh đề làm chủ ngữ.'
  },
  {
    id: 'gr_tense',
    category: 'GR',
    title: 'Sai thì động từ (Past / Present)',
    text: '[GR] Kiểm tra tính nhất quán của thì động từ (quá khứ cho số liệu có năm cố định, hiện tại cho quy trình/bản đồ không mốc thời gian).'
  },
  {
    id: 'lr_collocation',
    category: 'LR',
    title: 'Lặp từ / cần Collocation tốt hơn',
    text: '[LR] Tránh lặp lại một số từ vựng chủ đề quá nhiều lần; hãy dùng từ đồng nghĩa học thuật và collocation tự nhiên hơn.'
  },
  {
    id: 'cc_cohesion',
    category: 'CC',
    title: 'Liên kết câu & lạm dụng từ nối',
    text: '[CC] Không lạm dụng từ nối đầu câu (Moreover, Furthermore...); ưu tiên dùng đại từ thay thế (this, such, which) để mạch văn mượt hơn.'
  },
  {
    id: 'sp_pronunciation',
    category: 'SP',
    title: 'Speaking: âm cuối & mở rộng ý Part 3',
    text: '[SP] Chú ý phát âm rõ âm cuối (/s/, /z/, /t/, /d/) và mở rộng câu trả lời theo công thức Point -> Reason -> Example ở Part 2–3.'
  }
];

export const loadCustomTeacherSnippets = (storageKey = TEACHER_SNIPPETS_STORAGE_KEY) => {
  const parsed = safeLocalGetJson(storageKey, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(item => item && typeof item.title === 'string' && typeof item.text === 'string')
    .map(item => ({
      id: String(item.id || `custom_${Math.random().toString(36).slice(2, 8)}`),
      category: String(item.category || 'GR'),
      title: item.title.trim(),
      text: item.text.trim(),
      isCustom: true
    }))
    .filter(item => item.title && item.text);
};

export const saveCustomTeacherSnippets = (list, storageKey = TEACHER_SNIPPETS_STORAGE_KEY) => {
  return safeLocalSetJson(storageKey, Array.isArray(list) ? list : [], { maxBytes: 128 * 1024 });
};

export const appendSnippetFeedback = (existingFeedback, snippetText) => {
  const base = String(existingFeedback || '').trim();
  const addition = String(snippetText || '').trim();
  if (!addition) return base;
  if (!base) return addition;
  if (base.toLowerCase().includes(addition.toLowerCase())) return base;
  return `${base}\n• ${addition}`;
};

export const getAnnotationCategoryBadgeClass = category => {
  switch (String(category || '').toUpperCase()) {
    case 'GR':
      return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/70';
    case 'SP':
      return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/70';
    case 'WC':
    case 'LR':
      return 'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-700/70';
    case 'CC':
      return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700/70';
    case 'TA_TR':
      return 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-700/70';
    default:
      return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/70';
  }
};

const WORD_CHAR_RE = /[a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/;

function isCleanWordBoundary(source, start, end) {
  if (start < 0 || end <= start || end > source.length) return false;
  const firstChar = source[start];
  const lastChar = source[end - 1];
  const prevChar = start > 0 ? source[start - 1] : '';
  const nextChar = end < source.length ? source[end] : '';
  const startsClean = !WORD_CHAR_RE.test(firstChar) || !WORD_CHAR_RE.test(prevChar);
  const endsClean = !WORD_CHAR_RE.test(lastChar) || !WORD_CHAR_RE.test(nextChar);
  return startsClean && endsClean;
}

function escapeRegExpLiteral(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findFlexWhitespaceMatches(source, needle, { requireWordBoundary = true } = {}) {
  const cleanNeedle = String(needle || '').trim();
  if (!source || !cleanNeedle) return [];
  const tokens = cleanNeedle.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const pattern = tokens.map(escapeRegExpLiteral).join('\\s+');
  const results = [];

  for (const flags of ['g', 'gi']) {
    const re = new RegExp(pattern, flags);
    let m;
    while ((m = re.exec(source)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (requireWordBoundary && !isCleanWordBoundary(source, start, end)) continue;
      if (!results.some(r => r.start === start && r.end === end)) {
        results.push({ start, end, exactCase: flags === 'g' });
      }
    }
  }
  return results;
}

export function normalizeWritingTaskKey(rawTask = '') {
  const clean = String(rawTask || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!clean) return '';
  if (clean === 'w1' || clean === 'task1' || clean === 'writingtask1' || clean === 't1') return 'w1';
  if (clean === 'w2' || clean === 'task2' || clean === 'writingtask2' || clean === 't2') return 'w2';
  return '';
}

export function mapAiErrorTypeToTag(rawType = '') {
  const clean = String(rawType || '').trim().toLowerCase();
  if (!clean) return 'GR';
  if (
    clean === 'sp' ||
    clean.includes('chính tả') ||
    clean.includes('chinh ta') ||
    clean.includes('spell') ||
    clean.includes('typo')
  ) {
    return 'SP';
  }
  if (
    clean === 'wc' ||
    clean === 'lr' ||
    clean.includes('dùng từ') ||
    clean.includes('dung tu') ||
    clean.includes('từ vựng') ||
    clean.includes('tu vung') ||
    clean.includes('word choice') ||
    clean.includes('vocab') ||
    clean.includes('lexical') ||
    clean.includes('collocation')
  ) {
    return 'WC';
  }
  return 'GR';
}

function buildSubSnippetCandidates(contextSnippet, original) {
  const cleanCtx = String(contextSnippet || '').trim();
  const cleanOrig = String(original || '').trim();
  if (!cleanCtx) return [];
  const candidates = [cleanCtx];
  // Strip wrapping quotes/ellipses that models sometimes include
  const stripped = cleanCtx.replace(/^["""'….\s]+|["""'….\s]+$/g, '').trim();
  if (stripped && stripped !== cleanCtx) candidates.push(stripped);

  // If snippet is long (>8 words), also try a tighter 5-7 word window around original
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length > 7 && cleanOrig) {
    const origFirst = cleanOrig.toLowerCase().split(/\s+/)[0];
    const hitWordIdx = words.findIndex(w => w.toLowerCase().includes(origFirst));
    if (hitWordIdx >= 0) {
      const winStart = Math.max(0, hitWordIdx - 2);
      const winEnd = Math.min(words.length, hitWordIdx + 4);
      const tight = words.slice(winStart, winEnd).join(' ');
      if (tight && !candidates.includes(tight)) candidates.push(tight);
    }
  }
  return candidates;
}

function resolveExistingOccupiedRanges(source, existingAnnotations, taskKey) {
  const occupied = [];
  const normTask = normalizeWritingTaskKey(taskKey);
  const taskAnns = (Array.isArray(existingAnnotations) ? existingAnnotations : []).filter(ann => {
    if (!ann || typeof ann.quote !== 'string' || !ann.quote.trim()) return false;
    const annTask = normalizeWritingTaskKey(ann.task);
    if (normTask && annTask && annTask !== normTask) return false;
    return true;
  });

  const lowerSource = source.toLowerCase();
  for (const ann of taskAnns) {
    const quote = ann.quote.trim();
    const quoteLower = quote.toLowerCase();
    const hintStart = Number(ann.startOffset);
    let matchedStart = -1;
    let matchedEnd = -1;

    if (
      Number.isInteger(hintStart) &&
      hintStart >= 0 &&
      hintStart + quote.length <= source.length &&
      source.slice(hintStart, hintStart + quote.length).toLowerCase() === quoteLower
    ) {
      matchedStart = hintStart;
      matchedEnd = hintStart + quote.length;
    } else {
      const boundaryHits = findFlexWhitespaceMatches(source, quote, { requireWordBoundary: true });
      const nonOverlapping = boundaryHits.find(h => !occupied.some(([s, e]) => h.start < e && h.end > s));
      if (nonOverlapping) {
        matchedStart = nonOverlapping.start;
        matchedEnd = nonOverlapping.end;
      } else {
        let searchFrom = 0;
        while (searchFrom < source.length) {
          let idx = source.indexOf(quote, searchFrom);
          if (idx < 0) idx = lowerSource.indexOf(quoteLower, searchFrom);
          if (idx < 0) break;
          const end = idx + quote.length;
          if (!occupied.some(([s, e]) => idx < e && end > s)) {
            matchedStart = idx;
            matchedEnd = end;
            break;
          }
          searchFrom = idx + 1;
        }
      }
    }

    if (matchedStart >= 0) {
      occupied.push([matchedStart, matchedEnd]);
    }
  }
  return occupied;
}

/**
 * Safely map AI Writing error objects (`spellingGrammarNotes`) onto inline annotations for an essay:
 * 1) Anchors via `contextSnippet` first (exact occurrence when a word repeats multiple times).
 * 2) Falls back to clean word-boundary match on `wrong` / `original` (never slices mid-word like `school sh | ould`).
 * 3) Preserves all existing manual teacher annotations and skips overlapping character spans.
 */
export const mapAiErrorsToInlineAnnotations = (
  essayText,
  aiErrors = [],
  existingAnnotations = [],
  { taskKey = 'w2' } = {}
) => {
  const source = String(essayText || '');
  const normTaskKey = normalizeWritingTaskKey(taskKey) || 'w2';
  const existingList = Array.isArray(existingAnnotations) ? existingAnnotations : [];
  const errorsList = Array.isArray(aiErrors) ? aiErrors : [];

  if (!source.trim() || errorsList.length === 0) {
    return {
      annotations: [...existingList],
      added: [],
      addedCount: 0,
      skippedOverlapCount: 0,
      unmatchedCount: 0
    };
  }

  const occupied = resolveExistingOccupiedRanges(source, existingList, normTaskKey);
  const overlapsAny = (start, end) => occupied.some(([s, e]) => start < e && end > s);

  const added = [];
  let skippedOverlapCount = 0;
  let unmatchedCount = 0;

  for (let i = 0; i < errorsList.length; i += 1) {
    const item = errorsList[i];
    if (!item || typeof item !== 'object') continue;

    const itemTaskKey = normalizeWritingTaskKey(item.task);
    if (itemTaskKey && itemTaskKey !== normTaskKey) continue;

    const original = String(item.wrong ?? item.original ?? '').trim();
    const correction = String(item.fixed ?? item.correction ?? '').trim();
    const explanation = String(item.note ?? item.explanation ?? '').trim();
    const category = mapAiErrorTypeToTag(item.type ?? item.category ?? '');
    const contextSnippet = String(item.contextSnippet ?? item.context_snippet ?? item.sentence ?? '').trim();

    if (!original || original.length < 1) continue;

    let chosen = null;
    let sawOverlap = false;

    // Stage 1: Context-anchored lookup (handles repeated words with high accuracy)
    if (contextSnippet) {
      const ctxCandidates = buildSubSnippetCandidates(contextSnippet, original);
      for (const snippet of ctxCandidates) {
        if (chosen) break;
        const snippetMatches = findFlexWhitespaceMatches(source, snippet, { requireWordBoundary: false });
        for (const sMatch of snippetMatches) {
          const slice = source.slice(sMatch.start, sMatch.end);
          const innerHits = findFlexWhitespaceMatches(slice, original, { requireWordBoundary: true });
          for (const inner of innerHits) {
            const absStart = sMatch.start + inner.start;
            const absEnd = sMatch.start + inner.end;
            if (!isCleanWordBoundary(source, absStart, absEnd)) continue;
            if (overlapsAny(absStart, absEnd)) {
              sawOverlap = true;
              continue;
            }
            chosen = { start: absStart, end: absEnd };
            break;
          }
          if (chosen) break;
        }
      }
    }

    // Stage 2: Fallback direct lookup with strict word-boundary protection
    if (!chosen && !sawOverlap) {
      const directHits = findFlexWhitespaceMatches(source, original, { requireWordBoundary: true });
      for (const hit of directHits) {
        if (overlapsAny(hit.start, hit.end)) {
          sawOverlap = true;
          continue;
        }
        chosen = { start: hit.start, end: hit.end };
        break;
      }
    }

    if (!chosen) {
      if (sawOverlap) skippedOverlapCount += 1;
      else unmatchedCount += 1;
      continue;
    }

    occupied.push([chosen.start, chosen.end]);
    added.push({
      id: `ai_ann_${normTaskKey}_${chosen.start}_${chosen.end}`,
      task: normTaskKey,
      quote: source.slice(chosen.start, chosen.end),
      startOffset: chosen.start,
      category,
      correction,
      note: explanation,
      source: 'ai'
    });
  }

  return {
    annotations: [...existingList, ...added],
    added,
    addedCount: added.length,
    skippedOverlapCount,
    unmatchedCount
  };
};

/**
 * Merge AI Writing errors across Task 1 (`w1`) and Task 2 (`w2`) onto an attempt's
 * inlineAnnotations list.
 * - Preserves all manual teacher annotations (`source !== 'ai'`).
 * - When `replacePreviousAi === true` (e.g., fresh AI re-grade), replaces stale AI chips
 *   while keeping every manual teacher annotation intact.
 */
export const mergeAiErrorsForAttempt = ({
  w1Text = '',
  w2Text = '',
  aiErrors = [],
  existingAnnotations = [],
  writingTaskScope = 'both',
  replacePreviousAi = false
} = {}) => {
  const baseExisting = (Array.isArray(existingAnnotations) ? existingAnnotations : []).filter(ann =>
    replacePreviousAi ? ann?.source !== 'ai' : true
  );
  const errors = Array.isArray(aiErrors) ? aiErrors : [];
  const hasW1 = String(w1Text || '').trim().length > 0 && writingTaskScope !== 'task2';
  const hasW2 = String(w2Text || '').trim().length > 0 && writingTaskScope !== 'task1';

  let current = [...baseExisting];
  const addedW1 = [];
  const addedW2 = [];

  if (hasW1) {
    const r1 = mapAiErrorsToInlineAnnotations(w1Text, errors, current, { taskKey: 'w1' });
    current = r1.annotations;
    addedW1.push(...r1.added);
  }
  if (hasW2) {
    const r2 = mapAiErrorsToInlineAnnotations(w2Text, errors, current, { taskKey: 'w2' });
    current = r2.annotations;
    addedW2.push(...r2.added);
  }

  return {
    annotations: current,
    addedW1,
    addedW2,
    addedCount: addedW1.length + addedW2.length
  };
};

/**
 * Tách bài làm thành các đoạn text thường + annotation inline diff không chồng lấn.
 * @param {string} essayText
 * @param {Array} annotations
 * @param {string} taskKey 'w1' | 'w2'
 */
export const buildEssayInlineDiffSegments = (essayText, annotations, taskKey) => {
  const source = String(essayText || '');
  if (!source) return [];
  const normTaskKey = normalizeWritingTaskKey(taskKey);
  const filtered = (Array.isArray(annotations) ? annotations : []).filter(ann => {
    if (!ann || typeof ann.quote !== 'string' || !ann.quote.trim()) return false;
    const annTask = normalizeWritingTaskKey(ann.task);
    if (normTaskKey && annTask && annTask !== normTaskKey) return false;
    return true;
  });
  if (filtered.length === 0) return [{ type: 'text', text: source }];

  const lowerSource = source.toLowerCase();
  const occupied = [];
  const matches = [];

  for (const ann of filtered) {
    const quote = ann.quote.trim();
    const quoteLower = quote.toLowerCase();
    let matchedStart = -1;
    let matchedEnd = -1;

    const hintStart = Number(ann.startOffset);
    if (
      Number.isInteger(hintStart) &&
      hintStart >= 0 &&
      hintStart + quote.length <= source.length &&
      source.slice(hintStart, hintStart + quote.length).toLowerCase() === quoteLower
    ) {
      const overlapsHint = occupied.some(([s, e]) => hintStart < e && hintStart + quote.length > s);
      if (!overlapsHint) {
        matchedStart = hintStart;
        matchedEnd = hintStart + quote.length;
      }
    }

    // Prefer clean word-boundary matches first so fallback lookup never cuts mid-word
    if (matchedStart < 0) {
      const boundaryHits = findFlexWhitespaceMatches(source, quote, { requireWordBoundary: true });
      const cleanHit = boundaryHits.find(h => !occupied.some(([s, e]) => h.start < e && h.end > s));
      if (cleanHit) {
        matchedStart = cleanHit.start;
        matchedEnd = cleanHit.end;
      }
    }

    // Legacy fallback only for manual annotations that intentionally highlighted a partial token
    if (matchedStart < 0 && ann.source !== 'ai') {
      let searchFrom = 0;
      while (searchFrom < source.length) {
        let idx = source.indexOf(quote, searchFrom);
        if (idx < 0) idx = lowerSource.indexOf(quoteLower, searchFrom);
        if (idx < 0) break;
        const end = idx + quote.length;
        const overlaps = occupied.some(([s, e]) => idx < e && end > s);
        if (!overlaps) {
          matchedStart = idx;
          matchedEnd = end;
          break;
        }
        searchFrom = idx + 1;
      }
    }

    if (matchedStart >= 0) {
      occupied.push([matchedStart, matchedEnd]);
      matches.push({
        start: matchedStart,
        end: matchedEnd,
        matchedText: source.slice(matchedStart, matchedEnd),
        annotation: ann
      });
    }
  }

  if (matches.length === 0) return [{ type: 'text', text: source }];

  matches.sort((a, b) => a.start - b.start);
  const segments = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ type: 'text', text: source.slice(cursor, m.start) });
    }
    segments.push({
      type: 'annotation',
      text: m.matchedText,
      annotation: m.annotation
    });
    cursor = m.end;
  }
  if (cursor < source.length) {
    segments.push({ type: 'text', text: source.slice(cursor) });
  }
  return segments;
};
