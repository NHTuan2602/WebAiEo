import {
  DAILY_LISTENING_SUBCATEGORIES,
  DAILY_READING_SUBCATEGORIES,
  DAILY_WRITING_T1_SUBCATEGORIES,
  createEmptySingleSkillTestForm,
  normalizeTestHashtags
} from '../constants/seedData.js';
import { reconcileScopedClozeAndQuestions, sanitizeExamQuestionRanges } from './examUiHelpers.js';
import { syncClozeBlanksWithQuestions } from './clozeHelpers.js';

const VALID_LISTENING_SUBCAT_IDS = new Set(DAILY_LISTENING_SUBCATEGORIES.map(s => s.id));
const VALID_READING_SUBCAT_IDS = new Set(DAILY_READING_SUBCATEGORIES.map(s => s.id));

/**
 * Build hierarchical destination folder options for the Bulk Creator Folder Picker.
 * Supports built-in subcategories and arbitrarily nested custom subfolders.
 */
export function buildBulkDestinationFolderOptions({
  mode = 'listening',
  dailyCustomFolders = [],
  dailyFolderLabels = {}
} = {}) {
  const tabKey =
    mode === 'reading'
      ? 'reading'
      : mode === 'listening'
      ? 'listening'
      : mode === 'task1'
      ? 'writing_task1'
      : 'writing_task2';
  const rootLabel =
    mode === 'reading'
      ? 'Daily Reading (Thư mục gốc)'
      : mode === 'listening'
      ? 'Daily Listening (Thư mục gốc)'
      : mode === 'task1'
      ? 'Daily Writing Task 1 (Theo phân loại AI)'
      : 'Daily Writing Task 2 (Thư mục gốc)';
  const builtInSubs =
    mode === 'reading'
      ? DAILY_READING_SUBCATEGORIES
      : mode === 'listening'
      ? DAILY_LISTENING_SUBCATEGORIES
      : mode === 'task1'
      ? DAILY_WRITING_T1_SUBCATEGORIES
      : [];
  const defaultSubCategory =
    mode === 'reading'
      ? 'shw_1'
      : mode === 'listening'
      ? 'listening_shw'
      : mode === 'task2'
      ? 'w2_essay'
      : '';

  const resolveLabel = (subId, fallback) => {
    const custom = String(dailyFolderLabels?.[subId] || '').trim();
    return custom || fallback;
  };

  const tabFolders = (Array.isArray(dailyCustomFolders) ? dailyCustomFolders : []).filter(
    f => f && f.id && f.tabKey === tabKey
  );
  const builtInSet = new Set(builtInSubs.map(s => s.id));
  const customById = new Map(tabFolders.map(f => [f.id, f]));

  const findBuiltInRoot = (folderId) => {
    let cur = folderId;
    const seen = new Set();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (builtInSet.has(cur)) return cur;
      const node = customById.get(cur);
      cur = node ? String(node.parentId || '').trim() : '';
    }
    return '';
  };

  const options = [
    {
      value: 'root::',
      kind: 'root',
      label: rootLabel,
      pathLabel: rootLabel,
      subCategory: defaultSubCategory,
      customFolderId: '',
      depth: 0
    }
  ];

  const appendChildren = (parentId, parentPath, depth) => {
    const children = tabFolders.filter(f => String(f.parentId || '') === String(parentId || ''));
    children.forEach(ch => {
      const nextPath = parentPath ? `${parentPath} > ${ch.name}` : ch.name;
      const rootSub = findBuiltInRoot(ch.id);
      options.push({
        value: `custom::${ch.id}`,
        kind: 'custom',
        label: ch.name,
        pathLabel: nextPath,
        subCategory: rootSub || defaultSubCategory,
        customFolderId: ch.id,
        depth
      });
      appendChildren(ch.id, nextPath, depth + 1);
    });
  };

  builtInSubs.forEach(sub => {
    const subLabel = resolveLabel(sub.id, sub.label);
    options.push({
      value: `builtin::${sub.id}`,
      kind: 'builtin',
      label: subLabel,
      pathLabel: subLabel,
      subCategory: sub.id,
      customFolderId: '',
      depth: 1
    });
    appendChildren(sub.id, subLabel, 2);
  });

  // Top-level custom folders directly under root
  appendChildren('', '', 1);

  return options;
}

/**
 * Converts reviewed Listening bulk drafts into complete Daily Zone single-skill Listening test objects.
 * Audio is optional (audioUrl defaults to '' so teachers can attach MP3 per test later).
 */
export function buildDailyListeningTestObjects(
  draftItems = [],
  {
    hashtags = ['#DailyZone'],
    subCategory = 'listening_shw',
    customFolderId = '',
    assignedClassIds = []
  } = {}
) {
  const nowStamp = Date.now();
  const todayIso = new Date().toISOString().split('T')[0];
  const normalizedTags = normalizeTestHashtags(hashtags);
  const resolvedSubCat = VALID_LISTENING_SUBCAT_IDS.has(subCategory) ? subCategory : 'listening_shw';
  const cleanFolderId = String(customFolderId || '').trim();

  return (Array.isArray(draftItems) ? draftItems : [])
    .filter(it => it && it.selected !== false && Array.isArray(it.parts) && it.parts.length > 0)
    .map((it, idx) => {
      const stamp = nowStamp + idx;
      const rawTracks = it.parts.map((part, pIdx) => ({
        id: `ltr_bulk_${stamp}_${pIdx}`,
        title: String(part?.title || `Part ${pIdx + 1}`).trim(),
        audioUrl: String(part?.audioUrl || '').trim(),
        audioFileName: String(part?.audioFileName || '').trim(),
        imageUrl: String(part?.imageUrl || '').trim(),
        imageFileName: part?.imageUrl ? 'ai-map-crop.png' : '',
        contextText: String(part?.contextText || '').trim(),
        clozeText: String(part?.clozeText || '').trim(),
        transcript: String(part?.transcript || '').trim()
      }));

      let listeningQuestions = it.parts.flatMap((part, partIdx) =>
        (Array.isArray(part?.questions) ? part.questions : []).map((question, qIdx) => ({
          id: `lq_bulk_${stamp}_${partIdx}_${qIdx}`,
          type: question.type || 'fill',
          source: 'ai',
          ...(typeof question.blankNum === 'number' ? { blankNum: question.blankNum } : {}),
          ...(typeof question.questionNumber === 'number' ? { questionNumber: question.questionNumber } : {}),
          ...(question.type === 'mcq' &&
          typeof question.questionEndNumber === 'number' &&
          typeof question.questionNumber === 'number' &&
          question.questionEndNumber > question.questionNumber &&
          question.questionEndNumber - question.questionNumber <= 4
            ? { questionEndNumber: question.questionEndNumber }
            : {}),
          ...(question.instruction ? { instruction: question.instruction } : {}),
          ...(question.hasNB ? { hasNB: true } : {}),
          trackIdx: partIdx,
          question: question.question || `${question.blankNum || qIdx + 1}. Câu hỏi`,
          ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
          options: Array.isArray(question.options) ? question.options : [],
          wordLimit: String(question.wordLimit || '').trim(),
          correctAnswer: question.correctAnswer || question.correctAnswers?.[0] || '',
          ...(question.type === 'mcq'
            ? { requiredSelections: Math.max(1, Number(question.requiredSelections) || question.correctAnswers?.length || 1) }
            : {}),
          ...(Array.isArray(question.correctAnswers) ? { correctAnswers: question.correctAnswers } : {})
        }))
      );

      const preReconciled = reconcileScopedClozeAndQuestions({
        items: rawTracks,
        allQuestions: listeningQuestions,
        scopeField: 'trackIdx'
      });
      const routedTracks = preReconciled.items;
      listeningQuestions = preReconciled.questions;
      routedTracks.forEach((tr, tIdx) => {
        if (String(tr?.clozeText || '').trim()) {
          listeningQuestions = syncClozeBlanksWithQuestions({
            clozeText: tr.clozeText,
            existingQuestions: listeningQuestions,
            scopeField: 'trackIdx',
            scopeIdx: tIdx,
            skill: 'listening',
            defaultSource: 'ai'
          });
        }
      });
      const postReconciled = reconcileScopedClozeAndQuestions({
        items: routedTracks,
        allQuestions: listeningQuestions,
        scopeField: 'trackIdx'
      });
      const finalTracks = postReconciled.items;
      listeningQuestions = sanitizeExamQuestionRanges(
        [...postReconciled.questions].sort((a, b) => {
          const sa = Number(a?.trackIdx) || 0;
          const sb = Number(b?.trackIdx) || 0;
          if (sa !== sb) return sa - sb;
          const na = Number(a?.questionNumber ?? a?.blankNum) || 9999;
          const nb = Number(b?.questionNumber ?? b?.blankNum) || 9999;
          return na - nb;
        }),
        'trackIdx'
      );
      const firstTrack = finalTracks[0] || {};
      const firstAudioTrack = finalTracks.find(tr => String(tr?.audioUrl || '').trim()) || firstTrack;
      const durationMin = Math.max(5, Math.min(90, Number(it.durationMinutes) || 30));
      const base = createEmptySingleSkillTestForm('listening', {
        dailySubCategory: resolvedSubCat
      });

      return {
        ...base,
        id: `test-l-bulk-${nowStamp}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        title: String(it.title || `Daily Listening #${idx + 1}`).trim().slice(0, 140),
        description: '',
        createdAt: todayIso,
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'listening',
        examCategory: 'daily_zone',
        dailySubCategory: resolvedSubCat,
        ...(cleanFolderId ? { dailyCustomFolderId: cleanFolderId } : {}),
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
        antiCheatEnabled: false,
        allowInternalCopyPaste: true,
        allowViewAnswers: true,
        sectionOrder: ['listening'],
        sectionDurations: { listening: durationMin, reading: 20, writing: 20 },
        listening: {
          tracks: finalTracks,
          audioUrl: firstAudioTrack.audioUrl || '',
          audioFileName: firstAudioTrack.audioFileName || '',
          transcript: firstTrack.transcript || '',
          clozeText: firstTrack.clozeText || '',
          questions: listeningQuestions
        }
      };
    });
}

/**
 * Converts reviewed Reading bulk drafts into complete Daily Zone single-skill Reading test objects.
 */
export function buildDailyReadingTestObjects(
  draftItems = [],
  {
    hashtags = ['#DailyZone'],
    subCategory = 'shw_1',
    customFolderId = '',
    assignedClassIds = []
  } = {}
) {
  const nowStamp = Date.now();
  const todayIso = new Date().toISOString().split('T')[0];
  const normalizedTags = normalizeTestHashtags(hashtags);
  const resolvedSubCat = VALID_READING_SUBCAT_IDS.has(subCategory) ? subCategory : 'shw_1';
  const cleanFolderId = String(customFolderId || '').trim();

  return (Array.isArray(draftItems) ? draftItems : [])
    .filter(it => it && it.selected !== false && Array.isArray(it.passages) && it.passages.length > 0)
    .map((it, idx) => {
      const stamp = nowStamp + idx;
      const rawPassages = it.passages.map((p, pIdx) => ({
        id: `rpass_bulk_${stamp}_${pIdx}`,
        title: String(p?.title || `Passage ${pIdx + 1}`).trim(),
        imageUrl: String(p?.imageUrl || '').trim(),
        imageFileName: p?.imageUrl ? String(p?.imageFileName || 'ai-diagram-crop.png').trim() : '',
        passageText: String(p?.passageText || '').trim(),
        clozeText: String(p?.clozeText || '').trim()
      }));

      let readingQuestions = it.passages.flatMap((passage, pIdx) =>
        (Array.isArray(passage?.questions) ? passage.questions : []).map((question, qIdx) => ({
          id: `rq_bulk_${stamp}_${pIdx}_${qIdx}`,
          type: question.type || 'fill',
          source: 'ai',
          ...(typeof question.blankNum === 'number' ? { blankNum: question.blankNum } : {}),
          ...(typeof question.questionNumber === 'number' ? { questionNumber: question.questionNumber } : {}),
          ...(question.type === 'mcq' &&
          typeof question.questionEndNumber === 'number' &&
          typeof question.questionNumber === 'number' &&
          question.questionEndNumber > question.questionNumber &&
          question.questionEndNumber - question.questionNumber <= 4
            ? { questionEndNumber: question.questionEndNumber }
            : {}),
          ...(question.instruction ? { instruction: question.instruction } : {}),
          ...(question.hasNB ? { hasNB: true } : {}),
          passageIdx: pIdx,
          question: question.question || `${question.blankNum || qIdx + 1}. Câu hỏi`,
          ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
          options: Array.isArray(question.options) ? question.options : [],
          wordLimit: String(question.wordLimit || '').trim(),
          correctAnswer: question.correctAnswer || question.correctAnswers?.[0] || '',
          ...(question.type === 'mcq'
            ? { requiredSelections: Math.max(1, Number(question.requiredSelections) || question.correctAnswers?.length || 1) }
            : {}),
          ...(Array.isArray(question.correctAnswers) ? { correctAnswers: question.correctAnswers } : {})
        }))
      );

      const preReconciled = reconcileScopedClozeAndQuestions({
        items: rawPassages,
        allQuestions: readingQuestions,
        scopeField: 'passageIdx'
      });
      const routedPassages = preReconciled.items;
      readingQuestions = preReconciled.questions;
      routedPassages.forEach((p, pIdx) => {
        if (String(p?.clozeText || '').trim()) {
          readingQuestions = syncClozeBlanksWithQuestions({
            clozeText: p.clozeText,
            existingQuestions: readingQuestions,
            scopeField: 'passageIdx',
            scopeIdx: pIdx,
            skill: 'reading',
            defaultSource: 'ai'
          });
        }
      });
      const postReconciled = reconcileScopedClozeAndQuestions({
        items: routedPassages,
        allQuestions: readingQuestions,
        scopeField: 'passageIdx'
      });
      const finalPassages = postReconciled.items;
      readingQuestions = sanitizeExamQuestionRanges(
        [...postReconciled.questions].sort((a, b) => {
          const sa = Number(a?.passageIdx) || 0;
          const sb = Number(b?.passageIdx) || 0;
          if (sa !== sb) return sa - sb;
          const na = Number(a?.questionNumber ?? a?.blankNum) || 9999;
          const nb = Number(b?.questionNumber ?? b?.blankNum) || 9999;
          return na - nb;
        }),
        'passageIdx'
      );

      const firstPassage = finalPassages[0] || {};
      const durationMin = Math.max(5, Math.min(90, Number(it.durationMinutes) || 20));
      const base = createEmptySingleSkillTestForm('reading', {
        dailySubCategory: resolvedSubCat
      });

      return {
        ...base,
        id: `test-r-bulk-${nowStamp}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        title: String(it.title || `Daily Reading #${idx + 1}`).trim().slice(0, 140),
        description: '',
        createdAt: todayIso,
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'reading',
        examCategory: 'daily_zone',
        dailySubCategory: resolvedSubCat,
        ...(cleanFolderId ? { dailyCustomFolderId: cleanFolderId } : {}),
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
        antiCheatEnabled: false,
        allowInternalCopyPaste: true,
        allowViewAnswers: true,
        sectionOrder: ['reading'],
        sectionDurations: { listening: 30, reading: durationMin, writing: 20 },
        reading: {
          passageTitle: firstPassage.title || '',
          passageText: firstPassage.passageText || '',
          clozeText: firstPassage.clozeText || '',
          imageUrl: firstPassage.imageUrl || '',
          imageFileName: firstPassage.imageFileName || '',
          passages: finalPassages,
          questions: readingQuestions
        }
      };
    });
}
