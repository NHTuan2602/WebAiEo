import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Headphones,
  Highlighter,
  Loader2,
  MessageSquarePlus,
  Mic,
  PenTool,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  calculateAutoBand,
  calculateOverallIeltsBand,
  calculateWritingBand,
  countExtensionCheatSignals,
  getWordCount,
  roundIeltsBand,
  roundWholeBand
} from '../../utils/examHelpers';
import { createEditableAiDetailsSnapshot } from '../../utils/writingHighlight';
import {
  DEFAULT_TEACHER_SNIPPETS,
  TEACHER_SNIPPET_CATEGORIES,
  appendSnippetFeedback,
  buildEssayInlineDiffSegments,
  getAnnotationCategoryBadgeClass,
  loadCustomTeacherSnippets,
  saveCustomTeacherSnippets
} from '../../utils/teacherGradingSnippets';
import TeacherWritingAiEditor from '../teacher/TeacherWritingAiEditor';

function sanitizeBandInput(val) {
  const parsed = parseFloat(val);
  if (!Number.isFinite(parsed)) return 0;
  return roundIeltsBand(Math.max(0, Math.min(9.0, parsed)));
}

function sanitizeWholeBandInput(val) {
  const parsed = parseFloat(val);
  if (!Number.isFinite(parsed)) return 0;
  return roundWholeBand(Math.max(0, Math.min(9, parsed)));
}

function sanitizeRawCount(val, total) {
  const parsed = parseInt(val, 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, total > 0 ? Math.min(total, parsed) : parsed);
}

export default function TeacherGradingModal({
  aiGradingStep,
  gradingAttempt,
  gradingScores,
  handleTeacherAIGrade,
  handleTeacherAIGradeSpeaking,
  isGradingAI,
  recalculateObjectiveScores,
  saveTeacherGrading,
  setGradingAttempt,
  setGradingScores
}) {
  const [draftAiDetails, setDraftAiDetails] = useState(() =>
    gradingAttempt?.aiDetails ? createEditableAiDetailsSnapshot(gradingAttempt.aiDetails) : null
  );

  useEffect(() => {
    if (!gradingAttempt) {
      setDraftAiDetails(null);
      setDraftInlineAnnotations([]);
      setInlineSelectionDraft(null);
      return;
    }
    setDraftAiDetails(
      gradingAttempt.aiDetails ? createEditableAiDetailsSnapshot(gradingAttempt.aiDetails) : null
    );
    setDraftInlineAnnotations(
      Array.isArray(gradingAttempt.inlineAnnotations) ? gradingAttempt.inlineAnnotations : []
    );
    setInlineSelectionDraft(null);
  }, [gradingAttempt?.id, gradingAttempt?.aiDetails]);

  const [draftInlineAnnotations, setDraftInlineAnnotations] = useState([]);
  const [inlineSelectionDraft, setInlineSelectionDraft] = useState(null);
  const [snippetCategoryFilter, setSnippetCategoryFilter] = useState('all');
  const [customSnippets, setCustomSnippets] = useState(() => loadCustomTeacherSnippets());
  const [showAddSnippetForm, setShowAddSnippetForm] = useState(false);
  const [newSnippetTitle, setNewSnippetTitle] = useState('');
  const [newSnippetCategory, setNewSnippetCategory] = useState('GR');
  const [newSnippetText, setNewSnippetText] = useState('');

  const allTeacherSnippets = [...customSnippets, ...DEFAULT_TEACHER_SNIPPETS];
  const visibleTeacherSnippets =
    snippetCategoryFilter === 'all'
      ? allTeacherSnippets
      : allTeacherSnippets.filter(s => s.category === snippetCategoryFilter);

  const handleCaptureEssaySelection = taskKey => {
    if (typeof window === 'undefined' || !window.getSelection) return;
    const rawSelected = String(window.getSelection()?.toString() || '').replace(/\s+/g, ' ').trim();
    if (!rawSelected || rawSelected.length < 2) return;
    const sourceText = String(gradingAttempt?.answers?.[taskKey] || '');
    const exactOffset = sourceText.indexOf(rawSelected);
    setInlineSelectionDraft({
      task: taskKey,
      quote: rawSelected.slice(0, 220),
      startOffset: exactOffset,
      category: 'GR',
      correction: '',
      note: ''
    });
  };

  const handleSaveInlineAnnotation = () => {
    if (!inlineSelectionDraft?.quote?.trim()) return;
    const nextAnn = {
      id: `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      task: inlineSelectionDraft.task,
      quote: inlineSelectionDraft.quote.trim(),
      startOffset: Number.isInteger(inlineSelectionDraft.startOffset) ? inlineSelectionDraft.startOffset : -1,
      category: inlineSelectionDraft.category || 'GR',
      correction: String(inlineSelectionDraft.correction || '').trim(),
      note: String(inlineSelectionDraft.note || '').trim()
    };
    setDraftInlineAnnotations(prev => [...prev, nextAnn]);
    setInlineSelectionDraft(null);
  };

  const handleAddCustomSnippet = () => {
    const cleanTitle = newSnippetTitle.trim();
    const cleanText = newSnippetText.trim();
    if (!cleanTitle || !cleanText) return;
    const nextList = [
      {
        id: `custom_${Date.now().toString(36)}`,
        category: newSnippetCategory || 'GR',
        title: cleanTitle,
        text: cleanText,
        isCustom: true
      },
      ...customSnippets
    ];
    setCustomSnippets(nextList);
    saveCustomTeacherSnippets(nextList);
    setNewSnippetTitle('');
    setNewSnippetText('');
    setShowAddSnippetForm(false);
  };

  const handleDeleteCustomSnippet = snippetId => {
    const nextList = customSnippets.filter(s => s.id !== snippetId);
    setCustomSnippets(nextList);
    saveCustomTeacherSnippets(nextList);
  };

  const renderAnnotatedEssay = (taskKey, essayText, labelText) => {
    const raw = String(essayText || '');
    const taskAnnotations = draftInlineAnnotations.filter(a => a.task === taskKey);
    const segments = buildEssayInlineDiffSegments(raw, draftInlineAnnotations, taskKey);
    return (
      <div className="bg-[#F8FAFC] dark:bg-[#09090B] p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
            {labelText} ({getWordCount(raw)} từ)
          </p>
          {raw && (
            <span className="text-[11px] font-medium text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1">
              <Highlighter className="w-3 h-3" /> Bôi đen đoạn chữ trong bài để gạch sửa Inline Diff
            </span>
          )}
        </div>
        <div
          onMouseUp={() => raw && handleCaptureEssaySelection(taskKey)}
          className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed bg-white dark:bg-[#18181B] p-3.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] break-words select-text"
        >
          {!raw ? (
            'Không có bài làm'
          ) : (
            segments.map((seg, idx) =>
              seg.type === 'text' ? (
                <span key={idx}>{seg.text}</span>
              ) : (
                <span
                  key={seg.annotation.id || idx}
                  className="inline items-center mx-0.5 px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70"
                  title={seg.annotation.note || ''}
                >
                  <span className={`text-[10px] font-bold px-1 py-0.2 rounded mr-1 border ${getAnnotationCategoryBadgeClass(seg.annotation.category)}`}>
                    {seg.annotation.category}
                  </span>
                  <span className={seg.annotation.correction ? 'line-through text-rose-700 dark:text-rose-300' : 'underline decoration-rose-500 font-medium'}>
                    {seg.text}
                  </span>
                  {seg.annotation.correction && (
                    <span className="ml-1 font-semibold text-emerald-700 dark:text-emerald-300">
                      → {seg.annotation.correction}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDraftInlineAnnotations(prev => prev.filter(a => a.id !== seg.annotation.id))
                    }
                    className="ml-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 font-bold"
                    title="Xóa ghi chú inline này"
                  >
                    ×
                  </button>
                </span>
              )
            )
          )}
        </div>

        {inlineSelectionDraft?.task === taskKey && (
          <div className="p-3 rounded-md bg-sky-50 dark:bg-sky-950/30 border border-[#0369A1]/40 dark:border-[#38BDF8]/40 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                Gạch sửa &amp; Nhận xét tại chỗ: &ldquo;{inlineSelectionDraft.quote}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => setInlineSelectionDraft(null)}
                className="text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={inlineSelectionDraft.category}
                onChange={e => setInlineSelectionDraft(prev => ({ ...prev, category: e.target.value }))}
                className="px-2.5 py-1.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
              >
                <option value="GR">[GR] Ngữ pháp</option>
                <option value="LR">[LR] Từ vựng</option>
                <option value="TA_TR">[TA/TR] Ý / Số liệu</option>
                <option value="CC">[CC] Mạch lạc</option>
              </select>
              <input
                type="text"
                placeholder="Sửa thành (tùy chọn, VD: have increased)..."
                value={inlineSelectionDraft.correction}
                onChange={e => setInlineSelectionDraft(prev => ({ ...prev, correction: e.target.value }))}
                className="sm:col-span-3 px-2.5 py-1.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Giải thích ngắn cho học sinh (VD: Chủ ngữ số nhiều dùng have)..."
                value={inlineSelectionDraft.note}
                onChange={e => setInlineSelectionDraft(prev => ({ ...prev, note: e.target.value }))}
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
              />
              <button
                type="button"
                onClick={handleSaveInlineAnnotation}
                className="px-3 py-1.5 rounded bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold"
              >
                Gắn Inline Diff
              </button>
            </div>
          </div>
        )}

        {taskAnnotations.length > 0 && (
          <div className="space-y-1 pt-1">
            {taskAnnotations.map((ann, idx) => (
              <div
                key={ann.id || idx}
                className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[11px]"
              >
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className={`px-1.5 py-0.5 rounded font-bold border ${getAnnotationCategoryBadgeClass(ann.category)}`}>
                    {ann.category}
                  </span>
                  <span className="line-through text-rose-600 dark:text-rose-400 break-all">{ann.quote}</span>
                  {ann.correction && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300 break-all">
                      → {ann.correction}
                    </span>
                  )}
                  {ann.note && (
                    <span className="text-[#475569] dark:text-[#A1A1AA]">— {ann.note}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDraftInlineAnnotations(prev => prev.filter(a => a.id !== ann.id))}
                  className="text-rose-600 dark:text-rose-400 hover:underline font-semibold shrink-0"
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (!gradingAttempt) return null;

  const isSingleSkill = gradingAttempt.testMode === 'single_skill' && Boolean(gradingAttempt.focusSkill);
  const focusSkill = isSingleSkill ? gradingAttempt.focusSkill : null;
  const rawScope =
    gradingAttempt.writingTaskScope ||
    (String(gradingAttempt.dailySubCategory || '').startsWith('w1_')
      ? 'task1'
      : String(gradingAttempt.dailySubCategory || '') === 'w2_essay'
      ? 'task2'
      : 'both');
  const writingTaskScope =
    isSingleSkill && focusSkill === 'writing'
      ? (rawScope === 'task2' ? 'task2' : 'task1')
      : 'both';
  const isSingleSpeakingOnly = isSingleSkill && focusSkill === 'speaking';
  const isSpeakingAttempt =
    isSingleSpeakingOnly ||
    (!isSingleSkill &&
      (Boolean(gradingAttempt.scores?.speaking) ||
        (Array.isArray(gradingAttempt.speakingRecordings) && gradingAttempt.speakingRecordings.length > 0)));
  const showListeningBlock = !isSingleSkill || focusSkill === 'listening';
  const showReadingBlock = !isSingleSkill || focusSkill === 'reading';
  const showWritingBlock = !isSingleSkill || focusSkill === 'writing';

  const logsList = gradingAttempt.antiCheatLogs || [];
  const extSignalsCount = countExtensionCheatSignals(logsList);

  const lTotal = Number(gradingAttempt.scores?.listening?.total) || 0;
  const rTotal = Number(gradingAttempt.scores?.reading?.total) || 0;

  const lRawClean = sanitizeRawCount(gradingScores.listeningRaw, lTotal);
  const rRawClean = sanitizeRawCount(gradingScores.readingRaw, rTotal);

  const previewLBand = sanitizeBandInput(gradingScores.listeningBand);
  const previewRBand = sanitizeBandInput(gradingScores.readingBand);
  const expectedLBand = calculateAutoBand(lRawClean, lTotal, 'listening');
  const expectedRBand = calculateAutoBand(rRawClean, rTotal, 'reading');
  const hasObjectiveMismatch =
    (showListeningBlock && lTotal > 0 && previewLBand !== expectedLBand) ||
    (showReadingBlock && rTotal > 0 && previewRBand !== expectedRBand);

  const previewT1 = sanitizeBandInput(gradingScores.task1Band);
  const previewT2 = sanitizeBandInput(gradingScores.task2Band);
  const previewWriting =
    writingTaskScope === 'task1'
      ? previewT1
      : writingTaskScope === 'task2'
      ? previewT2
      : calculateWritingBand(previewT1, previewT2);
  const previewSpeaking = sanitizeWholeBandInput(gradingScores.speakingBand);

  const previewSkills = [];
  if (showListeningBlock && (lTotal > 0 || focusSkill === 'listening')) previewSkills.push(previewLBand);
  if (showReadingBlock && (rTotal > 0 || focusSkill === 'reading')) previewSkills.push(previewRBand);
  if (showWritingBlock) previewSkills.push(previewWriting);
  if (isSpeakingAttempt) previewSkills.push(previewSpeaking);
  const previewOverall = calculateOverallIeltsBand(previewSkills);

  const handleObjectiveRawChange = (skill, total, rawInput) => {
    if (rawInput === '') {
      setGradingScores(prev => ({ ...prev, [`${skill}Raw`]: '' }));
      return;
    }
    const clampedRaw = sanitizeRawCount(rawInput, total);
    const autoBand = calculateAutoBand(clampedRaw, total, skill);
    setGradingScores(prev => ({
      ...prev,
      [`${skill}Raw`]: clampedRaw,
      [`${skill}Band`]: autoBand
    }));
  };

  const handleBandBlur = (field, integerOnly = false) => {
    setGradingScores(prev => ({
      ...prev,
      [field]: integerOnly ? sanitizeWholeBandInput(prev[field]) : sanitizeBandInput(prev[field])
    }));
  };

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto apple-backdrop-enter">
      <div className="bg-white dark:bg-[#18181B] rounded-xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-lg border border-[#E2E8F0] dark:border-[#27272A] apple-modal-sheet">
        {/* Fixed Header */}
        <div className="shrink-0 flex justify-between items-start sm:items-center gap-3 px-4 sm:px-6 py-4 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A]">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] flex flex-wrap items-center gap-2">
              <span className="break-words">Chấm &amp; Sửa Điểm: {gradingAttempt.studentName}</span>
              {gradingAttempt.aiGraded && (
                <span className="text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] px-2 py-0.5 rounded-md inline-flex items-center gap-1 border border-[#BAE6FD] dark:border-sky-800/60 font-semibold">
                  <Bot className="w-3 h-3" /> AI Graded
                </span>
              )}
            </h3>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 truncate">
              {gradingAttempt.testTitle} - {gradingAttempt.submittedAt}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setGradingAttempt(null)}
            className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-200/70 dark:hover:bg-[#27272A] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto cd-exam-scroll p-4 sm:p-6 space-y-5">
        {/* Anti-Cheat Log Detail */}
        <div data-surface-panel="true" className="bg-[#0F172A] dark:bg-[#09090B] text-white p-4 rounded-lg border border-slate-800 dark:border-[#27272A]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h4 className="font-bold text-xs text-amber-400 uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" /> Nhật Ký Vi Phạm Chống Gian Lận (Stealth Log)
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs bg-slate-800 dark:bg-[#18181B] border border-slate-700 dark:border-[#27272A] px-2.5 py-1 rounded-md font-mono tabular-nums">
                Lượt rời màn hình: {gradingAttempt.tabSwitchCount}
              </span>
              <span
                className={`text-xs px-2.5 py-1 rounded-md font-mono tabular-nums border ${
                  extSignalsCount > 0
                    ? 'bg-rose-950/80 text-rose-300 border-rose-700'
                    : 'bg-slate-800 dark:bg-[#18181B] text-slate-300 border-slate-700 dark:border-[#27272A]'
                }`}
              >
                Dấu hiệu Extension / Lách luật: {extSignalsCount}
              </span>
            </div>
          </div>
          {logsList.length === 0 ? (
            <p className="text-xs text-emerald-400">
              Không ghi nhận vi phạm rời màn hình hay dấu hiệu Extension trong phiên thi.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-2 text-xs text-slate-300">
              {logsList.map((log, idx) => {
                const isExtOrHigh = log?.category === 'extension' || log?.severity === 'high';
                const isInteraction = log?.category === 'interaction';
                const skillColor = isExtOrHigh
                  ? 'text-rose-300'
                  : isInteraction
                    ? 'text-sky-300'
                    : 'text-amber-300';
                const rowClass = isExtOrHigh
                  ? 'border-rose-900/60 bg-rose-950/30 px-2 py-1 rounded text-rose-100'
                  : 'border-slate-800 pb-1';
                return (
                  <div key={idx} className={`flex justify-between border-b break-words ${rowClass}`}>
                    <span>
                      [{log.timestamp}] Skill: <strong className={`${skillColor} uppercase`}>{log.skill}</strong> - {log.event}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Listening & Reading Score Editor */}
        {(showListeningBlock || showReadingBlock) && (
        <div data-surface-panel="true" className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5">
            <div className="min-w-0">
              <h4 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                {showListeningBlock && showReadingBlock
                  ? 'Chỉnh Sửa Điểm Listening & Reading (Band 0.0 - 9.0)'
                  : showListeningBlock
                  ? 'Chỉnh Sửa Điểm Bài Tập Listening (Band 0.0 - 9.0)'
                  : 'Chỉnh Sửa Điểm Bài Tập Reading (Band 0.0 - 9.0)'}
              </h4>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                Đổi số câu đúng để tự quy đổi Band IELTS hoặc nhập Band trực tiếp.
              </p>
            </div>
            <button
              type="button"
              onClick={recalculateObjectiveScores}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white dark:bg-[#18181B] hover:bg-[#F0F9FF] dark:hover:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-sky-800/60 flex items-center gap-1.5 transition-colors shrink-0"
              title="Chấm lại số câu đúng từ đáp án đã nộp và áp dụng bảng quy đổi IELTS 0.0-9.0"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Quy Đổi Chuẩn IELTS ({showListeningBlock && showReadingBlock ? 'L/R' : showListeningBlock ? 'Listening' : 'Reading'})
            </button>
          </div>

          {hasObjectiveMismatch && (
            <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                {showListeningBlock && showReadingBlock ? (
                  <>
                    Điểm Band L/R đang nhập (<strong>{previewLBand}</strong> / <strong>{previewRBand}</strong>) đang khác mức quy đổi chuẩn từ số câu đúng (<strong>{expectedLBand}</strong> cho {lRawClean}/{lTotal} câu L · <strong>{expectedRBand}</strong> cho {rRawClean}/{rTotal} câu R).
                  </>
                ) : showListeningBlock ? (
                  <>
                    Điểm Band Listening đang nhập (<strong>{previewLBand}</strong>) đang khác mức quy đổi chuẩn từ số câu đúng (<strong>{expectedLBand}</strong> cho {lRawClean}/{lTotal} câu Listening).
                  </>
                ) : (
                  <>
                    Điểm Band Reading đang nhập (<strong>{previewRBand}</strong>) đang khác mức quy đổi chuẩn từ số câu đúng (<strong>{expectedRBand}</strong> cho {rRawClean}/{rTotal} câu Reading).
                  </>
                )}{' '}
                Bạn có thể bấm <b>Quy Đổi Chuẩn IELTS</b> để cập nhật ngay hoặc giữ nguyên điểm chỉnh tay.
              </span>
            </div>
          )}

          <div className={`grid grid-cols-1 ${showListeningBlock && showReadingBlock ? 'md:grid-cols-2' : 'max-w-lg'} gap-3.5`}>
            {/* Listening Card */}
            {showListeningBlock && (
            <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-xs text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                  <Headphones className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Listening
                </span>
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  Thang chuẩn: {expectedLBand} ({lRawClean}/{lTotal} câu)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                    Số câu đúng (/ {lTotal})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={lTotal > 0 ? lTotal : undefined}
                    step="1"
                    value={gradingScores.listeningRaw}
                    onChange={e => handleObjectiveRawChange('listening', lTotal, e.target.value)}
                    onBlur={() => setGradingScores(prev => ({ ...prev, listeningRaw: sanitizeRawCount(prev.listeningRaw, lTotal) }))}
                    className="w-full min-w-0 px-3 py-2 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                    Listening Band (0 - 9.0)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="9"
                    step="0.5"
                    value={gradingScores.listeningBand}
                    onChange={e => setGradingScores(prev => ({ ...prev, listeningBand: e.target.value }))}
                    onBlur={() => handleBandBlur('listeningBand')}
                    className="w-full min-w-0 px-3 py-2 bg-white dark:bg-[#09090B] border border-[#0369A1]/50 dark:border-[#38BDF8]/40 rounded-md text-xs font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
              </div>
            </div>
            )}

            {/* Reading Card */}
            {showReadingBlock && (
            <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-xs text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Reading
                </span>
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  Thang chuẩn: {expectedRBand} ({rRawClean}/{rTotal} câu)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                    Số câu đúng (/ {rTotal})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={rTotal > 0 ? rTotal : undefined}
                    step="1"
                    value={gradingScores.readingRaw}
                    onChange={e => handleObjectiveRawChange('reading', rTotal, e.target.value)}
                    onBlur={() => setGradingScores(prev => ({ ...prev, readingRaw: sanitizeRawCount(prev.readingRaw, rTotal) }))}
                    className="w-full min-w-0 px-3 py-2 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                    Reading Band (0 - 9.0)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="9"
                    step="0.5"
                    value={gradingScores.readingBand}
                    onChange={e => setGradingScores(prev => ({ ...prev, readingBand: e.target.value }))}
                    onBlur={() => handleBandBlur('readingBand')}
                    className="w-full min-w-0 px-3 py-2 bg-white dark:bg-[#09090B] border border-[#0369A1]/50 dark:border-[#38BDF8]/40 rounded-md text-xs font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
        )}

        {/* Speaking Audio Recordings & 4-Criteria Score Editor */}
        {isSpeakingAttempt && (
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5">
              <h4 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Bài Ghi Âm &amp; Điểm Speaking AI
              </h4>
              <button
                type="button"
                onClick={() => handleTeacherAIGradeSpeaking?.(gradingAttempt)}
                disabled={isGradingAI}
                className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-55 text-white flex items-center gap-1.5 transition-colors"
              >
                {isGradingAI ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{isGradingAI ? 'Đang nghe & chấm AI...' : 'AI Chấm Lại Từ Ghi Âm'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { key: 'speakingFc', label: 'Fluency (FC)' },
                { key: 'speakingLr', label: 'Lexical (LR)' },
                { key: 'speakingGra', label: 'Grammar (GRA)' },
                { key: 'speakingPr', label: 'Pronun (PR)' },
                { key: 'speakingBand', label: 'Speaking Overall' }
              ].map(f => (
                <div key={f.key} className="min-w-0">
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1 truncate">
                    {f.label}
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="9"
                    value={gradingScores[f.key] ?? 0}
                    onChange={e => setGradingScores(prev => ({ ...prev, [f.key]: e.target.value }))}
                    onBlur={() => handleBandBlur(f.key, true)}
                    className={`w-full min-w-0 px-3 py-2 bg-white dark:bg-[#18181B] border rounded-md text-xs font-bold tabular-nums focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8] ${
                      f.key === 'speakingBand'
                        ? 'border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8]'
                        : 'border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                    }`}
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {(gradingAttempt.speakingRecordings || []).map((rec, idx) => (
                <div key={rec.questionId || idx} className="bg-white dark:bg-[#18181B] p-3 rounded-md border border-[#E2E8F0] dark:border-[#27272A] space-y-2 text-xs min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] break-words min-w-0">
                      Part {rec.part || 1} • Câu {idx + 1}: {rec.prompt}
                    </span>
                    <span className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] shrink-0 tabular-nums">
                      {rec.durationSec || 0}s • Band {rec.band ?? '-'}
                    </span>
                  </div>
                  {rec.audioUrl ? (
                    <audio controls src={rec.audioUrl} className="w-full max-w-full min-w-0 h-9" />
                  ) : (
                    <p className="text-xs text-amber-700 dark:text-amber-400 italic">Chưa có file ghi âm cho câu này.</p>
                  )}
                  {rec.transcript && (
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] break-words">
                      <strong className="text-[#0F172A] dark:text-[#FAFAFA]">Transcript:</strong> {rec.transcript}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Student Writing Submissions */}
        {showWritingBlock && (
        <div className="space-y-3.5">
          <h4 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA]">Bài Viết Của Học Sinh</h4>

          {writingTaskScope !== 'task2' &&
            renderAnnotatedEssay('w1', gradingAttempt.answers?.w1, 'Writing Task 1')}

          {writingTaskScope !== 'task1' &&
            renderAnnotatedEssay('w2', gradingAttempt.answers?.w2, 'Writing Task 2')}
        </div>
        )}

        {/* Writing Grading input OR General Feedback */}
        <div data-surface-panel="true" className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4">
          {showWritingBlock && (
          <>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5">
            <h4 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
              <PenTool className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
              Nhập Điểm Chấm Kỹ Năng Writing (Band 0.0 – 9.0)
            </h4>

            <button
              type="button"
              onClick={() => handleTeacherAIGrade(gradingAttempt)}
              disabled={isGradingAI}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                isGradingAI
                  ? 'bg-slate-200 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] cursor-not-allowed'
                  : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
              }`}
            >
              {isGradingAI ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>AI Đang Chấm...</span>
                </>
              ) : (
                <>
                  <PenTool className="w-3.5 h-3.5" />
                  <span>AI Gợi Ý Chấm Điểm</span>
                </>
              )}
            </button>
          </div>

          {isGradingAI && (
            <div className="p-3 bg-[#F0F9FF] dark:bg-sky-950/35 border border-[#BAE6FD] dark:border-sky-800/60 rounded-md flex items-center gap-3 text-xs text-[#0369A1] dark:text-[#38BDF8]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{aiGradingStep || 'AI đang phân tích bài thi và điền tự động điểm số & nhận xét...'}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {writingTaskScope !== 'task2' && (
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Task 1 Band Score</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="9"
                value={gradingScores.task1Band}
                onChange={e => setGradingScores(prev => ({ ...prev, task1Band: e.target.value }))}
                onBlur={() => handleBandBlur('task1Band')}
                className="w-full min-w-0 px-3 py-2 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
            )}

            {writingTaskScope !== 'task1' && (
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Task 2 Band Score</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="9"
                value={gradingScores.task2Band}
                onChange={e => setGradingScores(prev => ({ ...prev, task2Band: e.target.value }))}
                onBlur={() => handleBandBlur('task2Band')}
                className="w-full min-w-0 px-3 py-2 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
            )}
          </div>
          </>
          )}

          <div className="space-y-2.5">
            {/* Thư viện nhận xét nhanh (Comment Snippets) */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                  Thư Viện Nhận Xét Nhanh (Bấm để chèn)
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddSnippetForm(prev => !prev)}
                  className="px-2 py-1 rounded text-[11px] font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0369A1] dark:text-[#38BDF8] hover:border-[#0369A1] inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> {showAddSnippetForm ? 'Đóng' : 'Tạo mẫu mới'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {TEACHER_SNIPPET_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSnippetCategoryFilter(cat.id)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
                      snippetCategoryFilter === cat.id
                        ? 'bg-[#0369A1] text-white border-[#0369A1]'
                        : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              {showAddSnippetForm && (
                <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={newSnippetCategory}
                      onChange={e => setNewSnippetCategory(e.target.value)}
                      className="px-2 py-1.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                    >
                      <option value="GR">[GR] Ngữ pháp</option>
                      <option value="LR">[LR] Từ vựng</option>
                      <option value="TA_TR">[TA/TR] Trả lời đề</option>
                      <option value="CC">[CC] Mạch lạc</option>
                      <option value="SP">[SP] Speaking</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Tên nút ngắn (VD: Thiếu dẫn chứng)..."
                      value={newSnippetTitle}
                      onChange={e => setNewSnippetTitle(e.target.value)}
                      className="sm:col-span-2 px-2.5 py-1.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Nội dung nhận xét đầy đủ sẽ chèn..."
                      value={newSnippetText}
                      onChange={e => setNewSnippetText(e.target.value)}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomSnippet}
                      className="px-3 py-1.5 rounded bg-[#0369A1] text-white text-xs font-semibold"
                    >
                      Lưu Mẫu
                    </button>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {visibleTeacherSnippets.map(snippet => (
                  <div
                    key={snippet.id}
                    className="inline-flex items-center rounded border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setGradingScores(prev => ({
                          ...prev,
                          feedback: appendSnippetFeedback(prev.feedback, snippet.text)
                        }))
                      }
                      title={snippet.text}
                      className="px-2 py-1 text-[11px] font-medium text-[#0F172A] dark:text-[#FAFAFA] hover:bg-sky-50 dark:hover:bg-sky-950/40 inline-flex items-center gap-1"
                    >
                      <MessageSquarePlus className="w-3 h-3 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                      <span>{snippet.title}</span>
                    </button>
                    {snippet.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomSnippet(snippet.id)}
                        className="px-1.5 py-1 text-slate-400 hover:text-rose-600 border-l border-[#E2E8F0] dark:border-[#27272A]"
                        title="Xóa mẫu tự tạo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Nhận Xét &amp; Ghi Chú Chung Của Giáo Viên</label>
            <textarea
              rows={4}
              placeholder="Viết nhận xét chi tiết cho học sinh..."
              value={gradingScores.feedback}
              onChange={e => setGradingScores(prev => ({ ...prev, feedback: e.target.value }))}
              className="w-full p-3 bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none font-sans"
            />
          </div>

          {showWritingBlock && (
            <div className="pt-2">
              <TeacherWritingAiEditor
                draftAiDetails={draftAiDetails}
                setDraftAiDetails={setDraftAiDetails}
                writingTaskScope={writingTaskScope}
                task1Band={previewT1}
                task2Band={previewT2}
                onSyncTaskBand={(field, nextBand) =>
                  setGradingScores(prev => ({ ...prev, [field]: nextBand }))
                }
                onRunAiGrade={() => handleTeacherAIGrade(gradingAttempt)}
                isGradingAI={isGradingAI}
                isPublishedToStudent={Boolean(gradingAttempt.teacherGraded)}
              />
            </div>
          )}
        </div>

        {/* Live Overall Summary Preview */}
        <div data-surface-panel="true" className="bg-[#0F172A] dark:bg-[#09090B] text-white rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-slate-800 dark:border-[#27272A]">
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            {showListeningBlock && (
              <span className="px-2.5 py-1 rounded-md bg-slate-800 dark:bg-[#18181B] border border-slate-700 dark:border-[#27272A] font-semibold">
                Listening: <strong className="text-[#38BDF8]">{previewLBand}</strong>
              </span>
            )}
            {showReadingBlock && (
              <span className="px-2.5 py-1 rounded-md bg-slate-800 dark:bg-[#18181B] border border-slate-700 dark:border-[#27272A] font-semibold">
                Reading: <strong className="text-[#38BDF8]">{previewRBand}</strong>
              </span>
            )}
            {showWritingBlock && (
              <span className="px-2.5 py-1 rounded-md bg-slate-800 dark:bg-[#18181B] border border-slate-700 dark:border-[#27272A] font-semibold">
                Writing: <strong className="text-[#38BDF8]">{previewWriting}</strong>
              </span>
            )}
            {isSpeakingAttempt && (
              <span className="px-2.5 py-1 rounded-md bg-slate-800 dark:bg-[#18181B] border border-slate-700 dark:border-[#27272A] font-semibold">
                Speaking: <strong className="text-[#38BDF8]">{previewSpeaking}</strong>
              </span>
            )}
          </div>
          <div className="text-xs font-bold flex items-center gap-2 shrink-0">
            <span className="text-slate-300 dark:text-[#A1A1AA] uppercase tracking-wider">Band Overall Dự Kiến:</span>
            <span className="text-lg font-bold tabular-nums text-[#38BDF8] bg-slate-800 dark:bg-[#18181B] px-3 py-0.5 rounded-md border border-[#38BDF8]/40">
              {previewOverall}
            </span>
          </div>
        </div>
        </div>

        {/* Fixed Footer */}
        <div className="shrink-0 flex flex-wrap justify-end gap-2 px-4 sm:px-6 py-3.5 bg-[#F8FAFC] dark:bg-[#09090B] border-t border-[#E2E8F0] dark:border-[#27272A]">
          <button
            type="button"
            onClick={() => setGradingAttempt(null)}
            className="px-3.5 py-2 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-200/70 dark:hover:bg-[#27272A] rounded-md transition-colors"
          >
            Hủy
          </button>
          {!gradingAttempt.teacherGraded && (showWritingBlock || isSpeakingAttempt) && (
            <button
              type="button"
              onClick={() =>
                saveTeacherGrading({
                  includeWriting: showWritingBlock,
                  publishToStudent: false,
                  editedAiDetails: draftAiDetails,
                  inlineAnnotations: draftInlineAnnotations
                })
              }
              className="px-3.5 py-2 text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 rounded-md transition-colors flex items-center gap-1.5"
              title="Lưu toàn bộ điểm số, lời phê và bảng chỉnh sửa AI dưới dạng bản nháp (Học sinh CHƯA nhìn thấy)"
            >
              <Save className="w-3.5 h-3.5" /> Lưu Nháp (HS Chưa Thấy)
            </button>
          )}
          {!gradingAttempt.teacherGraded && !isSingleSpeakingOnly && showListeningBlock && showReadingBlock && (
            <button
              type="button"
              onClick={() => saveTeacherGrading({ includeWriting: false, publishToStudent: false })}
              className="px-3.5 py-2 text-xs font-semibold bg-white dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md transition-colors flex items-center gap-1.5"
              title="Lưu riêng điểm Listening & Reading đã sửa, giữ nguyên trạng thái Chờ Duyệt"
            >
              <Save className="w-3.5 h-3.5" /> Chỉ Lưu L &amp; R
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              saveTeacherGrading({
                includeWriting: showWritingBlock,
                publishToStudent: true,
                editedAiDetails: draftAiDetails,
                inlineAnnotations: draftInlineAnnotations
              })
            }
            className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md transition-colors flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />{' '}
            {gradingAttempt.teacherGraded ? 'Cập Nhật & Lưu Thay Đổi' : 'Duyệt & Trả Điểm Cho Học Sinh'}
          </button>
        </div>
      </div>
    </div>
  );
}
