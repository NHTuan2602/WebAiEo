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

  for (const lineObj of lines) {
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

function findMatchingExistingGroupIndex(existingGroups, incomingName) {
  const targetKey = normalizeMatchKey(incomingName);
  if (!targetKey) return -1;
  // Exact normalized match first
  const exactIdx = existingGroups.findIndex(g => normalizeMatchKey(g.name) === targetKey);
  if (exactIdx >= 0) return exactIdx;

  // Semantic keyword match (e.g. "PERSON" <-> "Nhóm 1: People", "PLACE & EVENT" <-> "Place", "OBJECT" <-> "Objects")
  const synonyms = [
    ['person', 'people', 'human', 'con nguoi'],
    ['place', 'event', 'location', 'dia diem'],
    ['object', 'thing', 'item', 'do vat'],
    ['memory', 'story', 'experience', 'activity', 'ky niem']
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
