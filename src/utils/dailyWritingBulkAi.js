import { safeLocalGetJson, safeLocalRemove, safeLocalSetJson } from './safeStorage.js';
import {
  DAILY_WRITING_T1_SUBCATEGORIES,
  DAILY_WRITING_T2_QUESTION_TYPES,
  DAILY_WRITING_T2_TOPICS,
  createEmptySingleSkillTestForm,
  normalizeTestHashtags
} from '../constants/seedData.js';
import {
  callGeminiGenerateJson,
  extractAnswerKeyFromMedia,
  extractListeningExamFromPdf,
  extractListeningExamFromStructuredContent,
  extractMultiTestAnswerKeysFromMedia,
  extractReadingExamFromPdf,
  extractReadingPassageFromStructuredContent
} from './geminiGrader.js';
import {
  attachAutoCroppedListeningMaps,
  cropNormalizedBoxFromImage,
  normalizeVisionChartBox,
  readFileAsDataUrl
} from './pdfImageCropper.js';
import { countExamQuestionSlots } from './examUiHelpers.js';
import { cleanEnglishTitleFromDocxFilename } from './wordImportHelpers.js';
import {
  extractOrderedDocxBlocks,
  extractXlsxSheetsFromBuffer,
  matchAnswerKeyBundlesToListeningDrafts,
  parseMultiTestAnswerKeyBlocks,
  parseMultiTestAnswerKeyFromSpreadsheet,
  splitMultiTestListeningDocxBlocks,
  splitMultiTestListeningPdfPages
} from './bulkListeningMultiParser.js';
import {
  splitMultiPassageReadingDocxBlocks,
  splitMultiPassageReadingPdfPages
} from './bulkReadingMultiParser.js';
export {
  buildBulkDestinationFolderOptions,
  buildDailyListeningTestObjects,
  buildDailyReadingTestObjects
} from './dailyBulkListeningHelpers.js';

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

const VALID_T1_SUBCAT_IDS = new Set(DAILY_WRITING_T1_SUBCATEGORIES.map(s => s.id));
const VALID_T2_TOPIC_IDS = new Set(DAILY_WRITING_T2_TOPICS.map(t => t.id));
const VALID_T2_QTYPE_IDS = new Set(DAILY_WRITING_T2_QUESTION_TYPES.map(q => q.id));

/**
 * Normalizes / compresses a browser image dataUrl so bulk uploads of 10-50 Task 1 charts
 * remain crisp yet lightweight (~150-350 KB each).
 */
export function compressVisualDataUrl(dataUrl, { maxWidth = 1400, quality = 0.88 } = {}) {
  return new Promise(resolve => {
    if (!dataUrl || typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(dataUrl || '');
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(dataUrl);
          return;
        }
        const scale = w > maxWidth ? maxWidth / w : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let out = canvas.toDataURL('image/jpeg', quality);
        if (out.length > dataUrl.length && dataUrl.length < 900_000) {
          out = dataUrl;
        }
        resolve(out);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Reconstructs clean visual lines from pdfjs page.getTextContent() using Y-coordinate grouping.
 */
function reconstructLinesFromTextContent(textContent) {
  const items = Array.isArray(textContent?.items) ? textContent.items : [];
  if (items.length === 0) return [];

  const positioned = items
    .map(item => {
      const str = String(item?.str ?? '');
      if (!str) return null;
      const tr = Array.isArray(item?.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      return {
        str,
        x: Number(tr[4]) || 0,
        y: Number(tr[5]) || 0,
        hasEOL: Boolean(item?.hasEOL)
      };
    })
    .filter(Boolean);

  if (positioned.length === 0) return [];

  const rows = [];
  let currentRow = [];
  let lastY = null;

  for (const tok of positioned) {
    if (lastY !== null && Math.abs(tok.y - lastY) > 4.2) {
      rows.push(currentRow);
      currentRow = [];
    }
    currentRow.push(tok);
    lastY = tok.y;
    if (tok.hasEOL) {
      rows.push(currentRow);
      currentRow = [];
      lastY = null;
    }
  }
  if (currentRow.length > 0) rows.push(currentRow);

  return rows
    .map(row => {
      const sorted = [...row].sort((a, b) => a.x - b.x);
      let line = '';
      for (let i = 0; i < sorted.length; i += 1) {
        const piece = sorted[i].str;
        if (i > 0 && line && !/\s$/.test(line) && !/^\s/.test(piece)) {
          const gap = sorted[i].x - sorted[i - 1].x;
          if (gap > 3) line += ' ';
        }
        line += piece;
      }
      return line.replace(/\uFFFD/g, '-').replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);
}

/**
 * Extracts structured text lines from ALL pages of a PDF file in milliseconds.
 */
export async function extractPdfTextAndPageCount(pdfFile, { onProgress = null } = {}) {
  const pdfjs = await loadPdfJs();
  const buf = await pdfFile.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const pdfDoc = await loadingTask.promise;
  try {
    const numPages = Math.max(1, Number(pdfDoc.numPages) || 1);
    const pageTexts = [];
    let totalChars = 0;

    for (let p = 1; p <= numPages; p += 1) {
      const page = await pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const lines = reconstructLinesFromTextContent(tc);
      const joined = lines.join('\n');
      totalChars += joined.length;
      pageTexts.push({ pageNumber: p, lines, text: joined });
      if (onProgress && (p % 5 === 0 || p === numPages)) {
        onProgress({ donePages: p, totalPages: numPages });
      }
    }

    return {
      numPages,
      totalChars,
      fullText: pageTexts.map(pt => pt.text).join('\n'),
      pageTexts
    };
  } finally {
    try {
      await pdfDoc.destroy();
    } catch {
      // ignore
    }
  }
}

/**
 * Renders every page (or selected page range) of a PDF file into crisp JPEG images
 * for Task 1 chart extraction or scanned PDF OCR.
 */
export async function renderPdfPagesToImages(
  pdfFile,
  { scale = 1.85, maxPages = 120, onProgress = null, signal = null } = {}
) {
  const pdfjs = await loadPdfJs();
  const buf = await pdfFile.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const pdfDoc = await loadingTask.promise;
  try {
    const totalPages = Math.min(maxPages, Math.max(1, Number(pdfDoc.numPages) || 1));
    const renderedPages = [];

    for (let p = 1; p <= totalPages; p += 1) {
      if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
      const page = await pdfDoc.getPage(p);
      const viewport = page.getViewport({ scale });
      const maxWidth = 1450;
      const effectiveScale = viewport.width > maxWidth ? scale * (maxWidth / viewport.width) : scale;
      const finalViewport = effectiveScale !== scale ? page.getViewport({ scale: effectiveScale }) : viewport;

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(finalViewport.width));
      canvas.height = Math.max(1, Math.round(finalViewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: finalViewport }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        renderedPages.push({
          pageNumber: p,
          totalPages,
          dataUrl,
          width: canvas.width,
          height: canvas.height
        });
      }
      onProgress?.({ donePages: p, totalPages });
    }
    return renderedPages;
  } finally {
    try {
      await pdfDoc.destroy();
    } catch {
      // ignore
    }
  }
}

/**
 * Memory-efficient lazy PDF renderer: opens the PDF once, renders ONLY the requested
 * 1-based page numbers (capped to maxPages), then immediately destroys the document handle.
 */
export async function renderSelectedPdfPagesToImages(
  pdfFile,
  pageNumbers = [],
  { scale = 1.65, maxWidth = 1350, quality = 0.85, maxPages = 10, signal = null } = {}
) {
  const uniquePages = [...new Set((Array.isArray(pageNumbers) ? pageNumbers : []).map(n => Number(n)).filter(n => Number.isInteger(n) && n >= 1))]
    .sort((a, b) => a - b)
    .slice(0, maxPages);
  if (uniquePages.length === 0) return [];

  const pdfjs = await loadPdfJs();
  const buf = await pdfFile.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const pdfDoc = await loadingTask.promise;
  try {
    const totalPages = Math.max(1, Number(pdfDoc.numPages) || 1);
    const rendered = [];

    for (const p of uniquePages) {
      if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
      if (p > totalPages) continue;
      const page = await pdfDoc.getPage(p);
      const viewport = page.getViewport({ scale });
      const effectiveScale = viewport.width > maxWidth ? scale * (maxWidth / viewport.width) : scale;
      const finalViewport = effectiveScale !== scale ? page.getViewport({ scale: effectiveScale }) : viewport;

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(finalViewport.width));
      canvas.height = Math.max(1, Math.round(finalViewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: finalViewport }).promise;
        rendered.push({
          pageNumber: p,
          totalPages,
          dataUrl: canvas.toDataURL('image/jpeg', quality),
          width: canvas.width,
          height: canvas.height
        });
      }
    }
    return rendered;
  } finally {
    try {
      await pdfDoc.destroy();
    } catch {
      // ignore
    }
  }
}

/**
 * Cleans an individual Task 2 prompt string (fixing PDF ligatures, stray slashes, spacing).
 */
export function cleanTask2PromptText(rawPrompt = '') {
  let text = String(rawPrompt || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\uFFFD\u00AD]/g, '-')
    .replace(/face-\s*to-\s*face/gi, 'face-to-face')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Remove leading numbering like "1." or "329)" or "Question 12:"
  text = text.replace(/^(?:question|prompt|topic|câu|đề)?\s*\d{1,4}\s*[.):\-–]\s*/i, '').trim();

  // If a prompt contains "//" separating duplicate/alternate phrasings (common in forecast compilations),
  // keep the primary complete IELTS prompt if the first half is already >= 55 chars and ends with ? or .
  if (text.includes('//')) {
    const parts = text
      .split(/\s*\/\/+\s*/)
      .map(s => s.trim())
      .filter(Boolean);
    if (parts.length >= 2 && parts[0].length >= 55) {
      text = parts[0];
    } else {
      text = parts.join(' / ');
    }
  }

  // Capitalize first letter if lowercase (e.g. "162. people nowadays..." -> "People nowadays...")
  if (/^[a-z]/.test(text)) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  return text;
}

/**
 * Parses 1 to 1,000+ IELTS Writing Task 2 prompts out of raw PDF text or pasted text,
 * accurately stitching multi-line prompts wrapped across PDF page breaks and filtering stray notes.
 */
export function parseTask2PromptsFromRawText(rawText = '') {
  const lines = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(l => {
      if (!l) return false;
      if (l === '\\' || l === '/' || l === '-') return false;
      // Ignore standalone page numbers like "1", "Page 12", "12 / 34", "- 5 -"
      if (/^(?:page\s*)?\d{1,3}(?:\s*(?:\/|of)\s*\d{1,3})?$/i.test(l)) return false;
      if (/^-\s*\d{1,3}\s*-$/.test(l)) return false;
      // Ignore standalone vocabulary notes with arrow "=>" (e.g. "pass a tipping point => render any remedial action futile")
      if (l.includes('=>') && !/^\d{1,4}\s*[.)]/.test(l)) return false;
      return true;
    });

  if (lines.length === 0) return [];

  const numberedStartRegex = /^(\d{1,4})\s*[.)]\s*(.+)$/;
  const numberedHits = lines.filter(l => numberedStartRegex.test(l)).length;

  // Mode A: Numbered compilation (e.g. 1..350 IELTS Task 2 questions across 34 pages)
  if (numberedHits >= 2) {
    const items = [];
    let current = null;

    for (const line of lines) {
      const m = line.match(numberedStartRegex);
      if (m) {
        const num = Number(m[1]);
        const rest = m[2].trim();
        // Guard against false-positive year/decimal at start of wrapped line unless sequential/plausible
        const isPlausibleNextNumber =
          !current ||
          (num > 0 && num <= 2500 && (num >= current.number || num === 1 || Math.abs(num - current.number) <= 20));
        if (isPlausibleNextNumber && rest.length >= 4) {
          if (current) items.push(current);
          current = { number: num, parts: [rest] };
          continue;
        }
      }
      if (current) {
        current.parts.push(line);
      }
    }
    if (current) items.push(current);

    return items
      .map(it => ({
        sourceNumber: it.number,
        prompt: cleanTask2PromptText(it.parts.join(' '))
      }))
      .filter(it => it.prompt.split(/\s+/).length >= 6);
  }

  // Mode B: Unnumbered paragraphs / bulleted list
  const rawParagraphs = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(b => b.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean);

  if (rawParagraphs.length >= 2) {
    return rawParagraphs
      .map((p, idx) => ({
        sourceNumber: idx + 1,
        prompt: cleanTask2PromptText(p)
      }))
      .filter(it => it.prompt.split(/\s+/).length >= 6);
  }

  // Single block fallback: split after question prompts ("Agree or disagree?", "give your own opinion.", etc.)
  const splitByEndings = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split(
      /(?<=(?:agree\s*(?:or|\/|hay)\s*disagree\??|give\s+your\s+(?:own\s+)?opinions?\.?|outweigh\s+(?:the\s+|its\s+)?(?:disadvantages|drawbacks|advantages|problems)\??|positive\s+(?:or|and|hay)\s+negative\s+(?:development|trend|characteristic|impact|situation|one)\??|(?:reasons|causes)\s*(?:and|\+)\s*(?:solutions|measures)\??))\s+/i
    )
    .map(s => cleanTask2PromptText(s))
    .filter(s => s.split(/\s+/).length >= 6);

  return splitByEndings.map((prompt, idx) => ({
    sourceNumber: idx + 1,
    prompt
  }));
}

/**
 * Deterministic IELTS Task 2 Question Type classifier (used as instant baseline & fallback).
 */
export function detectTask2QuestionTypeFallback(prompt = '') {
  const lower = String(prompt || '').toLowerCase();

  if (/\bdiscuss\s+both\s+(?:these\s+|the\s+)?(?:views?|sides?)\b|\bdiscuss\s*&\s*state\s+your\s+opinion\b/.test(lower)) {
    return 'both_views';
  }
  if (
    /\b(?:advantages?|benefits?)\b[\s\S]{0,60}\b(?:disadvantages?|drawbacks?|problems?)\b|\b(?:disadvantages?|drawbacks?)\b[\s\S]{0,60}\b(?:advantages?|benefits?)\b/.test(
      lower
    )
  ) {
    // Check if it ALSO asks "Why is this happening?" -> still classified under pros_cons or two_questions;
    // If pure advantages/disadvantages or outweigh -> pros_cons
    if (/\bwhy\b/.test(lower) && /\?.*\?/.test(lower)) {
      return 'two_questions';
    }
    return 'pros_cons';
  }
  if (/\bpositive\s*(?:or|and|\/|hay|\? or)\s*negative\b/.test(lower)) {
    if (/\b(?:why|what\s+are\s+the\s+reasons|how\s+do\s+you\s+think)\b/.test(lower) && (lower.match(/\?/g) || []).length >= 2) {
      return 'two_questions';
    }
    return 'pros_cons';
  }
  if (
    /\b(?:causes?|reasons?|problems?)\b[\s\S]{0,80}\b(?:solutions?|measures?|can\s+be\s+done|solve|address|encourage|effects?)\b/.test(
      lower
    ) &&
    !/\bagree\b/.test(lower)
  ) {
    return 'reason_problem_solution';
  }
  if (/\b(?:agree|disagree)\b|\bto\s+what\s+extent\s+do\s+you\s+agree\b/.test(lower)) {
    return 'agree_disagree';
  }
  if ((lower.match(/\?/g) || []).length >= 2) {
    return 'two_questions';
  }
  return 'agree_disagree';
}

const TOPIC_KEYWORD_RULES = [
  { id: 'space_exploration', rx: /\b(space exploration|mars|other planets|intelligent life|astronaut|outer space|universe)\b/i },
  { id: 'animals_wildlife_conservation', rx: /\b(wild animals|animal species|extinct|wildlife|dinosaurs|exploiting animals|zoo|endangered)\b/i },
  { id: 'crime_law_military', rx: /\b(crime|criminals|prison|ex-prisoners|punish|lawbreakers|robbery|police|legal system|military|army)\b/i },
  { id: 'art_music', rx: /\b(artists|painters|musicians|poets|art classes|painting|drawing|poetry|works of art)\b/i },
  { id: 'history_museums_heritage', rx: /\b(museum|art galleries|historical objects|local history|world history|family history|previous generations|heritage)\b/i },
  { id: 'language_communication', rx: /\b(foreign language|new language|english as a global language|invent a new language|written texts|write by hand|handwriting)\b/i },
  { id: 'architecture_housing', rx: /\b(free housing|shortage of housing|build more housing|vertical city|horizontal city|tall buildings|apartments|homes in specific areas)\b/i },
  { id: 'food_agriculture', rx: /\b(food|junk food|fast food|fruits? and vegetables|imported food|local food|nutrition|nutritious|diet|farm)\b/i },
  { id: 'transport', rx: /\b(bicycle|cyclist|road safety|driving test|cars|motorcycles|public transport|air travel|traffic|congestion tax|vehicle-free|fuel)\b/i },
  { id: 'environment_energy', rx: /\b(climate change|environmental|pollution|recycling|household waste|natural resources|fossil fuels|wind and solar|fresh water|freshwater|plant trees)\b/i },
  { id: 'news_media_advertising', rx: /\b(advertis|newspapers|news reports|good news|media|television|tv programmes|films and movies|celebrities|social media)\b/i },
  { id: 'sport_leisure', rx: /\b(sport|athletes|football|tennis|extreme sports|sky diving|sporting events|team sports|video games|electronic games|computer games|free-time activities)\b/i },
  { id: 'tourism_culture', rx: /\b(tourist|organized tours|travel to other countries|traveling more|customs and traditions|traditional ways|single world culture|foreign movies)\b/i },
  { id: 'consumerism_materialism', rx: /\b(consumer goods|shops open|out-of-town stores|credit card|fashion and consumer|spending large amount of money|cosmetic surgery|plastic surgery)\b/i },
  { id: 'technology_science', rx: /\b(robots|artificial intelligence|computers|internet|mobile phones|technology|scientific research|inventions)\b/i },
  { id: 'globalization_international_relations', rx: /\b(multinational|globalization|international cooperation|developing countries|charity organizations|global issues|between countries)\b/i },
  { id: 'government_funding_public_services', rx: /\b(public money|government should fund|public libraries|public services|hospitals, schools and public services|tax)\b/i },
  { id: 'family_parents_children', rx: /\b(parents|fathers|mothers|parenting|child's development|children|elderly|retire|old people|older people|live alone|family)\b/i },
  { id: 'work_employment', rx: /\b(employers|employees|working hours|working days|salaries|salary|change jobs|careers|interviews|unemployed|senior management|work hard)\b/i },
  { id: 'economy_business', rx: /\b(economic|wealth|rich|businesses|social responsibilities|make more sales|factories)\b/i },
  { id: 'city_urbanization', rx: /\b(mega-cities|large cities|big cities|countryside|city centres|population of many cities|urban)\b/i },
  { id: 'health_lifestyle', rx: /\b(healthy lifestyle|health|obesity|overweight|exercise|medical care|healthcare|illness)\b/i },
  { id: 'education', rx: /\b(school|university|students|tuition|teachers|subjects|libraries|academic|vocational training|educate)\b/i },
  { id: 'social_issues_demographics_psychology', rx: /\b(anti-social|peer pressure|ambition|competitiveness|luck|ideal society|happier society|happiness|getting old|under the age of 15)\b/i }
];

export function detectTask2TopicFallback(prompt = '') {
  const text = String(prompt || '');
  for (const rule of TOPIC_KEYWORD_RULES) {
    if (rule.rx.test(text)) return rule.id;
  }
  return 'social_issues_demographics_psychology';
}

/**
 * Deterministic fallback that turns an IELTS Task 2 prompt into a clean academic noun-phrase title
 * when AI is unavailable or omits an item.
 */
export function buildFallbackNounPhraseTitle(prompt = '') {
  const clean = cleanTask2PromptText(prompt);
  // Strip trailing instruction sentences ("To what extent...", "Discuss both views...", "Do you agree...", etc.)
  const coreStatement = clean
    .replace(
      /\s*(?:To what extent[^?]*\??|Do you (?:agree|think|believe)[^?]*\??|Discuss both[^.]*\.?|What are the (?:causes|reasons|problems|advantages|effects)[^?]*\??|Why is this[^?]*\??|What can be done[^?]*\??|Agree\s*(?:or|\/|hay)\s*disagree\??|Is this a positive[^?]*\??|Reasons\?\s*Solutions\??|Causes\s*\+\s*Solutions\.?)+$/gi,
      ''
    )
    .trim();

  const firstSentence = (coreStatement.split(/(?<=[.!?])\s+/)[0] || clean)
    .replace(/[.!?]+$/, '')
    .trim();

  // Strip generic framing clauses ("Some people think/believe/argue that...", "In many countries, ...", "Nowadays, ...")
  let body = firstSentence
    .replace(
      /^(?:Nowadays,?\s*|Today,?\s*|In recent years,?\s*|In many (?:countries|cities|parts of the world),?\s*|In some (?:countries|societies|cities),?\s*|It is (?:argued|believed|suggested|often said) that\s*|Some (?:people|experts|scientists) (?:think|believe|argue|say|state|claim) (?:that\s*)?|Many people (?:believe|think|say) (?:that\s*)?)+/i,
      ''
    )
    .trim();

  // Convert common modal "X should be Y" / "X should do Y" into nominal phrase "The necessity of..." or noun-led phrase
  const modalShouldMatch = body.match(/^([a-z0-9\s,'-]+?)\s+should\s+(?:not\s+)?be\s+([a-z]+ed)\b(.*)$/i);
  if (modalShouldMatch) {
    const subj = modalShouldMatch[1].trim();
    const pp = modalShouldMatch[2].trim();
    const tail = modalShouldMatch[3].trim();
    body = `The policy of having ${subj.toLowerCase()} ${pp.toLowerCase()} ${tail}`.replace(/\s+/g, ' ').trim();
  } else if (/^everyone should stay at school until the age of 18/i.test(body)) {
    body = 'The enforcement of compulsory education until the age of eighteen';
  } else if (/^[a-z0-9\s,'-]+?\s+should\s+/i.test(body)) {
    const m2 = body.match(/^([a-z0-9\s,'-]+?)\s+should\s+(not\s+)?([a-z]+)\b(.*)$/i);
    if (m2) {
      const verb = m2[3].toLowerCase();
      const gerund =
        verb.endsWith('e') && !verb.endsWith('ee')
          ? `${verb.slice(0, -1)}ing`
          : `${verb}ing`;
      const neg = m2[2] ? 'avoiding ' : '';
      body = `The practice of ${m2[1].trim().toLowerCase()} ${neg}${gerund}${m2[4] || ''}`.replace(/\s+/g, ' ').trim();
    }
  } else if (!/^(?:the|a|an|[a-z]+ing)\b/i.test(body)) {
    body = `The issue of ${body.charAt(0).toLowerCase()}${body.slice(1)}`;
  }

  const words = body.split(/\s+/).filter(Boolean);
  const clipped = words.length > 14 ? words.slice(0, 14).join(' ').replace(/[,:;]+$/, '') : words.join(' ');
  if (!clipped) return 'Academic essay topic in IELTS Writing Task 2';
  return clipped.charAt(0).toUpperCase() + clipped.slice(1);
}

export function normalizeNounPhraseTitle(rawTitle = '', fallbackPrompt = '') {
  let t = String(rawTitle || '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/^(?:Task\s*[12]\s*[:\-–]\s*|Topic\s*[:\-–]\s*)/i, '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!t || t.length < 4) {
    return buildFallbackNounPhraseTitle(fallbackPrompt);
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Calls Gemini AI on a chunk of ~35 Task 2 prompts to classify Topic + Question Type
 * and generate an academic English noun-phrase title for each prompt.
 */
async function classifyTask2ChunkWithAi(chunkItems, { apiKey }) {
  const topicSpec = DAILY_WRITING_T2_TOPICS.map(t => `${t.id} (${t.label})`).join(', ');
  const qTypeSpec = DAILY_WRITING_T2_QUESTION_TYPES.map(q => `${q.id} (${q.label})`).join(', ');

  const payloadLines = chunkItems.map((it, idx) => `${idx}: ${it.prompt}`).join('\n');

  const promptText = `You are a Senior Cambridge IELTS Writing Task 2 Curriculum Designer.
Classify EVERY IELTS Writing Task 2 prompt below and generate an academic English NOUN-PHRASE title for each one.

ALLOWED "topic" IDs (pick EXACTLY ONE id from this list):
${topicSpec}

ALLOWED "type" IDs (pick EXACTLY ONE id from this list):
- agree_disagree : Opinion / Agree or Disagree ("To what extent do you agree or disagree?", "Do you agree or disagree?")
- both_views : Discussion + Opinion ("Discuss both views and give your opinion")
- pros_cons : Advantages & Disadvantages OR Positive / Negative Development ("Do the advantages outweigh the disadvantages?", "What are the advantages and disadvantages?", "Is this a positive or negative development?")
- reason_problem_solution : Causes / Problems & Solutions ("Why is this happening? What measures/solutions can be taken?", "Causes and solutions")
- two_questions : Two-Part / Direct Questions (two distinct analytical questions that are NOT pure cause+solution, e.g. "Why has this happened? Is this a positive or negative development?" or "What are the reasons? Are arts as important as science?")
(${qTypeSpec})

STRICT RULE FOR "title" (NOUN PHRASE ONLY):
- Must be a concise, natural C1/C2 academic English NOUN PHRASE (6–13 words) built around the core head nouns / nominalized theme of the prompt.
- Sentence case (capitalize ONLY the first word and proper nouns like Internet, Earth, Mars, English).
- NO finite sentences, NO question marks, NO periods at the end, NO numbering, NO "Task 2:" prefix!
- Examples of exact desired style:
  * Prompt: "Everyone should stay at school until the age of 18. Agree/disagree?"
    -> "title": "The enforcement of compulsory education until the age of eighteen", "topic": "education", "type": "agree_disagree"
  * Prompt: "In many countries, people are choosing other means of transport rather than bicycles. Why is this happening? What can be done to encourage people to use bicycles more often?"
    -> "title": "The decline in bicycle usage and promotion of urban cycling", "topic": "transport", "type": "reason_problem_solution"
  * Prompt: "Some people think that the government should provide assistance to all kinds of artists, including painters, musicians and poets. However, other people think that this is a waste of money. Discuss both views and give your own opinion."
    -> "title": "Government financial assistance for painters, musicians and poets", "topic": "art_music", "type": "both_views"

INPUT PROMPTS (${chunkItems.length} items, indexed 0..${chunkItems.length - 1}):
${payloadLines}

Return ONLY valid JSON with key "items" containing ${chunkItems.length} objects:
{
  "items": [
    { "i": 0, "title": "...", "topic": "education", "type": "agree_disagree" }
  ]
}`;

  const { parsed, usedModel } = await callGeminiGenerateJson({
    apiKey,
    promptText,
    temperature: 0.1
  });

  const arr = Array.isArray(parsed?.items) ? parsed.items : [];
  const byIdx = new Map();
  arr.forEach((row, pos) => {
    const idx = Number.isFinite(Number(row?.i)) ? Number(row.i) : pos;
    byIdx.set(idx, row);
  });

  return {
    usedModel,
    results: chunkItems.map((orig, idx) => {
      const hit = byIdx.get(idx) || {};
      const rawTopic = String(hit.topic || '').trim();
      const rawType = String(hit.type || '').trim();
      return {
        ...orig,
        title: normalizeNounPhraseTitle(hit.title, orig.prompt),
        writingTask2Topic: VALID_T2_TOPIC_IDS.has(rawTopic)
          ? rawTopic
          : detectTask2TopicFallback(orig.prompt),
        writingTask2QuestionType: VALID_T2_QTYPE_IDS.has(rawType)
          ? rawType
          : detectTask2QuestionTypeFallback(orig.prompt),
        aiClassified: Boolean(hit.title)
      };
    })
  };
}

/**
 * OCRs a scanned (image-only) PDF for Task 2 prompts in small page batches via Gemini Vision.
 */
async function extractScannedPdfTask2PromptsWithVision(pdfFile, { apiKey, onProgress, signal }) {
  const renderedPages = await renderPdfPagesToImages(pdfFile, {
    scale: 1.65,
    maxPages: 80,
    signal,
    onProgress: ({ donePages, totalPages }) => {
      onProgress?.({
        phase: 'ocr',
        done: donePages,
        total: totalPages,
        message: `Đang quét ảnh trang PDF (${donePages}/${totalPages})...`
      });
    }
  });

  const allPrompts = [];
  const pageBatchSize = 4;
  for (let i = 0; i < renderedPages.length; i += pageBatchSize) {
    if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
    const slice = renderedPages.slice(i, i + pageBatchSize);
    const promptText = `Transcribe ALL IELTS Writing Task 2 essay prompts visible on these ${slice.length} page(s).
Preserve complete wording of each prompt. Merge lines belonging to the same prompt. Ignore page headers/footers.
Return ONLY valid JSON:
{
  "prompts": [
    "Full Task 2 essay prompt 1...",
    "Full Task 2 essay prompt 2..."
  ]
}`;
    const { parsed } = await callGeminiGenerateJson({
      apiKey,
      promptText,
      images: slice.map(p => p.dataUrl),
      temperature: 0.1
    });
    const list = Array.isArray(parsed?.prompts) ? parsed.prompts : [];
    list.forEach(p => {
      const cleaned = cleanTask2PromptText(p);
      if (cleaned.split(/\s+/).length >= 6) {
        allPrompts.push({
          sourceNumber: allPrompts.length + 1,
          prompt: cleaned
        });
      }
    });
  }

  return allPrompts;
}

/**
 * Full Bulk Task 2 AI Pipeline:
 * Supports 350+ prompts in PDF(s) and/or pasted raw text, classifies Topic + Question Type,
 * and names every test using an academic noun phrase.
 */
export async function runBulkTask2AiPipeline({
  pdfFiles = [],
  docxItems = [],
  rawPastedText = '',
  apiKey = '',
  aiConfigured = false,
  useAi = true,
  onProgress = null,
  signal = null
}) {
  const rawChunks = [];
  const hasAiAccess = Boolean(useAi && (String(apiKey || '').trim() || aiConfigured));

  // 0. Extract prompts from uploaded Word (.docx) files (direct or unpacked from .zip)
  for (let dIdx = 0; dIdx < docxItems.length; dIdx += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
    const doc = docxItems[dIdx];
    const docText = String(doc?.rawText || '').trim();
    if (!docText) continue;
    const parsedFromDoc = parseTask2PromptsFromRawText(docText);
    if (parsedFromDoc.length > 0) {
      rawChunks.push(...parsedFromDoc);
    } else {
      // Single unnumbered prompt inside a single .docx file
      const cleaned = cleanTask2PromptText(docText.split(/\n{2,}/).slice(0, 2).join(' '));
      if (cleaned.split(/\s+/).length >= 8) {
        rawChunks.push({
          sourceNumber: rawChunks.length + 1,
          prompt: cleaned
        });
      }
    }
  }

  // 1. Extract prompts from all uploaded PDFs
  for (let fIdx = 0; fIdx < pdfFiles.length; fIdx += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
    const file = pdfFiles[fIdx];
    onProgress?.({
      phase: 'pdf',
      done: fIdx,
      total: pdfFiles.length,
      message: `Đang đọc file PDF "${file.name}"...`
    });

    const extracted = await extractPdfTextAndPageCount(file, {
      onProgress: ({ donePages, totalPages }) => {
        onProgress?.({
          phase: 'pdf',
          done: donePages,
          total: totalPages,
          message: `Đang đọc văn bản PDF "${file.name}" (trang ${donePages}/${totalPages})...`
        });
      }
    });

    const parsedFromText = parseTask2PromptsFromRawText(extracted.fullText);
    if (parsedFromText.length > 0) {
      rawChunks.push(...parsedFromText);
    } else if (hasAiAccess) {
      // Scanned image PDF -> OCR via Gemini Vision
      const scannedPrompts = await extractScannedPdfTask2PromptsWithVision(file, {
        apiKey,
        onProgress,
        signal
      });
      rawChunks.push(...scannedPrompts);
    }
  }

  // 2. Append any prompts from pasted raw text
  if (String(rawPastedText || '').trim()) {
    const pastedItems = parseTask2PromptsFromRawText(rawPastedText);
    rawChunks.push(...pastedItems);
  }

  // Deduplicate exact identical normalized prompt strings while keeping order
  const seenPrompts = new Set();
  const uniquePrompts = [];
  rawChunks.forEach((item, idx) => {
    const key = item.prompt.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seenPrompts.has(key)) return;
    seenPrompts.add(key);
    uniquePrompts.push({
      id: `w2_draft_${Date.now()}_${idx}`,
      sourceNumber: item.sourceNumber || uniquePrompts.length + 1,
      prompt: item.prompt
    });
  });

  if (uniquePrompts.length === 0) {
    throw new Error('Không tìm thấy câu hỏi Writing Task 2 nào trong file Word / PDF / văn bản đã tải lên.');
  }

  // 3. Classify & Name in parallel batches of 35 so 350+ prompts complete quickly without token truncation!
  const CHUNK_SIZE = 35;
  const CONCURRENCY = 2;
  const batches = [];
  for (let i = 0; i < uniquePrompts.length; i += CHUNK_SIZE) {
    batches.push({
      startIndex: i,
      items: uniquePrompts.slice(i, i + CHUNK_SIZE)
    });
  }

  const finalResults = new Array(uniquePrompts.length);
  let completedItems = 0;
  let usedModelName = hasAiAccess ? 'gemini' : 'smart-local-classifier';
  const warnings = [];

  onProgress?.({
    phase: 'ai',
    done: 0,
    total: uniquePrompts.length,
    message: hasAiAccess
      ? `AI đang đọc, phân loại Chủ đề · Dạng bài & Đặt tên danh từ cho ${uniquePrompts.length} đề Task 2...`
      : `Đang phân loại nhanh ${uniquePrompts.length} đề Task 2...`
  });

  let cursor = 0;
  const worker = async () => {
    while (cursor < batches.length) {
      if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
      const myBatchIdx = cursor;
      cursor += 1;
      const batch = batches[myBatchIdx];

      let processedSlice = null;
      if (hasAiAccess) {
        try {
          const aiRes = await classifyTask2ChunkWithAi(batch.items, { apiKey });
          if (aiRes.usedModel) usedModelName = aiRes.usedModel;
          processedSlice = aiRes.results;
        } catch (err) {
          warnings.push(
            `Nhóm câu ${batch.startIndex + 1}–${batch.startIndex + batch.items.length}: chuyển sang bộ phân loại dự phòng (${err?.message || 'lỗi mạng'}).`
          );
        }
      }

      if (!processedSlice) {
        processedSlice = batch.items.map(orig => ({
          ...orig,
          title: buildFallbackNounPhraseTitle(orig.prompt),
          writingTask2Topic: detectTask2TopicFallback(orig.prompt),
          writingTask2QuestionType: detectTask2QuestionTypeFallback(orig.prompt),
          aiClassified: false
        }));
      }

      processedSlice.forEach((item, offset) => {
        finalResults[batch.startIndex + offset] = {
          ...item,
          selected: true
        };
      });

      completedItems += batch.items.length;
      onProgress?.({
        phase: 'ai',
        done: Math.min(completedItems, uniquePrompts.length),
        total: uniquePrompts.length,
        message: `Đã xử lý ${Math.min(completedItems, uniquePrompts.length)} / ${uniquePrompts.length} đề Task 2...`
      });
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker())
  );

  return {
    items: finalResults.filter(Boolean),
    usedModel: usedModelName,
    warnings
  };
}

/**
 * Analyzes a single Task 1 image / PDF page with Gemini Vision:
 * - Extracts exact Task 1 prompt (or composes standard Cambridge Task 1 prompt if image is chart-only)
 * - Generates an academic noun-phrase title based on the chart's nouns
 * - Crops chart cleanly if surrounding exam text is present
 * - Classifies chart folder (Map / Process / Dynamic / Static) when in 'auto' mode
 */
async function analyzeSingleTask1VisualWithAi(visualItem, { apiKey, targetSubCategory }) {
  const promptText = `You are a Senior Cambridge IELTS Academic Writing Task 1 Test Designer.
Analyze this IELTS Writing Task 1 image/page and return structured JSON.

INSTRUCTIONS:
1. "nounTitle": Write a concise academic English NOUN-PHRASE title (5–12 words, sentence case, NO period, NO "Task 1:" prefix) built around the core nouns of the chart/map/diagram.
   - Example: "Average percentages of macronutrients consumed in Vietnamese meals"
   - Example: "Proposed redevelopment of Bankside Cultural Complex"
   - Example: "Stages in the manufacturing process of clay bricks"
2. "prompt":
   - If the IELTS Task 1 question prompt IS printed in the image, transcribe it cleanly (e.g. "The pie charts below show... Summarise the information by selecting and reporting the main features, and make comparisons where relevant."). Exclude any "TASK 2" text if printed below!
   - If the image contains ONLY a chart/graph/table/map/diagram WITHOUT a printed question paragraph, compose an authentic Cambridge IELTS Academic Writing Task 1 prompt accurately describing what the visual shows + "Summarise the information by selecting and reporting the main features, and make comparisons where relevant."
3. "subCategory": Classify into EXACTLY ONE of:
   - "w1_map" (maps, floor plans, town layouts before/after)
   - "w1_process" (process diagrams, life cycles, how something works/is produced)
   - "w1_dynamic" (charts/graphs/tables showing changes over 2+ years/time periods)
   - "w1_static" (charts/graphs/tables comparing categories at a single point in time or with no time trend)
4. "isPureChartImage" & "chartBox":
   - If the image is ALREADY just the visual figure/chart itself (no separate "TASK 1: You should spend..." or essay paragraphs above/below it), set "isPureChartImage": true and "chartBox": null.
   - If the image is a full document page containing BOTH printed exam instructions/paragraphs AND the visual chart/map/diagram, set "isPureChartImage": false and set "chartBox": [ymin, xmin, ymax, xmax] (0..1000 normalized coordinates) tightly enclosing ONLY the visual graphic + its chart title, axes, numbers, and legend (excluding external "TASK 1" prompt paragraphs and any "TASK 2" section!).

Return ONLY valid JSON:
{
  "nounTitle": "Average percentages of protein, carbohydrates and fibre in meals",
  "prompt": "The pie charts below show ... Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  "subCategory": "w1_static",
  "isPureChartImage": false,
  "chartBox": [160, 110, 630, 890]
}`;

  const { parsed, usedModel } = await callGeminiGenerateJson({
    apiKey,
    promptText,
    images: [visualItem.imageDataUrl],
    temperature: 0.1
  });

  const validBox = normalizeVisionChartBox(parsed?.chartBox);
  const boxAreaRatio = validBox
    ? ((validBox[2] - validBox[0]) * (validBox[3] - validBox[1])) / 1_000_000
    : 1;
  const shouldCrop = Boolean(validBox && !parsed?.isPureChartImage && boxAreaRatio < 0.88);
  const croppedUrl = shouldCrop
    ? await cropNormalizedBoxFromImage(visualItem.imageDataUrl, validBox, { paddingPct: 0.018 })
    : '';

  const rawSub = String(parsed?.subCategory || '').trim();
  const resolvedSubCategory =
    targetSubCategory && targetSubCategory !== 'auto' && VALID_T1_SUBCAT_IDS.has(targetSubCategory)
      ? targetSubCategory
      : VALID_T1_SUBCAT_IDS.has(rawSub)
      ? rawSub
      : 'w1_dynamic';

  const cleanPrompt = String(parsed?.prompt || '').trim() ||
    'The diagram below gives information for IELTS Academic Writing Task 1. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.';

  return {
    id: visualItem.id,
    sourceLabel: visualItem.sourceLabel,
    title: normalizeNounPhraseTitle(parsed?.nounTitle, cleanPrompt),
    prompt: cleanPrompt,
    dailySubCategory: resolvedSubCategory,
    imageUrl: croppedUrl || visualItem.imageDataUrl,
    croppedImageUrl: croppedUrl || '',
    fullImageUrl: visualItem.imageDataUrl,
    usingCropped: Boolean(croppedUrl),
    selected: true,
    usedModel
  };
}

/**
 * Deterministic fallback noun-phrase title specifically tuned for IELTS Writing Task 1 prompts
 * (e.g. "The bar chart below shows the amount of money invested..." -> "The amount of money invested...").
 */
function buildTask1NounTitleFromPrompt(prompt = '', fileName = '') {
  const firstSentence = String(prompt || '')
    .replace(/\r/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*Summarise the information.*$/i, '')
    .replace(/\s*Summarize the information.*$/i, '')
    .replace(/\s*You should spend about \d+ minutes[^.]*\./gi, '')
    .replace(/\s*Write at least \d+ words\.?/gi, '')
    .trim()
    .split(/(?<=[.!?])\s+/)[0] || '';

  const strippedLead = firstSentence
    .replace(/[.!?]+$/, '')
    .replace(
      /^The\s+(?:bar\s+charts?|pie\s+charts?|line\s+graphs?|charts?|graphs?|tables?|diagrams?|maps?|plans?|flow\s*charts?|illustrations?|pictures?|figures?|data)(?:\s+and\s+(?:bar\s+charts?|pie\s+charts?|line\s+graphs?|charts?|graphs?|tables?|diagrams?|maps?))?\s*(?:below|above|given|provided)?\s+(?:show|shows|illustrate|illustrates|compare|compares|give|gives|provide|provides|present|presents|depict|depicts|describe|describes|indicate|indicates|detail|details)(?:\s+information\s+(?:about|on))?\s+/i,
      ''
    )
    .trim();

  if (strippedLead && strippedLead.split(/\s+/).length >= 3) {
    const words = strippedLead.split(/\s+/).slice(0, 12);
    const joined = words.join(' ').replace(/[,:;]+$/, '').trim();
    if (joined.length >= 6) {
      return joined.charAt(0).toUpperCase() + joined.slice(1);
    }
  }

  const fromName = cleanEnglishTitleFromDocxFilename(fileName);
  if (fromName) return fromName;

  return buildFallbackNounPhraseTitle(prompt || fileName || 'IELTS Writing Task 1 Visual');
}

/**
 * Lightweight text-only Gemini batch call to polish noun-phrase titles (and confirm subCategory when auto)
 * for up to 35 Word (.docx) Task 1 items at once — 20x faster than per-image Vision calls.
 */
async function polishTask1DocxBatchWithAi(chunkItems, { apiKey }) {
  const payloadLines = chunkItems
    .map(
      (it, idx) =>
        `${idx}: [folder=${it.folderPath || 'none'}] [file=${it.fileName}] ${String(it.prompt || '').slice(0, 320)}`
    )
    .join('\n');

  const promptText = `You are a Senior Cambridge IELTS Academic Writing Task 1 Curriculum Designer.
For EACH Task 1 item below, generate a clean academic English NOUN-PHRASE title (5–11 words, sentence case, NO period, NO "Task 1:" prefix, ignore any Vietnamese shorthand filenames like "2 BÁNH" or "7 PTGT" and derive the title strictly from the English prompt) and confirm its chart category.

ALLOWED "subCategory" IDs:
- "w1_map" (maps, floor plans, town/site layouts)
- "w1_process" (process diagrams, manufacturing stages, life cycles)
- "w1_dynamic" (charts/graphs/tables showing trends across 2+ years/periods)
- "w1_static" (charts/graphs/tables comparing categories at 1 time point or without time trends)

ITEMS:
${payloadLines}

Return ONLY valid JSON:
{
  "items": [
    { "idx": 0, "title": "Total sales of a pharmaceutical company across three regions", "subCategory": "w1_dynamic" }
  ]
}`;

  const { parsed, usedModel } = await callGeminiGenerateJson({
    apiKey,
    promptText,
    images: [],
    temperature: 0.1
  });

  const outMap = new Map();
  if (Array.isArray(parsed?.items)) {
    parsed.items.forEach(row => {
      const idx = Number(row?.idx);
      if (Number.isInteger(idx) && idx >= 0 && idx < chunkItems.length) {
        outMap.set(idx, row);
      }
    });
  }

  return { outMap, usedModel };
}

/**
 * Full Bulk Task 1 AI Pipeline:
 * Expands N Word (.docx) files (direct or unpacked from Google Drive .zip / folders) + uploaded images + pasted screenshots + PDF pages
 * into N Task 1 exercises, extracts/writes prompts, crops charts, names each exercise with a noun phrase,
 * and routes them into the chosen or folder-detected Task 1 subfolder.
 */
export async function runBulkTask1AiPipeline({
  docxItems = [],
  visualSources = [],
  pdfFiles = [],
  targetSubCategory = 'w1_dynamic',
  useAiForDocx = true,
  apiKey = '',
  aiConfigured = false,
  onProgress = null,
  signal = null
}) {
  const hasAiAccess = Boolean(String(apiKey || '').trim() || aiConfigured);
  const warnings = [];
  const docxReadyDrafts = [];
  const expandedVisuals = [];
  let usedModelName = 'word-direct-import';

  // 0. Fast-path Word (.docx) items: exact prompt text + embedded chart image directly from XML/media
  if (docxItems.length > 0) {
    for (let i = 0; i < docxItems.length; i += 1) {
      if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
      const doc = docxItems[i];
      onProgress?.({
        phase: 'docx',
        done: i + 1,
        total: docxItems.length,
        message: `Đang tách chữ & ảnh từ file Word (${i + 1}/${docxItems.length}): ${doc.fileName}`
      });

      const rawPrompt = String(doc.prompt || doc.rawText || '').trim();
      const hasPromptText = rawPrompt.split(/\s+/).filter(Boolean).length >= 6;
      const hasImage = Boolean(doc.primaryImageUrl);

      // Case A: Word file only contains a pasted screenshot (no text) -> send to Vision pipeline
      if (!hasPromptText && hasImage) {
        const compressed = await compressVisualDataUrl(doc.primaryImageUrl, { maxWidth: 1400, quality: 0.88 });
        expandedVisuals.push({
          id: `w1_docx_vis_${Date.now()}_${i}`,
          sourceLabel: doc.folderPath ? `${doc.folderPath}/${doc.fileName}` : doc.fileName,
          imageDataUrl: compressed,
          inferredSubCategory: doc.inferredSubCategory,
          matchedFromFolder: doc.matchedFromFolder
        });
        continue;
      }

      if (!hasPromptText && !hasImage) {
        warnings.push(`${doc.fileName}: file Word trống (không có văn bản đề hay hình biểu đồ), đã bỏ qua.`);
        continue;
      }

      const compressedImg = hasImage
        ? await compressVisualDataUrl(doc.primaryImageUrl, { maxWidth: 1400, quality: 0.88 })
        : '';

      if (!hasImage) {
        warnings.push(`${doc.fileName}: chưa có hình ảnh nhúng trong file Word — bạn có thể gắn ảnh hoặc tạo hình bằng AI sau.`);
      }

      const resolvedSub =
        targetSubCategory && targetSubCategory !== 'auto' && VALID_T1_SUBCAT_IDS.has(targetSubCategory)
          ? targetSubCategory
          : VALID_T1_SUBCAT_IDS.has(doc.inferredSubCategory)
          ? doc.inferredSubCategory
          : 'w1_dynamic';

      const sourceLabelFull = doc.folderPath ? `${doc.folderPath.split('/').pop()} / ${doc.fileName}` : doc.fileName;
      docxReadyDrafts.push({
        id: doc.id || `w1_docx_${Date.now()}_${i}`,
        fileName: doc.fileName,
        folderPath: doc.folderPath || '',
        sourceLabel: sourceLabelFull,
        importSourceFile: sourceLabelFull,
        importWarning: !hasImage
          ? 'File Word chưa có hình biểu đồ nhúng — cần gắn ảnh hoặc tạo hình bằng AI.'
          : '',
        title: normalizeNounPhraseTitle(buildTask1NounTitleFromPrompt(rawPrompt, doc.fileName), rawPrompt),
        prompt: rawPrompt,
        modelAnswer: String(doc.modelAnswer || '').trim(),
        dailySubCategory: resolvedSub,
        matchedFromFolder: Boolean(doc.matchedFromFolder),
        imageUrl: compressedImg,
        croppedImageUrl: '',
        fullImageUrl: compressedImg,
        usingCropped: false,
        selected: true
      });
    }

    // Optional ultra-fast text-only AI title polishing in batches of 35 (2s for 50 docs!)
    if (docxReadyDrafts.length > 0 && useAiForDocx && hasAiAccess) {
      const BATCH_SIZE = 35;
      for (let start = 0; start < docxReadyDrafts.length; start += BATCH_SIZE) {
        if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
        const slice = docxReadyDrafts.slice(start, start + BATCH_SIZE);
        onProgress?.({
          phase: 'docx-ai',
          done: start,
          total: docxReadyDrafts.length,
          message: `AI đang chuẩn hóa tên Cụm Danh Từ học thuật cho ${slice.length} đề Word (${start + 1}–${start + slice.length}/${docxReadyDrafts.length})...`
        });
        try {
          const { outMap, usedModel } = await polishTask1DocxBatchWithAi(slice, { apiKey });
          if (usedModel) usedModelName = `${usedModel} (word-fast)`;
          slice.forEach((draft, offset) => {
            const aiRow = outMap.get(offset);
            if (!aiRow) return;
            if (aiRow.title) {
              draft.title = normalizeNounPhraseTitle(aiRow.title, draft.prompt);
            }
            // Only let AI override subCategory when target is 'auto' AND folder name didn't already pin it
            if (
              targetSubCategory === 'auto' &&
              !draft.matchedFromFolder &&
              VALID_T1_SUBCAT_IDS.has(String(aiRow.subCategory || '').trim())
            ) {
              draft.dailySubCategory = String(aiRow.subCategory).trim();
            }
          });
        } catch (err) {
          warnings.push(`Nhóm file Word ${start + 1}–${start + slice.length}: giữ tên rút trích tự động (${err?.message || 'lỗi AI'}).`);
        }
      }
    }
  }

  // 1. Normalize uploaded / pasted image items
  for (let i = 0; i < visualSources.length; i += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
    const src = visualSources[i];
    const rawUrl = src.dataUrl || (src.file ? await readFileAsDataUrl(src.file) : '');
    if (!rawUrl) continue;
    const compressed = await compressVisualDataUrl(rawUrl, { maxWidth: 1400, quality: 0.88 });
    expandedVisuals.push({
      id: `w1_vis_${Date.now()}_${i}`,
      sourceLabel: src.name || `Hình ${i + 1}`,
      imageDataUrl: compressed,
      inferredSubCategory: src.inferredSubCategory || src.file?._inferredSubCategory || '',
      matchedFromFolder: Boolean(src.inferredSubCategory || src.file?._inferredSubCategory)
    });
  }

  // 2. Render each page of uploaded PDF files into a Task 1 visual item
  for (let fIdx = 0; fIdx < pdfFiles.length; fIdx += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
    const pdfFile = pdfFiles[fIdx];
    const pages = await renderPdfPagesToImages(pdfFile, {
      scale: 1.85,
      maxPages: 80,
      signal,
      onProgress: ({ donePages, totalPages }) => {
        onProgress?.({
          phase: 'pdf',
          done: donePages,
          total: totalPages,
          message: `Đang tách trang ảnh từ PDF "${pdfFile.name}" (${donePages}/${totalPages})...`
        });
      }
    });
    pages.forEach(pg => {
      expandedVisuals.push({
        id: `w1_pdf_${Date.now()}_${fIdx}_p${pg.pageNumber}`,
        sourceLabel: `${pdfFile.name} • Trang ${pg.pageNumber}`,
        imageDataUrl: pg.dataUrl
      });
    });
  }

  if (docxReadyDrafts.length === 0 && expandedVisuals.length === 0) {
    throw new Error('Hãy tải lên ít nhất 1 file Word (.docx), file ZIP thư mục, hình ảnh hoặc file PDF đề Writing Task 1.');
  }

  const visionResults = new Array(expandedVisuals.length);
  if (expandedVisuals.length > 0) {
    let completed = 0;
    usedModelName = hasAiAccess ? 'gemini-vision' : 'local-image-import';
    const CONCURRENCY = 2;
    let cursor = 0;

    onProgress?.({
      phase: 'ai',
      done: 0,
      total: expandedVisuals.length,
      message: hasAiAccess
        ? `AI đang đọc biểu đồ, tự cắt hình & đặt tên danh từ cho ${expandedVisuals.length} đề hình ảnh / PDF...`
        : `Đang khởi tạo ${expandedVisuals.length} đề Task 1 từ hình ảnh...`
    });

    const worker = async () => {
      while (cursor < expandedVisuals.length) {
        if (signal?.aborted) throw new Error('Đã hủy tác vụ theo yêu cầu.');
        const idx = cursor;
        cursor += 1;
        const item = expandedVisuals[idx];
        const effectiveTargetSub =
          targetSubCategory && targetSubCategory !== 'auto' && VALID_T1_SUBCAT_IDS.has(targetSubCategory)
            ? targetSubCategory
            : item.matchedFromFolder && VALID_T1_SUBCAT_IDS.has(item.inferredSubCategory)
            ? item.inferredSubCategory
            : 'auto';

        if (hasAiAccess) {
          try {
            const analyzed = await analyzeSingleTask1VisualWithAi(item, {
              apiKey,
              targetSubCategory: effectiveTargetSub
            });
            if (analyzed.usedModel) usedModelName = analyzed.usedModel;
            visionResults[idx] = {
              ...analyzed,
              importSourceFile: item.sourceLabel,
              importWarning: ''
            };
          } catch (err) {
            const warnReason = `dùng ảnh gốc & tiêu đề mặc định (${err?.message || 'lỗi AI'})`;
            warnings.push(`${item.sourceLabel}: ${warnReason}.`);
            const fallbackSub =
              effectiveTargetSub !== 'auto' && VALID_T1_SUBCAT_IDS.has(effectiveTargetSub)
                ? effectiveTargetSub
                : 'w1_dynamic';
            visionResults[idx] = {
              id: item.id,
              sourceLabel: item.sourceLabel,
              importSourceFile: item.sourceLabel,
              importWarning: warnReason,
              title: `Visual data analysis (${item.sourceLabel.replace(/\.[^.]+$/, '')})`,
              prompt:
                'The chart/diagram below gives information for IELTS Academic Writing Task 1. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
              dailySubCategory: fallbackSub,
              imageUrl: item.imageDataUrl,
              croppedImageUrl: '',
              fullImageUrl: item.imageDataUrl,
              usingCropped: false,
              selected: true
            };
          }
        } else {
          const fallbackSub =
            effectiveTargetSub !== 'auto' && VALID_T1_SUBCAT_IDS.has(effectiveTargetSub)
              ? effectiveTargetSub
              : 'w1_dynamic';
          visionResults[idx] = {
            id: item.id,
            sourceLabel: item.sourceLabel,
            importSourceFile: item.sourceLabel,
            importWarning: 'Chưa cấu hình AI — dùng ảnh gốc & câu hỏi mặc định, cần chỉnh lại đề.',
            title: `Visual chart analysis #${idx + 1}`,
            prompt:
              'The chart/diagram below gives information for IELTS Academic Writing Task 1. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
            dailySubCategory: fallbackSub,
            imageUrl: item.imageDataUrl,
            croppedImageUrl: '',
            fullImageUrl: item.imageDataUrl,
            usingCropped: false,
            selected: true
          };
        }

        completed += 1;
        onProgress?.({
          phase: 'ai',
          done: completed,
          total: expandedVisuals.length,
          message: `Đã soạn xong ${completed} / ${expandedVisuals.length} đề hình ảnh / PDF...`
        });
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, expandedVisuals.length) }, () => worker())
    );
  }

  return {
    items: [...docxReadyDrafts, ...visionResults.filter(Boolean)],
    usedModel: usedModelName,
    warnings
  };
}

/**
 * Converts reviewed Task 1 draft items into complete Daily Zone test objects:
 * - Public ('public')
 * - Duration: 20 minutes (P1 = 20p)
 * - Attempts: Unlimited (maxAttempts = 0, flexible)
 */
export function buildDailyTask1TestObjects(
  draftItems = [],
  { hashtags = ['#ThiThật', '#DailyZone'], assignedClassIds = [] } = {}
) {
  const nowStamp = Date.now();
  const todayIso = new Date().toISOString().split('T')[0];
  const normalizedTags = normalizeTestHashtags(hashtags);

  return draftItems
    .filter(it => it && it.selected !== false && String(it.prompt || '').trim())
    .map((it, idx) => {
      const subCat = VALID_T1_SUBCAT_IDS.has(it.dailySubCategory) ? it.dailySubCategory : 'w1_dynamic';
      const base = createEmptySingleSkillTestForm('writing', {
        writingTaskScope: 'task1',
        dailySubCategory: subCat
      });
      return {
        ...base,
        id: `test-w1-bulk-${nowStamp}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        title: normalizeNounPhraseTitle(it.title, it.prompt),
        description: '',
        createdAt: todayIso,
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'writing',
        examCategory: 'daily_zone',
        dailySubCategory: subCat,
        writingTaskScope: 'task1',
        examPurpose: 'free_practice',
        priceVnd: 0,
        maxAttempts: 0,
        scheduleMode: 'flexible',
        openAt: null,
        dueAt: null,
        assignedClassIds: Array.isArray(assignedClassIds) ? assignedClassIds : [],
        hashtags: normalizedTags,
        importWarning: String(it.importWarning || '').trim(),
        importSourceFile: String(it.importSourceFile || it.sourceLabel || '').trim(),
        needsImportReview: Boolean(String(it.importWarning || '').trim()),
        antiCheatEnabled: true,
        antiCheatExplicitlyDisabled: false,
        allowInternalCopyPaste: false,
        allowViewAnswers: true,
        sectionOrder: ['writing'],
        sectionDurations: { listening: 10, reading: 20, writing: 20 },
        writing: {
          task1: {
            prompt: String(it.prompt || '').trim(),
            minWords: 150,
            imageUrl: String(it.imageUrl || '').trim(),
            modelAnswer: String(it.modelAnswer || '').trim()
          },
          task2: {
            prompt: '',
            minWords: 250,
            modelAnswer: ''
          }
        }
      };
    });
}

/**
 * Converts reviewed Task 2 draft items into complete Daily Zone test objects:
 * - Public ('public')
 * - Duration: 40 minutes (P2 = 40p)
 * - Attempts: Unlimited (maxAttempts = 0, flexible)
 * - Auto-assigned Topic + Question Type + Noun-phrase Title
 */
export function buildDailyTask2TestObjects(
  draftItems = [],
  { hashtags = ['#ThiThật', '#DailyZone'], assignedClassIds = [] } = {}
) {
  const nowStamp = Date.now();
  const todayIso = new Date().toISOString().split('T')[0];
  const normalizedTags = normalizeTestHashtags(hashtags);

  return draftItems
    .filter(it => it && it.selected !== false && String(it.prompt || '').trim())
    .map((it, idx) => {
      const topicId = VALID_T2_TOPIC_IDS.has(it.writingTask2Topic)
        ? it.writingTask2Topic
        : detectTask2TopicFallback(it.prompt);
      const qTypeId = VALID_T2_QTYPE_IDS.has(it.writingTask2QuestionType)
        ? it.writingTask2QuestionType
        : detectTask2QuestionTypeFallback(it.prompt);
      const base = createEmptySingleSkillTestForm('writing', {
        writingTaskScope: 'task2',
        dailySubCategory: 'w2_essay',
        writingTask2Topic: topicId,
        writingTask2QuestionType: qTypeId
      });
      return {
        ...base,
        id: `test-w2-bulk-${nowStamp}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        title: normalizeNounPhraseTitle(it.title, it.prompt),
        description: '',
        createdAt: todayIso,
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'writing',
        examCategory: 'daily_zone',
        dailySubCategory: 'w2_essay',
        writingTaskScope: 'task2',
        writingTask2Topic: topicId,
        writingTask2QuestionType: qTypeId,
        examPurpose: 'free_practice',
        priceVnd: 0,
        maxAttempts: 0,
        scheduleMode: 'flexible',
        openAt: null,
        dueAt: null,
        assignedClassIds: Array.isArray(assignedClassIds) ? assignedClassIds : [],
        hashtags: normalizedTags,
        importWarning: String(it.importWarning || '').trim(),
        importSourceFile: String(it.importSourceFile || it.sourceLabel || '').trim(),
        needsImportReview: Boolean(String(it.importWarning || '').trim()),
        antiCheatEnabled: true,
        antiCheatExplicitlyDisabled: false,
        allowInternalCopyPaste: false,
        allowViewAnswers: true,
        sectionOrder: ['writing'],
        sectionDurations: { listening: 10, reading: 20, writing: 40 },
        writing: {
          task1: {
            prompt: '',
            minWords: 150,
            imageUrl: '',
            modelAnswer: ''
          },
          task2: {
            prompt: String(it.prompt || '').trim(),
            minWords: 250,
            modelAnswer: String(it.modelAnswer || '').trim()
          }
        }
      };
    });
}

function attachMapImageToPartQuestions(part, imageUrl, nearText = '') {
  if (!part || !imageUrl) return part;
  const qs = Array.isArray(part.questions) ? part.questions : [];
  let updatedQuestions = qs;
  if (qs.length > 0) {
    const hasExplicitMapType = qs.some(q => q?.type === 'map_diagram' || q?.type === 'diagram_label');
    const nearRangeMatch = /\bQuestions?\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\b/i.exec(String(nearText || ''));
    const nearStart = nearRangeMatch ? Number(nearRangeMatch[1]) : null;
    const nearEnd = nearRangeMatch ? Number(nearRangeMatch[2]) : null;

    if (hasExplicitMapType) {
      updatedQuestions = qs.map(q =>
        q?.type === 'map_diagram' || q?.type === 'diagram_label'
          ? { ...q, imageUrl: q.imageUrl || imageUrl }
          : q
      );
    } else if (nearStart !== null && nearEnd !== null && nearEnd >= nearStart) {
      updatedQuestions = qs.map(q => {
        const qNum = Number(q?.questionNumber ?? q?.blankNum);
        return Number.isFinite(qNum) && qNum >= nearStart && qNum <= nearEnd
          ? { ...q, imageUrl: q.imageUrl || imageUrl }
          : q;
      });
    } else {
      const hasMapCue = qs.some(q =>
        /\b(?:map|plan|diagram|floor\s*plan|flowchart|label\s+the)\b/i.test(`${q?.instruction || ''} ${q?.question || ''}`)
      );
      if (hasMapCue) {
        updatedQuestions = qs.map(q =>
          /\b(?:map|plan|diagram|floor\s*plan|flowchart|label\s+the)\b/i.test(`${q?.instruction || ''} ${q?.question || ''}`)
            ? { ...q, imageUrl: q.imageUrl || imageUrl }
            : q
        );
      }
    }
  }
  return {
    ...part,
    imageUrl,
    hasMapImage: true,
    questions: updatedQuestions
  };
}

function attachEmbeddedDocxImagesToListeningParts(parts = [], images = []) {
  const list = Array.isArray(parts) ? parts.map(p => ({ ...p })) : [];
  const imgs = Array.isArray(images) ? images.filter(im => im?.dataUrl) : [];
  if (list.length === 0 || imgs.length === 0) return list;

  const findBestPartIdxForImage = (img, imgIdx1Based) => {
    // 1. Explicit AI mapImageIndex match
    const byAi = list.findIndex(p => Number(p?.mapImageIndex) === imgIdx1Based && !p.imageUrl);
    if (byAi >= 0) return byAi;

    // 2. Question number range mentioned right next to the image in the Word document (e.g. "Questions 17 - 20")
    const nearM = /\bQuestions?\s*(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?\b/i.exec(String(img.nearText || ''));
    if (nearM) {
      const targetQ = Number(nearM[1]);
      const byQ = list.findIndex(
        p =>
          !p.imageUrl &&
          Array.isArray(p.questions) &&
          p.questions.some(q => Number(q?.questionNumber ?? q?.blankNum) === targetQ)
      );
      if (byQ >= 0) return byQ;
    }

    // 3. First part with map_diagram questions or hasMapImage flag
    const byMapType = list.findIndex(
      p =>
        !p.imageUrl &&
        (p.hasMapImage ||
          (Array.isArray(p.questions) && p.questions.some(q => q?.type === 'map_diagram' || q?.type === 'diagram_label')))
    );
    if (byMapType >= 0) return byMapType;

    // 4. Fallback to partIndexHint from document flow
    const hint = Number(img.partIndexHint);
    if (Number.isInteger(hint) && hint >= 0 && hint < list.length && !list[hint].imageUrl) {
      return hint;
    }
    return list.findIndex(p => !p.imageUrl);
  };

  imgs.forEach((img, idx) => {
    const targetIdx = findBestPartIdxForImage(img, idx + 1);
    if (targetIdx >= 0 && list[targetIdx]) {
      list[targetIdx] = attachMapImageToPartQuestions(list[targetIdx], img.dataUrl, img.nearText || '');
    }
  });

  return list;
}

/**
 * Parses uploaded optional Answer Key file(s) (.docx, .pdf, .xlsx, .csv, .txt, or images)
 * into structured per-Test answer key bundles, automatically running Gemini Vision OCR on
 * embedded scanned tables inside .docx/.pdf or standalone key images.
 */
export async function parseUploadedListeningAnswerKeyFiles(
  answerKeyFiles = [],
  { apiKey = '', onProgress = null, signal = null, expectedTestCount = 0 } = {}
) {
  const files = Array.from(answerKeyFiles || []).filter(Boolean);
  const allBundles = [];
  const warnings = [];
  let usedModel = '';

  const runImageOcr = async (imageDataUrls = [], sectionTitle = '') => {
    if (!Array.isArray(imageDataUrls) || imageDataUrls.length === 0) return '';
    const res = await extractAnswerKeyFromMedia({
      apiKey,
      images: imageDataUrls,
      extraText: sectionTitle ? `This answer key table belongs to: ${sectionTitle}` : ''
    });
    if (res?.usedModel && !usedModel) usedModel = res.usedModel;
    return res?.keyText || '';
  };

  for (let i = 0; i < files.length; i += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tiến trình trích xuất AI.');
    const file = files[i];
    const name = String(file.name || `answer-key-${i + 1}`);
    const lower = name.toLowerCase();

    onProgress?.({
      phase: 'answer_key',
      done: i,
      total: files.length,
      message: `Đang đọc File Đáp Án (${i + 1}/${files.length}): ${name}...`
    });

    try {
      if (lower.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const ordered = await extractOrderedDocxBlocks(file, name);
        const bundles = await parseMultiTestAnswerKeyBlocks(ordered.blocks, {
          fallbackTitle: name.replace(/\.docx$/i, ''),
          ocrImageFn: async (imgs, secTitle) => {
            onProgress?.({
              phase: 'answer_key',
              done: i,
              total: files.length,
              message: `AI Vision đang đọc ảnh bảng đáp án trong "${name}" (${secTitle})...`
            });
            return runImageOcr(imgs, secTitle);
          }
        });
        allBundles.push(...bundles);
      } else if (lower.endsWith('.xlsx') || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
        const sheets = await extractXlsxSheetsFromBuffer(file);
        const bundles = await parseMultiTestAnswerKeyFromSpreadsheet({ sheets, fileName: name });
        allBundles.push(...bundles);
      } else if (lower.endsWith('.csv') || lower.endsWith('.txt') || file.type === 'text/csv' || file.type === 'text/plain') {
        const text = await file.text();
        const bundles = lower.endsWith('.csv')
          ? await parseMultiTestAnswerKeyFromSpreadsheet({ csvText: text, fileName: name })
          : await parseMultiTestAnswerKeyBlocks([{ type: 'text', text }], {
              fallbackTitle: name.replace(/\.[^.]+$/, '')
            });
        allBundles.push(...bundles);
      } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        const extractedPdf = await extractPdfTextAndPageCount(file);
        const textBlocks = extractedPdf.pageTexts.map(pt => ({ type: 'text', text: pt.text }));
        const localBundles = await parseMultiTestAnswerKeyBlocks(textBlocks, {
          fallbackTitle: name.replace(/\.pdf$/i, '')
        });
        const totalLocalAnswers = localBundles.reduce((s, b) => s + b.answerCount, 0);
        const hasSparseSection = localBundles.some(b => b.answerCount < 15);
        const missingExpectedBundles =
          Number(expectedTestCount) > 1 && localBundles.length < Number(expectedTestCount);

        // If PDF has image-based answer pages, sparse text sections, or fewer bundles than expected tests, run Gemini Vision multi-test key OCR
        if (totalLocalAnswers < 15 || hasSparseSection || missingExpectedBundles) {
          onProgress?.({
            phase: 'answer_key',
            done: i,
            total: files.length,
            message: `AI Vision đang đọc bảng đáp án (kể cả trang ảnh) trong PDF "${name}"...`
          });
          const pdfDataUrl = await readFileAsDataUrl(file);
          const aiRes = await extractMultiTestAnswerKeysFromMedia({
            apiKey,
            documents: [pdfDataUrl],
            extraText: `File name: ${name}. Note: Some tests in this PDF may have scanned image answer tables while other tests have plain-text lists. Extract ALL tests accurately.`
          });
          if (aiRes?.usedModel && !usedModel) usedModel = aiRes.usedModel;
          const aiBundles = Array.isArray(aiRes?.bundles) ? aiRes.bundles : [];
          // Merge: prefer deterministic text bundle when >= 30 answers, use Vision bundle for image-based sections
          if (localBundles.length > 0 && aiBundles.length > 0) {
            const merged = aiBundles.map(ab => {
              const localHit = localBundles.find(
                lb =>
                  lb.answerCount >= 30 &&
                  lb.title.toLowerCase().replace(/[^a-z0-9]+/g, '') ===
                    ab.title.toLowerCase().replace(/[^a-z0-9]+/g, '')
              );
              return localHit || ab;
            });
            allBundles.push(...merged);
          } else {
            allBundles.push(...(aiBundles.length > 0 ? aiBundles : localBundles));
          }
        } else {
          allBundles.push(...localBundles);
        }
      } else if (file.type?.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) {
        onProgress?.({
          phase: 'answer_key',
          done: i,
          total: files.length,
          message: `AI Vision đang đọc ảnh bảng đáp án "${name}"...`
        });
        const imgUrl = await readFileAsDataUrl(file);
        const aiRes = await extractMultiTestAnswerKeysFromMedia({
          apiKey,
          images: [imgUrl],
          extraText: `Image file name: ${name}`
        });
        if (aiRes?.usedModel && !usedModel) usedModel = aiRes.usedModel;
        allBundles.push(...(aiRes?.bundles || []));
      } else {
        warnings.push(`File đáp án "${name}": chưa hỗ trợ định dạng này (hãy dùng .docx, .pdf, .xlsx, .csv hoặc ảnh).`);
      }
    } catch (err) {
      warnings.push(`File đáp án "${name}": ${err?.message || 'Không thể đọc bảng đáp án.'}`);
    }
  }

  return {
    bundles: allBundles.map((b, idx) => ({ ...b, index: idx })),
    warnings,
    usedModel
  };
}

/**
 * Applies uploaded Answer Key file(s) directly onto existing extracted Listening drafts
 * without re-running exam AI extraction.
 */
export async function applyUploadedAnswerKeyFilesToListeningDrafts({
  drafts = [],
  answerKeyFiles = [],
  apiKey = '',
  onProgress = null,
  signal = null
} = {}) {
  const parsedKeys = await parseUploadedListeningAnswerKeyFiles(answerKeyFiles, {
    apiKey,
    onProgress,
    signal,
    expectedTestCount: Array.isArray(drafts) ? drafts.length : 0
  });
  const matched = matchAnswerKeyBundlesToListeningDrafts(drafts, parsedKeys.bundles);
  return {
    ...matched,
    keyBundles: parsedKeys.bundles,
    warnings: parsedKeys.warnings,
    usedModel: parsedKeys.usedModel
  };
}

/**
 * Bulk Listening Word (.docx) & PDF -> AI extraction pipeline.
 * - Supports both .docx and .pdf (including multi-test files like TEST 6..10 in 1 file)
 * - Preserves embedded Map/Diagram images in .docx and auto-crops Maps in .pdf
 * - Optional bundled Answer Key file (.docx/.pdf/.xlsx/.csv/Image) auto-matched to each test
 * - Audio files are NOT required at import time (audioUrl defaults to '' so teachers attach MP3 later).
 */
export async function runBulkListeningAiPipeline({
  examFiles = [],
  pdfFiles = [],
  answerKeyFiles = [],
  apiKey = '',
  onProgress,
  onDraftReady,
  signal
} = {}) {
  const files = Array.from(examFiles.length > 0 ? examFiles : pdfFiles || []).filter(Boolean);
  if (files.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 file Word (.docx) hoặc PDF đề Listening.');
  }

  const drafts = [];
  const warnings = [];
  let usedModel = '';

  // 1. Pre-parse optional bundled Answer Key files (if provided) so we can match answers per test!
  let keyBundles = [];
  if (Array.isArray(answerKeyFiles) && answerKeyFiles.length > 0) {
    const keyRes = await parseUploadedListeningAnswerKeyFiles(answerKeyFiles, {
      apiKey,
      onProgress,
      signal
    });
    keyBundles = keyRes.bundles || [];
    warnings.push(...(keyRes.warnings || []));
    if (keyRes.usedModel && !usedModel) usedModel = keyRes.usedModel;
  }

  // 2. Unpack & auto-split all uploaded .docx / .pdf files into individual Listening test jobs
  const jobs = [];
  for (let i = 0; i < files.length; i += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tiến trình trích xuất AI.');
    const file = files[i];
    const fileLabel = file.name || `listening-${i + 1}`;
    const lower = fileLabel.toLowerCase();

    onProgress?.({
      phase: 'listening_split',
      done: i,
      total: files.length,
      message: `Đang quét cấu trúc & tách đề trong "${fileLabel}"...`
    });

    try {
      if (lower.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const ordered = await extractOrderedDocxBlocks(file, fileLabel);
        const segments = splitMultiTestListeningDocxBlocks(ordered.blocks, fileLabel);
        if (segments.length === 0) {
          warnings.push(`${fileLabel}: Không tìm thấy nội dung đề Listening trong file Word.`);
          continue;
        }
        segments.forEach((seg, segIdx) => {
          jobs.push({
            kind: 'docx_segment',
            file,
            fileLabel,
            sourceLabel: segments.length > 1 ? `${fileLabel} • Đề ${segIdx + 1}/${segments.length}` : fileLabel,
            titleHint: seg.title,
            rawText: seg.rawText,
            images: seg.images || []
          });
        });
      } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        let pdfSegments = [];
        try {
          const textInfo = await extractPdfTextAndPageCount(file);
          pdfSegments = splitMultiTestListeningPdfPages(textInfo.pageTexts, fileLabel);
        } catch (pdfSplitErr) {
          pdfSegments = [];
          warnings.push(
            `${fileLabel}: Không thể quét text để tách nhiều đề tự động (${pdfSplitErr?.message || 'lỗi đọc PDF'}) — đang xử lý như 1 đề đơn.`
          );
        }

        if (pdfSegments.length >= 2) {
          // Multi-test PDF -> render pages once and slice per test!
          onProgress?.({
            phase: 'listening_split',
            done: i,
            total: files.length,
            message: `Phát hiện ${pdfSegments.length} đề trong "${fileLabel}" — đang dựng hình trang để giữ nguyên Map/Diagram...`
          });
          const renderedPages = await renderPdfPagesToImages(file, {
            scale: 1.75,
            maxPages: 120,
            signal
          });
          const pageImgByNum = new Map(renderedPages.map(rp => [rp.pageNumber, rp]));
          pdfSegments.forEach((seg, segIdx) => {
            const segPages = seg.pageNumbers.map(pn => pageImgByNum.get(pn)).filter(Boolean);
            jobs.push({
              kind: 'pdf_segment',
              file,
              fileLabel,
              sourceLabel: `${fileLabel} (Trang ${seg.startPage}–${seg.endPage} • Đề ${segIdx + 1}/${pdfSegments.length})`,
              titleHint: seg.title,
              rawText: seg.rawText,
              renderedPages: segPages
            });
          });
        } else {
          // Single-test PDF -> fast native PDF direct path
          jobs.push({
            kind: 'pdf_single',
            file,
            fileLabel,
            sourceLabel: fileLabel,
            titleHint: pdfSegments[0]?.title || ''
          });
        }
      } else {
        warnings.push(`${fileLabel}: Chỉ hỗ trợ file Word (.docx) hoặc PDF (.pdf) cho đề Listening.`);
      }
    } catch (err) {
      warnings.push(`${fileLabel}: ${err?.message || 'Không thể đọc cấu trúc file.'}`);
    }
  }

  if (jobs.length === 0) {
    throw new Error(warnings[0] || 'Không tìm thấy đề Listening hợp lệ nào trong file đã chọn.');
  }

  // 3. Extract each test job cleanly via AI
  for (let j = 0; j < jobs.length; j += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tiến trình trích xuất AI.');
    const job = jobs[j];
    onProgress?.({
      phase: 'listening_extract',
      done: j,
      total: jobs.length,
      message: `AI đang trích xuất đề ${j + 1}/${jobs.length}: ${job.titleHint || job.sourceLabel}...`
    });

    try {
      let extracted = null;

      if (job.kind === 'pdf_single') {
        const pdfDataUrl = await readFileAsDataUrl(job.file);
        const rawExtracted = await extractListeningExamFromPdf({
          apiKey,
          pdfDataUrl,
          fileName: job.fileLabel
        });
        if (rawExtracted?.usedModel && !usedModel) usedModel = rawExtracted.usedModel;
        extracted = await attachAutoCroppedListeningMaps(rawExtracted, {
          pdfFile: job.file,
          pdfDataUrl
        });
      } else if (job.kind === 'docx_segment') {
        const compressedImgs = [];
        for (const im of job.images || []) {
          const compact = await compressVisualDataUrl(im.dataUrl, { maxWidth: 1400, quality: 0.9 });
          compressedImgs.push({ ...im, dataUrl: compact });
        }
        const rawExtracted = await extractListeningExamFromStructuredContent({
          apiKey,
          textContent: job.rawText,
          images: compressedImgs.map(im => im.dataUrl),
          imageMetaList: compressedImgs,
          fileName: job.fileLabel,
          testTitleHint: job.titleHint
        });
        if (rawExtracted?.usedModel && !usedModel) usedModel = rawExtracted.usedModel;
        extracted = {
          ...rawExtracted,
          parts: attachEmbeddedDocxImagesToListeningParts(rawExtracted.parts, compressedImgs)
        };
      } else if (job.kind === 'pdf_segment') {
        const allPageImgs = Array.isArray(job.renderedPages) ? job.renderedPages : [];
        // Server AI proxy enforces AI_MEDIA_LIMITS.maxImages = 10; cap smoothly while prioritizing pages with maps/diagrams
        const MAX_LISTENING_AI_PAGES = 10;
        let pageImgs = allPageImgs;
        if (allPageImgs.length > MAX_LISTENING_AI_PAGES) {
          const mapCuePages = allPageImgs.filter(p =>
            /\b(map|plan|diagram|floor|layout|label|building|entrance|road|street|chart|figure)\b/i.test(String(p?.text || ''))
          );
          const pickedSet = new Set(mapCuePages.slice(0, MAX_LISTENING_AI_PAGES).map(p => p.pageNumber));
          for (const p of allPageImgs) {
            if (pickedSet.size >= MAX_LISTENING_AI_PAGES) break;
            pickedSet.add(p.pageNumber);
          }
          pageImgs = allPageImgs.filter(p => pickedSet.has(p.pageNumber)).slice(0, MAX_LISTENING_AI_PAGES);
        }
        const rawExtracted = await extractListeningExamFromStructuredContent({
          apiKey,
          textContent: job.rawText,
          images: pageImgs.map(p => p.dataUrl),
          imageMetaList: pageImgs.map(p => ({ label: `PDF Page ${p.pageNumber}` })),
          fileName: job.fileLabel,
          testTitleHint: job.titleHint,
          extraInstructions:
            'Inspect ALL attached PDF page images carefully because some sections, forms, or tables (e.g. Section 1 Questions 1-10) may be embedded as images and MISSING from the raw extracted text. Extract EVERY part (Parts 1-4, Questions 1-40) visible in BOTH the text and the page images, and prefer the Section 1 form/topic heading as the exam title. If a part contains a visual Map/Plan/Diagram, set mapImageIndex to the 1-based index of the attached PDF Page image that shows the map AND set mapBox to [ymin, xmin, ymax, xmax] (0..1000) tightly around the map graphic.'
        });
        if (rawExtracted?.usedModel && !usedModel) usedModel = rawExtracted.usedModel;

        // Crop Map/Diagram from the exact matched PDF page image if AI flagged a map!
        const partsWithMaps = [];
        for (const part of rawExtracted.parts || []) {
          let nextPart = { ...part };
          const wantsMap =
            Boolean(part?.hasMapImage) ||
            (Array.isArray(part?.questions) &&
              part.questions.some(q => q?.type === 'map_diagram' || q?.type === 'diagram_label'));
          if (wantsMap && !nextPart.imageUrl && pageImgs.length > 0) {
            const imgIdx = Number(part?.mapImageIndex);
            const pageByPdfNum = Number(part?.mapPageNumber)
              ? pageImgs.find(p => p.pageNumber === Number(part.mapPageNumber))
              : null;
            const sourcePage =
              (Number.isInteger(imgIdx) && imgIdx >= 1 && imgIdx <= pageImgs.length
                ? pageImgs[imgIdx - 1]
                : null) ||
              pageByPdfNum ||
              pageImgs[Math.min(1, pageImgs.length - 1)];

            if (sourcePage?.dataUrl) {
              const box = normalizeVisionChartBox(part?.mapBox);
              let resolvedMapUrl = sourcePage.dataUrl;
              if (box) {
                try {
                  resolvedMapUrl = await cropNormalizedBoxFromImage(sourcePage.dataUrl, box);
                } catch {
                  resolvedMapUrl = sourcePage.dataUrl;
                }
              }
              nextPart = attachMapImageToPartQuestions(nextPart, resolvedMapUrl);
            }
          }
          partsWithMaps.push(nextPart);
        }
        extracted = { ...rawExtracted, parts: partsWithMaps };
      }

      const parts = Array.isArray(extracted?.parts) ? extracted.parts : [];
      if (parts.length === 0) {
        warnings.push(`${job.sourceLabel}: AI không tìm thấy Part/câu hỏi Listening hợp lệ.`);
        continue;
      }

      const questionCount = parts.reduce(
        (sum, part) => sum + countExamQuestionSlots(Array.isArray(part?.questions) ? part.questions : []),
        0
      );
      const hasTranscript = parts.some(p => String(p?.transcript || '').trim().length > 20);
      const mapCount = parts.filter(p => Boolean(p?.imageUrl)).length;
      const fallbackTitle =
        job.titleHint ||
        cleanEnglishTitleFromDocxFilename(job.fileLabel) ||
        job.fileLabel.replace(/\.(?:pdf|docx)$/i, '').trim() ||
        `Listening Practice ${j + 1}`;
      const title = String(extracted?.title || fallbackTitle).trim().slice(0, 140);

      let draftItem = {
        id: `bulk_l_${Date.now()}_${j}_${Math.random().toString(36).slice(2, 6)}`,
        selected: true,
        title,
        sourceLabel: job.sourceLabel,
        importSourceFile: job.fileLabel,
        parts,
        partCount: parts.length,
        questionCount,
        hasTranscript,
        mapCount,
        hasAudio: false,
        durationMinutes: parts.length >= 4 ? 30 : Math.max(10, parts.length * 8),
        importWarning: questionCount === 0 ? 'Chưa nhận diện được câu hỏi tự động — cần kiểm tra lại đề.' : ''
      };

      drafts.push(draftItem);
      onDraftReady?.(draftItem, [...drafts], usedModel);
    } catch (err) {
      warnings.push(`${job.sourceLabel}: ${err?.message || 'Không thể phân tích đề Listening.'}`);
    }
  }

  // 4. Auto-match parsed Answer Key bundles across all extracted drafts!
  let finalDrafts = drafts;
  let keyMatchSummary = null;
  if (keyBundles.length > 0 && drafts.length > 0) {
    onProgress?.({
      phase: 'answer_key_match',
      done: jobs.length,
      total: jobs.length,
      message: `Đang tự động khớp ${keyBundles.length} bộ đáp án vào ${drafts.length} đề Listening...`
    });
    const matchRes = matchAnswerKeyBundlesToListeningDrafts(drafts, keyBundles);
    finalDrafts = matchRes.drafts;
    keyMatchSummary = {
      matchedDraftCount: matchRes.matchedDraftCount,
      totalAnswersApplied: matchRes.totalAnswersApplied,
      totalKeyBundles: keyBundles.length
    };
  }

  onProgress?.({
    phase: 'listening_extract',
    done: jobs.length,
    total: jobs.length,
    message: `Hoàn tất trích xuất ${finalDrafts.length}/${jobs.length} đề Listening${
      keyMatchSummary ? ` · Đã khớp đáp án ${keyMatchSummary.matchedDraftCount}/${finalDrafts.length} đề` : ''
    }!`
  });

  return {
    drafts: finalDrafts,
    warnings,
    model: usedModel,
    keyMatchSummary
  };
}

// ==========================================
// BULK READING WORD (.DOCX) & PDF -> AI PIPELINE
// ==========================================
const RATE_LIMIT_BACKOFF_SECONDS = [16, 24, 32, 40];

function isRateLimitError(err) {
  const msg = String(err?.message || '');
  return /429|giới hạn|quá nhanh|rate.?limit|quota.*phút|too many requests/i.test(msg);
}

async function waitSecondsAbortable(totalSec, { signal, onTick } = {}) {
  for (let rem = totalSec; rem > 0; rem -= 1) {
    if (signal?.aborted) throw new Error('Đã hủy tiến trình trích xuất AI.');
    onTick?.(rem);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 1000);
      if (signal) {
        const onAbort = () => {
          clearTimeout(timer);
          reject(new Error('Đã hủy tiến trình trích xuất AI.'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }
}

async function invokeWithRateLimitRetry(fn, { signal, onWait, maxRetries = 4 } = {}) {
  let attempt = 0;
  while (true) {
    if (signal?.aborted) throw new Error('Đã hủy tiến trình trích xuất AI.');
    try {
      return await fn();
    } catch (err) {
      if (!isRateLimitError(err) || attempt >= maxRetries) {
        throw err;
      }
      const waitSec = RATE_LIMIT_BACKOFF_SECONDS[Math.min(attempt, RATE_LIMIT_BACKOFF_SECONDS.length - 1)];
      attempt += 1;
      await waitSecondsAbortable(waitSec, {
        signal,
        onTick: remaining => onWait?.(remaining, attempt, maxRetries)
      });
    }
  }
}

function attachDiagramImageToReadingPassage(passage, imageUrl) {
  if (!passage || !imageUrl) return passage;
  const questions = Array.isArray(passage.questions) ? passage.questions : [];
  const hasDiagramQ = questions.some(q => q?.type === 'diagram_label' || q?.type === 'map_diagram');
  if (hasDiagramQ) {
    return {
      ...passage,
      questions: questions.map(q =>
        q?.type === 'diagram_label' || q?.type === 'map_diagram'
          ? { ...q, imageUrl: q.imageUrl || imageUrl }
          : q
      )
    };
  }
  return {
    ...passage,
    imageUrl: passage.imageUrl || imageUrl,
    imageFileName: passage.imageFileName || 'ai-diagram-crop.png'
  };
}

function pickBestReadingPageNumbers(pageNumbers = [], pageTextByNum = new Map(), maxPages = 10) {
  const unique = [...new Set(pageNumbers)].sort((a, b) => a - b);
  if (unique.length <= maxPages) return unique;
  const cuePages = unique.filter(pn =>
    /\b(diagram|label|figure|illustration|chart|flow-?chart|map|table|summary|headings)\b/i.test(
      String(pageTextByNum.get(pn) || '')
    )
  );
  const picked = new Set(cuePages.slice(0, maxPages));
  for (const pn of unique) {
    if (picked.size >= maxPages) break;
    picked.add(pn);
  }
  return [...picked].sort((a, b) => a - b);
}

/**
 * Bulk Reading Word (.docx) & PDF -> AI extraction pipeline.
 * - Auto-splits multi-passage bundled files (e.g. R1..R16 in a single DOCX or 66-page PDF)
 * - Lazily renders PDF pages per passage (tiny RAM footprint even for 66+ page PDFs)
 * - Preserves embedded DOCX diagrams and auto-crops PDF Diagram Labelling graphics
 * - Auto-retries HTTP 429 rate-limit responses with countdown progress for 16+ passage batches
 */
export async function runBulkReadingAiPipeline({
  examFiles = [],
  apiKey = '',
  onProgress,
  onDraftReady,
  signal
} = {}) {
  const files = Array.from(examFiles || []).filter(Boolean);
  if (files.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 file Word (.docx) hoặc PDF đề Reading.');
  }

  const drafts = [];
  const warnings = [];
  let usedModel = '';

  // 1. Unpack & auto-split all uploaded .docx / .pdf files into standalone Reading passage jobs
  const jobs = [];
  for (let i = 0; i < files.length; i += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tiến trình trích xuất AI.');
    const file = files[i];
    const fileLabel = file.name || `reading-${i + 1}`;
    const lower = fileLabel.toLowerCase();

    onProgress?.({
      phase: 'reading_split',
      done: i,
      total: files.length,
      message: `Đang quét cấu trúc & tách từng bài đọc trong "${fileLabel}"...`
    });

    try {
      if (lower.endsWith('.doc') && !lower.endsWith('.docx')) {
        warnings.push(`${fileLabel}: File .doc đời cũ chưa được hỗ trợ — hãy mở bằng Word/Google Docs và lưu thành .docx.`);
        continue;
      }

      if (lower.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const ordered = await extractOrderedDocxBlocks(file, fileLabel);
        const segments = splitMultiPassageReadingDocxBlocks(ordered.blocks, fileLabel);
        if (segments.length === 0) {
          warnings.push(`${fileLabel}: Không tìm thấy nội dung bài đọc Reading trong file Word.`);
          continue;
        }
        onProgress?.({
          phase: 'reading_split',
          done: i + 1,
          total: files.length,
          message: `Đã tách được ${segments.length} bài đọc trong "${fileLabel}"...`
        });
        segments.forEach((seg, segIdx) => {
          jobs.push({
            kind: 'docx_segment',
            file,
            fileLabel,
            sourceLabel: segments.length > 1 ? `${fileLabel} • Bài ${segIdx + 1}/${segments.length}` : fileLabel,
            titleHint: seg.title,
            rawText: seg.rawText,
            images: seg.images || []
          });
        });
      } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        let pdfSegments = [];
        let pageTextByNum = new Map();
        try {
          const textInfo = await extractPdfTextAndPageCount(file);
          const rawPageTexts = Array.isArray(textInfo.pageTexts) ? textInfo.pageTexts : [];
          rawPageTexts.forEach((pt, idx) => {
            pageTextByNum.set(idx + 1, String(pt?.text || pt || ''));
          });
          pdfSegments = splitMultiPassageReadingPdfPages(
            rawPageTexts.map(pt => (typeof pt === 'string' ? pt : String(pt?.text || ''))),
            fileLabel
          );
        } catch (pdfSplitErr) {
          pdfSegments = [];
          warnings.push(
            `${fileLabel}: Không thể quét text để tách nhiều bài tự động (${pdfSplitErr?.message || 'lỗi đọc PDF'}) — đang xử lý như 1 đề đơn.`
          );
        }

        if (pdfSegments.length >= 2) {
          onProgress?.({
            phase: 'reading_split',
            done: i + 1,
            total: files.length,
            message: `Đã tách được ${pdfSegments.length} bài đọc trong "${fileLabel}"...`
          });
          pdfSegments.forEach((seg, segIdx) => {
            jobs.push({
              kind: 'pdf_segment',
              file,
              fileLabel,
              sourceLabel: `${fileLabel} (Trang ${seg.startPage}–${seg.endPage} • Bài ${segIdx + 1}/${pdfSegments.length})`,
              titleHint: seg.title,
              rawText: seg.rawText,
              pageNumbers: seg.pageNumbers || [],
              pageTextByNum
            });
          });
        } else {
          jobs.push({
            kind: 'pdf_single',
            file,
            fileLabel,
            sourceLabel: fileLabel,
            titleHint: pdfSegments[0]?.title || ''
          });
        }
      } else {
        warnings.push(`${fileLabel}: Chỉ hỗ trợ file Word (.docx) hoặc PDF (.pdf) cho đề Reading.`);
      }
    } catch (err) {
      warnings.push(`${fileLabel}: ${err?.message || 'Không thể đọc cấu trúc file.'}`);
    }
  }

  if (jobs.length === 0) {
    throw new Error(warnings[0] || 'Không tìm thấy bài đọc Reading hợp lệ nào trong file đã chọn.');
  }

  // 2. Process each passage sequentially (lazy PDF page rendering + automatic 429 retry)
  for (let j = 0; j < jobs.length; j += 1) {
    if (signal?.aborted) throw new Error('Đã hủy tiến trình trích xuất AI.');
    const job = jobs[j];
    onProgress?.({
      phase: 'reading_extract',
      done: j,
      total: jobs.length,
      message: `AI đang trích xuất bài ${j + 1}/${jobs.length}: ${job.titleHint || job.sourceLabel}...`
    });

    try {
      let extracted = null;

      if (job.kind === 'pdf_single') {
        const pdfDataUrl = await readFileAsDataUrl(job.file);
        extracted = await invokeWithRateLimitRetry(
          () =>
            extractReadingExamFromPdf({
              apiKey,
              pdfDataUrl,
              fileName: job.fileLabel
            }),
          {
            signal,
            onWait: remaining =>
              onProgress?.({
                phase: 'reading_wait',
                done: j,
                total: jobs.length,
                message: `Đang chờ giới hạn AI (${remaining}s) trước khi tiếp tục bài ${j + 1}/${jobs.length}...`
              })
          }
        );
        if (extracted?.usedModel && !usedModel) usedModel = extracted.usedModel;
      } else if (job.kind === 'docx_segment') {
        const compressedImgs = [];
        for (const im of job.images || []) {
          const compact = await compressVisualDataUrl(im.dataUrl, { maxWidth: 1400, quality: 0.9 });
          compressedImgs.push({ ...im, dataUrl: compact });
        }
        const rawExtracted = await invokeWithRateLimitRetry(
          () =>
            extractReadingPassageFromStructuredContent({
              apiKey,
              textContent: job.rawText,
              images: compressedImgs.map(im => im.dataUrl),
              imageMetaList: compressedImgs,
              fileName: job.fileLabel,
              passageTitleHint: job.titleHint
            }),
          {
            signal,
            onWait: remaining =>
              onProgress?.({
                phase: 'reading_wait',
                done: j,
                total: jobs.length,
                message: `Đang chờ giới hạn AI (${remaining}s) trước khi tiếp tục bài ${j + 1}/${jobs.length}...`
              })
          }
        );
        if (rawExtracted?.usedModel && !usedModel) usedModel = rawExtracted.usedModel;

        const nextPassages = (rawExtracted.passages || []).map(p => {
          if (compressedImgs.length === 0) return p;
          const wantsDiagram =
            Boolean(p?.hasDiagramImage) ||
            (Array.isArray(p?.questions) && p.questions.some(q => q?.type === 'diagram_label' || q?.type === 'map_diagram'));
          if (!wantsDiagram && compressedImgs.length === 0) return p;
          const imgIdx = Number(p?.diagramImageIndex);
          const picked =
            Number.isInteger(imgIdx) && imgIdx >= 1 && imgIdx <= compressedImgs.length
              ? compressedImgs[imgIdx - 1]
              : compressedImgs[0];
          return picked?.dataUrl ? attachDiagramImageToReadingPassage(p, picked.dataUrl) : p;
        });
        extracted = { ...rawExtracted, passages: nextPassages };
      } else if (job.kind === 'pdf_segment') {
        const selectedPages = pickBestReadingPageNumbers(job.pageNumbers || [], job.pageTextByNum, 10);
        const pageImgs = await renderSelectedPdfPagesToImages(job.file, selectedPages, {
          scale: 1.65,
          maxWidth: 1350,
          quality: 0.85,
          maxPages: 10,
          signal
        });

        const rawExtracted = await invokeWithRateLimitRetry(
          () =>
            extractReadingPassageFromStructuredContent({
              apiKey,
              textContent: job.rawText,
              images: pageImgs.map(p => p.dataUrl),
              imageMetaList: pageImgs.map(p => ({ label: `PDF Page ${p.pageNumber}` })),
              fileName: job.fileLabel,
              passageTitleHint: job.titleHint,
              extraInstructions:
                'Inspect ALL attached PDF page images carefully because tables, word boxes, or Diagram Labelling illustrations/questions may be embedded as images and missing from the raw text. If a passage includes a Diagram Labelling image, set hasDiagramImage: true, diagramImageIndex to the 1-based index of the attached PDF Page image showing that diagram, and diagramBox to [ymin, xmin, ymax, xmax] (0..1000) tightly around the diagram graphic.'
            }),
          {
            signal,
            onWait: remaining =>
              onProgress?.({
                phase: 'reading_wait',
                done: j,
                total: jobs.length,
                message: `Đang chờ giới hạn AI (${remaining}s) trước khi tiếp tục bài ${j + 1}/${jobs.length}...`
              })
          }
        );
        if (rawExtracted?.usedModel && !usedModel) usedModel = rawExtracted.usedModel;

        const nextPassages = [];
        for (const p of rawExtracted.passages || []) {
          let updated = { ...p };
          const wantsDiagram =
            Boolean(p?.hasDiagramImage) ||
            (Array.isArray(p?.questions) && p.questions.some(q => q?.type === 'diagram_label' || q?.type === 'map_diagram'));
          if (wantsDiagram && !updated.imageUrl && pageImgs.length > 0) {
            const imgIdx = Number(p?.diagramImageIndex);
            const sourcePage =
              (Number.isInteger(imgIdx) && imgIdx >= 1 && imgIdx <= pageImgs.length
                ? pageImgs[imgIdx - 1]
                : null) || pageImgs[pageImgs.length - 1];
            if (sourcePage?.dataUrl) {
              const box = normalizeVisionChartBox(p?.diagramBox);
              let resolvedUrl = sourcePage.dataUrl;
              if (box) {
                try {
                  const cropped = await cropNormalizedBoxFromImage(sourcePage.dataUrl, box);
                  if (cropped) resolvedUrl = cropped;
                } catch {
                  resolvedUrl = sourcePage.dataUrl;
                }
              }
              updated = attachDiagramImageToReadingPassage(updated, resolvedUrl);
            }
          }
          nextPassages.push(updated);
        }
        extracted = { ...rawExtracted, passages: nextPassages };
      }

      const passages = Array.isArray(extracted?.passages) ? extracted.passages : [];
      if (passages.length === 0) {
        warnings.push(`${job.sourceLabel}: AI không tìm thấy bài đọc/câu hỏi Reading hợp lệ.`);
        continue;
      }

      const questionCount = passages.reduce(
        (sum, p) => sum + countExamQuestionSlots(Array.isArray(p?.questions) ? p.questions : []),
        0
      );
      const filledAnswers = passages.reduce(
        (sum, p) =>
          sum +
          (Array.isArray(p?.questions)
            ? p.questions.filter(q => String(q?.correctAnswer || '').trim() || (Array.isArray(q?.correctAnswers) && q.correctAnswers.length > 0)).length
            : 0),
        0
      );
      const diagramCount = passages.filter(
        p =>
          Boolean(p?.imageUrl) ||
          (Array.isArray(p?.questions) && p.questions.some(q => Boolean(q?.imageUrl)))
      ).length;

      const fallbackTitle =
        job.titleHint ||
        cleanEnglishTitleFromDocxFilename(job.fileLabel) ||
        job.fileLabel.replace(/\.(?:pdf|docx)$/i, '').trim() ||
        `Reading Passage ${j + 1}`;
      const title = String(extracted?.title || fallbackTitle).trim().slice(0, 140);

      const draftItem = {
        id: `bulk_r_${Date.now()}_${j}_${Math.random().toString(36).slice(2, 6)}`,
        selected: true,
        title,
        sourceLabel: job.sourceLabel,
        importSourceFile: job.fileLabel,
        passages,
        passageCount: passages.length,
        questionCount,
        filledAnswers,
        diagramCount,
        durationMinutes: passages.length >= 3 ? 60 : Math.max(15, passages.length * 20),
        importWarning: questionCount === 0 ? 'Chưa nhận diện được câu hỏi tự động — cần kiểm tra lại đề.' : ''
      };

      drafts.push(draftItem);
      onDraftReady?.(draftItem, [...drafts], usedModel);
    } catch (err) {
      warnings.push(`${job.sourceLabel}: ${err?.message || 'Không thể phân tích bài đọc Reading.'}`);
    }
  }

  onProgress?.({
    phase: 'reading_extract',
    done: jobs.length,
    total: jobs.length,
    message: `Hoàn tất trích xuất ${drafts.length}/${jobs.length} bài đọc Reading!`
  });

  return {
    drafts,
    warnings,
    model: usedModel
  };
}

// ==========================================
// PERSISTENT BULK IMPORT ERROR / AUDIT HISTORY (localStorage)
// ==========================================
export const BULK_IMPORT_HISTORY_STORAGE_KEY = 'ielts_bulk_writing_import_history_v1';

export function loadBulkWritingImportHistory() {
  const parsed = safeLocalGetJson(BULK_IMPORT_HISTORY_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function appendBulkWritingImportHistory(entry = {}) {
  const current = loadBulkWritingImportHistory();
  const record = {
    id: entry.id || `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: entry.createdAt || new Date().toISOString(),
    mode:
      entry.mode === 'reading'
        ? 'reading'
        : entry.mode === 'listening'
        ? 'listening'
        : entry.mode === 'task1'
        ? 'task1'
        : 'task2',
    summaryLabel: String(entry.summaryLabel || '').trim(),
    totalSaved: Number(entry.totalSaved || 0),
    warningItems: Array.isArray(entry.warningItems) ? entry.warningItems : [],
    generalWarnings: Array.isArray(entry.generalWarnings) ? entry.generalWarnings : []
  };
  const next = [record, ...current].slice(0, 35);
  safeLocalSetJson(BULK_IMPORT_HISTORY_STORAGE_KEY, next, { maxBytes: 128 * 1024 });
  return next;
}

export function deleteBulkWritingImportHistoryEntry(entryId) {
  const next = loadBulkWritingImportHistory().filter(item => item?.id !== entryId);
  safeLocalSetJson(BULK_IMPORT_HISTORY_STORAGE_KEY, next, { maxBytes: 128 * 1024 });
  return next;
}

export function clearBulkWritingImportHistory() {
  safeLocalRemove(BULK_IMPORT_HISTORY_STORAGE_KEY);
  return [];
}

/**
 * Detects whether a test has an explicit import warning OR retroactive signs of a failed bulk import
 * (e.g. default fallback title "Visual data analysis (...)", generic fallback prompt, or missing Task 1 chart image).
 */
export function detectTestImportIssue(test) {
  if (!test || typeof test !== 'object') {
    return { hasIssue: false, reason: '', sourceFile: '' };
  }
  const explicitWarn = String(test.importWarning || '').trim();
  const sourceFile = String(test.importSourceFile || '').trim();
  if (explicitWarn) {
    return { hasIssue: true, reason: explicitWarn, sourceFile };
  }
  if (test.needsImportReview) {
    return {
      hasIssue: true,
      reason: 'Đề được đánh dấu cần kiểm tra lại sau khi nhập tự động.',
      sourceFile
    };
  }

  // Retroactive heuristic for previously imported Writing Task 1 tests before explicit warning tags existed
  const isWritingTask1 =
    test.focusSkill === 'writing' &&
    test.writingTaskScope !== 'task2' &&
    test.dailySubCategory !== 'w2_essay';
  if (isWritingTask1) {
    const title = String(test.title || '').trim();
    const prompt1 = String(test.writing?.task1?.prompt || '').trim();
    const img1 = String(test.writing?.task1?.imageUrl || '').trim();

    if (/^Visual\s+(?:data|chart)\s+analysis\b/i.test(title)) {
      const m = title.match(/\(([^)]+)\)\s*$/);
      return {
        hasIssue: true,
        reason: 'AI bị lỗi lúc đọc ảnh nên đang dùng tiêu đề & câu hỏi mặc định — cần sửa lại đề.',
        sourceFile: sourceFile || (m ? m[1].trim() : '')
      };
    }
    if (/^The chart\/diagram below gives information for IELTS Academic Writing Task 1\./i.test(prompt1)) {
      return {
        hasIssue: true,
        reason: 'Đề đang dùng câu hỏi mặc định do AI chưa đọc được chữ từ ảnh — cần nhập lại đề bài.',
        sourceFile
      };
    }
    if (!img1) {
      return {
        hasIssue: true,
        reason: 'Đề Writing Task 1 chưa có hình ảnh biểu đồ / bản đồ — cần gắn ảnh hoặc tạo hình bằng AI.',
        sourceFile
      };
    }
  }

  return { hasIssue: false, reason: '', sourceFile: '' };
}
