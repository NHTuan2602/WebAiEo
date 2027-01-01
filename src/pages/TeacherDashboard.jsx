import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  BarChart2,
  Bell,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Crown,
  Download,
  Edit,
  Eye,
  EyeOff,
  Filter,
  Flame,
  Gamepad2,
  Globe,
  GraduationCap,
  Headphones,
  Image as ImageIcon,
  Infinity as InfinityIcon,
  Key,
  Layers,
  Lock,
  Mail,
  Megaphone,
  Mic,
  Music,
  PenTool,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Unlock,
  User,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  Wallet,
  Wifi,
  X,
  Zap
} from 'lucide-react';
import {
  DEFAULT_VOCAB_TEXT,
  evaluateSpeakingDailyCompliance,
  evaluateTestSchedule,
  formatDurationVi,
  formatViDateTime,
  getAssignedClassNames,
  getEffectiveTestHashtags,
  getListeningTracks,
  getReadingPassages,
  getSpeakingQuestionItems,
  getTask2QuestionType,
  getTask2Topic,
  getUserClassIds,
  isKnownTask2QuestionType,
  isKnownTask2Topic,
  normalizeExamConfig,
  normalizeSpeakingSection
} from '../constants/seedData';
import WritingTask2FilterBar from '../components/common/WritingTask2FilterBar';
import {
  formatVndCurrency,
  getRealExamComboMeta,
  getRealExamCredits,
  getTestPurchasePriceVnd,
  hasActiveAieoVip,
  hasCustomCoverPermission,
  isAnimatedDataUrl,
  formatRemainingSubscriptionText,
  normalizePaymentConfig,
  resolveEffectiveUserAvatarUrl,
  resolveVisibleTitleBadge
} from '../constants/profileCustomization';
import {
  countExtensionCheatSignals,
  exportAttemptsToCsv,
  getDailyReadingRawStats,
  getRiskAssessment,
  isDailyReadingRawOnlyAttempt,
  normalizeRoomObject
} from '../utils/examHelpers';
import AnimalPilotAvatar from '../components/common/AnimalPilotAvatar';
import ListPaginationBar, { paginateItems } from '../components/common/ListPaginationBar';
import UserAvatarBadge from '../components/common/UserAvatarBadge';
import VipMemberName from '../components/common/VipMemberName';
import ClassManagerTab from '../components/teacher/ClassManagerTab';
import DailyFolderProgressPanel from '../components/teacher/DailyFolderProgressPanel';
import ClassDeadlineMatrixPanel from '../components/teacher/ClassDeadlineMatrixPanel';
import DailyTeamScoreboard from '../components/common/DailyTeamScoreboard';
import ClassItemAnalysisPanel from '../components/teacher/ClassItemAnalysisPanel';
import AdminSystemMonitorPanel from '../components/teacher/AdminSystemMonitorPanel';
import AdminFinancePanel from '../components/teacher/AdminFinancePanel';
import AdminTrashAndAuditPanel from '../components/teacher/AdminTrashAndAuditPanel';
import AdminVoucherAndRetentionPanel from '../components/teacher/AdminVoucherAndRetentionPanel';
import HostRoomInviteModal from '../components/game/HostRoomInviteModal';
import { DEFAULT_TEACHER_SNIPPETS, appendSnippetFeedback } from '../utils/teacherGradingSnippets';
import { getDailyFolderName, getDailyFolderGroups } from '../utils/dailyFolderProgress';

export default function TeacherDashboard({
  adminAuditLogs = [],
  aiConfigured = false,
  attempts,
  classesDb = {},
  copiedRoomPin,
  currentRoomPin,
  currentUser,
  customTitles = [],
  dailyRankTitles = null,
  deletedTests = [],
  dispatchSyncAction = null,
  expandedTeacherTestId,
  vouchers = [],
  gamePracticeLeaderboard = [],
  gradingFilters,
  handleBatchTeacherGrade,
  handleBulkDeleteAccounts,
  handleCopyInviteLink,
  handleCreateNotification,
  handleDeleteAccount,
  handleDeleteAttempt,
  handleDeleteNotification,
  handleDeleteRoom,
  handleDeleteTest,
  handleDuplicateTest,
  handleHostAddStudentsToRoom = null,
  handleHostInviteStudentsToRoom = null,
  handleKickLobbyPlayer,
  handlePurgeOrphanAttempts,
  handleTeacherOpenLobby,
  handleTeacherResetLobby,
  initGameCampaign,
  mailConfigured = false,
  notifications = [],
  onAssignFolderClasses = null,
  onAssignTestClasses,
  onCreateSkillForClass,
  onCreateTestForClass,
  onDeleteClass,
  onNotifyMissingDaily,
  onOpenAdminTitleManager,
  onOpenApiKeyModal,
  onOpenEssayTown = null,
  onOpenVipCheckout = null,
  essayTownStudentAccess = false,
  onOpenMailConfig,
  onOpenPaymentConfig = null,
  onPreviewMaintenance = null,
  onToggleUserCoverUnlock = null,
  onToggleUserSubscription = null,
  onUpdateClassMembers,
  onUpsertClass,
  openExamBuilder,
  openMemberProfile,
  openSingleSkillBuilder,
  openTeacherGradingModal,
  paymentConfig = null,
  roomsDb,
  serverClockOffsetMs = 0,
  setAddStudentMode,
  setCopiedRoomPin,
  setCurrentRoomPin,
  setCustomVocabInput,
  setEditingStudentAccount,
  setEditingTargetUser,
  setExpandedTeacherTestId,
  setGradingFilters,
  setPreviousView,
  setSelectedAttemptId,
  setShowAddStudentModal,
  setShowCreateRoomModal,
  setShowVocabModal,
  setStudentPasswordDraft,
  setStudentSearchQuery,
  setTeacherHubTab,
  setView,
  showToast,
  startExam,
  studentSearchQuery,
  teacherHubTab,
  tests,
  toggleTestAllowViewAnswers,
  toggleTestAntiCheat,
  toggleTestExamMode,
  toggleTestVisibility,
  updateTestQuickDuration,
  updateTestQuickTitle,
  usersDb
}) {
  const [accountRoleFilter, setAccountRoleFilter] = useState('all');
  const [fullExamCategoryFilter, setFullExamCategoryFilter] = useState('all');
  const [exerciseSkillFilter, setExerciseSkillFilter] = useState('all');
  const [writingTask2TopicFilter, setWritingTask2TopicFilter] = useState('all');
  const [writingTask2QuestionTypeFilter, setWritingTask2QuestionTypeFilter] = useState('all');
  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [onlyIncompleteFilter, setOnlyIncompleteFilter] = useState(false);
  const [completionModalTestId, setCompletionModalTestId] = useState(null);
  const [completionFilter, setCompletionFilter] = useState('missing');
  const [completionSearch, setCompletionSearch] = useState('');
  const [dailyScoreboardTest, setDailyScoreboardTest] = useState(null);
  const [renamingTestId, setRenamingTestId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedUsernames, setSelectedUsernames] = useState([]);
  const [selectedAttemptIds, setSelectedAttemptIds] = useState([]);
  const [batchFeedbackText, setBatchFeedbackText] = useState('');
  const [batchApprovePending, setBatchApprovePending] = useState(true);
  const [batchNotifyStudents, setBatchNotifyStudents] = useState(true);
  const [testsPage, setTestsPage] = useState(1);
  const [exercisesPage, setExercisesPage] = useState(1);
  const [resettingEssayTown, setResettingEssayTown] = useState(false);

  const handleResetEssayTownLv1 = async () => {
    if (resettingEssayTown) return;
    if (!window.confirm('Reset thị trấn EssayTown test của bạn về Lv.1 (20 Xu, 2 hạt lúa mì, 2 hạt cà chua, 50/50 năng lượng, 0/21 bài)?')) return;
    setResettingEssayTown(true);
    try {
      const res = await fetch('/api/sync/essaytown/admin/reset-test', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        showToast?.(data?.error || 'Không thể reset EssayTown về Lv.1.', 'error');
        return;
      }
      showToast?.('Đã reset thị trấn EssayTown test của bạn về Lv.1! Bấm "EssayTown" để kiểm tra.', 'success');
    } catch {
      showToast?.('Lỗi kết nối khi reset EssayTown về Lv.1.', 'error');
    } finally {
      setResettingEssayTown(false);
    }
  };
  const [gradingPage, setGradingPage] = useState(1);
  const [accountsPage, setAccountsPage] = useState(1);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [showRoomInviteModal, setShowRoomInviteModal] = useState(false);
  const [notifyForm, setNotifyForm] = useState({
    title: '',
    message: '',
    type: 'announcement',
    testId: '',
    roomPin: '',
    targetClassIds: []
  });
  const [notifySending, setNotifySending] = useState(false);
  const [busySubKey, setBusySubKey] = useState('');
  const [suspendModalTarget, setSuspendModalTarget] = useState(null); // { username, name, currentlySuspended, currentReason }
  const [suspendReasonInput, setSuspendReasonInput] = useState('');
  const [accountSecurityBusyKey, setAccountSecurityBusyKey] = useState('');

  const handleConfirmSuspendToggle = async (e) => {
    e?.preventDefault();
    if (!suspendModalTarget?.username || accountSecurityBusyKey) return;
    const nextSuspended = !suspendModalTarget.currentlySuspended;
    const cleanReason = suspendReasonInput.trim();
    if (nextSuspended && !cleanReason) {
      showToast?.('Vui lòng nhập lý do khóa tài khoản trước khi xác nhận.', 'error');
      return;
    }
    setAccountSecurityBusyKey(`suspend:${suspendModalTarget.username}`);
    try {
      const snap = await dispatchSyncAction?.('SET_USER_SUSPENDED', {
        username: suspendModalTarget.username,
        suspended: nextSuspended,
        reason: nextSuspended ? cleanReason : ''
      });
      if (snap) {
        showToast?.(
          nextSuspended
            ? `Đã khóa tài khoản ${suspendModalTarget.name} (@${suspendModalTarget.username})!`
            : `Đã mở khóa tài khoản ${suspendModalTarget.name} (@${suspendModalTarget.username})!`
        );
        setSuspendModalTarget(null);
        setSuspendReasonInput('');
      }
    } finally {
      setAccountSecurityBusyKey('');
    }
  };

  const handleForceLogoutAccount = async (account) => {
    if (!account?.username || accountSecurityBusyKey) return;
    const confirmed = window.confirm(
      `Đăng xuất tất cả thiết bị đang đăng nhập của ${account.name || account.username} (@${account.username})?\nNgười dùng sẽ cần đăng nhập lại.`
    );
    if (!confirmed) return;
    setAccountSecurityBusyKey(`logout:${account.username}`);
    try {
      const snap = await dispatchSyncAction?.('FORCE_LOGOUT_USER', {
        username: account.username
      });
      if (snap) {
        showToast?.(`Đã đăng xuất tất cả thiết bị của ${account.name || account.username}!`, 'success');
      }
    } finally {
      setAccountSecurityBusyKey('');
    }
  };

  const runSubscriptionAction = async (key, fn) => {
    if (busySubKey) return;
    setBusySubKey(key);
    try {
      await fn();
    } finally {
      setBusySubKey('');
    }
  };

  const validSelectedUsernames = selectedUsernames.filter(uname => {
    const acc = usersDb?.[uname];
    if (!acc) return false;
    if (acc.isSuperAdmin || uname === 'tuanpro123s' || uname === currentUser?.username) return false;
    return true;
  });

  const orphanAttemptsCount = (attempts || []).filter(
    att => att?.studentId && !usersDb?.[att.studentId]
  ).length;

  const handleCommitInlineRename = (testId) => {
    const ok = updateTestQuickTitle?.(testId, renameDraft);
    if (ok !== false) {
      setRenamingTestId(null);
      setRenameDraft('');
    }
  };

  const isViewerSuperAdmin = Boolean(currentUser?.isSuperAdmin);
  const allAccounts = Object.values(usersDb || {})
    .filter(u => {
      if (!u) return false;
      if (isViewerSuperAdmin) return true;
      return !u.isSuperAdmin && !u.hiddenFromTeacher && u.username !== 'tuanpro123s';
    })
    .sort((a, b) => {
      if (Boolean(a.isSuperAdmin) !== Boolean(b.isSuperAdmin)) return a.isSuperAdmin ? -1 : 1;
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      return (a.name || a.username || '').localeCompare(b.name || b.username || '');
    });
  const teacherAccountsCount = allAccounts.filter(u => u.role === 'teacher' && !u.isSuperAdmin).length;
  const studentAccounts = allAccounts.filter(u => u.role === 'student');
  const officialStudentAccounts = studentAccounts.filter(u => !u.isGuest);
  const guestAccounts = allAccounts.filter(u => u.role !== 'teacher' && Boolean(u.isGuest));
  const studentAccountsCount = officialStudentAccounts.length;
  const guestAccountsCount = guestAccounts.length;
  const normalizedPayCfg = normalizePaymentConfig(paymentConfig || {});
  const qrConfigured = Boolean(normalizedPayCfg.customQrUrl || (normalizedPayCfg.bankCode && normalizedPayCfg.accountNumber));
  const coverPriceLabel = formatVndCurrency(normalizedPayCfg.aieoVipPrice);
  const filteredAccounts = allAccounts.filter(u => {
    if (accountRoleFilter === 'guest') {
      if (u.role === 'teacher' || !u.isGuest) return false;
    } else if (accountRoleFilter === 'student') {
      if (u.role !== 'student' || u.isGuest) return false;
    } else if (accountRoleFilter !== 'all' && u.role !== accountRoleFilter) {
      return false;
    }
    const q = studentSearchQuery.toLowerCase();
    return (u.name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q);
  });

  const getTestCompletionStats = (testId) => {
    const targetTest = (Array.isArray(tests) ? tests : []).find(t => t && t.id === testId);
    const targetCfg = normalizeExamConfig(targetTest);
    const assignedClassSet = new Set(targetCfg.assignedClassIds || []);
    const eligibleStudents =
      assignedClassSet.size > 0
        ? studentAccounts.filter(stu =>
            getUserClassIds(classesDb, stu.username).some(cid => assignedClassSet.has(cid))
          )
        : studentAccounts;
    const testAttempts = (Array.isArray(attempts) ? attempts : []).filter(a => a && a.testId === testId);
    const byStudent = new Map();
    for (const att of testAttempts) {
      const keys = [att.studentId, att.studentUsername].filter(Boolean);
      for (const k of keys) {
        if (!byStudent.has(k)) byStudent.set(k, []);
        byStudent.get(k).push(att);
      }
    }
    const doneList = [];
    const missingList = [];
    for (const stu of eligibleStudents) {
      const stuAttempts = byStudent.get(stu.username) || [];
      const uniqueMap = new Map();
      stuAttempts.forEach(a => uniqueMap.set(a.id, a));
      const list = Array.from(uniqueMap.values());
      if (list.length > 0) {
        const latestAttempt = list[0];
        const numericBands = list
          .map(a => a.overallBand ?? a.scores?.speaking?.band)
          .filter(b => typeof b === 'number' && !Number.isNaN(b));
        const bestBand = numericBands.length > 0 ? Math.max(...numericBands) : null;
        doneList.push({
          account: stu,
          attemptCount: list.length,
          latestAttempt,
          bestBand,
          hasPendingGrade: list.some(a => !a.teacherGraded)
        });
      } else {
        missingList.push({ account: stu });
      }
    }
    return {
      totalStudents: eligibleStudents.length,
      doneList,
      missingList,
      totalSubmissions: testAttempts.length
    };
  };

  const handleOpenCompletionModal = (testId) => {
    const stats = getTestCompletionStats(testId);
    setCompletionFilter(stats.missingList.length > 0 ? 'missing' : 'all');
    setCompletionSearch('');
    setCompletionModalTestId(testId);
  };

  const handleCopyMissingList = (item, missingList) => {
    if (!missingList.length) {
      showToast?.('Tất cả học sinh trong lớp đã hoàn thành bài này!', 'info');
      return;
    }
    const lines = missingList.map((m, idx) => `${idx + 1}. ${m.account.name || m.account.username} (@${m.account.username})`);
    const text = `Danh sách học sinh CHƯA LÀM "${item.title}" (${missingList.length} bạn):\n${lines.join('\n')}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast?.(`Đã sao chép danh sách ${missingList.length} học sinh chưa làm!`, 'success'),
        () => showToast?.('Không thể truy cập clipboard trình duyệt.', 'error')
      );
    }
  };

  const fullExamTests = (tests || []).filter(t => normalizeExamConfig(t).testMode !== 'single_skill');
  const skillExercises = (tests || []).filter(t => normalizeExamConfig(t).testMode === 'single_skill');
  const dailyFolderGroups = getDailyFolderGroups(skillExercises);
  const publicFullExamsCount = fullExamTests.filter(t => normalizeExamConfig(t).visibility !== 'private').length;
  const pendingGradingCount = (attempts || []).filter(a => !a.teacherGraded).length;
  const speakingDailyCompliance = evaluateSpeakingDailyCompliance({
    tests,
    attempts,
    usersDb,
    classesDb,
    viewerUser: currentUser,
    nowMs: Date.now() + (serverClockOffsetMs || 0)
  });
  const itemQuery = itemSearchQuery.trim().toLowerCase();

  const completionStatsById = {};
  (tests || []).forEach(t => {
    if (t?.id) completionStatsById[t.id] = getTestCompletionStats(t.id);
  });

  const matchesItemFilters = (item) => {
    if (itemQuery && !(item.title || '').toLowerCase().includes(itemQuery)) return false;
    if (onlyIncompleteFilter && (completionStatsById[item.id]?.missingList?.length || 0) === 0) return false;
    return true;
  };

  const realExamFullTests = fullExamTests.filter(t => normalizeExamConfig(t).examCategory !== 'periodic_mock');
  const periodicMockFullTests = fullExamTests.filter(t => normalizeExamConfig(t).examCategory === 'periodic_mock');
  const fullExamByCategory = fullExamCategoryFilter === 'periodic_mock'
    ? periodicMockFullTests
    : fullExamCategoryFilter === 'real_exam'
      ? realExamFullTests
      : fullExamTests;
  const filteredFullExamTests = fullExamByCategory.filter(matchesItemFilters);
  const skillFilteredList = exerciseSkillFilter === 'all'
    ? skillExercises
    : exerciseSkillFilter === 'writing_task1'
      ? skillExercises.filter(t => {
          const c = normalizeExamConfig(t);
          return c.focusSkill === 'writing' && c.writingTaskScope === 'task1';
        })
      : exerciseSkillFilter === 'writing_task2'
        ? skillExercises.filter(t => {
            const c = normalizeExamConfig(t);
            return c.focusSkill === 'writing' && c.writingTaskScope !== 'task1';
          })
        : skillExercises.filter(t => normalizeExamConfig(t).focusSkill === exerciseSkillFilter);
  const task2FilteredSkillList = exerciseSkillFilter !== 'writing_task2'
    ? skillFilteredList
    : skillFilteredList.filter(t => {
        if (writingTask2TopicFilter !== 'all') {
          const matchesTopic = writingTask2TopicFilter === '__unclassified__'
            ? !isKnownTask2Topic(getTask2Topic(t))
            : getTask2Topic(t) === writingTask2TopicFilter;
          if (!matchesTopic) return false;
        }
        if (writingTask2QuestionTypeFilter !== 'all') {
          const matchesType = writingTask2QuestionTypeFilter === '__unclassified__'
            ? !isKnownTask2QuestionType(getTask2QuestionType(t))
            : getTask2QuestionType(t) === writingTask2QuestionTypeFilter;
          if (!matchesType) return false;
        }
        return true;
      });
  const filteredSkillExercises = task2FilteredSkillList.filter(matchesItemFilters);

  const SKILL_EXERCISE_BUTTONS = [
    { id: 'speaking_forecast', skill: 'speaking', subOpts: { dailySubCategory: 'speaking_forecast' }, label: '+ Cày Forecast', shortLabel: 'Cày Forecast', icon: Mic, cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 hover:bg-amber-600 hover:text-white' },
    { id: 'reading', skill: 'reading', subOpts: { dailySubCategory: 'shw_1' }, label: '+ Reading (SHW 1-14)', shortLabel: 'Reading', icon: BookOpen, cls: 'bg-white dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] hover:text-[#0369A1] dark:hover:border-[#38BDF8] dark:hover:text-[#38BDF8]' },
    { id: 'listening', skill: 'listening', subOpts: { dailySubCategory: 'listening_shw' }, label: '+ Listening', shortLabel: 'Listening', icon: Headphones, cls: 'bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60 hover:bg-[#0369A1] hover:text-white' },
    { id: 'writing_task1', skill: 'writing', subOpts: { writingTaskScope: 'task1', dailySubCategory: 'w1_map' }, label: '+ Writing Task 1 (W1)', shortLabel: 'Writing W1', icon: PenTool, cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-600 hover:text-white' },
    { id: 'writing_task2', skill: 'writing', subOpts: { writingTaskScope: 'task2', dailySubCategory: 'w2_essay' }, label: '+ Writing Task 2 (W2)', shortLabel: 'Writing W2', icon: PenTool, cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-600 hover:text-white' }
  ];

  const renderManagementItemCard = (t) => {
    const cfg = normalizeExamConfig(t);
    const isExercise = cfg.testMode === 'single_skill';
    const isPrivate = cfg.visibility === 'private';
    const isExpanded = expandedTeacherTestId === t.id;
    const entityLabel = isExercise ? 'bài tập' : 'đề thi';
    const stats = completionStatsById[t.id] || getTestCompletionStats(t.id);
    const completionPct = stats.totalStudents > 0
      ? Math.round((stats.doneList.length / stats.totalStudents) * 100)
      : 0;
    const toggleExpandCard = () => setExpandedTeacherTestId(prev => (prev === t.id ? null : t.id));

    return (
      <div
        key={t.id}
        className={`bg-white dark:bg-[#18181B] rounded-lg border transition-colors min-w-0 ${
          isExpanded
            ? 'border-[#0369A1] dark:border-[#38BDF8] p-4 sm:p-5'
            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]/60 dark:hover:border-zinc-600'
        }`}
      >
        {/* Clean Header Row with Non-Nested Sibling Interactive Controls (WCAG A11y safe) */}
        <div className={`w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 ${isExpanded ? '' : 'px-4 py-3.5'}`}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {renamingTestId === t.id ? (
              <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                <input
                  type="text"
                  autoFocus
                  aria-label={`Tên ${entityLabel} mới`}
                  value={renameDraft}
                  onChange={e => setRenameDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCommitInlineRename(t.id);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setRenamingTestId(null);
                      setRenameDraft('');
                    }
                  }}
                  placeholder={`Nhập tên ${entityLabel} mới...`}
                  className="flex-1 min-w-[160px] px-3 py-1.5 rounded-md bg-white dark:bg-[#09090B] border-2 border-[#0369A1] dark:border-[#38BDF8] text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCommitInlineRename(t.id)}
                  className="px-3 py-1.5 min-h-[34px] rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                  title="Lưu tên mới (Enter)"
                >
                  <Check className="w-3.5 h-3.5" /> Lưu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingTestId(null);
                    setRenameDraft('');
                  }}
                  aria-label="Hủy đổi tên"
                  className="px-2.5 py-1.5 min-h-[34px] rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-200 dark:hover:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] text-xs font-semibold flex items-center gap-1 transition-colors"
                  title="Hủy (Esc)"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleExpandCard}
                  aria-expanded={isExpanded}
                  className="flex-1 min-w-0 flex flex-wrap items-center gap-2 text-left py-0.5 rounded-md hover:opacity-90 transition"
                >
                  <span
                    className={`text-xs font-semibold uppercase px-2 py-0.5 rounded-md border shrink-0 ${
                      isExercise
                        ? 'bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60'
                        : cfg.examCategory === 'periodic_mock'
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                    }`}
                  >
                    {isExercise
                      ? `DAILY • ${
                          cfg.focusSkill === 'speaking'
                            ? (cfg.dailySubCategory === 'speaking_forecast' ? 'FORECAST SPEAKING' : 'DAILY SPEAKING')
                            : cfg.focusSkill === 'writing'
                              ? (cfg.writingTaskScope === 'task1' ? 'WRITING TASK 1 (W1)' : 'WRITING TASK 2 (W2)')
                              : (cfg.focusSkill || 'skill').toUpperCase()
                        }`
                      : `${cfg.examCategory === 'periodic_mock' ? 'MOCK ĐỊNH KỲ' : 'THỰC CHIẾN'} • ${formatVndCurrency(getTestPurchasePriceVnd(t))}`}
                  </span>
                  {isExercise && cfg.focusSkill === 'speaking' && (() => {
                    const spMeta = normalizeSpeakingSection(t.speaking);
                    if (spMeta.speakingTrack === 'daily') {
                      return (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-md border bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 shrink-0">
                          DAILY {spMeta.dailyDate ? `• ${spMeta.dailyDate}` : ''}
                        </span>
                      );
                    }
                    if (spMeta.speakingTrack === 'exam_room' || cfg.examPurpose === 'real_exam') {
                      return (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-md border bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 shrink-0">
                          THI THẬT {spMeta.hasRoomPassword || spMeta.roomPassword || cfg.hasExamPassword || cfg.examPassword ? '(Có Pass)' : ''}
                        </span>
                      );
                    }
                    return null;
                  })()}
                  {isExercise && ['reading', 'listening'].includes(cfg.focusSkill) && getDailyFolderName(t) && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md border bg-[#F8FAFC] dark:bg-[#09090B] text-[#0369A1] dark:text-[#38BDF8] border-[#E2E8F0] dark:border-[#27272A] shrink-0">
                      Thư mục: {getDailyFolderName(t)}
                    </span>
                  )}
                  {(() => {
                    const spMeta = cfg.focusSkill === 'speaking' ? normalizeSpeakingSection(t.speaking) : null;
                    const activePass = String(spMeta?.roomPassword || cfg.examPassword || '').trim();
                    const hasPassFlag = Boolean(activePass || spMeta?.hasRoomPassword || cfg.hasExamPassword);
                    if (!hasPassFlag) return null;
                    return (
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md border bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60 inline-flex items-center gap-1 shrink-0">
                        <Key className="w-3 h-3" />
                        Pass: {activePass || 'Đã bật'}
                      </span>
                    );
                  })()}
                  <h2 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm sm:text-base leading-snug break-words min-w-0">
                    {t.title}
                  </h2>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingTestId(t.id);
                    setRenameDraft(t.title || '');
                  }}
                  title={`Đổi nhanh tên ${entityLabel} ngay tại đây`}
                  className="min-h-[32px] text-xs font-semibold px-2.5 py-1 rounded-md bg-white dark:bg-[#09090B] hover:bg-[#F0F9FF] dark:hover:bg-sky-950/40 text-[#0F172A] dark:text-[#FAFAFA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] transition-colors inline-flex items-center gap-1 shrink-0"
                >
                  <Edit className="w-3 h-3" /> Đổi tên
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-start sm:justify-end flex-shrink-0">
            {cfg.scheduleMode !== 'flexible' && cfg.dueAt && (() => {
              const sched = evaluateTestSchedule(cfg);
              return (
                <span
                  className={`min-h-[32px] text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 border tabular-nums ${
                    sched.lockedBySchedule
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  {cfg.scheduleMode === 'deadline_lock' ? 'Khóa sau ' : 'Hạn '}
                  {formatViDateTime(cfg.dueAt)}
                </span>
              );
            })()}
            <button
              type="button"
              onClick={() => handleOpenCompletionModal(t.id)}
              title="Kiểm tra học sinh đã làm và chưa làm bài này"
              className={`min-h-[32px] text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors border tabular-nums ${
                stats.totalStudents === 0
                  ? 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                  : stats.missingList.length > 0
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-950/60'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
              }`}
            >
              {stats.totalStudents === 0 ? (
                <>
                  <Users className="w-3 h-3" /> 0 HS
                </>
              ) : stats.missingList.length > 0 ? (
                <>
                  <AlertCircle className="w-3 h-3" /> Chưa làm: {stats.missingList.length}/{stats.totalStudents} HS
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3 h-3" /> Đủ {stats.doneList.length}/{stats.totalStudents} HS
                </>
              )}
            </button>

            {isExercise && ['listening', 'reading', 'writing'].includes(cfg.focusSkill) && (
              <button
                type="button"
                data-testid={`open-daily-scoreboard-${t.id}`}
                onClick={() => setDailyScoreboardTest({ id: t.id, title: t.title, focusSkill: cfg.focusSkill })}
                title="Xem nhanh bảng điểm chi tiết theo từng Team / Lớp"
                className="min-h-[32px] text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors border bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60 hover:bg-[#0369A1] hover:text-white dark:hover:bg-[#0284C7] dark:hover:text-white"
              >
                <Trophy className="w-3 h-3" /> Bảng điểm lớp
              </button>
            )}

            <button
              type="button"
              onClick={() => toggleTestVisibility(t.id)}
              title="Bấm để chuyển Công khai / Chỉ mình tôi thấy"
              className={`min-h-[32px] text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors border ${
                isPrivate
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-950/60'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
              }`}
            >
              {isPrivate ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
              {isPrivate ? 'Chỉ mình tôi' : 'Công khai'}
            </button>

            <button
              type="button"
              onClick={() => handleDeleteTest(t)}
              data-testid={`teacher-quick-delete-${t.id}`}
              title={`Xóa ${entityLabel} này`}
              aria-label={`Xóa ${t.title}`}
              className="min-h-[32px] text-xs font-semibold px-2.5 py-1 rounded-md bg-white dark:bg-[#09090B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-[#27272A] transition-colors inline-flex items-center gap-1 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa
            </button>

            <button
              type="button"
              onClick={toggleExpandCard}
              aria-label={isExpanded ? `Thu gọn ${t.title}` : `Mở rộng ${t.title}`}
              aria-expanded={isExpanded}
              className="p-1.5 min-h-[32px] min-w-[32px] rounded-md hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] flex items-center justify-center transition-colors"
            >
              <ChevronDown
                className={`w-4 h-4 text-[#475569] dark:text-[#A1A1AA] transition-transform duration-200 ${
                  isExpanded ? 'rotate-180 text-[#0369A1] dark:text-[#38BDF8]' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {/* Expanded Details Panel */}
        {isExpanded && (() => {
          const listeningTracks = getListeningTracks(t.listening);
          const listeningTracksCount = listeningTracks.length;
          const hasListeningAudio = listeningTracks.some(tr => !!tr.audioUrl);
          const hasListeningImg = listeningTracks.some(tr => !!tr.imageUrl);
          const passagesCount = getReadingPassages(t.reading).length;
          const hasReadingImg = getReadingPassages(t.reading).some(p => !!p.imageUrl);

          return (
            <div className="mt-4 pt-4 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                  {isExercise ? (
                    <span className="text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] font-semibold px-2.5 py-1 rounded-md border border-[#BAE6FD] dark:border-sky-800/60">
                      {cfg.focusSkill === 'speaking'
                        ? `Speaking: ${getSpeakingQuestionItems(t.speaking, 'all').length} câu (Part 1·2·3)`
                        : cfg.focusSkill === 'listening'
                        ? `Bài tập Listening: ${t.listening?.questions?.length || 0} câu (${cfg.durations.listening}p)`
                        : cfg.focusSkill === 'reading'
                        ? `Bài tập Reading: ${t.reading?.questions?.length || 0} câu (${cfg.durations.reading}p)`
                        : `${cfg.writingTaskScope === 'task1' ? 'Bài tập Writing Task 1 (W1)' : 'Bài tập Writing Task 2 (W2)'} (${cfg.durations.writing}p)`}
                    </span>
                  ) : (
                    <>
                      <span className="text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] font-semibold px-2.5 py-1 rounded-md border border-[#BAE6FD] dark:border-sky-800/60">
                        Listening: {t.listening?.questions?.length || 0} • Reading: {t.reading?.questions?.length || 0} • Speaking: {getSpeakingQuestionItems(t.speaking, 'all').length}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold px-2.5 py-1 rounded-md">
                        <Clock className="w-3 h-3" /> {cfg.durations.listening}p L • {cfg.durations.reading}p R • {cfg.durations.writing}p W • {cfg.durations.speaking}p S
                      </span>
                    </>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold px-2.5 py-1 rounded-md">
                    {cfg.maxAttempts === 0 ? <InfinityIcon className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {cfg.maxAttempts === 0 ? 'Luyện tự do' : `Tối đa ${cfg.maxAttempts} lần`}
                  </span>
                  {!isExercise && cfg.sequentialMode && (
                    <span className="text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 font-semibold px-2.5 py-1 rounded-md">
                      Tuần tự: {cfg.order.map(s => s[0].toUpperCase()).join('→')}
                    </span>
                  )}
                  {(!isExercise || cfg.focusSkill === 'listening') && (
                    hasListeningAudio ? (
                      <span className="inline-flex items-center gap-1 text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] font-semibold px-2.5 py-1 rounded-md border border-[#BAE6FD] dark:border-sky-800/60">
                        <Music className="w-3 h-3" /> {listeningTracksCount > 1 ? `${listeningTracksCount} chủ đề nghe` : 'Đã đính kèm Audio'}
                      </span>
                    ) : listeningTracksCount > 1 || hasListeningImg ? (
                      <span className="inline-flex items-center gap-1 text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] font-semibold px-2.5 py-1 rounded-md border border-[#BAE6FD] dark:border-sky-800/60">
                        <Headphones className="w-3 h-3" /> {listeningTracksCount} chủ đề nghe {hasListeningImg ? '(có ảnh)' : '(AI Voice)'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-medium px-2.5 py-1 rounded-md">
                        <Volume2 className="w-3 h-3" /> Dùng AI Voice (TTS)
                      </span>
                    )
                  )}
                  {(!isExercise || cfg.focusSkill === 'reading') && (hasReadingImg || passagesCount > 1) && (
                    <span className="inline-flex items-center gap-1 text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                      <ImageIcon className="w-3 h-3" /> {passagesCount} bài Reading
                    </span>
                  )}
                  {(!isExercise || cfg.focusSkill === 'writing') && t.writing?.task1?.imageUrl && (
                    <span className="inline-flex items-center gap-1 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] font-semibold px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#27272A]">
                      <BarChart2 className="w-3 h-3" /> Có biểu đồ Task 1
                    </span>
                  )}
                  {getAssignedClassNames(cfg.assignedClassIds, classesDb).length > 0 ? (
                    getAssignedClassNames(cfg.assignedClassIds, classesDb).map(cls => (
                      <span
                        key={cls.id}
                        className="inline-flex items-center gap-1 text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] font-semibold px-2.5 py-1 rounded-md border border-[#BAE6FD] dark:border-sky-800/60"
                      >
                        <Layers className="w-3 h-3" /> Lớp: {cls.name}
                      </span>
                    ))
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold px-2.5 py-1 rounded-md">
                      <Globe className="w-3 h-3" /> Tất cả lớp
                    </span>
                  )}
                </div>
                {(() => {
                  const tags = getEffectiveTestHashtags(t);
                  if (!tags.length) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {tags.map(item => (
                        <span
                          key={item.tag}
                          className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                            item.kind === 'real_exam'
                              ? 'bg-[#991B1B] text-white border-rose-700'
                              : item.kind === 'password'
                              ? 'bg-[#0369A1] text-white border-[#075985]'
                              : item.kind === 'daily'
                              ? 'bg-amber-700 text-white border-amber-600'
                              : item.kind === 'forecast'
                              ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700/60'
                              : 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD] dark:bg-sky-950/40 dark:text-[#38BDF8] dark:border-sky-800/60'
                          }`}
                        >
                          {item.tag}
                        </span>
                      ))}
                    </div>
                  );
                })()}
                {t.description && (
                  <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed max-w-2xl break-words">{t.description}</p>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
                <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> {isExercise ? 'Thời gian làm bài (phút)' : 'Thời gian từng phần (phút)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openExamBuilder(t, 'general')}
                      className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                    >
                      Cài đặt chi tiết →
                    </button>
                  </div>
                  <div className={`grid gap-1.5 ${cfg.order.length === 1 ? 'grid-cols-1 max-w-[200px]' : 'grid-cols-2 sm:grid-cols-3'}`}>
                    {cfg.order.map((sId, sIdx) => (
                      <div key={sId} className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md p-2 text-center min-w-0">
                        <span className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase">
                          {cfg.order.length > 1 ? `${sIdx + 1}. ` : ''}{sId === 'listening' ? 'Nghe' : sId === 'reading' ? 'Đọc' : sId === 'speaking' ? 'Nói AI' : 'Viết'}
                        </span>
                        <div className="flex items-center justify-center gap-1 mt-1">
                          <input
                            key={`${t.id}-${sId}-${cfg.durations[sId]}`}
                            type="number"
                            min={1}
                            max={180}
                            defaultValue={cfg.durations[sId]}
                            onBlur={e => {
                              const parsed = Math.max(1, Math.min(180, Number(e.target.value) || cfg.durations[sId]));
                              e.target.value = String(parsed);
                              if (parsed !== cfg.durations[sId]) {
                                updateTestQuickDuration(t.id, sId, parsed);
                              }
                            }}
                            onKeyDown={e => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            title="Nhập số phút rồi bấm ra ngoài hoặc nhấn Enter để lưu"
                            className="w-12 px-1 py-0.5 text-center bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                          />
                          <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold">p</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {!isExercise && (
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                      {cfg.sequentialMode
                        ? 'Hết giờ từng phần sẽ tự động chuyển sang phần tiếp theo.'
                        : 'Đang cho phép chuyển tự do giữa các phần.'}
                    </p>
                  )}
                </div>

                {/* 4 Quick Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">Hiển thị {entityLabel} cho HS</p>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                        {isPrivate ? 'Đang ẩn - HS chưa thấy' : 'Công khai - HS làm được'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleTestVisibility(t.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors flex-shrink-0 ${
                        isPrivate
                          ? 'bg-amber-600 hover:bg-amber-700 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {isPrivate ? <EyeOff className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                      {isPrivate ? 'Đang Ẩn' : 'Công Khai'}
                    </button>
                  </div>

                  <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">Chế độ Luyện / Thi thật</p>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                        {cfg.maxAttempts === 1
                          ? 'Thi thật: Chỉ làm 1 lần'
                          : cfg.maxAttempts === 0
                          ? 'Luyện tự do: Nhiều lần'
                          : `Giới hạn ${cfg.maxAttempts} lần`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleTestExamMode(t.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors flex-shrink-0 ${
                        cfg.maxAttempts === 1
                          ? 'bg-rose-700 hover:bg-rose-800 text-white'
                          : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                      }`}
                    >
                      {cfg.maxAttempts === 1 ? 'Thi Thật' : cfg.maxAttempts === 0 ? 'Thi Thử' : `Tối đa ${cfg.maxAttempts}`}
                    </button>
                  </div>

                  <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">Xem đáp án đúng</p>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                        {t.allowViewAnswers ? 'HS xem được sau khi nộp' : 'Đang ẩn đáp án đúng'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleTestAllowViewAnswers(t.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors flex-shrink-0 ${
                        t.allowViewAnswers
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-100 dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                      }`}
                    >
                      {t.allowViewAnswers ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" /> Đã Mở
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" /> Đang Khóa
                        </>
                      )}
                    </button>
                  </div>

                  <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">Chống gian lận (Ẩn với HS)</p>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                        {cfg.antiCheatEnabled ? 'Đếm tab, khóa chuột phải & Extension' : 'Đang tắt - làm tự do'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleTestAntiCheat(t.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors flex-shrink-0 ${
                        cfg.antiCheatEnabled
                          ? 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                          : 'bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-100 dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                      }`}
                    >
                      {cfg.antiCheatEnabled ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" /> Đang Bật
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> Đang Tắt
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Class Student Completion Tracker Box */}
              <div className="p-3.5 sm:p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap tabular-nums">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                      <ClipboardList className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                      Theo Dõi Học Sinh Làm Bài:
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300">
                      Đã làm: {stats.doneList.length}/{stats.totalStudents} HS
                    </span>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${
                        stats.missingList.length > 0
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                          : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                      }`}
                    >
                      Chưa làm: {stats.missingList.length} HS
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {stats.missingList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCopyMissingList(t, stats.missingList)}
                        className="px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-semibold transition-colors flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Copy DS Chưa Làm
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenCompletionModal(t.id)}
                      className="px-2.5 py-1 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors flex items-center gap-1 tabular-nums"
                    >
                      <Users className="w-3 h-3" /> Kiểm Tra Chi Tiết ({stats.totalStudents} HS)
                    </button>
                  </div>
                </div>

                {stats.totalStudents > 0 && (
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#27272A] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        completionPct === 100 ? 'bg-emerald-600' : 'bg-[#0369A1] dark:bg-[#38BDF8]'
                      }`}
                      style={{ width: `${completionPct}%` }}
                    />
                  </div>
                )}

                {stats.totalStudents === 0 ? (
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    Chưa có tài khoản học sinh nào trong danh sách tài khoản.
                  </p>
                ) : stats.missingList.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-rose-700 dark:text-rose-300">Còn thiếu:</span>
                    {stats.missingList.slice(0, 6).map(({ account }) => (
                      <span
                        key={account.username}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-rose-200 dark:border-rose-800/60 text-[#0F172A] dark:text-[#FAFAFA] font-medium"
                      >
                        {account.name || account.username}
                      </span>
                    ))}
                    {stats.missingList.length > 6 && (
                      <button
                        type="button"
                        onClick={() => handleOpenCompletionModal(t.id)}
                        className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold hover:underline"
                      >
                        +{stats.missingList.length - 6} bạn nữa...
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> 100% học sinh trong lớp đã làm bài này.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] dark:border-[#27272A] pt-3 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => openExamBuilder(t, 'general')}
                    className="bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] font-semibold px-3 py-1.5 rounded-md transition-colors flex items-center gap-1"
                  >
                    <Clock className="w-3.5 h-3.5" /> Sửa Tên &amp; Cài Đặt Chung
                  </button>
                  <button
                    type="button"
                    onClick={() => openExamBuilder(t, isExercise && cfg.focusSkill ? cfg.focusSkill : 'reading')}
                    className="bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] font-semibold px-3 py-1.5 rounded-md transition-colors flex items-center gap-1"
                  >
                    <Edit className="w-3.5 h-3.5" /> Soạn Câu Hỏi &amp; Nội Dung
                  </button>
                  <button
                    type="button"
                    onClick={() => startExam?.(t.id)}
                    className="bg-[#F0F9FF] dark:bg-sky-950/40 hover:bg-[#0369A1] text-[#0369A1] hover:text-white dark:text-[#38BDF8] dark:hover:bg-[#0284C7] dark:hover:text-white font-semibold px-3 py-1.5 rounded-md transition-colors flex items-center gap-1 border border-[#BAE6FD] dark:border-sky-800/60"
                    title={`Mở giao diện làm bài như học sinh để kiểm tra ${entityLabel} (kể cả khi Đang Ẩn)`}
                  >
                    <Play className="w-3.5 h-3.5" /> {isExercise ? 'Làm Thử Bài Tập' : 'Làm Thử Đề Thi'}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleDuplicateTest(t)}
                    className="p-1.5 rounded-md bg-white dark:bg-[#09090B] hover:bg-[#F0F9FF] dark:hover:bg-sky-950/40 text-[#475569] dark:text-[#A1A1AA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] transition-colors"
                    title={`Nhân bản ${entityLabel} (Bản sao tự động ở chế độ Riêng tư)`}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTest(t)}
                    className="p-1.5 rounded-md bg-white dark:bg-[#09090B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-[#27272A] transition-colors"
                    title={`Xóa ${entityLabel} này`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedTeacherTestId(null)}
                    className="px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-200 dark:hover:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] font-semibold transition-colors"
                  >
                    Thu gọn
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    );
  };

  const room = normalizeRoomObject(roomsDb[currentRoomPin] || { pin: currentRoomPin, pass: 'ielts', players: {} }, currentRoomPin);
  const allRoomsList = Object.values(roomsDb || {}).map(r => normalizeRoomObject(r, r.pin));
  const lobbyPlayersList = Object.values(room.lobbyPlayers || {});
  const leaderboardPlayers = Object.values(room.players || {}).sort((a, b) => b.score - a.score);

  const navSections = [
    {
      title: 'Giảng Dạy & Đề Thi',
      items: [
        { id: 'tests', label: 'Thực Chiến & Mock', count: fullExamTests.length, icon: BookOpen },
        { id: 'skill_exercises', label: 'Daily Zone (Miễn Phí)', count: skillExercises.length, icon: Zap },
        { id: 'daily_progress', label: 'Tiến độ SuperHomework', count: dailyFolderGroups.length, icon: ClipboardList },
        {
          id: 'grading',
          label: 'Chấm Bài & Giám Sát',
          count: pendingGradingCount > 0 ? `${pendingGradingCount} chờ` : attempts.length,
          highlightCount: pendingGradingCount > 0,
          icon: PenTool
        },
        {
          id: 'deadline_matrix',
          label: 'Ma Trận Hạn Nộp',
          count: officialStudentAccounts.length,
          icon: CalendarClock
        },
        {
          id: 'item_analysis',
          label: 'Câu Hay Sai Theo Lớp',
          count: fullExamTests.length + skillExercises.length,
          icon: BarChart2
        }
      ]
    },
    {
      title: 'Lớp Học & Thành Viên',
      items: [
        { id: 'classes', label: 'Quản Lý Lớp Học', count: Object.keys(classesDb || {}).length, icon: Layers },
        { id: 'accounts', label: 'Tài Khoản Lớp', count: allAccounts.length, icon: Users },
        { id: 'game_room', label: 'Phòng Game PIN', count: `#${currentRoomPin}`, icon: Trophy }
      ]
    },
    {
      title: 'Quản Trị & Vận Hành',
      items: [
        { id: 'trash_audit', label: 'Thùng Rác & Nhật Ký', count: deletedTests.length, icon: Trash2 },
        { id: 'vouchers_retention', label: 'Mã Ưu Đãi & Nhắc VIP', count: vouchers.length, icon: Award },
        {
          id: 'system_monitor',
          label: isViewerSuperAdmin ? 'Phòng Thi Live & R2' : 'Phòng Thi Trực Tiếp',
          count: 'LIVE',
          icon: Activity
        },
        ...(isViewerSuperAdmin
          ? [
              { id: 'finance_ledger', label: 'Quản Lý Thu Chi', count: 'XLSX', icon: Wallet }
            ]
          : [])
      ]
    }
  ];

  const allNavItems = navSections.flatMap(sec => sec.items);

  return (
    <>
    <div
      className="apple-view-enter max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-7 pb-10 space-y-5 scroll-mt-20"
      onAnimationEnd={e => {
        if (e.currentTarget === e.target) {
          e.currentTarget.classList.remove('apple-view-enter');
        }
      }}
    >
      {/* Compact Workspace Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
              Quản Lý &amp; Giảng Dạy
            </h1>
            {isViewerSuperAdmin && (
              <span
                title="Super Admin"
                className="inline-flex items-center gap-1 bg-[#F8FAFC] dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-0.5 rounded-md text-xs font-semibold"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> ADMIN
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] mt-0.5 max-w-2xl tabular-nums">
            IELTS Nha Trang · {fullExamTests.length} đề thi · {skillExercises.length} bài tập kỹ năng · {studentAccountsCount} học viên{guestAccountsCount > 0 ? ` · ${guestAccountsCount} khách` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openExamBuilder(null, 'general', [], 'real_exam')}
            className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Thực Chiến (100k)
          </button>
          <button
            type="button"
            onClick={() => openExamBuilder(null, 'general', [], 'real_exam')}
            className="bg-[#F0F9FF] hover:bg-[#0369A1] dark:bg-sky-950/40 dark:hover:bg-[#0284C7] text-[#0369A1] hover:text-white dark:text-[#38BDF8] dark:hover:text-white border border-[#BAE6FD] dark:border-sky-800/60 text-xs font-semibold px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
            title="Mở trình tạo nhanh bằng 4 file cùng lúc: Listening + Reading + Writing + Speaking"
          >
            <Zap className="w-3.5 h-3.5" /> Tạo Nhanh 4 File (L·R·W·S)
          </button>
          <button
            type="button"
            onClick={() => openExamBuilder(null, 'general', [], 'periodic_mock')}
            className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Mock Định Kỳ (300k)
          </button>
          <button
            type="button"
            onClick={() => setTeacherHubTab('system_monitor')}
            className={`text-xs font-semibold px-3.5 py-2 rounded-md border transition-colors flex items-center gap-1.5 ${
              teacherHubTab === 'system_monitor'
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
            }`}
            title="Mở Phòng Thi Trực Tiếp (Live Exam Monitor cho Mock Test 300k)"
          >
            <Activity className="w-4 h-4" /> Phòng Thi Live (300k)
          </button>
          <button
            type="button"
            onClick={() => setShowNotifyModal(true)}
            className="bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Thông Báo
            {notifications.length > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold tabular-nums">
                {notifications.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Slim Speaking Daily Missing Compliance Bar */}
      {speakingDailyCompliance.missingStudentSummaries.length > 0 && (
        <div className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-700/60 rounded-lg px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-700 text-white text-xs font-semibold uppercase">
              <Flame className="w-3 h-3" /> Cảnh Báo Speaking Daily ({speakingDailyCompliance.todayKey})
            </span>
            <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
              Còn {speakingDailyCompliance.missingStudentSummaries.length} HS chưa nộp:
            </span>
            <span className="text-rose-800 dark:text-rose-300 font-semibold truncate max-w-full sm:max-w-xl">
              {speakingDailyCompliance.missingStudentSummaries
                .slice(0, 6)
                .map(s => `${s.student.name || s.student.username} (${s.missingTests.length})`)
                .join(', ')}
              {speakingDailyCompliance.missingStudentSummaries.length > 6
                ? ` +${speakingDailyCompliance.missingStudentSummaries.length - 6}`
                : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNotifyMissingDaily && speakingDailyCompliance.mandatoryDailyTests.length > 0 && (() => {
              const primaryMissingReport =
                speakingDailyCompliance.perTest.find(r => r.missingStudents.length > 0) ||
                speakingDailyCompliance.perTest[0];
              if (!primaryMissingReport) return null;
              return (
                <button
                  type="button"
                  onClick={() =>
                    onNotifyMissingDaily(
                      primaryMissingReport.test,
                      speakingDailyCompliance.missingStudentSummaries.map(s => s.student)
                    )
                  }
                  className="px-3 py-1.5 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1 tabular-nums"
                >
                  <Megaphone className="w-3.5 h-3.5" /> Báo &amp; Nhắc Ngay ({speakingDailyCompliance.missingStudentSummaries.length} HS)
                </button>
              );
            })()}
            <button
              type="button"
              onClick={() => {
                setExerciseSkillFilter('speaking');
                setTeacherHubTab('skill_exercises');
              }}
              className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold transition-colors"
            >
              Xem chi tiết
            </button>
          </div>
        </div>
      )}

      {/* Mobile Horizontal Quick Nav + Settings */}
      <div className="lg:hidden space-y-2 min-w-0">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1">
          {allNavItems.map(tab => {
            const IconComp = tab.icon;
            const isActive = teacherHubTab === tab.id || (tab.id === 'accounts' && teacherHubTab === 'students');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTeacherHubTab(tab.id)}
                className={`px-3 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors ${
                  isActive
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                    : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                <span className={`text-xs font-semibold tabular-nums ${isActive ? 'opacity-90' : 'text-[#475569] dark:text-[#A1A1AA]'}`}>
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>
        {(onOpenMailConfig || (isViewerSuperAdmin && onOpenPaymentConfig) || onOpenApiKeyModal || (isViewerSuperAdmin && onOpenAdminTitleManager)) && (
          <div className="flex flex-wrap items-center gap-2">
            {onOpenMailConfig && (
              <button
                type="button"
                onClick={onOpenMailConfig}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 ${
                  mailConfigured
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                }`}
              >
                <Mail className="w-3.5 h-3.5" /> Email OTP: {mailConfigured ? 'Đang bật' : 'Chưa cài'}
              </button>
            )}
            {isViewerSuperAdmin && onOpenPaymentConfig && (
              <button
                type="button"
                onClick={onOpenPaymentConfig}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 ${
                  qrConfigured
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" /> QR &amp; Giá Tiền ({coverPriceLabel})
              </button>
            )}
            {onOpenApiKeyModal && (
              <button
                type="button"
                onClick={onOpenApiKeyModal}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] inline-flex items-center gap-1.5"
              >
                <Key className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Gemini AI Key
              </button>
            )}
            {onOpenEssayTown && (
              <>
                <button
                  type="button"
                  data-testid="teacher-open-essaytown-btn"
                  onClick={onOpenEssayTown}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300"
                >
                  <span>
                    EssayTown ({essayTownStudentAccess ? 'Open' : 'GV / Admin Test'})
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="teacher-reset-essaytown-btn"
                  disabled={resettingEssayTown}
                  onClick={handleResetEssayTownLv1}
                  title="Reset thị trấn EssayTown test của riêng bạn về Lv.1 để kiểm tra vận hành từ đầu"
                  className="px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{resettingEssayTown ? 'Đang reset...' : 'Reset Lv.1'}</span>
                </button>
              </>
            )}
            {!isViewerSuperAdmin && onOpenVipCheckout && (() => {
              const teacherHasVip = hasActiveAieoVip(currentUser);
              return (
                <button
                  type="button"
                  data-testid="teacher-buy-vip-btn"
                  onClick={() => onOpenVipCheckout(teacherHasVip)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                    teacherHasVip
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                      : 'bg-[#991B1B] hover:bg-[#B91C1C] border-[#991B1B] text-white'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>{teacherHasVip ? 'Gia hạn IELTS VIP' : 'Mua Gói IELTS VIP'}</span>
                </button>
              );
            })()}
            {isViewerSuperAdmin && onOpenAdminTitleManager && (
              <button
                type="button"
                onClick={() => onOpenAdminTitleManager(null)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" /> Danh Hiệu
              </button>
            )}
            {isViewerSuperAdmin && onPreviewMaintenance && (
              <button
                type="button"
                data-testid="admin-preview-server-error-mobile-btn"
                onClick={() => onPreviewMaintenance('server_error')}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5"
              >
                <ShieldAlert className="w-3.5 h-3.5" /> Mẫu Sập Server
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace (Desktop Sidebar + Content Area) */}
      <div className="grid grid-cols-1 lg:grid-cols-[272px_minmax(0,1fr)] gap-5 xl:gap-6 items-start">
        <aside className="hidden lg:block bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3 space-y-5 sticky top-20">
          {navSections.map(section => (
            <div key={section.title} className="space-y-1">
              <p className="px-2.5 pb-1 text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                {section.title}
              </p>
              {section.items.map(tab => {
                const IconComp = tab.icon;
                const isActive =
                  teacherHubTab === tab.id || (tab.id === 'accounts' && teacherHubTab === 'students');
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTeacherHubTab(tab.id)}
                    className={`w-full px-2.5 py-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-between gap-1.5 ${
                      isActive
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                        : 'text-[#0F172A] dark:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <IconComp className="w-4 h-4 shrink-0" />
                      <span className="whitespace-nowrap">{tab.label}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums shrink-0 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : tab.highlightCount
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}

          {(onOpenMailConfig || (isViewerSuperAdmin && onOpenPaymentConfig) || onOpenApiKeyModal || (isViewerSuperAdmin && onOpenAdminTitleManager)) && (
            <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-1">
              <p className="px-2.5 pb-1 text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                Cài Đặt &amp; Quản Trị
              </p>
              {onOpenMailConfig && (
                <button
                  type="button"
                  onClick={onOpenMailConfig}
                  className="w-full px-2.5 py-2 rounded-md text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] transition-colors flex items-center justify-between gap-1.5"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Mail className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                    <span className="whitespace-nowrap">{mailConfigured ? 'Email OTP: Đang bật' : 'Cấu hình Email OTP'}</span>
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${mailConfigured ? 'bg-emerald-600' : 'bg-amber-600'}`}
                    title={mailConfigured ? 'Đã bật' : 'Chưa cài'}
                  />
                </button>
              )}
              {isViewerSuperAdmin && onOpenPaymentConfig && (
                <button
                  type="button"
                  onClick={onOpenPaymentConfig}
                  className="w-full px-2.5 py-2 rounded-md text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] transition-colors flex items-center justify-between gap-1.5"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <QrCode className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                    <span className="whitespace-nowrap">QR &amp; Giá Tiền ({coverPriceLabel})</span>
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${qrConfigured ? 'bg-emerald-600' : 'bg-amber-600'}`}
                    title={qrConfigured ? 'Đã cài' : 'Chưa cài'}
                  />
                </button>
              )}
              {onOpenApiKeyModal && (
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="w-full px-2.5 py-2 rounded-md text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] transition-colors flex items-center justify-between gap-1.5"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Key className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="whitespace-nowrap">Gemini AI Key</span>
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${aiConfigured ? 'bg-emerald-600' : 'bg-slate-400 dark:bg-zinc-600'}`}
                  />
                </button>
              )}
              {isViewerSuperAdmin && onOpenAdminTitleManager && (
                <button
                  type="button"
                  onClick={() => onOpenAdminTitleManager(null)}
                  className="w-full px-2.5 py-2 rounded-md text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 transition-colors flex items-center gap-2"
                >
                  <Crown className="w-4 h-4 shrink-0" />
                  <span className="truncate">Quản Lý &amp; Tạo Danh Hiệu</span>
                </button>
              )}
              {isViewerSuperAdmin && onPreviewMaintenance && (
                <button
                  type="button"
                  data-testid="admin-preview-server-error-btn"
                  onClick={() => onPreviewMaintenance('server_error')}
                  className="w-full px-2.5 py-2 rounded-md text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 transition-colors flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span className="truncate">Ví dụ Lỗi / Sập Server</span>
                </button>
              )}
            </div>
          )}
        </aside>

        <div
          key={`teacher-workspace-${teacherHubTab}`}
          className="apple-view-enter min-w-0 space-y-5"
          onAnimationEnd={e => {
            if (e.currentTarget === e.target) {
              e.currentTarget.classList.remove('apple-view-enter');
            }
          }}
        >

      {teacherHubTab === 'daily_progress' && (
        <DailyFolderProgressPanel
          attempts={attempts}
          classesDb={classesDb}
          handleCreateNotification={handleCreateNotification}
          openSingleSkillBuilder={openSingleSkillBuilder}
          showToast={showToast}
          studentAccounts={studentAccounts}
          tests={skillExercises}
        />
      )}

      {teacherHubTab === 'deadline_matrix' && (
        <ClassDeadlineMatrixPanel
          tests={tests}
          attempts={attempts}
          classesDb={classesDb}
          studentAccounts={officialStudentAccounts}
          handleCreateNotification={handleCreateNotification}
          openTeacherGradingModal={openTeacherGradingModal}
          showToast={showToast}
        />
      )}

      {teacherHubTab === 'item_analysis' && (
        <ClassItemAnalysisPanel
          tests={tests}
          attempts={attempts}
          classesDb={classesDb}
          studentAccounts={officialStudentAccounts}
          showToast={showToast}
        />
      )}

      {teacherHubTab === 'trash_audit' && (
        <AdminTrashAndAuditPanel
          deletedTests={deletedTests}
          adminAuditLogs={adminAuditLogs}
          dispatchSyncAction={dispatchSyncAction}
          showToast={showToast}
        />
      )}

      {teacherHubTab === 'vouchers_retention' && (
        <AdminVoucherAndRetentionPanel
          vouchers={vouchers}
          usersDb={usersDb}
          dispatchSyncAction={dispatchSyncAction}
          showToast={showToast}
        />
      )}

      {teacherHubTab === 'system_monitor' && (
        <AdminSystemMonitorPanel showToast={showToast} isSuperAdmin={isViewerSuperAdmin} />
      )}

      {teacherHubTab === 'finance_ledger' && isViewerSuperAdmin && (
        <AdminFinancePanel showToast={showToast} />
      )}

      {/* Tab 2: Kho Bài Tập Daily Zone (Miễn Phí - Từng Kỹ Năng Riêng) */}
      {teacherHubTab === 'skill_exercises' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                Tạo Bài Tập Daily Zone (Miễn Phí - Làm Lại Không Giới Hạn)
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 max-w-2xl">
                Chọn kỹ năng để soạn bài tập lẻ có thể cài Mật Khẩu Team và giao theo lớp.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {SKILL_EXERCISE_BUTTONS.map(sk => {
                  const IconComp = sk.icon;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => openSingleSkillBuilder?.(sk.skill, null, [], sk.subOpts)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors flex items-center gap-1.5 ${sk.cls}`}
                    >
                      <IconComp className="w-3.5 h-3.5" />
                      <span>{sk.label}</span>
                    </button>
                  );
                })}
              </div>
              {onAssignFolderClasses && filteredSkillExercises.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="teacher-daily-set-all-private-btn"
                    onClick={() =>
                      onAssignFolderClasses(
                        filteredSkillExercises.map(t => t.id),
                        {
                          visibility: 'private',
                          assignedClassIds: [],
                          mode: 'replace',
                          notify: false,
                          folderLabel:
                            exerciseSkillFilter === 'all'
                              ? 'Toàn bộ Daily Zone'
                              : `Daily Zone (${exerciseSkillFilter.toUpperCase()})`
                        }
                      )
                    }
                    className="px-3 py-1.5 rounded-md text-xs font-semibold border border-amber-300 dark:border-amber-700/60 bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-600 dark:hover:text-white transition-colors flex items-center gap-1.5 tabular-nums"
                    title="Chuyển toàn bộ bài tập Daily Zone đang lọc thành Chỉ mình tôi để giáo viên tự mở và giao dần cho lớp"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Bật Tất Cả Thành Chỉ Mình Tôi ({filteredSkillExercises.length})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="teacher-daily-set-all-public-btn"
                    onClick={() =>
                      onAssignFolderClasses(
                        filteredSkillExercises.map(t => t.id),
                        {
                          visibility: 'public',
                          publish: true,
                          assignedClassIds: [],
                          mode: 'replace',
                          notify: false,
                          folderLabel:
                            exerciseSkillFilter === 'all'
                              ? 'Toàn bộ Daily Zone'
                              : `Daily Zone (${exerciseSkillFilter.toUpperCase()})`
                        }
                      )
                    }
                    className="px-3 py-1.5 rounded-md text-xs font-semibold border border-[#BAE6FD] dark:border-sky-800/60 bg-[#F0F9FF] hover:bg-[#0369A1] text-[#0369A1] hover:text-white dark:bg-sky-950/40 dark:text-[#38BDF8] dark:hover:bg-[#0284C7] dark:hover:text-white transition-colors flex items-center gap-1.5"
                    title="Mở công khai toàn bộ bài tập đang lọc cho học sinh"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Mở Tất Cả</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden items-center gap-1 bg-white dark:bg-[#18181B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold">
              {[
                { id: 'all', label: `Tất cả Daily (${skillExercises.length})` },
                { id: 'speaking', label: `Speaking (${skillExercises.filter(t => normalizeExamConfig(t).focusSkill === 'speaking').length})` },
                { id: 'reading', label: `Reading (${skillExercises.filter(t => normalizeExamConfig(t).focusSkill === 'reading').length})` },
                { id: 'listening', label: `Listening (${skillExercises.filter(t => normalizeExamConfig(t).focusSkill === 'listening').length})` },
                { id: 'writing_task1', label: `Writing W1 (${skillExercises.filter(t => { const c = normalizeExamConfig(t); return c.focusSkill === 'writing' && c.writingTaskScope === 'task1'; }).length})` },
                { id: 'writing_task2', label: `Writing W2 (${skillExercises.filter(t => { const c = normalizeExamConfig(t); return c.focusSkill === 'writing' && c.writingTaskScope !== 'task1'; }).length})` }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setExerciseSkillFilter(tab.id);
                    setExercisesPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition-colors shrink-0 tabular-nums ${
                    exerciseSkillFilter === tab.id
                      ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                      : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end min-w-0">
              <div className="relative flex-1 sm:w-52 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={itemSearchQuery}
                  onChange={e => {
                    setItemSearchQuery(e.target.value);
                    setExercisesPage(1);
                  }}
                  placeholder="Tìm bài tập..."
                  aria-label="Tìm kiếm bài tập theo tiêu đề"
                  className="w-full pl-8 pr-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setOnlyIncompleteFilter(prev => !prev);
                  setExercisesPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors flex items-center gap-1.5 ${
                  onlyIncompleteFilter
                    ? 'bg-rose-700 text-white border-rose-700'
                    : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-rose-300 dark:hover:border-rose-700/60'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{onlyIncompleteFilter ? 'Đang lọc: Còn HS chưa làm' : 'Lọc bài còn HS chưa làm'}</span>
              </button>
            </div>
          </div>

          {exerciseSkillFilter === 'writing_task2' && (
            <WritingTask2FilterBar
              list={skillFilteredList}
              selectedTopic={writingTask2TopicFilter}
              selectedQuestionType={writingTask2QuestionTypeFilter}
              onSelectTopic={(topic) => {
                setWritingTask2TopicFilter(topic);
                setExercisesPage(1);
              }}
              onSelectQuestionType={(questionType) => {
                setWritingTask2QuestionTypeFilter(questionType);
                setExercisesPage(1);
              }}
            />
          )}

          {filteredSkillExercises.length === 0 ? (
            <div className="bg-white dark:bg-[#18181B] p-8 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-center text-sm text-[#475569] dark:text-[#A1A1AA]">
              {onlyIncompleteFilter
                ? 'Tất cả bài tập trong mục này đã được 100% học sinh hoàn thành.'
                : 'Chưa có bài tập nào cho bộ lọc này. Chọn kỹ năng phía trên để tạo mới.'}
            </div>
          ) : (() => {
            const exSlice = paginateItems(filteredSkillExercises, exercisesPage, 5);
            return (
              <div className="space-y-3">
                <ListPaginationBar
                  currentPage={exSlice.safePage}
                  totalItems={exSlice.totalItems}
                  pageSize={5}
                  onPageChange={setExercisesPage}
                  itemLabel="bài tập"
                />
                {exSlice.pageItems.map(renderManagementItemCard)}
                <ListPaginationBar
                  currentPage={exSlice.safePage}
                  totalItems={exSlice.totalItems}
                  pageSize={5}
                  onPageChange={setExercisesPage}
                  itemLabel="bài tập"
                />
              </div>
            );
          })()}
        </div>
      )}

      {/* Tab 1: Kho Đề Thi Full 4 Kỹ Năng (Thực Chiến & Mock Định Kỳ - Có Phí) */}
      {teacherHubTab === 'tests' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:px-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  Thực Chiến &amp; Mock Định Kỳ - Full 4 Kỹ Năng ({fullExamTests.length})
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-2xl mt-0.5 tabular-nums">
                  Đề thi có phí chuẩn 4 kỹ năng L · R · W · S (1 lượt thi thật · {publicFullExamsCount} đề công khai).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <div className="relative w-44 sm:w-52 min-w-[150px]">
                  <Search className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={itemSearchQuery}
                    onChange={e => setItemSearchQuery(e.target.value)}
                    placeholder="Tìm đề thi..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyIncompleteFilter(prev => !prev)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors flex items-center gap-1.5 ${
                    onlyIncompleteFilter
                      ? 'bg-rose-700 text-white border-rose-700'
                      : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-rose-300 dark:hover:border-rose-700/60'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{onlyIncompleteFilter ? 'Đang lọc: Còn HS chưa làm' : 'Lọc đề còn HS chưa làm'}</span>
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E2E8F0] dark:border-[#27272A]">
              <div className="flex flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden items-center gap-1 bg-[#F8FAFC] dark:bg-[#09090B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold">
                {[
                  { id: 'all', label: `Tất cả (${fullExamTests.length})` },
                  { id: 'real_exam', label: `Thực Chiến 100k (${realExamFullTests.length})` },
                  { id: 'periodic_mock', label: `Mock Định Kỳ 300k (${periodicMockFullTests.length})` }
                ].map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFullExamCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-md transition-colors shrink-0 tabular-nums ${
                      fullExamCategoryFilter === cat.id
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                        : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                Thực Chiến áp dụng Combo 3/5/10 đề · Mock Định Kỳ là đề riêng 3 tháng/lần
              </span>
            </div>
          </div>

          {filteredFullExamTests.length === 0 ? (
            <div className="bg-white dark:bg-[#18181B] p-8 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-center space-y-3">
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA]">
                {onlyIncompleteFilter
                  ? 'Tất cả đề thi IELTS đã được 100% học sinh trong lớp hoàn thành.'
                  : fullExamCategoryFilter === 'periodic_mock'
                    ? 'Chưa có đề Mock Test Định Kỳ (300.000đ) nào.'
                    : 'Chưa có đề thi Full 4 Kỹ Năng nào trong mục này.'}
              </p>
              {!onlyIncompleteFilter && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openExamBuilder(null, 'general', [], 'real_exam')}
                    className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                  >
                    + Tạo Đề Thực Chiến (100.000đ)
                  </button>
                  <button
                    type="button"
                    onClick={() => openExamBuilder(null, 'general', [], 'periodic_mock')}
                    className="px-4 py-2 rounded-md bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold transition-colors"
                  >
                    + Tạo Mock Định Kỳ (300.000đ)
                  </button>
                </div>
              )}
            </div>
          ) : (() => {
            const testSlice = paginateItems(filteredFullExamTests, testsPage, 5);
            return (
              <div className="space-y-3">
                <ListPaginationBar
                  currentPage={testSlice.safePage}
                  totalItems={testSlice.totalItems}
                  pageSize={5}
                  onPageChange={setTestsPage}
                  itemLabel="đề thi"
                />
                {testSlice.pageItems.map(renderManagementItemCard)}
                <ListPaginationBar
                  currentPage={testSlice.safePage}
                  totalItems={testSlice.totalItems}
                  pageSize={5}
                  onPageChange={setTestsPage}
                  itemLabel="đề thi"
                />
              </div>
            );
          })()}
        </div>
      )}

      {/* Tab 2: Giám Sát Gian Lận & Chấm Điểm */}
      {teacherHubTab === 'grading' && (() => {
        const pendingCount = attempts.filter(a => !a.teacherGraded).length;
        const highRiskCount = attempts.filter(a => (a.tabSwitchCount || 0) >= 3 || countExtensionCheatSignals(a.antiCheatLogs) > 0).length;
        const gradedBands = attempts
          .filter(a => a.testMode !== 'single_skill' && a.teacherGraded && typeof a.overallBand === 'number')
          .map(a => a.overallBand);
        const avgBandDisplay = gradedBands.length > 0
          ? (gradedBands.reduce((acc, b) => acc + b, 0) / gradedBands.length).toFixed(1)
          : '-';

        const filteredAttempts = attempts.filter(att => {
          if (gradingFilters.testId !== 'all' && att.testId !== gradingFilters.testId) return false;
          if (gradingFilters.status === 'pending' && att.teacherGraded) return false;
          if (gradingFilters.status === 'graded' && !att.teacherGraded) return false;
          if (gradingFilters.risk === 'risk' && (att.tabSwitchCount || 0) < 3 && countExtensionCheatSignals(att.antiCheatLogs) === 0) return false;
          if (gradingFilters.search.trim()) {
            const q = gradingFilters.search.trim().toLowerCase();
            const hay = `${att.studentName || ''} ${att.studentId || ''} ${att.testTitle || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const uniqueAttemptTests = Array.from(
          new Map(attempts.map(a => [a.testId, a.testTitle || a.testId])).entries()
        );

        return (
        <div className="space-y-4">
          {/* 4 Analytics KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
            <div className="bg-white dark:bg-[#18181B] p-4 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">Tổng bài đã nộp</p>
              <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-1 tabular-nums">{attempts.length}</p>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-4 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400">Chờ chấm điểm</p>
              <p className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1 tabular-nums">{pendingCount}</p>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-4 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8]">Band TB toàn lớp</p>
              <p className="text-2xl font-bold text-[#0369A1] dark:text-[#38BDF8] mt-1 tabular-nums">{avgBandDisplay}</p>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-4 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">Cảnh báo tab (≥3)</p>
              <p className="text-2xl font-bold text-rose-700 dark:text-rose-400 mt-1 tabular-nums">{highRiskCount}</p>
            </div>
          </div>

          {/* Unified Filter Bar + Submissions Table Card */}
          <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] shrink-0">
                  <Filter className="w-3.5 h-3.5" /> Lọc:
                </span>
                <select
                  aria-label="Lọc theo đề thi hoặc bài tập"
                  value={gradingFilters.testId}
                  onChange={e => setGradingFilters(prev => ({ ...prev, testId: e.target.value }))}
                  className="px-2.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] min-w-0 max-w-full sm:max-w-[180px] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                >
                  <option value="all">Tất cả đề thi &amp; bài tập</option>
                  {uniqueAttemptTests.map(([tid, title]) => (
                    <option key={tid} value={tid}>{title}</option>
                  ))}
                </select>
                <select
                  aria-label="Lọc theo trạng thái chấm"
                  value={gradingFilters.status}
                  onChange={e => setGradingFilters(prev => ({ ...prev, status: e.target.value }))}
                  className="px-2.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] min-w-0 max-w-full focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="pending">Chờ duyệt &amp; chấm (Viết / Nói / 4 Kỹ Năng)</option>
                  <option value="graded">Đã chấm xong</option>
                </select>
                <select
                  aria-label="Lọc theo mức cảnh báo chuyển tab"
                  value={gradingFilters.risk}
                  onChange={e => setGradingFilters(prev => ({ ...prev, risk: e.target.value }))}
                  className="px-2.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] min-w-0 max-w-full focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                >
                  <option value="all">Mọi mức độ tab</option>
                  <option value="risk">Nghi gian lận (≥3 tab)</option>
                </select>
                <div className="relative flex-1 min-w-[140px] max-w-full sm:max-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    aria-label="Tìm theo tên học viên"
                    placeholder="Tên học viên..."
                    value={gradingFilters.search}
                    onChange={e => setGradingFilters(prev => ({ ...prev, search: e.target.value }))}
                    className="w-full pl-8 pr-2.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {orphanAttemptsCount > 0 && handlePurgeOrphanAttempts && (
                  <button
                    type="button"
                    onClick={handlePurgeOrphanAttempts}
                    title="Dọn sạch các bài làm thuộc những tài khoản đã bị xóa"
                    className="px-3 py-2 rounded-md bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Dọn {orphanAttemptsCount} bài TK đã xóa
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    exportAttemptsToCsv(filteredAttempts);
                    showToast(`Đã xuất file CSV bảng điểm (${filteredAttempts.length} dòng)!`);
                  }}
                  className="px-3.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap tabular-nums"
                >
                  <Download className="w-3.5 h-3.5" /> Xuất CSV Excel ({filteredAttempts.length})
                </button>
              </div>
            </div>

            {(() => {
              const filteredAttemptIdSet = new Set(filteredAttempts.map(a => a.id));
              const validSelectedAttemptIds = selectedAttemptIds.filter(id => filteredAttemptIdSet.has(id));
              const selectedAttemptIdSet = new Set(validSelectedAttemptIds);
              const pendingFilteredIds = filteredAttempts.filter(a => !a.teacherGraded).map(a => a.id);
              const gradingSlice = paginateItems(filteredAttempts, gradingPage, 5);
              const pageIds = gradingSlice.pageItems.map(a => a.id);
              const allPageSelected = pageIds.length > 0 && pageIds.every(id => selectedAttemptIdSet.has(id));
              return (
                <>
                  {filteredAttempts.length > 0 && (
                    <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                          <Sparkles className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                          <span>Chấm &amp; Gửi Nhận Xét Hàng Loạt:</span>
                          <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-[#0369A1] dark:text-[#38BDF8] tabular-nums">
                            Đã chọn {validSelectedAttemptIds.length} bài
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {pendingFilteredIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedAttemptIds(pendingFilteredIds)}
                              className="px-2.5 py-1 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:border-[#0369A1]"
                            >
                              Chọn {pendingFilteredIds.length} bài chờ chấm
                            </button>
                          )}
                          {validSelectedAttemptIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedAttemptIds([])}
                              className="px-2.5 py-1 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA]"
                            >
                              Bỏ chọn
                            </button>
                          )}
                        </div>
                      </div>

                      {validSelectedAttemptIds.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
                          <div className="flex flex-wrap gap-1.5">
                            {DEFAULT_TEACHER_SNIPPETS.slice(0, 6).map(snip => (
                              <button
                                key={snip.id}
                                type="button"
                                onClick={() => setBatchFeedbackText(prev => appendSnippetFeedback(prev, snip.text))}
                                className="px-2 py-1 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] text-[11px] font-medium text-[#0F172A] dark:text-[#FAFAFA]"
                                title={snip.text}
                              >
                                + {snip.title}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              placeholder="Nhập hoặc bấm mẫu nhận xét phía trên để gửi đồng loạt cho các bài đã chọn..."
                              value={batchFeedbackText}
                              onChange={e => setBatchFeedbackText(e.target.value)}
                              className="flex-1 min-w-[220px] px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
                            />
                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={batchApprovePending}
                                onChange={e => setBatchApprovePending(e.target.checked)}
                                className="rounded border-slate-300"
                              />
                              Duyệt trả điểm
                            </label>
                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={batchNotifyStudents}
                                onChange={e => setBatchNotifyStudents(e.target.checked)}
                                className="rounded border-slate-300"
                              />
                              Gửi thông báo HV
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                handleBatchTeacherGrade?.(validSelectedAttemptIds, {
                                  feedbackText: batchFeedbackText.trim(),
                                  approvePending: batchApprovePending,
                                  notifyStudents: batchNotifyStudents
                                });
                                setSelectedAttemptIds([]);
                                setBatchFeedbackText('');
                              }}
                              className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Áp Dụng ({validSelectedAttemptIds.length} bài)
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  <ListPaginationBar
                    currentPage={gradingSlice.safePage}
                    totalItems={gradingSlice.totalItems}
                    pageSize={5}
                    onPageChange={setGradingPage}
                    itemLabel="bài nộp"
                  />

                  <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                    <table className="w-full text-left text-sm text-[#475569] dark:text-[#A1A1AA]">
                      <thead className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold tracking-wider text-[#475569] dark:text-[#A1A1AA] uppercase whitespace-nowrap">
                        <tr>
                          <th className="pl-3.5 pr-1 py-3 w-8">
                            <input
                              type="checkbox"
                              aria-label="Chọn tất cả bài trang hiện tại"
                              checked={allPageSelected}
                              onChange={e => {
                                if (e.target.checked) {
                                  setSelectedAttemptIds(prev => Array.from(new Set([...prev, ...pageIds])));
                                } else {
                                  const pSet = new Set(pageIds);
                                  setSelectedAttemptIds(prev => prev.filter(id => !pSet.has(id)));
                                }
                              }}
                              className="rounded border-slate-300"
                            />
                          </th>
                          <th className="px-3.5 py-3">Học Sinh &amp; Thời Gian</th>
                          <th className="px-3.5 py-3">Đề Thi / Bài Tập</th>
                          <th className="px-3 py-3 text-center">Trạng Thái &amp; Giám Sát</th>
                          <th className="px-3 py-3 text-center">Điểm Band</th>
                          <th className="px-3.5 py-3 text-right">Chấm &amp; Thao Tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                        {filteredAttempts.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-6 py-10 text-center text-sm text-[#475569] dark:text-[#A1A1AA]">
                              Không có bài nộp nào khớp bộ lọc hiện tại.{' '}
                              <button
                                type="button"
                                onClick={() => setGradingFilters({ testId: 'all', status: 'all', risk: 'all', search: '' })}
                                className="text-[#0369A1] dark:text-[#38BDF8] font-semibold underline ml-1"
                              >
                                Đặt lại bộ lọc
                              </button>
                            </td>
                          </tr>
                        ) : gradingSlice.pageItems.map(att => {
                          const risk = getRiskAssessment(att.tabSwitchCount, att.antiCheatLogs);
                          const extSignals = countExtensionCheatSignals(att.antiCheatLogs);
                          const RiskIcon = risk.icon;
                          const isSelectedRow = selectedAttemptIdSet.has(att.id);

                          return (
                            <tr key={att.id} className={`group transition-colors ${isSelectedRow ? 'bg-sky-50/60 dark:bg-sky-950/20' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60'}`}>
                              <td className="pl-3.5 pr-1 py-3 align-middle">
                                <input
                                  type="checkbox"
                                  aria-label={`Chọn bài của ${att.studentName}`}
                                  checked={isSelectedRow}
                                  onChange={e => {
                                    if (e.target.checked) {
                                      setSelectedAttemptIds(prev => Array.from(new Set([...prev, att.id])));
                                    } else {
                                      setSelectedAttemptIds(prev => prev.filter(id => id !== att.id));
                                    }
                                  }}
                                  className="rounded border-slate-300"
                                />
                              </td>
                              <td className="px-3.5 py-3 font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                                <div className="flex items-start gap-2.5">
                                  <UserAvatarBadge
                                    user={usersDb?.[att.studentId] || { username: att.studentId, name: att.studentName }}
                                    sizeClass="w-8 h-8"
                                    textClass="text-xs"
                                    rounded="rounded-md"
                                  />
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {openMemberProfile && att.studentId ? (
                                        <button
                                          type="button"
                                          onClick={() => openMemberProfile(att.studentId, 'TEACHER_DASHBOARD')}
                                          title="Xem hồ sơ thành viên"
                                          className="inline-flex items-center gap-1 text-left hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:underline transition-colors whitespace-nowrap"
                                        >
                                          <span>{att.studentName}</span>
                                          <Eye className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                        </button>
                                      ) : (
                                        <span className="whitespace-nowrap">{att.studentName}</span>
                                      )}
                                      {att.timelinessStatus === 'late' ? (
                                        <span className="inline-block text-xs font-semibold px-1.5 py-0.2 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 whitespace-nowrap">
                                          Muộn{att.lateByMinutes ? ` ${att.lateByMinutes}p` : ''}
                                        </span>
                                      ) : att.timelinessStatus === 'on_time' ? (
                                        <span className="inline-block text-xs font-semibold px-1.5 py-0.2 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                          Đúng hạn
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="text-xs font-normal text-[#475569] dark:text-[#A1A1AA] tabular-nums whitespace-nowrap">
                                      {att.submittedAt}
                                      {Number(att.durationSeconds) > 0 ? ` · ${formatDurationVi(att.durationSeconds)}` : ''}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3.5 py-3 text-sm text-[#475569] dark:text-[#A1A1AA] max-w-[230px]">
                                <div className="space-y-1">
                                  <span
                                    className={`inline-block text-xs font-semibold uppercase px-2 py-0.5 rounded-md border whitespace-nowrap ${
                                      att.testMode === 'single_skill'
                                        ? 'bg-[#F8FAFC] text-[#475569] dark:bg-[#09090B] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                                        : 'bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60'
                                    }`}
                                  >
                                    {att.testMode === 'single_skill'
                                      ? `BÀI TẬP • ${(att.focusSkill || 'SK').toUpperCase()}`
                                      : 'ĐỀ THI'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => openTeacherGradingModal(att)}
                                    className="block text-left font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] leading-snug line-clamp-2 transition-colors"
                                    title={`Bấm để chấm nhanh: ${att.testTitle}`}
                                  >
                                    {att.testTitle}
                                  </button>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-center whitespace-nowrap">
                                <div className="inline-flex flex-col items-center gap-1">
                                  {att.teacherGraded ? (
                                    <span className="text-xs bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 rounded-md font-semibold border border-emerald-200 dark:border-emerald-800/60 inline-flex items-center gap-1 whitespace-nowrap">
                                      Đã Duyệt Trả Điểm
                                    </span>
                                  ) : att.aiGraded ? (
                                    <span className="text-xs bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] px-2.5 py-0.5 rounded-md font-semibold border border-[#BAE6FD] dark:border-sky-800/60 inline-flex items-center gap-1 whitespace-nowrap">
                                      AI Chấm Nháp · Chờ Duyệt
                                    </span>
                                  ) : (
                                    <span className="inline-block text-xs bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-md font-semibold border border-amber-300 dark:border-amber-700/60 whitespace-nowrap">
                                      Chờ Ms. Như Duyệt
                                    </span>
                                  )}
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 tabular-nums ${risk.color}`}>
                                    <RiskIcon className="w-3 h-3 shrink-0" />
                                    <span>{risk.label} ({att.tabSwitchCount} lần)</span>
                                  </span>
                                  {extSignals > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 whitespace-nowrap tabular-nums">
                                      Extension / Bypass: {extSignals}
                                    </span>
                                  )}
                                  {att.violationThresholdExceeded && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-600 text-white border border-rose-700 whitespace-nowrap tabular-nums">
                                      Vượt ngưỡng &ge;{att.maxViolations || 3} lỗi
                                    </span>
                                  )}
                                  {Number(att.lateSubmitSeconds) > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 whitespace-nowrap tabular-nums">
                                      Quá giờ +{Math.max(1, Math.round(Number(att.lateSubmitSeconds) / 60))}p
                                    </span>
                                  )}
                                  {att.forcedSubmitByTeacher && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-[#FAFAFA] border border-slate-300 dark:border-zinc-700 whitespace-nowrap">
                                      GV buộc nộp
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3 text-center whitespace-nowrap">
                                {isDailyReadingRawOnlyAttempt(att) ? (
                                  (() => {
                                    const dr = getDailyReadingRawStats(att);
                                    return (
                                      <>
                                        <div className="text-sm font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums leading-tight">
                                          {dr.label}
                                        </div>
                                        <div className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] mt-0.5 tabular-nums whitespace-nowrap">
                                          DAILY READING · {dr.pct}%
                                        </div>
                                      </>
                                    );
                                  })()
                                ) : (
                                  <>
                                    <div className="text-base font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums leading-tight">
                                      {att.overallBand ?? '-'}
                                    </div>
                                    <div className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] mt-0.5 tabular-nums whitespace-nowrap">
                                      {att.testMode === 'single_skill' && att.focusSkill === 'speaking'
                                        ? `Speaking ${att.scores?.speaking?.band ?? att.overallBand ?? '-'}`
                                        : att.testMode === 'single_skill'
                                        ? `${(att.focusSkill || '').toUpperCase()} ${att.overallBand ?? '-'}`
                                        : `L ${att.scores?.listening?.band ?? '-'} · R ${att.scores?.reading?.band ?? '-'} · W ${att.scores?.writing?.overallBand ?? '-'}${att.scores?.speaking ? ` · S ${att.scores?.speaking?.band ?? '-'}` : ''}`}
                                    </div>
                                  </>
                                )}
                              </td>
                              <td className="px-3.5 py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => openTeacherGradingModal(att)}
                                    className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0"
                                  >
                                    {att.testMode === 'single_skill' ? 'Chấm & Xem' : 'Chấm Điểm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedAttemptId(att.id);
                                      setPreviousView('TEACHER_DASHBOARD');
                                      setView('RESULT_VIEW');
                                    }}
                                    aria-label={`Xem chi tiết bài làm của ${att.studentName}`}
                                    className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center p-1.5 rounded-md bg-white dark:bg-[#09090B] hover:bg-[#F0F9FF] dark:hover:bg-sky-950/40 text-[#0F172A] hover:text-[#0369A1] dark:text-[#FAFAFA] dark:hover:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] transition-colors"
                                    title="Xem chi tiết từng câu & bài làm"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAttempt(att)}
                                    aria-label={`Xóa lượt thi của ${att.studentName}`}
                                    className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center p-1.5 rounded-md bg-white dark:bg-[#09090B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-[#27272A] transition-colors"
                                    title="Xóa lượt thi này để mở khóa cho học viên thi lại"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <ListPaginationBar
                    currentPage={gradingSlice.safePage}
                    totalItems={gradingSlice.totalItems}
                    pageSize={5}
                    onPageChange={setGradingPage}
                    itemLabel="bài nộp"
                  />
                </>
              );
            })()}
          </div>
        </div>
        );
      })()}

      {/* Tab 3: Phòng Đấu Game PIN & Leaderboard */}
      {teacherHubTab === 'game_room' && (
        <div className="space-y-5">
          {/* Room Switcher + Create Room */}
          <div className="bg-white dark:bg-[#18181B] rounded-lg p-4 border border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mr-1">Danh sách phòng:</span>
              {allRoomsList.map(r => {
                const isActiveRoom = r.pin === currentRoomPin;
                const rLobbyCount = Object.keys(r.lobbyPlayers || {}).length;
                return (
                  <div key={r.pin} className="inline-flex items-center rounded-md overflow-hidden border border-[#E2E8F0] dark:border-[#27272A]">
                    <button
                      onClick={() => {
                        setCurrentRoomPin(r.pin);
                        setCustomVocabInput(r.rawVocab || DEFAULT_VOCAB_TEXT);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-2 ${
                        isActiveRoom
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A]'
                      }`}
                    >
                      <span className="font-mono">#{r.pin}</span>
                      <span className={`w-1.5 h-1.5 rounded-full ${r.status === 'PLAYING' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                      {rLobbyCount > 0 && (
                        <span className={`text-xs px-1.5 py-0.5 rounded-md tabular-nums ${isActiveRoom ? 'bg-white/20 text-white' : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA]'}`}>
                          {rLobbyCount} chờ
                        </span>
                      )}
                    </button>
                    {allRoomsList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(r.pin)}
                        className="px-2 py-1.5 bg-[#F8FAFC] dark:bg-[#18181B] hover:bg-rose-600 text-[#475569] dark:text-[#A1A1AA] hover:text-white border-l border-[#E2E8F0] dark:border-[#27272A] transition-colors"
                        title={`Xóa phòng #${r.pin}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => setShowCreateRoomModal(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" /> Tạo Phòng Mới
            </button>
          </div>

          {/* Dropship Room Hero (Flat high-contrast dark panel) */}
          <div className="bg-[#0F172A] dark:bg-[#18181B] rounded-lg p-5 sm:p-6 text-white border border-slate-800 dark:border-[#27272A] flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wider border ${
                  room.status === 'LOBBY'
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                    : room.status === 'PLAYING'
                    ? 'bg-sky-950/60 text-[#38BDF8] border-sky-700/60'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}>
                  <Wifi className="w-3 h-3" />
                  {room.status === 'LOBBY' ? 'Đang Mở Sảnh Chờ (Lobby)' : room.status === 'PLAYING' ? 'Trận Đấu Đang Diễn Ra' : 'Đã Kết Thúc'}
                </span>
                <span className="text-xs font-semibold text-slate-300">{room.name}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <p className="text-xs text-[#38BDF8] font-semibold uppercase tracking-wider">Mã Phòng (PIN)</p>
                  <p className="text-3xl font-bold text-amber-300 font-mono tracking-widest tabular-nums">{currentRoomPin}</p>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(currentRoomPin);
                    setCopiedRoomPin(true);
                    setTimeout(() => setCopiedRoomPin(false), 1800);
                    showToast(`Đã sao chép mã phòng ${currentRoomPin}!`);
                  }}
                  className="px-3 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-colors"
                  title="Sao chép mã phòng"
                >
                  {copiedRoomPin ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedRoomPin ? 'Đã chép' : 'Copy PIN'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyInviteLink(currentRoomPin)}
                  className="px-3 py-2 rounded-md bg-sky-950/60 hover:bg-sky-900/70 text-[#38BDF8] text-xs font-semibold border border-sky-700/60 flex items-center gap-1.5 transition-colors"
                  title="Sao chép Link mời học viên tự điền mã PIN"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Copy Link Mời</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300 mt-2.5">
                <span>Mật khẩu: <b className="text-[#38BDF8] font-mono">{room.pass}</b></span>
                <span>•</span>
                <span className="flex items-center gap-1 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                  <b>{lobbyPlayersList.length}</b> học sinh trong Sảnh Chờ
                </span>
                <span>•</span>
                <span className="bg-slate-800 border border-slate-700 px-2.5 py-0.5 rounded-md font-semibold text-xs text-amber-300 tabular-nums">
                  {room.roundSize || 4} từ/vòng • {room.speedMode === 'relaxed' ? 'Chậm (+6s)' : room.speedMode === 'turbo' ? 'Siêu tốc (-5s)' : 'Chuẩn'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleTeacherOpenLobby(currentRoomPin)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4 py-2 rounded-md transition-colors flex items-center gap-1.5"
              >
                <Rocket className="w-4 h-4" /> Mở Sảnh Chờ Phi Thuyền
              </button>
              <button
                type="button"
                data-testid="dashboard-open-host-invite-btn"
                onClick={() => setShowRoomInviteModal(true)}
                className="bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" /> Thêm / Mời HV
              </button>
              {room.status !== 'LOBBY' && (
                <button
                  onClick={() => handleTeacherResetLobby(currentRoomPin)}
                  className="bg-amber-950/60 hover:bg-amber-900/70 text-amber-200 border border-amber-700/60 font-semibold text-xs px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Mở Lại Sảnh Mới
                </button>
              )}
              <button
                onClick={() => {
                  initGameCampaign(currentRoomPin, currentUser);
                  setView('GAME_ARENA');
                }}
                className="bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-semibold text-xs px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
              >
                <Gamepad2 className="w-4 h-4" /> Chơi Thử GV
              </button>
              <button
                onClick={() => {
                  setCustomVocabInput(room.rawVocab || DEFAULT_VOCAB_TEXT);
                  setShowVocabModal(true);
                }}
                className="bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-xs px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5"
              >
                <Edit className="w-3.5 h-3.5" /> Sửa Bộ Từ Vựng
              </button>
            </div>
          </div>

          {/* Live Lobby Crewmates Preview */}
          {lobbyPlayersList.length > 0 && (
            <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] flex items-center gap-2 tabular-nums">
                  <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Phi Hành Đoàn Đang Chờ Trong Sảnh ({lobbyPlayersList.length})
                </h2>
                <button
                  onClick={() => handleTeacherOpenLobby(currentRoomPin)}
                  className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline flex items-center gap-1"
                >
                  Vào Sảnh Điều Phối <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {lobbyPlayersList.map(lp => (
                  <div
                    key={lp.username}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openMemberProfile?.(lp.username, 'TEACHER_DASHBOARD')}
                      title="Xem hồ sơ thành viên"
                      className="flex items-center gap-2.5 text-left group"
                    >
                      <AnimalPilotAvatar
                        animalId={lp.animalId || 'cat'}
                        accessoryId={lp.accessoryId || 'none'}
                        colorId={lp.colorId}
                        avatarUrl={
                          usersDb[lp.username]
                            ? resolveEffectiveUserAvatarUrl(usersDb[lp.username])
                            : (!isAnimatedDataUrl(lp.avatarUrl) ? (lp.avatarUrl || '') : '')
                        }
                        size={32}
                        animate={false}
                        onShip={true}
                      />
                      <div>
                        <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1 group-hover:text-[#0369A1] dark:group-hover:text-[#38BDF8] group-hover:underline">
                          {lp.name}
                          {lp.role === 'teacher' && <Crown className="w-3 h-3 text-amber-500" />}
                        </p>
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {lp.ready ? 'Đã sẵn sàng' : 'Đang chuẩn bị'}
                        </p>
                      </div>
                    </button>
                    {lp.role !== 'teacher' && (
                      <button
                        type="button"
                        onClick={() => handleKickLobbyPlayer(currentRoomPin, lp.username, lp.name)}
                        className="ml-1 p-1 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title={`Mời ${lp.name} rời sảnh`}
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Leaderboard Table */}
          <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 space-y-4">
            <div className="flex justify-between items-center gap-3 flex-wrap">
              <h2 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Bảng Xếp Hạng Học Sinh Trong Phòng (Real-time)
              </h2>
              <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-medium">Tự động đồng bộ điểm số</span>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
              <table className="w-full text-left text-sm text-[#475569] dark:text-[#A1A1AA]">
                <thead className="bg-[#F8FAFC] dark:bg-[#09090B] text-xs font-bold text-[#475569] dark:text-[#A1A1AA] uppercase border-b border-[#E2E8F0] dark:border-[#27272A] whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-3">Hạng</th>
                    <th className="px-4 py-3">Tên Học Sinh</th>
                    <th className="px-4 py-3">Tiến Độ</th>
                    <th className="px-4 py-3 text-center">Điểm Số</th>
                    <th className="px-4 py-3 text-center">Streak</th>
                    <th className="px-4 py-3 text-right">Cập Nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                  {leaderboardPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-sm text-[#475569] dark:text-[#A1A1AA]">
                        Chưa có học sinh nào nộp điểm vào phòng. Chia sẻ mã PIN <b className="text-[#0F172A] dark:text-[#FAFAFA] font-mono">{currentRoomPin}</b> cho học sinh.
                      </td>
                    </tr>
                  ) : (
                    leaderboardPlayers.map((p, idx) => (
                      <tr key={idx} className="hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60 transition-colors">
                        <td className="px-4 py-3 font-bold">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold tabular-nums ${
                            idx === 0
                              ? 'bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
                              : idx === 1
                              ? 'bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                              : idx === 2
                              ? 'bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-800/60 text-orange-800 dark:text-orange-300'
                              : 'text-[#475569] dark:text-[#A1A1AA]'
                          }`}>
                            {idx === 0 && <Crown className="w-3 h-3" />}
                            #{idx + 1}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0F172A] dark:text-[#FAFAFA] whitespace-nowrap">{p.name}</td>
                        <td className="px-4 py-3 text-sm text-[#475569] dark:text-[#A1A1AA]">
                          <div>{p.status}</div>
                          {Array.isArray(p.missed) && p.missed.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {p.missed.slice(0, 4).map((mw, mIdx) => (
                                <span
                                  key={mIdx}
                                  className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 font-mono text-xs font-semibold"
                                >
                                  {mw}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums whitespace-nowrap">{p.score}đ</td>
                        <td className="px-4 py-3 text-center font-semibold text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Flame className="w-3.5 h-3.5" /> {p.streak}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums whitespace-nowrap">{p.updatedAt}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Tạo & Quản Lý Tài Khoản */}
      {(teacherHubTab === 'accounts' || teacherHubTab === 'students') && (() => {
        const selectableFilteredNames = filteredAccounts
          .filter(acc => acc.username !== currentUser?.username && !acc.isSuperAdmin && acc.username !== 'tuanpro123s')
          .map(acc => acc.username);
        const allSelectableChecked =
          selectableFilteredNames.length > 0 &&
          selectableFilteredNames.every(uname => validSelectedUsernames.includes(uname));

        return (
        <div className="space-y-4">
          {/* Unified Header, Role Filters, Actions & Accounts Table */}
          <div className="bg-white dark:bg-[#18181B] p-4 sm:p-5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="min-w-0">
                <h2 className="font-bold text-base text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2 tabular-nums">
                  <Users className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                  Tạo &amp; Quản Lý Tài Khoản Hệ Thống ({allAccounts.length})
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 max-w-2xl">
                  Tạo, cấp mật khẩu, phân quyền hoặc xem hồ sơ học viên.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isViewerSuperAdmin && onOpenPaymentConfig && (
                  <button
                    type="button"
                    onClick={onOpenPaymentConfig}
                    className="px-3 py-2 rounded-md bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold transition-colors flex items-center gap-1.5"
                  >
                    <QrCode className="w-3.5 h-3.5" /> QR &amp; Giá Tiền ({coverPriceLabel})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAddStudentMode('single');
                    setShowAddStudentModal(true);
                  }}
                  className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" /> + Tạo 1 Tài Khoản
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddStudentMode('bulk');
                    setShowAddStudentModal(true);
                  }}
                  className="px-3 py-2 rounded-md bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold transition-colors flex items-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" /> Nhập Hàng Loạt
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-3 border-t border-[#E2E8F0] dark:border-[#27272A]">
              <div className="flex flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden items-center gap-1.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAccountRoleFilter('all')}
                  className={`px-3 py-1.5 rounded-md border transition-colors shrink-0 tabular-nums ${
                    accountRoleFilter === 'all'
                      ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  Tất cả ({allAccounts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRoleFilter('student')}
                  className={`px-3 py-1.5 rounded-md border transition-colors flex items-center gap-1.5 shrink-0 tabular-nums ${
                    accountRoleFilter === 'student'
                      ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" /> Học viên ({studentAccountsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRoleFilter('guest')}
                  className={`px-3 py-1.5 rounded-md border transition-colors flex items-center gap-1.5 shrink-0 tabular-nums ${
                    accountRoleFilter === 'guest'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <User className="w-3.5 h-3.5" /> Tài khoản khách ({guestAccountsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRoleFilter('teacher')}
                  className={`px-3 py-1.5 rounded-md border transition-colors flex items-center gap-1.5 shrink-0 tabular-nums ${
                    accountRoleFilter === 'teacher'
                      ? 'bg-amber-700 text-white border-amber-700'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Giáo viên ({teacherAccountsCount})
                </button>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Tìm theo tên hoặc tên đăng nhập"
                  placeholder="Tìm theo tên hoặc @username..."
                  value={studentSearchQuery}
                  onChange={e => setStudentSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md font-medium focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                />
              </div>
            </div>

            {validSelectedUsernames.length > 0 && handleBulkDeleteAccounts && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60">
                <span className="text-xs font-semibold text-rose-800 dark:text-rose-300 tabular-nums">
                  Đã chọn {validSelectedUsernames.length} tài khoản (bao gồm xóa gọn bài nộp liên quan nếu có)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUsernames([])}
                    className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] transition-colors"
                  >
                    Bỏ chọn
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ok = handleBulkDeleteAccounts(validSelectedUsernames);
                      if (ok) setSelectedUsernames([]);
                    }}
                    className="px-3.5 py-1.5 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors tabular-nums"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa {validSelectedUsernames.length} tài khoản đã chọn
                  </button>
                </div>
              </div>
            )}

            {(() => {
              const accountsSlice = paginateItems(filteredAccounts, accountsPage, 5);
              return (
                <>
                  <ListPaginationBar
                    currentPage={accountsSlice.safePage}
                    totalItems={accountsSlice.totalItems}
                    pageSize={5}
                    onPageChange={setAccountsPage}
                    itemLabel="tài khoản"
                  />

                  <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                    <table className="w-full text-left text-sm text-[#475569] dark:text-[#A1A1AA]">
                      <thead className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold tracking-wider text-[#475569] dark:text-[#A1A1AA] uppercase whitespace-nowrap">
                        <tr>
                          <th className="pl-4 pr-2 py-3 w-9">
                            <input
                              type="checkbox"
                              aria-label="Chọn tất cả tài khoản đang hiển thị"
                              checked={allSelectableChecked}
                              disabled={selectableFilteredNames.length === 0}
                              onChange={e => {
                                if (e.target.checked) {
                                  setSelectedUsernames(prev => Array.from(new Set([...prev, ...selectableFilteredNames])));
                                } else {
                                  const dropSet = new Set(selectableFilteredNames);
                                  setSelectedUsernames(prev => prev.filter(u => !dropSet.has(u)));
                                }
                              }}
                              className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer disabled:opacity-40"
                            />
                          </th>
                          <th className="px-3.5 py-3">Tài Khoản</th>
                          <th className="px-3.5 py-3">Vai Trò &amp; Quyền Gói</th>
                          <th className="px-3.5 py-3 text-center">Mục Tiêu &amp; Tiến Độ</th>
                          <th className="px-3.5 py-3 text-right">Thao Tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                        {filteredAccounts.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-6 py-10 text-center text-sm text-[#475569] dark:text-[#A1A1AA]">
                              Không tìm thấy tài khoản nào phù hợp với bộ lọc hiện tại.
                            </td>
                          </tr>
                        ) : (
                          accountsSlice.pageItems.map(account => {
                      const isSuperAdminAccount = Boolean(account.isSuperAdmin || account.username === 'tuanpro123s');
                      const isTeacherAccount = account.role === 'teacher';
                      const isSelfAccount = account.username === currentUser?.username;
                      const canResetAccountPass = isViewerSuperAdmin || !isTeacherAccount || isSelfAccount;
                      const disableDelete = isSelfAccount || isSuperAdminAccount;
                      const isChecked = validSelectedUsernames.includes(account.username);
                      const studentAttempts = attempts.filter(a => a.studentId === account.username);
                      const gradedStudentBands = studentAttempts
                        .filter(a => a.testMode !== 'single_skill' && a.teacherGraded && typeof a.overallBand === 'number')
                        .map(a => a.overallBand);
                      const bestBand = gradedStudentBands.length > 0
                        ? Math.max(...gradedStudentBands)
                        : null;

                      return (
                        <tr key={account.username} className="group hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60 transition-colors align-middle">
                          <td className="pl-4 pr-2 py-3.5 w-9">
                            <input
                              type="checkbox"
                              aria-label={`Chọn tài khoản ${account.username}`}
                              checked={isChecked}
                              disabled={disableDelete}
                              onChange={e => {
                                if (disableDelete) return;
                                const checked = e.target.checked;
                                setSelectedUsernames(prev =>
                                  checked
                                    ? Array.from(new Set([...prev, account.username]))
                                    : prev.filter(u => u !== account.username)
                                );
                              }}
                              className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="px-3.5 py-3.5 min-w-[230px]">
                            <div className="flex items-start gap-3">
                              <UserAvatarBadge user={account} sizeClass="w-10 h-10" textClass="text-sm" rounded="rounded-lg" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {openMemberProfile ? (
                                    <button
                                      type="button"
                                      onClick={() => openMemberProfile(account.username, 'TEACHER_DASHBOARD')}
                                      title="Mở trang hồ sơ chi tiết"
                                      className="font-bold text-[#0F172A] dark:text-[#FAFAFA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] hover:underline leading-snug text-left transition-colors"
                                    >
                                      <VipMemberName user={account} fallbackName={account.name} badgeSize="xs" />
                                    </button>
                                  ) : (
                                    <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug">
                                      <VipMemberName user={account} fallbackName={account.name} badgeSize="xs" />
                                    </p>
                                  )}
                                  {isSelfAccount && (
                                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300">
                                      Bạn
                                    </span>
                                  )}
                                  {account.suspended && (
                                    <span
                                      title={account.suspendedReason ? `Lý do: ${account.suspendedReason}` : 'Tài khoản đang bị tạm khóa'}
                                      className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-md bg-rose-600 text-white border border-rose-700"
                                    >
                                      <Lock className="w-3 h-3 shrink-0" /> ĐANG KHÓA
                                    </span>
                                  )}
                                </div>
                                {account.suspended && account.suspendedReason && (
                                  <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 mt-0.5 truncate max-w-[260px]" title={account.suspendedReason}>
                                    Lý do khóa: {account.suspendedReason}
                                  </p>
                                )}
                                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-mono mt-0.5 truncate">
                                  @{account.username}
                                  {account.joinedDate ? ` · ${account.joinedDate}` : ''}
                                </p>
                                <p className={`text-xs font-medium mt-0.5 truncate max-w-[260px] ${account.emailVerified ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#475569] dark:text-[#A1A1AA]'}`} title={account.email || account.maskedEmail || ''}>
                                  {account.emailVerified
                                    ? `✓ OTP: ${account.email || account.maskedEmail}`
                                    : 'Chưa liên kết Email OTP'}
                                </p>
                                {account.role === 'student' && (() => {
                                  const clsIds = getUserClassIds(classesDb, account.username);
                                  const clsNames = getAssignedClassNames(clsIds, classesDb);
                                  if (clsNames.length === 0) return null;
                                  return (
                                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                                      {clsNames.map(c => (
                                        <span
                                          key={c.id}
                                          className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-sky-800/60"
                                        >
                                          {c.name}
                                        </span>
                                      ))}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>
                          </td>
                          <td className="px-3.5 py-3.5 min-w-[210px]">
                            <div className="flex flex-col items-start gap-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isSuperAdminAccount ? (
                                  <span
                                    title="Super Admin"
                                    className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 whitespace-nowrap"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> ADMIN TỐI CAO
                                  </span>
                                ) : isTeacherAccount ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 whitespace-nowrap">
                                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Giáo viên
                                  </span>
                                ) : account.isGuest ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 whitespace-nowrap">
                                    <User className="w-3.5 h-3.5 shrink-0" /> Khách
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-sky-800/60 whitespace-nowrap">
                                    <GraduationCap className="w-3.5 h-3.5 shrink-0" /> Học viên
                                  </span>
                                )}
                                {(() => {
                                  const accTitle = resolveVisibleTitleBadge(account, attempts, roomsDb, customTitles, paymentConfig, {
                                    gamePracticeLeaderboard,
                                    dailyRankTitles,
                                    usersDb
                                  });
                                  if (!accTitle || accTitle.isRoleBuiltIn) return null;
                                  return (
                                    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap ${accTitle.badgeClass}`}>
                                      <span>{accTitle.icon}</span>
                                      <span>{accTitle.label}</span>
                                    </span>
                                  );
                                })()}
                              </div>

                              {isSuperAdminAccount ? (
                                <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                                  Đã mở khóa vĩnh viễn mọi gói &amp; VIP
                                </span>
                              ) : isViewerSuperAdmin && isTeacherAccount && onToggleUserSubscription ? (() => {
                                const hasVip = hasActiveAieoVip(account);
                                return (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {hasVip && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60">
                                        <Crown className="w-3 h-3 shrink-0" /> VIP · {formatRemainingSubscriptionText(account.aieoVipExpiresAt)}
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      disabled={Boolean(busySubKey)}
                                      onClick={() => {
                                        if (hasVip && !window.confirm(`Thu hồi gói IELTS VIP của ${account.name || account.username}?`)) return;
                                        runSubscriptionAction(`vip:${account.username}`, () =>
                                          onToggleUserSubscription(account.username, 'aieo_vip', !hasVip)
                                        );
                                      }}
                                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border transition-colors disabled:opacity-55 ${
                                        hasVip
                                          ? 'bg-white dark:bg-[#09090B] text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                          : 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                                      }`}
                                      title={hasVip ? 'Thu hồi gói IELTS VIP' : 'Cấp gói IELTS VIP trong 30 ngày'}
                                    >
                                      {busySubKey === `vip:${account.username}` ? 'Đang xử lý...' : hasVip ? 'Thu hồi VIP' : '+ Cấp VIP (30N)'}
                                    </button>
                                  </div>
                                );
                              })() : null}

                              {isViewerSuperAdmin && account.role === 'student' && onToggleUserSubscription && (() => {
                                const hasVip = hasActiveAieoVip(account);
                                const stuCredits = getRealExamCredits(account);
                                const pendingSubReq = account.subscriptionRequested || null;
                                const isPendingComboOrTest = Boolean(
                                  pendingSubReq &&
                                  (pendingSubReq.itemType === 'test' ||
                                    Boolean(getRealExamComboMeta(pendingSubReq.itemType, paymentConfig)))
                                );
                                return (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {onToggleUserSubscription && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={Boolean(busySubKey)}
                                          onClick={() =>
                                            runSubscriptionAction(`vip:${account.username}`, () =>
                                              onToggleUserSubscription(account.username, 'aieo_vip', !hasVip)
                                            )
                                          }
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border transition-colors disabled:opacity-55 ${
                                            hasVip
                                              ? 'bg-rose-700 text-white border-rose-700'
                                              : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-rose-500'
                                          }`}
                                          title="Bật/Tắt gói IELTS VIP 1 tháng"
                                        >
                                          {busySubKey === `vip:${account.username}` ? '...' : hasVip ? 'VIP: Bật' : '+ VIP'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={Boolean(busySubKey)}
                                          onClick={() =>
                                            runSubscriptionAction(`credit_add:${account.username}`, () =>
                                              onToggleUserSubscription(account.username, 'real_exam_credit', true)
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60 hover:bg-[#0369A1] hover:text-white disabled:opacity-55 transition-colors tabular-nums"
                                          title="Cộng thêm +1 lượt làm đề có phí (Thực Chiến)"
                                        >
                                          {busySubKey === `credit_add:${account.username}` ? '...' : `${stuCredits} lượt (+1)`}
                                        </button>
                                        {stuCredits > 0 && (
                                          <button
                                            type="button"
                                            disabled={Boolean(busySubKey)}
                                            onClick={() =>
                                              runSubscriptionAction(`credit_sub:${account.username}`, () =>
                                                onToggleUserSubscription(account.username, 'real_exam_credit', false)
                                              )
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-700 hover:text-white disabled:opacity-55 transition-colors"
                                            title="Trừ bớt -1 lượt làm đề có phí"
                                          >
                                            {busySubKey === `credit_sub:${account.username}` ? '...' : '-1'}
                                          </button>
                                        )}
                                        {isPendingComboOrTest && (
                                          <button
                                            type="button"
                                            disabled={Boolean(busySubKey)}
                                            onClick={() =>
                                              runSubscriptionAction(`combo:${account.username}`, () =>
                                                onToggleUserSubscription(
                                                  account.username,
                                                  pendingSubReq.itemType,
                                                  true,
                                                  pendingSubReq.itemId || ''
                                                )
                                              )
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 hover:bg-amber-100 disabled:opacity-55 transition-colors"
                                          >
                                            {busySubKey === `combo:${account.username}`
                                              ? 'Đang duyệt...'
                                              : `Duyệt: ${pendingSubReq.itemLabel || pendingSubReq.itemType}`}
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          </td>
                          <td className="px-3.5 py-3.5 text-center whitespace-nowrap">
                            {isTeacherAccount ? (
                              <div className="space-y-0.5">
                                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                                  Quản trị &amp; Ra đề
                                </p>
                                <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                                  Toàn quyền hệ thống
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingTargetUser({
                                        username: account.username,
                                        name: account.name || '',
                                        role: account.role || 'student',
                                        isSuperAdmin: Boolean(account.isSuperAdmin),
                                        targetBand: account.targetBand || 7.5,
                                        targetListening: account.targetListening ?? '',
                                        targetReading: account.targetReading ?? '',
                                        targetWriting: account.targetWriting ?? '',
                                        targetSpeaking: account.targetSpeaking ?? '',
                                        studyGoal: account.studyGoal || '',
                                        avatarUrl: resolveEffectiveUserAvatarUrl(account)
                                      })
                                    }
                                    title="Chỉnh sửa Target Band & thông tin tài khoản"
                                    className="inline-flex items-center gap-1 text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 px-2.5 py-0.5 rounded-md whitespace-nowrap transition-colors tabular-nums"
                                  >
                                    <Target className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                                    Band {account.targetBand || '7.5'}
                                    <Edit className="w-3 h-3 opacity-70 shrink-0" />
                                  </button>
                                </div>
                                {studentAttempts.length > 0 ? (
                                  <div className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
                                    <span className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] px-2 py-0.5 rounded-md font-semibold tabular-nums">
                                      {studentAttempts.length} bài
                                    </span>
                                    {bestBand !== null ? (
                                      <span className="font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-2 py-0.5 rounded-md tabular-nums">
                                        Best {bestBand}
                                      </span>
                                    ) : null}
                                  </div>
                                ) : (
                                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">Chưa làm bài</p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap max-w-[290px] ml-auto">
                              {openMemberProfile && (
                                <button
                                  type="button"
                                  onClick={() => openMemberProfile(account.username, 'TEACHER_DASHBOARD')}
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] whitespace-nowrap transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5 shrink-0" /> Hồ sơ
                                </button>
                              )}
                              {isViewerSuperAdmin && !isSuperAdminAccount && onOpenAdminTitleManager && (
                                <button
                                  type="button"
                                  onClick={() => onOpenAdminTitleManager(account.username)}
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] whitespace-nowrap transition-colors"
                                  title="Tặng hoặc gỡ danh hiệu cho tài khoản này"
                                >
                                  <Crown className="w-3.5 h-3.5 shrink-0 text-amber-500" /> Danh hiệu
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingTargetUser({
                                    username: account.username,
                                    name: account.name || '',
                                    role: account.role || 'student',
                                    isSuperAdmin: Boolean(account.isSuperAdmin),
                                    targetBand: account.targetBand || 7.5,
                                    targetListening: account.targetListening ?? '',
                                    targetReading: account.targetReading ?? '',
                                    targetWriting: account.targetWriting ?? '',
                                    targetSpeaking: account.targetSpeaking ?? '',
                                    studyGoal: account.studyGoal || '',
                                    avatarUrl: resolveEffectiveUserAvatarUrl(account)
                                  })
                                }
                                className="min-h-[32px] px-2.5 py-1 rounded-md bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1"
                                title="Sửa thông tin & phân quyền tài khoản"
                              >
                                <Edit className="w-3.5 h-3.5 shrink-0" /> Sửa
                              </button>
                              <button
                                type="button"
                                disabled={!canResetAccountPass}
                                onClick={() => {
                                  if (!canResetAccountPass) return;
                                  setEditingStudentAccount(account);
                                  setStudentPasswordDraft('');
                                }}
                                className={`min-h-[32px] px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                                  canResetAccountPass
                                    ? 'bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569]/60 dark:text-zinc-600 border-[#E2E8F0] dark:border-[#27272A] cursor-not-allowed'
                                }`}
                                title={
                                  canResetAccountPass
                                    ? 'Đặt lại mật khẩu đăng nhập'
                                    : 'Chỉ Quản trị hệ thống mới có quyền đổi mật khẩu Giáo viên khác'
                                }
                              >
                                <Key className="w-3.5 h-3.5 shrink-0" /> Đổi MK
                              </button>
                              <button
                                type="button"
                                disabled={!canResetAccountPass || isSelfAccount || isSuperAdminAccount || Boolean(accountSecurityBusyKey)}
                                onClick={() => {
                                  if (!canResetAccountPass || isSelfAccount || isSuperAdminAccount) return;
                                  setSuspendModalTarget({
                                    username: account.username,
                                    name: account.name || account.username,
                                    currentlySuspended: Boolean(account.suspended),
                                    currentReason: account.suspendedReason || ''
                                  });
                                  setSuspendReasonInput(account.suspendedReason || '');
                                }}
                                className={`min-h-[32px] px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                                  !canResetAccountPass || isSelfAccount || isSuperAdminAccount
                                    ? 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569]/60 dark:text-zinc-600 border-[#E2E8F0] dark:border-[#27272A] cursor-not-allowed'
                                    : account.suspended
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                                    : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                                }`}
                                title={account.suspended ? 'Mở khóa tài khoản này' : 'Tạm khóa tài khoản này (thủ công)'}
                              >
                                {account.suspended ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5 shrink-0" /> Mở khóa
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5 shrink-0" /> Khóa nick
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={!canResetAccountPass || isSelfAccount || isSuperAdminAccount || Boolean(accountSecurityBusyKey)}
                                onClick={() => handleForceLogoutAccount(account)}
                                className={`min-h-[32px] px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                                  !canResetAccountPass || isSelfAccount || isSuperAdminAccount
                                    ? 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569]/60 dark:text-zinc-600 border-[#E2E8F0] dark:border-[#27272A] cursor-not-allowed'
                                    : 'bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                                }`}
                                title="Đăng xuất tài khoản khỏi tất cả thiết bị đang đăng nhập"
                              >
                                <Wifi className="w-3.5 h-3.5 shrink-0" /> Đăng xuất all
                              </button>
                              <button
                                type="button"
                                disabled={disableDelete}
                                onClick={() => !disableDelete && handleDeleteAccount(account)}
                                className={`min-h-[32px] px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                                  disableDelete
                                    ? 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569]/60 dark:text-zinc-600 border-[#E2E8F0] dark:border-[#27272A] cursor-not-allowed'
                                    : 'bg-white dark:bg-[#09090B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-[#27272A]'
                                }`}
                                title={
                                  isSuperAdminAccount
                                    ? 'Tài khoản Quản trị hệ thống được bảo vệ'
                                    : isSelfAccount
                                    ? 'Không thể xóa tài khoản đang đăng nhập'
                                    : 'Xóa tài khoản này'
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" /> Xóa
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

                  <ListPaginationBar
                    currentPage={accountsSlice.safePage}
                    totalItems={accountsSlice.totalItems}
                    pageSize={5}
                    onPageChange={setAccountsPage}
                    itemLabel="tài khoản"
                  />
                </>
              );
            })()}
          </div>
        </div>
        );
      })()}

      {/* Tab 6: Quản Lý Lớp Học */}
      {teacherHubTab === 'classes' && (
        <ClassManagerTab
          classesDb={classesDb}
          usersDb={usersDb}
          tests={tests}
          onUpsertClass={onUpsertClass}
          onDeleteClass={onDeleteClass}
          onUpdateClassMembers={onUpdateClassMembers}
          onAssignTestClasses={onAssignTestClasses}
          onCreateTestForClass={onCreateTestForClass}
          onCreateSkillForClass={onCreateSkillForClass}
          openMemberProfile={openMemberProfile}
          openExamBuilder={openExamBuilder}
          showToast={showToast}
        />
      )}
        </div>
      </div>
    </div>

      {/* Student Completion Status Modal for Any Test or Exercise (outside view transition wrapper) */}
      {completionModalTestId && (() => {
        const targetItem = (tests || []).find(item => item.id === completionModalTestId);
        if (!targetItem) return null;
        const cfg = normalizeExamConfig(targetItem);
        const isExercise = cfg.testMode === 'single_skill';
        const stats = getTestCompletionStats(targetItem.id);
        const q = completionSearch.trim().toLowerCase();

        const matchesSearch = acc =>
          !q ||
          (acc.name || '').toLowerCase().includes(q) ||
          (acc.username || '').toLowerCase().includes(q);

        const doneFiltered = stats.doneList.filter(d => matchesSearch(d.account));
        const missingFiltered = stats.missingList.filter(m => matchesSearch(m.account));

        const rowsToRender =
          completionFilter === 'missing'
            ? missingFiltered.map(m => ({ ...m, status: 'missing' }))
            : completionFilter === 'done'
            ? doneFiltered.map(d => ({ ...d, status: 'done' }))
            : [
                ...missingFiltered.map(m => ({ ...m, status: 'missing' })),
                ...doneFiltered.map(d => ({ ...d, status: 'done' }))
              ];

        return (
          <div
            className="apple-backdrop-enter fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
            onClick={() => setCompletionModalTestId(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Kiểm tra tiến độ: ${targetItem.title}`}
              className="apple-modal-sheet bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl shadow-lg max-w-3xl w-full max-h-[88dvh] flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-[#E2E8F0] dark:border-[#27272A] flex items-start justify-between gap-3 bg-[#F8FAFC] dark:bg-[#09090B]">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs font-semibold uppercase px-2 py-0.5 rounded-md border ${
                        isExercise
                          ? 'bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60'
                          : 'bg-white dark:bg-[#18181B] text-[#0369A1] dark:text-[#38BDF8] border-[#E2E8F0] dark:border-[#27272A]'
                      }`}
                    >
                      {isExercise
                        ? `BÀI TẬP • ${cfg.focusSkill === 'speaking' ? 'SPEAKING AI' : (cfg.focusSkill || 'SKILL').toUpperCase()}`
                        : 'ĐỀ THI IELTS'}
                    </span>
                    <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                      Kiểm tra tiến độ học sinh
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                    {targetItem.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCompletionModalTestId(null)}
                  aria-label="Đóng hộp thoại kiểm tra tiến độ"
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center p-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] transition-colors shrink-0"
                  title="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* KPI Strip & Controls */}
              <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-[#E2E8F0] dark:border-[#27272A] space-y-3 bg-white dark:bg-[#18181B]">
                <div className="grid grid-cols-3 gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
                  <div className="p-2.5 sm:p-3 bg-[#F8FAFC] dark:bg-[#09090B] text-center min-w-0">
                    <div className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Tổng học sinh</div>
                    <div className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{stats.totalStudents}</div>
                  </div>
                  <div className="p-2.5 sm:p-3 bg-emerald-50/60 dark:bg-emerald-950/20 text-center min-w-0">
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Đã làm bài</div>
                    <div className="text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">{stats.doneList.length}</div>
                  </div>
                  <div className="p-2.5 sm:p-3 bg-rose-50/60 dark:bg-rose-950/20 text-center min-w-0">
                    <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">Chưa làm bài</div>
                    <div className="text-lg sm:text-xl font-bold text-rose-700 dark:text-rose-300 tabular-nums">{stats.missingList.length}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden items-center gap-1 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-1 rounded-lg text-xs font-semibold">
                    {[
                      { id: 'missing', label: `Chưa làm (${stats.missingList.length})` },
                      { id: 'done', label: `Đã làm (${stats.doneList.length})` },
                      { id: 'all', label: `Tất cả (${stats.totalStudents})` }
                    ].map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCompletionFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-md transition-colors shrink-0 tabular-nums ${
                          completionFilter === tab.id
                            ? tab.id === 'missing'
                              ? 'bg-rose-700 text-white'
                              : tab.id === 'done'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                            : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end min-w-0">
                    <div className="relative flex-1 sm:w-52 min-w-[140px]">
                      <Search className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={completionSearch}
                        onChange={e => setCompletionSearch(e.target.value)}
                        placeholder="Tìm tên học sinh..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                      />
                    </div>
                    {stats.missingList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCopyMissingList(targetItem, stats.missingList)}
                        className="px-3 py-1.5 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                        title="Sao chép danh sách học sinh chưa làm để nhắc nhở"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy DS Chưa Làm
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Student List Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-2.5">
                {stats.totalStudents === 0 ? (
                  <div className="text-center py-10 text-sm text-[#475569] dark:text-[#A1A1AA]">
                    Chưa có tài khoản học sinh nào. Hãy tạo tài khoản học sinh ở mục <strong>Tài Khoản Lớp</strong>.
                  </div>
                ) : rowsToRender.length === 0 ? (
                  <div className="text-center py-10 text-sm text-[#475569] dark:text-[#A1A1AA]">
                    {completionFilter === 'missing' && !q
                      ? 'Tất cả học sinh trong lớp đều đã làm bài này.'
                      : 'Không tìm thấy học sinh phù hợp với bộ lọc.'}
                  </div>
                ) : (
                  rowsToRender.map(row => {
                    const stu = row.account;
                    const isMissing = row.status === 'missing';
                    return (
                      <div
                        key={stu.username}
                        className={`p-3.5 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                          isMissing
                            ? 'bg-rose-50/50 dark:bg-rose-950/15 border-rose-200 dark:border-rose-800/60'
                            : 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatarBadge user={stu} sizeClass="w-9 h-9" textClass="text-sm" rounded="rounded-md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                {stu.name || stu.username}
                              </span>
                              <span className="text-xs font-mono text-[#475569] dark:text-[#A1A1AA]">
                                @{stu.username}
                              </span>
                              {isMissing ? (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                                  Chưa làm bài
                                </span>
                              ) : (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 tabular-nums">
                                  Đã nộp {row.attemptCount} lần
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 tabular-nums">
                              {isMissing ? (
                                <span>Mục tiêu: Band {stu.targetBand || 7.5}</span>
                              ) : (
                                <span>
                                  Nộp gần nhất: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{row.latestAttempt?.submittedAt}</strong>
                                  {Number(row.latestAttempt?.durationSeconds) > 0 && (
                                    <> · Thời lượng: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{formatDurationVi(row.latestAttempt.durationSeconds)}</strong></>
                                  )}
                                  {row.latestAttempt?.timelinessStatus === 'late' && (
                                    <> · <span className="text-rose-700 dark:text-rose-400 font-semibold">Nộp muộn{row.latestAttempt.lateByMinutes ? ` ${row.latestAttempt.lateByMinutes}p` : ''}</span></>
                                  )}
                                  {row.bestBand !== null ? (
                                    <> · Band cao nhất: <strong className="text-[#0369A1] dark:text-[#38BDF8]">{row.bestBand}</strong></>
                                  ) : row.hasPendingGrade ? (
                                    <> · <span className="text-amber-700 dark:text-amber-400 font-semibold">Chờ chấm</span></>
                                  ) : null}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {openMemberProfile && (
                            <button
                              type="button"
                              onClick={() => {
                                setCompletionModalTestId(null);
                                openMemberProfile(stu.username, 'TEACHER_DASHBOARD');
                              }}
                              className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold flex items-center gap-1 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" /> Hồ sơ
                            </button>
                          )}
                          {!isMissing && row.latestAttempt && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setCompletionModalTestId(null);
                                  openTeacherGradingModal(row.latestAttempt);
                                }}
                                className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                              >
                                Chấm / Sửa Điểm
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCompletionModalTestId(null);
                                  setSelectedAttemptId(row.latestAttempt.id);
                                  setPreviousView('TEACHER_DASHBOARD');
                                  setView('RESULT_VIEW');
                                }}
                                className="px-3 py-1.5 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 hover:bg-[#0369A1] text-[#0369A1] hover:text-white dark:text-[#38BDF8] dark:hover:bg-[#0284C7] dark:hover:text-white border border-[#BAE6FD] dark:border-sky-800/60 text-xs font-semibold transition-colors"
                              >
                                Xem bài làm
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Teacher Notification Broadcast Modal */}
      {showNotifyModal && (
        <div
          className="apple-backdrop-enter fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[110] flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowNotifyModal(false)}
        >
          <div
            className="apple-modal-sheet bg-white dark:bg-[#18181B] rounded-xl max-w-2xl w-full max-h-[90dvh] flex flex-col border border-[#E2E8F0] dark:border-[#27272A] shadow-lg overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="shrink-0 px-4 sm:px-6 py-4 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" /> Gửi Thông Báo Học Tập Tới Lớp
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  Đồng bộ real-time lên thanh chuông của toàn bộ hoặc từng lớp học viên.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNotifyModal(false)}
                className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-200/70 dark:hover:bg-[#27272A] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto space-y-5">
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  if (!handleCreateNotification || notifySending) return;
                  setNotifySending(true);
                  try {
                    const ok = await handleCreateNotification(notifyForm);
                    if (ok !== false) {
                      setNotifyForm({ title: '', message: '', type: 'announcement', testId: '', roomPin: '', targetClassIds: [] });
                    }
                  } finally {
                    setNotifySending(false);
                  }
                }}
                className="space-y-3.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Loại thông báo</label>
                    <select
                      value={notifyForm.type}
                      onChange={e => setNotifyForm(prev => ({ ...prev, type: e.target.value }))}
                      className="w-full px-3 py-2 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    >
                      <option value="announcement">Thông báo chung</option>
                      <option value="exam">Giao Đề Thi IELTS</option>
                      <option value="exercise">Giao Bài Tập 4 Kỹ Năng</option>
                      <option value="game">Mời Vào Phòng Game</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">
                      Đính kèm Đề / Bài tập (tùy chọn)
                    </label>
                    <select
                      value={notifyForm.testId}
                      onChange={e => {
                        const tid = e.target.value;
                        const matched = tests.find(t => t.id === tid);
                        setNotifyForm(prev => ({
                          ...prev,
                          testId: tid,
                          roomPin: tid ? '' : prev.roomPin,
                          type: matched ? (matched.testMode === 'single_skill' ? 'exercise' : 'exam') : prev.type,
                          title: !prev.title && matched ? `Nhắc làm bài: ${matched.title}` : prev.title
                        }));
                      }}
                      className="w-full px-3 py-2 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    >
                      <option value="">-- Không đính kèm đề thi --</option>
                      {tests
                        .filter(t => (t?.visibility || 'public') !== 'private')
                        .map(t => (
                          <option key={t.id} value={t.id}>
                            {t.testMode === 'single_skill' ? '[Bài Tập] ' : '[Đề Thi] '}
                            {t.title}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Tiêu đề thông báo *</label>
                    <input
                      type="text"
                      required
                      value={notifyForm.title}
                      onChange={e => setNotifyForm(prev => ({ ...prev, title: e.target.value }))}
                      placeholder="VD: Hoàn thành Mock Test 02 trước 21h tối nay!"
                      className="w-full px-3 py-2 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Hoặc PIN Game (nếu mời)</label>
                    <input
                      type="text"
                      value={notifyForm.roomPin}
                      onChange={e => setNotifyForm(prev => ({ ...prev, roomPin: e.target.value, testId: e.target.value ? '' : prev.testId }))}
                      placeholder={`VD: ${currentRoomPin}`}
                      className="w-full px-3 py-2 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-mono text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] mb-1">Nội dung chi tiết *</label>
                  <textarea
                    rows={3}
                    required
                    value={notifyForm.message}
                    onChange={e => setNotifyForm(prev => ({ ...prev, message: e.target.value }))}
                    placeholder="Nhập dặn dò, hạn nộp bài hoặc phần thưởng danh hiệu cho học viên..."
                    className="w-full px-3 py-2 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>

                {Object.keys(classesDb || {}).length > 0 && (
                  <div className="p-3 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                        Đối tượng nhận thông báo
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifyForm(prev => ({ ...prev, targetClassIds: [] }))}
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-md transition-colors ${
                          !notifyForm.targetClassIds?.length
                            ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                        }`}
                      >
                        Tất cả học viên
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.values(classesDb || {}).filter(Boolean).map(cls => {
                        const selected = (notifyForm.targetClassIds || []).includes(cls.id);
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() =>
                              setNotifyForm(prev => {
                                const curr = Array.isArray(prev.targetClassIds) ? prev.targetClassIds : [];
                                const next = curr.includes(cls.id)
                                  ? curr.filter(id => id !== cls.id)
                                  : [...curr, cls.id];
                                return { ...prev, targetClassIds: next };
                              })
                            }
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                              selected
                                ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                            }`}
                          >
                            {selected ? '✓ ' : ''}{cls.name} ({cls.studentUsernames?.length || 0} HS)
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={notifySending}
                    className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {notifySending
                      ? 'Đang gửi...'
                      : notifyForm.targetClassIds?.length > 0
                      ? `Phát Thông Báo Tới ${notifyForm.targetClassIds.length} Lớp Đã Chọn`
                      : 'Phát Thông Báo Tới Toàn Lớp'}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  Lịch Sử Thông Báo Đã Gửi ({notifications.length})
                </h3>
                {notifications.length === 0 ? (
                  <p className="text-sm text-[#475569] dark:text-[#A1A1AA] py-4 text-center">Chưa có thông báo nào được gửi.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {notifications.map(n => (
                      <div
                        key={n.id}
                        className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] break-words">{n.title}</p>
                          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 break-words">{n.message}</p>
                          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 tabular-nums">
                            {n.createdAt} • {n.readCount || 0} học viên đã xem
                          </p>
                        </div>
                        {handleDeleteNotification && (
                          <button
                            type="button"
                            onClick={() => handleDeleteNotification(n.id)}
                            className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 transition-colors"
                            title="Xóa thông báo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Manual Account Suspend / Unsuspend Confirmation Modal */}
      {suspendModalTarget && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSuspendToggle}
            className="max-w-md w-full rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                {suspendModalTarget.currentlySuspended ? (
                  <Unlock className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Lock className="w-4 h-4 text-rose-600" />
                )}
                {suspendModalTarget.currentlySuspended
                  ? `Mở khóa tài khoản: ${suspendModalTarget.name}`
                  : `Khóa tài khoản: ${suspendModalTarget.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setSuspendModalTarget(null)}
                className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {suspendModalTarget.currentlySuspended ? (
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Xác nhận mở khóa cho <strong>@{suspendModalTarget.username}</strong>? Học viên sẽ có thể đăng nhập và sử dụng hệ thống trở lại ngay lập tức.
                {suspendModalTarget.currentReason ? (
                  <>
                    <br />
                    Lý do khóa trước đó: <strong>{suspendModalTarget.currentReason}</strong>
                  </>
                ) : null}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                  Tài khoản <strong>@{suspendModalTarget.username}</strong> sẽ bị đăng xuất ngay khỏi mọi thiết bị và bị chặn đăng nhập cho đến khi Giáo viên / Admin mở khóa thủ công.
                </p>
                <label className="block text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Lý do khóa tài khoản (bắt buộc):
                </label>
                <textarea
                  rows={3}
                  required
                  value={suspendReasonInput}
                  onChange={e => setSuspendReasonInput(e.target.value)}
                  placeholder="VD: Vi phạm quy chế thi nhiều lần, chia sẻ tài khoản..."
                  className="w-full rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] p-2.5 text-xs text-[#0F172A] dark:text-[#FAFAFA]"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendModalTarget(null)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={Boolean(accountSecurityBusyKey)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-bold text-white disabled:opacity-50 ${
                  suspendModalTarget.currentlySuspended
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {accountSecurityBusyKey
                  ? 'Đang xử lý...'
                  : suspendModalTarget.currentlySuspended
                  ? 'Xác nhận mở khóa'
                  : 'Xác nhận khóa tài khoản'}
              </button>
            </div>
          </form>
        </div>
      )}

      <HostRoomInviteModal
        isOpen={showRoomInviteModal}
        onClose={() => setShowRoomInviteModal(false)}
        room={room}
        usersDb={usersDb}
        classesDb={classesDb}
        onHostAddStudents={handleHostAddStudentsToRoom}
        onHostInviteStudents={handleHostInviteStudentsToRoom}
      />

      {dailyScoreboardTest && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setDailyScoreboardTest(null)}
        >
          <div
            className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                  Bảng Điểm Theo Team / Lớp · {dailyScoreboardTest.title}
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                  Dữ liệu tải theo yêu cầu với ETag, không làm nặng gói đồng bộ chính.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDailyScoreboardTest(null)}
                aria-label="Đóng bảng điểm lớp"
                className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 sm:p-4 overflow-y-auto">
              <DailyTeamScoreboard
                testId={dailyScoreboardTest.id}
                testTitle={dailyScoreboardTest.title}
                focusSkill={dailyScoreboardTest.focusSkill}
                currentUser={currentUser}
                usersDb={usersDb}
                compact
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
