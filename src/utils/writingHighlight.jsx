export function renderWritingHighlightedTokens(text, highlightVariant = 'default') {
  if (!text) return null;
  const str = String(text);
  const segments = str.split(/(\*\*[^*]+\*\*|\[GR\]|\[LR\]|\[OK\])/g).filter(Boolean);
  return segments.map((part, idx) => {
    if (part === '[GR]') {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-rose-100 dark:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-black text-[11px]"
        >
          [GR]
        </span>
      );
    }
    if (part === '[LR]') {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-amber-100 dark:bg-amber-500/25 text-amber-800 dark:text-amber-300 font-black text-[11px]"
        >
          [LR]
        </span>
      );
    }
    if (part === '[OK]') {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-emerald-100 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-black text-[11px]"
        >
          [OK]
        </span>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const inner = part.slice(2, -2);
      const cls =
        highlightVariant === 'error'
          ? 'font-extrabold text-rose-700 dark:text-rose-300 bg-rose-100/80 dark:bg-rose-500/20 px-1 rounded underline decoration-rose-400/70'
          : highlightVariant === 'correction'
          ? 'font-extrabold text-emerald-800 dark:text-emerald-200 bg-emerald-100/85 dark:bg-emerald-500/25 px-1 rounded'
          : 'font-extrabold text-slate-900 dark:text-white';
      return (
        <strong key={idx} className={cls}>
          {inner}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function createEditableAiDetailsSnapshot(rawDetails = null, { task1Band = 0, task2Band = 0, overallBand = 0 } = {}) {
  const src = rawDetails && typeof rawDetails === 'object' ? rawDetails : {};
  const t1 = src.task1Criteria && typeof src.task1Criteria === 'object' ? src.task1Criteria : {};
  const t2 = src.task2Criteria && typeof src.task2Criteria === 'object' ? src.task2Criteria : {};
  return {
    ...src,
    task1Band: src.task1Band ?? task1Band,
    task2Band: src.task2Band ?? task2Band,
    overallBand: src.overallBand ?? overallBand,
    task1Criteria: {
      ta: Number.isFinite(Number(t1.ta)) ? Number(t1.ta) : Math.round(Number(task1Band) || 0),
      cc: Number.isFinite(Number(t1.cc)) ? Number(t1.cc) : Math.round(Number(task1Band) || 0),
      lr: Number.isFinite(Number(t1.lr)) ? Number(t1.lr) : Math.round(Number(task1Band) || 0),
      gra: Number.isFinite(Number(t1.gra)) ? Number(t1.gra) : Math.round(Number(task1Band) || 0),
      comment: String(t1.comment || '')
    },
    task2Criteria: {
      tr: Number.isFinite(Number(t2.tr)) ? Number(t2.tr) : Math.round(Number(task2Band) || 0),
      cc: Number.isFinite(Number(t2.cc)) ? Number(t2.cc) : Math.round(Number(task2Band) || 0),
      lr: Number.isFinite(Number(t2.lr)) ? Number(t2.lr) : Math.round(Number(task2Band) || 0),
      gra: Number.isFinite(Number(t2.gra)) ? Number(t2.gra) : Math.round(Number(task2Band) || 0),
      comment: String(t2.comment || '')
    },
    sentenceAnalysis: Array.isArray(src.sentenceAnalysis)
      ? src.sentenceAnalysis.map((row, idx) => ({
          sentenceNumber: Number.isFinite(Number(row?.sentenceNumber)) ? Number(row.sentenceNumber) : idx + 1,
          task: String(row?.task || 'Task 2'),
          sentence: String(row?.sentence || ''),
          errorType: String(row?.errorType || '[GR] / [LR]'),
          errorDescription: String(row?.errorDescription || ''),
          correction: String(row?.correction || '')
        }))
      : [],
    spellingGrammarNotes: Array.isArray(src.spellingGrammarNotes)
      ? src.spellingGrammarNotes.map(item => ({
          ...(item?.task ? { task: String(item.task) } : {}),
          wrong: String(item?.wrong ?? item?.original ?? ''),
          fixed: String(item?.fixed ?? item?.correction ?? ''),
          type: String(item?.type ?? item?.category ?? 'Ngữ pháp'),
          note: String(item?.note ?? item?.explanation ?? ''),
          ...(item?.contextSnippet || item?.context_snippet
            ? { contextSnippet: String(item.contextSnippet ?? item.context_snippet) }
            : {}),
          ...(item?.sentence ? { sentence: String(item.sentence) } : {})
        }))
      : [],
    grErrorSummaryVi: Array.isArray(src.grErrorSummaryVi)
      ? src.grErrorSummaryVi.map(item => ({
          categoryVi: String(item?.categoryVi || ''),
          sentenceNumbers: Array.isArray(item?.sentenceNumbers)
            ? item.sentenceNumbers.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0)
            : [],
          explanationVi: String(item?.explanationVi || ''),
          examples: Array.isArray(item?.examples) ? item.examples.map(e => String(e || '')) : []
        }))
      : [],
    taskLogicCritiques: Array.isArray(src.taskLogicCritiques)
      ? src.taskLogicCritiques.map(c => ({
          task: String(c?.task || 'Task 2'),
          issue: String(c?.issue || ''),
          suggestion: String(c?.suggestion || '')
        }))
      : [],
    sentenceStructureUpgrades: Array.isArray(src.sentenceStructureUpgrades)
      ? src.sentenceStructureUpgrades.map(u => ({
          task: String(u?.task || 'Task 2'),
          original: String(u?.original || ''),
          upgraded: String(u?.upgraded || ''),
          technique: String(u?.technique || '')
        }))
      : [],
    vocabularyUpgrades: Array.isArray(src.vocabularyUpgrades)
      ? src.vocabularyUpgrades.map(v => ({
          basic: String(v?.basic || ''),
          upgraded: String(v?.upgraded || ''),
          collocation: String(v?.collocation || ''),
          meaning: String(v?.meaning || '')
        }))
      : [],
    revisedTask1: String(src.revisedTask1 || ''),
    revisedTask2: String(src.revisedTask2 || ''),
    revisionKeyImprovementsVi: Array.isArray(src.revisionKeyImprovementsVi)
      ? src.revisionKeyImprovementsVi.map(s => String(s || ''))
      : [],
    strengths: Array.isArray(src.strengths) ? src.strengths.map(s => String(s || '')) : [],
    improvements: Array.isArray(src.improvements) ? src.improvements.map(s => String(s || '')) : [],
    feedback: String(src.feedback || '')
  };
}
