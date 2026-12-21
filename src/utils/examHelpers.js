import { ShieldAlert, CheckCircle, AlertTriangle } from 'lucide-react';
import {
  DEFAULT_VOCAB_TEXT,
  FALLBACK_DISTRACTORS,
  FALLBACK_LEXICAL_POOL,
  GAME_ROUND_TIME_LIMITS,
  GAME_SPEED_OFFSETS,
  VOCAB_LEXICAL_RELATIONS
} from '../constants/seedData.js';
import { isWebpBufferAnimated } from '../constants/profileCustomization.js';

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

/**
 * Convert raw objective score to official IELTS 0.0 - 9.0 band scale (in 0.5 steps).
 * Returns 0 when 0 answers are correct (did not attempt / blank submission).
 */
export function calculateAutoBand(raw, total, skill = 'reading') {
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

/** Round an IELTS score to the nearest 0.5 band (.25 -> .5, .75 -> next integer). */
export function roundIeltsBand(score) {
  const num = Number(score);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(9.0, Math.round((num + 1e-9) * 2) / 2);
}

/** Round IELTS Writing/Speaking individual criterion band (or Speaking overall) strictly to whole integer 1..9 (0 if empty). */
export function roundWholeBand(score) {
  const num = Number(score);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(9, Math.max(1, Math.round(num)));
}

/** Round IELTS Writing band strictly DOWN to nearest 0.5 step (e.g. 6.66 -> 6.5, 6.25 -> 6.0). */
export function roundDownIeltsHalfBand(score) {
  const num = Number(score);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(9.0, Math.floor((num + 1e-9) * 2) / 2);
}

/** Generate a collision-free attempt ID across concurrent multi-student submissions. */
export function createUniqueAttemptId(prefix = 'att', username = 'std') {
  const cleanPrefix = String(prefix || 'att').replace(/[^a-zA-Z0-9_-]/g, '') || 'att';
  const cleanUser = String(username || 'std').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'std';
  const rand =
    typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}-${cleanUser}-${Date.now()}-${rand}`;
}

/**
 * Compute official IELTS Writing band:
 * - Both tasks present (> 0): (Task 1 + Task 2 * 2) / 3, rounded DOWN to nearest 0.5 step.
 * - Single-task submission (only Task 1 or only Task 2 > 0): 100% of the submitted task band
 *   (never diluted with 0 from the omitted task).
 */
export function calculateWritingBand(task1Band, task2Band) {
  const t1 = Math.min(9.0, Math.max(0, Number(task1Band) || 0));
  const t2 = Math.min(9.0, Math.max(0, Number(task2Band) || 0));
  if (t1 === 0 && t2 === 0) return 0;
  if (t1 > 0 && t2 === 0) return roundDownIeltsHalfBand(t1);
  if (t2 > 0 && t1 === 0) return roundDownIeltsHalfBand(t2);
  return roundDownIeltsHalfBand((t1 + t2 * 2) / 3);
}

/** Compute official IELTS Overall band from active tested skill bands (rounded to 0.5). */
export function calculateOverallIeltsBand(skillBands = []) {
  const valid = skillBands
    .map(b => Number(b))
    .filter(b => Number.isFinite(b) && b >= 0);
  if (valid.length === 0) return 0;
  const avg = valid.reduce((sum, b) => sum + Math.min(9.0, b), 0) / valid.length;
  return roundIeltsBand(avg);
}

/**
 * Returns true for Daily Reading / single-skill Reading exercises (single passage ~13-14 questions
 * or any partial Reading test < 40 questions in Daily Zone).
 * These MUST NEVER be converted to an IELTS 0-9.0 Band — always show raw "X/Y câu".
 */
export function isDailyReadingRawOnlyAttempt(att) {
  if (!att || typeof att !== 'object') return false;
  if (att.testMode === 'single_skill' && att.focusSkill === 'reading') return true;
  if (att.examCategory === 'daily_zone' && att.focusSkill === 'reading') return true;
  return false;
}

/**
 * Returns true if a test object is a Daily Zone Reading exercise (never converted to Band).
 */
export function isDailyReadingRawOnlyTest(test) {
  if (!test || typeof test !== 'object') return false;
  if (test.testMode === 'single_skill' && test.focusSkill === 'reading') return true;
  if (test.examCategory === 'daily_zone' && test.focusSkill === 'reading') return true;
  return false;
}

/**
 * Extracts normalized raw accuracy stats for a Daily Reading attempt.
 */
export function getDailyReadingRawStats(att) {
  const raw = Math.max(0, Number(att?.scores?.reading?.raw) || 0);
  const total = Math.max(0, Number(att?.scores?.reading?.total) || 0);
  const clampedRaw = total > 0 ? Math.min(raw, total) : raw;
  const pct = total > 0 ? Math.round((clampedRaw / total) * 100) : 0;
  const shortLabel = total > 0 ? `${clampedRaw}/${total}` : '0/0';
  const label = total > 0 ? `${clampedRaw}/${total} câu` : '0/0 câu';
  const fullLabel = total > 0 ? `${clampedRaw}/${total} câu (${pct}%)` : '0/0 câu';
  return { raw: clampedRaw, total, pct, shortLabel, label, fullLabel };
}

/**
 * Computes separated student profile analytics:
 * 1) `mockTest`: strictly Thực Chiến / Mock Test (`testMode !== 'single_skill'`) — standard IELTS Band metrics
 *    (Số lần thi, Band cao nhất, Overall TB, L · R · W · S, Mục tiêu Band).
 * 2) `dailyZone`: strictly Luyện Tập Daily Zone (`testMode === 'single_skill'`) — per-skill metrics:
 *    - `reading`: raw score ONLY (`X/Y câu`, `%` average, best raw score) — NEVER converted to Band.
 *    - `listening`: full 40-question test — keeps standard Band.
 *    - `writing` & `speaking`: keeps standard Band (respecting teacher approval visibility).
 */
export function computeStudentProfileStats(studentAttempts = [], { isTeacherViewer = false } = {}) {
  const safeAttempts = Array.isArray(studentAttempts) ? studentAttempts.filter(Boolean) : [];
  const isApproved = (att) => {
    if (!att) return false;
    if (isTeacherViewer) return true;
    if (att.teacherGraded) return true;
    return att.testMode === 'single_skill' && (att.focusSkill === 'listening' || att.focusSkill === 'reading');
  };

  // --- 1. THỰC CHIẾN / MOCK TEST (strictly full-exam attempts) ---
  const mockAttempts = safeAttempts.filter(a => a.testMode !== 'single_skill');
  const approvedMockAttempts = mockAttempts.filter(isApproved);
  const gradedMockOverallBands = approvedMockAttempts
    .map(a => a.overallBand)
    .filter(b => typeof b === 'number' && Number.isFinite(b));
  const mockHighestBand = gradedMockOverallBands.length > 0 ? Math.max(...gradedMockOverallBands) : null;

  const mockLatestApproved = approvedMockAttempts[0] || null;
  const mockFirstApproved = approvedMockAttempts.length > 0 ? approvedMockAttempts[approvedMockAttempts.length - 1] : null;
  const mockBandGrowth =
    typeof mockLatestApproved?.overallBand === 'number' &&
    typeof mockFirstApproved?.overallBand === 'number' &&
    approvedMockAttempts.length > 1
      ? (mockLatestApproved.overallBand - mockFirstApproved.overallBand).toFixed(1)
      : null;

  const mockListeningAttempts = mockAttempts.filter(
    a => typeof a.scores?.listening?.band === 'number' && Number.isFinite(a.scores.listening.band)
  );
  const avgListening =
    mockListeningAttempts.length > 0
      ? (mockListeningAttempts.reduce((acc, a) => acc + a.scores.listening.band, 0) / mockListeningAttempts.length).toFixed(1)
      : null;

  const mockReadingAttempts = mockAttempts.filter(
    a => typeof a.scores?.reading?.band === 'number' && Number.isFinite(a.scores.reading.band)
  );
  const avgReading =
    mockReadingAttempts.length > 0
      ? (mockReadingAttempts.reduce((acc, a) => acc + a.scores.reading.band, 0) / mockReadingAttempts.length).toFixed(1)
      : null;

  const mockWritingAttempts = approvedMockAttempts.filter(
    a => typeof a.scores?.writing?.overallBand === 'number' && Number.isFinite(a.scores.writing.overallBand)
  );
  const avgWriting =
    mockWritingAttempts.length > 0
      ? (mockWritingAttempts.reduce((acc, a) => acc + a.scores.writing.overallBand, 0) / mockWritingAttempts.length).toFixed(1)
      : null;

  const mockSpeakingAttempts = approvedMockAttempts.filter(
    a => typeof a.scores?.speaking?.band === 'number' && Number.isFinite(a.scores.speaking.band)
  );
  const avgSpeaking =
    mockSpeakingAttempts.length > 0
      ? (mockSpeakingAttempts.reduce((acc, a) => acc + a.scores.speaking.band, 0) / mockSpeakingAttempts.length).toFixed(1)
      : null;

  const mockSkillAvgNums = [avgListening, avgReading, avgWriting, avgSpeaking]
    .filter(v => v !== null)
    .map(Number);

  const mockOverallAvg =
    gradedMockOverallBands.length > 0
      ? (gradedMockOverallBands.reduce((acc, b) => acc + b, 0) / gradedMockOverallBands.length).toFixed(1)
      : mockSkillAvgNums.length > 0
      ? (mockSkillAvgNums.reduce((acc, b) => acc + b, 0) / mockSkillAvgNums.length).toFixed(1)
      : null;

  // --- 2. LUYỆN TẬP DAILY ZONE (strictly single_skill attempts) ---
  const dailyAttempts = safeAttempts.filter(a => a.testMode === 'single_skill');

  // Daily Reading: RAW SCORE ONLY (X/Y câu, % accuracy) — NEVER Band
  const dailyReadingAttempts = dailyAttempts.filter(a => a.focusSkill === 'reading');
  let dailyReadingTotalRaw = 0;
  let dailyReadingTotalPossible = 0;
  let bestDailyReading = null;
  dailyReadingAttempts.forEach(a => {
    const st = getDailyReadingRawStats(a);
    dailyReadingTotalRaw += st.raw;
    dailyReadingTotalPossible += st.total;
    if (
      !bestDailyReading ||
      st.pct > bestDailyReading.pct ||
      (st.pct === bestDailyReading.pct && st.raw > bestDailyReading.raw)
    ) {
      bestDailyReading = { ...st, testTitle: a.testTitle || '' };
    }
  });
  const dailyReadingAvgPct =
    dailyReadingTotalPossible > 0
      ? Math.round((dailyReadingTotalRaw / dailyReadingTotalPossible) * 100)
      : null;

  // Daily Listening (full 40-question test -> keeps standard Band)
  const dailyListeningAttempts = dailyAttempts.filter(a => a.focusSkill === 'listening');
  const dailyListeningBands = dailyListeningAttempts
    .map(a => (typeof a.scores?.listening?.band === 'number' ? a.scores.listening.band : a.overallBand))
    .filter(b => typeof b === 'number' && Number.isFinite(b));
  const dailyListeningAvgBand =
    dailyListeningBands.length > 0
      ? (dailyListeningBands.reduce((s, b) => s + b, 0) / dailyListeningBands.length).toFixed(1)
      : null;
  const dailyListeningBestBand = dailyListeningBands.length > 0 ? Math.max(...dailyListeningBands) : null;

  // Daily Writing (keeps standard Band for approved attempts)
  const dailyWritingAttempts = dailyAttempts.filter(a => a.focusSkill === 'writing');
  const dailyWritingApproved = dailyWritingAttempts.filter(isApproved);
  const dailyWritingBands = dailyWritingApproved
    .map(a => (typeof a.scores?.writing?.overallBand === 'number' ? a.scores.writing.overallBand : a.overallBand))
    .filter(b => typeof b === 'number' && Number.isFinite(b));
  const dailyWritingAvgBand =
    dailyWritingBands.length > 0
      ? (dailyWritingBands.reduce((s, b) => s + b, 0) / dailyWritingBands.length).toFixed(1)
      : null;
  const dailyWritingBestBand = dailyWritingBands.length > 0 ? Math.max(...dailyWritingBands) : null;

  // Daily Speaking (keeps standard Band for approved attempts)
  const dailySpeakingAttempts = dailyAttempts.filter(a => a.focusSkill === 'speaking');
  const dailySpeakingApproved = dailySpeakingAttempts.filter(isApproved);
  const dailySpeakingBands = dailySpeakingApproved
    .map(a => (typeof a.scores?.speaking?.band === 'number' ? a.scores.speaking.band : a.overallBand))
    .filter(b => typeof b === 'number' && Number.isFinite(b));
  const dailySpeakingAvgBand =
    dailySpeakingBands.length > 0
      ? (dailySpeakingBands.reduce((s, b) => s + b, 0) / dailySpeakingBands.length).toFixed(1)
      : null;
  const dailySpeakingBestBand = dailySpeakingBands.length > 0 ? Math.max(...dailySpeakingBands) : null;

  return {
    allAttemptsCount: safeAttempts.length,
    mockTest: {
      totalAttempts: mockAttempts.length,
      approvedCount: approvedMockAttempts.length,
      highestBand: mockHighestBand,
      overallAvg: mockOverallAvg,
      bandGrowth: mockBandGrowth,
      avgListening,
      avgReading,
      avgWriting,
      avgSpeaking,
      listeningCount: mockListeningAttempts.length,
      readingCount: mockReadingAttempts.length,
      writingCount: mockWritingAttempts.length,
      speakingCount: mockSpeakingAttempts.length
    },
    dailyZone: {
      totalAttempts: dailyAttempts.length,
      reading: {
        count: dailyReadingAttempts.length,
        totalRaw: dailyReadingTotalRaw,
        totalPossible: dailyReadingTotalPossible,
        avgPct: dailyReadingAvgPct,
        bestRaw: bestDailyReading ? bestDailyReading.raw : null,
        bestTotal: bestDailyReading ? bestDailyReading.total : null,
        bestPct: bestDailyReading ? bestDailyReading.pct : null,
        bestLabel: bestDailyReading ? bestDailyReading.label : null,
        bestShortLabel: bestDailyReading ? bestDailyReading.shortLabel : null
      },
      listening: {
        count: dailyListeningAttempts.length,
        gradedCount: dailyListeningBands.length,
        avgBand: dailyListeningAvgBand,
        bestBand: dailyListeningBestBand
      },
      writing: {
        count: dailyWritingAttempts.length,
        gradedCount: dailyWritingBands.length,
        avgBand: dailyWritingAvgBand,
        bestBand: dailyWritingBestBand
      },
      speaking: {
        count: dailySpeakingAttempts.length,
        gradedCount: dailySpeakingBands.length,
        avgBand: dailySpeakingAvgBand,
        bestBand: dailySpeakingBestBand
      }
    }
  };
}

export function countExtensionCheatSignals(antiCheatLogs = []) {
  if (!Array.isArray(antiCheatLogs)) return 0;
  return antiCheatLogs.filter(l => l?.category === 'extension' || l?.severity === 'high').length;
}

export function getRiskAssessment(tabSwitchCount = 0, antiCheatLogs = []) {
  const extCount = countExtensionCheatSignals(antiCheatLogs);
  if (extCount > 0 || tabSwitchCount >= 3) {
    return {
      label: extCount > 0 ? 'Phát hiện lách luật / Extension' : 'Gian lận cao',
      color: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30',
      icon: ShieldAlert
    };
  }
  if (tabSwitchCount === 0 && (!Array.isArray(antiCheatLogs) || antiCheatLogs.length === 0)) {
    return { label: 'An toàn', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30', icon: CheckCircle };
  }
  return { label: 'Nghi vấn nhẹ', color: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30', icon: AlertTriangle };
}

export function getWordCount(text) {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function getSpeedAdjustedTimeLimit(roundNum, speedMode = 'normal') {
  const base = GAME_ROUND_TIME_LIMITS[roundNum] || 20;
  const offset = GAME_SPEED_OFFSETS[speedMode] ?? 0;
  return Math.max(8, base + offset);
}

/**
 * Builds the weekly Space Shooter leaderboard combining BOTH students and teachers
 * (from solo self-practice runs and live room matches), excluding Knight RPG entries.
 */
export function buildSpaceShooterLeaderboardRows({
  gamePracticeLeaderboard = [],
  roomsDb = {},
  usersDb = {},
  weekStartMs = 0,
  currentUser = null,
  limit = 10
} = {}) {
  const byUser = new Map();
  const practiceList = Array.isArray(gamePracticeLeaderboard) ? gamePracticeLeaderboard : [];
  const hasServerRankedRows = practiceList.some(
    row =>
      row &&
      !(row.gameType === 'knight_rpg' || String(row.mode || '').toLowerCase().startsWith('knight')) &&
      Number(row.rank) > 0
  );

  const upsertSpaceRow = (unameRaw, candidate) => {
    const cleanUname = String(unameRaw || '').trim();
    if (!cleanUname) return;
    const key = cleanUname.toLowerCase();
    const userObj =
      usersDb?.[cleanUname] ||
      Object.values(usersDb || {}).find(
        u => u && String(u.username || '').toLowerCase() === key
      ) ||
      (currentUser?.username && String(currentUser.username).toLowerCase() === key ? currentUser : null) ||
      (candidate.publicProfile && typeof candidate.publicProfile === 'object' ? candidate.publicProfile : null);
    const nextScore = Math.max(0, Math.floor(Number(candidate.score) || 0));
    if (nextScore <= 0) return;
    const isTeacherUser = Boolean(
      userObj?.role === 'teacher' || candidate.role === 'teacher' || candidate.publicProfile?.role === 'teacher'
    );
    const candidateRank = Number(candidate.rank) > 0 ? Math.floor(Number(candidate.rank)) : null;
    const existing = byUser.get(key);
    if (!existing || nextScore > existing.score) {
      byUser.set(key, {
        username: userObj?.username || cleanUname,
        name: userObj?.name || candidate.name || cleanUname,
        role: isTeacherUser ? 'teacher' : 'student',
        isTeacher: isTeacherUser,
        userObj: userObj || {
          username: cleanUname,
          name: candidate.name || cleanUname,
          ...(isTeacherUser ? { role: 'teacher' } : {})
        },
        score: nextScore,
        accuracyPct: candidate.accuracyPct ?? existing?.accuracyPct ?? 100,
        topicLabel: candidate.topicLabel || existing?.topicLabel || 'Đấu Trường Phi Thuyền',
        ...(candidateRank ? { rank: candidateRank } : existing?.rank ? { rank: existing.rank } : {})
      });
    } else if (candidateRank && !existing.rank) {
      existing.rank = candidateRank;
    }
  };

  practiceList.forEach(row => {
    if (!row?.username) return;
    if (weekStartMs > 0 && Number(row.updatedAtMs) > 0 && Number(row.updatedAtMs) < weekStartMs) return;
    const isKnight =
      row.gameType === 'knight_rpg' ||
      String(row.mode || '').toLowerCase().startsWith('knight');
    if (isKnight) return;
    const best = Math.max(Number(row.score) || 0, Number(row.lastScore) || 0);
    upsertSpaceRow(row.username, {
      name: row.name,
      role: row.role,
      score: best,
      accuracyPct: row.accuracyPct ?? 100,
      topicLabel: row.topicLabel || 'Tự Luyện Phi Thuyền',
      rank: row.rank,
      publicProfile: row.publicProfile
    });
  });

  if (!hasServerRankedRows) {
    Object.values(roomsDb || {}).forEach(rObj => {
      if (!rObj || rObj.gameType === 'knight_rpg') return;
      const roomTs = Number(rObj.finishedAtMs || rObj.updatedAtMs || rObj.lastUpdatedAt) || 0;
      const roomLabel = rObj.name || `Phòng #${rObj.pin || ''}`;
      Object.entries(rObj.players || {}).forEach(([pKey, pVal]) => {
        if (!pVal) return;
        const pTs = Number(pVal.updatedAtMs || pVal.finishedAtMs || roomTs) || 0;
        if (weekStartMs > 0 && pTs > 0 && pTs < weekStartMs) return;
        upsertSpaceRow(pVal.username || pKey, {
          name: pVal.name || pKey,
          role: pVal.role,
          score: Number(pVal.score) || 0,
          accuracyPct: pVal.accuracyPct ?? 100,
          topicLabel: roomLabel
        });
      });
    });
  }

  const sorted = Array.from(byUser.values()).sort((a, b) => {
    if (a.rank && b.rank) return a.rank - b.rank;
    return b.score - a.score || (b.accuracyPct || 0) - (a.accuracyPct || 0);
  });

  const normalizedLimit = limit === 0 || limit === null || limit === Infinity ? 0 : Math.max(1, Number(limit) || 10);
  return normalizedLimit > 0 ? sorted.slice(0, normalizedLimit) : sorted;
}

// Canonical Reading (11 IELTS formats) & Listening (6 IELTS formats) question catalog
export const READING_QUESTION_TYPES = [
  { id: 'mcq', label: '1. Multiple Choice (Trắc nghiệm ABCD)', shortLabel: 'Multiple Choice', answerKind: 'choice', defaultOptions: ['A. Đáp án A', 'B. Đáp án B', 'C. Đáp án C', 'D. Đáp án D'] },
  { id: 'tfng', label: '2. True / False / Not Given (hoặc Y/N/NG)', shortLabel: 'T / F / NG', answerKind: 'choice', defaultOptions: ['TRUE', 'FALSE', 'NOT GIVEN'] },
  { id: 'matching_headings', label: '3. Matching Headings (Nối tiêu đề i, ii, iii...)', shortLabel: 'Matching Headings', answerKind: 'choice', defaultOptions: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'] },
  { id: 'matching_information', label: '4. Matching Information (Nối đoạn A, B, C...)', shortLabel: 'Matching Info', answerKind: 'choice', defaultOptions: ['A', 'B', 'C', 'D', 'E', 'F'] },
  { id: 'matching_features', label: '5. Matching Features (Nối đặc điểm / tên A-E)', shortLabel: 'Matching Features', answerKind: 'choice', defaultOptions: ['A', 'B', 'C', 'D', 'E'] },
  { id: 'summary_box', label: '6. Summary Completion (Summary Box - Chọn từ)', shortLabel: 'Summary Box', answerKind: 'hybrid', defaultOptions: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], wordLimit: 'CHỌN ĐÁP ÁN TRONG HỘP (A–H)' },
  { id: 'summary_nobox', label: '7. Summary Completion – No Box (Điền từ tóm tắt)', shortLabel: 'Summary (No Box)', answerKind: 'text', defaultOptions: [], wordLimit: 'ONE WORD ONLY' },
  { id: 'correct_ending', label: '8. Matching Sentence Endings (Correct Ending)', shortLabel: 'Correct Ending', answerKind: 'choice', defaultOptions: ['A. Ending A', 'B. Ending B', 'C. Ending C', 'D. Ending D', 'E. Ending E'] },
  { id: 'fill', label: '9. Fill in the Blank (Điền từ vào chỗ trống)', shortLabel: 'Fill in the Blank', answerKind: 'text', defaultOptions: [], wordLimit: 'ONE WORD AND/OR A NUMBER' },
  { id: 'diagram_label', label: '10. Diagram Label Completion (Điền nhãn sơ đồ)', shortLabel: 'Diagram Label', answerKind: 'hybrid', defaultOptions: [], wordLimit: 'NO MORE THAN TWO WORDS' },
  { id: 'short_answer', label: '11. Short Answer Questions (Trả lời câu hỏi ngắn)', shortLabel: 'Short Answer', answerKind: 'text', defaultOptions: [], wordLimit: 'NO MORE THAN THREE WORDS AND/OR A NUMBER' },
  { id: 'flowchart_completion', label: '12. Flow-chart Completion (Lưu đồ điền từ / Hộp A–H)', shortLabel: 'Flow-chart', answerKind: 'hybrid', defaultOptions: [], wordLimit: 'NO MORE THAN TWO WORDS' }
];

export const LISTENING_QUESTION_TYPES = [
  { id: 'form_completion', label: '1. Form / Note Completion (Hoàn thành biểu mẫu)', shortLabel: 'Form Completion', answerKind: 'text', defaultOptions: [], wordLimit: 'ONE WORD AND/OR A NUMBER' },
  { id: 'flowchart_completion', label: '2. Flow-chart Completion (Lưu đồ điền từ / Hộp A–H)', shortLabel: 'Flow-chart', answerKind: 'hybrid', defaultOptions: [], wordLimit: 'CHỌN TỪ HỘP A–H HOẶC ĐIỀN TỪ' },
  { id: 'mcq', label: '3. Multiple Choice (Trắc nghiệm)', shortLabel: 'Multiple Choice', answerKind: 'choice', defaultOptions: ['A. Đáp án A', 'B. Đáp án B', 'C. Đáp án C'] },
  { id: 'matching', label: '4. Matching (Nối thông tin A–H)', shortLabel: 'Matching', answerKind: 'choice', defaultOptions: ['A', 'B', 'C', 'D', 'E', 'F'] },
  { id: 'map_diagram', label: '5. Map / Plan / Diagram Labelling (Dán nhãn bản đồ A–I)', shortLabel: 'Map / Diagram', answerKind: 'hybrid', defaultOptions: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], wordLimit: 'CHỌN CHỮ CÁI TRÊN BẢN ĐỒ' },
  { id: 'short_answer', label: '6. Short Answer Questions (Trả lời câu hỏi ngắn)', shortLabel: 'Short Answer', answerKind: 'text', defaultOptions: [], wordLimit: 'NO MORE THAN TWO WORDS AND/OR A NUMBER' },
  { id: 'summary_box', label: '7. Summary / Word-Box Completion (Chọn từ trong hộp A–H)', shortLabel: 'Word Box', answerKind: 'hybrid', defaultOptions: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], wordLimit: 'CHỌN ĐÁP ÁN TRONG HỘP (A–H)' }
];

const ALL_QUESTION_TYPE_MAP = new Map(
  [...READING_QUESTION_TYPES, ...LISTENING_QUESTION_TYPES].map(item => [item.id, item])
);

export function getQuestionTypesForSkill(skill = 'reading') {
  return skill === 'listening' ? LISTENING_QUESTION_TYPES : READING_QUESTION_TYPES;
}

export function getQuestionTypeMeta(type = 'mcq', skill = 'reading') {
  const list = getQuestionTypesForSkill(skill);
  return list.find(t => t.id === type) || ALL_QUESTION_TYPE_MAP.get(type) || READING_QUESTION_TYPES[0];
}

export function buildDefaultQuestionFields(type = 'mcq', skill = 'reading', prevOptions = null) {
  const meta = getQuestionTypeMeta(type, skill);
  if (meta.answerKind === 'text') {
    return {
      type: meta.id,
      options: [],
      correctAnswer: '',
      correctAnswers: [],
      requiredSelections: 1,
      wordLimit: meta.wordLimit || ''
    };
  }
  const hasCustomOpts =
    Array.isArray(prevOptions) &&
    prevOptions.length >= 2 &&
    (meta.id === 'mcq' || meta.id === 'flowchart_completion' || meta.id === 'summary_box' || meta.id === 'matching');
  const nextOptions = hasCustomOpts ? [...prevOptions] : [...(meta.defaultOptions || [])];
  return {
    type: meta.id,
    options: nextOptions,
    correctAnswer: nextOptions[0] || '',
    correctAnswers: meta.id === 'mcq' && nextOptions[0] ? [nextOptions[0]] : [],
    requiredSelections: 1,
    wordLimit: meta.wordLimit || ''
  };
}

const ROMAN_CODE_PATTERN = '(?:xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)';

export function extractLeadingOptionCode(val = '', { allowSpaceSeparated = false } = {}) {
  const str = String(val || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/^\(\s*([A-Za-z]+)\s*\)(?=\s|$|[.):\-–])/, '$1');
  if (!str) return '';
  const punctuated = str.match(new RegExp(`^(${ROMAN_CODE_PATTERN}|[A-Za-z])(?:\\s*[.):\\-–](?:\\s+|$)|\\s*$)`, 'i'));
  if (punctuated) return punctuated[1].toLowerCase();
  if (allowSpaceSeparated) {
    // IELTS word-box style: "A drawings", "D original plans", "ii The history..."
    const spaced = str.match(new RegExp(`^(${ROMAN_CODE_PATTERN}|[A-Z])\\s+\\S`));
    if (spaced) return spaced[1].toLowerCase();
  }
  return '';
}

export function stripLeadingOptionCode(val = '', { allowSpaceSeparated = false } = {}) {
  const str = String(val || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/^\(\s*([A-Za-z]+)\s*\)(?=\s|$|[.):\-–])/, '$1');
  if (!str) return '';
  if (new RegExp(`^(?:${ROMAN_CODE_PATTERN}|[A-Za-z])\\s*[.):\\-–]?$`, 'i').test(str)) return '';
  const punctuated = str.match(new RegExp(`^(?:${ROMAN_CODE_PATTERN}|[A-Za-z])\\s*[.):\\-–]\\s*(.+)$`, 'i'));
  if (punctuated) return punctuated[1].trim();
  if (allowSpaceSeparated) {
    const spaced = str.match(new RegExp(`^(?:${ROMAN_CODE_PATTERN}|[A-Z])\\s+(.+)$`));
    if (spaced) return spaced[1].trim();
  }
  return str;
}

export function optionsUseSpaceSeparatedCodes(options = []) {
  if (!Array.isArray(options) || options.length < 2) return false;
  const codes = new Set();
  let matchedCount = 0;
  for (const opt of options) {
    const code = extractLeadingOptionCode(opt, { allowSpaceSeparated: true });
    if (code) {
      matchedCount += 1;
      codes.add(code);
    }
  }
  return matchedCount >= 2 && codes.size === matchedCount && matchedCount >= Math.ceil(options.length * 0.75);
}

/**
 * Resolve a raw answer value (e.g. "H", "H.", "(H)", "future", "H future", "T", "NG", "Y")
 * to the exact canonical option string inside `options` (e.g. "H future" or "NOT GIVEN") when unambiguous.
 */
export function matchChoiceOption(rawValue, options = []) {
  let raw = String(rawValue ?? '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/^\(\s*([A-Za-z]+)\s*\)$/, '$1');
  if (!raw || !Array.isArray(options) || options.length === 0) return '';
  // Unwrap IELTS label wrappers like "Paragraph B", "Section C", "Heading iv", "Option A"
  const labeledPrefixMatch = raw.match(
    /^(?:paragraph|section|heading|option|letter|person|researcher|writer|statement)\s+((?:xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)|[A-Z])\s*[.):\-–]?$/i
  );
  if (labeledPrefixMatch) {
    raw = labeledPrefixMatch[1];
  }
  const normalizedRaw = raw.replace(/\s+/g, ' ').toLowerCase();
  const cleanOptions = options.map(opt => String(opt || '').replace(/\u00a0/g, ' ').trim()).filter(Boolean);

  const exact = cleanOptions.find(opt => opt.replace(/\s+/g, ' ').toLowerCase() === normalizedRaw);
  if (exact) return exact;

  // Handle TFNG / YNNG shorthand & cross-verdict canonicalization (T/F/NG, Y/N/NG)
  const upperOpts = cleanOptions.map(o => o.toUpperCase());
  const isTfngSet = upperOpts.includes('NOT GIVEN') && (upperOpts.includes('TRUE') || upperOpts.includes('YES'));
  if (isTfngSet) {
    const cleanVerdict = normalizedRaw.replace(/[.!?]+$/g, '').replace(/\s+/g, ' ').trim();
    const isYesNo = upperOpts.includes('YES') && !upperOpts.includes('TRUE');
    let mapped = '';
    if (['t', 'true', 'y', 'yes'].includes(cleanVerdict)) {
      mapped = isYesNo ? 'YES' : 'TRUE';
    } else if (['f', 'false', 'n', 'no'].includes(cleanVerdict)) {
      mapped = isYesNo ? 'NO' : 'FALSE';
    } else if (['ng', 'n/g', 'n.g', 'n.g.', 'not given', 'notgiven', 'not-given'].includes(cleanVerdict)) {
      mapped = 'NOT GIVEN';
    }
    if (mapped) {
      const hit = cleanOptions.find(o => o.toUpperCase() === mapped);
      if (hit) return hit;
    }
  }

  const allowSpaced = optionsUseSpaceSeparatedCodes(cleanOptions);
  const rawCode = extractLeadingOptionCode(raw, { allowSpaceSeparated: allowSpaced });
  const rawBody = stripLeadingOptionCode(raw, { allowSpaceSeparated: allowSpaced })
    .replace(/\s+/g, ' ')
    .toLowerCase();
  const normalizeForLooseText = (text = '') =>
    String(text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  if (rawCode && !rawBody) {
    const byCode = cleanOptions.find(opt => extractLeadingOptionCode(opt, { allowSpaceSeparated: allowSpaced }) === rawCode);
    if (byCode) return byCode;
  }

  if (rawCode) {
    const looseRawBody = normalizeForLooseText(rawBody);
    const byCodeAndBody = cleanOptions.find(opt => {
      const optCode = extractLeadingOptionCode(opt, { allowSpaceSeparated: allowSpaced });
      const optBody = stripLeadingOptionCode(opt, { allowSpaceSeparated: allowSpaced }).replace(/\s+/g, ' ').toLowerCase();
      if (optCode !== rawCode) return false;
      if (!rawBody || !optBody || optBody === rawBody) return true;
      const looseOptBody = normalizeForLooseText(optBody);
      if (looseOptBody && looseRawBody && (looseOptBody === looseRawBody || looseOptBody.includes(looseRawBody) || looseRawBody.includes(looseOptBody))) {
        return true;
      }
      return false;
    });
    if (byCodeAndBody) return byCodeAndBody;
  }

  // Match by option body text when answer key gives the word itself (e.g. "future" -> "H future")
  const looseRaw = normalizeForLooseText(normalizedRaw);
  const bodyMatches = cleanOptions.filter(opt => {
    const optBody = stripLeadingOptionCode(opt, { allowSpaceSeparated: allowSpaced }).replace(/\s+/g, ' ').toLowerCase();
    if (!optBody) return false;
    if (optBody === normalizedRaw) return true;
    const looseOptBody = normalizeForLooseText(optBody);
    return Boolean(looseOptBody && looseRaw && looseOptBody === looseRaw);
  });
  if (bodyMatches.length === 1) return bodyMatches[0];

  // Fallback for single-letter/roman code (e.g. "H", "H.", "(H)" -> "H Mesopotamia") even when <75% of options have codes
  if (rawCode && !rawBody) {
    const letterPrefixMatches = cleanOptions.filter(opt => {
      const optCode = extractLeadingOptionCode(opt, { allowSpaceSeparated: true });
      return optCode === rawCode;
    });
    if (letterPrefixMatches.length === 1) return letterPrefixMatches[0];
  }

  return '';
}

function getComparableChoiceKey(value, options = []) {
  const matched = matchChoiceOption(value, options);
  const target = matched || value;
  const allowSpaced = optionsUseSpaceSeparatedCodes(options);
  const normalized = String(target || '').trim().replace(/\s+/g, ' ').toLowerCase();
  return extractLeadingOptionCode(target, { allowSpaceSeparated: allowSpaced }) || normalized;
}

function uniqueChoiceAnswers(values = [], options = []) {
  const seen = new Set();
  return values.filter(value => {
    const key = getComparableChoiceKey(value, options);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function getQuestionCorrectAnswers(question) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const explicitAnswers = Array.isArray(question?.correctAnswers)
    ? question.correctAnswers.map(answer => String(answer ?? '').trim()).filter(Boolean)
    : [];
  if (explicitAnswers.length > 0) return uniqueChoiceAnswers(explicitAnswers, options);

  const singleAnswer = String(question?.correctAnswer ?? '').trim();
  if (!singleAnswer) return [];
  if (question?.type !== 'mcq' || !/[,;|/&]|\band\b/i.test(singleAnswer)) return [singleAnswer];

  const parts = singleAnswer.split(/\s*(?:,|;|\||\/|&|\band\b)\s*/i).filter(Boolean);
  const allPartsMatchOptions = parts.length > 1 && parts.every(part =>
    options.some(option => getComparableChoiceKey(option, options) === getComparableChoiceKey(part, options))
  );
  return allPartsMatchOptions ? uniqueChoiceAnswers(parts, options) : [singleAnswer];
}

export function getObjectiveAnswerMaxScore(question) {
  const expectedAnswers = getQuestionCorrectAnswers(question);
  if (question?.type !== 'mcq' || expectedAnswers.length <= 1) return 1;
  const startNum = Number(question?.questionNumber);
  const endNum = Number(question?.questionEndNumber);
  const hasExplicitRange = Number.isFinite(startNum) && Number.isFinite(endNum) && endNum > startNum;
  const reqSel = Number(question?.requiredSelections);
  // If explicitly marked single-select (requiredSelections === 1) with no multi-question range and no explicit multi correctAnswers array,
  // treat slash/pipe answers as acceptable alternatives worth 1 point, not 2 separate questions.
  const hasExplicitMultiArray = Array.isArray(question?.correctAnswers) && question.correctAnswers.length > 1;
  if (reqSel === 1 && !hasExplicitRange && !hasExplicitMultiArray) {
    return 1;
  }
  return expectedAnswers.length;
}

function normalizeTfngAlias(val = '') {
  const clean = String(val ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (clean === 't' || clean === 'true') return 'true';
  if (clean === 'f' || clean === 'false') return 'false';
  if (clean === 'ng' || clean === 'not given' || clean === 'notgiven' || clean === 'n/g') return 'not given';
  if (clean === 'y' || clean === 'yes') return 'yes';
  if (clean === 'n' || clean === 'no') return 'no';
  return clean;
}

function isTfngLikeQuestion(question, options = []) {
  if (question?.type === 'tfng') return true;
  if (!Array.isArray(options) || options.length < 2) return false;
  const upperOpts = options.map(o => String(o || '').trim().toUpperCase());
  return upperOpts.includes('NOT GIVEN') && (upperOpts.includes('TRUE') || upperOpts.includes('YES'));
}

const UK_TO_US_SPELLING_MAP = {
  colour: 'color', colours: 'colors', coloured: 'colored', colourful: 'colorful',
  centre: 'center', centres: 'centers', centred: 'centered',
  theatre: 'theater', theatres: 'theaters',
  programme: 'program', programmes: 'programs',
  neighbour: 'neighbor', neighbours: 'neighbors', neighbourhood: 'neighborhood', neighbourhoods: 'neighborhoods',
  metre: 'meter', metres: 'meters', kilometre: 'kilometer', kilometres: 'kilometers',
  centimetre: 'centimeter', centimetres: 'centimeters', millimetre: 'millimeter', millimetres: 'millimeters',
  litre: 'liter', litres: 'liters',
  favour: 'favor', favours: 'favors', favourite: 'favorite', favourites: 'favorites', favourable: 'favorable',
  behaviour: 'behavior', behaviours: 'behaviors', behavioural: 'behavioral',
  labour: 'labor', honour: 'honor', honours: 'honors', honoured: 'honored',
  harbour: 'harbor', harbours: 'harbors', flavour: 'flavor', flavours: 'flavors',
  humour: 'humor', rumour: 'rumor', rumours: 'rumors', armour: 'armor',
  defence: 'defense', licence: 'license', licences: 'licenses', offence: 'offense', offences: 'offenses',
  practise: 'practice', practised: 'practiced', practising: 'practicing',
  grey: 'gray', tyre: 'tire', tyres: 'tires', cheque: 'check', cheques: 'checks',
  jewellery: 'jewelry', catalogue: 'catalog', catalogues: 'catalogs',
  dialogue: 'dialog', dialogues: 'dialogs', analogue: 'analog',
  aeroplane: 'airplane', aeroplanes: 'airplanes', aluminium: 'aluminum', pyjamas: 'pajamas',
  travelled: 'traveled', travelling: 'traveling', traveller: 'traveler', travellers: 'travelers',
  cancelled: 'canceled', cancelling: 'canceling',
  labelled: 'labeled', labelling: 'labeling',
  modelled: 'modeled', modelling: 'modeling',
  counselled: 'counseled', counselling: 'counseling', counsellor: 'counselor', counsellors: 'counselors',
  enrolment: 'enrollment', enrolments: 'enrollments', enrol: 'enroll',
  fulfil: 'fulfill', fulfilled: 'fulfilled', fulfilling: 'fulfilling', fulfilment: 'fulfillment',
  skilful: 'skillful', wilful: 'willful', marvellous: 'marvelous', woollen: 'woolen',
  sceptical: 'skeptical', manoeuvre: 'maneuver', manoeuvres: 'maneuvers',
  artefact: 'artifact', artefacts: 'artifacts', ageing: 'aging',
  judgement: 'judgment', judgements: 'judgments', acknowledgement: 'acknowledgment',
  plough: 'plow', mould: 'mold', cosy: 'cozy', yoghurt: 'yogurt', doughnut: 'donut',
  storey: 'story', storeys: 'stories', fibre: 'fiber', fibres: 'fibers',
  paediatric: 'pediatric', anaemia: 'anemia', foetus: 'fetus', diarrhoea: 'diarrhea'
};

const IELTS_MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

const CARDINAL_SMALL = {
  zero: 0, oh: 0, nought: 0,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19
};

const CARDINAL_TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90
};

const ORDINAL_WORDS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9,
  tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15,
  sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20,
  'twenty-first': 21, 'twenty first': 21, 'twenty-second': 22, 'twenty second': 22,
  'twenty-third': 23, 'twenty third': 23, 'twenty-fourth': 24, 'twenty fourth': 24,
  'twenty-fifth': 25, 'twenty fifth': 25, 'twenty-sixth': 26, 'twenty sixth': 26,
  'twenty-seventh': 27, 'twenty seventh': 27, 'twenty-eighth': 28, 'twenty eighth': 28,
  'twenty-ninth': 29, 'twenty ninth': 29, thirtieth: 30,
  'thirty-first': 31, 'thirty first': 31
};

function normalizeClozeSurface(raw = '') {
  return String(raw ?? '')
    .replace(/[\u00a0\u200b-\u200d\ufeff]/g, ' ')
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, '-')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function stripOuterClozePunctuation(str = '') {
  return String(str || '')
    .trim()
    .replace(/^[,.;:!?'"()[\]]+|[,.;:!?'"]+$/g, '')
    .trim();
}

function canonicalizeUkUsWord(word = '') {
  if (!word) return '';
  if (UK_TO_US_SPELLING_MAP[word]) return UK_TO_US_SPELLING_MAP[word];
  if (word.length >= 6) {
    if (word.endsWith('isations')) return `${word.slice(0, -8)}izations`;
    if (word.endsWith('isation')) return `${word.slice(0, -7)}ization`;
    if (word.endsWith('ising')) return `${word.slice(0, -5)}izing`;
    if (word.endsWith('ised')) return `${word.slice(0, -4)}ized`;
    if (word.endsWith('iser')) return `${word.slice(0, -4)}izer`;
    if (word.endsWith('isers')) return `${word.slice(0, -5)}izers`;
    if (word.endsWith('yses')) return `${word.slice(0, -4)}yzes`;
    if (word.endsWith('ysed')) return `${word.slice(0, -4)}yzed`;
    if (word.endsWith('ysing')) return `${word.slice(0, -5)}yzing`;
    if (word.endsWith('yse')) return `${word.slice(0, -3)}yze`;
    if (word.endsWith('ise') && !/(?:wise|rise|prise|cise|guise|bruise|cruise|noise|poise|praise|raise|mise|vise|tise)$/.test(word)) {
      return `${word.slice(0, -3)}ize`;
    }
  }
  return word;
}

function canonicalizeClozePhrase(str = '') {
  const cleaned = stripOuterClozePunctuation(normalizeClozeSurface(str))
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map(tok =>
      tok
        .split('-')
        .map(sub => canonicalizeUkUsWord(sub))
        .join('-')
    )
    .join(' ');
}

function parseEnglishCardinalNumber(raw = '') {
  const cleaned = stripOuterClozePunctuation(normalizeClozeSurface(raw)).replace(/-/g, ' ');
  if (!cleaned) return null;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 7) return null;
  if (words.length === 1 && words[0] === 'oh') return null;

  let total = 0;
  let current = 0;
  let sawNumber = false;
  for (const w of words) {
    if (w === 'and') {
      if (!sawNumber) return null;
      continue;
    }
    if (w === 'a' && !sawNumber && (words.includes('hundred') || words.includes('thousand'))) {
      current = 1;
      sawNumber = true;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(CARDINAL_SMALL, w)) {
      current += CARDINAL_SMALL[w];
      sawNumber = true;
    } else if (Object.prototype.hasOwnProperty.call(CARDINAL_TENS, w)) {
      current += CARDINAL_TENS[w];
      sawNumber = true;
    } else if (w === 'hundred') {
      current = (current || 1) * 100;
      sawNumber = true;
    } else if (w === 'thousand') {
      total += (current || 1) * 1000;
      current = 0;
      sawNumber = true;
    } else {
      return null;
    }
  }
  return sawNumber ? total + current : null;
}

function parseEnglishOrdinal(raw = '') {
  const cleaned = stripOuterClozePunctuation(normalizeClozeSurface(raw));
  if (!cleaned) return null;
  if (Object.prototype.hasOwnProperty.call(ORDINAL_WORDS, cleaned)) {
    return ORDINAL_WORDS[cleaned];
  }
  const m = cleaned.match(/^(\d{1,2})(?:st|nd|rd|th)$/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 31) return n;
  }
  return null;
}

function parseIeltsDate(raw = '') {
  const cleaned = stripOuterClozePunctuation(normalizeClozeSurface(raw)).replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) return '';
  // "14 October", "14th October", "14th of October", "14 Oct"
  let m = cleaned.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})\.?$/);
  if (m && IELTS_MONTH_MAP[m[2]]) {
    const day = Number(m[1]);
    if (day >= 1 && day <= 31) return `date:${day}:${IELTS_MONTH_MAP[m[2]]}`;
  }
  // "October 14", "October 14th", "October the 14th", "Oct 14"
  m = cleaned.match(/^([a-z]{3,9})\.?\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?$/);
  if (m && IELTS_MONTH_MAP[m[1]]) {
    const day = Number(m[2]);
    if (day >= 1 && day <= 31) return `date:${day}:${IELTS_MONTH_MAP[m[1]]}`;
  }
  return '';
}

function parseIeltsTime(raw = '') {
  const cleaned = stripOuterClozePunctuation(normalizeClozeSurface(raw));
  if (!cleaned) return null;
  // "4:45", "04:45", "4.45", "9.30 am", "9:30a.m.", "4 pm", "4:00 p.m.", "4 o'clock"
  let m = cleaned.match(/^(\d{1,2})[:.](\d{2})(?:\s*(a\.?m\.?|p\.?m\.?))?$/);
  if (m) {
    const h = Number(m[1]);
    const mm = Number(m[2]);
    const ampm = m[3] ? m[3].replace(/\./g, '') : '';
    if (h >= 0 && h <= 23 && mm >= 0 && mm <= 59) {
      // Avoid misclassifying pure currency decimals like "15.50" as time unless ':' or am/pm is present, or h <= 12 & mm % 5 === 0
      const hasColonOrMeridiem = cleaned.includes(':') || Boolean(ampm);
      if (hasColonOrMeridiem || (h >= 1 && h <= 12 && mm % 5 === 0)) {
        return { h, mm, ampm };
      }
    }
  }
  m = cleaned.match(/^(\d{1,2})\s*(a\.?m\.?|p\.?m\.?|o'?\s*clock)$/);
  if (m) {
    const h = Number(m[1]);
    const suffix = m[2].replace(/[.\s']/g, '');
    const ampm = suffix === 'am' || suffix === 'pm' ? suffix : '';
    if (h >= 1 && h <= 12) {
      return { h, mm: 0, ampm };
    }
  }
  return null;
}

function parseIeltsNumericOrCurrency(raw = '') {
  const cleaned = stripOuterClozePunctuation(normalizeClozeSurface(raw));
  if (!cleaned) return null;
  // Skip phone numbers with leading 0 and >= 6 digits (e.g. 07789 234512)
  if (/^0\d[\d\s-]{4,}$/.test(cleaned)) return null;

  let unit = '';
  let core = cleaned;

  if (/^£\s*/.test(core)) {
    unit = 'gbp';
    core = core.replace(/^£\s*/, '');
  } else if (/^\$\s*/.test(core)) {
    unit = 'usd';
    core = core.replace(/^\$\s*/, '');
  } else if (/^€\s*/.test(core)) {
    unit = 'eur';
    core = core.replace(/^€\s*/, '');
  } else if (/\s*(?:pounds?|gbp)$/.test(core)) {
    unit = 'gbp';
    core = core.replace(/\s*(?:pounds?|gbp)$/, '');
  } else if (/\s*(?:dollars?|usd)$/.test(core)) {
    unit = 'usd';
    core = core.replace(/\s*(?:dollars?|usd)$/, '');
  } else if (/\s*(?:euros?|eur)$/.test(core)) {
    unit = 'eur';
    core = core.replace(/\s*(?:euros?|eur)$/, '');
  } else if (/\s*(?:%|percent|per\s+cent)$/.test(core)) {
    unit = 'pct';
    core = core.replace(/\s*(?:%|percent|per\s+cent)$/, '');
  }

  core = core.trim();
  if (!core) return null;

  // Numeric with optional thousands comma/space: "1,500", "1 500", "15.00", "15.5"
  if (/^\d{1,3}(?:[,\s]\d{3})+(?:\.\d+)?$/.test(core) || /^\d+(?:\.\d+)?$/.test(core)) {
    const num = Number(core.replace(/[,\s]/g, ''));
    if (Number.isFinite(num)) return { value: num, unit };
  }

  const wordNum = parseEnglishCardinalNumber(core);
  if (wordNum !== null) {
    return { value: wordNum, unit };
  }
  return null;
}

function extractCompactClozeCode(raw = '') {
  const cleaned = stripOuterClozePunctuation(normalizeClozeSurface(raw));
  if (!cleaned) return '';
  // Phone number (>= 6 digits, only digits/spaces/hyphens)
  if (/^[\d\s-]{6,22}$/.test(cleaned)) {
    const digits = cleaned.replace(/[\s-]/g, '');
    if (digits.length >= 6) return `phone:${digits}`;
  }
  // Alphanumeric postcode / reference code (e.g. "WS17 8GP" <-> "WS178GP", "AB-123" <-> "AB123")
  if (/^[a-z0-9\s-]{3,16}$/.test(cleaned) && /[a-z]/.test(cleaned) && /\d/.test(cleaned)) {
    const tokens = cleaned.split(/[\s-]+/).filter(Boolean);
    const hasMixedToken = tokens.some(t => /[a-z]/.test(t) && /\d/.test(t));
    const allShortCodeTokens = tokens.length <= 3 && tokens.every(t => t.length <= 4 && !IELTS_MONTH_MAP[t]);
    if (hasMixedToken || allShortCodeTokens) {
      return `alnum:${tokens.join('')}`;
    }
  }
  return '';
}

function expandOptionalParentheses(text = '') {
  const str = String(text || '').trim();
  if (!str || !str.includes('(')) return [str];
  const groupRegex = /\(([^()]{1,48})\)/;
  let results = [str];
  for (let step = 0; step < 5; step += 1) {
    let anyExpanded = false;
    const next = [];
    for (const item of results) {
      const m = item.match(groupRegex);
      if (!m) {
        next.push(item);
        continue;
      }
      anyExpanded = true;
      const before = item.slice(0, m.index);
      const after = item.slice(m.index + m[0].length);
      const insideParts = m[1]
        .split('/')
        .map(p => p.trim())
        .filter(Boolean);
      // Include omitted form AND each option inside (...)
      const choices = ['', ...insideParts];
      for (const ch of choices) {
        const combined = `${before}${ch}${after}`.replace(/\s+/g, ' ').trim();
        if (combined && !next.includes(combined)) {
          next.push(combined);
        }
      }
    }
    results = next.slice(0, 48);
    if (!anyExpanded) break;
  }
  return results;
}

function splitTopLevelClozeVariants(rawKey = '') {
  const input = String(rawKey || '').trim();
  if (!input) return [];
  const rawParts = [];
  let depth = 0;
  let current = '';
  const isPureNumericSlash = /^\d{1,4}\/\d{1,4}(?:\/\d{1,4})?$/.test(input);

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;

    if (depth === 0 && (ch === '|' || ch === ';' || (ch === '/' && !isPureNumericSlash))) {
      if (current.trim()) rawParts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) rawParts.push(current.trim());

  // Also split on standalone " or " outside parentheses
  const expandedOr = [];
  for (const part of rawParts) {
    if (/\s+or\s+/i.test(part) && !/\([^)]*\bor\b[^)]*\)/i.test(part)) {
      const sub = part.split(/\s+or\s+/i).map(s => s.trim()).filter(Boolean);
      expandedOr.push(...sub);
    } else {
      expandedOr.push(part);
    }
  }

  const finalSet = new Set();
  if (input) finalSet.add(input);
  for (const part of expandedOr) {
    for (const expanded of expandOptionalParentheses(part)) {
      if (expanded) finalSet.add(expanded);
    }
  }
  return Array.from(finalSet);
}

function isClozeTextVariantMatch(userRaw, keyVariant) {
  const normUser = normalizeClozeSurface(userRaw);
  const normKey = normalizeClozeSurface(keyVariant);
  if (!normUser || !normKey) return false;
  if (normUser === normKey) return true;

  const cleanUser = canonicalizeClozePhrase(normUser);
  const cleanKey = canonicalizeClozePhrase(normKey);
  if (!cleanUser || !cleanKey) return false;
  if (cleanUser === cleanKey) return true;

  // Hyphen <-> space equivalence (official IELTS Listening rule: "full-time" <-> "full time")
  const spacedUser = cleanUser.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  const spacedKey = cleanKey.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  if (spacedUser === spacedKey) return true;

  // Hyphenated compound <-> joined word ("e-mail" <-> "email") when at least one side has a hyphen
  if (cleanUser.includes('-') || cleanKey.includes('-')) {
    if (cleanUser.replace(/[-\s]/g, '') === cleanKey.replace(/[-\s]/g, '')) return true;
  }

  // Date equivalence ("14 October" <-> "14th October" <-> "October 14" <-> "14 Oct")
  const dateUser = parseIeltsDate(normUser);
  const dateKey = parseIeltsDate(normKey);
  if (dateUser && dateKey && dateUser === dateKey) return true;

  // Standalone ordinal equivalence ("1st" <-> "first", "21st" <-> "twenty-first")
  const ordUser = parseEnglishOrdinal(normUser);
  const ordKey = parseEnglishOrdinal(normKey);
  if (ordUser !== null && ordKey !== null && ordUser === ordKey) return true;

  // Time equivalence ("4:45" <-> "04:45" <-> "4.45", "9.30 am" <-> "9:30 a.m." <-> "9:30")
  const timeUser = parseIeltsTime(normUser);
  const timeKey = parseIeltsTime(normKey);
  if (
    timeUser &&
    timeKey &&
    timeUser.h === timeKey.h &&
    timeUser.mm === timeKey.mm &&
    (timeUser.ampm === timeKey.ampm || !timeUser.ampm || !timeKey.ampm)
  ) {
    return true;
  }

  // Numeric / written number / currency / percentage equivalence
  // ("1,500" <-> "1500", "15" <-> "fifteen", "£15" <-> "15" <-> "15.00" <-> "15 pounds", "20%" <-> "20")
  const numUser = parseIeltsNumericOrCurrency(normUser);
  const numKey = parseIeltsNumericOrCurrency(normKey);
  if (
    numUser &&
    numKey &&
    Math.abs(numUser.value - numKey.value) < 1e-9 &&
    (numUser.unit === numKey.unit || !numUser.unit || !numKey.unit)
  ) {
    return true;
  }

  // Phone numbers & alphanumeric codes ("07789 234 512" <-> "07789234512", "WS17 8GP" <-> "WS178GP")
  const codeUser = extractCompactClozeCode(normUser);
  const codeKey = extractCompactClozeCode(normKey);
  if (codeUser && codeKey && codeUser === codeKey) return true;

  return false;
}

function isSingleObjectiveAnswerCorrect(question, userRaw) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const expectedAnswers = getQuestionCorrectAnswers(question);
  const rawKey = expectedAnswers.length === 1
    ? expectedAnswers[0]
    : (question?.correctAnswer ?? expectedAnswers.join('|') ?? '');

  const normalizedUser = String(userRaw ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const normalizedKey = String(rawKey).trim().replace(/\s+/g, ' ').toLowerCase();
  if (!normalizedUser || !normalizedKey) return false;

  if (normalizedUser === normalizedKey) return true;

  if (isTfngLikeQuestion(question, options)) {
    if (normalizeTfngAlias(normalizedUser) === normalizeTfngAlias(normalizedKey)) {
      return true;
    }
  }

  const qType = String(question?.type || '').toLowerCase().trim();
  const isChoiceLikeType =
    options.length > 0 ||
    ['mcq', 'matching', 'heading', 'map_label', 'summary_box', 'tfng'].includes(qType);

  if (qType !== 'mcq' && qType !== 'tfng') {
    const acceptedVariants = splitTopLevelClozeVariants(rawKey);
    if (acceptedVariants.some(variant => isClozeTextVariantMatch(userRaw, variant))) {
      return true;
    }
    if (options.length > 0) {
      const matchedUser = matchChoiceOption(userRaw, options);
      if (matchedUser && acceptedVariants.some(variant => matchChoiceOption(variant, options) === matchedUser)) {
        return true;
      }
    }
  }

  // Canonical match against question.options (handles "H" <-> "H future" <-> "future")
  if (options.length > 0) {
    const matchedUser = matchChoiceOption(userRaw, options);
    const matchedKey = matchChoiceOption(rawKey, options);
    if (matchedUser && matchedKey && matchedUser === matchedKey) {
      return true;
    }
  }

  // Fallback code shorthand ONLY for choice/matching/heading questions (prevents "a" matching "a hotel" on fill blanks!)
  if (isChoiceLikeType) {
    const allowSpaced = optionsUseSpaceSeparatedCodes(options) || options.length === 0;
    const userCode = extractLeadingOptionCode(userRaw, { allowSpaceSeparated: allowSpaced });
    const keyCode = extractLeadingOptionCode(rawKey, { allowSpaceSeparated: allowSpaced });
    if (
      userCode &&
      keyCode &&
      userCode === keyCode &&
      (normalizedKey === keyCode || normalizedUser === userCode)
    ) {
      return true;
    }
  }
  return false;
}

function resolveEffectiveUserAnswer(question, userRaw, answersMap = null) {
  const hasValue = (val) =>
    Array.isArray(val)
      ? val.some(item => String(item ?? '').trim().length > 0)
      : String(val ?? '').trim().length > 0;
  if (hasValue(userRaw)) return userRaw;
  if (answersMap && typeof answersMap === 'object' && Array.isArray(question?.linkedQuestionIds)) {
    for (const linkedId of question.linkedQuestionIds) {
      if (linkedId && hasValue(answersMap[linkedId])) {
        return answersMap[linkedId];
      }
    }
  }
  return userRaw;
}

export function getObjectiveAnswerScore(question, userRaw, answersMap = null) {
  const effectiveRaw = resolveEffectiveUserAnswer(question, userRaw, answersMap);
  const options = Array.isArray(question?.options) ? question.options : [];
  const expectedAnswers = getQuestionCorrectAnswers(question);
  const maxScore = getObjectiveAnswerMaxScore(question);
  if (question?.type === 'mcq' && maxScore > 1 && expectedAnswers.length > 1) {
    const expectedKeys = new Set(expectedAnswers.map(ans => getComparableChoiceKey(ans, options)));
    const selectedAnswers = uniqueChoiceAnswers(
      Array.isArray(effectiveRaw) ? effectiveRaw : effectiveRaw ? [effectiveRaw] : [],
      options
    );
    const selectedKeys = selectedAnswers.map(ans => getComparableChoiceKey(ans, options));
    if (selectedKeys.length > expectedKeys.size) return 0;
    return selectedKeys.filter(key => expectedKeys.has(key)).length;
  }
  if (question?.type === 'mcq' && expectedAnswers.length > 1) {
    // Single-select MCQ with multiple acceptable alternatives -> 1 point if user matches any expected key
    const expectedKeys = new Set(expectedAnswers.map(ans => getComparableChoiceKey(ans, options)));
    const selectedAnswers = uniqueChoiceAnswers(
      Array.isArray(effectiveRaw) ? effectiveRaw : effectiveRaw ? [effectiveRaw] : [],
      options
    );
    return selectedAnswers.some(ans => expectedKeys.has(getComparableChoiceKey(ans, options))) ? 1 : 0;
  }
  return isSingleObjectiveAnswerCorrect(question, effectiveRaw) ? 1 : 0;
}

// Shared answer checker supporting multi-variant keys and exact multi-select answers.
export function isObjectiveAnswerCorrect(question, userRaw) {
  return getObjectiveAnswerScore(question, userRaw) === getObjectiveAnswerMaxScore(question);
}

export function buildRoomInviteLink(pin) {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin || typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.searchParams.set('pin', cleanPin);
  return url.toString();
}

export function exportAttemptsToCsv(attemptRows = []) {
  const headers = ['Học viên', 'Tài khoản', 'Đề thi', 'Phân loại', 'Bắt đầu lúc', 'Ngày nộp', 'Thời lượng (giây)', 'Trạng thái hạn', 'Listening', 'Reading', 'Writing', 'Speaking', 'Overall', 'Chuyển Tab', 'Trạng thái'];
  const csvEscape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(csvEscape).join(','),
    ...attemptRows.map(att => {
      const isDailyReading = isDailyReadingRawOnlyAttempt(att);
      const dailyReadingStats = isDailyReading ? getDailyReadingRawStats(att) : null;
      const lBand = att.scores?.listening?.band ?? '-';
      const rBand = isDailyReading ? dailyReadingStats.fullLabel : (att.scores?.reading?.band ?? '-');
      const wBand = att.scores?.writing?.overallBand ?? '-';
      const sBand = att.scores?.speaking?.band ?? '-';
      const overall = isDailyReading ? dailyReadingStats.label : (att.overallBand ?? '-');
      const modeTag = att.testMode === 'single_skill' ? `Bài tập ${(att.focusSkill || '').toUpperCase()}` : 'Đề Thi IELTS';
      const statusLabel = att.teacherGraded ? (att.aiGraded ? 'AI Đã Chấm' : 'GV Đã Chấm') : 'Chờ Chấm';
      const timelinessLabel = att.timelinessStatus === 'late'
        ? `Nộp muộn${att.lateByMinutes ? ` (${att.lateByMinutes}p)` : ''}`
        : att.timelinessStatus === 'on_time'
        ? 'Đúng hạn'
        : 'Tự do';
      return [
        att.studentName || '',
        att.studentId || '',
        att.testTitle || '',
        modeTag,
        att.startedAt || '',
        att.submittedAt || '',
        Number(att.durationSeconds) > 0 ? Number(att.durationSeconds) : '',
        timelinessLabel,
        lBand,
        rBand,
        wBand,
        sBand,
        overall,
        att.tabSwitchCount || 0,
        statusLabel
      ].map(csvEscape).join(',');
    })
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const objectUrl = URL.createObjectURL(blob);
  link.href = objectUrl;
  link.download = `ielts-nhatrang-msnhu-bang-diem-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function parseBulkStudentsText(rawText) {
  const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  return lines.map(line => {
    const parts = line.includes('|') ? line.split('|') : line.split(',');
    const username = (parts[0] || '').trim().replace(/^@+/, '').replace(/\s+/g, '_');
    const name = (parts[1] || username).trim();
    const pass = (parts[2] || '123').trim();
    const rawBand = parseFloat((parts[3] || '7.0').trim());
    const targetBand = Number.isFinite(rawBand)
      ? Math.min(9.0, Math.max(4.0, Math.round(rawBand * 2) / 2))
      : 7.0;
    return { username, name, pass, targetBand };
  }).filter(u => u.username && u.pass);
}

function hashStringSeed(seedStr) {
  let h = 2166136261 >>> 0;
  const str = String(seedStr || 'ielts-seed');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffleArrayWithSeed(items, seedStr) {
  const arr = Array.isArray(items) ? [...items] : [];
  if (arr.length <= 1) return arr;
  let state = hashStringSeed(seedStr) || 1;
  const nextRand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDefaultLexicalCollocation(word, example = '') {
  const lowerW = String(word || '').trim().toLowerCase();
  if (lowerW.includes(' ') && lowerW.split(/\s+/).filter(Boolean).length >= 2) {
    return lowerW;
  }
  const cleanEx = String(example || '').trim();
  if (cleanEx && !cleanEx.startsWith('Ghi nhớ cách dùng từ')) {
    const words = cleanEx.replace(/[.,!?;:"'()]/g, '').split(/\s+/).filter(Boolean);
    const idx = words.findIndex(w => w.toLowerCase() === lowerW);
    if (idx !== -1) {
      const start = Math.max(0, idx - 1);
      const end = Math.min(words.length, idx + 3);
      const phrase = words.slice(start, end).join(' ');
      if (phrase.split(/\s+/).length >= 2) return phrase;
    }
  }
  return lowerW || `effectively apply ${lowerW}`;
}

export function normalizeRound4AnswerText(val) {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]{}]/g, '')
    .replace(/[-–—_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractAcceptedRound4Answers(item) {
  const rawList = [];
  if (Array.isArray(item?.v4AcceptedAnswers)) {
    item.v4AcceptedAnswers.forEach(a => rawList.push(a));
  }
  if (rawList.length === 0 && typeof item?.collocation === 'string' && item.collocation.trim()) {
    item.collocation.split(/\s*;;\s*|\s*\/\s*/).forEach(part => {
      if (part.trim()) rawList.push(part.trim());
    });
  }
  if (rawList.length === 0 && item?.answer) {
    rawList.push(item.answer);
  }
  if (rawList.length === 0 && item?.word) {
    rawList.push(String(item.word).toLowerCase());
  }
  const seen = new Set();
  const deduped = [];
  rawList.forEach(entry => {
    const clean = String(entry || '').trim().replace(/\s+/g, ' ');
    const norm = normalizeRound4AnswerText(clean);
    if (!clean || !norm || seen.has(norm)) return;
    seen.add(norm);
    deduped.push(clean);
  });
  return deduped;
}

export function buildAutoV4BlankSentence(item) {
  const customSentence = String(item?.v4CustomSentence || '').trim();
  if (customSentence) return customSentence;

  const accepted = extractAcceptedRound4Answers(item);
  const primaryAns = accepted[0] || String(item?.word || '').trim().toLowerCase();
  const exampleText = String(item?.example || '').trim();
  const isRealExample = exampleText.length > 0 && !exampleText.startsWith('Ghi nhớ cách dùng từ');

  if (isRealExample) {
    const candidates = [
      ...accepted,
      String(item?.word || '').trim()
    ].filter(Boolean);
    for (const cand of candidates) {
      const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, 'i');
      if (regex.test(exampleText)) {
        return exampleText.replace(regex, '____________');
      }
    }
  }

  const promptText = String(item?.prompt || '').trim();
  const wordCount = primaryAns ? primaryAns.split(/\s+/).filter(Boolean).length : 1;
  if (promptText) {
    return `Điền ${wordCount > 1 ? `cụm từ (${wordCount} từ)` : 'từ vựng'} tiếng Anh có nghĩa là "${promptText}" vào chỗ trống: ____________`;
  }
  return 'Điền từ / cụm từ tiếng Anh chính xác vào chỗ trống: ____________';
}

export function matchRound4TypingAnswer(typedText, acceptedAnswers = []) {
  const normTyped = normalizeRound4AnswerText(typedText);
  const candidates = (Array.isArray(acceptedAnswers) ? acceptedAnswers : [acceptedAnswers])
    .map(ans => String(ans || '').trim())
    .filter(Boolean);

  if (candidates.length === 0) {
    return { matched: false, matchedAnswer: '', bestCandidate: '', matchRatio: 0 };
  }

  let bestCandidate = candidates[0];
  let bestRatio = 0;

  for (const cand of candidates) {
    const normCand = normalizeRound4AnswerText(cand);
    if (!normCand) continue;
    if (normTyped && normTyped === normCand) {
      return { matched: true, matchedAnswer: cand, bestCandidate: cand, matchRatio: 1 };
    }
    if (normTyped) {
      let prefixLen = 0;
      const maxLen = Math.min(normTyped.length, normCand.length);
      while (prefixLen < maxLen && normTyped[prefixLen] === normCand[prefixLen]) {
        prefixLen += 1;
      }
      const ratio = normCand.length > 0 ? Math.min(0.95, prefixLen / normCand.length) : 0;
      if (ratio > bestRatio) {
        bestRatio = ratio;
        bestCandidate = cand;
      }
    }
  }

  return { matched: false, matchedAnswer: '', bestCandidate, matchRatio: bestRatio };
}

export function serializeVocabItemsToRawText(items = []) {
  const list = Array.isArray(items) ? items : [];
  return list
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return '';
      const cleanWord = String(item.word || '').trim().toUpperCase();
      const cleanPrompt = String(item.prompt || '').trim();
      const cleanIpa = String(item.ipa || '').trim();
      const cleanExample = String(item.example || '').trim();
      const cleanSyn = String(item.syn || '').trim().toUpperCase();
      const cleanAnt = String(item.ant || '').trim().toUpperCase();
      const v3CustomMode = item.v3CustomMode === 'mcq' ? 'mcq' : 'syn_ant';
      const v3CustomQuestion = String(item.v3CustomQuestion || '').trim();
      const v3CustomChoices = Array.isArray(item.v3CustomChoices)
        ? item.v3CustomChoices.map(c => String(c || '').trim()).filter(Boolean)
        : [];
      const v3CustomAnswer = String(item.v3CustomAnswer || '').trim();
      const v4CustomSentence = String(item.v4CustomSentence || '').trim();
      const v4AcceptedAnswers = extractAcceptedRound4Answers(item);
      const timeSec = Math.max(0, Math.min(120, Math.round(Number(item.timeSec) || 0)));

      const effectiveWord =
        cleanWord ||
        (v3CustomAnswer ? v3CustomAnswer.toUpperCase() : '') ||
        (v4AcceptedAnswers[0] ? v4AcceptedAnswers[0].toUpperCase() : '') ||
        `ITEM_${idx + 1}`;
      const effectivePrompt = cleanPrompt || v4CustomSentence || v3CustomQuestion || effectiveWord;

      const needsJson =
        v3CustomMode === 'mcq' ||
        Boolean(v3CustomQuestion) ||
        v3CustomChoices.length > 0 ||
        Boolean(v4CustomSentence) ||
        v4AcceptedAnswers.length > 1 ||
        timeSec > 0 ||
        [effectiveWord, effectivePrompt, cleanIpa, cleanExample, cleanSyn, cleanAnt, v4AcceptedAnswers[0] || '']
          .some(s => String(s).includes('|') || String(s).includes('\n'));

      if (needsJson) {
        const payload = {
          id: item.id || `gq_${idx + 1}`,
          word: effectiveWord,
          prompt: effectivePrompt,
          ...(cleanIpa ? { ipa: cleanIpa } : {}),
          ...(cleanExample ? { example: cleanExample } : {}),
          ...(cleanSyn ? { syn: cleanSyn } : {}),
          ...(cleanAnt ? { ant: cleanAnt } : {}),
          ...(v3CustomMode === 'mcq' ? { v3CustomMode: 'mcq' } : {}),
          ...(v3CustomQuestion ? { v3CustomQuestion } : {}),
          ...(v3CustomChoices.length > 0 ? { v3CustomChoices } : {}),
          ...(v3CustomAnswer ? { v3CustomAnswer } : {}),
          ...(v4CustomSentence ? { v4CustomSentence } : {}),
          ...(v4AcceptedAnswers.length > 0 ? { v4AcceptedAnswers } : {}),
          ...(timeSec > 0 ? { timeSec } : {})
        };
        return `@QJSON:${JSON.stringify(payload)}`;
      }

      const primaryColloc = v4AcceptedAnswers[0] || String(item.collocation || '').trim();
      const cols = [effectiveWord, effectivePrompt, cleanIpa, cleanExample, cleanSyn, cleanAnt, primaryColloc];
      while (cols.length > 2 && !cols[cols.length - 1]) {
        cols.pop();
      }
      return cols.join(' | ');
    })
    .filter(Boolean)
    .join('\n');
}

export function parseRawVocabText(rawText, seedStr = null) {
  const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith('#'));
  const parsedItems = [];
  const seenWords = new Set();

  lines.forEach((line, lineIdx) => {
    if (line.startsWith('@QJSON:')) {
      try {
        const obj = JSON.parse(line.slice(7));
        if (!obj || typeof obj !== 'object') return;
        const v4Answers = extractAcceptedRound4Answers(obj);
        const v3Choices = Array.isArray(obj.v3CustomChoices)
          ? obj.v3CustomChoices.map(c => String(c || '').trim()).filter(Boolean)
          : [];
        const v3Answer = String(obj.v3CustomAnswer || v3Choices[0] || '').trim();
        const rawWord = String(obj.word || v3Answer || v4Answers[0] || '').trim().toUpperCase();
        const cleanPrompt = String(obj.prompt || obj.v4CustomSentence || obj.v3CustomQuestion || rawWord).trim();
        if (!rawWord) return;
        const dict = VOCAB_LEXICAL_RELATIONS[rawWord] || null;
        const cleanExample = String(obj.example || '').trim();
        const exampleText = cleanExample || `Ghi nhớ cách dùng từ "${rawWord}" trong bài thi IELTS.`;
        const cleanSyn = String(obj.syn || '').trim().toUpperCase();
        const cleanAnt = String(obj.ant || '').trim().toUpperCase();
        const primaryColloc = v4Answers[0] || String(obj.collocation || '').trim() || dict?.collocation || buildDefaultLexicalCollocation(rawWord, exampleText);
        const finalV4Answers = v4Answers.length > 0 ? v4Answers : [primaryColloc];
        const v3Mode = obj.v3CustomMode === 'mcq' || (obj.v3CustomQuestion && v3Choices.length >= 2) ? 'mcq' : 'syn_ant';

        parsedItems.push({
          id: String(obj.id || `gq_${lineIdx + 1}`),
          word: rawWord,
          prompt: cleanPrompt,
          ipa: String(obj.ipa || '').trim(),
          example: exampleText,
          syn: cleanSyn || dict?.syn || '',
          ant: cleanAnt || dict?.ant || '',
          def: String(obj.def || '').trim() || dict?.def || `Relating accurately to: ${cleanPrompt}`,
          collocation: primaryColloc,
          v3CustomMode: v3Mode,
          v3CustomQuestion: String(obj.v3CustomQuestion || '').trim(),
          v3CustomChoices: v3Choices,
          v3CustomAnswer: v3Answer,
          v4CustomSentence: String(obj.v4CustomSentence || '').trim(),
          v4AcceptedAnswers: finalV4Answers,
          timeSec: Math.max(0, Math.min(120, Math.round(Number(obj.timeSec) || 0))),
          distractors: [],
          synDistractors: [],
          antDistractors: [],
          defDistractors: [],
          collocationDistractors: []
        });
      } catch (_err) {
        // Ignore malformed JSON line safely
      }
      return;
    }

    let parts;
    if (line.includes('|')) parts = line.split('|');
    else if (line.includes('\t')) parts = line.split('\t');
    else if (line.includes(';')) parts = line.split(';');
    else if (line.includes(':')) parts = line.split(':');
    else if (/\s+[-–—]\s+/.test(line)) parts = line.split(/\s+[-–—]\s+/);
    else return;

    const firstCol = (parts[0] || '').trim();
    const secondCol = (parts[1] || '').trim();

    // Shortcut support: "Sentence with ____ | answer1 ;; answer2"
    if (/_{3,}/.test(firstCol) && secondCol) {
      const answers = secondCol.split(/\s*;;\s*|\s*\/\s*/).map(s => s.trim()).filter(Boolean);
      const primaryAns = answers[0] || secondCol;
      const cleanWord = primaryAns.toUpperCase();
      const dict = VOCAB_LEXICAL_RELATIONS[cleanWord] || null;
      const cleanPrompt = (parts[2] || '').trim() || firstCol;
      const pipeSyn = (parts[3] || '').trim().toUpperCase();
      const pipeAnt = (parts[4] || '').trim().toUpperCase();
      parsedItems.push({
        id: `gq_${lineIdx + 1}`,
        word: cleanWord,
        prompt: cleanPrompt,
        ipa: '',
        example: firstCol.replace(/_{3,}/, primaryAns),
        syn: pipeSyn || dict?.syn || '',
        ant: pipeAnt || dict?.ant || '',
        def: dict?.def || cleanPrompt,
        collocation: primaryAns,
        v3CustomMode: 'syn_ant',
        v3CustomQuestion: '',
        v3CustomChoices: [],
        v3CustomAnswer: '',
        v4CustomSentence: firstCol,
        v4AcceptedAnswers: answers.length > 0 ? answers : [primaryAns],
        timeSec: 0,
        distractors: [],
        synDistractors: [],
        antDistractors: [],
        defDistractors: [],
        collocationDistractors: []
      });
      return;
    }

    const cleanWord = firstCol.toUpperCase();
    const cleanPrompt = secondCol;
    const cleanIpa = (parts[2] || '').trim();
    const cleanExample = (parts[3] || '').trim();
    const pipeSyn = (parts[4] || '').trim().toUpperCase();
    const pipeAnt = (parts[5] || '').trim().toUpperCase();
    const pipeColloc = (parts[6] || '').trim();
    const pipeCol8 = (parts[7] || '').trim();

    if (cleanWord && cleanPrompt && !seenWords.has(cleanWord)) {
      seenWords.add(cleanWord);
      const dict = VOCAB_LEXICAL_RELATIONS[cleanWord] || null;
      const exampleText = cleanExample || `Ghi nhớ cách dùng từ "${cleanWord}" trong bài thi IELTS.`;
      const multiColloc = pipeColloc
        ? pipeColloc.split(/\s*;;\s*/).map(s => s.trim()).filter(Boolean)
        : [];
      const primaryColloc = multiColloc[0] || dict?.collocation || buildDefaultLexicalCollocation(cleanWord, exampleText);
      const v4AcceptedAnswers = multiColloc.length > 0 ? multiColloc : [primaryColloc];
      const v4CustomSentence = /_{3,}/.test(pipeCol8) ? pipeCol8 : '';
      const pipeDef = v4CustomSentence ? '' : pipeCol8;

      parsedItems.push({
        id: `gq_${lineIdx + 1}`,
        word: cleanWord,
        prompt: cleanPrompt,
        ipa: cleanIpa || '',
        example: exampleText,
        syn: pipeSyn || dict?.syn || '',
        ant: pipeAnt || dict?.ant || '',
        def: pipeDef || dict?.def || `Relating accurately to: ${cleanPrompt}`,
        collocation: primaryColloc,
        v3CustomMode: 'syn_ant',
        v3CustomQuestion: '',
        v3CustomChoices: [],
        v3CustomAnswer: '',
        v4CustomSentence,
        v4AcceptedAnswers,
        timeSec: 0,
        distractors: [],
        synDistractors: [],
        antDistractors: [],
        defDistractors: [],
        collocationDistractors: []
      });
    }
  });

  const allWords = parsedItems.map(item => item.word);
  const allSyns = parsedItems.map(item => item.syn).filter(Boolean);
  const allAnts = parsedItems.map(item => item.ant).filter(Boolean);
  const allDefs = parsedItems.map(item => item.def).filter(Boolean);
  const allCollocs = parsedItems.map(item => item.collocation).filter(Boolean);

  parsedItems.forEach((item, idx) => {
    const orderList = (pool, tag) =>
      seedStr
        ? shuffleArrayWithSeed(pool, `${seedStr}:${tag}:${item.word}:${idx}`)
        : [...pool].sort(() => Math.random() - 0.5);

    let wordPool = allWords.filter(w => w !== item.word);
    for (const fb of FALLBACK_DISTRACTORS) {
      if (wordPool.length >= 8) break;
      if (fb !== item.word && !wordPool.includes(fb)) wordPool.push(fb);
    }
    item.distractors = orderList(wordPool, 'dist').slice(0, 4);

    let synPool = [...new Set([...allSyns, ...allWords, ...(FALLBACK_LEXICAL_POOL.synonyms || [])])].filter(
      s => s && s !== item.syn && s !== item.word
    );
    item.synDistractors = orderList(synPool, 'syn').slice(0, 3);

    let antPool = [...new Set([...allAnts, ...allWords, ...(FALLBACK_LEXICAL_POOL.antonyms || [])])].filter(
      s => s && s !== item.ant && s !== item.word
    );
    item.antDistractors = orderList(antPool, 'ant').slice(0, 3);

    let defPool = [...new Set([...allDefs, ...(FALLBACK_LEXICAL_POOL.definitions || [])])].filter(
      d => d && d !== item.def
    );
    item.defDistractors = orderList(defPool, 'def').slice(0, 3);

    let collocPool = [...new Set([...allCollocs, ...(FALLBACK_LEXICAL_POOL.collocations || [])])].filter(
      c => c && c !== item.collocation && !c.toLowerCase().includes(item.word.toLowerCase())
    );
    item.collocationDistractors = orderList(collocPool, 'col').slice(0, 3);

    item._idx = idx;
  });

  return parsedItems;
}

export const MAX_CROP_DATA_URL_LENGTH = 450_000;

export function clampCropZoom(zoom) {
  const num = Number(zoom);
  if (!Number.isFinite(num)) return 1;
  return Math.min(4, Math.max(1, num));
}

export function clampCropPan(pan) {
  const num = Number(pan);
  if (!Number.isFinite(num)) return 0;
  return Math.min(1, Math.max(-1, num));
}

export function normalizeCropRotation(rotation) {
  const num = Number(rotation) || 0;
  const snapped = Math.round(num / 90) * 90;
  return ((snapped % 360) + 360) % 360;
}

export function computeCropLayout(imgWidth, imgHeight, targetWidth, targetHeight, cropOptions = {}) {
  const safeImgW = Math.max(1, Number(imgWidth) || 1);
  const safeImgH = Math.max(1, Number(imgHeight) || 1);
  const safeTargetW = Math.max(1, Number(targetWidth) || 1);
  const safeTargetH = Math.max(1, Number(targetHeight) || 1);

  const rot = normalizeCropRotation(cropOptions.rotation);
  const effW = rot === 90 || rot === 270 ? safeImgH : safeImgW;
  const effH = rot === 90 || rot === 270 ? safeImgW : safeImgH;

  const baseScale = Math.max(safeTargetW / effW, safeTargetH / effH);
  const zoom = clampCropZoom(cropOptions.zoom);
  const scale = baseScale * zoom;

  const drawW = safeImgW * scale;
  const drawH = safeImgH * scale;
  const boundW = effW * scale;
  const boundH = effH * scale;

  const maxOffsetX = Math.max(0, (boundW - safeTargetW) / 2);
  const maxOffsetY = Math.max(0, (boundH - safeTargetH) / 2);
  const panX = clampCropPan(cropOptions.panX);
  const panY = clampCropPan(cropOptions.panY);
  const offsetX = panX * maxOffsetX;
  const offsetY = panY * maxOffsetY;

  return {
    rot,
    effW,
    effH,
    baseScale,
    zoom,
    scale,
    drawW,
    drawH,
    boundW,
    boundH,
    maxOffsetX,
    maxOffsetY,
    panX,
    panY,
    offsetX,
    offsetY,
    centerX: safeTargetW / 2 + offsetX,
    centerY: safeTargetH / 2 + offsetY,
  };
}

export function drawCroppedImageToContext(ctx, img, targetWidth, targetHeight, cropOptions = {}) {
  if (!ctx || !img) return null;
  const imgW = img.naturalWidth || img.width || 1;
  const imgH = img.naturalHeight || img.height || 1;
  const layout = computeCropLayout(imgW, imgH, targetWidth, targetHeight, cropOptions);

  ctx.save();
  ctx.fillStyle = cropOptions.backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.translate(layout.centerX, layout.centerY);
  if (layout.rot) {
    ctx.rotate((layout.rot * Math.PI) / 180);
  }
  ctx.drawImage(img, -layout.drawW / 2, -layout.drawH / 2, layout.drawW, layout.drawH);
  ctx.restore();
  return layout;
}

export function readImageFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const mime = String(file?.type || '').toLowerCase();
    const fileName = String(file?.name || '').toLowerCase();
    if (
      !file ||
      !mime.startsWith('image/') ||
      mime === 'image/svg+xml' ||
      fileName.endsWith('.svg') ||
      fileName.endsWith('.svgz')
    ) {
      reject(new Error('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP, GIF — không hỗ trợ SVG).'));
      return;
    }
    if (Number(file.size) > 10 * 1024 * 1024) {
      reject(new Error('Dung lượng tệp ảnh tối đa 10MB. Vui lòng chọn ảnh nhẹ hơn.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!/^data:image\/(jpeg|jpg|png|webp|gif|apng);base64,/i.test(result)) {
        reject(new Error('Định dạng dữ liệu ảnh không hợp lệ hoặc bị hỏng.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

export async function detectAnimatedImageFile(file) {
  const mime = String(file?.type || '').toLowerCase();
  const name = String(file?.name || '').toLowerCase();
  if (mime === 'image/gif' || mime === 'image/apng' || name.endsWith('.gif') || name.endsWith('.apng')) {
    return true;
  }
  if (mime === 'image/webp' || name.endsWith('.webp')) {
    try {
      const buf = await file.slice(0, 64).arrayBuffer();
      return isWebpBufferAnimated(new Uint8Array(buf));
    } catch {
      return false;
    }
  }
  return false;
}

export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !src) {
      reject(new Error('Không thể xử lý hình ảnh ngoài trình duyệt.'));
      return;
    }
    const img = new window.Image();
    if (!String(src).startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onerror = () => reject(new Error('Không thể xử lý định dạng ảnh này.'));
    img.onload = () => resolve(img);
    img.src = src;
  });
}

function encodeCanvasWithinLimit(canvas, initialQuality = 0.84, maxLength = MAX_CROP_DATA_URL_LENGTH) {
  const candidates = [initialQuality, 0.78, 0.7, 0.6, 0.5]
    .filter((q, idx, arr) => q <= initialQuality && arr.indexOf(q) === idx);
  let lastDataUrl = '';
  for (const q of candidates) {
    lastDataUrl = canvas.toDataURL('image/jpeg', q);
    if (lastDataUrl.length <= maxLength) {
      return lastDataUrl;
    }
  }
  const scaled = document.createElement('canvas');
  scaled.width = Math.max(120, Math.round(canvas.width * 0.8));
  scaled.height = Math.max(120, Math.round(canvas.height * 0.8));
  const sCtx = scaled.getContext('2d');
  if (sCtx) {
    sCtx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
    return scaled.toDataURL('image/jpeg', 0.72);
  }
  return lastDataUrl;
}

export async function exportCroppedImageDataUrl(src, {
  targetWidth = 240,
  targetHeight = 240,
  zoom = 1,
  panX = 0,
  panY = 0,
  rotation = 0,
  initialQuality = 0.85,
} = {}) {
  const img = await loadImageElement(src);
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý khung vẽ ảnh.');
  }
  drawCroppedImageToContext(ctx, img, targetWidth, targetHeight, { zoom, panX, panY, rotation });
  try {
    return encodeCanvasWithinLimit(canvas, initialQuality, MAX_CROP_DATA_URL_LENGTH);
  } catch {
    throw new Error('Không thể cắt trực tiếp ảnh từ liên kết ngoài. Vui lòng tải tệp ảnh từ máy lên.');
  }
}

export async function compressAvatarImageFile(file, targetSize = 160) {
  const dataUrl = await readImageFileAsDataUrl(file);
  return exportCroppedImageDataUrl(dataUrl, {
    targetWidth: targetSize,
    targetHeight: targetSize,
    initialQuality: 0.84,
  });
}

export async function compressBannerImageFile(file, targetWidth = 1200, targetHeight = 420) {
  const dataUrl = await readImageFileAsDataUrl(file);
  return exportCroppedImageDataUrl(dataUrl, {
    targetWidth,
    targetHeight,
    initialQuality: 0.82,
  });
}

export const LOBBY_CHAT_RESET_MS = 10 * 60 * 1000;

export function getChatMessageTimestamp(msg) {
  const rawTs = Number(msg?.createdAt ?? msg?.id);
  return Number.isFinite(rawTs) && rawTs > 1_000_000_000_000 ? rawTs : 0;
}

export function pruneExpiredRoomChat(room, now = Date.now()) {
  const rawChats = Array.isArray(room?.chatMessages) ? room.chatMessages : [];
  const baseLobbyPlayers = room?.lobbyPlayers && typeof room.lobbyPlayers === 'object' ? { ...room.lobbyPlayers } : {};

  if (rawChats.length === 0) {
    return { chatMessages: [], chatCycleStartedAt: null, lobbyPlayers: baseLobbyPlayers };
  }

  let cycleStart = Number(room?.chatCycleStartedAt);
  if (!Number.isFinite(cycleStart) || cycleStart <= 1_000_000_000_000) {
    const oldestTs = rawChats.map(getChatMessageTimestamp).find(ts => ts > 0);
    cycleStart = oldestTs || now;
  }

  const resetChatPlayers = (playersMap) => {
    const cleaned = {};
    Object.entries(playersMap).forEach(([uname, p]) => {
      if (!p) return;
      if (p.chat || p.chatAt) {
        cleaned[uname] = { ...p, chat: '', chatAt: null };
      } else {
        cleaned[uname] = p;
      }
    });
    return cleaned;
  };

  if (now - cycleStart >= LOBBY_CHAT_RESET_MS) {
    return {
      chatMessages: [],
      chatCycleStartedAt: null,
      lobbyPlayers: resetChatPlayers(baseLobbyPlayers)
    };
  }

  const validChats = rawChats
    .filter(msg => {
      const ts = getChatMessageTimestamp(msg);
      return ts === 0 || now - ts < LOBBY_CHAT_RESET_MS;
    })
    .slice(-50);

  if (validChats.length === 0) {
    return {
      chatMessages: [],
      chatCycleStartedAt: null,
      lobbyPlayers: resetChatPlayers(baseLobbyPlayers)
    };
  }

  return {
    chatMessages: validChats,
    chatCycleStartedAt: cycleStart,
    lobbyPlayers: baseLobbyPlayers
  };
}

export const GAME_TEAM_META = {
  A: {
    id: 'A',
    name: 'Team Đỏ (A)',
    short: 'Team A',
    dot: '🔴',
    badgeCls: 'bg-rose-600 text-white border-rose-400',
    pillCls: 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-500/40',
    cardCls: 'bg-rose-50/85 dark:bg-rose-950/25 border-rose-300/80 dark:border-rose-500/40'
  },
  B: {
    id: 'B',
    name: 'Team Xanh (B)',
    short: 'Team B',
    dot: '🔵',
    badgeCls: 'bg-blue-600 text-white border-blue-400',
    pillCls: 'bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-200 border-blue-300 dark:border-blue-500/40',
    cardCls: 'bg-blue-50/85 dark:bg-blue-950/25 border-blue-300/80 dark:border-blue-500/40'
  },
  C: {
    id: 'C',
    name: 'Team Lục (C)',
    short: 'Team C',
    dot: '🟢',
    badgeCls: 'bg-emerald-600 text-white border-emerald-400',
    pillCls: 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40',
    cardCls: 'bg-emerald-50/85 dark:bg-emerald-950/25 border-emerald-300/80 dark:border-emerald-500/40'
  },
  D: {
    id: 'D',
    name: 'Team Vàng (D)',
    short: 'Team D',
    dot: '🟡',
    badgeCls: 'bg-amber-500 text-slate-950 border-amber-400',
    pillCls: 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-500/40',
    cardCls: 'bg-amber-50/85 dark:bg-amber-950/25 border-amber-300/80 dark:border-amber-500/40'
  }
};

export function getActiveTeamIds(teamCount = 0) {
  const cnt = Number(teamCount) || 0;
  if (cnt < 2) return [];
  return ['A', 'B', 'C', 'D'].slice(0, Math.min(4, Math.max(2, Math.round(cnt))));
}

export function pickBalancedTeamId(lobbyPlayers = {}, teamCount = 0, roomMode = 'teacher_live', excludeUsername = '') {
  const activeIds = getActiveTeamIds(teamCount);
  if (activeIds.length === 0) return '';
  const counts = {};
  activeIds.forEach(id => { counts[id] = 0; });
  Object.values(lobbyPlayers || {}).forEach(lp => {
    if (!lp || !lp.username || lp.username === excludeUsername) return;
    if (roomMode !== 'friend_vip' && lp.role === 'teacher') return;
    const tid = activeIds.includes(lp.teamId) ? lp.teamId : '';
    if (tid) counts[tid] += 1;
  });
  let bestId = activeIds[0];
  let minCount = Infinity;
  activeIds.forEach(id => {
    if (counts[id] < minCount) {
      minCount = counts[id];
      bestId = id;
    }
  });
  return bestId;
}

export function computeRoomTeamStandings(roomInput = {}) {
  const teamCount = Number(roomInput?.teamCount) || 0;
  const activeIds = getActiveTeamIds(teamCount);
  if (activeIds.length === 0) return [];
  const buckets = {};
  activeIds.forEach(tid => {
    buckets[tid] = {
      teamId: tid,
      meta: GAME_TEAM_META[tid],
      totalScore: 0,
      members: [],
      finishedCount: 0
    };
  });

  const liveMap = roomInput?.liveMatch && typeof roomInput.liveMatch === 'object' ? roomInput.liveMatch : {};
  const lobbyMap = roomInput?.lobbyPlayers && typeof roomInput.lobbyPlayers === 'object' ? roomInput.lobbyPlayers : {};
  const playersMap = roomInput?.players && typeof roomInput.players === 'object' ? roomInput.players : {};

  const seenUsers = new Set();
  const addMember = (entry, fallbackTeam) => {
    if (!entry?.username || seenUsers.has(entry.username)) return;
    if (roomInput?.roomMode !== 'friend_vip' && entry.role === 'teacher') return;
    seenUsers.add(entry.username);
    const tid = activeIds.includes(entry.teamId)
      ? entry.teamId
      : activeIds.includes(fallbackTeam)
      ? fallbackTeam
      : activeIds[(seenUsers.size - 1) % activeIds.length];
    const score = Number(entry.score) || 0;
    buckets[tid].totalScore += score;
    if (entry.finished) buckets[tid].finishedCount += 1;
    buckets[tid].members.push({
      username: entry.username,
      name: entry.name || entry.username,
      score,
      finished: Boolean(entry.finished),
      lives: entry.lives ?? 3
    });
  };

  Object.values(liveMap).forEach(lm => addMember(lm, lobbyMap[lm?.username]?.teamId));
  Object.values(lobbyMap).forEach(lp => {
    if (!seenUsers.has(lp?.username)) {
      const pScore = playersMap[lp?.username]?.score || 0;
      addMember({ ...lp, score: pScore }, lp?.teamId);
    }
  });

  return Object.values(buckets).sort((a, b) => b.totalScore - a.totalScore || b.members.length - a.members.length);
}

export function normalizeRoomObject(room, pinKey, now = Date.now()) {
  const prunedChat = pruneExpiredRoomChat(room, now);
  const rawMax = Number(room?.maxPlayers);
  const maxPlayers = Number.isFinite(rawMax) && rawMax >= 2 ? Math.min(30, Math.round(rawMax)) : 30;
  const rawTeams = Number(room?.teamCount);
  const teamCount = [2, 3, 4].includes(Math.round(rawTeams)) ? Math.round(rawTeams) : 0;
  return {
    pin: String(room?.pin || pinKey || ''),
    name: room?.name || `Phòng Đấu Từ Vựng #${room?.pin || pinKey}`,
    pass: room?.pass ?? 'ielts',
    teacher: room?.teacher || 'teacher_ielts',
    roomMode: room?.roomMode === 'friend_vip' ? 'friend_vip' : 'teacher_live',
    hostUsername: String(room?.hostUsername || ''),
    hostName: String(room?.hostName || ''),
    status: room?.status || 'LOBBY',
    maxPlayers,
    teamCount,
    roundSize: Math.max(1, Math.min(200, Number(room?.roundSize) || 4)),
    selectedWords: Array.isArray(room?.selectedWords)
      ? room.selectedWords.map(w => String(w || '').trim().toUpperCase()).filter(Boolean).slice(0, 200)
      : [],
    speedMode: ['relaxed', 'normal', 'turbo'].includes(room?.speedMode) ? room.speedMode : 'normal',
    shufflePerPlayer: Boolean(room?.shufflePerPlayer),
    startedAt: room?.startedAt || null,
    lobbyPlayers: prunedChat.lobbyPlayers,
    liveMatch: room?.liveMatch || {},
    questionSolves: room?.questionSolves && typeof room.questionSolves === 'object' ? { ...room.questionSolves } : {},
    chatMessages: prunedChat.chatMessages,
    chatCycleStartedAt: prunedChat.chatCycleStartedAt,
    rawVocab: room?.rawVocab || DEFAULT_VOCAB_TEXT,
    players: room?.players || {}
  };
}

export function decorateV3Question(item, idx, seedStr) {
  const customChoices = Array.isArray(item?.v3CustomChoices)
    ? item.v3CustomChoices.map(c => String(c || '').trim()).filter(Boolean)
    : [];
  const customQ = String(item?.v3CustomQuestion || '').trim();
  const customAns = String(item?.v3CustomAnswer || '').trim();

  // Teacher-authored 4-choice contextual MCQ (Screenshot 4 style)
  if ((item?.v3CustomMode === 'mcq' || customQ) && customChoices.length >= 2 && customAns) {
    const ensuredChoices = customChoices.some(c => c.toLowerCase() === customAns.toLowerCase())
      ? customChoices
      : [customAns, ...customChoices].slice(0, 4);
    const shuffled = shuffleArrayWithSeed(ensuredChoices, `${seedStr}:v3mcq:${item.word}:${idx}`);
    return {
      ...item,
      v3Mode: 'mcq',
      v3Badge: 'TRẮC NGHIỆM NGỮ CẢNH (MCQ)',
      v3Question: customQ || `Chọn từ phù hợp nhất cho nghĩa "${item.prompt}"`,
      v3Target: customAns,
      v3Choices: shuffled
    };
  }

  // Round 3 is strictly Synonym / Antonym (Đồng nghĩa / Trái nghĩa)
  const hasValidSyn = Boolean(item?.syn && item.syn.trim().toUpperCase() !== String(item?.word || '').trim().toUpperCase());
  const hasValidAnt = Boolean(item?.ant && item.ant.trim().toUpperCase() !== String(item?.word || '').trim().toUpperCase());

  let mode = 'syn';
  if (hasValidSyn && hasValidAnt) {
    mode = idx % 2 === 0 ? 'syn' : 'ant';
  } else if (hasValidAnt) {
    mode = 'ant';
  } else {
    mode = 'syn';
  }

  if (mode === 'ant' && hasValidAnt) {
    const choices = shuffleArrayWithSeed([item.ant, ...(item.antDistractors || []).slice(0, 3)], `${seedStr}:v3c:${item.word}:${idx}`);
    return {
      ...item,
      v3Mode: 'ant',
      v3Badge: 'TRÁI NGHĨA (ANTONYM)',
      v3Question: `Chọn từ TRÁI NGHĨA với "${item.word}" (${item.prompt})`,
      v3Target: item.ant,
      v3Choices: choices
    };
  }

  if (hasValidSyn) {
    const choices = shuffleArrayWithSeed([item.syn, ...(item.synDistractors || []).slice(0, 3)], `${seedStr}:v3c:${item.word}:${idx}`);
    return {
      ...item,
      v3Mode: 'syn',
      v3Badge: 'ĐỒNG NGHĨA (SYNONYM)',
      v3Question: `Chọn từ ĐỒNG NGHĨA với "${item.word}" (${item.prompt})`,
      v3Target: item.syn,
      v3Choices: choices
    };
  }

  // Fallback if custom item has neither syn nor ant filled yet: match target word from meaning prompt
  const fallbackChoices = shuffleArrayWithSeed([item.word, ...(item.distractors || []).slice(0, 3)], `${seedStr}:v3fb:${item.word}:${idx}`);
  return {
    ...item,
    v3Mode: 'syn',
    v3Badge: 'ĐỒNG NGHĨA · TỪ VỰNG',
    v3Question: `Chọn từ tiếng Anh tương ứng với nghĩa: "${item.prompt}"`,
    v3Target: item.word,
    v3Choices: fallbackChoices
  };
}

export function decorateV4Question(item) {
  const acceptedAnswers = extractAcceptedRound4Answers(item);
  const primaryAns = acceptedAnswers[0] || String(item?.collocation || item?.word || '').trim();
  const sentencePrompt = buildAutoV4BlankSentence({ ...item, v4AcceptedAnswers: acceptedAnswers });
  return {
    ...item,
    v4Question: sentencePrompt,
    v4Answers: acceptedAnswers.length > 0 ? acceptedAnswers : [primaryAns],
    v4Target: primaryAns.toUpperCase(),
    v4Display: primaryAns,
    v4HintMeaning: String(item?.prompt || '').trim()
  };
}

export function buildSeededRoundQueues(roomInput, pinKey = '', username = '', fallbackVocab = DEFAULT_VOCAB_TEXT) {
  const room = normalizeRoomObject(roomInput || { rawVocab: fallbackVocab }, pinKey);
  const baseSeed = room.startedAt ? `${room.pin || pinKey}:${room.startedAt}` : `${room.pin || pinKey}:preview`;
  const seed = room.shufflePerPlayer
    ? `${baseSeed}:player:${String(username || 'guest')}`
    : `${baseSeed}:shared`;
  const fullVocabList = parseRawVocabText(room.rawVocab || fallbackVocab, seed);
  const selectedSet = new Set((room.selectedWords || []).map(w => String(w || '').trim().toUpperCase()).filter(Boolean));
  const vocabList = selectedSet.size > 0
    ? fullVocabList.filter(item => selectedSet.has(String(item.word || '').toUpperCase()))
    : fullVocabList;
  const effectivePool = vocabList.length > 0 ? vocabList : fullVocabList;
  if (effectivePool.length === 0) {
    return { 1: [], 2: [], 3: [], 4: [] };
  }
  const desiredPerRound = selectedSet.size > 0
    ? Math.min(200, effectivePool.length)
    : Math.max(1, Math.min(200, Number(room.roundSize) || 4));
  const pickRoundSlice = (roundNum) => {
    const shuffled = shuffleArrayWithSeed(effectivePool, `${seed}:r${roundNum}`);
    const takeCount = Math.min(desiredPerRound, shuffled.length);
    return shuffled.slice(0, takeCount);
  };

  return {
    1: pickRoundSlice(1).map((item, idx) => ({
      ...item,
      v1Choices: shuffleArrayWithSeed(
        [item.word, ...(item.distractors || []).slice(0, 3)],
        `${seed}:v1c:${item.word}:${idx}`
      )
    })),
    2: pickRoundSlice(2),
    3: pickRoundSlice(3).map((item, idx) => decorateV3Question(item, idx, seed)),
    4: pickRoundSlice(4).map(item => decorateV4Question(item))
  };
}

export function buildPracticeRoundQueues({ rawVocab = DEFAULT_VOCAB_TEXT, roundSize = 4, selectedWords = [], seedStr = '' } = {}) {
  const seed = seedStr || `practice:${Date.now()}`;
  const fullVocabList = parseRawVocabText(rawVocab || DEFAULT_VOCAB_TEXT, seed);
  const selectedSet = new Set(
    (Array.isArray(selectedWords) ? selectedWords : []).map(w => String(w || '').trim().toUpperCase()).filter(Boolean)
  );
  const filtered = selectedSet.size > 0
    ? fullVocabList.filter(item => selectedSet.has(String(item.word || '').toUpperCase()))
    : fullVocabList;
  const effectivePool = filtered.length > 0 ? filtered : fullVocabList;
  if (effectivePool.length === 0) {
    return { 1: [], 2: [], 3: [], 4: [] };
  }
  const desiredPerRound = selectedSet.size > 0
    ? Math.min(200, effectivePool.length)
    : Math.max(1, Math.min(200, Number(roundSize) || effectivePool.length));
  const pickRoundSlice = (roundNum) => {
    const shuffled = shuffleArrayWithSeed(effectivePool, `${seed}:r${roundNum}`);
    const takeCount = Math.min(desiredPerRound, shuffled.length);
    return shuffled.slice(0, takeCount);
  };
  return {
    1: pickRoundSlice(1).map((item, idx) => ({
      ...item,
      v1Choices: shuffleArrayWithSeed(
        [item.word, ...(item.distractors || []).slice(0, 3)],
        `${seed}:v1c:${item.word}:${idx}`
      )
    })),
    2: pickRoundSlice(2),
    3: pickRoundSlice(3).map((item, idx) => decorateV3Question(item, idx, seed)),
    4: pickRoundSlice(4).map(item => decorateV4Question(item))
  };
}
