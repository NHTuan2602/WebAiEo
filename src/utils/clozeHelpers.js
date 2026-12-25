// Helpers for Inline Cloze / Note Completion ("Đục Lỗ") and Question Mapping
import { matchChoiceOption } from './examHelpers.js';

const BLANK_TOKEN_REGEX = /(\{\{\s*\d+\s*\}\}|\[\s*\d+\s*\]|\(__+\s*\d+\s*__+\))/g;
const BLANK_NUM_CAPTURE = /(?:\{\{\s*(\d+)\s*\}\}|\[\s*(\d+)\s*\]|\(__+\s*(\d+)\s*__+\))/;

export function parseBlankNumberFromToken(token = '') {
  const match = String(token).match(BLANK_NUM_CAPTURE);
  if (!match) return null;
  const rawNum = match[1] || match[2] || match[3];
  const parsed = Number(rawNum);
  const maxAllowed = match[2] ? 60 : 100;
  return Number.isFinite(parsed) && parsed > 0 && parsed <= maxAllowed ? parsed : null;
}

export function extractBlankNumbers(clozeText = '') {
  if (!clozeText) return [];
  const matches = String(clozeText).match(BLANK_TOKEN_REGEX) || [];
  const seen = new Set();
  const ordered = [];
  for (const token of matches) {
    const num = parseBlankNumberFromToken(token);
    if (num && !seen.has(num)) {
      seen.add(num);
      ordered.push(num);
    }
  }
  return ordered;
}

export function splitLineIntoClozeSegments(line = '') {
  const segments = [];
  const str = String(line);
  let lastIdx = 0;
  const regex = new RegExp(BLANK_TOKEN_REGEX.source, 'g');
  let match;

  while ((match = regex.exec(str)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', value: str.slice(lastIdx, match.index) });
    }
    const blankNum = parseBlankNumberFromToken(match[0]);
    if (blankNum !== null) {
      segments.push({ type: 'blank', blankNum, raw: match[0] });
    } else {
      segments.push({ type: 'text', value: match[0] });
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < str.length) {
    segments.push({ type: 'text', value: str.slice(lastIdx) });
  }
  return segments;
}

function cleanParagraphText(text = '') {
  return String(text || '')
    .replace(/(\w+)-\s*\n\s*(\w+)/g, '$1$2')
    .replace(/\band\s*,\s*/gi, ', and ')
    .replace(/,\s*and\s*,/gi, ', and')
    .replace(/\s+([,.:;?!])/g, '$1')
    .replace(/([,.:;?!])(?=[A-Za-z])/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function isMarkdownTableSeparatorLine(line = '') {
  const clean = String(line || '').trim().replace(/^\|/, '').replace(/\|$/, '').trim();
  if (!clean) return false;
  return clean.split('|').every(cell => /^:?-{2,}:?$/.test(cell.trim()));
}

function splitPipeRowCells(line = '') {
  const trimmed = String(line || '').trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map(cell => cell.trim());
}

function parseCellLines(cellText = '') {
  const normalized = String(cellText || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\s+•\s+/g, '\n• ')
    .trim();
  if (!normalized) return [];
  return normalized.split('\n').map(raw => {
    const t = raw.trim();
    const isBullet = /^[•\-*]\s+/.test(t);
    const body = isBullet ? t.replace(/^[•\-*]\s+/, '') : t;
    return { isBullet, segments: splitLineIntoClozeSegments(body) };
  }).filter(item => item.segments.length > 0);
}

/** Auto-split single-line flattened AI pipe tables (e.g. "Col1 | Col2 Row1 | Val {{8}} Row2 | Val") into rows. */
function expandFlattenedPipeLine(line = '') {
  const trimmed = String(line || '').trim();
  const pipeCount = (trimmed.match(/\|/g) || []).length;
  if (pipeCount < 2) return [trimmed];
  // If already a normal 1-row markdown table "| A | B | C |" with leading & trailing pipes and no repeated inner headers, keep single row
  if (trimmed.startsWith('|') && trimmed.endsWith('|')) return [trimmed];
  // Heuristic: only split if there are >= 3 pipes and text resembles repeated "Label | Body" pairs on one line
  if (pipeCount < 3) return [trimmed];
  const parts = trimmed.split('|').map(p => p.trim());
  // For 2-column flattened tables: parts = [H1, "H2 Row1Key", "Row1Val Row2Key", ..., LastVal]
  // Keep original if unsure, otherwise split when segments clearly start a new capitalized row label
  const rows = [];
  if (parts.length >= 4) {
    let col0 = parts[0];
    for (let i = 1; i < parts.length - 1; i++) {
      const mid = parts[i];
      // Look for transition from previous value (ending with sentence/word/blank) into a short capitalized label before the next '|'
      const splitMatch = mid.match(/^(.+?)\s+([A-Z][A-Za-z0-9/() -]{1,34})$/);
      if (splitMatch) {
        rows.push(`${col0} | ${splitMatch[1].trim()}`);
        col0 = splitMatch[2].trim();
      } else {
        // Fallback: cannot safely split, return as single multi-column row
        return [trimmed];
      }
    }
    rows.push(`${col0} | ${parts[parts.length - 1]}`);
    if (rows.length >= 2) return rows;
  }
  return [trimmed];
}

function looksLikeStandaloneNoteLine(trimmed = '', prevRawText = '') {
  if (!trimmed) return false;
  if (/^example\b/i.test(trimmed)) return true;
  if (/^[A-Za-z0-9][A-Za-z0-9 /()'-]{1,42}:\s*/.test(trimmed)) return true;
  if (/^\(\d+\)|^\d+\s*[.)]/.test(trimmed)) return true;
  // A line starting with a blank token (e.g. "{{19}} For Chinese food" or "{{28}} applications...") is a discrete note/bullet item
  if (/^(?:\{\{\s*\d+\s*\}\}|\[\s*\d+\s*\]|\(__+\s*\d+\s*__+\))/.test(trimmed)) return true;
  // Previous line already looks like a discrete key: value note field -> don't glue next line onto it
  if (prevRawText && /^[A-Za-z0-9][A-Za-z0-9 /()'-]{1,42}:\s*/.test(prevRawText)) return true;
  // Previous line ended with a blank token or already contained a blank token and next line starts with a new capitalized item/label or another blank
  const prevHasBlank = Boolean(prevRawText && prevRawText.match(BLANK_TOKEN_REGEX));
  const nextHasBlank = Boolean(trimmed.match(BLANK_TOKEN_REGEX));
  if (prevHasBlank && (nextHasBlank || /^[A-Z]/.test(trimmed))) return true;
  // Short standalone note phrases (e.g. "Pizzeria for Italian food", "Prepare for the interview")
  if (prevRawText && prevRawText.length <= 64 && /^[A-Z]/.test(trimmed) && !/[a-z,]$/.test(prevRawText.trim())) {
    return true;
  }
  return false;
}

/** Expand inline bullet separators (e.g. "• 19 ... • Pizzeria ...") onto separate lines. */
function expandInlineBullets(line = '') {
  const str = String(line || '');
  if (!str.includes('•')) return [str];
  const parts = str.split(/\s*(?=•\s*)/).map(p => p.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [str];
}

/** Detect a 2-column form row separated by tab or 3+ spaces (e.g. "Customer's full name    Michael {{1}}"). */
function trySplitTwoColumnFormLine(line = '') {
  const raw = String(line || '');
  if (!raw.trim() || raw.includes('|')) return null;
  if (/^[•\-*]\s+/.test(raw.trim())) return null;
  const parts = raw.trim().split(/\t+|\s{3,}/).map(s => s.trim()).filter(Boolean);
  if (parts.length !== 2) return null;
  if (parts[0].length > 52) return null;
  return parts;
}

/**
 * Reassembles multi-line Markdown pipe-table rows where AI inserted literal newlines
 * inside a cell (e.g. "| Artwork | • Bullet 1\n• Bullet 2 {{31}}\n• Bullet 3 |").
 * Joins continuation lines using "<br>" only when a closing "|" or next "|" row follows.
 */
export function reassembleMultilinePipeTableRows(lines = []) {
  const input = Array.isArray(lines) ? lines : String(lines || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const BOUNDARY_RE = /^(?:Questions?\s+\d+|SECTION\s+\d+|PART\s+\d+)/i;

  let i = 0;
  while (i < input.length) {
    const rawLine = String(input[i] ?? '');
    const trimmed = rawLine.trim();
    const pipeCount = (trimmed.match(/\|/g) || []).length;
    const isOpenPipeRow =
      trimmed.startsWith('|') &&
      !trimmed.endsWith('|') &&
      pipeCount >= 2 &&
      !isMarkdownTableSeparatorLine(trimmed);

    if (!isOpenPipeRow) {
      out.push(rawLine);
      i += 1;
      continue;
    }

    const contLines = [];
    let closedAtIdx = -1;
    let stopBeforeNextRowIdx = -1;
    const maxLookahead = Math.min(input.length, i + 26);

    for (let j = i + 1; j < maxLookahead; j += 1) {
      const nextRaw = String(input[j] ?? '');
      const nextTrim = nextRaw.trim();
      if (!nextTrim) continue;
      if (BOUNDARY_RE.test(nextTrim)) break;

      if (nextTrim.startsWith('|')) {
        if (nextTrim === '|') {
          closedAtIdx = j;
        } else {
          // Next pipe row started — previous row omitted its closing "|"
          stopBeforeNextRowIdx = j;
        }
        break;
      }

      if (nextTrim.endsWith('|')) {
        const withoutClose = nextTrim.slice(0, -1).trim();
        if (withoutClose) contLines.push(withoutClose);
        closedAtIdx = j;
        break;
      }

      contLines.push(nextTrim);
    }

    if (closedAtIdx >= 0) {
      const joined = contLines.length > 0 ? `${trimmed}<br>${contLines.join('<br>')} |` : `${trimmed} |`;
      out.push(joined);
      i = closedAtIdx + 1;
      continue;
    }

    if (stopBeforeNextRowIdx >= 0 && contLines.length > 0) {
      out.push(`${trimmed}<br>${contLines.join('<br>')} |`);
      i = stopBeforeNextRowIdx;
      continue;
    }

    out.push(rawLine);
    i += 1;
  }

  return out;
}

export function parseClozeLines(clozeText = '', options = {}) {
  if (!clozeText) return [];
  const { preserveLineBreaks = false } = options || {};
  const rawInputLines = reassembleMultilinePipeTableRows(
    String(clozeText).replace(/\r\n/g, '\n').split('\n')
  );
  const rawLines = [];
  for (const rl of rawInputLines) {
    const t = rl.trim();
    if (t.includes('|') && !isMarkdownTableSeparatorLine(t)) {
      const expanded = expandFlattenedPipeLine(t);
      rawLines.push(...expanded);
    } else if (t.includes('•') && !t.includes('|')) {
      rawLines.push(...expandInlineBullets(rl));
    } else {
      rawLines.push(rl);
    }
  }

  // Detect whether this entire block is a structured Note / Form Completion sheet (where each line is discrete)
  const nonEmptyLines = rawLines.map(l => l.trim()).filter(Boolean);
  const twoColFormCount = rawLines.filter(rl => Boolean(trySplitTwoColumnFormLine(rl))).length;
  const convertTwoColToTable = twoColFormCount >= 3;
  const isStructuredNoteOrForm =
    preserveLineBreaks ||
    convertTwoColToTable ||
    nonEmptyLines.some(l => /complete the (?:notes|form)/i.test(l)) ||
    (nonEmptyLines.length >= 4 &&
      nonEmptyLines.filter(l => l.length <= 72 || /^[•\-*]\s+/.test(l) || Boolean(l.match(BLANK_TOKEN_REGEX))).length /
        nonEmptyLines.length >=
        0.7);

  const parsedItems = [];

  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    const rawLine = rawLines[lineIdx];
    const trimmed = rawLine.trim();
    if (!trimmed) {
      parsedItems.push({ id: lineIdx, kind: 'spacer', segments: [] });
      continue;
    }

    // Flowchart connector arrow line: "↓", "⬇", "->", "-->", "v"
    if (/^(?:↓|⬇|▼|->|-->|=>)$/.test(trimmed)) {
      parsedItems.push({ id: lineIdx, kind: 'flowArrow', segments: [] });
      continue;
    }

    // 2-column spaced/tabbed Form Completion row (e.g. "Customer's full name   Michael {{1}}")
    if (convertTwoColToTable) {
      const twoCol = trySplitTwoColumnFormLine(rawLine);
      if (twoCol) {
        parsedItems.push({
          id: lineIdx,
          kind: 'tableRow',
          rawCells: twoCol,
          cells: twoCol.map(parseCellLines),
          segments: splitLineIntoClozeSegments(twoCol.join(' | '))
        });
        continue;
      }
    }

    // Markdown / Pipe table row
    if (trimmed.includes('|')) {
      if (isMarkdownTableSeparatorLine(trimmed)) {
        parsedItems.push({ id: lineIdx, kind: 'tableSep', segments: [] });
        continue;
      }
      const rawCells = splitPipeRowCells(trimmed);
      if (rawCells.length >= 2) {
        parsedItems.push({
          id: lineIdx,
          kind: 'tableRow',
          rawCells,
          cells: rawCells.map(parseCellLines),
          segments: splitLineIntoClozeSegments(trimmed)
        });
        continue;
      }
    }

    // Markdown bold heading: **HIRING A PUBLIC ROOM** or clean heading without blanks
    const boldHeadingMatch = trimmed.match(/^\*\*(.+)\*\*$/);
    if (boldHeadingMatch) {
      parsedItems.push({
        id: lineIdx,
        kind: 'heading',
        segments: splitLineIntoClozeSegments(boldHeadingMatch[1].trim())
      });
      continue;
    }

    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      parsedItems.push({
        id: lineIdx,
        kind: 'subheading',
        segments: splitLineIntoClozeSegments(trimmed.replace(/^#{2,3}\s+/, ''))
      });
      continue;
    }

    // Italic / Example line: "*Example: ...*" or "Example: ..." or "EXAMPLE Call taken by Natasha"
    const italicExampleMatch = trimmed.match(/^\*(Example[:\s].*)\*$/i);
    if (italicExampleMatch || /^Example\s*[:\t\s]/i.test(trimmed) || /^Example$/i.test(trimmed)) {
      const cleanEx = italicExampleMatch ? italicExampleMatch[1].trim() : trimmed;
      parsedItems.push({
        id: lineIdx,
        kind: 'example',
        segments: splitLineIntoClozeSegments(cleanEx)
      });
      continue;
    }

    // Question group header: e.g. "Questions 18-21 Complete the summary below:"
    if (/^Questions?\s+\d+/i.test(trimmed)) {
      parsedItems.push({
        id: lineIdx,
        kind: 'groupHeader',
        segments: splitLineIntoClozeSegments(trimmed)
      });
      continue;
    }

    // Word limit directive line: e.g. "Write ONE WORD ONLY from the passage for each answer."
    if (/(?:write|choose)\s+(?:one|two|three|no\s+more)\s+words?/i.test(trimmed)) {
      parsedItems.push({
        id: lineIdx,
        kind: 'wordLimit',
        segments: splitLineIntoClozeSegments(trimmed)
      });
      continue;
    }

    if (/^[•\-*]\s+/.test(trimmed)) {
      parsedItems.push({
        id: lineIdx,
        kind: 'bullet',
        segments: splitLineIntoClozeSegments(trimmed.replace(/^[•\-*]\s+/, ''))
      });
      continue;
    }

    // Short uppercase line with no blank token -> section title
    const hasBlank = Boolean(trimmed.match(BLANK_TOKEN_REGEX));
    if (!hasBlank && trimmed.length <= 64 && trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed)) {
      parsedItems.push({
        id: lineIdx,
        kind: 'heading',
        segments: [{ type: 'text', value: trimmed }]
      });
      continue;
    }

    parsedItems.push({
      id: lineIdx,
      kind: 'paragraph',
      rawText: trimmed
    });
  }

  // Group consecutive tableRow / tableSep items into structured 'table' blocks,
  // and keep discrete Note lines separate while naturally reflowing running summary prose.
  const mergedLines = [];
  let currentParagraph = null;
  let idx = 0;

  const flushParagraph = () => {
    if (!currentParagraph) return;
    const cleaned = cleanParagraphText(currentParagraph.rawText);
    mergedLines.push({
      id: currentParagraph.id,
      kind: currentParagraph.isNoteLine ? 'noteLine' : 'paragraph',
      segments: splitLineIntoClozeSegments(cleaned)
    });
    currentParagraph = null;
  };

  while (idx < parsedItems.length) {
    const item = parsedItems[idx];

    if (item.kind === 'tableRow' || item.kind === 'tableSep') {
      flushParagraph();
      const rows = [];
      const startId = item.id;
      let explicitHeaderSep = false;
      while (idx < parsedItems.length && (parsedItems[idx].kind === 'tableRow' || parsedItems[idx].kind === 'tableSep')) {
        if (parsedItems[idx].kind === 'tableSep') {
          if (rows.length === 1) explicitHeaderSep = true;
        } else {
          rows.push(parsedItems[idx]);
        }
        idx++;
      }
      if (rows.length >= 2) {
        const colCount = Math.max(...rows.map(r => r.cells.length));
        const normalizedRows = rows.map(r => {
          const padded = [...r.cells];
          while (padded.length < colCount) padded.push([]);
          return { id: r.id, cells: padded };
        });
        const firstRowHasBlank = normalizedRows[0].cells.some(cLines =>
          cLines.some(cl => cl.segments.some(seg => seg.type === 'blank'))
        );
        const firstRowIsExample = /^example\b/i.test(rows[0]?.rawCells?.[0] || '');
        const hasHeader = explicitHeaderSep || (!firstRowHasBlank && !firstRowIsExample && colCount >= 3);
        const allSegments = rows.flatMap(r => r.segments);
        mergedLines.push({
          id: startId,
          kind: 'table',
          hasHeader,
          headerRow: hasHeader ? normalizedRows[0] : null,
          bodyRows: hasHeader ? normalizedRows.slice(1) : normalizedRows,
          segments: allSegments
        });
      } else if (rows.length === 1) {
        mergedLines.push({
          id: rows[0].id,
          kind: 'noteLine',
          segments: rows[0].segments
        });
      }
      continue;
    }

    if (item.kind === 'paragraph') {
      const standalone = isStructuredNoteOrForm || looksLikeStandaloneNoteLine(item.rawText, currentParagraph?.rawText || '');
      if (!currentParagraph) {
        currentParagraph = {
          id: item.id,
          kind: 'paragraph',
          isNoteLine: standalone,
          rawText: item.rawText
        };
      } else if (standalone) {
        flushParagraph();
        currentParagraph = {
          id: item.id,
          kind: 'paragraph',
          isNoteLine: true,
          rawText: item.rawText
        };
      } else {
        const prevText = currentParagraph.rawText;
        const nextText = item.rawText;
        if (/^[,.:;?!]/.test(nextText)) {
          currentParagraph.rawText = prevText.trimEnd() + nextText;
        } else if (prevText.endsWith('-')) {
          currentParagraph.rawText = prevText.slice(0, -1) + nextText;
        } else {
          currentParagraph.rawText = prevText.trimEnd() + ' ' + nextText;
        }
      }
      idx++;
      continue;
    }

    flushParagraph();
    mergedLines.push(item);
    idx++;
  }

  flushParagraph();
  return mergedLines;
}

export const INLINE_CLOZE_QUESTION_TYPES = new Set([
  'fill',
  'summary_box',
  'summary_nobox',
  'diagram_label',
  'form_completion',
  'flowchart_completion',
  'table_completion'
]);

export const STANDALONE_NON_CLOZE_TYPES = new Set([
  'mcq',
  'matching',
  'matching_information',
  'matching_info',
  'matching_headings',
  'matching_features',
  'map_diagram',
  'tfng',
  'ynng'
]);

function isStandaloneNonClozeQuestion(question = {}) {
  const type = String(question?.type || '').toLowerCase().trim();
  return STANDALONE_NON_CLOZE_TYPES.has(type);
}

export function isInlineClozeQuestion(question = {}) {
  const type = String(question?.type || '').toLowerCase().trim();
  if (STANDALONE_NON_CLOZE_TYPES.has(type)) return false;
  return INLINE_CLOZE_QUESTION_TYPES.has(type) || typeof question?.blankNum === 'number';
}

export function formatInlineBlankPlaceholders(text = '') {
  return String(text || '').replace(new RegExp(BLANK_TOKEN_REGEX.source, 'g'), token => {
    const num = parseBlankNumberFromToken(token);
    return num ? `____(${num})____` : '________';
  });
}

export function filterQuestionsByScope(questions = [], scopeField, scopeIdx) {
  if (!Array.isArray(questions)) return [];
  if (!scopeField || typeof scopeIdx !== 'number') return questions;
  const hasAnyScoped = questions.some(q => typeof q?.[scopeField] === 'number');
  if (!hasAnyScoped) return questions;
  return questions.filter(q => typeof q?.[scopeField] !== 'number' || q[scopeField] === scopeIdx);
}

export function resolveQuestionForBlank(questions = [], blankNum, scopeField, scopeIdx) {
  const scoped = filterQuestionsByScope(questions, scopeField, scopeIdx);
  const targetNum = Number(blankNum);

  // 1. Explicit blankNum match inside scope (excluding standalone matching/mcq/map questions)
  const byBlankScoped = scoped.find(
    q => Number(q?.blankNum) === targetNum && !isStandaloneNonClozeQuestion(q)
  );
  if (byBlankScoped) return byBlankScoped;

  // 2. Explicit printed questionNumber match for any inline-capable question (incl. summary_box)
  const byQuestionNumber = scoped.find(
    q => Number(q?.questionNumber) === targetNum && isInlineClozeQuestion(q)
  );
  if (byQuestionNumber) return byQuestionNumber;

  // 3. Fallback: inline-capable question inside scope whose title starts with "<blankNum>." or "Câu <blankNum>"
  const numRegex = new RegExp(`^(?:(?:câu|questions?|q)\\s*)?${targetNum}(?:[.)\\s:]|$)`, 'i');
  const byTitleInline = scoped.find(q => isInlineClozeQuestion(q) && numRegex.test(String(q.question || '').trim()));
  if (byTitleInline) return byTitleInline;

  // 4. Safeguard: if a non-range non-standalone question already owns this exact printed questionNumber in this scope,
  //    reuse it rather than appending a duplicate question (prevents 40 -> 41 jumps)
  const byExactNumber = scoped.find(q => {
    if (isStandaloneNonClozeQuestion(q)) return false;
    const qNum = Number(q?.questionNumber);
    const qEnd = Number(q?.questionEndNumber);
    return qNum === targetNum && !(Number.isFinite(qEnd) && qEnd > qNum);
  });
  if (byExactNumber) return byExactNumber;

  // 5. Cross-scope rescue: if scoped search found nothing (e.g. trackIdx misaligned on imported Listening cloze),
  //    recover ONLY when the full questions array has a unique exact blankNum/questionNumber match.
  if (Array.isArray(questions) && questions.length > scoped.length) {
    const globalMatches = questions.filter(q => {
      if (!q || !isInlineClozeQuestion(q)) return false;
      const qBlank = Number(q.blankNum);
      const qNum = Number(q.questionNumber);
      const qEnd = Number(q.questionEndNumber);
      if (Number.isFinite(qEnd) && qEnd > qNum) return false;
      return qBlank === targetNum || qNum === targetNum;
    });
    if (globalMatches.length === 1) return globalMatches[0];
  }

  return null;
}

export function getQuestionOrigin(question = {}) {
  if (question?.source === 'ai') return 'ai';
  if (question?.source === 'cloze') return 'cloze';
  if (question?.source === 'manual') return 'manual';
  const idStr = String(question?.id || '');
  if (idStr.includes('_ai_')) return 'ai';
  if (typeof question?.blankNum === 'number') return 'cloze';
  return 'manual';
}

export function isAutoGeneratedQuestion(question = {}) {
  const origin = getQuestionOrigin(question);
  return origin === 'ai' || origin === 'cloze';
}

export function syncClozeBlanksWithQuestions({
  clozeText = '',
  existingQuestions = [],
  scopeField = 'trackIdx',
  scopeIdx = 0,
  skill = 'listening',
  defaultSource = 'cloze'
}) {
  const blankNums = extractBlankNumbers(clozeText);
  if (blankNums.length === 0) return existingQuestions;

  const lines = String(clozeText).replace(/\r\n/g, '\n').split('\n');
  const findContextForBlank = (num) => {
    const tokenRegex = new RegExp(`(?:\\{\\{\\s*${num}\\s*\\}\\}|\\[\\s*${num}\\s*\\]|\\(__+\\s*${num}\\s*__+\\))`);
    const matchedLine = lines.find(l => tokenRegex.test(l));
    if (!matchedLine) return `${num}. Điền vào chỗ trống (${num})`;
    const cleanContext = matchedLine
      .replace(/^[•\-*\s#]+/, '')
      .replace(/\*\*/g, '')
      .replace(new RegExp(BLANK_TOKEN_REGEX.source, 'g'), m => {
        const parsed = parseBlankNumberFromToken(m);
        return parsed ? `(${parsed})____` : '____';
      })
      .trim();
    return `${num}. ${cleanContext}`;
  };

  const nextQuestions = [...existingQuestions];

  blankNums.forEach(num => {
    const existing = resolveQuestionForBlank(nextQuestions, num, scopeField, scopeIdx);
    if (existing) {
      if (isStandaloneNonClozeQuestion(existing)) return;
      const idx = nextQuestions.findIndex(q => q.id === existing.id);
      if (idx >= 0) {
        const current = nextQuestions[idx];
        const hasChoiceOptions = Array.isArray(current.options) && current.options.length > 0;
        const preserveInlineType =
          hasChoiceOptions ||
          current.type === 'flowchart_completion' ||
          current.type === 'summary_box' ||
          current.type === 'summary_nobox' ||
          current.type === 'form_completion' ||
          current.type === 'diagram_label' ||
          current.type === 'table_completion';
        nextQuestions[idx] = {
          ...current,
          type: preserveInlineType ? current.type : 'fill',
          blankNum: num,
          questionNumber: Number(current.questionNumber) || num,
          source: current.source || defaultSource,
          options: hasChoiceOptions ? current.options : [],
          [scopeField]: scopeIdx
        };
      }
    } else {
      // Never create a ghost duplicate fill question if another Passage/Part already owns this exact questionNumber
      const ownedByAnotherScope =
        Boolean(scopeField && typeof scopeIdx === 'number') &&
        nextQuestions.some(q => {
          if (typeof q?.[scopeField] !== 'number' || q[scopeField] === scopeIdx) return false;
          const qStart = Number(q?.questionNumber || q?.blankNum);
          const qEnd = Number(q?.questionEndNumber) > qStart ? Number(q.questionEndNumber) : qStart;
          return Number.isFinite(qStart) && qStart > 0 && num >= qStart && num <= qEnd;
        });
      if (ownedByAnotherScope) return;
      nextQuestions.push({
        id: `${skill[0]}q_${Date.now()}_${num}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'fill',
        source: defaultSource,
        blankNum: num,
        questionNumber: num,
        [scopeField]: scopeIdx,
        question: findContextForBlank(num),
        options: [],
        correctAnswer: ''
      });
    }
  });

  // Sort fill questions with blankNum sensibly when mixed
  return nextQuestions;
}

const ANSWER_KEY_TYPE_NOTE_REGEX =
  /^(?:dạng\s+(?:fill\s+the\s+blank|mcq|matching|map)|fill\s+in\s+the\s+blank|multiple\s+choice|flow[\s-]?chart\s+completion|table\s+completion|note\s+completion|form\s+completion|summary\s+completion|true\s*\/\s*false\s*\/\s*not\s+given|yes\s*\/\s*no\s*\/\s*not\s+given)$/i;

const ANSWER_KEY_HEADER_REGEX =
  /^(?:stt|no\.|#|q\.|question(?:\s*(?:no\.?|number))?s?|câu(?:\s*hỏi)?|answer(?:\s*key|s)?|đáp\s*án)$/i;

const TIME_OR_DECIMAL_VALUE_REGEX =
  /^(?:\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm|a\.m\.?|p\.m\.?))?|\d+[.,]\d+(?:\s*(?:%|kg|g|m|cm|km|mm|lb|lbs|gb|mb|pm|am|min|mins|minutes?|hrs?|hours?|million|billion|pounds?|dollars?|euros?))?|\d+\s*[-–—]\s*\d+)$/i;

const UNIT_AFTER_NUMBER_REGEX =
  /^(?:am|pm|a\.m\.?|p\.m\.?|minutes?|mins?|hours?|hrs?|seconds?|secs?|days?|weeks?|months?|years?|yr|yrs|centur(?:y|ies)|decades?|people|persons?|students?|visitors?|percent|%|metres?|meters?|km|cm|mm|m|kg|g|mg|lb|lbs|tonnes?|tons?|litres?|liters?|ml|gb|mb|pounds?|dollars?|euros?|cents?|miles?|rooms?|nights?|tickets?|times?|items?|books?|floors?|steps?|pages?|words?|letters?)\b/i;

function normalizeAnswerKeyNewlines(rawText = '') {
  return String(rawText || '').replace(/\r\n|\r|\u000b|\f/g, '\n');
}

function isHeaderCellOrLine(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return false;
  if (ANSWER_KEY_HEADER_REGEX.test(clean)) return true;
  if (/^no$/i.test(clean) && !clean.includes(' ')) return false;
  return false;
}

function isTabTableHeaderRow(cells = []) {
  const nonEmpty = cells.map(c => String(c || '').trim()).filter(Boolean);
  if (nonEmpty.length === 0) return true;
  if (nonEmpty.length >= 2) {
    const headerLikeCount = nonEmpty.filter(c => ANSWER_KEY_HEADER_REGEX.test(c) || /^(?:no\.?|question|stt|câu|answer|đáp án|type|dạng)$/i.test(c)).length;
    if (headerLikeCount >= 2) return true;
  }
  return ANSWER_KEY_HEADER_REGEX.test(nonEmpty[0]) && nonEmpty.length === 1;
}

export function parseExplicitNumberedToken(token = '') {
  const clean = String(token || '').trim();
  if (!clean || TIME_OR_DECIMAL_VALUE_REGEX.test(clean)) return null;

  // Range: "11-12: B, D" or "11-12 B, D" or "Questions 11-12: B & D"
  const rangeMatch = clean.match(/^(?:(?:questions?|q|câu)\s*)?(\d+)\s*[-–—]\s*(\d+)(?:\s*[.):\-–]\s*|\s+)(.+)$/i);
  if (rangeMatch) {
    const startNum = Number(rangeMatch[1]);
    const endNum = Number(rangeMatch[2]);
    const ans = cleanParsedAnswerValue(rangeMatch[3]);
    if (startNum > 0 && endNum >= startNum && endNum <= startNum + 6 && ans) {
      return { kind: 'range', startNum, endNum, ans };
    }
  }

  // Explicit Q / Câu prefix: "Q1: park", "Câu 1 - morning", "Q12 B"
  const prefixedMatch = clean.match(/^(?:q(?:uestion)?|câu)\s*(\d+)\s*(?:[.):\-–]\s*|\s+)(.+)$/i);
  if (prefixedMatch) {
    const num = Number(prefixedMatch[1]);
    const ans = cleanParsedAnswerValue(prefixedMatch[2]);
    if (num > 0 && ans) {
      return { kind: 'single', num, ans };
    }
  }

  // Explicit punctuation delimiter after number: "1. Hills", "1) 250", "1: park", "1 - morning"
  // Require whitespace after '.' / ':' / '-' when RHS starts with digits so "04:45", "6.30", "11-18" are NEVER misread!
  const punctMatch = clean.match(/^(\d+)\s*([.):\-–—])\s*(.+)$/);
  if (punctMatch) {
    const num = Number(punctMatch[1]);
    const sep = punctMatch[2];
    const rhsRaw = String(punctMatch[3] || '');
    const hadSpaceAfterSep = new RegExp(`^\\d+\\s*\\${sep}\\s+`).test(clean);
    const rhsIsDigitLed = /^\d/.test(rhsRaw.trim());
    const allowNoSpace = sep === ')' || !rhsIsDigitLed;
    if (num > 0 && num <= 200 && (hadSpaceAfterSep || allowNoSpace)) {
      const ans = cleanParsedAnswerValue(rhsRaw);
      if (ans) return { kind: 'single', num, ans };
    }
  }

  return null;
}

function cleanParsedAnswerValue(rawVal = '') {
  let clean = String(rawVal || '').trim();
  if (!clean) return '';
  // If pasted from Excel/Sheets with trailing tab columns (e.g. "B\tMultiple Choice" or "THREE HOURS\tDẠNG FILL THE BLANK"), keep the answer column only
  if (clean.includes('\t')) {
    const cols = clean.split('\t').map(c => c.trim()).filter(Boolean);
    if (cols.length > 0) clean = cols[0];
  }
  // Strip trailing question-type annotations separated by 2+ spaces
  const multiSpaceParts = clean.split(/\s{2,}/).map(p => p.trim()).filter(Boolean);
  if (multiSpaceParts.length >= 2 && ANSWER_KEY_TYPE_NOTE_REGEX.test(multiSpaceParts[multiSpaceParts.length - 1])) {
    clean = multiSpaceParts.slice(0, -1).join(' ');
  }
  return clean.trim();
}

export function parseAnswerKeyText(rawText = '') {
  const normalized = normalizeAnswerKeyNewlines(rawText);
  let lines = normalized.split('\n');
  const map = new Map();

  // Support single-line multi-numbered string: "1. MISSING 2. WS178GP 3. CLASSIC ..."
  const nonEmptyLines = lines.map(l => l.trim()).filter(Boolean);
  if (nonEmptyLines.length === 1 && !nonEmptyLines[0].includes('\t')) {
    const singleLine = nonEmptyLines[0];
    const inlineMarkers = singleLine.match(/(?:^|\s)\d{1,2}[.)]\s+\S/g) || [];
    if (inlineMarkers.length >= 2) {
      lines = singleLine.split(/(?=(?:^|\s)\d{1,2}[.)]\s+\S)/).map(s => s.trim()).filter(Boolean);
    }
  }

  // Support single horizontal Excel/Word table row: "MISSING\tWS178GP\tCLASSIC..."
  if (nonEmptyLines.length === 1 && nonEmptyLines[0].includes('\t')) {
    const cells = lines[0].split('\t').map(c => c.trim()).filter(Boolean);
    const hasNumberedCells = cells.some(
      (c, idx) =>
        Boolean(parseExplicitNumberedToken(c)) ||
        (!TIME_OR_DECIMAL_VALUE_REGEX.test(c) &&
          /^(?:(?:q|câu)\s*)?\d{1,2}[.):]?$/i.test(c) &&
          idx % 2 === 0 &&
          idx + 1 < cells.length)
    );
    if (!hasNumberedCells && cells.length >= 2) {
      cells.forEach((cell, idx) => {
        const cleanCell = cleanParsedAnswerValue(cell);
        if (cleanCell) map.set(idx + 1, cleanCell);
      });
      return map;
    }
  }

  // Detect whether input is an explicitly numbered key vs a bare sequential answer list
  const explicitNumberedCount = nonEmptyLines.filter(line => {
    if (line.includes('\t')) {
      const first = line.split('\t').map(c => c.trim()).find(Boolean) || '';
      if (/^(?:(?:q(?:uestion)?|câu)\s*)?\d+(?:\s*[-–—&]\s*\d+)?[.):]?$/i.test(first)) return true;
    }
    return Boolean(parseExplicitNumberedToken(line));
  }).length;
  const spaceNumberedCandidates = [];
  nonEmptyLines.forEach((line, lineIdx) => {
    if (TIME_OR_DECIMAL_VALUE_REGEX.test(line)) return;
    const m = line.match(/^(\d+)\s+(.+)$/);
    if (!m) return;
    const n = Number(m[1]);
    if (n >= 1 && n <= 100 && !UNIT_AFTER_NUMBER_REGEX.test(m[2].trim())) {
      spaceNumberedCandidates.push({ lineIdx, n });
    }
  });
  // Only count space-separated lines as question numbers when they actually form a sequential numbering pattern
  // (e.g. "1 CLASSIC" / "2 JONATHAN"), NOT isolated quantity answers like "20 balloons" & "50 people" inside a 40-line bare table!
  let sequentialSpaceCount = 0;
  for (let i = 0; i < spaceNumberedCandidates.length; i += 1) {
    const cur = spaceNumberedCandidates[i];
    const next = spaceNumberedCandidates[i + 1];
    if (next && next.n === cur.n + 1 && next.lineIdx - cur.lineIdx <= 3) {
      sequentialSpaceCount += 2;
    }
  }
  const isBareSequentialMode = explicitNumberedCount === 0 && sequentialSpaceCount < 2;

  const ANSWER_KEY_SECTION_SUBHEADER_REGEX =
    /^(?:(?:part|section)\s*[1-4](?:\s*[:\-–—].*)?|questions?\s*\d+\s*[-–—]\s*\d+.*)$/i;

  const entries = lines
    .map(raw => ({ raw, trimmed: raw.trim() }))
    .filter(item => item.trimmed.length > 0);

  const getEntryExplicitStartNum = (entry) => {
    if (!entry) return null;
    if (entry.raw.includes('\t')) {
      const first = entry.raw.split('\t').map(c => c.trim()).find(Boolean) || '';
      const tm = first.match(/^(?:(?:q(?:uestion)?|câu)\s*)?(\d+)(?:\s*[-–—&]\s*\d+)?[.):]?$/i);
      if (tm) return Number(tm[1]);
    }
    const parsed = parseExplicitNumberedToken(entry.trimmed);
    if (parsed) return parsed.kind === 'range' ? parsed.startNum : parsed.num;
    return null;
  };

  let startIdx = 0;
  if (!isBareSequentialMode && entries.length > 1) {
    const firstExpIdx = entries.findIndex(e => getEntryExplicitStartNum(e) !== null);
    if (firstExpIdx > 0) {
      const firstExpNum = getEntryExplicitStartNum(entries[firstExpIdx]);
      if (firstExpNum === 1) {
        // Leading title/header lines appearing before explicit "1. ..." (e.g. "Job Application Form")
        startIdx = firstExpIdx;
      } else if (firstExpNum >= 2 && firstExpNum <= 20) {
        // Guard against 1 leading title line + (K-1) unnumbered lines before explicit "K." (e.g. title + 10 bare lines before "11.A")
        const leadingBare = entries
          .slice(0, firstExpIdx)
          .filter(
            e =>
              !isHeaderCellOrLine(e.trimmed) &&
              !ANSWER_KEY_SECTION_SUBHEADER_REGEX.test(e.trimmed) &&
              !ANSWER_KEY_TYPE_NOTE_REGEX.test(e.trimmed)
          );
        const firstLead = leadingBare[0]?.trimmed || '';
        const looksLikeLeadingTitle =
          firstLead.length >= 4 &&
          !/^[A-I](?:\s*[,/&]\s*[A-I])*$/i.test(firstLead) &&
          !/^[\d.,:/$£€%\-\s]+$/.test(firstLead) &&
          (/\s/.test(firstLead) || /^[A-Z][a-z]+/.test(firstLead));
        if (leadingBare.length === firstExpNum && looksLikeLeadingTitle) {
          startIdx = entries.indexOf(leadingBare[0]) + 1;
        }
      }
    }
  }

  let sequentialCursor = 1;
  let prevWasCompactDot = false;

  for (let idx = startIdx; idx < entries.length; idx += 1) {
    const { raw, trimmed } = entries[idx];

    // 1. Tab-separated rows (Excel / Google Sheets / Word table, 2-col or multi-col like "1\tMISSING\t21\tA")
    if (raw.includes('\t')) {
      const cells = raw.split('\t').map(c => c.trim());
      while (cells.length > 0 && !cells[0]) cells.shift();
      if (cells.length > 0 && isTabTableHeaderRow(cells)) {
        continue;
      }

      // Check multi-pair or multi-numbered cells across the row (e.g. ["1", "MISSING", "21", "A"] or ["1. MISSING", "21. A"])
      let handledTabRow = false;
      if (cells.length >= 2) {
        let colIdx = 0;
        let pairHits = 0;
        while (colIdx < cells.length) {
          const cell = cells[colIdx];
          if (!cell) {
            colIdx += 1;
            continue;
          }
          const inlineParsed = parseExplicitNumberedToken(cell);
          if (inlineParsed) {
            if (inlineParsed.kind === 'range') {
              map.set(inlineParsed.startNum, inlineParsed.ans);
              const parts = inlineParsed.ans.split(/\s*(?:,|;|\/|&|\band\b)\s*/i).filter(Boolean);
              if (parts.length === inlineParsed.endNum - inlineParsed.startNum + 1) {
                for (let n = inlineParsed.startNum; n <= inlineParsed.endNum; n += 1) {
                  map.set(n, parts[n - inlineParsed.startNum]);
                }
              }
              sequentialCursor = inlineParsed.endNum + 1;
            } else {
              map.set(inlineParsed.num, inlineParsed.ans);
              sequentialCursor = inlineParsed.num + 1;
            }
            pairHits += 1;
            colIdx += 1;
            continue;
          }

          const rangeCell = cell.match(/^(?:q(?:uestion)?\s*|câu\s*)?(\d+)\s*[-–—&]\s*(\d+)$/i);
          if (rangeCell && colIdx + 1 < cells.length) {
            const nextVal = cleanParsedAnswerValue(cells[colIdx + 1]);
            const startNum = Number(rangeCell[1]);
            const endNum = Number(rangeCell[2]);
            if (startNum > 0 && endNum >= startNum && nextVal) {
              map.set(startNum, nextVal);
              const parts = nextVal.split(/\s*(?:,|;|\/|&|\band\b|\s+)\s*/i).filter(Boolean);
              if (parts.length === endNum - startNum + 1) {
                for (let n = startNum; n <= endNum; n += 1) {
                  map.set(n, parts[n - startNum]);
                }
              }
              sequentialCursor = endNum + 1;
              pairHits += 1;
              colIdx += 2;
              continue;
            }
          }

          const singleCell = cell.match(/^(?:q(?:uestion)?\s*|câu\s*)?(\d+)[.):]?$/i);
          if (singleCell && colIdx + 1 < cells.length) {
            const nextVal = cleanParsedAnswerValue(cells[colIdx + 1]);
            const num = Number(singleCell[1]);
            if (num > 0 && nextVal) {
              map.set(num, nextVal);
              sequentialCursor = num + 1;
              pairHits += 1;
              colIdx += 2;
              // Skip trailing type-note column in 3-col single-question tables ("1\tTHREE HOURS\tDẠNG FILL")
              if (colIdx < cells.length && ANSWER_KEY_TYPE_NOTE_REGEX.test(cells[colIdx])) {
                colIdx += 1;
              }
              continue;
            }
          }
          colIdx += 1;
        }
        if (pairHits > 0) handledTabRow = true;
      }
      if (handledTabRow) {
        prevWasCompactDot = false;
        continue;
      }
    }

    if (isHeaderCellOrLine(trimmed)) {
      continue;
    }

    // In bare sequential mode (e.g. 40 plain lines like "MISSING ... 04:45 ... 30 ... PEAKED"),
    // NEVER treat "04:45" or "15 minutes" as question numbers — assign 1..N in strict line order!
    if (isBareSequentialMode) {
      const bareAns = cleanParsedAnswerValue(trimmed);
      if (bareAns && !ANSWER_KEY_TYPE_NOTE_REGEX.test(bareAns)) {
        map.set(sequentialCursor, bareAns);
        sequentialCursor += 1;
      }
      continue;
    }

    if (ANSWER_KEY_SECTION_SUBHEADER_REGEX.test(trimmed)) {
      continue;
    }

    // 2 & 3. Explicit numbered or range lines ("1. Hills", "11-12: B, D", "Q1: park", "11.A", "15.RIVER")
    const explicitParsed = parseExplicitNumberedToken(trimmed);
    if (explicitParsed) {
      if (explicitParsed.kind === 'range') {
        map.set(explicitParsed.startNum, explicitParsed.ans);
        const parts = explicitParsed.ans.split(/\s*(?:,|;|\/|&|\band\b)\s*/i).filter(Boolean);
        if (parts.length === explicitParsed.endNum - explicitParsed.startNum + 1) {
          for (let n = explicitParsed.startNum; n <= explicitParsed.endNum; n += 1) {
            map.set(n, parts[n - explicitParsed.startNum]);
          }
        }
        sequentialCursor = explicitParsed.endNum + 1;
        prevWasCompactDot = false;
      } else {
        map.set(explicitParsed.num, explicitParsed.ans);
        sequentialCursor = explicitParsed.num + 1;
        prevWasCompactDot = /^\d+\.\S/.test(trimmed);
      }
      continue;
    }

    // 3b. Contextual compact digit-led answer without space after '.' (e.g. "16.1422" between "15.RIVER" and "17.TOP")
    const compactDigitDot = trimmed.match(/^(\d{1,3})\.(\d.*)$/);
    if (compactDigitDot) {
      const candNum = Number(compactDigitDot[1]);
      const candAns = cleanParsedAnswerValue(compactDigitDot[2]);
      if (candNum >= 1 && candNum <= 200 && candNum === sequentialCursor && candAns) {
        const nextEntry = entries[idx + 1];
        let nextNum = getEntryExplicitStartNum(nextEntry);
        if (nextNum === null && nextEntry) {
          const nextCompact = nextEntry.trimmed.match(/^(\d{1,3})\.(\d.*)$/);
          if (nextCompact) nextNum = Number(nextCompact[1]);
        }
        if (nextNum === candNum + 1 || prevWasCompactDot) {
          map.set(candNum, candAns);
          sequentialCursor = candNum + 1;
          prevWasCompactDot = true;
          continue;
        }
      }
    }

    // 4. Space-separated numbered line: "1 THREE HOURS" or "11 B" (skip times/decimals & number+unit phrases like "15 minutes")
    if (!TIME_OR_DECIMAL_VALUE_REGEX.test(trimmed)) {
      const spaceMatch = trimmed.match(/^(\d+)\s+(.+)$/);
      if (spaceMatch) {
        const num = Number(spaceMatch[1]);
        const rhs = spaceMatch[2].trim();
        if (num > 0 && num <= 100 && !UNIT_AFTER_NUMBER_REGEX.test(rhs)) {
          const ans = cleanParsedAnswerValue(rhs);
          if (ans) {
            map.set(num, ans);
            sequentialCursor = num + 1;
            prevWasCompactDot = false;
            continue;
          }
        }
      }
    }

    // 5. Bare line fallback -> assign sequentially
    const bareAns = cleanParsedAnswerValue(trimmed);
    if (bareAns && !ANSWER_KEY_TYPE_NOTE_REGEX.test(bareAns)) {
      map.set(sequentialCursor, bareAns);
      sequentialCursor += 1;
      prevWasCompactDot = false;
    }
  }

  return map;
}

const TFNG_SHORTHAND_MAP = {
  T: 'TRUE',
  F: 'FALSE',
  NG: 'NOT GIVEN',
  'N/G': 'NOT GIVEN',
  NOTGIVEN: 'NOT GIVEN',
  Y: 'YES',
  N: 'NO'
};

function resolveOptionAnswerForQuestion(part, q) {
  const cleanPart = String(part || '').trim();
  if (!cleanPart) return '';
  const options = Array.isArray(q?.options) ? q.options : [];
  if (options.length === 0) return cleanPart;

  const upperPart = cleanPart.toUpperCase();
  const expanded = q?.type === 'tfng' ? (TFNG_SHORTHAND_MAP[upperPart] || cleanPart) : cleanPart;

  const canonical = matchChoiceOption(expanded, options) || matchChoiceOption(cleanPart, options);
  if (canonical) return canonical;

  return (
    options.find(opt => {
      const optUp = String(opt || '').trim().toUpperCase();
      return (
        optUp === expanded.toUpperCase() ||
        optUp === upperPart ||
        optUp.startsWith(`${upperPart}.`) ||
        optUp.startsWith(`${upperPart})`) ||
        optUp.startsWith(`${upperPart} `)
      );
    }) || (q?.type === 'tfng' ? expanded : cleanPart)
  );
}

function getQuestionStartAndEndForKeyMatch(q, fallbackNum, nextQuestion) {
  const explicitNum = Number(q?.questionNumber);
  const numMatch = String(q?.question || '').trim().match(/^(?:câu\s*)?(\d+)(?:\s*[-–—]\s*(\d+))?(?:[.):\s]|$)/i);
  const numKey = Number.isFinite(explicitNum) && explicitNum > 0
    ? explicitNum
    : typeof q?.blankNum === 'number' && q.blankNum > 0
    ? q.blankNum
    : numMatch
    ? Number(numMatch[1])
    : fallbackNum;

  if (q?.type !== 'mcq') {
    return { numKey, endKey: numKey };
  }

  const nextStart = Number(nextQuestion?.questionNumber || nextQuestion?.blankNum) || 0;
  const explicitEnd = Number(q?.questionEndNumber);
  const reqSel = Math.max(1, Number(q?.requiredSelections) || 1);

  if (Number.isFinite(explicitEnd) && explicitEnd > numKey && explicitEnd - numKey <= 4) {
    if (!(nextStart > numKey && explicitEnd >= nextStart)) {
      return { numKey, endKey: explicitEnd };
    }
  }
  if (numMatch?.[2] && Number(numMatch[2]) > numKey && Number(numMatch[2]) - numKey <= 4) {
    const promptEnd = Number(numMatch[2]);
    if (!(nextStart > numKey && promptEnd >= nextStart)) {
      return { numKey, endKey: promptEnd };
    }
  }
  if (reqSel > 1 && reqSel <= 5 && !(nextStart === numKey + 1)) {
    return { numKey, endKey: numKey + reqSel - 1 };
  }
  return { numKey, endKey: numKey };
}

export function applyAnswerKeyTextToQuestions(
  rawKeyText = '',
  existingQuestions = [],
  scopeField,
  scopeIdx,
  { allScopes = false } = {}
) {
  const keyMap = parseAnswerKeyText(rawKeyText);
  if (keyMap.size === 0) {
    return { updated: existingQuestions, matchedCount: 0, matchedSlots: 0, totalSlots: 0 };
  }

  const hasScoped = existingQuestions.some(q => typeof q?.[scopeField] === 'number');

  // Inspect active scope numbers & slot count
  const activeScopeNums = [];
  let totalAllSlots = 0;
  let allSlotCursor = 1;
  existingQuestions.forEach((q, idx) => {
    const nextQ = existingQuestions[idx + 1];
    const { numKey, endKey } = getQuestionStartAndEndForKeyMatch(q, allSlotCursor, nextQ);
    const span = Math.max(1, endKey - numKey + 1);
    totalAllSlots += span;
    allSlotCursor = Math.max(allSlotCursor + span, endKey + 1);

    if (!hasScoped || typeof q?.[scopeField] !== 'number' || q[scopeField] === scopeIdx) {
      for (let n = numKey; n <= endKey; n += 1) {
        activeScopeNums.push(n);
      }
    }
  });

  const activeScopeSet = new Set(activeScopeNums);
  const activeMinNum = activeScopeNums.length > 0 ? Math.min(...activeScopeNums) : 1;

  // Detect if pasted text is unnumbered bare lines (sequential 1..K) while viewing a later Part (e.g. Part 2 starting at 11)
  const rawLines = normalizeAnswerKeyNewlines(rawKeyText)
    .split('\n')
    .map(l => l.trim())
    .filter(l => Boolean(l) && !isHeaderCellOrLine(l));
  const looksExplicitlyNumbered = rawLines.some(line => Boolean(parseExplicitNumberedToken(line)));

  let effectiveKeyMap = keyMap;
  let applyAcrossAllScopes = Boolean(allScopes);

  if (!allScopes && hasScoped && activeScopeNums.length > 0) {
    if (!looksExplicitlyNumbered && keyMap.size <= activeScopeNums.length && activeMinNum > 1) {
      // Bare sequential paste for the active Part/Passage (e.g. 10 answers while on Part 2 Q11-20)
      const remapped = new Map();
      const orderedVals = Array.from(keyMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, v]) => v);
      orderedVals.forEach((val, idx) => {
        if (idx < activeScopeNums.length) {
          remapped.set(activeScopeNums[idx], val);
        }
      });
      effectiveKeyMap = remapped;
      applyAcrossAllScopes = false;
    } else {
      const keyNumsOutsideActiveScope = Array.from(keyMap.keys()).some(k => !activeScopeSet.has(k));
      applyAcrossAllScopes = keyNumsOutsideActiveScope;
    }
  }

  let matchedCount = 0;
  let matchedSlots = 0;
  let slotCursor = 1;

  const updated = existingQuestions.map((q, globalIdx) => {
    const inScope =
      applyAcrossAllScopes ||
      !hasScoped ||
      typeof q?.[scopeField] !== 'number' ||
      q[scopeField] === scopeIdx;
    if (!inScope) return q;

    const nextQ = existingQuestions[globalIdx + 1];
    const { numKey, endKey } = getQuestionStartAndEndForKeyMatch(q, slotCursor, nextQ);
    const span = Math.max(1, endKey - numKey + 1);
    slotCursor = Math.max(slotCursor + span, endKey + 1);

    let rawAns = '';
    let slotsHit = 0;
    if (endKey > numKey) {
      const rangeValues = [];
      for (let n = numKey; n <= endKey; n += 1) {
        if (effectiveKeyMap.has(n)) {
          rangeValues.push(effectiveKeyMap.get(n));
          slotsHit += 1;
        }
      }
      if (rangeValues.length > 0) {
        rawAns = rangeValues.join(', ');
      }
    } else if (effectiveKeyMap.has(numKey)) {
      rawAns = effectiveKeyMap.get(numKey);
      slotsHit = 1;
    }

    if (!rawAns) return q;
    matchedCount += 1;
    matchedSlots += slotsHit;

    const options = Array.isArray(q?.options) ? q.options : [];
    if (options.length > 0) {
      const isMcq = q.type === 'mcq';
      const isMultiRangeOrMultiSelect =
        isMcq && (endKey > numKey || Math.max(1, Number(q.requiredSelections) || 1) > 1);
      const directMatch = resolveOptionAnswerForQuestion(rawAns, q);
      const rawParts =
        isMcq && (!directMatch || isMultiRangeOrMultiSelect)
          ? rawAns.split(/\s*(?:,|;|\/|&|\band\b)\s*/i).map(p => p.trim()).filter(Boolean)
          : [rawAns];
      const matchedAnswers = Array.from(
        new Set(
          (directMatch && !isMultiRangeOrMultiSelect
            ? [directMatch]
            : rawParts.map(part => resolveOptionAnswerForQuestion(part, q))
          ).filter(Boolean)
        )
      );
      if (isMcq) {
        const nextReq = isMultiRangeOrMultiSelect
          ? Math.max(1, Number(q.requiredSelections) || 1, endKey - numKey + 1, matchedAnswers.length)
          : 1;
        return {
          ...q,
          correctAnswers: nextReq > 1 ? matchedAnswers : matchedAnswers.slice(0, 1),
          correctAnswer: matchedAnswers[0] || '',
          requiredSelections: nextReq
        };
      }
      return {
        ...q,
        correctAnswer: matchedAnswers[0] || rawAns
      };
    }

    return { ...q, correctAnswer: rawAns };
  });

  return { updated, matchedCount, matchedSlots, totalSlots: totalAllSlots };
}
