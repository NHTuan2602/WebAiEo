/**
 * Speaking Forecast Auto-Split & Topic Filter Engine (Part 1, Part 2, Part 3)
 * - Extracts rich lines (text + fontSize + isBold + vertical gap) from PDF via pdfjs-dist locally (0 API cost, handles 50+ pages instantly)
 * - Parses Groups -> Topics (Subfolders) -> Questions (including Part 2 Cue Cards with bullets)
 * - Merges filtered/selected topics into SpeakingForecastZone bank with duplicate protection
 */

let pdfJsModulePromise = null;

async function loadPdfJs() {
  if (!pdfJsModulePromise) {
    pdfJsModulePromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ]).then(([mod, workerMod]) => {
      if (mod?.GlobalWorkerOptions && workerMod?.default) {
        mod.GlobalWorkerOptions.workerSrc = workerMod.default;
      }
      return mod;
    });
  }
  return pdfJsModulePromise;
}

function cleanLineText(raw = '') {
  return String(raw || '')
    .replace(/\uFFFD/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts visual lines with fontSize, isBold, page, and gapBefore from a PDF File/ArrayBuffer.
 */
export async function extractSpeakingPdfRichLines(file) {
  const buf = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const pdfDoc = await loadingTask.promise;
  const allLines = [];

  for (let p = 1; p <= pdfDoc.numPages; p += 1) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const styles = content?.styles || {};
    const items = (content?.items || [])
      .map(it => {
        const str = String(it?.str || '');
        if (!str.trim()) return null;
        const tr = Array.isArray(it.transform) ? it.transform : [11, 0, 0, 11, 0, 0];
        const fontSize = Math.max(Math.abs(tr[0] || 0), Math.abs(tr[3] || 0), Number(it.height) || 11);
        const fontName = String(it.fontName || '');
        const styleFamily = String(styles?.[fontName]?.fontFamily || '');
        const isBold = /bold|black|heavy|semibold|demi|medi/i.test(`${fontName} ${styleFamily}`);
        return {
          str,
          x: Number(tr[4]) || 0,
          y: Number(tr[5]) || 0,
          w: Number(it.width) || 0,
          fontSize,
          isBold
        };
      })
      .filter(Boolean);

    // Group items onto visual lines by Y coordinate (top-down)
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const pageLines = [];
    for (const it of items) {
      let target = null;
      for (let i = pageLines.length - 1; i >= 0; i -= 1) {
        if (Math.abs(pageLines[i].y - it.y) <= Math.max(3, it.fontSize * 0.45)) {
          target = pageLines[i];
          break;
        }
      }
      if (!target) {
        target = { y: it.y, items: [it] };
        pageLines.push(target);
      } else {
        target.items.push(it);
      }
    }

    pageLines.sort((a, b) => b.y - a.y);
    let prevY = null;
    for (const pl of pageLines) {
      pl.items.sort((a, b) => a.x - b.x);
      let joined = '';
      let prevEnd = null;
      let totalChars = 0;
      let boldChars = 0;
      let weightedSize = 0;
      for (const seg of pl.items) {
        const t = seg.str;
        if (prevEnd !== null && seg.x - prevEnd > Math.max(1.5, seg.fontSize * 0.16) && !joined.endsWith(' ') && !t.startsWith(' ')) {
          joined += ' ';
        }
        joined += t;
        prevEnd = seg.x + seg.w;
        const len = t.trim().length;
        totalChars += len;
        if (seg.isBold) boldChars += len;
        weightedSize += seg.fontSize * len;
      }
      const text = cleanLineText(joined);
      if (!text) continue;
      const avgFontSize = totalChars > 0 ? weightedSize / totalChars : 11;
      const isBold = totalChars > 0 && boldChars / totalChars >= 0.65;
      const gapBefore = prevY !== null ? Math.max(0, prevY - pl.y) : 999;
      prevY = pl.y;
      allLines.push({
        text,
        fontSize: Number(avgFontSize.toFixed(1)),
        isBold,
        page: p,
        gapBefore
      });
    }
  }

  return {
    numPages: pdfDoc.numPages,
    lines: allLines
  };
}

/**
 * Extracts rich lines ({ text, fontSize, isBold, page, gapBefore }) from a Word (.docx) file
 * directly in the browser using standard ZIP central directory + DecompressionStream('deflate-raw').
 */
export async function extractSpeakingDocxRichLines(file) {
  const buf = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  const minSearch = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minSearch; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('File Word (.docx) không hợp lệ hoặc bị hỏng. Hãy lưu lại dưới dạng .docx (Word 2007+).');
  }

  const cdCount = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');

  let xmlBytes = null;
  let cursor = cdOffset;
  for (let idx = 0; idx < cdCount && cursor + 46 <= bytes.length; idx += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const entryName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (entryName.toLowerCase() === 'word/document.xml') {
      const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const compressedSlice = bytes.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) {
        xmlBytes = compressedSlice;
      } else if (compressionMethod === 8) {
        if (typeof DecompressionStream !== 'function') {
          throw new Error('Trình duyệt hiện tại không hỗ trợ giải nén file .docx. Hãy xuất sang PDF hoặc dán văn bản.');
        }
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(compressedSlice);
        writer.close();
        const outBuf = await new Response(ds.readable).arrayBuffer();
        xmlBytes = new Uint8Array(outBuf);
      } else {
        throw new Error(`Không hỗ trợ phương thức nén ZIP (${compressionMethod}) trong file .docx.`);
      }
      break;
    }
  }

  if (!xmlBytes) {
    throw new Error('Không tìm thấy nội dung văn bản (word/document.xml) trong file Word này.');
  }

  const xmlText = decoder.decode(xmlBytes);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagNameNS('*', 'p'));
  const lines = [];
  let prevWasEmpty = true;

  for (const p of paragraphs) {
    const pStyleEl = p.getElementsByTagNameNS('*', 'pStyle')[0];
    const pStyleVal = String(pStyleEl?.getAttribute('w:val') || pStyleEl?.getAttribute('val') || '');
    const isHeadingStyle = /heading|title|subtitle/i.test(pStyleVal);
    const headingLevelMatch = pStyleVal.match(/(\d)/);
    const headingLevel = headingLevelMatch ? Number(headingLevelMatch[1]) : 0;

    const runs = Array.from(p.getElementsByTagNameNS('*', 'r'));
    let paraText = '';
    let totalChars = 0;
    let boldChars = 0;
    let maxHalfPt = 0;

    for (const r of runs) {
      const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
      const bEl = rPr ? rPr.getElementsByTagNameNS('*', 'b')[0] : null;
      const bVal = bEl ? String(bEl.getAttribute('w:val') || bEl.getAttribute('val') || 'true') : '';
      const runBold = Boolean(bEl && bVal !== '0' && bVal.toLowerCase() !== 'false');
      const szEl = rPr ? rPr.getElementsByTagNameNS('*', 'sz')[0] : null;
      const szVal = szEl ? Number(szEl.getAttribute('w:val') || szEl.getAttribute('val') || 0) : 0;
      if (szVal > maxHalfPt) maxHalfPt = szVal;

      const textNodes = Array.from(r.getElementsByTagNameNS('*', 't'));
      const rText = textNodes.map(n => n.textContent || '').join('');
      if (!rText) continue;
      paraText += rText;
      const trimmedLen = rText.trim().length;
      totalChars += trimmedLen;
      if (runBold) boldChars += trimmedLen;
    }

    const clean = cleanLineText(paraText);
    if (!clean) {
      prevWasEmpty = true;
      continue;
    }

    let fontSize = maxHalfPt > 0 ? maxHalfPt / 2 : 11;
    if (isHeadingStyle) {
      fontSize = Math.max(fontSize, headingLevel === 1 ? 18 : headingLevel === 2 ? 15 : 13.5);
    }
    const isBold = isHeadingStyle || (totalChars > 0 && boldChars / totalChars >= 0.65);

    lines.push({
      text: clean,
      fontSize: Number(fontSize.toFixed(1)),
      isBold,
      page: 1,
      gapBefore: prevWasEmpty || isHeadingStyle ? 24 : 12
    });
    prevWasEmpty = false;
  }

  return {
    numPages: Math.max(1, Math.ceil(lines.length / 42)),
    lines
  };
}

const NOISE_LINE_RE = /^(?:part\s*[123]|ielts\s+speaking(?:\s+part\s*[123])?|forecast(?:\s+speaking)?|page\s*\d+|\d+\s*\/\s*\d+|\?+|\.+|-+)$/i;

const QUESTION_START_RE = /^(?:(?:follow[\s-]?up(?:\s+question)?|following\s+question)\s*:\s*)?(?:what|why|how|do|does|did|is|are|was|were|can|could|should|would|will|which|where|when|who|whom|whose|have|has|had|in\s+your\s+opinion|in\s+what\s+ways?|apart\s+from|besides|if\s+someone|if\s+a|some\s+people|whether|a\s+lot\s+of\s+people|is\s+it|are\s+there|do\s+you|would\s+you|have\s+you|at\s+what\s+age)\b/i;

const MAJOR_GROUP_ROMAN_RE = /^(?:(?:I|II|III|IV|V|VI|VII|VIII|IX|X)\.\s+)(.+)$/;
const MAJOR_GROUP_EXPLICIT_RE = /^(?:nh[oó]m|group|category|section|ph[aầ]n)\s*\d*\s*[:.-]\s*(.+)$/i;
const MAJOR_GROUP_ALLCAPS_RE = /^[A-Z][A-Z0-9\s&/,:-]{2,42}$/;

const SUBSECTION_NUMBERED_RE = /^\d{1,2}\.\s+[A-Z]/;
const BULLET_PREFIX_RE = /^(?:[●•▪◦‣–—*-]|\d{1,2}[.)])\s*/;

const PART2_CUE_START_RE = /^(?:\d{1,3}[.)]\s*)?(?:describe|talk\s+about)\s+/i;
const PART2_SAY_HEADER_RE = /^you\s+should\s+say\s*:?$/i;

function isNoiseLine(text) {
  const t = cleanLineText(text);
  if (!t || t.length < 2) return true;
  if (/^\d{1,3}$/.test(t)) return true;
  return NOISE_LINE_RE.test(t);
}

function detectMajorGroupName(lineObj, medianFontSize) {
  const t = lineObj.text;
  if (isNoiseLine(t)) return null;
  if (t.endsWith('?')) return null;

  const roman = t.match(MAJOR_GROUP_ROMAN_RE);
  if (roman) return cleanLineText(t);

  const explicit = t.match(MAJOR_GROUP_EXPLICIT_RE);
  if (explicit) return cleanLineText(t);

  // Standalone ALL-CAPS section title (e.g. "PERSON", "PLACE & EVENT", "OBJECT", "MEMORY & STORY")
  if (
    MAJOR_GROUP_ALLCAPS_RE.test(t) &&
    t.split(/\s+/).length <= 5 &&
    !QUESTION_START_RE.test(t) &&
    (lineObj.fontSize >= medianFontSize + 1.5 || lineObj.gapBefore >= medianFontSize * 1.4 || t.length <= 28)
  ) {
    return t;
  }

  return null;
}

function looksLikeQuestionLine(rawText) {
  const stripped = rawText.replace(BULLET_PREFIX_RE, '').trim();
  if (!stripped) return false;
  if (stripped.endsWith('?')) return true;
  if (/^(?:follow[\s-]?up|following)\s*(?:question)?\s*:/i.test(stripped)) return true;
  if (QUESTION_START_RE.test(stripped) && stripped.split(/\s+/).length >= 4) return true;
  // Bullet/dash prefixed lines that are clearly prompts/questions (e.g. "- Trends of businesses nowadays? Why?")
  if (/^[●•*-]\s+/.test(rawText) && stripped.split(/\s+/).length >= 4) return true;
  return false;
}

function splitConcatenatedQuestions(text) {
  const clean = cleanLineText(text);
  if (!clean) return [];
  // Split patterns like "...farmer?Is it easy..." or "...past?How is..." while keeping "...? Why?" or "...? How?" together
  const parts = clean.split(/\?(?=[A-Z])/);
  if (parts.length <= 1) return [clean];
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    const seg = parts[i].trim();
    if (!seg) continue;
    const withQ = i < parts.length - 1 ? `${seg}?` : seg;
    // If the trailing piece is a short follow-up like "Why?" or "Why or why not?" or "How?", attach to previous
    if (out.length > 0 && /^(?:why(?:\s*(?:or|\/)\s*why\s*not)?|how|in\s+what\s+ways?|example)\??$/i.test(withQ)) {
      out[out.length - 1] = `${out[out.length - 1]} ${withQ}`;
    } else {
      out.push(withQ);
    }
  }
  return out;
}

function makeShortPart2TopicName(cuePrompt) {
  const clean = cleanLineText(cuePrompt).replace(/^\d{1,3}[.)]\s*/, '');
  const trimmed = clean
    .replace(/^(?:describe|talk\s+about)\s+(?:a\s+|an\s+|the\s+)?/i, '')
    .replace(/[.:]+$/, '')
    .trim();
  if (!trimmed) return clean.slice(0, 72);
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return capitalized.length > 72 ? `${capitalized.slice(0, 69).trim()}...` : capitalized;
}

function parsePart2AutoSplit(lines, medianFontSize, defaultGroupName) {
  const groups = [];
  let currentGroup = null;
  const ensureGroup = (name) => {
    const cleanName = cleanLineText(name || defaultGroupName || 'Nhóm 1: Part 2 Cue Cards');
    const existing = groups.find(g => g.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      currentGroup = existing;
      return existing;
    }
    const created = {
      id: `asg_${Date.now()}_${groups.length}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      topics: []
    };
    groups.push(created);
    currentGroup = created;
    return created;
  };

  let currentCue = null;
  let inBullets = false;
  let pendingHeading = '';

  const flushCue = () => {
    if (!currentCue || !currentCue.prompt) return;
    if (!currentGroup) ensureGroup(defaultGroupName);
    const topicName = pendingHeading || makeShortPart2TopicName(currentCue.prompt);
    currentGroup.topics.push({
      id: `ast_${Date.now()}_${currentGroup.topics.length}_${Math.random().toString(36).slice(2, 5)}`,
      name: topicName,
      questions: [
        {
          id: `asq_${Date.now()}_${currentGroup.topics.length}_${Math.random().toString(36).slice(2, 5)}`,
          prompt: cleanLineText(currentCue.prompt),
          bullets: currentCue.bullets.map(b => cleanLineText(b)).filter(Boolean)
        }
      ]
    });
    currentCue = null;
    inBullets = false;
    pendingHeading = '';
  };

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const lineObj = lines[lineIdx];
    const t = lineObj.text;
    if (isNoiseLine(t)) continue;

    const majorGroup = detectMajorGroupName(lineObj, medianFontSize);
    if (majorGroup) {
      flushCue();
      pendingHeading = '';
      ensureGroup(majorGroup);
      continue;
    }

    if (PART2_CUE_START_RE.test(t)) {
      flushCue();
      currentCue = {
        prompt: t.replace(/^\d{1,3}[.)]\s*/, ''),
        bullets: []
      };
      inBullets = false;
      continue;
    }

    if (currentCue && PART2_SAY_HEADER_RE.test(t)) {
      inBullets = true;
      continue;
    }

    // If a standalone topic heading appears right before the next "Describe ..." cue card,
    // flush the previous cue card instead of absorbing the heading as its last bullet!
    const nextNonEmptyLine = lines.slice(lineIdx + 1).find(l => cleanLineText(l?.text || ''));
    const nextIsNewCueStart = Boolean(nextNonEmptyLine && PART2_CUE_START_RE.test(cleanLineText(nextNonEmptyLine.text)));
    if (
      currentCue &&
      inBullets &&
      nextIsNewCueStart &&
      !/^[●•▪◦‣–—*-]/.test(t) &&
      !/^and\s+explain\b/i.test(t) &&
      (lineObj.isBold || lineObj.fontSize >= medianFontSize + 1 || /^\d{1,3}[.)]\s+/.test(t) || t.length <= 90)
    ) {
      flushCue();
      pendingHeading = t.replace(/^\d{1,3}[.)]\s*/, '').trim();
      continue;
    }

    if (currentCue && (/^[●•▪◦‣–—*-]\s*/.test(t) || inBullets)) {
      const cleanBullet = t.replace(/^[●•▪◦‣–—*-]\s*/, '').trim();
      if (cleanBullet) {
        if (/^and\s+explain\b/i.test(cleanBullet) || inBullets || /^[●•▪◦‣–—*-]/.test(t)) {
          // Join wrapped bullet continuation if lowercase start & previous bullet exists
          if (
            currentCue.bullets.length > 0 &&
            /^[a-z]/.test(cleanBullet) &&
            !/^and\s+explain\b/i.test(cleanBullet) &&
            !/^[●•▪◦‣–—*-]/.test(t)
          ) {
            currentCue.bullets[currentCue.bullets.length - 1] = `${currentCue.bullets[currentCue.bullets.length - 1]} ${cleanBullet}`;
          } else {
            currentCue.bullets.push(cleanBullet);
          }
          continue;
        }
      }
    }

    if (currentCue && !inBullets && !lineObj.isBold && t.length < 160) {
      currentCue.prompt = `${currentCue.prompt} ${t}`;
      continue;
    }

    // Standalone topic heading above a Describe cue card
    if (!currentCue && (lineObj.isBold || lineObj.fontSize >= medianFontSize + 1 || t.length <= 90)) {
      pendingHeading = t.replace(/^\d{1,3}[.)]\s*/, '').trim();
    }
  }

  flushCue();
  return groups.filter(g => g.topics.length > 0);
}

/**
 * Main deterministic auto-split parser for IELTS Speaking Part 1, Part 2, and Part 3.
 * Accepts either `richLines` (from `extractSpeakingPdfRichLines`) or plain `rawText`.
 */
export function parseSpeakingAutoSplit({
  rawText = '',
  richLines = null,
  partNumber = 3,
  defaultGroupName = ''
} = {}) {
  const pNum = Number(partNumber) || 3;
  const fallbackGroup = defaultGroupName || `Nhóm 1: Part ${pNum}`;

  let lines = [];
  if (Array.isArray(richLines) && richLines.length > 0) {
    lines = richLines
      .map(l => ({
        text: cleanLineText(l?.text || ''),
        fontSize: Number(l?.fontSize) || 11,
        isBold: Boolean(l?.isBold),
        page: Number(l?.page) || 1,
        gapBefore: Number(l?.gapBefore) || 0
      }))
      .filter(l => l.text.length > 0);
  } else {
    const rawLines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    let blankBefore = true;
    for (const rl of rawLines) {
      const text = cleanLineText(rl);
      if (!text) {
        blankBefore = true;
        continue;
      }
      lines.push({
        text,
        fontSize: 11,
        isBold: false,
        page: 1,
        gapBefore: blankBefore ? 24 : 12
      });
      blankBefore = false;
    }
  }

  if (lines.length === 0) {
    return { groups: [], totalTopics: 0, totalQuestions: 0 };
  }

  // Compute median body font size (accurate when coming from PDF)
  const sortedSizes = lines.map(l => l.fontSize).sort((a, b) => a - b);
  const medianFontSize = sortedSizes[Math.floor(sortedSizes.length / 2)] || 11;
  const hasRichTypography = Boolean(Array.isArray(richLines) && richLines.length > 0);

  if (pNum === 2) {
    const p2Groups = parsePart2AutoSplit(lines, medianFontSize, fallbackGroup);
    const totalTopics = p2Groups.reduce((s, g) => s + g.topics.length, 0);
    const totalQuestions = p2Groups.reduce((s, g) => s + g.topics.reduce((qs, t) => qs + t.questions.length, 0), 0);
    return { groups: p2Groups, totalTopics, totalQuestions };
  }

  // Part 1 & Part 3 parser: Groups -> Topics -> Questions
  const groups = [];
  let currentGroup = null;
  let currentTopic = null;
  let lastWasTopicHeading = false;

  const ensureGroup = (name) => {
    const cleanName = cleanLineText(name || fallbackGroup);
    const existing = groups.find(g => g.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      currentGroup = existing;
      return existing;
    }
    const created = {
      id: `asg_${Date.now()}_${groups.length}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      topics: []
    };
    groups.push(created);
    currentGroup = created;
    return created;
  };

  const startTopic = (name) => {
    if (!currentGroup) ensureGroup(fallbackGroup);
    const cleanName = cleanLineText(name).replace(/^\d{1,3}[.)]\s*/, '').replace(/[.:]+$/, '').trim();
    if (!cleanName) return null;
    const topic = {
      id: `ast_${Date.now()}_${currentGroup.topics.length}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      questions: []
    };
    currentGroup.topics.push(topic);
    currentTopic = topic;
    lastWasTopicHeading = true;
    return topic;
  };

  const addQuestionText = (rawQ) => {
    const cleaned = cleanLineText(rawQ).replace(BULLET_PREFIX_RE, '').trim();
    if (!cleaned || cleaned.length < 4 || isNoiseLine(cleaned)) return;
    if (!currentGroup) ensureGroup(fallbackGroup);
    if (!currentTopic) startTopic(`Topic Part ${pNum}`);
    const splitQs = splitConcatenatedQuestions(cleaned);
    for (const qPrompt of splitQs) {
      if (!qPrompt || qPrompt.length < 4) continue;
      currentTopic.questions.push({
        id: `asq_${Date.now()}_${currentTopic.questions.length}_${Math.random().toString(36).slice(2, 5)}`,
        prompt: qPrompt
      });
    }
    lastWasTopicHeading = false;
  };

  const isTopicHeadingLine = (lineObj, nextLineObj) => {
    const t = lineObj.text;
    if (t.endsWith('?')) return false;
    if (looksLikeQuestionLine(t)) return false;

    // Numbered sub-headings like "1. Reasons for taking photos" or short bold sub-labels under an already-active topic
    // should NOT split the main topic into tiny fragments when we have rich PDF typography!
    if (hasRichTypography) {
      const isLargerFont = lineObj.fontSize >= medianFontSize + 1.2;
      const isBoldSameSize = lineObj.isBold && lineObj.fontSize >= medianFontSize - 0.3;
      if (isLargerFont) {
        return true;
      }
      if (isBoldSameSize) {
        // Sub-headings like "1. Reasons for taking photos" or "Age differences" when a parent topic already has questions
        // If it's numbered "1. ..." / "2. ..." OR short (< 38 chars) and doesn't start with "A/An/Describe/Someone/Something/Situation/Stuck/Sent/Live/Organized/Local/Least/Food/Innovation/Changed"
        const looksLikeMainCueHeading = /^(?:a\s+|an\s+|describe\s+|someone\s+|something\s+|situation\b|stuck\s+|sent\s+|live\s+|organized\s+|local\s+|least\s+|food\s+|innovation\b|changed\b)/i.test(t);
        if (looksLikeMainCueHeading) return true;
        if (SUBSECTION_NUMBERED_RE.test(t) && currentTopic && currentTopic.questions.length > 0) {
          return false; // Keep sub-section inside parent topic!
        }
        // Short bold sub-label directly above numbered questions ("Professional photography" -> "1. Why...")
        if (
          currentTopic &&
          currentTopic.questions.length > 0 &&
          nextLineObj &&
          /^\d{1,2}\.\s*/.test(nextLineObj.text) &&
          t.length < 45
        ) {
          return false;
        }
        // Otherwise bold line with gap above is a real Topic heading (e.g. Part 1 "Watches", "Work & Study")
        return lineObj.gapBefore >= medianFontSize * 1.15 || !currentTopic || currentTopic.questions.length === 0;
      }
      return false;
    }

    // Plain-text mode (no font metadata):
    // Non-question line that isn't a wrapped continuation of previous question
    const prevQ = currentTopic?.questions?.[currentTopic.questions.length - 1];
    const looksLikeContinuation =
      Boolean(prevQ) &&
      !prevQ.prompt.endsWith('?') &&
      (/^[a-z]/.test(t) || lineObj.gapBefore < 18);
    if (looksLikeContinuation) return false;
    if (SUBSECTION_NUMBERED_RE.test(t) && currentTopic && currentTopic.questions.length > 0) return false;
    if (t.length <= 120 && nextLineObj && (looksLikeQuestionLine(nextLineObj.text) || nextLineObj.text.endsWith('?'))) {
      return true;
    }
    if (lineObj.gapBefore >= 20 && t.length <= 100 && !/[.?!]$/.test(t)) {
      return true;
    }
    return false;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineObj = lines[i];
    const nextLineObj = lines[i + 1] || null;
    const t = lineObj.text;

    if (isNoiseLine(t)) continue;

    // 1. Major Group header (e.g. "PERSON", "II. PLACE & EVENT", "III. MEMORY & STORY", "IV. OBJECT")
    const majorGroup = detectMajorGroupName(lineObj, medianFontSize);
    if (majorGroup) {
      ensureGroup(majorGroup);
      currentTopic = null;
      lastWasTopicHeading = false;
      continue;
    }

    // 2. Wrapped second line of a multi-line Topic heading (e.g. "A person you only met once recently and want to know" + "more about")
    if (
      lastWasTopicHeading &&
      currentTopic &&
      currentTopic.questions.length === 0 &&
      !looksLikeQuestionLine(t) &&
      !t.endsWith('?') &&
      (hasRichTypography
        ? (lineObj.isBold || lineObj.fontSize >= medianFontSize + 1.2) && lineObj.gapBefore <= lineObj.fontSize * 1.9
        : lineObj.gapBefore < 18 && t.length < 95)
    ) {
      currentTopic.name = cleanLineText(`${currentTopic.name} ${t}`).replace(/[.:]+$/, '');
      continue;
    }

    // 3. New Topic heading
    if (isTopicHeadingLine(lineObj, nextLineObj)) {
      startTopic(t);
      continue;
    }

    // 4. Skip non-question sub-headings inside a topic (e.g. "1. Reasons for taking photos", "Age differences")
    if (
      hasRichTypography &&
      lineObj.isBold &&
      !t.endsWith('?') &&
      !looksLikeQuestionLine(t) &&
      currentTopic &&
      currentTopic.questions.length > 0
    ) {
      continue;
    }

    // 5. Continuation line of previous wrapped question?
    const prevQ = currentTopic?.questions?.[currentTopic.questions.length - 1];
    const prevUnfinished = Boolean(prevQ && !/[?!]$/.test(prevQ.prompt));
    const startsWithNewMarker = /^[●•▪◦‣*-]\s+|^\d{1,2}[.)]\s+/.test(t);
    const isShortFollowUp = /^(?:why(?:\s*(?:or|\/)\s*why\s*not)?\??|how\??|in\s+what\s+ways?\??|and\s+future\??)$/i.test(t);

    if (prevQ && isShortFollowUp) {
      prevQ.prompt = cleanLineText(`${prevQ.prompt} ${t}`);
      lastWasTopicHeading = false;
      continue;
    }

    if (
      prevUnfinished &&
      !startsWithNewMarker &&
      !QUESTION_START_RE.test(t) &&
      lineObj.gapBefore <= (hasRichTypography ? medianFontSize * 2.1 : 18)
    ) {
      prevQ.prompt = cleanLineText(`${prevQ.prompt} ${t}`);
      // Handle rare case where wrapped line completes Q1 AND starts Q2 on same line
      if (prevQ.prompt.includes('?')) {
        const resplit = splitConcatenatedQuestions(prevQ.prompt);
        if (resplit.length > 1) {
          prevQ.prompt = resplit[0];
          for (let k = 1; k < resplit.length; k += 1) {
            addQuestionText(resplit[k]);
          }
        }
      }
      lastWasTopicHeading = false;
      continue;
    }

    // 6. Regular question line
    if (looksLikeQuestionLine(t) || t.includes('?') || (currentTopic && t.split(/\s+/).length >= 5)) {
      addQuestionText(t);
    }
  }

  // Prune empty topics & empty groups
  const cleanGroups = groups
    .map(g => ({
      ...g,
      topics: g.topics.filter(t => Array.isArray(t.questions) && t.questions.length > 0)
    }))
    .filter(g => g.topics.length > 0);

  const totalTopics = cleanGroups.reduce((s, g) => s + g.topics.length, 0);
  const totalQuestions = cleanGroups.reduce(
    (s, g) => s + g.topics.reduce((qs, t) => qs + t.questions.length, 0),
    0
  );

  return {
    groups: cleanGroups,
    totalTopics,
    totalQuestions
  };
}

function normalizeMatchKey(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/^(?:nhom|group|i|ii|iii|iv|v|vi|vii|viii|ix|x)\s*\d*\s*[:.-]?\s*/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const EXISTING_FOLDER_KEYWORD_BANK = [
  {
    folderSignals: ['education', 'learning', 'school', 'study', 'hoc tap'],
    topicKeywords: [
      'education', 'school', 'student', 'teacher', 'study', 'studying', 'learn', 'learning',
      'language', 'languages', 'foreign language', 'grammar', 'course', 'class', 'classroom',
      'university', 'college', 'degree', 'exam', 'academic', 'knowledge', 'homework',
      'skill', 'skills', 'history', 'reading', 'book', 'books', 'library', 'intelligent', 'intelligence'
    ]
  },
  {
    folderSignals: ['technology', 'tech', 'ai', 'digital', 'cong nghe'],
    topicKeywords: [
      'technology', 'technological', 'tech', 'ai', 'artificial intelligence', 'internet',
      'computer', 'smartphone', 'phone', 'mobile', 'app', 'apps', 'online', 'digital',
      'device', 'devices', 'innovation', 'gadget', 'robot', 'software', 'email', 'message',
      'texting', 'screen time', 'camera', 'cameras', 'video game', 'video games'
    ]
  },
  {
    folderSignals: ['environment', 'climate', 'nature', 'moi truong'],
    topicKeywords: [
      'environment', 'environmental', 'climate', 'pollution', 'polluted', 'plastic', 'waste',
      'nature', 'natural', 'plant', 'plants', 'tree', 'trees', 'herb', 'herbs', 'vegetable',
      'vegetables', 'farming', 'farmer', 'agriculture', 'animal', 'animals', 'wild', 'wildlife',
      'zoo', 'biodiversity', 'extinction', 'river', 'lake', 'ocean', 'mountain', 'sky', 'weather', 'green'
    ]
  },
  {
    folderSignals: ['work', 'career', 'job', 'business', 'nghe nghiep'],
    topicKeywords: [
      'work', 'working', 'job', 'jobs', 'career', 'business', 'businessman', 'company',
      'companies', 'corporation', 'office', 'employee', 'employees', 'employer', 'manager',
      'boss', 'salary', 'promotion', 'interview', 'interviewed', 'deadline', 'deadlines',
      'busy', 'time management', 'productivity', 'colleague', 'profession', 'doctor', 'medical',
      'nurse', 'healthcare', 'workplace', 'goal', 'ambition', 'organized', 'successful', 'success'
    ]
  },
  {
    folderSignals: ['society', 'community', 'social', 'xa hoi'],
    topicKeywords: [
      'society', 'social', 'community', 'neighbor', 'neighbors', 'neighbour', 'neighbours',
      'public', 'city', 'cities', 'urban', 'rural', 'countryside', 'traffic', 'transport',
      'group', 'teamwork', 'cooperate', 'cooperation', 'help', 'helping', 'charity',
      'volunteer', 'elderly', 'famous', 'fame', 'popular', 'popularity', 'friend', 'friends',
      'friendship', 'impression', 'polite', 'politeness', 'listener', 'listening', 'advice'
    ]
  },
  {
    folderSignals: ['family', 'generation', 'generations', 'gia dinh'],
    topicKeywords: [
      'family', 'parent', 'parents', 'child', 'children', 'kid', 'kids', 'grandparent',
      'grandparents', 'grandchildren', 'elderly', 'older', 'old people', 'young people',
      'generation', 'generation gap', 'childhood', 'home', 'house', 'houses', 'relative',
      'relatives', 'aging', 'wedding', 'marry', 'marriage'
    ]
  },
  {
    folderSignals: ['health', 'lifestyle', 'suc khoe'],
    topicKeywords: [
      'health', 'healthy', 'lifestyle', 'medical', 'doctor', 'hospital', 'medicine',
      'sleep', 'sleeping', 'early', 'morning', 'night owl', 'stress', 'mental health',
      'relax', 'relaxing', 'happy', 'happiness', 'diet', 'food', 'eat', 'eating', 'sugary',
      'cake', 'jogging', 'running', 'exercise', 'fitness', 'concentrate', 'concentration', 'break'
    ]
  },
  {
    folderSignals: ['media', 'communication', 'truyen thong'],
    topicKeywords: [
      'media', 'social media', 'news', 'local news', 'newspaper', 'article', 'advertisement',
      'advertising', 'video', 'tv', 'television', 'broadcast', 'communicate', 'communication',
      'message', 'email', 'phone call', 'texting', 'face-to-face', 'celebrity', 'celebrities',
      'streaming', 'podcast', 'blog', 'post', 'upload', 'selfie', 'selfies'
    ]
  },
  {
    folderSignals: ['travel', 'tourism', 'du lich'],
    topicKeywords: [
      'travel', 'travelling', 'traveling', 'trip', 'journey', 'journeys', 'tour', 'tourist',
      'tourists', 'tourism', 'holiday', 'vacation', 'abroad', 'overseas', 'foreign', 'plane',
      'airplane', 'train', 'bus', 'destination', 'visit', 'visiting', 'explore', 'city'
    ]
  },
  {
    folderSignals: ['culture', 'tradition', 'traditions', 'van hoa'],
    topicKeywords: [
      'culture', 'cultural', 'tradition', 'traditional', 'festival', 'festivals', 'celebration',
      'celebrations', 'custom', 'customs', 'heritage', 'national identity', 'global', 'history',
      'historical', 'museum', 'museums', 'ancient', 'old thing', 'old things', 'memento', 'gift', 'gifts'
    ]
  },
  {
    folderSignals: ['economy', 'consumerism', 'shopping', 'money', 'kinh te'],
    topicKeywords: [
      'economy', 'economic', 'money', 'buy', 'buying', 'shop', 'shops', 'shopping', 'store',
      'stores', 'mall', 'malls', 'price', 'expensive', 'cheap', 'save', 'saved', 'loan', 'bank',
      'customer', 'service', 'complaint', 'brand', 'brands', 'product', 'products', 'clothes',
      'clothing', 'fashion', 'profit', 'commercial', 'commercialized', 'gift', 'gifts', 'advertise'
    ]
  },
  {
    folderSignals: ['law', 'government', 'rule', 'rules', 'phap luat'],
    topicKeywords: [
      'law', 'laws', 'government', 'governments', 'policy', 'policies', 'rule', 'rules',
      'regulation', 'regulations', 'punish', 'punishment', 'fine', 'fines', 'tax', 'taxed',
      'ban', 'banning', 'restrict', 'restricted', 'freedom', 'authority', 'legal', 'crime', 'uniform'
    ]
  },
  {
    folderSignals: ['art', 'arts', 'music', 'creativity', 'nghe thuat'],
    topicKeywords: [
      'art', 'arts', 'artistic', 'music', 'musical', 'song', 'songs', 'concert', 'concerts',
      'instrument', 'musician', 'movie', 'movies', 'film', 'films', 'cinema', 'actor', 'actress',
      'story', 'stories', 'novel', 'novels', 'photo', 'photos', 'photography', 'photographer',
      'picture', 'pictures', 'hand', 'handmade', 'design', 'decorating', 'decoration', 'creative', 'creativity'
    ]
  },
  {
    folderSignals: ['science', 'sport', 'sports', 'future', 'khoa hoc', 'the thao'],
    topicKeywords: [
      'science', 'scientific', 'space', 'star', 'stars', 'planet', 'planets', 'universe',
      'astronomy', 'telescope', 'eclipse', 'sky', 'laboratory', 'laboratories', 'sport',
      'sports', 'sportsperson', 'athlete', 'athletes', 'championship', 'olympics', 'world cup',
      'football', 'swimming', 'competition', 'competitions', 'team', 'physical education', 'future'
    ]
  },
  {
    folderSignals: ['people', 'person', 'human', 'con nguoi'],
    topicKeywords: [
      'person', 'people', 'friend', 'famous', 'sportsperson', 'happy person', 'intelligent',
      'organized', 'older', 'interviewed', 'businessman', 'admire', 'someone', 'who '
    ]
  },
  {
    folderSignals: ['place', 'places', 'hometown', 'dia diem'],
    topicKeywords: [
      'place', 'places', 'city', 'hometown', 'building', 'home', 'house', 'river', 'lake',
      'park', 'noisy', 'crowded', 'quiet', 'polluted', 'natural place', 'shop', 'store', 'cafe', 'restaurant'
    ]
  },
  {
    folderSignals: ['object', 'objects', 'thing', 'things', 'do vat'],
    topicKeywords: [
      'object', 'gift', 'movie', 'book', 'story', 'advertisement', 'video', 'food', 'cake',
      'law', 'innovation', 'old thing', 'article', 'clothes', 'watch', 'photo', 'something'
    ]
  },
  {
    folderSignals: ['event', 'events', 'experience', 'experiences', 'memory', 'story', 'personal', 'daily'],
    topicKeywords: [
      'event', 'experience', 'memory', 'decision', 'competition', 'course', 'skill',
      'evening', 'activity', 'waste of time', 'proud', 'party', 'goal', 'ambition',
      'message', 'problem', 'traffic jam', 'day out', 'organized', 'got up early',
      'holiday', 'vacation', 'busy time', 'daily', 'routine', 'free time', 'leisure', 'hobby', 'hobbies'
    ]
  }
];

function scoreExistingFolderMatch(existingGroupName, topicText, sourceGroupName = '') {
  const folderKey = normalizeMatchKey(existingGroupName);
  if (!folderKey) return 0;
  const topicLower = ` ${String(topicText || '').toLowerCase()} `;
  const sourceKey = normalizeMatchKey(sourceGroupName);
  let score = 0;

  // Direct semantic match between PDF group name (e.g. PERSON, PLACE & EVENT, OBJECT, MEMORY & STORY) and existing folder name
  if (sourceKey) {
    if (folderKey === sourceKey) score += 20;
    else if (folderKey.includes(sourceKey) || sourceKey.includes(folderKey)) score += 12;
  }

  // Direct word overlap between existing folder name and topic title/questions
  const folderTokens = folderKey.split(' ').filter(w => w.length >= 3);
  for (const tok of folderTokens) {
    if (topicLower.includes(tok)) score += 4;
    if (sourceKey.includes(tok)) score += 6;
  }

  // Rich IELTS domain keyword bank matching
  for (const bucket of EXISTING_FOLDER_KEYWORD_BANK) {
    const folderMatchesBucket = bucket.folderSignals.some(sig => folderKey.includes(sig));
    if (!folderMatchesBucket) continue;
    for (const kw of bucket.topicKeywords) {
      if (topicLower.includes(` ${kw}`) || topicLower.includes(kw)) {
        score += kw.includes(' ') ? 5 : 3;
      }
      if (sourceKey && sourceKey.includes(kw.trim())) {
        score += 4;
      }
    }
  }

  return score;
}

/**
 * Classifies every topic from `parsedGroups` into the best-matching EXISTING folder of the target Part
 * so folder names remain 100% identical to the teacher's existing Drive folders (e.g. Part 1's 6 folders,
 * Part 2's 4 folders, or Part 3's 14 folders).
 */
export function mapParsedGroupsToExistingFolders(parsedGroups = [], existingGroups = []) {
  const safeExisting = Array.isArray(existingGroups) ? existingGroups.filter(g => g?.id && g?.name) : [];
  if (safeExisting.length === 0) return parsedGroups;

  const bucketsByExistingId = new Map();
  safeExisting.forEach(eg => {
    bucketsByExistingId.set(eg.id, {
      id: `mapped_${eg.id}`,
      targetExistingGroupId: eg.id,
      name: eg.name,
      topics: []
    });
  });

  for (const pg of Array.isArray(parsedGroups) ? parsedGroups : []) {
    const sourceGroupName = pg?.name || '';
    for (const topic of Array.isArray(pg?.topics) ? pg.topics : []) {
      const sampleQs = (topic.questions || [])
        .slice(0, 6)
        .map(q => q?.prompt || '')
        .join(' ');
      // Weight topic title 3x higher than sample questions
      const topicCorpus = `${topic.name || ''} ${topic.name || ''} ${topic.name || ''} ${sampleQs}`;

      let bestGroup = safeExisting[0];
      let bestScore = -1;
      for (const eg of safeExisting) {
        const sc = scoreExistingFolderMatch(eg.name, topicCorpus, sourceGroupName);
        if (sc > bestScore) {
          bestScore = sc;
          bestGroup = eg;
        }
      }

      const bucket = bucketsByExistingId.get(bestGroup.id);
      if (bucket) {
        bucket.topics.push({
          ...topic,
          targetExistingGroupId: bestGroup.id
        });
      }
    }
  }

  return Array.from(bucketsByExistingId.values()).filter(b => b.topics.length > 0);
}

function findMatchingExistingGroupIndex(existingGroups, incomingName) {
  const targetKey = normalizeMatchKey(incomingName);
  if (!targetKey) return -1;
  // Exact normalized match first
  const exactIdx = existingGroups.findIndex(g => normalizeMatchKey(g.name) === targetKey);
  if (exactIdx >= 0) return exactIdx;

  // Semantic keyword match (e.g. "PERSON" <-> "Nhóm 1: People", "PLACE & EVENT" <-> "Place", "OBJECT" <-> "Objects")
  const synonyms = [
    ['person', 'people', 'human', 'con nguoi'],
    ['place', 'places', 'hometown', 'location', 'dia diem'],
    ['object', 'objects', 'thing', 'item', 'do vat'],
    ['memory', 'story', 'experience', 'experiences', 'event', 'events', 'activity', 'ky niem']
  ];
  const targetTokens = new Set(targetKey.split(' ').filter(Boolean));
  for (let i = 0; i < existingGroups.length; i += 1) {
    const gKey = normalizeMatchKey(existingGroups[i].name);
    if (!gKey) continue;
    if (gKey.includes(targetKey) || targetKey.includes(gKey)) return i;
    const gTokens = new Set(gKey.split(' ').filter(Boolean));
    for (const synGroup of synonyms) {
      const tHit = synGroup.some(w => targetTokens.has(w) || targetKey.includes(w));
      const gHit = synGroup.some(w => gTokens.has(w) || gKey.includes(w));
      if (tHit && gHit) return i;
    }
  }
  return -1;
}

/**
 * Merges selected auto-split groups/topics into a Part's existing `groups` array.
 * - `targetGroupId`: if set (non-empty), pushes ALL selected topics into that specific existing group.
 * - Supports explicit `group.targetExistingGroupId` or `topic.targetExistingGroupId` so topics always land inside exact existing folders!
 * - `mergeDuplicateFolders`: if true, merges into existing subfolder with same normalized name & deduplicates identical prompts.
 */
export function mergeAutoSplitIntoPartGroups(
  existingGroups = [],
  selectedGroups = [],
  { targetGroupId = '', mergeDuplicateFolders = true, partKey = 'part3' } = {}
) {
  const nextGroups = (Array.isArray(existingGroups) ? existingGroups : []).map(g => ({
    ...g,
    folders: (Array.isArray(g.folders) ? g.folders : []).map(f => ({
      ...f,
      questions: Array.isArray(f.questions) ? [...f.questions] : []
    }))
  }));

  let addedTopicsCount = 0;
  let mergedTopicsCount = 0;
  let addedQuestionsCount = 0;

  const mergeTopicsIntoGroup = (targetGroup, incomingTopics) => {
    for (const topic of incomingTopics) {
      const qs = Array.isArray(topic.questions) ? topic.questions.filter(q => q?.prompt) : [];
      if (qs.length === 0) continue;

      const existingFolderIdx = mergeDuplicateFolders
        ? targetGroup.folders.findIndex(f => normalizeMatchKey(f.name) === normalizeMatchKey(topic.name))
        : -1;

      if (existingFolderIdx >= 0) {
        const folder = targetGroup.folders[existingFolderIdx];
        const existingPrompts = new Set(
          folder.questions.map(q => cleanLineText(q.prompt).toLowerCase())
        );
        const freshQs = qs.filter(q => {
          const k = cleanLineText(q.prompt).toLowerCase();
          if (existingPrompts.has(k)) return false;
          existingPrompts.add(k);
          return true;
        });
        if (freshQs.length > 0) {
          folder.questions = [...folder.questions, ...freshQs];
          addedQuestionsCount += freshQs.length;
        }
        mergedTopicsCount += 1;
      } else {
        targetGroup.folders.push({
          id: `${targetGroup.id}_f_${Date.now()}_${targetGroup.folders.length}_${Math.random().toString(36).slice(2, 5)}`,
          name: cleanLineText(topic.name).slice(0, 120) || 'Topic mới',
          assignedClassIds: [],
          questions: qs
        });
        addedTopicsCount += 1;
        addedQuestionsCount += qs.length;
      }
    }
  };

  if (targetGroupId) {
    const targetGroup = nextGroups.find(g => g.id === targetGroupId);
    if (targetGroup) {
      const allIncomingTopics = selectedGroups.flatMap(g => g.topics || []);
      mergeTopicsIntoGroup(targetGroup, allIncomingTopics);
      return {
        nextGroups,
        addedTopicsCount,
        mergedTopicsCount,
        addedQuestionsCount,
        firstTouchedGroupId: targetGroup.id
      };
    }
  }

  let firstTouchedGroupId = null;
  for (const incGroup of selectedGroups) {
    const incomingTopics = Array.isArray(incGroup.topics) ? incGroup.topics : [];
    if (incomingTopics.length === 0) continue;

    // Group topics by per-topic targetExistingGroupId if explicitly assigned
    const explicitId = incGroup.targetExistingGroupId || '';
    const explicitGroup = explicitId ? nextGroups.find(g => g.id === explicitId) : null;
    if (explicitGroup) {
      if (!firstTouchedGroupId) firstTouchedGroupId = explicitGroup.id;
      mergeTopicsIntoGroup(explicitGroup, incomingTopics);
      continue;
    }

    const matchedIdx = findMatchingExistingGroupIndex(nextGroups, incGroup.name);
    let targetGroup;
    if (matchedIdx >= 0) {
      targetGroup = nextGroups[matchedIdx];
    } else {
      targetGroup = {
        id: `${partKey}_g_${Date.now()}_${nextGroups.length}_${Math.random().toString(36).slice(2, 5)}`,
        name: `Nhóm ${nextGroups.length + 1}: ${cleanLineText(incGroup.name)}`,
        assignedClassIds: [],
        folders: []
      };
      nextGroups.push(targetGroup);
    }
    if (!firstTouchedGroupId) firstTouchedGroupId = targetGroup.id;
    mergeTopicsIntoGroup(targetGroup, incomingTopics);
  }

  return {
    nextGroups,
    addedTopicsCount,
    mergedTopicsCount,
    addedQuestionsCount,
    firstTouchedGroupId
  };
}

const PART_HEADER_EXPLICIT_RE = /^(?:(?:ielts\s+)?speaking\s+)?part\s*([123])(?:\s*[:.\-–—(].*)?$/i;
const PART2_AND_3_COMBINED_RE = /^(?:(?:ielts\s+)?speaking\s+)?part\s*2\s*(?:&|and|\+|\/)\s*(?:part\s*)?3\b/i;
const PART3_FOLLOWUP_HEADER_RE = /^(?:part\s*3(?:\s*[:.\-–—]|$)|follow[\s-]?up\s+questions?\s*:?$|discussion\s+questions?\s*:?$)/i;

/**
 * Deterministic multi-part Speaking splitter for PDF / Word / pasted text that merges
 * 2 or 3 parts in one file (e.g. Part 1 + Part 2 + Part 3, or Part 2 Cue Cards + Part 3 Follow-ups).
 * Returns `{ byPart: { part1, part2, part3 }, totalTopics, totalQuestions }`.
 */
export function parseSpeakingAutoSplitMultiPart({
  rawText = '',
  richLines = null,
  defaultGroupNameByPart = {}
} = {}) {
  let lines = [];
  if (Array.isArray(richLines) && richLines.length > 0) {
    lines = richLines
      .map(l => ({
        text: cleanLineText(l?.text || ''),
        fontSize: Number(l?.fontSize) || 11,
        isBold: Boolean(l?.isBold),
        page: Number(l?.page) || 1,
        gapBefore: Number(l?.gapBefore) || 0
      }))
      .filter(l => l.text.length > 0);
  } else {
    const rawLines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    let blankBefore = true;
    for (const rl of rawLines) {
      const text = cleanLineText(rl);
      if (!text) {
        blankBefore = true;
        continue;
      }
      lines.push({
        text,
        fontSize: 11,
        isBold: false,
        page: 1,
        gapBefore: blankBefore ? 24 : 12
      });
      blankBefore = false;
    }
  }

  if (lines.length === 0) {
    return { byPart: { part1: [], part2: [], part3: [] }, totalTopics: 0, totalQuestions: 0 };
  }

  const sortedSizes = lines.map(l => l.fontSize).sort((a, b) => a - b);
  const medianFontSize = sortedSizes[Math.floor(sortedSizes.length / 2)] || 11;

  const partBuckets = { 1: [], 2: [], 3: [] };
  let activePart = 0; // 0 = auto-detect on the fly
  let lastMajorGroupLine = null;
  let lastCueTopicHeading = '';
  let inPart2CueBullets = false;

  for (let i = 0; i < lines.length; i += 1) {
    const lineObj = lines[i];
    const t = lineObj.text;

    if (PART2_AND_3_COMBINED_RE.test(t)) {
      activePart = 2;
      inPart2CueBullets = false;
      continue;
    }

    const explicitPartMatch = t.match(PART_HEADER_EXPLICIT_RE);
    if (explicitPartMatch && !t.endsWith('?')) {
      activePart = Number(explicitPartMatch[1]);
      inPart2CueBullets = false;
      if (lastMajorGroupLine) {
        partBuckets[activePart].push(lastMajorGroupLine);
      }
      continue;
    }

    if (PART3_FOLLOWUP_HEADER_RE.test(t) && !t.endsWith('?')) {
      activePart = 3;
      inPart2CueBullets = false;
      if (lastMajorGroupLine) partBuckets[3].push(lastMajorGroupLine);
      if (lastCueTopicHeading) {
        partBuckets[3].push({
          text: lastCueTopicHeading,
          fontSize: medianFontSize + 2,
          isBold: true,
          page: lineObj.page,
          gapBefore: 24
        });
      }
      continue;
    }

    const majorGroup = detectMajorGroupName(lineObj, medianFontSize);
    if (majorGroup) {
      lastMajorGroupLine = lineObj;
      inPart2CueBullets = false;
      if (activePart >= 1 && activePart <= 3) {
        partBuckets[activePart].push(lineObj);
      }
      continue;
    }

    // Inline Part 2 Cue Card detection (even if we were in Part 3 or Part 1 or auto!)
    if (PART2_CUE_START_RE.test(t)) {
      activePart = 2;
      inPart2CueBullets = false;
      lastCueTopicHeading = makeShortPart2TopicName(t);
      if (lastMajorGroupLine && partBuckets[2][partBuckets[2].length - 1]?.text !== lastMajorGroupLine.text) {
        partBuckets[2].push(lastMajorGroupLine);
      }
      partBuckets[2].push(lineObj);
      continue;
    }

    if (activePart === 2 && PART2_SAY_HEADER_RE.test(t)) {
      inPart2CueBullets = true;
      partBuckets[2].push(lineObj);
      continue;
    }

    // If we are inside Part 2 Cue Card and hit an explicit non-bullet Part 3 follow-up question ending in '?',
    // switch to Part 3 — but NEVER split Part 2 Cue Card bullet points (e.g. "• Who this person is?") into Part 3!
    const startsWithBullet = BULLET_PREFIX_RE.test(t);
    const cleanedNoBullet = t.replace(BULLET_PREFIX_RE, '').trim();
    const isShortCueCardWhBullet =
      inPart2CueBullets &&
      /^(who|what|where|when|why|how|which|whose)\b/i.test(cleanedNoBullet) &&
      cleanedNoBullet.length <= 72 &&
      (Number(lineObj.gapBefore) || 0) < 18 &&
      !/^(do|does|did|are|is|should|would|could|can|have|has|will)\b/i.test(cleanedNoBullet);
    if (
      activePart === 2 &&
      t.endsWith('?') &&
      !startsWithBullet &&
      !isShortCueCardWhBullet &&
      !/^and\s+explain\b/i.test(cleanedNoBullet)
    ) {
      activePart = 3;
      inPart2CueBullets = false;
      if (lastMajorGroupLine && partBuckets[3][partBuckets[3].length - 1]?.text !== lastMajorGroupLine.text) {
        partBuckets[3].push(lastMajorGroupLine);
      }
      if (lastCueTopicHeading) {
        partBuckets[3].push({
          text: lastCueTopicHeading,
          fontSize: medianFontSize + 2,
          isBold: true,
          page: lineObj.page,
          gapBefore: 24
        });
      }
      partBuckets[3].push(lineObj);
      continue;
    }

    if (activePart === 2) {
      if (inPart2CueBullets && !/^[●•▪◦‣–—*-]/.test(t) && !/^and\s+explain\b/i.test(t) && looksLikeQuestionLine(t)) {
        activePart = 3;
        inPart2CueBullets = false;
        if (lastCueTopicHeading) {
          partBuckets[3].push({
            text: lastCueTopicHeading,
            fontSize: medianFontSize + 2,
            isBold: true,
            page: lineObj.page,
            gapBefore: 24
          });
        }
        partBuckets[3].push(lineObj);
      } else {
        partBuckets[2].push(lineObj);
      }
      continue;
    }

    // Default activePart when no header appeared yet: infer Part 1 if personal ("Do you..."), else Part 3
    if (activePart === 0) {
      activePart = /\bdo\s+you\b|\bhave\s+you\b|\bdid\s+you\b/i.test(t) ? 1 : 3;
      if (lastMajorGroupLine) {
        partBuckets[activePart].push(lastMajorGroupLine);
      }
    }
    partBuckets[activePart].push(lineObj);
  }

  const p1 =
    partBuckets[1].length > 0
      ? parseSpeakingAutoSplit({
          richLines: partBuckets[1],
          partNumber: 1,
          defaultGroupName: defaultGroupNameByPart.part1 || 'Nhóm 1: Part 1'
        }).groups
      : [];
  const p2 =
    partBuckets[2].length > 0
      ? parseSpeakingAutoSplit({
          richLines: partBuckets[2],
          partNumber: 2,
          defaultGroupName: defaultGroupNameByPart.part2 || 'Nhóm 1: Part 2 Cue Cards'
        }).groups
      : [];
  const p3 =
    partBuckets[3].length > 0
      ? parseSpeakingAutoSplit({
          richLines: partBuckets[3],
          partNumber: 3,
          defaultGroupName: defaultGroupNameByPart.part3 || 'Nhóm 1: Part 3'
        }).groups
      : [];

  const byPart = { part1: p1, part2: p2, part3: p3 };
  const allGroups = [...p1, ...p2, ...p3];
  const totalTopics = allGroups.reduce((s, g) => s + g.topics.length, 0);
  const totalQuestions = allGroups.reduce((s, g) => s + g.topics.reduce((qs, t) => qs + t.questions.length, 0), 0);

  return { byPart, totalTopics, totalQuestions };
}

/**
 * Splits long Speaking syllabus text into clean line-aligned chunks (~3,500-4,500 chars each)
 * so AI extraction handles 40-50+ page PDFs accurately without hitting output token limits.
 */
export function splitSpeakingTextIntoChunks(rawText = '', maxChunkChars = 4200) {
  const lines = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.trimEnd());

  const chunks = [];
  let buf = [];
  let bufLen = 0;

  for (const line of lines) {
    const addLen = line.length + 1;
    if (buf.length > 0 && bufLen + addLen > maxChunkChars) {
      chunks.push(buf.join('\n').trim());
      buf = [line];
      bufLen = addLen;
    } else {
      buf.push(line);
      bufLen += addLen;
    }
  }
  if (buf.length > 0) {
    const tail = buf.join('\n').trim();
    if (tail) chunks.push(tail);
  }
  return chunks;
}

function richLinesToAiFormattedText(richLines = []) {
  if (!Array.isArray(richLines) || richLines.length === 0) return '';
  const sizes = richLines.map(l => Number(l?.fontSize) || 11).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)] || 11;
  const out = [];
  for (const l of richLines) {
    const t = cleanLineText(l?.text || '');
    if (!t) continue;
    if (Number(l.gapBefore) > median * 1.4 && out.length > 0) {
      out.push('');
    }
    if (Number(l.fontSize) >= median + 3) {
      out.push(`## ${t}`);
    } else if (l.isBold && !t.endsWith('?')) {
      out.push(`### ${t}`);
    } else {
      out.push(t);
    }
  }
  return out.join('\n');
}

/**
 * Chunked AI Speaking Splitter (uses server OpenRouter / Gemini key via callGeminiGenerateJson).
 * Processes long 40-50 page PDFs or pasted text in sequential chunks, carrying active group/topic
 * context across chunk boundaries and reporting live progress via `onProgress`.
 */
export async function splitSpeakingWithAi({
  rawText = '',
  richLines = null,
  partNumber = 3,
  existingGroups = [],
  existingGroupsByPart = null,
  apiKey = '',
  aiCallFn = null,
  onProgress = null
} = {}) {
  const isAutoPart = partNumber === 'auto' || Number(partNumber) === 0;
  const fixedPartNum = isAutoPart ? 3 : Number(partNumber) || 3;
  const formattedText =
    Array.isArray(richLines) && richLines.length > 0
      ? richLinesToAiFormattedText(richLines)
      : String(rawText || '').trim();

  if (!formattedText) {
    return {
      groups: [],
      byPart: { part1: [], part2: [], part3: [] },
      totalTopics: 0,
      totalQuestions: 0
    };
  }

  let invokeAi = aiCallFn;
  if (!invokeAi) {
    const mod = await import('./geminiGrader.js');
    invokeAi = mod.callGeminiGenerateJson;
  }

  const chunks = splitSpeakingTextIntoChunks(formattedText, 4200);
  const existingGroupNames = (Array.isArray(existingGroups) ? existingGroups : [])
    .map(g => String(g?.name || '').trim())
    .filter(Boolean);

  const mergedByPartMaps = {
    part1: new Map(),
    part2: new Map(),
    part3: new Map()
  };
  let carryPart = isAutoPart ? 1 : fixedPartNum;
  let carryGroup = '';
  let carryTopic = '';

  const buildMultiPartFolderHint = () => {
    if (!existingGroupsByPart || typeof existingGroupsByPart !== 'object') return '';
    const lines = [];
    for (const [pk, label] of [
      ['part1', 'Part 1'],
      ['part2', 'Part 2'],
      ['part3', 'Part 3']
    ]) {
      const names = (Array.isArray(existingGroupsByPart[pk]) ? existingGroupsByPart[pk] : [])
        .map(g => String(g?.name || '').trim())
        .filter(Boolean);
      if (names.length > 0) {
        lines.push(`${label} folders: ${names.join(' | ')}`);
      }
    }
    return lines.length > 0
      ? `\nExisting Drive folders by Part (prefer matching the exact folder name of that Part when appropriate):\n${lines.join('\n')}`
      : '';
  };

  for (let idx = 0; idx < chunks.length; idx += 1) {
    onProgress?.({
      current: idx + 1,
      total: chunks.length,
      label: isAutoPart
        ? `AI đang tự động nhận diện Part & chia phần ${idx + 1}/${chunks.length}...`
        : `AI đang chia phần ${idx + 1}/${chunks.length}...`
    });

    const chunkText = chunks[idx];
    const carryContext =
      carryGroup || carryTopic
        ? `\nContext carried from previous page/chunk:\n- Last active part: Part ${carryPart}\n- Last active group: "${carryGroup || 'None'}"\n- Last active topic: "${carryTopic || 'None'}"\nIf this chunk begins with continuation questions before a new heading, attach them to the carried part, group & topic.`
        : '';

    const existingListHint = isAutoPart
      ? buildMultiPartFolderHint()
      : existingGroupNames.length > 0
      ? `\nExisting Drive folder names for Part ${fixedPartNum} (prefer matching these exact group names when appropriate, or use the document's section name like PERSON, PLACE & EVENT, MEMORY & STORY, OBJECT):\n- ${existingGroupNames.join('\n- ')}`
      : '';

    const partSpecificRule = isAutoPart
      ? `- AUTO-DETECT PART (1, 2, or 3) for EVERY item! A single file may contain 2 or 3 parts combined (e.g. Part 1 + Part 2 + Part 3, or Part 2 Cue Cards immediately followed by Part 3 discussion/follow-up questions):
  * "part": 1 -> Short personal/everyday IELTS Speaking Part 1 questions (e.g. "Do you like...", "How often do you...", or under a Part 1 section). Put clean questions in questions[].prompt, bullets: [].
  * "part": 2 -> IELTS Speaking Part 2 Cue Cards ("Describe...", "Talk about..." with "You should say:" sub-points). Put concise topic title in "topic", main "Describe..." prompt in questions[0].prompt, and sub-points in questions[0].bullets (array of strings).
  * "part": 3 -> Abstract, societal, analytical IELTS Speaking Part 3 discussion questions (e.g. "Why do people...", "How has ... changed?", "What are the advantages...", or follow-up questions beneath a Part 2 Cue Card). Put clean questions in questions[].prompt, bullets: [].
  * If a topic has BOTH a Part 2 Cue Card AND Part 3 follow-up questions together, emit TWO separate items with the same clean topic name: one with "part": 2 (the Cue Card + bullets) and one with "part": 3 (the discussion questions).`
      : fixedPartNum === 2
      ? `- This is IELTS Speaking Part 2 (Cue Cards): for each cue card, put a clean concise topic title in "topic", put the main "Describe..." prompt in questions[0].prompt, and put all "You should say:" sub-points in questions[0].bullets (array of strings).`
      : `- This is IELTS Speaking Part ${fixedPartNum}: put each clean, complete English question in questions[].prompt (join broken lines, split glued questions, strip numbering/bullets, leave bullets as []). Do NOT include section headings or sub-headings as questions.`;

    const promptText = `You are an expert IELTS Speaking syllabus parser.
Extract EVERY topic and EVERY question from the chunk below (chunk ${idx + 1}/${chunks.length})${
      isAutoPart ? ' and classify each item into IELTS Speaking Part 1, Part 2, or Part 3' : ` for IELTS Speaking Part ${fixedPartNum}`
    }.
Rules:
- Preserve ALL questions accurately without skipping or inventing questions.
- Clean topic titles: remove stray leading numbering (e.g. "1.", "2.") and trailing punctuation.
- Keep sub-headings (like "1. Reasons for taking photos", "Age differences") merged inside their parent main topic rather than creating tiny broken topics.
${partSpecificRule}${existingListHint}${carryContext}

Return STRICT JSON ONLY:
{
  "items": [
    {
      "group": "Group name (e.g. PERSON or existing folder name)",
      "topic": "Clean topic title",
      "part": ${isAutoPart ? '1 or 2 or 3' : fixedPartNum},
      "questions": [
        { "prompt": "Complete English question or Cue Card prompt", "bullets": [] }
      ]
    }
  ]
}

TEXT CHUNK ${idx + 1}/${chunks.length}:
${chunkText}`;

    let items = [];
    try {
      let res = null;
      try {
        res = await invokeAi({
          apiKey,
          promptText,
          temperature: 0.1,
          maxOutputTokens: 8192,
          taskType: 'parse_exam'
        });
      } catch (_firstChunkErr) {
        // 1-shot retry before falling back to local deterministic parse for this chunk only
        res = await invokeAi({
          apiKey,
          promptText,
          temperature: 0.1,
          maxOutputTokens: 8192,
          taskType: 'parse_exam'
        });
      }
      items = Array.isArray(res?.parsed?.items)
        ? res.parsed.items
        : Array.isArray(res?.parsed?.topics)
        ? res.parsed.topics
        : [];
    } catch (_chunkAiErr) {
      // Preserve all other chunks & gracefully fallback to deterministic local parser for this chunk
      if (isAutoPart) {
        const localMulti = parseSpeakingAutoSplitMultiPart({ rawText: chunkText });
        [1, 2, 3].forEach(pNum => {
          const pk = pNum === 1 ? 'part1' : pNum === 2 ? 'part2' : 'part3';
          (localMulti?.byPart?.[pk] || []).forEach(g => {
            (g.topics || []).forEach(t => {
              items.push({
                group: g.name || carryGroup || 'GENERAL',
                topic: t.name || carryTopic || 'General',
                part: pNum,
                questions: t.questions || []
              });
            });
          });
        });
      } else {
        const localSingle = parseSpeakingAutoSplit({
          rawText: chunkText,
          partNumber: fixedPartNum
        });
        (localSingle?.groups || []).forEach(g => {
          (g.topics || []).forEach(t => {
            items.push({
              group: g.name || carryGroup || 'GENERAL',
              topic: t.name || carryTopic || 'General',
              part: fixedPartNum,
              questions: t.questions || []
            });
          });
        });
      }
    }

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const rawQs = Array.isArray(item.questions) ? item.questions : [];
      const cleanQs = rawQs
        .map((q, qIdx) => {
          const prompt = cleanLineText(typeof q === 'string' ? q : q?.prompt || q?.text || '');
          if (!prompt || prompt.length < 4 || isNoiseLine(prompt)) return null;
          const bullets = Array.isArray(q?.bullets)
            ? q.bullets.map(b => cleanLineText(b)).filter(Boolean)
            : [];
          return {
            id: `aiq_${Date.now()}_${idx}_${qIdx}_${Math.random().toString(36).slice(2, 5)}`,
            prompt,
            ...(bullets.length > 0 ? { bullets } : {})
          };
        })
        .filter(Boolean);

      if (cleanQs.length === 0) continue;

      let resolvedPartNum = fixedPartNum;
      if (isAutoPart) {
        const parsedPart = Number(item.part);
        if (parsedPart === 1 || parsedPart === 2 || parsedPart === 3) {
          resolvedPartNum = parsedPart;
        } else if (
          cleanQs.some(q => (Array.isArray(q.bullets) && q.bullets.length > 0) || PART2_CUE_START_RE.test(q.prompt))
        ) {
          resolvedPartNum = 2;
        } else {
          resolvedPartNum = carryPart || 3;
        }
      }

      const partKey = resolvedPartNum === 1 ? 'part1' : resolvedPartNum === 2 ? 'part2' : 'part3';
      const targetGroupMap = mergedByPartMaps[partKey];

      const gName = cleanLineText(item.group || carryGroup || `Nhóm 1: Part ${resolvedPartNum}`);
      const tName = cleanLineText(item.topic || item.name || carryTopic || `Topic Part ${resolvedPartNum}`)
        .replace(/^\d{1,3}[.)]\s*/, '')
        .replace(/[.:]+$/, '')
        .trim();

      carryPart = resolvedPartNum;
      carryGroup = gName;
      carryTopic = tName;

      const gKey = normalizeMatchKey(gName) || gName.toLowerCase();
      let gEntry = targetGroupMap.get(gKey);
      if (!gEntry) {
        gEntry = {
          id: `aig_${partKey}_${Date.now()}_${targetGroupMap.size}_${Math.random().toString(36).slice(2, 5)}`,
          name: gName,
          topicsMap: new Map()
        };
        targetGroupMap.set(gKey, gEntry);
      }

      const tKey = normalizeMatchKey(tName) || tName.toLowerCase();
      let tEntry = gEntry.topicsMap.get(tKey);
      if (!tEntry) {
        tEntry = {
          id: `ait_${partKey}_${Date.now()}_${gEntry.topicsMap.size}_${Math.random().toString(36).slice(2, 5)}`,
          name: tName,
          questions: [],
          seenPrompts: new Set()
        };
        gEntry.topicsMap.set(tKey, tEntry);
      }

      for (const qObj of cleanQs) {
        const pKey = qObj.prompt.toLowerCase();
        if (tEntry.seenPrompts.has(pKey)) continue;
        tEntry.seenPrompts.add(pKey);
        tEntry.questions.push(qObj);
      }
    }
  }

  const finalizeMap = (map) =>
    Array.from(map.values())
      .map(g => ({
        id: g.id,
        name: g.name,
        topics: Array.from(g.topicsMap.values())
          .map(({ seenPrompts: _omit, ...rest }) => rest)
          .filter(t => t.questions.length > 0)
      }))
      .filter(g => g.topics.length > 0);

  const byPart = {
    part1: finalizeMap(mergedByPartMaps.part1),
    part2: finalizeMap(mergedByPartMaps.part2),
    part3: finalizeMap(mergedByPartMaps.part3)
  };

  const singlePartKey = fixedPartNum === 1 ? 'part1' : fixedPartNum === 2 ? 'part2' : 'part3';
  const finalGroups = isAutoPart
    ? [...byPart.part1, ...byPart.part2, ...byPart.part3]
    : byPart[singlePartKey];

  const totalTopics = finalGroups.reduce((s, g) => s + g.topics.length, 0);
  const totalQuestions = finalGroups.reduce(
    (s, g) => s + g.topics.reduce((qs, t) => qs + t.questions.length, 0),
    0
  );

  return {
    groups: finalGroups,
    byPart,
    totalTopics,
    totalQuestions
  };
}
