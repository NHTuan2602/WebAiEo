import {
  getObjectiveAnswerMaxScore,
  getObjectiveAnswerScore,
  getQuestionCorrectAnswers
} from './examHelpers.js';
import {
  dedupeCrossScopeGhostQuestions,
  getQuestionDisplayNumber
} from './examUiHelpers.js';

export const QUESTION_TYPE_CATALOG = {
  tfng: {
    id: 'tfng',
    label: 'True / False / Not Given',
    shortLabel: 'T / F / NG',
    tipVi:
      'Phân biệt rõ FALSE (mâu thuẫn trực tiếp với bài đọc) và NOT GIVEN (không có thông tin suy luận); đặc biệt chú ý các từ tuyệt đối như only, all, always, never.'
  },
  ynng: {
    id: 'ynng',
    label: 'Yes / No / Not Given',
    shortLabel: 'Y / N / NG',
    tipVi:
      'Tập trung vào quan điểm và thái độ của tác giả (claim/opinion) thay vì chỉ tìm dữ kiện; để ý động từ đánh giá (claim, doubt, underestimate).'
  },
  matching_headings: {
    id: 'matching_headings',
    label: 'Matching Headings',
    shortLabel: 'Matching Headings',
    tipVi:
      'Đọc câu chủ đề (1–2 câu đầu) và câu kết mỗi đoạn để tóm ý chính tổng quát; tránh chọn tiêu đề chỉ vì thấy trùng 1–2 từ khóa chi tiết.'
  },
  matching_information: {
    id: 'matching_information',
    label: 'Matching Information',
    shortLabel: 'Matching Info',
    tipVi:
      'Làm dạng này sau cùng trong Passage (sau khi đã nắm bố cục đoạn qua các câu hỏi khác); tìm từ đồng nghĩa/paraphrase thay vì quét từ giống hệt.'
  },
  matching_features: {
    id: 'matching_features',
    label: 'Matching Features',
    shortLabel: 'Matching Features',
    tipVi:
      'Khoanh tròn toàn bộ tên riêng/mốc thời gian trong bài trước, sau đó đọc kỹ phát biểu quanh từng tên để đối chiếu nhanh và không sót.'
  },
  matching: {
    id: 'matching',
    label: 'Matching (Nối thông tin)',
    shortLabel: 'Matching',
    tipVi:
      'Đọc trước danh sách lựa chọn A–H và gạch chân từ khóa phân biệt; khi nghe hãy chờ người nói chốt ý cuối để tránh bẫy tự sửa (self-correction).'
  },
  summary_box: {
    id: 'summary_box',
    label: 'Summary Completion (Có hộp từ)',
    shortLabel: 'Summary Box',
    listeningLabel: 'Word-Box Completion (Hộp từ A–H)',
    listeningShortLabel: 'Word Box',
    tipVi:
      'Xác định từ loại cần điền (danh/động/tính từ) trước khi nhìn hộp từ, sau đó lọc 2–3 ứng viên phù hợp ngữ pháp rồi đối chiếu nghĩa với bài.'
  },
  summary_nobox: {
    id: 'summary_nobox',
    label: 'Summary Completion (Tự điền từ)',
    shortLabel: 'Summary (No Box)',
    tipVi:
      'Kiểm tra kỹ giới hạn số từ (ONE WORD ONLY / NO MORE THAN TWO WORDS) và dùng chính xác nguyên dạng từ xuất hiện trong bài đọc.'
  },
  correct_ending: {
    id: 'correct_ending',
    label: 'Matching Sentence Endings',
    shortLabel: 'Sentence Endings',
    tipVi:
      'Kiểm tra độ khớp ngữ pháp giữa vế đầu và vế cuối để loại nhanh các đáp án sai cấu trúc, rồi xác minh lại bằng đúng đoạn chứa ý trong bài.'
  },
  mcq: {
    id: 'mcq',
    label: 'Multiple Choice (MCQ)',
    shortLabel: 'MCQ',
    tipVi:
      'Áp dụng phương pháp loại trừ từng phương án nhiễu (distractor); với câu Choose TWO/THREE, cẩn thận các ý đúng một nửa hoặc bị phủ định ngay sau đó.'
  },
  form_completion: {
    id: 'form_completion',
    label: 'Form / Note / Table Completion',
    shortLabel: 'Form / Note Fill',
    tipVi:
      'Dự đoán loại thông tin trước khi nghe (số điện thoại, ngày tháng, giá tiền, danh từ số ít/nhiều) và kiểm tra chính tả + đuôi -s/-ed cuối giờ.'
  },
  fill: {
    id: 'fill',
    label: 'Note / Sentence / Table Completion',
    shortLabel: 'Fill in the Blank',
    tipVi:
      'Chú ý từ đứng ngay trước/sau chỗ trống (giới từ, mạo từ a/an/the) để đoán đúng từ loại và không ghi thừa từ đã có sẵn trong câu.'
  },
  flowchart_completion: {
    id: 'flowchart_completion',
    label: 'Flow-chart Completion',
    shortLabel: 'Flow-chart',
    tipVi:
      'Bám sát trình tự các bước (First, Next, After that, Finally) vì đáp án đi theo đúng thứ tự quy trình từ trên xuống dưới.'
  },
  map_diagram: {
    id: 'map_diagram',
    label: 'Map / Plan / Diagram Labelling',
    shortLabel: 'Map / Diagram',
    tipVi:
      'Xác định ngay điểm xuất phát (You are here / Entrance) và các mốc đã có tên trên bản đồ trước khi nghe; ôn kỹ cụm chỉ phương hướng (opposite, adjacent to, beyond).'
  },
  diagram_label: {
    id: 'diagram_label',
    label: 'Diagram Labelling',
    shortLabel: 'Diagram Label',
    tipVi:
      'Định vị nhanh đoạn mô tả cấu tạo/cơ chế trong bài đọc và đối chiếu mũi tên hình vẽ theo đúng trình tự từng bộ phận.'
  },
  short_answer: {
    id: 'short_answer',
    label: 'Short Answer Questions',
    shortLabel: 'Short Answer',
    tipVi:
      'Gạch chân từ để hỏi (Who, Where, How many, What) và tuân thủ tuyệt đối giới hạn số từ (NO MORE THAN TWO/THREE WORDS AND/OR A NUMBER).'
  }
};

function isYesNoNotGivenQuestion(question) {
  if (!question || typeof question !== 'object') return false;
  const rawType = String(question.type || '').trim().toLowerCase();
  if (rawType === 'ynng' || rawType === 'yes_no_not_given') return true;
  const opts = Array.isArray(question.options)
    ? question.options.map(o => String(o || '').trim().toUpperCase())
    : [];
  const hasYes = opts.includes('YES');
  const hasNo = opts.includes('NO');
  const hasTrue = opts.includes('TRUE');
  const hasNg = opts.includes('NOT GIVEN');
  if (hasYes && hasNo && !hasTrue) return true;
  if (rawType === 'tfng' && hasNg && !hasTrue && hasYes) return true;
  const instr = String(question.instruction || '').toUpperCase();
  if (rawType === 'tfng' && /\bYES\b/.test(instr) && /\bNO\b/.test(instr) && !/\bTRUE\b/.test(instr)) {
    return true;
  }
  const ansList = getQuestionCorrectAnswers(question).map(a => String(a || '').trim().toUpperCase());
  if (rawType === 'tfng' && ansList.some(a => a === 'YES' || a === 'NO') && !ansList.some(a => a === 'TRUE' || a === 'FALSE')) {
    return true;
  }
  return false;
}

function isTrueFalseNotGivenOptions(question) {
  const opts = Array.isArray(question?.options)
    ? question.options.map(o => String(o || '').trim().toUpperCase())
    : [];
  return opts.includes('NOT GIVEN') && (opts.includes('TRUE') || opts.includes('FALSE'));
}

/**
 * Map raw/legacy question.type strings to canonical IELTS question type IDs.
 */
export function classifyIeltsQuestionType(question, skill = 'reading') {
  const safeSkill = skill === 'listening' ? 'listening' : 'reading';
  const raw = String(question?.type || '').trim().toLowerCase();

  if (raw === 'ynng' || raw === 'yes_no_not_given' || isYesNoNotGivenQuestion(question)) {
    return 'ynng';
  }
  if (raw === 'tfng' || raw === 'true_false_not_given' || isTrueFalseNotGivenOptions(question)) {
    return 'tfng';
  }
  if (raw === 'mcq' || raw === 'mcq_multi' || raw === 'multiple_choice') {
    return 'mcq';
  }
  if (raw === 'matching_headings' || raw === 'matching_heading') {
    return 'matching_headings';
  }
  if (raw === 'matching_information' || raw === 'matching_info' || raw === 'matching_grid') {
    return 'matching_information';
  }
  if (raw === 'matching_features' || raw === 'matching_feature') {
    return 'matching_features';
  }
  if (raw === 'matching') {
    return 'matching';
  }
  if (raw === 'summary_box' || raw === 'word_box') {
    return 'summary_box';
  }
  if (raw === 'summary_nobox' || raw === 'summary_completion' || raw === 'summary') {
    return 'summary_nobox';
  }
  if (raw === 'correct_ending' || raw === 'sentence_ending' || raw === 'matching_sentence_endings') {
    return 'correct_ending';
  }
  if (raw === 'flowchart_completion' || raw === 'flowchart') {
    return 'flowchart_completion';
  }
  if (raw === 'map_diagram' || raw === 'map_labelling' || raw === 'plan_labelling') {
    return 'map_diagram';
  }
  if (raw === 'diagram_label' || raw === 'diagram_labelling') {
    return safeSkill === 'listening' ? 'map_diagram' : 'diagram_label';
  }
  if (raw === 'short_answer' || raw === 'short_answers') {
    return 'short_answer';
  }
  if (raw === 'form_completion' || raw === 'note_completion' || raw === 'table_completion') {
    return safeSkill === 'listening' ? 'form_completion' : 'fill';
  }
  if (raw === 'fill' || raw === 'fill_blank' || raw === 'sentence_completion' || !raw) {
    return safeSkill === 'listening' ? 'form_completion' : 'fill';
  }
  return raw;
}

export function getCanonicalQuestionTypeMeta(typeId, skill = 'reading') {
  const safeSkill = skill === 'listening' ? 'listening' : 'reading';
  const entry = QUESTION_TYPE_CATALOG[typeId];
  if (entry) {
    const label = safeSkill === 'listening' && entry.listeningLabel ? entry.listeningLabel : entry.label;
    const shortLabel =
      safeSkill === 'listening' && entry.listeningShortLabel ? entry.listeningShortLabel : entry.shortLabel;
    return {
      id: entry.id,
      label,
      shortLabel,
      tipVi: entry.tipVi
    };
  }
  const readable = String(typeId || 'other')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, ch => ch.toUpperCase());
  return {
    id: String(typeId || 'other'),
    label: readable,
    shortLabel: readable,
    tipVi: 'Ôn lại các câu sai gần đây ở dạng này, ghi chú lỗi paraphrase và từ khóa bẫy trước khi làm lại.'
  };
}

/**
 * Parse attempt submission timestamp (supports epoch ms, ISO strings, and VN "HH:mm DD/MM/YYYY").
 */
export function parseAttemptTimestampMs(attempt) {
  if (!attempt || typeof attempt !== 'object') return 0;
  const directMs = Number(attempt.submittedAtMs);
  if (Number.isFinite(directMs) && directMs > 0) return directMs;

  const raw = attempt.submittedAt;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const str = String(raw || '').trim();
  if (!str) return 0;

  // Format: "HH:mm DD/MM/YYYY" or "HH:mm:ss DD/MM/YYYY" (UTC+7 Vietnam time)
  const vnTimeFirst = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (vnTimeFirst) {
    const [, hh, mm, ss = '0', dd, mo, yyyy] = vnTimeFirst;
    const utcMs = Date.UTC(Number(yyyy), Number(mo) - 1, Number(dd), Number(hh) - 7, Number(mm), Number(ss));
    if (Number.isFinite(utcMs)) return utcMs;
  }

  // Format: "DD/MM/YYYY" optionally followed by "HH:mm"
  const vnDateFirst = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (vnDateFirst) {
    const [, dd, mo, yyyy, hh = '12', mm = '0', ss = '0'] = vnDateFirst;
    const utcMs = Date.UTC(Number(yyyy), Number(mo) - 1, Number(dd), Number(hh) - 7, Number(mm), Number(ss));
    if (Number.isFinite(utcMs)) return utcMs;
  }

  const parsed = Date.parse(str);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function hasRecordedAnswerForQuestion(question, answersMap) {
  if (!question || !answersMap || typeof answersMap !== 'object') return false;
  const checkVal = (val) =>
    Array.isArray(val)
      ? val.some(item => String(item ?? '').trim().length > 0)
      : String(val ?? '').trim().length > 0;
  if (checkVal(answersMap[question.id])) return true;
  if (Array.isArray(question.linkedQuestionIds)) {
    for (const linkedId of question.linkedQuestionIds) {
      if (linkedId && checkVal(answersMap[linkedId])) return true;
    }
  }
  return false;
}

function getTargetObjectiveSkillsForAttempt(attempt, test = null) {
  const mode =
    test?.testMode === 'single_skill'
      ? 'single_skill'
      : attempt?.testMode === 'single_skill'
      ? 'single_skill'
      : 'full_exam';
  if (mode === 'single_skill') {
    const focus = test?.focusSkill || attempt?.focusSkill || '';
    if (focus === 'reading' || focus === 'listening') return [focus];
    return [];
  }
  return ['reading', 'listening'];
}

function formatUserAnswerDisplay(question, answersMap) {
  if (!question || !answersMap || typeof answersMap !== 'object') return '(Bỏ trống)';
  let raw = answersMap[question.id];
  const isEmpty = (val) =>
    Array.isArray(val)
      ? !val.some(v => String(v ?? '').trim().length > 0)
      : String(val ?? '').trim().length === 0;
  if (isEmpty(raw) && Array.isArray(question.linkedQuestionIds)) {
    for (const linkedId of question.linkedQuestionIds) {
      if (linkedId && !isEmpty(answersMap[linkedId])) {
        raw = answersMap[linkedId];
        break;
      }
    }
  }
  if (Array.isArray(raw)) {
    const joined = raw.map(v => String(v ?? '').trim()).filter(Boolean).join(', ');
    return joined || '(Bỏ trống)';
  }
  const clean = String(raw ?? '').trim();
  return clean || '(Bỏ trống)';
}

/**
 * Evaluate a single attempt against a test (with answer keys) into a compact,
 * non-sensitive per-question-type breakdown `{ reading?: { [typeId]: [earned, total] }, listening?: ... }`.
 * Safe to embed in sanitized snapshots (contains ZERO answer keys or student responses).
 */
export function computeAttemptQuestionTypeBreakdown(test, attempt) {
  if (!test || typeof test !== 'object' || !attempt || typeof attempt !== 'object') return null;
  const answers = attempt.answers && typeof attempt.answers === 'object' ? attempt.answers : null;
  if (!answers) return null;

  const targetSkills = getTargetObjectiveSkillsForAttempt(attempt, test);
  if (targetSkills.length === 0) return null;

  const breakdown = {};
  let hasAnySkill = false;

  for (const sk of targetSkills) {
    const scopeField = sk === 'listening' ? 'trackIdx' : 'passageIdx';
    const rawQuestions = Array.isArray(test?.[sk]?.questions) ? test[sk].questions : [];
    const deduped = dedupeCrossScopeGhostQuestions(rawQuestions, scopeField);
    if (deduped.length === 0) continue;

    // Ensure keys exist (skip stripped tests) and at least one question in this skill was answered
    let keyedCount = 0;
    let answeredInSkill = 0;
    for (const q of deduped) {
      if (!q || !q.id) continue;
      if (getQuestionCorrectAnswers(q).length > 0) {
        keyedCount += 1;
      }
      if (hasRecordedAnswerForQuestion(q, answers)) {
        answeredInSkill += 1;
      }
    }
    if (keyedCount === 0 || answeredInSkill === 0) continue;

    const skillBuckets = {};
    for (const q of deduped) {
      if (!q || !q.id) continue;
      const expected = getQuestionCorrectAnswers(q);
      if (expected.length === 0) continue;
      const maxScore = getObjectiveAnswerMaxScore(q);
      if (maxScore <= 0) continue;

      const earned = Math.min(maxScore, Math.max(0, getObjectiveAnswerScore(q, answers[q.id], answers)));
      const typeId = classifyIeltsQuestionType(q, sk);
      if (!skillBuckets[typeId]) {
        skillBuckets[typeId] = [0, 0];
      }
      skillBuckets[typeId][0] += earned;
      skillBuckets[typeId][1] += maxScore;
    }

    if (Object.keys(skillBuckets).length > 0) {
      breakdown[sk] = skillBuckets;
      hasAnySkill = true;
    }
  }

  return hasAnySkill ? breakdown : null;
}

function classifyAccuracyLevel(pct) {
  if (pct < 50) return 'critical';
  if (pct < 75) return 'warning';
  return 'strong';
}

function normalizeServerBreakdownSkill(rawSkillMap) {
  if (!rawSkillMap || typeof rawSkillMap !== 'object') return null;
  const out = {};
  for (const [rawType, tuple] of Object.entries(rawSkillMap)) {
    if (!Array.isArray(tuple) || tuple.length < 2) continue;
    const earned = Number(tuple[0]);
    const total = Number(tuple[1]);
    if (!Number.isFinite(earned) || !Number.isFinite(total) || total <= 0) continue;
    const clampedEarned = Math.min(total, Math.max(0, earned));
    out[rawType] = [clampedEarned, total];
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Aggregate per-question-type accuracy & weakness diagnostics for a student.
 * Works both with full keyed tests (including missed-question drilldown) AND with
 * server-attached `attempt.questionTypeBreakdown` (for locked/private/peer attempts).
 */
export function buildStudentQuestionTypeWeaknessStats({
  attempts = [],
  tests = [],
  skillFilter = 'all',
  daysFilter = 0,
  sortBy = 'weakest',
  nowMs = Date.now(),
  includeMissedExamples = true
} = {}) {
  const safeSkillFilter = ['all', 'reading', 'listening'].includes(skillFilter) ? skillFilter : 'all';
  const safeDaysFilter = Number(daysFilter) > 0 ? Number(daysFilter) : 0;
  const cutoffMs = safeDaysFilter > 0 ? nowMs - safeDaysFilter * 24 * 60 * 60 * 1000 : 0;

  const testMap = new Map((Array.isArray(tests) ? tests : []).filter(t => t?.id).map(t => [t.id, t]));

  // Sort oldest -> newest so trend deltas & recent slices are deterministic
  const eligibleAttempts = (Array.isArray(attempts) ? attempts : [])
    .filter(att => {
      if (!att) return false;
      if (cutoffMs > 0) {
        const ts = parseAttemptTimestampMs(att);
        if (!ts || ts < cutoffMs) return false;
      }
      return true;
    })
    .map((att, idx) => ({
      att,
      tsMs: parseAttemptTimestampMs(att),
      origIdx: idx
    }))
    .sort((a, b) => {
      if (a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
      return b.origIdx - a.origIdx;
    });

  const bucketMap = new Map();
  const skillTotals = {
    reading: { correctSlots: 0, totalSlots: 0, typeIds: new Set() },
    listening: { correctSlots: 0, totalSlots: 0, typeIds: new Set() }
  };
  let analyzedAttemptCount = 0;

  const getOrCreateBucket = (skill, typeId) => {
    const key = `${skill}::${typeId}`;
    if (!bucketMap.has(key)) {
      const meta = getCanonicalQuestionTypeMeta(typeId, skill);
      bucketMap.set(key, {
        key,
        skill,
        typeId,
        label: meta.label,
        shortLabel: meta.shortLabel,
        tipVi: meta.tipVi,
        correctSlots: 0,
        totalSlots: 0,
        attemptHistory: [],
        missedExamples: []
      });
    }
    return bucketMap.get(key);
  };

  for (const { att, tsMs } of eligibleAttempts) {
    const test = att.testId ? testMap.get(att.testId) : null;
    const answers = att.answers && typeof att.answers === 'object' ? att.answers : null;
    const targetSkills = getTargetObjectiveSkillsForAttempt(att, test);

    let attemptContributed = false;

    for (const sk of targetSkills) {
      if (safeSkillFilter !== 'all' && sk !== safeSkillFilter) continue;

      // Path A: Try direct evaluation from keyed test + attempt.answers (enables missed-question drilldown)
      let evaluatedLive = false;
      if (test && answers) {
        const scopeField = sk === 'listening' ? 'trackIdx' : 'passageIdx';
        const rawQuestions = Array.isArray(test?.[sk]?.questions) ? test[sk].questions : [];
        const deduped = dedupeCrossScopeGhostQuestions(rawQuestions, scopeField);

        let keyedCount = 0;
        let answeredInSkill = 0;
        for (const q of deduped) {
          if (!q || !q.id) continue;
          if (getQuestionCorrectAnswers(q).length > 0) keyedCount += 1;
          if (hasRecordedAnswerForQuestion(q, answers)) answeredInSkill += 1;
        }

        if (keyedCount > 0 && answeredInSkill > 0) {
          evaluatedLive = true;
          const perAttemptType = new Map();
          deduped.forEach((q, idx) => {
            if (!q || !q.id) return;
            const expected = getQuestionCorrectAnswers(q);
            if (expected.length === 0) return;
            const maxScore = getObjectiveAnswerMaxScore(q);
            if (maxScore <= 0) return;

            const earned = Math.min(maxScore, Math.max(0, getObjectiveAnswerScore(q, answers[q.id], answers)));
            const typeId = classifyIeltsQuestionType(q, sk);
            if (!perAttemptType.has(typeId)) {
              perAttemptType.set(typeId, { earned: 0, total: 0, missed: [] });
            }
            const rec = perAttemptType.get(typeId);
            rec.earned += earned;
            rec.total += maxScore;

            if (includeMissedExamples && earned < maxScore) {
              rec.missed.push({
                attemptId: att.id || '',
                testId: test.id,
                testTitle: test.title || att.testTitle || 'Đề thi IELTS',
                displayNum: getQuestionDisplayNumber(q, idx + 1),
                questionText: String(q.question || q.text || q.prompt || '').trim().slice(0, 140),
                userAnswer: formatUserAnswerDisplay(q, answers),
                correctAnswer: expected.join(' / '),
                submittedAt: att.submittedAt || '',
                submittedAtMs: tsMs
              });
            }
          });

          for (const [typeId, rec] of perAttemptType.entries()) {
            if (rec.total <= 0) continue;
            const bucket = getOrCreateBucket(sk, typeId);
            bucket.correctSlots += rec.earned;
            bucket.totalSlots += rec.total;
            bucket.attemptHistory.push({
              attemptId: att.id || '',
              testId: att.testId || '',
              testTitle: test.title || att.testTitle || 'Đề thi IELTS',
              correctSlots: rec.earned,
              totalSlots: rec.total,
              accuracyPct: Math.round((rec.earned / rec.total) * 100),
              submittedAt: att.submittedAt || '',
              submittedAtMs: tsMs
            });
            if (rec.missed.length > 0) {
              bucket.missedExamples.push(...rec.missed);
            }
            skillTotals[sk].correctSlots += rec.earned;
            skillTotals[sk].totalSlots += rec.total;
            skillTotals[sk].typeIds.add(typeId);
            attemptContributed = true;
          }
        }
      }

      // Path B: Fallback to server-computed `attempt.questionTypeBreakdown` (locked/private/peer/deleted tests)
      if (!evaluatedLive && att.questionTypeBreakdown && typeof att.questionTypeBreakdown === 'object') {
        const serverSkillMap = normalizeServerBreakdownSkill(att.questionTypeBreakdown[sk]);
        if (serverSkillMap) {
          for (const [rawTypeId, [earned, total]] of Object.entries(serverSkillMap)) {
            const typeId = classifyIeltsQuestionType({ type: rawTypeId }, sk);
            const bucket = getOrCreateBucket(sk, typeId);
            bucket.correctSlots += earned;
            bucket.totalSlots += total;
            bucket.attemptHistory.push({
              attemptId: att.id || '',
              testId: att.testId || '',
              testTitle: att.testTitle || test?.title || 'Đề thi IELTS',
              correctSlots: earned,
              totalSlots: total,
              accuracyPct: Math.round((earned / total) * 100),
              submittedAt: att.submittedAt || '',
              submittedAtMs: tsMs
            });
            skillTotals[sk].correctSlots += earned;
            skillTotals[sk].totalSlots += total;
            skillTotals[sk].typeIds.add(typeId);
            attemptContributed = true;
          }
        }
      }
    }

    if (attemptContributed) {
      analyzedAttemptCount += 1;
    }
  }

  const allItems = Array.from(bucketMap.values())
    .filter(b => b.totalSlots > 0)
    .map(b => {
      const accuracyPct = Math.round((b.correctSlots / b.totalSlots) * 100);
      const wrongSlots = Math.max(0, b.totalSlots - b.correctSlots);

      let trendDeltaPct = null;
      if (b.attemptHistory.length >= 2) {
        const mid = Math.floor(b.attemptHistory.length / 2);
        const earlier = b.attemptHistory.slice(0, mid);
        const recent = b.attemptHistory.slice(mid);
        const earlierEarned = earlier.reduce((s, r) => s + r.correctSlots, 0);
        const earlierTotal = earlier.reduce((s, r) => s + r.totalSlots, 0);
        const recentEarned = recent.reduce((s, r) => s + r.correctSlots, 0);
        const recentTotal = recent.reduce((s, r) => s + r.totalSlots, 0);
        if (earlierTotal > 0 && recentTotal > 0) {
          trendDeltaPct =
            Math.round((recentEarned / recentTotal) * 100) - Math.round((earlierEarned / earlierTotal) * 100);
        }
      }

      const recentTests = [...b.attemptHistory].reverse().slice(0, 4);
      const missedExamples = [...b.missedExamples]
        .sort((a, bEx) => (bEx.submittedAtMs || 0) - (a.submittedAtMs || 0))
        .slice(0, 6);

      return {
        key: b.key,
        skill: b.skill,
        typeId: b.typeId,
        label: b.label,
        shortLabel: b.shortLabel,
        tipVi: b.tipVi,
        correctSlots: b.correctSlots,
        totalSlots: b.totalSlots,
        wrongSlots,
        accuracyPct,
        level: classifyAccuracyLevel(accuracyPct),
        attemptCount: b.attemptHistory.length,
        trendDeltaPct,
        recentTests,
        missedExamples
      };
    });

  const sortedByWeakest = [...allItems].sort((a, b) => {
    if (a.accuracyPct !== b.accuracyPct) return a.accuracyPct - b.accuracyPct;
    if (b.wrongSlots !== a.wrongSlots) return b.wrongSlots - a.wrongSlots;
    return b.totalSlots - a.totalSlots;
  });

  const sortedByStrongest = [...allItems].sort((a, b) => {
    if (b.accuracyPct !== a.accuracyPct) return b.accuracyPct - a.accuracyPct;
    if (b.correctSlots !== a.correctSlots) return b.correctSlots - a.correctSlots;
    return b.totalSlots - a.totalSlots;
  });

  const sortedByPracticed = [...allItems].sort((a, b) => {
    if (b.totalSlots !== a.totalSlots) return b.totalSlots - a.totalSlots;
    return a.accuracyPct - b.accuracyPct;
  });

  const items =
    sortBy === 'strongest'
      ? sortedByStrongest
      : sortBy === 'most_practiced'
      ? sortedByPracticed
      : sortedByWeakest;

  const weakCandidates = sortedByWeakest.filter(item => item.accuracyPct < 75 && item.wrongSlots > 0);
  const significantWeak = weakCandidates.filter(item => item.totalSlots >= 2);
  const topWeaknesses = (
    significantWeak.length > 0
      ? significantWeak
      : weakCandidates.length > 0
      ? weakCandidates
      : sortedByWeakest.filter(item => item.wrongSlots > 0)
  ).slice(0, 3);

  const strongestCandidates = sortedByStrongest.filter(item => item.totalSlots >= 2);
  const strongestType = strongestCandidates[0] || sortedByStrongest[0] || null;

  const totalCorrectSlots = allItems.reduce((s, i) => s + i.correctSlots, 0);
  const totalQuestionsAnalyzed = allItems.reduce((s, i) => s + i.totalSlots, 0);
  const overallAccuracyPct =
    totalQuestionsAnalyzed > 0 ? Math.round((totalCorrectSlots / totalQuestionsAnalyzed) * 100) : null;

  const formatSkillSummary = (st) => ({
    correctSlots: st.correctSlots,
    totalSlots: st.totalSlots,
    accuracyPct: st.totalSlots > 0 ? Math.round((st.correctSlots / st.totalSlots) * 100) : null,
    typeCount: st.typeIds.size
  });

  return {
    analyzedAttemptCount,
    totalQuestionsAnalyzed,
    totalCorrectSlots,
    overallAccuracyPct,
    readingStats: formatSkillSummary(skillTotals.reading),
    listeningStats: formatSkillSummary(skillTotals.listening),
    topWeaknesses,
    strongestType,
    items
  };
}
