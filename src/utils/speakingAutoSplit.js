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
  apiKey = '',
  aiCallFn = null,
  onProgress = null
} = {}) {
  const pNum = Number(partNumber) || 3;
  const formattedText =
    Array.isArray(richLines) && richLines.length > 0
      ? richLinesToAiFormattedText(richLines)
      : String(rawText || '').trim();

  if (!formattedText) {
    return { groups: [], totalTopics: 0, totalQuestions: 0 };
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

  const mergedGroupsMap = new Map(); // groupKey -> { id, name, topicsMap: Map<topicKey, topicObj> }
  let carryGroup = '';
  let carryTopic = '';

  for (let idx = 0; idx < chunks.length; idx += 1) {
    onProgress?.({
      current: idx + 1,
      total: chunks.length,
      label: `AI đang chia phần ${idx + 1}/${chunks.length}...`
    });

    const chunkText = chunks[idx];
    const carryContext =
      carryGroup || carryTopic
        ? `\nContext carried from previous page/chunk:\n- Last active group: "${carryGroup || 'None'}"\n- Last active topic: "${carryTopic || 'None'}"\nIf this chunk begins with continuation questions before a new heading, attach them to the carried group & topic.`
        : '';

    const existingListHint =
      existingGroupNames.length > 0
        ? `\nExisting Drive folder names for Part ${pNum} (prefer matching these exact group names when appropriate, or use the document's section name like PERSON, PLACE & EVENT, MEMORY & STORY, OBJECT):\n- ${existingGroupNames.join('\n- ')}`
        : '';

    const partSpecificRule =
      pNum === 2
        ? `- This is IELTS Speaking Part 2 (Cue Cards): for each cue card, put a clean concise topic title in "topic", put the main "Describe..." prompt in questions[0].prompt, and put all "You should say:" sub-points in questions[0].bullets (array of strings).`
        : `- This is IELTS Speaking Part ${pNum}: put each clean, complete English question in questions[].prompt (join broken lines, split glued questions, strip numbering/bullets, leave bullets as []). Do NOT include section headings or sub-headings as questions.`;

    const promptText = `You are an expert IELTS Speaking syllabus parser.
Extract EVERY topic and EVERY question from the chunk below (chunk ${idx + 1}/${chunks.length}) for IELTS Speaking Part ${pNum}.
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
      "part": ${pNum},
      "questions": [
        { "prompt": "Complete English question or Cue Card prompt", "bullets": [] }
      ]
    }
  ]
}

TEXT CHUNK ${idx + 1}/${chunks.length}:
${chunkText}`;

    const res = await invokeAi({
      apiKey,
      promptText,
      temperature: 0.1,
      maxOutputTokens: 8192,
      taskType: 'parse_exam'
    });

    const items = Array.isArray(res?.parsed?.items)
      ? res.parsed.items
      : Array.isArray(res?.parsed?.topics)
      ? res.parsed.topics
      : [];

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const gName = cleanLineText(item.group || carryGroup || `Nhóm 1: Part ${pNum}`);
      const tName = cleanLineText(item.topic || item.name || carryTopic || `Topic Part ${pNum}`)
        .replace(/^\d{1,3}[.)]\s*/, '')
        .replace(/[.:]+$/, '')
        .trim();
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

      carryGroup = gName;
      carryTopic = tName;

      const gKey = normalizeMatchKey(gName) || gName.toLowerCase();
      let gEntry = mergedGroupsMap.get(gKey);
      if (!gEntry) {
        gEntry = {
          id: `aig_${Date.now()}_${mergedGroupsMap.size}_${Math.random().toString(36).slice(2, 5)}`,
          name: gName,
          topicsMap: new Map()
        };
        mergedGroupsMap.set(gKey, gEntry);
      }

      const tKey = normalizeMatchKey(tName) || tName.toLowerCase();
      let tEntry = gEntry.topicsMap.get(tKey);
      if (!tEntry) {
        tEntry = {
          id: `ait_${Date.now()}_${gEntry.topicsMap.size}_${Math.random().toString(36).slice(2, 5)}`,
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

  const finalGroups = Array.from(mergedGroupsMap.values())
    .map(g => ({
      id: g.id,
      name: g.name,
      topics: Array.from(g.topicsMap.values())
        .map(({ seenPrompts: _omit, ...rest }) => rest)
        .filter(t => t.questions.length > 0)
    }))
    .filter(g => g.topics.length > 0);

  const totalTopics = finalGroups.reduce((s, g) => s + g.topics.length, 0);
  const totalQuestions = finalGroups.reduce(
    (s, g) => s + g.topics.reduce((qs, t) => qs + t.questions.length, 0),
    0
  );

  return {
    groups: finalGroups,
    totalTopics,
    totalQuestions
  };
}
