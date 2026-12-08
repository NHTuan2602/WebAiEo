/**
 * Auto-repair question numbering for Reading exams extracted from a PDF by AI.
 *
 * Gemini sometimes returns question numbers that are missing, duplicated, restarted
 * per passage (Passage 2 = 1..13 instead of 14..26) or inline cloze gaps ({{N}}) that
 * do not match any fill question. Instead of rejecting the whole PDF, we repair what can
 * be repaired deterministically and report warnings so the teacher can review.
 */

import { isInlineClozeQuestion } from './clozeHelpers.js';
import { matchChoiceOption } from './examHelpers.js';
import {
  extractPassageParagraphLetters,
  repairMatchingHeadingsOptionsForPassage,
  splitClozeTextIntoOrderedChunks
} from './examUiHelpers.js';

const CLOZE_TOKEN_REGEX = /\{\{\s*(\d+)\s*\}\}|\[\s*(\d+)\s*\]|\(__+\s*(\d+)\s*__+\)/g;
const LEADING_NUMBER_REGEX = /^(\s*(?:(?:câu|questions?|q)\s*)?)(\d{1,3})(\s*[-–—]\s*\d{1,3})?(?=\s*[.):\-–—]|\s|$)/i;
const TFNG_YES_NO_PATTERN = /\bYES\b[\s/,;-]{1,8}\bNO\b[\s/,;-]{1,10}\bNOT\s*GIVEN\b|\bviews\s+of\s+the\s+writer\b|\bclaims\s+of\s+the\s+writer\b|\bwriter(?:'s|’s)?\s+(?:views|claims|opinions)\b/i;
const TFNG_TRUE_FALSE_PATTERN = /\bTRUE\b[\s/,;-]{1,8}\bFALSE\b[\s/,;-]{1,10}\bNOT\s*GIVEN\b|\bagree\s+with\s+the\s+information\s+given\b/i;

/**
 * Determines whether a Reading `tfng` question uses YES/NO/NOT GIVEN or TRUE/FALSE/NOT GIVEN
 * from its printed instruction, options, question text, or authoritative answer key hint.
 */
export function resolveTfngOptionsForQuestion(question = {}, rawAnswerHints = []) {
  const opts = Array.isArray(question?.options)
    ? question.options.map(o => String(o || '').trim()).filter(Boolean)
    : [];
  const upperOpts = opts.map(o => o.toUpperCase());
  const combinedText = `${question?.instruction || ''} ${question?.question || ''}`;
  const hintsUpper = (Array.isArray(rawAnswerHints) ? rawAnswerHints : [rawAnswerHints])
    .map(v => String(v || '').trim().toUpperCase())
    .filter(Boolean);

  const instructionSaysYesNo = TFNG_YES_NO_PATTERN.test(combinedText);
  const instructionSaysTrueFalse = TFNG_TRUE_FALSE_PATTERN.test(combinedText);
  const keySaysYesNo = hintsUpper.some(v => v === 'YES' || v === 'NO' || v === 'Y' || v === 'N');
  const keySaysTrueFalse = hintsUpper.some(v => v === 'TRUE' || v === 'FALSE' || v === 'T' || v === 'F');

  if (instructionSaysYesNo && !instructionSaysTrueFalse) {
    return ['YES', 'NO', 'NOT GIVEN'];
  }
  if (instructionSaysTrueFalse && !instructionSaysYesNo) {
    return ['TRUE', 'FALSE', 'NOT GIVEN'];
  }
  if (keySaysYesNo && !keySaysTrueFalse) {
    return ['YES', 'NO', 'NOT GIVEN'];
  }
  if (upperOpts.includes('YES') && upperOpts.includes('NO')) {
    return ['YES', 'NO', 'NOT GIVEN'];
  }
  if (opts.length >= 2) return opts;
  return ['TRUE', 'FALSE', 'NOT GIVEN'];
}

/**
 * Normalizes raw answer string(s) for any Reading/Listening question type cleanly:
 * - Preserves fill-in-the-blank phrases containing "and" or commas (e.g. "bread and butter", "1,200")
 * - Expands T/F/NG and Y/N/NG shorthands and reconciles YES/NO vs TRUE/FALSE options
 * - Matches Roman numerals (iv / IV) and single-letter codes ((A) / A. / a) to canonical options
 * - Only splits multi-choice tokens on `,` / `&` / `and` when the question is multi-select MCQ
 */
export function normalizeReadingAnswerValuesForQuestion(rawValues = [], question = {}) {
  const arr = (Array.isArray(rawValues) ? rawValues : [rawValues])
    .map(v => String(v ?? '').trim())
    .filter(Boolean);
  if (arr.length === 0) return { correctAnswer: '', correctAnswers: [] };

  const type = String(question?.type || 'fill').toLowerCase();
  const options = Array.isArray(question?.options) ? question.options.filter(Boolean) : [];
  const startNum = Number(question?.questionNumber);
  const endNum = Number(question?.questionEndNumber);
  const isRangeMultiMcq =
    type === 'mcq' &&
    ((Number.isFinite(startNum) && Number.isFinite(endNum) && endNum > startNum) ||
      Number(question?.requiredSelections) > 1);

  if (options.length > 0 || type === 'tfng' || type === 'matching_headings' || type === 'matching_information' || type === 'matching_features' || type === 'correct_ending') {
    const tokens = [];
    for (const entry of arr) {
      // Check whole entry against canonical options FIRST so single-choice MCQ options
      // containing commas, slashes, "&", or "and" (e.g. "B. speed and efficiency") are never split!
      if (options.length > 0 && matchChoiceOption(entry, options)) {
        tokens.push(entry);
        continue;
      }
      if (type === 'mcq' && /[,;|/&]|\band\b/i.test(entry)) {
        const split = entry
          .split(/\s*(?:,|;|\||\/|&|\band\b)\s*/i)
          .map(s => s.trim())
          .filter(Boolean);
        const allMatchOpts =
          split.length > 1 &&
          options.length > 0 &&
          split.every(part => Boolean(matchChoiceOption(part, options)));
        if (isRangeMultiMcq || allMatchOpts) {
          tokens.push(...split);
          continue;
        }
      }
      if (type !== 'mcq' && options.length > 0 && /[|/]/.test(entry)) {
        const altParts = entry
          .split(/\s*[|/]\s*/)
          .map(s => s.trim())
          .filter(Boolean);
        if (altParts.length > 1 && altParts.every(p => Boolean(matchChoiceOption(p, options)))) {
          tokens.push(...altParts);
          continue;
        }
      }
      tokens.push(entry);
    }

    const mapped = Array.from(
      new Set(
        tokens
          .map(tok => {
            const matched = options.length > 0 ? matchChoiceOption(tok, options) : '';
            if (matched) return matched;
            if (type === 'matching_headings') {
              const roman = tok.replace(/^\(\s*|\s*\)$/g, '').replace(/[.:\s]+$/g, '');
              if (/^(?:xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)$/i.test(roman)) {
                return roman.toLowerCase();
              }
            }
            if (type === 'matching_information' || type === 'matching_features' || type === 'correct_ending') {
              const letter = tok.replace(/^\(\s*|\s*\)$/g, '').replace(/[.:\s]+$/g, '');
              if (/^[A-Za-z]$/.test(letter)) return letter.toUpperCase();
            }
            return tok;
          })
          .filter(Boolean)
      )
    );

    if (type === 'mcq') {
      return {
        correctAnswer: mapped[0] || '',
        correctAnswers: mapped
      };
    }
    return {
      correctAnswer: mapped.length > 1 ? mapped.join('|') : (mapped[0] || ''),
      correctAnswers: []
    };
  }

  const normalizedParts = [];
  for (const entry of arr) {
    const parts = entry
      .split(/\s*[|/]\s*/)
      .map(s => s.trim())
      .filter(Boolean);
    normalizedParts.push(...(parts.length > 0 ? parts : [entry]));
  }
  const uniqueText = Array.from(new Set(normalizedParts));
  return {
    correctAnswer: uniqueText.join('|'),
    correctAnswers: []
  };
}

function toPositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function getEnd(question) {
  const start = question.questionNumber;
  const end = toPositiveInt(question.questionEndNumber);
  return end && end > start ? end : start;
}

export function listClozeNumbers(clozeText = '') {
  const seen = new Set();
  const ordered = [];
  String(clozeText || '').replace(CLOZE_TOKEN_REGEX, (token, a, b, c) => {
    const num = toPositiveInt(a || b || c);
    if (num && !seen.has(num)) {
      seen.add(num);
      ordered.push(num);
    }
    return token;
  });
  return ordered;
}

export function remapClozeNumbers(clozeText = '', mapFn) {
  return String(clozeText || '').replace(CLOZE_TOKEN_REGEX, (token, a, b, c) => {
    const num = toPositiveInt(a || b || c);
    if (!num) return token;
    const next = mapFn(num);
    if (!toPositiveInt(next) || next === num) return token;
    return token.replace(String(num), String(next));
  });
}

function normalizePrompt(text = '') {
  return String(text || '')
    .replace(LEADING_NUMBER_REGEX, '')
    .replace(/^[\s.):\-–—]+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9à-ỹ]+/gi, ' ')
    .trim();
}

function isPlaceholderPrompt(text = '') {
  const norm = normalizePrompt(text);
  return !norm || /^(?:câu hỏi|question|ô trống(?: số)?|điền vào chỗ trống|blank)(?:\s+\d+)?$/i.test(norm);
}

function promptsLooselyMatch(a = '', b = '') {
  if (isPlaceholderPrompt(a) || isPlaceholderPrompt(b)) return true;
  const na = normalizePrompt(a);
  const nb = normalizePrompt(b);
  if (!na || !nb) return true;
  if (na === nb) return true;
  if (na.length >= 16 && nb.length >= 16 && (na.includes(nb) || nb.includes(na))) return true;
  const wordsA = new Set(na.split(/\s+/).filter(Boolean));
  const wordsB = new Set(nb.split(/\s+/).filter(Boolean));
  if (wordsA.size >= 4 && wordsB.size >= 4) {
    let common = 0;
    wordsA.forEach(w => { if (wordsB.has(w)) common += 1; });
    const unionSize = wordsA.size + wordsB.size - common;
    if (unionSize > 0 && common / unionSize >= 0.72) return true;
  }
  return false;
}

function questionRichnessScore(q = {}) {
  let score = 0;
  if (!isPlaceholderPrompt(q.question)) score += 100;
  if (Array.isArray(q.options) && q.options.length > 0) score += 30;
  if (hasAnswer(q)) score += 20;
  if (!q._inferred) score += 10;
  score += Math.min(80, String(q.question || '').trim().length) / 10;
  return score;
}

function rewriteLeadingNumber(text, start, end) {
  const raw = String(text || '');
  const match = raw.match(LEADING_NUMBER_REGEX);
  if (!match) return raw;
  const label = end && end > start ? `${start}-${end}` : `${start}`;
  return raw.replace(LEADING_NUMBER_REGEX, `${match[1]}${label}`);
}

function hasAnswer(question) {
  return Boolean(String(question.correctAnswer || '').trim()) ||
    (Array.isArray(question.correctAnswers) && question.correctAnswers.length > 0);
}

function shiftQuestion(question, delta) {
  if (!delta) return question;
  const next = { ...question, questionNumber: question.questionNumber + delta };
  if (toPositiveInt(question.questionEndNumber)) next.questionEndNumber = question.questionEndNumber + delta;
  if (toPositiveInt(question.blankNum)) next.blankNum = question.blankNum + delta;
  return next;
}

function formatNumberList(nums) {
  const sorted = Array.from(new Set(nums)).sort((a, b) => a - b);
  return sorted.length > 12 ? `${sorted.slice(0, 12).join(', ')}…` : sorted.join(', ');
}

/**
 * Build a { number: [answers] } lookup from an optional AI answerKey array/object.
 * Supports both single question numbers (11) and range keys ("11-12", "11 & 12", or { questionNumber: 11, questionEndNumber: 12 }).
 */
export function buildAnswerKeyMap(rawAnswerKey) {
  const map = new Map();
  const parseRange = (numValue, endValue = null) => {
    const directStart = toPositiveInt(numValue);
    const directEnd = toPositiveInt(endValue);
    if (directStart) {
      return {
        start: directStart,
        end: directEnd && directEnd > directStart && directEnd - directStart <= 4 ? directEnd : directStart
      };
    }
    const rawStr = String(numValue ?? '').trim();
    const m = rawStr.match(/^(?:(?:questions?|q|câu)\s*)?(\d{1,3})\s*(?:[-–—&/,]|\band\b)\s*(\d{1,3})$/i);
    if (m) {
      const start = toPositiveInt(m[1]);
      const end = toPositiveInt(m[2]);
      if (start && end && end > start && end - start <= 4) {
        return { start, end };
      }
    }
    return null;
  };
  const add = (numValue, answersValue, endValue = null) => {
    const range = parseRange(numValue, endValue);
    if (!range) return;
    const answers = (Array.isArray(answersValue) ? answersValue : [answersValue])
      .map(answer => String(answer ?? '').trim())
      .filter(Boolean);
    if (!answers.length) return;

    const span = range.end - range.start + 1;
    if (span === 1) {
      map.set(range.start, answers);
      return;
    }

    let expanded = answers;
    if (expanded.length === 1) {
      const split = expanded[0]
        .split(/\s*(?:,|;|\||\/|&|\band\b)\s*/i)
        .map(s => s.trim())
        .filter(Boolean);
      if (split.length === span) {
        expanded = split;
      }
    }
    if (expanded.length === span) {
      for (let i = 0; i < span; i += 1) {
        map.set(range.start + i, [expanded[i]]);
      }
    } else {
      map.set(range.start, expanded);
    }
  };
  if (Array.isArray(rawAnswerKey)) {
    rawAnswerKey.forEach(entry => {
      if (!entry || typeof entry !== 'object') return;
      add(
        entry.questionNumber ?? entry.number ?? entry.num,
        entry.answers ?? entry.answer ?? entry.correctAnswer,
        entry.questionEndNumber ?? entry.endNumber ?? null
      );
    });
  } else if (rawAnswerKey && typeof rawAnswerKey === 'object') {
    Object.entries(rawAnswerKey).forEach(([key, value]) => add(key, value));
  }
  return map;
}

/**
 * @param {Array<{title, passageText, clozeText, questions}>} rawPassages passages in PDF order.
 *   Each question may carry questionNumber / questionEndNumber / blankNum (possibly wrong or missing).
 * @param {{ answerKey?: Map<number, string[]> }} options
 * @returns {{ passages: Array, warnings: string[] }}
 */
export function repairReadingPdfNumbering(rawPassages = [], { answerKey = new Map() } = {}) {
  const warnings = [];
  const inferred = [];
  const renumbered = [];

  // 1. Fill in missing printed numbers using neighbouring questions (keeping AI/PDF order).
  let passages = rawPassages.map((passage, passageIdx) => {
    const list = (Array.isArray(passage.questions) ? passage.questions : []).map(q => {
      const questionNumber = toPositiveInt(q.questionNumber) || toPositiveInt(q.blankNum);
      return { ...q, questionNumber: questionNumber || null };
    });
    list.forEach((q, idx) => {
      if (q.questionNumber) return;
      let guess = null;
      for (let back = idx - 1; back >= 0; back -= 1) {
        if (list[back].questionNumber) {
          guess = getEnd(list[back]) + (idx - back);
          break;
        }
      }
      if (!guess) {
        for (let fwd = idx + 1; fwd < list.length; fwd += 1) {
          if (list[fwd].questionNumber && !list[fwd]._inferred) {
            guess = Math.max(1, list[fwd].questionNumber - (fwd - idx));
            break;
          }
        }
      }
      q.questionNumber = guess || idx + 1;
      q._inferred = true;
      inferred.push(q.questionNumber);
    });
    return { ...passage, _order: passageIdx, questions: list };
  });

  // 2. Put passages in printed order when their ranges are disjoint; otherwise keep PDF order.
  const ranges = passages.map(p => {
    const nums = p.questions.map(q => q.questionNumber);
    return nums.length ? { min: Math.min(...nums), max: Math.max(...p.questions.map(getEnd)) } : null;
  });
  const disjoint = ranges.every((range, i) =>
    !range || ranges.every((other, j) => i === j || !other || range.max < other.min || other.max < range.min)
  );
  if (disjoint) {
    passages = passages
      .map((p, i) => ({ p, key: ranges[i]?.min ?? Number.POSITIVE_INFINITY, i }))
      .sort((a, b) => a.key - b.key || a.i - b.i)
      .map(item => item.p);
  }

  // 3. Per passage: merge exact/near duplicates & placeholders, then bump remaining colliding numbers.
  passages = passages.map(passage => {
    const sorted = passage.questions
      .map((q, idx) => ({ q, idx }))
      .sort((a, b) => a.q.questionNumber - b.q.questionNumber || questionRichnessScore(b.q) - questionRichnessScore(a.q) || a.idx - b.idx)
      .map(item => item.q);
    const result = [];
    let lastEnd = 0;
    sorted.forEach(q => {
      const prev = result[result.length - 1];
      const sameOptions = (a, b) => {
        const oa = Array.isArray(a?.options) ? a.options.map(x => String(x || '').trim()).filter(Boolean) : [];
        const ob = Array.isArray(b?.options) ? b.options.map(x => String(x || '').trim()).filter(Boolean) : [];
        return oa.length >= 2 && oa.length === ob.length && oa.join('||') === ob.join('||');
      };
      if (
        prev &&
        prev.type === 'mcq' &&
        q.type === 'mcq' &&
        Math.max(1, Number(prev.requiredSelections) || 1) > 1 &&
        getEnd(prev) === prev.questionNumber &&
        q.questionNumber === prev.questionNumber + 1 &&
        (normalizePrompt(prev.question) === normalizePrompt(q.question) || sameOptions(prev, q))
      ) {
        // Two consecutive multi-select MCQ entries representing the same Choose TWO/THREE group -> merge into one range card
        prev.questionEndNumber = Math.max(
          q.questionNumber,
          prev.questionNumber + Math.max(1, Number(prev.requiredSelections) || 1) - 1
        );
        const mergedAnswers = Array.from(
          new Set([
            ...(Array.isArray(prev.correctAnswers) ? prev.correctAnswers : prev.correctAnswer ? [prev.correctAnswer] : []),
            ...(Array.isArray(q.correctAnswers) ? q.correctAnswers : q.correctAnswer ? [q.correctAnswer] : [])
          ].filter(Boolean))
        );
        if (mergedAnswers.length > 0) {
          prev.correctAnswers = mergedAnswers;
          prev.correctAnswer = mergedAnswers[0];
        }
        lastEnd = Math.max(lastEnd, getEnd(prev));
        return;
      }
      if (prev && q.questionNumber <= lastEnd) {
        const samePrompt = promptsLooselyMatch(prev.question, q.question);
        const sameSlot = q.questionNumber >= prev.questionNumber && q.questionNumber <= getEnd(prev);
        const overlapsMultiRangeMcq =
          sameSlot &&
          getEnd(prev) > prev.questionNumber &&
          prev.type === 'mcq' &&
          (q.type === 'mcq' || sameOptions(prev, q));
        if ((samePrompt && sameSlot) || overlapsMultiRangeMcq) {
          if (isPlaceholderPrompt(prev.question) && !isPlaceholderPrompt(q.question)) {
            prev.question = q.question;
          }
          if ((!Array.isArray(prev.options) || prev.options.length === 0) && Array.isArray(q.options) && q.options.length > 0) {
            prev.options = [...q.options];
          }
          if (prev.type === 'mcq' && (overlapsMultiRangeMcq || Math.max(1, Number(prev.requiredSelections) || 1) > 1)) {
            const mergedAnswers = Array.from(
              new Set([
                ...(Array.isArray(prev.correctAnswers) ? prev.correctAnswers : prev.correctAnswer ? [prev.correctAnswer] : []),
                ...(Array.isArray(q.correctAnswers) ? q.correctAnswers : q.correctAnswer ? [q.correctAnswer] : [])
              ].filter(Boolean))
            );
            if (mergedAnswers.length > 0) {
              prev.correctAnswers = mergedAnswers;
              prev.correctAnswer = mergedAnswers[0];
            }
          } else if (!hasAnswer(prev) && hasAnswer(q)) {
            prev.correctAnswer = q.correctAnswer;
            if (q.correctAnswers) prev.correctAnswers = q.correctAnswers;
          }
          return;
        }
        const width = getEnd(q) - q.questionNumber;
        const from = q.questionNumber;
        q.questionNumber = lastEnd + 1;
        if (width > 0) q.questionEndNumber = q.questionNumber + width;
        if (q.blankNum) q.blankNum = q.questionNumber;
        renumbered.push(`${from}→${q.questionNumber}`);
      }
      result.push(q);
      lastEnd = Math.max(lastEnd, getEnd(q));
    });
    return { ...passage, questions: result };
  });

  // 4. Passages that genuinely restarted numbering (e.g. Passage 2 printed as 1..13) continue from the previous one.
  //    Never cascade-shift Passage 2 (14..26) or Passage 3 (27..40) upward if an earlier passage inflated slightly.
  let prevMaxEnd = 0;
  passages = passages.map((passage, passageIdx) => {
    if (passage.questions.length === 0) return passage;
    const minStart = Math.min(...passage.questions.map(q => q.questionNumber));
    const maxEnd = Math.max(...passage.questions.map(getEnd));
    let next = passage;
    const genuinelyRestarted = minStart <= 4 || (passageIdx >= 1 && prevMaxEnd >= 10 && minStart <= 5);
    if (minStart <= prevMaxEnd && genuinelyRestarted) {
      const delta = prevMaxEnd + 1 - minStart;
      const oldNumbers = new Set(passage.questions.flatMap(q => [q.questionNumber, q.blankNum].filter(Boolean)));
      const clozeNums = listClozeNumbers(passage.clozeText);
      const clozeFollowsQuestions = clozeNums.length > 0 && clozeNums.every(n => oldNumbers.has(n));
      next = {
        ...passage,
        clozeText: clozeFollowsQuestions
          ? remapClozeNumbers(passage.clozeText, n => n + delta)
          : passage.clozeText,
        questions: passage.questions.map(q => shiftQuestion(q, delta))
      };
      warnings.push(
        `Passage ${passageIdx + 1}: AI đánh lại số từ ${minStart}, đã tự nối tiếp thành ${minStart + delta}–${Math.max(...next.questions.map(getEnd))}.`
      );
    }
    prevMaxEnd = Math.max(prevMaxEnd, ...(next.questions.length ? next.questions.map(getEnd) : [maxEnd]));
    return next;
  });

  // 4.5. Route misplaced clozeText chunks across passages before creating any missing fill questions
  //      (prevents e.g. Passage 3's Questions 33-37 cloze block from spawning duplicate fill questions in Passage 2).
  if (passages.length > 1) {
    const ownerPassageByNum = new Map();
    passages.forEach((p, pIdx) => {
      p.questions.forEach(q => {
        for (let n = q.questionNumber; n <= getEnd(q); n += 1) {
          if (!ownerPassageByNum.has(n)) ownerPassageByNum.set(n, pIdx);
        }
      });
    });
    const routedChunks = passages.map(() => []);
    const seenChunkSig = passages.map(() => new Set());
    let movedAnyChunk = false;
    passages.forEach((p, pIdx) => {
      const rawCloze = String(p.clozeText || '').trim();
      if (!rawCloze) return;
      const chunks = splitClozeTextIntoOrderedChunks(rawCloze);
      if (chunks.length === 0) {
        routedChunks[pIdx].push({ clozeText: rawCloze, blanks: [], displayNum: Number.POSITIVE_INFINITY, originalChunkIdx: 0 });
        return;
      }
      chunks.forEach(chunk => {
        let targetIdx = pIdx;
        if (chunk.blanks.length > 0) {
          const votes = new Map();
          chunk.blanks.forEach(b => {
            const owner = ownerPassageByNum.get(b);
            if (typeof owner === 'number') votes.set(owner, (votes.get(owner) || 0) + 1);
          });
          let bestIdx = pIdx;
          let bestVotes = votes.get(pIdx) || 0;
          votes.forEach((v, candIdx) => {
            if (v > bestVotes) {
              bestVotes = v;
              bestIdx = candIdx;
            }
          });
          if (bestIdx !== pIdx && bestVotes > (votes.get(pIdx) || 0)) {
            targetIdx = bestIdx;
            movedAnyChunk = true;
          }
        }
        const sig = chunk.blanks.length > 0 ? chunk.blanks.slice().sort((a, b) => a - b).join(',') : '';
        if (sig && seenChunkSig[targetIdx].has(sig)) {
          movedAnyChunk = true;
          return;
        }
        if (sig) seenChunkSig[targetIdx].add(sig);
        routedChunks[targetIdx].push(chunk);
      });
    });
    if (movedAnyChunk) {
      passages = passages.map((p, pIdx) => ({
        ...p,
        clozeText: routedChunks[pIdx]
          .slice()
          .sort((a, b) => a.displayNum - b.displayNum || (a.originalChunkIdx || 0) - (b.originalChunkIdx || 0))
          .map(c => c.clozeText)
          .filter(Boolean)
          .join('\n\n')
          .trim()
      }));
    }
  }

  // 5. Link inline cloze gaps {{N}} to fill / summary_box / summary_nobox / diagram_label questions; repair or create missing ones.
  const allPassageCoveredNumbers = new Set();
  passages.forEach(p => p.questions.forEach(q => {
    for (let n = q.questionNumber; n <= getEnd(q); n += 1) allPassageCoveredNumbers.add(n);
  }));
  const created = [];
  passages = passages.map((passage, passageIdx) => {
    const clozeNums = listClozeNumbers(passage.clozeText);
    if (clozeNums.length === 0) return passage;
    let clozeText = passage.clozeText;
    let questions = passage.questions.map(q => ({ ...q }));
    const linkedClozeNumbers = () =>
      new Set(
        questions
          .filter(q => isInlineClozeQuestion(q))
          .map(q => q.blankNum || q.questionNumber)
      );

    // 5a. Match existing questions by printed number: keep summary_box/choice options intact, convert plain text questions to fill.
    clozeNums.forEach(n => {
      const target = questions.find(q => q.questionNumber === n);
      if (!target) return;
      if (isInlineClozeQuestion(target)) {
        target.blankNum = n;
        return;
      }
      if ((!Array.isArray(target.options) || target.options.length === 0) && target.type !== 'tfng') {
        target.type = 'fill';
        target.blankNum = n;
        delete target.correctAnswers;
        delete target.requiredSelections;
      }
    });

    // 5b. Cloze uses a different numbering than the inline blank questions -> map by order.
    let unlinked = clozeNums.filter(n => !linkedClozeNumbers().has(n));
    if (unlinked.length > 0) {
      const clozeSet = new Set(clozeNums);
      const orphanBlanks = questions
        .filter(q => isInlineClozeQuestion(q) && !clozeSet.has(q.blankNum || q.questionNumber))
        .map(q => q.blankNum || q.questionNumber)
        .sort((a, b) => a - b);
      if (orphanBlanks.length === unlinked.length) {
        const mapping = new Map(unlinked.map((n, i) => [n, orphanBlanks[i]]));
        clozeText = remapClozeNumbers(clozeText, n => mapping.get(n) ?? n);
        warnings.push(
          `Passage ${passageIdx + 1}: số ô trống trong bảng/ghi chú (${formatNumberList(unlinked)}) đã được khớp lại theo câu ${formatNumberList(orphanBlanks)}.`
        );
        unlinked = [];
      }
    }

    // 5c. Still missing -> create a fill question only when no passage already owns that question number.
    unlinked.forEach(n => {
      if (questions.some(q => q.questionNumber === n) || allPassageCoveredNumbers.has(n)) return;
      allPassageCoveredNumbers.add(n);
      const answers = answerKey.get(n) || [];
      questions.push({
        type: 'fill',
        blankNum: n,
        questionNumber: n,
        question: `${n}. Ô trống số ${n}`,
        options: [],
        wordLimit: '',
        correctAnswer: answers[0] || '',
        ...(answers.length > 1 ? { correctAnswers: answers } : {})
      });
      created.push(n);
    });

    return { ...passage, clozeText, questions };
  });

  // 6. Answers from the answer key, canonical option matching, consistent blankNum, matching printed prefix, final sort.
  passages = passages.map(passage => {
    const clozeSet = new Set(listClozeNumbers(passage.clozeText));
    const passageLetters = extractPassageParagraphLetters(passage.passageText);
    const defaultParagraphLetters = passageLetters.length >= 2 ? passageLetters : ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

    const sortedRaw = repairMatchingHeadingsOptionsForPassage(
      [...passage.questions].sort((a, b) => a.questionNumber - b.questionNumber),
      passage.passageText
    );

    // Propagate shared options across consecutive matching / word-box / flowchart questions
    for (let k = 0; k < sortedRaw.length; k++) {
      const curr = sortedRaw[k];
      if (
        curr.type === 'matching_features' ||
        curr.type === 'matching_headings' ||
        curr.type === 'matching' ||
        curr.type === 'flowchart_completion' ||
        curr.type === 'summary_box'
      ) {
        const currOpts = Array.isArray(curr.options) ? curr.options.filter(Boolean) : [];
        if (currOpts.length === 0) {
          let donor = null;
          for (let m = k - 1; m >= 0 && sortedRaw[m].type === curr.type; m--) {
            if (Array.isArray(sortedRaw[m].options) && sortedRaw[m].options.length > 0) {
              donor = sortedRaw[m];
              break;
            }
          }
          if (!donor) {
            for (let m = k + 1; m < sortedRaw.length && sortedRaw[m].type === curr.type; m++) {
              if (Array.isArray(sortedRaw[m].options) && sortedRaw[m].options.length > 0) {
                donor = sortedRaw[m];
                break;
              }
            }
          }
          if (donor) {
            curr.options = [...donor.options];
            if (!curr.instruction && donor.instruction) curr.instruction = donor.instruction;
            if (donor.hasNB) curr.hasNB = true;
          }
        }
      }
    }

    return {
      ...passage,
      questions: sortedRaw
        .map(q => {
          const next = { ...q };
          delete next._inferred;
          if (next.type === 'fill' || (isInlineClozeQuestion(next) && clozeSet.has(next.questionNumber))) {
            next.blankNum = next.questionNumber;
          } else {
            delete next.blankNum;
          }
          const end = getEnd(next);
          if (end > next.questionNumber) next.questionEndNumber = end;
          else delete next.questionEndNumber;

          // Auto-repair matching_information options if empty
          if (next.type === 'matching_information') {
            const currentOpts = Array.isArray(next.options) ? next.options.filter(Boolean) : [];
            if (currentOpts.length === 0) {
              next.options = defaultParagraphLetters;
              if (!next.instruction) next.instruction = 'Which paragraph contains the following information?';
              next.hasNB = true;
            }
          }

          if (next.type === 'tfng') {
            const keyHints = answerKey.get(next.questionNumber) || [];
            next.options = resolveTfngOptionsForQuestion(next, [
              ...keyHints,
              next.correctAnswer || ''
            ]);
          }

          // Authoritative printed / external Answer Key ALWAYS takes precedence over AI's inline guess!
          const keyedRange = [];
          const qEndForKey = next.questionEndNumber && next.questionEndNumber > next.questionNumber
            ? next.questionEndNumber
            : next.questionNumber;
          for (let n = next.questionNumber; n <= qEndForKey; n += 1) {
            const vals = answerKey.get(n);
            if (Array.isArray(vals) && vals.length > 0) keyedRange.push(...vals);
          }

          const rawSelected =
            keyedRange.length > 0
              ? keyedRange
              : Array.isArray(next.correctAnswers) && next.correctAnswers.length > 0
              ? next.correctAnswers
              : next.correctAnswer
              ? [next.correctAnswer]
              : [];

          if (rawSelected.length > 0) {
            const normalized = normalizeReadingAnswerValuesForQuestion(rawSelected, next);
            if (normalized.correctAnswer) {
              next.correctAnswer = normalized.correctAnswer;
            }
            if (next.type === 'mcq' && normalized.correctAnswers.length > 0) {
              next.correctAnswers = normalized.correctAnswers;
            }
          }
          next.question = rewriteLeadingNumber(next.question, next.questionNumber, next.questionEndNumber);
          return next;
        })
        .sort((a, b) => a.questionNumber - b.questionNumber)
    };
  }).map(({ _order, ...passage }) => passage);

  if (inferred.length) {
    warnings.push(`AI không đọc được số của câu ${formatNumberList(inferred)} nên đã tự suy ra theo câu liền kề.`);
  }
  if (renumbered.length) {
    warnings.push(`Đã sửa số câu bị trùng: ${renumbered.slice(0, 8).join(', ')}${renumbered.length > 8 ? '…' : ''}.`);
  }
  if (created.length) {
    warnings.push(`Đã tạo thêm câu điền cho ô trống ${formatNumberList(created)} (AI bỏ sót) — hãy kiểm tra đáp án.`);
  }

  // 7. Report gaps (do not block import).
  const covered = new Set();
  passages.forEach(p => p.questions.forEach(q => {
    for (let n = q.questionNumber; n <= getEnd(q); n += 1) covered.add(n);
  }));
  const maxNum = covered.size ? Math.max(...covered) : 0;
  const missing = [];
  for (let n = 1; n <= maxNum; n += 1) if (!covered.has(n)) missing.push(n);
  if (missing.length) {
    warnings.push(`Đề còn thiếu câu ${formatNumberList(missing)} — hãy bổ sung bằng tay nếu PDF có các câu này.`);
  }

  return { passages, warnings };
}
