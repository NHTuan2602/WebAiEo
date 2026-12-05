// ==========================================
// KNIGHT & DRAGON 1v1 PVP ARENA ("ĐẤU TRƯỜNG 1 VS 1")
// Stealth Ranked Matchmaking Opponents (Zero NPC labels),
// Casual 1v1 Friend Rooms, 5s Wrong-Answer Freeze, & 2-2 Mysterious Entity Wheel
// ==========================================

import { KNIGHT_CHARACTER_SKINS } from './knightRpgData.js';

export const KNIGHT_PVP_LIVES_PER_ROUND = 3;
export const KNIGHT_PVP_FREEZE_MS = 5000;
export const KNIGHT_PVP_QUESTION_TIMEOUT_MS = 10000; // 10s không ai trả lời -> Thiên Phạt Sấm Sét -1 ❤️ cả 2!
export const KNIGHT_PVP_COUNTDOWN_STEP_MS = 720; // Đếm ngược 3 - 2 - 1 trước mỗi vòng
export const KNIGHT_PVP_SLOWMO_KO_MS = 1850; // Thời lượng hoạt ảnh kết liễu mỗi vòng
export const KNIGHT_PVP_TOTAL_ROUNDS = 4;
export const KNIGHT_PVP_READY_CHECK_SEC = 10;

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
    reputationRecoveryDateKey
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
