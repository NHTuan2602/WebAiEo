import { Suspense, useCallback, useState, useEffect, useRef } from 'react';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { speakEnglishAudio, stopEnglishTts } from './utils/englishTts';
import { normalizeBrandTeacherUser } from './constants/brandInfo';
import {
  AIEO_VIP_PRICE_VND,
  DEFAULT_EXAM_PRICE_VND,
  FRIEND_ROOM_TICKET_PRICE_VND,
  GACHA_WISH_1_PRICE_VND,
  GACHA_WISH_10_PRICE_VND,
  MAX_AUDIO_UPLOAD_BYTES,
  canCreateFriendRoomNow,
  evaluateTitleUnlockNotification,
  getFriendRoomTicketCredits,
  getRealExamComboMeta,
  getRealExamCredits,
  getTestPurchasePriceVnd,
  hasActiveAieoVip,
  hasTestPurchaseAccess,
  isPerAttemptPaidTest,
  hasVipFriendRoomAccess,
  isAnimatedDataUrl,
  normalizePaymentConfig,
  normalizeVipNameColor,
  normalizeVipNeonCoverColor,
  resolveEffectiveUserAvatarUrl,
  resolveStudentTitleSummary
} from './constants/profileCustomization';
import {
  DEFAULT_VOCAB_TEXT,
  VOCAB_PRESETS,
  GAME_ROUND_TIME_LIMITS,
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_DURATIONS,
  canUserAccessTest,
  canViewerSeeMember,
  evaluateSpeakingDailyCompliance,
  getVietnamTodayDateKey,
  normalizeExamConfig,
  evaluateTestSchedule,
  formatViDateTime,
  getReadingPassages,
  getListeningTracks,
  normalizePlayableAudioUrl,
  resolveListeningTrackAudio,
  createEmptyTestForm,
  createEmptySingleSkillTestForm,
  createDefaultSpeakingSection,
  normalizeSpeakingSection,
  normalizeTestHashtags,
  DEFAULT_ROOMS
} from './constants/seedData';
import {
  createDefaultSpeakingForecastBank,
  normalizeSpeakingForecastBank
} from './constants/speakingForecast';
import { drawAnimalSpaceshipCanvas } from './utils/animalRenderer';
import { appendSnippetFeedback, mergeAiErrorsForAttempt } from './utils/teacherGradingSnippets';
import {
  calculateAutoBand,
  calculateOverallIeltsBand,
  calculateWritingBand,
  getWordCount,
  roundIeltsBand,
  roundDownIeltsHalfBand,
  createUniqueAttemptId,
  getSpeedAdjustedTimeLimit,
  getObjectiveAnswerMaxScore,
  getObjectiveAnswerScore,
  getQuestionCorrectAnswers,
  matchChoiceOption,
  buildRoomInviteLink,
  parseBulkStudentsText,
  parseRawVocabText,
  normalizeRoomObject,
  pruneExpiredRoomChat,
  buildSeededRoundQueues,
  buildPracticeRoundQueues,
  buildDefaultQuestionFields,
  getActiveTeamIds,
  pickBalancedTeamId,
  matchRound4TypingAnswer
} from './utils/examHelpers';
import {
  testGeminiApiConnection,
  simulateAIWritingGrading
} from './utils/geminiGrader';
import { requestAiSpeakingGrading, requestAiWritingGrading, uploadSpeakingRecording, verifyExamRoomPassword } from './utils/speakingApi';
import { KeyRound, Lock, Rocket, X } from 'lucide-react';
import { roundSpeakingBand } from './utils/speakingAiEngine';
import { speakWord, stopSpeakingWord, playSound } from './utils/mediaHelpers';
import { syncClozeBlanksWithQuestions } from './utils/clozeHelpers';
import { dedupeCrossScopeGhostQuestions, getQuestionDisplayNumber, sortClozeTextSectionsByBlankNumber } from './utils/examUiHelpers';
import {
  buildInitialExamState,
  loadExamDraft,
  saveExamDraft,
  clearExamDraft,
  savePendingExamSubmit,
  loadPendingExamSubmit,
  clearPendingExamSubmit,
  loadNavSession,
  saveNavSession,
  clearNavSession,
  loadBuilderDraft,
  saveBuilderDraft,
  clearBuilderDraft
} from './utils/sessionPersistence';
import { exitExamFullscreen, requestExamFullscreen, useExamAntiCheat } from './hooks/useExamAntiCheat';
import Navbar from './components/common/Navbar';
import BackToTopButton from './components/common/BackToTopButton';
import ServerMaintenanceOverlay from './components/common/ServerMaintenanceOverlay';
import AppUpdateBanner from './components/common/AppUpdateBanner';
import {
  getClientBuildId,
  hasAlreadyReloadedForBuild,
  isBuildUpdateAvailable,
  isProtectedWorkState
} from './utils/appVersionGuard';
import GlobalModals from './components/modals/GlobalModals';
import VipPromoPopupModal from './components/modals/VipPromoPopupModal';
import TitleUnlockedCelebrationModal from './components/modals/TitleUnlockedCelebrationModal';
import { isWordAlreadyInSrs } from './utils/resultReviewHelpers';
import {
  purgeLegacyHeavyStorage,
  safeLocalGet,
  safeLocalGetJson,
  safeLocalRemove,
  safeLocalSet,
  safeLocalSetJson,
  safeSessionGet,
  safeSessionSet,
  stripHeavyUserFieldsForStorage
} from './utils/safeStorage';
import AuthScreen from './pages/AuthScreen';
import StudentHome from './pages/StudentHome';

const SkillPracticeHub = lazyWithRetry(() => import('./pages/SkillPracticeHub'), 'skill-hub');
const ExamMode = lazyWithRetry(() => import('./pages/ExamMode'), 'exam-mode');
const ResultView = lazyWithRetry(() => import('./pages/ResultView'), 'result-view');
const StudentProfile = lazyWithRetry(() => import('./pages/StudentProfile'), 'student-profile');
const SpeakingExamRoom = lazyWithRetry(() => import('./pages/SpeakingExamRoom'), 'speaking-room');
const TeacherDashboard = lazyWithRetry(() => import('./pages/TeacherDashboard'), 'teacher-dashboard');
const GameArena = lazyWithRetry(() => import('./pages/GameArena'), 'game-arena');
const IeltsWorldHub = lazyWithRetry(() => import('./pages/IeltsWorldHub'), 'ielts-world-hub');
const EssayTown = lazyWithRetry(() => import('./pages/EssayTown'), 'essay-town');
const CaseClosedPreview = lazyWithRetry(() => import('./pages/CaseClosedPreview'), 'case-closed-preview');
const ExamBuilder = lazyWithRetry(() => import('./pages/ExamBuilder'), 'exam-builder');
const AccountSecurityModal = lazyWithRetry(() => import('./components/modals/AccountSecurityModal'), 'account-security-modal');
const MailConfigModal = lazyWithRetry(() => import('./components/modals/MailConfigModal'), 'mail-config-modal');
const PaymentConfigModal = lazyWithRetry(() => import('./components/modals/PaymentConfigModal'), 'payment-config-modal');
const AdminTitleManagerModal = lazyWithRetry(() => import('./components/modals/AdminTitleManagerModal'), 'admin-title-modal');
const CoverCheckoutModal = lazyWithRetry(() => import('./components/modals/CoverCheckoutModal'), 'cover-checkout-modal');
const RealExamPricingModal = lazyWithRetry(() => import('./components/modals/RealExamPricingModal'), 'pricing-modal');

const REMEMBERED_LOGINS_KEY = 'ielts_remembered_logins_v1';
const REMEMBER_PREF_KEY = 'ielts_remember_password_pref_v1';

const loadRememberedLogins = () => {
  const parsed = safeLocalGetJson(REMEMBERED_LOGINS_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(item => item && typeof item.username === 'string' && item.username.trim() && typeof item.password === 'string' && item.password)
    .slice(0, 5);
};

const persistRememberedLogins = (list) => {
  safeLocalSetJson(REMEMBERED_LOGINS_KEY, (Array.isArray(list) ? list : []).slice(0, 5), { maxBytes: 16 * 1024 });
};

const SEEN_TITLES_PREFIX = 'ielts_seen_titles_v1_';

const loadLocalSeenTitles = (username) => {
  const uname = String(username || '').trim().toLowerCase();
  if (!uname) return { hasBaseline: false, ids: [] };
  const parsed = safeLocalGetJson(`${SEEN_TITLES_PREFIX}${uname}`, null);
  if (!Array.isArray(parsed)) return { hasBaseline: false, ids: [] };
  return { hasBaseline: true, ids: parsed.map(x => String(x || '').trim()).filter(Boolean) };
};

const persistLocalSeenTitles = (username, ids) => {
  const uname = String(username || '').trim().toLowerCase();
  if (!uname) return;
  const clean = Array.from(new Set((Array.isArray(ids) ? ids : []).map(x => String(x || '').trim()).filter(Boolean))).slice(0, 60);
  safeLocalSetJson(`${SEEN_TITLES_PREFIX}${uname}`, clean, { maxBytes: 16 * 1024 });
};

// ==========================================
// 2. MAIN APPLICATION COMPONENT
// ==========================================
export default function App() {
  // Ensure legacy heavy localStorage keys are purged once if App mounts outside main.jsx (e.g. tests)
  useState(() => {
    purgeLegacyHeavyStorage();
    return true;
  });

  // Server-backed datasets stay in React RAM (hydrated from /api/sync/state) — NEVER written to localStorage
  const [usersDb, setUsersDb] = useState(() => ({}));

  // Current Logged-in User (lightweight session metadata cached in localStorage; NULL = Must Login First)
  const [currentUser, setCurrentUser] = useState(() => {
    const parsed = safeLocalGetJson('ielts_current_user', null);
    if (parsed && typeof parsed === 'object') {
      const normalized = normalizeBrandTeacherUser(parsed);
      const slim = stripHeavyUserFieldsForStorage(normalized);
      if (slim) return slim;
    }
    return null; // Forces login screen
  });

  // Tests, Attempts & Rooms live in RAM (hydrated from /api/sync/state — avoids 5 MB localStorage quota crash)
  const [tests, setTests] = useState(() => []);

  const [attempts, setAttempts] = useState(() => []);

  const [roomsDb, setRoomsDb] = useState(() => DEFAULT_ROOMS);

  // Restore exact active page & session state across F5 / tab reload / lag recovery
  const [initialSession] = useState(() => {
    const nav = loadNavSession(currentUser);
    const builderDraft = nav.view === 'EXAM_BUILDER' ? loadBuilderDraft(currentUser?.username) : null;
    return { nav, builderDraft };
  });
  const initialNav = initialSession.nav;
  const initialBuilderDraft = initialSession.builderDraft;

  const [currentRoomPin, setCurrentRoomPin] = useState(() => initialNav.currentRoomPin || '686868');
  const [joinedRoomPin, setJoinedRoomPin] = useState(() => initialNav.joinedRoomPin || null);
  const [roomJoinForm, setRoomJoinForm] = useState(() => {
    const pinFromUrl = typeof window !== 'undefined' ? (new URLSearchParams(window.location.search).get('pin') || '') : '';
    return { pin: pinFromUrl.trim(), pass: '' };
  });
  const [roomJoinError, setRoomJoinError] = useState('');
  const [spaceStarterGiftUnlocked, setSpaceStarterGiftUnlocked] = useState(false);
  const [myCrewColor, setMyCrewColor] = useState(() => {
    const prefs = safeLocalGetJson('ielts_game_pilot_prefs', {});
    return prefs?.colorId || 'cyan';
  });
  const [myAnimalId, setMyAnimalId] = useState(() => {
    const prefs = safeLocalGetJson('ielts_game_pilot_prefs', {});
    return prefs?.animalId || 'cat';
  });
  const [myAccessoryId, setMyAccessoryId] = useState(() => {
    const prefs = safeLocalGetJson('ielts_game_pilot_prefs', {});
    return prefs?.accessoryId || 'crown';
  });
  const avatarImageRef = useRef(null);
  const [lobbyCountdown, setLobbyCountdown] = useState(null);
  const [showCreateRoomModal, setShowCreateRoomModal] = useState(false);
  const [newRoomForm, setNewRoomForm] = useState({ pin: '', pass: 'ielts', name: 'Phòng Đấu Từ Vựng Mới', roundSize: 4, speedMode: 'normal', shufflePerPlayer: false, topicPreset: 'core', maxPlayers: 4, teamCount: 2 });
  const [hostRoomDraft, setHostRoomDraft] = useState({ pin: '686868', name: 'Phòng Từ Vựng Academic IELTS #1', pass: 'ielts', roundSize: 4, speedMode: 'normal', shufflePerPlayer: false, maxPlayers: 30, teamCount: 0 });
  const [globalCheckoutState, setGlobalCheckoutState] = useState(null);
  const [showVipPromoModal, setShowVipPromoModal] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [sentNotifications, setSentNotifications] = useState([]);
  const [pendingRoomInvitePopup, setPendingRoomInvitePopup] = useState(null);
  const roomHostPullHandlerRef = useRef(null);
  const roomInviteHandlerRef = useRef(null);
  const [adminPaymentHistory, setAdminPaymentHistory] = useState([]);
  const [myPaymentTransactions, setMyPaymentTransactions] = useState([]);
  const [classesDb, setClassesDb] = useState({});
  const [customTitles, setCustomTitles] = useState([]);
  const [speakingUnlockTokens, setSpeakingUnlockTokens] = useState(() => {
    try {
      const raw =
        safeSessionGet('ielts_speaking_unlock_tokens_v1', null) ||
        safeLocalGet('ielts_speaking_unlock_tokens_v1', null);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [examUnlockTokens, setExamUnlockTokens] = useState(() => {
    try {
      const raw =
        safeSessionGet('ielts_exam_unlock_tokens_v1', null) ||
        safeLocalGet('ielts_exam_unlock_tokens_v1', null);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      const serialized = JSON.stringify(speakingUnlockTokens || {});
      safeSessionSet('ielts_speaking_unlock_tokens_v1', serialized);
      safeLocalSet('ielts_speaking_unlock_tokens_v1', serialized, { maxBytes: 32 * 1024 });
    } catch {}
  }, [speakingUnlockTokens]);
  useEffect(() => {
    try {
      const serialized = JSON.stringify(examUnlockTokens || {});
      safeSessionSet('ielts_exam_unlock_tokens_v1', serialized);
      safeLocalSet('ielts_exam_unlock_tokens_v1', serialized, { maxBytes: 32 * 1024 });
    } catch {}
  }, [examUnlockTokens]);
  const [examPasswordModal, setExamPasswordModal] = useState(null);
  const [adminTitleModalState, setAdminTitleModalState] = useState({ isOpen: false, targetUsername: null });
  const [focusedTestId, setFocusedTestId] = useState(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const serverClockOffsetMsRef = useRef(0);
  const seenNotifIdsRef = useRef(null);
  const serverBonusTotalRef = useRef(0);
  const [lobbyChatInput, setLobbyChatInput] = useState('');
  const [lobbyNowTick, setLobbyNowTick] = useState(() => Date.now());
  const [serverSyncConnected, setServerSyncConnected] = useState(false);
  const [maintenancePreviewMode, setMaintenancePreviewMode] = useState(() => {
    try {
      if (typeof window === 'undefined') return '';
      const raw = String(new URLSearchParams(window.location.search).get('maintenance') || '')
        .trim()
        .toLowerCase();
      if (!raw || raw === '0' || raw === 'false') return '';
      if (raw === 'crash') return 'crash';
      if (raw === 'error' || raw === 'server_error' || raw === '500' || raw === '502') return 'server_error';
      if (raw === 'disconnected' || raw === 'offline') return 'disconnected';
      return 'maintenance';
    } catch {
      return '';
    }
  });
  const [serverOutageActive, setServerOutageActive] = useState(false);
  const [serverOutageMeta, setServerOutageMeta] = useState({ mode: 'disconnected', statusCode: 0 });
  const [serverOutageDismissed, setServerOutageDismissed] = useState(false);
  const [serverOutageChecking, setServerOutageChecking] = useState(false);
  const consecutiveSyncFailuresRef = useRef(0);
  const serverOutageActiveRef = useRef(false);
  useEffect(() => {
    serverOutageActiveRef.current = serverOutageActive;
  }, [serverOutageActive]);
  const [copiedRoomPin, setCopiedRoomPin] = useState(false);
  const [apiTestState, setApiTestState] = useState({ testing: false, ok: null, message: '', model: '' });
  const [showAuthPass, setShowAuthPass] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [accountSecurityTab, setAccountSecurityTab] = useState(null); // null | 'password' | 'email'
  const [showMailConfigModal, setShowMailConfigModal] = useState(false);
  const [mailConfigured, setMailConfigured] = useState(false);
  const [showPaymentConfigModal, setShowPaymentConfigModal] = useState(false);
  const [showRealExamPricingModal, setShowRealExamPricingModal] = useState(false);
  const [arenaInitialMode, setArenaInitialMode] = useState('hub');
  const [arenaEntryNonce, setArenaEntryNonce] = useState(0);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [knightGachaConfig, setKnightGachaConfig] = useState(null);
  const [essayTownStudentAccess, setEssayTownStudentAccess] = useState(false);
  const handleEssayTownStudentAccessChanged = useCallback(val => {
    setEssayTownStudentAccess(Boolean(val));
  }, []);
  const [gamePracticeLeaderboard, setGamePracticeLeaderboard] = useState([]);
  const [knightPvpLeaderboard, setKnightPvpLeaderboard] = useState([]);
  const [knightPvpRealtime, setKnightPvpRealtime] = useState(null);
  const [dailyRankTitles, setDailyRankTitles] = useState(null);
  const [syncHydrated, setSyncHydrated] = useState(false);
  const [localSeenTitlesMap, setLocalSeenTitlesMap] = useState(() => {
    const parsed = safeLocalGetJson('ielts_current_user', null);
    if (!parsed?.username) return {};
    const local = loadLocalSeenTitles(parsed.username);
    return local.hasBaseline ? { [parsed.username.toLowerCase()]: local.ids } : {};
  });
  const titleBaselinePersistedRef = useRef('');
  const [liveRankDeltas, setLiveRankDeltas] = useState({});
  const prevLiveRanksRef = useRef({});

  // App Navigation: 'AUTH', 'HOME', 'EXAM_MODE', 'RESULT_VIEW', 'TEACHER_DASHBOARD', 'EXAM_BUILDER', 'GAME_ARENA', 'STUDENT_PROFILE'
  const [view, setView] = useState(() => {
    if (initialNav.view === 'EXAM_BUILDER' && !initialBuilderDraft) {
      return 'TEACHER_DASHBOARD';
    }
    return initialNav.view;
  });

  const [selectedTestId, setSelectedTestId] = useState(() => initialNav.selectedTestId || null);
  const [selectedAttemptId, setSelectedAttemptId] = useState(() => initialNav.selectedAttemptId || null);

  // Student Profile States
  const [selectedProfileStudent, setSelectedProfileStudent] = useState(() => initialNav.selectedProfileStudent || null);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [previousView, setPreviousView] = useState(
    () => initialNav.previousView || (currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME')
  );
  const [resultReviewTab, setResultReviewTab] = useState(() => initialNav.resultReviewTab || 'listening'); // 'listening', 'reading', 'writing', 'speaking'
  const [skillHubTab, setSkillHubTab] = useState(() => initialNav.skillHubTab || 'speaking');
  const [speakingPartMode, setSpeakingPartMode] = useState(() => initialNav.speakingPartMode || 'full');
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiConfigSummary, setAiConfigSummary] = useState({ configured: false, provider: null, maskedKey: '' });
  const testingApiKeyRef = useRef(false);
  const [supportAdminProfile, setSupportAdminProfile] = useState(null);
  const [adminFeedbacks, setAdminFeedbacks] = useState([]);
  const [deletedTests, setDeletedTests] = useState([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [teacherNotes, setTeacherNotes] = useState(() => ({}));
  const [tempNoteText, setTempNoteText] = useState('');
  const [globalToast, setGlobalToast] = useState({ text: '', visible: false, type: 'success' });
  const globalToastTimerRef = useRef(null);
  const activeExamSessionRef = useRef(null);
  const writingForensicRef = useRef(null);
  const proctorCmdHandlerRef = useRef(null);
  const forceSubmitExamRef = useRef(null);
  const [proctorWarningModal, setProctorWarningModal] = useState(null);

  const showToast = (text, type = 'success') => {
    clearTimeout(globalToastTimerRef.current);
    setGlobalToast({ text, visible: true, type });
    globalToastTimerRef.current = setTimeout(() => {
      setGlobalToast(prev => ({ ...prev, visible: false }));
    }, 3000);
  };

  // Toggle permission for students to view correct answers (Teacher-controlled)
  const toggleTestAllowViewAnswers = (testId) => {
    if (!testId) return;
    setTests(prev => {
      const updated = prev.map(t => {
        if (t.id === testId) {
          const nextState = !t.allowViewAnswers;
          showToast(
            nextState
              ? `Đã MỞ KHÓA cho học sinh xem đáp án đúng đề "${t.title}"!`
              : `Đã KHÓA đáp án đúng đề "${t.title}" đối với học sinh!`,
            nextState ? 'success' : 'info'
          );
          return { ...t, allowViewAnswers: nextState };
        }
        return t;
      });
      return updated;
    });
    dispatchSyncAction('TOGGLE_TEST_ANSWERS', { testId });
  };

  // Teacher Action: Toggle Exam Visibility (public <-> private)
  const toggleTestVisibility = (testId) => {
    let nextVisibility = 'public';
    setTests(prev =>
      prev.map(t => {
        if (t.id === testId) {
          nextVisibility = (t.visibility || 'public') === 'private' ? 'public' : 'private';
          return { ...t, visibility: nextVisibility };
        }
        return t;
      })
    );
    showToast(
      nextVisibility === 'private'
        ? 'Đã chuyển đề thi sang chế độ Ẩn (Chỉ mình giáo viên thấy).'
        : 'Đã công khai đề thi - Học viên có thể nhìn thấy & làm bài.'
    );
    dispatchSyncAction('TOGGLE_TEST_VISIBILITY', { testId });
  };

  // Shared helper to update quick exam settings on Teacher Dashboard and sync across browsers
  const updateTestQuickConfig = (testId, transformFn, toastMessage) => {
    let updatedTest = null;
    setTests(prev =>
      prev.map(t => {
        if (t.id !== testId) return t;
        updatedTest = transformFn(t);
        return updatedTest;
      })
    );
    if (updatedTest) {
      dispatchSyncAction('UPSERT_TEST', { test: updatedTest });
      if (toastMessage) showToast(toastMessage);
    }
  };

  // Teacher Action: Toggle Exam Mode (Thi thử nhiều lần <-> Thi thật 1 lần)
  const toggleTestExamMode = (testId) => {
    const target = tests.find(t => t.id === testId);
    if (!target) return;
    const cfg = normalizeExamConfig(target);
    const nextMaxAttempts = cfg.maxAttempts === 1 ? 0 : 1;
    const nextPurpose = nextMaxAttempts === 1 ? 'real_exam' : 'practice';
    updateTestQuickConfig(
      testId,
      t => {
        const prevTags = Array.isArray(t.hashtags) ? t.hashtags : [];
        const cleanedTags = prevTags.filter(
          tag => !['#thithật', '#luyệntậptựdo'].includes(String(tag || '').toLowerCase())
        );
        const nextTags =
          nextMaxAttempts === 1
            ? ['#ThiThật', ...cleanedTags]
            : ['#LuyệnTậpTựDo', ...cleanedTags];
        const isSpeaking = normalizeExamConfig(t).focusSkill === 'speaking';
        const spMeta = isSpeaking ? normalizeSpeakingSection(t.speaking) : null;
        return {
          ...t,
          maxAttempts: nextMaxAttempts,
          examPurpose: nextPurpose,
          hashtags: nextTags,
          ...(isSpeaking && spMeta
            ? {
                speaking: {
                  ...spMeta,
                  speakingTrack:
                    spMeta.speakingTrack === 'daily'
                      ? 'daily'
                      : nextMaxAttempts === 1
                      ? 'exam_room'
                      : 'standard',
                  hashtags: nextTags
                }
              }
            : {})
        };
      },
      nextMaxAttempts === 1
        ? `Đã bật THI THẬT cho "${target.title}" - Học sinh chỉ được làm 1 lần!`
        : `Đã bật THI THỬ cho "${target.title}" - Học sinh được làm nhiều lần để ôn thi!`
    );
  };

  // Teacher Action: Toggle Stealth Anti-Cheat (Đếm tab + Khóa chuột phải + Quét Extension)
  const toggleTestAntiCheat = (testId) => {
    const target = tests.find(t => t.id === testId);
    if (!target) return;
    const cfg = normalizeExamConfig(target);
    const nextEnabled = !cfg.antiCheatEnabled;
    updateTestQuickConfig(
      testId,
      t => ({
        ...t,
        antiCheatEnabled: nextEnabled,
        antiCheatExplicitlyDisabled: !nextEnabled
      }),
      nextEnabled
        ? `Đã BẬT chống gian lận cho "${target.title}" (Đếm tab, khóa chuột phải & quét extension).`
        : `Đã TẮT chống gian lận cho "${target.title}" (Học sinh làm bài tự do).`
    );
  };

  // Teacher Action: Quick-update single skill duration (minutes) on Teacher Dashboard
  const updateTestQuickDuration = (testId, skill, minsValue) => {
    const cleanMins = Math.max(1, Math.min(180, Number(minsValue) || 1));
    const skillLabel = { listening: 'Listening', reading: 'Reading', writing: 'Writing' }[skill] || skill;
    updateTestQuickConfig(
      testId,
      t => {
        const cfg = normalizeExamConfig(t);
        return {
          ...t,
          sectionDurations: { ...cfg.durations, [skill]: cleanMins },
          sectionOrder: cfg.order,
          sequentialMode: cfg.sequentialMode
        };
      },
      `Đã lưu thời gian ${skillLabel}: ${cleanMins} phút!`
    );
  };

  // Teacher Action: Inline Quick-Rename test title on Teacher Dashboard
  const updateTestQuickTitle = (testId, nextTitle) => {
    const cleanTitle = String(nextTitle || '').trim();
    if (!cleanTitle) {
      showToast('Tên đề thi không được để trống!', 'error');
      return false;
    }
    updateTestQuickConfig(
      testId,
      t => ({ ...t, title: cleanTitle }),
      `Đã đổi tên đề thi thành "${cleanTitle}"!`
    );
    return true;
  };

  // Update User Target Band / Display Name / Goal / Role / Avatar (Teacher or Student)
  const handleUpdateUserProfileFields = async (username, patch) => {
    const targetUser =
      (username && usersDb[username]) ||
      (username && currentUser?.username === username ? currentUser : null) ||
      (username && supportAdminProfile?.username === username ? supportAdminProfile : null);
    if (!username || !targetUser) return;
    const nextRole =
      patch.role && currentUser?.role === 'teacher' && username !== currentUser?.username && !targetUser.isSuperAdmin
        ? (patch.role === 'teacher' ? 'teacher' : 'student')
        : targetUser.role;
    const cleanBand =
      nextRole === 'teacher'
        ? 9.0
        : patch.targetBand !== undefined
          ? Math.min(9.0, Math.max(4.0, Math.round((Number(patch.targetBand) || 7.0) * 2) / 2))
          : targetUser.targetBand;
    const cleanSkillTarget = (rawVal, fallbackVal) => {
      if (rawVal === undefined) return fallbackVal ?? null;
      if (rawVal === null || rawVal === '') return null;
      const n = Number(rawVal);
      if (!Number.isFinite(n)) return fallbackVal ?? null;
      return Math.min(9.0, Math.max(4.0, Math.round(n * 2) / 2));
    };
    const nextAvatar = patch.avatarUrl !== undefined ? (patch.avatarUrl || '') : targetUser.avatarUrl;
    const nextPrevStaticAvatar =
      patch.avatarUrl === undefined
        ? targetUser.previousStaticAvatarUrl
        : !nextAvatar
        ? ''
        : !isAnimatedDataUrl(nextAvatar)
        ? nextAvatar
        : targetUser.avatarUrl && !isAnimatedDataUrl(targetUser.avatarUrl)
        ? targetUser.avatarUrl
        : targetUser.previousStaticAvatarUrl || '';
    const mergedAckIds = Array.isArray(patch.acknowledgedTitleIds)
      ? Array.from(new Set([...(Array.isArray(targetUser.acknowledgedTitleIds) ? targetUser.acknowledgedTitleIds : []), ...patch.acknowledgedTitleIds]))
      : targetUser.acknowledgedTitleIds;
    const updatedUser = {
      ...targetUser,
      role: nextRole,
      ...(patch.name !== undefined ? { name: patch.name.trim() || targetUser.name } : {}),
      ...(nextRole === 'teacher' || patch.targetBand !== undefined ? { targetBand: cleanBand } : {}),
      ...(patch.targetListening !== undefined ? { targetListening: cleanSkillTarget(patch.targetListening, targetUser.targetListening) } : {}),
      ...(patch.targetReading !== undefined ? { targetReading: cleanSkillTarget(patch.targetReading, targetUser.targetReading) } : {}),
      ...(patch.targetWriting !== undefined ? { targetWriting: cleanSkillTarget(patch.targetWriting, targetUser.targetWriting) } : {}),
      ...(patch.targetSpeaking !== undefined ? { targetSpeaking: cleanSkillTarget(patch.targetSpeaking, targetUser.targetSpeaking) } : {}),
      ...(patch.studyGoal !== undefined ? { studyGoal: patch.studyGoal.trim() } : {}),
      ...(patch.avatarUrl !== undefined ? { avatarUrl: nextAvatar, previousStaticAvatarUrl: nextPrevStaticAvatar } : {}),
      ...(patch.profileBannerId !== undefined ? { profileBannerId: patch.profileBannerId || 'ocean' } : {}),
      ...(patch.profileCoverUrl !== undefined ? { profileCoverUrl: patch.profileCoverUrl || '' } : {}),
      ...(patch.avatarFrameId !== undefined ? { avatarFrameId: patch.avatarFrameId || 'none' } : {}),
      ...(patch.equippedTitleId !== undefined ? { equippedTitleId: patch.equippedTitleId || 'newbie' } : {}),
      ...(patch.showTitleBadge !== undefined ? { showTitleBadge: Boolean(patch.showTitleBadge) } : {}),
      ...(patch.showExamTierBadge !== undefined ? { showExamTierBadge: Boolean(patch.showExamTierBadge) } : {}),
      ...(patch.vipRedNameEnabled !== undefined ? { vipRedNameEnabled: Boolean(patch.vipRedNameEnabled) } : {}),
      ...(patch.vipNameColor !== undefined ? { vipNameColor: normalizeVipNameColor(patch.vipNameColor) } : {}),
      ...(patch.vipTagEnabled !== undefined ? { vipTagEnabled: Boolean(patch.vipTagEnabled) } : {}),
      ...(patch.vipNeonCoverEnabled !== undefined ? { vipNeonCoverEnabled: Boolean(patch.vipNeonCoverEnabled) } : {}),
      ...(patch.vipNeonCoverColor !== undefined ? { vipNeonCoverColor: normalizeVipNeonCoverColor(patch.vipNeonCoverColor) } : {}),
      ...(patch.vipEffectsCustomizedAt !== undefined ? { vipEffectsCustomizedAt: Number(patch.vipEffectsCustomizedAt) || Date.now() } : {}),
      ...(Array.isArray(mergedAckIds) ? { acknowledgedTitleIds: mergedAckIds } : {})
    };
    setUsersDb(prev => ({ ...prev, [username]: updatedUser }));
    if (supportAdminProfile?.username === username) {
      setSupportAdminProfile(prev => (prev ? { ...prev, ...updatedUser } : prev));
    }
    if (currentUser?.username === username) {
      currentUserRef.current = updatedUser;
      setCurrentUser(updatedUser);
      if (patch.avatarUrl !== undefined) {
        setMyCrewColor(nextAvatar ? 'avatar' : (myCrewColor === 'avatar' ? 'cyan' : myCrewColor));
      }
    }
    const snap = await dispatchSyncAction('UPSERT_USER', { username, user: updatedUser });
    if (!snap && lastSyncRejectionStatusRef.current > 0) {
      await pullServerSyncState(true, 'live');
      return false;
    }
    if (!patch.silentToast) {
      const isStylingOnly =
        patch.profileBannerId !== undefined ||
        patch.profileCoverUrl !== undefined ||
        patch.avatarFrameId !== undefined ||
        patch.equippedTitleId !== undefined ||
        patch.showTitleBadge !== undefined ||
        patch.showExamTierBadge !== undefined ||
        patch.vipRedNameEnabled !== undefined ||
        patch.vipNameColor !== undefined ||
        patch.vipTagEnabled !== undefined ||
        patch.vipNeonCoverEnabled !== undefined ||
        patch.vipNeonCoverColor !== undefined;
      showToast(
        patch.customToast
          ? patch.customToast
          : isStylingOnly
          ? `Đã cập nhật giao diện hồ sơ & danh hiệu cho ${updatedUser.name}!`
          : updatedUser.role === 'teacher'
          ? `Đã cập nhật tài khoản ${updatedUser.isSuperAdmin ? 'Quản trị' : 'Giáo viên'} ${updatedUser.name}!`
          : `Đã cập nhật tài khoản ${updatedUser.name} (Target Band ${updatedUser.targetBand})!`
      );
    }
  };

  // Super Admin Custom Titles & User Title Grants + Speaking Room Unlock
  const handleUpsertCustomTitle = async (customTitleObj) => {
    if (!currentUser?.isSuperAdmin || !customTitleObj?.label?.trim()) return false;
    const snap = await dispatchSyncAction('UPSERT_CUSTOM_TITLE', { customTitle: customTitleObj });
    if (!snap && lastSyncRejectionStatusRef.current > 0) return false;
    return true;
  };

  const handleDeleteCustomTitle = async (titleId) => {
    if (!currentUser?.isSuperAdmin || !titleId) return false;
    const snap = await dispatchSyncAction('DELETE_CUSTOM_TITLE', { titleId });
    if (!snap && lastSyncRejectionStatusRef.current > 0) return false;
    showToast('Đã xóa danh hiệu tùy chỉnh.', 'info');
    return true;
  };

  const handleGrantUserTitles = async (targetUsername, titleIds, mode = 'add') => {
    if (!currentUser?.isSuperAdmin || !targetUsername) return false;
    const cleanIds = (Array.isArray(titleIds) ? titleIds : [titleIds]).filter(Boolean);
    const snap = await dispatchSyncAction('GRANT_USER_TITLES', {
      username: targetUsername,
      titleIds: cleanIds,
      mode
    });
    if (!snap && lastSyncRejectionStatusRef.current > 0) return false;
    const targetName = usersDb[targetUsername]?.name || targetUsername;
    showToast(
      mode === 'remove'
        ? `Đã gỡ danh hiệu khỏi tài khoản ${targetName}.`
        : `Đã trao danh hiệu cho ${targetName}!`
    );
    return true;
  };

  const handleToggleUserCoverUnlock = async (targetUsername, unlocked = true) => {
    if (!currentUser?.isSuperAdmin || !targetUsername) return false;
    const snap = await dispatchSyncAction('TOGGLE_USER_COVER_UNLOCK', {
      username: targetUsername,
      unlocked: Boolean(unlocked)
    });
    if (!snap && lastSyncRejectionStatusRef.current > 0) return false;
    const targetName = usersDb[targetUsername]?.name || targetUsername;
    showToast(
      unlocked
        ? `Đã mở khóa quyền tải Ảnh Nền Riêng cho ${targetName}!`
        : `Đã khóa lại quyền tải Ảnh Nền Riêng của ${targetName}.`,
      unlocked ? 'success' : 'info'
    );
    return true;
  };

  const handleToggleUserSubscription = async (targetUsername, planType = 'aieo_vip', unlocked = true, testId = '') => {
    if (!currentUser?.isSuperAdmin || !targetUsername) return false;
    const snap = await dispatchSyncAction('TOGGLE_USER_SUBSCRIPTION', {
      username: targetUsername,
      kind: planType,
      testId: planType === 'test' ? String(testId || '') : undefined,
      active: Boolean(unlocked)
    });
    if (!snap && lastSyncRejectionStatusRef.current > 0) return false;
    const targetName = usersDb[targetUsername]?.name || targetUsername;
    const comboLabelMeta = getRealExamComboMeta(planType, paymentConfig);
    const planLabel =
      planType === 'aieo_vip'
        ? 'Gói IELTS VIP (1 Tháng)'
        : comboLabelMeta
        ? `${comboLabelMeta.label} (${unlocked ? '+' : '-'}${comboLabelMeta.credits} lượt Thực Chiến)`
        : planType === 'real_exam_credit'
        ? `${unlocked ? '+1' : '-1'} Lượt Thực Chiến Thi Thật`
        : planType === 'room_ticket'
        ? `${unlocked ? '+1' : '-1'} Vé Tạo Phòng Đấu Riêng (5k)`
        : planType === 'gacha_wish_1'
        ? `${unlocked ? '+1' : '-1'} Lượt Quay Gacha Hiệp Sĩ (5k)`
        : planType === 'gacha_wish_10'
        ? `${unlocked ? '+10' : '-10'} Lượt Quay Gacha Hiệp Sĩ (50k)`
        : planType === 'test'
        ? 'quyền thi Đề Thực Chiến 4 Kỹ Năng'
        : 'quyền mở gói tháng';
    showToast(
      unlocked
        ? `Đã kích hoạt ${planLabel} cho ${targetName}!`
        : planType === 'real_exam_credit' || planType === 'room_ticket'
        ? `Đã trừ ${planLabel} của ${targetName}.`
        : `Đã thu hồi ${planLabel} của ${targetName}.`,
      unlocked ? 'success' : 'info'
    );
    return true;
  };

  const openGlobalCheckoutModal = (opts = {}) => {
    const cfgPay = normalizePaymentConfig(paymentConfig || {});
    const itemType = opts.itemType || 'aieo_vip';
    const comboMeta = getRealExamComboMeta(itemType, cfgPay);
    const defaultLabel =
      itemType === 'aieo_vip'
        ? 'Gói IELTS VIP Full Quyền (1 Tháng)'
        : comboMeta
        ? `${comboMeta.label} - Thực Chiến Thi Thật 4 Kỹ Năng`
        : itemType === 'room_ticket'
        ? 'Vé Tạo 1 Phòng Đấu Riêng (5k/lần)'
        : itemType === 'gacha_wish_1'
        ? 'Mua 1 Lượt Quay Gacha Hiệp Sĩ (5.000đ)'
        : itemType === 'gacha_wish_10'
        ? 'Mua Gói 10 Lượt Quay Gacha Hiệp Sĩ (50.000đ)'
        : itemType === 'test'
        ? 'Chi Phí Test Thực Chiến IELTS (4 Kỹ Năng)'
        : 'Ảnh Nền Riêng (1 Tháng)';
    const defaultPrice =
      itemType === 'aieo_vip'
        ? (cfgPay.aieoVipPrice ?? AIEO_VIP_PRICE_VND)
        : comboMeta
        ? comboMeta.price
        : itemType === 'room_ticket'
        ? (cfgPay.friendRoomTicketPrice ?? FRIEND_ROOM_TICKET_PRICE_VND)
        : itemType === 'gacha_wish_1'
        ? (cfgPay.gachaWish1Price ?? GACHA_WISH_1_PRICE_VND)
        : itemType === 'gacha_wish_10'
        ? (cfgPay.gachaWish10Price ?? GACHA_WISH_10_PRICE_VND)
        : itemType === 'test'
        ? (cfgPay.defaultExamPriceVnd ?? DEFAULT_EXAM_PRICE_VND)
        : cfgPay.coverUnlockPrice;
    setGlobalCheckoutState({
      itemType,
      itemId: opts.itemId || '',
      itemLabel: opts.itemLabel || defaultLabel,
      itemPrice: opts.itemPrice !== undefined ? opts.itemPrice : defaultPrice,
      renew: Boolean(opts.renew)
    });
  };

  const handleRequestCoverUnlock = async (reqOpts = {}) => {
    if (!currentUser?.username) return false;
    const isComboRequest = Boolean(getRealExamComboMeta(reqOpts?.itemType, paymentConfig));
    const payload =
      reqOpts?.itemType === 'title' && reqOpts?.itemId
        ? { itemType: 'title', itemId: reqOpts.itemId, renew: Boolean(reqOpts.renew) }
        : reqOpts?.itemType === 'test' && reqOpts?.itemId
        ? { itemType: 'test', itemId: reqOpts.itemId, renew: Boolean(reqOpts.renew) }
        : isComboRequest ||
          reqOpts?.itemType === 'aieo_vip' ||
          reqOpts?.itemType === 'room_ticket' ||
          reqOpts?.itemType === 'gacha_wish_1' ||
          reqOpts?.itemType === 'gacha_wish_10'
        ? { itemType: reqOpts.itemType, renew: Boolean(reqOpts.renew) }
        : { itemType: 'cover', renew: Boolean(reqOpts.renew) };
    const snap = await dispatchSyncAction('REQUEST_COVER_UNLOCK', payload);
    if (!snap && lastSyncRejectionStatusRef.current > 0) return false;
    showToast('Đã gửi yêu cầu xác nhận thanh toán tới Quản Trị Hệ Thống (SĐT/Zalo: 0367073526)!');
    return true;
  };

  const handleSpeakingRoomUnlocked = (testId, unlockToken, unlockedTest = null) => {
    if (!testId || !unlockToken) return;
    setSpeakingUnlockTokens(prev => ({ ...prev, [testId]: unlockToken }));
    if (unlockedTest && typeof unlockedTest === 'object' && unlockedTest.id === testId) {
      skipNextTestsBroadcastRef.current = true;
      setTests(prev => prev.map(t => (t?.id === unlockedTest.id ? unlockedTest : t)));
    }
  };

  // Teacher Action: Duplicate Test (defaults copy to private so students can't accidentally open it)
  const handleDuplicateTest = (testObj) => {
    if (!testObj) return;
    const copyId = `test-copy-${Date.now()}`;
    const duplicated = {
      ...JSON.parse(JSON.stringify(testObj)),
      id: copyId,
      title: `${testObj.title} (Bản sao)`,
      visibility: 'private',
      allowViewAnswers: false,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setTests(prev => [duplicated, ...prev]);
    dispatchSyncAction('UPSERT_TEST', { test: duplicated });
    showToast(`Đã nhân bản đề "${testObj.title}" ở chế độ Riêng tư!`);
  };

  // Teacher Action: Delete Test
  const handleDeleteTest = (testObj) => {
    if (!testObj?.id) return;
    if (!window.confirm(`Bạn có chắc muốn xóa đề thi "${testObj.title}"? Dữ liệu bài nộp cũ vẫn được giữ trong bảng điểm.`)) {
      return;
    }
    setTests(prev => prev.filter(t => t.id !== testObj.id));
    dispatchSyncAction('DELETE_TEST', { testId: testObj.id });
    showToast(`Đã xóa đề thi "${testObj.title}".`, 'info');
  };

  // Teacher Action: Delete Attempt (unlock student on 1-attempt exam / reset attempt)
  const handleDeleteAttempt = (attemptObj) => {
    if (!attemptObj?.id) return;
    if (!window.confirm(`Xóa lượt làm bài của "${attemptObj.studentName}" cho đề "${attemptObj.testTitle}" để học viên có thể thi lại?`)) {
      return;
    }
    setAttempts(prev => prev.filter(a => a.id !== attemptObj.id));
    dispatchSyncAction('DELETE_ATTEMPT', { attemptId: attemptObj.id });
    showToast(`Đã mở khóa lượt làm lại cho học viên ${attemptObj.studentName}.`);
  };

  // Teacher Action: Create Single or Bulk Accounts (Strictly Teacher Only)
  const handleSaveNewStudents = async (e) => {
    if (e) e.preventDefault();
    if (currentUser?.role !== 'teacher') {
      showToast('Chỉ Giáo viên mới có quyền tạo tài khoản mới!', 'error');
      return;
    }
    const today = new Date().toISOString().split('T')[0];

    if (addStudentMode === 'single') {
      const uname = (newStudentForm.username || '').trim().replace(/^@+/, '').replace(/\s+/g, '_');
      const pass = (newStudentForm.password || '').trim();
      const name = (newStudentForm.name || '').trim() || uname;
      const role = newStudentForm.role === 'teacher' ? 'teacher' : 'student';
      const band = role === 'teacher'
        ? 9.0
        : Math.min(9.0, Math.max(4.0, roundIeltsBand(Number(newStudentForm.targetBand) || 7.0)));
      if (!uname || !pass) {
        showToast('Vui lòng nhập tên đăng nhập và mật khẩu tài khoản!', 'error');
        return;
      }
      const hasDuplicate = Object.keys(usersDb || {}).some(
        k => k.replace(/^@+/, '').toLowerCase() === uname.toLowerCase()
      );
      if (hasDuplicate) {
        showToast(`Tài khoản "${uname}" đã tồn tại!`, 'error');
        return;
      }
      const userObj = { username: uname, pass, name, role, targetBand: band, joinedDate: today };
      const snap = await dispatchSyncAction('UPSERT_USER', { username: uname, user: userObj });
      if (!snap && lastSyncRejectionStatusRef.current > 0) {
        return;
      }
      if (!snap) {
        setUsersDb(prev => ({ ...prev, [uname]: userObj }));
      }
      setNewStudentForm({ username: '', name: '', password: '123', targetBand: 7.0, role: 'student' });
      setShowAddStudentModal(false);
      showToast(`Đã tạo tài khoản ${role === 'teacher' ? 'Giáo viên' : 'Học viên'} "${name}" (@${uname})!`);
      return;
    }

    const parsedList = parseBulkStudentsText(bulkStudentsText);
    if (parsedList.length === 0) {
      showToast('Không có dòng hợp lệ. Định dạng: username | Họ tên | mật khẩu | targetBand', 'error');
      return;
    }
    const existingKeysLower = new Set(
      Object.keys(usersDb || {}).map(k => k.replace(/^@+/, '').toLowerCase())
    );
    const createdUsers = {};
    let skipped = 0;
    parsedList.forEach(item => {
      if (existingKeysLower.has(item.username.toLowerCase()) || createdUsers[item.username]) {
        skipped++;
        return;
      }
      existingKeysLower.add(item.username.toLowerCase());
      createdUsers[item.username] = {
        username: item.username,
        pass: item.pass,
        name: item.name,
        role: 'student',
        targetBand: item.targetBand,
        joinedDate: today
      };
    });
    const addedEntries = Object.entries(createdUsers);
    if (addedEntries.length === 0) {
      showToast('Tất cả tên tài khoản trong danh sách đều đã tồn tại!', 'error');
      return;
    }
    const snap = await dispatchSyncAction('UPSERT_USERS_BULK', { users: addedEntries.map(([, user]) => user) });
    if (!snap && lastSyncRejectionStatusRef.current > 0) {
      return;
    }
    if (!snap) {
      setUsersDb(prev => ({ ...prev, ...createdUsers }));
    }
    setShowAddStudentModal(false);
    showToast(`Đã thêm ${addedEntries.length} học viên${skipped > 0 ? ` (bỏ qua ${skipped} tài khoản trùng)` : ''}!`);
  };

  // Teacher Action: Reset Account Password
  const handleResetStudentPassword = async (e) => {
    if (e) e.preventDefault();
    if (currentUser?.role !== 'teacher' || !editingStudentAccount) return;
    const rawUname = String(editingStudentAccount.username || '').trim();
    const matchedLocalKey = usersDb[rawUname]
      ? rawUname
      : (Object.keys(usersDb || {}).find(k => k.replace(/^@+/, '').toLowerCase() === rawUname.replace(/^@+/, '').toLowerCase()) || rawUname);
    const uname = matchedLocalKey;
    const baseUser = usersDb[uname] || editingStudentAccount;
    const isActorSuperAdmin = Boolean(currentUser?.isSuperAdmin);
    if ((baseUser.isSuperAdmin || uname.replace(/^@+/, '').toLowerCase() === 'tuanpro123s') && !isActorSuperAdmin) {
      showToast('Không có quyền thao tác trên tài khoản Quản trị hệ thống!', 'error');
      return;
    }
    if (baseUser.role === 'teacher' && uname !== currentUser.username && !isActorSuperAdmin) {
      showToast('Chỉ Quản trị hệ thống mới có quyền đổi mật khẩu tài khoản Giáo viên khác!', 'error');
      return;
    }
    const nextPass = (studentPasswordDraft || '').trim();
    if (!nextPass) {
      showToast('Mật khẩu mới không được để trống!', 'error');
      return;
    }
    const snap = await dispatchSyncAction('RESET_USER_PASSWORD', { username: uname, password: nextPass });
    if (!snap && lastSyncRejectionStatusRef.current > 0) {
      if (lastSyncRejectionStatusRef.current === 404) {
        setEditingStudentAccount(null);
        setStudentPasswordDraft('');
        await pullServerSyncState(true, 'live');
      }
      return;
    }
    if (!snap && !serverSyncConnectedRef.current) {
      const updatedOffline = { ...baseUser, pass: nextPass };
      setUsersDb(prev => ({ ...prev, [uname]: updatedOffline }));
    }
    setRememberedLogins(prev => {
      if (!prev.some(item => item.username.toLowerCase() === uname.replace(/^@+/, '').toLowerCase())) return prev;
      const updatedList = prev.map(item =>
        item.username.toLowerCase() === uname.replace(/^@+/, '').toLowerCase()
          ? { ...item, password: nextPass, savedAt: Date.now() }
          : item
      );
      persistRememberedLogins(updatedList);
      return updatedList;
    });
    setEditingStudentAccount(null);
    setStudentPasswordDraft('');
    showToast(`Đã đặt lại mật khẩu mới cho tài khoản ${baseUser.name || uname}!`);
  };

  // Teacher Action: Delete Managed Account (also cleans associated student attempts)
  const handleDeleteAccount = (userObj) => {
    if (currentUser?.role !== 'teacher' || !userObj?.username) return;
    const uname = userObj.username;
    if (userObj.isSuperAdmin || uname === 'tuanpro123s') {
      showToast('Không thể xóa tài khoản Quản trị hệ thống!', 'error');
      return;
    }
    if (uname === currentUser.username) {
      showToast('Không thể tự xóa tài khoản đang đăng nhập!', 'error');
      return;
    }
    const teacherCount = Object.values(usersDb).filter(
      u => u?.role === 'teacher' && !u?.isSuperAdmin && u?.username !== 'tuanpro123s'
    ).length;
    if (userObj.role === 'teacher' && teacherCount <= 1) {
      showToast('Cần giữ lại ít nhất 1 tài khoản Giáo viên trong hệ thống!', 'error');
      return;
    }
    const relatedAttemptCount = attempts.filter(a => a.studentId === uname || a.studentUsername === uname).length;
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa tài khoản "${userObj.name}" (@${uname})${
          relatedAttemptCount > 0 ? ` và ${relatedAttemptCount} bài làm liên quan` : ''
        }?`
      )
    ) {
      return;
    }
    setUsersDb(prev => {
      const next = { ...prev };
      delete next[uname];
      return next;
    });
    setTeacherNotes(prev => {
      if (!prev[uname]) return prev;
      const next = { ...prev };
      delete next[uname];
      return next;
    });
    if (relatedAttemptCount > 0) {
      setAttempts(prev => prev.filter(a => a.studentId !== uname && a.studentUsername !== uname));
    }
    dispatchSyncAction('DELETE_USER', { username: uname, purgeAttempts: true });
    showToast(`Đã xóa tài khoản "${userObj.name}" (@${uname}).`, 'info');
  };

  // Teacher Action: Bulk Delete Selected Accounts (atomic server batch + attempt cleanup)
  const handleBulkDeleteAccounts = (rawUsernames = []) => {
    if (currentUser?.role !== 'teacher') return false;
    const cleanSet = new Set(
      (Array.isArray(rawUsernames) ? rawUsernames : [])
        .map(u => String(u || '').trim())
        .filter(uname => {
          if (!uname || uname === 'tuanpro123s' || uname === currentUser.username) return false;
          const target = usersDb[uname];
          if (target?.isSuperAdmin) return false;
          return Boolean(target);
        })
    );
    const cleanNames = Array.from(cleanSet);
    if (cleanNames.length === 0) {
      showToast('Chưa chọn tài khoản hợp lệ nào để xóa.', 'error');
      return false;
    }
    const remainingTeachers = Object.values(usersDb).filter(
      u => u?.role === 'teacher' && !u?.isSuperAdmin && u?.username !== 'tuanpro123s' && !cleanSet.has(u.username)
    ).length;
    if (remainingTeachers < 1) {
      showToast('Cần giữ lại ít nhất 1 tài khoản Giáo viên trong hệ thống!', 'error');
      return false;
    }
    const relatedAttempts = attempts.filter(
      a => cleanSet.has(a.studentId) || cleanSet.has(a.studentUsername)
    ).length;
    if (
      !window.confirm(
        `Xác nhận xóa ${cleanNames.length} tài khoản đã chọn${
          relatedAttempts > 0 ? ` cùng ${relatedAttempts} bài nộp liên quan` : ''
        }? Thao tác này không thể hoàn tác.`
      )
    ) {
      return false;
    }
    setUsersDb(prev => {
      const next = { ...prev };
      cleanNames.forEach(uname => delete next[uname]);
      return next;
    });
    setTeacherNotes(prev => {
      const next = { ...prev };
      let removed = false;
      cleanNames.forEach(uname => {
        if (next[uname]) {
          delete next[uname];
          removed = true;
        }
      });
      return removed ? next : prev;
    });
    if (relatedAttempts > 0) {
      setAttempts(prev => prev.filter(a => !cleanSet.has(a.studentId) && !cleanSet.has(a.studentUsername)));
    }
    dispatchSyncAction('DELETE_USERS_BULK', { usernames: cleanNames, purgeAttempts: true });
    showToast(`Đã xóa gọn ${cleanNames.length} tài khoản${relatedAttempts > 0 ? ` & ${relatedAttempts} bài làm` : ''}!`, 'info');
    return true;
  };

  // Teacher Action: Purge Orphaned Attempts Whose Accounts Were Deleted
  const handlePurgeOrphanAttempts = () => {
    if (currentUser?.role !== 'teacher') return;
    const orphanCount = attempts.filter(a => a.studentId && !usersDb[a.studentId]).length;
    if (orphanCount === 0) {
      showToast('Không có bài nộp mồ côi nào cần dọn dẹp.', 'info');
      return;
    }
    if (!window.confirm(`Dọn sạch ${orphanCount} bài làm thuộc các tài khoản đã xóa khỏi bảng điểm?`)) {
      return;
    }
    setAttempts(prev => prev.filter(a => !a.studentId || Boolean(usersDb[a.studentId])));
    dispatchSyncAction('PURGE_ORPHAN_ATTEMPTS', {});
    showToast(`Đã dọn sạch ${orphanCount} bài làm của tài khoản đã xóa!`, 'info');
  };

  // Teacher Action: Copy Room Invite Link (?pin=...)
  const handleCopyInviteLink = (pin = currentRoomPin) => {
    const url = buildRoomInviteLink(pin);
    if (!url) return;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast(`Đã sao chép Link mời vào phòng PIN ${pin}!`);
  };

  // Teacher Action: Kick player out of lobby / live room
  const handleKickLobbyPlayer = (pin, username, displayName) => {
    if (!pin || !username) return;
    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[pin], pin);
      const nextLobby = { ...r.lobbyPlayers };
      const nextLive = { ...r.liveMatch };
      delete nextLobby[username];
      delete nextLive[username];
      return {
        ...prev,
        [pin]: { ...r, lobbyPlayers: nextLobby, liveMatch: nextLive }
      };
    });
    dispatchSyncAction('KICK_LOBBY_PLAYER', { pin, username });
    showToast(`Đã mời "${displayName || username}" rời khỏi phòng ${pin}.`, 'info');
  };

  // Teacher Action: End active match & freeze standings
  const handleFinishRoomMatch = (pin = currentRoomPin) => {
    if (!pin) return;
    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[pin], pin);
      return { ...prev, [pin]: { ...r, status: 'ENDED' } };
    });
    dispatchSyncAction('FINISH_ROOM_MATCH', { pin });
    showToast(`Đã chốt bảng xếp hạng & kết thúc trận đấu phòng ${pin}!`);
  };

  // Teacher Action: Delete extra game room
  const handleDeleteRoom = (pin) => {
    const allPins = Object.keys(roomsDb);
    if (allPins.length <= 1) {
      showToast('Cần giữ lại ít nhất 1 phòng đấu mặc định!', 'info');
      return;
    }
    const target = roomsDb[pin];
    if (!window.confirm(`Xóa phòng "${target?.name || pin}" (PIN: ${pin})?`)) return;
    const fallbackPin = allPins.find(p => p !== pin) || '';
    setRoomsDb(prev => {
      const next = { ...prev };
      delete next[pin];
      return next;
    });
    if (currentRoomPin === pin && fallbackPin) setCurrentRoomPin(fallbackPin);
    if (joinedRoomPin === pin) {
      setJoinedRoomPin(null);
      setGameSubState('JOIN');
    }
    dispatchSyncAction('DELETE_ROOM', { pin });
    showToast(`Đã xóa phòng PIN ${pin}.`, 'info');
  };

  // Exam Mode State (restores active draft seamlessly on F5/reload)
  const [examState, setExamState] = useState(() => {
    const initTestId = initialNav.view === 'EXAM_MODE' ? initialNav.selectedTestId : null;
    const restored = initTestId ? loadExamDraft(currentUser?.username, initTestId, tests) : null;
    if (restored) return restored;
    const activeTest = initTestId ? tests.find(t => t.id === initTestId) : null;
    return buildInitialExamState(activeTest);
  });

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [playingAudioKey, setPlayingAudioKey] = useState(null);
  const [audioProgress, setAudioProgress] = useState({ currentTime: 0, duration: 0 });
  const [showSubmitConfirmModal, setShowSubmitConfirmModal] = useState(false);
  const [selectedPassageText, setSelectedPassageText] = useState('');
  const [selectionCoords, setSelectionCoords] = useState(null);
  const examAudioRef = useRef(null);
  const examAudioSessionIdRef = useRef(0);
  const listeningAudioPlayLockRef = useRef(false);
  const missingAudioCatalogCheckRef = useRef({});
  const speakingBlobsRef = useRef({});

  // Dark Mode State
  const [darkMode, setDarkMode] = useState(() => safeLocalGet('ielts_theme', '') === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    safeLocalSet('ielts_theme', darkMode ? 'dark' : 'light');
    if (gameRuntimeRef.current) {
      gameRuntimeRef.current.darkMode = darkMode;
    }
  }, [darkMode]);

  // Exam Builder State (restores draft across accidental reload)
  const [editingTest, setEditingTest] = useState(() => initialBuilderDraft?.editingTest || null);
  const [builderTab, setBuilderTab] = useState(() => initialBuilderDraft?.builderTab || 'general'); // 'general', 'listening', 'reading', 'writing'
  const [builderListeningIdx, setBuilderListeningIdx] = useState(() => initialBuilderDraft?.builderListeningIdx || 0);
  const [builderReadingIdx, setBuilderReadingIdx] = useState(() => initialBuilderDraft?.builderReadingIdx || 0);
  const [zoomedReadingImg, setZoomedReadingImg] = useState('');
  const [editingTargetUser, setEditingTargetUser] = useState(null);
  const [testForm, setTestForm] = useState(() => initialBuilderDraft?.testForm || createEmptyTestForm());

  // Teacher Grading Modal
  const [gradingAttempt, setGradingAttempt] = useState(null);
  const [gradingScores, setGradingScores] = useState({
    listeningRaw: 0,
    listeningBand: 0,
    readingRaw: 0,
    readingBand: 0,
    task1Band: 6.0,
    task2Band: 6.5,
    speakingFc: 6.0,
    speakingLr: 6.0,
    speakingGra: 6.0,
    speakingPr: 6.0,
    speakingBand: 6.0,
    feedback: ''
  });

  // AI Grading states (raw API key is NEVER stored in localStorage — server-side only)
  const [isGradingAI, setIsGradingAI] = useState(false);
  const [aiGradingStep, setAiGradingStep] = useState('');
  const [aiApiKey, setAiApiKey] = useState(() => {
    safeLocalRemove('ielts_ai_key');
    return '';
  });
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);

  // Auth Form State (Login-only, accounts created strictly by Teachers)
  const [rememberPassword, setRememberPassword] = useState(() => safeLocalGet(REMEMBER_PREF_KEY, 'true') !== 'false');
  const [rememberedLogins, setRememberedLogins] = useState(() => loadRememberedLogins());
  const [authForm, setAuthForm] = useState(() => {
    const shouldRemember = safeLocalGet(REMEMBER_PREF_KEY, 'true') !== 'false';
    const list = loadRememberedLogins();
    if (shouldRemember && list[0]) {
      return { username: list[0].username, password: list[0].password, fullName: '' };
    }
    return { username: '', password: '', fullName: '' };
  });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [pendingBuildUpdate, setPendingBuildUpdate] = useState('');
  const clientBuildIdRef = useRef(getClientBuildId());
  const lastVersionCheckAtRef = useRef(0);

  const reportServerBuildId = useCallback((incomingBuildId) => {
    const clean = String(incomingBuildId || '').trim();
    if (!clean) return;
    if (
      isBuildUpdateAvailable(clean, clientBuildIdRef.current, { isDev: Boolean(import.meta.env?.DEV) }) &&
      !hasAlreadyReloadedForBuild(clean)
    ) {
      setPendingBuildUpdate(prev => (prev === clean ? prev : clean));
    }
  }, []);

  useEffect(() => {
    if (import.meta.env?.DEV || !clientBuildIdRef.current) return undefined;

    const checkServerVersionNow = async (force = false) => {
      if (typeof document !== 'undefined' && document.hidden && !force) return;
      const now = Date.now();
      if (!force && now - lastVersionCheckAtRef.current < 20_000) return;
      lastVersionCheckAtRef.current = now;
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (data?.buildId) {
          reportServerBuildId(data.buildId);
        }
      } catch {}
    };

    const handleVisibility = () => {
      if (!document.hidden) checkServerVersionNow(false);
    };
    const handlePreloadError = () => {
      checkServerVersionNow(true);
    };

    const intervalId = setInterval(() => {
      checkServerVersionNow(false);
    }, 3 * 60 * 1000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('vite:preloadError', handlePreloadError);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('vite:preloadError', handlePreloadError);
    };
  }, [reportServerBuildId]);
  const [authLoadingStage, setAuthLoadingStage] = useState(''); // '' | 'authenticating' | 'syncing'
  const authSubmittingRef = useRef(false);

  useEffect(() => {
    safeLocalSet(REMEMBER_PREF_KEY, rememberPassword ? 'true' : 'false');
  }, [rememberPassword]);

  // Teacher Hub Sub-Tab ('tests', 'grading', 'game_room', 'accounts')
  const [teacherHubTab, setTeacherHubTab] = useState(() => (
    initialNav.teacherHubTab === 'students' ? 'accounts' : (initialNav.teacherHubTab || 'tests')
  ));
  const [expandedTeacherTestId, setExpandedTeacherTestId] = useState(() => initialNav.expandedTeacherTestId || null);
  const [gradingFilters, setGradingFilters] = useState({ testId: 'all', status: 'all', risk: 'all', search: '' });
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [addStudentMode, setAddStudentMode] = useState('single'); // 'single' | 'bulk'
  const [newStudentForm, setNewStudentForm] = useState({ username: '', name: '', password: '123', targetBand: 7.0, role: 'student' });
  const [bulkStudentsText, setBulkStudentsText] = useState('hocsinh_04 | Lê Minh Tuấn | 123 | 7.0\nhocsinh_05 | Phạm Thảo Vy | 123 | 7.5');
  const [editingStudentAccount, setEditingStudentAccount] = useState(null);
  const [studentPasswordDraft, setStudentPasswordDraft] = useState('');

  // Vocab Modal in Teacher View (server-backed; hydrated via /api/sync/state)
  const [showVocabModal, setShowVocabModal] = useState(false);
  const [customVocabInput, setCustomVocabInput] = useState(DEFAULT_VOCAB_TEXT);
  const [customVocabTopics, setCustomVocabTopics] = useState(() => []);
  const [hiddenPresetVocabKeys, setHiddenPresetVocabKeys] = useState(() => []);
  const [speakingForecast, setSpeakingForecast] = useState(() => createDefaultSpeakingForecastBank());
  const [dailyFolderLabels, setDailyFolderLabels] = useState({});
  const [dailyCustomFolders, setDailyCustomFolders] = useState([]);
  const [transientSpeakingTest, setTransientSpeakingTest] = useState(null);

  // ==========================================
  // GAME ARENA STATE & REFS
  // ==========================================
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const autoNextTimerRef = useRef(null);
  const wordTimerRef = useRef(null);
  const gameToastTimerRef = useRef(null);
  const homingLasersRef = useRef([]);
  const wordStartedAtRef = useRef(0);
  const timeRemainingFloatRef = useRef(GAME_ROUND_TIME_LIMITS[1]);

  const [gameRound, setGameRound] = useState(1);
  const [gameScore, setGameScore] = useState(0);
  const [gameLives, setGameLives] = useState(3);
  const [gameCombo, setGameCombo] = useState(0);
  const [gameWordIdx, setGameWordIdx] = useState(0);
  const [gameTypedProgress, setGameTypedProgress] = useState(0);
  const [gameRound4Input, setGameRound4Input] = useState('');
  const [gameSubState, setGameSubState] = useState(() => initialNav.gameSubState || 'JOIN'); // 'JOIN' | 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'TRANSITION' | 'GAMEOVER'
  const [gameOutcome, setGameOutcome] = useState(null); // 'VICTORY' | 'LOST' | null
  const [gameTimeLeft, setGameTimeLeft] = useState(GAME_ROUND_TIME_LIMITS[1]);
  const [gameTimeLimit, setGameTimeLimit] = useState(GAME_ROUND_TIME_LIMITS[1]);
  const [transitionCountdown, setTransitionCountdown] = useState(3);
  const [isSandboxRound, setIsSandboxRound] = useState(false);
  const [isPracticeGameSession, setIsPracticeGameSession] = useState(false);
  const [practiceTopicMeta, setPracticeTopicMeta] = useState({ topicId: 'core', topicLabel: 'IELTS Core Academic' });
  const [showMobileKeyboard, setShowMobileKeyboard] = useState(false);
  const [gameMuted, setGameMuted] = useState(false);
  const [gamePaused, setGamePaused] = useState(false);
  const [freezeCharges, setFreezeCharges] = useState(2);
  const [isFrozenBoost, setIsFrozenBoost] = useState(false);
  const freezeUntilRef = useRef(0);
  const bonusTimeSecRef = useRef(0);
  const pausedStartedAtRef = useRef(0);
  const justJoinedLobbyAtRef = useRef(0);
  const particlesRef = useRef([]);
  const missedWordsMatchRef = useRef([]);
  const [gameToast, setGameToast] = useState({ text: '', isSuccess: true, visible: false });
  const [gameReviewLog, setGameReviewLog] = useState([]);
  const gameReviewLogRef = useRef([]);
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [gameQueues, setGameQueues] = useState({ 1: [], 2: [], 3: [], 4: [] });

  const lastLaunchedAtRef = useRef(null);
  const lobbyCountdownTimerRef = useRef(null);
  const initGameCampaignRef = useRef(null);
  const findRoomEntryCaseInsensitive = (bucket, uname) => {
    if (!bucket || typeof bucket !== 'object' || !uname) return null;
    if (Object.prototype.hasOwnProperty.call(bucket, uname)) return bucket[uname];
    const targetLower = String(uname).trim().toLowerCase();
    if (!targetLower) return null;
    const matchedKey = Object.keys(bucket).find(k => String(k || '').trim().toLowerCase() === targetLower);
    return matchedKey ? bucket[matchedKey] : null;
  };
  const syncChannelRef = useRef(null);
  const skipNextRoomBroadcastRef = useRef(false);
  const skipNextTestsBroadcastRef = useRef(false);
  const skipNextAttemptsBroadcastRef = useRef(false);
  const skipNextUsersBroadcastRef = useRef(false);
  const skipNextVocabTopicsBroadcastRef = useRef(false);
  const lastSyncVersionRef = useRef(-1);
  const lastCatalogVersionRef = useRef(-1);
  const lastLiveVersionRef = useRef(-1);
  const lastGameVersionRef = useRef(-1);
  const lastBootIdRef = useRef('');
  const lastSyncEtagRef = useRef('');
  const lastCatalogEtagRef = useRef('');
  const lastLiveEtagRef = useRef('');
  const lastGameEtagRef = useRef('');
  const lastGamePinEtagsRef = useRef({});
  const lastSyncDateKeyRef = useRef('');
  const joinedRoomPinRef = useRef(joinedRoomPin);
  joinedRoomPinRef.current = joinedRoomPin;
  const currentRoomPinRef = useRef(currentRoomPin);
  currentRoomPinRef.current = currentRoomPin;
  const selectedPassageRangeRef = useRef(null);
  const sseOpenRef = useRef(false);
  const lastSyncRejectionStatusRef = useRef(0);
  const lastSyncRejectionCodeRef = useRef('');
  const chatScrollRef = useRef(null);
  const roomsDbRef = useRef(roomsDb);
  const lastAutoClearKeyRef = useRef('');
  useEffect(() => {
    roomsDbRef.current = roomsDb;
  }, [roomsDb]);

  const resetSyncVersionRefs = () => {
    lastSyncVersionRef.current = -1;
    lastCatalogVersionRef.current = -1;
    lastLiveVersionRef.current = -1;
    lastGameVersionRef.current = -1;
    lastSyncEtagRef.current = '';
    lastCatalogEtagRef.current = '';
    lastLiveEtagRef.current = '';
    lastGameEtagRef.current = '';
    lastGamePinEtagsRef.current = {};
  };

  const serverSyncConnectedRef = useRef(false);
  const bootSessionCheckedRef = useRef(false);
  const authEpochRef = useRef(0);
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const viewRef = useRef(view);
  viewRef.current = view;

  const gameRuntimeRef = useRef({
    round: 1,
    score: 0,
    lives: 3,
    combo: 0,
    wordIdx: 0,
    typedProgress: 0,
    subState: 'JOIN',
    activeQuestion: null,
    queues: { 1: [], 2: [], 3: [], 4: [] },
    isSandbox: false,
    isPractice: false,
    practiceMeta: null,
    paused: false,
    darkMode: safeLocalGet('ielts_theme', '') === 'dark',
    crewColorId: 'cyan',
    animalId: 'cat',
    accessoryId: 'crown',
    timeLimit: GAME_ROUND_TIME_LIMITS[1],
    questionResolved: false
  });

  // Cross-tab BroadcastChannel sync ONLY for heavy server-backed datasets (NEVER persisted to 5 MB localStorage)
  useEffect(() => {
    if (skipNextTestsBroadcastRef.current) {
      skipNextTestsBroadcastRef.current = false;
      return;
    }
    try {
      syncChannelRef.current?.postMessage({ key: 'ielts_tests', payload: tests });
    } catch (_e) {}
  }, [tests]);

  useEffect(() => {
    if (skipNextAttemptsBroadcastRef.current) {
      skipNextAttemptsBroadcastRef.current = false;
      return;
    }
    try {
      syncChannelRef.current?.postMessage({ key: 'ielts_attempts', payload: attempts });
    } catch (_e) {}
  }, [attempts]);

  useEffect(() => {
    if (skipNextUsersBroadcastRef.current) {
      skipNextUsersBroadcastRef.current = false;
      return;
    }
    try {
      syncChannelRef.current?.postMessage({ key: 'ielts_users_db_v2', payload: usersDb });
    } catch (_e) {}
  }, [usersDb]);

  useEffect(() => {
    if (skipNextRoomBroadcastRef.current) {
      skipNextRoomBroadcastRef.current = false;
      return;
    }
    try {
      syncChannelRef.current?.postMessage({ key: 'ielts_rooms_db_v2', payload: roomsDb });
    } catch (_e) {}
  }, [roomsDb]);

  useEffect(() => {
    if (skipNextVocabTopicsBroadcastRef.current) {
      skipNextVocabTopicsBroadcastRef.current = false;
      return;
    }
    try {
      syncChannelRef.current?.postMessage({ key: 'ielts_custom_vocab_topics_v1', payload: customVocabTopics });
    } catch (_e) {}
  }, [customVocabTopics]);

  // Persist ONLY compact session metadata for currentUser (base64 avatars/covers & heavy arrays stay in RAM/server)
  useEffect(() => {
    if (currentUser) {
      const slimUser = stripHeavyUserFieldsForStorage(currentUser);
      if (slimUser) {
        safeLocalSetJson('ielts_current_user', slimUser, { maxBytes: 16 * 1024 });
      }
    } else {
      safeLocalRemove('ielts_current_user');
    }
  }, [currentUser]);

  // Smooth scroll to top when switching main views (respects prefers-reduced-motion; untouched on GameArena/ExamMode)
  useEffect(() => {
    if (typeof window === 'undefined' || view === 'GAME_ARENA' || view === 'EXAM_MODE') return;
    if (window.scrollY <= 8) return;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  }, [view, selectedProfileStudent]);

  // Reset client-side game room state cleanly on logout, auth reset, or session expiry
  const resetActiveGameSession = (usernameToRemove = '') => {
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    clearInterval(lobbyCountdownTimerRef.current);
    clearTimeout(gameToastTimerRef.current);
    setLobbyCountdown(null);
    setJoinedRoomPin(null);
    setGameSubState('JOIN');
    setIsPracticeGameSession(false);
    setRoomJoinForm({ pin: '', pass: '' });
    setRoomJoinError('');
    gameRuntimeRef.current = {
      ...gameRuntimeRef.current,
      subState: 'JOIN',
      isPractice: false,
      paused: false,
      activeQuestion: null,
      timeLimit: 18
    };
    const cleanUname = String(usernameToRemove || '').trim();
    if (cleanUname) {
      skipNextRoomBroadcastRef.current = true;
      setRoomsDb(prev => {
        let touched = false;
        const nextRooms = { ...prev };
        Object.entries(nextRooms).forEach(([pin, r]) => {
          if (!r || typeof r !== 'object') return;
          const nextLobby = r.lobbyPlayers && typeof r.lobbyPlayers === 'object' ? { ...r.lobbyPlayers } : {};
          const nextLive = r.liveMatch && typeof r.liveMatch === 'object' ? { ...r.liveMatch } : {};
          let roomTouched = false;
          if (Object.prototype.hasOwnProperty.call(nextLobby, cleanUname)) {
            delete nextLobby[cleanUname];
            roomTouched = true;
          }
          if (r.status === 'LOBBY' && Object.prototype.hasOwnProperty.call(nextLive, cleanUname)) {
            delete nextLive[cleanUname];
            roomTouched = true;
          }
          if (roomTouched) {
            nextRooms[pin] = { ...r, lobbyPlayers: nextLobby, liveMatch: nextLive };
            touched = true;
          }
        });
        return touched ? nextRooms : prev;
      });
    }
  };
  const resetActiveGameSessionRef = useRef(resetActiveGameSession);
  resetActiveGameSessionRef.current = resetActiveGameSession;

  // Shared Cross-Browser Sync Dispatch Helpers (/api/sync via Vite Middleware + BroadcastChannel fallback)
  const applyRemoteSnapshotData = useRef(null);
  applyRemoteSnapshotData.current = (snap) => {
    if (!snap || typeof snap !== 'object') return;
    if (typeof snap.serverTime === 'number' && Number.isFinite(snap.serverTime)) {
      const offset = snap.serverTime - Date.now();
      serverClockOffsetMsRef.current = offset;
      setServerClockOffsetMs(prev => (Math.abs(prev - offset) > 5000 ? offset : prev));
    }
    if (snap.authenticated === false) {
      lastSyncVersionRef.current = -1;
      lastCatalogVersionRef.current = -1;
      lastLiveVersionRef.current = -1;
      lastGameVersionRef.current = -1;
      lastSyncEtagRef.current = '';
      lastCatalogEtagRef.current = '';
      lastLiveEtagRef.current = '';
      lastGameEtagRef.current = '';
      lastGamePinEtagsRef.current = {};
      if (snap.bootId) {
        lastBootIdRef.current = snap.bootId;
      }
      if (snap.buildId) {
        reportServerBuildId(snap.buildId);
      }
      if (typeof snap.aiConfigured === 'boolean') {
        setAiConfigured(snap.aiConfigured);
      }
      if (snap.aiConfigSummary && typeof snap.aiConfigSummary === 'object') {
        setAiConfigSummary({
          configured: Boolean(snap.aiConfigSummary.configured),
          provider: snap.aiConfigSummary.provider || null,
          maskedKey: String(snap.aiConfigSummary.maskedKey || '')
        });
      }
      if (typeof snap.mailConfigured === 'boolean') {
        setMailConfigured(snap.mailConfigured);
      }
      setEssayTownStudentAccess(false);
      if (bootSessionCheckedRef.current && currentUserRef.current) {
        const expiredUsername = currentUserRef.current?.username || '';
        // Preserve in-progress exam answers before transitioning to AUTH
        const activeSnap = examDraftSnapshotRef.current;
        if (viewRef.current === 'EXAM_MODE' && activeSnap?.testId && activeSnap?.examState) {
          saveExamDraft(activeSnap.username || expiredUsername, activeSnap.testId, activeSnap.examState);
        }
        authEpochRef.current += 1;
        clearNavSession();
        currentUserRef.current = null;
        setCurrentUser(null);
        seenNotifIdsRef.current = null;
        setNotifications([]);
        setSentNotifications([]);
        setAdminPaymentHistory([]);
        setMyPaymentTransactions([]);
        setClassesDb({});
        setCustomTitles([]);
        setSpeakingUnlockTokens({});
        setAdminTitleModalState({ isOpen: false, targetUsername: null });
        setFocusedTestId(null);
        resetActiveGameSession(expiredUsername);
        setView('AUTH');
        showToast('Phiên đăng nhập đã hết hạn hoặc mật khẩu vừa được thay đổi. Vui lòng đăng nhập lại.', 'info');
      }
      return;
    }
    if (snap.bootId) {
      if (lastBootIdRef.current && snap.bootId !== lastBootIdRef.current) {
        lastSyncVersionRef.current = -1;
        lastCatalogVersionRef.current = -1;
        lastLiveVersionRef.current = -1;
        lastGameVersionRef.current = -1;
        lastSyncEtagRef.current = '';
        lastCatalogEtagRef.current = '';
        lastLiveEtagRef.current = '';
        lastGameEtagRef.current = '';
        lastGamePinEtagsRef.current = {};
      }
      lastBootIdRef.current = snap.bootId;
    }
    if (snap.buildId) {
      reportServerBuildId(snap.buildId);
    }
    if (typeof snap.dateKey === 'string' && snap.dateKey) {
      lastSyncDateKeyRef.current = snap.dateKey;
    }
    const snapScope = snap.scope || 'full';
    // Monotonic version guards across ALL scopes so delayed Wi-Fi responses never rewind roomsDb/liveMatch
    if (snapScope === 'game' && typeof snap.gameVersion === 'number' && snap.gameVersion < lastGameVersionRef.current) {
      return;
    }
    if (snapScope === 'game_room' && typeof snap.gameVersion === 'number' && snap.gameVersion < lastGameVersionRef.current) {
      return;
    }
    if (snapScope === 'live' && typeof snap.liveVersion === 'number' && snap.liveVersion < lastLiveVersionRef.current) {
      return;
    }
    if (snapScope === 'catalog' && typeof snap.catalogVersion === 'number' && snap.catalogVersion < lastCatalogVersionRef.current) {
      return;
    }
    if (typeof snap.version === 'number') {
      if (snapScope === 'full' && snap.version < lastSyncVersionRef.current) return;
      if (snap.version > lastSyncVersionRef.current) {
        lastSyncEtagRef.current = '';
        lastSyncVersionRef.current = snap.version;
      }
    }
    if ((snapScope === 'full' || snapScope === 'catalog') && typeof snap.catalogVersion === 'number') {
      if (snap.catalogVersion > lastCatalogVersionRef.current) {
        lastCatalogEtagRef.current = '';
        lastCatalogVersionRef.current = snap.catalogVersion;
      }
    }
    if ((snapScope === 'full' || snapScope === 'live') && typeof snap.liveVersion === 'number') {
      if (snap.liveVersion > lastLiveVersionRef.current) {
        lastLiveEtagRef.current = '';
        lastLiveVersionRef.current = snap.liveVersion;
      }
    }
    if ((snapScope === 'full' || snapScope === 'live' || snapScope === 'game' || snapScope === 'game_room') && typeof snap.gameVersion === 'number') {
      if (snap.gameVersion > lastGameVersionRef.current) {
        lastGameEtagRef.current = '';
        lastGameVersionRef.current = snap.gameVersion;
      }
    }
    // If a lightweight live/game response tells us catalogVersion moved ahead of our cached catalog,
    // lazily pull ONLY the catalog scope in the background (never blocks UI).
    if (
      (snapScope === 'live' || snapScope === 'game' || snapScope === 'game_room') &&
      typeof snap.catalogVersion === 'number' &&
      lastCatalogVersionRef.current >= 0 &&
      snap.catalogVersion > lastCatalogVersionRef.current
    ) {
      setTimeout(() => {
        pullServerSyncState(false, 'catalog');
      }, 250 + Math.floor(Math.random() * 450));
    }
    if (typeof snap.aiConfigured === 'boolean') {
      setAiConfigured(snap.aiConfigured);
    }
    if (snap.aiConfigSummary && typeof snap.aiConfigSummary === 'object') {
      setAiConfigSummary({
        configured: Boolean(snap.aiConfigSummary.configured),
        provider: snap.aiConfigSummary.provider || null,
        maskedKey: String(snap.aiConfigSummary.maskedKey || '')
      });
    }
    if (typeof snap.mailConfigured === 'boolean') {
      setMailConfigured(snap.mailConfigured);
    }
    if (snap.rooms && typeof snap.rooms === 'object' && (Object.keys(snap.rooms).length > 0 || snap.seeded)) {
      const normalized = {};
      Object.entries(snap.rooms).forEach(([k, v]) => {
        normalized[k] = normalizeRoomObject(v, k);
      });
      roomsDbRef.current = normalized;
      skipNextRoomBroadcastRef.current = true;
      setRoomsDb(prev => (JSON.stringify(prev) === JSON.stringify(normalized) ? prev : normalized));
    } else if (snap.patchedRooms && typeof snap.patchedRooms === 'object' && Object.keys(snap.patchedRooms).length > 0) {
      const merged = { ...(roomsDbRef.current || {}) };
      Object.entries(snap.patchedRooms).forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          merged[k] = normalizeRoomObject(v, k);
        }
      });
      roomsDbRef.current = merged;
      skipNextRoomBroadcastRef.current = true;
      setRoomsDb(prev => {
        const next = { ...(prev || {}) };
        let changedAny = false;
        Object.entries(snap.patchedRooms).forEach(([k, v]) => {
          if (!v || typeof v !== 'object') return;
          const normRoom = normalizeRoomObject(v, k);
          if (JSON.stringify(next[k]) !== JSON.stringify(normRoom)) {
            next[k] = normRoom;
            changedAny = true;
          }
        });
        return changedAny ? next : prev;
      });
    }
    if (Array.isArray(snap.tests) && (snap.tests.length > 0 || snap.seeded)) {
      const cleanTests = snap.tests.filter(t => t && typeof t === 'object');
      skipNextTestsBroadcastRef.current = true;
      setTests(prev => (JSON.stringify(prev) === JSON.stringify(cleanTests) ? prev : cleanTests));
    } else if (Array.isArray(snap.patchedTests) && snap.patchedTests.length > 0) {
      skipNextTestsBroadcastRef.current = true;
      setTests(prev => {
        const byId = new Map(snap.patchedTests.filter(t => t?.id).map(t => [t.id, t]));
        if (byId.size === 0) return prev;
        return prev.map(t => (t?.id && byId.has(t.id) ? byId.get(t.id) : t));
      });
    }
    if (Array.isArray(snap.attempts) && (snap.attempts.length > 0 || snap.seeded)) {
      const cleanAttempts = snap.attempts.filter(a => a && typeof a === 'object');
      skipNextAttemptsBroadcastRef.current = true;
      setAttempts(prev => (JSON.stringify(prev) === JSON.stringify(cleanAttempts) ? prev : cleanAttempts));
    }
    if (snap.teacherNotes && typeof snap.teacherNotes === 'object' && (Object.keys(snap.teacherNotes).length > 0 || snap.seeded)) {
      setTeacherNotes(prev => (JSON.stringify(prev) === JSON.stringify(snap.teacherNotes) ? prev : snap.teacherNotes));
    }
    if (snap.users && typeof snap.users === 'object' && (Object.keys(snap.users).length > 0 || snap.seeded)) {
      const deletedSet = new Set(Array.isArray(snap.deletedUserIds) ? snap.deletedUserIds : []);
      skipNextUsersBroadcastRef.current = true;
      setUsersDb(prev => {
        const cleanUsers = {};
        Object.entries(snap.users).forEach(([uname, u]) => {
          if (!deletedSet.has(uname) && u) {
            cleanUsers[uname] = normalizeBrandTeacherUser(u);
          }
        });
        return JSON.stringify(prev) === JSON.stringify(cleanUsers) ? prev : cleanUsers;
      });
      setCurrentUser(prev => {
        if (!prev || !snap.users[prev.username]) return prev;
        const remote = normalizeBrandTeacherUser(snap.users[prev.username]);
        const hasMergedAck = Array.isArray(prev.acknowledgedTitleIds) || Array.isArray(remote.acknowledgedTitleIds);
        const mergedAckIds = hasMergedAck
          ? Array.from(new Set([...(prev.acknowledgedTitleIds || []), ...(remote.acknowledgedTitleIds || [])]))
          : undefined;
        const nextUser = {
          ...prev,
          ...remote,
          ...(hasMergedAck ? { acknowledgedTitleIds: mergedAckIds } : {})
        };
        if (JSON.stringify(prev) === JSON.stringify(nextUser)) return prev;
        currentUserRef.current = nextUser;
        return nextUser;
      });
    }
    if (Array.isArray(snap.customVocabTopics)) {
      const validTopics = snap.customVocabTopics.filter(t => t?.id && t?.label && typeof t?.text === 'string');
      skipNextVocabTopicsBroadcastRef.current = true;
      setCustomVocabTopics(prev => (JSON.stringify(prev) === JSON.stringify(validTopics) ? prev : validTopics));
    }
    if (Array.isArray(snap.hiddenPresetVocabKeys)) {
      const validHidden = Array.from(new Set(snap.hiddenPresetVocabKeys.map(k => String(k || '').trim()).filter(Boolean)));
      setHiddenPresetVocabKeys(prev => (JSON.stringify(prev) === JSON.stringify(validHidden) ? prev : validHidden));
    }
    if (snap.dailyFolderLabels && typeof snap.dailyFolderLabels === 'object' && !Array.isArray(snap.dailyFolderLabels)) {
      setDailyFolderLabels(prev => (JSON.stringify(prev) === JSON.stringify(snap.dailyFolderLabels) ? prev : snap.dailyFolderLabels));
    }
    if (Array.isArray(snap.dailyCustomFolders)) {
      setDailyCustomFolders(prev => (JSON.stringify(prev) === JSON.stringify(snap.dailyCustomFolders) ? prev : snap.dailyCustomFolders));
    }
    if (snap.speakingForecast && typeof snap.speakingForecast === 'object') {
      const normBank = normalizeSpeakingForecastBank(snap.speakingForecast);
      setSpeakingForecast(prev => (JSON.stringify(prev) === JSON.stringify(normBank) ? prev : normBank));
    }
    if ('supportAdminProfile' in snap) {
      setSupportAdminProfile(prev => (JSON.stringify(prev) === JSON.stringify(snap.supportAdminProfile) ? prev : snap.supportAdminProfile));
    }
    if (Array.isArray(snap.adminFeedbacks)) {
      setAdminFeedbacks(prev => (JSON.stringify(prev) === JSON.stringify(snap.adminFeedbacks) ? prev : snap.adminFeedbacks));
    }
    if (Array.isArray(snap.deletedTests)) {
      setDeletedTests(prev => (JSON.stringify(prev) === JSON.stringify(snap.deletedTests) ? prev : snap.deletedTests));
    }
    if (Array.isArray(snap.adminAuditLogs)) {
      setAdminAuditLogs(prev => (JSON.stringify(prev) === JSON.stringify(snap.adminAuditLogs) ? prev : snap.adminAuditLogs));
    }
    if (Array.isArray(snap.vouchers)) {
      setVouchers(prev => (JSON.stringify(prev) === JSON.stringify(snap.vouchers) ? prev : snap.vouchers));
    }
    if (Array.isArray(snap.adminPaymentHistory)) {
      setAdminPaymentHistory(prev => (JSON.stringify(prev) === JSON.stringify(snap.adminPaymentHistory) ? prev : snap.adminPaymentHistory));
    }
    if (Array.isArray(snap.myPaymentTransactions)) {
      setMyPaymentTransactions(prev => (JSON.stringify(prev) === JSON.stringify(snap.myPaymentTransactions) ? prev : snap.myPaymentTransactions));
    }
    if (Array.isArray(snap.sentNotifications)) {
      setSentNotifications(prev => (JSON.stringify(prev) === JSON.stringify(snap.sentNotifications) ? prev : snap.sentNotifications));
    }
    if (snap.classes && typeof snap.classes === 'object') {
      setClassesDb(prev => (JSON.stringify(prev) === JSON.stringify(snap.classes) ? prev : snap.classes));
    }
    if (Array.isArray(snap.customTitles)) {
      setCustomTitles(prev => (JSON.stringify(prev) === JSON.stringify(snap.customTitles) ? prev : snap.customTitles));
    }
    if (Array.isArray(snap.gamePracticeLeaderboard)) {
      setGamePracticeLeaderboard(prev => (JSON.stringify(prev) === JSON.stringify(snap.gamePracticeLeaderboard) ? prev : snap.gamePracticeLeaderboard));
    }
    if (Array.isArray(snap.knightPvpLeaderboard)) {
      setKnightPvpLeaderboard(prev => (JSON.stringify(prev) === JSON.stringify(snap.knightPvpLeaderboard) ? prev : snap.knightPvpLeaderboard));
    }
    if (snap.knightPvpRealtime !== undefined) {
      setKnightPvpRealtime(prev => (JSON.stringify(prev) === JSON.stringify(snap.knightPvpRealtime) ? prev : snap.knightPvpRealtime));
    }
    if (snap.dailyRankTitles !== undefined) {
      setDailyRankTitles(prev => (JSON.stringify(prev) === JSON.stringify(snap.dailyRankTitles) ? prev : snap.dailyRankTitles));
    }
    if (snap.paymentConfig && typeof snap.paymentConfig === 'object') {
      setPaymentConfig(prev => (JSON.stringify(prev) === JSON.stringify(snap.paymentConfig) ? prev : snap.paymentConfig));
    }
    if (snap.knightGachaConfig && typeof snap.knightGachaConfig === 'object') {
      setKnightGachaConfig(prev => (JSON.stringify(prev) === JSON.stringify(snap.knightGachaConfig) ? prev : snap.knightGachaConfig));
    }
    if (typeof snap.essayTownStudentAccess === 'boolean') {
      setEssayTownStudentAccess(snap.essayTownStudentAccess);
    }
    if (Array.isArray(snap.notifications)) {
      const nextNotifs = snap.notifications;
      const viewerRole = currentUserRef.current?.role;
      const isViewerSuperAdmin = Boolean(currentUserRef.current?.isSuperAdmin);
      const isNonAdminTeacher = viewerRole === 'teacher' && !isViewerSuperAdmin;
      if (seenNotifIdsRef.current !== null && currentUserRef.current?.username) {
        const freshlyArrived = nextNotifs.find(
          n =>
            n &&
            !n.isRead &&
            !seenNotifIdsRef.current.has(n.id) &&
            n.createdBy !== currentUserRef.current?.username &&
            (!isNonAdminTeacher || n.type === 'feedback')
        );
        if (freshlyArrived) {
          const isStudentGameRoomInvite =
            viewerRole !== 'teacher' &&
            freshlyArrived.type === 'game' &&
            Boolean(freshlyArrived.roomPin);
          if (isStudentGameRoomInvite) {
            setPendingRoomInvitePopup({
              pin: freshlyArrived.roomPin,
              roomName: freshlyArrived.roomName || `Phòng #${freshlyArrived.roomPin}`,
              hostName: freshlyArrived.createdByName || 'Giáo viên',
              inviteToken: freshlyArrived.inviteToken || '',
              notificationId: freshlyArrived.id || '',
              directAdded: Boolean(freshlyArrived.directAdded),
              invitedAt: freshlyArrived.timestamp || Date.now()
            });
          } else {
            showToast(
              freshlyArrived.type === 'payment'
                ? `${freshlyArrived.title}`
                : freshlyArrived.type === 'feedback'
                ? `${freshlyArrived.title}: ${freshlyArrived.message}`
                : `🔔 ${freshlyArrived.title}: ${freshlyArrived.message}`,
              freshlyArrived.type === 'payment' ? 'success' : 'info'
            );
          }
        }
      }
      seenNotifIdsRef.current = new Set(nextNotifs.map(n => n?.id).filter(Boolean));
      setNotifications(prev => (JSON.stringify(prev) === JSON.stringify(nextNotifs) ? prev : nextNotifs));
    }
  };

  const markServerSyncSuccess = () => {
    consecutiveSyncFailuresRef.current = 0;
    serverSyncConnectedRef.current = true;
    setServerSyncConnected(true);
    if (serverOutageActiveRef.current) {
      serverOutageActiveRef.current = false;
      setServerOutageActive(false);
      setServerOutageMeta({ mode: 'disconnected', statusCode: 0 });
      setServerOutageDismissed(false);
      showToast('Đã kết nối lại máy chủ thành công!', 'success');
    }
  };

  const markServerSyncFailure = (immediate = false, opts = {}) => {
    serverSyncConnectedRef.current = false;
    setServerSyncConnected(false);
    consecutiveSyncFailuresRef.current += 1;
    const statusCode = Number(opts?.statusCode) || 0;
    const mode = opts?.mode || (statusCode === 503 ? 'maintenance' : statusCode >= 500 ? 'server_error' : 'disconnected');
    setServerOutageMeta({ mode, statusCode });
    if (immediate || consecutiveSyncFailuresRef.current >= 2) {
      serverOutageActiveRef.current = true;
      setServerOutageActive(true);
    }
  };

  const verifyServerHealthNow = async (manualTrigger = false) => {
    if (maintenancePreviewMode && manualTrigger) {
      setMaintenancePreviewMode('');
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete('maintenance');
        window.history.replaceState({}, '', u.pathname + u.search + u.hash);
      } catch {}
    }
    if (manualTrigger) setServerOutageChecking(true);
    try {
      const res = await fetch('/health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.ok) {
          markServerSyncSuccess();
          await pullServerSyncState(false, 'live');
          return true;
        }
      }
      markServerSyncFailure(true, {
        statusCode: res.status || 503,
        mode: res.status === 503 ? 'maintenance' : 'server_error'
      });
      return false;
    } catch {
      markServerSyncFailure(true, { statusCode: 0, mode: 'disconnected' });
      return false;
    } finally {
      if (manualTrigger) setServerOutageChecking(false);
    }
  };

  const pullServerSyncState = async (forceApply = false, requestedScope = null, extraOpts = null) => {
    if (!forceApply && typeof document !== 'undefined' && document.hidden) {
      return null;
    }
    const epochAtStart = authEpochRef.current;
    // Default to lightweight 'live' once the catalog has already been hydrated at least once
    const effectiveScope =
      requestedScope ||
      (lastCatalogVersionRef.current > 0 ? 'live' : 'full');
    const requestedPin =
      effectiveScope === 'game' ? String(extraOpts?.pin || '').trim() : '';

    const getScopeEtagRef = () => {
      if (effectiveScope === 'catalog') return lastCatalogEtagRef;
      if (effectiveScope === 'live') return lastLiveEtagRef;
      if (effectiveScope === 'game') return lastGameEtagRef;
      return lastSyncEtagRef;
    };
    const getScopeVersionRef = () => {
      if (effectiveScope === 'catalog') return lastCatalogVersionRef;
      if (effectiveScope === 'live') return lastLiveVersionRef;
      if (effectiveScope === 'game') return lastGameVersionRef;
      return lastSyncVersionRef;
    };

    const etagRef = getScopeEtagRef();
    const verRef = getScopeVersionRef();
    const currentEtagVal = requestedPin
      ? lastGamePinEtagsRef.current[requestedPin] || ''
      : etagRef.current;

    try {
      const headers = {};
      const qs = new URLSearchParams();
      if (effectiveScope !== 'full') {
        qs.set('scope', effectiveScope);
      }
      if (requestedPin) {
        qs.set('pin', requestedPin);
      }
      if (!forceApply) {
        if (currentEtagVal) {
          headers['If-None-Match'] = currentEtagVal;
        }
        // Keep /api/sync/state?scope=catalog URL canonical so browser HTTP cache (cache: 'no-cache')
        // revalidates with ETag -> 304 across full page reloads (0 bytes on F5!).
        if (effectiveScope !== 'catalog' && !requestedPin) {
          const activeUname = currentUserRef.current?.username || '';
          if (activeUname && verRef.current >= 0 && lastBootIdRef.current && lastSyncDateKeyRef.current) {
            qs.set('v', String(verRef.current));
            qs.set('sinceVersion', String(verRef.current));
            qs.set('bootId', lastBootIdRef.current);
            qs.set('dateKey', lastSyncDateKeyRef.current);
            qs.set('user', activeUname);
          }
        }
      }
      const queryStr = qs.toString();
      const url = queryStr ? `/api/sync/state?${queryStr}` : '/api/sync/state';
      const fetchCacheMode = effectiveScope === 'catalog' && !forceApply ? 'no-cache' : 'no-store';
      const res = await fetch(url, { cache: fetchCacheMode, headers });
      if (res.status === 304) {
        if (epochAtStart !== authEpochRef.current) return null;
        const freshEtag = res.headers.get('etag');
        if (freshEtag) {
          if (requestedPin) lastGamePinEtagsRef.current[requestedPin] = freshEtag;
          else etagRef.current = freshEtag;
        }
        markServerSyncSuccess();
        return null;
      }
      if (!res.ok) {
        if (res.status >= 500) {
          markServerSyncFailure(res.status === 503, {
            statusCode: res.status,
            mode: res.status === 503 ? 'maintenance' : 'server_error'
          });
        }
        return null;
      }
      const responseEtag = res.headers.get('etag') || '';
      const snap = await res.json();
      if (epochAtStart !== authEpochRef.current) return null;
      markServerSyncSuccess();
      if (snap?.authenticated === false && !currentUserRef.current && !forceApply) {
        if (responseEtag) {
          if (requestedPin) lastGamePinEtagsRef.current[requestedPin] = responseEtag;
          else etagRef.current = responseEtag;
        }
        if (snap.bootId) lastBootIdRef.current = snap.bootId;
        if (typeof snap.aiConfigured === 'boolean') {
          setAiConfigured(snap.aiConfigured);
        }
        return snap;
      }
      const isNewBoot = Boolean(snap?.bootId && lastBootIdRef.current && snap.bootId !== lastBootIdRef.current);
      const incomingScopeVer =
        effectiveScope === 'catalog'
          ? snap?.catalogVersion
          : effectiveScope === 'game'
          ? snap?.gameVersion
          : effectiveScope === 'live'
          ? snap?.liveVersion
          : snap?.version;
      const isNewerScopeVer = typeof incomingScopeVer === 'number' && incomingScopeVer > verRef.current;
      if (forceApply || isNewBoot || isNewerScopeVer || requestedPin || snap?.authenticated === false) {
        applyRemoteSnapshotData.current?.(snap);
      }
      if (responseEtag) {
        if (requestedPin) lastGamePinEtagsRef.current[requestedPin] = responseEtag;
        else etagRef.current = responseEtag;
      }
      return snap;
    } catch (_err) {
      markServerSyncFailure(false, { statusCode: 0, mode: 'disconnected' });
      return null;
    }
  };

  const dispatchSyncAction = async (type, payload) => {
    lastSyncRejectionStatusRef.current = 0;
    lastSyncRejectionCodeRef.current = '';
    try {
      const res = await fetch('/api/sync/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sync-Room-Delta': '1'
        },
        body: JSON.stringify({ type, payload })
      });
      if (res.status >= 500) {
        lastSyncRejectionStatusRef.current = res.status;
        markServerSyncFailure(res.status === 503, {
          statusCode: res.status,
          mode: res.status === 503 ? 'maintenance' : 'server_error'
        });
        return null;
      }
      markServerSyncSuccess();
      if (!res.ok) {
        lastSyncRejectionStatusRef.current = res.status;
        const errData = await res.json().catch(() => ({}));
        lastSyncRejectionCodeRef.current = String(errData?.code || '');
        const errMsg = errData?.error || `Thao tác bị từ chối (${res.status}).`;
        if (res.status === 401) {
          const expiredUsername = currentUserRef.current?.username || '';
          const activeSnap = examDraftSnapshotRef.current;
          if (viewRef.current === 'EXAM_MODE' && activeSnap?.testId && activeSnap?.examState) {
            saveExamDraft(activeSnap.username || expiredUsername, activeSnap.testId, activeSnap.examState);
          }
          const isAttemptSubmit = type === 'UPSERT_ATTEMPT' && Boolean(payload?.attempt?.id && payload?.attempt?.testId);
          if (isAttemptSubmit && expiredUsername) {
            savePendingExamSubmit(expiredUsername, payload.attempt);
          }
          authEpochRef.current += 1;
          resetSyncVersionRefs();
          clearNavSession();
          currentUserRef.current = null;
          setCurrentUser(null);
          resetActiveGameSession(expiredUsername);
          setView('AUTH');
          showToast(
            isAttemptSubmit
              ? 'Phiên đăng nhập vừa hết hạn — bài làm của bạn đã được lưu an toàn. Vui lòng đăng nhập lại để hệ thống tự động nộp bài ngay!'
              : errMsg,
            'error'
          );
          return null;
        }
        showToast(errMsg, 'error');
        return null;
      }
      const data = await res.json();
      if (data?.snapshot) {
        applyRemoteSnapshotData.current?.(data.snapshot);
      }
      return data?.snapshot || null;
    } catch (_err) {
      lastSyncRejectionStatusRef.current = 0;
      lastSyncRejectionCodeRef.current = '';
      markServerSyncFailure(false);
      return null;
    }
  };

  // Listen for live multi-browser (SSE + Polling) & multi-tab (BroadcastChannel + storage) updates
  useEffect(() => {
    const applyRemoteUpdate = (key, payload) => {
      if (!payload) return;
      if (key === 'ielts_rooms_db_v2' && typeof payload === 'object') {
        const normalized = {};
        Object.entries(payload).forEach(([k, v]) => {
          normalized[k] = normalizeRoomObject(v, k);
        });
        skipNextRoomBroadcastRef.current = true;
        setRoomsDb(prev => (JSON.stringify(prev) === JSON.stringify(normalized) ? prev : normalized));
      } else if (key === 'ielts_tests' && Array.isArray(payload)) {
        skipNextTestsBroadcastRef.current = true;
        setTests(prev => (JSON.stringify(prev) === JSON.stringify(payload) ? prev : payload));
      } else if (key === 'ielts_attempts' && Array.isArray(payload)) {
        skipNextAttemptsBroadcastRef.current = true;
        setAttempts(prev => (JSON.stringify(prev) === JSON.stringify(payload) ? prev : payload));
      } else if (key === 'ielts_teacher_notes' && typeof payload === 'object') {
        setTeacherNotes(prev => (JSON.stringify(prev) === JSON.stringify(payload) ? prev : payload));
      } else if (key === 'ielts_users_db_v2' && typeof payload === 'object') {
        skipNextUsersBroadcastRef.current = true;
        setUsersDb(prev => (JSON.stringify(prev) === JSON.stringify(payload) ? prev : payload));
      } else if (key === 'ielts_custom_vocab_topics_v1' && Array.isArray(payload)) {
        const validTopics = payload.filter(t => t?.id && t?.label && typeof t?.text === 'string');
        skipNextVocabTopicsBroadcastRef.current = true;
        setCustomVocabTopics(prev => (JSON.stringify(prev) === JSON.stringify(validTopics) ? prev : validTopics));
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('lexiprep_sync_v1');
      syncChannelRef.current = ch;
      ch.onmessage = (e) => {
        if (e.data?.type === 'AUTH_LOGOUT') {
          authEpochRef.current += 1;
          resetSyncVersionRefs();
          clearNavSession();
          currentUserRef.current = null;
          setCurrentUser(null);
          resetActiveGameSessionRef.current?.(e.data.username || '');
          setView('AUTH');
          return;
        }
        if (e.data?.key) applyRemoteUpdate(e.data.key, e.data.payload);
      };
    }

    const handleStorageEvent = (e) => {
      if (!e.newValue) return;
      if (['ielts_rooms_db_v2', 'ielts_tests', 'ielts_attempts', 'ielts_teacher_notes', 'ielts_users_db_v2', 'ielts_custom_vocab_topics_v1'].includes(e.key)) {
        try {
          applyRemoteUpdate(e.key, JSON.parse(e.newValue));
        } catch (_err) {}
      }
    };
    window.addEventListener('storage', handleStorageEvent);

    // Bootstrap cross-browser relay server state on mount
    let cancelled = false;

    const initServerSync = async () => {
      const bootEpoch = authEpochRef.current;
      let sessionData = null;
      try {
        const res = await fetch('/api/sync/auth/session?scope=live', { cache: 'no-store' });
        if (res.ok) {
          sessionData = await res.json();
          markServerSyncSuccess();
        } else if (res.status === 403) {
          const errBody = await res.json().catch(() => ({}));
          if (errBody?.code === 'ACCOUNT_SUSPENDED') {
            setAuthError(errBody.error || 'Tài khoản đang bị tạm khóa.');
            setCurrentUser(null);
            currentUserRef.current = null;
            setView('AUTH');
            bootSessionCheckedRef.current = true;
            setSyncHydrated(true);
            return;
          }
        } else if (res.status >= 500) {
          markServerSyncFailure(true);
        }
      } catch (_err) {
        markServerSyncFailure(true);
      }
      if (cancelled || bootEpoch !== authEpochRef.current) return;

      if (sessionData) {
        if (sessionData.authenticated && sessionData.user) {
          const cleanUser = normalizeBrandTeacherUser(sessionData.user);
          const localSeen = loadLocalSeenTitles(cleanUser.username);
          if (localSeen.hasBaseline) {
            setLocalSeenTitlesMap(prev => ({ ...prev, [cleanUser.username.toLowerCase()]: localSeen.ids }));
          }
          setCurrentUser(cleanUser);
          currentUserRef.current = cleanUser;
          if (sessionData.snapshot) {
            applyRemoteSnapshotData.current?.(sessionData.snapshot);
          }
          // Pull cacheable catalog scope separately (HTTP ETag -> 304 = 0 bytes on F5 reload!)
          await pullServerSyncState(false, 'catalog');
          if (cancelled || bootEpoch !== authEpochRef.current) return;
          if (cleanUser.role === 'teacher' && !sessionData.snapshot?.seeded) {
            await dispatchSyncAction('SEED_DEFAULTS', {
              customVocabTopics
            });
          }
        } else {
          if (sessionData.snapshot) {
            applyRemoteSnapshotData.current?.(sessionData.snapshot);
          }
          if (currentUserRef.current) {
            setCurrentUser(null);
            currentUserRef.current = null;
            setJoinedRoomPin(null);
            setGameSubState('JOIN');
            setView('AUTH');
          }
        }
        bootSessionCheckedRef.current = true;
        setSyncHydrated(true);
      }
    };

    initServerSync();

    return () => {
      cancelled = true;
      clearTimeout(globalToastTimerRef.current);
      clearTimeout(gameToastTimerRef.current);
      window.removeEventListener('storage', handleStorageEvent);
      syncChannelRef.current?.close();
      syncChannelRef.current = null;
    };
  }, []);

  // Reconnect SSE stream & lightweight visibility-aware fallback whenever authenticated user changes
  useEffect(() => {
    const activeUsername = currentUser?.username;
    if (!activeUsername) {
      sseOpenRef.current = false;
      lastSyncEtagRef.current = '';
      return undefined;
    }

    const streamEpoch = authEpochRef.current;
    let evtSource = null;
    let lastFallbackPollAt = Date.now();
    let sseLiveDebounceTimer = null;
    let sseCatalogDebounceTimer = null;
    let pendingLiveScope = null; // 'game' | 'live' | 'full'
    let pendingGamePin = '';
    sseOpenRef.current = false;

    const jitterMs = (minMs = 300, maxMs = 800) => minMs + Math.floor(Math.random() * Math.max(1, maxMs - minMs));

    const scheduleDebouncedLivePull = (scopeToPull = 'live', delayMs = jitterMs(300, 800), pinHint = '') => {
      // Promote pending scope: game -> live -> full
      if (!pendingLiveScope || pendingLiveScope === 'game' || scopeToPull === 'full') {
        pendingLiveScope = scopeToPull;
      }
      if (scopeToPull === 'game') {
        const cleanHint = String(pinHint || '').trim();
        if (!cleanHint) {
          pendingGamePin = '';
        } else if (!pendingGamePin) {
          pendingGamePin = cleanHint;
        } else if (pendingGamePin !== cleanHint) {
          pendingGamePin = '';
        }
      } else {
        pendingGamePin = '';
      }
      if (sseLiveDebounceTimer) return;
      sseLiveDebounceTimer = setTimeout(() => {
        const targetScope = pendingLiveScope || 'live';
        const targetPin = targetScope === 'game' ? pendingGamePin : '';
        pendingLiveScope = null;
        pendingGamePin = '';
        sseLiveDebounceTimer = null;
        if (streamEpoch !== authEpochRef.current) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        lastFallbackPollAt = Date.now();
        pullServerSyncState(targetScope === 'full', targetScope, targetPin ? { pin: targetPin } : null);
      }, delayMs);
    };

    const scheduleDebouncedCatalogPull = (delayMs = jitterMs(350, 800)) => {
      if (sseCatalogDebounceTimer) return;
      sseCatalogDebounceTimer = setTimeout(() => {
        sseCatalogDebounceTimer = null;
        if (streamEpoch !== authEpochRef.current) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        pullServerSyncState(false, 'catalog');
      }, delayMs);
    };

    const buildStreamUrl = () => {
      const qs = new URLSearchParams();
      if (lastSyncVersionRef.current >= 0) qs.set('lastVersion', String(lastSyncVersionRef.current));
      if (lastBootIdRef.current) qs.set('bootId', lastBootIdRef.current);
      if (lastSyncDateKeyRef.current) qs.set('dateKey', lastSyncDateKeyRef.current);
      const q = qs.toString();
      return q ? `/api/sync/stream?${q}` : '/api/sync/stream';
    };

    let sseConsecutiveErrors = 0;
    let sseAuthChecking = false;

    if (typeof EventSource !== 'undefined') {
      evtSource = new EventSource(buildStreamUrl());
      evtSource.onopen = () => {
        if (streamEpoch !== authEpochRef.current) return;
        sseConsecutiveErrors = 0;
        sseOpenRef.current = true;
        markServerSyncSuccess();
      };
      evtSource.addEventListener('sync_ack', (e) => {
        if (streamEpoch !== authEpochRef.current) return;
        sseOpenRef.current = true;
        try {
          const ack = JSON.parse(e.data);
          if (ack?.bootId) lastBootIdRef.current = ack.bootId;
          if (ack?.buildId) reportServerBuildId(ack.buildId);
          if (ack?.dateKey) lastSyncDateKeyRef.current = ack.dateKey;
          if (typeof ack?.version === 'number' && ack.version > lastSyncVersionRef.current) {
            lastSyncVersionRef.current = ack.version;
          }
          if (typeof ack?.catalogVersion === 'number' && lastCatalogVersionRef.current >= 0 && ack.catalogVersion > lastCatalogVersionRef.current) {
            scheduleDebouncedCatalogPull(jitterMs(300, 750));
          }
        } catch {}
        markServerSyncSuccess();
      });
      evtSource.addEventListener('sync_version', (e) => {
        if (streamEpoch !== authEpochRef.current) return;
        sseOpenRef.current = true;
        markServerSyncSuccess();
        try {
          const meta = JSON.parse(e.data);
          if (meta?.buildId) reportServerBuildId(meta.buildId);
          if (typeof document !== 'undefined' && document.hidden) {
            return;
          }
          const isAuthInvalid = Boolean(meta?.authInvalid);
          const isNewBoot = Boolean(meta?.bootId && lastBootIdRef.current && meta.bootId !== lastBootIdRef.current);
          const isNewDate = Boolean(meta?.dateKey && lastSyncDateKeyRef.current && meta.dateKey !== lastSyncDateKeyRef.current);
          const changedScopes = Array.isArray(meta?.changedScopes) ? meta.changedScopes : [];
          const catalogAdvanced =
            typeof meta?.catalogVersion === 'number' &&
            lastCatalogVersionRef.current >= 0 &&
            meta.catalogVersion > lastCatalogVersionRef.current;
          const liveAdvanced =
            typeof meta?.liveVersion === 'number'
              ? meta.liveVersion > lastLiveVersionRef.current
              : typeof meta?.version === 'number' && meta.version > lastSyncVersionRef.current;
          const gameAdvanced =
            typeof meta?.gameVersion === 'number' && meta.gameVersion > lastGameVersionRef.current;

          if (isAuthInvalid) {
            scheduleDebouncedLivePull('full', 80);
            return;
          }
          if (isNewBoot || isNewDate) {
            scheduleDebouncedLivePull('live', jitterMs(300, 800));
            scheduleDebouncedCatalogPull(jitterMs(400, 800));
            return;
          }
          if (catalogAdvanced || changedScopes.includes('catalog')) {
            scheduleDebouncedCatalogPull(jitterMs(300, 800));
          }

          const isPureGameChange =
            changedScopes.length > 0 &&
            changedScopes.every(s => s === 'game') &&
            !catalogAdvanced;

          if (isPureGameChange) {
            // Clients outside Game Arena / Teacher Dashboard do NOT refetch game ticks!
            const inGameContext = viewRef.current === 'GAME_ARENA' || viewRef.current === 'TEACHER_DASHBOARD';
            if (inGameContext && (gameAdvanced || liveAdvanced)) {
              const changedPin = String(meta?.changedPin || '').trim();
              const activePin = String(joinedRoomPinRef.current || currentRoomPinRef.current || '').trim();
              // In Game Arena, ignore ticks for unrelated rooms when user is inside a specific room
              if (viewRef.current === 'GAME_ARENA' && changedPin && joinedRoomPinRef.current && changedPin !== joinedRoomPinRef.current) {
                return;
              }
              const pinToPull = changedPin || (viewRef.current === 'GAME_ARENA' && joinedRoomPinRef.current ? activePin : '');
              const delay = viewRef.current === 'GAME_ARENA' ? jitterMs(150, 380) : jitterMs(450, 900);
              scheduleDebouncedLivePull('game', delay, pinToPull);
            }
            return;
          }

          if (liveAdvanced) {
            scheduleDebouncedLivePull('live', jitterMs(300, 800));
          }
        } catch {}
      });
      evtSource.addEventListener('sync', (e) => {
        if (streamEpoch !== authEpochRef.current) return;
        sseOpenRef.current = true;
        try {
          const parsed = JSON.parse(e.data);
          markServerSyncSuccess();
          applyRemoteSnapshotData.current?.(parsed);
        } catch (_err) {}
      });
      evtSource.addEventListener('proctor_monitor_update', (e) => {
        if (streamEpoch !== authEpochRef.current) return;
        try {
          const parsed = JSON.parse(e.data);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('proctor-monitor-update', { detail: parsed }));
          }
        } catch (_err) {}
      });
      evtSource.addEventListener('exam_proctor_cmd', (e) => {
        if (streamEpoch !== authEpochRef.current) return;
        try {
          const parsed = JSON.parse(e.data);
          proctorCmdHandlerRef.current?.(parsed);
        } catch (_err) {}
      });
      evtSource.addEventListener('room_host_pull', (e) => {
        if (streamEpoch !== authEpochRef.current) return;
        try {
          const parsed = JSON.parse(e.data);
          roomHostPullHandlerRef.current?.(parsed);
        } catch (_err) {}
      });
      evtSource.addEventListener('room_invite', (e) => {
        if (streamEpoch !== authEpochRef.current) return;
        try {
          const parsed = JSON.parse(e.data);
          roomInviteHandlerRef.current?.(parsed);
        } catch (_err) {}
      });
      evtSource.onerror = () => {
        if (streamEpoch !== authEpochRef.current) return;
        sseOpenRef.current = false;
        serverSyncConnectedRef.current = false;
        setServerSyncConnected(false);
        sseConsecutiveErrors += 1;
        // If stream failed repeatedly (e.g. HTTP 401 after session expired), verify auth once (lightweight ~120B check) and stop reconnect loop
        if (sseConsecutiveErrors >= 2 && !sseAuthChecking) {
          sseAuthChecking = true;
          fetch('/api/sync/auth/session?checkOnly=1', { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
              if (streamEpoch !== authEpochRef.current) return;
              if (data && data.authenticated === false) {
                try {
                  evtSource?.close();
                } catch {}
                applyRemoteSnapshotData.current?.({ authenticated: false });
              }
            })
            .catch(() => {})
            .finally(() => {
              sseAuthChecking = false;
            });
        }
      };
    }

    // Adaptive lightweight fallback poll (fetches ONLY 'live' / 'game', never 600+ tests unless catalogVersion advances):
    // - Paused completely when tab is hidden (0 background egress)
    // - When SSE is connected: conditional 304 safety check every 60s
    // - When SSE is disconnected: conditional 304 fallback every 30s (10s in active Game Arena)
    const pollTimer = setInterval(() => {
      if (streamEpoch !== authEpochRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      const isSseHealthy = Boolean(sseOpenRef.current && evtSource && evtSource.readyState === 1);
      const isRealtimeArena = viewRef.current === 'GAME_ARENA';
      const minIntervalMs = isSseHealthy ? 60_000 : isRealtimeArena ? 10_000 : 30_000;
      if (now - lastFallbackPollAt < minIntervalMs) return;
      lastFallbackPollAt = now;
      if (isRealtimeArena && !isSseHealthy) {
        const activePin = String(joinedRoomPinRef.current || '').trim();
        pullServerSyncState(false, 'game', activePin ? { pin: activePin } : null);
      } else {
        pullServerSyncState(false, 'live');
      }
    }, 10_000);

    const handleVisibilityChange = () => {
      if (streamEpoch !== authEpochRef.current) return;
      if (typeof document !== 'undefined' && !document.hidden) {
        lastFallbackPollAt = Date.now();
        if (viewRef.current === 'GAME_ARENA') {
          const activePin = String(joinedRoomPinRef.current || '').trim();
          pullServerSyncState(false, 'game', activePin ? { pin: activePin } : null);
        } else {
          pullServerSyncState(false, 'live');
        }
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clearInterval(pollTimer);
      if (sseLiveDebounceTimer) clearTimeout(sseLiveDebounceTimer);
      if (sseCatalogDebounceTimer) clearTimeout(sseCatalogDebounceTimer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      sseOpenRef.current = false;
      evtSource?.close();
    };
  }, [currentUser?.username]);

  // Monitor browser offline/online transitions & auto-recover from server outage
  useEffect(() => {
    const handleOffline = () => {
      markServerSyncFailure(true);
    };
    const handleOnline = () => {
      verifyServerHealthNow(false);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (!serverOutageActive) return undefined;
    const retryTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      verifyServerHealthNow(false);
    }, 6000);
    const handleVisibleRetry = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        verifyServerHealthNow(false);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibleRetry);
    }
    return () => {
      clearInterval(retryTimer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibleRetry);
      }
    };
  }, [serverOutageActive]);

  // Tick timer for Crewmate speech bubbles + 10-minute chat cycle sweep + auto-scroll Lobby Chat while in Lobby
  useEffect(() => {
    if (view !== 'GAME_ARENA' || (gameSubState !== 'LOBBY' && gameSubState !== 'HOST_SPECTATE')) return;
    const runTick = () => {
      const now = Date.now();
      setLobbyNowTick(now);
      const activePin = joinedRoomPin || currentRoomPin;
      const room = activePin ? roomsDbRef.current?.[activePin] : null;
      const chats = Array.isArray(room?.chatMessages) ? room.chatMessages : [];
      if (room && chats.length > 0) {
        const refreshed = normalizeRoomObject(room, activePin, now);
        if (refreshed.chatMessages.length === 0) {
          const lastMsgTs = chats.reduce((maxTs, m) => Math.max(maxTs, Number(m?.createdAt || m?.id) || 0), 0) || now;
          const clearKey = `${activePin}:${lastMsgTs}`;
          setRoomsDb(prev => {
            const curr = prev[activePin];
            if (!curr) return prev;
            return { ...prev, [activePin]: normalizeRoomObject(curr, activePin, now) };
          });
          if (lastAutoClearKeyRef.current !== clearKey) {
            lastAutoClearKeyRef.current = clearKey;
            dispatchSyncAction('CLEAR_LOBBY_CHAT', { pin: activePin, beforeTs: lastMsgTs });
          }
        }
      }
    };
    runTick();
    const t = setInterval(runTick, 1000);
    // Lightweight conditional 304 safety poll every 4s while waiting in Lobby so silent/half-open SSE drops never strand students when host clicks Start
    const lobbySyncTimer =
      gameSubState === 'LOBBY'
        ? setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            pullServerSyncState(false, 'game');
          }, 4000)
        : null;
    return () => {
      clearInterval(t);
      if (lobbySyncTimer) clearInterval(lobbySyncTimer);
    };
  }, [view, gameSubState, joinedRoomPin, currentRoomPin]);

  const activeLobbyRoomChatCount = (roomsDb[joinedRoomPin || currentRoomPin]?.chatMessages || []).length;
  useEffect(() => {
    if (view === 'GAME_ARENA' && gameSubState === 'LOBBY' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [view, gameSubState, activeLobbyRoomChatCount]);

  // Keep Teacher inline room draft aligned when selected PIN switches
  useEffect(() => {
    const r = roomsDb[currentRoomPin];
    if (r) {
      setHostRoomDraft({
        pin: r.pin || currentRoomPin,
        name: r.name || `Phòng Từ Vựng #${currentRoomPin}`,
        pass: r.pass ?? 'ielts',
        roundSize: Math.max(1, Math.min(200, Number(r.roundSize) || 4)),
        selectedWords: Array.isArray(r.selectedWords) ? r.selectedWords : [],
        speedMode: ['relaxed', 'normal', 'turbo'].includes(r.speedMode) ? r.speedMode : 'normal',
        shufflePerPlayer: Boolean(r.shufflePerPlayer),
        maxPlayers: Math.max(2, Math.min(30, Number(r.maxPlayers || 30))),
        teamCount: [2, 3, 4].includes(Math.round(Number(r.teamCount))) ? Math.round(Number(r.teamCount)) : 0
      });
    }
  }, [currentRoomPin]);

  // Enforce strict role, Guest & EssayTown lock isolation across views
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role !== 'teacher' && ['TEACHER_DASHBOARD', 'EXAM_BUILDER'].includes(view)) {
      setView('HOME');
      return;
    }
    if (currentUser.isGuest && currentUser.role !== 'teacher') {
      if (['SKILL_HUB', 'GAME_ARENA', 'SPEAKING_MODE', 'TEACHER_DASHBOARD', 'EXAM_BUILDER', 'ESSAY_TOWN', 'IELTS_WORLD_HUB'].includes(view)) {
        setView('HOME');
        return;
      }
    }
    const isViewerAdmin = Boolean(currentUser.isSuperAdmin || currentUser.username === 'tuanpro123s');
    if (syncHydrated && !isViewerAdmin && !essayTownStudentAccess && (view === 'ESSAY_TOWN' || view === 'IELTS_WORLD_HUB')) {
      setView(currentUser.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME');
    }
  }, [currentUser, view, syncHydrated, essayTownStudentAccess]);

  // Persist active navigation view & context so F5 / browser lag restores the exact page
  useEffect(() => {
    if (!currentUser?.username || view === 'AUTH') return;
    saveNavSession(currentUser.username, {
      view,
      previousView,
      selectedTestId,
      selectedAttemptId,
      selectedProfileStudent,
      resultReviewTab,
      skillHubTab,
      speakingPartMode,
      teacherHubTab,
      expandedTeacherTestId,
      currentRoomPin,
      joinedRoomPin,
      gameSubState
    });
  }, [
    currentUser?.username,
    view,
    previousView,
    selectedTestId,
    selectedAttemptId,
    selectedProfileStudent,
    resultReviewTab,
    skillHubTab,
    speakingPartMode,
    teacherHubTab,
    expandedTeacherTestId,
    currentRoomPin,
    joinedRoomPin,
    gameSubState
  ]);

  // Keep latest active exam snapshot in a ref so beforeunload/pagehide always flush the latest tick
  const examDraftSnapshotRef = useRef({ username: null, testId: null, examState: null });
  useEffect(() => {
    examDraftSnapshotRef.current = {
      username: currentUser?.username,
      testId: selectedTestId,
      examState
    };
  });

  // Auto-save active exam progress so refreshing / closing tab won't lose answers
  useEffect(() => {
    if (view !== 'EXAM_MODE' || !selectedTestId) return;
    saveExamDraft(currentUser?.username, selectedTestId, examState);
  }, [view, selectedTestId, examState, currentUser?.username]);

  // Warn before accidental F5 / tab close during active exam & flush latest draft on unload/hide
  useEffect(() => {
    if (view !== 'EXAM_MODE') return;
    const handleBeforeUnload = (e) => {
      const snap = examDraftSnapshotRef.current;
      if (snap.testId && snap.examState) {
        saveExamDraft(snap.username, snap.testId, snap.examState);
      }
      e.preventDefault();
      e.returnValue = '';
    };
    const handlePageHide = () => {
      const snap = examDraftSnapshotRef.current;
      if (snap.testId && snap.examState) {
        saveExamDraft(snap.username, snap.testId, snap.examState);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [view]);

  // Auto-save unfinished Exam Builder draft so F5 doesn't wipe newly authored questions
  useEffect(() => {
    if (view !== 'EXAM_BUILDER' || !currentUser?.username) return;
    saveBuilderDraft(currentUser.username, {
      editingTest,
      builderTab,
      builderListeningIdx,
      builderReadingIdx,
      testForm
    });
  }, [
    view,
    currentUser?.username,
    editingTest,
    builderTab,
    builderListeningIdx,
    builderReadingIdx,
    testForm
  ]);

  // Track live ranking changes (Đua Top up/down indicator) for Teacher Spectate screen
  useEffect(() => {
    if (view !== 'GAME_ARENA' || gameSubState !== 'HOST_SPECTATE') {
      prevLiveRanksRef.current = {};
      return;
    }
    const activePin = joinedRoomPin || currentRoomPin;
    const room = activePin ? normalizeRoomObject(roomsDb[activePin], activePin) : null;
    if (!room) return;

    const entries = Object.values(room.liveMatch || {});
    const sorted = [...entries].sort((a, b) => {
      if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
      if ((b.streak || 0) !== (a.streak || 0)) return (b.streak || 0) - (a.streak || 0);
      return (a.username || '').localeCompare(b.username || '');
    });

    const nextRanks = {};
    const deltas = {};
    let hasChanges = false;
    sorted.forEach((item, idx) => {
      nextRanks[item.username] = idx;
      const oldRank = prevLiveRanksRef.current[item.username];
      if (typeof oldRank === 'number' && oldRank !== idx) {
        deltas[item.username] = oldRank - idx; // positive = climbed up, negative = dropped down
        hasChanges = true;
      }
    });
    prevLiveRanksRef.current = nextRanks;
    if (hasChanges) {
      setLiveRankDeltas(deltas);
      const clearTimer = setTimeout(() => setLiveRankDeltas({}), 2200);
      return () => clearTimeout(clearTimer);
    }
  }, [view, gameSubState, roomsDb, joinedRoomPin, currentRoomPin]);

  // Synchronized Among Us Lobby -> Countdown -> Start Game watcher
  useEffect(() => {
    const activePin = joinedRoomPin || currentRoomPin;
    const room = activePin ? roomsDb[activePin] : null;
    if (view !== 'GAME_ARENA') return;

    if (room?.status === 'LOBBY') {
      lastLaunchedAtRef.current = null;
    }
    if (gameSubState !== 'LOBBY') return;

    if (!room || room.status === 'ENDED') {
      if (currentUser?.role !== 'teacher' && joinedRoomPin) {
        setJoinedRoomPin(null);
        setGameSubState('JOIN');
        gameRuntimeRef.current.subState = 'JOIN';
        setRoomJoinError('Phòng chơi đã kết thúc hoặc bị đóng bởi giáo viên.');
      }
      return;
    }

    const myLobbyEntry = findRoomEntryCaseInsensitive(room.lobbyPlayers, currentUser?.username);
    const myLiveEntry = findRoomEntryCaseInsensitive(room.liveMatch, currentUser?.username);

    if (
      currentUser?.role !== 'teacher' &&
      joinedRoomPin === activePin &&
      room.status === 'LOBBY' &&
      !myLobbyEntry &&
      !myLiveEntry &&
      Date.now() - justJoinedLobbyAtRef.current > 6000
    ) {
      setJoinedRoomPin(null);
      setGameSubState('JOIN');
      gameRuntimeRef.current.subState = 'JOIN';
      setRoomJoinError('Bạn đã được giáo viên mời ra khỏi sảnh chờ.');
      return;
    }

    const isParticipant =
      currentUser?.role === 'teacher' ||
      joinedRoomPin === activePin ||
      Boolean(myLobbyEntry) ||
      Boolean(myLiveEntry);

    const hasActiveUnfinishedLiveSlot = Boolean(
      myLiveEntry &&
        !myLiveEntry.finished &&
        !myLiveEntry.eliminated &&
        (myLiveEntry.lives === undefined || Number(myLiveEntry.lives) > 0)
    );
    const launchMarker = room.matchId || room.startedAt || null;
    const shouldLaunchNow =
      room.status === 'PLAYING' &&
      isParticipant &&
      ((Boolean(room.startedAt) && lastLaunchedAtRef.current !== room.startedAt) ||
        (hasActiveUnfinishedLiveSlot && launchMarker && lastLaunchedAtRef.current !== launchMarker));

    if (shouldLaunchNow) {
      lastLaunchedAtRef.current = room.startedAt || launchMarker;
      clearInterval(lobbyCountdownTimerRef.current);
      setLobbyCountdown(3);
      setGameSubState('COUNTDOWN');
      gameRuntimeRef.current.subState = 'COUNTDOWN';

      let count = 3;
      lobbyCountdownTimerRef.current = setInterval(() => {
        if (viewRef.current !== 'GAME_ARENA' || gameRuntimeRef.current?.subState !== 'COUNTDOWN') {
          clearInterval(lobbyCountdownTimerRef.current);
          setLobbyCountdown(null);
          return;
        }
        count -= 1;
        if (count <= 0) {
          clearInterval(lobbyCountdownTimerRef.current);
          setLobbyCountdown(null);
          const freshUser = currentUserRef.current || currentUser;
          if (!freshUser) return;
          if (freshUser?.role === 'teacher') {
            prevLiveRanksRef.current = {};
            setLiveRankDeltas({});
            setGameSubState('HOST_SPECTATE');
            gameRuntimeRef.current.subState = 'HOST_SPECTATE';
          } else {
            const latestRoom = roomsDbRef.current?.[activePin];
            const latestLive = findRoomEntryCaseInsensitive(latestRoom?.liveMatch, freshUser?.username);
            initGameCampaignRef.current?.(activePin, freshUser, latestLive || null);
          }
        } else {
          setLobbyCountdown(count);
        }
      }, 900);
    }
  }, [view, gameSubState, roomsDb, joinedRoomPin, currentRoomPin, currentUser]);

  // Handle Toast in Game
  const triggerGameToast = (text, isSuccess) => {
    clearTimeout(gameToastTimerRef.current);
    setGameToast({ text, isSuccess, visible: true });
    gameToastTimerRef.current = setTimeout(() => {
      setGameToast(prev => ({ ...prev, visible: false }));
    }, 3000);
  };

  // Notification Handlers (Announcements, Class Targets & Auto-Exam Alerts)
  const handleCreateNotification = async ({
    title,
    message,
    type = 'announcement',
    testId = '',
    roomPin = '',
    targetClassIds = [],
    targetUsernames = []
  }) => {
    if (currentUser?.role !== 'teacher') return;
    const cleanTitle = String(title || '').trim();
    const cleanMessage = String(message || '').trim();
    if (!cleanTitle || !cleanMessage) {
      showToast('Vui lòng nhập đầy đủ Tiêu đề và Nội dung thông báo!', 'error');
      return false;
    }
    const cleanTargetClasses = Array.isArray(targetClassIds)
      ? Array.from(new Set(targetClassIds.map(id => String(id || '').trim()).filter(Boolean)))
      : [];
    const cleanTargetUsers = Array.isArray(targetUsernames)
      ? Array.from(new Set(targetUsernames.map(u => String(u || '').trim()).filter(Boolean)))
      : [];
    await dispatchSyncAction('CREATE_NOTIFICATION', {
      title: cleanTitle,
      message: cleanMessage,
      type,
      testId: testId || '',
      roomPin: roomPin || '',
      targetClassIds: cleanTargetClasses,
      ...(cleanTargetUsers.length > 0 ? { targetUsernames: cleanTargetUsers } : {})
    });
    showToast(
      cleanTargetUsers.length > 0
        ? `Đã gửi nhắc nhở tới ${cleanTargetUsers.length} học viên chưa hoàn thành!`
        : cleanTargetClasses.length > 0
        ? `Đã phát thông báo tới ${cleanTargetClasses.length} lớp học đã chọn!`
        : 'Đã phát thông báo tới toàn bộ học viên!'
    );
    return true;
  };

  const handleNotifyMissingDaily = async (targetTest, missingUsers = []) => {
    if (currentUser?.role !== 'teacher') return false;
    const usernames = Array.from(
      new Set(
        (Array.isArray(missingUsers) ? missingUsers : [])
          .map(u => (typeof u === 'string' ? u : u?.username))
          .filter(Boolean)
      )
    );
    if (usernames.length === 0) {
      showToast('Tất cả học viên trong phạm vi đã hoàn thành bài Speaking Daily!', 'info');
      return false;
    }
    const testTitle = targetTest?.title || 'Speaking Daily hôm nay';
    return handleCreateNotification({
      title: `Nhắc làm Speaking Daily: ${testTitle}`,
      message: `${currentUser.name || 'Giáo viên'} nhắc bạn hoàn thành ngay bài "${testTitle}" (${usernames.length} bạn chưa nộp).`,
      type: 'exercise',
      testId: targetTest?.id || '',
      targetClassIds: [],
      targetUsernames: usernames
    });
  };

  // Class Management Handlers (Create/Edit/Delete Classes & Roster Membership)
  const handleUpsertClass = async (classPayload) => {
    if (currentUser?.role !== 'teacher' || !classPayload?.name) return false;
    const cleanId = String(classPayload.id || `cls_${Date.now()}`).trim();
    const existing = classesDb[cleanId];
    const nextClass = {
      id: cleanId,
      name: String(classPayload.name || '').trim(),
      description: String(classPayload.description || '').trim(),
      color: classPayload.color || existing?.color || 'teal',
      studentUsernames: Array.isArray(classPayload.studentUsernames)
        ? Array.from(new Set(classPayload.studentUsernames.map(u => String(u || '').trim()).filter(Boolean)))
        : (existing?.studentUsernames || []),
      createdBy: existing?.createdBy || currentUser.username,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    setClassesDb(prev => ({ ...prev, [cleanId]: nextClass }));
    await dispatchSyncAction('UPSERT_CLASS', { classObj: nextClass });
    showToast(existing ? `Đã cập nhật lớp "${nextClass.name}"` : `Đã tạo lớp mới "${nextClass.name}"!`);
    return true;
  };

  const handleDeleteClass = async (classId) => {
    if (currentUser?.role !== 'teacher' || !classId || !classesDb[classId]) return false;
    const deletedName = classesDb[classId].name || classId;
    setClassesDb(prev => {
      const next = { ...prev };
      delete next[classId];
      return next;
    });
    setTests(prev =>
      prev.map(t => {
        if (!Array.isArray(t?.assignedClassIds) || !t.assignedClassIds.includes(classId)) return t;
        const remaining = t.assignedClassIds.filter(id => id !== classId);
        return {
          ...t,
          assignedClassIds: remaining,
          visibility: remaining.length === 0 ? 'private' : t.visibility
        };
      })
    );
    await dispatchSyncAction('DELETE_CLASS', { classId });
    showToast(`Đã xóa lớp "${deletedName}".`);
    return true;
  };

  const handleUpdateClassMembers = async (classId, modeOrOpts = 'set', usernamesArg = []) => {
    if (currentUser?.role !== 'teacher' || !classId || !classesDb[classId]) return false;
    const mode =
      typeof modeOrOpts === 'string' && ['add', 'remove', 'set'].includes(modeOrOpts)
        ? modeOrOpts
        : 'set';
    const rawUsernames = Array.isArray(usernamesArg)
      ? usernamesArg
      : Array.isArray(modeOrOpts?.usernames)
      ? modeOrOpts.usernames
      : [];
    const usernames = Array.from(new Set(rawUsernames.map(u => String(u || '').trim()).filter(Boolean)));
    if (usernames.length === 0 && mode !== 'set') return false;

    setClassesDb(prev => {
      const target = prev[classId];
      if (!target) return prev;
      const current = Array.isArray(target.studentUsernames) ? target.studentUsernames : [];
      let nextMembers = current;
      if (mode === 'set') {
        nextMembers = usernames;
      } else if (mode === 'add') {
        nextMembers = Array.from(new Set([...current, ...usernames]));
      } else if (mode === 'remove') {
        const removeLower = new Set(usernames.map(u => u.toLowerCase()));
        nextMembers = current.filter(u => !removeLower.has(String(u).toLowerCase()));
      }
      return {
        ...prev,
        [classId]: { ...target, studentUsernames: nextMembers, updatedAt: Date.now() }
      };
    });
    await dispatchSyncAction('UPDATE_CLASS_MEMBERS', { classId, mode, usernames });
    if (mode === 'add') {
      showToast(`Đã thêm ${usernames.length} học viên vào lớp "${classesDb[classId].name}".`);
    } else if (mode === 'remove') {
      showToast(`Đã kích ${usernames.length} học viên khỏi lớp "${classesDb[classId].name}".`, 'info');
    } else {
      showToast(`Đã cập nhật danh sách học viên lớp "${classesDb[classId].name}".`);
    }
    return true;
  };

  const handleAssignTestClasses = async (testId, assignedClassIds = [], options = {}) => {
    if (currentUser?.role !== 'teacher' || !testId) return false;
    const cleanIds = Array.from(new Set((Array.isArray(assignedClassIds) ? assignedClassIds : []).filter(Boolean)));
    const publish = Boolean(options?.publish);
    const notify = options?.notify !== false;
    const makePrivateIfEmpty = Boolean(options?.makePrivateIfEmpty);
    setTests(prev =>
      prev.map(t =>
        t.id === testId
          ? {
              ...t,
              assignedClassIds: cleanIds,
              ...(publish
                ? { visibility: 'public' }
                : makePrivateIfEmpty && cleanIds.length === 0
                ? { visibility: 'private' }
                : {})
            }
          : t
      )
    );
    await dispatchSyncAction('ASSIGN_TEST_CLASSES', {
      testId,
      assignedClassIds: cleanIds,
      publish,
      notify,
      makePrivateIfEmpty
    });
    if (notify) {
      showToast(
        cleanIds.length > 0
          ? `Đã giao bài tới ${cleanIds.length} lớp học và gửi thông báo tới học viên trong lớp!`
          : 'Đã cập nhật bài thi mở cho toàn bộ học viên!'
      );
    } else {
      showToast('Đã gỡ bài khỏi lớp học.');
    }
    return true;
  };

  const handleBulkUpdateTestHashtags = async (testIds = [], { addTags = [], removeTags = [], scopeLabel = 'các bài đã chọn' } = {}) => {
    if (currentUser?.role !== 'teacher') return false;
    const cleanTestIds = Array.from(
      new Set((Array.isArray(testIds) ? testIds : []).map(id => String(id || '').trim()).filter(Boolean))
    );
    if (cleanTestIds.length === 0) {
      showToast('Không có bài tập nào để cập nhật hashtag.', 'info');
      return false;
    }
    const cleanAdd = normalizeTestHashtags(addTags);
    const cleanRemove = normalizeTestHashtags(removeTags);
    if (cleanAdd.length === 0 && cleanRemove.length === 0) return false;

    const removeSet = new Set(cleanRemove.map(t => t.toLowerCase()));
    const idSet = new Set(cleanTestIds);
    const applyTags = (raw) => {
      const existing = normalizeTestHashtags(raw);
      const kept = existing.filter(t => !removeSet.has(t.toLowerCase()));
      return normalizeTestHashtags([...kept, ...cleanAdd]);
    };

    setTests(prev =>
      prev.map(t => {
        if (!t || !idSet.has(t.id)) return t;
        const nextHashtags = applyTags(t.hashtags);
        const nextSpeaking =
          t.speaking && typeof t.speaking === 'object' && Array.isArray(t.speaking.hashtags)
            ? { ...t.speaking, hashtags: applyTags(t.speaking.hashtags) }
            : t.speaking;
        return {
          ...t,
          hashtags: nextHashtags,
          ...(nextSpeaking !== t.speaking ? { speaking: nextSpeaking } : {})
        };
      })
    );

    await dispatchSyncAction('BULK_UPDATE_TEST_HASHTAGS', {
      testIds: cleanTestIds,
      addTags: cleanAdd,
      removeTags: cleanRemove
    });

    if (cleanRemove.length > 0 && cleanAdd.length === 0) {
      showToast(`Đã tắt hashtag ${cleanRemove.join(', ')} khỏi ${cleanTestIds.length} bài (${scopeLabel})!`);
    } else if (cleanAdd.length > 0 && cleanRemove.length === 0) {
      showToast(`Đã bật hashtag ${cleanAdd.join(', ')} cho ${cleanTestIds.length} bài (${scopeLabel})!`);
    } else {
      showToast(`Đã cập nhật hashtag cho ${cleanTestIds.length} bài (${scopeLabel})!`);
    }
    return true;
  };

  const handleAssignFolderClasses = async (testIds = [], options = {}) => {
    if (currentUser?.role !== 'teacher') return false;
    const cleanTestIds = Array.from(new Set((Array.isArray(testIds) ? testIds : []).map(id => String(id || '').trim()).filter(Boolean)));
    if (cleanTestIds.length === 0) {
      showToast('Thư mục này chưa có bài tập nào để giao.', 'info');
      return false;
    }
    const cleanClassIds = Array.from(new Set((Array.isArray(options?.assignedClassIds) ? options.assignedClassIds : []).filter(Boolean)));
    const mode = ['replace', 'add', 'remove', 'keep'].includes(options?.mode) ? options.mode : 'replace';
    const publish = Boolean(options?.publish);
    const explicitVisibility =
      options?.visibility === 'private'
        ? 'private'
        : publish || options?.visibility === 'public'
          ? 'public'
          : null;
    const notify = explicitVisibility === 'private' ? false : options?.notify !== false;
    const folderLabel = String(options?.folderLabel || 'Thư mục bài tập').trim();
    const scheduleAction = ['keep', 'flexible', 'deadline_lock', 'deadline_track'].includes(options?.scheduleAction)
      ? options.scheduleAction
      : 'keep';
    const applySchedule = explicitVisibility !== 'private' && mode !== 'remove' && scheduleAction !== 'keep';
    const nextOpenAt = applySchedule && scheduleAction !== 'flexible' ? (options?.openAt ?? null) : null;
    const nextDueAt = applySchedule && scheduleAction !== 'flexible' ? (options?.dueAt ?? null) : null;
    const idSet = new Set(cleanTestIds);

    setTests(prev =>
      prev.map(t => {
        if (!t || !idSet.has(t.id)) return t;
        const prevClasses = Array.isArray(t.assignedClassIds) ? t.assignedClassIds : [];
        let nextAssigned;
        if (mode === 'keep') {
          nextAssigned = prevClasses;
        } else if (explicitVisibility === 'private') {
          nextAssigned = [];
        } else if (mode === 'add') {
          nextAssigned = cleanClassIds.length === 0 ? [] : Array.from(new Set([...prevClasses, ...cleanClassIds]));
        } else if (mode === 'remove') {
          const rem = new Set(cleanClassIds);
          nextAssigned = prevClasses.filter(cid => !rem.has(cid));
        } else {
          nextAssigned = cleanClassIds;
        }
        return {
          ...t,
          assignedClassIds: nextAssigned,
          ...(explicitVisibility ? { visibility: explicitVisibility } : {}),
          ...(applySchedule ? { scheduleMode: scheduleAction, openAt: nextOpenAt, dueAt: nextDueAt } : {})
        };
      })
    );

    await dispatchSyncAction('ASSIGN_FOLDER_CLASSES', {
      testIds: cleanTestIds,
      assignedClassIds: mode === 'keep' ? [] : explicitVisibility === 'private' ? [] : cleanClassIds,
      mode: mode === 'keep' ? 'keep' : explicitVisibility === 'private' ? 'replace' : mode,
      publish: explicitVisibility === 'public' || publish,
      ...(explicitVisibility ? { visibility: explicitVisibility } : {}),
      ...(applySchedule ? { scheduleAction, scheduleMode: scheduleAction, openAt: nextOpenAt, dueAt: nextDueAt } : {}),
      notify,
      folderLabel
    });

    if (explicitVisibility === 'private') {
      showToast(`🔒 Đã bật "${folderLabel}" (${cleanTestIds.length} bài) thành Chỉ Mình Tôi! Học sinh tạm ẩn cho đến khi bạn mở/giao bài.`);
    } else if (mode === 'remove') {
      showToast(`Đã gỡ lớp khỏi ${cleanTestIds.length} bài trong "${folderLabel}".`);
    } else {
      showToast(
        cleanClassIds.length > 0
          ? `Đã giao cả thư mục "${folderLabel}" (${cleanTestIds.length} bài) tới ${cleanClassIds.length} lớp học!`
          : `Đã mở cả thư mục "${folderLabel}" (${cleanTestIds.length} bài) cho toàn bộ học viên!`
      );
    }
    return true;
  };

  const handleMarkNotificationsRead = (notificationId = 'all') => {
    setNotifications(prev =>
      prev.map(n => (notificationId === 'all' || n.id === notificationId ? { ...n, isRead: true } : n))
    );
    dispatchSyncAction('MARK_NOTIFICATIONS_READ', { notificationId });
  };

  const handleDismissNotifications = (modeOrId = 'read') => {
    const cleanMode = String(modeOrId || 'read').trim();
    if (!cleanMode) return;
    setNotifications(prev => {
      if (cleanMode === 'all') return [];
      if (cleanMode === 'read') return prev.filter(n => !n?.isRead);
      return prev.filter(n => n?.id !== cleanMode);
    });
    dispatchSyncAction('DISMISS_NOTIFICATIONS', { notificationId: cleanMode });
    showToast(
      cleanMode === 'read'
        ? 'Đã xóa các thông báo cũ.'
        : cleanMode === 'all'
        ? 'Đã xóa tất cả thông báo.'
        : 'Đã xóa thông báo.'
    );
  };

  const handleDeleteNotification = (notificationId) => {
    if (currentUser?.role !== 'teacher' || !notificationId) return;
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    dispatchSyncAction('DELETE_NOTIFICATION', { notificationId });
    showToast('Đã xóa thông báo.');
  };

  const handleOpenNotificationTarget = (notif) => {
    if (!notif) return;
    if (!notif.isRead) {
      handleMarkNotificationsRead(notif.id);
    }
    if (notif.type === 'feedback' || notif.feedbackId) {
      const supportUsername = supportAdminProfile?.username || 'tuanpro123s';
      openMemberProfile(supportUsername, view);
      return;
    }
    if (notif.type === 'payment' || notif.payerUsername) {
      if (currentUser?.isSuperAdmin) {
        openMemberProfile(currentUser.username, view);
        return;
      }
    }
    if (notif.roomPin) {
      if (currentUser?.role === 'teacher') {
        handleTeacherOpenLobby(notif.roomPin);
        return;
      }
      handleJoinRoomViaInvite(notif.roomPin, notif.inviteToken || '', {
        notificationId: notif.id
      });
      return;
    }
    if (notif.testId) {
      const targetTest = tests.find(t => t.id === notif.testId);
      if (targetTest) {
        if (currentUser?.role === 'teacher') {
          setPreviousView('TEACHER_DASHBOARD');
          setTeacherHubTab(targetTest.testMode === 'single_skill' ? 'skill_exercises' : 'tests');
          setExpandedTeacherTestId(targetTest.id);
          setView('TEACHER_DASHBOARD');
        } else {
          setFocusedTestId(targetTest.id);
          const targetCfg = normalizeExamConfig(targetTest);
          if (targetCfg.testMode === 'single_skill') {
            const spMeta = normalizeSpeakingSection(targetTest.speaking);
            const targetTab =
              targetCfg.focusSkill === 'speaking' && spMeta.speakingTrack === 'exam_room'
                ? 'speaking_exam_room'
                : targetCfg.focusSkill === 'speaking'
                  ? 'forecast'
                  : targetCfg.focusSkill || 'forecast';
            setSkillHubTab(targetTab);
            setView('SKILL_HUB');
          } else {
            setView('HOME');
          }
        }
      } else {
        showToast('Đề thi liên kết với thông báo này hiện không còn khả dụng hoặc đang ẩn.', 'info');
      }
    }
  };

  // Sync Student Game Score & Real-time Race Progress to Leaderboard
  const syncLiveMatchProgress = ({
    scoreVal = 0,
    streakVal = 0,
    livesVal = 3,
    roundNum = 1,
    progressText = 'Đang chơi',
    finished = false,
    outcome = null,
    missedWords = [],
    solveEvent = null
  }) => {
    if (!currentUser || currentUser.role === 'teacher' || gameRuntimeRef.current.isSandbox) return;
    const targetPin = joinedRoomPin || currentRoomPin;
    const roomObj = roomsDbRef.current?.[targetPin] || roomsDb[targetPin];
    const lobbyInfo = findRoomEntryCaseInsensitive(roomObj?.lobbyPlayers, currentUser.username);
    const clientBaseScore = Math.max(0, Number(scoreVal) - serverBonusTotalRef.current);
    const parsedFreeze = Number(freezeCharges);
    const safeFreezeCharges = Number.isFinite(parsedFreeze) ? Math.max(0, Math.min(2, Math.floor(parsedFreeze))) : 2;
    const liveEntry = {
      username: currentUser.username,
      name: currentUser.name || currentUser.username,
      role: 'student',
      colorId: lobbyInfo?.colorId || myCrewColor,
      animalId: lobbyInfo?.animalId || myAnimalId,
      accessoryId: lobbyInfo?.accessoryId || myAccessoryId,
      avatarUrl: currentUser.avatarUrl || '',
      score: scoreVal,
      clientBaseScore,
      streak: streakVal,
      lives: livesVal,
      round: roundNum,
      wordIdx: Math.max(0, Math.floor(Number(gameRuntimeRef.current?.wordIdx) || 0)),
      freezeCharges: safeFreezeCharges,
      progressText,
      finished,
      outcome,
      missed: missedWords,
      updatedAt: Date.now()
    };

    setRoomsDb(prev => {
      const room = normalizeRoomObject(prev[targetPin], targetPin);
      const nextLiveMatch = { ...(room.liveMatch || {}), [currentUser.username]: liveEntry };
      const currentPlayers = { ...(room.players || {}) };
      if (scoreVal > 0 || finished) {
        const prevRecord = currentPlayers[currentUser.username];
        const bestScore = prevRecord ? Math.max(prevRecord.score || 0, scoreVal) : scoreVal;
        currentPlayers[currentUser.username] = {
          name: currentUser.name || currentUser.username,
          score: bestScore,
          status: progressText,
          streak: streakVal,
          missed: missedWords,
          updatedAt: new Date().toLocaleTimeString('vi-VN')
        };
      }
      return {
        ...prev,
        [targetPin]: { ...room, liveMatch: nextLiveMatch, players: currentPlayers }
      };
    });

    dispatchSyncAction('UPDATE_LIVE_SCORE', {
      pin: targetPin,
      username: currentUser.username,
      entry: liveEntry,
      ...(solveEvent ? { solveEvent } : {})
    });
  };

  const syncScoreToLeaderboard = (scoreVal, statusStr, streakVal, missedWords) => {
    if (!currentUser) return;
    const targetPin = joinedRoomPin || currentRoomPin;
    const nextRecord = {
      name: currentUser.name || currentUser.username,
      score: scoreVal,
      status: statusStr,
      streak: streakVal,
      missed: missedWords,
      updatedAt: new Date().toLocaleTimeString('vi-VN')
    };

    setRoomsDb(prev => {
      const room = normalizeRoomObject(prev[targetPin], targetPin);
      const currentPlayers = { ...(room.players || {}) };
      const prevRecord = currentPlayers[currentUser.username];
      const bestScore = prevRecord ? Math.max(prevRecord.score || 0, scoreVal) : scoreVal;
      currentPlayers[currentUser.username] = { ...nextRecord, score: bestScore };
      return { ...prev, [targetPin]: { ...room, players: currentPlayers } };
    });

    dispatchSyncAction('UPDATE_SCORE', { pin: targetPin, username: currentUser.username, record: nextRecord });
  };

  // Update Account Avatar & propagate to Lobby Character
  const handleUpdateUserAvatar = async (newAvatarUrl) => {
    if (!currentUser) return false;
    const cleanNextAvatar = newAvatarUrl || '';
    const nextPrevStatic = !cleanNextAvatar
      ? ''
      : !isAnimatedDataUrl(cleanNextAvatar)
      ? cleanNextAvatar
      : currentUser.avatarUrl && !isAnimatedDataUrl(currentUser.avatarUrl)
      ? currentUser.avatarUrl
      : currentUser.previousStaticAvatarUrl || '';
    const updatedUser = {
      ...currentUser,
      avatarUrl: cleanNextAvatar,
      previousStaticAvatarUrl: nextPrevStatic
    };
    const nextColor = cleanNextAvatar
      ? 'avatar'
      : (myCrewColor === 'avatar' ? 'cyan' : myCrewColor);
    const activePin = joinedRoomPin || currentRoomPin;

    const snap = await dispatchSyncAction('UPSERT_USER', { username: currentUser.username, user: updatedUser });
    if (!snap && lastSyncRejectionStatusRef.current > 0) {
      await pullServerSyncState(true, 'live');
      return false;
    }

    if (!snap) {
      currentUserRef.current = updatedUser;
      setCurrentUser(updatedUser);
      setUsersDb(prev => ({ ...prev, [currentUser.username]: updatedUser }));
    }
    setMyCrewColor(nextColor);

    setRoomsDb(prev => {
      const next = { ...prev };
      Object.entries(next).forEach(([pin, r]) => {
        const nr = normalizeRoomObject(r, pin);
        if (nr.lobbyPlayers?.[currentUser.username]) {
          nr.lobbyPlayers = {
            ...nr.lobbyPlayers,
            [currentUser.username]: {
              ...nr.lobbyPlayers[currentUser.username],
              avatarUrl: newAvatarUrl || '',
              colorId: pin === activePin ? nextColor : nr.lobbyPlayers[currentUser.username].colorId
            }
          };
          next[pin] = nr;
        }
      });
      return next;
    });

    if (activePin && roomsDb[activePin]?.lobbyPlayers?.[currentUser.username]) {
      await dispatchSyncAction('UPDATE_LOBBY_PLAYER', {
        pin: activePin,
        username: currentUser.username,
        patch: { avatarUrl: newAvatarUrl || '', colorId: nextColor }
      });
    }
    if (!snap && !serverSyncConnectedRef.current) {
      showToast('Không kết nối được server - Avatar chỉ mới lưu tạm trên máy này.', 'error');
      return false;
    }
    showToast(
      newAvatarUrl
        ? (isAnimatedDataUrl(newAvatarUrl)
            ? '✨ Đã lưu Ảnh Avatar Động VIP & bật chế độ Mặt Avatar!'
            : 'Đã lưu Avatar lên hệ thống & bật chế độ Mặt Avatar!')
        : 'Đã gỡ ảnh Avatar tài khoản.'
    );
    return true;
  };

  // Lobby & Room Flow Actions
  const buildLobbyPlayerEntry = (user, overrides = {}) => {
    const effectiveAvatar = resolveEffectiveUserAvatarUrl(user);
    return {
      username: user.username,
      name: user.name || user.username,
      role: user.role,
      colorId: overrides.colorId ?? (effectiveAvatar && myCrewColor === 'avatar' ? 'avatar' : myCrewColor),
      animalId: overrides.animalId ?? myAnimalId,
      accessoryId: overrides.accessoryId ?? myAccessoryId,
      avatarUrl: overrides.avatarUrl ?? effectiveAvatar,
      ready: overrides.ready ?? (user.role === 'teacher'),
      ...(overrides.approved !== undefined ? { approved: Boolean(overrides.approved) } : {}),
      ...(overrides.teamId ? { teamId: overrides.teamId } : {}),
      ...(Number(user.aieoVipExpiresAt) > 0 ? { aieoVipExpiresAt: Number(user.aieoVipExpiresAt) } : {}),
      ...(user.vipRedNameEnabled !== undefined ? { vipRedNameEnabled: Boolean(user.vipRedNameEnabled) } : {}),
      ...(user.vipNameColor ? { vipNameColor: normalizeVipNameColor(user.vipNameColor) } : {}),
      ...(user.vipTagEnabled !== undefined ? { vipTagEnabled: Boolean(user.vipTagEnabled) } : {}),
      ...(user.vipNeonCoverEnabled !== undefined ? { vipNeonCoverEnabled: Boolean(user.vipNeonCoverEnabled) } : {}),
      ...(user.vipNeonCoverColor ? { vipNeonCoverColor: normalizeVipNeonCoverColor(user.vipNeonCoverColor) } : {}),
      ...(user.isSuperAdmin ? { isSuperAdmin: true } : {}),
      chat: '',
      chatAt: 0,
      joinedAt: Date.now()
    };
  };

  const openStudentGamePortal = () => {
    if (currentUser?.isGuest && currentUser.role !== 'teacher') {
      showToast('Tài khoản Khách chỉ được phép mua và thi Đề Thực Chiến & Mock Test.', 'error');
      setView('HOME');
      return;
    }
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    clearInterval(lobbyCountdownTimerRef.current);
    setLobbyCountdown(null);
    setRoomJoinError('');
    if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(view)) {
      setPreviousView(view);
    }

    if (currentUser?.role === 'teacher') {
      handleTeacherOpenLobby(currentRoomPin, { initialMode: 'hub' });
      return;
    }

    const activeRoom = joinedRoomPin ? roomsDb[joinedRoomPin] : null;
    const isAlreadyInLobby =
      activeRoom &&
      activeRoom.status === 'LOBBY' &&
      Boolean(activeRoom.lobbyPlayers?.[currentUser?.username]);

    setArenaInitialMode('hub');
    setArenaEntryNonce(n => n + 1);
    if (isAlreadyInLobby) {
      setGameSubState('LOBBY');
      gameRuntimeRef.current.subState = 'LOBBY';
    } else {
      setJoinedRoomPin(null);
      setGameSubState('JOIN');
      gameRuntimeRef.current.subState = 'JOIN';
    }
    setView('GAME_ARENA');
    pullServerSyncState(false, 'game');
  };

  const handleStudentJoinRoom = async (e) => {
    if (e) e.preventDefault();
    const cleanPin = (roomJoinForm.pin || '').trim();
    const cleanPass = (roomJoinForm.pass || '').trim();

    if (!cleanPin) {
      setRoomJoinError('Vui lòng nhập Mã Phòng (PIN) do giáo viên cung cấp.');
      return;
    }

    const pilotPrefs = {
      colorId: myCrewColor,
      animalId: myAnimalId,
      accessoryId: myAccessoryId
    };

    try {
      const res = await fetch('/api/sync/game/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sync-Room-Delta': '1'
        },
        body: JSON.stringify({ pin: cleanPin, pass: cleanPass, pilot: pilotPrefs })
      });
      serverSyncConnectedRef.current = true;
      setServerSyncConnected(true);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          authEpochRef.current += 1;
          currentUserRef.current = null;
          setCurrentUser(null);
          setView('AUTH');
        }
        setRoomJoinError(data?.error || 'Không thể tham gia phòng đấu lúc này.');
        return;
      }
      if (data?.snapshot) {
        applyRemoteSnapshotData.current?.(data.snapshot);
      }
      const joinedRoom = data?.room ? normalizeRoomObject(data.room, cleanPin) : null;
      if (joinedRoom) {
        roomsDbRef.current = { ...(roomsDbRef.current || {}), [cleanPin]: joinedRoom };
        setRoomsDb(prev => ({ ...prev, [cleanPin]: joinedRoom }));
      }
      const serverMatchEntry =
        data?.myMatchState ||
        findRoomEntryCaseInsensitive(joinedRoom?.liveMatch, currentUser?.username) ||
        null;
      setRoomJoinError('');
      setCurrentRoomPin(cleanPin);
      setJoinedRoomPin(cleanPin);
      lastLaunchedAtRef.current =
        joinedRoom?.status === 'PLAYING' ? (joinedRoom.startedAt || joinedRoom.matchId || Date.now()) : null;
      justJoinedLobbyAtRef.current = Date.now();
      setLobbyChatInput('');

      // Server-authoritative rejoin check during an active PLAYING match:
      // NEVER heal lives if player already lost or took damage before leaving!
      if (joinedRoom?.status === 'PLAYING' && currentUser?.role !== 'teacher' && serverMatchEntry) {
        const srvLives = serverMatchEntry.lives !== undefined ? Math.max(0, Math.min(3, Number(serverMatchEntry.lives))) : 3;
        const isEliminated = Boolean(serverMatchEntry.eliminated || srvLives <= 0 || serverMatchEntry.outcome === 'LOST');
        if (isEliminated) {
          setGameScore(Number(serverMatchEntry.score) || 0);
          setGameLives(0);
          setGameRound(Number(serverMatchEntry.round) || 1);
          setGameOutcome('LOST');
          setGameSubState('GAMEOVER');
          gameRuntimeRef.current.lives = 0;
          gameRuntimeRef.current.score = Number(serverMatchEntry.score) || 0;
          gameRuntimeRef.current.subState = 'GAMEOVER';
          setView('GAME_ARENA');
          showToast('Bạn đã hết mạng ở ván này! Không thể hồi mạng — hãy xem bảng xếp hạng hoặc chờ giáo viên mở ván mới.', 'error');
          return;
        }
        if (serverMatchEntry.finished && serverMatchEntry.outcome === 'VICTORY') {
          setGameScore(Number(serverMatchEntry.score) || 0);
          setGameLives(srvLives);
          setGameOutcome('VICTORY');
          setGameSubState('GAMEOVER');
          gameRuntimeRef.current.lives = srvLives;
          gameRuntimeRef.current.score = Number(serverMatchEntry.score) || 0;
          gameRuntimeRef.current.subState = 'GAMEOVER';
          setView('GAME_ARENA');
          return;
        }
        setView('GAME_ARENA');
        initGameCampaign(cleanPin, currentUser, serverMatchEntry);
        return;
      }

      setGameSubState('LOBBY');
      gameRuntimeRef.current.subState = 'LOBBY';
      setView('GAME_ARENA');
      return;
    } catch (_offlineErr) {
      serverSyncConnectedRef.current = false;
      setServerSyncConnected(false);
    }

    // Offline fallback only when backend relay is unreachable
    const targetRoom = roomsDb[cleanPin] ? normalizeRoomObject(roomsDb[cleanPin], cleanPin) : null;
    if (!targetRoom) {
      setRoomJoinError(`Không tìm thấy phòng "${cleanPin}". Hãy kiểm tra lại mã phòng.`);
      return;
    }
    if (targetRoom.status === 'ENDED') {
      setRoomJoinError('Phòng đấu này đã kết thúc. Vui lòng xin mã phòng mới.');
      return;
    }
    if (targetRoom.pass && (targetRoom.pass || '').trim() !== cleanPass) {
      setRoomJoinError('Mật khẩu phòng không chính xác. Vui lòng thử lại.');
      return;
    }
    const alreadyJoined = Boolean(targetRoom.lobbyPlayers?.[currentUser?.username]);
    if (targetRoom.status === 'PLAYING' && !alreadyJoined) {
      setRoomJoinError('Trận đấu đang diễn ra! Hãy bảo Giáo viên bấm "Mở Sảnh Mới" hoặc "Bắt đầu ván mới" để bạn vào sảnh chờ.');
      return;
    }
    const maxCap = Math.max(2, Math.min(30, Number(targetRoom.maxPlayers || 30)));
    const participantCount = Object.values(targetRoom.lobbyPlayers || {}).filter(
      p => targetRoom.roomMode === 'friend_vip' || p.role !== 'teacher'
    ).length;
    if (!alreadyJoined && participantCount >= maxCap) {
      setRoomJoinError(`Phòng đã đủ tối đa ${maxCap}/${maxCap} người chơi!`);
      return;
    }

    setRoomJoinError('');
    setCurrentRoomPin(cleanPin);
    setJoinedRoomPin(cleanPin);
    lastLaunchedAtRef.current = targetRoom.status === 'PLAYING' ? (targetRoom.startedAt || null) : null;

    const existingTeamId = targetRoom.lobbyPlayers?.[currentUser?.username]?.teamId;
    const assignedTeamId = targetRoom.teamCount >= 2
      ? (getActiveTeamIds(targetRoom.teamCount).includes(existingTeamId)
        ? existingTeamId
        : pickBalancedTeamId(targetRoom.lobbyPlayers, targetRoom.teamCount, targetRoom.roomMode, currentUser?.username))
      : '';

    const studentEntry = buildLobbyPlayerEntry(currentUser, {
      ready: false,
      approved: targetRoom.roomMode === 'friend_vip',
      teamId: assignedTeamId
    });
    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[cleanPin] || targetRoom, cleanPin);
      return {
        ...prev,
        [cleanPin]: {
          ...r,
          lobbyPlayers: {
            ...r.lobbyPlayers,
            [currentUser.username]: studentEntry
          }
        }
      };
    });

    justJoinedLobbyAtRef.current = Date.now();
    setLobbyChatInput('');
    setGameSubState('LOBBY');
    gameRuntimeRef.current.subState = 'LOBBY';
    setView('GAME_ARENA');
  };

  const handleJoinRoomViaInvite = async (pin, inviteToken = '', options = {}) => {
    const cleanPin = String(pin || '').trim();
    if (!cleanPin) return false;
    if (options?.notificationId) {
      handleMarkNotificationsRead(options.notificationId);
    }
    setPendingRoomInvitePopup(prev => (prev && String(prev.pin) === cleanPin ? null : prev));

    const pilotPrefs = {
      colorId: myCrewColor,
      animalId: myAnimalId,
      accessoryId: myAccessoryId
    };

    try {
      const res = await fetch('/api/sync/game/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sync-Room-Delta': '1'
        },
        body: JSON.stringify({
          pin: cleanPin,
          pass: '',
          inviteToken: String(inviteToken || '').trim(),
          viaInvite: true,
          pilot: pilotPrefs
        })
      });
      serverSyncConnectedRef.current = true;
      setServerSyncConnected(true);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          authEpochRef.current += 1;
          currentUserRef.current = null;
          setCurrentUser(null);
          setView('AUTH');
          return false;
        }
        const curActiveSub = gameRuntimeRef.current?.subState;
        const isCurrentlyMidGame =
          viewRef.current === 'GAME_ARENA' &&
          (curActiveSub === 'PLAYING' || curActiveSub === 'COUNTDOWN' || curActiveSub === 'TRANSITION');
        if (!isCurrentlyMidGame) {
          setRoomJoinForm(prev => ({ ...prev, pin: cleanPin }));
          setRoomJoinError(data?.error || 'Không thể vào phòng lúc này.');
          setArenaInitialMode('space_shooter');
          setArenaEntryNonce(n => n + 1);
          setGameSubState('JOIN');
          gameRuntimeRef.current.subState = 'JOIN';
          setView('GAME_ARENA');
        }
        showToast(data?.error || 'Không thể vào phòng lúc này.', 'error');
        return false;
      }

      if (data?.snapshot) {
        applyRemoteSnapshotData.current?.(data.snapshot);
      }
      const joinedRoom = data?.room ? normalizeRoomObject(data.room, cleanPin) : null;
      if (joinedRoom) {
        roomsDbRef.current = { ...(roomsDbRef.current || {}), [cleanPin]: joinedRoom };
        setRoomsDb(prev => ({ ...prev, [cleanPin]: joinedRoom }));
      }
      const freshUser = currentUserRef.current || currentUser;
      const serverMatchEntry =
        data?.myMatchState ||
        findRoomEntryCaseInsensitive(joinedRoom?.liveMatch, freshUser?.username) ||
        null;

      setRoomJoinError('');
      setRoomJoinForm(prev => ({ ...prev, pin: cleanPin }));
      setCurrentRoomPin(cleanPin);
      setJoinedRoomPin(cleanPin);
      setArenaInitialMode('space_shooter');
      setArenaEntryNonce(n => n + 1);
      lastLaunchedAtRef.current =
        joinedRoom?.status === 'PLAYING' ? (joinedRoom.startedAt || joinedRoom.matchId || Date.now()) : null;
      justJoinedLobbyAtRef.current = Date.now();
      setLobbyChatInput('');

      if (joinedRoom?.status === 'PLAYING' && freshUser?.role !== 'teacher' && serverMatchEntry) {
        const srvLives = serverMatchEntry.lives !== undefined ? Math.max(0, Math.min(3, Number(serverMatchEntry.lives))) : 3;
        const isEliminated = Boolean(serverMatchEntry.eliminated || srvLives <= 0 || serverMatchEntry.outcome === 'LOST');
        if (isEliminated) {
          setGameScore(Number(serverMatchEntry.score) || 0);
          setGameLives(0);
          setGameRound(Number(serverMatchEntry.round) || 1);
          setGameOutcome('LOST');
          setGameSubState('GAMEOVER');
          gameRuntimeRef.current.lives = 0;
          gameRuntimeRef.current.score = Number(serverMatchEntry.score) || 0;
          gameRuntimeRef.current.subState = 'GAMEOVER';
          setView('GAME_ARENA');
          return true;
        }
        if (serverMatchEntry.finished && serverMatchEntry.outcome === 'VICTORY') {
          setGameScore(Number(serverMatchEntry.score) || 0);
          setGameLives(srvLives);
          setGameOutcome('VICTORY');
          setGameSubState('GAMEOVER');
          gameRuntimeRef.current.lives = srvLives;
          gameRuntimeRef.current.score = Number(serverMatchEntry.score) || 0;
          gameRuntimeRef.current.subState = 'GAMEOVER';
          setView('GAME_ARENA');
          return true;
        }
        setView('GAME_ARENA');
        initGameCampaignRef.current?.(cleanPin, freshUser, serverMatchEntry);
        if (options?.addedByHost) {
          showToast(`${options.hostName || 'Giáo viên'} đã thêm bạn vào trận đấu phòng #${cleanPin}!`, 'success');
        }
        return true;
      }

      setGameSubState('LOBBY');
      gameRuntimeRef.current.subState = 'LOBBY';
      setView('GAME_ARENA');
      showToast(
        options?.addedByHost
          ? `${options.hostName || 'Giáo viên'} đã thêm bạn vào phòng #${cleanPin}!`
          : `Đã vào phòng #${cleanPin}!`,
        'success'
      );
      return true;
    } catch {
      showToast('Không thể kết nối máy chủ để vào phòng.', 'error');
      return false;
    }
  };

  roomHostPullHandlerRef.current = (evt) => {
    if (!evt?.pin) return;
    const freshUser = currentUserRef.current;
    if (!freshUser || freshUser.role === 'teacher') return;
    const activeView = viewRef.current;
    const activeSub = gameRuntimeRef.current?.subState;
    const isActivelyInSpaceMatch =
      activeView === 'GAME_ARENA' &&
      (activeSub === 'PLAYING' ||
        activeSub === 'COUNTDOWN' ||
        activeSub === 'TRANSITION' ||
        activeSub === 'HOST_SPECTATE');
    if (isActivelyInSpaceMatch && !gameRuntimeRef.current?.isPractice && String(joinedRoomPin || currentRoomPin) === String(evt.pin)) {
      return;
    }
    if (activeView === 'EXAM_MODE' || activeView === 'SPEAKING_MODE' || isActivelyInSpaceMatch) {
      setPendingRoomInvitePopup({
        pin: evt.pin,
        roomName: evt.roomName || `Phòng #${evt.pin}`,
        hostName: evt.hostName || 'Giáo viên',
        inviteToken: evt.inviteToken || '',
        notificationId: evt.notificationId || '',
        directAdded: true,
        invitedAt: evt.pulledAt || Date.now()
      });
      return;
    }
    handleJoinRoomViaInvite(evt.pin, evt.inviteToken || '', {
      addedByHost: true,
      hostName: evt.hostName || 'Giáo viên',
      notificationId: evt.notificationId || ''
    });
  };

  roomInviteHandlerRef.current = (evt) => {
    if (!evt?.pin) return;
    const freshUser = currentUserRef.current;
    if (!freshUser || freshUser.role === 'teacher') return;
    const activeView = viewRef.current;
    const activeSub = gameRuntimeRef.current?.subState;
    if (
      activeView === 'GAME_ARENA' &&
      (activeSub === 'LOBBY' || activeSub === 'PLAYING' || activeSub === 'COUNTDOWN' || activeSub === 'TRANSITION') &&
      !gameRuntimeRef.current?.isPractice &&
      String(joinedRoomPin || currentRoomPin) === String(evt.pin)
    ) {
      return;
    }
    setPendingRoomInvitePopup({
      pin: evt.pin,
      roomName: evt.roomName || `Phòng #${evt.pin}`,
      hostName: evt.hostName || 'Giáo viên',
      inviteToken: evt.inviteToken || '',
      notificationId: evt.notificationId || '',
      directAdded: false,
      invitedAt: evt.invitedAt || Date.now()
    });
    pullServerSyncState(true, 'live');
  };

  const handleHostAddStudentsToRoom = async (pin, usernames = []) => {
    const cleanPin = String(pin || currentRoomPin || '').trim();
    const list = Array.isArray(usernames) ? usernames.filter(Boolean) : [];
    if (!cleanPin || list.length === 0) return false;
    try {
      const res = await fetch('/api/sync/game/host-add-players', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin, usernames: list })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data?.error || 'Không thể thêm học viên vào phòng.', 'error');
        return false;
      }
      if (data?.snapshot) {
        applyRemoteSnapshotData.current?.(data.snapshot);
      } else if (data?.room) {
        const norm = normalizeRoomObject(data.room, cleanPin);
        roomsDbRef.current = { ...(roomsDbRef.current || {}), [cleanPin]: norm };
        setRoomsDb(prev => ({ ...prev, [cleanPin]: norm }));
      }
      const addedCount = Array.isArray(data?.addedUsernames) ? data.addedUsernames.length : list.length;
      showToast(`Đã thêm ${addedCount} học viên vào phòng #${cleanPin}!`, 'success');
      return true;
    } catch {
      showToast('Lỗi kết nối khi thêm học viên vào phòng.', 'error');
      return false;
    }
  };

  const handleHostInviteStudentsToRoom = async (pin, { usernames = [], classIds = [], message = '' } = {}) => {
    const cleanPin = String(pin || currentRoomPin || '').trim();
    if (!cleanPin) return false;
    try {
      const res = await fetch('/api/sync/game/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin, usernames, classIds, message })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data?.error || 'Không thể gửi lời mời vào phòng.', 'error');
        return false;
      }
      if (data?.snapshot) {
        applyRemoteSnapshotData.current?.(data.snapshot);
      }
      const count = Number(data?.invitedCount) || (Array.isArray(usernames) ? usernames.length : 0);
      showToast(`Đã gửi lời mời vào phòng #${cleanPin} tới ${count} học viên!`, 'success');
      return true;
    } catch {
      showToast('Lỗi kết nối khi gửi lời mời phòng game.', 'error');
      return false;
    }
  };

  const handleTeacherOpenLobby = (pin = currentRoomPin, options = {}) => {
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    clearInterval(lobbyCountdownTimerRef.current);
    setLobbyCountdown(null);
    if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(view)) {
      setPreviousView(view);
    }
    const nextArenaMode = options?.initialMode === 'hub' ? 'hub' : 'space_shooter';
    setArenaInitialMode(nextArenaMode);
    setArenaEntryNonce(n => n + 1);

    const targetPin = pin || currentRoomPin;
    setCurrentRoomPin(targetPin);
    setJoinedRoomPin(targetPin);

    const baseRoom = normalizeRoomObject(roomsDb[targetPin], targetPin);
    const hasStudentsWaiting = Object.values(baseRoom.lobbyPlayers || {}).some(p => p.role !== 'teacher');
    // Auto-reopen room to LOBBY if an old match ended or nobody was waiting inside an old PLAYING session
    const nextStatus = baseRoom.status === 'ENDED' || (baseRoom.status === 'PLAYING' && !hasStudentsWaiting) ? 'LOBBY' : baseRoom.status;
    const nextStartedAt = nextStatus === 'LOBBY' ? null : baseRoom.startedAt;
    lastLaunchedAtRef.current = nextStartedAt;

    setHostRoomDraft({
      pin: baseRoom.pin,
      name: baseRoom.name,
      pass: baseRoom.pass,
      roundSize: baseRoom.roundSize || 4,
      speedMode: baseRoom.speedMode || 'normal',
      shufflePerPlayer: Boolean(baseRoom.shufflePerPlayer),
      maxPlayers: baseRoom.maxPlayers || 30,
      teamCount: baseRoom.teamCount || 0
    });

    const isTeacherHost = currentUser?.role === 'teacher';
    const existingHostTeam = baseRoom.lobbyPlayers?.[currentUser?.username]?.teamId;
    const hostTeamId = !isTeacherHost && baseRoom.teamCount >= 2
      ? (getActiveTeamIds(baseRoom.teamCount).includes(existingHostTeam)
        ? existingHostTeam
        : pickBalancedTeamId(baseRoom.lobbyPlayers, baseRoom.teamCount, baseRoom.roomMode, currentUser?.username))
      : '';
    const teacherEntry = buildLobbyPlayerEntry(currentUser, {
      name: currentUser?.name || (isTeacherHost ? 'Giáo viên' : currentUser?.username),
      role: isTeacherHost ? 'teacher' : 'student',
      ready: true,
      approved: true,
      teamId: hostTeamId
    });

    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[targetPin], targetPin);
      return {
        ...prev,
        [targetPin]: {
          ...r,
          status: nextStatus,
          startedAt: nextStartedAt,
          lobbyPlayers: {
            ...r.lobbyPlayers,
            [currentUser.username]: teacherEntry
          }
        }
      };
    });

    setGameSubState('LOBBY');
    gameRuntimeRef.current.subState = 'LOBBY';
    setView('GAME_ARENA');

    if (nextStatus === 'LOBBY' && baseRoom.status !== 'LOBBY') {
      dispatchSyncAction('RESET_LOBBY', { pin: targetPin });
    }
    dispatchSyncAction('JOIN_LOBBY', { pin: targetPin, player: teacherEntry });
  };

  const handleSaveHostRoomSettings = (e) => {
    if (e) e.preventDefault();
    const oldPin = joinedRoomPin || currentRoomPin;
    const newPin = (hostRoomDraft.pin || '').trim() || oldPin;
    const newName = (hostRoomDraft.name || '').trim() || `Phòng Từ Vựng #${newPin}`;
    const newPass = (hostRoomDraft.pass || '').trim() || 'ielts';
    const cleanRoundSize = Math.max(1, Math.min(200, Number(hostRoomDraft.roundSize) || 4));
    const cleanSelectedWords = Array.isArray(hostRoomDraft.selectedWords)
      ? hostRoomDraft.selectedWords.map(w => String(w || '').trim().toUpperCase()).filter(Boolean).slice(0, 200)
      : [];
    const cleanSpeedMode = ['relaxed', 'normal', 'turbo'].includes(hostRoomDraft.speedMode) ? hostRoomDraft.speedMode : 'normal';
    const cleanShufflePerPlayer = Boolean(hostRoomDraft.shufflePerPlayer);
    const cleanMaxPlayers = Math.max(2, Math.min(30, Number(hostRoomDraft.maxPlayers || 30)));
    const rawTeamCount = Number(hostRoomDraft.teamCount || 0);
    const cleanTeamCount =
      [2, 3, 4].includes(rawTeamCount) && rawTeamCount <= cleanMaxPlayers
        ? rawTeamCount
        : rawTeamCount > cleanMaxPlayers && cleanMaxPlayers >= 2
        ? 2
        : 0;

    if (newPin !== oldPin && roomsDb[newPin]) {
      showToast(`Mã phòng "${newPin}" đã tồn tại - hãy chọn mã PIN khác hoặc bấm chọn phòng đó!`, 'error');
      return;
    }

    const teamIds = getActiveTeamIds(cleanTeamCount);
    setRoomsDb(prev => {
      const source = normalizeRoomObject(prev[oldPin], oldPin);
      const nextLobby = { ...(source.lobbyPlayers || {}) };
      let teamAssignCursor = 0;
      Object.keys(nextLobby).forEach(uname => {
        const entry = nextLobby[uname];
        if (!entry) return;
        const participates = source.roomMode === 'friend_vip' || entry.role !== 'teacher';
        if (teamIds.length >= 2 && participates) {
          const keepValid = teamIds.includes(entry.teamId);
          nextLobby[uname] = {
            ...entry,
            teamId: keepValid ? entry.teamId : teamIds[teamAssignCursor++ % teamIds.length]
          };
        } else {
          nextLobby[uname] = { ...entry, teamId: '' };
        }
      });
      const updatedRoom = normalizeRoomObject(
        {
          ...source,
          pin: newPin,
          name: newName,
          pass: newPass,
          roundSize: cleanRoundSize,
          selectedWords: cleanSelectedWords,
          speedMode: cleanSpeedMode,
          shufflePerPlayer: cleanShufflePerPlayer,
          maxPlayers: cleanMaxPlayers,
          teamCount: cleanTeamCount,
          lobbyPlayers: nextLobby
        },
        newPin
      );
      const next = { ...prev, [newPin]: updatedRoom };
      if (oldPin !== newPin) {
        delete next[oldPin];
      }
      return next;
    });

    setCurrentRoomPin(newPin);
    setJoinedRoomPin(newPin);
    setHostRoomDraft({
      pin: newPin,
      name: newName,
      pass: newPass,
      roundSize: cleanRoundSize,
      selectedWords: cleanSelectedWords,
      speedMode: cleanSpeedMode,
      shufflePerPlayer: cleanShufflePerPlayer,
      maxPlayers: cleanMaxPlayers,
      teamCount: cleanTeamCount
    });

    dispatchSyncAction('UPSERT_ROOM', {
      pin: newPin,
      oldPin: oldPin !== newPin ? oldPin : undefined,
      updates: {
        name: newName,
        pass: newPass,
        roundSize: cleanRoundSize,
        selectedWords: cleanSelectedWords,
        speedMode: cleanSpeedMode,
        shufflePerPlayer: cleanShufflePerPlayer,
        maxPlayers: cleanMaxPlayers,
        teamCount: cleanTeamCount
      }
    });
    showToast(
      `Đã cập nhật phòng "${newName}" (${cleanMaxPlayers} người · ${
        cleanTeamCount >= 2 ? `${cleanTeamCount} Team` : 'Đấu Đơn'
      } • ${cleanRoundSize} từ/vòng)!`
    );
  };

  const handleSetPlayerTeam = (pin = currentRoomPin, targetUsername = '', teamId = '') => {
    const targetPin = pin || joinedRoomPin || currentRoomPin;
    const uname = String(targetUsername || currentUser?.username || '').trim();
    if (!targetPin || !uname) return;
    const sourceRoom = normalizeRoomObject(roomsDb[targetPin], targetPin);
    const activeIds = getActiveTeamIds(sourceRoom.teamCount || 0);
    if (!activeIds.includes(teamId)) return;

    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[targetPin], targetPin);
      if (!r.lobbyPlayers?.[uname]) return prev;
      return {
        ...prev,
        [targetPin]: {
          ...r,
          lobbyPlayers: {
            ...r.lobbyPlayers,
            [uname]: { ...r.lobbyPlayers[uname], teamId }
          },
          ...(r.liveMatch?.[uname]
            ? {
                liveMatch: {
                  ...r.liveMatch,
                  [uname]: { ...r.liveMatch[uname], teamId }
                }
              }
            : {})
        }
      };
    });
    dispatchSyncAction('SET_PLAYER_TEAM', { pin: targetPin, username: uname, teamId });
  };

  const handleShuffleRoomTeams = (pin = currentRoomPin) => {
    const targetPin = pin || joinedRoomPin || currentRoomPin;
    if (!targetPin) return;
    const sourceRoom = normalizeRoomObject(roomsDb[targetPin], targetPin);
    const activeIds = getActiveTeamIds(sourceRoom.teamCount || 0);
    if (activeIds.length < 2) {
      showToast('Hãy bật Chế độ chia Team (2–4 Team) trước khi chia ngẫu nhiên!', 'info');
      return;
    }

    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[targetPin], targetPin);
      const participants = Object.values(r.lobbyPlayers || {}).filter(
        lp => r.roomMode === 'friend_vip' || lp.role !== 'teacher'
      );
      const shuffled = [...participants];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const nextLobby = { ...(r.lobbyPlayers || {}) };
      shuffled.forEach((lp, idx) => {
        if (nextLobby[lp.username]) {
          nextLobby[lp.username] = { ...nextLobby[lp.username], teamId: activeIds[idx % activeIds.length] };
        }
      });
      return {
        ...prev,
        [targetPin]: { ...r, lobbyPlayers: nextLobby }
      };
    });
    dispatchSyncAction('SHUFFLE_ROOM_TEAMS', { pin: targetPin });
    showToast(`Đã chia ngẫu nhiên cân bằng vào ${activeIds.length} Team!`);
  };

  const handleTeacherResetLobby = (pin = currentRoomPin) => {
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    clearInterval(lobbyCountdownTimerRef.current);
    setLobbyCountdown(null);
    lastLaunchedAtRef.current = null;
    prevLiveRanksRef.current = {};
    setLiveRankDeltas({});

    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[pin], pin);
      return {
        ...prev,
        [pin]: {
          ...r,
          status: 'LOBBY',
          startedAt: null,
          liveMatch: {}
        }
      };
    });
    setGameSubState('LOBBY');
    gameRuntimeRef.current.subState = 'LOBBY';
    dispatchSyncAction('RESET_LOBBY', { pin });
    showToast(`Đã mở lại Sảnh Chờ cho phòng ${pin}! Học sinh có thể vào sảnh ngay.`);
  };

  const handleTeacherApproveLobbyPlayer = (pin = currentRoomPin, targetUsername = '', approveAll = false) => {
    if (currentUser?.role !== 'teacher') return;
    const targetPin = pin || currentRoomPin;
    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[targetPin], targetPin);
      const nextLobby = { ...(r.lobbyPlayers || {}) };
      if (approveAll) {
        Object.keys(nextLobby).forEach(uname => {
          if (nextLobby[uname] && nextLobby[uname].role !== 'teacher') {
            nextLobby[uname] = { ...nextLobby[uname], approved: true, ready: true };
          }
        });
      } else if (targetUsername) {
        const matchedKey =
          (nextLobby[targetUsername] && targetUsername) ||
          Object.keys(nextLobby).find(k => k.toLowerCase() === String(targetUsername).toLowerCase()) ||
          '';
        if (matchedKey && nextLobby[matchedKey]) {
          const nextVal = !nextLobby[matchedKey].approved;
          nextLobby[matchedKey] = { ...nextLobby[matchedKey], approved: nextVal, ready: nextVal ? true : nextLobby[matchedKey].ready };
        }
      }
      return {
        ...prev,
        [targetPin]: { ...r, lobbyPlayers: nextLobby }
      };
    });
    const currentRoom = normalizeRoomObject(roomsDbRef.current?.[targetPin] || roomsDb[targetPin], targetPin);
    const targetEntry = findRoomEntryCaseInsensitive(currentRoom.lobbyPlayers, targetUsername);
    const currentApproved = targetUsername ? !targetEntry?.approved : true;
    dispatchSyncAction('APPROVE_LOBBY_PLAYER', {
      pin: targetPin,
      username: targetUsername,
      approveAll,
      approved: approveAll ? true : currentApproved
    });
    showToast(approveAll ? 'Đã duyệt tất cả học viên vào trận Thực Chiến Live!' : `Đã cập nhật trạng thái duyệt cho @${targetUsername}.`);
  };

  const handleTeacherStartLobbyGame = (pin = currentRoomPin) => {
    const targetPin = pin || currentRoomPin;
    const targetRoom = normalizeRoomObject(roomsDb[targetPin], targetPin);
    const waitingStudents = Object.values(targetRoom.lobbyPlayers || {}).filter(p => p.role !== 'teacher');

    if (waitingStudents.length === 0) {
      showToast('Chưa có học sinh nào trong sảnh! Bạn chỉ có thể bấm "Chơi Thử GV" khi phòng trống.', 'info');
      return;
    }

    const launchTs = Date.now();
    const freshLive = {};
    waitingStudents.forEach(lp => {
      freshLive[lp.username] = {
        username: lp.username,
        name: lp.name || lp.username,
        role: 'student',
        teamId: lp.teamId || '',
        colorId: lp.colorId || 'cyan',
        avatarUrl: resolveEffectiveUserAvatarUrl(usersDb[lp.username]) || (!isAnimatedDataUrl(lp.avatarUrl) ? (lp.avatarUrl || '') : ''),
        score: 0,
        streak: 0,
        lives: 3,
        round: 1,
        progressText: 'Đang vào Vòng 1',
        finished: false,
        outcome: null,
        updatedAt: launchTs
      };
    });

    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[targetPin], targetPin);
      return {
        ...prev,
        [targetPin]: {
          ...r,
          status: 'PLAYING',
          startedAt: launchTs,
          questionSolves: {},
          liveMatch: freshLive
        }
      };
    });
    dispatchSyncAction('START_GAME', {
      pin: targetPin,
      startedAt: launchTs,
      shufflePerPlayer: Boolean(targetRoom.shufflePerPlayer)
    });
  };

  const handleLeaveGameLobby = () => {
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    clearInterval(lobbyCountdownTimerRef.current);
    setLobbyCountdown(null);
    const activePin = joinedRoomPin || currentRoomPin;
    if (activePin && currentUser) {
      setRoomsDb(prev => {
        const r = prev[activePin];
        if (!r) return prev;
        const nextLobby = { ...(r.lobbyPlayers || {}) };
        delete nextLobby[currentUser.username];
        return {
          ...prev,
          [activePin]: { ...r, lobbyPlayers: nextLobby }
        };
      });
      dispatchSyncAction('LEAVE_LOBBY', { pin: activePin, username: currentUser.username });
    }
    setJoinedRoomPin(null);
    setGameSubState('JOIN');
    gameRuntimeRef.current.subState = 'JOIN';
    const targetBack = ['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(previousView)
      ? previousView
      : (currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME');
    setView(targetBack);
  };

  const updateLobbyPilotCustomization = (patch) => {
    const activePin = joinedRoomPin || currentRoomPin;
    if (!activePin || !currentUser) return;
    const avatarUrl = resolveEffectiveUserAvatarUrl(currentUser);
    const fullPatch = { ...patch, avatarUrl };
    const fallbackPlayer = buildLobbyPlayerEntry(currentUser, fullPatch);
    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[activePin], activePin);
      const currPlayer = r.lobbyPlayers?.[currentUser.username] || fallbackPlayer;
      return {
        ...prev,
        [activePin]: {
          ...r,
          lobbyPlayers: {
            ...r.lobbyPlayers,
            [currentUser.username]: { ...currPlayer, ...fullPatch }
          }
        }
      };
    });
    dispatchSyncAction('UPDATE_LOBBY_PLAYER', {
      pin: activePin,
      username: currentUser.username,
      patch: fullPatch,
      fallbackPlayer
    });
  };

  const handleChangeCrewColor = (colorId) => {
    if (colorId === 'avatar' && !resolveEffectiveUserAvatarUrl(currentUser)) {
      setShowAvatarModal(true);
      showToast('Hãy tải lên ảnh Avatar trước để dùng làm mặt nhân vật!', 'info');
      return;
    }
    setMyCrewColor(colorId);
    updateLobbyPilotCustomization({ colorId });
  };

  const handleChangeAnimal = (animalId) => {
    setMyAnimalId(animalId);
    updateLobbyPilotCustomization({ animalId });
  };

  const handleChangeAccessory = (accessoryId) => {
    setMyAccessoryId(accessoryId);
    updateLobbyPilotCustomization({ accessoryId });
  };

  const handleToggleLobbyReady = () => {
    const activePin = joinedRoomPin || currentRoomPin;
    if (!activePin || !currentUser) return;
    const currentRoom = normalizeRoomObject(roomsDb[activePin], activePin);
    const me = currentRoom.lobbyPlayers?.[currentUser.username] || buildLobbyPlayerEntry(currentUser, { ready: false });
    const nextReady = !me.ready;

    setRoomsDb(prev => {
      const r = normalizeRoomObject(prev[activePin], activePin);
      const curr = r.lobbyPlayers?.[currentUser.username] || me;
      return {
        ...prev,
        [activePin]: {
          ...r,
          lobbyPlayers: {
            ...r.lobbyPlayers,
            [currentUser.username]: { ...curr, ready: nextReady }
          }
        }
      };
    });
    dispatchSyncAction('UPDATE_LOBBY_PLAYER', {
      pin: activePin,
      username: currentUser.username,
      patch: { ready: nextReady },
      fallbackPlayer: { ...me, ready: nextReady }
    });
  };

  const handleSendLobbyChat = (text) => {
    const activePin = joinedRoomPin || currentRoomPin;
    const cleanText = (text || '').trim();
    if (!activePin || !currentUser || !cleanText) return;

    const now = Date.now();
    const msgId = now + Math.floor(Math.random() * 1000);
    const currentRoom = normalizeRoomObject(roomsDb[activePin], activePin, now);
    const me = currentRoom.lobbyPlayers?.[currentUser.username] || buildLobbyPlayerEntry(currentUser);
    const chatMessage = {
      id: msgId,
      username: currentUser.username,
      name: currentUser.name || currentUser.username,
      role: currentUser.role,
      colorId: me.colorId || myCrewColor,
      animalId: me.animalId || myAnimalId,
      accessoryId: me.accessoryId || myAccessoryId,
      text: cleanText,
      createdAt: now,
      timeStr: new Date(now).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    };

    setRoomsDb(prev => {
      const base = normalizeRoomObject(prev[activePin], activePin, now);
      const pruned = pruneExpiredRoomChat(base, now);
      const curr = pruned.lobbyPlayers?.[currentUser.username] || me;
      const prevChats = pruned.chatMessages;
      const cycleStart = prevChats.length === 0 || !pruned.chatCycleStartedAt ? now : pruned.chatCycleStartedAt;
      return {
        ...prev,
        [activePin]: {
          ...base,
          chatMessages: [...prevChats, chatMessage].slice(-50),
          chatCycleStartedAt: cycleStart,
          lobbyPlayers: {
            ...pruned.lobbyPlayers,
            [currentUser.username]: { ...curr, chat: cleanText, chatAt: msgId }
          }
        }
      };
    });

    dispatchSyncAction('SEND_LOBBY_CHAT', {
      pin: activePin,
      message: chatMessage,
      fallbackPlayer: me
    });
  };

  const handleClearLobbyChatNow = (pinOverride) => {
    const targetPin = String(pinOverride || joinedRoomPin || currentRoomPin || '').trim();
    if (!targetPin) return;
    setRoomsDb(prev => {
      const base = normalizeRoomObject(prev[targetPin], targetPin);
      const clearedPlayers = {};
      Object.entries(base.lobbyPlayers || {}).forEach(([uname, p]) => {
        clearedPlayers[uname] = p ? { ...p, chat: '', chatAt: null } : p;
      });
      return {
        ...prev,
        [targetPin]: {
          ...base,
          chatMessages: [],
          chatCycleStartedAt: null,
          lobbyPlayers: clearedPlayers
        }
      };
    });
    dispatchSyncAction('CLEAR_LOBBY_CHAT', { pin: targetPin });
    showToast('Đã xóa trắng toàn bộ khung chat phòng chờ!', 'success');
  };

  const handleSaveCustomVocabTopic = ({ label, text }) => {
    const cleanLabel = String(label || '').trim();
    const cleanText = String(text || '').trim();
    if (!cleanLabel) {
      showToast('Vui lòng nhập tên chủ đề từ vựng mới!', 'error');
      return false;
    }
    const parsedWords = parseRawVocabText(cleanText);
    if (parsedWords.length === 0) {
      showToast('Nội dung chủ đề cần ít nhất 1 dòng từ vựng hợp lệ (TỪ | Nghĩa tiếng Việt | /IPA/ | Ví dụ)!', 'error');
      return false;
    }
    const existing = customVocabTopics.find(
      t => t.label.trim().toLowerCase() === cleanLabel.toLowerCase()
    );
    const topic = {
      id: existing?.id || `topic_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      label: cleanLabel,
      text: cleanText,
      updatedAt: Date.now(),
      createdAt: existing?.createdAt || Date.now()
    };
    setCustomVocabTopics(prev => {
      const idx = prev.findIndex(t => t.id === topic.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = topic;
        return next;
      }
      return [...prev, topic];
    });
    dispatchSyncAction('UPSERT_VOCAB_TOPIC', { topic });
    showToast(`Đã lưu chủ đề "${cleanLabel}" (${parsedWords.length} từ) và nạp vào bộ từ!`, 'success');
    return true;
  };

  const handleDeleteCustomVocabTopic = (topic) => {
    if (!topic?.id) return;
    setCustomVocabTopics(prev => prev.filter(t => t.id !== topic.id));
    dispatchSyncAction('DELETE_VOCAB_TOPIC', { topicId: topic.id });
    showToast(`Đã xóa chủ đề "${topic.label}".`, 'info');
  };

  const handleHidePresetVocabKey = (presetKey, label = '') => {
    const cleanKey = String(presetKey || '').trim();
    if (!cleanKey) return;
    setHiddenPresetVocabKeys(prev => {
      const next = Array.from(new Set([...(Array.isArray(prev) ? prev : []), cleanKey]));
      dispatchSyncAction('SET_HIDDEN_PRESET_VOCAB_KEYS', { hiddenKeys: next });
      return next;
    });
    showToast(`Đã xóa kho mẫu "${label || cleanKey}".`, 'info');
  };

  const handleHideAllPresetVocabKeys = () => {
    const allKeys = Object.keys(VOCAB_PRESETS || {});
    setHiddenPresetVocabKeys(allKeys);
    dispatchSyncAction('SET_HIDDEN_PRESET_VOCAB_KEYS', { hiddenKeys: allKeys });
    showToast('Đã xóa toàn bộ các kho từ vựng mẫu. Giáo viên có thể tự tạo kho riêng của mình!', 'info');
  };

  const handleRestorePresetVocabKeys = () => {
    setHiddenPresetVocabKeys([]);
    dispatchSyncAction('SET_HIDDEN_PRESET_VOCAB_KEYS', { hiddenKeys: [] });
    showToast('Đã khôi phục lại toàn bộ 14 kho chuẩn IELTS!', 'success');
  };

  const openMemberProfile = (username, fromView = view) => {
    const isSupportAdminTarget = Boolean(username && supportAdminProfile?.username && username === supportAdminProfile.username);
    const candidateUser = usersDb[username];
    const canSeeTarget = isSupportAdminTarget || (candidateUser && canViewerSeeMember(candidateUser, currentUser, classesDb));
    const targetUsername = canSeeTarget
      ? username
      : (currentUser?.username || Object.keys(usersDb || {})[0] || '');
    if (!targetUsername) return;
    if (fromView && fromView !== 'STUDENT_PROFILE') {
      setPreviousView(fromView);
    }
    setSelectedProfileStudent(targetUsername);
    setView('STUDENT_PROFILE');
  };

  const handleCreateRoom = (e) => {
    if (e) e.preventDefault();
    const generatedPin = (newRoomForm.pin || '').trim() || String(Math.floor(100000 + Math.random() * 900000));
    const cleanPass = (newRoomForm.pass || '').trim() || 'ielts';
    const cleanName = (newRoomForm.name || '').trim() || `Phòng Từ Vựng #${generatedPin}`;

    if (roomsDb[generatedPin] && roomsDb[generatedPin].status !== 'ENDED') {
      showToast(`Mã phòng ${generatedPin} đang tồn tại. Vui lòng chọn mã phòng khác.`, 'error');
      return;
    }

    const isTeacherCreator = currentUser?.role === 'teacher';
    if (!isTeacherCreator && !canCreateFriendRoomNow(currentUser)) {
      setShowCreateRoomModal(false);
      openGlobalCheckoutModal({ itemType: 'room_ticket' });
      return;
    }
    const consumesRoomTicket = !isTeacherCreator && !hasVipFriendRoomAccess(currentUser) && getFriendRoomTicketCredits(currentUser) > 0;
    const cleanMaxPlayers = Math.max(2, Math.min(30, Number(newRoomForm.maxPlayers || (isTeacherCreator ? 30 : 4))));
    const rawTeamCount = Number(newRoomForm.teamCount || 0);
    const cleanTeamCount =
      [2, 3, 4].includes(rawTeamCount) && rawTeamCount <= cleanMaxPlayers
        ? rawTeamCount
        : rawTeamCount > cleanMaxPlayers && cleanMaxPlayers >= 2
        ? 2
        : 0;
    const rawTopicPreset = String(newRoomForm.topicPreset || '').trim();
    const matchedCustomTopic = rawTopicPreset.startsWith('custom:')
      ? (customVocabTopics || []).find(t => `custom:${t.id}` === rawTopicPreset)
      : null;
    const selectedPresetVocab = matchedCustomTopic?.text
      ? matchedCustomTopic.text
      : rawTopicPreset && rawTopicPreset !== 'core' && VOCAB_PRESETS?.[rawTopicPreset]?.text
      ? VOCAB_PRESETS[rawTopicPreset].text
      : DEFAULT_VOCAB_TEXT;

    const teacherEntry = currentUser
      ? buildLobbyPlayerEntry(currentUser, {
          name: currentUser.name || (isTeacherCreator ? 'Giáo viên' : currentUser.username),
          role: isTeacherCreator ? 'teacher' : 'student',
          ready: true,
          approved: true,
          teamId: cleanTeamCount >= 2 && !isTeacherCreator ? 'A' : ''
        })
      : null;

    const newRoomObj = {
      pin: generatedPin,
      name: cleanName,
      pass: cleanPass,
      teacher: currentUser?.username || 'teacher_ielts',
      roomMode: isTeacherCreator ? 'teacher_live' : 'friend_vip',
      hostUsername: currentUser?.username || '',
      hostName: currentUser?.name || currentUser?.username || '',
      status: 'LOBBY',
      maxPlayers: cleanMaxPlayers,
      teamCount: cleanTeamCount,
      roundSize: Math.max(1, Math.min(200, Number(newRoomForm.roundSize) || 4)),
      selectedWords: [],
      speedMode: ['relaxed', 'normal', 'turbo'].includes(newRoomForm.speedMode) ? newRoomForm.speedMode : 'normal',
      shufflePerPlayer: Boolean(newRoomForm.shufflePerPlayer),
      startedAt: null,
      lobbyPlayers: teacherEntry ? { [currentUser.username]: teacherEntry } : {},
      questionSolves: {},
      chatMessages: [],
      rawVocab: selectedPresetVocab,
      players: {}
    };

    setRoomsDb(prev => ({
      ...prev,
      [generatedPin]: newRoomObj
    }));
    setCurrentRoomPin(generatedPin);
    setJoinedRoomPin(generatedPin);
    setHostRoomDraft({
      pin: generatedPin,
      name: cleanName,
      pass: cleanPass,
      roundSize: newRoomObj.roundSize,
      speedMode: newRoomObj.speedMode,
      shufflePerPlayer: newRoomObj.shufflePerPlayer,
      maxPlayers: cleanMaxPlayers,
      teamCount: cleanTeamCount
    });
    setShowCreateRoomModal(false);
    setNewRoomForm({ pin: '', pass: 'ielts', name: 'Phòng Đấu Từ Vựng Mới', roundSize: 4, speedMode: 'normal', shufflePerPlayer: false, topicPreset: 'core', maxPlayers: 4, teamCount: 2 });

    if (consumesRoomTicket && currentUser?.username) {
      const nextCredits = Math.max(0, getFriendRoomTicketCredits(currentUser) - 1);
      setCurrentUser(prev => {
        if (!prev) return prev;
        const updated = { ...prev, roomCreateCredits: nextCredits };
        currentUserRef.current = updated;
        return updated;
      });
      setUsersDb(prev => {
        const u = prev[currentUser.username];
        if (!u) return prev;
        return { ...prev, [currentUser.username]: { ...u, roomCreateCredits: nextCredits } };
      });
    }

    dispatchSyncAction('UPSERT_ROOM', { pin: generatedPin, updates: newRoomObj });
    showToast(`Đã tạo phòng "${cleanName}" (PIN: ${generatedPin} · ${cleanMaxPlayers} người${cleanTeamCount >= 2 ? ` · ${cleanTeamCount} Team` : ''})!`);

    if (isTeacherCreator || newRoomObj.roomMode === 'friend_vip') {
      setArenaInitialMode('space_shooter');
      setArenaEntryNonce(n => n + 1);
      setGameSubState('LOBBY');
      gameRuntimeRef.current.subState = 'LOBBY';
      setView('GAME_ARENA');
    }
  };

  // ==========================================
  // STEALTH ANTI-CHEAT, RIGHT-CLICK LOCK & EXTENSION DETECTOR
  // ==========================================
  const activeExamTestForAntiCheat = tests.find(t => t.id === selectedTestId);
  const activeExamCfgForAntiCheat = normalizeExamConfig(activeExamTestForAntiCheat);
  const isExamAntiCheatEnabled =
    view === 'EXAM_MODE' && activeExamCfgForAntiCheat.antiCheatEnabled;
  const shouldEnforceExamFullscreen =
    isExamAntiCheatEnabled && currentUser?.role !== 'teacher';

  const reportExamViolationToServer = useCallback((violation) => {
    if (!violation || currentUserRef.current?.role === 'teacher') return;
    const sess = activeExamSessionRef.current;
    const targetTestId = sess?.testId || selectedTestId;
    if (!targetTestId) return;
    fetch('/api/sync/exam/session/violation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        examSessionId: sess?.examSessionId || '',
        testId: targetTestId,
        event: violation.event,
        category: violation.category,
        severity: violation.severity,
        skill: violation.skill || examDraftSnapshotRef.current?.examState?.skill || '',
        countTabSwitch: Boolean(violation.countTabSwitch),
        timestamp: violation.timestamp
      })
    }).catch(() => {});
  }, [selectedTestId]);

  const {
    recordInternalCopy,
    fullscreenRequiredLock,
    fullscreenExitCount,
    isWindowBlurred,
    enterFullscreen: enterExamFullscreen,
    beginPermissionGrace: beginExamPermissionGrace,
    endPermissionGrace: endExamPermissionGrace,
    suspendForExit: suspendExamAntiCheatForExit,
    resumeAfterExitCancel: resumeExamAntiCheatAfterCancel
  } = useExamAntiCheat({
    enabled: isExamAntiCheatEnabled,
    enforceFullscreen: shouldEnforceExamFullscreen,
    allowInternalCopyPaste: activeExamCfgForAntiCheat.allowInternalCopyPaste,
    setExamState,
    showToast,
    onViolation: reportExamViolationToServer
  });

  // Live Proctor SSE command handler (WARN, ADD_TIME, DEVICE_RESET_KICK, FORCE_SUBMIT)
  proctorCmdHandlerRef.current = (cmdObj) => {
    if (!cmdObj || typeof cmdObj !== 'object') return;
    const cmd = String(cmdObj.cmd || '').toUpperCase();
    if (cmd === 'WARN') {
      if (viewRef.current === 'EXAM_MODE') {
        setProctorWarningModal({
          message: String(cmdObj.message || 'Vui lòng tập trung làm bài thi nghiêm túc!'),
          sentBy: String(cmdObj.sentBy || 'Giáo viên'),
          sentAtMs: Number(cmdObj.sentAtMs) || Date.now()
        });
      }
      showToast(`⚠️ Cảnh cáo từ ${cmdObj.sentBy || 'Giám thị'}: ${cmdObj.message || ''}`, 'error');
      return;
    }
    if (cmd === 'ADD_TIME') {
      const addSec = Math.max(0, Math.round(Number(cmdObj.addSeconds) || 0));
      if (addSec > 0 && viewRef.current === 'EXAM_MODE') {
        if (activeExamSessionRef.current) {
          activeExamSessionRef.current = {
            ...activeExamSessionRef.current,
            extraSeconds: Number(cmdObj.extraSeconds) || ((activeExamSessionRef.current.extraSeconds || 0) + addSec),
            serverDeadlineMs: Number(cmdObj.serverDeadlineMs) || activeExamSessionRef.current.serverDeadlineMs
          };
        }
        setExamState(prev => ({
          ...prev,
          timeRemaining: Math.max(0, (Number(prev.timeRemaining) || 0) + addSec)
        }));
      }
      const addMin = Math.max(1, Math.round(addSec / 60));
      showToast(`⏱️ ${cmdObj.sentBy || 'Giáo viên'} vừa cộng thêm +${addMin} phút vào đồng hồ làm bài của bạn!`, 'success');
      return;
    }
    if (cmd === 'DEVICE_RESET_KICK') {
      activeExamSessionRef.current = null;
      setProctorWarningModal(null);
      if (viewRef.current === 'EXAM_MODE') {
        stopExamAudio();
        suspendExamAntiCheatForExit();
        exitExamFullscreen();
        setShowSubmitConfirmModal(false);
        setSelectedTestId(null);
        setView('HOME');
      }
      showToast(
        cmdObj.message || 'Giáo viên đã reset phiên để chuyển sang thiết bị mới. Thiết bị này đã rời phòng thi.',
        'error'
      );
      return;
    }
    if (cmd === 'FORCE_SUBMIT') {
      if (viewRef.current === 'EXAM_MODE') {
        showToast(
          cmdObj.message || 'Giáo viên / Giám thị đã yêu cầu kết thúc và nộp bài thi ngay lập tức.',
          'info'
        );
        forceSubmitExamRef.current?.();
      }
    }
  };

  // Ensure server-side exam session is attached on F5 / reload directly in EXAM_MODE
  useEffect(() => {
    if (view !== 'EXAM_MODE' || !selectedTestId || !currentUser?.username || currentUser?.role === 'teacher') {
      return undefined;
    }
    if (activeExamSessionRef.current?.testId === selectedTestId && activeExamSessionRef.current?.examSessionId) {
      return undefined;
    }
    let cancelled = false;
    fetch('/api/sync/exam/session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        testId: selectedTestId,
        currentSkill: examDraftSnapshotRef.current?.examState?.skill || ''
      })
    })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data?.ok) {
          if (data?.code === 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE') {
            suspendExamAntiCheatForExit();
            exitExamFullscreen();
            setSelectedTestId(null);
            setView('HOME');
            showToast(data?.error || 'Tài khoản đang thi Mock Test trên thiết bị khác.', 'error');
          }
          return;
        }
        if (data.session) {
          activeExamSessionRef.current = data.session;
          if (data.session.draftSnapshot && data.resumed) {
            setExamState(prev => {
              const hasLocalAnswers = prev?.answers && Object.keys(prev.answers).length > 0;
              if (hasLocalAnswers) {
                return { ...prev, examSessionId: data.session.examSessionId };
              }
              return {
                ...prev,
                ...data.session.draftSnapshot,
                examSessionId: data.session.examSessionId,
                antiCheatLogs: Array.isArray(data.session.violations) ? data.session.violations : (prev.antiCheatLogs || []),
                tabSwitchCount: Math.max(Number(prev.tabSwitchCount) || 0, Number(data.session.tabSwitchCount) || 0)
              };
            });
          } else {
            setExamState(prev => ({ ...prev, examSessionId: data.session.examSessionId }));
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [view, selectedTestId, currentUser?.username, currentUser?.role, suspendExamAntiCheatForExit]);

  // RAM-only Live Exam Monitor Heartbeat (ONLY active for Mock Test 300k / enableLiveMonitor === true)
  useEffect(() => {
    const shouldSendLiveHeartbeat = Boolean(
      view === 'EXAM_MODE' &&
      selectedTestId &&
      currentUser?.username &&
      currentUser?.role !== 'teacher' &&
      activeExamCfgForAntiCheat.enableLiveMonitor
    );
    if (!shouldSendLiveHeartbeat) return undefined;

    let cancelled = false;
    const sendHeartbeat = () => {
      if (cancelled) return;
      const snap = examDraftSnapshotRef.current;
      const st = snap?.testId === selectedTestId && snap?.examState ? snap.examState : null;
      const sess = activeExamSessionRef.current;
      const payload = {
        examSessionId: sess?.examSessionId || st?.examSessionId || '',
        testId: selectedTestId,
        currentSkill: st?.skill || 'listening',
        remainingSeconds: Math.max(0, Math.floor(Number(st?.timeRemaining) || 0)),
        draftSnapshot: st
          ? {
              answers: st.answers || {},
              skill: st.skill || 'listening',
              sectionIdx: st.sectionIdx || 0,
              readingPassageIdx: st.readingPassageIdx || 0,
              listeningTrackIdx: st.listeningTrackIdx || 0,
              writingTaskIdx: st.writingTaskIdx || 0,
              timeRemaining: Math.max(0, Math.floor(Number(st.timeRemaining) || 0)),
              accumulatedSeconds: Math.max(0, Math.floor(Number(st.accumulatedSeconds) || 0)),
              startedAtMs: st.startedAtMs || 0,
              startedAt: st.startedAt || ''
            }
          : null
      };
      fetch('/api/sync/exam/session/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(async res => {
          if (cancelled) return;
          if (res.status === 403) {
            const data = await res.json().catch(() => ({}));
            if (data?.code === 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE') {
              activeExamSessionRef.current = null;
              suspendExamAntiCheatForExit();
              exitExamFullscreen();
              setSelectedTestId(null);
              setView('HOME');
              showToast(data?.error || 'Phiên thi đã được chuyển sang thiết bị khác.', 'error');
            }
          }
        })
        .catch(() => {});
    };

    const initialTimer = setTimeout(sendHeartbeat, 3000);
    const intervalTimer = setInterval(sendHeartbeat, 18000);
    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, [view, selectedTestId, currentUser?.username, currentUser?.role, activeExamCfgForAntiCheat.enableLiveMonitor, suspendExamAntiCheatForExit]);

  const examAutoAdvanceHandledRef = useRef(null);
  const autoAdvanceFnRef = useRef(null);
  const examSubmitLockRef = useRef(false);
  const redeemCreditLockRef = useRef(false);
  const saveBuilderLockRef = useRef(false);

  // Exam Countdown Timer (wall-clock based: accurately elapses time even if the tab is throttled or switched)
  useEffect(() => {
    if (view !== 'EXAM_MODE') return;

    let lastTickMs = Date.now();

    const syncElapsed = () => {
      const now = Date.now();
      const elapsedSec = Math.floor((now - lastTickMs) / 1000);
      if (elapsedSec >= 1) {
        lastTickMs += elapsedSec * 1000;
        setExamState(prev => {
          const currentRem = Number(prev.timeRemaining) || 0;
          if (currentRem <= 0) return prev;
          const nextRem = Math.max(0, currentRem - elapsedSec);
          return {
            ...prev,
            timeRemaining: nextRem
          };
        });
      }
    };

    const timer = setInterval(syncElapsed, 1000);

    const handleVisibilityOrFocus = () => {
      syncElapsed();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [view]);

  useEffect(() => {
    if (view !== 'EXAM_MODE' || examState.timeRemaining > 0) return;
    const key = `${selectedTestId}:${examState.sectionIdx}`;
    if (examAutoAdvanceHandledRef.current === key) return;
    examAutoAdvanceHandledRef.current = key;
    autoAdvanceFnRef.current?.();
  }, [view, examState.timeRemaining, examState.sectionIdx, selectedTestId]);

  // ==========================================
  // AUTHENTICATION HANDLERS
  // ==========================================
  const handleSelectRememberedLogin = (entry) => {
    if (!entry) return;
    setAuthError('');
    setRememberPassword(true);
    setAuthForm({
      username: entry.username || '',
      password: entry.password || '',
      fullName: ''
    });
  };

  const handleRemoveRememberedLogin = (targetUsername) => {
    const cleanTarget = String(targetUsername || '').toLowerCase();
    setRememberedLogins(prev => {
      const filtered = prev.filter(item => item.username.toLowerCase() !== cleanTarget);
      persistRememberedLogins(filtered);
      return filtered;
    });
    if (authForm.username.trim().replace(/^@+/, '').toLowerCase() === cleanTarget) {
      setAuthForm(prev => ({ ...prev, password: '' }));
    }
  };

  const handleSyncAuthenticatedUser = (nextUser, nextSnap) => {
    if (nextUser && typeof nextUser === 'object') {
      const cleanUser = normalizeBrandTeacherUser(nextUser);
      const targetKey = String(cleanUser.username || '').toLowerCase();
      currentUserRef.current = cleanUser;
      setCurrentUser(prev => {
        const mergedAck =
          Array.isArray(prev?.acknowledgedTitleIds) || Array.isArray(cleanUser.acknowledgedTitleIds)
            ? Array.from(new Set([...(prev?.acknowledgedTitleIds || []), ...(cleanUser.acknowledgedTitleIds || [])]))
            : undefined;
        return {
          ...(prev || {}),
          ...cleanUser,
          ...(mergedAck ? { acknowledgedTitleIds: mergedAck } : {})
        };
      });
      setUsersDb(prev => {
        const prevMap = prev && typeof prev === 'object' ? prev : {};
        const matchedKey =
          Object.keys(prevMap).find(k => k.toLowerCase() === targetKey) || cleanUser.username;
        return {
          ...prevMap,
          [matchedKey]: {
            ...(prevMap[matchedKey] || {}),
            ...cleanUser
          }
        };
      });
    }
    if (nextSnap && typeof nextSnap === 'object') {
      applyRemoteSnapshotData.current?.(nextSnap);
    }
  };

  const handleSyncRememberedPassword = (targetUsername, nextPassword, nextSnap, nextUser) => {
    const cleanTarget = String(targetUsername || '').trim().replace(/^@+/, '').toLowerCase();
    const cleanPass = String(nextPassword || '');
    if (cleanTarget && cleanPass) {
      setRememberedLogins(prev => {
        const exists = prev.some(item => String(item.username || '').toLowerCase() === cleanTarget);
        if (!exists) return prev;
        const nextList = prev.map(item =>
          String(item.username || '').toLowerCase() === cleanTarget
            ? { ...item, password: cleanPass }
            : item
        );
        persistRememberedLogins(nextList);
        return nextList;
      });
      setUsersDb(prev => {
        const prevMap = prev && typeof prev === 'object' ? prev : {};
        const matchedKey = Object.keys(prevMap).find(k => k.toLowerCase() === cleanTarget);
        if (!matchedKey) return prevMap;
        return {
          ...prevMap,
          [matchedKey]: {
            ...prevMap[matchedKey],
            pass: cleanPass
          }
        };
      });
      setAuthForm(prev => {
        const formUname = String(prev.username || '').trim().replace(/^@+/, '').toLowerCase();
        if (formUname === cleanTarget) {
          return { ...prev, password: cleanPass };
        }
        return prev;
      });
    }
    if (nextUser || nextSnap) {
      handleSyncAuthenticatedUser(nextUser, nextSnap);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (authSubmittingRef.current) return;
    setAuthError('');

    const uname = authForm.username.trim().replace(/^@+/, '');
    const pass = authForm.password.trim();

    if (!uname || !pass) {
      setAuthError('Vui lòng nhập đầy đủ tên tài khoản và mật khẩu!');
      return;
    }

    authSubmittingRef.current = true;
    setAuthLoading(true);
    setAuthLoadingStage('authenticating');

    try {
      authEpochRef.current += 1;
      let serverResponded = false;
      let loggedInUser = null;
      let loginSnap = null;
      try {
        const res = await fetch('/api/sync/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: uname, password: pass })
        });
        serverResponded = true;
        serverSyncConnectedRef.current = true;
        setServerSyncConnected(true);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.user) {
          const usedStaleRemembered =
            res.status === 401 &&
            rememberedLogins.some(
              item => item.username.toLowerCase() === uname.toLowerCase() && item.password === pass
            );
          setAuthError(
            usedStaleRemembered
              ? 'Mật khẩu đã lưu trên máy không khớp với mật khẩu hiện tại trên server (mật khẩu có thể đã được đổi hoặc server vừa khởi tạo lại). Vui lòng nhập mật khẩu hiện tại.'
              : (data?.error || 'Sai tên đăng nhập hoặc mật khẩu! Lưu ý: tài khoản do Giáo viên tạo và cấp.')
          );
          return;
        }
        setAuthLoadingStage('syncing');
        authEpochRef.current += 1;
        bootSessionCheckedRef.current = true;
        resetSyncVersionRefs();
        loggedInUser = normalizeBrandTeacherUser(data.user);
        loginSnap = data.snapshot || null;
        if (data.activeExamSession?.examSessionId) {
          activeExamSessionRef.current = data.activeExamSession;
        }
        if (data.snapshot) {
          applyRemoteSnapshotData.current?.(data.snapshot);
        }
      } catch (_offlineErr) {
        serverSyncConnectedRef.current = false;
        setServerSyncConnected(false);
      }

      if (!serverResponded) {
        const matchedOfflineKey = usersDb[uname]
          ? uname
          : Object.keys(usersDb || {}).find(k => k.toLowerCase() === uname.toLowerCase());
        const localUser = matchedOfflineKey ? usersDb[matchedOfflineKey] : null;
        if (!localUser || localUser.pass !== pass) {
          setAuthError('Sai tên đăng nhập hoặc mật khẩu! Lưu ý: tài khoản do Giáo viên tạo và cấp.');
          return;
        }
        setAuthLoadingStage('syncing');
        authEpochRef.current += 1;
        loggedInUser = normalizeBrandTeacherUser(localUser);
      }

      setRememberedLogins(prev => {
        const withoutCurr = prev.filter(
          item => item.username.toLowerCase() !== loggedInUser.username.toLowerCase()
        );
        const nextList = rememberPassword
          ? [
              {
                username: loggedInUser.username,
                password: pass,
                name: loggedInUser.name || loggedInUser.username,
                role: loggedInUser.isSuperAdmin ? 'admin' : (loggedInUser.role || 'student'),
                savedAt: Date.now()
              },
              ...withoutCurr
            ].slice(0, 5)
          : withoutCurr;
        persistRememberedLogins(nextList);
        return nextList;
      });

      clearNavSession();
      setSelectedTestId(null);
      setSelectedAttemptId(null);
      setSelectedProfileStudent(null);
      resetActiveGameSession();
      currentUserRef.current = loggedInUser;
      const localSeen = loadLocalSeenTitles(loggedInUser.username);
      if (localSeen.hasBaseline) {
        setLocalSeenTitlesMap(prev => ({ ...prev, [loggedInUser.username.toLowerCase()]: localSeen.ids }));
      }
      setCurrentUser(loggedInUser);
      setSyncHydrated(true);
      if (loggedInUser.role === 'teacher') {
        setView('TEACHER_DASHBOARD');
        showToast(
          loggedInUser.isSuperAdmin
            ? `Xin chào Quản Trị Hệ Thống (${loggedInUser.name || loggedInUser.username})!`
            : `Xin chào Giáo viên ${loggedInUser.name}! Đã chuyển sang Trung tâm Quản trị.`
        );
      } else {
        setView('HOME');
        const pendingAttempt = loadPendingExamSubmit(loggedInUser.username);
        const alreadySavedOnServer = Boolean(
          pendingAttempt &&
            Array.isArray(loginSnap?.attempts) &&
            loginSnap.attempts.some(a => a?.id === pendingAttempt.id)
        );
        if (pendingAttempt && alreadySavedOnServer) {
          clearPendingExamSubmit(loggedInUser.username, pendingAttempt.id);
          clearExamDraft(loggedInUser.username, pendingAttempt.testId);
        } else if (pendingAttempt && serverResponded) {
          const hydratedAttempt = {
            ...pendingAttempt,
            examUnlockToken: pendingAttempt.examUnlockToken || examUnlockTokens[pendingAttempt.testId] || undefined
          };
          const pendingSnap = await dispatchSyncAction('UPSERT_ATTEMPT', { attempt: hydratedAttempt });
          if (pendingSnap) {
            clearPendingExamSubmit(loggedInUser.username, hydratedAttempt.id);
            clearExamDraft(loggedInUser.username, hydratedAttempt.testId);
            if (!Array.isArray(pendingSnap.attempts) || !pendingSnap.attempts.some(a => a?.id === hydratedAttempt.id)) {
              setAttempts(prev => (prev.some(a => a.id === hydratedAttempt.id) ? prev : [hydratedAttempt, ...prev]));
            }
            setSelectedAttemptId(hydratedAttempt.id);
            setResultReviewTab(
              hydratedAttempt.testMode === 'single_skill' && hydratedAttempt.focusSkill
                ? hydratedAttempt.focusSkill
                : 'listening'
            );
            setPreviousView(hydratedAttempt.testMode === 'single_skill' ? 'SKILL_HUB' : 'HOME');
            setView('RESULT_VIEW');
            showToast('Đã tự động nộp bài làm trước đó của bạn thành công!');
            return;
          }
          if (lastSyncRejectionStatusRef.current === 403 && lastSyncRejectionCodeRef.current === 'EXAM_PASSWORD_REQUIRED') {
            setExamPasswordModal({
              testId: hydratedAttempt.testId,
              testTitle: hydratedAttempt.testTitle || 'Phòng Thi Thực Chiến',
              partMode: 'full',
              password: '',
              error: '',
              verifying: false,
              pendingAttempt: hydratedAttempt
            });
            showToast('Vui lòng nhập lại mật khẩu phòng thi để hoàn tất nộp bài vừa lưu!', 'info');
            return;
          }
          if (lastSyncRejectionStatusRef.current >= 400 && lastSyncRejectionStatusRef.current < 500) {
            clearPendingExamSubmit(loggedInUser.username, hydratedAttempt.id);
          }
        }
        showToast(`Chào mừng trở lại, ${loggedInUser.name}!`);
        try {
          sessionStorage.setItem(`ielts_real_exam_pricing_shown_${loggedInUser.username.toLowerCase()}`, '1');
        } catch {}
        setShowVipPromoModal(false);
        setShowRealExamPricingModal(true);
      }
    } finally {
      authSubmittingRef.current = false;
      setAuthLoading(false);
      setAuthLoadingStage('');
    }
  };

  const handleGuestRegistered = (data) => {
    if (!data?.user) return;
    authEpochRef.current += 1;
    bootSessionCheckedRef.current = true;
    resetSyncVersionRefs();
    const guestUser = normalizeBrandTeacherUser(data.user);
    if (data.snapshot) {
      applyRemoteSnapshotData.current?.(data.snapshot);
    }
    clearNavSession();
    setSelectedTestId(null);
    setSelectedAttemptId(null);
    setSelectedProfileStudent(null);
    resetActiveGameSession();
    currentUserRef.current = guestUser;
    setCurrentUser(guestUser);
    setSyncHydrated(true);
    setView('HOME');
    setShowVipPromoModal(false);
    setShowRealExamPricingModal(true);
    showToast(`Chào mừng Tài khoản Khách ${guestUser.name || guestUser.username}! Bạn có thể chọn mua Đề Thực Chiến & Mock Test ngay.`);
  };

  const handleSaveSpeakingForecast = (nextBank) => {
    const normalized = normalizeSpeakingForecastBank(nextBank);
    setSpeakingForecast(normalized);
    dispatchSyncAction('UPSERT_SPEAKING_FORECAST', { bank: normalized });
  };

  const handleRenameDailyFolder = async ({ folderId = '', label = '', subCategory = '', oldFolderName = '', newFolderName = '', testIds = [] } = {}) => {
    if (folderId) {
      const cleanLabel = String(label || '').trim().slice(0, 100);
      setDailyFolderLabels(prev => {
        const next = { ...(prev || {}) };
        if (cleanLabel) next[folderId] = cleanLabel;
        else delete next[folderId];
        return next;
      });
      await dispatchSyncAction('RENAME_DAILY_FOLDER', { folderId, label: cleanLabel });
      showToast(cleanLabel ? `Đã đổi tên thư mục thành "${cleanLabel}"!` : 'Đã khôi phục tên thư mục mặc định!');
      return true;
    }

    const cleanNew = String(newFolderName || '').trim().slice(0, 100);
    const oldNorm = String(oldFolderName || '').trim().normalize('NFKC').toLocaleLowerCase();
    const idSet = new Set((Array.isArray(testIds) ? testIds : []).filter(Boolean));
    setTests(prev =>
      prev.map(t => {
        const cfg = t?.examConfig || {};
        const matchId = idSet.size > 0 && idSet.has(t.id);
        const matchSub =
          Boolean(subCategory) &&
          String(cfg.dailySubCategory || '') === subCategory &&
          String(cfg.dailyFolderName || '').trim().normalize('NFKC').toLocaleLowerCase() === oldNorm;
        if (!matchId && !matchSub) return t;
        return {
          ...t,
          examConfig: { ...cfg, dailyFolderName: cleanNew }
        };
      })
    );
    await dispatchSyncAction('RENAME_DAILY_FOLDER', {
      subCategory,
      oldFolderName,
      newFolderName: cleanNew,
      testIds: Array.from(idSet)
    });
    showToast(cleanNew ? `Đã đổi tên thư mục con thành "${cleanNew}"!` : 'Đã bỏ tên thư mục con!');
    return true;
  };

  const handleUpsertDailyFolder = async ({ id = '', tabKey = '', parentId, name = '', moveParent = false } = {}) => {
    const cleanName = String(name || '').trim().slice(0, 100);
    const cleanTab = String(tabKey || '').trim();
    if (!cleanName || !cleanTab) return null;
    const isExisting = Boolean(String(id || '').trim());
    const folderId = String(id || '').trim() || `df_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const hasParentUpdate = Boolean(moveParent) || (!isExisting && parentId !== undefined);
    const cleanParent = String(parentId || '').trim();
    setDailyCustomFolders(prev => {
      const list = Array.isArray(prev) ? prev : [];
      const idx = list.findIndex(f => f?.id === folderId);
      if (idx >= 0) {
        return list.map(f =>
          f?.id === folderId
            ? {
                ...f,
                name: cleanName,
                ...(moveParent ? { parentId: cleanParent } : {})
              }
            : f
        );
      }
      return [...list, { id: folderId, tabKey: cleanTab, parentId: cleanParent, name: cleanName, createdAt: Date.now() }];
    });
    const payload = {
      id: folderId,
      tabKey: cleanTab,
      name: cleanName,
      ...(hasParentUpdate ? { parentId: cleanParent, ...(moveParent ? { moveParent: true } : {}) } : {})
    };
    await dispatchSyncAction('UPSERT_DAILY_FOLDER', payload);
    showToast(
      moveParent
        ? `Đã di chuyển thư mục "${cleanName}"!`
        : isExisting
        ? `Đã đổi tên thư mục thành "${cleanName}"!`
        : `Đã tạo thư mục "${cleanName}"!`
    );
    return folderId;
  };

  const handleDeleteDailyFolder = async (folderId) => {
    const targetId = String(folderId || '').trim();
    if (!targetId) return false;
    const target = dailyCustomFolders.find(f => f?.id === targetId);
    const fallbackParent = String(target?.parentId || '').trim();
    const parentIsCustom = dailyCustomFolders.some(f => f?.id === fallbackParent);
    setDailyCustomFolders(prev =>
      (Array.isArray(prev) ? prev : [])
        .filter(f => f?.id !== targetId)
        .map(f => (f?.parentId === targetId ? { ...f, parentId: fallbackParent } : f))
    );
    setTests(prev =>
      prev.map(t => {
        const curCustom = String(t?.dailyCustomFolderId || t?.examConfig?.dailyCustomFolderId || '').trim();
        if (curCustom !== targetId) return t;
        const nextCustom = parentIsCustom ? fallbackParent : '';
        return {
          ...t,
          dailyCustomFolderId: nextCustom,
          ...(t.examConfig ? { examConfig: { ...t.examConfig, dailyCustomFolderId: nextCustom } } : {})
        };
      })
    );
    await dispatchSyncAction('DELETE_DAILY_FOLDER', { id: targetId });
    showToast(`Đã xóa thư mục "${target?.name || 'thư mục'}" (các bài tập bên trong được giữ nguyên)!`);
    return true;
  };

  const handleMoveTestsToDailyFolder = async ({ testIds = [], customFolderId = '', subCategory = '', targetLabel = '' } = {}) => {
    const cleanIds = Array.from(new Set((Array.isArray(testIds) ? testIds : []).map(id => String(id || '').trim()).filter(Boolean)));
    if (cleanIds.length === 0) return false;
    const cleanCustom = String(customFolderId || '').trim();
    const cleanSub = String(subCategory || '').trim();
    const idSet = new Set(cleanIds);
    setTests(prev =>
      prev.map(t => {
        if (!idSet.has(t.id)) return t;
        return {
          ...t,
          dailyCustomFolderId: cleanCustom,
          ...(cleanSub ? { dailySubCategory: cleanSub } : {}),
          ...(t.examConfig
            ? {
                examConfig: {
                  ...t.examConfig,
                  dailyCustomFolderId: cleanCustom,
                  ...(cleanSub ? { dailySubCategory: cleanSub } : {})
                }
              }
            : {})
        };
      })
    );
    await dispatchSyncAction('MOVE_TESTS_TO_DAILY_FOLDER', {
      testIds: cleanIds,
      customFolderId: cleanCustom,
      subCategory: cleanSub
    });
    showToast(`Đã chuyển ${cleanIds.length} bài tập vào "${targetLabel || 'thư mục mới'}"!`);
    return true;
  };

  const handleStartSpeakingPracticeTest = (practiceTestObj, partMode = 'full') => {
    if (!practiceTestObj) return;
    if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(view)) {
      setPreviousView(view);
    }
    setTransientSpeakingTest(practiceTestObj);
    setSelectedTestId(practiceTestObj.id);
    setSpeakingPartMode(partMode || 'full');
    setView('SPEAKING_MODE');
  };

  const handleLogout = () => {
    const prevUsername = currentUserRef.current?.username || currentUser?.username || '';
    if (prevUsername) {
      try {
        sessionStorage.removeItem(`ielts_vip_promo_shown_${prevUsername.toLowerCase()}`);
        sessionStorage.removeItem(`ielts_real_exam_pricing_shown_${prevUsername.toLowerCase()}`);
      } catch {}
    }
    setShowVipPromoModal(false);
    setShowRealExamPricingModal(false);
    authEpochRef.current += 1;
    resetSyncVersionRefs();
    lastBootIdRef.current = '';
    fetch('/api/sync/auth/logout', { method: 'POST', keepalive: true }).catch(() => {});
    try {
      syncChannelRef.current?.postMessage({ type: 'AUTH_LOGOUT', username: prevUsername });
    } catch (_err) {}
    if (examAudioRef.current) {
      examAudioRef.current.pause();
      examAudioRef.current = null;
    }
    stopEnglishTts();
    clearBuilderDraft(currentUser?.username);
    clearNavSession();
    setSelectedTestId(null);
    setSelectedAttemptId(null);
    setSelectedProfileStudent(null);
    resetActiveGameSession(prevUsername);
    setSupportAdminProfile(null);
    setAdminFeedbacks([]);
    setDeletedTests([]);
    setAdminAuditLogs([]);
    setVouchers([]);
    seenNotifIdsRef.current = null;
    setNotifications([]);
    setSentNotifications([]);
    setAdminPaymentHistory([]);
    setMyPaymentTransactions([]);
    setCustomTitles([]);
    setSpeakingUnlockTokens({});
    setExamUnlockTokens({});
    setExamPasswordModal(null);
    setAdminTitleModalState({ isOpen: false, targetUsername: null });
    setFocusedTestId(null);
    setAccountSecurityTab(null);
    setShowMailConfigModal(false);
    setShowPaymentConfigModal(false);
    setPaymentConfig(null);
    setEssayTownStudentAccess(false);
    setGamePracticeLeaderboard([]);
    setDailyRankTitles(null);
    setIsPracticeGameSession(false);
    setSyncHydrated(false);
    titleBaselinePersistedRef.current = '';
    serverBonusTotalRef.current = 0;
    currentUserRef.current = null;
    setCurrentUser(null);
    setView('AUTH');
    const savedList = loadRememberedLogins();
    const matchedSaved = prevUsername
      ? savedList.find(item => item.username.toLowerCase() === prevUsername.toLowerCase()) || savedList[0]
      : savedList[0];
    if (rememberPassword && matchedSaved) {
      setAuthForm({ username: matchedSaved.username, password: matchedSaved.password, fullName: '' });
    } else {
      setAuthForm({ username: '', password: '', fullName: '' });
    }
    setAuthError('');
  };

  // ==========================================
  // EXAM HANDLERS
  // ==========================================
  const stopExamAudio = () => {
    examAudioSessionIdRef.current += 1;
    if (examAudioRef.current) {
      const prevAudio = examAudioRef.current;
      prevAudio.onloadedmetadata = null;
      prevAudio.ontimeupdate = null;
      prevAudio.onplaying = null;
      prevAudio.onended = null;
      prevAudio.onerror = null;
      try {
        prevAudio.pause();
        prevAudio.removeAttribute('src');
        prevAudio.load();
      } catch (_err) {}
      examAudioRef.current = null;
    }
    stopEnglishTts();
    setIsPlayingAudio(false);
    setPlayingAudioKey(null);
    setAudioProgress({ currentTime: 0, duration: 0 });
  };

  const startExam = async (testId, partModeOverride = 'full', unlockTokenOverride = '', overrideTest = null) => {
    const test = (overrideTest && overrideTest.id === testId ? overrideTest : null) || tests.find(t => t.id === testId);
    if (!test) return;

    const cfg = normalizeExamConfig(test);
    if (cfg.visibility === 'private' && currentUser?.role !== 'teacher') {
      showToast('Đề thi này đang ở chế độ riêng tư (Giáo viên chưa công khai).');
      return;
    }
    if (!canUserAccessTest(test, classesDb, currentUser)) {
      showToast('Đề / bài tập này chỉ giao riêng cho các lớp học được chỉ định.', 'error');
      return;
    }

    const serverNowMs = Date.now() + serverClockOffsetMsRef.current;
    const schedule = evaluateTestSchedule(cfg, serverNowMs);
    if (currentUser?.role !== 'teacher' && schedule.lockedBySchedule) {
      if (schedule.notYetOpen) {
        showToast(`Bài làm này chưa đến giờ mở (Mở lúc ${formatViDateTime(schedule.openAt)}).`, 'error');
      } else {
        showToast(`Bài làm này đã hết hạn nộp lúc ${formatViDateTime(schedule.dueAt)}!`, 'error');
      }
      return;
    }

    if (currentUser?.role !== 'teacher' && cfg.testMode !== 'single_skill') {
      const testPrice = getTestPurchasePriceVnd(test, paymentConfig);
      if (testPrice > 0 && !hasTestPurchaseAccess(currentUser, test)) {
        const isPeriodicMock = cfg.examCategory === 'periodic_mock' || testPrice >= 300000;
        showToast(
          isPeriodicMock
            ? `Mock Test Định Kỳ "${test.title}" có chi phí test ${testPrice.toLocaleString('vi-VN')}đ (1 lượt thi thật).`
            : `Đề "${test.title}" tính ${testPrice.toLocaleString('vi-VN')}đ / 1 lượt thi mới (có thể thi lại nhiều lần theo từng lượt hoặc dùng Combo).`,
          'info'
        );
        openGlobalCheckoutModal({
          itemType: 'test',
          itemId: test.id,
          itemLabel: test.title,
          itemPrice: testPrice
        });
        return;
      }
    }

    const isPerAttemptMock = isPerAttemptPaidTest(test, paymentConfig);
    const effectiveMaxAttempts =
      cfg.testMode !== 'single_skill' && !isPerAttemptMock
        ? (cfg.maxAttempts > 0 ? cfg.maxAttempts : 1)
        : isPerAttemptMock
        ? 0
        : cfg.maxAttempts;
    if (currentUser?.role !== 'teacher' && effectiveMaxAttempts > 0) {
      const usedCount = attempts.filter(
        a => (a.studentId === currentUser?.username || a.studentUsername === currentUser?.username) && a.testId === testId
      ).length;
      if (usedCount >= effectiveMaxAttempts) {
        showToast(`Đề thi thật chỉ được làm tối đa ${effectiveMaxAttempts} lượt - bạn đã hoàn thành lượt thi này!`);
        return;
      }
    }

    const activeUnlockToken = unlockTokenOverride || examUnlockTokens[testId] || '';
    if (
      currentUser?.role !== 'teacher' &&
      cfg.focusSkill !== 'speaking' &&
      (cfg.hasExamPassword || cfg.examPassword) &&
      !activeUnlockToken
    ) {
      setExamPasswordModal({
        testId,
        testTitle: test.title,
        partMode: partModeOverride || 'full',
        password: '',
        error: '',
        verifying: false
      });
      return;
    }

    if (cfg.testMode === 'single_skill' && cfg.focusSkill === 'speaking') {
      examAutoAdvanceHandledRef.current = null;
      examSubmitLockRef.current = false;
      stopExamAudio();
      setShowSubmitConfirmModal(false);
      setSelectedTestId(testId);
      if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(view)) {
        setPreviousView(view);
      }
      setSpeakingPartMode(partModeOverride || 'full');
      setView('SPEAKING_MODE');
      return;
    }

    // Start or resume authoritative server-side exam session (RAM-only on server; enforces Mock Test 300k device lock)
    let serverSession = null;
    if (currentUser?.username && currentUser?.role !== 'teacher') {
      try {
        const sessRes = await fetch('/api/sync/exam/session/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            testId,
            currentSkill: cfg.order?.[0] || 'listening'
          })
        });
        const sessData = await sessRes.json().catch(() => ({}));
        if (!sessRes.ok || !sessData?.ok) {
          if (sessData?.code === 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE' || sessData?.code === 'ACCOUNT_SUSPENDED') {
            showToast(sessData?.error || 'Không thể vào phòng thi lúc này.', 'error');
            return;
          }
        } else if (sessData.session) {
          serverSession = sessData.session;
          activeExamSessionRef.current = serverSession;
        }
      } catch (_sessErr) {
        // Allow graceful fallback if temporarily offline
      }
    }

    examAutoAdvanceHandledRef.current = null;
    examSubmitLockRef.current = false;
    stopExamAudio();
    setShowSubmitConfirmModal(false);
    setSelectedTestId(testId);
    if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(view)) {
      setPreviousView(view);
    }

    const restoredDraft = loadExamDraft(currentUser?.username, testId, tests);
    const ramDraft = serverSession?.draftSnapshot && typeof serverSession.draftSnapshot === 'object'
      ? serverSession.draftSnapshot
      : null;
    if (restoredDraft) {
      setExamState({
        ...restoredDraft,
        examSessionId: serverSession?.examSessionId || restoredDraft.examSessionId || '',
        startedAtMs: serverSession?.serverStartedAtMs || restoredDraft.startedAtMs || serverNowMs,
        startedAt: restoredDraft.startedAt || formatViDateTime(serverSession?.serverStartedAtMs || restoredDraft.startedAtMs || serverNowMs),
        antiCheatLogs:
          Array.isArray(serverSession?.violations) && serverSession.violations.length > (restoredDraft.antiCheatLogs?.length || 0)
            ? serverSession.violations
            : (restoredDraft.antiCheatLogs || []),
        tabSwitchCount: Math.max(Number(restoredDraft.tabSwitchCount) || 0, Number(serverSession?.tabSwitchCount) || 0)
      });
      showToast('Đã tự động khôi phục bài làm dở trước đó của bạn!', 'info');
    } else if (ramDraft) {
      const baseInit = buildInitialExamState(test);
      setExamState({
        ...baseInit,
        ...ramDraft,
        examSessionId: serverSession?.examSessionId || '',
        startedAtMs: serverSession?.serverStartedAtMs || ramDraft.startedAtMs || serverNowMs,
        startedAt: ramDraft.startedAt || formatViDateTime(serverSession?.serverStartedAtMs || serverNowMs),
        antiCheatLogs: Array.isArray(serverSession?.violations) ? serverSession.violations : [],
        tabSwitchCount: Number(serverSession?.tabSwitchCount) || 0
      });
      showToast('Đã khôi phục phiên thi & bản nháp từ máy chủ (chuyển máy thành công)!', 'info');
    } else {
      setExamState({
        ...buildInitialExamState(test),
        examSessionId: serverSession?.examSessionId || '',
        startedAtMs: serverSession?.serverStartedAtMs || serverNowMs,
        startedAt: formatViDateTime(serverSession?.serverStartedAtMs || serverNowMs),
        accumulatedSeconds: 0,
        antiCheatLogs: Array.isArray(serverSession?.violations) ? serverSession.violations : [],
        tabSwitchCount: Number(serverSession?.tabSwitchCount) || 0
      });
    }
    setProctorWarningModal(null);
    writingForensicRef.current = null;
    if (!restoredDraft && !ramDraft && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(
          `ielts_writing_forensic_v1:${String(currentUser?.username || 'anon').toLowerCase()}:${String(testId || '')}`
        );
      } catch {}
    }
    speakingBlobsRef.current = {};
    if (cfg.antiCheatEnabled && currentUser?.role !== 'teacher') {
      resumeExamAntiCheatAfterCancel();
      requestExamFullscreen();
    }
    // If a Listening exam currently has no audio URL in client state (e.g. teacher just attached MP3),
    // trigger a throttled conditional (ETag/304) catalog refresh so it never wastes egress when unchanged.
    if (cfg.order.includes('listening')) {
      const initialTrackIdx = restoredDraft?.listeningTrackIdx || 0;
      const initialResolvedAudio = resolveListeningTrackAudio(test.listening, initialTrackIdx);
      const lastCheckMs = Number(missingAudioCatalogCheckRef.current?.[test.id]) || 0;
      if (!initialResolvedAudio.audioUrl && Date.now() - lastCheckMs > 30_000) {
        missingAudioCatalogCheckRef.current[test.id] = Date.now();
        pullServerSyncState(false, 'catalog').catch(() => {});
      }
    }
    setView('EXAM_MODE');
  };

  const handleVerifyExamPasswordSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!examPasswordModal?.testId) return;
    const { testId, password, partMode, submitAfterUnlock, pendingAttempt } = examPasswordModal;
    const cleanPass = String(password || '').trim();
    if (!cleanPass) {
      setExamPasswordModal(prev => (prev ? { ...prev, error: 'Vui lòng nhập mật khẩu phòng thi do giáo viên cung cấp.' } : null));
      return;
    }
    setExamPasswordModal(prev => (prev ? { ...prev, verifying: true, error: '' } : null));
    try {
      const result = await verifyExamRoomPassword({ testId, password: cleanPass });
      const token = String(result?.examUnlockToken || result?.unlockToken || '');
      if (!token) {
        throw new Error('Không nhận được mã mở khóa phòng thi từ máy chủ.');
      }
      const unlockedTest = result?.test && result.test.id === testId ? result.test : null;
      if (unlockedTest) {
        skipNextTestsBroadcastRef.current = true;
        setTests(prev => prev.map(t => (t?.id === unlockedTest.id ? unlockedTest : t)));
      }
      setExamUnlockTokens(prev => ({ ...prev, [testId]: token }));
      setExamPasswordModal(null);
      if (pendingAttempt) {
        showToast('Mật khẩu chính xác! Đang hoàn tất nộp bài làm trước đó...');
        const unlockedAttempt = { ...pendingAttempt, examUnlockToken: token };
        const syncedSnap = await dispatchSyncAction('UPSERT_ATTEMPT', { attempt: unlockedAttempt });
        if (syncedSnap) {
          clearPendingExamSubmit(currentUser?.username, unlockedAttempt.id);
          clearExamDraft(currentUser?.username, unlockedAttempt.testId);
          if (!Array.isArray(syncedSnap.attempts) || !syncedSnap.attempts.some(a => a?.id === unlockedAttempt.id)) {
            setAttempts(prev => (prev.some(a => a.id === unlockedAttempt.id) ? prev : [unlockedAttempt, ...prev]));
          }
          setSelectedAttemptId(unlockedAttempt.id);
          setResultReviewTab(
            unlockedAttempt.testMode === 'single_skill' && unlockedAttempt.focusSkill
              ? unlockedAttempt.focusSkill
              : 'listening'
          );
          setPreviousView(unlockedAttempt.testMode === 'single_skill' ? 'SKILL_HUB' : 'HOME');
          setView('RESULT_VIEW');
          showToast('Đã nộp bài thành công!');
        }
        return;
      }
      if (submitAfterUnlock) {
        showToast('Mật khẩu chính xác! Đang tự động nộp bài của bạn...');
        await handleFinalExamSubmit(null, token);
        return;
      }
      showToast('Mật khẩu chính xác! Bắt đầu phòng thi thực chiến...');
      startExam(testId, partMode || 'full', token, unlockedTest);
    } catch (err) {
      setExamPasswordModal(prev =>
        prev ? { ...prev, verifying: false, error: err?.message || 'Mật khẩu phòng thi không chính xác.' } : null
      );
    }
  };

  const handleExitExamMode = () => {
    const exitingTest = tests.find(t => t.id === selectedTestId);
    const isTeacher = currentUser?.role === 'teacher';
    if (!isTeacher && exitingTest && normalizeExamConfig(exitingTest).maxAttempts > 0) {
      showToast('Bài thi thật không cho phép tạm thoát khi chưa nộp bài!', 'error');
      return;
    }
    stopExamAudio();
    suspendExamAntiCheatForExit();
    exitExamFullscreen();
    setProctorWarningModal(null);
    writingForensicRef.current = null;
    setShowSubmitConfirmModal(false);
    const exitingTestId = selectedTestId;
    if (isTeacher && exitingTestId) {
      clearExamDraft(currentUser?.username, exitingTestId);
    }
    setSelectedTestId(null);
    const targetBack = ['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(previousView)
      ? previousView
      : (isTeacher ? 'TEACHER_DASHBOARD' : 'HOME');
    setView(targetBack);
    if (!isTeacher) {
      showToast('Đã lưu nháp bài làm! Bấm "Tiếp Tục Bài Đang Làm" để làm tiếp bất kỳ lúc nào.', 'info');
    }
  };

  const handlePlayListeningAudio = async (audioKey = undefined, transcript = '', customUrlOverride = undefined) => {
    if (listeningAudioPlayLockRef.current) return;
    listeningAudioPlayLockRef.current = true;
    try {
    const activeTest = tests.find(t => t.id === selectedTestId);
    const activeTrackIdx = Number(examState.listeningTrackIdx) || 0;
    const resolvedLocal = resolveListeningTrackAudio(activeTest?.listening, activeTrackIdx);
    let effectiveAudioKey = audioKey || resolvedLocal.audioKey || 'mainAudio';
    let effectiveTranscript = String(transcript || resolvedLocal.transcript || '').trim();
    let customAudioUrl = normalizePlayableAudioUrl(customUrlOverride) || resolvedLocal.audioUrl || '';

    const maxPlays = activeTest?.maxAudioPlays || 1;
    const currentPlays = examState.audioPlays?.[effectiveAudioKey] || 0;

    if (currentPlays >= maxPlays) {
      showToast(`Bạn đã dùng hết số lần nghe cho phép (${maxPlays} lần).`, 'info');
      return;
    }

    // If local state has no audio URL yet, do a throttled conditional (ETag/304) catalog pull
    let fetchedFreshAudio = false;
    if (!customAudioUrl && activeTest?.id) {
      const lastCheckMs = Number(missingAudioCatalogCheckRef.current?.[activeTest.id]) || 0;
      if (Date.now() - lastCheckMs > 30_000) {
        missingAudioCatalogCheckRef.current[activeTest.id] = Date.now();
        try {
          const freshSnap = await pullServerSyncState(false, 'catalog');
          const freshTest = Array.isArray(freshSnap?.tests)
            ? freshSnap.tests.find(t => t?.id === activeTest.id)
            : null;
          if (freshTest) {
            const freshResolved = resolveListeningTrackAudio(freshTest.listening, activeTrackIdx);
            if (freshResolved.audioUrl) {
              customAudioUrl = freshResolved.audioUrl;
              effectiveAudioKey = freshResolved.audioKey || effectiveAudioKey;
              effectiveTranscript = freshResolved.transcript || effectiveTranscript;
              fetchedFreshAudio = true;
            }
          }
        } catch (_err) {}
      }
    }

    const latestCurrentPlays = examState.audioPlays?.[effectiveAudioKey] || 0;
    if (latestCurrentPlays >= maxPlays) {
      showToast(`Bạn đã dùng hết số lần nghe cho phép (${maxPlays} lần).`, 'info');
      return;
    }

    if (!customAudioUrl && !effectiveTranscript) {
      showToast('Phần nghe này chưa có file âm thanh hoặc transcript. Vui lòng báo giáo viên kiểm tra lại đề.', 'error');
      return;
    }

    stopExamAudio();
    const sessionId = examAudioSessionIdRef.current;

    if (customAudioUrl) {
      let playbackStarted = false;
      let retriedOnce = false;
      let rolledBack = false;

      const rollbackPlayCount = () => {
        if (playbackStarted || rolledBack) return;
        rolledBack = true;
        setExamState(prev => {
          const curVal = Number(prev.audioPlays?.[effectiveAudioKey]) || 0;
          return {
            ...prev,
            audioPlays: {
              ...prev.audioPlays,
              [effectiveAudioKey]: Math.max(latestCurrentPlays, curVal - 1)
            }
          };
        });
      };

      setExamState(prev => ({
        ...prev,
        audioPlays: { ...prev.audioPlays, [effectiveAudioKey]: latestCurrentPlays + 1 }
      }));

      const startAudioAttempt = (srcUrl) => {
        if (examAudioSessionIdRef.current !== sessionId) return;
        try {
          const audio = new Audio(srcUrl);
          audio.preload = 'auto';
          examAudioRef.current = audio;
          setIsPlayingAudio(true);
          setPlayingAudioKey(effectiveAudioKey);
          setAudioProgress({ currentTime: 0, duration: 0 });

          audio.onplaying = () => {
            if (examAudioSessionIdRef.current !== sessionId) return;
            playbackStarted = true;
          };
          audio.onloadedmetadata = () => {
            if (examAudioSessionIdRef.current !== sessionId) return;
            setAudioProgress({
              currentTime: audio.currentTime || 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0
            });
          };
          audio.ontimeupdate = () => {
            if (examAudioSessionIdRef.current !== sessionId) return;
            if ((audio.currentTime || 0) > 0.25) playbackStarted = true;
            setAudioProgress({
              currentTime: audio.currentTime || 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0
            });
          };
          audio.onended = () => {
            if (examAudioSessionIdRef.current !== sessionId) return;
            setIsPlayingAudio(false);
            setPlayingAudioKey(null);
            setAudioProgress({ currentTime: 0, duration: 0 });
          };
          audio.onerror = () => {
            if (examAudioSessionIdRef.current !== sessionId) return;
            const canRetry = !playbackStarted && !retriedOnce && /^(?:https?:\/\/|\/api\/)/i.test(customAudioUrl);
            if (canRetry) {
              retriedOnce = true;
              const retrySep = customAudioUrl.includes('?') ? '&' : '?';
              startAudioAttempt(`${customAudioUrl}${retrySep}_r=${Date.now()}`);
              return;
            }
            setIsPlayingAudio(false);
            setPlayingAudioKey(null);
            setAudioProgress({ currentTime: 0, duration: 0 });
            rollbackPlayCount();
            showToast(
              playbackStarted
                ? 'Kết nối phát file âm thanh bị gián đoạn. Vui lòng kiểm tra mạng.'
                : 'Không thể tải hoặc phát file âm thanh này. Lượt nghe đã được hoàn lại — vui lòng bấm "Phát Audio" để thử lại.',
              'error'
            );
          };

          const playResult = audio.play();
          if (playResult && typeof playResult.then === 'function') {
            playResult.catch(err => {
              if (examAudioSessionIdRef.current !== sessionId) return;
              if (err?.name === 'AbortError') return;
              if (err?.name === 'NotAllowedError') {
                setIsPlayingAudio(false);
                setPlayingAudioKey(null);
                setAudioProgress({ currentTime: 0, duration: 0 });
                rollbackPlayCount();
                showToast(
                  fetchedFreshAudio
                    ? 'Đã tải mới file âm thanh — vui lòng bấm lại nút "Phát Audio" để bắt đầu nghe.'
                    : 'Trình duyệt tạm chặn tự phát âm thanh. Vui lòng bấm lại nút "Phát Audio".',
                  'info'
                );
              } else {
                const canRetry = !playbackStarted && !retriedOnce && /^(?:https?:\/\/|\/api\/)/i.test(customAudioUrl);
                if (canRetry) {
                  retriedOnce = true;
                  const retrySep = customAudioUrl.includes('?') ? '&' : '?';
                  startAudioAttempt(`${customAudioUrl}${retrySep}_r=${Date.now()}`);
                  return;
                }
                setIsPlayingAudio(false);
                setPlayingAudioKey(null);
                setAudioProgress({ currentTime: 0, duration: 0 });
                rollbackPlayCount();
                showToast(
                  'Không thể phát file âm thanh này. Lượt nghe đã được hoàn lại — vui lòng kiểm tra mạng hoặc bấm "Phát Audio" để thử lại.',
                  'error'
                );
              }
            });
          }
        } catch (_err) {
          if (examAudioSessionIdRef.current !== sessionId) return;
          setIsPlayingAudio(false);
          setPlayingAudioKey(null);
          setAudioProgress({ currentTime: 0, duration: 0 });
          rollbackPlayCount();
          showToast('Không thể phát file âm thanh này. Lượt nghe đã được hoàn lại — vui lòng thử lại.', 'error');
        }
      };

      startAudioAttempt(customAudioUrl);
      return;
    }

    setExamState(prev => ({
      ...prev,
      audioPlays: { ...prev.audioPlays, [effectiveAudioKey]: latestCurrentPlays + 1 }
    }));

    if (effectiveTranscript) {
      speakEnglishAudio({
        text: effectiveTranscript,
        lang: 'en-GB',
        rate: 0.92,
        preferServerTts: true,
        onStart: () => {
          if (examAudioSessionIdRef.current !== sessionId) return;
          setIsPlayingAudio(true);
          setPlayingAudioKey(effectiveAudioKey);
        },
        onEnd: () => {
          if (examAudioSessionIdRef.current !== sessionId) return;
          setIsPlayingAudio(false);
          setPlayingAudioKey(null);
        },
        onFail: () => {
          if (examAudioSessionIdRef.current !== sessionId) return;
          setIsPlayingAudio(false);
          setPlayingAudioKey(null);
          showToast('Không thể phát giọng đọc tiếng Anh lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.', 'error');
        }
      });
    } else {
      showToast('Phần nghe này chưa có file âm thanh hoặc transcript. Vui lòng báo giáo viên kiểm tra lại đề.', 'error');
    }
    } finally {
      listeningAudioPlayLockRef.current = false;
    }
  };

  const handleFinalExamSubmit = async (speakingRecordingsMap = null, examUnlockTokenOverride = '') => {
    if (examSubmitLockRef.current) return;
    const latestSnap = examDraftSnapshotRef.current;
    const activeExamState =
      latestSnap?.testId === selectedTestId && latestSnap?.examState ? latestSnap.examState : examState;
    const activeAnswers = activeExamState?.answers || {};
    const activeTest = tests.find(t => t.id === selectedTestId);
    if (!activeTest) return;
    examSubmitLockRef.current = true;
    stopExamAudio();
    // Suspend anti-cheat BEFORE any async upload / view switch so exiting fullscreen never triggers a false violation overlay
    suspendExamAntiCheatForExit();
    const cfg = normalizeExamConfig(activeTest);

    let listeningRaw = 0;
    const lQuestions = dedupeCrossScopeGhostQuestions(activeTest.listening?.questions || [], 'trackIdx');
    lQuestions.forEach(q => {
      listeningRaw += getObjectiveAnswerScore(q, activeAnswers[q.id], activeAnswers);
    });
    const listeningTotal = lQuestions.reduce((total, q) => total + getObjectiveAnswerMaxScore(q), 0);

    let readingRaw = 0;
    const rQuestions = dedupeCrossScopeGhostQuestions(activeTest.reading?.questions || [], 'passageIdx');
    rQuestions.forEach(q => {
      readingRaw += getObjectiveAnswerScore(q, activeAnswers[q.id], activeAnswers);
    });
    const readingTotal = rQuestions.reduce((total, q) => total + getObjectiveAnswerMaxScore(q), 0);

    const isDailyReadingSubmit = cfg.testMode === 'single_skill' && cfg.focusSkill === 'reading';
    const lBand = calculateAutoBand(listeningRaw, listeningTotal, 'listening');
    const rBand = isDailyReadingSubmit ? null : calculateAutoBand(readingRaw, readingTotal, 'reading');
    const isSingleObjective =
      cfg.testMode === 'single_skill' && (cfg.focusSkill === 'listening' || cfg.focusSkill === 'reading');
    const singleObjectiveBand =
      cfg.focusSkill === 'listening' ? lBand : null;

    const activeSkillTotalSecs = (cfg.durations[activeExamState.skill] || 15) * 60;
    const totalAllocatedSecs = (cfg.order || [activeExamState.skill]).reduce(
      (sum, sk) => sum + (cfg.durations[sk] || 15) * 60,
      0
    );
    const currentSectionElapsed = Math.max(0, activeSkillTotalSecs - (Number(activeExamState.timeRemaining) || 0));
    const timerDurationSeconds = Math.max(
      1,
      Math.round((Number(activeExamState.accumulatedSeconds) || 0) + currentSectionElapsed)
    );
    const submittedAtMs = Date.now() + serverClockOffsetMsRef.current;
    const startedAtMs = Number(activeExamState.startedAtMs) || Math.max(1, submittedAtMs - timerDurationSeconds * 1000);
    const wallClockSecs =
      activeExamState.startedAtMs && submittedAtMs > startedAtMs
        ? Math.round((submittedAtMs - startedAtMs) / 1000)
        : 0;
    // Safeguard against recovered drafts whose timer reset to full duration right before submit (e.g. 3s-8s on a 25m test)
    const durationSeconds =
      timerDurationSeconds < 15 && wallClockSecs >= 30 && wallClockSecs <= totalAllocatedSecs + 600
        ? Math.max(1, Math.min(wallClockSecs, totalAllocatedSecs))
        : timerDurationSeconds;
    const startedAt = activeExamState.startedAt || formatViDateTime(startedAtMs);
    const dueAtMs = cfg.dueAt ? Number(cfg.dueAt) : null;
    const timelinessStatus = cfg.scheduleMode === 'flexible' || !dueAtMs
      ? 'flexible'
      : submittedAtMs > dueAtMs
      ? 'late'
      : 'on_time';
    const lateByMinutes = timelinessStatus === 'late' && dueAtMs
      ? Math.max(1, Math.round((submittedAtMs - dueAtMs) / 60_000))
      : 0;

    const attemptId = createUniqueAttemptId('att', currentUser?.username);

    try {
      // Upload any integrated Section 4 Speaking recordings cleanly before persisting attempt
      const effectiveSpeakingRecordingsMap =
        speakingRecordingsMap && typeof speakingRecordingsMap === 'object'
          ? speakingRecordingsMap
          : activeExamState?.speakingRecordings && typeof activeExamState.speakingRecordings === 'object'
          ? activeExamState.speakingRecordings
          : null;
      const uploadedSpeakingRecordings = [];
      if (effectiveSpeakingRecordingsMap) {
        const entries = Object.values(effectiveSpeakingRecordingsMap).filter(Boolean);
        for (const rec of entries) {
          let finalAudioUrl = rec.audioUrl || '';
          let finalAudioId = String(rec.audioId || '');
          const recBlob = rec.blob || speakingBlobsRef.current?.[rec.questionId || ''] || null;
          if (!finalAudioUrl && recBlob) {
            try {
              const up = await uploadSpeakingRecording({
                blob: recBlob,
                audioId: finalAudioId || `sp4_${attemptId}_${rec.questionId || 'q'}`,
                mimeType: recBlob.type || 'audio/webm',
                attemptId,
                questionId: rec.questionId || ''
              });
              if (up?.audioUrl) finalAudioUrl = up.audioUrl;
              if (up?.audioId) finalAudioId = up.audioId;
            } catch (uploadErr) {
              console.warn('Upload integrated speaking audio skipped:', uploadErr?.message || uploadErr);
            }
          }
          uploadedSpeakingRecordings.push({
            questionId: String(rec.questionId || ''),
            part: Number(rec.part) || 1,
            prompt: String(rec.prompt || ''),
            audioId: finalAudioId,
            audioUrl: finalAudioUrl,
            transcript: String(rec.transcript || ''),
            durationSec: Math.max(0, Math.round(Number(rec.durationSec) || 0))
          });
        }
      }

      const isSingleMode = cfg.testMode === 'single_skill' && Boolean(cfg.focusSkill);
      const attemptScores = isSingleMode
        ? {
            ...(cfg.focusSkill === 'listening' ? { listening: { raw: listeningRaw, total: listeningTotal, band: lBand } } : {}),
            ...(cfg.focusSkill === 'reading' ? { reading: { raw: readingRaw, total: readingTotal, band: rBand } } : {}),
            ...(cfg.focusSkill === 'writing' ? { writing: { task1Band: null, task2Band: null, overallBand: null } } : {}),
            ...(cfg.focusSkill === 'speaking' ? { speaking: { band: null, criteria: {} } } : {})
          }
        : {
            listening: { raw: listeningRaw, total: listeningTotal, band: lBand },
            reading: { raw: readingRaw, total: readingTotal, band: rBand },
            writing: { task1Band: null, task2Band: null, overallBand: null },
            ...(cfg.order.includes('speaking') ? { speaking: { band: null, criteria: {} } } : {})
          };

      // Package lightweight Writing Forensic telemetry + changed-only 30s playback snapshots (max 150)
      let writingForensicPayload = undefined;
      const testIncludesWriting =
        cfg.testMode !== 'single_skill' || cfg.focusSkill === 'writing';
      if (testIncludesWriting) {
        const finalW1 = String(activeAnswers.w1 || '');
        const finalW2 = String(activeAnswers.w2 || '');
        const rec = writingForensicRef.current && writingForensicRef.current.testId === activeTest.id
          ? writingForensicRef.current
          : null;
        if (rec || finalW1.trim() || finalW2.trim()) {
          const baseSnapshots = Array.isArray(rec?.snapshots) ? [...rec.snapshots].slice(0, 149) : [];
          const lastSnap = baseSnapshots.length > 0 ? baseSnapshots[baseSnapshots.length - 1] : null;
          if (
            (finalW1.trim() || finalW2.trim()) &&
            (!lastSnap || lastSnap.task1Text !== finalW1 || lastSnap.task2Text !== finalW2)
          ) {
            const nowMsSnap = Date.now();
            const baseMs = rec?.firstWritingAtMs || rec?.startedAtMs || startedAtMs || nowMsSnap;
            baseSnapshots.push({
              tSec: Math.max(0, Math.round((nowMsSnap - baseMs) / 1000)),
              task1Text: finalW1,
              task2Text: finalW2,
              wordCount: getWordCount(finalW1) + getWordCount(finalW2)
            });
          }
          const activeDurationSec =
            rec?.firstWritingAtMs && rec?.lastWritingAtMs > rec.firstWritingAtMs
              ? Math.max(10, Math.round((rec.lastWritingAtMs - rec.firstWritingAtMs) / 1000))
              : durationSeconds;
          writingForensicPayload = {
            summary: {
              totalKeystrokes: Number(rec?.totalKeystrokes) || 0,
              backspaceCount: Number(rec?.backspaceCount) || 0,
              burstInsertCount: Number(rec?.burstInsertCount) || 0,
              restoredFromDraft: Boolean(rec?.restoredFromDraft || (!rec && (finalW1.trim() || finalW2.trim()))),
              activeDurationSec
            },
            snapshots: baseSnapshots.slice(0, 150)
          };
        }
      }

      const newAttempt = {
        id: attemptId,
        testId: activeTest.id,
        testTitle: activeTest.title,
        testMode: cfg.testMode,
        focusSkill: cfg.focusSkill,
        examCategory: cfg.examCategory,
        dailySubCategory: cfg.dailySubCategory,
        writingTaskScope: cfg.writingTaskScope,
        examSessionId: activeExamSessionRef.current?.examSessionId || activeExamState?.examSessionId || undefined,
        examUnlockToken: examUnlockTokenOverride || examUnlockTokens[activeTest.id] || undefined,
        ...(writingForensicPayload ? { writingForensic: writingForensicPayload } : {}),
        studentId: currentUser?.username || 'std_guest',
        studentName: currentUser?.name || 'Học sinh',
        startedAtMs,
        startedAt,
        submittedAtMs,
        submittedAt: formatViDateTime(submittedAtMs),
        durationSeconds,
        timelinessStatus,
        lateByMinutes,
        answers: activeAnswers,
        ...(uploadedSpeakingRecordings.length > 0 ? { speakingRecordings: uploadedSpeakingRecordings } : {}),
        antiCheatLogs: activeExamState.antiCheatLogs,
        tabSwitchCount: activeExamState.tabSwitchCount,
        teacherGraded: isSingleObjective,
        aiGraded: false,
        scores: attemptScores,
        overallBand: isSingleObjective ? singleObjectiveBand : null,
        teacherFeedback: ''
      };

      // Await authoritative server scoring (student client receives stripped answer keys before submit)
      const syncedSnap = await dispatchSyncAction('UPSERT_ATTEMPT', { attempt: newAttempt });
      const rejectedStatus = lastSyncRejectionStatusRef.current;
      const rejectedCode = lastSyncRejectionCodeRef.current;
      if (!syncedSnap && rejectedStatus >= 400 && rejectedStatus < 500) {
        setShowSubmitConfirmModal(false);
        examAutoAdvanceHandledRef.current = null;
        if (rejectedStatus === 403 && rejectedCode === 'EXAM_PASSWORD_REQUIRED') {
          setExamPasswordModal({
            testId: activeTest.id,
            testTitle: activeTest.title,
            partMode: 'full',
            password: '',
            error: '',
            verifying: false,
            submitAfterUnlock: true
          });
        } else if (rejectedStatus !== 401) {
          resumeExamAntiCheatAfterCancel();
        }
        return;
      }

      if (syncedSnap) {
        activeExamSessionRef.current = null;
        writingForensicRef.current = null;
        if (typeof sessionStorage !== 'undefined') {
          try {
            sessionStorage.removeItem(
              `ielts_writing_forensic_v1:${String(currentUser?.username || 'anon').toLowerCase()}:${String(activeTest.id || '')}`
            );
          } catch {}
        }
        setProctorWarningModal(null);
        speakingBlobsRef.current = {};
        clearExamDraft(currentUser?.username, activeTest.id);
        clearPendingExamSubmit(currentUser?.username, newAttempt.id);
        if (
          currentUser?.role !== 'teacher' &&
          isPerAttemptPaidTest(activeTest, paymentConfig) &&
          !syncedSnap.users?.[currentUser?.username]
        ) {
          setCurrentUser(prev =>
            prev && Array.isArray(prev.purchasedTestIds)
              ? { ...prev, purchasedTestIds: prev.purchasedTestIds.filter(id => String(id) !== String(activeTest.id)) }
              : prev
          );
        }
      } else {
        saveExamDraft(currentUser?.username, activeTest.id, activeExamState);
      }
      if (!syncedSnap || !Array.isArray(syncedSnap.attempts) || !syncedSnap.attempts.some(a => a?.id === newAttempt.id)) {
        setAttempts(prev => (prev.some(a => a.id === newAttempt.id) ? prev : [newAttempt, ...prev]));
      }
      setSelectedAttemptId(newAttempt.id);
      const validOriginView = ['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(previousView)
        ? previousView
        : null;
      if (cfg.testMode === 'single_skill' && cfg.focusSkill) {
        setResultReviewTab(cfg.focusSkill);
        setPreviousView(validOriginView || 'SKILL_HUB');
      } else {
        setResultReviewTab('listening');
        setPreviousView(validOriginView || (currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME'));
      }
      setShowSubmitConfirmModal(false);
      exitExamFullscreen();
      setView('RESULT_VIEW');

      if (!syncedSnap) {
        showToast('Mất kết nối máy chủ: bài làm đã lưu dự phòng trên máy. Vui lòng kiểm tra mạng để đồng bộ!', 'info');
      } else if (isSingleObjective) {
        showToast('Đã nộp bài Daily Zone! Xem ngay điểm Band, số câu đúng, thời gian và số lần làm bài.');
      } else {
        showToast('Đã nộp bài thành công! Điểm Nghe & Đọc hiển thị ngay, Writing/Speaking chờ Ms. Như duyệt.');
      }
    } catch (submitErr) {
      setShowSubmitConfirmModal(false);
      examAutoAdvanceHandledRef.current = null;
      resumeExamAntiCheatAfterCancel();
      showToast(submitErr?.message || 'Có lỗi khi nộp bài. Vui lòng thử bấm Nộp Bài lại.', 'error');
    } finally {
      examSubmitLockRef.current = false;
    }
  };

  const handleRedeemRealExamCredit = async (testId) => {
    const cleanId = String(testId || '').trim();
    if (!cleanId || !currentUser?.username || redeemCreditLockRef.current) return false;
    const credits = getRealExamCredits(currentUser);
    if (credits < 1) {
      showToast('Bạn chưa còn lượt Combo Thực Chiến nào. Hãy chọn mua Combo 3/5/10 đề nhé!', 'info');
      return false;
    }
    const targetTest = tests.find(t => t.id === cleanId);
    if (!targetTest) return false;
    redeemCreditLockRef.current = true;
    try {
      const snap = await dispatchSyncAction('REDEEM_REAL_EXAM_CREDIT', { testId: cleanId });
      if (!snap) {
        if (lastSyncRejectionStatusRef.current === 0) {
          showToast('Cần kết nối máy chủ để đổi lượt Combo an toàn. Vui lòng kiểm tra lại mạng!', 'error');
        }
        return false;
      }
      const updatedUserFromSnap = snap.users?.[currentUser.username];
      const remaining = updatedUserFromSnap
        ? getRealExamCredits(updatedUserFromSnap)
        : Math.max(0, credits - 1);
      if (!updatedUserFromSnap) {
        setUsersDb(prev => {
          const u = prev[currentUser.username];
          if (!u) return prev;
          const prevPurchased = Array.isArray(u.purchasedTestIds) ? u.purchasedTestIds : [];
          return {
            ...prev,
            [currentUser.username]: {
              ...u,
              realExamCredits: Math.max(0, getRealExamCredits(u) - 1),
              purchasedTestIds: Array.from(new Set([...prevPurchased, cleanId]))
            }
          };
        });
        setCurrentUser(prev => {
          if (!prev) return prev;
          const prevPurchased = Array.isArray(prev.purchasedTestIds) ? prev.purchasedTestIds : [];
          return {
            ...prev,
            realExamCredits: Math.max(0, getRealExamCredits(prev) - 1),
            purchasedTestIds: Array.from(new Set([...prevPurchased, cleanId]))
          };
        });
      }
      showToast(`Đã trừ 1 lượt làm đề có phí (còn ${remaining} lượt) và mở khóa "${targetTest.title}"!`);
      return true;
    } catch (err) {
      showToast(err?.message || 'Không thể đổi lượt Combo lúc này.', 'error');
      return false;
    } finally {
      redeemCreditLockRef.current = false;
    }
  };

  const advanceToNextExamSection = (isAutoTimeout = false) => {
    const activeTest = tests.find(t => t.id === selectedTestId);
    if (!activeTest) return;
    const latestSnap = examDraftSnapshotRef.current;
    const latestExamState =
      latestSnap?.testId === selectedTestId && latestSnap?.examState ? latestSnap.examState : examState;
    const cfg = normalizeExamConfig(activeTest);
    const currentIdx =
      typeof latestExamState.sectionIdx === 'number'
        ? latestExamState.sectionIdx
        : Math.max(0, cfg.order.indexOf(latestExamState.skill));
    const nextIdx = currentIdx + 1;

    stopExamAudio();

    if (nextIdx >= cfg.order.length) {
      setShowSubmitConfirmModal(false);
      if (isAutoTimeout) {
        showToast('Hết giờ! Hệ thống đang tự động nộp tất cả các câu đã lưu của bạn...');
      }
      handleFinalExamSubmit(latestExamState.speakingRecordings || null);
      return;
    }

    const prevSkill = latestExamState.skill || cfg.order[currentIdx];
    const nextSkill = cfg.order[nextIdx];
    const nextDurationSecs = (cfg.durations[nextSkill] || 15) * 60;
    const skillNames = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking' };
    const safePrevRem = Math.max(0, Math.floor(Number(latestExamState.timeRemaining) || 0));
    const remMin = Math.floor(safePrevRem / 60);
    const remSec = safePrevRem % 60;
    const remLabel = `${remMin}p${remSec.toString().padStart(2, '0')}s`;

    setExamState(prev => {
      const currentPrevSkill = prev.skill || cfg.order[currentIdx];
      const prevAllocatedSecs = (cfg.durations[currentPrevSkill] || 15) * 60;
      const prevSpentSecs = Math.max(0, prevAllocatedSecs - (Number(prev.timeRemaining) || 0));
      return {
        ...prev,
        sectionIdx: nextIdx,
        skill: nextSkill,
        timeRemaining: nextDurationSecs,
        accumulatedSeconds: (Number(prev.accumulatedSeconds) || 0) + prevSpentSecs,
        visitedSkills: Array.from(new Set([...(prev.visitedSkills || [prev.skill]), nextSkill])),
        listeningTrackIdx: 0,
        readingPassageIdx: 0
      };
    });
    showToast(
      isAutoTimeout
        ? `Hết giờ ${skillNames[prevSkill] || prevSkill} - Tự động chuyển sang ${skillNames[nextSkill]} (${cfg.durations[nextSkill]} phút)!`
        : cfg.sequentialMode
        ? `Đã khóa ${skillNames[prevSkill] || prevSkill} (còn ${remLabel} - không thể quay lại)! Bắt đầu ${skillNames[nextSkill]} (${cfg.durations[nextSkill]} phút).`
        : `Đã chuyển sang phần ${skillNames[nextSkill]} (${cfg.durations[nextSkill]} phút)!`
    );
  };

  autoAdvanceFnRef.current = () => advanceToNextExamSection(true);
  forceSubmitExamRef.current = () => handleFinalExamSubmit(null, '');

  const handleTestGeminiKey = async (keyOverride = aiApiKey) => {
    if (testingApiKeyRef.current) return;
    const cleanKey = String(keyOverride || '').replace(/[\s\u200B-\u200D\uFEFF'"]/g, '').trim();
    if (!cleanKey && !aiConfigured) {
      setApiTestState({ testing: false, ok: false, message: 'Vui lòng nhập API Key trước khi kiểm tra.', model: '' });
      return;
    }
    testingApiKeyRef.current = true;
    setApiTestState({
      testing: true,
      ok: null,
      message: cleanKey ? 'Đang kiểm tra API Key qua máy chủ bảo mật...' : 'Đang kiểm tra API Key đang lưu trên máy chủ...',
      model: ''
    });
    try {
      const usedModel = await testGeminiApiConnection(cleanKey);
      if (cleanKey) {
        await dispatchSyncAction('SET_AI_CONFIG', { geminiApiKey: cleanKey });
        setAiApiKey('');
        safeLocalRemove('ielts_ai_key');
      }
      setApiTestState({
        testing: false,
        ok: true,
        model: usedModel,
        message: cleanKey
          ? `Kết nối thành công qua máy chủ! Model "${usedModel}" hoạt động tốt và Key đã được khóa kín trên server (không lưu ở trình duyệt).`
          : `Kết nối thành công qua máy chủ! Server đang dùng model "${usedModel}".`
      });
    } catch (err) {
      setApiTestState({
        testing: false,
        ok: false,
        model: '',
        message: err?.message || 'Không thể kết nối với AI API qua máy chủ.'
      });
    } finally {
      testingApiKeyRef.current = false;
    }
  };

  // Shared Writing AI Grading helper (Strictly server-side proxy — raw API key never touches browser)
  const runWritingGradingEngine = async (targetAttempt) => {
    const test = tests.find(t => t.id === targetAttempt.testId);
    setAiGradingStep('AI Examiner đang phân tích lỗi ngữ pháp, chính tả, bảng sửa câu & nâng band qua máy chủ...');
    const testCfg = test ? normalizeExamConfig(test) : null;
    const effectiveScope = targetAttempt.writingTaskScope || testCfg?.writingTaskScope || 'both';
    const { evaluation, attempt: serverUpdatedAttempt } = await requestAiWritingGrading({
      attemptId: targetAttempt.id,
      writingTaskScope: effectiveScope,
      task1Prompt: effectiveScope === 'task2' ? '' : (test?.writing?.task1?.prompt || ''),
      task1Text: effectiveScope === 'task2' ? '' : (targetAttempt.answers?.w1 || ''),
      task2Prompt: effectiveScope === 'task1' ? '' : (test?.writing?.task2?.prompt || ''),
      task2Text: effectiveScope === 'task1' ? '' : (targetAttempt.answers?.w2 || '')
    });
    const usedModel = evaluation?._usedModel || 'built-in-writing-examiner';
    const isLiveAi = usedModel.includes('gemini') || usedModel.includes('google/');
    const mergedInline = Array.isArray(serverUpdatedAttempt?.inlineAnnotations)
      ? serverUpdatedAttempt.inlineAnnotations
      : mergeAiErrorsForAttempt({
          w1Text: targetAttempt.answers?.w1 || '',
          w2Text: targetAttempt.answers?.w2 || '',
          aiErrors: evaluation?.spellingGrammarNotes || [],
          existingAnnotations: targetAttempt.inlineAnnotations || [],
          writingTaskScope: effectiveScope,
          replacePreviousAi: true
        }).annotations;
    return {
      ...evaluation,
      _autoInlineAnnotations: mergedInline,
      _engineLabel: isLiveAi ? `AI Examiner (${usedModel})` : 'AI Examiner Tích Hợp (Strict Mode)'
    };
  };

  const computeAttemptFinalOverall = (attemptScores, writingOverall, attemptRef = null) => {
    const isSingle = attemptRef?.testMode === 'single_skill' && attemptRef?.focusSkill;
    if (isSingle) {
      if (attemptRef.focusSkill === 'listening') return Number(attemptScores?.listening?.band) || 0;
      if (attemptRef.focusSkill === 'reading') return null;
      if (attemptRef.focusSkill === 'writing') return writingOverall;
      if (attemptRef.focusSkill === 'speaking') return Number(attemptScores?.speaking?.band) || 0;
    }
    const activeSkillBands = [];
    if ((attemptScores?.listening?.total || 0) > 0) {
      activeSkillBands.push(Number(attemptScores.listening.band) || 0);
    }
    if ((attemptScores?.reading?.total || 0) > 0) {
      activeSkillBands.push(Number(attemptScores.reading.band) || 0);
    }
    if (typeof writingOverall === 'number' && Number.isFinite(writingOverall)) {
      activeSkillBands.push(writingOverall);
    }
    if (typeof attemptScores?.speaking?.band === 'number' && Number.isFinite(attemptScores.speaking.band)) {
      activeSkillBands.push(Number(attemptScores.speaking.band));
    }
    return calculateOverallIeltsBand(activeSkillBands);
  };

  // AI Writing Draft Grading Trigger (Teacher only - stays private draft until Ms. Nhu clicks Approve)
  const handleGradeWritingWithAI = async (targetAttempt) => {
    const isTeacherUser = currentUser?.role === 'teacher';
    if (!targetAttempt || !isTeacherUser) return;
    setIsGradingAI(true);
    setAiGradingStep('Đang chấm nháp Writing: phân tích lỗi chính tả, ngữ pháp & gợi ý band...');

    try {
      const aiResult = await runWritingGradingEngine(targetAttempt);
      const linkedTest = tests.find(t => t.id === targetAttempt.testId);
      const linkedCfg = linkedTest ? normalizeExamConfig(linkedTest) : null;
      const writingScope = targetAttempt.writingTaskScope || linkedCfg?.writingTaskScope || 'both';
      const rawT1 = parseFloat(aiResult.task1Band);
      const rawT2 = parseFloat(aiResult.task2Band);
      const t1 = Number.isFinite(rawT1) ? roundDownIeltsHalfBand(Math.max(0, Math.min(9.0, rawT1))) : 0;
      const t2 = Number.isFinite(rawT2) ? roundDownIeltsHalfBand(Math.max(0, Math.min(9.0, rawT2))) : 0;
      const writingOverall =
        writingScope === 'task1'
          ? t1
          : writingScope === 'task2'
          ? t2
          : calculateWritingBand(t1, t2);

      const nextScores = {
        ...targetAttempt.scores,
        writing: {
          task1Band: writingScope === 'task2' ? null : t1,
          task2Band: writingScope === 'task1' ? null : t2,
          overallBand: writingOverall
        }
      };
      const finalOverall = computeAttemptFinalOverall(nextScores, writingOverall, targetAttempt);
      const wasAlreadyApproved = Boolean(targetAttempt.teacherGraded);

      const updatedAiAttempt = {
        ...targetAttempt,
        // Keep draft status (false) until Ms. Nhu explicitly clicks "Duyệt & Trả Điểm Cho Học Sinh"
        teacherGraded: wasAlreadyApproved,
        aiGraded: true,
        aiDetails: aiResult,
        inlineAnnotations: Array.isArray(aiResult._autoInlineAnnotations)
          ? aiResult._autoInlineAnnotations
          : targetAttempt.inlineAnnotations || [],
        aiWritingTicket: aiResult.aiWritingTicket || undefined,
        scores: nextScores,
        overallBand: finalOverall,
        teacherFeedback: aiResult.feedback
      };
      setAttempts(prev => prev.map(att => (att.id === targetAttempt.id ? updatedAiAttempt : att)));
      dispatchSyncAction('UPSERT_ATTEMPT', { attempt: updatedAiAttempt });
      showToast(
        wasAlreadyApproved
          ? `Đã cập nhật điểm & phân tích lỗi Writing (${aiResult._engineLabel})!`
          : `Đã chấm nháp Writing (${aiResult._engineLabel})! Học sinh CHƯA thấy - hãy kiểm tra & bấm "Duyệt & Trả Điểm Cho Học Sinh".`
      );
    } catch (err) {
      alert('Có lỗi xảy ra trong quá trình chấm điểm: ' + err.message);
    } finally {
      setIsGradingAI(false);
      setAiGradingStep('');
    }
  };

  const handleGradeSpeakingWithAI = async (targetAttempt, updateModalState = false) => {
    if (!targetAttempt || currentUser?.role !== 'teacher') return;
    const recordings = Array.isArray(targetAttempt.speakingRecordings) ? targetAttempt.speakingRecordings : [];
    setIsGradingAI(true);
    setAiGradingStep('Đang nghe lại file ghi âm & chấm nháp 4 tiêu chí Speaking (chỉ GV thấy)...');

    try {
      const evaluation = await requestAiSpeakingGrading({
        testTitle: targetAttempt.testTitle,
        partMode: targetAttempt.speakingPartMode || 'full',
        recordings
      });

      const spBand = roundSpeakingBand(evaluation?.overallBand ?? 0);
      const criteria = evaluation?.criteria || { fc: spBand, lr: spBand, gra: spBand, pr: spBand };
      const evalByQid = new Map((evaluation?.questionEvaluations || []).map(ev => [String(ev.questionId), ev]));

      const refreshedRecordings = recordings.map((r, idx) => {
        const qid = String(r.questionId || `q_${idx + 1}`);
        const ev = evalByQid.get(qid) || (Array.isArray(evaluation?.questionEvaluations) ? evaluation.questionEvaluations[idx] : null);
        return {
          ...r,
          questionId: r.questionId || qid,
          speechStatus: ev?.speechStatus || r.speechStatus || '',
          transcript: ev?.transcript || r.transcript || r.clientTranscript || '',
          band: ev?.band ?? r.band ?? 0,
          criteria: ev?.criteria || r.criteria || null,
          fluencyMetrics: ev?.fluencyMetrics || r.fluencyMetrics || null,
          feedback: ev?.feedback || r.feedback || '',
          grammarVocabularyFixes: ev?.grammarVocabularyFixes || r.grammarVocabularyFixes || [],
          sentenceImprovements: ev?.sentenceImprovements || r.sentenceImprovements || [],
          vocabularyUpgrades: ev?.vocabularyUpgrades || r.vocabularyUpgrades || [],
          upgradedSample: ev?.upgradedSample || r.upgradedSample || '',
          naturalSample: ev?.naturalSample || r.naturalSample || '',
          improvedVersions: ev?.improvedVersions || r.improvedVersions || null,
          vocabCards: ev?.vocabCards || r.vocabCards || [],
          aiDetail: ev?.aiDetail || r.aiDetail || null
        };
      });

      const nextScores = {
        ...targetAttempt.scores,
        speaking: { band: spBand, criteria }
      };
      const isSingleSpeaking = targetAttempt.testMode === 'single_skill' && targetAttempt.focusSkill === 'speaking';
      const nextOverall = isSingleSpeaking
        ? spBand
        : computeAttemptFinalOverall(nextScores, nextScores.writing?.overallBand ?? null, targetAttempt);
      const wasAlreadyApproved = Boolean(targetAttempt.teacherGraded);

      const updatedAttempt = {
        ...targetAttempt,
        // Keep draft status (false) until Ms. Nhu explicitly clicks "Duyệt & Trả Điểm Cho Học Sinh"
        teacherGraded: wasAlreadyApproved,
        aiGraded: true,
        speakingRecordings: refreshedRecordings,
        aiOriginalScores: {
          ...(targetAttempt.aiOriginalScores || {}),
          speaking: { band: spBand, criteria }
        },
        aiSpeakingDetail: evaluation?.aiSpeakingDetail || targetAttempt.aiSpeakingDetail || null,
        speakingAiDetails: {
          criteria,
          criteriaEvidence: evaluation?.criteriaEvidence || {},
          strengths: evaluation?.strengths || [],
          improvements: evaluation?.improvements || [],
          strictCapApplied: Boolean(evaluation?.strictCapApplied),
          strictCapReason: evaluation?.strictCapReason || '',
          hasAudioBinary: evaluation?.hasAudioBinary,
          acousticEngine: evaluation?.acousticEngine || '',
          audioMissingNote: evaluation?.audioMissingNote || '',
          _usedModel: evaluation?._usedModel || 'speaking-ai',
          _gradedMode: evaluation?._gradedMode || 'fallback',
          _fallbackReason: evaluation?._fallbackReason || ''
        },
        scores: nextScores,
        overallBand: nextOverall,
        teacherFeedback: evaluation?.overallFeedback || targetAttempt.teacherFeedback || ''
      };

      setAttempts(prev => prev.map(att => (att.id === targetAttempt.id ? updatedAttempt : att)));
      dispatchSyncAction('UPSERT_ATTEMPT', { attempt: updatedAttempt });

      if (updateModalState) {
        setGradingAttempt(updatedAttempt);
        setGradingScores(prev => ({
          ...prev,
          speakingFc: criteria.fc ?? spBand,
          speakingLr: criteria.lr ?? spBand,
          speakingGra: criteria.gra ?? spBand,
          speakingPr: criteria.pr ?? spBand,
          speakingBand: spBand,
          feedback: updatedAttempt.teacherFeedback
        }));
      }

      showToast(
        wasAlreadyApproved
          ? `Đã cập nhật điểm Speaking (Band ${spBand})!`
          : `Đã chấm nháp Speaking (Band ${spBand})! Học sinh CHƯA thấy - hãy kiểm tra & bấm "Duyệt & Trả Điểm Cho Học Sinh".`
      );
    } catch (err) {
      showToast('Lỗi chấm AI Speaking: ' + (err?.message || err), 'error');
    } finally {
      setIsGradingAI(false);
      setAiGradingStep('');
    }
  };

  const handleApproveAndPublishAttempt = (targetAttempt) => {
    if (!targetAttempt || currentUser?.role !== 'teacher') return;
    const isSingleSpeaking = targetAttempt.testMode === 'single_skill' && targetAttempt.focusSkill === 'speaking';
    const isSingleWriting = targetAttempt.testMode === 'single_skill' && targetAttempt.focusSkill === 'writing';
    const hasWritingBand = typeof targetAttempt.scores?.writing?.overallBand === 'number';
    const hasSpeakingBand = typeof targetAttempt.scores?.speaking?.band === 'number';
    if (isSingleSpeaking && !hasSpeakingBand) {
      openTeacherGradingModal(targetAttempt);
      showToast('Vui lòng chấm nháp AI hoặc nhập điểm 4 tiêu chí Speaking trước khi duyệt trả điểm!', 'info');
      return;
    }
    if (isSingleWriting && !hasWritingBand) {
      openTeacherGradingModal(targetAttempt);
      showToast('Vui lòng chấm nháp AI hoặc nhập điểm Writing trước khi duyệt trả điểm!', 'info');
      return;
    }
    if (targetAttempt.testMode !== 'single_skill' && !hasWritingBand && !hasSpeakingBand) {
      openTeacherGradingModal(targetAttempt);
      showToast('Vui lòng nhập hoặc chấm nháp điểm Writing / Speaking trước khi duyệt trả điểm!', 'info');
      return;
    }

    const finalOverall = isSingleSpeaking
      ? targetAttempt.scores.speaking.band
      : computeAttemptFinalOverall(targetAttempt.scores, targetAttempt.scores?.writing?.overallBand ?? null, targetAttempt);

    const publishedAttempt = {
      ...targetAttempt,
      teacherGraded: true,
      overallBand: finalOverall
    };
    setAttempts(prev => prev.map(att => (att.id === targetAttempt.id ? publishedAttempt : att)));
    dispatchSyncAction('UPSERT_ATTEMPT', { attempt: publishedAttempt });
    if (publishedAttempt.studentId && publishedAttempt.studentId !== currentUser?.username) {
      dispatchSyncAction('CREATE_NOTIFICATION', {
        title: `Ms. Như đã duyệt & trả điểm: ${publishedAttempt.testTitle}`,
        message: `Bài thi của bạn đã được Ms. Như duyệt xong (Overall Band ${finalOverall ?? '-'}). Bấm vào để xem điểm chi tiết, lỗi sai & nhận xét!`,
        type: 'announcement',
        testId: publishedAttempt.testId || '',
        targetUsernames: [publishedAttempt.studentId]
      });
    }
    showToast(`Đã duyệt & trả điểm (Band ${finalOverall ?? '-'}) cho học sinh ${publishedAttempt.studentName}!`);
  };

  const handleRevokeApprovalAttempt = (targetAttempt) => {
    if (!targetAttempt || currentUser?.role !== 'teacher') return;
    const revertedAttempt = {
      ...targetAttempt,
      teacherGraded: false
    };
    setAttempts(prev => prev.map(att => (att.id === targetAttempt.id ? revertedAttempt : att)));
    dispatchSyncAction('UPSERT_ATTEMPT', { attempt: revertedAttempt });
    showToast('Đã chuyển bài thi về trạng thái Chờ duyệt (ẩn điểm & lỗi khỏi học sinh).', 'info');
  };

  const sanitizeBandScore = (val) => {
    const parsed = parseFloat(val);
    return Number.isFinite(parsed) ? roundIeltsBand(Math.max(0, Math.min(9.0, parsed))) : 0;
  };

  const openTeacherGradingModal = (att) => {
    if (!att || (currentUser?.role !== 'teacher' && !currentUser?.isSuperAdmin)) return;
    const w1Empty = getWordCount(att.answers?.w1) === 0;
    const w2Empty = getWordCount(att.answers?.w2) === 0;
    const lRaw = Number.isFinite(Number(att.scores?.listening?.raw)) ? Number(att.scores.listening.raw) : 0;
    const lTotal = Number.isFinite(Number(att.scores?.listening?.total)) ? Number(att.scores.listening.total) : 0;
    const lBand = att.scores?.listening?.band ?? calculateAutoBand(lRaw, lTotal, 'listening');
    const rRaw = Number.isFinite(Number(att.scores?.reading?.raw)) ? Number(att.scores.reading.raw) : 0;
    const rTotal = Number.isFinite(Number(att.scores?.reading?.total)) ? Number(att.scores.reading.total) : 0;
    const rBand = att.scores?.reading?.band ?? calculateAutoBand(rRaw, rTotal, 'reading');
    const spBand = att.teacherOverride?.speaking?.overallBand ?? att.scores?.speaking?.band ?? (att.focusSkill === 'speaking' ? (att.overallBand ?? 0) : 0);
    const spCrit = att.teacherOverride?.speaking?.criteria || att.scores?.speaking?.criteria || att.speakingAiDetails?.criteria || {};
    const t1Crit = att.teacherOverride?.writing?.task1Criteria || att.scores?.writing?.task1Criteria || att.aiDetails?.task1Criteria || {};
    const t2Crit = att.teacherOverride?.writing?.task2Criteria || att.scores?.writing?.task2Criteria || att.aiDetails?.task2Criteria || {};
    const t1BandInit = att.teacherOverride?.writing?.task1Band ?? att.scores?.writing?.task1Band ?? (w1Empty ? 0 : 5.5);
    const t2BandInit = att.teacherOverride?.writing?.task2Band ?? att.scores?.writing?.task2Band ?? (w2Empty ? 0 : 5.5);
    const wrOverallInit = att.teacherOverride?.writing?.overallBand ?? att.scores?.writing?.overallBand ?? calculateWritingBand(t1BandInit, t2BandInit);

    setGradingAttempt(att);
    setGradingScores({
      listeningRaw: lRaw,
      listeningBand: lBand,
      readingRaw: rRaw,
      readingBand: rBand,
      task1Band: t1BandInit,
      task2Band: t2BandInit,
      t1Ta: t1Crit.ta ?? t1BandInit,
      t1Cc: t1Crit.cc ?? t1BandInit,
      t1Lr: t1Crit.lr ?? t1BandInit,
      t1Gra: t1Crit.gra ?? t1BandInit,
      t2Tr: t2Crit.tr ?? t2BandInit,
      t2Cc: t2Crit.cc ?? t2BandInit,
      t2Lr: t2Crit.lr ?? t2BandInit,
      t2Gra: t2Crit.gra ?? t2BandInit,
      writingUseManualOverall: Boolean(att.teacherOverride?.writing?.manualOverall !== null && att.teacherOverride?.writing?.manualOverall !== undefined),
      writingManualOverall: att.teacherOverride?.writing?.manualOverall ?? wrOverallInit,
      speakingFc: spCrit.fc ?? spBand,
      speakingLr: spCrit.lr ?? spBand,
      speakingGra: spCrit.gra ?? spBand,
      speakingPr: spCrit.pr ?? spBand,
      speakingBand: spBand,
      speakingUseManualOverall: Boolean(att.teacherOverride?.speaking?.manualOverall !== null && att.teacherOverride?.speaking?.manualOverall !== undefined),
      speakingManualOverall: att.teacherOverride?.speaking?.manualOverall ?? spBand,
      teacherOverrideNote: att.teacherOverride?.note ?? att.teacherOverrideNote ?? '',
      feedback: att.teacherFeedback || ''
    });
  };

  const recalculateObjectiveScores = () => {
    if (!gradingAttempt || currentUser?.role !== 'teacher') return;
    const linkedTest = tests.find(t => t.id === gradingAttempt.testId);
    let nextLRaw = Number(gradingScores.listeningRaw);
    let lTotal = Number(gradingAttempt.scores?.listening?.total) || 0;
    let nextRRaw = Number(gradingScores.readingRaw);
    let rTotal = Number(gradingAttempt.scores?.reading?.total) || 0;

    if (linkedTest) {
      const lQuestions = dedupeCrossScopeGhostQuestions(linkedTest.listening?.questions || [], 'trackIdx');
      const rQuestions = dedupeCrossScopeGhostQuestions(linkedTest.reading?.questions || [], 'passageIdx');
      if (lQuestions.length > 0) {
        const calcLRaw = lQuestions.reduce(
          (total, q) => total + getObjectiveAnswerScore(q, gradingAttempt.answers?.[q.id]),
          0
        );
        nextLRaw = calcLRaw;
        lTotal = lQuestions.reduce((total, q) => total + getObjectiveAnswerMaxScore(q), 0);
      }
      if (rQuestions.length > 0) {
        const calcRRaw = rQuestions.reduce(
          (total, q) => total + getObjectiveAnswerScore(q, gradingAttempt.answers?.[q.id]),
          0
        );
        nextRRaw = calcRRaw;
        rTotal = rQuestions.reduce((total, q) => total + getObjectiveAnswerMaxScore(q), 0);
      }
    }

    const cleanLRaw = Number.isFinite(nextLRaw)
      ? Math.max(0, lTotal > 0 ? Math.min(lTotal, Math.round(nextLRaw)) : Math.round(nextLRaw))
      : 0;
    const cleanRRaw = Number.isFinite(nextRRaw)
      ? Math.max(0, rTotal > 0 ? Math.min(rTotal, Math.round(nextRRaw)) : Math.round(nextRRaw))
      : 0;
    const isDailyReadingRecalc =
      gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill === 'reading';
    const nextLBand = calculateAutoBand(cleanLRaw, lTotal, 'listening');
    const nextRBand = isDailyReadingRecalc ? null : calculateAutoBand(cleanRRaw, rTotal, 'reading');

    setGradingScores(prev => ({
      ...prev,
      listeningRaw: cleanLRaw,
      listeningBand: nextLBand,
      readingRaw: cleanRRaw,
      readingBand: isDailyReadingRecalc ? '' : nextRBand
    }));
    if (gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill === 'listening') {
      showToast(`Đã quy đổi chuẩn IELTS: Listening ${nextLBand} (${cleanLRaw}/${lTotal})`);
    } else if (isDailyReadingRecalc) {
      const pct = rTotal > 0 ? Math.round((cleanRRaw / rTotal) * 100) : 0;
      showToast(`Đã tính điểm Daily Reading: ${cleanRRaw}/${rTotal} câu (${pct}% · không quy Band)`);
    } else {
      showToast(`Đã quy đổi chuẩn IELTS: Listening ${nextLBand} (${cleanLRaw}/${lTotal}) • Reading ${nextRBand} (${cleanRRaw}/${rTotal})`);
    }
  };

  // Teacher AI grading assist in grading modal
  const handleTeacherAIGrade = async (targetAttempt) => {
    if (!targetAttempt || currentUser?.role !== 'teacher') return;
    setIsGradingAI(true);
    setAiGradingStep('AI đang phân tích bài thi và gợi ý band điểm...');

    try {
      const aiResult = await runWritingGradingEngine(targetAttempt);
      const nextTeacherOverrideAfterAi = targetAttempt.teacherOverride
        ? { ...targetAttempt.teacherOverride, writing: undefined }
        : undefined;
      const updatedWithAi = {
        ...targetAttempt,
        ...(nextTeacherOverrideAfterAi ? { teacherOverride: nextTeacherOverrideAfterAi } : {}),
        aiGraded: true,
        aiDetails: aiResult,
        inlineAnnotations: Array.isArray(aiResult._autoInlineAnnotations)
          ? aiResult._autoInlineAnnotations
          : targetAttempt.inlineAnnotations || [],
        aiWritingTicket: aiResult.aiWritingTicket || targetAttempt.aiWritingTicket || undefined
      };
      setGradingAttempt(prev => (prev && prev.id === targetAttempt.id ? updatedWithAi : prev));
      setAttempts(prev => prev.map(att => (att.id === targetAttempt.id ? updatedWithAi : att)));
      dispatchSyncAction('UPSERT_ATTEMPT', { attempt: updatedWithAi });
      setGradingScores(prev => ({
        ...prev,
        task1Band: aiResult.task1Band,
        task2Band: aiResult.task2Band,
        t1Ta: aiResult.task1Criteria?.ta ?? aiResult.task1Band,
        t1Cc: aiResult.task1Criteria?.cc ?? aiResult.task1Band,
        t1Lr: aiResult.task1Criteria?.lr ?? aiResult.task1Band,
        t1Gra: aiResult.task1Criteria?.gra ?? aiResult.task1Band,
        t2Tr: aiResult.task2Criteria?.tr ?? aiResult.task2Band,
        t2Cc: aiResult.task2Criteria?.cc ?? aiResult.task2Band,
        t2Lr: aiResult.task2Criteria?.lr ?? aiResult.task2Band,
        t2Gra: aiResult.task2Criteria?.gra ?? aiResult.task2Band,
        writingManualOverall: aiResult.overallBand,
        feedback: aiResult.feedback
      }));
      showToast(`Đã điền gợi ý điểm & bảng phân tích chi tiết từ ${aiResult._engineLabel}!`);
    } catch (err) {
      alert('Lỗi chấm AI: ' + err.message);
    } finally {
      setIsGradingAI(false);
      setAiGradingStep('');
    }
  };

  const saveTeacherScoreOverride = async ({
    includeSpeaking = false,
    includeWriting = false,
    writingTaskScope = 'both',
    publishToStudent = true
  } = {}) => {
    if (!gradingAttempt || (currentUser?.role !== 'teacher' && !currentUser?.isSuperAdmin)) return;
    const payload = {
      attemptId: gradingAttempt.id,
      studentId: gradingAttempt.studentId || '',
      teacherNote: String(gradingScores.teacherOverrideNote || '').trim(),
      publishToStudent: Boolean(publishToStudent)
    };

    if (includeSpeaking) {
      const fc = sanitizeBandScore(gradingScores.speakingFc);
      const lr = sanitizeBandScore(gradingScores.speakingLr);
      const gra = sanitizeBandScore(gradingScores.speakingGra);
      const pr = sanitizeBandScore(gradingScores.speakingPr);
      const useManual = Boolean(gradingScores.speakingUseManualOverall);
      const manualVal = sanitizeBandScore(gradingScores.speakingManualOverall);
      payload.speaking = {
        criteria: { fc, lr, gra, pr },
        useManualOverall: useManual,
        manualOverall: useManual ? manualVal : null
      };
    }

    if (includeWriting) {
      const useManualWr = Boolean(gradingScores.writingUseManualOverall);
      const manualWrVal = sanitizeBandScore(gradingScores.writingManualOverall);
      const t1Ta = sanitizeBandScore(gradingScores.t1Ta);
      const t1Cc = sanitizeBandScore(gradingScores.t1Cc);
      const t1Lr = sanitizeBandScore(gradingScores.t1Lr);
      const t1Gra = sanitizeBandScore(gradingScores.t1Gra);
      const t1AutoBand = roundIeltsBand((t1Ta + t1Cc + t1Lr + t1Gra) / 4);
      const t1InputBand = sanitizeBandScore(gradingScores.task1Band);
      const t2Tr = sanitizeBandScore(gradingScores.t2Tr);
      const t2Cc = sanitizeBandScore(gradingScores.t2Cc);
      const t2Lr = sanitizeBandScore(gradingScores.t2Lr);
      const t2Gra = sanitizeBandScore(gradingScores.t2Gra);
      const t2AutoBand = roundIeltsBand((t2Tr + t2Cc + t2Lr + t2Gra) / 4);
      const t2InputBand = sanitizeBandScore(gradingScores.task2Band);

      payload.writing = {
        writingTaskScope,
        ...(writingTaskScope !== 'task2'
          ? {
              task1Criteria: {
                ta: t1Ta,
                cc: t1Cc,
                lr: t1Lr,
                gra: t1Gra
              },
              ...(t1InputBand !== t1AutoBand ? { task1ManualBand: t1InputBand } : {})
            }
          : {}),
        ...(writingTaskScope !== 'task1'
          ? {
              task2Criteria: {
                tr: t2Tr,
                cc: t2Cc,
                lr: t2Lr,
                gra: t2Gra
              },
              ...(t2InputBand !== t2AutoBand ? { task2ManualBand: t2InputBand } : {})
            }
          : {}),
        useManualOverall: useManualWr,
        manualOverall: useManualWr ? manualWrVal : null
      };
    }

    const res = await dispatchSyncAction('TEACHER_OVERRIDE_ATTEMPT_SCORE', payload);
    if (!res) {
      if (!lastSyncRejectionStatusRef.current) {
        showToast('Không thể kết nối máy chủ để lưu điểm điều chỉnh.', 'error');
      }
      return;
    }
    const snapshotAttempts = Array.isArray(res?.attempts)
      ? res.attempts
      : Array.isArray(res?.snapshot?.attempts)
      ? res.snapshot.attempts
      : null;
    const updatedFromServer = snapshotAttempts
      ? snapshotAttempts.find(a => a?.id === gradingAttempt.id) || null
      : null;
    if (updatedFromServer) {
      setAttempts(prev => prev.map(att => (att.id === gradingAttempt.id ? updatedFromServer : att)));
    }
    setGradingAttempt(null);
    showToast(
      `Đã lưu điểm điều chỉnh (Band ${updatedFromServer?.overallBand ?? '-'}) & gửi thông báo nhẹ tới học sinh!`
    );
  };

  const saveTeacherGrading = ({
    includeWriting = true,
    writingTaskScope: explicitWritingScope = '',
    publishToStudent = true,
    editedAiDetails = undefined,
    inlineAnnotations = undefined
  } = {}) => {
    if (!gradingAttempt || (currentUser?.role !== 'teacher' && !currentUser?.isSuperAdmin)) return;

    const lTotal = Number(gradingAttempt.scores?.listening?.total) || 0;
    const rawLRaw = parseInt(gradingScores.listeningRaw, 10);
    const cleanLRaw = Number.isFinite(rawLRaw)
      ? Math.max(0, lTotal > 0 ? Math.min(lTotal, rawLRaw) : rawLRaw)
      : (gradingAttempt.scores?.listening?.raw || 0);
    const lBand = sanitizeBandScore(gradingScores.listeningBand);

    const rTotal = Number(gradingAttempt.scores?.reading?.total) || 0;
    const rawRRaw = parseInt(gradingScores.readingRaw, 10);
    const cleanRRaw = Number.isFinite(rawRRaw)
      ? Math.max(0, rTotal > 0 ? Math.min(rTotal, rawRRaw) : rawRRaw)
      : (gradingAttempt.scores?.reading?.raw || 0);
    const rBand = sanitizeBandScore(gradingScores.readingBand);

    const isDailyReadingGrading =
      gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill === 'reading';
    const baseScores = {
      ...gradingAttempt.scores,
      listening: {
        ...(gradingAttempt.scores?.listening || {}),
        raw: cleanLRaw,
        total: lTotal,
        band: gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill !== 'listening' ? null : lBand
      },
      reading: {
        ...(gradingAttempt.scores?.reading || {}),
        raw: cleanRRaw,
        total: rTotal,
        band: isDailyReadingGrading || (gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill !== 'reading') ? null : rBand
      }
    };

    const isSingleSpeakingAttempt = gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill === 'speaking';
    const isFullExamAttempt = gradingAttempt.testMode !== 'single_skill';
    const linkedTest = tests.find(t => t.id === gradingAttempt.testId);
    const linkedCfg = linkedTest ? normalizeExamConfig(linkedTest) : null;
    const inferredDailySubScope = String(gradingAttempt.dailySubCategory || '').startsWith('w1_')
      ? 'task1'
      : String(gradingAttempt.dailySubCategory || '') === 'w2_essay'
      ? 'task2'
      : '';
    const writingScope =
      explicitWritingScope ||
      gradingAttempt.writingTaskScope ||
      inferredDailySubScope ||
      linkedCfg?.writingTaskScope ||
      'both';
    const hasIntegratedSpeaking =
      isFullExamAttempt &&
      (Array.isArray(gradingAttempt.speakingRecordings) && gradingAttempt.speakingRecordings.length > 0 ||
        Boolean(linkedCfg?.order?.includes('speaking')) ||
        gradingAttempt.scores?.speaking !== undefined);

    const shouldPublish = Boolean(publishToStudent);
    const nextTeacherGraded = shouldPublish ? true : Boolean(gradingAttempt.teacherGraded);
    const baseAiDetails = editedAiDetails !== undefined ? editedAiDetails : gradingAttempt.aiDetails;
    const nowMs = Date.now();
    const teacherOverrideNoteClean = String(gradingScores.teacherOverrideNote || '').trim();
    const preservedAiOriginal = gradingAttempt.aiOriginalScores || {
      overallBand: gradingAttempt.overallBand ?? null,
      speaking: gradingAttempt.scores?.speaking
        ? {
            band: gradingAttempt.scores.speaking.band ?? null,
            criteria: gradingAttempt.scores.speaking.criteria ? { ...gradingAttempt.scores.speaking.criteria } : null
          }
        : null,
      writing: gradingAttempt.scores?.writing
        ? {
            task1Band: gradingAttempt.scores.writing.task1Band ?? null,
            task2Band: gradingAttempt.scores.writing.task2Band ?? null,
            overallBand: gradingAttempt.scores.writing.overallBand ?? null,
            task1Criteria: gradingAttempt.aiDetails?.task1Criteria
              ? {
                  ta: gradingAttempt.aiDetails.task1Criteria.ta,
                  cc: gradingAttempt.aiDetails.task1Criteria.cc,
                  lr: gradingAttempt.aiDetails.task1Criteria.lr,
                  gra: gradingAttempt.aiDetails.task1Criteria.gra
                }
              : null,
            task2Criteria: gradingAttempt.aiDetails?.task2Criteria
              ? {
                  tr: gradingAttempt.aiDetails.task2Criteria.tr,
                  cc: gradingAttempt.aiDetails.task2Criteria.cc,
                  lr: gradingAttempt.aiDetails.task2Criteria.lr,
                  gra: gradingAttempt.aiDetails.task2Criteria.gra
                }
              : null
          }
        : null,
      capturedAtMs: nowMs
    };

    let updatedAttemptObj;
    if (isSingleSpeakingAttempt) {
      const spFc = sanitizeBandScore(gradingScores.speakingFc);
      const spLr = sanitizeBandScore(gradingScores.speakingLr);
      const spGra = sanitizeBandScore(gradingScores.speakingGra);
      const spPr = sanitizeBandScore(gradingScores.speakingPr);
      const spAuto = roundIeltsBand((spFc + spLr + spGra + spPr) / 4);
      const spManualUsed = Boolean(gradingScores.speakingUseManualOverall);
      const spBand = spManualUsed
        ? sanitizeBandScore(gradingScores.speakingManualOverall)
        : spAuto;
      const nextCrit = {
        fc: spFc,
        lr: spLr,
        gra: spGra,
        pr: spPr
      };
      const nextTeacherOverride = {
        ...(gradingAttempt.teacherOverride || {}),
        speaking: {
          criteria: nextCrit,
          autoBand: spAuto,
          overallBand: spBand,
          manualOverall: spManualUsed ? spBand : null,
          aiOriginalBand: preservedAiOriginal.speaking?.band ?? null,
          aiOriginalCriteria: preservedAiOriginal.speaking?.criteria || null
        },
        note: teacherOverrideNoteClean,
        updatedAtMs: nowMs,
        updatedBy: currentUser?.username || 'teacher',
        updatedByName: currentUser?.name || currentUser?.username || 'Giáo viên'
      };
      updatedAttemptObj = {
        ...gradingAttempt,
        aiOriginalScores: preservedAiOriginal,
        teacherOverride: nextTeacherOverride,
        teacherOverrideNote: teacherOverrideNoteClean,
        teacherGraded: nextTeacherGraded,
        scores: {
          ...baseScores,
          speaking: { band: spBand, criteria: nextCrit }
        },
        speakingAiDetails: {
          ...(gradingAttempt.speakingAiDetails || {}),
          criteria: nextCrit
        },
        overallBand: spBand,
        teacherFeedback: gradingScores.feedback
      };
    } else if (includeWriting && !(gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill !== 'writing')) {
      const t1Crit = writingScope === 'task2'
        ? null
        : {
            ta: sanitizeBandScore(gradingScores.t1Ta),
            cc: sanitizeBandScore(gradingScores.t1Cc),
            lr: sanitizeBandScore(gradingScores.t1Lr),
            gra: sanitizeBandScore(gradingScores.t1Gra)
          };
      const t2Crit = writingScope === 'task1'
        ? null
        : {
            tr: sanitizeBandScore(gradingScores.t2Tr),
            cc: sanitizeBandScore(gradingScores.t2Cc),
            lr: sanitizeBandScore(gradingScores.t2Lr),
            gra: sanitizeBandScore(gradingScores.t2Gra)
          };
      const t1 = writingScope === 'task2' ? null : sanitizeBandScore(gradingScores.task1Band);
      const t2 = writingScope === 'task1' ? null : sanitizeBandScore(gradingScores.task2Band);
      const autoWrBand =
        writingScope === 'task1'
          ? (t1 ?? 0)
          : writingScope === 'task2'
          ? (t2 ?? 0)
          : (t1 ?? 0) > 0 && (t2 ?? 0) === 0
          ? (t1 ?? 0)
          : (t2 ?? 0) > 0 && (t1 ?? 0) === 0
          ? (t2 ?? 0)
          : roundIeltsBand(((t2 ?? 0) * 2 + (t1 ?? 0)) / 3);
      const wrManualUsed = Boolean(gradingScores.writingUseManualOverall);
      const writingOverall = wrManualUsed
        ? sanitizeBandScore(gradingScores.writingManualOverall)
        : autoWrBand;
      const nextScores = {
        ...baseScores,
        writing: {
          task1Band: t1,
          task2Band: t2,
          overallBand: writingOverall,
          ...(t1Crit ? { task1Criteria: t1Crit } : {}),
          ...(t2Crit ? { task2Criteria: t2Crit } : {})
        }
      };
      let nextSpeakingOverride = gradingAttempt.teacherOverride?.speaking || undefined;
      if (hasIntegratedSpeaking) {
        const spFc = sanitizeBandScore(gradingScores.speakingFc);
        const spLr = sanitizeBandScore(gradingScores.speakingLr);
        const spGra = sanitizeBandScore(gradingScores.speakingGra);
        const spPr = sanitizeBandScore(gradingScores.speakingPr);
        const spAuto = roundIeltsBand((spFc + spLr + spGra + spPr) / 4);
        const spManualUsed = Boolean(gradingScores.speakingUseManualOverall);
        const spBand = spManualUsed
          ? sanitizeBandScore(gradingScores.speakingManualOverall)
          : spAuto;
        nextScores.speaking = {
          band: spBand,
          criteria: { fc: spFc, lr: spLr, gra: spGra, pr: spPr }
        };
        nextSpeakingOverride = {
          criteria: { fc: spFc, lr: spLr, gra: spGra, pr: spPr },
          autoBand: spAuto,
          overallBand: spBand,
          manualOverall: spManualUsed ? spBand : null,
          aiOriginalBand: preservedAiOriginal.speaking?.band ?? null,
          aiOriginalCriteria: preservedAiOriginal.speaking?.criteria || null
        };
      }
      const nextTeacherOverride = {
        ...(gradingAttempt.teacherOverride || {}),
        ...(nextSpeakingOverride ? { speaking: nextSpeakingOverride } : {}),
        writing: {
          writingTaskScope: writingScope,
          task1Criteria: t1Crit,
          task2Criteria: t2Crit,
          task1Band: t1,
          task2Band: t2,
          autoBand: autoWrBand,
          overallBand: writingOverall,
          manualOverall: wrManualUsed ? writingOverall : null,
          aiOriginalBand: preservedAiOriginal.writing?.overallBand ?? null,
          aiOriginalTask1Band: preservedAiOriginal.writing?.task1Band ?? null,
          aiOriginalTask2Band: preservedAiOriginal.writing?.task2Band ?? null
        },
        note: teacherOverrideNoteClean,
        updatedAtMs: nowMs,
        updatedBy: currentUser?.username || 'teacher',
        updatedByName: currentUser?.name || currentUser?.username || 'Giáo viên'
      };
      const syncedAiDetails =
        baseAiDetails && typeof baseAiDetails === 'object'
          ? {
              ...baseAiDetails,
              task1Band: t1 ?? 0,
              task2Band: t2 ?? 0,
              overallBand: writingOverall,
              ...(t1Crit
                ? {
                    task1Criteria: {
                      ...(baseAiDetails.task1Criteria || {}),
                      ...t1Crit
                    }
                  }
                : {}),
              ...(t2Crit
                ? {
                    task2Criteria: {
                      ...(baseAiDetails.task2Criteria || {}),
                      ...t2Crit
                    }
                  }
                : {}),
              feedback: gradingScores.feedback || baseAiDetails.feedback || ''
            }
          : baseAiDetails;
      const finalOverall = computeAttemptFinalOverall(nextScores, writingOverall, gradingAttempt);
      updatedAttemptObj = {
        ...gradingAttempt,
        writingTaskScope: writingScope,
        aiOriginalScores: preservedAiOriginal,
        teacherOverride: nextTeacherOverride,
        teacherOverrideNote: teacherOverrideNoteClean,
        teacherGraded: nextTeacherGraded,
        ...(syncedAiDetails ? { aiGraded: true, aiDetails: syncedAiDetails } : {}),
        ...(hasIntegratedSpeaking && nextScores.speaking?.criteria
          ? {
              speakingAiDetails: {
                ...(gradingAttempt.speakingAiDetails || {}),
                criteria: nextScores.speaking.criteria
              }
            }
          : {}),
        scores: nextScores,
        overallBand: finalOverall,
        teacherFeedback: gradingScores.feedback
      };
    } else if (gradingAttempt.testMode === 'single_skill') {
      const finalOverall = computeAttemptFinalOverall(baseScores, 0, gradingAttempt);
      updatedAttemptObj = {
        ...gradingAttempt,
        teacherGraded: true,
        scores: baseScores,
        overallBand: finalOverall,
        teacherFeedback: gradingScores.feedback
      };
    } else {
      const existingWritingOverall = gradingAttempt.scores?.writing?.overallBand;
      const hasWritingBand = typeof existingWritingOverall === 'number';
      const nextOverall = hasWritingBand
        ? computeAttemptFinalOverall(baseScores, existingWritingOverall, gradingAttempt)
        : null;
      updatedAttemptObj = {
        ...gradingAttempt,
        ...(baseAiDetails ? { aiDetails: baseAiDetails } : {}),
        scores: baseScores,
        overallBand: nextOverall,
        teacherFeedback: gradingScores.feedback
      };
    }

    const prevLRaw = Number.isFinite(Number(gradingAttempt.scores?.listening?.raw)) ? Number(gradingAttempt.scores.listening.raw) : 0;
    const prevLBand = gradingAttempt.scores?.listening?.band ?? calculateAutoBand(prevLRaw, lTotal, 'listening');
    const prevRRaw = Number.isFinite(Number(gradingAttempt.scores?.reading?.raw)) ? Number(gradingAttempt.scores.reading.raw) : 0;
    const prevRBand = gradingAttempt.scores?.reading?.band ?? calculateAutoBand(prevRRaw, rTotal, 'reading');
    const includesListening = gradingAttempt.testMode !== 'single_skill' || gradingAttempt.focusSkill === 'listening';
    const includesReading = gradingAttempt.testMode !== 'single_skill' || gradingAttempt.focusSkill === 'reading';
    const objectiveManuallyEdited = Boolean(gradingAttempt.manualObjectiveOverride) ||
      (includesListening && (cleanLRaw !== prevLRaw || lBand !== prevLBand)) ||
      (includesReading && (cleanRRaw !== prevRRaw || rBand !== prevRBand));

    const wasPreviouslyApproved = Boolean(gradingAttempt.teacherGraded);
    if (objectiveManuallyEdited) {
      updatedAttemptObj = { ...updatedAttemptObj, manualObjectiveOverride: true };
    }
    if (inlineAnnotations !== undefined) {
      updatedAttemptObj = { ...updatedAttemptObj, inlineAnnotations };
    }
    const updatedAttempts = attempts.map(att => (att.id === gradingAttempt.id ? updatedAttemptObj : att));

    setAttempts(updatedAttempts);
    dispatchSyncAction('UPSERT_ATTEMPT', { attempt: updatedAttemptObj });
    if (
      updatedAttemptObj.teacherGraded &&
      !wasPreviouslyApproved &&
      updatedAttemptObj.studentId &&
      updatedAttemptObj.studentId !== currentUser?.username
    ) {
      dispatchSyncAction('CREATE_NOTIFICATION', {
        title: `Ms. Như đã duyệt & trả điểm: ${updatedAttemptObj.testTitle}`,
        message: `Bài thi của bạn đã được Ms. Như duyệt xong (Overall Band ${updatedAttemptObj.overallBand ?? '-'}). Vào xem điểm chi tiết, lỗi sai & nhận xét ngay!`,
        type: 'announcement',
        testId: updatedAttemptObj.testId || '',
        targetUsernames: [updatedAttemptObj.studentId]
      });
    }
    setGradingAttempt(null);
    if (!shouldPublish && !wasPreviouslyApproved) {
      showToast('Đã lưu bản nháp điểm số & bảng phân tích AI đã chỉnh sửa (Học sinh CHƯA nhìn thấy)!');
    } else if (isSingleSpeakingAttempt) {
      const crit = updatedAttemptObj.scores?.speaking?.criteria || {};
      showToast(
        `Đã duyệt & trả điểm Speaking: Band ${updatedAttemptObj.overallBand} (FC ${crit.fc ?? '-'} · LR ${crit.lr ?? '-'} · GRA ${crit.gra ?? '-'} · PR ${crit.pr ?? '-'})!`
      );
    } else if (gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill === 'listening') {
      showToast(`Đã lưu điểm Daily Listening: Band ${updatedAttemptObj.overallBand} (${cleanLRaw}/${lTotal} câu)!`);
    } else if (gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill === 'reading') {
      const pct = rTotal > 0 ? Math.round((cleanRRaw / rTotal) * 100) : 0;
      showToast(`Đã lưu điểm Daily Reading: ${cleanRRaw}/${rTotal} câu (${pct}%)!`);
    } else if (gradingAttempt.testMode === 'single_skill' && gradingAttempt.focusSkill === 'writing') {
      showToast(
        `Đã duyệt & trả điểm Daily Writing: Band ${updatedAttemptObj.overallBand}!`
      );
    } else {
      const spSuffix = typeof updatedAttemptObj.scores?.speaking?.band === 'number'
        ? ` · Speaking ${updatedAttemptObj.scores.speaking.band}`
        : '';
      showToast(
        includeWriting
          ? `Đã duyệt & trả điểm 4 kỹ năng: Listening ${lBand} · Reading ${rBand} · Writing ${updatedAttemptObj.scores?.writing?.overallBand ?? '-'}${spSuffix} · Overall ${updatedAttemptObj.overallBand}`
          : `Đã cập nhật điểm Listening ${lBand} & Reading ${rBand}!`
      );
    }
  };

  const handleBatchTeacherGrade = (
    attemptIds = [],
    { feedbackText = '', approvePending = true, notifyStudents = true } = {}
  ) => {
    if (currentUser?.role !== 'teacher') return;
    const idSet = new Set(Array.isArray(attemptIds) ? attemptIds : []);
    if (idSet.size === 0) return;

    let updatedCount = 0;
    const updatedMap = new Map();
    const notificationsByTest = new Map();

    const nextAttempts = attempts.map(att => {
      if (!idSet.has(att.id)) return att;
      const wasApproved = Boolean(att.teacherGraded);
      const nextTeacherGraded = approvePending ? true : wasApproved;
      const mergedFeedback = feedbackText
        ? appendSnippetFeedback(att.teacherFeedback, feedbackText)
        : att.teacherFeedback;

      let nextScores = att.scores || {};
      let nextOverall = att.overallBand;
      if (att.testMode === 'single_skill' && att.focusSkill === 'writing') {
        const aiOverall = Number(att.aiDetails?.overallBand);
        if (nextScores?.writing?.overallBand == null && Number.isFinite(aiOverall) && aiOverall > 0) {
          nextScores = {
            ...nextScores,
            writing: {
              ...(nextScores.writing || {}),
              task1Band: att.writingTaskScope === 'task2' ? null : (Number(att.aiDetails?.task1Band) || aiOverall),
              task2Band: att.writingTaskScope === 'task1' ? null : (Number(att.aiDetails?.task2Band) || aiOverall),
              overallBand: aiOverall
            }
          };
          nextOverall = aiOverall;
        }
      } else if (att.testMode === 'single_skill' && att.focusSkill === 'speaking') {
        const aiSpBand = Number(att.speakingAiDetails?.overallBand || att.scores?.speaking?.band);
        if ((nextOverall == null || nextOverall === '') && Number.isFinite(aiSpBand) && aiSpBand > 0) {
          const normalizedSpBand = roundIeltsBand(aiSpBand);
          nextScores = {
            ...nextScores,
            speaking: {
              ...(nextScores.speaking || {}),
              band: normalizedSpBand
            }
          };
          nextOverall = normalizedSpBand;
        }
      } else if (nextOverall == null && nextScores?.writing?.overallBand != null) {
        nextOverall = computeAttemptFinalOverall(nextScores, nextScores.writing.overallBand, att);
      }

      const nextAtt = {
        ...att,
        teacherGraded: nextTeacherGraded,
        ...(mergedFeedback !== undefined ? { teacherFeedback: mergedFeedback } : {}),
        scores: nextScores,
        overallBand: nextOverall
      };
      updatedCount += 1;
      updatedMap.set(att.id, nextAtt);

      if (
        notifyStudents &&
        nextAtt.teacherGraded &&
        att.studentId &&
        att.studentId !== currentUser?.username
      ) {
        const key = `${nextAtt.testId || ''}|${nextAtt.testTitle || ''}`;
        if (!notificationsByTest.has(key)) {
          notificationsByTest.set(key, {
            testId: nextAtt.testId || '',
            testTitle: nextAtt.testTitle || 'Bài luyện tập',
            usernames: new Set()
          });
        }
        notificationsByTest.get(key).usernames.add(att.studentId);
      }
      return nextAtt;
    });

    if (updatedCount === 0) return;
    setAttempts(nextAttempts);
    updatedMap.forEach(nextAtt => {
      dispatchSyncAction('UPSERT_ATTEMPT', { attempt: nextAtt });
    });
    notificationsByTest.forEach(group => {
      const targetUsernames = Array.from(group.usernames);
      if (targetUsernames.length === 0) return;
      dispatchSyncAction('CREATE_NOTIFICATION', {
        title: `Ms. Như đã chấm & nhận xét: ${group.testTitle}`,
        message: feedbackText
          ? `Giáo viên đã duyệt bài và gửi nhận xét: "${feedbackText.slice(0, 140)}". Vào Kết quả để xem chi tiết!`
          : `Bài làm "${group.testTitle}" của bạn đã được Ms. Như duyệt xong. Vào xem kết quả ngay!`,
        type: 'announcement',
        testId: group.testId,
        targetUsernames
      });
    });
    showToast(`Đã chấm/duyệt hàng loạt ${updatedCount} bài làm thành công!`);
  };

  // Highlighter and Notes
  const dismissSelectionToolbar = () => {
    setSelectedPassageText('');
    setSelectionCoords(null);
    selectedPassageRangeRef.current = null;
  };

  const handlePassageTextSelect = (e) => {
    // Never trigger highlight toolbar on right-click / non-primary mouse button
    if (e && typeof e.button === 'number' && e.button !== 0) {
      return;
    }
    const selection = window.getSelection();
    const selectedText = selection ? selection.toString().trim() : '';
    if (!selectedText) {
      return;
    }
    let nextCoords = null;
    let rangeMeta = null;
    try {
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (rect && (rect.width > 0 || rect.height > 0)) {
          const vw = window.innerWidth || 1280;
          const vh = window.innerHeight || 720;
          const centerX = rect.left + rect.width / 2;
          const clampedX = Math.max(175, Math.min(vw - 175, centerX));
          const preferredY = rect.top > 125 ? rect.top - 52 : rect.bottom + 10;
          const clampedY = Math.max(70, Math.min(vh - 76, preferredY));
          nextCoords = { x: Math.round(clampedX), y: Math.round(clampedY) };
        }
        // Compute exact character offset inside the single closest [data-highlight-scope] container
        // so manual highlighting ONLY highlights the exact selected span (never auto-highlights matching words elsewhere!)
        const startEl =
          range.startContainer?.nodeType === 1
            ? range.startContainer
            : range.startContainer?.parentElement;
        const endEl =
          range.endContainer?.nodeType === 1
            ? range.endContainer
            : range.endContainer?.parentElement;
        const startScopeEl = startEl?.closest?.('[data-highlight-scope]') || null;
        const endScopeEl = endEl?.closest?.('[data-highlight-scope]') || null;
        const computeScopedRange = (scopeEl, useRangeStart, useRangeEnd) => {
          const scopeKey = scopeEl?.getAttribute?.('data-highlight-scope') || '';
          if (!scopeKey) return null;
          const totalLen = (scopeEl.textContent || '').length;
          if (totalLen <= 0) return null;
          let startOffset = 0;
          let endOffset = totalLen;
          if (useRangeStart) {
            const preRange = document.createRange();
            preRange.selectNodeContents(scopeEl);
            preRange.setEnd(range.startContainer, range.startOffset);
            startOffset = preRange.toString().length;
          }
          if (useRangeEnd) {
            const endPre = document.createRange();
            endPre.selectNodeContents(scopeEl);
            endPre.setEnd(range.endContainer, range.endOffset);
            endOffset = endPre.toString().length;
          }
          const sliceRaw = (scopeEl.textContent || '').slice(startOffset, endOffset);
          const leadingWs = sliceRaw.length - sliceRaw.trimStart().length;
          const trailingWs = sliceRaw.length - sliceRaw.trimEnd().length;
          const cleanStart = Math.max(0, startOffset + leadingWs);
          const cleanEnd = Math.min(totalLen, endOffset - trailingWs);
          if (cleanEnd <= cleanStart) return null;
          return {
            scopeKey,
            startOffset: cleanStart,
            endOffset: cleanEnd,
            text: (scopeEl.textContent || '').slice(cleanStart, cleanEnd)
          };
        };

        if (startScopeEl && startScopeEl === endScopeEl) {
          const single = computeScopedRange(startScopeEl, true, true);
          if (single) rangeMeta = { ranges: [single] };
        } else if (!startScopeEl && endScopeEl) {
          // Selection started on non-scoped prefix (e.g. bold paragraph letter "A") and ended inside paragraph scope
          const clamped = computeScopedRange(endScopeEl, false, true);
          if (clamped) rangeMeta = { ranges: [clamped] };
        } else if (startScopeEl && !endScopeEl) {
          const clamped = computeScopedRange(startScopeEl, true, false);
          if (clamped) rangeMeta = { ranges: [clamped] };
        } else if (startScopeEl && endScopeEl && startScopeEl !== endScopeEl) {
          // Multi-paragraph selection: split cleanly across the intersected start & end scopes
          const r1 = computeScopedRange(startScopeEl, true, false);
          const r2 = computeScopedRange(endScopeEl, false, true);
          const parts = [r1, r2].filter(Boolean);
          if (parts.length > 0) rangeMeta = { ranges: parts };
        }
      }
    } catch (_e) {
      nextCoords = null;
      rangeMeta = null;
    }
    selectedPassageRangeRef.current = rangeMeta;
    setSelectionCoords(nextCoords);
    setSelectedPassageText(selectedText);
  };

  const addHighlight = (color) => {
    if (!selectedPassageText) return;
    const rangeMeta = selectedPassageRangeRef.current;
    const incomingRanges = Array.isArray(rangeMeta?.ranges)
      ? rangeMeta.ranges
      : rangeMeta?.scopeKey
      ? [{ ...rangeMeta, text: selectedPassageText }]
      : [];
    if (incomingRanges.length === 0) {
      dismissSelectionToolbar();
      return;
    }
    const baseId = Date.now() + Math.floor(Math.random() * 1000);
    setExamState(prev => {
      // Remove any existing highlights in the same scope that overlap the new range so ghost duplicates never accumulate
      const kept = (prev.highlights || []).filter(existing => {
        if (!existing?.scopeKey) return true;
        return !incomingRanges.some(
          nr =>
            nr.scopeKey === existing.scopeKey &&
            Math.max(Number(existing.startOffset), nr.startOffset) < Math.min(Number(existing.endOffset), nr.endOffset)
        );
      });
      const added = incomingRanges.map((nr, idx) => ({
        id: baseId + idx,
        text: nr.text || selectedPassageText,
        color,
        scopeKey: nr.scopeKey,
        startOffset: nr.startOffset,
        endOffset: nr.endOffset
      }));
      return {
        ...prev,
        highlights: [...kept, ...added]
      };
    });
    dismissSelectionToolbar();
  };

  const removeHighlight = (highlightId) => {
    if (!highlightId) return;
    setExamState(prev => ({
      ...prev,
      highlights: (prev.highlights || []).filter(item => item.id !== highlightId)
    }));
  };

  const addNote = (customNoteText = null) => {
    if (!selectedPassageText) return;
    const noteContent =
      typeof customNoteText === 'string'
        ? customNoteText.trim()
        : prompt('Nhập ghi chú cho đoạn văn bản đã chọn:', '');
    if (noteContent) {
      setExamState(prev => ({
        ...prev,
        notes: [...prev.notes, { id: Date.now(), text: selectedPassageText, note: noteContent }]
      }));
    }
    dismissSelectionToolbar();
  };

  const handleCopyInternalExamText = async (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    await recordInternalCopy(clean);
    showToast('Đã sao chép văn bản nội bộ (chỉ dán được vào phần bài làm trong bài thi)!', 'info');
  };

  // Exam Builder (presetCategory: 'real_exam' | 'periodic_mock')
  const openExamBuilder = (testToEdit = null, initialTab = 'general', initialClassIds = [], presetCategory = 'real_exam') => {
    setEditingTest(testToEdit || null);
    setBuilderListeningIdx(0);
    setBuilderReadingIdx(0);
    if (testToEdit) {
      const cloned = JSON.parse(JSON.stringify(testToEdit));
      const cfg = normalizeExamConfig(cloned);
      const tracks = getListeningTracks(cloned.listening);
      const passages = getReadingPassages(cloned.reading);
      const ensureUniqueQuestionIdsAndCleanOptions = (list = [], prefix = 'q') => {
        const seenIds = new Set();
        return (Array.isArray(list) ? list : []).map((q, idx) => {
          if (!q || typeof q !== 'object') return q;
          let safeId = String(q.id || '').trim();
          if (!safeId || seenIds.has(safeId)) {
            safeId = `${prefix}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
          }
          seenIds.add(safeId);
          const cleanOpts = Array.isArray(q.options)
            ? q.options.map(opt => String(opt ?? '').replace(/\u00a0/g, ' ').trim())
            : [];
          const matchedSingle =
            cleanOpts.length > 0 && q.correctAnswer
              ? (matchChoiceOption(q.correctAnswer, cleanOpts) || String(q.correctAnswer).replace(/\u00a0/g, ' ').trim())
              : q.correctAnswer;
          return {
            ...q,
            id: safeId,
            ...(Array.isArray(q.options) ? { options: cleanOpts } : {}),
            ...(matchedSingle !== undefined ? { correctAnswer: matchedSingle } : {})
          };
        });
      };
      setTestForm({
        ...cloned,
        visibility: cfg.visibility,
        examCategory: cfg.examCategory,
        dailySubCategory: cfg.dailySubCategory,
        writingTaskScope: cfg.writingTaskScope,
        examPurpose: cfg.examPurpose,
        examPassword: cfg.examPassword,
        hasExamPassword: cfg.hasExamPassword,
        hashtags: cfg.hashtags,
        maxAttempts: cfg.maxAttempts,
        sequentialMode: cfg.sequentialMode,
        allowEarlyNextSection: cfg.allowEarlyNextSection,
        antiCheatEnabled: cfg.antiCheatEnabled,
        allowInternalCopyPaste: cfg.allowInternalCopyPaste,
        enableLiveMonitor: cfg.enableLiveMonitor,
        maxViolations: cfg.maxViolations,
        assignedClassIds: cfg.assignedClassIds,
        sectionOrder: cfg.order,
        sectionDurations: cfg.durations,
        allowViewAnswers: cloned.allowViewAnswers ?? false,
        listening: {
          audioUrl: tracks[0]?.audioUrl || '',
          audioFileName: tracks[0]?.audioFileName || '',
          imageUrl: tracks[0]?.imageUrl || '',
          imageFileName: tracks[0]?.imageFileName || '',
          contextText: tracks[0]?.contextText || '',
          transcript: tracks[0]?.transcript || '',
          ...(cloned.listening || {}),
          questions: ensureUniqueQuestionIdsAndCleanOptions(cloned.listening?.questions || [], 'lq'),
          tracks
        },
        reading: {
          passageTitle: passages[0]?.title || '',
          passageText: passages[0]?.passageText || '',
          imageUrl: passages[0]?.imageUrl || '',
          imageFileName: passages[0]?.imageFileName || '',
          ...(cloned.reading || {}),
          questions: ensureUniqueQuestionIdsAndCleanOptions(cloned.reading?.questions || [], 'rq'),
          passages
        },
        writing: {
          task1: { prompt: '', minWords: 150, imageUrl: '', modelAnswer: '', ...(cloned.writing?.task1 || {}) },
          task2: { prompt: '', minWords: 250, modelAnswer: '', ...(cloned.writing?.task2 || {}) }
        },
        speaking: { ...createDefaultSpeakingSection(), ...(cloned.speaking || {}) }
      });
    } else {
      const payCfgNorm = normalizePaymentConfig(paymentConfig || {});
      const isPeriodicPreset = presetCategory === 'periodic_mock';
      const presetPrice = isPeriodicPreset
        ? (payCfgNorm.periodicMockPrice || 300000)
        : (payCfgNorm.defaultExamPriceVnd || 100000);
      setTestForm({
        ...createEmptyTestForm(),
        id: 'test-' + Date.now(),
        assignedClassIds: Array.isArray(initialClassIds) ? Array.from(new Set(initialClassIds.filter(Boolean))) : [],
        examCategory: isPeriodicPreset ? 'periodic_mock' : 'real_exam',
        examPurpose: isPeriodicPreset ? 'periodic_mock' : 'real_exam',
        priceVnd: presetPrice,
        maxAttempts: 1,
        title: isPeriodicPreset
          ? 'Mock Test Định Kỳ IELTS Full 4 Kỹ Năng (3 Tháng/Lần)'
          : 'Đề Thực Chiến IELTS Full 4 Kỹ Năng Mới',
        description: isPeriodicPreset
          ? 'Kỳ thi Mock Test Định Kỳ 3 tháng/lần đủ 4 kỹ năng Listening, Reading, Writing và Speaking do Ms. Như trực tiếp duyệt chấm (1 lượt thi thật).'
          : 'Đề thi thực chiến đủ 4 kỹ năng Listening, Reading, Writing và Speaking (1 lượt thi thật, áp dụng đề lẻ 100k hoặc Combo 3/5/8/10 đề).',
        createdAt: new Date().toISOString().split('T')[0],
        listening: {
          audioUrl: '',
          audioFileName: '',
          imageUrl: '',
          imageFileName: '',
          contextText: '',
          clozeText: '',
          transcript: '',
          tracks: [
            {
              id: 'track-1',
              title: 'Part 1: Listening Part 1 (Q1–10)',
              audioUrl: '',
              audioFileName: '',
              imageUrl: '',
              imageFileName: '',
              contextText: '',
              clozeText: '',
              transcript: ''
            },
            {
              id: 'track-2',
              title: 'Part 2: Listening Part 2 (Q11–20)',
              audioUrl: '',
              audioFileName: '',
              imageUrl: '',
              imageFileName: '',
              contextText: '',
              clozeText: '',
              transcript: ''
            },
            {
              id: 'track-3',
              title: 'Part 3: Listening Part 3 (Q21–30)',
              audioUrl: '',
              audioFileName: '',
              imageUrl: '',
              imageFileName: '',
              contextText: '',
              clozeText: '',
              transcript: ''
            },
            {
              id: 'track-4',
              title: 'Part 4: Listening Part 4 (Q31–40)',
              audioUrl: '',
              audioFileName: '',
              imageUrl: '',
              imageFileName: '',
              contextText: '',
              clozeText: '',
              transcript: ''
            }
          ],
          questions: []
        },
        reading: {
          passageTitle: 'Passage 1: Reading Passage 1 (Q1–13)',
          passageText: '',
          clozeText: '',
          imageUrl: '',
          imageFileName: '',
          passages: [
            {
              id: 'passage-1',
              title: 'Passage 1: Reading Passage 1 (Q1–13)',
              imageUrl: '',
              imageFileName: '',
              passageText: '',
              clozeText: ''
            },
            {
              id: 'passage-2',
              title: 'Passage 2: Reading Passage 2 (Q14–26)',
              imageUrl: '',
              imageFileName: '',
              passageText: '',
              clozeText: ''
            },
            {
              id: 'passage-3',
              title: 'Passage 3: Reading Passage 3 (Q27–40)',
              imageUrl: '',
              imageFileName: '',
              passageText: '',
              clozeText: ''
            }
          ],
          questions: []
        },
        writing: {
          task1: {
            prompt: 'Task 1: The chart below shows changes in energy consumption between 2010 and 2025. Summarise the information by selecting and reporting the main features.',
            minWords: 150,
            imageUrl: '',
            modelAnswer: ''
          },
          task2: {
            prompt: 'Task 2: Some people think that universities should provide graduates with the knowledge and skills needed in the workplace. Others think that the true function of a university is to give access to knowledge for its own sake. Discuss both views and give your opinion.',
            minWords: 250,
            modelAnswer: ''
          }
        },
        speaking: createDefaultSpeakingSection()
      });
    }
    if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME'].includes(view)) {
      setPreviousView(view);
    }
    setBuilderTab(initialTab || 'general');
    setView('EXAM_BUILDER');
  };

  const openSingleSkillBuilder = (skill = 'speaking', testToEdit = null, initialClassIds = [], subOpts = {}) => {
    if (testToEdit) {
      openExamBuilder(testToEdit, skill || 'general');
      return;
    }
    if (['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME'].includes(view)) {
      setPreviousView(view);
    }
    setEditingTest(null);
    setBuilderListeningIdx(0);
    setBuilderReadingIdx(0);
    const cleanClassIds = Array.isArray(initialClassIds) ? Array.from(new Set(initialClassIds.filter(Boolean))) : [];
    const baseSingleForm = createEmptySingleSkillTestForm(skill, subOpts);
    let nextSpeaking = baseSingleForm.speaking;
    let extraSingleFields = {};
    const requestedDailySub = String(subOpts?.dailySubCategory || '').trim();
    if (skill === 'speaking') {
      nextSpeaking = createDefaultSpeakingSection({
        speakingTrack: 'general',
        isForecast: true,
        hashtags: ['#CayForecastMsNhu']
      });
      extraSingleFields = {
        title: 'Cày Forecast Speaking Cùng Ms. Như Mới',
        hashtags: ['#CayForecastMsNhu'],
        dailySubCategory: 'speaking_forecast'
      };
    }
    setTestForm({
      ...baseSingleForm,
      ...extraSingleFields,
      speaking: nextSpeaking,
      assignedClassIds: cleanClassIds
    });
    setBuilderTab(skill);
    setView('EXAM_BUILDER');
  };

  // Upload Audio & Optional Media for Listening (Teacher Builder - supports multiple topics)
  const readFileAsDataUrl = (file, onLoad) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => onLoad(ev.target.result);
    reader.readAsDataURL(file);
  };

  const updateListeningTrackField = (idx, patch) => {
    setTestForm(prev => {
      const tracks = getListeningTracks(prev.listening);
      const updatedTracks = tracks.map((tr, i) => (i === idx ? { ...tr, ...patch } : tr));
      const first = updatedTracks[0] || {};
      const firstAudioTrack = updatedTracks.find(tr => String(tr?.audioUrl || '').trim()) || first;
      return {
        ...prev,
        listening: {
          ...prev.listening,
          tracks: updatedTracks,
          audioUrl: firstAudioTrack.audioUrl || '',
          audioFileName: firstAudioTrack.audioFileName || '',
          imageUrl: first.imageUrl || '',
          imageFileName: first.imageFileName || '',
          contextText: first.contextText || '',
          transcript: first.transcript || ''
        }
      };
    });
  };

  const handleAudioFileUpload = async (e, targetIdx = builderListeningIdx) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
      alert('File âm thanh quá lớn (giới hạn tối đa 100MB/file).');
      input.value = '';
      return;
    }
    try {
      const uploaded = await uploadSpeakingRecording({
        blob: file,
        audioId: `spk_prompt_listening_${Date.now()}_${targetIdx}_${Math.random().toString(36).slice(2, 7)}`,
        mimeType: file.type || 'audio/mpeg',
        questionId: `listening_topic_${targetIdx + 1}`
      });
      if (!uploaded?.audioUrl) throw new Error('Máy chủ chưa lưu được file âm thanh.');
      updateListeningTrackField(targetIdx, {
        audioUrl: uploaded.audioUrl,
        audioFileName: file.name
      });
      showToast(`Đã tải lên file ghi âm Chủ đề ${targetIdx + 1}: ${file.name}`);
    } catch (error) {
      showToast(error?.message || 'Không thể tải file âm thanh lên. Vui lòng thử lại hoặc dùng Link URL.', 'error');
    } finally {
      input.value = '';
    }
  };

  const handleListeningImageUpload = (e, targetIdx = builderListeningIdx) => {
    const file = e.target.files?.[0];
    readFileAsDataUrl(file, (dataUrl) => {
      updateListeningTrackField(targetIdx, {
        imageUrl: dataUrl,
        imageFileName: file.name
      });
      showToast(`Đã thêm ảnh Chủ đề nghe số ${targetIdx + 1}: ${file.name}`);
    });
  };

  // Upload Image for Reading Passage (Teacher Builder - supports multiple passages)
  const updateReadingPassageField = (idx, patch) => {
    setTestForm(prev => {
      const passages = getReadingPassages(prev.reading);
      const updatedPassages = passages.map((p, i) => (i === idx ? { ...p, ...patch } : p));
      const first = updatedPassages[0] || {};
      return {
        ...prev,
        reading: {
          ...prev.reading,
          passages: updatedPassages,
          passageTitle: first.title || '',
          passageText: first.passageText || '',
          imageUrl: first.imageUrl || '',
          imageFileName: first.imageFileName || ''
        }
      };
    });
  };

  const handleReadingImageUpload = (e, targetIdx = builderReadingIdx) => {
    const file = e.target.files?.[0];
    readFileAsDataUrl(file, (dataUrl) => {
      updateReadingPassageField(targetIdx, {
        imageUrl: dataUrl,
        imageFileName: file.name
      });
      showToast(`Đã thêm ảnh bài đọc số ${targetIdx + 1}: ${file.name}`);
    });
  };

  // Upload Chart Image for Writing Task 1 (Teacher Builder)
  const handleWritingTask1ImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setTestForm(prev => ({
        ...prev,
        writing: {
          ...prev.writing,
          task1: {
            ...prev.writing.task1,
            imageUrl: ev.target.result
          }
        }
      }));
      showToast(`Đã thêm ảnh biểu đồ Writing Task 1: ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  // Question CRUD Helpers for Listening & Reading Builder (all 11 Reading + 6 Listening types)
  const addQuestionToSkill = (skill, questionType = 'mcq') => {
    const currentQuestions = testForm[skill]?.questions || [];
    const existingEndNums = currentQuestions.map((q, idx) => {
      const start = getQuestionDisplayNumber(q, idx + 1);
      const end = Number(q?.questionEndNumber) > start ? Number(q.questionEndNumber) : start;
      return end;
    });
    const nextNum = existingEndNums.length > 0 ? Math.max(...existingEndNums) + 1 : 1;
    const defaults = buildDefaultQuestionFields(questionType, skill);
    const newQ = {
      id: `${skill[0]}q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...defaults,
      source: 'manual',
      questionNumber: nextNum,
      question: `${nextNum}. Nhập nội dung câu hỏi số ${nextNum}...`,
      ...(skill === 'reading' ? { passageIdx: builderReadingIdx } : {}),
      ...(skill === 'listening' ? { trackIdx: builderListeningIdx } : {})
    };
    setTestForm(prev => ({
      ...prev,
      [skill]: {
        ...prev[skill],
        questions: [...(prev[skill]?.questions || []), newQ]
      }
    }));
  };

  const updateQuestionInSkill = (skill, qId, field, value) => {
    setTestForm(prev => ({
      ...prev,
      [skill]: {
        ...prev[skill],
        questions: (prev[skill]?.questions || []).map(q => {
          if (q.id !== qId) return q;
          if (field === 'type') {
            const defaults = buildDefaultQuestionFields(value, skill, q.options);
            return { ...q, ...defaults };
          }
          if (field === 'correctAnswers') {
            const correctAnswers = Array.isArray(value) ? value : [];
            return {
              ...q,
              correctAnswers,
              correctAnswer: correctAnswers[0] || '',
              requiredSelections: q.type === 'mcq' ? Math.max(1, correctAnswers.length) : 1
            };
          }
          if (field === 'correctAnswer') {
            const cleanVal = typeof value === 'string' ? value.replace(/\u00a0/g, ' ').trim() : value;
            if (q.type !== 'mcq') {
              const nextQ = { ...q, correctAnswer: cleanVal };
              delete nextQ.correctAnswers;
              return nextQ;
            }
            return { ...q, correctAnswer: cleanVal };
          }
          if (field === 'options') {
            const previousCorrectAnswers = getQuestionCorrectAnswers(q);
            const nextCorrectAnswers = previousCorrectAnswers
              .map(answer => {
                if (value.includes(answer)) return answer;
                const canonical = matchChoiceOption(answer, value);
                if (canonical) {
                  const normC = canonical.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
                  const hit = value.find(
                    opt => String(opt ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase() === normC
                  );
                  if (hit !== undefined) return hit;
                }
                return '';
              })
              .filter(Boolean);
            return {
              ...q,
              options: value,
              ...(q.type === 'mcq'
                ? {
                    correctAnswers: nextCorrectAnswers,
                    requiredSelections: Math.max(1, nextCorrectAnswers.length)
                  }
                : { correctAnswers: [] }),
              correctAnswer: nextCorrectAnswers[0] || ''
            };
          }
          return { ...q, [field]: value };
        })
      }
    }));
  };

  const updateOptionInSkill = (skill, qId, optIdx, newValue) => {
    setTestForm(prev => ({
      ...prev,
      [skill]: {
        ...prev[skill],
        questions: (prev[skill]?.questions || []).map(q => {
          if (q.id !== qId) return q;
          const oldOpt = q.options[optIdx];
          const updatedOpts = [...q.options];
          updatedOpts[optIdx] = newValue;
          const normStr = s => String(s ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
          const oldCanonical = matchChoiceOption(q.correctAnswer, q.options);
          const isOldSelectedSingle =
            normStr(q.correctAnswer) === normStr(oldOpt) ||
            (oldCanonical && normStr(oldCanonical) === normStr(oldOpt));
          const existingCorrectAnswers = q.type === 'mcq' ? getQuestionCorrectAnswers(q) : [];
          const updatedCorrectAnswers = existingCorrectAnswers.map(answer => {
            const ansCanonical = matchChoiceOption(answer, q.options);
            return normStr(answer) === normStr(oldOpt) || (ansCanonical && normStr(ansCanonical) === normStr(oldOpt))
              ? newValue
              : answer;
          });
          const updatedCorrect = q.type === 'mcq'
            ? updatedCorrectAnswers[0] || ''
            : isOldSelectedSingle
            ? newValue
            : q.correctAnswer;
          const nextQ = {
            ...q,
            options: updatedOpts,
            correctAnswer: updatedCorrect,
            ...(q.type === 'mcq'
              ? {
                  correctAnswers: updatedCorrectAnswers,
                  requiredSelections: Math.max(1, updatedCorrectAnswers.length)
                }
              : {})
          };
          if (q.type !== 'mcq') delete nextQ.correctAnswers;
          return nextQ;
        })
      }
    }));
  };

  const removeQuestionFromSkill = (skill, qId) => {
    setTestForm(prev => ({
      ...prev,
      [skill]: {
        ...prev[skill],
        questions: (prev[skill]?.questions || []).filter(q => q.id !== qId)
      }
    }));
  };

  const handleSaveTestBuilder = async () => {
    if (saveBuilderLockRef.current) return;
    if (!testForm.title.trim()) {
      setBuilderTab('general');
      showToast('Vui lòng nhập Tên Đề Thi ở tab Thông Tin Chung trước khi lưu!', 'error');
      setTimeout(() => document.getElementById('builder-test-title-input')?.focus(), 60);
      return;
    }
    const cfg = normalizeExamConfig(testForm);
    if (cfg.scheduleMode !== 'flexible' && !cfg.dueAt) {
      setBuilderTab('general');
      showToast('Vui lòng chọn Hạn chót nộp bài (hoặc chuyển sang Làm khi nào cũng được)!', 'error');
      return;
    }
    if (cfg.openAt && cfg.dueAt && cfg.openAt >= cfg.dueAt) {
      setBuilderTab('general');
      showToast('Giờ bắt đầu mở đề phải sớm hơn Hạn chót nộp bài!', 'error');
      return;
    }
    saveBuilderLockRef.current = true;
    try {
    const cleanSavedQuestions = (list = [], prefix = 'q') => {
      const seenIds = new Set();
      return (Array.isArray(list) ? list : []).map((q, idx) => {
        if (!q || typeof q !== 'object') return q;
        let safeId = String(q.id || '').trim();
        if (!safeId || seenIds.has(safeId)) {
          safeId = `${prefix}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        }
        seenIds.add(safeId);
        const cleanOpts = Array.isArray(q.options)
          ? q.options.map(opt => String(opt ?? '').replace(/\u00a0/g, ' ').trim()).filter(Boolean)
          : [];
        const rawAns = String(q.correctAnswer ?? '').replace(/\u00a0/g, ' ').trim();
        const canonicalSingle = cleanOpts.length > 0 && rawAns
          ? (matchChoiceOption(rawAns, cleanOpts) || rawAns)
          : rawAns;
        const nextQ = {
          ...q,
          id: safeId,
          options: cleanOpts,
          correctAnswer: canonicalSingle
        };
        if (q.type === 'mcq' && Array.isArray(q.correctAnswers)) {
          nextQ.correctAnswers = Array.from(
            new Set(
              q.correctAnswers
                .map(a => {
                  const cleanA = String(a ?? '').replace(/\u00a0/g, ' ').trim();
                  return cleanOpts.length > 0 && cleanA ? (matchChoiceOption(cleanA, cleanOpts) || cleanA) : cleanA;
                })
                .filter(Boolean)
            )
          );
          if (!nextQ.correctAnswer && nextQ.correctAnswers[0]) {
            nextQ.correctAnswer = nextQ.correctAnswers[0];
          }
        } else if (q.type !== 'mcq') {
          delete nextQ.correctAnswers;
        }
        return nextQ;
      });
    };
    const tracks = getListeningTracks(testForm.listening).map(tr => ({
      ...tr,
      clozeText: sortClozeTextSectionsByBlankNumber(tr.clozeText || '')
    }));
    const firstTrack = tracks[0] || {};
    const firstAudioTrack = tracks.find(tr => String(tr?.audioUrl || '').trim()) || firstTrack;
    const passages = getReadingPassages(testForm.reading).map(ps => ({
      ...ps,
      clozeText: sortClozeTextSectionsByBlankNumber(ps.clozeText || '')
    }));
    const firstPassage = passages[0] || {};

    const sortQuestionsByScopeAndNumber = (list, scopeField) =>
      [...(Array.isArray(list) ? list : [])]
        .map((q, idx) => ({
          q,
          idx,
          scopeVal: typeof q?.[scopeField] === 'number' ? q[scopeField] : 0,
          qNum: getQuestionDisplayNumber(q, idx + 1)
        }))
        .sort((a, b) => a.scopeVal - b.scopeVal || a.qNum - b.qNum || a.idx - b.idx)
        .map(item => item.q);

    let syncedListeningQs = Array.isArray(testForm.listening?.questions) ? [...testForm.listening.questions] : [];
    tracks.forEach((tr, idx) => {
      if (String(tr.clozeText || '').trim()) {
        syncedListeningQs = syncClozeBlanksWithQuestions({
          clozeText: tr.clozeText,
          existingQuestions: syncedListeningQs,
          scopeField: 'trackIdx',
          scopeIdx: idx,
          skill: 'listening'
        });
      }
    });
    syncedListeningQs = cleanSavedQuestions(sortQuestionsByScopeAndNumber(syncedListeningQs, 'trackIdx'), 'lq');

    let syncedReadingQs = Array.isArray(testForm.reading?.questions) ? [...testForm.reading.questions] : [];
    passages.forEach((ps, idx) => {
      if (String(ps.clozeText || '').trim()) {
        syncedReadingQs = syncClozeBlanksWithQuestions({
          clozeText: ps.clozeText,
          existingQuestions: syncedReadingQs,
          scopeField: 'passageIdx',
          scopeIdx: idx,
          skill: 'reading'
        });
      }
    });
    syncedReadingQs = cleanSavedQuestions(sortQuestionsByScopeAndNumber(syncedReadingQs, 'passageIdx'), 'rq');

    const rawSp = normalizeSpeakingSection(testForm.speaking);
    const mergedSpeakingPass =
      cfg.focusSkill === 'speaking'
        ? String(rawSp.roomPassword || cfg.examPassword || '').trim()
        : rawSp.roomPassword;
    const mergedSpeakingHasPass =
      cfg.focusSkill === 'speaking'
        ? Boolean(mergedSpeakingPass || rawSp.hasRoomPassword || testForm.hasExamPassword)
        : rawSp.hasRoomPassword;
    const syncedSpeaking =
      cfg.focusSkill === 'speaking'
        ? {
            ...rawSp,
            speakingTrack:
              rawSp.speakingTrack === 'daily'
                ? 'daily'
                : mergedSpeakingHasPass || cfg.examPurpose === 'real_exam'
                ? 'exam_room'
                : rawSp.speakingTrack,
            roomPassword: mergedSpeakingPass,
            hasRoomPassword: mergedSpeakingHasPass,
            hashtags: cfg.hashtags
          }
        : rawSp;

    const normalizedTest = {
      ...testForm,
      testMode: cfg.testMode,
      focusSkill: cfg.focusSkill,
      examCategory: cfg.examCategory,
      dailySubCategory: cfg.dailySubCategory,
      writingTaskScope: cfg.writingTaskScope,
      visibility: cfg.visibility,
      examPurpose: cfg.examPurpose,
      priceVnd: cfg.testMode === 'single_skill' ? 0 : cfg.priceVnd,
      examPassword: cfg.focusSkill === 'speaking' ? mergedSpeakingPass : cfg.examPassword,
      hasExamPassword:
        cfg.focusSkill === 'speaking'
          ? mergedSpeakingHasPass
          : Boolean(cfg.examPassword || testForm.hasExamPassword),
      hashtags: cfg.hashtags,
      maxAttempts: cfg.maxAttempts,
      sequentialMode: cfg.sequentialMode,
      allowEarlyNextSection: cfg.allowEarlyNextSection,
      antiCheatEnabled: cfg.antiCheatEnabled,
      allowInternalCopyPaste: cfg.allowInternalCopyPaste,
      enableLiveMonitor: cfg.enableLiveMonitor,
      maxViolations: cfg.maxViolations,
      assignedClassIds: cfg.assignedClassIds,
      scheduleMode: cfg.scheduleMode,
      openAt: cfg.openAt,
      dueAt: cfg.dueAt,
      sectionOrder: cfg.order,
      sectionDurations: cfg.durations,
      importWarning: '',
      needsImportReview: false,
      speaking: syncedSpeaking,
      listening: {
        ...testForm.listening,
        tracks,
        questions: syncedListeningQs,
        audioUrl: firstAudioTrack.audioUrl || '',
        audioFileName: firstAudioTrack.audioFileName || '',
        imageUrl: firstTrack.imageUrl || '',
        imageFileName: firstTrack.imageFileName || '',
        contextText: firstTrack.contextText || '',
        clozeText: firstTrack.clozeText || '',
        transcript: firstTrack.transcript || ''
      },
      reading: {
        ...testForm.reading,
        passages,
        questions: syncedReadingQs,
        passageTitle: firstPassage.title || '',
        passageText: firstPassage.passageText || '',
        clozeText: firstPassage.clozeText || '',
        imageUrl: firstPassage.imageUrl || '',
        imageFileName: firstPassage.imageFileName || ''
      }
    };
    const existingIndex = tests.findIndex(t => t.id === normalizedTest.id);
    const itemNoun = cfg.testMode === 'single_skill' ? 'bài tập' : 'đề thi';
    const snap = await dispatchSyncAction('UPSERT_TEST', { test: normalizedTest });
    if (!snap && lastSyncRejectionStatusRef.current > 0) {
      showToast(`Chưa lưu được ${itemNoun} lên máy chủ (mã ${lastSyncRejectionStatusRef.current}). Bản nháp vẫn được giữ nguyên để bạn thử lưu lại!`, 'error');
      return;
    }
    if (existingIndex >= 0) {
      const updated = [...tests];
      updated[existingIndex] = normalizedTest;
      setTests(updated);
      showToast(`Đã cập nhật ${itemNoun} "${normalizedTest.title}" thành công!`);
    } else {
      setTests([...tests, normalizedTest]);
      showToast(`Đã tạo mới ${itemNoun} "${normalizedTest.title}" thành công!`);
    }
    clearBuilderDraft(currentUser?.username);
    setEditingTest(null);
    setTeacherHubTab(cfg.testMode === 'single_skill' ? 'skill_exercises' : 'tests');
    const returnAfterSaveView = ['SKILL_HUB', 'HOME', 'TEACHER_DASHBOARD'].includes(previousView)
      ? previousView
      : 'TEACHER_DASHBOARD';
    setView(returnAfterSaveView);
    } finally {
      setTimeout(() => {
        saveBuilderLockRef.current = false;
      }, 400);
    }
  };

  const handleBulkCreateTests = async (rawTests = [], { summaryLabel = 'Daily Zone Writing', notify = true } = {}) => {
    const cleanList = Array.isArray(rawTests) ? rawTests.filter(t => t && t.id && t.title) : [];
    if (cleanList.length === 0) return { savedCount: 0 };

    const hasInlineImages = cleanList.some(
      t => typeof t?.writing?.task1?.imageUrl === 'string' && t.writing.task1.imageUrl.startsWith('data:')
    );
    const maxItemsPerChunk = hasInlineImages ? 10 : 150;
    const maxBytesPerChunk = 4.5 * 1024 * 1024;
    const chunks = [];
    let currentChunk = [];
    let currentBytes = 0;

    for (const item of cleanList) {
      const approxBytes = JSON.stringify(item).length;
      if (
        currentChunk.length > 0 &&
        (currentChunk.length >= maxItemsPerChunk || currentBytes + approxBytes > maxBytesPerChunk)
      ) {
        chunks.push(currentChunk);
        currentChunk = [];
        currentBytes = 0;
      }
      currentChunk.push(item);
      currentBytes += approxBytes;
    }
    if (currentChunk.length > 0) chunks.push(currentChunk);

    let latestServerSnapshot = null;

    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      const isLastChunk = i === chunks.length - 1;
      const snap = await dispatchSyncAction('UPSERT_TESTS_BULK', {
        tests: chunk,
        notify: Boolean(notify && isLastChunk),
        summaryLabel
      });
      if (snap) latestServerSnapshot = snap;
    }

    if (!latestServerSnapshot) {
      setTests(prev => {
        const incomingIds = new Set(cleanList.map(t => t.id));
        const filteredPrev = prev.filter(t => !incomingIds.has(t.id));
        return [...cleanList, ...filteredPrev];
      });
    }

    return { savedCount: cleanList.length };
  };

  // ==========================================
  // 3. GAME ARENA ENGINE LOGIC (REACT INTEGRATED)
  // ==========================================
  const skipNonAlphaIndex = (word, startIdx = 0) => {
    const upper = (word || '').toUpperCase();
    let idx = startIdx;
    while (idx < upper.length && !/^[A-Z]$/.test(upper[idx])) {
      idx++;
    }
    return idx;
  };

  const getGameTypingTarget = (questionObj, roundNum) => {
    if (!questionObj) return '';
    if (roundNum === 4) {
      return String(questionObj.v4Target || questionObj.collocation || questionObj.word || '').trim().toUpperCase();
    }
    return String(questionObj.word || '').trim().toUpperCase();
  };

  // Sync mutable pilot prefs for Canvas spaceship rendering & persist locally
  useEffect(() => {
    gameRuntimeRef.current.crewColorId = myCrewColor;
    gameRuntimeRef.current.animalId = myAnimalId;
    gameRuntimeRef.current.accessoryId = myAccessoryId;
    safeLocalSetJson(
      'ielts_game_pilot_prefs',
      { colorId: myCrewColor, animalId: myAnimalId, accessoryId: myAccessoryId },
      { maxBytes: 4 * 1024 }
    );
  }, [myCrewColor, myAnimalId, myAccessoryId]);

  useEffect(() => {
    const url = currentUser?.avatarUrl || '';
    if (!url || typeof Image === 'undefined') {
      avatarImageRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      avatarImageRef.current = img;
    };
    img.onerror = () => {
      avatarImageRef.current = null;
    };
    img.src = url;
  }, [currentUser?.avatarUrl]);

  // Helper to spawn particle bursts inside Space Arena Canvas (capped for low-end mobile devices)
  const pushGameParticles = (x, y, color = '#00f2fe', count = 18) => {
    const arr = particlesRef.current;
    const safeCount = Math.max(1, Math.min(36, Number(count) || 12));
    for (let i = 0; i < safeCount; i++) {
      const angle = (Math.PI * 2 * i) / safeCount + Math.random() * 0.4;
      const speed = 1.6 + Math.random() * 4.2;
      arr.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 3,
        color,
        alpha: 1
      });
    }
    if (arr.length > 140) {
      arr.splice(0, arr.length - 140);
    }
  };

  const recordMissedWordInMatch = (word) => {
    const clean = String(word || '').trim().toUpperCase();
    if (!clean) return;
    if (!missedWordsMatchRef.current.includes(clean)) {
      missedWordsMatchRef.current = [...missedWordsMatchRef.current, clean];
    }
  };

  const resetWordTimer = (roundNum, speedModeOverride = null) => {
    const mode = speedModeOverride || gameRuntimeRef.current.speedMode || 'normal';
    const limit = getSpeedAdjustedTimeLimit(roundNum, mode);
    wordStartedAtRef.current = Date.now();
    bonusTimeSecRef.current = 0;
    freezeUntilRef.current = 0;
    setIsFrozenBoost(false);
    timeRemainingFloatRef.current = limit;
    gameRuntimeRef.current.timeLimit = limit;
    gameRuntimeRef.current.questionResolved = false;
    setGameTimeLimit(limit);
    setGameTimeLeft(limit);
  };

  const recordGameWordReview = (questionObj, roundNum, isCorrect) => {
    if (!questionObj) return;
    const prevList = Array.isArray(gameReviewLogRef.current) ? gameReviewLogRef.current : [];
    const idxRef = prevList.findIndex(item => item.word === questionObj.word && item.round === roundNum);
    if (idxRef === -1) {
      gameReviewLogRef.current = [
        ...prevList,
        {
          round: roundNum,
          word: questionObj.word,
          ipa: questionObj.ipa,
          prompt: questionObj.prompt,
          example: questionObj.example,
          passed: isCorrect
        }
      ];
    } else if (!isCorrect && prevList[idxRef].passed) {
      const updatedRef = [...prevList];
      updatedRef[idxRef] = { ...updatedRef[idxRef], passed: false };
      gameReviewLogRef.current = updatedRef;
    }
    setGameReviewLog(gameReviewLogRef.current);
  };

  const buildRoundQueuesFromRoom = (pin, userObj = currentUser) => {
    const rawRoom = roomsDbRef.current?.[pin] || roomsDb[pin] || { rawVocab: DEFAULT_VOCAB_TEXT };
    const room = normalizeRoomObject(rawRoom, pin);
    return buildSeededRoundQueues(room, pin, userObj?.username || '', DEFAULT_VOCAB_TEXT);
  };

  // Sync authoritative server-side fastest-responder bonuses into live Game HUD
  useEffect(() => {
    if (view !== 'GAME_ARENA' || !currentUser || currentUser.role === 'teacher') return;
    if (gameRuntimeRef.current?.subState !== 'PLAYING' || gameRuntimeRef.current?.isSandbox) return;
    const activePin = joinedRoomPin || currentRoomPin;
    const myLiveEntry = findRoomEntryCaseInsensitive(roomsDb[activePin]?.liveMatch, currentUser.username);
    const remoteBonus = Number(myLiveEntry?.serverFirstBonusTotal) || 0;
    if (remoteBonus > serverBonusTotalRef.current) {
      const delta = remoteBonus - serverBonusTotalRef.current;
      serverBonusTotalRef.current = remoteBonus;
      gameRuntimeRef.current.score += delta;
      setGameScore(gameRuntimeRef.current.score);
      if (myLiveEntry?.lastFastestRank === 1 && myLiveEntry?.lastFastestWord) {
        triggerGameToast(
          `⚡ Nhanh nhất từ "${myLiveEntry.lastFastestWord}"! +${myLiveEntry.lastFastestBonus || delta}đ Hạng #1`,
          true
        );
      }
    }
  }, [roomsDb, view, joinedRoomPin, currentRoomPin, currentUser]);

  const claimStarterGiftOptimisticallyIfEligible = (incomingRpgProfile = null) => {
    if (!currentUser?.username || currentUser?.isGuest) return false;
    const liveU = usersDb?.[currentUser.username] || currentUser;
    const alreadyClaimed = Boolean(
      currentUser?.starterFirstGameGiftClaimed ||
        liveU?.starterFirstGameGiftClaimed ||
        currentUser?.knightRpgProfile?.firstGameGiftClaimed ||
        liveU?.knightRpgProfile?.firstGameGiftClaimed ||
        incomingRpgProfile?.firstGameGiftClaimed
    );
    if (alreadyClaimed) return false;
    const nextCredits =
      Math.max(
        Math.floor(Number(currentUser?.gachaWishCredits) || 0),
        Math.floor(Number(liveU?.gachaWishCredits) || 0)
      ) + 10;
    setCurrentUser(prev =>
      prev
        ? {
            ...prev,
            starterFirstGameGiftClaimed: true,
            gachaWishCredits: nextCredits,
            ...(incomingRpgProfile ? { knightRpgProfile: incomingRpgProfile } : {})
          }
        : prev
    );
    setUsersDb(prev => ({
      ...prev,
      [currentUser.username]: {
        ...(prev[currentUser.username] || currentUser),
        starterFirstGameGiftClaimed: true,
        gachaWishCredits: nextCredits,
        ...(incomingRpgProfile ? { knightRpgProfile: incomingRpgProfile } : {})
      }
    }));
    return true;
  };

  const submitPracticeGameScore = (scoreVal, passedWords, totalWords) => {
    if (!currentUser?.username) return;
    const meta = gameRuntimeRef.current.practiceMeta || practiceTopicMeta || { topicId: 'core', topicLabel: 'IELTS Core Academic', mode: 'full_4' };
    const cleanScore = Math.max(0, Math.round(Number(scoreVal) || 0));
    const cleanPassed = Math.max(0, Math.round(Number(passedWords) || 0));
    const cleanTotal = Math.max(1, Math.round(Number(totalWords) || 1));
    const modeStr = meta.singleRoundOnly ? `round_${gameRuntimeRef.current.round}` : 'full_4';
    const topicIdStr = meta.topicId || 'core';
    const topicLabelStr = meta.topicLabel || 'IELTS Core Academic';
    const accuracyPct = Math.min(100, Math.max(0, Math.round((cleanPassed / cleanTotal) * 100)));
    const nowMs = Date.now();

    if (cleanScore > 0) {
      setGamePracticeLeaderboard(prev => {
        const list = Array.isArray(prev) ? [...prev] : [];
        const existingIdx = list.findIndex(
          e =>
            e?.username === currentUser.username &&
            e.topicId === topicIdStr &&
            e.mode === modeStr &&
            (e.gameType || 'space_shooter') === 'space_shooter'
        );
        const bestScore = existingIdx >= 0 ? Math.max(Number(list[existingIdx].score) || 0, cleanScore) : cleanScore;
        const bestAccuracy =
          existingIdx >= 0
            ? (cleanScore >= (Number(list[existingIdx].score) || 0) ? accuracyPct : list[existingIdx].accuracyPct)
            : accuracyPct;
        const nextEntry = {
          id: existingIdx >= 0 ? list[existingIdx].id : `gpr_${currentUser.username}_space_shooter_${topicIdStr}_${modeStr}`,
          username: currentUser.username,
          name: currentUser.name || currentUser.username,
          role: currentUser.role || 'student',
          gameType: 'space_shooter',
          topicId: topicIdStr,
          topicLabel: topicLabelStr,
          mode: modeStr,
          score: bestScore,
          lastScore: cleanScore,
          passedCount: cleanPassed,
          totalCount: cleanTotal,
          accuracyPct: bestAccuracy,
          updatedAtMs: nowMs
        };
        if (existingIdx >= 0) list[existingIdx] = nextEntry;
        else list.push(nextEntry);
        list.sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || (Number(b.updatedAtMs) || 0) - (Number(a.updatedAtMs) || 0));
        return list.slice(0, 250);
      });
    }

    if (claimStarterGiftOptimisticallyIfEligible()) {
      setSpaceStarterGiftUnlocked(true);
      showToast('🎁 Quà Tân Thủ: Hoàn thành ván game đầu tiên — Tặng +10 Lượt Quay Gacha miễn phí!', 'success');
    }
    dispatchSyncAction('SUBMIT_PRACTICE_GAME_SCORE', {
      username: currentUser.username,
      matchId: gameRuntimeRef.current.matchId || `space_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      topicId: topicIdStr,
      topicLabel: topicLabelStr,
      mode: modeStr,
      score: cleanScore,
      passedCount: cleanPassed,
      totalCount: cleanTotal,
      gameCompleted: true
    });
  };

  const initPracticeGameCampaign = ({
    topicId = 'core',
    topicLabel = 'IELTS Core Academic',
    rawVocab = DEFAULT_VOCAB_TEXT,
    roundSize = 200,
    selectedWords = [],
    speedMode = 'normal',
    startRound = 1,
    singleRoundOnly = false
  } = {}) => {
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    clearInterval(lobbyCountdownTimerRef.current);
    serverBonusTotalRef.current = 0;

    const queues = buildPracticeRoundQueues({
      rawVocab: rawVocab || DEFAULT_VOCAB_TEXT,
      roundSize: Math.max(1, Math.min(200, Number(roundSize) || 200)),
      selectedWords: Array.isArray(selectedWords) ? selectedWords : [],
      seedStr: `practice:${currentUser?.username || 'guest'}:${Date.now()}`
    });
    const canPracticeSingleMap = Boolean(
      currentUser?.role === 'teacher' ||
        currentUser?.role === 'admin' ||
        currentUser?.isSuperAdmin ||
        currentUser?.isSystemAdmin
    );
    const validRound =
      canPracticeSingleMap && [1, 2, 3, 4].includes(Number(startRound)) ? Number(startRound) : 1;
    const effectiveSingleRoundOnly = canPracticeSingleMap ? Boolean(singleRoundOnly) : false;
    const firstQ = queues[validRound]?.[0] || null;
    const initialProgress = firstQ ? skipNonAlphaIndex(getGameTypingTarget(firstQ, validRound), 0) : 0;

    homingLasersRef.current = [];
    particlesRef.current = [];
    missedWordsMatchRef.current = [];
    bonusTimeSecRef.current = 0;
    freezeUntilRef.current = 0;

    const limit = getSpeedAdjustedTimeLimit(validRound, speedMode);
    const practiceMeta = {
      topicId,
      topicLabel,
      singleRoundOnly: effectiveSingleRoundOnly,
      mode: effectiveSingleRoundOnly ? `round_${validRound}` : 'full_4'
    };
    setPracticeTopicMeta(practiceMeta);
    setIsPracticeGameSession(true);

    gameRuntimeRef.current = {
      round: validRound,
      score: 0,
      lives: 3,
      combo: 0,
      wordIdx: 0,
      typedProgress: initialProgress,
      subState: 'PLAYING',
      activeQuestion: firstQ,
      queues,
      isSandbox: false,
      isPractice: true,
      matchId: `space_p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      practiceMeta,
      paused: false,
      speedMode,
      crewColorId: myCrewColor,
      animalId: myAnimalId,
      accessoryId: myAccessoryId,
      timeLimit: limit,
      questionResolved: false
    };

    setGameQueues(queues);
    setGameRound(validRound);
    setGameScore(0);
    setGameLives(3);
    setGameCombo(0);
    setGameWordIdx(0);
    setGameTypedProgress(initialProgress);
    setGameSubState('PLAYING');
    setGamePaused(false);
    setFreezeCharges(2);
    setIsFrozenBoost(false);
    setGameOutcome(null);
    setSpaceStarterGiftUnlocked(false);
    setIsSandboxRound(false);
    gameReviewLogRef.current = [];
    setGameReviewLog([]);
    setActiveQuestion(firstQ);
    setView('GAME_ARENA');
    resetWordTimer(validRound, speedMode);

    if (validRound === 2 && firstQ) {
      speakWord(firstQ.word);
    } else if (validRound === 4 && firstQ) {
      speakWord(firstQ.v4Display || firstQ.collocation || firstQ.word);
    }
  };

  const initGameCampaign = (pin = joinedRoomPin || currentRoomPin, _userObj = currentUser, resumeServerEntry = null) => {
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    setIsPracticeGameSession(false);

    const roomObj = normalizeRoomObject(roomsDbRef.current?.[pin] || roomsDb[pin] || {}, pin);
    const activeUname = _userObj?.username || currentUserRef.current?.username || currentUser?.username || '';
    const serverEntry =
      resumeServerEntry ||
      (roomObj.status === 'PLAYING' && activeUname
        ? findRoomEntryCaseInsensitive(roomObj.liveMatch, activeUname)
        : null);

    // Server-authoritative elimination guard: never heal lives if already eliminated in this match
    if (serverEntry && _userObj?.role !== 'teacher') {
      const srvLives = serverEntry.lives !== undefined ? Math.max(0, Math.min(3, Number(serverEntry.lives))) : 3;
      const isEliminated = Boolean(serverEntry.eliminated || srvLives <= 0 || serverEntry.outcome === 'LOST');
      if (isEliminated) {
        const savedScore = Number(serverEntry.score) || 0;
        gameRuntimeRef.current = {
          ...gameRuntimeRef.current,
          lives: 0,
          score: savedScore,
          subState: 'GAMEOVER',
          isSandbox: false,
          isPractice: false
        };
        setGameLives(0);
        setGameScore(savedScore);
        setGameRound(Number(serverEntry.round) || 1);
        setGameOutcome('LOST');
        setGameSubState('GAMEOVER');
        showToast('Bạn đã hết mạng ở ván đấu này! Hãy chờ giáo viên mở ván mới.', 'error');
        return;
      }
      if (serverEntry.finished && serverEntry.outcome === 'VICTORY') {
        const savedScore = Number(serverEntry.score) || 0;
        gameRuntimeRef.current = {
          ...gameRuntimeRef.current,
          lives: srvLives,
          score: savedScore,
          subState: 'GAMEOVER',
          isSandbox: false,
          isPractice: false
        };
        setGameLives(srvLives);
        setGameScore(savedScore);
        setGameOutcome('VICTORY');
        setGameSubState('GAMEOVER');
        return;
      }
    }

    const restoredLives =
      serverEntry && _userObj?.role !== 'teacher' && serverEntry.lives !== undefined
        ? Math.max(1, Math.min(3, Number(serverEntry.lives)))
        : 3;
    const restoredScore =
      serverEntry && _userObj?.role !== 'teacher'
        ? Math.max(0, Number(serverEntry.score) || 0)
        : 0;
    const restoredRound =
      serverEntry && _userObj?.role !== 'teacher' && serverEntry.round !== undefined
        ? Math.max(1, Math.min(4, Math.floor(Number(serverEntry.round) || 1)))
        : 1;
    const restoredFreezeCharges =
      serverEntry && _userObj?.role !== 'teacher' && serverEntry.freezeCharges !== undefined
        ? Math.max(0, Math.min(2, Math.floor(Number(serverEntry.freezeCharges))))
        : 2;
    serverBonusTotalRef.current = Number(serverEntry?.serverFirstBonusTotal) || 0;

    const speedMode = roomObj.speedMode || 'normal';
    const queues = buildRoundQueuesFromRoom(pin, _userObj);
    const activeRoundQueue = Array.isArray(queues[restoredRound]) ? queues[restoredRound] : queues[1] || [];
    const maxValidWordIdx = Math.max(0, activeRoundQueue.length - 1);
    const restoredWordIdx =
      serverEntry && _userObj?.role !== 'teacher' && serverEntry.wordIdx !== undefined
        ? Math.max(0, Math.min(maxValidWordIdx, Math.floor(Number(serverEntry.wordIdx) || 0)))
        : 0;
    const firstQ = activeRoundQueue[restoredWordIdx] || activeRoundQueue[0] || null;
    const initialProgress = firstQ ? skipNonAlphaIndex(getGameTypingTarget(firstQ, restoredRound), 0) : 0;

    homingLasersRef.current = [];
    particlesRef.current = [];
    missedWordsMatchRef.current = Array.isArray(serverEntry?.missed) ? [...serverEntry.missed] : [];
    bonusTimeSecRef.current = 0;
    freezeUntilRef.current = 0;

    const roundTimeLimit = getSpeedAdjustedTimeLimit(restoredRound, speedMode);
    gameRuntimeRef.current = {
      round: restoredRound,
      score: restoredScore,
      lives: restoredLives,
      combo: 0,
      wordIdx: restoredWordIdx,
      typedProgress: initialProgress,
      subState: 'PLAYING',
      activeQuestion: firstQ,
      queues,
      isSandbox: false,
      isPractice: false,
      matchId: roomObj.matchId || `space_m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      practiceMeta: null,
      paused: false,
      speedMode,
      crewColorId: myCrewColor,
      animalId: myAnimalId,
      accessoryId: myAccessoryId,
      timeLimit: roundTimeLimit,
      questionResolved: false
    };

    setGameQueues(queues);
    setGameRound(restoredRound);
    setGameScore(restoredScore);
    setGameLives(restoredLives);
    setGameCombo(0);
    setGameWordIdx(restoredWordIdx);
    setGameTypedProgress(initialProgress);
    setGameSubState('PLAYING');
    setGamePaused(false);
    setFreezeCharges(restoredFreezeCharges);
    setIsFrozenBoost(false);
    setGameOutcome(null);
    setSpaceStarterGiftUnlocked(false);
    setIsSandboxRound(false);
    gameReviewLogRef.current = [];
    setGameReviewLog([]);
    setActiveQuestion(firstQ);
    resetWordTimer(restoredRound, speedMode);
    syncLiveMatchProgress({
      scoreVal: restoredScore,
      streakVal: 0,
      livesVal: restoredLives,
      roundNum: restoredRound,
      progressText: `Vòng ${restoredRound}/4 • Câu ${restoredWordIdx + 1}/${Math.max(1, activeRoundQueue.length)}`,
      missedWords: missedWordsMatchRef.current
    });
  };
  initGameCampaignRef.current = initGameCampaign;

  const jumpToGameSandboxRound = (roundNum) => {
    if (currentUser?.role !== 'teacher') return;
    const activePin = joinedRoomPin || currentRoomPin;
    const activeRoom = normalizeRoomObject(roomsDb[activePin] || {}, activePin);
    const hasStudents = Object.values(activeRoom?.lobbyPlayers || {}).some((p) => p?.role !== 'teacher');
    if (hasStudents) {
      showToast('Phòng đã có học sinh - Giáo viên chỉ giám sát Đua Top, không chơi lúc này!', 'info');
      return;
    }
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    setIsPracticeGameSession(false);

    let queues = gameRuntimeRef.current.queues;
    if (!queues?.[roundNum]?.length) {
      queues = buildRoundQueuesFromRoom(activePin, currentUser);
      setGameQueues(queues);
    }
    const speedMode = activeRoom.speedMode || 'normal';
    const queue = queues[roundNum] || [];
    const firstQ = queue[0] || null;
    const initialProgress = firstQ ? skipNonAlphaIndex(getGameTypingTarget(firstQ, roundNum), 0) : 0;

    homingLasersRef.current = [];
    particlesRef.current = [];
    missedWordsMatchRef.current = [];
    bonusTimeSecRef.current = 0;
    freezeUntilRef.current = 0;

    gameRuntimeRef.current = {
      ...gameRuntimeRef.current,
      round: roundNum,
      lives: 3,
      wordIdx: 0,
      typedProgress: initialProgress,
      subState: 'PLAYING',
      activeQuestion: firstQ,
      isSandbox: true,
      isPractice: false,
      paused: false,
      speedMode,
      crewColorId: myCrewColor,
      animalId: myAnimalId,
      accessoryId: myAccessoryId,
      timeLimit: getSpeedAdjustedTimeLimit(roundNum, speedMode),
      questionResolved: false
    };

    setGameRound(roundNum);
    setGameLives(3);
    setGameWordIdx(0);
    setGameTypedProgress(initialProgress);
    setGameSubState('PLAYING');
    setGamePaused(false);
    setFreezeCharges(2);
    setIsFrozenBoost(false);
    setGameOutcome(null);
    setIsSandboxRound(true);
    setActiveQuestion(firstQ);
    resetWordTimer(roundNum, speedMode);

    if (roundNum === 2 && firstQ) {
      speakWord(firstQ.word);
    } else if (roundNum === 4 && firstQ) {
      speakWord(firstQ.v4Display || firstQ.collocation || firstQ.word);
    }
  };

  const advanceNextGameRound = () => {
    clearTimeout(autoNextTimerRef.current);
    const rt = gameRuntimeRef.current;
    const nextR = rt.round + 1;
    const queue = rt.queues[nextR] || [];
    const firstQ = queue[0] || null;
    const initialProgress = firstQ ? skipNonAlphaIndex(getGameTypingTarget(firstQ, nextR), 0) : 0;

    homingLasersRef.current = [];
    rt.round = nextR;
    rt.wordIdx = 0;
    rt.typedProgress = initialProgress;
    rt.subState = 'PLAYING';
    rt.activeQuestion = firstQ;
    rt.questionResolved = false;

    setGameRound(nextR);
    setGameWordIdx(0);
    setGameTypedProgress(initialProgress);
    setGameSubState('PLAYING');
    setActiveQuestion(firstQ);
    resetWordTimer(nextR);
    if (!rt.isPractice) {
      syncLiveMatchProgress({
        scoreVal: rt.score,
        streakVal: rt.combo,
        livesVal: rt.lives,
        roundNum: nextR,
        progressText: `Vòng ${nextR}/4 • Câu 1/${Math.max(1, queue.length)}`,
        missedWords: [...missedWordsMatchRef.current]
      });
    }

    if (firstQ && nextR === 2) {
      speakWord(firstQ.word);
    } else if (firstQ && nextR === 4) {
      speakWord(firstQ.v4Display || firstQ.collocation || firstQ.word);
    }
  };

  // Handle word progression in game
  const handleWordCleared = (isCorrect, latestScoreOverride = null, latestComboOverride = null, solveEvent = null) => {
    const rt = gameRuntimeRef.current;
    const q = rt.activeQuestion;
    if (!q || rt.subState !== 'PLAYING') return;

    const currentRoundNum = rt.round;
    const finalScore = latestScoreOverride !== null ? latestScoreOverride : rt.score;
    const finalCombo = latestComboOverride !== null ? latestComboOverride : rt.combo;

    recordGameWordReview(q, currentRoundNum, isCorrect);
    if (!isCorrect) {
      recordMissedWordInMatch(q.word);
    }

    const currentQueue = rt.queues[currentRoundNum] || [];
    const nextIdx = rt.wordIdx + 1;

    if (nextIdx < currentQueue.length) {
      const nextQ = currentQueue[nextIdx];
      const nextTyped = skipNonAlphaIndex(getGameTypingTarget(nextQ, currentRoundNum), 0);
      rt.wordIdx = nextIdx;
      rt.activeQuestion = nextQ;
      rt.typedProgress = nextTyped;
      rt.questionResolved = false;

      setGameWordIdx(nextIdx);
      setActiveQuestion(nextQ);
      setGameTypedProgress(nextTyped);
      resetWordTimer(currentRoundNum);
      if (!rt.isPractice) {
        syncLiveMatchProgress({
          scoreVal: finalScore,
          streakVal: finalCombo,
          livesVal: rt.lives,
          roundNum: currentRoundNum,
          progressText: `Vòng ${currentRoundNum}/4 • Câu ${nextIdx + 1}/${Math.max(1, currentQueue.length)}`,
          missedWords: [...missedWordsMatchRef.current],
          ...(isCorrect && solveEvent ? { solveEvent } : {})
        });
      }

      if (currentRoundNum === 2) {
        speakWord(nextQ.word);
      } else if (currentRoundNum === 4) {
        speakWord(nextQ.v4Display || nextQ.collocation || nextQ.word);
      }
    } else {
      clearInterval(wordTimerRef.current);
      const isSingleStop = (rt.isSandbox) || (rt.isPractice && rt.practiceMeta?.singleRoundOnly);
      if (currentRoundNum < 4 && !isSingleStop) {
        rt.subState = 'TRANSITION';
        setGameSubState('TRANSITION');
        setTransitionCountdown(3);
        if (!rt.isPractice) {
          syncLiveMatchProgress({
            scoreVal: finalScore,
            streakVal: finalCombo,
            livesVal: rt.lives,
            roundNum: currentRoundNum,
            progressText: `Xong Vòng ${currentRoundNum}/4`,
            missedWords: [...missedWordsMatchRef.current],
            ...(isCorrect && solveEvent ? { solveEvent } : {})
          });
        }
        let countdown = 3;
        clearTimeout(autoNextTimerRef.current);
        const tick = () => {
          if (gameRuntimeRef.current.subState !== 'TRANSITION') return;
          countdown--;
          setTransitionCountdown(Math.max(0, countdown));
          if (countdown <= 0) {
            advanceNextGameRound();
          } else {
            autoNextTimerRef.current = setTimeout(tick, 1000);
          }
        };
        autoNextTimerRef.current = setTimeout(tick, 1000);
      } else {
        // Finished all 4 rounds, Practice Run, or Sandbox Round
        rt.subState = 'GAMEOVER';
        setGameOutcome('VICTORY');
        setGameSubState('GAMEOVER');
        const allMissed = [...missedWordsMatchRef.current];
        const liveLog = Array.isArray(gameReviewLogRef.current) ? gameReviewLogRef.current : gameReviewLog;
        const passedTotal = liveLog.filter(i => i.passed).length;
        const attemptedTotal = Math.max(1, liveLog.length);
        if (rt.isPractice) {
          submitPracticeGameScore(finalScore, passedTotal, attemptedTotal);
        } else {
          if (!rt.isSandbox && claimStarterGiftOptimisticallyIfEligible()) {
            setSpaceStarterGiftUnlocked(true);
            showToast('🎁 Quà Tân Thủ: Hoàn thành ván game đầu tiên — Tặng +10 Lượt Quay Gacha miễn phí!', 'success');
          }
          syncLiveMatchProgress({
            scoreVal: finalScore,
            streakVal: finalCombo,
            livesVal: rt.lives,
            roundNum: currentRoundNum,
            progressText: 'Hoàn thành 4 Vòng',
            finished: true,
            outcome: 'VICTORY',
            missedWords: allMissed,
            ...(isCorrect && solveEvent ? { solveEvent } : {})
          });
          syncScoreToLeaderboard(
            finalScore,
            rt.isSandbox ? `Hoàn thành Màn ${currentRoundNum} (GV)` : 'Hoàn thành 4 Vòng',
            finalCombo,
            allMissed
          );
        }
      }
    }
  };

  // Unified life deduction & immediate Game Over when lives hit 0
  const handleGameLifeLoss = (reasonMessage, advanceOnSurvive = false) => {
    const rt = gameRuntimeRef.current;
    if (rt.subState !== 'PLAYING') return;

    const q = rt.activeQuestion;
    const roundNum = rt.round;
    const nextLives = Math.max(0, rt.lives - 1);

    rt.lives = nextLives;
    rt.combo = 0;
    setGameLives(nextLives);
    setGameCombo(0);

    playSound('wrong');
    triggerGameToast(reasonMessage, false);

    if (q) {
      recordGameWordReview(q, roundNum, false);
      recordMissedWordInMatch(q.word);
    }
    const allMissed = [...missedWordsMatchRef.current];

    if (nextLives <= 0) {
      clearTimeout(autoNextTimerRef.current);
      clearInterval(wordTimerRef.current);
      rt.subState = 'GAMEOVER';
      rt.questionResolved = true;
      setGameOutcome('LOST');
      setGameSubState('GAMEOVER');
      if (rt.isPractice) {
        const liveLog = Array.isArray(gameReviewLogRef.current) ? gameReviewLogRef.current : gameReviewLog;
        const passedTotal = liveLog.filter(i => i.passed).length;
        const attemptedTotal = Math.max(1, liveLog.length);
        submitPracticeGameScore(rt.score, passedTotal, attemptedTotal);
      } else {
        if (!rt.isSandbox && claimStarterGiftOptimisticallyIfEligible()) {
          setSpaceStarterGiftUnlocked(true);
          showToast('🎁 Quà Tân Thủ: Hoàn thành ván game đầu tiên — Tặng +10 Lượt Quay Gacha miễn phí!', 'success');
        }
        syncLiveMatchProgress({
          scoreVal: rt.score,
          streakVal: 0,
          livesVal: 0,
          roundNum,
          progressText: `Hết mạng ở Vòng ${roundNum}/4`,
          finished: true,
          outcome: 'LOST',
          missedWords: allMissed
        });
        syncScoreToLeaderboard(
          rt.score,
          `Hết mạng ở Vòng ${roundNum}`,
          0,
          allMissed
        );
      }
      return;
    }

    if (advanceOnSurvive) {
      handleWordCleared(false, rt.score, 0);
    } else if (!rt.isPractice) {
      syncLiveMatchProgress({
        scoreVal: rt.score,
        streakVal: 0,
        livesVal: nextLives,
        roundNum,
        progressText: `Vòng ${roundNum}/4 • Câu ${rt.wordIdx + 1}/${Math.max(1, (rt.queues[roundNum] || []).length)}`,
        missedWords: allMissed
      });
    }
  };

  // Unified choice / target resolution helper for V1 (Meaning) & V3 (Syn/Ant/Def)
  const resolveGameChoiceAttempt = (choiceLabel, isCorrect, fxX = null, fxY = null) => {
    const rt = gameRuntimeRef.current;
    const q = rt.activeQuestion;
    if (!q || rt.subState !== 'PLAYING' || rt.questionResolved || rt.paused) return false;
    if (rt.round !== 1 && rt.round !== 3) return false;

    const canvas = canvasRef.current;
    const px = fxX ?? ((canvas?.width || 800) / 2);
    const py = fxY ?? Math.max(90, (canvas?.height || 460) * 0.35);

    if (isCorrect) {
      rt.questionResolved = true;
      const limitSec = Math.max(1, rt.timeLimit || 22);
      const remainRatio = Math.max(0, Math.min(1, timeRemainingFloatRef.current / limitSec));
      const reactionMs = Math.max(200, Math.round((limitSec - timeRemainingFloatRef.current) * 1000));
      const basePts = rt.round === 3 ? 180 : 120;
      const speedBonus = Math.round(remainRatio * 90);
      const feverMult = rt.combo >= 3 ? 2 : 1;
      const gain = (basePts + rt.combo * 25 + speedBonus) * feverMult;
      const nextCombo = rt.combo + 1;
      const nextScore = rt.score + gain;
      rt.score = nextScore;
      rt.combo = nextCombo;
      setGameScore(nextScore);
      setGameCombo(nextCombo);

      pushGameParticles(px, py, feverMult > 1 ? '#fbbf24' : '#22d3ee', 26);
      playSound('word_clear');
      speakWord(q.word);
      const feedbackTag = rt.round === 3 ? q.v3Target : `${q.word} (${q.ipa})`;
      triggerGameToast(
        `✅ Chính xác! ${feedbackTag} +${gain}đ${speedBonus > 0 ? ` (⚡+${speedBonus})` : ''}${feverMult > 1 ? ' 🔥 FEVER x2!' : ''}`,
        true
      );
      handleWordCleared(true, nextScore, nextCombo, {
        questionKey: `${rt.round}:${q.word}`,
        word: q.word,
        reactionMs
      });
      return true;
    }

    pushGameParticles(px, py, '#fb7185', 16);
    const roundHint = rt.round === 3
      ? 'Hãy đọc kỹ yêu cầu Đồng nghĩa / Trái nghĩa / Ngữ cảnh!'
      : 'Hãy nhìn kỹ nghĩa tiếng Việt & bắn mục tiêu đúng!';
    handleGameLifeLoss(`❌ Chọn nhầm "${choiceLabel}"! ${roundHint}`, false);
    return false;
  };
  const resolveGameChoiceAttemptRef = useRef(resolveGameChoiceAttempt);
  resolveGameChoiceAttemptRef.current = resolveGameChoiceAttempt;

  const handleGameChoiceSelect = (choiceText) => {
    const rt = gameRuntimeRef.current;
    const q = rt.activeQuestion;
    if (!q || rt.subState !== 'PLAYING' || rt.questionResolved) return;
    const targetAnswer = rt.round === 1 ? q.word : rt.round === 3 ? q.v3Target : '';
    if (!targetAnswer) return;
    const isCorrect = String(choiceText || '').trim().toLowerCase() === String(targetAnswer).trim().toLowerCase();
    resolveGameChoiceAttempt(choiceText, isCorrect);
  };

  // Round 4: live typing feedback & Boss HP update (supports multiple accepted typing answers)
  const handleRound4InputChange = (nextVal) => {
    const rt = gameRuntimeRef.current;
    const prevLen = String(rt.round4TypedText || '').length;
    const cleanNext = String(nextVal ?? '');
    rt.round4TypedText = cleanNext;
    setGameRound4Input(cleanNext);

    if (rt.subState !== 'PLAYING' || rt.round !== 4 || !rt.activeQuestion || rt.questionResolved) return;
    const q = rt.activeQuestion;
    const accepted = Array.isArray(q.v4Answers) && q.v4Answers.length > 0
      ? q.v4Answers
      : [q.v4Display || q.collocation || q.word];
    const evalRes = matchRound4TypingAnswer(cleanNext, accepted);
    rt.round4MatchRatio = evalRes.matchRatio;

    if (cleanNext.length > prevLen) {
      playSound('type_hit');
      const canvas = canvasRef.current;
      const w = canvas?.width || 800;
      const h = canvas?.height || 460;
      const hitX = w / 2 + (Math.random() * 44 - 22);
      const hitY = Math.max(60, h * 0.28);
      homingLasersRef.current.push({
        x: w / 2,
        y: h - 42,
        targetX: hitX,
        targetY: hitY,
        color: '#f43f5e',
        progress: 0
      });
      if (homingLasersRef.current.length > 24) {
        homingLasersRef.current.splice(0, homingLasersRef.current.length - 24);
      }
      pushGameParticles(hitX, hitY, '#fb7185', 5);
    }
  };

  const handleSubmitRound4Answer = (submittedText) => {
    const rt = gameRuntimeRef.current;
    if (rt.subState !== 'PLAYING' || rt.round !== 4 || !rt.activeQuestion || rt.questionResolved || rt.paused) return;
    const rawTyped = String(submittedText ?? rt.round4TypedText ?? '').trim();
    if (!rawTyped) return;

    const q = rt.activeQuestion;
    const accepted = Array.isArray(q.v4Answers) && q.v4Answers.length > 0
      ? q.v4Answers
      : [q.v4Display || q.collocation || q.word];
    const evalRes = matchRound4TypingAnswer(rawTyped, accepted);

    if (evalRes.matched) {
      rt.questionResolved = true;
      rt.round4MatchRatio = 1;
      rt.round4TypedText = '';
      setGameRound4Input('');

      const limitSec = Math.max(1, rt.timeLimit || 32);
      const remainRatio = Math.max(0, Math.min(1, timeRemainingFloatRef.current / limitSec));
      const reactionMs = Math.max(200, Math.round((limitSec - timeRemainingFloatRef.current) * 1000));
      const speedBonus = Math.round(remainRatio * 140);
      const feverMult = rt.combo >= 3 ? 2 : 1;
      const totalGain = (260 + rt.combo * 25 + speedBonus) * feverMult;
      const nextScore = rt.score + totalGain;
      const nextCombo = rt.combo + 1;

      rt.score = nextScore;
      rt.combo = nextCombo;
      setGameScore(nextScore);
      setGameCombo(nextCombo);

      const canvas = canvasRef.current;
      const w = canvas?.width || 800;
      const h = canvas?.height || 460;
      pushGameParticles(w / 2, Math.max(80, h * 0.3), feverMult > 1 ? '#fbbf24' : '#f43f5e', 36);
      playSound('word_clear');
      speakWord(evalRes.matchedAnswer || q.v4Display || q.word);
      triggerGameToast(
        `💥 HẠ GỤC BOSS! "${evalRes.matchedAnswer}" +${totalGain}đ${speedBonus > 0 ? ` (⚡+${speedBonus})` : ''}${feverMult > 1 ? ' 🔥 FEVER x2!' : ''}`,
        true
      );
      handleWordCleared(true, nextScore, nextCombo, {
        questionKey: `4:${q.word}`,
        word: q.word,
        reactionMs
      });
    } else {
      playSound('wrong');
      rt.combo = 0;
      setGameCombo(0);
      triggerGameToast(`❌ "${rawTyped}" chưa khớp đáp án! Kiểm tra chính tả hoặc bấm Gợi ý (-300đ).`, false);
    }
  };

  // Handle continuous typing attack in Round 2 (Full Word Boss)
  const handleGameTypingInput = (char) => {
    const rt = gameRuntimeRef.current;
    if (rt.subState !== 'PLAYING' || rt.round !== 2 || !rt.activeQuestion || rt.questionResolved) return;

    const q = rt.activeQuestion;
    const target = getGameTypingTarget(q, rt.round);
    const expected = target[rt.typedProgress];

    if (char === expected) {
      playSound('type_hit');
      const nextProgress = skipNonAlphaIndex(target, rt.typedProgress + 1);
      rt.typedProgress = nextProgress;
      setGameTypedProgress(nextProgress);

      // Visual continuous laser attack & hit sparks toward boss monster
      const canvas = canvasRef.current;
      const w = canvas?.width || 800;
      const h = canvas?.height || 460;
      const hitX = w / 2 + (Math.random() * 44 - 22);
      const hitY = Math.max(60, h * 0.28);
      homingLasersRef.current.push({
        x: w / 2,
        y: h - 42,
        targetX: hitX,
        targetY: hitY,
        color: '#10b981',
        progress: 0
      });
      if (homingLasersRef.current.length > 24) {
        homingLasersRef.current.splice(0, homingLasersRef.current.length - 24);
      }
      pushGameParticles(hitX, hitY, '#34d399', 6);

      if (nextProgress >= target.length) {
        rt.questionResolved = true;
        const limitSec = Math.max(1, rt.timeLimit || 25);
        const remainRatio = Math.max(0, Math.min(1, timeRemainingFloatRef.current / limitSec));
        const reactionMs = Math.max(200, Math.round((limitSec - timeRemainingFloatRef.current) * 1000));
        const speedBonus = Math.round(remainRatio * 120);
        const feverMult = rt.combo >= 3 ? 2 : 1;
        const totalGain = (200 + rt.combo * 25 + speedBonus) * feverMult;
        const nextScore = rt.score + totalGain;
        const nextCombo = rt.combo + 1;

        rt.score = nextScore;
        rt.combo = nextCombo;
        setGameScore(nextScore);
        setGameCombo(nextCombo);

        pushGameParticles(w / 2, Math.max(80, h * 0.3), feverMult > 1 ? '#fbbf24' : '#34d399', 26);
        playSound('word_clear');
        speakWord(q.word);
        triggerGameToast(
          `🎯 Chính xác! ${q.word} (${q.ipa}) +${totalGain}đ${speedBonus > 0 ? ` (⚡+${speedBonus})` : ''}${feverMult > 1 ? ' 🔥 FEVER x2!' : ''}`,
          true
        );
        handleWordCleared(true, nextScore, nextCombo, {
          questionKey: `${rt.round}:${q.word}`,
          word: q.word,
          reactionMs
        });
      }
    } else {
      playSound('wrong');
      rt.combo = 0;
      setGameCombo(0);
      triggerGameToast(`❌ Sai chữ cái "${char}". Gõ chính xác để tấn công Boss!`, false);
    }
  };

  const handleGameHint = () => {
    const rt = gameRuntimeRef.current;
    if (rt.subState !== 'PLAYING' || (rt.round !== 2 && rt.round !== 4) || !rt.activeQuestion || rt.paused) return;
    if ((Number(rt.score) || 0) < 300) {
      playSound('wrong');
      triggerGameToast('❌ Cần tối thiểu 300 điểm mới được dùng Gợi ý!', false);
      return;
    }

    if (rt.round === 4) {
      const q = rt.activeQuestion;
      const primaryAns = String(q.v4Answers?.[0] || q.v4Display || q.collocation || q.word || '').trim();
      if (!primaryAns) return;
      const currentVal = String(rt.round4TypedText || '');
      let matchPrefix = 0;
      const lowCur = currentVal.toLowerCase();
      const lowTarget = primaryAns.toLowerCase();
      while (matchPrefix < lowCur.length && matchPrefix < lowTarget.length && lowCur[matchPrefix] === lowTarget[matchPrefix]) {
        matchPrefix += 1;
      }
      const nextStepLen = Math.min(primaryAns.length, matchPrefix + Math.max(3, Math.ceil(primaryAns.length * 0.25)));
      const hinted = primaryAns.slice(0, nextStepLen);
      const nextScore = Math.max(0, rt.score - 300);
      rt.score = nextScore;
      setGameScore(nextScore);
      handleRound4InputChange(hinted);
      return;
    }

    const nextChar = getGameTypingTarget(rt.activeQuestion, rt.round)[rt.typedProgress];
    if (!nextChar) return;
    const nextScore = Math.max(0, rt.score - 300);
    rt.score = nextScore;
    setGameScore(nextScore);
    handleGameTypingInput(nextChar);
  };

  const handleUseFreezePowerup = () => {
    const rt = gameRuntimeRef.current;
    if (rt.subState !== 'PLAYING' || rt.paused || freezeCharges <= 0 || !rt.activeQuestion) return;
    bonusTimeSecRef.current += 8;
    freezeUntilRef.current = Date.now() + 4500;
    setFreezeCharges(prev => Math.max(0, prev - 1));
    setIsFrozenBoost(true);
    setGameTimeLeft(prev => prev + 8);
    const canvas = canvasRef.current;
    pushGameParticles((canvas?.width || 800) / 2, Math.max(90, (canvas?.height || 460) * 0.35), '#38bdf8', 24);
    playSound('word_clear');
    triggerGameToast('❄️ Đóng băng mục tiêu +8 giây!', true);
    setTimeout(() => {
      if (Date.now() >= freezeUntilRef.current - 50) {
        setIsFrozenBoost(false);
      }
    }, 4500);
  };

  const handleToggleGamePause = () => {
    const rt = gameRuntimeRef.current;
    if (rt.subState !== 'PLAYING' || !rt.isSandbox) return;
    if (!rt.paused) {
      pausedStartedAtRef.current = Date.now();
      rt.paused = true;
      setGamePaused(true);
      showToast('Đã tạm dừng màn demo để giảng giải từ vựng.', 'info');
    } else {
      if (pausedStartedAtRef.current > 0) {
        bonusTimeSecRef.current += (Date.now() - pausedStartedAtRef.current) / 1000;
        pausedStartedAtRef.current = 0;
      }
      rt.paused = false;
      setGamePaused(false);
    }
  };

  const handleToggleGameMute = () => {
    const nextMuted = !gameMuted;
    setGameMuted(nextMuted);
    if (typeof window !== 'undefined') {
      window.__lexiprepMuted = nextMuted;
      if (nextMuted) {
        stopSpeakingWord();
      }
    }
    showToast(nextMuted ? 'Đã tắt âm thanh hiệu ứng & giọng đọc.' : 'Đã bật lại âm thanh Game.', 'info');
  };

  // Per-Word Countdown Timer for Game Arena (Round 1, Round 2, Round 3)
  useEffect(() => {
    clearInterval(wordTimerRef.current);
    if (view !== 'GAME_ARENA' || gameSubState !== 'PLAYING' || !activeQuestion) return;

    const speedMode = gameRuntimeRef.current.speedMode || 'normal';
    const limit = getSpeedAdjustedTimeLimit(gameRound, speedMode);
    wordStartedAtRef.current = Date.now();
    bonusTimeSecRef.current = 0;
    pausedStartedAtRef.current = 0;
    timeRemainingFloatRef.current = limit;
    gameRuntimeRef.current.timeLimit = limit;
    gameRuntimeRef.current.questionResolved = false;
    gameRuntimeRef.current.round4TypedText = '';
    gameRuntimeRef.current.round4MatchRatio = 0;
    setGameRound4Input('');

    wordTimerRef.current = setInterval(() => {
      const rt = gameRuntimeRef.current;
      if (rt.subState !== 'PLAYING' || rt.paused) return;
      const elapsedSec = (Date.now() - wordStartedAtRef.current) / 1000;
      const effectiveLimit = limit + bonusTimeSecRef.current;
      const remaining = Math.max(0, effectiveLimit - elapsedSec);
      timeRemainingFloatRef.current = remaining;
      setGameTimeLeft(Math.ceil(remaining));

      if (remaining <= 0 && !rt.questionResolved) {
        rt.questionResolved = true;
        clearInterval(wordTimerRef.current);
        const currentAnswer = rt.round === 4
          ? (rt.activeQuestion?.v4Display || getGameTypingTarget(rt.activeQuestion, 4))
          : (rt.activeQuestion?.word || '');
        handleGameLifeLoss(`⏰ Hết thời gian! Đáp án đúng là "${currentAnswer}"`, true);
      }
    }, 100);

    return () => clearInterval(wordTimerRef.current);
  }, [view, gameSubState, gameRound, activeQuestion]);

  // Keyboard Event Listeners for Game Arena
  useEffect(() => {
    if (view !== 'GAME_ARENA' || gameSubState !== 'PLAYING') return;

    const handleKeyDown = (e) => {
      const rt = gameRuntimeRef.current;
      const activeTag = document.activeElement?.tagName;
      const isFormInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      if ((e.code === 'Tab' || e.key === 'Tab') && rt.activeQuestion) {
        e.preventDefault();
        e.stopPropagation();
        const phraseToSpeak = rt.round === 4
          ? String(rt.activeQuestion.v4Question || '').replace(/_{3,}/g, ' blank ')
          : rt.activeQuestion.word;
        speakWord(phraseToSpeak);
        return;
      }
      if (isFormInputFocused) return;
      if (e.code === 'Digit2') {
        e.preventDefault();
        handleUseFreezePowerup();
        return;
      }
      if (rt.paused) return;
      if (rt.round === 2) {
        if (e.code === 'Digit1') {
          e.preventDefault();
          handleGameHint();
          return;
        }
        if (e.key && e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
          e.preventDefault();
          handleGameTypingInput(e.key.toUpperCase());
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [view, gameSubState, freezeCharges, gamePaused]);

  // Canvas Animation Game Loop (Space-Shooter Canvas with ResizeObserver)
  useEffect(() => {
    if (view !== 'GAME_ARENA') {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const parentEl = canvas.parentElement;

    const isLowEndDevice =
      typeof navigator !== 'undefined' &&
      ((Number(navigator.hardwareConcurrency) > 0 && Number(navigator.hardwareConcurrency) <= 4) ||
        (Number(navigator.deviceMemory) > 0 && Number(navigator.deviceMemory) <= 4));

    let width = (canvas.width = Math.max(300, parentEl?.clientWidth || 800));
    let height = (canvas.height = Math.max(220, parentEl?.clientHeight || 460));

    let playerX = width / 2;
    let bullets = [];
    let chickens = [];
    let stars = [];
    const pressedKeys = {};

    const starCount = isLowEndDevice ? 24 : 65;
    for (let i = 0; i < starCount; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 2 + 0.5,
        speed: Math.random() * 1.1 + 0.3
      });
    }

    const spawnRoundChickens = (q, roundNum = 1) => {
      chickens = [];
      if (!q) return;
      let choices = [];
      if (roundNum === 1) {
        const safeWord = String(q.word ?? '').trim();
        const safeDistractors = Array.isArray(q.distractors)
          ? q.distractors.map(w => String(w ?? '').trim()).filter(Boolean)
          : [];
        choices = [
          ...(safeWord ? [{ word: safeWord, fullValue: safeWord, isCorrect: true }] : []),
          ...safeDistractors.map(w => ({ word: w, fullValue: w, isCorrect: false }))
        ].sort(() => Math.random() - 0.5);
      } else if (roundNum === 3 && Array.isArray(q.v3Choices)) {
        choices = q.v3Choices.map((rawC, cIdx) => {
          const c = String(rawC ?? '');
          const code = String.fromCharCode(65 + cIdx);
          const shortWord = c.length > 16 ? `${code}. ${c.slice(0, 14)}…` : `${code}. ${c}`;
          return { word: shortWord, fullValue: c, isCorrect: c === String(q.v3Target ?? '') };
        });
      }

      const twoRows = width < 620 && choices.length >= 4;
      const topCount = twoRows ? Math.ceil(choices.length / 2) : choices.length;
      const bottomCount = choices.length - topCount;

      choices.forEach((c, idx) => {
        const isSecondRow = twoRows && idx >= topCount;
        const rowCount = isSecondRow ? bottomCount : topCount;
        const rowIdx = isSecondRow ? idx - topCount : idx;
        const margin = Math.min(72, width * 0.14);
        const usableW = Math.max(120, width - margin * 2);
        const slotX = rowCount === 1
          ? width / 2
          : margin + (usableW * rowIdx) / (rowCount - 1);

        chickens.push({
          x: slotX,
          baseX: slotX,
          rowOffset: isSecondRow ? 74 : (idx % 2 === 0 ? 0 : 22),
          y: 70,
          width: Math.min(132, Math.max(88, width / 5)),
          height: 58,
          word: c.word,
          fullValue: c.fullValue,
          isCorrect: c.isCorrect,
          wingPhase: Math.random() * Math.PI * 2,
          swayRange: width < 520 ? 8 : 16
        });
      });
    };

    if ((gameRound === 1 || gameRound === 3) && activeQuestion && gameSubState === 'PLAYING') {
      spawnRoundChickens(activeQuestion, gameRound);
    }

    const syncCanvasDimensions = () => {
      if (!parentEl) return;
      const nextW = Math.max(300, Math.floor(parentEl.clientWidth));
      const nextH = Math.max(220, Math.floor(parentEl.clientHeight));
      if (nextW === width && nextH === height) return;

      const ratioX = nextW / Math.max(1, width);
      const ratioY = nextH / Math.max(1, height);

      width = canvas.width = nextW;
      height = canvas.height = nextH;

      playerX = Math.max(36, Math.min(width - 36, playerX * ratioX));
      chickens.forEach(c => {
        c.baseX = Math.max(54, Math.min(width - 54, c.baseX * ratioX));
        c.x = Math.max(54, Math.min(width - 54, c.x * ratioX));
      });
      stars.forEach(s => {
        s.x = (s.x * ratioX) % width;
        s.y = (s.y * ratioY) % height;
      });
    };

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && parentEl) {
      resizeObserver = new ResizeObserver(syncCanvasDimensions);
      resizeObserver.observe(parentEl);
    }
    window.addEventListener('resize', syncCanvasDimensions);

    const handleMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = width / Math.max(1, rect.width);
      playerX = Math.max(36, Math.min(width - 36, (e.clientX - rect.left) * scaleX));
    };

    const fireBullet = () => {
      const r = gameRuntimeRef.current.round;
      if ((r === 1 || r === 3) && gameRuntimeRef.current.subState === 'PLAYING' && !gameRuntimeRef.current.paused) {
        bullets.push({ x: playerX, y: height - 74, speed: 13 });
        playSound('shoot');
      }
    };

    const handleClick = () => fireBullet();

    const handleTouchMove = (e) => {
      const r = gameRuntimeRef.current.round;
      if ((r !== 1 && r !== 3) || gameRuntimeRef.current.subState !== 'PLAYING') return;
      if (!e.touches?.[0]) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = width / Math.max(1, rect.width);
      playerX = Math.max(36, Math.min(width - 36, (e.touches[0].clientX - rect.left) * scaleX));
    };

    const handleTouchStart = (e) => {
      const r = gameRuntimeRef.current.round;
      if ((r !== 1 && r !== 3) || gameRuntimeRef.current.subState !== 'PLAYING') return;
      handleTouchMove(e);
      fireBullet();
    };

    const handleKeyDownCanvas = (e) => {
      pressedKeys[e.code] = true;
      const r = gameRuntimeRef.current.round;
      if (e.code === 'Space' && (r === 1 || r === 3) && gameRuntimeRef.current.subState === 'PLAYING') {
        e.preventDefault();
        fireBullet();
      }
    };

    const handleKeyUpCanvas = (e) => {
      pressedKeys[e.code] = false;
    };

    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('click', handleClick);
    canvas.addEventListener('touchmove', handleTouchMove, { passive: true });
    canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('keydown', handleKeyDownCanvas);
    window.addEventListener('keyup', handleKeyUpCanvas);

    const renderLoop = () => {
      try {
        syncCanvasDimensions();
        ctx.clearRect(0, 0, width, height);

      const rt = gameRuntimeRef.current;
      const isDark = rt.darkMode !== false;
      const isFrozen = Date.now() < freezeUntilRef.current;

      // Keyboard ship steering for shooter rounds (1, 3)
      if ((rt.round === 1 || rt.round === 3) && rt.subState === 'PLAYING' && !rt.paused) {
        if (pressedKeys['ArrowLeft'] || pressedKeys['KeyA']) {
          playerX = Math.max(36, playerX - 7);
        }
        if (pressedKeys['ArrowRight'] || pressedKeys['KeyD']) {
          playerX = Math.min(width - 36, playerX + 7);
        }
      }

      // Starfield / Pastel Daytime Sky Sparkles
      stars.forEach((s, idx) => {
        if (!rt.paused) {
          s.y += s.speed * (isFrozen ? 0.35 : 1);
          if (s.y > height) {
            s.y = 0;
            s.x = Math.random() * width;
          }
        }
        if (isDark) {
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.5;
        } else {
          ctx.fillStyle = idx % 3 === 0 ? '#007a7a' : idx % 2 === 0 ? '#f472b6' : '#38bdf8';
          ctx.globalAlpha = 0.28;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, isDark ? s.size : s.size * 1.15, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      const limit = Math.max(1, rt.timeLimit || 25);
      const elapsedRatio = Math.min(1, Math.max(0, 1 - timeRemainingFloatRef.current / limit));

      // Subtle Danger Warning Line near ship when time <= 6s
      if (rt.subState === 'PLAYING' && timeRemainingFloatRef.current <= 6) {
        const dangerY = height - 82;
        ctx.save();
        ctx.strokeStyle = isDark ? 'rgba(244, 63, 94, 0.45)' : 'rgba(225, 29, 72, 0.65)';
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(20, dangerY);
        ctx.lineTo(width - 20, dangerY);
        ctx.stroke();
        ctx.restore();
      }

      // Bullets & Hit detection (Round 1)
      ctx.fillStyle = isDark ? '#00f2fe' : '#007a7a';
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        if (!rt.paused) b.y -= b.speed;
        ctx.beginPath();
        ctx.roundRect(b.x - 3, b.y, 6, 16, 3);
        ctx.fill();

        let bulletRemoved = false;
        if ((rt.round === 1 || rt.round === 3) && rt.subState === 'PLAYING' && !rt.questionResolved && !rt.paused) {
          for (let j = chickens.length - 1; j >= 0; j--) {
            const c = chickens[j];
            if (
              b.x > c.x - c.width / 2 &&
              b.x < c.x + c.width / 2 &&
              b.y > c.y - c.height / 2 &&
              b.y < c.y + c.height / 2 + 22
            ) {
              bullets.splice(i, 1);
              bulletRemoved = true;
              const hitOk = resolveGameChoiceAttemptRef.current?.(c.fullValue || c.word, c.isCorrect, c.x, c.y);
              if (!hitOk) {
                chickens.splice(j, 1);
              }
              break;
            }
          }
        }

        if (!bulletRemoved && b.y < -20) {
          bullets.splice(i, 1);
        }
      }

      // Homing Lasers (Round 2 & Round 4 typing hits)
      const lasers = homingLasersRef.current;
      for (let i = lasers.length - 1; i >= 0; i--) {
        const hl = lasers[i];
        if (!rt.paused) hl.progress += 0.22;
        ctx.strokeStyle = hl.color || '#10b981';
        ctx.lineWidth = rt.round === 4 ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(hl.x, hl.y);
        const curX = hl.x + (hl.targetX - hl.x) * Math.min(1, hl.progress);
        const curY = hl.y + (hl.targetY - hl.y) * Math.min(1, hl.progress);
        ctx.lineTo(curX, curY);
        ctx.stroke();
        if (hl.progress >= 1) lasers.splice(i, 1);
      }

      // Particle explosions & Freeze crystal sparks
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!rt.paused) {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.96;
          p.vy *= 0.96;
          p.alpha -= 0.028;
        }
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw Chickens (Round 1, 3) - smoothly descend with timer
      if ((rt.round === 1 || rt.round === 3) && rt.subState === 'PLAYING') {
        const topBaseY = Math.max(46, height * 0.14);
        const maxDescendY = Math.max(topBaseY + 20, height - 172);
        chickens.forEach(c => {
          if (!rt.paused) {
            c.wingPhase += isFrozen ? 0.03 : 0.1;
            c.x = c.baseX + Math.sin(c.wingPhase * 0.5) * c.swayRange;
          }
          c.y = topBaseY + c.rowOffset + elapsedRatio * (maxDescendY - topBaseY - c.rowOffset);

          ctx.save();
          ctx.translate(c.x, c.y);

          if (isFrozen) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, 26, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Wings
          const wingY = Math.sin(c.wingPhase) * 6;
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.ellipse(-24, wingY, 12, 6, -0.3, 0, Math.PI * 2);
          ctx.ellipse(24, wingY, 12, 6, 0.3, 0, Math.PI * 2);
          ctx.fill();

          // Body
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();
          if (!isDark) {
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          // Comb & Beak
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, -18, 5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(-4, -2);
          ctx.lineTo(4, -2);
          ctx.lineTo(0, 5);
          ctx.fill();

          // Word card
          ctx.font = 'bold 12px "JetBrains Mono", monospace';
          const textW = Math.max(82, ctx.measureText(c.word).width + 16);
          ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.96)';
          ctx.strokeStyle = isDark ? '#00f2fe' : '#007a7a';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-textW / 2, 18, textW, 24, 6);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isDark ? '#ffffff' : '#0f172b';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(c.word, 0, 30);

          ctx.restore();
        });
      }

      // Draw Giant Boss Monster (Round 2: Gõ Từ Full & Round 4: Gõ Collocation Diệt Boss)
      if ((rt.round === 2 || rt.round === 4) && rt.activeQuestion && rt.subState === 'PLAYING') {
        const isCollocationBoss = rt.round === 4;
        const swayX = Math.sin(Date.now() * (isCollocationBoss ? 0.003 : 0.0025)) * Math.min(75, width * 0.14);
        const bossX = width / 2 + swayX;
        const startBossY = Math.max(66, height * 0.22);
        const endBossY = Math.max(startBossY + 35, height - 118);
        const bossY = startBossY + elapsedRatio * (endBossY - startBossY);

        // Compute Boss HP based on remaining untyped letters (R2) or live typing match ratio (R4)
        const targetPhrase = getGameTypingTarget(rt.activeQuestion, rt.round);
        let hpRatio = 1;
        if (isCollocationBoss) {
          hpRatio = Math.max(0, 1 - (Number(rt.round4MatchRatio) || 0));
        } else {
          let totalAlpha = 0;
          let typedAlpha = 0;
          for (let k = 0; k < targetPhrase.length; k++) {
            if (/^[A-Z]$/.test(targetPhrase[k])) {
              totalAlpha += 1;
              if (k < rt.typedProgress) typedAlpha += 1;
            }
          }
          hpRatio = totalAlpha > 0 ? Math.max(0, (totalAlpha - typedAlpha) / totalAlpha) : 1;
        }

        // Update active homing laser targets
        lasers.forEach(hl => {
          hl.targetX = bossX;
          hl.targetY = bossY;
        });

        ctx.save();
        ctx.translate(bossX, bossY);

        // Freeze crystal aura or Danger halo
        if (isFrozen) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 0, (isCollocationBoss ? 48 : 44) + Math.sin(Date.now() * 0.015) * 3, 0, Math.PI * 2);
          ctx.stroke();
        } else if (timeRemainingFloatRef.current <= 6 || isCollocationBoss) {
          ctx.strokeStyle = isCollocationBoss ? 'rgba(244, 63, 94, 0.45)' : 'rgba(244, 63, 94, 0.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, (isCollocationBoss ? 46 : 42) + Math.sin(Date.now() * 0.02) * 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Boss Wings
        const wingY = Math.sin(Date.now() * 0.011) * 8;
        ctx.fillStyle = isCollocationBoss ? '#fb7185' : '#fcd34d';
        ctx.beginPath();
        ctx.ellipse(isCollocationBoss ? -44 : -38, wingY, isCollocationBoss ? 19 : 16, 9, -0.3, 0, Math.PI * 2);
        ctx.ellipse(isCollocationBoss ? 44 : 38, wingY, isCollocationBoss ? 19 : 16, 9, 0.3, 0, Math.PI * 2);
        ctx.fill();

        // Giant Boss Body
        const bodyRadius = isCollocationBoss ? 34 : 30;
        ctx.fillStyle = isCollocationBoss ? '#e11d48' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, bodyRadius, 0, Math.PI * 2);
        ctx.fill();

        // Eyes & angry brows in Round 4
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-11, -5, 5.5, 0, Math.PI * 2);
        ctx.arc(11, -5, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-11, -5, 2.7, 0, Math.PI * 2);
        ctx.arc(11, -5, 2.7, 0, Math.PI * 2);
        ctx.fill();
        if (isCollocationBoss) {
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-18, -13);
          ctx.lineTo(-6, -9);
          ctx.moveTo(18, -13);
          ctx.lineTo(6, -9);
          ctx.stroke();
        }

        // Golden Crown on Final Collocation Boss in Round 4
        if (isCollocationBoss) {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.moveTo(-20, -33);
          ctx.lineTo(-10, -47);
          ctx.lineTo(0, -35);
          ctx.lineTo(10, -47);
          ctx.lineTo(20, -33);
          ctx.closePath();
          ctx.fill();
        }

        // Boss HP Bar (primary) + Time Bar above Boss
        const barW = isCollocationBoss ? 124 : 96;
        const barH = isCollocationBoss ? 8 : 6;
        const hpBarY = isCollocationBoss ? -62 : -54;
        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(203, 213, 225, 0.95)';
        ctx.fillRect(-barW / 2, hpBarY, barW, barH);
        ctx.fillStyle = hpRatio > 0.5 ? '#ef4444' : hpRatio > 0.25 ? '#f59e0b' : '#10b981';
        ctx.fillRect(-barW / 2, hpBarY, barW * hpRatio, barH);

        const remainRatio = Math.max(0, Math.min(1, timeRemainingFloatRef.current / limit));
        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.7)' : 'rgba(226, 232, 240, 0.9)';
        ctx.fillRect(-barW / 2, hpBarY + barH + 2, barW, 4);
        ctx.fillStyle = remainRatio > 0.4 ? (isDark ? '#22d3ee' : '#007a7a') : '#f59e0b';
        ctx.fillRect(-barW / 2, hpBarY + barH + 2, barW * remainRatio, 4);

        // Label below Boss (R2: masked letters; R4: live typed phrase or Boss Typing prompt)
        let label = '';
        if (isCollocationBoss) {
          const typedPreview = String(rt.round4TypedText || '').trim();
          label = typedPreview ? typedPreview.slice(0, 42) : 'GÕ ĐÁP ÁN & ENTER';
        } else {
          let masked = '';
          for (let k = 0; k < targetPhrase.length; k++) {
            const ch = targetPhrase[k];
            if (ch === ' ') masked += '   ';
            else if (k < rt.typedProgress || !/^[A-Z]$/.test(ch)) masked += ch + ' ';
            else masked += '_ ';
          }
          label = masked.trim();
        }
        ctx.font = `bold ${label.length > 26 ? 11 : 13}px "JetBrains Mono", monospace`;
        const lblW = Math.min(width - 24, Math.max(110, ctx.measureText(label).width + 22));
        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.97)';
        ctx.strokeStyle = isCollocationBoss ? '#e11d48' : '#d97706';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-lblW / 2, bodyRadius + 8, lblW, 26, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isDark ? '#ffffff' : '#0f172b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, bodyRadius + 21);

        ctx.restore();
      }

      // Draw Player Spaceship with chosen Animal Pilot + Accessory inside Glass Cockpit (Rounds 1..4)
      const shipX = (rt.round === 1 || rt.round === 3) ? playerX : width / 2;
      drawAnimalSpaceshipCanvas(ctx, {
        x: shipX,
        y: height - 48,
        animalId: rt.animalId || 'cat',
        accessoryId: rt.accessoryId || 'crown',
        colorId: rt.crewColorId || 'cyan',
        combo: rt.combo,
        round: rt.round,
        isFrozen,
        paused: rt.paused,
        timeMs: Date.now(),
        avatarImg: avatarImageRef.current
      });
      } catch (_renderErr) {
        // Keep animation loop alive on legacy GPU/canvas hiccups instead of freezing screen
      }

      animFrameRef.current = requestAnimationFrame(renderLoop);
    };

    animFrameRef.current = requestAnimationFrame(renderLoop);

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', syncCanvasDimensions);
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('click', handleClick);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('keydown', handleKeyDownCanvas);
      window.removeEventListener('keyup', handleKeyUpCanvas);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [view, gameRound, activeQuestion, gameSubState]);


  const dailySpeakingCompliance = (() => {
    if (!syncHydrated || !currentUser?.username) {
      return { myPendingDailyTests: [], missingStudentSummaries: [] };
    }
    return evaluateSpeakingDailyCompliance({
      tests,
      attempts,
      usersDb,
      classesDb,
      viewerUser: currentUser,
      nowMs: Date.now() + serverClockOffsetMs
    });
  })();
  const dailySpeakingPendingCount = 0;
  const openSpeakingDaily = () => {
    if (currentUser?.isGuest && currentUser.role !== 'teacher') {
      showToast('Tài khoản Khách chỉ được phép mua và thi Đề Thực Chiến & Mock Test.', 'error');
      setView('HOME');
      return;
    }
    setFocusedTestId(null);
    setSkillHubTab('forecast');
    setView('SKILL_HUB');
  };

  const titleUnlockEval = (() => {
    if (!syncHydrated || !currentUser?.username) {
      return { shouldPersistBaseline: false, baselineToSave: null, newlyUnlockedItems: [] };
    }
    const unameKey = currentUser.username.toLowerCase();
    const hasLocal = Object.prototype.hasOwnProperty.call(localSeenTitlesMap, unameKey);
    const localAck = hasLocal ? localSeenTitlesMap[unameKey] : [];
    const effectiveNowMs = Date.now() + serverClockOffsetMs;
    const summary = resolveStudentTitleSummary(currentUser, attempts, roomsDb, customTitles, paymentConfig, {
      gamePracticeLeaderboard,
      dailyRankTitles,
      usersDb,
      nowMs: effectiveNowMs
    });
    return evaluateTitleUnlockNotification({
      user: currentUser,
      titleSummary: summary,
      localAcknowledgedIds: localAck,
      hasLocalBaseline: hasLocal,
      nowMs: effectiveNowMs
    });
  })();

  const handleUpdateUserProfileFieldsRef = useRef(null);
  handleUpdateUserProfileFieldsRef.current = handleUpdateUserProfileFields;
  const titleBaselineKey = (titleUnlockEval.baselineToSave || []).join(',');

  useEffect(() => {
    const uname = currentUser?.username;
    if (!syncHydrated || !uname || !titleUnlockEval.shouldPersistBaseline || !titleBaselineKey) {
      return;
    }
    const cacheKey = `${uname.toLowerCase()}:${titleBaselineKey}`;
    if (titleBaselinePersistedRef.current === cacheKey) return;
    titleBaselinePersistedRef.current = cacheKey;
    const ids = titleBaselineKey.split(',').filter(Boolean);
    persistLocalSeenTitles(uname, ids);
    Promise.resolve().then(() => {
      setLocalSeenTitlesMap(prev => ({ ...prev, [uname.toLowerCase()]: ids }));
      handleUpdateUserProfileFieldsRef.current?.(uname, {
        acknowledgedTitleIds: ids,
        silentToast: true
      });
    });
  }, [syncHydrated, currentUser?.username, titleUnlockEval.shouldPersistBaseline, titleBaselineKey]);

  const canShowTitleCelebration =
    syncHydrated &&
    Boolean(currentUser?.username) &&
    view !== 'AUTH' &&
    view !== 'EXAM_MODE' &&
    view !== 'SPEAKING_MODE' &&
    !(view === 'GAME_ARENA' && gameSubState === 'PLAYING');

  const activeCelebratingTitles = canShowTitleCelebration ? titleUnlockEval.newlyUnlockedItems : [];

  useEffect(() => {
    const uname = String(currentUser?.username || '').trim().toLowerCase();
    if (
      !syncHydrated ||
      !uname ||
      currentUser?.role === 'teacher' ||
      view !== 'HOME'
    ) {
      return undefined;
    }
    try {
      const seenKey = `ielts_real_exam_pricing_shown_${uname}`;
      if (sessionStorage.getItem(seenKey)) return undefined;
      sessionStorage.setItem(seenKey, '1');
    } catch {
      return undefined;
    }
    const timerId = setTimeout(() => {
      setShowRealExamPricingModal(true);
    }, 220);
    return () => clearTimeout(timerId);
  }, [syncHydrated, currentUser, view]);

  const handleNavigateAfterPurchase = (nextView, arg) => {
    setGlobalCheckoutState(null);
    if (nextView === 'EXAM_START' && arg) {
      startExam(arg);
      return;
    }
    if (nextView === 'CREATE_FRIEND_ROOM') {
      setGameSubState('JOIN');
      setView('GAME_ARENA');
      setShowCreateRoomModal(true);
      return;
    }
    if (nextView === 'GAME_ARENA_GACHA') {
      setArenaInitialMode('knight_rpg_gacha');
      setArenaEntryNonce(n => n + 1);
      setGameSubState('JOIN');
      setView('GAME_ARENA');
      return;
    }
    if (arg) setSkillHubTab(arg);
    setView(nextView);
  };

  const handleAcknowledgeTitles = ({ equipTitle = null, openProfile = false } = {}) => {
    const uname = currentUser?.username;
    if (!uname) return;
    const unameKey = uname.toLowerCase();
    const newlyIds = activeCelebratingTitles.map(item => item.ackKey || item.id).filter(Boolean);
    const mergedIds = Array.from(
      new Set([
        ...(Array.isArray(currentUser.acknowledgedTitleIds) ? currentUser.acknowledgedTitleIds : []),
        ...(Array.isArray(localSeenTitlesMap[unameKey]) ? localSeenTitlesMap[unameKey] : []),
        ...newlyIds,
        'newbie'
      ])
    );
    persistLocalSeenTitles(uname, mergedIds);
    setLocalSeenTitlesMap(prev => ({ ...prev, [unameKey]: mergedIds }));
    handleUpdateUserProfileFields(uname, {
      acknowledgedTitleIds: mergedIds,
      ...(equipTitle ? { equippedTitleId: equipTitle.id, showTitleBadge: true } : {}),
      ...(equipTitle
        ? { customToast: `Đã trang bị danh hiệu mới: ${equipTitle.icon} ${equipTitle.label}!` }
        : { silentToast: true })
    });
    if (openProfile) {
      openMemberProfile(uname, view);
    }
  };

  // ==========================================
  // MAIN VIEW ROUTER
  // ==========================================
  const filterAndSyncVisibleNotifications = (rawList = []) => {
    const testMap = new Map((Array.isArray(tests) ? tests : []).map(t => [t?.id, t]));
    const hasLoadedTests = testMap.size > 0;
    return (Array.isArray(rawList) ? rawList : [])
      .filter(n => {
        if (!n) return false;
        if (n.testId && hasLoadedTests) {
          const linked = testMap.get(n.testId);
          if (!linked) return false;
          const vis = String(linked.visibility || linked.examConfig?.visibility || 'public').toLowerCase();
          if (vis === 'private' || Boolean(linked.isHidden)) return false;
        }
        return true;
      })
      .map(n => {
        if (!n?.createdBy) return n;
        const liveCreator = usersDb?.[n.createdBy];
        const liveName = String(liveCreator?.name || '').trim();
        const prevName = String(n.createdByName || '').trim();
        if (!liveName || liveName === prevName) return n;
        return {
          ...n,
          createdByName: liveName,
          title: prevName && String(n.title || '').includes(prevName) ? String(n.title).split(prevName).join(liveName) : n.title,
          message: prevName && String(n.message || '').includes(prevName) ? String(n.message).split(prevName).join(liveName) : n.message
        };
      });
  };
  const visibleNavbarNotifications = filterAndSyncVisibleNotifications(notifications);
  const visibleSentNotifications = filterAndSyncVisibleNotifications(sentNotifications);

  return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B] font-sans text-[#0F172A] dark:text-[#FAFAFA] antialiased selection:bg-[#007A7A]/20 dark:selection:bg-zinc-700 transition-colors duration-200">
      {/* Navbar rendered when not on Auth, Full Exam, Speaking Room, Game Arena, or EssayTown */}
      {view !== 'AUTH' && view !== 'EXAM_MODE' && view !== 'SPEAKING_MODE' && view !== 'GAME_ARENA' && view !== 'ESSAY_TOWN' && (
        <Navbar
          currentUser={currentUser}
          dailySpeakingPendingCount={dailySpeakingPendingCount}
          darkMode={darkMode}
          essayTownStudentAccess={essayTownStudentAccess}
          handleLogout={handleLogout}
          notifications={visibleNavbarNotifications}
          onDeleteNotification={handleDeleteNotification}
          onDismissNotifications={handleDismissNotifications}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onOpenAccountSecurity={tab => setAccountSecurityTab(tab || 'password')}
          onOpenNotificationTarget={handleOpenNotificationTarget}
          onOpenRealExamPricing={() => setShowRealExamPricingModal(true)}
          onOpenSpeakingDaily={openSpeakingDaily}
          openMemberProfile={openMemberProfile}
          openStudentGamePortal={openStudentGamePortal}
          onOpenEssayTown={() => {
            setPreviousView(view === 'TEACHER_DASHBOARD' ? 'TEACHER_DASHBOARD' : 'HOME');
            setView('ESSAY_TOWN');
          }}
          onOpenCaseClosed={() => {
            setPreviousView(view === 'TEACHER_DASHBOARD' ? 'TEACHER_DASHBOARD' : 'HOME');
            setView('CASE_CLOSED');
          }}
          onOpenWorldHub={() => {
            setPreviousView(view === 'TEACHER_DASHBOARD' ? 'TEACHER_DASHBOARD' : 'HOME');
            setView('IELTS_WORLD_HUB');
          }}
          setDarkMode={setDarkMode}
          setSelectedProfileStudent={setSelectedProfileStudent}
          setShowAvatarModal={setShowAvatarModal}
          setView={setView}
          view={view}
        />
      )}

      {/* Route Transition Progress Bar (crisp 2px GPU sweep — zero spinner noise) */}
      {view !== 'EXAM_MODE' && view !== 'GAME_ARENA' && view !== 'ESSAY_TOWN' && (
        <div
          key={`route-loader-${view}-${
            view === 'TEACHER_DASHBOARD'
              ? teacherHubTab
              : view === 'SKILL_HUB'
              ? skillHubTab
              : view === 'STUDENT_PROFILE'
              ? selectedProfileStudent || ''
              : view === 'EXAM_BUILDER'
              ? builderTab || ''
              : view === 'RESULT_VIEW'
              ? `${selectedAttemptId || ''}-${resultReviewTab || ''}`
              : ''
          }`}
          className="pointer-events-none"
          aria-hidden="true"
        >
          <div className="apple-route-progress-bar" />
        </div>
      )}

      {/* Main Views — rendered directly without outer key remount wrapper; standard hub pages animate their own content container only (modals stay outside; ExamMode & GameArena stay untouched) */}
      {view === 'AUTH' && (
        <AuthScreen
          authError={authError}
          authForm={authForm}
          authLoading={authLoading}
          authLoadingStage={authLoadingStage}
          darkMode={darkMode}
          handleAuthSubmit={handleAuthSubmit}
          onGuestRegistered={handleGuestRegistered}
          onPasswordRecovered={handleSyncRememberedPassword}
          onRemoveRememberedLogin={handleRemoveRememberedLogin}
          onSelectRememberedLogin={handleSelectRememberedLogin}
          rememberPassword={rememberPassword}
          rememberedLogins={rememberedLogins}
          setAuthError={setAuthError}
          setAuthForm={setAuthForm}
          setDarkMode={setDarkMode}
          setRememberPassword={setRememberPassword}
          setShowAuthPass={setShowAuthPass}
          showAuthPass={showAuthPass}
          showToast={showToast}
        />
      )}

      {view === 'HOME' && (
        <StudentHome
          attempts={attempts}
          classesDb={classesDb}
          currentUser={currentUser}
          customTitles={customTitles}
          dailyRankTitles={dailyRankTitles}
          examUnlockTokens={examUnlockTokens}
          focusedTestId={focusedTestId}
          gamePracticeLeaderboard={gamePracticeLeaderboard}
          onClearFocusedTest={() => setFocusedTestId(null)}
          onOpenCheckoutModal={openGlobalCheckoutModal}
          onOpenRealExamPricing={() => setShowRealExamPricingModal(true)}
          openExamBuilder={openExamBuilder}
          onRedeemRealExamCredit={handleRedeemRealExamCredit}
          openMemberProfile={openMemberProfile}
          openSkillPracticeHub={(tab = 'forecast') => {
            setFocusedTestId(null);
            setSkillHubTab(tab === 'speaking_daily' || tab === 'speaking' ? 'forecast' : tab);
            setView('SKILL_HUB');
          }}
          openSpeakingDaily={openSpeakingDaily}
          essayTownStudentAccess={essayTownStudentAccess}
          onOpenEssayTown={() => {
            setPreviousView('HOME');
            setView('ESSAY_TOWN');
          }}
          openStudentGamePortal={openStudentGamePortal}
          paymentConfig={paymentConfig}
          roomsDb={roomsDb}
          serverClockOffsetMs={serverClockOffsetMs}
          setEditingTargetUser={setEditingTargetUser}
          setPreviousView={setPreviousView}
          setSelectedAttemptId={setSelectedAttemptId}
          setSelectedProfileStudent={setSelectedProfileStudent}
          setView={setView}
          startExam={startExam}
          supportAdminProfile={supportAdminProfile}
          tests={tests}
          usersDb={usersDb}
        />
      )}

      {view === 'SKILL_HUB' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Daily Zone...</div>}>
        <SkillPracticeHub
          activeTab={skillHubTab}
          aiApiKey={aiApiKey}
          aiConfigured={Boolean(aiApiKey?.trim() || aiConfigured)}
          attempts={attempts}
          classesDb={classesDb}
          currentUser={currentUser}
          focusedTestId={focusedTestId}
          onChangeTab={nextTab => {
            setFocusedTestId(null);
            setSkillHubTab(nextTab);
          }}
          onClearFocusedTest={() => setFocusedTestId(null)}
          onNotifyMissingDaily={handleNotifyMissingDaily}
          onOpenCheckoutModal={openGlobalCheckoutModal}
          onOpenFullExamCatalog={() => {
            setFocusedTestId(null);
            setView('HOME');
          }}
          onOpenResult={attId => {
            setSelectedAttemptId(attId);
            setPreviousView('SKILL_HUB');
            setResultReviewTab('speaking');
            setView('RESULT_VIEW');
          }}
          onOpenSkillBuilder={(skill, testToEdit = null, subOpts = {}) => openSingleSkillBuilder(skill, testToEdit, [], subOpts)}
          onDeleteTest={handleDeleteTest}
          onAssignFolderClasses={handleAssignFolderClasses}
          onBulkUpdateTestHashtags={handleBulkUpdateTestHashtags}
          onBackToTeacherDashboard={() => setView('TEACHER_DASHBOARD')}
          onBulkCreateTests={handleBulkCreateTests}
          dailyFolderLabels={dailyFolderLabels}
          dailyCustomFolders={dailyCustomFolders}
          onRenameDailyFolder={handleRenameDailyFolder}
          onUpsertDailyFolder={handleUpsertDailyFolder}
          onDeleteDailyFolder={handleDeleteDailyFolder}
          onMoveTestsToDailyFolder={handleMoveTestsToDailyFolder}
          onSaveSpeakingForecast={handleSaveSpeakingForecast}
          onSpeakingRoomUnlocked={handleSpeakingRoomUnlocked}
          onStartSingleSkillExam={testId => startExam(testId)}
          onStartSpeakingExam={(testId, partMode = 'full', unlockedTest = null) => {
            setTransientSpeakingTest(null);
            startExam(testId, partMode, '', unlockedTest);
          }}
          onStartSpeakingPracticeTest={handleStartSpeakingPracticeTest}
          paymentConfig={paymentConfig}
          serverClockOffsetMs={serverClockOffsetMs}
          setApiTestState={setApiTestState}
          setShowApiKeyModal={setShowApiKeyModal}
          showToast={showToast}
          speakingForecast={speakingForecast}
          examUnlockTokens={examUnlockTokens}
          speakingUnlockTokens={speakingUnlockTokens}
          tests={tests}
          usersDb={usersDb}
        />
        </Suspense>
      )}

      {view === 'SPEAKING_MODE' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Phòng Thi Speaking...</div>}>
        <SpeakingExamRoom
          aiApiKey={aiApiKey}
          currentUser={currentUser}
          dispatchSyncAction={dispatchSyncAction}
          onAttemptCreated={newAtt => setAttempts(prev => [newAtt, ...prev])}
          onExitSpeaking={() => {
            setTransientSpeakingTest(null);
            setSelectedTestId(null);
            const targetBack = ['SKILL_HUB', 'TEACHER_DASHBOARD', 'HOME', 'STUDENT_PROFILE'].includes(previousView)
              ? previousView
              : 'SKILL_HUB';
            setView(targetBack);
          }}
          onSpeakingRoomUnlocked={handleSpeakingRoomUnlocked}
          onViewResult={attId => {
            setTransientSpeakingTest(null);
            setSelectedAttemptId(attId);
            if (!['SKILL_HUB', 'TEACHER_DASHBOARD', 'HOME', 'STUDENT_PROFILE'].includes(previousView)) {
              setPreviousView('SKILL_HUB');
            }
            setResultReviewTab('speaking');
            setView('RESULT_VIEW');
          }}
          partMode={speakingPartMode}
          selectedTestId={selectedTestId}
          showToast={showToast}
          speakingUnlockTokens={speakingUnlockTokens}
          tests={tests}
          transientTest={transientSpeakingTest}
        />
        </Suspense>
      )}

      {view === 'STUDENT_PROFILE' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Hồ Sơ Cá Nhân...</div>}>
        <StudentProfile
          adminFeedbacks={adminFeedbacks}
          adminPaymentHistory={adminPaymentHistory}
          myPaymentTransactions={myPaymentTransactions}
          attempts={attempts}
          classesDb={classesDb}
          currentRoomPin={currentRoomPin}
          currentUser={currentUser}
          customTitles={customTitles}
          dailyRankTitles={dailyRankTitles}
          dispatchSyncAction={dispatchSyncAction}
          gamePracticeLeaderboard={gamePracticeLeaderboard}
          handleTeacherOpenLobby={handleTeacherOpenLobby}
          onGrantUserTitles={handleGrantUserTitles}
          onOpenAccountSecurity={tab => setAccountSecurityTab(tab || 'password')}
          onOpenAdminTitleManager={targetUsername => setAdminTitleModalState({ isOpen: true, targetUsername: targetUsername || null })}
          onOpenRealExamPricing={() => setShowRealExamPricingModal(true)}
          onPullSync={() => pullServerSyncState(true, 'live')}
          onRequestCoverUnlock={handleRequestCoverUnlock}
          onToggleUserCoverUnlock={currentUser?.isSuperAdmin ? handleToggleUserCoverUnlock : undefined}
          onToggleUserSubscription={currentUser?.isSuperAdmin ? handleToggleUserSubscription : undefined}
          onNavigateAfterPurchase={handleNavigateAfterPurchase}
          openStudentGamePortal={openStudentGamePortal}
          paymentConfig={paymentConfig}
          previousView={previousView}
          roomsDb={roomsDb}
          selectedProfileStudent={selectedProfileStudent}
          serverClockOffsetMs={serverClockOffsetMs}
          handleUpdateUserProfileFields={handleUpdateUserProfileFields}
          setEditingTargetUser={setEditingTargetUser}
          setPreviousView={setPreviousView}
          setSelectedAttemptId={setSelectedAttemptId}
          setSelectedProfileStudent={setSelectedProfileStudent}
          setShowAvatarModal={setShowAvatarModal}
          setTeacherNotes={setTeacherNotes}
          setTempNoteText={setTempNoteText}
          setView={setView}
          showToast={showToast}
          startExam={startExam}
          supportAdminProfile={supportAdminProfile}
          teacherNotes={teacherNotes}
          tempNoteText={tempNoteText}
          tests={tests}
          usersDb={usersDb}
        />
        </Suspense>
      )}

      {view === 'GAME_ARENA' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Đấu Trường Từ Vựng...</div>}>
        <GameArena
          activeQuestion={activeQuestion}
          advanceNextGameRound={advanceNextGameRound}
          attempts={attempts}
          autoNextTimerRef={autoNextTimerRef}
          canvasRef={canvasRef}
          chatScrollRef={chatScrollRef}
          copiedRoomPin={copiedRoomPin}
          currentRoomPin={currentRoomPin}
          currentUser={currentUser}
          customTitles={customTitles}
          customVocabTopics={customVocabTopics}
          hiddenPresetVocabKeys={hiddenPresetVocabKeys}
          dailyRankTitles={dailyRankTitles}
          darkMode={darkMode}
          freezeCharges={freezeCharges}
          gameCombo={gameCombo}
          gameLives={gameLives}
          gameMuted={gameMuted}
          gameOutcome={gameOutcome}
          gamePaused={gamePaused}
          gameQueues={gameQueues}
          gamePracticeLeaderboard={gamePracticeLeaderboard}
          knightPvpLeaderboard={knightPvpLeaderboard}
          knightPvpRealtime={knightPvpRealtime}
          dispatchSyncAction={dispatchSyncAction}
          gameReviewLog={gameReviewLog}
          gameRound={gameRound}
          gameRuntimeRef={gameRuntimeRef}
          gameScore={gameScore}
          gameSubState={gameSubState}
          gameTimeLeft={gameTimeLeft}
          gameTimeLimit={gameTimeLimit}
          arenaEntryNonce={arenaEntryNonce}
          arenaInitialMode={arenaInitialMode}
          gameToast={gameToast}
          gameTypedProgress={gameTypedProgress}
          gameRound4Input={gameRound4Input}
          gameWordIdx={gameWordIdx}
          handleChangeAccessory={handleChangeAccessory}
          handleChangeAnimal={handleChangeAnimal}
          handleChangeCrewColor={handleChangeCrewColor}
          handleClearLobbyChatNow={handleClearLobbyChatNow}
          handleCopyInviteLink={handleCopyInviteLink}
          handleDeleteRoom={handleDeleteRoom}
          handleFinishRoomMatch={handleFinishRoomMatch}
          handleGameChoiceSelect={handleGameChoiceSelect}
          handleGameHint={handleGameHint}
          handleGameTypingInput={handleGameTypingInput}
          handleRound4InputChange={handleRound4InputChange}
          handleSubmitRound4Answer={handleSubmitRound4Answer}
          classesDb={classesDb}
          handleHostAddStudentsToRoom={handleHostAddStudentsToRoom}
          handleHostInviteStudentsToRoom={handleHostInviteStudentsToRoom}
          handleKickLobbyPlayer={handleKickLobbyPlayer}
          handleLeaveGameLobby={handleLeaveGameLobby}
          handleSaveHostRoomSettings={handleSaveHostRoomSettings}
          handleSendLobbyChat={handleSendLobbyChat}
          handleSetPlayerTeam={handleSetPlayerTeam}
          handleShuffleRoomTeams={handleShuffleRoomTeams}
          handleStudentJoinRoom={handleStudentJoinRoom}
          handleTeacherApproveLobbyPlayer={handleTeacherApproveLobbyPlayer}
          handleTeacherOpenLobby={handleTeacherOpenLobby}
          handleTeacherResetLobby={handleTeacherResetLobby}
          handleTeacherStartLobbyGame={handleTeacherStartLobbyGame}
          handleToggleGameMute={handleToggleGameMute}
          handleToggleGamePause={handleToggleGamePause}
          handleToggleLobbyReady={handleToggleLobbyReady}
          handleUseFreezePowerup={handleUseFreezePowerup}
          hostRoomDraft={hostRoomDraft}
          initGameCampaign={initGameCampaign}
          initPracticeGameCampaign={initPracticeGameCampaign}
          isFrozenBoost={isFrozenBoost}
          isPracticeGameSession={isPracticeGameSession}
          isSandboxRound={isSandboxRound}
          practiceTopicMeta={practiceTopicMeta}
          joinedRoomPin={joinedRoomPin}
          jumpToGameSandboxRound={jumpToGameSandboxRound}
          liveRankDeltas={liveRankDeltas}
          lobbyChatInput={lobbyChatInput}
          lobbyCountdown={lobbyCountdown}
          lobbyCountdownTimerRef={lobbyCountdownTimerRef}
          lobbyNowTick={lobbyNowTick}
          myAccessoryId={myAccessoryId}
          myAnimalId={myAnimalId}
          myCrewColor={myCrewColor}
          onOpenCheckoutModal={openGlobalCheckoutModal}
          spaceStarterGiftUnlocked={spaceStarterGiftUnlocked}
          onSyncKnightResult={payload => {
            if (!currentUser?.username) return;
            const gifted = payload?.gameCompleted
              ? claimStarterGiftOptimisticallyIfEligible(payload?.knightRpgProfile || null)
              : false;
            if (!gifted && payload?.knightRpgProfile) {
              setCurrentUser(prev =>
                prev
                  ? {
                      ...prev,
                      knightRpgProfile: payload.knightRpgProfile
                    }
                  : prev
              );
              setUsersDb(prev => ({
                ...prev,
                [currentUser.username]: {
                  ...(prev[currentUser.username] || currentUser),
                  knightRpgProfile: payload.knightRpgProfile
                }
              }));
            }
            dispatchSyncAction('SUBMIT_PRACTICE_GAME_SCORE', {
              username: currentUser.username,
              matchId: payload?.matchId || `krpg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              topicId: payload?.topicId || 'core',
              topicLabel: payload?.topicLabel || 'IELTS Core Academic',
              mode: payload?.mode || 'knight_full_4',
              gameType: 'knight_rpg',
              score: Number(payload?.score) || 0,
              passedCount: Number(payload?.passedCount) || 0,
              totalCount: Math.max(1, Number(payload?.totalCount) || 1),
              gameCompleted: Boolean(payload?.gameCompleted),
              knightRpgProfile: payload?.knightRpgProfile || null
            });
          }}
          openMemberProfile={openMemberProfile}
          knightGachaConfig={knightGachaConfig}
          onAdminGrantGachaWishes={
            currentUser?.isSuperAdmin
              ? ({ username: targetUsername, amount, note = '' }) => {
                  const cleanAmt = Math.max(1, Math.min(10000, Math.round(Number(amount) || 0)));
                  if (!targetUsername || !cleanAmt) return;
                  setUsersDb(prev => {
                    const existingKey =
                      Object.keys(prev || {}).find(
                        k => k.toLowerCase() === String(targetUsername).toLowerCase()
                      ) || targetUsername;
                    const u = prev?.[existingKey];
                    if (!u) return prev;
                    const nextCredits = Math.max(0, Math.floor(Number(u.gachaWishCredits) || 0)) + cleanAmt;
                    const prevRpg = u.knightRpgProfile && typeof u.knightRpgProfile === 'object' ? u.knightRpgProfile : {};
                    return {
                      ...prev,
                      [existingKey]: {
                        ...u,
                        gachaWishCredits: nextCredits,
                        knightRpgProfile: {
                          ...prevRpg,
                          wishes: Math.max(0, (Number(prevRpg.wishes) || 0) + cleanAmt),
                          claimedServerWishCredits: nextCredits
                        }
                      }
                    };
                  });
                  if (String(currentUser.username || '').toLowerCase() === String(targetUsername).toLowerCase()) {
                    setCurrentUser(prev => {
                      if (!prev) return prev;
                      const nextCredits = Math.max(0, Math.floor(Number(prev.gachaWishCredits) || 0)) + cleanAmt;
                      const prevRpg = prev.knightRpgProfile && typeof prev.knightRpgProfile === 'object' ? prev.knightRpgProfile : {};
                      return {
                        ...prev,
                        gachaWishCredits: nextCredits,
                        knightRpgProfile: {
                          ...prevRpg,
                          wishes: Math.max(0, (Number(prevRpg.wishes) || 0) + cleanAmt),
                          claimedServerWishCredits: nextCredits
                        }
                      };
                    });
                  }
                  dispatchSyncAction('ADMIN_GRANT_GACHA_WISHES', {
                    username: targetUsername,
                    amount: cleanAmt,
                    note
                  });
                }
              : undefined
          }
          onAdminSetGachaBannerConfig={
            currentUser?.isSuperAdmin
              ? (cfgPatch) => {
                  setKnightGachaConfig(prev => ({ ...(prev || {}), ...(cfgPatch || {}) }));
                  dispatchSyncAction('ADMIN_SET_GACHA_BANNER_CONFIG', cfgPatch || {});
                }
              : undefined
          }
          paymentConfig={paymentConfig}
          previousView={previousView}
          roomJoinError={roomJoinError}
          roomJoinForm={roomJoinForm}
          roomsDb={roomsDb}
          serverSyncConnected={serverSyncConnected}
          setCopiedRoomPin={setCopiedRoomPin}
          setCustomVocabInput={setCustomVocabInput}
          setDarkMode={setDarkMode}
          setGameSubState={setGameSubState}
          setHostRoomDraft={setHostRoomDraft}
          setLobbyChatInput={setLobbyChatInput}
          setLobbyCountdown={setLobbyCountdown}
          setMyAccessoryId={setMyAccessoryId}
          setMyAnimalId={setMyAnimalId}
          setMyCrewColor={setMyCrewColor}
          setRoomJoinError={setRoomJoinError}
          setRoomJoinForm={setRoomJoinForm}
          setShowAvatarModal={setShowAvatarModal}
          setShowCreateRoomModal={setShowCreateRoomModal}
          setShowMobileKeyboard={setShowMobileKeyboard}
          setShowVocabModal={setShowVocabModal}
          setView={setView}
          showMobileKeyboard={showMobileKeyboard}
          showToast={showToast}
          transitionCountdown={transitionCountdown}
          usersDb={usersDb}
          wordTimerRef={wordTimerRef}
        />
        </Suspense>
      )}

      {view === 'IELTS_WORLD_HUB' && currentUser && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Thế Giới Mô Phỏng IELTS...</div>}>
          <IeltsWorldHub
            currentUser={currentUser}
            essayTownStudentAccess={essayTownStudentAccess}
            onBack={() => {
              const targetBack = ['TEACHER_DASHBOARD', 'HOME'].includes(previousView)
                ? previousView
                : (currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME');
              setView(targetBack);
            }}
            onOpenEssayTown={() => {
              setPreviousView('IELTS_WORLD_HUB');
              setView('ESSAY_TOWN');
            }}
          />
        </Suspense>
      )}

      {view === 'ESSAY_TOWN' && currentUser && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Loading EssayTown...</div>}>
          <EssayTown
            currentUser={currentUser}
            onBack={() => {
              const targetBack = ['IELTS_WORLD_HUB', 'TEACHER_DASHBOARD', 'HOME'].includes(previousView)
                ? previousView
                : (currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME');
              setView(targetBack);
            }}
            onStudentAccessChanged={handleEssayTownStudentAccessChanged}
            showToast={showToast}
          />
        </Suspense>
      )}

      {view === 'CASE_CLOSED' && currentUser && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Case Closed: Detective 9.0...</div>}>
          <CaseClosedPreview
            currentUser={currentUser}
            onBack={() => {
              const targetBack = ['TEACHER_DASHBOARD', 'HOME'].includes(previousView)
                ? previousView
                : (currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME');
              setView(targetBack);
            }}
          />
        </Suspense>
      )}

      {view === 'EXAM_MODE' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Phòng Thi IELTS...</div>}>
        <ExamMode
          addHighlight={addHighlight}
          addNote={addNote}
          advanceToNextExamSection={advanceToNextExamSection}
          audioProgress={audioProgress}
          beginPermissionGrace={beginExamPermissionGrace}
          currentUser={currentUser}
          darkMode={darkMode}
          endPermissionGrace={endExamPermissionGrace}
          enterExamFullscreen={enterExamFullscreen}
          examState={examState}
          fullscreenExitCount={fullscreenExitCount}
          fullscreenRequiredLock={fullscreenRequiredLock}
          proctorWarningModal={proctorWarningModal}
          onDismissProctorWarning={() => setProctorWarningModal(null)}
          handleFinalExamSubmit={handleFinalExamSubmit}
          handlePassageTextSelect={handlePassageTextSelect}
          handlePlayListeningAudio={handlePlayListeningAudio}
          isPlayingAudio={isPlayingAudio}
          isWindowBlurred={isWindowBlurred}
          onCopyInternalText={handleCopyInternalExamText}
          onSaveSrsWord={async (card) => {
            if (!currentUser?.username || !card?.word) return;
            const snap = await dispatchSyncAction('UPSERT_SRS_CARD', { card });
            if (snap) {
              showToast(`Đã lưu "${card.word}" vào Thẻ Ghi Nhớ SRS (Ôn hôm nay)!`, 'success');
            }
          }}
          onDismissSelectionToolbar={dismissSelectionToolbar}
          onExitExam={handleExitExamMode}
          onExitMissingTest={() => {
            setSelectedTestId(null);
            setView(currentUser?.role === 'teacher' ? 'TEACHER_DASHBOARD' : 'HOME');
          }}
          playingAudioKey={playingAudioKey}
          removeHighlight={removeHighlight}
          selectedPassageText={selectedPassageText}
          selectionCoords={selectionCoords}
          selectedTestId={selectedTestId}
          setDarkMode={setDarkMode}
          setExamState={setExamState}
          setShowSubmitConfirmModal={setShowSubmitConfirmModal}
          setZoomedReadingImg={setZoomedReadingImg}
          showSubmitConfirmModal={showSubmitConfirmModal}
          showToast={showToast}
          speakingBlobsRef={speakingBlobsRef}
          stopExamAudio={stopExamAudio}
          tests={tests}
          writingForensicRef={writingForensicRef}
        />
        </Suspense>
      )}

      {view === 'RESULT_VIEW' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Kết Quả Bài Thi...</div>}>
        <ResultView
          aiApiKey={aiApiKey}
          aiConfigured={Boolean(aiApiKey?.trim() || aiConfigured)}
          aiGradingStep={aiGradingStep}
          attempts={attempts}
          currentUser={currentUser}
          handleGradeSpeakingWithAI={att => handleGradeSpeakingWithAI(att, false)}
          handleGradeWritingWithAI={handleGradeWritingWithAI}
          isGradingAI={isGradingAI}
          onApproveAttempt={handleApproveAndPublishAttempt}
          onRevokeApproval={handleRevokeApprovalAttempt}
          onRetryTest={startExam}
          onSaveSrsWord={async (card) => {
            if (!currentUser?.username || !card?.word) return false;
            const liveCards = usersDb?.[currentUser.username]?.srsVocabCards || currentUser?.srsVocabCards || [];
            if (isWordAlreadyInSrs(liveCards, card.word)) {
              showToast(`Từ "${card.word}" đã có sẵn trong Thẻ Ghi Nhớ SRS.`, 'success');
              return true;
            }
            const snap = await dispatchSyncAction('UPSERT_SRS_CARD', { card });
            if (snap) {
              showToast(`Đã lưu "${card.word}" vào Thẻ Ghi Nhớ SRS (Ôn hôm nay)!`, 'success');
              return true;
            }
            return false;
          }}
          openTeacherGradingModal={openTeacherGradingModal}
          previousView={previousView}
          resultReviewTab={resultReviewTab}
          selectedAttemptId={selectedAttemptId}
          setApiTestState={setApiTestState}
          setResultReviewTab={setResultReviewTab}
          setShowApiKeyModal={setShowApiKeyModal}
          setView={setView}
          showToast={showToast}
          tests={tests}
          toggleTestAllowViewAnswers={toggleTestAllowViewAnswers}
          userSrsCards={usersDb?.[currentUser?.username]?.srsVocabCards || currentUser?.srsVocabCards || []}
          usersDb={usersDb}
        />
        </Suspense>
      )}

      {view === 'TEACHER_DASHBOARD' && currentUser?.role === 'teacher' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Bảng Quản Trị Giáo Viên...</div>}>
        <TeacherDashboard
          adminAuditLogs={adminAuditLogs}
          attempts={attempts}
          classesDb={classesDb}
          copiedRoomPin={copiedRoomPin}
          currentRoomPin={currentRoomPin}
          currentUser={currentUser}
          deletedTests={deletedTests}
          dispatchSyncAction={dispatchSyncAction}
          vouchers={vouchers}
          expandedTeacherTestId={expandedTeacherTestId}
          gradingFilters={gradingFilters}
          handleBulkDeleteAccounts={handleBulkDeleteAccounts}
          handleBatchTeacherGrade={handleBatchTeacherGrade}
          handleCopyInviteLink={handleCopyInviteLink}
          handleCreateNotification={handleCreateNotification}
          handleDeleteAccount={handleDeleteAccount}
          handleDeleteAttempt={handleDeleteAttempt}
          handleDeleteNotification={handleDeleteNotification}
          handleDeleteRoom={handleDeleteRoom}
          handleDeleteTest={handleDeleteTest}
          handleDuplicateTest={handleDuplicateTest}
          handleHostAddStudentsToRoom={handleHostAddStudentsToRoom}
          handleHostInviteStudentsToRoom={handleHostInviteStudentsToRoom}
          handleKickLobbyPlayer={handleKickLobbyPlayer}
          handlePurgeOrphanAttempts={handlePurgeOrphanAttempts}
          handleTeacherOpenLobby={handleTeacherOpenLobby}
          handleTeacherResetLobby={handleTeacherResetLobby}
          initGameCampaign={initGameCampaign}
          notifications={visibleSentNotifications}
          onAssignFolderClasses={handleAssignFolderClasses}
          onAssignTestClasses={handleAssignTestClasses}
          onCreateSkillForClass={(classId, skill = 'speaking') => openSingleSkillBuilder(skill, null, [classId])}
          onCreateTestForClass={classId => openExamBuilder(null, 'general', [classId])}
          onDeleteClass={handleDeleteClass}
          onNotifyMissingDaily={handleNotifyMissingDaily}
          onOpenAdminTitleManager={targetUsername => setAdminTitleModalState({ isOpen: true, targetUsername: targetUsername || null })}
          onUpdateClassMembers={handleUpdateClassMembers}
          onUpsertClass={handleUpsertClass}
          openExamBuilder={openExamBuilder}
          openMemberProfile={openMemberProfile}
          openSingleSkillBuilder={openSingleSkillBuilder}
          openTeacherGradingModal={openTeacherGradingModal}
          roomsDb={roomsDb}
          serverClockOffsetMs={serverClockOffsetMs}
          customTitles={customTitles}
          dailyRankTitles={dailyRankTitles}
          gamePracticeLeaderboard={gamePracticeLeaderboard}
          setAddStudentMode={setAddStudentMode}
          setCopiedRoomPin={setCopiedRoomPin}
          setCurrentRoomPin={setCurrentRoomPin}
          setCustomVocabInput={setCustomVocabInput}
          setEditingStudentAccount={setEditingStudentAccount}
          setEditingTargetUser={setEditingTargetUser}
          setExpandedTeacherTestId={setExpandedTeacherTestId}
          setGradingFilters={setGradingFilters}
          setPreviousView={setPreviousView}
          setSelectedAttemptId={setSelectedAttemptId}
          setShowAddStudentModal={setShowAddStudentModal}
          setShowCreateRoomModal={setShowCreateRoomModal}
          setShowVocabModal={setShowVocabModal}
          setStudentPasswordDraft={setStudentPasswordDraft}
          mailConfigured={mailConfigured}
          aiConfigured={Boolean(aiApiKey?.trim() || aiConfigured)}
          onOpenApiKeyModal={() => {
            setApiTestState({ testing: false, ok: null, message: '', model: '' });
            setShowApiKeyModal(true);
          }}
          essayTownStudentAccess={essayTownStudentAccess}
          onOpenEssayTown={() => {
            setPreviousView('TEACHER_DASHBOARD');
            setView('ESSAY_TOWN');
          }}
          onOpenMailConfig={() => setShowMailConfigModal(true)}
          onOpenPaymentConfig={currentUser?.isSuperAdmin ? () => setShowPaymentConfigModal(true) : undefined}
          onOpenVipCheckout={!(currentUser?.isSuperAdmin || currentUser?.username === 'tuanpro123s') ? (renew = false) => openGlobalCheckoutModal({ itemType: 'aieo_vip', renew }) : undefined}
          onPreviewMaintenance={currentUser?.isSuperAdmin ? (demoMode = 'server_error') => setMaintenancePreviewMode(demoMode) : undefined}
          onToggleUserCoverUnlock={currentUser?.isSuperAdmin ? handleToggleUserCoverUnlock : undefined}
          onToggleUserSubscription={currentUser?.isSuperAdmin ? handleToggleUserSubscription : undefined}
          paymentConfig={paymentConfig}
          setStudentSearchQuery={setStudentSearchQuery}
          setTeacherHubTab={setTeacherHubTab}
          setView={setView}
          showToast={showToast}
          startExam={startExam}
          studentSearchQuery={studentSearchQuery}
          teacherHubTab={teacherHubTab}
          tests={tests}
          toggleTestAllowViewAnswers={toggleTestAllowViewAnswers}
          toggleTestAntiCheat={toggleTestAntiCheat}
          toggleTestExamMode={toggleTestExamMode}
          toggleTestVisibility={toggleTestVisibility}
          updateTestQuickDuration={updateTestQuickDuration}
          updateTestQuickTitle={updateTestQuickTitle}
          usersDb={usersDb}
        />
        </Suspense>
      )}

      {view === 'EXAM_BUILDER' && currentUser?.role === 'teacher' && (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Trình Soạn Đề Thi...</div>}>
        <ExamBuilder
          addQuestionToSkill={addQuestionToSkill}
          aiApiKey={aiApiKey}
          aiConfigured={Boolean(aiApiKey?.trim() || aiConfigured)}
          builderListeningIdx={builderListeningIdx}
          builderReadingIdx={builderReadingIdx}
          builderTab={builderTab}
          classesDb={classesDb}
          currentUser={currentUser}
          defaultExamPriceVnd={normalizePaymentConfig(paymentConfig || {}).defaultExamPriceVnd ?? DEFAULT_EXAM_PRICE_VND}
          editingTest={editingTest}
          handleAudioFileUpload={handleAudioFileUpload}
          handleListeningImageUpload={handleListeningImageUpload}
          handleReadingImageUpload={handleReadingImageUpload}
          handleSaveTestBuilder={handleSaveTestBuilder}
          handleWritingTask1ImageUpload={handleWritingTask1ImageUpload}
          previousView={previousView}
          removeQuestionFromSkill={removeQuestionFromSkill}
          setApiTestState={setApiTestState}
          setBuilderListeningIdx={setBuilderListeningIdx}
          setBuilderReadingIdx={setBuilderReadingIdx}
          setBuilderTab={setBuilderTab}
          setEditingTest={setEditingTest}
          setShowApiKeyModal={setShowApiKeyModal}
          setTestForm={setTestForm}
          setView={setView}
          setZoomedReadingImg={setZoomedReadingImg}
          showToast={showToast}
          testForm={testForm}
          updateListeningTrackField={updateListeningTrackField}
          updateOptionInSkill={updateOptionInSkill}
          updateQuestionInSkill={updateQuestionInSkill}
          updateReadingPassageField={updateReadingPassageField}
        />
        </Suspense>
      )}

      <GlobalModals
        addStudentMode={addStudentMode}
        aiApiKey={aiApiKey}
        aiConfigSummary={aiConfigSummary}
        aiConfigured={Boolean(aiConfigSummary?.configured || aiConfigured)}
        aiGradingStep={aiGradingStep}
        apiTestState={apiTestState}
        bulkStudentsText={bulkStudentsText}
        currentRoomPin={joinedRoomPin || currentRoomPin}
        currentUser={currentUser}
        customVocabInput={customVocabInput}
        customVocabTopics={customVocabTopics}
        hiddenPresetVocabKeys={hiddenPresetVocabKeys}
        handleHidePresetVocabKey={handleHidePresetVocabKey}
        handleHideAllPresetVocabKeys={handleHideAllPresetVocabKeys}
        handleRestorePresetVocabKeys={handleRestorePresetVocabKeys}
        dispatchSyncAction={dispatchSyncAction}
        editingStudentAccount={editingStudentAccount}
        editingTargetUser={editingTargetUser}
        globalToast={globalToast}
        gradingAttempt={gradingAttempt}
        gradingScores={gradingScores}
        handleChangeCrewColor={handleChangeCrewColor}
        handleCreateRoom={handleCreateRoom}
        handleDeleteCustomVocabTopic={handleDeleteCustomVocabTopic}
        handleResetStudentPassword={handleResetStudentPassword}
        handleSaveCustomVocabTopic={handleSaveCustomVocabTopic}
        handleSaveNewStudents={handleSaveNewStudents}
        handleTeacherAIGrade={handleTeacherAIGrade}
        handleTeacherAIGradeSpeaking={att => handleGradeSpeakingWithAI(att, true)}
        handleTestGeminiKey={handleTestGeminiKey}
        handleUpdateUserAvatar={handleUpdateUserAvatar}
        handleUpdateUserProfileFields={handleUpdateUserProfileFields}
        isGradingAI={isGradingAI}
        myAccessoryId={myAccessoryId}
        myAnimalId={myAnimalId}
        myCrewColor={myCrewColor}
        newRoomForm={newRoomForm}
        newStudentForm={newStudentForm}
        onOpenVipCheckout={() => {
          setShowAvatarModal(false);
          setGlobalCheckoutState({
            itemType: 'aieo_vip',
            itemId: '',
            itemLabel: 'Gói IELTS VIP Full Quyền (1 Tháng)',
            itemPrice: normalizePaymentConfig(paymentConfig || {}).aieoVipPrice ?? AIEO_VIP_PRICE_VND
          });
        }}
        paymentConfig={paymentConfig}
        recalculateObjectiveScores={recalculateObjectiveScores}
        saveTeacherGrading={saveTeacherGrading}
        saveTeacherScoreOverride={saveTeacherScoreOverride}
        setAddStudentMode={setAddStudentMode}
        setAiApiKey={setAiApiKey}
        setApiTestState={setApiTestState}
        setBulkStudentsText={setBulkStudentsText}
        setCustomVocabInput={setCustomVocabInput}
        setEditingStudentAccount={setEditingStudentAccount}
        setEditingTargetUser={setEditingTargetUser}
        setGradingAttempt={setGradingAttempt}
        setGradingScores={setGradingScores}
        setNewRoomForm={setNewRoomForm}
        setNewStudentForm={setNewStudentForm}
        setRoomsDb={setRoomsDb}
        setShowAddStudentModal={setShowAddStudentModal}
        setShowApiKeyModal={setShowApiKeyModal}
        setShowAvatarModal={setShowAvatarModal}
        setShowCreateRoomModal={setShowCreateRoomModal}
        setShowVocabModal={setShowVocabModal}
        setStudentPasswordDraft={setStudentPasswordDraft}
        setZoomedReadingImg={setZoomedReadingImg}
        showAddStudentModal={showAddStudentModal}
        showApiKeyModal={showApiKeyModal}
        showAvatarModal={showAvatarModal}
        showCreateRoomModal={showCreateRoomModal}
        showToast={showToast}
        showVocabModal={showVocabModal}
        studentPasswordDraft={studentPasswordDraft}
        zoomedReadingImg={zoomedReadingImg}
      />

      {Boolean(accountSecurityTab) && (
        <Suspense fallback={null}>
        <AccountSecurityModal
          key={`${accountSecurityTab}-${currentUser?.username || 'anon'}`}
          isOpen={true}
          initialTab={accountSecurityTab || 'password'}
          currentUser={currentUser}
          mailConfigured={mailConfigured}
          onClose={() => setAccountSecurityTab(null)}
          onOpenMailConfig={() => setShowMailConfigModal(true)}
          onUserUpdated={handleSyncAuthenticatedUser}
          onPasswordChanged={handleSyncRememberedPassword}
          showToast={showToast}
        />
        </Suspense>
      )}

      {showMailConfigModal && currentUser?.role === 'teacher' && (
        <Suspense fallback={null}>
        <MailConfigModal
          isOpen={true}
          onClose={() => setShowMailConfigModal(false)}
          onConfiguredChange={setMailConfigured}
          showToast={showToast}
        />
        </Suspense>
      )}

      {showPaymentConfigModal && currentUser?.isSuperAdmin && (
        <Suspense fallback={null}>
        <PaymentConfigModal
          isOpen={true}
          paymentConfig={paymentConfig}
          onClose={() => setShowPaymentConfigModal(false)}
          onSaved={cfg => cfg && setPaymentConfig(cfg)}
          showToast={showToast}
        />
        </Suspense>
      )}

      {adminTitleModalState.isOpen && currentUser?.isSuperAdmin && (
        <Suspense fallback={null}>
        <AdminTitleManagerModal
          key={adminTitleModalState.targetUsername || 'all-users'}
          attempts={attempts}
          customTitles={customTitles}
          dailyRankTitles={dailyRankTitles}
          gamePracticeLeaderboard={gamePracticeLeaderboard}
          initialTargetUsername={adminTitleModalState.targetUsername}
          isOpen={true}
          onClose={() => setAdminTitleModalState({ isOpen: false, targetUsername: null })}
          onDeleteCustomTitle={handleDeleteCustomTitle}
          onGrantUserTitles={handleGrantUserTitles}
          onUpsertCustomTitle={handleUpsertCustomTitle}
          roomsDb={roomsDb}
          showToast={showToast}
          usersDb={usersDb}
        />
        </Suspense>
      )}

      {activeCelebratingTitles.length > 0 && !showRealExamPricingModal && !globalCheckoutState && (
        <TitleUnlockedCelebrationModal
          key={activeCelebratingTitles.map(t => t.id).join(',')}
          titles={activeCelebratingTitles}
          onEquipTitle={item => handleAcknowledgeTitles({ equipTitle: item })}
          onOpenProfile={() => handleAcknowledgeTitles({ openProfile: true })}
          onDismiss={() => handleAcknowledgeTitles()}
        />
      )}

      {Boolean(examPasswordModal && currentUser) && (
        <div
          className="apple-backdrop-enter fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !examPasswordModal.verifying && setExamPasswordModal(null)}
        >
          <div
            className="apple-modal-sheet w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/40 shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/30">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Nhập Mật Khẩu Phòng Thi Thực Chiến
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {examPasswordModal.testTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={examPasswordModal.verifying}
                onClick={() => setExamPasswordModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                aria-label="Đóng hộp thoại mật khẩu phòng thi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleVerifyExamPasswordSubmit} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-700/50 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {examPasswordModal.submitAfterUnlock || examPasswordModal.pendingAttempt
                    ? 'Bài làm của bạn đã được giữ nguyên đầy đủ. Nhập lại mật khẩu phòng thi để hệ thống hoàn tất nộp bài ngay.'
                    : <>Nhập mật khẩu giáo viên đã gửi cho lớp để mở phòng thi. Khi làm tuần tự từng kỹ năng, bạn <strong>không thể quay lại kỹ năng cũ</strong> sau khi đã chuyển phần.</>}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mật khẩu phòng thi
                </label>
                <input
                  type="text"
                  autoFocus
                  value={examPasswordModal.password}
                  onChange={e =>
                    setExamPasswordModal(prev => (prev ? { ...prev, password: e.target.value, error: '' } : null))
                  }
                  placeholder="VD: THI2026"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-extrabold tracking-wider text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
                {examPasswordModal.error && (
                  <p className="text-xs font-bold text-rose-600 dark:text-rose-400 mt-1.5">
                    {examPasswordModal.error}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={examPasswordModal.verifying}
                  onClick={() => setExamPasswordModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={examPasswordModal.verifying}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-md transition"
                >
                  {examPasswordModal.verifying
                    ? 'Đang kiểm tra...'
                    : examPasswordModal.submitAfterUnlock || examPasswordModal.pendingAttempt
                    ? 'Xác nhận & Nộp Bài'
                    : 'Vào Phòng Thi Thật'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {(() => {
        const canShowVipPromoSurface = Boolean(
          currentUser &&
          !(currentUser.isSuperAdmin || currentUser.username === 'tuanpro123s') &&
          !currentUser.isGuest &&
          !hasActiveAieoVip(currentUser) &&
          !globalCheckoutState &&
          ['HOME', 'SKILL_HUB', 'STUDENT_PROFILE', 'RESULT_VIEW', 'GAME_ARENA', 'TEACHER_DASHBOARD'].includes(view) &&
          !(view === 'GAME_ARENA' && ['PLAYING', 'COUNTDOWN', 'TRANSITION'].includes(gameSubState))
        );
        if (!canShowVipPromoSurface) return null;
        return (
          <VipPromoPopupModal
            isOpen={Boolean(showVipPromoModal)}
            showFloatingTrigger={true}
            hasNavbar={view !== 'GAME_ARENA'}
            currentUser={currentUser}
            paymentConfig={paymentConfig}
            onOpen={() => setShowVipPromoModal(true)}
            onClose={() => setShowVipPromoModal(false)}
            onOpenVipCheckout={() => openGlobalCheckoutModal({ itemType: 'aieo_vip' })}
          />
        );
      })()}

      {Boolean(showRealExamPricingModal && currentUser && currentUser.role !== 'teacher') && (
        <Suspense fallback={null}>
        <RealExamPricingModal
          isOpen={true}
          currentUser={currentUser}
          paymentConfig={paymentConfig}
          onClose={() => setShowRealExamPricingModal(false)}
          onSelectCombo={opts => openGlobalCheckoutModal(opts)}
          onGoToRealExams={() => {
            setFocusedTestId(null);
            setView('HOME');
          }}
        />
        </Suspense>
      )}

      {Boolean(globalCheckoutState && currentUser) && (
        <Suspense fallback={null}>
        <CoverCheckoutModal
          key={`${globalCheckoutState.itemType || 'aieo_vip'}:${globalCheckoutState.itemId || ''}:${globalCheckoutState.renew ? 1 : 0}`}
          isOpen={true}
          itemType={globalCheckoutState.itemType || 'aieo_vip'}
          itemId={globalCheckoutState.itemId || ''}
          itemLabel={globalCheckoutState.itemLabel || ''}
          itemPrice={globalCheckoutState.itemPrice}
          renew={Boolean(globalCheckoutState.renew)}
          currentUser={currentUser}
          paymentConfig={paymentConfig}
          onClose={() => setGlobalCheckoutState(null)}
          onNavigateAfterPurchase={handleNavigateAfterPurchase}
          onRequestUnlock={handleRequestCoverUnlock}
          onPullSync={() => pullServerSyncState(true, 'live')}
          showToast={showToast}
        />
        </Suspense>
      )}

      {(Boolean(maintenancePreviewMode) || (serverOutageActive && !serverOutageDismissed)) && (
        <ServerMaintenanceOverlay
          mode={maintenancePreviewMode || serverOutageMeta.mode}
          statusCode={
            maintenancePreviewMode
              ? maintenancePreviewMode === 'server_error'
                ? 500
                : 503
              : serverOutageMeta.statusCode
          }
          isOffline={!maintenancePreviewMode && serverOutageMeta.mode === 'disconnected'}
          isCrash={maintenancePreviewMode === 'crash'}
          allowDemoSwitch={Boolean(maintenancePreviewMode)}
          checking={serverOutageChecking}
          canDismiss={Boolean(maintenancePreviewMode) || view === 'EXAM_MODE'}
          dismissLabel={maintenancePreviewMode ? 'Đóng xem trước' : 'Tạm ẩn (giữ bài đang làm)'}
          onRetry={() => verifyServerHealthNow(true)}
          onDismiss={() => {
            if (maintenancePreviewMode) {
              setMaintenancePreviewMode('');
              try {
                const u = new URL(window.location.href);
                u.searchParams.delete('maintenance');
                window.history.replaceState({}, '', u.pathname + u.search + u.hash);
              } catch {}
            } else {
              setServerOutageDismissed(true);
            }
          }}
        />
      )}
      {Boolean(
        pendingRoomInvitePopup &&
          currentUser &&
          currentUser.role !== 'teacher' &&
          view !== 'EXAM_MODE' &&
          view !== 'SPEAKING_MODE'
      ) && (
        <div
          data-testid="room-invite-floating-popup"
          className="fixed bottom-4 right-4 z-[95] w-[calc(100vw-2rem)] max-w-sm rounded-xl bg-white dark:bg-[#18181B] border border-[#0369A1] dark:border-[#38BDF8] shadow-xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 flex items-center justify-center text-[#0369A1] dark:text-[#38BDF8] shrink-0">
                <Rocket className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug">
                  {pendingRoomInvitePopup.directAdded
                    ? `Đã được thêm vào phòng #${pendingRoomInvitePopup.pin}`
                    : `Lời mời vào phòng #${pendingRoomInvitePopup.pin}`}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 truncate">
                  {pendingRoomInvitePopup.hostName} · {pendingRoomInvitePopup.roomName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingRoomInvitePopup(null)}
              aria-label="Đóng lời mời"
              className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingRoomInvitePopup(null)}
              className="px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]"
            >
              Để sau
            </button>
            <button
              type="button"
              data-testid="room-invite-join-now-btn"
              onClick={() =>
                handleJoinRoomViaInvite(
                  pendingRoomInvitePopup.pin,
                  pendingRoomInvitePopup.inviteToken || '',
                  { notificationId: pendingRoomInvitePopup.notificationId || '' }
                )
              }
              className="px-3.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold transition-colors"
            >
              Vào phòng ngay
            </button>
          </div>
        </div>
      )}

      <AppUpdateBanner
        pendingBuildId={pendingBuildUpdate}
        isProtected={isProtectedWorkState({
          view,
          gameSubState,
          hasOpenGradingModal: Boolean(gradingAttempt)
        })}
      />
      <BackToTopButton view={view} />
    </div>
  );
}
