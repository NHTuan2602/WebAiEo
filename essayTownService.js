// ==========================================
// ESSAYTOWN v3 SERVER SERVICE
// - Township Motion Edition + 100% English UI
// - Strict LIVE lock: 403 ESSAYTOWN_LOCKED for students/guests when studentAccess === false
// - Super-admin only toggle for studentAccess (403 SUPER_ADMIN_ONLY for plain teachers)
// - Safe v1/v2 -> v3 profile migration (< 3 KB/user), excluded from SSE scope=live
// - ZERO passive / AFK auto-income; 1 Factory = 1 Essay + Wood/Stone/Grass gathering
// - Server-authoritative 50 Energy system (regen +1 / 60s via timestamps) + Cafe Shop
// - Tiered Township crop timers (30s -> 60m) + Speed Fertilizer + 9-10 score speedup
// - Town Library stats & full assembled essay archive (strictly private per user)
// - 15/15 Town 1 essays unlock Road Trip Travel to Town 2 (Harbor Bay - New Land)
// - Tightened rubric: 0 / 1-3 / 4-6 / 7-10 Coins with lifetime 10 Coins delta cap
// - Friend visit STRICT PRIVACY: zero essay texts / sentence scores / Library leaked
// - Server-authoritative Tournaments & idempotent prize payout
// ==========================================

import crypto from 'node:crypto';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_DEFAULT_LAYOUT_RECTS,
  ESSAY_TOWN_DEFAULT_PLOTS,
  ESSAY_TOWN_ENERGY_ITEMS,
  ESSAY_TOWN_ENERGY_MAX,
  ESSAY_TOWN_ENERGY_REGEN_MS,
  ESSAY_TOWN_ESSAYS,
  ESSAY_TOWN_FACTORY_LEVELS,
  ESSAY_TOWN_FISH_TYPES,
  ESSAY_TOWN_HIGH_SCORE_SPEEDUP_MS,
  ESSAY_TOWN_HINT_COSTS,
  ESSAY_TOWN_LIVESTOCK,
  ESSAY_TOWN_MAP_NODES,
  ESSAY_TOWN_MAX_FISH_PER_DAY,
  ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY,
  ESSAY_TOWN_NPC_TOWNS,
  ESSAY_TOWN_PLOT_ITEM,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_QUALITY_BONUS_COINS,
  ESSAY_TOWN_QUALITY_BONUS_MIN_AVG,
  ESSAY_TOWN_RESCUE_FAIL_THRESHOLD,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_RESOURCES,
  ESSAY_TOWN_SCHEMA_VERSION,
  ESSAY_TOWN_SEEDS,
  ESSAY_TOWN_STARTER_HOUSES,
  ESSAY_TOWN_TOURNAMENT_MIN_AVG,
  ESSAY_TOWN_TOWN1_ESSAY_TARGET,
  ESSAY_TOWN_TUTORIAL_STEPS,
  ESSAY_TOWN_WARDROBE,
  ESSAY_TOWN_WORLD_BOUNDS,
  ESSAY_TOWN_ZONES,
  ESSAY_TOWN_ZONE_STARTER_PLOTS,
  findEssayById,
  getDefaultEssayTownAvatar,
  getEssayTownItemFootprint,
  getXpProgress,
  validateEssayTownPlacement
} from './src/constants/essayTownData.js';
import {
  getAllChunkIdsByZone,
  getDefaultUnlockedChunksByZone,
  normalizeUnlockedChunksByZone,
  unlockChunk
} from './src/services/zoneExpansionService.js';

function sanitizeTownName(raw, fallback = 'Sunvale') {
  const cleaned = String(raw ?? '')
    .replace(/[\x00-\x1f\x7f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
  return cleaned.length >= 2 ? cleaned : fallback;
}

const MAX_GRADE_CACHE_SIZE = 800;
const pendingFishingCasts = new Map(); // ephemeral RAM-only cast tokens (0 bytes persisted)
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

const BASIC_GRAMMAR_RE = [
  { re: /\bpeople\s+is\b/i, msg: 'Subject-verb agreement: use "people are" instead of "people is".' },
  { re: /\bstudents\s+is\b/i, msg: 'Plural agreement: use "students are" instead of "students is".' },
  { re: /\bstudents\s+has\b/i, msg: 'Plural agreement: use "students have" instead of "students has".' },
  { re: /\bgovernments?\s+should\s+\w+ing\b/i, msg: 'After modal "should", use the base verb form.' },
  { re: /\bi\s+am\s+agree\b/i, msg: 'Use "I agree" instead of "I am agree".' },
  { re: /\bmore\s+better\b/i, msg: 'Avoid "more better"; use "better".' },
  { re: /\bdont\b|\bcant\b|\bwont\b|\bdidnt\b/i, msg: 'Use full academic forms in IELTS Writing: do not, cannot, will not, did not.' }
];

const ACADEMIC_MARKERS = [
  'although', 'however', 'furthermore', 'moreover', 'consequently', 'therefore', 'nevertheless',
  'in conclusion', 'on the one hand', 'on the other hand', 'as a result', 'in the long run',
  'ensure', 'enable', 'drive', 'boost', 'maintain', 'preserve', 'combine', 'adopt', 'tackle',
  'disadvantaged', 'potential', 'inequality', 'investment', 'scholarship', 'renewable',
  'sustainable', 'responsibility', 'coordination', 'afford', 'upgrade', 'revenue', 'burden',
  'significant', 'substantial', 'widely debated', 'outweigh', 'far greater', 'pose a',
  'compels', 'transition', 'viable', 'integrate', 'nurture', 'mitigate', 'safeguard',
  'harmonious', 'indispensable', 'prosper', 'resilient', 'autonomy', 'equitably', 'prioritize'
];

const ALLOWED_TUTORIAL_TARGETS = new Set(['translation', 'truck', 'book', 'shop', 'none']);
const CURRICULUM_STOP_WORDS = new Set([
  'that', 'this', 'with', 'from', 'they', 'them', 'their', 'have', 'been', 'were',
  'will', 'would', 'could', 'should', 'into', 'about', 'more', 'very', 'also',
  'some', 'many', 'most', 'such', 'than', 'then', 'when', 'where', 'which', 'while'
]);

function normalizeAnswerCompare(text = '') {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function isSuperAdminViewer(viewer) {
  return Boolean(viewer?.isSuperAdmin);
}

function isStaffViewer(viewer) {
  return viewer?.role === 'teacher' || Boolean(viewer?.isSuperAdmin);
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
      badge: String(s.badge || `Step ${cleaned.length + 1}`).trim().slice(0, 24) || `Step ${cleaned.length + 1}`,
      title: title || `Step ${cleaned.length + 1}`,
      desc,
      targetZone: ALLOWED_TUTORIAL_TARGETS.has(rawZone) ? rawZone : 'none'
    });
  }
  return cleaned.length > 0 ? cleaned : ESSAY_TOWN_TUTORIAL_STEPS.map(s => ({ ...s }));
}

function sanitizeCustomEssays(rawCustom) {
  if (!rawCustom || typeof rawCustom !== 'object' || Array.isArray(rawCustom)) return {};
  const out = {};
  const validIds = new Set(ESSAY_TOWN_ESSAYS.map(e => e.id));
  for (const [essayId, rawSentences] of Object.entries(rawCustom)) {
    if (!validIds.has(essayId) || !Array.isArray(rawSentences) || rawSentences.length === 0) continue;
    const baseEssay = ESSAY_TOWN_ESSAYS.find(e => e.id === essayId);
    const cleaned = [];
    for (let i = 0; i < rawSentences.length && i < 16; i += 1) {
      const s = rawSentences[i];
      if (!s || typeof s !== 'object') continue;
      const vi = String(s.vi || '').trim().slice(0, 400);
      const modelEn = String(s.modelEn || '').trim().slice(0, 400);
      if (!vi || !modelEn) continue;
      const order = cleaned.length + 1;
      const defaultPhase = order <= 2 ? 'plant' : (order <= 6 ? 'process' : 'deliver');
      const phase = ['plant', 'process', 'deliver'].includes(s.phase) ? s.phase : defaultPhase;
      let keywords = Array.isArray(s.keywords)
        ? s.keywords.map(k => String(k || '').toLowerCase().trim()).filter(k => k.length >= 3).slice(0, 14)
        : [];
      if (keywords.length === 0) {
        keywords = Array.from(new Set(
          modelEn.toLowerCase().replace(/[^a-z\s'-]/g, ' ').split(/\s+/)
            .filter(w => w.length >= 4 && !CURRICULUM_STOP_WORDS.has(w))
        )).slice(0, 8);
      }
      const rawId = String(s.id || `${essayId}_s${order}`).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
      cleaned.push({
        id: rawId || `${essayId}_s${order}`,
        order,
        section: String(s.section || (phase === 'plant' ? 'Introduction' : phase === 'deliver' ? 'Conclusion' : 'Body')).trim().slice(0, 40),
        phase,
        actionLabel: String(s.actionLabel || 'Complete task').trim().slice(0, 60),
        productReward: ESSAY_TOWN_PRODUCTS[s.productReward] ? s.productReward : (baseEssay?.productReward || 'tomato'),
        vi,
        modelEn,
        vocabHint: String(s.vocabHint || '').trim().slice(0, 200),
        frameHint: String(s.frameHint || '').trim().slice(0, 200),
        keywords
      });
    }
    if (cleaned.length > 0) out[essayId] = cleaned;
  }
  return out;
}

export function normalizeEssayTownConfig(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  return {
    studentAccess: Boolean(obj.studentAccess),
    tutorialSteps: sanitizeTutorialSteps(obj.tutorialSteps),
    customEssays: sanitizeCustomEssays(obj.customEssays || obj.customChains)
  };
}

function getActiveEssays(store) {
  const custom = store?.essayTownConfig?.customEssays || {};
  return ESSAY_TOWN_ESSAYS.map(e => {
    const ov = custom[e.id];
    if (Array.isArray(ov) && ov.length > 0) {
      return { ...e, sentences: ov };
    }
    return e;
  });
}

function buildSentenceMap(essays) {
  const map = new Map();
  for (const essay of essays) {
    for (const s of (essay.sentences || [])) {
      map.set(s.id, { ...s, essayId: essay.id, chainId: essay.id });
    }
  }
  return map;
}

function generateFriendCode(store) {
  const existing = new Set(Object.keys(ESSAY_TOWN_NPC_TOWNS));
  for (const p of Object.values(store.essayTownProfiles || {})) {
    if (p?.friendCode) existing.add(p.friendCode);
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 120; attempt += 1) {
    let code = 'ET-';
    for (let i = 0; i < 4; i += 1) {
      code += chars[crypto.randomInt(chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `ET-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function sanitizeAvatar(raw) {
  const def = getDefaultEssayTownAvatar();
  if (!raw || typeof raw !== 'object') return def;
  const ok = (list, val, fallback) => (list.some(x => x.id === val) ? val : fallback);
  return {
    gender: raw.gender === 'male' ? 'male' : 'female',
    skin: ok(ESSAY_TOWN_WARDROBE.skins, raw.skin, def.skin),
    hairStyle: ok(ESSAY_TOWN_WARDROBE.hairStyles, raw.hairStyle, def.hairStyle),
    hairColor: ok(ESSAY_TOWN_WARDROBE.hairColors, raw.hairColor, def.hairColor),
    outfit: ok(ESSAY_TOWN_WARDROBE.outfits, raw.outfit, def.outfit),
    accessory: ok(ESSAY_TOWN_WARDROBE.accessories, raw.accessory, def.accessory)
  };
}

function clampCoord(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cloneDefaultPlots() {
  return ESSAY_TOWN_DEFAULT_PLOTS.map(p => ({ ...p }));
}

function ensureZoneStarterPlots(profile, zoneId) {
  const starters = ESSAY_TOWN_ZONE_STARTER_PLOTS[zoneId];
  if (!Array.isArray(starters)) return;
  if (!Array.isArray(profile.plots)) profile.plots = cloneDefaultPlots();
  const existingIds = new Set(profile.plots.map(p => p.id));
  for (const st of starters) {
    if (!existingIds.has(st.id) && profile.plots.length < 15) {
      profile.plots.push({ ...st });
    }
  }
}

function syncProfileEnergy(profile, nowMs = Date.now()) {
  const max = ESSAY_TOWN_ENERGY_MAX;
  const interval = ESSAY_TOWN_ENERGY_REGEN_MS;
  let current = Math.max(0, Math.min(max, Math.floor(Number(profile.energy ?? max))));
  let lastTs = Math.max(0, Math.floor(Number(profile.lastEnergyUpdatedAtMs) || nowMs));
  if (lastTs > nowMs) lastTs = nowMs;
  if (current < max) {
    const elapsed = nowMs - lastTs;
    const gained = Math.floor(elapsed / interval);
    if (gained > 0) {
      current = Math.min(max, current + gained);
      lastTs = current >= max ? nowMs : lastTs + gained * interval;
    }
  } else {
    lastTs = nowMs;
  }
  profile.energy = current;
  profile.lastEnergyUpdatedAtMs = lastTs;
  const nextRegenInMs = current >= max ? 0 : Math.max(0, interval - (nowMs - lastTs));
  return {
    current,
    max,
    nextRegenInMs,
    regenIntervalMs: interval
  };
}

function createFreshV2Profile(friendCode) {
  const now = Date.now();
  return {
    schemaVersion: ESSAY_TOWN_SCHEMA_VERSION,
    friendCode,
    townName: 'Sunvale',
    onboardingDone: false,
    tutorialDone: false,
    avatar: getDefaultEssayTownAvatar(),
    ownedItems: [],
    coins: 20,
    totalCoinsEarned: 20,
    xp: 0,
    energy: ESSAY_TOWN_ENERGY_MAX,
    lastEnergyUpdatedAtMs: now,
    townLevel: 1,
    unlockedZones: ['zone_1'],
    unlockedChunksByZone: getDefaultUnlockedChunksByZone(),
    unlockedEssays: ['z1_e01_education'],
    completedEssays: [],
    unlockedFactories: [],
    unlockedResidents: [],
    seeds: { wheat: 2, tomato: 2 },
    livestock: { chicken: 0, cow: 0, sheep: 0, pig: 0, bee: 0 },
    pastureJobs: {},
    decorations: [],
    inventory: {},
    consumables: {},
    nodeRespawnAt: {},
    plots: cloneDefaultPlots(),
    factoryJobs: {},
    factoryLevels: {},
    factoryBuildReadyAt: {},
    buildBag: {},
    placedItems: [],
    customPositions: {},
    sentenceScores: {},
    sentenceTexts: {},
    sentenceMistakes: {},
    phaseRewarded: {},
    qualityBonusPaid: {},
    hintsUnlocked: {},
    failCounts: {},
    traveledToNewLand: false,
    friends: ['ET-DEMO1', 'ET-DEMO2'],
    giftLog: { date: '', count: 0, targets: [] },
    fishingLog: { date: '', count: 0 },
    receivedGiftSeeds: 0
  };
}

/**
 * Safe v1/v2 -> v3 profile migration.
 * Preserves friendCode, avatar, friends, ownedItems, coins, essays, factories, plots, inventory.
 * Initializes v3 Energy (50/50), XP, consumables, nodeRespawnAt, sentenceMistakes.
 */
export function normalizeEssayTownProfile(raw, friendCodeFallback) {
  const validEssayIds = new Set(ESSAY_TOWN_ESSAYS.map(e => e.id));
  const validZoneIds = new Set(ESSAY_TOWN_ZONES.map(z => z.id));
  const validFactoryIds = new Set(ESSAY_TOWN_BUILDINGS.map(b => b.id));
  const validResidentIds = new Set(ESSAY_TOWN_RESIDENTS.map(r => r.id));
  const validDecoIds = new Set(ESSAY_TOWN_DECORATIONS.map(d => d.id));

  if (!raw || typeof raw !== 'object') {
    return createFreshV2Profile(friendCodeFallback);
  }

  const friendCode = typeof raw.friendCode === 'string' && /^ET-[A-Z0-9]{4,6}$/.test(raw.friendCode)
    ? raw.friendCode
    : friendCodeFallback;

  const isV2 = Number(raw.schemaVersion) >= 2;
  const fresh = createFreshV2Profile(friendCode);
  fresh.xp = Math.max(0, Math.min(9999999, Math.floor(Number(raw.xp) || 0)));
  fresh.energy = raw.energy !== undefined
    ? Math.max(0, Math.min(ESSAY_TOWN_ENERGY_MAX, Math.floor(Number(raw.energy) || 0)))
    : ESSAY_TOWN_ENERGY_MAX;
  fresh.lastEnergyUpdatedAtMs = Math.max(0, Math.floor(Number(raw.lastEnergyUpdatedAtMs) || Date.now()));
  fresh.traveledToNewLand = Boolean(raw.traveledToNewLand);
  if (raw.consumables && typeof raw.consumables === 'object') {
    const cleanCons = {};
    for (const [k, v] of Object.entries(raw.consumables)) {
      if (ESSAY_TOWN_ENERGY_ITEMS[k]) {
        const qty = Math.max(0, Math.min(99, Math.floor(Number(v) || 0)));
        if (qty > 0) cleanCons[k] = qty;
      }
    }
    fresh.consumables = cleanCons;
  }
  if (raw.nodeRespawnAt && typeof raw.nodeRespawnAt === 'object') {
    const validNodes = new Set(ESSAY_TOWN_MAP_NODES.map(n => n.id));
    const cleanNodes = {};
    const now = Date.now();
    for (const [k, v] of Object.entries(raw.nodeRespawnAt)) {
      if (validNodes.has(k)) {
        const ts = Math.max(0, Math.floor(Number(v) || 0));
        if (ts > now) cleanNodes[k] = ts;
      }
    }
    fresh.nodeRespawnAt = cleanNodes;
  }
  if (raw.sentenceMistakes && typeof raw.sentenceMistakes === 'object') {
    const cleanMis = {};
    for (const [k, v] of Object.entries(raw.sentenceMistakes)) {
      if (Array.isArray(v) && v.length > 0) {
        cleanMis[k] = Array.from(new Set(v.map(x => String(x).slice(0, 48)))).slice(0, 4);
      }
    }
    fresh.sentenceMistakes = cleanMis;
  }

  fresh.townName = sanitizeTownName(raw.townName, 'Sunvale');
  fresh.onboardingDone = Boolean(raw.onboardingDone);
  fresh.tutorialDone = Boolean(raw.tutorialDone);
  fresh.avatar = sanitizeAvatar(raw.avatar);
  fresh.ownedItems = Array.isArray(raw.ownedItems)
    ? Array.from(new Set(raw.ownedItems.filter(x => typeof x === 'string' && x.length < 48))).slice(0, 80)
    : [];
  fresh.friends = Array.isArray(raw.friends) && raw.friends.length > 0
    ? Array.from(new Set(raw.friends.filter(x => typeof x === 'string' && /^ET-[A-Z0-9]{4,6}$/.test(x)))).slice(0, 50)
    : ['ET-DEMO1', 'ET-DEMO2'];
  if (!fresh.friends.includes('ET-DEMO1')) fresh.friends.push('ET-DEMO1');
  if (!fresh.friends.includes('ET-DEMO2')) fresh.friends.push('ET-DEMO2');

  fresh.coins = Math.max(0, Math.min(9999999, Math.floor(Number(raw.coins) || 20)));
  fresh.totalCoinsEarned = Math.max(fresh.coins, Math.floor(Number(raw.totalCoinsEarned) || fresh.coins));

  // Gift log migration (v2 uses giftLog; v1 used visitLog)
  const rawGift = raw.giftLog && typeof raw.giftLog === 'object' ? raw.giftLog : null;
  if (rawGift) {
    fresh.giftLog = {
      date: typeof rawGift.date === 'string' ? rawGift.date.slice(0, 10) : '',
      count: Math.max(0, Math.min(ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY, Math.floor(Number(rawGift.count) || 0))),
      targets: Array.isArray(rawGift.targets)
        ? Array.from(new Set(rawGift.targets.filter(t => typeof t === 'string' && t.startsWith('ET-')))).slice(0, 20)
        : []
    };
  }
  fresh.receivedGiftSeeds = Math.max(0, Math.floor(Number(raw.receivedGiftSeeds) || 0));

  // Fishing daily log (compact)
  const rawFish = raw.fishingLog && typeof raw.fishingLog === 'object' ? raw.fishingLog : null;
  if (rawFish) {
    fresh.fishingLog = {
      date: typeof rawFish.date === 'string' ? rawFish.date.slice(0, 10) : '',
      count: Math.max(0, Math.min(ESSAY_TOWN_MAX_FISH_PER_DAY, Math.floor(Number(rawFish.count) || 0)))
    };
  }

  // Inventory & seeds
  if (raw.inventory && typeof raw.inventory === 'object') {
    const cleanInv = {};
    for (const [k, v] of Object.entries(raw.inventory)) {
      if (ESSAY_TOWN_PRODUCTS[k]) {
        const qty = Math.max(0, Math.min(999, Math.floor(Number(v) || 0)));
        if (qty > 0) cleanInv[k] = qty;
      }
    }
    fresh.inventory = cleanInv;
  }

  if (isV2) {
    fresh.unlockedZones = Array.isArray(raw.unlockedZones)
      ? Array.from(new Set(['zone_1', ...raw.unlockedZones.filter(id => validZoneIds.has(id))]))
      : ['zone_1'];
    fresh.unlockedEssays = Array.isArray(raw.unlockedEssays)
      ? Array.from(new Set(['z1_e01_education', ...raw.unlockedEssays.filter(id => validEssayIds.has(id))]))
      : ['z1_e01_education'];
    fresh.completedEssays = Array.isArray(raw.completedEssays)
      ? Array.from(new Set(raw.completedEssays.filter(id => validEssayIds.has(id))))
      : [];
    fresh.unlockedFactories = Array.isArray(raw.unlockedFactories)
      ? Array.from(new Set(raw.unlockedFactories.filter(id => validFactoryIds.has(id))))
      : [];
    fresh.unlockedResidents = Array.isArray(raw.unlockedResidents)
      ? Array.from(new Set(raw.unlockedResidents.filter(id => validResidentIds.has(id))))
      : [];
    fresh.decorations = Array.isArray(raw.decorations)
      ? Array.from(new Set(raw.decorations.filter(id => validDecoIds.has(id))))
      : [];

    if (raw.seeds && typeof raw.seeds === 'object') {
      const cleanSeeds = {};
      for (const [k, v] of Object.entries(raw.seeds)) {
        if (ESSAY_TOWN_SEEDS[k]) {
          const qty = Math.max(0, Math.min(999, Math.floor(Number(v) || 0)));
          if (qty > 0) cleanSeeds[k] = qty;
        }
      }
      fresh.seeds = cleanSeeds;
    }

    if (raw.livestock && typeof raw.livestock === 'object') {
      fresh.livestock = {
        chicken: Math.max(0, Math.min(ESSAY_TOWN_LIVESTOCK.chicken.maxCount, Math.floor(Number(raw.livestock.chicken) || 0))),
        cow: Math.max(0, Math.min(ESSAY_TOWN_LIVESTOCK.cow.maxCount, Math.floor(Number(raw.livestock.cow) || 0))),
        sheep: Math.max(0, Math.min(ESSAY_TOWN_LIVESTOCK.sheep.maxCount, Math.floor(Number(raw.livestock.sheep) || 0))),
        pig: Math.max(0, Math.min(ESSAY_TOWN_LIVESTOCK.pig.maxCount, Math.floor(Number(raw.livestock.pig) || 0))),
        bee: Math.max(0, Math.min(ESSAY_TOWN_LIVESTOCK.bee.maxCount, Math.floor(Number(raw.livestock.bee) || 0)))
      };
    }

    if (raw.pastureJobs && typeof raw.pastureJobs === 'object') {
      const cleanPJ = {};
      for (const [aid, job] of Object.entries(raw.pastureJobs)) {
        const meta = ESSAY_TOWN_LIVESTOCK[aid];
        if (!meta || !job || typeof job !== 'object') continue;
        cleanPJ[aid] = {
          productId: meta.productId,
          qty: Math.max(1, Math.min(meta.maxCount, Math.floor(Number(job.qty) || 1))),
          startedAtMs: Math.max(0, Math.floor(Number(job.startedAtMs) || 0)),
          readyAtMs: Math.max(0, Math.floor(Number(job.readyAtMs) || 0))
        };
      }
      fresh.pastureJobs = cleanPJ;
    }

    if (raw.sentenceScores && typeof raw.sentenceScores === 'object') {
      const sc = {};
      for (const [k, v] of Object.entries(raw.sentenceScores)) {
        const val = Math.max(0, Math.min(10, Math.floor(Number(v) || 0)));
        if (val > 0) sc[k] = val;
      }
      fresh.sentenceScores = sc;
    }
    if (raw.sentenceTexts && typeof raw.sentenceTexts === 'object') {
      const tx = {};
      for (const [k, v] of Object.entries(raw.sentenceTexts)) {
        if (typeof v === 'string' && v.trim()) tx[k] = v.trim().slice(0, 320);
      }
      fresh.sentenceTexts = tx;
    }
    if (raw.phaseRewarded && typeof raw.phaseRewarded === 'object') {
      const pr = {};
      for (const [k, v] of Object.entries(raw.phaseRewarded)) {
        if (v) pr[k] = true;
      }
      fresh.phaseRewarded = pr;
    }
    if (raw.qualityBonusPaid && typeof raw.qualityBonusPaid === 'object') {
      const qb = {};
      for (const [k, v] of Object.entries(raw.qualityBonusPaid)) {
        if (v) qb[k] = true;
      }
      fresh.qualityBonusPaid = qb;
    }
    if (raw.hintsUnlocked && typeof raw.hintsUnlocked === 'object') {
      const hu = {};
      for (const [k, v] of Object.entries(raw.hintsUnlocked)) {
        if (Array.isArray(v) && v.length > 0) {
          hu[k] = Array.from(new Set(v.filter(t => ['vocab', 'frame', 'model'].includes(t))));
        }
      }
      fresh.hintsUnlocked = hu;
    }
    if (raw.failCounts && typeof raw.failCounts === 'object') {
      const fc = {};
      for (const [k, v] of Object.entries(raw.failCounts)) {
        const n = Math.max(0, Math.min(99, Math.floor(Number(v) || 0)));
        if (n > 0) fc[k] = n;
      }
      fresh.failCounts = fc;
    }
    if (Array.isArray(raw.plots) && raw.plots.length > 0) {
      const cleanPlots = [];
      const seenPlotIds = new Set();
      for (const p of raw.plots) {
        if (!p || typeof p !== 'object' || cleanPlots.length >= 24) continue;
        const pid = String(p.id || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
        if (!pid || seenPlotIds.has(pid)) continue;
        seenPlotIds.add(pid);
        const zoneId = validZoneIds.has(p.zoneId) ? p.zoneId : 'zone_1';
        const seedId = p.seedId && ESSAY_TOWN_SEEDS[p.seedId] ? p.seedId : null;
        cleanPlots.push({
          id: pid,
          zoneId,
          x: clampCoord(p.x, 80, 1720, 200),
          y: clampCoord(p.y, 80, 970, 600),
          seedId,
          plantedAtMs: seedId ? Math.max(0, Math.floor(Number(p.plantedAtMs) || 0)) : 0,
          readyAtMs: seedId ? Math.max(0, Math.floor(Number(p.readyAtMs) || 0)) : 0,
          readyBuildAtMs: Math.max(0, Math.floor(Number(p.readyBuildAtMs) || 0)),
          ...(p.flip ? { flip: true } : {})
        });
      }
      if (cleanPlots.length > 0) fresh.plots = cleanPlots;
    }
    if (raw.factoryJobs && typeof raw.factoryJobs === 'object') {
      const cleanJobs = {};
      for (const [bid, job] of Object.entries(raw.factoryJobs)) {
        if (!validFactoryIds.has(bid) || !job || typeof job !== 'object') continue;
        const prodId = ESSAY_TOWN_PRODUCTS[job.productId] ? job.productId : null;
        if (!prodId) continue;
        cleanJobs[bid] = {
          productId: prodId,
          startedAtMs: Math.max(0, Math.floor(Number(job.startedAtMs) || 0)),
          readyAtMs: Math.max(0, Math.floor(Number(job.readyAtMs) || 0))
        };
      }
      fresh.factoryJobs = cleanJobs;
    }
    if (raw.factoryLevels && typeof raw.factoryLevels === 'object') {
      const cleanLvs = {};
      for (const [bid, lvRaw] of Object.entries(raw.factoryLevels)) {
        if (!validFactoryIds.has(bid)) continue;
        cleanLvs[bid] = Math.max(1, Math.min(3, Math.floor(Number(lvRaw) || 1)));
      }
      fresh.factoryLevels = cleanLvs;
    }
    for (const fid of fresh.unlockedFactories) {
      if (!fresh.factoryLevels[fid]) fresh.factoryLevels[fid] = 1;
    }
    if (raw.factoryBuildReadyAt && typeof raw.factoryBuildReadyAt === 'object') {
      const cleanBr = {};
      for (const [bid, msRaw] of Object.entries(raw.factoryBuildReadyAt)) {
        if (!validFactoryIds.has(bid)) continue;
        const ms = Math.max(0, Math.floor(Number(msRaw) || 0));
        if (ms > 0) cleanBr[bid] = ms;
      }
      fresh.factoryBuildReadyAt = cleanBr;
    }
    if (raw.buildBag && typeof raw.buildBag === 'object') {
      const cleanBag = {};
      for (const [itemId, qtyRaw] of Object.entries(raw.buildBag)) {
        if (itemId !== ESSAY_TOWN_PLOT_ITEM.id && !validDecoIds.has(itemId) && !validFactoryIds.has(itemId) && !validResidentIds.has(itemId)) continue;
        const qty = Math.max(0, Math.min(20, Math.floor(Number(qtyRaw) || 0)));
        if (qty > 0) cleanBag[itemId] = qty;
      }
      fresh.buildBag = cleanBag;
    }
    if (Array.isArray(raw.placedItems)) {
      const cleanPlaced = [];
      for (const it of raw.placedItems) {
        if (!it || typeof it !== 'object' || cleanPlaced.length >= 45) continue;
        if (!validDecoIds.has(it.itemId)) continue;
        const uid = String(it.uid || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
        if (!uid) continue;
        cleanPlaced.push({
          uid,
          itemId: it.itemId,
          zoneId: validZoneIds.has(it.zoneId) ? it.zoneId : 'zone_1',
          x: clampCoord(it.x, 80, 1720, 900),
          y: clampCoord(it.y, 80, 970, 520),
          readyBuildAtMs: Math.max(0, Math.floor(Number(it.readyBuildAtMs) || 0)),
          ...(it.flip ? { flip: true } : {})
        });
      }
      fresh.placedItems = cleanPlaced;
    }
    if (raw.customPositions && typeof raw.customPositions === 'object') {
      const cleanPos = {};
      let count = 0;
      for (const [k, pos] of Object.entries(raw.customPositions)) {
        if (count >= 40 || !pos || typeof pos !== 'object') continue;
        const key = String(k).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
        if (!key) continue;
        cleanPos[key] = {
          x: clampCoord(pos.x, 80, 1720, 900),
          y: clampCoord(pos.y, 80, 970, 520),
          ...(pos.flip ? { flip: true } : {})
        };
        count += 1;
      }
      fresh.customPositions = cleanPos;
    }
    fresh.townLevel = Math.max(1, Math.min(21, Math.floor(Number(raw.townLevel) || (fresh.completedEssays.length + 1))));
  } else {
    // v1 -> v2 clean migration: keep coins/seeds safely, start essay track at Lv.1 cleanly
    const legacySeeds = Math.max(2, Math.min(20, Math.floor(Number(raw.seeds) || 2)));
    fresh.seeds = { tomato: legacySeeds };
    fresh.townLevel = 1;
  }

  // Auto-realign legacy non-(56,30) multi-plot clusters onto the seamless diamond lattice
  realignLegacyZonePlots(fresh.plots);

  // Always auto-migrate chunk unlocks AFTER plots, placedItems, customPositions & unlockedFactories are populated
  fresh.unlockedChunksByZone = normalizeUnlockedChunksByZone(raw.unlockedChunksByZone, fresh);
  return fresh;
}

function realignLegacyZonePlots(plots) {
  if (!Array.isArray(plots)) return;
  const z1 = plots.filter(p => (p?.zoneId || 'zone_1') === 'zone_1');
  if (z1.length < 6) return;
  const x0 = Number(z1[0].x);
  const y0 = Number(z1[0].y);
  const alreadyAligned = z1.every(p => {
    const dx = Number(p.x) - x0;
    const dy = Number(p.y) - y0;
    if (Math.abs(dx % 56) !== 0 || Math.abs(dy % 30) !== 0) return false;
    const ux = dx / 56;
    const uy = dy / 30;
    return Math.abs((ux + uy) % 2) === 0;
  });
  if (alreadyAligned) return;
  z1.forEach((p, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    p.x = 272 + (col - row) * 56;
    p.y = 424 + (col + row) * 30;
  });
}

function ensureUserEssayTownProfile(store, username) {
  if (!store.essayTownProfiles || typeof store.essayTownProfiles !== 'object') {
    store.essayTownProfiles = {};
  }
  const existing = store.essayTownProfiles[username];
  const code = (existing && typeof existing.friendCode === 'string' && /^ET-[A-Z0-9]{4,6}$/.test(existing.friendCode))
    ? existing.friendCode
    : generateFriendCode(store);
  const normalized = normalizeEssayTownProfile(existing, code);
  store.essayTownProfiles[username] = normalized;
  return normalized;
}

function computeProfileStats(profile) {
  const scores = Object.values(profile?.sentenceScores || {}).filter(v => Number(v) > 0);
  const avgScore = scores.length > 0
    ? Number((scores.reduce((a, b) => a + Number(b), 0) / scores.length).toFixed(1))
    : 0;
  const completedEssaysCount = Array.isArray(profile?.completedEssays) ? profile.completedEssays.length : 0;
  const zone1Ids = new Set(ESSAY_TOWN_ESSAYS.filter(e => e.zoneId === 'zone_1').map(e => e.id));
  const completedZone1EssaysCount = Array.isArray(profile?.completedEssays)
    ? profile.completedEssays.filter(id => zone1Ids.has(id)).length
    : 0;
  const totalSeeds = Object.values(profile?.seeds || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  const xpInfo = getXpProgress(profile?.xp || 0);
  const townLevel = Math.max(1, Number(profile?.townLevel) || 1, xpInfo.level);
  const canTravel = completedZone1EssaysCount >= ESSAY_TOWN_TOWN1_ESSAY_TARGET;
  return {
    townLevel,
    xp: xpInfo.xp,
    xpInfo,
    totalCoins: Math.max(0, Number(profile?.coins) || 0),
    avgScore,
    completedEssaysCount,
    completedZone1EssaysCount,
    totalEssaysInZone1: ESSAY_TOWN_TOWN1_ESSAY_TARGET,
    totalEssaysAll: ESSAY_TOWN_ESSAYS.length,
    canTravelToTown2: canTravel,
    traveledToNewLand: Boolean(profile?.traveledToNewLand),
    factoriesCount: Array.isArray(profile?.unlockedFactories) ? profile.unlockedFactories.length : 0,
    residentsCount: Array.isArray(profile?.unlockedResidents) ? profile.unlockedResidents.length : 0,
    totalSeeds
  };
}

function classifySentenceMistakeTags(errors = []) {
  const tags = [];
  for (const e of errors) {
    const s = String(e || '').toLowerCase();
    if (s.includes('chính tả') || s.includes('spelling') || s.includes('typo') || s.includes('viết sai')) tags.push('Spelling');
    else if (s.includes('ngữ pháp') || s.includes('số nhiều') || s.includes('hòa hợp') || s.includes('grammar') || s.includes('should')) tags.push('Grammar');
    else if (s.includes('ngắn') || s.includes('short') || s.includes('đủ ý') || s.includes('meaning')) tags.push('Content & Length');
    else if (s.includes('học thuật') || s.includes('viết tắt') || s.includes('formal') || s.includes('do not')) tags.push('Academic Tone');
    else if (s.includes('giống hệt')) continue;
    else tags.push('Vocabulary');
  }
  return Array.from(new Set(tags)).slice(0, 3);
}

function buildLibraryPayload(essays, profile) {
  let translatedSentencesCount = 0;
  let totalWordsWritten = 0;
  let scoreSum = 0;
  let highBandCount = 0;
  const errorCounts = {};
  const completedSet = new Set(profile?.completedEssays || []);
  const unlockedSet = new Set(profile?.unlockedEssays || ['z1_e01_education']);

  const essayItems = essays.map(essay => {
    const sectionsMap = new Map();
    const rawSentences = essay.sentences || [];
    const unlocked = unlockedSet.has(essay.id);
    let scoredCount = 0;
    let essayScoreSum = 0;
    let essayWords = 0;
    for (const s of rawSentences) {
      const sc = Number(profile?.sentenceScores?.[s.id] || 0);
      if (sc > 0) scoredCount += 1;
    }
    const completed = completedSet.has(essay.id) || (rawSentences.length > 0 && scoredCount === rawSentences.length);
    const sentenceRows = rawSentences.map(s => {
      const score = Number(profile?.sentenceScores?.[s.id] || 0);
      const studentText = String(profile?.sentenceTexts?.[s.id] || '').trim();
      const words = studentText ? studentText.split(/\s+/).filter(Boolean).length : 0;
      const hints = Array.isArray(profile?.hintsUnlocked?.[s.id]) ? profile.hintsUnlocked[s.id] : [];
      const modelUnlocked = unlocked && (completed || score >= 7 || hints.includes('model'));
      const safeModelEn = modelUnlocked ? s.modelEn : '';
      const safeVi = unlocked ? s.vi : '';
      if (score > 0) {
        essayScoreSum += score;
        translatedSentencesCount += 1;
        scoreSum += score;
        if (score >= 9) highBandCount += 1;
      }
      if (words > 0) {
        totalWordsWritten += words;
        essayWords += words;
      }
      const tags = Array.isArray(profile?.sentenceMistakes?.[s.id]) ? profile.sentenceMistakes[s.id] : [];
      for (const tg of tags) {
        errorCounts[tg] = (errorCounts[tg] || 0) + 1;
      }
      const secKey = s.section || 'Body';
      if (!sectionsMap.has(secKey)) sectionsMap.set(secKey, []);
      sectionsMap.get(secKey).push({
        id: s.id,
        order: s.order,
        score,
        studentText,
        modelEn: safeModelEn,
        modelUnlocked,
        vi: safeVi
      });
      return {
        id: s.id,
        order: s.order,
        section: secKey,
        vi: safeVi,
        studentText,
        modelEn: safeModelEn,
        modelUnlocked,
        score,
        canPolish: unlocked && score < 10
      };
    });

    const paragraphs = Array.from(sectionsMap.entries()).map(([section, items]) => ({
      section,
      studentText: items.map(it => it.studentText).filter(Boolean).join(' '),
      modelText: items.filter(it => it.modelUnlocked).map(it => it.modelEn).filter(Boolean).join(' '),
      modelUnlockedCount: items.filter(it => it.modelUnlocked).length,
      totalCount: items.length
    }));

    return {
      id: essay.id,
      zoneId: essay.zoneId,
      level: essay.level,
      topic: essay.topic,
      title: essay.title,
      shortTitle: essay.shortTitle,
      unlocked,
      completed,
      scoredCount,
      modelUnlockedCount: sentenceRows.filter(r => r.modelUnlocked).length,
      totalSentences: sentenceRows.length,
      avgScore: scoredCount > 0 ? Number((essayScoreSum / scoredCount).toFixed(1)) : 0,
      wordCount: essayWords,
      paragraphs,
      sentences: sentenceRows
    };
  });

  const zone1Completed = essayItems.filter(e => e.zoneId === 'zone_1' && e.completed).length;
  const commonErrors = Object.entries(errorCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, count]) => ({ category, count }));

  return {
    ok: true,
    serverNowMs: Date.now(),
    stats: {
      completedEssaysCount: essayItems.filter(e => e.completed).length,
      zone1CompletedCount: zone1Completed,
      totalTown1Essays: ESSAY_TOWN_TOWN1_ESSAY_TARGET,
      totalEssaysAll: essayItems.length,
      translatedSentencesCount,
      totalWordsWritten,
      avgScore: translatedSentencesCount > 0 ? Number((scoreSum / translatedSentencesCount).toFixed(1)) : 0,
      highBandCount,
      commonErrors
    },
    essays: essayItems
  };
}

function buildCompactFriendCard(entry) {
  const st = entry.isNpc ? {
    townLevel: entry.townLevel,
    totalCoins: entry.totalCoins,
    avgScore: entry.avgScore,
    completedEssaysCount: entry.completedEssaysCount,
    factoriesCount: (entry.unlockedFactories || []).length,
    residentsCount: (entry.unlockedResidents || []).length
  } : computeProfileStats(entry.profile);
  return {
    friendCode: entry.friendCode,
    displayName: entry.displayName,
    townName: entry.isNpc ? (entry.townName || entry.displayName) : (entry.profile.townName || 'Sunvale'),
    isNpc: Boolean(entry.isNpc),
    townLevel: st.townLevel,
    totalCoins: st.totalCoins,
    completedEssaysCount: st.completedEssaysCount,
    totalEssaysInZone1: ESSAY_TOWN_TOWN1_ESSAY_TARGET,
    factoriesCount: st.factoriesCount,
    residentsCount: st.residentsCount,
    avgScore: st.avgScore,
    avatar: entry.isNpc ? entry.avatar : entry.profile.avatar
  };
}

function resolveDisplayName(users, username) {
  if (!users) return username;
  if (Array.isArray(users)) {
    const u = users.find(x => x?.username === username);
    return u?.displayName || u?.name || username;
  }
  if (typeof users === 'object') {
    const u = users[username];
    return u?.displayName || u?.name || username;
  }
  return username;
}

function findTownByFriendCode(store, friendCodeRaw) {
  const code = String(friendCodeRaw || '').trim().toUpperCase();
  if (!code) return null;
  if (ESSAY_TOWN_NPC_TOWNS[code]) {
    const npc = ESSAY_TOWN_NPC_TOWNS[code];
    return {
      isNpc: true,
      friendCode: npc.friendCode,
      username: npc.username,
      displayName: npc.displayName,
      npc
    };
  }
  for (const [username, prof] of Object.entries(store.essayTownProfiles || {})) {
    if (String(prof?.friendCode || '').toUpperCase() === code) {
      return {
        isNpc: false,
        friendCode: prof.friendCode,
        username,
        displayName: resolveDisplayName(store.users, username),
        profile: ensureUserEssayTownProfile(store, username)
      };
    }
  }
  return null;
}

/**
 * STRICT PRIVACY visit payload:
 * Never includes sentenceTexts, sentenceScores, essays, chains, hintsUnlocked, or inventory.
 */
function buildPrivacySafeVisitTown(target) {
  if (target.isNpc) {
    const npc = target.npc;
    return {
      friendCode: npc.friendCode,
      displayName: npc.displayName,
      townName: npc.townName || npc.displayName,
      isNpc: true,
      townLevel: npc.townLevel,
      totalCoins: npc.totalCoins,
      completedEssaysCount: npc.completedEssaysCount,
      totalEssaysInZone1: ESSAY_TOWN_TOWN1_ESSAY_TARGET,
      unlockedZones: [...npc.unlockedZones],
      unlockedChunksByZone: getAllChunkIdsByZone(),
      unlockedFactories: [...npc.unlockedFactories],
      unlockedResidents: [...npc.unlockedResidents],
      livestockOwned: { ...npc.livestockOwned },
      decorationsOwned: [...npc.decorationsOwned],
      avgScore: npc.avgScore,
      avatar: { ...npc.avatar }
    };
  }
  const p = target.profile;
  const st = computeProfileStats(p);
  return {
    friendCode: p.friendCode,
    displayName: target.displayName,
    townName: p.townName || 'Sunvale',
    isNpc: false,
    townLevel: st.townLevel,
    totalCoins: st.totalCoins,
    completedEssaysCount: st.completedEssaysCount,
    totalEssaysInZone1: ESSAY_TOWN_TOWN1_ESSAY_TARGET,
    unlockedZones: [...(p.unlockedZones || ['zone_1'])],
    unlockedChunksByZone: p.unlockedChunksByZone || getDefaultUnlockedChunksByZone(),
    unlockedFactories: [...(p.unlockedFactories || [])],
    unlockedResidents: [...(p.unlockedResidents || [])],
    livestockOwned: {
      chicken: Number(p.livestock?.chicken || 0),
      cow: Number(p.livestock?.cow || 0),
      sheep: Number(p.livestock?.sheep || 0),
      pig: Number(p.livestock?.pig || 0),
      bee: Number(p.livestock?.bee || 0)
    },
    decorationsOwned: [...(p.decorations || [])],
    plots: (p.plots || []).map(pl => ({
      id: pl.id,
      zoneId: pl.zoneId,
      x: pl.x,
      y: pl.y,
      seedId: pl.seedId || null,
      readyAtMs: Number(pl.readyAtMs || 0),
      readyBuildAtMs: Number(pl.readyBuildAtMs || 0),
      ...(pl.flip ? { flip: true } : {})
    })),
    placedItems: (p.placedItems || []).map(it => ({ ...it })),
    customPositions: { ...(p.customPositions || {}) },
    avgScore: st.avgScore,
    avatar: { ...p.avatar }
  };
}

/**
 * Tightened EssayTown v2 Deterministic Grader (0 / 1-3 / 4-6 / 7-10 Xu):
 * - 0 Xu: empty, Vietnamese diacritics, too short (< 3 words), or off-topic.
 * - 1-3 Xu: weak/basic (typos, basic grammar errors, low keyword coverage).
 * - 4-6 Xu: fair/simple (correct meaning, clean grammar, limited Band 8+ language).
 * - 7-10 Xu: strong/Band 8-9 (high coverage, academic markers, clean mechanics).
 */
export function gradeEssayTownSentenceDeterministic(sentence, userTextRaw) {
  const userText = String(userTextRaw || '').trim();
  if (!userText || userText.length < 4) {
    return {
      score: 0,
      passed: false,
      tier: 'fail',
      errors: ['Sentence is blank or too short.'],
      suggestion: 'Translate the full Vietnamese prompt into a complete English sentence.',
      summaryVi: 'Not passed (0 Coins): Please enter a complete English sentence.',
      source: 'deterministic'
    };
  }
  if (VIETNAMESE_DIACRITIC_RE.test(userText)) {
    return {
      score: 0,
      passed: false,
      tier: 'fail',
      errors: ['Vietnamese diacritic characters detected in your answer.'],
      suggestion: 'Please write entirely in IELTS English.',
      summaryVi: 'Not passed (0 Coins): Answer must be in English.',
      source: 'deterministic'
    };
  }

  const lower = userText.toLowerCase();
  const words = lower.match(/[a-z'-]+/g) || [];
  if (words.length < 3) {
    return {
      score: 0,
      passed: false,
      tier: 'fail',
      errors: ['Sentence is too short (under 3 words).'],
      suggestion: 'Expand into a full sentence using the hints.',
      summaryVi: 'Not passed (0 Coins): Sentence is too short.',
      source: 'deterministic'
    };
  }

  const alphaOnly = lower.replace(/[^a-z]/g, '');
  if (alphaOnly.length < 8 || /(.)\1{4,}/.test(alphaOnly)) {
    return {
      score: 0,
      passed: false,
      tier: 'fail',
      errors: ['Repeated or nonsensical characters detected.'],
      suggestion: 'Write a meaningful English sentence matching the prompt.',
      summaryVi: 'Not passed (0 Coins): Nonsensical input.',
      source: 'deterministic'
    };
  }

  const keywords = Array.isArray(sentence?.keywords) ? sentence.keywords.map(k => String(k).toLowerCase()) : [];
  let matchedKw = 0;
  for (const kw of keywords) {
    if (lower.includes(kw)) matchedKw += 1;
    else if (kw.length >= 5 && lower.includes(kw.slice(0, 4))) matchedKw += 0.6;
  }
  const kwRatio = keywords.length > 0 ? matchedKw / keywords.length : 0.5;

  const modelWords = (String(sentence?.modelEn || '').toLowerCase().match(/[a-z]{4,}/g) || [])
    .filter(w => !CURRICULUM_STOP_WORDS.has(w));
  const modelOverlap = modelWords.length > 0
    ? modelWords.filter(w => lower.includes(w.slice(0, 4))).length / modelWords.length
    : kwRatio;
  const relevance = Math.max(kwRatio, modelOverlap * 0.9);

  if (relevance < 0.22 && words.length < 18) {
    return {
      score: 0,
      passed: false,
      tier: 'fail',
      errors: ['Content does not match the key meaning of the prompt.'],
      suggestion: sentence?.vocabHint
        ? `Try using these keywords: ${sentence.vocabHint}`
        : 'Read the prompt carefully and translate the main idea.',
      summaryVi: 'Not passed (0 Coins): Off-topic or missing key meaning.',
      source: 'deterministic'
    };
  }

  // Detect typos & basic grammar errors
  const errors = [];
  for (const w of words) {
    if (COMMON_TYPOS[w]) {
      errors.push(`Spelling: "${w}" -> "${COMMON_TYPOS[w]}"`);
    }
  }
  for (const rule of BASIC_GRAMMAR_RE) {
    if (rule.re.test(userText)) {
      errors.push(rule.msg);
    }
  }
  if (/^[a-z]/.test(userText)) {
    errors.push('Missing capital letter at the start of the sentence.');
  }
  if (!/[.!?]$/.test(userText)) {
    errors.push('Missing ending punctuation mark.');
  }
  if (/\bi\b/.test(userText)) {
    errors.push('Pronoun "I" must be capitalized.');
  }

  const academicHits = ACADEMIC_MARKERS.filter(m => lower.includes(m)).length;
  const hasClause = /\b(because|although|while|when|which|that|if|whereas|provided)\b/i.test(userText);

  // Strict v2 rubric: 1-3 (weak), 4-6 (fair), 7-10 (strong/Band 8-9)
  let score;
  if (errors.length >= 2 || relevance < 0.36 || words.length < 7) {
    // Weak tier: 1-3 Xu
    score = errors.length >= 3 || relevance < 0.28 ? 1 : (errors.length === 2 ? 2 : 3);
  } else if (errors.length === 1 || relevance < 0.6 || academicHits === 0) {
    // Fair tier: 4-6 Xu
    if (errors.length === 1 && relevance < 0.5) score = 4;
    else if (errors.length === 1 || relevance < 0.52) score = 5;
    else score = 6;
  } else {
    // Strong / Band 8-9 tier: 7-10 Xu
    score = 7;
    if (relevance >= 0.7 || academicHits >= 2) score += 1;
    if (hasClause && words.length >= 12) score += 1;
    if (relevance >= 0.8 && academicHits >= 2 && words.length >= 13) score += 1;
    score = Math.min(10, score);
  }

  const tier = score >= 7 ? 'strong' : (score >= 4 ? 'fair' : 'weak');
  const summaryVi = tier === 'strong'
    ? `Excellent (${score}/10 Coins): Natural phrasing, solid grammar, and strong academic vocabulary.`
    : tier === 'fair'
    ? `Good (${score}/10 Coins): Accurate core meaning; upgrade collocations or structure to reach 7-10 Coins.`
    : `Basic (${score}/10 Coins): Fix spelling/grammar and follow the core meaning more closely.`;

  const suggestion = errors.length > 0
    ? `Fix the listed issues and rewrite to earn extra Coins (up to 10/sentence).`
    : (score < 7 && sentence?.vocabHint
      ? `Upgrade your sentence with academic phrases: ${sentence.vocabHint}`
      : 'Great sentence! Finish the remaining sentences to deliver the order.');

  return {
    score,
    passed: score >= 1,
    tier,
    errors: errors.slice(0, 5),
    suggestion,
    summaryVi,
    source: 'deterministic'
  };
}

function getGradeCache(store) {
  if (!store._essayTownGradeCache || !(store._essayTownGradeCache instanceof Map)) {
    store._essayTownGradeCache = new Map();
  }
  return store._essayTownGradeCache;
}

async function gradeSentenceWithCache({ store, sentence, userText, getEffectiveGeminiKey, callGeminiServerJson }) {
  const cleanText = String(userText || '').trim().slice(0, 480);
  const hash = crypto
    .createHash('sha256')
    .update(`v2|${sentence.id}|${cleanText.toLowerCase()}`)
    .digest('hex');

  const cache = getGradeCache(store);
  if (cache.has(hash)) {
    return { ...cache.get(hash), cached: true };
  }

  const det = gradeEssayTownSentenceDeterministic(sentence, cleanText);
  let result = det;

  if (det.score > 0 && typeof getEffectiveGeminiKey === 'function' && typeof callGeminiServerJson === 'function') {
    const apiKey = getEffectiveGeminiKey();
    if (apiKey) {
      try {
        const prompt = `You are a strict IELTS Writing examiner for EssayTown.
Grade the Vietnamese -> English translation on a strict 0-10 Coins scale:
- 0 Coins: contains Vietnamese, nonsensical, or off-topic.
- 1-3 Coins: weak/basic (spelling/grammar errors or missing key idea).
- 4-6 Coins: fair (accurate core meaning and basic grammar, simple phrasing).
- 7-10 Coins: strong / Band 8.0-9.0 (accurate, cohesive, strong collocations).
Write all feedback fields (errors, suggestion, summaryVi) concisely in English.

Vietnamese prompt: "${sentence.vi}"
Reference model: "${sentence.modelEn}"
Student answer: "${cleanText}"

Return ONLY JSON:
{"score":0,"errors":["..."],"suggestion":"...","summaryVi":"..."}`;
        const aiRes = await callGeminiServerJson(apiKey, prompt, { temperature: 0.1, maxTokens: 320 });
        const parsedScore = Math.max(0, Math.min(10, Math.round(Number(aiRes?.score))));
        if (Number.isFinite(parsedScore)) {
          const tier = parsedScore === 0 ? 'fail' : (parsedScore >= 7 ? 'strong' : (parsedScore >= 4 ? 'fair' : 'weak'));
          result = {
            score: parsedScore,
            passed: parsedScore >= 1,
            tier,
            errors: Array.isArray(aiRes?.errors) ? aiRes.errors.map(x => String(x).slice(0, 140)).slice(0, 5) : [],
            suggestion: String(aiRes?.suggestion || det.suggestion).slice(0, 260),
            summaryVi: String(aiRes?.summaryVi || det.summaryVi).slice(0, 260),
            source: 'gemini'
          };
        }
      } catch {
        result = det;
      }
    }
  }

  if (cache.size >= MAX_GRADE_CACHE_SIZE) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(hash, result);
  return { ...result, cached: false };
}

function getEssayProgress(profile, essay) {
  const sentences = essay?.sentences || [];
  let scoredCount = 0;
  let scoreSum = 0;
  for (const s of sentences) {
    const sc = Number(profile.sentenceScores?.[s.id] || 0);
    if (sc > 0) {
      scoredCount += 1;
      scoreSum += sc;
    }
  }
  const avgScore = scoredCount > 0 ? Number((scoreSum / scoredCount).toFixed(1)) : 0;
  return {
    total: sentences.length,
    scoredCount,
    scoreSum,
    avgScore,
    allDone: sentences.length > 0 && scoredCount === sentences.length,
    delivered: (profile.completedEssays || []).includes(essay.id)
  };
}

function buildPublicEssayList(essays, profile) {
  return essays.map(e => {
    const prog = getEssayProgress(profile, e);
    return {
      ...e,
      unlocked: (profile.unlockedEssays || []).includes(e.id),
      delivered: prog.delivered,
      progress: prog
    };
  });
}

function buildTournamentPublicView(t, viewerUsername, users = {}) {
  const totalSentences = (t.sentences || []).length;
  const rows = [];
  for (const [uname, entry] of Object.entries(t.entries || {})) {
    const scores = Object.values(entry.sentenceScores || {}).map(Number);
    const completedCount = scores.filter(s => s > 0).length;
    const avgScore = completedCount > 0
      ? Number((scores.reduce((a, b) => a + b, 0) / completedCount).toFixed(2))
      : 0;
    const finished = Boolean(entry.finishedAtMs) && completedCount === totalSentences;
    const elapsedMs = finished ? Math.max(0, entry.finishedAtMs - entry.startedAtMs) : null;
    const eligible = finished && avgScore >= (t.minAvgScore || ESSAY_TOWN_TOURNAMENT_MIN_AVG);
    rows.push({
      username: uname,
      displayName: resolveDisplayName(users, uname),
      completedCount,
      totalSentences,
      avgScore,
      elapsedMs,
      eligible,
      rewardPaid: Boolean(entry.rewardPaid),
      rewardCoins: Number(entry.rewardCoins || 0),
      isMe: uname === viewerUsername
    });
  }

  const eligibleRows = rows.filter(r => r.eligible).sort((a, b) => {
    if (Math.abs(a.elapsedMs - b.elapsedMs) < 5000) return b.avgScore - a.avgScore;
    return a.elapsedMs - b.elapsedMs;
  });
  const pendingRows = rows.filter(r => !r.eligible).sort((a, b) => {
    if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
    return b.avgScore - a.avgScore;
  });

  eligibleRows.forEach((r, idx) => { r.rank = idx + 1; });
  pendingRows.forEach(r => { r.rank = null; });

  const myEntryRaw = t.entries?.[viewerUsername] || null;
  const myEntry = myEntryRaw ? {
    startedAtMs: myEntryRaw.startedAtMs,
    finishedAtMs: myEntryRaw.finishedAtMs || null,
    sentenceScores: { ...(myEntryRaw.sentenceScores || {}) },
    sentenceTexts: { ...(myEntryRaw.sentenceTexts || {}) },
    rewardPaid: Boolean(myEntryRaw.rewardPaid),
    rewardCoins: Number(myEntryRaw.rewardCoins || 0)
  } : null;

  return {
    id: t.id,
    title: t.title,
    essayId: t.essayId || t.chainId,
    status: t.status,
    createdAtMs: t.createdAtMs,
    endsAtMs: t.endsAtMs,
    minAvgScore: t.minAvgScore || ESSAY_TOWN_TOURNAMENT_MIN_AVG,
    finalized: Boolean(t.finalized),
    prizes: { ...t.prizes },
    sentences: (t.sentences || []).map(s => ({
      id: s.id,
      order: s.order,
      section: s.section,
      vi: s.vi
    })),
    myEntry,
    leaderboard: [...eligibleRows, ...pendingRows]
  };
}

function buildStatePayload({ store, viewer, profile }) {
  const nowMs = Date.now();
  const energyInfo = syncProfileEnergy(profile, nowMs);
  const isStaff = isStaffViewer(viewer);
  const isSuperAdmin = isSuperAdminViewer(viewer);
  const essays = getActiveEssays(store);
  const stats = computeProfileStats(profile);
  const today = getTodayIsoDate();
  const giftToday = profile.giftLog?.date === today ? profile.giftLog : { date: today, count: 0, targets: [] };

  const friendsList = [];
  for (const code of (profile.friends || [])) {
    const found = findTownByFriendCode(store, code);
    if (!found) continue;
    if (found.isNpc) friendsList.push(buildCompactFriendCard(found.npc));
    else friendsList.push(buildCompactFriendCard({ ...found, isNpc: false }));
  }

  return {
    ok: true,
    schemaVersion: ESSAY_TOWN_SCHEMA_VERSION,
    serverNowMs: nowMs,
    viewer: {
      username: viewer.username,
      displayName: viewer.displayName || viewer.username,
      role: viewer.role,
      isStaff,
      isSuperAdmin
    },
    config: {
      studentAccess: Boolean(store.essayTownConfig?.studentAccess),
      tutorialSteps: store.essayTownConfig?.tutorialSteps || ESSAY_TOWN_TUTORIAL_STEPS,
      customEssayIds: Object.keys(store.essayTownConfig?.customEssays || {}),
      graderMode: typeof store._geminiKey === 'string' && store._geminiKey ? 'gemini' : 'deterministic'
    },
    profile,
    energyInfo,
    xpInfo: stats.xpInfo,
    town1Progress: {
      completed: stats.completedZone1EssaysCount,
      total: ESSAY_TOWN_TOWN1_ESSAY_TARGET,
      canTravel: stats.canTravelToTown2
    },
    stats,
    zones: ESSAY_TOWN_ZONES,
    essays: buildPublicEssayList(essays, profile),
    chains: buildPublicEssayList(essays, profile),
    friends: friendsList,
    giftQuota: {
      usedToday: giftToday.count,
      maxPerDay: ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY,
      giftedTargetsToday: giftToday.targets
    },
    tournaments: (store.essayTownTournaments || []).map(t => buildTournamentPublicView(t, viewer.username, store.users))
  };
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
  if (!store.essayTownConfig) {
    store.essayTownConfig = normalizeEssayTownConfig({ studentAccess: false });
  }
  if (!store.essayTownProfiles || typeof store.essayTownProfiles !== 'object') {
    store.essayTownProfiles = {};
  }
  if (!Array.isArray(store.essayTownTournaments)) {
    store.essayTownTournaments = [];
  }

  // 1. Auth gate
  if (!viewer) {
    sendJsonResponse(res, 401, { ok: false, error: 'Please sign in to access EssayTown.' });
    return true;
  }

  const isSuperAdmin = isSuperAdminViewer(viewer);
  const isStaff = isStaffViewer(viewer);
  const studentAccess = Boolean(store.essayTownConfig.studentAccess);

  // 2. Strict LIVE lock for students & guests (Admins & Teachers always have testing access)
  if (!isStaff && !studentAccess) {
    sendJsonResponse(res, 403, {
      ok: false,
      code: 'ESSAYTOWN_LOCKED',
      error: 'EssayTown is currently in internal testing for Admins & Teachers.'
    });
    return true;
  }

  const save = () => {
    if (typeof persistStore === 'function') persistStore();
  };

  try {
    const profile = ensureUserEssayTownProfile(store, viewer.username);
    const activeEssays = getActiveEssays(store);
    const sentenceMap = buildSentenceMap(activeEssays);

    // 1. GET /essaytown/state
    if (req.method === 'GET' && reqUrl === '/essaytown/state') {
      sendJsonResponse(res, 200, buildStatePayload({ store, viewer, profile }));
      return true;
    }

    // 2. POST /essaytown/admin/config
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/config') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Only Admins or Teachers can configure EssayTown.' });
        return true;
      }
      const body = await readJsonBody(req);
      if (typeof body?.studentAccess === 'boolean') {
        if (!isSuperAdmin) {
          sendJsonResponse(res, 403, {
            ok: false,
            code: 'SUPER_ADMIN_ONLY',
            error: 'Only Super Admin can toggle EssayTown access.'
          });
          return true;
        }
        store.essayTownConfig.studentAccess = body.studentAccess;
      }
      if (Array.isArray(body?.tutorialSteps)) {
        store.essayTownConfig.tutorialSteps = sanitizeTutorialSteps(body.tutorialSteps);
      }
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        config: {
          studentAccess: store.essayTownConfig.studentAccess,
          tutorialSteps: store.essayTownConfig.tutorialSteps
        }
      });
      return true;
    }

    // 3. POST /essaytown/admin/reset-test (Admin & Teacher resets own town to Lv.1 for QA)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/reset-test') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Only Admins or Teachers can reset their test town.' });
        return true;
      }
      const keepCode = profile.friendCode;
      const keepAvatar = profile.avatar;
      const keepFriends = profile.friends;
      const fresh = createFreshV2Profile(keepCode);
      fresh.avatar = keepAvatar;
      fresh.friends = keepFriends;
      fresh.onboardingDone = true;
      store.essayTownProfiles[viewer.username] = fresh;
      save();
      sendJsonResponse(res, 200, buildStatePayload({ store, viewer, profile: fresh }));
      return true;
    }

    // 4. POST /essaytown/admin/sandbox (Super Admin QA grant)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/sandbox') {
      if (!isSuperAdmin) {
        sendJsonResponse(res, 403, { ok: false, code: 'SUPER_ADMIN_ONLY', error: 'Super Admin required for Sandbox.' });
        return true;
      }
      const body = await readJsonBody(req);
      if (body?.action === 'grant_all') {
        profile.coins = Math.max(profile.coins, 5000);
        profile.totalCoinsEarned = Math.max(profile.totalCoinsEarned, 5000);
        for (const seedId of Object.keys(ESSAY_TOWN_SEEDS)) {
          profile.seeds[seedId] = Math.max(Number(profile.seeds[seedId] || 0), 20);
        }
      } else if (body?.action === 'unlock_all') {
        profile.onboardingDone = true;
        profile.tutorialDone = true;
        profile.coins = Math.max(profile.coins, 9999);
        profile.totalCoinsEarned = Math.max(profile.totalCoinsEarned, 9999);
        profile.townLevel = 21;
        profile.unlockedZones = ESSAY_TOWN_ZONES.filter(z => !z.comingSoon).map(z => z.id);
        profile.unlockedChunksByZone = getAllChunkIdsByZone();
        profile.unlockedEssays = activeEssays.map(e => e.id);
        profile.completedEssays = activeEssays.map(e => e.id);
        profile.unlockedFactories = ESSAY_TOWN_BUILDINGS.map(b => b.id);
        profile.unlockedResidents = ESSAY_TOWN_RESIDENTS.map(r => r.id);
        profile.decorations = ESSAY_TOWN_DECORATIONS.map(d => d.id);
        profile.consumables = { ...(profile.consumables || {}), energy_drink: 3, berry_snack: 3, speed_fertilizer: 5, expansion_coupon: 2 };
        profile.livestock = { chicken: 4, cow: 3, sheep: 3, pig: 3, bee: 3 };
        for (const seedId of Object.keys(ESSAY_TOWN_SEEDS)) {
          profile.seeds[seedId] = Math.max(Number(profile.seeds[seedId] || 0), 25);
        }
        for (const prodId of Object.keys(ESSAY_TOWN_PRODUCTS)) {
          profile.inventory[prodId] = Math.max(Number(profile.inventory[prodId] || 0), 5);
        }
        ensureZoneStarterPlots(profile, 'zone_2');
        ensureZoneStarterPlots(profile, 'zone_4');
        const now = Date.now();
        // Exact seamless 4x3 isometric diamond grid matched to map road angle (basis +56,+30 and -56,+30, anchored on (272,484))
        const showcaseZ1Plots = [
          { id: 'plot_1', zoneId: 'zone_1', x: 272, y: 424, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_2', zoneId: 'zone_1', x: 328, y: 454, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_3', zoneId: 'zone_1', x: 384, y: 484, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_4', zoneId: 'zone_1', x: 440, y: 514, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_5', zoneId: 'zone_1', x: 216, y: 454, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_6', zoneId: 'zone_1', x: 272, y: 484, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_7', zoneId: 'zone_1', x: 328, y: 514, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_8', zoneId: 'zone_1', x: 384, y: 544, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_9', zoneId: 'zone_1', x: 160, y: 484, seedId: 'tomato', plantedAtMs: now - 200000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_10', zoneId: 'zone_1', x: 216, y: 514, seedId: 'tomato', plantedAtMs: now - 200000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_11', zoneId: 'zone_1', x: 272, y: 544, seedId: 'carrot', plantedAtMs: now - 350000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_12', zoneId: 'zone_1', x: 328, y: 574, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
        ];
        const z2Plots = (profile.plots || []).filter(p => (p.zoneId || 'zone_1') === 'zone_2');
        if (!z2Plots.some(p => p.id === 'z2_plot_2')) {
          z2Plots.push({ id: 'z2_plot_2', zoneId: 'zone_2', x: 328, y: 514, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 });
        }
        profile.plots = [...showcaseZ1Plots, ...z2Plots].slice(0, 24);
        profile.pastureJobs = {
          chicken: { productId: 'egg', qty: 4, startedAtMs: now - 60000, readyAtMs: now - 1000 },
          cow: { productId: 'milk', qty: 3, startedAtMs: now - 80000, readyAtMs: now - 1000 },
          sheep: { productId: 'wool', qty: 3, startedAtMs: now - 90000, readyAtMs: now - 1000 },
          pig: { productId: 'bacon', qty: 3, startedAtMs: now - 100000, readyAtMs: now - 1000 },
          bee: { productId: 'honey', qty: 3, startedAtMs: now - 120000, readyAtMs: now - 1000 }
        };
        const qaShowcaseItems = [
          { uid: 'qa_z1_wind', itemId: 'deco_windmill', zoneId: 'zone_1', x: 1410, y: 792, readyBuildAtMs: 0 },
          { uid: 'qa_z1_fount', itemId: 'deco_fountain', zoneId: 'zone_1', x: 485, y: 695, readyBuildAtMs: 0 },
          { uid: 'qa_z1_flow', itemId: 'deco_flower_bed', zoneId: 'zone_1', x: 405, y: 695, readyBuildAtMs: 0 },
          { uid: 'qa_z1_bench', itemId: 'deco_wooden_bench', zoneId: 'zone_1', x: 1225, y: 652, readyBuildAtMs: 0 },
          { uid: 'qa_z2_wind', itemId: 'deco_windmill', zoneId: 'zone_2', x: 1410, y: 792, readyBuildAtMs: 0 },
          { uid: 'qa_z2_gaz', itemId: 'deco_picnic_gazebo', zoneId: 'zone_2', x: 640, y: 555, readyBuildAtMs: 0 },
          { uid: 'qa_z2_flow', itemId: 'deco_flower_bed', zoneId: 'zone_2', x: 485, y: 695, readyBuildAtMs: 0 },
          { uid: 'qa_z2_lamp', itemId: 'deco_street_lamp', zoneId: 'zone_2', x: 755, y: 505, readyBuildAtMs: 0 },
          { uid: 'qa_z2_bench', itemId: 'deco_wooden_bench', zoneId: 'zone_2', x: 1225, y: 652, readyBuildAtMs: 0 },
          { uid: 'qa_z3_gaz', itemId: 'deco_picnic_gazebo', zoneId: 'zone_3', x: 240, y: 740, readyBuildAtMs: 0 },
          { uid: 'qa_z3_bench', itemId: 'deco_wooden_bench', zoneId: 'zone_3', x: 520, y: 825, readyBuildAtMs: 0 },
          { uid: 'qa_z3_lamp', itemId: 'deco_street_lamp', zoneId: 'zone_3', x: 965, y: 765, readyBuildAtMs: 0 },
          { uid: 'qa_z3_fount', itemId: 'deco_fountain', zoneId: 'zone_3', x: 1320, y: 815, readyBuildAtMs: 0 }
        ];
        const userPlaced = (Array.isArray(profile.placedItems) ? profile.placedItems : [])
          .filter(it => !String(it.uid || '').startsWith('qa_'));
        profile.placedItems = [...userPlaced, ...qaShowcaseItems].slice(0, 45);
        profile.customPositions = {};
        for (const pl of profile.plots) pl.readyBuildAtMs = 0;
        for (const it of profile.placedItems) it.readyBuildAtMs = 0;
        profile.factoryJobs.juice_factory = {
          productId: 'tomato_juice',
          startedAtMs: now - 35000,
          readyAtMs: now - 1000
        };
        profile.buildBag = {
          ...profile.buildBag,
          plot_extra: Math.max(Number(profile.buildBag?.plot_extra || 0), 2),
          deco_pond: Math.max(Number(profile.buildBag?.deco_pond || 0), 1),
          deco_fence: Math.max(Number(profile.buildBag?.deco_fence || 0), 6),
          deco_flower_bed: Math.max(Number(profile.buildBag?.deco_flower_bed || 0), 1)
        };
        profile.factoryBuildReadyAt = {};
        for (const b of ESSAY_TOWN_BUILDINGS) {
          profile.factoryLevels[b.id] = 3;
        }
        for (const essay of activeEssays) {
          for (const s of (essay.sentences || [])) {
            if (Number(profile.sentenceScores[s.id] || 0) < 9) {
              profile.sentenceScores[s.id] = 9;
              profile.sentenceTexts[s.id] = profile.sentenceTexts[s.id] || s.modelEn;
            }
          }
        }
      } else if (body?.action === 'add_coins') {
        const add = Math.max(0, Math.min(50000, Math.floor(Number(body.amount) || 500)));
        profile.coins += add;
        profile.totalCoinsEarned += add;
      }
      save();
      sendJsonResponse(res, 200, buildStatePayload({ store, viewer, profile }));
      return true;
    }

    // 5. POST /essaytown/admin/chains (Edit or reset essay sentences)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/chains') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Only Admins or Teachers can edit essays.' });
        return true;
      }
      const body = await readJsonBody(req);
      const essayId = String(body?.essayId || body?.chainId || '').trim();
      const base = ESSAY_TOWN_ESSAYS.find(e => e.id === essayId);
      if (!base) {
        sendJsonResponse(res, 404, { ok: false, error: 'Essay not found.' });
        return true;
      }
      if (!store.essayTownConfig.customEssays) store.essayTownConfig.customEssays = {};
      if (body?.reset) {
        delete store.essayTownConfig.customEssays[essayId];
      } else if (typeof body?.bulkLines === 'string' && body.bulkLines.trim()) {
        const lines = body.bulkLines.split('\n').map(l => l.trim()).filter(Boolean);
        const parsed = lines.map((line, idx) => {
          const [vi, modelEn, vocabHint] = line.split('|').map(x => String(x || '').trim());
          return {
            id: `${essayId}_c${idx + 1}`,
            section: idx < 2 ? 'Introduction' : idx >= lines.length - 2 ? 'Conclusion' : 'Body',
            phase: idx < 2 ? 'plant' : idx >= lines.length - 2 ? 'deliver' : 'process',
            vi: vi || '',
            modelEn: modelEn || '',
            vocabHint: vocabHint || ''
          };
        }).filter(s => s.vi && s.modelEn);
        const baseList = body.mode === 'append' ? (getActiveEssays(store).find(e => e.id === essayId)?.sentences || []) : [];
        const merged = [...baseList, ...parsed];
        const cleaned = sanitizeCustomEssays({ [essayId]: merged });
        if (cleaned[essayId]) store.essayTownConfig.customEssays[essayId] = cleaned[essayId];
      } else if (Array.isArray(body?.sentences)) {
        const cleaned = sanitizeCustomEssays({ [essayId]: body.sentences });
        if (!cleaned[essayId]) {
          sendJsonResponse(res, 400, { ok: false, error: 'Invalid sentence list.' });
          return true;
        }
        store.essayTownConfig.customEssays[essayId] = cleaned[essayId];
      }
      save();
      sendJsonResponse(res, 200, buildStatePayload({ store, viewer, profile }));
      return true;
    }

    // 6. POST /essaytown/admin/test-grade
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/test-grade') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Only Admins or Teachers can use the grading tester.' });
        return true;
      }
      const body = await readJsonBody(req);
      const modelEn = String(body?.modelEn || '').trim();
      const autoKeywords = Array.from(new Set(
        modelEn.toLowerCase().replace(/[^a-z\s'-]/g, ' ').split(/\s+/)
          .filter(w => w.length >= 4 && !CURRICULUM_STOP_WORDS.has(w))
      )).slice(0, 8);
      const tempSentence = sentenceMap.get(body?.sentenceId) || {
        id: 'admin_test',
        vi: String(body?.vi || ''),
        modelEn,
        vocabHint: '',
        keywords: autoKeywords
      };
      const grade = await gradeSentenceWithCache({
        store,
        sentence: tempSentence,
        userText: body?.userText || '',
        getEffectiveGeminiKey,
        callGeminiServerJson
      });
      sendJsonResponse(res, 200, { ok: true, grade });
      return true;
    }

    // 7. POST /essaytown/onboarding/complete (Town Name entry; tolerates legacy avatar field)
    if (req.method === 'POST' && reqUrl === '/essaytown/onboarding/complete') {
      const body = await readJsonBody(req);
      if (body?.townName !== undefined) {
        const cleaned = String(body.townName || '').replace(/[\x00-\x1f\x7f<>]/g, '').replace(/\s+/g, ' ').trim();
        if (cleaned.length > 0 && cleaned.length < 2) {
          sendJsonResponse(res, 400, { ok: false, error: 'Town name must be at least 2 characters.' });
          return true;
        }
        profile.townName = sanitizeTownName(cleaned, 'Sunvale');
      }
      if (body?.avatar) profile.avatar = sanitizeAvatar(body.avatar);
      profile.onboardingDone = true;
      save();
      sendJsonResponse(res, 200, { ok: true, profile });
      return true;
    }

    // 7-rename. POST /essaytown/profile/town-name (rename town anytime)
    if (req.method === 'POST' && reqUrl === '/essaytown/profile/town-name') {
      const body = await readJsonBody(req);
      const cleaned = String(body?.townName || '').replace(/[\x00-\x1f\x7f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 28);
      if (cleaned.length < 2) {
        sendJsonResponse(res, 400, { ok: false, error: 'Town name must be 2 to 28 characters.' });
        return true;
      }
      profile.townName = cleaned;
      save();
      sendJsonResponse(res, 200, { ok: true, townName: cleaned, profile });
      return true;
    }

    // 7-chunk. POST /essaytown/chunks/unlock (Island / Chunk Expansion)
    if (req.method === 'POST' && reqUrl === '/essaytown/chunks/unlock') {
      const body = await readJsonBody(req);
      const zoneId = String(body?.zoneId || '').trim();
      const chunkId = String(body?.chunkId || '').trim();
      const useCoupon = Boolean(body?.useCoupon);
      const statsNow = computeProfileStats(profile);
      const result = unlockChunk({ profile, zoneId, chunkId, stats: statsNow, useCoupon });
      if (!result.ok) {
        sendJsonResponse(res, 400, { ok: false, code: result.code, error: result.error });
        return true;
      }
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        zoneId: result.zoneId,
        chunkId: result.chunkId,
        usedCoupon: result.usedCoupon,
        xpGain: result.xpGain,
        chunk: result.chunk,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 7a. POST /essaytown/tutorial/start (allows staff or Lv.1 players to replay 2s guided tutorial)
    if (req.method === 'POST' && reqUrl === '/essaytown/tutorial/start') {
      if (!isStaff && (Number(profile.townLevel || 1) > 1 || (profile.completedEssays || []).length > 0)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Fast 2s tutorial is only for new Lv.1 accounts or Admins/Teachers.' });
        return true;
      }
      profile.tutorialDone = false;
      if (!profile.seeds || typeof profile.seeds !== 'object') profile.seeds = {};
      profile.seeds.tomato = Math.max(1, Number(profile.seeds.tomato || 0));
      save();
      sendJsonResponse(res, 200, { ok: true, serverNowMs: Date.now(), profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 7b. POST /essaytown/tutorial/complete (persists NPC guided tutorial completion)
    if (req.method === 'POST' && reqUrl === '/essaytown/tutorial/complete') {
      profile.tutorialDone = true;
      save();
      sendJsonResponse(res, 200, { ok: true, profile });
      return true;
    }

    // 8. POST /essaytown/profile/avatar
    if (req.method === 'POST' && reqUrl === '/essaytown/profile/avatar') {
      const body = await readJsonBody(req);
      const next = sanitizeAvatar(body?.avatar || body);
      const owned = new Set(profile.ownedItems || []);
      let cost = 0;
      const toOwn = [];
      const checkGroup = (group, list, val) => {
        const item = list.find(x => x.id === val);
        if (item && item.cost > 0 && !owned.has(`${group}:${item.id}`)) {
          cost += item.cost;
          toOwn.push(`${group}:${item.id}`);
        }
      };
      checkGroup('skin', ESSAY_TOWN_WARDROBE.skins, next.skin);
      checkGroup('hairStyle', ESSAY_TOWN_WARDROBE.hairStyles, next.hairStyle);
      checkGroup('hairColor', ESSAY_TOWN_WARDROBE.hairColors, next.hairColor);
      checkGroup('outfit', ESSAY_TOWN_WARDROBE.outfits, next.outfit);
      checkGroup('accessory', ESSAY_TOWN_WARDROBE.accessories, next.accessory);

      if (profile.coins < cost) {
        sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins (need ${cost}, have ${profile.coins}).` });
        return true;
      }
      profile.coins -= cost;
      for (const k of toOwn) owned.add(k);
      profile.ownedItems = Array.from(owned);
      profile.avatar = next;
      save();
      sendJsonResponse(res, 200, { ok: true, spent: cost, profile });
      return true;
    }

    // 9. POST /essaytown/grade-sentence (STRICT lifetime 10 Xu delta cap)
    if (req.method === 'POST' && reqUrl === '/essaytown/grade-sentence') {
      const body = await readJsonBody(req);
      const sentenceId = String(body?.sentenceId || '').trim();
      const userText = String(body?.text || '').trim();
      const sentence = sentenceMap.get(sentenceId);
      if (!sentence) {
        sendJsonResponse(res, 404, { ok: false, error: 'Sentence not found.' });
        return true;
      }
      if (!profile.unlockedEssays.includes(sentence.essayId)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Unlock this essay before translating.' });
        return true;
      }
      const prevBest = Math.min(10, Math.max(0, Number(profile.sentenceScores?.[sentenceId] || 0)));
      const prevText = String(profile.sentenceTexts?.[sentenceId] || '');
      if (prevBest >= 10) {
        sendJsonResponse(res, 200, {
          ok: true,
          alreadyMastered: true,
          code: 'ALREADY_MASTERED',
          coinDelta: 0,
          prevBest,
          newBest: 10,
          grade: {
            score: 10,
            passed: true,
            tier: 'strong',
            errors: [],
            suggestion: 'This sentence already reached the max 10/10 Coins.',
            summaryVi: 'Already mastered (10/10 Coins)! No extra Coins awarded.',
            source: 'guard'
          },
          profile,
          stats: computeProfileStats(profile)
        });
        return true;
      }
      if (prevBest > 0 && prevText && normalizeAnswerCompare(userText) === normalizeAnswerCompare(prevText)) {
        sendJsonResponse(res, 200, {
          ok: true,
          duplicateAnswer: true,
          code: 'DUPLICATE_ANSWER',
          coinDelta: 0,
          prevBest,
          newBest: prevBest,
          grade: {
            score: prevBest,
            passed: true,
            tier: prevBest >= 7 ? 'strong' : prevBest >= 4 ? 'fair' : 'weak',
            errors: ['This answer is identical to your previous submission.'],
            suggestion: 'Improve vocabulary or grammar to raise your score.',
            summaryVi: `Kept best score ${prevBest}/10 Coins (duplicate answer).`,
            source: 'guard'
          },
          profile,
          stats: computeProfileStats(profile)
        });
        return true;
      }

      const graded = await gradeSentenceWithCache({
        store,
        sentence,
        userText,
        getEffectiveGeminiKey,
        callGeminiServerJson
      });

      let coinDelta = 0;
      let xpGain = 0;
      let bonusSeed = null;
      let bonusProduct = null;
      let cropSpeedupSeconds = 0;
      const now = Date.now();
      if (graded.passed && graded.score > 0) {
        const clampedScore = Math.min(10, Math.max(0, Math.floor(graded.score)));
        if (clampedScore > prevBest) {
          coinDelta = Math.min(10 - prevBest, clampedScore - prevBest);
          profile.coins += coinDelta;
          profile.totalCoinsEarned += coinDelta;
          profile.sentenceScores[sentenceId] = clampedScore;
          profile.sentenceTexts[sentenceId] = userText.slice(0, 320);
          xpGain = prevBest === 0 ? (15 + clampedScore * 2) : (coinDelta * 2);
          profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + xpGain);
        } else if (!profile.sentenceTexts[sentenceId]) {
          profile.sentenceTexts[sentenceId] = userText.slice(0, 320);
        }
        profile.failCounts[sentenceId] = 0;

        // Store compact error tags for Town Library stats
        const mistakeTags = classifySentenceMistakeTags(graded.errors);
        if (mistakeTags.length > 0) {
          profile.sentenceMistakes = profile.sentenceMistakes || {};
          profile.sentenceMistakes[sentenceId] = mistakeTags;
        } else if (profile.sentenceMistakes?.[sentenceId]) {
          delete profile.sentenceMistakes[sentenceId];
        }

        // High-score bonus: 9-10 Coins speeds up all active growing crops by 60s
        if (clampedScore >= 9 && clampedScore > prevBest) {
          let spedAny = false;
          for (const p of (profile.plots || [])) {
            if (p.seedId && Number(p.readyAtMs || 0) > now) {
              p.readyAtMs = Math.max(now, p.readyAtMs - ESSAY_TOWN_HIGH_SCORE_SPEEDUP_MS);
              spedAny = true;
            }
          }
          if (spedAny) cropSpeedupSeconds = Math.round(ESSAY_TOWN_HIGH_SCORE_SPEEDUP_MS / 1000);
        }

        // One-time Township phase reward per sentence (no infinite farming)
        if (!profile.phaseRewarded[sentenceId]) {
          profile.phaseRewarded[sentenceId] = true;
          const parentEssay = activeEssays.find(e => e.id === sentence.essayId);
          if (sentence.phase === 'plant') {
            const sId = parentEssay?.seedId || 'tomato';
            profile.seeds[sId] = (Number(profile.seeds[sId] || 0)) + 1;
            bonusSeed = sId;
          } else if (sentence.phase === 'process') {
            const pId = sentence.productReward || parentEssay?.productReward || 'tomato';
            if (ESSAY_TOWN_PRODUCTS[pId]) {
              profile.inventory[pId] = (Number(profile.inventory[pId] || 0)) + 1;
              bonusProduct = pId;
            }
          }
        }
      } else {
        profile.failCounts[sentenceId] = (Number(profile.failCounts[sentenceId] || 0)) + 1;
      }

      const energyInfo = syncProfileEnergy(profile, now);
      save();
      const parentEssay = activeEssays.find(e => e.id === sentence.essayId);
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        grade: graded,
        coinDelta,
        xpGain,
        cropSpeedupSeconds,
        bonusSeed,
        bonusProduct,
        prevBest,
        newBest: Number(profile.sentenceScores[sentenceId] || 0),
        failCount: Number(profile.failCounts[sentenceId] || 0),
        energyInfo,
        essayProgress: parentEssay ? getEssayProgress(profile, parentEssay) : null,
        profile,
        stats: computeProfileStats(profile),
        essays: buildPublicEssayList(activeEssays, profile)
      });
      return true;
    }

    // 10. POST /essaytown/essays/unlock (unlock next essay in order using Xu)
    if (req.method === 'POST' && reqUrl === '/essaytown/essays/unlock') {
      const body = await readJsonBody(req);
      const essayId = String(body?.essayId || '').trim();
      const essay = activeEssays.find(e => e.id === essayId);
      if (!essay) {
        sendJsonResponse(res, 404, { ok: false, error: 'Essay not found.' });
        return true;
      }
      if (profile.unlockedEssays.includes(essayId)) {
        sendJsonResponse(res, 200, { ok: true, alreadyUnlocked: true, profile, essays: buildPublicEssayList(activeEssays, profile) });
        return true;
      }
      if (essay.zoneId && !profile.unlockedZones.includes(essay.zoneId)) {
        sendJsonResponse(res, 400, {
          ok: false,
          error: `Unlock the region for "${essay.shortTitle}" first.`
        });
        return true;
      }
      if (essay.order > 1) {
        const prevEssay = activeEssays.find(e => e.order === essay.order - 1);
        if (prevEssay && !profile.completedEssays.includes(prevEssay.id)) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: `Complete and deliver "${prevEssay.shortTitle}" first.`
          });
          return true;
        }
      }
      if (profile.coins < essay.unlockCost) {
        sendJsonResponse(res, 400, {
          ok: false,
          error: `Not enough Coins to unlock "${essay.shortTitle}" (need ${essay.unlockCost}, have ${profile.coins}).`
        });
        return true;
      }
      profile.coins -= essay.unlockCost;
      profile.unlockedEssays.push(essayId);
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        spent: essay.unlockCost,
        profile,
        stats: computeProfileStats(profile),
        essays: buildPublicEssayList(activeEssays, profile)
      });
      return true;
    }

    // 11. POST /essaytown/orders/deliver (1 Level = 1 Essay; inaugurates factory or resident)
    if (req.method === 'POST' && reqUrl === '/essaytown/orders/deliver') {
      const body = await readJsonBody(req);
      const essayId = String(body?.essayId || '').trim();
      const essay = activeEssays.find(e => e.id === essayId);
      if (!essay) {
        sendJsonResponse(res, 404, { ok: false, error: 'Essay not found for delivery.' });
        return true;
      }
      if (!profile.unlockedEssays.includes(essayId)) {
        sendJsonResponse(res, 403, { ok: false, error: 'This essay is still locked.' });
        return true;
      }
      const prog = getEssayProgress(profile, essay);
      if (!prog.allDone) {
        sendJsonResponse(res, 400, {
          ok: false,
          error: `Translate all ${prog.total}/${prog.total} sentences before delivering (currently ${prog.scoredCount}/${prog.total}).`
        });
        return true;
      }
      if (profile.completedEssays.includes(essayId)) {
        sendJsonResponse(res, 200, {
          ok: true,
          alreadyDelivered: true,
          profile,
          stats: computeProfileStats(profile),
          essays: buildPublicEssayList(activeEssays, profile)
        });
        return true;
      }

      profile.completedEssays.push(essayId);
      const rewardCoins = Math.max(0, Math.floor(Number(essay.deliverRewardCoins) || 35));
      let qualityBonus = 0;
      if (prog.avgScore >= ESSAY_TOWN_QUALITY_BONUS_MIN_AVG && !profile.qualityBonusPaid[essayId]) {
        qualityBonus = ESSAY_TOWN_QUALITY_BONUS_COINS;
        profile.qualityBonusPaid[essayId] = true;
      }
      const totalAdded = rewardCoins + qualityBonus;
      profile.coins += totalAdded;
      profile.totalCoinsEarned += totalAdded;
      profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + 120);

      if (essay.rewardType === 'factory' && essay.buildingId && !profile.unlockedFactories.includes(essay.buildingId)) {
        profile.unlockedFactories.push(essay.buildingId);
      } else if (essay.rewardType === 'resident' && essay.buildingId && !profile.unlockedResidents.includes(essay.buildingId)) {
        profile.unlockedResidents.push(essay.buildingId);
      }
      if (essay.rewardType === 'factory' && essay.buildingId) {
        if (!profile.factoryLevels) profile.factoryLevels = {};
        profile.factoryLevels[essay.buildingId] = Math.max(1, Number(profile.factoryLevels[essay.buildingId] || 1));
      }

      // 1 Level = 1 Completed Essay (15 Town 1 + 2 Town 2 + 2 Town 3 -> Lv.19)
      profile.townLevel = Math.max(profile.townLevel, Math.min(19, profile.completedEssays.length));

      save();
      sendJsonResponse(res, 200, {
        ok: true,
        rewardCoins,
        qualityBonus,
        totalAdded,
        inaugurated: { type: essay.rewardType, id: essay.buildingId },
        townLevel: profile.townLevel,
        profile,
        stats: computeProfileStats(profile),
        essays: buildPublicEssayList(activeEssays, profile)
      });
      return true;
    }

    // 12. POST /essaytown/zones/unlock (Strict sequential unlock: zone_2 needs 12/12 of zone_1; zone_3 needs zone_2 2/2)
    if (req.method === 'POST' && reqUrl === '/essaytown/zones/unlock') {
      const body = await readJsonBody(req);
      const zoneId = String(body?.zoneId || '').trim();
      const zone = ESSAY_TOWN_ZONES.find(z => z.id === zoneId);
      if (!zone) {
        sendJsonResponse(res, 404, { ok: false, error: 'Region not found.' });
        return true;
      }
      if (zone.comingSoon) {
        sendJsonResponse(res, 400, { ok: false, error: 'This region is coming soon.' });
        return true;
      }
      if (profile.unlockedZones.includes(zoneId)) {
        sendJsonResponse(res, 200, { ok: true, alreadyUnlocked: true, profile });
        return true;
      }
      if (zone.requiredZoneId) {
        const prevZoneMeta = ESSAY_TOWN_ZONES.find(z => z.id === zone.requiredZoneId);
        if (!profile.unlockedZones.includes(zone.requiredZoneId)) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: `Unlock ${prevZoneMeta?.shortName || 'the previous region'} before ${zone.shortName}.`
          });
          return true;
        }
        const prevZoneEssays = activeEssays.filter(e => e.zoneId === zone.requiredZoneId);
        const prevZoneDone = prevZoneEssays.filter(e => profile.completedEssays.includes(e.id)).length;
        if (prevZoneEssays.length > 0 && prevZoneDone < prevZoneEssays.length) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: `Complete all ${prevZoneEssays.length}/${prevZoneEssays.length} essays in ${prevZoneMeta?.shortName || 'the previous region'} first (${prevZoneDone}/${prevZoneEssays.length}).`
          });
          return true;
        }
      }
      if (profile.coins < zone.unlockCost) {
        sendJsonResponse(res, 400, {
          ok: false,
          error: `Not enough Coins to unlock ${zone.name} (need ${zone.unlockCost}, have ${profile.coins}).`
        });
        return true;
      }
      profile.coins -= zone.unlockCost;
      profile.unlockedZones.push(zoneId);
      ensureZoneStarterPlots(profile, zoneId);
      // Auto-unlock first playable essay of the newly opened expansion zone
      const firstZoneEssay = activeEssays.find(e => e.zoneId === zoneId);
      if (firstZoneEssay && !profile.unlockedEssays.includes(firstZoneEssay.id)) {
        profile.unlockedEssays.push(firstZoneEssay.id);
      }
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        spent: zone.unlockCost,
        zoneId,
        autoUnlockedEssayId: firstZoneEssay?.id || null,
        profile,
        stats: computeProfileStats(profile),
        essays: buildPublicEssayList(activeEssays, profile)
      });
      return true;
    }

    // 13. POST /essaytown/shop/buy (seeds, livestock, plots -> buildBag, decorations -> buildBag)
    if (req.method === 'POST' && reqUrl === '/essaytown/shop/buy') {
      const body = await readJsonBody(req);
      const itemType = String(body?.itemType || '').trim();
      const itemId = String(body?.itemId || '').trim();
      const qty = Math.max(1, Math.min(20, Math.floor(Number(body?.qty) || 1)));

      // Anti-soft-lock tutorial guard: require buying juice_factory first before other items
      const needsJuiceFirst = !profile.tutorialDone
        && !profile.unlockedFactories.includes('juice_factory')
        && !Number(profile.buildBag?.juice_factory || 0);
      if (needsJuiceFirst && !(itemType === 'factory' && itemId === 'juice_factory')) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'TUTORIAL_BUY_JUICE_FIRST',
          error: 'Tutorial: buy the Juice Factory (25 Coins) first!'
        });
        return true;
      }

      if (itemType === 'consumable') {
        const item = ESSAY_TOWN_ENERGY_ITEMS[itemId];
        if (!item) {
          sendJsonResponse(res, 404, { ok: false, error: 'Consumable item not found.' });
          return true;
        }
        const totalCost = item.cost * qty;
        if (profile.coins < totalCost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins (need ${totalCost}, have ${profile.coins}).` });
          return true;
        }
        profile.coins -= totalCost;
        profile.consumables = profile.consumables || {};
        profile.consumables[itemId] = Math.min(99, Number(profile.consumables[itemId] || 0) + qty);
        save();
        sendJsonResponse(res, 200, {
          ok: true,
          serverNowMs: Date.now(),
          spent: totalCost,
          addedConsumable: itemId,
          qty,
          energyInfo: syncProfileEnergy(profile),
          profile,
          stats: computeProfileStats(profile)
        });
        return true;
      }

      if (itemType === 'seed') {
        const seed = ESSAY_TOWN_SEEDS[itemId];
        if (!seed) {
          sendJsonResponse(res, 404, { ok: false, error: 'Seed not found.' });
          return true;
        }
        const totalCost = seed.cost * qty;
        if (profile.coins < totalCost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins (need ${totalCost}, have ${profile.coins}).` });
          return true;
        }
        profile.coins -= totalCost;
        profile.seeds[itemId] = (Number(profile.seeds[itemId] || 0)) + qty;
        save();
        sendJsonResponse(res, 200, { ok: true, spent: totalCost, profile, stats: computeProfileStats(profile) });
        return true;
      }

      if (itemType === 'livestock') {
        const animal = ESSAY_TOWN_LIVESTOCK[itemId];
        if (!animal) {
          sendJsonResponse(res, 404, { ok: false, error: 'Livestock not found.' });
          return true;
        }
        const curCount = Number(profile.livestock[itemId] || 0);
        if (curCount >= animal.maxCount) {
          sendJsonResponse(res, 400, { ok: false, error: `${animal.label} pasture is full (max ${animal.maxCount}).` });
          return true;
        }
        if (profile.coins < animal.cost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins to buy ${animal.label} (need ${animal.cost}).` });
          return true;
        }
        profile.coins -= animal.cost;
        profile.livestock[itemId] = curCount + 1;
        save();
        sendJsonResponse(res, 200, { ok: true, spent: animal.cost, profile, stats: computeProfileStats(profile) });
        return true;
      }

      if (itemType === 'plot' && itemId === ESSAY_TOWN_PLOT_ITEM.id) {
        const totalPlotsCount = (profile.plots || []).length + Number(profile.buildBag?.plot_extra || 0);
        const maxAllowed = ESSAY_TOWN_DEFAULT_PLOTS.length + ESSAY_TOWN_PLOT_ITEM.maxExtraPlots;
        if (totalPlotsCount >= maxAllowed) {
          sendJsonResponse(res, 400, { ok: false, error: `Reached max ${maxAllowed} crop plots.` });
          return true;
        }
        if (profile.coins < ESSAY_TOWN_PLOT_ITEM.cost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins to buy ${ESSAY_TOWN_PLOT_ITEM.label} (need ${ESSAY_TOWN_PLOT_ITEM.cost}).` });
          return true;
        }
        profile.coins -= ESSAY_TOWN_PLOT_ITEM.cost;
        profile.buildBag.plot_extra = Number(profile.buildBag.plot_extra || 0) + 1;
        save();
        sendJsonResponse(res, 200, { ok: true, spent: ESSAY_TOWN_PLOT_ITEM.cost, addedToBag: 'plot_extra', profile, stats: computeProfileStats(profile) });
        return true;
      }

      if (itemType === 'factory') {
        const building = ESSAY_TOWN_BUILDINGS.find(b => b.id === itemId);
        if (!building) {
          sendJsonResponse(res, 404, { ok: false, error: 'Factory not found.' });
          return true;
        }
        if (!profile.unlockedZones.includes(building.zoneId)) {
          sendJsonResponse(res, 400, { ok: false, error: 'Unlock this factory region first.' });
          return true;
        }
        if (profile.unlockedFactories.includes(itemId) || Number(profile.buildBag?.[itemId] || 0) > 0) {
          sendJsonResponse(res, 400, { ok: false, error: `${building.label} is already owned or built.` });
          return true;
        }
        const cost = Number(building.shopCost || 50);
        if (profile.coins < cost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins to buy ${building.label} (need ${cost}, have ${profile.coins}).` });
          return true;
        }
        profile.coins -= cost;
        profile.buildBag[itemId] = 1;
        save();
        sendJsonResponse(res, 200, { ok: true, spent: cost, addedToBag: itemId, profile, stats: computeProfileStats(profile) });
        return true;
      }

      if (itemType === 'decoration') {
        const deco = ESSAY_TOWN_DECORATIONS.find(d => d.id === itemId);
        if (!deco) {
          sendJsonResponse(res, 404, { ok: false, error: 'Decoration not found.' });
          return true;
        }
        const maxCount = Number(deco.maxCount || 5);
        const placedCount = (profile.placedItems || []).filter(it => it.itemId === itemId).length;
        const bagCount = Number(profile.buildBag?.[itemId] || 0);
        if (placedCount + bagCount >= maxCount) {
          sendJsonResponse(res, 400, { ok: false, error: `Max ${maxCount} of each decoration (${deco.label}).` });
          return true;
        }
        if (profile.coins < deco.cost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins to buy ${deco.label} (need ${deco.cost}).` });
          return true;
        }
        profile.coins -= deco.cost;
        profile.buildBag[itemId] = bagCount + 1;
        save();
        sendJsonResponse(res, 200, { ok: true, spent: deco.cost, addedToBag: itemId, profile, stats: computeProfileStats(profile) });
        return true;
      }

      sendJsonResponse(res, 400, { ok: false, error: 'Invalid item type.' });
      return true;
    }

    // 13b. POST /essaytown/plots/plant (manual planting with grow timer, ZERO passive income)
    if (req.method === 'POST' && reqUrl === '/essaytown/plots/plant') {
      const body = await readJsonBody(req);
      const plotId = String(body?.plotId || '').trim();
      const seedId = String(body?.seedId || '').trim();
      const plot = (profile.plots || []).find(p => p.id === plotId);
      if (!plot) {
        sendJsonResponse(res, 404, { ok: false, error: 'Crop plot not found.' });
        return true;
      }
      const now = Date.now();
      if (Number(plot.readyBuildAtMs || 0) > now) {
        const remain = Math.ceil((plot.readyBuildAtMs - now) / 1000);
        sendJsonResponse(res, 400, { ok: false, error: `Plot is still under construction (${remain}s left).` });
        return true;
      }
      if (plot.seedId) {
        sendJsonResponse(res, 400, { ok: false, error: 'This plot already has a crop.' });
        return true;
      }
      const seed = ESSAY_TOWN_SEEDS[seedId];
      if (!seed) {
        sendJsonResponse(res, 404, { ok: false, error: 'Seed not found.' });
        return true;
      }
      const haveSeeds = Number(profile.seeds?.[seedId] || 0);
      if (haveSeeds < 1) {
        sendJsonResponse(res, 400, { ok: false, error: `Out of ${seed.label}. Buy more in the Shop or translate intro sentences!` });
        return true;
      }
      profile.seeds[seedId] = haveSeeds - 1;
      if (profile.seeds[seedId] <= 0) delete profile.seeds[seedId];
      const isTutorialFastPlant = !profile.tutorialDone && seedId === 'tomato' && plot.id === 'plot_1';
      const growSeconds = isTutorialFastPlant ? 2 : (seed.growSeconds || 30);
      plot.seedId = seedId;
      plot.plantedAtMs = now;
      plot.readyAtMs = now + growSeconds * 1000;
      save();
      sendJsonResponse(res, 200, { ok: true, serverNowMs: now, plot, growSeconds, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 13c. POST /essaytown/plots/harvest (manual harvest -> +2 raw crops, or +3 during tutorial; 0 coins!)
    if (req.method === 'POST' && reqUrl === '/essaytown/plots/harvest') {
      const body = await readJsonBody(req);
      const plotId = String(body?.plotId || '').trim();
      const plot = (profile.plots || []).find(p => p.id === plotId);
      if (!plot) {
        sendJsonResponse(res, 404, { ok: false, error: 'Plot not found.' });
        return true;
      }
      if (!plot.seedId) {
        sendJsonResponse(res, 400, { ok: false, error: 'This plot is empty.' });
        return true;
      }
      const now = Date.now();
      if (Number(plot.readyAtMs || 0) > now) {
        const remain = Math.ceil((plot.readyAtMs - now) / 1000);
        sendJsonResponse(res, 400, { ok: false, error: `Crop not ripe yet! Wait ${remain}s more.` });
        return true;
      }
      const seed = ESSAY_TOWN_SEEDS[plot.seedId] || ESSAY_TOWN_SEEDS.tomato;
      const prodId = seed.cropProductId || 'tomato';
      const harvestedQty = !profile.tutorialDone ? 3 : 2;
      const xpGain = Math.max(10, Math.min(45, Math.round((seed.growSeconds || 30) / 60) * 5 + 10));
      profile.inventory[prodId] = Math.min(999, Number(profile.inventory[prodId] || 0) + harvestedQty);
      profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + xpGain);
      plot.seedId = null;
      plot.plantedAtMs = 0;
      plot.readyAtMs = 0;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        harvestedProductId: prodId,
        harvestedQty,
        xpGain,
        coinsAdded: 0,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 13d. POST /essaytown/factories/start-craft (recipe inputQty -> outputQty scaled by factory Lv.1..3)
    if (req.method === 'POST' && reqUrl === '/essaytown/factories/start-craft') {
      const body = await readJsonBody(req);
      const buildingId = String(body?.buildingId || '').trim();
      const building = ESSAY_TOWN_BUILDINGS.find(b => b.id === buildingId);
      if (!building) {
        sendJsonResponse(res, 404, { ok: false, error: 'Factory not found.' });
        return true;
      }
      if (!profile.unlockedFactories.includes(buildingId)) {
        sendJsonResponse(res, 403, { ok: false, error: `${building.label} is not built yet. Buy it in the Shop and place it on the map.` });
        return true;
      }
      const now = Date.now();
      if (Number(profile.factoryBuildReadyAt?.[buildingId] || 0) > now) {
        const remain = Math.ceil((profile.factoryBuildReadyAt[buildingId] - now) / 1000);
        sendJsonResponse(res, 400, { ok: false, error: `${building.label} is under construction (${remain}s left).` });
        return true;
      }
      if (profile.factoryJobs?.[buildingId]) {
        sendJsonResponse(res, 400, { ok: false, error: `${building.label} is already crafting.` });
        return true;
      }
      const inputId = building.inputProductId || 'tomato';
      const inputQty = Math.max(1, Number(building.inputQty || 1));
      const have = Number(profile.inventory?.[inputId] || 0);
      if (have < inputQty) {
        const inputLabel = ESSAY_TOWN_PRODUCTS[inputId]?.label || inputId;
        sendJsonResponse(res, 400, { ok: false, error: `Need ${inputQty} ${inputLabel} in Barn (have ${have}). Harvest first!` });
        return true;
      }
      profile.inventory[inputId] = have - inputQty;
      if (profile.inventory[inputId] <= 0) delete profile.inventory[inputId];
      const curLv = Math.max(1, Math.min(3, Number(profile.factoryLevels?.[buildingId] || 1)));
      const tier = ESSAY_TOWN_FACTORY_LEVELS[curLv] || ESSAY_TOWN_FACTORY_LEVELS[1];
      const craftSeconds = !profile.tutorialDone ? 2 : Math.max(5, Math.round((building.craftSeconds || 40) * tier.speedMult));
      const job = { productId: building.productId, outputQty: tier.outputQty, startedAtMs: now, readyAtMs: now + craftSeconds * 1000 };
      profile.factoryJobs[buildingId] = job;
      save();
      sendJsonResponse(res, 200, { ok: true, serverNowMs: now, buildingId, job, craftSeconds, inputQty, outputQty: tier.outputQty, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 13e. POST /essaytown/factories/collect (manual collect -> +outputQty crafted goods, 0 coins!)
    if (req.method === 'POST' && reqUrl === '/essaytown/factories/collect') {
      const body = await readJsonBody(req);
      const buildingId = String(body?.buildingId || '').trim();
      const job = profile.factoryJobs?.[buildingId];
      if (!job) {
        sendJsonResponse(res, 400, { ok: false, error: 'No active crafting job at this factory.' });
        return true;
      }
      const now = Date.now();
      if (Number(job.readyAtMs || 0) > now) {
        const remain = Math.ceil((job.readyAtMs - now) / 1000);
        sendJsonResponse(res, 400, { ok: false, error: `Not ready yet! ${remain}s remaining.` });
        return true;
      }
      const prodId = job.productId;
      const collectedQty = Math.max(1, Number(job.outputQty || 1));
      profile.inventory[prodId] = Math.min(999, Number(profile.inventory[prodId] || 0) + collectedQty);
      delete profile.factoryJobs[buildingId];
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        buildingId,
        collectedProductId: prodId,
        collectedQty,
        coinsAdded: 0,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 13e2. POST /essaytown/factories/upgrade (3-level upgrade gated by Essay progress!)
    if (req.method === 'POST' && reqUrl === '/essaytown/factories/upgrade') {
      const body = await readJsonBody(req);
      const buildingId = String(body?.buildingId || '').trim();
      const building = ESSAY_TOWN_BUILDINGS.find(b => b.id === buildingId);
      if (!building) {
        sendJsonResponse(res, 404, { ok: false, error: 'Factory not found.' });
        return true;
      }
      if (!profile.unlockedFactories.includes(buildingId)) {
        sendJsonResponse(res, 400, { ok: false, error: `Buy and place ${building.label} before upgrading.` });
        return true;
      }
      if (!profile.factoryLevels) profile.factoryLevels = {};
      const curLv = Math.max(1, Math.min(3, Number(profile.factoryLevels[buildingId] || 1)));
      if (curLv >= 3) {
        sendJsonResponse(res, 400, { ok: false, error: `${building.label} is already max level Lv.3!` });
        return true;
      }
      const essay = activeEssays.find(e => e.id === building.essayId);
      const prog = essay ? getEssayProgress(profile, essay) : { scoredCount: 0, total: 8, avgScore: 0 };
      if (curLv === 1 && prog.scoredCount < 4) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'ESSAY_REQUIRED',
          essayId: building.essayId,
          requiredSentences: 4,
          currentSentences: prog.scoredCount,
          error: `Translate at least 4/8 sentences in "${essay?.shortTitle || 'Essay'}" to upgrade ${building.label} to Lv.2 (${prog.scoredCount}/8).`
        });
        return true;
      }
      if (curLv === 2 && (!profile.completedEssays.includes(building.essayId) || prog.avgScore < 7.0)) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'ESSAY_REQUIRED',
          essayId: building.essayId,
          requiredSentences: prog.total || 8,
          currentSentences: prog.scoredCount,
          error: `Complete all ${prog.total || 8}/${prog.total || 8} sentences (avg >= 7.0/10) to upgrade to Lv.3!`
        });
        return true;
      }
      profile.factoryLevels[buildingId] = curLv + 1;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        buildingId,
        newLevel: curLv + 1,
        tier: ESSAY_TOWN_FACTORY_LEVELS[curLv + 1],
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 13f. POST /essaytown/layout/place (place plot, factory, or decoration from buildBag with bounds + overlap check)
    if (req.method === 'POST' && reqUrl === '/essaytown/layout/place') {
      const body = await readJsonBody(req);
      const itemId = String(body?.itemId || '').trim();
      const zoneId = String(body?.zoneId || 'zone_1').trim();
      const bagQty = Number(profile.buildBag?.[itemId] || 0);
      if (bagQty < 1) {
        sendJsonResponse(res, 400, { ok: false, error: 'Item is no longer in your Build Bag.' });
        return true;
      }
      if (!profile.unlockedZones.includes(zoneId)) {
        sendJsonResponse(res, 400, { ok: false, error: 'Cannot place items in a locked region.' });
        return true;
      }
      const now = Date.now();
      const flip = Boolean(body?.flip);
      const b = ESSAY_TOWN_WORLD_BOUNDS;
      const x = clampCoord(body?.x, b.minX - 20, b.maxX, 900);
      const y = clampCoord(body?.y, b.minY - 20, b.maxY, 520);

      // Factory placement from buildBag
      const factoryMeta = ESSAY_TOWN_BUILDINGS.find(fb => fb.id === itemId);
      if (factoryMeta) {
        if (factoryMeta.zoneId !== zoneId) {
          sendJsonResponse(res, 400, { ok: false, error: `Switch to the matching region to place ${factoryMeta.label}!` });
          return true;
        }
        const fp = getEssayTownItemFootprint('building', itemId);
        const check = validateEssayTownPlacement({ zoneId, kind: 'building', id: itemId, x, y, w: fp.w, h: fp.h, profile });
        if (!check.ok) {
          sendJsonResponse(res, 400, { ok: false, code: 'INVALID_PLACEMENT', error: check.reason });
          return true;
        }
        profile.buildBag[itemId] = bagQty - 1;
        if (profile.buildBag[itemId] <= 0) delete profile.buildBag[itemId];
        if (!profile.unlockedFactories.includes(itemId)) profile.unlockedFactories.push(itemId);
        if (!profile.factoryLevels) profile.factoryLevels = {};
        const alreadyBuiltBefore = Number(profile.factoryLevels[itemId] || 0) >= 1;
        profile.factoryLevels[itemId] = Math.max(1, Number(profile.factoryLevels[itemId] || 1));
        if (!profile.customPositions) profile.customPositions = {};
        profile.customPositions[itemId] = flip ? { x, y, flip: true } : { x, y };
        const buildSeconds = alreadyBuiltBefore ? 0 : (!profile.tutorialDone ? 2 : (factoryMeta.buildSeconds || 15));
        const readyBuildAtMs = alreadyBuiltBefore ? 0 : (now + buildSeconds * 1000);
        if (!profile.factoryBuildReadyAt) profile.factoryBuildReadyAt = {};
        if (alreadyBuiltBefore) {
          delete profile.factoryBuildReadyAt[itemId];
        } else {
          profile.factoryBuildReadyAt[itemId] = readyBuildAtMs;
        }
        save();
        sendJsonResponse(res, 200, {
          ok: true,
          serverNowMs: now,
          placedType: 'factory',
          buildingId: itemId,
          readyBuildAtMs,
          buildSeconds,
          profile,
          stats: computeProfileStats(profile)
        });
        return true;
      }

      // Resident cottage placement from buildBag (instant free re-place like Township Edit Mode)
      const residentMeta = ESSAY_TOWN_RESIDENTS.find(r => r.id === itemId);
      if (residentMeta) {
        if (zoneId !== 'zone_1') {
          sendJsonResponse(res, 400, { ok: false, error: `Switch to Town 1: Sunvale to place ${residentMeta.name}'s House!` });
          return true;
        }
        const fp = getEssayTownItemFootprint('resident', itemId);
        const check = validateEssayTownPlacement({ zoneId, kind: 'resident', id: itemId, x, y, w: fp.w, h: fp.h, profile });
        if (!check.ok) {
          sendJsonResponse(res, 400, { ok: false, code: 'INVALID_PLACEMENT', error: check.reason });
          return true;
        }
        profile.buildBag[itemId] = bagQty - 1;
        if (profile.buildBag[itemId] <= 0) delete profile.buildBag[itemId];
        if (!profile.unlockedResidents.includes(itemId)) profile.unlockedResidents.push(itemId);
        if (!profile.customPositions) profile.customPositions = {};
        profile.customPositions[itemId] = flip ? { x, y, flip: true } : { x, y };
        save();
        sendJsonResponse(res, 200, {
          ok: true,
          serverNowMs: now,
          placedType: 'resident',
          residentId: itemId,
          buildSeconds: 0,
          profile,
          stats: computeProfileStats(profile)
        });
        return true;
      }

      const isPlot = itemId === ESSAY_TOWN_PLOT_ITEM.id;
      const fp = getEssayTownItemFootprint(isPlot ? 'plot' : 'placed', itemId);
      const check = validateEssayTownPlacement({
        zoneId,
        kind: isPlot ? 'plot' : 'placed',
        id: itemId,
        x,
        y,
        w: fp.w,
        h: fp.h,
        profile
      });
      if (!check.ok) {
        sendJsonResponse(res, 400, { ok: false, code: 'INVALID_PLACEMENT', error: check.reason });
        return true;
      }

      if (isPlot) {
        if ((profile.plots || []).length >= 15) {
          sendJsonResponse(res, 400, { ok: false, error: 'Reached limit of 15 crop plots on the map.' });
          return true;
        }
        profile.buildBag[itemId] = bagQty - 1;
        if (profile.buildBag[itemId] <= 0) delete profile.buildBag[itemId];
        const buildSeconds = !profile.tutorialDone ? 2 : (ESSAY_TOWN_PLOT_ITEM.buildSeconds || 15);
        const newPlot = {
          id: `plot_${crypto.randomBytes(3).toString('hex')}`,
          zoneId,
          x,
          y,
          seedId: null,
          plantedAtMs: 0,
          readyAtMs: 0,
          readyBuildAtMs: now + buildSeconds * 1000,
          ...(flip ? { flip: true } : {})
        };
        profile.plots.push(newPlot);
        save();
        sendJsonResponse(res, 200, { ok: true, serverNowMs: now, placedType: 'plot', placed: newPlot, buildSeconds, profile, stats: computeProfileStats(profile) });
        return true;
      }

      const deco = ESSAY_TOWN_DECORATIONS.find(d => d.id === itemId);
      if (!deco) {
        sendJsonResponse(res, 404, { ok: false, error: 'Buildable item not found.' });
        return true;
      }
      if ((profile.placedItems || []).length >= 45) {
        sendJsonResponse(res, 400, { ok: false, error: 'Reached limit of 45 placed decorations.' });
        return true;
      }
      profile.buildBag[itemId] = bagQty - 1;
      if (profile.buildBag[itemId] <= 0) delete profile.buildBag[itemId];
      const buildSeconds = !profile.tutorialDone ? 2 : (deco.buildSeconds || 15);
      const placed = {
        uid: `it_${crypto.randomBytes(3).toString('hex')}`,
        itemId,
        zoneId,
        x,
        y,
        readyBuildAtMs: now + buildSeconds * 1000,
        ...(flip ? { flip: true } : {})
      };
      profile.placedItems.push(placed);
      if (!profile.decorations.includes(itemId)) profile.decorations.push(itemId);
      save();
      sendJsonResponse(res, 200, { ok: true, serverNowMs: now, placedType: 'decoration', placed, buildSeconds, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 13g. POST /essaytown/layout/move (drag-and-drop with bounds + overlap check)
    if (req.method === 'POST' && reqUrl === '/essaytown/layout/move') {
      const body = await readJsonBody(req);
      const kind = String(body?.kind || '').trim();
      const id = String(body?.id || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      if (!id) {
        sendJsonResponse(res, 400, { ok: false, error: 'Missing object ID to move.' });
        return true;
      }
      const b = ESSAY_TOWN_WORLD_BOUNDS;
      const x = clampCoord(body?.x, b.minX - 20, b.maxX, 900);
      const y = clampCoord(body?.y, b.minY - 20, b.maxY, 520);
      if (kind === 'plot') {
        const pl = (profile.plots || []).find(p => p.id === id);
        if (!pl) {
          sendJsonResponse(res, 404, { ok: false, error: 'Crop plot not found.' });
          return true;
        }
        const fp = getEssayTownItemFootprint('plot', ESSAY_TOWN_PLOT_ITEM.id);
        const check = validateEssayTownPlacement({ zoneId: pl.zoneId || 'zone_1', kind: 'plot', id: ESSAY_TOWN_PLOT_ITEM.id, x, y, w: fp.w, h: fp.h, profile, excludeKey: id });
        if (!check.ok) {
          sendJsonResponse(res, 400, { ok: false, code: 'INVALID_PLACEMENT', error: check.reason });
          return true;
        }
        pl.x = x;
        pl.y = y;
      } else if (kind === 'placed') {
        const it = (profile.placedItems || []).find(p => p.uid === id);
        if (!it) {
          sendJsonResponse(res, 404, { ok: false, error: 'Decoration not found.' });
          return true;
        }
        const fp = getEssayTownItemFootprint('placed', it.itemId);
        const check = validateEssayTownPlacement({ zoneId: it.zoneId || 'zone_1', kind: 'placed', id: it.itemId, x, y, w: fp.w, h: fp.h, profile, excludeKey: id });
        if (!check.ok) {
          sendJsonResponse(res, 400, { ok: false, code: 'INVALID_PLACEMENT', error: check.reason });
          return true;
        }
        it.x = x;
        it.y = y;
      } else if (['starter', 'building', 'resident', 'pasture', 'deco'].includes(kind)) {
        const starter = Object.values(ESSAY_TOWN_STARTER_HOUSES).find(h => h.id === id);
        const defRect = starter || ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[id];
        const zoneId = defRect?.zoneId || 'zone_1';
        const fp = getEssayTownItemFootprint(kind, id);
        const check = validateEssayTownPlacement({ zoneId, kind, id, x, y, w: fp.w, h: fp.h, profile, excludeKey: id });
        if (!check.ok) {
          sendJsonResponse(res, 400, { ok: false, code: 'INVALID_PLACEMENT', error: check.reason });
          return true;
        }
        if (!profile.customPositions || typeof profile.customPositions !== 'object') {
          profile.customPositions = {};
        }
        if (!profile.customPositions[id] && Object.keys(profile.customPositions).length >= 40) {
          sendJsonResponse(res, 400, { ok: false, error: 'Custom layout limit reached.' });
          return true;
        }
        const prevFlip = Boolean(profile.customPositions[id]?.flip);
        profile.customPositions[id] = prevFlip ? { x, y, flip: true } : { x, y };
      } else {
        sendJsonResponse(res, 400, { ok: false, error: 'Invalid object type.' });
        return true;
      }
      save();
      sendJsonResponse(res, 200, { ok: true, profile });
      return true;
    }

    // 13g2. POST /essaytown/layout/rotate (horizontal flip toggle for any placed/built item)
    if (req.method === 'POST' && reqUrl === '/essaytown/layout/rotate') {
      const body = await readJsonBody(req);
      const kind = String(body?.kind || '').trim();
      const id = String(body?.id || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      if (!id) {
        sendJsonResponse(res, 400, { ok: false, error: 'Missing object ID to flip.' });
        return true;
      }
      let flipped = false;
      if (kind === 'plot') {
        const pl = (profile.plots || []).find(p => p.id === id);
        if (!pl) {
          sendJsonResponse(res, 404, { ok: false, error: 'Crop plot not found.' });
          return true;
        }
        flipped = !pl.flip;
        if (flipped) pl.flip = true;
        else delete pl.flip;
      } else if (kind === 'placed') {
        const it = (profile.placedItems || []).find(p => p.uid === id);
        if (!it) {
          sendJsonResponse(res, 404, { ok: false, error: 'Decoration not found.' });
          return true;
        }
        flipped = !it.flip;
        if (flipped) it.flip = true;
        else delete it.flip;
      } else if (['starter', 'building', 'resident', 'pasture', 'deco'].includes(kind)) {
        if (!profile.customPositions || typeof profile.customPositions !== 'object') {
          profile.customPositions = {};
        }
        const cur = profile.customPositions[id];
        if (!cur && Object.keys(profile.customPositions).length >= 40) {
          sendJsonResponse(res, 400, { ok: false, error: 'Custom layout limit reached.' });
          return true;
        }
        const starter = Object.values(ESSAY_TOWN_STARTER_HOUSES).find(h => h.id === id);
        const defRect = starter || ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[id];
        const x = Number.isFinite(Number(cur?.x)) ? Number(cur.x) : (defRect?.x ?? 900);
        const y = Number.isFinite(Number(cur?.y)) ? Number(cur.y) : (defRect?.y ?? 520);
        flipped = !cur?.flip;
        profile.customPositions[id] = flipped ? { x, y, flip: true } : { x, y };
      } else {
        sendJsonResponse(res, 400, { ok: false, error: 'Invalid object type.' });
        return true;
      }
      save();
      sendJsonResponse(res, 200, { ok: true, flipped, profile });
      return true;
    }

    // 13h. POST /essaytown/layout/store (put placed decoration or empty extra plot back into buildBag)
    if (req.method === 'POST' && reqUrl === '/essaytown/layout/store') {
      const body = await readJsonBody(req);
      const kind = String(body?.kind || '').trim();
      const id = String(body?.id || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      if (!profile.buildBag || typeof profile.buildBag !== 'object') profile.buildBag = {};

      if (kind === 'placed') {
        const idx = (profile.placedItems || []).findIndex(p => p.uid === id);
        if (idx < 0) {
          sendJsonResponse(res, 404, { ok: false, error: 'Decoration not found.' });
          return true;
        }
        const [removed] = profile.placedItems.splice(idx, 1);
        profile.buildBag[removed.itemId] = Math.min(20, Number(profile.buildBag[removed.itemId] || 0) + 1);
        save();
        sendJsonResponse(res, 200, { ok: true, storedItemId: removed.itemId, profile, stats: computeProfileStats(profile) });
        return true;
      }

      if (kind === 'plot') {
        const plots = profile.plots || [];
        if (plots.length <= 1) {
          sendJsonResponse(res, 400, { ok: false, error: 'Must keep at least 1 crop plot on the map.' });
          return true;
        }
        const idx = plots.findIndex(p => p.id === id);
        if (idx < 0) {
          sendJsonResponse(res, 404, { ok: false, error: 'Crop plot not found.' });
          return true;
        }
        if (plots[idx].seedId) {
          sendJsonResponse(res, 400, { ok: false, error: 'Harvest the crop on this plot before storing it.' });
          return true;
        }
        plots.splice(idx, 1);
        profile.buildBag.plot_extra = Math.min(20, Number(profile.buildBag.plot_extra || 0) + 1);
        save();
        sendJsonResponse(res, 200, { ok: true, storedItemId: 'plot_extra', profile, stats: computeProfileStats(profile) });
        return true;
      }

      if (kind === 'building') {
        const idx = (profile.unlockedFactories || []).indexOf(id);
        if (idx < 0) {
          sendJsonResponse(res, 404, { ok: false, error: 'Factory not found on map.' });
          return true;
        }
        if (Number(profile.factoryBuildReadyAt?.[id] || 0) > Date.now()) {
          sendJsonResponse(res, 400, { ok: false, error: 'Wait until construction finishes before storing this factory!' });
          return true;
        }
        if (profile.factoryJobs?.[id]) {
          sendJsonResponse(res, 400, { ok: false, error: 'Collect ready/crafting items before storing this factory!' });
          return true;
        }
        profile.unlockedFactories.splice(idx, 1);
        if (!profile.factoryLevels) profile.factoryLevels = {};
        profile.factoryLevels[id] = Math.max(1, Number(profile.factoryLevels[id] || 1));
        if (profile.customPositions) delete profile.customPositions[id];
        profile.buildBag[id] = 1;
        save();
        sendJsonResponse(res, 200, { ok: true, storedItemId: id, profile, stats: computeProfileStats(profile) });
        return true;
      }

      if (kind === 'resident') {
        const idx = (profile.unlockedResidents || []).indexOf(id);
        if (idx < 0) {
          sendJsonResponse(res, 404, { ok: false, error: 'Villager house not found on map.' });
          return true;
        }
        profile.unlockedResidents.splice(idx, 1);
        if (profile.customPositions) delete profile.customPositions[id];
        profile.buildBag[id] = 1;
        save();
        sendJsonResponse(res, 200, { ok: true, storedItemId: id, profile, stats: computeProfileStats(profile) });
        return true;
      }

      sendJsonResponse(res, 400, { ok: false, error: 'Only factories, villager houses, empty plots, or decorations can be stored.' });
      return true;
    }

    // 13i. POST /essaytown/layout/store-all (Township Edit Mode: clear non-busy items in a zone into buildBag)
    if (req.method === 'POST' && reqUrl === '/essaytown/layout/store-all') {
      const body = await readJsonBody(req);
      const zoneId = String(body?.zoneId || 'zone_1').trim();
      if (!profile.buildBag || typeof profile.buildBag !== 'object') profile.buildBag = {};
      if (!profile.factoryLevels || typeof profile.factoryLevels !== 'object') profile.factoryLevels = {};
      const now = Date.now();
      let storedCount = 0;
      let skippedBusyCount = 0;

      // 1. Decorations in this zone
      const keepPlaced = [];
      for (const it of (profile.placedItems || [])) {
        if ((it.zoneId || 'zone_1') === zoneId) {
          profile.buildBag[it.itemId] = Math.min(20, Number(profile.buildBag[it.itemId] || 0) + 1);
          storedCount += 1;
        } else {
          keepPlaced.push(it);
        }
      }
      profile.placedItems = keepPlaced;

      // 2. Empty plots in this zone (always keep at least 1 plot total across map)
      const keepPlots = [];
      let totalPlotsLeft = (profile.plots || []).length;
      for (const pl of (profile.plots || [])) {
        if ((pl.zoneId || 'zone_1') !== zoneId) {
          keepPlots.push(pl);
          continue;
        }
        if (pl.seedId) {
          keepPlots.push(pl);
          skippedBusyCount += 1;
          continue;
        }
        if (totalPlotsLeft <= 1) {
          keepPlots.push(pl);
          continue;
        }
        profile.buildBag.plot_extra = Math.min(20, Number(profile.buildBag.plot_extra || 0) + 1);
        totalPlotsLeft -= 1;
        storedCount += 1;
      }
      profile.plots = keepPlots;

      // 3. Idle factories in this zone (preserve factoryLevels!)
      const keepFactories = [];
      for (const fid of (profile.unlockedFactories || [])) {
        const meta = ESSAY_TOWN_BUILDINGS.find(b => b.id === fid);
        if (!meta || (meta.zoneId || 'zone_1') !== zoneId) {
          keepFactories.push(fid);
          continue;
        }
        const buildingBusy = Boolean(profile.factoryJobs?.[fid]) || Number(profile.factoryBuildReadyAt?.[fid] || 0) > now;
        if (buildingBusy) {
          keepFactories.push(fid);
          skippedBusyCount += 1;
          continue;
        }
        profile.factoryLevels[fid] = Math.max(1, Number(profile.factoryLevels[fid] || 1));
        if (profile.customPositions) delete profile.customPositions[fid];
        profile.buildBag[fid] = 1;
        storedCount += 1;
      }
      profile.unlockedFactories = keepFactories;

      // 4. Resident cottages (zone_1)
      if (zoneId === 'zone_1') {
        for (const rid of (profile.unlockedResidents || [])) {
          if (profile.customPositions) delete profile.customPositions[rid];
          profile.buildBag[rid] = 1;
          storedCount += 1;
        }
        profile.unlockedResidents = [];
      }

      if (storedCount === 0) {
        sendJsonResponse(res, 400, {
          ok: false,
          error: skippedBusyCount > 0
            ? 'Remaining items are busy crafting or growing. Harvest them first!'
            : 'No items left to store in this region.'
        });
        return true;
      }

      save();
      sendJsonResponse(res, 200, { ok: true, storedCount, skippedBusyCount, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 14. POST /essaytown/market/sell (sell inventory goods manually at the truck)
    if (req.method === 'POST' && reqUrl === '/essaytown/market/sell') {
      const body = await readJsonBody(req);
      const productId = String(body?.productId || '').trim();
      const qty = Math.max(1, Math.min(50, Math.floor(Number(body?.qty) || 1)));
      const product = ESSAY_TOWN_PRODUCTS[productId];
      if (!product) {
        sendJsonResponse(res, 404, { ok: false, error: 'Product not found.' });
        return true;
      }
      const have = Number(profile.inventory[productId] || 0);
      if (have < qty) {
        sendJsonResponse(res, 400, { ok: false, error: `Not enough ${product.label} in Barn (have ${have}).` });
        return true;
      }
      // Anti-soft-lock tutorial guard: keep at least 2 tomatoes for juice_factory crafting!
      if (!profile.tutorialDone && productId === 'tomato' && !profile.unlockedFactories.includes('juice_factory') && (have - qty) < 2) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'TUTORIAL_KEEP_TOMATOES',
          error: 'Tutorial: sell only 1 Tomato and keep 2 for the Juice Factory!'
        });
        return true;
      }
      const earned = product.sellPrice * qty;
      profile.inventory[productId] = have - qty;
      if (profile.inventory[productId] <= 0) delete profile.inventory[productId];
      profile.coins += earned;
      profile.totalCoinsEarned += earned;
      save();
      sendJsonResponse(res, 200, { ok: true, earned, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 15. POST /essaytown/hints/buy
    if (req.method === 'POST' && reqUrl === '/essaytown/hints/buy') {
      const body = await readJsonBody(req);
      const sentenceId = String(body?.sentenceId || '').trim();
      const hintType = String(body?.hintType || '').trim();
      const sentence = sentenceMap.get(sentenceId);
      if (!sentence || !ESSAY_TOWN_HINT_COSTS[hintType]) {
        sendJsonResponse(res, 400, { ok: false, error: 'Invalid hint type.' });
        return true;
      }
      const unlocked = Array.isArray(profile.hintsUnlocked[sentenceId]) ? [...profile.hintsUnlocked[sentenceId]] : [];
      if (unlocked.includes(hintType)) {
        const hintText = hintType === 'vocab' ? sentence.vocabHint : hintType === 'frame' ? sentence.frameHint : sentence.modelEn;
        sendJsonResponse(res, 200, { ok: true, alreadyUnlocked: true, hintText, profile });
        return true;
      }
      const fails = Number(profile.failCounts[sentenceId] || 0);
      const isFreeRescue = hintType === 'model' && fails >= ESSAY_TOWN_RESCUE_FAIL_THRESHOLD && profile.coins < ESSAY_TOWN_HINT_COSTS.model;
      const cost = isFreeRescue ? 0 : ESSAY_TOWN_HINT_COSTS[hintType];
      if (profile.coins < cost) {
        sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins for hint (need ${cost}).` });
        return true;
      }
      profile.coins -= cost;
      unlocked.push(hintType);
      profile.hintsUnlocked[sentenceId] = unlocked;
      save();
      const hintText = hintType === 'vocab' ? sentence.vocabHint : hintType === 'frame' ? sentence.frameHint : sentence.modelEn;
      sendJsonResponse(res, 200, { ok: true, spent: cost, isFreeRescue, hintText, profile, stats: computeProfileStats(profile) });
      return true;
    }

    // 16. POST /essaytown/friends/add
    if (req.method === 'POST' && reqUrl === '/essaytown/friends/add') {
      const body = await readJsonBody(req);
      const code = String(body?.friendCode || '').trim().toUpperCase();
      if (code === profile.friendCode) {
        sendJsonResponse(res, 400, { ok: false, error: 'Cannot add yourself as a friend.' });
        return true;
      }
      const target = findTownByFriendCode(store, code);
      if (!target) {
        sendJsonResponse(res, 404, { ok: false, error: `No town found with code "${code}".` });
        return true;
      }
      if (!profile.friends.includes(target.friendCode)) {
        profile.friends.push(target.friendCode);
        save();
      }
      sendJsonResponse(res, 200, {
        ok: true,
        friend: target.isNpc ? buildCompactFriendCard(target.npc) : buildCompactFriendCard({ ...target, isNpc: false }),
        profile
      });
      return true;
    }

    // 17. GET /essaytown/visit/:friendCode (STRICT PRIVACY: ZERO essay/sentence data)
    const visitMatch = reqUrl.match(/^\/essaytown\/visit\/([A-Za-z0-9-]+)$/);
    if (req.method === 'GET' && visitMatch) {
      const target = findTownByFriendCode(store, visitMatch[1]);
      if (!target) {
        sendJsonResponse(res, 404, { ok: false, error: 'Town not found.' });
        return true;
      }
      const today = getTodayIsoDate();
      const giftToday = profile.giftLog?.date === today ? profile.giftLog : { date: today, count: 0, targets: [] };
      const alreadyGifted = giftToday.targets.includes(target.friendCode);
      const canGiftSeedToday = !alreadyGifted && giftToday.count < ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY;

      sendJsonResponse(res, 200, {
        ok: true,
        town: buildPrivacySafeVisitTown(target),
        canGiftSeedToday,
        alreadyGiftedToday: alreadyGifted,
        giftSeedsUsedToday: giftToday.count,
        maxGiftSeedsPerDay: ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY
      });
      return true;
    }

    // 18. POST /essaytown/visit/:friendCode/gift-seed (and alias /reward) -> SEED-ONLY (0 Xu)
    const giftMatch = reqUrl.match(/^\/essaytown\/visit\/([A-Za-z0-9-]+)\/(?:gift-seed|reward)$/);
    if (req.method === 'POST' && giftMatch) {
      const target = findTownByFriendCode(store, giftMatch[1]);
      if (!target) {
        sendJsonResponse(res, 404, { ok: false, error: 'Friend town not found.' });
        return true;
      }
      if (target.friendCode === profile.friendCode) {
        sendJsonResponse(res, 400, { ok: false, error: 'Cannot gift seeds to yourself.' });
        return true;
      }
      const today = getTodayIsoDate();
      if (!profile.giftLog || profile.giftLog.date !== today) {
        profile.giftLog = { date: today, count: 0, targets: [] };
      }
      if (profile.giftLog.targets.includes(target.friendCode)) {
        sendJsonResponse(res, 429, {
          ok: false,
          error: 'You already gifted seeds to this friend today.'
        });
        return true;
      }
      if (profile.giftLog.count >= ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY) {
        sendJsonResponse(res, 429, {
          ok: false,
          error: `Daily seed gift limit reached (${ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY}/${ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY}).`
        });
        return true;
      }

      // Seed-only gifting: 0 coins awarded!
      profile.giftLog.count += 1;
      profile.giftLog.targets.push(target.friendCode);
      profile.seeds.tomato = (Number(profile.seeds.tomato || 0)) + 1;
      if (!target.isNpc && target.profile) {
        target.profile.seeds.tomato = (Number(target.profile.seeds.tomato || 0)) + 1;
        target.profile.receivedGiftSeeds = (Number(target.profile.receivedGiftSeeds || 0)) + 1;
      }
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        giftedSeedId: 'tomato',
        giftedSeedQty: 1,
        thankYouSeedQty: 1,
        coinsReward: 0,
        giftSeedsUsedToday: profile.giftLog.count,
        maxGiftSeedsPerDay: ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // ==========================================
    // TOURNAMENT ROUTES (Server-authoritative)
    // ==========================================
    // 19. POST /essaytown/tournaments (create)
    if (req.method === 'POST' && reqUrl === '/essaytown/tournaments') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Only Admins or Teachers can create tournaments.' });
        return true;
      }
      const body = await readJsonBody(req);
      const essayId = String(body?.essayId || body?.chainId || 'z1_e01_education');
      const essay = findEssayById(essayId, activeEssays);
      let sentences = [];
      if (typeof body?.customEssayText === 'string' && body.customEssayText.trim()) {
        sentences = body.customEssayText.split('\n').map(l => l.trim()).filter(Boolean).map((line, i) => {
          const [vi, modelEn] = line.split('|').map(x => String(x || '').trim());
          return {
            id: `t_s${i + 1}`,
            order: i + 1,
            section: `Sentence ${i + 1}`,
            vi: vi || line,
            modelEn: modelEn || vi || line,
            keywords: (modelEn || vi || '').toLowerCase().match(/[a-z]{4,}/g)?.slice(0, 8) || []
          };
        });
      } else {
        sentences = (essay?.sentences || []).map(s => ({ ...s }));
      }
      if (sentences.length === 0) {
        sendJsonResponse(res, 400, { ok: false, error: 'Tournament needs at least 1 sentence.' });
        return true;
      }
      const durationDays = Math.max(1, Math.min(60, Math.floor(Number(body?.durationDays) || 7)));
      const now = Date.now();
      const t = {
        id: `t_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        title: String(body?.title || 'EssayTown Tournament').trim().slice(0, 100),
        essayId: essay?.id || 'z1_e01_education',
        status: ['active', 'paused'].includes(body?.status) ? body.status : 'active',
        createdAtMs: now,
        endsAtMs: now + durationDays * 86400000,
        minAvgScore: ESSAY_TOWN_TOURNAMENT_MIN_AVG,
        finalized: false,
        prizes: {
          rank1: Math.max(0, Math.floor(Number(body?.prizes?.rank1) || 200)),
          rank2: Math.max(0, Math.floor(Number(body?.prizes?.rank2) || 120)),
          rank3: Math.max(0, Math.floor(Number(body?.prizes?.rank3) || 80)),
          participation: Math.max(0, Math.floor(Number(body?.prizes?.participation) || 25))
        },
        sentences,
        entries: {}
      };
      store.essayTownTournaments.unshift(t);
      save();
      sendJsonResponse(res, 200, { ok: true, tournament: buildTournamentPublicView(t, viewer.username, store.users) });
      return true;
    }

    // 20. POST /essaytown/tournaments/:id/status
    const tStatusMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/status$/);
    if (req.method === 'POST' && tStatusMatch) {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Only tournament hosts can update status.' });
        return true;
      }
      const t = store.essayTownTournaments.find(x => x.id === tStatusMatch[1]);
      if (!t) {
        sendJsonResponse(res, 404, { ok: false, error: 'Tournament not found.' });
        return true;
      }
      const body = await readJsonBody(req);
      if (['active', 'paused', 'ended'].includes(body?.status)) t.status = body.status;
      save();
      sendJsonResponse(res, 200, { ok: true, tournament: buildTournamentPublicView(t, viewer.username, store.users) });
      return true;
    }

    // 21. POST /essaytown/tournaments/:id/start
    const tStartMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/start$/);
    if (req.method === 'POST' && tStartMatch) {
      const t = store.essayTownTournaments.find(x => x.id === tStartMatch[1]);
      if (!t) {
        sendJsonResponse(res, 404, { ok: false, error: 'Tournament not found.' });
        return true;
      }
      if (t.status !== 'active') {
        sendJsonResponse(res, 400, { ok: false, error: 'Tournament is not open.' });
        return true;
      }
      if (!t.entries[viewer.username]) {
        t.entries[viewer.username] = {
          startedAtMs: Date.now(),
          finishedAtMs: null,
          sentenceScores: {},
          sentenceTexts: {},
          rewardPaid: false,
          rewardCoins: 0
        };
        save();
      }
      sendJsonResponse(res, 200, { ok: true, tournament: buildTournamentPublicView(t, viewer.username, store.users) });
      return true;
    }

    // 22. POST /essaytown/tournaments/:id/submit-sentence
    const tSubMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/submit-sentence$/);
    if (req.method === 'POST' && tSubMatch) {
      const t = store.essayTownTournaments.find(x => x.id === tSubMatch[1]);
      if (!t || t.status !== 'active') {
        sendJsonResponse(res, 400, { ok: false, error: 'Tournament is not active.' });
        return true;
      }
      const entry = t.entries[viewer.username];
      if (!entry) {
        sendJsonResponse(res, 400, { ok: false, error: 'Click "Join Tournament" first.' });
        return true;
      }
      const body = await readJsonBody(req);
      const sentence = (t.sentences || []).find(s => s.id === body?.sentenceId);
      if (!sentence) {
        sendJsonResponse(res, 404, { ok: false, error: 'Tournament sentence not found.' });
        return true;
      }
      const graded = await gradeSentenceWithCache({
        store,
        sentence,
        userText: body?.text || '',
        getEffectiveGeminiKey,
        callGeminiServerJson
      });
      if (graded.passed) {
        const prev = Number(entry.sentenceScores[sentence.id] || 0);
        if (graded.score >= prev) {
          entry.sentenceScores[sentence.id] = graded.score;
          entry.sentenceTexts[sentence.id] = String(body?.text || '').trim().slice(0, 320);
        }
        const doneCount = t.sentences.filter(s => Number(entry.sentenceScores[s.id] || 0) > 0).length;
        if (doneCount === t.sentences.length && !entry.finishedAtMs) {
          entry.finishedAtMs = Date.now();
        }
      }
      save();
      sendJsonResponse(res, 200, { ok: true, grade: graded, tournament: buildTournamentPublicView(t, viewer.username, store.users) });
      return true;
    }

    // 23. POST /essaytown/tournaments/:id/finalize (idempotent payout)
    const tFinMatch = reqUrl.match(/^\/essaytown\/tournaments\/([A-Za-z0-9_-]+)\/finalize$/);
    if (req.method === 'POST' && tFinMatch) {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Only tournament hosts can finalize and pay prizes.' });
        return true;
      }
      const t = store.essayTownTournaments.find(x => x.id === tFinMatch[1]);
      if (!t) {
        sendJsonResponse(res, 404, { ok: false, error: 'Tournament not found.' });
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

    // 24. POST /essaytown/fishing/cast (Zone 3 Pier Fishing Minigame)
    if (req.method === 'POST' && reqUrl === '/essaytown/fishing/cast') {
      if (!profile.unlockedZones.includes('zone_3')) {
        sendJsonResponse(res, 403, { ok: false, error: 'Unlock Town 3: Gull Pier to go fishing!' });
        return true;
      }
      const today = getTodayIsoDate();
      const fishToday = profile.fishingLog?.date === today ? profile.fishingLog : { date: today, count: 0 };
      if (fishToday.count >= ESSAY_TOWN_MAX_FISH_PER_DAY) {
        sendJsonResponse(res, 429, {
          ok: false,
          error: `Daily fishing limit reached (${ESSAY_TOWN_MAX_FISH_PER_DAY}/${ESSAY_TOWN_MAX_FISH_PER_DAY}). Come back tomorrow!`
        });
        return true;
      }
      const fishList = Object.values(ESSAY_TOWN_FISH_TYPES);
      const totalWeight = fishList.reduce((acc, f) => acc + Number(f.weight || 1), 0);
      let roll = crypto.randomInt(totalWeight);
      let picked = fishList[0];
      for (const f of fishList) {
        roll -= Number(f.weight || 1);
        if (roll < 0) {
          picked = f;
          break;
        }
      }
      const now = Date.now();
      if (pendingFishingCasts.size > 500) {
        for (const [k, v] of pendingFishingCasts.entries()) {
          if (now > Number(v?.expiresAtMs || 0)) pendingFishingCasts.delete(k);
        }
      }
      const castId = `cast_${crypto.randomBytes(6).toString('hex')}`;
      pendingFishingCasts.set(viewer.username, {
        castId,
        fishId: picked.id,
        createdAtMs: now,
        expiresAtMs: now + 60000
      });
      sendJsonResponse(res, 200, {
        ok: true,
        castId,
        fish: picked,
        catchesToday: fishToday.count,
        maxCatchesPerDay: ESSAY_TOWN_MAX_FISH_PER_DAY
      });
      return true;
    }

    // 25. POST /essaytown/fishing/reel (single-use cast token, 0 passive coins)
    if (req.method === 'POST' && reqUrl === '/essaytown/fishing/reel') {
      const body = await readJsonBody(req);
      const castId = String(body?.castId || '').trim();
      const hitQuality = ['perfect', 'good', 'miss'].includes(body?.hitQuality) ? body.hitQuality : 'miss';
      const pending = pendingFishingCasts.get(viewer.username);
      if (!pending || pending.castId !== castId) {
        sendJsonResponse(res, 400, { ok: false, error: 'Fishing cast expired or invalid. Cast again!' });
        return true;
      }
      pendingFishingCasts.delete(viewer.username);
      const now = Date.now();
      const fishMeta = ESSAY_TOWN_FISH_TYPES[pending.fishId] || ESSAY_TOWN_FISH_TYPES.fish_mackerel;
      if (now > pending.expiresAtMs) {
        sendJsonResponse(res, 400, { ok: false, error: 'The fish got away! Cast again.' });
        return true;
      }
      const today = getTodayIsoDate();
      if (!profile.fishingLog || profile.fishingLog.date !== today) {
        profile.fishingLog = { date: today, count: 0 };
      }
      if (hitQuality === 'miss') {
        sendJsonResponse(res, 200, {
          ok: true,
          caught: false,
          hitQuality: 'miss',
          caughtQty: 0,
          fish: fishMeta,
          coinsAdded: 0,
          catchesToday: profile.fishingLog.count,
          maxCatchesPerDay: ESSAY_TOWN_MAX_FISH_PER_DAY,
          profile,
          stats: computeProfileStats(profile)
        });
        return true;
      }
      if (profile.fishingLog.count >= ESSAY_TOWN_MAX_FISH_PER_DAY) {
        sendJsonResponse(res, 429, {
          ok: false,
          error: `Daily fishing limit reached (${ESSAY_TOWN_MAX_FISH_PER_DAY}/${ESSAY_TOWN_MAX_FISH_PER_DAY})!`
        });
        return true;
      }
      const caughtQty = (hitQuality === 'perfect' && fishMeta.rarity !== 'epic') ? 2 : 1;
      profile.inventory[fishMeta.id] = Math.min(999, Number(profile.inventory[fishMeta.id] || 0) + caughtQty);
      profile.fishingLog.count += 1;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        caught: true,
        hitQuality,
        caughtQty,
        fish: fishMeta,
        coinsAdded: 0,
        catchesToday: profile.fishingLog.count,
        maxCatchesPerDay: ESSAY_TOWN_MAX_FISH_PER_DAY,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 19. POST /essaytown/gather (Chop Wood / Mine Stone / Cut Grass using 50 Energy system)
    if (req.method === 'POST' && reqUrl === '/essaytown/gather') {
      const body = await readJsonBody(req);
      const nodeId = String(body?.nodeId || '').trim();
      const node = ESSAY_TOWN_MAP_NODES.find(n => n.id === nodeId);
      if (!node) {
        sendJsonResponse(res, 404, { ok: false, error: 'Resource node not found.' });
        return true;
      }
      if (!profile.unlockedZones.includes(node.zoneId)) {
        sendJsonResponse(res, 403, { ok: false, error: 'Unlock this land before gathering here.' });
        return true;
      }
      const resMeta = ESSAY_TOWN_RESOURCES[node.resourceId];
      if (!resMeta) {
        sendJsonResponse(res, 400, { ok: false, error: 'Unknown resource type.' });
        return true;
      }
      const now = Date.now();
      const respawnAt = Number(profile.nodeRespawnAt?.[nodeId] || 0);
      if (respawnAt > now) {
        const remain = Math.ceil((respawnAt - now) / 1000);
        sendJsonResponse(res, 400, { ok: false, code: 'NODE_RESPAWNING', error: `Regrowing! Ready in ${remain}s.` });
        return true;
      }
      const energyInfoBefore = syncProfileEnergy(profile, now);
      if (energyInfoBefore.current < resMeta.energyCost) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'NOT_ENOUGH_ENERGY',
          error: `Need ${resMeta.energyCost} Energy (you have ${energyInfoBefore.current}). Visit Energy Shop or wait for regen!`,
          energyInfo: energyInfoBefore
        });
        return true;
      }
      if (profile.energy >= ESSAY_TOWN_ENERGY_MAX) {
        profile.lastEnergyUpdatedAtMs = now;
      }
      profile.energy = Math.max(0, profile.energy - resMeta.energyCost);
      profile.inventory[resMeta.id] = Math.min(999, Number(profile.inventory[resMeta.id] || 0) + resMeta.yieldQty);
      profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + resMeta.xpReward);
      profile.nodeRespawnAt = profile.nodeRespawnAt || {};
      profile.nodeRespawnAt[nodeId] = now + resMeta.respawnSeconds * 1000;
      const energyInfo = syncProfileEnergy(profile, now);
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        gathered: {
          nodeId,
          resourceId: resMeta.id,
          label: resMeta.label,
          qty: resMeta.yieldQty,
          energySpent: resMeta.energyCost,
          xpGain: resMeta.xpReward,
          respawnAtMs: profile.nodeRespawnAt[nodeId]
        },
        energyInfo,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 20. POST /essaytown/energy/use (consume from Barn or buy-and-use stamina item)
    if (req.method === 'POST' && reqUrl === '/essaytown/energy/use') {
      const body = await readJsonBody(req);
      const itemId = String(body?.itemId || '').trim();
      const buyIfMissing = Boolean(body?.buyIfMissing);
      const item = ESSAY_TOWN_ENERGY_ITEMS[itemId];
      if (!item || item.type !== 'energy') {
        sendJsonResponse(res, 404, { ok: false, error: 'Energy item not found.' });
        return true;
      }
      const now = Date.now();
      const curEnergy = syncProfileEnergy(profile, now);
      if (curEnergy.current >= ESSAY_TOWN_ENERGY_MAX) {
        sendJsonResponse(res, 400, { ok: false, error: 'Your Energy is already full (50/50)!' });
        return true;
      }
      profile.consumables = profile.consumables || {};
      const owned = Number(profile.consumables[itemId] || 0);
      let spent = 0;
      if (owned > 0) {
        profile.consumables[itemId] = owned - 1;
        if (profile.consumables[itemId] <= 0) delete profile.consumables[itemId];
      } else if (buyIfMissing) {
        if (profile.coins < item.cost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins (need ${item.cost}, have ${profile.coins}).` });
          return true;
        }
        profile.coins -= item.cost;
        spent = item.cost;
      } else {
        sendJsonResponse(res, 400, { ok: false, error: `No ${item.label} in your Barn. Buy it in the Energy Shop!` });
        return true;
      }
      const before = profile.energy;
      profile.energy = item.fullRefill
        ? ESSAY_TOWN_ENERGY_MAX
        : Math.min(ESSAY_TOWN_ENERGY_MAX, profile.energy + item.energyGain);
      if (profile.energy >= ESSAY_TOWN_ENERGY_MAX) {
        profile.lastEnergyUpdatedAtMs = now;
      }
      const energyInfo = syncProfileEnergy(profile, now);
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        usedItem: itemId,
        energyAdded: profile.energy - before,
        spent,
        energyInfo,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 21. POST /essaytown/plots/fertilize (instant finish growing crop via Speed Fertilizer)
    if (req.method === 'POST' && reqUrl === '/essaytown/plots/fertilize') {
      const body = await readJsonBody(req);
      const plotId = String(body?.plotId || '').trim();
      const buyIfMissing = Boolean(body?.buyIfMissing);
      const plot = (profile.plots || []).find(p => p.id === plotId);
      if (!plot || !plot.seedId) {
        sendJsonResponse(res, 404, { ok: false, error: 'No growing crop found on this plot.' });
        return true;
      }
      const now = Date.now();
      if (Number(plot.readyAtMs || 0) <= now) {
        sendJsonResponse(res, 400, { ok: false, error: 'This crop is already ripe!' });
        return true;
      }
      const fert = ESSAY_TOWN_ENERGY_ITEMS.speed_fertilizer;
      profile.consumables = profile.consumables || {};
      const owned = Number(profile.consumables.speed_fertilizer || 0);
      let spent = 0;
      if (owned > 0) {
        profile.consumables.speed_fertilizer = owned - 1;
        if (profile.consumables.speed_fertilizer <= 0) delete profile.consumables.speed_fertilizer;
      } else if (buyIfMissing) {
        if (profile.coins < fert.cost) {
          sendJsonResponse(res, 400, { ok: false, error: `Not enough Coins for Speed Fertilizer (${fert.cost} Coins).` });
          return true;
        }
        profile.coins -= fert.cost;
        spent = fert.cost;
      } else {
        sendJsonResponse(res, 400, { ok: false, error: 'No Speed Fertilizer in Barn.' });
        return true;
      }
      plot.readyAtMs = now;
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        plotId,
        spent,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 22. POST /essaytown/factories/build (1 Factory = 1 Essay completed + Wood/Stone/Grass materials)
    if (req.method === 'POST' && reqUrl === '/essaytown/factories/build') {
      const body = await readJsonBody(req);
      const buildingId = String(body?.buildingId || '').trim();
      const building = ESSAY_TOWN_BUILDINGS.find(b => b.id === buildingId);
      if (!building) {
        sendJsonResponse(res, 404, { ok: false, error: 'Factory not found.' });
        return true;
      }
      if (profile.unlockedFactories.includes(buildingId) || Number(profile.buildBag?.[buildingId] || 0) > 0) {
        sendJsonResponse(res, 400, { ok: false, error: `${building.label} is already built or in your Build Bag.` });
        return true;
      }
      const linkedEssay = activeEssays.find(e => e.id === building.essayId);
      if (linkedEssay) {
        const prog = getEssayProgress(profile, linkedEssay);
        if (!prog.allDone) {
          sendJsonResponse(res, 400, {
            ok: false,
            code: 'ESSAY_REQUIRED',
            error: `Complete all ${prog.total} sentences of "${linkedEssay.shortTitle}" first (${prog.scoredCount}/${prog.total}).`
          });
          return true;
        }
      }
      const mats = building.buildMaterials || { wood: 0, stone: 0, grass: 0 };
      const missing = [];
      for (const [matId, need] of Object.entries(mats)) {
        const n = Number(need || 0);
        if (n <= 0) continue;
        const have = Number(profile.inventory?.[matId] || 0);
        if (have < n) {
          missing.push(`${n - have} ${ESSAY_TOWN_RESOURCES[matId]?.label || matId}`);
        }
      }
      if (missing.length > 0) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'MATERIALS_REQUIRED',
          error: `Missing materials: ${missing.join(', ')}. Chop trees, mine rocks, or cut grass!`
        });
        return true;
      }
      for (const [matId, need] of Object.entries(mats)) {
        const n = Number(need || 0);
        if (n <= 0) continue;
        profile.inventory[matId] = Math.max(0, Number(profile.inventory[matId] || 0) - n);
        if (profile.inventory[matId] <= 0) delete profile.inventory[matId];
      }
      if (!profile.unlockedFactories.includes(buildingId)) {
        profile.unlockedFactories.push(buildingId);
      }
      const now = Date.now();
      profile.factoryLevels = profile.factoryLevels || {};
      profile.factoryLevels[buildingId] = Math.max(1, Number(profile.factoryLevels[buildingId] || 1));
      profile.factoryBuildReadyAt = profile.factoryBuildReadyAt || {};
      profile.factoryBuildReadyAt[buildingId] = now + Math.max(2, Number(building.buildSeconds || 45)) * 1000;
      profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + 60);
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        builtFactoryId: buildingId,
        xpGain: 60,
        profile,
        stats: computeProfileStats(profile),
        essays: buildPublicEssayList(activeEssays, profile)
      });
      return true;
    }

    // 23. GET /essaytown/library (strictly viewer's own essay archive & writing stats)
    if (req.method === 'GET' && reqUrl === '/essaytown/library') {
      sendJsonResponse(res, 200, buildLibraryPayload(activeEssays, profile));
      return true;
    }

    // 24. POST /essaytown/travel (requires 15/15 Town 1 essays -> unlock Town 2 Harbor Bay + cutscene)
    if (req.method === 'POST' && reqUrl === '/essaytown/travel') {
      const body = await readJsonBody(req);
      const targetZoneId = String(body?.targetZoneId || 'zone_2').trim();
      const statsNow = computeProfileStats(profile);
      if (targetZoneId !== 'zone_2') {
        sendJsonResponse(res, 400, { ok: false, error: 'Only Town 2 (Harbor Bay) is unlocked via the Sunvale Highway Gate.' });
        return true;
      }
      if (statsNow.completedZone1EssaysCount < ESSAY_TOWN_TOWN1_ESSAY_TARGET) {
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'TOWN1_ESSAYS_INCOMPLETE',
          error: `Complete all ${ESSAY_TOWN_TOWN1_ESSAY_TARGET} essays in Town 1 first (${statsNow.completedZone1EssaysCount}/${ESSAY_TOWN_TOWN1_ESSAY_TARGET}).`
        });
        return true;
      }
      if (!profile.unlockedZones.includes('zone_2')) {
        profile.unlockedZones.push('zone_2');
      }
      if (!profile.unlockedEssays.includes('z2_e01_tea_house')) {
        profile.unlockedEssays.push('z2_e01_tea_house');
      }
      ensureZoneStarterPlots(profile, 'zone_2');
      const firstTrip = !profile.traveledToNewLand;
      profile.traveledToNewLand = true;
      if (firstTrip) {
        profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + 250);
      }
      save();
      sendJsonResponse(res, 200, {
        ...buildStatePayload({ store, viewer, profile }),
        cutscene: true,
        targetZoneId: 'zone_2',
        xpGain: firstTrip ? 250 : 0
      });
      return true;
    }

    // 25. POST /essaytown/admin/qa (Staff QA Tools: instant_harvest | drain_energy | refill_energy | unlock_all | reset)
    if (req.method === 'POST' && reqUrl === '/essaytown/admin/qa') {
      if (!isStaff) {
        sendJsonResponse(res, 403, { ok: false, error: 'Staff access required for QA tools.' });
        return true;
      }
      const body = await readJsonBody(req);
      const action = String(body?.action || '').trim();
      const now = Date.now();
      if (action === 'instant_harvest') {
        for (const p of (profile.plots || [])) {
          if (p.seedId) p.readyAtMs = now;
          if (Number(p.readyBuildAtMs || 0) > now) p.readyBuildAtMs = now;
        }
        for (const job of Object.values(profile.factoryJobs || {})) {
          if (job && Number(job.readyAtMs || 0) > now) job.readyAtMs = now;
        }
        for (const pj of Object.values(profile.pastureJobs || {})) {
          if (pj && Number(pj.readyAtMs || 0) > now) pj.readyAtMs = now;
        }
        for (const k of Object.keys(profile.factoryBuildReadyAt || {})) {
          profile.factoryBuildReadyAt[k] = now;
        }
        profile.nodeRespawnAt = {};
        save();
        sendJsonResponse(res, 200, { ...buildStatePayload({ store, viewer, profile }), qaAction: 'instant_harvest' });
        return true;
      }
      if (action === 'drain_energy') {
        profile.energy = 0;
        profile.lastEnergyUpdatedAtMs = now;
        save();
        sendJsonResponse(res, 200, { ...buildStatePayload({ store, viewer, profile }), qaAction: 'drain_energy' });
        return true;
      }
      if (action === 'refill_energy') {
        profile.energy = ESSAY_TOWN_ENERGY_MAX;
        profile.lastEnergyUpdatedAtMs = now;
        save();
        sendJsonResponse(res, 200, { ...buildStatePayload({ store, viewer, profile }), qaAction: 'refill_energy' });
        return true;
      }
      if (action === 'reset') {
        const keepCode = profile.friendCode;
        const keepTownName = profile.townName || 'Sunvale';
        const keepAvatar = profile.avatar;
        const keepFriends = profile.friends;
        const fresh = createFreshV2Profile(keepCode);
        fresh.townName = keepTownName;
        fresh.avatar = keepAvatar;
        fresh.friends = keepFriends;
        fresh.onboardingDone = true;
        store.essayTownProfiles[viewer.username] = fresh;
        save();
        sendJsonResponse(res, 200, { ...buildStatePayload({ store, viewer, profile: fresh }), qaAction: 'reset' });
        return true;
      }
      if (action === 'unlock_all') {
        if (!isSuperAdmin) {
          sendJsonResponse(res, 403, { ok: false, code: 'SUPER_ADMIN_ONLY', error: 'Super Admin required for Unlock All.' });
          return true;
        }
        profile.unlockedZones = ESSAY_TOWN_ZONES.filter(z => !z.comingSoon).map(z => z.id);
        profile.unlockedChunksByZone = getAllChunkIdsByZone();
        profile.unlockedEssays = activeEssays.map(e => e.id);
        profile.completedEssays = activeEssays.map(e => e.id);
        profile.unlockedFactories = ESSAY_TOWN_BUILDINGS.map(b => b.id);
        profile.unlockedResidents = ESSAY_TOWN_RESIDENTS.map(r => r.id);
        profile.livestock = { chicken: 4, cow: 3, sheep: 3, pig: 3, bee: 3 };
        profile.pastureJobs = {
          chicken: { productId: 'egg', qty: 4, startedAtMs: now - 60000, readyAtMs: now - 1000 },
          cow: { productId: 'milk', qty: 3, startedAtMs: now - 80000, readyAtMs: now - 1000 },
          sheep: { productId: 'wool', qty: 3, startedAtMs: now - 90000, readyAtMs: now - 1000 },
          pig: { productId: 'bacon', qty: 3, startedAtMs: now - 100000, readyAtMs: now - 1000 },
          bee: { productId: 'honey', qty: 3, startedAtMs: now - 120000, readyAtMs: now - 1000 }
        };
        profile.coins = Math.max(profile.coins, 9999);
        profile.townLevel = Math.max(profile.townLevel, 21);
        profile.xp = Math.max(profile.xp || 0, 4000);
        profile.energy = ESSAY_TOWN_ENERGY_MAX;
        profile.lastEnergyUpdatedAtMs = now;
        profile.inventory.wood = Math.max(Number(profile.inventory.wood || 0), 30);
        profile.inventory.stone = Math.max(Number(profile.inventory.stone || 0), 30);
        profile.inventory.grass = Math.max(Number(profile.inventory.grass || 0), 30);
        profile.inventory.tomato = Math.max(Number(profile.inventory.tomato || 0), 20);
        profile.inventory.wheat = Math.max(Number(profile.inventory.wheat || 0), 20);
        profile.inventory.corn = Math.max(Number(profile.inventory.corn || 0), 20);
        profile.inventory.carrot = Math.max(Number(profile.inventory.carrot || 0), 20);
        profile.inventory.sugarcane = Math.max(Number(profile.inventory.sugarcane || 0), 20);
        profile.inventory.cacao = Math.max(Number(profile.inventory.cacao || 0), 20);
        profile.plots = [
          { id: 'plot_1', zoneId: 'zone_1', x: 272, y: 424, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_2', zoneId: 'zone_1', x: 328, y: 454, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_3', zoneId: 'zone_1', x: 384, y: 484, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_4', zoneId: 'zone_1', x: 440, y: 514, seedId: 'wheat', plantedAtMs: now - 60000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_5', zoneId: 'zone_1', x: 216, y: 454, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_6', zoneId: 'zone_1', x: 272, y: 484, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_7', zoneId: 'zone_1', x: 328, y: 514, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_8', zoneId: 'zone_1', x: 384, y: 544, seedId: 'corn', plantedAtMs: now - 90000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_9', zoneId: 'zone_1', x: 160, y: 484, seedId: 'tomato', plantedAtMs: now - 200000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_10', zoneId: 'zone_1', x: 216, y: 514, seedId: 'tomato', plantedAtMs: now - 200000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_11', zoneId: 'zone_1', x: 272, y: 544, seedId: 'carrot', plantedAtMs: now - 350000, readyAtMs: now - 1000, readyBuildAtMs: 0 },
          { id: 'plot_12', zoneId: 'zone_1', x: 328, y: 574, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
        ];
        profile.consumables = { ...(profile.consumables || {}), energy_drink: 3, berry_snack: 3, speed_fertilizer: 5, expansion_coupon: 2 };
        for (const b of ESSAY_TOWN_BUILDINGS) {
          profile.factoryLevels = profile.factoryLevels || {};
          profile.factoryLevels[b.id] = 3;
          profile.factoryBuildReadyAt = profile.factoryBuildReadyAt || {};
          profile.factoryBuildReadyAt[b.id] = 0;
        }
        profile.tutorialDone = true;
        profile.onboardingDone = true;
        ensureZoneStarterPlots(profile, 'zone_2');
        ensureZoneStarterPlots(profile, 'zone_4');
        save();
        sendJsonResponse(res, 200, { ...buildStatePayload({ store, viewer, profile }), qaAction: 'unlock_all' });
        return true;
      }
      sendJsonResponse(res, 400, { ok: false, error: 'Unknown QA action.' });
      return true;
    }

    // 26. POST /essaytown/pastures/feed (zero passive coins, consumes 1 feed crop from Barn)
    if (req.method === 'POST' && reqUrl === '/essaytown/pastures/feed') {
      const body = await readJsonBody(req);
      const animalId = String(body?.animalId || '').trim();
      const animal = ESSAY_TOWN_LIVESTOCK[animalId];
      if (!animal) {
        sendJsonResponse(res, 404, { ok: false, error: 'Animal farm not found.' });
        return true;
      }
      const count = Math.max(0, Math.floor(Number(profile.livestock?.[animalId] || 0)));
      if (count < 1) {
        sendJsonResponse(res, 400, { ok: false, error: `Buy a ${animal.label} in Shop first.` });
        return true;
      }
      const now = Date.now();
      profile.pastureJobs = profile.pastureJobs || {};
      const existing = profile.pastureJobs[animalId];
      if (existing) {
        if (Number(existing.readyAtMs || 0) <= now) {
          sendJsonResponse(res, 400, { ok: false, code: 'COLLECT_FIRST', error: `Collect ready ${ESSAY_TOWN_PRODUCTS[existing.productId]?.label || 'goods'} first!` });
        } else {
          sendJsonResponse(res, 400, { ok: false, code: 'ALREADY_PRODUCING', error: `${animal.label} is already producing.` });
        }
        return true;
      }
      const primaryCrop = animal.feedCrop || 'wheat';
      let useCrop = null;
      if (Number(profile.inventory?.[primaryCrop] || 0) >= 1) {
        useCrop = primaryCrop;
      } else if (Number(profile.inventory?.wheat || 0) >= 1) {
        useCrop = 'wheat';
      }
      if (!useCrop) {
        const feedLabel = ESSAY_TOWN_PRODUCTS[primaryCrop]?.label || primaryCrop;
        sendJsonResponse(res, 400, {
          ok: false,
          code: 'FEED_REQUIRED',
          error: `Need 1 ${feedLabel} (or Wheat) in Barn to feed ${animal.label}.`
        });
        return true;
      }
      profile.inventory[useCrop] = Math.max(0, Number(profile.inventory[useCrop] || 0) - 1);
      if (profile.inventory[useCrop] <= 0) delete profile.inventory[useCrop];
      const produceMs = Math.max(5, Number(animal.produceSeconds || 45)) * 1000;
      profile.pastureJobs[animalId] = {
        productId: animal.productId,
        qty: count,
        startedAtMs: now,
        readyAtMs: now + produceMs
      };
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        animalId,
        fedWith: useCrop,
        job: profile.pastureJobs[animalId],
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    // 27. POST /essaytown/pastures/collect (yields Barn goods + XP, 0 passive coins)
    if (req.method === 'POST' && reqUrl === '/essaytown/pastures/collect') {
      const body = await readJsonBody(req);
      const animalId = String(body?.animalId || '').trim();
      const animal = ESSAY_TOWN_LIVESTOCK[animalId];
      if (!animal) {
        sendJsonResponse(res, 404, { ok: false, error: 'Animal farm not found.' });
        return true;
      }
      const now = Date.now();
      profile.pastureJobs = profile.pastureJobs || {};
      const job = profile.pastureJobs[animalId];
      if (!job) {
        sendJsonResponse(res, 400, { ok: false, error: `Feed ${animal.label} first.` });
        return true;
      }
      if (Number(job.readyAtMs || 0) > now) {
        const waitSec = Math.ceil((Number(job.readyAtMs) - now) / 1000);
        sendJsonResponse(res, 400, { ok: false, code: 'NOT_READY', error: `Still producing (${waitSec}s left).` });
        return true;
      }
      const qty = Math.max(1, Math.floor(Number(job.qty || 1)));
      profile.inventory[job.productId] = Number(profile.inventory[job.productId] || 0) + qty;
      profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + 15);
      delete profile.pastureJobs[animalId];
      save();
      sendJsonResponse(res, 200, {
        ok: true,
        serverNowMs: now,
        animalId,
        productId: job.productId,
        qty,
        xpGain: 15,
        profile,
        stats: computeProfileStats(profile)
      });
      return true;
    }

    sendJsonResponse(res, 404, { ok: false, error: 'EssayTown endpoint does not exist.' });
    return true;
  } catch (err) {
    sendJsonResponse(res, 400, { ok: false, error: err?.message || 'EssayTown request failed.' });
    return true;
  }
}
