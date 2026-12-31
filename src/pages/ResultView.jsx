import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Edit,
  Eye,
  EyeOff,
  Headphones,
  Key,
  Languages,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  PenTool,
  RotateCcw,
  Trophy,
  Unlock,
  X,
  XCircle
} from 'lucide-react';
import {
  formatDurationVi,
  getListeningTracks,
  getReadingPassages,
  normalizeExamConfig,
  resolveListeningTrackAudio
} from '../constants/seedData';
import {
  buildEssayInlineDiffSegments,
  getAnnotationCategoryBadgeClass
} from '../utils/teacherGradingSnippets';
import { formatInlineBlankPlaceholders } from '../utils/clozeHelpers';
import {
  getDailyReadingRawStats,
  getObjectiveAnswerMaxScore,
  getObjectiveAnswerScore,
  getQuestionCorrectAnswers,
  getWordCount,
  isDailyReadingRawOnlyAttempt
} from '../utils/examHelpers';
import {
  dedupeCrossScopeGhostQuestions,
  getQuestionDisplayNumber,
  stripLeadingQuestionNumber
} from '../utils/examUiHelpers';
import {
  buildResultSrsCard,
  createQuickTranslateCache,
  extractContextSentence,
  fetchQuickTranslateCached,
  getWrongObjectiveQuestions,
  gradeGuidedRetryAnswers,
  isWordAlreadyInSrs,
  normalizeQuickTranslatePhrase
} from '../utils/resultReviewHelpers';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { renderWritingHighlightedTokens } from '../utils/writingHighlight';
import VerticalPodiumLeaderboard from '../components/common/VerticalPodiumLeaderboard';
import DailyTeamScoreboard from '../components/common/DailyTeamScoreboard';

const SpeakingAiResultView = lazyWithRetry(
  () => import('../components/SpeakingAiResultView'),
  'speaking-ai-result'
);

const sharedResultTranslateCache = createQuickTranslateCache();

export default function ResultView({
  aiApiKey,
  aiConfigured = false,
  aiGradingStep,
  attempts,
  currentUser,
  usersDb = {},
  handleGradeSpeakingWithAI,
  handleGradeWritingWithAI,
  isGradingAI,
  onApproveAttempt = null,
  onRevokeApproval = null,
  onRetryTest = null,
  onSaveSrsWord = null,
  openTeacherGradingModal,
  previousView,
  resultReviewTab,
  selectedAttemptId,
  setApiTestState,
  setResultReviewTab,
  setShowApiKeyModal,
  setView,
  showToast = null,
  tests,
  toggleTestAllowViewAnswers,
  userSrsCards = []
}) {
  const [expandedInlineAnnId, setExpandedInlineAnnId] = useState('');
  const [showReadingPassagePanel, setShowReadingPassagePanel] = useState(false);
  const [activeReadingPassageIdx, setActiveReadingPassageIdx] = useState(0);
  const [showListeningRefPanel, setShowListeningRefPanel] = useState(false);
  const [showListeningTranscript, setShowListeningTranscript] = useState(false);
  const [translateSelection, setTranslateSelection] = useState(null);
  const [translateResult, setTranslateResult] = useState(null);
  const [translatingPhrase, setTranslatingPhrase] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const [savingSrs, setSavingSrs] = useState(false);
  const [localSavedSrsKeys, setLocalSavedSrsKeys] = useState(() => new Set());
  const [guidedRetry, setGuidedRetry] = useState({
    active: false,
    skill: null,
    answers: {},
    checked: false,
    result: null
  });
  const touchSelectTimerRef = useRef(null);

  useEffect(() => {
    setGuidedRetry({ active: false, skill: null, answers: {}, checked: false, result: null });
    setTranslateSelection(null);
    setTranslateResult(null);
    setTranslateError('');
    setShowReadingPassagePanel(false);
    setShowListeningRefPanel(false);
    setShowListeningTranscript(false);
    setActiveReadingPassageIdx(0);
  }, [selectedAttemptId]);

  useEffect(() => {
    setTranslateSelection(null);
    setTranslateResult(null);
    setTranslateError('');
    setGuidedRetry(prev => (prev.active && prev.skill !== resultReviewTab
      ? { active: false, skill: null, answers: {}, checked: false, result: null }
      : prev));
  }, [resultReviewTab]);

  useEffect(() => () => {
    if (touchSelectTimerRef.current) clearTimeout(touchSelectTimerRef.current);
  }, []);

  const attempt = attempts.find(a => a.id === selectedAttemptId);
  const targetTest = attempt ? (tests.find(t => t.id === attempt.testId) || tests[0]) : null;
  const readingPassages = useMemo(
    () => (targetTest ? getReadingPassages(targetTest.reading) : []),
    [targetTest]
  );
  const listeningTracks = useMemo(
    () => (targetTest ? getListeningTracks(targetTest.listening) : []),
    [targetTest]
  );
  const readingWrongItems = useMemo(
    () => (attempt && targetTest
      ? getWrongObjectiveQuestions(targetTest?.reading?.questions || [], attempt.answers || {}, 'passageIdx')
      : []),
    [attempt, targetTest]
  );
  const listeningWrongItems = useMemo(
    () => (attempt && targetTest
      ? getWrongObjectiveQuestions(targetTest?.listening?.questions || [], attempt.answers || {}, 'trackIdx')
      : []),
    [attempt, targetTest]
  );
  if (!attempt) {
    const fallbackView = currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME';
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-6 text-center">
          <Clock className="w-6 h-6 text-[#475569] dark:text-[#A1A1AA] mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5">
            Không tìm thấy dữ liệu bài thi
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed mb-5">
            Bài thi này có thể đang được đồng bộ từ máy chủ hoặc đã bị xóa.
          </p>
          <button
            type="button"
            onClick={() => setView(previousView && previousView !== 'RESULT_VIEW' ? previousView : fallbackView)}
            className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors"
          >
            Quay Lại
          </button>
        </div>
      </div>
    );
  }

  const targetTestCfg = targetTest ? normalizeExamConfig(targetTest) : null;
  const isTeacher = currentUser?.role === 'teacher';
  const attemptOwnerLower = String(attempt.studentId || attempt.studentUsername || '').trim().toLowerCase();
  const viewerUsernameLower = String(currentUser?.username || '').trim().toLowerCase();
  if (!isTeacher && (!viewerUsernameLower || attemptOwnerLower !== viewerUsernameLower)) {
    const fallbackView = 'HOME';
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#18181B] border border-rose-200 dark:border-rose-800/60 rounded-lg p-6 text-center">
          <Lock className="w-6 h-6 text-rose-600 dark:text-rose-400 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1.5">
            Không có quyền xem bài thi này
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed mb-5">
            Bạn chỉ có thể xem chi tiết lịch sử bài thi và đáp án của chính tài khoản đang đăng nhập.
          </p>
          <button
            type="button"
            onClick={() => setView(previousView && previousView !== 'RESULT_VIEW' ? previousView : fallbackView)}
            className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors"
          >
            Quay Lại
          </button>
        </div>
      </div>
    );
  }
  const canShowApprovedScores = isTeacher || Boolean(attempt.teacherGraded);
  // Phần Đọc (Reading) & Nghe (Listening) luôn hiển thị điểm Band & số câu đúng ngay lập tức (cả Thực Chiến & Daily)
  const canShowObjectiveScores = true;
  const isAllowedByTeacher = Boolean(targetTest?.allowViewAnswers);
  const canShowCorrectAnswers = isTeacher || isAllowedByTeacher;

  const isSingleSkill = attempt.testMode === 'single_skill' && Boolean(attempt.focusSkill);
  const focusSkill = isSingleSkill ? attempt.focusSkill : null;
  const rawScope = attempt.writingTaskScope || targetTestCfg?.writingTaskScope || 'both';
  const writingTaskScope =
    isSingleSkill && focusSkill === 'writing'
      ? (rawScope === 'task1' || rawScope === 'task2' ? rawScope : 'both')
      : rawScope;
  const hasW1Answer = getWordCount(attempt.answers?.w1 || '') > 0;
  const hasW2Answer = getWordCount(attempt.answers?.w2 || '') > 0;
  const effectiveWritingDisplayScope =
    writingTaskScope === 'task1' || (writingTaskScope === 'both' && hasW1Answer && !hasW2Answer)
      ? 'task1'
      : writingTaskScope === 'task2' || (writingTaskScope === 'both' && hasW2Answer && !hasW1Answer)
      ? 'task2'
      : writingTaskScope;
  const isSpeakingAttempt = isSingleSkill
    ? focusSkill === 'speaking'
    : Boolean(
        targetTestCfg?.order?.includes('speaking') ||
        (Array.isArray(attempt.speakingRecordings) && attempt.speakingRecordings.length > 0) ||
        typeof attempt.scores?.speaking?.band === 'number'
      );

  const sameStudentSameTest = attempts
    .filter(
      a =>
        a &&
        a.testId === attempt.testId &&
        (a.studentId || a.studentUsername) === (attempt.studentId || attempt.studentUsername)
    )
    .sort((a, b) => (Number(a.submittedAtMs) || 0) - (Number(b.submittedAtMs) || 0));
  const totalAttemptsForThisTest = Math.max(1, sameStudentSameTest.length);
  const thisAttemptOrderNum = Math.max(1, sameStudentSameTest.findIndex(a => a.id === attempt.id) + 1);

  const showListeningCard = !isSingleSkill || focusSkill === 'listening';
  const showReadingCard = !isSingleSkill || focusSkill === 'reading';
  const showWritingCard = !isSingleSkill || focusSkill === 'writing';
  const showSpeakingCard = isSpeakingAttempt;

  const availableReviewTabs = [
    ...(showListeningCard ? ['listening'] : []),
    ...(showReadingCard ? ['reading'] : []),
    ...(showWritingCard ? ['writing'] : []),
    ...(showSpeakingCard ? ['speaking'] : [])
  ];
  const activeReviewTab = availableReviewTabs.includes(resultReviewTab)
    ? resultReviewTab
    : (availableReviewTabs[0] || 'listening');

  const activeWrongItems = activeReviewTab === 'listening' ? listeningWrongItems : readingWrongItems;
  const isGuidedRetryActiveForTab =
    guidedRetry.active &&
    guidedRetry.skill === activeReviewTab &&
    (activeReviewTab === 'reading' || activeReviewTab === 'listening');

  const handleResultTextSelection = (event, skill) => {
    if (typeof window === 'undefined' || !window.getSelection) return;
    if (event?.target?.closest?.('[data-quick-translate-bar="true"]')) return;
    const sel = window.getSelection();
    const raw = String(sel?.toString() || '');
    const norm = normalizeQuickTranslatePhrase(raw);
    if (!norm) {
      return;
    }
    const anchorEl = sel?.anchorNode
      ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)
      : null;
    const blockEl = anchorEl?.closest?.('p, li, td, th, blockquote, h3, h4, div');
    const containerText = blockEl?.textContent || event?.currentTarget?.textContent || '';
    const contextSentence = extractContextSentence(containerText, norm.phrase, 280);
    setTranslateError('');
    setTranslateSelection({ phrase: norm.phrase, key: norm.key, contextSentence, skill });
    const cached = sharedResultTranslateCache.get(norm.phrase);
    if (cached) {
      setTranslateResult({ ...cached, fromCache: true });
    } else {
      setTranslateResult(null);
    }
  };

  const scheduleTouchSelectionCheck = (event, skill) => {
    if (touchSelectTimerRef.current) clearTimeout(touchSelectTimerRef.current);
    const currentTarget = event?.currentTarget || null;
    const target = event?.target || null;
    touchSelectTimerRef.current = setTimeout(() => {
      handleResultTextSelection({ currentTarget, target }, skill);
    }, 60);
  };

  const handleRunQuickTranslate = async () => {
    if (!translateSelection?.phrase || translatingPhrase) return;
    setTranslatingPhrase(true);
    setTranslateError('');
    try {
      const res = await fetchQuickTranslateCached({
        phrase: translateSelection.phrase,
        contextSentence: translateSelection.contextSentence,
        cache: sharedResultTranslateCache
      });
      if (!res.ok) {
        setTranslateError(res.error || 'Không thể dịch cụm từ lúc này.');
        return;
      }
      setTranslateResult({
        phrase: res.phrase,
        meaningVi: res.meaningVi,
        ipa: res.ipa,
        usageTip: res.usageTip,
        fromCache: Boolean(res.fromCache)
      });
    } finally {
      setTranslatingPhrase(false);
    }
  };

  const isSelectedPhraseSaved = Boolean(
    translateSelection?.key &&
      (localSavedSrsKeys.has(translateSelection.key) ||
        isWordAlreadyInSrs(userSrsCards, translateSelection.phrase))
  );

  const handleSaveSelectedToSrs = async () => {
    if (!translateSelection?.phrase || savingSrs || isSelectedPhraseSaved) return;
    setSavingSrs(true);
    setTranslateError('');
    try {
      const card = buildResultSrsCard({
        phrase: translateResult?.phrase || translateSelection.phrase,
        meaningVi: translateResult?.meaningVi || '',
        ipa: translateResult?.ipa || '',
        contextSentence: translateSelection.contextSentence,
        skill: translateSelection.skill || activeReviewTab,
        testTitle: attempt.testTitle || ''
      });
      if (typeof onSaveSrsWord === 'function') {
        const savedOk = await onSaveSrsWord(card);
        if (savedOk !== false) {
          setLocalSavedSrsKeys(prev => {
            const next = new Set(prev);
            next.add(translateSelection.key);
            return next;
          });
        }
      } else {
        setTranslateError('Chưa kết nối kho từ vựng SRS.');
      }
    } catch {
      setTranslateError('Không thể lưu vào SRS lúc này.');
    } finally {
      setSavingSrs(false);
    }
  };

  const handleStartGuidedRetry = (skill) => {
    setGuidedRetry({ active: true, skill, answers: {}, checked: false, result: null });
    if (skill === 'reading') {
      setShowReadingPassagePanel(true);
    } else if (skill === 'listening') {
      setShowListeningRefPanel(true);
      setShowListeningTranscript(false);
    }
  };

  const handleExitGuidedRetry = () => {
    setGuidedRetry({ active: false, skill: null, answers: {}, checked: false, result: null });
  };

  const handleRetryAnswerChange = (questionId, value) => {
    setGuidedRetry(prev => ({
      ...prev,
      answers: { ...prev.answers, [questionId]: value }
    }));
  };

  const handleToggleRetryMultiOption = (questionId, optionValue) => {
    setGuidedRetry(prev => {
      const curr = Array.isArray(prev.answers[questionId])
        ? prev.answers[questionId]
        : prev.answers[questionId]
        ? [prev.answers[questionId]]
        : [];
      const next = curr.includes(optionValue)
        ? curr.filter(v => v !== optionValue)
        : [...curr, optionValue];
      return {
        ...prev,
        answers: { ...prev.answers, [questionId]: next }
      };
    });
  };

  const handleCheckGuidedRetry = () => {
    const items = activeReviewTab === 'listening' ? listeningWrongItems : readingWrongItems;
    const result = gradeGuidedRetryAnswers(items, guidedRetry.answers);
    setGuidedRetry(prev => ({ ...prev, checked: true, result }));
    showToast?.(`Đã khắc phục ${result.fixedCount}/${result.totalWrongCount} câu sai!`, 'success');
  };

  const renderHighlightedTokens = renderWritingHighlightedTokens;

  const renderWritingCriteriaBox = (label, band, criteria, colorClass, firstCriterionKey, firstCriterionLabel) => (
    <div data-surface-panel="true" className="bg-white dark:bg-[#18181B] p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-2.5">
        <span className={`font-bold text-xs flex items-center gap-1.5 ${colorClass}`}>
          <PenTool className="w-3.5 h-3.5" /> {label}: Band {band ?? 0}
        </span>
        <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase">4 Tiêu chí (1–9)</span>
      </div>
      {criteria && (
        <div className="grid grid-cols-4 gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-md overflow-hidden text-center text-xs mb-2.5 font-mono tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1.5"><span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-sans">{firstCriterionLabel}</span><strong>{criteria[firstCriterionKey] ?? 0}</strong></div>
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1.5"><span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-sans">CC</span><strong>{criteria.cc ?? 0}</strong></div>
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1.5"><span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-sans">LR</span><strong>{criteria.lr ?? 0}</strong></div>
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1.5"><span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-sans">GRA</span><strong>{criteria.gra ?? 0}</strong></div>
        </div>
      )}
      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed italic">{criteria?.comment}</p>
    </div>
  );

  const aiD = canShowApprovedScores ? (attempt.aiDetails || null) : null;
  const writingCriteriaGrid = aiD ? (
    <div className="space-y-4">
      <div data-surface-panel="true" className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#F0F9FF] dark:bg-sky-950/35 border border-[#BAE6FD] dark:border-sky-800/60 text-xs text-[#0F172A] dark:text-[#FAFAFA] font-medium">
        <span>
          {effectiveWritingDisplayScope === 'task1' ? (
            <>Quy chuẩn IELTS Examiner (Task 1): 4 tiêu chí TA · CC · LR · GRA tính <strong>điểm chẵn (1–9)</strong></>
          ) : effectiveWritingDisplayScope === 'task2' ? (
            <>Quy chuẩn IELTS Examiner (Task 2): 4 tiêu chí TR · CC · LR · GRA tính <strong>điểm chẵn (1–9)</strong></>
          ) : (
            <>Quy chuẩn IELTS Examiner: 4 tiêu chí tính <strong>điểm chẵn (1–9)</strong> · Overall Writing = <strong>(Bài 2 × 2 + Bài 1) ÷ 3 → làm tròn xuống 0.5</strong></>
          )}
        </span>
        <span className="font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums">
          Writing Band: {attempt.scores?.writing?.overallBand ?? aiD.overallBand ?? '--'}
        </span>
      </div>

      {isTeacher && aiD._usedModel === 'built-in-writing-examiner' && (
        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 text-xs text-amber-900 dark:text-amber-200 font-medium">
          Cảnh báo: Kết quả này đang dùng <strong>bộ chấm dự phòng offline</strong> (chưa gọi được Gemini AI{aiD._fallbackReason ? `: ${aiD._fallbackReason}` : ''}) nên chỉ bắt được lỗi mẫu cơ bản. Hãy kiểm tra Gemini API Key và bấm <strong>Chấm Lại Bằng AI</strong> để rà soát sâu từng lỗi chính tả &amp; ngữ pháp.
        </div>
      )}

      <div className={`grid grid-cols-1 ${writingTaskScope === 'both' ? 'md:grid-cols-2' : ''} gap-3.5`}>
        {writingTaskScope !== 'task2' &&
          renderWritingCriteriaBox('Task 1', attempt.scores?.writing?.task1Band ?? aiD.task1Band, aiD.task1Criteria, 'text-[#0369A1] dark:text-[#38BDF8]', 'ta', 'TA')}
        {writingTaskScope !== 'task1' &&
          renderWritingCriteriaBox('Task 2', attempt.scores?.writing?.task2Band ?? aiD.task2Band, aiD.task2Criteria, 'text-[#0369A1] dark:text-[#38BDF8]', 'tr', 'TR')}
      </div>

      {/* Quick Spelling / Grammar / Vocab Error List */}
      {Array.isArray(aiD.spellingGrammarNotes) && aiD.spellingGrammarNotes.length > 0 && (
        <div data-surface-panel="true" className="bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/60 rounded-lg p-4 space-y-2.5">
          <h4 className="text-xs font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wide flex items-center gap-1.5">
            <XCircle className="w-4 h-4 shrink-0" /> Lỗi Chính Tả, Ngữ Pháp &amp; Dùng Từ Cần Sửa Ngay ({aiD.spellingGrammarNotes.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {aiD.spellingGrammarNotes.map((item, idx) => (
              <div key={idx} data-surface-panel="true" className="bg-white dark:bg-[#18181B] p-3 rounded-md border border-rose-200/80 dark:border-rose-800/40 text-xs space-y-1 break-words">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300">
                    {item.type || 'Lỗi'}
                  </span>
                </div>
                <p className="text-[#0F172A] dark:text-[#FAFAFA]">
                  <span className="line-through text-rose-700 dark:text-rose-300 font-semibold">{item.wrong}</span>
                  {' → '}
                  <span className="text-emerald-700 dark:text-emerald-300 font-bold">{item.fixed}</span>
                </p>
                {item.note && <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">{item.note}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Task & Logic Flaws */}
      {Array.isArray(aiD.taskLogicCritiques) && aiD.taskLogicCritiques.length > 0 && (
        <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-lg p-4 space-y-2.5">
          <h4 className="text-xs font-bold text-amber-900 dark:text-amber-300 uppercase tracking-wide">
            Lỗi Tư Duy Đề &amp; Lập Luận (TA / TR)
          </h4>
          <div className="space-y-2">
            {aiD.taskLogicCritiques.map((c, idx) => (
              <div key={idx} className="bg-white dark:bg-[#18181B] p-3 rounded-md border border-amber-200/80 dark:border-amber-800/40 text-xs space-y-1 break-words">
                <span className="text-xs font-bold uppercase text-amber-700 dark:text-amber-300">{c.task || 'Lập luận'}</span>
                <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{c.issue}</p>
                {c.suggestion && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">→ Hướng khắc phục: {c.suggestion}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Vietnamese [GR] Grammar Error Summary */}
      {Array.isArray(aiD.grErrorSummaryVi) && aiD.grErrorSummaryVi.length > 0 && (
        <div data-surface-panel="true" className="bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/60 rounded-lg p-4 space-y-3">
          <h4 className="text-xs font-bold text-rose-900 dark:text-rose-300 uppercase tracking-wide flex items-center gap-1.5">
            <XCircle className="w-4 h-4 shrink-0" /> Tổng Hợp Toàn Bộ Lỗi Sai Ngữ Pháp ([GR]) Trong Bài ({aiD.grErrorSummaryVi.length} nhóm)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {aiD.grErrorSummaryVi.map((grp, idx) => (
              <div key={idx} data-surface-panel="true" className="bg-white dark:bg-[#18181B] p-3.5 rounded-md border border-rose-200/80 dark:border-rose-800/40 text-xs space-y-1.5 break-words">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold text-rose-800 dark:text-rose-300">{grp.categoryVi}</span>
                  {Array.isArray(grp.sentenceNumbers) && grp.sentenceNumbers.length > 0 && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 tabular-nums">
                      Câu: {grp.sentenceNumbers.map(n => `#${n}`).join(', ')}
                    </span>
                  )}
                </div>
                {grp.explanationVi && (
                  <p className="text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed">{grp.explanationVi}</p>
                )}
                {Array.isArray(grp.examples) && grp.examples.length > 0 && (
                  <ul className="space-y-1 pt-1.5 border-t border-[#E2E8F0] dark:border-[#27272A]">
                    {grp.examples.map((ex, eIdx) => (
                      <li key={eIdx} className="text-[11px] font-mono text-[#475569] dark:text-[#A1A1AA]">
                        • {ex}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  ) : null;

  const backTargetView = ['STUDENT_PROFILE', 'TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME'].includes(previousView)
    ? previousView
    : (currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME');
  const backTargetLabel =
    backTargetView === 'STUDENT_PROFILE'
      ? 'Hồ Sơ Thành Viên'
      : backTargetView === 'TEACHER_DASHBOARD'
      ? 'Bảng Quản Lý Giáo Viên'
      : backTargetView === 'SKILL_HUB'
      ? 'Daily Zone'
      : 'Phòng Luyện Đề';

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5">
        <button
          onClick={() => setView(backTargetView)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors bg-white dark:bg-[#18181B] px-3.5 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A]"
        >
          <ChevronLeft className="w-4 h-4" /> Quay Lại {backTargetLabel}
        </button>

        {/* Teacher Quick Toggle for Answer Visibility */}
        {isTeacher && targetTest && (
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto bg-white dark:bg-[#18181B] px-3.5 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
            <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Quyền xem đáp án của học sinh:</span>
            <button
              onClick={() => toggleTestAllowViewAnswers(targetTest.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                isAllowedByTeacher
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-[#0F172A] hover:bg-slate-800 dark:bg-[#27272A] dark:hover:bg-zinc-700 text-amber-300'
              }`}
            >
              {isAllowedByTeacher ? (
                <>
                  <Unlock className="w-3.5 h-3.5" /> Đang Cho Phép (Bấm để Khóa)
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" /> Đang Khóa Đáp Án (Bấm để Mở)
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-6 mb-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-5 border-b border-[#E2E8F0] dark:border-[#27272A]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-semibold px-2.5 py-0.5 rounded-md">
                Hoàn Thành Bài Thi
              </span>
              {isTeacher && attempt.aiGraded && (
                <span className="text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] font-semibold px-2.5 py-0.5 rounded-md border border-[#BAE6FD] dark:border-sky-800/60">
                  AI Graded
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-2 break-words">{attempt.testTitle}</h1>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Thí sinh: <b className="text-[#0F172A] dark:text-[#FAFAFA]">{attempt.studentName}</b></span>
              {attempt.startedAt && (
                <>
                  <span>•</span>
                  <span>Bắt đầu: {attempt.startedAt}</span>
                </>
              )}
              <span>•</span>
              <span>Nộp lúc: <b className="text-[#0F172A] dark:text-[#FAFAFA]">{attempt.submittedAt}</b></span>
              {Number(attempt.durationSeconds) > 0 && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-[#0369A1] dark:text-[#38BDF8] font-semibold tabular-nums">
                    <Clock className="w-3 h-3" /> Thời lượng: {formatDurationVi(attempt.durationSeconds)}
                  </span>
                </>
              )}
              {attempt.timelinessStatus === 'late' ? (
                <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 font-semibold text-xs">
                  Nộp muộn{attempt.lateByMinutes ? ` ${attempt.lateByMinutes}p` : ''}
                </span>
              ) : attempt.timelinessStatus === 'on_time' ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-semibold text-xs">
                  Đúng hạn
                </span>
              ) : null}
            </p>
          </div>

          <div className="bg-[#0F172A] dark:bg-[#09090B] text-white rounded-lg p-4 text-center w-full md:w-auto md:min-w-[185px] border border-slate-800 dark:border-[#27272A]">
            <p className="text-xs text-slate-300 dark:text-[#A1A1AA] uppercase tracking-wider font-semibold">
              {isDailyReadingRawOnlyAttempt(attempt)
                ? 'KẾT QUẢ DAILY READING'
                : isSingleSkill && focusSkill === 'listening'
                ? 'BAND LISTENING'
                : 'BAND TỔNG OVERALL'}
            </p>
            {(() => {
              if (isDailyReadingRawOnlyAttempt(attempt)) {
                const dr = getDailyReadingRawStats(attempt);
                return (
                  <div className="mt-1 space-y-0.5">
                    <p className="font-bold text-3xl sm:text-4xl text-[#38BDF8] tabular-nums">{dr.shortLabel}</p>
                    <p className="text-xs font-semibold text-slate-300 tabular-nums">
                      {dr.pct}% chính xác · không quy Band
                    </p>
                  </div>
                );
              }
              const singleObjBand =
                isSingleSkill && focusSkill === 'listening'
                  ? (attempt.scores?.listening?.band ?? attempt.overallBand)
                  : null;
              if (singleObjBand !== null && singleObjBand !== undefined) {
                return <p className="font-bold mt-1 text-4xl text-[#38BDF8] tabular-nums">{singleObjBand}</p>;
              }
              if (canShowApprovedScores && attempt.overallBand !== null && attempt.overallBand !== undefined) {
                return <p className="font-bold mt-1 text-4xl text-[#38BDF8] tabular-nums">{attempt.overallBand}</p>;
              }
              const lBand = attempt.scores?.listening?.band;
              const rBand = attempt.scores?.reading?.band;
              return (
                <div className="mt-1 space-y-1">
                  <p className="font-bold text-sm sm:text-base text-amber-300">W/S: Ms. Như đang check</p>
                  {(typeof lBand === 'number' || typeof rBand === 'number') && (
                    <p className="text-xs font-bold text-[#38BDF8] tabular-nums">
                      {typeof lBand === 'number' ? `Nghe ${lBand}` : ''}
                      {typeof lBand === 'number' && typeof rBand === 'number' ? ' · ' : ''}
                      {typeof rBand === 'number' ? `Đọc ${rBand}` : ''}
                    </p>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Teacher Approval & Release Control Bar (Explicit Ms. Nhu Approval Gate for Writing / Speaking / 4-Skill Exams) */}
        {isTeacher && (showWritingCard || showSpeakingCard) && (
          <div
            className={`mt-5 rounded-lg border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5 ${
              attempt.teacherGraded
                ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/60'
            }`}
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-md inline-flex items-center gap-1 ${
                    attempt.teacherGraded
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  {attempt.teacherGraded ? (
                    <>
                      <CheckCircle className="w-3.5 h-3.5" /> Đã duyệt &amp; trả điểm cho học sinh
                    </>
                  ) : attempt.aiGraded ? (
                    'Bản nháp AI (Học sinh CHƯA thấy điểm & lỗi)'
                  ) : (
                    'Chờ Ms. Như chấm & duyệt'
                  )}
                </span>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed max-w-2xl">
                {attempt.teacherGraded
                  ? 'Học sinh đã thấy điểm Band, bảng sửa lỗi Writing/Speaking và nhận xét.'
                  : 'Học sinh chỉ thấy "Ms. Như đang check" cho đến khi bấm "Duyệt & Trả Điểm Cho Học Sinh".'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!attempt.teacherGraded ? (
                <>
                  <button
                    type="button"
                    onClick={() => openTeacherGradingModal?.(attempt)}
                    className="px-3.5 py-2 rounded-md bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5" /> Chỉnh Sửa Điểm
                  </button>
                  {onApproveAttempt && (
                    <button
                      type="button"
                      onClick={() => onApproveAttempt(attempt)}
                      className="px-3.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> Duyệt &amp; Trả Điểm Cho Học Sinh
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openTeacherGradingModal?.(attempt)}
                    className="px-3.5 py-2 rounded-md bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5" /> Sửa Điểm
                  </button>
                  {onRevokeApproval && (
                    <button
                      type="button"
                      onClick={() => onRevokeApproval(attempt)}
                      className="px-3.5 py-2 rounded-md bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" /> Ẩn về Chờ duyệt
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Daily Zone Post-Submission Summary Bar (Số câu đúng + Thời gian + Số lần làm + Làm Lại) */}
        {isSingleSkill && (
          <div className="mt-5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-md overflow-hidden flex-1 min-w-0">
              <div className="bg-white dark:bg-[#18181B] px-3.5 py-2.5 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                  {focusSkill === 'reading' || focusSkill === 'listening'
                    ? 'Số câu đúng'
                    : focusSkill === 'speaking'
                    ? 'Câu đã ghi âm'
                    : 'Độ dài bài viết'}
                </p>
                <p className="text-base sm:text-lg font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums mt-0.5">
                  {focusSkill === 'reading'
                    ? `${attempt.scores?.reading?.raw || 0}/${attempt.scores?.reading?.total || 0} câu`
                    : focusSkill === 'listening'
                    ? `${attempt.scores?.listening?.raw || 0}/${attempt.scores?.listening?.total || 0} câu`
                    : focusSkill === 'speaking'
                    ? `${(attempt.speakingRecordings || []).filter(r => Number(r?.durationSec) > 0 || r?.audioUrl).length} câu`
                    : `${
                        writingTaskScope === 'task1'
                          ? getWordCount(attempt.answers?.w1)
                          : writingTaskScope === 'task2'
                          ? getWordCount(attempt.answers?.w2)
                          : getWordCount(attempt.answers?.w1) + getWordCount(attempt.answers?.w2)
                      } từ`}
                </p>
              </div>
              <div className="bg-white dark:bg-[#18181B] px-3.5 py-2.5 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                  Thời gian làm bài
                </p>
                <p className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">
                  {formatDurationVi(attempt.durationSeconds)}
                </p>
              </div>
              <div className="bg-white dark:bg-[#18181B] px-3.5 py-2.5 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                  Số lần làm bài này
                </p>
                <p className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">
                  Lần #{thisAttemptOrderNum}{totalAttemptsForThisTest > 1 ? ` / ${totalAttemptsForThisTest}` : ''}
                </p>
              </div>
            </div>
            {!isTeacher && onRetryTest && (
              <button
                type="button"
                onClick={() => onRetryTest(attempt.testId)}
                className="w-full md:w-auto px-4 py-2.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold shrink-0 transition-colors text-center"
              >
                Làm Lại Bài Này (Lần #{totalAttemptsForThisTest + 1}) →
              </button>
            )}
          </div>
        )}

        {/* Breakdown cards */}
        <div className={`grid grid-cols-1 ${
          [showListeningCard, showReadingCard, showWritingCard, showSpeakingCard].filter(Boolean).length === 1
            ? 'md:grid-cols-1 max-w-md'
            : [showListeningCard, showReadingCard, showWritingCard, showSpeakingCard].filter(Boolean).length === 2
            ? 'md:grid-cols-2'
            : [showListeningCard, showReadingCard, showWritingCard, showSpeakingCard].filter(Boolean).length >= 4
            ? 'md:grid-cols-2 lg:grid-cols-4'
            : 'md:grid-cols-3'
        } gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden my-6`}>
          {showListeningCard && (
            <div className="bg-white dark:bg-[#18181B] p-4 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" /> Listening
                  </span>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => openTeacherGradingModal?.(attempt)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors flex items-center gap-1 shrink-0"
                      title="Chỉnh sửa điểm Listening"
                    >
                      <Edit className="w-3 h-3" /> Sửa
                    </button>
                  )}
                </div>
                <div>
                  {canShowObjectiveScores ? (
                    <span className="text-2xl font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]">
                      {attempt.scores?.listening?.band ?? 0}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold whitespace-nowrap">
                      Chờ duyệt
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed tabular-nums">
                {canShowObjectiveScores
                  ? <>Đúng: <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{attempt.scores?.listening?.raw || 0}</span> / {attempt.scores?.listening?.total || 0} câu</>
                  : 'Ms. Như đang check và sẽ trả kết quả'}
              </p>
            </div>
          )}

          {showReadingCard && (
            <div className="bg-white dark:bg-[#18181B] p-4 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" /> Reading
                  </span>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => openTeacherGradingModal?.(attempt)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors flex items-center gap-1 shrink-0"
                      title="Chỉnh sửa điểm Reading"
                    >
                      <Edit className="w-3 h-3" /> Sửa
                    </button>
                  )}
                </div>
                <div>
                  {canShowObjectiveScores ? (
                    isDailyReadingRawOnlyAttempt(attempt) ? (
                      <span className="text-2xl font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]">
                        {getDailyReadingRawStats(attempt).label}
                      </span>
                    ) : (
                      <span className="text-2xl font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]">
                        {attempt.scores?.reading?.band ?? 0}
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold whitespace-nowrap">
                      Chờ duyệt
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed tabular-nums">
                {canShowObjectiveScores
                  ? isDailyReadingRawOnlyAttempt(attempt)
                    ? <>Chính xác: <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{getDailyReadingRawStats(attempt).pct}%</span> (Bài lẻ không quy đổi Band)</>
                    : <>Đúng: <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{attempt.scores?.reading?.raw || 0}</span> / {attempt.scores?.reading?.total || 0} câu</>
                  : 'Ms. Như đang check và sẽ trả kết quả'}
              </p>
            </div>
          )}

          {showWritingCard && (
            <div className="bg-white dark:bg-[#18181B] p-4 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm flex items-center gap-2">
                    <PenTool className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" /> Writing
                  </span>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => openTeacherGradingModal?.(attempt)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors flex items-center gap-1 shrink-0"
                      title="Chấm hoặc chỉnh sửa điểm Writing"
                    >
                      <Edit className="w-3 h-3" /> Sửa
                    </button>
                  )}
                </div>
                <div>
                  {canShowApprovedScores && attempt.scores?.writing?.overallBand !== null && attempt.scores?.writing?.overallBand !== undefined ? (
                    <span className="text-2xl font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]">
                      {attempt.scores.writing.overallBand}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold whitespace-nowrap">
                      Ms. Như đang check
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed tabular-nums">
                {canShowApprovedScores
                  ? (
                    writingTaskScope === 'task1'
                      ? <>Task 1: <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{attempt.scores?.writing?.task1Band ?? '-'}</span></>
                      : writingTaskScope === 'task2'
                      ? <>Task 2: <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{attempt.scores?.writing?.task2Band ?? '-'}</span></>
                      : <>Task 1: <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{attempt.scores?.writing?.task1Band ?? '-'}</span> | Task 2: <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{attempt.scores?.writing?.task2Band ?? '-'}</span></>
                  )
                  : 'Bài viết đã gửi - Chờ Ms. Như duyệt điểm'}
              </p>
            </div>
          )}

          {showSpeakingCard && (
            <div className="bg-white dark:bg-[#18181B] p-4 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm flex items-center gap-2">
                    <Mic className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" /> Speaking
                  </span>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => openTeacherGradingModal?.(attempt)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors flex items-center gap-1 shrink-0"
                      title="Chỉnh sửa điểm Speaking"
                    >
                      <Edit className="w-3 h-3" /> Sửa
                    </button>
                  )}
                </div>
                <div>
                  {canShowApprovedScores && typeof attempt.scores?.speaking?.band === 'number' ? (
                    <span className="text-2xl font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]">
                      {attempt.scores.speaking.band}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold whitespace-nowrap">
                      Ms. Như đang check
                    </span>
                  )}
                </div>
              </div>
              {canShowApprovedScores ? (
                <div className="grid grid-cols-4 gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-md overflow-hidden text-center text-xs font-mono tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1">
                    <span className="block text-[11px] text-[#475569] dark:text-[#A1A1AA] font-sans">FC</span>
                    <strong>{attempt.scores?.speaking?.criteria?.fc ?? '-'}</strong>
                  </div>
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1">
                    <span className="block text-[11px] text-[#475569] dark:text-[#A1A1AA] font-sans">LR</span>
                    <strong>{attempt.scores?.speaking?.criteria?.lr ?? '-'}</strong>
                  </div>
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1">
                    <span className="block text-[11px] text-[#475569] dark:text-[#A1A1AA] font-sans">GRA</span>
                    <strong>{attempt.scores?.speaking?.criteria?.gra ?? '-'}</strong>
                  </div>
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] py-1">
                    <span className="block text-[11px] text-[#475569] dark:text-[#A1A1AA] font-sans">PR</span>
                    <strong>{attempt.scores?.speaking?.criteria?.pr ?? '-'}</strong>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                  File ghi âm đã lưu - Ms. Như đang check &amp; chấm 4 tiêu chí.
                </p>
              )}
            </div>
          )}
        </div>

        {/* TEST RANKING LEADERBOARD (BXH ĐIỂM SAU KHI HOÀN THÀNH) */}
        {(() => {
          const isDailyLrwTest = Boolean(
            targetTest &&
            targetTestCfg?.testMode === 'single_skill' &&
            ['listening', 'reading', 'writing'].includes(targetTestCfg?.focusSkill || attempt?.focusSkill || '')
          );
          if (isDailyLrwTest) {
            return (
              <DailyTeamScoreboard
                testId={attempt.testId}
                testTitle={targetTest?.title || attempt.testTitle}
                focusSkill={targetTestCfg?.focusSkill || attempt.focusSkill}
                currentUser={currentUser}
                usersDb={usersDb}
                refreshKey={`${attempt.id}:${attempt.teacherGraded}:${attempt.overallBand ?? ''}:${attempt.submittedAtMs || ''}`}
              />
            );
          }
          const isRawDailyReadingTest = isDailyReadingRawOnlyAttempt(attempt);
          const sameTestAttempts = attempts.filter(
            a => a && a.testId === attempt.testId && (isTeacher || isRawDailyReadingTest || Boolean(a.teacherGraded))
          );
          const bestByStudent = new Map();
          sameTestAttempts.forEach(a => {
            const stuKey = a.studentId || a.studentUsername || a.studentName;
            if (!stuKey) return;
            const dur = Number(a.durationSeconds) || 999999;
            if (isRawDailyReadingTest) {
              const dr = getDailyReadingRawStats(a);
              if (dr.total <= 0) return;
              const prev = bestByStudent.get(stuKey);
              const isBetter =
                !prev ||
                dr.pct > prev.pct ||
                (dr.pct === prev.pct && dr.raw > prev.raw) ||
                (dr.pct === prev.pct && dr.raw === prev.raw && dur < prev.durationSeconds);
              if (isBetter) {
                bestByStudent.set(stuKey, {
                  studentId: stuKey,
                  studentName: a.studentName || stuKey,
                  raw: dr.raw,
                  total: dr.total,
                  pct: dr.pct,
                  scoreText: dr.fullLabel,
                  durationSeconds: Number(a.durationSeconds) || 0,
                  submittedAt: a.submittedAt || '',
                  isCurrentUser: stuKey === (attempt.studentId || currentUser?.username)
                });
              }
              return;
            }
            const bandScore =
              typeof a.overallBand === 'number'
                ? a.overallBand
                : typeof a.scores?.reading?.band === 'number'
                ? a.scores.reading.band
                : typeof a.scores?.listening?.band === 'number'
                ? a.scores.listening.band
                : typeof a.scores?.writing?.overallBand === 'number'
                ? a.scores.writing.overallBand
                : typeof a.scores?.speaking?.band === 'number'
                ? a.scores.speaking.band
                : null;
            if (bandScore === null) return;
            const prev = bestByStudent.get(stuKey);
            if (!prev || bandScore > prev.band || (bandScore === prev.band && dur < prev.durationSeconds)) {
              bestByStudent.set(stuKey, {
                studentId: stuKey,
                studentName: a.studentName || stuKey,
                band: bandScore,
                scoreText: `Band ${bandScore}`,
                durationSeconds: Number(a.durationSeconds) || 0,
                submittedAt: a.submittedAt || '',
                isCurrentUser: stuKey === (attempt.studentId || currentUser?.username)
              });
            }
          });
          const rankedList = Array.from(bestByStudent.values()).sort((a, b) =>
            isRawDailyReadingTest
              ? b.pct - a.pct || b.raw - a.raw || (a.durationSeconds || 999999) - (b.durationSeconds || 999999)
              : b.band - a.band || (a.durationSeconds || 999999) - (b.durationSeconds || 999999)
          );
          if (rankedList.length === 0) return null;
          const myRank = rankedList.findIndex(r => r.studentId === (attempt.studentId || currentUser?.username)) + 1;
          return (
            <div className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 mb-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Bảng Xếp Hạng {isRawDailyReadingTest ? 'Số Câu Đúng' : 'Điểm'} Bài Thi Này ({rankedList.length} thí sinh)
                </h2>
                {myRank > 0 && (
                  <span className="px-2.5 py-1 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold tabular-nums">
                    Hạng hiện tại: #{myRank} / {rankedList.length}
                  </span>
                )}
              </div>
              <VerticalPodiumLeaderboard
                accentTheme="teal"
                items={rankedList.slice(0, 10).map(row => ({
                  key: row.studentId,
                  userObj: usersDb?.[row.studentId] || (row.studentId === currentUser?.username ? currentUser : null),
                  name: row.studentName,
                  isMe: row.isCurrentUser,
                  subtitle: row.durationSeconds > 0 ? formatDurationVi(row.durationSeconds) : row.submittedAt,
                  scoreText: row.scoreText
                }))}
              />
            </div>
          );
        })()}

        {/* SPEAKING 4 CRITERIA & TEACHER RE-GRADE PANEL */}
        {showSpeakingCard && !showWritingCard && !canShowApprovedScores && (
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 mb-6">
            <h2 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              Ms. Như đang check bài Speaking của bạn
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-relaxed">
              File ghi âm đã được lưu. Điểm 4 tiêu chí và nhận xét sẽ hiển thị sau khi Ms. Như duyệt bài.
            </p>
          </div>
        )}

        {showSpeakingCard && canShowApprovedScores && (
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 mb-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold uppercase px-2.5 py-0.5 rounded-md">
                    {isTeacher
                      ? (attempt.teacherGraded ? 'Đã duyệt Speaking (GV)' : 'Chấm Nháp Speaking (Chỉ GV thấy)')
                      : 'Ms. Như Đã Duyệt Điểm'}
                  </span>
                  {attempt.teacherOverride?.speaking && (
                    <span className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold px-2.5 py-0.5 rounded-md">
                      GV đã điều chỉnh{isTeacher && attempt.aiOriginalScores?.speaking?.band !== undefined && attempt.aiOriginalScores?.speaking?.band !== null ? ` (AI gốc: ${attempt.aiOriginalScores.speaking.band})` : ''}
                    </span>
                  )}
                </div>
                <h2 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-base">
                  Bảng Điểm Chi Tiết 4 Tiêu Chí IELTS Speaking
                </h2>
              </div>

              {isTeacher && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openTeacherGradingModal?.(attempt)}
                    className="px-3.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-md transition-colors flex items-center gap-1.5"
                  >
                    <Edit className="w-3.5 h-3.5" /> Chỉnh Sửa Điểm Speaking
                  </button>
                  <button
                    type="button"
                    disabled={isGradingAI}
                    onClick={() => handleGradeSpeakingWithAI?.(attempt)}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-55 rounded-md transition-colors flex items-center gap-1.5"
                  >
                    {isGradingAI ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>
                      {isGradingAI
                        ? 'Đang nghe & chấm nháp...'
                        : attempt.teacherGraded
                        ? 'AI Chấm Lại Từ File Ghi Âm'
                        : 'AI Chấm Nháp Từ File Ghi Âm'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
              {[
                { key: 'fc', title: 'Fluency & Coherence', sub: 'Độ trôi chảy & mạch lạc' },
                { key: 'lr', title: 'Lexical Resource', sub: 'Vốn từ vựng & Collocation' },
                { key: 'gra', title: 'Grammatical Range', sub: 'Ngữ pháp & Cấu trúc câu' },
                { key: 'pr', title: 'Pronunciation', sub: 'Phát âm & Ngữ điệu' }
              ].map(item => (
                <div key={item.key} className="bg-white dark:bg-[#18181B] p-3.5 min-w-0">
                  <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">{item.title}</p>
                  <p className="text-2xl font-bold text-[#0369A1] dark:text-[#38BDF8] mt-0.5 tabular-nums">
                    {attempt.scores?.speaking?.criteria?.[item.key] ?? '-'}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">{item.sub}</p>
                </div>
              ))}
            </div>

            {attempt.speakingAiDetails?.audioMissingNote && (
              <div className="p-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
                {attempt.speakingAiDetails.audioMissingNote}
              </div>
            )}

            {attempt.speakingAiDetails?.criteriaEvidence && Object.values(attempt.speakingAiDetails.criteriaEvidence).some(Boolean) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {[
                  { key: 'fc', label: 'Trích dẫn trừ điểm FC' },
                  { key: 'lr', label: 'Trích dẫn trừ điểm LR' },
                  { key: 'gra', label: 'Trích dẫn trừ điểm GRA' },
                  { key: 'pr', label: 'Trích dẫn trừ điểm PR' }
                ]
                  .filter(item => Boolean(attempt.speakingAiDetails.criteriaEvidence?.[item.key]))
                  .map(item => (
                    <div key={item.key} className="p-3 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
                      <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-1">{item.label}</p>
                      <p className="text-[#475569] dark:text-[#A1A1AA] leading-relaxed">{attempt.speakingAiDetails.criteriaEvidence[item.key]}</p>
                    </div>
                  ))}
              </div>
            )}

            {(attempt.speakingAiDetails?.strengths?.length > 0 || attempt.speakingAiDetails?.improvements?.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {attempt.speakingAiDetails?.strengths?.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 space-y-1">
                    <p className="font-bold text-emerald-800 dark:text-emerald-300">Điểm Mạnh Ghi Nhận:</p>
                    <ul className="list-disc pl-4 space-y-1 text-emerald-950 dark:text-emerald-100">
                      {attempt.speakingAiDetails.strengths.map((st, idx) => <li key={idx}>{st}</li>)}
                    </ul>
                  </div>
                )}
                {attempt.speakingAiDetails?.improvements?.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-1">
                    <p className="font-bold text-amber-800 dark:text-amber-300">Gợi Ý Cải Thiện Band:</p>
                    <ul className="list-disc pl-4 space-y-1 text-amber-950 dark:text-amber-100">
                      {attempt.speakingAiDetails.improvements.map((im, idx) => <li key={idx}>{im}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* WRITING EVALUATION CARD (Shown only when Writing was part of this test) */}
        {showWritingCard && (isTeacher ? (
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 mb-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold uppercase px-2.5 py-0.5 rounded-md">
                    AI Examiner (GV)
                  </span>
                  {attempt.teacherOverride?.writing && (
                    <span className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold px-2.5 py-0.5 rounded-md">
                      GV đã điều chỉnh{attempt.aiOriginalScores?.writing?.overallBand !== undefined && attempt.aiOriginalScores?.writing?.overallBand !== null ? ` (AI gốc: ${attempt.aiOriginalScores.writing.overallBand})` : ''}
                    </span>
                  )}
                  <h2 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-base">Công Cụ Chấm &amp; Chỉnh Sửa Điểm (L · R · W)</h2>
                </div>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-xl leading-relaxed">
                  Chấm nháp Writing bằng Gemini AI hoặc sửa trực tiếp điểm L / R / W theo thang IELTS 0.0 – 9.0.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openTeacherGradingModal?.(attempt)}
                  className="px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-md transition-colors flex items-center gap-1.5"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Chỉnh Sửa Điểm L / R / W</span>
                </button>

                <button
                  onClick={() => { setApiTestState({ testing: false, ok: null, message: '', model: '' }); setShowApiKeyModal(true); }}
                  className="px-3 py-2 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] bg-white dark:bg-[#18181B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] rounded-md border border-[#E2E8F0] dark:border-[#27272A] transition-colors flex items-center gap-1.5"
                  title="Cài đặt API Key (Gemini)"
                >
                  <Key className="w-3.5 h-3.5 text-amber-500" />
                  <span>{aiApiKey ? 'API Key (Đã lưu)' : aiConfigured ? 'API Key (Đồng bộ Server)' : 'Cấu hình API Key'}</span>
                </button>

                <button
                  onClick={() => handleGradeWritingWithAI(attempt)}
                  disabled={isGradingAI}
                  className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                    isGradingAI
                      ? 'bg-slate-200 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] cursor-not-allowed'
                      : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                  }`}
                >
                  {isGradingAI ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                      <span>Đang Chấm Điểm...</span>
                    </>
                  ) : (
                    <>
                      <PenTool className="w-3.5 h-3.5" />
                      <span>
                        {attempt.teacherGraded
                          ? 'Chấm Lại Bằng AI'
                          : attempt.aiGraded
                          ? 'AI Chấm Nháp Lại (Chỉ GV thấy)'
                          : 'AI Chấm Nháp & Bắt Lỗi'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* AI Grading Loading Spinner View */}
            {isGradingAI && (
              <div className="mt-5 pt-5 border-t border-[#E2E8F0] dark:border-[#27272A] flex flex-col items-center justify-center py-6 bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                <Loader2 className="w-8 h-8 text-[#0369A1] dark:text-[#38BDF8] animate-spin mb-2.5" />
                <h4 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA]">{aiGradingStep || 'AI Examiner đang tiến hành chấm bài...'}</h4>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1">Đang phân tích ngữ pháp, từ vựng và 4 tiêu chí IELTS...</p>
              </div>
            )}

            {/* Detailed Criteria Breakdown */}
            {writingCriteriaGrid && !isGradingAI && (
              <div className="mt-5 pt-5 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-4">
                {writingCriteriaGrid}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 mb-6">
            {!attempt.teacherGraded ? (
              <div>
                <h2 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  {showSpeakingCard
                    ? 'Ms. Như đang chấm & duyệt bài thi 4 kỹ năng của bạn'
                    : 'Ms. Như đang check bài làm của bạn'}
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                  {showSpeakingCard
                    ? 'Bài viết Writing, file ghi âm Speaking và phần Listening · Reading đã được lưu. Điểm chính thức và bảng sửa lỗi sẽ hiển thị sau khi Ms. Như duyệt bài.'
                    : 'Bài làm đã được gửi tới Ms. Như. Điểm chính thức và nhận xét sẽ hiển thị sau khi Ms. Như duyệt bài.'}
                </p>
              </div>
            ) : writingCriteriaGrid ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm flex items-center gap-2">
                    <PenTool className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Bảng Điểm &amp; Chữa Bài Writing Chi Tiết
                  </h2>
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                    Ms. Như đã duyệt &amp; trả điểm
                  </span>
                </div>
                {writingCriteriaGrid}
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                  Ms. Như đã duyệt phần Writing: Overall Writing Band <strong className="tabular-nums">{attempt.scores.writing.overallBand}</strong>.
                </p>
              </div>
            )}
          </div>
        ))}

        {/* Separate Teacher Override Supplementary Feedback */}
        {(attempt.teacherOverride?.note || attempt.teacherOverrideNote) && canShowApprovedScores && (
          <div className="bg-emerald-50/80 dark:bg-emerald-950/25 rounded-lg p-4 sm:p-5 border border-emerald-300 dark:border-emerald-800/70 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <h2 className="font-bold text-emerald-900 dark:text-emerald-300 text-sm flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Nhận Xét Bổ Sung Của Giáo Viên
              </h2>
              {attempt.teacherOverride?.updatedAt && (
                <span className="text-[11px] font-semibold text-emerald-800/80 dark:text-emerald-300/80">
                  {attempt.teacherOverride.updatedByName ? `${attempt.teacherOverride.updatedByName} · ` : ''}{attempt.teacherOverride.updatedAt}
                </span>
              )}
            </div>
            <p className="text-xs text-emerald-950 dark:text-emerald-100 leading-relaxed whitespace-pre-line font-medium">
              {attempt.teacherOverride?.note || attempt.teacherOverrideNote}
            </p>
          </div>
        )}

        {/* AI / General Feedback */}
        {attempt.teacherFeedback && canShowApprovedScores && (
          <div className="bg-amber-50/70 dark:bg-amber-950/20 rounded-lg p-4 sm:p-5 border border-amber-200 dark:border-amber-800/60 mb-6">
            <h2 className="font-bold text-amber-900 dark:text-amber-300 text-sm mb-1.5 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {attempt.teacherOverride?.note || attempt.teacherOverrideNote
                ? 'Nhận Xét AI / Tổng Hợp Bài Làm'
                : 'Nhận Xét Từ Ms. Như'}
            </h2>
            <p className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed whitespace-pre-line font-medium">
              {attempt.teacherFeedback}
            </p>
          </div>
        )}

        {/* QUESTION-BY-QUESTION REVIEW & CORRECT ANSWERS SECTION */}
        <div className="border-t border-[#E2E8F0] dark:border-[#27272A] pt-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-5">
            <h2 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-base sm:text-lg flex items-center gap-2">
              <Eye className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" /> Xem Lại Bài Làm &amp; Đáp Án Chi Tiết
            </h2>

            {/* Permission status badge */}
            {!isTeacher ? (
              <div className={`px-3 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-2 ${
                isAllowedByTeacher
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
              }`}>
                {isAllowedByTeacher ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Giáo viên đã cho phép xem đáp án đúng</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Đáp án đúng &amp; kết quả từng câu đang khóa</span>
                  </>
                )}
              </div>
            ) : (
              <div className="px-3 py-1.5 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold flex items-center gap-2">
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Chế độ Giáo viên: Hiển thị toàn bộ đáp án đúng</span>
              </div>
            )}
          </div>

          {/* Skill Tabs for Review */}
          <div className="flex flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1.5 mb-5 bg-[#F8FAFC] dark:bg-[#09090B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
            {showListeningCard && (
              <button
                onClick={() => setResultReviewTab('listening')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeReviewTab === 'listening'
                    ? 'bg-white dark:bg-[#18181B] text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A]'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] border border-transparent'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" /> Listening ({targetTest?.listening?.questions?.length || 0} câu)
              </button>
            )}
            {showReadingCard && (
              <button
                onClick={() => setResultReviewTab('reading')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeReviewTab === 'reading'
                    ? 'bg-white dark:bg-[#18181B] text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A]'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] border border-transparent'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> Reading ({targetTest?.reading?.questions?.length || 0} câu)
              </button>
            )}
            {showWritingCard && (
              <button
                onClick={() => setResultReviewTab('writing')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeReviewTab === 'writing'
                    ? 'bg-white dark:bg-[#18181B] text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A]'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] border border-transparent'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" /> Writing &amp; Bài Mẫu
              </button>
            )}
            {showSpeakingCard && (
              <button
                onClick={() => setResultReviewTab('speaking')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeReviewTab === 'speaking'
                    ? 'bg-white dark:bg-[#18181B] text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A]'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] border border-transparent'
                }`}
              >
                <Mic className="w-3.5 h-3.5" /> Speaking &amp; File Ghi Âm ({(attempt.speakingRecordings || []).length} câu)
              </button>
            )}
          </div>

          {/* Listening & Reading Questions Review */}
          <div
            key={`review-tab-${activeReviewTab}`}
            className="apple-tab-enter"
            onAnimationEnd={e => {
              if (e.currentTarget === e.target) {
                e.currentTarget.classList.remove('apple-tab-enter');
              }
            }}
          >
          {(activeReviewTab === 'listening' || activeReviewTab === 'reading') && (
            <div
              className="space-y-4 select-text"
              onMouseUp={e => handleResultTextSelection(e, activeReviewTab)}
              onTouchEnd={e => scheduleTouchSelectionCheck(e, activeReviewTab)}
            >
              {/* Action bar: Guided Retry + quick-translate tip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                  <span>Bôi đen cụm từ tiếng Anh (1-6 từ) để dịch nhanh và lưu 1 chạm vào SRS Vocab.</span>
                </p>
                {canShowCorrectAnswers && activeWrongItems.length > 0 && !isGuidedRetryActiveForTab && (
                  <button
                    type="button"
                    data-testid="start-guided-retry-btn"
                    onClick={() => handleStartGuidedRetry(activeReviewTab)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Làm lại câu sai ({activeWrongItems.length} câu)</span>
                  </button>
                )}
              </div>

              {/* Reading Reference Passage Panel */}
              {activeReviewTab === 'reading' && readingPassages.some(p => Boolean(p.passageText?.trim() || p.imageUrl)) && (
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowReadingPassagePanel(prev => !prev)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                      Bài đọc tham khảo ({readingPassages.length} Passage)
                    </span>
                    {showReadingPassagePanel ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                  </button>
                  {showReadingPassagePanel && (
                    <div className="border-t border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3">
                      {readingPassages.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {readingPassages.map((p, pIdx) => (
                            <button
                              key={p.id || pIdx}
                              type="button"
                              onClick={() => setActiveReadingPassageIdx(pIdx)}
                              className={`px-3 py-1 rounded-md text-xs font-semibold border transition-colors ${
                                activeReadingPassageIdx === pIdx
                                  ? 'bg-[#0369A1] text-white border-[#0369A1]'
                                  : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                              }`}
                            >
                              {p.title || `Passage ${pIdx + 1}`}
                            </button>
                          ))}
                        </div>
                      )}
                      {(() => {
                        const activeP = readingPassages[Math.min(activeReadingPassageIdx, readingPassages.length - 1)] || readingPassages[0];
                        if (!activeP) return null;
                        return (
                          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                            {activeP.imageUrl && (
                              <img
                                src={activeP.imageUrl}
                                alt={activeP.title || 'Reading passage'}
                                className="max-h-72 max-w-full rounded-md border border-[#E2E8F0] dark:border-[#27272A] object-contain bg-white dark:bg-[#09090B]"
                              />
                            )}
                            {activeP.passageText && (
                              <div className="text-sm leading-relaxed text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line max-w-[68ch]">
                                {activeP.passageText}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* Listening Audio & Transcript Panel */}
              {activeReviewTab === 'listening' && listeningTracks.some((tr, idx) => Boolean(resolveListeningTrackAudio(targetTest?.listening, idx)?.audioUrl || tr.transcript?.trim())) && (
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowListeningRefPanel(prev => !prev)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <Headphones className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                      Audio &amp; Transcript tham khảo ({listeningTracks.length} phần)
                    </span>
                    {showListeningRefPanel ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                  </button>
                  {showListeningRefPanel && (
                    <div className="border-t border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3">
                      {listeningTracks.map((tr, tIdx) => {
                        const resolved = resolveListeningTrackAudio(targetTest?.listening, tIdx);
                        if (!resolved?.audioUrl && !tr.transcript?.trim()) return null;
                        return (
                          <div key={tr.id || tIdx} className="space-y-2 pb-3 border-b last:border-b-0 last:pb-0 border-[#E2E8F0] dark:border-[#27272A]">
                            <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                              {tr.title || `Part ${tIdx + 1}`}
                            </p>
                            {resolved?.audioUrl && (
                              <audio controls preload="none" src={resolved.audioUrl} className="w-full h-9" />
                            )}
                          </div>
                        );
                      })}
                      {listeningTracks.some(tr => Boolean(tr.transcript?.trim())) && (
                        <div className="space-y-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setShowListeningTranscript(prev => !prev)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                          >
                            {showListeningTranscript ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{showListeningTranscript ? 'Ẩn Transcript' : 'Hiện Transcript (bôi đen để dịch & lưu SRS)'}</span>
                          </button>
                          {showListeningTranscript && (
                            <div className="space-y-3 max-h-[320px] overflow-y-auto p-3 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                              {listeningTracks.map((tr, tIdx) => (
                                tr.transcript?.trim() ? (
                                  <div key={tr.id || tIdx} className="space-y-1">
                                    <p className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                                      {tr.title || `Part ${tIdx + 1}`}
                                    </p>
                                    <p className="text-xs leading-relaxed text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line">
                                      {tr.transcript}
                                    </p>
                                  </div>
                                ) : null
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Guided Retry Workspace (strictly local, NEVER overwrites attempt) */}
              {isGuidedRetryActiveForTab ? (
                <div data-testid="guided-retry-workspace" className="space-y-3">
                  <div className="rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                        Chế độ Làm lại câu sai ({activeWrongItems.length} câu)
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                        Chỉ luyện lại tại chỗ để tự sửa lỗi - không ghi đè điểm thật và thống kê của giáo viên.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExitGuidedRetry}
                      className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] shrink-0"
                    >
                      Thoát về bảng kết quả gốc
                    </button>
                  </div>

                  {guidedRetry.checked && guidedRetry.result && (
                    <div
                      data-testid="guided-retry-summary"
                      className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        guidedRetry.result.fixedCount === guidedRetry.result.totalWrongCount
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                          : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/60'
                      }`}
                    >
                      <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                        Đã khắc phục {guidedRetry.result.fixedCount}/{guidedRetry.result.totalWrongCount} câu sai
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartGuidedRetry(activeReviewTab)}
                          className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                        >
                          Làm lại lần nữa
                        </button>
                        <button
                          type="button"
                          onClick={handleExitGuidedRetry}
                          className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold"
                        >
                          Thoát về bảng kết quả gốc
                        </button>
                      </div>
                    </div>
                  )}

                  {activeWrongItems.map(item => {
                    const q = item.question;
                    const qOptions = Array.isArray(q.options) ? q.options.filter(opt => String(opt ?? '').trim()) : [];
                    const isMulti = q.type === 'mcq' && item.maxPoints > 1;
                    const retryVal = guidedRetry.answers[q.id] ?? (isMulti ? [] : '');
                    const graded = guidedRetry.checked ? guidedRetry.result?.perQuestion?.[q.id] : null;
                    const correctAns = getQuestionCorrectAnswers(q).join(', ');
                    const origText = Array.isArray(item.originalUserAns)
                      ? item.originalUserAns.join(', ')
                      : String(item.originalUserAns ?? '').trim();
                    const retryText = Array.isArray(retryVal) ? retryVal.join(', ') : String(retryVal ?? '').trim();

                    return (
                      <div
                        key={q.id}
                        className={`p-4 rounded-lg border min-w-0 space-y-3 ${
                          !guidedRetry.checked
                            ? 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A]'
                            : graded?.isCorrect
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-800/60'
                            : graded?.isPartial
                            ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200 dark:border-amber-800/60'
                            : 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200 dark:border-rose-800/60'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm break-words min-w-0">
                            {item.dispLabel}: {formatInlineBlankPlaceholders(stripLeadingQuestionNumber(q.question) || q.question)}
                          </span>
                          {graded && (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold w-fit shrink-0 ${
                              graded.isCorrect
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                                : graded.isPartial
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
                            }`}>
                              {graded.isCorrect ? (
                                <>
                                  <CheckCircle className="w-3.5 h-3.5" /> Đã sửa đúng
                                </>
                              ) : graded.isPartial ? (
                                <>{graded.retryEarned}/{graded.maxPoints} điểm</>
                              ) : (
                                <>
                                  <XCircle className="w-3.5 h-3.5" /> Chưa chính xác
                                </>
                              )}
                            </span>
                          )}
                        </div>

                        {!guidedRetry.checked ? (
                          qOptions.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {qOptions.map((opt, oIdx) => {
                                const selected = isMulti
                                  ? Array.isArray(retryVal) && retryVal.includes(opt)
                                  : retryVal === opt;
                                return (
                                  <button
                                    key={`${q.id}_opt_${oIdx}`}
                                    type="button"
                                    onClick={() => (isMulti
                                      ? handleToggleRetryMultiOption(q.id, opt)
                                      : handleRetryAnswerChange(q.id, opt))}
                                    className={`text-left px-3 py-2 rounded-md border text-xs font-semibold transition-colors ${
                                      selected
                                        ? 'bg-sky-50 dark:bg-sky-950/50 border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8]'
                                        : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1]'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={typeof retryVal === 'string' ? retryVal : ''}
                              onChange={e => handleRetryAnswerChange(q.id, e.target.value)}
                              placeholder="Nhập đáp án mới..."
                              className="w-full sm:max-w-md px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]"
                            />
                          )
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                            <div className="bg-white dark:bg-[#18181B] p-3 rounded-md border border-[#E2E8F0] dark:border-[#27272A] break-words">
                              <span className="font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block mb-1">
                                Đáp án làm lại:
                              </span>
                              <span className={`font-bold ${graded?.isCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                                {retryText || '(Bỏ trống)'}
                              </span>
                            </div>
                            <div className="bg-white dark:bg-[#18181B] p-3 rounded-md border border-[#E2E8F0] dark:border-[#27272A] break-words">
                              <span className="font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block mb-1">
                                Đáp án gốc ban đầu:
                              </span>
                              <span className="font-bold text-[#475569] dark:text-[#A1A1AA]">
                                {origText || '(Bỏ trống)'}
                              </span>
                            </div>
                            <div className="bg-emerald-50/75 dark:bg-emerald-950/30 p-3 rounded-md border border-emerald-200 dark:border-emerald-800/60 break-words">
                              <span className="font-semibold uppercase text-emerald-700 dark:text-emerald-300 block mb-1">
                                Đáp án đúng chuẩn:
                              </span>
                              <span className="font-bold text-emerald-900 dark:text-emerald-200">
                                {correctAns}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!guidedRetry.checked && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleExitGuidedRetry}
                        className="px-4 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                      >
                        Thoát về bảng kết quả gốc
                      </button>
                      <button
                        type="button"
                        data-testid="check-guided-retry-btn"
                        onClick={handleCheckGuidedRetry}
                        className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold"
                      >
                        Kiểm tra kết quả làm lại
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
              {dedupeCrossScopeGhostQuestions(
                (activeReviewTab === 'listening' ? targetTest?.listening?.questions : targetTest?.reading?.questions) || [],
                activeReviewTab === 'listening' ? 'trackIdx' : 'passageIdx'
              ).map((q, idx) => {
                const rawUserAns =
                  attempt.answers?.[q.id] ??
                  (Array.isArray(q.linkedQuestionIds)
                    ? q.linkedQuestionIds.map(lid => attempt.answers?.[lid]).find(v => (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim().length > 0))
                    : '') ??
                  '';
                const userAns = Array.isArray(rawUserAns)
                  ? rawUserAns.join(', ')
                  : String(rawUserAns).trim();
                const correctAns = getQuestionCorrectAnswers(q).join(', ');
                const earnedPoints = getObjectiveAnswerScore(q, rawUserAns, attempt.answers);
                const maxPoints = getObjectiveAnswerMaxScore(q);
                const isCorrect = earnedPoints === maxPoints;
                const isPartiallyCorrect = earnedPoints > 0 && earnedPoints < maxPoints;
                const dispStart = getQuestionDisplayNumber(q, idx + 1);
                const dispEnd = Number(q.questionEndNumber) > dispStart ? Number(q.questionEndNumber) : dispStart;
                const dispLabel = dispEnd > dispStart ? `Câu ${dispStart}–${dispEnd}` : `Câu ${dispStart}`;

                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-lg border transition-colors min-w-0 ${
                      !canShowCorrectAnswers
                        ? 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A]'
                        : isCorrect
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-800/60'
                        : isPartiallyCorrect
                        ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200 dark:border-amber-800/60'
                        : 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200 dark:border-rose-800/60'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm break-words min-w-0">
                        {dispLabel}: {formatInlineBlankPlaceholders(stripLeadingQuestionNumber(q.question) || q.question)}
                      </span>
                      {canShowCorrectAnswers ? (
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold w-fit shrink-0 ${
                          isCorrect
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                            : isPartiallyCorrect
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
                        }`}>
                          {isCorrect ? (
                            <>
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Chính xác
                            </>
                          ) : isPartiallyCorrect ? (
                            <>
                              {earnedPoints}/{maxPoints} điểm
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" /> Chưa chính xác
                            </>
                          )}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold w-fit shrink-0 bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]">
                          <EyeOff className="w-3.5 h-3.5" /> Đã ghi nhận câu trả lời
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                      {/* Student's Answer */}
                      <div className="bg-white dark:bg-[#18181B] p-3 rounded-md border border-[#E2E8F0] dark:border-[#27272A] min-w-0 break-words">
                        <span className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block mb-1">
                          Câu trả lời của thí sinh:
                        </span>
                        <span className={`font-bold ${
                          !canShowCorrectAnswers
                            ? 'text-[#0F172A] dark:text-[#FAFAFA]'
                            : isCorrect
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : isPartiallyCorrect
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }`}>
                          {userAns || '(Bỏ trống - Không trả lời)'}
                        </span>
                      </div>

                      {/* Correct Answer (Gated by Teacher Permission) */}
                      {canShowCorrectAnswers ? (
                        <div className="bg-emerald-50/75 dark:bg-emerald-950/30 p-3 rounded-md border border-emerald-200 dark:border-emerald-800/60 min-w-0 break-words">
                          <span className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-300 flex items-center gap-1 mb-1">
                            <Unlock className="w-3 h-3" /> Đáp án đúng chuẩn:
                          </span>
                          <span className="font-bold text-emerald-900 dark:text-emerald-200">
                            {correctAns}
                          </span>
                        </div>
                      ) : (
                        <div className="bg-white dark:bg-[#18181B] p-3 rounded-md border border-[#E2E8F0] dark:border-[#27272A] flex items-center gap-2 text-[#475569] dark:text-[#A1A1AA]">
                          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span className="font-medium italic">
                            Giáo viên chưa bật hiển thị đáp án &amp; kết quả đúng/sai
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
                </div>
              )}

              {/* Sticky Quick-Translate & 1-Click SRS Bar */}
              {translateSelection && (
                <div
                  data-quick-translate-bar="true"
                  className="sticky bottom-3 z-30 rounded-lg bg-white dark:bg-[#18181B] border border-[#0369A1] dark:border-[#38BDF8] shadow-lg p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] break-words">
                        &ldquo;{translateSelection.phrase}&rdquo;
                        {translateResult?.ipa && (
                          <span className="ml-2 font-mono font-normal text-[#475569] dark:text-[#A1A1AA]">
                            {translateResult.ipa}
                          </span>
                        )}
                        {translateResult?.fromCache && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] text-xs font-semibold">
                            Cache phiên
                          </span>
                        )}
                      </p>
                      {translateResult?.meaningVi && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          {translateResult.meaningVi}
                        </p>
                      )}
                      {translateSelection.contextSentence && (
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] line-clamp-2">
                          Ngữ cảnh: {translateSelection.contextSentence}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!translateResult ? (
                        <button
                          type="button"
                          disabled={translatingPhrase}
                          onClick={handleRunQuickTranslate}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold disabled:opacity-60"
                        >
                          {translatingPhrase ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
                          <span>{translatingPhrase ? 'Đang dịch...' : 'Dịch nhanh'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={savingSrs || isSelectedPhraseSaved}
                          onClick={handleSaveSelectedToSrs}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                            isSelectedPhraseSaved
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 cursor-default'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60'
                          }`}
                        >
                          {savingSrs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bookmark className="w-3.5 h-3.5" />}
                          <span>{isSelectedPhraseSaved ? 'Đã có trong SRS' : 'Lưu vào SRS'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setTranslateSelection(null);
                          setTranslateResult(null);
                          setTranslateError('');
                        }}
                        aria-label="Đóng thanh dịch nhanh"
                        className="p-1.5 rounded-md text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {translateError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{translateError}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Writing Review & Model Answers */}
          {activeReviewTab === 'writing' && (
            <div className="space-y-5">
              {/* Task 1 */}
              {writingTaskScope !== 'task2' && (
              <div className="bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg p-4 sm:p-5 border border-[#E2E8F0] dark:border-[#27272A] space-y-3.5">
                <div>
                  <span className="text-xs font-bold uppercase text-[#0369A1] dark:text-[#38BDF8]">Writing Task 1</span>
                  <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA] font-semibold mt-1 leading-relaxed break-words">{targetTest?.writing?.task1?.prompt}</p>
                  {targetTest?.writing?.task1?.imageUrl && (
                    <img
                      src={targetTest.writing.task1.imageUrl}
                      alt="Task 1 Chart"
                      className="mt-3 max-h-48 max-w-full rounded-md border border-[#E2E8F0] dark:border-[#27272A] object-contain bg-white dark:bg-[#18181B] p-2"
                    />
                  )}
                </div>

                <div className="bg-white dark:bg-[#18181B] p-4 rounded-md border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                  <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase">
                    Bài làm của thí sinh ({getWordCount(attempt.answers?.w1)} từ):
                  </p>
                  {(() => {
                    const essay = attempt.answers?.w1;
                    if (!essay) {
                      return <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA]">(Chưa nộp bài viết Task 1)</p>;
                    }
                    const anns = canShowApprovedScores && Array.isArray(attempt.inlineAnnotations)
                      ? attempt.inlineAnnotations.filter(a => a.task === 'w1')
                      : [];
                    if (anns.length === 0) {
                      return <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed break-words">{essay}</p>;
                    }
                    const segments = buildEssayInlineDiffSegments(essay, anns, 'w1');
                    const activeAnnW1 = expandedInlineAnnId ? anns.find(a => a.id === expandedInlineAnnId) : null;
                    return (
                      <>
                        <div className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed break-words">
                          {segments.map((seg, idx) =>
                            seg.type === 'text' ? (
                              <span key={idx}>{seg.text}</span>
                            ) : (
                              <span
                                key={seg.annotation.id || idx}
                                onClick={() =>
                                  seg.annotation.id &&
                                  setExpandedInlineAnnId(prev => (prev === seg.annotation.id ? '' : seg.annotation.id))
                                }
                                className={`inline mx-0.5 px-1.5 py-0.5 rounded border cursor-pointer transition-colors print:border-rose-400 ${
                                  expandedInlineAnnId === seg.annotation.id
                                    ? 'bg-rose-100 dark:bg-rose-900/60 border-rose-400 dark:border-rose-500'
                                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 hover:border-rose-400'
                                }`}
                                title={[seg.annotation.correction ? `Sửa: ${seg.annotation.correction}` : '', seg.annotation.note || ''].filter(Boolean).join(' — ')}
                              >
                                <span className={`text-[10px] font-bold px-1 rounded mr-1 border ${getAnnotationCategoryBadgeClass(seg.annotation.category)}`}>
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
                              </span>
                            )
                          )}
                        </div>
                        {activeAnnW1 && (
                          <div className="p-2.5 rounded-md bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getAnnotationCategoryBadgeClass(activeAnnW1.category)}`}>
                                {activeAnnW1.category}
                              </span>
                              <span className="line-through text-rose-600 dark:text-rose-400 font-semibold">{activeAnnW1.quote}</span>
                              {activeAnnW1.correction && (
                                <span className="font-bold text-emerald-700 dark:text-emerald-300">→ {activeAnnW1.correction}</span>
                              )}
                              {activeAnnW1.note && <span className="text-[#334155] dark:text-[#D4D4D8]">— {activeAnnW1.note}</span>}
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedInlineAnnId('')}
                              className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                            >
                              Đóng
                            </button>
                          </div>
                        )}
                        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-1 print:break-inside-avoid">
                          {anns.map((ann, idx) => (
                            <div key={ann.id || idx} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className={`px-1.5 py-0.5 rounded font-bold border ${getAnnotationCategoryBadgeClass(ann.category)}`}>
                                {ann.category}
                              </span>
                              <span className="line-through text-rose-600 dark:text-rose-400">{ann.quote}</span>
                              {ann.correction && <span className="font-semibold text-emerald-700 dark:text-emerald-300">→ {ann.correction}</span>}
                              {ann.note && <span className="text-[#475569] dark:text-[#A1A1AA]">— {ann.note}</span>}
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {canShowApprovedScores && canShowCorrectAnswers ? (
                  targetTest?.writing?.task1?.modelAnswer ? (
                    <div className="bg-emerald-50/70 dark:bg-emerald-950/25 p-4 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase mb-1.5 flex items-center gap-1.5">
                        <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Bài mẫu tham khảo (Model Answer Task 1):
                      </p>
                      <p className="text-xs text-emerald-950 dark:text-emerald-100 whitespace-pre-line leading-relaxed">
                        {targetTest.writing.task1.modelAnswer}
                      </p>
                    </div>
                  ) : null
                ) : (
                  <div className="bg-white dark:bg-[#18181B] p-3.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] flex items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA]">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-medium italic">
                      {!canShowApprovedScores
                        ? 'Bài mẫu tham khảo & phân tích lỗi Task 1 sẽ hiển thị sau khi Ms. Như duyệt bài.'
                        : 'Bài mẫu tham khảo Task 1 đang được khóa bởi Giáo viên.'}
                    </span>
                  </div>
                )}
              </div>
              )}

              {/* Task 2 */}
              {writingTaskScope !== 'task1' && (
              <div className="bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg p-4 sm:p-5 border border-[#E2E8F0] dark:border-[#27272A] space-y-3.5">
                <div>
                  <span className="text-xs font-bold uppercase text-[#0369A1] dark:text-[#38BDF8]">Writing Task 2</span>
                  <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA] font-semibold mt-1 leading-relaxed break-words">{targetTest?.writing?.task2?.prompt}</p>
                </div>

                <div className="bg-white dark:bg-[#18181B] p-4 rounded-md border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                  <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase">
                    Bài làm của thí sinh ({getWordCount(attempt.answers?.w2)} từ):
                  </p>
                  {(() => {
                    const essay = attempt.answers?.w2;
                    if (!essay) {
                      return <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA]">(Chưa nộp bài viết Task 2)</p>;
                    }
                    const anns = canShowApprovedScores && Array.isArray(attempt.inlineAnnotations)
                      ? attempt.inlineAnnotations.filter(a => a.task === 'w2')
                      : [];
                    if (anns.length === 0) {
                      return <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed break-words">{essay}</p>;
                    }
                    const segments = buildEssayInlineDiffSegments(essay, anns, 'w2');
                    const activeAnnW2 = expandedInlineAnnId ? anns.find(a => a.id === expandedInlineAnnId) : null;
                    return (
                      <>
                        <div className="text-xs text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-line leading-relaxed break-words">
                          {segments.map((seg, idx) =>
                            seg.type === 'text' ? (
                              <span key={idx}>{seg.text}</span>
                            ) : (
                              <span
                                key={seg.annotation.id || idx}
                                onClick={() =>
                                  seg.annotation.id &&
                                  setExpandedInlineAnnId(prev => (prev === seg.annotation.id ? '' : seg.annotation.id))
                                }
                                className={`inline mx-0.5 px-1.5 py-0.5 rounded border cursor-pointer transition-colors print:border-rose-400 ${
                                  expandedInlineAnnId === seg.annotation.id
                                    ? 'bg-rose-100 dark:bg-rose-900/60 border-rose-400 dark:border-rose-500'
                                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 hover:border-rose-400'
                                }`}
                                title={[seg.annotation.correction ? `Sửa: ${seg.annotation.correction}` : '', seg.annotation.note || ''].filter(Boolean).join(' — ')}
                              >
                                <span className={`text-[10px] font-bold px-1 rounded mr-1 border ${getAnnotationCategoryBadgeClass(seg.annotation.category)}`}>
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
                              </span>
                            )
                          )}
                        </div>
                        {activeAnnW2 && (
                          <div className="p-2.5 rounded-md bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getAnnotationCategoryBadgeClass(activeAnnW2.category)}`}>
                                {activeAnnW2.category}
                              </span>
                              <span className="line-through text-rose-600 dark:text-rose-400 font-semibold">{activeAnnW2.quote}</span>
                              {activeAnnW2.correction && (
                                <span className="font-bold text-emerald-700 dark:text-emerald-300">→ {activeAnnW2.correction}</span>
                              )}
                              {activeAnnW2.note && <span className="text-[#334155] dark:text-[#D4D4D8]">— {activeAnnW2.note}</span>}
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedInlineAnnId('')}
                              className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                            >
                              Đóng
                            </button>
                          </div>
                        )}
                        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-1 print:break-inside-avoid">
                          {anns.map((ann, idx) => (
                            <div key={ann.id || idx} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className={`px-1.5 py-0.5 rounded font-bold border ${getAnnotationCategoryBadgeClass(ann.category)}`}>
                                {ann.category}
                              </span>
                              <span className="line-through text-rose-600 dark:text-rose-400">{ann.quote}</span>
                              {ann.correction && <span className="font-semibold text-emerald-700 dark:text-emerald-300">→ {ann.correction}</span>}
                              {ann.note && <span className="text-[#475569] dark:text-[#A1A1AA]">— {ann.note}</span>}
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {canShowApprovedScores && canShowCorrectAnswers ? (
                  targetTest?.writing?.task2?.modelAnswer ? (
                    <div className="bg-emerald-50/70 dark:bg-emerald-950/25 p-4 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase mb-1.5 flex items-center gap-1.5">
                        <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Bài mẫu tham khảo (Model Answer Task 2):
                      </p>
                      <p className="text-xs text-emerald-950 dark:text-emerald-100 whitespace-pre-line leading-relaxed">
                        {targetTest.writing.task2.modelAnswer}
                      </p>
                    </div>
                  ) : null
                ) : (
                  <div className="bg-white dark:bg-[#18181B] p-3.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] flex items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA]">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-medium italic">
                      {!canShowApprovedScores
                        ? 'Bài mẫu tham khảo & phân tích lỗi Task 2 sẽ hiển thị sau khi Ms. Như duyệt bài.'
                        : 'Bài mẫu tham khảo Task 2 đang được khóa bởi Giáo viên.'}
                    </span>
                  </div>
                )}
              </div>
              )}
            </div>
          )}

          {/* Speaking Recordings, Transcript & 2-Column AI Speaking Result View */}
          {activeReviewTab === 'speaking' && (
            <div className="space-y-4">
              {(attempt.speakingRecordings || []).length === 0 && !attempt.aiSpeakingDetail ? (
                <div className="p-8 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                  Không có bản ghi âm nào được lưu cho lượt thi này.
                </div>
              ) : (
                <Suspense fallback={<div className="p-6 text-center text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải phân tích Speaking...</div>}>
                <SpeakingAiResultView
                  attempt={attempt}
                  aiSpeakingDetail={attempt.aiSpeakingDetail || null}
                  canShowApprovedScores={canShowApprovedScores}
                />
                </Suspense>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
