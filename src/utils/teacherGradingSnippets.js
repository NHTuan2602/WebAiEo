/**
 * Thư viện nhận xét nhanh & bộ xử lý Inline Diff cho chấm Writing / Speaking.
 */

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
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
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
  } catch {
    return [];
  }
};

export const saveCustomTeacherSnippets = (list, storageKey = TEACHER_SNIPPETS_STORAGE_KEY) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(storageKey, JSON.stringify(Array.isArray(list) ? list : []));
    return true;
  } catch {
    return false;
  }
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
    case 'LR':
      return 'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-700/70';
    case 'CC':
      return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700/70';
    case 'SP':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/70';
    default:
      return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/70';
  }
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
  const filtered = (Array.isArray(annotations) ? annotations : []).filter(ann => {
    if (!ann || typeof ann.quote !== 'string' || !ann.quote.trim()) return false;
    if (taskKey && ann.task && ann.task !== taskKey) return false;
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

    if (matchedStart < 0) {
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
