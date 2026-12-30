import { useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart2,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock,
  Copy,
  Crown,
  Edit,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Gamepad2,
  Globe,
  GraduationCap,
  Headphones,
  Heart,
  History,
  Key,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Mic,
  Palette,
  PenTool,
  Phone,
  Play,
  QrCode,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  Unlock,
  Upload,
  UserCheck,
  Users,
  X,
  Crop
} from 'lucide-react';
import { BRAND_INFO } from '../constants/brandInfo';
import { canViewerSeeMember, formatDurationVi, normalizeExamConfig } from '../constants/seedData';
import {
  computeStudentProfileStats,
  countExtensionCheatSignals,
  getDailyReadingRawStats,
  getRiskAssessment,
  isDailyReadingRawOnlyAttempt,
  readImageFileAsDataUrl
} from '../utils/examHelpers';
import ImageCropperModal from '../components/modals/ImageCropperModal';
import {
  AIEO_VIP_PRICE_VND,
  AVATAR_FRAMES,
  DEFAULT_EXAM_PRICE_VND,
  EXAM_PURCHASE_TIERS,
  MIN_DONATE_AMOUNT_VND,
  PROFILE_BANNERS,
  REAL_EXAM_COMBOS,
  VIP_NAME_COLORS,
  VIP_NEON_COVER_THEMES,
  buildVietQrImageUrl,
  formatRemainingSubscriptionText,
  formatVndCurrency,
  getNextExamPurchaseTier,
  getProfileBannerById,
  getPurchasedExamCount,
  getRealExamCredits,
  hasActiveAieoVip,
  hasCustomCoverPermission,
  hasUnlockedAvatarFrame,
  isStaffOrAdminUser,
  isSyncMediaUrl,
  normalizePaymentConfig,
  resolveEffectiveAvatarFrameId,
  resolveEffectiveProfileCoverUrl,
  resolveEffectiveUserAvatarUrl,
  resolveExamPurchaseTier,
  resolveStudentTitleSummary,
  resolveUserVipNameVisual,
  resolveVisibleTitleBadge
} from '../constants/profileCustomization';
import CoverCheckoutModal from '../components/modals/CoverCheckoutModal';
import ExamTierGuideModal from '../components/common/ExamTierGuideModal';
import ListPaginationBar, { paginateItems } from '../components/common/ListPaginationBar';
import UserAvatarBadge from '../components/common/UserAvatarBadge';
import VipMemberName from '../components/common/VipMemberName';
import StudentQuestionTypeWeaknessCard from '../components/profile/StudentQuestionTypeWeaknessCard';
import StudentSrsVocabCard from '../components/profile/StudentSrsVocabCard';

export default function StudentProfile({
  adminFeedbacks = [],
  adminPaymentHistory = [],
  myPaymentTransactions = [],
  attempts = [],
  classesDb = {},
  currentRoomPin,
  currentUser,
  customTitles = [],
  dailyRankTitles = null,
  dispatchSyncAction,
  gamePracticeLeaderboard = [],
  handleTeacherOpenLobby,
  handleUpdateUserProfileFields,
  onGrantUserTitles,
  onNavigateAfterPurchase = null,
  onOpenAccountSecurity,
  onOpenAdminTitleManager,
  onOpenRealExamPricing = null,
  onPullSync = null,
  onRequestCoverUnlock = null,
  onToggleUserCoverUnlock = null,
  onToggleUserSubscription = null,
  openStudentGamePortal,
  paymentConfig = null,
  previousView,
  roomsDb = {},
  selectedProfileStudent,
  serverClockOffsetMs = 0,
  setEditingTargetUser,
  setPreviousView,
  setSelectedAttemptId,
  setSelectedProfileStudent,
  setShowAvatarModal,
  setTeacherNotes,
  setTempNoteText,
  setView,
  showToast,
  startExam,
  supportAdminProfile = null,
  teacherNotes = {},
  tempNoteText,
  tests = [],
  usersDb = {}
}) {
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState('all');
  const [showMemberDirectoryPopup, setShowMemberDirectoryPopup] = useState(false);
  const memberDirectoryRef = useRef(null);

  useEffect(() => {
    if (!showMemberDirectoryPopup) return undefined;
    const handleOutside = (e) => {
      if (memberDirectoryRef.current && !memberDirectoryRef.current.contains(e.target)) {
        setShowMemberDirectoryPopup(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setShowMemberDirectoryPopup(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showMemberDirectoryPopup]);
  const [fbCategory, setFbCategory] = useState('feature');
  const [fbContent, setFbContent] = useState('');
  const [fbPrivate, setFbPrivate] = useState(false);
  const [fbStatusFilter, setFbStatusFilter] = useState('all');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [statusDrafts, setStatusDrafts] = useState({});
  const [showTitlesModal, setShowTitlesModal] = useState(false);
  const [titleFilter, setTitleFilter] = useState('all');
  const [profileHistoryPage, setProfileHistoryPage] = useState(1);
  const [attemptModeFilter, setAttemptModeFilter] = useState('all');
  const [showAllTimelineCards, setShowAllTimelineCards] = useState(false);
  const [myTxPage, setMyTxPage] = useState(1);
  const [donateAmount, setDonateAmount] = useState(MIN_DONATE_AMOUNT_VND);
  const [isCustomDonateMode, setIsCustomDonateMode] = useState(true);
  const [customDonateInput, setCustomDonateInput] = useState(MIN_DONATE_AMOUNT_VND.toLocaleString('vi-VN'));
  const [qrDonateAmount, setQrDonateAmount] = useState(MIN_DONATE_AMOUNT_VND);
  const [donateNote, setDonateNote] = useState('');
  const [reportingDonate, setReportingDonate] = useState(false);
  const [paymentHistoryFilter, setPaymentHistoryFilter] = useState('all');
  const [busyTxId, setBusyTxId] = useState('');
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [isRedeemingVoucher, setIsRedeemingVoucher] = useState(false);
  useEffect(() => {
    const safeForQr = Math.max(MIN_DONATE_AMOUNT_VND, Number(donateAmount) || 0);
    const timer = setTimeout(() => {
      setQrDonateAmount(safeForQr);
    }, isCustomDonateMode ? 350 : 0);
    return () => clearTimeout(timer);
  }, [donateAmount, isCustomDonateMode]);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  const [showExamTierGuideModal, setShowExamTierGuideModal] = useState(false);
  const [checkoutModalState, setCheckoutModalState] = useState(null);
  const [isSavingProfileTheme, setIsSavingProfileTheme] = useState(false);
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [replyingFeedbackId, setReplyingFeedbackId] = useState('');
  const [isTogglingCoverUnlock, setIsTogglingCoverUnlock] = useState(false);
  const [isTogglingSubscription, setIsTogglingSubscription] = useState(false);
  const [coverCropSource, setCoverCropSource] = useState('');
  const [customDraft, setCustomDraft] = useState({
    profileBannerId: 'ocean',
    profileCoverUrl: '',
    avatarFrameId: 'none',
    studyGoal: '',
    equippedTitleId: 'newbie',
    showTitleBadge: true,
    showExamTierBadge: true,
    vipRedNameEnabled: true,
    vipNameColor: 'crimson'
  });

  const safeUsersDb = usersDb && typeof usersDb === 'object' ? usersDb : {};
  const safeAttempts = (Array.isArray(attempts) ? attempts : []).filter(Boolean);
  const safeTests = (Array.isArray(tests) ? tests : []).filter(Boolean);
  const safeAdminFeedbacks = (Array.isArray(adminFeedbacks) ? adminFeedbacks : []).filter(Boolean);
  const isTeacherViewer = currentUser?.role === 'teacher';
  const fallbackUsername = currentUser?.username || Object.keys(safeUsersDb)[0] || supportAdminProfile?.username || 'teacher_ielts';
  const requestedUsername = selectedProfileStudent || fallbackUsername;
  const resolvedMember =
    safeUsersDb[requestedUsername] ||
    (supportAdminProfile?.username === requestedUsername ? supportAdminProfile : null) ||
    Object.values(safeUsersDb)[0] ||
    supportAdminProfile;
  const activeUsername = resolvedMember?.username || requestedUsername;
  const student = resolvedMember || {
    username: activeUsername,
    name: activeUsername,
    role: 'student',
    targetBand: 7.5,
    joinedDate: '2026-02-01'
  };

  const isTargetSystemAdmin = Boolean(
    student.isSystemAdmin || student.isSuperAdmin || student.username === 'tuanpro123s'
  );
  const isTargetTeacher = !isTargetSystemAdmin && student.role === 'teacher';
  const isSelf = student.username === currentUser?.username;
  const isViewerSuperAdmin = Boolean(currentUser?.isSuperAdmin);
  const isTargetSuperAdmin = Boolean(student.isSuperAdmin || student.username === 'tuanpro123s');
  const canEditTargetInfo = isTargetSuperAdmin
    ? isViewerSuperAdmin
    : (isSelf || isTeacherViewer);
  const canInspectAttemptDetails = isTeacherViewer || isSelf;
  const canSeeTeacherNotes = isTeacherViewer || isSelf;
  const titleExtraOpts = {
    gamePracticeLeaderboard,
    dailyRankTitles,
    usersDb,
    nowMs: Date.now() + serverClockOffsetMs,
    hideAdminPrivilegeText: !isViewerSuperAdmin
  };
  const titleSummary = resolveStudentTitleSummary(student, attempts, roomsDb, customTitles, paymentConfig, titleExtraOpts);
  const visibleTitle = resolveVisibleTitleBadge(student, attempts, roomsDb, customTitles, paymentConfig, titleExtraOpts);
  const viewerUnlockedTitleIdSet = (() => {
    if (isViewerSuperAdmin) return null;
    if (isSelf) return new Set(titleSummary?.unlockedIds || []);
    if (!currentUser?.username) return new Set();
    const viewerSummary = resolveStudentTitleSummary(
      currentUser,
      attempts,
      roomsDb,
      customTitles,
      paymentConfig,
      titleExtraOpts
    );
    return new Set(viewerSummary?.unlockedIds || []);
  })();
  const heroBanner = getProfileBannerById(student.profileBannerId);
  const studentHasCoverPermission = hasCustomCoverPermission(student);
  const studentHasAieoVip = hasActiveAieoVip(student);
  const studentRealExamCredits = getRealExamCredits(student);
  const vipVisual = resolveUserVipNameVisual(student);
  const canUseCustomCover = canEditTargetInfo && (isTeacherViewer || studentHasCoverPermission);
  const normalizedPayCfg = normalizePaymentConfig(paymentConfig || {});
  const unlockPriceLabel = formatVndCurrency(normalizedPayCfg.coverUnlockPrice);
  const aieoVipPriceLabel = formatVndCurrency(normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND);
  const singleExamPriceLabel = formatVndCurrency(normalizedPayCfg.defaultExamPriceVnd ?? DEFAULT_EXAM_PRICE_VND);
  const combo3PriceLabel = formatVndCurrency(normalizedPayCfg.realExamCombo3Price ?? REAL_EXAM_COMBOS[0]?.defaultPriceVnd ?? 249000);
  const combo5PriceLabel = formatVndCurrency(normalizedPayCfg.realExamCombo5Price ?? REAL_EXAM_COMBOS[1]?.defaultPriceVnd ?? 399000);
  const combo8PriceLabel = formatVndCurrency(
    normalizedPayCfg.realExamCombo8Price ?? REAL_EXAM_COMBOS.find(c => c.credits === 8)?.defaultPriceVnd ?? 599000
  );
  const combo10PriceLabel = formatVndCurrency(
    normalizedPayCfg.realExamCombo10Price ?? REAL_EXAM_COMBOS.find(c => c.credits === 10)?.defaultPriceVnd ?? 699000
  );
  const studentIsStaff = isStaffOrAdminUser(student);
  const canUseVipNameAndFrame = studentHasAieoVip || studentIsStaff;
  const studentPurchasedCount = getPurchasedExamCount(student);
  const studentPurchaseTier = resolveExamPurchaseTier(student);
  const studentNextTier = getNextExamPurchaseTier(student);
  const coverRemainingText = student.customCoverExpiresAt > Date.now()
    ? formatRemainingSubscriptionText(student.customCoverExpiresAt)
    : '';
  const aieoVipRemainingText = student.aieoVipExpiresAt > Date.now()
    ? formatRemainingSubscriptionText(student.aieoVipExpiresAt)
    : '';
  const effectiveProfileCoverUrl = resolveEffectiveProfileCoverUrl(student);
  const effectiveStudentAvatarUrl = resolveEffectiveUserAvatarUrl(student);
  const effectiveStudentFrameId = resolveEffectiveAvatarFrameId(student);
  const hasCustomCover = Boolean(
    effectiveProfileCoverUrl &&
    (effectiveProfileCoverUrl.startsWith('data:image/') || effectiveProfileCoverUrl.startsWith('https://') || isSyncMediaUrl(effectiveProfileCoverUrl))
  );

  const openCustomizeModal = () => {
    setCustomDraft({
      profileBannerId: student.profileBannerId || 'ocean',
      profileCoverUrl: effectiveProfileCoverUrl,
      avatarFrameId: effectiveStudentFrameId,
      studyGoal: student.studyGoal || '',
      equippedTitleId: student.equippedTitleId || titleSummary?.title?.id || 'newbie',
      showTitleBadge: student.showTitleBadge !== false,
      showExamTierBadge: student.showExamTierBadge !== false,
      vipRedNameEnabled: vipVisual.showNameColor,
      vipNameColor: vipVisual.nameColorValue || 'crimson'
    });
    setShowCustomizeModal(true);
  };

  const baseMembers = Object.values(safeUsersDb).filter(u => {
    if (!u) return false;
    if (isViewerSuperAdmin) return !u.isSuperAdmin && !u.hiddenFromTeacher && u.username !== 'tuanpro123s';
    return !u.isSuperAdmin && !u.hiddenFromTeacher && u.username !== 'tuanpro123s' && canViewerSeeMember(u, currentUser, classesDb);
  });
  const adminCardMember = supportAdminProfile
    ? {
        ...supportAdminProfile,
        role: 'admin',
        isSystemAdmin: true
      }
    : (safeUsersDb.tuanpro123s
      ? {
          ...safeUsersDb.tuanpro123s,
          role: 'admin',
          isSystemAdmin: true
        }
      : null);

  const allMembers = [...baseMembers, ...(adminCardMember ? [adminCardMember] : [])].sort((a, b) => {
    const rank = u => (u.isSystemAdmin ? 1 : u.role === 'teacher' ? 0 : 2);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.username === currentUser?.username) return -1;
    if (b.username === currentUser?.username) return 1;
    return (a.name || a.username || '').localeCompare(b.name || b.username || '');
  });

  const filteredMembers = allMembers.filter(m => {
    const effectiveRole = m.isSystemAdmin ? 'admin' : m.role === 'teacher' ? 'teacher' : m.isGuest ? 'guest' : 'student';
    if (memberRoleFilter !== 'all' && effectiveRole !== memberRoleFilter) return false;
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (m.name || '').toLowerCase().includes(q) ||
      (m.username || '').toLowerCase().includes(q) ||
      (m.isSystemAdmin && 'quản trị góp ý admin'.includes(q))
    );
  });

  const isAttemptApprovedForViewer = (att) => {
    if (!att) return false;
    if (isTeacherViewer) return true;
    if (att.teacherGraded) return true;
    return att.testMode === 'single_skill' && (att.focusSkill === 'listening' || att.focusSkill === 'reading');
  };

  const studentAttempts = safeAttempts.filter(a => a.studentId === activeUsername);

  // Tách bạch hoàn toàn Thực Chiến / Mock Test (Band chuẩn IELTS) khỏi Daily Zone
  const profileStats = computeStudentProfileStats(studentAttempts, { isTeacherViewer });
  const mockStats = profileStats.mockTest;
  const dailyStats = profileStats.dailyZone;

  const mockOnlyAttempts = studentAttempts.filter(a => a && a.testMode !== 'single_skill');
  const approvedMockOnlyAttempts = mockOnlyAttempts.filter(isAttemptApprovedForViewer);
  // Sort chronologically ascending (oldest to newest) for Mock Test progression timeline & growth highlights
  const chronologicalAttempts = [...mockOnlyAttempts].reverse();
  const latestAttempt = approvedMockOnlyAttempts[0] || mockOnlyAttempts[0] || null;
  const firstAttempt =
    (approvedMockOnlyAttempts.length > 0
      ? approvedMockOnlyAttempts[approvedMockOnlyAttempts.length - 1]
      : chronologicalAttempts[0]) || null;

  const totalAttempts = mockStats.totalAttempts;
  const approvedMockCount = mockStats.approvedCount;
  const highestBand = mockStats.highestBand;
  const bandGrowth = mockStats.bandGrowth;
  const avgListening = mockStats.avgListening;
  const avgReading = mockStats.avgReading;
  const avgWriting = mockStats.avgWriting;
  const avgSpeaking = mockStats.avgSpeaking;
  const overallAvg = mockStats.overallAvg;

  const totalTabSwitches = isTeacherViewer
    ? studentAttempts.reduce((acc, a) => acc + (a.tabSwitchCount || 0), 0)
    : 0;
  const avgTabSwitches = isTeacherViewer && studentAttempts.length > 0
    ? (totalTabSwitches / studentAttempts.length).toFixed(1)
    : 0;

  // Room score for this member
  const room = roomsDb[currentRoomPin] || { players: {} };
  const playerGameRecord = room.players?.[student.username] || room.players?.[student.name];

  // Teacher portfolio stats
  const publicTests = safeTests.filter(t => normalizeExamConfig(t).visibility !== 'private');
  const [publicTestsSearch, setPublicTestsSearch] = useState('');
  const [publicTestsSort, setPublicTestsSort] = useState('newest');
  const [publicTestsPage, setPublicTestsPage] = useState(1);
  useEffect(() => {
    setPublicTestsPage(1);
  }, [publicTestsSearch, publicTestsSort]);
  const totalGradedByTeacher = safeAttempts.filter(a => a.teacherGraded).length;
  const totalActiveRooms = Object.keys(roomsDb || {}).length;

  const [originHubView, setOriginHubView] = useState(() =>
    ['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME'].includes(previousView)
      ? previousView
      : (isTeacherViewer ? 'TEACHER_DASHBOARD' : 'HOME')
  );
  useEffect(() => {
    if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME'].includes(previousView)) {
      if (!isTeacherViewer && previousView === 'TEACHER_DASHBOARD') {
        setOriginHubView('HOME');
      } else {
        setOriginHubView(previousView);
      }
    }
  }, [previousView, isTeacherViewer]);

  const effectiveBackView =
    !isTeacherViewer && originHubView === 'TEACHER_DASHBOARD'
      ? 'HOME'
      : originHubView || (isTeacherViewer ? 'TEACHER_DASHBOARD' : 'HOME');
  const effectiveBackLabel =
    effectiveBackView === 'TEACHER_DASHBOARD'
      ? 'Quay Lại Quản Trị Giáo Viên'
      : effectiveBackView === 'SKILL_HUB'
      ? 'Quay Lại Daily Zone'
      : 'Quay Lại Phòng Luyện Đề';

  const handleBackNavigation = () => {
    setView(effectiveBackView);
  };

  const isViewerStaff = Boolean(isViewerSuperAdmin || currentUser?.role === 'teacher');
  const newFeedbacksCount = safeAdminFeedbacks.filter(f =>
    isViewerStaff
      ? Boolean(f.unreadByAdmin || f.status === 'new')
      : Boolean(f.authorUsername === currentUser?.username && f.unreadByAuthor)
  ).length;
  const filteredFeedbacks = safeAdminFeedbacks.filter(fb =>
    fbStatusFilter === 'all' ? true : fb.status === fbStatusFilter
  );

  const handleSendAdminFeedback = async (e) => {
    e.preventDefault();
    if (sendingFeedback) return;
    const clean = (fbContent || '').trim();
    if (!clean) {
      showToast?.('Vui lòng nhập nội dung góp ý hoặc tính năng bạn mong muốn!', 'error');
      return;
    }
    setSendingFeedback(true);
    try {
      const snap = await dispatchSyncAction?.('SUBMIT_ADMIN_FEEDBACK', {
        category: fbCategory,
        content: clean,
        isPrivate: fbPrivate
      });
      if (snap) {
        setFbContent('');
        setFbPrivate(false);
        showToast?.('Đã gửi góp ý thành công đến Quản Trị Hệ Thống!');
      }
    } finally {
      setSendingFeedback(false);
    }
  };

  const handleReplyFeedbackThread = async (fb) => {
    if (!fb?.id || replyingFeedbackId) return;
    const text = String(replyDrafts[fb.id] || '').trim();
    if (!text) {
      showToast?.('Vui lòng nhập nội dung tin nhắn!', 'error');
      return;
    }
    setReplyingFeedbackId(fb.id);
    try {
      const snap = await dispatchSyncAction?.('REPLY_ADMIN_FEEDBACK', {
        feedbackId: fb.id,
        text
      });
      if (snap) {
        setReplyDrafts(prev => ({ ...prev, [fb.id]: '' }));
        showToast?.('Đã gửi tin nhắn vào hộp thoại góp ý!');
      }
    } finally {
      setReplyingFeedbackId('');
    }
  };

  const handleMarkFeedbackThreadRead = async (fb) => {
    if (!fb?.id) return;
    const needsMark = isViewerStaff
      ? Boolean(fb.unreadByAdmin)
      : Boolean(fb.authorUsername === currentUser?.username && fb.unreadByAuthor);
    if (!needsMark) return;
    await dispatchSyncAction?.('MARK_FEEDBACK_READ', { feedbackId: fb.id });
  };

  const handleUpdateFeedbackByAdmin = async (fb, forcedStatus = null) => {
    if (!isViewerStaff || !fb?.id) return;
    const nextStatus = forcedStatus || statusDrafts[fb.id] || fb.status || 'new';
    const nextReply = replyDrafts[fb.id] !== undefined ? String(replyDrafts[fb.id]).trim() : '';
    const snap = await dispatchSyncAction?.('UPDATE_ADMIN_FEEDBACK', {
      feedbackId: fb.id,
      status: nextStatus,
      ...(nextReply ? { adminReply: nextReply } : {})
    });
    if (snap) {
      if (nextReply) {
        setReplyDrafts(prev => ({ ...prev, [fb.id]: '' }));
      }
      showToast?.('Đã cập nhật trạng thái góp ý!');
    }
  };

  const handleDeleteFeedbackItem = async (fbId) => {
    if (!fbId) return;
    if (!window.confirm('Xóa mục góp ý này?')) return;
    const snap = await dispatchSyncAction?.('DELETE_ADMIN_FEEDBACK', { feedbackId: fbId });
    if (snap) {
      showToast?.('Đã xóa mục góp ý.', 'info');
    }
  };

  const bestBandByStudent = new Map();
  for (const att of attempts) {
    if (!att?.studentId || att.testMode === 'single_skill' || !att.teacherGraded || typeof att.overallBand !== 'number') {
      continue;
    }
    const prev = bestBandByStudent.get(att.studentId);
    if (prev === undefined || att.overallBand > prev) {
      bestBandByStudent.set(att.studentId, att.overallBand);
    }
  }

  const renderVipAppearanceSwitches = () => {
    if (!isSelf || (!studentHasAieoVip && !studentIsStaff) || !handleUpdateUserProfileFields) {
      return null;
    }
    const {
      showNameColor: colorOn,
      nameColorValue,
      nameColorMeta,
      showVipTag: tagOn,
      showNeonCover: neonOn,
      neonCoverColor,
      neonCoverMeta
    } = vipVisual;

    const saveVipPatch = (patch) => {
      handleUpdateUserProfileFields(student.username, {
        ...patch,
        vipEffectsCustomizedAt: Date.now()
      });
    };

    return (
      <div className="mt-4 pt-4 border-t border-slate-200 dark:border-zinc-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-[#0F172B] dark:text-[#F4F4F5] flex items-center gap-1.5">
            <Crown className="w-4 h-4 text-slate-700 dark:text-zinc-200" />
            {vipVisual.canUseNeonCover
              ? 'Tùy Chỉnh Hiển Thị Quản Trị / GV (Màu Chữ Tên · Viền Bìa LED · Nhãn)'
              : 'Tùy Chỉnh Hiển Thị VIP (Màu Chữ Tên · Khung Viền Avatar)'}
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            {vipVisual.canUseNeonCover && neonOn && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700 inline-flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${neonCoverMeta.swatchClass}`} />
                <span>Viền Bìa: {neonCoverMeta.name}</span>
              </span>
            )}
            <span className="text-xs font-semibold text-[#475569] dark:text-zinc-300 flex items-center gap-1.5">
              Xem trước: <VipMemberName user={student} fallbackName={student.name} badgeSize="xs" />
            </span>
          </div>
        </div>

        <div className={`grid grid-cols-1 ${vipVisual.canUseNeonCover ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-zinc-800 pt-1`}>
          {/* 1. Custom VIP Name Text Color */}
          <div className="bg-transparent border-0 rounded-none py-3 lg:py-1 lg:pr-5 space-y-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={colorOn}
              onClick={() =>
                saveVipPatch({
                  vipRedNameEnabled: !colorOn,
                  customToast: !colorOn
                    ? `Đã BẬT màu chữ VIP (${nameColorMeta.label})!`
                    : 'Đã TẮT màu chữ nổi bật VIP.'
                })
              }
              className="w-full text-left flex items-center justify-between gap-2"
            >
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-[#F4F4F5] flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" />
                  <span>Đổi Màu Chữ Tên VIP</span>
                </p>
                <p className="text-xs text-[#475569] dark:text-zinc-400">
                  Chọn màu chữ bất kỳ cho tên trên Navbar, Hồ sơ &amp; BXH
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase shrink-0 ${
                  colorOn ? 'bg-[#F59E0B] text-[#09090B]' : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200'
                }`}
              >
                {colorOn ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
              {VIP_NAME_COLORS.map(preset => {
                const selected = nameColorValue === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={`Màu chữ: ${preset.label}`}
                    aria-label={`Chọn màu chữ ${preset.label}`}
                    onClick={() =>
                      saveVipPatch({
                        vipRedNameEnabled: true,
                        vipNameColor: preset.id,
                        customToast: `Đã đổi màu chữ tên sang ${preset.label}!`
                      })
                    }
                    className={`w-6 h-6 rounded-full transition flex items-center justify-center ${
                      selected
                        ? 'border-2 border-slate-900 dark:border-white'
                        : 'border border-white/80 dark:border-zinc-700 opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: preset.swatch }}
                  >
                    {selected && <Check className="w-3 h-3 text-white" />}
                  </button>
                );
              })}
              <label
                className={`inline-flex items-center gap-1.5 py-0.5 px-1.5 text-xs font-semibold cursor-pointer transition ${
                  nameColorMeta.isCustomHex
                    ? 'text-[#0F172B] dark:text-[#F4F4F5] underline underline-offset-4'
                    : 'text-[#475569] dark:text-zinc-400 hover:text-[#0F172B] dark:hover:text-zinc-200'
                }`}
                title="Tự chọn mã màu bất kỳ (Hex)"
              >
                <input
                  type="color"
                  aria-label="Tự chọn màu chữ tùy ý"
                  value={nameColorMeta.isCustomHex ? nameColorMeta.hex : nameColorMeta.hex}
                  onChange={e =>
                    saveVipPatch({
                      vipRedNameEnabled: true,
                      vipNameColor: e.target.value,
                      customToast: `Đã đổi màu chữ tên sang mã ${e.target.value.toUpperCase()}!`
                    })
                  }
                  className="w-3.5 h-3.5 rounded-full border-0 p-0 bg-transparent cursor-pointer"
                />
                <span>{nameColorMeta.isCustomHex ? nameColorMeta.label : 'Tự chọn'}</span>
              </label>
            </div>
          </div>

          {/* 2. Neon Cover Border (Staff / Admin ONLY) */}
          {vipVisual.canUseNeonCover && (
          <div className="bg-transparent border-0 rounded-none py-3 lg:py-1 lg:px-5 space-y-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={neonOn}
              onClick={() =>
                saveVipPatch({
                  vipNeonCoverEnabled: !neonOn,
                  customToast: !neonOn
                    ? `Đã BẬT Viền Bìa Màu Neon (${neonCoverMeta.name})!`
                    : 'Đã TẮT Viền Bìa Neon.'
                })
              }
              className="w-full text-left flex items-center justify-between gap-2"
            >
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-[#F4F4F5] flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" />
                  <span>Viền Bìa Màu Neon VIP</span>
                </p>
                <p className="text-xs text-[#475569] dark:text-zinc-400">
                  Hiển thị viền màu sắc nét quanh ảnh bìa hồ sơ &amp; danh bạ lớp
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase shrink-0 ${
                  neonOn ? 'bg-[#F59E0B] text-[#09090B]' : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200'
                }`}
              >
                {neonOn ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-2 border-t border-slate-200 dark:border-zinc-800">
              {VIP_NEON_COVER_THEMES.map(theme => {
                const selected = neonCoverColor === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    title={`${theme.name} - ${theme.desc}`}
                    onClick={() =>
                      saveVipPatch({
                        vipNeonCoverEnabled: true,
                        vipNeonCoverColor: theme.id,
                        customToast: `Đã bật viền bìa ${theme.name}!`
                      })
                    }
                    className={`py-0.5 text-xs transition inline-flex items-center gap-1.5 ${
                      selected
                        ? 'font-bold text-[#0F172B] dark:text-[#F4F4F5] underline underline-offset-4'
                        : 'font-medium text-[#475569] dark:text-zinc-400 hover:text-[#0F172B] dark:hover:text-zinc-200'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${theme.swatchClass}`} />
                    <span>{theme.name.replace('Neon ', '')}</span>
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* 3. Staff Badge Toggle OR VIP Avatar Frame Quick Picker */}
          {vipVisual.canUseNeonCover ? (
            <button
              type="button"
              role="switch"
              aria-checked={tagOn}
              onClick={() =>
                saveVipPatch({
                  vipTagEnabled: !tagOn,
                  customToast: !tagOn
                    ? 'Đã BẬT huy hiệu Quản Trị / GV bên cạnh tên!'
                    : 'Đã TẮT huy hiệu bên cạnh tên.'
                })
              }
              className="bg-transparent border-0 rounded-none py-3 lg:py-1 lg:pl-5 text-left flex items-center justify-between gap-3 w-full"
            >
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-[#F4F4F5] flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" />
                  <span>Nhãn Quản Trị / GV Cạnh Tên</span>
                </p>
                <p className="text-xs text-[#475569] dark:text-zinc-400">
                  Hiện huy hiệu ánh kim bên cạnh tên của bạn
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase shrink-0 ${
                  tagOn ? 'bg-[#F59E0B] text-[#09090B]' : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200'
                }`}
              >
                {tagOn ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </span>
            </button>
          ) : (
            <div className="bg-transparent border-0 rounded-none py-3 lg:py-1 lg:pl-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-[#F4F4F5] flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                    <span>Chọn Khung Viền Avatar VIP</span>
                  </p>
                  <p className="text-xs text-[#475569] dark:text-zinc-400">
                    Đổi nhanh khung viền Avatar trên Hồ sơ, Navbar &amp; BXH
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
                {AVATAR_FRAMES.map(frame => {
                  const selected = (student.avatarFrameId || 'none') === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      title={`Khung viền: ${frame.name}`}
                      onClick={() =>
                        handleUpdateUserProfileFields(student.username, {
                          avatarFrameId: frame.id,
                          customToast:
                            frame.id === 'none'
                              ? 'Đã chuyển về viền Avatar mặc định.'
                              : `Đã trang bị khung viền Avatar "${frame.name}"!`
                        })
                      }
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#0369A1] bg-[#F0F9FF] dark:bg-[#27272A] dark:border-amber-400 text-[#0F172A] dark:text-[#FAFAFA]'
                          : 'border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:border-[#94A3B8]'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${frame.previewBg}`} />
                      <span>{frame.name.replace(' VIP', '')}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const profileCardCls =
    'bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A]';
  const profileActionBtnCls =
    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold transition-colors';
  const headerGlassBtnCls =
    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/20 hover:border-white/35 text-white text-xs font-semibold transition-colors shadow-sm';

  return (
    <>
    <div
      className="apple-view-enter min-h-[calc(100vh-4rem)] bg-[#F8FAFC] dark:bg-[#09090B] transition-colors"
      onAnimationEnd={e => {
        if (e.currentTarget === e.target) {
          e.currentTarget.classList.remove('apple-view-enter');
        }
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Navigation & Header Controls */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
        <button
          type="button"
          onClick={handleBackNavigation}
          className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] px-3.5 py-2 rounded-md border border-[#E2E8F0] dark:border-[#27272A] transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          {effectiveBackLabel}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!isSelf && currentUser?.username && (
            <button
              type="button"
              onClick={() => {
                setSelectedProfileStudent(currentUser.username);
                setTempNoteText('');
              }}
              className={profileActionBtnCls}
            >
              <UserCheck className="w-4 h-4 text-[#475569] dark:text-[#A1A1AA]" /> Quay về Hồ Sơ Của Tôi ({currentUser.name})
            </button>
          )}

          {/* Messenger-Style Dropdown Directory Popup Trigger (hidden for Guest accounts) */}
          {!currentUser?.isGuest && (
          <div className="relative" ref={memberDirectoryRef}>
            <button
              type="button"
              onClick={() => setShowMemberDirectoryPopup(v => !v)}
              aria-expanded={showMemberDirectoryPopup}
              aria-label="Mở danh bạ hồ sơ thành viên"
              className={`relative inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors ${
                showMemberDirectoryPopup
                  ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                  : 'bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
              }`}
            >
              <MessageCircle className={`w-3.5 h-3.5 shrink-0 ${showMemberDirectoryPopup ? 'text-white' : 'text-[#0369A1] dark:text-[#38BDF8]'}`} />
              <span>Danh Bạ</span>
              <span
                className={`px-1.5 py-0.5 rounded text-xs font-bold tabular-nums ${
                  showMemberDirectoryPopup
                    ? 'bg-white/20 text-white'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                }`}
              >
                {allMembers.length}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  showMemberDirectoryPopup ? 'rotate-180' : ''
                }`}
              />
              {newFeedbacksCount > 0 && isViewerSuperAdmin && (
                <span
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center"
                  title={`${newFeedbacksCount} góp ý chờ đọc`}
                >
                  {newFeedbacksCount > 9 ? '9+' : newFeedbacksCount}
                </span>
              )}
            </button>

            {showMemberDirectoryPopup && (
              <div className="apple-popover-origin fixed sm:absolute right-2 sm:right-0 top-16 sm:top-full sm:mt-2 w-[calc(100vw-1rem)] sm:w-[410px] max-h-[75vh] flex flex-col bg-white dark:bg-[#18181B] rounded-xl shadow-lg border border-[#E2E8F0] dark:border-[#27272A] z-[35] overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                      <span className="truncate">Danh Bạ Thành Viên ({filteredMembers.length}/{allMembers.length})</span>
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMemberDirectoryPopup(false)}
                    aria-label="Đóng danh bạ thành viên"
                    className="p-1.5 rounded-md text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] hover:bg-slate-200/70 dark:hover:bg-[#27272A] transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3.5 border-b border-[#E2E8F0] dark:border-[#27272A] space-y-2.5 shrink-0 bg-white dark:bg-[#18181B]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={e => setMemberSearch(e.target.value)}
                      placeholder="Tìm tên hoặc @username..."
                      aria-label="Tìm thành viên theo tên hoặc username"
                      className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    {[
                      { id: 'all', label: `Tất cả (${allMembers.length})` },
                      ...(adminCardMember ? [{ id: 'admin', label: 'Quản trị (1)' }] : []),
                      { id: 'teacher', label: `Giáo viên (${allMembers.filter(m => !m.isSystemAdmin && m.role === 'teacher').length})` },
                      { id: 'student', label: `Học viên (${allMembers.filter(m => !m.isSystemAdmin && m.role !== 'teacher' && !m.isGuest).length})` },
                      ...(allMembers.some(m => !m.isSystemAdmin && m.role !== 'teacher' && m.isGuest)
                        ? [{ id: 'guest', label: `Tài khoản khách (${allMembers.filter(m => !m.isSystemAdmin && m.role !== 'teacher' && m.isGuest).length})` }]
                        : [])
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMemberRoleFilter(f.id)}
                        className={`px-2.5 py-1 rounded-md border transition-colors ${
                          memberRoleFilter === f.id
                            ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {filteredMembers.length === 0 ? (
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] py-6 text-center">
                      Không tìm thấy thành viên nào khớp &quot;{memberSearch}&quot;.
                    </p>
                  ) : (
                    filteredMembers.map(member => {
                      const isSelected = activeUsername === member.username;
                      const isMemberAdmin = Boolean(member.isSystemAdmin);
                      const isMemberTeacher = !isMemberAdmin && member.role === 'teacher';
                      const isMeChip = member.username === currentUser?.username;
                      const mBest = bestBandByStudent.get(member.username) ?? null;
                      const memberVipVisual = resolveUserVipNameVisual(member);

                      const memberCardBtn = (
                        <button
                          key={memberVipVisual.showNeonCover ? undefined : member.username}
                          type="button"
                          onClick={() => {
                            setSelectedProfileStudent(member.username);
                            setTempNoteText('');
                            setShowMemberDirectoryPopup(false);
                          }}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                            memberVipVisual.showNeonCover
                              ? isSelected
                                ? 'rounded-[10px] bg-slate-50 dark:bg-zinc-800/95'
                                : 'rounded-[10px] bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-zinc-900'
                              : isSelected
                              ? 'rounded-lg border bg-[#F0F9FF] dark:bg-sky-950/35 border-[#0369A1] dark:border-[#38BDF8]'
                              : 'rounded-lg border bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#94A3B8] hover:bg-white dark:hover:bg-[#18181B]'
                          }`}
                        >
                          <UserAvatarBadge user={member} sizeClass="w-10 h-10" textClass="text-xs" rounded="rounded-lg" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <VipMemberName
                                user={member}
                                fallbackName={member.name || member.username}
                                className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate"
                                badgeSize="xs"
                              />
                              {isMeChip && (
                                <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] shrink-0">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1 flex-wrap mt-0.5">
                              {(() => {
                                const mTitle = resolveVisibleTitleBadge(member, attempts, roomsDb, customTitles, paymentConfig, titleExtraOpts);
                                if (isMemberAdmin) {
                                  return (
                                    <>
                                      <span className="text-[#0F172A] dark:text-[#FAFAFA] font-semibold inline-flex items-center gap-1">
                                        ADMIN &bull; Góp ý
                                        {newFeedbacksCount > 0 && (
                                          <span className="px-1.5 py-0.5 rounded-md bg-[#0369A1] dark:bg-[#0284C7] text-white text-xs font-semibold">
                                            {newFeedbacksCount} mới
                                          </span>
                                        )}
                                      </span>
                                      {mTitle && !mTitle.isRoleBuiltIn && (
                                        <span className={`px-1.5 py-0.2 rounded-full border font-semibold text-xs ${mTitle.badgeClass}`}>
                                          {mTitle.icon} {mTitle.label}
                                        </span>
                                      )}
                                    </>
                                  );
                                }
                                if (isMemberTeacher) {
                                  return (
                                    <>
                                      <span className="text-[#334155] dark:text-zinc-200 font-bold">Giáo viên</span>
                                      {mTitle && !mTitle.isRoleBuiltIn && (
                                        <span className={`px-1.5 py-0.2 rounded-full border font-semibold text-xs ${mTitle.badgeClass}`}>
                                          {mTitle.icon} {mTitle.label}
                                        </span>
                                      )}
                                    </>
                                  );
                                }
                                return (
                                  <span className="inline-flex items-center gap-1 flex-wrap">
                                    {member.isGuest && (
                                      <span className="px-1.5 py-0.2 rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold text-xs">
                                        Tài khoản khách
                                      </span>
                                    )}
                                    {!member.isGuest && mTitle && !mTitle.isRoleBuiltIn && (
                                      <span className={`px-1.5 py-0.2 rounded-full border font-semibold text-xs ${mTitle.badgeClass}`}>
                                        {mTitle.icon} {mTitle.label}
                                      </span>
                                    )}
                                    <span>
                                      Target {member.targetBand || '7.5'}
                                      {mBest !== null ? ` • Best ${mBest}` : ''}
                                    </span>
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        </button>
                      );

                      return memberVipVisual.showNeonCover ? (
                        <div
                          key={member.username}
                          className={`vip-card-rim rounded-xl p-[2px] transition-all ${memberVipVisual.neonCoverMeta.cardRimWrapClass}`}
                        >
                          {memberCardBtn}
                        </div>
                      ) : memberCardBtn;
                    })
                  )}
                </div>
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {/* Full-Bleed Cover Profile Header + VIP Neon LED Frame when enabled */}
      <div
        className={
          vipVisual.showNeonCover
            ? `vip-neon-frame rounded-2xl p-[3px] mb-7 transition-all ${vipVisual.neonCoverMeta.frameWrapClass}`
            : 'rounded-2xl border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden mb-7'
        }
        style={vipVisual.showNeonCover ? undefined : { boxShadow: 'none' }}
      >
        <div
          className={`relative w-full min-h-[300px] sm:min-h-[340px] flex flex-col justify-between overflow-hidden ${
            vipVisual.showNeonCover ? 'rounded-[13px]' : 'rounded-2xl'
          } ${hasCustomCover ? 'bg-slate-900' : heroBanner.heroClass}`}
        >
          {/* 1. Full-bleed Cover Photo filling 100% height & width */}
          {hasCustomCover && (
            <img
              src={effectiveProfileCoverUrl}
              alt={`Ảnh bìa của ${student.name || student.username}`}
              className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
            />
          )}

          {vipVisual.showNeonCover && (
            <div
              aria-hidden="true"
              className={`vip-cover-led absolute inset-0 rounded-[13px] pointer-events-none ${vipVisual.neonCoverMeta.coverLedInnerClass}`}
            />
          )}

          {/* Smooth bottom-up dark gradient scrim so full cover shines through while text/buttons stay crisp */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none z-[1]"
            style={{
              background:
                'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 50%, transparent 100%)'
            }}
          />

          {/* Top Bar: Floating "Đổi Ảnh Bìa" Button */}
          <div className="relative z-10 flex items-center justify-end px-4 pt-4 sm:px-6 sm:pt-5 min-h-[44px]">
            {canEditTargetInfo && !currentUser?.isGuest && (
              <button
                type="button"
                onClick={openCustomizeModal}
                className={headerGlassBtnCls}
              >
                <Camera className="w-3.5 h-3.5 text-white/90" />
                <span>Đổi Ảnh Bìa</span>
              </button>
            )}
          </div>

          {/* 2. Profile Info & Controls Overlaid Over Cover (No Solid Block) */}
          <div className="vip-profile-inner relative z-10 px-5 sm:px-8 pb-6 pt-16 sm:pt-20">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 min-w-0">
                {/* Avatar with subtle frosted ring */}
                <div className="relative z-20 shrink-0 w-fit">
                  <div className="vip-avatar-collar p-1 rounded-full bg-black/35 backdrop-blur-md ring-2 ring-white/25 shadow-xl flex items-center justify-center">
                    <UserAvatarBadge
                      user={student}
                      sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                      textClass="text-3xl sm:text-4xl"
                      rounded="rounded-full"
                    />
                  </div>
                  {canEditTargetInfo && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelf) {
                          setShowAvatarModal(true);
                        } else {
                          setEditingTargetUser({
                            username: student.username,
                            name: student.name || '',
                            role: student.role || 'student',
                            targetBand: student.targetBand || 7.5,
                            studyGoal: student.studyGoal || '',
                            avatarUrl: effectiveStudentAvatarUrl
                          });
                        }
                      }}
                      title="Đổi Avatar"
                      aria-label="Đổi Avatar"
                      className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md text-white border border-white/25 flex items-center justify-center transition shadow-md"
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* High-Contrast Frosted Profile Identity & Action Buttons */}
                <div className="space-y-2 min-w-0 sm:pb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] leading-tight">
                      <VipMemberName user={student} fallbackName={student.name} nameClassName="text-white" />
                    </h1>
                    {isTargetSystemAdmin ? (
                      <span className="text-xs bg-black/45 backdrop-blur-md text-white/95 border border-white/20 px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3 text-white/90" /> ADMIN &bull; Quản Trị Hệ Thống
                      </span>
                    ) : isTargetTeacher ? (
                      <span className="text-xs bg-black/45 backdrop-blur-md text-white/95 border border-white/20 px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-white/90" /> Giáo Viên IELTS
                      </span>
                    ) : student.isGuest ? (
                      <span className="text-xs bg-amber-950/60 backdrop-blur-md text-amber-200 border border-amber-400/40 px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                        <CheckCircle className="w-3 h-3 text-amber-300" /> Tài Khoản Khách
                      </span>
                    ) : (
                      <span className="text-xs bg-black/45 backdrop-blur-md text-white/95 border border-white/20 px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                        <CheckCircle className="w-3 h-3 text-white/90" /> Học Viên Chính Thức
                      </span>
                    )}
                    {!student.isGuest && !currentUser?.isGuest && visibleTitle && !visibleTitle.isRoleBuiltIn && (
                      <button
                        type="button"
                        onClick={() => setShowTitlesModal(true)}
                        title="Bấm để xem bảng danh hiệu và cách đạt được"
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border flex items-center gap-1 transition cursor-pointer shadow-sm ${visibleTitle.badgeClass}`}
                      >
                        <span>{visibleTitle.icon}</span>
                        <span>{visibleTitle.label}</span>
                      </button>
                    )}
                    {isSelf && student.showTitleBadge === false && (
                      <button
                        type="button"
                        onClick={() => setShowTitlesModal(true)}
                        className="text-xs bg-black/45 hover:bg-black/65 backdrop-blur-md text-white/90 border border-white/20 px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1 transition"
                      >
                        <EyeOff className="w-3 h-3" /> Đang tắt danh hiệu
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-x-4 gap-y-1.5 text-xs text-slate-200 flex-wrap drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-white/80" /> Gia nhập: <b className="text-white tabular-nums">{student.joinedDate || '01/02/2026'}</b>
                    </span>
                    {!isTargetTeacher && !isTargetSystemAdmin && (
                      <span className="flex items-center gap-1.5 text-white font-semibold">
                        <Target className="w-3.5 h-3.5 text-white/85" /> Mục tiêu Target: <b>Band {student.targetBand || '8.0'}</b>
                      </span>
                    )}
                    {(student.studyGoal || isTargetTeacher || isTargetSystemAdmin) && (
                      <span className="text-xs text-slate-100/95">
                        • {isTargetSystemAdmin
                          ? `${student.studyGoal || 'Tiếp nhận góp ý & phát triển tính năng mới cho trung tâm'}`
                          : isTargetTeacher
                          ? `${student.studyGoal || BRAND_INFO.motto}`
                          : `${student.studyGoal}`}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    {canEditTargetInfo && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingTargetUser({
                              username: student.username,
                              name: student.name || '',
                              role: student.role || 'student',
                              targetBand: student.targetBand || 7.5,
                              targetListening: student.targetListening ?? '',
                              targetReading: student.targetReading ?? '',
                              targetWriting: student.targetWriting ?? '',
                              targetSpeaking: student.targetSpeaking ?? '',
                              studyGoal: student.studyGoal || '',
                              avatarUrl: student.avatarUrl || ''
                            })
                          }
                          className={headerGlassBtnCls}
                        >
                          <Edit className="w-3.5 h-3.5 text-white/85" /> {isTargetTeacher || isTargetSystemAdmin ? 'Chỉnh hồ sơ' : 'Chỉnh mục tiêu'}
                        </button>
                        {!currentUser?.isGuest && (
                          <button
                            type="button"
                            onClick={openCustomizeModal}
                            className={headerGlassBtnCls}
                          >
                            <Palette className="w-3.5 h-3.5 text-white/85" /> Tùy Chỉnh Hình Nền &amp; Khung
                          </button>
                        )}
                      </>
                    )}
                    {!currentUser?.isGuest && !student.isGuest && (
                      <button
                        type="button"
                        onClick={() => setShowTitlesModal(true)}
                        className={headerGlassBtnCls}
                      >
                        <Trophy className="w-3.5 h-3.5 text-white/85" /> Danh Hiệu ({titleSummary?.unlockedIds?.length || 1}/{titleSummary?.itemsWithProgress?.length || 18})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowExamTierGuideModal(true)}
                      className={headerGlassBtnCls}
                      title="Xem bảng 10 hạng chữ cạnh tên & cách mở khóa"
                    >
                      <Crown className="w-3.5 h-3.5 text-amber-400" /> Hạng Cạnh Tên ({studentPurchaseTier ? studentPurchaseTier.label : `${studentPurchasedCount} đề`} · Cách mở)
                    </button>
                    {isViewerSuperAdmin && !isTargetSystemAdmin && onOpenAdminTitleManager && (
                      <button
                        type="button"
                        onClick={() => onOpenAdminTitleManager(student.username)}
                        className={headerGlassBtnCls}
                      >
                        <Crown className="w-3.5 h-3.5 text-white/85" /> Tặng Danh Hiệu
                      </button>
                    )}
                    {isViewerSuperAdmin && !isTargetTeacher && !isTargetSystemAdmin && onToggleUserSubscription && (
                      <button
                        type="button"
                        disabled={isTogglingSubscription}
                        onClick={async () => {
                          if (studentHasAieoVip && !window.confirm(`Thu hồi gói IELTS VIP của ${student.name || student.username}?`)) {
                            return;
                          }
                          setIsTogglingSubscription(true);
                          await onToggleUserSubscription(student.username, 'aieo_vip', !studentHasAieoVip);
                          setIsTogglingSubscription(false);
                        }}
                        className={headerGlassBtnCls}
                      >
                        <Crown className="w-3.5 h-3.5 text-white/85" />
                        {studentHasAieoVip ? '✓ Đang mở IELTS VIP (1T)' : '+ Cấp IELTS VIP (1T)'}
                      </button>
                    )}
                    {isViewerSuperAdmin && student.role !== 'teacher' && onToggleUserSubscription && (
                      <>
                        <button
                          type="button"
                          disabled={isTogglingSubscription}
                          onClick={async () => {
                            setIsTogglingSubscription(true);
                            await onToggleUserSubscription(student.username, 'room_ticket', true);
                            setIsTogglingSubscription(false);
                          }}
                          className={headerGlassBtnCls}
                        >
                          +1 Vé Phòng (5k){(student.roomCreateCredits || 0) > 0 ? ` · Đang có ${student.roomCreateCredits}` : ''}
                        </button>
                        {(student.roomCreateCredits || 0) > 0 && (
                          <button
                            type="button"
                            disabled={isTogglingSubscription}
                            onClick={async () => {
                              setIsTogglingSubscription(true);
                              await onToggleUserSubscription(student.username, 'room_ticket', false);
                              setIsTogglingSubscription(false);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-950/65 hover:bg-rose-900/80 backdrop-blur-md border border-rose-400/40 text-rose-100 text-xs font-semibold transition-colors shadow-sm"
                            title="Trừ bớt -1 Vé Phòng nếu cộng nhầm"
                          >
                            -1 Vé Phòng
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isTogglingSubscription}
                          onClick={async () => {
                            setIsTogglingSubscription(true);
                            await onToggleUserSubscription(student.username, 'real_exam_credit', true);
                            setIsTogglingSubscription(false);
                          }}
                          className={headerGlassBtnCls}
                        >
                          +1 Lượt Thực Chiến{studentRealExamCredits > 0 ? ` · Đang có ${studentRealExamCredits}` : ''}
                        </button>
                        {studentRealExamCredits > 0 && (
                          <button
                            type="button"
                            disabled={isTogglingSubscription}
                            onClick={async () => {
                              setIsTogglingSubscription(true);
                              await onToggleUserSubscription(student.username, 'real_exam_credit', false);
                              setIsTogglingSubscription(false);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-950/65 hover:bg-rose-900/80 backdrop-blur-md border border-rose-400/40 text-rose-100 text-xs font-semibold transition-colors shadow-sm"
                            title="Trừ bớt -1 Lượt Thực Chiến nếu cộng nhầm"
                          >
                            -1 Lượt Thực Chiến
                          </button>
                        )}
                      </>
                    )}
                    {isSelf && onOpenAccountSecurity && (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenAccountSecurity('password')}
                          className={headerGlassBtnCls}
                        >
                          <Key className="w-3.5 h-3.5 text-white/85" /> Đổi Mật Khẩu
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAccountSecurity('email')}
                          className={headerGlassBtnCls}
                        >
                          <Mail className="w-3.5 h-3.5 text-white/85" />
                          {student.emailVerified ? `Email OTP ✓ (${student.maskedEmail || student.email})` : 'Liên Kết Email OTP'}
                        </button>
                      </>
                    )}
                  </div>

                  {!isSelf && !isTeacherViewer && !isTargetSystemAdmin && (
                    <p className="text-xs text-slate-200/90 flex items-center gap-1.5 pt-0.5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                      <Lock className="w-3 h-3 text-white/80" /> Đang xem hồ sơ thành viên khác (chế độ chỉ xem; bài viết chi tiết &amp; nhận xét riêng được bảo mật).
                    </p>
                  )}
                </div>
              </div>

              {/* Right Progress Summary Column */}
              <div className="pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-white/20 lg:pl-6 lg:text-right sm:min-w-[235px] shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                {isTargetSystemAdmin ? (
                  <div className="bg-transparent border-0 rounded-none">
                    <p className="text-xs uppercase tracking-wider text-white/85 font-bold mb-1">
                      Hòm Thư Góp Ý Web
                    </p>
                    <p className="text-base font-black text-white">{adminFeedbacks.length} góp ý đã tiếp nhận</p>
                    <p className="text-xs text-slate-200 font-semibold mt-1">
                      {adminFeedbacks.filter(f => f.status === 'done').length} đã thêm • {newFeedbacksCount} chờ đọc
                    </p>
                  </div>
                ) : isTargetTeacher ? (
                  <div className="bg-transparent border-0 rounded-none">
                    <p className="text-xs uppercase tracking-wider text-white/85 font-bold mb-1">
                      Hồ Sơ Giáo Viên
                    </p>
                    <p className="text-base font-black text-white">{BRAND_INFO.siteName}</p>
                    <p className="text-xs text-slate-200 font-semibold mt-1">
                      {tests.length} đề thi • {totalGradedByTeacher} bài đã chấm
                    </p>
                  </div>
                ) : (
                  <div className="bg-transparent border-0 rounded-none">
                    <p className="text-xs uppercase tracking-wider text-white/85 font-bold mb-1">Đánh Giá Tiến Độ</p>
                    {highestBand ? (
                      <div>
                        <p className="text-2xl font-black text-white tabular-nums">
                          Band {highestBand} <span className="text-xs text-slate-200 font-semibold">/ {student.targetBand || 8.0}</span>
                        </p>
                        <p className="text-xs text-slate-200 font-semibold mt-1">
                          {highestBand >= (student.targetBand || 8.0)
                            ? 'Đã đạt mục tiêu đề ra!'
                            : `Còn ${((student.targetBand || 8.0) - highestBand).toFixed(1)} Band nữa để đạt mục tiêu`}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-slate-200">Chưa có kết quả bài thi</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width Profile Content Workspace */}
      <div className="space-y-6 min-w-0">

      {/* SYSTEM ADMIN PROFILE: DEDICATED DONATE QR + ADMIN PAYMENT HISTORY + FEEDBACK INBOX */}
      {isTargetSystemAdmin ? (() => {
        const donateBankCode = normalizedPayCfg.bankCode || 'MB';
        const donateAccountNumber = normalizedPayCfg.accountNumber || '0335613426';
        const donateAccountName = normalizedPayCfg.accountName || 'NGUYEN HOANG TUAN';
        const cleanViewerDonateTag = String(currentUser?.username || '')
          .trim()
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase()
          .slice(0, 24);
        const donateAddInfo =
          cleanViewerDonateTag && !isSelf
            ? `UNGHO ${cleanViewerDonateTag} DUY TRI WEB`
            : 'UNG HO ADMIN TUAN DUY TRI WEB IELTS';
        const effectiveDonateQrAmount = Math.max(MIN_DONATE_AMOUNT_VND, Number(qrDonateAmount) || MIN_DONATE_AMOUNT_VND);
        const isDonateAmountValid = Number(donateAmount) >= MIN_DONATE_AMOUNT_VND;
        const dynamicDonateQr = buildVietQrImageUrl({
          bankCode: donateBankCode,
          accountNumber: donateAccountNumber,
          accountName: donateAccountName,
          amount: effectiveDonateQrAmount,
          addInfo: donateAddInfo
        });
        const adminDonateQrSrc = normalizedPayCfg.donateQrUrl || dynamicDonateQr;

        const handleReportDonateTransfer = async () => {
          if (reportingDonate || !currentUser?.username) return;
          const cleanAmt = Math.round(Number(donateAmount) || 0);
          if (cleanAmt < MIN_DONATE_AMOUNT_VND) {
            showToast?.(`Mức ủng hộ tùy tâm tối thiểu là ${formatVndCurrency(MIN_DONATE_AMOUNT_VND)}!`, 'error');
            return;
          }
          setReportingDonate(true);
          try {
            const snap = await dispatchSyncAction?.('REPORT_DONATE_PAYMENT', {
              amount: cleanAmt,
              note: donateNote.trim()
            });
            if (snap) {
              setDonateNote('');
              showToast?.(
                `Đã ghi nhận & gửi thông báo ủng hộ ${formatVndCurrency(cleanAmt)} tới Admin Tuấn. Cảm ơn bạn rất nhiều.`
              );
            }
          } finally {
            setReportingDonate(false);
          }
        };

        const safePaymentList = Array.isArray(adminPaymentHistory) ? adminPaymentHistory : [];
        const paidTxList = safePaymentList.filter(tx => tx?.status === 'paid');
        const reportedTxList = safePaymentList.filter(tx => tx?.status !== 'paid');
        const totalPaidRevenue = paidTxList.reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);
        const uniquePayerCount = new Set(safePaymentList.map(tx => tx?.username).filter(Boolean)).size;
        const filteredPaymentTx = safePaymentList.filter(tx => {
          if (!tx) return false;
          if (paymentHistoryFilter === 'paid') return tx.status === 'paid';
          if (paymentHistoryFilter === 'reported') return tx.status !== 'paid';
          if (paymentHistoryFilter === 'donate') return tx.itemType === 'donate';
          return true;
        });

        return (
        <div className="space-y-6">
          {isSelf && (
            <div className={`${profileCardCls} p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172B] dark:text-[#F4F4F5] flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-slate-700 dark:text-zinc-200" /> Đặc Quyền Hiển Thị ADMIN / IELTS VIP
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                    Quản trị viên có thể bật/tắt nhanh chữ màu đỏ VIP và nhãn IELTS VIP cạnh tên hiển thị.
                  </p>
                </div>
              </div>
              {renderVipAppearanceSwitches()}
            </div>
          )}

          {/* Dedicated Admin Donate / Web Maintenance QR Card (Neutral Zinc & Flat Bank Rows) */}
          <div className={`${profileCardCls} p-5 sm:p-6`}>
            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="shrink-0 bg-transparent border-0 rounded-none flex flex-col items-center gap-2">
                {adminDonateQrSrc ? (
                  <img
                    src={adminDonateQrSrc}
                    alt="Mã QR Ủng Hộ Admin Tuấn"
                    className="w-48 h-48 sm:w-52 sm:h-52 object-contain p-2 bg-white rounded"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center bg-[#F1F5F9] dark:bg-[#27272A] rounded text-xs text-[#1E293B] dark:text-[#E4E4E7] text-center p-4">
                    Chưa cấu hình QR ủng hộ
                  </div>
                )}
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5" /> VietQR Ủng Hộ Riêng Admin Tuấn
                </span>
              </div>

              <div className="flex-1 space-y-3 text-left w-full">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F5F9] dark:bg-[#27272A] text-[#1E293B] dark:text-[#E4E4E7] border border-[#E2E8F0] dark:border-zinc-700 text-xs font-bold">
                    <Heart className="w-3.5 h-3.5 text-[#1E293B] dark:text-[#E4E4E7]" /> Quỹ Duy Trì Website &amp; Server
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold tabular-nums">
                    Số tiền trên QR: {formatVndCurrency(effectiveDonateQrAmount)}
                  </span>
                </div>

                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    Ủng Hộ Admin Tuấn Chi Phí Duy Trì Trang Web &amp; Server
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                    {normalizedPayCfg.donateMessage ||
                      'Mọi khoản đóng góp tùy tâm (tối thiểu 5.000đ) đều giúp Tuấn duy trì máy chủ, tên miền, API chấm AI và phát triển thêm nhiều tính năng mới miễn phí cho cộng đồng.'}
                  </p>
                </div>

                {!normalizedPayCfg.donateQrUrl && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomDonateMode(true);
                          const parsed = Number(String(customDonateInput || '').replace(/\D/g, '')) || MIN_DONATE_AMOUNT_VND;
                          const safeVal = Math.min(50_000_000, Math.max(MIN_DONATE_AMOUNT_VND, parsed));
                          setCustomDonateInput(safeVal.toLocaleString('vi-VN'));
                          setDonateAmount(safeVal);
                        }}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                          isCustomDonateMode
                            ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#94A3B8]'
                        }`}
                      >
                        Tùy tâm (≥ 5k)
                      </button>
                      {[
                        { val: 10000, label: '10.000đ' },
                        { val: 20000, label: '20.000đ' },
                        { val: 50000, label: '50.000đ' },
                        { val: 100000, label: '100.000đ' }
                      ].map(opt => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => {
                            setIsCustomDonateMode(false);
                            setDonateAmount(opt.val);
                            setQrDonateAmount(opt.val);
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                            !isCustomDonateMode && donateAmount === opt.val
                              ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                              : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#94A3B8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {isCustomDonateMode && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1 min-w-[200px] max-w-xs">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={customDonateInput}
                              onChange={e => {
                                const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
                                if (!digits) {
                                  setCustomDonateInput('');
                                  setDonateAmount(0);
                                  return;
                                }
                                const num = Math.min(50_000_000, Number(digits));
                                setCustomDonateInput(num.toLocaleString('vi-VN'));
                                setDonateAmount(num);
                              }}
                              onBlur={() => {
                                const clamped = Math.max(MIN_DONATE_AMOUNT_VND, Number(donateAmount) || 0);
                                setDonateAmount(clamped);
                                setCustomDonateInput(clamped.toLocaleString('vi-VN'));
                                setQrDonateAmount(clamped);
                              }}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const clamped = Math.max(MIN_DONATE_AMOUNT_VND, Number(donateAmount) || 0);
                                  setDonateAmount(clamped);
                                  setCustomDonateInput(clamped.toLocaleString('vi-VN'));
                                  setQrDonateAmount(clamped);
                                }
                              }}
                              placeholder="Tối thiểu 5.000 VNĐ (VD: 15.000)..."
                              aria-label="Nhập số tiền ủng hộ tùy tâm tối thiểu 5.000 VNĐ"
                              className={`w-full pl-3 pr-14 py-2 rounded-md text-xs font-semibold tabular-nums bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border focus:outline-none focus:ring-2 ${
                                isDonateAmountValid
                                  ? 'border-[#E2E8F0] dark:border-[#27272A] focus:ring-[#0369A1] dark:focus:ring-[#38BDF8]'
                                  : 'border-rose-400 dark:border-rose-500 focus:ring-rose-500'
                              }`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] pointer-events-none">
                              VNĐ
                            </span>
                          </div>
                          <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                            {isDonateAmountValid
                              ? 'Mã QR tự động điền đúng số tiền bạn nhập.'
                              : 'Tối thiểu 5.000đ (mã QR giữ mức 5.000đ).'}
                          </span>
                        </div>
                        {!isDonateAmountValid && (
                          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            Số tiền ủng hộ tùy tâm tối thiểu là 5.000đ.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="text-xs border-t border-[#E2E8F0] dark:border-[#27272A] divide-y divide-[#E2E8F0] dark:divide-[#27272A] border-b">
                  <div className="bg-transparent border-0 rounded-none py-2 flex items-center justify-between gap-3">
                    <span className="text-[#475569] dark:text-[#A1A1AA]">Ngân hàng</span>
                    <span className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{normalizedPayCfg.bankName || donateBankCode}</span>
                  </div>
                  <div className="bg-transparent border-0 rounded-none py-2 flex items-center justify-between gap-3">
                    <span className="text-[#475569] dark:text-[#A1A1AA]">STK</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(donateAccountNumber);
                        showToast?.(`Đã sao chép STK ${donateAccountNumber}!`);
                      }}
                      className="font-semibold font-mono text-[#0F172A] dark:text-[#FAFAFA] hover:underline inline-flex items-center gap-1.5"
                    >
                      <span>{donateAccountNumber}</span>
                      <Copy className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" />
                    </button>
                  </div>
                  <div className="bg-transparent border-0 rounded-none py-2 flex items-center justify-between gap-3">
                    <span className="text-[#475569] dark:text-[#A1A1AA]">Chủ tài khoản</span>
                    <span className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{donateAccountName}</span>
                  </div>
                  <div className="bg-transparent border-0 rounded-none py-2 flex items-center justify-between gap-3">
                    <span className="text-[#475569] dark:text-[#A1A1AA]">Nội dung CK</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(donateAddInfo);
                        showToast?.(`Đã sao chép nội dung CK: ${donateAddInfo}`);
                      }}
                      className="font-semibold font-mono text-[#0369A1] dark:text-[#38BDF8] hover:underline inline-flex items-center gap-1.5 text-right"
                    >
                      <span className="break-all">{donateAddInfo}</span>
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                </div>

                {!isSelf && currentUser?.username && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={donateNote}
                      onChange={e => setDonateNote(e.target.value)}
                      maxLength={140}
                      placeholder="Lời nhắn gửi Admin Tuấn (không bắt buộc)..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-md text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] focus:outline-none focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8]"
                    />
                    <button
                      type="button"
                      disabled={reportingDonate || !isDonateAmountValid}
                      onClick={handleReportDonateTransfer}
                      className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {reportingDonate
                        ? 'Đang gửi báo Admin...'
                        : `Tôi Đã Chuyển Khoản (${formatVndCurrency(Math.max(MIN_DONATE_AMOUNT_VND, Number(donateAmount) || 0))})`}
                    </button>
                  </div>
                )}

                <p className="text-xs italic text-[#475569] dark:text-[#A1A1AA]">
                  Cảm ơn bạn đã ủng hộ &amp; đồng hành cùng website Luyện Thi IELTS Nha Trang.
                </p>
              </div>
            </div>
          </div>

          {/* SUPERADMIN-ONLY PAYMENT & DONATION HISTORY LOG */}
          {isViewerSuperAdmin && (
            <div className={`${profileCardCls} p-5 sm:p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    Lịch Sử Tài Khoản Đã Nạp Tiền &amp; Ủng Hộ ({safePaymentList.length})
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 font-semibold tabular-nums">
                    Tổng đã nhận: {formatVndCurrency(totalPaidRevenue)}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] font-semibold tabular-nums">
                    {uniquePayerCount} tài khoản
                  </span>
                  {reportedTxList.length > 0 && (
                    <span className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 font-semibold tabular-nums">
                      {reportedTxList.length} chờ xác nhận
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `Tất cả (${safePaymentList.length})` },
                  { id: 'paid', label: `Đã nhận (${paidTxList.length})` },
                  { id: 'reported', label: `Chờ xác nhận (${reportedTxList.length})` },
                  { id: 'donate', label: `Ủng hộ tùy tâm (${safePaymentList.filter(t => t?.itemType === 'donate').length})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPaymentHistoryFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                      paymentHistoryFilter === tab.id
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                        : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {filteredPaymentTx.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#475569] dark:text-[#A1A1AA] bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                  Chưa có giao dịch nào trong mục này.
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {filteredPaymentTx.map(tx => {
                    const isPaid = tx.status === 'paid';
                    const gwLabel =
                      tx.gateway === 'payos'
                        ? 'PayOS'
                        : tx.gateway === 'sepay'
                        ? 'SePay'
                        : tx.gateway === 'bank_bridge_mb'
                        ? 'MB Bank (Tự động)'
                        : tx.gateway === 'bank_bridge_vcb'
                        ? 'Vietcombank (Tự động)'
                        : tx.gateway === 'bank_bridge_stb'
                        ? 'Sacombank (Tự động)'
                        : tx.gateway === 'bank_bridge'
                        ? 'Ngân hàng trực tiếp'
                        : tx.gateway === 'manual_donate'
                        ? 'Ủng hộ tùy tâm'
                        : tx.gateway === 'manual_request'
                        ? 'Chuyển khoản tay'
                        : 'Tự động';
                    const timeStr = new Date(Number(tx.paidAt || tx.createdAt) || Date.now()).toLocaleString('vi-VN');
                    return (
                      <div
                        key={tx.id}
                        className={`p-3.5 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                          isPaid
                            ? 'bg-white dark:bg-[#09090B] border-emerald-200 dark:border-emerald-800/60'
                            : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProfileStudent(tx.username);
                                setTempNoteText('');
                              }}
                              className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                            >
                              {tx.userName || tx.username} (@{tx.username})
                            </button>
                            <span
                              className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                                isPaid
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                                  : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                              }`}
                            >
                              {isPaid ? 'Đã nhận' : 'Chờ xác nhận'}
                            </span>
                            <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]">
                              {gwLabel}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                            {tx.itemLabel}
                            {tx.orderCode ? ` · Mã ${tx.orderCode}` : ''}
                          </p>
                          {tx.note && (
                            <p className="text-xs italic text-[#475569] dark:text-[#A1A1AA]">
                              &ldquo;{tx.note}&rdquo;
                            </p>
                          )}
                          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">{timeStr}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            +{formatVndCurrency(tx.amount)}
                          </span>
                          {!isPaid && (
                            <button
                              type="button"
                              disabled={busyTxId === tx.id}
                              onClick={async () => {
                                setBusyTxId(tx.id);
                                try {
                                  const snap = await dispatchSyncAction?.('CONFIRM_PAYMENT_TRANSACTION', { transactionId: tx.id });
                                  if (snap) showToast?.(`Đã xác nhận nhận ${formatVndCurrency(tx.amount)} từ @${tx.username}!`);
                                } finally {
                                  setBusyTxId('');
                                }
                              }}
                              className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" /> Xác nhận
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyTxId === tx.id}
                            onClick={async () => {
                              if (!window.confirm(`Xóa bản ghi giao dịch của @${tx.username}?`)) return;
                              setBusyTxId(tx.id);
                              try {
                                await dispatchSyncAction?.('DELETE_PAYMENT_TRANSACTION', { transactionId: tx.id });
                              } finally {
                                setBusyTxId('');
                              }
                            }}
                            title="Xóa bản ghi này"
                            className="p-1.5 rounded-md text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Submit New Feedback Card */}
            <form
              onSubmit={handleSendAdminFeedback}
              className={`xl:col-span-5 ${profileCardCls} p-5 sm:p-6 space-y-4 h-fit`}
            >
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                  Gửi Góp Ý &amp; Yêu Cầu Tính Năng
                </h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-2">
                  Phân loại góp ý
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'feature', label: 'Tính năng mới' },
                    { id: 'ui', label: 'Giao diện / UX' },
                    { id: 'bug', label: 'Báo lỗi hệ thống' },
                    { id: 'other', label: 'Góp ý khác' }
                  ].map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setFbCategory(cat.id)}
                      className={`px-3 py-2 rounded-md border text-xs font-semibold text-left transition-colors ${
                        fbCategory === cat.id
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#94A3B8]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1.5">
                  Nội dung chi tiết
                </label>
                <textarea
                  rows={5}
                  maxLength={2000}
                  value={fbContent}
                  onChange={e => setFbContent(e.target.value)}
                  placeholder="Ví dụ: Em muốn có thêm phần luyện phát âm từng từ vựng, hoặc giáo viên muốn lọc điểm theo từng tuần..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none resize-y"
                />
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 text-right">{fbContent.length}/2000 ký tự</p>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#475569] dark:text-[#A1A1AA] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={fbPrivate}
                  onChange={e => setFbPrivate(e.target.checked)}
                  className="w-4 h-4 rounded border-[#CBD5E1] dark:border-[#3F3F46] text-[#0369A1] accent-[#0369A1]"
                />
                <span>Gửi riêng tư (chỉ bạn và Quản trị hệ thống đọc được)</span>
              </label>

              <button
                type="submit"
                disabled={sendingFeedback}
                className="!mt-4 w-full py-2.5 px-5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-55 text-white text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" /> {sendingFeedback ? 'Đang gửi...' : 'Gửi Góp Ý Đến Quản Trị'}
              </button>
            </form>

            {/* Feedback List & Admin Triage Board */}
            <div className={`xl:col-span-7 ${profileCardCls} p-5 sm:p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                    Bảng Góp Ý &amp; Tiến Độ ({filteredFeedbacks.length})
                  </h2>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                  {[
                    { id: 'all', label: `Tất cả (${adminFeedbacks.length})` },
                    { id: 'new', label: `Mới (${adminFeedbacks.filter(f => f.status === 'new').length})` },
                    { id: 'planned', label: `Đang làm (${adminFeedbacks.filter(f => f.status === 'planned').length})` },
                    { id: 'done', label: `Đã thêm (${adminFeedbacks.filter(f => f.status === 'done').length})` }
                  ].map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setFbStatusFilter(st.id)}
                      className={`px-2.5 py-1.5 rounded-md border transition-colors ${
                        fbStatusFilter === st.id
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredFeedbacks.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <MessageSquare className="w-7 h-7 text-[#CBD5E1] dark:text-[#3F3F46] mx-auto" />
                  <p className="text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">
                    Chưa có góp ý nào trong mục này.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredFeedbacks.map(fb => {
                    const catLabel =
                      fb.category === 'bug'
                        ? 'Báo lỗi'
                        : fb.category === 'ui'
                        ? 'Giao diện'
                        : fb.category === 'other'
                        ? 'Khác'
                        : 'Tính năng mới';
                    const statusBadge =
                      fb.status === 'done'
                        ? { text: 'Đã thêm tính năng', cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60', Icon: CheckCircle2 }
                        : fb.status === 'planned'
                        ? { text: 'Đang triển khai', cls: 'bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60', Icon: Clock }
                        : { text: 'Mới gửi', cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60', Icon: Clock };
                    const StatusIcon = statusBadge.Icon;
                    const canDeleteFb = isViewerSuperAdmin || fb.authorUsername === currentUser?.username;
                    const canReplyFb = Boolean(
                      isViewerSuperAdmin ||
                      fb.authorUsername === currentUser?.username ||
                      (currentUser?.role === 'teacher' && !fb.isPrivate)
                    );
                    const canManageStatus = Boolean(
                      isViewerSuperAdmin || (currentUser?.role === 'teacher' && !fb.isPrivate)
                    );
                    const isUnreadForMe = isViewerStaff
                      ? Boolean(fb.unreadByAdmin)
                      : Boolean(fb.authorUsername === currentUser?.username && fb.unreadByAuthor);
                    const threadMessages =
                      Array.isArray(fb.messages) && fb.messages.length > 0
                        ? fb.messages
                        : [
                            {
                              id: `${fb.id}_init`,
                              senderUsername: fb.authorUsername,
                              senderName: fb.authorName || fb.authorUsername,
                              senderRole: fb.authorRole || 'student',
                              isAdmin: fb.authorRole === 'superadmin' || fb.authorRole === 'teacher',
                              text: fb.content,
                              createdAt: fb.createdAt
                            },
                            ...(fb.adminReply
                              ? [
                                  {
                                    id: `${fb.id}_legacy`,
                                    senderUsername: 'tuanpro123s',
                                    senderName: 'Quản Trị Hệ Thống',
                                    senderRole: 'superadmin',
                                    isAdmin: true,
                                    text: fb.adminReply,
                                    createdAt: fb.repliedAt || fb.createdAt
                                  }
                                ]
                              : [])
                          ];
                    const draftStatus = statusDrafts[fb.id] || fb.status || 'new';
                    const draftReply = replyDrafts[fb.id] || '';

                    return (
                      <div
                        key={fb.id}
                        onClick={() => handleMarkFeedbackThreadRead(fb)}
                        className={`rounded-lg border p-4 space-y-3 transition-colors ${
                          isUnreadForMe
                            ? 'border-[#0369A1] dark:border-[#38BDF8] bg-[#F0F9FF]/60 dark:bg-sky-950/20'
                            : 'border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {isUnreadForMe && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold">
                                Tin mới
                              </span>
                            )}
                            <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                              {fb.authorName || fb.authorUsername}
                            </span>
                            <span className="text-xs font-mono text-[#475569] dark:text-[#A1A1AA]">@{fb.authorUsername}</span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                              {fb.authorRole === 'teacher' ? 'Giáo viên' : fb.authorRole === 'superadmin' ? 'Quản trị' : 'Học viên'}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]">
                              {catLabel}
                            </span>
                            {fb.isPrivate && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60">
                                <Lock className="w-2.5 h-2.5" /> Riêng tư
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {canManageStatus ? (
                              <select
                                value={draftStatus}
                                onClick={e => e.stopPropagation()}
                                onChange={e => {
                                  const nextVal = e.target.value;
                                  setStatusDrafts(prev => ({ ...prev, [fb.id]: nextVal }));
                                  handleUpdateFeedbackByAdmin(fb, nextVal);
                                }}
                                className="px-2 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                                title="Đổi trạng thái xử lý góp ý"
                              >
                                <option value="new">Mới gửi</option>
                                <option value="planned">Đang triển khai</option>
                                <option value="done">Đã thêm tính năng</option>
                              </select>
                            ) : (
                              <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md border ${statusBadge.cls}`}>
                                <StatusIcon className="w-3 h-3" /> {statusBadge.text}
                              </span>
                            )}
                            {canDeleteFb && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  handleDeleteFeedbackItem(fb.id);
                                }}
                                title="Xóa góp ý"
                                className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Continuous Threaded Conversation Messages */}
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {threadMessages.map(msg => {
                            const isStaffMsg = Boolean(msg.isAdmin || msg.senderRole === 'superadmin' || msg.senderRole === 'teacher');
                            const isMine = msg.senderUsername === currentUser?.username;
                            return (
                              <div
                                key={msg.id}
                                className={`rounded-lg px-3.5 py-2.5 border text-xs space-y-1 ${
                                  isStaffMsg
                                    ? 'bg-[#F0F9FF] dark:bg-sky-950/35 border-[#BAE6FD] dark:border-sky-800/60'
                                    : isMine
                                    ? 'bg-white dark:bg-[#18181B] border-[#CBD5E1] dark:border-[#3F3F46]'
                                    : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A]'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                                    {isStaffMsg && <ShieldAlert className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />}
                                    <span>{msg.senderName || msg.senderUsername}</span>
                                    <span className="font-normal text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-[#A1A1AA]">
                                      {msg.senderRole === 'superadmin' ? 'Quản trị' : msg.senderRole === 'teacher' ? 'Giáo viên' : 'Học viên'}
                                    </span>
                                  </span>
                                  <span className="text-[11px] text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                                    {msg.createdAt}
                                  </span>
                                </div>
                                <p className="text-sm text-[#0F172A] dark:text-[#FAFAFA] whitespace-pre-wrap leading-relaxed">
                                  {msg.text}
                                </p>
                              </div>
                            );
                          })}
                        </div>

                        {/* Continuous Two-Way Reply Box (Both Student Author & Admin/Teacher) */}
                        {canReplyFb && (
                          <form
                            onSubmit={e => {
                              e.preventDefault();
                              handleReplyFeedbackThread(fb);
                            }}
                            onClick={e => e.stopPropagation()}
                            className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row gap-2"
                          >
                            <input
                              type="text"
                              value={draftReply}
                              onFocus={() => handleMarkFeedbackThreadRead(fb)}
                              onChange={e => setReplyDrafts(prev => ({ ...prev, [fb.id]: e.target.value }))}
                              placeholder={
                                isViewerStaff
                                  ? 'Nhập tin nhắn trả lời học viên...'
                                  : 'Nhắn thêm phản hồi cho Quản trị viên...'
                              }
                              className="flex-1 min-w-0 px-3 py-2 text-xs bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={Boolean(replyingFeedbackId)}
                              className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-55 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                            >
                              <Send className="w-3.5 h-3.5" /> {replyingFeedbackId === fb.id ? 'Đang gửi...' : 'Gửi tin nhắn'}
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })() : isTargetTeacher ? (
        <>
          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-2 sm:grid-cols-4 gap-px mb-6">
            <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Kho Đề Thi
              </p>
              <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{tests.length}</p>
              <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block">{publicTests.length} đề công khai</span>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Bài Đã Chấm
              </p>
              <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{totalGradedByTeacher}</p>
              <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block">Writing &amp; Nhận xét</span>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Phòng Game
              </p>
              <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{totalActiveRooms}</p>
              <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-mono">PIN: {currentRoomPin}</span>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Thành Viên Lớp
              </p>
              <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                {allMembers.filter(m => m.role !== 'teacher').length}
              </p>
              <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block">Học viên đang học</span>
            </div>
          </div>

          {/* Contact & Support Info */}
          <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2 mb-4">
              <Phone className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
              Thông Tin Liên Hệ &amp; Hỗ Trợ Học Viên
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <a
                href={BRAND_INFO.phoneHref}
                className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors flex items-start gap-2.5"
              >
                <Phone className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase text-[11px]">Hotline / Zalo</p>
                  <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm mt-0.5">{BRAND_INFO.phoneDisplay}</p>
                </div>
              </a>
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase text-[11px]">Cơ Sở Giảng Dạy</p>
                  <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] mt-0.5 leading-snug">{BRAND_INFO.address}</p>
                </div>
              </div>
              <a
                href={BRAND_INFO.facebookUrl}
                target="_blank"
                rel="noreferrer"
                className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors flex items-start gap-2.5"
              >
                <Globe className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase text-[11px]">Facebook Fanpage</p>
                  <p className="font-semibold text-[#0369A1] dark:text-[#38BDF8] mt-0.5 truncate flex items-center gap-1">
                    {BRAND_INFO.facebookHandle} <ExternalLink className="w-3 h-3 shrink-0" />
                  </p>
                </div>
              </a>
              <a
                href={BRAND_INFO.blogUrl}
                target="_blank"
                rel="noreferrer"
                className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors flex items-start gap-2.5"
              >
                <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase text-[11px]">Blog Tài Liệu IELTS</p>
                  <p className="font-semibold text-[#0369A1] dark:text-[#38BDF8] mt-0.5 truncate flex items-center gap-1">
                    luyenthiieltsnhatrang <ExternalLink className="w-3 h-3 shrink-0" />
                  </p>
                </div>
              </a>
            </div>
          </div>

          {/* Public Exams Showcase */}
          <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
            <div className="flex flex-wrap justify-between items-center gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A] mb-4">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Đề Thi Thử IELTS Đang Phát Hành ({publicTests.length})
              </h2>
              {isTeacherViewer && (
                <button
                  type="button"
                  onClick={() => setView('TEACHER_DASHBOARD')}
                  className="px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                >
                  Quản Lý Kho Đề →
                </button>
              )}
            </div>
            {publicTests.length === 0 ? (
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] text-center py-6">Hiện chưa có đề thi công khai nào.</p>
            ) : (() => {
              const normPubQuery = String(publicTestsSearch || '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/đ/g, 'd')
                .replace(/Đ/g, 'd')
                .toLowerCase()
                .trim();
              const getPubTs = (t, idx) => {
                const direct = Number(t?.createdAt || t?.updatedAt || 0);
                if (Number.isFinite(direct) && direct > 0) return direct;
                const m = String(t?.id || '').match(/(\d{10,13})/);
                if (m) {
                  const n = Number(m[1]);
                  if (Number.isFinite(n) && n > 0) return n;
                }
                return idx;
              };
              const filteredPubTests = publicTests
                .filter(t => {
                  if (!normPubQuery) return true;
                  const hay = String(`${t.title || ''} ${t.description || ''}`)
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/đ/g, 'd')
                    .replace(/Đ/g, 'd')
                    .toLowerCase();
                  return hay.includes(normPubQuery);
                })
                .map((t, idx) => ({ t, idx }))
                .sort((a, b) => {
                  if (publicTestsSort === 'oldest') return getPubTs(a.t, a.idx) - getPubTs(b.t, b.idx);
                  if (publicTestsSort === 'most_purchased') {
                    const diff = (Number(b.t?.purchaseCount) || 0) - (Number(a.t?.purchaseCount) || 0);
                    if (diff !== 0) return diff;
                    return (Number(b.t?.attemptCount) || 0) - (Number(a.t?.attemptCount) || 0);
                  }
                  if (publicTestsSort === 'popular') {
                    const sb = (Number(b.t?.attemptCount) || 0) + (Number(b.t?.purchaseCount) || 0);
                    const sa = (Number(a.t?.attemptCount) || 0) + (Number(a.t?.purchaseCount) || 0);
                    if (sb !== sa) return sb - sa;
                  }
                  return getPubTs(b.t, b.idx) - getPubTs(a.t, a.idx);
                })
                .map(x => x.t);
              const PUBLIC_TESTS_PER_PAGE = 9;
              const pubSlice = paginateItems(filteredPubTests, publicTestsPage, PUBLIC_TESTS_PER_PAGE);

              return (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="relative flex-1 sm:max-w-sm">
                      <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={publicTestsSearch}
                        onChange={e => setPublicTestsSearch(e.target.value)}
                        placeholder="Tìm kiếm đề thi theo tên hoặc mô tả..."
                        className="w-full pl-8 pr-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                      />
                    </div>
                    <select
                      value={publicTestsSort}
                      onChange={e => setPublicTestsSort(e.target.value)}
                      aria-label="Sắp xếp đề thi đang phát hành"
                      className="px-2.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8] cursor-pointer"
                    >
                      <option value="newest">Mới nhất</option>
                      <option value="oldest">Cũ nhất</option>
                      <option value="popular">Sử dụng nhiều nhất</option>
                      <option value="most_purchased">Mua nhiều nhất</option>
                    </select>
                  </div>

                  {filteredPubTests.length === 0 ? (
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] text-center py-6">
                      Không tìm thấy đề thi nào khớp với &quot;{publicTestsSearch.trim()}&quot;.
                    </p>
                  ) : (
                    <>
                      {pubSlice.totalPages > 1 && (
                        <ListPaginationBar
                          currentPage={pubSlice.safePage}
                          totalItems={pubSlice.totalItems}
                          pageSize={PUBLIC_TESTS_PER_PAGE}
                          onPageChange={setPublicTestsPage}
                          itemLabel="đề thi"
                        />
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {pubSlice.pageItems.map(t => (
                          <div
                            key={t.id}
                            className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-4 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] line-clamp-2">{t.title}</p>
                              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 line-clamp-2">
                                {t.description || 'Đề thi thử IELTS Full 4 kỹ năng.'}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                                <span className="inline-flex items-center gap-1 font-medium text-[#0369A1] dark:text-[#38BDF8]">
                                  <ShoppingBag className="w-3 h-3" /> {Number(t.purchaseCount) || 0} lượt mua
                                </span>
                                {Number(t.attemptCount) > 0 && <span>· {Number(t.attemptCount)} lượt làm</span>}
                              </div>
                            </div>
                            {startExam && (
                              <button
                                type="button"
                                onClick={() => startExam(t.id)}
                                className="w-full py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                              >
                                <Play className="w-3.5 h-3.5 fill-white" /> Làm Đề Này
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      {pubSlice.totalPages > 1 && (
                        <ListPaginationBar
                          currentPage={pubSlice.safePage}
                          totalItems={pubSlice.totalItems}
                          pageSize={PUBLIC_TESTS_PER_PAGE}
                          onPageChange={setPublicTestsPage}
                          itemLabel="đề thi"
                        />
                      )}
                    </>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Gói Thành Viên 1 Tháng & Đặc Quyền IELTS VIP cho Giáo viên (không phải Super Admin) */}
          {isTargetTeacher && !isTargetSuperAdmin && (isSelf || isViewerSuperAdmin) && (
            <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-500" />
                    Gói Thành Viên 1 Tháng &amp; Đặc Quyền IELTS VIP
                  </h2>
                </div>
                {studentHasAieoVip && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#991B1B] text-[#FFFFFF] border border-[#EF4444] text-xs font-semibold">
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                    IELTS VIP Active {aieoVipRemainingText ? `• ${aieoVipRemainingText}` : ''}
                  </span>
                )}
              </div>
              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                      Gói Tháng IELTS VIP
                    </span>
                    <span className="text-xs font-semibold text-[#09090B] bg-[#F59E0B] px-2.5 py-0.5 rounded-md whitespace-nowrap">
                      {aieoVipPriceLabel}/1 tháng
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                    Mở khóa 30 ngày Avatar Động (.GIF/.WebP), Màu Chữ Tên, Khung Viền Avatar, Viền Bìa LED Neon &amp; danh hiệu IELTS VIP cho tài khoản giáo viên.
                  </p>
                  <p className={`text-xs font-semibold ${studentHasAieoVip ? 'text-[#0F172A] dark:text-[#FAFAFA]' : 'text-[#475569] dark:text-[#A1A1AA]'}`}>
                    {studentHasAieoVip
                      ? `Đang mở VIP (${aieoVipRemainingText || '30 ngày'})`
                      : 'Chưa kích hoạt gói IELTS VIP'}
                  </p>
                </div>
                {isSelf && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="teacher-profile-buy-vip-btn"
                      onClick={() =>
                        setCheckoutModalState({
                          itemType: 'aieo_vip',
                          itemId: '',
                          itemLabel: 'Gói IELTS VIP Full Quyền (1 Tháng)',
                          itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND,
                          renew: studentHasAieoVip
                        })
                      }
                      className="py-2 px-3.5 rounded-md bg-[#991B1B] hover:bg-[#B91C1C] text-[#FFFFFF] text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                    >
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {studentHasAieoVip
                          ? `Gia hạn VIP +30N (${aieoVipPriceLabel})`
                          : `Mua Gói IELTS VIP (${aieoVipPriceLabel})`}
                      </span>
                    </button>
                    {studentHasAieoVip && (
                      <button
                        type="button"
                        onClick={openCustomizeModal}
                        className="py-2 px-3 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                      >
                        Đổi Ảnh Bìa / Tùy Chỉnh VIP
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* KHU VỰC 1: THỰC CHIẾN & MOCK TEST (Tính Band chuẩn IELTS) */}
          <div className="mb-6 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                Thực Chiến &amp; Mock Test (Band Chuẩn IELTS)
              </h2>
              <span className="text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA]">
                Chỉ tính các bài thi Thực Chiến / Mock Test · không gộp bài lẻ Daily Zone
              </span>
            </div>
            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-2 sm:grid-cols-4 gap-px">
              <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Số Lần Thi
                </p>
                <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  {totalAttempts} <span className="text-xs font-normal text-[#475569] dark:text-[#A1A1AA]">bài Mock</span>
                </p>
                {dailyStats.totalAttempts > 0 && (
                  <span className="text-[11px] block text-[#64748B] dark:text-[#A1A1AA] tabular-nums">
                    + {dailyStats.totalAttempts} bài Daily Zone bên dưới
                  </span>
                )}
              </div>

              <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Band Cao Nhất
                </p>
                <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{highestBand ?? '-'}</p>
                <span className="text-[11px] block text-[#64748B] dark:text-[#A1A1AA]">
                  {highestBand !== null ? 'Từ bài Mock Test đã duyệt' : 'Chưa có bài Mock Test'}
                </span>
              </div>

              <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                  <BarChart2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Overall TB
                </p>
                <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{overallAvg ?? '-'}</p>
                {totalAttempts > 0 && (
                  <span className="text-xs block font-medium text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                    L {avgListening ?? '-'} · R {avgReading ?? '-'} · W {avgWriting ?? '-'} · S {avgSpeaking ?? '-'}
                  </span>
                )}
              </div>

              {isTeacherViewer ? (
                <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Chuyển Tab
                  </p>
                  <p className={`text-xl font-bold ${avgTabSwitches <= 1 ? 'text-[#0F172A] dark:text-[#FAFAFA]' : 'text-amber-600 dark:text-amber-400'}`}>
                    {avgTabSwitches <= 1 ? 'An toàn' : 'Cần chú ý'}
                  </p>
                  <span className="text-xs block text-[#475569] dark:text-[#A1A1AA] tabular-nums">TB {avgTabSwitches} lần/bài</span>
                </div>
              ) : (
                <div className="bg-white dark:bg-[#18181B] p-4 space-y-1">
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Mục Tiêu Band
                  </p>
                  <p className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                    Band {student.targetBand || '8.0'}
                  </p>
                  <span className="text-xs block text-[#475569] dark:text-[#A1A1AA]">
                    {highestBand !== null && highestBand >= (student.targetBand || 8.0)
                      ? 'Đã chạm mốc mục tiêu'
                      : highestBand !== null
                        ? `Cần thêm ${((student.targetBand || 8.0) - highestBand).toFixed(1)} Band`
                        : 'Chưa có bài Mock Test'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* KHU VỰC 2: LUYỆN TẬP DAILY ZONE (Tách riêng theo từng kỹ năng) */}
          <div className={`${profileCardCls} p-4 sm:p-5 mb-6`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Luyện Tập Daily Zone
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 tabular-nums">
                  {dailyStats.totalAttempts} bài
                </span>
              </h2>
              <span className="text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA]">
                Daily Reading tính theo số câu đúng (không quy Band) · Listening full 40 câu &amp; W/S tính Band
              </span>
            </div>

            <div className="mt-3.5 overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-2 sm:grid-cols-4 gap-px">
              {/* Daily Reading — Raw Score ONLY */}
              <div className="bg-white dark:bg-[#18181B] p-3.5 space-y-1">
                <p className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Daily Reading
                </p>
                <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  {dailyStats.reading.bestShortLabel ? `${dailyStats.reading.bestShortLabel} câu` : '-'}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  {dailyStats.reading.count > 0
                    ? `TB ${dailyStats.reading.avgPct ?? 0}% (${dailyStats.reading.totalRaw}/${dailyStats.reading.totalPossible}) · ${dailyStats.reading.count} bài`
                    : 'Chưa làm bài nào'}
                </p>
              </div>

              {/* Daily Listening — Full 40q Band */}
              <div className="bg-white dark:bg-[#18181B] p-3.5 space-y-1">
                <p className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <Headphones className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Daily Listening
                </p>
                <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  {dailyStats.listening.avgBand !== null ? `Band ${dailyStats.listening.avgBand}` : '-'}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  {dailyStats.listening.count > 0
                    ? `Cao nhất: ${dailyStats.listening.bestBand ?? '-'} · ${dailyStats.listening.count} bài`
                    : 'Chưa làm bài nào'}
                </p>
              </div>

              {/* Daily Writing — Band */}
              <div className="bg-white dark:bg-[#18181B] p-3.5 space-y-1">
                <p className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Daily Writing
                </p>
                <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  {dailyStats.writing.avgBand !== null ? `Band ${dailyStats.writing.avgBand}` : '-'}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  {dailyStats.writing.gradedCount > 0
                    ? `Cao nhất: ${dailyStats.writing.bestBand ?? '-'} · ${dailyStats.writing.count} bài`
                    : dailyStats.writing.count > 0
                      ? `${dailyStats.writing.count} bài (đang chờ duyệt)`
                      : 'Chưa làm bài nào'}
                </p>
              </div>

              {/* Daily Speaking — Band */}
              <div className="bg-white dark:bg-[#18181B] p-3.5 space-y-1">
                <p className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" /> Daily Speaking
                </p>
                <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  {dailyStats.speaking.avgBand !== null ? `Band ${dailyStats.speaking.avgBand}` : '-'}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  {dailyStats.speaking.gradedCount > 0
                    ? `Cao nhất: ${dailyStats.speaking.bestBand ?? '-'} · ${dailyStats.speaking.count} bài`
                    : dailyStats.speaking.count > 0
                      ? `${dailyStats.speaking.count} bài (đang chờ duyệt)`
                      : 'Chưa làm bài nào'}
                </p>
              </div>
            </div>
          </div>

          {/* Mục Tiêu & Tiến Độ Từng Kỹ Năng (Overall col-span-2 on Mobile + 2x2 L/R/W/S, 5 cols on Desktop) */}
          <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Target className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Mục Tiêu &amp; Tiến Độ Từng Kỹ Năng (Thực Chiến)
              </h2>
              {canEditTargetInfo && (
                <button
                  type="button"
                  onClick={() =>
                    setEditingTargetUser({
                      username: student.username,
                      name: student.name || '',
                      role: student.role || 'student',
                      targetBand: student.targetBand || 7.5,
                      targetListening: student.targetListening ?? '',
                      targetReading: student.targetReading ?? '',
                      targetWriting: student.targetWriting ?? '',
                      targetSpeaking: student.targetSpeaking ?? '',
                      studyGoal: student.studyGoal || '',
                      avatarUrl: student.avatarUrl || ''
                    })
                  }
                  className={profileActionBtnCls}
                >
                  <Edit className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA]" /> Cài Mục Tiêu 4 Kỹ Năng
                </button>
              )}
            </div>
            <div className="mt-4 overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-2 sm:grid-cols-5 gap-px">
              {[
                {
                  key: 'overall',
                  label: 'Band Overall',
                  actual: overallAvg,
                  count: approvedMockCount,
                  target: student.targetBand ?? 7.5,
                  spanCls: 'col-span-2 sm:col-span-1'
                },
                {
                  key: 'listening',
                  label: 'Listening',
                  actual: avgListening,
                  count: mockStats.listeningCount,
                  target: student.targetListening ?? student.targetBand ?? 7.5,
                  spanCls: ''
                },
                {
                  key: 'reading',
                  label: 'Reading',
                  actual: avgReading,
                  count: mockStats.readingCount,
                  target: student.targetReading ?? student.targetBand ?? 7.5,
                  spanCls: ''
                },
                {
                  key: 'writing',
                  label: 'Writing',
                  actual: avgWriting,
                  count: mockStats.writingCount,
                  target: student.targetWriting ?? student.targetBand ?? 7.5,
                  spanCls: ''
                },
                {
                  key: 'speaking',
                  label: 'Speaking',
                  actual: avgSpeaking,
                  count: mockStats.speakingCount,
                  target: student.targetSpeaking ?? student.targetBand ?? 7.5,
                  spanCls: ''
                }
              ].map((sk) => {
                const actualNum = sk.actual !== null ? Number(sk.actual) : null;
                const targetNum = Number(sk.target) || 7.5;
                const reached = actualNum !== null && actualNum >= targetNum;
                return (
                  <div key={sk.key} className={`bg-white dark:bg-[#18181B] p-3.5 ${sk.spanCls}`}>
                    <p className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA]">
                      {sk.label}
                    </p>
                    <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-1 tabular-nums">
                      {sk.actual ?? '-'}
                      <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] ml-1">
                        / {targetNum}
                      </span>
                    </p>
                    <p className={`text-xs font-semibold mt-0.5 ${
                      reached
                        ? 'text-[#0369A1] dark:text-[#38BDF8]'
                        : 'text-[#475569] dark:text-[#A1A1AA]'
                    }`}>
                      {actualNum === null
                        ? 'Chưa có điểm'
                        : reached
                          ? `Đạt mục tiêu (${sk.count} bài)`
                          : `Thiếu ${(targetNum - actualNum).toFixed(1)} (${sk.count} bài)`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Phân Tích Điểm Yếu Theo Từng Dạng Câu Hỏi IELTS (Reading & Listening) */}
          <StudentQuestionTypeWeaknessCard
            key={activeUsername}
            attempts={studentAttempts}
            tests={tests}
            canInspectAttemptDetails={canInspectAttemptDetails}
            onInspectAttempt={(attemptId) => {
              setSelectedAttemptId(attemptId);
              setPreviousView('STUDENT_PROFILE');
              setView('RESULT_VIEW');
            }}
            serverClockOffsetMs={serverClockOffsetMs}
            cardClassName={profileCardCls}
          />

          {/* Thẻ Ghi Nhớ Từ Vựng Spaced Repetition (SRS SM-2) */}
          {isSelf && (
            <StudentSrsVocabCard
              cards={student.srsVocabCards || []}
              dispatchSyncAction={dispatchSyncAction}
              showToast={showToast}
              cardClassName={profileCardCls}
            />
          )}

      {/* Gói Thành Viên 1 Tháng & Tùy Chỉnh IELTS VIP */}
      {(isSelf || isViewerSuperAdmin) && (
        <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
            <div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-500" />
                Gói Thành Viên 1 Tháng &amp; Đặc Quyền IELTS VIP
              </h2>
            </div>
            {studentHasAieoVip && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#991B1B] text-[#FFFFFF] border border-[#EF4444] text-xs font-semibold">
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                IELTS VIP Active {aieoVipRemainingText ? `• ${aieoVipRemainingText}` : ''}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] dark:divide-[#27272A] mt-4">
            {/* Card 1: Đề Lẻ & Combo Thực Chiến 4 Kỹ Năng */}
            <div className="bg-transparent border-0 rounded-none py-3 md:py-1 md:pr-5 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Đề Lẻ &amp; Combo Thực Chiến
                  </span>
                  <span className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 px-2.5 py-0.5 rounded-md whitespace-nowrap">
                    {studentRealExamCredits > 0 ? `Đang có ${studentRealExamCredits} lượt` : `Đề lẻ ${singleExamPriceLabel}`}
                  </span>
                </div>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                  Đề lẻ: <b>{singleExamPriceLabel}</b> · 3 Đề: <b>{combo3PriceLabel}</b> · 5 Đề: <b>{combo5PriceLabel}</b> · 8 Đề: <b>{combo8PriceLabel}</b> · 10 Đề: <b>{combo10PriceLabel}</b>.
                </p>
                <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                  Đang có {studentRealExamCredits} lượt · Tổng đã nạp {studentPurchasedCount} đề
                  {studentPurchaseTier
                    ? ` · Hạng ${studentPurchaseTier.label}`
                    : studentNextTier
                    ? ` · Còn ${studentNextTier.minExams - studentPurchasedCount} đề lên ${studentNextTier.label}`
                    : ''}
                </p>
                {studentNextTier && (
                  <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                    Mốc tiếp theo: <b>{studentNextTier.label}</b> ({studentNextTier.minExams} đề) · Cao nhất: <b>{EXAM_PURCHASE_TIERS[EXAM_PURCHASE_TIERS.length - 1].label}</b> ({EXAM_PURCHASE_TIERS[EXAM_PURCHASE_TIERS.length - 1].minExams} đề) ·{' '}
                    <button
                      type="button"
                      onClick={() => setShowExamTierGuideModal(true)}
                      className="font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                    >
                      Xem cách mở &amp; cài đặt
                    </button>
                  </p>
                )}
              </div>
              {isSelf && (
                <button
                  type="button"
                  onClick={() => (onOpenRealExamPricing ? onOpenRealExamPricing() : setView('HOME'))}
                  className="w-full py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                >
                  Mua Lượt &amp; Xem Bảng Giá Combo
                </button>
              )}
            </div>

            {/* Card 2: Gói Tháng IELTS VIP (hidden for Guest accounts) */}
            {!currentUser?.isGuest && (
            <div className="bg-transparent border-0 rounded-none py-3 md:py-1 md:pl-5 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-amber-500" /> Gói Tháng IELTS VIP
                  </span>
                  <span className="text-xs font-semibold text-[#09090B] bg-[#F59E0B] px-2.5 py-0.5 rounded-md whitespace-nowrap">
                    {aieoVipPriceLabel}/1 tháng
                  </span>
                </div>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                  Kho Từ Vựng Writing/Speaking/Collocation · Đấu Trường Game (Solo &amp; Team) · Màu Chữ Tên, Khung Viền Avatar &amp; Ảnh Bìa Hồ Sơ.
                </p>
                <p className={`text-xs font-semibold ${studentHasAieoVip ? 'text-[#0F172A] dark:text-[#FAFAFA]' : 'text-[#475569] dark:text-[#A1A1AA]'}`}>
                  {studentHasAieoVip
                    ? `Đang mở VIP (${aieoVipRemainingText || '30 ngày'})`
                    : 'Gói đặc quyền tháng (bao gồm mở khóa Ảnh Bìa riêng)'}
                </p>
              </div>
              {isSelf && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCheckoutModalState({
                        itemType: 'aieo_vip',
                        itemId: '',
                        itemLabel: 'Gói IELTS VIP Full Quyền (1 Tháng)',
                        itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND,
                        renew: studentHasAieoVip
                      })
                    }
                    className="flex-1 py-2 px-3 rounded-md bg-[#991B1B] hover:bg-[#B91C1C] text-[#FFFFFF] text-xs font-semibold transition-colors"
                  >
                    {studentHasAieoVip
                      ? `Gia hạn VIP +30N (${aieoVipPriceLabel})`
                      : `Đăng Ký IELTS VIP (${aieoVipPriceLabel})`}
                  </button>
                  {studentHasAieoVip && (
                    <button
                      type="button"
                      onClick={openCustomizeModal}
                      className="py-2 px-3 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                    >
                      Đổi Ảnh Bìa Ngay
                    </button>
                  )}
                </div>
              )}
            </div>
            )}
          </div>

          {isSelf && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const clean = voucherCodeInput.trim().toUpperCase();
                if (!clean || isRedeemingVoucher) return;
                setIsRedeemingVoucher(true);
                try {
                  const snap = await dispatchSyncAction?.('REDEEM_VOUCHER', { code: clean });
                  if (snap) {
                    setVoucherCodeInput('');
                    showToast?.(`Đã áp dụng thành công mã ưu đãi "${clean}"!`);
                  }
                } finally {
                  setIsRedeemingVoucher(false);
                }
              }}
              className="mt-4 pt-4 border-t border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] shrink-0">
                <Key className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                <span>Nhập Mã Ưu Đãi / Giftcode:</span>
              </div>
              <input
                type="text"
                value={voucherCodeInput}
                onChange={e => setVoucherCodeInput(e.target.value.toUpperCase())}
                placeholder="VD: MSNHU2026"
                className="flex-1 px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold uppercase text-[#0F172A] dark:text-[#FAFAFA]"
              />
              <button
                type="submit"
                disabled={isRedeemingVoucher || !voucherCodeInput.trim()}
                className="px-4 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] disabled:opacity-50 text-white text-xs font-semibold shrink-0"
              >
                {isRedeemingVoucher ? 'Đang áp dụng...' : 'Áp Dụng Mã'}
              </button>
              {student.activeVipDiscountVoucher?.code && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Đang có mã giảm {student.activeVipDiscountVoucher.pct}% VIP ({student.activeVipDiscountVoucher.code})
                </span>
              )}
            </form>
          )}

          {!currentUser?.isGuest && renderVipAppearanceSwitches()}
        </div>
      )}

      {/* SECTION 1: TIẾN TRÌNH & ĐỘT PHÁ ĐIỂM SỐ QUA CÁC LẦN THI (SCORE PROGRESSION TIMELINE) */}
      <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            Tiến Trình Điểm Số Qua Các Lần Thi
          </h2>

          {bandGrowth && Number(bandGrowth) > 0 && (
            <span className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              Tăng trưởng: +{bandGrowth} Band Overall
            </span>
          )}
        </div>

        {totalAttempts === 0 ? (
          <div className="p-8 text-center text-[#475569] dark:text-[#A1A1AA] text-xs">
            Học viên chưa có bài thi nào để phân tích tiến trình điểm.
          </div>
        ) : (
          <div className="space-y-5">
            {/* Chronological Trajectory Cards (capped at latest 12 by default to prevent DOM lag) */}
            {(() => {
              const visibleTimeline = showAllTimelineCards
                ? chronologicalAttempts
                : chronologicalAttempts.slice(-12);
              const idxOffset = Math.max(0, chronologicalAttempts.length - visibleTimeline.length);
              return (
                <>
                  {chronologicalAttempts.length > 12 && (
                    <div className="flex items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#A1A1AA] flex-wrap">
                      <span>
                        Hiển thị <b>{visibleTimeline.length}</b> / <b>{chronologicalAttempts.length}</b> lần thi gần nhất
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllTimelineCards(prev => !prev)}
                        className="px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-slate-100 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-semibold transition-colors"
                      >
                        {showAllTimelineCards
                          ? 'Thu gọn 12 lần gần nhất'
                          : `Xem tất cả ${chronologicalAttempts.length} lần thi`}
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {visibleTimeline.map((att, localIdx) => {
                      const idx = idxOffset + localIdx;
                      const showScores = isAttemptApprovedForViewer(att);
                      return (
                      <div
                        key={att.id}
                        className={`rounded-lg p-4 border transition-colors ${
                          idx === chronologicalAttempts.length - 1
                            ? 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#0369A1]/60 dark:border-[#38BDF8]/50'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A]'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-3">
                          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                            idx === chronologicalAttempts.length - 1
                              ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                              : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A]'
                          }`}>
                            Lần #{idx + 1} {idx === chronologicalAttempts.length - 1 ? '(Gần nhất)' : ''}
                          </span>
                          <div className="text-right">
                            <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-medium block">{att.submittedAt}</span>
                            {Number(att.durationSeconds) > 0 && (
                              <span className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] block">
                                {formatDurationVi(att.durationSeconds)}
                                {att.timelinessStatus === 'late' ? ` • Trễ ${att.lateByMinutes || 1}p` : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm mb-3 line-clamp-1">{att.testTitle}</p>

                        <div className="flex items-center justify-between py-2 border-y border-[#E2E8F0] dark:border-[#27272A] mb-3">
                          <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold">Band Overall:</span>
                          <span className={`font-bold bg-white dark:bg-[#18181B] px-2.5 py-0.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] tabular-nums ${showScores && typeof att.overallBand === 'number' ? 'text-lg text-[#0F172A] dark:text-[#FAFAFA]' : 'text-xs text-amber-700 dark:text-amber-400'}`}>
                            {showScores ? (att.overallBand ?? 'Ms. Như đang check') : 'Ms. Như đang check'}
                          </span>
                        </div>

                        {/* Skill breakdown mini bars */}
                        <div className="space-y-2 text-xs">
                          <div>
                            <div className="flex justify-between text-[#475569] dark:text-[#A1A1AA] font-medium mb-1">
                              <span className="flex items-center gap-1">
                                <Headphones className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Listening
                              </span>
                              <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                                {typeof att.scores?.listening?.band === 'number'
                                  ? att.scores.listening.band
                                  : showScores
                                  ? '-'
                                  : 'Đang check'}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-[#E2E8F0] dark:bg-[#27272A] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0369A1] dark:bg-[#38BDF8] rounded-full transition-all"
                                style={{
                                  width: `${
                                    typeof att.scores?.listening?.band === 'number'
                                      ? (att.scores.listening.band / 9) * 100
                                      : 0
                                  }%`
                                }}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between text-[#475569] dark:text-[#A1A1AA] font-medium mb-1">
                              <span className="flex items-center gap-1">
                                <BookOpen className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Reading
                              </span>
                              <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                                {typeof att.scores?.reading?.band === 'number'
                                  ? att.scores.reading.band
                                  : showScores
                                  ? '-'
                                  : 'Đang check'}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-[#E2E8F0] dark:bg-[#27272A] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0369A1] dark:bg-[#38BDF8] rounded-full transition-all"
                                style={{
                                  width: `${
                                    typeof att.scores?.reading?.band === 'number'
                                      ? (att.scores.reading.band / 9) * 100
                                      : 0
                                  }%`
                                }}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between text-[#475569] dark:text-[#A1A1AA] font-medium mb-1">
                              <span className="flex items-center gap-1">
                                <PenTool className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> {att.focusSkill === 'speaking' ? 'Speaking' : (att.scores?.speaking ? 'Writing · Speaking' : 'Writing')}
                              </span>
                              <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                                {!showScores
                                  ? 'Ms. Như đang check'
                                  : att.focusSkill === 'speaking'
                                    ? (att.scores?.speaking?.band ?? '-')
                                    : att.scores?.speaking
                                      ? `${att.scores?.writing?.overallBand ?? '-'} · ${att.scores?.speaking?.band ?? '-'}`
                                      : (att.scores?.writing?.overallBand ?? '-')}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-[#E2E8F0] dark:bg-[#27272A] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0369A1] dark:bg-[#38BDF8] rounded-full transition-all"
                                style={{ width: `${showScores ? (((att.focusSkill === 'speaking' ? att.scores?.speaking?.band : att.scores?.writing?.overallBand) || 0) / 9) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {canInspectAttemptDetails && (
                          <button
                            onClick={() => {
                              setSelectedAttemptId(att.id);
                              setPreviousView('STUDENT_PROFILE');
                              setView('RESULT_VIEW');
                            }}
                            className="mt-4 w-full bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold py-2 rounded-md transition-colors"
                          >
                            Xem Chi Tiết Bài Làm →
                          </button>
                        )}
                      </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}

            {/* Skill Growth Highlights */}
            {firstAttempt && latestAttempt && totalAttempts > 1 && (
              <div className="overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-1 sm:grid-cols-3 gap-px">
                {[
                  {
                    key: 'listening',
                    label: 'Tiến Độ Listening',
                    Icon: Headphones,
                    firstBand: firstAttempt.scores?.listening?.band,
                    latestBand: latestAttempt.scores?.listening?.band
                  },
                  {
                    key: 'reading',
                    label: 'Tiến Độ Reading',
                    Icon: BookOpen,
                    firstBand: firstAttempt.scores?.reading?.band,
                    latestBand: latestAttempt.scores?.reading?.band
                  },
                  {
                    key: 'writing',
                    label: 'Tiến Độ Writing',
                    Icon: PenTool,
                    firstBand: firstAttempt.scores?.writing?.overallBand,
                    latestBand: latestAttempt.scores?.writing?.overallBand
                  }
                ].map(({ key, label, Icon, firstBand, latestBand }) => {
                  const hasFirst = typeof firstBand === 'number';
                  const hasLatest = typeof latestBand === 'number';
                  const delta = hasFirst && hasLatest ? latestBand - firstBand : null;
                  return (
                    <div key={key} className="bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 space-y-1">
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> {label}
                      </p>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                        {hasFirst ? `Band ${firstBand}` : 'Chờ chấm'} →{' '}
                        <b>{hasLatest ? `Band ${latestBand}` : 'Chờ chấm'}</b>
                        {delta !== null && (
                          <span
                            className={`text-xs font-semibold ml-1.5 ${
                              delta > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : delta < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-[#475569] dark:text-[#A1A1AA]'
                            }`}
                          >
                            ({delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)})
                          </span>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: BẢNG LỊCH SỬ CHI TIẾT TẤT CẢ CÁC LẦN THI */}
      <div className={`${profileCardCls} p-5 sm:p-6 mb-6 space-y-4`}>
        <div className="flex justify-between items-center gap-3 flex-wrap">
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            Lịch Sử Chi Tiết Từng Lần Thi
          </h2>
          <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] tabular-nums">Tổng cộng: {studentAttempts.length} bài thi</span>
        </div>

        {studentAttempts.length === 0 ? (
          <div className="py-10 border-t border-[#E2E8F0] dark:border-[#27272A] text-center text-[#475569] dark:text-[#A1A1AA] text-sm">
            Chưa có dữ liệu bài thi.
          </div>
        ) : (() => {
          const fullExamAttemptsCount = studentAttempts.filter(a => a?.testMode !== 'single_skill').length;
          const singleSkillAttemptsCount = studentAttempts.filter(a => a?.testMode === 'single_skill').length;
          const filteredAttemptsList = studentAttempts.filter(a => {
            if (attemptModeFilter === 'full_exam') return a?.testMode !== 'single_skill';
            if (attemptModeFilter === 'single_skill') return a?.testMode === 'single_skill';
            return true;
          });
          const profHistorySlice = paginateItems(filteredAttemptsList, profileHistoryPage, 5);
          return (
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `Tất cả (${studentAttempts.length})` },
                { id: 'full_exam', label: `Đề Full 4KN (${fullExamAttemptsCount})` },
                { id: 'single_skill', label: `Đề Lẻ Daily (${singleSkillAttemptsCount})` }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setAttemptModeFilter(tab.id);
                    setProfileHistoryPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                    attemptModeFilter === tab.id
                      ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div>
              <ListPaginationBar
                currentPage={profHistorySlice.safePage}
                totalItems={profHistorySlice.totalItems}
                pageSize={5}
                onPageChange={setProfileHistoryPage}
                itemLabel="lượt thi"
              />
            </div>
            <div className="overflow-x-auto -mx-5 sm:mx-0">
              <table className="w-full text-left text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA]">
                <thead className="bg-[#F8FAFC] dark:bg-[#09090B] border-y border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#475569] dark:text-[#A1A1AA] uppercase">
                  <tr>
                    <th className="px-3 sm:px-5 py-3">Đề Thi</th>
                    <th className="px-3 sm:px-5 py-3">Thời Gian Nộp</th>
                    <th className="px-3 sm:px-4 py-3 text-center">Listening</th>
                    <th className="px-3 sm:px-4 py-3 text-center">Reading</th>
                    <th className="px-3 sm:px-4 py-3 text-center">Writing</th>
                    <th className="px-3 sm:px-4 py-3 text-center">Overall</th>
                    {isTeacherViewer && (
                      <th className="px-3 sm:px-4 py-3 text-center">Gian Lận</th>
                    )}
                    {canInspectAttemptDetails && (
                      <th className="px-3 sm:px-5 py-3 text-right whitespace-nowrap">Chi Tiết</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                  {profHistorySlice.pageItems.map((att, idx) => {
                    const risk = isTeacherViewer ? getRiskAssessment(att.tabSwitchCount, att.antiCheatLogs) : null;
                    const extSignals = isTeacherViewer ? countExtensionCheatSignals(att.antiCheatLogs) : 0;
                    const RiskIcon = risk?.icon;
                    const showRowScores = isAttemptApprovedForViewer(att);

                    return (
                      <tr key={att.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60 transition-colors">
                        <td className="px-3 sm:px-5 py-3.5">
                          <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{att.testTitle}</p>
                          <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">Lần #{studentAttempts.length - (profHistorySlice.startIdx + idx)}</span>
                        </td>
                      <td className="px-3 sm:px-5 py-3.5 text-xs text-[#475569] dark:text-[#A1A1AA]">
                        <div className="space-y-0.5">
                          <span className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] block">{att.submittedAt}</span>
                          {Number(att.durationSeconds) > 0 && (
                            <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block">
                              {formatDurationVi(att.durationSeconds)}
                            </span>
                          )}
                          {att.timelinessStatus === 'late' ? (
                            <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400">
                              Nộp muộn{att.lateByMinutes ? ` ${att.lateByMinutes}p` : ''}
                            </span>
                          ) : att.timelinessStatus === 'on_time' ? (
                            <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                              Đúng hạn
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 sm:px-4 py-3.5 text-center tabular-nums">
                        {showRowScores ? (
                          <>
                            <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{att.scores?.listening?.band ?? '-'}</span>
                            <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-normal">({att.scores?.listening?.raw || 0}/{att.scores?.listening?.total || 0})</span>
                          </>
                        ) : (
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Đang check</span>
                        )}
                      </td>
                      <td className="px-3 sm:px-4 py-3.5 text-center tabular-nums">
                        {showRowScores ? (
                          isDailyReadingRawOnlyAttempt(att) ? (
                            (() => {
                              const dr = getDailyReadingRawStats(att);
                              return (
                                <>
                                  <span className="font-bold text-[#0369A1] dark:text-[#38BDF8]">{dr.label}</span>
                                  <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-normal">({dr.pct}%)</span>
                                </>
                              );
                            })()
                          ) : (
                            <>
                              <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{att.scores?.reading?.band ?? '-'}</span>
                              <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-normal">({att.scores?.reading?.raw || 0}/{att.scores?.reading?.total || 0})</span>
                            </>
                          )
                        ) : (
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Đang check</span>
                        )}
                      </td>
                      <td className="px-3 sm:px-4 py-3.5 text-center tabular-nums">
                        {!showRowScores ? (
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Ms. Như đang check</span>
                        ) : att.singleSkill === 'speaking' ? (
                          <>
                            <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">Spk {att.scores?.speaking?.band ?? '-'}</span>
                            <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-normal">Speaking</span>
                          </>
                        ) : (
                          <>
                            <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{att.scores?.writing?.overallBand ?? (att.testMode === 'single_skill' ? '-' : 'Chờ duyệt')}</span>
                            <span className="text-xs text-[#475569] dark:text-[#A1A1AA] block font-normal">
                              T1: {att.scores?.writing?.task1Band ?? '-'} | T2: {att.scores?.writing?.task2Band ?? '-'}
                              {att.scores?.speaking?.band != null ? ` | S: ${att.scores.speaking.band}` : ''}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="px-3 sm:px-4 py-3.5 text-center">
                        {isDailyReadingRawOnlyAttempt(att) ? (
                          <span className="font-bold bg-sky-50 dark:bg-sky-950/40 px-2.5 py-1 rounded-md border border-sky-200 dark:border-sky-800/60 tabular-nums text-xs text-[#0369A1] dark:text-[#38BDF8]">
                            {getDailyReadingRawStats(att).label}
                          </span>
                        ) : (
                          <span className={`font-bold bg-[#F8FAFC] dark:bg-[#09090B] px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#27272A] tabular-nums ${showRowScores && typeof att.overallBand === 'number' ? 'text-sm text-[#0F172A] dark:text-[#FAFAFA]' : 'text-xs text-amber-700 dark:text-amber-400'}`}>
                            {showRowScores ? (att.overallBand ?? 'Ms. Như đang check') : 'Ms. Như đang check'}
                          </span>
                        )}
                      </td>
                      {isTeacherViewer && risk && (
                        <td className="px-3 sm:px-4 py-3.5 text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${risk.color}`}>
                              <RiskIcon className="w-3 h-3" />
                              {risk.label} ({att.tabSwitchCount})
                            </span>
                            {extSignals > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60">
                                Extension / Bypass: {extSignals}
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                      {canInspectAttemptDetails && (
                        <td className="px-3 sm:px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            onClick={() => {
                              setSelectedAttemptId(att.id);
                              setPreviousView('STUDENT_PROFILE');
                              setView('RESULT_VIEW');
                            }}
                            className="whitespace-nowrap inline-flex items-center justify-center bg-white dark:bg-[#09090B] hover:bg-[#0369A1] dark:hover:bg-[#0284C7] text-[#0F172A] dark:text-[#FAFAFA] hover:text-white border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#0284C7] text-xs px-3 py-1.5 rounded-md font-semibold transition-colors"
                          >
                            Xem Chi Tiết
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <div>
              <ListPaginationBar
                currentPage={profHistorySlice.safePage}
                totalItems={profHistorySlice.totalItems}
                pageSize={5}
                onPageChange={setProfileHistoryPage}
                itemLabel="lượt thi"
              />
            </div>
          </div>
          );
        })()}
      </div>

      {/* SECTION 3: NHẬN XÉT & ĐÁNH GIÁ CỦA GIÁO VIÊN (Bảo mật riêng giữa GV & HS) */}
      {canSeeTeacherNotes && (
      <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
        <div className="flex justify-between items-center pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A] mb-4 gap-2 flex-wrap">
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            Đánh Giá &amp; Nhận Xét Của Giáo Viên
          </h2>
          <span className="text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-1 rounded-md font-semibold">
            Ms. Như (Giáo Viên Phụ Trách)
          </span>
        </div>

        {isTeacherViewer ? (
          <div className="space-y-3">
            <textarea
              rows={4}
              value={tempNoteText !== '' ? tempNoteText : (teacherNotes[activeUsername] || '')}
              onChange={e => setTempNoteText(e.target.value)}
              placeholder="Nhập nhận xét chi tiết về quá trình học tập, điểm cần khắc phục và định hướng..."
              className="w-full p-3.5 text-xs leading-relaxed bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none font-sans"
            />
            <div className="flex justify-end">
              <button
                onClick={() => {
                  const textToSave = tempNoteText !== '' ? tempNoteText : (teacherNotes[activeUsername] || '');
                  setTeacherNotes(prev => ({ ...prev, [activeUsername]: textToSave }));
                  dispatchSyncAction('UPSERT_NOTE', { username: activeUsername, text: textToSave });
                  showToast('Đã lưu nhận xét hồ sơ học viên thành công!');
                }}
                className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold px-4 py-2 rounded-md transition-colors flex items-center gap-2"
              >
                <Save className="w-4 h-4" /> Lưu Nhận Xét Hồ Sơ
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[#F8FAFC] dark:bg-[#09090B] rounded-md p-4 border border-[#E2E8F0] dark:border-[#27272A]">
            <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed whitespace-pre-line">
              {teacherNotes[activeUsername] || 'Chưa có nhận xét nào từ giáo viên.'}
            </p>
          </div>
        )}
      </div>
      )}
        </>
      )}

      {/* SECTION 4: THÀNH TÍCH CẢ 2 TỰA GAME ĐẤU TRƯỜNG (hidden for Guest accounts) */}
      {!currentUser?.isGuest && (() => {
        const stuKeyLower = String(student.username || '').toLowerCase();
        const practiceRows = (Array.isArray(gamePracticeLeaderboard) ? gamePracticeLeaderboard : []).filter(
          e => String(e?.username || '').toLowerCase() === stuKeyLower
        );
        const spacePracticeBest = practiceRows
          .filter(e => (e.gameType || 'space_shooter') === 'space_shooter')
          .reduce((mx, e) => Math.max(mx, Number(e.score) || 0), 0);
        const spaceBestTotal = Math.max(Number(playerGameRecord?.score) || 0, spacePracticeBest);
        const knightPracticeBest = practiceRows
          .filter(e => e.gameType === 'knight_rpg')
          .reduce((mx, e) => Math.max(mx, Number(e.score) || 0), 0);
        const rpgInfo = student.knightRpgProfile && typeof student.knightRpgProfile === 'object'
          ? student.knightRpgProfile
          : null;
        const knightBestTotal = Math.max(knightPracticeBest, Number(rpgInfo?.bestScore) || 0);
        const unlockedHeroCount = Array.isArray(rpgInfo?.unlockedSkins) ? rpgInfo.unlockedSkins.length : 1;
        const monstersSlainCount = Number(rpgInfo?.monstersSlain) || 0;
        const dragonsSlainCount = Number(rpgInfo?.dragonsSlain) || 0;

        return (
          <div className={`${profileCardCls} p-5 sm:p-6 mb-6`}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Thành Tích Đấu Trường Game Từ Vựng
              </h2>
              <button
                onClick={() => {
                  if (isTeacherViewer) {
                    handleTeacherOpenLobby(currentRoomPin);
                  } else {
                    openStudentGamePortal();
                  }
                }}
                className="bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-xs px-3.5 py-2 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-white" /> Vào Sảnh Chờ Đấu Trường
              </button>
            </div>

            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px">
              <div className="bg-white dark:bg-[#18181B] p-3.5">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase">Phi Thuyền Từ Vựng</p>
                <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] font-mono tabular-nums mt-1">
                  {spaceBestTotal.toLocaleString('vi-VN')} pts
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  {playerGameRecord ? `${playerGameRecord.streak || 0}x Combo · ${playerGameRecord.status || '4 Vòng'}` : 'Luyện tập & Phòng đấu'}
                </p>
              </div>

              <div className="bg-white dark:bg-[#18181B] p-3.5">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase">Hiệp Sĩ Diệt Rồng</p>
                <p className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] font-mono tabular-nums mt-1">
                  {knightBestTotal.toLocaleString('vi-VN')} pts
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  {rpgInfo ? `Hạ ${monstersSlainCount} quái · ${dragonsSlainCount} rồng` : 'Đấu Boss 4 Cửa Ải'}
                </p>
              </div>

              <div className="bg-white dark:bg-[#18181B] p-3.5">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase">Lượt Quay &amp; Tướng</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-1">
                  {isSelf && rpgInfo ? `${rpgInfo.wishes || 0} Lượt Quay · ${unlockedHeroCount} Nhân Vật` : `Đã sở hữu ≥ ${unlockedHeroCount} Nhân Vật`}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  {student.starterFirstGameGiftClaimed ? 'Đã nhận Quà Tân Thủ (+10 lượt)' : 'Chơi trận đầu nhận +10 lượt quay'}
                </p>
              </div>

              <div className="bg-white dark:bg-[#18181B] p-3.5">
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase">Lượt Học &amp; Vé Phòng</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-1">
                  {studentRealExamCredits} Lượt Đề · {Number(student.roomCreateCredits) || 0} Vé Phòng
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  Đã tích lũy {studentPurchasedCount} đề Thực Chiến
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SECTION 5: NHẬT KÝ NẠP TIỀN & ĐỔI LƯỢT CÁ NHÂN (chỉ chính chủ hoặc SuperAdmin được xem) */}
      {(isSelf || isViewerSuperAdmin) && !isTargetSystemAdmin && (() => {
        const rawTxSource = isViewerSuperAdmin && !isSelf
          ? (Array.isArray(adminPaymentHistory) ? adminPaymentHistory : []).filter(
              tx => tx && String(tx.username || '').toLowerCase() === String(student.username || '').toLowerCase()
            )
          : (Array.isArray(myPaymentTransactions) ? myPaymentTransactions : []);
        const txSlice = paginateItems(rawTxSource, myTxPage, 5);

        return (
          <div className={`${profileCardCls} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <History className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Nhật Ký Giao Dịch &amp; Đổi Lượt Cá Nhân
              </h2>
              <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                {rawTxSource.length} giao dịch
              </span>
            </div>

            {rawTxSource.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                Chưa phát sinh giao dịch nạp gói hoặc đổi lượt Combo nào.
              </div>
            ) : (
              <div className="space-y-3 min-w-0">
                <div className="overflow-x-auto -mx-5 sm:mx-0">
                  <table className="w-full text-left text-xs text-[#475569] dark:text-[#A1A1AA]">
                    <thead className="bg-[#F8FAFC] dark:bg-[#09090B] border-y border-[#E2E8F0] dark:border-[#27272A] uppercase">
                      <tr>
                        <th className="px-3 sm:px-4 py-3">Thời Gian</th>
                        <th className="px-3 sm:px-4 py-3">Nội Dung / Mã</th>
                        <th className="px-3 sm:px-4 py-3 text-right">Số Tiền</th>
                        <th className="px-3 sm:px-4 py-3 text-center">Biến Động Số Dư</th>
                        <th className="px-3 sm:px-4 py-3 text-right">Trạng Thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                      {txSlice.pageItems.map(tx => {
                        const tsMs = Number(tx.paidAt || tx.createdAt) || 0;
                        const timeStr = tsMs ? new Date(tsMs).toLocaleString('vi-VN') : '-';
                        const isPaid = tx.status === 'paid';
                        const bBefore = tx.balanceBefore;
                        const bAfter = tx.balanceAfter;
                        let balanceDeltaLabel = '—';
                        if (bBefore && bAfter) {
                          if (bBefore.realExamCredits !== bAfter.realExamCredits) {
                            balanceDeltaLabel = `Lượt Đề: ${bBefore.realExamCredits} → ${bAfter.realExamCredits}`;
                          } else if (bBefore.gachaWishCredits !== bAfter.gachaWishCredits) {
                            balanceDeltaLabel = `Gacha: ${bBefore.gachaWishCredits} → ${bAfter.gachaWishCredits}`;
                          } else if (bBefore.roomCreateCredits !== bAfter.roomCreateCredits) {
                            balanceDeltaLabel = `Vé Phòng: ${bBefore.roomCreateCredits} → ${bAfter.roomCreateCredits}`;
                          } else if (!bBefore.aieoVipActive && bAfter.aieoVipActive) {
                            balanceDeltaLabel = 'Mở Gói IELTS VIP';
                          } else if (!bBefore.customCoverActive && bAfter.customCoverActive) {
                            balanceDeltaLabel = 'Mở Ảnh Bìa Riêng';
                          }
                        }
                        return (
                          <tr key={tx.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60">
                            <td className="px-3 sm:px-4 py-3 whitespace-nowrap font-medium">{timeStr}</td>
                            <td className="px-3 sm:px-4 py-3">
                              <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{tx.itemLabel || tx.itemType}</p>
                              {tx.orderCode && (
                                <span className="text-[11px] font-mono text-[#475569] dark:text-[#A1A1AA]">
                                  Mã: {tx.orderCode}
                                </span>
                              )}
                            </td>
                            <td className="px-3 sm:px-4 py-3 text-right font-mono font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                              {Number(tx.amount) > 0 ? formatVndCurrency(tx.amount) : '0đ (Đổi lượt)'}
                            </td>
                            <td className="px-3 sm:px-4 py-3 text-center font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                              {balanceDeltaLabel}
                            </td>
                            <td className="px-3 sm:px-4 py-3 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md font-semibold ${
                                  isPaid
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                }`}
                              >
                                {isPaid ? 'Thành công' : 'Chờ đối soát'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <ListPaginationBar
                  currentPage={txSlice.safePage}
                  totalItems={txSlice.totalItems}
                  pageSize={5}
                  onPageChange={setMyTxPage}
                  itemLabel="giao dịch"
                />
              </div>
            )}
          </div>
        );
      })()}
      </div>
      </div>
    </div>

      {/* Modal: Bảng Danh Hiệu & Cách Đạt Được (outside view transition wrapper) */}
      {showTitlesModal && titleSummary && (() => {
        const allTitleItems = titleSummary.itemsWithProgress || [];
        const easyCount = allTitleItems.filter(i => i.difficulty === 'Dễ' || i.difficulty === 'Khởi Đầu' || i.difficulty === 'Cơ Bản').length;
        const normalCount = allTitleItems.filter(i => i.difficulty === 'Bình Thường' || i.difficulty === 'Thử Thách').length;
        const hardTitleCount = allTitleItems.filter(i => i.difficulty === 'Khó').length;
        const extremeTitleCount = allTitleItems.filter(i => i.difficulty === 'Cực Khó').length;
        const dailyRankCount = allTitleItems.filter(i => i.isDailyRankTitle || i.difficulty === 'Theo Ngày').length;
        const checkinTitleCount = allTitleItems.filter(i => i.difficulty === 'Điểm Danh').length;
        const secretTitleCount = allTitleItems.filter(i => i.isSecretTitle || i.difficulty === 'Bí Ẩn').length;
        const holidayTitleCount = allTitleItems.filter(i => i.isHolidayTitle).length;
        const vipTitleCount = allTitleItems.filter(i => i.isPaidTitle || i.isVipBundleTitle).length;
        const gameAndRpgTitleCount = allTitleItems.filter(i => i.tier === 'Game' || i.tier === 'Hiệp Sĩ RPG').length;
        const pvpTitleCount = allTitleItems.filter(i => i.tier === 'Đối Kháng 1v1').length;
        const filteredTitles = allTitleItems.filter(item => {
          if (titleFilter === 'unlocked') return item.unlocked;
          if (titleFilter === 'locked') return !item.unlocked;
          if (titleFilter === 'game_rpg') return item.tier === 'Game' || item.tier === 'Hiệp Sĩ RPG';
          if (titleFilter === 'pvp_1v1') return item.tier === 'Đối Kháng 1v1';
          if (titleFilter === 'easy') return item.difficulty === 'Dễ' || item.difficulty === 'Khởi Đầu' || item.difficulty === 'Cơ Bản';
          if (titleFilter === 'normal') return item.difficulty === 'Bình Thường' || item.difficulty === 'Thử Thách';
          if (titleFilter === 'hard') return item.difficulty === 'Khó';
          if (titleFilter === 'extreme') return item.difficulty === 'Cực Khó';
          if (titleFilter === 'daily_rank') return item.isDailyRankTitle || item.difficulty === 'Theo Ngày';
          if (titleFilter === 'checkin') return item.difficulty === 'Điểm Danh';
          if (titleFilter === 'secret') return item.isSecretTitle || item.difficulty === 'Bí Ẩn';
          if (titleFilter === 'holiday') return item.isHolidayTitle;
          if (titleFilter === 'vip') return item.isPaidTitle || item.isVipBundleTitle;
          return true;
        });
        const diffBadgeCls = (diff) => {
          if (diff === 'VIP Độc Quyền') return 'bg-[#991B1B] text-[#F4F4F5] border-[#EF4444] font-semibold';
          if (diff === 'Độc Quyền') return 'bg-purple-100 text-purple-900 border-purple-400 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-700';
          if (diff === 'Phú Quý') return 'bg-[#FBBF24] text-[#09090B] border-[#D97706] font-semibold';
          if (diff === 'Theo Ngày') return 'bg-amber-100 text-amber-950 border-amber-400 dark:bg-amber-500/25 dark:text-amber-100 dark:border-amber-400/70 font-bold';
          if (diff === 'Bí Ẩn') return 'bg-zinc-900 text-amber-200 border-amber-500/70 dark:bg-zinc-800 dark:text-amber-200 dark:border-amber-500/70';
          if (diff === 'Lễ Hội') return 'bg-pink-100 text-rose-800 border-rose-300 dark:bg-pink-950/60 dark:text-rose-200 dark:border-rose-700';
          if (diff === 'Điểm Danh') return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700';
          if (diff === 'Cực Khó') return 'bg-rose-100 text-rose-900 border-rose-400 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-600 font-bold';
          if (diff === 'Khó') return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700';
          if (diff === 'Bình Thường' || diff === 'Thử Thách') return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700';
          if (diff === 'Dễ' || diff === 'Cơ Bản' || diff === 'Khởi Đầu') return 'bg-lime-100 text-lime-800 border-lime-300 dark:bg-lime-950/60 dark:text-lime-200 dark:border-lime-700';
          return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700';
        };

        return (
        <div
          className="apple-backdrop-enter fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
          onClick={() => setShowTitlesModal(false)}
        >
          <div
            className="apple-modal-sheet bg-white dark:bg-[#18181B] rounded-xl max-w-3xl w-full max-h-[90dvh] flex flex-col border border-[#E2E8F0] dark:border-[#27272A] overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#09090B] text-white border-b border-[#27272A] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                  <span className="truncate">Bảng Danh Hiệu - {student.name}</span>
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  {titleSummary.autoUnlockedAll && isViewerSuperAdmin
                    ? 'Đặc quyền Quản trị Hệ thống: Tự động mở khóa 100% danh hiệu.'
                    : isTargetSystemAdmin
                    ? 'Bộ sưu tập danh hiệu & cột mốc thành tựu.'
                    : 'Hoàn thành các mốc IELTS, Daily Zone, BXH ngày và Đấu Trường để mở khóa.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTitlesModal(false)}
                className="p-2 rounded-md bg-[#18181B] hover:bg-[#27272A] text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* Metrics Summary + Visibility Switch */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                {isTargetSystemAdmin && !isViewerSuperAdmin ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                    <ShieldAlert className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                    <span>Hồ sơ Quản Trị Hệ Thống · Bộ sưu tập danh hiệu.</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#475569] dark:text-[#A1A1AA]">
                    <span>Tổng bài: <b className="text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{titleSummary.stats?.examCount || 0}</b></span>
                    <span>Daily Zone: <b className="text-[#0369A1] dark:text-[#38BDF8] tabular-nums">{titleSummary.stats?.dailyZoneCount || 0} bài</b></span>
                    <span>Band cao nhất: <b className="text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{Number.isFinite(Number(titleSummary.stats?.highestBand)) && Number(titleSummary.stats?.highestBand) > 0 ? Number(titleSummary.stats.highestBand).toFixed(1) : '0.0'}</b></span>
                    <span>Lượt 7.0+: <b className="text-amber-700 dark:text-amber-400 tabular-nums">{titleSummary.stats?.band70Count || 0} lần</b></span>
                    <span>Game kỷ lục: <b className="text-amber-700 dark:text-amber-400 tabular-nums">{titleSummary.stats?.bestGameScore || 0}đ</b></span>
                    <span>Đối kháng 1v1: <b className="text-rose-700 dark:text-rose-400 tabular-nums">{titleSummary.stats?.pvpPeakRp || 0} Điểm</b> ({titleSummary.stats?.pvpWins || 0} thắng)</span>
                    <span>Đăng nhập: <b className="text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{titleSummary.stats?.totalLoginDays || 0}N</b> (Chuỗi {titleSummary.stats?.bestLoginStreak || 0}N)</span>
                    <span>Kỹ năng: <b className="text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">{titleSummary.stats?.coveredSkillsCount || 0}/4</b></span>
                  </div>
                )}

                {isSelf && handleUpdateUserProfileFields && (
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateUserProfileFields(student.username, {
                        showTitleBadge: !(student.showTitleBadge !== false),
                        customToast: student.showTitleBadge === false
                          ? 'Đã BẬT hiển thị danh hiệu trên Profile & Game!'
                          : 'Đã TẮT hiển thị danh hiệu trên Profile & Game.'
                      })
                    }
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                      student.showTitleBadge !== false
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                    }`}
                  >
                    {student.showTitleBadge !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {student.showTitleBadge !== false ? 'Đang HIỆN danh hiệu (Bấm tắt)' : 'Đang ẨN danh hiệu (Bấm bật)'}
                  </button>
                )}
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `Tất cả (${allTitleItems.length})` },
                  { id: 'pvp_1v1', label: `Đối Kháng 1v1 (${pvpTitleCount})` },
                  { id: 'game_rpg', label: `Game & Meme RPG (${gameAndRpgTitleCount})` },
                  { id: 'easy', label: `Dễ (${easyCount})` },
                  { id: 'normal', label: `Bình Thường (${normalCount})` },
                  { id: 'hard', label: `Khó (${hardTitleCount})` },
                  { id: 'extreme', label: `Cực Khó (${extremeTitleCount})` },
                  { id: 'daily_rank', label: `BXH Theo Ngày (${dailyRankCount})` },
                  { id: 'checkin', label: `Điểm Danh (${checkinTitleCount})` },
                  { id: 'secret', label: `Bí Ẩn (${secretTitleCount})` },
                  { id: 'holiday', label: `Ngày Lễ (${holidayTitleCount})` },
                  { id: 'vip', label: `Donate & VIP (${vipTitleCount})` },
                  { id: 'unlocked', label: `Đã mở (${titleSummary.unlockedIds?.length || 0})` },
                  { id: 'locked', label: `Chưa mở (${Math.max(0, allTitleItems.length - (titleSummary.unlockedIds?.length || 0))})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTitleFilter(tab.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                      titleFilter === tab.id
                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                        : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {titleFilter === 'daily_rank' && (
                <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/60 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Luật Danh Hiệu BXH Theo Ngày (Hiệu lực 1 ngày · Độc quyền)</span>
                  </p>
                  <p>
                    Top 1 · Top 2 · Top 3 từng phần (<b>Tổng 4 KN, Reading, Listening, Writing, Speaking, Game</b>) chốt theo thành tích <b>trong ngày hôm nay</b> (hết hiệu lực lúc <b>23:59</b> giờ VN). Mỗi hạng cấp cho <b>1 học viên</b> và mỗi học viên nhận tối đa <b>1 danh hiệu BXH cao nhất/ngày</b>.
                  </p>
                </div>
              )}

              {filteredTitles.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#475569] dark:text-[#A1A1AA] bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                  Không có danh hiệu nào trong nhóm lọc này.
                </div>
              ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredTitles.map(item => {
                  const isEquipped = titleSummary.title?.id === item.id;
                  const viewerCanSeeSecret = Boolean(
                    isViewerSuperAdmin ||
                    (viewerUnlockedTitleIdSet && viewerUnlockedTitleIdSet.has(item.id))
                  );
                  const maskSecret = Boolean(item.isSecretTitle && !viewerCanSeeSecret);
                  const isLuxuryVipCard = Boolean(item.isPaidTitle || item.isVipBundleTitle);
                  const isDailyCard = Boolean(item.isDailyRankTitle);
                  const safeProgressText = maskSecret
                    ? (item.unlocked ? 'Đã khai mở (Ẩn bí mật)' : '??? (Thử thách ẩn)')
                    : item.progressText;
                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-lg border transition-colors flex flex-col justify-between gap-3 ${
                        isLuxuryVipCard
                          ? isEquipped
                            ? 'bg-amber-50/70 dark:bg-[#27272A] border-amber-500'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] border-amber-400/70 dark:border-amber-600/60'
                          : isDailyCard
                          ? item.unlocked
                            ? 'bg-amber-50/85 dark:bg-amber-950/30 border-amber-400 dark:border-amber-500/70'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] border-amber-200/70 dark:border-[#27272A] opacity-95'
                          : item.unlocked
                          ? isEquipped
                            ? 'bg-[#F0F9FF] dark:bg-sky-950/35 border-[#0369A1] dark:border-[#38BDF8]'
                            : 'bg-white dark:bg-[#09090B] border-emerald-200 dark:border-emerald-800/60'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] opacity-90'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-9 h-9 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-center text-lg shrink-0">
                              {maskSecret ? '?' : item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                                  {maskSecret ? 'Bí Ẩn' : item.tier}
                                </span>
                                <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md border ${diffBadgeCls(item.difficulty)}`}>
                                  {item.difficulty}
                                </span>
                              </div>
                              <div className="mt-1">
                                {maskSecret ? (
                                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                    Danh Hiệu Bí Ẩn (???)
                                  </h3>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border max-w-full ${item.badgeClass}`}
                                  >
                                    <span className="truncate">{item.label}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border shrink-0 ${
                            item.unlocked
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                              : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                          }`}>
                            {item.unlocked ? (maskSecret ? 'Bí ẩn' : 'Đã đạt') : maskSecret ? 'Bí ẩn' : 'Chưa mở'}
                          </span>
                        </div>

                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                          <b>Cách đạt được:</b>{' '}
                          {maskSecret
                            ? 'Thử thách ẩn — luyện tập và phá kỷ lục để tự khai mở.'
                            : item.conditionText}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div>
                          <div className="flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1 gap-2">
                            <span className="shrink-0">Tiến độ</span>
                            <span className={`text-right truncate ${item.unlocked ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                              {safeProgressText}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#E2E8F0] dark:bg-[#27272A] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                item.unlocked ? 'bg-emerald-500' : 'bg-[#0369A1] dark:bg-[#38BDF8]'
                              }`}
                              style={{ width: `${maskSecret && !item.unlocked ? 0 : item.progressPct}%` }}
                            />
                          </div>
                        </div>

                        {isSelf && item.unlocked && handleUpdateUserProfileFields && (
                          <button
                            type="button"
                            disabled={isEquipped && student.showTitleBadge !== false}
                            onClick={() =>
                              handleUpdateUserProfileFields(student.username, {
                                equippedTitleId: item.id,
                                showTitleBadge: true,
                                customToast: `Đã trang bị danh hiệu ${item.icon} ${item.label}!`
                              })
                            }
                            className={`w-full py-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                              isEquipped && student.showTitleBadge !== false
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 cursor-default'
                                : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                            }`}
                          >
                            {isEquipped && student.showTitleBadge !== false ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> Đang Trang Bị
                              </>
                            ) : (
                              'Trang Bị Danh Hiệu Này'
                            )}
                          </button>
                        )}
                        {isSelf && item.unlocked && item.isPaidTitle && !item.isPermanentDonateTitle && item.unlockedByPurchase && item.expiresAt > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowTitlesModal(false);
                              setCheckoutModalState({
                                itemType: 'title',
                                itemId: item.id,
                                itemLabel: `${item.icon} ${item.label} (+1 Tháng)`,
                                itemPrice: item.priceVnd,
                                renew: true
                              });
                            }}
                            className="w-full py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60"
                          >
                            <Clock className="w-3 h-3" /> Gia hạn +30N ({formatVndCurrency(item.priceVnd)})
                          </button>
                        )}
                        {isSelf && !item.unlocked && item.isPaidTitle && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowTitlesModal(false);
                              setCheckoutModalState({
                                itemType: 'title',
                                itemId: item.id,
                                itemLabel: item.isPermanentDonateTitle
                                  ? `${item.icon} ${item.label} (Donate Vĩnh Viễn)`
                                  : `${item.icon} ${item.label} (1 Tháng)`,
                                itemPrice: item.priceVnd
                              });
                            }}
                            className="w-full py-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#09090B]"
                          >
                            <Crown className="w-3.5 h-3.5" />
                            {item.isPermanentDonateTitle
                              ? `Donate Mở Vĩnh Viễn (${formatVndCurrency(item.priceVnd)})`
                              : `Mua 1 Tháng (${formatVndCurrency(item.priceVnd)})`}
                          </button>
                        )}
                        {isSelf && !item.unlocked && item.isVipBundleTitle && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowTitlesModal(false);
                              setCheckoutModalState({
                                itemType: 'aieo_vip',
                                itemId: '',
                                itemLabel: 'Gói IELTS VIP Full Quyền (1 Tháng)',
                                itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                              });
                            }}
                            className="w-full py-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 bg-[#991B1B] hover:bg-[#B91C1C] text-[#F4F4F5]"
                          >
                            <Crown className="w-3.5 h-3.5" /> Đăng Ký Gói IELTS VIP ({aieoVipPriceLabel}/1 tháng)
                          </button>
                        )}
                        {isViewerSuperAdmin && !isTargetSystemAdmin && onGrantUserTitles && !item.isRoleBuiltIn && item.id !== 'newbie' && (() => {
                          const isGrantedToTarget = Array.isArray(student.grantedTitleIds) && student.grantedTitleIds.includes(item.id);
                          return (
                            <button
                              type="button"
                              onClick={() => onGrantUserTitles(student.username, [item.id], isGrantedToTarget ? 'remove' : 'add')}
                              className={`mt-1 w-full py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border ${
                                isGrantedToTarget
                                  ? 'bg-amber-50 hover:bg-rose-50 dark:bg-amber-950/40 dark:hover:bg-rose-950/40 text-amber-800 hover:text-rose-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                                  : 'bg-white hover:bg-amber-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] text-[#0F172A] hover:text-amber-800 dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                              }`}
                            >
                              <Crown className="w-3 h-3" />
                              {isGrantedToTarget ? '✓ Admin Đã Tặng (Bấm Gỡ)' : '+ Admin Tặng Danh Hiệu'}
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* Modal: Tùy Chỉnh Giao Diện Profile (Hình nền + Khung Avatar + Khẩu hiệu) */}
      {showCustomizeModal && canEditTargetInfo && (
        <div
          className="apple-backdrop-enter fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-[110] flex items-center justify-center p-4"
          onClick={() => setShowCustomizeModal(false)}
        >
          <div
            className="apple-modal-sheet bg-white dark:bg-[#18181B] rounded-xl max-w-2xl w-full max-h-[90dvh] flex flex-col border border-[#E2E8F0] dark:border-[#27272A] shadow-lg overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Tùy Chỉnh Hồ Sơ Cá Nhân
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                  Chọn hình nền, khung Avatar, màu chữ tên và khẩu hiệu hiển thị.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="p-1.5 rounded-md text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-slate-200/70 dark:hover:bg-[#27272A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* Live Mini Preview */}
              {(() => {
                const previewBanner = getProfileBannerById(customDraft.profileBannerId);
                const previewCoverOk = Boolean(
                  canUseCustomCover &&
                  customDraft.profileCoverUrl &&
                  (customDraft.profileCoverUrl.startsWith('data:image/') || customDraft.profileCoverUrl.startsWith('https://') || isSyncMediaUrl(customDraft.profileCoverUrl))
                );
                const previewUser = {
                  ...student,
                  avatarFrameId: canUseVipNameAndFrame ? customDraft.avatarFrameId : 'none',
                  ...(canUseVipNameAndFrame
                    ? {
                        vipRedNameEnabled: Boolean(customDraft.vipRedNameEnabled),
                        vipNameColor: customDraft.vipNameColor || 'crimson'
                      }
                    : {})
                };
                return (
                  <div
                    className={
                      vipVisual.showNeonCover
                        ? `vip-neon-frame rounded-2xl p-[3px] ${vipVisual.neonCoverMeta.frameWrapClass}`
                        : 'rounded-lg overflow-hidden border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B]'
                    }
                  >
                    <div
                      className={`relative h-24 w-full overflow-hidden ${
                        vipVisual.showNeonCover
                          ? 'rounded-t-[13px]'
                          : 'border-b border-[#E2E8F0] dark:border-[#27272A]'
                      } ${
                        previewCoverOk ? 'bg-[#F8FAFC] dark:bg-[#09090B]' : previewBanner.heroClass
                      }`}
                    >
                      {previewCoverOk && (
                        <img
                          src={customDraft.profileCoverUrl}
                          alt="Xem trước ảnh bìa"
                          className="w-full h-full object-cover object-center"
                        />
                      )}
                      {vipVisual.showNeonCover && (
                        <>
                          <div
                            aria-hidden="true"
                            className={`vip-cover-led absolute inset-0 rounded-t-[13px] pointer-events-none ${vipVisual.neonCoverMeta.coverLedInnerClass}`}
                          />
                          <div className={`vip-neon-seam absolute bottom-0 inset-x-0 h-[3px] z-10 pointer-events-none ${vipVisual.neonCoverMeta.seamBarClass}`} />
                        </>
                      )}
                    </div>
                    <div className={`vip-profile-inner px-4 pb-3.5 pt-2 flex items-end gap-3 bg-white dark:bg-[#18181B] ${vipVisual.showNeonCover ? 'rounded-b-[13px]' : ''}`}>
                      <div className="-mt-8 relative z-20 shrink-0">
                        <div className="vip-avatar-collar p-1 rounded-full bg-white dark:bg-[#18181B] flex items-center justify-center">
                          <UserAvatarBadge user={previewUser} sizeClass="w-14 h-14" textClass="text-xl" rounded="rounded-full" />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] font-semibold">Xem trước trực tiếp</p>
                        <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                          <VipMemberName user={previewUser} fallbackName={student.name} badgeSize="xs" />
                        </p>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate">{customDraft.studyGoal || 'Mục tiêu chinh phục IELTS!'}</p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Preset Wallpaper Grid */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                  1. Chọn Hình Nền Gradient Có Sẵn
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {PROFILE_BANNERS.map(b => {
                    const active = customDraft.profileBannerId === b.id && !customDraft.profileCoverUrl;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setCustomDraft(prev => ({ ...prev, profileBannerId: b.id, profileCoverUrl: '' }))}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          active
                            ? 'border-[#0369A1] dark:border-[#38BDF8] bg-[#F0F9FF] dark:bg-sky-950/35'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-400 dark:hover:border-zinc-600'
                        }`}
                      >
                        <div className={`h-9 rounded-md ${b.previewClass} mb-2`} />
                        <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">{b.name}</p>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate">{b.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Wallpaper Image Upload or 5k Paywall */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                    Hoặc Tải Ảnh Hình Nền Riêng Từ Máy
                  </label>
                  {canUseCustomCover ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700/60 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />{' '}
                      {isTargetTeacher || isTargetSystemAdmin ? 'Miễn phí Giáo viên / Admin' : 'Đã mở khóa Ảnh Nền Riêng'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      <Lock className="w-3 h-3" /> Giá mở khóa {unlockPriceLabel}
                    </span>
                  )}
                </div>

                {canUseCustomCover ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5" /> Chọn Ảnh Hình Nền
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async e => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const rawDataUrl = await readImageFileAsDataUrl(file);
                              setCoverCropSource(rawDataUrl);
                            } catch (err) {
                              showToast?.(err?.message || 'Không thể tải ảnh hình nền.', 'error');
                            }
                          }}
                        />
                      </label>
                      {(customDraft.profileCoverUrl?.startsWith('data:image/') || isSyncMediaUrl(customDraft.profileCoverUrl)) && (
                        <button
                          type="button"
                          onClick={() => setCoverCropSource(customDraft.profileCoverUrl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] transition-colors"
                        >
                          <Crop className="w-3.5 h-3.5" /> Cắt lại ảnh nền
                        </button>
                      )}
                      {customDraft.profileCoverUrl && (
                        <button
                          type="button"
                          onClick={() => setCustomDraft(prev => ({ ...prev, profileCoverUrl: '' }))}
                          className="px-3 py-1.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-200 dark:border-rose-800/60"
                        >
                          Xóa ảnh nền riêng
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      value={customDraft.profileCoverUrl?.startsWith('https://') ? customDraft.profileCoverUrl : ''}
                      onChange={e => setCustomDraft(prev => ({ ...prev, profileCoverUrl: e.target.value.trim() }))}
                      placeholder="Hoặc dán URL ảnh https://... (tùy chọn)"
                      className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                    />
                  </>
                ) : (
                  <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-[#09090B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Tính năng Tải &amp; Cắt Ảnh Bìa Riêng thuộc Gói IELTS VIP ({aieoVipPriceLabel}/1 tháng)</span>
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                        Đăng ký Gói IELTS VIP để mở khóa tải Ảnh Bìa riêng, chỉnh Màu Chữ Tên, Khung Viền Avatar, Kho Từ Vựng &amp; Đấu Trường Game (6 nền Gradient phía trên vẫn miễn phí).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCheckoutModalState({
                          itemType: 'aieo_vip',
                          itemId: '',
                          itemLabel: 'Gói IELTS VIP Full Quyền (1 Tháng)',
                          itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                        })
                      }
                      className="shrink-0 px-3.5 py-2 rounded-md bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Crown className="w-3.5 h-3.5" /> Đăng Ký IELTS VIP ({aieoVipPriceLabel})
                    </button>
                  </div>
                )}
              </div>

              {/* Avatar Frame Picker (VIP / Giáo viên / Admin) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                    2. Chọn Khung Viền Avatar ({canUseVipNameAndFrame ? 'Đã Mở Khóa VIP' : `Gói Tháng ${aieoVipPriceLabel}`})
                  </label>
                  {!canUseVipNameAndFrame && isSelf && (
                    <button
                      type="button"
                      onClick={() =>
                        setCheckoutModalState({
                          itemType: 'aieo_vip',
                          itemId: '',
                          itemLabel: 'Gói Tháng VIP (1 Tháng)',
                          itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:opacity-90"
                    >
                      <Crown className="w-3 h-3" /> Mở Khóa VIP ({aieoVipPriceLabel})
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {AVATAR_FRAMES.map(frame => {
                    const active = (customDraft.avatarFrameId || 'none') === frame.id;
                    const frameAllowed = hasUnlockedAvatarFrame(student, frame.id);
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => {
                          if (!frameAllowed) {
                            if (isSelf) {
                              setCheckoutModalState({
                                itemType: 'aieo_vip',
                                itemId: '',
                                itemLabel: 'Gói Tháng VIP (1 Tháng)',
                                itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                              });
                            } else {
                              showToast?.('Khung viền Avatar yêu cầu Gói Tháng VIP.', 'info');
                            }
                            return;
                          }
                          setCustomDraft(prev => ({ ...prev, avatarFrameId: frame.id }));
                        }}
                        className={`relative p-2 rounded-lg border flex flex-col items-center gap-1.5 transition-colors ${
                          !frameAllowed
                            ? 'border-amber-200 dark:border-amber-700/60 bg-amber-50/40 dark:bg-[#09090B] opacity-75'
                            : active
                            ? 'border-[#0369A1] dark:border-[#38BDF8] bg-[#F0F9FF] dark:bg-sky-950/35'
                            : 'border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-400 dark:hover:border-zinc-600'
                        }`}
                      >
                        {!frameAllowed && frame.id !== 'none' && (
                          <span className="absolute -top-1.5 right-1 px-1.5 py-0.2 rounded-full bg-[#991B1B] text-[10px] font-semibold text-[#F4F4F5]">
                            VIP
                          </span>
                        )}
                        <span className={`w-7 h-7 rounded-full ${frame.previewBg} ${frame.id !== 'none' ? frame.ringClass : ''}`} />
                        <span className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate max-w-full">{frame.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* VIP Name Color Picker inside Customize Modal */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                    3. Chọn Màu Chữ Tên VIP ({canUseVipNameAndFrame ? 'Đã Mở Khóa' : `Gói Tháng ${aieoVipPriceLabel}`})
                  </label>
                  {canUseVipNameAndFrame ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCustomDraft(prev => ({ ...prev, vipRedNameEnabled: !prev.vipRedNameEnabled }))
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                        customDraft.vipRedNameEnabled
                          ? 'bg-[#F59E0B] text-[#09090B]'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {customDraft.vipRedNameEnabled ? 'ĐANG BẬT MÀU TÊN' : 'ĐANG TẮT MÀU TÊN'}
                    </button>
                  ) : isSelf ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCheckoutModalState({
                          itemType: 'aieo_vip',
                          itemId: '',
                          itemLabel: 'Gói Tháng VIP (1 Tháng)',
                          itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold text-amber-800 dark:text-amber-300"
                    >
                      <Lock className="w-3 h-3" /> Mở Khóa VIP ({aieoVipPriceLabel})
                    </button>
                  ) : null}
                </div>

                {canUseVipNameAndFrame ? (
                  <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center gap-2.5">
                    {VIP_NAME_COLORS.map(preset => {
                      const selected =
                        Boolean(customDraft.vipRedNameEnabled) &&
                        (customDraft.vipNameColor || 'crimson') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={`Màu chữ: ${preset.label}`}
                          onClick={() =>
                            setCustomDraft(prev => ({
                              ...prev,
                              vipRedNameEnabled: true,
                              vipNameColor: preset.id
                            }))
                          }
                          className={`w-7 h-7 rounded-full transition flex items-center justify-center ${
                            selected
                              ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-zinc-900 scale-110'
                              : 'border border-white/80 dark:border-zinc-700 opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: preset.swatch }}
                        >
                          {selected && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] cursor-pointer">
                      <input
                        type="color"
                        aria-label="Tự chọn màu chữ tên tùy ý"
                        value={
                          String(customDraft.vipNameColor || '').startsWith('#')
                            ? customDraft.vipNameColor
                            : (VIP_NAME_COLORS.find(c => c.id === customDraft.vipNameColor)?.swatch || '#E11D48')
                        }
                        onChange={e =>
                          setCustomDraft(prev => ({
                            ...prev,
                            vipRedNameEnabled: true,
                            vipNameColor: e.target.value
                          }))
                        }
                        className="w-4 h-4 rounded border-0 p-0 bg-transparent cursor-pointer"
                      />
                      <span>Tự chọn màu</span>
                    </label>
                  </div>
                ) : (
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    Đăng ký Gói Tháng ({aieoVipPriceLabel}/tháng) để tùy chọn màu chữ tên, khung viền Avatar, ảnh bìa và vào luyện tập Game 14 kho từ.
                  </p>
                )}
              </div>

              {/* Study Goal / Bio + Student Title Toggle */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                    4. Khẩu Hiệu / Giới Thiệu Bản Thân
                  </label>
                  <input
                    type="text"
                    value={customDraft.studyGoal}
                    onChange={e => setCustomDraft(prev => ({ ...prev, studyGoal: e.target.value }))}
                    placeholder="VD: Quyết tâm Band 7.5 trước tháng 12!"
                    className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  />
                </div>

                {!isTargetTeacher && !isTargetSystemAdmin && (
                  <>
                    <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] cursor-pointer">
                      <div>
                        <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">Hiển thị Danh Hiệu trước tên</p>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                          Bật để bạn bè thấy Danh Hiệu ({titleSummary?.title?.icon} {titleSummary?.title?.label}) trong Game &amp; Hồ sơ.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(customDraft.showTitleBadge)}
                        onChange={e => setCustomDraft(prev => ({ ...prev, showTitleBadge: e.target.checked }))}
                        className="w-4 h-4 accent-[#0369A1]"
                      />
                    </label>

                    <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                            Hiển thị chữ Hạng cạnh tên (Basic / Standard / Plus...)
                          </p>
                          <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                            Hiện huy hiệu hạng theo số đề Thực Chiến đã nạp ngay cạnh tên bạn. Người khác bấm vào chữ hạng sẽ thấy bảng 10 mốc cách mở khóa.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(customDraft.showExamTierBadge)}
                          onChange={e => setCustomDraft(prev => ({ ...prev, showExamTierBadge: e.target.checked }))}
                          className="w-4 h-4 accent-[#0369A1]"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowExamTierGuideModal(true)}
                        className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline inline-flex items-center gap-1"
                      >
                        <Crown className="w-3.5 h-3.5" /> Xem bảng 10 hạng &amp; cách mở khóa →
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#09090B] border-t border-[#E2E8F0] dark:border-[#27272A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] hover:bg-slate-200/70 dark:hover:bg-[#27272A] rounded-md"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isSavingProfileTheme}
                onClick={async () => {
                  if (!handleUpdateUserProfileFields || isSavingProfileTheme) return;
                  setIsSavingProfileTheme(true);
                  try {
                    const safeDraft = {
                      ...customDraft,
                      profileCoverUrl: canUseCustomCover ? customDraft.profileCoverUrl : '',
                      ...(canUseVipNameAndFrame
                        ? {
                            vipRedNameEnabled: Boolean(customDraft.vipRedNameEnabled),
                            vipNameColor: customDraft.vipNameColor || 'crimson',
                            vipEffectsCustomizedAt: Date.now()
                          }
                        : {
                            avatarFrameId: 'none'
                          })
                    };
                    if (!canUseVipNameAndFrame) {
                      delete safeDraft.vipRedNameEnabled;
                      delete safeDraft.vipNameColor;
                    }
                    await handleUpdateUserProfileFields(student.username, safeDraft);
                    setShowCustomizeModal(false);
                  } finally {
                    setIsSavingProfileTheme(false);
                  }
                }}
                className="px-4 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> {isSavingProfileTheme ? 'Đang lưu...' : 'Lưu Tùy Chỉnh Profile'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageCropperModal
        isOpen={Boolean(coverCropSource)}
        sourceUrl={coverCropSource}
        mode="banner"
        confirmLabel="Dùng Ảnh Nền Đã Cắt"
        onCancel={() => setCoverCropSource('')}
        onError={msg => showToast?.(msg || 'Không thể cắt ảnh hình nền.', 'error')}
        onConfirm={croppedUrl => {
          setCustomDraft(prev => ({ ...prev, profileCoverUrl: croppedUrl }));
          setCoverCropSource('');
        }}
      />

      <ExamTierGuideModal
        isOpen={showExamTierGuideModal}
        user={student}
        isSelf={isSelf}
        onToggleVisibility={
          isSelf && handleUpdateUserProfileFields
            ? nextVisible => {
                handleUpdateUserProfileFields(student.username, {
                  showExamTierBadge: Boolean(nextVisible),
                  customToast: nextVisible
                    ? 'Đã BẬT hiển thị chữ Hạng cạnh tên!'
                    : 'Đã ẨN chữ Hạng cạnh tên.'
                });
              }
            : null
        }
        onClose={() => setShowExamTierGuideModal(false)}
      />

      {Boolean(checkoutModalState) && isSelf && (
        <CoverCheckoutModal
          key={`${checkoutModalState.itemType || 'cover'}:${checkoutModalState.itemId || ''}:${checkoutModalState.renew ? 1 : 0}`}
          isOpen={true}
          itemType={checkoutModalState.itemType || 'cover'}
          itemId={checkoutModalState.itemId || ''}
          itemLabel={checkoutModalState.itemLabel || ''}
          itemPrice={checkoutModalState.itemPrice}
          renew={Boolean(checkoutModalState.renew)}
          currentUser={student}
          paymentConfig={paymentConfig}
          onClose={() => setCheckoutModalState(null)}
          onUnlockedReady={() => openCustomizeModal()}
          onNavigateAfterPurchase={onNavigateAfterPurchase}
          onEquipPurchasedTitle={tid => {
            if (!tid || !handleUpdateUserProfileFields) return;
            handleUpdateUserProfileFields(student.username, {
              equippedTitleId: tid,
              showTitleBadge: true,
              customToast: `Đã đeo danh hiệu mới!`
            });
          }}
          onRequestUnlock={onRequestCoverUnlock}
          onPullSync={onPullSync}
          showToast={showToast}
        />
      )}
    </>
  );
}
