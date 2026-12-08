// ==========================================
// KNIGHT & DRAGON 1v1 PVP ARENA ("ĐẤU TRƯỜNG 1 VS 1")
// Stealth Ranked Matchmaking Opponents (Zero NPC labels),
// Casual 1v1 Friend Rooms, 3s Wrong-Answer Freeze, 6-Topic Ban-Pick & 2-2 Mysterious Entity Wheel
// ==========================================

import { KNIGHT_CHARACTER_SKINS } from './knightRpgData.js';

export const KNIGHT_PVP_LIVES_PER_ROUND = 3;
export const KNIGHT_PVP_FREEZE_MS = 3000;
export const KNIGHT_PVP_QUESTION_TIMEOUT_MS = 10000; // 10s không ai trả lời -> Thiên Phạt Sấm Sét -1 ❤️ cả 2!
export const KNIGHT_PVP_COUNTDOWN_STEP_MS = 720; // Đếm ngược 3 - 2 - 1 trước mỗi vòng
export const KNIGHT_PVP_SLOWMO_KO_MS = 1850; // Thời lượng hoạt ảnh kết liễu mỗi vòng
export const KNIGHT_PVP_TOTAL_ROUNDS = 4;
export const KNIGHT_PVP_WINS_TO_CLINCH = 3; // Đạt 3 điểm ở vòng 3 (3 - 0) tính thắng luôn không cần đấu vòng 4
export const KNIGHT_PVP_READY_CHECK_SEC = 10;

export function hasKnightPvpClinchedWin(p1RoundsWon = 0, p2RoundsWon = 0) {
  const p1 = Number(p1RoundsWon) || 0;
  const p2 = Number(p2RoundsWon) || 0;
  return Math.max(p1, p2) >= KNIGHT_PVP_WINS_TO_CLINCH && p1 !== p2;
}

// 6-Topic ZingSpeed-style Ban-Pick constants
export const KNIGHT_PVP_BAN_POOL_SIZE = 6;
export const KNIGHT_PVP_BAN_PHASE_SEC = 5;
export const KNIGHT_PVP_ROULETTE_SPIN_MS = 2800;
export const KNIGHT_PVP_TOPIC_REVEAL_SEC = 5;

// 1vs1 Reputation System (Uy tín)
export const KNIGHT_PVP_MAX_REPUTATION = 10;
export const KNIGHT_PVP_MIN_REPUTATION_TO_PLAY = 5;
export const KNIGHT_PVP_DAILY_RECOVERY_CAP = 5;

export const KNIGHT_PVP_RANK_TIERS = [
  {
    id: 'bronze',
    tierOrder: 0,
    minRp: 0,
    maxRp: 149,
    label: 'Đồng',
    shortLabel: 'Đồng',
    icon: '🥉',
    colorHex: '#cd7f32',
    glowColor: 'rgba(205, 127, 50, 0.45)',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-500/50',
    gradientClass: 'from-amber-700 via-orange-600 to-amber-800',
    winRp: 38,
    lossRp: 8,
    goldWin: 160
  },
  {
    id: 'silver',
    tierOrder: 1,
    minRp: 150,
    maxRp: 349,
    label: 'Bạc',
    shortLabel: 'Bạc',
    icon: '🥈',
    colorHex: '#94a3b8',
    glowColor: 'rgba(148, 163, 184, 0.45)',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-400/50',
    gradientClass: 'from-slate-400 via-slate-300 to-slate-500',
    winRp: 35,
    lossRp: 12,
    goldWin: 200
  },
  {
    id: 'gold',
    tierOrder: 2,
    minRp: 350,
    maxRp: 599,
    label: 'Vàng',
    shortLabel: 'Vàng',
    icon: '🥇',
    colorHex: '#eab308',
    glowColor: 'rgba(234, 179, 8, 0.5)',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/60',
    gradientClass: 'from-yellow-400 via-amber-400 to-amber-600',
    winRp: 32,
    lossRp: 14,
    goldWin: 240
  },
  {
    id: 'platinum',
    tierOrder: 3,
    minRp: 600,
    maxRp: 899,
    label: 'Bạch Kim',
    shortLabel: 'Bạch Kim',
    icon: '💠',
    colorHex: '#14b8a6',
    glowColor: 'rgba(20, 184, 166, 0.5)',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-400 dark:bg-teal-500/20 dark:text-teal-200 dark:border-teal-400/60',
    gradientClass: 'from-teal-400 via-cyan-400 to-emerald-500',
    winRp: 30,
    lossRp: 16,
    goldWin: 290
  },
  {
    id: 'diamond',
    tierOrder: 4,
    minRp: 900,
    maxRp: 1249,
    label: 'Kim Cương',
    shortLabel: 'Kim Cương',
    icon: '💎',
    colorHex: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.55)',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-400 dark:bg-sky-500/25 dark:text-sky-200 dark:border-sky-400/65',
    gradientClass: 'from-sky-400 via-indigo-500 to-cyan-400',
    winRp: 28,
    lossRp: 18,
    goldWin: 350
  },
  {
    id: 'master',
    tierOrder: 5,
    minRp: 1250,
    maxRp: 1649,
    label: 'Cao Thủ',
    shortLabel: 'Cao Thủ',
    icon: '🔥',
    colorHex: '#c084fc',
    glowColor: 'rgba(192, 132, 252, 0.6)',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-400 dark:bg-purple-500/25 dark:text-purple-200 dark:border-purple-400/70',
    gradientClass: 'from-purple-500 via-fuchsia-500 to-violet-600',
    winRp: 26,
    lossRp: 20,
    goldWin: 420
  },
  {
    id: 'challenger',
    tierOrder: 6,
    minRp: 1650,
    maxRp: Infinity,
    label: 'Thách Đấu',
    shortLabel: 'Thách Đấu',
    icon: '👑',
    colorHex: '#f43f5e',
    glowColor: 'rgba(244, 63, 94, 0.65)',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-400 dark:bg-gradient-to-r dark:from-rose-600/35 dark:to-amber-500/35 dark:text-amber-100 dark:border-amber-400/80',
    gradientClass: 'from-rose-500 via-amber-400 to-red-600',
    winRp: 24,
    lossRp: 22,
    goldWin: 520
  }
];

export function getKnightPvpRankTier(rp = 0) {
  const cleanRp = Math.max(0, Math.floor(Number(rp) || 0));
  for (let i = KNIGHT_PVP_RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (cleanRp >= KNIGHT_PVP_RANK_TIERS[i].minRp) {
      return KNIGHT_PVP_RANK_TIERS[i];
    }
  }
  return KNIGHT_PVP_RANK_TIERS[0];
}

export function getKnightPvpRankProgress(rp = 0) {
  const cleanRp = Math.max(0, Math.floor(Number(rp) || 0));
  const currentTier = getKnightPvpRankTier(cleanRp);
  const idx = KNIGHT_PVP_RANK_TIERS.findIndex(t => t.id === currentTier.id);
  const nextTier = idx >= 0 && idx + 1 < KNIGHT_PVP_RANK_TIERS.length ? KNIGHT_PVP_RANK_TIERS[idx + 1] : null;
  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      progressPct: 100,
      rpToNext: 0
    };
  }
  const span = Math.max(1, nextTier.minRp - currentTier.minRp);
  const gained = Math.max(0, cleanRp - currentTier.minRp);
  return {
    currentTier,
    nextTier,
    progressPct: Math.min(100, Math.round((gained / span) * 100)),
    rpToNext: Math.max(0, nextTier.minRp - cleanRp)
  };
}

// Stealth scaling opponents: realistic student/player names across all 7 Rank tiers, ZERO "NPC" clues anywhere!
export const KNIGHT_PVP_NPCS = [
  {
    id: 'duel_minh_khoi',
    name: 'Minh Khôi',
    tierId: 'bronze',
    minRp: 0,
    rpDisplay: 75,
    skinId: 'knight_arthur',
    weaponId: '',
    titleLabel: '🥉 Hạng Đồng',
    minDelayMs: 6200,
    maxDelayMs: 9500,
    accuracy: 0.60,
    typingCps: 1.9
  },
  {
    id: 'duel_bao_ngoc',
    name: 'Bảo Ngọc',
    tierId: 'bronze',
    minRp: 0,
    rpDisplay: 125,
    skinId: 'crying_banana_cat',
    weaponId: '',
    titleLabel: '🥉 Hạng Đồng',
    minDelayMs: 5600,
    maxDelayMs: 8700,
    accuracy: 0.64,
    typingCps: 2.2
  },
  {
    id: 'duel_hoang_nam',
    name: 'Hoàng Nam',
    tierId: 'silver',
    minRp: 150,
    rpDisplay: 240,
    skinId: 'cheems_bonk',
    weaponId: '',
    titleLabel: '🥈 Hạng Bạc',
    minDelayMs: 4700,
    maxDelayMs: 7400,
    accuracy: 0.70,
    typingCps: 2.7
  },
  {
    id: 'duel_phuong_thao',
    name: 'Phương Thảo',
    tierId: 'silver',
    minRp: 150,
    rpDisplay: 315,
    skinId: 'stonks_meme_man',
    weaponId: '',
    titleLabel: '🥈 Hạng Bạc',
    minDelayMs: 4300,
    maxDelayMs: 6800,
    accuracy: 0.74,
    typingCps: 3.1
  },
  {
    id: 'duel_gia_huy',
    name: 'Gia Huy',
    tierId: 'gold',
    minRp: 350,
    rpDisplay: 465,
    skinId: 'pepe_wizard',
    weaponId: '',
    titleLabel: '🥇 Hạng Vàng',
    minDelayMs: 3600,
    maxDelayMs: 5700,
    accuracy: 0.79,
    typingCps: 3.6
  },
  {
    id: 'duel_khanh_linh',
    name: 'Khánh Linh',
    tierId: 'gold',
    minRp: 350,
    rpDisplay: 550,
    skinId: 'buff_doge_titan',
    weaponId: '',
    titleLabel: '🥇 Hạng Vàng',
    minDelayMs: 3300,
    maxDelayMs: 5200,
    accuracy: 0.82,
    typingCps: 4.0
  },
  {
    id: 'duel_duc_anh',
    name: 'Đức Anh',
    tierId: 'platinum',
    minRp: 600,
    rpDisplay: 740,
    skinId: 'capybara_chill_minister',
    weaponId: '',
    titleLabel: '💠 Hạng Bạch Kim',
    minDelayMs: 2800,
    maxDelayMs: 4500,
    accuracy: 0.85,
    typingCps: 4.5
  },
  {
    id: 'duel_tuan_kiet',
    name: 'Tuấn Kiệt',
    tierId: 'diamond',
    minRp: 900,
    rpDisplay: 1050,
    skinId: 'pedro_spinning_raccoon',
    weaponId: '',
    titleLabel: '💎 Hạng Kim Cương',
    minDelayMs: 2400,
    maxDelayMs: 4000,
    accuracy: 0.89,
    typingCps: 5.1
  },
  {
    id: 'duel_thao_vy',
    name: 'Thảo Vy',
    tierId: 'master',
    minRp: 1250,
    rpDisplay: 1420,
    skinId: 'ultra_instinct_hamster',
    weaponId: '',
    titleLabel: '🔥 Hạng Cao Thủ',
    minDelayMs: 2050,
    maxDelayMs: 3500,
    accuracy: 0.92,
    typingCps: 5.8
  },
  {
    id: 'duel_quoc_anh',
    name: 'Quốc Anh',
    tierId: 'challenger',
    minRp: 1650,
    rpDisplay: 1790,
    skinId: 'gigachad_knight',
    weaponId: '',
    titleLabel: '👑 Hạng Thách Đấu',
    minDelayMs: 1800,
    maxDelayMs: 3100,
    accuracy: 0.94,
    typingCps: 6.3
  },
  {
    id: 'duel_hai_dang',
    name: 'Hải Đăng',
    tierId: 'challenger',
    minRp: 1650,
    rpDisplay: 1960,
    skinId: 'patrick_sigma_suit',
    weaponId: '',
    titleLabel: '👑 Hạng Thách Đấu',
    minDelayMs: 1720,
    maxDelayMs: 2900,
    accuracy: 0.95,
    typingCps: 6.6
  }
];

export function pickScaledNpcForRp(playerRp = 0, seedNum = Date.now()) {
  const tier = getKnightPvpRankTier(playerRp);
  const sameTier = KNIGHT_PVP_NPCS.filter(n => n.tierId === tier.id);
  const pool = sameTier.length > 0 ? sameTier : KNIGHT_PVP_NPCS.slice(0, 2);
  const idx = Math.abs(Math.floor(Number(seedNum) || 0)) % pool.length;
  const chosen = pool[idx];
  const skin =
    KNIGHT_CHARACTER_SKINS.find(s => s.id === chosen.skinId) ||
    KNIGHT_CHARACTER_SKINS[0];
  return {
    ...chosen,
    isNpc: true,
    skin,
    weapon: null,
    tierMeta: getKnightPvpRankTier(chosen.rpDisplay)
  };
}

// 4-Sector Wheel of Fate spun by a Mysterious Entity when tied 2 - 2 after Round 4 (Zero Secret Boss Spoilers!)
export const DEMON_KING_ROULETTE_SECTORS = [
  {
    id: 'sector_r1',
    roundType: 1,
    shortLabel: 'Khiên Nghĩa',
    title: 'Trắc Nghiệm Nghĩa Thần Tốc',
    desc: 'Chọn đúng nghĩa trước đối phương để chém -1 ❤️ • Sai đóng băng 5s',
    color: '#e11d48'
  },
  {
    id: 'sector_r2',
    roundType: 2,
    shortLabel: 'Phá Giáp',
    title: 'Gõ Ký Tự Tốc Độ',
    desc: 'Gõ hoàn tất từ vựng trước để chém -1 ❤️ • Gõ sai đóng băng 5s',
    color: '#d97706'
  },
  {
    id: 'sector_r3',
    roundType: 3,
    shortLabel: 'Phản Xạ Từ',
    title: 'Đồng Nghĩa & Trái Nghĩa',
    desc: 'Chọn nhanh đáp án Đồng / Trái nghĩa chuẩn xác để đoạt mạng!',
    color: '#7c3aed'
  },
  {
    id: 'sector_r4',
    roundType: 4,
    shortLabel: 'Cụm Từ',
    title: 'Điền Cụm Từ Học Thuật',
    desc: 'Điền chuẩn cụm Collocation vào câu để tung đòn kết liễu cuối cùng!',
    color: '#0284c7'
  }
];

export function hashDeterministicSeed(str = '') {
  const s = String(str || 'pvp_seed');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickDemonRouletteSector(seedStr = '') {
  const h = hashDeterministicSeed(`demon_wheel:${seedStr}`);
  const idx = h % DEMON_KING_ROULETTE_SECTORS.length;
  return {
    sectorIndex: idx,
    sector: DEMON_KING_ROULETTE_SECTORS[idx]
  };
}

const VN_QUARTER_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const VN_QUARTER_RANGE_LABELS = ['T1 – T3', 'T4 – T6', 'T7 – T9', 'T10 – T12'];

/**
 * Returns the current quarterly season in Vietnam time (UTC+7):
 * 4 quarters per year:
 * - Q1: Jan 1 – Mar 31 (resets Apr 1 00:00 VN)
 * - Q2: Apr 1 – Jun 30 (resets Jul 1 00:00 VN)
 * - Q3: Jul 1 – Sep 30 (resets Oct 1 00:00 VN)
 * - Q4: Oct 1 – Dec 31 (resets Jan 1 00:00 VN)
 */
export function getVietnamQuarterSeasonState(nowMs = Date.now()) {
  const safeNow = Number(nowMs) || Date.now();
  const vnDate = new Date(safeNow + VN_QUARTER_UTC_OFFSET_MS);
  const year = vnDate.getUTCFullYear();
  const monthIdx = vnDate.getUTCMonth(); // 0..11
  const quarter = Math.floor(monthIdx / 3) + 1; // 1..4
  const startMonthIdx = (quarter - 1) * 3;
  const endMonthIdx = startMonthIdx + 3; // 3, 6, 9, or 12 (Jan 1 next year)

  const seasonStartVnMs = Date.UTC(year, startMonthIdx, 1, 0, 0, 0, 0);
  const nextResetVnMs = Date.UTC(year, endMonthIdx, 1, 0, 0, 0, 0);
  const seasonStartMs = seasonStartVnMs - VN_QUARTER_UTC_OFFSET_MS;
  const nextResetMs = nextResetVnMs - VN_QUARTER_UTC_OFFSET_MS;

  const nextYear = quarter === 4 ? year + 1 : year;
  const nextMonth = quarter === 4 ? 1 : endMonthIdx + 1;
  const nextResetDateText = `01/${String(nextMonth).padStart(2, '0')}/${nextYear}`;

  const remainingMs = Math.max(1000, nextResetMs - safeNow);
  const totalHours = Math.floor(remainingMs / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  return {
    year,
    quarter,
    seasonKey: `${year}-Q${quarter}`,
    seasonLabel: `Quý ${quarter}/${year}`,
    seasonRangeText: VN_QUARTER_RANGE_LABELS[quarter - 1],
    seasonStartMs,
    nextResetMs,
    nextResetDateText,
    remainingMs,
    countdownText: `${days} ngày ${hours} giờ`
  };
}

export function normalizeKnightPvpProfile(raw = {}) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rp = Math.max(0, Math.min(99999, Math.floor(Number(obj.rp) || 0)));
  const peakRp = Math.max(rp, Math.min(99999, Math.floor(Number(obj.peakRp) || 0)));
  const wins = Math.max(0, Math.min(99999, Math.floor(Number(obj.wins) || 0)));
  const losses = Math.max(0, Math.min(99999, Math.floor(Number(obj.losses) || 0)));
  const winStreak = Math.max(0, Math.min(9999, Math.floor(Number(obj.winStreak) || 0)));
  const bestWinStreak = Math.max(winStreak, Math.min(9999, Math.floor(Number(obj.bestWinStreak) || 0)));
  const demonTiebreakerWins = Math.max(0, Math.min(9999, Math.floor(Number(obj.demonTiebreakerWins) || 0)));
  const matchesPlayed = Math.max(wins + losses, Math.min(99999, Math.floor(Number(obj.matchesPlayed) || 0)));
  const hasExplicitRep = obj.reputation !== undefined && obj.reputation !== null && obj.reputation !== '';
  const parsedRep = Number(obj.reputation);
  const reputation =
    hasExplicitRep && Number.isFinite(parsedRep)
      ? Math.max(0, Math.min(KNIGHT_PVP_MAX_REPUTATION, Math.floor(parsedRep)))
      : KNIGHT_PVP_MAX_REPUTATION;
  const reputationRecoveredToday = Math.max(
    0,
    Math.min(KNIGHT_PVP_DAILY_RECOVERY_CAP, Math.floor(Number(obj.reputationRecoveredToday) || 0))
  );
  const rawDateKey = String(obj.reputationRecoveryDateKey || '').trim();
  const reputationRecoveryDateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey) ? rawDateKey : '';
  const rawSeasonKey = String(obj.seasonKey || '').trim();
  const seasonKey = /^\d{4}-Q[1-4]$/.test(rawSeasonKey) ? rawSeasonKey : '';
  return {
    rp,
    peakRp,
    wins,
    losses,
    winStreak,
    bestWinStreak,
    demonTiebreakerWins,
    matchesPlayed,
    reputation,
    reputationRecoveredToday,
    reputationRecoveryDateKey,
    ...(seasonKey ? { seasonKey } : {})
  };
}

export function getEffectiveDailyReputationRecovered(pvpProfile = {}, vnDateKey = '') {
  const norm = normalizeKnightPvpProfile(pvpProfile);
  if (!vnDateKey || norm.reputationRecoveryDateKey !== vnDateKey) return 0;
  return norm.reputationRecoveredToday;
}

/**
 * Deducts -1 reputation ONLY when forfeiting/leaving an active PLAYING 1vs1 match.
 */
export function applyPvpForfeitReputationPenalty(pvpProfile = {}) {
  const prev = normalizeKnightPvpProfile(pvpProfile);
  const nextRep = Math.max(0, prev.reputation - 1);
  const delta = nextRep - prev.reputation;
  return {
    prevReputation: prev.reputation,
    nextReputation: nextRep,
    delta,
    nextProfile: {
      ...prev,
      reputation: nextRep
    }
  };
}

/**
 * Restores +1 reputation after completing 1 Chinh Chiến match (capped at +5/day VN UTC+7, max 10).
 */
export function applyCampaignReputationRecovery(pvpProfile = {}, vnDateKey = '') {
  const prev = normalizeKnightPvpProfile(pvpProfile);
  const cleanDateKey = /^\d{4}-\d{2}-\d{2}$/.test(String(vnDateKey || '').trim())
    ? String(vnDateKey).trim()
    : new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const usedToday = prev.reputationRecoveryDateKey === cleanDateKey ? prev.reputationRecoveredToday : 0;

  if (prev.reputation >= KNIGHT_PVP_MAX_REPUTATION || usedToday >= KNIGHT_PVP_DAILY_RECOVERY_CAP) {
    return {
      recovered: 0,
      prevReputation: prev.reputation,
      nextReputation: prev.reputation,
      recoveredToday: usedToday,
      nextProfile: {
        ...prev,
        reputationRecoveredToday: usedToday,
        reputationRecoveryDateKey: cleanDateKey
      }
    };
  }

  const nextRep = Math.min(KNIGHT_PVP_MAX_REPUTATION, prev.reputation + 1);
  const nextUsed = Math.min(KNIGHT_PVP_DAILY_RECOVERY_CAP, usedToday + 1);
  return {
    recovered: nextRep - prev.reputation,
    prevReputation: prev.reputation,
    nextReputation: nextRep,
    recoveredToday: nextUsed,
    nextProfile: {
      ...prev,
      reputation: nextRep,
      reputationRecoveredToday: nextUsed,
      reputationRecoveryDateKey: cleanDateKey
    }
  };
}

// ==========================================
// 6-TOPIC ZINGSPEED-STYLE BAN-PICK ENGINE
// ==========================================
function hashPvpTopicSeed(str = '') {
  const s = String(str || 'pvp');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function deterministicPickFromList(items = [], count = 6, seedStr = '') {
  const arr = [...items];
  let state = hashPvpTopicSeed(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr.slice(0, Math.min(count, arr.length));
}

/**
 * Builds the full catalog of active vocabulary topics available for 1vs1 random Ban-Pick.
 */
export function buildKnightPvpTopicCatalog({
  vocabPresets = {},
  customVocabTopics = [],
  hiddenPresetVocabKeys = []
} = {}) {
  const hiddenSet = new Set(
    (Array.isArray(hiddenPresetVocabKeys) ? hiddenPresetVocabKeys : []).map(k => String(k || '').trim())
  );
  const catalog = [{ id: 'core', label: 'IELTS Core Academic' }];
  const seen = new Set(['core']);

  Object.entries(vocabPresets || {}).forEach(([key, preset]) => {
    const cleanKey = String(key || '').trim();
    if (!cleanKey || seen.has(cleanKey) || hiddenSet.has(cleanKey)) return;
    const label = String(preset?.label || cleanKey).trim();
    if (!label) return;
    seen.add(cleanKey);
    catalog.push({ id: cleanKey, label });
  });

  (Array.isArray(customVocabTopics) ? customVocabTopics : []).forEach(topic => {
    const rawId = String(topic?.id || '').trim();
    const label = String(topic?.label || '').trim();
    const text = String(topic?.text || '').trim();
    if (!rawId || !label || !text) return;
    const fullId = rawId.startsWith('custom:') ? rawId : `custom:${rawId}`;
    if (seen.has(fullId)) return;
    seen.add(fullId);
    catalog.push({ id: fullId, label });
  });

  return catalog;
}

/**
 * Initializes the 6-topic random Ban-Pick draft state for a newly accepted 1vs1 match.
 */
export function createKnightPvpTopicDraft({
  catalog = [],
  seed = 'match',
  nowMs = Date.now(),
  isNpcOpponent = false,
  banPhaseMs = KNIGHT_PVP_BAN_PHASE_SEC * 1000,
  spinDurationMs = KNIGHT_PVP_ROULETTE_SPIN_MS,
  revealDurationMs = KNIGHT_PVP_TOPIC_REVEAL_SEC * 1000
} = {}) {
  const safeCatalog =
    Array.isArray(catalog) && catalog.length > 0
      ? catalog
      : [{ id: 'core', label: 'IELTS Core Academic' }];
  const pool = deterministicPickFromList(safeCatalog, KNIGHT_PVP_BAN_POOL_SIZE, `${seed}:ban_pool`).map(t => ({
    id: String(t.id),
    label: String(t.label || t.id)
  }));
  const hNpc = hashPvpTopicSeed(`${seed}:npc_ban_delay`);
  const npcDelayMs = Math.min(
    Math.max(200, Math.round(banPhaseMs * 0.65)),
    Math.round(Math.min(banPhaseMs * 0.25, 1100) + (hNpc % Math.max(100, Math.round(banPhaseMs * 0.35))))
  );

  return {
    pool,
    phase: 'BANNING',
    startedAtMs: nowMs,
    banDeadlineMs: nowMs + banPhaseMs,
    spinDurationMs,
    revealDurationMs,
    npcBanAtMs: isNpcOpponent ? nowMs + npcDelayMs : 0,
    p1BannedTopicId: null,
    p2BannedTopicId: null,
    p1Decided: false,
    p2Decided: false,
    remainingTopicIds: pool.map(t => t.id),
    selectedTopicId: '',
    selectedTopicLabel: '',
    spinStartedAtMs: 0,
    revealStartedAtMs: 0,
    battleStartsAtMs: 0
  };
}

/**
 * Advances a Topic Ban-Pick draft deterministically according to `nowMs`:
 * - BANNING -> SPINNING (when both decided OR 5s ban timer expires; undecided players auto-skip ban)
 * - SPINNING -> REVEAL (after ZingSpeed roulette spin finishes)
 * - REVEAL -> DONE (after 5s chosen-topic reveal finishes)
 */
export function resolveKnightPvpTopicDraftStep(
  draft,
  { seed = 'match', nowMs = Date.now(), isNpcOpponent = false } = {}
) {
  if (!draft || !Array.isArray(draft.pool) || draft.pool.length === 0) {
    return { draft, changed: false };
  }
  const next = { ...draft };
  let changed = false;

  if (next.phase === 'BANNING') {
    // Auto-execute NPC opponent's ban naturally during the 5s window (or immediately if P1 already banned)
    if (
      isNpcOpponent &&
      !next.p2Decided &&
      (nowMs >= (Number(next.npcBanAtMs) || 0) || next.p1Decided)
    ) {
      const h = hashPvpTopicSeed(`${seed}:npc_ban_pick`);
      const candidates = next.pool.filter(t => t.id !== next.p1BannedTopicId);
      const shouldSkip = h % 10 === 0 || candidates.length <= 1;
      next.p2BannedTopicId = shouldSkip ? '' : candidates[h % candidates.length].id;
      next.p2Decided = true;
      changed = true;
    }

    const deadlineReached = nowMs >= (Number(next.banDeadlineMs) || 0);
    if ((next.p1Decided && next.p2Decided) || deadlineReached) {
      // Any player who didn't ban within 5 seconds defaults to skipping ban ('')
      if (!next.p1Decided) {
        next.p1BannedTopicId = '';
        next.p1Decided = true;
      }
      if (!next.p2Decided) {
        next.p2BannedTopicId = '';
        next.p2Decided = true;
      }
      const bannedSet = new Set([next.p1BannedTopicId, next.p2BannedTopicId].filter(Boolean));
      const remaining = next.pool.filter(t => !bannedSet.has(t.id));
      const eligible = remaining.length > 0 ? remaining : next.pool;
      const pickHash = hashPvpTopicSeed(
        `${seed}:final_topic:${next.p1BannedTopicId || '_'}:${next.p2BannedTopicId || '_'}`
      );
      const winner = eligible[pickHash % eligible.length] || next.pool[0];
      const spinDur = Math.max(0, Number(next.spinDurationMs ?? KNIGHT_PVP_ROULETTE_SPIN_MS) || 0);
      const revealDur = Math.max(0, Number(next.revealDurationMs ?? KNIGHT_PVP_TOPIC_REVEAL_SEC * 1000) || 0);

      next.phase = spinDur > 0 ? 'SPINNING' : revealDur > 0 ? 'REVEAL' : 'DONE';
      next.remainingTopicIds = eligible.map(t => t.id);
      next.selectedTopicId = winner.id;
      next.selectedTopicLabel = winner.label;
      next.spinStartedAtMs = nowMs;
      next.revealStartedAtMs = nowMs + spinDur;
      next.battleStartsAtMs = nowMs + spinDur + revealDur;
      changed = true;
    }
  }

  if (next.phase === 'SPINNING' && nowMs >= (Number(next.revealStartedAtMs) || 0)) {
    next.phase = 'REVEAL';
    changed = true;
  }

  if ((next.phase === 'SPINNING' || next.phase === 'REVEAL') && nowMs >= (Number(next.battleStartsAtMs) || 0)) {
    next.phase = 'DONE';
    changed = true;
  }

  return { draft: next, changed };
}

/**
 * Records a player's 1-topic ban choice (or empty string to skip banning) during BANNING phase.
 */
export function applyKnightPvpBanChoice(
  draft,
  slotKey = 'p1',
  rawTopicId = '',
  { seed = 'match', nowMs = Date.now(), isNpcOpponent = false } = {}
) {
  if (!draft || draft.phase !== 'BANNING') {
    return { draft, changed: false };
  }
  const cleanSlot = slotKey === 'p2' ? 'p2' : 'p1';
  const oppSlot = cleanSlot === 'p1' ? 'p2' : 'p1';
  const decidedField = `${cleanSlot}Decided`;
  const banField = `${cleanSlot}BannedTopicId`;
  const oppBanField = `${oppSlot}BannedTopicId`;

  if (draft[decidedField]) {
    return resolveKnightPvpTopicDraftStep(draft, { seed, nowMs, isNpcOpponent });
  }

  const cleanTopicId = String(rawTopicId || '').trim();
  const next = { ...draft };

  if (!cleanTopicId) {
    next[banField] = '';
    next[decidedField] = true;
  } else {
    const existsInPool = Array.isArray(next.pool) && next.pool.some(t => t.id === cleanTopicId);
    if (!existsInPool || next[oppBanField] === cleanTopicId) {
      return { draft, changed: false };
    }
    next[banField] = cleanTopicId;
    next[decidedField] = true;
  }

  const stepped = resolveKnightPvpTopicDraftStep(next, { seed, nowMs, isNpcOpponent });
  return { draft: stepped.draft, changed: true };
}
