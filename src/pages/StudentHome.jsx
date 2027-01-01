import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit,
  Gamepad2,
  KeyRound,
  Lock,
  Mic,
  Play,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  TrendingUp,
  X
} from 'lucide-react';
import { canUserAccessTest, canViewerSeeMember, evaluateSpeakingDailyCompliance, evaluateTestSchedule, formatViDateTime, getAssignedClassNames, getEffectiveTestHashtags, getListeningTracks, getReadingPassages, normalizeExamConfig } from '../constants/seedData';
import { getDailyReadingRawStats, isDailyReadingRawOnlyAttempt } from '../utils/examHelpers';
import { loadExamDraft } from '../utils/sessionPersistence';
import { Users as ClassMembersIcon } from 'lucide-react';
import AppleSegmentedControl from '../components/common/AppleSegmentedControl';
import BrandContactFooter from '../components/common/BrandContactFooter';
import ListPaginationBar, { paginateItems } from '../components/common/ListPaginationBar';
import UserAvatarBadge from '../components/common/UserAvatarBadge';
import VipMemberName from '../components/common/VipMemberName';
import {
  DEFAULT_EXAM_PRICE_VND,
  PERIODIC_MOCK_PRICE_VND,
  REAL_EXAM_COMBOS,
  formatVndCurrency,
  getRealExamCredits,
  getTestPurchasePriceVnd,
  hasTestPurchaseAccess,
  isPerAttemptPaidTest,
  normalizePaymentConfig,
  resolveUserVipNameVisual,
  resolveVisibleTitleBadge
} from '../constants/profileCustomization';

export default function StudentHome({
  attempts,
  classesDb = {},
  currentUser,
  customTitles = [],
  dailyRankTitles = null,
  examUnlockTokens = {},
  essayTownStudentAccess = false,
  onOpenEssayTown = null,
  focusedTestId = null,
  gamePracticeLeaderboard = [],
  onClearFocusedTest,
  onOpenCheckoutModal = null,
  onOpenRealExamPricing = null,
  onRedeemRealExamCredit = null,
  openExamBuilder = null,
  openMemberProfile,
  openSkillPracticeHub,
  openSpeakingDaily,
  openStudentGamePortal,
  paymentConfig = null,
  roomsDb = {},
  serverClockOffsetMs = 0,
  setEditingTargetUser,
  setPreviousView,
  setSelectedAttemptId,
  setSelectedProfileStudent,
  setView,
  startExam,
  supportAdminProfile = null,
  tests,
  usersDb = {}
}) {
  const [storefrontTab, setStorefrontTab] = useState('real_exam');
  const [examSearchQuery, setExamSearchQuery] = useState('');
  const [examStatusFilter, setExamStatusFilter] = useState('all'); // 'all' | 'todo' | 'done'
  const [examSortBy, setExamSortBy] = useState('newest'); // 'newest' | 'oldest' | 'popular' | 'most_purchased'
  const [examPage, setExamPage] = useState(1);
  const [redeemingTestId, setRedeemingTestId] = useState('');
  const [confirmRedeemTest, setConfirmRedeemTest] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  useEffect(() => {
    setExamPage(1);
  }, [storefrontTab, examSearchQuery, examStatusFilter, examSortBy]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const isTeacher = currentUser?.role === 'teacher';
  const serverNowMs = nowMs + serverClockOffsetMs;
  const normalizedPayCfg = normalizePaymentConfig(paymentConfig || {});
  const myRealExamCredits = getRealExamCredits(currentUser);

  const safeTests = (Array.isArray(tests) ? tests : []).filter(Boolean);
  const safeAttempts = (Array.isArray(attempts) ? attempts : []).filter(Boolean);
  const visibleTests = safeTests.filter(t => canUserAccessTest(t, classesDb, currentUser));
  const fullExamTests = visibleTests.filter(t => normalizeExamConfig(t).testMode !== 'single_skill');
  const realExamTests = fullExamTests.filter(t => {
    const cfg = normalizeExamConfig(t);
    const price = getTestPurchasePriceVnd(t, paymentConfig);
    return cfg.examCategory !== 'periodic_mock' && price < PERIODIC_MOCK_PRICE_VND;
  });
  const periodicMockTests = fullExamTests.filter(t => {
    const cfg = normalizeExamConfig(t);
    const price = getTestPurchasePriceVnd(t, paymentConfig);
    return cfg.examCategory === 'periodic_mock' || price >= PERIODIC_MOCK_PRICE_VND;
  });
  const singleSkillCount = visibleTests.filter(t => normalizeExamConfig(t).testMode === 'single_skill').length;
  const matchedFocusedTest = focusedTestId ? fullExamTests.find(t => t.id === focusedTestId) : null;

  const studentAttempts = safeAttempts.filter(
    a => a.studentId === currentUser?.username || a.studentUsername === currentUser?.username
  );
  const attemptedTestIdSet = new Set(studentAttempts.map(a => a?.testId).filter(Boolean));
  const normalizeSearchStr = (val = '') =>
    String(val || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .toLowerCase()
      .trim();

  const tabBaseTests = storefrontTab === 'periodic_mock' ? periodicMockTests : realExamTests;
  const tabTodoCount = tabBaseTests.filter(t => !attemptedTestIdSet.has(t.id)).length;
  const tabDoneCount = tabBaseTests.length - tabTodoCount;
  const normalizedExamSearch = normalizeSearchStr(examSearchQuery);
  const hasExamFilterActive = Boolean(normalizedExamSearch) || examStatusFilter !== 'all';

  const getTestTimestampMs = (t, fallbackIdx = 0) => {
    const direct = Number(t?.createdAt || t?.updatedAt || 0);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const idMatch = String(t?.id || '').match(/(\d{10,13})/);
    if (idMatch) {
      const parsed = Number(idMatch[1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return fallbackIdx;
  };

  const filteredTestsBase = matchedFocusedTest
    ? [matchedFocusedTest]
    : tabBaseTests.filter(t => {
        const isDone = attemptedTestIdSet.has(t.id);
        if (examStatusFilter === 'todo' && isDone) return false;
        if (examStatusFilter === 'done' && !isDone) return false;
        if (!normalizedExamSearch) return true;
        const hashtags = getEffectiveTestHashtags(t).map(h => h.tag).join(' ');
        const cfg = normalizeExamConfig(t);
        const classNames = getAssignedClassNames(cfg.assignedClassIds, classesDb).map(c => c.name).join(' ');
        const haystack = normalizeSearchStr(`${t.title || ''} ${t.description || ''} ${hashtags} ${classNames}`);
        return haystack.includes(normalizedExamSearch);
      });

  const filteredTests = matchedFocusedTest
    ? filteredTestsBase
    : filteredTestsBase
        .map((t, idx) => ({ t, idx }))
        .sort((a, b) => {
          if (examSortBy === 'oldest') {
            return getTestTimestampMs(a.t, a.idx) - getTestTimestampMs(b.t, b.idx);
          }
          if (examSortBy === 'most_purchased') {
            const diff = (Number(b.t?.purchaseCount) || 0) - (Number(a.t?.purchaseCount) || 0);
            if (diff !== 0) return diff;
            return (Number(b.t?.attemptCount) || 0) - (Number(a.t?.attemptCount) || 0);
          }
          if (examSortBy === 'popular') {
            const scoreB = (Number(b.t?.attemptCount) || 0) + (Number(b.t?.purchaseCount) || 0);
            const scoreA = (Number(a.t?.attemptCount) || 0) + (Number(a.t?.purchaseCount) || 0);
            if (scoreB !== scoreA) return scoreB - scoreA;
            return getTestTimestampMs(b.t, b.idx) - getTestTimestampMs(a.t, a.idx);
          }
          // Default: newest
          return getTestTimestampMs(b.t, b.idx) - getTestTimestampMs(a.t, a.idx);
        })
        .map(item => item.t);

  const MOCK_TESTS_PER_PAGE = 9;
  const paginatedExamSlice = paginateItems(filteredTests, examPage, MOCK_TESTS_PER_PAGE);
  const gradedBands = studentAttempts
    .filter(a => a.testMode !== 'single_skill' && (isTeacher || a.teacherGraded))
    .map(a => a.overallBand)
    .filter(b => typeof b === 'number' && b >= 0);
  const bestOverallBand = gradedBands.length > 0 ? Math.max(...gradedBands) : null;
  const bestGameScore = Object.values(roomsDb || {}).reduce((best, r) => {
    const uname = currentUser?.username;
    if (!uname) return best;
    const rec = Math.max(Number(r?.players?.[uname]?.score) || 0, Number(r?.liveMatch?.[uname]?.score) || 0);
    return rec > best ? rec : best;
  }, 0);
  const draftByTestId = {};
  fullExamTests.forEach(t => {
    draftByTestId[t.id] = Boolean(loadExamDraft(currentUser?.username, t.id, tests));
  });

  const firstPlayableTest = fullExamTests.find(t => {
    const cfg = normalizeExamConfig(t);
    const used = studentAttempts.filter(a => a.testId === t.id).length;
    const sched = evaluateTestSchedule(cfg, serverNowMs);
    const paidPrice = getTestPurchasePriceVnd(t, paymentConfig);
    const lockedPaid = !isTeacher && paidPrice > 0 && !hasTestPurchaseAccess(currentUser, t);
    return !lockedPaid && !(cfg.maxAttempts > 0 && used >= cfg.maxAttempts) && (isTeacher || !sched.lockedBySchedule);
  }) || fullExamTests[0];
  const firstTestHasDraft = firstPlayableTest ? Boolean(draftByTestId[firstPlayableTest.id]) : false;
  const dailyCompliance = evaluateSpeakingDailyCompliance({
    tests,
    attempts,
    usersDb,
    classesDb,
    viewerUser: currentUser
  });

  return (
    <>
    <div
      className="apple-view-enter space-y-8"
      onAnimationEnd={e => {
        if (e.currentTarget === e.target) {
          e.currentTarget.classList.remove('apple-view-enter');
        }
      }}
    >
      {/* Daily Speaking Mandatory Alert Banner */}
      {!matchedFocusedTest && !isTeacher && dailyCompliance.myPendingDailyTests.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-lg bg-amber-50/80 dark:bg-[#18181B] border border-amber-300 dark:border-amber-700/60 px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-300 inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>Speaking Daily hôm nay: còn {dailyCompliance.myPendingDailyTests.length} bài bắt buộc chưa làm</span>
              </p>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 truncate">
                Bài chờ làm: <strong className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{dailyCompliance.myPendingDailyTests.map(d => d.title).join(', ')}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => (openSpeakingDaily ? openSpeakingDaily() : openSkillPracticeHub?.())}
              className="px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-600 text-[#09090B] text-xs font-semibold shrink-0 transition-colors"
            >
              Vào Speaking Daily →
            </button>
          </div>
        </div>
      )}

      {/* Compact Functional Workspace Header (collapsed when notification opens a specific exam card) */}
      {!matchedFocusedTest && (
      <section className="lexi-hero-surface border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA]">
                  <VipMemberName user={currentUser} fallbackName="Học viên" badgeSize="xs" />
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#FAFAFA]">
                  Phòng Thi IELTS
                </h1>
              </div>

              {/* Quick Operational Shortcuts */}
              <div className="flex flex-wrap items-center gap-2.5">
                {firstPlayableTest && (
                  <button
                    type="button"
                    onClick={() => startExam(firstPlayableTest.id)}
                    className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-md transition-colors inline-flex items-center gap-2"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>{firstTestHasDraft ? 'Tiếp Tục Bài Đang Làm' : 'Thi Thực Chiến Ngay'}</span>
                  </button>
                )}
                {!currentUser?.isGuest && (
                  <button
                    type="button"
                    onClick={() => (openSkillPracticeHub ? openSkillPracticeHub('forecast') : setView('SKILL_HUB'))}
                    className="bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-md transition-colors inline-flex items-center gap-2"
                  >
                    <Mic className="w-4 h-4 text-[#475569] dark:text-[#A1A1AA]" />
                    <span>Daily Zone ({singleSkillCount})</span>
                  </button>
                )}
                {!currentUser?.isGuest && (
                  <button
                    type="button"
                    onClick={openStudentGamePortal}
                    className="bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-md transition-colors inline-flex items-center gap-2"
                  >
                    <Gamepad2 className="w-4 h-4 text-[#475569] dark:text-[#A1A1AA]" />
                    <span>Đấu Trường Từ Vựng</span>
                  </button>
                )}
                {!currentUser?.isGuest && (() => {
                  const canEnterTown = currentUser?.role === 'teacher' || Boolean(currentUser?.isSuperAdmin || currentUser?.username === 'tuanpro123s') || Boolean(essayTownStudentAccess);
                  return (
                    <button
                      type="button"
                      data-testid="open-ielts-world-hub-btn"
                      onClick={() => onOpenEssayTown?.()}
                      className={`font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-md border transition-colors inline-flex items-center gap-2 ${
                        canEnterTown
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-950/35 hover:bg-amber-100 dark:hover:bg-amber-950/50 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <span>{canEnterTown ? 'EssayTown' : 'EssayTown · Coming Soon'}</span>
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Right Compact Personal Target Card */}
            <div className="lg:col-span-5">
              <div className="bg-white dark:bg-[#18181B] rounded-lg p-4 sm:p-5 border border-[#E2E8F0] dark:border-[#27272A] space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    Mục Tiêu &amp; Lộ Trình Cá Nhân
                  </h2>
                  {currentUser && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTargetUser({
                          username: currentUser.username,
                          name: currentUser.name || '',
                          role: currentUser.role || 'student',
                          isSuperAdmin: Boolean(currentUser.isSuperAdmin),
                          targetBand: currentUser.targetBand || 7.5,
                          targetListening: currentUser.targetListening ?? '',
                          targetReading: currentUser.targetReading ?? '',
                          targetWriting: currentUser.targetWriting ?? '',
                          targetSpeaking: currentUser.targetSpeaking ?? '',
                          studyGoal: currentUser.studyGoal || '',
                          avatarUrl: currentUser.avatarUrl || ''
                        })
                      }
                      aria-label="Chỉnh sửa mục tiêu Band"
                      title="Chỉnh sửa mục tiêu Band"
                      className="p-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-slate-100 dark:hover:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] transition-colors border border-[#E2E8F0] dark:border-[#27272A] shrink-0"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 border-b border-[#E2E8F0] dark:border-[#27272A] pb-3">
                  <div className="pr-3.5 border-r border-[#E2E8F0] dark:border-[#27272A]">
                    <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Band Cao Nhất</p>
                    <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">
                      {bestOverallBand !== null ? bestOverallBand : '--'}
                    </p>
                  </div>
                  <div className="pl-3.5">
                    <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Mục Tiêu Overall</p>
                    <p className="text-xl font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums mt-0.5">
                      {currentUser?.targetBand || '8.0'}
                    </p>
                  </div>
                </div>

                {!isTeacher && (
                  <div className="grid grid-cols-4 gap-2 text-center border-b border-[#E2E8F0] dark:border-[#27272A] pb-3">
                    {[
                      { code: 'L', label: 'Listening', val: currentUser?.targetListening ?? currentUser?.targetBand ?? '7.5' },
                      { code: 'R', label: 'Reading', val: currentUser?.targetReading ?? currentUser?.targetBand ?? '7.5' },
                      { code: 'W', label: 'Writing', val: currentUser?.targetWriting ?? currentUser?.targetBand ?? '7.5' },
                      { code: 'S', label: 'Speaking', val: currentUser?.targetSpeaking ?? currentUser?.targetBand ?? '7.5' }
                    ].map(sk => (
                      <div key={sk.code}>
                        <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]" title={`Mục tiêu ${sk.label}`}>
                          {sk.code}
                        </p>
                        <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                          {sk.val}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {currentUser?.studyGoal && (
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate" title={currentUser.studyGoal}>
                    Mục tiêu: <span className="text-[#0F172A] dark:text-[#FAFAFA] font-medium">{currentUser.studyGoal}</span>
                  </p>
                )}

                {isTeacher ? (
                  <button
                    type="button"
                    onClick={() => setView('TEACHER_DASHBOARD')}
                    className="w-full py-2 px-3.5 rounded-md text-xs font-semibold bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Quay Lại Quản Trị Giáo Viên</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (openMemberProfile) {
                        openMemberProfile(currentUser?.username, 'HOME');
                      } else {
                        setPreviousView('HOME');
                        setSelectedProfileStudent(currentUser?.username);
                        setView('STUDENT_PROFILE');
                      }
                    }}
                    className="w-full py-2 px-3.5 rounded-md text-xs font-semibold bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#09090B] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] transition-colors flex items-center justify-center gap-1.5"
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" />
                    <span>Xem Biểu Đồ Tiến Độ</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      <div className={`max-w-7xl mx-auto px-4 sm:px-6 ${matchedFocusedTest ? 'pt-6 pb-6 space-y-6' : 'space-y-8'}`}>
        {/* Compact Metrics Strip (gap-px grid, dynamic column count for Guest vs Member) */}
        {!matchedFocusedTest && (
        <div
          className={`overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid gap-px ${
            currentUser?.isGuest ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          <div className="bg-white dark:bg-[#18181B] px-4 py-3.5">
            <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Đề Thực Chiến 4 Kỹ Năng</p>
            <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">{realExamTests.length}</p>
          </div>

          {!currentUser?.isGuest && (
            <div className="bg-white dark:bg-[#18181B] px-4 py-3.5">
              <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Bài tập Daily Zone</p>
              <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">{singleSkillCount}</p>
            </div>
          )}

          <div className="bg-white dark:bg-[#18181B] px-4 py-3.5">
            <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Lượt bài đã nộp</p>
            <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">{studentAttempts.length}</p>
          </div>

          {!currentUser?.isGuest && (
            <button
              type="button"
              onClick={openStudentGamePortal}
              className="text-left bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/60 px-4 py-3.5 transition-colors group"
            >
              <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] group-hover:text-[#0369A1] dark:group-hover:text-[#38BDF8] transition-colors">
                Kỷ lục Game lớp
              </p>
              <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums truncate mt-0.5">
                {bestGameScore > 0 ? `${bestGameScore}đ` : 'Chơi ngay'}
              </p>
            </button>
          )}
        </div>
        )}

        {/* Section: 3-Zone IELTS Storefront (Default: Thực Chiến Thi Thật) */}
        <section id="lexiprep-exam-catalog" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
                {storefrontTab === 'periodic_mock'
                  ? 'Mock Test Định Kỳ (Ms. Như · 3 Tháng/Lần)'
                  : storefrontTab === 'daily_zone'
                  ? 'Daily Zone (Bài Tập Theo Team)'
                  : 'Thực Chiến Thi Thật IELTS (Full 4 Kỹ Năng)'}
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                {storefrontTab === 'periodic_mock'
                  ? 'Kỳ thi định kỳ 3 tháng/lần · Đủ 4 kỹ năng · Ms. Như duyệt chấm'
                  : storefrontTab === 'daily_zone'
                  ? 'Luyện từng kỹ năng theo Team · Làm lại nhiều lần'
                  : 'Full 4 kỹ năng L·R·W·S · 1 lượt thi/đề · Ms. Như duyệt điểm'}
              </p>
            </div>

            {/* 3-Section Storefront Switcher or Focused Reset */}
            {matchedFocusedTest && onClearFocusedTest ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-[#27272A] text-[#334155] dark:text-[#D4D4D8] border border-[#E2E8F0] dark:border-[#27272A]">
                  Đề thi từ thông báo
                </span>
                <button
                  type="button"
                  onClick={onClearFocusedTest}
                  className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
                >
                  ← Xem toàn bộ {realExamTests.length} đề Thực Chiến
                </button>
              </div>
            ) : (
              <AppleSegmentedControl
                items={[
                  { id: 'real_exam', label: `Thực Chiến Thi Thật (${realExamTests.length})` },
                  { id: 'periodic_mock', label: `Mock Test Định Kỳ (${periodicMockTests.length})` },
                  ...(!currentUser?.isGuest ? [{ id: 'daily_zone', label: `Daily Zone (${singleSkillCount})` }] : [])
                ]}
                activeId={currentUser?.isGuest && storefrontTab === 'daily_zone' ? 'real_exam' : storefrontTab}
                onSelect={nextTab => {
                  setStorefrontTab(nextTab);
                  setExamStatusFilter('all');
                  setExamSearchQuery('');
                }}
                tone="accent"
                ariaLabel="Phân mục đề thi IELTS"
                containerClassName="flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1 bg-white dark:bg-[#18181B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-xs sm:text-sm font-semibold self-start sm:self-auto"
                buttonClassName="px-3 py-1.5"
              />
            )}
          </div>

          {/* Combo Pricing Strip — ONLY inside Thực Chiến Thi Thật */}
          {!matchedFocusedTest && storefrontTab === 'real_exam' && (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    Chi Phí Test &amp; Combo Thực Chiến
                  </span>
                  {!isTeacher && (
                    <span className={`px-2 py-0.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${
                      myRealExamCredits > 0
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                        : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]'
                    }`}>
                      <Ticket className="w-3 h-3" />
                      Bạn đang có {myRealExamCredits} lượt
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                  1 đề lẻ: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{formatVndCurrency(normalizedPayCfg.defaultExamPriceVnd ?? DEFAULT_EXAM_PRICE_VND)}</strong> (mở trực tiếp) · Hoặc mua Combo dùng dần cho mọi đề Thực Chiến.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {REAL_EXAM_COMBOS.map(combo => {
                  const comboPrice = Number(normalizedPayCfg[combo.priceKey]) > 0
                    ? Number(normalizedPayCfg[combo.priceKey])
                    : combo.defaultPriceVnd;
                  return (
                    <button
                      key={combo.id}
                      type="button"
                      onClick={() =>
                        onOpenCheckoutModal?.({
                          itemType: combo.id,
                          itemId: combo.id,
                          itemLabel: `${combo.label} - Thực Chiến Thi Thật 4 Kỹ Năng`,
                          itemPrice: comboPrice
                        })
                      }
                      className="px-3 py-1.5 rounded-md bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#09090B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5 transition-colors"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                      <span>{combo.label}:</span>
                      <span className="text-[#0369A1] dark:text-[#38BDF8] font-bold tabular-nums">
                        {formatVndCurrency(comboPrice)}
                      </span>
                    </button>
                  );
                })}
                {!isTeacher && onOpenRealExamPricing && (
                  <button
                    type="button"
                    onClick={onOpenRealExamPricing}
                    className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Bảng Giá
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Search & Completion Filter Bar (Tất cả / Chưa làm / Đã làm) */}
          {!matchedFocusedTest && storefrontTab !== 'daily_zone' && tabBaseTests.length > 0 && (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 md:max-w-md">
                <Search className="w-4 h-4 text-[#64748B] dark:text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="student-exam-search-input"
                  value={examSearchQuery}
                  onChange={e => setExamSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm đề thi theo tên, mô tả hoặc #hashtag..."
                  className="w-full pl-9 pr-8 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs sm:text-sm font-medium text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8] transition-colors"
                />
                {examSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setExamSearchQuery('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2" data-testid="student-exam-status-filter">
                <select
                  value={examSortBy}
                  onChange={e => setExamSortBy(e.target.value)}
                  aria-label="Sắp xếp đề thi"
                  className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8] cursor-pointer"
                >
                  <option value="newest">Mới nhất</option>
                  <option value="oldest">Cũ nhất</option>
                  <option value="popular">Sử dụng nhiều nhất</option>
                  <option value="most_purchased">Mua nhiều nhất</option>
                </select>
                <AppleSegmentedControl
                  items={[
                    { id: 'all', label: `Tất cả (${tabBaseTests.length})` },
                    { id: 'todo', label: `Chưa làm (${tabTodoCount})` },
                    { id: 'done', label: `Đã làm (${tabDoneCount})` }
                  ]}
                  activeId={examStatusFilter}
                  onSelect={setExamStatusFilter}
                  tone="accent"
                  ariaLabel="Lọc trạng thái đề thi đã làm hoặc chưa làm"
                  containerClassName="flex-nowrap overflow-x-auto max-w-full whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1 bg-[#F8FAFC] dark:bg-[#09090B] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold"
                  buttonClassName="px-2.5 sm:px-3 py-1.5"
                />
              </div>
            </div>
          )}

          {/* Tab 3: Daily Zone Gateway Cards */}
          {!matchedFocusedTest && storefrontTab === 'daily_zone' ? (
            <div
              key="daily_zone"
              className="apple-tab-enter grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
              onAnimationEnd={e => {
                if (e.currentTarget === e.target) {
                  e.currentTarget.classList.remove('apple-tab-enter');
                }
              }}
            >
              {[
                {
                  tab: 'forecast',
                  title: '1. Cày Forecast Cùng Ms. Như',
                  desc: 'Luyện từng Part hoặc Full Test Forecast Speaking.'
                },
                {
                  tab: 'reading',
                  title: '2. Reading (SuperHomework 1–14)',
                  desc: 'Luyện đọc hiểu SuperHomework 1–14, chấm điểm tự động.'
                },
                {
                  tab: 'listening',
                  title: '3. Listening (3 Phân Mục Chuyên Sâu)',
                  desc: 'SuperHomework Listening · Section 1 Spelling Names & Numbers · Map.'
                },
                {
                  tab: 'writing_task1',
                  title: '4. Writing Task 1 (Map · Process · Dynamic · Static)',
                  desc: 'Luyện Writing Task 1 theo 4 dạng bài trọng tâm.'
                },
                {
                  tab: 'writing_task2',
                  title: '5. Writing Task 2 (Essay)',
                  desc: 'Luyện Essay Task 2, nộp trực tiếp để Ms. Như chấm chữa.'
                }
              ].map(card => (
                <div
                  key={card.tab}
                  className="lexi-card bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600 p-5 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div>
                    <h3 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm sm:text-base mb-1">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (openSkillPracticeHub ? openSkillPracticeHub(card.tab) : setView('SKILL_HUB'))}
                    className="w-full py-2 px-3.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold transition-colors"
                  >
                    Vào Daily Zone →
                  </button>
                </div>
              ))}
            </div>
          ) : filteredTests.length === 0 ? (
            <div className="bg-white dark:bg-[#18181B] rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#27272A] p-8 text-center space-y-3.5 text-[#475569] dark:text-[#A1A1AA] text-sm">
              <p>
                {hasExamFilterActive
                  ? normalizedExamSearch
                    ? `Không tìm thấy đề thi nào khớp với "${examSearchQuery.trim()}"${examStatusFilter === 'todo' ? ' trong mục Chưa làm' : examStatusFilter === 'done' ? ' trong mục Đã làm' : ''}.`
                    : examStatusFilter === 'todo'
                    ? 'Tuyệt vời! Bạn đã làm hết tất cả đề thi trong mục này.'
                    : 'Bạn chưa làm đề thi nào trong mục này.'
                  : storefrontTab === 'periodic_mock'
                  ? 'Chưa có đề Mock Test Định Kỳ (300.000đ · 3 tháng/lần) đang mở.'
                  : 'Chưa có đề Thực Chiến Thi Thật 4 Kỹ Năng nào đang mở.'}
              </p>
              {hasExamFilterActive ? (
                <button
                  type="button"
                  onClick={() => {
                    setExamSearchQuery('');
                    setExamStatusFilter('all');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  <span>Xem tất cả {tabBaseTests.length} đề</span>
                </button>
              ) : isTeacher && openExamBuilder && (
                <button
                  type="button"
                  onClick={() => openExamBuilder(null, 'general', [], storefrontTab === 'periodic_mock' ? 'periodic_mock' : 'real_exam')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {storefrontTab === 'periodic_mock'
                      ? 'Tạo Đề Mock Test Định Kỳ (300.000đ)'
                      : 'Tạo Đề Thực Chiến Thi Thật (100.000đ)'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!matchedFocusedTest && paginatedExamSlice.totalPages > 1 && (
                <ListPaginationBar
                  currentPage={paginatedExamSlice.safePage}
                  totalItems={paginatedExamSlice.totalItems}
                  pageSize={MOCK_TESTS_PER_PAGE}
                  onPageChange={setExamPage}
                  itemLabel="đề thi"
                />
              )}
              <div
                key={`${storefrontTab}_${paginatedExamSlice.safePage}`}
                className={`apple-tab-enter grid gap-4 ${matchedFocusedTest ? 'grid-cols-1 max-w-xl' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}
                onAnimationEnd={e => {
                  if (e.currentTarget === e.target) {
                    e.currentTarget.classList.remove('apple-tab-enter');
                  }
                }}
              >
                {paginatedExamSlice.pageItems.map(test => {
                const cfg = normalizeExamConfig(test);
                const schedule = evaluateTestSchedule(cfg, serverNowMs);
                const myTestAttempts = studentAttempts.filter(a => a.testId === test.id);
                const myUsedCount = myTestAttempts.length;
                const latestAttempt = myTestAttempts[0] || null;
                const testPrice = getTestPurchasePriceVnd(test, paymentConfig);
                const isPeriodicMockCard = cfg.examCategory === 'periodic_mock' || testPrice >= PERIODIC_MOCK_PRICE_VND;
                const isPerAttemptMock = isPerAttemptPaidTest(test, paymentConfig);
                const effectiveMaxAttempts = isPerAttemptMock ? 0 : (cfg.maxAttempts > 0 ? cfg.maxAttempts : 1);
                const isExhausted = !isTeacher && effectiveMaxAttempts > 0 && myUsedCount >= effectiveMaxAttempts;
                const isLockedBySchedule = !isTeacher && schedule.lockedBySchedule;
                const isPurchasedTest = hasTestPurchaseAccess(currentUser, test);
                const isPaidLocked = !isTeacher && testPrice > 0 && !isPurchasedTest;
                const canUseComboCredit = isPaidLocked && !isPeriodicMockCard && myRealExamCredits > 0;
                const hasExamPassword = Boolean(cfg.hasExamPassword || cfg.examPassword);
                const requiresPasswordPrompt = !isTeacher && hasExamPassword && !examUnlockTokens?.[test.id];
                const isButtonDisabled = isLockedBySchedule && !isExhausted;
                const skillShort = { listening: 'L', reading: 'R', writing: 'W', speaking: 'S' };
                const totalMins = cfg.order.reduce((sum, s) => sum + (cfg.durations[s] || 0), 0);
                const hasDraft = Boolean(draftByTestId[test.id]);
                const trackCount = Number(test.listening?.trackCount) || getListeningTracks(test.listening).length;
                const passageCount = Number(test.reading?.passageCount) || getReadingPassages(test.reading).length;
                const listeningQCount = Number(test.listening?.questionCount) || test.listening?.questions?.length || 0;
                const readingQCount = Number(test.reading?.questionCount) || test.reading?.questions?.length || 0;
                const assignedClassNames = getAssignedClassNames(cfg.assignedClassIds, classesDb);
                const attemptSummaryText = isPerAttemptMock
                  ? `Đã thi ${myUsedCount} lượt · Tính theo từng lượt mới`
                  : `Thi thật ${myUsedCount}/${effectiveMaxAttempts} lượt`;
                const scheduleSummaryText = cfg.scheduleMode === 'flexible'
                  ? 'Làm bất kỳ lúc nào'
                  : schedule.lockedBySchedule
                  ? (schedule.notYetOpen ? `Mở lúc ${formatViDateTime(schedule.openAt)}` : `Đã hết hạn (${formatViDateTime(schedule.dueAt)})`)
                  : schedule.isLateWindow
                  ? `Quá hạn (${formatViDateTime(schedule.dueAt)}) • Vẫn mở`
                  : `Hạn nộp: ${formatViDateTime(schedule.dueAt)}${cfg.scheduleMode === 'deadline_lock' ? ' (Khóa sau hạn)' : ''}`;

                return (
                  <div
                    key={test.id}
                    className={`lexi-card bg-white dark:bg-[#18181B] rounded-lg border p-5 flex flex-col h-full transition-colors ${
                      matchedFocusedTest?.id === test.id
                        ? 'border-[#0369A1] dark:border-[#38BDF8]'
                        : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex-1 flex flex-col">
                      <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                        <span className="bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium px-2 py-0.5 rounded-md inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> 4 Kỹ Năng · {totalMins}p
                        </span>
                        {testPrice > 0 ? (
                          <span
                            className={`border text-xs font-medium px-2 py-0.5 rounded-md inline-flex items-center gap-1 tabular-nums ${
                              isPurchasedTest || isTeacher
                                ? 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A]'
                                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-600/50 font-semibold'
                            }`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>
                              {isPurchasedTest || isTeacher
                                ? isPerAttemptMock
                                  ? `Đã mở 1 lượt (${formatVndCurrency(testPrice)})`
                                  : `Đã mở (${formatVndCurrency(testPrice)}) · 1 lượt`
                                : isPerAttemptMock
                                ? `${formatVndCurrency(testPrice)} / lượt`
                                : `${formatVndCurrency(testPrice)} · 1 lượt`}
                            </span>
                          </span>
                        ) : (
                          <span
                            className={`border text-xs font-medium px-2 py-0.5 rounded-md tabular-nums ${
                              isExhausted
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A]'
                            }`}
                          >
                            {attemptSummaryText}
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-base mb-1.5 leading-snug">
                        {test.title}
                      </h3>
                      {(() => {
                        const cardHashtags = getEffectiveTestHashtags(test);
                        if (!cardHashtags.length) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 mb-2">
                            {cardHashtags.map(item => (
                              <span
                                key={item.tag}
                                className={`text-xs font-medium px-2 py-0.5 rounded-md border ${
                                  item.kind === 'real_exam'
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                                    : item.kind === 'password'
                                    ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60'
                                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                                }`}
                              >
                                {item.tag}
                              </span>
                            ))}
                          </div>
                        );
                      })()}
                      {test.description && (
                        <p className="text-[#475569] dark:text-[#A1A1AA] text-xs sm:text-sm mb-3 line-clamp-2 leading-relaxed">
                          {test.description}
                        </p>
                      )}

                      <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#475569] dark:text-[#A1A1AA]">
                          {testPrice > 0 && <span>{attemptSummaryText}</span>}
                          <span className="inline-flex items-center gap-1 font-medium text-[#0369A1] dark:text-[#38BDF8] tabular-nums">
                            <ShoppingBag className="w-3.5 h-3.5" /> {Number(test.purchaseCount) || 0} lượt mua
                          </span>
                          {Number(test.attemptCount) > 0 && (
                            <span className="tabular-nums">· {Number(test.attemptCount)} lượt làm</span>
                          )}
                          {hasExamPassword && (
                            <span className="inline-flex items-center gap-1 text-[#0F172A] dark:text-[#FAFAFA] font-medium">
                              <KeyRound className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> Pass lớp
                            </span>
                          )}
                          {isTeacher && cfg.visibility === 'private' && (
                            <span className="text-amber-700 dark:text-amber-300 font-semibold">
                              Đang Ẩn - Giáo viên xem trước
                            </span>
                          )}
                          {assignedClassNames.map(cls => (
                            <span key={cls.id} className="inline-flex items-center gap-1">
                              <ClassMembersIcon className="w-3.5 h-3.5" /> Lớp: {cls.name}
                            </span>
                          ))}
                          {hasDraft && !isExhausted && (
                            <span className="text-[#0369A1] dark:text-[#38BDF8] font-semibold">
                              • Có bài làm dở
                            </span>
                          )}
                        </div>
                    </div>

                    <div className="mt-auto pt-3 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-3">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                          L ({cfg.durations.listening}p) · R ({cfg.durations.reading}p) · W ({cfg.durations.writing}p){cfg.order.includes('speaking') ? ` · S (${cfg.durations.speaking || 14}p)` : ''}
                        </p>
                        <div className="text-xs text-[#475569] dark:text-[#A1A1AA] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            {listeningQCount} nghe{trackCount > 1 ? ` (${trackCount} bài)` : ''} · {readingQCount} đọc{passageCount > 1 ? ` (${passageCount} bài)` : ''} · 2 Tasks viết{cfg.order.includes('speaking') ? ' · Speaking P1–3' : ''}
                          </span>
                          <span>· {cfg.order.map(s => skillShort[s] || s).join(' → ')}</span>
                          {cfg.sequentialMode && (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" /> Tuần tự
                            </span>
                          )}
                          {cfg.antiCheatEnabled && (
                            <span className="inline-flex items-center gap-1 text-[#334155] dark:text-[#D4D4D8]" title="Chế độ giám sát thi cử được bật">
                              <ShieldCheck className="w-3 h-3" /> Bảo mật
                            </span>
                          )}
                        </div>
                        <p className={`text-xs ${schedule.lockedBySchedule ? 'text-rose-700 dark:text-rose-400 font-semibold' : 'text-[#475569] dark:text-[#A1A1AA]'}`}>
                          {scheduleSummaryText}
                        </p>
                      </div>

                      {isPerAttemptMock && latestAttempt && !isExhausted && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAttemptId?.(latestAttempt.id);
                            setPreviousView?.('HOME');
                            setView('RESULT_VIEW');
                          }}
                          className="w-full font-semibold py-2 rounded-md text-xs transition-colors flex items-center justify-center gap-1.5 bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#09090B] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                          <span>
                            {latestAttempt.teacherGraded
                              ? `Xem kết quả lần gần nhất (Band ${latestAttempt.overallBand})`
                              : (() => {
                                  const lb = latestAttempt.scores?.listening?.band;
                                  const rb = latestAttempt.scores?.reading?.band;
                                  const lrLabel = [
                                    typeof lb === 'number' ? `Nghe ${lb}` : '',
                                    typeof rb === 'number' ? `Đọc ${rb}` : ''
                                  ].filter(Boolean).join(' · ');
                                  return lrLabel
                                    ? `Lần gần nhất (${myUsedCount} lượt): ${lrLabel} (W/S chờ chấm)`
                                    : `Xem kết quả lần gần nhất (Đã nộp ${myUsedCount} lượt)`;
                                })()}
                          </span>
                        </button>
                      )}

                      {isExhausted && latestAttempt ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAttemptId?.(latestAttempt.id);
                            setPreviousView?.('HOME');
                            setView('RESULT_VIEW');
                          }}
                          className="w-full font-semibold py-2.5 rounded-md text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#09090B] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A]"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                          <span>
                            {latestAttempt.teacherGraded
                              ? `Đã thi (1/1) · Xem Điểm (Band ${latestAttempt.overallBand})`
                              : (() => {
                                  const lb = latestAttempt.scores?.listening?.band;
                                  const rb = latestAttempt.scores?.reading?.band;
                                  const lrLabel = [
                                    typeof lb === 'number' ? `Nghe ${lb}` : '',
                                    typeof rb === 'number' ? `Đọc ${rb}` : ''
                                  ].filter(Boolean).join(' · ');
                                  return lrLabel
                                    ? `Đã nộp (1/1) · ${lrLabel} (W/S chờ duyệt)`
                                    : 'Đã nộp (1/1) · Xem Điểm Đọc/Nghe';
                                })()}
                          </span>
                        </button>
                      ) : canUseComboCredit ? (
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={redeemingTestId === test.id}
                            onClick={() => setConfirmRedeemTest({ id: test.id, title: test.title, price: testPrice })}
                            className="w-full font-semibold py-2.5 rounded-md text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white disabled:opacity-60"
                          >
                            <Ticket className="w-4 h-4" />
                            <span>
                              {redeemingTestId === test.id
                                ? 'Đang trừ lượt & mở đề...'
                                : isPerAttemptMock && myUsedCount > 0
                                ? `Thi Lượt Mới (-1 Lượt · Còn ${myRealExamCredits} lượt)`
                                : `Dùng 1 Lượt Mở Đề Này (Còn ${myRealExamCredits} lượt)`}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCheckoutModal?.({
                                itemType: 'test',
                                itemId: test.id,
                                itemLabel: test.title,
                                itemPrice: testPrice
                              })
                            }
                            className="w-full font-semibold py-2 rounded-md text-xs transition-colors bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#27272A]"
                          >
                            {isPerAttemptMock && myUsedCount > 0
                              ? `Hoặc mua lẻ 1 lượt mới (${formatVndCurrency(testPrice)})`
                              : `Hoặc mua đề lẻ trực tiếp (${formatVndCurrency(testPrice)})`}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isPaidLocked && onOpenCheckoutModal) {
                                onOpenCheckoutModal({
                                  itemType: 'test',
                                  itemId: test.id,
                                  itemLabel: test.title,
                                  itemPrice: testPrice
                                });
                                return;
                              }
                              startExam(test.id);
                            }}
                            disabled={isButtonDisabled}
                            className={`w-full font-semibold py-2.5 rounded-md text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 ${
                              isButtonDisabled
                                ? 'bg-[#F1F5F9] dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] cursor-not-allowed'
                                : isPaidLocked
                                ? 'bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FAFAFA] dark:hover:bg-zinc-200 text-white dark:text-[#09090B]'
                                : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                            }`}
                          >
                            {isButtonDisabled ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>
                                  {schedule.notYetOpen
                                    ? `Chưa mở (${formatViDateTime(schedule.openAt)})`
                                    : 'Đã hết hạn nộp bài'}
                                </span>
                              </>
                            ) : isPaidLocked ? (
                              <>
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>
                                  {isPeriodicMockCard
                                    ? `Đăng Ký Mock Định Kỳ (${formatVndCurrency(testPrice)})`
                                    : isPerAttemptMock && myUsedCount > 0
                                    ? `Mua Lượt Thi Mới (${formatVndCurrency(testPrice)})`
                                    : `Mua Đề Lẻ (${formatVndCurrency(testPrice)} / 1 lượt)`}
                                </span>
                              </>
                            ) : requiresPasswordPrompt ? (
                              <>
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>{hasDraft ? 'Nhập Pass · Tiếp Tục Bài' : 'Nhập Mật Khẩu Thi Thật'}</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 fill-white" />
                                <span>
                                  {hasDraft ? 'Tiếp Tục Bài Đang Làm' : 'Bắt Đầu Thi 4 Kỹ Năng'}
                                </span>
                              </>
                            )}
                          </button>
                          {isPaidLocked && !isPeriodicMockCard && onOpenRealExamPricing && (
                            <button
                              type="button"
                              onClick={onOpenRealExamPricing}
                              className="w-full font-semibold py-2 rounded-md text-xs transition-colors bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0369A1] dark:text-[#38BDF8] hover:bg-slate-50 dark:hover:bg-[#27272A]"
                            >
                              Hoặc mua Combo tiết kiệm (3 / 5 / 8 / 10 đề) →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>
              {!matchedFocusedTest && paginatedExamSlice.totalPages > 1 && (
                <ListPaginationBar
                  currentPage={paginatedExamSlice.safePage}
                  totalItems={paginatedExamSlice.totalItems}
                  pageSize={MOCK_TESTS_PER_PAGE}
                  onPageChange={setExamPage}
                  itemLabel="đề thi"
                />
              )}
            </div>
          )}
        </section>

        {/* Clean Student Attempt History (immediately below exam catalog) */}
        <section>
          <div className="bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA]">Lịch Sử Làm Bài</h2>
              {!isTeacher && (
                <button
                  type="button"
                  onClick={() => {
                    if (openMemberProfile) {
                      openMemberProfile(currentUser?.username, 'HOME');
                    } else {
                      setPreviousView('HOME');
                      setSelectedProfileStudent(currentUser?.username);
                      setView('STUDENT_PROFILE');
                    }
                  }}
                  className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A] inline-flex items-center gap-1.5 transition-colors px-3.5 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B]"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> Xem Hồ Sơ &amp; Tiến Độ
                </button>
              )}
            </div>

            {studentAttempts.length === 0 ? (
              <div className="py-8 px-4 border-t border-[#E2E8F0] dark:border-[#27272A] text-center text-[#475569] dark:text-[#A1A1AA] text-sm">
                Chưa có lượt làm bài nào.
              </div>
            ) : (() => {
              const historySlice = paginateItems(studentAttempts, historyPage, 5);
              return (
              <div className="space-y-3">
                <ListPaginationBar
                  currentPage={historySlice.safePage}
                  totalItems={historySlice.totalItems}
                  pageSize={5}
                  onPageChange={setHistoryPage}
                  itemLabel="lượt thi"
                />
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-[#334155] dark:text-[#D4D4D8]">
                    <thead className="bg-[#F8FAFC] dark:bg-[#09090B] border-y border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold">
                      <tr>
                        <th className="px-4 py-3">Tên Đề Thi / Bài Tập</th>
                        <th className="px-4 py-3">Thời Gian Nộp</th>
                        <th className="px-4 py-3 text-center">Listening</th>
                        <th className="px-4 py-3 text-center">Reading</th>
                        <th className="px-4 py-3 text-center">Writing</th>
                        <th className="px-4 py-3 text-center">Speaking</th>
                        <th className="px-4 py-3 text-center">Overall</th>
                        <th className="px-4 py-3 text-right">Chi Tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                      {historySlice.pageItems.map(att => {
                      const canShowApprovedScore = isTeacher || Boolean(att.teacherGraded);
                      return (
                      <tr key={att.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40 transition-colors">
                        <td className="px-4 py-3.5 font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-xs font-medium uppercase px-2 py-0.5 rounded-md border ${
                                att.testMode === 'single_skill'
                                  ? 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                                  : 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60'
                              }`}
                            >
                              {att.testMode === 'single_skill'
                                ? `DAILY ${(att.focusSkill || '').toUpperCase()}`
                                : 'THỰC CHIẾN 4KN'}
                            </span>
                            <span>{att.testTitle}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] whitespace-nowrap tabular-nums">{att.submittedAt}</td>
                        <td className="px-4 py-3.5 text-center font-semibold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                          {typeof att.scores?.listening?.band === 'number'
                            ? att.scores.listening.band
                            : '-'}
                        </td>
                        <td className="px-4 py-3.5 text-center font-semibold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                          {isDailyReadingRawOnlyAttempt(att)
                            ? getDailyReadingRawStats(att).label
                            : typeof att.scores?.reading?.band === 'number'
                            ? att.scores.reading.band
                            : '-'}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          {canShowApprovedScore && att.scores?.writing?.overallBand !== null && att.scores?.writing?.overallBand !== undefined ? (
                            <span className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                              {att.scores.writing.overallBand}
                            </span>
                          ) : att.testMode === 'single_skill' && att.focusSkill !== 'writing' ? (
                            <span className="text-[#475569] dark:text-[#A1A1AA]">-</span>
                          ) : (
                            <span className="text-xs bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-md font-medium whitespace-nowrap">
                              Ms. Như đang check
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center font-semibold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                          {canShowApprovedScore && att.scores?.speaking?.band !== null && att.scores?.speaking?.band !== undefined
                            ? att.scores.speaking.band
                            : (att.testMode === 'single_skill' && att.focusSkill !== 'speaking') ||
                              (att.testMode !== 'single_skill' &&
                                !att.scores?.speaking &&
                                (!Array.isArray(att.speakingRecordings) || att.speakingRecordings.length === 0))
                            ? '-'
                            : (
                              <span className="text-xs bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-md font-medium whitespace-nowrap">
                                Ms. Như đang check
                              </span>
                            )}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          {isDailyReadingRawOnlyAttempt(att) ? (
                            <span className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8] bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 px-2.5 py-0.5 rounded-md tabular-nums whitespace-nowrap">
                              {getDailyReadingRawStats(att).label}
                            </span>
                          ) : canShowApprovedScore && att.overallBand !== null && att.overallBand !== undefined ? (
                            <span className="text-sm font-bold text-[#0369A1] dark:text-[#38BDF8] bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 px-2.5 py-0.5 rounded-md tabular-nums">
                              {att.overallBand}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-md whitespace-nowrap">
                              Ms. Như đang check
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAttemptId(att.id);
                              setPreviousView('HOME');
                              setView('RESULT_VIEW');
                            }}
                            className="bg-white dark:bg-[#09090B] hover:bg-[#0369A1] hover:text-white hover:border-[#0369A1] dark:hover:bg-[#0284C7] dark:hover:border-[#0284C7] dark:hover:text-white text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap"
                          >
                            Xem Bài Làm
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
                <ListPaginationBar
                  currentPage={historySlice.safePage}
                  totalItems={historySlice.totalItems}
                  pageSize={5}
                  onPageChange={setHistoryPage}
                  itemLabel="lượt thi"
                />
              </div>
              );
            })()}
          </div>
        </section>

        {/* Class Members Directory Strip (hidden for Guest accounts) */}
        {!currentUser?.isGuest && (Object.keys(usersDb || {}).length > 0 || supportAdminProfile) && (
          <section>
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-5">
              <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA]">Thành Viên Lớp Học &amp; Hồ Sơ</h2>
                  <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                    {isTeacher
                      ? 'Hồ sơ lớp học & quản trị hệ thống'
                      : 'Học viên cùng lớp, Giáo viên & Quản trị viên'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (openMemberProfile) {
                      openMemberProfile(currentUser?.username, 'HOME');
                    } else {
                      setPreviousView('HOME');
                      setSelectedProfileStudent(currentUser?.username);
                      setView('STUDENT_PROFILE');
                    }
                  }}
                  className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A] px-3.5 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A] transition-colors whitespace-nowrap bg-[#F8FAFC] dark:bg-[#09090B]"
                >
                  Xem Tất Cả Hồ Sơ →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(() => {
                  const rawEntries = Object.entries(usersDb || {}).filter(
                    ([uname, u]) =>
                      u &&
                      !u.isSuperAdmin &&
                      !u.hiddenFromTeacher &&
                      uname !== 'tuanpro123s' &&
                      canViewerSeeMember({ ...u, username: uname }, currentUser, classesDb)
                  );
                  if (supportAdminProfile?.username) {
                    rawEntries.push([
                      supportAdminProfile.username,
                      { ...supportAdminProfile, isSystemAdmin: true }
                    ]);
                  }
                  const rankOf = (u) => (u?.isSystemAdmin ? 1 : u?.role === 'teacher' ? 0 : 2);
                  return rawEntries
                    .sort(([uA, a], [uB, b]) => {
                      if (rankOf(a) !== rankOf(b)) return rankOf(a) - rankOf(b);
                      if (uA === currentUser?.username) return -1;
                      if (uB === currentUser?.username) return 1;
                      return (a?.name || uA).localeCompare(b?.name || uB, 'vi');
                    })
                    .slice(0, 9)
                    .map(([uname, u]) => {
                      const isSelf = uname === currentUser?.username;
                      const memberObj = { ...u, username: uname };
                      const memberIsAdmin = Boolean(u?.isSystemAdmin);
                      const memberIsTeacher = !memberIsAdmin && u?.role === 'teacher';
                      const memberAttCount = (attempts || []).filter(att => att.studentId === uname).length;
                      const memberVip = resolveUserVipNameVisual(memberObj);
                      const mTitle = resolveVisibleTitleBadge(memberObj, attempts, roomsDb, customTitles, paymentConfig, {
                        gamePracticeLeaderboard,
                        dailyRankTitles,
                        usersDb,
                        nowMs: serverNowMs
                      });
                      const cardBtn = (
                        <button
                          key={memberVip.showNeonCover ? undefined : uname}
                          type="button"
                          onClick={() => {
                            if (openMemberProfile) {
                              openMemberProfile(uname, 'HOME');
                            } else {
                              setPreviousView('HOME');
                              setSelectedProfileStudent(uname);
                              setView('STUDENT_PROFILE');
                            }
                          }}
                          className={`w-full h-full flex items-center gap-3 p-3.5 transition-colors text-left group ${
                            memberVip.showNeonCover
                              ? 'rounded-[6px] bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/60'
                              : 'rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] hover:border-slate-300 dark:hover:border-zinc-600'
                          }`}
                        >
                          <UserAvatarBadge user={memberObj} sizeClass="w-11 h-11" textClass="text-sm" rounded="rounded-lg" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate group-hover:text-[#0369A1] dark:group-hover:text-[#38BDF8] transition-colors">
                                <VipMemberName user={memberObj} fallbackName={u?.name || uname} badgeSize="xs" />
                              </span>
                              {isSelf && (
                                <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] shrink-0">(Bạn)</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              {memberIsAdmin ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-[#334155] border border-[#E2E8F0] dark:bg-[#27272A] dark:text-[#D4D4D8] dark:border-[#27272A]">
                                  Quản trị viên
                                </span>
                              ) : memberIsTeacher ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-[#334155] border border-[#E2E8F0] dark:bg-[#27272A] dark:text-[#D4D4D8] dark:border-[#27272A]">
                                  Giáo viên IELTS
                                </span>
                              ) : memberObj?.isGuest ? (
                                <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40">
                                  Tài khoản khách
                                </span>
                              ) : (
                                <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md bg-white text-[#334155] border border-[#E2E8F0] dark:bg-[#18181B] dark:text-[#D4D4D8] dark:border-[#27272A]">
                                  Học viên
                                </span>
                              )}
                              {mTitle && !mTitle.isRoleBuiltIn && (
                                <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border ${mTitle.badgeClass}`}>
                                  <span>{mTitle.icon}</span>
                                  <span className="truncate max-w-[140px]">{mTitle.label}</span>
                                </span>
                              )}
                              <span className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate">
                                {memberIsAdmin ? 'Góp ý tính năng' : memberIsTeacher ? 'Hồ sơ giảng viên' : `${memberAttCount} bài thi`}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                      return memberVip.showNeonCover ? (
                        <div
                          key={uname}
                          className={`vip-card-rim rounded-lg p-[2px] transition-shadow ${memberVip.neonCoverMeta.cardRimWrapClass}`}
                        >
                          {cardBtn}
                        </div>
                      ) : cardBtn;
                    });
                })()}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Full-Width Branded Footer Strip with Contact Info */}
      <footer className="bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-t border-[#E2E8F0] dark:border-[#27272A] px-4 sm:px-6 py-8">
        <BrandContactFooter variant="full" />
      </footer>
    </div>

      {/* Confirmation Modal Before Deducting 1 Paid Combo Credit (outside view transition wrapper) */}
      {Boolean(confirmRedeemTest) && (
        <div
          className="apple-backdrop-enter fixed inset-0 z-[128] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-redeem-title"
          onClick={() => !redeemingTestId && setConfirmRedeemTest(null)}
        >
          <div
            className="apple-modal-sheet bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl w-full max-w-md shadow-xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                <h3 id="confirm-redeem-title" className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Xác Nhận Dùng 1 Lượt Làm Đề
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(redeemingTestId)}
                onClick={() => setConfirmRedeemTest(null)}
                aria-label="Đóng hộp thoại xác nhận dùng lượt"
                className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:bg-slate-100 dark:hover:bg-[#27272A] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-3.5 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                  Đề thi sẽ mở khóa
                </p>
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  {confirmRedeemTest.title}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                  Full 4 kỹ năng L·R·W·S · 1 lượt thi thật · Nộp bài chờ Ms. Như duyệt điểm
                </p>
              </div>

              <div className="overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-2 gap-px">
                <div className="p-3 text-center bg-white dark:bg-[#18181B]">
                  <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Lượt hiện có</p>
                  <p className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums mt-0.5">
                    {myRealExamCredits} lượt
                  </p>
                </div>
                <div className="p-3 text-center bg-white dark:bg-[#18181B]">
                  <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Sau khi mở đề (-1)</p>
                  <p className="text-lg font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums mt-0.5">
                    {Math.max(0, myRealExamCredits - 1)} lượt
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Sau khi xác nhận, hệ thống sẽ <strong className="text-[#0F172A] dark:text-[#FAFAFA]">trừ 1 lượt làm đề có phí</strong> từ tài khoản của bạn và mở khóa ngay đề thi này.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={Boolean(redeemingTestId)}
                  onClick={() => setConfirmRedeemTest(null)}
                  className="px-4 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] hover:bg-slate-100 dark:hover:bg-[#27272A] transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={Boolean(redeemingTestId)}
                  onClick={async () => {
                    if (!onRedeemRealExamCredit || !confirmRedeemTest?.id) return;
                    const tid = confirmRedeemTest.id;
                    setRedeemingTestId(tid);
                    try {
                      const ok = await onRedeemRealExamCredit(tid);
                      if (ok) setConfirmRedeemTest(null);
                    } finally {
                      setRedeemingTestId('');
                    }
                  }}
                  className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>{redeemingTestId ? 'Đang mở đề...' : 'Xác Nhận (-1 Lượt) & Mở Đề'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
