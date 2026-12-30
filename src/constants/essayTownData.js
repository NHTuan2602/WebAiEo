// ==========================================
// ESSAYTOWN STATIC DATA - 7 SEQUENTIAL REGIONS, CHAINS, PRODUCTS, HINTS, 4 HELPERS, WARDROBE & NPC DEMO TOWNS
// Zero em-dash policy in UI strings.
// ==========================================

export const ESSAY_TOWN_HINT_COSTS = {
  vocab: 15,
  frame: 30,
  model: 45
};

export const ESSAY_TOWN_PLOT_COSTS = [0, 40, 85, 140];
export const ESSAY_TOWN_SEED_SHOP_COST = 5;
export const ESSAY_TOWN_GROW_SCHEDULE_MS = [
  15000,
  45000,
  90000,
  180000,
  300000,
  480000,
  660000,
  840000,
  1020000,
  1200000
];
export const ESSAY_TOWN_STUDY_SPEEDUP_MS = 30000;
export const ESSAY_TOWN_REGION_LEVELUP_BONUS_COINS = 30;

export const ESSAY_TOWN_REGION_ORDER = [
  'tomato_education',
  'wheat_environment',
  'dairy_cheese',
  'coffee_cafe',
  'carrot_garden',
  'mushroom_forest',
  'vineyard_cellar'
];

export const ESSAY_TOWN_REGIONS_META = {
  tomato_education: {
    id: 'tomato_education',
    order: 1,
    shortLabel: 'Vùng 1: Cà chua',
    title: 'Vùng 1: Cà chua & Nhà máy Ép - Đóng lon',
    seedKey: 'tomato',
    seedLabel: 'Hạt Cà chua',
    rawProductId: 'tomato',
    finalProductId: 'tomato_can',
    factoryIds: ['juice_factory', 'can_factory'],
    spriteKey: 'scene_tomato_farm',
    chefStationLabel: 'Rửa cà chua',
    extraGrowMs: 0,
    perkTitle: 'Dây chuyền Kép',
    perkDesc: 'Gồm 2 xưởng liên hoàn (Ép nước -> Đóng lon) tối ưu hóa lợi nhuận.'
  },
  wheat_environment: {
    id: 'wheat_environment',
    order: 2,
    shortLabel: 'Vùng 2: Bánh mì',
    title: 'Vùng 2: Lúa mì & Lò Bánh mì',
    seedKey: 'wheat',
    seedLabel: 'Hạt Lúa mì',
    rawProductId: 'wheat',
    finalProductId: 'bread',
    factoryIds: ['bakery'],
    spriteKey: 'scene_bakery_valley',
    chefStationLabel: 'Nhào bột & Nướng bánh',
    extraGrowMs: 60000,
    growSpeedMult: 0.9,
    perkTitle: 'Gió Cối Xay (-10%)',
    perkDesc: 'Cối xoay gió quay liên tục giúp cây lúa mì lớn nhanh hơn 10%.'
  },
  dairy_cheese: {
    id: 'dairy_cheese',
    order: 3,
    shortLabel: 'Vùng 3: Phô mai',
    title: 'Vùng 3: Trại Sữa & Xưởng Phô mai',
    seedKey: 'milk',
    seedLabel: 'Bó cỏ nuôi bò',
    rawProductId: 'milk',
    finalProductId: 'cheese',
    factoryIds: ['cheese_factory'],
    spriteKey: 'scene_dairy_farm',
    chefStationLabel: 'Khuấy sữa & Ép phô mai',
    extraGrowMs: 90000,
    perkTitle: 'Đồng Cỏ Trù Phú (+1 Sữa)',
    perkDesc: 'Mỗi vụ thu hoạch cho 3 bình Sữa tươi thay vì 2.'
  },
  coffee_cafe: {
    id: 'coffee_cafe',
    order: 4,
    shortLabel: 'Vùng 4: Cà phê',
    title: 'Vùng 4: Bí ngô & Quán Cà phê',
    seedKey: 'pumpkin',
    seedLabel: 'Hạt Bí ngô Cà phê',
    rawProductId: 'pumpkin',
    finalProductId: 'pumpkin_latte',
    factoryIds: ['cafe_roastery'],
    spriteKey: 'scene_pumpkin_cafe',
    chefStationLabel: 'Pha chế Cà phê Bí ngô',
    extraGrowMs: 120000,
    studySpeedupMs: 45000,
    perkTitle: 'Hương Cà Phê (-45s)',
    perkDesc: 'Dịch câu đạt 8-10 Xu giảm tới 45 giây chờ (thay vì 30 giây).'
  },
  carrot_garden: {
    id: 'carrot_garden',
    order: 5,
    shortLabel: 'Vùng 5: Cà rốt',
    title: 'Vùng 5: Vườn Cà rốt & Xưởng Nước ép',
    seedKey: 'carrot',
    seedLabel: 'Hạt Cà rốt',
    rawProductId: 'carrot',
    finalProductId: 'carrot_juice',
    factoryIds: ['carrot_mill'],
    spriteKey: 'scene_carrot_farm',
    chefStationLabel: 'Rửa & Thái Cà rốt',
    extraGrowMs: 150000,
    growSpeedMult: 0.85,
    perkTitle: 'Suối Tưới Tự Nhiên (-15%)',
    perkDesc: 'Mạch nước trong lành giúp cà rốt lớn nhanh hơn 15%.'
  },
  mushroom_forest: {
    id: 'mushroom_forest',
    order: 6,
    shortLabel: 'Vùng 6: Nấm rừng',
    title: 'Vùng 6: Rừng Nấm & Xưởng Sấy Đóng hũ',
    seedKey: 'mushroom',
    seedLabel: 'Bào tử Nấm rừng',
    rawProductId: 'mushroom',
    finalProductId: 'dried_mushroom',
    factoryIds: ['mushroom_dryer'],
    spriteKey: 'scene_mushroom_forest',
    chefStationLabel: 'Sấy & Đóng hũ Nấm',
    extraGrowMs: 180000,
    factoryCoinMult: 1.25,
    perkTitle: 'Rừng Đom Đóm (+25% Xu Xưởng)',
    perkDesc: 'Thu thành phẩm xưởng sấy nấm được cộng thêm 25% Xu thưởng.'
  },
  vineyard_cellar: {
    id: 'vineyard_cellar',
    order: 7,
    shortLabel: 'Vùng 7: Vườn nho',
    title: 'Vùng 7: Vườn Nho & Hầm Ép Thùng gỗ',
    seedKey: 'grape',
    seedLabel: 'Cành giống Nho',
    rawProductId: 'grape',
    finalProductId: 'grape_juice',
    factoryIds: ['grape_press'],
    spriteKey: 'scene_vineyard_cellar',
    chefStationLabel: 'Ép Nho & Đóng chai',
    extraGrowMs: 210000,
    harvestCoinMult: 1.2,
    perkTitle: 'Nắng Địa Trung Hải (+20% Thu Hoạch)',
    perkDesc: 'Vùng đỉnh cao: thưởng thêm 20% Xu mỗi vụ thu hoạch nho.'
  }
};

export const ESSAY_TOWN_HARVEST_REWARDS = {
  tomato_education: { productId: 'tomato', qty: 2, bonusCoins: 12 },
  wheat_environment: { productId: 'wheat', qty: 2, bonusCoins: 18 },
  dairy_cheese: { productId: 'milk', qty: 3, bonusCoins: 22 },
  coffee_cafe: { productId: 'pumpkin', qty: 2, bonusCoins: 26 },
  carrot_garden: { productId: 'carrot', qty: 2, bonusCoins: 30 },
  mushroom_forest: { productId: 'mushroom', qty: 2, bonusCoins: 35 },
  vineyard_cellar: { productId: 'grape', qty: 2, bonusCoins: 42 }
};

export const ESSAY_TOWN_FACTORY_CONFIG = {
  juice_factory: {
    id: 'juice_factory',
    regionId: 'tomato_education',
    name: 'Xưởng Nước ép Cà chua',
    inputId: 'tomato',
    outputId: 'tomato_juice',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 40000, outputQty: 1, bonusCoins: 6 },
      { level: 2, upgradeCost: 60, durationMs: 26000, outputQty: 2, bonusCoins: 12 },
      { level: 3, upgradeCost: 120, durationMs: 15000, outputQty: 3, bonusCoins: 18 }
    ]
  },
  can_factory: {
    id: 'can_factory',
    regionId: 'tomato_education',
    name: 'Xưởng Đóng lon Cà chua',
    inputId: 'tomato_juice',
    outputId: 'tomato_can',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 50000, outputQty: 1, bonusCoins: 8 },
      { level: 2, upgradeCost: 80, durationMs: 32000, outputQty: 2, bonusCoins: 16 },
      { level: 3, upgradeCost: 150, durationMs: 18000, outputQty: 3, bonusCoins: 24 }
    ]
  },
  bakery: {
    id: 'bakery',
    regionId: 'wheat_environment',
    name: 'Lò Bánh mì Lúa mì',
    inputId: 'wheat',
    outputId: 'bread',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 45000, outputQty: 1, bonusCoins: 10 },
      { level: 2, upgradeCost: 90, durationMs: 28000, outputQty: 2, bonusCoins: 20 },
      { level: 3, upgradeCost: 160, durationMs: 16000, outputQty: 3, bonusCoins: 30 }
    ]
  },
  cheese_factory: {
    id: 'cheese_factory',
    regionId: 'dairy_cheese',
    name: 'Xưởng Ép Phô mai',
    inputId: 'milk',
    outputId: 'cheese',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 50000, outputQty: 1, bonusCoins: 14 },
      { level: 2, upgradeCost: 110, durationMs: 32000, outputQty: 2, bonusCoins: 24 },
      { level: 3, upgradeCost: 190, durationMs: 18000, outputQty: 3, bonusCoins: 36 }
    ]
  },
  cafe_roastery: {
    id: 'cafe_roastery',
    regionId: 'coffee_cafe',
    name: 'Quán Rang Xay Cà phê',
    inputId: 'pumpkin',
    outputId: 'pumpkin_latte',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 52000, outputQty: 1, bonusCoins: 16 },
      { level: 2, upgradeCost: 120, durationMs: 34000, outputQty: 2, bonusCoins: 28 },
      { level: 3, upgradeCost: 210, durationMs: 20000, outputQty: 3, bonusCoins: 42 }
    ]
  },
  carrot_mill: {
    id: 'carrot_mill',
    regionId: 'carrot_garden',
    name: 'Xưởng Rửa & Ép Cà rốt',
    inputId: 'carrot',
    outputId: 'carrot_juice',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 54000, outputQty: 1, bonusCoins: 18 },
      { level: 2, upgradeCost: 130, durationMs: 35000, outputQty: 2, bonusCoins: 32 },
      { level: 3, upgradeCost: 230, durationMs: 20000, outputQty: 3, bonusCoins: 48 }
    ]
  },
  mushroom_dryer: {
    id: 'mushroom_dryer',
    regionId: 'mushroom_forest',
    name: 'Xưởng Sấy & Đóng hũ Nấm',
    inputId: 'mushroom',
    outputId: 'dried_mushroom',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 56000, outputQty: 1, bonusCoins: 22 },
      { level: 2, upgradeCost: 145, durationMs: 36000, outputQty: 2, bonusCoins: 38 },
      { level: 3, upgradeCost: 250, durationMs: 22000, outputQty: 3, bonusCoins: 56 }
    ]
  },
  grape_press: {
    id: 'grape_press',
    regionId: 'vineyard_cellar',
    name: 'Hầm Ép Nho Thùng gỗ',
    inputId: 'grape',
    outputId: 'grape_juice',
    levels: [
      { level: 1, upgradeCost: 0, durationMs: 60000, outputQty: 1, bonusCoins: 26 },
      { level: 2, upgradeCost: 165, durationMs: 38000, outputQty: 2, bonusCoins: 44 },
      { level: 3, upgradeCost: 280, durationMs: 24000, outputQty: 3, bonusCoins: 64 }
    ]
  }
};

export function getPlotGrowDurationMs(totalPlanted = 0, regionId = 'tomato_education') {
  const idx = Math.max(0, Math.min(ESSAY_TOWN_GROW_SCHEDULE_MS.length - 1, Math.floor(Number(totalPlanted) || 0)));
  const base = ESSAY_TOWN_GROW_SCHEDULE_MS[idx];
  const meta = ESSAY_TOWN_REGIONS_META[regionId];
  const regionExtra = meta && idx >= 1 ? (meta.extraGrowMs || 0) : 0;
  const speedMult = meta?.growSpeedMult || 1;
  return Math.max(10000, Math.round((base + regionExtra) * speedMult));
}

export function createDefaultPlotsForRegion() {
  return ESSAY_TOWN_PLOT_COSTS.map((_, index) => ({
    index,
    unlocked: index === 0,
    state: 'empty',
    plantedAtMs: 0,
    readyAtMs: 0,
    durationMs: 0
  }));
}

export function createDefaultFactories() {
  const out = {};
  for (const fid of Object.keys(ESSAY_TOWN_FACTORY_CONFIG)) {
    out[fid] = {
      level: 1,
      state: 'idle',
      startedAtMs: 0,
      readyAtMs: 0,
      durationMs: 0,
      pendingOutputQty: 0,
      creditedCoins: 0,
      totalBatchCoins: 0
    };
  }
  return out;
}

// 4 Hireable NPC Helpers (ALL start at level 0 -> ZERO NPCs on map until hired!)
export const ESSAY_TOWN_HELPERS = {
  auto_planter: {
    id: 'auto_planter',
    name: 'Bác Nông Dân Tự Gieo & Tưới',
    spriteKey: 'worker_farmer',
    roleLabel: 'Tự gieo hạt & tưới nước khi AFK',
    levels: [
      { level: 1, cost: 45, batchLimit: 1, speedReductionPct: 0, walkSpeed: 58, perkSummary: 'Gieo & tưới 1 ô/lượt · Tốc độ chuẩn', desc: 'Tự động gieo hạt có sẵn trong kho & tưới nước 1 ô trống mỗi lượt khi bạn AFK hoặc đang dịch bài.' },
      { level: 2, cost: 95, batchLimit: 2, speedReductionPct: 15, walkSpeed: 78, perkSummary: 'Gieo & tưới 2 ô/lượt · Cây chín nhanh -15% · Đi nhanh hơn', desc: 'Chăm đồng thời 2 ô mỗi lượt, cây lớn nhanh hơn 15% và di chuyển nhanh hơn.' },
      { level: 3, cost: 160, batchLimit: 4, speedReductionPct: 30, seedSaveEvery: 4, walkSpeed: 102, perkSummary: 'Gieo & tưới cả 4 ô · Chín nhanh -30% · Hoàn 1 hạt mỗi 4 lần gieo', desc: 'Bậc thầy làm vườn: xử lý cả 4 ô cùng lúc, cây chín nhanh 30% và hoàn lại 1 hạt mỗi 4 lần gieo.' }
    ]
  },
  auto_harvester: {
    id: 'auto_harvester',
    name: 'Cô Gái Thu Hoạch',
    spriteKey: 'worker_basket',
    roleLabel: 'Tự thu hoạch cây chín về kho',
    levels: [
      { level: 1, cost: 65, batchLimit: 1, bonusYield: 0, coinBonusPct: 0, walkSpeed: 66, perkSummary: 'Thu hoạch 1 ô/lượt · Sản lượng chuẩn', desc: 'Đi ra ruộng bằng giỏ rỗng, thu hoạch 1 ô cây chín mỗi lượt và mang đầy nông sản về kho.' },
      { level: 2, cost: 125, batchLimit: 2, bonusYield: 0, coinBonusPct: 25, walkSpeed: 88, perkSummary: 'Thu hoạch 2 ô/lượt · +25% Xu thu hoạch · Đi nhanh hơn', desc: 'Thu hoạch 2 ô mỗi lượt, cộng thêm +25% Xu thưởng thu hoạch và chạy nhanh hơn.' },
      { level: 3, cost: 190, batchLimit: 4, bonusYield: 1, coinBonusPct: 50, walkSpeed: 112, perkSummary: 'Thu hoạch cả 4 ô · +1 nông sản mỗi vụ · +50% Xu thu hoạch', desc: 'Siêu tốc thu cả 4 ô, tặng thêm +1 nông sản mỗi vụ và +50% Xu thu hoạch.' }
    ]
  },
  auto_chef: {
    id: 'auto_chef',
    name: 'Đầu Bếp Xưởng Chế Biến',
    spriteKey: 'worker_chef',
    roleLabel: 'Tự gom thành phẩm & vận hành xưởng',
    levels: [
      { level: 1, cost: 80, speedReductionPct: 0, bonusOutput: 0, coinBonusPct: 0, perkSummary: 'Tự gom & nạp xưởng · Tốc độ chuẩn', desc: 'Xuất hiện trong xưởng với animation riêng từng vùng, tự gom thành phẩm & nạp nguyên liệu.' },
      { level: 2, cost: 145, speedReductionPct: 15, bonusOutput: 0, coinBonusPct: 20, perkSummary: 'Xưởng tự động nhanh -15% · +20% Xu thưởng mẻ', desc: 'Tay nghề cao: mọi nhà máy chạy tự động nhanh hơn 15% và +20% Xu thưởng mẻ.' },
      { level: 3, cost: 220, speedReductionPct: 30, bonusOutput: 1, coinBonusPct: 40, perkSummary: 'Xưởng nhanh -30% · +1 thành phẩm mỗi mẻ · +40% Xu thưởng', desc: 'Siêu đầu bếp: chạy nhanh hơn 30%, tặng thêm +1 thành phẩm mỗi mẻ và +40% Xu thưởng.' }
    ]
  },
  auto_seller: {
    id: 'auto_seller',
    name: 'Tài Xế Giao Hàng Tự Động',
    spriteKey: 'worker_engineer',
    roleLabel: 'Tự bán thành phẩm dư kiếm Xu thụ động',
    levels: [
      { level: 1, cost: 110, keepBuffer: 2, priceBonusPct: 0, perkSummary: 'Tự bán thành phẩm dư (giữ 2 món) · Giá chuẩn', desc: 'Khi thành phẩm đạt từ 3 món trở lên, tự bán phần dư (giữ lại 2 món) để sinh Xu kể cả khi offline.' },
      { level: 2, cost: 190, keepBuffer: 1, priceBonusPct: 20, perkSummary: 'Giữ lại 1 món · +20% giá bán Xu tự động', desc: 'Khách quen trả giá cao: chỉ giữ 1 món dự phòng và thưởng +20% giá bán Xu.' },
      { level: 3, cost: 280, keepBuffer: 1, priceBonusPct: 40, perkSummary: 'Khách VIP xuất khẩu · +40% giá bán Xu tự động', desc: 'Đối tác VIP: bán tự động nhận thêm +40% Xu cho mọi thành phẩm.' }
    ]
  }
};

export function createDefaultHelpers() {
  return {
    auto_planter: { level: 0, enabled: true },
    auto_harvester: { level: 0, enabled: true },
    auto_chef: { level: 0, enabled: true },
    auto_seller: { level: 0, enabled: true }
  };
}

export const ESSAY_TOWN_SHOP_BOOSTERS = [
  ...ESSAY_TOWN_REGION_ORDER.flatMap(rid => {
    const meta = ESSAY_TOWN_REGIONS_META[rid];
    const req = rid === 'tomato_education' ? undefined : rid;
    const isDairy = rid === 'dairy_cheese';
    return [
      {
        id: `seed_${meta.seedKey}_1`,
        kind: 'seed',
        seedType: meta.seedKey,
        qty: 1,
        cost: 5,
        requiresChain: req,
        title: `1 ${meta.seedLabel}`,
        desc: isDairy
          ? `Cho bò ăn cỏ tại chuồng ${meta.shortLabel}.`
          : `Gieo ngay tại ruộng ${meta.shortLabel}.`
      },
      {
        id: `seed_${meta.seedKey}_5`,
        kind: 'seed',
        seedType: meta.seedKey,
        qty: 5,
        cost: 22,
        requiresChain: req,
        title: `Gói 5 ${meta.seedLabel}`,
        desc: isDairy
          ? `Tiết kiệm 3 Xu, đủ cho NPC tự cho bò ăn ở ${meta.shortLabel}.`
          : `Tiết kiệm 3 Xu, đủ cho NPC tự gieo ở ${meta.shortLabel}.`
      }
    ];
  }),
  { id: 'rain_cloud', kind: 'booster', cost: 18, speedupMs: 120000, title: 'Mây Mưa Thần Kỳ', desc: 'Tưới toàn bộ hạt mới gieo và giảm ngay 2 phút cho tất cả cây & xưởng đang chạy.' },
  { id: 'golden_fertilizer', kind: 'booster', cost: 35, title: 'Phân Bón Siêu Tốc', desc: 'Làm chín ngay 100% toàn bộ cây đang trồng và hoàn thành ngay mẻ nhà máy đang ép.' }
];

export const ESSAY_TOWN_VISIT_REWARD_COINS = 5;
export const ESSAY_TOWN_MAX_VISIT_REWARDS_PER_DAY = 5;
export const ESSAY_TOWN_TOURNAMENT_MIN_AVG = 7.0;
export const ESSAY_TOWN_RESCUE_FAIL_THRESHOLD = 3;

export const ESSAY_TOWN_TUTORIAL_STEPS = [
  {
    id: 'step_translate',
    badge: 'Bước 1',
    title: 'Dịch 1 câu IELTS nhận hạt giống',
    desc: 'Kéo xuống khung Dịch câu bên dưới (hoặc bấm vào câu mẫu khi thiếu hạt). Dịch đạt điểm sẽ nhận ngay Xu và +2 hạt giống (đạt 8-10 Xu giảm ngay -30s giờ cây lớn!).',
    targetZone: 'translation'
  },
  {
    id: 'step_plant',
    badge: 'Bước 2',
    title: 'Bấm ô ruộng để Gieo & Tưới nước',
    desc: 'Bấm trực tiếp vào ô đất trống trên bản đồ để nhân vật đi tới gieo hạt, sau đó bấm thêm 1 lần để tưới nước. Cây sẽ lớn dần qua 5 giai đoạn.',
    targetZone: 'plot0'
  },
  {
    id: 'step_harvest',
    badge: 'Bước 3',
    title: 'Chờ cây chín & Thu hoạch',
    desc: 'Khi bong bóng quả chín nổi lên trên ruộng, bấm vào ruộng để nhân vật đi tới thu hoạch nông sản tươi vào kho và nhận thưởng Xu.',
    targetZone: 'plot0'
  },
  {
    id: 'step_factory',
    badge: 'Bước 4',
    title: 'Bấm Nhà máy -> Xe tải tự cộng Xu!',
    desc: 'Bấm thẳng vào nhà máy trung tâm để chạy dây chuyền băng chuyền. Khi thành phẩm chạy ra tới Xe Tải Giao Hàng, hệ thống sẽ tự động bán và cộng Xu thẳng vào ví của bạn!',
    targetZone: 'factory'
  },
  {
    id: 'step_expand',
    badge: 'Bước 5',
    title: 'Mở hết 4 ruộng, nâng Xưởng Lv.3 & Thuê NPC',
    desc: 'Mở Cửa Hàng trên góc phải để thuê đội 4 NPC Trợ Lý chăm nông trại khi AFK. Khi nâng max 4/4 ruộng và xưởng Lv.3, Vùng đất mới sẽ tự động mở khóa!',
    targetZone: 'shop'
  }
];

export const ESSAY_TOWN_PRODUCTS = {
  tomato: { id: 'tomato', regionId: 'tomato_education', label: 'Cà chua tươi', short: 'Cà chua', sellPrice: 8, emoji: 'tomato' },
  tomato_juice: { id: 'tomato_juice', regionId: 'tomato_education', label: 'Nước ép Cà chua', short: 'Nước ép', sellPrice: 18, emoji: 'juice' },
  tomato_can: { id: 'tomato_can', regionId: 'tomato_education', label: 'Lon Cà chua', short: 'Lon cà chua', sellPrice: 28, emoji: 'can' },
  wheat: { id: 'wheat', regionId: 'wheat_environment', label: 'Lúa mì vàng', short: 'Lúa mì', sellPrice: 12, emoji: 'wheat' },
  bread: { id: 'bread', regionId: 'wheat_environment', label: 'Bánh mì nóng', short: 'Bánh mì', sellPrice: 26, emoji: 'bread' },
  milk: { id: 'milk', regionId: 'dairy_cheese', label: 'Sữa tươi nông trại', short: 'Sữa tươi', sellPrice: 15, emoji: 'milk' },
  cheese: { id: 'cheese', regionId: 'dairy_cheese', label: 'Phô mai vàng', short: 'Phô mai', sellPrice: 34, emoji: 'cheese' },
  pumpkin: { id: 'pumpkin', regionId: 'coffee_cafe', label: 'Bí ngô chín', short: 'Bí ngô', sellPrice: 18, emoji: 'pumpkin' },
  pumpkin_latte: { id: 'pumpkin_latte', regionId: 'coffee_cafe', label: 'Cà phê Bí ngô', short: 'Cà phê', sellPrice: 40, emoji: 'coffee' },
  carrot: { id: 'carrot', regionId: 'carrot_garden', label: 'Cà rốt giòn', short: 'Cà rốt', sellPrice: 20, emoji: 'carrot' },
  carrot_juice: { id: 'carrot_juice', regionId: 'carrot_garden', label: 'Nước ép Cà rốt', short: 'Ép cà rốt', sellPrice: 45, emoji: 'carrot_juice' },
  mushroom: { id: 'mushroom', regionId: 'mushroom_forest', label: 'Nấm rừng tươi', short: 'Nấm rừng', sellPrice: 24, emoji: 'mushroom' },
  dried_mushroom: { id: 'dried_mushroom', regionId: 'mushroom_forest', label: 'Hũ Nấm sấy', short: 'Nấm sấy', sellPrice: 52, emoji: 'dried_mushroom' },
  grape: { id: 'grape', regionId: 'vineyard_cellar', label: 'Nho tím chín', short: 'Nho tím', sellPrice: 28, emoji: 'grape' },
  grape_juice: { id: 'grape_juice', regionId: 'vineyard_cellar', label: 'Nước nho ủ gỗ', short: 'Nước nho', sellPrice: 62, emoji: 'grape_juice' }
};

export const ESSAY_TOWN_AUTO_SELL_PRODUCTS = [
  'tomato_can',
  'tomato_juice',
  'bread',
  'cheese',
  'pumpkin_latte',
  'carrot_juice',
  'dried_mushroom',
  'grape_juice'
];

export const ESSAY_TOWN_WARDROBE = {
  skins: [
    { id: 'light', label: 'Sáng ấm', hex: '#FCD9B6', cost: 0 },
    { id: 'fair', label: 'Hồng nhạt', hex: '#FFE4CE', cost: 0 },
    { id: 'tan', label: 'Nâu mật', hex: '#E0AC69', cost: 0 },
    { id: 'deep', label: 'Nâu đậm', hex: '#B87A4B', cost: 0 }
  ],
  hairStyles: [
    { id: 'short', label: 'Tóc ngắn năng động', cost: 0 },
    { id: 'bob', label: 'Tóc bob dễ thương', cost: 0 },
    { id: 'ponytail', label: 'Tóc đuôi ngựa', cost: 0 },
    { id: 'bun', label: 'Tóc búi gọn', cost: 20 }
  ],
  hairColors: [
    { id: 'brown', label: 'Nâu hạt dẻ', hex: '#5D4037', cost: 0 },
    { id: 'black', label: 'Đen tuyền', hex: '#262626', cost: 0 },
    { id: 'blonde', label: 'Vàng lúa mì', hex: '#D4A359', cost: 0 },
    { id: 'teal', label: 'Xanh ngọc', hex: '#0F766E', cost: 15 },
    { id: 'rose', label: 'Hồng pastel', hex: '#BE185D', cost: 20 }
  ],
  outfits: [
    { id: 'farmer', label: 'Nông dân cơ bản', color: '#2563EB', accent: '#1E3A8A', cost: 0 },
    { id: 'chef', label: 'Đầu bếp nước ép', color: '#F8FAFC', accent: '#DC2626', cost: 35 },
    { id: 'engineer', label: 'Chủ xưởng băng chuyền', color: '#D97706', accent: '#78350F', cost: 55 },
    { id: 'professor', label: 'Học giả Band 9', color: '#0F766E', accent: '#F59E0B', cost: 90 }
  ],
  accessories: [
    { id: 'none', label: 'Không phụ kiện', cost: 0 },
    { id: 'straw_hat', label: 'Mũ rơm đồng quê', cost: 25 },
    { id: 'glasses', label: 'Kính tròn tri thức', cost: 30 },
    { id: 'chef_hat', label: 'Mũ đầu bếp', cost: 40 },
    { id: 'crown', label: 'Vương miện Hội trưởng', cost: 120 }
  ]
};

export const ESSAY_TOWN_CHAINS = [
  {
    id: 'tomato_education',
    order: 1,
    title: 'Chuỗi #1: Cà chua - Education (University Tuition)',
    shortTitle: 'Cà chua · Education',
    topic: 'Education',
    promptEn: 'Some people believe that university education should be free for all students, while others argue that students should pay tuition fees. Discuss both views and give your own opinion.',
    unlockCost: 0,
    zoneId: 'tomato_farm',
    sentences: [
      {
        id: 't1',
        order: 1,
        section: 'Mở bài',
        actionLabel: 'Dọn cỏ mở đất',
        buildingZone: 'tomato_field',
        productReward: null,
        vi: 'Trong xã hội hiện đại, việc có nên miễn học phí đại học cho tất cả sinh viên hay không vẫn là một chủ đề gây nhiều tranh cãi.',
        modelEn: 'In modern society, whether university education should be free for all students remains a widely debated issue.',
        keywords: ['university', 'education', 'free', 'students', 'debated', 'controversial', 'tuition', 'issue', 'topic', 'society'],
        vocabHint: 'widely debated issue / controversial topic · university education · free for all students',
        frameHint: 'In modern society, whether ___ should be ___ remains a ___ issue.'
      },
      {
        id: 't2',
        order: 2,
        section: 'Mở bài',
        actionLabel: 'Chặt cây dọn sân',
        buildingZone: 'tomato_field',
        productReward: null,
        vi: 'Mặc dù một số người cho rằng sinh viên nên tự trả học phí, tôi tin rằng chính phủ nên tài trợ học phí đại học để đảm bảo cơ hội bình đẳng.',
        modelEn: 'Although some people argue that students should pay tuition fees, I believe that governments should fund higher education to ensure equal opportunities.',
        keywords: ['although', 'argue', 'pay', 'tuition', 'fees', 'believe', 'government', 'fund', 'equal', 'opportunities', 'education'],
        vocabHint: 'argue that · pay tuition fees · fund higher education · ensure equal opportunities',
        frameHint: 'Although some argue that ___, I believe that ___ to ensure ___.'
      },
      {
        id: 't3',
        order: 3,
        section: 'Thân bài 1',
        actionLabel: 'Mua hạt giống cà chua',
        buildingZone: 'tomato_field',
        productReward: null,
        vi: 'Một mặt, những người ủng hộ việc thu học phí cho rằng sinh viên sẽ học tập nghiêm túc hơn khi tự chi trả chi phí của mình.',
        modelEn: 'On the one hand, supporters of tuition fees argue that students tend to study more seriously when they cover their own expenses.',
        keywords: ['hand', 'supporters', 'tuition', 'fees', 'students', 'study', 'seriously', 'cover', 'pay', 'own', 'expenses', 'costs'],
        vocabHint: 'On the one hand · supporters of tuition fees · study more seriously · cover their own expenses',
        frameHint: 'On the one hand, supporters of ___ argue that ___ tend to ___ when they ___.'
      },
      {
        id: 't4',
        order: 4,
        section: 'Thân bài 1',
        actionLabel: 'Gieo hạt cà chua',
        buildingZone: 'tomato_field',
        productReward: null,
        vi: 'Hơn nữa, nguồn thu từ học phí giúp các trường đại học nâng cấp cơ sở vật chất và thu hút giảng viên giỏi.',
        modelEn: 'Furthermore, revenue from tuition fees enables universities to upgrade their facilities and attract talented lecturers.',
        keywords: ['furthermore', 'moreover', 'revenue', 'income', 'tuition', 'universities', 'upgrade', 'improve', 'facilities', 'attract', 'lecturers', 'teachers'],
        vocabHint: 'revenue from tuition fees · upgrade facilities · attract talented lecturers',
        frameHint: 'Furthermore, ___ from ___ enables universities to ___ and ___.'
      },
      {
        id: 't5',
        order: 5,
        section: 'Thân bài 1',
        actionLabel: 'Tưới nước nảy mầm',
        buildingZone: 'tomato_field',
        productReward: { id: 'tomato', qty: 1 },
        vi: 'Nhờ vậy, chất lượng đào tạo và nghiên cứu khoa học có thể được duy trì ở mức cao.',
        modelEn: 'As a result, the quality of teaching and scientific research can be maintained at a high standard.',
        keywords: ['result', 'consequently', 'quality', 'teaching', 'education', 'scientific', 'research', 'maintained', 'kept', 'high', 'standard', 'level'],
        vocabHint: 'As a result · quality of teaching · scientific research · maintained at a high standard',
        frameHint: 'As a result, the quality of ___ and ___ can be maintained at ___.'
      },
      {
        id: 't6',
        order: 6,
        section: 'Thân bài 1',
        actionLabel: 'Thu hoạch cà chua tươi',
        buildingZone: 'tomato_field',
        productReward: { id: 'tomato', qty: 2 },
        vi: 'Nếu không có khoản tiền này, ngân sách nhà nước có thể phải chịu áp lực tài chính rất lớn.',
        modelEn: 'Without this funding, the national budget could face severe financial pressure.',
        keywords: ['without', 'funding', 'money', 'national', 'government', 'budget', 'face', 'financial', 'pressure', 'burden'],
        vocabHint: 'Without this funding · national budget · face severe financial pressure',
        frameHint: 'Without ___, the ___ could face severe ___.'
      },
      {
        id: 't7',
        order: 7,
        section: 'Thân bài 2',
        actionLabel: 'Xây móng nhà máy Nước ép',
        buildingZone: 'juice_factory',
        productReward: null,
        vi: 'Mặt khác, giáo dục đại học miễn phí mang lại cơ hội tiếp cận công bằng cho các bạn trẻ có hoàn cảnh khó khăn.',
        modelEn: 'On the other hand, free university education provides fair access for young people from disadvantaged backgrounds.',
        keywords: ['other', 'hand', 'free', 'university', 'education', 'access', 'young', 'people', 'students', 'disadvantaged', 'poor', 'backgrounds', 'fair', 'equal'],
        vocabHint: 'On the other hand · fair access · disadvantaged backgrounds',
        frameHint: 'On the other hand, ___ provides ___ for young people from ___.'
      },
      {
        id: 't8',
        order: 8,
        section: 'Thân bài 2',
        actionLabel: 'Dựng khung & lắp băng chuyền',
        buildingZone: 'juice_factory',
        productReward: { id: 'tomato_juice', qty: 1 },
        vi: 'Nhiều sinh viên tài năng thường phải bỏ học hoặc mang nợ lớn chỉ vì không đủ khả năng chi trả học phí.',
        modelEn: 'Many talented students often have to drop out or carry heavy debts simply because they cannot afford tuition.',
        keywords: ['many', 'talented', 'students', 'drop', 'out', 'debt', 'debts', 'because', 'cannot', 'afford', 'tuition', 'fees'],
        vocabHint: 'drop out · carry heavy debts · cannot afford tuition',
        frameHint: 'Many talented students have to ___ or ___ because they cannot ___.'
      },
      {
        id: 't9',
        order: 9,
        section: 'Thân bài 2',
        actionLabel: 'Vận hành ép nước cà chua',
        buildingZone: 'juice_factory',
        productReward: { id: 'tomato_juice', qty: 2 },
        vi: 'Về lâu dài, một lực lượng lao động có trình độ cao sẽ thúc đẩy tăng trưởng kinh tế và giảm bất bình đẳng xã hội.',
        modelEn: 'In the long run, a highly educated workforce drives economic growth and reduces social inequality.',
        keywords: ['long', 'run', 'term', 'educated', 'workforce', 'drives', 'boosts', 'economic', 'growth', 'reduces', 'social', 'inequality'],
        vocabHint: 'In the long run · highly educated workforce · drive economic growth · reduce social inequality',
        frameHint: 'In the long run, a ___ drives ___ and reduces ___.'
      },
      {
        id: 't10',
        order: 10,
        section: 'Kết bài',
        actionLabel: 'Xây nhà máy Lon Cà chua',
        buildingZone: 'can_factory',
        productReward: { id: 'tomato_can', qty: 1 },
        vi: 'Tóm lại, dù việc thu học phí giúp tăng nguồn lực cho các trường đại học, lợi ích xã hội của giáo dục miễn phí vẫn lớn hơn nhiều.',
        modelEn: 'In conclusion, although charging tuition boosts funding for universities, the social benefits of free education are far greater.',
        keywords: ['conclusion', 'although', 'while', 'charging', 'tuition', 'funding', 'universities', 'social', 'benefits', 'free', 'education', 'greater', 'outweigh'],
        vocabHint: 'In conclusion · although charging tuition · social benefits · far greater / outweigh',
        frameHint: 'In conclusion, although ___, the ___ of ___ are far greater.'
      },
      {
        id: 't11',
        order: 11,
        section: 'Kết bài',
        actionLabel: 'Chạy dây chuyền đóng lon',
        buildingZone: 'can_factory',
        productReward: { id: 'tomato_can', qty: 2 },
        vi: 'Chính phủ có thể kết hợp đầu tư công với học bổng thông minh để vừa giữ chất lượng vừa hỗ trợ sinh viên.',
        modelEn: 'Governments can combine public investment with targeted scholarships to preserve quality while supporting students.',
        keywords: ['government', 'combine', 'public', 'investment', 'scholarships', 'preserve', 'maintain', 'quality', 'supporting', 'help', 'students'],
        vocabHint: 'combine public investment with · targeted scholarships · preserve quality',
        frameHint: 'Governments can combine ___ with ___ to ___ while ___.'
      },
      {
        id: 't12',
        order: 12,
        section: 'Kết bài',
        actionLabel: 'Xuất lô cà chua ra xe tải',
        buildingZone: 'delivery_truck',
        productReward: { id: 'tomato_can', qty: 2 },
        vi: 'Nhờ cách làm đó, mọi người trẻ đều có thể phát huy hết tiềm năng và đóng góp cho đất nước.',
        modelEn: 'Through this approach, every young person can fulfill their full potential and contribute to the nation.',
        keywords: ['approach', 'way', 'every', 'young', 'person', 'people', 'fulfill', 'reach', 'potential', 'contribute', 'nation', 'country', 'society'],
        vocabHint: 'Through this approach · fulfill their full potential · contribute to the nation',
        frameHint: 'Through this approach, every ___ can ___ and contribute to ___.'
      }
    ]
  },
  {
    id: 'wheat_environment',
    order: 2,
    title: 'Chuỗi #2: Lúa mì - Tiệm Bánh mì (Environment)',
    shortTitle: 'Lúa mì · Environment',
    topic: 'Environment',
    promptEn: 'Many environmental problems are caused by human activities. What measures can governments and individuals take to address them?',
    unlockCost: 85,
    zoneId: 'wheat_bakery',
    sentences: [
      {
        id: 'w1',
        order: 1,
        section: 'Mở bài',
        actionLabel: 'Khai hoang ruộng Lúa mì',
        buildingZone: 'wheat_field',
        productReward: { id: 'wheat', qty: 1 },
        vi: 'Hiện nay, biến đổi khí hậu và ô nhiễm môi trường đang đe dọa trực tiếp đến chất lượng cuộc sống của con người.',
        modelEn: 'Nowadays, climate change and environmental pollution pose a direct threat to human quality of life.',
        keywords: ['nowadays', 'today', 'climate', 'change', 'environmental', 'pollution', 'threat', 'threaten', 'human', 'quality', 'life'],
        vocabHint: 'climate change · environmental pollution · pose a direct threat to',
        frameHint: 'Nowadays, ___ and ___ pose a direct threat to ___.'
      },
      {
        id: 'w2',
        order: 2,
        section: 'Mở bài',
        actionLabel: 'Gieo lúa mì vàng',
        buildingZone: 'wheat_field',
        productReward: null,
        vi: 'Tuy nhiên, cả chính phủ lẫn mỗi cá nhân đều có thể áp dụng những giải pháp thiết thực để giải quyết vấn đề này.',
        modelEn: 'However, both governments and individuals can adopt practical measures to tackle this issue.',
        keywords: ['however', 'both', 'governments', 'individuals', 'adopt', 'take', 'practical', 'measures', 'solutions', 'tackle', 'solve', 'issue', 'problem'],
        vocabHint: 'adopt practical measures · tackle this issue',
        frameHint: 'However, both ___ and ___ can adopt ___ to tackle ___.'
      },
      {
        id: 'w3',
        order: 3,
        section: 'Thân bài 1',
        actionLabel: 'Vận hành cối xay gió',
        buildingZone: 'wheat_field',
        productReward: { id: 'wheat', qty: 2 },
        vi: 'Trước hết, nhà nước nên đầu tư mạnh vào năng lượng tái tạo và đánh thuế cao các nhà máy xả thải quá mức.',
        modelEn: 'First, authorities should invest heavily in renewable energy and impose heavy taxes on heavily polluting factories.',
        keywords: ['first', 'authorities', 'government', 'invest', 'renewable', 'energy', 'tax', 'taxes', 'polluting', 'factories', 'emissions'],
        vocabHint: 'invest heavily in renewable energy · impose heavy taxes on · polluting factories',
        frameHint: 'First, authorities should invest in ___ and impose ___ on ___.'
      },
      {
        id: 'w4',
        order: 4,
        section: 'Thân bài 1',
        actionLabel: 'Xây Tiệm Bánh mì',
        buildingZone: 'bakery',
        productReward: { id: 'bread', qty: 1 },
        vi: 'Đồng thời, việc nâng cấp giao thông công cộng sẽ khuyến khích người dân giảm sử dụng xe cá nhân.',
        modelEn: 'At the same time, upgrading public transport will encourage citizens to cut down on private car use.',
        keywords: ['time', 'upgrading', 'improving', 'public', 'transport', 'encourage', 'citizens', 'people', 'cut', 'down', 'reduce', 'private', 'car', 'vehicles'],
        vocabHint: 'upgrading public transport · cut down on private car use',
        frameHint: 'At the same time, upgrading ___ will encourage ___ to cut down on ___.'
      },
      {
        id: 'w5',
        order: 5,
        section: 'Thân bài 2',
        actionLabel: 'Nướng mẻ bánh mì đầu tiên',
        buildingZone: 'bakery',
        productReward: { id: 'bread', qty: 2 },
        vi: 'Về phía cá nhân, mỗi người có thể hạn chế nhựa dùng một lần và phân loại rác ngay tại nhà.',
        modelEn: 'On an individual level, people can limit single-use plastics and recycle waste properly at home.',
        keywords: ['individual', 'level', 'people', 'limit', 'reduce', 'single-use', 'plastic', 'plastics', 'recycle', 'sort', 'waste', 'home'],
        vocabHint: 'On an individual level · single-use plastics · recycle waste properly',
        frameHint: 'On an individual level, people can ___ and ___ at home.'
      },
      {
        id: 'w6',
        order: 6,
        section: 'Thân bài 2',
        actionLabel: 'Đóng gói bánh mì lên băng chuyền',
        buildingZone: 'bakery',
        productReward: { id: 'bread', qty: 2 },
        vi: 'Những thói quen nhỏ hằng ngày khi nhân rộng ra cộng đồng sẽ tạo nên tác động tích cực lâu dài.',
        modelEn: 'Small daily habits, when widely adopted across the community, can create lasting positive impacts.',
        keywords: ['small', 'daily', 'habits', 'adopted', 'community', 'create', 'lasting', 'long-term', 'positive', 'impact', 'impacts', 'effect'],
        vocabHint: 'small daily habits · widely adopted · lasting positive impacts',
        frameHint: 'Small daily habits, when ___, can create ___.'
      },
      {
        id: 'w7',
        order: 7,
        section: 'Kết bài',
        actionLabel: 'Chất bánh lên xe giao hàng',
        buildingZone: 'delivery_truck',
        productReward: { id: 'bread', qty: 1 },
        vi: 'Tóm lại, bảo vệ môi trường là trách nhiệm chung đòi hỏi sự phối hợp giữa chính sách quốc gia và hành động của mỗi công dân.',
        modelEn: 'In conclusion, protecting the environment is a shared responsibility requiring coordination between national policies and individual actions.',
        keywords: ['conclusion', 'protecting', 'environment', 'shared', 'responsibility', 'coordination', 'cooperation', 'policies', 'individual', 'actions'],
        vocabHint: 'shared responsibility · require coordination between · national policies',
        frameHint: 'In conclusion, ___ is a shared responsibility requiring ___ between ___ and ___.'
      },
      {
        id: 'w8',
        order: 8,
        section: 'Kết bài',
        actionLabel: 'Hoàn thành chuyến hàng Lúa mì',
        buildingZone: 'delivery_truck',
        productReward: { id: 'bread', qty: 2 },
        vi: 'Nếu hành động ngay từ hôm nay, chúng ta sẽ để lại một hành tinh xanh sạch hơn cho thế hệ tương lai.',
        modelEn: 'If we act starting today, we will leave a cleaner and greener planet for future generations.',
        keywords: ['act', 'action', 'today', 'leave', 'cleaner', 'greener', 'planet', 'earth', 'future', 'generations'],
        vocabHint: 'act starting today · greener planet · future generations',
        frameHint: 'If we ___, we will leave a ___ for ___.'
      }
    ]
  },
  {
    id: 'dairy_cheese',
    order: 3,
    title: 'Chuỗi #3: Phô mai - Health & Nutrition',
    shortTitle: 'Phô mai · Health',
    topic: 'Health',
    promptEn: 'Maintaining a healthy diet and regular exercise are becoming harder in modern cities. Discuss the causes and suggest solutions.',
    unlockCost: 0,
    zoneId: 'dairy_cheese',
    sentences: [
      {
        id: 'd1', order: 1, section: 'Mở bài', actionLabel: 'Mở đồng cỏ sữa', buildingZone: 'dairy_field', productReward: { id: 'milk', qty: 1 },
        vi: 'Trong nhịp sống đô thị bận rộn, ngày càng nhiều người gặp khó khăn trong việc duy trì chế độ ăn uống lành mạnh.',
        modelEn: 'In busy urban lifestyles, an increasing number of people struggle to maintain a balanced and healthy diet.',
        keywords: ['urban', 'busy', 'people', 'maintain', 'healthy', 'diet', 'balanced', 'lifestyles'],
        vocabHint: 'busy urban lifestyles · struggle to maintain · balanced and healthy diet',
        frameHint: 'In ___, an increasing number of people struggle to maintain ___.'
      },
      {
        id: 'd2', order: 2, section: 'Thân bài 1', actionLabel: 'Vắt sữa sáng', buildingZone: 'dairy_field', productReward: { id: 'milk', qty: 1 },
        vi: 'Nguyên nhân chính là thức ăn nhanh rẻ và tiện lợi hơn nhiều so với việc tự nấu ăn mỗi ngày.',
        modelEn: 'The primary reason is that fast food is significantly cheaper and more convenient than cooking fresh meals daily.',
        keywords: ['primary', 'reason', 'fast', 'food', 'cheaper', 'convenient', 'cooking', 'meals'],
        vocabHint: 'primary reason · fast food · convenient · fresh meals',
        frameHint: 'The primary reason is that ___ is more ___ than ___.'
      },
      {
        id: 'd3', order: 3, section: 'Thân bài 1', actionLabel: 'Khuấy sữa nóng', buildingZone: 'cheese_factory', productReward: { id: 'cheese', qty: 1 },
        vi: 'Ngoài ra, giờ làm việc kéo dài khiến nhân viên văn phòng hầu như không có thời gian tập thể dục thường xuyên.',
        modelEn: 'In addition, long working hours leave office workers with very little time for regular physical exercise.',
        keywords: ['addition', 'working', 'hours', 'office', 'workers', 'time', 'regular', 'exercise'],
        vocabHint: 'long working hours · regular physical exercise',
        frameHint: 'In addition, ___ leave ___ with little time for ___.'
      },
      {
        id: 'd4', order: 4, section: 'Thân bài 2', actionLabel: 'Ép phô mai vàng', buildingZone: 'cheese_factory', productReward: { id: 'cheese', qty: 1 },
        vi: 'Để giải quyết vấn đề này, trường học nên giáo dục dinh dưỡng từ sớm cho học sinh về lợi ích của thực phẩm tự nhiên.',
        modelEn: 'To address this problem, schools should teach nutrition early so students appreciate the benefits of natural foods.',
        keywords: ['address', 'problem', 'schools', 'nutrition', 'students', 'benefits', 'natural', 'foods'],
        vocabHint: 'address this problem · teach nutrition · natural foods',
        frameHint: 'To address this problem, schools should ___ so students ___.'
      },
      {
        id: 'd5', order: 5, section: 'Thân bài 2', actionLabel: 'Đóng gói thùng phô mai', buildingZone: 'cheese_factory', productReward: { id: 'cheese', qty: 1 },
        vi: 'Đồng thời, chính quyền thành phố có thể xây thêm công viên và đường chạy bộ miễn phí cho cộng đồng.',
        modelEn: 'At the same time, city councils can build more parks and free jogging tracks for local communities.',
        keywords: ['city', 'parks', 'free', 'jogging', 'tracks', 'local', 'communities'],
        vocabHint: 'city councils · jogging tracks · local communities',
        frameHint: 'At the same time, ___ can build more ___ for ___.'
      },
      {
        id: 'd6', order: 6, section: 'Kết bài', actionLabel: 'Giao lô Phô mai', buildingZone: 'delivery_truck', productReward: { id: 'cheese', qty: 2 },
        vi: 'Tóm lại, sức khỏe cộng đồng sẽ được cải thiện rõ rệt khi cá nhân và chính phủ cùng hành động.',
        modelEn: 'In conclusion, public health can improve dramatically when individuals and governments take coordinated action.',
        keywords: ['conclusion', 'public', 'health', 'improve', 'individuals', 'governments', 'action'],
        vocabHint: 'public health · improve dramatically · coordinated action',
        frameHint: 'In conclusion, ___ can improve when ___ and ___ act together.'
      }
    ]
  },
  {
    id: 'coffee_cafe',
    order: 4,
    title: 'Chuỗi #4: Cà phê - Technology & Remote Work',
    shortTitle: 'Cà phê · Technology',
    topic: 'Technology',
    promptEn: 'Remote work enabled by modern technology is replacing traditional offices. Do the advantages outweigh the disadvantages?',
    unlockCost: 0,
    zoneId: 'coffee_cafe',
    sentences: [
      {
        id: 'c1', order: 1, section: 'Mở bài', actionLabel: 'Trồng hạt bí ngô cà phê', buildingZone: 'coffee_field', productReward: { id: 'pumpkin', qty: 1 },
        vi: 'Nhờ công nghệ số phát triển nhanh chóng, làm việc từ xa đã trở thành xu hướng phổ biến trên toàn cầu.',
        modelEn: 'Thanks to rapid advances in digital technology, remote working has become a widespread global trend.',
        keywords: ['digital', 'technology', 'remote', 'working', 'widespread', 'global', 'trend'],
        vocabHint: 'rapid advances · digital technology · widespread global trend',
        frameHint: 'Thanks to ___, ___ has become a widespread trend.'
      },
      {
        id: 'c2', order: 2, section: 'Thân bài 1', actionLabel: 'Thu hoạch bí ngô chín', buildingZone: 'coffee_field', productReward: { id: 'pumpkin', qty: 1 },
        vi: 'Lợi ích lớn nhất là nhân viên tiết kiệm đáng kể thời gian và chi phí đi lại mỗi ngày.',
        modelEn: 'The greatest advantage is that employees save substantial commuting time and daily travel expenses.',
        keywords: ['greatest', 'advantage', 'employees', 'save', 'commuting', 'time', 'travel', 'expenses'],
        vocabHint: 'substantial commuting time · daily travel expenses',
        frameHint: 'The greatest advantage is that ___ save ___ and ___.'
      },
      {
        id: 'c3', order: 3, section: 'Thân bài 1', actionLabel: 'Rang hạt cà phê thơm', buildingZone: 'cafe_roastery', productReward: { id: 'pumpkin_latte', qty: 1 },
        vi: 'Hơn nữa, lịch trình linh hoạt giúp người lao động cân bằng tốt hơn giữa công việc và gia đình.',
        modelEn: 'Furthermore, flexible schedules allow workers to achieve a much healthier work-life balance.',
        keywords: ['furthermore', 'flexible', 'schedules', 'workers', 'healthier', 'work-life', 'balance'],
        vocabHint: 'flexible schedules · healthier work-life balance',
        frameHint: 'Furthermore, ___ allow ___ to achieve ___.'
      },
      {
        id: 'c4', order: 4, section: 'Thân bài 2', actionLabel: 'Pha ly latte nóng', buildingZone: 'cafe_roastery', productReward: { id: 'pumpkin_latte', qty: 1 },
        vi: 'Tuy nhiên, việc thiếu giao tiếp trực tiếp có thể làm giảm tinh thần đồng đội và gây cảm giác cô lập.',
        modelEn: 'However, the lack of face-to-face communication can weaken team spirit and lead to feelings of isolation.',
        keywords: ['however', 'face-to-face', 'communication', 'team', 'spirit', 'isolation'],
        vocabHint: 'face-to-face communication · weaken team spirit · isolation',
        frameHint: 'However, the lack of ___ can weaken ___ and cause ___.'
      },
      {
        id: 'c5', order: 5, section: 'Thân bài 2', actionLabel: 'Đóng hộp cà phê', buildingZone: 'cafe_roastery', productReward: { id: 'pumpkin_latte', qty: 1 },
        vi: 'Do đó, mô hình làm việc kết hợp vài ngày tại văn phòng là lựa chọn tối ưu cho hầu hết doanh nghiệp.',
        modelEn: 'Therefore, a hybrid model combining several office days with remote work is optimal for most companies.',
        keywords: ['therefore', 'hybrid', 'model', 'office', 'remote', 'optimal', 'companies'],
        vocabHint: 'hybrid model · optimal for most companies',
        frameHint: 'Therefore, a ___ combining ___ is optimal for ___.'
      },
      {
        id: 'c6', order: 6, section: 'Kết bài', actionLabel: 'Xuất lô Cà phê', buildingZone: 'delivery_truck', productReward: { id: 'pumpkin_latte', qty: 2 },
        vi: 'Tóm lại, lợi ích của công nghệ làm việc từ xa vẫn vượt trội hơn hẳn nếu doanh nghiệp quản lý linh hoạt.',
        modelEn: 'In conclusion, the advantages of remote work technology clearly outweigh its drawbacks when managed flexibly.',
        keywords: ['conclusion', 'advantages', 'remote', 'work', 'outweigh', 'drawbacks', 'flexibly'],
        vocabHint: 'clearly outweigh its drawbacks · managed flexibly',
        frameHint: 'In conclusion, the advantages of ___ clearly outweigh ___ when ___.'
      }
    ]
  },
  {
    id: 'carrot_garden',
    order: 5,
    title: 'Chuỗi #5: Cà rốt - Urban Transport',
    shortTitle: 'Cà rốt · Transport',
    topic: 'Transport',
    promptEn: 'Traffic congestion is increasing rapidly in major cities. What are the best ways to reduce it?',
    unlockCost: 0,
    zoneId: 'carrot_garden',
    sentences: [
      {
        id: 'r1', order: 1, section: 'Mở bài', actionLabel: 'Lên luống cà rốt', buildingZone: 'carrot_field', productReward: { id: 'carrot', qty: 1 },
        vi: 'Tắc nghẽn giao thông tại các đô thị lớn đang làm lãng phí thời gian và gây ô nhiễm không khí nghiêm trọng.',
        modelEn: 'Traffic congestion in major cities wastes valuable time and causes severe air pollution every day.',
        keywords: ['traffic', 'congestion', 'cities', 'wastes', 'time', 'severe', 'air', 'pollution'],
        vocabHint: 'traffic congestion · severe air pollution',
        frameHint: '___ in major cities wastes ___ and causes ___.'
      },
      {
        id: 'r2', order: 2, section: 'Thân bài 1', actionLabel: 'Thu hoạch cà rốt', buildingZone: 'carrot_field', productReward: { id: 'carrot', qty: 1 },
        vi: 'Giải pháp hiệu quả nhất là mở rộng mạng lưới tàu điện ngầm và xe buýt nhanh hiện đại.',
        modelEn: 'The most effective solution is to expand modern metro networks and rapid bus transit systems.',
        keywords: ['effective', 'solution', 'expand', 'modern', 'metro', 'bus', 'transit'],
        vocabHint: 'expand modern metro networks · rapid bus transit',
        frameHint: 'The most effective solution is to expand ___ and ___.'
      },
      {
        id: 'r3', order: 3, section: 'Thân bài 1', actionLabel: 'Rửa sạch cà rốt', buildingZone: 'carrot_mill', productReward: { id: 'carrot_juice', qty: 1 },
        vi: 'Khi phương tiện công cộng đúng giờ và giá rẻ, người dân sẽ tự nguyện hạn chế đi xe hơi cá nhân.',
        modelEn: 'When public transport is punctual and affordable, residents willingly reduce their reliance on private cars.',
        keywords: ['public', 'transport', 'punctual', 'affordable', 'residents', 'private', 'cars'],
        vocabHint: 'punctual and affordable · reduce reliance on private cars',
        frameHint: 'When ___ is punctual and affordable, residents willingly ___.'
      },
      {
        id: 'r4', order: 4, section: 'Thân bài 2', actionLabel: 'Ép nước cà rốt', buildingZone: 'carrot_mill', productReward: { id: 'carrot_juice', qty: 1 },
        vi: 'Bên cạnh đó, thu phí ô tô vào khu vực trung tâm vào giờ cao điểm cũng giảm lượng xe đáng kể.',
        modelEn: 'In addition, charging congestion fees for cars entering city centers during peak hours cuts traffic noticeably.',
        keywords: ['congestion', 'fees', 'cars', 'city', 'centers', 'peak', 'hours', 'traffic'],
        vocabHint: 'congestion fees · peak hours · cuts traffic noticeably',
        frameHint: 'In addition, charging ___ during peak hours cuts ___.'
      },
      {
        id: 'r5', order: 5, section: 'Thân bài 2', actionLabel: 'Đóng chai nước ép', buildingZone: 'carrot_mill', productReward: { id: 'carrot_juice', qty: 1 },
        vi: 'Khuyến khích đi xe đạp và làm việc từ xa cũng giúp đường phố thông thoáng hơn.',
        modelEn: 'Encouraging cycling and flexible remote work can also make urban roads far less crowded.',
        keywords: ['cycling', 'flexible', 'remote', 'work', 'urban', 'roads', 'crowded'],
        vocabHint: 'encouraging cycling · far less crowded',
        frameHint: 'Encouraging ___ and ___ can make ___ less crowded.'
      },
      {
        id: 'r6', order: 6, section: 'Kết bài', actionLabel: 'Giao lô Cà rốt', buildingZone: 'delivery_truck', productReward: { id: 'carrot_juice', qty: 2 },
        vi: 'Tóm lại, đầu tư giao thông công cộng kết hợp quản lý thông minh sẽ giải quyết bền vững nạn kẹt xe.',
        modelEn: 'In conclusion, public transit investment combined with smart regulation can sustainably solve urban gridlock.',
        keywords: ['conclusion', 'public', 'transit', 'investment', 'smart', 'regulation', 'solve', 'gridlock'],
        vocabHint: 'smart regulation · sustainably solve urban gridlock',
        frameHint: 'In conclusion, ___ combined with ___ can solve ___.'
      }
    ]
  },
  {
    id: 'mushroom_forest',
    order: 6,
    title: 'Chuỗi #6: Nấm rừng - Science & Nature',
    shortTitle: 'Nấm rừng · Science',
    topic: 'Science',
    promptEn: 'Some people think governments should spend money on space exploration, while others prefer funding environmental protection. Discuss both views.',
    unlockCost: 0,
    zoneId: 'mushroom_forest',
    sentences: [
      {
        id: 'm1', order: 1, section: 'Mở bài', actionLabel: 'Gieo bào tử nấm', buildingZone: 'mushroom_field', productReward: { id: 'mushroom', qty: 1 },
        vi: 'Việc phân bổ ngân sách giữa khám phá không gian và bảo vệ thiên nhiên luôn là vấn đề được tranh luận rộng rãi.',
        modelEn: 'Allocating public budgets between space exploration and nature conservation has always been widely debated.',
        keywords: ['allocating', 'budgets', 'space', 'exploration', 'nature', 'conservation', 'debated'],
        vocabHint: 'allocating public budgets · space exploration · nature conservation',
        frameHint: 'Allocating budgets between ___ and ___ is widely debated.'
      },
      {
        id: 'm2', order: 2, section: 'Thân bài 1', actionLabel: 'Hái nấm rừng', buildingZone: 'mushroom_field', productReward: { id: 'mushroom', qty: 1 },
        vi: 'Một mặt, nghiên cứu vũ trụ mang lại nhiều phát minh công nghệ quan trọng như vệ tinh dự báo thời tiết.',
        modelEn: 'On the one hand, space research generates crucial technologies such as weather forecasting satellites.',
        keywords: ['space', 'research', 'technologies', 'weather', 'forecasting', 'satellites'],
        vocabHint: 'generates crucial technologies · weather forecasting satellites',
        frameHint: 'On the one hand, ___ generates ___ such as ___.'
      },
      {
        id: 'm3', order: 3, section: 'Thân bài 1', actionLabel: 'Phân loại nấm sạch', buildingZone: 'mushroom_dryer', productReward: { id: 'dried_mushroom', qty: 1 },
        vi: 'Những dữ liệu vệ tinh này thực tế giúp các nhà khoa học theo dõi nạn phá rừng và biến đổi khí hậu.',
        modelEn: 'These satellite data actually help scientists monitor deforestation and global climate change accurately.',
        keywords: ['satellite', 'data', 'scientists', 'monitor', 'deforestation', 'climate', 'change'],
        vocabHint: 'monitor deforestation · climate change accurately',
        frameHint: 'These ___ help scientists monitor ___ and ___.'
      },
      {
        id: 'm4', order: 4, section: 'Thân bài 2', actionLabel: 'Sấy nấm thơm', buildingZone: 'mushroom_dryer', productReward: { id: 'dried_mushroom', qty: 1 },
        vi: 'Mặt khác, bảo vệ rừng và nguồn nước sạch vẫn cấp bách hơn vì ảnh hưởng trực tiếp tới sự sống trên Trái Đất.',
        modelEn: 'On the other hand, protecting forests and clean water is far more urgent for human survival on Earth.',
        keywords: ['protecting', 'forests', 'clean', 'water', 'urgent', 'survival', 'earth'],
        vocabHint: 'far more urgent · human survival on Earth',
        frameHint: 'On the other hand, protecting ___ is far more urgent for ___.'
      },
      {
        id: 'm5', order: 5, section: 'Thân bài 2', actionLabel: 'Đóng hũ thủy tinh', buildingZone: 'mushroom_dryer', productReward: { id: 'dried_mushroom', qty: 1 },
        vi: 'Chính phủ nên ưu tiên phần lớn ngân sách cho Trái Đất và chỉ duy trì nghiên cứu không gian hợp lý.',
        modelEn: 'Governments should prioritize the majority of funding for Earth while keeping space budgets well balanced.',
        keywords: ['governments', 'prioritize', 'funding', 'earth', 'space', 'budgets', 'balanced'],
        vocabHint: 'prioritize the majority of funding · well balanced',
        frameHint: 'Governments should prioritize ___ while keeping ___ balanced.'
      },
      {
        id: 'm6', order: 6, section: 'Kết bài', actionLabel: 'Xuất hũ Nấm sấy', buildingZone: 'delivery_truck', productReward: { id: 'dried_mushroom', qty: 2 },
        vi: 'Tóm lại, khoa học và bảo tồn thiên nhiên có thể hỗ trợ lẫn nhau nếu đầu tư đúng trọng tâm.',
        modelEn: 'In conclusion, science and nature conservation can complement each other effectively with wise investment.',
        keywords: ['conclusion', 'science', 'nature', 'conservation', 'complement', 'investment'],
        vocabHint: 'complement each other effectively · wise investment',
        frameHint: 'In conclusion, ___ and ___ can complement each other with ___.'
      }
    ]
  },
  {
    id: 'vineyard_cellar',
    order: 7,
    title: 'Chuỗi #7: Vườn nho - Culture & Tourism',
    shortTitle: 'Vườn nho · Culture',
    topic: 'Culture',
    promptEn: 'International tourism brings money to local areas but may damage local culture. Do the benefits outweigh the drawbacks?',
    unlockCost: 0,
    zoneId: 'vineyard_cellar',
    sentences: [
      {
        id: 'v1', order: 1, section: 'Mở bài', actionLabel: 'Chăm giàn nho', buildingZone: 'vineyard_field', productReward: { id: 'grape', qty: 1 },
        vi: 'Du lịch quốc tế đang mang lại nguồn doanh thu khổng lồ cho nhiều cộng đồng địa phương trên thế giới.',
        modelEn: 'International tourism generates substantial revenue for countless local communities around the world.',
        keywords: ['international', 'tourism', 'generates', 'revenue', 'local', 'communities', 'world'],
        vocabHint: 'substantial revenue · local communities',
        frameHint: '___ generates substantial revenue for ___.'
      },
      {
        id: 'v2', order: 2, section: 'Thân bài 1', actionLabel: 'Hái nho tím', buildingZone: 'vineyard_field', productReward: { id: 'grape', qty: 1 },
        vi: 'Nhờ du khách, nhiều nghề thủ công truyền thống và di tích lịch sử có thêm kinh phí để bảo tồn lâu dài.',
        modelEn: 'Thanks to visitors, many traditional crafts and historical sites receive vital funding for long-term preservation.',
        keywords: ['visitors', 'traditional', 'crafts', 'historical', 'sites', 'funding', 'preservation'],
        vocabHint: 'traditional crafts · historical sites · long-term preservation',
        frameHint: 'Thanks to ___, ___ receive vital funding for ___.'
      },
      {
        id: 'v3', order: 3, section: 'Thân bài 1', actionLabel: 'Rửa chùm nho', buildingZone: 'grape_press', productReward: { id: 'grape_juice', qty: 1 },
        vi: 'Ngoài ra, giao lưu văn hóa trực tiếp còn giúp người trẻ mở rộng tầm nhìn và tôn trọng sự đa dạng.',
        modelEn: 'Moreover, direct cultural exchange broadens young minds and encourages deeper respect for global diversity.',
        keywords: ['cultural', 'exchange', 'broadens', 'minds', 'respect', 'global', 'diversity'],
        vocabHint: 'direct cultural exchange · respect for global diversity',
        frameHint: 'Moreover, ___ broadens ___ and encourages ___.'
      },
      {
        id: 'v4', order: 4, section: 'Thân bài 2', actionLabel: 'Ép nho thùng gỗ', buildingZone: 'grape_press', productReward: { id: 'grape_juice', qty: 1 },
        vi: 'Tuy nhiên, du lịch ồ ạt không kiểm soát có thể thương mại hóa lễ hội bản địa và gây quá tải hạ tầng.',
        modelEn: 'However, uncontrolled mass tourism can commercialize native festivals and place heavy strain on local infrastructure.',
        keywords: ['mass', 'tourism', 'commercialize', 'festivals', 'strain', 'local', 'infrastructure'],
        vocabHint: 'uncontrolled mass tourism · commercialize native festivals · strain on infrastructure',
        frameHint: 'However, ___ can commercialize ___ and strain ___.'
      },
      {
        id: 'v5', order: 5, section: 'Thân bài 2', actionLabel: 'Đóng chai nước nho', buildingZone: 'grape_press', productReward: { id: 'grape_juice', qty: 1 },
        vi: 'Do đó, phát triển du lịch bền vững và giới hạn lượng khách theo mùa là chìa khóa bảo vệ bản sắc địa phương.',
        modelEn: 'Therefore, sustainable tourism planning and seasonal visitor limits are essential to safeguarding local identity.',
        keywords: ['sustainable', 'tourism', 'visitor', 'limits', 'safeguarding', 'local', 'identity'],
        vocabHint: 'sustainable tourism planning · safeguarding local identity',
        frameHint: 'Therefore, ___ and ___ are essential to safeguarding ___.'
      },
      {
        id: 'v6', order: 6, section: 'Kết bài', actionLabel: 'Xuất lô cuối cùng', buildingZone: 'delivery_truck', productReward: { id: 'grape_juice', qty: 2 },
        vi: 'Tóm lại, khi được quản lý khéo léo, lợi ích kinh tế và văn hóa của du lịch quốc tế chắc chắn vượt trội.',
        modelEn: 'In conclusion, when thoughtfully managed, the economic and cultural benefits of international tourism clearly prevail.',
        keywords: ['conclusion', 'managed', 'economic', 'cultural', 'benefits', 'tourism', 'prevail'],
        vocabHint: 'thoughtfully managed · cultural benefits clearly prevail',
        frameHint: 'In conclusion, when ___, the benefits of ___ clearly prevail.'
      }
    ]
  }
];

export const ESSAY_TOWN_NPC_TOWNS = [
  {
    friendCode: 'ET-DEMO1',
    username: 'npc_demo_starter',
    displayName: 'An Nhiên (NPC Sơ Cấp)',
    isNpc: true,
    townLevel: 2,
    totalCoins: 42,
    unlockedChains: ['tomato_education'],
    avatar: { gender: 'female', skin: 'fair', hairStyle: 'bob', hairColor: 'brown', outfit: 'farmer', accessory: 'straw_hat' },
    completedEssays: 0,
    totalHarvests: 3,
    seeds: { tomato: 3, wheat: 0 },
    plots: {
      tomato_education: [
        { index: 0, unlocked: true, state: 'growing', plantedAtMs: 1, readyAtMs: 1, durationMs: 15000 },
        { index: 1, unlocked: true, state: 'empty', plantedAtMs: 0, readyAtMs: 0, durationMs: 0 },
        { index: 2, unlocked: false, state: 'empty', plantedAtMs: 0, readyAtMs: 0, durationMs: 0 },
        { index: 3, unlocked: false, state: 'empty', plantedAtMs: 0, readyAtMs: 0, durationMs: 0 }
      ],
      wheat_environment: createDefaultPlotsForRegion()
    },
    factories: createDefaultFactories(),
    helpers: createDefaultHelpers(),
    buildingsBuilt: ['tomato_field'],
    sentenceScores: { t1: 6, t2: 5, t3: 4, t4: 6 },
    sentenceTexts: {
      t1: 'In modern society, free university education is a debated topic.',
      t2: 'Some people think students should pay, but I believe government should support equal chances.',
      t3: 'On one hand, tuition fees make students study harder because they pay money.',
      t4: 'Moreover, fees help universities improve facilities and hire good teachers.'
    },
    inventory: { tomato: 2, tomato_juice: 1, tomato_can: 0, wheat: 0, bread: 0 },
    avgScore: 5.3,
    factoriesCount: 2,
    bio: 'Nông trại mẫu sơ cấp đang học viết Mở bài và Thân bài 1.'
  },
  {
    friendCode: 'ET-DEMO2',
    username: 'npc_demo_band9',
    displayName: 'Minh Khôi (NPC Full Nhà Máy)',
    isNpc: true,
    townLevel: 8,
    totalCoins: 486,
    unlockedChains: ['tomato_education', 'wheat_environment'],
    avatar: { gender: 'male', skin: 'light', hairStyle: 'short', hairColor: 'teal', outfit: 'professor', accessory: 'crown' },
    completedEssays: 2,
    totalHarvests: 28,
    seeds: { tomato: 6, wheat: 6 },
    plots: {
      tomato_education: [0, 1, 2, 3].map(index => ({
        index, unlocked: true, state: 'growing', plantedAtMs: 1, readyAtMs: 1, durationMs: 45000
      })),
      wheat_environment: [0, 1, 2, 3].map(index => ({
        index, unlocked: true, state: 'growing', plantedAtMs: 1, readyAtMs: 1, durationMs: 60000
      }))
    },
    factories: {
      ...createDefaultFactories(),
      juice_factory: { level: 3, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 15000, pendingOutputQty: 0 },
      can_factory: { level: 3, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 18000, pendingOutputQty: 0 },
      bakery: { level: 3, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 16000, pendingOutputQty: 0 }
    },
    helpers: {
      auto_planter: { level: 3, enabled: true },
      auto_harvester: { level: 3, enabled: true },
      auto_chef: { level: 3, enabled: true },
      auto_seller: { level: 2, enabled: true }
    },
    buildingsBuilt: ['tomato_field', 'juice_factory', 'can_factory', 'wheat_field', 'bakery', 'delivery_truck'],
    sentenceScores: {
      t1: 10, t2: 9, t3: 10, t4: 9, t5: 10, t6: 9, t7: 10, t8: 9, t9: 10, t10: 9, t11: 10, t12: 9,
      w1: 9, w2: 10, w3: 9, w4: 10, w5: 9, w6: 10, w7: 9, w8: 10
    },
    sentenceTexts: Object.fromEntries(
      ESSAY_TOWN_CHAINS.slice(0, 2).flatMap(ch => ch.sentences.map(s => [s.id, s.modelEn]))
    ),
    inventory: { tomato: 4, tomato_juice: 5, tomato_can: 6, wheat: 4, bread: 5 },
    avgScore: 9.5,
    factoriesCount: 3,
    bio: 'Thị trấn mẫu Band 9 full 4/4 ruộng & nhà máy Lv.3 ở cả 2 vùng đầu.'
  }
];

export function getAllEssayTownSentenceMap() {
  const map = new Map();
  for (const chain of ESSAY_TOWN_CHAINS) {
    for (const s of chain.sentences) {
      map.set(s.id, { ...s, chainId: chain.id, chainTitle: chain.title });
    }
  }
  return map;
}

export function findChainById(chainId) {
  return ESSAY_TOWN_CHAINS.find(c => c.id === chainId) || null;
}

export function getDefaultEssayTownAvatar() {
  return {
    gender: 'female',
    skin: 'light',
    hairStyle: 'bob',
    hairColor: 'brown',
    outfit: 'farmer',
    accessory: 'none'
  };
}
