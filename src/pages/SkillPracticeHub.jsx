import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Edit,
  Edit3,
  EyeOff,
  FileAudio,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Globe,
  HardDrive,
  Hash,
  Headphones,
  History,
  KeyRound,
  Layers,
  Lock,
  Mic,
  PenTool,
  Play,
  Plus,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  Trophy,
  Wand2,
  X
} from 'lucide-react';
import { BRAND_INFO } from '../constants/brandInfo';
import {
  DAILY_LISTENING_SUBCATEGORIES,
  DAILY_READING_SUBCATEGORIES,
  DAILY_WRITING_T1_SUBCATEGORIES,
  DAILY_WRITING_T2_TOPICS,
  DAILY_WRITING_T2_QUESTION_TYPES,
  canUserAccessTest,
  evaluateSpeakingDailyCompliance,
  evaluateTestSchedule,
  formatDurationVi,
  formatViDateTime,
  getAssignedClassNames,
  getDailySubCategoryLabel,
  getEffectiveTestHashtags,
  getListeningTracks,
  getReadingPassages,
  getSpeakingQuestionItems,
  getTask2QuestionType,
  getTask2Topic,
  getVietnamTodayDateKey,
  isKnownTask2QuestionType,
  isKnownTask2Topic,
  normalizeExamConfig,
  normalizeSpeakingSection
} from '../constants/seedData';
import {
  getDailyReadingRawStats,
  getQuestionTypeMeta,
  isDailyReadingRawOnlyAttempt
} from '../utils/examHelpers';
import { countExamQuestionSlots } from '../utils/examUiHelpers';
import { getDailyFolderName } from '../utils/dailyFolderProgress';
import { verifySpeakingRoomPassword } from '../utils/speakingApi';
import {
  formatRemainingSubscriptionText,
  formatVndCurrency,
  hasActiveAieoVip,
  normalizePaymentConfig
} from '../constants/profileCustomization';
import SpeakingHeatmapCard from '../components/speaking/SpeakingHeatmapCard';
import SpeakingForecastZone from '../components/speaking/SpeakingForecastZone';
import AssignFolderModal from '../components/modals/AssignFolderModal';
import DailyWritingBulkModal from '../components/teacher/DailyWritingBulkModal';
import { detectTestImportIssue } from '../utils/dailyWritingBulkAi';
import { formatClassDisplayName } from '../utils/teacherAnalytics';
import AppleSegmentedControl from '../components/common/AppleSegmentedControl';
import ListPaginationBar, { paginateItems } from '../components/common/ListPaginationBar';
import VerticalPodiumLeaderboard from '../components/common/VerticalPodiumLeaderboard';
import WritingTask2FilterBar from '../components/common/WritingTask2FilterBar';

export default function SkillPracticeHub({
  activeTab = 'speaking',
  aiApiKey = '',
  aiConfigured = false,
  attempts = [],
  classesDb = {},
  currentUser,
  dailyFolderLabels = {},
  dailyCustomFolders = [],
  focusedTestId = null,
  onAssignFolderClasses = null,
  onBulkUpdateTestHashtags = null,
  onBackToTeacherDashboard = null,
  onBulkCreateTests = null,
  onChangeTab,
  onClearFocusedTest,
  onDeleteDailyFolder = null,
  onDeleteTest = null,
  onMoveTestsToDailyFolder = null,
  onNotifyMissingDaily,
  onOpenCheckoutModal = null,
  onOpenFullExamCatalog,
  onOpenResult,
  onOpenSkillBuilder,
  onRenameDailyFolder = null,
  onSaveSpeakingForecast = null,
  onSpeakingRoomUnlocked,
  onStartSingleSkillExam,
  onStartSpeakingExam,
  onStartSpeakingPracticeTest = null,
  onUpsertDailyFolder = null,
  paymentConfig = null,
  serverClockOffsetMs = 0,
  setApiTestState = null,
  setShowApiKeyModal = null,
  showToast,
  speakingForecast = null,
  examUnlockTokens = {},
  speakingUnlockTokens = {},
  tests = [],
  usersDb = {}
}) {
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [singleHubSkill, setSingleHubSkill] = useState('all'); // 'all' | 'reading' | 'listening' | 'writing'
  const [subCatFilterState, setSubCatFilterState] = useState({ tab: activeTab, sub: 'all' });
  const activeSubCatFilter = subCatFilterState.tab === activeTab ? subCatFilterState.sub : 'all';
  const setActiveSubCatFilter = (nextSub) => setSubCatFilterState({ tab: activeTab, sub: nextSub || 'all' });
  const [dailyFolderFilterState, setDailyFolderFilterState] = useState({ tab: activeTab, sub: activeSubCatFilter, folder: 'all' });
  const activeDailyFolderFilter =
    dailyFolderFilterState.tab === activeTab && dailyFolderFilterState.sub === activeSubCatFilter
      ? dailyFolderFilterState.folder
      : 'all';
  const setActiveDailyFolderFilter = nextFolder =>
    setDailyFolderFilterState({ tab: activeTab, sub: activeSubCatFilter, folder: nextFolder || 'all' });
  const [writingTask2Filter, setWritingTask2Filter] = useState({ topic: 'all', questionType: 'all' });
  const hashtagScopeKey = `${activeTab}:${singleHubSkill}:${activeSubCatFilter}:${['reading', 'listening'].includes(activeTab) ? activeDailyFolderFilter : ''}:${activeTab === 'writing_task2' ? `${writingTask2Filter.topic}:${writingTask2Filter.questionType}` : ''}`;
  const [hashtagFilterState, setHashtagFilterState] = useState({ scopeKey: hashtagScopeKey, tag: 'all' });
  const selectedSpeakingHashtag = hashtagFilterState.scopeKey === hashtagScopeKey ? hashtagFilterState.tag : 'all';
  const setSelectedSpeakingHashtag = (nextOrUpdater) => {
    setHashtagFilterState(prev => {
      const currentTag = prev.scopeKey === hashtagScopeKey ? prev.tag : 'all';
      const nextTag = typeof nextOrUpdater === 'function' ? nextOrUpdater(currentTag) : nextOrUpdater;
      return { scopeKey: hashtagScopeKey, tag: nextTag || 'all' };
    });
  };
  const [passwordPromptTarget, setPasswordPromptTarget] = useState(null);
  const [bulkFolderAssignTarget, setBulkFolderAssignTarget] = useState(null);
  const [bulkWritingModalState, setBulkWritingModalState] = useState({
    open: false,
    mode: 'task2',
    task1SubCategory: 'w1_dynamic',
    readingSubCategory: 'shw_1',
    listeningSubCategory: 'listening_shw',
    customFolderId: '',
    showHistory: false
  });
  const [skillSearchQuery, setSkillSearchQuery] = useState('');
  const [showSkillSearch, setShowSkillSearch] = useState(false);
  const skillSearchInputRef = useRef(null);
  const [completionFilterState, setCompletionFilterState] = useState({ tab: activeTab, status: 'all' });
  const activeCompletionFilter = completionFilterState.tab === activeTab ? completionFilterState.status : 'all';
  const setActiveCompletionFilter = (nextStatus) =>
    setCompletionFilterState({ tab: activeTab, status: nextStatus || 'all' });
  const [onlyImportWarnings, setOnlyImportWarnings] = useState(false);
  const [showBulkHashtagBar, setShowBulkHashtagBar] = useState(false);
  const isSearchPanelOpen =
    showSkillSearch ||
    Boolean(skillSearchQuery.trim()) ||
    activeCompletionFilter !== 'all' ||
    selectedSpeakingHashtag !== 'all' ||
    showBulkHashtagBar;
  const handleToggleSkillSearch = () => {
    if (isSearchPanelOpen) {
      setSkillSearchQuery('');
      setActiveCompletionFilter('all');
      setSelectedSpeakingHashtag('all');
      setShowBulkHashtagBar(false);
      setShowSkillSearch(false);
    } else {
      setShowSkillSearch(true);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          skillSearchInputRef.current?.focus();
        });
      }
    }
  };
  const [bulkHashtagInput, setBulkHashtagInput] = useState('');
  const [bulkHashtagBusy, setBulkHashtagBusy] = useState(false);
  const [editingSubFolderId, setEditingSubFolderId] = useState(null);
  const [editingSubFolderLabel, setEditingSubFolderLabel] = useState('');
  const [editingChildFolderKey, setEditingChildFolderKey] = useState(null);
  const [editingChildFolderName, setEditingChildFolderName] = useState('');
  const [customFolderNavState, setCustomFolderNavState] = useState({ tab: activeTab, folderId: '' });
  const activeCustomFolderId = customFolderNavState.tab === activeTab ? customFolderNavState.folderId : '';
  const setActiveCustomFolderId = nextId => setCustomFolderNavState({ tab: activeTab, folderId: nextId || '' });
  const [creatingFolderTarget, setCreatingFolderTarget] = useState(null);
  const [newFolderNameInput, setNewFolderNameInput] = useState('');
  const [savingFolderAction, setSavingFolderAction] = useState(false);
  const [moveTestTarget, setMoveTestTarget] = useState(null);
  const [movingTestBusy, setMovingTestBusy] = useState(false);
  const [movingFolderTarget, setMovingFolderTarget] = useState(null);
  const [movingFolderBusy, setMovingFolderBusy] = useState(false);
  const [skillListPageState, setSkillListPageState] = useState({ scopeKey: '', page: 1 });
  const resolveSubCatLabel = (subId, fallback = '') => {
    const custom = String(dailyFolderLabels?.[subId] || '').trim();
    if (custom) return custom;
    return getDailySubCategoryLabel(subId) || fallback || subId;
  };
  const [roomPassInput, setRoomPassInput] = useState('');
  const [roomPassError, setRoomPassError] = useState('');
  const [verifyingRoomPass, setVerifyingRoomPass] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const isTeacher = currentUser?.role === 'teacher';
  const payCfg = normalizePaymentConfig(paymentConfig || {});
  const serverNowMs = nowMs + serverClockOffsetMs;
  const studentHasVip = hasActiveAieoVip(currentUser, serverNowMs);
  const activeAccessExpiryText = formatRemainingSubscriptionText(currentUser?.aieoVipExpiresAt, serverNowMs);

  const openSkillPassCheckout = (type = 'aieo_vip') => {
    if (onOpenCheckoutModal) {
      onOpenCheckoutModal({
        itemType: type,
        itemId: '',
        itemLabel: 'Gói IELTS VIP (1 Tháng Full Quyền)',
        itemPrice: payCfg.aieoVipPrice
      });
    } else {
      showToast?.('Mở Trang Cá Nhân để kích hoạt Gói IELTS VIP.', 'info');
    }
  };

  const guardSingleSkillStart = (testId) => {
    onStartSingleSkillExam?.(testId);
  };
  const todayKey = getVietnamTodayDateKey(serverNowMs);

  const singleSkillTests = tests.filter(t => {
    const cfg = normalizeExamConfig(t);
    if (cfg.testMode !== 'single_skill') return false;
    return canUserAccessTest(t, classesDb, currentUser);
  });

  const speakingTests = singleSkillTests.filter(t => t.focusSkill === 'speaking');
  const dailySpeakingTests = speakingTests.filter(
    t => !normalizeSpeakingSection(t.speaking).isForecast && normalizeSpeakingSection(t.speaking).speakingTrack !== 'exam_room'
  );
  const listeningTests = singleSkillTests.filter(t => t.focusSkill === 'listening');
  const readingTests = singleSkillTests.filter(t => t.focusSkill === 'reading');
  const writingTests = singleSkillTests.filter(t => t.focusSkill === 'writing');
  const writingTask1Tests = writingTests.filter(t => normalizeExamConfig(t).writingTaskScope !== 'task2');
  const writingTask2Tests = writingTests.filter(t => {
    const sc = normalizeExamConfig(t).writingTaskScope;
    return sc === 'task2' || sc === 'both';
  });

  const forecastTests = [
    ...speakingTests.filter(t => normalizeSpeakingSection(t.speaking).isForecast),
    ...speakingTests.filter(t => !normalizeSpeakingSection(t.speaking).isForecast && normalizeSpeakingSection(t.speaking).speakingTrack === 'general')
  ];

  const myAttempts = attempts.filter(
    a => a.studentId === currentUser?.username || a.studentUsername === currentUser?.username
  );
  const myAttemptedTestIdSet = new Set(myAttempts.map(a => a?.testId).filter(Boolean));
  const normalizeSearchStr = (val = '') =>
    String(val || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .toLowerCase()
      .trim();
  const matchesDailyTestSearch = (t, normalizedQuery) => {
    if (!normalizedQuery) return true;
    const hashtags = getEffectiveTestHashtags(t).map(h => h.tag).join(' ');
    const folderName = getDailyFolderName(t) || '';
    const subCatLabel = resolveSubCatLabel(normalizeExamConfig(t).dailySubCategory || '');
    const passageTitles = getReadingPassages(t.reading).map(p => p?.title || '').join(' ');
    const trackTitles = getListeningTracks(t.listening).map(tr => tr?.title || '').join(' ');
    const haystack = normalizeSearchStr(
      `${t.title || ''} ${t.description || ''} ${hashtags} ${folderName} ${subCatLabel} ${passageTitles} ${trackTitles} ${t.writing?.task1?.prompt || ''} ${t.writing?.task2?.prompt || ''} ${t.importSourceFile || ''}`
    );
    return haystack.includes(normalizedQuery);
  };
  const mySpeakingAttempts = myAttempts.filter(
    a => a.testMode === 'single_skill' && a.focusSkill === 'speaking'
  );
  const gradedSpeakingBands = mySpeakingAttempts
    .filter(a => isTeacher || Boolean(a.teacherGraded))
    .map(a => a.scores?.speaking?.band ?? a.overallBand)
    .filter(b => typeof b === 'number' && b >= 0);
  const bestSpeakingBand = gradedSpeakingBands.length > 0 ? Math.max(...gradedSpeakingBands) : null;

  const dailyCompliance = evaluateSpeakingDailyCompliance({
    tests: speakingTests,
    attempts,
    usersDb,
    classesDb,
    viewerUser: currentUser,
    todayKey
  });

  const handleTriggerSpeakingStart = (test, partMode = 'full') => {
    if (!test) return;
    const cfg = normalizeExamConfig(test);
    const sp = normalizeSpeakingSection(test.speaking);
    const needsRoomPass =
      !isTeacher &&
      Boolean(sp.hasRoomPassword || sp.roomPassword || cfg.hasExamPassword || cfg.examPassword) &&
      !speakingUnlockTokens?.[test.id];
    if (needsRoomPass) {
      setPasswordPromptTarget({ test, partMode });
      setRoomPassInput('');
      setRoomPassError('');
      return;
    }
    onStartSpeakingExam?.(test.id, partMode);
  };

  const renderTestHashtagPills = (test, { onSelectTag = null } = {}) => {
    const tags = getEffectiveTestHashtags(test);
    if (!tags.length) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map(item => {
          const isActiveFilter =
            onSelectTag &&
            selectedSpeakingHashtag !== 'all' &&
            selectedSpeakingHashtag.toLowerCase() === item.tag.toLowerCase();
          const pillCls =
            item.kind === 'real_exam'
              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
              : item.kind === 'password'
              ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60'
              : item.kind === 'daily'
              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
              : item.kind === 'forecast'
              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
              : item.kind === 'practice'
              ? 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/50'
              : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]';

          return onSelectTag ? (
            <button
              key={item.tag}
              type="button"
              onClick={e => {
                e.stopPropagation();
                onSelectTag(item.tag);
              }}
              title={`Lọc theo ${item.tag}`}
              className={`text-xs font-medium px-2 py-0.5 rounded-md border transition-colors inline-flex items-center gap-1 ${pillCls} ${
                isActiveFilter ? 'ring-1 ring-[#0369A1] dark:ring-[#38BDF8]' : 'hover:opacity-85'
              }`}
            >
              <span>{item.tag}</span>
            </button>
          ) : (
            <span
              key={item.tag}
              className={`text-xs font-medium px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${pillCls}`}
            >
              <span>{item.tag}</span>
            </span>
          );
        })}
      </div>
    );
  };

  const handleSubmitRoomPassword = async (e) => {
    e?.preventDefault();
    if (!passwordPromptTarget?.test || verifyingRoomPass) return;
    setRoomPassError('');
    setVerifyingRoomPass(true);
    try {
      const res = await verifySpeakingRoomPassword({
        testId: passwordPromptTarget.test.id,
        password: roomPassInput
      });
      const tok = res?.unlockToken || 'unlocked';
      const unlockedTest = res?.test && res.test.id === passwordPromptTarget.test.id ? res.test : null;
      onSpeakingRoomUnlocked?.(passwordPromptTarget.test.id, tok, unlockedTest);
      const { test, partMode } = passwordPromptTarget;
      setPasswordPromptTarget(null);
      setRoomPassInput('');
      showToast?.('Đã mở khóa Phòng Thi Thực Chiến!', 'success');
      onStartSpeakingExam?.(test.id, partMode, unlockedTest);
    } catch (err) {
      setRoomPassError(err?.message || 'Mật khẩu Phòng Thi Thực Chiến chưa chính xác!');
    } finally {
      setVerifyingRoomPass(false);
    }
  };

  const navItems = [
    { id: 'forecast', label: '1. Cày Forecast Cùng Ms. Như', icon: Mic, badge: forecastTests.length || speakingTests.length },
    { id: 'reading', label: '2. Đọc (SHW 1–14)', icon: BookOpen, badge: readingTests.length },
    { id: 'listening', label: '3. Nghe (SHW · Sec1 · Map)', icon: Headphones, badge: listeningTests.length },
    { id: 'writing_task1', label: '4. Viết Task 1 (W1)', icon: PenTool, badge: writingTask1Tests.length },
    { id: 'writing_task2', label: '5. Viết Task 2 (W2)', icon: PenTool, badge: writingTask2Tests.length }
  ];

  const renderSingleSkillLeaderboard = (skillFilter = 'all') => {
    const isReadingRawMode = skillFilter === 'reading';
    const relevantAttempts = attempts.filter(a => {
      if (!a || a.testMode !== 'single_skill') return false;
      const sk = a.focusSkill || '';
      if (isReadingRawMode) {
        return sk === 'reading' && (Number(a.scores?.reading?.total) || 0) > 0;
      }
      // For 'all' (Band ranking), exclude raw-only Daily Reading so Band BXH only compares Band-scored skills
      if (!['listening', 'writing'].includes(sk)) return false;
      if (sk === 'writing' && !a.teacherGraded) return false;
      if (skillFilter !== 'all' && sk !== skillFilter) return false;
      return typeof a.overallBand === 'number' && a.overallBand >= 0;
    });

    const playerBestMap = new Map();
    if (isReadingRawMode) {
      relevantAttempts.forEach(a => {
        const uname = a.studentId || a.studentUsername || a.studentName;
        if (!uname) return;
        const dr = getDailyReadingRawStats(a);
        const dur = Number(a.durationSeconds) || 999999;
        const prev = playerBestMap.get(uname) || {
          username: uname,
          name: a.studentName || uname,
          bestRaw: -1,
          bestTotal: 0,
          bestPct: -1,
          totalRaw: 0,
          totalPossible: 0,
          count: 0,
          bestTestTitle: a.testTitle || '',
          latestDuration: 999999
        };
        const isBetter =
          dr.pct > prev.bestPct ||
          (dr.pct === prev.bestPct && dr.raw > prev.bestRaw) ||
          (dr.pct === prev.bestPct && dr.raw === prev.bestRaw && dur < prev.latestDuration);
        playerBestMap.set(uname, {
          ...prev,
          count: prev.count + 1,
          totalRaw: prev.totalRaw + dr.raw,
          totalPossible: prev.totalPossible + dr.total,
          bestRaw: isBetter ? dr.raw : prev.bestRaw,
          bestTotal: isBetter ? dr.total : prev.bestTotal,
          bestPct: isBetter ? dr.pct : prev.bestPct,
          bestTestTitle: isBetter ? (a.testTitle || prev.bestTestTitle) : prev.bestTestTitle,
          latestDuration: isBetter ? dur : prev.latestDuration
        });
      });
    } else {
      relevantAttempts.forEach(a => {
        const uname = a.studentId || a.studentUsername || a.studentName;
        if (!uname) return;
        const prev = playerBestMap.get(uname) || {
          username: uname,
          name: a.studentName || uname,
          bestBand: 0,
          totalBand: 0,
          count: 0,
          bestTestTitle: a.testTitle || '',
          latestDuration: Number(a.durationSeconds) || 0
        };
        const band = Number(a.overallBand) || 0;
        const isBetter = band > prev.bestBand || (band === prev.bestBand && (Number(a.durationSeconds) || 999999) < (prev.latestDuration || 999999));
        playerBestMap.set(uname, {
          ...prev,
          count: prev.count + 1,
          totalBand: prev.totalBand + band,
          bestBand: Math.max(prev.bestBand, band),
          bestTestTitle: isBetter ? (a.testTitle || prev.bestTestTitle) : prev.bestTestTitle,
          latestDuration: isBetter ? (Number(a.durationSeconds) || 0) : prev.latestDuration
        });
      });
    }

    const ranked = Array.from(playerBestMap.values()).sort((a, b) =>
      isReadingRawMode
        ? b.bestPct - a.bestPct ||
          b.bestRaw - a.bestRaw ||
          (b.totalPossible > 0 ? b.totalRaw / b.totalPossible : 0) - (a.totalPossible > 0 ? a.totalRaw / a.totalPossible : 0) ||
          a.latestDuration - b.latestDuration
        : b.bestBand - a.bestBand || (b.totalBand / b.count) - (a.totalBand / a.count)
    );

    return (
      <section className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-5 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {isReadingRawMode
                ? 'BXH Daily Reading (Số Câu Đúng · Không Quy Band)'
                : `BXH Ranking Điểm - Zone Đề Thi Lẻ (${skillFilter === 'all' ? 'Nghe · Viết' : skillFilter.toUpperCase()})`}
            </span>
          </h2>
          <span className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 tabular-nums">
            {ranked.length} thí sinh
          </span>
        </div>

        {ranked.length === 0 ? (
          <div className="py-6 border-t border-[#E2E8F0] dark:border-[#27272A] text-center text-sm text-[#475569] dark:text-[#A1A1AA]">
            Chưa có dữ liệu xếp hạng trong mục này.
          </div>
        ) : (
          <VerticalPodiumLeaderboard
            accentTheme="teal"
            items={ranked.slice(0, 10).map(row => {
              const rowUserObj = usersDb?.[row.username] || (row.username === currentUser?.username ? currentUser : null);
              if (isReadingRawMode) {
                const avgPct = row.totalPossible > 0 ? Math.round((row.totalRaw / row.totalPossible) * 100) : 0;
                return {
                  key: row.username,
                  userObj: rowUserObj,
                  name: row.name,
                  isMe: row.username === currentUser?.username,
                  subtitle: `${row.count} bài • TB ${avgPct}% (${row.totalRaw}/${row.totalPossible}) • ${row.bestTestTitle}`,
                  scoreText: `${row.bestRaw}/${row.bestTotal} câu (${row.bestPct}%)`
                };
              }
              const avgBand = Math.round(((row.totalBand / row.count) + 1e-9) * 2) / 2;
              return {
                key: row.username,
                userObj: rowUserObj,
                name: row.name,
                isMe: row.username === currentUser?.username,
                subtitle: `${row.count} bài • TB ${avgBand.toFixed(1)} • ${row.bestTestTitle}`,
                scoreText: `Band ${row.bestBand}`
              };
            })}
          />
        )}
      </section>
    );
  };

  const renderSingleHubZone = () => {
    const combinedList = [
      ...readingTests.map(t => ({ ...t, _resolvedSkill: 'reading' })),
      ...listeningTests.map(t => ({ ...t, _resolvedSkill: 'listening' })),
      ...writingTests.map(t => ({ ...t, _resolvedSkill: 'writing' }))
    ];
    const filteredList = singleHubSkill === 'all'
      ? combinedList
      : combinedList.filter(t => t._resolvedSkill === singleHubSkill);
    const skillMetaMap = {
      reading: { label: 'ĐỌC (READING)', cls: 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60', icon: BookOpen },
      listening: { label: 'NGHE (LISTENING)', cls: 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60', icon: Headphones },
      writing: { label: 'VIẾT (WRITING)', cls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60', icon: PenTool }
    };

    return (
      <div className="space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
              Zone Tổng Đề Thi Lẻ (Đọc · Nghe · Viết)
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] mt-0.5">
              Luyện riêng từng kỹ năng Đọc, Nghe, Viết.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {combinedList.length > 0 && (
              <button
                type="button"
                data-testid="daily-single-toggle-search-btn"
                onClick={handleToggleSkillSearch}
                className={`px-3 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                  isSearchPanelOpen
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                }`}
                title="Bật/ẩn tìm kiếm và bộ lọc bài tập"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Tìm kiếm</span>
              </button>
            )}
            {isTeacher && ['reading', 'listening', 'writing'].map(sk => (
              <button
                key={sk}
                type="button"
                onClick={() => onOpenSkillBuilder?.(sk)}
                className="px-3 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> {sk.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-Tabs Split: Reading / Listening / Writing */}
        <AppleSegmentedControl
          items={[
            { id: 'all', label: `Tất cả (${combinedList.length})` },
            { id: 'reading', label: `Đọc (${readingTests.length})` },
            { id: 'listening', label: `Nghe (${listeningTests.length})` },
            { id: 'writing', label: `Viết (${writingTests.length})` }
          ]}
          activeId={singleHubSkill}
          onSelect={setSingleHubSkill}
          tone="accent"
          ariaLabel="Lọc kỹ năng đề lẻ"
          containerClassName="flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1 bg-white dark:bg-[#18181B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold w-fit"
          buttonClassName="px-2.5 sm:px-3 py-1.5"
        />

        {(() => {
          const tagCountsMap = new Map();
          filteredList.forEach(t => {
            getEffectiveTestHashtags(t).forEach(h => {
              const prev = tagCountsMap.get(h.tag.toLowerCase());
              tagCountsMap.set(h.tag.toLowerCase(), {
                tag: prev?.tag || h.tag,
                kind: prev?.kind || h.kind,
                count: (prev?.count || 0) + 1
              });
            });
          });
          const availableHashtagFilters = Array.from(tagCountsMap.values());
          const hashtagSingleList =
            selectedSpeakingHashtag === 'all'
              ? filteredList
              : filteredList.filter(t =>
                  getEffectiveTestHashtags(t).some(
                    h => h.tag.toLowerCase() === selectedSpeakingHashtag.toLowerCase()
                  )
                );
          const singleTodoCount = hashtagSingleList.filter(t => !myAttemptedTestIdSet.has(t.id)).length;
          const singleDoneCount = hashtagSingleList.length - singleTodoCount;
          const normalizedSingleSearch = normalizeSearchStr(skillSearchQuery);
          const finalSingleList = hashtagSingleList.filter(t => {
            const isDone = myAttemptedTestIdSet.has(t.id);
            if (activeCompletionFilter === 'todo' && isDone) return false;
            if (activeCompletionFilter === 'done' && !isDone) return false;
            return matchesDailyTestSearch(t, normalizedSingleSearch);
          });

          return (
            <>
              {filteredList.length > 0 && isSearchPanelOpen && (
                <div className="space-y-2.5 p-2.5 rounded-lg bg-white dark:bg-[#18181B] border border-[#0369A1]/40 dark:border-[#38BDF8]/40">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={skillSearchInputRef}
                        type="text"
                        autoFocus
                        data-testid="daily-single-search-input"
                        value={skillSearchQuery}
                        onChange={e => setSkillSearchQuery(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Escape') {
                            setSkillSearchQuery('');
                            setShowSkillSearch(false);
                          }
                        }}
                        placeholder="Gõ tên bài, #hashtag hoặc từ khóa để tìm..."
                        className="w-full pl-9 pr-8 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#0369A1]/40 dark:border-[#38BDF8]/40 text-xs sm:text-sm font-medium text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                      />
                      {skillSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setSkillSearchQuery('')}
                          aria-label="Xóa từ khóa tìm kiếm"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSkillSearchQuery('');
                        setActiveCompletionFilter('all');
                        setSelectedSpeakingHashtag('all');
                        setShowSkillSearch(false);
                      }}
                      className="px-2.5 py-2 rounded-md text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A] transition-colors shrink-0"
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
                    <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] px-1">
                      Lọc bài làm:
                    </span>
                    <AppleSegmentedControl
                      items={[
                        { id: 'all', label: `Tất cả (${hashtagSingleList.length})` },
                        { id: 'todo', label: `Chưa làm (${singleTodoCount})` },
                        { id: 'done', label: `Đã làm (${singleDoneCount})` }
                      ]}
                      activeId={activeCompletionFilter}
                      onSelect={setActiveCompletionFilter}
                      tone="accent"
                      ariaLabel="Lọc bài tập đã làm hoặc chưa làm"
                      containerClassName="flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1 bg-[#F8FAFC] dark:bg-[#09090B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold"
                      buttonClassName="px-2.5 py-1"
                    />
                  </div>
                  {availableHashtagFilters.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
                      <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] inline-flex items-center gap-1 px-1">
                        <Hash className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                        Hashtag:
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedSpeakingHashtag('all')}
                        className={`text-xs font-medium px-2.5 py-1 rounded-md border transition-colors ${
                          selectedSpeakingHashtag === 'all'
                            ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                        }`}
                      >
                        Tất cả ({filteredList.length})
                      </button>
                      {availableHashtagFilters.map(item => {
                        const isSelected = selectedSpeakingHashtag.toLowerCase() === item.tag.toLowerCase();
                        return (
                          <button
                            key={item.tag}
                            type="button"
                            onClick={() =>
                              setSelectedSpeakingHashtag(prev =>
                                prev.toLowerCase() === item.tag.toLowerCase() ? 'all' : item.tag
                              )
                            }
                            className={`text-xs font-medium px-2.5 py-1 rounded-md border transition-colors ${
                              isSelected
                                ? 'bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#0F172A] dark:border-[#FAFAFA]'
                                : item.kind === 'real_exam'
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:border-rose-400'
                                : item.kind === 'password'
                                ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60 hover:border-[#0369A1]'
                                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                            }`}
                          >
                            {item.tag} ({item.count})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {finalSingleList.length === 0 ? (
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-8 text-center space-y-2.5">
                  <Layers className="w-8 h-8 mx-auto text-[#475569] dark:text-[#A1A1AA]" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    {normalizedSingleSearch
                      ? `Không tìm thấy đề lẻ khớp với "${skillSearchQuery.trim()}"`
                      : activeCompletionFilter === 'todo'
                      ? 'Bạn đã làm hết các bài tập trong mục này!'
                      : activeCompletionFilter === 'done'
                      ? 'Bạn chưa làm bài tập nào trong mục này'
                      : selectedSpeakingHashtag !== 'all'
                      ? `Chưa có đề nào gắn nhãn ${selectedSpeakingHashtag}`
                      : 'Chưa có đề thi lẻ nào trong mục này'}
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-md mx-auto">
                    {normalizedSingleSearch || activeCompletionFilter !== 'all' || selectedSpeakingHashtag !== 'all'
                      ? 'Bấm đặt lại bộ lọc để xem toàn bộ danh sách.'
                      : 'Giáo viên có thể tạo đề lẻ Đọc, Nghe hoặc Viết ở góc trên.'}
                  </p>
                  {(normalizedSingleSearch || activeCompletionFilter !== 'all' || selectedSpeakingHashtag !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSkillSearchQuery('');
                        setActiveCompletionFilter('all');
                        setSelectedSpeakingHashtag('all');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                    >
                      Xóa bộ lọc
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {finalSingleList.map(test => {
                    const sk = test._resolvedSkill;
                    const sMeta = skillMetaMap[sk] || skillMetaMap.reading;
                    const cfg = normalizeExamConfig(test);
                    const schedule = evaluateTestSchedule(cfg, serverNowMs);
                    const myTestAttempts = myAttempts.filter(a => a.testId === test.id);
                    const usedCount = myTestAttempts.length;
                    const myBestReading = sk === 'reading'
                      ? myTestAttempts.reduce((best, a) => {
                          const dr = getDailyReadingRawStats(a);
                          if (dr.total <= 0) return best;
                          if (!best || dr.pct > best.pct || (dr.pct === best.pct && dr.raw > best.raw)) return dr;
                          return best;
                        }, null)
                      : null;
                    const myBest = sk === 'reading'
                      ? 0
                      : myTestAttempts
                          .map(a => a.overallBand)
                          .filter(b => typeof b === 'number')
                          .reduce((max, b) => Math.max(max, b), 0);
                    const isExhausted = cfg.maxAttempts > 0 && usedCount >= cfg.maxAttempts;
                    const isLocked = isExhausted || (!isTeacher && schedule.lockedBySchedule);
                    const hasExamPass = Boolean(cfg.hasExamPassword || cfg.examPassword);
                    const isRealExamCard = cfg.examPurpose === 'real_exam' || cfg.maxAttempts === 1 || hasExamPass;
                    const isPassUnlocked = isTeacher || !hasExamPass || Boolean(examUnlockTokens?.[test.id]);
                    const qList = sk === 'listening' ? (test.listening?.questions || []) : sk === 'reading' ? (test.reading?.questions || []) : [];
                    const typeTags = Array.from(new Set(qList.map(q => getQuestionTypeMeta(q.type, sk).shortLabel))).slice(0, 3);

                    return (
                      <div
                        key={test.id}
                        className={`bg-white dark:bg-[#18181B] border rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors ${
                          isRealExamCard
                            ? 'border-rose-300 dark:border-rose-800/70 hover:border-rose-400'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`text-xs font-medium px-2 py-0.5 rounded-md ${sMeta.cls}`}>
                                {sMeta.label} • {cfg.durations[sk]} phút
                              </span>
                              {isRealExamCard && (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                                  Đề Thi Thật
                                </span>
                              )}
                              {hasExamPass && (
                                <span
                                  className={`text-xs font-medium px-2 py-0.5 rounded-md inline-flex items-center gap-1 border ${
                                    isPassUnlocked
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                                      : 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60'
                                  }`}
                                >
                                  <KeyRound className="w-3 h-3" />
                                  {isTeacher
                                    ? `Pass: ${cfg.examPassword || 'Đã bật'}`
                                    : isPassUnlocked
                                    ? 'Đã mở khóa'
                                    : 'Có Mật Khẩu'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {sk === 'reading' && myBestReading ? (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 tabular-nums">
                                  {myBestReading.label} ({myBestReading.pct}%)
                                </span>
                              ) : myBest > 0 ? (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 tabular-nums">
                                  Band {myBest}
                                </span>
                              ) : null}
                              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] tabular-nums">
                                {cfg.maxAttempts === 0 ? `${usedCount} lượt` : `${usedCount}/${cfg.maxAttempts} lượt`}
                              </span>
                            </div>
                          </div>

                          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug">
                            {test.title}
                          </h2>
                          {isTeacher && (test.needsImportReview || test.importWarning) && (
                            <div
                              data-testid={`daily-card-import-warning-${test.id}`}
                              className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 text-[11px] text-amber-900 dark:text-amber-200 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold inline-flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                  Cần kiểm tra / sửa đề (Lỗi nhập tự động)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenSkillBuilder?.(test.focusSkill || 'speaking', test)}
                                  className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0"
                                >
                                  Sửa ngay
                                </button>
                              </div>
                              {test.importSourceFile && (
                                <p className="font-mono text-[10px] text-amber-800/90 dark:text-amber-300/90 truncate">
                                  File gốc: {test.importSourceFile}
                                </p>
                              )}
                              {test.importWarning && <p>{test.importWarning}</p>}
                            </div>
                          )}
                          {renderTestHashtagPills(test, {
                            onSelectTag: nextTag =>
                              setSelectedSpeakingHashtag(prev =>
                                prev.toLowerCase() === nextTag.toLowerCase() ? 'all' : nextTag
                              )
                          })}
                          {test.description && (
                            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] line-clamp-2">{test.description}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5">
                            {qList.length > 0 && (
                              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] tabular-nums">
                                {qList.length} câu
                              </span>
                            )}
                            {typeTags.map(tag => (
                              <span key={tag} className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => guardSingleSkillStart(test.id)}
                            className={`flex-1 py-2 px-3.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              isLocked
                                ? 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] cursor-not-allowed'
                                : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                            }`}
                          >
                            {isLocked ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : !isPassUnlocked ? (
                              <KeyRound className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current" />
                            )}
                            <span>
                              {isLocked
                                ? 'Đang khóa / Hết lượt'
                                : !isPassUnlocked
                                ? `Nhập Mật Khẩu · Làm Đề ${sk.toUpperCase()}`
                                : `Làm Đề ${sk.toUpperCase()}`}
                            </span>
                          </button>
                          {isTeacher && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenSkillBuilder?.(sk, test)}
                                className="p-2 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0369A1] dark:hover:text-[#38BDF8] transition-colors"
                                title="Chỉnh sửa bài này"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              {onDeleteTest && (
                                <button
                                  type="button"
                                  data-testid={`daily-delete-test-btn-${test.id}`}
                                  onClick={() => onDeleteTest(test)}
                                  className="p-2 rounded-md bg-white dark:bg-[#09090B] border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                  title="Xóa bài này"
                                  aria-label={`Xóa ${test.title}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          );
        })()}

        {renderSingleSkillLeaderboard(singleHubSkill)}
      </div>
    );
  };

  const renderSkillTestCards = (tabKey, list) => {
    const actualSkill =
      tabKey === 'writing_task1' || tabKey === 'writing_task2' || tabKey === 'writing'
        ? 'writing'
        : tabKey === 'listening'
        ? 'listening'
        : 'reading';
    const writingScopeFilter = tabKey === 'writing_task1' ? 'task1' : tabKey === 'writing_task2' ? 'task2' : 'both';

    const metaMap = {
      listening: {
        name: 'Daily Listening',
        subtitle: 'Luyện theo phân mục SuperHomework · Section 1 · Map.',
        color: 'text-[#0369A1] dark:text-[#38BDF8]',
        bg: 'bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60',
        icon: Headphones,
        subCategories: DAILY_LISTENING_SUBCATEGORIES
      },
      reading: {
        name: 'Daily Reading (SuperHomework 1–14)',
        subtitle: 'Luyện đọc SuperHomework 1–14 · Làm lại nhiều lần.',
        color: 'text-[#0369A1] dark:text-[#38BDF8]',
        bg: 'bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60',
        icon: BookOpen,
        subCategories: DAILY_READING_SUBCATEGORIES
      },
      writing_task1: {
        name: 'Daily Writing Task 1 (W1)',
        subtitle: 'Writing Task 1 theo 4 dạng bài: Map · Process · Dynamic · Static.',
        color: 'text-emerald-800 dark:text-emerald-300',
        bg: 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60',
        icon: PenTool,
        subCategories: DAILY_WRITING_T1_SUBCATEGORIES
      },
      writing_task2: {
        name: 'Daily Writing Task 2 (W2)',
        subtitle: 'Writing Task 2 (Essay) · Nộp để Ms. Như chấm chữa.',
        color: 'text-emerald-800 dark:text-emerald-300',
        bg: 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60',
        icon: PenTool,
        subCategories: []
      }
    };
    const meta = metaMap[tabKey] || metaMap[actualSkill] || metaMap.reading;
    const IconComp = meta.icon;
    const isWritingTask2Tab = tabKey === 'writing_task2';
    const isSuperHomeworkTab = tabKey === 'reading' || tabKey === 'listening';
    const selectedWritingTask2Topic = writingTask2Filter.topic;
    const selectedWritingTask2QuestionType = writingTask2Filter.questionType;
    const selectedDailyFolder = isSuperHomeworkTab ? activeDailyFolderFilter : 'all';
    const focusedMatch = focusedTestId ? list.find(t => t.id === focusedTestId) : null;

    // Nested Custom Folders tree helpers for this Daily Zone tab (Google Drive style)
    const tabCustomFolders = (Array.isArray(dailyCustomFolders) ? dailyCustomFolders : []).filter(
      f => f && f.id && f.tabKey === tabKey
    );
    const customFolderById = new Map(tabCustomFolders.map(f => [f.id, f]));
    const builtInIdSet = new Set(meta.subCategories.map(s => s.id));
    const currentCustomFolder = activeCustomFolderId ? customFolderById.get(activeCustomFolderId) || null : null;
    const currentParentId = currentCustomFolder
      ? currentCustomFolder.id
      : activeSubCatFilter !== 'all'
      ? activeSubCatFilter
      : '';

    const findAncestorBuiltInSubCat = (folderId) => {
      let cur = folderId;
      const seen = new Set();
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        if (builtInIdSet.has(cur)) return cur;
        const node = customFolderById.get(cur);
        cur = node ? String(node.parentId || '').trim() : '';
      }
      return '';
    };

    const getDescendantCustomFolderIds = (rootId) => {
      const result = new Set();
      const queue = [rootId];
      while (queue.length > 0) {
        const cur = queue.shift();
        if (!cur || result.has(cur)) continue;
        result.add(cur);
        tabCustomFolders.forEach(f => {
          if (f.parentId === cur && !result.has(f.id)) queue.push(f.id);
        });
      }
      return result;
    };

    const getTestsInBuiltInFolderRecursive = (subId) => {
      const descIds = getDescendantCustomFolderIds(subId);
      return list.filter(t => {
        const cfg = normalizeExamConfig(t);
        if (cfg.dailyCustomFolderId && descIds.has(cfg.dailyCustomFolderId)) return true;
        return cfg.dailySubCategory === subId && (!cfg.dailyCustomFolderId || !customFolderById.has(cfg.dailyCustomFolderId));
      });
    };

    const getTestsInCustomFolderRecursive = (folderId) => {
      const descIds = getDescendantCustomFolderIds(folderId);
      return list.filter(t => {
        const cfg = normalizeExamConfig(t);
        return Boolean(cfg.dailyCustomFolderId) && descIds.has(cfg.dailyCustomFolderId);
      });
    };

    // Build Breadcrumb trail from Root -> [Built-in Folder] -> [Custom Folder] -> [Nested Subfolder...]
    const breadcrumbTrail = [];
    if (currentCustomFolder) {
      const chain = [];
      let cursor = currentCustomFolder;
      const seen = new Set();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        chain.unshift(cursor);
        const pId = String(cursor.parentId || '').trim();
        if (pId && builtInIdSet.has(pId)) {
          const subObj = meta.subCategories.find(s => s.id === pId);
          breadcrumbTrail.push({
            kind: 'builtin',
            id: pId,
            label: resolveSubCatLabel(pId, subObj?.label || pId)
          });
          break;
        }
        cursor = pId ? customFolderById.get(pId) || null : null;
      }
      chain.forEach(node => {
        breadcrumbTrail.push({ kind: 'custom', id: node.id, label: node.name });
      });
    } else if (activeSubCatFilter !== 'all') {
      const subObj = meta.subCategories.find(s => s.id === activeSubCatFilter);
      breadcrumbTrail.push({
        kind: 'builtin',
        id: activeSubCatFilter,
        label: resolveSubCatLabel(activeSubCatFilter, subObj?.label || activeSubCatFilter)
      });
    }

    const directChildFolderRows = !currentParentId
      ? [
          ...meta.subCategories.map(sub => ({
            kind: 'builtin',
            id: sub.id,
            defaultLabel: sub.label,
            label: resolveSubCatLabel(sub.id, sub.label),
            childFolderCount: tabCustomFolders.filter(f => f.parentId === sub.id).length,
            tests: getTestsInBuiltInFolderRecursive(sub.id)
          })),
          ...tabCustomFolders
            .filter(f => !f.parentId || (!builtInIdSet.has(f.parentId) && !customFolderById.has(f.parentId)))
            .map(f => ({
              kind: 'custom',
              id: f.id,
              parentId: f.parentId || '',
              defaultLabel: f.name,
              label: f.name,
              childFolderCount: tabCustomFolders.filter(ch => ch.parentId === f.id).length,
              tests: getTestsInCustomFolderRecursive(f.id)
            }))
        ]
      : tabCustomFolders
          .filter(f => f.parentId === currentParentId)
          .map(f => ({
            kind: 'custom',
            id: f.id,
            parentId: f.parentId || '',
            defaultLabel: f.name,
            label: f.name,
            childFolderCount: tabCustomFolders.filter(ch => ch.parentId === f.id).length,
            tests: getTestsInCustomFolderRecursive(f.id)
          }));

    const hasActiveSearchOrFilter =
      isSearchPanelOpen ||
      Boolean(skillSearchQuery.trim()) ||
      selectedSpeakingHashtag !== 'all' ||
      activeCompletionFilter !== 'all' ||
      onlyImportWarnings ||
      (isWritingTask2Tab && (selectedWritingTask2Topic !== 'all' || selectedWritingTask2QuestionType !== 'all'));

    const isStudentFolderFirstRoot =
      !isTeacher &&
      !focusedMatch &&
      !currentCustomFolder &&
      activeSubCatFilter === 'all' &&
      (!isSuperHomeworkTab || selectedDailyFolder === 'all') &&
      !hasActiveSearchOrFilter &&
      directChildFolderRows.some(f => f.tests.length > 0);

    const subFilteredList = focusedMatch
      ? [focusedMatch]
      : currentCustomFolder
      ? hasActiveSearchOrFilter
        ? getTestsInCustomFolderRecursive(currentCustomFolder.id)
        : list.filter(t => normalizeExamConfig(t).dailyCustomFolderId === currentCustomFolder.id)
      : activeSubCatFilter !== 'all'
      ? hasActiveSearchOrFilter
        ? getTestsInBuiltInFolderRecursive(activeSubCatFilter)
        : list.filter(t => {
            const cfg = normalizeExamConfig(t);
            return (
              cfg.dailySubCategory === activeSubCatFilter &&
              (!cfg.dailyCustomFolderId || !customFolderById.has(cfg.dailyCustomFolderId))
            );
          })
      : list.filter(t => {
          if (hasActiveSearchOrFilter) return true;
          const cfg = normalizeExamConfig(t);
          if (isStudentFolderFirstRoot && builtInIdSet.has(cfg.dailySubCategory)) {
            return false;
          }
          // Tests explicitly moved into a custom folder appear when opening that folder (like Google Drive!)
          return !cfg.dailyCustomFolderId || !customFolderById.has(cfg.dailyCustomFolderId);
        });
    const folderGroups = new Map();
    if (isSuperHomeworkTab) {
      subFilteredList.forEach(test => {
        const folderName = getDailyFolderName(test);
        const subCategory = normalizeExamConfig(test).dailySubCategory;
        const folderNameKey = folderName ? folderName.normalize('NFKC').toLocaleLowerCase() : '__unfiled__';
        const folderKey = `${subCategory}:${folderNameKey}`;
        const existing = folderGroups.get(folderKey);
        folderGroups.set(folderKey, {
          folderKey,
          subCategory,
          folderName: existing?.folderName || folderName,
          count: (existing?.count || 0) + 1
        });
      });
    }
    const dailyFolderOptions = Array.from(folderGroups.values()).sort((a, b) =>
      a.folderName === '' ? 1 : b.folderName === '' ? -1 :
        a.subCategory.localeCompare(b.subCategory) || a.folderName.localeCompare(b.folderName)
    );
    const folderFilteredList = !isSuperHomeworkTab || selectedDailyFolder === 'all'
      ? subFilteredList
      : subFilteredList.filter(test => {
          const folderName = getDailyFolderName(test);
          const subCategory = normalizeExamConfig(test).dailySubCategory;
          const folderNameKey = folderName ? folderName.normalize('NFKC').toLocaleLowerCase() : '__unfiled__';
          const folderKey = `${subCategory}:${folderNameKey}`;
          return folderKey === selectedDailyFolder;
        });
    const topicFilteredList = !isWritingTask2Tab || selectedWritingTask2Topic === 'all'
      ? folderFilteredList
      : folderFilteredList.filter(test => selectedWritingTask2Topic === '__unclassified__'
        ? !isKnownTask2Topic(getTask2Topic(test))
        : getTask2Topic(test) === selectedWritingTask2Topic);
    const displayedList = !isWritingTask2Tab || selectedWritingTask2QuestionType === 'all'
      ? topicFilteredList
      : topicFilteredList.filter(test => selectedWritingTask2QuestionType === '__unclassified__'
        ? !isKnownTask2QuestionType(getTask2QuestionType(test))
        : getTask2QuestionType(test) === selectedWritingTask2QuestionType);

    const tagCountsMap = new Map();
    list.forEach(t => {
      getEffectiveTestHashtags(t).forEach(h => {
        const prev = tagCountsMap.get(h.tag.toLowerCase());
        tagCountsMap.set(h.tag.toLowerCase(), {
          tag: prev?.tag || h.tag,
          kind: prev?.kind || h.kind,
          count: (prev?.count || 0) + 1
        });
      });
    });
    const availableHashtagFilters = Array.from(tagCountsMap.values());
    const importWarningCount = isTeacher
      ? list.filter(t => detectTestImportIssue(t).hasIssue).length
      : 0;
    const activeOnlyImportWarnings = Boolean(isTeacher && onlyImportWarnings && importWarningCount > 0);
    const warningFilteredList = activeOnlyImportWarnings
      ? list.filter(t => detectTestImportIssue(t).hasIssue)
      : displayedList;
    const hashtagFilteredList =
      selectedSpeakingHashtag === 'all' || Boolean(focusedMatch) || activeOnlyImportWarnings
        ? warningFilteredList
        : warningFilteredList.filter(t =>
            getEffectiveTestHashtags(t).some(
              h => h.tag.toLowerCase() === selectedSpeakingHashtag.toLowerCase()
            )
          );
    const trimmedSkillSearch = normalizeSearchStr(skillSearchQuery);
    const searchFilteredList =
      !trimmedSkillSearch || Boolean(focusedMatch)
        ? hashtagFilteredList
        : hashtagFilteredList.filter(t => matchesDailyTestSearch(t, trimmedSkillSearch));
    const skillTodoCount = searchFilteredList.filter(t => !myAttemptedTestIdSet.has(t.id)).length;
    const skillDoneCount = searchFilteredList.length - skillTodoCount;
    const finalSkillList =
      activeCompletionFilter === 'all' || Boolean(focusedMatch)
        ? searchFilteredList
        : searchFilteredList.filter(t => {
            const isDone = myAttemptedTestIdSet.has(t.id);
            return activeCompletionFilter === 'done' ? isDone : !isDone;
          });
    const pageScopeKey = `${hashtagScopeKey}:${selectedSpeakingHashtag}:${trimmedSkillSearch}:${activeCompletionFilter}:${activeOnlyImportWarnings ? 'warn' : 'all'}`;
    const activeSkillPage = skillListPageState.scopeKey === pageScopeKey ? skillListPageState.page : 1;
    const setActiveSkillPage = nextPage =>
      setSkillListPageState({ scopeKey: pageScopeKey, page: nextPage });
    const paginatedSkillCards = paginateItems(finalSkillList, activeSkillPage, 24);

    return (
      <div className="space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
              {meta.name}
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] mt-0.5">
              {meta.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {list.length > 0 && !focusedMatch && (
              <button
                type="button"
                data-testid="daily-toggle-search-btn"
                onClick={handleToggleSkillSearch}
                className={`px-3 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                  isSearchPanelOpen
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                }`}
                title="Bật/ẩn tìm kiếm, lọc bài đã làm và hashtag"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Tìm kiếm</span>
              </button>
            )}
            {isTeacher && (
              <>
              {displayedList.length > 0 && onAssignFolderClasses && (
                <button
                  type="button"
                  onClick={() => {
                    const activeSubLabel =
                      activeSubCatFilter !== 'all'
                        ? meta.subCategories.find(s => s.id === activeSubCatFilter)?.label || activeSubCatFilter
                        : meta.name;
                    const activeFolderLabel =
                      isSuperHomeworkTab && selectedDailyFolder !== 'all'
                        ? dailyFolderOptions.find(o => o.folderKey === selectedDailyFolder)?.folderName || ''
                        : '';
                    const label = activeFolderLabel ? `${activeSubLabel} / ${activeFolderLabel}` : activeSubLabel;
                    setBulkFolderAssignTarget({
                      label,
                      testIds: displayedList.map(t => t.id),
                      initialClassIds: []
                    });
                  }}
                  className="px-3 py-2 rounded-md bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Giao toàn bộ các bài đang hiển thị trong thư mục này cho lớp"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Giao Cả Thư Mục ({displayedList.length} bài)
                </button>
              )}
              {tabKey === 'reading' && onBulkCreateTests && (
                <button
                  type="button"
                  data-testid="open-bulk-reading-ai-btn"
                  onClick={() => {
                    const inheritedSub = currentCustomFolder
                      ? findAncestorBuiltInSubCat(currentCustomFolder.id)
                      : activeSubCatFilter !== 'all'
                      ? activeSubCatFilter
                      : '';
                    setBulkWritingModalState({
                      open: true,
                      mode: 'reading',
                      task1SubCategory: 'w1_dynamic',
                      readingSubCategory: inheritedSub || 'shw_1',
                      listeningSubCategory: 'listening_shw',
                      customFolderId: currentCustomFolder ? currentCustomFolder.id : '',
                      showHistory: false
                    });
                  }}
                  className="px-3 py-2 rounded-md bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Tải file Word (.docx) hoặc PDF chứa nhiều bài đọc Reading để AI tự tách & tạo hàng loạt"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Tạo Hàng Loạt Reading (PDF/AI)</span>
                </button>
              )}
              {tabKey === 'listening' && onBulkCreateTests && (
                <button
                  type="button"
                  data-testid="open-bulk-listening-ai-btn"
                  onClick={() => {
                    const inheritedSub = currentCustomFolder
                      ? findAncestorBuiltInSubCat(currentCustomFolder.id)
                      : activeSubCatFilter !== 'all'
                      ? activeSubCatFilter
                      : '';
                    setBulkWritingModalState({
                      open: true,
                      mode: 'listening',
                      task1SubCategory: 'w1_dynamic',
                      listeningSubCategory: inheritedSub || 'listening_shw',
                      customFolderId: currentCustomFolder ? currentCustomFolder.id : '',
                      showHistory: false
                    });
                  }}
                  className="px-3 py-2 rounded-md bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Tải nhiều file PDF Listening để AI trích xuất hàng loạt (không bắt buộc Audio lúc tạo)"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Tạo Hàng Loạt Listening (PDF/AI)</span>
                </button>
              )}
              {tabKey === 'writing_task1' && onBulkCreateTests && (
                <button
                  type="button"
                  data-testid="open-bulk-w1-ai-btn"
                  onClick={() =>
                    setBulkWritingModalState({
                      open: true,
                      mode: 'task1',
                      task1SubCategory: activeSubCatFilter !== 'all' ? activeSubCatFilter : 'auto',
                      listeningSubCategory: 'listening_shw',
                      customFolderId: currentCustomFolder ? currentCustomFolder.id : '',
                      showHistory: false
                    })
                  }
                  className="px-3 py-2 rounded-md bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Ném file Word (.docx), file .ZIP Google Drive, hình ảnh hoặc PDF để tạo hàng loạt đề Task 1"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>
                    {activeSubCatFilter !== 'all'
                      ? `Tạo Hàng Loạt W1 • ${resolveSubCatLabel(activeSubCatFilter)} (AI)`
                      : 'Tạo Hàng Loạt W1 Nhanh (AI)'}
                  </span>
                </button>
              )}
              {tabKey === 'writing_task2' && onBulkCreateTests && (
                <button
                  type="button"
                  data-testid="open-bulk-w2-ai-btn"
                  onClick={() =>
                    setBulkWritingModalState({
                      open: true,
                      mode: 'task2',
                      task1SubCategory: 'w1_dynamic',
                      listeningSubCategory: 'listening_shw',
                      customFolderId: currentCustomFolder ? currentCustomFolder.id : '',
                      showHistory: false
                    })
                  }
                  className="px-3 py-2 rounded-md bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Tải file Word (.docx) hoặc PDF bộ đề (VD: 350 câu Task 2) để AI tự phân loại Chủ đề, Dạng bài và đặt tên theo Danh từ"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Tạo Đề Task 2 Nhanh (AI PDF)</span>
                </button>
              )}
              {(tabKey === 'writing_task1' || tabKey === 'writing_task2') && onBulkCreateTests && (() => {
                const tabIssueCount = list.filter(t => detectTestImportIssue(t).hasIssue).length;
                return (
                  <button
                    type="button"
                    data-testid="daily-open-import-history-btn"
                    onClick={() =>
                      setBulkWritingModalState({
                        open: true,
                        mode: tabKey === 'writing_task1' ? 'task1' : 'task2',
                        task1SubCategory: activeSubCatFilter !== 'all' ? activeSubCatFilter : 'auto',
                        showHistory: true
                      })
                    }
                    className={`px-3 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                      tabIssueCount > 0
                        ? 'bg-amber-500 hover:bg-amber-600 text-[#09090B] border-amber-500'
                        : 'bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A]'
                    }`}
                    title="Xem lịch sử các lần nhập hàng loạt & danh sách các đề bị lỗi / thiếu ảnh để mở sửa ngay"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Lịch sử &amp; Đề lỗi{tabIssueCount > 0 ? ` (${tabIssueCount})` : ''}</span>
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={() => {
                  const inheritedSub = currentCustomFolder
                    ? findAncestorBuiltInSubCat(currentCustomFolder.id)
                    : activeSubCatFilter !== 'all'
                    ? activeSubCatFilter
                    : '';
                  onOpenSkillBuilder?.(actualSkill, null, {
                    writingTaskScope: writingScopeFilter,
                    dailySubCategory:
                      inheritedSub || meta.subCategories[0]?.id || (tabKey === 'writing_task2' ? 'w2_essay' : ''),
                    dailyCustomFolderId: currentCustomFolder ? currentCustomFolder.id : '',
                    dailyFolderName:
                      isSuperHomeworkTab && selectedDailyFolder !== 'all' && selectedDailyFolder !== '__unfiled__'
                        ? dailyFolderOptions.find(option => option.folderKey === selectedDailyFolder)?.folderName || ''
                        : '',
                    ...(isWritingTask2Tab
                      ? {
                          writingTask2Topic: isKnownTask2Topic(selectedWritingTask2Topic) ? selectedWritingTask2Topic : '',
                          writingTask2QuestionType: isKnownTask2QuestionType(selectedWritingTask2QuestionType)
                            ? selectedWritingTask2QuestionType
                            : ''
                        }
                      : {})
                  });
                }}
                className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Tạo Bài {tabKey === 'writing_task1' ? 'W1' : tabKey === 'writing_task2' ? 'W2' : actualSkill.toUpperCase()}
              </button>
              </>
            )}
          </div>
        </div>

        {/* Collapsible Search & Filter Panel (hidden until top "Tìm kiếm" is clicked) */}
        {list.length > 0 && !focusedMatch && isSearchPanelOpen && (
          <div className="space-y-2.5 p-3 rounded-lg bg-white dark:bg-[#18181B] border border-[#0369A1]/40 dark:border-[#38BDF8]/40">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={skillSearchInputRef}
                  type="text"
                  autoFocus
                  data-testid="daily-skill-search-input"
                  value={skillSearchQuery}
                  onChange={e => setSkillSearchQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      setSkillSearchQuery('');
                      setShowSkillSearch(false);
                    }
                  }}
                  placeholder="Gõ tên bài tập, thư mục, #hashtag hoặc từ khóa để tìm..."
                  className="w-full pl-9 pr-8 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#0369A1]/40 dark:border-[#38BDF8]/40 text-xs sm:text-sm font-medium text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                />
                {skillSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setSkillSearchQuery('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSkillSearchQuery('');
                  setActiveCompletionFilter('all');
                  setSelectedSpeakingHashtag('all');
                  setShowBulkHashtagBar(false);
                  setShowSkillSearch(false);
                }}
                className="px-2.5 py-2 rounded-md text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A] transition-colors shrink-0"
              >
                Đóng
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] px-1">
                Lọc bài làm:
              </span>
              <div className="flex flex-wrap items-center gap-2" data-testid="daily-completion-filter">
                <AppleSegmentedControl
                  items={[
                    { id: 'all', label: `Tất cả (${searchFilteredList.length})` },
                    { id: 'todo', label: `Chưa làm (${skillTodoCount})` },
                    { id: 'done', label: `Đã làm (${skillDoneCount})` }
                  ]}
                  activeId={activeCompletionFilter}
                  onSelect={setActiveCompletionFilter}
                  tone="accent"
                  ariaLabel="Lọc bài tập đã làm hoặc chưa làm"
                  containerClassName="flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1 bg-[#F8FAFC] dark:bg-[#09090B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold"
                  buttonClassName="px-2.5 py-1"
                />
              </div>
            </div>

            {(availableHashtagFilters.length > 0 || (isTeacher && onBulkUpdateTestHashtags && list.length > 0)) && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
                {availableHashtagFilters.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] inline-flex items-center gap-1 px-1">
                      <Hash className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                      Hashtag:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedSpeakingHashtag('all')}
                      className={`text-xs font-medium px-2.5 py-1 rounded-md border transition-colors ${
                        selectedSpeakingHashtag === 'all'
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                      }`}
                    >
                      Tất cả ({list.length})
                    </button>
                    {availableHashtagFilters.map(item => {
                      const isSelected = selectedSpeakingHashtag.toLowerCase() === item.tag.toLowerCase();
                      const removableTests = list.filter(t =>
                        (normalizeExamConfig(t).hashtags || []).some(
                          h => String(typeof h === 'string' ? h : (h?.tag || '')).toLowerCase() === String(item.tag || '').toLowerCase()
                        )
                      );
                      const canBulkRemoveTag = Boolean(isTeacher && onBulkUpdateTestHashtags && removableTests.length > 0);
                      return (
                        <span
                          key={item.tag}
                          className={`inline-flex items-center rounded-md border transition-colors overflow-hidden ${
                            isSelected
                              ? 'bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#0F172A] dark:border-[#FAFAFA]'
                              : item.kind === 'real_exam'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:border-rose-400'
                              : item.kind === 'password'
                              ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60 hover:border-[#0369A1]'
                              : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedSpeakingHashtag(prev =>
                                prev.toLowerCase() === item.tag.toLowerCase() ? 'all' : item.tag
                              )
                            }
                            className="text-xs font-medium px-2.5 py-1"
                          >
                            {item.tag} ({item.count})
                          </button>
                          {canBulkRemoveTag && (
                            <button
                              type="button"
                              data-testid={`bulk-remove-hashtag-${item.tag.replace(/^#/, '')}`}
                              disabled={bulkHashtagBusy}
                              onClick={async e => {
                                e.stopPropagation();
                                if (
                                  !window.confirm(
                                    `Tắt / xóa nhanh hashtag "${item.tag}" khỏi tất cả ${removableTests.length} bài trong mục ${meta.name}?`
                                  )
                                ) {
                                  return;
                                }
                                setBulkHashtagBusy(true);
                                try {
                                  await onBulkUpdateTestHashtags(
                                    removableTests.map(t => t.id),
                                    { removeTags: [item.tag], scopeLabel: meta.name }
                                  );
                                  if (selectedSpeakingHashtag.toLowerCase() === item.tag.toLowerCase()) {
                                    setSelectedSpeakingHashtag('all');
                                  }
                                } finally {
                                  setBulkHashtagBusy(false);
                                }
                              }}
                              className="pr-2 pl-0.5 py-1 opacity-75 hover:opacity-100 hover:text-rose-600 dark:hover:text-rose-400"
                              title={`Xóa nhanh ${item.tag} khỏi ${removableTests.length} bài`}
                              aria-label={`Xóa hàng loạt hashtag ${item.tag}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                    {isTeacher && onBulkUpdateTestHashtags && list.length > 0 && (
                      <button
                        type="button"
                        data-testid="toggle-bulk-hashtag-bar-btn"
                        onClick={() => setShowBulkHashtagBar(prev => !prev)}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-md border inline-flex items-center gap-1 transition-colors ${
                          showBulkHashtagBar
                            ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                            : 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60 hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                        }`}
                        title="Bật hoặc tắt nhanh hashtag cho toàn bộ các bài đang hiển thị"
                      >
                        <Hash className="w-3 h-3" />
                        <span>Bật/Tắt Hashtag hàng loạt</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    {isTeacher && onBulkUpdateTestHashtags && list.length > 0 && (
                      <button
                        type="button"
                        data-testid="toggle-bulk-hashtag-bar-btn"
                        onClick={() => setShowBulkHashtagBar(prev => !prev)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-md border bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60 inline-flex items-center gap-1"
                      >
                        <Hash className="w-3 h-3" />
                        <span>Bật/Tắt Hashtag hàng loạt</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {isTeacher && showBulkHashtagBar && onBulkUpdateTestHashtags && finalSkillList.length > 0 && (() => {
              const targetScopeLabel =
                activeSubCatFilter !== 'all'
                  ? resolveSubCatLabel(activeSubCatFilter)
                  : meta.name;
              const targetIds = finalSkillList.map(t => t.id);
              const presetTags = ['#ThiThật', '#DailyZone', '#TeamSắpThi', '#Forecast'];
              const customExisting = availableHashtagFilters
                .map(f => f.tag)
                .filter(tag => {
                  const low = tag.toLowerCase();
                  return low !== '#luyệntậptựdo' && low !== '#cópass' && !presetTags.some(p => p.toLowerCase() === low);
                });
              const allToggleTags = [...presetTags, ...customExisting];
              return (
                <div
                  data-testid="daily-bulk-hashtag-panel"
                  className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                      Bật / Tắt Hashtag cho {finalSkillList.length} bài đang hiển thị ({targetScopeLabel})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBulkHashtagBar(false)}
                      className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                      aria-label="Đóng thanh bật tắt hashtag"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {allToggleTags.map(tag => {
                      const hasTagCount = finalSkillList.filter(t =>
                        (normalizeExamConfig(t).hashtags || []).some(
                          h => String(typeof h === 'string' ? h : (h?.tag || '')).toLowerCase() === String(tag || '').toLowerCase()
                        )
                      ).length;
                      const isMostlyOn = hasTagCount > 0;
                      return (
                        <div
                          key={tag}
                          className="inline-flex items-center rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden text-xs"
                        >
                          <span className="px-2.5 py-1 font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                            {tag} <span className="text-[11px] font-medium text-[#64748B] dark:text-[#A1A1AA] tabular-nums">({hasTagCount}/{finalSkillList.length})</span>
                          </span>
                          {hasTagCount < finalSkillList.length && (
                            <button
                              type="button"
                              disabled={bulkHashtagBusy}
                              data-testid={`bulk-tag-on-${tag.replace(/^#/, '')}`}
                              onClick={async () => {
                                setBulkHashtagBusy(true);
                                try {
                                  await onBulkUpdateTestHashtags(targetIds, {
                                    addTags: [tag],
                                    scopeLabel: targetScopeLabel
                                  });
                                } finally {
                                  setBulkHashtagBusy(false);
                                }
                              }}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold border-l border-[#E2E8F0] dark:border-[#27272A]"
                            >
                              Bật hết
                            </button>
                          )}
                          {isMostlyOn && (
                            <button
                              type="button"
                              disabled={bulkHashtagBusy}
                              data-testid={`bulk-tag-off-${tag.replace(/^#/, '')}`}
                              onClick={async () => {
                                setBulkHashtagBusy(true);
                                try {
                                  await onBulkUpdateTestHashtags(targetIds, {
                                    removeTags: [tag],
                                    scopeLabel: targetScopeLabel
                                  });
                                  if (selectedSpeakingHashtag.toLowerCase() === tag.toLowerCase()) {
                                    setSelectedSpeakingHashtag('all');
                                  }
                                } finally {
                                  setBulkHashtagBusy(false);
                                }
                              }}
                              className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold border-l border-[#E2E8F0] dark:border-[#27272A]"
                            >
                              Tắt hết
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
                    <input
                      type="text"
                      value={bulkHashtagInput}
                      onChange={e => setBulkHashtagInput(e.target.value)}
                      placeholder="Nhập hashtag tùy ý (VD: #IELTS2026, #LopA1)..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                    <button
                      type="button"
                      disabled={bulkHashtagBusy || !bulkHashtagInput.trim()}
                      onClick={async () => {
                        setBulkHashtagBusy(true);
                        try {
                          await onBulkUpdateTestHashtags(targetIds, {
                            addTags: bulkHashtagInput,
                            scopeLabel: targetScopeLabel
                          });
                          setBulkHashtagInput('');
                        } finally {
                          setBulkHashtagBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-semibold"
                    >
                      + Bật cho {finalSkillList.length} bài
                    </button>
                    <button
                      type="button"
                      disabled={bulkHashtagBusy || !bulkHashtagInput.trim()}
                      onClick={async () => {
                        setBulkHashtagBusy(true);
                        try {
                          await onBulkUpdateTestHashtags(targetIds, {
                            removeTags: bulkHashtagInput,
                            scopeLabel: targetScopeLabel
                          });
                          setBulkHashtagInput('');
                        } finally {
                          setBulkHashtagBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-xs font-semibold"
                    >
                      - Tắt ở {finalSkillList.length} bài
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Google Drive-Style Folder Explorer (supports nested custom folders + built-in categories in crisp 1-row list) */}
        {(meta.subCategories.length > 0 || tabCustomFolders.length > 0 || isTeacher) && !focusedMatch && (
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
            {/* Drive Breadcrumb + Create Folder Toolbar */}
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC]/80 dark:bg-[#121215]">
              <div className="flex items-center flex-wrap gap-1 text-xs font-semibold min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSubCatFilter('all');
                    setActiveCustomFolderId('');
                    setActiveDailyFolderFilter('all');
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                    !currentParentId
                      ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8]'
                      : 'text-[#475569] dark:text-[#A1A1AA] hover:bg-slate-200/60 dark:hover:bg-[#27272A]'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5 shrink-0" />
                  <span>{meta.name}</span>
                  <span className="text-[11px] font-medium opacity-80 tabular-nums">({list.length} bài)</span>
                </button>
                {breadcrumbTrail.map((crumb, cIdx) => {
                  const isLast = cIdx === breadcrumbTrail.length - 1;
                  return (
                    <span key={`${crumb.kind}-${crumb.id}`} className="inline-flex items-center gap-1">
                      <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] dark:text-zinc-500 shrink-0" />
                      <button
                        type="button"
                        onClick={() => {
                          if (crumb.kind === 'builtin') {
                            setActiveSubCatFilter(crumb.id);
                            setActiveCustomFolderId('');
                            setActiveDailyFolderFilter('all');
                          } else {
                            setActiveCustomFolderId(crumb.id);
                            setActiveDailyFolderFilter('all');
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                          isLast
                            ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8]'
                            : 'text-[#475569] dark:text-[#A1A1AA] hover:bg-slate-200/60 dark:hover:bg-[#27272A]'
                        }`}
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate max-w-[180px]">{crumb.label}</span>
                      </button>
                    </span>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {currentParentId && (
                  <button
                    type="button"
                    onClick={() => {
                      if (currentCustomFolder) {
                        const pId = String(currentCustomFolder.parentId || '').trim();
                        if (pId && customFolderById.has(pId)) {
                          setActiveCustomFolderId(pId);
                        } else if (pId && builtInIdSet.has(pId)) {
                          setActiveCustomFolderId('');
                          setActiveSubCatFilter(pId);
                        } else {
                          setActiveCustomFolderId('');
                          setActiveSubCatFilter('all');
                        }
                      } else {
                        setActiveSubCatFilter('all');
                      }
                      setActiveDailyFolderFilter('all');
                    }}
                    className="px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] inline-flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
                  </button>
                )}
                {isTeacher && onUpsertDailyFolder && (
                  <button
                    type="button"
                    data-testid="daily-create-folder-btn"
                    onClick={() => {
                      const parentLabel =
                        breadcrumbTrail.length > 0
                          ? breadcrumbTrail[breadcrumbTrail.length - 1].label
                          : meta.name;
                      setCreatingFolderTarget({
                        tabKey,
                        parentId: currentParentId,
                        parentLabel
                      });
                      setNewFolderNameInput('');
                    }}
                    className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{currentParentId ? '+ Thư mục con' : '+ Tạo thư mục'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Inline Create Folder / Subfolder Bar */}
            {isTeacher && creatingFolderTarget && creatingFolderTarget.tabKey === tabKey && (
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  if (savingFolderAction) return;
                  const cleanName = newFolderNameInput.trim();
                  if (!cleanName || !onUpsertDailyFolder) return;
                  setSavingFolderAction(true);
                  try {
                    await onUpsertDailyFolder({
                      tabKey: creatingFolderTarget.tabKey,
                      parentId: creatingFolderTarget.parentId,
                      name: cleanName
                    });
                    setCreatingFolderTarget(null);
                    setNewFolderNameInput('');
                  } finally {
                    setSavingFolderAction(false);
                  }
                }}
                className="px-4 py-3 bg-sky-50/70 dark:bg-sky-950/25 border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center gap-2"
              >
                <FolderPlus className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                <span className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                  Tạo thư mục trong <strong className="text-[#0369A1] dark:text-[#38BDF8]">{creatingFolderTarget.parentLabel}</strong>:
                </span>
                <input
                  type="text"
                  autoFocus
                  data-testid="daily-new-folder-name-input"
                  value={newFolderNameInput}
                  onChange={e => setNewFolderNameInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      setCreatingFolderTarget(null);
                      setNewFolderNameInput('');
                    }
                  }}
                  placeholder="Nhập tên thư mục (VD: DYNAMIC CHART, Tuần 1, Lớp IELTS 6.5...)"
                  className="flex-1 min-w-[220px] px-3 py-1.5 rounded-md bg-white dark:bg-[#09090B] border border-[#0369A1] dark:border-[#38BDF8] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="daily-confirm-create-folder-btn"
                  disabled={!newFolderNameInput.trim() || savingFolderAction}
                  className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> {savingFolderAction ? 'Đang tạo...' : 'Tạo ngay'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolderTarget(null);
                    setNewFolderNameInput('');
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]"
                >
                  Hủy
                </button>
              </form>
            )}

            {/* Google Drive List Rows for Folders */}
            {directChildFolderRows.length > 0 && (
              <div>
                <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#71717A] border-b border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC]/50 dark:bg-[#09090B]/40">
                  <div className="col-span-5">Thư mục ({directChildFolderRows.length})</div>
                  <div className="col-span-3">Nội dung &amp; Quyền xem</div>
                  <div className="col-span-4 text-right">Chức năng</div>
                </div>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                  {directChildFolderRows.map(folderRow => {
                    const subTests = folderRow.tests;
                    const subCount = subTests.length;
                    const isEditingRow = editingSubFolderId === `${folderRow.kind}:${folderRow.id}`;
                    const unionClassIds = Array.from(
                      new Set(subTests.flatMap(t => normalizeExamConfig(t).assignedClassIds || []))
                    );
                    const assignedClsObjs = getAssignedClassNames(unionClassIds, classesDb);
                    const hasW1BulkBtn =
                      isTeacher && tabKey === 'writing_task1' && folderRow.kind === 'builtin' && Boolean(onBulkCreateTests);
                    const hasAssignBtn = isTeacher && subCount > 0 && Boolean(onAssignFolderClasses);

                    const openFolderRow = () => {
                      if (isEditingRow) return;
                      if (folderRow.kind === 'builtin') {
                        setActiveSubCatFilter(folderRow.id);
                        setActiveCustomFolderId('');
                      } else {
                        setActiveCustomFolderId(folderRow.id);
                      }
                      setActiveDailyFolderFilter('all');
                    };

                    const commitRowRename = async () => {
                      const trimmed = String(editingSubFolderLabel || '').trim();
                      setEditingSubFolderId(null);
                      if (!trimmed || trimmed === folderRow.label) return;
                      if (folderRow.kind === 'custom') {
                        await onUpsertDailyFolder?.({
                          id: folderRow.id,
                          tabKey,
                          name: trimmed
                        });
                      } else if (onRenameDailyFolder) {
                        await onRenameDailyFolder({
                          folderId: folderRow.id,
                          label: trimmed === folderRow.defaultLabel ? '' : trimmed
                        });
                      }
                    };

                    return (
                      <div
                        key={`${folderRow.kind}-${folderRow.id}`}
                        onClick={openFolderRow}
                        className="group px-4 py-2.5 flex flex-col sm:grid sm:grid-cols-12 sm:items-center gap-2 sm:gap-3 hover:bg-slate-50 dark:hover:bg-[#232329] cursor-pointer transition-colors"
                      >
                        {/* Col 1: Folder Icon + Name */}
                        <div className="sm:col-span-5 flex items-center gap-3 min-w-0">
                          <Folder className="w-5 h-5 text-amber-500 dark:text-amber-400 fill-amber-500/20 shrink-0" />
                          {isEditingRow ? (
                            <div className="flex items-center gap-1 flex-1 min-w-0" onClick={e => e.stopPropagation()}>
                              <input
                                type="text"
                                autoFocus
                                value={editingSubFolderLabel}
                                onChange={e => setEditingSubFolderLabel(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') commitRowRename();
                                  if (e.key === 'Escape') setEditingSubFolderId(null);
                                }}
                                className="w-full min-w-0 px-2.5 py-1 rounded-md bg-white dark:bg-[#09090B] border border-[#0369A1] dark:border-[#38BDF8] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={commitRowRename}
                                className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                                title="Lưu tên"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSubFolderId(null)}
                                className="p-1.5 rounded-md bg-slate-200 dark:bg-[#27272A] text-[#475569] dark:text-[#D4D4D8] shrink-0"
                                title="Hủy"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="min-w-0 flex-1 flex items-center gap-2">
                              <span
                                className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] group-hover:text-[#0369A1] dark:group-hover:text-[#38BDF8] truncate transition-colors"
                                title={folderRow.label}
                              >
                                {folderRow.label}
                              </span>
                              <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
                            </div>
                          )}
                        </div>

                        {/* Col 2: Counts & Visibility */}
                        <div className="sm:col-span-3 flex flex-wrap items-center gap-1.5 text-xs text-[#475569] dark:text-[#A1A1AA]">
                          <span className="font-semibold tabular-nums">
                            {subCount > 0 ? `${subCount} bài` : 'Trống'}
                          </span>
                          {folderRow.childFolderCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#27272A] text-[11px] font-medium tabular-nums">
                              {folderRow.childFolderCount} thư mục con
                            </span>
                          )}
                          {subCount > 0 && (
                            assignedClsObjs.length === 0 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                                <Globe className="w-3 h-3" /> Tất cả
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] truncate max-w-[120px]">
                                {assignedClsObjs.map(c => c.name).join(', ')}
                              </span>
                            )
                          )}
                        </div>

                        {/* Col 3: Direct Actions */}
                        <div
                          className="sm:col-span-4 flex flex-wrap items-center sm:justify-end gap-1.5"
                          onClick={e => e.stopPropagation()}
                        >
                          {hasW1BulkBtn && (
                            <button
                              type="button"
                              data-testid={`w1-folder-bulk-ai-${folderRow.id}`}
                              onClick={() => {
                                setActiveSubCatFilter(folderRow.id);
                                setActiveCustomFolderId('');
                                setBulkWritingModalState({
                                  open: true,
                                  mode: 'task1',
                                  task1SubCategory: folderRow.id,
                                  listeningSubCategory: 'listening_shw',
                                  customFolderId: '',
                                  showHistory: false
                                });
                              }}
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                              title={`Tạo AI hàng loạt vào ${folderRow.label}`}
                            >
                              <Wand2 className="w-3 h-3 text-[#0369A1] dark:text-[#38BDF8]" /> + AI
                            </button>
                          )}
                          {isTeacher && onUpsertDailyFolder && (
                            <button
                              type="button"
                              data-testid={`create-subfolder-btn-${folderRow.id}`}
                              onClick={() => {
                                setCreatingFolderTarget({
                                  tabKey,
                                  parentId: folderRow.id,
                                  parentLabel: folderRow.label
                                });
                                setNewFolderNameInput('');
                              }}
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#475569] dark:text-[#D4D4D8] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                              title={`Tạo thư mục con bên trong "${folderRow.label}"`}
                            >
                              <FolderPlus className="w-3 h-3" /> Thư mục con
                            </button>
                          )}
                          {hasAssignBtn && (
                            <button
                              type="button"
                              onClick={() =>
                                setBulkFolderAssignTarget({
                                  label: `${meta.name} / ${folderRow.label}`,
                                  testIds: subTests.map(t => t.id),
                                  initialClassIds: unionClassIds
                                })
                              }
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                              title={`Giao toàn bộ ${subCount} bài trong "${folderRow.label}" cho lớp`}
                            >
                              <Share2 className="w-3 h-3" /> Giao bài
                            </button>
                          )}
                          {isTeacher && folderRow.kind === 'custom' && onUpsertDailyFolder && (
                            <button
                              type="button"
                              data-testid={`move-folder-btn-${folderRow.id}`}
                              onClick={() =>
                                setMovingFolderTarget({
                                  id: folderRow.id,
                                  tabKey,
                                  name: folderRow.label,
                                  parentId: String(folderRow.parentId || '').trim(),
                                  subCategories: meta.subCategories,
                                  tabName: meta.name
                                })
                              }
                              className="p-1.5 rounded-md text-[#64748B] dark:text-zinc-400 hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:bg-slate-200/70 dark:hover:bg-[#27272A] transition-colors"
                              title={`Di chuyển thư mục "${folderRow.label}"`}
                            >
                              <FolderInput className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isTeacher && (folderRow.kind === 'custom' ? onUpsertDailyFolder : onRenameDailyFolder) && (
                            <button
                              type="button"
                              data-testid={`rename-folder-btn-${folderRow.id}`}
                              onClick={() => {
                                setEditingSubFolderId(`${folderRow.kind}:${folderRow.id}`);
                                setEditingSubFolderLabel(folderRow.label);
                              }}
                              className="p-1.5 rounded-md text-[#64748B] dark:text-zinc-400 hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:bg-slate-200/70 dark:hover:bg-[#27272A] transition-colors"
                              title={`Đổi tên thư mục "${folderRow.label}"`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isTeacher && folderRow.kind === 'custom' && onDeleteDailyFolder && (
                            <button
                              type="button"
                              data-testid={`delete-folder-btn-${folderRow.id}`}
                              onClick={() => {
                                if (window.confirm(`Xóa thư mục "${folderRow.label}"? (Các bài tập bên trong sẽ được giữ lại và đưa lên thư mục cha)`)) {
                                  if (activeCustomFolderId === folderRow.id) setActiveCustomFolderId('');
                                  onDeleteDailyFolder(folderRow.id);
                                }
                              }}
                              className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              title={`Xóa thư mục "${folderRow.label}"`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {isSuperHomeworkTab && dailyFolderOptions.length > 0 && !focusedMatch && (
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" />
                Thư mục con / Bộ bài ({dailyFolderOptions.length})
              </p>
              {selectedDailyFolder !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveDailyFolderFilter('all')}
                  className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                >
                  Xem tất cả ({subFilteredList.length} bài)
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {dailyFolderOptions.map(option => {
                const isSelected = selectedDailyFolder === option.folderKey;
                const isEditingChild = editingChildFolderKey === option.folderKey;
                const folderTests = subFilteredList.filter(test => {
                  const fn = getDailyFolderName(test);
                  const sc = normalizeExamConfig(test).dailySubCategory;
                  const fk = `${sc}:${fn ? fn.normalize('NFKC').toLocaleLowerCase() : '__unfiled__'}`;
                  return fk === option.folderKey;
                });
                const subLabel = resolveSubCatLabel(option.subCategory);
                const fLabel = option.folderName
                  ? `${activeSubCatFilter === 'all' ? `${subLabel} • ` : ''}${option.folderName}`
                  : `Chưa xếp thư mục${activeSubCatFilter === 'all' ? ` • ${subLabel}` : ''}`;
                const unionIds = Array.from(new Set(folderTests.flatMap(t => normalizeExamConfig(t).assignedClassIds || [])));

                const commitChildRename = async () => {
                  const nextName = String(editingChildFolderName || '').trim();
                  setEditingChildFolderKey(null);
                  if (!onRenameDailyFolder) return;
                  if (nextName === String(option.folderName || '').trim()) return;
                  await onRenameDailyFolder({
                    subCategory: option.subCategory,
                    oldFolderName: option.folderName || '',
                    newFolderName: nextName,
                    testIds: folderTests.map(t => t.id)
                  });
                  if (isSelected) {
                    const nextKey = `${option.subCategory}:${nextName ? nextName.normalize('NFKC').toLocaleLowerCase() : '__unfiled__'}`;
                    setActiveDailyFolderFilter(nextKey);
                  }
                };

                return (
                  <div
                    key={option.folderKey}
                    className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-sky-50/80 dark:bg-sky-950/35 border-[#0369A1] dark:border-[#38BDF8]'
                        : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600'
                    }`}
                  >
                    {isEditingChild ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0" onClick={e => e.stopPropagation()}>
                        <input
                          type="text"
                          autoFocus
                          value={editingChildFolderName}
                          onChange={e => setEditingChildFolderName(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') commitChildRename();
                            if (e.key === 'Escape') setEditingChildFolderKey(null);
                          }}
                          placeholder="Nhập tên thư mục con..."
                          className="w-full min-w-0 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#0369A1] dark:border-[#38BDF8] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={commitChildRename}
                          className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                          title="Lưu tên"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingChildFolderKey(null)}
                          className="p-1.5 rounded-md bg-slate-200 dark:bg-[#27272A] text-[#475569] dark:text-[#D4D4D8] shrink-0"
                          title="Hủy"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setActiveDailyFolderFilter(isSelected ? 'all' : option.folderKey)}
                          className="flex items-center gap-2 text-left min-w-0 flex-1"
                        >
                          {isSelected ? (
                            <FolderOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                          ) : (
                            <Folder className="w-4 h-4 text-[#475569] dark:text-[#A1A1AA] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate" title={fLabel}>
                              {fLabel}
                            </p>
                            <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] tabular-nums">{option.count} bài</p>
                          </div>
                        </button>

                        {isTeacher && (
                          <div className="flex items-center gap-1 shrink-0">
                            {onRenameDailyFolder && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setEditingChildFolderKey(option.folderKey);
                                  setEditingChildFolderName(option.folderName || '');
                                }}
                                className="p-1.5 rounded-md text-[#64748B] dark:text-zinc-500 hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:bg-slate-200/70 dark:hover:bg-[#27272A] transition-colors"
                                title="Đổi tên thư mục con"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {folderTests.length > 0 && onAssignFolderClasses && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setBulkFolderAssignTarget({
                                    label: fLabel,
                                    testIds: folderTests.map(t => t.id),
                                    initialClassIds: unionIds
                                  });
                                }}
                                className="px-2 py-1 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                                title={`Giao toàn bộ ${folderTests.length} bài trong thư mục này cho lớp`}
                              >
                                <Share2 className="w-3 h-3 shrink-0" /> Giao lớp
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {isWritingTask2Tab && !focusedMatch && (
          <WritingTask2FilterBar
            list={list}
            selectedTopic={selectedWritingTask2Topic}
            selectedQuestionType={selectedWritingTask2QuestionType}
            onSelectTopic={topic => setWritingTask2Filter(prev => ({ ...prev, topic }))}
            onSelectQuestionType={questionType => setWritingTask2Filter(prev => ({ ...prev, questionType }))}
          />
        )}

        {focusedMatch && onClearFocusedTest && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/60">
            <span className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8]">
              Đang hiển thị bài tập từ thông báo
            </span>
            <button
              type="button"
              onClick={onClearFocusedTest}
              className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
            >
              ← Xem tất cả bài {meta.name} ({list.length})
            </button>
          </div>
        )}

              {isTeacher && importWarningCount > 0 && !focusedMatch && (
                <div
                  data-testid="daily-import-warnings-banner"
                  className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/70"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      Có {importWarningCount} đề tạo hàng loạt cần rà soát lại (lỗi đọc AI / thiếu ảnh biểu đồ). Bấm Sửa &amp; Lưu để tắt cảnh báo.
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="daily-filter-import-warnings-btn"
                    onClick={() => setOnlyImportWarnings(prev => !prev)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors shrink-0 ${
                      activeOnlyImportWarnings
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white dark:bg-[#18181B] text-amber-800 dark:text-amber-200 border-amber-400 dark:border-amber-600 hover:bg-amber-100 dark:hover:bg-amber-950/60'
                    }`}
                  >
                    {activeOnlyImportWarnings ? '← Xem tất cả đề' : `Lọc ${importWarningCount} đề bị lỗi`}
                  </button>
                </div>
              )}
              {finalSkillList.length > 24 && (
                <ListPaginationBar
                  currentPage={paginatedSkillCards.safePage}
                  totalItems={finalSkillList.length}
                  pageSize={24}
                  onPageChange={setActiveSkillPage}
                  itemLabel="bài tập"
                />
              )}

              {finalSkillList.length === 0 ? (
                isStudentFolderFirstRoot ? (
                  <div
                    data-testid="daily-student-folder-prompt"
                    className="bg-white dark:bg-[#18181B] border border-dashed border-[#CBD5E1] dark:border-[#27272A] rounded-lg px-5 py-6 text-center space-y-2.5"
                  >
                    <p className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                      Chọn một thư mục phía trên để mở bài tập tương ứng
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-md mx-auto">
                      Hoặc bấm nút <strong>Tìm kiếm</strong> ở góc trên để xem và lọc toàn bộ {list.length} bài tập.
                    </p>
                  </div>
                ) : (
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-8 text-center space-y-2">
                  <IconComp className="w-8 h-8 mx-auto text-[#475569] dark:text-[#A1A1AA]" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    {trimmedSkillSearch
                      ? `Không tìm thấy bài tập khớp với "${skillSearchQuery.trim()}"`
                      : activeCompletionFilter === 'todo'
                      ? 'Bạn đã hoàn thành hết các bài tập trong mục này!'
                      : activeCompletionFilter === 'done'
                      ? 'Bạn chưa hoàn thành bài tập nào trong mục này'
                      : selectedSpeakingHashtag !== 'all'
                      ? `Chưa có bài ${actualSkill.toUpperCase()} nào gắn nhãn ${selectedSpeakingHashtag}`
                      : isWritingTask2Tab && selectedWritingTask2Topic !== 'all'
                      ? `Chưa có bài Writing Task 2 thuộc chủ đề ${DAILY_WRITING_T2_TOPICS.find(topic => topic.id === selectedWritingTask2Topic)?.label || 'chưa gắn chủ đề'}`
                      : isWritingTask2Tab && selectedWritingTask2QuestionType !== 'all'
                      ? `Chưa có bài Writing Task 2 thuộc dạng ${DAILY_WRITING_T2_QUESTION_TYPES.find(type => type.id === selectedWritingTask2QuestionType)?.label || 'chưa chọn dạng bài'}`
                      : isSuperHomeworkTab && selectedDailyFolder !== 'all'
                      ? `Chưa có bài nào trong thư mục ${dailyFolderOptions.find(option => option.folderKey === selectedDailyFolder)?.folderName || 'chưa xếp thư mục'}`
                      : activeSubCatFilter !== 'all'
                      ? `Chưa có bài tập nào trong mục ${resolveSubCatLabel(activeSubCatFilter)}`
                      : `Chưa có bài tập ${meta.name} nào`}
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-md mx-auto">
                    {trimmedSkillSearch || activeCompletionFilter !== 'all' || selectedSpeakingHashtag !== 'all' || activeSubCatFilter !== 'all' || (isSuperHomeworkTab && selectedDailyFolder !== 'all') || (isWritingTask2Tab && (selectedWritingTask2Topic !== 'all' || selectedWritingTask2QuestionType !== 'all'))
                      ? 'Bấm đặt lại bộ lọc để xem toàn bộ danh sách bài tập.'
                      : isTeacher
                      ? 'Bấm nút Tạo Bài ở góc trên phải để đăng bài tập mới.'
                      : 'Chưa có bài tập nào được mở trong mục này.'}
                  </p>
                  {(trimmedSkillSearch || activeCompletionFilter !== 'all' || selectedSpeakingHashtag !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSkillSearchQuery('');
                        setActiveCompletionFilter('all');
                        setSelectedSpeakingHashtag('all');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                    >
                      Xóa bộ lọc
                    </button>
                  )}
                </div>
                )
              ) : (
                <>
                {/* Google Drive-Style Single-Row Exercise List */}
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
                  <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#71717A] border-b border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC]/80 dark:bg-[#121215]">
                    <div className="col-span-5">Tên bài tập ({finalSkillList.length})</div>
                    <div className="col-span-3">Phân loại &amp; Trạng thái</div>
                    <div className="col-span-4 text-right">Chức năng</div>
                  </div>
                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                  {paginatedSkillCards.pageItems.map(test => {
                    const cfg = normalizeExamConfig(test);
                    const schedule = evaluateTestSchedule(cfg, serverNowMs);
                    const myTestAttempts = myAttempts.filter(a => a.testId === test.id);
                    const usedCount = myTestAttempts.length;
                    const latestMyAttempt = myTestAttempts[0] || null;
                    const isExhausted = cfg.maxAttempts > 0 && usedCount >= cfg.maxAttempts;
                    const isLocked = isExhausted || (!isTeacher && schedule.lockedBySchedule);
                    const hasExamPass = Boolean(cfg.hasExamPassword || cfg.examPassword);
                    const isPassUnlocked = isTeacher || !hasExamPass || Boolean(examUnlockTokens?.[test.id]);
                    const subCatLabel = resolveSubCatLabel(cfg.dailySubCategory);
                    const lockText = isExhausted
                      ? 'Đã hết lượt'
                      : schedule.notYetOpen
                      ? `Mở lúc ${formatViDateTime(schedule.openAt)}`
                      : 'Đã hết hạn';
                    const qCount =
                      actualSkill === 'listening'
                        ? countExamQuestionSlots(test.listening?.questions)
                        : actualSkill === 'reading'
                        ? countExamQuestionSlots(test.reading?.questions)
                        : 1;
                    const subCountLabel =
                      actualSkill === 'listening'
                        ? `${getListeningTracks(test.listening).length} Part · ${qCount} câu`
                        : actualSkill === 'reading'
                        ? `${getReadingPassages(test.reading).length} Passage · ${qCount} câu`
                        : cfg.writingTaskScope === 'task1'
                        ? 'W1 · ≥150 từ'
                        : cfg.writingTaskScope === 'task2'
                        ? 'W2 · ≥250 từ'
                        : 'W1 & W2';
                    const latestScoreObj =
                      actualSkill === 'listening'
                        ? latestMyAttempt?.scores?.listening
                        : actualSkill === 'reading'
                        ? latestMyAttempt?.scores?.reading
                        : null;
                    const importIssue = isTeacher ? detectTestImportIssue(test) : { hasIssue: false };
                    const assignedClasses = getAssignedClassNames(cfg.assignedClassIds, classesDb);
                    const topicLabel = isWritingTask2Tab
                      ? DAILY_WRITING_T2_TOPICS.find(topic => topic.id === getTask2Topic(test))?.label
                      : '';
                    const questionTypeLabel = isWritingTask2Tab
                      ? DAILY_WRITING_T2_QUESTION_TYPES.find(qt => qt.id === getTask2QuestionType(test))?.label
                      : '';

                    return (
                      <div
                        key={test.id}
                        className={`px-4 py-3 flex flex-col md:grid md:grid-cols-12 md:items-center gap-2.5 md:gap-3 hover:bg-slate-50 dark:hover:bg-[#232329] transition-colors ${
                          focusedMatch?.id === test.id ? 'bg-sky-50/50 dark:bg-sky-950/20' : ''
                        }`}
                      >
                        {/* Col 1: Doc Icon + Test Title + Compact Inline Meta */}
                        <div className="md:col-span-5 flex items-start gap-3 min-w-0">
                          <span className="mt-0.5 w-6 h-6 rounded bg-sky-100 dark:bg-sky-950/70 text-[#0369A1] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                            {actualSkill === 'listening' ? (
                              <Headphones className="w-3.5 h-3.5" />
                            ) : actualSkill === 'reading' ? (
                              <BookOpen className="w-3.5 h-3.5" />
                            ) : (
                              <FileText className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h2
                                className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate max-w-full"
                                title={test.title}
                              >
                                {test.title}
                              </h2>
                              {isTeacher && cfg.visibility === 'private' && (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60 inline-flex items-center gap-1 shrink-0">
                                  <EyeOff className="w-3 h-3" /> Đang ẩn
                                </span>
                              )}
                              {hasExamPass && (
                                <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 inline-flex items-center gap-1 shrink-0">
                                  <KeyRound className="w-3 h-3" />
                                  {isTeacher ? (cfg.examPassword || 'Pass') : isPassUnlocked ? 'Đã mở' : 'Pass Team'}
                                </span>
                              )}
                            </div>

                            {renderTestHashtagPills(test, {
                              onSelectTag: nextTag =>
                                setSelectedSpeakingHashtag(prev =>
                                  prev.toLowerCase() === nextTag.toLowerCase() ? 'all' : nextTag
                                )
                            })}

                            {importIssue.hasIssue && (
                              <div
                                data-testid={`daily-card-import-warning-${test.id}`}
                                className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 text-[11px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
                              >
                                <span className="font-semibold inline-flex items-center gap-1 min-w-0 truncate">
                                  <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
                                  <span className="truncate">
                                    {importIssue.reason || 'Lỗi nhập tự động — cần kiểm tra'}
                                    {importIssue.sourceFile ? ` · File gốc: ${importIssue.sourceFile}` : ''}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenSkillBuilder?.(actualSkill, test)}
                                  className="px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0"
                                >
                                  Sửa ngay
                                </button>
                              </div>
                            )}

                            {latestMyAttempt && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-semibold text-[#0369A1] dark:text-[#38BDF8] tabular-nums">
                                  {isDailyReadingRawOnlyAttempt(latestMyAttempt) || actualSkill === 'reading'
                                    ? (() => {
                                        const dr = getDailyReadingRawStats(latestMyAttempt);
                                        return `Lần #${usedCount}: ${dr.fullLabel} · ${formatDurationVi(latestMyAttempt.durationSeconds)}`;
                                      })()
                                    : latestScoreObj && latestScoreObj.total > 0
                                    ? `Lần #${usedCount}: Band ${latestScoreObj.band ?? latestMyAttempt.overallBand ?? 0} (${latestScoreObj.raw}/${latestScoreObj.total}) · ${formatDurationVi(latestMyAttempt.durationSeconds)}`
                                    : latestMyAttempt.teacherGraded
                                    ? `Lần #${usedCount}: Band ${latestMyAttempt.overallBand} · ${formatDurationVi(latestMyAttempt.durationSeconds)}`
                                    : `Lần #${usedCount}: Đang chấm · ${formatDurationVi(latestMyAttempt.durationSeconds)}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenResult?.(latestMyAttempt.id)}
                                  className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] underline"
                                >
                                  Xem bài
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Col 2: Category, Duration, Class & Schedule */}
                        <div className="md:col-span-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`font-medium px-2 py-0.5 rounded tabular-nums ${meta.bg} ${meta.color}`}>
                            {subCatLabel || actualSkill.toUpperCase()} • {cfg.durations[actualSkill]}p
                          </span>
                          <span className="font-medium px-1.5 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]">
                            {subCountLabel}
                          </span>
                          {isWritingTask2Tab && topicLabel && (
                            <span className="font-medium px-1.5 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] truncate max-w-[120px]">
                              {topicLabel}
                            </span>
                          )}
                          {isWritingTask2Tab && questionTypeLabel && (
                            <span className="font-medium px-1.5 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] truncate max-w-[120px]">
                              {questionTypeLabel}
                            </span>
                          )}
                          {assignedClasses.map(cls => (
                            <span
                              key={cls.id}
                              className="font-medium px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/50"
                            >
                              Team {cls.name}
                            </span>
                          ))}
                          {cfg.scheduleMode !== 'flexible' && (
                            <span className={`px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${
                              schedule.lockedBySchedule
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                            }`}>
                              <Clock className="w-3 h-3" />
                              {schedule.lockedBySchedule
                                ? (schedule.notYetOpen ? `Mở ${formatViDateTime(schedule.openAt)}` : 'Hết hạn')
                                : `Hạn ${formatViDateTime(schedule.dueAt)}`}
                            </span>
                          )}
                        </div>

                        {/* Col 3: Direct Action Buttons (Làm thử / Bắt đầu · Giao bài · Chuyển thư mục · Sửa · Xóa) */}
                        <div className="md:col-span-4 flex flex-wrap items-center md:justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => guardSingleSkillStart(test.id)}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                              isLocked
                                ? 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] cursor-not-allowed'
                                : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                            }`}
                          >
                            {isLocked ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : !isPassUnlocked ? (
                              <KeyRound className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current" />
                            )}
                            <span>
                              {isLocked
                                ? lockText
                                : !isPassUnlocked
                                ? 'Nhập Pass'
                                : isTeacher
                                ? 'Làm thử'
                                : usedCount > 0
                                ? `Làm Lại (#${usedCount + 1})`
                                : 'Bắt Đầu Làm Bài'}
                            </span>
                          </button>

                          {isTeacher && (
                            <>
                              {onAssignFolderClasses && (
                                <button
                                  type="button"
                                  data-testid={`daily-toggle-privacy-btn-${test.id}`}
                                  onClick={() => {
                                    if (cfg.visibility === 'private') {
                                      setBulkFolderAssignTarget({
                                        label: test.title,
                                        testIds: [test.id],
                                        initialClassIds: cfg.assignedClassIds || []
                                      });
                                    } else {
                                      onAssignFolderClasses([test.id], {
                                        visibility: 'private',
                                        mode: 'keep',
                                        notify: false,
                                        folderLabel: test.title
                                      });
                                    }
                                  }}
                                  className={`px-2 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                                    cfg.visibility === 'private'
                                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-950/70'
                                      : 'bg-white dark:bg-[#09090B] text-[#0369A1] dark:text-[#38BDF8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                                  }`}
                                  title={
                                    cfg.visibility === 'private'
                                      ? 'Mở & Giao bài cho lớp'
                                      : 'Chuyển sang Chỉ mình tôi (ẩn với HS)'
                                  }
                                >
                                  {cfg.visibility === 'private' ? (
                                    <>
                                      <Share2 className="w-3.5 h-3.5" />
                                      <span>Giao bài</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" />
                                      <span>Ẩn</span>
                                    </>
                                  )}
                                </button>
                              )}
                              {onMoveTestsToDailyFolder && (
                                <button
                                  type="button"
                                  data-testid={`daily-move-test-btn-${test.id}`}
                                  onClick={() =>
                                    setMoveTestTarget({
                                      test,
                                      tabKey,
                                      subCategories: meta.subCategories,
                                      tabName: meta.name
                                    })
                                  }
                                  className="p-1.5 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0369A1] dark:hover:text-[#38BDF8] transition-colors"
                                  title="Chuyển vào thư mục khác"
                                >
                                  <FolderInput className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenSkillBuilder?.(actualSkill, test)}
                                className="p-1.5 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0369A1] dark:hover:text-[#38BDF8] transition-colors"
                                title="Chỉnh sửa bài tập này"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              {onDeleteTest && (
                                <button
                                  type="button"
                                  data-testid={`daily-delete-test-btn-${test.id}`}
                                  onClick={() => onDeleteTest(test)}
                                  className="p-1.5 rounded-md bg-white dark:bg-[#09090B] border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                  title="Xóa bài tập này"
                                  aria-label={`Xóa ${test.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  </div>
                </div>
                {finalSkillList.length > 24 && (
                  <ListPaginationBar
                    currentPage={paginatedSkillCards.safePage}
                    totalItems={finalSkillList.length}
                    pageSize={24}
                    onPageChange={setActiveSkillPage}
                    itemLabel="bài tập"
                  />
                )}
                </>
              )}
        {renderSingleSkillLeaderboard(actualSkill)}
      </div>
    );
  };

  return (
    <>
    <div
      className="apple-view-enter min-h-[calc(100vh-4rem)] bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
      onAnimationEnd={e => {
        if (e.currentTarget === e.target) {
          e.currentTarget.classList.remove('apple-view-enter');
        }
      }}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* LEFT SIDEBAR */}
        <aside className="lg:w-64 shrink-0">
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 flex flex-col justify-between gap-4 lg:sticky lg:top-20">
            <div className="space-y-3.5">
              {/* Brand lockup with Ms. Như Brand Avatar */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={BRAND_INFO.avatarUrl}
                    alt={BRAND_INFO.shortName}
                    className="w-9 h-9 rounded-full object-cover border border-[#E2E8F0] dark:border-[#27272A] bg-white shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="block font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] leading-tight">
                      DAILY ZONE
                    </span>
                    <span className="block text-xs font-medium text-[#475569] dark:text-[#A1A1AA] truncate">
                      Bài tập theo Team
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpenMobile(v => !v)}
                  className="lg:hidden px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8]"
                >
                  Menu
                </button>
              </div>

              <div className={`${sidebarOpenMobile ? 'block' : 'hidden'} lg:block space-y-1.5`}>
                {isTeacher && onBackToTeacherDashboard && (
                  <button
                    type="button"
                    onClick={onBackToTeacherDashboard}
                    className="w-full px-3 py-2 rounded-md text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-slate-100 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] flex items-center gap-2 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>Quay Lại Quản Trị GV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenFullExamCatalog}
                  className="w-full px-3 py-2 rounded-md text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100/70 dark:hover:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60 flex items-center gap-2 transition-colors"
                >
                  {isTeacher ? <BookOpen className="w-3.5 h-3.5 shrink-0" /> : <ArrowLeft className="w-3.5 h-3.5 shrink-0" />}
                  <span>Thực Chiến Thi Thật 4KN</span>
                </button>

                <div className="h-px bg-[#E2E8F0] dark:bg-[#27272A] my-2" />

                {navItems.map(item => {
                  const IconComp = item.icon;
                  const isActive =
                    activeTab === item.id ||
                    (item.id === 'forecast' && ['speaking', 'speaking_daily', 'speaking_exam_room'].includes(activeTab));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onChangeTab?.(item.id);
                        setSidebarOpenMobile(false);
                      }}
                      className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60'
                          : 'text-[#334155] dark:text-[#D4D4D8] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <IconComp className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-md tabular-nums ${
                        isActive
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                          : 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                      }`}>
                        {item.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Compact Speaking Stats & Teacher Actions */}
            <div className={`${sidebarOpenMobile ? 'block' : 'hidden'} lg:block pt-3.5 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-3`}>
              <div className="overflow-hidden rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-2 gap-px">
                <div className="bg-[#F8FAFC] dark:bg-[#09090B] px-2.5 py-2 text-center">
                  <p className="text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA]">Lượt nói</p>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">
                    {mySpeakingAttempts.length}
                  </p>
                </div>
                <div className="bg-[#F8FAFC] dark:bg-[#09090B] px-2.5 py-2 text-center">
                  <p className="text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA]">Band cao nhất</p>
                  <p className="text-sm font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums mt-0.5">
                    {bestSpeakingBand !== null ? bestSpeakingBand : '--'}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-center text-[#475569] dark:text-[#A1A1AA]">
                Ms. Như duyệt &amp; chấm
              </p>

              {isTeacher && (
                <div className="space-y-2">
                  {onBulkCreateTests && (
                    <button
                      type="button"
                      data-testid="sidebar-open-bulk-writing-ai-btn"
                      onClick={() =>
                        setBulkWritingModalState({
                          open: true,
                          mode:
                            activeTab === 'reading'
                              ? 'reading'
                              : activeTab === 'listening'
                              ? 'listening'
                              : activeTab === 'writing_task1'
                              ? 'task1'
                              : 'task2',
                          task1SubCategory:
                            activeTab === 'writing_task1' && activeSubCatFilter !== 'all'
                              ? activeSubCatFilter
                              : 'w1_dynamic',
                          readingSubCategory:
                            activeTab === 'reading' && activeSubCatFilter !== 'all'
                              ? activeSubCatFilter
                              : 'shw_1',
                          listeningSubCategory:
                            activeTab === 'listening' && activeSubCatFilter !== 'all'
                              ? activeSubCatFilter
                              : 'listening_shw',
                          customFolderId: activeCustomFolderId || '',
                          showHistory: false
                        })
                      }
                      className="w-full py-2 px-3 rounded-md bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5 shrink-0" /> Tạo Đề Hàng Loạt (PDF/AI)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (activeTab === 'writing_task1') {
                        onOpenSkillBuilder?.('writing', null, { writingTaskScope: 'task1', dailySubCategory: 'w1_map' });
                      } else if (activeTab === 'writing_task2') {
                        onOpenSkillBuilder?.('writing', null, { writingTaskScope: 'task2', dailySubCategory: 'w2_essay' });
                      } else if (activeTab === 'listening' || activeTab === 'reading') {
                        onOpenSkillBuilder?.(activeTab);
                      } else {
                        onOpenSkillBuilder?.('speaking');
                      }
                    }}
                    className="w-full py-2 px-3 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tạo Bài Daily Mới
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* MAIN WORKSPACE */}
        <main
          key={`skill-hub-tab-${activeTab}`}
          className="apple-view-enter flex-1 min-w-0 space-y-6"
          onAnimationEnd={e => {
            if (e.currentTarget === e.target) {
              e.currentTarget.classList.remove('apple-view-enter');
            }
          }}
        >
          {isTeacher && onAssignFolderClasses && singleSkillTests.length > 0 && (
            <div className="rounded-lg bg-white dark:bg-[#18181B] border border-amber-300/80 dark:border-amber-700/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Quản Lý Kho Daily Zone ({singleSkillTests.length} bài tập)</span>
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  Tạm ẩn toàn bộ hoặc mở lại cho học sinh theo từng thư mục.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="daily-zone-set-all-private-btn"
                  onClick={() => {
                    if (!window.confirm(`Ẩn toàn bộ ${singleSkillTests.length} bài tập Daily Zone sang chế độ "Chỉ mình tôi" (giữ nguyên danh sách lớp đã giao)?`)) {
                      return;
                    }
                    onAssignFolderClasses(
                      singleSkillTests.map(t => t.id),
                      {
                        visibility: 'private',
                        mode: 'keep',
                        notify: false,
                        folderLabel: 'Toàn bộ Daily Zone'
                      }
                    );
                  }}
                  className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Bật Tất Cả Thành Chỉ Mình Tôi ({singleSkillTests.length})</span>
                </button>
                <button
                  type="button"
                  data-testid="daily-zone-set-all-public-btn"
                  onClick={() => {
                    if (!window.confirm(`Mở hiển thị lại toàn bộ ${singleSkillTests.length} bài tập Daily Zone cho học sinh (giữ nguyên phân lớp hiện tại)?`)) {
                      return;
                    }
                    onAssignFolderClasses(
                      singleSkillTests.map(t => t.id),
                      {
                        visibility: 'public',
                        publish: true,
                        mode: 'keep',
                        notify: false,
                        folderLabel: 'Toàn bộ Daily Zone'
                      }
                    );
                  }}
                  className="px-3 py-1.5 rounded-md bg-sky-50 hover:bg-[#0369A1] text-[#0369A1] hover:text-white dark:bg-sky-950/50 dark:text-[#38BDF8] dark:hover:bg-[#0284C7] dark:hover:text-white border border-sky-200 dark:border-sky-800/60 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Mở Tất Cả Cho Học Sinh</span>
                </button>
              </div>
            </div>
          )}
          {!isTeacher && (
            <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#334155] dark:text-[#D4D4D8] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {studentHasVip
                    ? `Daily Zone miễn phí · Đang bật IELTS VIP (${activeAccessExpiryText})`
                    : 'Daily Zone mở miễn phí cho học viên · Làm lại nhiều lần'}
                </span>
              </span>
              {!studentHasVip && (
                <button
                  type="button"
                  onClick={() => openSkillPassCheckout('aieo_vip')}
                  className="px-3 py-1.5 rounded-md bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#09090B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-500" />
                  <span>Nâng cấp IELTS VIP ({formatVndCurrency(payCfg.aieoVipPrice)}/tháng)</span>
                </button>
              )}
            </div>
          )}
          {['speaking', 'speaking_daily', 'speaking_exam_room', 'forecast'].includes(activeTab) ? (() => {
            const activeSpeakingList =
              forecastTests.length > 0
                ? forecastTests
                : speakingTests;
            const featuredSpeakingTest = activeSpeakingList[0] || null;
            const featuredSpMeta = featuredSpeakingTest ? normalizeSpeakingSection(featuredSpeakingTest.speaking) : null;
            const focusedSpeakingMatch = focusedTestId ? activeSpeakingList.find(t => t.id === focusedTestId) : null;
            const displayedSpeakingList = focusedSpeakingMatch ? [focusedSpeakingMatch] : activeSpeakingList;
            const featuredSchedule = featuredSpeakingTest ? evaluateTestSchedule(featuredSpeakingTest, serverNowMs) : null;
            const featuredUsedCount = featuredSpeakingTest ? myAttempts.filter(a => a.testId === featuredSpeakingTest.id).length : 0;
            const featuredCfg = featuredSpeakingTest ? normalizeExamConfig(featuredSpeakingTest) : null;
            const featuredExhausted = Boolean(featuredCfg && featuredCfg.maxAttempts > 0 && featuredUsedCount >= featuredCfg.maxAttempts);
            const featuredLocked = featuredExhausted || Boolean(!isTeacher && featuredSchedule?.lockedBySchedule);

            return (
            <>
              {/* Structured 3-Part Speaking Zone (Folder Explorer + Bulk Class Assign) */}
              {!focusedSpeakingMatch && (
                <SpeakingForecastZone
                  zoneKey="forecast"
                  speakingForecast={speakingForecast}
                  bank={speakingForecast}
                  classesDb={classesDb}
                  isTeacher={isTeacher}
                  aiApiKey={aiApiKey}
                  aiConfigured={aiConfigured}
                  onSaveBank={onSaveSpeakingForecast}
                  onStartPracticeTest={onStartSpeakingPracticeTest}
                  showToast={showToast}
                />
              )}

              {focusedSpeakingMatch && onClearFocusedTest && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/60">
                  <span className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                    Đang hiển thị bài tập từ thông báo
                  </span>
                  <button
                    type="button"
                    onClick={onClearFocusedTest}
                    className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
                  >
                    ← Xem tất cả ({activeSpeakingList.length})
                  </button>
                </div>
              )}

              {/* Compact Speaking Header Row + Heatmap */}
              {!focusedSpeakingMatch && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
                <div className="xl:col-span-7 space-y-3.5">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
                      Cày Forecast Cùng Ms. Như
                    </h1>
                    <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] mt-1">
                      Luyện Part 1, 2, 3 theo bộ Forecast. File ghi âm gửi trực tiếp cho Ms. Như nhận xét.
                    </p>
                  </div>

                  {featuredSpeakingTest ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={featuredLocked}
                          onClick={() => handleTriggerSpeakingStart(featuredSpeakingTest, 'full')}
                          className={`px-5 py-2.5 rounded-md text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
                            featuredLocked
                              ? 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] cursor-not-allowed'
                              : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                          }`}
                        >
                          {featuredLocked || (!isTeacher && featuredSpMeta?.speakingTrack === 'exam_room' && featuredSpMeta?.hasRoomPassword && !speakingUnlockTokens?.[featuredSpeakingTest.id])
                            ? <Lock className="w-4 h-4" />
                            : <Mic className="w-4 h-4" />}
                          <span>
                            {featuredLocked
                              ? 'Đã Khóa / Hết Hạn'
                              : !isTeacher && featuredSpMeta?.speakingTrack === 'exam_room' && featuredSpMeta?.hasRoomPassword && !speakingUnlockTokens?.[featuredSpeakingTest.id]
                              ? 'Nhập Pass & Thi Full Test'
                              : 'Full Test'}
                          </span>
                        </button>
                        {isTeacher && (
                          <button
                            type="button"
                            onClick={() => onOpenSkillBuilder?.('speaking')}
                            className="px-3.5 py-2.5 rounded-md bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <Plus className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Tạo Đề Speaking Mới
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                          Thi từng part ({featuredSpeakingTest.title}):
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={featuredLocked || !featuredSpMeta?.part1?.enabled}
                            onClick={() => handleTriggerSpeakingStart(featuredSpeakingTest, 'part1')}
                            className="px-3.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] disabled:opacity-40 border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
                          >
                            Thi Part 1
                          </button>
                          <button
                            type="button"
                            disabled={featuredLocked || !featuredSpMeta?.part2?.enabled}
                            onClick={() => handleTriggerSpeakingStart(featuredSpeakingTest, 'part2')}
                            className="px-3.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] disabled:opacity-40 border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
                          >
                            Thi Part 2
                          </button>
                          <button
                            type="button"
                            disabled={featuredLocked || !featuredSpMeta?.part3?.enabled}
                            onClick={() => handleTriggerSpeakingStart(featuredSpeakingTest, 'part3')}
                            className="px-3.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] disabled:opacity-40 border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
                          >
                            Thi Part 3
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA]">
                      Chưa có bài tập nào trong mục này. {isTeacher ? 'Bấm "Tạo Bài Daily Mới" ở sidebar để đăng bài.' : 'Vui lòng chờ giáo viên mở bài tập Speaking.'}
                    </div>
                  )}
                </div>

                {/* Activity Heatmap Top Right */}
                <div className="xl:col-span-5">
                  <SpeakingHeatmapCard attempts={myAttempts} />
                </div>
              </div>
              )}

              {/* Kho Bài Tập Speaking Của Lớp */}
              <section className="space-y-4">
                {(() => {
                  const tagCountsMap = new Map();
                  activeSpeakingList.forEach(t => {
                    getEffectiveTestHashtags(t).forEach(h => {
                      const prev = tagCountsMap.get(h.tag.toLowerCase());
                      tagCountsMap.set(h.tag.toLowerCase(), {
                        tag: prev?.tag || h.tag,
                        kind: prev?.kind || h.kind,
                        count: (prev?.count || 0) + 1
                      });
                    });
                  });
                  const availableHashtagFilters = Array.from(tagCountsMap.values());
                  const finalSpeakingList =
                    selectedSpeakingHashtag === 'all' || Boolean(focusedSpeakingMatch)
                      ? displayedSpeakingList
                      : displayedSpeakingList.filter(t =>
                          getEffectiveTestHashtags(t).some(
                            h => h.tag.toLowerCase() === selectedSpeakingHashtag.toLowerCase()
                          )
                        );

                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                            Kho Đề Cày Forecast Cùng Ms. Như
                          </h2>
                          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA]">
                            Làm lại không giới hạn số lượt.
                          </p>
                        </div>
                      </div>

                      {/* 1-Click Hashtag Filter Bar for Students */}
                      {availableHashtagFilters.length > 0 && !focusedSpeakingMatch && (
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1 mr-1 px-1">
                            <Hash className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                            Hashtag:
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedSpeakingHashtag('all')}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                              selectedSpeakingHashtag === 'all'
                                ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                            }`}
                          >
                            Tất cả ({activeSpeakingList.length})
                          </button>
                          {availableHashtagFilters.map(hf => {
                            const isSel = selectedSpeakingHashtag.toLowerCase() === hf.tag.toLowerCase();
                            return (
                              <button
                                key={hf.tag}
                                type="button"
                                onClick={() =>
                                  setSelectedSpeakingHashtag(prev =>
                                    prev.toLowerCase() === hf.tag.toLowerCase() ? 'all' : hf.tag
                                  )
                                }
                                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                                  isSel
                                    ? 'bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#0F172A] dark:border-[#FAFAFA]'
                                    : hf.kind === 'real_exam'
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:border-rose-400'
                                    : hf.kind === 'password'
                                    ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60 hover:border-[#0369A1]'
                                    : hf.kind === 'daily'
                                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                                }`}
                              >
                                {hf.tag} ({hf.count})
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {finalSpeakingList.map(test => {
                          const cfg = normalizeExamConfig(test);
                          const schedule = evaluateTestSchedule(cfg, serverNowMs);
                          const sp = normalizeSpeakingSection(test.speaking);
                          const hasPass = Boolean(sp.hasRoomPassword || sp.roomPassword || cfg.hasExamPassword || cfg.examPassword);
                          const isRealExamCard = sp.speakingTrack === 'exam_room' || cfg.examPurpose === 'real_exam' || hasPass || cfg.maxAttempts === 1;
                          const visibleTeacherPass = isTeacher ? String(sp.roomPassword || cfg.examPassword || '').trim() : '';
                          const totalItems = getSpeakingQuestionItems(sp, 'all').length;
                    const p1Count = sp.part1.enabled ? (sp.part1.questions?.length || 0) : 0;
                    const p2Count = sp.part2.enabled ? 1 : 0;
                    const p3Count = sp.part3.enabled ? (sp.part3.questions?.length || 0) : 0;
                    const usedCount = myAttempts.filter(a => a.testId === test.id).length;
                    const isExhausted = cfg.maxAttempts > 0 && usedCount >= cfg.maxAttempts;
                    const isLocked = isExhausted || (!isTeacher && schedule.lockedBySchedule);
                    const lockText = isExhausted
                      ? 'Đã hết lượt'
                      : schedule.notYetOpen
                      ? `Mở lúc ${formatViDateTime(schedule.openAt)}`
                      : 'Đã hết hạn nộp';

                    return (
                      <div
                        key={test.id}
                        className={`bg-white dark:bg-[#18181B] border rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors ${
                          focusedSpeakingMatch?.id === test.id
                            ? 'border-[#0369A1] dark:border-[#38BDF8]'
                            : isRealExamCard
                            ? 'border-rose-300 dark:border-rose-800/70 hover:border-rose-400'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600'
                        }`}
                      >
                        <div className="space-y-2.5">
                          {renderTestHashtagPills(test, {
                            onSelectTag: tag =>
                              setSelectedSpeakingHashtag(prev =>
                                prev.toLowerCase() === tag.toLowerCase() ? 'all' : tag
                              )
                          })}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isTeacher && hasPass && (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 inline-flex items-center gap-1">
                                  <KeyRound className="w-3 h-3" />
                                  <span>{visibleTeacherPass ? `Pass: ${visibleTeacherPass}` : 'Có mật khẩu'}</span>
                                </span>
                              )}
                              {sp.speakingTrack === 'daily' && (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                  Daily {sp.dailyDate || ''}
                                </span>
                              )}
                              {sp.speakingTrack === 'exam_room' && (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 inline-flex items-center gap-1">
                                  <Lock className="w-3 h-3" /> Phòng Thi Thực Chiến
                                </span>
                              )}
                              {sp.isForecast && (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                                  Forecast
                                </span>
                              )}
                              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/50 tabular-nums">
                                {totalItems} câu · Ms. Như duyệt
                              </span>
                              {sp.speakingTrack === 'daily' && !isTeacher && (
                                usedCount > 0 ? (
                                  <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 inline-flex items-center gap-1">
                                    <Check className="w-3 h-3" /> Đã hoàn thành
                                  </span>
                                ) : (
                                  <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                                    Chưa làm
                                  </span>
                                )
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {getAssignedClassNames(cfg.assignedClassIds, classesDb).map(cls => (
                                <span
                                  key={cls.id}
                                  className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#F8FAFC] text-[#475569] dark:bg-[#09090B] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]"
                                >
                                  {formatClassDisplayName(cls.name)}
                                </span>
                              ))}
                              {isTeacher && cfg.visibility === 'private' && (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                  Đang ẩn
                                </span>
                              )}
                              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] tabular-nums">
                                {cfg.maxAttempts === 0 ? `Tự do (${usedCount})` : `Thi thật ${usedCount}/${cfg.maxAttempts}`}
                              </span>
                            </div>
                          </div>

                          <h3 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug">
                            {test.title}
                          </h3>
                          {test.description && (
                            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] line-clamp-2">
                              {test.description}
                            </p>
                          )}

                          <div className="flex flex-wrap gap-1.5 text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                            {p1Count > 0 && <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">P1: {p1Count} câu</span>}
                            {p2Count > 0 && <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">P2: Cue Card</span>}
                            {p3Count > 0 && <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">P3: {p3Count} câu</span>}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                            {cfg.scheduleMode === 'flexible' ? (
                              <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" /> Làm bất kỳ lúc nào
                              </span>
                            ) : schedule.lockedBySchedule ? (
                              <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" /> {schedule.notYetOpen ? `Mở lúc ${formatViDateTime(schedule.openAt)}` : `Đã hết hạn (${formatViDateTime(schedule.dueAt)})`}
                              </span>
                            ) : schedule.isLateWindow ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" /> Quá hạn ({formatViDateTime(schedule.dueAt)}) · Vẫn mở (báo trễ)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" /> Hạn nộp: {formatViDateTime(schedule.dueAt)}{cfg.scheduleMode === 'deadline_lock' ? ' (Khóa sau hạn)' : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => handleTriggerSpeakingStart(test, 'full')}
                            className={`flex-1 py-2 px-3.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              isLocked
                                ? 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] cursor-not-allowed'
                                : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                            }`}
                          >
                            {isLocked || (!isTeacher && hasPass && !speakingUnlockTokens?.[test.id])
                              ? <Lock className="w-3.5 h-3.5" />
                              : <Play className="w-3.5 h-3.5 fill-current" />}
                            <span>
                              {isLocked
                                ? lockText
                                : !isTeacher && hasPass && !speakingUnlockTokens?.[test.id]
                                ? 'Mật Khẩu · Vào Thi'
                                : 'Full Test'}
                            </span>
                          </button>

                          {!isLocked && p1Count > 0 && (
                            <button
                              type="button"
                              onClick={() => handleTriggerSpeakingStart(test, 'part1')}
                              className="px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] transition-colors"
                            >
                              P1
                            </button>
                          )}
                          {!isLocked && p2Count > 0 && (
                            <button
                              type="button"
                              onClick={() => handleTriggerSpeakingStart(test, 'part2')}
                              className="px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] transition-colors"
                            >
                              P2
                            </button>
                          )}
                          {!isLocked && p3Count > 0 && (
                            <button
                              type="button"
                              onClick={() => handleTriggerSpeakingStart(test, 'part3')}
                              className="px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] transition-colors"
                            >
                              P3
                            </button>
                          )}
                          {isTeacher && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenSkillBuilder?.('speaking', test)}
                                className="p-2 rounded-md bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0369A1] dark:hover:text-[#38BDF8] transition-colors"
                                title="Chỉnh sửa bài tập Speaking này"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              {onDeleteTest && (
                                <button
                                  type="button"
                                  data-testid={`daily-delete-test-btn-${test.id}`}
                                  onClick={() => onDeleteTest(test)}
                                  className="p-2 rounded-md bg-white dark:bg-[#09090B] border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                  title="Xóa bài tập Speaking này"
                                  aria-label={`Xóa ${test.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                    </>
                  );
                })()}
              </section>

              {/* LỊCH SỬ THI SPEAKING */}
              <section className="space-y-3">
                <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Lịch sử thi Speaking
                </h2>

                {mySpeakingAttempts.length === 0 ? (
                  <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-6 text-center text-sm text-[#475569] dark:text-[#A1A1AA]">
                    Chưa có bài thi Speaking nào.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {mySpeakingAttempts.map(att => {
                      const canShowApproved = isTeacher || Boolean(att.teacherGraded);
                      const band = canShowApproved ? (att.scores?.speaking?.band ?? att.overallBand) : null;
                      const formattedBand = typeof band === 'number' ? Number(band).toFixed(1) : '...';
                      const modeLabel =
                        att.speakingPartMode && att.speakingPartMode !== 'full'
                          ? `TEST ${att.speakingPartMode.toUpperCase()}`
                          : 'FULL TEST';
                      const recCount = Array.isArray(att.speakingRecordings) ? att.speakingRecordings.length : 0;

                      return (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => onOpenResult?.(att.id)}
                          className="w-full text-left bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 flex items-center justify-between gap-4 transition-colors group"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8]">
                                {modeLabel}
                              </span>
                              <span className="text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                · {att.testTitle}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569] dark:text-[#A1A1AA]">
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3.5 h-3.5" /> {att.submittedAt}
                              </span>
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                                <FileAudio className="w-3.5 h-3.5" /> {recCount} file ghi âm
                              </span>
                              {att.teacherGraded ? (
                                <span className="inline-flex items-center gap-1 text-[#0369A1] dark:text-[#38BDF8] font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Ms. Như đã duyệt điểm
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                                  <Clock className="w-3.5 h-3.5" /> Ms. Như đang check
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 min-w-[56px] px-2 h-11 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] group-hover:border-[#0369A1] dark:group-hover:border-[#38BDF8] flex flex-col items-center justify-center transition-colors">
                            <span className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums leading-none">
                              {canShowApproved ? formattedBand : 'Check'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
            );
          })() : activeTab === 'single_hub' ? (
            renderSingleHubZone()
          ) : (
            renderSkillTestCards(
              activeTab,
              activeTab === 'listening'
                ? listeningTests
                : activeTab === 'reading'
                ? readingTests
                : activeTab === 'writing_task1'
                ? writingTask1Tests
                : activeTab === 'writing_task2'
                ? writingTask2Tests
                : writingTests
            )
          )}
        </main>
      </div>
    </div>

      {/* Bulk AI Reading / Listening & Writing Task 1 / Task 2 Creator Modal (outside view transition wrapper) */}
      <DailyWritingBulkModal
        isOpen={bulkWritingModalState.open}
        initialMode={bulkWritingModalState.mode}
        initialTask1SubCategory={bulkWritingModalState.task1SubCategory}
        initialReadingSubCategory={bulkWritingModalState.readingSubCategory || 'shw_1'}
        initialListeningSubCategory={bulkWritingModalState.listeningSubCategory || 'listening_shw'}
        initialCustomFolderId={bulkWritingModalState.customFolderId || ''}
        dailyCustomFolders={dailyCustomFolders}
        dailyFolderLabels={dailyFolderLabels}
        initialShowHistory={bulkWritingModalState.showHistory}
        aiApiKey={aiApiKey}
        aiConfigured={aiConfigured}
        tests={tests}
        onClose={() => setBulkWritingModalState(prev => ({ ...prev, open: false }))}
        onBulkSaveTests={async (createdTests, options) => {
          if (!onBulkCreateTests) return;
          return onBulkCreateTests(createdTests, options);
        }}
        onOpenTestForEdit={testObj => onOpenSkillBuilder?.(testObj?.focusSkill || 'writing', testObj)}
        setApiTestState={setApiTestState}
        setShowApiKeyModal={setShowApiKeyModal}
        showToast={showToast}
      />

      {/* Bulk Assign Folder to Classes Modal (Daily Reading / Listening / Writing Folders) */}
      <AssignFolderModal
        isOpen={Boolean(bulkFolderAssignTarget)}
        folderLabel={bulkFolderAssignTarget?.label || ''}
        itemCount={bulkFolderAssignTarget?.testIds?.length || 0}
        itemUnit="bài tập"
        classesDb={classesDb}
        initialClassIds={bulkFolderAssignTarget?.initialClassIds || []}
        showModeToggle={true}
        showPublishOption={true}
        showNotifyOption={true}
        showScheduleOption={true}
        onClose={() => setBulkFolderAssignTarget(null)}
        onConfirm={async ({
          assignedClassIds,
          mode,
          publish,
          notify,
          scheduleAction,
          scheduleMode,
          openAt,
          dueAt
        }) => {
          if (!bulkFolderAssignTarget || !onAssignFolderClasses) return;
          await onAssignFolderClasses(bulkFolderAssignTarget.testIds, {
            assignedClassIds,
            mode,
            publish,
            notify,
            scheduleAction,
            scheduleMode,
            openAt,
            dueAt,
            folderLabel: bulkFolderAssignTarget.label
          });
        }}
      />

      {/* Move Custom Folder Modal (prevents cycles; lets teacher place displaced folders back into any parent) */}
      {movingFolderTarget && onUpsertDailyFolder && (() => {
        const {
          id: targetFolderId,
          tabKey: targetTab,
          name: targetFolderName,
          parentId: currentParent,
          subCategories: targetSubCats = [],
          tabName: targetTabName = 'Thư mục gốc'
        } = movingFolderTarget;
        const tabFolders = (Array.isArray(dailyCustomFolders) ? dailyCustomFolders : []).filter(
          f => f && f.id && f.tabKey === targetTab
        );
        const forbiddenIds = new Set([targetFolderId]);
        let added = true;
        while (added) {
          added = false;
          for (const f of tabFolders) {
            if (!forbiddenIds.has(f.id) && forbiddenIds.has(String(f.parentId || '').trim())) {
              forbiddenIds.add(f.id);
              added = true;
            }
          }
        }
        const buildTreeRows = (parentId, depth) => {
          const children = tabFolders.filter(
            f => !forbiddenIds.has(f.id) && String(f.parentId || '') === String(parentId || '')
          );
          const rows = [];
          children.forEach(ch => {
            rows.push({ kind: 'custom', id: ch.id, label: ch.name, depth });
            rows.push(...buildTreeRows(ch.id, depth + 1));
          });
          return rows;
        };
        const destinationRows = [
          { kind: 'root', id: '', label: `${targetTabName} (Thư mục gốc)`, depth: 0 },
          ...targetSubCats.flatMap(sub => [
            { kind: 'builtin', id: sub.id, label: resolveSubCatLabel(sub.id, sub.label), depth: 1 },
            ...buildTreeRows(sub.id, 2)
          ]),
          ...buildTreeRows('', 1)
        ];

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !movingFolderBusy && setMovingFolderTarget(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl max-w-md w-full overflow-hidden shadow-xl"
            >
              <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#27272A] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1">
                    <FolderInput className="w-3.5 h-3.5" /> Di chuyển thư mục
                  </span>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate mt-0.5" title={targetFolderName}>
                    {targetFolderName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMovingFolderTarget(null)}
                  className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                {destinationRows.map(dest => {
                  const isCurrent = String(currentParent || '') === String(dest.id || '');
                  return (
                    <button
                      key={`${dest.kind}-${dest.id || 'root'}`}
                      type="button"
                      disabled={movingFolderBusy || isCurrent}
                      onClick={async () => {
                        if (movingFolderBusy || isCurrent) return;
                        setMovingFolderBusy(true);
                        try {
                          await onUpsertDailyFolder({
                            id: targetFolderId,
                            tabKey: targetTab,
                            name: targetFolderName,
                            parentId: dest.id || '',
                            moveParent: true
                          });
                          setMovingFolderTarget(null);
                        } finally {
                          setMovingFolderBusy(false);
                        }
                      }}
                      style={{ paddingLeft: `${16 + dest.depth * 18}px` }}
                      className={`w-full pr-4 py-2.5 text-left flex items-center justify-between gap-2 text-xs font-semibold transition-colors disabled:opacity-55 ${
                        isCurrent
                          ? 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8]'
                          : 'text-[#0F172A] dark:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#232329]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {dest.kind === 'root' ? (
                          <HardDrive className="w-4 h-4 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                        ) : (
                          <Folder className="w-4 h-4 shrink-0 text-amber-500 fill-amber-500/20" />
                        )}
                        <span className="truncate">{dest.label}</span>
                      </span>
                      {isCurrent && <span className="text-[11px] font-bold shrink-0">Đang ở đây</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Move Exercise to Folder / Nested Subfolder Modal */}
      {moveTestTarget && onMoveTestsToDailyFolder && (() => {
        const { test: targetTest, tabKey: targetTab, subCategories: targetSubCats = [], tabName: targetTabName = 'Thư mục gốc' } = moveTestTarget;
        const testCfg = normalizeExamConfig(targetTest);
        const tabFolders = (Array.isArray(dailyCustomFolders) ? dailyCustomFolders : []).filter(f => f && f.tabKey === targetTab);
        const builtInSet = new Set(targetSubCats.map(s => s.id));
        const customMap = new Map(tabFolders.map(f => [f.id, f]));

        const findBuiltInRoot = (fId) => {
          let cur = fId;
          const seen = new Set();
          while (cur && !seen.has(cur)) {
            seen.add(cur);
            if (builtInSet.has(cur)) return cur;
            const node = customMap.get(cur);
            cur = node ? String(node.parentId || '').trim() : '';
          }
          return '';
        };

        const buildTreeRows = (parentId, depth) => {
          const children = tabFolders.filter(f => String(f.parentId || '') === String(parentId || ''));
          const rows = [];
          children.forEach(ch => {
            rows.push({
              kind: 'custom',
              id: ch.id,
              label: ch.name,
              depth,
              subCategory: findBuiltInRoot(ch.id)
            });
            rows.push(...buildTreeRows(ch.id, depth + 1));
          });
          return rows;
        };

        const destinationRows = [
          { kind: 'root', id: '', label: `${targetTabName} (Thư mục gốc)`, depth: 0, subCategory: '' },
          ...targetSubCats.flatMap(sub => [
            { kind: 'builtin', id: sub.id, label: resolveSubCatLabel(sub.id, sub.label), depth: 1, subCategory: sub.id },
            ...buildTreeRows(sub.id, 2)
          ]),
          ...buildTreeRows('', 1)
        ];

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setMoveTestTarget(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl max-w-md w-full overflow-hidden shadow-xl"
            >
              <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#27272A] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1">
                    <FolderInput className="w-3.5 h-3.5" /> Chuyển bài tập sang thư mục
                  </span>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate mt-0.5" title={targetTest.title}>
                    {targetTest.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMoveTestTarget(null)}
                  className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                {destinationRows.map(dest => {
                  const isCurrent =
                    (dest.kind === 'custom' && testCfg.dailyCustomFolderId === dest.id) ||
                    (dest.kind === 'builtin' && !testCfg.dailyCustomFolderId && testCfg.dailySubCategory === dest.id) ||
                    (dest.kind === 'root' && !testCfg.dailyCustomFolderId && targetSubCats.length === 0);
                  return (
                    <button
                      key={`${dest.kind}-${dest.id || 'root'}`}
                      type="button"
                      disabled={movingTestBusy}
                      onClick={async () => {
                        if (movingTestBusy) return;
                        setMovingTestBusy(true);
                        try {
                          await onMoveTestsToDailyFolder({
                            testIds: [targetTest.id],
                            customFolderId: dest.kind === 'custom' ? dest.id : '',
                            subCategory: dest.subCategory || '',
                            targetLabel: dest.label
                          });
                          setMoveTestTarget(null);
                        } finally {
                          setMovingTestBusy(false);
                        }
                      }}
                      style={{ paddingLeft: `${16 + dest.depth * 18}px` }}
                      className={`w-full pr-4 py-2.5 text-left flex items-center justify-between gap-2 text-xs font-semibold transition-colors disabled:opacity-55 ${
                        isCurrent
                          ? 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8]'
                          : 'text-[#0F172A] dark:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#232329]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {dest.kind === 'root' ? (
                          <HardDrive className="w-4 h-4 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                        ) : (
                          <Folder className="w-4 h-4 shrink-0 text-amber-500 fill-amber-500/20" />
                        )}
                        <span className="truncate">{dest.label}</span>
                      </span>
                      {isCurrent && <span className="text-[11px] font-bold shrink-0">Đang ở đây</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Nhập Mật Khẩu Phòng Thi Thực Chiến Speaking (Team Sắp Thi) */}
      {passwordPromptTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !verifyingRoomPass && setPasswordPromptTarget(null)}
        >
          <form
            onSubmit={handleSubmitRoomPassword}
            onClick={e => e.stopPropagation()}
            className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400 inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 shrink-0" /> Team Sắp Thi · Phòng Thi Thực Chiến
                </span>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug mt-0.5">
                  {passwordPromptTarget.test?.title}
                </h2>
              </div>
              <button
                type="button"
                disabled={verifyingRoomPass}
                onClick={() => !verifyingRoomPass && setPasswordPromptTarget(null)}
                aria-label="Đóng hộp thoại mật khẩu"
                className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A] disabled:opacity-45 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
              Vui lòng nhập <strong className="text-[#0F172A] dark:text-[#FAFAFA]">Mật khẩu Phòng Thi</strong> do giáo viên cung cấp để mở khóa vào làm bài.
            </p>

            <div className="space-y-1.5">
              <input
                type="password"
                autoFocus
                required
                value={roomPassInput}
                onChange={e => setRoomPassInput(e.target.value)}
                placeholder="Nhập mật khẩu phòng thi..."
                className="w-full px-3.5 py-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-sm font-mono font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8]"
              />
              {roomPassError && (
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {roomPassError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={verifyingRoomPass}
                onClick={() => !verifyingRoomPass && setPasswordPromptTarget(null)}
                className="px-4 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] hover:bg-slate-100 dark:hover:bg-[#27272A] disabled:opacity-45 transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={verifyingRoomPass}
                className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{verifyingRoomPass ? 'Đang kiểm tra...' : 'Mở Khóa & Vào Thi'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
