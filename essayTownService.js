// ==========================================
// ESSAYTOWN SERVER SERVICE
// - RBAC gate (403 for student/guest when essayTownStudentAccess === false)
// - Compact profile (< 2 KB/user), excluded from SSE scope=live
// - SHA-256 cached sentence grader (0-10 Xu) with AI + deterministic fallback
// - Anti-farm delta Xu cap (max 10 Xu cumulative per sentence)
// - Friend codes, NPC demo towns & daily visit rewards (+5 Xu/friend/day, max 5/day)
// - Server-authoritative Tournament lifecycle & idempotent prize payout
// ==========================================

import crypto from 'node:crypto';
import {
  createDefaultFactories,
  createDefaultHelpers,
  createDefaultPlotsForRegion,
  ESSAY_TOWN_AUTO_SELL_PRODUCTS,
  ESSAY_TOWN_CHAINS,
  ESSAY_TOWN_FACTORY_CONFIG,
  ESSAY_TOWN_HARVEST_REWARDS,
  ESSAY_TOWN_HELPERS,
  ESSAY_TOWN_HINT_COSTS,
  ESSAY_TOWN_MAX_VISIT_REWARDS_PER_DAY,
  ESSAY_TOWN_NPC_TOWNS,
  ESSAY_TOWN_PLOT_COSTS,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS,
  ESSAY_TOWN_REGION_ORDER,
  ESSAY_TOWN_REGIONS_META,
  ESSAY_TOWN_RESCUE_FAIL_THRESHOLD,
  ESSAY_TOWN_SEED_SHOP_COST,
  ESSAY_TOWN_SHOP_BOOSTERS,
  ESSAY_TOWN_STUDY_SPEEDUP_MS,
  ESSAY_TOWN_TOURNAMENT_MIN_AVG,
  ESSAY_TOWN_TUTORIAL_STEPS,
  ESSAY_TOWN_VISIT_REWARD_COINS,
  ESSAY_TOWN_WARDROBE,
  findChainById,
  getAllEssayTownSentenceMap,
  getDefaultEssayTownAvatar,
  getPlotGrowDurationMs
} from './src/constants/essayTownData.js';

const SENTENCE_MAP = getAllEssayTownSentenceMap();
const MAX_GRADE_CACHE_SIZE = 800;
const VIETNAMESE_DIACRITIC_RE = /[ăâđêôơưĂÂĐÊÔƠƯàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/;
const COMMON_TYPOS = {
  goverment: 'government',
  governmnet: 'government',
  enviroment: 'environment',
  enviromental: 'environmental',
  educaton: 'education',
  univercity: 'university',
  univesity: 'university',
  studens: 'students',
  studnet: 'student',
  tution: 'tuition',
  tutition: 'tuition',
  recieve: 'receive',
  beleive: 'believe',
  bussiness: 'business',
  succesful: 'successful',
  oportunity: 'opportunity',
  oppotunity: 'opportunity',
  seperate: 'separate',
  benifit: 'benefit',
  benifits: 'benefits',
  faciities: 'facilities',
  facilites: 'facilities',
  polition: 'pollution',
  poluttion: 'pollution',
  responsbility: 'responsibility',
  diffrent: 'different',
  importent: 'important',
  becausee: 'because',
  theres: "there's"
};

const ACADEMIC_MARKERS = [
  'although', 'however', 'furthermore', 'moreover', 'consequently', 'therefore', 'nevertheless',
  'in conclusion', 'on the one hand', 'on the other hand', 'as a result', 'in the long run',
  'ensure', 'enable', 'drive', 'boost', 'maintain', 'preserve', 'combine', 'adopt', 'tackle',
  'disadvantaged', 'potential', 'inequality', 'investment', 'scholarship', 'renewable',
  'sustainable', 'responsibility', 'coordination', 'afford', 'upgrade', 'revenue', 'burden',
  'significant', 'substantial', 'widely debated', 'outweigh', 'far greater', 'pose a'
];

const ALLOWED_TUTORIAL_TARGETS = new Set(['plot0', 'factory', 'truck', 'shop', 'translation', 'none']);
const CURRICULUM_STOP_WORDS = new Set([
  'that', 'this', 'with', 'from', 'they', 'them', 'their', 'have', 'been', 'were',
  'will', 'would', 'could', 'should', 'into', 'about', 'more', 'very', 'also',
  'some', 'many', 'most', 'such', 'than', 'then', 'when', 'where', 'which', 'while'
]);

function normalizeAnswerCompare(text = '') {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function sanitizeTutorialSteps(rawSteps) {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
    return ESSAY_TOWN_TUTORIAL_STEPS.map(s => ({ ...s }));
  }
  const cleaned = [];
  for (let i = 0; i < rawSteps.length && i < 10; i += 1) {
    const s = rawSteps[i];
    if (!s || typeof s !== 'object') continue;
    const title = String(s.title || '').trim().slice(0, 100);
    const desc = String(s.desc || '').trim().slice(0, 360);
    if (!title && !desc) continue;
    const rawZone = String(s.targetZone || 'none').trim();
    cleaned.push({
      id: String(s.id || `step_${i + 1}`).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || `step_${i + 1}`,
      badge: String(s.badge || `Bước ${cleaned.length + 1}`).trim().slice(0, 24) || `Bước ${cleaned.length + 1}`,
      title: title || `Bước ${cleaned.length + 1}`,
      desc,
      targetZone: ALLOWED_TUTORIAL_TARGETS.has(rawZone) ? rawZone : 'none'
    });
  }
  return cleaned.length > 0 ? cleaned : ESSAY_TOWN_TUTORIAL_STEPS.map(s => ({ ...s }));
}

function extractCurriculumKeywords(modelEn = '') {
  const tokens = String(modelEn || '').toLowerCase().match(/[a-z]{4,}/g) || [];
  return Array.from(new Set(tokens.filter(w => !CURRICULUM_STOP_WORDS.has(w)))).slice(0, 10);
}

function sanitizeCustomSentence(raw, chainId, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const vi = String(raw.vi || '').replace(/\s+/g, ' ').trim().slice(0, 320);
  const modelEn = String(raw.modelEn || '').replace(/\s+/g, ' ').trim().slice(0, 360);
  if (!vi || !modelEn) return null;

  const baseChain = findChainById(chainId);
  const meta = ESSAY_TOWN_REGIONS_META[chainId] || ESSAY_TOWN_REGIONS_META.tomato_education;
  const fallbackZone = baseChain?.sentences?.[0]?.buildingZone || `${String(chainId).split('_')[0]}_field`;
  const cleanId = String(raw.id || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32)
    || `${String(chainId).slice(0, 3)}_c${idx + 1}`;
  const rawKeywords = Array.isArray(raw.keywords)
    ? Array.from(new Set(raw.keywords.map(k => String(k || '').toLowerCase().trim()).filter(Boolean))).slice(0, 14)
    : [];
  const keywords = rawKeywords.length > 0 ? rawKeywords : extractCurriculumKeywords(modelEn);
  const vocabHint = String(raw.vocabHint || '').trim().slice(0, 240) || keywords.slice(0, 5).join(', ');
  const frameHint = String(raw.frameHint || '').trim().slice(0, 240)
    || `Subject + Verb + ${keywords.slice(0, 3).join(' / ')}...`;
  const section = String(raw.section || '').trim().slice(0, 40) || `Câu ${idx + 1}`;
  const actionLabel = String(raw.actionLabel || '').trim().slice(0, 60) || `Dịch câu #${idx + 1}`;
  const buildingZone = String(raw.buildingZone || '').trim().slice(0, 40) || fallbackZone;
  const rewardId = raw.productReward?.id && ESSAY_TOWN_PRODUCTS[raw.productReward.id]
    ? raw.productReward.id
    : meta.rawProductId;
  const rewardQty = Math.max(1, Math.min(5, Math.floor(Number(raw.productReward?.qty) || 1)));

  return {
    id: cleanId,
    order: idx + 1,
    section,
    buildingZone,
    actionLabel,
    vi,
    modelEn,
    keywords,
    vocabHint,
    frameHint,
    productReward: { id: rewardId, qty: rewardQty }
  };
}

function sanitizeCustomChainsMap(rawMap) {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
  const out = {};
  for (const chainId of ESSAY_TOWN_REGION_ORDER) {
    const arr = rawMap[chainId];
    if (!Array.isArray(arr) || arr.length === 0) continue;
    const seenIds = new Set();
    const cleaned = [];
    for (let i = 0; i < arr.length && cleaned.length < 24; i += 1) {
      const s = sanitizeCustomSentence(arr[i], chainId, cleaned.length);
      if (!s) continue;
      let uid = s.id;
      let suffix = 2;
      while (seenIds.has(uid)) {
        uid = `${s.id.slice(0, 26)}_${suffix++}`;
      }
      seenIds.add(uid);
      cleaned.push({ ...s, id: uid, order: cleaned.length + 1 });
    }
    if (cleaned.length > 0) out[chainId] = cleaned;
  }
  return out;
}

function parseBulkCurriculumLines(rawText = '', chainId = 'tomato_education', startIndex = 0) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  const out = [];
  for (let i = 0; i < lines.length && out.length < 24; i += 1) {
    const parts = lines[i].split('|').map(x => x.trim());
    const vi = parts[0] || '';
    const modelEn = parts[1] || '';
    const vocabHint = parts[2] || '';
    if (!vi || !modelEn) continue;
    const seq = startIndex + out.length + 1;
    const item = sanitizeCustomSentence(
      {
        id: `${String(chainId).slice(0, 3)}_c${seq}_${crypto.randomBytes(2).toString('hex')}`,
        section: `Câu ${seq}`,
        vi,
        modelEn,
        vocabHint
      },
      chainId,
      startIndex + out.length
    );
    if (item) out.push(item);
  }
  return out;
}

export function getEffectiveEssayTownChains(store) {
  const customMap = store?.essayTownConfig?.customChains && typeof store.essayTownConfig.customChains === 'object'
    ? store.essayTownConfig.customChains
    : {};
  return ESSAY_TOWN_CHAINS.map(ch => {
    const custom = Array.isArray(customMap[ch.id]) && customMap[ch.id].length > 0 ? customMap[ch.id] : null;
    if (!custom) return { ...ch, isCustomized: false };
    return {
      ...ch,
      sentences: custom.map((s, idx) => ({ ...s, order: idx + 1, chainId: ch.id })),
      isCustomized: true
    };
  });
}

function findEffectiveEssayTownSentence(store, sentenceId) {
  const target = String(sentenceId || '').trim();
  if (!target) return null;
  const chains = getEffectiveEssayTownChains(store);
  for (const ch of chains) {
    const found = (ch.sentences || []).find(s => s.id === target);
    if (found) return { ...found, chainId: ch.id };
  }
  return SENTENCE_MAP.get(target) || null;
}

export function normalizeEssayTownConfig(raw = {}) {
  const cfg = {
    studentAccess: Boolean(raw?.studentAccess)
  };
  if (Array.isArray(raw?.tutorialSteps) && raw.tutorialSteps.length > 0) {
    cfg.tutorialSteps = sanitizeTutorialSteps(raw.tutorialSteps);
  }
  if (raw?.customChains && typeof raw.customChains === 'object' && !Array.isArray(raw.customChains)) {
    const cleaned = sanitizeCustomChainsMap(raw.customChains);
    if (Object.keys(cleaned).length > 0) {
      cfg.customChains = cleaned;
    }
  }
  return cfg;
}

export function getEssayTownStudentAccess(store) {
  return Boolean(store?.essayTownConfig?.studentAccess);
}

function getVietnamDateKeyLocal(nowMs = Date.now()) {
  const d = new Date(nowMs + 7 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function generateFriendCode(existingCodesSet) {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let code = 'ET-';
    for (let i = 0; i < 4; i += 1) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    if (!existingCodesSet.has(code) && code !== 'ET-DEMO1' && code !== 'ET-DEMO2') {
      return code;
    }
  }
  return `ET-${crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5)}`;
}

export function normalizeEssayTownProfile(raw = {}, username = '') {
  const defaultAvatar = getDefaultEssayTownAvatar();
  const rawAvatar = raw?.avatar && typeof raw.avatar === 'object' ? raw.avatar : {};
  const unlockedChains = Array.isArray(raw?.unlockedChains) && raw.unlockedChains.length > 0
    ? Array.from(new Set(['tomato_education', ...raw.unlockedChains.map(String)]))
    : ['tomato_education'];

  const invRaw = raw?.inventory && typeof raw.inventory === 'object' ? raw.inventory : {};
  const inventory = {};
  for (const pid of Object.keys(ESSAY_TOWN_PRODUCTS)) {
    inventory[pid] = Math.max(0, Math.floor(Number(invRaw[pid]) || 0));
  }

  const ownedItems = Array.isArray(raw?.ownedItems)
    ? Array.from(new Set(raw.ownedItems.map(String)))
    : [];

  const sentenceScores = {};
  if (raw?.sentenceScores && typeof raw.sentenceScores === 'object') {
    for (const [k, v] of Object.entries(raw.sentenceScores)) {
      const n = Math.max(0, Math.min(10, Math.round(Number(v) || 0)));
      if (k) sentenceScores[k] = n;
    }
  }

  const sentenceTexts = {};
  if (raw?.sentenceTexts && typeof raw.sentenceTexts === 'object') {
    for (const [k, v] of Object.entries(raw.sentenceTexts)) {
      if (k && typeof v === 'string') sentenceTexts[k] = v.slice(0, 320);
    }
  }

  const sentenceFails = {};
  if (raw?.sentenceFails && typeof raw.sentenceFails === 'object') {
    for (const [k, v] of Object.entries(raw.sentenceFails)) {
      const n = Math.max(0, Math.floor(Number(v) || 0));
      if (k && n > 0) sentenceFails[k] = n;
    }
  }

  const unlockedHints = {};
  if (raw?.unlockedHints && typeof raw.unlockedHints === 'object') {
    for (const [k, arr] of Object.entries(raw.unlockedHints)) {
      if (Array.isArray(arr)) {
        unlockedHints[k] = Array.from(new Set(arr.filter(x => x === 'vocab' || x === 'frame' || x === 'model')));
      }
    }
  }

  const normalizePlotList = (arr) => {
    const base = createDefaultPlotsForRegion();
    if (!Array.isArray(arr)) return base;
    return base.map((def, idx) => {
      const p = arr[idx];
      if (!p || typeof p !== 'object') return def;
      const state = ['empty', 'planted', 'growing'].includes(p.state) ? p.state : 'empty';
      return {
        index: idx,
        unlocked: idx === 0 ? true : Boolean(p.unlocked),
        state,
        plantedAtMs: Math.max(0, Number(p.plantedAtMs) || 0),
        readyAtMs: Math.max(0, Number(p.readyAtMs) || 0),
        durationMs: Math.max(0, Number(p.durationMs) || 0)
      };
    });
  };

  const rawPlots = raw?.plots && typeof raw.plots === 'object' ? raw.plots : {};
  const plots = {};
  for (const rid of ESSAY_TOWN_REGION_ORDER) {
    plots[rid] = normalizePlotList(rawPlots[rid]);
  }

  const defFactories = createDefaultFactories();
  const rawFactories = raw?.factories && typeof raw.factories === 'object' ? raw.factories : {};
  const factories = {};
  for (const fid of Object.keys(defFactories)) {
    const f = rawFactories[fid];
    if (!f || typeof f !== 'object') {
      factories[fid] = defFactories[fid];
    } else {
      const lvl = Math.max(1, Math.min(3, Math.floor(Number(f.level) || 1)));
      const state = f.state === 'processing' ? 'processing' : 'idle';
      factories[fid] = {
        level: lvl,
        state,
        startedAtMs: Math.max(0, Number(f.startedAtMs) || 0),
        readyAtMs: Math.max(0, Number(f.readyAtMs) || 0),
        durationMs: Math.max(0, Number(f.durationMs) || 0),
        pendingOutputQty: Math.max(0, Math.floor(Number(f.pendingOutputQty) || 0)),
        creditedCoins: Math.max(0, Math.floor(Number(f.creditedCoins) || 0)),
        totalBatchCoins: Math.max(0, Math.floor(Number(f.totalBatchCoins) || 0))
      };
    }
  }

  const defHelpers = createDefaultHelpers();
  const rawHelpers = raw?.helpers && typeof raw.helpers === 'object' ? raw.helpers : {};
  const helpers = {};
  for (const hid of Object.keys(defHelpers)) {
    const hCfg = ESSAY_TOWN_HELPERS[hid];
    const maxLvl = hCfg ? hCfg.levels.length : 0;
    const h = rawHelpers[hid];
    helpers[hid] = {
      level: Math.max(0, Math.min(maxLvl, Math.floor(Number(h?.level) || 0))),
      enabled: typeof h?.enabled === 'boolean' ? h.enabled : true
    };
  }

  const rawSeeds = raw?.seeds && typeof raw.seeds === 'object' ? raw.seeds : {};
  const hasLegacyProgress = Object.keys(sentenceScores).length > 0 || (Number(raw?.totalCoinsEarned) || 0) > 0;
  const onboardingDone = typeof raw?.onboardingDone === 'boolean' ? raw.onboardingDone : hasLegacyProgress;
  const tutorialStep = Number.isFinite(Number(raw?.tutorialStep))
    ? Math.max(0, Math.min(5, Math.floor(Number(raw.tutorialStep))))
    : (onboardingDone && hasLegacyProgress ? 5 : 0);

  const seeds = {};
  for (const rid of ESSAY_TOWN_REGION_ORDER) {
    const sk = ESSAY_TOWN_REGIONS_META[rid].seedKey;
    const defVal = sk === 'tomato' && hasLegacyProgress ? 1 : 0;
    seeds[sk] = Math.max(0, Math.floor(Number(rawSeeds[sk] ?? defVal) || 0));
  }

  const visitedTodayRaw = raw?.visitLog && typeof raw.visitLog === 'object' ? raw.visitLog : {};
  return {
    username: String(raw?.username || username || '').trim(),
    friendCode: String(raw?.friendCode || '').trim().toUpperCase(),
    coins: Math.max(0, Math.floor(Number(raw?.coins ?? 0) || 0)),
    totalCoinsEarned: Math.max(0, Math.floor(Number(raw?.totalCoinsEarned ?? 0) || 0)),
    onboardingDone,
    tutorialStep,
    seeds,
    totalHarvests: Math.max(0, Math.floor(Number(raw?.totalHarvests) || 0)),
    totalPlanted: Math.max(0, Math.floor(Number(raw?.totalPlanted ?? raw?.totalHarvests ?? 0) || 0)),
    regionLevelBonus: Math.max(0, Math.floor(Number(raw?.regionLevelBonus) || 0)),
    plots,
    factories,
    helpers,
    lastHelperTickMs: Math.max(0, Number(raw?.lastHelperTickMs) || 0),
    activeChainId: unlockedChains.includes(raw?.activeChainId) ? raw.activeChainId : unlockedChains[0],
    unlockedChains,
    inventory,
    avatar: {
      gender: rawAvatar.gender === 'male' ? 'male' : 'female',
      skin: String(rawAvatar.skin || defaultAvatar.skin),
      hairStyle: String(rawAvatar.hairStyle || defaultAvatar.hairStyle),
      hairColor: String(rawAvatar.hairColor || defaultAvatar.hairColor),
      outfit: String(rawAvatar.outfit || defaultAvatar.outfit),
      accessory: String(rawAvatar.accessory || defaultAvatar.accessory)
    },
    ownedItems,
    sentenceScores,
    sentenceTexts,
    sentenceFails,
    unlockedHints,
    friends: Array.isArray(raw?.friends)
      ? Array.from(new Set(raw.friends.map(x => String(x || '').trim().toUpperCase()).filter(Boolean)))
      : ['ET-DEMO1', 'ET-DEMO2'],
    visitLog: {
      dateKey: String(visitedTodayRaw.dateKey || ''),
      codes: Array.isArray(visitedTodayRaw.codes)
        ? Array.from(new Set(visitedTodayRaw.codes.map(x => String(x || '').toUpperCase())))
        : []
    },
    starsReceived: Math.max(0, Math.floor(Number(raw?.starsReceived) || 0)),
    updatedAtMs: Number(raw?.updatedAtMs) || 0
  };
}

function ensureStoreEssayTownFields(store) {
  if (!store.essayTownConfig || typeof store.essayTownConfig !== 'object') {
    store.essayTownConfig = { studentAccess: false };
  }
  if (!store.essayTownProfiles || typeof store.essayTownProfiles !== 'object') {
    store.essayTownProfiles = {};
  }
  if (!Array.isArray(store.essayTownTournaments)) {
    store.essayTownTournaments = [];
  }
  if (!(store._essayTownGradeCache instanceof Map)) {
    store._essayTownGradeCache = new Map();
  }
}

function collectAllFriendCodes(store) {
  const codes = new Set(['ET-DEMO1', 'ET-DEMO2']);
  for (const p of Object.values(store.essayTownProfiles || {})) {
    if (p?.friendCode) codes.add(String(p.friendCode).toUpperCase());
  }
  return codes;
}

export function ensureUserEssayTownProfile(store, username) {
  ensureStoreEssayTownFields(store);
  const key = String(username || '').trim();
  const existing = store.essayTownProfiles[key];
  if (existing && existing.friendCode) {
    const normalized = normalizeEssayTownProfile(existing, key);
    store.essayTownProfiles[key] = normalized;
    return normalized;
  }
  const codes = collectAllFriendCodes(store);
  const profile = normalizeEssayTownProfile(existing || {}, key);
  if (!profile.friendCode) profile.friendCode = generateFriendCode(codes);
  profile.updatedAtMs = Date.now();
  store.essayTownProfiles[key] = profile;
  return profile;
}

function computeRegionMastery(profile) {
  const out = {};
  for (const rid of ESSAY_TOWN_REGION_ORDER) {
    const meta = ESSAY_TOWN_REGIONS_META[rid];
    const plotList = profile.plots?.[rid] || [];
    const plotsUnlocked = plotList.filter(p => p?.unlocked).length;
    const facDetails = meta.factoryIds.map(fid => ({
      id: fid,
      name: ESSAY_TOWN_FACTORY_CONFIG[fid]?.name || fid,
      level: Number(profile.factories?.[fid]?.level || 1)
    }));
    const allFacMax = facDetails.every(f => f.level >= 3);
    out[rid] = {
      plotsUnlocked,
      plotsTotal: 4,
      factories: facDetails,
      maxFactoryLevel: 3,
      isMastered: plotsUnlocked >= 4 && allFacMax
    };
  }
  // Keep backwards-compatible flat fields for Regions 1 & 2
  out.tomato_education.juiceLevel = Number(profile.factories?.juice_factory?.level || 1);
  out.tomato_education.canLevel = Number(profile.factories?.can_factory?.level || 1);
  out.wheat_environment.bakeryLevel = Number(profile.factories?.bakery?.level || 1);
  return out;
}

function checkAndAutoUnlockNextRegion(profile) {
  const mastery = computeRegionMastery(profile);
  for (let i = 0; i < ESSAY_TOWN_REGION_ORDER.length - 1; i += 1) {
    const curId = ESSAY_TOWN_REGION_ORDER[i];
    const nextId = ESSAY_TOWN_REGION_ORDER[i + 1];
    if (
      profile.unlockedChains.includes(curId) &&
      mastery[curId]?.isMastered &&
      !profile.unlockedChains.includes(nextId)
    ) {
      const nextMeta = ESSAY_TOWN_REGIONS_META[nextId];
      profile.unlockedChains = [...profile.unlockedChains, nextId];
      profile.activeChainId = nextId;
      profile.regionLevelBonus = (profile.regionLevelBonus || 0) + 1;
      profile.coins += ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS;
      profile.totalCoinsEarned += ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS;
      profile.seeds[nextMeta.seedKey] = (profile.seeds[nextMeta.seedKey] || 0) + 2;
      return {
        id: nextId,
        title: nextMeta.title,
        rewardCoins: ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS,
        bonusSeeds: 2,
        seedKey: nextMeta.seedKey
      };
    }
  }
  return null;
}

const DOWNSTREAM_FACTORY_INPUTS = new Set(Object.values(ESSAY_TOWN_FACTORY_CONFIG).map(c => c.inputId));

function computeFinalFactoryBatchPayout(profile, fid, fac) {
  const cfg = ESSAY_TOWN_FACTORY_CONFIG[fid];
  if (!cfg) return { qty: 0, bonusCoins: 0, sellCoins: 0, total: 0, productLabel: '', isFinal: false };
  const isFinal = !DOWNSTREAM_FACTORY_INPUTS.has(cfg.outputId);
  const lvlCfg = cfg.levels.find(l => l.level === fac?.level) || cfg.levels[0];
  const facCoinMult = Number(ESSAY_TOWN_REGIONS_META[cfg.regionId]?.factoryCoinMult || 1);
  const qty = Math.max(1, fac?.pendingOutputQty || lvlCfg.outputQty);
  const bonusCoins = Math.round(lvlCfg.bonusCoins * facCoinMult);
  const prod = ESSAY_TOWN_PRODUCTS[cfg.outputId];
  const productLabel = prod?.label || cfg.outputId;
  if (!isFinal) {
    return { qty, bonusCoins, sellCoins: 0, total: bonusCoins, productLabel, isFinal: false };
  }
  const seller = profile?.helpers?.auto_seller;
  const sellerLvlCfg = seller && seller.level >= 1 && seller.enabled
    ? (ESSAY_TOWN_HELPERS.auto_seller.levels.find(l => l.level === seller.level) || ESSAY_TOWN_HELPERS.auto_seller.levels[0])
    : null;
  const sellerMult = sellerLvlCfg ? (1 + Number(sellerLvlCfg.priceBonusPct || 0) / 100) : 1;
  const sellPrice = Number(prod?.sellPrice || 0);
  const sellCoins = Math.round(qty * sellPrice * sellerMult);
  return { qty, bonusCoins, sellCoins, total: bonusCoins + sellCoins, productLabel, isFinal: true };
}

function settleInFlightStreamingCoins(profile, nowMs = Date.now()) {
  let settledCoins = 0;
  if (!profile || typeof profile !== 'object') return 0;
  for (const [fid, cfg] of Object.entries(ESSAY_TOWN_FACTORY_CONFIG)) {
    if (!cfg || !(profile.unlockedChains || []).includes(cfg.regionId)) continue;
    const fac = profile.factories?.[fid];
    if (!fac || fac.state !== 'processing') continue;
    if (DOWNSTREAM_FACTORY_INPUTS.has(cfg.outputId)) continue;
    if ((fac.readyAtMs || 0) <= nowMs) continue;
    const calc = computeFinalFactoryBatchPayout(profile, fid, fac);
    const batchTotal = fac.totalBatchCoins > 0 ? fac.totalBatchCoins : calc.total;
    if (fac.totalBatchCoins <= 0) fac.totalBatchCoins = batchTotal;
    const duration = Math.max(1000, Number(fac.durationMs) || 15000);
    const elapsed = Math.max(0, nowMs - (Number(fac.startedAtMs) || 0));
    const frac = Math.min(0.94, elapsed / duration);
    const targetCredited = Math.min(Math.max(0, batchTotal - 1), Math.floor(batchTotal * frac));
    const already = Math.max(0, Math.floor(Number(fac.creditedCoins) || 0));
    const delta = targetCredited - already;
    if (delta >= 1) {
      profile.coins += delta;
      profile.totalCoinsEarned += delta;
      fac.creditedCoins = already + delta;
      settledCoins += delta;
    }
  }
  return settledCoins;
}

function runAfkHelpersCatchup(profile, nowMs = Date.now()) {
  const summary = {
    harvested: 0,
    planted: 0,
    watered: 0,
    refundedSeeds: 0,
    factoryCollected: 0,
    factoryStarted: 0,
    soldQty: 0,
    coinsEarned: 0
  };
  let mutated = false;
  const helpers = profile?.helpers || {};
  const unlockedRegions = Array.isArray(profile?.unlockedChains) ? profile.unlockedChains : ['tomato_education'];
  const elapsedOfflineMs = Math.max(0, nowMs - (Number(profile?.lastHelperTickMs) || 0));
  const isOfflineCatchup = elapsedOfflineMs > 30000;

  // 1. Auto-Harvester (tier batchLimit, bonusYield, coinBonusPct + regional harvestCoinMult)
  const harvester = helpers.auto_harvester;
  if (harvester && harvester.level >= 1 && harvester.enabled) {
    const hCfg = ESSAY_TOWN_HELPERS.auto_harvester.levels.find(l => l.level === harvester.level) || ESSAY_TOWN_HELPERS.auto_harvester.levels[0];
    const hBatch = isOfflineCatchup ? 4 : (hCfg.batchLimit || 1);
    const hBonusYield = Number(hCfg.bonusYield || 0);
    const hCoinMult = 1 + (Number(hCfg.coinBonusPct || 0) / 100);
    for (const regionId of unlockedRegions) {
      const plotList = profile.plots?.[regionId];
      const meta = ESSAY_TOWN_REGIONS_META[regionId];
      if (!Array.isArray(plotList)) continue;
      const reward = ESSAY_TOWN_HARVEST_REWARDS[regionId] || ESSAY_TOWN_HARVEST_REWARDS.tomato_education;
      const regCoinMult = Number(meta?.harvestCoinMult || 1);
      let harvestedHere = 0;
      for (const plot of plotList) {
        if (harvestedHere >= hBatch) break;
        if (plot && plot.unlocked && plot.state === 'growing' && (plot.readyAtMs || 0) <= nowMs) {
          const totalQty = reward.qty + hBonusYield;
          const totalCoins = Math.round(reward.bonusCoins * hCoinMult * regCoinMult);
          plot.state = 'empty';
          plot.plantedAtMs = 0;
          plot.readyAtMs = 0;
          plot.durationMs = 0;
          profile.inventory[reward.productId] = (profile.inventory[reward.productId] || 0) + totalQty;
          profile.coins += totalCoins;
          profile.totalCoinsEarned += totalCoins;
          profile.totalHarvests = (profile.totalHarvests || 0) + 1;
          profile.tutorialStep = 5;
          summary.harvested += 1;
          summary.coinsEarned += totalCoins;
          harvestedHere += 1;
          mutated = true;
        }
      }
    }
  }

  // 2. Auto-Chef (speedReductionPct, bonusOutput, coinBonusPct + regional factoryCoinMult)
  const chef = helpers.auto_chef;
  if (chef && chef.level >= 1 && chef.enabled) {
    const cCfg = ESSAY_TOWN_HELPERS.auto_chef.levels.find(l => l.level === chef.level) || ESSAY_TOWN_HELPERS.auto_chef.levels[0];
    const cSpeedMult = 1 - (Number(cCfg.speedReductionPct || 0) / 100);
    const cBonusOut = Number(cCfg.bonusOutput || 0);
    const cCoinMult = 1 + (Number(cCfg.coinBonusPct || 0) / 100);
    for (const [fid, cfg] of Object.entries(ESSAY_TOWN_FACTORY_CONFIG)) {
      if (!unlockedRegions.includes(cfg.regionId)) continue;
      const fac = profile.factories?.[fid];
      if (!fac) continue;
      if (fac.state === 'processing' && (fac.readyAtMs || 0) <= nowMs) {
        const lvlCfg = cfg.levels.find(l => l.level === fac.level) || cfg.levels[0];
        const regFacMult = Number(ESSAY_TOWN_REGIONS_META[cfg.regionId]?.factoryCoinMult || 1);
        const alreadyCredited = Math.max(0, Math.floor(Number(fac.creditedCoins) || 0));
        if (!DOWNSTREAM_FACTORY_INPUTS.has(cfg.outputId) && alreadyCredited > 0) {
          const calc = computeFinalFactoryBatchPayout(profile, fid, fac);
          const batchTotal = Math.max(alreadyCredited, Number(fac.totalBatchCoins) || calc.total);
          const remaining = Math.max(0, batchTotal - alreadyCredited);
          profile.coins += remaining;
          profile.totalCoinsEarned += remaining;
          fac.state = 'idle';
          fac.startedAtMs = 0;
          fac.readyAtMs = 0;
          fac.durationMs = 0;
          fac.pendingOutputQty = 0;
          fac.creditedCoins = 0;
          fac.totalBatchCoins = 0;
          summary.factoryCollected += 1;
          summary.coinsEarned += remaining;
          mutated = true;
        } else {
          const qty = Math.max(1, fac.pendingOutputQty || lvlCfg.outputQty) + cBonusOut;
          const coins = Math.round(lvlCfg.bonusCoins * cCoinMult * regFacMult);
          profile.inventory[cfg.outputId] = (profile.inventory[cfg.outputId] || 0) + qty;
          profile.coins += coins;
          profile.totalCoinsEarned += coins;
          fac.state = 'idle';
          fac.startedAtMs = 0;
          fac.readyAtMs = 0;
          fac.durationMs = 0;
          fac.pendingOutputQty = 0;
          fac.creditedCoins = 0;
          fac.totalBatchCoins = 0;
          summary.factoryCollected += 1;
          summary.coinsEarned += coins;
          mutated = true;
        }
      }
    }
    for (const [fid, cfg] of Object.entries(ESSAY_TOWN_FACTORY_CONFIG)) {
      if (!unlockedRegions.includes(cfg.regionId)) continue;
      const fac = profile.factories?.[fid];
      if (!fac || fac.state !== 'idle') continue;
      const haveInput = Number(profile.inventory[cfg.inputId] || 0);
      if (haveInput >= 1) {
        const lvlCfg = cfg.levels.find(l => l.level === fac.level) || cfg.levels[0];
        const dur = Math.max(5000, Math.round(lvlCfg.durationMs * cSpeedMult));
        profile.inventory[cfg.inputId] = haveInput - 1;
        fac.state = 'processing';
        fac.startedAtMs = nowMs;
        fac.durationMs = dur;
        fac.readyAtMs = nowMs + dur;
        fac.pendingOutputQty = lvlCfg.outputQty;
        fac.creditedCoins = 0;
        fac.totalBatchCoins = DOWNSTREAM_FACTORY_INPUTS.has(cfg.outputId)
          ? 0
          : computeFinalFactoryBatchPayout(profile, fid, fac).total;
        summary.factoryStarted += 1;
        mutated = true;
      }
    }
  }

  // 3. Auto-Planter & Waterer (tier batchLimit, speedReductionPct, seedSaveEvery refund)
  const planter = helpers.auto_planter;
  if (planter && planter.level >= 1 && planter.enabled) {
    const pCfg = ESSAY_TOWN_HELPERS.auto_planter.levels.find(l => l.level === planter.level) || ESSAY_TOWN_HELPERS.auto_planter.levels[0];
    const pBatch = isOfflineCatchup ? 4 : (pCfg.batchLimit || 1);
    const pSpeedMult = 1 - (Number(pCfg.speedReductionPct || 0) / 100);
    const seedSaveEvery = Number(pCfg.seedSaveEvery || 0);
    for (const regionId of unlockedRegions) {
      const plotList = profile.plots?.[regionId];
      const meta = ESSAY_TOWN_REGIONS_META[regionId];
      if (!Array.isArray(plotList) || !meta) continue;
      const seedKey = meta.seedKey;
      let actionsHere = 0;
      for (const plot of plotList) {
        if (actionsHere >= pBatch) break;
        if (plot && plot.unlocked && plot.state === 'planted') {
          const rawDur = getPlotGrowDurationMs(profile.totalPlanted || 0, regionId);
          const dur = Math.max(10000, Math.round(rawDur * pSpeedMult));
          profile.totalPlanted = (profile.totalPlanted || 0) + 1;
          plot.state = 'growing';
          plot.plantedAtMs = nowMs;
          plot.durationMs = dur;
          plot.readyAtMs = nowMs + dur;
          summary.watered += 1;
          actionsHere += 1;
          mutated = true;
        }
      }
      for (const plot of plotList) {
        if (actionsHere >= pBatch) break;
        if (plot && plot.unlocked && plot.state === 'empty' && (profile.seeds[seedKey] || 0) >= 1) {
          profile.seeds[seedKey] -= 1;
          const rawDur = getPlotGrowDurationMs(profile.totalPlanted || 0, regionId);
          const dur = Math.max(10000, Math.round(rawDur * pSpeedMult));
          profile.totalPlanted = (profile.totalPlanted || 0) + 1;
          if (seedSaveEvery > 0 && profile.totalPlanted % seedSaveEvery === 0) {
            profile.seeds[seedKey] += 1;
            summary.refundedSeeds += 1;
          }
          plot.state = 'growing';
          plot.plantedAtMs = nowMs;
          plot.durationMs = dur;
          plot.readyAtMs = nowMs + dur;
          summary.planted += 1;
          summary.watered += 1;
          actionsHere += 1;
          mutated = true;
        }
      }
    }
  }

  // 4. Auto-Seller (tier keepBuffer & priceBonusPct)
  const seller = helpers.auto_seller;
  if (seller && seller.level >= 1 && seller.enabled) {
    const sCfg = ESSAY_TOWN_HELPERS.auto_seller.levels.find(l => l.level === seller.level) || ESSAY_TOWN_HELPERS.auto_seller.levels[0];
    const keepBuffer = Number.isFinite(Number(sCfg.keepBuffer)) ? Number(sCfg.keepBuffer) : 2;
    const bonusMult = 1 + (Number(sCfg.priceBonusPct || 0) / 100);
    for (const pid of ESSAY_TOWN_AUTO_SELL_PRODUCTS) {
      const prod = ESSAY_TOWN_PRODUCTS[pid];
      if (!prod) continue;
      const have = Number(profile.inventory[pid] || 0);
      if (have > keepBuffer) {
        const excess = have - keepBuffer;
        const earned = Math.round(excess * prod.sellPrice * bonusMult);
        profile.inventory[pid] = keepBuffer;
        profile.coins += earned;
        profile.totalCoinsEarned += earned;
        summary.soldQty += excess;
        summary.coinsEarned += earned;
        mutated = true;
      }
    }
  }

  if (mutated) {
    profile.lastHelperTickMs = nowMs;
    profile.updatedAtMs = nowMs;
  }
  return { mutated, summary };
}

function computeProfileStats(profile, chains = ESSAY_TOWN_CHAINS) {
  const scores = Object.values(profile.sentenceScores || {}).filter(n => typeof n === 'number' && n > 0);
  const avgScore = scores.length > 0
    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
    : 0;
  const buildingsBuilt = ['tomato_field'];
  if ((profile.sentenceScores?.t7 || 0) >= 1) buildingsBuilt.push('juice_factory');
  if ((profile.sentenceScores?.t10 || 0) >= 1) buildingsBuilt.push('can_factory');
  if ((profile.sentenceScores?.t12 || 0) >= 1) buildingsBuilt.push('delivery_truck');
  if (profile.unlockedChains.includes('wheat_environment')) buildingsBuilt.push('wheat_field');
  if ((profile.sentenceScores?.w4 || 0) >= 1) buildingsBuilt.push('bakery');

  const completedEssays = chains.filter(ch =>
    (ch.sentences || []).length > 0 && ch.sentences.every(s => (profile.sentenceScores?.[s.id] || 0) >= 1)
  ).length;
  const regionMastery = computeRegionMastery(profile);
  const upgradeSum = Math.max(0, (regionMastery.tomato_education.juiceLevel - 1) +
    (regionMastery.tomato_education.canLevel - 1) +
    (regionMastery.wheat_environment.bakeryLevel - 1));
  const townLevel = Math.max(
    1,
    1 +
      Math.floor(scores.length / 4) +
      Math.floor((profile.totalHarvests || 0) / 3) +
      Math.floor(upgradeSum / 2) +
      (profile.regionLevelBonus || 0) +
      completedEssays
  );
  const factoriesCount = 2 + (profile.unlockedChains.includes('wheat_environment') ? 1 : 0);
  return { avgScore, buildingsBuilt, completedEssays, townLevel, factoriesCount, regionMastery };
}

function buildPublicTownSnapshot(profile, displayName, isNpc = false) {
  const stats = computeProfileStats(profile);
  return {
    friendCode: profile.friendCode,
    username: profile.username,
    displayName,
    isNpc,
    townLevel: stats.townLevel,
    totalCoins: profile.coins,
    totalHarvests: profile.totalHarvests || 0,
    unlockedChains: profile.unlockedChains,
    avatar: profile.avatar,
    completedEssays: stats.completedEssays,
    buildingsBuilt: stats.buildingsBuilt,
    plots: profile.plots,
    factories: profile.factories,
    helpers: profile.helpers,
    regionMastery: stats.regionMastery,
    sentenceScores: profile.sentenceScores,
    sentenceTexts: profile.sentenceTexts,
    inventory: profile.inventory,
    avgScore: stats.avgScore,
    factoriesCount: stats.factoriesCount,
    starsReceived: profile.starsReceived || 0
  };
}

function resolveFriendByCode(store, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return null;
  const npc = ESSAY_TOWN_NPC_TOWNS.find(t => t.friendCode === code);
  if (npc) return { type: 'npc', town: npc };

  for (const [uname, p] of Object.entries(store.essayTownProfiles || {})) {
    if (String(p?.friendCode || '').toUpperCase() === code) {
      const userObj = store.users?.[uname];
      return {
        type: 'user',
        profile: normalizeEssayTownProfile(p, uname),
        displayName: userObj?.name || uname
      };
    }
  }
  return null;
}

function buildFriendsSummaryList(store, profile) {
  const out = [];
  for (const code of profile.friends || []) {
    const resolved = resolveFriendByCode(store, code);
    if (!resolved) continue;
    if (resolved.type === 'npc') {
      out.push({
        friendCode: resolved.town.friendCode,
        displayName: resolved.town.displayName,
        isNpc: true,
        townLevel: resolved.town.townLevel,
        factoriesCount: resolved.town.factoriesCount,
        totalCoins: resolved.town.totalCoins,
        avgScore: resolved.town.avgScore,
        completedEssays: resolved.town.completedEssays,
        avatar: resolved.town.avatar,
        visitedToday: profile.visitLog?.dateKey === getVietnamDateKeyLocal() &&
          (profile.visitLog?.codes || []).includes(code)
      });
    } else {
      const snap = buildPublicTownSnapshot(resolved.profile, resolved.displayName, false);
      out.push({
        friendCode: snap.friendCode,
        displayName: snap.displayName,
        isNpc: false,
        townLevel: snap.townLevel,
        factoriesCount: snap.factoriesCount,
        totalCoins: snap.totalCoins,
        avgScore: snap.avgScore,
        completedEssays: snap.completedEssays,
        avatar: snap.avatar,
        visitedToday: profile.visitLog?.dateKey === getVietnamDateKeyLocal() &&
          (profile.visitLog?.codes || []).includes(code)
      });
    }
  }
  return out;
}

/**
 * Deterministic 0-10 Xu IELTS sentence translation grader (used directly in unit tests
 * and as reliable zero-cost fallback when Gemini API key is absent or unavailable).
 */
export function gradeEssayTownSentenceDeterministic(sentence, userTextRaw = '') {
  const userText = String(userTextRaw || '').replace(/\s+/g, ' ').trim();
  if (!userText) {
    return {
      score: 0,
      passed: false,
      level: 'Chưa đạt',
      errors: ['Bạn chưa nhập câu dịch tiếng Anh.'],
      suggestionVi: 'Hãy đọc kỹ câu tiếng Việt và viết thành một câu tiếng Anh hoàn chỉnh.',
      modelEn: sentence?.modelEn || ''
    };
  }

  if (VIETNAMESE_DIACRITIC_RE.test(userText)) {
    return {
      score: 0,
      passed: false,
      level: 'Chưa đạt',
      errors: ['Phát hiện ký tự tiếng Việt trong câu trả lời.'],
      suggestionVi: 'Hãy dịch sang tiếng Anh hoàn chỉnh (không nhập tiếng Việt có dấu).',
      modelEn: sentence?.modelEn || ''
    };
  }

  const words = userText.toLowerCase().match(/[a-z']+/g) || [];
  if (words.length < 4) {
    return {
      score: 0,
      passed: false,
      level: 'Chưa đạt',
      errors: ['Câu quá ngắn (dưới 4 từ), chưa đủ ý câu gốc.'],
      suggestionVi: 'Cần viết câu đầy đủ chủ ngữ - vị ngữ bám sát câu tiếng Việt.',
      modelEn: sentence?.modelEn || ''
    };
  }

  // Gibberish check: majority of tokens lack vowels or repeat single chars
  const vowelWords = words.filter(w => /[aeiouy]/.test(w)).length;
  if (vowelWords / words.length < 0.55 || /(.)\1{4,}/.test(userText.toLowerCase())) {
    return {
      score: 0,
      passed: false,
      level: 'Chưa đạt',
      errors: ['Câu có dấu hiệu gõ bừa hoặc vô nghĩa.'],
      suggestionVi: 'Hãy viết câu tiếng Anh đúng nghĩa để vượt qua bước này.',
      modelEn: sentence?.modelEn || ''
    };
  }

  const lower = userText.toLowerCase();
  const keywords = Array.isArray(sentence?.keywords) ? sentence.keywords.map(k => String(k).toLowerCase()) : [];
  let matchedKw = 0;
  for (const kw of keywords) {
    if (lower.includes(kw)) {
      matchedKw += 1;
    } else if (kw.length >= 5 && lower.includes(kw.slice(0, kw.length - 1))) {
      matchedKw += 0.7;
    }
  }
  const kwRatio = keywords.length > 0 ? Math.min(1, matchedKw / Math.max(3, Math.ceil(keywords.length * 0.55))) : 0.6;

  // Completely off-topic check
  if (keywords.length > 0 && matchedKw < 1) {
    return {
      score: 0,
      passed: false,
      level: 'Chưa đạt',
      errors: ['Câu viết chưa khớp ý chính của câu tiếng Việt gốc.'],
      suggestionVi: 'Thử bấm nút Gợi ý từ vựng (15 Xu) để bám sát từ khóa chính.',
      modelEn: sentence?.modelEn || ''
    };
  }

  const errors = [];
  let penalty = 0;

  // Check common IELTS spelling typos
  for (const w of words) {
    if (COMMON_TYPOS[w]) {
      errors.push(`Chính tả: "${w}" -> nên viết "${COMMON_TYPOS[w]}".`);
      penalty += 1.4;
    }
  }

  // Grammar pattern checks
  if (/\b(?:should|can|could|will|would|must|may|might)\s+to\b/i.test(userText)) {
    errors.push('Ngữ pháp: Không dùng "to" sau động từ khuyết thiếu (should/can/will...).');
    penalty += 1.5;
  }
  if (/\b(student|government|university|people)\s+are\b/i.test(userText) && !/\bpeople\s+are\b/i.test(userText)) {
    errors.push('Hòa hợp chủ vị: Danh từ số ít cần dùng "is" hoặc thêm "-s" cho chủ ngữ.');
    penalty += 1.2;
  }
  if (/\b(students|governments|universities|people|individuals|citizens|factories|benefits)\s+is\b/i.test(userText)) {
    errors.push('Hòa hợp chủ vị: Chủ ngữ số nhiều cần dùng "are" thay vì "is".');
    penalty += 1.4;
  }
  if (/\bmore\s+(better|higher|lower|bigger|smaller|greater|easier|harder)\b/i.test(userText)) {
    errors.push('Ngữ pháp: Tránh so sánh kép (ví dụ: dùng "greater", không dùng "more greater").');
    penalty += 1.2;
  }
  if (/^[a-z]/.test(userText)) {
    errors.push('Hình thức: Nên viết hoa chữ cái đầu câu.');
    penalty += 0.5;
  }
  if (!/[.!?]$/.test(userText)) {
    errors.push('Hình thức: Thiếu dấu chấm kết thúc câu.');
    penalty += 0.5;
  }

  // Length adequacy vs model sentence
  const modelWords = String(sentence?.modelEn || '').split(/\s+/).filter(Boolean).length || 14;
  const lenRatio = words.length / modelWords;
  let lengthBonus = 0;
  if (lenRatio < 0.5) {
    errors.push('Độ đầy đủ: Câu còn thiếu nhiều ý so với câu gốc.');
    penalty += 2.2;
  } else if (lenRatio < 0.72) {
    penalty += 0.9;
  } else if (lenRatio >= 0.85 && lenRatio <= 1.35) {
    lengthBonus = 0.8;
  }

  // Academic / natural collocation bonus
  let academicHits = 0;
  for (const m of ACADEMIC_MARKERS) {
    if (lower.includes(m)) academicHits += 1;
  }
  const lexicalBonus = Math.min(2.0, academicHits * 0.65);

  // Exact/near-exact match to model sentence (with zero errors) scores 10
  const modelNorm = String(sentence?.modelEn || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const userNorm = lower.replace(/[^a-z0-9\s]/g, '').trim();
  let score;
  if (errors.length === 0 && userNorm === modelNorm) {
    score = 10;
  } else {
    const rawScore = 3.2 + kwRatio * 4.5 + lengthBonus + lexicalBonus - penalty;
    score = Math.max(1, Math.min(10, Math.round(rawScore)));
    if (errors.length >= 2 && score > 5) {
      score = Math.min(score, 5);
    } else if (errors.length === 1 && score > 8) {
      score = 8;
    }
  }

  let level = 'Cơ bản';
  let suggestionVi = 'Câu đã đúng ý nhưng cần sửa lỗi chính tả/ngữ pháp để kiếm thêm Xu.';
  if (score >= 9) {
    level = 'Band 8.0-9.0 (Rất hay)';
    suggestionVi = 'Diễn đạt tự nhiên, chính xác, collocation tốt! Xứng đáng mức thưởng cao nhất.';
  } else if (score >= 6) {
    level = 'Khá tốt';
    suggestionVi = 'Ý rõ và ngữ pháp ổn. Thử thay bằng từ vựng học thuật / paraphrase để lên 9-10 Xu.';
  } else if (score >= 1) {
    level = 'Yếu / Cơ bản';
  }

  return {
    score,
    passed: score >= 1,
    level,
    errors: errors.slice(0, 5),
    suggestionVi,
    modelEn: sentence?.modelEn || ''
  };
}

async function gradeSentenceWithCache({
  store,
  sentence,
  userText,
  actorUsername,
  getEffectiveGeminiKey,
  callGeminiServerJson
}) {
  ensureStoreEssayTownFields(store);
  const cleanText = String(userText || '').replace(/\s+/g, ' ').trim();
  const cacheHash = crypto
    .createHash('sha256')
    .update(`${sentence.id}::${cleanText.toLowerCase()}`)
    .digest('hex');

  const cached = store._essayTownGradeCache.get(cacheHash);
  if (cached) {
    return { ...cached, cached: true };
  }

  let result = null;
  const det = gradeEssayTownSentenceDeterministic(sentence, cleanText);
  const apiKey = typeof getEffectiveGeminiKey === 'function' ? getEffectiveGeminiKey(store) : '';

  // Skip AI spend when sentence already fails basic 0-Xu gate
  if (det.score > 0 && apiKey && typeof callGeminiServerJson === 'function') {
    try {
      const prompt = `You are a strict IELTS Writing translator grader. Grade this Vietnamese-to-English sentence translation on a 0-10 integer scale.
Vietnamese source: "${sentence.vi}"
Reference Band 9 English: "${sentence.modelEn}"
Student translation: "${cleanText}"

Scoring rubric:
- 0: Empty, Vietnamese text, gibberish, or completely wrong meaning.
- 1-5: Meaning partially understandable but has spelling, grammar, article, tense, or awkward wording errors.
- 6-8: Accurate meaning, good grammar, natural phrasing, but limited academic collocations/paraphrase.
- 9-10: Accurate, zero grammar/spelling errors, natural Band 8-9 IELTS academic phrasing.

Return ONLY valid JSON:
{
  "score": 0,
  "level": "short Vietnamese label",
  "errors": ["concise Vietnamese bullet listing specific spelling/grammar error"],
  "suggestionVi": "1-2 short Vietnamese sentences on how to upgrade to 9-10"
}`;
      const { parsed } = await callGeminiServerJson({
        apiKey,
        requestParts: [{ text: prompt }],
        temperature: 0.1,
        maxOutputTokens: 350,
        taskType: 'essaytown_grade',
        expectJson: true,
        store,
        actorUsername
      });
      if (parsed && typeof parsed === 'object' && Number.isFinite(Number(parsed.score))) {
        const s = Math.max(0, Math.min(10, Math.round(Number(parsed.score))));
        result = {
          score: s,
          passed: s >= 1,
          level: String(parsed.level || det.level).slice(0, 60),
          errors: Array.isArray(parsed.errors) ? parsed.errors.slice(0, 5).map(e => String(e).slice(0, 200)) : det.errors,
          suggestionVi: String(parsed.suggestionVi || det.suggestionVi).slice(0, 280),
          modelEn: sentence.modelEn,
          gradedBy: 'ai'
        };
      }
    } catch (err) {
      console.warn('[EssayTown AI Grade Fallback]', err?.message || err);
    }
  }

  if (!result) {
    result = { ...det, gradedBy: 'deterministic' };
  }

  if (store._essayTownGradeCache.size >= MAX_GRADE_CACHE_SIZE) {
    const oldest = store._essayTownGradeCache.keys().next().value;
    if (oldest) store._essayTownGradeCache.delete(oldest);
  }
  store._essayTownGradeCache.set(cacheHash, result);
  return { ...result, cached: false };
}

function buildTournamentPublicView(t, viewerUsername = '', users = {}) {
  const entries = Object.values(t.entries || {}).map(e => {
    const u = users?.[e.username];
    const done = e.completedCount >= (t.sentences?.length || 0) && e.finishedAtMs > 0;
    const elapsedMs = done ? Math.max(0, e.finishedAtMs - e.startedAtMs) : null;
    const eligible = done && e.avgScore >= ESSAY_TOWN_TOURNAMENT_MIN_AVG;
    return {
      username: e.username,
      displayName: u?.name || e.displayName || e.username,
      startedAtMs: e.startedAtMs,
      finishedAtMs: e.finishedAtMs || 0,
      completedCount: e.completedCount || 0,
      totalSentences: t.sentences?.length || 0,
      avgScore: Number(e.avgScore || 0),
      elapsedMs,
      eligible,
      rewardPaid: Boolean(e.rewardPaid),
      rewardCoins: Number(e.rewardCoins || 0),
      isMe: e.username === viewerUsername
    };
  });

  const ranked = [...entries].sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.eligible && b.eligible) {
      const diff = (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity);
      if (Math.abs(diff) < 5000) return b.avgScore - a.avgScore;
      return diff;
    }
    if (a.completedCount !== b.completedCount) return b.completedCount - a.completedCount;
    return b.avgScore - a.avgScore;
  });

  let rankCounter = 0;
  const leaderboard = ranked.map(item => {
    if (item.eligible) {
      rankCounter += 1;
      return { ...item, rank: rankCounter };
    }
    return { ...item, rank: null };
  });

  const myEntryRaw = viewerUsername ? t.entries?.[viewerUsername] : null;
  return {
    id: t.id,
    title: t.title,
    status: t.status,
    chainId: t.chainId || '',
    sentences: (t.sentences || []).map(s => ({
      id: s.id,
      order: s.order,
      section: s.section || 'Đoạn văn',
      vi: s.vi,
      keywords: s.keywords || []
    })),
    totalSentences: (t.sentences || []).length,
    startedAtMs: t.startedAtMs,
    endsAtMs: t.endsAtMs,
    prizes: t.prizes,
    finalized: Boolean(t.finalized),
    minAvgScore: ESSAY_TOWN_TOURNAMENT_MIN_AVG,
    leaderboard,
    myEntry: myEntryRaw
      ? {
          startedAtMs: myEntryRaw.startedAtMs,
          finishedAtMs: myEntryRaw.finishedAtMs || 0,
          completedCount: myEntryRaw.completedCount || 0,
          avgScore: Number(myEntryRaw.avgScore || 0),
          sentenceScores: myEntryRaw.sentenceScores || {},
          sentenceTexts: myEntryRaw.sentenceTexts || {},
          rewardPaid: Boolean(myEntryRaw.rewardPaid),
          rewardCoins: Number(myEntryRaw.rewardCoins || 0)
        }
      : null
  };
}

function parseCustomEssayLines(rawText = '') {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  const out = [];
  for (let i = 0; i < lines.length && i < 20; i += 1) {
    const parts = lines[i].split('|').map(x => x.trim());
    const vi = parts[0] || '';
    const modelEn = parts[1] || '';
    if (!vi) continue;
    const kw = modelEn
      ? Array.from(new Set(modelEn.toLowerCase().match(/[a-z]{4,}/g) || [])).slice(0, 10)
      : [];
    out.push({
      id: `evt_s_${i + 1}`,
      order: i + 1,
      section: `Câu ${i + 1}`,
      vi,
      modelEn: modelEn || vi,
      keywords: kw
    });
  }
  return out;
}

export async function handleEssayTownRequest({
  req,
  res,
  reqUrl,
  store,
  viewer,
  persistStore,
  readJsonBody,
  sendJsonResponse,
  getEffectiveGeminiKey,
  callGeminiServerJson
}) {
  ensureStoreEssayTownFields(store);

  if (!viewer) {
    sendJsonResponse(res, 401, { ok: false, error: 'Vui lòng đăng nhập để truy cập EssayTown.' });
    return true;
  }

  const isStaff = viewer.role === 'teacher' || Boolean(viewer.isSuperAdmin);
  const isSuperAdmin = Boolean(viewer.isSuperAdmin || viewer.username === 'tuanpro123s');
  const studentAccess = getEssayTownStudentAccess(store);

  // Strict server-side lock for students/guests when essayTownStudentAccess is false
  if (!isStaff && !studentAccess) {
    sendJsonResponse(res, 403, {
      ok: false,
      code: 'ESSAYTOWN_LOCKED',
      error: 'EssayTown đang trong giai đoạn thử nghiệm nội bộ (Coming Soon).'
    });
    return true;
  }

  const save = () => {
    store._localMutated = true;
    try {
      persistStore?.();
    } catch {}
  };

  try {
    // 1. GET /essaytown/state
    if (req.method === 'GET' && reqUrl === '/essaytown/state') {
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const stateNowMs = Date.now();
      const { mutated: helperMutated, summary: afkSummary } = runAfkHelpersCatchup(profile, stateNowMs);
      const streamedNow = settleInFlightStreamingCoins(profile, stateNowMs);
      if (helperMutated || streamedNow > 0) save();
      const effectiveChains = getEffectiveEssayTownChains(store);
      const customChainIds = Object.keys(store.essayTownConfig?.customChains || {});
      const graderMode = (typeof getEffectiveGeminiKey === 'function' && getEffectiveGeminiKey(store)) ? 'gemini_ai' : 'deterministic';
      const friends = buildFriendsSummaryList(store, profile);
      const tournaments = (store.essayTownTournaments || [])
        .filter(t => isStaff || t.status !== 'draft')
        .map(t => buildTournamentPublicView(t, viewer.username, store.users));

      sendJsonResponse(res, 200, {
        ok: true,
        studentAccess,
        isStaff,
        isSuperAdmin,
        tutorialSteps: sanitizeTutorialSteps(store.essayTownConfig?.tutorialSteps),
        chains: effectiveChains,
        customChainIds,
        graderMode,
        profile,
        afkReport: helperMutated ? afkSummary : null,
        stats: computeProfileStats(profile, effectiveChains),
        friends,
        npcTowns: ESSAY_TOWN_NPC_TOWNS.map(t => ({
          friendCode: t.friendCode,
          displayName: t.displayName,
          townLevel: t.townLevel,
          factoriesCount: t.factoriesCount,
          avgScore: t.avgScore,
          bio: t.bio
        })),
        tournaments
      });
      return true;
    }

    // 2. POST /essaytown/admin/config (toggle studentAccess & customize tutorialSteps)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/config') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Admin / Giáo viên mới được thay đổi cấu hình EssayTown.' });
        return true;
      }
      const body = await readJsonBody(req);
      if (body?.studentAccess !== undefined && !isSuperAdmin) {
        sendJsonResponse(res, 403, {
          ok: false,
          code: 'SUPER_ADMIN_ONLY',
          error: 'Chỉ Quản trị viên hệ thống (Admin) mới được bật/tắt quyền truy cập EssayTown cho học sinh.'
        });
        return true;
      }
      const prevCfg = store.essayTownConfig && typeof store.essayTownConfig === 'object' ? store.essayTownConfig : {};
      const nextCfg = { ...prevCfg };
      if (body?.studentAccess !== undefined) {
        nextCfg.studentAccess = Boolean(body.studentAccess);
      } else {
        nextCfg.studentAccess = Boolean(prevCfg.studentAccess);
      }
      if (body?.resetTutorialSteps === true) {
        delete nextCfg.tutorialSteps;
      } else if (Array.isArray(body?.tutorialSteps)) {
        nextCfg.tutorialSteps = sanitizeTutorialSteps(body.tutorialSteps);
      }
      store.essayTownConfig = nextCfg;
      store.version += 1;
      store.liveVersion = (Number(store.liveVersion) || 1) + 1;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        studentAccess: Boolean(nextCfg.studentAccess),
        tutorialSteps: sanitizeTutorialSteps(nextCfg.tutorialSteps)
      });
      return true;
    }

    // 2B. POST /essaytown/admin/sandbox (isSuperAdmin ONLY unlimited test tools)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/sandbox') {
      if (!isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Quản trị viên hệ thống mới được dùng công cụ Sandbox.' });
        return true;
      }
      const body = await readJsonBody(req);
      const action = String(body?.action || '').trim();
      const nowMs = Date.now();
      let profile = ensureUserEssayTownProfile(store, viewer.username);

      if (action === 'grant_all') {
        profile.coins = Math.max(profile.coins, 999999);
        profile.totalCoinsEarned = Math.max(profile.totalCoinsEarned, 999999);
        for (const rid of ESSAY_TOWN_REGION_ORDER) {
          const sk = ESSAY_TOWN_REGIONS_META[rid].seedKey;
          profile.seeds[sk] = Math.max(Number(profile.seeds[sk] || 0), 99);
        }
        for (const pid of Object.keys(ESSAY_TOWN_PRODUCTS)) {
          profile.inventory[pid] = Math.max(Number(profile.inventory[pid] || 0), 50);
        }
      } else if (action === 'unlock_all_regions') {
        profile.unlockedChains = [...ESSAY_TOWN_REGION_ORDER];
        for (const rid of ESSAY_TOWN_REGION_ORDER) {
          const plotList = profile.plots[rid] || createDefaultPlotsForRegion();
          profile.plots[rid] = plotList.map((p, idx) => ({ ...p, index: idx, unlocked: true }));
          const sk = ESSAY_TOWN_REGIONS_META[rid].seedKey;
          profile.seeds[sk] = Math.max(Number(profile.seeds[sk] || 0), 20);
        }
        for (const fid of Object.keys(ESSAY_TOWN_FACTORY_CONFIG)) {
          if (profile.factories[fid]) profile.factories[fid].level = 3;
        }
      } else if (action === 'hire_all_helpers') {
        for (const [hid, cfg] of Object.entries(ESSAY_TOWN_HELPERS)) {
          profile.helpers[hid] = { level: cfg.levels.length, enabled: true };
        }
      } else if (action === 'instant_finish') {
        for (const rid of ESSAY_TOWN_REGION_ORDER) {
          for (const p of profile.plots[rid] || []) {
            if (p && p.unlocked && p.state === 'growing' && p.readyAtMs > nowMs) {
              p.readyAtMs = nowMs;
            }
          }
        }
        for (const fac of Object.values(profile.factories || {})) {
          if (fac && fac.state === 'processing' && fac.readyAtMs > nowMs) {
            fac.readyAtMs = nowMs;
          }
        }
      } else if (action === 'reset_profile') {
        const keepCode = profile.friendCode;
        const fresh = normalizeEssayTownProfile(
          {
            username: viewer.username,
            friendCode: keepCode,
            coins: 0,
            totalCoinsEarned: 0,
            onboardingDone: true,
            tutorialStep: 1,
            seeds: { tomato: 1 },
            unlockedChains: ['tomato_education']
          },
          viewer.username
        );
        store.essayTownProfiles[viewer.username] = fresh;
        profile = fresh;
      } else {
        sendJsonResponse(res, 400, { ok: false, error: 'Thao tác Sandbox không hợp lệ.' });
        return true;
      }

      profile.updatedAtMs = nowMs;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        action,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 2C. POST /essaytown/admin/chains (isStaff ONLY: add/edit/bulk-import/reset region essay sentences)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/chains') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Admin / Giáo viên mới được quản lý bộ đề EssayTown.' });
        return true;
      }
      const body = await readJsonBody(req);
      const chainId = String(body?.chainId || '').trim();
      if (!ESSAY_TOWN_REGION_ORDER.includes(chainId)) {
        sendJsonResponse(res, 400, { ok: false, error: 'Mã vùng bộ đề không hợp lệ.' });
        return true;
      }
      const prevCfg = store.essayTownConfig && typeof store.essayTownConfig === 'object' ? store.essayTownConfig : {};
      const nextCustom = { ...(prevCfg.customChains && typeof prevCfg.customChains === 'object' ? prevCfg.customChains : {}) };

      if (body?.reset === true) {
        delete nextCustom[chainId];
      } else if (typeof body?.bulkLines === 'string' && body.bulkLines.trim()) {
        const currentEffective = getEffectiveEssayTownChains(store).find(c => c.id === chainId)?.sentences || [];
        const isAppend = body?.mode === 'append';
        const parsed = parseBulkCurriculumLines(body.bulkLines, chainId, isAppend ? currentEffective.length : 0);
        if (parsed.length === 0) {
          sendJsonResponse(res, 400, { ok: false, error: 'Không tìm thấy dòng hợp lệ. Định dạng đúng: Câu tiếng Việt | Câu tiếng Anh mẫu' });
          return true;
        }
        const merged = isAppend ? [...currentEffective, ...parsed].slice(0, 24) : parsed.slice(0, 24);
        const sanitized = sanitizeCustomChainsMap({ [chainId]: merged });
        if (!sanitized[chainId]) {
          sendJsonResponse(res, 400, { ok: false, error: 'Không có câu hợp lệ sau khi kiểm tra dữ liệu.' });
          return true;
        }
        nextCustom[chainId] = sanitized[chainId];
      } else if (Array.isArray(body?.sentences)) {
        const sanitized = sanitizeCustomChainsMap({ [chainId]: body.sentences });
        if (!sanitized[chainId] || sanitized[chainId].length === 0) {
          sendJsonResponse(res, 400, { ok: false, error: 'Mỗi vùng phải có ít nhất 1 câu hợp lệ (cần cả tiếng Việt và tiếng Anh mẫu).' });
          return true;
        }
        nextCustom[chainId] = sanitized[chainId];
      } else {
        sendJsonResponse(res, 400, { ok: false, error: 'Thiếu dữ liệu cập nhật bộ đề.' });
        return true;
      }

      const nextCfg = { ...prevCfg };
      if (Object.keys(nextCustom).length > 0) nextCfg.customChains = nextCustom;
      else delete nextCfg.customChains;
      store.essayTownConfig = nextCfg;
      store._essayTownGradeCache.clear();
      store.version += 1;
      store.liveVersion = (Number(store.liveVersion) || 1) + 1;
      save();

      sendJsonResponse(res, 200, {
        ok: true,
        chainId,
        chains: getEffectiveEssayTownChains(store),
        customChainIds: Object.keys(nextCustom)
      });
      return true;
    }

    // 2D. POST /essaytown/admin/test-grade (isStaff ONLY: live test grading without mutating player profile)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/test-grade') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Admin / Giáo viên mới được dùng công cụ test chấm câu.' });
        return true;
      }
      const body = await readJsonBody(req);
      const userText = String(body?.userText || '').trim().slice(0, 420);
      let sentence = null;
      if (body?.sentenceId && String(body.sentenceId).trim()) {
        sentence = findEffectiveEssayTownSentence(store, String(body.sentenceId).trim());
      }
      if (!sentence) {
        const vi = String(body?.vi || '').trim().slice(0, 320);
        const modelEn = String(body?.modelEn || '').trim().slice(0, 360);
        if (!vi || !modelEn) {
          sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng chọn câu hoặc nhập đủ Câu tiếng Việt & Câu tiếng Anh mẫu.' });
          return true;
        }
        const kw = Array.isArray(body?.keywords) && body.keywords.length > 0
          ? body.keywords.map(k => String(k || '').toLowerCase().trim()).filter(Boolean)
          : extractCurriculumKeywords(modelEn);
        sentence = {
          id: `test_${crypto.createHash('sha1').update(`${vi}::${modelEn}`).digest('hex').slice(0, 10)}`,
          vi,
          modelEn,
          keywords: kw
        };
      }
      const det = gradeEssayTownSentenceDeterministic(sentence, userText);
      const graded = await gradeSentenceWithCache({
        store,
        sentence,
        userText,
        actorUsername: viewer.username,
        getEffectiveGeminiKey,
        callGeminiServerJson
      });
      const graderMode = (typeof getEffectiveGeminiKey === 'function' && getEffectiveGeminiKey(store)) ? 'gemini_ai' : 'deterministic';
      sendJsonResponse(res, 200, {
        ok: true,
        grade: graded,
        deterministic: det,
        graderMode
      });
      return true;
    }

    // 3. POST /essaytown/profile/avatar (create/update avatar & buy wardrobe items)
    if (req.method === 'POST' && reqUrl === '/essaytown/profile/avatar') {
      const body = await readJsonBody(req);
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const next = body?.avatar || {};

      const findCost = (list, id) => {
        const found = (list || []).find(item => item.id === id);
        return found ? Number(found.cost) || 0 : null;
      };

      const selections = [
        ['skin', ESSAY_TOWN_WARDROBE.skins, next.skin],
        ['hairStyle', ESSAY_TOWN_WARDROBE.hairStyles, next.hairStyle],
        ['hairColor', ESSAY_TOWN_WARDROBE.hairColors, next.hairColor],
        ['outfit', ESSAY_TOWN_WARDROBE.outfits, next.outfit],
        ['accessory', ESSAY_TOWN_WARDROBE.accessories, next.accessory]
      ];

      let totalCost = 0;
      const toOwn = [];
      for (const [field, list, val] of selections) {
        if (!val) continue;
        const cost = findCost(list, String(val));
        if (cost === null) {
          sendJsonResponse(res, 400, { ok: false, error: `Mục trang phục không hợp lệ: ${field}.` });
          return true;
        }
        const ownedKey = `${field}:${val}`;
        if (cost > 0 && !profile.ownedItems.includes(ownedKey)) {
          totalCost += cost;
          toOwn.push(ownedKey);
        }
      }
      if (totalCost > 0) settleInFlightStreamingCoins(profile, Date.now());
      if (profile.coins < totalCost) {
        sendJsonResponse(res, 400, { ok: false, error: `Chưa đủ Xu (${profile.coins}/${totalCost} Xu).` });
        return true;
      }

      profile.coins -= totalCost;
      profile.ownedItems = Array.from(new Set([...profile.ownedItems, ...toOwn]));
      profile.avatar = {
        gender: next.gender === 'male' ? 'male' : (next.gender === 'female' ? 'female' : profile.avatar.gender),
        skin: String(next.skin || profile.avatar.skin),
        hairStyle: String(next.hairStyle || profile.avatar.hairStyle),
        hairColor: String(next.hairColor || profile.avatar.hairColor),
        outfit: String(next.outfit || profile.avatar.outfit),
        accessory: String(next.accessory || profile.avatar.accessory)
      };
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, { ok: true, profile, spentCoins: totalCost });
      return true;
    }

    // 4. POST /essaytown/grade-sentence (0-10 Xu with anti-farm delta cap & anti-repeat guards)
    if (req.method === 'POST' && reqUrl === '/essaytown/grade-sentence') {
      const body = await readJsonBody(req);
      const sentenceId = String(body?.sentenceId || '').trim();
      const userText = String(body?.text || '').trim().slice(0, 420);
      const sentence = findEffectiveEssayTownSentence(store, sentenceId);
      if (!sentence) {
        sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy câu nhiệm vụ này.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (!profile.unlockedChains.includes(sentence.chainId)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Cần mở khóa chuỗi nhà máy này bằng Xu trước.' });
        return true;
      }

      const prevBest = Number(profile.sentenceScores[sentenceId] || 0);
      if (prevBest >= 10) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'ALREADY_MASTERED',
          error: 'Câu này đã đạt điểm tối đa 10/10 Xu! Hãy chuyển sang câu tiếp theo.'
        });
        return true;
      }
      const prevText = String(profile.sentenceTexts[sentenceId] || '');
      if (prevBest > 0 && prevText && normalizeAnswerCompare(prevText) === normalizeAnswerCompare(userText)) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'DUPLICATE_ANSWER',
          error: 'Bạn vừa nộp lại y hệt đáp án cũ! Hãy sửa lỗi hoặc viết câu hay hơn để nhận thêm Xu chênh lệch.'
        });
        return true;
      }

      const graded = await gradeSentenceWithCache({
        store,
        sentence,
        userText,
        actorUsername: viewer.username,
        getEffectiveGeminiKey,
        callGeminiServerJson
      });

      let coinDelta = 0;
      let productAwarded = null;
      let seedsAwarded = 0;
      let speedupAppliedMs = 0;
      const seedKey = ESSAY_TOWN_REGIONS_META[sentence.chainId]?.seedKey || 'tomato';

      if (graded.passed) {
        const nextBest = Math.min(10, Math.max(prevBest, graded.score));
        coinDelta = Math.max(0, nextBest - prevBest);
        profile.sentenceScores[sentenceId] = nextBest;
        if (graded.score >= prevBest) {
          profile.sentenceTexts[sentenceId] = userText;
        }
        profile.coins += coinDelta;
        profile.totalCoinsEarned += coinDelta;
        profile.sentenceFails[sentenceId] = 0;

        // Seed rewards: +2 seeds first time passing, +1 when improving score
        if (prevBest === 0) {
          seedsAwarded = 2;
        } else if (graded.score > prevBest) {
          seedsAwarded = 1;
        }
        if (seedsAwarded > 0) {
          profile.seeds[seedKey] = (profile.seeds[seedKey] || 0) + seedsAwarded;
        }

        // High quality IELTS translation (>= 8/10) accelerates active grow/factory timers ONLY on first >=8 or strict improvement
        const earnedSpeedup = graded.score >= 8 && (prevBest < 8 || graded.score > prevBest);
        if (earnedSpeedup) {
          const nowMs = Date.now();
          const cutMs = Number(ESSAY_TOWN_REGIONS_META[sentence.chainId]?.studySpeedupMs || ESSAY_TOWN_STUDY_SPEEDUP_MS);
          let touched = false;
          for (const regPlots of Object.values(profile.plots || {})) {
            for (const plot of regPlots) {
              if (plot.state === 'growing' && plot.readyAtMs > nowMs) {
                plot.readyAtMs = Math.max(nowMs, plot.readyAtMs - cutMs);
                touched = true;
              }
            }
          }
          for (const fac of Object.values(profile.factories || {})) {
            if (fac.state === 'processing' && fac.readyAtMs > nowMs) {
              fac.readyAtMs = Math.max(nowMs, fac.readyAtMs - cutMs);
              touched = true;
            }
          }
          if (touched) speedupAppliedMs = cutMs;
        }

        if (profile.tutorialStep <= 1) {
          profile.tutorialStep = 2;
        }

        // Product reward granted ONLY once when passing sentence for the very first time
        if (prevBest === 0 && sentence.productReward?.id && ESSAY_TOWN_PRODUCTS[sentence.productReward.id]) {
          const pid = sentence.productReward.id;
          const qty = Math.max(1, Number(sentence.productReward.qty) || 1);
          profile.inventory[pid] = (profile.inventory[pid] || 0) + qty;
          productAwarded = { id: pid, qty, label: ESSAY_TOWN_PRODUCTS[pid].label };
        }
      } else {
        profile.sentenceFails[sentenceId] = (profile.sentenceFails[sentenceId] || 0) + 1;
      }

      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        grade: graded,
        prevBest,
        newBest: profile.sentenceScores[sentenceId] || 0,
        coinDelta,
        seedsAwarded,
        seedType: seedKey,
        speedupAppliedMs,
        productAwarded,
        failCount: profile.sentenceFails[sentenceId] || 0,
        profile,
        stats: computeProfileStats(profile, getEffectiveEssayTownChains(store))
      });
      return true;
    }

    // 4B. POST /essaytown/onboarding/complete
    if (req.method === 'POST' && reqUrl === '/essaytown/onboarding/complete') {
      const body = await readJsonBody(req);
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const next = body?.avatar || {};
      const validPick = (list, val, fallback) =>
        list.some(item => item.id === val && !item.cost) ? String(val) : fallback;
      profile.avatar = {
        gender: next.gender === 'male' ? 'male' : (next.gender === 'female' ? 'female' : profile.avatar.gender),
        skin: validPick(ESSAY_TOWN_WARDROBE.skins, next.skin, profile.avatar.skin),
        hairStyle: validPick(ESSAY_TOWN_WARDROBE.hairStyles, next.hairStyle, profile.avatar.hairStyle),
        hairColor: validPick(ESSAY_TOWN_WARDROBE.hairColors, next.hairColor, profile.avatar.hairColor),
        outfit: validPick(ESSAY_TOWN_WARDROBE.outfits, next.outfit, 'farmer'),
        accessory: validPick(ESSAY_TOWN_WARDROBE.accessories, next.accessory, 'none')
      };
      profile.onboardingDone = true;
      profile.tutorialStep = Math.max(1, profile.tutorialStep || 0);
      if ((profile.seeds.tomato || 0) < 1) {
        profile.seeds.tomato = 1;
      }
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, { ok: true, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 4C. POST /essaytown/seeds/buy
    if (req.method === 'POST' && reqUrl === '/essaytown/seeds/buy') {
      const body = await readJsonBody(req);
      const rawSeed = String(body?.seedType || 'tomato').trim();
      const matchedRid = ESSAY_TOWN_REGION_ORDER.find(rid => ESSAY_TOWN_REGIONS_META[rid].seedKey === rawSeed);
      if (!matchedRid) {
        sendJsonResponse(res, 400, { ok: false, error: 'Loại hạt giống không hợp lệ.' });
        return true;
      }
      const seedType = ESSAY_TOWN_REGIONS_META[matchedRid].seedKey;
      const qty = Math.max(1, Math.min(10, Math.floor(Number(body?.qty) || 1)));
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (!profile.unlockedChains.includes(matchedRid)) {
        sendJsonResponse(res, 403, { ok: false, error: `Chưa mở khóa ${ESSAY_TOWN_REGIONS_META[matchedRid].shortLabel}.` });
        return true;
      }
      const cost = qty * ESSAY_TOWN_SEED_SHOP_COST;
      settleInFlightStreamingCoins(profile, Date.now());
      if (profile.coins < cost) {
        sendJsonResponse(res, 400, { ok: false, error: `Chưa đủ Xu (${profile.coins}/${cost} Xu).` });
        return true;
      }
      profile.coins -= cost;
      profile.seeds[seedType] = (profile.seeds[seedType] || 0) + qty;
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, { ok: true, spentCoins: cost, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 4D. POST /essaytown/plots/buy
    if (req.method === 'POST' && reqUrl === '/essaytown/plots/buy') {
      const body = await readJsonBody(req);
      const reqRegion = String(body?.regionId || 'tomato_education').trim();
      const regionId = ESSAY_TOWN_REGION_ORDER.includes(reqRegion) ? reqRegion : 'tomato_education';
      const plotIndex = Math.floor(Number(body?.plotIndex));
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (!profile.unlockedChains.includes(regionId)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Vùng đất này chưa được mở khóa.' });
        return true;
      }
      const plot = profile.plots?.[regionId]?.[plotIndex];
      if (!plot) {
        sendJsonResponse(res, 400, { ok: false, error: 'Ô ruộng không hợp lệ.' });
        return true;
      }
      if (plot.unlocked) {
        sendJsonResponse(res, 200, { ok: true, alreadyUnlocked: true, profile, stats: computeProfileStats(profile) });
        return true;
      }
      const cost = ESSAY_TOWN_PLOT_COSTS[plotIndex] ?? 100;
      settleInFlightStreamingCoins(profile, Date.now());
      if (profile.coins < cost) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'NOT_ENOUGH_COINS',
          requiredCoins: cost,
          currentCoins: profile.coins,
          error: `Cần ${cost} Xu để mua ô ruộng #${plotIndex + 1} (hiện có ${profile.coins} Xu).`
        });
        return true;
      }
      profile.coins -= cost;
      plot.unlocked = true;
      const autoUnlockedRegion = checkAndAutoUnlockNextRegion(profile);
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        spentCoins: cost,
        plot,
        autoUnlockedRegion,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 4E. POST /essaytown/plots/plant
    if (req.method === 'POST' && reqUrl === '/essaytown/plots/plant') {
      const body = await readJsonBody(req);
      const reqRegion = String(body?.regionId || 'tomato_education').trim();
      const regionId = ESSAY_TOWN_REGION_ORDER.includes(reqRegion) ? reqRegion : 'tomato_education';
      const plotIndex = Math.floor(Number(body?.plotIndex));
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const plot = profile.plots?.[regionId]?.[plotIndex];
      if (!plot || !plot.unlocked) {
        sendJsonResponse(res, 400, { ok: false, error: 'Ô ruộng chưa được mở khóa.' });
        return true;
      }
      if (plot.state !== 'empty') {
        sendJsonResponse(res, 400, { ok: false, error: 'Ô ruộng đang có cây trồng.' });
        return true;
      }
      const seedKey = ESSAY_TOWN_REGIONS_META[regionId].seedKey;
      if ((profile.seeds[seedKey] || 0) < 1) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'NO_SEEDS',
          regionId,
          seedKey,
          error: 'Hết hạt giống! Hãy dịch câu IELTS (+2 hạt) hoặc mua thêm trong Cửa hàng.'
        });
        return true;
      }
      profile.seeds[seedKey] -= 1;
      plot.state = 'planted';
      plot.plantedAtMs = Date.now();
      plot.readyAtMs = 0;
      plot.durationMs = 0;
      if (profile.tutorialStep <= 2) profile.tutorialStep = 3;
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, { ok: true, plot, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 4F. POST /essaytown/plots/water
    if (req.method === 'POST' && reqUrl === '/essaytown/plots/water') {
      const body = await readJsonBody(req);
      const reqRegion = String(body?.regionId || 'tomato_education').trim();
      const regionId = ESSAY_TOWN_REGION_ORDER.includes(reqRegion) ? reqRegion : 'tomato_education';
      const plotIndex = Math.floor(Number(body?.plotIndex));
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const plot = profile.plots?.[regionId]?.[plotIndex];
      if (!plot || !plot.unlocked || plot.state !== 'planted') {
        sendJsonResponse(res, 400, { ok: false, error: 'Hãy gieo hạt vào ô ruộng này trước khi tưới nước.' });
        return true;
      }
      const nowMs = Date.now();
      const durationMs = getPlotGrowDurationMs(profile.totalPlanted || 0, regionId);
      profile.totalPlanted = (profile.totalPlanted || 0) + 1;
      plot.state = 'growing';
      plot.plantedAtMs = nowMs;
      plot.durationMs = durationMs;
      plot.readyAtMs = nowMs + durationMs;
      if (profile.tutorialStep <= 3) profile.tutorialStep = 4;
      profile.updatedAtMs = nowMs;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        plot,
        durationMs,
        nextGrowMs: getPlotGrowDurationMs(profile.totalPlanted, regionId),
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 4G. POST /essaytown/plots/harvest
    if (req.method === 'POST' && reqUrl === '/essaytown/plots/harvest') {
      const body = await readJsonBody(req);
      const reqRegion = String(body?.regionId || 'tomato_education').trim();
      const regionId = ESSAY_TOWN_REGION_ORDER.includes(reqRegion) ? reqRegion : 'tomato_education';
      const plotIndex = Math.floor(Number(body?.plotIndex));
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const plot = profile.plots?.[regionId]?.[plotIndex];
      if (!plot || !plot.unlocked || plot.state !== 'growing') {
        sendJsonResponse(res, 400, { ok: false, error: 'Ô ruộng này chưa có cây đang lớn để thu hoạch.' });
        return true;
      }
      const nowMs = Date.now();
      if (nowMs < plot.readyAtMs) {
        const remainSec = Math.ceil((plot.readyAtMs - nowMs) / 1000);
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'CROP_NOT_READY',
          remainingSeconds: remainSec,
          error: `Cây chưa chín! Vui lòng chờ thêm ${remainSec}s (hoặc dịch câu đạt 8-10 Xu để giảm -30s).`
        });
        return true;
      }
      const baseReward = ESSAY_TOWN_HARVEST_REWARDS[regionId] || ESSAY_TOWN_HARVEST_REWARDS.tomato_education;
      const harvestCoinMult = Number(ESSAY_TOWN_REGIONS_META[regionId]?.harvestCoinMult || 1);
      const reward = {
        ...baseReward,
        bonusCoins: Math.round(baseReward.bonusCoins * harvestCoinMult)
      };
      plot.state = 'empty';
      plot.plantedAtMs = 0;
      plot.readyAtMs = 0;
      plot.durationMs = 0;
      profile.inventory[reward.productId] = (profile.inventory[reward.productId] || 0) + reward.qty;
      profile.coins += reward.bonusCoins;
      profile.totalCoinsEarned += reward.bonusCoins;
      profile.totalHarvests = (profile.totalHarvests || 0) + 1;
      profile.tutorialStep = 5;
      profile.updatedAtMs = nowMs;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        harvested: reward,
        nextGrowMs: getPlotGrowDurationMs(profile.totalPlanted || 0, regionId),
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 4H. POST /essaytown/factory/upgrade
    if (req.method === 'POST' && reqUrl === '/essaytown/factory/upgrade') {
      const body = await readJsonBody(req);
      const factoryId = String(body?.factoryId || '').trim();
      const cfg = ESSAY_TOWN_FACTORY_CONFIG[factoryId];
      if (!cfg) {
        sendJsonResponse(res, 400, { ok: false, error: 'Nhà máy không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (!profile.unlockedChains.includes(cfg.regionId)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chưa mở khóa vùng đất chứa nhà máy này.' });
        return true;
      }
      const fac = profile.factories[factoryId];
      if (fac.level >= 3) {
        sendJsonResponse(res, 400, { ok: false, error: `${cfg.name} đã đạt cấp tối đa (Lv.3).` });
        return true;
      }
      const nextCfg = cfg.levels.find(l => l.level === fac.level + 1);
      if (!nextCfg) {
        sendJsonResponse(res, 400, { ok: false, error: 'Không tìm thấy cấp nâng cấp tiếp theo.' });
        return true;
      }
      settleInFlightStreamingCoins(profile, Date.now());
      if (profile.coins < nextCfg.upgradeCost) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'NOT_ENOUGH_COINS',
          requiredCoins: nextCfg.upgradeCost,
          currentCoins: profile.coins,
          error: `Cần ${nextCfg.upgradeCost} Xu để nâng cấp ${cfg.name} lên Lv.${nextCfg.level} (hiện có ${profile.coins} Xu).`
        });
        return true;
      }
      profile.coins -= nextCfg.upgradeCost;
      fac.level = nextCfg.level;
      const autoUnlockedRegion = checkAndAutoUnlockNextRegion(profile);
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        spentCoins: nextCfg.upgradeCost,
        factory: fac,
        autoUnlockedRegion,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 4I. POST /essaytown/factory/process
    if (req.method === 'POST' && reqUrl === '/essaytown/factory/process') {
      const body = await readJsonBody(req);
      const factoryId = String(body?.factoryId || '').trim();
      const cfg = ESSAY_TOWN_FACTORY_CONFIG[factoryId];
      if (!cfg) {
        sendJsonResponse(res, 400, { ok: false, error: 'Nhà máy không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (!profile.unlockedChains.includes(cfg.regionId)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chưa mở khóa vùng đất này.' });
        return true;
      }
      const fac = profile.factories[factoryId];
      if (fac.state === 'processing') {
        sendJsonResponse(res, 400, { ok: false, error: `${cfg.name} đang chế biến mẻ hiện tại.` });
        return true;
      }
      const haveInput = Number(profile.inventory[cfg.inputId] || 0);
      if (haveInput < 1) {
        const inputLabel = ESSAY_TOWN_PRODUCTS[cfg.inputId]?.label || cfg.inputId;
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'NO_RAW_MATERIAL',
          inputId: cfg.inputId,
          regionId: cfg.regionId,
          error: `Cần ít nhất 1 ${inputLabel} để chạy ${cfg.name}.`
        });
        return true;
      }
      const lvlCfg = cfg.levels.find(l => l.level === fac.level) || cfg.levels[0];
      const nowMs = Date.now();
      profile.inventory[cfg.inputId] = haveInput - 1;
      fac.state = 'processing';
      fac.startedAtMs = nowMs;
      fac.durationMs = lvlCfg.durationMs;
      fac.readyAtMs = nowMs + lvlCfg.durationMs;
      fac.pendingOutputQty = lvlCfg.outputQty;
      fac.creditedCoins = 0;
      fac.totalBatchCoins = DOWNSTREAM_FACTORY_INPUTS.has(cfg.outputId)
        ? 0
        : computeFinalFactoryBatchPayout(profile, factoryId, fac).total;
      profile.updatedAtMs = nowMs;
      save();
      sendJsonResponse(res, 200, { ok: true, factory: fac, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 4J. POST /essaytown/factory/collect
    if (req.method === 'POST' && reqUrl === '/essaytown/factory/collect') {
      const body = await readJsonBody(req);
      const factoryId = String(body?.factoryId || '').trim();
      const cfg = ESSAY_TOWN_FACTORY_CONFIG[factoryId];
      if (!cfg) {
        sendJsonResponse(res, 400, { ok: false, error: 'Nhà máy không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const fac = profile.factories[factoryId];
      if (fac.state !== 'processing') {
        sendJsonResponse(res, 400, { ok: false, error: 'Nhà máy hiện không có mẻ hàng đang chạy.' });
        return true;
      }
      const nowMs = Date.now();
      if (nowMs < fac.readyAtMs) {
        const remainSec = Math.ceil((fac.readyAtMs - nowMs) / 1000);
        sendJsonResponse(res, 400, { ok: false, remainingSeconds: remainSec, error: `Thành phẩm chưa xong! Chờ thêm ${remainSec}s.` });
        return true;
      }
      const lvlCfg = cfg.levels.find(l => l.level === fac.level) || cfg.levels[0];
      const facCoinMult = Number(ESSAY_TOWN_REGIONS_META[cfg.regionId]?.factoryCoinMult || 1);
      const qty = Math.max(1, fac.pendingOutputQty || lvlCfg.outputQty);
      const alreadyCredited = Math.max(0, Math.floor(Number(fac.creditedCoins) || 0));
      let bonusCoins;
      if (!DOWNSTREAM_FACTORY_INPUTS.has(cfg.outputId) && alreadyCredited > 0) {
        const calc = computeFinalFactoryBatchPayout(profile, factoryId, fac);
        const batchTotal = Math.max(alreadyCredited, Number(fac.totalBatchCoins) || calc.total);
        bonusCoins = Math.max(0, batchTotal - alreadyCredited);
        profile.coins += bonusCoins;
        profile.totalCoinsEarned += bonusCoins;
      } else {
        bonusCoins = Math.round(lvlCfg.bonusCoins * facCoinMult);
        profile.inventory[cfg.outputId] = (profile.inventory[cfg.outputId] || 0) + qty;
        profile.coins += bonusCoins;
        profile.totalCoinsEarned += bonusCoins;
      }
      fac.state = 'idle';
      fac.startedAtMs = 0;
      fac.readyAtMs = 0;
      fac.durationMs = 0;
      fac.pendingOutputQty = 0;
      fac.creditedCoins = 0;
      fac.totalBatchCoins = 0;
      profile.updatedAtMs = nowMs;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        collected: { productId: cfg.outputId, qty, bonusCoins },
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 4K. POST /essaytown/factory/auto-deliver (auto-chain intermediate products, stream incremental +Xu, or auto-sell at truck)
    if (req.method === 'POST' && reqUrl === '/essaytown/factory/auto-deliver') {
      const body = await readJsonBody(req);
      const onlyFactoryId = body?.factoryId ? String(body.factoryId).trim() : '';
      const streaming = Boolean(body?.streaming);
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const nowMs = Date.now();

      const targetIds = onlyFactoryId && ESSAY_TOWN_FACTORY_CONFIG[onlyFactoryId]
        ? [onlyFactoryId]
        : Object.keys(ESSAY_TOWN_FACTORY_CONFIG);

      const deliveries = [];
      const streamingPayouts = [];
      let totalCoinsEarned = 0;

      for (const fid of targetIds) {
        const cfg = ESSAY_TOWN_FACTORY_CONFIG[fid];
        if (!cfg || !(profile.unlockedChains || []).includes(cfg.regionId)) continue;
        const fac = profile.factories?.[fid];
        if (!fac || fac.state !== 'processing') continue;

        const isFinal = !DOWNSTREAM_FACTORY_INPUTS.has(cfg.outputId);

        // In-flight incremental +Xu streaming for final-product factories delivering to truck
        if ((fac.readyAtMs || 0) > nowMs) {
          if (!streaming || !isFinal) continue;
          const calc = computeFinalFactoryBatchPayout(profile, fid, fac);
          const batchTotal = fac.totalBatchCoins > 0 ? fac.totalBatchCoins : calc.total;
          if (fac.totalBatchCoins <= 0) fac.totalBatchCoins = batchTotal;
          const duration = Math.max(1000, Number(fac.durationMs) || 15000);
          const elapsed = Math.max(0, nowMs - (Number(fac.startedAtMs) || 0));
          const frac = Math.min(0.94, elapsed / duration);
          const targetCredited = Math.min(Math.max(0, batchTotal - 1), Math.floor(batchTotal * frac));
          const already = Math.max(0, Math.floor(Number(fac.creditedCoins) || 0));
          const delta = targetCredited - already;
          if (delta >= 1) {
            profile.coins += delta;
            profile.totalCoinsEarned += delta;
            fac.creditedCoins = already + delta;
            totalCoinsEarned += delta;
            streamingPayouts.push({
              factoryId: fid,
              regionId: cfg.regionId,
              productId: cfg.outputId,
              productLabel: calc.productLabel,
              deltaCoins: delta,
              creditedCoins: fac.creditedCoins,
              totalBatchCoins: batchTotal
            });
          }
          continue;
        }

        const calc = computeFinalFactoryBatchPayout(profile, fid, fac);
        const already = Math.max(0, Math.floor(Number(fac.creditedCoins) || 0));
        const savedBatchTotal = Math.max(0, Math.floor(Number(fac.totalBatchCoins) || 0));

        fac.state = 'idle';
        fac.startedAtMs = 0;
        fac.readyAtMs = 0;
        fac.durationMs = 0;
        fac.pendingOutputQty = 0;
        fac.creditedCoins = 0;
        fac.totalBatchCoins = 0;

        if (!isFinal) {
          // Intermediate product (e.g. tomato_juice) -> add to inventory and auto-chain into downstream factory if idle
          profile.inventory[cfg.outputId] = (profile.inventory[cfg.outputId] || 0) + calc.qty;
          profile.coins += calc.bonusCoins;
          profile.totalCoinsEarned += calc.bonusCoins;
          totalCoinsEarned += calc.bonusCoins;

          let autoChainedTo = null;
          for (const [dFid, dCfg] of Object.entries(ESSAY_TOWN_FACTORY_CONFIG)) {
            if (dCfg.regionId === cfg.regionId && dCfg.inputId === cfg.outputId) {
              const dFac = profile.factories?.[dFid];
              if (dFac && dFac.state === 'idle' && (profile.inventory[cfg.outputId] || 0) >= 1) {
                const dLvl = dCfg.levels.find(l => l.level === dFac.level) || dCfg.levels[0];
                profile.inventory[cfg.outputId] -= 1;
                dFac.state = 'processing';
                dFac.startedAtMs = nowMs;
                dFac.durationMs = dLvl.durationMs;
                dFac.readyAtMs = nowMs + dLvl.durationMs;
                dFac.pendingOutputQty = dLvl.outputQty;
                dFac.creditedCoins = 0;
                dFac.totalBatchCoins = DOWNSTREAM_FACTORY_INPUTS.has(dCfg.outputId)
                  ? 0
                  : computeFinalFactoryBatchPayout(profile, dFid, dFac).total;
                autoChainedTo = dFid;
              }
              break;
            }
          }

          deliveries.push({
            factoryId: fid,
            regionId: cfg.regionId,
            productId: cfg.outputId,
            productLabel: calc.productLabel,
            qty: calc.qty,
            bonusCoins: calc.bonusCoins,
            sellCoins: 0,
            totalCoins: calc.bonusCoins,
            fullBatchCoins: calc.bonusCoins,
            alreadyStreamedCoins: 0,
            soldAtTruck: false,
            autoChainedTo
          });
        } else {
          // Final product reaches delivery truck -> settle ONLY exact remaining coins (savedBatchTotal - creditedCoins)!
          const finalTotal = already > 0
            ? Math.max(already, savedBatchTotal || calc.total)
            : (savedBatchTotal || calc.total);
          const remainingCoins = Math.max(0, finalTotal - already);
          profile.coins += remainingCoins;
          profile.totalCoinsEarned += remainingCoins;
          totalCoinsEarned += remainingCoins;

          deliveries.push({
            factoryId: fid,
            regionId: cfg.regionId,
            productId: cfg.outputId,
            productLabel: calc.productLabel,
            qty: calc.qty,
            bonusCoins: calc.bonusCoins,
            sellCoins: calc.sellCoins,
            totalCoins: remainingCoins,
            fullBatchCoins: finalTotal,
            alreadyStreamedCoins: already,
            soldAtTruck: true,
            autoChainedTo: null
          });
        }
      }

      if (deliveries.length > 0 || streamingPayouts.length > 0) {
        profile.updatedAtMs = nowMs;
        save();
      }
      sendJsonResponse(res, 200, {
        ok: true,
        delivered: deliveries.length > 0,
        streamed: streamingPayouts.length > 0,
        deliveries,
        streamingPayouts,
        totalCoinsEarned,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 5. POST /essaytown/hints/buy (15 / 30 / 45 Xu; free model rescue when fails >= 3 & coins < 45)
    if (req.method === 'POST' && reqUrl === '/essaytown/hints/buy') {
      const body = await readJsonBody(req);
      const sentenceId = String(body?.sentenceId || '').trim();
      const hintType = String(body?.hintType || '').trim();
      const sentence = findEffectiveEssayTownSentence(store, sentenceId);
      if (!sentence || !Object.prototype.hasOwnProperty.call(ESSAY_TOWN_HINT_COSTS, hintType)) {
        sendJsonResponse(res, 400, { ok: false, error: 'Yêu cầu gợi ý không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const unlocked = profile.unlockedHints[sentenceId] || [];
      if (unlocked.includes(hintType)) {
        sendJsonResponse(res, 200, {
          ok: true,
          alreadyOwned: true,
          spentCoins: 0,
          hintContent: hintType === 'vocab' ? sentence.vocabHint : (hintType === 'frame' ? sentence.frameHint : sentence.modelEn),
          profile
        });
        return true;
      }

      const fails = Number(profile.sentenceFails[sentenceId] || 0);
      let cost = ESSAY_TOWN_HINT_COSTS[hintType];
      const isFreeRescue = hintType === 'model' && fails >= ESSAY_TOWN_RESCUE_FAIL_THRESHOLD && profile.coins < ESSAY_TOWN_HINT_COSTS.model;
      if (isFreeRescue) cost = 0;

      if (cost > 0) settleInFlightStreamingCoins(profile, Date.now());
      if (profile.coins < cost) {
        sendJsonResponse(res, 400, { ok: false, error: `Chưa đủ Xu (${profile.coins}/${cost} Xu).` });
        return true;
      }

      profile.coins -= cost;
      profile.unlockedHints[sentenceId] = [...unlocked, hintType];
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        spentCoins: cost,
        freeRescue: isFreeRescue,
        hintContent: hintType === 'vocab' ? sentence.vocabHint : (hintType === 'frame' ? sentence.frameHint : sentence.modelEn),
        profile
      });
      return true;
    }

    // 6. POST /essaytown/market/sell (sell produce at delivery truck)
    if (req.method === 'POST' && reqUrl === '/essaytown/market/sell') {
      const body = await readJsonBody(req);
      const productId = String(body?.productId || '').trim();
      const qty = Math.max(1, Math.floor(Number(body?.qty) || 1));
      const product = ESSAY_TOWN_PRODUCTS[productId];
      if (!product) {
        sendJsonResponse(res, 400, { ok: false, error: 'Sản phẩm không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const have = Number(profile.inventory[productId] || 0);
      if (have < qty) {
        sendJsonResponse(res, 400, { ok: false, error: `Không đủ ${product.label} trong kho (${have}/${qty}).` });
        return true;
      }
      const earned = product.sellPrice * qty;
      profile.inventory[productId] = have - qty;
      profile.coins += earned;
      profile.totalCoinsEarned += earned;
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, { ok: true, earned, sold: { productId, qty }, profile });
      return true;
    }

    // 6B. POST /essaytown/helpers/hire
    if (req.method === 'POST' && reqUrl === '/essaytown/helpers/hire') {
      const body = await readJsonBody(req);
      const helperId = String(body?.helperId || '').trim();
      const cfg = ESSAY_TOWN_HELPERS[helperId];
      if (!cfg) {
        sendJsonResponse(res, 400, { ok: false, error: 'NPC trợ lý không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const h = profile.helpers[helperId] || { level: 0, enabled: true };
      const maxLevel = cfg.levels.length;
      if (h.level >= maxLevel) {
        sendJsonResponse(res, 400, { ok: false, error: `${cfg.name} đã đạt cấp tối đa (Lv.${maxLevel}).` });
        return true;
      }
      const nextLvl = cfg.levels.find(l => l.level === h.level + 1);
      if (!nextLvl) {
        sendJsonResponse(res, 400, { ok: false, error: 'Không tìm thấy cấp nâng cấp tiếp theo.' });
        return true;
      }
      settleInFlightStreamingCoins(profile, Date.now());
      if (profile.coins < nextLvl.cost) {
        sendJsonResponse(res, 400, { ok: false, error: `Cần ${nextLvl.cost} Xu để thuê/nâng cấp ${cfg.name} (hiện có ${profile.coins} Xu).` });
        return true;
      }
      profile.coins -= nextLvl.cost;
      profile.helpers[helperId] = { level: nextLvl.level, enabled: true };
      const { mutated: acted, summary } = runAfkHelpersCatchup(profile, Date.now());
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        helperId,
        level: nextLvl.level,
        spentCoins: nextLvl.cost,
        afkReport: acted ? summary : null,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 6C. POST /essaytown/helpers/toggle
    if (req.method === 'POST' && reqUrl === '/essaytown/helpers/toggle') {
      const body = await readJsonBody(req);
      const helperId = String(body?.helperId || '').trim();
      if (!ESSAY_TOWN_HELPERS[helperId]) {
        sendJsonResponse(res, 400, { ok: false, error: 'NPC trợ lý không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const h = profile.helpers[helperId];
      if (!h || h.level < 1) {
        sendJsonResponse(res, 400, { ok: false, error: 'Bạn chưa thuê NPC trợ lý này.' });
        return true;
      }
      h.enabled = Boolean(body?.enabled);
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, { ok: true, helperId, enabled: h.enabled, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 6D. POST /essaytown/helpers/tick
    if (req.method === 'POST' && reqUrl === '/essaytown/helpers/tick') {
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      const { mutated, summary } = runAfkHelpersCatchup(profile, Date.now());
      if (mutated) save();
      sendJsonResponse(res, 200, { ok: true, acted: mutated, summary, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 6E. POST /essaytown/shop/buy (seed packs & boosters)
    if (req.method === 'POST' && reqUrl === '/essaytown/shop/buy') {
      const body = await readJsonBody(req);
      const itemId = String(body?.itemId || '').trim();
      const item = ESSAY_TOWN_SHOP_BOOSTERS.find(x => x.id === itemId);
      if (!item) {
        sendJsonResponse(res, 400, { ok: false, error: 'Vật phẩm cửa hàng không hợp lệ.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (item.requiresChain && !profile.unlockedChains.includes(item.requiresChain)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Cần mở khóa vùng đất tương ứng trước khi mua vật phẩm này.' });
        return true;
      }
      settleInFlightStreamingCoins(profile, Date.now());
      if (profile.coins < item.cost) {
        sendJsonResponse(res, 400, { ok: false, error: `Cần ${item.cost} Xu để mua ${item.title} (hiện có ${profile.coins} Xu).` });
        return true;
      }
      profile.coins -= item.cost;
      const nowMs = Date.now();
      const effect = {};

      if (item.kind === 'seed') {
        profile.seeds[item.seedType] = (profile.seeds[item.seedType] || 0) + item.qty;
        effect.seedType = item.seedType;
        effect.qty = item.qty;
      } else if (item.id === 'rain_cloud') {
        const hasTarget = profile.unlockedChains.some(regionId =>
          (profile.plots?.[regionId] || []).some(p => p && p.unlocked && (p.state === 'planted' || (p.state === 'growing' && p.readyAtMs > nowMs)))
        ) || Object.values(profile.factories || {}).some(f => f && f.state === 'processing' && f.readyAtMs > nowMs);
        if (!hasTarget) {
          profile.coins += item.cost;
          sendJsonResponse(res, 400, {
            ok: false,
            code: 'NO_BOOSTER_TARGET',
            error: 'Hiện chưa có cây đang trồng hoặc xưởng đang chạy để dùng Mây Mưa Thần Kỳ!'
          });
          return true;
        }
        let wateredPlots = 0;
        let spedUp = 0;
        for (const regionId of profile.unlockedChains) {
          for (const plot of profile.plots?.[regionId] || []) {
            if (!plot || !plot.unlocked) continue;
            if (plot.state === 'planted') {
              const dur = getPlotGrowDurationMs(profile.totalPlanted || 0, regionId);
              profile.totalPlanted = (profile.totalPlanted || 0) + 1;
              plot.state = 'growing';
              plot.plantedAtMs = nowMs;
              plot.durationMs = dur;
              plot.readyAtMs = Math.max(nowMs, nowMs + dur - item.speedupMs);
              wateredPlots += 1;
            } else if (plot.state === 'growing' && plot.readyAtMs > nowMs) {
              plot.readyAtMs = Math.max(nowMs, plot.readyAtMs - item.speedupMs);
              spedUp += 1;
            }
          }
        }
        for (const fac of Object.values(profile.factories || {})) {
          if (fac.state === 'processing' && fac.readyAtMs > nowMs) {
            fac.readyAtMs = Math.max(nowMs, fac.readyAtMs - item.speedupMs);
            spedUp += 1;
          }
        }
        effect.wateredPlots = wateredPlots;
        effect.spedUp = spedUp;
      } else if (item.id === 'golden_fertilizer') {
        const hasTarget = profile.unlockedChains.some(regionId =>
          (profile.plots?.[regionId] || []).some(p => p && p.unlocked && (p.state === 'planted' || (p.state === 'growing' && p.readyAtMs > nowMs)))
        ) || Object.values(profile.factories || {}).some(f => f && f.state === 'processing' && f.readyAtMs > nowMs);
        if (!hasTarget) {
          profile.coins += item.cost;
          sendJsonResponse(res, 400, {
            ok: false,
            code: 'NO_BOOSTER_TARGET',
            error: 'Hiện chưa có cây đang trồng hoặc xưởng đang chạy để dùng Phân Bón Siêu Tốc!'
          });
          return true;
        }
        let ripenedPlots = 0;
        let finishedFactories = 0;
        for (const regionId of profile.unlockedChains) {
          for (const plot of profile.plots?.[regionId] || []) {
            if (!plot || !plot.unlocked) continue;
            if (plot.state === 'planted') {
              const dur = getPlotGrowDurationMs(profile.totalPlanted || 0, regionId);
              profile.totalPlanted = (profile.totalPlanted || 0) + 1;
              plot.state = 'growing';
              plot.plantedAtMs = nowMs;
              plot.durationMs = dur;
              plot.readyAtMs = nowMs;
              ripenedPlots += 1;
            } else if (plot.state === 'growing' && plot.readyAtMs > nowMs) {
              plot.readyAtMs = nowMs;
              ripenedPlots += 1;
            }
          }
        }
        for (const fac of Object.values(profile.factories || {})) {
          if (fac.state === 'processing' && fac.readyAtMs > nowMs) {
            fac.readyAtMs = nowMs;
            finishedFactories += 1;
          }
        }
        effect.ripenedPlots = ripenedPlots;
        effect.finishedFactories = finishedFactories;
      }

      profile.updatedAtMs = nowMs;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        itemId: item.id,
        spentCoins: item.cost,
        effect,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 7. POST /essaytown/chains/unlock (Region Mastery Gate -> Level Up to Region 2!)
    if (req.method === 'POST' && reqUrl === '/essaytown/chains/unlock') {
      const body = await readJsonBody(req);
      const chain = findChainById(String(body?.chainId || '').trim());
      if (!chain) {
        sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy vùng đất này.' });
        return true;
      }
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (profile.unlockedChains.includes(chain.id)) {
        profile.activeChainId = chain.id;
        save();
        sendJsonResponse(res, 200, { ok: true, alreadyUnlocked: true, profile, stats: computeProfileStats(profile) });
        return true;
      }
      const reqIdx = ESSAY_TOWN_REGION_ORDER.indexOf(chain.id);
      if (reqIdx > 0) {
        const prevId = ESSAY_TOWN_REGION_ORDER[reqIdx - 1];
        const mastery = computeRegionMastery(profile)[prevId];
        if (!mastery?.isMastered) {
          sendJsonResponse(res, 400, {
            ok: false,
            code: 'REGION_NOT_MASTERED',
            error: `Chưa đủ điều kiện mở ${ESSAY_TOWN_REGIONS_META[chain.id].shortLabel}! Cần mua đủ 4/4 ruộng (${mastery?.plotsUnlocked || 0}/4) và nâng tối đa toàn bộ nhà máy của ${ESSAY_TOWN_REGIONS_META[prevId].shortLabel} lên Lv.3.`
          });
          return true;
        }
        profile.unlockedChains = [...profile.unlockedChains, chain.id];
        profile.activeChainId = chain.id;
        profile.regionLevelBonus = (profile.regionLevelBonus || 0) + 1;
        profile.coins += ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS;
        profile.totalCoinsEarned += ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS;
        const sk = ESSAY_TOWN_REGIONS_META[chain.id].seedKey;
        profile.seeds[sk] = (profile.seeds[sk] || 0) + 2;
        profile.updatedAtMs = Date.now();
        save();
        sendJsonResponse(res, 200, {
          ok: true,
          leveledUp: true,
          rewardCoins: ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS,
          profile,
          stats: computeProfileStats(profile)
        });
        return true;
      }
      if (profile.coins < chain.unlockCost) {
        sendJsonResponse(res, 400, {
          ok: false,
          error: `Cần ${chain.unlockCost} Xu để mở ${chain.shortTitle} (hiện có ${profile.coins} Xu).`
        });
        return true;
      }
      profile.coins -= chain.unlockCost;
      profile.unlockedChains = [...profile.unlockedChains, chain.id];
      profile.activeChainId = chain.id;
      profile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, { ok: true, spentCoins: chain.unlockCost, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 8. POST /essaytown/friends/add
    if (req.method === 'POST' && reqUrl === '/essaytown/friends/add') {
      const body = await readJsonBody(req);
      const code = String(body?.friendCode || '').trim().toUpperCase();
      const profile = ensureUserEssayTownProfile(store, viewer.username);
      if (!code || code === profile.friendCode) {
        sendJsonResponse(res, 400, { ok: false, error: 'Không thể tự kết bạn với chính mã của mình.' });
        return true;
      }
      const found = resolveFriendByCode(store, code);
      if (!found) {
        sendJsonResponse(res, 404, { ok: false, error: `Không tìm thấy thị trấn có mã "${code}".` });
        return true;
      }
      if (!profile.friends.includes(code)) {
        profile.friends = [...profile.friends, code].slice(0, 50);
        profile.updatedAtMs = Date.now();
        save();
      }
      sendJsonResponse(res, 200, {
        ok: true,
        friends: buildFriendsSummaryList(store, profile),
        profile
      });
      return true;
    }

    // 9. GET /essaytown/visit/:friendCode (read-only friend/NPC town with complete normalized plots/factories)
    const visitMatch = reqUrl.match(/^\/essaytown\/visit\/([A-Za-z0-9-]+)\/?$/);
    if (req.method === 'GET' && visitMatch) {
      const code = visitMatch[1].toUpperCase();
      const found = resolveFriendByCode(store, code);
      if (!found) {
        sendJsonResponse(res, 404, { ok: false, error: `Không tìm thấy nông trại mã "${code}".` });
        return true;
      }
      const viewerProfile = ensureUserEssayTownProfile(store, viewer.username);
      const todayKey = getVietnamDateKeyLocal();
      const alreadyRewarded =
        viewerProfile.visitLog?.dateKey === todayKey &&
        (viewerProfile.visitLog?.codes || []).includes(code);
      const town = found.type === 'npc'
        ? {
            ...found.town,
            plots: found.town.plots || {
              tomato_education: createDefaultPlotsForRegion(),
              wheat_environment: createDefaultPlotsForRegion()
            },
            factories: found.town.factories || createDefaultFactories(),
            regionMastery: computeRegionMastery(found.town)
          }
        : buildPublicTownSnapshot(found.profile, found.displayName, false);
      sendJsonResponse(res, 200, {
        ok: true,
        town,
        isOwnTown: code === viewerProfile.friendCode,
        alreadyRewardedToday: alreadyRewarded,
        rewardsUsedToday: viewerProfile.visitLog?.dateKey === todayKey ? viewerProfile.visitLog.codes.length : 0,
        maxRewardsPerDay: ESSAY_TOWN_MAX_VISIT_REWARDS_PER_DAY
      });
      return true;
    }

    // 10. POST /essaytown/visit/:friendCode/reward (+5 Xu/friend/day, max 5/day)
    const visitRewardMatch = reqUrl.match(/^\/essaytown\/visit\/([A-Za-z0-9-]+)\/reward$/);
    if (req.method === 'POST' && visitRewardMatch) {
      const code = visitRewardMatch[1].toUpperCase();
      const viewerProfile = ensureUserEssayTownProfile(store, viewer.username);
      if (code === viewerProfile.friendCode) {
        sendJsonResponse(res, 400, { ok: false, error: 'Không thể tự tặng sao cho nông trại của chính mình.' });
        return true;
      }
      const found = resolveFriendByCode(store, code);
      if (!found) {
        sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy nông trại bạn.' });
        return true;
      }
      const todayKey = getVietnamDateKeyLocal();
      if (viewerProfile.visitLog?.dateKey !== todayKey) {
        viewerProfile.visitLog = { dateKey: todayKey, codes: [] };
      }
      if (viewerProfile.visitLog.codes.includes(code)) {
        sendJsonResponse(res, 429, {
          ok: false,
          code: 'ALREADY_REWARDED_TODAY',
          error: 'Hôm nay bạn đã nhận thưởng ghé thăm nông trại này rồi.'
        });
        return true;
      }
      if (viewerProfile.visitLog.codes.length >= ESSAY_TOWN_MAX_VISIT_REWARDS_PER_DAY) {
        sendJsonResponse(res, 429, {
          ok: false,
          code: 'DAILY_VISIT_LIMIT',
          error: `Đã đạt tối đa ${ESSAY_TOWN_MAX_VISIT_REWARDS_PER_DAY} lượt thưởng ghé thăm/ngày.`
        });
        return true;
      }
      viewerProfile.visitLog.codes.push(code);
      viewerProfile.coins += ESSAY_TOWN_VISIT_REWARD_COINS;
      viewerProfile.totalCoinsEarned += ESSAY_TOWN_VISIT_REWARD_COINS;
      if (found.type === 'user') {
        found.profile.starsReceived = (found.profile.starsReceived || 0) + 1;
        store.essayTownProfiles[found.profile.username] = found.profile;
      }
      viewerProfile.updatedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        rewardCoins: ESSAY_TOWN_VISIT_REWARD_COINS,
        rewardsUsedToday: viewerProfile.visitLog.codes.length,
        profile: viewerProfile
      });
      return true;
    }

    // 11. POST /essaytown/tournaments/create (Admin / Teacher)
    if (req.method === 'POST' && reqUrl === '/essaytown/tournaments/create') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Hội trưởng (Admin/GV) mới được tạo giải đấu.' });
        return true;
      }
      const body = await readJsonBody(req);
      const title = String(body?.title || '').trim().slice(0, 120);
      if (!title) {
        sendJsonResponse(res, 400, { ok: false, error: 'Vui lòng nhập tên giải đấu.' });
        return true;
      }
      const durationDays = Math.max(1, Math.min(60, Number(body?.durationDays) || 7));
      const nowMs = Date.now();
      let sentences = [];
      let chainId = '';
      if (body?.customEssayText && String(body.customEssayText).trim()) {
        sentences = parseCustomEssayLines(body.customEssayText);
      } else {
        const effChains = getEffectiveEssayTownChains(store);
        const ch = effChains.find(c => c.id === String(body?.chainId || 'tomato_education')) || effChains[0];
        chainId = ch.id;
        sentences = ch.sentences.map(s => ({
          id: s.id,
          order: s.order,
          section: s.section,
          vi: s.vi,
          modelEn: s.modelEn,
          keywords: s.keywords || []
        }));
      }
      if (sentences.length === 0) {
        sendJsonResponse(res, 400, { ok: false, error: 'Bài luận thi đấu phải có ít nhất 1 câu.' });
        return true;
      }
      const tournament = {
        id: `et_ev_${crypto.randomBytes(4).toString('hex')}`,
        title,
        status: body?.status === 'active' ? 'active' : 'draft',
        chainId,
        sentences,
        startedAtMs: body?.status === 'active' ? nowMs : 0,
        endsAtMs: nowMs + durationDays * 24 * 60 * 60 * 1000,
        prizes: {
          rank1: Math.max(0, Math.floor(Number(body?.prizes?.rank1 ?? 200))),
          rank2: Math.max(0, Math.floor(Number(body?.prizes?.rank2 ?? 120))),
          rank3: Math.max(0, Math.floor(Number(body?.prizes?.rank3 ?? 80))),
          participation: Math.max(0, Math.floor(Number(body?.prizes?.participation ?? 25)))
        },
        entries: {},
        finalized: false,
        createdBy: viewer.username,
        createdAtMs: nowMs
      };
      store.essayTownTournaments.unshift(tournament);
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        tournament: buildTournamentPublicView(tournament, viewer.username, store.users)
      });
      return true;
    }

    // 12. POST /essaytown/tournaments/:id/status (Admin / Teacher)
    const tStatusMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/status$/);
    if (req.method === 'POST' && tStatusMatch) {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Hội trưởng mới được điều khiển giải đấu.' });
        return true;
      }
      const t = store.essayTownTournaments.find(x => x.id === tStatusMatch[1]);
      if (!t) {
        sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy giải đấu.' });
        return true;
      }
      const body = await readJsonBody(req);
      const nextStatus = String(body?.status || '').trim();
      if (!['draft', 'active', 'paused', 'ended'].includes(nextStatus)) {
        sendJsonResponse(res, 400, { ok: false, error: 'Trạng thái không hợp lệ.' });
        return true;
      }
      t.status = nextStatus;
      if (nextStatus === 'active' && !t.startedAtMs) t.startedAtMs = Date.now();
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        tournament: buildTournamentPublicView(t, viewer.username, store.users)
      });
      return true;
    }

    // 13. POST /essaytown/tournaments/:id/start (server-authoritative startedAtMs)
    const tStartMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/start$/);
    if (req.method === 'POST' && tStartMatch) {
      const t = store.essayTownTournaments.find(x => x.id === tStartMatch[1]);
      if (!t) {
        sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy giải đấu.' });
        return true;
      }
      if (t.status !== 'active') {
        sendJsonResponse(res, 400, { ok: false, error: 'Giải đấu hiện không ở trạng thái mở.' });
        return true;
      }
      ensureUserEssayTownProfile(store, viewer.username);
      if (!t.entries[viewer.username]) {
        t.entries[viewer.username] = {
          username: viewer.username,
          displayName: store.users?.[viewer.username]?.name || viewer.username,
          startedAtMs: Date.now(),
          finishedAtMs: 0,
          completedCount: 0,
          avgScore: 0,
          sentenceScores: {},
          sentenceTexts: {},
          rewardPaid: false,
          rewardCoins: 0
        };
        save();
      }
      sendJsonResponse(res, 200, {
        ok: true,
        tournament: buildTournamentPublicView(t, viewer.username, store.users)
      });
      return true;
    }

    // 14. POST /essaytown/tournaments/:id/submit-sentence
    const tSubMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/submit-sentence$/);
    if (req.method === 'POST' && tSubMatch) {
      const t = store.essayTownTournaments.find(x => x.id === tSubMatch[1]);
      if (!t || t.status !== 'active') {
        sendJsonResponse(res, 400, { ok: false, error: 'Giải đấu không đang mở nhận bài.' });
        return true;
      }
      const entry = t.entries[viewer.username];
      if (!entry) {
        sendJsonResponse(res, 400, { ok: false, error: 'Bạn cần bấm "Vào Đấu Giải" trước khi nộp câu.' });
        return true;
      }
      const body = await readJsonBody(req);
      const sentenceId = String(body?.sentenceId || '').trim();
      const userText = String(body?.text || '').trim().slice(0, 420);
      const sentence = (t.sentences || []).find(s => s.id === sentenceId);
      if (!sentence) {
        sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy câu trong đề giải đấu.' });
        return true;
      }

      const prevScore = Number(entry.sentenceScores[sentenceId] || 0);
      if (prevScore >= 10) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'ALREADY_MASTERED',
          error: 'Câu này đã đạt điểm tối đa 10/10 trong giải đấu! Hãy chuyển sang câu tiếp theo.'
        });
        return true;
      }
      const prevTourText = String(entry.sentenceTexts[sentenceId] || '');
      if (prevScore > 0 && prevTourText && normalizeAnswerCompare(prevTourText) === normalizeAnswerCompare(userText)) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'DUPLICATE_ANSWER',
          error: 'Bạn vừa nộp lại y hệt đáp án cũ! Hãy sửa lỗi để nâng điểm.'
        });
        return true;
      }

      const graded = await gradeSentenceWithCache({
        store,
        sentence,
        userText,
        actorUsername: viewer.username,
        getEffectiveGeminiKey,
        callGeminiServerJson
      });

      if (graded.passed) {
        entry.sentenceScores[sentenceId] = Math.max(prevScore, graded.score);
        if (graded.score >= prevScore) entry.sentenceTexts[sentenceId] = userText;
      }

      const scoresArr = Object.values(entry.sentenceScores);
      entry.completedCount = scoresArr.length;
      entry.avgScore = scoresArr.length > 0
        ? Math.round((scoresArr.reduce((a, b) => a + b, 0) / scoresArr.length) * 10) / 10
        : 0;
      if (entry.completedCount >= t.sentences.length && !entry.finishedAtMs) {
        entry.finishedAtMs = Date.now();
      }
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        grade: graded,
        tournament: buildTournamentPublicView(t, viewer.username, store.users)
      });
      return true;
    }

    // 15. POST /essaytown/tournaments/:id/finalize (idempotent payout)
    const tFinMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/finalize$/);
    if (req.method === 'POST' && tFinMatch) {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Chỉ Hội trưởng mới được tổng kết & phát thưởng giải đấu.' });
        return true;
      }
      const t = store.essayTownTournaments.find(x => x.id === tFinMatch[1]);
      if (!t) {
        sendJsonResponse(res, 404, { ok: false, error: 'Không tìm thấy giải đấu.' });
        return true;
      }
      if (t.finalized) {
        sendJsonResponse(res, 200, {
          ok: true,
          alreadyFinalized: true,
          paidCount: 0,
          tournament: buildTournamentPublicView(t, viewer.username, store.users)
        });
        return true;
      }

      t.status = 'ended';
      t.finalized = true;
      const view = buildTournamentPublicView(t, viewer.username, store.users);
      let paidCount = 0;
      for (const row of view.leaderboard) {
        if (!row.eligible) continue;
        const entry = t.entries[row.username];
        if (!entry || entry.rewardPaid) continue;
        let prize = t.prizes.participation || 0;
        if (row.rank === 1) prize = t.prizes.rank1 || 0;
        else if (row.rank === 2) prize = t.prizes.rank2 || 0;
        else if (row.rank === 3) prize = t.prizes.rank3 || 0;
        const prof = ensureUserEssayTownProfile(store, row.username);
        prof.coins += prize;
        prof.totalCoinsEarned += prize;
        entry.rewardPaid = true;
        entry.rewardCoins = prize;
        paidCount += 1;
      }
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        alreadyFinalized: false,
        paidCount,
        tournament: buildTournamentPublicView(t, viewer.username, store.users)
      });
      return true;
    }

    sendJsonResponse(res, 404, { ok: false, error: 'EssayTown endpoint không tồn tại.' });
    return true;
  } catch (err) {
    sendJsonResponse(res, 400, { ok: false, error: err?.message || 'Lỗi xử lý EssayTown.' });
    return true;
  }
}
