// Built-in Realtime Sync Relay Middleware for Vite Dev & Production Node Server
// Enables cross-browser & cross-device sync (Lobby, Chat, Đua Top Scores, Exams, Avatars).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import QRCode from 'qrcode';
import {
  buildR2PublicUrl,
  createR2PresignedUrl,
  downloadBufferFromR2,
  getR2ConfigSummary,
  isR2Configured,
  isR2S3Configured,
  r2ObjectExists,
  uploadBufferToR2
} from './r2Storage.js';
import {
  decryptBackupPayload,
  getBackupConfigStatus,
  listR2Backups,
  runEncryptedBackupToR2
} from './backupService.js';
import { telegramNotifier } from './telegramNotifier.js';
import { createTelegramBotHandler } from './telegramBotHandler.js';
import {
  assessPronunciationWithAzure,
  isAzureSpeechConfigured
} from './azurePronunciationService.js';
import { createSystemTelemetry } from './systemTelemetry.js';
import {
  buildFinanceSummary,
  ensureFinanceStateOnStore,
  generateFinanceExcelBuffer,
  getDriveSyncStatus,
  normalizeFinanceExpense,
  pushFinanceExcelToDrive
} from './financeService.js';
import {
  parseBankAlertPayload,
  SUPPORTED_BRIDGE_BANKS
} from './bankAlertParser.js';
import {
  handleEssayTownRequest,
  normalizeEssayTownConfig
} from './essayTownService.js';
import {
  normalizeEnglishTtsLang,
  sanitizeEnglishTtsText,
  splitTextForTtsChunks
} from './src/utils/englishTts.js';
import {
  buildSpeakingExaminerPrompt,
  cleanAudioMimeType,
  inferAudioExtension,
  normalizeSpeakingEvaluation,
  roundSpeakingBand,
  roundSpeakingCriterionBand,
  simulateAISpeakingGrading
} from './src/utils/speakingAiEngine.js';
import { mergeAiErrorsForAttempt } from './src/utils/teacherGradingSnippets.js';
import {
  AI_MEDIA_LIMITS,
  AI_TASK_MAX_TOKENS,
  buildWritingGradingPrompt,
  normalizeWritingAnalysisPayload,
  resolveTaskMaxOutputTokens,
  simulateAIWritingGrading
} from './src/utils/geminiGrader.js';
import {
  calculateOverallIeltsBand,
  calculateWritingBand,
  getActiveTeamIds,
  getObjectiveAnswerMaxScore,
  getObjectiveAnswerScore,
  getQuestionCorrectAnswers,
  getWordCount,
  matchChoiceOption,
  pickBalancedTeamId
} from './src/utils/examHelpers.js';
import {
  dedupeCrossScopeGhostQuestions,
  reconcileScopedClozeAndQuestions,
  repairMatchingHeadingsOptionsForPassage
} from './src/utils/examUiHelpers.js';
import {
  computeAttemptQuestionTypeBreakdown
} from './src/utils/studentWeaknessAnalytics.js';
import {
  buildOtpEmailContent,
  formatMailTransportError,
  getEffectiveMailConfig,
  getPublicMailConfigSummary,
  isBlockedInternalSmtpHost,
  isValidAppsScriptUrl,
  isValidEmailAddress,
  maskEmailAddress,
  sendTransactionalEmail
} from './mailService.js';
import {
  PAID_SHOP_TITLES,
  SKILL_PASS_PRICE_VND,
  DEFAULT_EXAM_PRICE_VND,
  PERIODIC_MOCK_PRICE_VND,
  FRIEND_ROOM_TICKET_PRICE_VND,
  GACHA_WISH_1_PRICE_VND,
  GACHA_WISH_10_PRICE_VND,
  AIEO_VIP_PRICE_VND,
  MIN_DONATE_AMOUNT_VND,
  SUBSCRIPTION_DURATION_MS,
  canCreateFriendRoomNow,
  computeDailyLeaderboardTitleHolders,
  formatVndCurrency,
  getFriendRoomTicketCredits,
  getGachaWishPurchasedCredits,
  getPurchasedExamCount,
  getRealExamComboMeta,
  getRealExamCredits,
  getTestPurchasePriceVnd,
  getTitlePriceVnd,
  getVietnamDateKey,
  hasCustomCoverPermission,
  hasAnimatedAvatarPermission,
  hasGamePracticeAccess,
  hasSkillPracticeAccess,
  hasTestPurchaseAccess,
  hasUnlockedAvatarFrame,
  hasVipFriendRoomAccess,
  isAnimatedDataUrl,
  isPerAttemptPaidTest,
  isStaffOrAdminUser,
  isSyncMediaUrl,
  isWebpBufferAnimated,
  normalizePaymentConfig,
  normalizeVipNameColor,
  normalizeVipNeonCoverColor,
  resolveEffectiveAvatarFrameId,
  resolveEffectiveProfileCoverUrl,
  resolveEffectiveUserAvatarUrl,
  resolvePaymentGatewayMode,
  resolveVisibleTitleBadge,
  MAX_AUDIO_UPLOAD_BYTES,
  STATIC_IMAGE_MAX_DATA_URL_LENGTH,
  VIP_ANIMATED_AVATAR_MAX_DATA_URL_LENGTH
} from './src/constants/profileCustomization.js';
import {
  DEFAULT_TESTS,
  DEFAULT_ATTEMPTS,
  DEFAULT_ROOMS,
  DEFAULT_TEACHER_NOTES,
  VOCAB_PRESETS
} from './src/constants/seedData.js';
import {
  createDefaultSpeakingForecastBank,
  filterSpeakingForecastForViewer,
  normalizeSpeakingForecastBank
} from './src/constants/speakingForecast.js';
import {
  KNIGHT_CHARACTER_SKINS,
  KNIGHT_GACHA_GOLD_SINGLE,
  getVietnamMondayWeekState,
  isAdminOnlyKnightSkin,
  isAdminUnlockAllHeroesUser,
  normalizeKnightGachaConfig,
  normalizeKnightRpgProfile,
  pickNextWeeklyLimitedHero
} from './src/constants/knightRpgData.js';
import {
  normalizeSrsCardsList,
  reviewSrsCardSm2,
  upsertSrsCardIntoList
} from './src/utils/srsEngine.js';
import {
  ADMIN_AUDIT_LOG_LIMIT,
  TEST_TRASH_RETENTION_MS,
  normalizeVoucherCode,
  normalizeVoucherRecord,
  pruneExpiredDeletedTests,
  validateVoucherForUser
} from './src/utils/adminOpsHelpers.js';
import {
  KNIGHT_PVP_BAN_PHASE_SEC,
  KNIGHT_PVP_FREEZE_MS,
  KNIGHT_PVP_LIVES_PER_ROUND,
  KNIGHT_PVP_MIN_REPUTATION_TO_PLAY,
  KNIGHT_PVP_QUESTION_TIMEOUT_MS,
  KNIGHT_PVP_READY_CHECK_SEC,
  KNIGHT_PVP_ROULETTE_SPIN_MS,
  KNIGHT_PVP_TOPIC_REVEAL_SEC,
  KNIGHT_PVP_TOTAL_ROUNDS,
  applyCampaignReputationRecovery,
  applyKnightPvpBanChoice,
  applyPvpForfeitReputationPenalty,
  buildKnightPvpTopicCatalog,
  createKnightPvpTopicDraft,
  getKnightPvpRankTier,
  getVietnamQuarterSeasonState,
  hasKnightPvpClinchedWin,
  normalizeKnightPvpProfile,
  pickDemonRouletteSector,
  pickScaledNpcForRp,
  resolveKnightPvpTopicDraftStep
} from './src/constants/knightPvpData.js';
import { resolveBattleTitleBadgePayload } from './src/utils/knightBattleTitleHelper.js';

const VALID_PAYMENT_ITEM_TYPES = new Set([
  'cover',
  'title',
  'test',
  'skill_pass',
  'aieo_vip',
  'room_ticket',
  'gacha_wish_1',
  'gacha_wish_10',
  'donate',
  'exam_combo_3',
  'exam_combo_5',
  'exam_combo_8',
  'exam_combo_10',
  'real_exam_combo_3',
  'real_exam_combo_5',
  'real_exam_combo_8',
  'real_exam_combo_10'
]);

function parseStrictVndInt(rawVal) {
  if (typeof rawVal === 'boolean' || rawVal === null || rawVal === undefined || rawVal === '') return NaN;
  const num = typeof rawVal === 'number' ? rawVal : Number(String(rawVal).trim());
  if (!Number.isFinite(num) || num <= 0 || !Number.isInteger(num)) return NaN;
  return num;
}

function captureUserBalanceSnapshot(user) {
  if (!user || typeof user !== 'object') {
    return {
      realExamCredits: 0,
      roomCreateCredits: 0,
      gachaWishCredits: 0,
      totalPurchasedExams: 0,
      aieoVipActive: false,
      skillPassActive: false,
      customCoverActive: false
    };
  }
  const now = Date.now();
  return {
    realExamCredits: getRealExamCredits(user),
    roomCreateCredits: getFriendRoomTicketCredits(user),
    gachaWishCredits: getGachaWishPurchasedCredits(user),
    totalPurchasedExams: getPurchasedExamCount(user),
    aieoVipActive: Number(user.aieoVipExpiresAt) > now,
    skillPassActive: Number(user.skillPracticeExpiresAt) > now,
    customCoverActive: hasCustomCoverPermission(user)
  };
}

function sanitizeClientKnightRpgUpdate(
  prevRpgRaw,
  incomingRpgRaw,
  userRecord,
  { isSuperAdmin = false, isTeacher = false, allowMatchLoot = false, allowGoldGain = false } = {}
) {
  const nowMs = Date.now();
  const unlockAll = Boolean(isSuperAdmin || isAdminUnlockAllHeroesUser(userRecord?.username, userRecord));
  const prev = normalizeKnightRpgProfile(prevRpgRaw || {}, nowMs, { unlockAllHeroes: unlockAll });
  const next = normalizeKnightRpgProfile(
    { ...(prevRpgRaw || {}), ...(incomingRpgRaw || {}) },
    nowMs,
    { unlockAllHeroes: unlockAll }
  );
  if (unlockAll) {
    return next;
  }

  // Wishes are strictly server-authoritative: client cannot mint wishes beyond server gachaWishCredits
  const serverWishCredits = getGachaWishPurchasedCredits(userRecord);
  const prevClaimed = Math.max(0, Math.floor(Number(prev.claimedServerWishCredits) || 0));
  const unclaimedCredits = Math.max(0, serverWishCredits - prevClaimed);
  const maxAllowedWishes = Math.max(0, (Number(prev.wishes) || 0) + unclaimedCredits);
  next.wishes = Math.max(0, Math.min(next.wishes, maxAllowedWishes));
  next.claimedServerWishCredits = Math.min(
    Math.max(prevClaimed, next.claimedServerWishCredits),
    serverWishCredits
  );
  next.firstGameGiftClaimed = Boolean(
    prev.firstGameGiftClaimed || userRecord?.starterFirstGameGiftClaimed
  );

  // Non-SuperAdmin cannot unlock new Gacha heroes/weapons unless totalPulls increased
  const prevTotalPulls = Math.max(0, Number(prev.gachaState?.totalPulls) || 0);
  const nextTotalPulls = Math.max(prevTotalPulls, Number(next.gachaState?.totalPulls) || 0);
  const pullsDelta = Math.max(0, nextTotalPulls - prevTotalPulls);
  if (pullsDelta === 0 && prevRpgRaw && typeof prevRpgRaw === 'object') {
    next.unlockedSkins = prev.unlockedSkins;
    next.unlockedWeapons = prev.unlockedWeapons;
    next.weaponCounts = prev.weaponCounts;
    if (!prev.unlockedSkins.includes(next.equippedSkin)) {
      next.equippedSkin = prev.equippedSkin || 'knight_arthur';
    }
    if (next.equippedWeapon && !prev.unlockedWeapons.includes(next.equippedWeapon)) {
      next.equippedWeapon = prev.equippedWeapon || '';
    }
  }

  const maxGoldDelta = isTeacher
    ? 300_000
    : (allowMatchLoot ? 25_000 : allowGoldGain ? 2_500 : 0) + pullsDelta * 200_000;
  next.gold = Math.max(0, Math.min(next.gold, (Number(prev.gold) || 0) + maxGoldDelta));

  const maxKeyDelta = isTeacher ? 50 : (allowMatchLoot ? 15 : 0);
  next.keys = Math.max(0, Math.min(next.keys, (Number(prev.keys) || 0) + maxKeyDelta));
  next.keysCollected = Math.max(
    Number(prev.keysCollected) || 0,
    Math.min(next.keysCollected, (Number(prev.keysCollected) || 0) + maxKeyDelta)
  );

  const maxDemonDelta = allowMatchLoot ? 1 : 0;
  next.demonKingsSlain = Math.max(
    Number(prev.demonKingsSlain) || 0,
    Math.min(next.demonKingsSlain, (Number(prev.demonKingsSlain) || 0) + maxDemonDelta)
  );
  next.dragonsSlain = Math.max(
    Number(prev.dragonsSlain) || 0,
    Math.min(next.dragonsSlain, (Number(prev.dragonsSlain) || 0) + (allowMatchLoot ? 5 : 0))
  );
  next.monstersSlain = Math.max(
    Number(prev.monstersSlain) || 0,
    Math.min(next.monstersSlain, (Number(prev.monstersSlain) || 0) + (allowMatchLoot ? 200 : 0))
  );
  if (prev.bestScoreWeekKey && next.bestScoreWeekKey === prev.bestScoreWeekKey) {
    next.bestScore = Math.max(Number(prev.bestScore) || 0, Number(next.bestScore) || 0);
  }
  next.allTimeBestScore = Math.max(
    Number(prev.allTimeBestScore) || 0,
    Number(next.allTimeBestScore) || 0,
    Number(next.bestScore) || 0
  );

  return next;
}

function sanitizeTestPayloadForStore(rawTest = {}) {
  const cleanTitle = String(rawTest.title || '').trim().slice(0, 260) || 'Đề luyện IELTS';
  const rawPrice = Number(rawTest.priceVnd);
  const safePrice =
    rawTest.testMode === 'single_skill'
      ? 0
      : Number.isFinite(rawPrice)
      ? Math.max(0, Math.min(5_000_000, Math.round(rawPrice)))
      : undefined;
  const rawMaxAtt = Number(rawTest.maxAttempts);
  const safeMaxAttempts = Number.isFinite(rawMaxAtt)
    ? Math.max(0, Math.min(100, Math.round(rawMaxAtt)))
    : rawTest.maxAttempts;
  let safeDurations = rawTest.sectionDurations;
  if (rawTest.sectionDurations && typeof rawTest.sectionDurations === 'object') {
    safeDurations = { ...rawTest.sectionDurations };
    ['listening', 'reading', 'writing', 'speaking'].forEach(sk => {
      if (safeDurations[sk] !== undefined) {
        const d = Number(safeDurations[sk]);
        safeDurations[sk] = Number.isFinite(d) ? Math.max(1, Math.min(180, Math.round(d))) : 15;
      }
    });
  }
  const rawMaxViolations = Number(rawTest.maxViolations);
  const safeMaxViolations = Number.isFinite(rawMaxViolations) && rawMaxViolations >= 1
    ? Math.max(1, Math.min(50, Math.round(rawMaxViolations)))
    : undefined;
  const hasExplicitLiveMonitor = typeof rawTest.enableLiveMonitor === 'boolean';
  return {
    ...rawTest,
    title: cleanTitle,
    ...(safePrice !== undefined ? { priceVnd: safePrice } : {}),
    ...(safeMaxAttempts !== undefined ? { maxAttempts: safeMaxAttempts } : {}),
    ...(safeDurations ? { sectionDurations: safeDurations } : {}),
    ...(hasExplicitLiveMonitor ? { enableLiveMonitor: rawTest.enableLiveMonitor } : {}),
    ...(safeMaxViolations !== undefined ? { maxViolations: safeMaxViolations } : {})
  };
}

// ==========================================
// RAM-ONLY EXAM SESSIONS, ANTI-CHEAT & LIVE PROCTORING (MOCK TEST 300K)
// ==========================================
const EXAM_GRACE_PERIOD_MS = 4 * 60 * 1000; // 4-minute grace period (within 3-5m spec) for audio upload / reconnect
const MAX_SESSION_VIOLATIONS = 200;
const EXAM_VIOLATION_RATE_MAX_PER_MIN = 45;
const EXAM_DEVICE_LOCK_ERROR =
  'Tài khoản đang thi Mock Test trên thiết bị khác. Nếu máy gặp sự cố, vui lòng liên hệ giáo viên để reset phiên đổi máy.';

function ensureExamSessionMaps(store) {
  if (!(store._examSessions instanceof Map)) {
    store._examSessions = new Map();
  }
  if (!(store._activeExamSessionByUser instanceof Map)) {
    store._activeExamSessionByUser = new Map();
  }
  return {
    sessions: store._examSessions,
    activeByUser: store._activeExamSessionByUser
  };
}

function isUserSuspended(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.isSuperAdmin || user.username === SUPER_ADMIN_USERNAME) return false;
  return Boolean(user.suspended);
}

function getSuspendedUserErrorMessage(user) {
  const reason = String(user?.suspendedReason || '').trim();
  return reason
    ? `Tài khoản của bạn đang bị tạm khóa. Lý do: ${reason}. Vui lòng liên hệ Giáo viên / Quản trị viên.`
    : 'Tài khoản của bạn đang bị tạm khóa bởi Quản trị viên. Vui lòng liên hệ trung tâm để được hỗ trợ.';
}

function resolveTestLiveMonitorEnabled(test) {
  if (!test || typeof test !== 'object') return false;
  if (typeof test.enableLiveMonitor === 'boolean') return test.enableLiveMonitor;
  if (test.testMode === 'single_skill') return false;
  const price = Number(test.priceVnd) || 0;
  return test.examCategory === 'periodic_mock' || price >= 300000;
}

function resolveTestMaxViolations(test) {
  const raw = Number(test?.maxViolations);
  if (Number.isFinite(raw) && raw >= 1) {
    return Math.max(1, Math.min(50, Math.round(raw)));
  }
  return 3;
}

function computeTestTotalDurationSec(test) {
  if (!test || typeof test !== 'object') return 60 * 60;
  const defaults = { listening: 30, reading: 60, writing: 60, speaking: 14 };
  const rawDurations = test.sectionDurations && typeof test.sectionDurations === 'object' ? test.sectionDurations : {};
  const getSkillMin = (sk) => {
    const v = Number(rawDurations[sk]);
    return Number.isFinite(v) && v >= 1 ? Math.min(180, Math.round(v)) : (defaults[sk] || 30);
  };
  if (test.testMode === 'single_skill' && test.focusSkill) {
    return getSkillMin(test.focusSkill) * 60;
  }
  const order = Array.isArray(test.sectionOrder) && test.sectionOrder.length > 0
    ? test.sectionOrder
    : ['listening', 'reading', 'writing', 'speaking'];
  const validSkills = ['listening', 'reading', 'writing', 'speaking'];
  const uniqueOrder = Array.from(new Set(order.filter(sk => validSkills.includes(sk))));
  const finalOrder = uniqueOrder.length > 0 ? uniqueOrder : validSkills;
  return finalOrder.reduce((sum, sk) => sum + getSkillMin(sk) * 60, 0);
}

function sanitizeDraftSnapshotForRam(rawDraft) {
  if (!rawDraft || typeof rawDraft !== 'object') return null;
  const rawAnswers = rawDraft.answers && typeof rawDraft.answers === 'object' ? rawDraft.answers : {};
  const cleanAnswers = {};
  let entryCount = 0;
  for (const [k, v] of Object.entries(rawAnswers)) {
    if (entryCount >= 250) break;
    const key = String(k || '').slice(0, 80);
    if (!key) continue;
    if (typeof v === 'string') {
      cleanAnswers[key] = v.slice(0, 12000);
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      cleanAnswers[key] = v;
    } else if (Array.isArray(v)) {
      cleanAnswers[key] = v.slice(0, 20).map(item => String(item ?? '').slice(0, 200));
    }
    entryCount += 1;
  }
  const snap = {
    answers: cleanAnswers,
    skill: String(rawDraft.skill || 'listening').slice(0, 24),
    sectionIdx: Math.max(0, Math.min(10, Math.floor(Number(rawDraft.sectionIdx) || 0))),
    readingPassageIdx: Math.max(0, Math.min(20, Math.floor(Number(rawDraft.readingPassageIdx) || 0))),
    listeningTrackIdx: Math.max(0, Math.min(20, Math.floor(Number(rawDraft.listeningTrackIdx) || 0))),
    writingTaskIdx: Math.max(0, Math.min(4, Math.floor(Number(rawDraft.writingTaskIdx) || 0))),
    timeRemaining: Math.max(0, Math.floor(Number(rawDraft.timeRemaining) || 0)),
    accumulatedSeconds: Math.max(0, Math.floor(Number(rawDraft.accumulatedSeconds) || 0)),
    startedAtMs: Number(rawDraft.startedAtMs) || 0,
    startedAt: typeof rawDraft.startedAt === 'string' ? rawDraft.startedAt.slice(0, 60) : '',
    updatedAtMs: Date.now()
  };
  try {
    if (JSON.stringify(snap).length > 260_000) {
      return {
        ...snap,
        answers: Object.fromEntries(
          Object.entries(cleanAnswers).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 4000) : v])
        )
      };
    }
  } catch {
    return null;
  }
  return snap;
}

function expireSessionIfPastGrace(store, session, nowMs = Date.now()) {
  if (!session || session.endedAtMs) return false;
  const graceMs = Number(session.gracePeriodMs) || EXAM_GRACE_PERIOD_MS;
  if (nowMs > Number(session.serverDeadlineMs || 0) + graceMs) {
    session.endedAtMs = nowMs;
    session.endReason = 'expired';
    session.awaitingDeviceRebind = false;
    const { activeByUser } = ensureExamSessionMaps(store);
    const uKey = String(session.username || '').toLowerCase();
    if (activeByUser.get(uKey) === session.examSessionId) {
      activeByUser.delete(uKey);
    }
    if (session.enableLiveMonitor) {
      persistActiveExamSessionsSidecar(store);
    }
    return true;
  }
  return false;
}

function getActiveLiveMonitoredSession(store, username, nowMs = Date.now()) {
  if (!store || !username) return null;
  const { sessions, activeByUser } = ensureExamSessionMaps(store);
  const uKey = String(username).trim().toLowerCase();
  const activeId = activeByUser.get(uKey);
  if (activeId) {
    const sess = sessions.get(activeId);
    if (sess && !sess.endedAtMs) {
      if (expireSessionIfPastGrace(store, sess, nowMs)) return null;
      if (sess.enableLiveMonitor) return sess;
    } else if (!sess || sess.endedAtMs) {
      activeByUser.delete(uKey);
    }
  }
  for (const sess of sessions.values()) {
    if (!sess || sess.endedAtMs) continue;
    if (String(sess.username || '').toLowerCase() !== uKey) continue;
    if (expireSessionIfPastGrace(store, sess, nowMs)) continue;
    if (sess.enableLiveMonitor) {
      activeByUser.set(uKey, sess.examSessionId);
      return sess;
    }
  }
  return null;
}

function findSessionForAttemptMerge(store, username, testId = '', examSessionId = '') {
  if (!store || !username) return null;
  const { sessions, activeByUser } = ensureExamSessionMaps(store);
  const uKey = String(username).trim().toLowerCase();
  const cleanTestId = String(testId || '').trim();
  const cleanSessionId = String(examSessionId || '').trim();
  if (cleanSessionId) {
    const direct = sessions.get(cleanSessionId);
    if (
      direct &&
      String(direct.username || '').toLowerCase() === uKey &&
      (!cleanTestId || String(direct.testId || '') === cleanTestId) &&
      !direct.attemptId
    ) {
      return direct;
    }
  }
  const activeId = activeByUser.get(uKey);
  if (activeId) {
    const activeSess = sessions.get(activeId);
    if (
      activeSess &&
      !activeSess.attemptId &&
      (!cleanTestId || String(activeSess.testId || '') === cleanTestId)
    ) {
      return activeSess;
    }
  }
  let latestCandidate = null;
  for (const sess of sessions.values()) {
    if (!sess || sess.attemptId) continue;
    if (String(sess.username || '').toLowerCase() !== uKey) continue;
    if (cleanTestId && String(sess.testId || '') !== cleanTestId) continue;
    if (!latestCandidate || (sess.serverStartedAtMs || 0) > (latestCandidate.serverStartedAtMs || 0)) {
      latestCandidate = sess;
    }
  }
  return latestCandidate;
}

function pruneExpiredExamSessionsInRam(store, nowMs = Date.now()) {
  const { sessions, activeByUser } = ensureExamSessionMaps(store);
  let monitorChanged = false;
  const RETENTION_AFTER_END_MS = 6 * 60 * 60 * 1000;
  for (const [id, sess] of sessions.entries()) {
    if (!sess) {
      sessions.delete(id);
      continue;
    }
    if (!sess.endedAtMs && expireSessionIfPastGrace(store, sess, nowMs)) {
      if (sess.enableLiveMonitor) monitorChanged = true;
    }
    if (sess.endedAtMs && nowMs - sess.endedAtMs > RETENTION_AFTER_END_MS) {
      sessions.delete(id);
      const uKey = String(sess.username || '').toLowerCase();
      if (activeByUser.get(uKey) === id) activeByUser.delete(uKey);
    }
  }
  return monitorChanged;
}

function serializeExamSessionForStudent(session, nowMs = Date.now()) {
  if (!session) return null;
  const remainingServerSeconds = Math.max(0, Math.round((Number(session.serverDeadlineMs || 0) - nowMs) / 1000));
  return {
    examSessionId: session.examSessionId,
    testId: session.testId,
    testTitle: session.testTitle,
    enableLiveMonitor: Boolean(session.enableLiveMonitor),
    maxViolations: session.maxViolations || 3,
    serverStartedAtMs: session.serverStartedAtMs,
    serverDeadlineMs: session.serverDeadlineMs,
    extraSeconds: Number(session.extraSeconds) || 0,
    gracePeriodMs: Number(session.gracePeriodMs) || EXAM_GRACE_PERIOD_MS,
    remainingServerSeconds,
    tabSwitchCount: Number(session.tabSwitchCount) || 0,
    violationCount: Array.isArray(session.violations) ? session.violations.length : 0,
    violations: Array.isArray(session.violations) ? session.violations.slice(-50) : [],
    awaitingDeviceRebind: Boolean(session.awaitingDeviceRebind),
    draftSnapshot: session.draftSnapshot || null,
    serverNowMs: nowMs
  };
}

function mergeServerAndClientViolations(
  serverViolations = [],
  clientLogs = [],
  serverTabSwitchCount = 0,
  clientTabSwitchCount = 0
) {
  const merged = [];
  const seenKeys = new Set();
  const pushItem = (raw, source = 'server') => {
    if (!raw || typeof raw !== 'object') return;
    const event = String(raw.event || '').trim().slice(0, 260);
    if (!event) return;
    const timestamp = String(raw.timestamp || '').trim().slice(0, 24);
    const skill = String(raw.skill || '').trim().slice(0, 24);
    const category = String(raw.category || 'focus').trim().slice(0, 32);
    const severity = ['low', 'medium', 'high'].includes(raw.severity) ? raw.severity : 'medium';
    const dedupKey = `${timestamp}|${skill}|${event}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    merged.push({
      timestamp: timestamp || new Date().toTimeString().split(' ')[0],
      skill,
      event,
      category,
      severity,
      ...(source === 'server' ? { serverVerified: true } : {})
    });
  };
  (Array.isArray(serverViolations) ? serverViolations : []).forEach(v => pushItem(v, 'server'));
  (Array.isArray(clientLogs) ? clientLogs : []).forEach(v => {
    if (merged.length < 250) pushItem(v, 'client');
  });
  const finalTabSwitchCount = Math.max(
    Math.max(0, Math.round(Number(serverTabSwitchCount) || 0)),
    Math.max(0, Math.round(Number(clientTabSwitchCount) || 0))
  );
  return {
    antiCheatLogs: merged.slice(0, 250),
    tabSwitchCount: finalTabSwitchCount
  };
}

function checkStudentTestAccessForSession(store, viewer, test, payload = {}, nowMs = Date.now(), { checkMaxAttempts = true } = {}) {
  if (!viewer?.username) {
    return { allowed: false, status: 401, error: 'Vui lòng đăng nhập để bắt đầu bài thi.' };
  }
  if (!test) {
    return { allowed: false, status: 404, error: 'Không tìm thấy đề thi.' };
  }
  const isStaff = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
  if (isStaff) return { allowed: true };

  if (test.visibility === 'private') {
    return { allowed: false, status: 403, error: 'Đề thi này đang ở chế độ riêng tư.' };
  }
  const viewerRecord = store.users?.[viewer.username] || viewer;
  if (viewer.isGuest && test.testMode === 'single_skill') {
    return {
      allowed: false,
      status: 403,
      error: 'Tài khoản Khách không có quyền truy cập Daily Zone — chỉ được phép làm Đề Thực Chiến & Mock Test.'
    };
  }
  const assigned = normalizeClassIdList(test.assignedClassIds);
  if (assigned.length > 0) {
    const viewerClsSet = getViewerClassIdSet(store, viewer.username);
    if (!assigned.some(cid => viewerClsSet.has(cid))) {
      return { allowed: false, status: 403, error: 'Đề / bài tập này chỉ giao riêng cho các lớp học được chỉ định.' };
    }
  }
  if (!hasTestPurchaseAccess(viewerRecord, test)) {
    const priceLabel = formatVndCurrency(getTestPurchasePriceVnd(test));
    return {
      allowed: false,
      status: 403,
      error: `Đề thi 4 kỹ năng này có chi phí test ${priceLabel} (1 lượt). Vui lòng mở khóa trước khi làm bài!`
    };
  }
  const examPass = test?.focusSkill !== 'speaking' ? String(test?.examPassword || '').trim() : '';
  if (examPass) {
    const examUnlockKey = `${viewer.username}::${test.id}`;
    const persistedExamUnlockTs = Number(store.unlockedExamRooms?.[examUnlockKey] || 0);
    const unlockedExamPersisted = persistedExamUnlockTs > 0 && nowMs - persistedExamUnlockTs <= 24 * 60 * 60 * 1000;
    const unlockedExamMem = Boolean(store._unlockedExamRooms?.has(examUnlockKey)) || unlockedExamPersisted;
    const examUnlockPayload = payload?.examUnlockToken ? verifyToken(payload.examUnlockToken, store._authSecret) : null;
    const examTokenOk = Boolean(
      examUnlockPayload &&
      examUnlockPayload.kind === 'exam_unlock' &&
      examUnlockPayload.username === viewer.username &&
      examUnlockPayload.testId === test.id
    );
    if (!unlockedExamMem && !examTokenOk) {
      return {
        allowed: false,
        status: 403,
        code: 'EXAM_PASSWORD_REQUIRED',
        error: 'Bài thi yêu cầu nhập đúng Mật khẩu lớp / Team do Ms. Như cấp trước khi vào làm bài.'
      };
    }
  }
  const spRoomPass = String(test.speaking?.roomPassword || test.examPassword || '').trim();
  const isSpExamRoom =
    test.testMode === 'single_skill' &&
    test.focusSkill === 'speaking' &&
    (test.speaking?.speakingTrack === 'exam_room' || Boolean(spRoomPass));
  if (isSpExamRoom && spRoomPass) {
    const spUnlockKey = `${viewer.username}::${test.id}`;
    const persistedSpUnlockTs = Number(store.unlockedSpeakingRooms?.[spUnlockKey] || 0);
    const unlockedSpPersisted = persistedSpUnlockTs > 0 && nowMs - persistedSpUnlockTs <= 24 * 60 * 60 * 1000;
    const unlockedMem = Boolean(store._unlockedSpeakingRooms?.has(spUnlockKey)) || unlockedSpPersisted;
    const unlockPayload = payload?.speakingUnlockToken ? verifyToken(payload.speakingUnlockToken, store._authSecret) : null;
    const unlockedTokenOk = Boolean(
      unlockPayload &&
      unlockPayload.kind === 'speaking_unlock' &&
      unlockPayload.username === viewer.username &&
      unlockPayload.testId === test.id
    );
    if (!unlockedMem && !unlockedTokenOk) {
      return {
        allowed: false,
        status: 403,
        code: 'SPEAKING_PASSWORD_REQUIRED',
        error: 'Bài Speaking này yêu cầu nhập đúng mật khẩu Team trước khi vào làm bài.'
      };
    }
  }
  const openAtMs = parseScheduleTimestampServer(test.openAt);
  const dueAtMs = parseScheduleTimestampServer(test.dueAt);
  if (openAtMs && nowMs < openAtMs) {
    return { allowed: false, status: 403, error: `Bài làm này chưa mở (Mở lúc ${formatViDateTimeServer(openAtMs)}).` };
  }
  if (test.scheduleMode === 'deadline_lock' && dueAtMs && nowMs > dueAtMs + 30_000) {
    return { allowed: false, status: 403, error: `Bài làm này đã hết hạn nộp lúc ${formatViDateTimeServer(dueAtMs)}.` };
  }
  if (checkMaxAttempts) {
    const isPerAttemptMock = Boolean(isPerAttemptPaidTest(test, store.paymentConfig));
    const effectiveMaxAttempts =
      test.testMode !== 'single_skill' && !isPerAttemptMock
        ? (Number(test.maxAttempts) > 0 ? Number(test.maxAttempts) : 1)
        : isPerAttemptMock
        ? 0
        : (Number(test?.maxAttempts) || 0);
    if (effectiveMaxAttempts > 0) {
      const prevCount = (store.attempts || []).filter(
        a => a.testId === test.id && (a.studentId === viewer.username || a.studentUsername === viewer.username)
      ).length;
      if (prevCount >= effectiveMaxAttempts) {
        return {
          allowed: false,
          status: 403,
          error: `Đề thi thật chỉ được làm tối đa ${effectiveMaxAttempts} lượt - bạn đã hoàn thành lượt thi này.`
        };
      }
    }
  }
  return { allowed: true };
}

function startOrResumeExamSessionInRam(store, viewer, currentSid = '', payload = {}, nowMs = Date.now()) {
  if (!viewer?.username) {
    return { ok: false, status: 401, error: 'Vui lòng đăng nhập để bắt đầu bài thi.' };
  }
  const testId = String(payload?.testId || '').trim();
  const test = (store.tests || []).find(t => t && t.id === testId);
  if (!test) {
    return { ok: false, status: 404, error: 'Không tìm thấy đề thi.' };
  }
  const isStaff = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
  const enableLiveMonitor = isStaff ? false : resolveTestLiveMonitorEnabled(test);
  const maxViolations = resolveTestMaxViolations(test);
  const { sessions, activeByUser } = ensureExamSessionMaps(store);
  const uKey = String(viewer.username).trim().toLowerCase();

  // Enforce full test access controls (visibility, class, purchase, password, schedule) BEFORE creating/resuming session
  if (!isStaff) {
    const accessCheck = checkStudentTestAccessForSession(store, viewer, test, payload, nowMs, { checkMaxAttempts: false });
    if (!accessCheck.allowed) {
      return {
        ok: false,
        status: accessCheck.status || 403,
        error: accessCheck.error,
        ...(accessCheck.code ? { code: accessCheck.code } : {})
      };
    }
  }

  // Enforce Mock Test 300k single-device lock ONLY for students when an active monitored session exists
  if (!isStaff) {
    const activeMonitored = getActiveLiveMonitoredSession(store, viewer.username, nowMs);
    if (activeMonitored) {
      if (activeMonitored.testId === test.id) {
        if (activeMonitored.awaitingDeviceRebind) {
          activeMonitored.boundSid = String(currentSid || '');
          activeMonitored.awaitingDeviceRebind = false;
          activeMonitored.reboundAtMs = nowMs;
          activeMonitored.lastHeartbeatAtMs = nowMs;
          persistActiveExamSessionsSidecar(store);
          return {
            ok: true,
            resumed: true,
            rebound: true,
            session: activeMonitored,
            monitorChanged: true
          };
        }
        if (!activeMonitored.boundSid || !currentSid || activeMonitored.boundSid === currentSid) {
          if (!activeMonitored.boundSid && currentSid) {
            activeMonitored.boundSid = String(currentSid);
          }
          activeMonitored.lastHeartbeatAtMs = nowMs;
          return {
            ok: true,
            resumed: true,
            rebound: false,
            session: activeMonitored,
            monitorChanged: false
          };
        }
        return {
          ok: false,
          status: 403,
          code: 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE',
          error: EXAM_DEVICE_LOCK_ERROR
        };
      }
      // Trying to start another test from a second device while a Mock Test 300k is running on device 1
      if (activeMonitored.boundSid && currentSid && activeMonitored.boundSid !== currentSid && !activeMonitored.awaitingDeviceRebind) {
        return {
          ok: false,
          status: 403,
          code: 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE',
          error: EXAM_DEVICE_LOCK_ERROR
        };
      }
    }
  }

  // Resume existing non-monitored active session for the same (user, testId) if still within window
  const existingId = activeByUser.get(uKey);
  if (existingId) {
    const existing = sessions.get(existingId);
    if (existing && !existing.endedAtMs && !expireSessionIfPastGrace(store, existing, nowMs)) {
      if (existing.testId === test.id && !existing.enableLiveMonitor) {
        existing.lastHeartbeatAtMs = nowMs;
        return {
          ok: true,
          resumed: true,
          rebound: false,
          session: existing,
          monitorChanged: false
        };
      }
    }
  }

  // Enforce maxAttempts before creating a brand-new exam session (existing resumable sessions already returned above)
  if (!isStaff) {
    const attemptLimitCheck = checkStudentTestAccessForSession(store, viewer, test, payload, nowMs, { checkMaxAttempts: true });
    if (!attemptLimitCheck.allowed) {
      return {
        ok: false,
        status: attemptLimitCheck.status || 403,
        error: attemptLimitCheck.error,
        ...(attemptLimitCheck.code ? { code: attemptLimitCheck.code } : {})
      };
    }
  }

  const baseDurationSec = computeTestTotalDurationSec(test);
  const examSessionId = `exs_${crypto.randomBytes(8).toString('hex')}`;
  const defaultFirstSkill =
    test.testMode === 'single_skill' && test.focusSkill
      ? test.focusSkill
      : Array.isArray(test.sectionOrder) && test.sectionOrder.length > 0
      ? test.sectionOrder[0]
      : 'listening';

  const session = {
    examSessionId,
    username: viewer.username,
    studentName: viewer.name || viewer.username,
    testId: test.id,
    testTitle: test.title || test.id,
    examCategory:
      test.testMode === 'single_skill'
        ? 'daily_zone'
        : test.examCategory === 'periodic_mock' || Number(test.priceVnd) >= 300000
        ? 'periodic_mock'
        : 'real_exam',
    enableLiveMonitor,
    maxViolations,
    boundSid: String(currentSid || ''),
    awaitingDeviceRebind: false,
    serverStartedAtMs: nowMs,
    baseDurationSec,
    extraSeconds: 0,
    serverDeadlineMs: nowMs + baseDurationSec * 1000,
    gracePeriodMs: EXAM_GRACE_PERIOD_MS,
    violations: [],
    tabSwitchCount: 0,
    currentSkill: String(payload?.currentSkill || defaultFirstSkill).slice(0, 24),
    remainingSeconds: baseDurationSec,
    draftSnapshot: null,
    lastHeartbeatAtMs: nowMs,
    warnings: [],
    endedAtMs: null,
    endReason: '',
    attemptId: null
  };

  sessions.set(examSessionId, session);
  if (!isStaff) {
    activeByUser.set(uKey, examSessionId);
  }
  if (enableLiveMonitor) {
    persistActiveExamSessionsSidecar(store);
  }
  return {
    ok: true,
    resumed: false,
    rebound: false,
    session,
    monitorChanged: Boolean(enableLiveMonitor)
  };
}

function reportExamViolationInRam(store, viewer, currentSid = '', payload = {}, nowMs = Date.now()) {
  if (!viewer?.username) {
    return { ok: false, status: 401, error: 'Chưa đăng nhập.' };
  }
  const examSessionId = String(payload?.examSessionId || '').trim();
  const testId = String(payload?.testId || '').trim();
  const session = findSessionForAttemptMerge(store, viewer.username, testId, examSessionId);
  if (!session || session.endedAtMs) {
    return { ok: true, ignored: true, violationCount: 0, tabSwitchCount: 0, monitorChanged: false };
  }
  if (
    session.enableLiveMonitor &&
    session.boundSid &&
    currentSid &&
    session.boundSid !== currentSid &&
    !session.awaitingDeviceRebind
  ) {
    return {
      ok: false,
      status: 403,
      code: 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE',
      error: EXAM_DEVICE_LOCK_ERROR
    };
  }
  // Light anti-spam rate-limit per exam session
  if (!checkRateLimit(store._rateLimits, `exam_viol:${session.examSessionId}`, EXAM_VIOLATION_RATE_MAX_PER_MIN, 60 * 1000)) {
    return {
      ok: true,
      throttled: true,
      violationCount: session.violations.length,
      tabSwitchCount: session.tabSwitchCount,
      maxViolations: session.maxViolations,
      exceededThreshold: session.tabSwitchCount >= session.maxViolations || session.violations.length >= session.maxViolations,
      monitorChanged: false
    };
  }

  const eventText = String(payload?.event || '').trim().slice(0, 260);
  if (!eventText) {
    return { ok: false, status: 400, error: 'Thiếu nội dung vi phạm.' };
  }
  const category = String(payload?.category || 'focus').trim().slice(0, 32);
  const severity = ['low', 'medium', 'high'].includes(payload?.severity) ? payload.severity : 'medium';
  const skill = String(payload?.skill || session.currentSkill || '').trim().slice(0, 24);
  const countTabSwitch = Boolean(payload?.countTabSwitch);
  const timestamp = String(payload?.timestamp || new Date(nowMs).toTimeString().split(' ')[0]).slice(0, 24);

  if (session.violations.length < MAX_SESSION_VIOLATIONS) {
    session.violations.push({
      id: `v_${nowMs.toString(36)}_${session.violations.length + 1}`,
      timestamp,
      timestampMs: nowMs,
      skill,
      event: eventText,
      category,
      severity,
      countTabSwitch
    });
  }
  if (countTabSwitch) {
    session.tabSwitchCount = (Number(session.tabSwitchCount) || 0) + 1;
  }
  session.lastHeartbeatAtMs = nowMs;

  // HARD RULE: Exceeding maxViolations NEVER auto-suspends or auto-locks student accounts!
  const exceededThreshold =
    session.tabSwitchCount >= session.maxViolations || session.violations.length >= session.maxViolations;

  if (session.enableLiveMonitor) {
    persistActiveExamSessionsSidecar(store);
  }

  return {
    ok: true,
    examSessionId: session.examSessionId,
    violationCount: session.violations.length,
    tabSwitchCount: session.tabSwitchCount,
    maxViolations: session.maxViolations,
    exceededThreshold,
    monitorChanged: Boolean(session.enableLiveMonitor)
  };
}

function updateExamSessionHeartbeatInRam(store, viewer, currentSid = '', payload = {}, nowMs = Date.now()) {
  if (!viewer?.username) {
    return { ok: false, status: 401, error: 'Chưa đăng nhập.' };
  }
  const examSessionId = String(payload?.examSessionId || '').trim();
  const testId = String(payload?.testId || '').trim();
  const session = findSessionForAttemptMerge(store, viewer.username, testId, examSessionId);
  if (!session || session.endedAtMs) {
    return { ok: true, active: false, monitored: false, monitorChanged: false };
  }
  if (expireSessionIfPastGrace(store, session, nowMs)) {
    return { ok: true, active: false, expired: true, monitored: Boolean(session.enableLiveMonitor), monitorChanged: Boolean(session.enableLiveMonitor) };
  }
  // Only Mock Test 300k (enableLiveMonitor === true) updates Live Exam Monitor & RAM draft
  if (!session.enableLiveMonitor) {
    return { ok: true, active: true, monitored: false, monitorChanged: false };
  }
  if (session.boundSid && currentSid && session.boundSid !== currentSid && !session.awaitingDeviceRebind) {
    return {
      ok: false,
      status: 403,
      code: 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE',
      error: EXAM_DEVICE_LOCK_ERROR
    };
  }
  if (session.awaitingDeviceRebind && currentSid) {
    session.boundSid = String(currentSid);
    session.awaitingDeviceRebind = false;
  }
  if (payload?.currentSkill) {
    session.currentSkill = String(payload.currentSkill).slice(0, 24);
  }
  const remSec = Number(payload?.remainingSeconds);
  if (Number.isFinite(remSec) && remSec >= 0) {
    session.remainingSeconds = Math.floor(remSec);
  } else {
    session.remainingSeconds = Math.max(0, Math.round((session.serverDeadlineMs - nowMs) / 1000));
  }
  if (payload?.draftSnapshot && typeof payload.draftSnapshot === 'object') {
    const cleanSnap = sanitizeDraftSnapshotForRam(payload.draftSnapshot);
    if (cleanSnap) session.draftSnapshot = cleanSnap;
  }
  session.lastHeartbeatAtMs = nowMs;

  return {
    ok: true,
    active: true,
    monitored: true,
    monitorChanged: true,
    examSessionId: session.examSessionId,
    serverNowMs: nowMs,
    serverDeadlineMs: session.serverDeadlineMs,
    extraSeconds: Number(session.extraSeconds) || 0,
    remainingServerSeconds: Math.max(0, Math.round((session.serverDeadlineMs - nowMs) / 1000)),
    violationCount: session.violations.length,
    tabSwitchCount: session.tabSwitchCount,
    maxViolations: session.maxViolations
  };
}

// ==========================================
// SIDECAR PERSISTENCE FOR ACTIVE MOCK TEST 300K SESSIONS (/data/active-exam-sessions.json)
// Written ONLY on start / violation / add-time / reset-device / end — NEVER on 18s heartbeat!
// ==========================================
function persistActiveExamSessionsSidecar(store) {
  const targetFile = store?._activeSessionsFile;
  if (!targetFile) return;
  const { sessions } = ensureExamSessionMaps(store);
  const nowMs = Date.now();
  const activeRecords = [];
  for (const sess of sessions.values()) {
    if (!sess || sess.endedAtMs || !sess.enableLiveMonitor) continue;
    const graceMs = Number(sess.gracePeriodMs) || EXAM_GRACE_PERIOD_MS;
    if (nowMs > Number(sess.serverDeadlineMs || 0) + graceMs) continue;
    activeRecords.push({
      examSessionId: sess.examSessionId,
      username: sess.username,
      studentName: sess.studentName || sess.username,
      testId: sess.testId,
      testTitle: sess.testTitle || sess.testId,
      examCategory: sess.examCategory || 'periodic_mock',
      enableLiveMonitor: true,
      maxViolations: sess.maxViolations || 3,
      boundSid: sess.boundSid || '',
      awaitingDeviceRebind: Boolean(sess.awaitingDeviceRebind),
      serverStartedAtMs: Number(sess.serverStartedAtMs) || nowMs,
      baseDurationSec: Number(sess.baseDurationSec) || 3600,
      extraSeconds: Number(sess.extraSeconds) || 0,
      serverDeadlineMs: Number(sess.serverDeadlineMs) || nowMs,
      gracePeriodMs: graceMs,
      violations: Array.isArray(sess.violations) ? sess.violations.slice(0, MAX_SESSION_VIOLATIONS) : [],
      tabSwitchCount: Number(sess.tabSwitchCount) || 0,
      currentSkill: sess.currentSkill || 'listening',
      warnings: Array.isArray(sess.warnings) ? sess.warnings.slice(-20) : []
    });
  }
  const tmpFile = `${targetFile}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(
      tmpFile,
      JSON.stringify({ updatedAtMs: nowMs, sessions: activeRecords }),
      'utf8'
    );
    fs.renameSync(tmpFile, targetFile);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {}
    console.warn('[ExamSession Sidecar] Failed persisting active sessions:', err?.message || err);
  }
}

function loadActiveExamSessionsSidecar(store) {
  const targetFile = store?._activeSessionsFile;
  if (!targetFile || !fs.existsSync(targetFile)) return 0;
  try {
    const raw = fs.readFileSync(targetFile, 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.sessions) ? parsed.sessions : [];
    const { sessions, activeByUser } = ensureExamSessionMaps(store);
    const nowMs = Date.now();
    let restored = 0;
    for (const item of list) {
      if (!item?.examSessionId || !item?.username || !item?.testId) continue;
      const graceMs = Number(item.gracePeriodMs) || EXAM_GRACE_PERIOD_MS;
      const deadlineMs = Number(item.serverDeadlineMs) || 0;
      if (deadlineMs <= 0 || nowMs > deadlineMs + graceMs) continue;
      const hydrated = {
        examSessionId: String(item.examSessionId),
        username: String(item.username),
        studentName: String(item.studentName || item.username),
        testId: String(item.testId),
        testTitle: String(item.testTitle || item.testId),
        examCategory: String(item.examCategory || 'periodic_mock'),
        enableLiveMonitor: true,
        maxViolations: Math.max(1, Math.min(50, Math.round(Number(item.maxViolations) || 3))),
        boundSid: String(item.boundSid || ''),
        awaitingDeviceRebind: Boolean(item.awaitingDeviceRebind),
        serverStartedAtMs: Number(item.serverStartedAtMs) || nowMs,
        baseDurationSec: Number(item.baseDurationSec) || 3600,
        extraSeconds: Number(item.extraSeconds) || 0,
        serverDeadlineMs: deadlineMs,
        gracePeriodMs: graceMs,
        violations: Array.isArray(item.violations) ? item.violations.slice(0, MAX_SESSION_VIOLATIONS) : [],
        tabSwitchCount: Math.max(0, Math.round(Number(item.tabSwitchCount) || 0)),
        currentSkill: String(item.currentSkill || 'listening').slice(0, 24),
        remainingSeconds: Math.max(0, Math.round((deadlineMs - nowMs) / 1000)),
        draftSnapshot: null,
        lastHeartbeatAtMs: nowMs,
        warnings: Array.isArray(item.warnings) ? item.warnings.slice(-20) : [],
        endedAtMs: null,
        endReason: '',
        attemptId: null
      };
      sessions.set(hydrated.examSessionId, hydrated);
      activeByUser.set(hydrated.username.toLowerCase(), hydrated.examSessionId);
      restored += 1;
    }
    return restored;
  } catch (err) {
    console.warn('[ExamSession Sidecar] Failed loading active sessions:', err?.message || err);
    return 0;
  }
}

// ==========================================
// WRITING FORENSIC TELEMETRY & PLAYBACK STORAGE (/data/forensics/<attemptId>.json)
// Never stored in lexiprep-sync-state.json; lazy-loaded by Teacher/Admin only!
// ==========================================
const MAX_WRITING_FORENSIC_SNAPSHOTS = 150;

function sanitizeForensicAttemptId(rawId) {
  const clean = String(rawId || '').trim();
  if (!clean || clean.length > 120) return '';
  if (!/^[a-zA-Z0-9_-]+$/.test(clean)) return '';
  return clean;
}

function resolveForensicFilePath(store, attemptId) {
  const safeId = sanitizeForensicAttemptId(attemptId);
  const dir = store?._forensicsDir;
  if (!safeId || !dir) return '';
  const resolvedDir = path.resolve(dir);
  const resolvedFile = path.resolve(resolvedDir, `${safeId}.json`);
  if (!resolvedFile.startsWith(resolvedDir + path.sep)) return '';
  return resolvedFile;
}

function countSimpleWordsServer(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function sanitizeWritingForensicPayload(rawForensic, attempt = {}) {
  if (!rawForensic || typeof rawForensic !== 'object') return null;
  const rawSummary = rawForensic.summary && typeof rawForensic.summary === 'object' ? rawForensic.summary : rawForensic;
  const rawSnaps = Array.isArray(rawForensic.snapshots) ? rawForensic.snapshots : [];

  const cleanSnapshots = [];
  for (let i = 0; i < rawSnaps.length && cleanSnapshots.length < MAX_WRITING_FORENSIC_SNAPSHOTS; i++) {
    const s = rawSnaps[i];
    if (!s || typeof s !== 'object') continue;
    const task1Text = typeof s.task1Text === 'string' ? s.task1Text.slice(0, 15000) : '';
    const task2Text = typeof s.task2Text === 'string' ? s.task2Text.slice(0, 15000) : '';
    const tSec = Math.max(0, Math.min(86400, Math.round(Number(s.tSec) || 0)));
    const computedWords = countSimpleWordsServer(task1Text) + countSimpleWordsServer(task2Text);
    const wordCount = Number.isFinite(Number(s.wordCount))
      ? Math.max(0, Math.min(20000, Math.round(Number(s.wordCount))))
      : computedWords;
    cleanSnapshots.push({ tSec, task1Text, task2Text, wordCount });
  }

  const finalW1 = String(attempt?.answers?.w1 || '');
  const finalW2 = String(attempt?.answers?.w2 || '');
  const totalWords = countSimpleWordsServer(finalW1) + countSimpleWordsServer(finalW2);
  const totalKeystrokes = Math.max(0, Math.min(500000, Math.round(Number(rawSummary.totalKeystrokes) || 0)));
  const backspaceCount = Math.max(0, Math.min(totalKeystrokes || 500000, Math.round(Number(rawSummary.backspaceCount) || 0)));
  const burstInsertCount = Math.max(0, Math.min(5000, Math.round(Number(rawSummary.burstInsertCount) || 0)));
  const backspaceRatio =
    totalKeystrokes > 0 ? Math.round((backspaceCount / totalKeystrokes) * 1000) / 10 : 0;

  const rawActiveSec = Number(rawSummary.activeDurationSec);
  const lastSnapTSec = cleanSnapshots.length > 0 ? cleanSnapshots[cleanSnapshots.length - 1].tSec : 0;
  const effectiveDurationSec =
    Number.isFinite(rawActiveSec) && rawActiveSec >= 10
      ? rawActiveSec
      : lastSnapTSec >= 10
      ? lastSnapTSec
      : Math.max(30, Number(attempt?.durationSeconds) || 60);
  const avgWpm =
    totalWords > 0 ? Math.min(300, Math.round((totalWords / Math.max(0.5, effectiveDurationSec / 60)))) : 0;

  const restoredFromDraft = Boolean(rawSummary.restoredFromDraft);
  let riskLevel = 'normal';
  if (totalWords >= 30) {
    // Do NOT falsely flag suspect/watch from low keystroke count or clean ratio when the essay was restored from a draft (e.g. F5 / device rebind)
    const tooFewKeysForLength =
      !restoredFromDraft && totalWords >= 120 && totalKeystrokes > 0 && totalKeystrokes < totalWords * 2.5;
    const ultraCleanFastCopy =
      !restoredFromDraft && totalWords >= 100 && totalKeystrokes > 0 && backspaceRatio < 2.0 && avgWpm >= 55;
    if (burstInsertCount >= 2 || tooFewKeysForLength || ultraCleanFastCopy) {
      riskLevel = 'suspect';
    } else if (
      burstInsertCount === 1 ||
      (!restoredFromDraft && totalWords >= 100 && totalKeystrokes > 0 && backspaceRatio < 4.0) ||
      (!restoredFromDraft && avgWpm >= 85)
    ) {
      riskLevel = 'watch';
    }
  }

  const summary = {
    totalKeystrokes,
    backspaceCount,
    backspaceRatio,
    burstInsertCount,
    avgWpm,
    totalWords,
    snapshotCount: cleanSnapshots.length,
    riskLevel,
    restoredFromDraft,
    hasPlayback: cleanSnapshots.length > 0
  };
  return { summary, snapshots: cleanSnapshots };
}

function saveWritingForensicPlayback(store, attemptId, forensicData) {
  const safeId = sanitizeForensicAttemptId(attemptId);
  if (!safeId || !forensicData) return false;
  const payload = {
    attemptId: safeId,
    savedAtMs: Date.now(),
    summary: forensicData.summary,
    snapshots: Array.isArray(forensicData.snapshots) ? forensicData.snapshots.slice(0, MAX_WRITING_FORENSIC_SNAPSHOTS) : []
  };
  const filePath = resolveForensicFilePath(store, safeId);
  if (filePath) {
    const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmpFile, filePath);
      return true;
    } catch (err) {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {}
      console.warn('[WritingForensic] Failed writing playback file:', err?.message || err);
    }
  }
  if (!(store._forensicsMem instanceof Map)) {
    store._forensicsMem = new Map();
  }
  store._forensicsMem.set(safeId, payload);
  return true;
}

function loadWritingForensicPlayback(store, attemptId) {
  const safeId = sanitizeForensicAttemptId(attemptId);
  if (!safeId) return null;
  const filePath = resolveForensicFilePath(store, safeId);
  if (filePath && fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return null;
    }
  }
  if (store?._forensicsMem instanceof Map && store._forensicsMem.has(safeId)) {
    return store._forensicsMem.get(safeId);
  }
  return null;
}

function deleteWritingForensicPlayback(store, attemptId) {
  const safeId = sanitizeForensicAttemptId(attemptId);
  if (!safeId) return;
  const filePath = resolveForensicFilePath(store, safeId);
  if (filePath) {
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {}
  }
  if (store?._forensicsMem instanceof Map) {
    store._forensicsMem.delete(safeId);
  }
}

// ==========================================
// GAME ARENA SERVER-SIDE SPEED & SCORE CAP VALIDATION
// ==========================================
const GAME_MIN_SOLVE_INTERVAL_MS = 350;
const GAME_MIN_CLIENT_REACTION_MS = 180;
const MAX_GAME_SCORE_CEILING = 50_000_000;

function computeMaxGameSolveDelta(roundNum = 1, prevStreak = 0) {
  const r = Math.max(1, Math.min(4, Math.floor(Number(roundNum) || 1)));
  // Matches exact client scoring caps in App.jsx:
  // R1: 120+90=210, R2: 200+120=320, R3: 180+90=270, R4: 260+140=400
  const maxBasePlusSpeed = r === 4 ? 400 : r === 2 ? 320 : r === 3 ? 270 : 210;
  const safeCombo = Math.max(0, Math.min(2000, Math.floor(Number(prevStreak) || 0)));
  const feverMult = safeCombo >= 3 ? 2 : 1;
  // +25 tolerance for floating-point rounding across browser timers
  return (maxBasePlusSpeed + safeCombo * 25) * feverMult + 25;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_VERIFY_ATTEMPTS = 5;
const PROTECTED_CREDENTIALS_VERSION = 1;
const IS_VITE_STATIC_COMMAND = process.argv.some(arg => ['build', 'preview'].includes(String(arg).toLowerCase()));
const IS_PRODUCTION_SERVER_PROCESS = /(?:^|[\\/])server\.js$/i.test(String(process.argv[1] || ''));
const REQUIRES_BOOTSTRAP_CREDENTIALS = !IS_VITE_STATIC_COMMAND
  && (process.env.NODE_ENV === 'production' || IS_PRODUCTION_SERVER_PROCESS);

function hashOtpSecret(code, secret) {
  return crypto.createHmac('sha256', String(secret || 'otp')).update(String(code || '')).digest('hex');
}

function timingSafeHexMatch(hexA, hexB) {
  try {
    const a = Buffer.from(String(hexA || ''), 'hex');
    const b = Buffer.from(String(hexB || ''), 'hex');
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function timingSafeStringMatch(strA, strB) {
  try {
    const a = crypto.createHash('sha256').update(String(strA || '')).digest();
    const b = crypto.createHash('sha256').update(String(strB || '')).digest();
    return Boolean(strA) && Boolean(strB) && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function sortObjDataByKey(object) {
  if (object === null || typeof object !== 'object') return object;
  if (Array.isArray(object)) return object.map(sortObjDataByKey);
  return Object.keys(object)
    .sort()
    .reduce((acc, k) => {
      acc[k] = sortObjDataByKey(object[k]);
      return acc;
    }, {});
}

function verifyPayosWebhookSignature(dataObj, signatureHex, checksumKey) {
  if (!dataObj || typeof dataObj !== 'object' || !signatureHex || !checksumKey) return false;
  const sorted = sortObjDataByKey(dataObj);
  const queryStr = Object.keys(sorted)
    .filter(k => sorted[k] !== undefined)
    .map(k => {
      let val = sorted[k];
      if (val === null || val === undefined || val === 'null' || val === 'undefined') val = '';
      else if (typeof val === 'object') val = JSON.stringify(val);
      return `${k}=${val}`;
    })
    .join('&');
  const expected = crypto.createHmac('sha256', String(checksumKey)).update(queryStr).digest('hex');
  return timingSafeHexMatch(expected, String(signatureHex).trim().toLowerCase());
}

function maskSecretHint(secret = '') {
  const raw = String(secret || '').trim();
  if (!raw) return '';
  if (raw.length <= 10) return '••••••••';
  return `${raw.slice(0, 4)}••••••••${raw.slice(-4)}`;
}

function getEffectivePaymentSecrets(store) {
  const sec = store?.paymentSecrets && typeof store.paymentSecrets === 'object' ? store.paymentSecrets : {};
  return {
    bankBridgeSecret: String(sec.bankBridgeSecret || process.env.BANK_BRIDGE_SECRET || '').trim(),
    sepayApiKey: String(sec.sepayApiKey || process.env.SEPAY_API_KEY || '').trim(),
    payosClientId: String(sec.payosClientId || process.env.PAYOS_CLIENT_ID || '').trim(),
    payosApiKey: String(sec.payosApiKey || process.env.PAYOS_API_KEY || '').trim(),
    payosChecksumKey: String(sec.payosChecksumKey || process.env.PAYOS_CHECKSUM_KEY || '').trim()
  };
}

function getPublicPaymentConfigSummary(store) {
  const cfg = normalizePaymentConfig(store?.paymentConfig || {});
  const secrets = getEffectivePaymentSecrets(store);
  const hasBankBridgeSecret = Boolean(secrets.bankBridgeSecret);
  const hasSepayApiKey = Boolean(secrets.sepayApiKey);
  const hasPayosClientId = Boolean(secrets.payosClientId);
  const hasPayosApiKey = Boolean(secrets.payosApiKey);
  const hasPayosChecksumKey = Boolean(secrets.payosChecksumKey);
  const hasPayosFull = Boolean(hasPayosClientId && hasPayosApiKey && hasPayosChecksumKey);
  const gateway = resolvePaymentGatewayMode(cfg, {
    hasBankBridgeSecret,
    hasSepayApiKey,
    hasPayosFull,
    hasPayosChecksumKey
  });
  return {
    ...cfg,
    qrReady: Boolean(cfg.customQrUrl || (cfg.bankCode && cfg.accountNumber) || hasPayosFull),
    hasBankBridgeSecret,
    hasSepayApiKey,
    hasPayosClientId,
    hasPayosApiKey,
    hasPayosChecksumKey,
    hasPayosFull,
    activeGateway: gateway.activeGateway,
    useDirectPersonalGateway: gateway.useDirectPersonal,
    usePayosGateway: gateway.usePayos,
    autoVerifyEnabled: gateway.autoVerifyEnabled
  };
}

function sanitizeOrderForDirectGateway(order) {
  if (!order || typeof order !== 'object') return order;
  const copy = { ...order };
  delete copy.payosPaymentLinkId;
  delete copy.payosCheckoutUrl;
  delete copy.payosQrCode;
  delete copy.payosQrDataUrl;
  delete copy.payosBin;
  delete copy.payosAccountNumber;
  delete copy.payosAccountName;
  delete copy.payosDescription;
  return copy;
}

function getAdminPaymentConfigSummary(store) {
  const base = getPublicPaymentConfigSummary(store);
  const secrets = getEffectivePaymentSecrets(store);
  return {
    ...base,
    bankBridgeSecretMasked: maskSecretHint(secrets.bankBridgeSecret),
    sepayApiKeyMasked: maskSecretHint(secrets.sepayApiKey),
    payosClientId: secrets.payosClientId,
    payosApiKeyMasked: maskSecretHint(secrets.payosApiKey),
    payosChecksumKeyMasked: maskSecretHint(secrets.payosChecksumKey)
  };
}

function resolveRequestOrigin(req) {
  const rawHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  if (!rawHost || !/^[a-z0-9.-]+(?::\d+)?$/i.test(rawHost)) {
    return 'https://luyenthiieltsnhatrang.up.railway.app';
  }
  const rawProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
  const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : (isLocal ? 'http' : 'https');
  return `${proto}://${rawHost}`;
}

async function createPayosPaymentRequest({ order, originUrl, secrets }) {
  const amount = Math.round(Number(order?.amount) || 0);
  const orderCode = Number(order?.numericOrderCode) || 0;
  const description = String(order?.orderCode || `MKN${orderCode}`).replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 25);
  const returnUrl = `${originUrl}/?payos=success&order=${encodeURIComponent(order.orderCode)}`;
  const cancelUrl = `${originUrl}/?payos=cancel&order=${encodeURIComponent(order.orderCode)}`;
  const sigStr = `amount=${amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${orderCode}&returnUrl=${returnUrl}`;
  const signature = crypto.createHmac('sha256', String(secrets.payosChecksumKey)).update(sigStr).digest('hex');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api-merchant.payos.vn/v2/payment-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': secrets.payosClientId,
        'x-api-key': secrets.payosApiKey
      },
      body: JSON.stringify({
        orderCode,
        amount,
        description,
        cancelUrl,
        returnUrl,
        expiredAt: Math.floor((Number(order.expiresAt) || Date.now() + 30 * 60 * 1000) / 1000),
        signature
      }),
      signal: controller.signal
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || json.code !== '00' || !json.data?.qrCode) {
      const err = new Error(json?.desc || json?.message || `PayOS HTTP ${res.status}`);
      err.payosCode = String(json?.code || res.status);
      throw err;
    }
    const qrDataUrl = await QRCode.toDataURL(String(json.data.qrCode), { width: 520, margin: 2 });
    return {
      payosPaymentLinkId: String(json.data.paymentLinkId || ''),
      payosCheckoutUrl: String(json.data.checkoutUrl || ''),
      payosQrCode: String(json.data.qrCode || ''),
      payosQrDataUrl: qrDataUrl,
      payosBin: String(json.data.bin || ''),
      payosAccountNumber: String(json.data.accountNumber || ''),
      payosAccountName: String(json.data.accountName || ''),
      payosDescription: String(json.data.description || description)
    };
  } finally {
    clearTimeout(timer);
  }
}

async function confirmPayosWebhookOnGateway({ webhookUrl, secrets }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api-merchant.payos.vn/confirm-webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': secrets.payosClientId,
        'x-api-key': secrets.payosApiKey
      },
      body: JSON.stringify({ webhookUrl }),
      signal: controller.signal
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || (json?.code && json.code !== '00')) {
      throw new Error(json?.desc || json?.message || `PayOS trả mã HTTP ${res.status}`);
    }
    return json || { code: '00', desc: 'Ok' };
  } finally {
    clearTimeout(timer);
  }
}

function getOtpMap(store) {
  if (!store._otpChallenges || !(store._otpChallenges instanceof Map)) {
    store._otpChallenges = new Map();
  }
  const now = Date.now();
  if (store._otpChallenges.size > 200) {
    for (const [k, rec] of store._otpChallenges.entries()) {
      if (!rec || rec.expiresAt <= now) store._otpChallenges.delete(k);
    }
  }
  return store._otpChallenges;
}

export const LOBBY_CHAT_RESET_MS = 10 * 60 * 1000;
const SUPER_ADMIN_USERNAME = 'tuanpro123s';
const SUPER_ADMIN_BOOTSTRAP_PASS = String(process.env.SUPER_ADMIN_PASS || '').trim();
const DEFAULT_TEACHER_USERNAME = 'teacher_ielts';
const TEACHER_BOOTSTRAP_PASS = String(process.env.TEACHER_DEFAULT_PASS || '').trim();
const IS_PRODUCTION_ENV =
  process.env.NODE_ENV === 'production' ||
  Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_SERVICE_ID);

function resolveSessionSecret() {
  const envSecret = String(process.env.SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;
  if (IS_PRODUCTION_ENV && !IS_VITE_STATIC_COMMAND) {
    throw new Error('[Security] SESSION_SECRET environment variable is required in production.');
  }
  return crypto.randomBytes(32).toString('hex');
}

function resolveBootstrapPassword(envPass, accountLabel, envVarName) {
  if (envPass) return envPass;
  if ((REQUIRES_BOOTSTRAP_CREDENTIALS || IS_PRODUCTION_ENV) && !IS_VITE_STATIC_COMMAND) {
    throw new Error(`[Security] Missing ${envVarName} environment variable to initialize ${accountLabel} account.`);
  }
  return crypto.randomBytes(24).toString('hex');
}
const SESSION_COOKIE_NAME = 'ielts_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LOGIN_RATE_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 15;
const MAX_SYNC_ACTION_BODY_BYTES = 32 * 1024 * 1024;
const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/mpeg', 'audio/mp3', 'audio/x-mpeg-3', 'audio/wav', 'audio/wave', 'audio/x-wav', 'audio/vnd.wave', 'audio/aac', 'audio/x-m4a', 'audio/flac']);

const GEMINI_AUDIO_PREFERRED_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest'
];

const SERVER_GEMINI_GRADING_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3-flash-preview'
];

const SERVER_OPENROUTER_PREFERRED_MODELS = [
  'google/gemini-3.1-flash-lite',
  'google/gemini-3.1-flash-lite-preview',
  'google/gemini-2.5-flash-lite',
  'google/gemini-3-flash-preview'
];

const SERVER_OPENROUTER_GRADING_MODELS = [
  'google/gemini-3.1-flash-lite',
  'google/gemini-3.1-flash-lite-preview',
  'google/gemini-2.5-flash-lite',
  'google/gemini-3-flash-preview'
];

const SERVER_GEMINI_SOLVE_READING_MODELS = [
  'gemini-2.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash-lite'
];

const SERVER_OPENROUTER_SOLVE_READING_MODELS = [
  'google/gemini-2.5-flash',
  'google/gemini-3-flash-preview',
  'google/gemini-3.1-flash-lite',
  'google/gemini-3.1-flash-lite-preview',
  'google/gemini-2.5-flash-lite'
];

const SERVER_AI_USER_RATE_LIMIT_PER_MIN = 10;
const SERVER_AI_IP_RATE_LIMIT_PER_MIN = 120;
const SERVER_AI_RATE_WINDOW_MS = 60 * 1000;
const SERVER_AI_INFLIGHT_STALE_MS = 240 * 1000;
const SERVER_MAX_AI_AUDIO_TOTAL_BYTES = 15 * 1024 * 1024;
const SERVER_AI_USAGE_LOG_LIMIT = 100;

const isServerGradingTaskType = (taskType = 'parse_exam') =>
  taskType === 'grade_writing' || taskType === 'grade_speaking';

const SERVER_RETIRED_OR_NON_TEXT_GEMINI_RE =
  /(^gemini-(1\.0|1\.5|2\.0)\b|embedding|imagen|veo|lyria|tts|aqa|robotics|computer-use|native-audio|live|image-generation|-image\b|deep-research|text-bison|chat-bison|learnlm|^gemma)/i;

const sanitizeServerGeminiKey = (raw = '') =>
  String(raw || '')
    .replace(/[\s\u200B-\u200D\uFEFF'"]/g, '')
    .trim();

const isServerOpenRouterKey = (raw = '') => /^sk-or-/i.test(sanitizeServerGeminiKey(raw));

function maskServerApiKey(rawKey = '') {
  const clean = sanitizeServerGeminiKey(rawKey);
  if (!clean) return '';
  if (clean.length <= 10) return `${clean.slice(0, 3)}...${clean.slice(-2)}`;
  const prefix = isServerOpenRouterKey(clean) ? clean.slice(0, 9) : clean.slice(0, 6);
  const suffix = clean.slice(-4);
  return `${prefix}...${suffix}`;
}

function getAiConfigSummary(store) {
  const effectiveKey = getEffectiveGeminiKey(store);
  if (!effectiveKey) {
    return { configured: false, provider: null, maskedKey: '' };
  }
  return {
    configured: true,
    provider: isServerOpenRouterKey(effectiveKey) ? 'openrouter' : 'gemini',
    maskedKey: maskServerApiKey(effectiveKey)
  };
}

const isUsableServerGeminiModelId = (id = '') => {
  const clean = String(id || '').replace(/^models\//, '').trim();
  if (!clean) return false;
  if (SERVER_RETIRED_OR_NON_TEXT_GEMINI_RE.test(clean)) return false;
  return /^gemini-/i.test(clean);
};

const buildServerThinkingConfigForModel = (modelId = '', taskType = 'parse_exam') => {
  const id = String(modelId || '').toLowerCase();
  if (!id || id.includes('pro')) return null;
  if (taskType === 'solve_reading') {
    if (id.includes('gemini-3')) return { thinkingLevel: 'MEDIUM' };
    if (id.includes('2.5-flash')) return { thinkingBudget: 1536 };
    return null;
  }
  const grading = isServerGradingTaskType(taskType);
  if (id.includes('gemini-3')) {
    return { thinkingLevel: grading ? 'LOW' : 'MINIMAL' };
  }
  if (id.includes('2.5-flash')) {
    return { thinkingBudget: grading ? 512 : 0 };
  }
  return null;
};

const buildServerOpenRouterReasoning = (modelId = '', taskType = 'parse_exam') => {
  const id = String(modelId || '').toLowerCase();
  if (taskType === 'verify_key') {
    return id.includes('gemini-3') ? { effort: 'minimal' } : { enabled: false };
  }
  if (taskType === 'solve_reading') {
    return { effort: 'medium' };
  }
  if (isServerGradingTaskType(taskType)) {
    return { effort: 'low' };
  }
  return id.includes('gemini-3') ? { effort: 'low' } : { enabled: false };
};

function validateServerAiMediaParts(requestParts = []) {
  let pdfCount = 0;
  let imageCount = 0;
  let totalBytes = 0;
  for (const part of requestParts) {
    if (!part?.inlineData?.data) continue;
    const mime = String(part.inlineData.mimeType || '').toLowerCase();
    const bytes = Math.floor((String(part.inlineData.data).length * 3) / 4);
    if (mime === 'application/pdf') {
      pdfCount += 1;
      if (pdfCount > AI_MEDIA_LIMITS.maxPdfs) {
        return { ok: false, status: 400, error: `Chỉ hỗ trợ tối đa ${AI_MEDIA_LIMITS.maxPdfs} file PDF mỗi lần gọi AI.` };
      }
      if (bytes > AI_MEDIA_LIMITS.maxPdfBytes) {
        return {
          ok: false,
          status: 413,
          error: `File PDF quá lớn (${(bytes / (1024 * 1024)).toFixed(1)} MB, giới hạn 10 MB). Vui lòng nén PDF hoặc tách bớt trang trước khi tải lên.`
        };
      }
      totalBytes += bytes;
    } else if (mime.startsWith('image/')) {
      imageCount += 1;
      if (imageCount > AI_MEDIA_LIMITS.maxImages) {
        return { ok: false, status: 400, error: `Chỉ hỗ trợ tối đa ${AI_MEDIA_LIMITS.maxImages} ảnh mỗi lần gọi AI.` };
      }
      if (bytes > AI_MEDIA_LIMITS.maxImageBytes) {
        return {
          ok: false,
          status: 413,
          error: `Ảnh vượt quá giới hạn 4 MB (${(bytes / (1024 * 1024)).toFixed(1)} MB). Vui lòng giảm độ phân giải ảnh trước khi gửi AI.`
        };
      }
      totalBytes += bytes;
    }
  }
  if (totalBytes > AI_MEDIA_LIMITS.maxTotalMediaBytes) {
    return {
      ok: false,
      status: 413,
      error: `Tổng dung lượng PDF/ảnh vượt quá 15 MB (${(totalBytes / (1024 * 1024)).toFixed(1)} MB). Vui lòng chia nhỏ tài liệu.`
    };
  }
  return { ok: true };
}

function acquireServerAiInFlight(store, lockKey, maxConcurrent = 1) {
  if (!store._aiInFlight) store._aiInFlight = new Map();
  const now = Date.now();
  const limit = Math.max(1, Number(maxConcurrent) || 1);
  const raw = store._aiInFlight.get(lockKey);
  const activeList = (Array.isArray(raw) ? raw : typeof raw === 'number' ? [raw] : []).filter(
    ts => typeof ts === 'number' && now - ts < SERVER_AI_INFLIGHT_STALE_MS
  );
  if (activeList.length >= limit) {
    store._aiInFlight.set(lockKey, activeList);
    return false;
  }
  activeList.push(now);
  store._aiInFlight.set(lockKey, activeList);
  return true;
}

function releaseServerAiInFlight(store, lockKey) {
  if (!store?._aiInFlight) return;
  const raw = store._aiInFlight.get(lockKey);
  if (Array.isArray(raw)) {
    raw.pop();
    if (raw.length === 0) store._aiInFlight.delete(lockKey);
    else store._aiInFlight.set(lockKey, raw);
  } else {
    store._aiInFlight.delete(lockKey);
  }
}

function checkServerAiRateLimit(_store, _viewer, _ip) {
  // AI rate-limit wait disabled per admin request so bulk PDF splitting & grading run without forced cooldowns
  return true;
}

function recordServerAiUsage(store, {
  taskType = 'parse_exam',
  provider = 'gemini',
  model = '',
  username = '',
  prompt_tokens = 0,
  completion_tokens = 0,
  total_tokens = 0
} = {}) {
  const promptTok = Math.max(0, Number(prompt_tokens) || 0);
  const completionTok = Math.max(0, Number(completion_tokens) || 0);
  const totalTok = Math.max(promptTok + completionTok, Number(total_tokens) || 0);
  const entry = {
    timestamp: new Date().toISOString(),
    taskType: String(taskType || 'parse_exam'),
    provider: String(provider || 'gemini'),
    model: String(model || 'unknown'),
    username: String(username || 'system'),
    prompt_tokens: promptTok,
    completion_tokens: completionTok,
    total_tokens: totalTok
  };
  console.log(
    `[AI Usage] ${entry.timestamp} | task=${entry.taskType} | provider=${entry.provider} | model=${entry.model} | prompt_tokens=${entry.prompt_tokens} | completion_tokens=${entry.completion_tokens} | total_tokens=${entry.total_tokens} | user=${entry.username}`
  );
  if (store && typeof store === 'object') {
    if (!Array.isArray(store.aiUsageLogs)) store.aiUsageLogs = [];
    store.aiUsageLogs.unshift(entry);
    if (store.aiUsageLogs.length > SERVER_AI_USAGE_LOG_LIMIT) {
      store.aiUsageLogs = store.aiUsageLogs.slice(0, SERVER_AI_USAGE_LOG_LIMIT);
    }
  }
  return entry;
}

const SERVER_DISCOVERED_MODELS_CACHE = new Map();
const SERVER_DISCOVERED_MODELS_TTL_MS = 10 * 60 * 1000;

function extractServerGeminiResponseText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return '';
  const nonThought = parts
    .filter(p => p && !p.thought && typeof p.text === 'string' && p.text.length > 0)
    .map(p => p.text)
    .join('\n')
    .trim();
  if (nonThought) return nonThought;
  return parts
    .filter(p => p && typeof p.text === 'string' && p.text.length > 0)
    .map(p => p.text)
    .join('\n')
    .trim();
}

const SERVER_TRANSIENT_GEMINI_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const sleepMsServer = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const LISTENING_40_THRESHOLDS = [
  [39, 9.0], [37, 8.5], [35, 8.0], [33, 7.5], [30, 7.0],
  [27, 6.5], [23, 6.0], [20, 5.5], [16, 5.0], [13, 4.5],
  [10, 4.0], [7, 3.5], [5, 3.0], [3, 2.5], [2, 2.0], [1, 1.0]
];

const ACADEMIC_READING_40_THRESHOLDS = [
  [39, 9.0], [37, 8.5], [35, 8.0], [33, 7.5], [30, 7.0],
  [27, 6.5], [23, 6.0], [20, 5.5], [16, 5.0], [13, 4.5],
  [10, 4.0], [7, 3.5], [5, 3.0], [3, 2.5], [2, 2.0], [1, 1.0]
];

function hashPassword(rawPassword) {
  const clean = String(rawPassword ?? '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(rawPassword, userRecord) {
  if (!userRecord || typeof userRecord !== 'object') return false;
  const candidate = String(rawPassword ?? '');
  if (typeof userRecord.passwordHash === 'string' && userRecord.passwordHash.startsWith('scrypt$')) {
    const parts = userRecord.passwordHash.split('$');
    if (parts.length !== 3) return false;
    try {
      const salt = parts[1];
      const expectedBuf = Buffer.from(parts[2], 'hex');
      const actualBuf = crypto.scryptSync(candidate, salt, 64);
      return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    } catch {
      return false;
    }
  }
  if (typeof userRecord.pass === 'string' && userRecord.pass.length > 0) {
    const a = Buffer.from(candidate);
    const b = Buffer.from(userRecord.pass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return false;
}

function verifyPasswordAsync(rawPassword, userRecord) {
  if (!userRecord || typeof userRecord !== 'object') return Promise.resolve(false);
  const candidate = String(rawPassword ?? '');
  if (typeof userRecord.passwordHash === 'string' && userRecord.passwordHash.startsWith('scrypt$')) {
    const parts = userRecord.passwordHash.split('$');
    if (parts.length !== 3) return Promise.resolve(false);
    return new Promise(resolve => {
      try {
        const salt = parts[1];
        const expectedBuf = Buffer.from(parts[2], 'hex');
        crypto.scrypt(candidate, salt, 64, (err, actualBuf) => {
          if (err || !actualBuf) return resolve(false);
          try {
            resolve(expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf));
          } catch {
            resolve(false);
          }
        });
      } catch {
        resolve(false);
      }
    });
  }
  return Promise.resolve(verifyPassword(candidate, userRecord));
}

function signToken(payloadObj, secret) {
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || !secret || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (parsed?.exp && Date.now() > Number(parsed.exp)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const out = {};
  const raw = String(req?.headers?.cookie || '');
  if (!raw) return out;
  raw.split(';').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  });
  return out;
}

/** Normalize account handles consistently (strip leading @, collapse spaces). */
function normalizeUsernameKey(raw = '') {
  return String(raw || '').trim().replace(/^@+/, '').replace(/\s+/g, '_');
}

/** Resolve the canonical key in `store.users` ignoring leading `@` and casing. */
function findUserKeyInStore(store, rawUsername = '') {
  const normalized = normalizeUsernameKey(rawUsername);
  if (!normalized || !store?.users || typeof store.users !== 'object') return null;
  if (store.users[normalized]) return normalized;
  const rawTrimmed = String(rawUsername || '').trim();
  if (rawTrimmed && store.users[rawTrimmed]) return rawTrimmed;
  const lower = normalized.toLowerCase();
  return Object.keys(store.users).find(k => normalizeUsernameKey(k).toLowerCase() === lower) || null;
}

function resolveSessionPayload(req, store) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token || !store?._authSecret) return null;
  const payload = verifyToken(token, store._authSecret);
  return payload?.username ? payload : null;
}

function resolveSessionUser(req, store) {
  const payload = resolveSessionPayload(req, store);
  if (!payload) return null;
  const matchedKey = findUserKeyInStore(store, payload.username);
  const user = matchedKey ? store.users[matchedKey] : null;
  if (!user) return null;
  if ((user.tokenVersion || 1) !== (payload.tokenVersion || 1)) return null;
  return user;
}

function buildSessionCookieHeader(req, tokenValue, maxAgeSec) {
  const isHttps = Boolean(
    req?.socket?.encrypted ||
    String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase().includes('https')
  );
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(tokenValue)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function ensureProtectedAccounts(store) {
  let changed = false;
  const envSessionSecret = String(process.env.SESSION_SECRET || '').trim();
  if (envSessionSecret) {
    if (store._authSecret !== envSessionSecret) {
      store._authSecret = envSessionSecret;
      changed = true;
    }
  } else if (!store._authSecret || typeof store._authSecret !== 'string') {
    store._authSecret = resolveSessionSecret();
    changed = true;
  } else if (IS_PRODUCTION_ENV && !IS_VITE_STATIC_COMMAND) {
    throw new Error('[Security] SESSION_SECRET environment variable is required in production.');
  }
  if (!store.users || typeof store.users !== 'object') {
    store.users = {};
  }
  Object.entries(store.users).forEach(([uname, u]) => {
    if (!u || typeof u !== 'object') return;
    if ('pass' in u) {
      delete u.pass;
      changed = true;
    }
    if (!u.tokenVersion) {
      u.tokenVersion = 1;
    }
    if (uname !== SUPER_ADMIN_USERNAME && (u.isSuperAdmin || u.hiddenFromTeacher)) {
      delete u.isSuperAdmin;
      delete u.hiddenFromTeacher;
      changed = true;
    }
    if (uname === 'teacher_ielts' && (!u.avatarUrl || u.avatarUrl === '/brand-avatar.jpg')) {
      u.avatarUrl = '/brand-avatar.jpg?v=2';
      changed = true;
    }
    if (
      Number(u.aieoVipExpiresAt) > Date.now() &&
      !u.vipEffectsCustomizedAt &&
      (u.vipRedNameEnabled === false || u.vipTagEnabled === false || u.vipNeonCoverEnabled === false)
    ) {
      u.vipRedNameEnabled = true;
      u.vipTagEnabled = true;
      u.vipNeonCoverEnabled = true;
      changed = true;
    }
  });

  if (Array.isArray(store.deletedUserIds) && store.deletedUserIds.includes(SUPER_ADMIN_USERNAME)) {
    store.deletedUserIds = store.deletedUserIds.filter(id => id !== SUPER_ADMIN_USERNAME);
    changed = true;
  }

  const existingSuper = store.users[SUPER_ADMIN_USERNAME];
  const existingDefaultTeacher = store.users[DEFAULT_TEACHER_USERNAME];
  const needsCredentialMigration = Number(store._protectedCredentialsVersion) < PROTECTED_CREDENTIALS_VERSION;
  if (needsCredentialMigration) {
    if (existingSuper && SUPER_ADMIN_BOOTSTRAP_PASS) {
      existingSuper.passwordHash = hashPassword(SUPER_ADMIN_BOOTSTRAP_PASS);
      existingSuper.tokenVersion = (Number(existingSuper.tokenVersion) || 1) + 1;
      changed = true;
    }
    if (existingDefaultTeacher && TEACHER_BOOTSTRAP_PASS) {
      existingDefaultTeacher.passwordHash = hashPassword(TEACHER_BOOTSTRAP_PASS);
      existingDefaultTeacher.tokenVersion = (Number(existingDefaultTeacher.tokenVersion) || 1) + 1;
      changed = true;
    }
    store._protectedCredentialsVersion = PROTECTED_CREDENTIALS_VERSION;
    changed = true;
  }
  if (!existingSuper) {
    const superPass = resolveBootstrapPassword(SUPER_ADMIN_BOOTSTRAP_PASS, SUPER_ADMIN_USERNAME, 'SUPER_ADMIN_PASS');
    store.users[SUPER_ADMIN_USERNAME] = {
      username: SUPER_ADMIN_USERNAME,
      name: 'Quản Trị Hệ Thống',
      role: 'teacher',
      isSuperAdmin: true,
      hiddenFromTeacher: true,
      targetBand: 9.0,
      joinedDate: '2026-01-01',
      tokenVersion: 1,
      passwordHash: hashPassword(superPass)
    };
    changed = true;
  } else {
    if (!existingSuper.passwordHash) {
      const superPass = resolveBootstrapPassword(SUPER_ADMIN_BOOTSTRAP_PASS, SUPER_ADMIN_USERNAME, 'SUPER_ADMIN_PASS');
      existingSuper.passwordHash = hashPassword(superPass);
      changed = true;
    }
    if (!existingSuper.isSuperAdmin || !existingSuper.hiddenFromTeacher || existingSuper.role !== 'teacher') {
      existingSuper.role = 'teacher';
      existingSuper.isSuperAdmin = true;
      existingSuper.hiddenFromTeacher = true;
      changed = true;
    }
  }

  // Ensure a usable default teacher account always exists unless intentionally replaced by another teacher
  const hasAnyRegularTeacher = Object.values(store.users).some(
    u => u && u.role === 'teacher' && !u.isSuperAdmin && u.username !== SUPER_ADMIN_USERNAME && Boolean(u.passwordHash)
  );
  const currentDefaultTeacher = store.users[DEFAULT_TEACHER_USERNAME];
  if (!currentDefaultTeacher && !hasAnyRegularTeacher && !(store.deletedUserIds || []).includes(DEFAULT_TEACHER_USERNAME)) {
    const teacherPass = resolveBootstrapPassword(TEACHER_BOOTSTRAP_PASS, DEFAULT_TEACHER_USERNAME, 'TEACHER_DEFAULT_PASS');
    store.users[DEFAULT_TEACHER_USERNAME] = {
      username: DEFAULT_TEACHER_USERNAME,
      name: 'Ms. Như — IELTS Nha Trang',
      role: 'teacher',
      targetBand: 9.0,
      joinedDate: '2026-01-01',
      avatarUrl: '/brand-avatar.jpg?v=2',
      tokenVersion: 1,
      passwordHash: hashPassword(teacherPass)
    };
    changed = true;
  } else if (currentDefaultTeacher && !currentDefaultTeacher.passwordHash) {
    const teacherPass = resolveBootstrapPassword(TEACHER_BOOTSTRAP_PASS, DEFAULT_TEACHER_USERNAME, 'TEACHER_DEFAULT_PASS');
    currentDefaultTeacher.passwordHash = hashPassword(teacherPass);
    currentDefaultTeacher.tokenVersion = currentDefaultTeacher.tokenVersion || 1;
    changed = true;
  }
  return changed;
}

function isPrivateOrLoopbackIp(rawIp = '') {
  const ip = String(rawIp || '').trim().replace(/^::ffff:/i, '');
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^169\.254\./.test(ip)) return true;
  const m172 = ip.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (/^(fc|fd|fe80)/i.test(ip)) return true;
  return false;
}

function getClientIp(req) {
  const remoteIp = String(req?.socket?.remoteAddress || '').trim();
  const xffRaw = String(req?.headers?.['x-forwarded-for'] || '');
  if (xffRaw) {
    const parts = xffRaw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (!isPrivateOrLoopbackIp(parts[i])) {
        return parts[i];
      }
    }
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }
  const realIp = String(req?.headers?.['x-real-ip'] || '').trim();
  if (realIp) return realIp;
  return remoteIp || 'local';
}

function checkRateLimit(bucketMap, key, limit = LOGIN_MAX_ATTEMPTS, windowMs = LOGIN_RATE_WINDOW_MS) {
  const now = Date.now();
  if (bucketMap.size > 500) {
    for (const [k, rec] of bucketMap.entries()) {
      if (now - rec.start > windowMs) bucketMap.delete(k);
    }
  }
  const existing = bucketMap.get(key);
  if (!existing || now - existing.start > windowMs) {
    bucketMap.set(key, { count: 1, start: now });
    return true;
  }
  if (existing.count >= limit) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getLocalDateKeyVi(ts = Date.now()) {
  const num = Number(ts) || Date.now();
  return new Date(num + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function mergeLoginDays(existing, incoming) {
  const validPattern = /^\d{4}-\d{2}-\d{2}$/;
  const set = new Set();
  (Array.isArray(existing) ? existing : []).forEach(d => {
    const s = String(d || '').trim();
    if (validPattern.test(s)) set.add(s);
  });
  (Array.isArray(incoming) ? incoming : []).forEach(d => {
    const s = String(d || '').trim();
    if (validPattern.test(s)) set.add(s);
  });
  return Array.from(set).sort().slice(-1500);
}

function recordUserLoginDay(store, user, ts = Date.now()) {
  if (!store || !user || !user.username) return false;
  const target = store.users?.[user.username] || user;
  const dateKey = getLocalDateKeyVi(ts);
  const existing = Array.isArray(target.loginDays) ? target.loginDays : [];
  if (existing.includes(dateKey)) return false;
  target.loginDays = mergeLoginDays(existing, [dateKey]);
  store._localMutated = true;
  return true;
}

function mergeAcknowledgedTitleIds(existing, incoming) {
  if (!Array.isArray(existing) && !Array.isArray(incoming)) return undefined;
  const set = new Set();
  const validId = /^[a-z0-9_@-]{1,64}$/i;
  (Array.isArray(existing) ? existing : []).forEach(id => {
    const clean = String(id || '').trim();
    if (validId.test(clean)) set.add(clean);
  });
  (Array.isArray(incoming) ? incoming : []).forEach(id => {
    const clean = String(id || '').trim();
    if (validId.test(clean)) set.add(clean);
  });
  const arr = Array.from(set);
  return arr.length > 250 ? arr.slice(arr.length - 250) : arr;
}

function parseScheduleTimestampServer(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  const str = String(val).trim();
  if (!str) return null;
  const num = Number(str);
  if (Number.isFinite(num) && num > 0) return num;
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatViDateTimeServer(tsMs) {
  const num = parseScheduleTimestampServer(tsMs);
  if (!num) return '';
  const d = new Date(num + 7 * 60 * 60 * 1000);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function computeTestTimelinessServer(testObj, submittedAtMs) {
  const scheduleMode = ['deadline_lock', 'deadline_track', 'flexible'].includes(testObj?.scheduleMode)
    ? testObj.scheduleMode
    : 'flexible';
  const dueAt = parseScheduleTimestampServer(testObj?.dueAt);
  if (scheduleMode === 'flexible' || !dueAt) {
    return { timelinessStatus: 'flexible', lateByMinutes: 0, dueAtSnapshot: dueAt || null, scheduleModeSnapshot: scheduleMode };
  }
  const diffMs = submittedAtMs - dueAt;
  if (diffMs > 0) {
    return {
      timelinessStatus: 'late',
      lateByMinutes: Math.max(1, Math.round(diffMs / 60_000)),
      dueAtSnapshot: dueAt,
      scheduleModeSnapshot: scheduleMode
    };
  }
  return {
    timelinessStatus: 'on_time',
    lateByMinutes: 0,
    dueAtSnapshot: dueAt,
    scheduleModeSnapshot: scheduleMode
  };
}

function sanitizeUserForViewer(user, viewer) {
  if (!user || typeof user !== 'object') return null;
  if ((user.isSuperAdmin || user.hiddenFromTeacher || user.username === SUPER_ADMIN_USERNAME) && !viewer?.isSuperAdmin) {
    return null;
  }
  const safe = {
    username: user.username,
    name: user.name || user.username,
    role: user.role === 'teacher' ? 'teacher' : 'student',
    targetBand: user.targetBand ?? (user.role === 'teacher' ? 9.0 : 7.5),
    targetListening: user.targetListening ?? null,
    targetReading: user.targetReading ?? null,
    targetWriting: user.targetWriting ?? null,
    targetSpeaking: user.targetSpeaking ?? null,
    studyGoal: user.studyGoal || '',
    joinedDate: user.joinedDate || '',
    avatarUrl: resolveEffectiveUserAvatarUrl(user),
    previousStaticAvatarUrl:
      typeof user.previousStaticAvatarUrl === 'string' && !isAnimatedDataUrl(user.previousStaticAvatarUrl)
        ? user.previousStaticAvatarUrl
        : '',
    profileBannerId: typeof user.profileBannerId === 'string' && user.profileBannerId ? user.profileBannerId : 'ocean',
    profileCoverUrl: resolveEffectiveProfileCoverUrl(user),
    avatarFrameId: resolveEffectiveAvatarFrameId(user),
    isGuest: Boolean(user.isGuest),
    suspended: Boolean(user.suspended),
    suspendedReason: typeof user.suspendedReason === 'string' ? user.suspendedReason : '',
    suspendedAt: Number(user.suspendedAt) || 0,
    suspendedBy: typeof user.suspendedBy === 'string' ? user.suspendedBy : '',
    totalPurchasedExams: getPurchasedExamCount(user),
    equippedTitleId:
      typeof user.equippedTitleId === 'string' && user.equippedTitleId
        ? user.equippedTitleId
        : (user.role === 'teacher' || user.isSuperAdmin || user.username === SUPER_ADMIN_USERNAME)
        ? 'staff_ielts_10'
        : 'newbie',
    showTitleBadge: user.showTitleBadge !== false,
    showExamTierBadge: user.showExamTierBadge !== false,
    grantedTitleIds: Array.isArray(user.grantedTitleIds) ? user.grantedTitleIds.map(String).filter(Boolean) : [],
    purchasedTitleIds: Array.isArray(user.purchasedTitleIds) ? user.purchasedTitleIds.map(String).filter(Boolean) : [],
    purchasedTestIds: Array.isArray(user.purchasedTestIds) ? user.purchasedTestIds.map(String).filter(Boolean) : [],
    purchasedTitleExpiries:
      user.purchasedTitleExpiries && typeof user.purchasedTitleExpiries === 'object'
        ? user.purchasedTitleExpiries
        : {},
    customCoverUnlocked: (() => {
      const coverExp = Number(user.customCoverExpiresAt) || 0;
      if (coverExp > 0) return coverExp > Date.now();
      if (
        Boolean(user.customCoverUnlocked) &&
        Number(user.aieoVipExpiresAt) > 0 &&
        Number(user.aieoVipExpiresAt) <= Date.now() &&
        !Number(user.customCoverUnlockedAt) &&
        !String(user.customCoverUnlockedBy || '').trim()
      ) {
        return false;
      }
      return Boolean(user.customCoverUnlocked);
    })(),
    customCoverUnlockedAt: Number(user.customCoverUnlockedAt) || 0,
    customCoverExpiresAt: Number(user.customCoverExpiresAt) || 0,
    customCoverUnlockedBy: typeof user.customCoverUnlockedBy === 'string' ? user.customCoverUnlockedBy : '',
    coverUnlockRequestedAt: Number(user.coverUnlockRequestedAt) || 0,
    paidTitleRequested: user.paidTitleRequested && typeof user.paidTitleRequested === 'object' ? user.paidTitleRequested : null,
    skillPracticeExpiresAt: Number(user.skillPracticeExpiresAt) || 0,
    aieoVipExpiresAt: Number(user.aieoVipExpiresAt) || 0,
    roomCreateCredits: getFriendRoomTicketCredits(user),
    gachaWishCredits: getGachaWishPurchasedCredits(user),
    starterFirstGameGiftClaimed: Boolean(
      user.starterFirstGameGiftClaimed || user.knightRpgProfile?.firstGameGiftClaimed
    ),
    realExamCredits: getRealExamCredits(user),
    vipRedNameEnabled: (() => {
      const isVip = Number(user.aieoVipExpiresAt) > Date.now();
      const isSa = Boolean(user.isSuperAdmin || user.username === SUPER_ADMIN_USERNAME);
      if (isVip && !user.vipEffectsCustomizedAt) return true;
      return (isVip || isSa) && user.vipRedNameEnabled !== undefined ? Boolean(user.vipRedNameEnabled) : isVip;
    })(),
    vipNameColor: normalizeVipNameColor(user.vipNameColor || 'crimson'),
    vipTagEnabled: (() => {
      const isVip = Number(user.aieoVipExpiresAt) > Date.now();
      const isSa = Boolean(user.isSuperAdmin || user.username === SUPER_ADMIN_USERNAME);
      if (isVip && !user.vipEffectsCustomizedAt) return true;
      return (isVip || isSa) && user.vipTagEnabled !== undefined ? Boolean(user.vipTagEnabled) : isVip;
    })(),
    vipNeonCoverEnabled: (() => {
      const isStaff = isStaffOrAdminUser(user);
      if (!isStaff) return false;
      const isSa = Boolean(user.isSuperAdmin || user.username === SUPER_ADMIN_USERNAME);
      if (user.vipNeonCoverEnabled !== undefined) return Boolean(user.vipNeonCoverEnabled);
      return isSa && Boolean(user.vipRedNameEnabled || user.vipTagEnabled);
    })(),
    vipNeonCoverColor: normalizeVipNeonCoverColor(user.vipNeonCoverColor || 'aurora_rgb'),
    ...(user.vipEffectsCustomizedAt ? { vipEffectsCustomizedAt: Number(user.vipEffectsCustomizedAt) || 0 } : {}),
    subscriptionRequested:
      user.subscriptionRequested && typeof user.subscriptionRequested === 'object' ? user.subscriptionRequested : null,
    loginDays: Array.isArray(user.loginDays) ? user.loginDays : [],
    emailVerified: Boolean(user.email && user.emailVerified),
    maskedEmail: user.email && user.emailVerified ? maskEmailAddress(user.email) : ''
  };
  if (viewer && (viewer.username === user.username || viewer.role === 'teacher')) {
    safe.email = typeof user.email === 'string' ? user.email : '';
  }
  if (viewer && (viewer.username === user.username || viewer.isSuperAdmin)) {
    safe.totalPaidVnd = Math.max(0, Math.round(Number(user.totalPaidVnd) || 0));
    safe.donatedTotalVnd = Math.max(0, Math.round(Number(user.donatedTotalVnd) || 0));
    safe.paidCount = Math.max(0, Math.floor(Number(user.paidCount) || 0));
    safe.lastPaidAt = Number(user.lastPaidAt) || 0;
  }
  if (viewer && viewer.username === user.username && Array.isArray(user.acknowledgedTitleIds)) {
    safe.acknowledgedTitleIds = user.acknowledgedTitleIds;
  }
  if (viewer && viewer.username === user.username) {
    safe.srsVocabCards = normalizeSrsCardsList(user.srsVocabCards || []);
    safe.activeVipDiscountVoucher =
      user.activeVipDiscountVoucher && typeof user.activeVipDiscountVoucher === 'object'
        ? user.activeVipDiscountVoucher
        : null;
  }
  safe.allTimeBestGameScore = Math.max(0, Math.floor(Number(user.allTimeBestGameScore) || 0));
  safe.hasAllTimeGamePerfectRun = Boolean(user.hasAllTimeGamePerfectRun);
  safe.knightPvpProfile = normalizeKnightPvpProfile(user.knightPvpProfile || {});
  const isTargetSuperAdminHeroUnlock = Boolean(
    user.isSuperAdmin || user.username === SUPER_ADMIN_USERNAME
  );
  if (isTargetSuperAdminHeroUnlock || (user.knightRpgProfile && typeof user.knightRpgProfile === 'object')) {
    const baseRpgObj =
      user.knightRpgProfile && typeof user.knightRpgProfile === 'object' ? user.knightRpgProfile : {};
    const sanitizedNonAdminRpg = {
      ...baseRpgObj,
      unlockedSkins: Array.isArray(baseRpgObj.unlockedSkins)
        ? baseRpgObj.unlockedSkins.filter(id => !isAdminOnlyKnightSkin(id))
        : ['knight_arthur'],
      equippedSkin: isAdminOnlyKnightSkin(baseRpgObj.equippedSkin) ? 'knight_arthur' : (baseRpgObj.equippedSkin || 'knight_arthur'),
      equippedCharacterId: isAdminOnlyKnightSkin(baseRpgObj.equippedCharacterId)
        ? 'knight_arthur'
        : (baseRpgObj.equippedCharacterId || (isAdminOnlyKnightSkin(baseRpgObj.equippedSkin) ? 'knight_arthur' : (baseRpgObj.equippedSkin || 'knight_arthur')))
    };
    const effectiveRpgObj = isTargetSuperAdminHeroUnlock
      ? { ...baseRpgObj, unlockedSkins: KNIGHT_CHARACTER_SKINS.map(s => s.id) }
      : sanitizedNonAdminRpg;
    if (viewer && viewer.username === user.username) {
      safe.knightRpgProfile = effectiveRpgObj;
    } else {
      safe.knightRpgProfile = {
        bestScore: Math.max(0, Math.floor(Number(effectiveRpgObj.bestScore) || 0)),
        allTimeBestScore: Math.max(
          Math.floor(Number(effectiveRpgObj.bestScore) || 0),
          Math.floor(Number(effectiveRpgObj.allTimeBestScore) || 0)
        ),
        monstersSlain: Math.max(0, Math.floor(Number(effectiveRpgObj.monstersSlain) || 0)),
        dragonsSlain: Math.max(0, Math.floor(Number(effectiveRpgObj.dragonsSlain) || 0)),
        demonKingsSlain: Math.max(0, Math.floor(Number(effectiveRpgObj.demonKingsSlain) || 0)),
        keysCollected: Math.max(0, Math.floor(Number(effectiveRpgObj.keysCollected) || 0)),
        unlockedSkins: Array.isArray(effectiveRpgObj.unlockedSkins)
          ? effectiveRpgObj.unlockedSkins
          : ['knight_arthur'],
        equippedSkin: String(effectiveRpgObj.equippedSkin || 'knight_arthur'),
        equippedWeapon: String(effectiveRpgObj.equippedWeapon || '')
      };
    }
  }
  if (viewer?.isSuperAdmin && user.isSuperAdmin) {
    safe.isSuperAdmin = true;
    safe.hiddenFromTeacher = true;
  }
  return safe;
}

function stripQuestionSecrets(questions) {
  return questions.map(q => {
    if (!q || typeof q !== 'object') return q;
    const nextQ = { ...q };
    if (nextQ.type === 'mcq') {
      nextQ.requiredSelections = Math.max(
        1,
        Number(q.requiredSelections) || 0,
        getQuestionCorrectAnswers(q).length
      );
    }
    delete nextQ.correctAnswer;
    delete nextQ.correctAnswers;
    delete nextQ.acceptableAnswers;
    delete nextQ.explanation;
    return nextQ;
  });
}

function stripAnswerKeysFromTest(test) {
  if (!test || typeof test !== 'object') return test;
  const clone = { ...test };
  if (clone.listening && Array.isArray(clone.listening.questions)) {
    clone.listening = {
      ...clone.listening,
      questions: stripQuestionSecrets(clone.listening.questions)
    };
  }
  if (clone.reading && Array.isArray(clone.reading.questions)) {
    clone.reading = {
      ...clone.reading,
      questions: stripQuestionSecrets(clone.reading.questions)
    };
  }
  if (clone.writing) {
    clone.writing = {
      ...clone.writing,
      task1: clone.writing.task1 ? { ...clone.writing.task1, modelAnswer: '' } : undefined,
      task2: clone.writing.task2 ? { ...clone.writing.task2, modelAnswer: '' } : undefined
    };
  }
  if (clone.speaking && typeof clone.speaking === 'object') {
    const rawPass = String(clone.speaking.roomPassword || '').trim();
    clone.speaking = {
      ...clone.speaking,
      roomPassword: '',
      hasRoomPassword: Boolean(clone.speaking.hasRoomPassword || rawPass.length > 0)
    };
  }
  return clone;
}

const EXAM_PASSWORD_UNLOCK_TTL_MS = 24 * 60 * 60 * 1000;

function hasViewerUnlockedExamPassword(store, username, testId, nowMs = Date.now()) {
  if (!username || !testId) return false;
  const unlockKey = `${username}::${testId}`;
  if (store._unlockedExamRooms?.has(unlockKey)) return true;
  const persistedTs = Number(store.unlockedExamRooms?.[unlockKey] || 0);
  return persistedTs > 0 && nowMs - persistedTs <= EXAM_PASSWORD_UNLOCK_TTL_MS;
}

function hasViewerUnlockedSpeakingPassword(store, username, testId, nowMs = Date.now()) {
  if (!username || !testId) return false;
  const unlockKey = `${username}::${testId}`;
  if (store._unlockedSpeakingRooms?.has(unlockKey)) return true;
  const persistedTs = Number(store.unlockedSpeakingRooms?.[unlockKey] || 0);
  return persistedTs > 0 && nowMs - persistedTs <= EXAM_PASSWORD_UNLOCK_TTL_MS;
}

function isTestLockedForViewer(store, viewer, test, submittedTestIds = null, nowMs = Date.now()) {
  if (!test || typeof test !== 'object') return true;
  if (!viewer) return true;
  if (viewer.role === 'teacher' || viewer.isSuperAdmin) return false;
  // Students who already submitted an attempt can always view ResultView for that test
  if (submittedTestIds && test.id && submittedTestIds.has(test.id)) return false;

  const viewerRecord = store.users?.[viewer.username] || viewer;
  if (getTestPurchasePriceVnd(test, store.paymentConfig) > 0 && !hasTestPurchaseAccess(viewerRecord, test)) {
    return true;
  }

  const examPass = test.focusSkill !== 'speaking' ? String(test.examPassword || '').trim() : '';
  if (examPass && !hasViewerUnlockedExamPassword(store, viewer.username, test.id, nowMs)) {
    return true;
  }

  const spRoomPass = String(test.speaking?.roomPassword || test.examPassword || '').trim();
  const isSpExamRoom =
    test.testMode === 'single_skill' &&
    test.focusSkill === 'speaking' &&
    (test.speaking?.speakingTrack === 'exam_room' || Boolean(spRoomPass));
  if (isSpExamRoom && spRoomPass && !hasViewerUnlockedSpeakingPassword(store, viewer.username, test.id, nowMs)) {
    return true;
  }

  return false;
}

function redactLockedTestContent(test) {
  if (!test || typeof test !== 'object') return test;
  const rawExamPass = String(test.examPassword || '').trim();
  const hasExamPassword = Boolean(test.hasExamPassword || rawExamPass.length > 0);
  const listeningQCount = Array.isArray(test.listening?.questions) ? test.listening.questions.length : 0;
  const listeningTrackCount = Array.isArray(test.listening?.tracks) && test.listening.tracks.length > 0
    ? test.listening.tracks.length
    : (test.listening ? 1 : 0);
  const readingQCount = Array.isArray(test.reading?.questions) ? test.reading.questions.length : 0;
  const readingPassageCount = Array.isArray(test.reading?.passages) && test.reading.passages.length > 0
    ? test.reading.passages.length
    : (test.reading ? 1 : 0);

  const clone = { ...test };
  clone.contentLocked = true;
  clone.examPassword = '';
  clone.hasExamPassword = hasExamPassword;

  if (clone.listening && typeof clone.listening === 'object') {
    clone.listening = {
      tracks: [],
      questions: [],
      questionCount: listeningQCount,
      trackCount: listeningTrackCount,
      audioUrl: '',
      audioFileName: '',
      imageUrl: '',
      imageFileName: '',
      contextText: '',
      clozeText: '',
      transcript: ''
    };
  }
  if (clone.reading && typeof clone.reading === 'object') {
    clone.reading = {
      passages: [],
      questions: [],
      questionCount: readingQCount,
      passageCount: readingPassageCount,
      passageTitle: '',
      passageText: '',
      clozeText: '',
      imageUrl: '',
      imageFileName: ''
    };
  }
  if (clone.writing && typeof clone.writing === 'object') {
    clone.writing = {
      task1: { prompt: '', imageUrl: '', imageFileName: '', modelAnswer: '' },
      task2: { prompt: '', modelAnswer: '' }
    };
  }
  if (clone.speaking && typeof clone.speaking === 'object') {
    const sp = clone.speaking;
    const rawSpPass = String(sp.roomPassword || '').trim();
    clone.speaking = {
      speakingTrack: sp.speakingTrack || 'general',
      dailyDate: sp.dailyDate || '',
      dailyMandatory: sp.dailyMandatory !== false,
      roomPassword: '',
      hasRoomPassword: Boolean(sp.hasRoomPassword || rawSpPass.length > 0),
      hashtags: Array.isArray(sp.hashtags) ? sp.hashtags : [],
      disableAiTts: Boolean(sp.disableAiTts),
      hidePromptTextWhenAudio: Boolean(sp.hidePromptTextWhenAudio),
      isForecast: Boolean(sp.isForecast),
      autoAiGrade: sp.autoAiGrade !== false,
      part1SpeakSec: sp.part1SpeakSec || 45,
      part2PrepSec: sp.part2PrepSec || 60,
      part2SpeakSec: sp.part2SpeakSec || 120,
      part3SpeakSec: sp.part3SpeakSec || 60,
      examinerScripts: {
        enabled: sp.examinerScripts?.enabled !== false,
        part1Intro: '',
        part1TopicBridge: '',
        part2Intro: '',
        part2StartSpeaking: '',
        part3Intro: ''
      },
      part1: { enabled: sp.part1?.enabled !== false, topic: '', questions: [] },
      part2: { enabled: sp.part2?.enabled !== false, title: '', cueCardPrompt: '', bullets: [], followUpQuestion: '' },
      part3: { enabled: sp.part3?.enabled !== false, topic: '', questions: [] }
    };
  }
  return clone;
}

function sanitizeTestForStudentOrGuestViewer(
  store,
  viewer,
  test,
  submittedTestIds = null,
  attachStatsFn = t => t,
  nowMs = Date.now()
) {
  if (!test || typeof test !== 'object') return test;
  if (isTestLockedForViewer(store, viewer, test, submittedTestIds, nowMs)) {
    return attachStatsFn(redactLockedTestContent(test));
  }
  const canSeeKeys = Boolean(test.allowViewAnswers) && Boolean(submittedTestIds?.has(test.id));
  const safeTest = canSeeKeys ? { ...test } : stripAnswerKeysFromTest(test);
  const rawExamPass = String(safeTest.examPassword || '').trim();
  const sanitizedExamTest = attachStatsFn({
    ...safeTest,
    contentLocked: false,
    examPassword: '',
    hasExamPassword: Boolean(safeTest.hasExamPassword || rawExamPass.length > 0)
  });
  if (sanitizedExamTest?.speaking && typeof sanitizedExamTest.speaking === 'object') {
    const rawPass = String(sanitizedExamTest.speaking.roomPassword || '').trim();
    return {
      ...sanitizedExamTest,
      speaking: {
        ...sanitizedExamTest.speaking,
        roomPassword: '',
        hasRoomPassword: Boolean(sanitizedExamTest.speaking.hasRoomPassword || rawPass.length > 0)
      }
    };
  }
  return sanitizedExamTest;
}

function findTestsReferencingMediaPath(store, mediaPathNeedle = '') {
  if (!mediaPathNeedle || !Array.isArray(store.tests)) return [];
  return store.tests.filter(t => {
    if (!t || typeof t !== 'object') return false;
    if (String(t.listening?.imageUrl || '').includes(mediaPathNeedle)) return true;
    if (
      Array.isArray(t.listening?.tracks) &&
      t.listening.tracks.some(tr => String(tr?.imageUrl || '').includes(mediaPathNeedle))
    ) {
      return true;
    }
    if (
      Array.isArray(t.listening?.questions) &&
      t.listening.questions.some(q => String(q?.imageUrl || '').includes(mediaPathNeedle))
    ) {
      return true;
    }
    if (String(t.reading?.imageUrl || '').includes(mediaPathNeedle)) return true;
    if (
      Array.isArray(t.reading?.passages) &&
      t.reading.passages.some(p => String(p?.imageUrl || '').includes(mediaPathNeedle))
    ) {
      return true;
    }
    if (
      Array.isArray(t.reading?.questions) &&
      t.reading.questions.some(q => String(q?.imageUrl || '').includes(mediaPathNeedle))
    ) {
      return true;
    }
    if (String(t.writing?.task1?.imageUrl || '').includes(mediaPathNeedle)) return true;
    if (String(t.writing?.task2?.imageUrl || '').includes(mediaPathNeedle)) return true;
    if (String(t.speaking?.imageUrl || '').includes(mediaPathNeedle)) return true;
    if (String(t.speaking?.part2?.imageUrl || '').includes(mediaPathNeedle)) return true;
    return false;
  });
}

function isAttemptApprovedForStudentViewer(att) {
  if (!att || typeof att !== 'object') return false;
  if (att.teacherGraded) return true;
  return att.testMode === 'single_skill' && (att.focusSkill === 'listening' || att.focusSkill === 'reading');
}

function stripSpeakingRecordingEvaluationFields(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  return {
    questionId: String(rec.questionId || ''),
    part: Number(rec.part) || 1,
    topic: String(rec.topic || '').slice(0, 200),
    prompt: String(rec.prompt || '').slice(0, 600),
    audioId: typeof rec.audioId === 'string' ? rec.audioId.slice(0, 180) : '',
    audioUrl: typeof rec.audioUrl === 'string' ? rec.audioUrl.slice(0, 300) : '',
    mimeType: typeof rec.mimeType === 'string' ? rec.mimeType.slice(0, 80) : 'audio/webm',
    sizeBytes: Math.max(0, Math.round(Number(rec.sizeBytes) || 0)),
    durationSec: Math.max(0, Math.round(Number(rec.durationSec) || 0)),
    transcript: String(rec.transcript || rec.clientTranscript || '').slice(0, 4000),
    clientTranscript: String(rec.clientTranscript || '').slice(0, 4000),
    band: null,
    criteria: null,
    fluencyMetrics: null,
    feedback: '',
    grammarVocabularyFixes: [],
    vocabularyUpgrades: [],
    upgradedSample: ''
  };
}

const ATTEMPT_QTYPE_BREAKDOWN_CACHE = new WeakMap();

function resolveAttemptQuestionTypeBreakdownCached(att, testById = null) {
  if (!att || typeof att !== 'object') return null;
  const test = testById && att.testId ? testById.get(att.testId) : null;
  if (!test) {
    return att.questionTypeBreakdown && typeof att.questionTypeBreakdown === 'object'
      ? att.questionTypeBreakdown
      : null;
  }
  const stamp = `${test.id || ''}:${test.updatedAt || ''}:${test.listening?.questions?.length || 0}:${test.reading?.questions?.length || 0}`;
  const cached = ATTEMPT_QTYPE_BREAKDOWN_CACHE.get(att);
  if (cached && cached.stamp === stamp) {
    return cached.value;
  }
  const computed = computeAttemptQuestionTypeBreakdown(test, att);
  const value = computed || (att.questionTypeBreakdown && typeof att.questionTypeBreakdown === 'object' ? att.questionTypeBreakdown : null);
  ATTEMPT_QTYPE_BREAKDOWN_CACHE.set(att, { stamp, value });
  return value;
}

function sanitizeAttemptForStudentViewer(att, testById = null) {
  if (!att || typeof att !== 'object') return att;
  const qTypeBreakdown = resolveAttemptQuestionTypeBreakdownCached(att, testById);
  if (isAttemptApprovedForStudentViewer(att)) {
    const clean = {
      ...att,
      ...(qTypeBreakdown ? { questionTypeBreakdown: qTypeBreakdown } : {})
    };
    delete clean.aiDraftBand;
    delete clean.aiDraftFeedback;
    return clean;
  }
  const baseScores = att.scores && typeof att.scores === 'object' ? { ...att.scores } : {};
  const sanitizedScores = {
    ...baseScores,
    ...(baseScores.writing !== undefined
      ? { writing: { task1Band: null, task2Band: null, overallBand: null } }
      : {}),
    ...(baseScores.speaking !== undefined
      ? { speaking: { band: null, criteria: null } }
      : {})
  };
  const sanitizedRecordings = Array.isArray(att.speakingRecordings)
    ? att.speakingRecordings.map(stripSpeakingRecordingEvaluationFields)
    : att.speakingRecordings;
  const result = {
    ...att,
    ...(qTypeBreakdown ? { questionTypeBreakdown: qTypeBreakdown } : {}),
    teacherGraded: false,
    aiGraded: false,
    overallBand: null,
    teacherFeedback: '',
    aiDetails: null,
    speakingAiDetails: null,
    aiSpeakingDetail: null,
    scores: sanitizedScores,
    ...(sanitizedRecordings !== undefined ? { speakingRecordings: sanitizedRecordings } : {})
  };
  delete result.aiDraftBand;
  delete result.aiDraftFeedback;
  delete result.teacherOverride;
  delete result.teacherOverrideNote;
  delete result.aiOriginalScores;
  delete result.inlineAnnotations;
  return result;
}

function sanitizeAttemptForPeer(att, testById = null) {
  if (!att || typeof att !== 'object') return att;
  const approved = isAttemptApprovedForStudentViewer(att);
  const qTypeBreakdown = approved ? resolveAttemptQuestionTypeBreakdownCached(att, testById) : null;
  return {
    id: att.id,
    testId: att.testId,
    testTitle: att.testTitle,
    testMode: att.testMode,
    focusSkill: att.focusSkill,
    dailySubCategory: att.dailySubCategory || '',
    speakingPartMode: att.speakingPartMode,
    studentId: att.studentId,
    studentName: att.studentName,
    startedAt: att.startedAt || '',
    submittedAt: att.submittedAt,
    submittedAtMs: Number(att.submittedAtMs) || 0,
    durationSeconds: Number(att.durationSeconds) || 0,
    timelinessStatus: att.timelinessStatus || 'flexible',
    lateByMinutes: Number(att.lateByMinutes) || 0,
    teacherGraded: Boolean(att.teacherGraded),
    aiGraded: approved ? Boolean(att.aiGraded) : false,
    overallBand: approved ? (att.overallBand ?? null) : null,
    scores: approved ? (att.scores || {}) : {},
    ...(qTypeBreakdown ? { questionTypeBreakdown: qTypeBreakdown } : {})
  };
}

function calculateAutoBandServer(raw, total, skill = 'reading') {
  const cleanTotal = Number(total);
  const cleanRaw = Number(raw);
  if (!Number.isFinite(cleanTotal) || cleanTotal <= 0 || !Number.isFinite(cleanRaw) || cleanRaw <= 0) {
    return 0;
  }
  const equiv40 = (Math.min(cleanRaw, cleanTotal) / cleanTotal) * 40 + 1e-9;
  const table = skill === 'listening' ? LISTENING_40_THRESHOLDS : ACADEMIC_READING_40_THRESHOLDS;
  for (const [minRaw, band] of table) {
    if (equiv40 >= minRaw) return band;
  }
  return 1.0;
}

function roundIeltsBandServer(score) {
  const num = Number(score);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(9.0, Math.round((num + 1e-9) * 2) / 2);
}

function evaluateObjectiveScoresForAttempt(test, answers = {}) {
  if (!test || typeof test !== 'object') return null;
  const cfgMode = test.testMode === 'single_skill' ? 'single_skill' : 'full_exam';
  const focusSkill = cfgMode === 'single_skill' ? (test.focusSkill || 'reading') : null;
  const scores = {};

  if (cfgMode !== 'single_skill' || focusSkill === 'listening') {
    const qs = dedupeCrossScopeGhostQuestions(
      Array.isArray(test.listening?.questions) ? test.listening.questions : [],
      'trackIdx'
    );
    const raw = qs.reduce((acc, q) => acc + getObjectiveAnswerScore(q, answers?.[q.id], answers), 0);
    const total = qs.reduce((acc, q) => acc + getObjectiveAnswerMaxScore(q), 0);
    scores.listening = {
      raw,
      total,
      band: calculateAutoBandServer(raw, total, 'listening')
    };
  }

  const isDailyReading = cfgMode === 'single_skill' && focusSkill === 'reading';
  if (cfgMode !== 'single_skill' || focusSkill === 'reading') {
    const qs = dedupeCrossScopeGhostQuestions(
      Array.isArray(test.reading?.questions) ? test.reading.questions : [],
      'passageIdx'
    );
    const raw = qs.reduce((acc, q) => acc + getObjectiveAnswerScore(q, answers?.[q.id], answers), 0);
    const total = qs.reduce((acc, q) => acc + getObjectiveAnswerMaxScore(q), 0);
    scores.reading = {
      raw,
      total,
      band: isDailyReading ? null : calculateAutoBandServer(raw, total, 'reading')
    };
  }

  let overallBand = null;
  let teacherGraded = false;
  if (cfgMode === 'single_skill' && focusSkill === 'listening') {
    overallBand = scores.listening?.band ?? 0;
    teacherGraded = true;
  } else if (isDailyReading) {
    // Daily Reading (bài lẻ 1 passage) KHÔNG quy đổi sang Band — chỉ lưu raw/total câu
    overallBand = null;
    teacherGraded = true;
  } else if (cfgMode !== 'single_skill') {
    teacherGraded = false;
    overallBand = null;
  }

  const questionTypeBreakdown = computeAttemptQuestionTypeBreakdown(test, {
    testMode: cfgMode,
    focusSkill,
    answers
  });

  return { scores, overallBand, teacherGraded, questionTypeBreakdown, roundIeltsBandServer };
}

function hasAnyObjectiveAnswersMap(answers = {}) {
  if (!answers || typeof answers !== 'object') return false;
  return Object.entries(answers).some(([key, val]) => {
    if (key === 'w1' || key === 'w2') return false;
    if (Array.isArray(val)) return val.some(item => String(item ?? '').trim().length > 0);
    return String(val ?? '').trim().length > 0;
  });
}

function reconcileAttemptObjectiveScores(attempt, test, { onlyWhenStaleRepair = false } = {}) {
  if (!attempt || typeof attempt !== 'object' || !test || typeof test !== 'object') {
    return { attempt, changed: false };
  }
  if (attempt.manualObjectiveOverride) {
    return { attempt, changed: false };
  }
  const evalRes = evaluateObjectiveScoresForAttempt(test, attempt.answers || {});
  if (!evalRes) return { attempt, changed: false };

  const cfgMode =
    test.testMode === 'single_skill'
      ? 'single_skill'
      : attempt.testMode === 'single_skill'
      ? 'single_skill'
      : 'full_exam';
  const focusSkill =
    cfgMode === 'single_skill'
      ? (test.focusSkill || attempt.focusSkill || 'reading')
      : null;
  const hasListening = cfgMode !== 'single_skill' || focusSkill === 'listening';
  const hasReading = cfgMode !== 'single_skill' || focusSkill === 'reading';
  if (!hasListening && !hasReading) {
    return { attempt, changed: false };
  }

  const prevScores = attempt.scores && typeof attempt.scores === 'object' ? attempt.scores : {};
  const nextScores = { ...prevScores };
  const hasRecordedObjectiveAnswers = hasAnyObjectiveAnswersMap(attempt.answers);
  let scoresChanged = false;

  const maybeUpdateSkill = (skillKey) => {
    const evaluated = evalRes.scores?.[skillKey];
    if (!evaluated) return;
    const prev = prevScores[skillKey];
    const prevRaw = Number.isFinite(Number(prev?.raw)) ? Number(prev.raw) : -1;
    const prevTotal = Number.isFinite(Number(prev?.total)) ? Number(prev.total) : -1;
    const prevBand = typeof prev?.band === 'number' && Number.isFinite(prev.band) ? prev.band : null;

    // Never wipe pre-seeded/imported historical attempts that have a score but no per-question answers map
    if (!hasRecordedObjectiveAnswers && prevRaw > 0 && evaluated.raw === 0) {
      return;
    }

    if (onlyWhenStaleRepair) {
      const shouldRepair =
        !prev ||
        evaluated.raw > prevRaw ||
        (hasRecordedObjectiveAnswers && evaluated.total !== prevTotal) ||
        (evaluated.raw === prevRaw && (evaluated.total !== prevTotal || evaluated.band !== prevBand));
      if (!shouldRepair) return;
    }

    if (prevRaw !== evaluated.raw || prevTotal !== evaluated.total || prevBand !== evaluated.band) {
      nextScores[skillKey] = {
        ...(prev && typeof prev === 'object' ? prev : {}),
        raw: evaluated.raw,
        total: evaluated.total,
        band: evaluated.band
      };
      scoresChanged = true;
    }
  };

  if (hasListening) maybeUpdateSkill('listening');
  if (hasReading) maybeUpdateSkill('reading');

  let nextOverallBand = attempt.overallBand;
  let nextTeacherGraded = Boolean(attempt.teacherGraded);
  if (cfgMode === 'single_skill' && focusSkill === 'listening') {
    const skillBand = nextScores.listening?.band ?? 0;
    if (!onlyWhenStaleRepair || scoresChanged || nextOverallBand !== skillBand || !nextTeacherGraded) {
      nextOverallBand = skillBand;
      nextTeacherGraded = true;
    }
  } else if (cfgMode === 'single_skill' && focusSkill === 'reading') {
    if (nextScores.reading && nextScores.reading.band !== null) {
      nextScores.reading = {
        ...nextScores.reading,
        band: null
      };
      scoresChanged = true;
    }
    if (!onlyWhenStaleRepair || scoresChanged || nextOverallBand !== null || !nextTeacherGraded) {
      nextOverallBand = null;
      nextTeacherGraded = true;
    }
  } else if (cfgMode !== 'single_skill' && nextTeacherGraded && scoresChanged) {
    const skillBands = [];
    if (typeof nextScores.listening?.band === 'number') skillBands.push(nextScores.listening.band);
    if (typeof nextScores.reading?.band === 'number') skillBands.push(nextScores.reading.band);
    if (typeof nextScores.writing?.overallBand === 'number') skillBands.push(nextScores.writing.overallBand);
    if (typeof nextScores.speaking?.band === 'number') skillBands.push(nextScores.speaking.band);
    if (skillBands.length > 0) {
      nextOverallBand = calculateOverallIeltsBand(skillBands);
    }
  }

  const metaChanged =
    nextOverallBand !== attempt.overallBand ||
    nextTeacherGraded !== Boolean(attempt.teacherGraded);

  if (!scoresChanged && !metaChanged) {
    return { attempt, changed: false };
  }

  return {
    attempt: {
      ...attempt,
      scores: nextScores,
      overallBand: nextOverallBand,
      teacherGraded: nextTeacherGraded,
      ...(evalRes.questionTypeBreakdown ? { questionTypeBreakdown: evalRes.questionTypeBreakdown } : {})
    },
    changed: true
  };
}

function reconcileTestAttemptsObjectiveScores(store, test, { onlyWhenStaleRepair = false } = {}) {
  if (!store || !Array.isArray(store.attempts) || !test?.id) return false;
  let anyChanged = false;
  const nextAttempts = store.attempts.map(att => {
    if (!att || att.testId !== test.id) return att;
    const res = reconcileAttemptObjectiveScores(att, test, { onlyWhenStaleRepair });
    if (res.changed) {
      anyChanged = true;
      return res.attempt;
    }
    return att;
  });
  if (anyChanged) {
    store.attempts = nextAttempts;
  }
  return anyChanged;
}

function reconcileAllStaleAttemptsInStore(store) {
  if (!store || !Array.isArray(store.attempts) || !Array.isArray(store.tests)) return false;
  const testMap = new Map(store.tests.filter(t => t?.id).map(t => [t.id, t]));
  let anyChanged = false;
  const nextAttempts = store.attempts.map(att => {
    if (!att?.testId) return att;
    const linkedTest = testMap.get(att.testId);
    if (!linkedTest) return att;
    const res = reconcileAttemptObjectiveScores(att, linkedTest, { onlyWhenStaleRepair: true });
    if (res.changed) {
      anyChanged = true;
      return res.attempt;
    }
    return att;
  });
  if (anyChanged) {
    store.attempts = nextAttempts;
  }
  return anyChanged;
}

function getServerChatMsgTs(msg) {
  const rawTs = Number(msg?.createdAt ?? msg?.id);
  return Number.isFinite(rawTs) && rawTs > 1_000_000_000_000 ? rawTs : 0;
}

export function pruneServerRoomChat(raw = {}, now = Date.now()) {
  const baseChats = Array.isArray(raw?.chatMessages) ? raw.chatMessages : [];
  const baseLobby = raw?.lobbyPlayers && typeof raw.lobbyPlayers === 'object' ? { ...raw.lobbyPlayers } : {};

  if (baseChats.length === 0) {
    return { chatMessages: [], chatCycleStartedAt: null, lobbyPlayers: baseLobby };
  }

  let cycleStart = Number(raw?.chatCycleStartedAt);
  if (!Number.isFinite(cycleStart) || cycleStart <= 1_000_000_000_000) {
    const oldestTs = baseChats.map(getServerChatMsgTs).find(ts => ts > 0);
    cycleStart = oldestTs || now;
  }

  const clearLobbyChatBubbles = (playersMap) => {
    const next = {};
    Object.entries(playersMap).forEach(([uname, p]) => {
      if (!p) return;
      next[uname] = (p.chat || p.chatAt) ? { ...p, chat: '', chatAt: null } : p;
    });
    return next;
  };

  if (now - cycleStart >= LOBBY_CHAT_RESET_MS) {
    return {
      chatMessages: [],
      chatCycleStartedAt: null,
      lobbyPlayers: clearLobbyChatBubbles(baseLobby)
    };
  }

  const validChats = baseChats
    .filter(msg => {
      const ts = getServerChatMsgTs(msg);
      return ts === 0 || now - ts < LOBBY_CHAT_RESET_MS;
    })
    .slice(-50);

  if (validChats.length === 0) {
    return {
      chatMessages: [],
      chatCycleStartedAt: null,
      lobbyPlayers: clearLobbyChatBubbles(baseLobby)
    };
  }

  return {
    chatMessages: validChats,
    chatCycleStartedAt: cycleStart,
    lobbyPlayers: baseLobby
  };
}

export function normalizeServerRoom(raw = {}, pinKey = '', now = Date.now()) {
  const pin = String(raw?.pin || pinKey || '').trim();
  const prunedChat = pruneServerRoomChat(raw, now);
  const rawRoundSize = Number(raw?.roundSize);
  const rawMaxPlayers = Number(raw?.maxPlayers);
  const maxPlayers = Number.isFinite(rawMaxPlayers) && rawMaxPlayers >= 2
    ? Math.min(30, Math.round(rawMaxPlayers))
    : 30;
  const rawTeamCount = Number(raw?.teamCount);
  const teamCount = [2, 3, 4].includes(Math.round(rawTeamCount)) ? Math.round(rawTeamCount) : 0;
  return {
    pin,
    name: raw?.name || `Phòng Từ Vựng #${pin || '686868'}`,
    pass: raw?.pass ?? 'ielts',
    teacher: raw?.teacher || 'teacher_ielts',
    roomMode: raw?.roomMode === 'friend_vip' ? 'friend_vip' : 'teacher_live',
    hostUsername: String(raw?.hostUsername || ''),
    hostName: String(raw?.hostName || ''),
    status: raw?.status === 'PLAYING' || raw?.status === 'ENDED' ? raw.status : 'LOBBY',
    maxPlayers,
    teamCount,
    roundSize: Number.isFinite(rawRoundSize) && rawRoundSize >= 1 ? Math.min(200, Math.round(rawRoundSize)) : 4,
    selectedWords: Array.isArray(raw?.selectedWords)
      ? raw.selectedWords.map(w => String(w || '').trim().toUpperCase()).filter(Boolean).slice(0, 200)
      : [],
    speedMode: ['relaxed', 'normal', 'turbo'].includes(raw?.speedMode) ? raw.speedMode : 'normal',
    shufflePerPlayer: Boolean(raw?.shufflePerPlayer),
    startedAt: raw?.startedAt || null,
    lobbyPlayers: prunedChat.lobbyPlayers,
    liveMatch: raw?.liveMatch && typeof raw.liveMatch === 'object' ? { ...raw.liveMatch } : {},
    questionSolves: raw?.questionSolves && typeof raw.questionSolves === 'object' ? { ...raw.questionSolves } : {},
    chatMessages: prunedChat.chatMessages,
    chatCycleStartedAt: prunedChat.chatCycleStartedAt,
    rawVocab: typeof raw?.rawVocab === 'string' ? raw.rawVocab : '',
    players: raw?.players && typeof raw.players === 'object' ? { ...raw.players } : {},
    invitedUsernames: Array.isArray(raw?.invitedUsernames)
      ? Array.from(new Set(raw.invitedUsernames.map(u => String(u || '').trim().toLowerCase()).filter(Boolean))).slice(-200)
      : [],
    invitedClassIds: Array.isArray(raw?.invitedClassIds)
      ? Array.from(new Set(raw.invitedClassIds.map(id => String(id || '').trim()).filter(Boolean))).slice(-40)
      : [],
    inviteTokens: Array.isArray(raw?.inviteTokens)
      ? (() => {
          const seen = new Map();
          for (const item of raw.inviteTokens) {
            if (typeof item === 'string') {
              const tok = item.trim();
              if (tok) seen.set(tok, { token: tok, usernames: [], classIds: [], legacy: true });
            } else if (item && typeof item === 'object') {
              const tok = String(item.token || '').trim();
              if (!tok) continue;
              const usernames = Array.isArray(item.usernames)
                ? Array.from(new Set(item.usernames.map(u => String(u || '').trim().toLowerCase()).filter(Boolean))).slice(0, 200)
                : [];
              const classIds = Array.isArray(item.classIds)
                ? Array.from(new Set(item.classIds.map(c => String(c || '').trim()).filter(Boolean))).slice(0, 40)
                : [];
              seen.set(tok, {
                token: tok,
                usernames,
                classIds,
                scope: item.scope === 'all' ? 'all' : 'targeted',
                ...(item.legacy ? { legacy: true } : {})
              });
            }
          }
          return Array.from(seen.values()).slice(-30);
        })()
      : []
  };
}

function appendBoundRoomInviteToken(normRoom, token, { usernames = [], classIds = [] } = {}) {
  const cleanTok = String(token || '').trim();
  if (!cleanTok) return;
  const cleanU = Array.from(new Set((usernames || []).map(u => String(u || '').trim().toLowerCase()).filter(Boolean))).slice(0, 200);
  const cleanC = Array.from(new Set((classIds || []).map(c => String(c || '').trim()).filter(Boolean))).slice(0, 40);
  const existing = Array.isArray(normRoom.inviteTokens) ? normRoom.inviteTokens : [];
  const filtered = existing.filter(entry => {
    const t = typeof entry === 'string' ? entry.trim() : String(entry?.token || '').trim();
    return t && t !== cleanTok;
  });
  filtered.push({
    token: cleanTok,
    usernames: cleanU,
    classIds: cleanC,
    scope: cleanU.length === 0 && cleanC.length === 0 ? 'all' : 'targeted'
  });
  normRoom.inviteTokens = filtered.slice(-30);
}

function isStudentInvitedToRoom(normRoom, viewer, store, inviteToken = '') {
  if (!normRoom || !viewer?.username) return false;
  const viewerLower = String(viewer.username).trim().toLowerCase();
  const viewerClassSet = store ? getViewerClassIdSet(store, viewer.username) : new Set();

  if (Array.isArray(normRoom.invitedUsernames) && normRoom.invitedUsernames.includes(viewerLower)) {
    return true;
  }
  if (Array.isArray(normRoom.invitedClassIds) && normRoom.invitedClassIds.length > 0) {
    if (normRoom.invitedClassIds.some(cid => viewerClassSet.has(cid))) {
      return true;
    }
  }

  const cleanToken = String(inviteToken || '').trim();
  if (cleanToken && Array.isArray(normRoom.inviteTokens)) {
    const matched = normRoom.inviteTokens.find(entry => {
      const t = typeof entry === 'string' ? entry.trim() : String(entry?.token || '').trim();
      return t === cleanToken;
    });
    if (matched) {
      if (typeof matched === 'string' || matched.legacy) {
        // Legacy unbound token only works if the room had no targeted invite restriction
        const hasSpecificTargets =
          (Array.isArray(normRoom.invitedUsernames) && normRoom.invitedUsernames.length > 0) ||
          (Array.isArray(normRoom.invitedClassIds) && normRoom.invitedClassIds.length > 0);
        if (!hasSpecificTargets) return true;
        return false;
      }
      if (matched.scope === 'all') return true;
      if (Array.isArray(matched.usernames) && matched.usernames.includes(viewerLower)) return true;
      if (Array.isArray(matched.classIds) && matched.classIds.some(cid => viewerClassSet.has(cid))) return true;
    }
  }
  return false;
}

function pruneExpiredStoreChats(store, now = Date.now()) {
  let prunedAny = false;
  Object.entries(store.rooms || {}).forEach(([pin, r]) => {
    const prevLen = Array.isArray(r?.chatMessages) ? r.chatMessages.length : 0;
    const normalized = normalizeServerRoom(r, pin, now);
    if (
      normalized.chatMessages.length !== prevLen ||
      normalized.chatCycleStartedAt !== (r?.chatCycleStartedAt ?? null)
    ) {
      store.rooms[pin] = normalized;
      prunedAny = true;
    }
  });
  if (prunedAny) {
    store.version += 1;
  }
  return prunedAny;
}

function removeUserFromGameRooms(store, username = '') {
  const uname = String(username || '').trim();
  if (!uname || !store?.rooms || typeof store.rooms !== 'object') return false;
  let changed = false;
  Object.entries(store.rooms).forEach(([pin, r]) => {
    if (!r || typeof r !== 'object') return;
    let roomChanged = false;
    const nextLobby = r.lobbyPlayers && typeof r.lobbyPlayers === 'object' ? { ...r.lobbyPlayers } : {};
    if (Object.prototype.hasOwnProperty.call(nextLobby, uname)) {
      delete nextLobby[uname];
      roomChanged = true;
    }
    const nextLiveMatch = r.liveMatch && typeof r.liveMatch === 'object' ? { ...r.liveMatch } : {};
    if (r.status === 'LOBBY' && Object.prototype.hasOwnProperty.call(nextLiveMatch, uname)) {
      delete nextLiveMatch[uname];
      roomChanged = true;
    }
    if (roomChanged) {
      store.rooms[pin] = normalizeServerRoom({ ...r, lobbyPlayers: nextLobby, liveMatch: nextLiveMatch }, pin);
      changed = true;
    }
  });
  return changed;
}

function cloneSeedData(value) {
  return JSON.parse(JSON.stringify(value));
}

function seedCanonicalDefaults(store) {
  const allCanonicalTests = cloneSeedData(DEFAULT_TESTS);
  const canonicalTestIds = new Set(allCanonicalTests.map(test => test?.id).filter(Boolean));
  const deletedTestIds = new Set(Array.isArray(store.deletedTestIds) ? store.deletedTestIds : []);
  const canonicalTests = allCanonicalTests.filter(test => !deletedTestIds.has(test?.id));
  const customTests = (Array.isArray(store.tests) ? store.tests : [])
    .filter(test => test?.id && !canonicalTestIds.has(test.id));
  const currentRooms = store.rooms && typeof store.rooms === 'object' ? store.rooms : {};
  const customRooms = Object.fromEntries(
    Object.entries(currentRooms).filter(([pin]) => !Object.prototype.hasOwnProperty.call(DEFAULT_ROOMS, pin))
  );

  store.tests = [...canonicalTests, ...customTests];
  store.seededTags = {
    ...(store.seededTags && typeof store.seededTags === 'object' ? store.seededTags : {}),
    ...Object.fromEntries(allCanonicalTests.filter(test => test?.seedTag).map(test => [test.seedTag, true]))
  };
  store.rooms = { ...cloneSeedData(DEFAULT_ROOMS), ...customRooms };
  if (!Array.isArray(store.attempts)) store.attempts = cloneSeedData(DEFAULT_ATTEMPTS);
  if (!store.teacherNotes || typeof store.teacherNotes !== 'object') {
    store.teacherNotes = cloneSeedData(DEFAULT_TEACHER_NOTES);
  }
  store.seeded = true;
  return true;
}

const CATALOG_ACTION_TYPES = new Set([
  'SEED_DEFAULTS',
  'UPSERT_TEST',
  'UPSERT_TESTS_BULK',
  'DELETE_TEST',
  'RESTORE_DELETED_TEST',
  'PURGE_DELETED_TEST',
  'TOGGLE_TEST_ANSWERS',
  'TOGGLE_TEST_VISIBILITY',
  'UPSERT_CLASS',
  'DELETE_CLASS',
  'UPDATE_CLASS_MEMBERS',
  'ASSIGN_TEST_CLASSES',
  'ASSIGN_FOLDER_CLASSES',
  'BULK_UPDATE_TEST_HASHTAGS',
  'UPSERT_VOCAB_TOPIC',
  'DELETE_VOCAB_TOPIC',
  'SET_HIDDEN_PRESET_VOCAB_KEYS',
  'UPSERT_SPEAKING_FORECAST',
  'UPSERT_DAILY_FOLDER',
  'DELETE_DAILY_FOLDER',
  'MOVE_TESTS_TO_DAILY_FOLDER',
  'RENAME_DAILY_FOLDER'
]);

const GAME_ACTION_TYPES = new Set([
  'UPSERT_ROOM',
  'JOIN_LOBBY',
  'SET_PLAYER_TEAM',
  'SHUFFLE_ROOM_TEAMS',
  'UPDATE_LOBBY_PLAYER',
  'LEAVE_LOBBY',
  'SEND_LOBBY_CHAT',
  'CLEAR_LOBBY_CHAT',
  'START_GAME',
  'FINISH_ROOM_MATCH',
  'KICK_LOBBY_PLAYER',
  'DELETE_ROOM',
  'RESET_LOBBY',
  'UPDATE_LIVE_SCORE',
  'UPDATE_SCORE',
  'APPROVE_LOBBY_PLAYER',
  'SUBMIT_PRACTICE_GAME_SCORE',
  'KNIGHT_PVP_FIND_MATCH',
  'KNIGHT_PVP_CANCEL_QUEUE',
  'KNIGHT_PVP_CREATE_ROOM',
  'KNIGHT_PVP_JOIN_ROOM',
  'KNIGHT_PVP_LEAVE_ROOM',
  'KNIGHT_PVP_ACCEPT_READY',
  'KNIGHT_PVP_DECLINE_READY',
  'KNIGHT_PVP_BAN_TOPIC',
  'KNIGHT_PVP_TICK_TOPIC_DRAFT',
  'KNIGHT_PVP_SYNC_COMBAT',
  'KNIGHT_PVP_FINISH_NPC_MATCH'
]);

const SINGLE_ROOM_DELTA_ACTIONS = new Set([
  'UPDATE_LIVE_SCORE',
  'SEND_LOBBY_CHAT',
  'UPDATE_LOBBY_PLAYER',
  'SET_PLAYER_TEAM',
  'SHUFFLE_ROOM_TEAMS',
  'APPROVE_LOBBY_PLAYER',
  'KICK_LOBBY_PLAYER',
  'UPDATE_SCORE'
]);

// High-frequency in-match / PvP game actions that bump gameVersion ONLY (never invalidating non-game scope=live caches)
const GAME_TICK_ONLY_ACTIONS = new Set([
  'UPDATE_LIVE_SCORE',
  'SEND_LOBBY_CHAT',
  'UPDATE_LOBBY_PLAYER',
  'SET_PLAYER_TEAM',
  'SHUFFLE_ROOM_TEAMS',
  'APPROVE_LOBBY_PLAYER',
  'KICK_LOBBY_PLAYER',
  'KNIGHT_PVP_FIND_MATCH',
  'KNIGHT_PVP_CANCEL_QUEUE',
  'KNIGHT_PVP_CREATE_ROOM',
  'KNIGHT_PVP_JOIN_ROOM',
  'KNIGHT_PVP_LEAVE_ROOM',
  'KNIGHT_PVP_ACCEPT_READY',
  'KNIGHT_PVP_DECLINE_READY',
  'KNIGHT_PVP_BAN_TOPIC',
  'KNIGHT_PVP_TICK_TOPIC_DRAFT',
  'KNIGHT_PVP_SYNC_COMBAT'
]);

const KNIGHT_PVP_MATCH_SCOPED_ACTIONS = new Set([
  'KNIGHT_PVP_ACCEPT_READY',
  'KNIGHT_PVP_DECLINE_READY',
  'KNIGHT_PVP_BAN_TOPIC',
  'KNIGHT_PVP_TICK_TOPIC_DRAFT',
  'KNIGHT_PVP_SYNC_COMBAT'
]);

const FEEDBACK_ACTION_TYPES = new Set([
  'SUBMIT_ADMIN_FEEDBACK',
  'REPLY_ADMIN_FEEDBACK',
  'UPDATE_ADMIN_FEEDBACK',
  'DELETE_ADMIN_FEEDBACK',
  'MARK_FEEDBACK_READ'
]);

const PRIVATE_SELF_ONLY_ACTIONS = new Set([
  'MARK_NOTIFICATIONS_READ',
  'DISMISS_NOTIFICATIONS',
  'MARK_FEEDBACK_READ'
]);

function normalizeFeedbackItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const content = String(raw.content || '').trim();
  const baseCreatedAt = String(raw.createdAt || new Date().toLocaleString('vi-VN'));
  let messages = Array.isArray(raw.messages)
    ? raw.messages
        .filter(m => m && String(m.text || '').trim())
        .map((m, idx) => ({
          id: String(m.id || `${raw.id}_m${idx}`),
          senderUsername: String(m.senderUsername || raw.authorUsername || ''),
          senderName: String(m.senderName || m.senderUsername || 'Người dùng'),
          senderRole: String(m.senderRole || 'student'),
          isAdmin: Boolean(m.isAdmin || m.senderRole === 'superadmin' || m.senderRole === 'teacher'),
          text: String(m.text || '').trim().slice(0, 2000),
          createdAt: String(m.createdAt || baseCreatedAt),
          timestamp: Number(m.timestamp) || (idx + 1)
        }))
        .slice(-100)
    : [];

  if (messages.length === 0 && content) {
    messages.push({
      id: `${raw.id}_init`,
      senderUsername: String(raw.authorUsername || ''),
      senderName: String(raw.authorName || raw.authorUsername || 'Người dùng'),
      senderRole: String(raw.authorRole || 'student'),
      isAdmin: raw.authorRole === 'superadmin' || raw.authorRole === 'teacher',
      text: content,
      createdAt: baseCreatedAt,
      timestamp: Number(raw.createdAtMs) || 1
    });
    if (String(raw.adminReply || '').trim()) {
      messages.push({
        id: `${raw.id}_legacy_reply`,
        senderUsername: SUPER_ADMIN_USERNAME,
        senderName: 'Quản Trị Hệ Thống',
        senderRole: 'superadmin',
        isAdmin: true,
        text: String(raw.adminReply).trim(),
        createdAt: String(raw.repliedAt || baseCreatedAt),
        timestamp: (Number(raw.createdAtMs) || 1) + 1
      });
    }
  }

  const lastMsg = messages[messages.length - 1] || null;
  return {
    ...raw,
    content: content || (messages[0]?.text || ''),
    messages,
    unreadByAdmin: raw.unreadByAdmin !== undefined ? Boolean(raw.unreadByAdmin) : raw.status === 'new',
    unreadByAuthor: Boolean(raw.unreadByAuthor),
    lastMessageAt: Number(raw.lastMessageAt) || Number(lastMsg?.timestamp) || Date.now(),
    lastMessagePreview: String(lastMsg?.text || content).slice(0, 140)
  };
}

function classifyActionBroadcast(type, payload, viewer, store) {
  const catalogChanged = CATALOG_ACTION_TYPES.has(type);
  const gameChanged = GAME_ACTION_TYPES.has(type);
  const feedbackChanged = FEEDBACK_ACTION_TYPES.has(type);

  if (PRIVATE_SELF_ONLY_ACTIONS.has(type)) {
    const scopes = feedbackChanged ? ['feedback'] : ['notifications'];
    return {
      catalogChanged: false,
      gameChanged: false,
      responseScope: 'live',
      scopes,
      broadcastAll: false,
      includeStaff: false,
      targetUsernames: viewer?.username ? [viewer.username] : []
    };
  }

  if (catalogChanged) {
    return {
      catalogChanged: true,
      gameChanged: false,
      responseScope: 'full',
      scopes: ['catalog', 'notifications'],
      broadcastAll: true,
      includeStaff: true,
      targetUsernames: []
    };
  }

  if (type === 'KNIGHT_EXCHANGE_GOLD_FOR_WISHES') {
    return {
      catalogChanged: false,
      gameChanged: false,
      responseScope: 'live',
      scopes: ['live'],
      broadcastAll: false,
      includeStaff: false,
      targetUsernames: viewer?.username ? [viewer.username] : []
    };
  }

  if (gameChanged) {
    if (SINGLE_ROOM_DELTA_ACTIONS.has(type)) {
      const cleanPin = String(payload?.pin || '').trim();
      const targetRoom = cleanPin ? store.rooms?.[cleanPin] : null;
      if (cleanPin && targetRoom) {
        const participantSet = new Set();
        Object.keys(targetRoom.lobbyPlayers || {}).forEach(u => u && participantSet.add(u));
        Object.keys(targetRoom.liveMatch || {}).forEach(u => u && participantSet.add(u));
        if (targetRoom.hostUsername) participantSet.add(targetRoom.hostUsername);
        if (viewer?.username) participantSet.add(viewer.username);
        if (payload?.username) participantSet.add(String(payload.username));
        return {
          catalogChanged: false,
          gameChanged: true,
          responseScope: 'game',
          scopes: ['game'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: Array.from(participantSet),
          changedPin: cleanPin
        };
      }
    }
    if (KNIGHT_PVP_MATCH_SCOPED_ACTIONS.has(type) && viewer?.username) {
      const vLower = String(viewer.username).trim().toLowerCase();
      const targetSet = new Set([viewer.username]);
      if (store._knightPvpMatches instanceof Map) {
        for (const m of store._knightPvpMatches.values()) {
          if (!m) continue;
          const p1u = String(m.p1?.username || '').trim();
          const p2u = !m.p2?.isNpc ? String(m.p2?.username || '').trim() : '';
          if (p1u.toLowerCase() === vLower || (p2u && p2u.toLowerCase() === vLower)) {
            if (p1u) targetSet.add(p1u);
            if (p2u) targetSet.add(p2u);
          }
        }
      }
      return {
        catalogChanged: false,
        gameChanged: true,
        responseScope: 'game',
        scopes: ['game'],
        broadcastAll: false,
        includeStaff: false,
        targetUsernames: Array.from(targetSet)
      };
    }
    return {
      catalogChanged: false,
      gameChanged: true,
      responseScope: 'game',
      scopes: ['game'],
      broadcastAll: true,
      includeStaff: true,
      targetUsernames: []
    };
  }

  if (type === 'CONFIRM_PAYMENT_TRANSACTION') {
    const txId = String(payload?.transactionId || '').trim();
    const tx = txId && Array.isArray(store.paymentTransactions)
      ? store.paymentTransactions.find(t => t && t.id === txId)
      : null;
    const unlocksTestCatalog = Boolean(tx && (tx.itemType === 'test' || tx.itemType === 'aieo_vip'));
    if (unlocksTestCatalog) {
      const buyerKey = tx?.username ? findUserKeyInStore(store, tx.username) || tx.username : '';
      return {
        catalogChanged: true,
        gameChanged: false,
        responseScope: 'live',
        scopes: ['live', 'catalog'],
        broadcastAll: false,
        includeStaff: true,
        targetUsernames: Array.from(new Set([buyerKey, viewer?.username].filter(Boolean)))
      };
    }
  }

  if (type === 'TEACHER_OVERRIDE_ATTEMPT_SCORE') {
    const attemptId = String(payload?.attemptId || '').trim();
    const targetAtt = attemptId ? (store.attempts || []).find(a => a?.id === attemptId) : null;
    const studentUname = String(targetAtt?.studentId || targetAtt?.studentUsername || payload?.studentId || '').trim();
    return {
      catalogChanged: false,
      gameChanged: false,
      responseScope: 'live',
      scopes: ['attempts', 'notifications'],
      broadcastAll: false,
      includeStaff: true,
      targetUsernames: Array.from(new Set([studentUname, viewer?.username].filter(Boolean))),
      isStaffActor: true
    };
  }

  if (type === 'SET_USER_SUSPENDED' || type === 'FORCE_LOGOUT_USER') {
    const targetKey = findUserKeyInStore(store, payload?.username) || normalizeUsernameKey(payload?.username);
    return {
      catalogChanged: false,
      gameChanged: false,
      responseScope: 'live',
      scopes: ['live'],
      broadcastAll: false,
      includeStaff: true,
      targetUsernames: Array.from(new Set([targetKey, viewer?.username].filter(Boolean)))
    };
  }

  if (type === 'UPSERT_ATTEMPT') {
    const isStaff = viewer?.role === 'teacher' || Boolean(viewer?.isSuperAdmin);
    const studentUname = String(payload?.attempt?.studentId || payload?.attempt?.studentUsername || viewer?.username || '').trim();
    return {
      catalogChanged: false,
      gameChanged: false,
      responseScope: 'live',
      scopes: ['attempts'],
      broadcastAll: false,
      includeStaff: true,
      targetUsernames: Array.from(new Set([studentUname, viewer?.username].filter(Boolean))),
      isStaffActor: isStaff
    };
  }

  if (feedbackChanged) {
    const fbId = String(payload?.feedbackId || '').trim();
    const targetFb = fbId ? (store.adminFeedbacks || []).find(f => f?.id === fbId) : null;
    const isPrivate = Boolean(payload?.isPrivate || targetFb?.isPrivate);
    const authorUname = targetFb?.authorUsername || viewer?.username || '';
    if (isPrivate) {
      return {
        catalogChanged: false,
        gameChanged: false,
        responseScope: 'live',
        scopes: ['feedback', 'notifications'],
        broadcastAll: false,
        includeStaff: false,
        targetUsernames: Array.from(new Set([SUPER_ADMIN_USERNAME, authorUname, viewer?.username].filter(Boolean)))
      };
    }
    return {
      catalogChanged: false,
      gameChanged: false,
      responseScope: 'live',
      scopes: ['feedback', 'notifications'],
      broadcastAll: true,
      includeStaff: true,
      targetUsernames: []
    };
  }

  return {
    catalogChanged: false,
    gameChanged: false,
    responseScope: 'live',
    scopes: ['live'],
    broadcastAll: true,
    includeStaff: true,
    targetUsernames: []
  };
}

function createInitialStore(audioDir = '', mediaDir = '', { skipProtectedAccounts = false } = {}) {
  const store = {
    version: 0,
    catalogVersion: 1,
    liveVersion: 1,
    gameVersion: 1,
    seeded: false,
    seededTags: {},
    deletedTestIds: [],
    deletedUserIds: [],
    rooms: {},
    classes: {},
    tests: [],
    deletedTests: [],
    adminAuditLogs: [],
    vouchers: [],
    attempts: [],
    teacherNotes: {},
    users: {},
    customVocabTopics: [],
    hiddenPresetVocabKeys: [],
    dailyFolderLabels: {},
    dailyCustomFolders: [],
    speakingForecast: createDefaultSpeakingForecastBank(),
    speakingForecastHistory: [],
    customTitles: [],
    gamePracticeLeaderboard: [],
    knightPvpLeaderboard: [],
    knightPvpSeasonKey: '',
    archivedKnightPvpSeasons: [],
    archivedPrevWeekGameEntries: [],
    knightGachaConfig: normalizeKnightGachaConfig({}),
    essayTownConfig: normalizeEssayTownConfig({ studentAccess: false }),
    essayTownProfiles: {},
    essayTownTournaments: [],
    adminFeedbacks: [],
    notifications: [],
    aiConfig: { geminiApiKey: '' },
    aiUsageLogs: [],
    paymentConfig: normalizePaymentConfig({}),
    paymentSecrets: { bankBridgeSecret: '', sepayApiKey: '', payosClientId: '', payosApiKey: '', payosChecksumKey: '' },
    paymentOrders: [],
    paymentTransactions: [],
    bankBridgeLogs: [],
    financeExpenses: [],
    financeConfig: {
      usdToVndRate: 25_500,
      autoSyncEnabled: true,
      seededDefaults: false
    },
    processedWebhookTxIds: [],
    mailConfig: {
      provider: 'none',
      resendApiKey: '',
      brevoApiKey: '',
      appsScriptUrl: '',
      smtpHost: '',
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: '',
      smtpPass: '',
      fromEmail: '',
      fromName: 'IELTS Nha Trang — Ms. Như'
    },
    unlockedExamRooms: {},
    unlockedSpeakingRooms: {},
    _authSecret: resolveSessionSecret(),
    _bootId: crypto.randomUUID(),
    _localMutated: false,
    _rateLimits: new Map(),
    _aiInFlight: new Map(),
    _otpChallenges: new Map(),
    _unlockedSpeakingRooms: new Map(),
    _unlockedExamRooms: new Map(),
    _processedGameMatchIds: new Set(),
    _knightPvpQueue: new Map(),
    _knightPvpMatches: new Map(),
    _knightPvpRooms: new Map(),
    _dailyRankCache: null,
    _audioDir: audioDir,
    _audioMem: new Map(),
    _mediaDir: mediaDir,
    _mediaMem: new Map(),
    _mediaCache: new Map(),
    _ttsCache: new Map(),
    _persistFile: '',
    _persistDir: '',
    _gcTimer: null,
    _protectedCredentialsVersion: 0
  };
  seedCanonicalDefaults(store);
  if (!skipProtectedAccounts) {
    ensureProtectedAccounts(store);
  }
  return store;
}

function sanitizeAudioId(raw = '') {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.length >= 4 && cleaned.length <= 120 ? cleaned : '';
}

function getEffectiveGeminiKey(store, clientOverride = '') {
  return sanitizeServerGeminiKey(
    store?.aiConfig?.geminiApiKey ||
    process.env.OPENROUTER_API_KEY ||
    process.env.GEMINI_API_KEY ||
    clientOverride ||
    ''
  );
}

function isDiskFullError(err) {
  if (!err) return false;
  if (err.code === 'ENOSPC' || err.errno === -28) return true;
  return /ENOSPC|no space left on device/i.test(String(err.message || err));
}

function collectReferencedStorageIds(store) {
  const audioIds = new Set();
  const mediaIds = new Set();
  if (!store || typeof store !== 'object') return { audioIds, mediaIds };

  const audioUrlRegex = /\/api\/sync\/audio\/([a-zA-Z0-9._-]{4,120})/g;
  const mediaUrlRegex = /\/api\/sync\/media\/([a-zA-Z0-9._-]{6,120})/g;
  const visited = new Set();
  const stack = [];

  for (const [key, val] of Object.entries(store)) {
    if (key.startsWith('_') || val == null) continue;
    stack.push(val);
  }

  while (stack.length > 0) {
    const cur = stack.pop();
    if (cur == null) continue;
    if (typeof cur === 'string') {
      if (cur.includes('/api/sync/audio/')) {
        audioUrlRegex.lastIndex = 0;
        let m;
        while ((m = audioUrlRegex.exec(cur)) !== null) {
          const clean = sanitizeAudioId(m[1]);
          if (clean) audioIds.add(clean);
        }
      }
      if (cur.includes('/api/sync/media/')) {
        mediaUrlRegex.lastIndex = 0;
        let m;
        while ((m = mediaUrlRegex.exec(cur)) !== null) {
          const clean = sanitizeMediaId(m[1]);
          if (clean) mediaIds.add(clean);
        }
      }
      continue;
    }
    if (typeof cur !== 'object') continue;
    if (visited.has(cur)) continue;
    visited.add(cur);
    if (Array.isArray(cur)) {
      for (let i = 0; i < cur.length; i += 1) {
        if (cur[i] != null) stack.push(cur[i]);
      }
      continue;
    }
    if (typeof cur.audioId === 'string' && cur.audioId) {
      const clean = sanitizeAudioId(cur.audioId);
      if (clean) audioIds.add(clean);
    }
    if (typeof cur.mediaId === 'string' && cur.mediaId) {
      const clean = sanitizeMediaId(cur.mediaId);
      if (clean) mediaIds.add(clean);
    }
    for (const [k, v] of Object.entries(cur)) {
      if (k.startsWith('_') || v == null) continue;
      stack.push(v);
    }
  }

  return { audioIds, mediaIds };
}

function pruneOrphanStorageFiles(store, { minAgeMs = 60 * 60 * 1000, removeBackupOnEmergency = false } = {}) {
  const result = { deletedFiles: 0, freedBytes: 0, freedMb: 0 };
  if (!store || typeof store !== 'object') return result;

  const now = Date.now();
  const { audioIds, mediaIds } = collectReferencedStorageIds(store);

  const sweepAssetDir = (dirPath, referencedSet, stripAssetBase) => {
    if (!dirPath || !fs.existsSync(dirPath)) return;
    let entries;
    try {
      entries = fs.readdirSync(dirPath);
    } catch {
      return;
    }
    for (const name of entries) {
      const fullPath = path.join(dirPath, name);
      let stat;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;
      const isTemp = name.endsWith('.tmp');
      const ageMs = now - (stat.mtimeMs || 0);
      if (isTemp) {
        if (ageMs >= Math.min(minAgeMs, 2 * 60 * 1000)) {
          try {
            fs.unlinkSync(fullPath);
            result.deletedFiles += 1;
            result.freedBytes += stat.size || 0;
          } catch {}
        }
        continue;
      }
      const baseId = stripAssetBase(name);
      if (!baseId) continue;
      if (referencedSet.has(baseId)) continue;
      if (ageMs < minAgeMs) continue;
      try {
        fs.unlinkSync(fullPath);
        result.deletedFiles += 1;
        result.freedBytes += stat.size || 0;
      } catch {}
    }
  };

  sweepAssetDir(store._audioDir, audioIds, (name) => {
    if (name.endsWith('.bin')) return sanitizeAudioId(name.slice(0, -4));
    if (name.endsWith('.meta.json')) return sanitizeAudioId(name.slice(0, -10));
    return '';
  });

  sweepAssetDir(store._mediaDir, mediaIds, (name) => {
    if (name.endsWith('.bin')) return sanitizeMediaId(name.slice(0, -4));
    if (name.endsWith('.meta.json')) return sanitizeMediaId(name.slice(0, -10));
    return '';
  });

  if (store._persistDir && fs.existsSync(store._persistDir)) {
    try {
      const entries = fs.readdirSync(store._persistDir);
      const backupName = store._persistFile ? `${path.basename(store._persistFile)}.bak` : '';
      for (const name of entries) {
        const isStaleTmp = name.endsWith('.tmp');
        const isEmergencyBak = removeBackupOnEmergency && backupName && name === backupName;
        if (!isStaleTmp && !isEmergencyBak) continue;
        const fullPath = path.join(store._persistDir, name);
        try {
          const stat = fs.statSync(fullPath);
          if (!stat.isFile()) continue;
          if (isStaleTmp && now - (stat.mtimeMs || 0) < 2 * 60 * 1000) continue;
          fs.unlinkSync(fullPath);
          result.deletedFiles += 1;
          result.freedBytes += stat.size || 0;
        } catch {}
      }
    } catch {}
  }

  result.freedMb = Number((result.freedBytes / (1024 * 1024)).toFixed(2));
  if (result.deletedFiles > 0) {
    console.log(
      `[LexiPrep Sync] Storage GC pruned ${result.deletedFiles} orphan/temp file(s), freed ${result.freedMb} MB.`
    );
  }
  return result;
}

function inspectStorageStats(store) {
  const { audioIds, mediaIds } = collectReferencedStorageIds(store);
  const summarizeDir = (dirPath, refSet, stripBase) => {
    const info = { files: 0, totalBytes: 0, orphanFiles: 0, orphanBytes: 0 };
    if (!dirPath || !fs.existsSync(dirPath)) return info;
    let entries = [];
    try {
      entries = fs.readdirSync(dirPath);
    } catch {
      return info;
    }
    for (const name of entries) {
      const fullPath = path.join(dirPath, name);
      try {
        const st = fs.statSync(fullPath);
        if (!st.isFile()) continue;
        info.files += 1;
        info.totalBytes += st.size || 0;
        const baseId = stripBase(name);
        if (name.endsWith('.tmp') || (baseId && !refSet.has(baseId))) {
          info.orphanFiles += 1;
          info.orphanBytes += st.size || 0;
        }
      } catch {}
    }
    return info;
  };
  const audio = summarizeDir(store._audioDir, audioIds, (name) =>
    name.endsWith('.bin') ? sanitizeAudioId(name.slice(0, -4)) : name.endsWith('.meta.json') ? sanitizeAudioId(name.slice(0, -10)) : ''
  );
  const media = summarizeDir(store._mediaDir, mediaIds, (name) =>
    name.endsWith('.bin') ? sanitizeMediaId(name.slice(0, -4)) : name.endsWith('.meta.json') ? sanitizeMediaId(name.slice(0, -10)) : ''
  );
  let stateBytes = 0;
  let backupBytes = 0;
  let disk = null;
  if (store._persistFile) {
    try {
      if (fs.existsSync(store._persistFile)) stateBytes = fs.statSync(store._persistFile).size || 0;
      const bak = `${store._persistFile}.bak`;
      if (fs.existsSync(bak)) backupBytes = fs.statSync(bak).size || 0;
    } catch {}
  }
  if (store._persistDir && typeof fs.statfsSync === 'function') {
    try {
      const sfs = fs.statfsSync(store._persistDir);
      const total = Number(sfs.blocks) * Number(sfs.bsize);
      const free = Number(sfs.bavail) * Number(sfs.bsize);
      disk = {
        totalMb: Number((total / (1024 * 1024)).toFixed(2)),
        freeMb: Number((free / (1024 * 1024)).toFixed(2)),
        usedPct: total > 0 ? Number((((total - free) / total) * 100).toFixed(1)) : 0
      };
    } catch {}
  }
  return {
    persistDir: store._persistDir || 'in-memory',
    stateMb: Number((stateBytes / (1024 * 1024)).toFixed(2)),
    backupMb: Number((backupBytes / (1024 * 1024)).toFixed(2)),
    audio: { ...audio, totalMb: Number((audio.totalBytes / (1024 * 1024)).toFixed(2)), orphanMb: Number((audio.orphanBytes / (1024 * 1024)).toFixed(2)), referencedCount: audioIds.size },
    media: { ...media, totalMb: Number((media.totalBytes / (1024 * 1024)).toFixed(2)), orphanMb: Number((media.orphanBytes / (1024 * 1024)).toFixed(2)), referencedCount: mediaIds.size },
    disk
  };
}

function writeBinaryAndMetaWithEnospcRecovery(store, binPath, buffer, metaPath, meta) {
  const attemptWrite = () => {
    try {
      fs.writeFileSync(binPath, buffer);
      fs.writeFileSync(metaPath, JSON.stringify(meta), 'utf8');
    } catch (err) {
      try {
        if (fs.existsSync(binPath)) fs.unlinkSync(binPath);
      } catch {}
      try {
        if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
      } catch {}
      throw err;
    }
  };

  try {
    attemptWrite();
  } catch (err) {
    if (!isDiskFullError(err)) throw err;
    const gc = pruneOrphanStorageFiles(store, {
      minAgeMs: 5 * 60 * 1000,
      removeBackupOnEmergency: true
    });
    try {
      attemptWrite();
    } catch (retryErr) {
      if (isDiskFullError(retryErr)) {
        const friendly = new Error(
          `Ổ đĩa lưu trữ trên máy chủ đã đầy (ENOSPC). Hệ thống đã tự dọn ${gc.freedMb} MB file rác nhưng vẫn thiếu dung lượng — vui lòng mở rộng Volume trên Railway (hoặc nén file MP3 nhẹ hơn / dán Link URL audio).`
        );
        friendly.code = 'ENOSPC';
        throw friendly;
      }
      throw retryErr;
    }
  }
}

function saveAudioRecord(store, { audioId, mimeType, dataBase64, buffer: rawBuffer, username = '', uploaderRole = '', isPrompt = false, attemptId = '', questionId = '' }) {
  const safeId = sanitizeAudioId(audioId) || `spk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanMime = cleanAudioMimeType(mimeType);
  const rawB64 = String(dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawB64, 'base64');
  const ext = inferAudioExtension(cleanMime);
  const meta = {
    audioId: safeId,
    mimeType: cleanMime,
    ext,
    sizeBytes: buffer.length,
    username,
    ...(uploaderRole ? { uploaderRole } : {}),
    ...(isPrompt ? { isPrompt: true } : {}),
    attemptId,
    questionId,
    createdAt: Date.now()
  };

  if (store._audioDir) {
    fs.mkdirSync(store._audioDir, { recursive: true });
    writeBinaryAndMetaWithEnospcRecovery(
      store,
      path.join(store._audioDir, `${safeId}.bin`),
      buffer,
      path.join(store._audioDir, `${safeId}.meta.json`),
      meta
    );
  } else {
    store._audioMem.set(safeId, { buffer, meta });
  }
  return meta;
}

function loadAudioMeta(store, rawId) {
  const safeId = sanitizeAudioId(rawId);
  if (!safeId) return null;
  const memRec = store?._audioMem?.get(safeId);
  if (memRec?.meta) return memRec.meta;
  if (store?._audioDir) {
    const metaPath = path.join(store._audioDir, `${safeId}.meta.json`);
    const binPath = path.join(store._audioDir, `${safeId}.bin`);
    if (fs.existsSync(metaPath)) {
      try {
        return { audioId: safeId, mimeType: 'audio/webm', ext: 'webm', ...JSON.parse(fs.readFileSync(metaPath, 'utf8')) };
      } catch {}
    }
    if (fs.existsSync(binPath)) {
      return { audioId: safeId, mimeType: 'audio/webm', ext: 'webm' };
    }
  }
  return null;
}

const R2_KEY_CACHE_POSITIVE_TTL_MS = 10 * 60 * 1000;
const R2_KEY_CACHE_NEGATIVE_TTL_MS = 60 * 1000;
const R2_KEY_CACHE_MAX_ENTRIES = 2000;
const R2_AUDIO_PROBE_EXTS = ['mp3', 'webm', 'm4a', 'ogg', 'wav'];

function isR2RedirectAvailable(store) {
  if (typeof store?._isR2S3Configured === 'function') {
    return Boolean(store._isR2S3Configured());
  }
  return isR2S3Configured();
}

async function checkR2KeyExistsCached(store, r2Key) {
  const cleanKey = String(r2Key || '').replace(/^\/+/, '');
  if (!cleanKey || !isR2RedirectAvailable(store)) return false;
  if (!(store._r2KeyCache instanceof Map)) store._r2KeyCache = new Map();
  const nowMs = Date.now();
  const cached = store._r2KeyCache.get(cleanKey);
  if (cached) {
    const ttl = cached.exists ? R2_KEY_CACHE_POSITIVE_TTL_MS : R2_KEY_CACHE_NEGATIVE_TTL_MS;
    if (nowMs - cached.checkedAt < ttl) return cached.exists;
  }
  const checker = typeof store?._r2ObjectExists === 'function' ? store._r2ObjectExists : r2ObjectExists;
  let exists = false;
  try {
    exists = Boolean(await checker(cleanKey));
  } catch {
    exists = false;
  }
  if (store._r2KeyCache.size >= R2_KEY_CACHE_MAX_ENTRIES) {
    const oldest = store._r2KeyCache.keys().next().value;
    if (oldest) store._r2KeyCache.delete(oldest);
  }
  store._r2KeyCache.set(cleanKey, { exists, checkedAt: nowMs });
  return exists;
}

function buildPresignedR2RedirectUrl(store, r2Key, method = 'GET', expiresInSeconds = 2700) {
  const signer = typeof store?._createR2PresignedUrl === 'function' ? store._createR2PresignedUrl : createR2PresignedUrl;
  return signer(r2Key, { method, expiresInSeconds });
}

async function resolveR2AudioKey(store, safeId, meta = null) {
  if (!safeId || !isR2RedirectAvailable(store)) return '';
  if (meta?.r2Key) {
    const ok = await checkR2KeyExistsCached(store, meta.r2Key);
    if (ok) return meta.r2Key;
  }
  const candidateExts = [];
  if (meta?.ext) candidateExts.push(String(meta.ext).replace(/^\.+/, '').toLowerCase());
  const inferred = meta?.mimeType ? inferAudioExtension(cleanAudioMimeType(meta.mimeType)) : '';
  if (inferred && !candidateExts.includes(inferred)) candidateExts.push(inferred);
  for (const ext of R2_AUDIO_PROBE_EXTS) {
    if (!candidateExts.includes(ext)) candidateExts.push(ext);
  }
  for (const ext of candidateExts) {
    const key = `audio/${safeId}.${ext}`;
    if (await checkR2KeyExistsCached(store, key)) return key;
  }
  return '';
}

function loadAudioRecord(store, rawId) {
  const safeId = sanitizeAudioId(rawId);
  if (!safeId) return null;
  if (store._audioDir) {
    const binPath = path.join(store._audioDir, `${safeId}.bin`);
    const metaPath = path.join(store._audioDir, `${safeId}.meta.json`);
    if (fs.existsSync(binPath)) {
      let meta = { audioId: safeId, mimeType: 'audio/webm', ext: 'webm' };
      try {
        if (fs.existsSync(metaPath)) {
          meta = { ...meta, ...JSON.parse(fs.readFileSync(metaPath, 'utf8')) };
        }
      } catch (_err) {}
      const buffer = fs.readFileSync(binPath);
      return { buffer, meta };
    }
  }
  return store._audioMem?.get(safeId) || null;
}

const MEDIA_MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/apng': 'apng',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/wave': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'm4a',
  'application/pdf': 'pdf'
};

const MEDIA_EXT_TO_MIME = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  'anim.webp': 'image/webp',
  gif: 'image/gif',
  apng: 'image/apng',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  webm: 'audio/webm',
  m4a: 'audio/mp4',
  pdf: 'application/pdf'
};

const MAX_MEDIA_MEMORY_CACHE_ENTRIES = 32;
const MAX_MEDIA_MEMORY_CACHE_ITEM_BYTES = 1_500_000;

function sanitizeMediaId(raw = '') {
  const str = String(raw || '').trim();
  const match = /^(med_[a-f0-9]{16,32}\.(?:jpg|png|webp|anim\.webp|gif|apng|mp3|wav|ogg|webm|m4a|pdf))$/.exec(str);
  return match ? match[1] : '';
}

function externalizeDataUrl(store, rawVal) {
  if (typeof rawVal !== 'string' || !rawVal.startsWith('data:')) {
    return { url: rawVal, changed: false };
  }
  const commaIdx = rawVal.indexOf(',');
  if (commaIdx < 16 || commaIdx > 128) {
    return { url: rawVal, changed: false };
  }
  const header = rawVal.slice(0, commaIdx);
  const mimeMatch = /^data:((?:image|audio)\/[a-zA-Z0-9.+-]+|application\/pdf)(?:;[^,;]+)*;base64$/i.exec(header);
  if (!mimeMatch) {
    return { url: rawVal, changed: false };
  }
  const cleanMime = mimeMatch[1].toLowerCase();
  let ext = MEDIA_MIME_TO_EXT[cleanMime];
  if (!ext) {
    return { url: rawVal, changed: false };
  }
  const b64Payload = rawVal.slice(commaIdx + 1).trim();
  if (!b64Payload) {
    return { url: rawVal, changed: false };
  }
  let buffer;
  try {
    buffer = Buffer.from(b64Payload, 'base64');
  } catch {
    return { url: rawVal, changed: false };
  }
  if (!buffer || buffer.length === 0) {
    return { url: rawVal, changed: false };
  }
  if (cleanMime === 'image/webp' && isWebpBufferAnimated(buffer)) {
    ext = 'anim.webp';
  }
  const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 20);
  const mediaId = `med_${hash}.${ext}`;
  const canonicalMime = MEDIA_EXT_TO_MIME[ext] || cleanMime;
  const meta = {
    mediaId,
    mimeType: canonicalMime,
    sizeBytes: buffer.length
  };

  if (store?._mediaDir) {
    try {
      fs.mkdirSync(store._mediaDir, { recursive: true });
      const binPath = path.join(store._mediaDir, `${mediaId}.bin`);
      if (!fs.existsSync(binPath)) {
        writeBinaryAndMetaWithEnospcRecovery(
          store,
          binPath,
          buffer,
          path.join(store._mediaDir, `${mediaId}.meta.json`),
          meta
        );
      }
    } catch (err) {
      console.error(`[LexiPrep Sync] Failed persisting externalized media ${mediaId}:`, err?.message || err);
      if (store._mediaMem) {
        store._mediaMem.set(mediaId, { buffer, meta });
      }
    }
  } else if (store?._mediaMem) {
    store._mediaMem.set(mediaId, { buffer, meta });
  }

  if (isR2Configured()) {
    if (!store._pendingR2Media) store._pendingR2Media = new Map();
    store._pendingR2Media.set(mediaId, { buffer, mimeType: canonicalMime });
    return { url: buildR2PublicUrl(`media/${mediaId}`), changed: true };
  }

  return { url: `/api/sync/media/${mediaId}`, changed: true };
}

function loadMediaRecord(store, rawId) {
  const safeId = sanitizeMediaId(rawId);
  if (!safeId) return null;
  if (store?._mediaCache?.has(safeId)) {
    return store._mediaCache.get(safeId);
  }
  if (store?._mediaMem?.has(safeId)) {
    return store._mediaMem.get(safeId);
  }
  if (store?._mediaDir) {
    const binPath = path.join(store._mediaDir, `${safeId}.bin`);
    const metaPath = path.join(store._mediaDir, `${safeId}.meta.json`);
    if (fs.existsSync(binPath)) {
      const extMatch = /\.((?:anim\.webp)|[a-z0-9]+)$/i.exec(safeId);
      const fallbackMime = MEDIA_EXT_TO_MIME[extMatch?.[1]?.toLowerCase() || ''] || 'application/octet-stream';
      let meta = { mediaId: safeId, mimeType: fallbackMime };
      try {
        if (fs.existsSync(metaPath)) {
          meta = { ...meta, ...JSON.parse(fs.readFileSync(metaPath, 'utf8')) };
        }
      } catch {}
      try {
        const buffer = fs.readFileSync(binPath);
        const rec = { buffer, meta: { ...meta, sizeBytes: buffer.length } };
        if (store._mediaCache && buffer.length <= MAX_MEDIA_MEMORY_CACHE_ITEM_BYTES) {
          if (store._mediaCache.size >= MAX_MEDIA_MEMORY_CACHE_ENTRIES) {
            const oldestKey = store._mediaCache.keys().next().value;
            if (oldestKey) store._mediaCache.delete(oldestKey);
          }
          store._mediaCache.set(safeId, rec);
        }
        return rec;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function externalizePaymentConfigMedia(store, cfg) {
  if (!cfg || typeof cfg !== 'object') return { config: cfg, changed: false };
  let changed = false;
  const next = { ...cfg };
  if (typeof next.customQrUrl === 'string' && next.customQrUrl.startsWith('data:')) {
    const res = externalizeDataUrl(store, next.customQrUrl);
    if (res.changed) {
      next.customQrUrl = res.url;
      changed = true;
    }
  }
  if (typeof next.donateQrUrl === 'string' && next.donateQrUrl.startsWith('data:')) {
    const res = externalizeDataUrl(store, next.donateQrUrl);
    if (res.changed) {
      next.donateQrUrl = res.url;
      changed = true;
    }
  }
  return { config: next, changed };
}

function externalizeTestMedia(store, testObj) {
  if (!testObj || typeof testObj !== 'object') return { test: testObj, changed: false };
  let changed = false;
  let nextTest = testObj;

  const ensureClone = () => {
    if (nextTest === testObj) nextTest = { ...testObj };
    return nextTest;
  };

  if (testObj.listening && typeof testObj.listening === 'object') {
    let lChanged = false;
    const nextL = { ...testObj.listening };
    if (typeof nextL.imageUrl === 'string' && nextL.imageUrl.startsWith('data:')) {
      const r = externalizeDataUrl(store, nextL.imageUrl);
      if (r.changed) { nextL.imageUrl = r.url; lChanged = true; }
    }
    if (typeof nextL.audioUrl === 'string') {
      const trimmedRootAudio = nextL.audioUrl.trim();
      if (/^blob:/i.test(trimmedRootAudio)) {
        nextL.audioUrl = '';
        lChanged = true;
      } else if (trimmedRootAudio !== nextL.audioUrl) {
        nextL.audioUrl = trimmedRootAudio;
        lChanged = true;
      }
    }
    if (typeof nextL.audioUrl === 'string' && nextL.audioUrl.startsWith('data:')) {
      const r = externalizeDataUrl(store, nextL.audioUrl);
      if (r.changed) { nextL.audioUrl = r.url; lChanged = true; }
    }
    if (Array.isArray(nextL.tracks)) {
      let tracksChanged = false;
      const nextTracks = nextL.tracks.map(tr => {
        if (!tr || typeof tr !== 'object') return tr;
        let trChanged = false;
        let cloned = tr;
        if (typeof tr.imageUrl === 'string' && tr.imageUrl.startsWith('data:')) {
          const r = externalizeDataUrl(store, tr.imageUrl);
          if (r.changed) { cloned = { ...cloned, imageUrl: r.url }; trChanged = true; }
        }
        if (typeof cloned.audioUrl === 'string') {
          const trimmedTrAudio = cloned.audioUrl.trim();
          if (/^blob:/i.test(trimmedTrAudio)) {
            cloned = { ...cloned, audioUrl: '' };
            trChanged = true;
          } else if (trimmedTrAudio !== cloned.audioUrl) {
            cloned = { ...cloned, audioUrl: trimmedTrAudio };
            trChanged = true;
          }
        }
        if (typeof cloned.audioUrl === 'string' && cloned.audioUrl.startsWith('data:')) {
          const r = externalizeDataUrl(store, cloned.audioUrl);
          if (r.changed) { cloned = { ...cloned, audioUrl: r.url }; trChanged = true; }
        }
        if (trChanged) tracksChanged = true;
        return cloned;
      });
      // Keep root listening.audioUrl and tracks[0].audioUrl mutually consistent for single-file multi-part tests
      const firstTrackWithAudio = nextTracks.find(tr => tr && typeof tr.audioUrl === 'string' && tr.audioUrl.trim());
      if (!String(nextL.audioUrl || '').trim() && firstTrackWithAudio) {
        nextL.audioUrl = firstTrackWithAudio.audioUrl.trim();
        if (!nextL.audioFileName && firstTrackWithAudio.audioFileName) {
          nextL.audioFileName = firstTrackWithAudio.audioFileName;
        }
        lChanged = true;
      } else if (String(nextL.audioUrl || '').trim() && !firstTrackWithAudio && nextTracks[0] && typeof nextTracks[0] === 'object') {
        nextTracks[0] = {
          ...nextTracks[0],
          audioUrl: nextL.audioUrl.trim(),
          audioFileName: nextTracks[0].audioFileName || nextL.audioFileName || ''
        };
        tracksChanged = true;
      }
      if (tracksChanged) {
        nextL.tracks = nextTracks;
        lChanged = true;
      }
    }
    if (Array.isArray(nextL.questions)) {
      let lqChanged = false;
      const nextLq = nextL.questions.map(q => {
        if (q && typeof q.imageUrl === 'string' && q.imageUrl.startsWith('data:')) {
          const r = externalizeDataUrl(store, q.imageUrl);
          if (r.changed) { lqChanged = true; return { ...q, imageUrl: r.url }; }
        }
        return q;
      });
      if (lqChanged) {
        nextL.questions = nextLq;
        lChanged = true;
      }
    }
    if (lChanged) {
      ensureClone().listening = nextL;
      changed = true;
    }
  }

  if (testObj.reading && typeof testObj.reading === 'object') {
    let rChanged = false;
    const nextR = { ...testObj.reading };
    if (typeof nextR.imageUrl === 'string' && nextR.imageUrl.startsWith('data:')) {
      const r = externalizeDataUrl(store, nextR.imageUrl);
      if (r.changed) { nextR.imageUrl = r.url; rChanged = true; }
    }
    if (Array.isArray(nextR.passages)) {
      let passagesChanged = false;
      const nextPassages = nextR.passages.map(p => {
        if (!p || typeof p !== 'object') return p;
        if (typeof p.imageUrl === 'string' && p.imageUrl.startsWith('data:')) {
          const r = externalizeDataUrl(store, p.imageUrl);
          if (r.changed) { passagesChanged = true; return { ...p, imageUrl: r.url }; }
        }
        return p;
      });
      if (passagesChanged) {
        nextR.passages = nextPassages;
        rChanged = true;
      }
    }
    if (Array.isArray(nextR.questions)) {
      let rqChanged = false;
      const nextRq = nextR.questions.map(q => {
        if (q && typeof q.imageUrl === 'string' && q.imageUrl.startsWith('data:')) {
          const r = externalizeDataUrl(store, q.imageUrl);
          if (r.changed) { rqChanged = true; return { ...q, imageUrl: r.url }; }
        }
        return q;
      });
      if (rqChanged) {
        nextR.questions = nextRq;
        rChanged = true;
      }
    }
    if (rChanged) {
      ensureClone().reading = nextR;
      changed = true;
    }
  }

  if (testObj.writing && typeof testObj.writing === 'object') {
    let wChanged = false;
    const nextW = { ...testObj.writing };
    ['task1', 'task2'].forEach(tk => {
      if (nextW[tk] && typeof nextW[tk] === 'object' && typeof nextW[tk].imageUrl === 'string' && nextW[tk].imageUrl.startsWith('data:')) {
        const r = externalizeDataUrl(store, nextW[tk].imageUrl);
        if (r.changed) {
          nextW[tk] = { ...nextW[tk], imageUrl: r.url };
          wChanged = true;
        }
      }
    });
    if (wChanged) {
      ensureClone().writing = nextW;
      changed = true;
    }
  }

  if (testObj.speaking && typeof testObj.speaking === 'object') {
    let sChanged = false;
    const nextS = { ...testObj.speaking };
    ['part1', 'part2', 'part3'].forEach(pk => {
      const partVal = nextS[pk];
      if (Array.isArray(partVal)) {
        let pChanged = false;
        const mapped = partVal.map(item => {
          if (!item || typeof item !== 'object') return item;
          let cloned = item;
          let iChanged = false;
          if (typeof item.audioUrl === 'string' && item.audioUrl.startsWith('data:')) {
            const r = externalizeDataUrl(store, item.audioUrl);
            if (r.changed) { cloned = { ...cloned, audioUrl: r.url }; iChanged = true; }
          }
          if (typeof item.imageUrl === 'string' && item.imageUrl.startsWith('data:')) {
            const r = externalizeDataUrl(store, item.imageUrl);
            if (r.changed) { cloned = { ...cloned, imageUrl: r.url }; iChanged = true; }
          }
          if (iChanged) pChanged = true;
          return cloned;
        });
        if (pChanged) { nextS[pk] = mapped; sChanged = true; }
      } else if (partVal && typeof partVal === 'object') {
        let cloned = partVal;
        let pChanged = false;
        if (typeof partVal.audioUrl === 'string' && partVal.audioUrl.startsWith('data:')) {
          const r = externalizeDataUrl(store, partVal.audioUrl);
          if (r.changed) { cloned = { ...cloned, audioUrl: r.url }; pChanged = true; }
        }
        if (typeof partVal.imageUrl === 'string' && partVal.imageUrl.startsWith('data:')) {
          const r = externalizeDataUrl(store, partVal.imageUrl);
          if (r.changed) { cloned = { ...cloned, imageUrl: r.url }; pChanged = true; }
        }
        if (pChanged) { nextS[pk] = cloned; sChanged = true; }
      }
    });
    if (sChanged) {
      ensureClone().speaking = nextS;
      changed = true;
    }
  }

  return { test: nextTest, changed };
}

function externalizeStoreMedia(store) {
  if (!store || typeof store !== 'object') return false;
  let anyChanged = false;

  if (store.users && typeof store.users === 'object') {
    Object.entries(store.users).forEach(([uname, u]) => {
      if (!u || typeof u !== 'object') return;
      let uChanged = false;
      let nextU = u;
      if (typeof u.avatarUrl === 'string' && u.avatarUrl.startsWith('data:')) {
        const r = externalizeDataUrl(store, u.avatarUrl);
        if (r.changed) { nextU = { ...nextU, avatarUrl: r.url }; uChanged = true; }
      }
      if (typeof u.previousStaticAvatarUrl === 'string' && u.previousStaticAvatarUrl.startsWith('data:')) {
        const r = externalizeDataUrl(store, u.previousStaticAvatarUrl);
        if (r.changed) { nextU = { ...nextU, previousStaticAvatarUrl: r.url }; uChanged = true; }
      }
      if (typeof u.profileCoverUrl === 'string' && u.profileCoverUrl.startsWith('data:')) {
        const r = externalizeDataUrl(store, u.profileCoverUrl);
        if (r.changed) { nextU = { ...nextU, profileCoverUrl: r.url }; uChanged = true; }
      }
      if (uChanged) {
        store.users[uname] = nextU;
        anyChanged = true;
      }
    });
  }

  if (store.rooms && typeof store.rooms === 'object') {
    Object.values(store.rooms).forEach(r => {
      if (!r || typeof r !== 'object') return;
      ['lobbyPlayers', 'liveMatch'].forEach(bucketKey => {
        const bucket = r[bucketKey];
        if (!bucket || typeof bucket !== 'object') return;
        Object.entries(bucket).forEach(([uname, player]) => {
          if (player && typeof player.avatarUrl === 'string' && player.avatarUrl.startsWith('data:')) {
            const res = externalizeDataUrl(store, player.avatarUrl);
            if (res.changed) {
              bucket[uname] = { ...player, avatarUrl: res.url };
              anyChanged = true;
            }
          }
        });
      });
    });
  }

  if (Array.isArray(store.tests)) {
    let testsChanged = false;
    const nextTests = store.tests.map(t => {
      const res = externalizeTestMedia(store, t);
      if (res.changed) testsChanged = true;
      return res.test;
    });
    if (testsChanged) {
      store.tests = nextTests;
      anyChanged = true;
    }
  }

  if (store.paymentConfig && typeof store.paymentConfig === 'object') {
    const res = externalizePaymentConfigMedia(store, store.paymentConfig);
    if (res.changed) {
      store.paymentConfig = res.config;
      anyChanged = true;
    }
  }

  return anyChanged;
}

function rewriteStringsDeep(node, replacer) {
  let changed = false;
  const visit = cur => {
    if (typeof cur === 'string') {
      const next = replacer(cur);
      if (next !== cur) changed = true;
      return next;
    }
    if (Array.isArray(cur)) {
      let arrChanged = false;
      const out = cur.map(item => {
        const nextItem = visit(item);
        if (nextItem !== item) arrChanged = true;
        return nextItem;
      });
      return arrChanged ? out : cur;
    }
    if (cur && typeof cur === 'object') {
      let objChanged = false;
      const out = {};
      for (const [k, v] of Object.entries(cur)) {
        const nextV = visit(v);
        if (nextV !== v) objChanged = true;
        out[k] = nextV;
      }
      return objChanged ? out : cur;
    }
    return cur;
  };
  const nextNode = visit(node);
  return { value: nextNode, changed };
}

function rewriteStoreUrls(store, urlMap) {
  if (!store || !urlMap || urlMap.size === 0) return 0;
  let rewrittenRefs = 0;
  const replacer = str => {
    const direct = urlMap.get(str);
    if (direct) {
      rewrittenRefs += 1;
      return direct;
    }
    if (str.includes('/api/sync/media/') || str.includes('/api/sync/audio/')) {
      let updated = str;
      for (const [oldUrl, newUrl] of urlMap.entries()) {
        if (updated.includes(oldUrl)) {
          updated = updated.split(oldUrl).join(newUrl);
          rewrittenRefs += 1;
        }
      }
      return updated;
    }
    return str;
  };
  for (const key of ['tests', 'users', 'attempts', 'rooms', 'paymentConfig', 'speakingForecast']) {
    if (!store[key]) continue;
    const res = rewriteStringsDeep(store[key], replacer);
    if (res.changed) {
      store[key] = res.value;
    }
  }
  return rewrittenRefs;
}

async function flushPendingR2Media(store) {
  if (!isR2Configured() || !store?._pendingR2Media || store._pendingR2Media.size === 0) {
    return { uploaded: 0, failed: 0 };
  }
  const entries = Array.from(store._pendingR2Media.entries());
  store._pendingR2Media.clear();
  let uploaded = 0;
  let failed = 0;
  const fallbackMap = new Map();

  for (const [mediaId, item] of entries) {
    const key = `media/${mediaId}`;
    try {
      const exists = await r2ObjectExists(key);
      if (!exists) {
        await uploadBufferToR2({
          key,
          buffer: item.buffer,
          contentType: item.mimeType,
          cacheControl: 'public, max-age=31536000, immutable'
        });
      }
      uploaded += 1;
    } catch (err) {
      failed += 1;
      console.error(`[R2 Offload] Failed uploading ${key}, falling back to local URL:`, err?.message || err);
      fallbackMap.set(buildR2PublicUrl(key), `/api/sync/media/${mediaId}`);
    }
  }
  if (fallbackMap.size > 0) {
    rewriteStoreUrls(store, fallbackMap);
  }
  return { uploaded, failed };
}

export async function migrateStoreMediaToR2(store) {
  if (!isR2Configured()) {
    return {
      ok: false,
      error: 'Thiếu biến môi trường Cloudflare R2 (R2_ACCOUNT_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL).',
      config: getR2ConfigSummary()
    };
  }
  const inlineChanged = externalizeStoreMedia(store);
  const flushedInline = await flushPendingR2Media(store);

  const { audioIds, mediaIds } = collectReferencedStorageIds(store);
  const allMediaIds = new Set(mediaIds);
  const allAudioIds = new Set(audioIds);

  if (store._mediaDir && fs.existsSync(store._mediaDir)) {
    for (const f of fs.readdirSync(store._mediaDir)) {
      if (f.endsWith('.bin')) {
        const clean = sanitizeMediaId(f.slice(0, -4));
        if (clean) allMediaIds.add(clean);
      }
    }
  }
  if (store._audioDir && fs.existsSync(store._audioDir)) {
    for (const f of fs.readdirSync(store._audioDir)) {
      if (f.endsWith('.bin')) {
        const clean = sanitizeAudioId(f.slice(0, -4));
        if (clean) allAudioIds.add(clean);
      }
    }
  }

  const urlMap = new Map();
  let migratedMedia = 0;
  let migratedAudio = 0;
  let skippedExisting = 0;
  let failed = flushedInline.failed;

  for (const mediaId of allMediaIds) {
    const rec = loadMediaRecord(store, mediaId);
    if (!rec?.buffer?.length) continue;
    const key = `media/${mediaId}`;
    try {
      const exists = await r2ObjectExists(key);
      if (exists) {
        skippedExisting += 1;
      } else {
        await uploadBufferToR2({
          key,
          buffer: rec.buffer,
          contentType: rec.meta?.mimeType || 'application/octet-stream',
          cacheControl: 'public, max-age=31536000, immutable'
        });
        migratedMedia += 1;
      }
      urlMap.set(`/api/sync/media/${mediaId}`, buildR2PublicUrl(key));
    } catch (err) {
      failed += 1;
      console.error(`[R2 Migrate] Failed media ${mediaId}:`, err?.message || err);
    }
  }

  for (const audioId of allAudioIds) {
    const rec = loadAudioRecord(store, audioId);
    if (!rec?.buffer?.length) continue;
    const cleanMime = cleanAudioMimeType(rec.meta?.mimeType || 'audio/mpeg');
    const ext = rec.meta?.ext || inferAudioExtension(cleanMime) || 'mp3';
    const key = `audio/${audioId}.${ext}`;
    try {
      const exists = await r2ObjectExists(key);
      if (exists) {
        skippedExisting += 1;
      } else {
        await uploadBufferToR2({
          key,
          buffer: rec.buffer,
          contentType: cleanMime,
          cacheControl: 'public, max-age=31536000, immutable'
        });
        migratedAudio += 1;
      }
      urlMap.set(`/api/sync/audio/${audioId}`, buildR2PublicUrl(key));
    } catch (err) {
      failed += 1;
      console.error(`[R2 Migrate] Failed audio ${audioId}:`, err?.message || err);
    }
  }

  const rewrittenRefs = rewriteStoreUrls(store, urlMap);
  return {
    ok: true,
    r2: getR2ConfigSummary(),
    externalizedInlineCount: inlineChanged ? flushedInline.uploaded : 0,
    migratedMedia,
    migratedAudio,
    skippedExisting,
    rewrittenRefs,
    failed
  };
}

/** Hydrate persisted JSON state into `store`, keeping malformed/missing fields safe. */
function applyParsedStoreSnapshot(store, parsed) {
  if (!parsed || typeof parsed !== 'object') return;
  store.version = Number(parsed.version) || 0;
  store.seeded = Boolean(parsed.seeded);
  store._protectedCredentialsVersion = Number(parsed._protectedCredentialsVersion) || 0;
  if (parsed.seededTags && typeof parsed.seededTags === 'object') {
    store.seededTags = { ...parsed.seededTags };
  }
  if (Array.isArray(parsed.deletedTestIds)) {
    store.deletedTestIds = parsed.deletedTestIds;
  }
  if (Array.isArray(parsed.deletedUserIds)) {
    store.deletedUserIds = parsed.deletedUserIds;
  }
  if (parsed.rooms && typeof parsed.rooms === 'object') {
    store.rooms = {};
    Object.entries(parsed.rooms).forEach(([pin, r]) => {
      store.rooms[pin] = normalizeServerRoom(r, pin);
    });
  }
  if (parsed.classes && typeof parsed.classes === 'object') {
    store.classes = {};
    Object.entries(parsed.classes).forEach(([cid, cls]) => {
      const normalized = normalizeClassRecord(cls, cid);
      if (normalized) store.classes[normalized.id] = normalized;
    });
  }
  if (Array.isArray(parsed.tests)) store.tests = parsed.tests;
  if (parsed.essayTownConfig && typeof parsed.essayTownConfig === 'object') {
    store.essayTownConfig = normalizeEssayTownConfig(parsed.essayTownConfig);
  }
  if (parsed.essayTownProfiles && typeof parsed.essayTownProfiles === 'object' && !Array.isArray(parsed.essayTownProfiles)) {
    store.essayTownProfiles = parsed.essayTownProfiles;
  }
  if (Array.isArray(parsed.essayTownTournaments)) {
    store.essayTownTournaments = parsed.essayTownTournaments;
  }
  if (Array.isArray(parsed.attempts)) store.attempts = parsed.attempts;
  if (parsed.teacherNotes && typeof parsed.teacherNotes === 'object') {
    store.teacherNotes = parsed.teacherNotes;
  }
  if (parsed.users && typeof parsed.users === 'object') {
    store.users = parsed.users;
    if (store.users.teacher_ielts?.name === 'Thầy Minh IELTS Master') {
      store.users.teacher_ielts = {
        ...store.users.teacher_ielts,
        name: 'Ms. Như — IELTS Nha Trang'
      };
    }
  }
  if (Array.isArray(parsed.customVocabTopics)) {
    store.customVocabTopics = parsed.customVocabTopics.filter(t => t?.id && t?.label && typeof t?.text === 'string');
  }
  if (Array.isArray(parsed.hiddenPresetVocabKeys)) {
    store.hiddenPresetVocabKeys = Array.from(
      new Set(parsed.hiddenPresetVocabKeys.map(k => String(k || '').trim()).filter(Boolean))
    );
  }
  if (parsed.dailyFolderLabels && typeof parsed.dailyFolderLabels === 'object' && !Array.isArray(parsed.dailyFolderLabels)) {
    const cleanLabels = {};
    Object.entries(parsed.dailyFolderLabels).forEach(([k, v]) => {
      const key = String(k || '').trim().slice(0, 80);
      const val = String(v || '').trim().slice(0, 100);
      if (key && val) cleanLabels[key] = val;
    });
    store.dailyFolderLabels = cleanLabels;
  }
  if (Array.isArray(parsed.dailyCustomFolders)) {
    store.dailyCustomFolders = parsed.dailyCustomFolders
      .filter(f => f && typeof f === 'object' && f.id && f.name && f.tabKey)
      .map(f => ({
        id: String(f.id).trim().slice(0, 80),
        tabKey: String(f.tabKey).trim().slice(0, 40),
        parentId: String(f.parentId || '').trim().slice(0, 80),
        name: String(f.name).trim().slice(0, 100),
        createdAt: Number(f.createdAt) || Date.now()
      }))
      .slice(0, 500);
  }
  if (parsed.speakingForecast && typeof parsed.speakingForecast === 'object') {
    store.speakingForecast = normalizeSpeakingForecastBank(parsed.speakingForecast);
  }
  if (Array.isArray(parsed.speakingForecastHistory)) {
    store.speakingForecastHistory = parsed.speakingForecastHistory
      .filter(h => h && h.id && h.bank && typeof h.bank === 'object')
      .slice(0, 10);
  }
  if (Array.isArray(parsed.customTitles)) {
    store.customTitles = parsed.customTitles.filter(t => t?.id && t?.label).slice(0, 60);
  }
  if (Array.isArray(parsed.gamePracticeLeaderboard)) {
    store.gamePracticeLeaderboard = parsed.gamePracticeLeaderboard
      .filter(e => e && e.username && Number.isFinite(Number(e.score)))
      .slice(0, 300);
  }
  if (Array.isArray(parsed.knightPvpLeaderboard)) {
    store.knightPvpLeaderboard = parsed.knightPvpLeaderboard
      .filter(e => e && e.username && Number.isFinite(Number(e.rp)))
      .slice(0, 250);
  }
  if (typeof parsed.knightPvpSeasonKey === 'string' && /^\d{4}-Q[1-4]$/.test(parsed.knightPvpSeasonKey.trim())) {
    store.knightPvpSeasonKey = parsed.knightPvpSeasonKey.trim();
  }
  if (Array.isArray(parsed.archivedKnightPvpSeasons)) {
    store.archivedKnightPvpSeasons = parsed.archivedKnightPvpSeasons
      .filter(s => s && typeof s === 'object' && s.seasonKey)
      .slice(0, 24);
  }
  if (Array.isArray(parsed.archivedPrevWeekGameEntries)) {
    store.archivedPrevWeekGameEntries = parsed.archivedPrevWeekGameEntries
      .filter(e => e && e.username && Number.isFinite(Number(e.score)))
      .slice(0, 250);
  }
  if (parsed.knightGachaConfig && typeof parsed.knightGachaConfig === 'object') {
    store.knightGachaConfig = normalizeKnightGachaConfig(parsed.knightGachaConfig);
  }
  if (typeof parsed.catalogVersion === 'number' && Number.isFinite(parsed.catalogVersion) && parsed.catalogVersion >= 1) {
    store.catalogVersion = parsed.catalogVersion;
  } else {
    store.catalogVersion = Math.max(1, Number(store.catalogVersion) || 1);
  }
  if (typeof parsed.liveVersion === 'number' && Number.isFinite(parsed.liveVersion) && parsed.liveVersion >= 1) {
    store.liveVersion = parsed.liveVersion;
  } else {
    store.liveVersion = Math.max(1, Number(parsed.version) || Number(store.version) || 1);
  }
  if (typeof parsed.gameVersion === 'number' && Number.isFinite(parsed.gameVersion) && parsed.gameVersion >= 1) {
    store.gameVersion = parsed.gameVersion;
  } else {
    store.gameVersion = Math.max(1, Number(store.gameVersion) || 1);
  }
  if (Array.isArray(parsed.adminFeedbacks)) {
    store.adminFeedbacks = parsed.adminFeedbacks
      .map(normalizeFeedbackItem)
      .filter(Boolean);
  }
  if (Array.isArray(parsed.deletedTests)) {
    store.deletedTests = pruneExpiredDeletedTests(parsed.deletedTests, Date.now());
  }
  if (Array.isArray(parsed.adminAuditLogs)) {
    store.adminAuditLogs = parsed.adminAuditLogs
      .filter(e => e && typeof e === 'object' && e.action)
      .slice(0, ADMIN_AUDIT_LOG_LIMIT);
  }
  if (Array.isArray(parsed.vouchers)) {
    store.vouchers = parsed.vouchers
      .map(v => normalizeVoucherRecord(v))
      .filter(Boolean);
  }
  if (Array.isArray(parsed.notifications)) {
    store.notifications = parsed.notifications.filter(n => n?.id && n?.title).slice(0, 80);
  }
  if (parsed.aiConfig && typeof parsed.aiConfig === 'object') {
    store.aiConfig = {
      geminiApiKey: sanitizeServerGeminiKey(parsed.aiConfig.geminiApiKey || '')
    };
  }
  if (Array.isArray(parsed.aiUsageLogs)) {
    store.aiUsageLogs = parsed.aiUsageLogs
      .filter(e => e && e.timestamp && e.model)
      .slice(0, SERVER_AI_USAGE_LOG_LIMIT);
  }
  if (parsed.paymentConfig && typeof parsed.paymentConfig === 'object') {
    store.paymentConfig = normalizePaymentConfig(parsed.paymentConfig);
  }
  if (parsed.paymentSecrets && typeof parsed.paymentSecrets === 'object') {
    store.paymentSecrets = {
      bankBridgeSecret: String(parsed.paymentSecrets.bankBridgeSecret || '').trim(),
      sepayApiKey: String(parsed.paymentSecrets.sepayApiKey || '').trim(),
      payosClientId: String(parsed.paymentSecrets.payosClientId || '').trim(),
      payosApiKey: String(parsed.paymentSecrets.payosApiKey || '').trim(),
      payosChecksumKey: String(parsed.paymentSecrets.payosChecksumKey || '').trim()
    };
  }
  if (Array.isArray(parsed.bankBridgeLogs)) {
    store.bankBridgeLogs = parsed.bankBridgeLogs
      .filter(entry => entry && typeof entry === 'object' && entry.at)
      .slice(0, 40);
  }
  if (Array.isArray(parsed.paymentOrders)) {
    store.paymentOrders = parsed.paymentOrders.filter(o => o && o.orderCode && o.username).slice(0, 500);
  }
  if (Array.isArray(parsed.paymentTransactions)) {
    store.paymentTransactions = parsed.paymentTransactions
      .filter(tx => tx && tx.id && tx.username)
      .slice(0, 500);
  } else if (Array.isArray(store.paymentOrders) && store.paymentOrders.length > 0) {
    // Backfill historical paid orders into paymentTransactions on upgrade
    store.paymentTransactions = store.paymentOrders
      .filter(o => o && o.status === 'paid' && o.username)
      .slice(0, 500)
      .map(o => ({
        id: `ptx_${o.orderCode}`,
        orderCode: o.orderCode,
        username: o.username,
        userName: store.users?.[o.username]?.name || o.username,
        itemType: o.itemType || 'cover',
        itemLabel: o.itemLabel || 'Thanh toán',
        amount: Math.max(0, Math.round(Number(o.paidAmount || o.amount) || 0)),
        status: 'paid',
        gateway: o.gateway || 'auto',
        txId: o.txId || '',
        note: '',
        paidAt: Number(o.paidAt) || Number(o.createdAt) || Date.now(),
        createdAt: Number(o.createdAt) || Number(o.paidAt) || Date.now()
      }));
  }
  if (Array.isArray(parsed.financeExpenses)) {
    store.financeExpenses = parsed.financeExpenses.map(normalizeFinanceExpense).filter(Boolean).slice(0, 500);
  }
  if (parsed.financeConfig && typeof parsed.financeConfig === 'object') {
    store.financeConfig = {
      ...(store.financeConfig || {}),
      usdToVndRate: Number(parsed.financeConfig.usdToVndRate) || 25_500,
      autoSyncEnabled: parsed.financeConfig.autoSyncEnabled !== false,
      seededDefaults: Boolean(parsed.financeConfig.seededDefaults)
    };
  }
  ensureFinanceStateOnStore(store);
  if (Array.isArray(parsed.processedWebhookTxIds)) {
    store.processedWebhookTxIds = parsed.processedWebhookTxIds.map(String).filter(Boolean).slice(0, 500);
  }
  if (parsed.mailConfig && typeof parsed.mailConfig === 'object') {
    store.mailConfig = {
      ...(store.mailConfig || {}),
      provider: ['resend', 'brevo', 'smtp', 'apps_script', 'none'].includes(parsed.mailConfig.provider) ? parsed.mailConfig.provider : 'none',
      resendApiKey: String(parsed.mailConfig.resendApiKey || '').trim(),
      brevoApiKey: String(parsed.mailConfig.brevoApiKey || '').trim(),
      appsScriptUrl: String(parsed.mailConfig.appsScriptUrl || '').trim(),
      smtpHost: String(parsed.mailConfig.smtpHost || '').trim(),
      smtpPort: Number(parsed.mailConfig.smtpPort) || 465,
      smtpSecure: parsed.mailConfig.smtpSecure !== false,
      smtpUser: String(parsed.mailConfig.smtpUser || '').trim(),
      smtpPass: String(parsed.mailConfig.smtpPass || '').trim(),
      fromEmail: String(parsed.mailConfig.fromEmail || '').trim(),
      fromName: String(parsed.mailConfig.fromName || 'IELTS Nha Trang — Ms. Như').trim()
    };
  }
  if (typeof parsed._authSecret === 'string' && parsed._authSecret.length >= 32) {
    store._authSecret = parsed._authSecret;
  }
  const unlockCutoffMs = Date.now() - 24 * 60 * 60 * 1000;
  if (parsed.unlockedExamRooms && typeof parsed.unlockedExamRooms === 'object') {
    const clean = {};
    Object.entries(parsed.unlockedExamRooms).forEach(([k, ts]) => {
      const n = Number(ts);
      if (k && Number.isFinite(n) && n >= unlockCutoffMs) clean[k] = n;
    });
    store.unlockedExamRooms = clean;
  }
  if (parsed.unlockedSpeakingRooms && typeof parsed.unlockedSpeakingRooms === 'object') {
    const clean = {};
    Object.entries(parsed.unlockedSpeakingRooms).forEach(([k, ts]) => {
      const n = Number(ts);
      if (k && Number.isFinite(n) && n >= unlockCutoffMs) clean[k] = n;
    });
    store.unlockedSpeakingRooms = clean;
  }
}

function reconcileTestScopedClozeAndQuestions(test) {
  if (!test || typeof test !== 'object') return { test, changed: false };
  let nextTest = test;
  let changed = false;

  if (test.reading && Array.isArray(test.reading.passages) && test.reading.passages.length > 1 && Array.isArray(test.reading.questions)) {
    const res = reconcileScopedClozeAndQuestions({
      items: test.reading.passages,
      allQuestions: test.reading.questions,
      scopeField: 'passageIdx'
    });
    if (res.changed) {
      nextTest = {
        ...nextTest,
        reading: {
          ...nextTest.reading,
          passages: res.items,
          clozeText: res.items[0]?.clozeText || '',
          questions: res.questions
        }
      };
      changed = true;
    }
  }

  if (test.listening && Array.isArray(test.listening.tracks) && test.listening.tracks.length > 1 && Array.isArray(test.listening.questions)) {
    const res = reconcileScopedClozeAndQuestions({
      items: test.listening.tracks,
      allQuestions: test.listening.questions,
      scopeField: 'trackIdx'
    });
    if (res.changed) {
      nextTest = {
        ...nextTest,
        listening: {
          ...nextTest.listening,
          tracks: res.items,
          clozeText: res.items[0]?.clozeText || '',
          questions: res.questions
        }
      };
      changed = true;
    }
  }

  return { test: nextTest, changed };
}

const WESTERN_CELEBRITY_HEADINGS = [
  'i. Why it is necessary to explain the meaning of the word celebrity',
  'ii. The influence of non-human celebrities on societies',
  'iii. The impact of broadcasting on concepts of celebrity',
  'iv. Creativity having greater value',
  'v. Admiration for physical achievement',
  'vi. The advantages of celebrity status in the ancient world',
  'vii. A result of hardship',
  'viii. Literacy and widespread celebrity',
  'ix. Attitudes of celebrities towards the media',
  'x. The original definition of celebrity'
];

const WESTERN_CELEBRITY_HEADING_KEYS = [
  'x. The original definition of celebrity',
  'vi. The advantages of celebrity status in the ancient world',
  'v. Admiration for physical achievement',
  'ii. The influence of non-human celebrities on societies',
  'iv. Creativity having greater value',
  'viii. Literacy and widespread celebrity',
  'iii. The impact of broadcasting on concepts of celebrity'
];

const WESTERN_CELEBRITY_TAIL_KEYS = ['D', 'A', 'C', 'newspapers', 'appearance', 'audience'];

function reconcileReadingMatchingHeadingsInTest(test) {
  if (!test || typeof test !== 'object' || !test.reading || typeof test.reading !== 'object') {
    return { test, changed: false };
  }
  const rawQuestions = Array.isArray(test.reading.questions) ? test.reading.questions : [];
  if (rawQuestions.length === 0) return { test, changed: false };

  const passages = Array.isArray(test.reading.passages) && test.reading.passages.length > 0
    ? test.reading.passages
    : [{ title: test.title || '', passageText: test.reading.passageText || '' }];

  let changed = false;
  let workingQuestions = rawQuestions.map(q => (q && typeof q === 'object' ? { ...q } : q));

  // 1. Generic rescue: restore List of Headings from sibling options / instruction / passageText
  passages.forEach((p, pIdx) => {
    const pText = String(p?.passageText || '');
    const matchingIndexes = [];
    const subset = [];
    workingQuestions.forEach((q, idx) => {
      const qPIdx = Number.isInteger(q?.passageIdx) ? q.passageIdx : 0;
      if (passages.length === 1 || qPIdx === pIdx) {
        matchingIndexes.push(idx);
        subset.push(q);
      }
    });
    if (subset.length === 0) return;
    const repaired = repairMatchingHeadingsOptionsForPassage(subset, pText);
    for (let k = 0; k < repaired.length; k += 1) {
      if (JSON.stringify(repaired[k]) !== JSON.stringify(subset[k])) {
        workingQuestions[matchingIndexes[k]] = repaired[k];
        changed = true;
      }
    }
  });

  // 2. Targeted idempotent repair for Reading 10 ("A study of western celebrity", Q14–26)
  //    whose Roman-numeral heading texts were swallowed during earlier PDF extraction
  passages.forEach((p, pIdx) => {
    const pTitle = String(p?.title || '');
    const pText = String(p?.passageText || '');
    const testTitle = String(test?.title || '');
    const isWesternCelebrityPassage =
      /celebrity-obsessed\s+culture/i.test(pText) ||
      /study\s+of\s+western\s+celebrity/i.test(`${pTitle} ${pText} ${testTitle}`);
    if (!isWesternCelebrityPassage) return;

    const pEntryIndices = [];
    workingQuestions.forEach((q, idx) => {
      const qPIdx = Number.isInteger(q?.passageIdx) ? q.passageIdx : 0;
      if (passages.length === 1 || qPIdx === pIdx) {
        pEntryIndices.push(idx);
      }
    });
    pEntryIndices.sort((a, b) => {
      const na = Number(workingQuestions[a]?.questionNumber) || (a + 1);
      const nb = Number(workingQuestions[b]?.questionNumber) || (b + 1);
      return na - nb;
    });

    const headingEntries = pEntryIndices.slice(0, 7);
    const looksLikeParagraphHeadings =
      headingEntries.length === 7 &&
      headingEntries.every(idx => {
        const q = workingQuestions[idx];
        return (
          q?.type === 'matching_headings' ||
          /\bparagraph\s+[A-G]\b/i.test(String(q?.question || ''))
        );
      });
    if (!looksLikeParagraphHeadings) return;

    headingEntries.forEach((idx, relIdx) => {
      const q = workingQuestions[idx];
      const targetKey = WESTERN_CELEBRITY_HEADING_KEYS[relIdx];
      const currOpts = Array.isArray(q.options) ? q.options : [];
      const optsEqual =
        currOpts.length === WESTERN_CELEBRITY_HEADINGS.length &&
        currOpts.every((o, i) => String(o || '').trim() === WESTERN_CELEBRITY_HEADINGS[i]);
      const nextInstr = 'Choose the correct heading for each paragraph from the list of headings below.';
      if (
        q.type !== 'matching_headings' ||
        !optsEqual ||
        q.instruction !== nextInstr ||
        q.correctAnswer !== targetKey
      ) {
        workingQuestions[idx] = {
          ...q,
          type: 'matching_headings',
          options: [...WESTERN_CELEBRITY_HEADINGS],
          instruction: nextInstr,
          correctAnswer: targetKey
        };
        changed = true;
      }
    });

    const tailEntries = pEntryIndices.slice(7, 13);
    tailEntries.forEach((idx, relIdx) => {
      const q = workingQuestions[idx];
      const rawKey = WESTERN_CELEBRITY_TAIL_KEYS[relIdx];
      if (!q || !rawKey) return;
      const opts = Array.isArray(q.options) ? q.options.filter(Boolean) : [];
      const resolvedKey =
        relIdx < 3 && opts.length > 0
          ? (matchChoiceOption(rawKey, opts) || rawKey)
          : rawKey;
      if (String(q.correctAnswer || '').trim() !== resolvedKey) {
        workingQuestions[idx] = {
          ...q,
          correctAnswer: resolvedKey
        };
        changed = true;
      }
    });
  });

  if (!changed) return { test, changed: false };
  return {
    test: {
      ...test,
      reading: {
        ...test.reading,
        questions: workingQuestions
      }
    },
    changed: true
  };
}

function reconcileAllTestsScopedClozeInStore(store) {
  if (!store || !Array.isArray(store.tests)) return false;
  let anyChanged = false;
  const nextTests = store.tests.map(t => {
    const res1 = reconcileTestScopedClozeAndQuestions(t);
    const res2 = reconcileReadingMatchingHeadingsInTest(res1.test);
    if (res1.changed || res2.changed) anyChanged = true;
    return res2.test;
  });
  if (anyChanged) {
    store.tests = nextTests;
  }
  return anyChanged;
}

export function enforceDailyWritingAntiCheatOnTest(test) {
  if (!test || typeof test !== 'object') return { test, changed: false };
  const isSingleWriting =
    test.testMode === 'single_skill' &&
    (test.focusSkill === 'writing' ||
      (!test.focusSkill && Array.isArray(test.sectionOrder) && test.sectionOrder.length === 1 && test.sectionOrder[0] === 'writing'));
  if (!isSingleWriting) return { test, changed: false };
  // Respect explicit teacher opt-out only if teacher intentionally toggled off after migration
  if (test.antiCheatExplicitlyDisabled === true) {
    return { test, changed: false };
  }
  const desiredAllowInternal =
    test.allowInternalCopyPasteExplicit === true ? Boolean(test.allowInternalCopyPaste) : false;
  if (test.antiCheatEnabled === true && test.allowInternalCopyPaste === desiredAllowInternal) {
    return { test, changed: false };
  }
  return {
    test: {
      ...test,
      antiCheatEnabled: true,
      allowInternalCopyPaste: desiredAllowInternal
    },
    changed: true
  };
}

export function reconcileDailyWritingAntiCheatInStore(store) {
  if (!store || !Array.isArray(store.tests)) return false;
  let anyChanged = false;
  const nextTests = store.tests.map(t => {
    const res = enforceDailyWritingAntiCheatOnTest(t);
    if (res.changed) anyChanged = true;
    return res.test;
  });
  if (anyChanged) {
    store.tests = nextTests;
  }
  return anyChanged;
}

/**
 * Create a sync store optionally backed by a JSON file on disk (debounced writes).
 * Keeps existing in-memory behavior when `persistFile` is empty.
 */
export function createPersistentSyncStore(persistFile = '', { onPersistError = null } = {}) {
  const audioDir = persistFile ? path.join(path.dirname(persistFile), 'audio') : '';
  const mediaDir = persistFile ? path.join(path.dirname(persistFile), 'media') : '';
  const store = createInitialStore(audioDir, mediaDir, { skipProtectedAccounts: Boolean(persistFile) });
  store._persistFile = persistFile || '';
  store._persistDir = persistFile ? path.dirname(persistFile) : '';
  store._forensicsDir = persistFile ? path.join(path.dirname(persistFile), 'forensics') : '';
  store._forensicsMem = new Map();
  store._activeSessionsFile = persistFile ? path.join(path.dirname(persistFile), 'active-exam-sessions.json') : '';
  const bootTimestamp = Date.now();
  const backupFile = persistFile ? `${persistFile}.bak` : '';
  let lastDiskMtimeMs = 0;
  let lastStatCheckedAt = 0;
  let hadExistingFile = false;
  let loadedFromDisk = false;

  const tryLoadJsonFile = (filePath) => {
    if (!filePath || !fs.existsSync(filePath)) return false;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    applyParsedStoreSnapshot(store, parsed);
    lastDiskMtimeMs = fs.statSync(filePath).mtimeMs || Date.now();
    return true;
  };

  if (persistFile) {
    try {
      if (fs.existsSync(persistFile)) {
        hadExistingFile = true;
        loadedFromDisk = tryLoadJsonFile(persistFile);
      }
    } catch (err) {
      console.error(`[LexiPrep Sync] Failed reading primary store (${persistFile}), trying backup:`, err?.message || err);
    }
    if (!loadedFromDisk && backupFile && fs.existsSync(backupFile)) {
      try {
        loadedFromDisk = tryLoadJsonFile(backupFile);
        if (loadedFromDisk) {
          console.warn(`[LexiPrep Sync] Recovered store cleanly from backup: ${backupFile}`);
        }
      } catch (bakErr) {
        console.error(`[LexiPrep Sync] Failed reading backup store (${backupFile}):`, bakErr?.message || bakErr);
      }
    }
  }
  const seedInitializedOnBoot = !store.seeded ? seedCanonicalDefaults(store) : false;
  const protectedChanged = ensureProtectedAccounts(store);
  let seedMergedOnBoot = false;
  if (loadedFromDisk && store.seeded && Array.isArray(DEFAULT_TESTS)) {
    const deletedSet = new Set(Array.isArray(store.deletedTestIds) ? store.deletedTestIds : []);
    if (!store.seededTags || typeof store.seededTags !== 'object') store.seededTags = {};
    if (!Array.isArray(store.tests)) store.tests = [];
    DEFAULT_TESTS.forEach(dt => {
      if (!dt?.id || !dt?.seedTag) return;
      if (store.seededTags[dt.seedTag]) return;
      store.seededTags[dt.seedTag] = true;
      if (!deletedSet.has(dt.id) && !store.tests.some(t => t?.id === dt.id)) {
        store.tests = [...store.tests, dt];
      }
      seedMergedOnBoot = true;
    });
  }

  const mediaMigratedOnBoot = externalizeStoreMedia(store);
  const testsClozeRepairedOnBoot = reconcileAllTestsScopedClozeInStore(store);
  const dailyWritingAntiCheatMigratedOnBoot = reconcileDailyWritingAntiCheatInStore(store);
  const attemptsRepairedOnBoot = reconcileAllStaleAttemptsInStore(store);
  const mondayResetOnBoot = ensureWeeklyMondayReset(store, bootTimestamp);
  const pvpRebackedOnBoot = rebackKnightPvpLeaderboardInStore(store, {
    nowMs: bootTimestamp,
    backupFile
  });
  const pvpQuarterResetOnBoot = ensureQuarterlyPvpSeasonReset(store, bootTimestamp);
  if (
    testsClozeRepairedOnBoot ||
    dailyWritingAntiCheatMigratedOnBoot ||
    attemptsRepairedOnBoot ||
    mondayResetOnBoot ||
    pvpRebackedOnBoot ||
    pvpQuarterResetOnBoot
  ) {
    store.version += 1;
    if (testsClozeRepairedOnBoot || dailyWritingAntiCheatMigratedOnBoot) {
      store.catalogVersion = (Number(store.catalogVersion) || 1) + 1;
    }
    if (pvpRebackedOnBoot || pvpQuarterResetOnBoot) {
      store.liveVersion = (Number(store.liveVersion) || 1) + 1;
      store.gameVersion = (Number(store.gameVersion) || 1) + 1;
    }
  }

  let writeTimer = null;
  const writeStoreSync = () => {
    if (!persistFile) return;
    const performWrite = (skipBackup = false) => {
      const tmpFile = `${persistFile}.${process.pid}.${Date.now()}.tmp`;
      try {
        fs.mkdirSync(path.dirname(persistFile), { recursive: true });
        const {
          _audioDir,
          _audioMem,
          _mediaDir,
          _mediaMem,
          _mediaCache,
          _ttsCache,
          _persistFile,
          _persistDir,
          _gcTimer,
          _rateLimits,
          _otpChallenges,
          _unlockedSpeakingRooms,
          _unlockedExamRooms,
          _processedGameMatchIds,
          _knightPvpQueue,
          _knightPvpMatches,
          _knightPvpRooms,
          _dailyRankCache,
          _bootId,
          _buildId,
          _localMutated,
          _notifier,
          _quickTranslateCache,
          _essayTownGradeCache,
          _aiInFlight,
          _pendingR2Media,
          _stopChatSweep,
          _examSessions,
          _activeExamSessionByUser,
          _forensicsDir,
          _forensicsMem,
          _activeSessionsFile,
          ...serializableStore
        } = store;
        const serialized = JSON.stringify(serializableStore);
        fs.writeFileSync(tmpFile, serialized, 'utf8');
        if (!skipBackup && fs.existsSync(persistFile) && backupFile) {
          try {
            fs.copyFileSync(persistFile, backupFile);
          } catch {}
        }
        fs.renameSync(tmpFile, persistFile);
        lastDiskMtimeMs = fs.statSync(persistFile).mtimeMs || Date.now();
      } catch (err) {
        try {
          if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
        } catch {}
        throw err;
      }
    };

    try {
      performWrite(false);
    } catch (err) {
      if (isDiskFullError(err)) {
        pruneOrphanStorageFiles(store, { minAgeMs: 5 * 60 * 1000, removeBackupOnEmergency: true });
        try {
          performWrite(true);
          return;
        } catch (retryErr) {
          console.error(`[LexiPrep Sync] Failed persisting store to ${persistFile} after GC:`, retryErr?.message || retryErr);
          try {
            onPersistError?.(retryErr, persistFile);
          } catch {}
          return;
        }
      }
      console.error(`[LexiPrep Sync] Failed persisting store to ${persistFile}:`, err?.message || err);
      try {
        onPersistError?.(err, persistFile);
      } catch {}
    }
  };

  // Persist protected default accounts, _authSecret, migrated media, rebacked PvP ranks & repaired objective scores immediately on boot
  if (
    persistFile &&
    (!hadExistingFile ||
      (loadedFromDisk &&
        (protectedChanged ||
          seedInitializedOnBoot ||
          seedMergedOnBoot ||
          mediaMigratedOnBoot ||
          testsClozeRepairedOnBoot ||
          dailyWritingAntiCheatMigratedOnBoot ||
          attemptsRepairedOnBoot ||
          pvpRebackedOnBoot ||
          pvpQuarterResetOnBoot)))
  ) {
    if (mediaMigratedOnBoot) {
      console.log('[LexiPrep Sync] Migrated inline Base64 media to cached /api/sync/media/ files.');
    }
    if (testsClozeRepairedOnBoot) {
      console.log('[LexiPrep Sync] Reconciled misplaced cross-passage/part cloze sections and duplicate ghost blanks.');
    }
    if (attemptsRepairedOnBoot) {
      console.log('[LexiPrep Sync] Reconciled stale objective Listening/Reading attempt scores against current answer keys.');
    }
    writeStoreSync();
  }

  // Reload any active Mock Test 300k sessions from /data/active-exam-sessions.json after server restart
  const restoredActiveSessions = loadActiveExamSessionsSidecar(store);
  if (restoredActiveSessions > 0) {
    console.log(`[ExamSession Sidecar] Restored ${restoredActiveSessions} active Mock Test 300k session(s) from disk.`);
  }

  // Safely prune unreferenced audio/media/tmp files older than 1 hour on boot & every 6 hours
  if (persistFile) {
    try {
      pruneOrphanStorageFiles(store, { minAgeMs: 60 * 60 * 1000 });
    } catch {}
    store._gcTimer = setInterval(() => {
      try {
        pruneOrphanStorageFiles(store, { minAgeMs: 60 * 60 * 1000 });
      } catch {}
    }, 6 * 60 * 60 * 1000);
    store._gcTimer.unref?.();
  }

  /**
   * During overlapping rolling deployments, adopt the old container's final SIGTERM flush
   * if disk has a newer higher-version snapshot and this instance has not mutated yet.
   */
  const syncFromDiskIfNewer = () => {
    if (!persistFile || store._localMutated) return false;
    const now = Date.now();
    if (now - bootTimestamp > 30_000) return false;
    if (now - lastStatCheckedAt < 350) return false;
    lastStatCheckedAt = now;
    try {
      if (!fs.existsSync(persistFile)) return false;
      const stat = fs.statSync(persistFile);
      if (!stat || stat.mtimeMs <= lastDiskMtimeMs + 1) return false;
      const parsed = JSON.parse(fs.readFileSync(persistFile, 'utf8'));
      lastDiskMtimeMs = stat.mtimeMs;
      if (parsed && typeof parsed === 'object' && Number(parsed.version) > Number(store.version)) {
        applyParsedStoreSnapshot(store, parsed);
        ensureProtectedAccounts(store);
        externalizeStoreMedia(store);
        const dwMigrated = reconcileDailyWritingAntiCheatInStore(store);
        const staleRepaired = reconcileAllStaleAttemptsInStore(store);
        const pvpRebacked = rebackKnightPvpLeaderboardInStore(store, { nowMs: Date.now(), backupFile });
        const pvpQuarterRolled = ensureQuarterlyPvpSeasonReset(store, Date.now());
        if (dwMigrated || staleRepaired || pvpRebacked || pvpQuarterRolled) {
          store.version += 1;
          if (dwMigrated) {
            store.catalogVersion = (Number(store.catalogVersion) || 1) + 1;
          }
          if (pvpRebacked || pvpQuarterRolled) {
            store.liveVersion = (Number(store.liveVersion) || 1) + 1;
            store.gameVersion = (Number(store.gameVersion) || 1) + 1;
          }
        }
        return true;
      }
    } catch {}
    return false;
  };

  const schedulePersist = () => {
    if (!persistFile) return;
    if (writeTimer) clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      writeTimer = null;
      writeStoreSync();
    }, 200);
    writeTimer.unref?.();
  };

  const flushPersist = () => {
    if (writeTimer) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    writeStoreSync();
  };

  return { store, schedulePersist, flushPersist, syncFromDiskIfNewer };
}

function readJsonBody(req, maxBytes = 24 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on('data', chunk => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function readFlexibleBridgeBody(req, maxBytes = 128 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on('data', chunk => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const rawText = Buffer.concat(chunks).toString('utf8').trim();
      if (!rawText) {
        resolve({});
        return;
      }
      const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
      if (contentType.includes('application/x-www-form-urlencoded')) {
        const params = new URLSearchParams(rawText);
        const obj = {};
        for (const [k, v] of params.entries()) {
          obj[k] = v;
        }
        resolve(obj);
        return;
      }
      try {
        const parsed = JSON.parse(rawText);
        resolve(parsed && typeof parsed === 'object' ? parsed : { text: String(parsed) });
        return;
      } catch {
        // MacroDroid/Tasker templates may inject raw newlines inside JSON string literals.
        if (rawText.startsWith('{') && rawText.endsWith('}')) {
          try {
            const escaped = rawText.replace(/\r?\n/g, '\\n').replace(/\t/g, '\\t');
            const parsed = JSON.parse(escaped);
            if (parsed && typeof parsed === 'object') {
              resolve(parsed);
              return;
            }
          } catch {}
          // Best-effort key extraction if raw quotes broke JSON syntax
          const fallback = { text: rawText };
          const pkgM = /"packageName"\s*:\s*"([^"\r\n]+)"/i.exec(rawText);
          const senderM = /"(?:sender|from)"\s*:\s*"([^"\r\n]+)"/i.exec(rawText);
          const sourceM = /"source"\s*:\s*"([^"\r\n]+)"/i.exec(rawText);
          const titleM = /"(?:title|subject)"\s*:\s*"([^"\r\n]+)"/i.exec(rawText);
          if (pkgM) fallback.packageName = pkgM[1].trim();
          if (senderM) fallback.sender = senderM[1].trim();
          if (sourceM) fallback.source = sourceM[1].trim();
          if (titleM) fallback.title = titleM[1].trim();
          resolve(fallback);
          return;
        }
        resolve({ text: rawText });
      }
    });
    req.on('error', reject);
  });
}

function appendBankBridgeLog(store, entry = {}) {
  if (!Array.isArray(store.bankBridgeLogs)) store.bankBridgeLogs = [];
  const clean = {
    id: `bbl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    at: Date.now(),
    status: String(entry.status || 'unknown').slice(0, 48),
    bank: String(entry.bank || '').slice(0, 16),
    bankName: String(entry.bankName || '').slice(0, 40),
    source: String(entry.source || '').slice(0, 24),
    amount: Number(entry.amount) || 0,
    orderCode: String(entry.orderCode || '').slice(0, 32),
    username: String(entry.username || '').slice(0, 64),
    detail: String(entry.detail || '').slice(0, 180),
    rawPreview: String(entry.rawPreview || '').slice(0, 180)
  };
  store.bankBridgeLogs = [clean, ...store.bankBridgeLogs].slice(0, 40);
  return clean;
}

function readBinaryBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let exceeded = false;
    req.on('data', chunk => {
      if (exceeded) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        exceeded = true;
        req.resume();
        reject(new Error('File ghi âm vượt quá giới hạn 100MB.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!exceeded) resolve(Buffer.concat(chunks, totalBytes));
    });
    req.on('error', error => {
      if (!exceeded) reject(error);
    });
  });
}

function buildPublicAdminSnapshotFields(store, viewer) {
  const superAdmin = store.users?.[SUPER_ADMIN_USERNAME];
  const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
  const supportAdminProfile = superAdmin ? {
    username: SUPER_ADMIN_USERNAME,
    name: superAdmin.name || 'Quản Trị Hệ Thống',
    avatarUrl: superAdmin.avatarUrl || '',
    profileBannerId: superAdmin.profileBannerId || 'ocean',
    profileCoverUrl: superAdmin.profileCoverUrl || '',
    avatarFrameId: superAdmin.avatarFrameId || 'none',
    equippedTitleId: superAdmin.equippedTitleId || 'staff_ielts_10',
    showTitleBadge: superAdmin.showTitleBadge !== false,
    showExamTierBadge: superAdmin.showExamTierBadge !== false,
    grantedTitleIds: Array.isArray(superAdmin.grantedTitleIds) ? superAdmin.grantedTitleIds : [],
    purchasedTitleIds: Array.isArray(superAdmin.purchasedTitleIds) ? superAdmin.purchasedTitleIds : [],
    vipRedNameEnabled: superAdmin.vipRedNameEnabled === true,
    vipNameColor: normalizeVipNameColor(superAdmin.vipNameColor || 'crimson'),
    vipTagEnabled: superAdmin.vipTagEnabled === true,
    vipNeonCoverEnabled:
      superAdmin.vipNeonCoverEnabled !== undefined
        ? superAdmin.vipNeonCoverEnabled === true
        : (superAdmin.vipRedNameEnabled === true || superAdmin.vipTagEnabled === true),
    vipNeonCoverColor: normalizeVipNeonCoverColor(superAdmin.vipNeonCoverColor || 'aurora_rgb'),
    aieoVipExpiresAt: Number(superAdmin.aieoVipExpiresAt) || 0,
    role: 'admin',
    isSystemAdmin: true,
    joinedDate: superAdmin.joinedDate || '2026-01-01',
    studyGoal: superAdmin.studyGoal || 'Quản trị hệ thống & Tiếp nhận góp ý nâng cấp tính năng cho Học viên và Giáo viên'
  } : null;

  const adminFeedbacks = (Array.isArray(store.adminFeedbacks) ? store.adminFeedbacks : [])
    .map(normalizeFeedbackItem)
    .filter(fb => {
      if (!fb || !fb.id) return false;
      if (!fb.isPrivate) return true;
      return isViewerSuperAdmin || fb.authorUsername === viewer?.username;
    });

  const adminPaymentHistory = isViewerSuperAdmin
    ? (Array.isArray(store.paymentTransactions) ? store.paymentTransactions : []).slice(0, 200)
    : [];

  const viewerKey = viewer?.username ? (findUserKeyInStore(store, viewer.username) || viewer.username) : '';
  const myPaymentTransactions = viewerKey
    ? (Array.isArray(store.paymentTransactions) ? store.paymentTransactions : [])
        .filter(tx => tx && String(tx.username || '').toLowerCase() === viewerKey.toLowerCase())
        .slice(0, 100)
    : [];

  return { supportAdminProfile, adminFeedbacks, adminPaymentHistory, myPaymentTransactions };
}

function normalizeClassIdList(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const clean = new Set();
  rawIds.forEach(id => {
    const s = String(id || '').trim().slice(0, 48);
    if (s) clean.add(s);
  });
  return Array.from(clean).slice(0, 30);
}

function normalizeClassRecord(raw, fallbackId = '') {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || fallbackId || '').trim().slice(0, 48);
  if (!id) return null;
  const studentSet = new Set();
  (Array.isArray(raw.studentUsernames) ? raw.studentUsernames : []).forEach(u => {
    const cleanU = String(u || '').trim();
    if (cleanU && cleanU !== SUPER_ADMIN_USERNAME) studentSet.add(cleanU);
  });
  const allowedColors = new Set(['teal', 'indigo', 'rose', 'amber', 'emerald', 'violet']);
  return {
    id,
    name: String(raw.name || 'Lớp mới').trim().slice(0, 80) || 'Lớp mới',
    description: String(raw.description || '').trim().slice(0, 240),
    color: allowedColors.has(raw.color) ? raw.color : 'teal',
    studentUsernames: Array.from(studentSet),
    createdBy: String(raw.createdBy || 'teacher_ielts'),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now()
  };
}

function getViewerClassIdSet(store, username = '') {
  const uname = String(username || '').trim();
  const unameLower = uname.toLowerCase();
  const set = new Set();
  if (!uname || !store?.classes) return set;
  Object.entries(store.classes).forEach(([cid, cls]) => {
    if (!cls || !Array.isArray(cls.studentUsernames)) return;
    if (cls.studentUsernames.some(u => String(u || '').toLowerCase() === unameLower)) {
      set.add(cls.id || cid);
    }
  });
  return set;
}

function resolveClassNamesByIds(store, classIds = []) {
  const cleanIds = normalizeClassIdList(classIds);
  if (cleanIds.length === 0) return [];
  return cleanIds
    .map(cid => store?.classes?.[cid]?.name || '')
    .filter(Boolean);
}

const DAILY_SCOREBOARD_UNASSIGNED_ID = '__unassigned__';

function isEligibleDailyTeamStudent(user) {
  if (!user || typeof user !== 'object' || !user.username) return false;
  if (user.role === 'teacher' || user.isSuperAdmin || user.username === SUPER_ADMIN_USERNAME) return false;
  if (user.isGuest) return false;
  if (isUserSuspended(user)) return false;
  if (user.approved === false || user.active === false) return false;
  return true;
}

function parseAttemptTimestampMs(att) {
  const direct = Number(att?.submittedAtMs);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const parsed = Date.parse(String(att?.submittedAt || ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function compareDailyScoreboardRows(a, b, focusSkill) {
  const aScored = a.score !== null && a.score !== undefined && Number.isFinite(Number(a.score));
  const bScored = b.score !== null && b.score !== undefined && Number.isFinite(Number(b.score));
  if (aScored !== bScored) return aScored ? -1 : 1;

  if (aScored && bScored) {
    if (focusSkill === 'reading') {
      if ((b.pct || 0) !== (a.pct || 0)) return (b.pct || 0) - (a.pct || 0);
      if ((b.correctCount || 0) !== (a.correctCount || 0)) return (b.correctCount || 0) - (a.correctCount || 0);
    } else {
      if (Number(b.score) !== Number(a.score)) return Number(b.score) - Number(a.score);
      if (focusSkill === 'listening' && (b.correctCount || 0) !== (a.correctCount || 0)) {
        return (b.correctCount || 0) - (a.correctCount || 0);
      }
    }
  }

  const aTs = a.submittedAtMs > 0 ? a.submittedAtMs : Number.MAX_SAFE_INTEGER;
  const bTs = b.submittedAtMs > 0 ? b.submittedAtMs : Number.MAX_SAFE_INTEGER;
  if (aTs !== bTs) return aTs - bTs;

  const aDur = a.durationSeconds > 0 ? a.durationSeconds : Number.MAX_SAFE_INTEGER;
  const bDur = b.durationSeconds > 0 ? b.durationSeconds : Number.MAX_SAFE_INTEGER;
  if (aDur !== bDur) return aDur - bDur;

  return String(a.displayName || '').localeCompare(String(b.displayName || ''), 'vi');
}

function isCandidateAttemptBetter(cand, prev, focusSkill) {
  if (!prev) return true;
  if (focusSkill === 'writing') {
    const cGraded = cand.gradingStatus === 'GV đã duyệt' ? 2 : cand.score !== null ? 1 : 0;
    const pGraded = prev.gradingStatus === 'GV đã duyệt' ? 2 : prev.score !== null ? 1 : 0;
    if (cGraded !== pGraded) return cGraded > pGraded;
  }
  return compareDailyScoreboardRows(cand, prev, focusSkill) < 0;
}

function buildDailyTeamScoreboardPayload(store, viewer, { testId = '', classId = '' } = {}) {
  const cleanTestId = String(testId || '').trim();
  if (!cleanTestId) {
    return { status: 400, body: { ok: false, error: 'Thiếu tham số testId.' } };
  }
  const test = (Array.isArray(store?.tests) ? store.tests : []).find(t => t && t.id === cleanTestId);
  if (!test) {
    return { status: 404, body: { ok: false, error: 'Không tìm thấy bài tập Daily.' } };
  }
  const testMode = test.testMode === 'single_skill' ? 'single_skill' : 'full_exam';
  const focusSkill = String(test.focusSkill || '').trim().toLowerCase();
  if (testMode !== 'single_skill' || !['listening', 'reading', 'writing'].includes(focusSkill)) {
    return {
      status: 400,
      body: { ok: false, error: 'Bảng điểm theo lớp chỉ áp dụng cho bài Daily Listening, Reading và Writing.' }
    };
  }

  const isStaff = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
  if (!isStaff && viewer.isGuest) {
    return { status: 403, body: { ok: false, error: 'Tài khoản Khách không có quyền xem bảng điểm Daily Zone.' } };
  }

  const viewerLower = String(viewer.username || '').trim().toLowerCase();
  const eligibleStudentsByLower = new Map();
  Object.values(store?.users || {}).forEach(u => {
    if (!isEligibleDailyTeamStudent(u)) return;
    const lower = String(u.username).trim().toLowerCase();
    eligibleStudentsByLower.set(lower, {
      username: String(u.username).trim(),
      displayName: String(u.name || u.displayName || u.username).trim()
    });
  });

  // Aggregate best valid attempt & attempt count per student for this single Daily test
  const attemptCounts = new Map();
  const bestByLower = new Map();
  const allAttempts = Array.isArray(store?.attempts) ? store.attempts : [];
  for (const a of allAttempts) {
    if (!a || a.testId !== test.id) continue;
    const lower = String(a.studentId || a.studentUsername || '').trim().toLowerCase();
    if (!lower) continue;
    const stu = eligibleStudentsByLower.get(lower);
    if (!stu) continue;
    attemptCounts.set(lower, (attemptCounts.get(lower) || 0) + 1);

    const submittedAtMs = parseAttemptTimestampMs(a);
    const durationSeconds = Math.max(0, Math.round(Number(a.durationSeconds) || 0));
    let row = null;

    if (focusSkill === 'reading') {
      const raw = Math.max(0, Number(a.scores?.reading?.raw) || 0);
      const total = Math.max(0, Number(a.scores?.reading?.total) || 0);
      const clampedRaw = total > 0 ? Math.min(raw, total) : raw;
      const pct = total > 0 ? Math.round((clampedRaw / total) * 100) : 0;
      row = {
        username: stu.username,
        displayName: stu.displayName,
        score: total > 0 ? pct : null,
        band: null,
        correctCount: clampedRaw,
        totalQuestions: total,
        pct,
        scoreText: total > 0 ? `${clampedRaw}/${total} câu (${pct}%)` : '0/0 câu',
        gradingStatus: 'Tự động chấm',
        submittedAt: String(a.submittedAt || ''),
        submittedAtMs,
        durationSeconds,
        isCurrentUser: lower === viewerLower
      };
    } else if (focusSkill === 'listening') {
      const raw = Math.max(0, Number(a.scores?.listening?.raw) || 0);
      const total = Math.max(0, Number(a.scores?.listening?.total) || 0);
      const clampedRaw = total > 0 ? Math.min(raw, total) : raw;
      const rawBand =
        typeof a.scores?.listening?.band === 'number'
          ? a.scores.listening.band
          : typeof a.overallBand === 'number'
          ? a.overallBand
          : null;
      row = {
        username: stu.username,
        displayName: stu.displayName,
        score: rawBand,
        band: rawBand,
        correctCount: clampedRaw,
        totalQuestions: total,
        pct: total > 0 ? Math.round((clampedRaw / total) * 100) : null,
        scoreText: rawBand !== null ? `Band ${rawBand}` : '-',
        gradingStatus: 'Tự động chấm',
        submittedAt: String(a.submittedAt || ''),
        submittedAtMs,
        durationSeconds,
        isCurrentUser: lower === viewerLower
      };
    } else {
      const rawBand =
        typeof a.overallBand === 'number'
          ? a.overallBand
          : typeof a.scores?.writing?.overallBand === 'number'
          ? a.scores.writing.overallBand
          : null;
      const internalStatus = a.teacherGraded
        ? 'GV đã duyệt'
        : a.aiGraded || a.writingAiDetails || rawBand !== null
        ? 'AI đã chấm'
        : 'Chờ GV chấm';
      const hideDraft = !isStaff && !a.teacherGraded;
      const visibleBand = hideDraft ? null : rawBand;
      const visibleStatus = hideDraft ? 'Chờ GV chấm' : internalStatus;
      row = {
        username: stu.username,
        displayName: stu.displayName,
        score: visibleBand,
        band: visibleBand,
        correctCount: null,
        totalQuestions: null,
        pct: null,
        scoreText: hideDraft ? 'Chờ GV duyệt' : visibleBand !== null ? `Band ${visibleBand}` : 'Chưa chấm',
        gradingStatus: visibleStatus,
        submittedAt: String(a.submittedAt || ''),
        submittedAtMs,
        durationSeconds,
        isCurrentUser: lower === viewerLower
      };
    }

    const prev = bestByLower.get(lower);
    if (isCandidateAttemptBetter(row, prev, focusSkill)) {
      bestByLower.set(lower, row);
    }
  }

  // Finalize attemptCount on winning row per student
  for (const [lower, row] of bestByLower.entries()) {
    row.attemptCount = attemptCounts.get(lower) || 1;
  }

  const assignedClassIdSet = new Set(normalizeClassIdList(test.assignedClassIds));
  const assignedUserLowers = new Set();
  const rawClasses = Object.values(store?.classes || {})
    .filter(c => c && typeof c === 'object' && c.id)
    .map(cls => {
      const memberSet = new Set();
      (Array.isArray(cls.studentUsernames) ? cls.studentUsernames : []).forEach(u => {
        const lower = String(u || '').trim().toLowerCase();
        if (lower && eligibleStudentsByLower.has(lower)) {
          memberSet.add(lower);
          assignedUserLowers.add(lower);
        }
      });
      return {
        id: String(cls.id),
        name: String(cls.name || 'Lớp mới').trim(),
        color: String(cls.color || 'teal'),
        isAssigned: assignedClassIdSet.has(String(cls.id)),
        isUnassigned: false,
        memberLowers: Array.from(memberSet)
      };
    })
    .sort((a, b) => {
      if (a.isAssigned !== b.isAssigned) return a.isAssigned ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });

  const unassignedLowers = Array.from(eligibleStudentsByLower.keys()).filter(
    lower => !assignedUserLowers.has(lower)
  );

  let availableTeams;
  if (isStaff) {
    availableTeams = [...rawClasses];
    if (unassignedLowers.length > 0) {
      availableTeams.push({
        id: DAILY_SCOREBOARD_UNASSIGNED_ID,
        name: 'Chưa gán lớp',
        color: 'amber',
        isAssigned: false,
        isUnassigned: true,
        memberLowers: unassignedLowers
      });
    }
  } else {
    const viewerClassSet = getViewerClassIdSet(store, viewer.username);
    availableTeams = rawClasses.filter(c => viewerClassSet.has(c.id));
  }

  const teams = availableTeams.map(t => {
    let submittedCount = 0;
    for (const lower of t.memberLowers) {
      if (bestByLower.has(lower)) submittedCount += 1;
    }
    return {
      id: t.id,
      name: t.name,
      color: t.color,
      isAssigned: t.isAssigned,
      isUnassigned: t.isUnassigned,
      totalMembers: t.memberLowers.length,
      submittedCount,
      notSubmittedCount: Math.max(0, t.memberLowers.length - submittedCount)
    };
  });

  const requestedClassId = String(classId || '').trim();
  let selectedTeam = availableTeams.find(t => t.id === requestedClassId) || null;
  if (!selectedTeam) {
    if (isStaff) {
      selectedTeam =
        availableTeams.find(t => t.isAssigned) ||
        availableTeams.find((_, i) => teams[i]?.submittedCount > 0) ||
        availableTeams[0] ||
        null;
    } else {
      // STRICT RBAC: students are strictly locked to their own class(es)
      selectedTeam = availableTeams[0] || null;
    }
  }

  const assignRanks = (rows) => {
    const sorted = [...rows].sort((a, b) => compareDailyScoreboardRows(a, b, focusSkill));
    let rankCursor = 0;
    return sorted.map(r => {
      const hasScore = r.score !== null && r.score !== undefined && Number.isFinite(Number(r.score));
      if (hasScore) {
        rankCursor += 1;
        return { ...r, rank: rankCursor };
      }
      return { ...r, rank: null };
    });
  };

  let submitted = [];
  let notSubmitted = [];
  let notSubmittedCount = 0;

  if (selectedTeam) {
    const subRows = [];
    const missRows = [];
    for (const lower of selectedTeam.memberLowers) {
      const win = bestByLower.get(lower);
      if (win) {
        subRows.push(win);
      } else {
        const stu = eligibleStudentsByLower.get(lower);
        if (stu) missRows.push({ username: stu.username, displayName: stu.displayName });
      }
    }
    submitted = assignRanks(subRows);
    missRows.sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
    notSubmittedCount = missRows.length;
    notSubmitted = isStaff ? missRows : [];
  }

  // Secondary global Top 10 (eligible non-guest students with a visible numeric score)
  const globalScored = Array.from(bestByLower.values()).filter(
    r => r.score !== null && r.score !== undefined && Number.isFinite(Number(r.score))
  );
  const globalRanked = assignRanks(globalScored);
  const myGlobalIdx = globalRanked.findIndex(r => r.isCurrentUser);
  const globalTop10 = globalRanked.slice(0, 10).map(r => ({
    rank: r.rank,
    username: r.username,
    displayName: r.displayName,
    score: r.score,
    band: r.band,
    correctCount: r.correctCount,
    totalQuestions: r.totalQuestions,
    pct: r.pct,
    scoreText: r.scoreText,
    gradingStatus: r.gradingStatus,
    durationSeconds: r.durationSeconds,
    submittedAt: r.submittedAt,
    isCurrentUser: r.isCurrentUser
  }));

  return {
    status: 200,
    body: {
      ok: true,
      testId: test.id,
      testTitle: String(test.title || ''),
      focusSkill,
      isStaff,
      studentHasNoClass: !isStaff && availableTeams.length === 0,
      teams,
      selectedTeamId: selectedTeam ? selectedTeam.id : '',
      submitted,
      notSubmitted,
      notSubmittedCount,
      globalTop10,
      myGlobalRank: myGlobalIdx >= 0 ? myGlobalIdx + 1 : null
    }
  };
}

function appendStoreNotification(store, notif = {}, viewer = null) {
  const title = String(notif.title || '').trim().slice(0, 140);
  const message = String(notif.message || '').trim().slice(0, 500);
  if (!title || !message) return null;
  const type = ['exam', 'exercise', 'game', 'announcement', 'payment', 'feedback'].includes(notif.type) ? notif.type : 'announcement';
  const targetClassIds = normalizeClassIdList(notif.targetClassIds);
  const targetUsernames = Array.isArray(notif.targetUsernames)
    ? Array.from(new Set(notif.targetUsernames.map(u => String(u || '').trim()).filter(Boolean))).slice(0, 100)
    : [];
  const targetClassNames = Array.isArray(notif.targetClassNames)
    ? notif.targetClassNames.map(s => String(s || '').trim()).filter(Boolean).slice(0, 12)
    : resolveClassNamesByIds(store, targetClassIds);
  const item = {
    id: notif.id || `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    message,
    type,
    testId: notif.testId ? String(notif.testId) : '',
    ...(notif.testTitle ? { testTitle: String(notif.testTitle).trim().slice(0, 160) } : {}),
    ...(Array.isArray(notif.testIds) && notif.testIds.length > 0
      ? { testIds: Array.from(new Set(notif.testIds.map(id => String(id || '').trim()).filter(Boolean))).slice(0, 200) }
      : {}),
    roomPin: notif.roomPin ? String(notif.roomPin) : '',
    ...(notif.roomName ? { roomName: String(notif.roomName).trim().slice(0, 120) } : {}),
    ...(notif.inviteToken ? { inviteToken: String(notif.inviteToken).trim().slice(0, 64) } : {}),
    ...(notif.directAdded ? { directAdded: true } : {}),
    feedbackId: notif.feedbackId ? String(notif.feedbackId).trim().slice(0, 80) : '',
    payerUsername: notif.payerUsername ? String(notif.payerUsername).trim().slice(0, 64) : '',
    targetClassIds,
    targetClassNames,
    targetUsernames,
    createdBy: notif.createdBy || viewer?.username || 'teacher_ielts',
    createdByName: notif.createdByName || viewer?.name || 'Giáo viên',
    createdAt: notif.createdAt || new Date().toLocaleString('vi-VN'),
    timestamp: Number(notif.timestamp) || Date.now(),
    readBy: Array.isArray(notif.readBy) ? [...new Set(notif.readBy)] : [],
    dismissedBy: Array.isArray(notif.dismissedBy) ? [...new Set(notif.dismissedBy)] : []
  };
  const prevList = Array.isArray(store.notifications) ? store.notifications : [];
  store.notifications = [item, ...prevList].slice(0, 120);
  return item;
}

function recordPaymentTransactionAndNotifyAdmin(
  store,
  {
    orderCode = '',
    username = '',
    userName = '',
    itemType = 'donate',
    itemId = '',
    itemLabel = 'Ủng hộ duy trì trang web',
    amount = 0,
    status = 'paid',
    gateway = 'auto',
    txId = '',
    note = '',
    paidAt = 0,
    balanceBefore = null,
    balanceAfter = null,
    confirmedBy = '',
    suppressAdminNotify = false
  } = {}
) {
  const cleanUser = String(username || '').trim();
  if (!cleanUser) return null;
  const userKey = findUserKeyInStore(store, cleanUser) || cleanUser;
  const userRec = store.users?.[userKey];
  const displayName = String(userName || userRec?.name || userKey).trim().slice(0, 80);
  const cleanAmount = Math.max(0, Math.round(Number(amount) || 0));
  const nowMs = Date.now();
  const cleanOrderCode = String(orderCode || '').trim().slice(0, 32);
  const cleanTxId = String(txId || '').trim().slice(0, 80);
  const cleanNote = String(note || '').trim().slice(0, 180);
  const cleanLabel = String(itemLabel || 'Thanh toán').trim().slice(0, 140);
  const cleanItemType = String(itemType || 'donate').slice(0, 32);
  const cleanItemId = String(itemId || '').trim().slice(0, 80);

  if (!Array.isArray(store.paymentTransactions)) store.paymentTransactions = [];
  const existingIdx = store.paymentTransactions.findIndex(t => {
    if (!t) return false;
    if (cleanTxId && t.txId && t.txId === cleanTxId) return true;
    if (cleanOrderCode && t.orderCode && t.orderCode === cleanOrderCode && t.username === userKey) return true;
    // Upgrade a recent manual reported row for the exact same user + itemType + itemId so Admin cannot double-confirm
    if (
      status === 'paid' &&
      t.status === 'reported' &&
      t.username === userKey &&
      t.itemType === cleanItemType &&
      String(t.itemId || '') === cleanItemId &&
      nowMs - (Number(t.createdAt) || 0) < 24 * 60 * 60 * 1000
    ) {
      return true;
    }
    // Deduplicate repeated manual 'reported' clicks within 15 minutes
    if (
      status === 'reported' &&
      t.status === 'reported' &&
      t.username === userKey &&
      t.itemType === cleanItemType &&
      String(t.itemId || '') === cleanItemId &&
      Math.round(Number(t.amount) || 0) === cleanAmount &&
      nowMs - (Number(t.createdAt) || 0) < 15 * 60 * 1000
    ) {
      return true;
    }
    return false;
  });

  const prevRecord = existingIdx >= 0 ? store.paymentTransactions[existingIdx] : null;
  if (status === 'reported' && prevRecord && prevRecord.status === 'reported') {
    return prevRecord;
  }

  const record = {
    id: prevRecord ? prevRecord.id : `ptx_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    orderCode: cleanOrderCode || (prevRecord ? prevRecord.orderCode : ''),
    username: userKey,
    userName: displayName,
    itemType: cleanItemType,
    itemId: cleanItemId || (prevRecord?.itemId || ''),
    itemLabel: cleanLabel,
    amount: cleanAmount,
    status: status === 'paid' ? 'paid' : 'reported',
    gateway: String(gateway || 'auto').slice(0, 32),
    txId: cleanTxId || (prevRecord?.txId || ''),
    note: cleanNote || (prevRecord?.note || ''),
    ...(balanceBefore ? { balanceBefore } : prevRecord?.balanceBefore ? { balanceBefore: prevRecord.balanceBefore } : {}),
    ...(balanceAfter ? { balanceAfter } : prevRecord?.balanceAfter ? { balanceAfter: prevRecord.balanceAfter } : {}),
    ...(confirmedBy ? { confirmedBy: String(confirmedBy).slice(0, 48) } : {}),
    paidAt: status === 'paid' ? (Number(paidAt) || nowMs) : 0,
    createdAt: prevRecord ? (Number(prevRecord.createdAt) || nowMs) : nowMs
  };

  if (existingIdx >= 0) {
    store.paymentTransactions[existingIdx] = record;
  } else {
    store.paymentTransactions = [record, ...store.paymentTransactions].slice(0, 500);
  }

  const gatewayLabel =
    gateway === 'payos'
      ? 'PayOS'
      : gateway === 'sepay'
      ? 'SePay'
      : gateway === 'bank_bridge_mb'
      ? 'MB Bank (Tự động)'
      : gateway === 'bank_bridge_vcb'
      ? 'Vietcombank (Tự động)'
      : gateway === 'bank_bridge_stb'
      ? 'Sacombank (Tự động)'
      : gateway === 'bank_bridge'
      ? 'Ngân hàng trực tiếp'
      : gateway === 'manual_donate'
      ? 'Ủng hộ tùy tâm'
      : gateway === 'manual_request'
      ? 'Chuyển khoản tay'
      : gateway === 'credit_wallet'
      ? 'Ví Lượt Combo'
      : 'Hệ thống';

  if (!suppressAdminNotify && userKey !== SUPER_ADMIN_USERNAME) {
    const notifTitle =
      record.status === 'paid'
        ? `💰 +${formatVndCurrency(cleanAmount)} từ ${displayName} (@${userKey})`
        : `🔔 ${displayName} (@${userKey}) báo chuyển ${formatVndCurrency(cleanAmount)}`;
    const notifMsg =
      record.status === 'paid'
        ? `Tài khoản ${displayName} (@${userKey}) đã nạp/thanh toán thành công ${formatVndCurrency(cleanAmount)} cho "${cleanLabel}" qua ${gatewayLabel}${cleanOrderCode ? ` (mã ${cleanOrderCode})` : ''}.`
        : `Tài khoản ${displayName} (@${userKey}) vừa báo đã chuyển khoản ${formatVndCurrency(cleanAmount)} — "${cleanLabel}"${cleanNote ? ` · Lời nhắn: "${cleanNote}"` : ''}. Mở Hồ sơ Admin để đối chiếu & xác nhận.`;

    appendStoreNotification(
      store,
      {
        title: notifTitle,
        message: notifMsg,
        type: 'payment',
        payerUsername: userKey,
        targetUsernames: [SUPER_ADMIN_USERNAME],
        createdBy: userKey,
        createdByName: displayName
      },
      null
    );
  }

  if (userKey !== SUPER_ADMIN_USERNAME) {
    const activeNotifier = store?._notifier || telegramNotifier;
    if (typeof activeNotifier?.notifyStudentPurchase === 'function') {
      Promise.resolve(
        activeNotifier.notifyStudentPurchase({
          displayName,
          username: userKey,
          itemLabel: cleanLabel,
          itemType: cleanItemType,
          amountVnd: cleanAmount,
          status: record.status,
          gatewayLabel,
          orderCode: cleanOrderCode,
          txId: cleanTxId || record.id,
          txRecordId: record.id,
          note: cleanNote
        })
      ).catch(() => {});
    }
  }

  return record;
}

function fulfillPaidEntitlementForUser(
  store,
  {
    userKey = '',
    itemType = 'cover',
    itemId = '',
    itemLabel = '',
    amount = 0,
    orderCode = '',
    gateway = 'auto',
    txId = '',
    confirmedBy = '',
    nowMs = Date.now()
  } = {}
) {
  const resolvedKey = findUserKeyInStore(store, userKey) || String(userKey || '').trim();
  const targetUser = resolvedKey ? store.users?.[resolvedKey] : null;
  if (!resolvedKey || !targetUser) {
    return { fulfilled: false, balanceBefore: null, balanceAfter: null };
  }

  const cleanAmount = Math.max(0, Math.round(Number(amount) || 0));
  const cleanType = String(itemType || 'cover').trim();
  const cleanOrderCode = String(orderCode || '').trim();
  const effectiveItemId = String(
    itemId ||
    (cleanType === 'title' ? targetUser.paidTitleRequested?.titleId : '') ||
    (cleanType === 'test' ? targetUser.subscriptionRequested?.itemId : '') ||
    ''
  ).trim();

  const balanceBefore = captureUserBalanceSnapshot(targetUser);
  const payCfgNow = normalizePaymentConfig(store.paymentConfig || {});
  const isManualAdmin = Boolean(confirmedBy);
  const senderLabel = isManualAdmin ? 'Admin Tuấn' : 'Hệ Thống Thanh Toán Tự Động';
  const codeSuffix = cleanOrderCode ? ` (mã đơn ${cleanOrderCode})` : '';

  if (cleanType === 'title') {
    const matchedTitleDef = effectiveItemId ? PAID_SHOP_TITLES.find(t => t.id === effectiveItemId) : null;
    const isPermanentDonate = matchedTitleDef ? Boolean(matchedTitleDef.isPermanentDonateTitle) : true;
    const prevPurchased = Array.isArray(targetUser.purchasedTitleIds) ? targetUser.purchasedTitleIds.map(String) : [];
    const nextPurchasedSet = new Set(prevPurchased);
    if (effectiveItemId) nextPurchasedSet.add(effectiveItemId);
    const prevExpiries =
      targetUser.purchasedTitleExpiries && typeof targetUser.purchasedTitleExpiries === 'object'
        ? { ...targetUser.purchasedTitleExpiries }
        : {};
    const nextDonatedTotal = isPermanentDonate
      ? (Number(targetUser.donatedTotalVnd) || 0) + cleanAmount
      : (Number(targetUser.donatedTotalVnd) || 0);
    if (isPermanentDonate) {
      if (effectiveItemId) delete prevExpiries[effectiveItemId];
      PAID_SHOP_TITLES.forEach(t => {
        if (t.isPermanentDonateTitle && nextDonatedTotal >= getTitlePriceVnd(t, payCfgNow)) {
          nextPurchasedSet.add(t.id);
          delete prevExpiries[t.id];
        }
      });
    } else if (effectiveItemId) {
      const baseExp = Math.max(nowMs, Number(prevExpiries[effectiveItemId]) || 0);
      prevExpiries[effectiveItemId] = baseExp + SUBSCRIPTION_DURATION_MS;
    }
    store.users[resolvedKey] = {
      ...targetUser,
      donatedTotalVnd: nextDonatedTotal,
      purchasedTitleIds: Array.from(nextPurchasedSet),
      purchasedTitleExpiries: prevExpiries,
      paidTitleRequested: null
    };
    appendStoreNotification(
      store,
      {
        title: isPermanentDonate
          ? '💜 Đã mở khóa VĨNH VIỄN Danh Hiệu Phú Quý!'
          : '🎉 Đã mở khóa Danh Hiệu VIP (1 Tháng)!',
        message: isPermanentDonate
          ? `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix} và mở khóa VĨNH VIỄN danh hiệu ${itemLabel || effectiveItemId}. Cảm ơn bạn đã ủng hộ Tuấn duy trì trang web & server học tập!`
          : `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix} và kích hoạt danh hiệu ${itemLabel || effectiveItemId} trong 30 ngày. Cảm ơn bạn đã ủng hộ Tuấn chi phí duy trì trang web & server học tập!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else if (cleanType === 'test' && effectiveItemId) {
    const prevTests = Array.isArray(targetUser.purchasedTestIds) ? targetUser.purchasedTestIds.map(String) : [];
    const alreadyOwned = prevTests.includes(effectiveItemId);
    const nextTests = Array.from(new Set([...prevTests, effectiveItemId]));
    const nextTotalPurchased = alreadyOwned
      ? getPurchasedExamCount(targetUser)
      : getPurchasedExamCount(targetUser) + 1;
    store.users[resolvedKey] = {
      ...targetUser,
      purchasedTestIds: nextTests,
      totalPurchasedExams: nextTotalPurchased,
      ...(targetUser.subscriptionRequested?.itemId === effectiveItemId || targetUser.subscriptionRequested?.itemType === 'test'
        ? { subscriptionRequested: null }
        : {})
    };
    appendStoreNotification(
      store,
      {
        title: '🎉 Đã mở khóa Đề Thi Thực Chiến 4 Kỹ Năng!',
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix} và mở khóa ${itemLabel || effectiveItemId} (1 lượt thi thật đủ 4 kỹ năng L·R·W·S, chờ Ms. Như duyệt điểm sau khi nộp).`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else if (Boolean(getRealExamComboMeta(cleanType, store.paymentConfig))) {
    const comboFulfilled = getRealExamComboMeta(cleanType, store.paymentConfig);
    const nextCredits = getRealExamCredits(targetUser) + comboFulfilled.credits;
    const nextTotalPurchased = getPurchasedExamCount(targetUser) + comboFulfilled.credits;
    store.users[resolvedKey] = {
      ...targetUser,
      realExamCredits: nextCredits,
      totalPurchasedExams: nextTotalPurchased,
      ...(targetUser.subscriptionRequested?.itemType === cleanType ? { subscriptionRequested: null } : {})
    };
    appendStoreNotification(
      store,
      {
        title: `🎉 Đã kích hoạt ${comboFulfilled.label} (+${comboFulfilled.credits} lượt Thi Thật)!`,
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix} và cộng +${comboFulfilled.credits} lượt mở đề Thực Chiến Thi Thật 4 Kỹ Năng (hiện có ${nextCredits} lượt). Bạn có thể vào Trang Chủ bấm "Dùng 1 Lượt Combo" để vào thi ngay!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else if (cleanType === 'skill_pass') {
    const baseExp = Math.max(nowMs, Number(targetUser.skillPracticeExpiresAt) || 0);
    store.users[resolvedKey] = {
      ...targetUser,
      skillPracticeExpiresAt: baseExp + SUBSCRIPTION_DURATION_MS,
      ...(targetUser.subscriptionRequested?.itemType === 'skill_pass' ? { subscriptionRequested: null } : {})
    };
    appendStoreNotification(
      store,
      {
        title: '🎉 Đã kích hoạt Gói Daily Zone (1 Tháng)!',
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix} và mở khóa 30 ngày sử dụng đầy đủ Khu Daily Zone! Cảm ơn bạn đã ủng hộ!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else if (cleanType === 'aieo_vip') {
    const wasVipActive = Number(targetUser.aieoVipExpiresAt) > nowMs;
    const baseVipExp = Math.max(nowMs, Number(targetUser.aieoVipExpiresAt) || 0);
    const nextVipExp = baseVipExp + SUBSCRIPTION_DURATION_MS;
    const nextSkillExp = Math.max(Number(targetUser.skillPracticeExpiresAt) || 0, nextVipExp);
    const autoEquipVip = !targetUser.equippedTitleId || targetUser.equippedTitleId === 'newbie';
    const keepCustomRed = Boolean(wasVipActive && targetUser.vipEffectsCustomizedAt);
    store.users[resolvedKey] = {
      ...targetUser,
      aieoVipExpiresAt: nextVipExp,
      skillPracticeExpiresAt: nextSkillExp,
      vipRedNameEnabled: keepCustomRed ? (targetUser.vipRedNameEnabled ?? true) : true,
      vipNameColor: normalizeVipNameColor(targetUser.vipNameColor || 'crimson'),
      vipTagEnabled: keepCustomRed ? (targetUser.vipTagEnabled ?? true) : true,
      vipNeonCoverEnabled: keepCustomRed ? (targetUser.vipNeonCoverEnabled ?? true) : true,
      vipNeonCoverColor: normalizeVipNeonCoverColor(targetUser.vipNeonCoverColor || 'aurora_rgb'),
      ...(!wasVipActive ? { vipEffectsCustomizedAt: 0 } : {}),
      ...(autoEquipVip ? { equippedTitleId: 'aieo_vip', showTitleBadge: true } : {}),
      ...(targetUser.subscriptionRequested?.itemType === 'aieo_vip' ? { subscriptionRequested: null } : {})
    };
    appendStoreNotification(
      store,
      {
        title: '👑 Chào mừng thành viên Gói IELTS VIP (1 Tháng)!',
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix}. Bạn đã mở khóa 30 ngày: Ảnh Avatar Động (.GIF/.WebP), Tùy chọn Màu Chữ Tên & Viền Bìa LED Neon Nhiều Màu, Ảnh Bìa Cá Nhân miễn phí, Khung Avatar VIP, Danh hiệu 👑 IELTS VIP & Tạo phòng Game bạn bè! Cảm ơn bạn đã ủng hộ!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else if (cleanType === 'room_ticket') {
    const nextCredits = getFriendRoomTicketCredits(targetUser) + 1;
    store.users[resolvedKey] = {
      ...targetUser,
      roomCreateCredits: nextCredits,
      ...(targetUser.subscriptionRequested?.itemType === 'room_ticket' ? { subscriptionRequested: null } : {})
    };
    appendStoreNotification(
      store,
      {
        title: '🎫 Đã mở +1 Lượt Tạo Phòng Đấu Riêng!',
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix} và cộng +1 vé tạo Phòng Đấu Riêng cùng bạn bè (hiện có ${nextCredits} lượt)! Cảm ơn bạn đã ủng hộ Tuấn!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else if (cleanType === 'gacha_wish_1' || cleanType === 'gacha_wish_10') {
    const wishAdd = cleanType === 'gacha_wish_10' ? 10 : 1;
    const nextWishCredits = getGachaWishPurchasedCredits(targetUser) + wishAdd;
    const prevRpg =
      targetUser.knightRpgProfile && typeof targetUser.knightRpgProfile === 'object'
        ? targetUser.knightRpgProfile
        : {};
    const nextRpgWishes = Math.max(0, (Number(prevRpg.wishes) || 0) + wishAdd);
    store.users[resolvedKey] = {
      ...targetUser,
      gachaWishCredits: nextWishCredits,
      knightRpgProfile: {
        ...prevRpg,
        wishes: nextRpgWishes,
        claimedServerWishCredits: nextWishCredits
      },
      ...(targetUser.subscriptionRequested?.itemType === cleanType ? { subscriptionRequested: null } : {})
    };
    appendStoreNotification(
      store,
      {
        title: `🌠 Đã cộng +${wishAdd} Lượt Quay Cầu Nguyện Gacha!`,
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix} và cộng ngay +${wishAdd} 🌠 Lượt Quay Cầu Nguyện vào game Hiệp Sĩ Diệt Rồng (hiện có ${nextRpgWishes} lượt)! Chúc bạn quay nổ Vàng 5★!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else if (cleanType === 'donate') {
    const nextDonatedTotal = (Number(targetUser.donatedTotalVnd) || 0) + cleanAmount;
    const prevPurchased = Array.isArray(targetUser.purchasedTitleIds) ? targetUser.purchasedTitleIds.map(String) : [];
    const nextPurchasedSet = new Set(prevPurchased);
    const prevExpiries =
      targetUser.purchasedTitleExpiries && typeof targetUser.purchasedTitleExpiries === 'object'
        ? { ...targetUser.purchasedTitleExpiries }
        : {};
    const newlyPermanentTitles = [];
    PAID_SHOP_TITLES.forEach(t => {
      if (!t.isPermanentDonateTitle) return;
      if (nextDonatedTotal >= getTitlePriceVnd(t, payCfgNow)) {
        if (!nextPurchasedSet.has(t.id)) newlyPermanentTitles.push(t);
        nextPurchasedSet.add(t.id);
        delete prevExpiries[t.id];
      }
    });
    store.users[resolvedKey] = {
      ...targetUser,
      donatedTotalVnd: nextDonatedTotal,
      purchasedTitleIds: Array.from(nextPurchasedSet),
      purchasedTitleExpiries: prevExpiries
    };
    const unlockedText =
      newlyPermanentTitles.length > 0
        ? ` Tự động mở khóa VĨNH VIỄN danh hiệu: ${newlyPermanentTitles.map(t => `${t.icon} ${t.label}`).join(', ')}!`
        : '';
    appendStoreNotification(
      store,
      {
        title: '💜 Cảm ơn bạn đã ủng hộ duy trì website!',
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix}.${unlockedText} Cảm ơn bạn đã ủng hộ Tuấn chi phí duy trì máy chủ & phát triển website học tập!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  } else {
    const baseCoverExp = Math.max(nowMs, Number(targetUser.customCoverExpiresAt) || 0);
    store.users[resolvedKey] = {
      ...targetUser,
      customCoverUnlocked: true,
      customCoverUnlockedAt: nowMs,
      customCoverExpiresAt: baseCoverExp + SUBSCRIPTION_DURATION_MS,
      customCoverUnlockedBy: confirmedBy || `auto_${gateway}`,
      coverUnlockRequestedAt: 0
    };
    appendStoreNotification(
      store,
      {
        title: '🎉 Đã mở khóa Ảnh Nền Riêng (1 Tháng)!',
        message: `Hệ thống đã nhận ${formatVndCurrency(cleanAmount)}${codeSuffix}. Bạn có thể tải & cắt ảnh bìa hồ sơ trong 30 ngày! Cảm ơn bạn đã ủng hộ Tuấn chi phí duy trì trang web!`,
        type: 'announcement',
        targetUsernames: [resolvedKey],
        createdBy: SUPER_ADMIN_USERNAME,
        createdByName: senderLabel
      },
      null
    );
  }

  const latestUserRec = store.users[resolvedKey] || targetUser;
  store.users[resolvedKey] = {
    ...latestUserRec,
    totalPaidVnd: (Number(latestUserRec.totalPaidVnd) || 0) + cleanAmount,
    paidCount: (Number(latestUserRec.paidCount) || 0) + 1,
    lastPaidAt: nowMs
  };

  // Mark any matching pending order in store.paymentOrders as paid to prevent webhook + manual double-crediting
  if (Array.isArray(store.paymentOrders)) {
    store.paymentOrders.forEach(o => {
      if (!o || o.status !== 'pending') return;
      const matchesCode = Boolean(cleanOrderCode && o.orderCode === cleanOrderCode);
      const matchesSamePendingItem = Boolean(
        !cleanOrderCode &&
        String(o.username || '').toLowerCase() === resolvedKey.toLowerCase() &&
        (o.itemType || 'cover') === cleanType &&
        String(o.itemId || '') === effectiveItemId
      );
      if (matchesCode || matchesSamePendingItem) {
        o.status = 'paid';
        o.paidAt = nowMs;
        o.paidAmount = cleanAmount;
        if (txId) o.txId = txId;
        o.gateway = gateway || o.gateway || 'manual_confirm';
      }
    });
  }

  const balanceAfter = captureUserBalanceSnapshot(store.users[resolvedKey]);
  return { fulfilled: true, balanceBefore, balanceAfter, effectiveItemId };
}

function isStoredTestHidden(testObj) {
  if (!testObj || typeof testObj !== 'object') return true;
  const vis = String(testObj.visibility || testObj.examConfig?.visibility || 'public').toLowerCase();
  return vis === 'private' || Boolean(testObj.isHidden);
}

function replaceTextTokenAll(text, oldToken, newToken) {
  const src = String(text || '');
  const prev = String(oldToken || '').trim();
  const next = String(newToken || '').trim();
  if (!src || !prev || !next || prev === next) return src;
  return src.includes(prev) ? src.split(prev).join(next) : src;
}

function resolveNotificationLinkedTestAccess(n, testsById, viewerClassSet, isStaffViewer = false) {
  const folderIds = Array.isArray(n?.testIds) ? n.testIds.filter(Boolean) : [];
  if (folderIds.length > 0) {
    for (const tid of folderIds) {
      const linked = testsById.get(tid);
      if (!linked || isStoredTestHidden(linked)) continue;
      if (!isStaffViewer) {
        const testClasses = normalizeClassIdList(linked.assignedClassIds);
        if (testClasses.length > 0 && !testClasses.some(cid => viewerClassSet.has(cid))) {
          continue;
        }
      }
      return { hidden: false, resolvedTestId: linked.id, linkedTest: linked };
    }
    return { hidden: true, resolvedTestId: '', linkedTest: null };
  }
  if (n?.testId) {
    const linked = testsById.get(n.testId);
    if (!linked || isStoredTestHidden(linked)) {
      return { hidden: true, resolvedTestId: '', linkedTest: null };
    }
    if (!isStaffViewer) {
      const testClasses = normalizeClassIdList(linked.assignedClassIds);
      if (testClasses.length > 0 && !testClasses.some(cid => viewerClassSet.has(cid))) {
        return { hidden: true, resolvedTestId: '', linkedTest: null };
      }
    }
    return { hidden: false, resolvedTestId: linked.id, linkedTest: linked };
  }
  return { hidden: false, resolvedTestId: '', linkedTest: null };
}

function serializeNotificationItem(n, uname = '', store = null, resolvedTestId = '', linkedTest = null) {
  const readArr = Array.isArray(n.readBy) ? n.readBy : [];
  let title = String(n.title || '');
  let message = String(n.message || '');
  let createdByName = String(n.createdByName || '');

  // Live-sync sender name when Admin/Teacher renames their display name
  if (store && n.createdBy) {
    const creatorKey = findUserKeyInStore(store, n.createdBy);
    const liveCreator = creatorKey ? store.users?.[creatorKey] : null;
    const liveName = String(liveCreator?.name || '').trim();
    if (liveName) {
      const storedName = String(createdByName || '').trim();
      if (storedName && storedName !== liveName) {
        title = replaceTextTokenAll(title, storedName, liveName);
        message = replaceTextTokenAll(message, storedName, liveName);
      }
      createdByName = liveName;
    }
  }

  // Live-sync test title when Admin/Teacher renames a linked test
  const liveTest = linkedTest || (store && n.testId ? (store.tests || []).find(t => t?.id === n.testId) : null);
  const liveTestTitle = String(liveTest?.title || '').trim();
  const storedTestTitle = String(n.testTitle || '').trim();
  if (liveTestTitle && storedTestTitle && storedTestTitle !== liveTestTitle) {
    title = replaceTextTokenAll(title, storedTestTitle, liveTestTitle);
    message = replaceTextTokenAll(message, storedTestTitle, liveTestTitle);
  }

  return {
    id: n.id,
    title,
    message,
    type: n.type || 'announcement',
    testId: resolvedTestId || n.testId || '',
    roomPin: n.roomPin || '',
    roomName: n.roomName || '',
    inviteToken: n.inviteToken || '',
    directAdded: Boolean(n.directAdded),
    feedbackId: n.feedbackId || '',
    payerUsername: n.payerUsername || '',
    targetClassIds: normalizeClassIdList(n.targetClassIds),
    targetClassNames: Array.isArray(n.targetClassNames) ? n.targetClassNames : [],
    targetUsernames: Array.isArray(n.targetUsernames) ? n.targetUsernames : [],
    createdBy: n.createdBy || '',
    createdByName,
    createdAt: n.createdAt || '',
    timestamp: Number(n.timestamp) || 0,
    isRead: Boolean(uname && readArr.includes(uname)),
    readCount: readArr.length
  };
}

function serializeNotificationsForViewer(store, viewer) {
  if (!viewer) return [];
  const isViewerSuperAdmin = Boolean(viewer.isSuperAdmin || viewer.username === SUPER_ADMIN_USERNAME);
  const list = Array.isArray(store.notifications) ? store.notifications : [];
  const testsById = new Map((Array.isArray(store.tests) ? store.tests : []).map(t => [t?.id, t]));
  const uname = viewer.username || '';
  const unameLower = uname.toLowerCase();

  if (viewer.role === 'teacher' && !isViewerSuperAdmin) {
    return list
      .filter(n => {
        if (!n || n.type !== 'feedback') return false;
        if (n.createdBy && n.createdBy === uname) return false;
        if (Array.isArray(n.dismissedBy) && n.dismissedBy.includes(uname)) return false;
        const targetUsers = Array.isArray(n.targetUsernames)
          ? n.targetUsernames.map(u => String(u || '').toLowerCase()).filter(Boolean)
          : [];
        return targetUsers.includes(unameLower);
      })
      .map(n => serializeNotificationItem(n, uname, store));
  }
  if (viewer.isGuest) {
    return [];
  }
  if (isViewerSuperAdmin) {
    const out = [];
    for (const n of list) {
      if (!n) continue;
      if (Array.isArray(n.dismissedBy) && n.dismissedBy.includes(uname)) continue;
      const targetUsers = Array.isArray(n.targetUsernames)
        ? n.targetUsernames.map(u => String(u || '').toLowerCase()).filter(Boolean)
        : [];
      if (!targetUsers.includes(unameLower)) continue;
      const access = resolveNotificationLinkedTestAccess(n, testsById, new Set(), true);
      if (access.hidden) continue;
      out.push(serializeNotificationItem(n, uname, store, access.resolvedTestId, access.linkedTest));
    }
    return out;
  }
  const viewerClassSet = getViewerClassIdSet(store, uname);
  const out = [];
  for (const n of list) {
    if (!n || (n.createdBy && n.createdBy === uname)) continue;
    if (Array.isArray(n.dismissedBy) && n.dismissedBy.includes(uname)) continue;
    const targetUsers = Array.isArray(n.targetUsernames) ? n.targetUsernames.map(u => String(u || '').toLowerCase()).filter(Boolean) : [];
    if (targetUsers.length > 0 && !targetUsers.includes(unameLower)) {
      continue;
    }
    const nClasses = normalizeClassIdList(n.targetClassIds);
    if (nClasses.length > 0 && !nClasses.some(cid => viewerClassSet.has(cid))) {
      continue;
    }
    const access = resolveNotificationLinkedTestAccess(n, testsById, viewerClassSet, false);
    if (access.hidden) continue;
    out.push(serializeNotificationItem(n, uname, store, access.resolvedTestId, access.linkedTest));
  }
  return out;
}

function serializeSentNotificationsForTeacher(store, viewer) {
  if (!viewer || viewer.role !== 'teacher') return [];
  const list = Array.isArray(store.notifications) ? store.notifications : [];
  const testsById = new Map((Array.isArray(store.tests) ? store.tests : []).map(t => [t?.id, t]));
  const out = [];
  for (const n of list) {
    if (!n) continue;
    const access = resolveNotificationLinkedTestAccess(n, testsById, new Set(), true);
    if (access.hidden) continue;
    out.push(serializeNotificationItem(n, viewer.username || '', store, access.resolvedTestId, access.linkedTest));
  }
  return out;
}

const STARTER_FIRST_GAME_FREE_WISHES = 10;

function grantFirstGameStarterGiftIfEligible(store, rawUsername) {
  if (!store || typeof store !== 'object' || !rawUsername) return false;
  const targetKey = findUserKeyInStore(store, rawUsername);
  const targetUser = targetKey ? store.users?.[targetKey] : null;
  if (!targetKey || !targetUser || targetUser.isGuest) return false;
  if (targetUser.starterFirstGameGiftClaimed || targetUser.knightRpgProfile?.firstGameGiftClaimed) {
    if (!targetUser.starterFirstGameGiftClaimed) {
      store.users[targetKey] = { ...targetUser, starterFirstGameGiftClaimed: true };
    }
    return false;
  }
  const nextWishCredits = getGachaWishPurchasedCredits(targetUser) + STARTER_FIRST_GAME_FREE_WISHES;
  const prevRpg =
    targetUser.knightRpgProfile && typeof targetUser.knightRpgProfile === 'object'
      ? targetUser.knightRpgProfile
      : {};
  const nextRpgWishes = Math.max(0, (Number(prevRpg.wishes) || 0) + STARTER_FIRST_GAME_FREE_WISHES);
  store.users[targetKey] = {
    ...targetUser,
    starterFirstGameGiftClaimed: true,
    gachaWishCredits: nextWishCredits,
    knightRpgProfile: {
      ...prevRpg,
      firstGameGiftClaimed: true,
      wishes: nextRpgWishes,
      claimedServerWishCredits: nextWishCredits
    }
  };
  appendStoreNotification(
    store,
    {
      title: `🎁 Quà Tân Thủ: Tặng +${STARTER_FIRST_GAME_FREE_WISHES} Lượt Quay Gacha Miễn Phí!`,
      message: `Chúc mừng bạn vừa hoàn thành trận game đầu tiên! Hệ thống đã tặng +${STARTER_FIRST_GAME_FREE_WISHES} 🌠 Lượt Quay Gacha miễn phí vào Hiệp Sĩ Diệt Rồng (hiện có ${nextRpgWishes} lượt).`,
      type: 'game',
      targetUsernames: [targetKey],
      createdBy: SUPER_ADMIN_USERNAME,
      createdByName: 'Hệ Thống Đấu Trường'
    },
    null
  );
  return true;
}

function appendAdminAuditLog(store, viewer, {
  action = '',
  category = 'test',
  targetId = '',
  targetLabel = '',
  summary = '',
  detail = ''
} = {}) {
  if (!store || typeof store !== 'object' || !action) return;
  if (!Array.isArray(store.adminAuditLogs)) store.adminAuditLogs = [];
  const nowMs = Date.now();
  const entry = {
    id: `audit_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
    tsMs: nowMs,
    tsText: formatViDateTimeServer(nowMs),
    actorUsername: String(viewer?.username || 'system'),
    actorName: String(viewer?.name || viewer?.username || 'Hệ thống'),
    actorRole: viewer?.isSuperAdmin ? 'admin' : (viewer?.role || 'system'),
    action: String(action),
    category: String(category || 'test'),
    targetId: String(targetId || '').slice(0, 120),
    targetLabel: String(targetLabel || '').slice(0, 180),
    summary: String(summary || action).slice(0, 260),
    detail: String(detail || '').slice(0, 400)
  };
  store.adminAuditLogs = [entry, ...store.adminAuditLogs].slice(0, ADMIN_AUDIT_LOG_LIMIT);
}

function ensureWeeklyMondayReset(store, nowMs = Date.now()) {
  if (!store || typeof store !== 'object') return false;
  const { weekKey, weekNumber } = getVietnamMondayWeekState(nowMs);
  const cfg = normalizeKnightGachaConfig(store.knightGachaConfig, nowMs);
  if (cfg.lastResetWeekKey === weekKey) {
    if (!store.knightGachaConfig) store.knightGachaConfig = cfg;
    return false;
  }

  // Monday 00:00 Vietnam time reached:
  // 1) Promote Admin's pinned next Limited 5★ hero if set; otherwise fairly auto-rotate
  //    using full no-miss cycle + 16-week (~4-month) / 4-week cooldown!
  let nextActiveHeroId = '';
  let nextCycleRemaining = cfg.rotationCycleRemaining;
  let nextHistory = cfg.recentFeaturedHistory;

  if (cfg.nextFeaturedHeroId) {
    nextActiveHeroId = cfg.nextFeaturedHeroId;
    nextCycleRemaining = cfg.rotationCycleRemaining.filter(id => id !== nextActiveHeroId);
    nextHistory = [
      { heroId: nextActiveHeroId, weekKey, weekNumber },
      ...cfg.recentFeaturedHistory.filter(h => !(h.weekKey === weekKey && h.heroId === nextActiveHeroId))
    ].slice(0, 40);
  } else {
    const picked = pickNextWeeklyLimitedHero(
      cfg,
      nowMs,
      () => crypto.randomInt(0, 1_000_000) / 1_000_000
    );
    nextActiveHeroId = picked.chosenHeroId;
    nextCycleRemaining = picked.nextCycleRemaining;
    nextHistory = picked.nextHistory;
  }

  store.knightGachaConfig = {
    weekKey,
    activeFeaturedHeroId: nextActiveHeroId,
    nextFeaturedHeroId: '',
    lastResetWeekKey: weekKey,
    rotationCycleRemaining: nextCycleRemaining,
    recentFeaturedHistory: nextHistory
  };

  // 2) Archive ending week's game leaderboard so Monday's Daily Top 1/2/3 titles from Sunday still settle,
  //    then reset ONLY Game Leaderboard scores back to 0 (NEVER touch IELTS / academic attempts!)
  const endingGameBestByUser = new Map();
  if (Array.isArray(store.gamePracticeLeaderboard) && store.gamePracticeLeaderboard.length > 0) {
    store.archivedPrevWeekGameEntries = store.gamePracticeLeaderboard.slice(0, 250);
    store.gamePracticeLeaderboard.forEach(entry => {
      if (!entry?.username) return;
      const k = String(entry.username).toLowerCase();
      const s = Math.max(0, Math.floor(Number(entry.score) || 0));
      const perf = Number(entry.totalCount) >= 4 && Number(entry.passedCount) >= Number(entry.totalCount);
      const prev = endingGameBestByUser.get(k) || { score: 0, perfect: false };
      endingGameBestByUser.set(k, {
        score: Math.max(prev.score, s),
        perfect: Boolean(prev.perfect || perf)
      });
    });
  }
  store.gamePracticeLeaderboard = [];
  // NOTE: Knight 1v1 PvP Rank resets QUARTERLY (4 seasons/year: Q1/Q2/Q3/Q4),
  // NOT on Monday weekly resets — handled independently by ensureQuarterlyPvpSeasonReset().

  if (store.users && typeof store.users === 'object') {
    Object.keys(store.users).forEach(uKey => {
      const u = store.users[uKey];
      if (!u || typeof u !== 'object') return;
      const endingRec = endingGameBestByUser.get(String(u.username || uKey).toLowerCase());
      const nextAllTimeGame = Math.max(
        Math.floor(Number(u.allTimeBestGameScore) || 0),
        endingRec?.score || 0
      );
      const nextHasPerfect = Boolean(u.hasAllTimeGamePerfectRun || endingRec?.perfect);
      let nextRpg = u.knightRpgProfile;
      if (nextRpg && typeof nextRpg === 'object') {
        nextRpg = {
          ...nextRpg,
          allTimeBestScore: Math.max(
            Math.floor(Number(nextRpg.allTimeBestScore) || 0),
            Math.floor(Number(nextRpg.bestScore) || 0)
          ),
          bestScore: 0,
          bestScoreWeekKey: weekKey
        };
      }
      store.users[uKey] = {
        ...u,
        allTimeBestGameScore: nextAllTimeGame,
        hasAllTimeGamePerfectRun: nextHasPerfect,
        ...(nextRpg ? { knightRpgProfile: nextRpg } : {})
      };
    });
  }

  if (store.rooms && typeof store.rooms === 'object') {
    Object.keys(store.rooms).forEach(pin => {
      const r = store.rooms[pin];
      if (!r || typeof r !== 'object' || r.status === 'playing') return;
      const nextPlayers = {};
      Object.entries(r.players || {}).forEach(([pk, pv]) => {
        if (pv && typeof pv === 'object') {
          nextPlayers[pk] = { ...pv, score: 0, streak: 0, updatedAtMs: nowMs };
        }
      });
      store.rooms[pin] = {
        ...r,
        players: nextPlayers,
        liveMatch: {}
      };
    });
  }

  store._localMutated = true;
  return true;
}

/**
 * One-time idempotent recovery ("reback") of Knight Dragon 1v1 PvP Rank data
 * that was previously cleared by the old Monday weekly reset.
 * Restores student RP + BXH rows from backup snapshot (if available) and from
 * each user's preserved `knightPvpProfile` (`peakRp`, `wins`, `losses`, `matchesPlayed`),
 * and binds the store to the current Vietnam calendar quarter (`YYYY-Q[1-4]`).
 */
export function rebackKnightPvpLeaderboardInStore(store, { nowMs = Date.now(), backupFile = '' } = {}) {
  if (!store || typeof store !== 'object') return false;
  if (!store.seededTags || typeof store.seededTags !== 'object') {
    store.seededTags = {};
  }
  const { seasonKey } = getVietnamQuarterSeasonState(nowMs);
  if (store.seededTags.knightPvpQuarterlyRebackV1) {
    if (!store.knightPvpSeasonKey) {
      store.knightPvpSeasonKey = seasonKey;
      store._localMutated = true;
      return true;
    }
    return false;
  }

  let bakLbByUser = new Map();
  let bakUsersByLower = new Map();
  if (backupFile && fs.existsSync(backupFile)) {
    try {
      const bakParsed = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
      if (Array.isArray(bakParsed?.knightPvpLeaderboard)) {
        bakParsed.knightPvpLeaderboard.forEach(row => {
          if (!row?.username) return;
          bakLbByUser.set(String(row.username).trim().toLowerCase(), row);
        });
      }
      if (bakParsed?.users && typeof bakParsed.users === 'object') {
        Object.entries(bakParsed.users).forEach(([k, u]) => {
          if (!u || typeof u !== 'object') return;
          bakUsersByLower.set(String(u.username || k).trim().toLowerCase(), u);
        });
      }
    } catch {
      // Ignore corrupt backup file; fall back cleanly to live user profiles
    }
  }

  const existingLb = Array.isArray(store.knightPvpLeaderboard) ? [...store.knightPvpLeaderboard] : [];
  const lbByLower = new Map();
  existingLb.forEach(entry => {
    if (!entry?.username) return;
    lbByLower.set(String(entry.username).trim().toLowerCase(), entry);
  });

  let restoredCount = 0;
  if (store.users && typeof store.users === 'object') {
    Object.entries(store.users).forEach(([uKey, userRec]) => {
      if (!userRec || typeof userRec !== 'object') return;
      const uname = String(userRec.username || uKey).trim();
      if (!uname) return;
      const uLower = uname.toLowerCase();

      const livePvp = normalizeKnightPvpProfile(userRec.knightPvpProfile || {});
      const bakUser = bakUsersByLower.get(uLower);
      const bakPvp = bakUser?.knightPvpProfile ? normalizeKnightPvpProfile(bakUser.knightPvpProfile) : null;
      const bakRow = bakLbByUser.get(uLower) || null;
      const liveRow = lbByLower.get(uLower) || null;

      const bakRp = Math.max(
        Math.floor(Number(bakRow?.rp) || 0),
        Math.floor(Number(bakPvp?.rp) || 0)
      );
      const liveRowRp = Math.floor(Number(liveRow?.rp) || 0);
      // If user's RP was wiped to 0 by the old Monday reset while peakRp > 0, recover exact RP from .bak or peakRp
      const candidateRestoredRp =
        bakRp > 0
          ? Math.max(livePvp.rp, liveRowRp, bakRp)
          : livePvp.rp === 0 && livePvp.peakRp > 0
          ? Math.max(liveRowRp, livePvp.peakRp)
          : Math.max(livePvp.rp, liveRowRp);

      const mergedWins = Math.max(livePvp.wins, Number(bakPvp?.wins) || 0, Number(bakRow?.wins) || 0, Number(liveRow?.wins) || 0);
      const mergedLosses = Math.max(livePvp.losses, Number(bakPvp?.losses) || 0, Number(bakRow?.losses) || 0, Number(liveRow?.losses) || 0);
      const mergedMatches = Math.max(livePvp.matchesPlayed, mergedWins + mergedLosses);
      const mergedPeakRp = Math.max(livePvp.peakRp, candidateRestoredRp, Number(bakPvp?.peakRp) || 0, Number(bakRow?.peakRp) || 0);
      const mergedWinStreak =
        livePvp.winStreak > 0
          ? livePvp.winStreak
          : Math.max(Number(bakPvp?.winStreak) || 0, Number(bakRow?.winStreak) || 0);
      const mergedBestStreak = Math.max(
        livePvp.bestWinStreak,
        mergedWinStreak,
        Number(bakPvp?.bestWinStreak) || 0,
        Number(bakRow?.bestWinStreak) || 0
      );
      const mergedDemonWins = Math.max(
        livePvp.demonTiebreakerWins,
        Number(bakPvp?.demonTiebreakerWins) || 0,
        Number(bakRow?.demonTiebreakerWins) || 0
      );

      const hasRankHistory =
        candidateRestoredRp > 0 ||
        mergedPeakRp > 0 ||
        mergedWins > 0 ||
        mergedLosses > 0 ||
        mergedMatches > 0;
      if (!hasRankHistory) return;

      const updatedPvp = normalizeKnightPvpProfile({
        ...livePvp,
        rp: candidateRestoredRp,
        peakRp: mergedPeakRp,
        wins: mergedWins,
        losses: mergedLosses,
        matchesPlayed: mergedMatches,
        winStreak: mergedWinStreak,
        bestWinStreak: mergedBestStreak,
        demonTiebreakerWins: mergedDemonWins,
        seasonKey
      });
      store.users[uKey] = {
        ...userRec,
        knightPvpProfile: updatedPvp
      };

      const tier = getKnightPvpRankTier(updatedPvp.rp);
      const skinId =
        userRec.knightRpgProfile?.equippedSkin ||
        userRec.knightRpgProfile?.equippedCharacterId ||
        liveRow?.skinId ||
        bakRow?.skinId ||
        'knight_arthur';
      const rebuiltRow = {
        id: liveRow?.id || bakRow?.id || `kpvp_${uname}`,
        username: uname,
        name: userRec.name || liveRow?.name || bakRow?.name || uname,
        rp: updatedPvp.rp,
        peakRp: updatedPvp.peakRp,
        wins: updatedPvp.wins,
        losses: updatedPvp.losses,
        winStreak: updatedPvp.winStreak,
        bestWinStreak: updatedPvp.bestWinStreak,
        demonTiebreakerWins: updatedPvp.demonTiebreakerWins,
        tierId: tier.id,
        tierOrder: tier.tierOrder,
        tierIcon: tier.icon,
        tierLabel: tier.label,
        skinId,
        lastOpponent: String(liveRow?.lastOpponent || bakRow?.lastOpponent || '').slice(0, 60),
        seasonKey,
        updatedAtMs: Math.max(Number(liveRow?.updatedAtMs) || 0, Number(bakRow?.updatedAtMs) || 0, nowMs)
      };
      lbByLower.set(uLower, rebuiltRow);
      restoredCount += 1;
    });
  }

  // Also restore any backup leaderboard rows whose users weren't matched in store.users
  bakLbByUser.forEach((bakRow, uLower) => {
    if (lbByLower.has(uLower)) return;
    const rpVal = Math.max(0, Math.floor(Number(bakRow.rp) || 0));
    if (rpVal <= 0 && !(Number(bakRow.wins) > 0)) return;
    const tier = getKnightPvpRankTier(rpVal);
    lbByLower.set(uLower, {
      ...bakRow,
      rp: rpVal,
      tierId: tier.id,
      tierOrder: tier.tierOrder,
      tierIcon: tier.icon,
      tierLabel: tier.label,
      seasonKey
    });
    restoredCount += 1;
  });

  const sortedLb = Array.from(lbByLower.values())
    .sort(
      (a, b) =>
        (Number(b.rp) || 0) - (Number(a.rp) || 0) ||
        (Number(b.wins) || 0) - (Number(a.wins) || 0) ||
        (Number(b.peakRp) || 0) - (Number(a.peakRp) || 0) ||
        (Number(b.updatedAtMs) || 0) - (Number(a.updatedAtMs) || 0)
    )
    .slice(0, 200);

  store.knightPvpLeaderboard = sortedLb;
  store.knightPvpSeasonKey = seasonKey;
  store.seededTags.knightPvpQuarterlyRebackV1 = true;
  store._localMutated = true;
  if (restoredCount > 0) {
    console.log(`[Knight PvP] Quarterly reback restored ${restoredCount} player rank record(s) for season ${seasonKey}.`);
  }
  return true;
}

/**
 * Resets Knight Dragon 1v1 PvP Rank ONLY at the start of each Vietnam calendar quarter
 * (4 quarters/year: Q1 Jan 1, Q2 Apr 1, Q3 Jul 1, Q4 Oct 1 at 00:00 VN time).
 * Archives the completed quarter's leaderboard before starting the new season.
 */
export function ensureQuarterlyPvpSeasonReset(store, nowMs = Date.now()) {
  if (!store || typeof store !== 'object') return false;
  const { seasonKey } = getVietnamQuarterSeasonState(nowMs);
  if (!store.knightPvpSeasonKey) {
    store.knightPvpSeasonKey = seasonKey;
    return false;
  }
  if (store.knightPvpSeasonKey === seasonKey) {
    return false;
  }

  const endingSeasonKey = store.knightPvpSeasonKey;
  const prevArchive = Array.isArray(store.archivedKnightPvpSeasons) ? store.archivedKnightPvpSeasons : [];
  if (Array.isArray(store.knightPvpLeaderboard) && store.knightPvpLeaderboard.length > 0) {
    const filteredArchive = prevArchive.filter(item => item?.seasonKey !== endingSeasonKey);
    store.archivedKnightPvpSeasons = [
      {
        seasonKey: endingSeasonKey,
        endedAtMs: nowMs,
        leaderboard: store.knightPvpLeaderboard.slice(0, 200)
      },
      ...filteredArchive
    ].slice(0, 24);
  }

  store.knightPvpLeaderboard = [];
  store.knightPvpSeasonKey = seasonKey;

  if (store.users && typeof store.users === 'object') {
    Object.keys(store.users).forEach(uKey => {
      const u = store.users[uKey];
      if (!u || typeof u !== 'object' || !u.knightPvpProfile) return;
      const normPvp = normalizeKnightPvpProfile(u.knightPvpProfile);
      store.users[uKey] = {
        ...u,
        knightPvpProfile: {
          ...normPvp,
          peakRp: Math.max(normPvp.peakRp, normPvp.rp),
          rp: 0,
          winStreak: 0,
          seasonKey
        }
      };
    });
  }

  store._localMutated = true;
  console.log(`[Knight PvP] Rolled PvP Rank season ${endingSeasonKey} -> ${seasonKey} (quarterly reset).`);
  return true;
}

function ensureKnightPvpMaps(store) {
  if (!(store._knightPvpQueue instanceof Map)) store._knightPvpQueue = new Map();
  if (!(store._knightPvpMatches instanceof Map)) store._knightPvpMatches = new Map();
  if (!(store._knightPvpRooms instanceof Map)) store._knightPvpRooms = new Map();
}

function advanceKnightPvpTopicDraftOnMatch(m, nowMs = Date.now()) {
  if (!m || m.status !== 'TOPIC_BAN' || !m.topicDraft) return false;
  const stepped = resolveKnightPvpTopicDraftStep(m.topicDraft, {
    seed: m.seed || m.id,
    nowMs,
    isNpcOpponent: Boolean(m.p2?.isNpc)
  });
  if (!stepped.changed) return false;
  m.topicDraft = stepped.draft;
  if (stepped.draft.selectedTopicId) {
    m.topicId = stepped.draft.selectedTopicId;
    m.topicLabel = stepped.draft.selectedTopicLabel || stepped.draft.selectedTopicId;
  }
  if (stepped.draft.phase === 'DONE') {
    m.status = 'PLAYING';
    m.startedAt = nowMs;
    m.roundReadyAtMs = nowMs + 2500;
    m.questionStartedAtMs = nowMs + 2500;
    m.p1.lives = KNIGHT_PVP_LIVES_PER_ROUND;
    m.p2.lives = KNIGHT_PVP_LIVES_PER_ROUND;
    m.p1.frozenUntilMs = 0;
    m.p2.frozenUntilMs = 0;
  }
  m.updatedAtMs = nowMs;
  return true;
}

function startKnightPvpTopicBanOnMatch(store, m, nowMs = Date.now()) {
  const fastTimers = process.env.KNIGHT_PVP_TEST_FAST_TIMERS === '1';
  const catalog = buildKnightPvpTopicCatalog({
    vocabPresets: VOCAB_PRESETS,
    customVocabTopics: store.customVocabTopics || [],
    hiddenPresetVocabKeys: store.hiddenPresetVocabKeys || []
  });
  m.status = 'TOPIC_BAN';
  m.topicDraft = createKnightPvpTopicDraft({
    catalog,
    seed: m.seed || m.id,
    nowMs,
    isNpcOpponent: Boolean(m.p2?.isNpc),
    banPhaseMs: fastTimers ? 250 : KNIGHT_PVP_BAN_PHASE_SEC * 1000,
    spinDurationMs: fastTimers ? 120 : KNIGHT_PVP_ROULETTE_SPIN_MS,
    revealDurationMs: fastTimers ? 150 : KNIGHT_PVP_TOPIC_REVEAL_SEC * 1000
  });
  m.p1.lives = KNIGHT_PVP_LIVES_PER_ROUND;
  m.p2.lives = KNIGHT_PVP_LIVES_PER_ROUND;
  m.p1.frozenUntilMs = 0;
  m.p2.frozenUntilMs = 0;
  m.updatedAtMs = nowMs;
}

function advanceKnightPvpReadyCheckOnMatch(store, m, nowMs = Date.now()) {
  if (!m || m.status !== 'READY_CHECK') return false;
  let mutated = false;
  if (m.p2?.isNpc && !m.p2.accepted && nowMs >= (Number(m.npcAcceptAtMs) || 0)) {
    m.p2.accepted = true;
    m.updatedAtMs = nowMs;
    mutated = true;
    if (m.p1?.accepted) {
      startKnightPvpTopicBanOnMatch(store, m, nowMs);
      return true;
    }
  }
  if (nowMs > (Number(m.readyDeadlineMs) || 0) + 2500) {
    m.status = 'CANCELLED';
    m.finishReason = 'Hết thời gian xác nhận vào trận.';
    m.updatedAtMs = nowMs;
    return true;
  }
  return mutated;
}

function pruneStaleKnightPvpRuntime(store, nowMs = Date.now()) {
  ensureKnightPvpMaps(store);
  let mutated = false;
  for (const [unameLower, q] of store._knightPvpQueue.entries()) {
    if (!q || nowMs - (Number(q.queuedAt) || 0) > 90_000) {
      store._knightPvpQueue.delete(unameLower);
    }
  }
  for (const [mId, m] of store._knightPvpMatches.entries()) {
    if (!m) {
      store._knightPvpMatches.delete(mId);
      continue;
    }
    if (m.status === 'READY_CHECK') {
      if (advanceKnightPvpReadyCheckOnMatch(store, m, nowMs)) mutated = true;
    }
    if (m.status === 'TOPIC_BAN') {
      if (advanceKnightPvpTopicDraftOnMatch(m, nowMs)) mutated = true;
    }
    const ageMs = nowMs - (Number(m.updatedAtMs || m.createdAt) || 0);
    if ((m.status === 'FINISHED' || m.status === 'CANCELLED') && ageMs > 180_000) {
      store._knightPvpMatches.delete(mId);
    } else if (ageMs > 900_000) {
      if (m.status === 'PLAYING') {
        if (m.mode === 'ranked_human' && m.p1?.username && m.p2?.username && !m.p2?.isNpc) {
          const p1Act = Number(m.p1.lastActionAtMs || m.startedAt || m.createdAt) || 0;
          const p2Act = Number(m.p2.lastActionAtMs || m.startedAt || m.createdAt) || 0;
          const p1MoreActive = p1Act > p2Act + 15_000 || (Math.abs(p1Act - p2Act) <= 15_000 && (Number(m.p1.roundsWon) || 0) > (Number(m.p2.roundsWon) || 0));
          const p2MoreActive = p2Act > p1Act + 15_000 || (Math.abs(p1Act - p2Act) <= 15_000 && (Number(m.p2.roundsWon) || 0) > (Number(m.p1.roundsWon) || 0));
          m.status = 'FINISHED';
          m.updatedAtMs = nowMs;
          if (p1MoreActive || p2MoreActive) {
            const winnerSlot = p1MoreActive ? 'p1' : 'p2';
            const loserSlot = winnerSlot === 'p1' ? 'p2' : 'p1';
            m.winnerSlot = winnerSlot;
            m.finishReason = `${m[loserSlot].name || m[loserSlot].username} mất kết nối quá thời gian (-1 uy tín).`;
            m.rewards = {
              [winnerSlot]: settleKnightPvpRankedRewards(store, m[winnerSlot].username, {
                didWin: true,
                isDemonTiebreaker: Boolean(m.tiebreakerTriggered),
                opponentName: m[loserSlot].name,
                mode: 'ranked_human',
                nowMs
              }),
              [loserSlot]: settleKnightPvpRankedRewards(store, m[loserSlot].username, {
                didWin: false,
                isDemonTiebreaker: false,
                opponentName: m[winnerSlot].name,
                mode: 'ranked_human',
                nowMs,
                reputationPenalty: true
              })
            };
          } else {
            m.winnerSlot = '';
            m.finishReason = 'Trận đấu hết hạn do cả hai bên mất kết nối (-1 uy tín).';
            m.rewards = {
              p1: settleKnightPvpRankedRewards(store, m.p1.username, {
                didWin: false,
                isDemonTiebreaker: false,
                opponentName: m.p2.name,
                mode: 'ranked_human',
                nowMs,
                reputationPenalty: true
              }),
              p2: settleKnightPvpRankedRewards(store, m.p2.username, {
                didWin: false,
                isDemonTiebreaker: false,
                opponentName: m.p1.name,
                mode: 'ranked_human',
                nowMs,
                reputationPenalty: true
              })
            };
          }
          mutated = true;
          continue;
        } else if (m.mode === 'ranked_npc' && m.p1?.username) {
          settleKnightPvpRankedRewards(store, m.p1.username, {
            didWin: false,
            isDemonTiebreaker: false,
            opponentName: m.p2?.name || 'NPC',
            mode: 'ranked_npc',
            nowMs,
            reputationPenalty: true
          });
          mutated = true;
        } else if (m.mode === 'casual_room') {
          [m.p1?.username, !m.p2?.isNpc ? m.p2?.username : ''].filter(Boolean).forEach(uname => {
            const uKey = findUserKeyInStore(store, uname);
            const uRec = uKey ? store.users?.[uKey] : null;
            if (uKey && uRec && !uRec.isGuest) {
              const pen = applyPvpForfeitReputationPenalty(uRec.knightPvpProfile || {});
              store.users[uKey] = { ...uRec, knightPvpProfile: pen.nextProfile };
              mutated = true;
            }
          });
        }
      }
      store._knightPvpMatches.delete(mId);
    }
  }
  for (const [code, room] of store._knightPvpRooms.entries()) {
    if (!room || nowMs - (Number(room.updatedAtMs || room.createdAt) || 0) > 1_800_000) {
      store._knightPvpRooms.delete(code);
    }
  }
  return mutated;
}

function syncEquippedSkinToPvpLeaderboard(store, username, skinId) {
  if (!store || !username || !skinId) return;
  const uLower = String(username).trim().toLowerCase();
  if (Array.isArray(store.knightPvpLeaderboard)) {
    store.knightPvpLeaderboard = store.knightPvpLeaderboard.map(entry =>
      entry && String(entry.username || '').trim().toLowerCase() === uLower
        ? { ...entry, skinId }
        : entry
    );
  }
}

function resolveLiveLeaderboardSkinId(store, entry) {
  if (!entry?.username || !store?.users) return entry?.skinId || 'knight_arthur';
  const uKey = findUserKeyInStore(store, entry.username);
  const uRec = uKey ? store.users[uKey] : null;
  const liveSkin =
    uRec?.knightRpgProfile?.equippedSkin ||
    uRec?.knightRpgProfile?.equippedCharacterId ||
    '';
  return liveSkin || entry.skinId || 'knight_arthur';
}

function syncUserEquippedHeroForPvp(store, username, requestedSkinId = '', isSuperAdmin = false) {
  const cleanSkin = String(requestedSkinId || '').trim();
  if (!cleanSkin) return;
  const validSkin = KNIGHT_CHARACTER_SKINS.find(s => s.id === cleanSkin);
  if (!validSkin) return;
  const uKey = findUserKeyInStore(store, username);
  const userRec = uKey ? store.users?.[uKey] : null;
  if (!uKey || !userRec || userRec.isGuest) return;
  const unlockAll = Boolean(isSuperAdmin || isAdminUnlockAllHeroesUser(userRec.username || uKey, userRec));
  if (validSkin.adminOnly && !unlockAll) return;
  const rpg = normalizeKnightRpgProfile(userRec.knightRpgProfile || {}, Date.now(), { unlockAllHeroes: unlockAll });
  const allowed = unlockAll || cleanSkin === 'knight_arthur' || rpg.unlockedSkins.includes(cleanSkin);
  if (!allowed) return;
  if (rpg.equippedSkin !== cleanSkin) {
    store.users[uKey] = {
      ...userRec,
      knightRpgProfile: {
        ...rpg,
        equippedSkin: cleanSkin,
        equippedCharacterId: cleanSkin
      }
    };
  }
  syncEquippedSkinToPvpLeaderboard(store, userRec.username || uKey, cleanSkin);
}

function buildFighterSlotFromUser(userRecord, fallbackUsername = '', store = null) {
  const uname = String(userRecord?.username || fallbackUsername || 'player');
  const unlockAll = isAdminUnlockAllHeroesUser(uname, userRecord);
  const rpg = normalizeKnightRpgProfile(userRecord?.knightRpgProfile || {}, Date.now(), { unlockAllHeroes: unlockAll });
  const pvp = normalizeKnightPvpProfile(userRecord?.knightPvpProfile || {});
  const tier = getKnightPvpRankTier(pvp.rp);
  let titleBadge = null;
  try {
    if (userRecord && store) {
      const resolvedTitle = resolveVisibleTitleBadge(
        userRecord,
        store.attempts || [],
        store.rooms || {},
        store.customTitles || [],
        store.paymentConfig || null,
        {
          gamePracticeLeaderboard: store.gamePracticeLeaderboard || [],
          dailyRankTitles: store.dailyRankTitles || null,
          usersDb: store.users || {}
        }
      );
      titleBadge = resolveBattleTitleBadgePayload(resolvedTitle);
    }
  } catch {
    titleBadge = null;
  }
  return {
    username: uname,
    name: userRecord?.name || uname,
    avatarUrl: resolveEffectiveUserAvatarUrl(userRecord),
    isNpc: false,
    rp: pvp.rp,
    tierId: tier.id,
    tierLabel: tier.label,
    tierIcon: tier.icon,
    titleBadge,
    skinId: rpg.equippedSkin || 'knight_arthur',
    weaponId: rpg.equippedWeapon || '',
    accepted: false,
    lives: KNIGHT_PVP_LIVES_PER_ROUND,
    roundsWon: 0,
    hits: 0,
    freezes: 0,
    frozenUntilMs: 0
  };
}

function settleKnightPvpRankedRewards(
  store,
  username,
  { didWin = false, isDemonTiebreaker = false, opponentName = 'Đối thủ', mode = 'ranked_npc', nowMs = Date.now(), reputationPenalty = false } = {}
) {
  if (mode !== 'ranked_npc' && mode !== 'ranked_human') return null;
  // Ensure quarterly rank rollover happens BEFORE reading prevPvp / settling new season RP
  ensureQuarterlyPvpSeasonReset(store, nowMs);
  const uKey = findUserKeyInStore(store, username);
  const userRec = uKey ? store.users?.[uKey] : null;
  if (!uKey || !userRec || userRec.isGuest) return null;

  const prevPvp = normalizeKnightPvpProfile(userRec.knightPvpProfile || {});
  const tierBefore = getKnightPvpRankTier(prevPvp.rp);
  const streakBonusRp = didWin && prevPvp.winStreak >= 2 ? 5 : 0;
  const demonBonusRp = didWin && isDemonTiebreaker ? 8 : 0;
  const rpDelta = didWin
    ? tierBefore.winRp + streakBonusRp + demonBonusRp
    : -Math.min(prevPvp.rp, tierBefore.lossRp);
  const nextRp = Math.max(0, prevPvp.rp + rpDelta);
  const nextWinStreak = didWin ? prevPvp.winStreak + 1 : 0;
  let nextPvp = normalizeKnightPvpProfile({
    ...prevPvp,
    rp: nextRp,
    peakRp: Math.max(prevPvp.peakRp, nextRp),
    wins: prevPvp.wins + (didWin ? 1 : 0),
    losses: prevPvp.losses + (didWin ? 0 : 1),
    winStreak: nextWinStreak,
    bestWinStreak: Math.max(prevPvp.bestWinStreak, nextWinStreak),
    demonTiebreakerWins: prevPvp.demonTiebreakerWins + (didWin && isDemonTiebreaker ? 1 : 0),
    matchesPlayed: prevPvp.matchesPlayed + 1
  });
  let reputationDelta = 0;
  if (reputationPenalty) {
    const pen = applyPvpForfeitReputationPenalty(nextPvp);
    nextPvp = pen.nextProfile;
    reputationDelta = pen.delta;
  }

  const goldGain = didWin ? tierBefore.goldWin + (isDemonTiebreaker ? 80 : 0) : 45;
  const unlockAll = isAdminUnlockAllHeroesUser(userRec.username || uKey, userRec);
  const prevRpg = normalizeKnightRpgProfile(userRec.knightRpgProfile || {}, nowMs, { unlockAllHeroes: unlockAll });
  const nextRpg = {
    ...prevRpg,
    gold: Math.max(0, (Number(prevRpg.gold) || 0) + goldGain)
  };

  store.users[uKey] = {
    ...userRec,
    knightPvpProfile: nextPvp,
    knightRpgProfile: nextRpg
  };

  // Upsert quarterly 1v1 PvP Leaderboard (season already rolled over at top of settlement)
  const { seasonKey: activePvpSeasonKey } = getVietnamQuarterSeasonState(nowMs);
  const list = Array.isArray(store.knightPvpLeaderboard) ? [...store.knightPvpLeaderboard] : [];
  const existingIdx = list.findIndex(
    e => String(e?.username || '').toLowerCase() === String(userRec.username || uKey).toLowerCase()
  );
  const nextTier = getKnightPvpRankTier(nextPvp.rp);
  const rankChange =
    nextTier.tierOrder > tierBefore.tierOrder
      ? 'promoted'
      : nextTier.tierOrder < tierBefore.tierOrder
      ? 'demoted'
      : 'same';
  const rowEntry = {
    id: existingIdx >= 0 ? list[existingIdx].id : `kpvp_${userRec.username || uKey}`,
    username: userRec.username || uKey,
    name: userRec.name || userRec.username || uKey,
    rp: nextPvp.rp,
    peakRp: nextPvp.peakRp,
    wins: nextPvp.wins,
    losses: nextPvp.losses,
    winStreak: nextPvp.winStreak,
    bestWinStreak: nextPvp.bestWinStreak,
    demonTiebreakerWins: nextPvp.demonTiebreakerWins,
    tierId: nextTier.id,
    tierOrder: nextTier.tierOrder,
    tierIcon: nextTier.icon,
    tierLabel: nextTier.label,
    skinId: nextRpg.equippedSkin || 'knight_arthur',
    lastOpponent: String(opponentName || '').slice(0, 60),
    seasonKey: activePvpSeasonKey,
    updatedAtMs: nowMs
  };
  if (existingIdx >= 0) list[existingIdx] = rowEntry;
  else list.push(rowEntry);
  list.sort(
    (a, b) =>
      (Number(b.rp) || 0) - (Number(a.rp) || 0) ||
      (Number(b.wins) || 0) - (Number(a.wins) || 0) ||
      (Number(b.updatedAtMs) || 0) - (Number(a.updatedAtMs) || 0)
  );
  store.knightPvpLeaderboard = list.slice(0, 200);

  if (grantFirstGameStarterGiftIfEligible(store, userRec.username || uKey)) {
    // Starter gift applied if this was the player's very first completed game
  }

  return {
    didWin,
    rpDelta,
    nextRp: nextPvp.rp,
    goldGain,
    winStreak: nextPvp.winStreak,
    tierBeforeId: tierBefore.id,
    tierBeforeLabel: tierBefore.label,
    tierBeforeIcon: tierBefore.icon,
    tierId: nextTier.id,
    tierLabel: nextTier.label,
    tierIcon: nextTier.icon,
    rankChange,
    reputation: nextPvp.reputation,
    reputationDelta,
    isDemonTiebreaker
  };
}

function buildKnightPvpRealtimeForViewer(store, viewer, nowMs = Date.now()) {
  if (!viewer?.username || viewer.isGuest) return null;
  pruneStaleKnightPvpRuntime(store, nowMs);
  const vLower = String(viewer.username).toLowerCase();
  const qEntry = store._knightPvpQueue.get(vLower) || null;

  let activeMatch = null;
  for (const m of store._knightPvpMatches.values()) {
    if (!m) continue;
    const isP1 = String(m.p1?.username || '').toLowerCase() === vLower;
    const isP2 = !m.p2?.isNpc && String(m.p2?.username || '').toLowerCase() === vLower;
    if (!isP1 && !isP2) continue;
    if (
      !activeMatch ||
      (m.status === 'PLAYING' || m.status === 'TOPIC_BAN' || m.status === 'READY_CHECK') ||
      (Number(m.updatedAtMs) || 0) > (Number(activeMatch.updatedAtMs) || 0)
    ) {
      activeMatch = m;
    }
  }

  let activeRoom = null;
  for (const r of store._knightPvpRooms.values()) {
    if (!r) continue;
    const isHost = String(r.hostUsername || '').toLowerCase() === vLower;
    const isGuest = String(r.guestUsername || '').toLowerCase() === vLower;
    if (isHost || isGuest) {
      activeRoom = r;
      break;
    }
  }

  const vKeySelf = findUserKeyInStore(store, viewer.username) || viewer.username;
  const selfRec = store.users?.[vKeySelf] || viewer;
  const selfPvp = normalizeKnightPvpProfile(selfRec?.knightPvpProfile || {});
  const selfUnlockAll = Boolean(viewer?.isSuperAdmin || isAdminUnlockAllHeroesUser(viewer?.username, selfRec || viewer));
  const selfRpg = normalizeKnightRpgProfile(selfRec?.knightRpgProfile || {}, nowMs, { unlockAllHeroes: selfUnlockAll });

  return {
    serverNowMs: nowMs,
    inQueue: Boolean(qEntry),
    queuedAt: qEntry ? Number(qEntry.queuedAt) || nowMs : 0,
    queueTopicId: qEntry?.topicId || 'core',
    activeMatch: activeMatch ? { ...activeMatch } : null,
    activeRoom: activeRoom ? { ...activeRoom } : null,
    myPvpProfile: selfPvp,
    myEquippedSkin: selfRpg.equippedSkin || 'knight_arthur'
  };
}

function serializeRoomForViewer(room, pin, viewer, { full = false } = {}) {
  if (!room || typeof room !== 'object') return room;
  // questionSolves is server-only anti-cheat / speed-bonus state — never needed on the client
  const { questionSolves: _omitQuestionSolves, ...withoutSolves } = room;
  const isStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));
  if (isStaff) {
    return withoutSolves;
  }
  const viewerUsername = String(viewer?.username || '').trim();
  const viewerLower = viewerUsername.toLowerCase();
  const isMyHostedFriendRoom = Boolean(
    withoutSolves.roomMode === 'friend_vip' &&
    withoutSolves.hostUsername &&
    withoutSolves.hostUsername === viewerUsername
  );
  const isParticipant = Boolean(
    viewerLower &&
    (Object.keys(withoutSolves.lobbyPlayers || {}).some(k => k.toLowerCase() === viewerLower) ||
      Object.keys(withoutSolves.liveMatch || {}).some(k => k.toLowerCase() === viewerLower))
  );
  if (isMyHostedFriendRoom) {
    return withoutSolves;
  }
  const { pass: _hiddenPass, inviteTokens: _hiddenInviteTokens, ...safeRoom } = withoutSolves;
  const baseSafe = { ...safeRoom, hasPassword: Boolean(_hiddenPass) };
  if (full || isParticipant) {
    return baseSafe;
  }
  // Compact non-joined rooms for students: omit heavy rawVocab/selectedWords/chatMessages
  const compact = {
    ...baseSafe,
    rawVocab: '',
    selectedWords: [],
    chatMessages: []
  };
  if (compact.status === 'ENDED') {
    const compactPlayers = {};
    Object.entries(compact.players || {}).forEach(([pKey, pRec]) => {
      if (!pRec || typeof pRec !== 'object') return;
      const isSelfPlayer = pKey.toLowerCase() === viewerLower;
      compactPlayers[pKey] = {
        name: pRec.name || pKey,
        score: Number(pRec.score) || 0,
        streak: Number(pRec.streak) || 0,
        status: pRec.status || '',
        ...(isSelfPlayer && Array.isArray(pRec.missed) ? { missed: pRec.missed.slice(0, 60) } : {})
      };
    });
    compact.lobbyPlayers = {};
    compact.liveMatch = {};
    compact.players = compactPlayers;
  }
  return compact;
}

function buildSingleRoomSnapshotForViewer(store, viewer, cleanPin) {
  const nowMs = Date.now();
  const todayKey = getVietnamDateKey(nowMs);
  const targetRoom = cleanPin ? store.rooms?.[cleanPin] : null;
  const patchedRooms = {};
  if (cleanPin && targetRoom) {
    patchedRooms[cleanPin] = serializeRoomForViewer(targetRoom, cleanPin, viewer, { full: true });
  }
  return {
    scope: 'game_room',
    authenticated: Boolean(viewer),
    bootId: store._bootId || '',
    buildId: store._buildId || '',
    version: store.version,
    catalogVersion: Number(store.catalogVersion) || 1,
    liveVersion: Number(store.liveVersion) || Math.max(1, Number(store.version) || 1),
    gameVersion: Number(store.gameVersion) || 1,
    dateKey: todayKey,
    seeded: store.seeded,
    serverTime: nowMs,
    patchedRooms
  };
}

function getSnapshotForViewer(store, viewer = null, { scope = 'full' } = {}) {
  const cleanScope = ['full', 'catalog', 'live', 'game'].includes(scope) ? scope : 'full';
  const includeCatalog = cleanScope === 'full' || cleanScope === 'catalog';
  const includeLive = cleanScope === 'full' || cleanScope === 'live';
  const includeGame = cleanScope === 'full' || cleanScope === 'live' || cleanScope === 'game';

  const nowMs = Date.now();
  pruneExpiredStoreChats(store, nowMs);
  const mondayRolledSnap = ensureWeeklyMondayReset(store, nowMs);
  const pvpQuarterRolledSnap = ensureQuarterlyPvpSeasonReset(store, nowMs);
  if (mondayRolledSnap || pvpQuarterRolledSnap) {
    store.version += 1;
    store.liveVersion = (Number(store.liveVersion) || 1) + 1;
    store.gameVersion = (Number(store.gameVersion) || 1) + 1;
  }
  const todayKey = getVietnamDateKey(nowMs);
  const basePayload = {
    scope: cleanScope,
    authenticated: Boolean(viewer),
    bootId: store._bootId || '',
    buildId: store._buildId || '',
    version: store.version,
    catalogVersion: Number(store.catalogVersion) || 1,
    liveVersion: Number(store.liveVersion) || Math.max(1, Number(store.version) || 1),
    gameVersion: Number(store.gameVersion) || 1,
    dateKey: todayKey,
    seeded: store.seeded,
    serverTime: nowMs,
    ...(includeLive
      ? {
          essayTownStudentAccess: Boolean(store.essayTownConfig?.studentAccess),
          knightGachaConfig: normalizeKnightGachaConfig(store.knightGachaConfig, nowMs),
          aiConfigured: Boolean(getEffectiveGeminiKey(store)),
          aiConfigSummary: { configured: Boolean(getEffectiveGeminiKey(store)), provider: null, maskedKey: '' },
          mailConfigured: getEffectiveMailConfig(store).configured
        }
      : {})
  };

  if (!viewer) {
    return {
      ...basePayload,
      ...(includeCatalog
        ? {
            classes: {},
            tests: [],
            customVocabTopics: [],
            hiddenPresetVocabKeys: [],
            dailyFolderLabels: {},
            dailyCustomFolders: [],
            speakingForecast: null
          }
        : {}),
      ...(includeGame
        ? {
            rooms: {},
            gamePracticeLeaderboard: [],
            knightPvpLeaderboard: [],
            knightPvpRealtime: null,
            dailyRankTitles: null
          }
        : {}),
      ...(includeLive
        ? {
            deletedUserIds: [],
            attempts: [],
            teacherNotes: {},
            users: {},
            customTitles: [],
            paymentConfig: null,
            supportAdminProfile: null,
            adminFeedbacks: [],
            myPaymentTransactions: [],
            notifications: [],
            sentNotifications: []
          }
        : {})
    };
  }

  const sanitizedUsers = {};
  const isViewerTeacherOrAdmin = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
  const viewerClassSet = isViewerTeacherOrAdmin ? new Set() : getViewerClassIdSet(store, viewer.username);
  const sameClassPeerSet = new Set();
  if (!isViewerTeacherOrAdmin && (includeLive || includeGame)) {
    viewerClassSet.forEach(cid => {
      const cls = store.classes?.[cid];
      if (cls && Array.isArray(cls.studentUsernames)) {
        cls.studentUsernames.forEach(u => {
          const cleanLower = String(u || '').trim().toLowerCase();
          if (cleanLower) sameClassPeerSet.add(cleanLower);
        });
      }
    });
  }

  if (includeLive) {
    Object.entries(store.users || {}).forEach(([uname, u]) => {
      const clean = sanitizeUserForViewer(u, viewer);
      if (!clean) return;
      if (!isViewerTeacherOrAdmin) {
        const uLower = uname.toLowerCase();
        const vLower = String(viewer.username || '').toLowerCase();
        const isSelf = uLower === vLower;
        const isTeacherRole = clean.role === 'teacher';
        const isSameClassPeer = sameClassPeerSet.has(uLower);
        if (!isSelf && !isTeacherRole && !isSameClassPeer) {
          return;
        }
      }
      sanitizedUsers[uname] = clean;
    });
  }

  const adminFields = includeLive ? buildPublicAdminSnapshotFields(store, viewer) : {};
  const notifications = includeLive ? serializeNotificationsForViewer(store, viewer) : [];
  const sentNotifications = includeLive ? serializeSentNotificationsForTeacher(store, viewer) : [];

  let globalDailyRankTitles = null;
  if (includeGame) {
    if (
      store._dailyRankCache &&
      store._dailyRankCache.version === store.version &&
      store._dailyRankCache.dateKey === todayKey
    ) {
      globalDailyRankTitles = store._dailyRankCache.data;
    } else {
      globalDailyRankTitles = computeDailyLeaderboardTitleHolders({
        attempts: store.attempts || [],
        roomsDb: store.rooms || {},
        gamePracticeLeaderboard: [
          ...(Array.isArray(store.gamePracticeLeaderboard) ? store.gamePracticeLeaderboard : []),
          ...(Array.isArray(store.archivedPrevWeekGameEntries) ? store.archivedPrevWeekGameEntries : [])
        ],
        usersDb: store.users || {}
      });
      store._dailyRankCache = {
        version: store.version,
        dateKey: todayKey,
        data: globalDailyRankTitles
      };
    }
  }

  const testStatsById = new Map();
  if (includeCatalog) {
    const paidOrderKeysByTest = new Map();
    const recordPaidOrder = (order) => {
      if (!order || order.itemType !== 'test' || !order.itemId) return;
      if (order.status && order.status !== 'paid') return;
      const tid = String(order.itemId);
      const dedupeKey = String(order.orderCode || order.id || `${order.username || ''}_${order.paidAt || order.createdAt || ''}`);
      let set = paidOrderKeysByTest.get(tid);
      if (!set) {
        set = new Set();
        paidOrderKeysByTest.set(tid, set);
      }
      set.add(dedupeKey);
    };
    (Array.isArray(store.paymentTransactions) ? store.paymentTransactions : []).forEach(recordPaidOrder);
    (Array.isArray(store.paymentOrders) ? store.paymentOrders : []).forEach(recordPaidOrder);

    const holderCountByTest = new Map();
    Object.values(store.users || {}).forEach(u => {
      if (!u || !Array.isArray(u.purchasedTestIds)) return;
      u.purchasedTestIds.forEach(rawId => {
        const tid = String(rawId || '');
        if (!tid) return;
        holderCountByTest.set(tid, (holderCountByTest.get(tid) || 0) + 1);
      });
    });

    const attemptCountByTest = new Map();
    (Array.isArray(store.attempts) ? store.attempts : []).forEach(a => {
      const tid = a?.testId ? String(a.testId) : '';
      if (!tid) return;
      attemptCountByTest.set(tid, (attemptCountByTest.get(tid) || 0) + 1);
    });

    (Array.isArray(store.tests) ? store.tests : []).forEach(t => {
      if (!t?.id) return;
      const tid = String(t.id);
      const paidCount = paidOrderKeysByTest.get(tid)?.size || 0;
      const holderCount = holderCountByTest.get(tid) || 0;
      testStatsById.set(tid, {
        purchaseCount: Math.max(paidCount, holderCount),
        attemptCount: attemptCountByTest.get(tid) || 0
      });
    });
  }
  const attachPublicTestStats = (t) => {
    if (!t?.id) return t;
    const st = testStatsById.get(String(t.id));
    if (!st) return t;
    return {
      ...t,
      purchaseCount: st.purchaseCount,
      attemptCount: st.attemptCount
    };
  };

  const buildPublicLeaderboardProfile = (entry, revealedName) => {
    const uKey = findUserKeyInStore(store, entry?.username) || entry?.username;
    const u = uKey ? store.users?.[uKey] : null;
    if (!u) return { username: entry?.username || '', name: revealedName || entry?.username || '' };
    return {
      username: u.username,
      name: revealedName || u.name || u.username,
      role: u.role || 'student',
      isSuperAdmin: Boolean(u.isSuperAdmin || u.username === SUPER_ADMIN_USERNAME),
      avatarUrl: u.avatarUrl || '',
      avatarFrame: u.avatarFrame || '',
      avatarFrameId: u.avatarFrameId || '',
      vipNameColor: u.vipNameColor || '',
      vipNeonCoverEnabled: Boolean(u.vipNeonCoverEnabled),
      subscriptionTier: u.subscriptionTier || '',
      subscriptionExpiresAt: u.subscriptionExpiresAt || null,
      showExamTierBadge: u.showExamTierBadge
    };
  };

  if (viewer.role === 'teacher') {
    const sanitizedRooms = {};
    if (includeGame) {
      Object.entries(store.rooms || {}).forEach(([pin, r]) => {
        sanitizedRooms[pin] = serializeRoomForViewer(r, pin, viewer);
      });
    }
    return {
      ...basePayload,
      ...(includeCatalog
        ? {
            classes: store.classes || {},
            tests: (store.tests || []).map(attachPublicTestStats),
            customVocabTopics: store.customVocabTopics || [],
            hiddenPresetVocabKeys: Array.isArray(store.hiddenPresetVocabKeys) ? store.hiddenPresetVocabKeys : [],
            dailyFolderLabels: store.dailyFolderLabels && typeof store.dailyFolderLabels === 'object' ? store.dailyFolderLabels : {},
            dailyCustomFolders: Array.isArray(store.dailyCustomFolders) ? store.dailyCustomFolders : [],
            speakingForecast: normalizeSpeakingForecastBank(store.speakingForecast),
            deletedTests: pruneExpiredDeletedTests(store.deletedTests || [], nowMs)
          }
        : {}),
      ...(includeGame
        ? {
            rooms: sanitizedRooms,
            gamePracticeLeaderboard: Array.isArray(store.gamePracticeLeaderboard) ? store.gamePracticeLeaderboard : [],
            knightPvpLeaderboard: (Array.isArray(store.knightPvpLeaderboard) ? store.knightPvpLeaderboard : [])
              .filter(e => Boolean(e?.username))
              .map(e => ({
                ...e,
                skinId: resolveLiveLeaderboardSkinId(store, e),
                publicProfile: buildPublicLeaderboardProfile(e, e.name || e.username)
              })),
            knightPvpRealtime: buildKnightPvpRealtimeForViewer(store, viewer, nowMs),
            dailyRankTitles: globalDailyRankTitles
          }
        : {}),
      ...(includeLive
        ? {
            aiConfigSummary: getAiConfigSummary(store),
            aiUsageLogs: (Array.isArray(store.aiUsageLogs) ? store.aiUsageLogs : []).slice(0, 30),
            deletedUserIds: (store.deletedUserIds || []).filter(id => id !== SUPER_ADMIN_USERNAME),
            attempts: store.attempts || [],
            teacherNotes: store.teacherNotes || {},
            users: sanitizedUsers,
            customTitles: Array.isArray(store.customTitles) ? store.customTitles : [],
            adminAuditLogs: (Array.isArray(store.adminAuditLogs) ? store.adminAuditLogs : []).slice(0, 250),
            vouchers: Array.isArray(store.vouchers) ? store.vouchers : [],
            paymentConfig: getPublicPaymentConfigSummary(store),
            ...adminFields,
            notifications,
            sentNotifications
          }
        : {})
    };
  }

  // Strict Guest view: ONLY public Thực Chiến & Mock Test exams + own attempts; hide Daily, Forecast, Game, Classes, Peers, Titles
  const storeTestById = includeLive
    ? new Map((store.tests || []).filter(t => t?.id).map(t => [t.id, t]))
    : null;

  if (viewer.isGuest) {
    const myGuestAttempts = includeLive || includeCatalog
      ? (store.attempts || [])
          .filter(a => a && (a.studentId === viewer.username || a.studentUsername === viewer.username))
          .map(att => sanitizeAttemptForStudentViewer(att, storeTestById))
      : [];
    const guestSubmittedIds = new Set(myGuestAttempts.map(a => a.testId).filter(Boolean));
    const guestTests = includeCatalog
      ? (store.tests || [])
          .filter(t => {
            if (!t || (t.visibility || 'public') === 'private') return false;
            if (t.testMode === 'single_skill') return false;
            const assigned = normalizeClassIdList(t.assignedClassIds);
            if (assigned.length > 0) return false;
            return true;
          })
          .map(t =>
            sanitizeTestForStudentOrGuestViewer(store, viewer, t, guestSubmittedIds, attachPublicTestStats, nowMs)
          )
      : [];
    const selfClean = sanitizedUsers[viewer.username] ? { [viewer.username]: sanitizedUsers[viewer.username] } : {};
    return {
      ...basePayload,
      ...(includeCatalog
        ? {
            classes: {},
            tests: guestTests,
            customVocabTopics: [],
            hiddenPresetVocabKeys: [],
            dailyFolderLabels: {},
            dailyCustomFolders: [],
            speakingForecast: null
          }
        : {}),
      ...(includeGame
        ? {
            rooms: {},
            gamePracticeLeaderboard: [],
            knightPvpLeaderboard: [],
            knightPvpRealtime: null,
            dailyRankTitles: null
          }
        : {}),
      ...(includeLive
        ? {
            deletedUserIds: [],
            attempts: myGuestAttempts,
            teacherNotes: {},
            users: selfClean,
            customTitles: [],
            paymentConfig: getPublicPaymentConfigSummary(store),
            ...adminFields,
            notifications,
            sentNotifications: []
          }
        : {})
    };
  }

  // Strict student view: hide private tests & other-class tests, strip keys & Speaking exam-room passwords, isolate peers by class
  const studentClasses = {};
  if (includeCatalog) {
    Object.entries(store.classes || {}).forEach(([cid, cls]) => {
      if (cls && viewerClassSet.has(cls.id || cid)) {
        studentClasses[cid] = {
          id: cls.id || cid,
          name: cls.name,
          description: cls.description || '',
          color: cls.color || 'teal',
          studentUsernames: Array.isArray(cls.studentUsernames)
            ? cls.studentUsernames.filter(u => Boolean(store.users?.[u]))
            : [viewer.username]
        };
      }
    });
  }

  let studentTests = [];
  if (includeCatalog) {
    const viewerAttemptsForCatalog = (store.attempts || []).filter(
      a => a.studentId === viewer.username || a.studentUsername === viewer.username
    );
    const submittedTestIds = new Set(viewerAttemptsForCatalog.map(a => a.testId).filter(Boolean));

    studentTests = (store.tests || [])
      .filter(t => {
        if ((t?.visibility || 'public') === 'private') return false;
        const assigned = normalizeClassIdList(t?.assignedClassIds);
        if (assigned.length > 0 && !assigned.some(cid => viewerClassSet.has(cid))) return false;
        return true;
      })
      .map(t =>
        sanitizeTestForStudentOrGuestViewer(store, viewer, t, submittedTestIds, attachPublicTestStats, nowMs)
      );
  }

  const studentAttempts = includeLive
    ? (store.attempts || [])
        .filter(att => {
          if (!att) return false;
          const attStuLower = String(att.studentId || att.studentUsername || '').trim().toLowerCase();
          if (attStuLower === String(viewer.username || '').toLowerCase()) return true;
          if (sameClassPeerSet.has(attStuLower)) return true;
          return store.users?.[att.studentId]?.role === 'teacher';
        })
        .map(att => {
          const isMine = att.studentId === viewer.username || att.studentUsername === viewer.username;
          return isMine
            ? sanitizeAttemptForStudentViewer(att, storeTestById)
            : sanitizeAttemptForPeer(att, storeTestById);
        })
    : [];

  const studentRooms = {};
  if (includeGame) {
    Object.entries(store.rooms || {}).forEach(([pin, r]) => {
      if (!r) return;
      studentRooms[pin] = serializeRoomForViewer(r, pin, viewer);
    });
  }

  const myNote = includeLive ? store.teacherNotes?.[viewer.username] : undefined;
  const viewerLower = String(viewer.username || '').trim().toLowerCase();

  let studentDailyRankTitles = null;
  if (includeGame && globalDailyRankTitles) {
    const studentDailyByTitleId = {};
    const studentDailyByUsername = {};
    Object.entries(globalDailyRankTitles.byTitleId || {}).forEach(([tid, rec]) => {
      if (!rec) return;
      const holderLower = String(rec.username || '').trim().toLowerCase();
      const canRevealHolder = holderLower && (holderLower === viewerLower || sameClassPeerSet.has(holderLower));
      if (canRevealHolder) {
        studentDailyByTitleId[tid] = rec;
        studentDailyByUsername[holderLower] = rec;
      } else {
        studentDailyByTitleId[tid] = {
          ...rec,
          username: '',
          name: 'Học viên lớp khác',
          occupiedByOtherClass: true
        };
      }
    });
    const studentBoardRankings = {};
    Object.entries(globalDailyRankTitles.boardRankings || {}).forEach(([boardId, rows]) => {
      studentBoardRankings[boardId] = (Array.isArray(rows) ? rows : []).map(row => {
        const holderLower = String(row?.username || '').trim().toLowerCase();
        const canRevealHolder = holderLower && (holderLower === viewerLower || sameClassPeerSet.has(holderLower));
        return canRevealHolder
          ? row
          : { ...row, username: '', name: 'Học viên lớp khác', occupiedByOtherClass: true };
      });
    });
    studentDailyRankTitles = {
      dateKey: globalDailyRankTitles.dateKey,
      expiresAtMs: globalDailyRankTitles.expiresAtMs,
      byTitleId: studentDailyByTitleId,
      byUsername: studentDailyByUsername,
      boardRankings: studentBoardRankings
    };
  }

  // Build center-wide (all classes) game leaderboards for students,
  // returning ONLY Top 10 + the viewer's own row (with exact rank) when outside Top 10,
  // NEVER revealing total student count to students.
  const buildStudentScopedGamePracticeLeaderboard = () => {
    const { weekStartMs, weekKey: currentWeekKey } = getVietnamMondayWeekState(nowMs);
    const IGNORED_KNIGHT_SYNC_MODES = new Set(['knight_gacha_sync', 'knight_equip_sync', 'knight_admin_reset']);

    const spaceByUser = new Map();
    const knightByUser = new Map();

    const upsertSpace = (rawUname, candidate) => {
      const cleanUname = String(rawUname || '').trim();
      if (!cleanUname) return;
      const key = cleanUname.toLowerCase();
      const userKey = findUserKeyInStore(store, cleanUname);
      const userObj = userKey ? store.users?.[userKey] : null;
      if (userObj?.isGuest) return;
      const nextScore = Math.max(0, Math.floor(Number(candidate.score) || 0));
      if (nextScore <= 0) return;
      const existing = spaceByUser.get(key);
      if (!existing || nextScore > existing.score) {
        const canonicalUsername = userObj?.username || cleanUname;
        const displayName = userObj?.name || candidate.name || canonicalUsername;
        spaceByUser.set(key, {
          id: candidate.id || `gpr_space_${canonicalUsername}`,
          username: canonicalUsername,
          name: displayName,
          role: userObj?.role || candidate.role || 'student',
          gameType: 'space_shooter',
          topicId: candidate.topicId || 'core',
          topicLabel: candidate.topicLabel || existing?.topicLabel || 'Đấu Trường Phi Thuyền',
          mode: candidate.mode || 'full_4',
          score: nextScore,
          lastScore: nextScore,
          accuracyPct: candidate.accuracyPct ?? existing?.accuracyPct ?? 100,
          updatedAt: candidate.updatedAt || '',
          updatedAtMs: Number(candidate.updatedAtMs) || 0,
          publicProfile: buildPublicLeaderboardProfile({ username: canonicalUsername }, displayName)
        });
      }
    };

    const upsertKnight = (rawUname, candidate) => {
      const cleanUname = String(rawUname || '').trim();
      if (!cleanUname) return;
      const key = cleanUname.toLowerCase();
      const userKey = findUserKeyInStore(store, cleanUname);
      const userObj = userKey ? store.users?.[userKey] : null;
      if (userObj?.isGuest) return;
      const nextScore = Math.max(0, Math.floor(Number(candidate.score) || 0));
      if (nextScore <= 0) return;
      const existing = knightByUser.get(key);
      const prof = userObj?.knightRpgProfile || candidate.knightRpgProfile || {};
      const monstersSlain = Math.max(existing?.monstersSlain || 0, Math.floor(Number(prof?.monstersSlain) || 0));
      const dragonsSlain = Math.max(existing?.dragonsSlain || 0, Math.floor(Number(prof?.dragonsSlain) || 0));
      if (!existing || nextScore > existing.score) {
        const canonicalUsername = userObj?.username || cleanUname;
        const displayName = userObj?.name || candidate.name || canonicalUsername;
        knightByUser.set(key, {
          id: candidate.id || `gpr_knight_${canonicalUsername}`,
          username: canonicalUsername,
          name: displayName,
          role: userObj?.role || candidate.role || 'student',
          gameType: 'knight_rpg',
          topicId: candidate.topicId || 'core',
          topicLabel: candidate.topicLabel || existing?.topicLabel || 'Hành Trình Đồ Long',
          mode: candidate.mode || 'knight_full_4',
          score: nextScore,
          lastScore: nextScore,
          accuracyPct: candidate.accuracyPct ?? existing?.accuracyPct ?? 100,
          monstersSlain,
          dragonsSlain,
          updatedAt: candidate.updatedAt || '',
          updatedAtMs: Number(candidate.updatedAtMs) || 0,
          publicProfile: buildPublicLeaderboardProfile({ username: canonicalUsername }, displayName)
        });
      } else {
        existing.monstersSlain = monstersSlain;
        existing.dragonsSlain = dragonsSlain;
      }
    };

    (Array.isArray(store.gamePracticeLeaderboard) ? store.gamePracticeLeaderboard : []).forEach(entry => {
      if (!entry?.username) return;
      if (weekStartMs > 0 && Number(entry.updatedAtMs) > 0 && Number(entry.updatedAtMs) < weekStartMs) return;
      const isKnight =
        entry.gameType === 'knight_rpg' ||
        String(entry.mode || '').toLowerCase().startsWith('knight');
      if (isKnight) {
        if (IGNORED_KNIGHT_SYNC_MODES.has(String(entry.mode || ''))) return;
        const best = Math.max(Number(entry.score) || 0, Number(entry.lastScore) || 0);
        upsertKnight(entry.username, { ...entry, score: best });
      } else {
        const best = Math.max(Number(entry.score) || 0, Number(entry.lastScore) || 0);
        upsertSpace(entry.username, { ...entry, score: best });
      }
    });

    Object.values(store.rooms || {}).forEach(rObj => {
      if (!rObj || rObj.gameType === 'knight_rpg') return;
      const roomTs = Number(rObj.finishedAtMs || rObj.updatedAtMs || rObj.lastUpdatedAt) || 0;
      const roomLabel = rObj.name || `Phòng #${rObj.pin || ''}`;
      Object.entries(rObj.players || {}).forEach(([pKey, pVal]) => {
        if (!pVal) return;
        const pTs = Number(pVal.updatedAtMs || pVal.finishedAtMs || roomTs) || 0;
        if (weekStartMs > 0 && pTs > 0 && pTs < weekStartMs) return;
        upsertSpace(pVal.username || pKey, {
          name: pVal.name || pKey,
          role: pVal.role,
          score: Number(pVal.score) || 0,
          accuracyPct: pVal.accuracyPct ?? 100,
          topicLabel: roomLabel,
          updatedAtMs: pTs || 0
        });
      });
    });

    Object.values(store.users || {}).forEach(u => {
      if (!u?.username || u.isGuest) return;
      const uWeekKey = u?.knightRpgProfile?.bestScoreWeekKey;
      if (uWeekKey && uWeekKey !== currentWeekKey) return;
      const pBest = Math.floor(Number(u?.knightRpgProfile?.bestScore) || 0);
      if (pBest > 0) {
        upsertKnight(u.username, {
          name: u.name,
          role: u.role,
          score: pBest,
          knightRpgProfile: u.knightRpgProfile
        });
      }
    });

    const sliceTop10PlusViewer = (sortedRows) => {
      const ranked = sortedRows.map((row, idx) => ({ ...row, rank: idx + 1 }));
      const top10 = ranked.slice(0, 10);
      const myRow = ranked.find(r => String(r.username || '').trim().toLowerCase() === viewerLower);
      if (myRow && myRow.rank > 10) {
        return [...top10, myRow];
      }
      return top10;
    };

    const sortedSpace = Array.from(spaceByUser.values()).sort(
      (a, b) => b.score - a.score || (b.accuracyPct || 0) - (a.accuracyPct || 0) || (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
    );
    const sortedKnight = Array.from(knightByUser.values()).sort(
      (a, b) =>
        b.score - a.score ||
        (b.dragonsSlain || 0) - (a.dragonsSlain || 0) ||
        (b.monstersSlain || 0) - (a.monstersSlain || 0)
    );

    return [...sliceTop10PlusViewer(sortedSpace), ...sliceTop10PlusViewer(sortedKnight)];
  };

  const buildStudentScopedKnightPvpLeaderboard = () => {
    const rawList = (Array.isArray(store.knightPvpLeaderboard) ? store.knightPvpLeaderboard : [])
      .filter(entry => {
        if (!entry?.username) return false;
        const uKey = findUserKeyInStore(store, entry.username);
        const uRec = uKey ? store.users?.[uKey] : null;
        return !uRec?.isGuest;
      })
      .sort((a, b) => (Number(b.rp) || 0) - (Number(a.rp) || 0) || (Number(b.wins) || 0) - (Number(a.wins) || 0));

    const ranked = rawList.map((entry, idx) => {
      const liveSkinId = resolveLiveLeaderboardSkinId(store, entry);
      const uKey = findUserKeyInStore(store, entry.username);
      const uRec = uKey ? store.users?.[uKey] : null;
      const displayName = uRec?.name || entry.name || entry.username;
      return {
        ...entry,
        name: displayName,
        rank: idx + 1,
        skinId: liveSkinId,
        publicProfile: buildPublicLeaderboardProfile(entry, displayName)
      };
    });

    const top10 = ranked.slice(0, 10);
    const myRow = ranked.find(e => String(e.username || '').trim().toLowerCase() === viewerLower);
    if (myRow && myRow.rank > 10) {
      return [...top10, myRow];
    }
    return top10;
  };

  return {
    ...basePayload,
    ...(includeCatalog
      ? {
          classes: studentClasses,
          tests: studentTests,
          customVocabTopics: store.customVocabTopics || [],
          hiddenPresetVocabKeys: Array.isArray(store.hiddenPresetVocabKeys) ? store.hiddenPresetVocabKeys : [],
          dailyFolderLabels: store.dailyFolderLabels && typeof store.dailyFolderLabels === 'object' ? store.dailyFolderLabels : {},
          dailyCustomFolders: Array.isArray(store.dailyCustomFolders) ? store.dailyCustomFolders : [],
          speakingForecast: filterSpeakingForecastForViewer(store.speakingForecast, Array.from(viewerClassSet), false)
        }
      : {}),
    ...(includeGame
      ? {
          rooms: studentRooms,
          gamePracticeLeaderboard: buildStudentScopedGamePracticeLeaderboard(),
          knightPvpLeaderboard: buildStudentScopedKnightPvpLeaderboard(),
          knightPvpRealtime: buildKnightPvpRealtimeForViewer(store, viewer, nowMs),
          dailyRankTitles: studentDailyRankTitles
        }
      : {}),
    ...(includeLive
      ? {
          deletedUserIds: [],
          attempts: studentAttempts,
          teacherNotes: myNote !== undefined ? { [viewer.username]: myNote } : {},
          users: sanitizedUsers,
          customTitles: Array.isArray(store.customTitles) ? store.customTitles : [],
          paymentConfig: getPublicPaymentConfigSummary(store),
          ...adminFields,
          notifications,
          sentNotifications: []
        }
      : {})
  };
}

function authorizeSyncAction(store, type, payload = {}, viewer = null) {
  if (type === 'SEED_DEFAULTS') {
    if (!viewer) return { allowed: false, status: 401, error: 'Vui lòng đăng nhập để đồng bộ.' };
    if (viewer.role !== 'teacher') {
      return { allowed: false, status: 403, error: 'Chỉ Giáo viên mới được đồng bộ dữ liệu mặc định.' };
    }
    return { allowed: true };
  }

  if (!viewer) {
    return { allowed: false, status: 401, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  const isTeacher = viewer.role === 'teacher';
  const isSuperAdmin = Boolean(viewer.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);

  const teacherOnlyActions = new Set([
    'UPSERT_TEST',
    'UPSERT_TESTS_BULK',
    'DELETE_TEST',
    'TOGGLE_TEST_ANSWERS',
    'TOGGLE_TEST_VISIBILITY',
    'UPSERT_CLASS',
    'DELETE_CLASS',
    'UPDATE_CLASS_MEMBERS',
    'ASSIGN_TEST_CLASSES',
    'ASSIGN_FOLDER_CLASSES',
    'RENAME_DAILY_FOLDER',
    'UPSERT_DAILY_FOLDER',
    'DELETE_DAILY_FOLDER',
    'MOVE_TESTS_TO_DAILY_FOLDER',
    'BULK_UPDATE_TEST_HASHTAGS',
    'DELETE_ATTEMPT',
    'PURGE_ORPHAN_ATTEMPTS',
    'UPSERT_NOTE',
    'UPSERT_VOCAB_TOPIC',
    'DELETE_VOCAB_TOPIC',
    'SET_HIDDEN_PRESET_VOCAB_KEYS',
    'UPSERT_SPEAKING_FORECAST',
    'SET_AI_CONFIG',
    'CREATE_NOTIFICATION',
    'DELETE_NOTIFICATION'
  ]);

  const canManageTargetRoom = (pin) => {
    if (isTeacher) return true;
    const viewerRecord = store.users?.[viewer.username] || viewer;
    const cleanPin = String(pin || '').trim();
    if (!cleanPin) return false;
    const existingRoom = store.rooms?.[cleanPin];
    if (!existingRoom) {
      return type === 'UPSERT_ROOM' && canCreateFriendRoomNow(viewerRecord);
    }
    return existingRoom.roomMode === 'friend_vip' && existingRoom.hostUsername === viewer.username;
  };

  if (teacherOnlyActions.has(type)) {
    if (!isTeacher) {
      return { allowed: false, status: 403, error: 'Chỉ Giáo viên mới có quyền thực hiện thao tác này.' };
    }
    return { allowed: true };
  }

  if (!isTeacher && viewer.isGuest) {
    const guestAllowedActions = new Set([
      'UPSERT_ATTEMPT',
      'UPSERT_USER',
      'REDEEM_REAL_EXAM_CREDIT',
      'REQUEST_COVER_UNLOCK',
      'MARK_NOTIFICATIONS_READ',
      'DISMISS_NOTIFICATIONS'
    ]);
    if (!guestAllowedActions.has(type)) {
      return {
        allowed: false,
        status: 403,
        error: 'Tài khoản Khách chỉ được phép mua và làm Đề Thực Chiến & Mock Test.'
      };
    }
  }

  switch (type) {
    case 'UPSERT_ROOM': {
      const cleanPin = String(payload?.pin || '').trim();
      if (!isTeacher) {
        const viewerRecord = store.users?.[viewer.username] || viewer;
        if (cleanPin === '686868') {
          return { allowed: false, status: 403, error: 'Mã phòng 686868 dành riêng cho Giáo viên.' };
        }
        const existingRoom = cleanPin ? store.rooms?.[cleanPin] : null;
        if (existingRoom && (existingRoom.roomMode !== 'friend_vip' || existingRoom.hostUsername !== viewer.username)) {
          return { allowed: false, status: 403, error: 'Mã phòng này đang thuộc về Giáo viên hoặc chủ phòng khác.' };
        }
        if (!existingRoom && !canCreateFriendRoomNow(viewerRecord)) {
          return {
          allowed: false,
          status: 403,
          error: `Cần mua 1 Lượt Tạo Phòng (5.000đ) hoặc đăng ký Gói IELTS VIP (${formatVndCurrency(store.paymentConfig?.aieoVipPrice ?? AIEO_VIP_PRICE_VND)}/1 tháng) để tạo phòng đấu bạn bè!`
        };
        }
        const oldPin = payload?.oldPin ? String(payload.oldPin).trim() : '';
        if (oldPin && oldPin !== cleanPin) {
          const oldRoom = store.rooms?.[oldPin];
          if (!oldRoom || oldRoom.roomMode !== 'friend_vip' || oldRoom.hostUsername !== viewer.username) {
            return { allowed: false, status: 403, error: 'Không có quyền đổi mã phòng của người khác.' };
          }
        }
      }
      return { allowed: true };
    }

    case 'CLEAR_LOBBY_CHAT':
    case 'START_GAME':
    case 'FINISH_ROOM_MATCH':
    case 'KICK_LOBBY_PLAYER':
    case 'DELETE_ROOM':
    case 'RESET_LOBBY':
    case 'APPROVE_LOBBY_PLAYER':
    case 'SHUFFLE_ROOM_TEAMS': {
      const cleanPin = String(payload?.pin || '').trim();
      if (!canManageTargetRoom(cleanPin)) {
        return { allowed: false, status: 403, error: 'Chỉ Giáo viên hoặc Chủ phòng Gói IELTS VIP mới được điều khiển phòng đấu này.' };
      }
      return { allowed: true };
    }
    case 'SET_PLAYER_TEAM': {
      const cleanPin = String(payload?.pin || '').trim();
      const targetU = String(payload?.username || '').trim();
      if (!cleanPin || !store.rooms?.[cleanPin]) {
        return { allowed: false, status: 404, error: 'Không tìm thấy phòng đấu.' };
      }
      if (!canManageTargetRoom(cleanPin) && targetU !== viewer.username) {
        return { allowed: false, status: 403, error: 'Bạn chỉ có quyền đổi Team cho chính mình.' };
      }
      return { allowed: true };
    }
    case 'RESET_USER_PASSWORD': {
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (!targetKey || !targetUser) {
        return { allowed: false, status: 404, error: 'Không tìm thấy tài khoản.' };
      }
      if (!isTeacher) {
        return { allowed: false, status: 403, error: 'Không có quyền đặt lại mật khẩu.' };
      }
      if ((targetUser.isSuperAdmin || targetKey === SUPER_ADMIN_USERNAME) && !isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Không có quyền thao tác trên tài khoản Quản trị hệ thống.' };
      }
      if (targetUser.role === 'teacher' && targetKey !== viewer.username && !isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới có thể đổi mật khẩu của tài khoản Giáo viên khác.' };
      }
      const nextPass = String(payload?.password || '').trim();
      if (nextPass.length < 6 || nextPass.length > 128) {
        return { allowed: false, status: 400, error: 'Mật khẩu mới phải dài từ 6 đến 128 ký tự.' };
      }
      return { allowed: true };
    }

    case 'SET_USER_SUSPENDED':
    case 'FORCE_LOGOUT_USER': {
      if (!isTeacher) {
        return { allowed: false, status: 403, error: 'Chỉ Giáo viên / Quản trị viên mới có quyền thực hiện thao tác này.' };
      }
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (!targetKey || !targetUser) {
        return { allowed: false, status: 404, error: 'Không tìm thấy tài khoản.' };
      }
      if (targetUser.isSuperAdmin || targetKey === SUPER_ADMIN_USERNAME) {
        return { allowed: false, status: 403, error: 'Không thể khóa hoặc đăng xuất tài khoản Quản trị hệ thống.' };
      }
      if (targetKey === viewer.username) {
        return { allowed: false, status: 403, error: 'Không thể tự khóa hoặc đăng xuất chính mình từ thao tác này.' };
      }
      if (targetUser.role === 'teacher' && !isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới có quyền thao tác lên tài khoản Giáo viên khác.' };
      }
      return { allowed: true };
    }

    case 'DELETE_USER': {
      if (!isTeacher) {
        return { allowed: false, status: 403, error: 'Chỉ Giáo viên mới được xóa tài khoản.' };
      }
      const targetKey = findUserKeyInStore(store, payload?.username) || normalizeUsernameKey(payload?.username);
      const targetUser = store.users?.[targetKey];
      if (!targetKey || targetKey === SUPER_ADMIN_USERNAME || targetUser?.isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Không thể xóa tài khoản Quản trị hệ thống.' };
      }
      if (targetKey === viewer.username) {
        return { allowed: false, status: 403, error: 'Không thể tự xóa tài khoản đang đăng nhập.' };
      }
      if (targetUser?.role === 'teacher') {
        if (!isSuperAdmin) {
          return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới có quyền xóa tài khoản Giáo viên.' };
        }
        const remainingTeachers = Object.values(store.users || {}).filter(
          u => u && u.role === 'teacher' && !u.isSuperAdmin && u.username !== SUPER_ADMIN_USERNAME && u.username !== targetKey
        ).length;
        if (remainingTeachers < 1) {
          return { allowed: false, status: 403, error: 'Cần giữ lại ít nhất 1 tài khoản Giáo viên trong hệ thống.' };
        }
      }
      return { allowed: true };
    }

    case 'DELETE_USERS_BULK': {
      if (!isTeacher) {
        return { allowed: false, status: 403, error: 'Chỉ Giáo viên mới được xóa tài khoản.' };
      }
      const rawNames = Array.isArray(payload?.usernames)
        ? [...new Set(payload.usernames.map(u => findUserKeyInStore(store, u) || normalizeUsernameKey(u)).filter(Boolean))]
        : [];
      if (rawNames.length === 0) {
        return { allowed: false, status: 400, error: 'Chưa chọn tài khoản nào để xóa.' };
      }
      if (!isSuperAdmin) {
        const hasProtectedTeacher = rawNames.some(uname => {
          const target = store.users?.[uname];
          return Boolean(target?.role === 'teacher' || target?.isSuperAdmin || uname === SUPER_ADMIN_USERNAME);
        });
        if (hasProtectedTeacher) {
          return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới có quyền xóa tài khoản Giáo viên.' };
        }
      }
      const deletableNames = rawNames.filter(uname => {
        const target = store.users?.[uname];
        return uname !== SUPER_ADMIN_USERNAME && !target?.isSuperAdmin && uname !== viewer.username;
      });
      if (deletableNames.length === 0) {
        return { allowed: false, status: 403, error: 'Không có tài khoản hợp lệ nào có thể xóa.' };
      }
      const deleteSet = new Set(deletableNames);
      const remainingTeachers = Object.values(store.users || {}).filter(
        u => u && u.role === 'teacher' && !u.isSuperAdmin && u.username !== SUPER_ADMIN_USERNAME && !deleteSet.has(u.username)
      ).length;
      if (remainingTeachers < 1) {
        return { allowed: false, status: 403, error: 'Cần giữ lại ít nhất 1 tài khoản Giáo viên trong hệ thống.' };
      }
      return { allowed: true };
    }

    case 'UPSERT_USERS_BULK': {
      if (!isTeacher) {
        return { allowed: false, status: 403, error: 'Chỉ Giáo viên mới được tạo tài khoản hàng loạt.' };
      }
      const rawUsers = Array.isArray(payload?.users) ? payload.users : [];
      if (rawUsers.length === 0) {
        return { allowed: false, status: 400, error: 'Danh sách tài khoản trống.' };
      }
      if (rawUsers.length > 500) {
        return { allowed: false, status: 400, error: 'Tối đa 500 tài khoản mỗi lần nhập.' };
      }
      for (const item of rawUsers) {
        const uname = findUserKeyInStore(store, item?.username) || normalizeUsernameKey(item?.username);
        if (!uname) {
          return { allowed: false, status: 400, error: 'Có dòng tài khoản thiếu tên đăng nhập.' };
        }
        const targetExisting = store.users?.[uname];
        if ((targetExisting?.isSuperAdmin || uname === SUPER_ADMIN_USERNAME) && !isSuperAdmin) {
          return { allowed: false, status: 403, error: 'Không thể chỉnh sửa tài khoản Quản trị hệ thống.' };
        }
        const currentRole = String(targetExisting?.role || 'student').toLowerCase();
        const requestedRole = String(item?.role || currentRole).toLowerCase();
        if (!isSuperAdmin && (requestedRole === 'teacher' || currentRole === 'teacher')) {
          return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới được tạo hoặc thay đổi vai trò Giáo viên.' };
        }
      }
      return { allowed: true };
    }

    case 'UPSERT_USER': {
      const uname = findUserKeyInStore(store, payload?.username || payload?.user?.username)
        || normalizeUsernameKey(payload?.username || payload?.user?.username);
      if (!uname || !payload?.user) {
        return { allowed: false, status: 400, error: 'Thiếu thông tin tài khoản.' };
      }
      const targetExisting = store.users?.[uname];
      if ((targetExisting?.isSuperAdmin || uname === SUPER_ADMIN_USERNAME) && !isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Không thể chỉnh sửa tài khoản Quản trị hệ thống.' };
      }
      if (isTeacher && !isSuperAdmin) {
        const currentRole = String(targetExisting?.role || 'student').toLowerCase();
        const requestedRole = String(payload.user.role || currentRole).toLowerCase();
        const isSelfTeacherUpdate = uname === viewer.username && currentRole === 'teacher' && requestedRole === 'teacher';
        if ((requestedRole === 'teacher' || currentRole === 'teacher') && !isSelfTeacherUpdate) {
          return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới được tạo hoặc thay đổi vai trò Giáo viên.' };
        }
      }
      if (!isTeacher) {
        if (uname !== viewer.username) {
          return { allowed: false, status: 403, error: 'Học viên không được phép sửa tài khoản người khác.' };
        }
        if (payload.user.role === 'teacher' || payload.user.isSuperAdmin) {
          return { allowed: false, status: 403, error: 'Không có quyền nâng cấp vai trò tài khoản.' };
        }
        const incomingCover = String(payload.user.profileCoverUrl || '').trim();
        if (incomingCover && !hasCustomCoverPermission(targetExisting || viewer)) {
          const priceLabel = formatVndCurrency(store.paymentConfig?.coverUnlockPrice);
          return {
            allowed: false,
            status: 403,
            error: `Tính năng tải Ảnh Nền Riêng có giá ${priceLabel}. Vui lòng thanh toán QR để mở khóa tự động hoặc liên hệ Quản Trị Viên (0367 073 526)!`
          };
        }
        return { allowed: true };
      }
      return { allowed: true };
    }

    case 'UPDATE_PAYMENT_CONFIG': {
      if (!isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản Trị Hệ Thống mới có quyền chỉnh giá tiền & cấu hình thanh toán!' };
      }
      return { allowed: true };
    }

    case 'TOGGLE_USER_COVER_UNLOCK':
    case 'TOGGLE_USER_SUBSCRIPTION': {
      if (!isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản Trị Hệ Thống mới có quyền mở khóa / khóa quyền thu phí của học viên!' };
      }
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (!targetKey || !targetUser) {
        return { allowed: false, status: 404, error: 'Không tìm thấy tài khoản học viên.' };
      }
      return { allowed: true };
    }

    case 'REQUEST_COVER_UNLOCK': {
      if (!checkRateLimit(store._rateLimits, `pay_req:${viewer.username.toLowerCase()}`, 12, 5 * 60 * 1000)) {
        return { allowed: false, status: 429, error: 'Bạn gửi yêu cầu báo chuyển khoản quá nhanh. Vui lòng đợi ít phút rồi thử lại.' };
      }
      const reqType = payload?.itemType !== undefined && payload?.itemType !== '' ? String(payload.itemType).trim() : 'cover';
      if (!VALID_PAYMENT_ITEM_TYPES.has(reqType)) {
        return { allowed: false, status: 400, error: 'Loại gói mở khóa không hợp lệ.' };
      }
      const me = store.users?.[viewer.username] || viewer;
      if (!isTeacher && viewer.isGuest) {
        const isAllowedGuestReq =
          payload?.itemType === 'test' ||
          Boolean(getRealExamComboMeta(payload?.itemType, store.paymentConfig));
        if (!isAllowedGuestReq) {
          return {
            allowed: false,
            status: 403,
            error: 'Tài khoản Khách chỉ được phép mua Đề Thực Chiến và Mock Test.'
          };
        }
      }
      if (payload?.itemType === 'title') {
        const titleId = String(payload?.itemId || '').trim();
        const paidTitle = PAID_SHOP_TITLES.find(t => t.id === titleId);
        if (!paidTitle) {
          return { allowed: false, status: 400, error: 'Danh hiệu không hợp lệ.' };
        }
        return { allowed: true };
      }
      if (payload?.itemType === 'test') {
        const tid = String(payload?.itemId || '').trim();
        const targetTest = (store.tests || []).find(t => t?.id === tid);
        if (!targetTest || getTestPurchasePriceVnd(targetTest) <= 0) {
          return { allowed: false, status: 400, error: 'Đề thi không hợp lệ hoặc đang miễn phí.' };
        }
        return { allowed: true };
      }
      if (
        payload?.itemType === 'skill_pass' ||
        payload?.itemType === 'aieo_vip' ||
        payload?.itemType === 'room_ticket' ||
        payload?.itemType === 'gacha_wish_1' ||
        payload?.itemType === 'gacha_wish_10' ||
        Boolean(getRealExamComboMeta(payload?.itemType, store.paymentConfig))
      ) {
        return { allowed: true };
      }
      if (hasCustomCoverPermission(me) && !payload?.renew) {
        return { allowed: false, status: 400, error: 'Tài khoản của bạn đã mở khóa quyền Ảnh Nền Riêng rồi!' };
      }
      return { allowed: true };
    }

    case 'REDEEM_REAL_EXAM_CREDIT': {
      const me = store.users?.[viewer.username] || viewer;
      const tid = String(payload?.testId || '').trim();
      const targetTest = (store.tests || []).find(t => t?.id === tid);
      if (!targetTest) {
        return { allowed: false, status: 404, error: 'Không tìm thấy đề thi Thực Chiến.' };
      }
      if (targetTest.testMode === 'single_skill') {
        return { allowed: false, status: 400, error: 'Bài tập Daily Zone luôn miễn phí, không cần dùng lượt Combo.' };
      }
      if (targetTest.examCategory === 'periodic_mock' || Number(targetTest.priceVnd) >= PERIODIC_MOCK_PRICE_VND) {
        return { allowed: false, status: 400, error: 'Combo chỉ áp dụng cho đề Thực Chiến Thi Thật (100.000đ/đề), không áp dụng cho Mock Test Định Kỳ.' };
      }
      if (hasTestPurchaseAccess(me, targetTest)) {
        return { allowed: false, status: 400, error: 'Bạn đã mở khóa đề thi này rồi!' };
      }
      if (getRealExamCredits(me) < 1) {
        return { allowed: false, status: 403, error: 'Bạn chưa còn lượt Combo Thực Chiến nào. Vui lòng mua Combo 3/5/10 đề hoặc mở lẻ!' };
      }
      return { allowed: true };
    }

    case 'TEACHER_OVERRIDE_ATTEMPT_SCORE': {
      if (!isTeacher && !viewer?.isSuperAdmin) {
        return {
          allowed: false,
          status: 403,
          error: 'Chỉ Giáo viên / Quản trị viên mới được phép điều chỉnh điểm Speaking & Writing.'
        };
      }
      const attemptId = String(payload?.attemptId || '').trim();
      if (!attemptId) {
        return { allowed: false, status: 400, error: 'Thiếu mã bài làm cần điều chỉnh điểm.' };
      }
      return { allowed: true };
    }

    case 'UPSERT_ATTEMPT': {
      const att = payload?.attempt;
      if (!att?.id) return { allowed: false, status: 400, error: 'Thiếu thông tin bài làm.' };
      if (!isTeacher) {
        const existingAtt = (store.attempts || []).find(a => a.id === att.id);
        if (existingAtt && existingAtt.studentId !== viewer.username) {
          return { allowed: false, status: 403, error: 'Không được phép sửa bài nộp của học viên khác.' };
        }
        if (existingAtt && att.testId !== undefined && String(att.testId) !== String(existingAtt.testId || '')) {
          return { allowed: false, status: 403, error: 'Không được phép thay đổi mã đề thi của bài làm đã tồn tại.' };
        }
        if (existingAtt && att.studentId !== undefined && String(att.studentId) !== String(existingAtt.studentId || '')) {
          return { allowed: false, status: 403, error: 'Không được phép thay đổi mã học viên của bài làm đã tồn tại.' };
        }
        if (existingAtt) {
          return {
            allowed: false,
            status: 403,
            error: existingAtt.teacherGraded
              ? 'Bài đã chấm điểm không thể tự ý chỉnh sửa.'
              : 'Bài làm đã nộp không thể tự ý chỉnh sửa.'
          };
        }
        const test = (store.tests || []).find(t => t.id === att.testId);
        const viewerRecord = store.users?.[viewer.username] || viewer;
        if (viewer.isGuest && test && test.testMode === 'single_skill') {
          return {
            allowed: false,
            status: 403,
            error: 'Tài khoản Khách không có quyền truy cập Daily Zone — chỉ được phép làm Đề Thực Chiến & Mock Test.'
          };
        }
        if (test && !existingAtt && !hasTestPurchaseAccess(viewerRecord, test)) {
          const priceLabel = formatVndCurrency(getTestPurchasePriceVnd(test));
          return {
            allowed: false,
            status: 403,
            error: `Đề thi 4 kỹ năng này có chi phí test ${priceLabel} (1 lượt). Vui lòng mở khóa trước khi làm & nộp bài!`
          };
        }
        const examPass = test?.focusSkill !== 'speaking' ? String(test?.examPassword || '').trim() : '';
        if (test && !existingAtt && examPass) {
          const examUnlockKey = `${viewer.username}::${test.id}`;
          const persistedExamUnlockTs = Number(store.unlockedExamRooms?.[examUnlockKey] || 0);
          const unlockedExamPersisted = persistedExamUnlockTs > 0 && Date.now() - persistedExamUnlockTs <= 24 * 60 * 60 * 1000;
          const unlockedExamMem = Boolean(store._unlockedExamRooms?.has(examUnlockKey)) || unlockedExamPersisted;
          const examUnlockPayload = att.examUnlockToken ? verifyToken(att.examUnlockToken, store._authSecret) : null;
          const examTokenOk = Boolean(
            examUnlockPayload &&
            examUnlockPayload.kind === 'exam_unlock' &&
            examUnlockPayload.username === viewer.username &&
            examUnlockPayload.testId === test.id
          );
          if (!unlockedExamMem && !examTokenOk) {
            return {
              allowed: false,
              status: 403,
              code: 'EXAM_PASSWORD_REQUIRED',
              error: 'Bài thi yêu cầu nhập đúng Mật khẩu lớp / Team do Ms. Như cấp trước khi nộp bài.'
            };
          }
        }
        if (test && !existingAtt) {
          const assigned = normalizeClassIdList(test.assignedClassIds);
          if (assigned.length > 0) {
            const viewerClsSet = getViewerClassIdSet(store, viewer.username);
            if (!assigned.some(cid => viewerClsSet.has(cid))) {
              return { allowed: false, status: 403, error: 'Đề / bài tập này chỉ giao riêng cho các lớp học được chỉ định.' };
            }
          }
          const spRoomPass = String(test.speaking?.roomPassword || test.examPassword || '').trim();
          const isSpExamRoom =
            test.testMode === 'single_skill' &&
            test.focusSkill === 'speaking' &&
            (test.speaking?.speakingTrack === 'exam_room' || Boolean(spRoomPass));
          if (isSpExamRoom && spRoomPass) {
            const spUnlockKey = `${viewer.username}::${test.id}`;
            const persistedSpUnlockTs = Number(store.unlockedSpeakingRooms?.[spUnlockKey] || 0);
            const unlockedSpPersisted = persistedSpUnlockTs > 0 && Date.now() - persistedSpUnlockTs <= 24 * 60 * 60 * 1000;
            const unlockedMem = Boolean(store._unlockedSpeakingRooms?.has(spUnlockKey)) || unlockedSpPersisted;
            const unlockPayload = att.speakingUnlockToken ? verifyToken(att.speakingUnlockToken, store._authSecret) : null;
            const unlockedTokenOk = Boolean(
              unlockPayload &&
              unlockPayload.kind === 'speaking_unlock' &&
              unlockPayload.username === viewer.username &&
              unlockPayload.testId === test.id
            );
            if (!unlockedMem && !unlockedTokenOk) {
              return {
                allowed: false,
                status: 403,
                code: 'SPEAKING_PASSWORD_REQUIRED',
                error: 'Bài Speaking này yêu cầu nhập đúng mật khẩu Team trước khi vào làm/nộp bài.'
              };
            }
          }
          const nowMs = Date.now();
          const openAtMs = parseScheduleTimestampServer(test.openAt);
          const dueAtMs = parseScheduleTimestampServer(test.dueAt);
          if (openAtMs && nowMs < openAtMs) {
            return { allowed: false, status: 403, error: `Bài làm này chưa mở (Mở lúc ${formatViDateTimeServer(openAtMs)}).` };
          }
          if (test.scheduleMode === 'deadline_lock' && dueAtMs && nowMs > dueAtMs + 30_000) {
            return { allowed: false, status: 403, error: `Bài làm này đã hết hạn nộp lúc ${formatViDateTimeServer(dueAtMs)}.` };
          }
        }
        const isPerAttemptMock = Boolean(test && isPerAttemptPaidTest(test, store.paymentConfig));
        const effectiveMaxAttempts =
          test && test.testMode !== 'single_skill' && !isPerAttemptMock
            ? (Number(test.maxAttempts) > 0 ? Number(test.maxAttempts) : 1)
            : isPerAttemptMock
            ? 0
            : (Number(test?.maxAttempts) || 0);
        if (test && effectiveMaxAttempts > 0 && !existingAtt) {
          const prevCount = (store.attempts || []).filter(
            a => a.testId === test.id && (a.studentId === viewer.username || a.studentUsername === viewer.username)
          ).length;
          if (prevCount >= effectiveMaxAttempts) {
            return { allowed: false, status: 403, error: `Đề thi thật chỉ được làm tối đa ${effectiveMaxAttempts} lượt - bạn đã hoàn thành lượt thi này.` };
          }
        }
      }
      return { allowed: true };
    }

    case 'JOIN_LOBBY': {
      const cleanPin = String(payload?.pin || '').trim();
      const rawRoom = store.rooms?.[cleanPin];
      if (!cleanPin || !rawRoom) {
        return { allowed: false, status: 404, error: 'Không tìm thấy phòng đấu.' };
      }
      const normRoom = normalizeServerRoom(rawRoom, cleanPin);
      if (normRoom.status === 'ENDED') {
        return { allowed: false, status: 403, error: 'Phòng đấu này đã kết thúc.' };
      }
      if (!isTeacher) {
        if (payload?.player?.username && payload.player.username !== viewer.username) {
          return { allowed: false, status: 403, error: 'Không thể vào phòng dưới tên người khác.' };
        }
        const viewerLower = String(viewer.username || '').trim().toLowerCase();
        const alreadyIn = Boolean(
          Object.keys(normRoom.lobbyPlayers || {}).some(k => k.toLowerCase() === viewerLower) ||
          Object.keys(normRoom.liveMatch || {}).some(k => k.toLowerCase() === viewerLower)
        );
        const isVipSelfHost = normRoom.roomMode === 'friend_vip' && normRoom.hostUsername === viewer.username;
        const hasValidInvite = isStudentInvitedToRoom(normRoom, viewer, store, payload?.inviteToken);
        if (normRoom.status === 'PLAYING' && !alreadyIn && !isVipSelfHost && !hasValidInvite) {
          return { allowed: false, status: 403, error: 'Trận đấu đang diễn ra! Không thể tự ý vào phòng lúc này.' };
        }
        const maxPlayers = Math.max(2, Math.min(30, Number(normRoom.maxPlayers) || 30));
        const currentLobbyCount = Object.keys(normRoom.lobbyPlayers || {}).length;
        if (!alreadyIn && !isVipSelfHost && currentLobbyCount >= maxPlayers) {
          return { allowed: false, status: 403, error: `Phòng đấu đã đủ số lượng tối đa ${maxPlayers} người chơi!` };
        }
        if (
          !alreadyIn &&
          !isVipSelfHost &&
          !hasValidInvite &&
          normRoom.pass &&
          String(payload?.roomPass || '').trim() !== String(normRoom.pass).trim()
        ) {
          return { allowed: false, status: 403, error: 'Mật khẩu phòng không chính xác.' };
        }
      }
      return { allowed: true };
    }

    case 'UPDATE_LOBBY_PLAYER': {
      const cleanPin = String(payload?.pin || '').trim();
      const targetUname = payload?.username;
      const room = cleanPin ? store.rooms?.[cleanPin] : null;
      if (!cleanPin || !room) {
        return { allowed: false, status: 404, error: 'Không tìm thấy phòng đấu.' };
      }
      if (!isTeacher) {
        if (targetUname && targetUname !== viewer.username) {
          return { allowed: false, status: 403, error: 'Không thể thao tác dữ liệu game của người chơi khác.' };
        }
        const isVipSelfHost = room.roomMode === 'friend_vip' && room.hostUsername === viewer.username;
        if (!room.lobbyPlayers?.[viewer.username] && !isVipSelfHost) {
          return { allowed: false, status: 403, error: 'Bạn chưa tham gia sảnh chờ của phòng này.' };
        }
      }
      return { allowed: true };
    }

    case 'LEAVE_LOBBY':
    case 'UPDATE_LIVE_SCORE':
    case 'UPDATE_SCORE': {
      const targetUname = payload?.username;
      if (!isTeacher && targetUname && targetUname !== viewer.username) {
        return { allowed: false, status: 403, error: 'Không thể thao tác dữ liệu game của người chơi khác.' };
      }
      if (!isTeacher && (type === 'UPDATE_LIVE_SCORE' || type === 'UPDATE_SCORE')) {
        const cleanPin = String(payload?.pin || '').trim();
        const room = cleanPin ? store.rooms?.[cleanPin] : null;
        if (!room) {
          return { allowed: false, status: 404, error: 'Không tìm thấy phòng đấu.' };
        }
        if (room.status === 'LOBBY') {
          return { allowed: false, status: 403, error: 'Trận đấu chưa bắt đầu — không thể ghi nhận điểm.' };
        }
      }
      return { allowed: true };
    }

    case 'SEND_LOBBY_CHAT': {
      const cleanPin = String(payload?.pin || '').trim();
      const room = cleanPin ? store.rooms?.[cleanPin] : null;
      if (!cleanPin || !room) {
        return { allowed: false, status: 404, error: 'Không tìm thấy phòng đấu.' };
      }
      const msgUname = payload?.message?.username;
      if (!isTeacher && msgUname && msgUname !== viewer.username) {
        return { allowed: false, status: 403, error: 'Không thể gửi tin nhắn dưới danh nghĩa người khác.' };
      }
      if (!isTeacher) {
        const isVipSelfHost = room.roomMode === 'friend_vip' && room.hostUsername === viewer.username;
        const inRoom = Boolean(room.lobbyPlayers?.[viewer.username] || room.liveMatch?.[viewer.username] || isVipSelfHost);
        if (!inRoom) {
          return { allowed: false, status: 403, error: 'Bạn cần vào phòng đấu trước khi gửi tin nhắn.' };
        }
      }
      return { allowed: true };
    }

    case 'SUBMIT_ADMIN_FEEDBACK': {
      const content = String(payload?.content || '').trim();
      if (!content) {
        return { allowed: false, status: 400, error: 'Vui lòng nhập nội dung góp ý hoặc đề xuất tính năng.' };
      }
      return { allowed: true };
    }

    case 'REPLY_ADMIN_FEEDBACK': {
      const fbId = String(payload?.feedbackId || '').trim();
      const text = String(payload?.text || payload?.message || '').trim();
      if (!text) {
        return { allowed: false, status: 400, error: 'Vui lòng nhập nội dung tin nhắn.' };
      }
      const targetFb = (store.adminFeedbacks || []).find(f => f?.id === fbId);
      if (!fbId || !targetFb) {
        return { allowed: false, status: 404, error: 'Không tìm thấy luồng góp ý này.' };
      }
      const canReply =
        isSuperAdmin ||
        targetFb.authorUsername === viewer.username ||
        (isTeacher && !targetFb.isPrivate);
      if (!canReply) {
        return { allowed: false, status: 403, error: 'Bạn không có quyền nhắn tin trong luồng góp ý này.' };
      }
      return { allowed: true };
    }

    case 'MARK_FEEDBACK_READ': {
      const fbId = String(payload?.feedbackId || '').trim();
      const targetFb = (store.adminFeedbacks || []).find(f => f?.id === fbId);
      if (!fbId || !targetFb) {
        return { allowed: false, status: 404, error: 'Không tìm thấy luồng góp ý này.' };
      }
      const canRead =
        isSuperAdmin ||
        targetFb.authorUsername === viewer.username ||
        (isTeacher && !targetFb.isPrivate);
      if (!canRead) {
        return { allowed: false, status: 403, error: 'Không có quyền truy cập góp ý này.' };
      }
      return { allowed: true };
    }

    case 'UPDATE_ADMIN_FEEDBACK': {
      if (!isSuperAdmin && !isTeacher) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống hoặc Giáo viên mới có quyền cập nhật trạng thái góp ý.' };
      }
      const fbId = String(payload?.feedbackId || '').trim();
      const targetFb = (store.adminFeedbacks || []).find(f => f?.id === fbId);
      if (!fbId || !targetFb) {
        return { allowed: false, status: 404, error: 'Không tìm thấy góp ý này.' };
      }
      if (!isSuperAdmin && targetFb.isPrivate) {
        return { allowed: false, status: 403, error: 'Góp ý riêng tư chỉ Quản trị hệ thống được phép xử lý.' };
      }
      return { allowed: true };
    }

    case 'DELETE_ADMIN_FEEDBACK': {
      const fbId = String(payload?.feedbackId || '').trim();
      const targetFb = (store.adminFeedbacks || []).find(f => f?.id === fbId);
      if (!fbId || !targetFb) {
        return { allowed: false, status: 404, error: 'Không tìm thấy góp ý này.' };
      }
      if (!isSuperAdmin && targetFb.authorUsername !== viewer.username) {
        return { allowed: false, status: 403, error: 'Bạn chỉ có quyền xóa góp ý do chính mình gửi.' };
      }
      return { allowed: true };
    }

    case 'UPSERT_CUSTOM_TITLE':
    case 'DELETE_CUSTOM_TITLE':
    case 'GRANT_USER_TITLES': {
      if (!isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới có quyền tạo hoặc trao tặng danh hiệu!' };
      }
      return { allowed: true };
    }

    case 'ADMIN_GRANT_GACHA_WISHES': {
      if (!isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống (Admin) mới có quyền trao lượt quay Gacha!' };
      }
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (!targetKey || !targetUser) {
        return { allowed: false, status: 404, error: 'Không tìm thấy tài khoản người nhận.' };
      }
      const amount = Math.round(Number(payload?.amount) || 0);
      if (!Number.isFinite(amount) || amount < 1 || amount > 10000) {
        return { allowed: false, status: 400, error: 'Số lượt quay trao tặng phải từ 1 đến 10.000 lượt.' };
      }
      return { allowed: true };
    }

    case 'ADMIN_SET_GACHA_BANNER_CONFIG': {
      if (!isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống (Admin) mới có quyền chọn nhân vật Banner Giới Hạn!' };
      }
      return { allowed: true };
    }

    case 'RESTORE_DELETED_TEST':
    case 'PURGE_DELETED_TEST':
    case 'UPSERT_VOUCHER':
    case 'TOGGLE_VOUCHER':
    case 'DELETE_VOUCHER': {
      if (!isTeacher && !isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị viên / Giáo viên mới có quyền thực hiện thao tác này.' };
      }
      return { allowed: true };
    }

    case 'REDEEM_VOUCHER': {
      if (!viewer?.username) {
        return { allowed: false, status: 401, error: 'Vui lòng đăng nhập để sử dụng mã ưu đãi.' };
      }
      if (!checkRateLimit(store._rateLimits, `redeem_vch:${viewer.username.toLowerCase()}`, 12, 5 * 60 * 1000)) {
        return { allowed: false, status: 429, error: 'Bạn nhập mã quá nhanh, vui lòng thử lại sau ít phút.' };
      }
      const code = normalizeVoucherCode(payload?.code);
      if (!code) {
        return { allowed: false, status: 400, error: 'Vui lòng nhập mã ưu đãi hợp lệ.' };
      }
      const found = (store.vouchers || []).find(v => v && v.code === code);
      const check = validateVoucherForUser(found, viewer.username, Date.now());
      if (!check.ok) {
        return { allowed: false, status: 400, error: check.error };
      }
      return { allowed: true };
    }

    case 'UPSERT_SRS_CARD':
    case 'REVIEW_SRS_CARD':
    case 'DELETE_SRS_CARD': {
      if (!viewer?.username) {
        return { allowed: false, status: 401, error: 'Vui lòng đăng nhập để lưu thẻ ghi nhớ từ vựng.' };
      }
      return { allowed: true };
    }

    case 'KNIGHT_PVP_FIND_MATCH':
    case 'KNIGHT_PVP_CANCEL_QUEUE':
    case 'KNIGHT_PVP_CREATE_ROOM':
    case 'KNIGHT_PVP_JOIN_ROOM':
    case 'KNIGHT_PVP_LEAVE_ROOM':
    case 'KNIGHT_PVP_ACCEPT_READY':
    case 'KNIGHT_PVP_DECLINE_READY':
    case 'KNIGHT_PVP_BAN_TOPIC':
    case 'KNIGHT_PVP_TICK_TOPIC_DRAFT':
    case 'KNIGHT_PVP_SYNC_COMBAT':
    case 'KNIGHT_PVP_FINISH_NPC_MATCH': {
      if (viewer.isGuest) {
        return { allowed: false, status: 403, error: 'Tài khoản khách không thể tham gia Hiệp Sĩ Diệt Rồng.' };
      }
      const viewerRecord = store.users?.[viewer.username] || viewer;
      if (!isTeacher && !hasGamePracticeAccess(viewerRecord)) {
        return {
          allowed: false,
          status: 403,
          error: `Vui lòng đăng ký Thẻ Tháng (${formatVndCurrency(store.paymentConfig?.aieoVipPrice ?? AIEO_VIP_PRICE_VND)}/tháng) để chơi Hiệp Sĩ Diệt Rồng!`
        };
      }
      if (type === 'KNIGHT_PVP_FIND_MATCH' || type === 'KNIGHT_PVP_CREATE_ROOM' || type === 'KNIGHT_PVP_JOIN_ROOM') {
        const curPvp = normalizeKnightPvpProfile(viewerRecord?.knightPvpProfile || {});
        if (curPvp.reputation < KNIGHT_PVP_MIN_REPUTATION_TO_PLAY) {
          return {
            allowed: false,
            status: 403,
            error: `Uy tín hiện tại ${curPvp.reputation}/10 (dưới ${KNIGHT_PVP_MIN_REPUTATION_TO_PLAY}) — hãy hoàn thành trận Chinh Chiến để hồi uy tín (+1 uy tín/trận, tối đa 5/ngày)!`
          };
        }
      }
      if (!checkRateLimit(store._rateLimits, `knight_pvp:${viewer.username.toLowerCase()}`, 180, 60 * 1000)) {
        return { allowed: false, status: 429, error: 'Thao tác Đấu Trường 1v1 quá nhanh. Vui lòng thử lại sau vài giây.' };
      }
      return { allowed: true };
    }

    case 'KNIGHT_EXCHANGE_GOLD_FOR_WISHES': {
      if (!viewer?.username || viewer.isGuest) {
        return { allowed: false, status: 403, error: 'Tài khoản khách không thể đổi Vàng lấy Lượt Cầu Nguyện.' };
      }
      const viewerRecord = store.users?.[findUserKeyInStore(store, viewer.username) || viewer.username] || viewer;
      if (!isTeacher && !hasGamePracticeAccess(viewerRecord)) {
        return {
          allowed: false,
          status: 403,
          error: `Vui lòng đăng ký Thẻ Tháng (${formatVndCurrency(store.paymentConfig?.aieoVipPrice ?? AIEO_VIP_PRICE_VND)}/tháng) để sử dụng Gacha Hiệp Sĩ Diệt Rồng!`
        };
      }
      if (!checkRateLimit(store._rateLimits, `knight_gold_wish:${viewer.username.toLowerCase()}`, 30, 60 * 1000)) {
        return { allowed: false, status: 429, error: 'Bạn đổi lượt quay quá nhanh. Vui lòng đợi vài giây.' };
      }
      const count = Math.floor(Number(payload?.count) || 0);
      if (!Number.isFinite(count) || count < 1 || count > 50) {
        return { allowed: false, status: 400, error: 'Số lượt đổi không hợp lệ (1–50 lượt/lần).' };
      }
      const unlockAll = Boolean(isSuperAdmin || isAdminUnlockAllHeroesUser(viewerRecord?.username || viewer.username, viewerRecord));
      const curRpg = normalizeKnightRpgProfile(viewerRecord?.knightRpgProfile || {}, Date.now(), { unlockAllHeroes: unlockAll });
      const costGold = count * KNIGHT_GACHA_GOLD_SINGLE;
      if ((Number(curRpg.gold) || 0) < costGold) {
        return {
          allowed: false,
          status: 400,
          error: `Chưa đủ Vàng! Cần ${costGold.toLocaleString('vi-VN')} Vàng để đổi ${count} Lượt Cầu Nguyện.`
        };
      }
      return { allowed: true };
    }

    case 'SUBMIT_PRACTICE_GAME_SCORE': {
      if (!checkRateLimit(store._rateLimits, `game_score:${viewer.username.toLowerCase()}`, 45, 60 * 1000)) {
        return { allowed: false, status: 429, error: 'Gửi kết quả game quá nhanh. Vui lòng đợi vài giây.' };
      }
      const targetUname = payload?.username;
      if (!isTeacher && targetUname && targetUname !== viewer.username) {
        return { allowed: false, status: 403, error: 'Không thể gửi điểm luyện tập dưới tên người khác.' };
      }
      const viewerRecord = store.users?.[viewer.username] || viewer;
      if (!isTeacher && !hasGamePracticeAccess(viewerRecord)) {
        return {
          allowed: false,
          status: 403,
          error: `Vui lòng đăng ký Thẻ Tháng (${formatVndCurrency(store.paymentConfig?.aieoVipPrice ?? AIEO_VIP_PRICE_VND)}/tháng) để chơi Hiệp Sĩ Diệt Rồng & Luyện Tập Game!`
        };
      }
      return { allowed: true };
    }

    case 'REPORT_DONATE_PAYMENT': {
      if (!checkRateLimit(store._rateLimits, `donate_req:${viewer.username.toLowerCase()}`, 12, 5 * 60 * 1000)) {
        return { allowed: false, status: 429, error: 'Bạn gửi thông báo ủng hộ quá nhanh. Vui lòng đợi ít phút.' };
      }
      const amount = parseStrictVndInt(payload?.amount);
      if (!Number.isFinite(amount) || amount < MIN_DONATE_AMOUNT_VND) {
        return {
          allowed: false,
          status: 400,
          error: `Số tiền ủng hộ tùy tâm tối thiểu là ${formatVndCurrency(MIN_DONATE_AMOUNT_VND)} (số nguyên dương).`
        };
      }
      if (amount > 50_000_000) {
        return { allowed: false, status: 400, error: 'Số tiền vượt quá giới hạn cho phép.' };
      }
      return { allowed: true };
    }

    case 'CONFIRM_PAYMENT_TRANSACTION':
    case 'DELETE_PAYMENT_TRANSACTION': {
      if (!isSuperAdmin) {
        return { allowed: false, status: 403, error: 'Chỉ Quản trị hệ thống mới có quyền xác nhận hoặc xóa giao dịch.' };
      }
      return { allowed: true };
    }

    case 'MARK_NOTIFICATIONS_READ':
    case 'DISMISS_NOTIFICATIONS': {
      return { allowed: true };
    }

    default:
      return { allowed: false, status: 400, error: 'Yêu cầu đồng bộ không hợp lệ.' };
  }
}

function upsertSingleUserInStore(store, rawUname, rawUser, viewer) {
  const uname = findUserKeyInStore(store, rawUname) || normalizeUsernameKey(rawUname);
  if (!uname || !rawUser) return false;
  const prevUser = store.users?.[uname];
  const isTeacher = viewer?.role === 'teacher';
  const isSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
  const currentRole = String(prevUser?.role || 'student').toLowerCase();
  const requestedRole = String(rawUser.role || currentRole).toLowerCase();
  const isSelfTeacherUpdate = uname === viewer?.username && currentRole === 'teacher' && requestedRole === 'teacher';
  if ((prevUser?.isSuperAdmin || uname === SUPER_ADMIN_USERNAME) && !isSuperAdmin) {
    return false;
  }
  if (!isSuperAdmin && (requestedRole === 'teacher' || currentRole === 'teacher') && !isSelfTeacherUpdate) {
    return false;
  }

  const sanitizeMediaUrl = (val, prevVal = '', opts = false) => {
    const allowRelativeBrand = typeof opts === 'boolean' ? opts : Boolean(opts?.allowRelativeBrand);
    const allowAnimated = typeof opts === 'object' && opts !== null ? Boolean(opts.allowAnimated) : false;
    if (val === undefined) return prevVal || '';
    const str = String(val || '').trim();
    if (!str) return '';
    if (allowRelativeBrand && str.startsWith('/brand-avatar.jpg')) return str;
    if (isSyncMediaUrl(str)) {
      if (isAnimatedDataUrl(str) && !allowAnimated) {
        return prevVal || '';
      }
      return str;
    }
    const isHttps = /^https:\/\//i.test(str);
    const isSafeDataImage = /^data:image\/(jpeg|jpg|png|webp|gif|apng);base64,/i.test(str);
    if (!isHttps && !isSafeDataImage) {
      return prevVal || '';
    }
    if (isHttps) {
      if (str.length > 2048 || /\.svgz?(?:[?#]|$)/i.test(str) || /svg\+xml/i.test(str)) {
        return prevVal || '';
      }
    }
    const animated = isAnimatedDataUrl(str);
    if (animated && !allowAnimated) {
      return prevVal || '';
    }
    const maxLen = animated && allowAnimated ? VIP_ANIMATED_AVATAR_MAX_DATA_URL_LENGTH : STATIC_IMAGE_MAX_DATA_URL_LENGTH;
    if (str.length <= maxLen) {
      return isSafeDataImage ? externalizeDataUrl(store, str).url : str;
    }
    return prevVal || '';
  };

  const clampTargetSkillBand = (val, fallback) => {
    if (val === undefined) return fallback ?? null;
    if (val === null || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback ?? null;
    return Math.min(9.0, Math.max(4.0, Math.round(n * 2) / 2));
  };

  const resolveNextPreviousStaticAvatar = (nextAvatarUrl, prevUserObj) => {
    const cleanNext = String(nextAvatarUrl || '').trim();
    const prevAvatar = String(prevUserObj?.avatarUrl || '').trim();
    const prevSavedStatic = String(prevUserObj?.previousStaticAvatarUrl || '').trim();
    if (!cleanNext) return '';
    if (!isAnimatedDataUrl(cleanNext)) return cleanNext;
    if (prevAvatar && !isAnimatedDataUrl(prevAvatar)) return prevAvatar;
    if (prevSavedStatic && !isAnimatedDataUrl(prevSavedStatic)) return prevSavedStatic;
    return '';
  };

  if (!isTeacher && prevUser) {
    // Student may only update non-privilege profile fields on own account
    const mergedAckSelf = mergeAcknowledgedTitleIds(prevUser.acknowledgedTitleIds, rawUser.acknowledgedTitleIds);
    const hasCoverPerm = hasCustomCoverPermission(prevUser);
    const hasAnimAvatarPerm = hasAnimatedAvatarPermission(prevUser);
    const prevEffectiveAvatar = resolveEffectiveUserAvatarUrl(prevUser);
    const nextAvatarSelf = sanitizeMediaUrl(rawUser.avatarUrl, prevEffectiveAvatar, {
      allowRelativeBrand: true,
      allowAnimated: hasAnimAvatarPerm
    });
    const cleanSelf = {
      ...prevUser,
      name: typeof rawUser.name === 'string' && rawUser.name.trim() ? rawUser.name.trim() : prevUser.name,
      avatarUrl: nextAvatarSelf,
      previousStaticAvatarUrl: resolveNextPreviousStaticAvatar(nextAvatarSelf, prevUser),
      targetBand: rawUser.targetBand ?? prevUser.targetBand,
      targetListening: clampTargetSkillBand(rawUser.targetListening, prevUser.targetListening),
      targetReading: clampTargetSkillBand(rawUser.targetReading, prevUser.targetReading),
      targetWriting: clampTargetSkillBand(rawUser.targetWriting, prevUser.targetWriting),
      targetSpeaking: clampTargetSkillBand(rawUser.targetSpeaking, prevUser.targetSpeaking),
      studyGoal: rawUser.studyGoal ?? prevUser.studyGoal,
      profileBannerId: typeof rawUser.profileBannerId === 'string' && rawUser.profileBannerId ? rawUser.profileBannerId.slice(0, 40) : (prevUser.profileBannerId || 'ocean'),
      profileCoverUrl: hasCoverPerm ? sanitizeMediaUrl(rawUser.profileCoverUrl, prevUser.profileCoverUrl, { allowRelativeBrand: false, allowAnimated: hasCoverPerm }) : '',
      avatarFrameId: (() => {
        const candidate = typeof rawUser.avatarFrameId === 'string' && rawUser.avatarFrameId ? rawUser.avatarFrameId.slice(0, 40) : (prevUser.avatarFrameId || 'none');
        return hasUnlockedAvatarFrame(prevUser, candidate) ? candidate : (hasUnlockedAvatarFrame(prevUser, prevUser.avatarFrameId) ? prevUser.avatarFrameId : 'none');
      })(),
      equippedTitleId: typeof rawUser.equippedTitleId === 'string' && rawUser.equippedTitleId ? rawUser.equippedTitleId.slice(0, 64) : (prevUser.equippedTitleId || 'newbie'),
      showTitleBadge: rawUser.showTitleBadge !== undefined ? Boolean(rawUser.showTitleBadge) : (prevUser.showTitleBadge !== false),
      showExamTierBadge: rawUser.showExamTierBadge !== undefined ? Boolean(rawUser.showExamTierBadge) : (prevUser.showExamTierBadge !== false),
      loginDays: mergeLoginDays(prevUser.loginDays, rawUser.loginDays),
      grantedTitleIds: Array.isArray(prevUser.grantedTitleIds) ? prevUser.grantedTitleIds : [],
      purchasedTitleIds: Array.isArray(prevUser.purchasedTitleIds) ? prevUser.purchasedTitleIds : [],
      purchasedTestIds: Array.isArray(prevUser.purchasedTestIds) ? prevUser.purchasedTestIds : [],
      purchasedTitleExpiries:
        prevUser.purchasedTitleExpiries && typeof prevUser.purchasedTitleExpiries === 'object'
          ? prevUser.purchasedTitleExpiries
          : {},
      customCoverUnlocked: Boolean(prevUser.customCoverUnlocked),
      customCoverUnlockedAt: Number(prevUser.customCoverUnlockedAt) || 0,
      customCoverExpiresAt: Number(prevUser.customCoverExpiresAt) || 0,
      customCoverUnlockedBy: typeof prevUser.customCoverUnlockedBy === 'string' ? prevUser.customCoverUnlockedBy : '',
      coverUnlockRequestedAt: Number(prevUser.coverUnlockRequestedAt) || 0,
      paidTitleRequested: prevUser.paidTitleRequested || null,
      skillPracticeExpiresAt: Number(prevUser.skillPracticeExpiresAt) || 0,
      aieoVipExpiresAt: Number(prevUser.aieoVipExpiresAt) || 0,
      roomCreateCredits: getFriendRoomTicketCredits(prevUser),
      gachaWishCredits: getGachaWishPurchasedCredits(prevUser),
      realExamCredits: getRealExamCredits(prevUser),
      subscriptionRequested: prevUser.subscriptionRequested || null,
      knightRpgProfile:
        rawUser.knightRpgProfile && typeof rawUser.knightRpgProfile === 'object'
          ? sanitizeClientKnightRpgUpdate(prevUser.knightRpgProfile, rawUser.knightRpgProfile, prevUser, {
              isSuperAdmin: false,
              isTeacher: false,
              allowMatchLoot: false,
              allowGoldGain: false
            })
          : (prevUser.knightRpgProfile || null),
      email: prevUser.email || '',
      emailVerified: Boolean(prevUser.email && prevUser.emailVerified),
      emailVerifiedAt: prevUser.emailVerifiedAt || null
    };
    if (Number(prevUser.aieoVipExpiresAt) > Date.now()) {
      cleanSelf.vipRedNameEnabled =
        rawUser.vipRedNameEnabled !== undefined
          ? Boolean(rawUser.vipRedNameEnabled)
          : (prevUser.vipRedNameEnabled !== undefined ? Boolean(prevUser.vipRedNameEnabled) : true);
      cleanSelf.vipNameColor = normalizeVipNameColor(
        rawUser.vipNameColor !== undefined ? rawUser.vipNameColor : (prevUser.vipNameColor || 'crimson')
      );
      cleanSelf.vipTagEnabled =
        rawUser.vipTagEnabled !== undefined
          ? Boolean(rawUser.vipTagEnabled)
          : (prevUser.vipTagEnabled !== undefined ? Boolean(prevUser.vipTagEnabled) : true);
      cleanSelf.vipNeonCoverEnabled =
        rawUser.vipNeonCoverEnabled !== undefined
          ? Boolean(rawUser.vipNeonCoverEnabled)
          : (prevUser.vipNeonCoverEnabled !== undefined ? Boolean(prevUser.vipNeonCoverEnabled) : true);
      cleanSelf.vipNeonCoverColor = normalizeVipNeonCoverColor(
        rawUser.vipNeonCoverColor !== undefined ? rawUser.vipNeonCoverColor : (prevUser.vipNeonCoverColor || 'aurora_rgb')
      );
      if (
        rawUser.vipRedNameEnabled !== undefined ||
        rawUser.vipTagEnabled !== undefined ||
        rawUser.vipNameColor !== undefined ||
        rawUser.vipNeonCoverEnabled !== undefined ||
        rawUser.vipNeonCoverColor !== undefined
      ) {
        cleanSelf.vipEffectsCustomizedAt = Number(rawUser.vipEffectsCustomizedAt) || Date.now();
      } else if (prevUser.vipEffectsCustomizedAt) {
        cleanSelf.vipEffectsCustomizedAt = Number(prevUser.vipEffectsCustomizedAt) || 0;
      }
    } else {
      delete cleanSelf.vipRedNameEnabled;
      delete cleanSelf.vipNameColor;
      delete cleanSelf.vipTagEnabled;
      delete cleanSelf.vipNeonCoverEnabled;
      delete cleanSelf.vipNeonCoverColor;
      delete cleanSelf.vipEffectsCustomizedAt;
    }
    if (mergedAckSelf !== undefined) cleanSelf.acknowledgedTitleIds = mergedAckSelf;
    store.users[uname] = cleanSelf;
  } else {
    const incoming = { ...rawUser, username: uname };
    incoming.targetListening = clampTargetSkillBand(rawUser.targetListening, prevUser?.targetListening);
    incoming.targetReading = clampTargetSkillBand(rawUser.targetReading, prevUser?.targetReading);
    incoming.targetWriting = clampTargetSkillBand(rawUser.targetWriting, prevUser?.targetWriting);
    incoming.targetSpeaking = clampTargetSkillBand(rawUser.targetSpeaking, prevUser?.targetSpeaking);
    incoming.loginDays = mergeLoginDays(prevUser?.loginDays, incoming.loginDays);
    if (!isSuperAdmin) {
      incoming.grantedTitleIds = Array.isArray(prevUser?.grantedTitleIds) ? prevUser.grantedTitleIds : [];
      incoming.purchasedTitleIds = Array.isArray(prevUser?.purchasedTitleIds) ? prevUser.purchasedTitleIds : [];
      incoming.purchasedTestIds = Array.isArray(prevUser?.purchasedTestIds) ? prevUser.purchasedTestIds : [];
      incoming.purchasedTitleExpiries =
        prevUser?.purchasedTitleExpiries && typeof prevUser.purchasedTitleExpiries === 'object'
          ? prevUser.purchasedTitleExpiries
          : {};
      incoming.customCoverUnlocked = Boolean(prevUser?.customCoverUnlocked);
      incoming.customCoverExpiresAt = Number(prevUser?.customCoverExpiresAt) || 0;
      incoming.skillPracticeExpiresAt = Number(prevUser?.skillPracticeExpiresAt) || 0;
      incoming.aieoVipExpiresAt = Number(prevUser?.aieoVipExpiresAt) || 0;
      incoming.roomCreateCredits = getFriendRoomTicketCredits(prevUser);
      incoming.gachaWishCredits = getGachaWishPurchasedCredits(prevUser);
      incoming.realExamCredits = getRealExamCredits(prevUser);
      incoming.totalPurchasedExams = getPurchasedExamCount(prevUser);
      incoming.totalPaidVnd = Math.max(0, Math.round(Number(prevUser?.totalPaidVnd) || 0));
      incoming.donatedTotalVnd = Math.max(0, Math.round(Number(prevUser?.donatedTotalVnd) || 0));
      incoming.paidCount = Math.max(0, Math.floor(Number(prevUser?.paidCount) || 0));
      incoming.lastPaidAt = Number(prevUser?.lastPaidAt) || 0;
      incoming.starterFirstGameGiftClaimed = Boolean(prevUser?.starterFirstGameGiftClaimed);
      incoming.isGuest = Boolean(prevUser?.isGuest);
      incoming.knightRpgProfile =
        rawUser.knightRpgProfile && typeof rawUser.knightRpgProfile === 'object'
          ? sanitizeClientKnightRpgUpdate(prevUser?.knightRpgProfile, rawUser.knightRpgProfile, prevUser, {
              isSuperAdmin: false,
              isTeacher: isSelfTeacherUpdate,
              allowMatchLoot: false,
              allowGoldGain: isSelfTeacherUpdate
            })
          : (prevUser?.knightRpgProfile || null);
    } else {
      if (incoming.grantedTitleIds !== undefined) {
        incoming.grantedTitleIds = Array.isArray(incoming.grantedTitleIds)
          ? Array.from(new Set(incoming.grantedTitleIds.map(id => String(id || '').trim()).filter(Boolean)))
          : [];
      } else {
        incoming.grantedTitleIds = Array.isArray(prevUser?.grantedTitleIds) ? prevUser.grantedTitleIds : [];
      }
      if (incoming.purchasedTitleIds !== undefined) {
        incoming.purchasedTitleIds = Array.isArray(incoming.purchasedTitleIds)
          ? Array.from(new Set(incoming.purchasedTitleIds.map(id => String(id || '').trim()).filter(Boolean)))
          : [];
      } else {
        incoming.purchasedTitleIds = Array.isArray(prevUser?.purchasedTitleIds) ? prevUser.purchasedTitleIds : [];
      }
      incoming.purchasedTitleExpiries =
        incoming.purchasedTitleExpiries && typeof incoming.purchasedTitleExpiries === 'object'
          ? incoming.purchasedTitleExpiries
          : (prevUser?.purchasedTitleExpiries && typeof prevUser.purchasedTitleExpiries === 'object' ? prevUser.purchasedTitleExpiries : {});
      incoming.customCoverUnlocked =
        incoming.customCoverUnlocked !== undefined
          ? Boolean(incoming.customCoverUnlocked)
          : Boolean(prevUser?.customCoverUnlocked);
      incoming.customCoverExpiresAt =
        incoming.customCoverExpiresAt !== undefined
          ? Math.max(0, Number(incoming.customCoverExpiresAt) || 0)
          : (Number(prevUser?.customCoverExpiresAt) || 0);
      incoming.skillPracticeExpiresAt =
        incoming.skillPracticeExpiresAt !== undefined
          ? Math.max(0, Number(incoming.skillPracticeExpiresAt) || 0)
          : (Number(prevUser?.skillPracticeExpiresAt) || 0);
      incoming.aieoVipExpiresAt =
        incoming.aieoVipExpiresAt !== undefined
          ? Math.max(0, Number(incoming.aieoVipExpiresAt) || 0)
          : (Number(prevUser?.aieoVipExpiresAt) || 0);
      incoming.roomCreateCredits =
        incoming.roomCreateCredits !== undefined
          ? Math.max(0, Math.floor(Number(incoming.roomCreateCredits) || 0))
          : getFriendRoomTicketCredits(prevUser);
      incoming.gachaWishCredits =
        incoming.gachaWishCredits !== undefined
          ? Math.max(0, Math.floor(Number(incoming.gachaWishCredits) || 0))
          : getGachaWishPurchasedCredits(prevUser);
      incoming.realExamCredits =
        incoming.realExamCredits !== undefined
          ? Math.max(0, Math.floor(Number(incoming.realExamCredits) || 0))
          : getRealExamCredits(prevUser);
    }
    incoming.subscriptionRequested = prevUser?.subscriptionRequested || null;
    const isTargetVipOrSa =
      Number(incoming.aieoVipExpiresAt) > Date.now() ||
      Boolean(prevUser?.isSuperAdmin || uname === SUPER_ADMIN_USERNAME);
    if (isTargetVipOrSa) {
      if (incoming.vipRedNameEnabled !== undefined) {
        incoming.vipRedNameEnabled = Boolean(incoming.vipRedNameEnabled);
      } else if (prevUser?.vipRedNameEnabled !== undefined) {
        incoming.vipRedNameEnabled = Boolean(prevUser.vipRedNameEnabled);
      } else {
        incoming.vipRedNameEnabled = true;
      }
      incoming.vipNameColor = normalizeVipNameColor(
        rawUser.vipNameColor !== undefined ? rawUser.vipNameColor : (prevUser?.vipNameColor || 'crimson')
      );
      if (incoming.vipTagEnabled !== undefined) {
        incoming.vipTagEnabled = Boolean(incoming.vipTagEnabled);
      } else if (prevUser?.vipTagEnabled !== undefined) {
        incoming.vipTagEnabled = Boolean(prevUser.vipTagEnabled);
      } else {
        incoming.vipTagEnabled = true;
      }
      if (incoming.vipNeonCoverEnabled !== undefined) {
        incoming.vipNeonCoverEnabled = Boolean(incoming.vipNeonCoverEnabled);
      } else if (prevUser?.vipNeonCoverEnabled !== undefined) {
        incoming.vipNeonCoverEnabled = Boolean(prevUser.vipNeonCoverEnabled);
      } else {
        incoming.vipNeonCoverEnabled = true;
      }
      incoming.vipNeonCoverColor = normalizeVipNeonCoverColor(
        rawUser.vipNeonCoverColor !== undefined ? rawUser.vipNeonCoverColor : (prevUser?.vipNeonCoverColor || 'aurora_rgb')
      );
      if (
        rawUser.vipRedNameEnabled !== undefined ||
        rawUser.vipTagEnabled !== undefined ||
        rawUser.vipNameColor !== undefined ||
        rawUser.vipNeonCoverEnabled !== undefined ||
        rawUser.vipNeonCoverColor !== undefined
      ) {
        incoming.vipEffectsCustomizedAt = Number(rawUser.vipEffectsCustomizedAt) || Date.now();
      } else if (prevUser?.vipEffectsCustomizedAt) {
        incoming.vipEffectsCustomizedAt = Number(prevUser.vipEffectsCustomizedAt) || 0;
      }
    } else {
      delete incoming.vipRedNameEnabled;
      delete incoming.vipNameColor;
      delete incoming.vipTagEnabled;
      delete incoming.vipNeonCoverEnabled;
      delete incoming.vipNeonCoverColor;
      delete incoming.vipEffectsCustomizedAt;
    }
    incoming.customCoverUnlockedAt = incoming.customCoverUnlocked
      ? (Number(prevUser?.customCoverUnlockedAt) || Date.now())
      : 0;
    incoming.customCoverUnlockedBy = incoming.customCoverUnlocked
      ? (typeof prevUser?.customCoverUnlockedBy === 'string' && prevUser.customCoverUnlockedBy
          ? prevUser.customCoverUnlockedBy
          : (viewer?.username || ''))
      : '';
    incoming.coverUnlockRequestedAt = incoming.customCoverUnlocked ? 0 : (Number(prevUser?.coverUnlockRequestedAt) || 0);
    incoming.paidTitleRequested = prevUser?.paidTitleRequested || null;
    incoming.email = prevUser?.email || '';
    incoming.emailVerified = Boolean(prevUser?.email && prevUser?.emailVerified);
    incoming.emailVerifiedAt = prevUser?.emailVerifiedAt || null;
    const mergedAckTeacher = prevUser
      ? mergeAcknowledgedTitleIds(prevUser.acknowledgedTitleIds, incoming.acknowledgedTitleIds)
      : mergeAcknowledgedTitleIds(['newbie'], incoming.acknowledgedTitleIds);
    if (mergedAckTeacher !== undefined) incoming.acknowledgedTitleIds = mergedAckTeacher;
    else delete incoming.acknowledgedTitleIds;
    const targetUserPreview = { ...prevUser, ...incoming, username: uname };
    const targetAllowAnimAvatar = hasAnimatedAvatarPermission(targetUserPreview);
    const targetAllowCover = hasCustomCoverPermission(targetUserPreview);
    incoming.avatarUrl = sanitizeMediaUrl(incoming.avatarUrl, resolveEffectiveUserAvatarUrl(prevUser), {
      allowRelativeBrand: true,
      allowAnimated: targetAllowAnimAvatar
    });
    incoming.previousStaticAvatarUrl = resolveNextPreviousStaticAvatar(incoming.avatarUrl, prevUser);
    incoming.profileBannerId = typeof incoming.profileBannerId === 'string' && incoming.profileBannerId
      ? incoming.profileBannerId.slice(0, 40)
      : (prevUser?.profileBannerId || 'ocean');
    incoming.profileCoverUrl = targetAllowCover
      ? sanitizeMediaUrl(incoming.profileCoverUrl, prevUser?.profileCoverUrl || '', {
          allowRelativeBrand: false,
          allowAnimated: true
        })
      : '';
    incoming.avatarFrameId = (() => {
      const candidate = typeof incoming.avatarFrameId === 'string' && incoming.avatarFrameId
        ? incoming.avatarFrameId.slice(0, 40)
        : (prevUser?.avatarFrameId || 'none');
      return hasUnlockedAvatarFrame(targetUserPreview, candidate) ? candidate : 'none';
    })();
    const defaultRoleTitle =
      incoming.role === 'teacher' || prevUser?.role === 'teacher' || uname === SUPER_ADMIN_USERNAME
        ? 'staff_ielts_10'
        : 'newbie';
    incoming.equippedTitleId = typeof incoming.equippedTitleId === 'string' && incoming.equippedTitleId
      ? incoming.equippedTitleId.slice(0, 64)
      : (prevUser?.equippedTitleId || defaultRoleTitle);
    incoming.showTitleBadge = incoming.showTitleBadge !== undefined
      ? Boolean(incoming.showTitleBadge)
      : (prevUser?.showTitleBadge !== false);
    incoming.showExamTierBadge = incoming.showExamTierBadge !== undefined
      ? Boolean(incoming.showExamTierBadge)
      : (prevUser?.showExamTierBadge !== false);
    if (incoming.pass && String(incoming.pass).trim()) {
      incoming.passwordHash = hashPassword(String(incoming.pass).trim());
    } else if (prevUser?.passwordHash) {
      incoming.passwordHash = prevUser.passwordHash;
    }
    delete incoming.pass;
    incoming.tokenVersion = prevUser?.tokenVersion || 1;
    // Preserve manual suspension metadata — can only be changed via SET_USER_SUSPENDED by Admin/Teacher
    incoming.suspended = Boolean(prevUser?.suspended);
    incoming.suspendedReason = typeof prevUser?.suspendedReason === 'string' ? prevUser.suspendedReason : '';
    incoming.suspendedAt = Number(prevUser?.suspendedAt) || 0;
    incoming.suspendedBy = typeof prevUser?.suspendedBy === 'string' ? prevUser.suspendedBy : '';
    if (uname === SUPER_ADMIN_USERNAME && isSuperAdmin) {
      incoming.isSuperAdmin = true;
      incoming.hiddenFromTeacher = true;
      incoming.role = 'teacher';
    } else {
      delete incoming.isSuperAdmin;
      delete incoming.hiddenFromTeacher;
      incoming.role = isSuperAdmin
        ? (requestedRole === 'teacher' ? 'teacher' : 'student')
        : (prevUser?.role === 'teacher' ? 'teacher' : 'student');
    }
    store.deletedUserIds = store.deletedUserIds.filter(id => id !== uname);
    store.users[uname] = incoming;
  }

  const savedUser = store.users[uname];
  const prevDisplayName = String(prevUser?.name || '').trim();
  const nextDisplayName = String(savedUser?.name || '').trim();
  // Propagate renamed Admin/Teacher display name into stored notifications immediately
  if (nextDisplayName && prevDisplayName !== nextDisplayName && Array.isArray(store.notifications)) {
    const unameLower = uname.toLowerCase();
    store.notifications = store.notifications.map(n => {
      if (!n || String(n.createdBy || '').toLowerCase() !== unameLower) return n;
      const prevNotifSender = String(n.createdByName || prevDisplayName || '').trim();
      let nextTitle = String(n.title || '');
      let nextMessage = String(n.message || '');
      if (prevDisplayName && prevDisplayName !== nextDisplayName) {
        nextTitle = replaceTextTokenAll(nextTitle, prevDisplayName, nextDisplayName);
        nextMessage = replaceTextTokenAll(nextMessage, prevDisplayName, nextDisplayName);
      }
      if (prevNotifSender && prevNotifSender !== nextDisplayName) {
        nextTitle = replaceTextTokenAll(nextTitle, prevNotifSender, nextDisplayName);
        nextMessage = replaceTextTokenAll(nextMessage, prevNotifSender, nextDisplayName);
      }
      return {
        ...n,
        createdByName: nextDisplayName,
        title: nextTitle,
        message: nextMessage
      };
    });
  }
  const effectiveSavedAvatar = resolveEffectiveUserAvatarUrl(savedUser);
  // Propagate updated avatarUrl & display name into any active room lobbies / live races
  Object.entries(store.rooms).forEach(([_pin, r]) => {
    if (r?.lobbyPlayers?.[uname]) {
      r.lobbyPlayers[uname] = {
        ...r.lobbyPlayers[uname],
        name: savedUser.name || r.lobbyPlayers[uname].name,
        avatarUrl: effectiveSavedAvatar
      };
    }
    if (r?.liveMatch?.[uname]) {
      r.liveMatch[uname] = {
        ...r.liveMatch[uname],
        name: savedUser.name || r.liveMatch[uname].name,
        avatarUrl: effectiveSavedAvatar
      };
    }
  });
  return true;
}

function deleteSingleUserFromStore(store, uname, { purgeAttempts = false, viewerUsername = '', isSuperAdmin = false } = {}) {
  if (!uname || uname === SUPER_ADMIN_USERNAME || store.users?.[uname]?.isSuperAdmin) return false;
  if (store.users?.[uname]?.role === 'teacher' && !isSuperAdmin) return false;
  if (viewerUsername && uname === viewerUsername) return false;
  if (!store.deletedUserIds.includes(uname)) {
    store.deletedUserIds.push(uname);
  }
  const existed = Boolean(store.users[uname]);
  delete store.users[uname];
  delete store.teacherNotes[uname];
  Object.values(store.rooms).forEach(r => {
    if (r?.lobbyPlayers?.[uname]) delete r.lobbyPlayers[uname];
    if (r?.liveMatch?.[uname]) delete r.liveMatch[uname];
  });
  Object.values(store.classes || {}).forEach(cls => {
    if (cls && Array.isArray(cls.studentUsernames)) {
      cls.studentUsernames = cls.studentUsernames.filter(u => String(u || '').toLowerCase() !== uname.toLowerCase());
    }
  });
  let attemptsRemoved = false;
  if (purgeAttempts && Array.isArray(store.attempts)) {
    const prevLen = store.attempts.length;
    const removedAttempts = store.attempts.filter(a => a?.studentId === uname || a?.studentUsername === uname);
    store.attempts = store.attempts.filter(a => a?.studentId !== uname && a?.studentUsername !== uname);
    removedAttempts.forEach(a => a?.id && deleteWritingForensicPlayback(store, a.id));
    attemptsRemoved = store.attempts.length !== prevLen;
  }
  return existed || attemptsRemoved;
}

function notifyPublishedTest(store, testObj, viewer = null, explicitClassIds = null) {
  if (!testObj) return;
  const targetClassIds = explicitClassIds !== null
    ? normalizeClassIdList(explicitClassIds)
    : normalizeClassIdList(testObj.assignedClassIds);
  const classNames = resolveClassNamesByIds(store, targetClassIds);
  const classHint = classNames.length > 0 ? ` [Lớp: ${classNames.join(', ')}]` : '';
  const isExercise = testObj.testMode === 'single_skill';
  const isSpeakingDaily =
    isExercise && testObj.focusSkill === 'speaking' && testObj.speaking?.speakingTrack === 'daily';
  const isSpeakingExamRoom =
    isExercise && testObj.focusSkill === 'speaking' && testObj.speaking?.speakingTrack === 'exam_room';
  const speakingTag = isSpeakingDaily
    ? ' [Speaking Daily]'
    : isSpeakingExamRoom
    ? ' [Phòng Thi Thực Chiến]'
    : '';
  const dueAt = parseScheduleTimestampServer(testObj.dueAt);
  const scheduleMode = ['deadline_lock', 'deadline_track', 'flexible'].includes(testObj.scheduleMode)
    ? testObj.scheduleMode
    : 'flexible';
  const deadlineHint = scheduleMode !== 'flexible' && dueAt
    ? ` (Hạn nộp: ${formatViDateTimeServer(dueAt)}${scheduleMode === 'deadline_lock' ? ' — khóa khi quá giờ' : ''})`
    : '';
  appendStoreNotification(
    store,
    {
      type: isExercise ? 'exercise' : 'exam',
      title: isSpeakingDaily
        ? `Speaking Daily Hôm Nay${classHint}!`
        : isExercise
        ? `Bài tập mới${speakingTag}${classHint}!`
        : `Đề thi IELTS mới${classHint}!`,
      message: isSpeakingDaily
        ? `${viewer?.name || 'Giáo viên'} vừa mở bài Speaking Daily "${testObj.title}"${classHint}${deadlineHint}. Tất cả học viên cần hoàn thành hôm nay (hệ thống báo người chưa làm)!`
        : `${viewer?.name || 'Giáo viên'} vừa giao ${isExercise ? 'bài tập' : 'đề thi'} "${testObj.title}"${classHint}${deadlineHint}. Nhấn vào thông báo để xem chi tiết!`,
      testId: testObj.id,
      testTitle: String(testObj.title || '').trim(),
      targetClassIds,
      targetClassNames: classNames
    },
    viewer
  );
}

function applySyncAction(store, type, payload = {}, viewer = null) {
  let changed = false;

  switch (type) {
    case 'SEED_DEFAULTS': {
      if (!store.seeded) {
        seedCanonicalDefaults(store);
        changed = true;
      }
      if (Array.isArray(payload.customVocabTopics) && store.customVocabTopics.length === 0) {
        const validTopics = payload.customVocabTopics.filter(t => t?.id && t?.label && typeof t?.text === 'string');
        if (validTopics.length > 0) {
          store.customVocabTopics = validTopics;
          changed = true;
        }
      }
      if (store.users?.teacher_ielts?.name === 'Thầy Minh IELTS Master') {
        store.users.teacher_ielts = {
          ...store.users.teacher_ielts,
          name: 'Ms. Như — IELTS Nha Trang'
        };
        changed = true;
      }
      break;
    }

    case 'UPSERT_ROOM': {
      const cleanPin = String(payload.pin || '').trim();
      const oldPin = payload.oldPin ? String(payload.oldPin).trim() : '';
      if (!cleanPin) break;

      const sourceRoom = oldPin && oldPin !== cleanPin && store.rooms[oldPin]
        ? store.rooms[oldPin]
        : store.rooms[cleanPin];
      const isCreatingNewRoom = !sourceRoom;

      const base = normalizeServerRoom(sourceRoom || {}, cleanPin);
      const isTeacherActor = viewer?.role === 'teacher';
      const forcedUpdates = isTeacherActor
        ? (payload.updates || {})
        : {
            ...(payload.updates || {}),
            roomMode: 'friend_vip',
            hostUsername: viewer?.username || base.hostUsername || '',
            hostName: viewer?.name || base.hostName || viewer?.username || ''
          };
      const merged = normalizeServerRoom(
        {
          ...base,
          ...forcedUpdates,
          pin: cleanPin,
          lobbyPlayers: { ...base.lobbyPlayers, ...(forcedUpdates.lobbyPlayers || {}) },
          liveMatch: { ...base.liveMatch, ...(forcedUpdates.liveMatch || {}) },
          players: { ...base.players, ...(forcedUpdates.players || {}) },
          chatMessages: Array.isArray(forcedUpdates.chatMessages) ? forcedUpdates.chatMessages : base.chatMessages
        },
        cleanPin
      );

      if (oldPin && oldPin !== cleanPin && store.rooms[oldPin]) {
        delete store.rooms[oldPin];
      }
      const activeTeams = getActiveTeamIds(merged.teamCount);
      if (activeTeams.length > 0) {
        const balancedLobby = { ...(merged.lobbyPlayers || {}) };
        Object.keys(balancedLobby).forEach(uname => {
          const lp = balancedLobby[uname];
          if (!lp) return;
          if (merged.roomMode !== 'friend_vip' && lp.role === 'teacher') return;
          if (!activeTeams.includes(lp.teamId)) {
            balancedLobby[uname] = {
              ...lp,
              teamId: pickBalancedTeamId(balancedLobby, merged.teamCount, merged.roomMode, uname)
            };
          }
        });
        merged.lobbyPlayers = balancedLobby;
      }
      if (isCreatingNewRoom && !isTeacherActor && viewer?.username) {
        const creatorKey = findUserKeyInStore(store, viewer.username) || viewer.username;
        const creatorUser = store.users?.[creatorKey];
        if (creatorUser && !hasVipFriendRoomAccess(creatorUser) && getFriendRoomTicketCredits(creatorUser) > 0) {
          store.users[creatorKey] = {
            ...creatorUser,
            roomCreateCredits: Math.max(0, getFriendRoomTicketCredits(creatorUser) - 1)
          };
        }
      }
      store.rooms[cleanPin] = merged;
      store.seeded = true;
      changed = true;
      break;
    }

    case 'JOIN_LOBBY': {
      const cleanPin = String(payload.pin || '').trim();
      const rawPlayer = payload.player;
      if (!cleanPin || !store.rooms?.[cleanPin]) break;
      const isTeacherActor = viewer?.role === 'teacher' || Boolean(viewer?.isSuperAdmin);
      const targetUsername = isTeacherActor
        ? String(rawPlayer?.username || viewer?.username || '').trim()
        : String(viewer?.username || '').trim();
      if (!targetUsername) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      if (base.status === 'ENDED') break;
      const existingPlayer = base.lobbyPlayers[targetUsername];
      const isVipSelfHost = base.roomMode === 'friend_vip' && base.hostUsername === targetUsername;
      const hasValidInvite = !isTeacherActor && isStudentInvitedToRoom(base, viewer, store, payload?.inviteToken);
      const isFriendAutoApprove = base.roomMode === 'friend_vip';
      const approved = isFriendAutoApprove || hasValidInvite
        ? true
        : isTeacherActor
        ? Boolean(rawPlayer?.approved ?? existingPlayer?.approved)
        : Boolean(existingPlayer?.approved);
      const activeTeams = getActiveTeamIds(base.teamCount);
      const playerRole = isTeacherActor ? (rawPlayer?.role || 'teacher') : 'student';
      const needsAutoTeam = activeTeams.length > 0 && (base.roomMode === 'friend_vip' || playerRole !== 'teacher');
      const requestedTeam = activeTeams.includes(rawPlayer?.teamId)
        ? rawPlayer.teamId
        : activeTeams.includes(existingPlayer?.teamId)
        ? existingPlayer.teamId
        : '';
      const resolvedTeamId = needsAutoTeam
        ? (requestedTeam || pickBalancedTeamId(base.lobbyPlayers, base.teamCount, base.roomMode, targetUsername))
        : '';
      if (isTeacherActor) {
        base.lobbyPlayers[targetUsername] = {
          ...(existingPlayer || {}),
          ...(rawPlayer && typeof rawPlayer === 'object' ? rawPlayer : {}),
          username: targetUsername,
          ...(resolvedTeamId ? { teamId: resolvedTeamId } : {}),
          approved
        };
      } else {
        // Strict field whitelist for student JOIN_LOBBY (prevents mass assignment of isHost/role/approved/VIP)
        const viewerRec = store.users?.[targetUsername] || viewer || {};
        base.lobbyPlayers[targetUsername] = {
          ...(existingPlayer || {}),
          username: targetUsername,
          name: viewerRec.name || targetUsername,
          role: 'student',
          isHost: isVipSelfHost,
          ...(Number(viewerRec.aieoVipExpiresAt) > 0 ? { aieoVipExpiresAt: Number(viewerRec.aieoVipExpiresAt) } : {}),
          ...(viewerRec.vipRedNameEnabled !== undefined ? { vipRedNameEnabled: Boolean(viewerRec.vipRedNameEnabled) } : {}),
          ...(viewerRec.vipNameColor ? { vipNameColor: normalizeVipNameColor(viewerRec.vipNameColor) } : {}),
          ...(viewerRec.vipTagEnabled !== undefined ? { vipTagEnabled: Boolean(viewerRec.vipTagEnabled) } : {}),
          ...(viewerRec.vipNeonCoverEnabled !== undefined ? { vipNeonCoverEnabled: Boolean(viewerRec.vipNeonCoverEnabled) } : {}),
          ...(viewerRec.vipNeonCoverColor ? { vipNeonCoverColor: normalizeVipNeonCoverColor(viewerRec.vipNeonCoverColor) } : {}),
          colorId: typeof rawPlayer?.colorId === 'string' && rawPlayer.colorId.trim() ? rawPlayer.colorId.trim().slice(0, 32) : (existingPlayer?.colorId || 'cyan'),
          animalId: typeof rawPlayer?.animalId === 'string' && rawPlayer.animalId.trim() ? rawPlayer.animalId.trim().slice(0, 32) : (existingPlayer?.animalId || 'cat'),
          accessoryId: typeof rawPlayer?.accessoryId === 'string' && rawPlayer.accessoryId.trim() ? rawPlayer.accessoryId.trim().slice(0, 32) : (existingPlayer?.accessoryId || 'crown'),
          avatarUrl: resolveEffectiveUserAvatarUrl(viewerRec),
          ready: isVipSelfHost || hasValidInvite ? true : Boolean(rawPlayer?.ready ?? existingPlayer?.ready),
          ...(resolvedTeamId ? { teamId: resolvedTeamId } : {}),
          approved,
          chat: existingPlayer?.chat || '',
          chatAt: existingPlayer?.chatAt || 0,
          joinedAt: existingPlayer?.joinedAt || Date.now()
        };
      }
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'SET_PLAYER_TEAM': {
      const cleanPin = String(payload.pin || '').trim();
      const username = String(payload.username || '').trim();
      if (!cleanPin || !username || !store.rooms[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      const activeTeams = getActiveTeamIds(base.teamCount);
      if (activeTeams.length === 0 || !base.lobbyPlayers[username]) break;
      const nextTeam = activeTeams.includes(payload.teamId) ? payload.teamId : activeTeams[0];
      base.lobbyPlayers[username] = {
        ...base.lobbyPlayers[username],
        teamId: nextTeam
      };
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'SHUFFLE_ROOM_TEAMS': {
      const cleanPin = String(payload.pin || '').trim();
      if (!cleanPin || !store.rooms[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      const activeTeams = getActiveTeamIds(base.teamCount);
      if (activeTeams.length === 0) break;
      const candidates = Object.keys(base.lobbyPlayers || {}).filter(uname => {
        const lp = base.lobbyPlayers[uname];
        return lp && (base.roomMode === 'friend_vip' || lp.role !== 'teacher');
      });
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      candidates.forEach((uname, idx) => {
        base.lobbyPlayers[uname] = {
          ...base.lobbyPlayers[uname],
          teamId: activeTeams[idx % activeTeams.length]
        };
      });
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'UPDATE_LOBBY_PLAYER': {
      const cleanPin = String(payload.pin || '').trim();
      const isTeacherActor = viewer?.role === 'teacher' || Boolean(viewer?.isSuperAdmin);
      const username = isTeacherActor ? String(payload.username || '').trim() : String(viewer?.username || '').trim();
      if (!cleanPin || !username || !store.rooms?.[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      const current = base.lobbyPlayers[username];
      if (!current) break;

      const rawPatch = payload.patch && typeof payload.patch === 'object' ? payload.patch : {};
      let nextPatch;
      if (isTeacherActor) {
        nextPatch = { ...rawPatch };
      } else {
        // Strict whitelist for student self-updates (blocks approved/isHost/role/username/VIP tampering)
        nextPatch = {};
        if (rawPatch.ready !== undefined) nextPatch.ready = Boolean(rawPatch.ready);
        if (typeof rawPatch.colorId === 'string' && rawPatch.colorId.trim()) nextPatch.colorId = rawPatch.colorId.trim().slice(0, 32);
        if (typeof rawPatch.animalId === 'string' && rawPatch.animalId.trim()) nextPatch.animalId = rawPatch.animalId.trim().slice(0, 32);
        if (typeof rawPatch.accessoryId === 'string' && rawPatch.accessoryId.trim()) nextPatch.accessoryId = rawPatch.accessoryId.trim().slice(0, 32);
        if (typeof rawPatch.displayName === 'string' && rawPatch.displayName.trim()) nextPatch.name = rawPatch.displayName.trim().slice(0, 60);
        if (typeof rawPatch.avatarUrl === 'string') nextPatch.avatarUrl = rawPatch.avatarUrl;
        if (typeof rawPatch.teamId === 'string') {
          const activeTeams = getActiveTeamIds(base.teamCount);
          if (activeTeams.includes(rawPatch.teamId)) nextPatch.teamId = rawPatch.teamId;
        }
      }
      if (typeof nextPatch.avatarUrl === 'string' && nextPatch.avatarUrl.startsWith('data:')) {
        nextPatch.avatarUrl = externalizeDataUrl(store, nextPatch.avatarUrl).url;
      }
      if (typeof nextPatch.avatarUrl === 'string' && isAnimatedDataUrl(nextPatch.avatarUrl)) {
        const userRec = store.users?.[username];
        if (!hasAnimatedAvatarPermission(userRec)) {
          nextPatch.avatarUrl = resolveEffectiveUserAvatarUrl(userRec);
        }
      }
      base.lobbyPlayers[username] = {
        ...current,
        ...nextPatch,
        username: current.username
      };
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'LEAVE_LOBBY': {
      const cleanPin = String(payload.pin || '').trim();
      const username = payload.username;
      if (!cleanPin || !username || !store.rooms[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      if (base.lobbyPlayers[username]) {
        delete base.lobbyPlayers[username];
        store.rooms[cleanPin] = base;
        changed = true;
      }
      break;
    }

    case 'SEND_LOBBY_CHAT': {
      const cleanPin = String(payload.pin || '').trim();
      const rawMessage = payload.message;
      const cleanText = String(rawMessage?.text || '').trim().slice(0, 300);
      if (!cleanPin || !store.rooms?.[cleanPin] || !cleanText) break;
      const now = Date.now();
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin, now);
      const isTeacherActor = viewer?.role === 'teacher' || Boolean(viewer?.isSuperAdmin);
      const senderUsername = isTeacherActor
        ? String(rawMessage?.username || viewer?.username || '').trim()
        : String(viewer?.username || '').trim();
      if (!senderUsername) break;
      const existingLobbyPlayer = base.lobbyPlayers[senderUsername];
      const existingLivePlayer = base.liveMatch[senderUsername];
      const isVipSelfHost = base.roomMode === 'friend_vip' && base.hostUsername === senderUsername;
      if (!isTeacherActor && !existingLobbyPlayer && !existingLivePlayer && !isVipSelfHost) {
        break;
      }
      const cleanMsg = {
        id: rawMessage?.id || now,
        username: senderUsername,
        name: existingLobbyPlayer?.name || existingLivePlayer?.name || viewer?.name || senderUsername,
        role: isTeacherActor ? (rawMessage?.role || viewer?.role || 'teacher') : 'student',
        colorId: existingLobbyPlayer?.colorId || rawMessage?.colorId || 'cyan',
        animalId: existingLobbyPlayer?.animalId || rawMessage?.animalId || 'cat',
        accessoryId: existingLobbyPlayer?.accessoryId || rawMessage?.accessoryId || 'crown',
        text: cleanText,
        time: rawMessage?.time || new Date(now).toLocaleTimeString('vi-VN')
      };
      if (existingLobbyPlayer) {
        base.lobbyPlayers[senderUsername] = {
          ...existingLobbyPlayer,
          chat: cleanText,
          chatAt: cleanMsg.id || now
        };
      }
      const prevChats = Array.isArray(base.chatMessages) ? base.chatMessages : [];
      if (!prevChats.some(m => m.id === cleanMsg.id)) {
        base.chatMessages = [...prevChats, cleanMsg].slice(-50);
      }
      if (!base.chatCycleStartedAt || prevChats.length === 0) {
        base.chatCycleStartedAt = getServerChatMsgTs(cleanMsg) || now;
      }
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'CLEAR_LOBBY_CHAT': {
      const cleanPin = String(payload.pin || '').trim();
      if (!cleanPin || !store.rooms[cleanPin]) break;
      const now = Date.now();
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin, now);
      const beforeTs = Number(payload.beforeTs);
      const prevLen = base.chatMessages.length;

      if (Number.isFinite(beforeTs) && beforeTs > 0) {
        base.chatMessages = base.chatMessages.filter(m => {
          const ts = getServerChatMsgTs(m);
          return ts > beforeTs;
        });
      } else {
        base.chatMessages = [];
      }

      if (base.chatMessages.length === 0) {
        base.chatCycleStartedAt = null;
        Object.keys(base.lobbyPlayers || {}).forEach(uname => {
          const lp = base.lobbyPlayers[uname];
          if (lp && (lp.chat || lp.chatAt)) {
            base.lobbyPlayers[uname] = { ...lp, chat: '', chatAt: null };
          }
        });
      } else {
        base.chatCycleStartedAt = getServerChatMsgTs(base.chatMessages[0]) || now;
      }

      if (prevLen !== base.chatMessages.length || (prevLen === 0 && store.rooms[cleanPin]?.chatCycleStartedAt)) {
        store.rooms[cleanPin] = base;
        changed = true;
      }
      break;
    }

    case 'START_GAME': {
      const cleanPin = String(payload.pin || '').trim();
      if (!cleanPin) break;
      const base = normalizeServerRoom(store.rooms[cleanPin] || {}, cleanPin);
      const prevStartedAt = Number(base.startedAt) || 0;
      const requestedStartedAt = Number(payload.startedAt) || 0;
      const startedAt = Math.max(Date.now(), requestedStartedAt, prevStartedAt + 1);
      const matchId = `match_${cleanPin}_${startedAt}`;
      base.status = 'PLAYING';
      base.startedAt = startedAt;
      base.matchId = matchId;
      base.questionSolves = {};
      if (payload.shufflePerPlayer !== undefined) {
        base.shufflePerPlayer = Boolean(payload.shufflePerPlayer);
      }
      const freshLive = {};
      const isFriendVipMatch = base.roomMode === 'friend_vip';
      const activeTeams = getActiveTeamIds(base.teamCount);
      Object.values(base.lobbyPlayers || {}).forEach(lp => {
        if (lp && (isFriendVipMatch || lp.role !== 'teacher')) {
          const teamId = activeTeams.length > 0
            ? (activeTeams.includes(lp.teamId) ? lp.teamId : pickBalancedTeamId(base.lobbyPlayers, base.teamCount, base.roomMode, lp.username))
            : '';
          freshLive[lp.username] = {
            username: lp.username,
            name: lp.name || lp.username,
            role: lp.role || 'student',
            matchId,
            ...(teamId ? { teamId } : {}),
            colorId: lp.colorId || 'cyan',
            animalId: lp.animalId || 'cat',
            accessoryId: lp.accessoryId || 'none',
            avatarUrl:
              resolveEffectiveUserAvatarUrl(store.users?.[lp.username]) ||
              (!isAnimatedDataUrl(lp.avatarUrl) ? (lp.avatarUrl || '') : ''),
            score: 0,
            streak: 0,
            lives: 3,
            eliminated: false,
            round: 1,
            progressText: 'Đang vào Vòng 1',
            finished: false,
            outcome: null,
            missed: [],
            updatedAt: Date.now()
          };
        }
      });
      base.liveMatch = freshLive;
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'FINISH_ROOM_MATCH': {
      const cleanPin = String(payload.pin || '').trim();
      if (!cleanPin || !store.rooms[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      base.status = 'ENDED';
      store.rooms[cleanPin] = base;
      Object.keys(base.liveMatch || {}).forEach(uname => {
        const uRec = store.users?.[findUserKeyInStore(store, uname) || uname];
        if (uRec && uRec.role !== 'teacher') {
          grantFirstGameStarterGiftIfEligible(store, uname);
        }
      });
      changed = true;
      break;
    }

    case 'KICK_LOBBY_PLAYER': {
      const cleanPin = String(payload.pin || '').trim();
      const username = String(payload.username || '').trim();
      if (!cleanPin || !username || !store.rooms[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      const uLower = username.toLowerCase();
      let touched = false;
      Object.keys(base.lobbyPlayers || {}).forEach(k => {
        if (k.toLowerCase() === uLower) {
          delete base.lobbyPlayers[k];
          touched = true;
        }
      });
      Object.keys(base.liveMatch || {}).forEach(k => {
        if (k.toLowerCase() === uLower) {
          delete base.liveMatch[k];
          touched = true;
        }
      });
      if (Array.isArray(base.invitedUsernames) && base.invitedUsernames.includes(uLower)) {
        base.invitedUsernames = base.invitedUsernames.filter(u => u !== uLower);
        touched = true;
      }
      if (Array.isArray(base.inviteTokens) && base.inviteTokens.length > 0) {
        const nextTokens = [];
        for (const entry of base.inviteTokens) {
          if (entry && typeof entry === 'object' && Array.isArray(entry.usernames) && entry.usernames.includes(uLower)) {
            touched = true;
            const remainingU = entry.usernames.filter(u => u !== uLower);
            if (remainingU.length > 0 || (Array.isArray(entry.classIds) && entry.classIds.length > 0) || entry.scope === 'all') {
              nextTokens.push({ ...entry, usernames: remainingU });
            }
          } else {
            nextTokens.push(entry);
          }
        }
        base.inviteTokens = nextTokens;
      }
      if (touched) {
        store.rooms[cleanPin] = base;
        changed = true;
      }
      break;
    }

    case 'DELETE_ROOM': {
      const cleanPin = String(payload.pin || '').trim();
      if (!cleanPin || !store.rooms[cleanPin] || Object.keys(store.rooms).length <= 1) break;
      delete store.rooms[cleanPin];
      changed = true;
      break;
    }

    case 'RESET_LOBBY': {
      const cleanPin = String(payload.pin || '').trim();
      if (!cleanPin) break;
      const base = normalizeServerRoom(store.rooms[cleanPin] || {}, cleanPin);
      base.status = 'LOBBY';
      base.startedAt = null;
      base.matchId = null;
      base.liveMatch = {};
      base.questionSolves = {};
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'UPDATE_LIVE_SCORE': {
      const cleanPin = String(payload.pin || '').trim();
      const username = viewer?.role === 'teacher' ? payload.username : (viewer?.username || payload.username);
      const entry = payload.entry;
      if (!cleanPin || !username || !entry || !store.rooms?.[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      if (viewer?.role !== 'teacher' && base.status !== 'PLAYING') break;
      const isRoomParticipant =
        viewer?.role === 'teacher' ||
        Boolean(base.lobbyPlayers?.[username] || base.liveMatch?.[username]);
      if (!isRoomParticipant) break;

      const prevEntry = base.liveMatch[username] || null;
      const activeMatchId = base.matchId || (base.startedAt ? `match_${cleanPin}_${base.startedAt}` : '');
      const sameMatchPrev = prevEntry && (!activeMatchId || !prevEntry.matchId || prevEntry.matchId === activeMatchId) ? prevEntry : null;

      // Authoritative Server-side Lives & Elimination Lock:
      // Once lives reach 0 or eliminated === true in an active match, leaving & rejoining CANNOT heal lives or resume scoring.
      const prevLives = sameMatchPrev && sameMatchPrev.lives !== undefined
        ? Math.max(0, Math.min(3, Math.round(Number(sameMatchPrev.lives))))
        : 3;
      const prevEliminated = Boolean(
        sameMatchPrev &&
        (sameMatchPrev.eliminated === true || prevLives <= 0 || sameMatchPrev.outcome === 'LOST')
      );

      if (prevEliminated) {
        base.liveMatch[username] = {
          ...sameMatchPrev,
          username,
          matchId: activeMatchId || sameMatchPrev.matchId || '',
          lives: 0,
          eliminated: true,
          finished: true,
          outcome: 'LOST',
          updatedAt: Date.now()
        };
        store.rooms[cleanPin] = base;
        changed = true;
        break;
      }

      const incomingLives = entry.lives !== undefined
        ? Math.max(0, Math.min(3, Math.round(Number(entry.lives))))
        : prevLives;
      // Lives can ONLY decrease or stay equal within a match (prevents client reset-to-3 exploit)
      const authoritativeLives = Math.min(prevLives, incomingLives);
      const nowEliminated = authoritativeLives <= 0 || entry.outcome === 'LOST';

      let serverFirstBonusTotal = Number(sameMatchPrev?.serverFirstBonusTotal) || 0;
      let lastFastestRank = sameMatchPrev?.lastFastestRank || null;
      let lastFastestBonus = sameMatchPrev?.lastFastestBonus || 0;
      let lastFastestWord = sameMatchPrev?.lastFastestWord || '';
      let fastestWinsCount = Number(sameMatchPrev?.fastestWinsCount) || 0;
      let lastValidSolveAtMs = Number(sameMatchPrev?.lastValidSolveAtMs) || 0;
      let antiCheatFlags = Number(sameMatchPrev?.antiCheatFlags) || 0;

      const nowMs = Date.now();
      const roomEnded = base.status === 'ENDED';
      const clampRoomScore = v => Math.max(0, Math.min(MAX_GAME_SCORE_CEILING, Math.round(Number(v) || 0)));
      const prevClientBaseScore = clampRoomScore(sameMatchPrev?.clientBaseScore ?? sameMatchPrev?.score);
      const prevStreakForCap = Math.max(0, Math.min(2000, Math.round(Number(sameMatchPrev?.streak) || 0)));
      const prevRound = Math.max(1, Math.min(4, Math.floor(Number(sameMatchPrev?.round) || 1)));
      const incomingRound = entry.round !== undefined
        ? Math.max(1, Math.min(4, Math.floor(Number(entry.round) || prevRound)))
        : prevRound;
      const authoritativeRound = Math.max(prevRound, incomingRound);
      const prevWordIdx = Math.max(0, Math.min(200, Math.floor(Number(sameMatchPrev?.wordIdx) || 0)));
      const incomingWordIdx = entry.wordIdx !== undefined
        ? Math.max(0, Math.min(200, Math.floor(Number(entry.wordIdx) || 0)))
        : prevWordIdx;
      const authoritativeWordIdx = authoritativeRound > prevRound ? incomingWordIdx : Math.max(prevWordIdx, incomingWordIdx);

      const rawClientBase = entry.clientBaseScore !== undefined
        ? clampRoomScore(entry.clientBaseScore)
        : clampRoomScore(entry.score);
      const requestedDeltaBase = Math.max(0, rawClientBase - prevClientBaseScore);

      // Server-side Game Arena anti-cheat: validate reaction interval & per-question score ceiling
      let scoreFraudRejected = false;
      const solveEv = payload.solveEvent;
      const hasSolveEvent = Boolean(!nowEliminated && solveEv?.questionKey && typeof solveEv.questionKey === 'string');

      if (viewer?.role !== 'teacher' && !roomEnded && !nowEliminated) {
        if (hasSolveEvent) {
          const solveRoundFromKey = Number(String(solveEv.questionKey).split(':')[0]);
          const effectiveSolveRound =
            Number.isFinite(solveRoundFromKey) && solveRoundFromKey >= 1 && solveRoundFromKey <= 4
              ? solveRoundFromKey
              : authoritativeRound;
          const maxDeltaAllowed = computeMaxGameSolveDelta(effectiveSolveRound, prevStreakForCap);
          const elapsedSincePrevSolveMs = lastValidSolveAtMs > 0 ? nowMs - lastValidSolveAtMs : Infinity;
          const reportedReactionMs = Number(solveEv.reactionMs);
          const reactionTooFast =
            elapsedSincePrevSolveMs < GAME_MIN_SOLVE_INTERVAL_MS ||
            (Number.isFinite(reportedReactionMs) && reportedReactionMs > 0 && reportedReactionMs < GAME_MIN_CLIENT_REACTION_MS);
          const deltaOverCeiling = requestedDeltaBase > maxDeltaAllowed;

          if (reactionTooFast || deltaOverCeiling) {
            scoreFraudRejected = true;
            antiCheatFlags += 1;
            console.warn(
              `[GameAntiCheat] Ignored suspicious UPDATE_LIVE_SCORE for @${username} in room ${cleanPin}: ` +
              `deltaBase=${requestedDeltaBase} (max=${maxDeltaAllowed}), elapsedMs=${Number.isFinite(elapsedSincePrevSolveMs) ? elapsedSincePrevSolveMs : 'first'}, reactionMs=${Number.isFinite(reportedReactionMs) ? reportedReactionMs : 'n/a'}`
            );
          }
        } else if (requestedDeltaBase > 0) {
          // Non-solve sync (e.g. reconnect / progress catch-up): allow bounded catch-up, reject impossible jumps
          const estimatedQuestionsAdvanced = !sameMatchPrev
            ? Math.max(1, (incomingRound - 1) * 8 + incomingWordIdx + 1)
            : incomingRound > prevRound
            ? Math.max(1, (incomingRound - prevRound) * 8 + incomingWordIdx)
            : Math.max(0, incomingWordIdx - prevWordIdx);
          const maxNonSolveDelta = !sameMatchPrev
            ? Math.max(1500, estimatedQuestionsAdvanced * 450)
            : estimatedQuestionsAdvanced > 0
            ? estimatedQuestionsAdvanced * computeMaxGameSolveDelta(authoritativeRound, prevStreakForCap)
            : 0;
          if (requestedDeltaBase > maxNonSolveDelta) {
            scoreFraudRejected = true;
            antiCheatFlags += 1;
            console.warn(
              `[GameAntiCheat] Ignored inflated non-solve score jump for @${username} in room ${cleanPin}: ` +
              `deltaBase=${requestedDeltaBase} (max=${maxNonSolveDelta})`
            );
          }
        }
      }

      if (hasSolveEvent && !scoreFraudRejected) {
        const qKey = solveEv.questionKey.slice(0, 80);
        const solves = Array.isArray(base.questionSolves[qKey]) ? [...base.questionSolves[qKey]] : [];
        if (!solves.some(s => s?.username === username)) {
          const rank = solves.length + 1;
          const firstBonus = rank === 1 ? 60 : rank === 2 ? 35 : rank === 3 ? 15 : 0;
          solves.push({
            username,
            name: entry.name || sameMatchPrev?.name || username,
            reactionMs: Math.max(0, Number(solveEv.reactionMs) || 0),
            rank,
            bonus: firstBonus,
            solvedAt: nowMs
          });
          base.questionSolves[qKey] = solves;
          serverFirstBonusTotal += firstBonus;
          lastFastestRank = rank;
          lastFastestBonus = firstBonus;
          lastFastestWord = String(solveEv.word || qKey.split(':').slice(1).join(':') || '');
          if (rank === 1) fastestWinsCount += 1;
        }
        lastValidSolveAtMs = nowMs;
      }

      const clientBaseScore = roomEnded || scoreFraudRejected
        ? prevClientBaseScore
        : rawClientBase;
      const rawEffectiveScore = scoreFraudRejected
        ? clampRoomScore(sameMatchPrev?.score ?? prevClientBaseScore + serverFirstBonusTotal)
        : entry.clientBaseScore !== undefined
        ? clampRoomScore(clientBaseScore + serverFirstBonusTotal)
        : Math.max(clampRoomScore(entry.score), clampRoomScore(clientBaseScore + serverFirstBonusTotal));
      const effectiveScore = roomEnded || scoreFraudRejected
        ? Math.min(rawEffectiveScore, clampRoomScore(sameMatchPrev?.score))
        : Math.max(clampRoomScore(sameMatchPrev?.score), rawEffectiveScore);
      const cleanStreak = nowEliminated
        ? 0
        : scoreFraudRejected
        ? prevStreakForCap
        : Math.max(0, Math.min(2000, Math.round(Number(entry.streak) || 0)));

      const prevFreezeCharges = sameMatchPrev && sameMatchPrev.freezeCharges !== undefined
        ? Math.max(0, Math.min(2, Math.floor(Number(sameMatchPrev.freezeCharges))))
        : 2;
      const incomingFreezeCharges = entry.freezeCharges !== undefined
        ? Math.max(0, Math.min(2, Math.floor(Number(entry.freezeCharges))))
        : prevFreezeCharges;
      const authoritativeFreezeCharges = Math.min(prevFreezeCharges, incomingFreezeCharges);

      const cleanEntryAvatar =
        typeof entry.avatarUrl === 'string' && entry.avatarUrl.startsWith('data:')
          ? externalizeDataUrl(store, entry.avatarUrl).url
          : entry.avatarUrl;
      const cappedMissed = Array.isArray(entry.missed)
        ? entry.missed.slice(0, 100)
        : Array.isArray(sameMatchPrev?.missed)
        ? sameMatchPrev.missed.slice(0, 100)
        : [];

      base.liveMatch[username] = {
        ...(sameMatchPrev || {}),
        ...entry,
        ...(cleanEntryAvatar !== undefined ? { avatarUrl: cleanEntryAvatar } : {}),
        missed: cappedMissed,
        username,
        matchId: activeMatchId || sameMatchPrev?.matchId || '',
        round: authoritativeRound,
        wordIdx: authoritativeWordIdx,
        freezeCharges: authoritativeFreezeCharges,
        lives: authoritativeLives,
        eliminated: nowEliminated,
        finished: nowEliminated ? true : Boolean(entry.finished || sameMatchPrev?.finished),
        outcome: nowEliminated ? 'LOST' : (entry.outcome || sameMatchPrev?.outcome || null),
        streak: cleanStreak,
        teamId: entry.teamId || sameMatchPrev?.teamId || base.lobbyPlayers[username]?.teamId || '',
        clientBaseScore,
        serverFirstBonusTotal,
        lastFastestRank,
        lastFastestBonus,
        lastFastestWord,
        fastestWinsCount,
        lastValidSolveAtMs,
        antiCheatFlags,
        score: effectiveScore,
        updatedAt: nowMs
      };
      if (effectiveScore > 0 || entry.finished || nowEliminated) {
        const prevRec = base.players[username];
        const bestScore = prevRec ? Math.max(Number(prevRec.score) || 0, effectiveScore) : effectiveScore;
        base.players[username] = {
          name: entry.name || sameMatchPrev?.name || username,
          score: bestScore,
          status: nowEliminated ? (entry.progressText || `Hết mạng ở Vòng ${entry.round || sameMatchPrev?.round || 1}`) : (entry.progressText || `Vòng ${entry.round || 1}`),
          streak: cleanStreak,
          missed: cappedMissed,
          updatedAt: new Date().toLocaleTimeString('vi-VN')
        };
      }
      store.rooms[cleanPin] = base;
      if (entry.finished || nowEliminated) {
        grantFirstGameStarterGiftIfEligible(store, username);
      }
      changed = true;
      break;
    }

    case 'UPDATE_SCORE': {
      const cleanPin = String(payload.pin || '').trim();
      const username = viewer?.role === 'teacher' ? payload.username : (viewer?.username || payload.username);
      const record = payload.record;
      if (!cleanPin || !username || !record || !store.rooms?.[cleanPin]) break;
      const base = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
      if (viewer?.role !== 'teacher' && base.status !== 'PLAYING' && base.status !== 'ENDED') break;
      if (viewer?.role !== 'teacher' && !base.lobbyPlayers?.[username] && !base.liveMatch?.[username]) break;
      const liveEntry = base.liveMatch?.[username] || null;
      if (viewer?.role !== 'teacher' && liveEntry?.eliminated === true) break;
      const prevRec = base.players[username];
      const liveBest = Math.max(0, Math.min(MAX_GAME_SCORE_CEILING, Math.round(Number(liveEntry?.score) || 0)));
      const rawIncomingScore = Math.max(0, Math.min(MAX_GAME_SCORE_CEILING, Math.round(Number(record.score) || 0)));
      // Never accept unvalidated client rawIncomingScore when liveEntry is missing (blocks 50M leaderboard spoof)
      const clampedIncoming = viewer?.role !== 'teacher'
        ? liveEntry
          ? Math.min(rawIncomingScore, liveBest)
          : Math.min(rawIncomingScore, Number(prevRec?.score) || 0)
        : rawIncomingScore;
      const bestScore = Math.max(Number(prevRec?.score) || 0, clampedIncoming, liveBest);
      if (viewer?.role !== 'teacher' && !liveEntry && bestScore <= (Number(prevRec?.score) || 0)) break;
      base.players[username] = {
        ...record,
        streak: Math.max(0, Math.min(2000, Math.round(Number(record.streak) || 0))),
        score: bestScore
      };
      store.rooms[cleanPin] = base;
      grantFirstGameStarterGiftIfEligible(store, username);
      changed = true;
      break;
    }

    case 'UPSERT_TEST': {
      const rawTest = payload.test;
      if (!rawTest?.id) break;
      const sanitizedBaseTest = sanitizeTestPayloadForStore(rawTest);
      const scheduleMode = ['deadline_lock', 'deadline_track', 'flexible'].includes(sanitizedBaseTest.scheduleMode)
        ? sanitizedBaseTest.scheduleMode
        : 'flexible';
      const openAt = parseScheduleTimestampServer(sanitizedBaseTest.openAt);
      const dueAt = parseScheduleTimestampServer(sanitizedBaseTest.dueAt);
      const assignedClassIds = normalizeClassIdList(sanitizedBaseTest.assignedClassIds);
      const externalizedTest = externalizeTestMedia(store, {
        ...sanitizedBaseTest,
        assignedClassIds,
        scheduleMode,
        openAt,
        dueAt
      }).test;
      const test = enforceDailyWritingAntiCheatOnTest(reconcileTestScopedClozeAndQuestions(externalizedTest).test).test;
      const idx = store.tests.findIndex(t => t.id === test.id);
      const prevTest = idx >= 0 ? store.tests[idx] : null;
      const wasPublicBefore = prevTest ? (prevTest.visibility || 'public') !== 'private' : false;
      const prevClassSet = new Set(normalizeClassIdList(prevTest?.assignedClassIds));
      const isPublicNow = (test.visibility || 'public') !== 'private';
      if (idx >= 0) {
        store.tests[idx] = test;
        reconcileTestAttemptsObjectiveScores(store, test);
        // Propagate renamed test title into existing notifications linked to this test
        const prevTitle = String(prevTest?.title || '').trim();
        const nextTitle = String(test?.title || '').trim();
        if (prevTitle && nextTitle && prevTitle !== nextTitle && Array.isArray(store.notifications)) {
          store.notifications = store.notifications.map(n => {
            if (!n || n.testId !== test.id) return n;
            return {
              ...n,
              testTitle: nextTitle,
              title: replaceTextTokenAll(n.title, prevTitle, nextTitle),
              message: replaceTextTokenAll(n.message, prevTitle, nextTitle)
            };
          });
        }
      } else {
        store.tests = [test, ...store.tests];
      }
      if (isPublicNow) {
        if (!wasPublicBefore) {
          notifyPublishedTest(store, test, viewer);
        } else if (assignedClassIds.length > 0 && prevClassSet.size > 0) {
          const newlyAddedClasses = assignedClassIds.filter(cid => !prevClassSet.has(cid));
          if (newlyAddedClasses.length > 0) {
            notifyPublishedTest(store, test, viewer, newlyAddedClasses);
          }
        }
      }
      changed = true;
      break;
    }

    case 'UPSERT_TESTS_BULK': {
      const incomingList = Array.isArray(payload.tests) ? payload.tests : [];
      if (incomingList.length === 0) break;
      const existingById = new Map((store.tests || []).map((t, idx) => [t?.id, { test: t, idx }]));
      const newlyInserted = [];
      let updatedAny = false;
      const nextExisting = [...(store.tests || [])];

      incomingList.slice(0, 1000).forEach(rawTest => {
        if (!rawTest?.id) return;
        const sanitizedBaseTest = sanitizeTestPayloadForStore(rawTest);
        const scheduleMode = ['deadline_lock', 'deadline_track', 'flexible'].includes(sanitizedBaseTest.scheduleMode)
          ? sanitizedBaseTest.scheduleMode
          : 'flexible';
        const openAt = parseScheduleTimestampServer(sanitizedBaseTest.openAt);
        const dueAt = parseScheduleTimestampServer(sanitizedBaseTest.dueAt);
        const assignedClassIds = normalizeClassIdList(sanitizedBaseTest.assignedClassIds);
        const test = enforceDailyWritingAntiCheatOnTest(
          externalizeTestMedia(store, {
            ...sanitizedBaseTest,
            assignedClassIds,
            scheduleMode,
            openAt,
            dueAt
          }).test
        ).test;

        const found = existingById.get(test.id);
        if (found) {
          nextExisting[found.idx] = test;
          reconcileTestAttemptsObjectiveScores(store, test);
          updatedAny = true;
        } else {
          newlyInserted.push(test);
          existingById.set(test.id, { test, idx: -1 });
        }
      });

      if (newlyInserted.length > 0 || updatedAny) {
        store.tests = [...newlyInserted, ...nextExisting];
        if (payload.notify === true && newlyInserted.length > 0) {
          const firstPublic = newlyInserted.find(t => (t.visibility || 'public') !== 'private');
          if (firstPublic) {
            if (newlyInserted.length === 1) {
              notifyPublishedTest(store, firstPublic, viewer);
            } else {
              const summaryLabel = String(payload.summaryLabel || 'Daily Zone Writing').trim().slice(0, 120);
              const syntheticSummaryTest = {
                ...firstPublic,
                title: `${newlyInserted.length} đề mới trong ${summaryLabel}`
              };
              notifyPublishedTest(store, syntheticSummaryTest, viewer);
            }
          }
        }
        changed = true;
      }
      break;
    }

    case 'DELETE_TEST': {
      const testId = payload.testId;
      if (!testId) break;
      const targetTest = (store.tests || []).find(t => t.id === testId);
      if (targetTest) {
        const nowMs = Date.now();
        store.deletedTests = pruneExpiredDeletedTests(store.deletedTests || [], nowMs);
        store.deletedTests = [
          {
            test: targetTest,
            deletedAtMs: nowMs,
            expiresAtMs: nowMs + TEST_TRASH_RETENTION_MS,
            deletedBy: viewer?.username || 'teacher',
            deletedByName: viewer?.name || viewer?.username || 'Giáo viên'
          },
          ...store.deletedTests.filter(e => e?.test?.id !== testId)
        ];
        appendAdminAuditLog(store, viewer, {
          action: 'DELETE_TEST',
          category: 'test',
          targetId: testId,
          targetLabel: targetTest.title || testId,
          summary: `Chuyển đề "${targetTest.title || testId}" vào Thùng rác (lưu 30 ngày)`
        });
      }
      if (!store.deletedTestIds.includes(testId)) {
        store.deletedTestIds.push(testId);
      }
      store.tests = store.tests.filter(t => t.id !== testId);
      changed = true;
      break;
    }

    case 'RESTORE_DELETED_TEST': {
      const testId = String(payload?.testId || '').trim();
      if (!testId) break;
      const nowMs = Date.now();
      store.deletedTests = pruneExpiredDeletedTests(store.deletedTests || [], nowMs);
      const entry = store.deletedTests.find(e => e?.test?.id === testId);
      if (!entry?.test) break;
      store.deletedTests = store.deletedTests.filter(e => e?.test?.id !== testId);
      store.deletedTestIds = (store.deletedTestIds || []).filter(id => id !== testId);
      const existsIdx = (store.tests || []).findIndex(t => t.id === testId);
      if (existsIdx >= 0) {
        store.tests[existsIdx] = entry.test;
      } else {
        store.tests = [entry.test, ...(store.tests || [])];
      }
      appendAdminAuditLog(store, viewer, {
        action: 'RESTORE_DELETED_TEST',
        category: 'test',
        targetId: testId,
        targetLabel: entry.test.title || testId,
        summary: `Khôi phục đề "${entry.test.title || testId}" từ Thùng rác`
      });
      changed = true;
      break;
    }

    case 'PURGE_DELETED_TEST': {
      const testId = String(payload?.testId || '').trim();
      if (!testId) break;
      const entry = (store.deletedTests || []).find(e => e?.test?.id === testId);
      store.deletedTests = (store.deletedTests || []).filter(e => e?.test?.id !== testId);
      if (entry?.test) {
        appendAdminAuditLog(store, viewer, {
          action: 'PURGE_DELETED_TEST',
          category: 'test',
          targetId: testId,
          targetLabel: entry.test.title || testId,
          summary: `Xóa vĩnh viễn đề "${entry.test.title || testId}" khỏi Thùng rác`
        });
        changed = true;
      }
      break;
    }

    case 'TOGGLE_TEST_ANSWERS': {
      const testId = payload.testId;
      if (!testId) break;
      store.tests = store.tests.map(t => (t.id === testId ? { ...t, allowViewAnswers: !t.allowViewAnswers } : t));
      changed = true;
      break;
    }

    case 'TOGGLE_TEST_VISIBILITY': {
      const testId = payload.testId;
      if (!testId) break;
      let publishedTest = null;
      store.tests = store.tests.map(t => {
        if (t.id !== testId) return t;
        const nextVis = (t.visibility || 'public') === 'private' ? 'public' : 'private';
        const nextObj = { ...t, visibility: nextVis };
        if (nextVis === 'public') publishedTest = nextObj;
        return nextObj;
      });
      if (publishedTest) {
        notifyPublishedTest(store, publishedTest, viewer);
      }
      changed = true;
      break;
    }

    case 'UPSERT_CLASS': {
      const rawClass = payload.classObj || payload;
      const cls = normalizeClassRecord(rawClass, rawClass?.id || `cls_${Date.now()}`);
      if (!cls) break;
      if (!store.classes || typeof store.classes !== 'object') store.classes = {};
      const validUsers = store.users || {};
      cls.studentUsernames = cls.studentUsernames.filter(u => Boolean(validUsers[u]));
      cls.createdBy = store.classes[cls.id]?.createdBy || viewer?.username || cls.createdBy;
      cls.createdAt = store.classes[cls.id]?.createdAt || cls.createdAt;
      cls.updatedAt = Date.now();
      store.classes[cls.id] = cls;
      changed = true;
      break;
    }

    case 'DELETE_CLASS': {
      const cid = String(payload.classId || '').trim();
      if (!cid || !store.classes?.[cid]) break;
      delete store.classes[cid];
      store.tests = (store.tests || []).map(t => {
        const assigned = normalizeClassIdList(t?.assignedClassIds);
        if (!assigned.includes(cid)) return t;
        const remaining = assigned.filter(id => id !== cid);
        return {
          ...t,
          assignedClassIds: remaining,
          ...(remaining.length === 0 ? { visibility: 'private' } : {})
        };
      });
      changed = true;
      break;
    }

    case 'UPDATE_CLASS_MEMBERS': {
      const cid = String(payload.classId || '').trim();
      const targetCls = cid ? store.classes?.[cid] : null;
      if (!targetCls) break;
      const mode = ['add', 'remove', 'set'].includes(payload.mode) ? payload.mode : 'set';
      const validUsers = store.users || {};
      const incomingNames = Array.isArray(payload.usernames)
        ? payload.usernames.map(u => String(u || '').trim()).filter(u => Boolean(validUsers[u]) && u !== SUPER_ADMIN_USERNAME)
        : [];
      const currentSet = new Set(Array.isArray(targetCls.studentUsernames) ? targetCls.studentUsernames : []);
      if (mode === 'set') {
        targetCls.studentUsernames = Array.from(new Set(incomingNames));
      } else if (mode === 'add') {
        incomingNames.forEach(u => currentSet.add(u));
        targetCls.studentUsernames = Array.from(currentSet);
      } else if (mode === 'remove') {
        const removeLower = new Set(incomingNames.map(u => u.toLowerCase()));
        targetCls.studentUsernames = Array.from(currentSet).filter(u => !removeLower.has(u.toLowerCase()));
      }
      targetCls.updatedAt = Date.now();
      store.classes[cid] = targetCls;
      changed = true;
      break;
    }

    case 'ASSIGN_TEST_CLASSES': {
      const testId = String(payload.testId || '').trim();
      const nextAssigned = normalizeClassIdList(payload.assignedClassIds);
      const notify = payload.notify !== false;
      const makePrivateIfEmpty = Boolean(payload.makePrivateIfEmpty);
      let targetTest = null;
      let newlyAdded = [];
      store.tests = (store.tests || []).map(t => {
        if (t?.id !== testId) return t;
        const prevSet = new Set(normalizeClassIdList(t.assignedClassIds));
        newlyAdded = nextAssigned.filter(cid => !prevSet.has(cid));
        const nextVis =
          payload.publish === true
            ? 'public'
            : makePrivateIfEmpty && nextAssigned.length === 0
            ? 'private'
            : (t.visibility || 'public');
        const nextObj = { ...t, assignedClassIds: nextAssigned, visibility: nextVis };
        targetTest = nextObj;
        return nextObj;
      });
      if (targetTest && notify && (targetTest.visibility || 'public') !== 'private') {
        const notifyTarget = nextAssigned.length > 0 && newlyAdded.length > 0 ? newlyAdded : nextAssigned;
        notifyPublishedTest(store, targetTest, viewer, notifyTarget);
      }
      if (targetTest) changed = true;
      break;
    }

    case 'ASSIGN_FOLDER_CLASSES': {
      const rawIds = Array.isArray(payload.testIds) ? payload.testIds : [];
      const testIdSet = new Set(rawIds.map(id => String(id || '').trim()).filter(Boolean));
      if (testIdSet.size === 0) break;
      const incomingClasses = normalizeClassIdList(payload.assignedClassIds);
      const mode = ['replace', 'add', 'remove', 'keep'].includes(payload.mode) ? payload.mode : 'replace';
      const publish = Boolean(payload.publish);
      const notify = payload.notify !== false;
      const folderLabel = String(payload.folderLabel || 'Thư mục bài tập').trim().slice(0, 140);

      const rawScheduleAction = String(payload.scheduleAction || 'keep').trim();
      const applySchedule =
        mode !== 'remove' &&
        ['flexible', 'deadline_lock', 'deadline_track'].includes(rawScheduleAction);
      const parsedOpenAt =
        applySchedule && rawScheduleAction !== 'flexible'
          ? parseScheduleTimestampServer(payload.openAt)
          : null;
      const parsedDueAt =
        applySchedule && rawScheduleAction !== 'flexible'
          ? parseScheduleTimestampServer(payload.dueAt)
          : null;

      let updatedCount = 0;
      let firstUpdatedTest = null;
      store.tests = (store.tests || []).map(t => {
        if (!t || !testIdSet.has(t.id)) return t;
        const prevClasses = normalizeClassIdList(t.assignedClassIds);
        let nextAssigned;
        if (mode === 'keep') {
          nextAssigned = prevClasses;
        } else if (mode === 'add') {
          nextAssigned = incomingClasses.length === 0 ? [] : Array.from(new Set([...prevClasses, ...incomingClasses]));
        } else if (mode === 'remove') {
          const removeSet = new Set(incomingClasses);
          nextAssigned = prevClasses.filter(cid => !removeSet.has(cid));
        } else {
          nextAssigned = incomingClasses;
        }
        const nextVis =
          payload.visibility === 'private'
            ? 'private'
            : publish || payload.visibility === 'public'
              ? 'public'
              : (t.visibility || 'public');
        const schedulePatch = applySchedule
          ? {
              scheduleMode: rawScheduleAction,
              openAt: rawScheduleAction === 'flexible' ? null : parsedOpenAt,
              dueAt: rawScheduleAction === 'flexible' ? null : parsedDueAt
            }
          : {};
        const nextObj = { ...t, assignedClassIds: nextAssigned, visibility: nextVis, ...schedulePatch };
        if (!firstUpdatedTest) firstUpdatedTest = nextObj;
        updatedCount += 1;
        return nextObj;
      });
      if (updatedCount > 0) {
        if (notify && mode !== 'remove') {
          const actorName = viewer?.name || viewer?.username || 'Giáo viên';
          const formatClassTag = (raw) => {
            const clean = String(raw || '').trim();
            if (!clean) return '';
            return /^lớp\b/i.test(clean) ? clean : `Lớp ${clean}`;
          };
          const classNames = incomingClasses
            .map(cid => formatClassTag(store.classes?.[cid]?.name))
            .filter(Boolean);
          const scopeLabel = classNames.length > 0 ? classNames.join(', ') : 'toàn bộ học viên';

          const fmtVnDateTime = (ts) => {
            if (!ts || !Number.isFinite(Number(ts))) return '';
            const d = new Date(Number(ts) + 7 * 60 * 60 * 1000);
            const pad = (n) => String(n).padStart(2, '0');
            return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
          };

          let scheduleSentence = '';
          if (applySchedule) {
            if (rawScheduleAction === 'flexible') {
              scheduleSentence = ' Thời gian: Mở tự do 24/7.';
            } else {
              const openStr = fmtVnDateTime(parsedOpenAt);
              const dueStr = fmtVnDateTime(parsedDueAt);
              const lockNote = rawScheduleAction === 'deadline_lock' ? ' (khóa sau hạn)' : ' (nộp sau hạn đánh dấu trễ)';
              if (openStr && dueStr) {
                scheduleSentence = ` Mở từ ${openStr} đến hạn chót ${dueStr}${lockNote}.`;
              } else if (dueStr) {
                scheduleSentence = ` Hạn chót nộp bài: ${dueStr}${lockNote}.`;
              } else if (openStr) {
                scheduleSentence = ` Mở đề từ ${openStr}.`;
              }
            }
          }

          appendStoreNotification(
            store,
            {
              type: firstUpdatedTest?.testMode === 'single_skill' ? 'exercise' : 'exam',
              title: `📁 Giao thư mục: ${folderLabel}`,
              message: `${actorName} vừa giao cả thư mục "${folderLabel}" (${updatedCount} bài) cho ${scopeLabel}.${scheduleSentence} Nhấn để mở bài tập ngay!`,
              testId: firstUpdatedTest?.id || '',
              testIds: Array.from(testIdSet),
              targetClassIds: incomingClasses,
              createdBy: viewer?.username || 'teacher_ielts',
              createdByName: actorName
            },
            viewer
          );
        }
        changed = true;
      }
      break;
    }

    case 'CREATE_NOTIFICATION': {
      let nextNotifPayload = payload;
      const cleanPin = String(payload?.roomPin || '').trim();
      if (cleanPin && store.rooms?.[cleanPin]) {
        const normRoom = normalizeServerRoom(store.rooms[cleanPin], cleanPin);
        const inviteToken = crypto.randomBytes(12).toString('hex');
        const targetU = Array.isArray(payload?.targetUsernames)
          ? payload.targetUsernames.map(u => String(u || '').trim().toLowerCase()).filter(Boolean)
          : [];
        const targetC = normalizeClassIdList(payload?.targetClassIds);
        appendBoundRoomInviteToken(normRoom, inviteToken, { usernames: targetU, classIds: targetC });
        if (targetU.length > 0) {
          normRoom.invitedUsernames = Array.from(new Set([...(normRoom.invitedUsernames || []), ...targetU])).slice(-200);
        }
        if (targetC.length > 0) {
          normRoom.invitedClassIds = Array.from(new Set([...(normRoom.invitedClassIds || []), ...targetC])).slice(-40);
        }
        store.rooms[cleanPin] = normRoom;
        nextNotifPayload = {
          ...payload,
          roomPin: cleanPin,
          roomName: normRoom.name || `Phòng #${cleanPin}`,
          inviteToken
        };
      }
      const item = appendStoreNotification(store, nextNotifPayload, viewer);
      if (item) changed = true;
      break;
    }

    case 'MARK_NOTIFICATIONS_READ': {
      const uname = viewer?.username;
      if (!uname) break;
      const targetId = String(payload?.notificationId || 'all').trim();
      const list = Array.isArray(store.notifications) ? store.notifications : [];
      let touched = false;
      store.notifications = list.map(n => {
        if (targetId !== 'all' && n.id !== targetId) return n;
        const readArr = Array.isArray(n.readBy) ? n.readBy : [];
        if (readArr.includes(uname)) return n;
        touched = true;
        return { ...n, readBy: [...readArr, uname] };
      });
      if (touched) changed = true;
      break;
    }

    case 'DISMISS_NOTIFICATIONS': {
      const uname = viewer?.username;
      if (!uname) break;
      const targetId = String(payload?.notificationId || 'read').trim();
      const list = Array.isArray(store.notifications) ? store.notifications : [];
      let touched = false;
      store.notifications = list.map(n => {
        if (!n) return n;
        const dismissArr = Array.isArray(n.dismissedBy) ? n.dismissedBy : [];
        if (dismissArr.includes(uname)) return n;
        const readArr = Array.isArray(n.readBy) ? n.readBy : [];
        const shouldDismiss =
          targetId === 'all'
            ? true
            : targetId === 'read'
            ? readArr.includes(uname)
            : n.id === targetId;
        if (!shouldDismiss) return n;
        touched = true;
        return { ...n, dismissedBy: [...dismissArr, uname] };
      });
      if (touched) changed = true;
      break;
    }

    case 'DELETE_NOTIFICATION': {
      const nid = String(payload?.notificationId || '').trim();
      if (!nid) break;
      const list = Array.isArray(store.notifications) ? store.notifications : [];
      const next = list.filter(n => n.id !== nid);
      if (next.length !== list.length) {
        store.notifications = next;
        changed = true;
      }
      break;
    }

    case 'UPSERT_CUSTOM_TITLE': {
      const raw = payload?.customTitle || payload;
      const id = String(raw?.id || '').trim().slice(0, 64);
      const label = String(raw?.label || '').trim().slice(0, 60);
      if (!id || !label) break;
      const allowedThemes = new Set(['amber', 'teal', 'rose', 'violet', 'emerald', 'sky']);
      const colorKey = allowedThemes.has(raw?.colorKey) ? raw.colorKey : 'amber';
      const item = {
        id,
        label,
        icon: String(raw?.icon || '🏅').trim().slice(0, 10) || '🏅',
        tier: String(raw?.tier || 'Đặc Biệt').trim().slice(0, 30) || 'Đặc Biệt',
        difficulty: String(raw?.difficulty || 'Đặc Biệt').trim().slice(0, 24) || 'Đặc Biệt',
        conditionText:
          String(raw?.conditionText || 'Danh hiệu đặc biệt do Quản Trị Hệ Thống trao tặng.').trim().slice(0, 180),
        colorKey,
        createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
        createdAt: Number(raw?.createdAt) || Date.now()
      };
      const prev = Array.isArray(store.customTitles) ? store.customTitles : [];
      const idx = prev.findIndex(t => t?.id === id);
      store.customTitles = idx >= 0
        ? prev.map((t, i) => (i === idx ? { ...t, ...item } : t))
        : [...prev, item];
      changed = true;
      break;
    }

    case 'DELETE_CUSTOM_TITLE': {
      const tid = String(payload?.titleId || payload?.id || '').trim();
      if (!tid) break;
      const prev = Array.isArray(store.customTitles) ? store.customTitles : [];
      const next = prev.filter(t => t?.id !== tid);
      if (next.length !== prev.length) {
        store.customTitles = next;
        Object.entries(store.users || {}).forEach(([uname, u]) => {
          if (!u) return;
          const hadGranted = Array.isArray(u.grantedTitleIds) && u.grantedTitleIds.includes(tid);
          const hadEquipped = u.equippedTitleId === tid;
          if (hadGranted || hadEquipped) {
            store.users[uname] = {
              ...u,
              ...(hadGranted ? { grantedTitleIds: u.grantedTitleIds.filter(x => x !== tid) } : {}),
              ...(hadEquipped ? { equippedTitleId: 'newbie' } : {})
            };
          }
        });
        changed = true;
      }
      break;
    }

    case 'GRANT_USER_TITLES': {
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (!targetKey || !targetUser) break;
      const mode = ['add', 'remove', 'set'].includes(payload?.mode) ? payload.mode : 'add';
      const incomingIds = Array.isArray(payload?.titleIds)
        ? Array.from(new Set(payload.titleIds.map(id => String(id || '').trim()).filter(Boolean)))
        : payload?.titleId
        ? [String(payload.titleId).trim()]
        : [];
      const curr = Array.isArray(targetUser.grantedTitleIds) ? targetUser.grantedTitleIds : [];
      let nextGranted = curr;
      if (mode === 'set') {
        nextGranted = incomingIds;
      } else if (mode === 'add') {
        nextGranted = Array.from(new Set([...curr, ...incomingIds]));
      } else if (mode === 'remove') {
        const dropSet = new Set(incomingIds);
        nextGranted = curr.filter(id => !dropSet.has(id));
      }
      const clearPendingTitle =
        targetUser.paidTitleRequested?.titleId && nextGranted.includes(targetUser.paidTitleRequested.titleId);
      store.users[targetKey] = {
        ...targetUser,
        grantedTitleIds: nextGranted,
        ...(clearPendingTitle ? { paidTitleRequested: null } : {})
      };
      changed = true;
      break;
    }

    case 'TOGGLE_USER_COVER_UNLOCK': {
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (!targetKey || !targetUser) break;
      const unlocked = payload?.unlocked !== false;
      const nowMs = Date.now();
      appendAdminAuditLog(store, viewer, {
        action: 'TOGGLE_USER_COVER_UNLOCK',
        category: 'vip_credit',
        targetId: targetKey,
        targetLabel: targetUser.name || targetKey,
        summary: `${unlocked ? 'Mở khóa' : 'Khóa'} Ảnh Bìa riêng cho ${targetUser.name || targetKey} (@${targetKey})`
      });
      const nextExp = unlocked ? nowMs + SUBSCRIPTION_DURATION_MS : 0;
      store.users[targetKey] = {
        ...targetUser,
        customCoverUnlocked: unlocked,
        customCoverUnlockedAt: unlocked ? nowMs : 0,
        customCoverExpiresAt: nextExp,
        customCoverUnlockedBy: unlocked ? (viewer?.username || '') : '',
        coverUnlockRequestedAt: 0,
        profileCoverUrl: unlocked ? (targetUser.profileCoverUrl || '') : ''
      };
      if (unlocked && targetUser.role !== 'teacher') {
        const priceLabel = formatVndCurrency(store.paymentConfig?.coverUnlockPrice);
        appendStoreNotification(
          store,
          {
            title: '🖼️ Đã mở khóa Ảnh Nền Riêng (1 Tháng)!',
            message: `Quản Trị Hệ Thống đã xác nhận thanh toán ${priceLabel} và mở khóa quyền tải Ảnh Nền / Ảnh Bìa riêng trong 30 ngày cho hồ sơ của bạn.`,
            type: 'announcement',
            targetUsernames: [targetKey],
            createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
            createdByName: viewer?.name || 'Quản Trị Hệ Thống'
          },
          viewer
        );
      }
      changed = true;
      break;
    }

    case 'TOGGLE_USER_SUBSCRIPTION': {
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (!targetKey || !targetUser) break;
      const kind = String(payload?.kind || payload?.planType || '').trim();
      appendAdminAuditLog(store, viewer, {
        action: 'TOGGLE_USER_SUBSCRIPTION',
        category: 'vip_credit',
        targetId: targetKey,
        targetLabel: targetUser.name || targetKey,
        summary: `Cập nhật quyền VIP / Lượt thi (${kind || 'vip'}) cho ${targetUser.name || targetKey} (@${targetKey})`
      });
      const active =
        payload?.active !== undefined
          ? payload.active !== false
          : payload?.unlocked !== false;
      const nowMs = Date.now();
      const extendFrom = (prevExp) => (active ? Math.max(nowMs, Number(prevExp) || 0) + SUBSCRIPTION_DURATION_MS : 0);

      if (kind === 'skill_pass') {
        const nextSkillExp = extendFrom(targetUser.skillPracticeExpiresAt);
        store.users[targetKey] = {
          ...targetUser,
          skillPracticeExpiresAt: nextSkillExp,
          ...(active && targetUser.subscriptionRequested?.itemType === 'skill_pass' ? { subscriptionRequested: null } : {})
        };
        if (active && targetUser.role !== 'teacher') {
          appendStoreNotification(
            store,
            {
              title: '🎓 Đã kích hoạt Gói Bài Tập 4 Kỹ Năng (1 Tháng)!',
              message: `Quản Trị Hệ Thống đã mở khóa 30 ngày truy cập toàn bộ Bài Tập 4 Kỹ Năng & Đề Lẻ cho tài khoản của bạn.`,
              type: 'announcement',
              targetUsernames: [targetKey],
              createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
              createdByName: viewer?.name || 'Quản Trị Hệ Thống'
            },
            viewer
          );
        }
        changed = true;
      } else if (kind === 'test') {
        const testId = String(payload?.testId || '').trim();
        if (testId) {
          const prevTests = Array.isArray(targetUser.purchasedTestIds) ? targetUser.purchasedTestIds.map(String) : [];
          const alreadyOwned = prevTests.includes(testId);
          const nextTests = active
            ? Array.from(new Set([...prevTests, testId]))
            : prevTests.filter(id => id !== testId);
          const nextTotalPurchased = active && !alreadyOwned
            ? getPurchasedExamCount(targetUser) + 1
            : getPurchasedExamCount(targetUser);
          store.users[targetKey] = {
            ...targetUser,
            purchasedTestIds: nextTests,
            totalPurchasedExams: nextTotalPurchased,
            ...(active && targetUser.subscriptionRequested?.itemId === testId ? { subscriptionRequested: null } : {})
          };
          if (active && targetUser.role !== 'teacher') {
            const targetTestTitle = (store.tests || []).find(t => t?.id === testId)?.title || testId;
            appendStoreNotification(
              store,
              {
                title: '🎉 Đã mở khóa Đề Thi Thực Chiến 4 Kỹ Năng!',
                message: `Quản Trị Hệ Thống đã mở khóa đề thi "${targetTestTitle}" (1 lượt thi thật đủ 4 kỹ năng Listening, Reading, Writing & Speaking).`,
                type: 'announcement',
                targetUsernames: [targetKey],
                createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
                createdByName: viewer?.name || 'Quản Trị Hệ Thống'
              },
              viewer
            );
          }
          changed = true;
        }
      } else if (kind === 'real_exam_credit' || Boolean(getRealExamComboMeta(kind, store.paymentConfig))) {
        const comboMeta = getRealExamComboMeta(kind, store.paymentConfig);
        const addCount = comboMeta ? comboMeta.credits : Math.max(1, Math.floor(Number(payload?.credits) || 1));
        const currCredits = getRealExamCredits(targetUser);
        const nextCredits = active ? currCredits + addCount : Math.max(0, currCredits - addCount);
        const nextTotalPurchased = active
          ? getPurchasedExamCount(targetUser) + addCount
          : getPurchasedExamCount(targetUser);
        store.users[targetKey] = {
          ...targetUser,
          realExamCredits: nextCredits,
          totalPurchasedExams: nextTotalPurchased,
          ...(active &&
          (targetUser.subscriptionRequested?.itemType === kind ||
            Boolean(getRealExamComboMeta(targetUser.subscriptionRequested?.itemType, store.paymentConfig)))
            ? { subscriptionRequested: null }
            : {})
        };
        if (active && targetUser.role !== 'teacher') {
          appendStoreNotification(
            store,
            {
              title: `🎫 Đã cộng +${addCount} lượt Thực Chiến Thi Thật!`,
              message: `Quản Trị Hệ Thống đã cấp +${addCount} lượt Combo Thực Chiến Thi Thật 4 Kỹ Năng (hiện có ${nextCredits} lượt). Bạn có thể vào Trang Chủ đổi 1 lượt để mở bất kỳ đề Thực Chiến 100.000đ nào!`,
              type: 'announcement',
              targetUsernames: [targetKey],
              createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
              createdByName: viewer?.name || 'Quản Trị Hệ Thống'
            },
            viewer
          );
        }
        changed = true;
      } else if (kind === 'room_ticket') {
        const currTickets = getFriendRoomTicketCredits(targetUser);
        const nextCredits = active ? currTickets + 1 : Math.max(0, currTickets - 1);
        store.users[targetKey] = {
          ...targetUser,
          roomCreateCredits: nextCredits,
          ...(active && targetUser.subscriptionRequested?.itemType === 'room_ticket' ? { subscriptionRequested: null } : {})
        };
        if (active && targetUser.role !== 'teacher') {
          appendStoreNotification(
            store,
            {
              title: '🎫 Đã cộng +1 lượt Tạo Phòng Đấu Riêng!',
              message: `Quản Trị Hệ Thống đã cấp +1 vé tạo Phòng Đấu Trường Bạn Bè (hiện có ${nextCredits} lượt).`,
              type: 'announcement',
              targetUsernames: [targetKey],
              createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
              createdByName: viewer?.name || 'Quản Trị Hệ Thống'
            },
            viewer
          );
        }
        changed = true;
      } else if (kind === 'gacha_wish_1' || kind === 'gacha_wish_10') {
        const addWishes = kind === 'gacha_wish_10' ? 10 : 1;
        const currGacha = getGachaWishPurchasedCredits(targetUser);
        const nextGachaCredits = active ? currGacha + addWishes : Math.max(0, currGacha - addWishes);
        const prevRpg = targetUser.knightRpgProfile && typeof targetUser.knightRpgProfile === 'object'
          ? targetUser.knightRpgProfile
          : {};
        const nextRpgWishes = active
          ? Math.max(0, (Number(prevRpg.wishes) || 0) + addWishes)
          : Math.max(0, (Number(prevRpg.wishes) || 0) - addWishes);
        store.users[targetKey] = {
          ...targetUser,
          gachaWishCredits: nextGachaCredits,
          knightRpgProfile: {
            ...prevRpg,
            wishes: nextRpgWishes,
            claimedServerWishCredits: nextGachaCredits
          },
          ...(active && targetUser.subscriptionRequested?.itemType === kind ? { subscriptionRequested: null } : {})
        };
        if (active && targetUser.role !== 'teacher') {
          appendStoreNotification(
            store,
            {
              title: `🌠 Đã cộng +${addWishes} Lượt Quay Gacha Hiệp Sĩ!`,
              message: `Quản Trị Hệ Thống đã cấp +${addWishes} lượt Cầu Nguyện Gacha Nhân Vật & Vũ Khí trong Hiệp Sĩ Diệt Rồng.`,
              type: 'announcement',
              targetUsernames: [targetKey],
              createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
              createdByName: viewer?.name || 'Quản Trị Hệ Thống'
            },
            viewer
          );
        }
        changed = true;
      } else if (kind === 'aieo_vip') {
        const wasVipActive = Number(targetUser.aieoVipExpiresAt) > nowMs;
        const nextVipExp = extendFrom(targetUser.aieoVipExpiresAt);
        const nextSkillExp = active
          ? Math.max(Number(targetUser.skillPracticeExpiresAt) || 0, nextVipExp)
          : (Number(targetUser.skillPracticeExpiresAt) || 0);
        const keepCustomRed = Boolean(wasVipActive && targetUser.vipEffectsCustomizedAt);
        store.users[targetKey] = {
          ...targetUser,
          aieoVipExpiresAt: nextVipExp,
          skillPracticeExpiresAt: nextSkillExp,
          vipRedNameEnabled: active ? (keepCustomRed ? (targetUser.vipRedNameEnabled ?? true) : true) : false,
          vipNameColor: normalizeVipNameColor(targetUser.vipNameColor || 'crimson'),
          vipTagEnabled: active ? (keepCustomRed ? (targetUser.vipTagEnabled ?? true) : true) : false,
          vipNeonCoverEnabled: active ? (keepCustomRed ? (targetUser.vipNeonCoverEnabled ?? true) : true) : false,
          vipNeonCoverColor: normalizeVipNeonCoverColor(targetUser.vipNeonCoverColor || 'aurora_rgb'),
          ...(active && !wasVipActive ? { vipEffectsCustomizedAt: 0 } : {}),
          ...(!active ? { vipEffectsCustomizedAt: 0 } : {}),
          ...(active && (!targetUser.equippedTitleId || targetUser.equippedTitleId === 'newbie')
            ? { equippedTitleId: 'aieo_vip', showTitleBadge: true }
            : {}),
          ...(active && targetUser.subscriptionRequested?.itemType === 'aieo_vip' ? { subscriptionRequested: null } : {})
        };
        if (active && targetUser.role !== 'teacher') {
          appendStoreNotification(
            store,
            {
              title: '👑 Đã kích hoạt Gói IELTS VIP (1 Tháng)!',
              message: `Quản Trị Hệ Thống đã kích hoạt 30 ngày Gói IELTS VIP: Mở khóa Ảnh Avatar Động (.GIF/.WebP), Ảnh Bìa Cá Nhân, Viền Bìa & Thẻ LED Neon Nhiều Màu, Đổi Màu Chữ Tên + Nhãn IELTS VIP, Danh hiệu IELTS VIP & Tạo phòng Game Bạn Bè vô hạn.`,
              type: 'announcement',
              targetUsernames: [targetKey],
              createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
              createdByName: viewer?.name || 'Quản Trị Hệ Thống'
            },
            viewer
          );
        }
        changed = true;
      }
      break;
    }

    case 'REDEEM_REAL_EXAM_CREDIT': {
      const uname = viewer?.username ? findUserKeyInStore(store, viewer.username) || viewer.username : '';
      const targetUser = uname ? store.users?.[uname] : null;
      const tid = String(payload?.testId || '').trim();
      const targetTest = (store.tests || []).find(t => t?.id === tid);
      if (!uname || !targetUser || !targetTest) break;
      if (targetTest.testMode === 'single_skill') break;
      if (targetTest.examCategory === 'periodic_mock' || Number(targetTest.priceVnd) >= PERIODIC_MOCK_PRICE_VND) break;
      const currentCredits = getRealExamCredits(targetUser);
      if (currentCredits < 1) break;
      const prevTests = Array.isArray(targetUser.purchasedTestIds) ? targetUser.purchasedTestIds.map(String) : [];
      if (prevTests.includes(tid)) break;
      const balanceBefore = captureUserBalanceSnapshot(targetUser);
      const nextTests = Array.from(new Set([...prevTests, tid]));
      const nextCredits = Math.max(0, currentCredits - 1);
      store.users[uname] = {
        ...targetUser,
        realExamCredits: nextCredits,
        purchasedTestIds: nextTests
      };
      const balanceAfter = captureUserBalanceSnapshot(store.users[uname]);
      recordPaymentTransactionAndNotifyAdmin(store, {
        username: uname,
        userName: targetUser.name || uname,
        itemType: 'credit_redeem',
        itemId: tid,
        itemLabel: `Đổi 1 lượt Combo mở đề: ${targetTest.title}`,
        amount: 0,
        status: 'paid',
        gateway: 'credit_wallet',
        balanceBefore,
        balanceAfter,
        suppressAdminNotify: true
      });
      appendStoreNotification(
        store,
        {
          title: '🎫 Đã đổi 1 lượt Combo Thi Thật thành công!',
          message: `Bạn đã dùng 1 lượt Combo để mở khóa đề "${targetTest.title}" (1 lượt thi thật 4 kỹ năng). Số lượt Combo còn lại: ${nextCredits}.`,
          type: 'announcement',
          targetUsernames: [uname],
          createdBy: SUPER_ADMIN_USERNAME,
          createdByName: 'Hệ Thống Thực Chiến IELTS'
        },
        null
      );
      changed = true;
      break;
    }

    case 'REQUEST_COVER_UNLOCK': {
      const uname = viewer?.username ? findUserKeyInStore(store, viewer.username) || viewer.username : '';
      const targetUser = uname ? store.users?.[uname] : null;
      if (!uname || !targetUser) break;
      const payCfgNow = normalizePaymentConfig(store.paymentConfig || {});
      const findPendingOrderCode = (iType, iId = '') => {
        const found = (Array.isArray(store.paymentOrders) ? store.paymentOrders : []).find(
          o =>
            o &&
            o.status === 'pending' &&
            String(o.username || '').toLowerCase() === uname.toLowerCase() &&
            (o.itemType || 'cover') === iType &&
            String(o.itemId || '') === String(iId || '')
        );
        return found?.orderCode || '';
      };
      if (payload?.itemType === 'title') {
        const paidTitle = PAID_SHOP_TITLES.find(t => t.id === payload?.itemId);
        if (!paidTitle) break;
        store.users[uname] = {
          ...targetUser,
          paidTitleRequested: {
            titleId: paidTitle.id,
            titleLabel: `${paidTitle.icon} ${paidTitle.label}`,
            requestedAt: Date.now()
          }
        };
        recordPaymentTransactionAndNotifyAdmin(store, {
          orderCode: findPendingOrderCode('title', paidTitle.id),
          username: uname,
          userName: targetUser.name || uname,
          itemType: 'title',
          itemId: paidTitle.id,
          itemLabel: `${paidTitle.icon} ${paidTitle.label} (Donate Vĩnh Viễn)`,
          amount: getTitlePriceVnd(paidTitle, payCfgNow),
          status: 'reported',
          gateway: 'manual_request'
        });
        changed = true;
        break;
      }
      if (payload?.itemType === 'test' && payload?.itemId) {
        const tid = String(payload.itemId).trim();
        const targetTest = (store.tests || []).find(t => t?.id === tid);
        if (!targetTest) break;
        store.users[uname] = {
          ...targetUser,
          subscriptionRequested: {
            itemType: 'test',
            itemId: tid,
            itemLabel: `Chi phí test: ${targetTest.title}`,
            requestedAt: Date.now()
          }
        };
        recordPaymentTransactionAndNotifyAdmin(store, {
          orderCode: findPendingOrderCode('test', tid),
          username: uname,
          userName: targetUser.name || uname,
          itemType: 'test',
          itemId: tid,
          itemLabel: `Chi phí test: ${targetTest.title}`,
          amount: getTestPurchasePriceVnd(targetTest, payCfgNow),
          status: 'reported',
          gateway: 'manual_request'
        });
        changed = true;
        break;
      }
      const comboMetaReq = getRealExamComboMeta(payload?.itemType, store.paymentConfig);
      if (comboMetaReq) {
        store.users[uname] = {
          ...targetUser,
          subscriptionRequested: {
            itemType: comboMetaReq.itemType,
            itemLabel: `${comboMetaReq.label} (${formatVndCurrency(comboMetaReq.price)})`,
            requestedAt: Date.now()
          }
        };
        recordPaymentTransactionAndNotifyAdmin(store, {
          orderCode: findPendingOrderCode(comboMetaReq.itemType, comboMetaReq.itemType),
          username: uname,
          userName: targetUser.name || uname,
          itemType: comboMetaReq.itemType,
          itemId: comboMetaReq.itemType,
          itemLabel: comboMetaReq.label,
          amount: comboMetaReq.price,
          status: 'reported',
          gateway: 'manual_request'
        });
        changed = true;
        break;
      }
      if (
        payload?.itemType === 'skill_pass' ||
        payload?.itemType === 'aieo_vip' ||
        payload?.itemType === 'room_ticket' ||
        payload?.itemType === 'gacha_wish_1' ||
        payload?.itemType === 'gacha_wish_10'
      ) {
        const reqLabel =
          payload.itemType === 'aieo_vip'
            ? 'Gói IELTS VIP (1 Tháng)'
            : payload.itemType === 'room_ticket'
            ? 'Vé Tạo 1 Phòng Đấu Riêng'
            : payload.itemType === 'gacha_wish_1'
            ? '1 Lượt Quay Gacha Hiệp Sĩ (5.000đ)'
            : payload.itemType === 'gacha_wish_10'
            ? 'Gói 10 Lượt Quay Gacha Hiệp Sĩ (50.000đ)'
            : 'Gói Daily Zone (1 Tháng)';
        const reqAmt =
          payload.itemType === 'aieo_vip'
            ? (Number(payCfgNow.aieoVipPrice) || AIEO_VIP_PRICE_VND)
            : payload.itemType === 'room_ticket'
            ? (Number(payCfgNow.friendRoomTicketPrice) || FRIEND_ROOM_TICKET_PRICE_VND)
            : payload.itemType === 'gacha_wish_1'
            ? (Number(payCfgNow.gachaWish1Price) || GACHA_WISH_1_PRICE_VND)
            : payload.itemType === 'gacha_wish_10'
            ? (Number(payCfgNow.gachaWish10Price) || GACHA_WISH_10_PRICE_VND)
            : (Number(payCfgNow.skillPassPrice) || SKILL_PASS_PRICE_VND);
        store.users[uname] = {
          ...targetUser,
          subscriptionRequested: {
            itemType: payload.itemType,
            itemLabel: reqLabel,
            requestedAt: Date.now()
          }
        };
        recordPaymentTransactionAndNotifyAdmin(store, {
          orderCode: findPendingOrderCode(payload.itemType, ''),
          username: uname,
          userName: targetUser.name || uname,
          itemType: payload.itemType,
          itemLabel: reqLabel,
          amount: reqAmt,
          status: 'reported',
          gateway: 'manual_request'
        });
        changed = true;
        break;
      }
      if (hasCustomCoverPermission(targetUser) && !payload?.renew) break;
      store.users[uname] = {
        ...targetUser,
        coverUnlockRequestedAt: Date.now()
      };
      recordPaymentTransactionAndNotifyAdmin(store, {
        orderCode: findPendingOrderCode('cover', ''),
        username: uname,
        userName: targetUser.name || uname,
        itemType: 'cover',
        itemLabel: 'Ảnh Nền Riêng (1 Tháng)',
        amount: payCfgNow.coverUnlockPrice,
        status: 'reported',
        gateway: 'manual_request'
      });
      changed = true;
      break;
    }

    case 'REPORT_DONATE_PAYMENT': {
      const uname = viewer?.username ? findUserKeyInStore(store, viewer.username) || viewer.username : '';
      const targetUser = uname ? store.users?.[uname] : null;
      if (!uname || !targetUser) break;
      const parsedAmt = parseStrictVndInt(payload?.amount);
      if (!Number.isFinite(parsedAmt) || parsedAmt < MIN_DONATE_AMOUNT_VND || parsedAmt > 50_000_000) break;
      const amount = parsedAmt;
      const note = String(payload?.note || '').trim().slice(0, 180);
      recordPaymentTransactionAndNotifyAdmin(store, {
        username: uname,
        userName: targetUser.name || uname,
        itemType: 'donate',
        itemLabel: `Ủng hộ tùy tâm (${formatVndCurrency(amount)})`,
        amount,
        status: 'reported',
        gateway: 'manual_donate',
        note
      });
      changed = true;
      break;
    }

    case 'CONFIRM_PAYMENT_TRANSACTION': {
      const txId = String(payload?.transactionId || '').trim();
      if (!txId || !Array.isArray(store.paymentTransactions)) break;
      const idx = store.paymentTransactions.findIndex(t => t && t.id === txId);
      if (idx < 0) break;
      const existing = store.paymentTransactions[idx];
      if (existing.status === 'paid') break;
      const nowMs = Date.now();
      const amt = Math.max(0, Math.round(Number(existing.amount) || 0));
      const confirmedBy = viewer?.username || SUPER_ADMIN_USERNAME;
      const fulfillRes = fulfillPaidEntitlementForUser(store, {
        userKey: existing.username,
        itemType: existing.itemType || 'cover',
        itemId: existing.itemId || '',
        itemLabel: existing.itemLabel || '',
        amount: amt,
        orderCode: existing.orderCode || '',
        gateway: existing.gateway || 'manual_confirm',
        txId: existing.txId || `manual:${txId}`,
        confirmedBy,
        nowMs
      });
      store.paymentTransactions[idx] = {
        ...existing,
        ...(fulfillRes.effectiveItemId ? { itemId: fulfillRes.effectiveItemId } : {}),
        ...(fulfillRes.balanceBefore ? { balanceBefore: fulfillRes.balanceBefore } : {}),
        ...(fulfillRes.balanceAfter ? { balanceAfter: fulfillRes.balanceAfter } : {}),
        confirmedBy,
        status: 'paid',
        paidAt: nowMs
      };
      changed = true;
      break;
    }

    case 'DELETE_PAYMENT_TRANSACTION': {
      const txId = String(payload?.transactionId || '').trim();
      if (!txId || !Array.isArray(store.paymentTransactions)) break;
      const before = store.paymentTransactions.length;
      store.paymentTransactions = store.paymentTransactions.filter(t => t && t.id !== txId);
      if (store.paymentTransactions.length !== before) changed = true;
      break;
    }

    case 'UPDATE_PAYMENT_CONFIG': {
      const normalizedCfg = normalizePaymentConfig({ ...(payload?.paymentConfig || payload || {}), pricingSchemaVersion: 3 });
      store.paymentConfig = externalizePaymentConfigMedia(store, normalizedCfg).config;
      appendAdminAuditLog(store, viewer, {
        action: 'UPDATE_PAYMENT_CONFIG',
        category: 'gacha_price',
        targetId: 'payment_config',
        targetLabel: 'Cấu hình giá & thanh toán',
        summary: 'Cập nhật bảng giá gói VIP / lượt thi / cấu hình thanh toán'
      });
      changed = true;
      break;
    }

    case 'TEACHER_OVERRIDE_ATTEMPT_SCORE': {
      const isStaffActor = viewer?.role === 'teacher' || Boolean(viewer?.isSuperAdmin);
      if (!isStaffActor) break;
      const attemptId = String(payload?.attemptId || '').trim();
      if (!attemptId) break;
      const list = Array.isArray(store.attempts) ? store.attempts : [];
      const existingIdx = list.findIndex(a => a?.id === attemptId);
      if (existingIdx < 0) break;
      const existing = list[existingIdx];
      const nowMs = Date.now();

      const roundHalfIelts = val => {
        const num = Number(val);
        if (!Number.isFinite(num) || num <= 0) return 0;
        const clamped = Math.max(0, Math.min(9.0, num));
        return Math.round(clamped * 2 + 1e-9) / 2;
      };
      const hasExplicitNumber = val => val !== null && val !== undefined && val !== '' && Number.isFinite(Number(val));

      // Preserve original AI evaluation snapshot on first override so AI vs Teacher comparison is never lost
      const aiOriginalScores = existing.aiOriginalScores || {
        overallBand: existing.overallBand ?? null,
        speaking: existing.scores?.speaking
          ? {
              band: existing.scores.speaking.band ?? null,
              criteria: existing.scores.speaking.criteria ? { ...existing.scores.speaking.criteria } : null
            }
          : null,
        writing: existing.scores?.writing
          ? {
              task1Band: existing.scores.writing.task1Band ?? null,
              task2Band: existing.scores.writing.task2Band ?? null,
              overallBand: existing.scores.writing.overallBand ?? null,
              task1Criteria: existing.aiDetails?.task1Criteria
                ? {
                    ta: existing.aiDetails.task1Criteria.ta,
                    cc: existing.aiDetails.task1Criteria.cc,
                    lr: existing.aiDetails.task1Criteria.lr,
                    gra: existing.aiDetails.task1Criteria.gra
                  }
                : null,
              task2Criteria: existing.aiDetails?.task2Criteria
                ? {
                    tr: existing.aiDetails.task2Criteria.tr,
                    cc: existing.aiDetails.task2Criteria.cc,
                    lr: existing.aiDetails.task2Criteria.lr,
                    gra: existing.aiDetails.task2Criteria.gra
                  }
                : null
            }
          : null,
        capturedAtMs: nowMs
      };

      const nextScores = { ...(existing.scores || {}) };
      let nextSpeakingAiDetails = existing.speakingAiDetails ? { ...existing.speakingAiDetails } : existing.speakingAiDetails;
      let nextAiDetails = existing.aiDetails ? { ...existing.aiDetails } : existing.aiDetails;
      const prevOverride = existing.teacherOverride && typeof existing.teacherOverride === 'object' ? existing.teacherOverride : {};
      const nextOverride = {
        ...prevOverride,
        updatedAtMs: nowMs,
        updatedAt: formatViDateTimeServer(nowMs),
        updatedBy: viewer?.username || 'teacher',
        updatedByName: viewer?.name || viewer?.username || 'Giáo viên'
      };

      const spPayload = payload?.speaking && typeof payload.speaking === 'object' ? payload.speaking : null;
      if (spPayload) {
        const rawC = spPayload.criteria && typeof spPayload.criteria === 'object' ? spPayload.criteria : {};
        const prevC = existing.scores?.speaking?.criteria || {};
        const fc = roundHalfIelts(hasExplicitNumber(rawC.fc) ? rawC.fc : (prevC.fc ?? 0));
        const lr = roundHalfIelts(hasExplicitNumber(rawC.lr) ? rawC.lr : (prevC.lr ?? 0));
        const gra = roundHalfIelts(hasExplicitNumber(rawC.gra) ? rawC.gra : (prevC.gra ?? 0));
        const pr = roundHalfIelts(hasExplicitNumber(rawC.pr) ? rawC.pr : (prevC.pr ?? 0));
        const autoSpeakingBand = roundHalfIelts((fc + lr + gra + pr) / 4);
        const manualSpeakingUsed = Boolean(spPayload.useManualOverall) && hasExplicitNumber(spPayload.manualOverall);
        const finalSpeakingBand = manualSpeakingUsed
          ? roundHalfIelts(spPayload.manualOverall)
          : (hasExplicitNumber(spPayload.overallBand) && !Object.keys(rawC).length
              ? roundHalfIelts(spPayload.overallBand)
              : autoSpeakingBand);

        nextScores.speaking = {
          ...(nextScores.speaking || {}),
          band: finalSpeakingBand,
          criteria: { fc, lr, gra, pr }
        };
        nextSpeakingAiDetails = {
          ...(nextSpeakingAiDetails || {}),
          criteria: { fc, lr, gra, pr }
        };
        nextOverride.speaking = {
          criteria: { fc, lr, gra, pr },
          autoBand: autoSpeakingBand,
          overallBand: finalSpeakingBand,
          manualOverall: manualSpeakingUsed ? finalSpeakingBand : null,
          aiOriginalBand: aiOriginalScores.speaking?.band ?? null,
          aiOriginalCriteria: aiOriginalScores.speaking?.criteria || null
        };
      }

      const wrPayload = payload?.writing && typeof payload.writing === 'object' ? payload.writing : null;
      if (wrPayload) {
        const writingScope = String(wrPayload.writingTaskScope || existing.writingTaskScope || 'both');
        const rawT1C = wrPayload.task1Criteria && typeof wrPayload.task1Criteria === 'object' ? wrPayload.task1Criteria : null;
        const rawT2C = wrPayload.task2Criteria && typeof wrPayload.task2Criteria === 'object' ? wrPayload.task2Criteria : null;

        let t1Crit = existing.scores?.writing?.task1Criteria || (existing.aiDetails?.task1Criteria ? {
          ta: existing.aiDetails.task1Criteria.ta,
          cc: existing.aiDetails.task1Criteria.cc,
          lr: existing.aiDetails.task1Criteria.lr,
          gra: existing.aiDetails.task1Criteria.gra
        } : null);
        let t1Band = existing.scores?.writing?.task1Band ?? null;
        if (writingScope !== 'task2') {
          if (rawT1C) {
            t1Crit = {
              ta: roundHalfIelts(rawT1C.ta ?? 0),
              cc: roundHalfIelts(rawT1C.cc ?? 0),
              lr: roundHalfIelts(rawT1C.lr ?? 0),
              gra: roundHalfIelts(rawT1C.gra ?? 0)
            };
            t1Band = hasExplicitNumber(wrPayload.task1ManualBand)
              ? roundHalfIelts(wrPayload.task1ManualBand)
              : roundHalfIelts((t1Crit.ta + t1Crit.cc + t1Crit.lr + t1Crit.gra) / 4);
          } else if (hasExplicitNumber(wrPayload.task1Band)) {
            t1Band = roundHalfIelts(wrPayload.task1Band);
          }
        } else {
          t1Band = null;
          t1Crit = null;
        }

        let t2Crit = existing.scores?.writing?.task2Criteria || (existing.aiDetails?.task2Criteria ? {
          tr: existing.aiDetails.task2Criteria.tr,
          cc: existing.aiDetails.task2Criteria.cc,
          lr: existing.aiDetails.task2Criteria.lr,
          gra: existing.aiDetails.task2Criteria.gra
        } : null);
        let t2Band = existing.scores?.writing?.task2Band ?? null;
        if (writingScope !== 'task1') {
          if (rawT2C) {
            t2Crit = {
              tr: roundHalfIelts(rawT2C.tr ?? 0),
              cc: roundHalfIelts(rawT2C.cc ?? 0),
              lr: roundHalfIelts(rawT2C.lr ?? 0),
              gra: roundHalfIelts(rawT2C.gra ?? 0)
            };
            t2Band = hasExplicitNumber(wrPayload.task2ManualBand)
              ? roundHalfIelts(wrPayload.task2ManualBand)
              : roundHalfIelts((t2Crit.tr + t2Crit.cc + t2Crit.lr + t2Crit.gra) / 4);
          } else if (hasExplicitNumber(wrPayload.task2Band)) {
            t2Band = roundHalfIelts(wrPayload.task2Band);
          }
        } else {
          t2Band = null;
          t2Crit = null;
        }

        const t1Num = Number(t1Band) || 0;
        const t2Num = Number(t2Band) || 0;
        const autoWritingBand =
          writingScope === 'task1'
            ? roundHalfIelts(t1Num)
            : writingScope === 'task2'
            ? roundHalfIelts(t2Num)
            : t1Num > 0 && t2Num === 0
            ? roundHalfIelts(t1Num)
            : t2Num > 0 && t1Num === 0
            ? roundHalfIelts(t2Num)
            : roundHalfIelts((t2Num * 2 + t1Num) / 3);
        const manualWritingUsed = Boolean(wrPayload.useManualOverall) && hasExplicitNumber(wrPayload.manualOverall);
        const finalWritingBand = manualWritingUsed
          ? roundHalfIelts(wrPayload.manualOverall)
          : autoWritingBand;

        nextScores.writing = {
          ...(nextScores.writing || {}),
          task1Band: t1Band,
          task2Band: t2Band,
          overallBand: finalWritingBand,
          ...(t1Crit ? { task1Criteria: t1Crit } : {}),
          ...(t2Crit ? { task2Criteria: t2Crit } : {})
        };

        if (nextAiDetails && typeof nextAiDetails === 'object') {
          nextAiDetails = {
            ...nextAiDetails,
            task1Band: t1Band ?? 0,
            task2Band: t2Band ?? 0,
            overallBand: finalWritingBand,
            ...(t1Crit
              ? {
                  task1Criteria: {
                    ...(nextAiDetails.task1Criteria || {}),
                    ...t1Crit
                  }
                }
              : {}),
            ...(t2Crit
              ? {
                  task2Criteria: {
                    ...(nextAiDetails.task2Criteria || {}),
                    ...t2Crit
                  }
                }
              : {})
          };
        }

        nextOverride.writing = {
          writingTaskScope: writingScope,
          task1Criteria: t1Crit,
          task2Criteria: t2Crit,
          task1Band: t1Band,
          task2Band: t2Band,
          autoBand: autoWritingBand,
          overallBand: finalWritingBand,
          manualOverall: manualWritingUsed ? finalWritingBand : null,
          aiOriginalBand: aiOriginalScores.writing?.overallBand ?? null,
          aiOriginalTask1Band: aiOriginalScores.writing?.task1Band ?? null,
          aiOriginalTask2Band: aiOriginalScores.writing?.task2Band ?? null
        };
      }

      const teacherNote = String(payload?.teacherNote ?? payload?.note ?? '').trim().slice(0, 3000);
      nextOverride.note = teacherNote;

      // Recompute overall band across active skills on this attempt
      const isSingleSkill = existing.testMode === 'single_skill' && Boolean(existing.focusSkill);
      let nextOverall = existing.overallBand ?? 0;
      if (hasExplicitNumber(payload?.overallBandOverride)) {
        nextOverall = roundHalfIelts(payload.overallBandOverride);
      } else if (isSingleSkill) {
        if (existing.focusSkill === 'speaking') nextOverall = nextScores.speaking?.band ?? 0;
        else if (existing.focusSkill === 'writing') nextOverall = nextScores.writing?.overallBand ?? 0;
        else if (existing.focusSkill === 'listening') nextOverall = nextScores.listening?.band ?? 0;
        else if (existing.focusSkill === 'reading') nextOverall = null;
      } else {
        const skillBands = [];
        if (typeof nextScores.listening?.band === 'number' && (Number(nextScores.listening?.total) > 0 || nextScores.listening.band > 0)) {
          skillBands.push(nextScores.listening.band);
        }
        if (typeof nextScores.reading?.band === 'number' && (Number(nextScores.reading?.total) > 0 || nextScores.reading.band > 0)) {
          skillBands.push(nextScores.reading.band);
        }
        if (typeof nextScores.writing?.overallBand === 'number') {
          skillBands.push(nextScores.writing.overallBand);
        }
        if (typeof nextScores.speaking?.band === 'number' && ((Array.isArray(existing.speakingRecordings) && existing.speakingRecordings.length > 0) || nextScores.speaking.band > 0)) {
          skillBands.push(nextScores.speaking.band);
        }
        if (skillBands.length > 0) {
          nextOverall = roundHalfIelts(skillBands.reduce((s, b) => s + b, 0) / skillBands.length);
        }
      }

      const publishToStudent = payload?.publishToStudent !== false;
      const updatedAttempt = {
        ...existing,
        aiOriginalScores,
        teacherOverride: nextOverride,
        teacherOverrideNote: teacherNote,
        teacherGraded: publishToStudent ? true : Boolean(existing.teacherGraded),
        scores: nextScores,
        ...(nextSpeakingAiDetails ? { speakingAiDetails: nextSpeakingAiDetails } : {}),
        ...(nextAiDetails ? { aiDetails: nextAiDetails } : {}),
        overallBand: nextOverall
      };

      store.attempts = list.map((a, i) => (i === existingIdx ? updatedAttempt : a));
      changed = true;

      const changedParts = [];
      if (nextOverride.speaking) changedParts.push(`Speaking ${nextOverride.speaking.overallBand}`);
      if (nextOverride.writing) changedParts.push(`Writing ${nextOverride.writing.overallBand}`);
      appendAdminAuditLog(store, viewer, {
        action: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        category: 'attempt',
        targetId: existing.id,
        targetLabel: `${existing.studentName || existing.studentId} — ${existing.testTitle || 'Bài thi'}`,
        summary: `Giáo viên điều chỉnh điểm (${changedParts.join(', ') || 'Overall'} → Band ${nextOverall})`,
        detail: teacherNote ? `Nhận xét GV: ${teacherNote.slice(0, 260)}` : `Điểm AI gốc: ${aiOriginalScores.overallBand ?? '-'}`
      });

      if (updatedAttempt.teacherGraded && existing.studentId && existing.studentId !== viewer?.username) {
        const linkedPublicTest = (store.tests || []).find(
          t => t?.id === existing.testId && (t.visibility || 'public') !== 'private'
        );
        appendStoreNotification(
          store,
          {
            title: `Giáo viên đã điều chỉnh điểm: ${existing.testTitle || 'Bài thi IELTS'}`,
            message: `Giáo viên ${viewer?.name || viewer?.username || ''} đã cập nhật điểm bài thi (${changedParts.join(' · ') || `Band ${nextOverall}`}, Overall ${nextOverall}).${teacherNote ? ' Có nhận xét bổ sung từ giáo viên.' : ''}`,
            type: 'announcement',
            testId: linkedPublicTest ? existing.testId : '',
            targetUsernames: [existing.studentId]
          },
          viewer
        );
      }
      break;
    }

    case 'UPSERT_ATTEMPT': {
      let attempt = payload.attempt;
      if (!attempt?.id) break;
      const isTeacher = viewer?.role === 'teacher';
      const existingAttemptRecord = (store.attempts || []).find(a => a.id === attempt.id);
      if (!isTeacher && viewer) {
        if (existingAttemptRecord) {
          if (existingAttemptRecord.studentId !== viewer.username) break;
          if (attempt.testId !== undefined && String(attempt.testId) !== String(existingAttemptRecord.testId || '')) break;
          if (attempt.studentId !== undefined && String(attempt.studentId) !== String(existingAttemptRecord.studentId || '')) break;
          attempt = {
            ...attempt,
            id: existingAttemptRecord.id,
            testId: existingAttemptRecord.testId,
            studentId: existingAttemptRecord.studentId
          };
        }
        const testObj = (store.tests || []).find(t => t.id === attempt.testId);
        const serverObjEval = evaluateObjectiveScoresForAttempt(testObj, attempt.answers || {});
        const effectiveTestMode =
          testObj?.testMode === 'single_skill'
            ? 'single_skill'
            : attempt.testMode === 'single_skill'
            ? 'single_skill'
            : 'full_exam';
        const focusSkill = effectiveTestMode === 'single_skill'
          ? (testObj?.focusSkill || attempt.focusSkill || null)
          : null;
        const isSingleSkill = effectiveTestMode === 'single_skill' && Boolean(focusSkill);
        const isSpeakingMode = isSingleSkill && focusSkill === 'speaking';
        const isSingleObjectiveMode =
          isSingleSkill &&
          (focusSkill === 'reading' || focusSkill === 'listening');

        const validTicket = isSpeakingMode && attempt.aiGradingTicket
          ? verifyToken(attempt.aiGradingTicket, store._authSecret)
          : null;
        const ticketOk = Boolean(
          validTicket &&
          validTicket.kind === 'speaking_eval' &&
          validTicket.username === viewer.username &&
          validTicket.testTitle === attempt.testTitle
        );

        const validWritingTicket = !isSpeakingMode && attempt.aiWritingTicket
          ? verifyToken(attempt.aiWritingTicket, store._authSecret)
          : null;
        const writingDigest = crypto
          .createHash('sha256')
          .update(`${String(attempt.answers?.w1 || '')}||${String(attempt.answers?.w2 || '')}`)
          .digest('hex')
          .slice(0, 24);
        const writingTicketOk = Boolean(
          validWritingTicket &&
          validWritingTicket.kind === 'writing_eval' &&
          validWritingTicket.username === viewer.username &&
          validWritingTicket.digest === writingDigest
        );

        const isSingleWritingMode = isSingleSkill && focusSkill === 'writing';
        let sanitizedScores = isSingleSkill
          ? {
              ...(focusSkill === 'listening' ? { listening: attempt.scores?.listening || { raw: 0, total: 0, band: null } } : {}),
              ...(focusSkill === 'reading' ? { reading: attempt.scores?.reading || { raw: 0, total: 0, band: null } } : {}),
              ...(isSingleWritingMode ? { writing: { task1Band: null, task2Band: null, overallBand: null } } : {}),
              ...(isSpeakingMode ? { speaking: { band: null, criteria: {} } } : {})
            }
          : {
              listening: attempt.scores?.listening || { raw: 0, total: 0, band: null },
              reading: attempt.scores?.reading || { raw: 0, total: 0, band: null },
              writing: { task1Band: null, task2Band: null, overallBand: null },
              speaking: { band: null, criteria: {} }
            };
        let finalOverallBand = null;
        let finalTeacherGraded = false;
        let finalAiGraded = false;
        let finalFeedback = '';

        if (serverObjEval) {
          if ((!isSingleSkill || focusSkill === 'listening') && serverObjEval.scores.listening) {
            sanitizedScores.listening = serverObjEval.scores.listening;
          }
          if ((!isSingleSkill || focusSkill === 'reading') && serverObjEval.scores.reading) {
            sanitizedScores.reading = serverObjEval.scores.reading;
          }
          if (isSingleObjectiveMode) {
            finalOverallBand = serverObjEval.overallBand;
            finalTeacherGraded = true;
          }
        }

        // Hold final score release for Ms. Nhu approval on Full 4-Skill Exams, Writing, and Speaking.
        // Any valid server-signed AI draft is preserved strictly as teacher reference (never auto-published as final student grade).
        let aiDraftBand = null;
        let aiDraftFeedback = '';
        if (isSpeakingMode && ticketOk && typeof validTicket.band === 'number') {
          aiDraftBand = roundSpeakingBand(validTicket.band);
          aiDraftFeedback = typeof validTicket.overallFeedback === 'string' ? validTicket.overallFeedback : '';
          finalAiGraded = false;
          finalTeacherGraded = false;
          finalOverallBand = null;
        } else if (!isSpeakingMode && !isSingleObjectiveMode && writingTicketOk && typeof validWritingTicket.overallBand === 'number') {
          const wt1 = Number(validWritingTicket.task1Band) || 0;
          const wt2 = Number(validWritingTicket.task2Band) || 0;
          aiDraftBand = calculateWritingBand(wt1, wt2);
          aiDraftFeedback = typeof validWritingTicket.feedback === 'string' ? validWritingTicket.feedback : '';
          finalAiGraded = false;
          finalTeacherGraded = false;
          finalOverallBand = null;
        }

        const submittedAtMs = Date.now();
        const timeliness = computeTestTimelinessServer(testObj, submittedAtMs);
        const rawDuration = Math.max(0, Math.round(Number(attempt.durationSeconds) || 0));
        const rawStartedAtMs = parseScheduleTimestampServer(attempt.startedAtMs);
        const matchedExamSession = findSessionForAttemptMerge(
          store,
          viewer.username,
          attempt.testId,
          attempt.examSessionId
        );
        const mergedAntiCheat = matchedExamSession
          ? mergeServerAndClientViolations(
              matchedExamSession.violations,
              attempt.antiCheatLogs,
              matchedExamSession.tabSwitchCount,
              attempt.tabSwitchCount
            )
          : {
              antiCheatLogs: Array.isArray(attempt.antiCheatLogs) ? attempt.antiCheatLogs.slice(0, 250) : [],
              tabSwitchCount: Math.max(0, Math.round(Number(attempt.tabSwitchCount) || 0))
            };
        const effectiveMaxViolations = matchedExamSession?.maxViolations || resolveTestMaxViolations(testObj);
        const violationThresholdExceeded =
          mergedAntiCheat.tabSwitchCount >= effectiveMaxViolations ||
          mergedAntiCheat.antiCheatLogs.length >= effectiveMaxViolations;

        let serverDurationSeconds = null;
        let lateSubmitSeconds = 0;
        let serverStartedAtMsFinal = rawStartedAtMs || Math.max(1, submittedAtMs - rawDuration * 1000);
        if (matchedExamSession) {
          serverStartedAtMsFinal = matchedExamSession.serverStartedAtMs || serverStartedAtMsFinal;
          serverDurationSeconds = Math.max(1, Math.round((submittedAtMs - serverStartedAtMsFinal) / 1000));
          const effectiveDeadlineMs = Number(matchedExamSession.serverDeadlineMs) || 0;
          const graceMs = Number(matchedExamSession.gracePeriodMs) || EXAM_GRACE_PERIOD_MS;
          if (effectiveDeadlineMs > 0 && submittedAtMs > effectiveDeadlineMs + graceMs) {
            // Grace period exceeded -> still SAVE attempt (never 403 / never lose student work), flag lateSubmitSeconds for teacher review
            lateSubmitSeconds = Math.max(1, Math.round((submittedAtMs - effectiveDeadlineMs) / 1000));
          }
          matchedExamSession.endedAtMs = submittedAtMs;
          matchedExamSession.endReason = 'submitted';
          matchedExamSession.attemptId = attempt.id;
          matchedExamSession.awaitingDeviceRebind = false;
          const { activeByUser } = ensureExamSessionMaps(store);
          const uKey = String(viewer.username || '').toLowerCase();
          if (activeByUser.get(uKey) === matchedExamSession.examSessionId) {
            activeByUser.delete(uKey);
          }
          if (matchedExamSession.enableLiveMonitor) {
            persistActiveExamSessionsSidecar(store);
          }
        }

        // Separate Writing Forensic Playback snapshots into /data/forensics/<attemptId>.json;
        // store ONLY lightweight forensicSummary in main lexiprep-sync-state.json!
        const parsedWritingForensic = sanitizeWritingForensicPayload(attempt.writingForensic, attempt);
        if (parsedWritingForensic && parsedWritingForensic.snapshots.length > 0) {
          saveWritingForensicPlayback(store, attempt.id, parsedWritingForensic);
        }

        const cleanSpeakingRecordings = Array.isArray(attempt.speakingRecordings)
          ? attempt.speakingRecordings
              .filter(r => r && typeof r === 'object')
              .slice(0, 24)
              .map(stripSpeakingRecordingEvaluationFields)
          : undefined;

        attempt = {
          ...attempt,
          studentId: existingAttemptRecord ? existingAttemptRecord.studentId : viewer.username,
          studentName: viewer.name || attempt.studentName,
          ...(existingAttemptRecord ? { testId: existingAttemptRecord.testId } : {}),
          ...(cleanSpeakingRecordings ? { speakingRecordings: cleanSpeakingRecordings } : {}),
          ...(matchedExamSession ? { examSessionId: matchedExamSession.examSessionId } : {}),
          startedAtMs: serverStartedAtMsFinal,
          startedAt: typeof attempt.startedAt === 'string' && attempt.startedAt
            ? attempt.startedAt.slice(0, 60)
            : formatViDateTimeServer(serverStartedAtMsFinal),
          submittedAtMs,
          submittedAt: typeof attempt.submittedAt === 'string' && attempt.submittedAt
            ? attempt.submittedAt.slice(0, 60)
            : formatViDateTimeServer(submittedAtMs),
          durationSeconds: rawDuration,
          ...(serverDurationSeconds !== null ? { serverDurationSeconds } : {}),
          ...(lateSubmitSeconds > 0 ? { lateSubmitSeconds } : { lateSubmitSeconds: 0 }),
          antiCheatLogs: mergedAntiCheat.antiCheatLogs,
          tabSwitchCount: mergedAntiCheat.tabSwitchCount,
          maxViolations: effectiveMaxViolations,
          violationThresholdExceeded,
          ...(parsedWritingForensic ? { forensicSummary: parsedWritingForensic.summary } : {}),
          ...timeliness,
          scores: sanitizedScores,
          ...(serverObjEval?.questionTypeBreakdown
            ? { questionTypeBreakdown: serverObjEval.questionTypeBreakdown }
            : {}),
          overallBand: finalOverallBand,
          teacherGraded: finalTeacherGraded,
          aiGraded: finalAiGraded,
          aiDetails: null,
          speakingAiDetails: null,
          teacherFeedback: finalFeedback,
          ...(aiDraftBand !== null ? { aiDraftBand, aiDraftFeedback } : {})
        };
        delete attempt.aiGradingTicket;
        delete attempt.aiWritingTicket;
        delete attempt.writingForensic;
        delete attempt.writingSnapshots;
        delete attempt.aiSpeakingDetail;
        delete attempt.teacherOverride;
        delete attempt.teacherOverrideNote;
        delete attempt.manualObjectiveOverride;
        delete attempt.aiOriginalScores;
        delete attempt.unlockedByTeacher;
        delete attempt.scoreUnlocked;
        delete attempt.teacherApproved;
        delete attempt.teacherApprovedAt;
        delete attempt.teacherGradedAt;
        delete attempt.teacherGradedBy;
        delete attempt.gradedBy;
        if (aiDraftBand === null) {
          delete attempt.aiDraftBand;
          delete attempt.aiDraftFeedback;
        }
      } else {
        const testObj = (store.tests || []).find(t => t.id === attempt.testId);
        const isExistingAttempt = (store.attempts || []).some(a => a.id === attempt.id);
        const submittedAtMs = parseScheduleTimestampServer(attempt.submittedAtMs) || Date.now();
        const timeliness = computeTestTimelinessServer(testObj, submittedAtMs);
        const parsedTeacherForensic = !isExistingAttempt
          ? sanitizeWritingForensicPayload(attempt.writingForensic, attempt)
          : null;
        if (parsedTeacherForensic && parsedTeacherForensic.snapshots.length > 0) {
          saveWritingForensicPlayback(store, attempt.id, parsedTeacherForensic);
        }
        attempt = {
          ...attempt,
          submittedAtMs,
          durationSeconds: Math.max(0, Math.round(Number(attempt.durationSeconds) || 0)),
          ...(parsedTeacherForensic ? { forensicSummary: parsedTeacherForensic.summary } : {}),
          ...timeliness
        };
        delete attempt.writingForensic;
        delete attempt.writingSnapshots;
        if (!isExistingAttempt && testObj && !attempt.manualObjectiveOverride) {
          const reconciled = reconcileAttemptObjectiveScores(attempt, testObj);
          if (reconciled.changed) {
            attempt = reconciled.attempt;
          }
        }
      }

      const idx = store.attempts.findIndex(a => a.id === attempt.id);
      if (idx >= 0) {
        const prevExisting = store.attempts[idx];
        store.attempts[idx] = {
          ...attempt,
          ...(prevExisting?.forensicSummary && !attempt.forensicSummary
            ? { forensicSummary: prevExisting.forensicSummary }
            : {}),
          ...(prevExisting?.aiOriginalScores && !attempt.aiOriginalScores
            ? { aiOriginalScores: prevExisting.aiOriginalScores }
            : {}),
          ...(prevExisting?.teacherOverride && !attempt.teacherOverride
            ? { teacherOverride: prevExisting.teacherOverride }
            : {})
        };
      } else {
        store.attempts = [attempt, ...store.attempts];
        // Mock Test 100k is per-attempt: consume the test ticket on submit so the next retry requires a new credit/ticket
        if (!isTeacher && viewer) {
          const testObj = (store.tests || []).find(t => t.id === attempt.testId);
          if (testObj && isPerAttemptPaidTest(testObj, store.paymentConfig)) {
            const uname = findUserKeyInStore(store, viewer.username) || viewer.username;
            const uRec = uname ? store.users?.[uname] : null;
            if (uRec && Array.isArray(uRec.purchasedTestIds) && uRec.purchasedTestIds.map(String).includes(String(testObj.id))) {
              store.users[uname] = {
                ...uRec,
                purchasedTestIds: uRec.purchasedTestIds.filter(id => String(id) !== String(testObj.id))
              };
            }
          }
        }
      }
      changed = true;
      break;
    }

    case 'BULK_UPDATE_TEST_HASHTAGS': {
      const rawIds = Array.isArray(payload.testIds) ? payload.testIds : [];
      const testIdSet = new Set(rawIds.map(id => String(id || '').trim()).filter(Boolean));
      if (testIdSet.size === 0) break;

      const normalizeTag = (raw) => {
        const cleaned = String(raw || '').trim().replace(/^#+/, '').replace(/\s+/g, '');
        return cleaned ? `#${cleaned.slice(0, 40)}` : '';
      };
      const addList = (Array.isArray(payload.addTags) ? payload.addTags : [])
        .map(normalizeTag)
        .filter(Boolean);
      const removeSet = new Set(
        (Array.isArray(payload.removeTags) ? payload.removeTags : [])
          .map(normalizeTag)
          .filter(Boolean)
          .map(t => t.toLowerCase())
      );
      if (addList.length === 0 && removeSet.size === 0) break;

      const updateTagArray = (arr) => {
        const base = Array.isArray(arr)
          ? arr.map(normalizeTag).filter(Boolean)
          : typeof arr === 'string'
          ? arr.split(/[,;\s]+/).map(normalizeTag).filter(Boolean)
          : [];
        const filtered = base.filter(t => !removeSet.has(t.toLowerCase()));
        const seen = new Set(filtered.map(t => t.toLowerCase()));
        addList.forEach(tag => {
          const k = tag.toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            filtered.push(tag);
          }
        });
        return filtered.slice(0, 12);
      };

      let updatedCount = 0;
      store.tests = (store.tests || []).map(t => {
        if (!t || !testIdSet.has(t.id)) return t;
        updatedCount += 1;
        const nextHashtags = updateTagArray(t.hashtags);
        const nextSpeaking =
          t.speaking && typeof t.speaking === 'object' && Array.isArray(t.speaking.hashtags)
            ? { ...t.speaking, hashtags: updateTagArray(t.speaking.hashtags) }
            : t.speaking;
        return {
          ...t,
          hashtags: nextHashtags,
          ...(nextSpeaking !== t.speaking ? { speaking: nextSpeaking } : {})
        };
      });

      if (updatedCount > 0) {
        changed = true;
      }
      break;
    }

    case 'DELETE_ATTEMPT': {
      const attemptId = payload.attemptId;
      if (!attemptId) break;
      const prevLen = store.attempts.length;
      store.attempts = store.attempts.filter(a => a.id !== attemptId);
      if (store.attempts.length !== prevLen) {
        deleteWritingForensicPlayback(store, attemptId);
        changed = true;
      }
      break;
    }

    case 'UPSERT_NOTE': {
      if (!payload.username) break;
      store.teacherNotes[payload.username] = payload.text || '';
      changed = true;
      break;
    }

    case 'RESET_USER_PASSWORD': {
      const uname = findUserKeyInStore(store, payload.username);
      const nextPass = String(payload.password || '').trim();
      const target = uname ? store.users?.[uname] : null;
      if (!uname || !target || !nextPass) break;
      if (viewer && viewer.username !== uname) {
        appendAdminAuditLog(store, viewer, {
          action: 'RESET_USER_PASSWORD',
          category: 'user',
          targetId: uname,
          targetLabel: target.name || uname,
          summary: `Đặt lại mật khẩu tài khoản ${target.name || uname} (@${uname})`
        });
      }
      const updated = {
        ...target,
        passwordHash: hashPassword(nextPass),
        tokenVersion: (target.tokenVersion || 1) + 1
      };
      delete updated.pass;
      store.users[uname] = updated;
      changed = true;
      break;
    }

    case 'SET_USER_SUSPENDED': {
      const uname = findUserKeyInStore(store, payload.username);
      const target = uname ? store.users?.[uname] : null;
      if (!uname || !target || target.isSuperAdmin || uname === SUPER_ADMIN_USERNAME) break;
      const nextSuspended = Boolean(payload.suspended);
      const cleanReason = String(payload.reason || '').trim().slice(0, 300);
      const nowMs = Date.now();
      store.users[uname] = {
        ...target,
        suspended: nextSuspended,
        suspendedReason: nextSuspended ? cleanReason : '',
        suspendedAt: nextSuspended ? nowMs : 0,
        suspendedBy: nextSuspended ? String(viewer?.username || '') : '',
        tokenVersion: nextSuspended ? (target.tokenVersion || 1) + 1 : (target.tokenVersion || 1)
      };
      appendAdminAuditLog(store, viewer, {
        action: nextSuspended ? 'SUSPEND_USER' : 'UNSUSPEND_USER',
        category: 'user',
        targetId: uname,
        targetLabel: target.name || uname,
        summary: nextSuspended
          ? `Khóa tài khoản ${target.name || uname} (@${uname})${cleanReason ? ` — Lý do: ${cleanReason}` : ''}`
          : `Mở khóa tài khoản ${target.name || uname} (@${uname})`
      });
      changed = true;
      break;
    }

    case 'FORCE_LOGOUT_USER': {
      const uname = findUserKeyInStore(store, payload.username);
      const target = uname ? store.users?.[uname] : null;
      if (!uname || !target || target.isSuperAdmin || uname === SUPER_ADMIN_USERNAME) break;
      store.users[uname] = {
        ...target,
        tokenVersion: (target.tokenVersion || 1) + 1
      };
      appendAdminAuditLog(store, viewer, {
        action: 'FORCE_LOGOUT_USER',
        category: 'user',
        targetId: uname,
        targetLabel: target.name || uname,
        summary: `Đăng xuất tất cả thiết bị của ${target.name || uname} (@${uname})`
      });
      changed = true;
      break;
    }

    case 'UPSERT_USER': {
      const rawUname = payload.username || payload.user?.username || '';
      if (upsertSingleUserInStore(store, rawUname, payload.user, viewer)) {
        changed = true;
      }
      break;
    }

    case 'UPSERT_USERS_BULK': {
      const rawUsers = Array.isArray(payload.users) ? payload.users : [];
      for (const item of rawUsers) {
        if (upsertSingleUserInStore(store, item?.username || '', item, viewer)) {
          changed = true;
        }
      }
      break;
    }

    case 'DELETE_USER': {
      const uname = findUserKeyInStore(store, payload.username) || normalizeUsernameKey(payload.username);
      const targetSnap = uname ? store.users?.[uname] : null;
      if (deleteSingleUserFromStore(store, uname, { purgeAttempts: Boolean(payload.purgeAttempts), viewerUsername: viewer?.username || '', isSuperAdmin: Boolean(viewer?.isSuperAdmin) })) {
        appendAdminAuditLog(store, viewer, {
          action: 'DELETE_USER',
          category: 'user',
          targetId: uname,
          targetLabel: targetSnap?.name || uname,
          summary: `Xóa tài khoản ${targetSnap?.name || uname} (@${uname})`
        });
        changed = true;
      }
      break;
    }

    case 'DELETE_USERS_BULK': {
      const rawNames = Array.isArray(payload.usernames) ? payload.usernames : [];
      const purgeAttempts = payload.purgeAttempts !== false;
      for (const rawName of rawNames) {
        const uname = findUserKeyInStore(store, rawName) || normalizeUsernameKey(rawName);
        if (deleteSingleUserFromStore(store, uname, { purgeAttempts, viewerUsername: viewer?.username || '', isSuperAdmin: Boolean(viewer?.isSuperAdmin) })) {
          changed = true;
        }
      }
      break;
    }

    case 'PURGE_ORPHAN_ATTEMPTS': {
      const validUsers = store.users || {};
      const prevLen = Array.isArray(store.attempts) ? store.attempts.length : 0;
      const removedOrphans = (store.attempts || []).filter(att => {
        const sid = String(att?.studentId || '').trim();
        return Boolean(sid && !validUsers[sid]);
      });
      store.attempts = (store.attempts || []).filter(att => {
        const sid = String(att?.studentId || '').trim();
        return !sid || Boolean(validUsers[sid]);
      });
      if (store.attempts.length !== prevLen) {
        removedOrphans.forEach(a => a?.id && deleteWritingForensicPlayback(store, a.id));
        changed = true;
      }
      break;
    }

    case 'UPSERT_VOCAB_TOPIC': {
      const topic = payload.topic;
      if (!topic?.id || !topic?.label || typeof topic?.text !== 'string') break;
      const list = Array.isArray(store.customVocabTopics) ? store.customVocabTopics : [];
      const idx = list.findIndex(t => t.id === topic.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...topic };
        store.customVocabTopics = [...list];
      } else {
        store.customVocabTopics = [...list, topic];
      }
      changed = true;
      break;
    }

    case 'DELETE_VOCAB_TOPIC': {
      const topicId = payload.topicId;
      if (!topicId) break;
      const list = Array.isArray(store.customVocabTopics) ? store.customVocabTopics : [];
      const filtered = list.filter(t => t.id !== topicId);
      if (filtered.length !== list.length) {
        store.customVocabTopics = filtered;
        changed = true;
      }
      break;
    }

    case 'SET_HIDDEN_PRESET_VOCAB_KEYS': {
      const rawKeys = Array.isArray(payload.hiddenKeys) ? payload.hiddenKeys : [];
      const nextHidden = Array.from(
        new Set(rawKeys.map(k => String(k || '').trim()).filter(Boolean))
      ).slice(0, 60);
      const prevHidden = Array.isArray(store.hiddenPresetVocabKeys) ? store.hiddenPresetVocabKeys : [];
      if (JSON.stringify(prevHidden) !== JSON.stringify(nextHidden)) {
        store.hiddenPresetVocabKeys = nextHidden;
        changed = true;
      }
      break;
    }

    case 'UPSERT_SPEAKING_FORECAST': {
      const nextBank = normalizeSpeakingForecastBank(payload?.bank || payload?.speakingForecast || payload);
      if (store.speakingForecast && typeof store.speakingForecast === 'object') {
        if (!Array.isArray(store.speakingForecastHistory)) store.speakingForecastHistory = [];
        store.speakingForecastHistory = [
          {
            id: `sfh_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
            savedAt: Date.now(),
            actor: viewer?.username || 'teacher',
            bank: normalizeSpeakingForecastBank(store.speakingForecast)
          },
          ...store.speakingForecastHistory
        ].slice(0, 10);
      }
      store.speakingForecast = nextBank;
      changed = true;
      break;
    }

    case 'UPSERT_DAILY_FOLDER': {
      const tabKey = String(payload?.tabKey || '').trim().slice(0, 40);
      const name = String(payload?.name || '').trim().slice(0, 100);
      if (!tabKey || !name) break;
      const incomingId = String(payload?.id || '').trim().slice(0, 80);
      const rawParentId = typeof payload?.parentId === 'string' ? payload.parentId.trim().slice(0, 80) : '';
      const wantsMoveParent = payload?.moveParent === true;
      if (!Array.isArray(store.dailyCustomFolders)) store.dailyCustomFolders = [];
      const existingIdx = incomingId ? store.dailyCustomFolders.findIndex(f => f?.id === incomingId) : -1;
      if (existingIdx >= 0) {
        const prev = store.dailyCustomFolders[existingIdx];
        const prevFolderName = String(prev?.name || '').trim();
        let nextParentId = String(prev?.parentId || '').trim();
        const shouldUpdateParent = wantsMoveParent || (typeof payload?.parentId === 'string' && rawParentId !== '');
        if (shouldUpdateParent) {
          // Cycle guard: never allow moving a folder into itself or any of its own descendants
          let createsCycle = rawParentId === incomingId;
          if (!createsCycle && rawParentId) {
            const byId = new Map(store.dailyCustomFolders.filter(f => f?.id).map(f => [f.id, f]));
            let cursor = rawParentId;
            const visited = new Set([incomingId]);
            while (cursor) {
              if (visited.has(cursor)) {
                createsCycle = true;
                break;
              }
              visited.add(cursor);
              const node = byId.get(cursor);
              cursor = node ? String(node.parentId || '').trim() : '';
            }
          }
          if (!createsCycle) {
            nextParentId = rawParentId;
          }
        }
        store.dailyCustomFolders[existingIdx] = {
          ...prev,
          name,
          parentId: nextParentId
        };
        // If moved into a new parent that resolves to a built-in subcategory root, align dailySubCategory on descendant tests
        if (wantsMoveParent && nextParentId !== String(prev?.parentId || '').trim() && nextParentId) {
          const tabFolders = store.dailyCustomFolders.filter(f => f && f.id && f.tabKey === prev.tabKey);
          const customById = new Map(tabFolders.map(f => [f.id, f]));
          let rootCandidate = nextParentId;
          const seenAnc = new Set();
          while (rootCandidate && !seenAnc.has(rootCandidate)) {
            seenAnc.add(rootCandidate);
            const node = customById.get(rootCandidate);
            if (!node) break;
            rootCandidate = String(node.parentId || '').trim();
          }
          if (rootCandidate && !customById.has(rootCandidate)) {
            const subFolderIds = new Set([incomingId]);
            let added = true;
            while (added) {
              added = false;
              for (const f of tabFolders) {
                if (!subFolderIds.has(f.id) && subFolderIds.has(String(f.parentId || '').trim())) {
                  subFolderIds.add(f.id);
                  added = true;
                }
              }
            }
            store.tests = (store.tests || []).map(t => {
              if (!t) return t;
              const cfId = String(t.dailyCustomFolderId || t.examConfig?.dailyCustomFolderId || '').trim();
              if (!subFolderIds.has(cfId)) return t;
              return {
                ...t,
                dailySubCategory: rootCandidate,
                ...(t.examConfig ? { examConfig: { ...t.examConfig, dailySubCategory: rootCandidate } } : {})
              };
            });
          }
        }
        if (prevFolderName && prevFolderName !== name && Array.isArray(store.notifications)) {
          store.notifications = store.notifications.map(n => {
            if (!n || (!String(n.title || '').includes(prevFolderName) && !String(n.message || '').includes(prevFolderName))) {
              return n;
            }
            return {
              ...n,
              title: replaceTextTokenAll(n.title, prevFolderName, name),
              message: replaceTextTokenAll(n.message, prevFolderName, name)
            };
          });
        }
      } else {
        const newId = incomingId || `df_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        store.dailyCustomFolders.push({
          id: newId,
          tabKey,
          parentId: rawParentId === newId ? '' : rawParentId,
          name,
          createdAt: Date.now()
        });
      }
      changed = true;
      break;
    }

    case 'DELETE_DAILY_FOLDER': {
      const targetId = String(payload?.id || '').trim();
      if (!targetId || !Array.isArray(store.dailyCustomFolders)) break;
      const target = store.dailyCustomFolders.find(f => f?.id === targetId);
      if (!target) break;
      const fallbackParent = String(target.parentId || '').trim();
      const parentIsCustom = store.dailyCustomFolders.some(f => f?.id === fallbackParent);
      store.dailyCustomFolders = store.dailyCustomFolders
        .filter(f => f?.id !== targetId)
        .map(f => (f?.parentId === targetId ? { ...f, parentId: fallbackParent } : f));
      store.tests = (store.tests || []).map(t => {
        if (!t) return t;
        const curCustom = String(t.dailyCustomFolderId || t.examConfig?.dailyCustomFolderId || '').trim();
        if (curCustom !== targetId) return t;
        const nextCustom = parentIsCustom ? fallbackParent : '';
        return {
          ...t,
          dailyCustomFolderId: nextCustom,
          ...(t.examConfig ? { examConfig: { ...t.examConfig, dailyCustomFolderId: nextCustom } } : {})
        };
      });
      changed = true;
      break;
    }

    case 'MOVE_TESTS_TO_DAILY_FOLDER': {
      const rawIds = Array.isArray(payload?.testIds) ? payload.testIds : [];
      const idSet = new Set(rawIds.map(id => String(id || '').trim()).filter(Boolean));
      if (idSet.size === 0) break;
      const nextCustomFolderId = String(payload?.customFolderId || '').trim().slice(0, 80);
      const nextSubCategory = String(payload?.subCategory || '').trim().slice(0, 80);
      store.tests = (store.tests || []).map(t => {
        if (!t || !idSet.has(t.id)) return t;
        changed = true;
        return {
          ...t,
          dailyCustomFolderId: nextCustomFolderId,
          ...(nextSubCategory ? { dailySubCategory: nextSubCategory } : {}),
          ...(t.examConfig
            ? {
                examConfig: {
                  ...t.examConfig,
                  dailyCustomFolderId: nextCustomFolderId,
                  ...(nextSubCategory ? { dailySubCategory: nextSubCategory } : {})
                }
              }
            : {})
        };
      });
      break;
    }

    case 'RENAME_DAILY_FOLDER': {
      const folderId = String(payload?.folderId || '').trim().slice(0, 80);
      if (folderId) {
        const nextLabel = String(payload?.label || '').trim().slice(0, 100);
        if (!store.dailyFolderLabels || typeof store.dailyFolderLabels !== 'object') {
          store.dailyFolderLabels = {};
        }
        const prevLabel = String(store.dailyFolderLabels[folderId] || '').trim();
        if (nextLabel) {
          store.dailyFolderLabels[folderId] = nextLabel;
        } else {
          delete store.dailyFolderLabels[folderId];
        }
        if (prevLabel && nextLabel && prevLabel !== nextLabel && Array.isArray(store.notifications)) {
          store.notifications = store.notifications.map(n => {
            if (!n || (!String(n.title || '').includes(prevLabel) && !String(n.message || '').includes(prevLabel))) {
              return n;
            }
            return {
              ...n,
              title: replaceTextTokenAll(n.title, prevLabel, nextLabel),
              message: replaceTextTokenAll(n.message, prevLabel, nextLabel)
            };
          });
        }
        changed = true;
        break;
      }

      const subCategory = String(payload?.subCategory || '').trim();
      const oldFolderName = String(payload?.oldFolderName || '').trim();
      const newFolderName = String(payload?.newFolderName || '').trim().slice(0, 100);
      const targetIdsSet = new Set(
        (Array.isArray(payload?.testIds) ? payload.testIds : []).map(id => String(id || '').trim()).filter(Boolean)
      );
      if (subCategory || targetIdsSet.size > 0) {
        const oldNorm = oldFolderName.normalize('NFKC').toLocaleLowerCase();
        store.tests = (store.tests || []).map(t => {
          if (!t) return t;
          const cfg = t.examConfig || {};
          const matchesId = targetIdsSet.size > 0 && targetIdsSet.has(t.id);
          const curFolder = String(cfg.dailyFolderName || '').trim();
          const matchesSubAndName =
            Boolean(subCategory) &&
            String(cfg.dailySubCategory || '') === subCategory &&
            curFolder.normalize('NFKC').toLocaleLowerCase() === oldNorm;
          if (!matchesId && !matchesSubAndName) return t;
          changed = true;
          return {
            ...t,
            examConfig: {
              ...cfg,
              dailyFolderName: newFolderName
            }
          };
        });
      }
      break;
    }

    case 'SET_AI_CONFIG': {
      const nextKey = sanitizeServerGeminiKey(payload.geminiApiKey ?? '');
      const prevKey = String(store.aiConfig?.geminiApiKey || '');
      if (nextKey !== prevKey) {
        store.aiConfig = { ...(store.aiConfig || {}), geminiApiKey: nextKey };
        changed = true;
      }
      break;
    }

    case 'SUBMIT_ADMIN_FEEDBACK': {
      const content = String(payload?.content || '').trim().slice(0, 2000);
      if (!content || !viewer?.username) break;
      const nowMs = Date.now();
      const nowLabel = new Date(nowMs).toLocaleString('vi-VN');
      const category = ['feature', 'bug', 'ui', 'other'].includes(payload?.category) ? payload.category : 'feature';
      const authorRole = viewer.isSuperAdmin ? 'superadmin' : (viewer.role === 'teacher' ? 'teacher' : 'student');
      const isStaffAuthor = Boolean(viewer.isSuperAdmin || viewer.role === 'teacher');
      const fbId = `fb_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
      const initMsg = {
        id: `fbm_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        senderUsername: viewer.username,
        senderName: viewer.name || viewer.username,
        senderRole: authorRole,
        isAdmin: isStaffAuthor,
        text: content,
        createdAt: nowLabel,
        timestamp: nowMs
      };
      const item = {
        id: fbId,
        authorUsername: viewer.username,
        authorName: viewer.name || viewer.username,
        authorRole,
        category,
        content,
        isPrivate: Boolean(payload?.isPrivate),
        createdAt: nowLabel,
        createdAtMs: nowMs,
        status: 'new',
        adminReply: '',
        repliedAt: '',
        messages: [initMsg],
        unreadByAdmin: !viewer.isSuperAdmin,
        unreadByAuthor: false,
        lastMessageAt: nowMs,
        lastMessagePreview: content.slice(0, 140)
      };
      const prevList = Array.isArray(store.adminFeedbacks) ? store.adminFeedbacks : [];
      store.adminFeedbacks = [item, ...prevList].slice(0, 300);

      // Two-way notification: notify Admin (and Teachers if public) when student/user submits new feedback
      if (!viewer.isSuperAdmin) {
        const staffTargets = [SUPER_ADMIN_USERNAME];
        if (!item.isPrivate) {
          Object.entries(store.users || {}).forEach(([uname, u]) => {
            if (u?.role === 'teacher' && uname !== viewer.username && !staffTargets.includes(uname)) {
              staffTargets.push(uname);
            }
          });
        }
        appendStoreNotification(
          store,
          {
            title: `💬 Góp ý mới từ ${item.authorName}`,
            message: content.slice(0, 220),
            type: 'feedback',
            feedbackId: fbId,
            targetUsernames: staffTargets,
            createdBy: viewer.username,
            createdByName: item.authorName
          },
          viewer
        );
        const activeNotifier = store?._notifier || telegramNotifier;
        if (typeof activeNotifier?.notifyStudentFeedback === 'function') {
          Promise.resolve(
            activeNotifier.notifyStudentFeedback({
              displayName: item.authorName,
              username: viewer.username,
              category,
              isPrivate: item.isPrivate,
              content,
              isReply: false,
              feedbackId: fbId
            })
          ).catch(() => {});
        }
      }
      changed = true;
      break;
    }

    case 'REPLY_ADMIN_FEEDBACK': {
      const fbId = String(payload?.feedbackId || '').trim();
      const text = String(payload?.text || payload?.message || '').trim().slice(0, 2000);
      if (!fbId || !text || !viewer?.username || !Array.isArray(store.adminFeedbacks)) break;
      const idx = store.adminFeedbacks.findIndex(f => f?.id === fbId);
      if (idx < 0) break;
      const prevFb = normalizeFeedbackItem(store.adminFeedbacks[idx]);
      if (!prevFb) break;

      const nowMs = Date.now();
      const nowLabel = new Date(nowMs).toLocaleString('vi-VN');
      const isStaffSender = Boolean(viewer.isSuperAdmin || viewer.role === 'teacher');
      const senderRole = viewer.isSuperAdmin ? 'superadmin' : (viewer.role === 'teacher' ? 'teacher' : 'student');
      const senderName = viewer.name || viewer.username;
      const newMsg = {
        id: `fbm_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        senderUsername: viewer.username,
        senderName,
        senderRole,
        isAdmin: isStaffSender,
        text,
        createdAt: nowLabel,
        timestamp: nowMs
      };
      const nextMessages = [...(prevFb.messages || []), newMsg].slice(-100);
      const isFromAuthor = viewer.username === prevFb.authorUsername && !isStaffSender;

      const updatedFb = {
        ...prevFb,
        messages: nextMessages,
        adminReply: isStaffSender ? text : (prevFb.adminReply || ''),
        repliedAt: isStaffSender ? nowLabel : (prevFb.repliedAt || ''),
        unreadByAdmin: isFromAuthor ? true : false,
        unreadByAuthor: isStaffSender && prevFb.authorUsername !== viewer.username ? true : false,
        lastMessageAt: nowMs,
        lastMessagePreview: text.slice(0, 140)
      };
      store.adminFeedbacks = [
        ...store.adminFeedbacks.slice(0, idx),
        updatedFb,
        ...store.adminFeedbacks.slice(idx + 1)
      ];

      // Two-way notification dispatch
      if (isStaffSender && prevFb.authorUsername && prevFb.authorUsername !== viewer.username) {
        appendStoreNotification(
          store,
          {
            title: `💬 Phản hồi góp ý từ ${viewer.isSuperAdmin ? 'Quản Trị Hệ Thống' : senderName}`,
            message: text.slice(0, 220),
            type: 'feedback',
            feedbackId: fbId,
            targetUsernames: [prevFb.authorUsername],
            createdBy: viewer.username,
            createdByName: senderName
          },
          viewer
        );
      } else if (!viewer.isSuperAdmin) {
        const staffTargets = [SUPER_ADMIN_USERNAME];
        if (!prevFb.isPrivate) {
          Object.entries(store.users || {}).forEach(([uname, u]) => {
            if (u?.role === 'teacher' && uname !== viewer.username && !staffTargets.includes(uname)) {
              staffTargets.push(uname);
            }
          });
        }
        appendStoreNotification(
          store,
          {
            title: `💬 Tin nhắn góp ý mới từ ${senderName}`,
            message: text.slice(0, 220),
            type: 'feedback',
            feedbackId: fbId,
            targetUsernames: staffTargets,
            createdBy: viewer.username,
            createdByName: senderName
          },
          viewer
        );
        const activeNotifier = store?._notifier || telegramNotifier;
        if (typeof activeNotifier?.notifyStudentFeedback === 'function') {
          Promise.resolve(
            activeNotifier.notifyStudentFeedback({
              displayName: senderName,
              username: viewer.username,
              category: prevFb.category || 'feature',
              isPrivate: Boolean(prevFb.isPrivate),
              content: text,
              isReply: true,
              topicPreview: String(prevFb.content || '').slice(0, 140),
              feedbackId: fbId
            })
          ).catch(() => {});
        }
      }
      changed = true;
      break;
    }

    case 'MARK_FEEDBACK_READ': {
      const fbId = String(payload?.feedbackId || '').trim();
      if (!fbId || !viewer?.username || !Array.isArray(store.adminFeedbacks)) break;
      const idx = store.adminFeedbacks.findIndex(f => f?.id === fbId);
      if (idx < 0) break;
      const prevFb = normalizeFeedbackItem(store.adminFeedbacks[idx]);
      if (!prevFb) break;
      const isStaffViewer = Boolean(viewer.isSuperAdmin || viewer.role === 'teacher');
      const nextUnreadByAdmin = isStaffViewer ? false : prevFb.unreadByAdmin;
      const nextUnreadByAuthor = viewer.username === prevFb.authorUsername ? false : prevFb.unreadByAuthor;
      if (nextUnreadByAdmin !== prevFb.unreadByAdmin || nextUnreadByAuthor !== prevFb.unreadByAuthor) {
        store.adminFeedbacks = [
          ...store.adminFeedbacks.slice(0, idx),
          {
            ...prevFb,
            unreadByAdmin: nextUnreadByAdmin,
            unreadByAuthor: nextUnreadByAuthor
          },
          ...store.adminFeedbacks.slice(idx + 1)
        ];
        changed = true;
      }
      break;
    }

    case 'UPDATE_ADMIN_FEEDBACK': {
      const fbId = String(payload?.feedbackId || '').trim();
      if (!fbId || !Array.isArray(store.adminFeedbacks)) break;
      const idx = store.adminFeedbacks.findIndex(f => f?.id === fbId);
      if (idx < 0) break;
      const prevFb = normalizeFeedbackItem(store.adminFeedbacks[idx]);
      if (!prevFb) break;
      const nowMs = Date.now();
      const nowLabel = new Date(nowMs).toLocaleString('vi-VN');
      const nextStatus = ['new', 'planned', 'done'].includes(payload?.status) ? payload.status : prevFb.status;
      const hasReplyField = typeof payload?.adminReply === 'string';
      const nextReply = hasReplyField ? payload.adminReply.trim().slice(0, 2000) : (prevFb.adminReply || '');
      const replyChanged = Boolean(hasReplyField && nextReply && nextReply !== (prevFb.adminReply || ''));
      const nextMessages = [...(prevFb.messages || [])];
      if (replyChanged) {
        nextMessages.push({
          id: `fbm_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
          senderUsername: viewer?.username || SUPER_ADMIN_USERNAME,
          senderName: viewer?.name || 'Quản Trị Hệ Thống',
          senderRole: viewer?.isSuperAdmin ? 'superadmin' : 'teacher',
          isAdmin: true,
          text: nextReply,
          createdAt: nowLabel,
          timestamp: nowMs
        });
      }
      const updatedFb = {
        ...prevFb,
        status: nextStatus,
        adminReply: nextReply,
        repliedAt: replyChanged ? nowLabel : (prevFb.repliedAt || ''),
        messages: nextMessages.slice(-100),
        unreadByAdmin: false,
        unreadByAuthor: replyChanged ? true : prevFb.unreadByAuthor,
        lastMessageAt: replyChanged ? nowMs : prevFb.lastMessageAt,
        lastMessagePreview: replyChanged ? nextReply.slice(0, 140) : prevFb.lastMessagePreview
      };
      store.adminFeedbacks = [
        ...store.adminFeedbacks.slice(0, idx),
        updatedFb,
        ...store.adminFeedbacks.slice(idx + 1)
      ];
      if (replyChanged && prevFb.authorUsername && prevFb.authorUsername !== viewer?.username) {
        appendStoreNotification(
          store,
          {
            title: `💬 Phản hồi góp ý từ ${viewer?.isSuperAdmin ? 'Quản Trị Hệ Thống' : (viewer?.name || 'Giáo viên')}`,
            message: nextReply.slice(0, 220),
            type: 'feedback',
            feedbackId: fbId,
            targetUsernames: [prevFb.authorUsername],
            createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
            createdByName: viewer?.name || 'Quản Trị Hệ Thống'
          },
          viewer
        );
      }
      changed = true;
      break;
    }

    case 'DELETE_ADMIN_FEEDBACK': {
      const fbId = String(payload?.feedbackId || '').trim();
      if (!fbId || !Array.isArray(store.adminFeedbacks)) break;
      const filtered = store.adminFeedbacks.filter(f => f?.id !== fbId);
      if (filtered.length !== store.adminFeedbacks.length) {
        store.adminFeedbacks = filtered;
        changed = true;
      }
      break;
    }

    case 'APPROVE_LOBBY_PLAYER': {
      const cleanPin = String(payload?.pin || '').trim();
      const base = cleanPin && store.rooms?.[cleanPin] ? normalizeServerRoom(store.rooms[cleanPin], cleanPin) : null;
      if (!base) break;
      const approveAll = Boolean(payload?.approveAll);
      const targetUname = String(payload?.username || '').trim();
      const nextApproved = payload?.approved !== false;
      const nextLobby = { ...(base.lobbyPlayers || {}) };
      if (approveAll) {
        Object.keys(nextLobby).forEach(uname => {
          if (nextLobby[uname] && nextLobby[uname].role !== 'teacher') {
            nextLobby[uname] = { ...nextLobby[uname], approved: nextApproved, ready: nextApproved ? true : nextLobby[uname].ready };
          }
        });
      } else if (targetUname) {
        const matchedLobbyKey =
          (nextLobby[targetUname] && targetUname) ||
          Object.keys(nextLobby).find(k => k.toLowerCase() === targetUname.toLowerCase()) ||
          '';
        if (matchedLobbyKey && nextLobby[matchedLobbyKey]) {
          nextLobby[matchedLobbyKey] = {
            ...nextLobby[matchedLobbyKey],
            approved: nextApproved,
            ready: nextApproved ? true : nextLobby[matchedLobbyKey].ready
          };
        }
      }
      base.lobbyPlayers = nextLobby;
      store.rooms[cleanPin] = base;
      changed = true;
      break;
    }

    case 'SUBMIT_PRACTICE_GAME_SCORE': {
      if (!viewer?.username) break;
      const isViewerSuperAdmin = Boolean(viewer.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      const isViewerTeacher = viewer.role === 'teacher';
      const matchId = String(payload?.matchId || '').trim().slice(0, 80);
      if (matchId && payload?.gameCompleted) {
        if (!(store._processedGameMatchIds instanceof Set)) {
          store._processedGameMatchIds = new Set();
        }
        const dedupKey = `${viewer.username.toLowerCase()}:${matchId}`;
        if (store._processedGameMatchIds.has(dedupKey)) {
          break;
        }
        if (store._processedGameMatchIds.size >= 1000) {
          const firstKey = store._processedGameMatchIds.values().next().value;
          if (firstKey) store._processedGameMatchIds.delete(firstKey);
        }
        store._processedGameMatchIds.add(dedupKey);
      }
      const topicId = String(payload?.topicId || 'core').trim().slice(0, 60);
      const topicLabel = String(payload?.topicLabel || 'IELTS Core').trim().slice(0, 80);
      const mode = String(payload?.mode || 'full_4').trim().slice(0, 32);
      const gameType = payload?.gameType === 'knight_rpg' || mode.startsWith('knight') ? 'knight_rpg' : 'space_shooter';
      const PROFILE_SYNC_ONLY_MODES = new Set(['knight_gacha_sync', 'knight_equip_sync', 'knight_admin_reset']);
      const isProfileOnlySync = !payload?.gameCompleted && PROFILE_SYNC_ONLY_MODES.has(mode);
      const totalCount = Math.max(1, Math.min(2000, Math.round(Number(payload?.totalCount) || 1)));
      const passedCount = Math.max(0, Math.min(totalCount, Math.round(Number(payload?.passedCount) || 0)));
      const rawSubmittedScore = Math.max(0, Math.min(MAX_GAME_SCORE_CEILING, Math.round(Number(payload?.score) || 0)));
      // Combo-aware upper bound: supports legitimate high-combo multi-stage runs (600k+ / 1M+ on large word banks) without truncating real scores
      const comboAwareCap =
        passedCount <= 0
          ? 0
          : Math.min(MAX_GAME_SCORE_CEILING, passedCount * 2200 + passedCount * (passedCount + 1) * 30 + 10_000);
      const plausibleCap = isViewerSuperAdmin ? MAX_GAME_SCORE_CEILING : comboAwareCap;
      const cleanScore = isProfileOnlySync ? 0 : Math.min(rawSubmittedScore, plausibleCap);
      const accuracyPct = Math.min(100, Math.max(0, Math.round((passedCount / totalCount) * 100)));
      const nowMs = Date.now();
      const canonicalUserKey = findUserKeyInStore(store, viewer.username) || viewer.username;
      const canonicalUsername = store.users?.[canonicalUserKey]?.username || viewer.username;
      if (payload?.knightRpgProfile && typeof payload.knightRpgProfile === 'object') {
        if (store.users?.[canonicalUserKey]) {
          const prevUserRec = store.users[canonicalUserKey];
          const updatedRpgProfile = sanitizeClientKnightRpgUpdate(
            prevUserRec.knightRpgProfile,
            payload.knightRpgProfile,
            prevUserRec,
            {
              isSuperAdmin: isViewerSuperAdmin,
              isTeacher: isViewerTeacher,
              allowMatchLoot: Boolean(payload?.gameCompleted),
              allowGoldGain: isViewerTeacher
            }
          );
          if (gameType === 'knight_rpg' && cleanScore > 0) {
            const { weekKey: curWeekKey } = getVietnamMondayWeekState(nowMs);
            const prevWeekBest =
              updatedRpgProfile.bestScoreWeekKey === curWeekKey
                ? Math.max(0, Math.floor(Number(updatedRpgProfile.bestScore) || 0))
                : 0;
            updatedRpgProfile.bestScore = Math.max(prevWeekBest, cleanScore);
            updatedRpgProfile.allTimeBestScore = Math.max(
              Math.floor(Number(updatedRpgProfile.allTimeBestScore) || 0),
              updatedRpgProfile.bestScore
            );
            updatedRpgProfile.bestScoreWeekKey = curWeekKey;
          }
          store.users[canonicalUserKey] = {
            ...prevUserRec,
            knightRpgProfile: updatedRpgProfile
          };
          syncEquippedSkinToPvpLeaderboard(
            store,
            prevUserRec.username || canonicalUserKey,
            updatedRpgProfile.equippedSkin || 'knight_arthur'
          );
          changed = true;
        }
      }
      if (!isProfileOnlySync && cleanScore > 0) {
        const list = (Array.isArray(store.gamePracticeLeaderboard) ? store.gamePracticeLeaderboard : []).filter(
          e => e && !PROFILE_SYNC_ONLY_MODES.has(String(e.mode || ''))
        );
        const canonicalLower = String(canonicalUsername || '').trim().toLowerCase();
        const existingIdx = list.findIndex(
          e =>
            String(e.username || '').trim().toLowerCase() === canonicalLower &&
            e.topicId === topicId &&
            e.mode === mode &&
            (e.gameType || 'space_shooter') === gameType
        );
        const bestScore = existingIdx >= 0 ? Math.max(Number(list[existingIdx].score) || 0, cleanScore) : cleanScore;
        const bestAccuracy = existingIdx >= 0
          ? (cleanScore >= (Number(list[existingIdx].score) || 0) ? accuracyPct : list[existingIdx].accuracyPct)
          : accuracyPct;
        const nextEntry = {
          id: existingIdx >= 0 ? list[existingIdx].id : `gpr_${canonicalUsername}_${gameType}_${topicId}_${mode}`,
          username: canonicalUsername,
          name: store.users?.[canonicalUserKey]?.name || viewer.name || canonicalUsername,
          gameType,
          topicId,
          topicLabel,
          mode,
          score: bestScore,
          lastScore: cleanScore,
          passedCount,
          totalCount,
          accuracyPct: bestAccuracy,
          runsCount: existingIdx >= 0 ? (Number(list[existingIdx].runsCount) || 1) + 1 : 1,
          updatedAt: new Date(nowMs).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }),
          updatedAtMs: nowMs
        };
        if (existingIdx >= 0) list[existingIdx] = nextEntry;
        else list.push(nextEntry);
        const sortDesc = (a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || (Number(b.updatedAtMs) || 0) - (Number(a.updatedAtMs) || 0);
        const knightEntries = list
          .filter(e => e.gameType === 'knight_rpg' || String(e.mode || '').toLowerCase().startsWith('knight'))
          .sort(sortDesc)
          .slice(0, 200);
        const spaceEntries = list
          .filter(e => !(e.gameType === 'knight_rpg' || String(e.mode || '').toLowerCase().startsWith('knight')))
          .sort(sortDesc)
          .slice(0, 200);
        store.gamePracticeLeaderboard = [...knightEntries, ...spaceEntries].sort(sortDesc);
        if (store.users?.[canonicalUserKey]) {
          const prevURec = store.users[canonicalUserKey];
          const isPerfRun = Boolean(payload?.gameCompleted && totalCount >= 4 && passedCount >= totalCount);
          const nextUserPatch = {
            ...prevURec,
            allTimeBestGameScore: Math.max(
              Math.floor(Number(prevURec.allTimeBestGameScore) || 0),
              cleanScore
            ),
            hasAllTimeGamePerfectRun: Boolean(prevURec.hasAllTimeGamePerfectRun || isPerfRun)
          };
          if (gameType === 'knight_rpg') {
            const { weekKey: curWeekKey } = getVietnamMondayWeekState(nowMs);
            const normPrevRpg = normalizeKnightRpgProfile(prevURec.knightRpgProfile || {}, nowMs, {
              unlockAllHeroes: isViewerSuperAdmin || isAdminUnlockAllHeroesUser(canonicalUsername, prevURec)
            });
            normPrevRpg.bestScore = Math.max(Number(normPrevRpg.bestScore) || 0, cleanScore);
            normPrevRpg.allTimeBestScore = Math.max(Number(normPrevRpg.allTimeBestScore) || 0, normPrevRpg.bestScore);
            normPrevRpg.bestScoreWeekKey = curWeekKey;
            nextUserPatch.knightRpgProfile = normPrevRpg;
          }
          store.users[canonicalUserKey] = nextUserPatch;
        }
        changed = true;
      }
      if (payload?.gameCompleted) {
        if (grantFirstGameStarterGiftIfEligible(store, viewer.username)) {
          changed = true;
        }
        // Chinh Chiến completion recovers +1 PvP reputation (requires >= 4 kills / Stage 1 cleared; capped at +5/day VN UTC+7, max 10)
        if (gameType === 'knight_rpg' && passedCount >= 4) {
          const uKeyRep = findUserKeyInStore(store, viewer.username) || viewer.username;
          const uRecRep = store.users?.[uKeyRep];
          if (uRecRep && !uRecRep.isGuest) {
            const vnTodayKey = getVietnamDateKey(nowMs);
            const recRes = applyCampaignReputationRecovery(uRecRep.knightPvpProfile || {}, vnTodayKey);
            if (recRes.recovered > 0) {
              store.users[uKeyRep] = {
                ...uRecRep,
                knightPvpProfile: recRes.nextProfile
              };
              changed = true;
            }
          }
        }
      }
      break;
    }

    case 'KNIGHT_EXCHANGE_GOLD_FOR_WISHES': {
      const nowMs = Date.now();
      const count = Math.floor(Number(payload?.count) || 0);
      if (!Number.isFinite(count) || count < 1 || count > 50) break;
      const uKey = findUserKeyInStore(store, viewer.username);
      const userRec = uKey ? store.users?.[uKey] : null;
      if (!uKey || !userRec || userRec.isGuest) break;
      const unlockAll = Boolean(
        (viewer?.isSuperAdmin && viewer?.username === SUPER_ADMIN_USERNAME) ||
        isAdminUnlockAllHeroesUser(userRec.username || uKey, userRec)
      );
      const prevRpg = normalizeKnightRpgProfile(userRec.knightRpgProfile || {}, nowMs, { unlockAllHeroes: unlockAll });
      const costGold = count * KNIGHT_GACHA_GOLD_SINGLE;
      if ((Number(prevRpg.gold) || 0) < costGold) break;
      store.users[uKey] = {
        ...userRec,
        knightRpgProfile: {
          ...prevRpg,
          gold: Math.max(0, (Number(prevRpg.gold) || 0) - costGold),
          wishes: Math.max(0, (Number(prevRpg.wishes) || 0) + count)
        }
      };
      changed = true;
      break;
    }

    case 'KNIGHT_PVP_FIND_MATCH': {
      const nowMs = Date.now();
      pruneStaleKnightPvpRuntime(store, nowMs);
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer?.username === SUPER_ADMIN_USERNAME);
      if (payload?.equippedSkin) {
        syncUserEquippedHeroForPvp(store, viewer.username, payload.equippedSkin, isViewerSuperAdmin);
      }
      if (ensureQuarterlyPvpSeasonReset(store, nowMs)) {
        changed = true;
      }
      const vKey = findUserKeyInStore(store, viewer.username) || viewer.username;
      const viewerRec = store.users?.[vKey] || viewer;
      const vLower = String(viewer.username).toLowerCase();
      const topicId = String(payload?.topicId || 'core').trim().slice(0, 60) || 'core';
      const topicLabel = String(payload?.topicLabel || 'IELTS Core Academic').trim().slice(0, 100) || 'IELTS Core Academic';
      const forceTie22Test = Boolean(isViewerSuperAdmin && payload?.forceTie22Test);

      // Clear any finished/cancelled old match for this viewer; if already in an active match, keep it (never overwrite with NPC!)
      let existingActiveMatch = null;
      for (const [mId, m] of store._knightPvpMatches.entries()) {
        const isMine =
          String(m?.p1?.username || '').toLowerCase() === vLower ||
          (!m?.p2?.isNpc && String(m?.p2?.username || '').toLowerCase() === vLower);
        if (!isMine) continue;
        if (m.status === 'FINISHED' || m.status === 'CANCELLED') {
          store._knightPvpMatches.delete(mId);
        } else if (m.status === 'READY_CHECK' || m.status === 'TOPIC_BAN' || m.status === 'PLAYING') {
          existingActiveMatch = m;
        }
      }
      if (existingActiveMatch) {
        store._knightPvpQueue.delete(vLower);
        if (existingActiveMatch.status === 'READY_CHECK') {
          advanceKnightPvpReadyCheckOnMatch(store, existingActiveMatch, nowMs);
        }
        break;
      }

      // Check if another real player is waiting in the matchmaking queue
      let matchedOther = null;
      if (!forceTie22Test) {
        for (const [otherLower, q] of store._knightPvpQueue.entries()) {
          if (otherLower !== vLower && q && nowMs - (Number(q.queuedAt) || 0) <= 60_000) {
            matchedOther = q;
            break;
          }
        }
      }

      if (matchedOther) {
        store._knightPvpQueue.delete(String(matchedOther.username).toLowerCase());
        store._knightPvpQueue.delete(vLower);
        const otherKey = findUserKeyInStore(store, matchedOther.username) || matchedOther.username;
        const otherRec = store.users?.[otherKey] || { username: matchedOther.username, name: matchedOther.name };
        const matchId = `kpvpm_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
        const seed = `${matchId}:seed`;
        const demonPick = pickDemonRouletteSector(seed);
        store._knightPvpMatches.set(matchId, {
          id: matchId,
          mode: 'ranked_human',
          status: 'READY_CHECK',
          seed,
          topicId: matchedOther.topicId || topicId,
          topicLabel: matchedOther.topicLabel || topicLabel,
          createdAt: nowMs,
          updatedAtMs: nowMs,
          readyDeadlineMs: nowMs + KNIGHT_PVP_READY_CHECK_SEC * 1000,
          round: 1,
          maxRounds: KNIGHT_PVP_TOTAL_ROUNDS,
          questionIdx: 0,
          tiebreakerTriggered: false,
          demonSectorIdx: demonPick.sectorIndex,
          demonRoundType: demonPick.sector.roundType,
          p1: buildFighterSlotFromUser(otherRec, matchedOther.username, store),
          p2: buildFighterSlotFromUser(viewerRec, viewer.username, store),
          roundHistory: [],
          winnerSlot: '',
          finishReason: '',
          rewards: {}
        });
        changed = true;
        break;
      }

      if (payload?.spawnNpcNow) {
        store._knightPvpQueue.delete(vLower);
        const p1Slot = buildFighterSlotFromUser(viewerRec, viewer.username, store);
        const npcMeta = pickScaledNpcForRp(p1Slot.rp, nowMs + vLower.length * 17);
        const matchId = `kpvpm_npc_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
        const seed = `${matchId}:seed`;
        const demonPick = pickDemonRouletteSector(seed);
        const fastTimersNpc = process.env.KNIGHT_PVP_TEST_FAST_TIMERS === '1';
        const npcAcceptDelayMs = fastTimersNpc ? 200 : 3800 + (nowMs % 500);
        store._knightPvpMatches.set(matchId, {
          id: matchId,
          mode: 'ranked_npc',
          status: 'READY_CHECK',
          seed,
          topicId,
          topicLabel,
          forceTie22Test,
          createdAt: nowMs,
          updatedAtMs: nowMs,
          readyDeadlineMs: nowMs + KNIGHT_PVP_READY_CHECK_SEC * 1000,
          npcAcceptAtMs: nowMs + npcAcceptDelayMs,
          round: forceTie22Test ? 5 : 1,
          maxRounds: KNIGHT_PVP_TOTAL_ROUNDS,
          questionIdx: 0,
          tiebreakerTriggered: forceTie22Test,
          demonSectorIdx: demonPick.sectorIndex,
          demonRoundType: demonPick.sector.roundType,
          p1: {
            ...p1Slot,
            roundsWon: forceTie22Test ? 2 : 0
          },
          p2: {
            username: npcMeta.id,
            name: npcMeta.name,
            avatarUrl: '',
            isNpc: true,
            npcId: npcMeta.id,
            tierId: npcMeta.tierId,
            titleLabel: npcMeta.titleLabel,
            rp: npcMeta.rpDisplay,
            skinId: npcMeta.skinId,
            weaponId: npcMeta.weaponId,
            minDelayMs: npcMeta.minDelayMs,
            maxDelayMs: npcMeta.maxDelayMs,
            accuracy: npcMeta.accuracy,
            typingCps: npcMeta.typingCps,
            accepted: false,
            lives: KNIGHT_PVP_LIVES_PER_ROUND,
            roundsWon: forceTie22Test ? 2 : 0,
            hits: 0,
            freezes: 0,
            frozenUntilMs: 0
          },
          roundHistory: forceTie22Test
            ? [
                { round: 1, winner: 'p1' },
                { round: 2, winner: 'p2' },
                { round: 3, winner: 'p1' },
                { round: 4, winner: 'p2' }
              ]
            : [],
          winnerSlot: '',
          finishReason: '',
          rewards: {}
        });
        changed = true;
        break;
      }

      store._knightPvpQueue.set(vLower, {
        username: viewer.username,
        name: viewerRec.name || viewer.username,
        topicId,
        topicLabel,
        queuedAt: store._knightPvpQueue.get(vLower)?.queuedAt || nowMs
      });
      changed = true;
      break;
    }

    case 'KNIGHT_PVP_CANCEL_QUEUE': {
      const nowMs = Date.now();
      ensureKnightPvpMaps(store);
      const vLower = String(viewer.username).toLowerCase();
      store._knightPvpQueue.delete(vLower);
      for (const [mId, m] of store._knightPvpMatches.entries()) {
        const isMine =
          String(m?.p1?.username || '').toLowerCase() === vLower ||
          (!m?.p2?.isNpc && String(m?.p2?.username || '').toLowerCase() === vLower);
        if (isMine && m.status === 'READY_CHECK') {
          m.status = 'CANCELLED';
          m.finishReason = 'Đã hủy tìm trận.';
          m.updatedAtMs = nowMs;
          if (m.mode === 'ranked_npc') store._knightPvpMatches.delete(mId);
        }
      }
      changed = true;
      break;
    }

    case 'KNIGHT_PVP_CREATE_ROOM': {
      const nowMs = Date.now();
      pruneStaleKnightPvpRuntime(store, nowMs);
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer?.username === SUPER_ADMIN_USERNAME);
      if (payload?.equippedSkin) {
        syncUserEquippedHeroForPvp(store, viewer.username, payload.equippedSkin, isViewerSuperAdmin);
      }
      const vLower = String(viewer.username).toLowerCase();
      store._knightPvpQueue.delete(vLower);
      for (const [c, r] of store._knightPvpRooms.entries()) {
        if (String(r?.hostUsername || '').toLowerCase() === vLower) {
          store._knightPvpRooms.delete(c);
        }
      }
      let code = '';
      for (let tries = 0; tries < 20; tries += 1) {
        const cand = String(Math.floor(100000 + Math.random() * 900000));
        if (!store._knightPvpRooms.has(cand)) {
          code = cand;
          break;
        }
      }
      if (!code) code = String(Date.now()).slice(-6);
      const topicId = String(payload?.topicId || 'core').trim().slice(0, 60) || 'core';
      const topicLabel = String(payload?.topicLabel || 'IELTS Core Academic').trim().slice(0, 100) || 'IELTS Core Academic';
      store._knightPvpRooms.set(code, {
        code,
        mode: 'casual_room',
        hostUsername: viewer.username,
        hostName: viewer.name || viewer.username,
        guestUsername: '',
        guestName: '',
        topicId,
        topicLabel,
        matchId: '',
        createdAt: nowMs,
        updatedAtMs: nowMs
      });
      changed = true;
      break;
    }

    case 'KNIGHT_PVP_JOIN_ROOM': {
      const nowMs = Date.now();
      pruneStaleKnightPvpRuntime(store, nowMs);
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer?.username === SUPER_ADMIN_USERNAME);
      if (payload?.equippedSkin) {
        syncUserEquippedHeroForPvp(store, viewer.username, payload.equippedSkin, isViewerSuperAdmin);
      }
      const code = String(payload?.roomCode || '').trim().replace(/\D/g, '').slice(0, 6);
      const room = code ? store._knightPvpRooms.get(code) : null;
      if (!room || String(room.hostUsername || '').toLowerCase() === String(viewer.username).toLowerCase()) {
        break;
      }
      const hostKey = findUserKeyInStore(store, room.hostUsername) || room.hostUsername;
      const guestKey = findUserKeyInStore(store, viewer.username) || viewer.username;
      const hostRec = store.users?.[hostKey] || { username: room.hostUsername, name: room.hostName };
      const guestRec = store.users?.[guestKey] || viewer;
      const matchId = `kpvpm_room_${code}_${nowMs}`;
      const seed = `${matchId}:seed`;
      const demonPick = pickDemonRouletteSector(seed);
      room.guestUsername = viewer.username;
      room.guestName = viewer.name || viewer.username;
      room.matchId = matchId;
      room.updatedAtMs = nowMs;
      store._knightPvpMatches.set(matchId, {
        id: matchId,
        mode: 'casual_room',
        roomCode: code,
        status: 'READY_CHECK',
        seed,
        topicId: room.topicId || 'core',
        topicLabel: room.topicLabel || 'IELTS Core Academic',
        createdAt: nowMs,
        updatedAtMs: nowMs,
        readyDeadlineMs: nowMs + KNIGHT_PVP_READY_CHECK_SEC * 1000,
        round: 1,
        maxRounds: KNIGHT_PVP_TOTAL_ROUNDS,
        questionIdx: 0,
        tiebreakerTriggered: false,
        demonSectorIdx: demonPick.sectorIndex,
        demonRoundType: demonPick.sector.roundType,
        p1: buildFighterSlotFromUser(hostRec, room.hostUsername, store),
        p2: buildFighterSlotFromUser(guestRec, viewer.username, store),
        roundHistory: [],
        winnerSlot: '',
        finishReason: '',
        rewards: {}
      });
      changed = true;
      break;
    }

    case 'KNIGHT_PVP_LEAVE_ROOM': {
      const nowMs = Date.now();
      ensureKnightPvpMaps(store);
      const vLower = String(viewer.username).toLowerCase();
      store._knightPvpQueue.delete(vLower);
      for (const [code, r] of store._knightPvpRooms.entries()) {
        if (String(r?.hostUsername || '').toLowerCase() === vLower) {
          store._knightPvpRooms.delete(code);
        } else if (String(r?.guestUsername || '').toLowerCase() === vLower) {
          r.guestUsername = '';
          r.guestName = '';
          r.matchId = '';
          r.updatedAtMs = nowMs;
        }
      }
      for (const [mId, m] of store._knightPvpMatches.entries()) {
        const isP1 = String(m?.p1?.username || '').toLowerCase() === vLower;
        const isP2 = !m?.p2?.isNpc && String(m?.p2?.username || '').toLowerCase() === vLower;
        if (!isP1 && !isP2) continue;
        // Deduct -1 reputation when leaving an active PLAYING or TOPIC_BAN 1vs1 match!
        // Never penalize READY_CHECK, FINISHED, CANCELLED, or lobby/character edits.
        const prevMatchStatus = m.status;
        const isPenaltyPhase = prevMatchStatus === 'PLAYING' || prevMatchStatus === 'TOPIC_BAN';
        if (isPenaltyPhase && m.mode === 'ranked_human') {
          const winnerSlot = isP1 ? 'p2' : 'p1';
          const loserSlot = isP1 ? 'p1' : 'p2';
          m.status = 'FINISHED';
          m.winnerSlot = winnerSlot;
          m.finishReason =
            prevMatchStatus === 'TOPIC_BAN'
              ? `${viewer.name || viewer.username} đã bỏ trận lúc cấm chủ đề (-1 uy tín).`
              : `${viewer.name || viewer.username} đã rời trận giữa chừng (-1 uy tín).`;
          m.updatedAtMs = nowMs;
          m.rewards = {
            [winnerSlot]: settleKnightPvpRankedRewards(store, m[winnerSlot].username, {
              didWin: true,
              isDemonTiebreaker: Boolean(m.tiebreakerTriggered),
              opponentName: m[loserSlot].name,
              mode: 'ranked_human',
              nowMs
            }),
            [loserSlot]: settleKnightPvpRankedRewards(store, m[loserSlot].username, {
              didWin: false,
              isDemonTiebreaker: false,
              opponentName: m[winnerSlot].name,
              mode: 'ranked_human',
              nowMs,
              reputationPenalty: true
            })
          };
        } else if (isPenaltyPhase) {
          // Active ranked_npc or casual_room mid-match / topic-ban forfeit -> deduct -1 reputation
          const uKeyLeave = findUserKeyInStore(store, viewer.username);
          const uRecLeave = uKeyLeave ? store.users?.[uKeyLeave] : null;
          if (uKeyLeave && uRecLeave && !uRecLeave.isGuest) {
            const pen = applyPvpForfeitReputationPenalty(uRecLeave.knightPvpProfile || {});
            store.users[uKeyLeave] = {
              ...uRecLeave,
              knightPvpProfile: pen.nextProfile
            };
          }
          store._knightPvpMatches.delete(mId);
        } else {
          store._knightPvpMatches.delete(mId);
        }
      }
      changed = true;
      break;
    }

    case 'KNIGHT_PVP_ACCEPT_READY':
    case 'KNIGHT_PVP_DECLINE_READY': {
      const nowMs = Date.now();
      ensureKnightPvpMaps(store);
      const matchId = String(payload?.matchId || '');
      const m = matchId ? store._knightPvpMatches.get(matchId) : null;
      if (!m || m.status !== 'READY_CHECK') break;
      const vLower = String(viewer.username).toLowerCase();
      const mySlotKey =
        String(m.p1?.username || '').toLowerCase() === vLower
          ? 'p1'
          : !m.p2?.isNpc && String(m.p2?.username || '').toLowerCase() === vLower
          ? 'p2'
          : '';
      if (!mySlotKey) break;

      if (type === 'KNIGHT_PVP_DECLINE_READY') {
        m.status = 'CANCELLED';
        m.finishReason = `${viewer.name || viewer.username} đã từ chối giao đấu.`;
        m.updatedAtMs = nowMs;
        changed = true;
        break;
      }

      m[mySlotKey].accepted = true;
      m.updatedAtMs = nowMs;
      if (m.p2?.isNpc && !m.p2.accepted) {
        m.p2.accepted = true;
      }
      if (m.p1?.accepted && m.p2?.accepted) {
        startKnightPvpTopicBanOnMatch(store, m, nowMs);
      }
      changed = true;
      break;
    }

    case 'KNIGHT_PVP_BAN_TOPIC': {
      const nowMs = Date.now();
      ensureKnightPvpMaps(store);
      const matchId = String(payload?.matchId || '');
      const m = matchId ? store._knightPvpMatches.get(matchId) : null;
      if (!m || m.status !== 'TOPIC_BAN' || !m.topicDraft) break;
      const vLower = String(viewer.username).toLowerCase();
      const mySlotKey =
        String(m.p1?.username || '').toLowerCase() === vLower
          ? 'p1'
          : !m.p2?.isNpc && String(m.p2?.username || '').toLowerCase() === vLower
          ? 'p2'
          : '';
      if (!mySlotKey) break;

      const banTopicId = String(payload?.topicId || '').trim().slice(0, 80);
      const applied = applyKnightPvpBanChoice(m.topicDraft, mySlotKey, banTopicId, {
        seed: m.seed || m.id,
        nowMs,
        isNpcOpponent: Boolean(m.p2?.isNpc)
      });
      if (applied.changed) {
        m.topicDraft = applied.draft;
        if (applied.draft.selectedTopicId) {
          m.topicId = applied.draft.selectedTopicId;
          m.topicLabel = applied.draft.selectedTopicLabel || applied.draft.selectedTopicId;
        }
        if (applied.draft.phase === 'DONE') {
          m.status = 'PLAYING';
          m.startedAt = nowMs;
          m.roundReadyAtMs = nowMs + 2500;
          m.questionStartedAtMs = nowMs + 2500;
          m.p1.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p2.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p1.frozenUntilMs = 0;
          m.p2.frozenUntilMs = 0;
        }
        m.updatedAtMs = nowMs;
        changed = true;
      }
      break;
    }

    case 'KNIGHT_PVP_TICK_TOPIC_DRAFT': {
      const nowMs = Date.now();
      ensureKnightPvpMaps(store);
      const matchId = String(payload?.matchId || '');
      const m = matchId ? store._knightPvpMatches.get(matchId) : null;
      if (!m || (m.status !== 'TOPIC_BAN' && m.status !== 'READY_CHECK')) break;
      const vLower = String(viewer.username).toLowerCase();
      const isParticipant =
        String(m.p1?.username || '').toLowerCase() === vLower ||
        (!m.p2?.isNpc && String(m.p2?.username || '').toLowerCase() === vLower);
      if (!isParticipant) break;
      if (m.status === 'READY_CHECK') {
        if (advanceKnightPvpReadyCheckOnMatch(store, m, nowMs)) {
          changed = true;
        }
        break;
      }
      if (m.topicDraft && advanceKnightPvpTopicDraftOnMatch(m, nowMs)) {
        changed = true;
      }
      break;
    }

    case 'KNIGHT_PVP_SYNC_COMBAT': {
      const nowMs = Date.now();
      ensureKnightPvpMaps(store);
      const matchId = String(payload?.matchId || '');
      const m = matchId ? store._knightPvpMatches.get(matchId) : null;
      if (!m || m.status !== 'PLAYING') break;
      const vLower = String(viewer.username).toLowerCase();
      const mySlotKey =
        String(m.p1?.username || '').toLowerCase() === vLower
          ? 'p1'
          : !m.p2?.isNpc && String(m.p2?.username || '').toLowerCase() === vLower
          ? 'p2'
          : '';
      if (!mySlotKey) break;
      const oppSlotKey = mySlotKey === 'p1' ? 'p2' : 'p1';
      const event = String(payload?.event || '');

      // Persist monotonic NPC match progress on server so clearing sessionStorage + F5 cannot reset a losing NPC match
      if (m.mode === 'ranked_npc') {
        if (event !== 'NPC_PROGRESS' || mySlotKey !== 'p1') break;
        const prevRound = Math.max(1, Math.min(5, Math.floor(Number(m.round) || 1)));
        const incRound = Math.max(1, Math.min(5, Math.floor(Number(payload?.round) || prevRound)));
        const nextRound = Math.max(prevRound, incRound);
        const prevSpinSeq = Math.max(0, Math.floor(Number(m.tiebreakerSpinSeq) || 0));
        const incSpinSeq = Math.max(0, Math.min(20, Math.floor(Number(payload?.tiebreakerSpinSeq) || prevSpinSeq)));
        const nextSpinSeq = nextRound > prevRound ? incSpinSeq : Math.max(prevSpinSeq, incSpinSeq);
        const sameStage = nextRound === prevRound && nextSpinSeq === prevSpinSeq;

        const prevP1Lives = Math.max(0, Math.min(KNIGHT_PVP_LIVES_PER_ROUND, Math.floor(Number(m.p1.lives ?? KNIGHT_PVP_LIVES_PER_ROUND))));
        const incP1Lives = Math.max(0, Math.min(KNIGHT_PVP_LIVES_PER_ROUND, Math.floor(Number(payload?.p1Lives ?? prevP1Lives))));
        const incP2Lives = Math.max(0, Math.min(KNIGHT_PVP_LIVES_PER_ROUND, Math.floor(Number(payload?.p2Lives ?? (m.p2.lives ?? KNIGHT_PVP_LIVES_PER_ROUND)))));

        m.round = nextRound;
        m.tiebreakerSpinSeq = nextSpinSeq;
        m.p1.roundsWon = Math.max(Math.floor(Number(m.p1.roundsWon) || 0), Math.max(0, Math.min(4, Math.floor(Number(payload?.p1RoundsWon) || 0))));
        m.p2.roundsWon = Math.max(Math.floor(Number(m.p2.roundsWon) || 0), Math.max(0, Math.min(4, Math.floor(Number(payload?.p2RoundsWon) || 0))));
        m.p1.lives = sameStage ? Math.min(prevP1Lives, incP1Lives) : incP1Lives;
        m.p2.lives = incP2Lives;
        m.questionIdx = Math.max(0, Math.min(200, Math.floor(Number(payload?.questionIdx) || 0)));
        m.p1.hits = Math.max(Math.floor(Number(m.p1.hits) || 0), Math.max(0, Math.min(60, Math.floor(Number(payload?.totalCorrectHits) || 0))));
        if (nextRound >= 5 || (m.p1.roundsWon === 2 && m.p2.roundsWon === 2)) {
          m.tiebreakerTriggered = true;
        }
        if (payload?.demonSectorIdx !== undefined) {
          const sIdx = Math.max(0, Math.min(3, Math.floor(Number(payload.demonSectorIdx) || 0)));
          m.demonSectorIdx = sIdx;
          m.demonRoundType = [1, 2, 3, 4][sIdx] || 1;
        }
        m.p1.lastActionAtMs = nowMs;
        m.updatedAtMs = nowMs;
        changed = true;
        break;
      }

      m[mySlotKey].lastActionAtMs = nowMs;

      const advanceHumanPvpRound = (winnerSlotKey) => {
        const isDrawRound = winnerSlotKey === 'draw';
        if (!isDrawRound) {
          m[winnerSlotKey].roundsWon = (Number(m[winnerSlotKey].roundsWon) || 0) + 1;
        }
        m.roundHistory = [...(m.roundHistory || []), { round: m.round, winner: winnerSlotKey }];
        m.lastRoundKo = {
          round: m.round,
          winnerSlot: winnerSlotKey,
          atMs: nowMs
        };

        const clinchedEarlyWin = hasKnightPvpClinchedWin(m.p1.roundsWon, m.p2.roundsWon);
        if (m.round < 4 && !clinchedEarlyWin) {
          m.round += 1;
          m.questionIdx = 0;
          m.p1.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p2.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p1.frozenUntilMs = 0;
          m.p2.frozenUntilMs = 0;
          m.roundReadyAtMs = nowMs + 4000;
          m.questionStartedAtMs = nowMs + 4000;
        } else if (m.round === 4 && m.p1.roundsWon === m.p2.roundsWon) {
          m.round = 5;
          m.tiebreakerTriggered = true;
          m.tiebreakerStartedAtMs = nowMs;
          m.questionIdx = 0;
          m.p1.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p2.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p1.frozenUntilMs = 0;
          m.p2.frozenUntilMs = 0;
          m.roundReadyAtMs = nowMs + 6200;
          m.questionStartedAtMs = nowMs + 6200;
        } else if (m.round === 5 && isDrawRound) {
          const prevSectorIdx = Number(m.demonSectorIdx) || 0;
          const nextSectorIdx = (prevSectorIdx + 1 + Math.floor(Math.random() * 3)) % 4;
          m.demonSectorIdx = nextSectorIdx;
          m.demonRoundType = [1, 2, 3, 4][nextSectorIdx] || 1;
          m.tiebreakerSpinSeq = (Number(m.tiebreakerSpinSeq) || 0) + 1;
          m.questionIdx += 1;
          m.p1.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p2.lives = KNIGHT_PVP_LIVES_PER_ROUND;
          m.p1.frozenUntilMs = 0;
          m.p2.frozenUntilMs = 0;
          m.roundReadyAtMs = nowMs + 6200;
          m.questionStartedAtMs = nowMs + 6200;
        } else {
          const finalWinnerSlot = m.p1.roundsWon >= m.p2.roundsWon ? 'p1' : 'p2';
          const finalLoserSlot = finalWinnerSlot === 'p1' ? 'p2' : 'p1';
          m.status = 'FINISHED';
          m.winnerSlot = finalWinnerSlot;
          m.finishReason =
            m.mode === 'casual_room'
              ? `Trận giao hữu kết thúc (${m[finalWinnerSlot].roundsWon} - ${m[finalLoserSlot].roundsWon} • Không tính điểm BXH).`
              : m.tiebreakerTriggered
              ? 'Đoạt chiến thắng nghẹt thở ở Vòng Quyết Định (3 - 2)!'
              : clinchedEarlyWin && m.round === 3
              ? `Chiến thắng áp đảo ở Vòng 3 (${m[finalWinnerSlot].roundsWon} - ${m[finalLoserSlot].roundsWon})!`
              : `Chiến thắng chung cuộc (${m[finalWinnerSlot].roundsWon} - ${m[finalLoserSlot].roundsWon})!`;
          if (m.mode === 'ranked_human') {
            m.rewards = {
              [finalWinnerSlot]: settleKnightPvpRankedRewards(store, m[finalWinnerSlot].username, {
                didWin: true,
                isDemonTiebreaker: Boolean(m.tiebreakerTriggered),
                opponentName: m[finalLoserSlot].name,
                mode: 'ranked_human',
                nowMs
              }),
              [finalLoserSlot]: settleKnightPvpRankedRewards(store, m[finalLoserSlot].username, {
                didWin: false,
                isDemonTiebreaker: false,
                opponentName: m[finalWinnerSlot].name,
                mode: 'ranked_human',
                nowMs
              })
            };
          }
        }
      };

      if (event === 'WRONG_ANSWER') {
        m[mySlotKey].frozenUntilMs = nowMs + KNIGHT_PVP_FREEZE_MS;
        m[mySlotKey].freezes = (Number(m[mySlotKey].freezes) || 0) + 1;
        m.updatedAtMs = nowMs;
        changed = true;
        break;
      }

      if (event === 'THUNDER_TIMEOUT') {
        const clientQIdx = Math.floor(Number(payload?.questionIdx) ?? -1);
        if (clientQIdx !== m.questionIdx) break;
        const qStart = Number(m.questionStartedAtMs) || Number(m.startedAt) || nowMs;
        if (nowMs - qStart < KNIGHT_PVP_QUESTION_TIMEOUT_MS - 1200) break;

        m.lastThunderAtMs = nowMs;
        const rawP1 = (Number(m.p1.lives) || KNIGHT_PVP_LIVES_PER_ROUND) - 1;
        const rawP2 = (Number(m.p2.lives) || KNIGHT_PVP_LIVES_PER_ROUND) - 1;

        if (rawP1 <= 0 && rawP2 <= 0) {
          m.p1.lives = 0;
          m.p2.lives = 0;
          advanceHumanPvpRound('draw');
        } else if (rawP2 <= 0 && rawP1 > 0) {
          m.p1.lives = rawP1;
          m.p2.lives = 0;
          advanceHumanPvpRound('p1');
        } else if (rawP1 <= 0 && rawP2 > 0) {
          m.p1.lives = 0;
          m.p2.lives = rawP2;
          advanceHumanPvpRound('p2');
        } else {
          m.p1.lives = rawP1;
          m.p2.lives = rawP2;
          m.questionIdx += 1;
          m.questionStartedAtMs = nowMs;
        }
        m.updatedAtMs = nowMs;
        changed = true;
        break;
      }

      if (event === 'STRIKE_HIT') {
        const fastTimersPvp = process.env.KNIGHT_PVP_TEST_FAST_TIMERS === '1';
        if (!fastTimersPvp && nowMs < (Number(m.roundReadyAtMs) || 0)) break;
        if (nowMs < (Number(m[mySlotKey].frozenUntilMs) || 0)) break;
        const lastStrikeAt = Number(m[mySlotKey].lastStrikeAtMs) || 0;
        if (!fastTimersPvp && nowMs - lastStrikeAt < 400) break;
        const clientQIdx = Math.floor(Number(payload?.questionIdx) ?? -1);
        if (clientQIdx !== m.questionIdx) break; // Other player already answered this shared question!

        m[mySlotKey].lastStrikeAtMs = nowMs;
        m[mySlotKey].hits = (Number(m[mySlotKey].hits) || 0) + 1;
        m[oppSlotKey].lives = Math.max(0, (Number(m[oppSlotKey].lives) || KNIGHT_PVP_LIVES_PER_ROUND) - 1);
        m.questionIdx += 1;
        m.questionStartedAtMs = nowMs;
        m.lastStrike = {
          bySlot: mySlotKey,
          byName: m[mySlotKey].name,
          round: m.round,
          atMs: nowMs
        };

        if (m[oppSlotKey].lives <= 0) {
          advanceHumanPvpRound(mySlotKey);
        }
        m.updatedAtMs = nowMs;
        changed = true;
      }
      break;
    }

    case 'KNIGHT_PVP_FINISH_NPC_MATCH': {
      const nowMs = Date.now();
      ensureKnightPvpMaps(store);
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer?.username === SUPER_ADMIN_USERNAME);
      const matchId = String(payload?.matchId || '');
      const m = matchId ? store._knightPvpMatches.get(matchId) : null;
      if (!m || m.mode !== 'ranked_npc' || m.status !== 'PLAYING') break;
      if (String(m.p1?.username || '').toLowerCase() !== String(viewer.username).toLowerCase()) break;

      const p1Rounds = Math.max(0, Math.min(4, Math.floor(Number(payload?.p1RoundsWon) || 0)));
      const p2Rounds = Math.max(0, Math.min(4, Math.floor(Number(payload?.p2RoundsWon) || 0)));
      const totalCorrectHits = Math.max(0, Math.min(60, Math.floor(Number(payload?.totalCorrectHits) || 0)));
      const totalThunderStrikes = Math.max(0, Math.min(20, Math.floor(Number(payload?.totalThunderStrikes) || 0)));
      const totalRoundsPlayed = p1Rounds + p2Rounds;

      if (totalRoundsPlayed < 1 || totalRoundsPlayed > 5 || p1Rounds === p2Rounds) {
        break;
      }
      // Cannot erase server-recorded round wins from NPC_PROGRESS
      if (!m.forceTie22Test && (p1Rounds < (Number(m.p1?.roundsWon) || 0) || p2Rounds < (Number(m.p2?.roundsWon) || 0))) {
        break;
      }
      // Reject forged tiebreaker bonus unless 5 rounds were actually played (3-2 / 2-3) or SuperAdmin forceTie22Test
      if (payload?.tiebreakerTriggered === true && !m.forceTie22Test && totalRoundsPlayed !== 5) {
        break;
      }
      const tiebreakerTriggered = Boolean(m.forceTie22Test || totalRoundsPlayed === 5);

      // Anti-cheat elapsed time validation (minimum realistic duration per round unless SuperAdmin / fast-timer tests)
      const elapsedMs = nowMs - (Number(m.startedAt) || nowMs);
      const fastTimersNpc = process.env.KNIGHT_PVP_TEST_FAST_TIMERS === '1';
      const minElapsedMs = fastTimersNpc ? 3500 : Math.max(8000, totalRoundsPlayed * 3500);
      if (!isViewerSuperAdmin && elapsedMs < minElapsedMs) {
        break;
      }
      const didWin = p1Rounds > p2Rounds;
      const minRequiredDamage = m.forceTie22Test ? 3 : didWin ? p1Rounds * KNIGHT_PVP_LIVES_PER_ROUND : 0;
      if (didWin && (totalCorrectHits < 1 || totalCorrectHits + totalThunderStrikes < minRequiredDamage)) {
        break;
      }

      m.p1.roundsWon = p1Rounds;
      m.p2.roundsWon = p2Rounds;
      m.p1.hits = totalCorrectHits;
      m.tiebreakerTriggered = tiebreakerTriggered;
      m.status = 'FINISHED';
      m.winnerSlot = didWin ? 'p1' : 'p2';
      m.updatedAtMs = nowMs;
      m.finishReason = didWin
        ? tiebreakerTriggered
          ? `Chiến thắng ${m.p2.name} ở Vòng Quyết Định (3 - 2)!`
          : p1Rounds === 3 && p2Rounds === 0
          ? `Chiến thắng áp đảo ${m.p2.name} ở Vòng 3 (3 - 0)!`
          : `Chiến thắng ${m.p2.name} (${p1Rounds} - ${p2Rounds})!`
        : p2Rounds === 3 && p1Rounds === 0
        ? `Thất bại trước ${m.p2.name} ở Vòng 3 (0 - 3).`
        : `Thất bại trước ${m.p2.name} (${p1Rounds} - ${p2Rounds}).`;
      m.rewards = {
        p1: settleKnightPvpRankedRewards(store, viewer.username, {
          didWin,
          isDemonTiebreaker: Boolean(didWin && tiebreakerTriggered),
          opponentName: m.p2.name,
          mode: 'ranked_npc',
          nowMs
        })
      };
      changed = true;
      break;
    }

    case 'ADMIN_GRANT_GACHA_WISHES': {
      const targetKey = findUserKeyInStore(store, payload?.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      const amount = Math.round(Number(payload?.amount) || 0);
      if (!targetKey || !targetUser || amount < 1 || amount > 10000) break;
      appendAdminAuditLog(store, viewer, {
        action: 'ADMIN_GRANT_GACHA_WISHES',
        category: 'gacha_price',
        targetId: targetKey,
        targetLabel: targetUser.name || targetKey,
        summary: `Trao +${amount} lượt quay Gacha cho ${targetUser.name || targetKey} (@${targetKey})`
      });
      const nextWishCredits = getGachaWishPurchasedCredits(targetUser) + amount;
      const prevRpg = targetUser.knightRpgProfile && typeof targetUser.knightRpgProfile === 'object'
        ? targetUser.knightRpgProfile
        : {};
      const nextRpgWishes = Math.max(0, (Number(prevRpg.wishes) || 0) + amount);
      store.users[targetKey] = {
        ...targetUser,
        gachaWishCredits: nextWishCredits,
        knightRpgProfile: {
          ...prevRpg,
          wishes: nextRpgWishes,
          claimedServerWishCredits: nextWishCredits
        }
      };
      const cleanNote = String(payload?.note || '').trim().slice(0, 160);
      appendStoreNotification(
        store,
        {
          title: `🎁 Admin đã tặng bạn +${amount} Lượt Quay Gacha!`,
          message: cleanNote
            ? `${cleanNote} (Đã cộng +${amount} 🌠 Lượt Quay vào Hiệp Sĩ Diệt Rồng — hiện có ${nextRpgWishes} lượt!)`
            : `Quản Trị Hệ Thống đã trao tặng +${amount} 🌠 Lượt Quay Cầu Nguyện vào tài khoản của bạn trong Hiệp Sĩ Diệt Rồng (hiện có ${nextRpgWishes} lượt)!`,
          type: 'announcement',
          targetUsernames: [targetKey],
          createdBy: viewer?.username || SUPER_ADMIN_USERNAME,
          createdByName: viewer?.name || 'Quản Trị Hệ Thống'
        },
        viewer
      );
      changed = true;
      break;
    }

    case 'ADMIN_SET_GACHA_BANNER_CONFIG': {
      const nowMs = Date.now();
      const { weekKey, weekNumber } = getVietnamMondayWeekState(nowMs);
      const prevCfg = normalizeKnightGachaConfig(store.knightGachaConfig, nowMs);
      const limitedSet = new Set(KNIGHT_CHARACTER_SKINS.filter(h => h.pool === 'limited' && !h.adminOnly).map(h => h.id));
      const nextHeroRaw = payload?.nextFeaturedHeroId !== undefined
        ? String(payload.nextFeaturedHeroId || '').trim()
        : prevCfg.nextFeaturedHeroId;
      const activeHeroRaw = payload?.activeFeaturedHeroId !== undefined
        ? String(payload.activeFeaturedHeroId || '').trim()
        : (prevCfg.weekKey === weekKey ? prevCfg.activeFeaturedHeroId : '');
      const cleanActive = limitedSet.has(activeHeroRaw) ? activeHeroRaw : '';
      const cleanNext = limitedSet.has(nextHeroRaw) ? nextHeroRaw : '';
      const nextCycle = cleanActive
        ? prevCfg.rotationCycleRemaining.filter(id => id !== cleanActive)
        : prevCfg.rotationCycleRemaining;
      const nextHistory = cleanActive
        ? [
            { heroId: cleanActive, weekKey, weekNumber },
            ...prevCfg.recentFeaturedHistory.filter(h => !(h.weekKey === weekKey && h.heroId === cleanActive))
          ].slice(0, 40)
        : prevCfg.recentFeaturedHistory;
      store.knightGachaConfig = {
        weekKey,
        activeFeaturedHeroId: cleanActive,
        nextFeaturedHeroId: cleanNext,
        lastResetWeekKey: prevCfg.lastResetWeekKey || weekKey,
        rotationCycleRemaining: nextCycle,
        recentFeaturedHistory: nextHistory
      };
      appendAdminAuditLog(store, viewer, {
        action: 'ADMIN_SET_GACHA_BANNER_CONFIG',
        category: 'gacha_price',
        targetId: cleanNext || cleanActive || 'auto_rotation',
        targetLabel: 'Banner Gacha 5★ Giới Hạn',
        summary: cleanNext
          ? `Ghim nhân vật 5★ Thứ 2 tới: ${cleanNext}`
          : cleanActive
          ? `Mở ngay Banner 5★: ${cleanActive}`
          : 'Bật chế độ xoay tua ngẫu nhiên 5★ mỗi Thứ 2'
      });
      changed = true;
      break;
    }

    case 'UPSERT_VOUCHER': {
      const nowMs = Date.now();
      const rawVch = payload?.voucher || payload || {};
      const norm = normalizeVoucherRecord(
        {
          ...rawVch,
          createdBy: rawVch.createdBy || viewer?.username || 'admin'
        },
        nowMs
      );
      if (!norm) break;
      if (!Array.isArray(store.vouchers)) store.vouchers = [];
      const existingIdx = store.vouchers.findIndex(v => v.id === norm.id || v.code === norm.code);
      if (existingIdx >= 0) {
        const prev = store.vouchers[existingIdx];
        store.vouchers[existingIdx] = {
          ...norm,
          id: prev.id,
          usedBy: prev.usedBy || [],
          usedCount: Math.max(prev.usedCount || 0, (prev.usedBy || []).length)
        };
      } else {
        store.vouchers = [norm, ...store.vouchers];
      }
      appendAdminAuditLog(store, viewer, {
        action: 'UPSERT_VOUCHER',
        category: 'voucher',
        targetId: norm.code,
        targetLabel: norm.code,
        summary: `Tạo/Cập nhật mã ưu đãi ${norm.code} (${norm.label})`
      });
      changed = true;
      break;
    }

    case 'TOGGLE_VOUCHER': {
      const vid = String(payload?.voucherId || '').trim();
      if (!vid || !Array.isArray(store.vouchers)) break;
      const target = store.vouchers.find(v => v.id === vid || v.code === vid);
      if (!target) break;
      target.active = !target.active;
      appendAdminAuditLog(store, viewer, {
        action: 'TOGGLE_VOUCHER',
        category: 'voucher',
        targetId: target.code,
        targetLabel: target.code,
        summary: `${target.active ? 'Mở kích hoạt' : 'Tạm khóa'} mã ưu đãi ${target.code}`
      });
      changed = true;
      break;
    }

    case 'DELETE_VOUCHER': {
      const vid = String(payload?.voucherId || '').trim();
      if (!vid || !Array.isArray(store.vouchers)) break;
      const target = store.vouchers.find(v => v.id === vid || v.code === vid);
      if (!target) break;
      store.vouchers = store.vouchers.filter(v => v.id !== target.id);
      appendAdminAuditLog(store, viewer, {
        action: 'DELETE_VOUCHER',
        category: 'voucher',
        targetId: target.code,
        targetLabel: target.code,
        summary: `Xóa mã ưu đãi ${target.code}`
      });
      changed = true;
      break;
    }

    case 'REDEEM_VOUCHER': {
      const nowMs = Date.now();
      const code = normalizeVoucherCode(payload?.code);
      const uname = findUserKeyInStore(store, viewer?.username);
      const userObj = uname ? store.users?.[uname] : null;
      const vch = (store.vouchers || []).find(v => v && v.code === code);
      if (!userObj || !vch) break;
      const check = validateVoucherForUser(vch, uname, nowMs);
      if (!check.ok) break;

      const nextUser = { ...userObj };
      if (vch.kind === 'real_exam_credits') {
        nextUser.realExamCredits = Math.max(0, Math.floor(Number(nextUser.realExamCredits) || 0)) + vch.value;
      } else if (vch.kind === 'vip_days') {
        const baseExp = Math.max(nowMs, Number(nextUser.aieoVipExpiresAt) || 0);
        nextUser.aieoVipExpiresAt = baseExp + vch.value * 24 * 60 * 60 * 1000;
      } else if (vch.kind === 'vip_discount_pct') {
        nextUser.activeVipDiscountVoucher = {
          code: vch.code,
          pct: vch.value,
          expiresAtMs: vch.expiresAtMs || 0,
          savedAtMs: nowMs
        };
      }
      store.users[uname] = nextUser;
      vch.usedBy = [
        ...(Array.isArray(vch.usedBy) ? vch.usedBy : []),
        { username: uname, name: userObj.name || uname, usedAtMs: nowMs }
      ];
      vch.usedCount = vch.usedBy.length;
      appendAdminAuditLog(store, viewer, {
        action: 'REDEEM_VOUCHER',
        category: 'voucher',
        targetId: vch.code,
        targetLabel: `${vch.code} ← @${uname}`,
        summary: `${userObj.name || uname} (@${uname}) đã đổi mã ${vch.code} (${vch.label})`
      });
      if (uname && uname !== SUPER_ADMIN_USERNAME) {
        const activeNotifier = store?._notifier || telegramNotifier;
        if (typeof activeNotifier?.notifyStudentPurchase === 'function') {
          Promise.resolve(
            activeNotifier.notifyStudentPurchase({
              displayName: userObj.name || uname,
              username: uname,
              itemLabel: `Voucher ${vch.code} (${vch.label || vch.kind})`,
              itemType: 'voucher_redeem',
              amountVnd: 0,
              status: 'paid',
              gatewayLabel: 'Mã Voucher',
              orderCode: vch.code
            })
          ).catch(() => {});
        }
      }
      changed = true;
      break;
    }

    case 'UPSERT_SRS_CARD': {
      const uname = findUserKeyInStore(store, viewer?.username);
      const userObj = uname ? store.users?.[uname] : null;
      if (!userObj) break;
      const nowMs = Date.now();
      const { list, card } = upsertSrsCardIntoList(userObj.srsVocabCards || [], payload?.card || payload, nowMs);
      if (!card) break;
      store.users[uname] = { ...userObj, srsVocabCards: list };
      changed = true;
      break;
    }

    case 'REVIEW_SRS_CARD': {
      const uname = findUserKeyInStore(store, viewer?.username);
      const userObj = uname ? store.users?.[uname] : null;
      const cardId = String(payload?.cardId || '').trim();
      if (!userObj || !cardId) break;
      const nowMs = Date.now();
      const list = normalizeSrsCardsList(userObj.srsVocabCards || [], nowMs);
      const idx = list.findIndex(c => c.id === cardId);
      if (idx < 0) break;
      const reviewed = reviewSrsCardSm2(list[idx], payload?.rating || 'good', nowMs);
      if (!reviewed) break;
      list[idx] = reviewed;
      store.users[uname] = { ...userObj, srsVocabCards: list };
      changed = true;
      break;
    }

    case 'DELETE_SRS_CARD': {
      const uname = findUserKeyInStore(store, viewer?.username);
      const userObj = uname ? store.users?.[uname] : null;
      const cardId = String(payload?.cardId || '').trim();
      if (!userObj || !cardId) break;
      const prev = normalizeSrsCardsList(userObj.srsVocabCards || []);
      const next = prev.filter(c => c.id !== cardId);
      if (next.length !== prev.length) {
        store.users[uname] = { ...userObj, srsVocabCards: next };
        changed = true;
      }
      break;
    }

    default:
      break;
  }

  if (changed) {
    store.version += 1;
    if (CATALOG_ACTION_TYPES.has(type)) {
      store.catalogVersion = (Number(store.catalogVersion) || 1) + 1;
    }
    if (GAME_ACTION_TYPES.has(type)) {
      store.gameVersion = (Number(store.gameVersion) || 1) + 1;
      if (!GAME_TICK_ONLY_ACTIONS.has(type)) {
        store.liveVersion = (Number(store.liveVersion) || 1) + 1;
      }
    } else if (!CATALOG_ACTION_TYPES.has(type)) {
      store.liveVersion = (Number(store.liveVersion) || 1) + 1;
    } else {
      // Catalog changes that affect notification visibility or titles also bump liveVersion softly
      if (
        type === 'UPSERT_TEST' ||
        type === 'UPSERT_TESTS_BULK' ||
        type === 'DELETE_TEST' ||
        type === 'TOGGLE_TEST_VISIBILITY' ||
        type === 'DELETE_CLASS' ||
        type === 'ASSIGN_TEST_CLASSES' ||
        type === 'ASSIGN_FOLDER_CLASSES' ||
        type === 'UPSERT_DAILY_FOLDER' ||
        type === 'RENAME_DAILY_FOLDER'
      ) {
        store.liveVersion = (Number(store.liveVersion) || 1) + 1;
      }
    }
    store._localMutated = true;
  }
  return changed;
}

async function discoverServerGeminiModels(cleanKey, taskType = 'parse_exam') {
  const sanitizedKey = sanitizeServerGeminiKey(cleanKey);
  const isSolveReading = taskType === 'solve_reading';
  const grading = isServerGradingTaskType(taskType);
  const preferredOrder = isSolveReading
    ? SERVER_GEMINI_SOLVE_READING_MODELS
    : grading
    ? SERVER_GEMINI_GRADING_MODELS
    : GEMINI_AUDIO_PREFERRED_MODELS;
  const modeTag = isSolveReading ? 'solve_reading' : grading ? 'grade' : 'parse';
  const cacheKey = `${sanitizedKey}:${modeTag}`;
  const cached = sanitizedKey ? SERVER_DISCOVERED_MODELS_CACHE.get(cacheKey) : null;
  if (cached && Date.now() - cached.at < SERVER_DISCOVERED_MODELS_TTL_MS) {
    return [...cached.models];
  }

  const ordered = [];
  const pushUnique = (id) => {
    if (id && !ordered.includes(id)) ordered.push(id);
  };
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(sanitizedKey)}`);
    if (res.ok) {
      const data = await res.json();
      const ids = (data?.models || [])
        .filter(m => {
          const methods = m?.supportedGenerationMethods || [];
          const cleanId = String(m?.name || '').replace(/^models\//, '');
          return methods.includes('generateContent') && isUsableServerGeminiModelId(cleanId);
        })
        .map(m => String(m.name || '').replace(/^models\//, ''));
      preferredOrder.forEach(p => { if (ids.includes(p)) pushUnique(p); });
      if (grading || isSolveReading) {
        ids.filter(id => id.includes('flash') && !id.includes('lite') && !id.includes('exp')).forEach(pushUnique);
        ids.filter(id => id.includes('flash-lite') && !id.includes('exp')).forEach(pushUnique);
      } else {
        ids.filter(id => id.includes('flash-lite') && !id.includes('exp')).forEach(pushUnique);
        ids.filter(id => id.includes('flash') && !id.includes('exp')).forEach(pushUnique);
      }
      if (ordered.length === 0) {
        ids.filter(id => !id.includes('pro') && !id.includes('exp')).forEach(pushUnique);
        ids.forEach(pushUnique);
      }
    }
  } catch (_err) {}
  if (ordered.length === 0) {
    preferredOrder.forEach(pushUnique);
  }
  const finalList = ordered.slice(0, 6);
  if (sanitizedKey && finalList.length > 0) {
    SERVER_DISCOVERED_MODELS_CACHE.set(cacheKey, { at: Date.now(), models: finalList });
  }
  return finalList;
}

function extractBalancedJsonObject(str = '') {
  const start = str.indexOf('{');
  if (start === -1) return '';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < str.length; i += 1) {
    const ch = str[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return str.slice(start, i + 1);
      }
    }
  }
  const fallbackMatch = str.match(/\{[\s\S]*\}/);
  return fallbackMatch ? fallbackMatch[0] : '';
}

function safeParseServerAiJson(rawText = '') {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const candidate = extractBalancedJsonObject(cleaned);
  if (!candidate) return null;
  const tryParse = (s) => {
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  };
  return (
    tryParse(candidate) ||
    tryParse(candidate.replace(/,\s*([}\]])/g, '$1')) ||
    tryParse(candidate.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').replace(/,\s*([}\]])/g, '$1'))
  );
}

const SERVER_OPENROUTER_MODELS_CACHE = new Map();

async function discoverServerOpenRouterModels(cleanKey, taskType = 'parse_exam') {
  const isSolveReading = taskType === 'solve_reading';
  const modeKey = isSolveReading ? 'solve_reading' : isServerGradingTaskType(taskType) ? 'grade' : 'parse';
  const preferredOrder = isSolveReading
    ? SERVER_OPENROUTER_SOLVE_READING_MODELS
    : isServerGradingTaskType(taskType)
    ? SERVER_OPENROUTER_GRADING_MODELS
    : SERVER_OPENROUTER_PREFERRED_MODELS;
  const cached = SERVER_OPENROUTER_MODELS_CACHE.get(modeKey);
  if (cached && cached.models.length > 0 && Date.now() - cached.at < SERVER_DISCOVERED_MODELS_TTL_MS) {
    return [...cached.models];
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      headers: cleanKey ? { Authorization: `Bearer ${cleanKey}` } : {},
      signal: AbortSignal.timeout(15_000)
    });
    if (res.ok) {
      const data = await res.json();
      const availableSet = new Set((data?.data || []).map(m => String(m?.id || '').trim()).filter(Boolean));
      const matched = preferredOrder.filter(slug => availableSet.has(slug));
      if (matched.length > 0) {
        SERVER_OPENROUTER_MODELS_CACHE.set(modeKey, { at: Date.now(), models: matched });
        return [...matched];
      }
    }
  } catch (_err) {}
  return [...preferredOrder];
}

function mapServerAudioMimeToOpenRouterFormat(mimeType = '') {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('flac')) return 'flac';
  if (m.includes('aac')) return 'aac';
  if (m.includes('m4a') || m.includes('mp4')) return 'm4a';
  return 'webm';
}

function buildServerOpenRouterContent(requestParts = []) {
  const content = [];
  let hasPdf = false;
  let pdfIndex = 0;
  for (const part of requestParts) {
    if (!part) continue;
    if (typeof part.text === 'string' && part.text.length > 0) {
      content.push({ type: 'text', text: part.text });
    } else if (part.inlineData?.mimeType && part.inlineData?.data) {
      const mime = String(part.inlineData.mimeType).toLowerCase();
      const b64 = String(part.inlineData.data);
      if (mime === 'application/pdf') {
        hasPdf = true;
        pdfIndex += 1;
        content.push({
          type: 'file',
          file: {
            filename: `document_${pdfIndex}.pdf`,
            file_data: `data:application/pdf;base64,${b64}`
          }
        });
      } else if (mime.startsWith('image/')) {
        content.push({
          type: 'image_url',
          image_url: { url: `data:${mime};base64,${b64}` }
        });
      } else if (mime.startsWith('audio/')) {
        content.push({
          type: 'input_audio',
          input_audio: {
            data: b64,
            format: mapServerAudioMimeToOpenRouterFormat(mime)
          }
        });
      }
    }
  }
  return { content, hasPdf };
}

async function callOpenRouterServerJson({
  apiKey,
  requestParts,
  temperature = 0.2,
  maxOutputTokens = 0,
  taskType = 'parse_exam',
  expectJson = true,
  store = null,
  actorUsername = ''
}) {
  const cleanKey = sanitizeServerGeminiKey(apiKey);
  const effectiveMaxTokens = resolveTaskMaxOutputTokens(taskType, maxOutputTokens);
  const models = await discoverServerOpenRouterModels(cleanKey, taskType);
  const { content, hasPdf } = buildServerOpenRouterContent(requestParts);
  let primaryErr = null;
  let notFoundErr = null;

  for (const modelId of models) {
    const defaultReasoning = buildServerOpenRouterReasoning(modelId, taskType);

    const doFetch = async ({
      useJsonFormat = expectJson,
      includeMaxTokens = true,
      reasoning = defaultReasoning,
      useNativePdfPlugin = hasPdf
    } = {}) => {
      const payload = {
        model: modelId,
        messages: [{ role: 'user', content }],
        temperature
      };
      if (useJsonFormat) payload.response_format = { type: 'json_object' };
      if (includeMaxTokens && effectiveMaxTokens > 0) {
        payload.max_tokens = effectiveMaxTokens;
      }
      if (reasoning) payload.reasoning = reasoning;
      if (useNativePdfPlugin) {
        payload.plugins = [{ id: 'file-parser', pdf: { engine: 'native' } }];
      }
      return fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleanKey}`,
          'HTTP-Referer': 'https://luyenthiieltsnhatrang.up.railway.app',
          'X-Title': 'Luyen Thi IELTS Nha Trang - IELTS with Ms. Nhu'
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(120_000)
      });
    };

    let reqOpts = {
      useJsonFormat: expectJson,
      includeMaxTokens: true,
      reasoning: defaultReasoning,
      useNativePdfPlugin: hasPdf
    };
    let response = null;
    try {
      response = await doFetch(reqOpts);
      for (let retry400 = 0; retry400 < 3 && response.status === 400; retry400 += 1) {
        const preview = await response.clone().text();
        if (/no endpoints found|not a valid model|model.*not found/i.test(preview)) {
          break;
        }
        if (reqOpts.reasoning && /reasoning|effort|invalid/i.test(preview)) {
          reqOpts = { ...reqOpts, reasoning: null };
          response = await doFetch(reqOpts);
        } else if (reqOpts.includeMaxTokens && /max_tokens|token|context|invalid/i.test(preview)) {
          reqOpts = { ...reqOpts, includeMaxTokens: false };
          response = await doFetch(reqOpts);
        } else if (reqOpts.useJsonFormat && /response_format|json|invalid/i.test(preview)) {
          reqOpts = { ...reqOpts, useJsonFormat: false };
          response = await doFetch(reqOpts);
        } else if (reqOpts.useNativePdfPlugin && /plugin|file-parser|pdf/i.test(preview)) {
          reqOpts = { ...reqOpts, useNativePdfPlugin: false };
          response = await doFetch(reqOpts);
        } else {
          break;
        }
      }
      if (SERVER_TRANSIENT_GEMINI_STATUSES.has(response.status)) {
        await sleepMsServer(1200);
        response = await doFetch(reqOpts);
      }
    } catch (netErr) {
      primaryErr = netErr;
      continue;
    }

    if (response.ok) {
      const data = await response.json();
      const rawContent = data?.choices?.[0]?.message?.content;
      const textContent = typeof rawContent === 'string'
        ? rawContent.trim()
        : Array.isArray(rawContent)
        ? rawContent.map(b => (typeof b === 'string' ? b : b?.text || '')).join('\n').trim()
        : '';
      const resolvedModel = String(data?.model || modelId);
      const finishReason = String(data?.choices?.[0]?.finish_reason || '');
      const completionTokens = Number(data?.usage?.completion_tokens) || 0;
      const usage = recordServerAiUsage(store, {
        taskType,
        provider: 'openrouter',
        model: resolvedModel,
        username: actorUsername,
        prompt_tokens: data?.usage?.prompt_tokens || 0,
        completion_tokens: completionTokens,
        total_tokens: data?.usage?.total_tokens || 0
      });
      if (!expectJson) {
        if (!textContent) {
          primaryErr = new Error(`OpenRouter (${resolvedModel}) không trả về nội dung text.`);
          continue;
        }
        return { text: textContent, usedModel: resolvedModel, usage };
      }
      const parsed = safeParseServerAiJson(textContent);
      if (!parsed || finishReason === 'length') {
        const tailPreview = String(textContent || '').slice(-200).replace(/\s+/g, ' ');
        console.warn(
          `[AI Parse Error] provider=openrouter model=${resolvedModel} task=${taskType} finish_reason=${finishReason || 'unknown'} max_tokens=${effectiveMaxTokens} completion_tokens=${completionTokens} tail="${tailPreview}"`
        );
        // Lightweight 1-shot compact retry when truncated by length before falling back to next model / offline
        if (finishReason === 'length' && (taskType === 'grade_writing' || taskType === 'grade_speaking')) {
          try {
            const compactNote =
              '\n\n[CRITICAL COMPACT JSON RETRY]: Previous response was truncated (finish_reason=length). Return COMPLETE, strictly valid JSON right now. Keep every comment/note ultra-concise (1 short sentence max) and prioritize the most important errors so JSON closes cleanly.';
            const compactContent = Array.isArray(content)
              ? [...content, { type: 'text', text: compactNote }]
              : `${String(content || '')}${compactNote}`;
            const retryReasoning =
              reqOpts.reasoning ||
              (String(modelId || '').toLowerCase().includes('gemini-3')
                ? { effort: 'minimal' }
                : { enabled: false });
            const retryPayload = {
              model: modelId,
              messages: [{ role: 'user', content: compactContent }],
              temperature: Math.min(0.12, temperature),
              max_tokens: effectiveMaxTokens,
              ...(retryReasoning ? { reasoning: retryReasoning } : {}),
              ...(reqOpts.useJsonFormat ? { response_format: { type: 'json_object' } } : {})
            };
            const retryRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${cleanKey}`,
                'HTTP-Referer': 'https://luyenthiieltsnhatrang.up.railway.app',
                'X-Title': 'Luyen Thi IELTS Nha Trang - IELTS with Ms. Nhu'
              },
              body: JSON.stringify(retryPayload),
              signal: AbortSignal.timeout(90_000)
            });
            if (retryRes.ok) {
              const retryData = await retryRes.json();
              const retryRaw = retryData?.choices?.[0]?.message?.content;
              const retryText = typeof retryRaw === 'string'
                ? retryRaw.trim()
                : Array.isArray(retryRaw)
                ? retryRaw.map(b => (typeof b === 'string' ? b : b?.text || '')).join('\n').trim()
                : '';
              const retryFinish = String(retryData?.choices?.[0]?.finish_reason || '');
              const retryParsed = safeParseServerAiJson(retryText);
              const retryUsage = recordServerAiUsage(store, {
                taskType,
                provider: 'openrouter',
                model: String(retryData?.model || modelId),
                username: actorUsername,
                prompt_tokens: retryData?.usage?.prompt_tokens || 0,
                completion_tokens: Number(retryData?.usage?.completion_tokens) || 0,
                total_tokens: retryData?.usage?.total_tokens || 0
              });
              if (retryParsed && retryFinish !== 'length') {
                return { parsed: retryParsed, text: retryText, usedModel: String(retryData?.model || modelId), usage: retryUsage };
              }
            }
          } catch {
            // Fall through to primaryErr & next model
          }
        }
        primaryErr = new Error(
          finishReason === 'length'
            ? `OpenRouter (${resolvedModel}) bị cắt cụt JSON (finish_reason=length, max_tokens=${effectiveMaxTokens}, completion_tokens=${completionTokens}).`
            : `OpenRouter (${resolvedModel}) không trả về JSON hợp lệ (finish_reason=${finishReason || 'unknown'}, max_tokens=${effectiveMaxTokens}, completion_tokens=${completionTokens}).`
        );
        continue;
      }
      return { parsed, text: textContent, usedModel: resolvedModel, usage };
    }

    const errText = await response.text();
    const makeHttpErr = (msg, status) => {
      const e = new Error(msg);
      e.httpStatus = status;
      return e;
    };
    if (response.status === 401) {
      throw makeHttpErr('API Key OpenRouter trên máy chủ không hợp lệ hoặc đã bị thu hồi.', 401);
    }
    if (response.status === 402) {
      throw makeHttpErr('Tài khoản OpenRouter đã hết credit (số dư). Vui lòng nạp thêm tại openrouter.ai/credits.', 402);
    }
    if (response.status === 403) {
      throw makeHttpErr(`OpenRouter từ chối quyền truy cập (${errText.slice(0, 180)}).`, 403);
    }
    if (
      response.status === 404 ||
      (response.status === 400 && /input_audio|audio.*not supported|unsupported.*audio|unsupported.*format|webm/i.test(errText)) ||
      /no endpoints found|not a valid model|model.*not found|does not support/i.test(errText)
    ) {
      if (!notFoundErr) notFoundErr = makeHttpErr(`Model ${modelId} trên OpenRouter không khả dụng hoặc không hỗ trợ định dạng audio (${response.status}).`, 503);
      continue;
    }
    if (SERVER_TRANSIENT_GEMINI_STATUSES.has(response.status)) {
      primaryErr = makeHttpErr(`OpenRouter tạm quá tải (${response.status}), đã thử model ${modelId}.`, response.status);
      continue;
    }
    throw makeHttpErr(`OpenRouter API lỗi (${response.status}): ${errText.slice(0, 220)}`, response.status >= 400 ? response.status : 502);
  }

  throw primaryErr || notFoundErr || new Error('Không tìm thấy model Gemini khả dụng trên OpenRouter.');
}

async function callGeminiServerJson({
  apiKey,
  requestParts,
  temperature = 0.2,
  maxOutputTokens = 0,
  taskType = 'parse_exam',
  expectJson = true,
  store = null,
  actorUsername = ''
}) {
  const cleanKey = sanitizeServerGeminiKey(apiKey);
  if (!cleanKey) {
    throw new Error('Chưa cấu hình Google Gemini / OpenRouter API Key trên máy chủ.');
  }
  const effectiveMaxTokens = resolveTaskMaxOutputTokens(taskType, maxOutputTokens);
  if (isServerOpenRouterKey(cleanKey)) {
    return callOpenRouterServerJson({
      apiKey: cleanKey,
      requestParts,
      temperature,
      maxOutputTokens: effectiveMaxTokens,
      taskType,
      expectJson,
      store,
      actorUsername
    });
  }
  let models = await discoverServerGeminiModels(cleanKey, taskType);
  const hasMediaParts = Array.isArray(requestParts) && requestParts.some(p => p && p.inlineData);
  if (hasMediaParts && models.length > 1) {
    const multimodalModels = models.filter(
      id => !/(^gemma|learnlm|text-bison|chat-bison|embedding)/i.test(String(id || ''))
    );
    if (multimodalModels.length > 0) models = multimodalModels;
  }
  let primaryErr = null;
  let notFoundErr = null;

  for (const modelId of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const defaultThinkingConfig = buildServerThinkingConfigForModel(modelId, taskType);
    const doFetch = async ({
      useJsonMime = expectJson,
      includeMaxTokens = true,
      thinkingConfig = defaultThinkingConfig
    } = {}) => {
      const generationConfig = { temperature };
      if (useJsonMime) generationConfig.responseMimeType = 'application/json';
      if (includeMaxTokens && effectiveMaxTokens > 0) {
        generationConfig.maxOutputTokens = effectiveMaxTokens;
      }
      if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig;
      return fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: requestParts }],
          generationConfig
        }),
        signal: AbortSignal.timeout(120_000)
      });
    };

    let reqOpts = {
      useJsonMime: expectJson,
      includeMaxTokens: true,
      thinkingConfig: defaultThinkingConfig
    };
    let response = null;
    try {
      response = await doFetch(reqOpts);
      for (let retry400 = 0; retry400 < 3 && response.status === 400; retry400 += 1) {
        const preview = await response.clone().text();
        if (/api[_\s-]?key|api_key_invalid|expired|permission/i.test(preview)) {
          break;
        }
        const isGenericInvalidArg = /invalid argument|invalid_argument/i.test(preview);
        if (reqOpts.thinkingConfig && (/thinking/i.test(preview) || isGenericInvalidArg)) {
          reqOpts = { ...reqOpts, thinkingConfig: null };
          response = await doFetch(reqOpts);
        } else if (reqOpts.includeMaxTokens && (/maxOutputTokens|token/i.test(preview) || isGenericInvalidArg)) {
          reqOpts = { ...reqOpts, includeMaxTokens: false };
          response = await doFetch(reqOpts);
        } else if (reqOpts.useJsonMime && (/mime|json/i.test(preview) || isGenericInvalidArg)) {
          reqOpts = { ...reqOpts, useJsonMime: false };
          response = await doFetch(reqOpts);
        } else {
          break;
        }
      }
      if (SERVER_TRANSIENT_GEMINI_STATUSES.has(response.status)) {
        await sleepMsServer(1200);
        response = await doFetch(reqOpts);
      }
    } catch (netErr) {
      primaryErr = netErr;
      continue;
    }

    if (response.ok) {
      const data = await response.json();
      const textContent = extractServerGeminiResponseText(data);
      const finishReason = data?.candidates?.[0]?.finishReason || '';
      const meta = data?.usageMetadata || {};
      const promptTokens = Number(meta.promptTokenCount) || 0;
      const completionTokens = (Number(meta.candidatesTokenCount) || 0) + (Number(meta.thoughtsTokenCount) || 0);
      const totalTokens = Number(meta.totalTokenCount) || (promptTokens + completionTokens);
      const usage = recordServerAiUsage(store, {
        taskType,
        provider: 'gemini',
        model: modelId,
        username: actorUsername,
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: totalTokens
      });
      if (!expectJson) {
        if (!textContent) {
          primaryErr = new Error(`AI (${modelId}) không trả về nội dung text.`);
          continue;
        }
        return { text: textContent, usedModel: modelId, usage };
      }
      const parsed = safeParseServerAiJson(textContent);
      if (!parsed || finishReason === 'MAX_TOKENS') {
        const tailPreview = String(textContent || '').slice(-200).replace(/\s+/g, ' ');
        console.warn(
          `[AI Parse Error] provider=gemini model=${modelId} task=${taskType} finish_reason=${finishReason || 'unknown'} completion_tokens=${completionTokens} tail="${tailPreview}"`
        );
        primaryErr = new Error(
          finishReason === 'MAX_TOKENS'
            ? `Phản hồi JSON từ ${modelId} quá dài bị cắt cụt (MAX_TOKENS, completion_tokens=${completionTokens}).`
            : `AI (${modelId}) không trả về JSON hợp lệ (finish_reason=${finishReason || 'unknown'}, completion_tokens=${completionTokens}).`
        );
        continue;
      }
      return { parsed, text: textContent, usedModel: modelId, usage };
    }

    const errText = await response.text();
    if (
      response.status === 404 ||
      /not found|no longer available|not supported|modality is not enabled|image input modality|unsupported.*modality|does not support.*image/i.test(
        errText
      )
    ) {
      if (!notFoundErr) notFoundErr = new Error(`Model AI (${modelId}) không khả dụng hoặc đã ngừng hỗ trợ.`);
      continue;
    }
    if (SERVER_TRANSIENT_GEMINI_STATUSES.has(response.status)) {
      primaryErr = new Error(`Máy chủ Gemini tạm quá tải (${response.status}), đã thử model ${modelId}.`);
      continue;
    }
    throw new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 220)}`);
  }

  throw primaryErr || notFoundErr || new Error('Không tìm thấy model Gemini khả dụng hoặc máy chủ AI tạm quá tải (503).');
}

const SERVER_MAX_AI_AUDIO_SINGLE_CLIP_BYTES = 12 * 1024 * 1024;

export function detectAudioMimeFromBuffer(buf, fallbackMime = '', urlHint = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;
  // Reject HTML / JSON / XML error payloads mistakenly returned as 200 OK
  const headText = buf.subarray(0, Math.min(buf.length, 96)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<error') ||
    headText.startsWith('{') ||
    headText.startsWith('[')
  ) {
    return null;
  }

  // Binary audio magic bytes detection
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'audio/webm';
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'audio/mp4';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') {
    return 'audio/ogg';
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WAVE') {
    return 'audio/wav';
  }
  if (
    buf.subarray(0, 3).toString('ascii') === 'ID3' ||
    (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
  ) {
    return 'audio/mpeg';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'fLaC') {
    return 'audio/flac';
  }

  const hintLower = String(urlHint || '').split('?')[0].toLowerCase();
  if (hintLower.endsWith('.m4a') || hintLower.endsWith('.mp4')) return 'audio/mp4';
  if (hintLower.endsWith('.mp3')) return 'audio/mpeg';
  if (hintLower.endsWith('.ogg') || hintLower.endsWith('.opus')) return 'audio/ogg';
  if (hintLower.endsWith('.wav')) return 'audio/wav';
  if (hintLower.endsWith('.webm')) return 'audio/webm';

  const cleanFallback = String(fallbackMime || '').split(';')[0].trim().toLowerCase();
  if (cleanFallback.startsWith('audio/')) return cleanFallback;
  return 'audio/webm';
}

export async function loadAudioBufferForGrading(store, rec = {}) {
  let audioBuffer = null;
  let resolvedMime = cleanAudioMimeType(rec.mimeType);
  const rawUrl = String(rec.audioUrl || '').trim();

  // Extract safeId from rec.audioId OR fallback from rec.audioUrl (/api/sync/audio/<id> or /audio/<id>.<ext>)
  let safeId = sanitizeAudioId(rec.audioId || '');
  if (!safeId && rawUrl) {
    const apiAudioMatch = rawUrl.match(/\/api\/sync\/audio\/([^/?#]+)/i);
    if (apiAudioMatch?.[1]) {
      try {
        safeId = sanitizeAudioId(decodeURIComponent(apiAudioMatch[1]));
      } catch {
        safeId = sanitizeAudioId(apiAudioMatch[1]);
      }
    } else {
      const r2KeyMatch = rawUrl.match(/\/audio\/([a-zA-Z0-9._-]{4,160})(?:\?|$)/i);
      if (r2KeyMatch?.[1]) {
        const stem = r2KeyMatch[1].replace(/\.(?:webm|m4a|mp4|ogg|mp3|wav)$/i, '');
        safeId = sanitizeAudioId(stem);
      }
    }
  }

  const acceptCandidateBuffer = (buf, candidateMime = '') => {
    if (!Buffer.isBuffer(buf) || buf.length <= 256) return false;
    const detected = detectAudioMimeFromBuffer(buf, candidateMime || resolvedMime, rawUrl);
    if (!detected) return false;
    audioBuffer = buf;
    resolvedMime = cleanAudioMimeType(detected);
    return true;
  };

  if (safeId) {
    const saved = loadAudioRecord(store, safeId);
    if (saved?.buffer?.length > 256) {
      acceptCandidateBuffer(saved.buffer, saved.meta?.mimeType || resolvedMime);
    }
  }

  // Fallback 1: Download stored audio directly from Cloudflare R2 S3 when not cached on local disk/RAM
  // Uses isR2S3Configured() so Presigned URL setups (without R2_PUBLIC_URL) still download binary audio reliably!
  if (!audioBuffer && (isR2S3Configured() || isR2Configured())) {
    const candidateKeys = [];
    const r2PathMatch = rawUrl.match(/\/(audio\/[a-zA-Z0-9._-]{4,160})(?:\?|$)/);
    if (r2PathMatch?.[1]) {
      candidateKeys.push(r2PathMatch[1]);
    }
    if (safeId) {
      const preferredExt = inferAudioExtension(resolvedMime);
      const exts = Array.from(new Set([preferredExt, 'webm', 'm4a', 'mp4', 'ogg', 'mp3', 'wav']));
      for (const ext of exts) {
        const key = `audio/${safeId}.${ext}`;
        if (!candidateKeys.includes(key)) candidateKeys.push(key);
      }
    }
    for (const key of candidateKeys) {
      try {
        const dl = await downloadBufferFromR2(key);
        if (dl?.ok && Buffer.isBuffer(dl.buffer) && dl.buffer.length > 256) {
          if (acceptCandidateBuffer(dl.buffer, dl.contentType || resolvedMime)) {
            break;
          }
        }
      } catch (_r2Err) {}
    }
  }

  // Fallback 2: Fetch direct HTTPS audio URL (e.g. R2 public/presigned URL) with strict MIME & magic-byte validation
  if (!audioBuffer && /^https:\/\//i.test(rawUrl)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    timer.unref?.();
    try {
      const resp = await fetch(rawUrl, { signal: controller.signal, redirect: 'follow' });
      if (resp.ok) {
        const ct = String(resp.headers.get('content-type') || '').toLowerCase();
        const isObviouslyTextOrJson =
          ct.startsWith('text/') || ct.includes('application/json') || ct.includes('application/xml');
        if (!isObviouslyTextOrJson) {
          const ab = await resp.arrayBuffer();
          if (ab.byteLength > 256 && ab.byteLength <= SERVER_MAX_AI_AUDIO_SINGLE_CLIP_BYTES) {
            acceptCandidateBuffer(Buffer.from(ab), ct || resolvedMime);
          }
        }
      }
    } catch (_fetchErr) {
    } finally {
      clearTimeout(timer);
    }
  }

  // Fallback 3: Inline base64 payload sent by client
  if (!audioBuffer && rec.inlineAudioBase64) {
    const rawB64 = String(rec.inlineAudioBase64).replace(/^data:[^;]+;base64,/, '');
    if (rawB64) {
      acceptCandidateBuffer(Buffer.from(rawB64, 'base64'), resolvedMime);
    }
  }

  return { audioBuffer, resolvedMime };
}

async function gradeSpeakingWithGeminiServer({ apiKey, store, testTitle, partMode, recordings, actorUsername = '' }) {
  // Load local/R2 audio binaries with bounded concurrency (4) so 23-question full mock tests
  // do not waste 10-15s downloading R2 objects sequentially before AI grading even starts!
  const loadedItems = new Array(recordings.length);
  const AUDIO_LOAD_CONCURRENCY = 4;
  let audioLoadCursor = 0;
  const runAudioLoader = async () => {
    while (audioLoadCursor < recordings.length) {
      const i = audioLoadCursor;
      audioLoadCursor += 1;
      const rec = recordings[i] || {};
      const stableQid = String(rec.questionId || `q_${i + 1}`);
      const { audioBuffer, resolvedMime } = await loadAudioBufferForGrading(store, rec);
      // Enforce per-clip limit (12 MB) here; per-batch 15 MB budget is enforced inside gradeBatch()
      // so full 23-question tests never strip audio from Part 3 questions!
      let hasAudioBinary = Boolean(
        audioBuffer && audioBuffer.length > 256 && audioBuffer.length <= SERVER_MAX_AI_AUDIO_SINGLE_CLIP_BYTES
      );
      if (audioBuffer && audioBuffer.length > SERVER_MAX_AI_AUDIO_SINGLE_CLIP_BYTES) {
        console.warn(`[AI Speaking] Single clip too large (${audioBuffer.length} bytes); omitting binary for q=${stableQid}`);
        hasAudioBinary = false;
      }
      loadedItems[i] = {
        index: i,
        qid: stableQid,
        rec: { ...rec, questionId: stableQid, hasAudioBinary, mimeType: resolvedMime },
        audioBuffer: hasAudioBinary ? audioBuffer : null,
        resolvedMime
      };
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(AUDIO_LOAD_CONCURRENCY, Math.max(1, recordings.length)) }, () => runAudioLoader())
  );

  // Option 1 Hybrid Acoustic Layer: run Azure Speech Pronunciation Assessment in parallel when configured
  const acousticByQid = new Map();
  let acousticAggregate = null;
  const acousticNoteByQid = new Map();
  if (isAzureSpeechConfigured(store)) {
    const acousticResults = await Promise.all(
      loadedItems.map(async (item) => {
        if (!item.audioBuffer) return null;
        const res = await assessPronunciationWithAzure({
          buffer: item.audioBuffer,
          mimeType: item.resolvedMime,
          referenceText: item.rec.clientTranscript || '',
          store
        });
        return res ? { qid: item.qid, res } : null;
      })
    );
    const validAcoustic = acousticResults.filter(Boolean);
    if (validAcoustic.length > 0) {
      let sumPr = 0;
      let sumFl = 0;
      let prCount = 0;
      let flCount = 0;
      validAcoustic.forEach(({ qid, res }) => {
        acousticByQid.set(qid, res);
        if (res.mappedPronunBand > 0) {
          sumPr += res.mappedPronunBand;
          prCount += 1;
        }
        if (res.mappedFluencyBand > 0) {
          sumFl += res.mappedFluencyBand;
          flCount += 1;
        }
        const weakWords = (res.pronunciationAnnotations || []).map(a => a.exactText).slice(0, 4).join(', ');
        acousticNoteByQid.set(
          qid,
          `q=${qid}: Accuracy=${Math.round(res.accuracyScore)}/100, Fluency=${Math.round(res.fluencyScore)}/100, Prosody=${Math.round(res.prosodyScore)}/100, LongPauses=${res.longPauseCount}${weakWords ? `, WeakWords=[${weakWords}]` : ''}`
        );
      });
      acousticAggregate = {
        provider: 'azure_speech',
        mappedPronunBand: prCount > 0 ? roundSpeakingBand(sumPr / prCount) : null,
        mappedFluencyBand: flCount > 0 ? roundSpeakingBand(sumFl / flCount) : null
      };
    }
  }

  const preparedItems = loadedItems.map(item => {
    const ac = acousticByQid.get(item.qid);
    const recWithAcoustic = ac
      ? {
          ...item.rec,
          acousticNote: `Accuracy ${Math.round(ac.accuracyScore)}/100, Fluency ${Math.round(ac.fluencyScore)}/100, Prosody ${Math.round(ac.prosodyScore)}/100, Pauses ${ac.longPauseCount}`
        }
      : item.rec;
    const isSpoken =
      (Number(recWithAcoustic.durationSec) || 0) >= 1 &&
      (recWithAcoustic.hasAudioBinary || String(recWithAcoustic.clientTranscript || '').trim().length >= 3);
    return { ...item, rec: recWithAcoustic, isSpoken };
  });

  const spokenItems = preparedItems.filter(it => it.isSpoken);
  if (spokenItems.length === 0) {
    return simulateAISpeakingGrading({ testTitle, partMode, recordings: preparedItems.map(it => it.rec) });
  }

  const speakingMaxTokens = Math.max(8192, Number(AI_TASK_MAX_TOKENS.grade_speaking) || 8192);

  // Helper: grade a small batch (1-2 questions) so output JSON never truncates and EVERY question gets full annotations + 4 improved versions
  const gradeBatch = async (batchItems) => {
    let batchAudioBytes = 0;
    const batchAudioParts = [];
    const batchRecs = batchItems.map(it => {
      if (it.audioBuffer && it.rec.hasAudioBinary && batchAudioBytes + it.audioBuffer.length <= SERVER_MAX_AI_AUDIO_TOTAL_BYTES) {
        batchAudioBytes += it.audioBuffer.length;
        batchAudioParts.push({
          inlineData: {
            mimeType: it.resolvedMime,
            data: it.audioBuffer.toString('base64')
          }
        });
        return it.rec;
      }
      return { ...it.rec, hasAudioBinary: false };
    });
    const batchHasAudio = batchAudioParts.length > 0;
    const batchHasTranscript = batchRecs.some(r => String(r.clientTranscript || '').trim().length >= 3);
    const batchAcousticSummary = batchItems
      .map(it => acousticNoteByQid.get(it.qid))
      .filter(Boolean)
      .join('\n');

    const promptText = buildSpeakingExaminerPrompt({
      testTitle,
      partMode,
      recordings: batchRecs,
      acousticSummary: batchAcousticSummary
    });

    try {
      const res = await callGeminiServerJson({
        apiKey,
        requestParts: [{ text: promptText }, ...batchAudioParts],
        temperature: 0.12,
        maxOutputTokens: speakingMaxTokens,
        taskType: 'grade_speaking',
        expectJson: true,
        store,
        actorUsername
      });
      return {
        parsed: res.parsed,
        usedModel: res.usedModel,
        fellBackToTranscriptOnly: false
      };
    } catch (audioErr) {
      if (batchHasAudio && batchHasTranscript) {
        console.warn(
          `[AI Speaking Audio Retry -> Transcript] actor=${actorUsername || 'unknown'} batch=${batchItems.map(i => i.qid).join(',')} reason="${audioErr?.message || audioErr}"`
        );
        const txOnlyRecs = batchRecs.map(r => ({ ...r, hasAudioBinary: false }));
        const txOnlyPrompt = buildSpeakingExaminerPrompt({
          testTitle,
          partMode,
          recordings: txOnlyRecs,
          acousticSummary: batchAcousticSummary
        });
        const retryRes = await callGeminiServerJson({
          apiKey,
          requestParts: [{ text: txOnlyPrompt }],
          temperature: 0.12,
          maxOutputTokens: speakingMaxTokens,
          taskType: 'grade_speaking',
          expectJson: true,
          store,
          actorUsername
        });
        return {
          parsed: retryRes.parsed,
          usedModel: retryRes.usedModel,
          fellBackToTranscriptOnly: true
        };
      }
      throw audioErr;
    }
  };

  // Chunk spoken questions into batches of max 2 questions to prevent LLM from stopping after Q1 or truncating JSON
  const SPEAKING_GRADE_BATCH_SIZE = 2;
  const batches = [];
  for (let i = 0; i < spokenItems.length; i += SPEAKING_GRADE_BATCH_SIZE) {
    batches.push(spokenItems.slice(i, i + SPEAKING_GRADE_BATCH_SIZE));
  }

  const batchResults = new Array(batches.length);
  const batchErrors = [];
  // Bounded parallel batch execution (default 3 workers -> 23 questions / 12 batches complete in 4 waves,
  // avoiding Railway proxy timeouts while staying safe under Gemini/OpenRouter RPM limits).
  const envConc = Number(process.env.SPEAKING_GRADE_CONCURRENCY);
  const CONCURRENCY = Number.isFinite(envConc) && envConc >= 1 ? Math.min(4, Math.floor(envConc)) : 3;
  let nextBatchCursor = 0;
  const runWorker = async workerIdx => {
    // Small initial stagger (120ms/worker) avoids simultaneous millisecond burst against AI RPM limiters
    if (workerIdx > 0) await sleepMsServer(workerIdx * 120);
    while (nextBatchCursor < batches.length) {
      const idx = nextBatchCursor;
      nextBatchCursor += 1;
      try {
        batchResults[idx] = await gradeBatch(batches[idx]);
      } catch (batchErr) {
        batchErrors.push(batchErr);
        batchResults[idx] = null;
      }
    }
  };
  await Promise.allSettled(
    Array.from({ length: Math.min(CONCURRENCY, batches.length) }, (_, workerIdx) => runWorker(workerIdx))
  );
  if (batchResults.every(r => !r?.parsed) && batchErrors.length > 0) {
    throw batchErrors[0];
  }

  const evalByQid = new Map();
  const transcriptOnlyQids = new Set();
  const parsedBatchObjects = [];
  let usedModel = 'gemini-audio';

  const isSubstantiveQEval = (ev) =>
    Boolean(
      ev &&
        typeof ev === 'object' &&
        (String(ev.transcript || '').trim().length > 0 ||
          (ev.criteriaAnnotations && typeof ev.criteriaAnnotations === 'object') ||
          (ev.improvedVersions && typeof ev.improvedVersions === 'object') ||
          String(ev.upgradedSample || '').trim().length > 0)
    );

  batches.forEach((batchItems, bIdx) => {
    const bRes = batchResults[bIdx];
    if (!bRes?.parsed) return;
    if (bRes.usedModel) usedModel = bRes.usedModel;
    parsedBatchObjects.push(bRes.parsed);
    if (bRes.fellBackToTranscriptOnly) {
      batchItems.forEach(it => transcriptOnlyQids.add(it.qid));
    }
    const qList = Array.isArray(bRes.parsed.questionEvaluations) ? bRes.parsed.questionEvaluations : [];
    const byId = new Map(qList.map(ev => [String(ev?.questionId || ''), ev]));
    batchItems.forEach((item, localIdx) => {
      const hit = byId.get(item.qid) || (qList.length === batchItems.length ? qList[localIdx] : null);
      if (isSubstantiveQEval(hit)) {
        evalByQid.set(item.qid, { ...hit, questionId: item.qid });
      }
    });
  });

  // Completeness safety net: if the LLM skipped any spoken question inside a 2-question batch, retry in parallel (bounded concurrency 2)
  const missingSpokenItems = spokenItems.filter(it => !evalByQid.has(it.qid));
  if (missingSpokenItems.length > 0) {
    console.warn(
      `[AI Speaking Completeness Retry] actor=${actorUsername || 'unknown'} missing=${missingSpokenItems.map(i => i.qid).join(',')}`
    );
    let retryCursor = 0;
    const runRetryWorker = async () => {
      while (retryCursor < missingSpokenItems.length) {
        const item = missingSpokenItems[retryCursor];
        retryCursor += 1;
        try {
          const singleRes = await gradeBatch([item]);
          if (singleRes?.usedModel) usedModel = singleRes.usedModel;
          if (singleRes?.fellBackToTranscriptOnly) transcriptOnlyQids.add(item.qid);
          const qList = Array.isArray(singleRes?.parsed?.questionEvaluations) ? singleRes.parsed.questionEvaluations : [];
          const hit = qList.find(ev => String(ev?.questionId || '') === item.qid) || qList[0];
          if (isSubstantiveQEval(hit)) {
            evalByQid.set(item.qid, { ...hit, questionId: item.qid });
            parsedBatchObjects.push(singleRes.parsed);
          }
        } catch (retryErr) {
          console.warn(`[AI Speaking Single Retry Failed] q=${item.qid} err="${retryErr?.message || retryErr}"`);
        }
      }
    };
    await Promise.allSettled(
      Array.from({ length: Math.min(2, missingSpokenItems.length) }, () => runRetryWorker())
    );
  }

  // If AI completely failed to evaluate the spoken questions (or failed majority), surface an explicit error
  // instead of silently saving fake 0.0 / 2.0 scores!
  const remainingUnscoredSpoken = spokenItems.filter(it => !evalByQid.has(it.qid));
  if (
    spokenItems.length > 0 &&
    (evalByQid.size === 0 || remainingUnscoredSpoken.length >= Math.ceil(spokenItems.length * 0.5))
  ) {
    const detail = batchErrors[0]?.message || 'AI không trả về dữ liệu chấm hợp lệ';
    throw new Error(
      `Không thể chấm đầy đủ bài Speaking (${remainingUnscoredSpoken.length}/${spokenItems.length} câu lỗi kết nối/timeout: ${detail}). Vui lòng bấm "AI Chấm Lại Từ Ghi Âm".`
    );
  }

  // Merge all per-question evaluations & compute global criteria/overall across EVERY graded spoken question
  const mergedQuestionEvaluations = preparedItems.map(item => {
    const found = evalByQid.get(item.qid);
    if (found) return found;
    return {
      questionId: item.qid,
      speechStatus: item.isSpoken ? 'no_speech' : 'no_speech',
      transcript: item.rec.clientTranscript || '(Không thu được giọng nói — kiểm tra lại micro)',
      isInvalidSpeech: !item.isSpoken,
      isOffTopic: false,
      band: 0,
      criteria: { fc: 0, lr: 0, gra: 0, pr: 0 },
      feedback: item.isSpoken
        ? 'Không nhận được phân tích AI cho câu này. Vui lòng bấm "AI Chấm Lại Từ Ghi Âm".'
        : 'Không thu được giọng nói (kiểm tra lại micro) (0.0).',
      grammarVocabularyFixes: [],
      sentenceImprovements: [],
      vocabularyUpgrades: [],
      upgradedSample: ''
    };
  });

  const gradedSpokenEvals = spokenItems.map(it => evalByQid.get(it.qid)).filter(Boolean);
  const avgCriterionMetric = (getter) => {
    const vals = gradedSpokenEvals.map(getter).map(Number).filter(v => Number.isFinite(v) && v > 0);
    if (vals.length === 0) return 0;
    return roundSpeakingCriterionBand(vals.reduce((s, v) => s + v, 0) / vals.length);
  };

  const singleParsed = parsedBatchObjects.length === 1 ? parsedBatchObjects[0] : null;
  const mergedCriteria =
    singleParsed?.criteria && gradedSpokenEvals.length <= 2
      ? {
          fc: roundSpeakingCriterionBand(singleParsed.criteria.fc ?? singleParsed.overallBand),
          lr: roundSpeakingCriterionBand(singleParsed.criteria.lr ?? singleParsed.overallBand),
          gra: roundSpeakingCriterionBand(singleParsed.criteria.gra ?? singleParsed.overallBand),
          pr: roundSpeakingCriterionBand(singleParsed.criteria.pr ?? singleParsed.overallBand)
        }
      : {
          fc: avgCriterionMetric(ev => ev?.criteria?.fc ?? ev?.band),
          lr: avgCriterionMetric(ev => ev?.criteria?.lr ?? ev?.band),
          gra: avgCriterionMetric(ev => ev?.criteria?.gra ?? ev?.band),
          pr: avgCriterionMetric(ev => ev?.criteria?.pr ?? ev?.band)
        };
  const mergedOverall = roundSpeakingBand(
    ((Number(mergedCriteria.fc) || 0) +
      (Number(mergedCriteria.lr) || 0) +
      (Number(mergedCriteria.gra) || 0) +
      (Number(mergedCriteria.pr) || 0)) /
      4
  );

  const collectUniqueStrings = (extractor, limit = 5) => {
    const out = [];
    const seen = new Set();
    parsedBatchObjects.forEach(p => {
      const arr = extractor(p);
      (Array.isArray(arr) ? arr : [arr]).forEach(s => {
        const clean = String(s || '').trim();
        if (!clean) return;
        const k = clean.toLowerCase();
        if (seen.has(k) || out.length >= limit) return;
        seen.add(k);
        out.push(clean);
      });
    });
    return out;
  };

  const mergedParsed = {
    overallBand: mergedOverall,
    criteria: mergedCriteria,
    criteriaEvidence: {
      fc: collectUniqueStrings(p => p?.criteriaEvidence?.fc, 3).join(' '),
      lr: collectUniqueStrings(p => p?.criteriaEvidence?.lr, 3).join(' '),
      gra: collectUniqueStrings(p => p?.criteriaEvidence?.gra, 3).join(' '),
      pr: collectUniqueStrings(p => p?.criteriaEvidence?.pr, 3).join(' ')
    },
    overallFeedback:
      singleParsed?.overallFeedback ||
      collectUniqueStrings(p => p?.overallFeedback, 3).join('\n\n') ||
      `Đã chấm AI chi tiết ${gradedSpokenEvals.length}/${spokenItems.length} câu trả lời Speaking theo chuẩn giám khảo IELTS thực tế.`,
    strengths: collectUniqueStrings(p => p?.strengths, 4),
    improvements: collectUniqueStrings(p => p?.improvements, 6),
    questionEvaluations: mergedQuestionEvaluations
  };

  const effectiveRecordings = preparedItems.map(item =>
    transcriptOnlyQids.has(item.qid) && !acousticByQid.has(item.qid)
      ? { ...item.rec, hasAudioBinary: false }
      : item.rec
  );
  const anyEffectiveAudio = effectiveRecordings.some(r => r.hasAudioBinary);
  const effectiveGradedMode = anyEffectiveAudio
    ? (acousticAggregate ? 'azure_hybrid' : 'gemini_audio')
    : 'gemini_transcript_only';

  return normalizeSpeakingEvaluation({
    parsed: mergedParsed,
    recordings: effectiveRecordings,
    usedModel,
    gradedMode: effectiveGradedMode,
    acousticByQid,
    acousticAggregate
  });
}

const IMMEDIATE_PERSIST_ACTIONS = new Set([
  'UPSERT_TEST',
  'UPSERT_TESTS_BULK',
  'UPSERT_USER',
  'UPSERT_USERS_BULK',
  'RESET_USER_PASSWORD',
  'SET_USER_SUSPENDED',
  'FORCE_LOGOUT_USER',
  'DELETE_USER',
  'DELETE_USERS_BULK',
  'UPSERT_CLASS',
  'DELETE_CLASS',
  'UPDATE_CLASS_MEMBERS',
  'ASSIGN_TEST_CLASSES',
  'ASSIGN_FOLDER_CLASSES',
  'RENAME_DAILY_FOLDER',
  'UPSERT_DAILY_FOLDER',
  'DELETE_DAILY_FOLDER',
  'MOVE_TESTS_TO_DAILY_FOLDER',
  'BULK_UPDATE_TEST_HASHTAGS',
  'UPSERT_CUSTOM_TITLE',
  'DELETE_CUSTOM_TITLE',
  'GRANT_USER_TITLES',
  'TOGGLE_USER_COVER_UNLOCK',
  'TOGGLE_USER_SUBSCRIPTION',
  'REDEEM_REAL_EXAM_CREDIT',
  'REQUEST_COVER_UNLOCK',
  'REPORT_DONATE_PAYMENT',
  'CONFIRM_PAYMENT_TRANSACTION',
  'DELETE_PAYMENT_TRANSACTION',
  'UPDATE_PAYMENT_CONFIG',
  'SET_HIDDEN_PRESET_VOCAB_KEYS',
  'UPSERT_SPEAKING_FORECAST',
  'UPSERT_ATTEMPT',
  'TEACHER_OVERRIDE_ATTEMPT_SCORE',
  'ADMIN_GRANT_GACHA_WISHES',
  'ADMIN_SET_GACHA_BANNER_CONFIG',
  'DELETE_TEST',
  'RESTORE_DELETED_TEST',
  'PURGE_DELETED_TEST',
  'PURGE_DELETED_TEST',
  'UPSERT_VOUCHER',
  'TOGGLE_VOUCHER',
  'DELETE_VOUCHER',
  'REDEEM_VOUCHER',
  'UPSERT_SRS_CARD',
  'REVIEW_SRS_CARD',
  'DELETE_SRS_CARD',
  'SUBMIT_PRACTICE_GAME_SCORE',
  'KNIGHT_EXCHANGE_GOLD_FOR_WISHES',
  'KNIGHT_PVP_SYNC_COMBAT',
  'KNIGHT_PVP_FINISH_NPC_MATCH',
  'SEED_DEFAULTS'
]);

export function attachSyncMiddleware(
  middlewares,
  store,
  sseClients,
  onChanged = null,
  {
    syncFromDiskIfNewer = null,
    onFlush = null,
    sendMailFn = sendTransactionalEmail,
    telemetry = null,
    notifier = telegramNotifier,
    backupScheduler = null,
    financeScheduler = null
  } = {}
) {
  if (store && typeof store === 'object') {
    store._notifier = notifier;
  }
  const sseClientUsers = new WeakMap();
  let broadcastTimer = null;
  const activeTelemetry = telemetry || createSystemTelemetry();
  const trackRequestsInternally = !telemetry;

  activeTelemetry.setSsePresenceProvider(() => {
    const sseUsers = [];
    for (const sseRes of sseClients) {
      const info = sseClientUsers.get(sseRes);
      if (info?.username) {
        const u = store.users?.[info.username];
        sseUsers.push({
          username: info.username,
          name: u?.name || info.username,
          role: u?.role || 'student',
          isSuperAdmin: Boolean(u?.isSuperAdmin)
        });
      }
    }
    return { sseConnections: sseClients.size, sseUsers };
  });

  const matchesIfNoneMatch = (ifNoneMatchHeader, etag) => {
    if (!ifNoneMatchHeader || !etag) return false;
    const target = String(etag).replace(/^W\//i, '').trim();
    return String(ifNoneMatchHeader)
      .split(',')
      .some(part => {
        const clean = part.trim();
        return clean === '*' || clean.replace(/^W\//i, '').trim() === target;
      });
  };

  const computeStateEtag = (viewerUser, todayKey, scope = 'full', pin = '') => {
    const cleanScope = ['full', 'catalog', 'live', 'game'].includes(scope) ? scope : 'full';
    const cleanPin = cleanScope === 'game' ? String(pin || '').trim().slice(0, 32) : '';
    const bootShort = String(store._bootId || '').slice(0, 8);
    const viewerSig = viewerUser
      ? `${viewerUser.username}:${viewerUser.role}:${viewerUser.tokenVersion || 1}`
      : 'anon';
    const catVer = Number(store.catalogVersion) || 1;
    const liveVer = Number(store.liveVersion) || Math.max(1, Number(store.version) || 1);
    const gameVer = Number(store.gameVersion) || 1;
    const aiFlag = getEffectiveGeminiKey(store) ? '1' : '0';
    const mailFlag = getEffectiveMailConfig(store).configured ? '1' : '0';
    const etFlag = store.essayTownConfig?.studentAccess ? '1' : '0';

    let versionSig = `${store.version}:${catVer}:${liveVer}`;
    let extraSig = `${aiFlag}|${mailFlag}|${etFlag}`;
    if ((cleanScope === 'catalog' || cleanScope === 'full') && viewerUser && viewerUser.role !== 'teacher') {
      const nowEtagMs = Date.now();
      const submittedIds = (store.attempts || [])
        .filter(a => a && (a.studentId === viewerUser.username || a.studentUsername === viewerUser.username))
        .map(a => a.testId)
        .filter(Boolean)
        .sort()
        .join(',');
      const viewerRec = store.users?.[viewerUser.username] || viewerUser;
      const purchasedIds = Array.isArray(viewerRec?.purchasedTestIds)
        ? viewerRec.purchasedTestIds.map(String).filter(Boolean).sort().join(',')
        : '';
      const prefix = `${viewerUser.username}::`;
      const unlockedSet = new Set();
      const collectUnlocks = (obj, memMap) => {
        if (obj && typeof obj === 'object') {
          Object.entries(obj).forEach(([k, ts]) => {
            if (k.startsWith(prefix) && Number(ts) > 0 && nowEtagMs - Number(ts) <= EXAM_PASSWORD_UNLOCK_TTL_MS) {
              unlockedSet.add(k.slice(prefix.length));
            }
          });
        }
        if (memMap instanceof Map) {
          for (const k of memMap.keys()) {
            if (typeof k === 'string' && k.startsWith(prefix)) {
              unlockedSet.add(k.slice(prefix.length));
            }
          }
        }
      };
      collectUnlocks(store.unlockedExamRooms, store._unlockedExamRooms);
      collectUnlocks(store.unlockedSpeakingRooms, store._unlockedSpeakingRooms);
      const vipFlag = Number(viewerRec?.aieoVipExpiresAt) > nowEtagMs ? 'vip' : '';
      const sigRaw = `${submittedIds}|p:${purchasedIds}|u:${Array.from(unlockedSet).sort().join(',')}|${vipFlag}`;
      const viewerAccessHash = crypto.createHash('sha1').update(sigRaw).digest('hex').slice(0, 12);
      if (cleanScope === 'catalog') {
        versionSig = `c${catVer}`;
        extraSig = viewerAccessHash;
      } else {
        extraSig = `${aiFlag}|${mailFlag}|${viewerAccessHash}`;
      }
    } else if (cleanScope === 'catalog') {
      versionSig = `c${catVer}`;
      extraSig = 'staff';
    } else if (cleanScope === 'game') {
      versionSig = `g${gameVer}`;
      extraSig = cleanPin ? `pin:${cleanPin}` : 'game';
    } else if (cleanScope === 'live') {
      versionSig = `l${liveVer}:${gameVer}`;
    }

    const hash = crypto
      .createHash('sha1')
      .update(`${cleanScope}|${versionSig}|${bootShort}|${viewerSig}|${todayKey}|${extraSig}`)
      .digest('hex')
      .slice(0, 16);
    return `W/"${cleanScope[0]}${cleanPin ? 'p' : ''}-${versionSig}-${hash}"`;
  };

  const stateCompressedCache = new Map();
  const MAX_STATE_COMPRESSED_CACHE = 96;
  const viewerVersionToContentEtag = new Map();
  const MAX_VIEWER_ETAG_MAP = 512;

  const rememberVersionContentEtag = (versionEtag, contentEtag) => {
    if (!versionEtag || !contentEtag) return;
    if (viewerVersionToContentEtag.size >= MAX_VIEWER_ETAG_MAP) {
      const oldest = viewerVersionToContentEtag.keys().next().value;
      if (oldest) viewerVersionToContentEtag.delete(oldest);
    }
    viewerVersionToContentEtag.set(versionEtag, contentEtag);
  };

  const sendCachedCompressedState = (req, res, stateVersionKey, viewer, scope = 'full', { pin = '' } = {}) => {
    const cleanScope = ['full', 'catalog', 'live', 'game'].includes(scope) ? scope : 'full';
    const cleanPin = cleanScope === 'game' ? String(pin || '').trim().slice(0, 32) : '';
    const acceptEnc = String(req?.headers?.['accept-encoding'] || '').toLowerCase();
    const enc = /\bbr\b/.test(acceptEnc) ? 'br' : /\bgzip\b/.test(acceptEnc) ? 'gzip' : '';

    // Build viewer snapshot once and derive a stable content ETag (excluding volatile serverTime/version counters)
    // so idle users in other classes/rooms get 304 Not Modified (0 bytes) even when global store.liveVersion advances.
    const snapObj =
      cleanScope === 'game' && cleanPin
        ? buildSingleRoomSnapshotForViewer(store, viewer, cleanPin)
        : getSnapshotForViewer(store, viewer, { scope: cleanScope });
    const {
      serverTime: _volatileServerTime,
      version: _volatileVersion,
      liveVersion: _volatileLiveVer,
      gameVersion: _volatileGameVer,
      ...stablePayload
    } = snapObj;
    const viewerScopeTag = viewer ? `${viewer.username}:${viewer.role}:${viewer.tokenVersion || 1}` : 'anon';
    const contentHash = crypto
      .createHash('sha1')
      .update(`${cleanScope}|${cleanPin}|${viewerScopeTag}|`)
      .update(JSON.stringify(stablePayload, (k, v) => (k === 'serverNowMs' ? undefined : v)))
      .digest('hex')
      .slice(0, 16);
    const contentEtag = `W/"${cleanScope[0]}${cleanPin ? 'p' : ''}-${contentHash}"`;
    rememberVersionContentEtag(stateVersionKey, contentEtag);

    if (matchesIfNoneMatch(req?.headers?.['if-none-match'], contentEtag)) {
      res.statusCode = 304;
      res.setHeader('ETag', contentEtag);
      res.setHeader('Cache-Control', 'private, no-cache');
      res.setHeader('Vary', 'Accept-Encoding, Cookie');
      res.end();
      return;
    }

    const scopeVerTag =
      cleanScope === 'catalog'
        ? Number(store.catalogVersion) || 1
        : cleanScope === 'game'
        ? Number(store.gameVersion) || 1
        : cleanScope === 'live'
        ? Number(store.liveVersion) || Math.max(1, Number(store.version) || 1)
        : store.version;
    const cacheKey = `${contentEtag}:${cleanScope}:${cleanPin}:${scopeVerTag}:${enc || 'raw'}`;
    let entry = stateCompressedCache.get(cacheKey);
    if (!entry) {
      const jsonStr = JSON.stringify(snapObj);
      const rawBuf = Buffer.from(jsonStr, 'utf8');
      let bodyBuf = rawBuf;
      let usedEnc = '';
      if (rawBuf.length >= 512 && enc) {
        const compressed =
          enc === 'br'
            ? zlib.brotliCompressSync(rawBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
            : zlib.gzipSync(rawBuf, { level: 6 });
        if (compressed.length < rawBuf.length) {
          bodyBuf = compressed;
          usedEnc = enc;
        }
      }
      entry = { bodyBuf, usedEnc, rawLength: rawBuf.length };
      if (stateCompressedCache.size >= MAX_STATE_COMPRESSED_CACHE) {
        const oldest = stateCompressedCache.keys().next().value;
        if (oldest) stateCompressedCache.delete(oldest);
      }
      stateCompressedCache.set(cacheKey, entry);
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('ETag', contentEtag);
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('Vary', 'Accept-Encoding, Cookie');
    if (entry.usedEnc) {
      res.setHeader('Content-Encoding', entry.usedEnc);
    }
    res.setHeader('Content-Length', String(entry.bodyBuf.length));
    if (req?.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(entry.bodyBuf);
  };

  let pendingBroadcastScopes = new Set();
  let pendingBroadcastAll = false;
  let pendingIncludeStaff = false;
  let pendingTargetUsers = new Set();
  let pendingChangedPins = new Set();

  const bumpStoreScopeVersions = ({ catalog = false, live = false, game = false } = {}) => {
    store.version = (Number(store.version) || 0) + 1;
    if (catalog) store.catalogVersion = (Number(store.catalogVersion) || 1) + 1;
    if (live) store.liveVersion = (Number(store.liveVersion) || 1) + 1;
    if (game) store.gameVersion = (Number(store.gameVersion) || 1) + 1;
  };

  const broadcast = (batch = null) => {
    const todayKey = getVietnamDateKey(Date.now());
    const changedScopes = batch?.scopes?.length ? batch.scopes : ['live'];
    const broadcastAll = batch ? Boolean(batch.broadcastAll) : true;
    const includeStaff = batch ? Boolean(batch.includeStaff) : true;
    const targetUsersLower = new Set(
      (batch?.targetUsernames || []).map(u => String(u || '').trim().toLowerCase()).filter(Boolean)
    );
    const catVer = Number(store.catalogVersion) || 1;
    const liveVer = Number(store.liveVersion) || Math.max(1, Number(store.version) || 1);
    const gameVer = Number(store.gameVersion) || 1;

    const changedPins = Array.isArray(batch?.changedPins) ? batch.changedPins.filter(Boolean) : [];
    const singleChangedPin = changedPins.length === 1 ? changedPins[0] : '';

    const versionFrame = `event: sync_version\ndata: ${JSON.stringify({
      version: store.version,
      catalogVersion: catVer,
      liveVersion: liveVer,
      gameVersion: gameVer,
      changedScopes,
      ...(singleChangedPin ? { changedPin: singleChangedPin } : {}),
      bootId: store._bootId || '',
      buildId: store._buildId || '',
      dateKey: todayKey,
      serverTime: Date.now()
    })}\n\n`;
    const authInvalidFrame = `event: sync_version\ndata: ${JSON.stringify({
      version: store.version,
      catalogVersion: catVer,
      liveVersion: liveVer,
      gameVersion: gameVer,
      changedScopes: ['auth'],
      bootId: store._bootId || '',
      buildId: store._buildId || '',
      dateKey: todayKey,
      authInvalid: true
    })}\n\n`;
    for (const res of sseClients) {
      if (res.destroyed || res.writableEnded) {
        sseClients.delete(res);
        continue;
      }
      try {
        const sessionInfo = sseClientUsers.get(res);
        if (!sessionInfo?.username) continue;
        const matchedKey = findUserKeyInStore(store, sessionInfo.username);
        const userRec = matchedKey ? store.users?.[matchedKey] : null;
        const sessionStillValid = Boolean(userRec && (userRec.tokenVersion || 1) === sessionInfo.tokenVersion);
        if (!sessionStillValid) {
          res.write(authInvalidFrame);
          sessionInfo.lastSentVersion = store.version;
          sessionInfo.lastSentDateKey = todayKey;
          sseClients.delete(res);
          continue;
        }
        if (!broadcastAll) {
          const unameLower = String(sessionInfo.username).trim().toLowerCase();
          const isStaffUser = Boolean(userRec?.role === 'teacher' || userRec?.isSuperAdmin);
          const isTargeted = targetUsersLower.has(unameLower) || (includeStaff && isStaffUser);
          if (!isTargeted) continue;
        }
        if (
          sessionInfo.lastSentVersion === store.version &&
          sessionInfo.lastSentDateKey === todayKey
        ) {
          continue;
        }
        res.write(versionFrame);
        sessionInfo.lastSentVersion = store.version;
        sessionInfo.lastSentDateKey = todayKey;
      } catch (_err) {
        sseClients.delete(res);
      }
    }
  };

  // Coalesce burst mutations (e.g., 40 simultaneous exam submissions or rapid Game Arena updates)
  // into one scoped/targeted SSE fan-out pass
  const scheduleBroadcast = (delayMs = 120, meta = null) => {
    const scopes = Array.isArray(meta?.scopes) && meta.scopes.length > 0 ? meta.scopes : ['live'];
    scopes.forEach(s => pendingBroadcastScopes.add(s));
    if (meta?.changedPin) {
      pendingChangedPins.add(String(meta.changedPin).trim());
    }
    if (!meta || meta.broadcastAll !== false) {
      pendingBroadcastAll = true;
    } else {
      if (meta.includeStaff) pendingIncludeStaff = true;
      (meta.targetUsernames || []).forEach(u => {
        if (u) pendingTargetUsers.add(u);
      });
    }
    if (broadcastTimer) return;
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      const batch = {
        scopes: Array.from(pendingBroadcastScopes),
        broadcastAll: pendingBroadcastAll,
        includeStaff: pendingIncludeStaff,
        targetUsernames: Array.from(pendingTargetUsers),
        changedPins: Array.from(pendingChangedPins)
      };
      pendingBroadcastScopes = new Set();
      pendingBroadcastAll = false;
      pendingIncludeStaff = false;
      pendingTargetUsers = new Set();
      pendingChangedPins = new Set();
      broadcast(batch);
    }, delayMs);
    broadcastTimer.unref?.();
  };

  const sendDirectSseEvent = (eventName, dataObj, { targetUsernames = [], targetSid = '', staffOnly = false } = {}) => {
    const targetsLower = new Set(
      (Array.isArray(targetUsernames) ? targetUsernames : [])
        .map(u => String(u || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const cleanTargetSid = String(targetSid || '').trim();
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(dataObj)}\n\n`;
    let delivered = 0;
    for (const sseRes of sseClients) {
      if (sseRes.destroyed || sseRes.writableEnded) {
        sseClients.delete(sseRes);
        continue;
      }
      const info = sseClientUsers.get(sseRes);
      if (!info?.username) continue;
      const matchedKey = findUserKeyInStore(store, info.username);
      const userRec = matchedKey ? store.users?.[matchedKey] : null;
      if (!userRec || (userRec.tokenVersion || 1) !== info.tokenVersion || isUserSuspended(userRec)) {
        continue;
      }
      const isStaffUser = Boolean(userRec.role === 'teacher' || userRec.isSuperAdmin);
      if (staffOnly) {
        if (!isStaffUser) continue;
      } else {
        if (targetsLower.size > 0 && !targetsLower.has(String(info.username).trim().toLowerCase())) {
          continue;
        }
        if (cleanTargetSid && String(info.sid || '') !== cleanTargetSid) {
          continue;
        }
      }
      try {
        sseRes.write(frame);
        delivered += 1;
      } catch {
        sseClients.delete(sseRes);
      }
    }
    return delivered;
  };

  const isStudentOnlineViaSse = (username, boundSid = '') => {
    const uLower = String(username || '').trim().toLowerCase();
    if (!uLower) return false;
    const cleanBoundSid = String(boundSid || '').trim();
    for (const sseRes of sseClients) {
      if (sseRes.destroyed || sseRes.writableEnded) continue;
      const info = sseClientUsers.get(sseRes);
      if (!info?.username) continue;
      if (String(info.username).trim().toLowerCase() !== uLower) continue;
      if (cleanBoundSid && info.sid && info.sid !== cleanBoundSid) continue;
      return true;
    }
    return false;
  };

  const buildLiveExamMonitorList = (nowMs = Date.now()) => {
    pruneExpiredExamSessionsInRam(store, nowMs);
    const { sessions } = ensureExamSessionMaps(store);
    const rows = [];
    for (const sess of sessions.values()) {
      if (!sess || sess.endedAtMs || !sess.enableLiveMonitor) continue;
      const remainingServerSeconds = Math.max(0, Math.round((Number(sess.serverDeadlineMs || 0) - nowMs) / 1000));
      const violationCount = Array.isArray(sess.violations) ? sess.violations.length : 0;
      const tabSwitchCount = Number(sess.tabSwitchCount) || 0;
      const maxViolations = sess.maxViolations || 3;
      const onlineViaSse = isStudentOnlineViaSse(sess.username, sess.awaitingDeviceRebind ? '' : sess.boundSid);
      rows.push({
        examSessionId: sess.examSessionId,
        username: sess.username,
        studentName: sess.studentName || sess.username,
        testId: sess.testId,
        testTitle: sess.testTitle || sess.testId,
        currentSkill: sess.currentSkill || 'listening',
        remainingSeconds: Number.isFinite(Number(sess.remainingSeconds)) ? Number(sess.remainingSeconds) : remainingServerSeconds,
        remainingServerSeconds,
        serverStartedAtMs: sess.serverStartedAtMs,
        serverDeadlineMs: sess.serverDeadlineMs,
        extraSeconds: Number(sess.extraSeconds) || 0,
        gracePeriodMs: Number(sess.gracePeriodMs) || EXAM_GRACE_PERIOD_MS,
        violationCount,
        tabSwitchCount,
        maxViolations,
        exceededThreshold: tabSwitchCount >= maxViolations || violationCount >= maxViolations,
        recentViolations: Array.isArray(sess.violations) ? sess.violations.slice(-5).reverse() : [],
        awaitingDeviceRebind: Boolean(sess.awaitingDeviceRebind),
        hasDraftSnapshot: Boolean(sess.draftSnapshot),
        draftAnsweredCount: sess.draftSnapshot?.answers ? Object.keys(sess.draftSnapshot.answers).length : 0,
        onlineViaSse,
        lastHeartbeatAtMs: sess.lastHeartbeatAtMs || sess.serverStartedAtMs,
        warningsCount: Array.isArray(sess.warnings) ? sess.warnings.length : 0
      });
    }
    rows.sort((a, b) => {
      if (b.exceededThreshold !== a.exceededThreshold) return b.exceededThreshold ? 1 : -1;
      if (b.tabSwitchCount !== a.tabSwitchCount) return b.tabSwitchCount - a.tabSwitchCount;
      return (a.serverDeadlineMs || 0) - (b.serverDeadlineMs || 0);
    });
    return rows;
  };

  let lastMonitorPushAtMs = 0;
  const notifyStaffMonitorUpdate = ({ immediate = false } = {}) => {
    const nowMs = Date.now();
    if (!immediate && nowMs - lastMonitorPushAtMs < 1500) return;
    lastMonitorPushAtMs = nowMs;
    const activeCount = buildLiveExamMonitorList(nowMs).length;
    sendDirectSseEvent('proctor_monitor_update', { ts: nowMs, activeCount }, { staffOnly: true });
  };

  // Sweep expired 10-minute room chats, stale >24h room password unlocks, stale PvP matches,
  // Monday 00:00 VN weekly game score rollover, and quarterly PvP rank season reset
  const ROOM_UNLOCK_TTL_MS = 24 * 60 * 60 * 1000;
  const pruneExpiredRoomUnlocks = (nowMs) => {
    let pruned = false;
    const sweepObjAndMap = (objKey, mapKey) => {
      if (store[objKey] && typeof store[objKey] === 'object') {
        for (const [k, ts] of Object.entries(store[objKey])) {
          if (!Number.isFinite(Number(ts)) || nowMs - Number(ts) > ROOM_UNLOCK_TTL_MS) {
            delete store[objKey][k];
            pruned = true;
          }
        }
      }
      if (store[mapKey] instanceof Map) {
        for (const [k, ts] of store[mapKey].entries()) {
          if (!Number.isFinite(Number(ts)) || nowMs - Number(ts) > ROOM_UNLOCK_TTL_MS) {
            store[mapKey].delete(k);
          }
        }
      }
    };
    sweepObjAndMap('unlockedExamRooms', '_unlockedExamRooms');
    sweepObjAndMap('unlockedSpeakingRooms', '_unlockedSpeakingRooms');
    return pruned;
  };

  const chatSweepTimer = setInterval(() => {
    const nowMs = Date.now();
    // Prune expired RAM-only exam sessions without touching disk or bumping liveVersion
    if (pruneExpiredExamSessionsInRam(store, nowMs)) {
      notifyStaffMonitorUpdate({ immediate: true });
    }
    const chatsPruned = pruneExpiredStoreChats(store, nowMs);
    const unlocksPruned = pruneExpiredRoomUnlocks(nowMs);
    const pvpStaleMutated = pruneStaleKnightPvpRuntime(store, nowMs);
    const mondayRolled = ensureWeeklyMondayReset(store, nowMs);
    const pvpQuarterRolled = ensureQuarterlyPvpSeasonReset(store, nowMs);
    if (chatsPruned || unlocksPruned || pvpStaleMutated || mondayRolled || pvpQuarterRolled) {
      if (mondayRolled || pvpQuarterRolled || pvpStaleMutated) {
        store.version += 1;
        store.liveVersion = (Number(store.liveVersion) || 1) + 1;
        store.gameVersion = (Number(store.gameVersion) || 1) + 1;
      }
      onChanged?.(store);
      if (chatsPruned || pvpStaleMutated || mondayRolled || pvpQuarterRolled) {
        scheduleBroadcast(120, { scopes: ['game'], broadcastAll: true });
      }
    }
  }, 10000);
  chatSweepTimer.unref?.();

  const stopSyncTimers = () => {
    clearInterval(chatSweepTimer);
    if (broadcastTimer) {
      clearTimeout(broadcastTimer);
      broadcastTimer = null;
    }
  };
  if (store && typeof store === 'object') {
    store._stopChatSweep = stopSyncTimers;
  }

  const approveTransactionById = (txId, actorLabel = 'Admin (Telegram)') => {
    const cleanId = String(txId || '').trim();
    if (!cleanId || !Array.isArray(store.paymentTransactions)) {
      return { ok: false, notFound: true };
    }
    const idx = store.paymentTransactions.findIndex(t => t && t.id === cleanId);
    if (idx < 0) return { ok: false, notFound: true };
    const existing = store.paymentTransactions[idx];
    if (existing.status === 'paid') {
      return { ok: true, alreadyPaid: true, record: existing };
    }

    const nowMs = Date.now();
    const amt = Math.max(0, Math.round(Number(existing.amount) || 0));
    const fulfillRes = fulfillPaidEntitlementForUser(store, {
      userKey: existing.username,
      itemType: existing.itemType || 'cover',
      itemId: existing.itemId || '',
      itemLabel: existing.itemLabel || '',
      amount: amt,
      orderCode: existing.orderCode || '',
      gateway: 'telegram_approve',
      txId: existing.txId || `tg:${cleanId}`,
      confirmedBy: actorLabel,
      nowMs
    });

    const updatedRecord = {
      ...existing,
      ...(fulfillRes.effectiveItemId ? { itemId: fulfillRes.effectiveItemId } : {}),
      ...(fulfillRes.balanceBefore ? { balanceBefore: fulfillRes.balanceBefore } : {}),
      ...(fulfillRes.balanceAfter ? { balanceAfter: fulfillRes.balanceAfter } : {}),
      confirmedBy: String(actorLabel).slice(0, 48),
      status: 'paid',
      paidAt: nowMs
    };
    store.paymentTransactions[idx] = updatedRecord;

    appendAdminAuditLog(store, { username: SUPER_ADMIN_USERNAME, name: actorLabel }, {
      action: 'TELEGRAM_APPROVE_PAYMENT',
      category: 'payment',
      targetId: cleanId,
      targetLabel: `${existing.itemLabel || existing.itemType} ← @${existing.username}`,
      summary: `Duyệt nhanh ${formatVndCurrency(amt)} cho @${existing.username} qua Telegram`
    });

    const targetKey = findUserKeyInStore(store, existing.username) || existing.username;
    const unlocksTestCatalog = existing.itemType === 'test' || existing.itemType === 'aieo_vip';
    bumpStoreScopeVersions({ live: true, ...(unlocksTestCatalog ? { catalog: true } : {}) });
    store._localMutated = true;
    if (onFlush) onFlush(store);
    else onChanged?.(store);
    scheduleBroadcast(10, {
      scopes: unlocksTestCatalog ? ['live', 'catalog'] : ['live'],
      broadcastAll: false,
      includeStaff: true,
      targetUsernames: targetKey ? [targetKey] : []
    });

    return {
      ok: true,
      alreadyPaid: false,
      record: updatedRecord,
      balanceAfter: fulfillRes.balanceAfter || null
    };
  };

  const rejectTransactionById = (txId, actorLabel = 'Admin (Telegram)') => {
    const cleanId = String(txId || '').trim();
    if (!cleanId || !Array.isArray(store.paymentTransactions)) {
      return { ok: false, notFound: true };
    }
    const idx = store.paymentTransactions.findIndex(t => t && t.id === cleanId);
    if (idx < 0) return { ok: false, notFound: true };
    const existing = store.paymentTransactions[idx];
    if (existing.status === 'paid') {
      return { ok: false, alreadyPaid: true, record: existing };
    }

    store.paymentTransactions = store.paymentTransactions.filter(t => t && t.id !== cleanId);

    const targetKey = findUserKeyInStore(store, existing.username) || existing.username;
    const targetUser = targetKey ? store.users?.[targetKey] : null;
    if (targetUser) {
      const nextUser = { ...targetUser };
      const itemType = String(existing.itemType || 'cover').trim();
      if (itemType === 'cover') {
        nextUser.coverUnlockRequestedAt = 0;
      } else if (itemType === 'title' && nextUser.paidTitleRequested?.titleId === existing.itemId) {
        nextUser.paidTitleRequested = null;
      } else if (nextUser.subscriptionRequested?.itemType === itemType) {
        if (!existing.itemId || String(nextUser.subscriptionRequested?.itemId || '') === String(existing.itemId)) {
          nextUser.subscriptionRequested = null;
        }
      }
      store.users[targetKey] = nextUser;

      appendStoreNotification(
        store,
        {
          title: '⚠️ Chưa xác nhận được giao dịch chuyển khoản',
          message: `Yêu cầu thanh toán "${existing.itemLabel || existing.itemType}" (${formatVndCurrency(existing.amount || 0)}) chưa tìm thấy giao dịch khớp trên ngân hàng. Vui lòng kiểm tra lại hoặc nhắn Zalo Admin Tuấn để được hỗ trợ ngay!`,
          type: 'payment',
          targetUsernames: [targetKey],
          createdBy: SUPER_ADMIN_USERNAME,
          createdByName: actorLabel
        },
        null
      );
    }

    appendAdminAuditLog(store, { username: SUPER_ADMIN_USERNAME, name: actorLabel }, {
      action: 'TELEGRAM_REJECT_PAYMENT',
      category: 'payment',
      targetId: cleanId,
      targetLabel: `${existing.itemLabel || existing.itemType} ← @${existing.username}`,
      summary: `Từ chối/hủy yêu cầu báo CK ${formatVndCurrency(existing.amount || 0)} của @${existing.username} qua Telegram`
    });

    bumpStoreScopeVersions({ live: true });
    store._localMutated = true;
    if (onFlush) onFlush(store);
    else onChanged?.(store);
    scheduleBroadcast(10, {
      scopes: ['live'],
      broadcastAll: false,
      includeStaff: true,
      targetUsernames: targetKey ? [targetKey] : []
    });

    return { ok: true, rejected: true, record: existing };
  };

  const replyToFeedbackById = (feedbackId, replyText, actorLabel = 'Quản Trị Hệ Thống') => {
    const cleanFbId = String(feedbackId || '').trim();
    const cleanText = String(replyText || '').trim().slice(0, 2000);
    if (!cleanFbId || !cleanText || !Array.isArray(store.adminFeedbacks)) {
      return { ok: false, notFound: true };
    }
    const idx = store.adminFeedbacks.findIndex(f => f?.id === cleanFbId);
    if (idx < 0) return { ok: false, notFound: true };
    const prevFb = normalizeFeedbackItem(store.adminFeedbacks[idx]);
    if (!prevFb) return { ok: false, notFound: true };

    const nowMs = Date.now();
    const nowLabel = new Date(nowMs).toLocaleString('vi-VN');
    const newMsg = {
      id: `fbm_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      senderUsername: SUPER_ADMIN_USERNAME,
      senderName: actorLabel || 'Quản Trị Hệ Thống',
      senderRole: 'superadmin',
      isAdmin: true,
      text: cleanText,
      createdAt: nowLabel,
      timestamp: nowMs
    };
    const updatedFb = {
      ...prevFb,
      messages: [...(prevFb.messages || []), newMsg].slice(-100),
      adminReply: cleanText,
      repliedAt: nowLabel,
      unreadByAdmin: false,
      unreadByAuthor: Boolean(prevFb.authorUsername && prevFb.authorUsername !== SUPER_ADMIN_USERNAME),
      lastMessageAt: nowMs,
      lastMessagePreview: cleanText.slice(0, 140)
    };
    store.adminFeedbacks = [
      ...store.adminFeedbacks.slice(0, idx),
      updatedFb,
      ...store.adminFeedbacks.slice(idx + 1)
    ];

    if (prevFb.authorUsername && prevFb.authorUsername !== SUPER_ADMIN_USERNAME) {
      appendStoreNotification(
        store,
        {
          title: '💬 Phản hồi góp ý từ Quản Trị Hệ Thống',
          message: cleanText.slice(0, 220),
          type: 'feedback',
          feedbackId: cleanFbId,
          targetUsernames: [prevFb.authorUsername],
          createdBy: SUPER_ADMIN_USERNAME,
          createdByName: actorLabel || 'Quản Trị Hệ Thống'
        },
        null
      );
    }

    bumpStoreScopeVersions({ live: true });
    store._localMutated = true;
    if (onFlush) onFlush(store);
    else onChanged?.(store);
    scheduleBroadcast(10, {
      scopes: ['live'],
      broadcastAll: false,
      includeStaff: true,
      targetUsernames: prevFb.authorUsername ? [prevFb.authorUsername] : []
    });

    return {
      ok: true,
      authorUsername: prevFb.authorUsername,
      authorName: prevFb.authorName
    };
  };

  const telegramBotHandler = createTelegramBotHandler({
    store,
    notifier,
    helpers: {
      approveTransactionById,
      rejectTransactionById,
      replyToFeedbackById,
      formatVnd: formatVndCurrency,
      findUserKey: (uname) => findUserKeyInStore(store, uname),
      getTelemetrySnapshot: () => activeTelemetry.getSnapshot({ telegram: notifier.getStatus() }),
      getFinanceSummary: (monthKey) => buildFinanceSummary(store, { monthKey }),
      runBackupNow: () =>
        runEncryptedBackupToR2({
          persistFile: store._persistFile,
          flushPersist: onFlush ? () => onFlush(store) : null,
          reason: 'telegram_admin'
        })
    }
  });

  const sendJsonResponse = (res, statusCode, dataObj, req = null, extraHeaders = null) => {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (extraHeaders && typeof extraHeaders === 'object') {
      Object.entries(extraHeaders).forEach(([k, v]) => {
        if (v !== undefined && v !== null) res.setHeader(k, String(v));
      });
    }
    const jsonStr = JSON.stringify(dataObj);
    const acceptEnc = String(req?.headers?.['accept-encoding'] || '').toLowerCase();
    const wantsBr = Boolean(req && /\bbr\b/.test(acceptEnc));
    const wantsGzip = Boolean(req && /\bgzip\b/.test(acceptEnc));
    if (req && jsonStr.length >= 512 && (wantsBr || wantsGzip)) {
      const rawBuf = Buffer.from(jsonStr, 'utf8');
      const done = (encName) => (err, compressed) => {
        if (!err && compressed && compressed.length < rawBuf.length) {
          res.setHeader('Content-Encoding', encName);
          if (!res.getHeader('Vary')) {
            res.setHeader('Vary', 'Accept-Encoding');
          }
          res.setHeader('Content-Length', String(compressed.length));
          res.end(compressed);
        } else {
          res.setHeader('Content-Length', String(rawBuf.length));
          res.end(rawBuf);
        }
      };
      if (wantsBr) {
        zlib.brotliCompress(
          rawBuf,
          { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
          done('br')
        );
      } else {
        zlib.gzip(rawBuf, { level: 5 }, done('gzip'));
      }
      return;
    }
    res.end(jsonStr);
  };

  const refreshActiveSessionCookie = (req, res, viewerPayload, activeUser) => {
    if (!activeUser?.username) return;
    const nextVer = activeUser.tokenVersion || 1;
    const viewerSid = viewerPayload?.sid || crypto.randomBytes(8).toString('hex');
    const refreshedToken = signToken(
      {
        username: activeUser.username,
        role: activeUser.role,
        isSuperAdmin: Boolean(activeUser.isSuperAdmin),
        tokenVersion: nextVer,
        sid: viewerSid,
        exp: Date.now() + SESSION_TTL_MS
      },
      store._authSecret
    );
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, refreshedToken, SESSION_TTL_MS / 1000));
    if (viewerPayload?.sid) {
      for (const sseRes of sseClients) {
        const info = sseClientUsers.get(sseRes);
        if (info && info.username === activeUser.username && info.sid === viewerPayload.sid) {
          info.tokenVersion = nextVer;
        }
      }
    }
  };

  const clearLoginLimitsForUsername = (uname) => {
    if (!uname || !store._rateLimits) return;
    const lower = uname.toLowerCase();
    const suffix = `:${lower}`;
    for (const key of store._rateLimits.keys()) {
      if (
        (key.startsWith('login:') && key.endsWith(suffix)) ||
        key === `login_user:${lower}` ||
        key === `forgot_user:${lower}` ||
        key === `forgot_rst_user:${lower}`
      ) {
        store._rateLimits.delete(key);
      }
    }
  };

  middlewares.use('/api/sync', async (req, res, next) => {
    const reqUrl = (req.url || '/').split('?')[0];
    syncFromDiskIfNewer?.();
    const viewerPayload = resolveSessionPayload(req, store);
    const viewer = resolveSessionUser(req, store);
    if (trackRequestsInternally) {
      activeTelemetry.recordRequest();
    }
    if (viewer?.username) {
      activeTelemetry.recordActiveUser(viewer);
      if (!(store._lastSeenByUser instanceof Map)) {
        store._lastSeenByUser = new Map();
      }
      store._lastSeenByUser.set(String(viewer.username).trim().toLowerCase(), Date.now());
    }

    // Block manually suspended accounts across all authenticated endpoints (except logout/login)
    if (viewer && isUserSuspended(viewer) && reqUrl !== '/auth/logout' && reqUrl !== '/auth/login') {
      const suspMsg = getSuspendedUserErrorMessage(viewer);
      if (reqUrl === '/stream') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.write(
          `event: sync_version\ndata: ${JSON.stringify({
            version: store.version,
            changedScopes: ['auth'],
            authInvalid: true,
            suspended: true,
            error: suspMsg
          })}\n\n`
        );
        res.end();
        return;
      }
      sendJsonResponse(res, 403, {
        ok: false,
        code: 'ACCOUNT_SUSPENDED',
        error: suspMsg
      });
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/login') {
      try {
        const body = await readJsonBody(req);
        const rawUsername = normalizeUsernameKey(body?.username || '');
        const password = String(body?.password || '').trim();
        const ip = getClientIp(req);

        const matchedKey = rawUsername ? findUserKeyInStore(store, rawUsername) : null;
        const unameRateKey = (matchedKey || rawUsername).toLowerCase();
        const rateKey = `login:${ip}:${unameRateKey}`;
        const userRateKey = `login_user:${unameRateKey}`;

        if (
          !checkRateLimit(store._rateLimits, rateKey) ||
          (unameRateKey && !checkRateLimit(store._rateLimits, userRateKey, 20, 10 * 60 * 1000))
        ) {
          res.statusCode = 429;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Thử đăng nhập sai quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.' }));
          return;
        }

        const user = matchedKey ? store.users?.[matchedKey] : null;
        if (!user || !(await verifyPasswordAsync(password, user))) {
          res.statusCode = 401;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu!' }));
          return;
        }
        store._rateLimits?.delete(rateKey);
        if (unameRateKey) store._rateLimits?.delete(userRateKey);

        // Manual suspension check (Admin/Teacher only)
        if (isUserSuspended(user)) {
          sendJsonResponse(res, 403, {
            ok: false,
            code: 'ACCOUNT_SUSPENDED',
            error: getSuspendedUserErrorMessage(user)
          });
          return;
        }

        // Single-device lock ONLY when student has an active Mock Test 300k session (enableLiveMonitor === true).
        // Teachers/Admins and non-300k sessions (100k, Daily Zone, normal browsing) are completely unaffected.
        let activeMockSession = null;
        if (user.role !== 'teacher' && !user.isSuperAdmin) {
          activeMockSession = getActiveLiveMonitoredSession(store, user.username, Date.now());
          if (activeMockSession && !activeMockSession.awaitingDeviceRebind) {
            const isSameBoundDevice = Boolean(
              viewer &&
              viewer.username === user.username &&
              viewerPayload?.sid &&
              activeMockSession.boundSid &&
              viewerPayload.sid === activeMockSession.boundSid
            );
            if (!isSameBoundDevice) {
              sendJsonResponse(res, 403, {
                ok: false,
                code: 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE',
                error: EXAM_DEVICE_LOCK_ERROR
              });
              return;
            }
          }
        }

        if (recordUserLoginDay(store, user)) {
          bumpStoreScopeVersions({ live: true });
          onChanged?.(store);
          scheduleBroadcast(50, {
            scopes: ['live'],
            broadcastAll: false,
            includeStaff: true,
            targetUsernames: [user.username]
          });
        }

        const sid =
          activeMockSession &&
          !activeMockSession.awaitingDeviceRebind &&
          viewerPayload?.sid &&
          viewerPayload.sid === activeMockSession.boundSid
            ? viewerPayload.sid
            : crypto.randomBytes(8).toString('hex');
        if (activeMockSession && activeMockSession.awaitingDeviceRebind) {
          activeMockSession.boundSid = sid;
          activeMockSession.awaitingDeviceRebind = false;
          activeMockSession.reboundAtMs = Date.now();
          activeMockSession.lastHeartbeatAtMs = Date.now();
          persistActiveExamSessionsSidecar(store);
          notifyStaffMonitorUpdate({ immediate: true });
        }
        const token = signToken(
          {
            username: user.username,
            role: user.role,
            isSuperAdmin: Boolean(user.isSuperAdmin),
            tokenVersion: user.tokenVersion || 1,
            sid,
            exp: Date.now() + SESSION_TTL_MS
          },
          store._authSecret
        );
        if (!(store._lastSeenByUser instanceof Map)) {
          store._lastSeenByUser = new Map();
        }
        store._lastSeenByUser.set(String(user.username).trim().toLowerCase(), Date.now());
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, SESSION_TTL_MS / 1000));
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            user: sanitizeUserForViewer(user, user),
            snapshot: getSnapshotForViewer(store, user),
            ...(activeMockSession ? { activeExamSession: serializeExamSessionForStudent(activeMockSession) } : {})
          },
          req
        );
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Đăng nhập thất bại.' }));
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/register-guest') {
      try {
        const body = await readJsonBody(req);
        const ip = getClientIp(req);
        if (!checkRateLimit(store._rateLimits, `reg_guest:${ip}`, 10, 10 * 60 * 1000)) {
          sendJsonResponse(res, 429, {
            ok: false,
            error: 'Bạn thao tác đăng ký quá nhanh. Vui lòng đợi vài phút rồi thử lại.'
          });
          return;
        }
        const rawUsername = normalizeUsernameKey(body?.username || '');
        const cleanName = String(body?.name || '').trim().slice(0, 80);
        const password = String(body?.password || '').trim();
        if (!rawUsername || rawUsername.length < 3 || rawUsername.length > 32 || !/^[a-zA-Z0-9_.-]+$/.test(rawUsername)) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: 'Tên đăng nhập phải dài 3–32 ký tự và chỉ gồm chữ, số, dấu gạch dưới (_), chấm (.) hoặc gạch ngang (-).'
          });
          return;
        }
        if (password.length < 6 || password.length > 128) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mật khẩu phải dài ít nhất 6 ký tự.' });
          return;
        }
        const existingKey = findUserKeyInStore(store, rawUsername);
        if (existingKey || rawUsername.toLowerCase() === SUPER_ADMIN_USERNAME.toLowerCase()) {
          sendJsonResponse(res, 409, {
            ok: false,
            error: 'Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác hoặc đăng nhập.'
          });
          return;
        }
        const nowMs = Date.now();
        const guestUser = {
          username: rawUsername,
          name: cleanName || rawUsername,
          role: 'student',
          isGuest: true,
          targetBand: 6.5,
          passwordHash: hashPassword(password),
          tokenVersion: 1,
          createdAt: nowMs,
          purchasedTestIds: [],
          realExamCredits: 0,
          totalPurchasedExams: 0
        };
        store.users[rawUsername] = guestUser;
        recordUserLoginDay(store, guestUser);
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(50, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: [guestUser.username]
        });

        const sid = crypto.randomBytes(8).toString('hex');
        const token = signToken(
          {
            username: guestUser.username,
            role: guestUser.role,
            isSuperAdmin: false,
            tokenVersion: 1,
            sid,
            exp: nowMs + SESSION_TTL_MS
          },
          store._authSecret
        );
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, SESSION_TTL_MS / 1000));
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            user: sanitizeUserForViewer(guestUser, guestUser),
            snapshot: getSnapshotForViewer(store, guestUser)
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Đăng ký tài khoản khách thất bại.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/logout') {
      if (viewer?.username && store._lastSeenByUser instanceof Map) {
        store._lastSeenByUser.delete(String(viewer.username).trim().toLowerCase());
      }
      if (viewer?.username && removeUserFromGameRooms(store, viewer.username)) {
        bumpStoreScopeVersions({ live: true, game: true });
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(20, { scopes: ['live', 'game'], broadcastAll: true });
      }
      res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', 0));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'GET' && reqUrl === '/auth/session') {
      let checkOnly = false;
      let sessionScope = 'full';
      try {
        const parsedSessionQs = new URL(req.url || '/auth/session', 'http://localhost').searchParams;
        checkOnly = parsedSessionQs.get('checkOnly') === '1' || parsedSessionQs.get('light') === '1';
        const rawSessionScope = String(parsedSessionQs.get('scope') || '').trim().toLowerCase();
        if (['full', 'live', 'game'].includes(rawSessionScope)) {
          sessionScope = rawSessionScope;
        }
      } catch {}

      if (checkOnly) {
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            authenticated: Boolean(viewer),
            user: viewer
              ? { username: viewer.username, role: viewer.role, isSuperAdmin: Boolean(viewer.isSuperAdmin) }
              : null
          },
          req
        );
        return;
      }

      // Sliding session cookie refresh: extend active sessions with < 3 days left so students never expire mid-exam
      if (viewer && viewerPayload?.exp && Number(viewerPayload.exp) - Date.now() < 3 * 24 * 60 * 60 * 1000) {
        refreshActiveSessionCookie(req, res, viewerPayload, viewer);
      }
      if (viewer && recordUserLoginDay(store, viewer)) {
        bumpStoreScopeVersions({ live: true });
        onChanged?.(store);
        scheduleBroadcast(50, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: [viewer.username]
        });
      }
      let activeExamSessionForViewer = null;
      if (viewer && viewer.role !== 'teacher' && !viewer.isSuperAdmin) {
        const activeMock = getActiveLiveMonitoredSession(store, viewer.username, Date.now());
        if (activeMock && (!activeMock.boundSid || activeMock.boundSid === viewerPayload?.sid || activeMock.awaitingDeviceRebind)) {
          activeExamSessionForViewer = serializeExamSessionForStudent(activeMock);
        }
      }
      sendJsonResponse(
        res,
        200,
        {
          ok: true,
          authenticated: Boolean(viewer),
          user: viewer ? sanitizeUserForViewer(viewer, viewer) : null,
          ...(activeExamSessionForViewer ? { activeExamSession: activeExamSessionForViewer } : {}),
          snapshot: getSnapshotForViewer(store, viewer, { scope: sessionScope })
        },
        req
      );
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/change-password') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để đổi mật khẩu.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const oldPassword = String(body?.oldPassword || '').trim();
        const newPassword = String(body?.newPassword || '').trim();
        const ip = getClientIp(req);
        if (!checkRateLimit(store._rateLimits, `chgpass:${ip}:${viewer.username.toLowerCase()}`, 12, 5 * 60 * 1000)) {
          sendJsonResponse(res, 429, { ok: false, error: 'Bạn thao tác quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.' });
          return;
        }
        if (!oldPassword || !newPassword) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng nhập đầy đủ mật khẩu cũ và mật khẩu mới.' });
          return;
        }
        if (newPassword.length < 6 || newPassword.length > 128) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mật khẩu mới phải dài từ 6 đến 128 ký tự.' });
          return;
        }
        const target = store.users?.[viewer.username];
        if (!target || !(await verifyPasswordAsync(oldPassword, target))) {
          sendJsonResponse(res, 403, { ok: false, error: 'Mật khẩu cũ không chính xác!' });
          return;
        }
        if (newPassword === oldPassword) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mật khẩu mới phải khác mật khẩu cũ.' });
          return;
        }
        const updated = {
          ...target,
          passwordHash: hashPassword(newPassword),
          tokenVersion: (target.tokenVersion || 1) + 1
        };
        delete updated.pass;
        store.users[viewer.username] = updated;
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        clearLoginLimitsForUsername(viewer.username);
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        refreshActiveSessionCookie(req, res, viewerPayload, updated);
        scheduleBroadcast(50, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: false,
          targetUsernames: [viewer.username]
        });
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            message: 'Đổi mật khẩu thành công!',
            user: sanitizeUserForViewer(updated, updated),
            snapshot: getSnapshotForViewer(store, updated, { scope: 'live' })
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể đổi mật khẩu.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/email/send-verification') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để liên kết email.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const cleanEmail = String(body?.email || '').trim().toLowerCase();
        if (!isValidEmailAddress(cleanEmail)) {
          sendJsonResponse(res, 400, { ok: false, error: 'Địa chỉ email không hợp lệ. Vui lòng kiểm tra lại.' });
          return;
        }
        const target = store.users?.[viewer.username];
        if (!target) {
          sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy tài khoản.' });
          return;
        }
        if (target.emailVerified && target.email === cleanEmail) {
          sendJsonResponse(res, 400, { ok: false, error: 'Email này đã được xác minh và liên kết sẵn rồi.' });
          return;
        }
        if (!checkRateLimit(store._rateLimits, `email_send:${viewer.username.toLowerCase()}`, 10, 15 * 60 * 1000)) {
          sendJsonResponse(res, 429, { ok: false, error: 'Bạn đã gửi quá nhiều yêu cầu xác minh. Vui lòng thử lại sau ít phút.' });
          return;
        }
        const otpMap = getOtpMap(store);
        const key = `verify:${viewer.username}`;
        const existingChallenge = otpMap.get(key);
        const now = Date.now();
        if (existingChallenge && existingChallenge.cooldownUntil > now) {
          const waitSecs = Math.max(1, Math.ceil((existingChallenge.cooldownUntil - now) / 1000));
          sendJsonResponse(res, 429, { ok: false, error: `Vui lòng đợi ${waitSecs} giây trước khi gửi lại mã OTP.` });
          return;
        }
        const otpCode = String(crypto.randomInt(100000, 1000000));
        otpMap.set(key, {
          email: cleanEmail,
          otpHash: hashOtpSecret(otpCode, store._authSecret),
          expiresAt: now + OTP_TTL_MS,
          cooldownUntil: now + OTP_RESEND_COOLDOWN_MS,
          attemptsLeft: OTP_MAX_VERIFY_ATTEMPTS
        });
        try {
          const content = buildOtpEmailContent({
            purpose: 'verify_email',
            otpCode,
            username: viewer.username,
            displayName: target.name || viewer.username,
            expiresMinutes: 10
          });
          await sendMailFn(store, { to: cleanEmail, ...content });
        } catch (mailErr) {
          otpMap.delete(key);
          const status = mailErr?.code === 'MAIL_NOT_CONFIGURED' ? 503 : 502;
          sendJsonResponse(res, status, {
            ok: false,
            mailError: true,
            error: formatMailTransportError(mailErr, 'Không thể gửi email xác minh lúc này.')
          });
          return;
        }
        sendJsonResponse(res, 200, {
          ok: true,
          maskedEmail: maskEmailAddress(cleanEmail),
          expiresInMinutes: 10,
          cooldownSeconds: 60,
          message: `Đã gửi mã xác minh OTP (6 chữ số) tới ${maskEmailAddress(cleanEmail)}.`
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Yêu cầu xác minh email thất bại.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/email/verify') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const cleanEmail = String(body?.email || '').trim().toLowerCase();
        const otp = String(body?.otp || '').trim();
        const otpMap = getOtpMap(store);
        const key = `verify:${viewer.username}`;
        const challenge = otpMap.get(key);
        const now = Date.now();
        if (!challenge || challenge.expiresAt <= now) {
          otpMap.delete(key);
          sendJsonResponse(res, 400, { ok: false, error: 'Mã OTP đã hết hạn hoặc chưa được yêu cầu. Vui lòng gửi lại mã mới.' });
          return;
        }
        if (cleanEmail && challenge.email !== cleanEmail) {
          sendJsonResponse(res, 400, { ok: false, error: 'Email xác minh không khớp với email đã gửi OTP.' });
          return;
        }
        if (!/^\d{6}$/.test(otp)) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mã OTP phải gồm đúng 6 chữ số.' });
          return;
        }
        const candidateHash = hashOtpSecret(otp, store._authSecret);
        if (!timingSafeHexMatch(candidateHash, challenge.otpHash)) {
          challenge.attemptsLeft -= 1;
          if (challenge.attemptsLeft <= 0) {
            otpMap.delete(key);
            sendJsonResponse(res, 400, { ok: false, error: 'Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng gửi lại mã mới.' });
            return;
          }
          sendJsonResponse(res, 400, { ok: false, error: `Mã OTP không chính xác (còn ${challenge.attemptsLeft} lần thử).` });
          return;
        }
        otpMap.delete(key);
        const target = store.users?.[viewer.username];
        if (!target) {
          sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy tài khoản.' });
          return;
        }
        const updated = {
          ...target,
          email: challenge.email,
          emailVerified: true,
          emailVerifiedAt: now
        };
        store.users[viewer.username] = updated;
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(50, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: [viewer.username]
        });
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            message: `Đã xác minh & liên kết email ${maskEmailAddress(updated.email)} thành công!`,
            user: sanitizeUserForViewer(updated, updated),
            snapshot: getSnapshotForViewer(store, updated, { scope: 'live' })
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Xác minh OTP thất bại.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/email/unlink') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const password = String(body?.password || '').trim();
        const target = store.users?.[viewer.username];
        if (!target || !(await verifyPasswordAsync(password, target))) {
          sendJsonResponse(res, 403, { ok: false, error: 'Vui lòng nhập đúng mật khẩu hiện tại để gỡ liên kết email.' });
          return;
        }
        const updated = { ...target, email: '', emailVerified: false, emailVerifiedAt: null };
        store.users[viewer.username] = updated;
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(50, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: [viewer.username]
        });
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            message: 'Đã gỡ liên kết email khôi phục.',
            user: sanitizeUserForViewer(updated, updated),
            snapshot: getSnapshotForViewer(store, updated, { scope: 'live' })
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể gỡ liên kết email.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/forgot-password/request') {
      try {
        const body = await readJsonBody(req);
        const rawUsername = normalizeUsernameKey(body?.username || '');
        const ip = getClientIp(req);
        if (!rawUsername) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng nhập tên đăng nhập tài khoản.' });
          return;
        }
        if (
          !checkRateLimit(store._rateLimits, `forgot_ip:${ip}`, 20, 15 * 60 * 1000) ||
          !checkRateLimit(store._rateLimits, `forgot_user:${rawUsername.toLowerCase()}`, 8, 15 * 60 * 1000)
        ) {
          sendJsonResponse(res, 429, { ok: false, error: 'Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút hoặc liên hệ Giáo viên.' });
          return;
        }
        const genericForgotResponse = {
          ok: true,
          expiresInMinutes: 10,
          cooldownSeconds: 60,
          message: 'Nếu tài khoản tồn tại và đã xác minh email khôi phục, mã OTP 6 chữ số đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư (kể cả Spam) hoặc liên hệ Giáo viên nếu chưa liên kết email.'
        };
        const matchedKey = findUserKeyInStore(store, rawUsername);
        const target = matchedKey ? store.users?.[matchedKey] : null;
        if (!target || !target.email || !target.emailVerified) {
          sendJsonResponse(res, 200, genericForgotResponse);
          return;
        }
        const otpMap = getOtpMap(store);
        const key = `reset:${target.username}`;
        const existingChallenge = otpMap.get(key);
        const now = Date.now();
        if (existingChallenge && existingChallenge.cooldownUntil > now) {
          sendJsonResponse(res, 200, genericForgotResponse);
          return;
        }
        const otpCode = String(crypto.randomInt(100000, 1000000));
        otpMap.set(key, {
          email: target.email,
          otpHash: hashOtpSecret(otpCode, store._authSecret),
          expiresAt: now + OTP_TTL_MS,
          cooldownUntil: now + OTP_RESEND_COOLDOWN_MS,
          attemptsLeft: OTP_MAX_VERIFY_ATTEMPTS
        });
        try {
          const content = buildOtpEmailContent({
            purpose: 'forgot_password',
            otpCode,
            username: target.username,
            displayName: target.name || target.username,
            expiresMinutes: 10
          });
          await sendMailFn(store, { to: target.email, ...content });
        } catch (mailErr) {
          otpMap.delete(key);
          console.error('[Forgot Password Mail Error]', mailErr?.code || mailErr?.message || mailErr);
        }
        sendJsonResponse(res, 200, genericForgotResponse);
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể xử lý yêu cầu quên mật khẩu.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/auth/forgot-password/reset') {
      try {
        const body = await readJsonBody(req);
        const rawUsername = normalizeUsernameKey(body?.username || '');
        const otp = String(body?.otp || '').trim();
        const newPassword = String(body?.newPassword || '').trim();
        const ip = getClientIp(req);
        const unameRateKey = rawUsername.toLowerCase();
        if (
          !rawUsername ||
          !checkRateLimit(store._rateLimits, `forgot_rst:${ip}:${unameRateKey}`, 12, 10 * 60 * 1000) ||
          !checkRateLimit(store._rateLimits, `forgot_rst_user:${unameRateKey}`, 12, 10 * 60 * 1000)
        ) {
          if (!rawUsername) {
            sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng nhập tên đăng nhập tài khoản.' });
            return;
          }
          sendJsonResponse(res, 429, { ok: false, error: 'Thử sai quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.' });
          return;
        }
        if (!/^\d{6}$/.test(otp)) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mã OTP phải gồm đúng 6 chữ số.' });
          return;
        }
        if (newPassword.length < 6 || newPassword.length > 128) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mật khẩu mới phải dài từ 6 đến 128 ký tự.' });
          return;
        }
        const matchedKey = findUserKeyInStore(store, rawUsername);
        if (!matchedKey || !store.users?.[matchedKey]) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mã OTP đã hết hạn hoặc không hợp lệ. Vui lòng kiểm tra lại.' });
          return;
        }
        const otpMap = getOtpMap(store);
        const key = `reset:${matchedKey}`;
        const challenge = otpMap.get(key);
        const now = Date.now();
        if (!challenge || challenge.expiresAt <= now) {
          otpMap.delete(key);
          sendJsonResponse(res, 400, { ok: false, error: 'Mã OTP đã hết hạn hoặc không hợp lệ. Vui lòng yêu cầu gửi lại mã mới.' });
          return;
        }
        const candidateHash = hashOtpSecret(otp, store._authSecret);
        if (!timingSafeHexMatch(candidateHash, challenge.otpHash)) {
          challenge.attemptsLeft -= 1;
          if (challenge.attemptsLeft <= 0) {
            otpMap.delete(key);
            sendJsonResponse(res, 400, { ok: false, error: 'Bạn đã nhập sai OTP quá 5 lần. Vui lòng bấm gửi lại mã OTP mới.' });
            return;
          }
          sendJsonResponse(res, 400, { ok: false, error: `Mã OTP không đúng (còn ${challenge.attemptsLeft} lần thử).` });
          return;
        }
        otpMap.delete(key);
        const target = store.users[matchedKey];
        const updated = {
          ...target,
          passwordHash: hashPassword(newPassword),
          tokenVersion: (target.tokenVersion || 1) + 1
        };
        delete updated.pass;
        store.users[matchedKey] = updated;
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        clearLoginLimitsForUsername(matchedKey);
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(50, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: false,
          targetUsernames: [matchedKey]
        });
        sendJsonResponse(res, 200, {
          ok: true,
          username: matchedKey,
          message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.'
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Đặt lại mật khẩu thất bại.' });
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/mail/config') {
      if (!viewer || viewer.role !== 'teacher') {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên mới xem được cấu hình Email.' });
        return;
      }
      sendJsonResponse(res, 200, { ok: true, config: getPublicMailConfigSummary(store) });
      return;
    }

    if (req.method === 'POST' && reqUrl === '/mail/config') {
      if (!viewer || viewer.role !== 'teacher') {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên mới được cấu hình dịch vụ Email.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const prev = store.mailConfig || {};
        const nextProvider = ['resend', 'brevo', 'smtp', 'apps_script', 'none'].includes(body?.provider) ? body.provider : prev.provider || 'none';
        const rawAppsScriptUrl = body?.clearAppsScriptUrl ? '' : String(body?.appsScriptUrl || '').trim();
        if (rawAppsScriptUrl && !isValidAppsScriptUrl(rawAppsScriptUrl)) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: 'URL Google Apps Script chưa đúng định dạng Web App (/exec). Hãy nhấn Deploy -> Web app và dán link bắt đầu bằng https://script.google.com/macros/...'
          });
          return;
        }
        const nextSmtpHost = body?.smtpHost !== undefined ? String(body.smtpHost).trim() : (prev.smtpHost || '');
        if ((nextProvider === 'smtp' || (body?.smtpHost !== undefined && nextSmtpHost)) && nextSmtpHost && isBlockedInternalSmtpHost(nextSmtpHost)) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: 'Địa chỉ máy chủ SMTP không hợp lệ (không được dùng localhost, IP nội bộ hoặc địa chỉ metadata).'
          });
          return;
        }
        store.mailConfig = {
          provider: nextProvider,
          resendApiKey: body?.clearResendKey ? '' : (String(body?.resendApiKey || '').trim() || prev.resendApiKey || ''),
          brevoApiKey: body?.clearBrevoKey ? '' : (String(body?.brevoApiKey || '').trim() || prev.brevoApiKey || ''),
          appsScriptUrl: body?.clearAppsScriptUrl ? '' : (rawAppsScriptUrl || prev.appsScriptUrl || ''),
          smtpHost: nextSmtpHost,
          smtpPort: body?.smtpPort !== undefined ? (Number(body.smtpPort) || 465) : (prev.smtpPort || 465),
          smtpSecure: body?.smtpSecure !== undefined ? Boolean(body.smtpSecure) : (prev.smtpSecure !== false),
          smtpUser: body?.smtpUser !== undefined ? String(body.smtpUser).trim() : (prev.smtpUser || ''),
          smtpPass: body?.clearSmtpPass ? '' : (String(body?.smtpPass || '').trim() || prev.smtpPass || ''),
          fromEmail: body?.fromEmail !== undefined ? String(body.fromEmail).trim() : (prev.fromEmail || ''),
          fromName: body?.fromName !== undefined ? String(body.fromName).trim() : (prev.fromName || 'IELTS Nha Trang — Ms. Như')
        };
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(50, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: []
        });
        sendJsonResponse(res, 200, { ok: true, config: getPublicMailConfigSummary(store) });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lưu cấu hình email thất bại.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/mail/test') {
      if (!viewer || viewer.role !== 'teacher') {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên mới được thử gửi email.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const to = String(body?.to || '').trim().toLowerCase();
        if (!isValidEmailAddress(to)) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng nhập email người nhận hợp lệ.' });
          return;
        }
        const content = buildOtpEmailContent({
          purpose: 'verify_email',
          otpCode: '123456',
          username: viewer.username,
          displayName: viewer.name || viewer.username,
          expiresMinutes: 10
        });
        const result = await sendMailFn(store, { to, ...content });
        sendJsonResponse(res, 200, { ok: true, result });
      } catch (err) {
        const status = err?.code === 'MAIL_NOT_CONFIGURED' ? 503 : 502;
        sendJsonResponse(res, status, { ok: false, error: formatMailTransportError(err, 'Gửi email thử nghiệm thất bại.') });
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/payment/config') {
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      if (!isViewerSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Quản Trị Hệ Thống mới xem được cấu hình giá tiền & thanh toán.' });
        return;
      }
      sendJsonResponse(res, 200, { ok: true, config: getAdminPaymentConfigSummary(store) });
      return;
    }

    if (req.method === 'POST' && reqUrl === '/payment/config') {
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      if (!isViewerSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Quản Trị Hệ Thống mới có quyền chỉnh giá tiền & tài khoản nhận thanh toán!' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const rawCfg = body?.paymentConfig || body || {};
        store.paymentConfig = externalizePaymentConfigMedia(
          store,
          normalizePaymentConfig({ ...rawCfg, pricingSchemaVersion: 3 })
        ).config;
        const prevSec = store.paymentSecrets && typeof store.paymentSecrets === 'object'
          ? store.paymentSecrets
          : { bankBridgeSecret: '', sepayApiKey: '', payosClientId: '', payosApiKey: '', payosChecksumKey: '' };
        const nextClientId = body?.clearPayosClientId
          ? ''
          : body?.payosClientId !== undefined
          ? String(body.payosClientId || '').trim()
          : String(prevSec.payosClientId || '');
        store.paymentSecrets = {
          bankBridgeSecret: body?.clearBankBridgeSecret
            ? ''
            : (String(body?.bankBridgeSecret || '').trim() || prevSec.bankBridgeSecret || ''),
          sepayApiKey: body?.clearSepayApiKey
            ? ''
            : (String(body?.sepayApiKey || '').trim() || prevSec.sepayApiKey || ''),
          payosClientId: nextClientId,
          payosApiKey: body?.clearPayosApiKey
            ? ''
            : (String(body?.payosApiKey || '').trim() || prevSec.payosApiKey || ''),
          payosChecksumKey: body?.clearPayosChecksumKey
            ? ''
            : (String(body?.payosChecksumKey || '').trim() || prevSec.payosChecksumKey || '')
        };
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(50, { scopes: ['live'], broadcastAll: true });
        sendJsonResponse(res, 200, { ok: true, config: getAdminPaymentConfigSummary(store) });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lưu cấu hình QR thanh toán thất bại.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/payment/test-payos') {
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      if (!isViewerSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Quản Trị Hệ Thống mới kiểm tra được PayOS.' });
        return;
      }
      try {
        const body = await readJsonBody(req).catch(() => ({}));
        const secrets = getEffectivePaymentSecrets(store);
        const eff = {
          payosClientId: String(body?.payosClientId || secrets.payosClientId || '').trim(),
          payosApiKey: String(body?.payosApiKey || secrets.payosApiKey || '').trim(),
          payosChecksumKey: String(body?.payosChecksumKey || secrets.payosChecksumKey || '').trim()
        };
        if (!eff.payosClientId || !eff.payosApiKey || !eff.payosChecksumKey) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: 'Vui lòng nhập & lưu đủ 3 mã PayOS: Client ID, Api Key và Checksum Key trước khi kiểm tra.'
          });
          return;
        }
        const originUrl = resolveRequestOrigin(req);
        const webhookUrl = String(body?.webhookUrl || `${originUrl}/api/sync/payment/webhook`).trim();
        await confirmPayosWebhookOnGateway({ webhookUrl, secrets: eff });
        sendJsonResponse(res, 200, {
          ok: true,
          webhookUrl,
          message: 'Kết nối PayOS & xác nhận Webhook thành công!'
        });
      } catch (err) {
        sendJsonResponse(res, 502, {
          ok: false,
          error: `PayOS từ chối kiểm tra: ${err?.message || 'Kiểm tra lại Client ID / Api Key / Checksum Key'}`
        });
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/ai/usage') {
      if (!viewer || viewer.role !== 'teacher') {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Quản trị mới được xem log sử dụng AI.' });
        return;
      }
      sendJsonResponse(res, 200, {
        ok: true,
        aiConfigSummary: getAiConfigSummary(store),
        usageLogs: (Array.isArray(store.aiUsageLogs) ? store.aiUsageLogs : []).slice(0, 50)
      });
      return;
    }

    if (req.method === 'POST' && reqUrl === '/ai/generate') {
      if (!viewer || viewer.role !== 'teacher') {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Quản trị mới được dùng công cụ tạo/kiểm tra đề AI.' });
        return;
      }
      activeTelemetry.recordAiCall();
      const ip = getClientIp(req);
      if (!checkServerAiRateLimit(store, viewer, ip)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn đã vượt giới hạn 10 lượt gọi AI/phút. Vui lòng đợi 1 phút rồi thử lại.' });
        return;
      }
      let lockKey = '';
      try {
        const body = await readJsonBody(req, 24 * 1024 * 1024);
        const promptText = String(body?.promptText || body?.prompt || '');
        if (!promptText) {
          sendJsonResponse(res, 400, { ok: false, error: 'Thiếu promptText cho AI.' });
          return;
        }
        const rawTaskType = String(body?.taskType || 'parse_exam').trim();
        const taskType = Object.prototype.hasOwnProperty.call(AI_TASK_MAX_TOKENS, rawTaskType)
          ? rawTaskType
          : 'parse_exam';
        const expectJson = body?.expectJson !== false;

        lockKey = `${viewer.username.toLowerCase()}:${taskType}`;
        const maxSlots = taskType === 'parse_exam' || taskType === 'solve_reading' ? 3 : 1;
        if (!acquireServerAiInFlight(store, lockKey, maxSlots)) {
          sendJsonResponse(res, 429, {
            ok: false,
            error: 'Hệ thống đang xử lý yêu cầu AI trước đó của bạn. Vui lòng chờ hoàn tất rồi thử lại.'
          });
          lockKey = '';
          return;
        }

        // Strict server-side key isolation: only allow candidate key during verify_key;
        // all production tasks strictly use the server-stored key.
        const candidateKey = taskType === 'verify_key' ? sanitizeServerGeminiKey(body?.clientApiKey || '') : '';
        const effectiveKey = candidateKey || getEffectiveGeminiKey(store);
        if (!effectiveKey) {
          sendJsonResponse(res, 400, { ok: false, error: 'Chưa cấu hình Google Gemini / OpenRouter API Key trên máy chủ.' });
          return;
        }
        const requestParts = [{ text: promptText }];
        const images = Array.isArray(body?.images) ? body.images : [];
        images.forEach(img => {
          if (typeof img === 'object' && img?.inlineData?.data) {
            requestParts.push(img);
          } else if (typeof img === 'string') {
            const match = img.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
            if (match) {
              requestParts.push({ inlineData: { mimeType: match[1], data: match[2] } });
            }
          }
        });
        const documents = Array.isArray(body?.documents) ? body.documents : [];
        documents.forEach(document => {
          if (
            typeof document === 'object' &&
            document?.inlineData?.mimeType === 'application/pdf' &&
            document.inlineData.data
          ) {
            requestParts.push(document);
          } else if (typeof document === 'string') {
            const match = document.match(/^data:application\/pdf;base64,(.+)$/);
            if (match) {
              requestParts.push({ inlineData: { mimeType: 'application/pdf', data: match[1] } });
            }
          }
        });
        const mediaCheck = validateServerAiMediaParts(requestParts);
        if (!mediaCheck.ok) {
          sendJsonResponse(res, mediaCheck.status || 400, { ok: false, error: mediaCheck.error });
          return;
        }
        const temperature = Number.isFinite(Number(body?.temperature)) ? Number(body.temperature) : 0.2;
        const maxOutputTokens = taskType === 'parse_exam'
          ? AI_TASK_MAX_TOKENS.parse_exam
          : resolveTaskMaxOutputTokens(taskType, body?.maxOutputTokens);
        const result = await callGeminiServerJson({
          apiKey: effectiveKey,
          requestParts,
          temperature,
          maxOutputTokens,
          taskType,
          expectJson,
          store,
          actorUsername: viewer.username
        });
        sendJsonResponse(res, 200, {
          ok: true,
          parsed: result.parsed || null,
          text: result.text || '',
          usedModel: result.usedModel,
          usage: result.usage || null
        });
      } catch (err) {
        const rawStatus = Number(err?.httpStatus || err?.status || 0);
        const mappedStatus = [400, 401, 402, 403, 413, 429, 502, 503, 504].includes(rawStatus)
          ? rawStatus
          : 502;
        sendJsonResponse(res, mappedStatus, { ok: false, error: err?.message || 'Gọi AI qua máy chủ thất bại.' });
      } finally {
        if (lockKey) releaseServerAiInFlight(store, lockKey);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/payment/create-order') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để tạo mã thanh toán.' });
        return;
      }
      if (!checkRateLimit(store._rateLimits, `create_order:${viewer.username.toLowerCase()}`, 30, 5 * 60 * 1000)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn khởi tạo mã thanh toán quá nhanh. Vui lòng đợi ít phút.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const viewerUser = store.users?.[viewer.username] || viewer;
        const cfg = getPublicPaymentConfigSummary(store);
        const rawType = body?.itemType !== undefined && body?.itemType !== '' ? String(body.itemType).trim() : 'cover';
        if (!VALID_PAYMENT_ITEM_TYPES.has(rawType)) {
          sendJsonResponse(res, 400, { ok: false, error: 'Loại gói thanh toán không hợp lệ.' });
          return;
        }
        const isTitleOrder = rawType === 'title';
        const isTestOrder = rawType === 'test';
        const isSkillPassOrder = rawType === 'skill_pass';
        const isAieoVipOrder = rawType === 'aieo_vip';
        const isRoomTicketOrder = rawType === 'room_ticket';
        const isGachaWish1Order = rawType === 'gacha_wish_1';
        const isGachaWish10Order = rawType === 'gacha_wish_10';
        const isDonateOrder = rawType === 'donate';
        const comboMeta = getRealExamComboMeta(rawType, cfg);
        if (viewerUser?.isGuest && viewerUser.role !== 'teacher' && !isTestOrder && !comboMeta) {
          sendJsonResponse(res, 403, {
            ok: false,
            error: 'Tài khoản Khách chỉ được phép mua Đề Thực Chiến và Mock Test.'
          });
          return;
        }
        const itemType = isTitleOrder
          ? 'title'
          : isTestOrder
          ? 'test'
          : comboMeta
          ? comboMeta.itemType
          : isSkillPassOrder
          ? 'skill_pass'
          : isAieoVipOrder
          ? 'aieo_vip'
          : isRoomTicketOrder
          ? 'room_ticket'
          : isGachaWish1Order
          ? 'gacha_wish_1'
          : isGachaWish10Order
          ? 'gacha_wish_10'
          : isDonateOrder
          ? 'donate'
          : 'cover';
        const renewFlag = Boolean(body?.renew);
        let itemId = '';
        let itemLabel = 'Ảnh Nền Riêng (1 Tháng)';
        let amount = cfg.coverUnlockPrice;
        let alreadyUnlocked = !renewFlag && hasCustomCoverPermission(viewerUser);

        if (isTitleOrder) {
          itemId = String(body?.itemId || '').trim();
          const paidTitle = PAID_SHOP_TITLES.find(t => t.id === itemId);
          if (!paidTitle) {
            sendJsonResponse(res, 400, { ok: false, error: 'Danh hiệu không hợp lệ hoặc không bán trong cửa hàng.' });
            return;
          }
          itemLabel = `${paidTitle.icon} ${paidTitle.label} (1 Tháng)`;
          amount = getTitlePriceVnd(paidTitle, cfg);
          const purchasedActive = Boolean(
            Array.isArray(viewerUser?.purchasedTitleIds) &&
            viewerUser.purchasedTitleIds.includes(itemId) &&
            ((Number(viewerUser?.purchasedTitleExpiries?.[itemId]) || 0) === 0 ||
              Number(viewerUser.purchasedTitleExpiries[itemId]) > Date.now())
          );
          alreadyUnlocked = !renewFlag && Boolean(
            viewerUser?.isSuperAdmin ||
            viewerUser?.username === SUPER_ADMIN_USERNAME ||
            purchasedActive ||
            (Array.isArray(viewerUser?.grantedTitleIds) && viewerUser.grantedTitleIds.includes(itemId))
          );
        } else if (isTestOrder) {
          itemId = String(body?.itemId || '').trim();
          const targetTest = (store.tests || []).find(t => t?.id === itemId);
          const testPrice = getTestPurchasePriceVnd(targetTest, cfg);
          if (!targetTest || testPrice <= 0) {
            sendJsonResponse(res, 400, { ok: false, error: 'Đề thi không tồn tại hoặc đang được mở miễn phí.' });
            return;
          }
          const isPeriodicMock = targetTest.examCategory === 'periodic_mock' || testPrice >= PERIODIC_MOCK_PRICE_VND;
          itemLabel = `${isPeriodicMock ? 'Mock Test Định Kỳ' : 'Chi phí test Thực Chiến 4 Kỹ Năng'}: ${targetTest.title}`;
          amount = testPrice;
          alreadyUnlocked = hasTestPurchaseAccess(viewerUser, targetTest);
        } else if (comboMeta) {
          itemId = comboMeta.itemType;
          itemLabel = `${comboMeta.label} - Thực Chiến Thi Thật 4 Kỹ Năng`;
          amount = comboMeta.price;
          alreadyUnlocked = false;
        } else if (isSkillPassOrder) {
          itemLabel = 'Gói Daily Zone (1 Tháng)';
          amount = Number(cfg.skillPassPrice) >= 0 ? cfg.skillPassPrice : SKILL_PASS_PRICE_VND;
          alreadyUnlocked = !renewFlag && hasSkillPracticeAccess(viewerUser);
        } else if (isAieoVipOrder) {
          itemLabel = 'Gói IELTS VIP (1 Tháng Full Quyền)';
          amount = Number(cfg.aieoVipPrice) >= 0 ? cfg.aieoVipPrice : AIEO_VIP_PRICE_VND;
          alreadyUnlocked = !renewFlag && Number(viewerUser?.aieoVipExpiresAt) > Date.now();
        } else if (isRoomTicketOrder) {
          itemLabel = 'Vé Tạo 1 Phòng Đấu Riêng';
          amount = Number(cfg.friendRoomTicketPrice) >= 0 ? cfg.friendRoomTicketPrice : FRIEND_ROOM_TICKET_PRICE_VND;
          alreadyUnlocked = false;
        } else if (isGachaWish1Order) {
          itemLabel = '1 Lượt Quay Gacha Hiệp Sĩ';
          amount = Number(cfg.gachaWish1Price) >= 0 ? cfg.gachaWish1Price : GACHA_WISH_1_PRICE_VND;
          alreadyUnlocked = false;
        } else if (isGachaWish10Order) {
          itemLabel = 'Gói 10 Lượt Quay Gacha Hiệp Sĩ';
          amount = Number(cfg.gachaWish10Price) >= 0 ? cfg.gachaWish10Price : GACHA_WISH_10_PRICE_VND;
          alreadyUnlocked = false;
        } else if (isDonateOrder) {
          const requestedAmt = parseStrictVndInt(body?.amount);
          if (!Number.isFinite(requestedAmt) || requestedAmt < MIN_DONATE_AMOUNT_VND) {
            sendJsonResponse(res, 400, {
              ok: false,
              error: `Mức ủng hộ tùy tâm tối thiểu là ${formatVndCurrency(MIN_DONATE_AMOUNT_VND)} (số nguyên dương).`
            });
            return;
          }
          if (requestedAmt > 50_000_000) {
            sendJsonResponse(res, 400, {
              ok: false,
              error: 'Số tiền vượt quá giới hạn tối đa 50.000.000đ.'
            });
            return;
          }
          amount = requestedAmt;
          itemLabel = `Ủng hộ tùy tâm (${formatVndCurrency(amount)})`;
          alreadyUnlocked = false;
        }

        if (alreadyUnlocked) {
          sendJsonResponse(res, 200, {
            ok: true,
            alreadyUnlocked: true,
            paymentConfig: cfg
          });
          return;
        }
        if (!Array.isArray(store.paymentOrders)) store.paymentOrders = [];
        const now = Date.now();
        let activeOrder = store.paymentOrders.find(
          o =>
            o &&
            o.username === viewer.username &&
            (o.itemType || 'cover') === itemType &&
            (o.itemId || '') === itemId &&
            o.status === 'pending' &&
            Number(o.amount) === amount &&
            o.expiresAt > now + 5 * 60 * 1000
        );
        if (!activeOrder) {
          const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
          activeOrder = {
            id: `ord_${now}_${suffix}`,
            orderCode: `MKN${suffix}`,
            numericOrderCode: crypto.randomInt(10_000_000, 999_999_999),
            username: viewer.username,
            itemType,
            itemId,
            itemLabel,
            amount,
            status: 'pending',
            createdAt: now,
            expiresAt: now + 30 * 60 * 1000,
            paidAt: 0,
            paidAmount: 0,
            txId: '',
            gateway: ''
          };
          store.paymentOrders = [activeOrder, ...store.paymentOrders].slice(0, 500);
          store.version += 1;
          store._localMutated = true;
          if (onFlush) onFlush(store);
          else onChanged?.(store);
        }

        let payosWarning = '';
        const secrets = getEffectivePaymentSecrets(store);
        const gateway = resolvePaymentGatewayMode(cfg, secrets);
        const shouldCreatePayosLink = Boolean(
          gateway.usePayos &&
          amount >= 1000 &&
          !activeOrder.payosQrDataUrl
        );
        if (shouldCreatePayosLink) {
          const originUrl = resolveRequestOrigin(req);
          try {
            let payosRes;
            try {
              payosRes = await createPayosPaymentRequest({ order: activeOrder, originUrl, secrets });
            } catch (firstErr) {
              if (firstErr?.payosCode === '231') {
                activeOrder.numericOrderCode = crypto.randomInt(10_000_000, 999_999_999);
                payosRes = await createPayosPaymentRequest({ order: activeOrder, originUrl, secrets });
              } else {
                throw firstErr;
              }
            }
            Object.assign(activeOrder, payosRes);
            store.version += 1;
            store._localMutated = true;
            if (onFlush) onFlush(store);
            else onChanged?.(store);
          } catch (payosErr) {
            payosWarning = payosErr?.message || 'Không tạo được QR PayOS động, đang dùng VietQR dự phòng.';
          }
        }

        const responseOrder = gateway.useDirectPersonal
          ? sanitizeOrderForDirectGateway(activeOrder)
          : activeOrder;

        sendJsonResponse(res, 200, {
          ok: true,
          alreadyUnlocked: false,
          order: responseOrder,
          paymentConfig: cfg,
          ...(payosWarning ? { payosWarning } : {})
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể khởi tạo đơn hàng.' });
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/payment/order') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập.' });
        return;
      }
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      const code = String(parsedUrl.searchParams.get('code') || '').trim().toUpperCase();
      const viewerUser = store.users?.[viewer.username] || viewer;
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      const matched = (store.paymentOrders || []).find(
        o => o && o.orderCode === code && (o.username === viewer.username || isViewerSuperAdmin)
      );
      const itemUnlocked = matched?.itemType === 'title'
        ? Boolean(
            isViewerSuperAdmin ||
            (Array.isArray(viewerUser?.purchasedTitleIds) &&
              viewerUser.purchasedTitleIds.includes(matched.itemId) &&
              (Boolean(PAID_SHOP_TITLES.find(t => t.id === matched.itemId)?.isPermanentDonateTitle) ||
                (Number(viewerUser?.purchasedTitleExpiries?.[matched.itemId]) || 0) === 0 ||
                Number(viewerUser.purchasedTitleExpiries[matched.itemId]) > Date.now())) ||
            (Boolean(PAID_SHOP_TITLES.find(t => t.id === matched.itemId)?.isPermanentDonateTitle) &&
              Number(viewerUser?.donatedTotalVnd || 0) >= getTitlePriceVnd(matched.itemId, store.paymentConfig)) ||
            (Array.isArray(viewerUser?.grantedTitleIds) && viewerUser.grantedTitleIds.includes(matched.itemId))
          )
        : matched?.itemType === 'test'
        ? Boolean(
            isViewerSuperAdmin ||
            (Array.isArray(viewerUser?.purchasedTestIds) && viewerUser.purchasedTestIds.includes(matched.itemId))
          )
        : matched?.itemType === 'skill_pass'
        ? hasSkillPracticeAccess(viewerUser)
        : matched?.itemType === 'aieo_vip'
        ? (isViewerSuperAdmin || Number(viewerUser?.aieoVipExpiresAt) > Date.now())
        : matched?.itemType === 'room_ticket' ||
          matched?.itemType === 'gacha_wish_1' ||
          matched?.itemType === 'gacha_wish_10' ||
          Boolean(getRealExamComboMeta(matched?.itemType, store.paymentConfig))
        ? Boolean(matched?.status === 'paid')
        : hasCustomCoverPermission(viewerUser);
      const orderPubCfg = getPublicPaymentConfigSummary(store);
      const responseMatchedOrder =
        matched && orderPubCfg.useDirectPersonalGateway && matched.status === 'pending'
          ? sanitizeOrderForDirectGateway(matched)
          : matched || null;
      sendJsonResponse(res, 200, {
        ok: true,
        unlocked: itemUnlocked,
        order: responseMatchedOrder
      });
      return;
    }

    const extractBridgeToken = reqObj => {
      const authHeader = String(reqObj?.headers?.authorization || '').trim();
      const authMatch = /^(?:Bearer|Apikey)\s+(.+)$/i.exec(authHeader);
      if (authMatch) return authMatch[1].trim();
      const xBridge = String(reqObj?.headers?.['x-bridge-secret'] || '').trim();
      if (xBridge) return xBridge;
      const xApiKey = String(reqObj?.headers?.['x-api-key'] || '').trim();
      return xApiKey;
    };

    const previewPendingOrderMatch = ({ amount, descriptionUpper, numericOrderCode = null }) => {
      const orders = Array.isArray(store.paymentOrders) ? store.paymentOrders : [];
      const codeMatches = descriptionUpper.match(/(?<![A-Z0-9])MKN[A-Z0-9]{6}(?![A-Z0-9])/g) || [];
      let matchedOrder = orders.find(o => {
        if (!o || o.status !== 'pending') return false;
        if (numericOrderCode && o.numericOrderCode === numericOrderCode) return true;
        if (codeMatches.includes(o.orderCode)) return true;
        return descriptionUpper.includes(o.orderCode);
      });
      if (!matchedOrder && descriptionUpper.includes('MOKHOANEN')) {
        matchedOrder = orders.find(o => {
          if (!o || o.status !== 'pending') return false;
          const cleanU = String(o.username || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
          return cleanU && descriptionUpper.includes(cleanU);
        });
      }
      if (matchedOrder) {
        return {
          kind: 'order',
          order: matchedOrder,
          sufficient: amount >= Number(matchedOrder.amount || 0)
        };
      }
      if (amount >= MIN_DONATE_AMOUNT_VND && descriptionUpper.includes('UNGHO')) {
        const matchedDonateUserKey = Object.keys(store.users || {}).find(uKey => {
          if (!uKey || uKey === SUPER_ADMIN_USERNAME) return false;
          const cleanU = String(uKey).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
          return cleanU.length >= 3 && descriptionUpper.includes(cleanU);
        });
        if (matchedDonateUserKey && store.users?.[matchedDonateUserKey]) {
          return {
            kind: 'donate',
            username: matchedDonateUserKey,
            sufficient: true
          };
        }
      }
      return { kind: 'none', sufficient: false };
    };

    const processVerifiedIncomingPayment = ({
      gateway,
      txKey: rawTxKey,
      amount: rawAmount,
      descriptionUpper,
      numericOrderCode = null,
      fallbackTimeHint = ''
    }) => {
      const parsedWebhookAmount = Number(rawAmount);
      if (!Number.isFinite(parsedWebhookAmount) || parsedWebhookAmount <= 0) {
        return {
          outcome: 'invalid_amount',
          payload: { error: 0, success: true, ignored: 'invalid_amount' }
        };
      }
      const amount = Math.round(parsedWebhookAmount);
      let txKey = String(rawTxKey || '').trim();
      if (!txKey) {
        const fallbackDigest = crypto
          .createHash('sha256')
          .update(
            `${gateway}|${numericOrderCode || ''}|${amount}|${descriptionUpper.slice(0, 140)}|${String(fallbackTimeHint || '')}`
          )
          .digest('hex')
          .slice(0, 24);
        txKey = `${gateway}:auto_${fallbackDigest}`;
      }

      if (!Array.isArray(store.processedWebhookTxIds)) store.processedWebhookTxIds = [];
      if (txKey && store.processedWebhookTxIds.includes(txKey)) {
        return {
          outcome: 'duplicate',
          txKey,
          amount,
          payload: { error: 0, success: true, duplicate: true }
        };
      }

      if (!Array.isArray(store.paymentOrders)) store.paymentOrders = [];
      const match = previewPendingOrderMatch({ amount, descriptionUpper, numericOrderCode });

      if (match.kind === 'donate') {
        const matchedDonateUserKey = match.username;
        const nowMs = Date.now();
        if (txKey) {
          store.processedWebhookTxIds = [txKey, ...store.processedWebhookTxIds].slice(0, 500);
        }
        const donorName = store.users[matchedDonateUserKey]?.name || matchedDonateUserKey;
        const fulfillDonate = fulfillPaidEntitlementForUser(store, {
          userKey: matchedDonateUserKey,
          itemType: 'donate',
          itemLabel: `Ủng hộ tùy tâm (${formatVndCurrency(amount)})`,
          amount,
          gateway,
          txId: txKey,
          nowMs
        });
        recordPaymentTransactionAndNotifyAdmin(store, {
          username: matchedDonateUserKey,
          userName: donorName,
          itemType: 'donate',
          itemLabel: `Ủng hộ tùy tâm (${formatVndCurrency(amount)})`,
          amount,
          status: 'paid',
          gateway,
          txId: txKey,
          balanceBefore: fulfillDonate.balanceBefore,
          balanceAfter: fulfillDonate.balanceAfter,
          paidAt: nowMs
        });
        bumpStoreScopeVersions({ live: true });
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(10, {
          scopes: ['live'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: matchedDonateUserKey ? [matchedDonateUserKey] : []
        });
        return {
          outcome: 'donate_matched',
          txKey,
          amount,
          username: matchedDonateUserKey,
          payload: {
            error: 0,
            success: true,
            unlocked: true,
            donateMatched: true,
            username: matchedDonateUserKey,
            amount
          }
        };
      }

      if (match.kind !== 'order' || !match.order) {
        return {
          outcome: 'no_pending_order',
          txKey,
          amount,
          payload: { error: 0, success: true, matched: false }
        };
      }

      const matchedOrder = match.order;
      if (matchedOrder.status === 'paid') {
        return {
          outcome: 'duplicate',
          txKey,
          amount,
          orderCode: matchedOrder.orderCode,
          username: matchedOrder.username,
          payload: { error: 0, success: true, duplicate: true }
        };
      }

      if (amount < Number(matchedOrder.amount || 0)) {
        return {
          outcome: 'insufficient_amount',
          txKey,
          amount,
          orderCode: matchedOrder.orderCode,
          username: matchedOrder.username,
          expectedAmount: Number(matchedOrder.amount || 0),
          payload: {
            error: 0,
            success: true,
            matched: true,
            unlocked: false,
            reason: 'insufficient_amount'
          }
        };
      }

      const nowMs = Date.now();
      const targetKey = findUserKeyInStore(store, matchedOrder.username);
      const targetUser = targetKey ? store.users?.[targetKey] : null;
      if (txKey) {
        store.processedWebhookTxIds = [txKey, ...store.processedWebhookTxIds].slice(0, 500);
      }
      matchedOrder.status = 'paid';
      matchedOrder.paidAt = nowMs;
      matchedOrder.paidAmount = amount;
      matchedOrder.txId = txKey;
      matchedOrder.gateway = gateway;

      if (targetKey && targetUser) {
        const fulfillRes = fulfillPaidEntitlementForUser(store, {
          userKey: targetKey,
          itemType: matchedOrder.itemType || 'cover',
          itemId: matchedOrder.itemId || '',
          itemLabel: matchedOrder.itemLabel || matchedOrder.itemType || 'Thanh toán',
          amount,
          orderCode: matchedOrder.orderCode,
          gateway,
          txId: txKey,
          nowMs
        });
        const latestUserRec = store.users[targetKey] || targetUser;
        recordPaymentTransactionAndNotifyAdmin(store, {
          orderCode: matchedOrder.orderCode,
          username: targetKey,
          userName: latestUserRec.name || targetKey,
          itemType: matchedOrder.itemType || 'cover',
          itemId: matchedOrder.itemId || '',
          itemLabel: matchedOrder.itemLabel || matchedOrder.itemType || 'Thanh toán',
          amount,
          status: 'paid',
          gateway,
          txId: txKey,
          balanceBefore: fulfillRes.balanceBefore,
          balanceAfter: fulfillRes.balanceAfter,
          paidAt: nowMs
        });
      }

      const unlocksTestCatalog = matchedOrder.itemType === 'test' || matchedOrder.itemType === 'aieo_vip';
      bumpStoreScopeVersions({ live: true, ...(unlocksTestCatalog ? { catalog: true } : {}) });
      store._localMutated = true;
      if (onFlush) onFlush(store);
      else onChanged?.(store);
      scheduleBroadcast(10, {
        scopes: unlocksTestCatalog ? ['live', 'catalog'] : ['live'],
        broadcastAll: false,
        includeStaff: true,
        targetUsernames: targetKey ? [targetKey] : (matchedOrder.username ? [matchedOrder.username] : [])
      });
      return {
        outcome: 'unlocked',
        txKey,
        amount,
        orderCode: matchedOrder.orderCode,
        username: matchedOrder.username,
        payload: {
          error: 0,
          success: true,
          unlocked: true,
          orderCode: matchedOrder.orderCode,
          username: matchedOrder.username
        }
      };
    };

    if ((req.method === 'GET' || req.method === 'HEAD') && reqUrl === '/payment/webhook') {
      if (req.method === 'HEAD') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end();
      } else {
        sendJsonResponse(res, 200, { ok: true, error: 0, success: true, ready: true });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/payment/webhook') {
      try {
        const body = await readJsonBody(req);
        const secrets = getEffectivePaymentSecrets(store);
        const isPayosPayload = Boolean(body && typeof body.data === 'object' && body.data !== null && body.signature);
        let gateway = 'sepay';
        let txKey = '';
        let amount = 0;
        let descriptionUpper = '';
        let numericOrderCode = null;

        if (isPayosPayload) {
          gateway = 'payos';
          if (!secrets.payosChecksumKey || !verifyPayosWebhookSignature(body.data, body.signature, secrets.payosChecksumKey)) {
            sendJsonResponse(res, 401, { error: -1, success: false, message: 'Invalid PayOS signature' });
            return;
          }
          if (body.code !== '00' || body.success === false || (body.data.code && body.data.code !== '00')) {
            sendJsonResponse(res, 200, { error: 0, success: true, ignored: 'non_success_status' });
            return;
          }
          const ref = String(body.data.reference || body.data.paymentLinkId || body.data.orderCode || '').trim();
          txKey = ref ? `payos:${ref}` : '';
          amount = Number(body.data.amount) || 0;
          numericOrderCode = Number(body.data.orderCode) || null;
          descriptionUpper = `${body.data.description || ''}`.toUpperCase();
        } else {
          const authHeader = String(req.headers?.authorization || '');
          const authMatch = /^Apikey\s+(.+)$/i.exec(authHeader.trim());
          const token = authMatch ? authMatch[1].trim() : '';
          if (!secrets.sepayApiKey || !timingSafeStringMatch(token, secrets.sepayApiKey)) {
            sendJsonResponse(res, 401, { success: false, message: 'Unauthorized' });
            return;
          }
          if (body?.transferType && String(body.transferType).toLowerCase() !== 'in') {
            sendJsonResponse(res, 200, { success: true, ignored: 'not_incoming' });
            return;
          }
          const ref = String(body?.id || body?.referenceCode || '').trim();
          txKey = ref ? `sepay:${ref}` : '';
          amount = Number(body?.transferAmount ?? body?.amount) || 0;
          descriptionUpper = `${body?.code || ''} ${body?.content || ''} ${body?.description || ''}`.toUpperCase();
        }

        const result = processVerifiedIncomingPayment({
          gateway,
          txKey,
          amount,
          descriptionUpper,
          numericOrderCode,
          fallbackTimeHint: body?.transactionDate || body?.when || body?.data?.transactionDateTime || ''
        });
        sendJsonResponse(res, 200, result.payload);
      } catch (err) {
        sendJsonResponse(res, 400, { error: -1, success: false, message: err?.message || 'Webhook failed' });
      }
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && reqUrl === '/payment/bank-bridge') {
      if (req.method === 'HEAD') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end();
      } else {
        sendJsonResponse(res, 200, {
          ok: true,
          ready: true,
          banks: Object.keys(SUPPORTED_BRIDGE_BANKS)
        });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/payment/bank-bridge') {
      try {
        const ip = getClientIp(req);
        const secrets = getEffectivePaymentSecrets(store);
        const token = extractBridgeToken(req);
        if (!secrets.bankBridgeSecret || !timingSafeStringMatch(token, secrets.bankBridgeSecret)) {
          if (!checkRateLimit(store._rateLimits, `bank_bridge_auth:${ip}`, 30, 10 * 60 * 1000)) {
            sendJsonResponse(res, 429, { ok: false, success: false, message: 'Too many invalid attempts' });
            return;
          }
          sendJsonResponse(res, 401, { ok: false, success: false, message: 'Unauthorized bank bridge secret' });
          return;
        }

        const body = await readFlexibleBridgeBody(req, 128 * 1024);
        const parsed = parseBankAlertPayload(body);

        if (!parsed.ok) {
          appendBankBridgeLog(store, {
            status: parsed.reason,
            bank: parsed.bank,
            bankName: parsed.bankName,
            source: parsed.source,
            amount: parsed.amount,
            detail: parsed.detail,
            rawPreview: parsed.rawPreview
          });
          store._localMutated = true;
          onChanged?.(store);
          sendJsonResponse(res, 200, {
            ok: true,
            error: 0,
            success: true,
            ignored: parsed.reason,
            detail: parsed.detail,
            bank: parsed.bank
          });
          return;
        }

        const result = processVerifiedIncomingPayment({
          gateway: parsed.gateway,
          txKey: parsed.txKey,
          amount: parsed.amount,
          descriptionUpper: parsed.descriptionUpper,
          numericOrderCode: null,
          fallbackTimeHint: parsed.txTime
        });

        appendBankBridgeLog(store, {
          status: result.outcome,
          bank: parsed.bank,
          bankName: parsed.bankName,
          source: parsed.source,
          amount: parsed.amount,
          orderCode: result.orderCode || parsed.orderCodes[0] || '',
          username: result.username || '',
          detail:
            result.outcome === 'unlocked'
              ? `Đã tự động mở khóa đơn ${result.orderCode} cho @${result.username}`
              : result.outcome === 'donate_matched'
              ? `Đã ghi nhận ủng hộ ${formatVndCurrency(parsed.amount)} từ @${result.username}`
              : result.outcome === 'insufficient_amount'
              ? `Chuyển thiếu tiền đơn ${result.orderCode} (${formatVndCurrency(parsed.amount)} / ${formatVndCurrency(result.expectedAmount)})`
              : result.outcome === 'duplicate'
              ? 'Giao dịch trùng lặp (đã xử lý trước đó)'
              : 'Đã đọc tiền vào hợp lệ nhưng không có đơn hàng đang chờ khớp nội dung',
          rawPreview: parsed.rawPreview
        });
        store._localMutated = true;
        if (onFlush && (result.outcome === 'unlocked' || result.outcome === 'donate_matched')) {
          onFlush(store);
        } else {
          onChanged?.(store);
        }

        sendJsonResponse(res, 200, {
          ok: true,
          ...result.payload,
          bank: parsed.bank,
          bankName: parsed.bankName,
          amount: parsed.amount,
          txKey: result.txKey || parsed.txKey
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: -1, success: false, message: err?.message || 'Bank bridge failed' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/payment/test-bank-bridge') {
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      if (!isViewerSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Quản Trị Hệ Thống mới kiểm tra được Bank Bridge.' });
        return;
      }
      try {
        const body = await readJsonBody(req, 64 * 1024);
        const parsed = parseBankAlertPayload(body);
        const matchPreview = parsed.ok
          ? previewPendingOrderMatch({
              amount: parsed.amount,
              descriptionUpper: parsed.descriptionUpper
            })
          : { kind: 'none', sufficient: false };
        sendJsonResponse(res, 200, {
          ok: true,
          parsed,
          matchPreview:
            matchPreview.kind === 'order' && matchPreview.order
              ? {
                  kind: 'order',
                  orderCode: matchPreview.order.orderCode,
                  username: matchPreview.order.username,
                  expectedAmount: Number(matchPreview.order.amount || 0),
                  sufficient: matchPreview.sufficient
                }
              : matchPreview.kind === 'donate'
              ? {
                  kind: 'donate',
                  username: matchPreview.username,
                  sufficient: true
                }
              : { kind: 'none', sufficient: false }
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể kiểm tra tin nhắn ngân hàng.' });
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/payment/bank-bridge-logs') {
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      if (!isViewerSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Quản Trị Hệ Thống mới xem được nhật ký Bank Bridge.' });
        return;
      }
      sendJsonResponse(res, 200, {
        ok: true,
        logs: Array.isArray(store.bankBridgeLogs) ? store.bankBridgeLogs : []
      });
      return;
    }

    if (req.method === 'DELETE' && reqUrl === '/payment/bank-bridge-logs') {
      const isViewerSuperAdmin = Boolean(viewer?.isSuperAdmin && viewer.username === SUPER_ADMIN_USERNAME);
      if (!isViewerSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Quản Trị Hệ Thống mới xóa được nhật ký Bank Bridge.' });
        return;
      }
      store.bankBridgeLogs = [];
      store._localMutated = true;
      onChanged?.(store);
      sendJsonResponse(res, 200, { ok: true, logs: [] });
      return;
    }

    if (req.method === 'POST' && reqUrl === '/speaking/verify-password') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để vào phòng thi Speaking Thực Chiến.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const testId = String(body?.testId || '').trim();
        const password = String(body?.password || '').trim();
        const ip = getClientIp(req);
        if (!checkRateLimit(store._rateLimits, `spk_room:${ip}:${viewer.username}`, 25, 5 * 60 * 1000)) {
          sendJsonResponse(res, 429, { ok: false, error: 'Nhập sai mật khẩu phòng thi quá nhiều lần. Vui lòng thử lại sau ít phút.' });
          return;
        }
        const targetTest = (store.tests || []).find(t => t?.id === testId);
        if (!targetTest) {
          sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy bài thi Speaking này.' });
          return;
        }
        const isTeacherViewer = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
        if (!isTeacherViewer) {
          if ((targetTest.visibility || 'public') === 'private') {
            sendJsonResponse(res, 403, { ok: false, error: 'Bài thi này đang ở chế độ riêng tư.' });
            return;
          }
          const assigned = normalizeClassIdList(targetTest.assignedClassIds);
          if (assigned.length > 0) {
            const vClasses = getViewerClassIdSet(store, viewer.username);
            if (!assigned.some(cid => vClasses.has(cid))) {
              sendJsonResponse(res, 403, { ok: false, error: 'Bạn không thuộc lớp học được giao bài thi này.' });
              return;
            }
          }
          if (!hasTestPurchaseAccess(store.users?.[viewer.username] || viewer, targetTest)) {
            sendJsonResponse(res, 403, { ok: false, error: 'Bạn cần mở khóa đề thi trước khi nhập mật khẩu phòng thi.' });
            return;
          }
          const expectedPass = String(targetTest.speaking?.roomPassword || targetTest.examPassword || '').trim();
          if (expectedPass && expectedPass !== password) {
            sendJsonResponse(res, 403, { ok: false, error: 'Mật khẩu Phòng Thi Thực Chiến chưa chính xác!' });
            return;
          }
        }
        const unlockKey = `${viewer.username}::${targetTest.id}`;
        const unlockNow = Date.now();
        if (!store._unlockedSpeakingRooms) store._unlockedSpeakingRooms = new Map();
        store._unlockedSpeakingRooms.set(unlockKey, unlockNow);
        if (!store.unlockedSpeakingRooms || typeof store.unlockedSpeakingRooms !== 'object') {
          store.unlockedSpeakingRooms = {};
        }
        store.unlockedSpeakingRooms[unlockKey] = unlockNow;
        onChanged?.(store);
        const unlockToken = signToken(
          {
            kind: 'speaking_unlock',
            username: viewer.username,
            testId: targetTest.id,
            exp: Date.now() + 12 * 60 * 60 * 1000
          },
          store._authSecret
        );
        const spSubmittedIds = new Set(
          (store.attempts || [])
            .filter(a => a && (a.studentId === viewer.username || a.studentUsername === viewer.username))
            .map(a => a.testId)
            .filter(Boolean)
        );
        const unlockedSpTest = isTeacherViewer
          ? targetTest
          : sanitizeTestForStudentOrGuestViewer(store, viewer, targetTest, spSubmittedIds, t => t, unlockNow);
        sendJsonResponse(res, 200, { ok: true, unlockToken, examUnlockToken: unlockToken, test: unlockedSpTest });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Xác nhận mật khẩu phòng thi thất bại.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/exam/verify-password') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để vào phòng thi Thực Chiến.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const testId = String(body?.testId || '').trim();
        const password = String(body?.password || '').trim();
        const ip = getClientIp(req);
        if (!checkRateLimit(store._rateLimits, `exam_room:${ip}:${viewer.username}`, 25, 5 * 60 * 1000)) {
          sendJsonResponse(res, 429, { ok: false, error: 'Nhập sai mật khẩu phòng thi quá nhiều lần. Vui lòng thử lại sau ít phút.' });
          return;
        }
        const targetTest = (store.tests || []).find(t => t?.id === testId);
        if (!targetTest) {
          sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy đề thi này.' });
          return;
        }
        const isTeacherViewer = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
        if (!isTeacherViewer) {
          if ((targetTest.visibility || 'public') === 'private') {
            sendJsonResponse(res, 403, { ok: false, error: 'Đề thi này đang ở chế độ riêng tư.' });
            return;
          }
          const assigned = normalizeClassIdList(targetTest.assignedClassIds);
          if (assigned.length > 0) {
            const vClasses = getViewerClassIdSet(store, viewer.username);
            if (!assigned.some(cid => vClasses.has(cid))) {
              sendJsonResponse(res, 403, { ok: false, error: 'Bạn không thuộc lớp học được giao đề thi này.' });
              return;
            }
          }
          if (!hasTestPurchaseAccess(store.users?.[viewer.username] || viewer, targetTest)) {
            sendJsonResponse(res, 403, { ok: false, error: 'Bạn cần mở khóa đề thi trước khi nhập mật khẩu phòng thi.' });
            return;
          }
          const expectedPass = String(targetTest.examPassword || targetTest.speaking?.roomPassword || '').trim();
          if (expectedPass && expectedPass !== password) {
            sendJsonResponse(res, 403, { ok: false, error: 'Mật khẩu Phòng Thi Thực Chiến chưa chính xác!' });
            return;
          }
        }
        const unlockKey = `${viewer.username}::${targetTest.id}`;
        const unlockNow = Date.now();
        if (!store._unlockedExamRooms) store._unlockedExamRooms = new Map();
        store._unlockedExamRooms.set(unlockKey, unlockNow);
        if (!store.unlockedExamRooms || typeof store.unlockedExamRooms !== 'object') {
          store.unlockedExamRooms = {};
        }
        store.unlockedExamRooms[unlockKey] = unlockNow;
        onChanged?.(store);
        const unlockToken = signToken(
          {
            kind: 'exam_unlock',
            username: viewer.username,
            testId: targetTest.id,
            exp: Date.now() + 12 * 60 * 60 * 1000
          },
          store._authSecret
        );
        const exSubmittedIds = new Set(
          (store.attempts || [])
            .filter(a => a && (a.studentId === viewer.username || a.studentUsername === viewer.username))
            .map(a => a.testId)
            .filter(Boolean)
        );
        const unlockedExTest = isTeacherViewer
          ? targetTest
          : sanitizeTestForStudentOrGuestViewer(store, viewer, targetTest, exSubmittedIds, t => t, unlockNow);
        sendJsonResponse(res, 200, { ok: true, unlockToken, examUnlockToken: unlockToken, test: unlockedExTest });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Xác nhận mật khẩu đề thi thất bại.' });
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/game/online-students') {
      if (!viewer || (viewer.role !== 'teacher' && !viewer.isSuperAdmin)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Quản trị viên mới xem được danh sách học viên online.' });
        return;
      }
      const nowMs = Date.now();
      const RECENT_ONLINE_WINDOW_MS = 3 * 60 * 1000;
      const sseOnlineSet = new Set();
      for (const sseRes of sseClients) {
        if (sseRes.destroyed || sseRes.writableEnded) continue;
        const info = sseClientUsers.get(sseRes);
        if (!info?.username) continue;
        const matchedKey = findUserKeyInStore(store, info.username);
        const uRec = matchedKey ? store.users?.[matchedKey] : null;
        if (!uRec || uRec.role === 'teacher' || uRec.isGuest || isUserSuspended(uRec)) continue;
        sseOnlineSet.add(uRec.username);
      }
      const onlineSet = new Set(sseOnlineSet);
      if (store._lastSeenByUser instanceof Map) {
        for (const [uLower, lastMs] of store._lastSeenByUser.entries()) {
          if (nowMs - Number(lastMs || 0) > RECENT_ONLINE_WINDOW_MS) continue;
          const matchedKey = findUserKeyInStore(store, uLower);
          const uRec = matchedKey ? store.users?.[matchedKey] : null;
          if (!uRec || uRec.role === 'teacher' || uRec.isGuest || isUserSuspended(uRec)) continue;
          onlineSet.add(uRec.username);
        }
      }
      sendJsonResponse(
        res,
        200,
        {
          ok: true,
          onlineUsernames: Array.from(onlineSet),
          sseOnlineUsernames: Array.from(sseOnlineSet),
          serverTime: nowMs
        },
        req
      );
      return;
    }

    if (req.method === 'POST' && reqUrl === '/game/host-add-players') {
      if (!viewer || (viewer.role !== 'teacher' && !viewer.isSuperAdmin)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Quản trị viên mới có quyền thêm học viên vào phòng.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const cleanPin = String(body?.pin || '').trim();
        const targetRoom = cleanPin ? store.rooms?.[cleanPin] : null;
        if (!targetRoom) {
          sendJsonResponse(res, 404, { ok: false, error: `Không tìm thấy phòng "${cleanPin}".` });
          return;
        }
        const normRoom = normalizeServerRoom(targetRoom, cleanPin);
        if (normRoom.status === 'ENDED') {
          sendJsonResponse(res, 400, { ok: false, error: 'Phòng đấu đã kết thúc. Hãy mở lại sảnh trước khi thêm học viên.' });
          return;
        }
        const rawUsernames = Array.isArray(body?.usernames)
          ? body.usernames
          : body?.username
          ? [body.username]
          : [];
        const requestedList = Array.from(
          new Set(rawUsernames.map(u => String(u || '').trim()).filter(Boolean))
        ).slice(0, 30);
        if (requestedList.length === 0) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng chọn ít nhất 1 học viên để thêm vào phòng.' });
          return;
        }

        const nowMs = Date.now();
        const activeTeams = getActiveTeamIds(normRoom.teamCount);
        const addedUsernames = [];
        const skippedUsernames = [];
        const inviteToken = crypto.randomBytes(12).toString('hex');

        for (const rawUname of requestedList) {
          const matchedKey = findUserKeyInStore(store, rawUname);
          const uRec = matchedKey ? store.users?.[matchedKey] : null;
          if (!uRec || uRec.isGuest || uRec.role === 'teacher' || isUserSuspended(uRec)) {
            skippedUsernames.push(rawUname);
            continue;
          }
          const canonicalUsername = uRec.username;
          const uLower = canonicalUsername.toLowerCase();
          const existingLobbyKey =
            Object.keys(normRoom.lobbyPlayers || {}).find(k => k.toLowerCase() === uLower) || '';
          const existingPlayer = existingLobbyKey ? normRoom.lobbyPlayers[existingLobbyKey] : undefined;
          const currentLobbyCount = Object.keys(normRoom.lobbyPlayers || {}).length;
          if (!existingPlayer && currentLobbyCount >= normRoom.maxPlayers) {
            skippedUsernames.push(canonicalUsername);
            continue;
          }
          if (existingLobbyKey && existingLobbyKey !== canonicalUsername) {
            delete normRoom.lobbyPlayers[existingLobbyKey];
          }
          const resolvedTeamId = activeTeams.length > 0
            ? (activeTeams.includes(existingPlayer?.teamId)
                ? existingPlayer.teamId
                : pickBalancedTeamId(normRoom.lobbyPlayers, normRoom.teamCount, normRoom.roomMode, canonicalUsername))
            : '';
          const avatarUrl = resolveEffectiveUserAvatarUrl(uRec);
          normRoom.lobbyPlayers[canonicalUsername] = {
            ...(existingPlayer || {}),
            username: canonicalUsername,
            name: uRec.name || canonicalUsername,
            role: 'student',
            isHost: false,
            ...(Number(uRec.aieoVipExpiresAt) > 0 ? { aieoVipExpiresAt: Number(uRec.aieoVipExpiresAt) } : {}),
            ...(uRec.vipRedNameEnabled !== undefined ? { vipRedNameEnabled: Boolean(uRec.vipRedNameEnabled) } : {}),
            ...(uRec.vipNameColor ? { vipNameColor: normalizeVipNameColor(uRec.vipNameColor) } : {}),
            ...(uRec.vipTagEnabled !== undefined ? { vipTagEnabled: Boolean(uRec.vipTagEnabled) } : {}),
            ...(uRec.vipNeonCoverEnabled !== undefined ? { vipNeonCoverEnabled: Boolean(uRec.vipNeonCoverEnabled) } : {}),
            ...(uRec.vipNeonCoverColor ? { vipNeonCoverColor: normalizeVipNeonCoverColor(uRec.vipNeonCoverColor) } : {}),
            ...(resolvedTeamId ? { teamId: resolvedTeamId } : {}),
            colorId: existingPlayer?.colorId || 'cyan',
            animalId: existingPlayer?.animalId || 'cat',
            accessoryId: existingPlayer?.accessoryId || 'crown',
            avatarUrl,
            approved: true,
            ready: true,
            addedByHost: true,
            addedByHostAt: nowMs,
            addedByHostName: viewer.name || viewer.username,
            chat: existingPlayer?.chat || '',
            chatAt: existingPlayer?.chatAt || 0,
            joinedAt: existingPlayer?.joinedAt || nowMs
          };
          if (normRoom.status === 'PLAYING') {
            const existingLiveKey =
              Object.keys(normRoom.liveMatch || {}).find(k => k.toLowerCase() === uLower) || '';
            if (!existingLiveKey) {
              normRoom.liveMatch[canonicalUsername] = {
                username: canonicalUsername,
                name: uRec.name || canonicalUsername,
                role: 'student',
                teamId: resolvedTeamId,
                colorId: existingPlayer?.colorId || 'cyan',
                animalId: existingPlayer?.animalId || 'cat',
                accessoryId: existingPlayer?.accessoryId || 'crown',
                avatarUrl,
                score: 0,
                streak: 0,
                lives: 3,
                round: 1,
                progressText: 'Đang vào trận...',
                finished: false,
                eliminated: false,
                outcome: null,
                missed: [],
                updatedAt: nowMs
              };
            }
          }
          addedUsernames.push(canonicalUsername);
        }

        if (addedUsernames.length === 0) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: 'Không thêm được học viên nào (phòng đã đầy hoặc tài khoản không hợp lệ).'
          });
          return;
        }

        normRoom.invitedUsernames = Array.from(
          new Set([...(normRoom.invitedUsernames || []), ...addedUsernames.map(u => u.toLowerCase())])
        ).slice(-200);
        appendBoundRoomInviteToken(normRoom, inviteToken, { usernames: addedUsernames, classIds: [] });
        store.rooms[cleanPin] = normRoom;

        const notifItem = appendStoreNotification(
          store,
          {
            title: `Bạn đã được thêm vào phòng #${cleanPin}`,
            message: `${viewer.name || 'Giáo viên'} đã thêm bạn vào "${normRoom.name}". Bấm để vào phòng ngay.`,
            type: 'game',
            roomPin: cleanPin,
            roomName: normRoom.name,
            inviteToken,
            directAdded: true,
            targetUsernames: addedUsernames
          },
          viewer
        );

        bumpStoreScopeVersions({ live: true, game: true });
        onChanged?.(store);
        scheduleBroadcast(60, { scopes: ['game', 'live', 'notifications'], broadcastAll: true });
        sendDirectSseEvent(
          'room_host_pull',
          {
            pin: cleanPin,
            roomName: normRoom.name,
            hostName: viewer.name || viewer.username,
            status: normRoom.status,
            inviteToken,
            notificationId: notifItem?.id || '',
            pulledAt: nowMs
          },
          { targetUsernames: addedUsernames }
        );

        const snap = getSnapshotForViewer(store, viewer, { scope: 'game' });
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            addedUsernames,
            skippedUsernames,
            room: snap.rooms?.[cleanPin] || normRoom,
            snapshot: snap
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể thêm học viên vào phòng.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/game/invite') {
      if (!viewer || (viewer.role !== 'teacher' && !viewer.isSuperAdmin)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Quản trị viên mới có quyền gửi lời mời phòng game.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const cleanPin = String(body?.pin || '').trim();
        const targetRoom = cleanPin ? store.rooms?.[cleanPin] : null;
        if (!targetRoom) {
          sendJsonResponse(res, 404, { ok: false, error: `Không tìm thấy phòng "${cleanPin}".` });
          return;
        }
        const normRoom = normalizeServerRoom(targetRoom, cleanPin);
        if (normRoom.status === 'ENDED') {
          sendJsonResponse(res, 400, { ok: false, error: 'Phòng đấu đã kết thúc. Hãy mở lại sảnh trước khi gửi lời mời.' });
          return;
        }
        const targetSet = new Set();
        const rawUsernames = Array.isArray(body?.usernames)
          ? body.usernames
          : body?.username
          ? [body.username]
          : [];
        rawUsernames.forEach(rawU => {
          const matchedKey = findUserKeyInStore(store, rawU);
          const uRec = matchedKey ? store.users?.[matchedKey] : null;
          if (uRec && uRec.role !== 'teacher' && !uRec.isGuest && !isUserSuspended(uRec)) {
            targetSet.add(uRec.username);
          }
        });
        const cleanClassIds = normalizeClassIdList(body?.classIds);
        cleanClassIds.forEach(cid => {
          const cls = store.classes?.[cid];
          if (cls && Array.isArray(cls.studentUsernames)) {
            cls.studentUsernames.forEach(rawU => {
              const matchedKey = findUserKeyInStore(store, rawU);
              const uRec = matchedKey ? store.users?.[matchedKey] : null;
              if (uRec && uRec.role !== 'teacher' && !uRec.isGuest && !isUserSuspended(uRec)) {
                targetSet.add(uRec.username);
              }
            });
          }
        });
        const targetUsernames = Array.from(targetSet).slice(0, 100);
        if (targetUsernames.length === 0 && cleanClassIds.length === 0) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng chọn ít nhất 1 học viên hoặc 1 lớp để gửi lời mời.' });
          return;
        }

        const nowMs = Date.now();
        const inviteToken = crypto.randomBytes(12).toString('hex');
        appendBoundRoomInviteToken(normRoom, inviteToken, { usernames: targetUsernames, classIds: cleanClassIds });
        if (targetUsernames.length > 0) {
          normRoom.invitedUsernames = Array.from(
            new Set([...(normRoom.invitedUsernames || []), ...targetUsernames.map(u => u.toLowerCase())])
          ).slice(-200);
        }
        if (cleanClassIds.length > 0) {
          normRoom.invitedClassIds = Array.from(
            new Set([...(normRoom.invitedClassIds || []), ...cleanClassIds])
          ).slice(-40);
        }
        store.rooms[cleanPin] = normRoom;

        const customMsg = String(body?.message || '').trim().slice(0, 240);
        const notifItem = appendStoreNotification(
          store,
          {
            title: `Lời mời vào phòng #${cleanPin}`,
            message: customMsg || `${viewer.name || 'Giáo viên'} mời bạn vào "${normRoom.name}". Bấm vào để vào thẳng phòng ngay.`,
            type: 'game',
            roomPin: cleanPin,
            roomName: normRoom.name,
            inviteToken,
            targetUsernames,
            targetClassIds: cleanClassIds
          },
          viewer
        );

        bumpStoreScopeVersions({ live: true, game: true });
        onChanged?.(store);
        scheduleBroadcast(60, { scopes: ['game', 'live', 'notifications'], broadcastAll: true });
        if (targetUsernames.length > 0) {
          sendDirectSseEvent(
            'room_invite',
            {
              pin: cleanPin,
              roomName: normRoom.name,
              hostName: viewer.name || viewer.username,
              inviteToken,
              notificationId: notifItem?.id || '',
              invitedAt: nowMs
            },
            { targetUsernames }
          );
        }

        const snap = getSnapshotForViewer(store, viewer, { scope: 'game' });
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            invitedCount: targetUsernames.length,
            invitedUsernames: targetUsernames,
            inviteToken,
            notificationId: notifItem?.id || '',
            snapshot: snap
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể gửi lời mời vào phòng.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/game/join') {
      if (!viewer) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Vui lòng đăng nhập để tham gia phòng đấu.' }));
        return;
      }
      if (viewer.isGuest && viewer.role !== 'teacher') {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Tài khoản Khách chỉ được phép mua và làm Đề Thực Chiến & Mock Test.' }));
        return;
      }
      try {
        const body = await readJsonBody(req);
        const cleanPin = String(body?.pin || '').trim();
        const cleanPass = String(body?.pass || '').trim();
        const ip = getClientIp(req);
        if (!checkRateLimit(store._rateLimits, `room:${ip}:${viewer.username}`, 25, 5 * 60 * 1000)) {
          res.statusCode = 429;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Nhập sai mã/mật khẩu phòng quá nhiều lần. Vui lòng đợi lát nữa.' }));
          return;
        }
        const targetRoom = cleanPin ? store.rooms?.[cleanPin] : null;
        if (!targetRoom) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: `Không tìm thấy phòng "${cleanPin}". Hãy kiểm tra lại mã phòng.` }));
          return;
        }
        const normRoom = normalizeServerRoom(targetRoom, cleanPin);
        if (normRoom.status === 'ENDED') {
          res.statusCode = 403;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Phòng đấu này đã kết thúc. Vui lòng xin mã phòng mới.' }));
          return;
        }
        const isRoomHostJoin = Boolean(normRoom.roomMode === 'friend_vip' && normRoom.hostUsername === viewer.username);
        const viewerLower = String(viewer.username || '').trim().toLowerCase();
        const existingLobbyKey = Object.keys(normRoom.lobbyPlayers || {}).find(k => k.toLowerCase() === viewerLower) || '';
        const existingLiveKey = Object.keys(normRoom.liveMatch || {}).find(k => k.toLowerCase() === viewerLower) || '';
        const alreadyJoined = Boolean(existingLobbyKey || existingLiveKey);
        const hasValidInvite = isStudentInvitedToRoom(normRoom, viewer, store, body?.inviteToken);
        if (
          viewer.role !== 'teacher' &&
          !isRoomHostJoin &&
          !alreadyJoined &&
          !hasValidInvite &&
          normRoom.pass &&
          String(normRoom.pass).trim() !== cleanPass
        ) {
          res.statusCode = 403;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Mật khẩu phòng không chính xác. Vui lòng thử lại.' }));
          return;
        }
        const currentCount = Object.keys(normRoom.lobbyPlayers || {}).length;
        if (!alreadyJoined && viewer.role !== 'teacher' && !isRoomHostJoin && currentCount >= normRoom.maxPlayers) {
          res.statusCode = 403;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: `Phòng đấu đã đủ số lượng tối đa ${normRoom.maxPlayers} người chơi!` }));
          return;
        }
        if (normRoom.status === 'PLAYING' && !alreadyJoined && !hasValidInvite && viewer.role !== 'teacher' && !isRoomHostJoin) {
          res.statusCode = 403;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Trận đấu đang diễn ra! Hãy bảo Giáo viên bấm Mở Sảnh Mới.' }));
          return;
        }

        const pilot = body?.pilot || {};
        const existingPlayer = existingLobbyKey ? normRoom.lobbyPlayers[existingLobbyKey] : undefined;
        if (existingLobbyKey && existingLobbyKey !== viewer.username) {
          delete normRoom.lobbyPlayers[existingLobbyKey];
        }
        const activeTeams = getActiveTeamIds(normRoom.teamCount);
        const needsTeam = activeTeams.length > 0 && (normRoom.roomMode === 'friend_vip' || viewer.role !== 'teacher');
        const resolvedTeamId = needsTeam
          ? (activeTeams.includes(existingPlayer?.teamId)
              ? existingPlayer.teamId
              : pickBalancedTeamId(normRoom.lobbyPlayers, normRoom.teamCount, normRoom.roomMode, viewer.username))
          : '';
        normRoom.lobbyPlayers[viewer.username] = {
          ...(existingPlayer || {}),
          username: viewer.username,
          name: viewer.name || viewer.username,
          role: viewer.role,
          isHost: isRoomHostJoin || viewer.role === 'teacher',
          ...(Number(viewer.aieoVipExpiresAt) > 0 ? { aieoVipExpiresAt: Number(viewer.aieoVipExpiresAt) } : {}),
          ...(viewer.vipRedNameEnabled !== undefined ? { vipRedNameEnabled: Boolean(viewer.vipRedNameEnabled) } : {}),
          ...(viewer.vipNameColor ? { vipNameColor: normalizeVipNameColor(viewer.vipNameColor) } : {}),
          ...(viewer.vipTagEnabled !== undefined ? { vipTagEnabled: Boolean(viewer.vipTagEnabled) } : {}),
          ...(viewer.vipNeonCoverEnabled !== undefined ? { vipNeonCoverEnabled: Boolean(viewer.vipNeonCoverEnabled) } : {}),
          ...(viewer.vipNeonCoverColor ? { vipNeonCoverColor: normalizeVipNeonCoverColor(viewer.vipNeonCoverColor) } : {}),
          ...(viewer.isSuperAdmin ? { isSuperAdmin: true } : {}),
          ...(resolvedTeamId ? { teamId: resolvedTeamId } : {}),
          colorId: pilot.colorId || existingPlayer?.colorId || 'cyan',
          animalId: pilot.animalId || existingPlayer?.animalId || 'cat',
          accessoryId: pilot.accessoryId || existingPlayer?.accessoryId || 'crown',
          avatarUrl: resolveEffectiveUserAvatarUrl(viewer),
          approved:
            normRoom.roomMode === 'friend_vip' || hasValidInvite
              ? true
              : Boolean(existingPlayer?.approved || normRoom.liveMatch?.[viewer.username]),
          ready:
            viewer.role === 'teacher' || isRoomHostJoin || hasValidInvite
              ? true
              : Boolean(existingPlayer?.ready || normRoom.liveMatch?.[viewer.username]),
          chat: existingPlayer?.chat || '',
          chatAt: existingPlayer?.chatAt || 0,
          joinedAt: existingPlayer?.joinedAt || Date.now()
        };
        if (
          normRoom.status === 'PLAYING' &&
          viewer.role !== 'teacher' &&
          hasValidInvite &&
          !existingLiveKey &&
          !normRoom.liveMatch?.[viewer.username]
        ) {
          normRoom.liveMatch[viewer.username] = {
            username: viewer.username,
            name: viewer.name || viewer.username,
            role: 'student',
            teamId: resolvedTeamId,
            colorId: pilot.colorId || existingPlayer?.colorId || 'cyan',
            animalId: pilot.animalId || existingPlayer?.animalId || 'cat',
            accessoryId: pilot.accessoryId || existingPlayer?.accessoryId || 'crown',
            avatarUrl: resolveEffectiveUserAvatarUrl(viewer),
            score: 0,
            streak: 0,
            lives: 3,
            round: 1,
            progressText: 'Đang vào trận...',
            finished: false,
            eliminated: false,
            outcome: null,
            missed: [],
            updatedAt: Date.now()
          };
        }
        store.rooms[cleanPin] = normRoom;
        store.version += 1;
        store.gameVersion = (Number(store.gameVersion) || 1) + 1;
        onChanged?.(store);
        const joinTargetUsers = Array.from(
          new Set([
            ...Object.keys(normRoom.lobbyPlayers || {}),
            ...Object.keys(normRoom.liveMatch || {}),
            normRoom.hostUsername,
            viewer.username
          ].filter(Boolean))
        );
        scheduleBroadcast(120, {
          scopes: ['game'],
          broadcastAll: false,
          includeStaff: true,
          targetUsernames: joinTargetUsers,
          changedPin: cleanPin
        });

        const wantsRoomDelta = String(req.headers?.['x-sync-room-delta'] || '').trim() === '1';
        const myMatchState =
          normRoom.liveMatch?.[viewer.username] ||
          (existingLiveKey ? normRoom.liveMatch?.[existingLiveKey] : null) ||
          null;
        const serializedJoinedRoom = serializeRoomForViewer(normRoom, cleanPin, viewer, { full: true });
        if (wantsRoomDelta) {
          const roomDeltaSnap = buildSingleRoomSnapshotForViewer(store, viewer, cleanPin);
          sendJsonResponse(
            res,
            200,
            { ok: true, room: serializedJoinedRoom, myMatchState, snapshot: roomDeltaSnap },
            req
          );
          return;
        }
        const gameSnap = getSnapshotForViewer(store, viewer, { scope: 'game' });
        sendJsonResponse(
          res,
          200,
          { ok: true, room: gameSnap.rooms?.[cleanPin] || serializedJoinedRoom, myMatchState, snapshot: gameSnap },
          req
        );
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Không thể vào phòng.' }));
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/audio') {
      if (!viewer) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Vui lòng đăng nhập để tải file ghi âm.' }));
        return;
      }
      const isTeacherUploader = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
      const isGuestUploader = Boolean(viewer.isGuest && !isTeacherUploader);
      // Per-username upload rate-limit (NEVER per-IP so shared classroom Wi-Fi works smoothly)
      const audioRateMax = isTeacherUploader ? 300 : isGuestUploader ? 15 : 60;
      if (!checkRateLimit(store._rateLimits, `upload_audio:${viewer.username.toLowerCase()}`, audioRateMax, 10 * 60 * 1000)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn tải lên quá nhiều file âm thanh liên tiếp. Vui lòng đợi ít phút rồi thử lại.' }, req);
        return;
      }
      const maxAllowedAudioBytes = isGuestUploader ? 15 * 1024 * 1024 : MAX_AUDIO_UPLOAD_BYTES;
      const maxAllowedAudioLabel = isGuestUploader ? '15MB' : '100MB';
      try {
        const contentType = String(req.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
        const isLegacyJsonUpload = contentType === 'application/json';
        const body = isLegacyJsonUpload ? await readJsonBody(req, Math.ceil(maxAllowedAudioBytes * 1.45)) : null;
        if (isLegacyJsonUpload && !body?.dataBase64) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Missing audio data' }));
          return;
        }
        const rawMime = String(isLegacyJsonUpload ? body.mimeType || '' : contentType).split(';')[0].trim().toLowerCase();
        if (rawMime && !ALLOWED_AUDIO_MIMES.has(rawMime)) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Định dạng audio không hợp lệ.' }));
          return;
        }
        const cleanMime = cleanAudioMimeType(rawMime || 'audio/webm');
        if (!ALLOWED_AUDIO_MIMES.has(cleanMime.split(';')[0])) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Định dạng audio không hợp lệ.' }));
          return;
        }
        let buffer;
        let audioIdInput = '';
        let attemptIdInput = '';
        let questionIdInput = '';
        if (isLegacyJsonUpload) {
          const rawB64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
          const approxBytes = Math.ceil((rawB64.length * 3) / 4);
          if (approxBytes > maxAllowedAudioBytes) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: `File ghi âm vượt quá giới hạn ${maxAllowedAudioLabel}.` }));
            return;
          }
          buffer = Buffer.from(rawB64, 'base64');
          audioIdInput = body.audioId || '';
          attemptIdInput = body.attemptId || '';
          questionIdInput = body.questionId || '';
        } else {
          buffer = await readBinaryBody(req, maxAllowedAudioBytes);
          if (!buffer.length) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: 'Missing audio data' }));
            return;
          }
          const decodeHeader = name => {
            try {
              return decodeURIComponent(String(req.headers?.[name] || ''));
            } catch {
              return '';
            }
          };
          audioIdInput = decodeHeader('x-audio-id');
          attemptIdInput = decodeHeader('x-attempt-id');
          questionIdInput = decodeHeader('x-question-id');
        }

        let audioUrl = '';
        let meta;
        let storageBackend = 'local';
        const rawUserTag = String(viewer.username || 'user').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'user';
        // Prevent student username starting with "prompt" from colliding with teacher "spk_prompt_" namespace
        const userTag = !isTeacherUploader && rawUserTag.toLowerCase().startsWith('prompt')
          ? `u_${rawUserTag.slice(0, 22)}`
          : rawUserTag;
        const generateSafeAudioId = () => `spk_${userTag}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
        const audioExt = inferAudioExtension(cleanMime) || 'mp3';

        let safeAudioId = '';
        if (isTeacherUploader) {
          const requestedId = sanitizeAudioId(audioIdInput);
          const allowOverwrite =
            String(req.headers?.['x-allow-overwrite'] || '').trim() === '1' ||
            Boolean(isLegacyJsonUpload && body?.allowOverwrite === true);
          if (requestedId) {
            const existingLocal = loadAudioRecord(store, requestedId);
            const r2KeyCandidate = `audio/${requestedId}.${audioExt}`;
            const existsInR2 = !existingLocal && isR2Configured() ? await r2ObjectExists(r2KeyCandidate) : false;
            const referencedInStore = collectReferencedStorageIds(store).audioIds.has(requestedId);
            const alreadyExists = Boolean(existingLocal || existsInR2 || referencedInStore);
            if (alreadyExists) {
              const existingOwner = existingLocal?.meta?.username || '';
              if (existingOwner && existingOwner !== viewer.username && !viewer.isSuperAdmin) {
                res.statusCode = 403;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ ok: false, error: 'Không được phép ghi đè file âm thanh của người dùng khác.' }));
                return;
              }
              if (!allowOverwrite) {
                res.statusCode = 409;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ ok: false, error: 'Mã file âm thanh đã tồn tại. Không thể ghi đè ngoài ý muốn.' }));
                return;
              }
            }
            safeAudioId = requestedId;
          } else {
            safeAudioId = generateSafeAudioId();
          }
        } else {
          // Students / guests never choose or overwrite arbitrary audioIds
          safeAudioId = generateSafeAudioId();
        }

        const isTeacherPromptUpload = Boolean(isTeacherUploader && safeAudioId.startsWith('spk_prompt_'));

        if (isR2Configured()) {
          try {
            const r2Key = `audio/${safeAudioId}.${audioExt}`;
            const r2Res = await uploadBufferToR2({
              key: r2Key,
              buffer,
              contentType: cleanMime,
              cacheControl: 'public, max-age=31536000, immutable'
            });
            if (r2Res.ok) {
              audioUrl = r2Res.url;
              storageBackend = 'r2';
              meta = {
                audioId: safeAudioId,
                mimeType: cleanMime,
                ext: audioExt,
                r2Key,
                sizeBytes: buffer.length,
                username: viewer.username,
                uploaderRole: viewer.role,
                ...(isTeacherPromptUpload ? { isPrompt: true } : {}),
                attemptId: attemptIdInput,
                questionId: questionIdInput,
                createdAt: Date.now()
              };
              if (!(store._r2KeyCache instanceof Map)) store._r2KeyCache = new Map();
              store._r2KeyCache.set(r2Key, { exists: true, checkedAt: Date.now() });
              // Cache recent short speaking clip in memory (max 20) so immediate AI grading avoids re-fetch
              if (buffer.length <= 15 * 1024 * 1024 && store._audioMem) {
                if (store._audioMem.size >= 20) {
                  const oldestKey = store._audioMem.keys().next().value;
                  if (oldestKey) store._audioMem.delete(oldestKey);
                }
                store._audioMem.set(safeAudioId, { buffer, meta });
              }
            }
          } catch (r2Err) {
            console.error('[R2 Audio Upload] Failed, falling back to local Volume:', r2Err?.message || r2Err);
          }
        }

        if (!audioUrl) {
          meta = saveAudioRecord(store, {
            audioId: safeAudioId,
            mimeType: cleanMime,
            buffer,
            username: viewer.username,
            uploaderRole: viewer.role,
            isPrompt: isTeacherPromptUpload,
            attemptId: attemptIdInput,
            questionId: questionIdInput
          });
          audioUrl = `/api/sync/audio/${meta.audioId}`;
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({
          ok: true,
          audioId: meta.audioId,
          audioUrl,
          mimeType: meta.mimeType,
          sizeBytes: meta.sizeBytes,
          storage: storageBackend
        }));
      } catch (err) {
        const isSpaceErr = isDiskFullError(err);
        const isTooLarge = /vượt quá giới hạn|too large|100MB|15MB/i.test(String(err?.message || ''));
        res.statusCode = isSpaceErr
          ? 507
          : isTooLarge
          ? 413
          : 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Audio upload failed', code: isSpaceErr ? 'ENOSPC' : undefined }));
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/media') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để tải file media.' }, req);
        return;
      }
      const isTeacherMedia = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
      const isGuestMedia = Boolean(viewer.isGuest && !isTeacherMedia);
      // Per-username upload rate-limit (NEVER per-IP)
      const mediaRateMax = isTeacherMedia ? 300 : isGuestMedia ? 15 : 60;
      if (!checkRateLimit(store._rateLimits, `upload_media:${viewer.username.toLowerCase()}`, mediaRateMax, 10 * 60 * 1000)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn tải lên quá nhiều ảnh/media liên tiếp. Vui lòng đợi ít phút rồi thử lại.' }, req);
        return;
      }
      const maxAllowedMediaBytes = isTeacherMedia ? MAX_AUDIO_UPLOAD_BYTES : isGuestMedia ? 10 * 1024 * 1024 : 25 * 1024 * 1024;
      try {
        const contentType = String(req.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
        let buffer;
        let cleanMime = contentType;
        if (contentType === 'application/json') {
          const body = await readJsonBody(req, Math.ceil(maxAllowedMediaBytes * 1.45));
          const rawB64 = String(body?.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
          cleanMime = String(body?.mimeType || '').split(';')[0].trim().toLowerCase();
          if (!rawB64) {
            sendJsonResponse(res, 400, { ok: false, error: 'Missing media data' }, req);
            return;
          }
          buffer = Buffer.from(rawB64, 'base64');
        } else {
          buffer = await readBinaryBody(req, maxAllowedMediaBytes);
        }
        if (buffer.length > maxAllowedMediaBytes) {
          sendJsonResponse(res, 413, { ok: false, error: 'File media vượt quá dung lượng cho phép.' }, req);
          return;
        }
        let ext = MEDIA_MIME_TO_EXT[cleanMime];
        if (!ext || !buffer?.length) {
          sendJsonResponse(res, 400, { ok: false, error: 'Định dạng media không được hỗ trợ.' }, req);
          return;
        }
        if (cleanMime === 'image/webp' && isWebpBufferAnimated(buffer)) {
          ext = 'anim.webp';
        }
        const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 20);
        const mediaId = `med_${hash}.${ext}`;
        const canonicalMime = MEDIA_EXT_TO_MIME[ext] || cleanMime;
        let mediaUrl = '';
        let storageBackend = 'local';

        if (isR2Configured()) {
          try {
            const key = `media/${mediaId}`;
            const exists = await r2ObjectExists(key);
            if (!exists) {
              await uploadBufferToR2({
                key,
                buffer,
                contentType: canonicalMime,
                cacheControl: 'public, max-age=31536000, immutable'
              });
            }
            mediaUrl = buildR2PublicUrl(key);
            storageBackend = 'r2';
            if (!(store._r2KeyCache instanceof Map)) store._r2KeyCache = new Map();
            store._r2KeyCache.set(key, { exists: true, checkedAt: Date.now() });
          } catch (r2Err) {
            console.error('[R2 Media Upload] Failed, falling back to local Volume:', r2Err?.message || r2Err);
          }
        }
        if (!mediaUrl) {
          const meta = { mediaId, mimeType: canonicalMime, sizeBytes: buffer.length };
          if (store._mediaDir) {
            fs.mkdirSync(store._mediaDir, { recursive: true });
            const binPath = path.join(store._mediaDir, `${mediaId}.bin`);
            if (!fs.existsSync(binPath)) {
              writeBinaryAndMetaWithEnospcRecovery(
                store,
                binPath,
                buffer,
                path.join(store._mediaDir, `${mediaId}.meta.json`),
                meta
              );
            }
          } else if (store._mediaMem) {
            store._mediaMem.set(mediaId, { buffer, meta });
          }
          mediaUrl = `/api/sync/media/${mediaId}`;
        }
        sendJsonResponse(res, 200, {
          ok: true,
          mediaId,
          url: mediaUrl,
          mimeType: canonicalMime,
          sizeBytes: buffer.length,
          storage: storageBackend
        }, req);
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Media upload failed' }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/migrate-media-to-r2') {
      if (!viewer || (viewer.role !== 'teacher' && !viewer.isSuperAdmin)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Admin mới được di cư media lên Cloudflare R2.' }, req);
        return;
      }
      try {
        const report = await migrateStoreMediaToR2(store);
        if (!report.ok) {
          sendJsonResponse(res, 400, report, req);
          return;
        }
        if (report.rewrittenRefs > 0 || report.externalizedInlineCount > 0) {
          store.version += 1;
          store.catalogVersion = (Number(store.catalogVersion) || 1) + 1;
          if (onFlush) onFlush(store);
          else onChanged?.(store);
          scheduleBroadcast(50, { scopes: ['catalog'], broadcastAll: true });
        }
        sendJsonResponse(res, 200, report, req);
      } catch (err) {
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Migration failed' }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/backup-now') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được phép sao lưu dữ liệu.' }, req);
        return;
      }
      try {
        const report = await runEncryptedBackupToR2({
          persistFile: store._persistFile,
          flushPersist: onFlush ? () => onFlush(store) : null,
          reason: 'manual_admin'
        });
        if (!report.ok) {
          sendJsonResponse(res, report.skipped ? 400 : 500, report, req);
          return;
        }
        sendJsonResponse(res, 200, report, req);
      } catch (err) {
        notifier?.notifyCriticalError?.({
          source: 'Lỗi Backup thủ công lên R2',
          message: err?.message || 'Backup failed',
          dedupKey: 'backup_r2_manual_error'
        });
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Backup failed' }, req);
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/admin/speaking-forecast-backups') {
      if (!viewer || viewer.role !== 'teacher') {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Quản trị mới được xem bản khôi phục Speaking.' }, req);
        return;
      }
      try {
        const listed = await listR2Backups();
        const history = (Array.isArray(store.speakingForecastHistory) ? store.speakingForecastHistory : []).map(h => {
          const b = h.bank?.forecast || {};
          const countQs = (arr) =>
            (Array.isArray(arr) ? arr : []).reduce(
              (s, g) => s + (g.folders || []).reduce((fs, f) => fs + (f.questions?.length || 0), 0),
              0
            );
          return {
            id: h.id,
            savedAt: h.savedAt,
            actor: h.actor || 'teacher',
            summary: `P1: ${countQs(b.part1)} câu · P2: ${countQs(b.part2)} câu · P3: ${countQs(b.part3)} câu`
          };
        });
        const localBakPath = store._persistFile ? `${store._persistFile}.bak` : '';
        const hasLocalBak = Boolean(localBakPath && fs.existsSync(localBakPath));
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            history,
            r2Backups: listed.ok ? (listed.backups || []) : [],
            r2Error: listed.ok ? null : (listed.reason || null),
            hasLocalBak
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Không thể tải danh sách khôi phục Speaking.' }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/restore-speaking-forecast') {
      if (!viewer || viewer.role !== 'teacher') {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên hoặc Quản trị mới được khôi phục Kho Speaking.' }, req);
        return;
      }
      try {
        const body = await readJsonBody(req);
        const source = String(body?.source || '').trim();
        let restoredBank = null;
        let sourceLabel = '';

        if (source === 'history') {
          const snapshotId = String(body?.snapshotId || '').trim();
          const entry = (Array.isArray(store.speakingForecastHistory) ? store.speakingForecastHistory : []).find(
            h => h && h.id === snapshotId
          );
          if (!entry?.bank) {
            sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy mốc lịch sử Speaking này.' }, req);
            return;
          }
          restoredBank = normalizeSpeakingForecastBank(entry.bank);
          sourceLabel = `Lịch sử (${new Date(entry.savedAt).toLocaleString('vi-VN')})`;
        } else if (source === 'r2_backup') {
          const backupKey = String(body?.backupKey || '').trim();
          if (!backupKey || !backupKey.startsWith('backups/') || !backupKey.endsWith('.json.gz.enc')) {
            sendJsonResponse(res, 400, { ok: false, error: 'Mã file sao lưu R2 không hợp lệ.' }, req);
            return;
          }
          const dl = await downloadBufferFromR2(backupKey);
          if (!dl?.ok || !dl?.buffer) {
            sendJsonResponse(res, 502, { ok: false, error: dl?.reason || 'Không tải được file sao lưu từ R2.' }, req);
            return;
          }
          const rawJsonStr = decryptBackupPayload(dl.buffer);
          const parsedSnap = JSON.parse(rawJsonStr);
          if (!parsedSnap?.speakingForecast || typeof parsedSnap.speakingForecast !== 'object') {
            sendJsonResponse(res, 404, { ok: false, error: 'Bản sao lưu này không chứa dữ liệu Speaking Forecast.' }, req);
            return;
          }
          restoredBank = normalizeSpeakingForecastBank(parsedSnap.speakingForecast);
          sourceLabel = `Bản sao lưu R2 (${backupKey.replace(/^backups\//, '')})`;
        } else if (source === 'local_bak') {
          const localBakPath = store._persistFile ? `${store._persistFile}.bak` : '';
          if (!localBakPath || !fs.existsSync(localBakPath)) {
            sendJsonResponse(res, 404, { ok: false, error: 'Không có file sao lưu cục bộ (.bak) trên máy chủ.' }, req);
            return;
          }
          const parsedBak = JSON.parse(fs.readFileSync(localBakPath, 'utf8'));
          if (!parsedBak?.speakingForecast || typeof parsedBak.speakingForecast !== 'object') {
            sendJsonResponse(res, 404, { ok: false, error: 'File .bak không chứa dữ liệu Speaking Forecast.' }, req);
            return;
          }
          restoredBank = normalizeSpeakingForecastBank(parsedBak.speakingForecast);
          sourceLabel = 'File dự phòng cục bộ (.bak)';
        } else {
          sendJsonResponse(res, 400, { ok: false, error: 'Nguồn khôi phục không hợp lệ.' }, req);
          return;
        }

        // Save current state into history before restoring so even the restore itself can be undone!
        if (store.speakingForecast && typeof store.speakingForecast === 'object') {
          if (!Array.isArray(store.speakingForecastHistory)) store.speakingForecastHistory = [];
          store.speakingForecastHistory = [
            {
              id: `sfh_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
              savedAt: Date.now(),
              actor: `${viewer.username} (trước khi khôi phục)`,
              bank: normalizeSpeakingForecastBank(store.speakingForecast)
            },
            ...store.speakingForecastHistory
          ].slice(0, 10);
        }

        store.speakingForecast = restoredBank;
        store.version += 1;
        store.catalogVersion = (Number(store.catalogVersion) || 0) + 1;
        store._localMutated = true;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        scheduleBroadcast(80, { scopes: ['catalog'], broadcastAll: true });

        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            message: `Đã khôi phục chỉ riêng Kho Speaking từ ${sourceLabel} (toàn bộ dữ liệu bài thi & học viên khác được giữ nguyên)!`,
            speakingForecast: restoredBank,
            snapshot: getSnapshotForViewer(store, viewer, { scope: 'catalog' })
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Khôi phục Kho Speaking thất bại.' }, req);
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/admin/backups') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được xem danh sách bản sao lưu.' }, req);
        return;
      }
      try {
        const listed = await listR2Backups();
        const nextRun = backupScheduler?.getNextRun?.() || { nextRunAt: null, nextRunVn: null };
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            ...getBackupConfigStatus(),
            nextScheduledAt: nextRun.nextRunAt,
            nextScheduledVn: nextRun.nextRunVn,
            backups: listed.backups || [],
            listError: listed.ok ? null : listed.reason || null
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Failed to list backups' }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/telegram/webhook') {
      const ip = getClientIp(req);
      if (!checkRateLimit(store._rateLimits, `tg_webhook:${ip}`, 60, 60 * 1000)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Too many requests' }, req);
        return;
      }
      const expectedSecret = typeof notifier?.getWebhookSecret === 'function' ? notifier.getWebhookSecret() : '';
      if (!expectedSecret) {
        sendJsonResponse(res, 503, { ok: false, error: 'Telegram bot is not configured' }, req);
        return;
      }
      const providedSecret = String(req.headers?.['x-telegram-bot-api-secret-token'] || '').trim();
      if (!providedSecret || !timingSafeStringMatch(providedSecret, expectedSecret)) {
        sendJsonResponse(res, 401, { ok: false, error: 'Invalid webhook secret' }, req);
        return;
      }
      try {
        const update = await readJsonBody(req, 256 * 1024);
        const result = await telegramBotHandler.handleUpdate(update);
        sendJsonResponse(res, 200, { ok: true, ...result }, req);
      } catch (err) {
        console.warn('[Telegram Webhook] Handler error:', err?.message || err);
        sendJsonResponse(res, 200, { ok: false, handled: false }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/telegram-test') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được gửi tin nhắn test Telegram.' }, req);
        return;
      }
      try {
        const result = await notifier.sendTestMessage({
          actorName: viewer.name || viewer.username
        });
        if (!result.ok) {
          sendJsonResponse(
            res,
            result.skipped ? 400 : 502,
            {
              ok: false,
              configured: notifier.isConfigured(),
              error: result.error || result.reason || 'Không thể gửi tin nhắn Telegram.'
            },
            req
          );
          return;
        }
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            configured: true,
            messageId: result.messageId || null,
            message: 'Đã gửi tin nhắn kiểm tra tới Telegram thành công!'
          },
          req
        );
      } catch (err) {
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Telegram test failed' }, req);
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/admin/system-stats') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được xem giám sát hệ thống.' }, req);
        return;
      }
      let recentBackups = [];
      let listError = null;
      try {
        const listed = await listR2Backups();
        if (listed.ok) {
          recentBackups = listed.backups || [];
        } else {
          listError = listed.reason || null;
        }
      } catch (err) {
        listError = err?.message || 'Failed to list R2 backups';
      }
      const nextRun = backupScheduler?.getNextRun?.() || { nextRunAt: null, nextRunVn: null };
      const snapshot = activeTelemetry.getSnapshot({
        telegram: notifier.getStatus(),
        backup: {
          ...getBackupConfigStatus(),
          nextScheduledAt: nextRun.nextRunAt,
          nextScheduledVn: nextRun.nextRunVn,
          recentBackups,
          listError
        }
      });
      sendJsonResponse(res, 200, { ok: true, ...snapshot }, req);
      return;
    }

    if (req.method === 'GET' && reqUrl === '/admin/finance') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được xem quản lý thu chi.' }, req);
        return;
      }
      let monthKey = '';
      try {
        monthKey = String(new URL(req.url || '/admin/finance', 'http://localhost').searchParams.get('month') || '').trim();
      } catch {}
      const summary = buildFinanceSummary(store, { monthKey });
      const nextDrive = financeScheduler?.getNextRun?.() || { nextRunAt: null, nextRunVn: null };
      sendJsonResponse(
        res,
        200,
        {
          ok: true,
          ...summary,
          drive: {
            ...getDriveSyncStatus(),
            nextScheduledAt: nextDrive.nextRunAt,
            nextScheduledVn: nextDrive.nextRunVn
          }
        },
        req
      );
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/finance/expense') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được chỉnh sửa khoản thu chi.' }, req);
        return;
      }
      try {
        const body = await readJsonBody(req);
        ensureFinanceStateOnStore(store);
        const normalized = normalizeFinanceExpense(body?.expense || body);
        if (!normalized) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng nhập tên khoản chi/thu hợp lệ.' }, req);
          return;
        }
        const idx = store.financeExpenses.findIndex(e => e?.id === normalized.id);
        if (idx >= 0) {
          normalized.createdAt = store.financeExpenses[idx].createdAt || normalized.createdAt;
          normalized.updatedAt = Date.now();
          store.financeExpenses[idx] = normalized;
        } else {
          store.financeExpenses = [normalized, ...store.financeExpenses].slice(0, 500);
        }
        store.version += 1;
        store.liveVersion = (Number(store.liveVersion) || 1) + 1;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        const monthKey = String(body?.monthKey || '').trim();
        sendJsonResponse(res, 200, { ok: true, expense: normalized, summary: buildFinanceSummary(store, { monthKey }) }, req);
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể lưu khoản chi.' }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/finance/expense/delete') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được xóa khoản chi.' }, req);
        return;
      }
      try {
        const body = await readJsonBody(req);
        ensureFinanceStateOnStore(store);
        const targetId = String(body?.id || '').trim();
        if (!targetId) {
          sendJsonResponse(res, 400, { ok: false, error: 'Thiếu ID khoản chi cần xóa.' }, req);
          return;
        }
        const prevLen = store.financeExpenses.length;
        store.financeExpenses = store.financeExpenses.filter(e => e?.id !== targetId);
        if (store.financeExpenses.length !== prevLen) {
          store.version += 1;
          store.liveVersion = (Number(store.liveVersion) || 1) + 1;
          if (onFlush) onFlush(store);
          else onChanged?.(store);
        }
        const monthKey = String(body?.monthKey || '').trim();
        sendJsonResponse(res, 200, { ok: true, deletedId: targetId, summary: buildFinanceSummary(store, { monthKey }) }, req);
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể xóa khoản chi.' }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/finance/config') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được đổi cấu hình tài chính.' }, req);
        return;
      }
      try {
        const body = await readJsonBody(req);
        ensureFinanceStateOnStore(store);
        if (body?.usdToVndRate !== undefined) {
          const parsedRate = Math.round(Number(body.usdToVndRate));
          if (!Number.isFinite(parsedRate) || parsedRate < 1000 || parsedRate > 200_000) {
            sendJsonResponse(res, 400, { ok: false, error: 'Tỉ giá USD -> VND không hợp lệ (1.000 - 200.000).' }, req);
            return;
          }
          store.financeConfig.usdToVndRate = parsedRate;
        }
        if (body?.autoSyncEnabled !== undefined) {
          store.financeConfig.autoSyncEnabled = Boolean(body.autoSyncEnabled);
        }
        store.version += 1;
        store.liveVersion = (Number(store.liveVersion) || 1) + 1;
        if (onFlush) onFlush(store);
        else onChanged?.(store);
        const monthKey = String(body?.monthKey || '').trim();
        sendJsonResponse(res, 200, { ok: true, config: store.financeConfig, summary: buildFinanceSummary(store, { monthKey }) }, req);
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể lưu cấu hình.' }, req);
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/admin/finance/export-xlsx') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được xuất file Excel thu chi.' }, req);
        return;
      }
      try {
        let monthKey = '';
        try {
          monthKey = String(new URL(req.url || '/admin/finance/export-xlsx', 'http://localhost').searchParams.get('month') || '').trim();
        } catch {}
        const { buffer, fileName } = await generateFinanceExcelBuffer(store, { monthKey });
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Length', String(buffer.length));
        res.end(buffer);
      } catch (err) {
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Không thể tạo file Excel.' }, req);
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/admin/finance/sync-drive') {
      if (!viewer || !viewer.isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ tài khoản Admin mới được đẩy báo cáo lên Google Drive.' }, req);
        return;
      }
      try {
        const body = await readJsonBody(req).catch(() => ({}));
        const monthKey = String(body?.monthKey || '').trim();
        const result = await pushFinanceExcelToDrive(store, { monthKey, reason: 'manual_admin' });
        if (!result.ok) {
          sendJsonResponse(res, result.skipped ? 400 : 502, result, req);
          return;
        }
        sendJsonResponse(res, 200, result, req);
      } catch (err) {
        sendJsonResponse(res, 500, { ok: false, error: err?.message || 'Đẩy file lên Google Drive thất bại.' }, req);
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/storage/stats') {
      if (!viewer || (viewer.role !== 'teacher' && !viewer.isSuperAdmin)) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Chỉ Giáo viên hoặc Admin mới được xem dung lượng lưu trữ.' }));
        return;
      }
      sendJsonResponse(res, 200, { ok: true, stats: inspectStorageStats(store), r2: getR2ConfigSummary() }, req);
      return;
    }

    if (req.method === 'POST' && reqUrl === '/storage/prune') {
      if (!viewer || (viewer.role !== 'teacher' && !viewer.isSuperAdmin)) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Chỉ Giáo viên hoặc Admin mới được dọn bộ nhớ lưu trữ.' }));
        return;
      }
      const result = pruneOrphanStorageFiles(store, { minAgeMs: 60 * 1000 });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: true, pruned: result, stats: inspectStorageStats(store) }));
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && reqUrl === '/tts') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để sử dụng đọc phát âm.' });
        return;
      }
      // Classroom Wi-Fi & MacBook/iPhone Safari safe:
      // Safari AVFoundation sends 3-5 HTTP 206 Range probes per single MP3 clip (hitting RAM LRU cache).
      // Allow generous total requests (1500 / 5min per user) and enforce tighter cap (250 / 5min) only on upstream cache MISSes.
      if (!checkRateLimit(store._rateLimits, `tts:${viewer.username.toLowerCase()}`, 1500, 5 * 60 * 1000)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn yêu cầu đọc phát âm quá nhanh. Vui lòng thử lại sau ít phút.' });
        return;
      }
      const fullUrl = new URL(req.url || '/tts', 'http://localhost');
      const rawInputText = String(fullUrl.searchParams.get('text') || '').slice(0, 1800);
      const cleanEnglishText = sanitizeEnglishTtsText(rawInputText).slice(0, 1600);
      // Lock strictly to English (en-GB / en-US / en-AU / en-CA / en-NZ); never allow vi / vi-VN
      const safeLang = normalizeEnglishTtsLang(fullUrl.searchParams.get('lang') || 'en-GB');
      if (!cleanEnglishText) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Missing English text for TTS' }));
        return;
      }
      if (!store._ttsCache) store._ttsCache = new Map();
      if (!store._ttsInFlight) store._ttsInFlight = new Map();
      if (typeof store._ttsCacheBytes !== 'number') store._ttsCacheBytes = 0;

      const TTS_LRU_MAX_ENTRIES = 300;
      const TTS_LRU_MAX_BYTES = 18 * 1024 * 1024;
      const normalizedCacheInput = `${safeLang.toLowerCase()}|${cleanEnglishText.replace(/\s+/g, ' ').trim().toLowerCase()}`;
      const cacheKey = crypto.createHash('sha256').update(normalizedCacheInput).digest('hex').slice(0, 32);

      let audioBuf = store._ttsCache.get(cacheKey);
      let cacheStatus = 'MISS';
      if (audioBuf) {
        // True LRU promotion: move accessed entry to most-recently-used tail
        store._ttsCache.delete(cacheKey);
        store._ttsCache.set(cacheKey, audioBuf);
        cacheStatus = 'HIT';
      } else {
        // Coalesce concurrent identical TTS requests (e.g. 30 students starting Q1 at once -> 1 upstream call, zero 429)
        let inflightPromise = store._ttsInFlight.get(cacheKey);
        if (inflightPromise) {
          cacheStatus = 'COALESCED';
        } else {
          if (!checkRateLimit(store._rateLimits, `tts_miss:${viewer.username.toLowerCase()}`, 250, 5 * 60 * 1000)) {
            sendJsonResponse(res, 429, { ok: false, error: 'Bạn yêu cầu tạo phát âm mới quá nhanh. Vui lòng thử lại sau ít phút.' });
            return;
          }
          const chunks = splitTextForTtsChunks(cleanEnglishText, 175).slice(0, 10);
          const fetchChunkAudioOnce = async (chunkText, langCode) => {
            const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(langCode)}&client=tw-ob&q=${encodeURIComponent(chunkText)}`;
            try {
              const upstream = await fetch(ttsUrl, {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                  Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.5'
                },
                signal: AbortSignal.timeout(8000)
              });
              if (!upstream.ok) return null;
              const ct = String(upstream.headers?.get('content-type') || '').toLowerCase();
              if (ct && !ct.includes('audio') && !ct.includes('octet-stream')) return null;
              const arrBuf = await upstream.arrayBuffer();
              const buf = Buffer.from(arrBuf);
              return buf.length > 0 ? buf : null;
            } catch {
              return null;
            }
          };

          const fetchChunkAudioWithRetry = async (chunkText, langCode) => {
            let chunkBuf = await fetchChunkAudioOnce(chunkText, langCode);
            if (!chunkBuf && langCode.toLowerCase() !== 'en') {
              chunkBuf = await fetchChunkAudioOnce(chunkText, 'en');
            }
            if (!chunkBuf) {
              await sleepMsServer(250);
              chunkBuf = await fetchChunkAudioOnce(chunkText, langCode);
              if (!chunkBuf && langCode.toLowerCase() !== 'en') {
                chunkBuf = await fetchChunkAudioOnce(chunkText, 'en');
              }
            }
            return chunkBuf;
          };

          inflightPromise = (async () => {
            // Fetch chunks in bounded parallel (up to 3 at a time) preserving exact spoken order
            const chunkBuffers = new Array(chunks.length);
            let cursor = 0;
            const runChunkWorker = async () => {
              while (cursor < chunks.length) {
                const idx = cursor;
                cursor += 1;
                const buf = await fetchChunkAudioWithRetry(chunks[idx], safeLang);
                if (!buf) {
                  throw new Error(`TTS upstream unavailable on chunk ${idx + 1}/${chunks.length}`);
                }
                chunkBuffers[idx] = buf;
              }
            };
            await Promise.all(
              Array.from({ length: Math.min(3, chunks.length) }, () => runChunkWorker())
            );
            const merged = chunkBuffers.length === 1 ? chunkBuffers[0] : Buffer.concat(chunkBuffers);
            if (!merged.length) throw new Error('Empty TTS audio');

            // Store in bounded SHA-256 LRU cache
            while (
              store._ttsCache.size >= TTS_LRU_MAX_ENTRIES ||
              (store._ttsCache.size > 0 && store._ttsCacheBytes + merged.length > TTS_LRU_MAX_BYTES)
            ) {
              const oldestKey = store._ttsCache.keys().next().value;
              if (!oldestKey) break;
              const evicted = store._ttsCache.get(oldestKey);
              store._ttsCache.delete(oldestKey);
              store._ttsCacheBytes = Math.max(0, store._ttsCacheBytes - (evicted?.length || 0));
            }
            store._ttsCache.set(cacheKey, merged);
            store._ttsCacheBytes += merged.length;
            return merged;
          })();
          store._ttsInFlight.set(cacheKey, inflightPromise);
          inflightPromise.finally(() => {
            if (store._ttsInFlight.get(cacheKey) === inflightPromise) {
              store._ttsInFlight.delete(cacheKey);
            }
          });
        }

        try {
          audioBuf = await inflightPromise;
        } catch (ttsErr) {
          console.warn(`[TTS Error] user=${viewer.username} lang=${safeLang} len=${cleanEnglishText.length} err="${ttsErr?.message || ttsErr}"`);
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: ttsErr?.message || 'TTS fetch failed' }));
          return;
        }
      }

      // Full HTTP Byte-Range (206 Partial Content) support required by iOS/macOS Safari & WKWebView <audio>
      const totalLen = audioBuf.length;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Vary', 'Range');
      res.setHeader('X-TTS-Lang', safeLang);
      res.setHeader('X-TTS-Cache', cacheStatus);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const rangeHeader = String(req.headers?.range || '').trim();
      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace(/^bytes=/i, '').split('-');
        const start = startStr ? Math.min(totalLen - 1, Math.max(0, parseInt(startStr, 10))) : 0;
        const end = endStr ? Math.min(totalLen - 1, Math.max(start, parseInt(endStr, 10))) : totalLen - 1;
        const slice = audioBuf.subarray(start, end + 1);
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalLen}`);
        res.setHeader('Content-Length', String(slice.length));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(slice);
        }
      } else {
        res.statusCode = 200;
        res.setHeader('Content-Length', String(totalLen));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(audioBuf);
        }
      }
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && reqUrl.startsWith('/media/')) {
      let rawId = '';
      try {
        rawId = decodeURIComponent(reqUrl.slice('/media/'.length));
      } catch {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Invalid media id' }));
        return;
      }
      const safeId = sanitizeMediaId(rawId);
      if (!safeId) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ ok: false, error: 'Media not found' }));
        return;
      }

      // Level 3: Protect exam media referenced inside any test while keeping avatars/covers/UI assets public
      const mediaPathNeedle = `/api/sync/media/${safeId}`;
      const referencingTests = findTestsReferencingMediaPath(store, mediaPathNeedle);
      const isProtectedExamMedia = referencingTests.length > 0;
      if (isProtectedExamMedia) {
        if (!viewer) {
          res.statusCode = 401;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ ok: false, error: 'Vui lòng đăng nhập để xem hình ảnh đề thi.' }));
          return;
        }
        const isViewerStaff = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
        if (!isViewerStaff) {
          const viewerLower = String(viewer.username || '').trim().toLowerCase();
          const hasAccessToAnyRefTest = referencingTests.some(t => {
            const hasSubmittedAttempt = (store.attempts || []).some(
              a =>
                a &&
                a.testId === t.id &&
                String(a.studentId || a.studentUsername || '').trim().toLowerCase() === viewerLower
            );
            if (hasSubmittedAttempt) return true;
            return checkStudentTestAccessForSession(store, viewer, t, {}, Date.now(), {
              checkMaxAttempts: false
            }).allowed;
          });
          if (!hasAccessToAnyRefTest) {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(JSON.stringify({ ok: false, error: 'Bạn không có quyền xem hình ảnh của đề thi này.' }));
            return;
          }
        }
      }

      let forceProxy = false;
      try {
        const parsedMediaQs = new URL(req.url || reqUrl, 'http://localhost').searchParams;
        forceProxy = parsedMediaQs.get('proxy') === '1';
      } catch {}
      const isCorsCanvasFetch =
        forceProxy || String(req.headers?.['sec-fetch-mode'] || '').trim().toLowerCase() === 'cors';
      const r2MediaKey = `media/${safeId}`;

      // Zero-egress path: redirect normal <img>/<video> requests directly to a short-lived R2 Presigned URL
      if (!isCorsCanvasFetch && (await checkR2KeyExistsCached(store, r2MediaKey))) {
        const presignedMediaUrl = buildPresignedR2RedirectUrl(
          store,
          r2MediaKey,
          req.method === 'HEAD' ? 'HEAD' : 'GET',
          2700
        );
        if (presignedMediaUrl) {
          res.statusCode = 302;
          res.setHeader('Location', presignedMediaUrl);
          res.setHeader('Cache-Control', 'private, no-store');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('X-Storage-Redirect', 'r2-presigned');
          res.end();
          return;
        }
      }

      let record = loadMediaRecord(store, safeId);
      if (!record && isCorsCanvasFetch && (await checkR2KeyExistsCached(store, r2MediaKey))) {
        try {
          const downloaded = await downloadBufferFromR2(r2MediaKey);
          if (downloaded?.ok && downloaded.buffer?.length) {
            record = {
              buffer: downloaded.buffer,
              meta: { mediaId: safeId, mimeType: downloaded.contentType || 'application/octet-stream', sizeBytes: downloaded.buffer.length }
            };
          }
        } catch {}
      }
      if (!record) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ ok: false, error: 'Media not found' }));
        return;
      }
      const totalLen = record.buffer.length;
      const etag = `"${safeId}"`;
      const mime = record.meta?.mimeType || 'application/octet-stream';
      res.setHeader('ETag', etag);
      res.setHeader(
        'Cache-Control',
        isProtectedExamMedia ? 'private, max-age=300' : 'public, max-age=31536000, immutable'
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const rangeHeader = req.headers?.range;
      if (!rangeHeader && matchesIfNoneMatch(req.headers?.['if-none-match'], etag)) {
        res.statusCode = 304;
        res.end();
        return;
      }

      res.setHeader('Content-Type', mime);
      res.setHeader('Accept-Ranges', 'bytes');
      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace(/^bytes=/i, '').split('-');
        const start = startStr ? Math.min(totalLen - 1, Math.max(0, parseInt(startStr, 10))) : 0;
        const end = endStr ? Math.min(totalLen - 1, Math.max(start, parseInt(endStr, 10))) : totalLen - 1;
        const slice = record.buffer.subarray(start, end + 1);
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalLen}`);
        res.setHeader('Content-Length', String(slice.length));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(slice);
        }
      } else {
        res.statusCode = 200;
        res.setHeader('Content-Length', String(totalLen));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(record.buffer);
        }
      }
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && reqUrl.startsWith('/audio/')) {
      let rawId = '';
      try {
        rawId = decodeURIComponent(reqUrl.slice('/audio/'.length));
      } catch {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Invalid audio id' }));
        return;
      }
      const safeReqAudioId = sanitizeAudioId(rawId);
      const audioPathNeedle = safeReqAudioId ? `/api/sync/audio/${safeReqAudioId}` : '';
      const referencingTests =
        audioPathNeedle && Array.isArray(store.tests)
          ? store.tests.filter(t => {
              if (!t || typeof t !== 'object') return false;
              if (String(t.listening?.audioUrl || '').includes(audioPathNeedle)) return true;
              if (
                Array.isArray(t.listening?.tracks) &&
                t.listening.tracks.some(tr => String(tr?.audioUrl || '').includes(audioPathNeedle))
              ) {
                return true;
              }
              if (t.speaking && typeof t.speaking === 'object') {
                if (String(t.speaking.part2?.audioUrl || '').includes(audioPathNeedle)) return true;
                for (const partKey of ['part1', 'part2', 'part3']) {
                  const pList = t.speaking[partKey]?.questions;
                  if (Array.isArray(pList) && pList.some(q => String(q?.audioUrl || '').includes(audioPathNeedle))) {
                    return true;
                  }
                }
              }
              return false;
            })
          : [];

      const isPublicFreeUnrestrictedTest = (t) => {
        if (!t || typeof t !== 'object') return false;
        if (t.visibility === 'private') return false;
        if (getTestPurchasePriceVnd(t) > 0) return false;
        if (normalizeClassIdList(t.assignedClassIds).length > 0) return false;
        if (String(t.examPassword || '').trim()) return false;
        if (String(t.speaking?.roomPassword || '').trim()) return false;
        return true;
      };
      const canViewerAccessReferencedTest = (t) => {
        if (!viewer) return isPublicFreeUnrestrictedTest(t);
        if (viewer.role === 'teacher' || viewer.isSuperAdmin) return true;
        return checkStudentTestAccessForSession(store, viewer, t, {}, Date.now(), { checkMaxAttempts: false }).allowed;
      };

      const isReferencedInTestAudio = referencingTests.length > 0;
      const hasPublicFreeTestRef = referencingTests.some(isPublicFreeUnrestrictedTest);
      const looksLikePromptAudio = safeReqAudioId.startsWith('spk_prompt_');
      if (!viewer && !hasPublicFreeTestRef && !looksLikePromptAudio) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Vui lòng đăng nhập để nghe audio.' }));
        return;
      }

      // Read lightweight metadata first (never loading multi-MB .bin into RAM before auth & R2 redirect check)
      const localMeta = loadAudioMeta(store, rawId);
      const isViewerStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));

      // If no local metadata exists and viewer cannot possibly be authorized for an unreferenced/non-prompt file,
      // fail closed immediately without touching R2.
      if (!localMeta && !isReferencedInTestAudio && !looksLikePromptAudio && !isViewerStaff) {
        if (!isR2RedirectAvailable(store)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ ok: false, error: 'Audio recording not found' }));
          return;
        }
        res.statusCode = viewer ? 403 : 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: false,
            error: viewer
              ? 'Bạn không có quyền truy cập bản ghi âm này.'
              : 'Vui lòng đăng nhập để nghe audio.'
          })
        );
        return;
      }

      let r2AudioKey = '';
      if (!localMeta) {
        r2AudioKey = safeReqAudioId ? await resolveR2AudioKey(store, safeReqAudioId, null) : '';
        if (!r2AudioKey) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ ok: false, error: 'Audio recording not found' }));
          return;
        }
      }
      const meta = localMeta || { audioId: safeReqAudioId, mimeType: 'audio/mpeg', r2Key: r2AudioKey };
      const ownerName = String(meta?.username || '').trim();
      const ownerKey = ownerName ? findUserKeyInStore(store, ownerName) : null;
      const ownerIsTeacher = Boolean(
        meta?.uploaderRole === 'teacher' ||
        (ownerKey && store.users?.[ownerKey]?.role === 'teacher')
      );
      const ownerIsStudent = Boolean(
        meta?.uploaderRole === 'student' ||
        (ownerKey && store.users?.[ownerKey]?.role === 'student')
      );
      const isVerifiedPromptAudio = Boolean(
        !ownerIsStudent &&
        (meta?.isPrompt === true || (safeReqAudioId.startsWith('spk_prompt_') && (!ownerName || ownerIsTeacher)))
      );
      const isOwnerMatch = Boolean(
        ownerName &&
        viewer?.username &&
        ownerName.toLowerCase() === String(viewer.username).toLowerCase()
      );

      let isAllowedAudio = false;
      let isCacheablePublicAudio = false;
      if (isReferencedInTestAudio) {
        isAllowedAudio = referencingTests.some(canViewerAccessReferencedTest);
        isCacheablePublicAudio = hasPublicFreeTestRef;
      } else if (isVerifiedPromptAudio) {
        isAllowedAudio = true;
        isCacheablePublicAudio = true;
      } else if (ownerIsTeacher) {
        // Teacher-uploaded unreferenced audio: allow authenticated users (or staff), keep private cache
        isAllowedAudio = Boolean(viewer);
        isCacheablePublicAudio = false;
      } else {
        // Personal student recording or orphan unowned file: FAIL-CLOSED unless staff or verified owner
        isAllowedAudio = Boolean(viewer && (isViewerStaff || (ownerName && isOwnerMatch)));
        isCacheablePublicAudio = false;
      }

      if (!isAllowedAudio) {
        res.statusCode = viewer ? 403 : 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: false,
            error: viewer
              ? 'Bạn không có quyền truy cập bản ghi âm này.'
              : 'Vui lòng đăng nhập để nghe audio.'
          })
        );
        return;
      }

      // Authorization PASSED -> check R2 (if not already resolved) and redirect 302 directly to a
      // short-lived R2 Presigned URL (45 min) so audio bytes & iOS Safari Range streaming bypass Railway Egress!
      if (!r2AudioKey && safeReqAudioId) {
        r2AudioKey = await resolveR2AudioKey(store, safeReqAudioId, meta);
      }
      if (r2AudioKey) {
        const presignedAudioUrl = buildPresignedR2RedirectUrl(
          store,
          r2AudioKey,
          req.method === 'HEAD' ? 'HEAD' : 'GET',
          2700
        );
        if (presignedAudioUrl) {
          res.statusCode = 302;
          res.setHeader('Location', presignedAudioUrl);
          res.setHeader('Cache-Control', 'private, no-store');
          res.setHeader('Vary', 'Cookie');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('X-Storage-Redirect', 'r2-presigned');
          res.end();
          return;
        }
      }

      const record = loadAudioRecord(store, rawId);
      if (!record) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ ok: false, error: 'Audio recording not found' }));
        return;
      }
      const totalLen = record.buffer.length;
      const rawStoredMime = String(record.meta?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      const mime = ALLOWED_AUDIO_MIMES.has(rawStoredMime) ? rawStoredMime : 'audio/webm';
      const audioEtag = `"aud_${record.meta?.audioId || sanitizeAudioId(rawId)}-${totalLen}"`;
      res.setHeader('ETag', audioEtag);
      res.setHeader(
        'Cache-Control',
        isCacheablePublicAudio
          ? 'public, max-age=31536000, immutable'
          : 'private, max-age=31536000, immutable'
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const rangeHeader = req.headers?.range;
      if (!rangeHeader && matchesIfNoneMatch(req.headers?.['if-none-match'], audioEtag)) {
        res.statusCode = 304;
        res.end();
        return;
      }

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', mime);

      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace(/^bytes=/i, '').split('-');
        const start = startStr ? Math.min(totalLen - 1, Math.max(0, parseInt(startStr, 10))) : 0;
        const end = endStr ? Math.min(totalLen - 1, Math.max(start, parseInt(endStr, 10))) : totalLen - 1;
        const slice = record.buffer.subarray(start, end + 1);
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalLen}`);
        res.setHeader('Content-Length', String(slice.length));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(slice);
        }
      } else {
        res.statusCode = 200;
        res.setHeader('Content-Length', String(totalLen));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(record.buffer);
        }
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/grade-speaking') {
      if (!viewer) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Vui lòng đăng nhập để sử dụng công cụ chấm Speaking.' }));
        return;
      }
      if (viewer.role !== 'teacher') {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Bài Speaking cần nộp chờ Ms. Như duyệt và chấm điểm.' }));
        return;
      }
      activeTelemetry.recordAiCall();
      const ip = getClientIp(req);
      if (!checkServerAiRateLimit(store, viewer, ip)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn đã vượt giới hạn 10 lượt gọi AI/phút. Vui lòng đợi 1 phút rồi thử lại.' });
        return;
      }
      const speakLockKey = `${viewer.username.toLowerCase()}:grade_speaking`;
      if (!acquireServerAiInFlight(store, speakLockKey)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Hệ thống đang chấm bài Speaking trước đó của bạn. Vui lòng chờ hoàn tất.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const recordings = Array.isArray(body?.recordings) ? body.recordings : [];
        const testTitle = body?.testTitle || 'IELTS Speaking Test';
        const partMode = body?.partMode || 'full';
        const effectiveKey = getEffectiveGeminiKey(store);

        let evaluation = null;
        let warning = '';

        if (effectiveKey) {
          try {
            evaluation = await gradeSpeakingWithGeminiServer({
              apiKey: effectiveKey,
              store,
              testTitle,
              partMode,
              recordings,
              actorUsername: viewer.username
            });
          } catch (geminiErr) {
            warning = geminiErr?.message || 'AI Speaking grading failed';
            console.error(
              `[AI Speaking Error] actor=${viewer.username} provider=${isServerOpenRouterKey(effectiveKey) ? 'openrouter' : 'gemini'} err="${warning}"`
            );
            // Do NOT silently overwrite student recordings with fake 0.0 / 2.0 heuristic scores when AI API fails!
            const errStatus = /429|rate|quota|giới hạn/i.test(warning)
              ? 429
              : /503|timeout|quá tải|abort/i.test(warning)
              ? 503
              : 502;
            sendJsonResponse(res, errStatus, {
              ok: false,
              error: `Chấm AI Speaking tạm thất bại (${warning}). Vui lòng bấm "AI Chấm Lại Từ Ghi Âm" sau giây lát.`
            });
            return;
          }
        } else {
          console.warn(`[AI Speaking Warning] actor=${viewer.username} no server AI key configured`);
        }

        if (!evaluation) {
          const enriched = await Promise.all(
            recordings.map(async r => {
              const { audioBuffer } = await loadAudioBufferForGrading(store, r);
              return { ...r, hasAudioBinary: Boolean(audioBuffer && audioBuffer.length > 256) };
            })
          );
          evaluation = simulateAISpeakingGrading({
            testTitle,
            partMode,
            recordings: enriched,
            fallbackReason: warning
          });
          if (warning) evaluation._fallbackReason = warning;
        }

        const aiGradingTicket = signToken(
          {
            kind: 'speaking_eval',
            username: viewer.username,
            testTitle,
            band: evaluation.overallBand,
            criteria: evaluation.criteria || {},
            overallFeedback: evaluation.overallFeedback || '',
            exp: Date.now() + 30 * 60 * 1000
          },
          store._authSecret
        );

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: true, evaluation: { ...evaluation, aiGradingTicket } }));
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Speaking grading failed' }));
      } finally {
        releaseServerAiInFlight(store, speakLockKey);
      }
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && reqUrl === '/daily/team-scoreboard') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để xem bảng điểm lớp.' }, req);
        return;
      }
      const urlObj = new URL(req.url || '/daily/team-scoreboard', 'http://localhost');
      const testId = urlObj.searchParams.get('testId') || '';
      const classId = urlObj.searchParams.get('classId') || '';
      const result = buildDailyTeamScoreboardPayload(store, viewer, { testId, classId });
      if (result.status !== 200) {
        sendJsonResponse(res, result.status, result.body, req);
        return;
      }
      const contentHash = crypto
        .createHash('sha1')
        .update(JSON.stringify(result.body))
        .digest('hex')
        .slice(0, 16);
      const etag = `W/"dts-${contentHash}"`;
      if (matchesIfNoneMatch(req?.headers?.['if-none-match'], etag)) {
        res.statusCode = 304;
        res.setHeader('ETag', etag);
        res.setHeader('Cache-Control', 'private, no-cache');
        res.setHeader('Vary', 'Accept-Encoding, Cookie');
        res.end();
        return;
      }
      sendJsonResponse(res, 200, result.body, req, {
        ETag: etag,
        'Cache-Control': 'private, no-cache',
        Vary: 'Accept-Encoding, Cookie'
      });
      return;
    }

    if (reqUrl === '/essaytown' || reqUrl.startsWith('/essaytown/')) {
      await handleEssayTownRequest({
        req,
        res,
        reqUrl,
        store,
        viewer,
        persistStore: () => {
          const isConfigToggle = reqUrl === '/essaytown/admin/config' && req.method === 'POST';
          if (isConfigToggle) {
            bumpStoreScopeVersions({ live: true });
          }
          if (onChanged) onChanged(store);
          else if (onFlush) onFlush(store);
          if (isConfigToggle) {
            scheduleBroadcast(50, { scopes: ['live'], broadcastAll: true });
          }
        },
        readJsonBody,
        sendJsonResponse,
        getEffectiveGeminiKey,
        callGeminiServerJson
      });
      return;
    }

    if (req.method === 'POST' && reqUrl === '/speaking/quick-translate') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để sử dụng dịch nhanh.' });
        return;
      }
      const ip = getClientIp(req);
      const userRateKey = `quick_translate:${viewer.username.toLowerCase()}`;
      const ipRateKey = `quick_translate_ip:${ip}`;
      if (
        !checkRateLimit(store._rateLimits, userRateKey, 40, 5 * 60 * 1000) ||
        !checkRateLimit(store._rateLimits, ipRateKey, 60, 5 * 60 * 1000)
      ) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn dịch nhanh quá nhiều lần liên tiếp. Vui lòng đợi ít phút.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const phrase = String(body?.phrase || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        const contextSentence = String(body?.contextSentence || '').replace(/\s+/g, ' ').trim().slice(0, 320);
        const wordCount = phrase ? phrase.split(/\s+/).filter(Boolean).length : 0;
        if (!phrase || wordCount < 1 || wordCount > 8) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng bôi đen cụm từ dài 1–6 từ để dịch nhanh.' });
          return;
        }
        if (!(store._quickTranslateCache instanceof Map)) {
          store._quickTranslateCache = new Map();
        }
        const cacheKey = phrase.toLowerCase();
        const cached = store._quickTranslateCache.get(cacheKey);
        if (cached) {
          sendJsonResponse(res, 200, { ok: true, ...cached, cached: true });
          return;
        }

        const effectiveKey = getEffectiveGeminiKey(store);
        let result = null;
        if (effectiveKey) {
          try {
            const prompt = `Translate this English IELTS Speaking phrase into concise, natural Vietnamese for an IELTS learner.
Phrase: "${phrase}"
Context sentence: "${contextSentence || '(none)'}"
Return ONLY strictly valid JSON (no markdown):
{
  "phrase": "${phrase}",
  "meaningVi": "nghĩa tiếng Việt ngắn gọn, tự nhiên (tối đa 12 từ)",
  "ipa": "/IPA chuẩn Anh-Anh hoặc Anh-Mỹ/",
  "usageTip": "1 câu ngắn tiếng Việt hướng dẫn cách dùng tự nhiên trong IELTS Speaking"
}`;
            const { parsed } = await callGeminiServerJson({
              apiKey: effectiveKey,
              requestParts: [{ text: prompt }],
              temperature: 0.1,
              maxOutputTokens: 400,
              taskType: 'quick_translate',
              expectJson: true,
              store,
              actorUsername: viewer.username
            });
            if (parsed && typeof parsed === 'object') {
              result = {
                phrase: String(parsed.phrase || phrase).trim().slice(0, 120),
                meaningVi: String(parsed.meaningVi || '').trim().slice(0, 180) || 'Cụm từ tiếng Anh hữu ích trong IELTS Speaking',
                ipa: String(parsed.ipa || '').trim().slice(0, 100),
                usageTip: String(parsed.usageTip || '').trim().slice(0, 240)
              };
            }
          } catch (trErr) {
            console.warn('[Speaking Quick Translate AI Error]', trErr?.message || trErr);
          }
        }

        if (!result) {
          result = {
            phrase,
            meaningVi: 'Đã lưu cụm từ (chưa có kết nối AI dịch tự động)',
            ipa: '',
            usageTip: contextSentence ? `Ngữ cảnh: "${contextSentence.slice(0, 160)}"` : 'Dùng cụm từ này để tăng điểm Lexical Resource.'
          };
        }

        if (store._quickTranslateCache.size >= 500) {
          const oldestKey = store._quickTranslateCache.keys().next().value;
          if (oldestKey) store._quickTranslateCache.delete(oldestKey);
        }
        store._quickTranslateCache.set(cacheKey, result);

        sendJsonResponse(res, 200, { ok: true, ...result, cached: false });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Không thể dịch cụm từ lúc này.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/grade-writing') {
      if (!viewer) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Vui lòng đăng nhập để sử dụng công cụ phân tích Writing.' }));
        return;
      }
      if (viewer.role !== 'teacher') {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'Bài Writing cần nộp chờ Ms. Như duyệt và chấm điểm.' }));
        return;
      }
      activeTelemetry.recordAiCall();
      const ip = getClientIp(req);
      if (!checkServerAiRateLimit(store, viewer, ip)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Bạn đã vượt giới hạn 10 lượt gọi AI/phút. Vui lòng đợi 1 phút rồi thử lại.' });
        return;
      }
      const writeLockKey = `${viewer.username.toLowerCase()}:grade_writing`;
      if (!acquireServerAiInFlight(store, writeLockKey)) {
        sendJsonResponse(res, 429, { ok: false, error: 'Hệ thống đang chấm bài Writing trước đó của bạn. Vui lòng chờ hoàn tất.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const task1Prompt = String(body?.task1Prompt || '');
        const task1Text = String(body?.task1Text || '');
        const task2Prompt = String(body?.task2Prompt || '');
        const task2Text = String(body?.task2Text || '');
        const attemptId = String(body?.attemptId || '').trim();
        const effectiveKey = getEffectiveGeminiKey(store);

        let evaluation = null;
        let warning = '';

        const w1Count = getWordCount(task1Text);
        const w2Count = getWordCount(task2Text);
        if (w1Count === 0 && w2Count === 0) {
          evaluation = normalizeWritingAnalysisPayload(
            {
              feedback: 'Thí sinh bỏ trống cả Task 1 và Task 2 (0 từ), không có nội dung để chấm điểm → Band Writing 0.0.',
              strengths: [],
              improvements: ['Cần viết đầy đủ bài làm Task 1 (tối thiểu 150 từ) và Task 2 (tối thiểu 250 từ) trước khi nộp bài.']
            },
            { w1Count: 0, w2Count: 0, usedModel: 'empty-submission-guard' }
          );
        } else if (effectiveKey) {
          try {
            const promptText = buildWritingGradingPrompt({ task1Prompt, task1Text, task2Prompt, task2Text });
            const { parsed, usedModel } = await callGeminiServerJson({
              apiKey: effectiveKey,
              requestParts: [{ text: promptText }],
              temperature: 0.12,
              maxOutputTokens: AI_TASK_MAX_TOKENS.grade_writing,
              taskType: 'grade_writing',
              expectJson: true,
              store,
              actorUsername: viewer.username
            });
            evaluation = normalizeWritingAnalysisPayload(parsed, {
              w1Count,
              w2Count,
              task1Text,
              task2Text,
              task1Prompt,
              task2Prompt,
              usedModel
            });
          } catch (geminiErr) {
            warning = geminiErr?.message || 'AI Writing grading failed, fallback used';
          }
        }

        if (!evaluation) {
          evaluation = simulateAIWritingGrading({
            _task1Prompt: task1Prompt,
            task1Text,
            _task2Prompt: task2Prompt,
            task2Text
          });
          if (warning) evaluation._fallbackReason = warning;
        }

        const writingDigest = crypto
          .createHash('sha256')
          .update(`${task1Text}||${task2Text}`)
          .digest('hex')
          .slice(0, 24);

        const aiWritingTicket = signToken(
          {
            kind: 'writing_eval',
            username: viewer.username,
            digest: writingDigest,
            task1Band: evaluation.task1Band,
            task2Band: evaluation.task2Band,
            overallBand: evaluation.overallBand,
            feedback: evaluation.feedback || '',
            exp: Date.now() + 30 * 60 * 1000
          },
          store._authSecret
        );

        let updatedAttempt = null;
        if (attemptId) {
          const attIdx = (store.attempts || []).findIndex(a => a.id === attemptId);
          if (attIdx >= 0) {
            const targetAtt = store.attempts[attIdx];
            const canUpdate = viewer.role === 'teacher';
            if (canUpdate) {
              const linkedTest = (store.tests || []).find(t => t.id === targetAtt.testId);
              const rawScope =
                String(body?.writingTaskScope || targetAtt.writingTaskScope || linkedTest?.writingTaskScope || '').trim() ||
                (String(targetAtt.dailySubCategory || linkedTest?.dailySubCategory || '').startsWith('w1_')
                  ? 'task1'
                  : String(targetAtt.dailySubCategory || linkedTest?.dailySubCategory || '') === 'w2_essay'
                  ? 'task2'
                  : 'both');
              const effectiveScope =
                targetAtt.testMode === 'single_skill' && targetAtt.focusSkill === 'writing'
                  ? (rawScope === 'task1' || rawScope === 'task2' ? rawScope : 'both')
                  : 'both';
              const wBandFinal =
                effectiveScope === 'task1'
                  ? evaluation.task1Band
                  : effectiveScope === 'task2'
                  ? evaluation.task2Band
                  : evaluation.overallBand;
              const nextScores = {
                ...(targetAtt.scores || {}),
                writing: {
                  task1Band: effectiveScope === 'task2' ? null : evaluation.task1Band,
                  task2Band: effectiveScope === 'task1' ? null : evaluation.task2Band,
                  overallBand: wBandFinal
                }
              };
              const activeBands = [];
              if ((nextScores.listening?.total || 0) > 0) activeBands.push(Number(nextScores.listening.band) || 0);
              if ((nextScores.reading?.total || 0) > 0) activeBands.push(Number(nextScores.reading.band) || 0);
              activeBands.push(wBandFinal);
              if (typeof nextScores.speaking?.band === 'number') activeBands.push(Number(nextScores.speaking.band));
              const nextOverall = targetAtt.testMode === 'single_skill' && targetAtt.focusSkill === 'writing'
                ? wBandFinal
                : calculateOverallIeltsBand(activeBands);
              const mergedInlineRes = mergeAiErrorsForAttempt({
                w1Text: targetAtt.answers?.w1 || task1Text,
                w2Text: targetAtt.answers?.w2 || task2Text,
                aiErrors: evaluation.spellingGrammarNotes || [],
                existingAnnotations: targetAtt.inlineAnnotations || [],
                writingTaskScope: effectiveScope,
                replacePreviousAi: true
              });
              updatedAttempt = {
                ...targetAtt,
                writingTaskScope: effectiveScope,
                aiGraded: true,
                // Keep existing approval state: AI draft grading stays hidden from students until Ms. Nhu clicks Approve!
                teacherGraded: Boolean(targetAtt.teacherGraded),
                aiDetails: { ...evaluation, overallBand: wBandFinal },
                inlineAnnotations: mergedInlineRes.annotations,
                scores: nextScores,
                overallBand: nextOverall,
                teacherFeedback: evaluation.feedback || targetAtt.teacherFeedback || ''
              };
              store.attempts[attIdx] = updatedAttempt;
              bumpStoreScopeVersions({ live: true });
              onChanged?.(store);
              scheduleBroadcast(40, {
                scopes: ['live'],
                broadcastAll: false,
                includeStaff: true,
                targetUsernames: targetAtt.studentId ? [targetAtt.studentId] : []
              });
            }
          }
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: true, evaluation: { ...evaluation, aiWritingTicket }, attempt: updatedAttempt }));
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Writing grading failed' }));
      } finally {
        releaseServerAiInFlight(store, writeLockKey);
      }
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (reqUrl === '/state' || reqUrl === '/catalog' || reqUrl === '/live')) {
      if (pruneExpiredStoreChats(store, Date.now())) {
        onChanged?.(store);
        scheduleBroadcast(120, { scopes: ['game'], broadcastAll: true });
      }
      if (viewer && recordUserLoginDay(store, viewer)) {
        store.version += 1;
        store.liveVersion = (Number(store.liveVersion) || 1) + 1;
        onChanged?.(store);
        scheduleBroadcast(150, { scopes: ['live'], broadcastAll: false, targetUsernames: [viewer.username] });
      }
      const todayKey = getVietnamDateKey(Date.now());
      let requestedScope = reqUrl === '/catalog' ? 'catalog' : reqUrl === '/live' ? 'live' : 'full';
      let requestedPin = '';
      let qSinceVersion = NaN;
      let qBootId = '';
      let qDateKey = '';
      let qUser = '';
      try {
        const parsedQuery = new URL(req.url || '/state', 'http://localhost').searchParams;
        const rawScope = String(parsedQuery.get('scope') || '').trim().toLowerCase();
        if (['full', 'catalog', 'live', 'game'].includes(rawScope)) {
          requestedScope = rawScope;
        }
        if (requestedScope === 'game') {
          requestedPin = String(parsedQuery.get('pin') || '').trim().slice(0, 32);
        }
        if (parsedQuery.has('sinceVersion')) {
          qSinceVersion = Number(parsedQuery.get('sinceVersion'));
        } else if (parsedQuery.has('v')) {
          qSinceVersion = Number(parsedQuery.get('v'));
        }
        qBootId = String(parsedQuery.get('bootId') || '').trim();
        qDateKey = String(parsedQuery.get('dateKey') || '').trim();
        qUser = String(parsedQuery.get('user') || '').trim();
      } catch {}

      const currentScopeVersion =
        requestedScope === 'catalog'
          ? Number(store.catalogVersion) || 1
          : requestedScope === 'game'
          ? Number(store.gameVersion) || 1
          : requestedScope === 'live'
          ? Number(store.liveVersion) || Math.max(1, Number(store.version) || 1)
          : store.version;

      const stateVersionKey = computeStateEtag(viewer, todayKey, requestedScope, requestedPin);
      const knownContentEtag = viewerVersionToContentEtag.get(stateVersionKey) || '';
      const versionQueryUnchanged = Boolean(
        viewer &&
        Number.isFinite(qSinceVersion) &&
        qSinceVersion === currentScopeVersion &&
        (!qBootId || qBootId === (store._bootId || '')) &&
        (!qDateKey || qDateKey === todayKey) &&
        (!qUser || qUser === viewer.username)
      );

      const ifNoneMatch = req.headers?.['if-none-match'];
      if (
        (knownContentEtag && matchesIfNoneMatch(ifNoneMatch, knownContentEtag)) ||
        matchesIfNoneMatch(ifNoneMatch, stateVersionKey) ||
        versionQueryUnchanged
      ) {
        res.statusCode = 304;
        res.setHeader('ETag', knownContentEtag || stateVersionKey);
        res.setHeader('Cache-Control', 'private, no-cache');
        res.setHeader('Vary', 'Accept-Encoding, Cookie');
        res.end();
        return;
      }

      sendCachedCompressedState(req, res, stateVersionKey, viewer, requestedScope, { pin: requestedPin });
      return;
    }

    if (req.method === 'GET' && reqUrl === '/stream') {
      if (!viewer) {
        sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để kết nối đồng bộ realtime.' }, req);
        return;
      }
      // Cleanup dead SSE sockets before enforcing caps
      for (const existingRes of sseClients) {
        if (existingRes.destroyed || existingRes.writableEnded) {
          sseClients.delete(existingRes);
        }
      }
      // Classroom Wi-Fi safe limits: NO low per-IP cap (30-50+ students share 1 classroom IP cleanly).
      // Enforce per-sid tab cap (evict oldest tab when >6 tabs share same sid) + high global RAM guard (2000).
      const MAX_SSE_PER_SID = 6;
      const MAX_SSE_GLOBAL = 2000;
      const currentSid = String(viewerPayload?.sid || '').trim();
      if (currentSid) {
        const sameSidStreams = [];
        for (const existingRes of sseClients) {
          const info = sseClientUsers.get(existingRes);
          if (info && info.sid === currentSid) {
            sameSidStreams.push(existingRes);
          }
        }
        while (sameSidStreams.length >= MAX_SSE_PER_SID) {
          const oldest = sameSidStreams.shift();
          if (oldest) {
            sseClients.delete(oldest);
            try {
              oldest.end();
            } catch {}
          }
        }
      }
      if (sseClients.size >= MAX_SSE_GLOBAL) {
        sendJsonResponse(res, 503, { ok: false, error: 'Hệ thống đang quá tải kết nối realtime. Vui lòng thử lại sau giây lát.' }, req);
        return;
      }

      if (pruneExpiredStoreChats(store, Date.now())) {
        onChanged?.(store);
        scheduleBroadcast(120, { scopes: ['game'], broadcastAll: true });
      }
      if (viewer && recordUserLoginDay(store, viewer)) {
        store.version += 1;
        store.liveVersion = (Number(store.liveVersion) || 1) + 1;
        onChanged?.(store);
      }
      const todayKey = getVietnamDateKey(Date.now());
      const catVer = Number(store.catalogVersion) || 1;
      const liveVer = Number(store.liveVersion) || Math.max(1, Number(store.version) || 1);
      const gameVer = Number(store.gameVersion) || 1;
      let qLastVersion = NaN;
      let qBootId = '';
      let qDateKey = '';
      try {
        const parsedQuery = new URL(req.url || '/stream', 'http://localhost').searchParams;
        if (parsedQuery.has('lastVersion')) {
          qLastVersion = Number(parsedQuery.get('lastVersion'));
        }
        qBootId = String(parsedQuery.get('bootId') || '').trim();
        qDateKey = String(parsedQuery.get('dateKey') || '').trim();
      } catch {}

      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      sseClients.add(res);
      const clientAlreadyCurrent = Boolean(
        viewer &&
        Number.isFinite(qLastVersion) &&
        qLastVersion === store.version &&
        qBootId &&
        qBootId === (store._bootId || '') &&
        qDateKey === todayKey
      );
      sseClientUsers.set(
        res,
        viewer
          ? {
              username: viewer.username,
              tokenVersion: viewer.tokenVersion || 1,
              sid: viewerPayload?.sid || '',
              lastSentVersion: store.version,
              lastSentDateKey: todayKey
            }
          : null
      );
      activeTelemetry.recordSseConnected(viewer);

      if (clientAlreadyCurrent) {
        res.write(
          `event: sync_ack\ndata: ${JSON.stringify({
            version: store.version,
            catalogVersion: catVer,
            liveVersion: liveVer,
            gameVersion: gameVer,
            bootId: store._bootId || '',
            buildId: store._buildId || '',
            dateKey: todayKey,
            serverTime: Date.now()
          })}\n\n`
        );
      } else {
        res.write(
          `event: sync_version\ndata: ${JSON.stringify({
            version: store.version,
            catalogVersion: catVer,
            liveVersion: liveVer,
            gameVersion: gameVer,
            changedScopes: ['live'],
            bootId: store._bootId || '',
            buildId: store._buildId || '',
            dateKey: todayKey,
            serverTime: Date.now()
          })}\n\n`
        );
      }

      const keepAlive = setInterval(() => {
        try {
          res.write(': keepalive\n\n');
        } catch (_err) {
          clearInterval(keepAlive);
          sseClients.delete(res);
        }
      }, 25000);

      req.on('close', () => {
        clearInterval(keepAlive);
        sseClients.delete(res);
      });
      return;
    }

    // ==========================================
    // RAM-ONLY EXAM SESSION & LIVE PROCTORING ENDPOINTS (ZERO DISK I/O, ZERO STUDENT SSE FANOUT)
    // ==========================================
    if (req.method === 'POST' && reqUrl === '/exam/session/start') {
      try {
        const body = await readJsonBody(req);
        const result = startOrResumeExamSessionInRam(store, viewer, viewerPayload?.sid || '', body, Date.now());
        if (!result.ok) {
          sendJsonResponse(res, result.status || 403, {
            ok: false,
            error: result.error || 'Không thể khởi tạo phiên thi.',
            ...(result.code ? { code: result.code } : {})
          });
          return;
        }
        if (result.monitorChanged) {
          notifyStaffMonitorUpdate({ immediate: true });
        }
        sendJsonResponse(res, 200, {
          ok: true,
          resumed: Boolean(result.resumed),
          rebound: Boolean(result.rebound),
          session: serializeExamSessionForStudent(result.session)
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi khởi tạo phiên thi.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/exam/session/violation') {
      try {
        const body = await readJsonBody(req);
        const result = reportExamViolationInRam(store, viewer, viewerPayload?.sid || '', body, Date.now());
        if (!result.ok) {
          sendJsonResponse(res, result.status || 403, {
            ok: false,
            error: result.error || 'Không thể ghi nhận vi phạm.',
            ...(result.code ? { code: result.code } : {})
          });
          return;
        }
        if (result.monitorChanged) {
          notifyStaffMonitorUpdate({ immediate: true });
        }
        sendJsonResponse(res, 200, {
          ok: true,
          examSessionId: result.examSessionId || '',
          violationCount: result.violationCount || 0,
          tabSwitchCount: result.tabSwitchCount || 0,
          maxViolations: result.maxViolations || 3,
          exceededThreshold: Boolean(result.exceededThreshold),
          ...(result.throttled ? { throttled: true } : {})
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi ghi nhận vi phạm.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/exam/session/heartbeat') {
      try {
        const body = await readJsonBody(req, 512 * 1024);
        const result = updateExamSessionHeartbeatInRam(store, viewer, viewerPayload?.sid || '', body, Date.now());
        if (!result.ok) {
          sendJsonResponse(res, result.status || 403, {
            ok: false,
            error: result.error || 'Không thể đồng bộ nhịp phiên thi.',
            ...(result.code ? { code: result.code } : {})
          });
          return;
        }
        if (result.monitorChanged) {
          notifyStaffMonitorUpdate({ immediate: false });
        }
        sendJsonResponse(res, 200, {
          ok: true,
          active: Boolean(result.active),
          monitored: Boolean(result.monitored),
          ...(result.expired ? { expired: true } : {}),
          ...(result.examSessionId ? { examSessionId: result.examSessionId } : {}),
          ...(result.serverNowMs ? { serverNowMs: result.serverNowMs } : {}),
          ...(result.serverDeadlineMs ? { serverDeadlineMs: result.serverDeadlineMs } : {}),
          ...(result.extraSeconds !== undefined ? { extraSeconds: result.extraSeconds } : {}),
          ...(result.remainingServerSeconds !== undefined ? { remainingServerSeconds: result.remainingServerSeconds } : {}),
          ...(result.violationCount !== undefined ? { violationCount: result.violationCount } : {}),
          ...(result.tabSwitchCount !== undefined ? { tabSwitchCount: result.tabSwitchCount } : {})
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi heartbeat phiên thi.' });
      }
      return;
    }

    if (req.method === 'GET' && reqUrl === '/proctor/live-sessions') {
      const isStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên / Quản trị viên mới có quyền truy cập Phòng Thi Trực Tiếp.' });
        return;
      }
      const nowMs = Date.now();
      sendJsonResponse(
        res,
        200,
        {
          ok: true,
          serverNowMs: nowMs,
          sessions: buildLiveExamMonitorList(nowMs)
        },
        req
      );
      return;
    }

    if (req.method === 'POST' && reqUrl === '/proctor/warn') {
      const isStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên / Quản trị viên mới có quyền gửi cảnh cáo.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const sessionId = String(body?.examSessionId || '').trim();
        const message = String(body?.message || '').trim().slice(0, 400);
        if (!sessionId || !message) {
          sendJsonResponse(res, 400, { ok: false, error: 'Thiếu mã phiên thi hoặc nội dung cảnh cáo.' });
          return;
        }
        const { sessions } = ensureExamSessionMaps(store);
        const sess = sessions.get(sessionId);
        if (!sess || sess.endedAtMs) {
          sendJsonResponse(res, 404, { ok: false, error: 'Phiên thi không còn hoạt động.' });
          return;
        }
        const nowMs = Date.now();
        const warning = {
          id: `warn_${nowMs.toString(36)}`,
          message,
          sentBy: viewer.name || viewer.username,
          sentByUsername: viewer.username,
          sentAtMs: nowMs
        };
        sess.warnings = [...(Array.isArray(sess.warnings) ? sess.warnings.slice(-19) : []), warning];
        const delivered = sendDirectSseEvent(
          'exam_proctor_cmd',
          {
            cmd: 'WARN',
            examSessionId: sess.examSessionId,
            testId: sess.testId,
            message,
            sentBy: warning.sentBy,
            sentAtMs: nowMs
          },
          { targetUsernames: [sess.username] }
        );
        notifyStaffMonitorUpdate({ immediate: true });
        sendJsonResponse(res, 200, {
          ok: true,
          delivered,
          warning
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi gửi cảnh cáo.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/proctor/add-time') {
      const isStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên / Quản trị viên mới có quyền cộng thêm giờ thi.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const sessionId = String(body?.examSessionId || '').trim();
        const minutes = Math.max(1, Math.min(60, Math.round(Number(body?.minutes) || 5)));
        const { sessions } = ensureExamSessionMaps(store);
        const sess = sessions.get(sessionId);
        if (!sess || sess.endedAtMs) {
          sendJsonResponse(res, 404, { ok: false, error: 'Phiên thi không còn hoạt động.' });
          return;
        }
        const addSeconds = minutes * 60;
        const nowMs = Date.now();
        sess.extraSeconds = (Number(sess.extraSeconds) || 0) + addSeconds;
        sess.serverDeadlineMs = Math.max(nowMs, Number(sess.serverDeadlineMs) || nowMs) + addSeconds * 1000;
        sess.remainingSeconds = Math.max(0, Number(sess.remainingSeconds) || 0) + addSeconds;
        if (sess.enableLiveMonitor) {
          persistActiveExamSessionsSidecar(store);
        }
        const delivered = sendDirectSseEvent(
          'exam_proctor_cmd',
          {
            cmd: 'ADD_TIME',
            examSessionId: sess.examSessionId,
            testId: sess.testId,
            addMinutes: minutes,
            addSeconds,
            extraSeconds: sess.extraSeconds,
            serverDeadlineMs: sess.serverDeadlineMs,
            sentBy: viewer.name || viewer.username,
            sentAtMs: nowMs
          },
          { targetUsernames: [sess.username] }
        );
        notifyStaffMonitorUpdate({ immediate: true });
        sendJsonResponse(res, 200, {
          ok: true,
          delivered,
          addSeconds,
          extraSeconds: sess.extraSeconds,
          serverDeadlineMs: sess.serverDeadlineMs
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi cộng thêm giờ thi.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/proctor/reset-device') {
      const isStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên / Quản trị viên mới có quyền reset phiên đổi máy.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const sessionId = String(body?.examSessionId || '').trim();
        const { sessions } = ensureExamSessionMaps(store);
        const sess = sessions.get(sessionId);
        if (!sess || sess.endedAtMs) {
          sendJsonResponse(res, 404, { ok: false, error: 'Phiên thi không còn hoạt động.' });
          return;
        }
        const nowMs = Date.now();
        const oldSid = String(sess.boundSid || '');
        sess.awaitingDeviceRebind = true;
        sess.boundSid = '';
        sess.deviceResetAtMs = nowMs;
        sess.deviceResetBy = viewer.username;
        if (sess.enableLiveMonitor) {
          persistActiveExamSessionsSidecar(store);
        }
        const delivered = sendDirectSseEvent(
          'exam_proctor_cmd',
          {
            cmd: 'DEVICE_RESET_KICK',
            examSessionId: sess.examSessionId,
            testId: sess.testId,
            message: 'Giáo viên đã reset phiên để chuyển sang thiết bị mới. Thiết bị này đã rời khỏi phòng thi để tránh trùng bài nộp.',
            sentBy: viewer.name || viewer.username,
            sentAtMs: nowMs
          },
          { targetUsernames: [sess.username], ...(oldSid ? { targetSid: oldSid } : {}) }
        );
        notifyStaffMonitorUpdate({ immediate: true });
        sendJsonResponse(res, 200, {
          ok: true,
          delivered,
          examSessionId: sess.examSessionId,
          awaitingDeviceRebind: true
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi reset phiên đổi máy.' });
      }
      return;
    }

    if (req.method === 'POST' && reqUrl === '/proctor/force-submit') {
      const isStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Giáo viên / Quản trị viên mới có quyền buộc nộp bài.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const sessionId = String(body?.examSessionId || '').trim();
        const useRamDraftIfOffline = Boolean(body?.useRamDraftIfOffline);
        const { sessions, activeByUser } = ensureExamSessionMaps(store);
        const sess = sessions.get(sessionId);
        if (!sess || sess.endedAtMs) {
          sendJsonResponse(res, 404, { ok: false, error: 'Phiên thi không còn hoạt động.' });
          return;
        }
        const nowMs = Date.now();
        const delivered = sendDirectSseEvent(
          'exam_proctor_cmd',
          {
            cmd: 'FORCE_SUBMIT',
            examSessionId: sess.examSessionId,
            testId: sess.testId,
            message: 'Giáo viên / Giám thị đã yêu cầu kết thúc và nộp bài thi ngay lập tức.',
            sentBy: viewer.name || viewer.username,
            sentAtMs: nowMs
          },
          { targetUsernames: [sess.username] }
        );

        // If student is offline (or teacher explicitly confirms server-side chốt nộp from RAM draft), finalize attempt now
        if (useRamDraftIfOffline || delivered === 0) {
          const testObj = (store.tests || []).find(t => t && t.id === sess.testId);
          const draftAnswers = sess.draftSnapshot?.answers && typeof sess.draftSnapshot.answers === 'object'
            ? sess.draftSnapshot.answers
            : {};
          const serverObjEval = evaluateObjectiveScoresForAttempt(testObj, draftAnswers);
          const effectiveTestMode = testObj?.testMode === 'single_skill' ? 'single_skill' : 'full_exam';
          const focusSkill = effectiveTestMode === 'single_skill' ? (testObj?.focusSkill || null) : null;
          const isSingleObjective = effectiveTestMode === 'single_skill' && (focusSkill === 'reading' || focusSkill === 'listening');
          const sanitizedScores = effectiveTestMode === 'single_skill' && focusSkill
            ? {
                ...(focusSkill === 'listening' ? { listening: serverObjEval?.scores?.listening || { raw: 0, total: 0, band: null } } : {}),
                ...(focusSkill === 'reading' ? { reading: serverObjEval?.scores?.reading || { raw: 0, total: 0, band: null } } : {}),
                ...(focusSkill === 'writing' ? { writing: { task1Band: null, task2Band: null, overallBand: null } } : {}),
                ...(focusSkill === 'speaking' ? { speaking: { band: null, criteria: {} } } : {})
              }
            : {
                listening: serverObjEval?.scores?.listening || { raw: 0, total: 0, band: null },
                reading: serverObjEval?.scores?.reading || { raw: 0, total: 0, band: null },
                writing: { task1Band: null, task2Band: null, overallBand: null },
                speaking: { band: null, criteria: {} }
              };
          const serverDurationSeconds = Math.max(1, Math.round((nowMs - (sess.serverStartedAtMs || nowMs)) / 1000));
          const graceMs = Number(sess.gracePeriodMs) || EXAM_GRACE_PERIOD_MS;
          const lateSubmitSeconds =
            sess.serverDeadlineMs && nowMs > sess.serverDeadlineMs + graceMs
              ? Math.max(1, Math.round((nowMs - sess.serverDeadlineMs) / 1000))
              : 0;
          const mergedViolations = mergeServerAndClientViolations(sess.violations, [], sess.tabSwitchCount, 0);
          const attemptId = `att_fs_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          const timeliness = computeTestTimelinessServer(testObj, nowMs);
          const forcedAttempt = {
            id: attemptId,
            testId: sess.testId,
            testTitle: sess.testTitle || testObj?.title || sess.testId,
            testMode: effectiveTestMode,
            focusSkill,
            examCategory: sess.examCategory || 'periodic_mock',
            examSessionId: sess.examSessionId,
            studentId: sess.username,
            studentName: sess.studentName || sess.username,
            startedAtMs: sess.serverStartedAtMs || nowMs,
            startedAt: formatViDateTimeServer(sess.serverStartedAtMs || nowMs),
            submittedAtMs: nowMs,
            submittedAt: formatViDateTimeServer(nowMs),
            durationSeconds: serverDurationSeconds,
            serverDurationSeconds,
            lateSubmitSeconds,
            answers: draftAnswers,
            antiCheatLogs: mergedViolations.antiCheatLogs,
            tabSwitchCount: mergedViolations.tabSwitchCount,
            maxViolations: sess.maxViolations || 3,
            violationThresholdExceeded:
              mergedViolations.tabSwitchCount >= (sess.maxViolations || 3) ||
              mergedViolations.antiCheatLogs.length >= (sess.maxViolations || 3),
            forcedSubmitByTeacher: true,
            forcedSubmitBy: viewer.username,
            forcedSubmitAtMs: nowMs,
            ...timeliness,
            scores: sanitizedScores,
            ...(serverObjEval?.questionTypeBreakdown ? { questionTypeBreakdown: serverObjEval.questionTypeBreakdown } : {}),
            overallBand: isSingleObjective ? (serverObjEval?.overallBand ?? null) : null,
            teacherGraded: isSingleObjective,
            aiGraded: false,
            teacherFeedback: ''
          };

          store.attempts = [forcedAttempt, ...(store.attempts || [])];
          appendAdminAuditLog(store, viewer, {
            action: 'FORCE_SUBMIT_EXAM_SESSION',
            category: 'exam',
            targetId: attemptId,
            targetLabel: `${sess.studentName || sess.username} · ${sess.testTitle || sess.testId}`,
            summary: `Buộc nộp bài bằng bản nháp RAM cho ${sess.studentName || sess.username} (@${sess.username})`
          });
          bumpStoreScopeVersions({ live: true });
          store._localMutated = true;
          sess.endedAtMs = nowMs;
          sess.endReason = 'forced_submit';
          sess.attemptId = attemptId;
          sess.awaitingDeviceRebind = false;
          const uKey = String(sess.username || '').toLowerCase();
          if (activeByUser.get(uKey) === sess.examSessionId) activeByUser.delete(uKey);
          if (sess.enableLiveMonitor) {
            persistActiveExamSessionsSidecar(store);
          }
          if (onFlush) onFlush(store);
          else onChanged?.(store);
          scheduleBroadcast(50, {
            scopes: ['attempts'],
            broadcastAll: false,
            includeStaff: true,
            targetUsernames: [sess.username, viewer.username]
          });
          notifyStaffMonitorUpdate({ immediate: true });
          sendJsonResponse(res, 200, {
            ok: true,
            mode: 'server_draft_submitted',
            delivered,
            attemptId,
            forcedSubmitByTeacher: true
          });
          return;
        }

        notifyStaffMonitorUpdate({ immediate: true });
        sendJsonResponse(res, 200, {
          ok: true,
          mode: 'sse_sent',
          delivered,
          onlineViaSse: delivered > 0
        });
      } catch (err) {
        sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi buộc nộp bài.' });
      }
      return;
    }

    // Lazy-loaded Writing Forensic Playback endpoint (Teacher/Admin ONLY -> 403 for students/guests)
    const writingPlaybackMatch = req.method === 'GET' && reqUrl.match(/^\/attempts\/([^/]+)\/writing-playback$/);
    if (writingPlaybackMatch) {
      const isStaff = Boolean(viewer && (viewer.role === 'teacher' || viewer.isSuperAdmin));
      if (!isStaff) {
        sendJsonResponse(res, 403, {
          ok: false,
          error: 'Chỉ Giáo viên / Quản trị viên mới có quyền xem lịch sử Playback bài viết.'
        });
        return;
      }
      let decodedId = '';
      try {
        decodedId = decodeURIComponent(writingPlaybackMatch[1]);
      } catch {
        decodedId = '';
      }
      const safeId = sanitizeForensicAttemptId(decodedId);
      if (!safeId) {
        sendJsonResponse(res, 400, { ok: false, error: 'Mã bài làm không hợp lệ.' });
        return;
      }
      const playback = loadWritingForensicPlayback(store, safeId);
      if (!playback) {
        sendJsonResponse(res, 404, { ok: false, error: 'Bài làm này không có dữ liệu Playback.' });
        return;
      }
      sendJsonResponse(res, 200, {
        ok: true,
        attemptId: safeId,
        savedAtMs: playback.savedAtMs || 0,
        summary: playback.summary || null,
        snapshots: Array.isArray(playback.snapshots) ? playback.snapshots : []
      }, req);
      return;
    }

    if (req.method === 'POST' && reqUrl === '/action') {
      try {
        const body = await readJsonBody(req, MAX_SYNC_ACTION_BODY_BYTES);
        // RAM-only exam session actions routed via /action never persist to disk or bump liveVersion
        if (body.type === 'START_EXAM_SESSION') {
          const result = startOrResumeExamSessionInRam(store, viewer, viewerPayload?.sid || '', body.payload || {}, Date.now());
          if (!result.ok) {
            sendJsonResponse(res, result.status || 403, {
              ok: false,
              error: result.error || 'Không thể khởi tạo phiên thi.',
              ...(result.code ? { code: result.code } : {})
            });
            return;
          }
          if (result.monitorChanged) notifyStaffMonitorUpdate({ immediate: true });
          sendJsonResponse(res, 200, {
            ok: true,
            ramOnly: true,
            resumed: Boolean(result.resumed),
            rebound: Boolean(result.rebound),
            session: serializeExamSessionForStudent(result.session)
          });
          return;
        }
        if (body.type === 'REPORT_EXAM_VIOLATION') {
          const result = reportExamViolationInRam(store, viewer, viewerPayload?.sid || '', body.payload || {}, Date.now());
          if (!result.ok) {
            sendJsonResponse(res, result.status || 403, {
              ok: false,
              error: result.error || 'Không thể ghi nhận vi phạm.',
              ...(result.code ? { code: result.code } : {})
            });
            return;
          }
          if (result.monitorChanged) notifyStaffMonitorUpdate({ immediate: true });
          sendJsonResponse(res, 200, {
            ok: true,
            ramOnly: true,
            examSessionId: result.examSessionId || '',
            violationCount: result.violationCount || 0,
            tabSwitchCount: result.tabSwitchCount || 0,
            maxViolations: result.maxViolations || 3,
            exceededThreshold: Boolean(result.exceededThreshold)
          });
          return;
        }
        // Device lock enforcement on UPSERT_ATTEMPT ONLY for active Mock Test 300k sessions
        if (body.type === 'UPSERT_ATTEMPT' && viewer && viewer.role !== 'teacher' && !viewer.isSuperAdmin) {
          const activeMock = getActiveLiveMonitoredSession(store, viewer.username, Date.now());
          const targetTestId = String(body.payload?.attempt?.testId || '').trim();
          if (
            activeMock &&
            (!targetTestId || activeMock.testId === targetTestId) &&
            !activeMock.awaitingDeviceRebind &&
            activeMock.boundSid &&
            viewerPayload?.sid &&
            activeMock.boundSid !== viewerPayload.sid
          ) {
            sendJsonResponse(res, 403, {
              ok: false,
              code: 'EXAM_IN_PROGRESS_ON_OTHER_DEVICE',
              error: EXAM_DEVICE_LOCK_ERROR
            });
            return;
          }
        }
        const hadActiveMockBeforeSubmit =
          body.type === 'UPSERT_ATTEMPT' && viewer && viewer.role !== 'teacher'
            ? Boolean(getActiveLiveMonitoredSession(store, viewer.username, Date.now()))
            : false;
        const authCheck = authorizeSyncAction(store, body.type, body.payload, viewer);
        if (!authCheck.allowed) {
          res.statusCode = authCheck.status || 403;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              error: authCheck.error || 'Không có quyền thực hiện.',
              ...(authCheck.code ? { code: authCheck.code } : {})
            })
          );
          return;
        }
        const broadcastMeta = classifyActionBroadcast(body.type, body.payload, viewer, store);
        const changed = applySyncAction(store, body.type, body.payload, viewer);
        let activeViewer = viewer;
        if (changed) {
          if (body.type === 'UPSERT_ATTEMPT') {
            activeTelemetry.recordSubmission();
            if (hadActiveMockBeforeSubmit) {
              notifyStaffMonitorUpdate({ immediate: true });
            }
          }
          if (isR2Configured() && store._pendingR2Media?.size > 0) {
            await flushPendingR2Media(store);
          }
          if (body.type === 'RESET_USER_PASSWORD' && viewer) {
            const targetKey = findUserKeyInStore(store, body.payload?.username);
            if (targetKey) clearLoginLimitsForUsername(targetKey);
            if (targetKey && targetKey === viewer.username && store.users[targetKey]) {
              activeViewer = store.users[targetKey];
              refreshActiveSessionCookie(req, res, viewerPayload, activeViewer);
            }
          }
          if (IMMEDIATE_PERSIST_ACTIONS.has(body.type) && onFlush) {
            onFlush(store);
          } else {
            onChanged?.(store);
          }
          const delayMs = body.type === 'UPDATE_LIVE_SCORE' ? 400 : broadcastMeta.gameChanged ? 150 : 100;
          scheduleBroadcast(delayMs, broadcastMeta);
        }
        const wantsRoomDelta = String(req.headers?.['x-sync-room-delta'] || '').trim() === '1';
        const deltaPin = SINGLE_ROOM_DELTA_ACTIONS.has(body.type) ? String(body.payload?.pin || '').trim() : '';
        const effectiveResponseScope =
          !changed && body.type === 'SEED_DEFAULTS' ? 'live' : broadcastMeta.responseScope || 'live';
        const actionSnapshot =
          wantsRoomDelta && deltaPin && store.rooms?.[deltaPin]
            ? buildSingleRoomSnapshotForViewer(store, activeViewer, deltaPin)
            : getSnapshotForViewer(store, activeViewer, {
                scope: effectiveResponseScope
              });
        // If a student just submitted an exam with allowViewAnswers=true, attach ONLY that single unlocked test
        // so ResultView can display answer keys immediately without downloading 600+ other tests!
        if (changed && body.type === 'UPSERT_ATTEMPT' && activeViewer && activeViewer.role !== 'teacher') {
          const submittedTestId = body.payload?.attempt?.testId;
          const submittedTest = submittedTestId ? (store.tests || []).find(t => t?.id === submittedTestId) : null;
          if (submittedTest && submittedTest.allowViewAnswers) {
            const rawExamPass = String(submittedTest.examPassword || '').trim();
            const patched = {
              ...submittedTest,
              examPassword: '',
              hasExamPassword: Boolean(submittedTest.hasExamPassword || rawExamPass.length > 0),
              ...(submittedTest.speaking && typeof submittedTest.speaking === 'object'
                ? {
                    speaking: {
                      ...submittedTest.speaking,
                      roomPassword: '',
                      hasRoomPassword: Boolean(
                        submittedTest.speaking.hasRoomPassword || String(submittedTest.speaking.roomPassword || '').trim().length > 0
                      )
                    }
                  }
                : {})
            };
            actionSnapshot.patchedTests = [patched];
          }
        }
        // If a student just redeemed a credit on a paid test, attach that unlocked test immediately (if not still password-locked)
        if (changed && body.type === 'REDEEM_REAL_EXAM_CREDIT' && activeViewer && activeViewer.role !== 'teacher') {
          const redeemedTestId = String(body.payload?.testId || '').trim();
          const redeemedTest = redeemedTestId ? (store.tests || []).find(t => t?.id === redeemedTestId) : null;
          if (redeemedTest) {
            const viewerSubmittedIds = new Set(
              (store.attempts || [])
                .filter(a => a && (a.studentId === activeViewer.username || a.studentUsername === activeViewer.username))
                .map(a => a.testId)
                .filter(Boolean)
            );
            const patched = sanitizeTestForStudentOrGuestViewer(
              store,
              activeViewer,
              redeemedTest,
              viewerSubmittedIds,
              t => t,
              Date.now()
            );
            actionSnapshot.patchedTests = [patched];
          }
        }
        sendJsonResponse(
          res,
          200,
          {
            ok: true,
            changedScopes: broadcastMeta.scopes || ['live'],
            snapshot: actionSnapshot
          },
          req
        );
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Invalid request' }));
      }
      return;
    }

    next();
  });

  return { stop: stopSyncTimers };
}

export function lexiprepSyncPlugin({ persistFile = process.env.SYNC_STATE_FILE || '' } = {}) {
  const { store, schedulePersist, flushPersist, syncFromDiskIfNewer } = createPersistentSyncStore(persistFile);
  const sseClients = new Set();

  return {
    name: 'lexiprep-realtime-sync',
    configureServer(server) {
      const syncHandles = attachSyncMiddleware(server.middlewares, store, sseClients, schedulePersist, { syncFromDiskIfNewer, onFlush: flushPersist });
      server.httpServer?.once('close', () => {
        syncHandles?.stop?.();
        flushPersist();
      });
    },
    configurePreviewServer(server) {
      const syncHandles = attachSyncMiddleware(server.middlewares, store, sseClients, schedulePersist, { syncFromDiskIfNewer, onFlush: flushPersist });
      server.httpServer?.once('close', () => {
        syncHandles?.stop?.();
        flushPersist();
      });
    }
  };
}
