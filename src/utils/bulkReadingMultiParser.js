/**
 * Pure multi-passage Reading splitter for bundled IELTS Reading Word (.docx) & PDF files
 * (e.g. "Bản_sao_của__SUPERHOMEWORK_11.docx" / 66-page PDF containing R1..R16).
 */

/**
 * Matches explicit Reading passage title headers at the start of a line:
 *  - "R1: What makes a musical expert?"
 *  - "R11 Mungo Lady and Mungo Man" (without colon)
 *  - "R12 The attraction of video games"
 *  - "READING TEST 1: ...", "TEST 1: ...", "ĐỀ ĐỌC 1: ...", "BÀI ĐỌC 1: ...", "PASSAGE 1: ..."
 * Rejects mid-sentence references like "Reading Passage 1 below." or "Reading Passage 2 has six sections".
 */
export function matchReadingPassageHeader(rawLine = '') {
  const line = String(rawLine || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!line || line.length > 180) return null;

  // Reject table pipe lines and inline references / sentences about a passage
  if (line.startsWith('|')) return null;
  if (/^(?:based\s+on|in|from|see|refer\s+to|answers?\s+to|according\s+to)\s+/i.test(line)) {
    return null;
  }

  // Case 1: "R1: Title", "R11 Title", "R12 – Title", "R16 Hunting Perfume in Madagascar"
  // Require 1 <= num <= 99 and either an explicit separator or whitespace followed by a title word (letter)
  const rCodeMatch = line.match(/^R(\d{1,2})(?:\s*([:.\-–—])\s*|\s+)([A-Za-zÀ-ỹ][^\n]{2,160})$/);
  if (rCodeMatch) {
    const num = Number(rCodeMatch[1]);
    const rest = rCodeMatch[3].trim();
    // Guard against stray tokens like "R10" followed only by short rubric words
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

  // Case 2: "READING TEST 1", "TEST 2: ...", "ĐỀ ĐỌC 1", "BÀI ĐỌC 3", "PASSAGE 1: Title"
  const testMatch = line.match(
    /^(?:(READING\s+TEST|TEST|ĐỀ\s*ĐỌC|BÀI\s*ĐỌC)\s+(\d{1,2})|(PASSAGE)\s+(\d{1,2}))(?:\s*[:.\-–—]\s*(.*)|\s*$)/i
  );
  if (testMatch) {
    const num = Number(testMatch[2] || testMatch[4]);
    const tail = String(testMatch[5] || '').trim();
    if (num >= 1 && num <= 99) {
      // Reject prose sentences referencing a passage ("Passage 1 below", "Passage 2 has six sections")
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
 * or BEFORE pre-passage questions (such as "Questions 14–19 List of Headings" in R12).
 */
export function matchReadingPreambleLine(rawLine = '') {
  const line = String(rawLine || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!line || line.length > 220) return false;
  if (line.startsWith('|')) return false;

  // Standalone "READING PASSAGE" / "READING PASSAGE 1..4" optionally followed by "You should spend..."
  if (/^READING\s+PASSAGE(?:\s+[1-4])?(?:\s+You\s+should\s+spend\b.*)?$/i.test(line)) {
    return true;
  }

  // "You should spend about 20 minutes on Questions 15-27..."
  if (/^You\s+should\s+spend\s+about\s+\d+\s+minutes\s+on\s+Questions?\s+\d+/i.test(line)) {
    return true;
  }

  return false;
}

function isSubstantiveLine(line = '') {
  return String(line || '').replace(/\s+/g, '').length > 0;
}

function hasSecondQuestionsBlockAfterPassageBody(seg) {
  // Used to guard Case A: if a preamble segment already accumulated a long passage body
  // (>= 800 chars) AND a Questions heading, then a later R<N> line belongs to a NEW passage.
  if (!seg) return false;
  const joinedLen = seg.nonPreambleChars || 0;
  return joinedLen >= 800 && seg.questionHeadingCount >= 2;
}

function createEmptySegment(fileName = '', index = 0) {
  return {
    title: '',
    headerNum: null,
    lines: [],
    images: [],
    pageSet: new Set(),
    hasSeenRHeader: false,
    startedByPreamble: false,
    preambleLineCount: 0,
    nonPreambleChars: 0,
    questionHeadingCount: 0,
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
  segments.push(seg);
}

function processLineIntoState(state, rawLine, pageNumber = null) {
  const line = String(rawLine ?? '').replace(/\r/g, '').trim();
  if (!line) {
    if (state.currentSeg && state.currentSeg.lines.length > 0) {
      state.currentSeg.lines.push('');
    }
    return;
  }

  const isPreamble = matchReadingPreambleLine(line);
  const header = isPreamble ? null : matchReadingPassageHeader(line);

  if (isPreamble) {
    const seg = state.currentSeg;
    const justStartedByPreamble =
      Boolean(seg) &&
      seg.startedByPreamble &&
      !seg.hasSeenRHeader &&
      seg.preambleLineCount <= 3 &&
      seg.nonPreambleChars < 120;

    if (!seg) {
      const next = createEmptySegment(state.fileName, state.segments.length);
      next.startedByPreamble = true;
      next.preambleLineCount = 1;
      next.lines.push(line);
      if (pageNumber !== null) next.pageSet.add(pageNumber);
      state.currentSeg = next;
    } else if (justStartedByPreamble) {
      seg.preambleLineCount += 1;
      seg.lines.push(line);
      if (pageNumber !== null) seg.pageSet.add(pageNumber);
    } else if (seg.lines.length >= 6 || seg.nonPreambleChars >= 200 || seg.hasSeenRHeader) {
      flushSegmentInto(state.segments, seg);
      const next = createEmptySegment(state.fileName, state.segments.length);
      next.startedByPreamble = true;
      next.preambleLineCount = 1;
      next.lines.push(line);
      if (pageNumber !== null) next.pageSet.add(pageNumber);
      state.currentSeg = next;
    } else {
      seg.startedByPreamble = true;
      seg.preambleLineCount += 1;
      seg.lines.push(line);
      if (pageNumber !== null) seg.pageSet.add(pageNumber);
    }
    state.lastNonEmptyLine = line;
    return;
  }

  if (header) {
    const seg = state.currentSeg;
    // Case A: Attach R<N> title to an active preamble-started segment (e.g. R4, R5, R6, R7, R10, R12, R13)
    const canAttachToPreamble =
      Boolean(seg) &&
      seg.startedByPreamble &&
      !seg.hasSeenRHeader &&
      !hasSecondQuestionsBlockAfterPassageBody(seg);

    if (!seg) {
      const next = createEmptySegment(state.fileName, state.segments.length);
      next.title = header.title;
      next.headerNum = header.num;
      next.hasSeenRHeader = true;
      next.lines.push(line);
      if (pageNumber !== null) next.pageSet.add(pageNumber);
      state.currentSeg = next;
    } else if (canAttachToPreamble) {
      seg.title = header.title;
      seg.headerNum = header.num;
      seg.hasSeenRHeader = true;
      seg.lines.push(line);
      if (pageNumber !== null) seg.pageSet.add(pageNumber);
    } else if (seg.lines.length > 0 || seg.images.length > 0) {
      // Case B: Direct new passage without preamble (e.g. R1, R2, R3, R8, R9, R11, R14, R15, R16)
      flushSegmentInto(state.segments, seg);
      const next = createEmptySegment(state.fileName, state.segments.length);
      next.title = header.title;
      next.headerNum = header.num;
      next.hasSeenRHeader = true;
      next.lines.push(line);
      if (pageNumber !== null) next.pageSet.add(pageNumber);
      state.currentSeg = next;
    } else {
      seg.title = header.title;
      seg.headerNum = header.num;
      seg.hasSeenRHeader = true;
      seg.lines.push(line);
      if (pageNumber !== null) seg.pageSet.add(pageNumber);
    }
    state.lastNonEmptyLine = line;
    return;
  }

  // Regular content line
  if (!state.currentSeg) {
    state.currentSeg = createEmptySegment(state.fileName, state.segments.length);
  }
  state.currentSeg.lines.push(line);
  if (isSubstantiveLine(line)) {
    state.currentSeg.nonPreambleChars += line.length;
    if (/^Questions?\s+\d{1,2}(?:\s*[-–—]\s*\d{1,2})?/i.test(line)) {
      state.currentSeg.questionHeadingCount += 1;
    }
  }
  if (pageNumber !== null) state.currentSeg.pageSet.add(pageNumber);
  state.lastNonEmptyLine = line;
}

/**
 * Splits ordered Word (.docx) blocks from extractOrderedDocxBlocks() into standalone Reading passages.
 * Preserves embedded diagram/illustration images attached to the exact passage where they appear.
 */
export function splitMultiPassageReadingDocxBlocks(blocks = [], fileName = '') {
  const safeBlocks = Array.isArray(blocks) ? blocks : [];
  const state = {
    segments: [],
    currentSeg: null,
    lastNonEmptyLine: '',
    fileName: String(fileName || '').trim()
  };

  for (const block of safeBlocks) {
    if (!block) continue;
    if (block.type === 'image') {
      if (!block.dataUrl) continue;
      if (!state.currentSeg) {
        state.currentSeg = createEmptySegment(state.fileName, state.segments.length);
      }
      state.currentSeg.images.push({
        name: block.name || `image-${state.currentSeg.images.length + 1}.png`,
        dataUrl: block.dataUrl,
        label: block.name || 'Embedded Diagram',
        nearText: block.nearText || state.lastNonEmptyLine || ''
      });
      continue;
    }

    const blockText = String(block.text || '');
    if (!blockText.trim()) continue;

    // Keep table blocks intact as a single line/unit so table rows never accidentally split passages
    if (block.type === 'table') {
      if (!state.currentSeg) {
        state.currentSeg = createEmptySegment(state.fileName, state.segments.length);
      }
      state.currentSeg.lines.push(blockText.trim());
      state.currentSeg.nonPreambleChars += blockText.trim().length;
      state.lastNonEmptyLine = blockText.trim().slice(0, 120);
      continue;
    }

    const subLines = blockText.split(/\r?\n/);
    for (const sub of subLines) {
      processLineIntoState(state, sub, null);
    }
  }

  flushSegmentInto(state.segments, state.currentSeg);

  if (state.segments.length === 0) {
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
    const fallbackTitle = state.fileName.replace(/\.docx$/i, '').trim() || 'Reading Passage 1';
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

  return state.segments.map((seg, idx) => ({
    index: idx,
    title:
      seg.title ||
      (state.fileName ? `${state.fileName.replace(/\.docx$/i, '').trim()} - Passage ${idx + 1}` : `Reading Passage ${idx + 1}`),
    headerNum: seg.headerNum,
    rawText: finalizeSegmentText(seg.lines),
    images: seg.images
  }));
}

/**
 * Splits extracted PDF page texts (1 string per page, 1-indexed) line-by-line into standalone Reading passages.
 * Handles mid-page passage starts (e.g. R11 starting halfway down page 41 below R10's Q40),
 * pre-passage headings staying inside the upcoming passage (e.g. R12 on page 46),
 * and ignores blank trailing pages (e.g. page 66).
 */
export function splitMultiPassageReadingPdfPages(pageTexts = [], fileName = '') {
  const pages = Array.isArray(pageTexts) ? pageTexts : [];
  const state = {
    segments: [],
    currentSeg: null,
    lastNonEmptyLine: '',
    fileName: String(fileName || '').trim()
  };

  for (let pIdx = 0; pIdx < pages.length; pIdx += 1) {
    const pageNumber = pIdx + 1;
    const rawPage = String(pages[pIdx] || '');
    if (!rawPage.trim()) continue;
    const lines = rawPage.split(/\r?\n/);
    for (const line of lines) {
      processLineIntoState(state, line, pageNumber);
    }
  }

  flushSegmentInto(state.segments, state.currentSeg);

  if (state.segments.length === 0) {
    const nonEmptyPageNums = [];
    const allLines = [];
    pages.forEach((txt, idx) => {
      const clean = String(txt || '').trim();
      if (!clean) return;
      nonEmptyPageNums.push(idx + 1);
      allLines.push(clean);
    });
    if (allLines.length === 0) return [];
    const fallbackTitle = state.fileName.replace(/\.pdf$/i, '').trim() || 'Reading Passage 1';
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

  return state.segments.map((seg, idx) => {
    const pageNumbers = [...seg.pageSet].sort((a, b) => a - b);
    return {
      index: idx,
      title:
        seg.title ||
        (state.fileName ? `${state.fileName.replace(/\.pdf$/i, '').trim()} - Passage ${idx + 1}` : `Reading Passage ${idx + 1}`),
      headerNum: seg.headerNum,
      startPage: pageNumbers[0] || 1,
      endPage: pageNumbers[pageNumbers.length - 1] || pageNumbers[0] || 1,
      pageNumbers,
      rawText: finalizeSegmentText(seg.lines)
    };
  });
}
