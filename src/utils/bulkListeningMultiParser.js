import { readZipEntries } from './wordImportHelpers.js';
import {
  applyAnswerKeyTextToQuestions,
  parseAnswerKeyText,
  parseExplicitNumberedToken
} from './clozeHelpers.js';
import { countExamQuestionSlots } from './examUiHelpers.js';

const TEXT_DECODER_UTF8 = new TextDecoder('utf-8', { fatal: false });

const IMAGE_EXT_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp'
};

function uint8ToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function decodeXmlEntities(str = '') {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    });
}

function extractInlineTextFromXmlFragment(xmlFragment = '') {
  const withBreaks = String(xmlFragment || '')
    .replace(/<w:tab\b[^>]*\/>/g, '  ')
    .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n');
  const runs = withBreaks.match(/<w:t(?:\s+[^>]*)?>[\s\S]*?<\/w:t>|\n/g) || [];
  if (runs.length === 0) return '';
  const text = runs
    .map(tok => {
      if (tok === '\n') return '\n';
      return decodeXmlEntities(tok.replace(/^<w:t(?:\s+[^>]*)?>/, '').replace(/<\/w:t>$/, ''));
    })
    .join('');
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/\u2003|\u2002/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{3,}/g, '  ')
    .trim();
}

function extractImageRidsFromXmlFragment(xmlFragment = '') {
  const rids = [];
  const seen = new Set();
  const blipRegex = /<(?:a:blip|v:imagedata)\b[^>]*\br:(?:embed|id)="([^"]+)"/gi;
  let m;
  while ((m = blipRegex.exec(xmlFragment)) !== null) {
    const rid = m[1];
    if (rid && !seen.has(rid)) {
      seen.add(rid);
      rids.push(rid);
    }
  }
  return rids;
}

/**
 * Walks top-level <w:p> and <w:tbl> nodes inside <w:body> (handling nested tags cleanly)
 * in exact document order so text, tables, and embedded images stay anchored together.
 */
function extractTopLevelBodyNodes(bodyXml = '') {
  const nodes = [];
  let pos = 0;
  const len = bodyXml.length;

  while (pos < len) {
    const nextP = bodyXml.indexOf('<w:p', pos);
    const nextTbl = bodyXml.indexOf('<w:tbl', pos);
    let start = -1;
    let tagName = '';

    const isValidTagBoundary = (idx, name) => {
      if (idx < 0) return false;
      const ch = bodyXml[idx + 1 + name.length];
      return ch === '>' || ch === ' ' || ch === '/' || ch === '\t' || ch === '\n' || ch === '\r';
    };

    const validP = isValidTagBoundary(nextP, 'w:p') ? nextP : -1;
    const validTbl = isValidTagBoundary(nextTbl, 'w:tbl') ? nextTbl : -1;

    if (validP >= 0 && (validTbl < 0 || validP < validTbl)) {
      start = validP;
      tagName = 'w:p';
    } else if (validTbl >= 0) {
      start = validTbl;
      tagName = 'w:tbl';
    } else {
      break;
    }

    // Check self-closing <w:p/> or <w:p .../>
    const firstGt = bodyXml.indexOf('>', start);
    if (firstGt < 0) break;
    if (bodyXml[firstGt - 1] === '/') {
      pos = firstGt + 1;
      continue;
    }

    // Match balanced nested <w:p> or <w:tbl>
    const openToken = `<${tagName}`;
    const closeToken = `</${tagName}>`;
    let depth = 1;
    let scan = firstGt + 1;
    let end = -1;

    while (scan < len && depth > 0) {
      const nextOpen = bodyXml.indexOf(openToken, scan);
      const nextClose = bodyXml.indexOf(closeToken, scan);
      if (nextClose < 0) break;

      if (nextOpen >= 0 && nextOpen < nextClose && isValidTagBoundary(nextOpen, tagName)) {
        const openGt = bodyXml.indexOf('>', nextOpen);
        if (openGt >= 0 && bodyXml[openGt - 1] !== '/') {
          depth += 1;
        }
        scan = openGt >= 0 ? openGt + 1 : nextOpen + openToken.length;
      } else {
        depth -= 1;
        end = nextClose + closeToken.length;
        scan = end;
      }
    }

    if (end < 0) break;
    nodes.push({ kind: tagName === 'w:tbl' ? 'table' : 'paragraph', xml: bodyXml.slice(start, end) });
    pos = end;
  }

  return nodes;
}

function createDocxNumberingTracker(numberingXml = '', stylesXml = '') {
  const hasNumberingXml = Boolean(String(numberingXml || '').trim());
  const abstractLevels = new Map();
  const numDefinitions = new Map();
  const styleNumPr = new Map();

  if (hasNumberingXml) {
    const absMatches = numberingXml.match(/<w:abstractNum\b[^>]*>[\s\S]*?<\/w:abstractNum>/g) || [];
    for (const absXml of absMatches) {
      const aidM = /\bw:abstractNumId="([^"]+)"/.exec(absXml);
      if (!aidM) continue;
      const lvlMap = new Map();
      const lvlMatches = absXml.match(/<w:lvl\b[^>]*>[\s\S]*?<\/w:lvl>/g) || [];
      for (const lvlXml of lvlMatches) {
        const ilvlM = /\bw:ilvl="(\d+)"/.exec(lvlXml);
        if (!ilvlM) continue;
        const startM = /<w:start\b[^>]*\bw:val="(\d+)"/.exec(lvlXml);
        const fmtM = /<w:numFmt\b[^>]*\bw:val="([^"]+)"/.exec(lvlXml);
        lvlMap.set(Number(ilvlM[1]), {
          start: startM ? Number(startM[1]) : 1,
          numFmt: fmtM ? fmtM[1] : 'decimal'
        });
      }
      abstractLevels.set(aidM[1], lvlMap);
    }

    const numMatches = numberingXml.match(/<w:num\b[^>]*>[\s\S]*?<\/w:num>/g) || [];
    for (const numXml of numMatches) {
      const nidM = /\bw:numId="([^"]+)"/.exec(numXml);
      const aidM = /<w:abstractNumId\b[^>]*\bw:val="([^"]+)"/.exec(numXml);
      if (!nidM || !aidM) continue;
      const overrides = new Map();
      const ovMatches = numXml.match(/<w:lvlOverride\b[^>]*>[\s\S]*?<\/w:lvlOverride>/g) || [];
      for (const ovXml of ovMatches) {
        const ilvlM = /\bw:ilvl="(\d+)"/.exec(ovXml);
        if (!ilvlM) continue;
        const startOvM = /<w:startOverride\b[^>]*\bw:val="(\d+)"/.exec(ovXml);
        const fmtOvM = /<w:numFmt\b[^>]*\bw:val="([^"]+)"/.exec(ovXml);
        overrides.set(Number(ilvlM[1]), {
          startOverride: startOvM ? Number(startOvM[1]) : null,
          numFmt: fmtOvM ? fmtOvM[1] : null
        });
      }
      numDefinitions.set(nidM[1], { abstractNumId: aidM[1], overrides });
    }
  }

  if (stylesXml) {
    const styleMatches = stylesXml.match(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g) || [];
    for (const stXml of styleMatches) {
      const sidM = /\bw:styleId="([^"]+)"/.exec(stXml);
      if (!sidM) continue;
      const numPrM = /<w:numPr\b[^>]*>[\s\S]*?<\/w:numPr>/.exec(stXml);
      if (!numPrM) continue;
      const nidM = /<w:numId\b[^>]*\bw:val="([^"]+)"/.exec(numPrM[0]);
      if (!nidM) continue;
      const ilvlM = /<w:ilvl\b[^>]*\bw:val="(\d+)"/.exec(numPrM[0]);
      styleNumPr.set(sidM[1], {
        numId: nidM[1],
        ilvl: ilvlM ? Number(ilvlM[1]) : 0
      });
    }
  }

  const counters = new Map();

  const resolveParagraphListNumber = (pXml = '') => {
    const openEnd = pXml.indexOf('>');
    if (openEnd < 0) return null;
    const afterOpen = pXml.slice(openEnd + 1);
    const pPrMatch = /^\s*<w:pPr\b[^>]*>([\s\S]*?)<\/w:pPr>/.exec(afterOpen);
    if (!pPrMatch) return null;
    const pPrXml = pPrMatch[1];

    let numId = null;
    let ilvl = 0;

    const numPrMatch = /<w:numPr\b[^>]*>([\s\S]*?)<\/w:numPr>/.exec(pPrXml);
    if (numPrMatch) {
      const nidM = /<w:numId\b[^>]*\bw:val="([^"]+)"/.exec(numPrMatch[1]);
      if (nidM) numId = nidM[1];
      const ilvlM = /<w:ilvl\b[^>]*\bw:val="(\d+)"/.exec(numPrMatch[1]);
      if (ilvlM) ilvl = Number(ilvlM[1]);
    } else {
      const pStyleM = /<w:pStyle\b[^>]*\bw:val="([^"]+)"/.exec(pPrXml);
      if (pStyleM && styleNumPr.has(pStyleM[1])) {
        const inherited = styleNumPr.get(pStyleM[1]);
        numId = inherited.numId;
        ilvl = inherited.ilvl;
      }
    }

    if (!numId || numId === '0') return null;

    let numFmt = 'decimal';
    let startVal = 1;
    if (hasNumberingXml) {
      const def = numDefinitions.get(numId);
      if (!def) return null;
      const absLvl = abstractLevels.get(def.abstractNumId)?.get(ilvl);
      const ov = def.overrides.get(ilvl);
      numFmt = ov?.numFmt || absLvl?.numFmt || '';
      if (numFmt !== 'decimal' && numFmt !== 'decimalZero') {
        return null;
      }
      startVal = ov?.startOverride ?? absLvl?.start ?? 1;
    }

    const key = `${numId}:${ilvl}`;
    const nextVal = counters.has(key) ? counters.get(key) + 1 : startVal;
    counters.set(key, nextVal);
    // Reset any deeper sub-level counters under this same numId
    for (const existingKey of Array.from(counters.keys())) {
      if (existingKey.startsWith(`${numId}:`)) {
        const existingLvl = Number(existingKey.slice(numId.length + 1));
        if (Number.isFinite(existingLvl) && existingLvl > ilvl) {
          counters.delete(existingKey);
        }
      }
    }

    return { listNumber: nextVal, listNumId: numId, listIlvl: ilvl };
  };

  return { resolveParagraphListNumber };
}

function formatNumberedParagraphText(text = '', listMeta = null) {
  const clean = String(text || '').trim();
  if (!clean || !listMeta || !Number.isInteger(listMeta.listNumber)) return clean;
  const alreadyPrefixed = new RegExp(`^${listMeta.listNumber}\\s*[.):]`);
  return alreadyPrefixed.test(clean) ? clean : `${listMeta.listNumber}. ${clean}`;
}

function parseDocxTableXml(tableXml = '', numberingTracker = null) {
  const rows = [];
  const rowMatches = tableXml.match(/<w:tr(?:\s+[^>]*)?>[\s\S]*?<\/w:tr>/g) || [];
  const imageRids = [];

  for (const rowXml of rowMatches) {
    const cellMatches = rowXml.match(/<w:tc(?:\s+[^>]*)?>[\s\S]*?<\/w:tc>/g) || [];
    const cells = [];
    for (const cellXml of cellMatches) {
      const pMatches = cellXml.match(/<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g) || [cellXml];
      const cellParts = [];
      for (const pXml of pMatches) {
        const rawT = extractInlineTextFromXmlFragment(pXml);
        if (rawT) {
          const listMeta = numberingTracker ? numberingTracker.resolveParagraphListNumber(pXml) : null;
          cellParts.push(formatNumberedParagraphText(rawT, listMeta));
        }
        const rids = extractImageRidsFromXmlFragment(pXml);
        rids.forEach(r => imageRids.push(r));
      }
      cells.push(cellParts.join('\n').trim());
    }
    if (cells.some(c => c.length > 0)) {
      rows.push(cells);
    }
  }
  return { rows, imageRids };
}

/**
 * Extracts ordered text, table, and inline-image blocks from a .docx File or ArrayBuffer.
 * Preserves the exact document position of embedded images (Map/Diagram or scanned Answer Key tables).
 */
export async function extractOrderedDocxBlocks(fileOrBuffer, fileName = 'document.docx') {
  const buffer =
    fileOrBuffer instanceof ArrayBuffer
      ? fileOrBuffer
      : fileOrBuffer instanceof Uint8Array
      ? fileOrBuffer.buffer.slice(fileOrBuffer.byteOffset, fileOrBuffer.byteOffset + fileOrBuffer.byteLength)
      : await fileOrBuffer.arrayBuffer();

  const entries = await readZipEntries(buffer);
  const byLowerPath = new Map(entries.map(e => [e.path.toLowerCase(), e]));

  const docEntry = byLowerPath.get('word/document.xml');
  if (!docEntry) {
    throw new Error(`File "${fileName}" không chứa word/document.xml hợp lệ.`);
  }

  const docXml = TEXT_DECODER_UTF8.decode(await docEntry.getBytes());
  const relEntry = byLowerPath.get('word/_rels/document.xml.rels');
  const relXml = relEntry ? TEXT_DECODER_UTF8.decode(await relEntry.getBytes()) : '';
  const numberingEntry = byLowerPath.get('word/numbering.xml');
  const numberingXml = numberingEntry ? TEXT_DECODER_UTF8.decode(await numberingEntry.getBytes()) : '';
  const stylesEntry = byLowerPath.get('word/styles.xml');
  const stylesXml = stylesEntry ? TEXT_DECODER_UTF8.decode(await stylesEntry.getBytes()) : '';
  const numberingTracker = createDocxNumberingTracker(numberingXml, stylesXml);

  // Map rId -> normalized word/media/* path
  const ridToTarget = new Map();
  const relTagRegex = /<Relationship\b[^>]*>/gi;
  let relMatch;
  while ((relMatch = relTagRegex.exec(relXml)) !== null) {
    const tag = relMatch[0];
    const idM = /\bId="([^"]+)"/i.exec(tag);
    const tgtM = /\bTarget="([^"]+)"/i.exec(tag);
    if (!idM || !tgtM) continue;
    let target = tgtM[1].replace(/\\/g, '/').replace(/^\.\//, '');
    if (target.startsWith('/')) target = target.slice(1);
    else if (!target.toLowerCase().startsWith('word/')) target = `word/${target.replace(/^\.\.\//, '')}`;
    ridToTarget.set(idM[1], target.toLowerCase());
  }

  // Load media images lazily by normalized path
  const loadedMediaCache = new Map();
  const loadMediaByRid = async (rid) => {
    const targetPath = ridToTarget.get(rid);
    if (!targetPath) return null;
    if (loadedMediaCache.has(targetPath)) return loadedMediaCache.get(targetPath);
    const mediaEntry = byLowerPath.get(targetPath);
    if (!mediaEntry) return null;
    const ext = (mediaEntry.baseName.split('.').pop() || '').toLowerCase();
    const mime = IMAGE_EXT_MIME[ext];
    if (!mime) return null;
    try {
      const imgBytes = await mediaEntry.getBytes();
      if (!imgBytes || imgBytes.byteLength < 64) return null;
      const obj = {
        rId: rid,
        path: mediaEntry.path,
        name: mediaEntry.baseName,
        mimeType: mime,
        byteSize: imgBytes.byteLength,
        dataUrl: `data:${mime};base64,${uint8ToBase64(imgBytes)}`
      };
      loadedMediaCache.set(targetPath, obj);
      return obj;
    } catch {
      return null;
    }
  };

  const bodyMatch = /<w:body(?:\s+[^>]*)?>([\s\S]*?)<\/w:body>/i.exec(docXml);
  const bodyXml = bodyMatch ? bodyMatch[1] : docXml;
  const topNodes = extractTopLevelBodyNodes(bodyXml);

  const blocks = [];
  const allImages = [];
  const rawTextLines = [];

  for (const node of topNodes) {
    if (node.kind === 'paragraph') {
      const rawText = extractInlineTextFromXmlFragment(node.xml);
      const rids = extractImageRidsFromXmlFragment(node.xml);
      if (rawText) {
        const listMeta = numberingTracker.resolveParagraphListNumber(node.xml);
        const text = formatNumberedParagraphText(rawText, listMeta);
        blocks.push(
          listMeta
            ? {
                type: 'text',
                text,
                rawText,
                isNumberedListItem: true,
                listNumber: listMeta.listNumber,
                listNumId: listMeta.listNumId
              }
            : { type: 'text', text }
        );
        rawTextLines.push(text);
      }
      for (const rid of rids) {
        const img = await loadMediaByRid(rid);
        if (img) {
          blocks.push({ type: 'image', ...img });
          allImages.push(img);
        }
      }
    } else if (node.kind === 'table') {
      const { rows, imageRids } = parseDocxTableXml(node.xml, numberingTracker);
      if (rows.length > 0) {
        const maxCols = Math.max(...rows.map(r => r.length));
        const tableLines =
          maxCols <= 1
            ? rows.map(r => r[0] || '').filter(Boolean)
            : rows.map((r, rIdx) => {
                const padded = Array.from({ length: maxCols }, (_, cIdx) =>
                  String(r[cIdx] || '')
                    .replace(/\n+/g, '<br>')
                    .replace(/\|/g, '/')
                    .trim()
                );
                const line = `| ${padded.join(' | ')} |`;
                if (rIdx === 0 && rows.length >= 2) {
                  return `${line}\n| ${Array.from({ length: maxCols }, () => '---').join(' | ')} |`;
                }
                return line;
              });
        const tableText = tableLines.join('\n').trim();
        blocks.push({ type: 'table', rows, maxCols, text: tableText });
        if (tableText) rawTextLines.push(tableText);
      }
      for (const rid of imageRids) {
        const img = await loadMediaByRid(rid);
        if (img) {
          blocks.push({ type: 'image', ...img });
          allImages.push(img);
        }
      }
    }
  }

  return {
    fileName,
    blocks,
    images: allImages,
    rawText: rawTextLines.join('\n\n').trim()
  };
}

const BARE_NUMBERED_TEST_HEADER_RE =
  /^(?:(?:IELTS|CAMBRIDGE|PRACTICE|MOCK|DAILY|SUPERHOMEWORK|SHW)\s+){0,2}(?:TEST|LISTENING|EXAM|SET|ĐỀ(?:\s+NGHE)?|DE(?:\s+NGHE)?)\s*#?\d{1,3}$/i;

const NON_TEST_HEADER_PROSE_START_RE =
  /^(?:minutes?|mins?|hours?|hrs?|seconds?|secs?|times?|days?|weeks?|months?|years?|is|are|was|were|be|to|for|of|in|on|at|and|or|has|have|had|will|would|can|could|may|might|should|shall|x|%|phút|giờ|lần|ngày|tuần|tháng|năm|là|có|được|cho|của|trong|và|hoặc|nên|sẽ|phải)\b/i;

const HIGH_LISTENING_PART_RE =
  /\b(?:PART|SECTION)\s*[34]\b|\bQuestions?\s*(?:2[1-9]|3\d|40)\s*[-–—]\s*(?:30|40)\b/i;

const FRESH_FIRST_LISTENING_PART_RE =
  /^(?:PART|SECTION)\s*1\b(?:\s*[:\-–—.]?\s*(?:Questions?\s*1\b.*)?)?$/i;

function isBareNumberedTestHeader(str = '') {
  return BARE_NUMBERED_TEST_HEADER_RE.test(String(str || '').trim());
}

/**
 * Detects whether a line is a Test boundary header (e.g. "TEST 6 Millennium Office Supplies...",
 * "TEST 7", "LISTENING 1", "DAILY LISTENING 3: Topic", "EXAM 4", "ĐỀ NGHE 2",
 * "TEST Advertisement for Old Laptop", "PRACTICE TEST 2", "LISTENING TEST 3").
 * Strictly avoids matching mid-sentence uses like "17. ... used to test what visitor has learnt."
 * or prose lines like "Listening 10 minutes daily".
 */
export function matchListeningTestBoundaryHeader(rawLine = '') {
  const line = String(rawLine || '')
    .replace(/^[*#_`>\s]+|[*#_`\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!line || line.length > 140) return null;

  // Reject numbered questions or lowercase prose sentences
  if (/^\d+\s*[.):]/.test(line)) return null;
  if (/[?!]$/.test(line) && !/^TEST\b/i.test(line)) return null;

  // Pattern 1: Explicit numbered Test ("TEST 6 ...", "TEST 7", "Practice Test 4: ...", "Listening Test 1")
  const numMatch = /^(?:(?:IELTS|CAMBRIDGE|PRACTICE|MOCK|DAILY|LISTENING|SUPERHOMEWORK|SHW)\s+){0,2}TEST\s+(\d{1,3})(?:\s*[:\-–—.]?\s*(.*))?$/i.exec(
    line
  );
  if (numMatch) {
    const testNum = Number(numMatch[1]);
    const subtitle = String(numMatch[2] || '').trim();
    // Avoid matching stray sentences like "Test 1 is easier than test 2..."
    if (subtitle.length > 105) return null;
    if (subtitle && NON_TEST_HEADER_PROSE_START_RE.test(subtitle) && !/^[:\-–—]/.test(subtitle)) return null;
    return {
      testNumber: testNum,
      title: subtitle ? `TEST ${testNum} ${subtitle}` : `TEST ${testNum}`,
      shortTitle: subtitle || `TEST ${testNum}`
    };
  }

  // Pattern 1b: Explicit numbered non-"TEST" headers ("LISTENING 1", "DAILY LISTENING 3: Topic", "EXAM 4", "SET 1", "ĐỀ NGHE 2")
  const altNumMatch = /^(?:(?:IELTS|CAMBRIDGE|PRACTICE|MOCK|DAILY|SUPERHOMEWORK|SHW)\s+){0,2}(LISTENING|EXAM|SET|ĐỀ(?:\s+NGHE)?|DE(?:\s+NGHE)?)\s*#?(\d{1,3})(?:\s*([:\-–—.])\s*(.*)|\s+(.*))?$/i.exec(
    line
  );
  if (altNumMatch) {
    const rawPrefix = altNumMatch[1].replace(/\s+/g, ' ').trim().toUpperCase();
    const testNum = Number(altNumMatch[2]);
    const sep = altNumMatch[3] || '';
    const subtitle = String(altNumMatch[4] ?? altNumMatch[5] ?? '').trim();
    if (subtitle.length > 105) return null;
    if (subtitle) {
      // Reject prose/time/unit continuations such as "Listening 10 minutes daily" or "Listening 2 is harder."
      if (!sep && (NON_TEST_HEADER_PROSE_START_RE.test(subtitle) || /^[a-zà-ỹ]/.test(subtitle))) {
        return null;
      }
      if (/\.$/.test(subtitle) && /[a-zà-ỹ]{3,}\s+[a-zà-ỹ]{3,}\.$/.test(subtitle)) {
        return null;
      }
    }
    return {
      testNumber: testNum,
      title: subtitle ? `${rawPrefix} ${testNum} ${subtitle}` : `${rawPrefix} ${testNum}`,
      shortTitle: subtitle || `${rawPrefix} ${testNum}`
    };
  }

  // Pattern 2: Unnumbered titled Test ("TEST Advertisement for Old Laptop", "TEST THE SUNRISE HOTEL", "TEST: Holiday Plus Hotel")
  const titledMatch = /^(?:(?:IELTS|LISTENING)\s+)?TEST(?:\s*[:\-–—]\s*|\s+)([A-Z0-9][^\n]{2,115})$/.exec(line);
  if (titledMatch) {
    const rest = titledMatch[1].trim();
    // Avoid generic boilerplate instructions ("Test booklet", "Test instructions", "TEST FORMAT")
    if (/^(?:booklet|instructions?|format|overview|answers? only|script|transcript|audio)$/i.test(rest)) {
      return null;
    }
    return {
      testNumber: null,
      title: `TEST ${rest}`,
      shortTitle: rest
    };
  }

  return null;
}

function detectListeningPartIndexHint(line = '') {
  const clean = String(line || '').trim();
  const pMatch = /\b(?:PART|SECTION)\s*([1-4])\b/i.exec(clean);
  if (pMatch) return Number(pMatch[1]) - 1;
  const qRange = /\bQuestions?\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\b/i.exec(clean);
  if (qRange) {
    const start = Number(qRange[1]);
    if (start >= 1 && start <= 10) return 0;
    if (start >= 11 && start <= 20) return 1;
    if (start >= 21 && start <= 30) return 2;
    if (start >= 31 && start <= 40) return 3;
  }
  return null;
}

function inferTitleFromListeningContent(rawText = '', fallbackTitle = 'Listening Test') {
  const lines = String(rawText || '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 12)) {
    const hdr = matchListeningTestBoundaryHeader(line);
    if (hdr && hdr.shortTitle && !isBareNumberedTestHeader(hdr.shortTitle)) {
      return hdr.title;
    }
  }
  for (const line of lines.slice(0, 14)) {
    if (
      line.length >= 6 &&
      line.length <= 95 &&
      !/^(?:PART|SECTION)\s*[1-4]\b/i.test(line) &&
      !/^Questions?\s+\d+/i.test(line) &&
      !/^Write\s+(?:NO\s+MORE|ONE\s+WORD)/i.test(line) &&
      !/^Complete\s+the\b/i.test(line) &&
      !/^Choose\s+(?:the|TWO|THREE|FOUR|FIVE|SIX)\b/i.test(line) &&
      !/^Label\s+the\b/i.test(line) &&
      !/^Match\s+/i.test(line) &&
      !/^Example\b/i.test(line) &&
      !isBareNumberedTestHeader(line) &&
      !/^\d+\s*[.)]/.test(line)
    ) {
      return line;
    }
  }
  return fallbackTitle;
}

/**
 * Splits an ordered .docx Listening block list into 1 or more separate Listening Test segments.
 * Preserves embedded Map/Diagram images anchored to the exact Test & Part they appear in.
 * Also supports headerless multi-test docs via Part/Section 3-4 -> Part/Section 1 cycle resets.
 */
export function splitMultiTestListeningDocxBlocks(blocks = [], fallbackFileName = 'Listening.docx') {
  const cleanBaseName = String(fallbackFileName || 'Listening')
    .replace(/\.(?:docx?|pdf)$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();

  const segments = [];
  let current = null;
  let currentPartHint = 0;
  let recentTextLines = [];

  const ensureCurrent = (headerInfo = null) => {
    if (!current) {
      current = {
        index: segments.length,
        testNumber: headerInfo?.testNumber ?? null,
        headerTitle: headerInfo?.title || '',
        shortTitle: headerInfo?.shortTitle || '',
        textChunks: [],
        images: [],
        seenHighPart: false
      };
      currentPartHint = 0;
      recentTextLines = [];
    }
  };

  for (const blk of Array.isArray(blocks) ? blocks : []) {
    if (blk.type === 'text' || blk.type === 'table') {
      const subLines = String(blk.text || '').split('\n');
      for (const rawLine of subLines) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;

        const hdr = matchListeningTestBoundaryHeader(trimmed);
        if (hdr) {
          // Start a new test segment if current already has content
          if (current && (current.textChunks.join('\n').length >= 120 || current.images.length > 0)) {
            segments.push(current);
            current = null;
          }
          ensureCurrent(hdr);
          if (!current.headerTitle) {
            current.headerTitle = hdr.title;
            current.shortTitle = hdr.shortTitle;
            current.testNumber = hdr.testNumber;
          }
          current.textChunks.push(trimmed);
          recentTextLines.push(trimmed);
          if (recentTextLines.length > 8) recentTextLines.shift();
          continue;
        }

        // Cycle-reset fallback for headerless multi-test docs (Section 3/4 -> fresh Section 1)
        if (
          current &&
          current.seenHighPart &&
          FRESH_FIRST_LISTENING_PART_RE.test(trimmed) &&
          current.textChunks.join('\n').length >= 200
        ) {
          segments.push(current);
          current = null;
        }

        ensureCurrent(null);
        if (HIGH_LISTENING_PART_RE.test(trimmed)) {
          current.seenHighPart = true;
        }
        const pHint = detectListeningPartIndexHint(trimmed);
        if (pHint !== null) currentPartHint = pHint;
        current.textChunks.push(trimmed);
        recentTextLines.push(trimmed);
        if (recentTextLines.length > 8) recentTextLines.shift();
      }
    } else if (blk.type === 'image' && blk.dataUrl) {
      ensureCurrent(null);
      current.images.push({
        name: blk.name || `image-${current.images.length + 1}.png`,
        mimeType: blk.mimeType || 'image/png',
        byteSize: blk.byteSize || 0,
        dataUrl: blk.dataUrl,
        partIndexHint: currentPartHint,
        nearText: recentTextLines.slice(-4).join(' | ')
      });
    }
  }

  if (current && (current.textChunks.length > 0 || current.images.length > 0)) {
    segments.push(current);
  }

  return segments.map((seg, idx) => {
    const rawText = seg.textChunks.join('\n').trim();
    const fallbackTitle =
      segments.length > 1
        ? `${cleanBaseName} - Test ${idx + 1}`
        : cleanBaseName || `Listening Practice ${idx + 1}`;
    let finalTitle = seg.headerTitle || '';
    if (!finalTitle || isBareNumberedTestHeader(finalTitle)) {
      const inferred = inferTitleFromListeningContent(rawText, '');
      if (inferred && !isBareNumberedTestHeader(inferred)) {
        finalTitle = finalTitle ? `${finalTitle} - ${inferred}` : inferred;
      } else {
        finalTitle = finalTitle || fallbackTitle;
      }
    }
    return {
      index: idx,
      testNumber: seg.testNumber,
      title: finalTitle.trim().slice(0, 140),
      rawText,
      images: seg.images
    };
  });
}

/**
 * Splits extracted PDF pageTexts (`[{ pageNumber, text }]`) into 1 or more Listening Test slices,
 * accurately handling mid-page test starts (e.g. TEST 9 starting halfway down page 13 right under TEST 8 Q40)
 * as well as non-"TEST" headers ("LISTENING 1..5") and headerless Section 3/4 -> Section 1 cycle resets.
 */
export function splitMultiTestListeningPdfPages(pageTexts = [], fallbackFileName = 'Listening.pdf') {
  const pages = Array.isArray(pageTexts) ? pageTexts : [];
  const cleanBaseName = String(fallbackFileName || 'Listening')
    .replace(/\.pdf$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();

  const segments = [];
  let current = null;

  const ensureCurrent = (pageNum, headerInfo = null) => {
    if (!current) {
      current = {
        index: segments.length,
        testNumber: headerInfo?.testNumber ?? null,
        headerTitle: headerInfo?.title || '',
        shortTitle: headerInfo?.shortTitle || '',
        startPage: pageNum,
        endPage: pageNum,
        pageNumbersSet: new Set([pageNum]),
        lines: [],
        seenHighPart: false
      };
    }
  };

  for (const pt of pages) {
    const pageNum = Math.max(1, Number(pt?.pageNumber) || 1);
    const lines = String(pt?.text || '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);

    for (const line of lines) {
      const hdr = matchListeningTestBoundaryHeader(line);
      if (hdr) {
        if (current && current.lines.join('\n').length >= 160) {
          segments.push(current);
          current = null;
        }
        ensureCurrent(pageNum, hdr);
        if (!current.headerTitle) {
          current.headerTitle = hdr.title;
          current.shortTitle = hdr.shortTitle;
          current.testNumber = hdr.testNumber;
        }
        current.pageNumbersSet.add(pageNum);
        current.endPage = Math.max(current.endPage, pageNum);
        current.lines.push(`[Page ${pageNum}] ${line}`);
        continue;
      }

      // Cycle-reset fallback for headerless multi-test PDFs (Section 3/4 -> fresh Section 1)
      if (
        current &&
        current.seenHighPart &&
        FRESH_FIRST_LISTENING_PART_RE.test(line) &&
        current.lines.join('\n').length >= 200
      ) {
        segments.push(current);
        current = null;
      }

      ensureCurrent(pageNum, null);
      if (HIGH_LISTENING_PART_RE.test(line)) {
        current.seenHighPart = true;
      }
      current.pageNumbersSet.add(pageNum);
      current.endPage = Math.max(current.endPage, pageNum);
      current.lines.push(line);
    }
  }

  if (current && current.lines.length > 0) {
    segments.push(current);
  }

  return segments.map((seg, idx) => {
    const rawText = seg.lines.join('\n').trim();
    const pageNumbers = Array.from(seg.pageNumbersSet).sort((a, b) => a - b);
    const fallbackTitle =
      segments.length > 1
        ? `${cleanBaseName} - Test ${idx + 1}`
        : cleanBaseName || `Listening Practice ${idx + 1}`;
    let finalTitle = seg.headerTitle || '';
    if (!finalTitle || isBareNumberedTestHeader(finalTitle)) {
      const inferred = inferTitleFromListeningContent(rawText.replace(/^\[Page \d+\]\s*/gm, ''), '');
      if (inferred && !isBareNumberedTestHeader(inferred)) {
        finalTitle = finalTitle ? `${finalTitle} - ${inferred}` : inferred;
      } else {
        finalTitle = finalTitle || fallbackTitle;
      }
    }
    return {
      index: idx,
      testNumber: seg.testNumber,
      title: finalTitle.trim().slice(0, 140),
      startPage: pageNumbers[0] || 1,
      endPage: pageNumbers[pageNumbers.length - 1] || 1,
      pageNumbers,
      rawText
    };
  });
}

// ==========================================
// BUNDLED MULTI-FORMAT ANSWER KEY PARSER
// (.docx with mixed text + embedded image tables, .xlsx, .csv, .txt, .pdf, image)
// ==========================================

function formatAnswerMapToKeyText(ansMap) {
  return Array.from(ansMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([num, ans]) => `${num}. ${ans}`)
    .join('\n');
}

function parseColumnIndexFromCellRef(cellRef = '') {
  const m = /^([A-Z]+)/i.exec(String(cellRef || ''));
  if (!m) return -1;
  const letters = m[1].toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

/**
 * Pure-browser XLSX sheet reader reusing readZipEntries (no heavy Node-only dependencies).
 * Returns [{ sheetName, rows: string[][] }]
 */
export async function extractXlsxSheetsFromBuffer(fileOrBuffer) {
  const buffer =
    fileOrBuffer instanceof ArrayBuffer
      ? fileOrBuffer
      : fileOrBuffer instanceof Uint8Array
      ? fileOrBuffer.buffer.slice(fileOrBuffer.byteOffset, fileOrBuffer.byteOffset + fileOrBuffer.byteLength)
      : await fileOrBuffer.arrayBuffer();

  const entries = await readZipEntries(buffer);
  const byLower = new Map(entries.map(e => [e.path.toLowerCase(), e]));

  // Shared strings table
  const sharedStrings = [];
  const ssEntry = byLower.get('xl/sharedstrings.xml');
  if (ssEntry) {
    const ssXml = TEXT_DECODER_UTF8.decode(await ssEntry.getBytes());
    const siMatches = ssXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/gi) || [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t(?:\s+[^>]*)?>[\s\S]*?<\/t>/gi) || [];
      const joined = tMatches
        .map(t => decodeXmlEntities(t.replace(/^<t(?:\s+[^>]*)?>/i, '').replace(/<\/t>$/i, '')))
        .join('');
      sharedStrings.push(joined.trim());
    }
  }

  // Resolve sheet names & target paths from workbook.xml + workbook.xml.rels
  const wbEntry = byLower.get('xl/workbook.xml');
  const wbRelEntry = byLower.get('xl/_rels/workbook.xml.rels');
  const relMap = new Map();
  if (wbRelEntry) {
    const relXml = TEXT_DECODER_UTF8.decode(await wbRelEntry.getBytes());
    const relRegex = /<Relationship\b[^>]*>/gi;
    let m;
    while ((m = relRegex.exec(relXml)) !== null) {
      const tag = m[0];
      const idM = /\bId="([^"]+)"/i.exec(tag);
      const tgtM = /\bTarget="([^"]+)"/i.exec(tag);
      if (idM && tgtM) {
        let tgt = tgtM[1].replace(/\\/g, '/').replace(/^\.\//, '');
        if (tgt.startsWith('/')) tgt = tgt.slice(1);
        else if (!tgt.toLowerCase().startsWith('xl/')) tgt = `xl/${tgt}`;
        relMap.set(idM[1], tgt.toLowerCase());
      }
    }
  }

  const sheetSpecs = [];
  if (wbEntry) {
    const wbXml = TEXT_DECODER_UTF8.decode(await wbEntry.getBytes());
    const shRegex = /<sheet\b[^>]*>/gi;
    let m;
    while ((m = shRegex.exec(wbXml)) !== null) {
      const tag = m[0];
      const nameM = /\bname="([^"]+)"/i.exec(tag);
      const ridM = /\br:id="([^"]+)"/i.exec(tag);
      const path = ridM ? relMap.get(ridM[1]) : '';
      if (path && byLower.has(path)) {
        sheetSpecs.push({ name: decodeXmlEntities(nameM?.[1] || `Sheet ${sheetSpecs.length + 1}`), path });
      }
    }
  }

  if (sheetSpecs.length === 0) {
    const fallbackSheets = entries
      .filter(e => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.path))
      .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
    fallbackSheets.forEach((e, idx) => {
      sheetSpecs.push({ name: `Sheet ${idx + 1}`, path: e.path.toLowerCase() });
    });
  }

  const results = [];
  for (const spec of sheetSpecs) {
    const entry = byLower.get(spec.path);
    if (!entry) continue;
    const xml = TEXT_DECODER_UTF8.decode(await entry.getBytes());
    const rowMatches = xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/gi) || [];
    const rows = [];

    for (const rowXml of rowMatches) {
      const cellMatches = rowXml.match(/<c\b[^>]*>(?:[\s\S]*?<\/c>)?|<c\b[^>]*\/>/gi) || [];
      const rowArr = [];
      for (const cellXml of cellMatches) {
        const refM = /\br="([A-Z]+\d+)"/i.exec(cellXml);
        const typeM = /\bt="([^"]+)"/i.exec(cellXml);
        const colIdx = refM ? parseColumnIndexFromCellRef(refM[1]) : rowArr.length;
        const cType = typeM ? typeM[1] : '';
        let val = '';

        if (cType === 'inlineStr') {
          const ts = cellXml.match(/<t(?:\s+[^>]*)?>[\s\S]*?<\/t>/gi) || [];
          val = ts
            .map(t => decodeXmlEntities(t.replace(/^<t(?:\s+[^>]*)?>/i, '').replace(/<\/t>$/i, '')))
            .join('');
        } else {
          const vM = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(cellXml);
          if (vM) {
            const rawV = decodeXmlEntities(vM[1]).trim();
            if (cType === 's') {
              const sIdx = Number(rawV);
              val = Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : rawV;
            } else {
              val = rawV;
            }
          }
        }
        if (colIdx >= 0) {
          while (rowArr.length <= colIdx) rowArr.push('');
          rowArr[colIdx] = String(val || '').trim();
        }
      }
      if (rowArr.some(c => c.length > 0)) {
        rows.push(rowArr);
      }
    }
    results.push({ sheetName: spec.name, rows });
  }

  return results;
}

export function parseCsvRows(csvText = '') {
  const text = String(csvText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some(c => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some(c => c.length > 0)) rows.push(row);
  }
  return rows;
}

function rowsToAnswerKeyLines(rows = []) {
  const rawRows = Array.isArray(rows) ? rows : [];
  const normalizedRows = rawRows.map(row =>
    (Array.isArray(row) ? row : []).map(c => String(c || '').trim()).filter(Boolean)
  );

  // Detect 1-column unnumbered answer table (e.g. 35..42 rows where each row has <= 1 cell, possibly with 1-3 blank rows).
  // Emitting explicit 1-based numbering preserves exact alignment for Q11..Q40 when an interior cell (e.g. Q10) is blank!
  const nonEmptyRowsCount = normalizedRows.filter(r => r.length > 0).length;
  const maxColsInAnyRow = normalizedRows.reduce((m, r) => Math.max(m, r.length), 0);
  const firstNonEmptyText = normalizedRows.find(r => r.length > 0)?.[0] || '';
  const startsWithHeaderCell = /^(?:answers?(?:\s*key)?|đáp\s*án|key|stt|no\.?|question)$/i.test(firstNonEmptyText);
  const hasExplicitLeadingNums = normalizedRows.some(
    r => r.length > 0 && /^(?:Q|Câu)?\s*\d{1,2}\s*[.):\-]\s*\S/i.test(r[0])
  );
  const hasBlankInteriorRow =
    normalizedRows.length >= 25 &&
    normalizedRows.length <= 45 &&
    nonEmptyRowsCount >= 24 &&
    normalizedRows.length - nonEmptyRowsCount >= 1 &&
    normalizedRows.length - nonEmptyRowsCount <= 4;

  if (maxColsInAnyRow === 1 && !hasExplicitLeadingNums && !startsWithHeaderCell && hasBlankInteriorRow) {
    const numberedLines = [];
    normalizedRows.forEach((nonEmpty, rIdx) => {
      if (nonEmpty.length === 0) return;
      numberedLines.push(`${rIdx + 1}. ${nonEmpty[0]}`);
    });
    return numberedLines;
  }

  const lines = [];
  for (const nonEmpty of normalizedRows) {
    if (nonEmpty.length === 0) continue;
    // Detect horizontal pairs like ["1", "Garden", "11", "B", "21", "C"]
    let pairedAll = nonEmpty.length >= 2 && nonEmpty.length % 2 === 0;
    if (pairedAll) {
      for (let i = 0; i < nonEmpty.length; i += 2) {
        if (!/^(?:Q|Câu)?\s*\d{1,2}\s*[.):\-]?$/i.test(nonEmpty[i])) {
          pairedAll = false;
          break;
        }
      }
    }
    if (pairedAll) {
      for (let i = 0; i < nonEmpty.length; i += 2) {
        const num = nonEmpty[i].replace(/\D/g, '');
        lines.push(`${num}. ${nonEmpty[i + 1]}`);
      }
      continue;
    }
    // Single row with "1 | ANSWER" or "1 | ANSWER | note"
    if (nonEmpty.length >= 2 && /^(?:Q|Câu)?\s*\d{1,2}\s*[.):\-]?$/i.test(nonEmpty[0])) {
      const num = nonEmpty[0].replace(/\D/g, '');
      lines.push(`${num}. ${nonEmpty[1]}`);
      continue;
    }
    lines.push(nonEmpty.join(' '));
  }
  return lines;
}

const ANSWER_KEY_SUBHEADER_NOISE_REGEX =
  /^(?:(?:part|section)\s*[1-4](?:\s*[:\-–—].*)?|questions?\s*\d+\s*[-–—]\s*\d+.*|answers?(?:\s*key)?|đáp\s*án(?:\s*(?:listening|reading|chi\s*tiết))?|listening(?:\s+test)?|key|stt|end\s+of\b.*|page\s+\d+.*)$/i;

function isLikelyAnswerKeyTestTitleLine(line = '') {
  const clean = String(line || '').trim();
  if (!clean || clean.length < 3 || clean.length > 140) return false;
  if (ANSWER_KEY_SUBHEADER_NOISE_REGEX.test(clean)) return false;
  if (/^\d+\s*[.):]/.test(clean)) return false;
  if (/^\d{1,2}\s+\S/.test(clean)) return false;
  if (/^[A-I](?:\s*[,/&]\s*[A-I])*$/i.test(clean)) return false;
  if (/^(?:TRUE|FALSE|YES|NO|NOT GIVEN)$/i.test(clean)) return false;
  if (/^[\d.,:/$£€%\-\s]+$/.test(clean)) return false;
  return /[a-zA-Z\u00C0-\u1EF9]{2,}/.test(clean);
}

function detectAnswerStreamItemQuestionNum(item, nextItem = null, prevExplicitNum = 0) {
  if (!item || item.kind !== 'line') return null;
  if (item.isNumberedListItem && Number.isInteger(item.listNumber) && item.listNumber > 0) {
    return item.listNumber;
  }
  const parsed = parseExplicitNumberedToken(item.text);
  if (parsed) {
    return parsed.kind === 'range' ? parsed.startNum : parsed.num;
  }
  // Compact digit-led dot like "1.1995" or "16.1422" when immediately followed by N+1 or continuing prev+1
  const compactDot = item.text.match(/^(\d{1,3})\.(\d.*)$/);
  if (compactDot) {
    const cand = Number(compactDot[1]);
    if (cand >= 1 && cand <= 45) {
      if (prevExplicitNum > 0 && cand === prevExplicitNum + 1) return cand;
      if (nextItem?.kind === 'line') {
        const nextParsed = parseExplicitNumberedToken(nextItem.text);
        const nextCompact = nextItem.text.match(/^(\d{1,3})\.(\d.*)$/);
        const nextNum = nextParsed
          ? (nextParsed.kind === 'range' ? nextParsed.startNum : nextParsed.num)
          : nextCompact
          ? Number(nextCompact[1])
          : null;
        if (nextNum === cand + 1) return cand;
      }
    }
  }
  // Space-separated "1 JAMIESON" .. "40 GRAVITY" when followed by N+1 or continuing prev+1
  const spaceNum = item.text.match(/^(\d{1,2})\s+(\S.*)$/);
  if (spaceNum) {
    const cand = Number(spaceNum[1]);
    if (cand >= 1 && cand <= 45) {
      if (prevExplicitNum > 0 && cand === prevExplicitNum + 1) return cand;
      if (nextItem?.kind === 'line') {
        const nextM = nextItem.text.match(/^(\d{1,2})(?:\s*[.):]|\s+)\S/);
        if (nextM && Number(nextM[1]) === cand + 1) return cand;
      }
    }
  }
  return null;
}

/**
 * Splits a stream of answer-key blocks (from .docx, .txt, .csv, .xlsx) into per-Test answer bundles.
 * Supports explicit "TEST ..." headings, plain non-"TEST" titles (e.g. "Job Application Form" before "1. ..."),
 * question-number resets (40 -> 1), Word <w:numPr> auto-numbered lists, and embedded scanned tables via OCR.
 */
export async function parseMultiTestAnswerKeyBlocks(
  blocks = [],
  { fallbackTitle = 'Answer Key', ocrImageFn = null } = {}
) {
  // Flatten blocks into an ordered stream of lines & images for lookahead boundary detection
  // Preserve `fromTable` + `tableBlockIndex` so .docx headings outside answer tables split multi-test files cleanly!
  const items = [];
  let tableBlockCounter = 0;
  for (const blk of Array.isArray(blocks) ? blocks : []) {
    if (blk.type === 'table' && Array.isArray(blk.rows)) {
      const tableLines = rowsToAnswerKeyLines(blk.rows);
      const tIdx = tableBlockCounter;
      tableBlockCounter += 1;
      for (const line of tableLines) {
        const trimmed = String(line || '').trim();
        if (trimmed) {
          items.push({
            kind: 'line',
            text: trimmed,
            isNumberedListItem: false,
            listNumber: null,
            fromTable: true,
            tableBlockIndex: tIdx
          });
        }
      }
    } else if (blk.type === 'text') {
      const rawLines = String(blk.text || '').split('\n');
      rawLines.forEach((line, lineIdx) => {
        const trimmed = String(line || '').trim();
        if (!trimmed) return;
        items.push({
          kind: 'line',
          text: trimmed,
          isNumberedListItem: Boolean(blk.isNumberedListItem && lineIdx === 0),
          listNumber: blk.isNumberedListItem && lineIdx === 0 ? blk.listNumber ?? null : null,
          fromTable: false,
          tableBlockIndex: -1
        });
      });
    } else if (blk.type === 'image' && blk.dataUrl) {
      items.push({ kind: 'image', block: blk, fromTable: false, tableBlockIndex: -1 });
    }
  }

  const sections = [];
  let current = null;
  let currentMaxExplicitNum = 0;

  const flushCurrent = () => {
    if (current && (current.lines.length > 0 || current.images.length > 0)) {
      sections.push(current);
    }
    current = null;
    currentMaxExplicitNum = 0;
  };

  const startSection = (title = '', testNumber = null) => {
    current = {
      title: String(title || '').trim(),
      testNumber,
      lines: [],
      images: []
    };
    currentMaxExplicitNum = 0;
  };

  for (let idx = 0; idx < items.length; idx += 1) {
    const item = items[idx];

    if (item.kind === 'image') {
      if (!current) startSection(fallbackTitle, null);
      current.images.push(item.block);
      continue;
    }

    const trimmed = item.text;

    // 1. Explicit "TEST ..." boundary header
    const hdr = matchListeningTestBoundaryHeader(trimmed);
    if (hdr) {
      flushCurrent();
      startSection(hdr.title, hdr.testNumber);
      continue;
    }

    const explicitNum = detectAnswerStreamItemQuestionNum(item, items[idx + 1], currentMaxExplicitNum);

    // 2. Non-"TEST" plain heading line (e.g. "Job Application Form", "English Courses For International Students")
    if (explicitNum === null && isLikelyAnswerKeyTestTitleLine(trimmed)) {
      // Peek past any structural subheader lines ("Part 1", "Section 1", "Answer Key")
      let peekIdx = idx + 1;
      while (
        peekIdx < items.length &&
        items[peekIdx].kind === 'line' &&
        ANSWER_KEY_SUBHEADER_NOISE_REGEX.test(items[peekIdx].text)
      ) {
        peekIdx += 1;
      }
      const nextMeaningful = items[peekIdx];
      const nextNum = nextMeaningful
        ? detectAnswerStreamItemQuestionNum(nextMeaningful, items[peekIdx + 1])
        : null;

      // 2a. Heading immediately followed by Question 1 ("1. JAMIESON" / Word numbered #1 / "1.A")
      // Also handles 2-line titles like "Millennium Office Supplies" + "CUSTOMER ORDER FORM" before Q1!
      const nextAfterPeek = items[peekIdx + 1];
      const nextAfterPeekNum = nextAfterPeek
        ? detectAnswerStreamItemQuestionNum(nextAfterPeek, items[peekIdx + 2])
        : null;
      if (nextNum === 1) {
        if (current && current.lines.length === 0 && current.images.length === 0 && current.title) {
          current.title = `${current.title} ${trimmed}`.trim();
          current.testNumber = current.testNumber ?? extractTestNumberTag(current.title);
        } else {
          flushCurrent();
          startSection(trimmed, extractTestNumberTag(trimmed));
        }
        continue;
      }
      if (
        !item.fromTable &&
        nextMeaningful?.kind === 'line' &&
        !nextMeaningful.fromTable &&
        isLikelyAnswerKeyTestTitleLine(nextMeaningful.text) &&
        nextAfterPeekNum === 1 &&
        (!current || currentMaxExplicitNum >= 38 || current.lines.length >= 40)
      ) {
        flushCurrent();
        startSection(`${trimmed} ${nextMeaningful.text}`, extractTestNumberTag(`${trimmed} ${nextMeaningful.text}`));
        idx = peekIdx;
        continue;
      }

      // 2b. Heading immediately followed by an embedded answer-key image
      if (
        nextMeaningful?.kind === 'image' &&
        (!current || current.lines.length >= 10 || current.images.length > 0)
      ) {
        flushCurrent();
        startSection(trimmed, extractTestNumberTag(trimmed));
        continue;
      }

      // 2b-table. In .docx files, a plain paragraph heading outside a table immediately followed by an answer table
      // (e.g. "Hostel accommodation" -> 1-column 40-row answer table, "Writing competition" -> table, "Goodbye Party for John" -> table)
      if (
        !item.fromTable &&
        nextMeaningful?.kind === 'line' &&
        nextMeaningful.fromTable &&
        (!current || current.lines.length >= 15 || currentMaxExplicitNum >= 15)
      ) {
        if (current && current.lines.length === 0 && current.images.length === 0 && current.title) {
          current.title = `${current.title} ${trimmed}`.trim();
          current.testNumber = current.testNumber ?? extractTestNumberTag(current.title);
        } else {
          flushCurrent();
          startSection(trimmed, extractTestNumberTag(trimmed));
        }
        continue;
      }
      if (
        !item.fromTable &&
        nextMeaningful?.kind === 'line' &&
        !nextMeaningful.fromTable &&
        isLikelyAnswerKeyTestTitleLine(nextMeaningful.text) &&
        nextAfterPeek?.kind === 'line' &&
        nextAfterPeek.fromTable &&
        (!current || current.lines.length >= 15 || currentMaxExplicitNum >= 15)
      ) {
        flushCurrent();
        startSection(`${trimmed} ${nextMeaningful.text}`, extractTestNumberTag(`${trimmed} ${nextMeaningful.text}`));
        idx = peekIdx;
        continue;
      }

      // 2c. Defensive guard: Heading + (K-1) unnumbered bare lines immediately before explicit "K." (e.g. title + 10 bare lines before "11.A")
      if (!current || currentMaxExplicitNum >= 15 || current.lines.length === 0) {
        let bareBetween = 0;
        let foundExpNum = null;
        for (let scan = idx + 1; scan < Math.min(items.length, idx + 18); scan += 1) {
          const cand = items[scan];
          if (cand.kind !== 'line') break;
          if (matchListeningTestBoundaryHeader(cand.text)) break;
          if (ANSWER_KEY_SUBHEADER_NOISE_REGEX.test(cand.text)) continue;
          const scanNum = detectAnswerStreamItemQuestionNum(cand, items[scan + 1]);
          if (scanNum !== null) {
            foundExpNum = scanNum;
            break;
          }
          bareBetween += 1;
        }
        if (
          foundExpNum !== null &&
          foundExpNum >= 2 &&
          foundExpNum <= 15 &&
          bareBetween === foundExpNum - 1 &&
          (/\s/.test(trimmed) || /^[A-Z][a-z]+/.test(trimmed))
        ) {
          flushCurrent();
          startSection(trimmed, extractTestNumberTag(trimmed));
          continue;
        }
      }

      // 2d. Previous numbered test already completed (>= Q38) -> a non-numbered heading starts the next test
      // even if the next test uses unnumbered bare lines!
      if (current && currentMaxExplicitNum >= 38 && (/\s/.test(trimmed) || trimmed.length >= 10)) {
        flushCurrent();
        startSection(trimmed, extractTestNumberTag(trimmed));
        continue;
      }

      // 2e. Previous UNNUMBERED 1-column test already completed (40 bare lines, e.g. PDF with 5 unnumbered answer tables)
      // -> the next heading line (followed by >= 10 more answer lines) starts the next test!
      const remainingLinesAfter = items.length - idx - 1;
      if (
        !item.fromTable &&
        current &&
        currentMaxExplicitNum === 0 &&
        remainingLinesAfter >= 10 &&
        (
          (current.lines.length >= 40 && (/\s/.test(trimmed) || trimmed.length >= 8)) ||
          (current.lines.length === 39 &&
            remainingLinesAfter >= 20 &&
            /\s/.test(trimmed) &&
            /^[A-Z\u00C0-\u1EF9]/.test(trimmed))
        )
      ) {
        flushCurrent();
        startSection(trimmed, extractTestNumberTag(trimmed));
        continue;
      }
    }

    // 3. Question-number reset without a heading (e.g. 40 -> 1)
    if (explicitNum === 1 && current && currentMaxExplicitNum >= 15) {
      flushCurrent();
      startSection('', null);
    }

    // 4. Skip structural subheader noise ("Part 1", "Section 2", "Questions 1-10")
    if (explicitNum === null && ANSWER_KEY_SUBHEADER_NOISE_REGEX.test(trimmed)) {
      continue;
    }

    if (!current) startSection(fallbackTitle, null);
    current.lines.push(trimmed);
    if (explicitNum !== null) {
      currentMaxExplicitNum = Math.max(currentMaxExplicitNum, explicitNum);
    }
  }

  flushCurrent();

  const bundles = [];
  for (let i = 0; i < sections.length; i += 1) {
    const sec = sections[i];
    const joinedText = sec.lines.join('\n').trim();
    let ansMap = joinedText ? parseAnswerKeyText(joinedText) : new Map();
    let usedVisionOcr = false;

    if (ansMap.size < 10 && sec.images.length > 0 && typeof ocrImageFn === 'function') {
      try {
        const ocrText = await ocrImageFn(
          sec.images.map(im => im.dataUrl),
          sec.title || `${fallbackTitle} #${i + 1}`
        );
        if (ocrText) {
          const ocrMap = parseAnswerKeyText(ocrText);
          if (ocrMap.size > ansMap.size) {
            ansMap = ocrMap;
            usedVisionOcr = true;
          }
        }
      } catch {
        // Keep whatever text answers were parsed
      }
    }

    if (ansMap.size > 0 || sec.images.length > 0) {
      bundles.push({
        index: i,
        testNumber: sec.testNumber,
        title: sec.title || `${fallbackTitle} #${i + 1}`,
        answersMap: ansMap,
        answerCount: ansMap.size,
        keyText: formatAnswerMapToKeyText(ansMap),
        usedVisionOcr,
        hasUnparsedImage: ansMap.size === 0 && sec.images.length > 0
      });
    }
  }

  return bundles;
}

/**
 * Parses a bundled answer key from XLSX sheets or CSV text into per-Test answer key bundles.
 */
export async function parseMultiTestAnswerKeyFromSpreadsheet({
  sheets = null,
  csvText = '',
  fileName = 'answer-key.xlsx'
} = {}) {
  const allBundles = [];

  if (Array.isArray(sheets) && sheets.length > 0) {
    for (const sh of sheets) {
      const blocks = [{ type: 'table', rows: sh.rows || [] }];
      const parsed = await parseMultiTestAnswerKeyBlocks(blocks, {
        fallbackTitle: sh.sheetName || fileName.replace(/\.[^.]+$/, '')
      });
      allBundles.push(...parsed);
    }
  } else if (csvText) {
    const rows = parseCsvRows(csvText);
    const blocks = [{ type: 'table', rows }];
    const parsed = await parseMultiTestAnswerKeyBlocks(blocks, {
      fallbackTitle: fileName.replace(/\.[^.]+$/, '')
    });
    allBundles.push(...parsed);
  }

  return allBundles.map((b, idx) => ({ ...b, index: idx }));
}

// ==========================================
// SMART TITLE / ORDER AUTO-MATCHER
// ==========================================

const TITLE_STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'for',
  'to',
  'in',
  'on',
  'at',
  'and',
  'or',
  'with',
  'about',
  'test',
  'listening',
  'ielts',
  'practice',
  'part',
  'section',
  'pdf',
  'docx'
]);

export function normalizeTestTitleForMatching(title = '') {
  const cleaned = String(title || '')
    .toLowerCase()
    .replace(/\.(?:pdf|docx?|xlsx?|csv)$/i, '')
    .replace(/\b(?:ielts|listening|practice|mock|daily|superhomework|shw)\b/g, ' ')
    .replace(/\b(?:test|listening|exam|set|đề(?:\s+nghe)?)\s*#?\d+\b/gi, ' ')
    .replace(/\b(?:test|exam|set)\b/g, ' ')
    .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, ' ')
    .trim();
  const tokens = cleaned
    .split(/\s+/)
    .filter(w => w.length >= 2 && !TITLE_STOP_WORDS.has(w));
  return { cleaned, tokens };
}

function extractTestNumberTag(title = '') {
  const m = /\b(?:test|listening|exam|set|đề(?:\s+nghe)?)\s*#?(\d{1,3})\b/i.exec(String(title || ''));
  return m ? Number(m[1]) : null;
}

function getDraftPart0Snippet(draft) {
  const firstPart = Array.isArray(draft?.parts) ? draft.parts[0] : null;
  if (!firstPart) return '';
  const bits = [
    String(firstPart.title || '').trim(),
    String(firstPart.contextText || '').trim().slice(0, 200),
    String(firstPart.clozeText || '').trim().slice(0, 260)
  ].filter(Boolean);
  return bits.join(' ').trim();
}

function computeTitleSimilarity(draftTitle = '', keyTitle = '') {
  const dNum = extractTestNumberTag(draftTitle);
  const kNum = extractTestNumberTag(keyTitle);

  const dNorm = normalizeTestTitleForMatching(draftTitle);
  const kNorm = normalizeTestTitleForMatching(keyTitle);

  let score = 0;
  if (dNorm.cleaned && kNorm.cleaned) {
    if (dNorm.cleaned === kNorm.cleaned) return 1.0;
    if (
      dNorm.cleaned.length >= 6 &&
      kNorm.cleaned.length >= 6 &&
      (dNorm.cleaned.includes(kNorm.cleaned) || kNorm.cleaned.includes(dNorm.cleaned))
    ) {
      score = Math.max(score, 0.88);
    }
  }

  if (dNorm.tokens.length > 0 && kNorm.tokens.length > 0) {
    const dSet = new Set(dNorm.tokens);
    const kSet = new Set(kNorm.tokens);
    let overlap = 0;
    for (const t of dSet) {
      if (kSet.has(t)) overlap += 1;
    }
    const union = new Set([...dSet, ...kSet]).size || 1;
    const jaccard = overlap / union;
    const containment = overlap / Math.min(dSet.size, kSet.size);
    score = Math.max(score, jaccard * 0.55 + containment * 0.45);
  }

  if (dNum !== null && kNum !== null) {
    if (dNum === kNum) score = Math.max(score, 0.72);
    else if (score < 0.7) score *= 0.25;
  }

  return score;
}

/**
 * Matches parsed Answer Key bundles to extracted Listening draft items (by title similarity first,
 * then by sequential order fallback) and applies the answers to all Parts of each matched draft.
 */
export function matchAnswerKeyBundlesToListeningDrafts(drafts = [], keyBundles = []) {
  const list = Array.isArray(drafts) ? drafts : [];
  const validKeys = (Array.isArray(keyBundles) ? keyBundles : []).filter(
    k => k && (k.answerCount > 0 || String(k.keyText || '').trim().length > 0)
  );
  if (list.length === 0 || validKeys.length === 0) {
    return {
      drafts: list,
      matchedDraftCount: 0,
      totalAnswersApplied: 0,
      unmatchedKeyTitles: validKeys.map(k => k.title)
    };
  }

  const assignedKeyForDraft = new Map();
  const usedKeyIndices = new Set();

  // Pass 1: Greedy highest-similarity title matching (>= 0.45)
  // Prefer direct draft.title match over shared multi-test sourceLabel filename to avoid cross-test blurring.
  const candidates = [];
  list.forEach((draft, dIdx) => {
    const pureTitle = String(draft?.title || '').trim();
    const combinedTitle = `${pureTitle} ${draft?.sourceLabel || ''}`.trim();
    const part0Snippet = getDraftPart0Snippet(draft);
    validKeys.forEach((kb, kIdx) => {
      const simDirect = pureTitle ? computeTitleSimilarity(pureTitle, kb.title) : 0;
      const simCombined = computeTitleSimilarity(combinedTitle, kb.title) * 0.9;
      const simPart0 = part0Snippet ? computeTitleSimilarity(part0Snippet, kb.title) * 0.88 : 0;
      const sim = Math.max(simDirect, simCombined, simPart0);
      if (sim >= 0.45) {
        candidates.push({ dIdx, kIdx, sim });
      }
    });
  });
  candidates.sort((a, b) => b.sim - a.sim);

  for (const c of candidates) {
    if (assignedKeyForDraft.has(c.dIdx) || usedKeyIndices.has(c.kIdx)) continue;
    assignedKeyForDraft.set(c.dIdx, { bundle: validKeys[c.kIdx], method: 'title', score: c.sim });
    usedKeyIndices.add(c.kIdx);
  }

  // Pass 2: Sequential order fallback for remaining unmatched drafts & keys
  const remainingDraftIdxs = list.map((_, idx) => idx).filter(idx => !assignedKeyForDraft.has(idx));
  const remainingKeyIdxs = validKeys.map((_, idx) => idx).filter(idx => !usedKeyIndices.has(idx));
  const pairLen = Math.min(remainingDraftIdxs.length, remainingKeyIdxs.length);
  for (let p = 0; p < pairLen; p += 1) {
    const dIdx = remainingDraftIdxs[p];
    const kIdx = remainingKeyIdxs[p];
    assignedKeyForDraft.set(dIdx, { bundle: validKeys[kIdx], method: 'order', score: 0 });
    usedKeyIndices.add(kIdx);
  }

  let matchedDraftCount = 0;
  let totalAnswersApplied = 0;

  const updatedDrafts = list.map((draft, dIdx) => {
    const matchInfo = assignedKeyForDraft.get(dIdx);
    if (!matchInfo || !Array.isArray(draft?.parts) || draft.parts.length === 0) {
      return draft;
    }

    const keyText =
      String(matchInfo.bundle.keyText || '').trim() ||
      (matchInfo.bundle.answersMap instanceof Map ? formatAnswerMapToKeyText(matchInfo.bundle.answersMap) : '');
    if (!keyText) return draft;

    // Flatten all parts' questions with trackIdx, apply key across ALL Parts Q1..Q40, then re-group
    const flatQuestions = [];
    draft.parts.forEach((part, pIdx) => {
      (Array.isArray(part?.questions) ? part.questions : []).forEach(q => {
        flatQuestions.push({ ...q, trackIdx: pIdx, _partIdx: pIdx });
      });
    });

    const applied = applyAnswerKeyTextToQuestions(keyText, flatQuestions, 'trackIdx', 0, { allScopes: true });
    const updatedList = Array.isArray(applied?.updated) ? applied.updated : flatQuestions;
    const updatedParts = draft.parts.map((part, pIdx) => ({
      ...part,
      questions: updatedList
        .filter(q => q._partIdx === pIdx)
        .map(({ _partIdx, ...cleanQ }) => cleanQ)
    }));

    const totalSlots = updatedParts.reduce(
      (sum, part) => sum + countExamQuestionSlots(Array.isArray(part?.questions) ? part.questions : []),
      0
    );
    const matchedSlots = Number(applied?.matchedSlots ?? applied?.matchedCount) || 0;

    if (matchedSlots > 0) {
      matchedDraftCount += 1;
      totalAnswersApplied += matchedSlots;
    }

    return {
      ...draft,
      parts: updatedParts,
      matchedKeyCount: matchedSlots,
      matchedKeyTotalSlots: totalSlots,
      matchedKeySourceTitle: matchInfo.bundle.title,
      matchedKeyMethod: matchInfo.method
    };
  });

  const unmatchedKeyTitles = validKeys
    .filter((_, kIdx) => !usedKeyIndices.has(kIdx))
    .map(k => k.title);

  return {
    drafts: updatedDrafts,
    matchedDraftCount,
    totalAnswersApplied,
    unmatchedKeyTitles
  };
}

/**
 * Computes live answer-key completeness (filledSlots / totalSlots, e.g. 40/40)
 * and audio attachment status for a Listening bulk draft card.
 */
export function getListeningDraftAnswerStats(draft) {
  const parts = Array.isArray(draft?.parts) ? draft.parts : [];
  let totalSlots = 0;
  let filledSlots = 0;

  for (const part of parts) {
    const qs = Array.isArray(part?.questions) ? part.questions : [];
    for (const q of qs) {
      const slotCount = Math.max(1, countExamQuestionSlots([q]));
      totalSlots += slotCount;
      if (q?.type === 'mcq' && slotCount > 1) {
        const arr = Array.isArray(q.correctAnswers)
          ? q.correctAnswers.map(a => String(a || '').trim()).filter(Boolean)
          : String(q.correctAnswer || '')
              .split(/\s*(?:,|;|\/|&|\||\band\b)\s*/i)
              .map(a => a.trim())
              .filter(Boolean);
        filledSlots += Math.min(slotCount, arr.length);
      } else {
        const val = String(
          q?.correctAnswer ||
            (Array.isArray(q?.correctAnswers) ? q.correctAnswers[0] : '') ||
            ''
        ).trim();
        if (val) filledSlots += 1;
      }
    }
  }

  const audioPart = parts.find(p => String(p?.audioUrl || '').trim());
  const audioUrl = String(audioPart?.audioUrl || draft?.audioUrl || '').trim();
  const audioFileName = String(audioPart?.audioFileName || draft?.audioFileName || '').trim();

  return {
    filledSlots,
    totalSlots: totalSlots || Number(draft?.questionCount) || 0,
    missingSlots: Math.max(0, (totalSlots || Number(draft?.questionCount) || 0) - filledSlots),
    hasAudio: Boolean(audioUrl),
    audioUrl,
    audioFileName
  };
}

function cleanAudioFileTitleForMatching(fileName = '') {
  return String(fileName || '')
    .replace(/\.(?:mp3|wav|m4a|ogg|aac|flac|webm)$/i, '')
    .replace(/^(?:(?:bản\s+sao\s+của|copy\s+of|audio)\s*[-_:]?\s*)+/gi, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches uploaded Audio files (`[{ audioUrl, audioFileName }]`) to Listening draft items
 * by title/filename similarity first (>= 0.40), then sequential order fallback onto drafts without audio.
 */
export function matchAudioItemsToListeningDrafts(drafts = [], audioItems = []) {
  const list = Array.isArray(drafts) ? drafts : [];
  const validAudios = (Array.isArray(audioItems) ? audioItems : []).filter(
    a => a && String(a.audioUrl || '').trim()
  );
  if (list.length === 0 || validAudios.length === 0) {
    return { drafts: list, matchedCount: 0, unmatchedAudioNames: validAudios.map(a => a.audioFileName || '') };
  }

  const assignedAudioForDraft = new Map();
  const usedAudioIndices = new Set();

  // Pass 1: Greedy highest-similarity title match
  const candidates = [];
  list.forEach((draft, dIdx) => {
    const pureTitle = String(draft?.title || '').trim();
    const combinedTitle = `${pureTitle} ${draft?.sourceLabel || ''}`.trim();
    const part0Snippet = getDraftPart0Snippet(draft);
    validAudios.forEach((aud, aIdx) => {
      const cleanName = cleanAudioFileTitleForMatching(aud.audioFileName || aud.name || '');
      const simDirect = pureTitle && cleanName ? computeTitleSimilarity(pureTitle, cleanName) : 0;
      const simCombined = cleanName ? computeTitleSimilarity(combinedTitle, cleanName) * 0.9 : 0;
      const simPart0 = part0Snippet && cleanName ? computeTitleSimilarity(part0Snippet, cleanName) * 0.88 : 0;
      const sim = Math.max(simDirect, simCombined, simPart0);
      if (sim >= 0.4) {
        candidates.push({ dIdx, aIdx, sim });
      }
    });
  });
  candidates.sort((a, b) => b.sim - a.sim);

  for (const c of candidates) {
    if (assignedAudioForDraft.has(c.dIdx) || usedAudioIndices.has(c.aIdx)) continue;
    assignedAudioForDraft.set(c.dIdx, validAudios[c.aIdx]);
    usedAudioIndices.add(c.aIdx);
  }

  // Pass 2: Sequential order fallback onto remaining drafts (preferring drafts without audio first)
  const remainingAudioIdxs = validAudios.map((_, idx) => idx).filter(idx => !usedAudioIndices.has(idx));
  const draftsWithoutAudio = list
    .map((d, idx) => ({ d, idx }))
    .filter(({ d, idx }) => !assignedAudioForDraft.has(idx) && !getListeningDraftAnswerStats(d).hasAudio)
    .map(x => x.idx);
  const draftsWithExistingAudio = list
    .map((d, idx) => ({ d, idx }))
    .filter(({ d, idx }) => !assignedAudioForDraft.has(idx) && getListeningDraftAnswerStats(d).hasAudio)
    .map(x => x.idx);
  const fallbackDraftOrder = [...draftsWithoutAudio, ...draftsWithExistingAudio];

  const pairCount = Math.min(fallbackDraftOrder.length, remainingAudioIdxs.length);
  for (let p = 0; p < pairCount; p += 1) {
    const dIdx = fallbackDraftOrder[p];
    const aIdx = remainingAudioIdxs[p];
    assignedAudioForDraft.set(dIdx, validAudios[aIdx]);
    usedAudioIndices.add(aIdx);
  }

  let matchedCount = 0;
  const updatedDrafts = list.map((draft, dIdx) => {
    const aud = assignedAudioForDraft.get(dIdx);
    if (!aud || !Array.isArray(draft?.parts) || draft.parts.length === 0) return draft;
    matchedCount += 1;
    const audioUrl = String(aud.audioUrl || '').trim();
    const audioFileName = String(aud.audioFileName || aud.name || 'listening-audio.mp3').trim();
    const updatedParts = draft.parts.map((part, pIdx) =>
      pIdx === 0 ? { ...part, audioUrl, audioFileName } : part
    );
    return {
      ...draft,
      parts: updatedParts,
      hasAudio: true,
      audioUrl,
      audioFileName
    };
  });

  const unmatchedAudioNames = validAudios
    .filter((_, idx) => !usedAudioIndices.has(idx))
    .map(a => a.audioFileName || a.name || '');

  return {
    drafts: updatedDrafts,
    matchedCount,
    unmatchedAudioNames
  };
}

const LIKELY_ANSWER_KEY_NAME_RE =
  /(?:^|[\s_\-.,()[\]])(?:ans(?:wer)?s?|answer[\s_-]*key|đáp[\s_-]*án|dap[\s_-]*an|key)(?:[\s_\-.,()[\]]|$)/i;

/**
 * Returns true if a filename clearly represents an Answer Key file
 * (e.g. "Bản sao của Bản sao của ans lis L4.docx", "ĐÁP ÁN L7.docx", "answer_key.pdf").
 */
export function isLikelyAnswerKeyFilename(fileName = '') {
  const stem = String(fileName || '')
    .trim()
    .replace(/\.[a-z0-9]{1,6}$/i, '');
  if (!stem) return false;
  return LIKELY_ANSWER_KEY_NAME_RE.test(stem);
}

/**
 * Smartly separates dropped/selected Listening files into Exam, Answer Key, and Audio buckets
 * so teachers who accidentally pick an Answer Key .docx or select the whole folder in Box 1
 * still get every file routed into the right slot automatically.
 */
export function classifyListeningUploadFiles(rawFiles = []) {
  const examFiles = [];
  const answerKeyFiles = [];
  const audioFiles = [];
  const misplacedAnswerKeyFiles = [];
  const rejectedLegacyDocFiles = [];

  for (const f of Array.from(rawFiles || [])) {
    if (!f) continue;
    const name = String(f.name || '');
    const lower = name.toLowerCase();
    const type = String(f.type || '').toLowerCase();

    if (lower.endsWith('.doc') && !lower.endsWith('.docx')) {
      rejectedLegacyDocFiles.push(f);
      continue;
    }

    const isAudio =
      type.startsWith('audio/') ||
      /\.(?:mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(lower);
    if (isAudio) {
      audioFiles.push(f);
      continue;
    }

    const isSpreadsheetOrText =
      type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      type === 'text/csv' ||
      type === 'text/plain' ||
      /\.(?:xlsx|csv|txt)$/i.test(lower);
    if (isSpreadsheetOrText) {
      answerKeyFiles.push(f);
      misplacedAnswerKeyFiles.push(f);
      continue;
    }

    const isDocxOrPdf =
      type === 'application/pdf' ||
      type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      /\.(?:pdf|docx)$/i.test(lower);
    if (isDocxOrPdf) {
      if (isLikelyAnswerKeyFilename(name)) {
        answerKeyFiles.push(f);
        misplacedAnswerKeyFiles.push(f);
      } else {
        examFiles.push(f);
      }
    }
  }

  return {
    examFiles,
    answerKeyFiles,
    audioFiles,
    misplacedAnswerKeyFiles,
    rejectedLegacyDocFiles
  };
}
