/**
 * Pure multi-passage Reading splitter for bundled IELTS Reading Word (.docx) & PDF files
 * (e.g. SUPERHOMEWORK_11.docx R1..R16, "Reading Passage 1..14: Title", typo-ridden preambles,
 * repeated/post-body preambles, and title-only / no-preamble bundles).
 */

function normSpace(raw = '') {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasFillBlank(raw = '') {
  const s = normSpace(raw);
  return (
    /_{3,}/.test(s) ||
    /\.{4,}/.test(s) ||
    /…{2,}/.test(s) ||
    /\b\d{1,2}\s*[_.…]{2,}/.test(s) ||
    /[_.…]{2,}\s*\d{1,2}\b/.test(s) ||
    /\(\s*\d{1,2}\s*\)\s*[_.…]{2,}/.test(s)
  );
}

function isQuestionOrRubricLine(raw = '') {
  const s = normSpace(raw);
  if (!s || s.startsWith('|')) return false;
  return (
    /^Questions?\s+\d{1,2}\b/i.test(s) ||
    /^Q\s*\d{1,2}\s*[-–—]\s*\d{1,2}\b/i.test(s) ||
    /^(?:Do\s+the\s+following\s+statements|Complete\s+the\s+(?:summary|notes|table|flow-?chart|sentences?|diagram)|Choose\s+(?:the\s+correct|NO\s+MORE\s+THAN|ONE\s+WORD|TWO\s+WORDS|THREE\s+WORDS|TWO\s+letters)|Write\s+(?:the\s+correct|your\s+answers|NO\s+MORE\s+THAN|ONE\s+WORD|TRUE|YES)|Look\s+at\s+the\s+following|Match\s+each|Classify\s+the\s+following|Label\s+the\s+diagram|Which\s+(?:paragraph|section)\s+contains|Answer\s+the\s+questions|In\s+boxes\s+\d|NB\s+You\s+may\s+use)/i.test(s) ||
    /^(?:TRUE|FALSE|NOT\s+GIVEN|YES|NO)\b(?:\s*[-–—:if]|\s+$|$)/i.test(s) ||
    /^List\s+of\s+(?:Headings|People|Researchers|Experts|Findings|Dates|Events|Statements|Countries|Theories|Ideas|Options|Words|Factors|Features|Locations|Names|Periods)/i.test(s) ||
    /^(?:The\s+)?Reading\s+Passage(?:\s+\d+)?\s+has\s+(?:[a-z]+|\d+)\s+(?:sections?|paragraphs?)/i.test(s)
  );
}

function isOptionOrNumberedQuestionLine(raw = '', { allowLeadingArticleA = false } = {}) {
  const s = normSpace(raw);
  if (!s) return false;
  if (/^\d{1,2}\s*[.)]\s*\S/.test(s) && s.length < 260) return true;
  if (/^\d{1,2}\s+[A-Za-zÀ-ỹ][^\n]{3,240}$/.test(s)) return true;
  if (/^[A-J]\s*[.)]\s+\S/.test(s) && s.length < 220) return true;
  if (/^[B-J]\s+\S/.test(s) && s.length < 135) return true;
  if (!allowLeadingArticleA && /^A\s+\S/.test(s) && s.length < 135) return true;
  if (/^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)\s*[.)]\s+\S/i.test(s) && s.length < 220) return true;
  if (/^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)\s+[A-Z][^\n]{4,180}$/.test(s)) return true;
  if (/^[•\-–—*]\s+/.test(s)) return true;
  return false;
}

function isParagraphMarkerLine(raw = '') {
  const s = normSpace(raw);
  return /^[A-L]$/.test(s) || /^(?:Section|Paragraph)\s+[A-L]\b(?:\s*[:.\-–—].*)?$/i.test(s);
}

function isCleanNarrativeParagraph(raw = '') {
  const s = normSpace(raw);
  if (s.length < 165 || s.startsWith('|')) return false;
  if (hasFillBlank(s) || isQuestionOrRubricLine(s)) return false;
  if (/^\d{1,2}\s*[.)]\s*/.test(s) && s.length < 260) return false;
  if (/^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)\s*[.)]\s*/i.test(s) && s.length < 220) return false;
  return true;
}

function isSummaryDirectiveLine(raw = '') {
  const s = normSpace(raw);
  return (
    /^(?:Complete\s+the\s+(?:summary|notes|table|flow-?chart|diagram)|Choose\s+(?:NO\s+MORE\s+THAN|ONE\s+WORD|TWO\s+WORDS|THREE\s+WORDS)|Write\s+(?:NO\s+MORE\s+THAN|ONE\s+WORD|your\s+answers))/i.test(s) ||
    /^Questions?\s+\d{1,2}\s*[-–—]\s*\d{1,2}\s+Complete\s+the\s+summary/i.test(s)
  );
}

/**
 * Matches explicit Reading passage title headers at the start of a line:
 *  - "R1: What makes a musical expert?"
 *  - "R11 Mungo Lady and Mungo Man" (without colon)
 *  - "Reading Passage 1: The kākāpō" .. "Reading Passage 14: How Do We Find Our Way?"
 *  - "Reading Passage Charles Darwin"
 *  - "READING TEST 1: ...", "TEST 1: ...", "ĐỀ ĐỌC 1: ...", "BÀI ĐỌC 1: ...", "PASSAGE 1: ..."
 * Rejects mid-sentence references like "Reading Passage 1 below." or "Reading Passage 2 has six sections".
 */
export function matchReadingPassageHeader(rawLine = '') {
  const line = normSpace(rawLine);
  if (!line || line.length > 180) return null;

  // Reject table pipe lines and inline references / sentences about a passage
  if (line.startsWith('|')) return null;
  if (/^(?:based\s+on|in|from|see|refer\s+to|answers?\s+to|according\s+to)\s+/i.test(line)) {
    return null;
  }

  // Case 1: "R1: Title", "R11 Title", "R12 – Title", "R16 Hunting Perfume in Madagascar"
  const rCodeMatch = line.match(/^R(\d{1,2})(?:\s*([:.\-–—])\s*|\s+)([A-Za-zÀ-ỹ][^\n]{2,160})$/);
  if (rCodeMatch) {
    const num = Number(rCodeMatch[1]);
    const rest = rCodeMatch[3].trim();
    if (
      num >= 1 &&
      num <= 99 &&
      rest.length >= 3 &&
      !/^(?:below|above|only|answers?|key|true|false|yes|no)\b/i.test(rest)
    ) {
      return {
        num,
        title: line,
        rawLine: line,
        kind: 'r_code'
      };
    }
  }

  // Case 1b: "Reading Passage 1: The kākāpō" .. "Reading Passage 14: How Do We Find Our Way?"
  const rpTitledMatch = line.match(
    /^READING\s+PASSAGE\s+(\d{1,2})\s*[:.\-–—]\s*([A-Za-zÀ-ỹ"“'‘][^\n]{1,150})$/i
  );
  if (rpTitledMatch) {
    const num = Number(rpTitledMatch[1]);
    const tail = rpTitledMatch[2].trim();
    if (
      num >= 1 &&
      num <= 99 &&
      !/^(?:below|above|on\s+pages?\b|has\s+(?:[a-z]+|\d+)\s+(?:sections?|paragraphs?)|you\s+should\s+spend\b)/i.test(tail)
    ) {
      return {
        num,
        title: tail,
        rawLine: line,
        kind: 'rp_titled'
      };
    }
  }

  // Case 1c: "Reading Passage Charles Darwin" (no number, followed directly by proper title)
  const rpNamedMatch = line.match(/^READING\s+PASSAGE\s+([A-ZÀ-Ỹ][A-Za-zÀ-ỹ0-9'’\-:,? ]{2,120})$/i);
  if (rpNamedMatch && !/^READING\s+PASSAGE\s+\d/i.test(line)) {
    const tail = rpNamedMatch[1].trim();
    if (
      !/^(?:below|above|on\s+pages?\b|has\s+|contains\b|you\s+should\s+spend\b|questions?\b|in\s+boxes\b)/i.test(tail)
    ) {
      return {
        num: null,
        title: tail,
        rawLine: line,
        kind: 'rp_named'
      };
    }
  }

  // Case 2: "READING TEST 1", "TEST 2: ...", "ĐỀ ĐỌC 1", "BÀI ĐỌC 3", "PASSAGE 1: Title"
  const testMatch = line.match(
    /^(?:(READING\s+TEST|TEST|ĐỀ\s*ĐỌC|BÀI\s*ĐỌC)\s+(\d{1,2})|(PASSAGE)\s+(\d{1,2}))(?:\s*[:.\-–—]\s*(.*)|\s*$)/i
  );
  if (testMatch) {
    const num = Number(testMatch[2] || testMatch[4]);
    const tail = String(testMatch[5] || '').trim();
    if (num >= 1 && num <= 99) {
      if (tail && /\b(?:below|above|has\s+(?:six|seven|eight|nine|ten|\d+)\s+(?:sections?|paragraphs?))\b/i.test(tail)) {
        return null;
      }
      return {
        num,
        title: tail ? `Passage ${num}: ${tail}` : line,
        rawLine: line,
        kind: 'test_header'
      };
    }
  }

  return null;
}

/**
 * Matches IELTS Reading passage preamble lines that appear immediately BEFORE a passage
 * or BEFORE pre-passage questions (tolerates OCR typos such as "about minutes" or "20 mines").
 */
export function matchReadingPreambleLine(rawLine = '') {
  const line = normSpace(rawLine);
  if (!line || line.length > 260) return false;
  if (line.startsWith('|')) return false;

  if (/^READING\s+PASSAGE(?:\s+\d{1,2})?(?:\s+You\s+should\s+spend\b.*)?$/i.test(line)) {
    return true;
  }

  if (/^You\s+should\s+spend\s+about\s+(?:\d+\s+)?(?:minutes?|mins?|mines?)\s+on\s+Questions?\s+\d+/i.test(line)) {
    return true;
  }

  return false;
}

function isCandidateTitleLine(raw = '') {
  const s = normSpace(raw);
  if (!s || s.length < 3 || s.length > 130) return false;
  if (s.startsWith('|') || hasFillBlank(s) || isQuestionOrRubricLine(s) || isParagraphMarkerLine(s)) {
    return false;
  }
  if (isOptionOrNumberedQuestionLine(s, { allowLeadingArticleA: true })) return false;
  if (/^(?:section|part|paragraph|page|box|figure|diagram|table)\s+\w+$/i.test(s)) return false;
  if (/^List\s+of\b/i.test(s)) return false;
  if (/\.$/.test(s) && s.split(/\s+/).length >= 9) return false;
  if (!/[A-Za-zÀ-ỹ]/.test(s)) return false;
  return true;
}

function isStructuralNewPassageStart(flat, idx) {
  const item = flat[idx];
  if (!item || item.kind !== 'line') return false;
  const line = normSpace(item.text);
  if (!isCandidateTitleLine(line)) return false;

  // Reject single-word lowercase fragment ending with period (e.g. "survived.")
  if (/^[a-z][a-z-]+\.$/.test(line)) return false;

  // If candidate starts with "A ", reject if immediately followed by MCQ option "B ..."
  if (/^A\s+/.test(line)) {
    for (let k = idx + 1; k < Math.min(flat.length, idx + 3); k += 1) {
      const nt = flat[k]?.kind === 'line' ? normSpace(flat[k].text) : '';
      if (!nt) continue;
      if (/^B(?:\s*[.)]|\s+\S)/.test(nt) && nt.length < 135) return false;
      break;
    }
  }

  // Reject if immediately preceded by a summary directive (e.g. "Complete the summary below" -> "The iron bridge")
  for (let back = idx - 1; back >= Math.max(0, idx - 2); back -= 1) {
    const prev = flat[back];
    if (!prev || prev.kind !== 'line') break;
    const pt = normSpace(prev.text);
    if (!pt) continue;
    if (isSummaryDirectiveLine(pt)) return false;
    break;
  }

  let cleanProseCount = 0;
  let cleanProseChars = 0;
  let shortSkipCount = 0;

  for (let k = idx + 1; k < Math.min(flat.length, idx + 12); k += 1) {
    const nxt = flat[k];
    if (!nxt) continue;
    if (nxt.kind === 'image') continue;
    if (nxt.kind === 'table') {
      if (cleanProseCount === 0) return false;
      break;
    }
    const t = normSpace(nxt.text);
    if (!t) continue;

    if (matchReadingPassageHeader(t) || matchReadingPreambleLine(t)) break;
    if (hasFillBlank(t)) {
      if (cleanProseCount < 2) return false;
      break;
    }
    if (isQuestionOrRubricLine(t)) {
      if (cleanProseCount === 0) return false;
      break;
    }
    if (isCleanNarrativeParagraph(t)) {
      cleanProseCount += 1;
      cleanProseChars += t.length;
      if (cleanProseCount >= 2 && cleanProseChars >= 550) return true;
      if (cleanProseCount >= 1 && cleanProseChars >= 900) return true;
      continue;
    }
    if (isParagraphMarkerLine(t)) continue;
    if (t.length <= 220 && !isOptionOrNumberedQuestionLine(t, { allowLeadingArticleA: true })) {
      shortSkipCount += 1;
      if (shortSkipCount > 2 && cleanProseCount === 0) return false;
      continue;
    }
    break;
  }

  return cleanProseCount >= 2 && cleanProseChars >= 500;
}

function inferPassageTitleFromLines(lines = []) {
  for (let i = 0; i < Math.min(lines.length, 60); i += 1) {
    const s = normSpace(lines[i]);
    if (!s || matchReadingPreambleLine(s) || !isCandidateTitleLine(s)) continue;
    let subs = 0;
    for (let j = i + 1; j < Math.min(lines.length, i + 6); j += 1) {
      const nt = normSpace(lines[j]);
      if (!nt || isParagraphMarkerLine(nt)) continue;
      if (isCleanNarrativeParagraph(nt)) return s;
      if (
        nt.length <= 220 &&
        !isQuestionOrRubricLine(nt) &&
        !hasFillBlank(nt) &&
        !isOptionOrNumberedQuestionLine(nt, { allowLeadingArticleA: true }) &&
        subs < 2
      ) {
        subs += 1;
        continue;
      }
      break;
    }
  }
  return '';
}

function hasExplicitHeaderSoon(flat, fromIdx) {
  const limit = Math.min(flat.length, fromIdx + 18);
  for (let k = fromIdx + 1; k < limit; k += 1) {
    const nxt = flat[k];
    if (!nxt || nxt.kind !== 'line') continue;
    const t = normSpace(nxt.text);
    if (!t) continue;
    if (matchReadingPassageHeader(t)) return true;
    if (matchReadingPreambleLine(t)) continue;
  }
  return false;
}

function createEmptySegment(fileName = '', index = 0) {
  return {
    title: '',
    headerNum: null,
    lines: [],
    images: [],
    pageSet: new Set(),
    startedByPreamble: false,
    hasExplicitHeader: false,
    passageBodyChars: 0,
    seenQuestionsAfterBody: false,
    index,
    fileName
  };
}

function finalizeSegmentText(lines = []) {
  return lines
    .map(l => String(l ?? ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function flushSegmentInto(segments, seg) {
  if (!seg) return;
  const rawText = finalizeSegmentText(seg.lines);
  if (rawText.length < 80 && seg.images.length === 0) return;
  if (!seg.title) {
    seg.title = inferPassageTitleFromLines(seg.lines);
  }
  segments.push(seg);
}

function splitFlatReadingItems(flat = [], fileName = '') {
  const cleanName = String(fileName || '').trim();
  const segments = [];
  let cur = null;
  let lastNonEmptyLine = '';

  for (let i = 0; i < flat.length; i += 1) {
    const item = flat[i];
    if (!item) continue;

    if (item.kind === 'image') {
      const b = item.block;
      if (!b?.dataUrl) continue;
      if (!cur) cur = createEmptySegment(cleanName, segments.length);
      cur.images.push({
        name: b.name || `image-${cur.images.length + 1}.png`,
        dataUrl: b.dataUrl,
        label: b.name || 'Embedded Diagram',
        nearText: b.nearText || lastNonEmptyLine || ''
      });
      if (item.pageNumber !== null) cur.pageSet.add(item.pageNumber);
      continue;
    }

    if (item.kind === 'table') {
      const tableText = String(item.text || '').trim();
      if (!tableText) continue;
      if (!cur) cur = createEmptySegment(cleanName, segments.length);
      cur.lines.push(tableText);
      if (cur.passageBodyChars >= 650) cur.seenQuestionsAfterBody = true;
      if (item.pageNumber !== null) cur.pageSet.add(item.pageNumber);
      lastNonEmptyLine = tableText.slice(0, 120);
      continue;
    }

    const line = String(item.text ?? '').replace(/\r/g, '').trim();
    if (!line) {
      if (cur && cur.lines.length > 0) cur.lines.push('');
      continue;
    }

    const isPreamble = matchReadingPreambleLine(line);
    const header = isPreamble ? null : matchReadingPassageHeader(line);

    if (header) {
      const canAttachToPreamble =
        Boolean(cur) &&
        cur.startedByPreamble &&
        !cur.hasExplicitHeader &&
        cur.passageBodyChars < 500;

      if (!cur) {
        cur = createEmptySegment(cleanName, segments.length);
      } else if (!canAttachToPreamble && (cur.lines.length > 0 || cur.images.length > 0)) {
        flushSegmentInto(segments, cur);
        cur = createEmptySegment(cleanName, segments.length);
      }
      cur.title = header.title;
      cur.headerNum = header.num;
      cur.hasExplicitHeader = true;
      cur.lines.push(line);
      if (item.pageNumber !== null) cur.pageSet.add(item.pageNumber);
      lastNonEmptyLine = line;
      continue;
    }

    if (isPreamble) {
      if (!cur) {
        cur = createEmptySegment(cleanName, segments.length);
        cur.startedByPreamble = true;
        cur.lines.push(line);
      } else if (cur.seenQuestionsAfterBody) {
        flushSegmentInto(segments, cur);
        cur = createEmptySegment(cleanName, segments.length);
        cur.startedByPreamble = true;
        cur.lines.push(line);
      } else if (cur.passageBodyChars < 200) {
        // Keep repeated preambles together before the passage body (e.g. "Father of Modern Management")
        cur.startedByPreamble = true;
        cur.lines.push(line);
      } else if (hasExplicitHeaderSoon(flat, i)) {
        // Handle explicit-header bundles where passages omit questions (e.g. R3 -> preamble -> R4)
        flushSegmentInto(segments, cur);
        cur = createEmptySegment(cleanName, segments.length);
        cur.startedByPreamble = true;
        cur.lines.push(line);
      } else {
        // Keep post-body preamble attached to its own passage & questions (e.g. "Saving the Bittern")
        cur.lines.push(line);
      }
      if (item.pageNumber !== null) cur.pageSet.add(item.pageNumber);
      lastNonEmptyLine = line;
      continue;
    }

    if (cur && cur.seenQuestionsAfterBody && isStructuralNewPassageStart(flat, i)) {
      flushSegmentInto(segments, cur);
      cur = createEmptySegment(cleanName, segments.length);
      cur.title = normSpace(line);
      cur.lines.push(line);
      if (item.pageNumber !== null) cur.pageSet.add(item.pageNumber);
      lastNonEmptyLine = line;
      continue;
    }

    if (!cur) cur = createEmptySegment(cleanName, segments.length);
    cur.lines.push(line);
    if (isCleanNarrativeParagraph(line)) {
      cur.passageBodyChars += line.length;
    }
    if (cur.passageBodyChars >= 650) {
      if (isQuestionOrRubricLine(line) || hasFillBlank(line) || isOptionOrNumberedQuestionLine(line)) {
        cur.seenQuestionsAfterBody = true;
      }
    }
    if (item.pageNumber !== null) cur.pageSet.add(item.pageNumber);
    lastNonEmptyLine = line;
  }

  flushSegmentInto(segments, cur);
  return segments;
}

/**
 * Splits ordered Word (.docx) blocks from extractOrderedDocxBlocks() into standalone Reading passages.
 * Preserves embedded diagram/illustration images attached to the exact passage where they appear.
 */
export function splitMultiPassageReadingDocxBlocks(blocks = [], fileName = '') {
  const safeBlocks = Array.isArray(blocks) ? blocks : [];
  const cleanName = String(fileName || '').trim();
  const flat = [];

  for (const block of safeBlocks) {
    if (!block) continue;
    if (block.type === 'image') {
      if (!block.dataUrl) continue;
      flat.push({ kind: 'image', pageNumber: null, block });
      continue;
    }

    const blockText = String(block.text || '');
    if (!blockText.trim()) continue;

    if (block.type === 'table') {
      flat.push({ kind: 'table', text: blockText.trim(), pageNumber: null });
      continue;
    }

    const subLines = blockText.split(/\r?\n/);
    for (const sub of subLines) {
      flat.push({ kind: 'line', text: sub, pageNumber: null });
    }
  }

  const segments = splitFlatReadingItems(flat, cleanName);

  if (segments.length === 0) {
    const fallbackLines = safeBlocks
      .filter(b => b && b.type !== 'image' && String(b.text || '').trim())
      .map(b => String(b.text || '').trim());
    const fallbackImages = safeBlocks
      .filter(b => b && b.type === 'image' && b.dataUrl)
      .map((b, i) => ({
        name: b.name || `image-${i + 1}.png`,
        dataUrl: b.dataUrl,
        label: b.name || 'Embedded Diagram',
        nearText: b.nearText || ''
      }));
    const rawText = finalizeSegmentText(fallbackLines);
    if (!rawText && fallbackImages.length === 0) return [];
    const fallbackTitle = cleanName.replace(/\.docx$/i, '').trim() || 'Reading Passage 1';
    return [
      {
        index: 0,
        title: fallbackTitle,
        headerNum: null,
        rawText,
        images: fallbackImages
      }
    ];
  }

  return segments.map((seg, idx) => ({
    index: idx,
    title:
      seg.title ||
      (cleanName ? `${cleanName.replace(/\.docx$/i, '').trim()} - Passage ${idx + 1}` : `Reading Passage ${idx + 1}`),
    headerNum: seg.headerNum,
    rawText: finalizeSegmentText(seg.lines),
    images: seg.images
  }));
}

/**
 * Splits extracted PDF page texts (1 string per page, 1-indexed) line-by-line into standalone Reading passages.
 * Handles explicit headers, typo preambles, pre-passage headings, post-body preambles, mid-page title-only starts,
 * and ignores blank trailing pages.
 */
export function splitMultiPassageReadingPdfPages(pageTexts = [], fileName = '') {
  const pages = Array.isArray(pageTexts) ? pageTexts : [];
  const cleanName = String(fileName || '').trim();
  const flat = [];

  for (let pIdx = 0; pIdx < pages.length; pIdx += 1) {
    const pageNumber = pIdx + 1;
    const rawPage = String(pages[pIdx] || '');
    if (!rawPage.trim()) continue;
    const lines = rawPage.split(/\r?\n/);
    for (const line of lines) {
      flat.push({ kind: 'line', text: line, pageNumber });
    }
  }

  const segments = splitFlatReadingItems(flat, cleanName);

  if (segments.length === 0) {
    const nonEmptyPageNums = [];
    const allLines = [];
    pages.forEach((txt, idx) => {
      const clean = String(txt || '').trim();
      if (!clean) return;
      nonEmptyPageNums.push(idx + 1);
      allLines.push(clean);
    });
    if (allLines.length === 0) return [];
    const fallbackTitle = cleanName.replace(/\.pdf$/i, '').trim() || 'Reading Passage 1';
    return [
      {
        index: 0,
        title: fallbackTitle,
        headerNum: null,
        startPage: nonEmptyPageNums[0],
        endPage: nonEmptyPageNums[nonEmptyPageNums.length - 1],
        pageNumbers: nonEmptyPageNums,
        rawText: allLines.join('\n\n')
      }
    ];
  }

  return segments.map((seg, idx) => {
    const pageNumbers = [...seg.pageSet].sort((a, b) => a - b);
    return {
      index: idx,
      title:
        seg.title ||
        (cleanName ? `${cleanName.replace(/\.pdf$/i, '').trim()} - Passage ${idx + 1}` : `Reading Passage ${idx + 1}`),
      headerNum: seg.headerNum,
      startPage: pageNumbers[0] || 1,
      endPage: pageNumbers[pageNumbers.length - 1] || pageNumbers[0] || 1,
      pageNumbers,
      rawText: finalizeSegmentText(seg.lines)
    };
  });
}
