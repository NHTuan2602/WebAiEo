/**
 * Pure presentation helpers for Computer-Delivered IELTS ExamMode UI.
 * Supports question numbering, matching-matrix grouping, passage block parsing,
 * inline highlight segmentation, and dynamic question range labels.
 */
import { extractBlankNumbers, isInlineClozeQuestion } from './clozeHelpers.js';
import { getObjectiveAnswerMaxScore, getQuestionCorrectAnswers, matchChoiceOption } from './examHelpers.js';

const STANDARD_VERDICT_OPTIONS = new Set(['TRUE', 'FALSE', 'YES', 'NO', 'NOT GIVEN']);
const ROMAN_HEADING_SEQUENCE = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];

export function isBareRomanOptionList(options = []) {
  if (!Array.isArray(options) || options.length === 0) return false;
  const trimmed = options.map(o => String(o || '').trim()).filter(Boolean);
  if (trimmed.length === 0) return false;
  return trimmed.every(o => /^(?:xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)\.?$/i.test(o));
}

/**
 * Extracts a structured List of Headings (e.g. ["i. Why it is necessary...", "ii. ..."])
 * from raw instruction or passage text when an extractor placed the printed headings list
 * into `instruction` or `passageText` instead of `options`.
 */
export function extractRomanHeadingsListFromText(rawText = '') {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return { headings: [], cleanedText: text };

  // Pattern A: Line-based headings (supports wrapped continuation lines)
  const rawLines = text.split('\n');
  const foundByNumeral = new Map();
  let activeRoman = null;
  let blockStartIdx = -1;
  let blockEndIdx = -1;
  let listHeaderIdx = -1;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i].trim();
    if (!line) {
      activeRoman = null;
      continue;
    }
    if (/^list\s+of\s+headings\s*:?$/i.test(line)) {
      listHeaderIdx = i;
      continue;
    }
    const m = line.match(/^(?:\(\s*)?(xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)(?:\s*\)|\s*[.):\-–—]|\s{2,}|\t)\s*(.+)$/i);
    if (m) {
      const code = m[1].toLowerCase();
      const body = m[2].trim();
      // Guard against English pronoun "I ..." (uppercase "I " without punctuation) inside normal prose
      const isBareCapitalI = m[1] === 'I' && !/^I\s*[.):\-–—]/.test(line) && foundByNumeral.size === 0;
      if (!isBareCapitalI && body.length >= 3) {
        if (blockStartIdx === -1) blockStartIdx = listHeaderIdx >= 0 && i - listHeaderIdx <= 2 ? listHeaderIdx : i;
        blockEndIdx = i;
        foundByNumeral.set(code, body);
        activeRoman = code;
        continue;
      }
    }
    if (
      activeRoman &&
      !/^(?:questions?\s+\d|paragraph\s+[A-L]\b|\d{1,2}\s*[.):\-–—]|nb\b|choose\s+the\s+correct|write\s+the\s+correct)/i.test(line)
    ) {
      const prev = foundByNumeral.get(activeRoman) || '';
      if (prev.length + line.length <= 220) {
        foundByNumeral.set(activeRoman, `${prev} ${line}`.replace(/\s+/g, ' ').trim());
        blockEndIdx = i;
        continue;
      }
    }
    activeRoman = null;
  }

  const orderedFromLines = ROMAN_HEADING_SEQUENCE
    .filter(code => foundByNumeral.has(code))
    .map(code => `${code}. ${foundByNumeral.get(code)}`);
  if (orderedFromLines.length >= 3 && foundByNumeral.has('i') && foundByNumeral.has('ii')) {
    const remainingLines = rawLines.filter((_, idx) => idx < blockStartIdx || idx > blockEndIdx);
    return {
      headings: orderedFromLines,
      cleanedText: remainingLines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
    };
  }

  // Pattern B: Inline semicolon/single-line list ("List of Headings: i. ...; ii. ...; iii. ...")
  const inlineMarker = text.search(/(?:list\s+of\s+headings\s*:?\s*|(?:^|[\n;:]\s*))i(?:\s*[.):\-–—]\s*|\s+)(?=[A-Z])/i);
  if (inlineMarker >= 0) {
    const slice = text.slice(inlineMarker).replace(/^list\s+of\s+headings\s*:?\s*/i, '');
    const tokenRegex = /(?:^|[\n;:]\s*|\s{2,})(xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)(?:\s*[.):\-–—]\s*|\s+)(?=[A-Z])/gi;
    const matches = [];
    let tm;
    while ((tm = tokenRegex.exec(slice)) !== null) {
      matches.push({
        code: tm[1].toLowerCase(),
        matchStart: tm.index,
        contentStart: tm.index + tm[0].length
      });
    }
    const inlineMap = new Map();
    for (let idx = 0; idx < matches.length; idx += 1) {
      const curr = matches[idx];
      const endPos = idx + 1 < matches.length ? matches[idx + 1].matchStart : slice.length;
      const body = slice.slice(curr.contentStart, endPos).replace(/[;\s]+$/, '').replace(/\s+/g, ' ').trim();
      if (body.length >= 3 && !inlineMap.has(curr.code)) {
        inlineMap.set(curr.code, body);
      }
    }
    const orderedInline = ROMAN_HEADING_SEQUENCE
      .filter(code => inlineMap.has(code))
      .map(code => `${code}. ${inlineMap.get(code)}`);
    if (orderedInline.length >= 3 && inlineMap.has('i') && inlineMap.has('ii')) {
      const before = text.slice(0, inlineMarker).replace(/list\s+of\s+headings\s*:?\s*$/i, '').trim();
      return {
        headings: orderedInline,
        cleanedText: before
      };
    }
  }

  return { headings: [], cleanedText: text };
}

/**
 * Rescues missing/bare Roman-numeral options on `matching_headings` questions in a passage
 * from sibling questions, `instruction`, or `passageText`, and canonicalizes `correctAnswer`.
 */
export function repairMatchingHeadingsOptionsForPassage(questions = [], passageText = '') {
  if (!Array.isArray(questions) || questions.length === 0) return questions;
  const headingIndices = [];
  for (let i = 0; i < questions.length; i += 1) {
    if (questions[i]?.type === 'matching_headings') headingIndices.push(i);
  }
  if (headingIndices.length === 0) return questions;

  // Check if any matching_headings question already carries full heading texts
  let fullHeadings = null;
  for (const idx of headingIndices) {
    const opts = Array.isArray(questions[idx]?.options)
      ? questions[idx].options.map(o => String(o || '').trim()).filter(Boolean)
      : [];
    if (opts.length >= 3 && !isBareRomanOptionList(opts)) {
      fullHeadings = opts;
      break;
    }
  }

  // Otherwise rescue from any question's instruction in this group
  const cleanedInstructionMap = new Map();
  if (!fullHeadings) {
    for (const idx of headingIndices) {
      const instr = String(questions[idx]?.instruction || '').trim();
      if (!instr) continue;
      const extracted = extractRomanHeadingsListFromText(instr);
      if (extracted.headings.length >= 3) {
        fullHeadings = extracted.headings;
        cleanedInstructionMap.set(
          idx,
          extracted.cleanedText || 'Choose the correct heading for each paragraph from the list of headings below.'
        );
        break;
      }
    }
  }

  // Fallback: rescue from passageText if a printed List of Headings leaked into the passage
  if (!fullHeadings && passageText) {
    const extractedFromPassage = extractRomanHeadingsListFromText(passageText);
    if (extractedFromPassage.headings.length >= 3) {
      fullHeadings = extractedFromPassage.headings;
    }
  }

  if (!fullHeadings || fullHeadings.length < 3) return questions;

  return questions.map((q, idx) => {
    if (q?.type !== 'matching_headings') return q;
    const opts = Array.isArray(q.options) ? q.options.map(o => String(o || '').trim()).filter(Boolean) : [];
    const needsOptionsUpgrade = opts.length === 0 || isBareRomanOptionList(opts);
    if (!needsOptionsUpgrade && !cleanedInstructionMap.has(idx)) return q;

    const nextOptions = needsOptionsUpgrade ? [...fullHeadings] : opts;
    let nextInstruction = q.instruction || '';
    if (cleanedInstructionMap.has(idx)) {
      nextInstruction = cleanedInstructionMap.get(idx);
    } else if (nextInstruction) {
      const stripped = extractRomanHeadingsListFromText(nextInstruction);
      if (stripped.headings.length >= 3) {
        nextInstruction = stripped.cleanedText || 'Choose the correct heading for each paragraph from the list of headings below.';
      }
    }
    const rawAns = String(q.correctAnswer || '').trim();
    const mappedAns = rawAns ? (matchChoiceOption(rawAns, nextOptions) || rawAns) : rawAns;

    return {
      ...q,
      options: nextOptions,
      instruction: nextInstruction || 'Choose the correct heading for each paragraph from the list of headings below.',
      ...(rawAns ? { correctAnswer: mappedAns } : {})
    };
  });
}

/** Extract lettered paragraphs (e.g. A, B, C, D, E, F, G) from passage text if present. */
export function extractPassageParagraphLetters(passageText = '') {
  const text = String(passageText || '').replace(/\r\n/g, '\n');
  if (!text.trim()) return [];
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const found = new Set();
  for (const line of lines) {
    const m = line.match(/^(?:\[?([A-I])\]?[\s.)\t]|paragraph\s+([A-I])\b)/i);
    if (m) {
      found.add((m[1] || m[2]).toUpperCase());
    }
  }
  const sorted = Array.from(found).sort();
  if (sorted.length >= 2 && sorted[0] === 'A') {
    return sorted;
  }
  return [];
}

/** Returns standard official Cambridge IELTS instructions for a question group when missing. */
export function getStandardGroupInstruction(question, options = []) {
  if (question?.instruction) return question.instruction;
  const type = question?.type;
  if (type === 'matching_information' || type === 'matching_info') {
    return 'Which paragraph contains the following information?';
  }
  if (type === 'matching_headings') {
    return 'Choose the correct heading for each paragraph from the list of headings below.';
  }
  if (type === 'matching_features') {
    return 'Match each statement with the correct item from the list below.';
  }
  if (type === 'summary_box') {
    return 'Complete the summary using the list of words, A-I, below.';
  }
  if (type === 'summary_nobox' || type === 'fill') {
    const limit = question?.wordLimit || 'ONE WORD ONLY';
    return `Complete the summary below. Write ${limit} from the passage for each answer.`;
  }
  if (type === 'tfng') {
    const isYesNo = Array.isArray(options) && options.some(o => /YES|NO/i.test(o));
    if (isYesNo) {
      return 'Choose YES if the statement agrees with the claims of the writer, choose NO if the statement contradicts the claims of the writer, or NOT GIVEN if it is impossible to say what the writer thinks about this.';
    }
    return 'Do the following statements agree with the information given in the Reading Passage? Choose TRUE, FALSE, or NOT GIVEN.';
  }
  if (type === 'mcq') {
    const count = Number(question?.requiredSelections) || 1;
    if (count === 2) {
      return 'Choose TWO correct answers.';
    }
    if (count === 3) {
      return 'Choose THREE correct answers.';
    }
    if (count > 1) {
      return `Choose ${count} correct answers.`;
    }
    return 'Choose the correct answer.';
  }
  if (type === 'matching') {
    const codes = (Array.isArray(options) ? options : [])
      .map(o => String(o || '').trim().match(/^([A-L])\b/i)?.[1]?.toUpperCase())
      .filter(Boolean);
    const rangeStr =
      codes.length === 3
        ? `${codes[0]}, ${codes[1]} or ${codes[2]}`
        : codes.length >= 2
        ? `${codes[0]}–${codes[codes.length - 1]}`
        : 'A, B or C';
    return `Choose the correct letter, ${rangeStr}, next to each question.`;
  }
  if (type === 'flowchart_completion') {
    if (Array.isArray(options) && options.length > 0) {
      const codes = options
        .map(o => String(o || '').trim().match(/^([A-L])\b/i)?.[1]?.toUpperCase())
        .filter(Boolean);
      const firstC = codes[0] || 'A';
      const lastC = codes[codes.length - 1] || 'H';
      return `Complete the flowchart below. Choose answers from the box and write the correct letter, ${firstC}–${lastC}, next to each question.`;
    }
    const limit = question?.wordLimit || 'ONE WORD ONLY';
    return `Complete the flowchart below. Write ${limit} for each answer.`;
  }
  if (type === 'correct_ending') {
    return 'Complete each sentence with the correct ending from the list below.';
  }
  if (type === 'map_diagram' || type === 'diagram_label') {
    const firstOpt = Array.isArray(options) && options.length > 0 ? options[0] : 'A';
    const lastOpt = Array.isArray(options) && options.length > 1 ? options[options.length - 1] : 'I';
    return `Label the map below. Choose the correct letter, ${firstOpt}–${lastOpt}, next to each question.`;
  }
  return '';
}

/** Extract canonical numeric label for a question (blankNum -> leading regex -> fallback). */
export function getQuestionDisplayNumber(question, fallbackNum = 1) {
  const explicitQuestionNum = Number(question?.questionNumber);
  if (Number.isFinite(explicitQuestionNum) && explicitQuestionNum > 0) {
    return explicitQuestionNum;
  }
  if (typeof question?.blankNum === 'number' && question.blankNum > 0) {
    return question.blankNum;
  }
  const raw = String(question?.question || '').trim();
  const match = raw.match(/^(?:(?:câu|questions?|q)\s*)?(\d+)(?:\s*[-–—]\s*\d+)?(?:\s*[.):\-–—]\s*|\s+|$)/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallbackNum;
}

/** Strip redundant leading question number prefix when rendered inside a boxed number badge. */
export function stripLeadingQuestionNumber(questionText = '') {
  const raw = String(questionText || '').trim();
  return raw.replace(/^(?:(?:câu|questions?|q)\s*)?\d+(?:\s*[-–—]\s*\d+)?(?:\s*[.):\-–—]\s*|\s+)/i, '');
}

/** Compute dynamic question range label (e.g. "1–13" or "14–26") for a part/passage. */
export function getQuestionRangeText(questions = [], globalOffset = 0) {
  if (!Array.isArray(questions) || questions.length === 0) return '';
  const cleaned = sanitizeExamQuestionRanges(questions);
  const nums = cleaned.map((q, idx) => {
    const start = getQuestionDisplayNumber(q, globalOffset + idx + 1);
    const explicitEnd = q?.type === 'mcq' ? Number(q?.questionEndNumber) : NaN;
    return {
      start,
      end: Number.isFinite(explicitEnd) && explicitEnd >= start ? explicitEnd : start
    };
  });
  const minNum = Math.min(...nums.map(item => item.start));
  const maxNum = Math.max(...nums.map(item => item.end));
  return minNum === maxNum ? `${minNum}` : `${minNum}–${maxNum}`;
}

/** Determine whether a question's options form a compact matching-matrix header (e.g. A–I, i–viii). */
function isShortMatrixOptionList(options) {
  if (!Array.isArray(options) || options.length < 3 || options.length > 12) return false;
  const trimmed = options.map(opt => String(opt || '').trim()).filter(Boolean);
  if (trimmed.length !== options.length) return false;
  if (trimmed.every(opt => STANDARD_VERDICT_OPTIONS.has(opt.toUpperCase()))) return false;
  return trimmed.every(opt => /^(?:[A-L]|(?:i{1,3}|iv|vi{0,3}|ix|x|xi{1,2}))$/i.test(opt));
}

const MATRIX_ELIGIBLE_TYPES = new Set([
  'mcq',
  'matching_headings',
  'matching_information',
  'matching_features',
  'summary_box',
  'correct_ending',
  'matching',
  'map_diagram',
  'diagram_label'
]);

const WORD_BOX_GROUP_TYPES = new Set([
  'summary_box',
  'matching_headings',
  'matching_information',
  'matching_features',
  'correct_ending',
  'matching',
  'map_diagram',
  'diagram_label',
  'flowchart_completion'
]);

function isWordBoxOptionList(options) {
  if (!Array.isArray(options) || options.length < 2 || options.length > 16) return false;
  const trimmed = options.map(opt => String(opt || '').trim()).filter(Boolean);
  if (trimmed.length !== options.length) return false;
  if (trimmed.every(opt => STANDARD_VERDICT_OPTIONS.has(opt.toUpperCase()))) return false;
  return trimmed.every(opt => opt.length <= 260);
}

/**
 * Group consecutive questions into:
 * - Computer-Delivered matrix grid tables (3+ consecutive questions sharing compact A–I / i–viii codes)
 * - Shared Word-Box / Summary-Box groups (2+ consecutive summary_box or matching questions sharing a word/phrase list)
 * - Standard single question cards
 */
export function groupQuestionsForRendering(questions = [], baseOffset = 0) {
  if (!Array.isArray(questions) || questions.length === 0) return [];
  const groups = [];
  let i = 0;

  while (i < questions.length) {
    const q = questions[i];
    const opts = Array.isArray(q?.options) ? q.options.map(o => String(o || '').trim()).filter(Boolean) : [];

    // 1. Summary Box with shared options (prefer inline word-box flow over repeated radios or tight matrix)
    const isSummaryBox = q?.type === 'summary_box' && isWordBoxOptionList(opts);
    if (isSummaryBox) {
      const sig = opts.join('||');
      let j = i + 1;
      while (j < questions.length) {
        const nextQ = questions[j];
        const nextOpts = Array.isArray(nextQ?.options) ? nextQ.options.map(o => String(o || '').trim()).filter(Boolean) : [];
        if (nextQ?.type === 'summary_box' && nextOpts.join('||') === sig) {
          j++;
        } else {
          break;
        }
      }
      if (j - i >= 2) {
        const groupItems = questions.slice(i, j);
        const groupImageUrl = groupItems.find(item => item?.imageUrl)?.imageUrl || '';
        groups.push({
          kind: 'wordBoxGroup',
          key: `wordbox-${q.id}`,
          groupType: 'summary_box',
          options: opts,
          imageUrl: groupImageUrl,
          instruction: q.instruction || getStandardGroupInstruction(q, opts),
          hasNB: Boolean(q.hasNB || /NB\b/i.test(q.instruction || '') || /NB\b/i.test(q.question || '')),
          items: groupItems.map((item, idx) => ({
            question: item,
            displayNum: getQuestionDisplayNumber(item, baseOffset + i + idx + 1)
          }))
        });
        i = j;
        continue;
      }
    }

    // 2. Compact matching-matrix grid table (A-I, i-viii)
    const isMapDiagramType =
      q?.type === 'map_diagram' ||
      q?.type === 'diagram_label' ||
      (Boolean(q?.imageUrl) && !opts.length && /^[A-J]$/i.test(String(q?.correctAnswer || '').trim()));
    const isMatchingInfoType =
      !isMapDiagramType &&
      (q?.type === 'matching_information' ||
        q?.type === 'matching_info' ||
        (q?.type === 'matching' && (!opts.length || isShortMatrixOptionList(opts))));
    const effectiveMatrixOpts =
      opts.length > 0
        ? opts
        : isMapDiagramType
        ? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']
        : isMatchingInfoType
        ? ['A', 'B', 'C', 'D', 'E', 'F']
        : [];
    const isSingleLetterOptionList = list =>
      Array.isArray(list) &&
      list.length >= 2 &&
      list.length <= 12 &&
      list.every(item => /^[A-L]$/i.test(String(item || '').trim()));
    const signature =
      (MATRIX_ELIGIBLE_TYPES.has(q?.type) || isMapDiagramType || isMatchingInfoType) &&
      isShortMatrixOptionList(effectiveMatrixOpts)
        ? effectiveMatrixOpts.join('||')
        : null;
    if (signature) {
      let j = i + 1;
      while (j < questions.length) {
        const nextQ = questions[j];
        const nextOpts = Array.isArray(nextQ?.options) ? nextQ.options.map(o => String(o || '').trim()).filter(Boolean) : [];
        const nextIsMapDiagram =
          nextQ?.type === 'map_diagram' ||
          nextQ?.type === 'diagram_label' ||
          (Boolean(nextQ?.imageUrl) && !nextOpts.length && /^[A-J]$/i.test(String(nextQ?.correctAnswer || '').trim()));
        const nextEffectiveOpts =
          nextOpts.length > 0
            ? nextOpts
            : (isMapDiagramType || nextIsMapDiagram) &&
              (nextIsMapDiagram || nextQ?.imageUrl === q?.imageUrl)
            ? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']
            : isMatchingInfoType &&
              (nextQ?.type === 'matching_information' || nextQ?.type === 'matching_info' || nextQ?.type === 'matching')
            ? ['A', 'B', 'C', 'D', 'E', 'F']
            : [];
        const canMergeMapOrLetterGroup =
          ((isMapDiagramType && nextIsMapDiagram) ||
            (Boolean(q?.imageUrl) && nextQ?.imageUrl === q?.imageUrl) ||
            (nextQ?.type === q?.type && isSingleLetterOptionList(effectiveMatrixOpts))) &&
          isSingleLetterOptionList(nextEffectiveOpts);
        if (
          (MATRIX_ELIGIBLE_TYPES.has(nextQ?.type) || nextIsMapDiagram || isMatchingInfoType) &&
          (nextEffectiveOpts.join('||') === signature || canMergeMapOrLetterGroup)
        ) {
          j++;
        } else {
          break;
        }
      }

      const groupItems = questions.slice(i, j);
      const groupImageUrl = groupItems.find(item => item?.imageUrl)?.imageUrl || '';
      const minMatrixGroupSize = isMapDiagramType || Boolean(groupImageUrl) ? 2 : 3;

      if (j - i >= minMatrixGroupSize || (isMapDiagramType && Boolean(groupImageUrl) && j - i >= 1)) {
        const resolvedGroupType = isMapDiagramType ? 'map_diagram' : q.type;
        let unifiedMatrixOpts = effectiveMatrixOpts;
        if (isSingleLetterOptionList(effectiveMatrixOpts)) {
          let maxCharCode = 65;
          groupItems.forEach(item => {
            const itemOpts = Array.isArray(item?.options) && item.options.length > 0
              ? item.options
              : effectiveMatrixOpts;
            itemOpts.forEach(o => {
              const clean = String(o || '').trim().toUpperCase();
              if (/^[A-L]$/.test(clean)) {
                maxCharCode = Math.max(maxCharCode, clean.charCodeAt(0));
              }
            });
            const ansClean = String(item?.correctAnswer || '').trim().toUpperCase();
            if (/^[A-L]$/.test(ansClean)) {
              maxCharCode = Math.max(maxCharCode, ansClean.charCodeAt(0));
            }
          });
          if (maxCharCode >= 66) {
            const built = [];
            for (let c = 65; c <= maxCharCode; c += 1) {
              built.push(String.fromCharCode(c));
            }
            unifiedMatrixOpts = built;
          }
        }
        const lastUnifiedLetter = unifiedMatrixOpts[unifiedMatrixOpts.length - 1] || 'I';
        const rawGroupInstruction =
          q.instruction || getStandardGroupInstruction({ ...q, type: resolvedGroupType }, unifiedMatrixOpts);
        const normalizedInstruction =
          isSingleLetterOptionList(unifiedMatrixOpts) && rawGroupInstruction
            ? rawGroupInstruction.replace(/\bA\s*[-–—]\s*[F-L]\b/g, `A–${lastUnifiedLetter}`)
            : rawGroupInstruction;

        groups.push({
          kind: 'matrix',
          key: `matrix-${q.id}`,
          groupType: resolvedGroupType,
          options: unifiedMatrixOpts,
          imageUrl: groupImageUrl,
          instruction: normalizedInstruction,
          hasNB: Boolean(
            q.hasNB ||
              (!isMapDiagramType && isMatchingInfoType) ||
              /NB\b/i.test(q.instruction || '') ||
              /NB\b/i.test(q.question || '')
          ),
          items: groupItems.map((item, idx) => ({
            question: item,
            displayNum: getQuestionDisplayNumber(item, baseOffset + i + idx + 1)
          }))
        });
        i = j;
        continue;
      }
    }

    // 3. Shared Word/Phrase Box for matching, matching_headings, matching_features, correct_ending, flowchart_completion, etc.
    //    when options have full text (e.g. "A All the members must do it.", "A size") and are repeated across 2+ questions
    if (WORD_BOX_GROUP_TYPES.has(q?.type) && opts.length >= 2 && isWordBoxOptionList(opts) && !isShortMatrixOptionList(opts)) {
      const sig = opts.join('||');
      let j = i + 1;
      while (j < questions.length) {
        const nextQ = questions[j];
        const nextOpts = Array.isArray(nextQ?.options) ? nextQ.options.map(o => String(o || '').trim()).filter(Boolean) : [];
        if (nextQ?.type === q.type && nextOpts.join('||') === sig) {
          j++;
        } else {
          break;
        }
      }
      if (j - i >= 2) {
        const groupItems = questions.slice(i, j);
        const groupImageUrl = groupItems.find(item => item?.imageUrl)?.imageUrl || '';
        groups.push({
          kind: 'wordBoxGroup',
          key: `wordbox-${q.id}`,
          groupType: q.type,
          options: opts,
          imageUrl: groupImageUrl,
          instruction: q.instruction || getStandardGroupInstruction(q, opts),
          hasNB: Boolean(q.hasNB || /NB\b/i.test(q.instruction || '') || /NB\b/i.test(q.question || '')),
          items: groupItems.map((item, idx) => ({
            question: item,
            displayNum: getQuestionDisplayNumber(item, baseOffset + i + idx + 1)
          }))
        });
        i = j;
        continue;
      }
    }

    // 3b. Multi-select MCQ ("Questions 28–30 Choose THREE correct answers.")
    //     If consecutive multi-select MCQ questions share the same prompt and options, merge them into a single range card
    const qReqSelections = Math.max(1, Number(q?.requiredSelections) || 1);
    if (q?.type === 'mcq' && qReqSelections > 1) {
      const cleanStem = stripLeadingQuestionNumber(q?.question || '').trim().toLowerCase();
      const optSig = opts.join('||');
      let j = i + 1;
      while (j < questions.length) {
        const nextQ = questions[j];
        const nextReq = Math.max(1, Number(nextQ?.requiredSelections) || 1);
        const nextStem = stripLeadingQuestionNumber(nextQ?.question || '').trim().toLowerCase();
        const nextOpts = Array.isArray(nextQ?.options) ? nextQ.options.map(o => String(o || '').trim()).filter(Boolean) : [];
        if (nextQ?.type === 'mcq' && nextReq > 1 && nextStem === cleanStem && nextOpts.join('||') === optSig) {
          j++;
        } else {
          break;
        }
      }
      const startNum = getQuestionDisplayNumber(q, baseOffset + i + 1);
      const lastItem = questions[j - 1];
      const lastStartNum = getQuestionDisplayNumber(lastItem, baseOffset + j);
      const explicitEnd = Number(q?.questionEndNumber);
      const effectiveEnd =
        j - i > 1
          ? Math.max(lastStartNum, Number.isFinite(explicitEnd) ? explicitEnd : startNum + qReqSelections - 1)
          : Number.isFinite(explicitEnd) && explicitEnd > startNum
          ? explicitEnd
          : startNum + qReqSelections - 1;
      groups.push({
        kind: 'single',
        key: `single-${q.id}`,
        question: {
          ...q,
          questionNumber: startNum,
          questionEndNumber: effectiveEnd,
          requiredSelections: Math.max(qReqSelections, j - i),
          linkedQuestionIds: questions.slice(i, j).map(item => item.id)
        },
        displayNum: startNum
      });
      i = j;
      continue;
    }

    // 4. Consecutive questions of the same type (e.g. 2+ tfng, single-answer mcq, fill/summary_nobox/short_answer, or flowchart_completion) OR sharing the same attached diagram imageUrl
    const isSingleMcq = q?.type === 'mcq' && qReqSelections === 1;
    const isTextFillType =
      !opts.length &&
      (q?.type === 'fill' ||
        q?.type === 'summary_nobox' ||
        q?.type === 'form_completion' ||
        q?.type === 'short_answer' ||
        q?.type === 'table_completion' ||
        q?.type === 'diagram_label');
    if (q?.type === 'tfng' || isSingleMcq || isTextFillType || q?.type === 'flowchart_completion' || Boolean(q?.imageUrl)) {
      let j = i + 1;
      while (j < questions.length) {
        const nextQ = questions[j];
        const nextReq = Math.max(1, Number(nextQ?.requiredSelections) || 1);
        const nextOpts = Array.isArray(nextQ?.options) ? nextQ.options.map(o => String(o || '').trim()).filter(Boolean) : [];
        const nextIsSingleMcq = nextQ?.type === 'mcq' && nextReq === 1;
        const nextIsTextFill =
          !nextOpts.length &&
          (nextQ?.type === 'fill' ||
            nextQ?.type === 'summary_nobox' ||
            nextQ?.type === 'form_completion' ||
            nextQ?.type === 'short_answer' ||
            nextQ?.type === 'table_completion' ||
            nextQ?.type === 'diagram_label');
        const sameSharedImage = Boolean(q?.imageUrl && nextQ?.imageUrl === q.imageUrl);
        const sameGroupableType =
          ((q?.type === 'tfng' && nextQ?.type === 'tfng') ||
            (isSingleMcq && nextIsSingleMcq) ||
            (isTextFillType && nextIsTextFill) ||
            (q?.type === 'flowchart_completion' && nextQ?.type === 'flowchart_completion')) &&
          (!q?.imageUrl || nextQ?.imageUrl === q.imageUrl);
        if (sameSharedImage || sameGroupableType) {
          j++;
        } else {
          break;
        }
      }
      if (j - i >= 2) {
        const groupItems = questions.slice(i, j);
        const groupImageUrl = groupItems.find(item => item?.imageUrl)?.imageUrl || '';
        groups.push({
          kind: 'questionGroup',
          key: `qgroup-${q.id}`,
          groupType: q.type,
          imageUrl: groupImageUrl,
          instruction: q.instruction || getStandardGroupInstruction(q, opts),
          hasNB: Boolean(q.hasNB || /NB\b/i.test(q.instruction || '') || /NB\b/i.test(q.question || '')),
          items: groupItems.map((item, idx) => ({
            question: item,
            displayNum: getQuestionDisplayNumber(item, baseOffset + i + idx + 1)
          }))
        });
        i = j;
        continue;
      }
    }

    groups.push({
      kind: 'single',
      key: `single-${q.id}`,
      question: q,
      displayNum: getQuestionDisplayNumber(q, baseOffset + i + 1)
    });
    i++;
  }

  return groups;
}

/** Fast deterministic scope key for exact-location manual highlighting (never matches across other blocks). */
export function buildHighlightScopeKey(prefix = 'block', text = '') {
  const src = String(text || '');
  let hash = 2166136261;
  for (let i = 0; i < src.length; i += 1) {
    hash ^= src.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}:${src.length}:${(hash >>> 0).toString(36)}`;
}

/**
 * Split text cleanly into plain and <mark>-highlighted runs for XSS-safe passage rendering.
 * Strictly applies ONLY highlights scoped to the exact container (`scopeKey`) and exact
 * character range (`[startOffset, endOffset)`), so highlighting a word in a question or paragraph
 * NEVER auto-highlights identical words elsewhere in the passage or other questions.
 */
export function segmentTextWithHighlights(text = '', highlights = [], scopeKey = '') {
  const source = String(text || '');
  if (!source) return [{ text: '', color: null, highlightId: null }];
  if (!scopeKey) {
    return [{ text: source, color: null, highlightId: null }];
  }

  const scopedRanges = (Array.isArray(highlights) ? highlights : [])
    .filter(h => {
      if (!h || h.scopeKey !== scopeKey) return false;
      const start = Number(h.startOffset);
      const end = Number(h.endOffset);
      return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= source.length;
    })
    .map(h => ({
      id: h.id ?? null,
      start: Number(h.startOffset),
      end: Number(h.endOffset),
      color: h.color || '#fef08a'
    }))
    .sort((a, b) => (a.start !== b.start ? a.start - b.start : b.end - a.end));

  if (scopedRanges.length === 0) {
    return [{ text: source, color: null, highlightId: null }];
  }

  const runs = [];
  let cursor = 0;

  for (const r of scopedRanges) {
    if (r.start < cursor) continue; // skip overlapping range already covered
    if (r.start > cursor) {
      runs.push({ text: source.slice(cursor, r.start), color: null, highlightId: null });
    }
    runs.push({ text: source.slice(r.start, r.end), color: r.color, highlightId: r.id });
    cursor = r.end;
  }

  if (cursor < source.length) {
    runs.push({ text: source.slice(cursor), color: null, highlightId: null });
  }

  return runs;
}

/**
 * Parse reading passage text into structured blocks (boxed numbered section headers like "14",
 * italic lead lines like "*...*", bold paragraph letters like "A ...", and clean prose).
 */
export function parseReadingPassageBlocks(passageText = '') {
  const raw = String(passageText || '').replace(/\r\n/g, '\n');
  if (!raw.trim()) return [];
  const chunks = raw.split(/\n+/).map(line => line.trim()).filter(Boolean);

  return chunks.map((line, idx) => {
    const numberBoxMatch = line.match(/^\[?(\d{1,2})\]?$/);
    if (numberBoxMatch) {
      return { id: idx, kind: 'numberBox', label: numberBoxMatch[1], text: '' };
    }

    const italicLeadMatch = line.match(/^(?:\*(.+)\*|_(.+)_)$/);
    if (italicLeadMatch && idx <= 1) {
      return { id: idx, kind: 'lead', label: '', text: (italicLeadMatch[1] || italicLeadMatch[2] || '').trim() };
    }

    const numberedInlineMatch = line.match(/^\[?(\d{1,2})\]\s+(.+)$/);
    if (numberedInlineMatch) {
      return { id: idx, kind: 'numberedParagraph', label: numberedInlineMatch[1], text: numberedInlineMatch[2] };
    }

    const letteredMatch = line.match(/^([A-Z])\s{1,}(.{15,})$/);
    if (letteredMatch) {
      return { id: idx, kind: 'letterParagraph', label: letteredMatch[1], text: letteredMatch[2] };
    }

    return { id: idx, kind: 'paragraph', label: '', text: line };
  });
}

function remapClozeBlankTokens(clozeText = '', delta = 0) {
  if (!clozeText || !delta) return clozeText;
  return String(clozeText).replace(
    /(\{\{\s*)(\d+)(\s*\}\}|\[\s*\d+\s*\]|\(__+\s*\d+\s*__+\))/g,
    (full, prefix, digits, suffix) => {
      const n = Number(digits);
      if (!Number.isFinite(n) || n <= 0) return full;
      return `${prefix}${n + delta}${suffix}`;
    }
  );
}

function areLinkedMultiSelectMcqCards(a, b) {
  if (!a || !b || a.type !== 'mcq' || b.type !== 'mcq') return false;
  const reqA = Math.max(1, Number(a.requiredSelections) || 1);
  const reqB = Math.max(1, Number(b.requiredSelections) || 1);
  if (reqA <= 1 || reqB <= 1) return false;
  const startA = getQuestionDisplayNumber(a, 0);
  const endA = Number(a.questionEndNumber);
  const startB = getQuestionDisplayNumber(b, 0);
  const endB = Number(b.questionEndNumber);
  if (
    startA > 0 &&
    Number.isFinite(endA) &&
    endA > startA &&
    startB > 0 &&
    Number.isFinite(endB) &&
    endB > startB &&
    startB > endA
  ) {
    return false;
  }
  const stemA = stripLeadingQuestionNumber(a.question || '').trim().toLowerCase();
  const stemB = stripLeadingQuestionNumber(b.question || '').trim().toLowerCase();
  const optsA = Array.isArray(a.options) ? a.options.map(o => String(o || '').trim()).filter(Boolean).join('||') : '';
  const optsB = Array.isArray(b.options) ? b.options.map(o => String(o || '').trim()).filter(Boolean).join('||') : '';
  return Boolean(stemA && stemA === stemB && optsA && optsA === optsB);
}

function inferMcqPromptRangeEnd(question, startNum) {
  if (question?.type !== 'mcq') return 0;
  const raw = String(question?.question || '').trim();
  const m = raw.match(/^(?:(?:câu|questions?|q)\s*)?(\d+)\s*[-–—]\s*(\d+)(?:\s*[.):\-–—]\s*|\s+|$)/i);
  if (m) {
    const s = Number(m[1]);
    const e = Number(m[2]);
    if (Number.isFinite(s) && Number.isFinite(e) && e > s && e - s <= 4 && (!startNum || s === startNum)) {
      return e;
    }
  }
  return 0;
}

function inferMcqPromptMultiCount(question) {
  if (question?.type !== 'mcq') return 1;
  const text = `${question?.instruction || ''} ${question?.question || ''}`;
  if (/\b(?:choose|select|pick|tick)\s+(?:two|2)\b/i.test(text) || /chọn\s+(?:2|hai)\s+(?:đáp\s+án|chữ\s+cái)/i.test(text)) {
    return 2;
  }
  if (/\b(?:choose|select|pick|tick)\s+(?:three|3)\b/i.test(text) || /chọn\s+(?:3|ba)\s+(?:đáp\s+án|chữ\s+cái)/i.test(text)) {
    return 3;
  }
  if (/\b(?:choose|select|pick|tick)\s+(?:four|4)\b/i.test(text) || /chọn\s+(?:4|bốn)\s+(?:đáp\s+án|chữ\s+cái)/i.test(text)) {
    return 4;
  }
  return 1;
}

/**
 * Strip hallucinated `questionEndNumber` values from single-slot questions.
 * In IELTS, ONLY combined multi-select MCQ cards (e.g. "Questions 11-12 Choose TWO letters")
 * can span multiple question numbers; non-MCQ items (fill, matching, map, table, tfng...)
 * ALWAYS occupy exactly 1 slot, and an MCQ's questionEndNumber must never overlap the next
 * distinct question in the same scope (e.g. Q34 claiming 34..40 when Q35 exists).
 */
export function sanitizeExamQuestionRanges(questions = [], scopeField = null) {
  const safeList = Array.isArray(questions) ? questions : [];
  if (safeList.length === 0) return safeList;

  const nextStartByIdx = new Map();
  const byScope = new Map();
  safeList.forEach((q, idx) => {
    const scopeKey = scopeField && typeof q?.[scopeField] === 'number' ? q[scopeField] : 0;
    if (!byScope.has(scopeKey)) byScope.set(scopeKey, []);
    byScope.get(scopeKey).push({ idx, q, start: getQuestionDisplayNumber(q, 0) });
  });

  byScope.forEach(entries => {
    const sorted = entries.slice().sort((a, b) => a.start - b.start || a.idx - b.idx);
    for (let i = 0; i < sorted.length; i += 1) {
      const cur = sorted[i];
      if (cur.start <= 0) continue;
      for (let j = i + 1; j < sorted.length; j += 1) {
        const nxt = sorted[j];
        if (nxt.start > cur.start && !areLinkedMultiSelectMcqCards(cur.q, nxt.q)) {
          nextStartByIdx.set(cur.idx, nxt.start);
          break;
        }
      }
    }
  });

  return safeList.map((q, idx) => {
    if (!q || typeof q !== 'object') return q;
    const explicitEnd = Number(q.questionEndNumber);
    const hasExplicitEnd = Number.isFinite(explicitEnd) && explicitEnd > 0;

    // 1. Non-MCQ questions NEVER span multiple question numbers
    if (q.type !== 'mcq') {
      if (!hasExplicitEnd && !('questionEndNumber' in q)) return q;
      const cloned = { ...q };
      delete cloned.questionEndNumber;
      return cloned;
    }

    // 2. For MCQ, validate multi-select range and reject group-end hallucinations overlapping the next question
    const start = getQuestionDisplayNumber(q, 0);
    if (!hasExplicitEnd || start <= 0 || explicitEnd <= start) {
      if ('questionEndNumber' in q && (!hasExplicitEnd || explicitEnd <= start)) {
        const cloned = { ...q };
        delete cloned.questionEndNumber;
        return cloned;
      }
      return q;
    }

    const span = explicitEnd - start + 1;
    const nextStart = nextStartByIdx.get(idx) || 0;
    const overlapsNext = nextStart > start && explicitEnd >= nextStart;
    const promptRangeEnd = inferMcqPromptRangeEnd(q, start);
    const promptMulti = inferMcqPromptMultiCount(q);
    const ansCount = getQuestionCorrectAnswers(q).length;
    const explicitReq = Math.max(1, Number(q.requiredSelections) || 1);
    const hasMultiEvidence = promptRangeEnd > start || promptMulti > 1 || ansCount > 1 || explicitReq > 1;

    if (span > 5 || overlapsNext || !hasMultiEvidence) {
      const cloned = { ...q };
      delete cloned.questionEndNumber;
      const safeReq = Math.max(1, promptMulti, ansCount);
      if (safeReq === 1 && explicitReq > 1) {
        cloned.requiredSelections = 1;
      } else if (safeReq > 1 && nextStart > start && start + safeReq - 1 < nextStart) {
        cloned.questionEndNumber = start + safeReq - 1;
        cloned.requiredSelections = safeReq;
      }
      return cloned;
    }

    return q;
  });
}

/**
 * Count logical IELTS question slots (e.g. 40 total) across a skill's questions list.
 * Respects valid multi-select MCQ ranges and ignores hallucinated ranges on single-slot questions.
 */
export function countExamQuestionSlots(questions = []) {
  const list = sanitizeExamQuestionRanges(Array.isArray(questions) ? questions : []);
  let total = 0;
  let i = 0;
  while (i < list.length) {
    const q = list[i];
    const start = getQuestionDisplayNumber(q, i + 1);
    const explicitEnd = q?.type === 'mcq' ? Number(q?.questionEndNumber) : NaN;
    const hasExplicitEnd = Number.isFinite(explicitEnd) && explicitEnd >= start;

    let j = i + 1;
    while (j < list.length && areLinkedMultiSelectMcqCards(q, list[j])) {
      j += 1;
    }
    const runLen = j - i;
    if (runLen > 1) {
      const req = Math.max(1, Number(q?.requiredSelections) || 1);
      const lastStart = getQuestionDisplayNumber(list[j - 1], j);
      const lastEnd = list[j - 1]?.type === 'mcq' ? Number(list[j - 1]?.questionEndNumber) : NaN;
      const effectiveEnd = Number.isFinite(lastEnd) && lastEnd >= lastStart ? lastEnd : lastStart;
      total += Math.max(runLen, req, effectiveEnd >= start ? Math.min(runLen, effectiveEnd - start + 1) : runLen);
      i = j;
      continue;
    }

    if (hasExplicitEnd) {
      total += explicitEnd - start + 1;
    } else {
      const req = q?.type === 'mcq' ? Math.max(1, Number(q?.requiredSelections) || 1) : 1;
      total += req;
    }
    i += 1;
  }
  return total;
}

/**
 * Detect and remove cross-scope duplicate ghost questions (e.g. auto-created blank fill
 * questions for Q33-37 leaked into Passage 2 when Passage 3 already owns real Q33-37)
 * AND route any misplaced clozeText chunks to their true owner Passage / Part.
 *
 * Safely preserves restarted-at-1 scopes (e.g. Passage 2 numbered 1..13) without dropping them.
 */
export function reconcileScopedClozeAndQuestions({
  items = [],
  allQuestions = [],
  scopeField = 'passageIdx'
}) {
  const safeItems = Array.isArray(items) && items.length > 0 ? items : [{}];
  const safeQuestions = Array.isArray(allQuestions) ? allQuestions : [];
  const hasScopedQs = safeQuestions.some(q => typeof q?.[scopeField] === 'number');
  if (safeItems.length <= 1 || !hasScopedQs) {
    return { items: safeItems, questions: safeQuestions, changed: false };
  }

  // 1. Collect per-scope question numbers to identify restarted-at-1 scopes vs true cross-scope duplicates
  const scopeNumsList = safeItems.map(() => []);
  const numScopesMap = new Map();
  safeQuestions.forEach((q, idx) => {
    const sIdx = typeof q?.[scopeField] === 'number'
      ? Math.max(0, Math.min(safeItems.length - 1, q[scopeField]))
      : 0;
    const num = getQuestionDisplayNumber(q, 0);
    if (num > 0) {
      scopeNumsList[sIdx].push(num);
      if (!numScopesMap.has(num)) numScopesMap.set(num, new Set());
      numScopesMap.get(num).add(sIdx);
    }
    void idx;
  });

  // Identify restarted scopes (e.g. Passage 2 starting at Q1..Q13 overlapping Passage 1)
  const restartedScopes = new Set();
  for (let s = 1; s < safeItems.length; s += 1) {
    const nums = scopeNumsList[s];
    if (nums.length === 0) continue;
    const minN = Math.min(...nums);
    if (minN <= 2) {
      const overlapCount = nums.filter(n => (numScopesMap.get(n)?.size || 0) > 1).length;
      if (overlapCount >= Math.ceil(nums.length * 0.4)) {
        restartedScopes.add(s);
      }
    }
  }

  // Compute anchor ranges from non-colliding questions in each non-restarted scope
  const anchorRangeByScope = safeItems.map((_, s) => {
    if (restartedScopes.has(s)) return null;
    const uniqueNums = scopeNumsList[s].filter(n => (numScopesMap.get(n)?.size || 0) === 1);
    if (uniqueNums.length === 0) return null;
    return { min: Math.min(...uniqueNums), max: Math.max(...uniqueNums) };
  });

  const distanceToAnchor = (num, range) => {
    if (!range) return 999;
    if (num >= range.min && num <= range.max) return 0;
    return num < range.min ? range.min - num : num - range.max;
  };

  const scoreCandidate = (q, sIdx, num) => {
    const anchor = anchorRangeByScope[sIdx];
    const dist = distanceToAnchor(num, anchor);
    let score = 0;
    if (dist === 0) score += 200;
    else if (dist <= 2) score += 120 - dist * 20;
    else score -= Math.min(180, dist * 15);
    const optsLen = Array.isArray(q?.options) ? q.options.filter(Boolean).length : 0;
    if (optsLen > 0) score += 30;
    const hasAns = Boolean(String(q?.correctAnswer || '').trim()) || (Array.isArray(q?.correctAnswers) && q.correctAnswers.length > 0);
    if (hasAns) score += 20;
    const isPlaceholderPrompt = /^\s*\d+\s*[.):-]?\s*(?:ô trống số|điền vào chỗ trống)\b/i.test(String(q?.question || ''));
    if (!isPlaceholderPrompt) score += 12;
    if (q?.source !== 'cloze') score += 8;
    if (q?.instruction || q?.wordLimit) score += 5;
    return { score, dist };
  };

  // 2. Purge cross-scope ghost duplicates (keeping the winning owner's ID intact)
  const dropIndices = new Set();
  const patchByIndex = new Map();
  let changed = false;

  numScopesMap.forEach((scopeSet, num) => {
    if (scopeSet.size <= 1) return;
    const activeScopes = Array.from(scopeSet).filter(s => !restartedScopes.has(s));
    if (activeScopes.length <= 1) return;

    const candidates = [];
    safeQuestions.forEach((q, idx) => {
      const sIdx = typeof q?.[scopeField] === 'number'
        ? Math.max(0, Math.min(safeItems.length - 1, q[scopeField]))
        : 0;
      if (!activeScopes.includes(sIdx)) return;
      if (getQuestionDisplayNumber(q, 0) !== num) return;
      const metrics = scoreCandidate(q, sIdx, num);
      candidates.push({ idx, sIdx, q, ...metrics });
    });
    if (candidates.length <= 1) return;

    candidates.sort((a, b) => b.score - a.score || a.dist - b.dist || a.idx - b.idx);
    const winner = candidates[0];
    // Drop losers that live in a DIFFERENT scope from winner and clearly lost on contiguity or richness
    for (let k = 1; k < candidates.length; k += 1) {
      const loser = candidates[k];
      if (loser.sIdx === winner.sIdx) continue;
      const clearlyOutOfScopeGhost =
        (winner.dist <= 2 && loser.dist > 2) ||
        (winner.score - loser.score >= 25);
      if (clearlyOutOfScopeGhost) {
        dropIndices.add(loser.idx);
        changed = true;
        // Preserve any answer/blankNum from loser if winner lacked it
        const winnerHasAns =
          Boolean(String(winner.q?.correctAnswer || '').trim()) ||
          (Array.isArray(winner.q?.correctAnswers) && winner.q.correctAnswers.length > 0);
        const loserHasAns =
          Boolean(String(loser.q?.correctAnswer || '').trim()) ||
          (Array.isArray(loser.q?.correctAnswers) && loser.q.correctAnswers.length > 0);
        if (!winnerHasAns && loserHasAns) {
          patchByIndex.set(winner.idx, {
            ...(patchByIndex.get(winner.idx) || {}),
            correctAnswer: loser.q.correctAnswer || '',
            ...(Array.isArray(loser.q.correctAnswers) ? { correctAnswers: loser.q.correctAnswers } : {})
          });
        }
      }
    }
  });

  let nextQuestions = safeQuestions
    .map((q, idx) => (patchByIndex.has(idx) ? { ...q, ...patchByIndex.get(idx) } : q))
    .filter((_, idx) => !dropIndices.has(idx));

  // 3. Build authoritative ownerScopeByNum map from cleaned questions (non-restarted scopes only)
  const ownerScopeByNum = new Map();
  nextQuestions.forEach((q) => {
    const sIdx = typeof q?.[scopeField] === 'number'
      ? Math.max(0, Math.min(safeItems.length - 1, q[scopeField]))
      : 0;
    if (restartedScopes.has(sIdx)) return;
    const start = getQuestionDisplayNumber(q, 0);
    if (start <= 0) return;
    const explicitEnd = q?.type === 'mcq' ? Number(q?.questionEndNumber) : NaN;
    const end = Number.isFinite(explicitEnd) && explicitEnd >= start && explicitEnd - start <= 4 ? explicitEnd : start;
    for (let n = start; n <= end; n += 1) {
      if (!ownerScopeByNum.has(n)) ownerScopeByNum.set(n, sIdx);
    }
  });

  // 4. Route misplaced clozeText chunks to the Passage/Part that actually owns those blank numbers
  const chunksByScope = safeItems.map(() => []);
  const seenBlankSigByScope = safeItems.map(() => new Set());
  let clozeChanged = false;

  safeItems.forEach((item, sIdx) => {
    const rawCloze = String(item?.clozeText || '').trim();
    if (!rawCloze) return;
    const chunks = splitClozeTextIntoOrderedChunks(rawCloze);
    if (chunks.length === 0) {
      chunksByScope[sIdx].push({ clozeText: rawCloze, blanks: [], displayNum: Number.POSITIVE_INFINITY, originalChunkIdx: 0 });
      return;
    }
    chunks.forEach((chunk) => {
      let targetScope = sIdx;
      if (!restartedScopes.has(sIdx) && chunk.blanks.length > 0) {
        const voteCounts = new Map();
        chunk.blanks.forEach(b => {
          const owner = ownerScopeByNum.get(b);
          if (typeof owner === 'number') {
            voteCounts.set(owner, (voteCounts.get(owner) || 0) + 1);
          }
        });
        let bestScope = sIdx;
        let bestVotes = voteCounts.get(sIdx) || 0;
        voteCounts.forEach((votes, candidateScope) => {
          if (votes > bestVotes) {
            bestVotes = votes;
            bestScope = candidateScope;
          }
        });
        if (bestScope !== sIdx && bestVotes > (voteCounts.get(sIdx) || 0)) {
          targetScope = bestScope;
          clozeChanged = true;
        }
      }
      const sig = chunk.blanks.length > 0 ? chunk.blanks.slice().sort((a, b) => a - b).join(',') : '';
      if (sig && seenBlankSigByScope[targetScope].has(sig)) {
        clozeChanged = true;
        return;
      }
      if (sig) seenBlankSigByScope[targetScope].add(sig);
      chunksByScope[targetScope].push(chunk);
    });
  });

  const nextItems = clozeChanged
    ? safeItems.map((item, sIdx) => {
        const list = chunksByScope[sIdx]
          .slice()
          .sort((a, b) => a.displayNum - b.displayNum || (a.originalChunkIdx || 0) - (b.originalChunkIdx || 0));
        const joined = list.map(c => c.clozeText).filter(Boolean).join('\n\n').trim();
        return { ...item, clozeText: joined };
      })
    : safeItems;

  if (clozeChanged) {
    changed = true;
    // Ensure questions whose printed number matches a routed blank in their own scope carry blankNum
    const scopeBlankSets = nextItems.map(item => new Set(extractBlankNumbers(item?.clozeText || '')));
    nextQuestions = nextQuestions.map(q => {
      const sIdx = typeof q?.[scopeField] === 'number'
        ? Math.max(0, Math.min(nextItems.length - 1, q[scopeField]))
        : 0;
      const num = getQuestionDisplayNumber(q, 0);
      if (
        num > 0 &&
        scopeBlankSets[sIdx]?.has(num) &&
        typeof q.blankNum !== 'number' &&
        q.type !== 'tfng' &&
        !(q.type === 'mcq' && Math.max(1, Number(q.requiredSelections) || 1) > 1)
      ) {
        return { ...q, blankNum: num };
      }
      return q;
    });
  }

  return { items: nextItems, questions: nextQuestions, changed };
}

function consolidateSameScopeQuestionsForScoring(questions = [], scopeField = 'passageIdx') {
  const safeList = Array.isArray(questions) ? questions.filter(Boolean) : [];
  if (safeList.length <= 1) return safeList;

  const isMultiMcqItem = (q) => {
    if (q?.type !== 'mcq') return false;
    const reqSel = Math.max(1, Number(q?.requiredSelections) || 1);
    const expected = getQuestionCorrectAnswers(q);
    const start = getQuestionDisplayNumber(q, 0);
    const end = Number(q?.questionEndNumber);
    return reqSel > 1 || expected.length > 1 || (Number.isFinite(end) && start > 0 && end > start);
  };

  const getOptionSignature = (q) =>
    (Array.isArray(q?.options) ? q.options.map(o => String(o || '').trim()).filter(Boolean) : []).join('||');

  const getCleanStem = (q) =>
    stripLeadingQuestionNumber(String(q?.question || '')).trim().toLowerCase();

  const scoreItemRichness = (q) => {
    let s = 0;
    const optsLen = Array.isArray(q?.options) ? q.options.filter(Boolean).length : 0;
    if (optsLen > 0) s += 30;
    const ans = getQuestionCorrectAnswers(q);
    if (ans.length > 0) s += 20;
    const isPlaceholder = /^\s*\d+\s*[.):-]?\s*(?:ô trống số|điền vào chỗ trống)\b/i.test(String(q?.question || ''));
    if (!isPlaceholder) s += 15;
    if (q?.source !== 'cloze') s += 8;
    return s;
  };

  const merged = [];
  for (let i = 0; i < safeList.length; i += 1) {
    const q = safeList[i];
    const qScope = typeof q?.[scopeField] === 'number' ? q[scopeField] : 0;
    const qStart = getQuestionDisplayNumber(q, 0);
    const qEndExplicit = Number(q?.questionEndNumber);
    const qEnd = Number.isFinite(qEndExplicit) && qStart > 0 && qEndExplicit >= qStart ? qEndExplicit : qStart;
    const prev = merged[merged.length - 1];

    if (prev) {
      const prevScope = typeof prev?.[scopeField] === 'number' ? prev[scopeField] : 0;
      const prevStart = getQuestionDisplayNumber(prev, 0);
      const prevEndExplicit = Number(prev?.questionEndNumber);
      const prevEnd = Number.isFinite(prevEndExplicit) && prevStart > 0 && prevEndExplicit >= prevStart ? prevEndExplicit : prevStart;

      // 1. Merge consecutive duplicate multi-select MCQs in the same scope (e.g. Q21 + Q22 Choose TWO both carrying 2 answers -> would otherwise double-score 4/4 instead of 2/2!)
      //    Never merge two distinct non-overlapping ranges such as Q11-12 followed by Q13-14.
      const bothDistinctRanges = prevEnd > prevStart && qEnd > qStart && qStart > prevEnd;
      if (!bothDistinctRanges && prevScope === qScope && isMultiMcqItem(prev) && isMultiMcqItem(q)) {
        const sameStem = Boolean(getCleanStem(prev)) && getCleanStem(prev) === getCleanStem(q);
        const prevOpts = getOptionSignature(prev);
        const sameOpts = Boolean(prevOpts) && prevOpts === getOptionSignature(q);
        const consecutiveOrOverlapping =
          (prevStart > 0 && qStart > 0 && qStart >= prevStart && qStart <= prevEnd + 1) ||
          (sameStem && sameOpts);
        if (consecutiveOrOverlapping && (sameStem || sameOpts)) {
          const prevAnswers = getQuestionCorrectAnswers(prev);
          const qAnswers = getQuestionCorrectAnswers(q);
          const combinedAnswers = Array.from(new Set([...prevAnswers, ...qAnswers].filter(Boolean)));
          const prevLinked = Array.isArray(prev.linkedQuestionIds) ? prev.linkedQuestionIds : [prev.id];
          const nextLinked = Array.from(new Set([...prevLinked, q.id].filter(Boolean)));
          const combinedEnd = prevStart > 0
            ? Math.max(prevEnd, qEnd, prevStart + Math.max(combinedAnswers.length, nextLinked.length, 2) - 1)
            : prevEnd;
          merged[merged.length - 1] = {
            ...prev,
            ...(combinedEnd > prevStart ? { questionEndNumber: combinedEnd } : {}),
            requiredSelections: Math.max(
              Number(prev.requiredSelections) || 1,
              Number(q.requiredSelections) || 1,
              combinedAnswers.length,
              nextLinked.length
            ),
            ...(combinedAnswers.length > 0
              ? { correctAnswers: combinedAnswers, correctAnswer: combinedAnswers[0] }
              : {}),
            linkedQuestionIds: nextLinked
          };
          continue;
        }
      }

      // 2. Drop redundant trailing single item swallowed by a preceding multi-select MCQ range (e.g. Q21–22 followed by duplicate Q22)
      if (
        prevScope === qScope &&
        prev.type === 'mcq' &&
        prevStart > 0 &&
        prevEnd > prevStart &&
        qStart > prevStart &&
        qStart <= prevEnd &&
        (q.type === 'mcq' || (Boolean(getOptionSignature(prev)) && getOptionSignature(prev) === getOptionSignature(q)))
      ) {
        const prevLinked = Array.isArray(prev.linkedQuestionIds) ? prev.linkedQuestionIds : [prev.id];
        const combinedAnswers = Array.from(
          new Set([...getQuestionCorrectAnswers(prev), ...getQuestionCorrectAnswers(q)].filter(Boolean))
        );
        merged[merged.length - 1] = {
          ...prev,
          ...(combinedAnswers.length > 0
            ? { correctAnswers: combinedAnswers, correctAnswer: combinedAnswers[0] }
            : {}),
          linkedQuestionIds: Array.from(new Set([...prevLinked, q.id].filter(Boolean)))
        };
        continue;
      }

      // 3. Drop exact same-scope duplicate printed questionNumber (e.g. cloze placeholder ghost alongside real question)
      if (prevScope === qScope && prevStart > 0 && qStart === prevStart && qEnd === prevEnd) {
        if (scoreItemRichness(q) > scoreItemRichness(prev)) {
          const prevLinked = Array.isArray(prev.linkedQuestionIds) ? prev.linkedQuestionIds : [prev.id];
          merged[merged.length - 1] = {
            ...q,
            linkedQuestionIds: Array.from(new Set([q.id, ...prevLinked].filter(Boolean)))
          };
        } else {
          const prevLinked = Array.isArray(prev.linkedQuestionIds) ? prev.linkedQuestionIds : [prev.id];
          merged[merged.length - 1] = {
            ...prev,
            linkedQuestionIds: Array.from(new Set([...prevLinked, q.id].filter(Boolean)))
          };
        }
        continue;
      }
    }

    merged.push(q);
  }

  return merged;
}

/** Convenience helper for objective grading: drop cross-scope ghost duplicates & merge duplicate multi-select MCQs so 40Q tests stay strictly 40. */
export function dedupeCrossScopeGhostQuestions(allQuestions = [], scopeField = 'passageIdx') {
  const safeQuestions = Array.isArray(allQuestions) ? allQuestions : [];
  let maxScope = -1;
  safeQuestions.forEach(q => {
    if (typeof q?.[scopeField] === 'number' && q[scopeField] > maxScope) {
      maxScope = q[scopeField];
    }
  });
  let cleaned = safeQuestions;
  if (maxScope > 0) {
    const dummyItems = Array.from({ length: maxScope + 1 }, () => ({}));
    cleaned = reconcileScopedClozeAndQuestions({
      items: dummyItems,
      allQuestions: safeQuestions,
      scopeField
    }).questions;
  }
  return consolidateSameScopeQuestionsForScoring(cleaned, scopeField);
}

/**
 * Resolve continuous, non-overlapping question numbers across all Parts / Passages.
 * Handles multi-question ranges (e.g. 11–12 or 28–30), missing questionNumber fields,
 * and Parts/Passages where numbering accidentally restarted at 1.
 */
export function resolveScopedItemsAndQuestions({
  items = [],
  allQuestions = [],
  hasScopedQs = false,
  scopeField = 'passageIdx'
}) {
  const rawItems = Array.isArray(items) && items.length > 0 ? items : [{}];
  const rawQuestions = sanitizeExamQuestionRanges(
    Array.isArray(allQuestions) ? allQuestions : [],
    hasScopedQs ? scopeField : null
  );
  const reconciled = hasScopedQs && rawItems.length > 1
    ? reconcileScopedClozeAndQuestions({ items: rawItems, allQuestions: rawQuestions, scopeField })
    : { items: rawItems, questions: rawQuestions };
  const safeItems = reconciled.items;
  const safeQuestions = sanitizeExamQuestionRanges(
    consolidateSameScopeQuestionsForScoring(reconciled.questions, scopeField),
    hasScopedQs ? scopeField : null
  );
  const resolvedGroups = [];
  let runningMaxEnd = 0;

  const inferPromptRangeEnd = inferMcqPromptRangeEnd;
  const inferPromptMultiCount = inferMcqPromptMultiCount;

  for (let idx = 0; idx < safeItems.length; idx++) {
    const rawGroupItem = safeItems[idx] || {};
    const scopedQuestions = hasScopedQs
      ? safeQuestions.filter(q =>
          typeof q?.[scopeField] === 'number'
            ? q[scopeField] === idx
            : idx === 0
        )
      : idx === 0
      ? safeQuestions
      : [];

    // 1. Determine raw printed/inferred start & end for each question in this Part/Passage
    let localCursor = runningMaxEnd;
    const prelim = scopedQuestions.map((question, questionIdx) => {
      const explicitStart = getQuestionDisplayNumber(question, 0);
      const start = explicitStart > 0 ? explicitStart : localCursor + 1;
      const isMcq = question?.type === 'mcq';
      const explicitEnd = isMcq
        ? Number(question?.questionEndNumber) || inferPromptRangeEnd(question, start)
        : 0;
      const reqSelections = isMcq
        ? Math.max(
            1,
            Number(question?.requiredSelections) || 1,
            getObjectiveAnswerMaxScore(question),
            inferPromptMultiCount(question)
          )
        : 1;
      const span =
        isMcq && Number.isFinite(explicitEnd) && explicitEnd >= start && explicitEnd - start <= 4
          ? Math.max(explicitEnd - start + 1, reqSelections)
          : reqSelections > 1
          ? reqSelections
          : 1;
      const end = start + span - 1;
      localCursor = Math.max(localCursor, end);
      return {
        question,
        questionIdx,
        rawStart: start,
        span
      };
    });

    // 2. Sort within Part/Passage by rawStart ascending
    prelim.sort((a, b) => a.rawStart - b.rawStart || a.questionIdx - b.questionIdx);

    // 2b. Normalize consecutive linked multi-select MCQ cards (e.g. separate Q21 and Q22 cards sharing stem+options)
    //     so each card occupies 1 slot instead of each claiming span=2 and shifting Q23..Q40 -> Q24..Q41
    for (let p = 0; p < prelim.length; ) {
      let q = p + 1;
      while (q < prelim.length && areLinkedMultiSelectMcqCards(prelim[p].question, prelim[q].question)) {
        q += 1;
      }
      if (q - p > 1) {
        for (let k = p; k < q; k += 1) {
          prelim[k].span = 1;
        }
      }
      p = q;
    }

    // 3. Check if this later Part/Passage (idx > 0) restarted numbering at <= runningMaxEnd (e.g. Part 2 numbered 1..10 after Part 1 1..10)
    let groupClozeText = String(rawGroupItem?.clozeText || '').trim();
    const minRawStart = prelim.length > 0 ? prelim[0].rawStart : 0;
    const restartedScope = idx > 0 && prelim.length > 0 && minRawStart > 0 && minRawStart <= runningMaxEnd;
    const scopeDelta = restartedScope ? runningMaxEnd + 1 - minRawStart : 0;

    if (scopeDelta > 0 && groupClozeText) {
      const clozeNums = extractBlankNumbers(groupClozeText);
      const minCloze = clozeNums.length > 0 ? Math.min(...clozeNums) : 0;
      if (minCloze > 0 && minCloze <= runningMaxEnd) {
        groupClozeText = remapClozeBlankTokens(groupClozeText, scopeDelta);
      }
    }

    // 4. Assign strictly increasing, collision-free displayNum & endNum
    let prevEndInScope = runningMaxEnd;
    const finalizedQuestions = prelim.map((entry) => {
      let start = entry.rawStart + scopeDelta;
      if (start <= prevEndInScope) {
        start = prevEndInScope + 1;
      }
      const end = start + entry.span - 1;
      prevEndInScope = Math.max(prevEndInScope, end);

      const nextQ = {
        ...entry.question,
        questionNumber: start,
        ...(end > start ? { questionEndNumber: end } : {})
      };
      if (end <= start && 'questionEndNumber' in nextQ) {
        delete nextQ.questionEndNumber;
      }
      if (typeof nextQ.blankNum === 'number' && scopeDelta > 0) {
        nextQ.blankNum = start;
      }
      return {
        question: nextQ,
        originalIdx: entry.questionIdx,
        displayNum: start,
        endNum: end,
        baseOffset: start - 1
      };
    });

    const clozeNumsAfter = extractBlankNumbers(groupClozeText);
    if (prelim.length === 0 && clozeNumsAfter.length > 0) {
      const bounded = clozeNumsAfter.filter(n => n > runningMaxEnd && n <= runningMaxEnd + 20);
      if (bounded.length > 0) {
        prevEndInScope = Math.max(prevEndInScope, ...bounded);
      }
    }

    resolvedGroups.push({
      idx,
      offset: runningMaxEnd,
      clozeText: groupClozeText,
      entries: finalizedQuestions,
      questions: finalizedQuestions.map(e => e.question)
    });

    runningMaxEnd = Math.max(runningMaxEnd, prevEndInScope);
  }

  return resolvedGroups;
}

/** Build immutable part/passage navigator descriptors with cumulative fallback question offsets. */
export function buildScopedNavParts({
  items = [],
  allQuestions = [],
  hasScopedQs = false,
  scopeField = 'passageIdx',
  multiLabelPrefix = 'PASSAGE',
  singleLabel = 'READING'
}) {
  const safeItems = Array.isArray(items) && items.length > 0 ? items : [{}];
  const resolvedGroups = resolveScopedItemsAndQuestions({
    items: safeItems,
    allQuestions,
    hasScopedQs,
    scopeField
  });

  return resolvedGroups.map(group => {
    const idx = group.idx;
    const partQs = group.questions;
    const navQuestions = group.entries.flatMap((entry, questionIdx) => {
      const question = entry.question;
      const start = entry.displayNum;
      const end = entry.endNum;
      const rangeSize = Math.min(40, Math.max(1, end - start + 1));
      return Array.from({ length: rangeSize }, (_, offset) => {
        const number = start + offset;
        return {
          id: `${question.id || `q-${questionIdx}`}__nav_${number}`,
          answerId: question.id,
          question,
          num: question.num ?? number,
          answered: question.answered,
          questionNumber: number,
          slotOffset: offset,
          rangeSize,
          ...(end > start ? { questionEndNumber: end } : {}),
          blankNum: question.blankNum
        };
      });
    });

    return {
      idx,
      offset: group.offset,
      label: safeItems.length > 1 ? `${multiLabelPrefix} ${idx + 1}` : singleLabel,
      questions: partQs,
      navQuestions
    };
  });
}

/** Count how many answer slots a student has filled for a question (supports multi-select arrays & linkedQuestionIds). */
export function countFilledAnswerSlots(navOrQuestion, answersMap = {}) {
  const q = navOrQuestion?.question || navOrQuestion;
  const answerIds = [];
  const primaryId = navOrQuestion?.answerId || q?.id;
  if (primaryId) answerIds.push(primaryId);
  if (Array.isArray(q?.linkedQuestionIds)) {
    q.linkedQuestionIds.forEach(id => {
      if (id && !answerIds.includes(id)) answerIds.push(id);
    });
  }

  let rawVal = '';
  for (const id of answerIds) {
    const candidate = answersMap?.[id];
    if (Array.isArray(candidate) && candidate.some(v => String(v ?? '').trim().length > 0)) {
      rawVal = candidate;
      break;
    }
    if (!Array.isArray(candidate) && String(candidate ?? '').trim().length > 0) {
      rawVal = candidate;
      break;
    }
  }

  if (Array.isArray(rawVal)) {
    return rawVal.filter(v => String(v ?? '').trim().length > 0).length;
  }
  return String(rawVal ?? '').trim().length > 0 ? 1 : 0;
}

/** Determine whether a single expanded nav slot (including one slot inside a multi-select range) is answered. */
export function isNavQuestionAnswered(navQuestion, answersMap = {}) {
  if (!navQuestion) return false;
  if (typeof navQuestion.answered === 'boolean') return navQuestion.answered;
  const filled = countFilledAnswerSlots(navQuestion, answersMap);
  const rangeSize = Number(navQuestion.rangeSize) || 1;
  const slotOffset = Number(navQuestion.slotOffset) || 0;
  return rangeSize > 1 ? filled > slotOffset : filled > 0;
}

/**
 * Split a raw clozeText template into ordered section chunks by question range headers
 * ("Questions 14-18", "Section 2", "Part 2") or whenever blank numbers jump across
 * standalone non-cloze questions (e.g. blanks 1..10 then 14..18 with MCQ 11..13 in between).
 */
export function splitClozeTextIntoOrderedChunks(clozeText = '', standaloneNumsSet = new Set()) {
  const raw = String(clozeText || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return [];
  const lines = raw.split('\n');

  const isSectionHeaderLine = (line) => {
    const clean = String(line || '').trim().replace(/^[#*>-]+\s*/, '').trim();
    return (
      /^Questions?\s+\d+/i.test(clean) ||
      /^(?:Section|Part)\s+\d+\b/i.test(clean)
    );
  };

  const rawChunks = [];
  let currentLines = [];
  let currentBlanks = [];
  let lastBlankLineIdx = -1;

  const pushCurrentChunk = (linesToPush) => {
    const text = linesToPush.join('\n').trim();
    if (!text) return;
    const blanks = extractBlankNumbers(text);
    rawChunks.push({ text, blanks });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineBlanks = extractBlankNumbers(line);

    const hasPriorQuestionHeader = currentLines.some(l => /^Questions?\s+\d+/i.test(String(l || '').trim().replace(/^[#*>-]+\s*/, '')));
    if ((currentBlanks.length > 0 || hasPriorQuestionHeader) && isSectionHeaderLine(line) && lineBlanks.length === 0) {
      // If the previous line was a standalone "Section N" / "Part N" header with no blanks after it, keep it with this new header
      const trailingLines = lastBlankLineIdx >= 0 ? currentLines.slice(lastBlankLineIdx + 1) : [];
      const bodyLines = lastBlankLineIdx >= 0 ? currentLines.slice(0, lastBlankLineIdx + 1) : currentLines;
      pushCurrentChunk(bodyLines);
      currentLines = [...trailingLines, line];
      currentBlanks = [];
      lastBlankLineIdx = -1;
      continue;
    }

    if (currentBlanks.length > 0 && lineBlanks.length > 0) {
      const prevMax = Math.max(...currentBlanks);
      const prevMin = Math.min(...currentBlanks);
      const nextMin = Math.min(...lineBlanks);
      const jumpsOverStandalone = Array.from(standaloneNumsSet).some(
        qNum => Number.isFinite(qNum) && qNum > prevMax && qNum < nextMin
      );
      const goesBackward = nextMin < prevMin;

      if (jumpsOverStandalone || goesBackward) {
        const trailingPreamble = lastBlankLineIdx >= 0 ? currentLines.slice(lastBlankLineIdx + 1) : [];
        const bodyLines = lastBlankLineIdx >= 0 ? currentLines.slice(0, lastBlankLineIdx + 1) : currentLines;
        pushCurrentChunk(bodyLines);
        currentLines = [...trailingPreamble, line];
        currentBlanks = [...lineBlanks];
        lastBlankLineIdx = currentLines.length - 1;
        continue;
      }
    }

    currentLines.push(line);
    if (lineBlanks.length > 0) {
      currentBlanks.push(...lineBlanks);
      lastBlankLineIdx = currentLines.length - 1;
    }
  }

  if (currentLines.length > 0) {
    pushCurrentChunk(currentLines);
  }

  // Merge any orphan text-only chunk into its neighbor ONLY when it is NOT a duplicate standalone Matching/MCQ header block
  const isStandaloneDuplicateChunk = (chunkText) => {
    if (!standaloneNumsSet || standaloneNumsSet.size === 0) return false;
    const m = String(chunkText || '').match(/Questions?\s+(\d{1,2})\s*[-–to]+\s*(\d{1,2})/i);
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      let hits = 0;
      for (let n = a; n <= b; n += 1) if (standaloneNumsSet.has(n)) hits += 1;
      if (hits >= Math.max(1, Math.min(2, b - a + 1))) return true;
    }
    return false;
  };
  const mergedChunks = [];
  for (let i = 0; i < rawChunks.length; i++) {
    const chunk = rawChunks[i];
    if (chunk.blanks.length === 0 && isStandaloneDuplicateChunk(chunk.text)) {
      continue;
    }
    if (chunk.blanks.length === 0 && mergedChunks.length > 0) {
      const prev = mergedChunks[mergedChunks.length - 1];
      prev.text = `${prev.text}\n${chunk.text}`.trim();
    } else if (chunk.blanks.length === 0 && i + 1 < rawChunks.length) {
      rawChunks[i + 1].text = `${chunk.text}\n${rawChunks[i + 1].text}`.trim();
    } else {
      mergedChunks.push({
        clozeText: chunk.text,
        blanks: chunk.blanks,
        displayNum: chunk.blanks.length > 0 ? Math.min(...chunk.blanks) : Number.POSITIVE_INFINITY,
        originalChunkIdx: i
      });
    }
  }

  return mergedChunks.sort((a, b) => a.displayNum - b.displayNum || a.originalChunkIdx - b.originalChunkIdx);
}

/** Sort sections inside a clozeText string in ascending order of their {{N}} blank numbers. */
export function sortClozeTextSectionsByBlankNumber(clozeText = '') {
  const chunks = splitClozeTextIntoOrderedChunks(clozeText);
  if (chunks.length <= 1) return String(clozeText || '').trim();
  return chunks.map(c => c.clozeText).join('\n\n');
}

/** Build the visible Reading question stream, interleaving cloze sheets by their printed question numbers. */
export function buildReadingDisplayBlocks({
  passages = [],
  questions = [],
  activePassageIdx = 0,
  showAll = false
}) {
  const safePassages = Array.isArray(passages) && passages.length > 0 ? passages : [{}];
  const safeQuestions = Array.isArray(questions) ? questions : [];
  const hasScopedQuestions = safeQuestions.some(q => typeof q?.passageIdx === 'number');
  const resolvedGroups = resolveScopedItemsAndQuestions({
    items: safePassages,
    allQuestions: safeQuestions,
    hasScopedQs: hasScopedQuestions,
    scopeField: 'passageIdx'
  });
  const passageIndices = showAll
    ? safePassages.map((_, idx) => idx)
    : [Math.max(0, Math.min(activePassageIdx, safePassages.length - 1))];
  const blocks = [];

  passageIndices.forEach(passageIdx => {
    const resolvedGroup = resolvedGroups[passageIdx] || { clozeText: '', entries: [], questions: [] };
    const rawPassageQuestions = resolvedGroup.questions;

    // Auto-repair matching_information options from passage text, and propagate matching_features/matching_headings options
    const passageText = safePassages[passageIdx]?.passageText || '';
    const passageLetters = extractPassageParagraphLetters(passageText);
    const defaultParagraphLetters = passageLetters.length >= 2 ? passageLetters : ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

    const passageQuestions = repairMatchingHeadingsOptionsForPassage(
      rawPassageQuestions.map(q => {
        const qCopy = { ...q };
        const opts = Array.isArray(qCopy.options) ? qCopy.options.map(o => String(o || '').trim()).filter(Boolean) : [];
        if (qCopy.type === 'matching_information' && opts.length === 0) {
          qCopy.options = defaultParagraphLetters;
          if (!qCopy.instruction) qCopy.instruction = 'Which paragraph contains the following information?';
          qCopy.hasNB = true;
        }
        return qCopy;
      }),
      passageText
    );

    for (let k = 0; k < passageQuestions.length; k++) {
      const curr = passageQuestions[k];
      if (curr.type === 'matching_features' || curr.type === 'matching_headings') {
        const currOpts = Array.isArray(curr.options) ? curr.options.filter(Boolean) : [];
        if (currOpts.length === 0) {
          let donor = null;
          for (let m = k - 1; m >= 0 && passageQuestions[m].type === curr.type; m--) {
            if (Array.isArray(passageQuestions[m].options) && passageQuestions[m].options.length > 0) {
              donor = passageQuestions[m];
              break;
            }
          }
          if (!donor) {
            for (let m = k + 1; m < passageQuestions.length && passageQuestions[m].type === curr.type; m++) {
              if (Array.isArray(passageQuestions[m].options) && passageQuestions[m].options.length > 0) {
                donor = passageQuestions[m];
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
    const numberedQuestions = passageQuestions.map((question, idx) => {
      const displayNum = getQuestionDisplayNumber(question, (resolvedGroup.offset || 0) + idx + 1);
      return {
        question: { ...question, questionNumber: displayNum },
        originalIdx: idx,
        displayNum,
        baseOffset: displayNum - 1
      };
    });
    const clozeText = resolvedGroup.clozeText;
    const clozeNumbers = new Set(extractBlankNumbers(clozeText));
    const standaloneQuestions = [];
    const standaloneNumsSet = new Set();

    numberedQuestions.forEach(item => {
      const blankOrDisplayNum = typeof item.question?.blankNum === 'number' ? item.question.blankNum : item.displayNum;
      const isRenderedInCloze =
        isInlineClozeQuestion(item.question) &&
        clozeNumbers.has(blankOrDisplayNum);
      if (!isRenderedInCloze) {
        standaloneQuestions.push(item);
        standaloneNumsSet.add(item.displayNum);
      }
    });

    const items = [];
    if (clozeText) {
      const clozeChunks = splitClozeTextIntoOrderedChunks(clozeText, standaloneNumsSet);
      clozeChunks.forEach((chunk, chunkIdx) => {
        items.push({
          kind: 'cloze',
          passageIdx,
          clozeText: chunk.clozeText,
          scopeQuestions: passageQuestions,
          displayNum: chunk.displayNum,
          chunkIdx
        });
      });
    }

    standaloneQuestions.forEach(item => {
      items.push({
        kind: 'question',
        passageIdx,
        question: item.question,
        displayNum: item.displayNum,
        baseOffset: item.baseOffset,
        originalIdx: item.originalIdx
      });
    });

    items.sort((a, b) =>
      a.displayNum - b.displayNum ||
      (a.kind === 'cloze' && b.kind === 'cloze'
        ? (a.chunkIdx || 0) - (b.chunkIdx || 0)
        : a.kind === 'cloze'
        ? -1
        : b.kind === 'cloze'
        ? 1
        : a.originalIdx - b.originalIdx)
    );

    if (showAll && safePassages.length > 1 && items.length > 0) {
      blocks.push({
        kind: 'passageHeading',
        key: `passage-heading-${passageIdx}`,
        passageIdx,
        title: String(safePassages[passageIdx]?.title || `Passage ${passageIdx + 1}`)
      });
    }

    let pendingQuestions = [];
    const flushQuestions = () => {
      if (pendingQuestions.length === 0) return;
      blocks.push({
        kind: 'questions',
        key: `passage-questions-${passageIdx}-${pendingQuestions[0].question.id || pendingQuestions[0].displayNum}`,
        passageIdx,
        questions: pendingQuestions.map(item => item.question),
        baseOffset: pendingQuestions[0].baseOffset
      });
      pendingQuestions = [];
    };

    items.forEach(item => {
      if (item.kind === 'question') {
        pendingQuestions.push(item);
        return;
      }
      flushQuestions();
      blocks.push({
        ...item,
        key: `passage-cloze-${passageIdx}-${item.displayNum}-${item.chunkIdx || 0}`
      });
    });
    flushQuestions();
  });

  return blocks;
}

const LISTENING_REDUNDANT_RUBRIC_LINE_REGEX =
  /^(?:complete\s+the\s+(?:notes?|form|table|summary|sentences?|flow[\s-]?chart|diagram)|write\s+(?:no\s+more\s+than|one\s+word|two\s+words|three\s+words|the\s+correct\s+letter)|choose\s+(?:the\s+correct\s+letter|two\s+letters|three\s+letters|four\s+letters|five\s+answers|six\s+answers|answers?\s+from\s+the\s+box)|label\s+the\s+(?:map|plan|diagram)|answer\s+the\s+questions?\s+below|match\s+each|listen\s+and\s+answer\s+questions?|which\s+(?:comment|opinion|option|feature|person|speaker)\b|nb\b\s+you\s+may\s+use\s+any\s+letter)/i;

const LISTENING_OPTION_BOX_HEADER_REGEX =
  /^(?:information\s+box|options?(?:\s+box)?|list\s+of\b|comments?\b|features?\b|choices?\b|headings?\b|reasons?\b|word\s+box\b|box\s+for\b)/i;

function escapeRegexChars(str = '') {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Strips duplicated inline MCQ options (e.g. "All entry points along the trail A provide... B are within... C have...")
 * when the exact option texts already exist inside `question.options`.
 */
export function stripDuplicatedInlineMcqOptionsFromStem(questionText = '', options = []) {
  const raw = String(questionText || '').trim();
  if (!raw || !Array.isArray(options) || options.length < 2) return raw;

  const parseOpt = (opt) => {
    const clean = String(opt || '').trim();
    const m = clean.match(/^([A-L])(?:\s*[.):\-–—]|\s+)(.+)$/i);
    if (!m) return null;
    return {
      letter: m[1].toUpperCase(),
      core: m[2].trim().replace(/[.?!;,\s]+$/, '')
    };
  };

  const opt0 = parseOpt(options[0]);
  const opt1 = parseOpt(options[1]);
  if (!opt0 || !opt1 || opt0.core.length < 3 || opt1.core.length < 3) return raw;

  const buildFlexibleCorePattern = (core) =>
    escapeRegexChars(core)
      .replace(/\\\s+|\s+/g, '\\s+');

  const pat = new RegExp(
    `(?:^|\\s)${opt0.letter}(?:\\s*[.):\\-–—]|\\s+)${buildFlexibleCorePattern(opt0.core)}[.?!;,\\s]*${opt1.letter}(?:\\s*[.):\\-–—]|\\s+)${buildFlexibleCorePattern(opt1.core)}`,
    'i'
  );
  const match = pat.exec(raw);
  if (!match || match.index < 4) return raw;

  const trimmedStem = raw.slice(0, match.index).replace(/[\s:–—-]+$/, '').trim();
  return trimmedStem.length >= 4 ? trimmedStem : raw;
}

/**
 * Cleans redundant question-group instructions ("Questions 11-14: Choose the correct letter...",
 * "Complete the notes below...") and misplaced A-I option boxes ("Information box for Q15-20: ...")
 * out of a Listening Part's top `contextText`, while preserving any rich group prompt or option list
 * by moving it onto the exact target questions where it belongs.
 */
export function cleanListeningTrackContextAndEnrichQuestions({
  contextText = '',
  questions = [],
  clozeText = ''
} = {}) {
  const rawCtx = String(contextText || '').replace(/\r\n/g, '\n').trim();
  const baseQuestions = Array.isArray(questions)
    ? questions.map(q => {
        if (!q || typeof q !== 'object') return q;
        if (q.type === 'mcq' && Array.isArray(q.options) && q.options.length >= 2) {
          const cleanStem = stripDuplicatedInlineMcqOptionsFromStem(q.question, q.options);
          if (cleanStem !== q.question) {
            return { ...q, question: cleanStem };
          }
        }
        return { ...q };
      })
    : [];

  if (!rawCtx) {
    return { cleanedContextText: '', questions: baseQuestions };
  }

  const lines = rawCtx
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  const consumed = new Array(lines.length).fill(false);

  const clozeNums = new Set(extractBlankNumbers(clozeText));
  const getQNum = (q, idx) => getQuestionDisplayNumber(q, idx + 1);

  // Pass 1: Detect misplaced lettered option boxes (e.g. "Information box for Q15-20:\nA only at weekends\nB ...")
  for (let i = 0; i < lines.length; i += 1) {
    if (consumed[i]) continue;
    const firstOptM = lines[i].match(/^([A-L])(?:\s*[.):\-–—]|\s+)(.+)$/);
    if (!firstOptM || firstOptM[1] !== 'A') continue;

    const run = [{ idx: i, letter: 'A', text: firstOptM[2].trim() }];
    let expectedCode = 66; // 'B'
    let j = i + 1;
    while (j < lines.length && expectedCode <= 76) {
      const m = lines[j].match(/^([A-L])(?:\s*[.):\-–—]|\s+)(.+)$/);
      if (m && m[1].charCodeAt(0) === expectedCode) {
        run.push({ idx: j, letter: m[1], text: m[2].trim() });
        expectedCode += 1;
        j += 1;
      } else {
        break;
      }
    }

    if (run.length >= 3) {
      const prevLine = i > 0 && !consumed[i - 1] ? lines[i - 1] : '';
      const hasBoxHeader =
        Boolean(prevLine) &&
        (LISTENING_OPTION_BOX_HEADER_REGEX.test(prevLine) ||
          /\b(?:q|questions?)\s*\d+\s*[-–—]\s*\d+/i.test(prevLine) ||
          /:$/.test(prevLine));
      const rangeM = hasBoxHeader
        ? prevLine.match(/\b(?:q|questions?)\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\b/i)
        : null;
      const boxStart = rangeM ? Number(rangeM[1]) : null;
      const boxEnd = rangeM ? Number(rangeM[2]) : null;
      const formattedOptions = run.map(r => `${r.letter} ${r.text}`);

      // Locate matching target questions in this part
      const targetIndices = [];
      baseQuestions.forEach((q, qIdx) => {
        const qNum = getQNum(q, qIdx);
        if (boxStart !== null && boxEnd !== null) {
          if (qNum >= boxStart && qNum <= boxEnd) {
            targetIndices.push(qIdx);
          }
          return;
        }
        if (
          q?.type === 'matching' ||
          q?.type === 'matching_features' ||
          q?.type === 'matching_information' ||
          q?.type === 'summary_box' ||
          q?.type === 'flowchart_completion' ||
          q?.type === 'map_diagram'
        ) {
          targetIndices.push(qIdx);
        }
      });

      if (targetIndices.length > 0) {
        targetIndices.forEach(qIdx => {
          const q = baseQuestions[qIdx];
          const curOpts = Array.isArray(q?.options) ? q.options.map(o => String(o || '').trim()).filter(Boolean) : [];
          const onlyBareLetters =
            curOpts.length > 0 && curOpts.every(o => /^[A-L]$/i.test(o));
          if (curOpts.length === 0 || onlyBareLetters) {
            const qNum = getQNum(q, qIdx);
            const nextType =
              q?.type === 'fill' && !clozeNums.has(qNum)
                ? 'matching'
                : q?.type;
            baseQuestions[qIdx] = {
              ...q,
              type: nextType,
              options: formattedOptions
            };
          }
        });
        if (hasBoxHeader) consumed[i - 1] = true;
        run.forEach(r => {
          consumed[r.idx] = true;
        });
        i = j - 1;
      }
    }
  }

  // Pass 2: Strip redundant question-group instruction / rubric lines while enriching matching group prompts if richer
  const normalizedCloze = String(clozeText || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const normalizedInstructions = baseQuestions
    .map(q => String(q?.instruction || '').replace(/\s+/g, ' ').trim().toLowerCase())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i += 1) {
    if (consumed[i]) continue;
    const line = lines[i];

    // 2a. "Questions 11-14: Choose the correct letter..." / "Questions 21-26: What did findings..."
    const qRangeHdr = line.match(/^Questions?\s*(\d{1,2})(?:\s*[-–—&]\s*(\d{1,2}))?\s*(?:[:.\-–—]\s*|\s+)(.*)$/i);
    if (qRangeHdr) {
      const startNum = Number(qRangeHdr[1]);
      const endNum = qRangeHdr[2] ? Number(qRangeHdr[2]) : startNum;
      const rest = String(qRangeHdr[3] || '').trim();
      if (rest.length >= 18 && !LISTENING_REDUNDANT_RUBRIC_LINE_REGEX.test(rest)) {
        // Enrich target group's first question instruction if the rubric line carries a richer prompt sentence (e.g. Q21-26)
        const groupIdxs = [];
        baseQuestions.forEach((q, qIdx) => {
          const qNum = getQNum(q, qIdx);
          if (qNum >= startNum && qNum <= endNum && q?.type !== 'fill') {
            groupIdxs.push(qIdx);
          }
        });
        if (groupIdxs.length > 0) {
          const firstQ = baseQuestions[groupIdxs[0]];
          const existingInstr = String(firstQ?.instruction || '').trim();
          const restHead = rest.slice(0, 32).toLowerCase();
          if (
            rest.length > existingInstr.length + 12 &&
            !existingInstr.toLowerCase().includes(restHead)
          ) {
            groupIdxs.forEach(qIdx => {
              if (baseQuestions[qIdx]?.type === firstQ?.type) {
                baseQuestions[qIdx] = { ...baseQuestions[qIdx], instruction: rest };
              }
            });
          }
        }
      }
      consumed[i] = true;
      continue;
    }

    // 2b. Standalone Cambridge rubric line ("Complete the notes below. Write ONE WORD ONLY in each gap.")
    if (LISTENING_REDUNDANT_RUBRIC_LINE_REGEX.test(line)) {
      consumed[i] = true;
      continue;
    }

    // 2c. Exact duplicate of text already shown inside clozeText or a question instruction
    const normLine = line.replace(/\s+/g, ' ').trim().toLowerCase();
    if (
      normLine.length >= 12 &&
      ((normalizedCloze && normalizedCloze.includes(normLine)) ||
        normalizedInstructions.some(instr => instr.includes(normLine)))
    ) {
      consumed[i] = true;
    }
  }

  const remaining = lines.filter((_, idx) => !consumed[idx]);
  return {
    cleanedContextText: remaining.join('\n').trim(),
    questions: baseQuestions
  };
}

/**
 * Build the visible Listening question stream, splitting multi-section cloze sheets
 * and interleaving non-cloze questions (MCQ, Matching, Map/Diagram) in exact 1..40 numerical order.
 */
export function buildListeningDisplayBlocks({
  tracks = [],
  questions = [],
  activeTrackIdx = 0,
  showAll = false
}) {
  const safeTracks = Array.isArray(tracks) && tracks.length > 0 ? tracks : [{}];
  const safeQuestions = Array.isArray(questions) ? questions : [];
  const hasScopedQuestions = safeQuestions.some(q => typeof q?.trackIdx === 'number');
  const resolvedGroups = resolveScopedItemsAndQuestions({
    items: safeTracks,
    allQuestions: safeQuestions,
    hasScopedQs: hasScopedQuestions,
    scopeField: 'trackIdx'
  });
  const trackIndices = showAll
    ? safeTracks.map((_, idx) => idx)
    : [Math.max(0, Math.min(activeTrackIdx, Math.max(0, safeTracks.length - 1)))];
  const blocks = [];

  trackIndices.forEach(trackIdx => {
    const resolvedGroup = resolvedGroups[trackIdx] || { clozeText: '', entries: [], questions: [] };
    const clozeText = resolvedGroup.clozeText;
    const cleanedPart = cleanListeningTrackContextAndEnrichQuestions({
      contextText: safeTracks[trackIdx]?.contextText || '',
      questions: resolvedGroup.questions,
      clozeText
    });
    const trackQuestions = cleanedPart.questions;

    const numberedQuestions = trackQuestions.map((question, idx) => {
      const displayNum = getQuestionDisplayNumber(question, (resolvedGroup.offset || 0) + idx + 1);
      return {
        question: { ...question, questionNumber: displayNum },
        originalIdx: idx,
        displayNum,
        baseOffset: displayNum - 1
      };
    });

    const clozeNumbers = new Set(extractBlankNumbers(clozeText));
    const standaloneQuestions = [];
    const standaloneNumsSet = new Set();

    numberedQuestions.forEach(item => {
      const blankOrDisplayNum = typeof item.question?.blankNum === 'number' ? item.question.blankNum : item.displayNum;
      const isRenderedInCloze =
        isInlineClozeQuestion(item.question) &&
        clozeNumbers.has(blankOrDisplayNum);
      if (!isRenderedInCloze) {
        standaloneQuestions.push(item);
        standaloneNumsSet.add(item.displayNum);
      }
    });

    // Project track-level Map/Diagram image inline onto its map_diagram / diagram_label questions
    // so the map renders side-by-side inside that exact question group (e.g. Q16–20) instead of above Q11–15.
    const trackImageUrl = String(safeTracks[trackIdx]?.imageUrl || '').trim();
    if (
      trackImageUrl &&
      standaloneQuestions.length > 0 &&
      !standaloneQuestions.some(item => item.question?.imageUrl === trackImageUrl)
    ) {
      let mapTargets = standaloneQuestions.filter(
        item => item.question?.type === 'map_diagram' || item.question?.type === 'diagram_label'
      );
      if (mapTargets.length === 0) {
        mapTargets = standaloneQuestions.filter(item =>
          /\b(?:map|plan|diagram|floor\s*plan|flowchart|label\s+the)\b/i.test(
            `${item.question?.instruction || ''} ${item.question?.question || ''}`
          )
        );
      }
      if (mapTargets.length > 0) {
        mapTargets.forEach(item => {
          if (!item.question?.imageUrl) {
            item.question = { ...item.question, imageUrl: trackImageUrl };
          }
        });
      }
    }

    const items = [];
    if (clozeText) {
      const clozeChunks = splitClozeTextIntoOrderedChunks(clozeText, standaloneNumsSet);
      clozeChunks.forEach((chunk, chunkIdx) => {
        items.push({
          kind: 'cloze',
          trackIdx,
          clozeText: chunk.clozeText,
          scopeQuestions: numberedQuestions.map(nq => nq.question),
          displayNum: chunk.displayNum,
          chunkIdx
        });
      });
    }

    standaloneQuestions.forEach(item => {
      items.push({
        kind: 'question',
        trackIdx,
        question: item.question,
        displayNum: item.displayNum,
        baseOffset: item.baseOffset,
        originalIdx: item.originalIdx
      });
    });

    items.sort((a, b) =>
      a.displayNum - b.displayNum ||
      (a.kind === 'cloze' && b.kind === 'cloze'
        ? (a.chunkIdx || 0) - (b.chunkIdx || 0)
        : a.kind === 'cloze'
        ? -1
        : b.kind === 'cloze'
        ? 1
        : a.originalIdx - b.originalIdx)
    );

    if (showAll && safeTracks.length > 1 && items.length > 0) {
      blocks.push({
        kind: 'trackHeading',
        key: `track-heading-${trackIdx}`,
        trackIdx,
        title: String(safeTracks[trackIdx]?.title || `Part ${trackIdx + 1}`)
      });
    }

    let pendingQuestions = [];
    const flushQuestions = () => {
      if (pendingQuestions.length === 0) return;
      blocks.push({
        kind: 'questions',
        key: `track-questions-${trackIdx}-${pendingQuestions[0].question.id || pendingQuestions[0].displayNum}`,
        trackIdx,
        questions: pendingQuestions.map(item => item.question),
        baseOffset: pendingQuestions[0].baseOffset
      });
      pendingQuestions = [];
    };

    items.forEach(item => {
      if (item.kind === 'question') {
        pendingQuestions.push(item);
        return;
      }
      flushQuestions();
      blocks.push({
        ...item,
        key: `track-cloze-${trackIdx}-${item.displayNum}-${item.chunkIdx || 0}`
      });
    });
    flushQuestions();
  });

  return blocks;
}
