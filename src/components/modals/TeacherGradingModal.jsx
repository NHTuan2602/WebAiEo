import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Headphones,
  Highlighter,
  History,
  Loader2,
  MessageSquarePlus,
  Mic,
  Pause,
  PenTool,
  Play,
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
  isDailyReadingRawOnlyAttempt,
  roundIeltsBand
} from '../../utils/examHelpers';
import { createEditableAiDetailsSnapshot } from '../../utils/writingHighlight';
import {
  DEFAULT_TEACHER_SNIPPETS,
  TEACHER_SNIPPET_CATEGORIES,
  appendSnippetFeedback,
  buildEssayInlineDiffSegments,
  getAnnotationCategoryBadgeClass,
  loadCustomTeacherSnippets,
  mapAiErrorsToInlineAnnotations,
  saveCustomTeacherSnippets
} from '../../utils/teacherGradingSnippets';
import TeacherWritingAiEditor from '../teacher/TeacherWritingAiEditor';
import SpeakingAiResultView from '../SpeakingAiResultView';

function sanitizeBandInput(val) {
  const parsed = parseFloat(val);
  if (!Number.isFinite(parsed)) return 0;
  return roundIeltsBand(Math.max(0, Math.min(9.0, parsed)));
}

function sanitizeRawCount(val, total) {
  const parsed = parseInt(val, 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, total > 0 ? Math.min(total, parsed) : parsed);
}

function formatPlaybackSec(secInput) {
  const sec = Math.max(0, Math.floor(Number(secInput) || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const FORENSIC_RISK_META = {
  normal: {
    label: 'Bình thường',
    cls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
  },
  watch: {
    label: 'Cần lưu ý',
    cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
  },
  suspect: {
    label: 'Nghi ngờ chép',
    cls: 'bg-rose-600 text-white border-rose-700'
  }
};

export default function TeacherGradingModal({
  aiGradingStep,
  gradingAttempt,
  gradingScores,
  handleTeacherAIGrade,
  handleTeacherAIGradeSpeaking,
  isGradingAI,
  recalculateObjectiveScores,
  saveTeacherGrading,
  saveTeacherScoreOverride = null,
  setGradingAttempt,
  setGradingScores
}) {
  const [draftAiDetails, setDraftAiDetails] = useState(() =>
    gradingAttempt?.aiDetails ? createEditableAiDetailsSnapshot(gradingAttempt.aiDetails) : null
  );
  const [draftInlineAnnotations, setDraftInlineAnnotations] = useState([]);
  const [inlineSelectionDraft, setInlineSelectionDraft] = useState(null);
  const [activeInlineNoteId, setActiveInlineNoteId] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);
  const [savingGrading, setSavingGrading] = useState(false);

  // Lazy-loaded Writing Forensic Playback state (fetched ONLY when teacher clicks Playback)
  const [playbackOpen, setPlaybackOpen] = useState(false);
  const [playbackLoading, setPlaybackLoading] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const [playbackSnapshots, setPlaybackSnapshots] = useState([]);
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [playbackPlaying, setPlaybackPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1); // 1 | 2 | 5
  const [playbackLoadedForId, setPlaybackLoadedForId] = useState('');

  useEffect(() => {
    setPlaybackOpen(false);
    setPlaybackLoading(false);
    setPlaybackError('');
    setPlaybackSnapshots([]);
    setPlaybackIndex(0);
    setPlaybackPlaying(false);
    setPlaybackSpeed(1);
    setPlaybackLoadedForId('');
  }, [gradingAttempt?.id]);

  useEffect(() => {
    if (!playbackOpen || !playbackPlaying || playbackSnapshots.length <= 1) return undefined;
    const stepMs = playbackSpeed === 5 ? 240 : playbackSpeed === 2 ? 600 : 1200;
    const timer = setInterval(() => {
      setPlaybackIndex(prev => {
        if (prev >= playbackSnapshots.length - 1) {
          setPlaybackPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [playbackOpen, playbackPlaying, playbackSpeed, playbackSnapshots.length]);

  const handleToggleWritingPlayback = async () => {
    if (!gradingAttempt?.id) return;
    if (playbackOpen) {
      setPlaybackPlaying(false);
      setPlaybackOpen(false);
      return;
    }
    setPlaybackOpen(true);
    if (playbackLoadedForId === gradingAttempt.id && playbackSnapshots.length > 0) {
      return;
    }
    setPlaybackLoading(true);
    setPlaybackError('');
    try {
      const resp = await fetch(`/api/sync/attempts/${encodeURIComponent(gradingAttempt.id)}/writing-playback`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${resp.status}`);
      }
      const list = Array.isArray(data.snapshots) ? data.snapshots : [];
      setPlaybackSnapshots(list);
      setPlaybackIndex(0);
      setPlaybackLoadedForId(gradingAttempt.id);
      if (list.length === 0) {
        setPlaybackError('Không có mốc lịch sử nào cho bài viết này.');
      }
    } catch (err) {
      setPlaybackError(err?.message || 'Không thể tải dữ liệu Playback.');
    } finally {
      setPlaybackLoading(false);
    }
  };

  useEffect(() => {
    if (!gradingAttempt) {
      setDraftAiDetails(null);
      setDraftInlineAnnotations([]);
      setInlineSelectionDraft(null);
      return;
    }
    const baseSnapshot = gradingAttempt.aiDetails
      ? createEditableAiDetailsSnapshot(gradingAttempt.aiDetails)
      : null;
    const overrideWr = gradingAttempt.teacherOverride?.writing;
    const mergedSnapshot = baseSnapshot
      ? {
          ...baseSnapshot,
          ...(overrideWr?.task1Criteria
            ? {
                task1Criteria: {
                  ...(baseSnapshot.task1Criteria || {}),
                  ...overrideWr.task1Criteria
                }
              }
            : {}),
          ...(overrideWr?.task2Criteria
            ? {
                task2Criteria: {
                  ...(baseSnapshot.task2Criteria || {}),
                  ...overrideWr.task2Criteria
                }
              }
            : {})
        }
      : null;
    setDraftAiDetails(mergedSnapshot);
    setDraftInlineAnnotations(
      Array.isArray(gradingAttempt.inlineAnnotations) ? gradingAttempt.inlineAnnotations : []
    );
    setInlineSelectionDraft(null);
    setActiveInlineNoteId('');
  }, [gradingAttempt?.id, gradingAttempt?.aiDetails, gradingAttempt?.teacherOverride, gradingAttempt?.inlineAnnotations]);

  const [snippetCategoryFilter, setSnippetCategoryFilter] = useState('all');
  const [customSnippets, setCustomSnippets] = useState(() => loadCustomTeacherSnippets());
  const [showAddSnippetForm, setShowAddSnippetForm] = useState(false);
  const [showSpeakingAiPreview, setShowSpeakingAiPreview] = useState(true);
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
    const aiSpellingNotes = Array.isArray(draftAiDetails?.spellingGrammarNotes)
      ? draftAiDetails.spellingGrammarNotes
      : [];
    const pendingAiSync =
      raw && aiSpellingNotes.length > 0
        ? mapAiErrorsToInlineAnnotations(raw, aiSpellingNotes, draftInlineAnnotations, { taskKey })
        : { addedCount: 0, annotations: draftInlineAnnotations };
    const selectedAnnotation = activeInlineNoteId
      ? taskAnnotations.find(a => a.id === activeInlineNoteId) || null
      : null;

    const handleSyncAiAnnotationsForTask = () => {
      if (!raw || aiSpellingNotes.length === 0) return;
      setDraftInlineAnnotations(prev => {
        const res = mapAiErrorsToInlineAnnotations(raw, aiSpellingNotes, prev, { taskKey });
        return res.addedCount > 0 ? res.annotations : prev;
      });
    };

    return (
      <div className="bg-[#F8FAFC] dark:bg-[#09090B] p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
              {labelText} ({getWordCount(raw)} từ)
            </p>
            {taskAnnotations.length > 0 && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 tabular-nums">
                {taskAnnotations.length} lỗi đã gạch
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pendingAiSync.addedCount > 0 && (
              <button
                type="button"
                onClick={handleSyncAiAnnotationsForTask}
                data-testid={`sync-ai-annotations-${taskKey}`}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white inline-flex items-center gap-1 transition-colors"
                title="Tự động ánh xạ các lỗi chính tả / ngữ pháp / dùng từ từ AI lên đúng vị trí trong bài làm (giữ nguyên ghi chú tay của giáo viên)"
              >
                <Sparkles className="w-3 h-3" />
                Tự động gạch lỗi AI lên bài (+{pendingAiSync.addedCount})
              </button>
            )}
            {raw && (
              <span className="text-[11px] font-medium text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1">
                <Highlighter className="w-3 h-3" /> Bôi đen đoạn chữ trong bài để gạch sửa Inline Diff
              </span>
            )}
          </div>
        </div>
        <div
          onMouseUp={() => raw && handleCaptureEssaySelection(taskKey)}
          className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed bg-white dark:bg-[#18181B] p-3.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] break-words select-text"
        >
          {!raw ? (
            'Không có bài làm'
          ) : (
            segments.map((seg, idx) => {
              if (seg.type === 'text') {
                return <span key={idx}>{seg.text}</span>;
              }
              const ann = seg.annotation;
              const isSelected = Boolean(ann.id && activeInlineNoteId === ann.id);
              const tooltipParts = [
                ann.correction ? `Sửa: ${ann.correction}` : '',
                ann.note ? ann.note : ''
              ].filter(Boolean);
              return (
                <span
                  key={ann.id || idx}
                  onClick={e => {
                    e.stopPropagation();
                    if (!ann.id) return;
                    setActiveInlineNoteId(prev => (prev === ann.id ? '' : ann.id));
                  }}
                  className={`inline items-center mx-0.5 px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-rose-100 dark:bg-rose-900/60 border-rose-400 dark:border-rose-500 ring-1 ring-rose-400/50'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 hover:border-rose-400 dark:hover:border-rose-600'
                  }`}
                  title={tooltipParts.join(' — ')}
                >
                  <span className={`text-[10px] font-bold px-1 py-0.2 rounded mr-1 border ${getAnnotationCategoryBadgeClass(ann.category)}`}>
                    {ann.category}
                  </span>
                  <span className={ann.correction ? 'line-through text-rose-700 dark:text-rose-300' : 'underline decoration-rose-500 font-medium'}>
                    {seg.text}
                  </span>
                  {ann.correction && (
                    <span className="ml-1 font-semibold text-emerald-700 dark:text-emerald-300">
                      → {ann.correction}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      if (activeInlineNoteId === ann.id) setActiveInlineNoteId('');
                      setDraftInlineAnnotations(prev => prev.filter(a => a.id !== ann.id));
                    }}
                    className="ml-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 font-bold"
                    title="Xóa ghi chú inline này"
                  >
                    ×
                  </button>
                </span>
              );
            })
          )}
        </div>

        {selectedAnnotation && (
          <div className="p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#BAE6FD] dark:border-sky-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getAnnotationCategoryBadgeClass(selectedAnnotation.category)}`}>
                {selectedAnnotation.category}
              </span>
              {selectedAnnotation.source === 'ai' && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60">
                  AI gợi ý
                </span>
              )}
              <span className="line-through text-rose-600 dark:text-rose-400 font-semibold">{selectedAnnotation.quote}</span>
              {selectedAnnotation.correction && (
                <span className="font-bold text-emerald-700 dark:text-emerald-300">→ {selectedAnnotation.correction}</span>
              )}
              {selectedAnnotation.note && (
                <span className="text-[#334155] dark:text-[#D4D4D8]">— {selectedAnnotation.note}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveInlineNoteId('')}
              className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
            >
              Đóng
            </button>
          </div>
        )}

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
                <option value="SP">[SP] Chính tả</option>
                <option value="WC">[WC] Dùng từ</option>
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
      ? (rawScope === 'task1' || rawScope === 'task2' ? rawScope : 'both')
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

  const spFcClean = sanitizeBandInput(gradingScores.speakingFc);
  const spLrClean = sanitizeBandInput(gradingScores.speakingLr);
  const spGraClean = sanitizeBandInput(gradingScores.speakingGra);
  const spPrClean = sanitizeBandInput(gradingScores.speakingPr);
  const autoSpeakingFromCriteria = roundIeltsBand((spFcClean + spLrClean + spGraClean + spPrClean) / 4);
  const previewSpeaking = gradingScores.speakingUseManualOverall
    ? sanitizeBandInput(gradingScores.speakingManualOverall)
    : autoSpeakingFromCriteria;

  const t1TaClean = sanitizeBandInput(gradingScores.t1Ta);
  const t1CcClean = sanitizeBandInput(gradingScores.t1Cc);
  const t1LrClean = sanitizeBandInput(gradingScores.t1Lr);
  const t1GraClean = sanitizeBandInput(gradingScores.t1Gra);
  const autoT1FromCriteria = roundIeltsBand((t1TaClean + t1CcClean + t1LrClean + t1GraClean) / 4);

  const t2TrClean = sanitizeBandInput(gradingScores.t2Tr);
  const t2CcClean = sanitizeBandInput(gradingScores.t2Cc);
  const t2LrClean = sanitizeBandInput(gradingScores.t2Lr);
  const t2GraClean = sanitizeBandInput(gradingScores.t2Gra);
  const autoT2FromCriteria = roundIeltsBand((t2TrClean + t2CcClean + t2LrClean + t2GraClean) / 4);

  const previewT1 = sanitizeBandInput(gradingScores.task1Band);
  const previewT2 = sanitizeBandInput(gradingScores.task2Band);
  const autoWritingFromTasks =
    writingTaskScope === 'task1'
      ? autoT1FromCriteria
      : writingTaskScope === 'task2'
      ? autoT2FromCriteria
      : autoT1FromCriteria > 0 && autoT2FromCriteria === 0
      ? autoT1FromCriteria
      : autoT2FromCriteria > 0 && autoT1FromCriteria === 0
      ? autoT2FromCriteria
      : roundIeltsBand((autoT2FromCriteria * 2 + autoT1FromCriteria) / 3);
  const previewWriting = gradingScores.writingUseManualOverall
    ? sanitizeBandInput(gradingScores.writingManualOverall)
    : writingTaskScope === 'task1'
    ? previewT1
    : writingTaskScope === 'task2'
    ? previewT2
    : calculateWritingBand(previewT1, previewT2);

  const previewSkills = [];
  if (showListeningBlock && (lTotal > 0 || focusSkill === 'listening')) previewSkills.push(previewLBand);
  if (showReadingBlock && (rTotal > 0 || focusSkill === 'reading')) previewSkills.push(previewRBand);
  if (showWritingBlock) previewSkills.push(previewWriting);
  if (isSpeakingAttempt) previewSkills.push(previewSpeaking);
  const previewOverall = calculateOverallIeltsBand(previewSkills);

  const handleSpeakingCriterionChange = (key, rawVal) => {
    setGradingScores(prev => {
      const next = { ...prev, [key]: rawVal };
      const fc = sanitizeBandInput(next.speakingFc);
      const lr = sanitizeBandInput(next.speakingLr);
      const gra = sanitizeBandInput(next.speakingGra);
      const pr = sanitizeBandInput(next.speakingPr);
      const autoBand = roundIeltsBand((fc + lr + gra + pr) / 4);
      return {
        ...next,
        speakingBand: next.speakingUseManualOverall ? next.speakingManualOverall : autoBand
      };
    });
  };

  const handleWritingCriterionChange = (taskNum, key, rawVal) => {
    const critFieldMap = {
      t1Ta: 'ta',
      t1Cc: 'cc',
      t1Lr: 'lr',
      t1Gra: 'gra',
      t2Tr: 'tr',
      t2Cc: 'cc',
      t2Lr: 'lr',
      t2Gra: 'gra'
    };
    const critKey = critFieldMap[key];
    const cleanVal = sanitizeBandInput(rawVal);

    setGradingScores(prev => {
      const next = { ...prev, [key]: rawVal };
      if (taskNum === 1) {
        const autoT1 = roundIeltsBand(
          (sanitizeBandInput(next.t1Ta) +
            sanitizeBandInput(next.t1Cc) +
            sanitizeBandInput(next.t1Lr) +
            sanitizeBandInput(next.t1Gra)) /
            4
        );
        next.task1Band = autoT1;
      } else {
        const autoT2 = roundIeltsBand(
          (sanitizeBandInput(next.t2Tr) +
            sanitizeBandInput(next.t2Cc) +
            sanitizeBandInput(next.t2Lr) +
            sanitizeBandInput(next.t2Gra)) /
            4
        );
        next.task2Band = autoT2;
      }
      return next;
    });

    if (critKey) {
      const taskField = taskNum === 1 ? 'task1Criteria' : 'task2Criteria';
      setDraftAiDetails(prev => {
        if (!prev || typeof prev !== 'object') return prev;
        return {
          ...prev,
          [taskField]: {
            ...(prev[taskField] || {}),
            [critKey]: cleanVal
          }
        };
      });
    }
  };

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

  const handleBandBlur = (field) => {
    setGradingScores(prev => ({
      ...prev,
      [field]: sanitizeBandInput(prev[field])
    }));
  };

  const modalContent = (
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
                  {isDailyReadingRawOnlyAttempt(gradingAttempt)
                    ? `Bài lẻ Daily Reading · ${rRawClean}/${rTotal} câu (${rTotal > 0 ? Math.round((rRawClean / rTotal) * 100) : 0}% · không quy Band)`
                    : `Thang chuẩn: ${expectedRBand} (${rRawClean}/${rTotal} câu)`}
                </span>
              </div>
              <div className={`grid ${isDailyReadingRawOnlyAttempt(gradingAttempt) ? 'grid-cols-1' : 'grid-cols-2'} gap-3`}>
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
                {!isDailyReadingRawOnlyAttempt(gradingAttempt) && (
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
                )}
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

            <div className="bg-white dark:bg-[#18181B] border border-sky-200 dark:border-sky-800/60 rounded-lg p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                    Giáo viên điều chỉnh điểm Speaking (0.0 – 9.0, bước nhảy 0.5)
                  </p>
                  <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                    Tự động tính tổng 4 tiêu chí theo chuẩn làm tròn IELTS (0.25 → 0.5, 0.75 → 1.0) hoặc nhập tay điểm tổng.
                  </p>
                </div>
                {gradingAttempt.aiOriginalScores?.speaking && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                    AI gốc: Band {gradingAttempt.aiOriginalScores.speaking.band ?? '-'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { key: 'speakingFc', label: 'Fluency (FC)' },
                  { key: 'speakingLr', label: 'Lexical (LR)' },
                  { key: 'speakingGra', label: 'Grammar (GRA)' },
                  { key: 'speakingPr', label: 'Pronun (PR)' }
                ].map(f => (
                  <div key={f.key} className="min-w-0">
                    <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1 truncate">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="9"
                      value={gradingScores[f.key] ?? 0}
                      onChange={e => handleSpeakingCriterionChange(f.key, e.target.value)}
                      onBlur={() => handleBandBlur(f.key)}
                      className="w-full min-w-0 px-3 py-2 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                  </div>
                ))}
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] mb-1 truncate">
                    Speaking Tổng ({gradingScores.speakingUseManualOverall ? 'Nhập tay' : 'Tự tính'})
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="9"
                    disabled={!gradingScores.speakingUseManualOverall}
                    value={gradingScores.speakingUseManualOverall ? (gradingScores.speakingManualOverall ?? autoSpeakingFromCriteria) : autoSpeakingFromCriteria}
                    onChange={e =>
                      setGradingScores(prev => ({
                        ...prev,
                        speakingManualOverall: e.target.value,
                        speakingBand: e.target.value
                      }))
                    }
                    onBlur={() => handleBandBlur('speakingManualOverall')}
                    className="w-full min-w-0 px-3 py-2 bg-white dark:bg-[#09090B] disabled:bg-sky-50/70 dark:disabled:bg-sky-950/25 border border-[#0369A1] dark:border-[#38BDF8] rounded-md text-xs font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8] focus:outline-none"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(gradingScores.speakingUseManualOverall)}
                  onChange={e =>
                    setGradingScores(prev => ({
                      ...prev,
                      speakingUseManualOverall: e.target.checked,
                      speakingManualOverall: e.target.checked ? autoSpeakingFromCriteria : prev.speakingManualOverall
                    }))
                  }
                  className="rounded border-slate-300 text-[#0369A1] focus:ring-[#0369A1]"
                />
                <span>Cho phép nhập tay điểm tổng Speaking (mặc định tự làm tròn từ 4 tiêu chí: {autoSpeakingFromCriteria})</span>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#334155] dark:text-zinc-300">
                Chi tiết ghi âm ({(gradingAttempt.speakingRecordings || []).length} câu)
              </span>
              {(gradingAttempt.aiSpeakingDetail || (gradingAttempt.speakingRecordings || []).some(r => r?.aiDetail || r?.transcript)) && (
                <button
                  type="button"
                  onClick={() => setShowSpeakingAiPreview(v => !v)}
                  className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{showSpeakingAiPreview ? 'Ẩn phân tích 2 cột AI' : 'Xem phân tích 2 cột AI Speaking'}</span>
                </button>
              )}
            </div>

            {showSpeakingAiPreview && (
              <div className="pt-1">
                <SpeakingAiResultView
                  attempt={gradingAttempt}
                  aiSpeakingDetail={gradingAttempt.aiSpeakingDetail || null}
                  canShowApprovedScores={true}
                  compact={true}
                />
              </div>
            )}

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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA]">Bài Viết Của Học Sinh</h4>
          </div>

          {/* Writing Typing Forensic Summary & Lazy Playback Player (Teacher/Admin ONLY) */}
          {gradingAttempt.forensicSummary && (() => {
            const fsMeta = gradingAttempt.forensicSummary;
            const riskBadge = FORENSIC_RISK_META[fsMeta.riskLevel] || FORENSIC_RISK_META.normal;
            const activeSnap =
              playbackSnapshots.length > 0
                ? playbackSnapshots[Math.min(playbackIndex, playbackSnapshots.length - 1)]
                : null;
            return (
              <div
                data-testid="writing-forensic-summary-bar"
                className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      <Activity className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                      Hành Vi Gõ Writing:
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${riskBadge.cls}`}>
                      {riskBadge.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] tabular-nums">
                      Xóa/sửa: <strong>{fsMeta.backspaceRatio ?? 0}%</strong>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border tabular-nums ${
                        Number(fsMeta.burstInsertCount) > 0
                          ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 font-bold'
                          : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8]'
                      }`}
                    >
                      Nhảy chữ bất thường: <strong>{fsMeta.burstInsertCount ?? 0}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] tabular-nums">
                      Tốc độ TB: <strong>{fsMeta.avgWpm ?? 0} WPM</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#64748B] dark:text-[#A1A1AA] tabular-nums">
                      Phím gõ: <strong>{fsMeta.totalKeystrokes ?? 0}</strong>
                    </span>
                    {fsMeta.restoredFromDraft && (
                      <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 text-[11px] font-semibold">
                        Khôi phục từ nháp
                      </span>
                    )}
                  </div>

                  {fsMeta.hasPlayback && (
                    <button
                      type="button"
                      data-testid="toggle-writing-playback-btn"
                      onClick={handleToggleWritingPlayback}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 border transition-colors shrink-0 ${
                        playbackOpen
                          ? 'bg-[#0369A1] text-white border-[#0369A1]'
                          : 'bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>{playbackOpen ? 'Đóng Playback' : 'Xem quá trình viết (Playback)'}</span>
                    </button>
                  )}
                </div>

                {playbackOpen && (
                  <div
                    data-testid="writing-playback-player"
                    className="pt-3 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-3"
                  >
                    {playbackLoading ? (
                      <div className="py-5 text-center text-xs text-[#475569] dark:text-[#A1A1AA] inline-flex items-center justify-center gap-2 w-full">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0369A1]" />
                        Đang tải lịch sử quá trình viết...
                      </div>
                    ) : playbackError ? (
                      <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{playbackError}</p>
                    ) : playbackSnapshots.length > 0 && activeSnap ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!playbackPlaying && playbackIndex >= playbackSnapshots.length - 1) {
                                setPlaybackIndex(0);
                                setPlaybackPlaying(true);
                              } else {
                                setPlaybackPlaying(prev => !prev);
                              }
                            }}
                            className="px-3 py-1.5 rounded-md text-xs font-bold bg-[#0369A1] hover:bg-[#075985] text-white inline-flex items-center gap-1.5 shrink-0"
                          >
                            {playbackPlaying ? (
                              <>
                                <Pause className="w-3.5 h-3.5" /> Tạm dừng
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" /> Phát
                              </>
                            )}
                          </button>

                          <div className="inline-flex items-center rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-0.5">
                            {[1, 2, 5].map(spd => (
                              <button
                                key={spd}
                                type="button"
                                onClick={() => setPlaybackSpeed(spd)}
                                className={`px-2 py-1 rounded text-[11px] font-bold transition-colors ${
                                  playbackSpeed === spd
                                    ? 'bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
                                }`}
                              >
                                {spd}x
                              </button>
                            ))}
                          </div>

                          <input
                            type="range"
                            min={0}
                            max={Math.max(0, playbackSnapshots.length - 1)}
                            value={Math.min(playbackIndex, Math.max(0, playbackSnapshots.length - 1))}
                            onChange={e => {
                              setPlaybackPlaying(false);
                              setPlaybackIndex(Number(e.target.value) || 0);
                            }}
                            className="flex-1 min-w-[140px] accent-[#0369A1] dark:accent-[#38BDF8] cursor-pointer"
                          />

                          <span className="text-xs font-mono font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums shrink-0">
                            {formatPlaybackSec(activeSnap.tSec)} · Mốc {playbackIndex + 1}/{playbackSnapshots.length} · {activeSnap.wordCount} từ
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {writingTaskScope !== 'task2' && (
                            <div className="rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-3 space-y-1.5">
                              <p className="text-[11px] font-bold text-[#475569] dark:text-[#A1A1AA]">
                                Task 1 tại mốc {formatPlaybackSec(activeSnap.tSec)} ({getWordCount(activeSnap.task1Text)} từ)
                              </p>
                              <div className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto break-words">
                                {activeSnap.task1Text || <span className="italic text-[#94A3B8]">Chưa viết nội dung...</span>}
                              </div>
                            </div>
                          )}
                          {writingTaskScope !== 'task1' && (
                            <div className={`rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-3 space-y-1.5 ${writingTaskScope === 'task2' ? 'md:col-span-2' : ''}`}>
                              <p className="text-[11px] font-bold text-[#475569] dark:text-[#A1A1AA]">
                                Task 2 tại mốc {formatPlaybackSec(activeSnap.tSec)} ({getWordCount(activeSnap.task2Text)} từ)
                              </p>
                              <div className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto break-words">
                                {activeSnap.task2Text || <span className="italic text-[#94A3B8]">Chưa viết nội dung...</span>}
                              </div>
                            </div>
                          )}
                        </div>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })()}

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

          <div className="bg-white dark:bg-[#18181B] border border-sky-200 dark:border-sky-800/60 rounded-lg p-3.5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                  Giáo viên điều chỉnh điểm Writing theo 4 tiêu chí (0.0 – 9.0, bước nhảy 0.5)
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                  Sửa trực tiếp 4 tiêu chí (TA/TR · CC · LR · GRA) để tự tính Band chuẩn IELTS (0.25 → 0.5, 0.75 → 1.0) hoặc nhập tay điểm tổng.
                </p>
              </div>
              {gradingAttempt.aiOriginalScores?.writing && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  AI gốc: Band {gradingAttempt.aiOriginalScores.writing.overallBand ?? '-'}
                </span>
              )}
            </div>

            {writingTaskScope !== 'task2' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                  <span>Task 1 — 4 Tiêu Chí</span>
                  <span className="text-[#0369A1] dark:text-[#38BDF8] tabular-nums">Task 1 Tự tính: {autoT1FromCriteria}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { key: 't1Ta', label: 'TA (Task Ach.)' },
                    { key: 't1Cc', label: 'CC (Coherence)' },
                    { key: 't1Lr', label: 'LR (Lexical)' },
                    { key: 't1Gra', label: 'GRA (Grammar)' }
                  ].map(f => (
                    <div key={f.key} className="min-w-0">
                      <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1 truncate">{f.label}</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="9"
                        value={gradingScores[f.key] ?? 0}
                        onChange={e => handleWritingCriterionChange(1, f.key, e.target.value)}
                        onBlur={() => handleBandBlur(f.key)}
                        className="w-full min-w-0 px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]"
                      />
                    </div>
                  ))}
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] mb-1 truncate">Task 1 Band</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="9"
                      value={gradingScores.task1Band}
                      onChange={e => setGradingScores(prev => ({ ...prev, task1Band: e.target.value }))}
                      onBlur={() => handleBandBlur('task1Band')}
                      className="w-full min-w-0 px-2.5 py-1.5 bg-white dark:bg-[#09090B] border border-[#0369A1]/60 dark:border-[#38BDF8]/60 rounded-md text-xs font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]"
                    />
                  </div>
                </div>
              </div>
            )}

            {writingTaskScope !== 'task1' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                  <span>Task 2 — 4 Tiêu Chí</span>
                  <span className="text-[#0369A1] dark:text-[#38BDF8] tabular-nums">Task 2 Tự tính: {autoT2FromCriteria}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { key: 't2Tr', label: 'TR (Task Resp.)' },
                    { key: 't2Cc', label: 'CC (Coherence)' },
                    { key: 't2Lr', label: 'LR (Lexical)' },
                    { key: 't2Gra', label: 'GRA (Grammar)' }
                  ].map(f => (
                    <div key={f.key} className="min-w-0">
                      <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1 truncate">{f.label}</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="9"
                        value={gradingScores[f.key] ?? 0}
                        onChange={e => handleWritingCriterionChange(2, f.key, e.target.value)}
                        onBlur={() => handleBandBlur(f.key)}
                        className="w-full min-w-0 px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]"
                      />
                    </div>
                  ))}
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] mb-1 truncate">Task 2 Band</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="9"
                      value={gradingScores.task2Band}
                      onChange={e => setGradingScores(prev => ({ ...prev, task2Band: e.target.value }))}
                      onBlur={() => handleBandBlur('task2Band')}
                      className="w-full min-w-0 px-2.5 py-1.5 bg-white dark:bg-[#09090B] border border-[#0369A1]/60 dark:border-[#38BDF8]/60 rounded-md text-xs font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[#E2E8F0] dark:border-[#27272A]">
              <label className="inline-flex items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(gradingScores.writingUseManualOverall)}
                  onChange={e =>
                    setGradingScores(prev => ({
                      ...prev,
                      writingUseManualOverall: e.target.checked,
                      writingManualOverall: e.target.checked ? autoWritingFromTasks : prev.writingManualOverall
                    }))
                  }
                  className="rounded border-slate-300 text-[#0369A1] focus:ring-[#0369A1]"
                />
                <span>Nhập tay điểm tổng Writing (tự tính chuẩn IELTS: {autoWritingFromTasks})</span>
              </label>
              {gradingScores.writingUseManualOverall && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8]">Writing Tổng:</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="9"
                    value={gradingScores.writingManualOverall ?? autoWritingFromTasks}
                    onChange={e => setGradingScores(prev => ({ ...prev, writingManualOverall: e.target.value }))}
                    onBlur={() => handleBandBlur('writingManualOverall')}
                    className="w-20 px-2.5 py-1 bg-white dark:bg-[#09090B] border border-[#0369A1] dark:border-[#38BDF8] rounded-md text-xs font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]"
                  />
                </div>
              )}
            </div>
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

            {(isSpeakingAttempt || showWritingBlock) && (
              <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 rounded-lg p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-300">
                      Nhận xét bổ sung của Giáo viên (Hiển thị tách biệt với nhận xét AI)
                    </label>
                    <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                      Lưu điểm điều chỉnh sẽ cập nhật ngay Hồ sơ học sinh, Bảng điểm lớp, Ma Trận Hạn Nộp và báo nhẹ cho học sinh (giữ nguyên điểm AI gốc để đối chiếu).
                    </p>
                  </div>
                  {saveTeacherScoreOverride && (
                    <button
                      type="button"
                      disabled={savingOverride || savingGrading || isGradingAI}
                      onClick={async () => {
                        if (savingOverride || savingGrading || isGradingAI) return;
                        setSavingOverride(true);
                        try {
                          await saveTeacherScoreOverride({
                            includeSpeaking: isSpeakingAttempt,
                            includeWriting: showWritingBlock,
                            writingTaskScope,
                            publishToStudent: true
                          });
                        } finally {
                          setSavingOverride(false);
                        }
                      }}
                      className="px-3.5 py-2 text-xs font-bold bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-55 text-white rounded-md transition-colors flex items-center gap-1.5 shrink-0"
                      title="Lưu nhanh riêng 4 tiêu chí + điểm tổng Speaking/Writing & nhận xét bổ sung (nút Cập Nhật ở dưới cũng tự động lưu đầy đủ 4 tiêu chí này)"
                    >
                      {savingOverride ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}{' '}
                      {savingOverride ? 'Đang lưu...' : 'Lưu nhanh điểm điều chỉnh'}
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  placeholder="Nhập nhận xét bổ sung riêng của giáo viên (ví dụ: lý do nâng/hạ band từng tiêu chí, góp ý trọng tâm)..."
                  value={gradingScores.teacherOverrideNote || ''}
                  onChange={e => setGradingScores(prev => ({ ...prev, teacherOverrideNote: e.target.value }))}
                  className="w-full p-2.5 bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border border-emerald-300 dark:border-emerald-800 rounded-md text-xs focus:border-emerald-600 focus:outline-none font-sans"
                />
              </div>
            )}

            <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Nhận Xét &amp; Ghi Chú Chung (AI / Giáo Viên)</label>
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
                onSyncCriterion={(taskField, critKey, nextVal) => {
                  const taskNum = taskField === 'task1Criteria' ? 1 : 2;
                  const stateKeyMap =
                    taskNum === 1
                      ? { ta: 't1Ta', cc: 't1Cc', lr: 't1Lr', gra: 't1Gra' }
                      : { tr: 't2Tr', cc: 't2Cc', lr: 't2Lr', gra: 't2Gra' };
                  const targetKey = stateKeyMap[critKey];
                  if (targetKey) {
                    handleWritingCriterionChange(taskNum, targetKey, nextVal);
                  }
                }}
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
                Reading:{' '}
                <strong className="text-[#38BDF8]">
                  {isDailyReadingRawOnlyAttempt(gradingAttempt) ? `${rRawClean}/${rTotal} câu` : previewRBand}
                </strong>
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
            {isDailyReadingRawOnlyAttempt(gradingAttempt) ? (
              <>
                <span className="text-slate-300 dark:text-[#A1A1AA] uppercase tracking-wider">Kết Quả Daily Reading:</span>
                <span className="text-base font-bold tabular-nums text-[#38BDF8] bg-slate-800 dark:bg-[#18181B] px-3 py-0.5 rounded-md border border-[#38BDF8]/40">
                  {rRawClean}/{rTotal} câu ({rTotal > 0 ? Math.round((rRawClean / rTotal) * 100) : 0}%)
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-300 dark:text-[#A1A1AA] uppercase tracking-wider">Band Overall Dự Kiến:</span>
                <span className="text-lg font-bold tabular-nums text-[#38BDF8] bg-slate-800 dark:bg-[#18181B] px-3 py-0.5 rounded-md border border-[#38BDF8]/40">
                  {previewOverall}
                </span>
              </>
            )}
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
              disabled={isGradingAI || savingGrading || savingOverride}
              onClick={async () => {
                if (isGradingAI || savingGrading || savingOverride) return;
                setSavingGrading(true);
                try {
                  await saveTeacherGrading({
                    includeWriting: showWritingBlock,
                    writingTaskScope,
                    publishToStudent: false,
                    editedAiDetails: draftAiDetails,
                    inlineAnnotations: draftInlineAnnotations
                  });
                } finally {
                  setSavingGrading(false);
                }
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 disabled:opacity-55 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 rounded-md transition-colors flex items-center gap-1.5"
              title="Lưu toàn bộ điểm số, lời phê và bảng chỉnh sửa AI dưới dạng bản nháp (Học sinh CHƯA nhìn thấy)"
            >
              {savingGrading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Lưu Nháp (HS Chưa Thấy)
            </button>
          )}
          {!gradingAttempt.teacherGraded && !isSingleSpeakingOnly && showListeningBlock && showReadingBlock && (
            <button
              type="button"
              disabled={isGradingAI || savingGrading || savingOverride}
              onClick={async () => {
                if (isGradingAI || savingGrading || savingOverride) return;
                setSavingGrading(true);
                try {
                  await saveTeacherGrading({ includeWriting: false, writingTaskScope, publishToStudent: false });
                } finally {
                  setSavingGrading(false);
                }
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-white dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-[#27272A] disabled:opacity-55 text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md transition-colors flex items-center gap-1.5"
              title="Lưu riêng điểm Listening & Reading đã sửa, giữ nguyên trạng thái Chờ Duyệt"
            >
              {savingGrading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Chỉ Lưu L &amp; R
            </button>
          )}
          <button
            type="button"
            disabled={isGradingAI || savingGrading || savingOverride}
            onClick={async () => {
              if (isGradingAI || savingGrading || savingOverride) return;
              setSavingGrading(true);
              try {
                await saveTeacherGrading({
                  includeWriting: showWritingBlock,
                  writingTaskScope,
                  publishToStudent: true,
                  editedAiDetails: draftAiDetails,
                  inlineAnnotations: draftInlineAnnotations
                });
              } finally {
                setSavingGrading(false);
              }
            }}
            className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-55 text-white rounded-md transition-colors flex items-center gap-1.5"
          >
            {savingGrading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}{' '}
            {savingGrading
              ? 'Đang lưu...'
              : gradingAttempt.teacherGraded
              ? 'Cập Nhật & Lưu Thay Đổi'
              : 'Duyệt & Trả Điểm Cho Học Sinh'}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
