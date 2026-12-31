// ==========================================
// ESSAYTOWN v2 SHARED DATA & CURRICULUM
// Township Single-Map Gameplay + Animal Crossing Aesthetic
// - Zero passive / AFK auto-income
// - 1 Level = 1 Completed & Delivered Essay
// - Zone 1: 12 IELTS Essays (7 Factories + 5 Villager Residents)
// - Zone 2 & Zone 3 visible on the same map, unlocked with essays + high Xu
// - Seed-only friend gifting (max 1/friend/day, 5/day) & zero essay exposure
// Zero em-dash policy in all strings.
// ==========================================

export const ESSAY_TOWN_SCHEMA_VERSION = 2;
export const ESSAY_TOWN_HINT_COSTS = {
  vocab: 15,
  frame: 30,
  model: 45
};
export const ESSAY_TOWN_RESCUE_FAIL_THRESHOLD = 3;
export const ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY = 5;
export const ESSAY_TOWN_MAX_VISIT_REWARDS_PER_DAY = ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY;
export const ESSAY_TOWN_MAX_FISH_PER_DAY = 30;
export const ESSAY_TOWN_TOURNAMENT_MIN_AVG = 7.0;

export const ESSAY_TOWN_FISH_TYPES = {
  fish_mackerel: { id: 'fish_mackerel', label: 'Cá Thu Tươi', rarity: 'common', rarityLabel: 'Phổ thông', difficultyLabel: 'Dễ', sellPrice: 14, color: '#38bdf8', weight: 50, zoneWidth: 0.34, speed: 0.72, hitsNeeded: 2, maxMisses: 2 },
  fish_salmon: { id: 'fish_salmon', label: 'Cá Hồi Đại Dương', rarity: 'uncommon', rarityLabel: 'Tươi ngon', difficultyLabel: 'Trung bình', sellPrice: 24, color: '#fb7185', weight: 32, zoneWidth: 0.27, speed: 1.05, hitsNeeded: 3, maxMisses: 2 },
  fish_tuna: { id: 'fish_tuna', label: 'Cá Ngừ Vây Xanh', rarity: 'rare', rarityLabel: 'Quý hiếm', difficultyLabel: 'Khó', sellPrice: 40, color: '#2563eb', weight: 14, zoneWidth: 0.21, speed: 1.42, hitsNeeded: 4, maxMisses: 1 },
  fish_lobster: { id: 'fish_lobster', label: 'Tôm Hùm Hoàng Kim', rarity: 'epic', rarityLabel: 'Cực phẩm', difficultyLabel: 'Rất khó', sellPrice: 65, color: '#ea580c', weight: 4, zoneWidth: 0.16, speed: 1.72, hitsNeeded: 5, maxMisses: 1 }
};
export const ESSAY_TOWN_QUALITY_BONUS_COINS = 40;
export const ESSAY_TOWN_QUALITY_BONUS_MIN_AVG = 8.0;

export function formatBuildDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds || 0)));
  if (s < 60) return `${s} giây`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? `${m} phút ${r} giây` : `${m} phút`;
}

export const ESSAY_TOWN_ZONES = [
  {
    id: 'zone_1',
    order: 1,
    name: 'Vùng 1: Thị Trấn EssayTown',
    shortName: 'V1: Nông Trại',
    desc: 'Trung tâm nông trại với 5 thửa ruộng, 3 chuồng thú, 7 nhà máy cắt mái và 5 cư dân Animal Crossing.',
    requiredEssays: 0,
    requiredZoneId: null,
    unlockCost: 0,
    totalEssays: 12
  },
  {
    id: 'zone_2',
    order: 2,
    name: 'Vùng 2: Thung Lũng Đồi Chè & Nho',
    shortName: 'V2: Đồi Thu',
    desc: 'Thung lũng mùa thu lá vàng với Nhà Kính Trà Xanh (Lv.13) và Xưởng Mứt Nho Đồi Xanh (Lv.14).',
    requiredEssays: 12,
    requiredZoneId: 'zone_1',
    unlockCost: 1800,
    totalEssays: 2
  },
  {
    id: 'zone_3',
    order: 3,
    name: 'Vùng 3: Bến Cảng Hải Âu',
    shortName: 'V3: Bến Cảng',
    desc: 'Khu câu cá cầu cảng rực nắng với Tàu Hàng Xuất Khẩu (Lv.15) và Quán Sushi & Hải Sản (Lv.16).',
    requiredEssays: 2,
    requiredZoneId: 'zone_2',
    unlockCost: 5000,
    totalEssays: 2
  },
  {
    id: 'zone_4',
    order: 4,
    name: 'Vùng 4: Làng Hoa Anh Đào',
    shortName: 'V4: Anh Đào',
    desc: 'Ngôi làng hoa anh đào mộng mơ bên cầu gỗ đỏ và suối trong (Coming Soon - Mùa cập nhật tới).',
    requiredEssays: 16,
    requiredZoneId: 'zone_3',
    unlockCost: 9000,
    totalEssays: 0,
    comingSoon: true
  }
];

export const ESSAY_TOWN_SEEDS = {
  tomato: { id: 'tomato', label: 'Hạt Cà chua', cropProductId: 'tomato', cost: 10, growSeconds: 25, unlockedAtLevel: 1, color: '#ef4444' },
  wheat: { id: 'wheat', label: 'Hạt Lúa mì', cropProductId: 'wheat', cost: 16, growSeconds: 40, unlockedAtLevel: 3, color: '#eab308' },
  potato: { id: 'potato', label: 'Củ giống Khoai tây', cropProductId: 'potato', cost: 24, growSeconds: 60, unlockedAtLevel: 5, color: '#c2884a' },
  sugarcane: { id: 'sugarcane', label: 'Hom Mía ngọt', cropProductId: 'sugarcane', cost: 32, growSeconds: 80, unlockedAtLevel: 6, color: '#65a30d' },
  cotton: { id: 'cotton', label: 'Hạt Bông vải', cropProductId: 'cotton', cost: 42, growSeconds: 100, unlockedAtLevel: 7, color: '#f1f5f9' }
};

export const ESSAY_TOWN_LIVESTOCK = {
  chicken: { id: 'chicken', label: 'Gà Mái Tơ', cost: 45, maxCount: 6, productId: 'egg', feedSeed: 'wheat', color: '#fef08a', unlockedAtLevel: 1 },
  cow: { id: 'cow', label: 'Bò Sữa Đốm', cost: 90, maxCount: 4, productId: 'milk', feedSeed: 'wheat', color: '#ffffff', unlockedAtLevel: 4 },
  sheep: { id: 'sheep', label: 'Cừu Bông Trắng', cost: 140, maxCount: 4, productId: 'wool', feedSeed: 'cotton', color: '#e2e8f0', unlockedAtLevel: 7 }
};

export const ESSAY_TOWN_PRODUCTS = {
  // Raw crops & livestock goods
  tomato: { id: 'tomato', label: 'Cà chua tươi', sellPrice: 6, category: 'crop', color: '#ef4444' },
  wheat: { id: 'wheat', label: 'Lúa mì vàng', sellPrice: 9, category: 'crop', color: '#eab308' },
  potato: { id: 'potato', label: 'Khoai tây nâu', sellPrice: 12, category: 'crop', color: '#c2884a' },
  sugarcane: { id: 'sugarcane', label: 'Mía đường tươi', sellPrice: 15, category: 'crop', color: '#65a30d' },
  cotton: { id: 'cotton', label: 'Bông vải mịn', sellPrice: 18, category: 'crop', color: '#cbd5e1' },
  egg: { id: 'egg', label: 'Trứng gà sạch', sellPrice: 10, category: 'livestock', color: '#fde68a' },
  milk: { id: 'milk', label: 'Sữa bò tươi', sellPrice: 16, category: 'livestock', color: '#f8fafc' },
  wool: { id: 'wool', label: 'Len cừu mềm', sellPrice: 22, category: 'livestock', color: '#e2e8f0' },
  // 7 Factory crafted goods
  tomato_juice: { id: 'tomato_juice', label: 'Chai Nước ép Cà chua', sellPrice: 14, category: 'factory', factoryId: 'juice_factory', color: '#dc2626' },
  canned_tomato: { id: 'canned_tomato', label: 'Lon Cà chua Đóng hộp', sellPrice: 18, category: 'factory', factoryId: 'can_factory', color: '#b91c1c' },
  bread: { id: 'bread', label: 'Ổ Bánh mì Nướng', sellPrice: 22, category: 'factory', factoryId: 'bakery_factory', color: '#d97706' },
  cheese: { id: 'cheese', label: 'Bánh Phô mai Béo', sellPrice: 28, category: 'factory', factoryId: 'dairy_factory', color: '#facc15' },
  fries: { id: 'fries', label: 'Hộp Khoai tây Chiên', sellPrice: 32, category: 'factory', factoryId: 'fries_factory', color: '#f59e0b' },
  candy: { id: 'candy', label: 'Lọ Kẹo ngọt Đường mía', sellPrice: 38, category: 'factory', factoryId: 'candy_factory', color: '#ec4899' },
  outfit_cloth: { id: 'outfit_cloth', label: 'Cuộn Vải & Áo len', sellPrice: 46, category: 'factory', factoryId: 'tailor_factory', color: '#8b5cf6' },
  // Zone 3 fresh seafood catches (Pier Fishing Minigame)
  fish_mackerel: { id: 'fish_mackerel', label: 'Cá Thu Tươi', sellPrice: 14, category: 'fish', color: '#38bdf8' },
  fish_salmon: { id: 'fish_salmon', label: 'Cá Hồi Đại Dương', sellPrice: 24, category: 'fish', color: '#fb7185' },
  fish_tuna: { id: 'fish_tuna', label: 'Cá Ngừ Vây Xanh', sellPrice: 40, category: 'fish', color: '#2563eb' },
  fish_lobster: { id: 'fish_lobster', label: 'Tôm Hùm Hoàng Kim', sellPrice: 65, category: 'fish', color: '#ea580c' },
  // Zone 2 & Zone 3 specialty crafted goods
  matcha_tea: { id: 'matcha_tea', label: 'Ấm Trà Xanh Đồi Cao', sellPrice: 54, category: 'factory', factoryId: 'zone2_tea_house', color: '#16a34a' },
  berry_jam: { id: 'berry_jam', label: 'Hũ Mứt Nho Rừng', sellPrice: 62, category: 'factory', factoryId: 'zone2_jam_house', color: '#9333ea' },
  export_crate: { id: 'export_crate', label: 'Thùng Cá Xuất Khẩu', sellPrice: 72, category: 'factory', factoryId: 'zone3_cargo_ship', color: '#0284c7' },
  sushi_platter: { id: 'sushi_platter', label: 'Khay Sushi Cá Hồi', sellPrice: 88, category: 'factory', factoryId: 'zone3_harbor_market', color: '#f43f5e' },
  seafood_platter: { id: 'seafood_platter', label: 'Giỏ Hải Sản Bến Cảng', sellPrice: 84, category: 'factory', factoryId: 'zone3_harbor_market', color: '#0d9488' }
};

export const ESSAY_TOWN_FACTORY_LEVELS = {
  1: { level: 1, label: 'Lv.1 Cơ bản', speedMult: 1.0, outputQty: 1, reqDesc: 'Mua & đặt từ Cửa Hàng' },
  2: { level: 2, label: 'Lv.2 Nâng cấp', speedMult: 0.75, outputQty: 2, requiredSentences: 4, reqDesc: 'Dịch tối thiểu 4/8 câu bài luận của nhà máy' },
  3: { level: 3, label: 'Lv.3 Tối đa', speedMult: 0.55, outputQty: 3, requiredSentences: 8, minAvgScore: 7.0, reqDesc: 'Hoàn thành đủ 8/8 câu bài luận (TB >= 7.0/10)' }
};

export const ESSAY_TOWN_BUILDINGS = [
  { id: 'juice_factory', zoneId: 'zone_1', type: 'factory', level: 1, shopCost: 25, buildSeconds: 45, label: 'Nhà máy Nước ép', inputProductId: 'tomato', inputQty: 2, craftSeconds: 30, productId: 'tomato_juice', essayId: 'z1_e01_education', color: '#e15f41' },
  { id: 'can_factory', zoneId: 'zone_1', type: 'factory', level: 2, shopCost: 80, buildSeconds: 60, label: 'Xưởng Lon Cà chua', inputProductId: 'tomato', inputQty: 3, craftSeconds: 40, productId: 'canned_tomato', essayId: 'z1_e02_health', color: '#d96b52' },
  { id: 'bakery_factory', zoneId: 'zone_1', type: 'factory', level: 3, shopCost: 140, buildSeconds: 90, label: 'Tiệm Bánh Mì', inputProductId: 'wheat', inputQty: 2, craftSeconds: 45, productId: 'bread', essayId: 'z1_e03_environment', color: '#d99a4e' },
  { id: 'dairy_factory', zoneId: 'zone_1', type: 'factory', level: 4, shopCost: 220, buildSeconds: 120, label: 'Xưởng Bơ Sữa & Phô mai', inputProductId: 'milk', inputQty: 2, craftSeconds: 55, productId: 'cheese', essayId: 'z1_e04_technology', color: '#5c9ead' },
  { id: 'fries_factory', zoneId: 'zone_1', type: 'factory', level: 5, shopCost: 300, buildSeconds: 150, label: 'Tiệm Khoai Tây Chiên', inputProductId: 'potato', inputQty: 2, craftSeconds: 50, productId: 'fries', essayId: 'z1_e05_work', color: '#e6a23c' },
  { id: 'candy_factory', zoneId: 'zone_1', type: 'factory', level: 6, shopCost: 380, buildSeconds: 180, label: 'Xưởng Đường & Kẹo Ngọt', inputProductId: 'sugarcane', inputQty: 2, craftSeconds: 60, productId: 'candy', essayId: 'z1_e06_society', color: '#e07a9a' },
  { id: 'tailor_factory', zoneId: 'zone_1', type: 'factory', level: 7, shopCost: 460, buildSeconds: 210, label: 'Xưởng Dệt May & Trang Phục', inputProductId: 'wool', inputQty: 2, craftSeconds: 70, productId: 'outfit_cloth', essayId: 'z1_e07_culture', color: '#8b72be' },
  // Zone 2 playable landmarks
  { id: 'zone2_tea_house', zoneId: 'zone_2', type: 'factory', level: 13, shopCost: 550, buildSeconds: 240, label: 'Nhà Kính Trà Xanh', inputProductId: 'sugarcane', inputQty: 2, craftSeconds: 60, productId: 'matcha_tea', essayId: 'z2_e01_tea_house', color: '#22c55e' },
  { id: 'zone2_jam_house', zoneId: 'zone_2', type: 'factory', level: 14, shopCost: 650, buildSeconds: 270, label: 'Xưởng Mứt Nho Đồi Xanh', inputProductId: 'cotton', inputQty: 2, craftSeconds: 65, productId: 'berry_jam', essayId: 'z2_e02_vineyard_winery', color: '#a855f7' },
  // Zone 3 playable landmarks (fed by Pier Fishing Minigame)
  { id: 'zone3_cargo_ship', zoneId: 'zone_3', type: 'factory', level: 15, shopCost: 800, buildSeconds: 300, label: 'Tàu Hàng Xuất Khẩu', inputProductId: 'fish_mackerel', inputQty: 2, craftSeconds: 65, productId: 'export_crate', essayId: 'z3_e01_cargo_ship', color: '#0284c7' },
  { id: 'zone3_harbor_market', zoneId: 'zone_3', type: 'factory', level: 16, shopCost: 950, buildSeconds: 330, label: 'Quán Sushi & Hải Sản', inputProductId: 'fish_salmon', inputQty: 2, craftSeconds: 60, productId: 'sushi_platter', essayId: 'z3_e02_seafood_bistro', color: '#f43f5e' }
];

export const ESSAY_TOWN_RESIDENTS = [
  { id: 'res_milo', level: 8, name: 'Milo', role: 'Chú Mèo Đưa Thư', desc: 'Chuyên chạy giao đơn hàng nhanh khắp thị trấn.', furColor: '#f5b971', accentColor: '#3b82f6', species: 'cat', essayId: 'z1_e08_transport', roofColor: '#5b9bd5' },
  { id: 'res_pip', level: 9, name: 'Chef Pip', role: 'Bếp Trưởng Cà Chua', desc: 'Quản lý khu ẩm thực và thực đơn nông trại.', furColor: '#f9e2c4', accentColor: '#ef4444', species: 'bear', essayId: 'z1_e09_tourism', roofColor: '#e15f41' },
  { id: 'res_bina', level: 10, name: 'Bina', role: 'Cô Thợ Bánh Ngọt', desc: 'Mở rộng thêm tiểu cảnh và lễ hội quảng trường.', furColor: '#f7d8b5', accentColor: '#ec4899', species: 'bunny', essayId: 'z1_e10_urbanization', roofColor: '#e07a9a' },
  { id: 'res_barnaby', level: 11, name: 'Barnaby', role: 'Bác Nông Dân Khéo Tay', desc: 'Chăm lo các tiểu cảnh gỗ và cây xanh nông trại.', furColor: '#b5845c', accentColor: '#16a34a', species: 'dog', essayId: 'z1_e11_globalisation', roofColor: '#6ab04c' },
  { id: 'res_flora', level: 12, name: 'Flora', role: 'Cô Chủ Tiệm Hoa', desc: 'Hoàn tất Vùng 1, thắp sáng cổng mở khóa Vùng 2.', furColor: '#fbe4d8', accentColor: '#a855f7', species: 'fox', essayId: 'z1_e12_art_science', roofColor: '#9b72cf' }
];

export const ESSAY_TOWN_DECORATIONS = [
  { id: 'deco_fence', label: 'Hàng Rào Gỗ', cost: 15, buildSeconds: 3, maxCount: 20, desc: 'Hàng rào gỗ quây vườn.', x: 640, y: 540, w: 96, h: 64 },
  { id: 'deco_flower_bed', label: 'Luống Hoa Pastel', cost: 60, buildSeconds: 5, maxCount: 5, desc: 'Hoa cúc & tulip ven đường.', x: 604, y: 492, w: 96, h: 72 },
  { id: 'deco_wooden_bench', label: 'Ghế Gỗ Công Viên', cost: 85, buildSeconds: 8, maxCount: 5, desc: 'Ghế nghỉ chân công viên.', x: 1002, y: 492, w: 86, h: 76 },
  { id: 'deco_street_lamp', label: 'Đèn Lồng Cổ Tích', cost: 110, buildSeconds: 8, maxCount: 5, desc: 'Đèn lồng vàng cổ tích.', x: 836, y: 392, w: 56, h: 86 },
  { id: 'deco_pond', label: 'Hồ Nước Nhỏ', cost: 120, buildSeconds: 15, maxCount: 5, desc: 'Hồ nước hoa súng nhỏ.', x: 920, y: 520, w: 154, h: 112 },
  { id: 'deco_fountain', label: 'Đài Phun Nước Đá', cost: 160, buildSeconds: 20, maxCount: 5, desc: 'Đài phun nước quảng trường.', x: 1088, y: 392, w: 98, h: 72 },
  { id: 'deco_windmill', label: 'Cối Xoay Gió Gỗ', cost: 195, buildSeconds: 30, maxCount: 5, desc: 'Cối xoay gió gỗ trên đồi.', x: 722, y: 78, w: 128, h: 165 },
  { id: 'deco_picnic_gazebo', label: 'Chòi Trà Chiều', cost: 220, buildSeconds: 30, maxCount: 5, desc: 'Chòi gỗ mái ngói đỏ.', x: 1255, y: 505, w: 132, h: 132 }
];

export const ESSAY_TOWN_PLOT_ITEM = {
  id: 'plot_extra',
  label: 'Thửa Ruộng Mới',
  cost: 40,
  buildSeconds: 5,
  maxExtraPlots: 11,
  desc: 'Mở rộng diện tích trồng cây.',
  sprite: 'plot_soil_empty',
  w: 128,
  h: 80
};

export const ESSAY_TOWN_DEFAULT_PLOTS = [
  { id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
];

export const ESSAY_TOWN_ZONE_STARTER_PLOTS = {
  zone_2: [
    { id: 'z2_plot_1', zoneId: 'zone_2', x: 256, y: 608, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
  ]
};

export const ESSAY_TOWN_STARTER_HOUSES = {
  zone_1: { id: 'starter_house_z1', zoneId: 'zone_1', label: 'Nhà Chính Nông Trại', desc: 'Ngôi nhà khởi đầu của Vùng 1. Bấm để mở bài luận hiện tại.', sprite: 'starter_house_z1', x: 745, y: 125, w: 175, h: 170 },
  zone_2: { id: 'starter_house_z2', zoneId: 'zone_2', label: 'Nhà Gỗ Đồi Thu', desc: 'Ngôi nhà khởi đầu của Vùng 2. Bấm để mở bài luận Đồi Thu.', sprite: 'starter_house_z2', x: 200, y: 210, w: 178, h: 172 },
  zone_3: { id: 'starter_house_z3', zoneId: 'zone_3', label: 'Nhà Cảng Biển', desc: 'Ngôi nhà khởi đầu của Vùng 3. Bấm để mở bài luận Bến Cảng.', sprite: 'starter_house_z3', x: 1410, y: 655, w: 178, h: 172 }
};

// Shared placement bounds, canonical rects & collision validation (Client + Server match 100%)
export const ESSAY_TOWN_WORLD_BOUNDS = {
  minX: 110,
  maxX: 1690,
  minY: 120,
  maxY: 910
};

export const ESSAY_TOWN_RESERVED_OBSTACLES = {
  zone_1: [
    { id: 'z1_pond', x: 1020, y: 530, w: 280, h: 175 },
    { id: 'z1_gate_truck', x: 815, y: 815, w: 280, h: 195 }
  ],
  zone_2: [
    { id: 'z2_river_top', x: 740, y: 80, w: 280, h: 410 },
    { id: 'z2_bridge_river', x: 790, y: 480, w: 230, h: 520 },
    { id: 'z2_truck', x: 495, y: 780, w: 145, h: 130 }
  ],
  zone_3: [
    { id: 'z3_ocean_top', x: 100, y: 80, w: 1600, h: 120 },
    { id: 'z3_truck', x: 710, y: 775, w: 145, h: 130 }
  ]
};

export const ESSAY_TOWN_DEFAULT_LAYOUT_RECTS = {
  // Zone 1 factories
  juice_factory: { zoneId: 'zone_1', x: 452, y: 248, w: 192, h: 191 },
  can_factory: { zoneId: 'zone_1', x: 660, y: 288, w: 190, h: 186 },
  bakery_factory: { zoneId: 'zone_1', x: 422, y: 432, w: 185, h: 186 },
  dairy_factory: { zoneId: 'zone_1', x: 1190, y: 268, w: 185, h: 184 },
  fries_factory: { zoneId: 'zone_1', x: 652, y: 638, w: 184, h: 174 },
  candy_factory: { zoneId: 'zone_1', x: 1228, y: 695, w: 178, h: 168 },
  tailor_factory: { zoneId: 'zone_1', x: 1408, y: 472, w: 176, h: 171 },
  // Zone 2 & 3 landmarks
  zone2_tea_house: { zoneId: 'zone_2', x: 350, y: 315, w: 295, h: 276 },
  zone2_jam_house: { zoneId: 'zone_2', x: 1165, y: 335, w: 295, h: 275 },
  zone3_cargo_ship: { zoneId: 'zone_3', x: 430, y: 185, w: 320, h: 335 },
  zone3_harbor_market: { zoneId: 'zone_3', x: 1095, y: 515, w: 296, h: 290 },
  // Residents (zone_1)
  res_milo: { zoneId: 'zone_1', x: 525, y: 808, w: 152, h: 169 },
  res_pip: { zoneId: 'zone_1', x: 1088, y: 742, w: 148, h: 141 },
  res_bina: { zoneId: 'zone_1', x: 1412, y: 642, w: 146, h: 157 },
  res_barnaby: { zoneId: 'zone_1', x: 1574, y: 602, w: 142, h: 139 },
  res_flora: { zoneId: 'zone_1', x: 1405, y: 782, w: 140, h: 144 },
  // Pastures (zone_1)
  pasture_chicken: { zoneId: 'zone_1', x: 952, y: 96, w: 150, h: 109 },
  pasture_cow: { zoneId: 'zone_1', x: 1122, y: 138, w: 162, h: 108 },
  pasture_sheep: { zoneId: 'zone_1', x: 1032, y: 248, w: 150, h: 102 }
};

export function getEssayTownItemFootprint(kind, id) {
  if (kind === 'plot' || id === ESSAY_TOWN_PLOT_ITEM.id) {
    return { w: ESSAY_TOWN_PLOT_ITEM.w, h: ESSAY_TOWN_PLOT_ITEM.h, padX: 14, padY: 12 };
  }
  if (kind === 'starter') {
    const sh = Object.values(ESSAY_TOWN_STARTER_HOUSES).find(h => h.id === id) || ESSAY_TOWN_STARTER_HOUSES.zone_1;
    return { w: sh.w, h: sh.h, padX: 18, padY: 20 };
  }
  if (ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[id]) {
    const r = ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[id];
    return { w: r.w, h: r.h, padX: 22, padY: 24 };
  }
  const deco = ESSAY_TOWN_DECORATIONS.find(d => d.id === id);
  if (deco) {
    return { w: deco.w || 100, h: deco.h || 90, padX: 12, padY: 14 };
  }
  return { w: 110, h: 90, padX: 12, padY: 12 };
}

export function snapEssayTownCoord(x, y, isPlot = false) {
  if (isPlot) {
    return {
      x: Math.round(Number(x) / 32) * 32,
      y: Math.round(Number(y) / 20) * 20
    };
  }
  return {
    x: Math.round(Number(x) / 16) * 16,
    y: Math.round(Number(y) / 16) * 16
  };
}

function rectsOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

function toInnerBox(x, y, w, h, padX, padY) {
  return { x1: x + padX, y1: y + padY, x2: x + w - padX, y2: y + h - padY };
}

export function validateEssayTownPlacement({ zoneId = 'zone_1', kind = 'placed', id = '', x, y, w, h, profile = null, excludeKey = '' }) {
  const numX = Number(x);
  const numY = Number(y);
  const numW = Number(w) || 120;
  const numH = Number(h) || 90;
  if (!Number.isFinite(numX) || !Number.isFinite(numY)) {
    return { ok: false, reason: 'Tọa độ không hợp lệ.' };
  }
  if (zoneId === 'zone_3' && kind === 'plot') {
    return { ok: false, reason: 'Bến Cảng là khu câu cá! Hãy bấm Cầu Cảng Câu Cá thay vì đặt ruộng đất.' };
  }
  const b = ESSAY_TOWN_WORLD_BOUNDS;
  if (numX < b.minX || numY < b.minY || numX + numW > b.maxX || numY + numH > b.maxY) {
    return { ok: false, reason: 'Không được đặt lấn ra ngoài ranh giới bản đồ!' };
  }
  const fp = getEssayTownItemFootprint(kind, id);
  const box = toInnerBox(numX, numY, numW, numH, fp.padX, fp.padY);

  // Check reserved obstacles (pond, archway/truck, river/bridge, ocean)
  const obstacles = ESSAY_TOWN_RESERVED_OBSTACLES[zoneId] || [];
  for (const obs of obstacles) {
    if (obs.id === 'z3_ocean_top' && id === 'zone3_cargo_ship') continue;
    if (rectsOverlap(box, toInnerBox(obs.x, obs.y, obs.w, obs.h, 8, 8))) {
      return { ok: false, reason: 'Vị trí bị vướng sông, cầu đá, hồ nước hoặc cổng thị trấn!' };
    }
  }

  if (!profile) return { ok: true };
  const customPos = profile.customPositions || {};
  const ex = String(excludeKey || '');

  // Starter house of this zone
  const starter = ESSAY_TOWN_STARTER_HOUSES[zoneId];
  if (starter && starter.id !== ex) {
    const pos = customPos[starter.id] || { x: starter.x, y: starter.y };
    const sfp = getEssayTownItemFootprint('starter', starter.id);
    if (rectsOverlap(box, toInnerBox(pos.x, pos.y, starter.w, starter.h, sfp.padX, sfp.padY))) {
      return { ok: false, reason: `Trùng vị trí với ${starter.label}!` };
    }
  }

  // Interactive plots in this zone (use true isometric diamond L1 check for plot-to-plot)
  for (const pl of (profile.plots || [])) {
    if ((pl.zoneId || 'zone_1') !== zoneId || pl.id === ex) continue;
    const pfp = getEssayTownItemFootprint('plot', ESSAY_TOWN_PLOT_ITEM.id);
    if (kind === 'plot') {
      const cx1 = numX + numW / 2;
      const cy1 = numY + numH / 2;
      const cx2 = pl.x + pfp.w / 2;
      const cy2 = pl.y + pfp.h / 2;
      if (Math.abs(cx1 - cx2) / 60 + Math.abs(cy1 - cy2) / 37 < 1.85) {
        return { ok: false, reason: 'Bị chồng lên một thửa ruộng khác!' };
      }
    } else if (rectsOverlap(box, toInnerBox(pl.x, pl.y, pfp.w, pfp.h, pfp.padX, pfp.padY))) {
      return { ok: false, reason: 'Bị chồng lên một thửa ruộng khác!' };
    }
  }

  // User placed decorations in this zone
  for (const it of (profile.placedItems || [])) {
    if ((it.zoneId || 'zone_1') !== zoneId || it.uid === ex) continue;
    const dfp = getEssayTownItemFootprint('placed', it.itemId);
    if (rectsOverlap(box, toInnerBox(it.x, it.y, dfp.w, dfp.h, dfp.padX, dfp.padY))) {
      return { ok: false, reason: 'Bị chồng lên vật trang trí khác!' };
    }
  }

  // Built factories
  for (const fid of (profile.unlockedFactories || [])) {
    if (fid === ex) continue;
    const def = ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[fid];
    if (!def || def.zoneId !== zoneId) continue;
    const pos = customPos[fid] || { x: def.x, y: def.y };
    const ffp = getEssayTownItemFootprint('building', fid);
    if (rectsOverlap(box, toInnerBox(pos.x, pos.y, def.w, def.h, ffp.padX, ffp.padY))) {
      return { ok: false, reason: 'Bị chồng lên nhà máy đã xây!' };
    }
  }

  // Joined residents
  for (const rid of (profile.unlockedResidents || [])) {
    if (rid === ex) continue;
    const def = ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[rid];
    if (!def || def.zoneId !== zoneId) continue;
    const pos = customPos[rid] || { x: def.x, y: def.y };
    const rfp = getEssayTownItemFootprint('resident', rid);
    if (rectsOverlap(box, toInnerBox(pos.x, pos.y, def.w, def.h, rfp.padX, rfp.padY))) {
      return { ok: false, reason: 'Bị chồng lên nhà cư dân!' };
    }
  }

  // Owned pastures (zone_1)
  if (zoneId === 'zone_1') {
    const liv = profile.livestock || {};
    for (const animalKey of ['chicken', 'cow', 'sheep']) {
      if (Number(liv[animalKey] || 0) <= 0) continue;
      const pk = `pasture_${animalKey}`;
      if (pk === ex) continue;
      const def = ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[pk];
      if (!def) continue;
      const pos = customPos[pk] || { x: def.x, y: def.y };
      const afp = getEssayTownItemFootprint('pasture', pk);
      if (rectsOverlap(box, toInnerBox(pos.x, pos.y, def.w, def.h, afp.padX, afp.padY))) {
        return { ok: false, reason: 'Bị chồng lên chuồng vật nuôi!' };
      }
    }
  }

  return { ok: true };
}

export const ESSAY_TOWN_WARDROBE = {
  skins: [
    { id: 'light', label: 'Da sáng', hex: '#fde0c8', cost: 0 },
    { id: 'warm', label: 'Da ấm', hex: '#f3c69f', cost: 0 },
    { id: 'tan', label: 'Da rám nắng', hex: '#d89b6a', cost: 0 },
    { id: 'deep', label: 'Da nâu', hex: '#9e6840', cost: 0 }
  ],
  hairStyles: [
    { id: 'bob', label: 'Tóc ngắn', cost: 0 },
    { id: 'spiky', label: 'Tóc năng động', cost: 0 },
    { id: 'bun', label: 'Tóc búi gọn', cost: 35 },
    { id: 'wavy', label: 'Tóc uốn nhẹ', cost: 45 }
  ],
  hairColors: [
    { id: 'brown', label: 'Nâu hạt dẻ', hex: '#5d4037', cost: 0 },
    { id: 'black', label: 'Đen tuyền', hex: '#27272a', cost: 0 },
    { id: 'honey', label: 'Vàng mật ong', hex: '#d99a26', cost: 30 },
    { id: 'berry', label: 'Đỏ dâu', hex: '#c0395b', cost: 40 }
  ],
  outfits: [
    { id: 'farmer', label: 'Yếm nông dân', color: '#4f7cac', cost: 0 },
    { id: 'apron', label: 'Tạp dề pastel', color: '#52b788', cost: 0 },
    { id: 'chef', label: 'Đầu bếp thị trấn', color: '#f8fafc', cost: 90 },
    { id: 'owner', label: 'Chủ xưởng thời trang', color: '#7c3aed', cost: 140 },
    { id: 'mayor', label: 'Áo choàng Thị trưởng', color: '#d97706', cost: 220 }
  ],
  accessories: [
    { id: 'none', label: 'Không', cost: 0 },
    { id: 'straw_hat', label: 'Mũ rơm', cost: 40 },
    { id: 'glasses', label: 'Kính tròn', cost: 55 },
    { id: 'flower_pin', label: 'Kẹp hoa cúc', cost: 65 },
    { id: 'chef_hat', label: 'Nón đầu bếp', cost: 85 }
  ]
};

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

// ==========================================
// 12 COMPLETE ZONE 1 IELTS ESSAYS (96 SENTENCES)
// Each essay has exactly 8 sentences:
//   1-2: Mở bài (phase: 'plant')
//   3-6: Thân bài 1 & 2 (phase: 'process')
//   7-8: Kết bài (phase: 'deliver')
// ==========================================
export const ESSAY_TOWN_ESSAYS = [
  // ---------- LEVEL 1: Education -> juice_factory ----------
  {
    id: 'z1_e01_education',
    zoneId: 'zone_1',
    level: 1,
    order: 1,
    topic: 'Education',
    title: 'Bài 1: Giáo dục & Học phí Đại học (Nhà máy Nước ép)',
    shortTitle: 'Lv.1 · Giáo dục',
    unlockCost: 0,
    rewardType: 'factory',
    buildingId: 'juice_factory',
    seedId: 'tomato',
    productReward: 'tomato_juice',
    deliverRewardCoins: 35,
    sentences: [
      {
        id: 'e01_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo hạt cà chua',
        productReward: 'tomato',
        vi: 'Việc chính phủ có nên chi trả toàn bộ học phí đại học cho sinh viên hay không vẫn đang được tranh luận sôi nổi.',
        modelEn: 'Whether governments should cover full university tuition fees for students remains a widely debated issue.',
        vocabHint: 'cover tuition fees, remain a widely debated issue',
        frameHint: 'Whether [subject] should [verb phrase] remains ...',
        keywords: ['government', 'governments', 'tuition', 'university', 'students', 'debated', 'fees']
      },
      {
        id: 'e01_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Tưới nước & chăm luống',
        productReward: 'tomato',
        vi: 'Tôi tin rằng lợi ích của việc miễn học phí đại học vượt xa gánh nặng tài chính trước mắt.',
        modelEn: 'I firmly believe that the long-term benefits of tuition-free higher education far outweigh its immediate financial burden.',
        vocabHint: 'long-term benefits, tuition-free higher education, outweigh, financial burden',
        frameHint: 'I believe that the benefits of ... outweigh ...',
        keywords: ['believe', 'benefits', 'tuition', 'education', 'outweigh', 'financial', 'burden']
      },
      {
        id: 'e01_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Hái cà chua vào xưởng',
        productReward: 'tomato_juice',
        vi: 'Thứ nhất, giáo dục miễn phí giúp thu hẹp bất bình đẳng giữa sinh viên giàu và sinh viên có hoàn cảnh khó khăn.',
        modelEn: 'Firstly, free education narrows the inequality gap between wealthy students and those from disadvantaged backgrounds.',
        vocabHint: 'narrow the inequality gap, disadvantaged backgrounds',
        frameHint: 'Firstly, [A] helps narrow the gap between ... and ...',
        keywords: ['firstly', 'free', 'education', 'inequality', 'gap', 'wealthy', 'disadvantaged', 'students']
      },
      {
        id: 'e01_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Rửa sạch cà chua chín',
        productReward: 'tomato_juice',
        vi: 'Nhiều học sinh xuất sắc không thể vào đại học chỉ vì gia đình không đủ khả năng đóng học phí.',
        modelEn: 'Many talented young people cannot attend university simply because their families cannot afford the high tuition fees.',
        vocabHint: 'talented young people, attend university, afford tuition fees',
        frameHint: 'Many [students] cannot [verb] simply because ...',
        keywords: ['talented', 'university', 'families', 'afford', 'tuition', 'fees', 'cannot']
      },
      {
        id: 'e01_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Vận hành máy ép nước',
        productReward: 'tomato_juice',
        vi: 'Thứ hai, lực lượng lao động có trình độ cao thúc đẩy tăng trưởng kinh tế và tạo ra nguồn thu thuế lớn hơn.',
        modelEn: 'Secondly, a highly educated workforce drives economic growth and generates substantially higher tax revenues.',
        vocabHint: 'highly educated workforce, drive economic growth, generate tax revenues',
        frameHint: 'Secondly, [noun phrase] drives ... and generates ...',
        keywords: ['secondly', 'educated', 'workforce', 'economic', 'growth', 'tax', 'revenue', 'revenues']
      },
      {
        id: 'e01_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Đóng chai nước ép tươi',
        productReward: 'tomato_juice',
        vi: 'Nhờ đó, ngân sách nhà nước đầu tư hôm nay sẽ sớm được hoàn lại thông qua năng suất xã hội tăng lên.',
        modelEn: 'Consequently, public investment today is eventually repaid through stronger social productivity and innovation.',
        vocabHint: 'public investment, eventually repaid, social productivity, innovation',
        frameHint: 'Consequently, [investment] is repaid through ...',
        keywords: ['consequently', 'public', 'investment', 'repaid', 'productivity', 'innovation', 'society']
      },
      {
        id: 'e01_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Xếp chai lên xe giao hàng',
        productReward: 'tomato_juice',
        vi: 'Tóm lại, miễn học phí đại học tạo ra cơ hội công bằng cho mọi tài năng trẻ phát triển hết tiềm năng.',
        modelEn: 'In conclusion, abolishing university tuition fees ensures fair opportunities for talented youths to fulfil their potential.',
        vocabHint: 'abolish tuition fees, fair opportunities, fulfil potential',
        frameHint: 'In conclusion, [policy] ensures ... to fulfil ...',
        keywords: ['conclusion', 'tuition', 'opportunities', 'talented', 'potential', 'fair', 'university']
      },
      {
        id: 'e01_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Nhà máy Nước ép',
        productReward: 'tomato_juice',
        vi: 'Về lâu dài, chính sách này vừa nâng cao dân trí vừa xây dựng nền kinh tế tri thức vững mạnh.',
        modelEn: 'In the long run, this policy both elevates public knowledge and builds a resilient knowledge-based economy.',
        vocabHint: 'in the long run, elevate public knowledge, knowledge-based economy',
        frameHint: 'In the long run, this policy both ... and ...',
        keywords: ['long', 'run', 'policy', 'knowledge', 'economy', 'builds', 'resilient']
      }
    ]
  },

  // ---------- LEVEL 2: Health -> can_factory ----------
  {
    id: 'z1_e02_health',
    zoneId: 'zone_1',
    level: 2,
    order: 2,
    topic: 'Health',
    title: 'Bài 2: Sức khỏe Cộng đồng & Thể thao (Xưởng Lon Cà chua)',
    shortTitle: 'Lv.2 · Sức khỏe',
    unlockCost: 35,
    rewardType: 'factory',
    buildingId: 'can_factory',
    seedId: 'tomato',
    productReward: 'canned_tomato',
    deliverRewardCoins: 45,
    sentences: [
      {
        id: 'e02_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo thêm luống cà chua',
        productReward: 'tomato',
        vi: 'Béo phì và lối sống ít vận động đang trở thành vấn đề sức khỏe nghiêm trọng tại nhiều thành phố lớn.',
        modelEn: 'Obesity and sedentary lifestyles are becoming serious public health concerns in many major cities.',
        vocabHint: 'sedentary lifestyles, public health concerns, major cities',
        frameHint: '[A] and [B] are becoming serious ... in ...',
        keywords: ['obesity', 'sedentary', 'lifestyles', 'health', 'serious', 'cities', 'public']
      },
      {
        id: 'e02_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Bón phân hữu cơ',
        productReward: 'tomato',
        vi: 'Theo tôi, việc kết hợp đánh thuế đồ uống có đường và mở rộng công viên thể thao là giải pháp hiệu quả nhất.',
        modelEn: 'In my view, combining sugar taxes with wider access to public sports parks offers the most effective solution.',
        vocabHint: 'sugar taxes, public sports parks, effective solution',
        frameHint: 'In my view, combining [A] with [B] offers ...',
        keywords: ['sugar', 'tax', 'taxes', 'parks', 'sports', 'effective', 'solution', 'combining']
      },
      {
        id: 'e02_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Phân loại cà chua đỏ',
        productReward: 'canned_tomato',
        vi: 'Một mặt, tăng giá nước ngọt công nghiệp giúp người tiêu dùng cân nhắc lại thói quen ăn uống hằng ngày.',
        modelEn: 'On the one hand, raising prices on sugary beverages encourages consumers to reconsider their daily dietary habits.',
        vocabHint: 'sugary beverages, encourage consumers, dietary habits',
        frameHint: 'On the one hand, raising prices on ... encourages ...',
        keywords: ['prices', 'sugary', 'beverages', 'drinks', 'consumers', 'habits', 'daily', 'dietary']
      },
      {
        id: 'e02_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Nấu sốt cà chua đặc',
        productReward: 'canned_tomato',
        vi: 'Nguồn thu từ loại thuế này có thể được tái đầu tư trực tiếp vào các chiến dịch dinh dưỡng học đường.',
        modelEn: 'Revenue generated from this tax can be reinvested directly into nutrition education programmes at schools.',
        vocabHint: 'reinvested directly, nutrition education programmes',
        frameHint: 'Revenue from [this tax] can be reinvested into ...',
        keywords: ['revenue', 'tax', 'reinvested', 'nutrition', 'education', 'schools', 'programmes']
      },
      {
        id: 'e02_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Rót sốt vào lon thiếc',
        productReward: 'canned_tomato',
        vi: 'Mặt khác, cơ sở vật chất thể thao miễn phí khuyến khích người dân tập luyện thường xuyên sau giờ làm việc.',
        modelEn: 'On the other hand, free sports facilities motivate residents to exercise regularly after working hours.',
        vocabHint: 'free sports facilities, motivate residents, exercise regularly',
        frameHint: 'On the other hand, [facilities] motivate ... to ...',
        keywords: ['free', 'sports', 'facilities', 'motivate', 'residents', 'exercise', 'regularly']
      },
      {
        id: 'e02_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Dập nắp & dán nhãn lon',
        productReward: 'canned_tomato',
        vi: 'Khi sức khỏe cộng đồng cải thiện, chi phí điều trị tại các bệnh viện công cũng sẽ giảm rõ rệt.',
        modelEn: 'When community health improves, treatment expenses at public hospitals also decline significantly.',
        vocabHint: 'community health, treatment expenses, decline significantly',
        frameHint: 'When [A] improves, [B] also declines ...',
        keywords: ['community', 'health', 'improves', 'treatment', 'hospitals', 'decline', 'expenses']
      },
      {
        id: 'e02_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Đóng thùng hàng xuất xưởng',
        productReward: 'canned_tomato',
        vi: 'Tóm lại, phòng bệnh luôn tiết kiệm và bền vững hơn nhiều so với chữa bệnh về lâu dài.',
        modelEn: 'In conclusion, disease prevention is far more cost-effective and sustainable than curing illness in the long term.',
        vocabHint: 'disease prevention, cost-effective, sustainable',
        frameHint: 'In conclusion, [A] is far more ... than [B].',
        keywords: ['conclusion', 'prevention', 'disease', 'cost-effective', 'sustainable', 'long', 'term']
      },
      {
        id: 'e02_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Xưởng Lon Cà chua',
        productReward: 'canned_tomato',
        vi: 'Chính quyền và từng cá nhân cần phối hợp để nuôi dưỡng một xã hội năng động và khỏe mạnh.',
        modelEn: 'Authorities and individuals must cooperate to foster a more active and resilient society.',
        vocabHint: 'cooperate, foster, active and resilient society',
        frameHint: '[A] and [B] must cooperate to foster ...',
        keywords: ['authorities', 'individuals', 'cooperate', 'active', 'healthy', 'society', 'foster']
      }
    ]
  },

  // ---------- LEVEL 3: Environment -> bakery_factory ----------
  {
    id: 'z1_e03_environment',
    zoneId: 'zone_1',
    level: 3,
    order: 3,
    topic: 'Environment',
    title: 'Bài 3: Năng lượng Sạch & Bảo vệ Môi trường (Tiệm Bánh Mì)',
    shortTitle: 'Lv.3 · Môi trường',
    unlockCost: 55,
    rewardType: 'factory',
    buildingId: 'bakery_factory',
    seedId: 'wheat',
    productReward: 'bread',
    deliverRewardCoins: 60,
    sentences: [
      {
        id: 'e03_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo hạt lúa mì vàng',
        productReward: 'wheat',
        vi: 'Biến đổi khí hậu buộc các quốc gia phải chuyển dịch nhanh hơn sang các nguồn năng lượng tái tạo.',
        modelEn: 'Climate change compels nations to transition more rapidly toward renewable sources of energy.',
        vocabHint: 'compel nations, transition rapidly, renewable sources of energy',
        frameHint: 'Climate change compels ... to transition toward ...',
        keywords: ['climate', 'change', 'nations', 'transition', 'renewable', 'energy', 'rapidly']
      },
      {
        id: 'e03_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Tưới đồng lúa mì',
        productReward: 'wheat',
        vi: 'Mặc dù chi phí đầu tư ban đầu khá cao, năng lượng sạch là lựa chọn duy nhất cho tương lai bền vững.',
        modelEn: 'Although initial installation costs are considerable, clean energy remains the only viable path to sustainability.',
        vocabHint: 'initial installation costs, viable path, sustainability',
        frameHint: 'Although [A], clean energy remains ...',
        keywords: ['although', 'initial', 'costs', 'clean', 'energy', 'sustainable', 'sustainability', 'viable']
      },
      {
        id: 'e03_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Gặt lúa mì vào cối xay',
        productReward: 'bread',
        vi: 'Trước hết, điện mặt trời và điện gió không thải khí nhà kính trong quá trình vận hành.',
        modelEn: 'First of all, solar and wind power emit zero greenhouse gases during daily electricity generation.',
        vocabHint: 'solar and wind power, emit zero greenhouse gases',
        frameHint: 'First of all, [A] and [B] emit ... during ...',
        keywords: ['solar', 'wind', 'power', 'greenhouse', 'gases', 'emit', 'electricity']
      },
      {
        id: 'e03_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Xay bột mì mịn trắng',
        productReward: 'bread',
        vi: 'Nhờ vậy, chất lượng không khí tại các khu công nghiệp được cải thiện rõ rệt cho cư dân xung quanh.',
        modelEn: 'As a result, air quality around industrial zones improves markedly for nearby residents.',
        vocabHint: 'air quality, industrial zones, improve markedly',
        frameHint: 'As a result, air quality ... improves ...',
        keywords: ['result', 'air', 'quality', 'industrial', 'zones', 'improves', 'residents']
      },
      {
        id: 'e03_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Nhào bột & ủ men nở',
        productReward: 'bread',
        vi: 'Thêm vào đó, lĩnh vực công nghệ xanh tạo ra hàng triệu việc làm kỹ thuật ổn định cho người lao động.',
        modelEn: 'Furthermore, the green technology sector creates millions of stable technical jobs for modern workers.',
        vocabHint: 'green technology sector, stable technical jobs',
        frameHint: 'Furthermore, [sector] creates ... for ...',
        keywords: ['furthermore', 'green', 'technology', 'creates', 'millions', 'jobs', 'workers']
      },
      {
        id: 'e03_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Nướng bánh mì vàng giòn',
        productReward: 'bread',
        vi: 'Các nước đầu tư sớm vào pin lưu trữ cũng sẽ giảm sự phụ thuộc vào nhiên liệu hóa thạch nhập khẩu.',
        modelEn: 'Countries that invest early in battery storage also reduce their reliance on imported fossil fuels.',
        vocabHint: 'battery storage, reliance on, imported fossil fuels',
        frameHint: 'Countries that invest in ... also reduce reliance on ...',
        keywords: ['countries', 'invest', 'battery', 'storage', 'reduce', 'reliance', 'fossil', 'fuels']
      },
      {
        id: 'e03_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Xếp bánh vào giỏ giao hàng',
        productReward: 'bread',
        vi: 'Tóm lại, đầu tư năng lượng tái tạo mang lại cả lợi ích môi trường lẫn an ninh kinh tế lâu dài.',
        modelEn: 'In conclusion, investing in renewable energy delivers both environmental protection and lasting economic security.',
        vocabHint: 'environmental protection, lasting economic security',
        frameHint: 'In conclusion, investing in ... delivers both ... and ...',
        keywords: ['conclusion', 'investing', 'renewable', 'energy', 'environmental', 'economic', 'security']
      },
      {
        id: 'e03_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Tiệm Bánh Mì',
        productReward: 'bread',
        vi: 'Mỗi quốc gia cần lộ trình trợ giá rõ ràng để đẩy nhanh quá trình chuyển đổi xanh này.',
        modelEn: 'Every nation needs clear subsidy roadmaps to accelerate this green transition successfully.',
        vocabHint: 'subsidy roadmaps, accelerate, green transition',
        frameHint: 'Every nation needs ... to accelerate ...',
        keywords: ['nation', 'subsidy', 'clear', 'accelerate', 'green', 'transition', 'needs']
      }
    ]
  },

  // ---------- LEVEL 4: Technology -> dairy_factory ----------
  {
    id: 'z1_e04_technology',
    zoneId: 'zone_1',
    level: 4,
    order: 4,
    topic: 'Technology',
    title: 'Bài 4: Trí tuệ Nhân tạo & Giáo dục (Xưởng Phô mai)',
    shortTitle: 'Lv.4 · Công nghệ',
    unlockCost: 80,
    rewardType: 'factory',
    buildingId: 'dairy_factory',
    seedId: 'wheat',
    productReward: 'cheese',
    deliverRewardCoins: 75,
    sentences: [
      {
        id: 'e04_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Mua cỏ tươi cho bò sữa',
        productReward: 'milk',
        vi: 'Trí tuệ nhân tạo đang thay đổi căn bản cách học sinh tiếp cận kiến thức trên toàn thế giới.',
        modelEn: 'Artificial intelligence is fundamentally transforming how students access knowledge across the globe.',
        vocabHint: 'fundamentally transform, access knowledge, across the globe',
        frameHint: 'Artificial intelligence is transforming how ...',
        keywords: ['artificial', 'intelligence', 'transforming', 'students', 'knowledge', 'access', 'globe']
      },
      {
        id: 'e04_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Cho đàn bò sữa ăn cỏ',
        productReward: 'milk',
        vi: 'Công nghệ này nên đóng vai trò trợ giảng thông minh thay vì thay thế hoàn toàn giáo viên trên lớp.',
        modelEn: 'This technology should serve as an intelligent teaching assistant rather than completely replacing classroom teachers.',
        vocabHint: 'intelligent teaching assistant, rather than replacing',
        frameHint: 'This technology should serve as ... rather than ...',
        keywords: ['technology', 'assistant', 'teaching', 'rather', 'replacing', 'teachers', 'classroom']
      },
      {
        id: 'e04_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Vắt sữa bò buổi sáng',
        productReward: 'cheese',
        vi: 'Trước hết, phần mềm học tập thông minh có thể cá nhân hóa bài tập theo tốc độ của từng em.',
        modelEn: 'Firstly, adaptive learning software can personalize exercises to match each learner’s individual pace.',
        vocabHint: 'adaptive learning software, personalize exercises, individual pace',
        frameHint: 'Firstly, [software] can personalize ... to match ...',
        keywords: ['firstly', 'adaptive', 'learning', 'software', 'personalize', 'exercises', 'pace']
      },
      {
        id: 'e04_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Thanh trùng sữa tươi',
        productReward: 'cheese',
        vi: 'Học sinh cũng nhận được phản hồi tức thì về lỗi ngữ pháp để tự sửa ngay lập tức.',
        modelEn: 'Students also receive instant feedback on grammar errors, allowing them to self-correct immediately.',
        vocabHint: 'instant feedback, grammar errors, self-correct immediately',
        frameHint: 'Students also receive instant feedback on ..., allowing ...',
        keywords: ['students', 'instant', 'feedback', 'grammar', 'errors', 'correct', 'immediately']
      },
      {
        id: 'e04_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Ép sữa thành khuôn phô mai',
        productReward: 'cheese',
        vi: 'Tuy nhiên, chỉ giáo viên thực sự mới nuôi dưỡng được sự đồng cảm và tư duy phản biện cho học trò.',
        modelEn: 'However, only human teachers can nurture emotional empathy and critical thinking in young learners.',
        vocabHint: 'human teachers, nurture emotional empathy, critical thinking',
        frameHint: 'However, only human teachers can nurture ...',
        keywords: ['however', 'human', 'teachers', 'empathy', 'critical', 'thinking', 'learners']
      },
      {
        id: 'e04_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Ủ phô mai vàng thơm',
        productReward: 'cheese',
        vi: 'Nếu lạm dụng máy móc quá mức, trẻ em dễ đánh mất kỹ năng giao tiếp và làm việc nhóm.',
        modelEn: 'Over-reliance on machines can cause children to lose essential communication and teamwork skills.',
        vocabHint: 'over-reliance on machines, communication and teamwork skills',
        frameHint: 'Over-reliance on [A] can cause ... to lose ...',
        keywords: ['reliance', 'machines', 'children', 'lose', 'communication', 'teamwork', 'skills']
      },
      {
        id: 'e04_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Đóng hộp phô mai giao hàng',
        productReward: 'cheese',
        vi: 'Tóm lại, mô hình kết hợp hài hòa giữa công nghệ và giáo viên mang lại hiệu quả giáo dục cao nhất.',
        modelEn: 'In conclusion, a balanced blend of technology and human guidance yields the strongest educational outcomes.',
        vocabHint: 'balanced blend, human guidance, educational outcomes',
        frameHint: 'In conclusion, a balanced blend of ... yields ...',
        keywords: ['conclusion', 'balanced', 'technology', 'human', 'guidance', 'educational', 'outcomes']
      },
      {
        id: 'e04_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Xưởng Bơ Sữa',
        productReward: 'cheese',
        vi: 'Nhà trường cần đào tạo giáo viên sử dụng AI an toàn để phục vụ tốt nhất cho học sinh.',
        modelEn: 'Schools should train educators to integrate AI responsibly so that every student truly benefits.',
        vocabHint: 'train educators, integrate AI responsibly',
        frameHint: 'Schools should train ... to integrate ... responsibly.',
        keywords: ['schools', 'train', 'educators', 'integrate', 'responsibly', 'student', 'benefits']
      }
    ]
  },

  // ---------- LEVEL 5: Work & Career -> fries_factory ----------
  {
    id: 'z1_e05_work',
    zoneId: 'zone_1',
    level: 5,
    order: 5,
    topic: 'Work & Career',
    title: 'Bài 5: Làm việc Từ xa & Cân bằng Cuộc sống (Tiệm Khoai Tây)',
    shortTitle: 'Lv.5 · Công việc',
    unlockCost: 105,
    rewardType: 'factory',
    buildingId: 'fries_factory',
    seedId: 'potato',
    productReward: 'fries',
    deliverRewardCoins: 90,
    sentences: [
      {
        id: 'e05_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo củ giống khoai tây',
        productReward: 'potato',
        vi: 'Làm việc từ xa đang trở thành xu hướng phổ biến tại nhiều doanh nghiệp hiện đại trên toàn cầu.',
        modelEn: 'Remote working has become a widespread trend among modern businesses across the world.',
        vocabHint: 'remote working, widespread trend, modern businesses',
        frameHint: 'Remote working has become ... among ...',
        keywords: ['remote', 'working', 'trend', 'modern', 'businesses', 'widespread', 'world']
      },
      {
        id: 'e05_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Vun luống khoai tươi',
        productReward: 'potato',
        vi: 'Mặc dù mô hình này giúp tiết kiệm đáng kể thời gian đi lại, nó cũng đặt ra thách thức về gắn kết đội ngũ.',
        modelEn: 'Although this arrangement saves significant commuting time, it also poses challenges for team cohesion.',
        vocabHint: 'commuting time, pose challenges, team cohesion',
        frameHint: 'Although [A] saves ..., it also poses challenges for ...',
        keywords: ['although', 'saves', 'commuting', 'time', 'challenges', 'team', 'cohesion']
      },
      {
        id: 'e05_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Thu hoạch củ khoai tròn',
        productReward: 'fries',
        vi: 'Một mặt, nhân viên có thể linh hoạt sắp xếp lịch trình để chăm sóc gia đình và sức khỏe cá nhân.',
        modelEn: 'On the one hand, employees enjoy flexible schedules to look after their families and personal wellbeing.',
        vocabHint: 'flexible schedules, look after, personal wellbeing',
        frameHint: 'On the one hand, employees enjoy ... to ...',
        keywords: ['employees', 'flexible', 'schedules', 'families', 'personal', 'wellbeing']
      },
      {
        id: 'e05_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Gọt vỏ & thái sợi khoai',
        productReward: 'fries',
        vi: 'Công ty đồng thời cắt giảm được chi phí thuê văn phòng lớn và thu hút nhân tài ở nhiều vùng khác.',
        modelEn: 'Companies simultaneously cut hefty office rental expenses and recruit skilled talent from broader regions.',
        vocabHint: 'hefty office rental expenses, recruit skilled talent',
        frameHint: 'Companies simultaneously cut ... and recruit ...',
        keywords: ['companies', 'office', 'expenses', 'rental', 'recruit', 'talent', 'regions']
      },
      {
        id: 'e05_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Chiên khoai tây vàng giòn',
        productReward: 'fries',
        vi: 'Mặt khác, giao tiếp qua màn hình đôi khi gây hiểu lầm và làm chậm quá trình sáng tạo ý tưởng.',
        modelEn: 'On the other hand, screen-based communication sometimes causes misunderstandings and slows down creative brainstorming.',
        vocabHint: 'screen-based communication, misunderstandings, creative brainstorming',
        frameHint: 'On the other hand, [A] causes ... and slows down ...',
        keywords: ['communication', 'screen', 'misunderstandings', 'slows', 'creative', 'brainstorming']
      },
      {
        id: 'e05_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Rắc muối & đóng hộp nóng',
        productReward: 'fries',
        vi: 'Nhiều nhân viên trẻ cũng cảm thấy cô lập khi thiếu sự hướng dẫn trực tiếp từ người quản lý.',
        modelEn: 'Many young employees also feel isolated without face-to-face mentoring from experienced managers.',
        vocabHint: 'feel isolated, face-to-face mentoring, experienced managers',
        frameHint: 'Many young employees feel ... without ...',
        keywords: ['young', 'employees', 'isolated', 'face-to-face', 'mentoring', 'managers']
      },
      {
        id: 'e05_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Đóng gói túi đồ ăn nhanh',
        productReward: 'fries',
        vi: 'Tóm lại, mô hình làm việc kết hợp vài ngày tại văn phòng là giải pháp tối ưu cho cả hai phía.',
        modelEn: 'In conclusion, a hybrid model with several office days per week offers the optimal balance for both sides.',
        vocabHint: 'hybrid model, optimal balance, both sides',
        frameHint: 'In conclusion, a hybrid model offers ... for both sides.',
        keywords: ['conclusion', 'hybrid', 'model', 'office', 'optimal', 'balance', 'sides']
      },
      {
        id: 'e05_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Tiệm Khoai Tây Chiên',
        productReward: 'fries',
        vi: 'Doanh nghiệp cần thiết lập ranh giới giờ làm rõ ràng để tránh tình trạng kiệt sức kéo dài.',
        modelEn: 'Organisations must establish clear working-hour boundaries to prevent long-term employee burnout.',
        vocabHint: 'working-hour boundaries, prevent burnout',
        frameHint: 'Organisations must establish ... to prevent ...',
        keywords: ['organisations', 'clear', 'boundaries', 'prevent', 'burnout', 'working', 'employee']
      }
    ]
  },

  // ---------- LEVEL 6: Society & Family -> candy_factory ----------
  {
    id: 'z1_e06_society',
    zoneId: 'zone_1',
    level: 6,
    order: 6,
    topic: 'Society & Family',
    title: 'Bài 6: Khoảng cách Thế hệ & Gia đình (Xưởng Đường & Kẹo Ngọt)',
    shortTitle: 'Lv.6 · Xã hội',
    unlockCost: 130,
    rewardType: 'factory',
    buildingId: 'candy_factory',
    seedId: 'sugarcane',
    productReward: 'candy',
    deliverRewardCoins: 110,
    sentences: [
      {
        id: 'e06_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Trồng hàng mía xanh ngọt',
        productReward: 'sugarcane',
        vi: 'Tại nhiều quốc gia đang phát triển, số lượng gia đình hạt nhân ngày càng tăng nhanh thay vì sống chung nhiều thế hệ.',
        modelEn: 'In many developing countries, nuclear families are increasingly replacing traditional multi-generational households.',
        vocabHint: 'nuclear families, multi-generational households',
        frameHint: 'In many countries, [A] are increasingly replacing [B].',
        keywords: ['developing', 'countries', 'nuclear', 'families', 'multi-generational', 'households', 'traditional']
      },
      {
        id: 'e06_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Chăm sóc vườn mía đường',
        productReward: 'sugarcane',
        vi: 'Xu hướng này mang lại sự tự do cho người trẻ nhưng cũng làm yếu đi sự chăm sóc giữa các thế hệ.',
        modelEn: 'This trend grants greater independence to young adults yet weakens mutual care across generations.',
        vocabHint: 'greater independence, mutual care, across generations',
        frameHint: 'This trend grants ... yet weakens ...',
        keywords: ['trend', 'independence', 'young', 'weakens', 'care', 'generations', 'mutual']
      },
      {
        id: 'e06_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Chặt mía đưa vào máy ép',
        productReward: 'candy',
        vi: 'Trước hết, việc ra ở riêng giúp các cặp vợ chồng chủ động trong cách nuôi dạy con cái.',
        modelEn: 'Firstly, living separately allows young couples greater autonomy when raising their children.',
        vocabHint: 'living separately, greater autonomy, raising children',
        frameHint: 'Firstly, living separately allows ... greater autonomy.',
        keywords: ['firstly', 'separately', 'couples', 'autonomy', 'raising', 'children', 'living']
      },
      {
        id: 'e06_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Lọc mật mía tinh khiết',
        productReward: 'candy',
        vi: 'Nó đồng thời giảm bớt những xung đột hằng ngày do khác biệt lối sống giữa cha mẹ và con cái.',
        modelEn: 'It also minimizes daily conflicts caused by differing lifestyles between parents and adult children.',
        vocabHint: 'minimize daily conflicts, differing lifestyles',
        frameHint: 'It also minimizes ... caused by ...',
        keywords: ['minimizes', 'conflicts', 'daily', 'lifestyles', 'parents', 'children', 'differing']
      },
      {
        id: 'e06_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Cô đặc đường & đổ khuôn kẹo',
        productReward: 'candy',
        vi: 'Tuy vậy, người lớn tuổi thường cảm thấy cô đơn khi sống xa con cháu trong thời gian dài.',
        modelEn: 'Nevertheless, elderly people frequently experience loneliness when living far from their children for long periods.',
        vocabHint: 'elderly people, experience loneliness, long periods',
        frameHint: 'Nevertheless, elderly people experience ... when ...',
        keywords: ['nevertheless', 'elderly', 'loneliness', 'living', 'far', 'children', 'periods']
      },
      {
        id: 'e06_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Đóng lọ kẹo ngọt sắc màu',
        productReward: 'candy',
        vi: 'Gia đình trẻ cũng mất đi nguồn hỗ trợ quý giá về kinh nghiệm và trông nom trẻ nhỏ.',
        modelEn: 'Young families likewise lose valuable support with childcare and practical life wisdom.',
        vocabHint: 'valuable support, childcare, practical life wisdom',
        frameHint: 'Young families lose valuable support with ...',
        keywords: ['young', 'families', 'lose', 'support', 'childcare', 'wisdom', 'valuable']
      },
      {
        id: 'e06_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Gói hộp kẹo lên xe giao',
        productReward: 'candy',
        vi: 'Tóm lại, sống riêng không có nghĩa là đứt gãy tình cảm nếu các thành viên biết duy trì kết nối đều đặn.',
        modelEn: 'In conclusion, living apart does not erode family bonds provided members maintain regular contact.',
        vocabHint: 'erode family bonds, maintain regular contact',
        frameHint: 'In conclusion, living apart does not ... provided ...',
        keywords: ['conclusion', 'apart', 'family', 'bonds', 'maintain', 'regular', 'contact']
      },
      {
        id: 'e06_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Xưởng Kẹo Ngọt',
        productReward: 'candy',
        vi: 'Những bữa cơm cuối tuần và cuộc gọi hỏi thăm thường xuyên vẫn giữ cho mái ấm luôn trọn vẹn.',
        modelEn: 'Weekend dinners and frequent phone calls remain essential for keeping family ties genuinely strong.',
        vocabHint: 'weekend dinners, family ties, genuinely strong',
        frameHint: '[A] and [B] remain essential for keeping ... strong.',
        keywords: ['weekend', 'dinners', 'calls', 'family', 'ties', 'strong', 'essential']
      }
    ]
  },

  // ---------- LEVEL 7: Culture & Media -> tailor_factory ----------
  {
    id: 'z1_e07_culture',
    zoneId: 'zone_1',
    level: 7,
    order: 7,
    topic: 'Culture & Media',
    title: 'Bài 7: Bảo tồn Văn hóa & Truyền thông (Xưởng Dệt May)',
    shortTitle: 'Lv.7 · Văn hóa',
    unlockCost: 155,
    rewardType: 'factory',
    buildingId: 'tailor_factory',
    seedId: 'cotton',
    productReward: 'outfit_cloth',
    deliverRewardCoins: 130,
    sentences: [
      {
        id: 'e07_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo hạt bông vải mịn',
        productReward: 'cotton',
        vi: 'Sự bùng nổ của mạng xã hội vừa mở rộng cơ hội quảng bá văn hóa vừa đe dọa các truyền thống địa phương.',
        modelEn: 'The rapid rise of social media both promotes cultural heritage and threatens local traditions.',
        vocabHint: 'rapid rise, cultural heritage, threaten local traditions',
        frameHint: 'The rise of [A] both promotes ... and threatens ...',
        keywords: ['social', 'media', 'promotes', 'cultural', 'heritage', 'threatens', 'traditions', 'local']
      },
      {
        id: 'e07_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Chăm đàn cừu lấy len',
        productReward: 'wool',
        vi: 'Tôi cho rằng giới trẻ có thể tận dụng công nghệ số để làm mới và gìn giữ bản sắc dân tộc.',
        modelEn: 'I believe young generations can harness digital platforms to revitalize and preserve their national identity.',
        vocabHint: 'harness digital platforms, revitalize, national identity',
        frameHint: 'I believe young generations can harness ... to preserve ...',
        keywords: ['young', 'digital', 'platforms', 'preserve', 'national', 'identity', 'revitalize']
      },
      {
        id: 'e07_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Thu hoạch bông & len cừu',
        productReward: 'outfit_cloth',
        vi: 'Trên thực tế, các video ngắn giúp ẩm thực và trang phục truyền thống chạm tới hàng triệu khán giả quốc tế.',
        modelEn: 'In practice, short videos help traditional cuisine and costumes reach millions of international viewers.',
        vocabHint: 'traditional cuisine, costumes, international viewers',
        frameHint: 'Short videos help [A] and [B] reach ...',
        keywords: ['short', 'videos', 'traditional', 'cuisine', 'costumes', 'millions', 'international']
      },
      {
        id: 'e07_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Kéo sợi vải tự nhiên',
        productReward: 'outfit_cloth',
        vi: 'Nhiều nghệ nhân làng nghề nhờ vậy bán được sản phẩm thủ công trực tiếp mà không qua trung gian.',
        modelEn: 'Many village artisans can therefore sell handcrafted goods directly without relying on middlemen.',
        vocabHint: 'village artisans, handcrafted goods, middlemen',
        frameHint: 'Many artisans can therefore sell ... without ...',
        keywords: ['artisans', 'village', 'sell', 'handcrafted', 'goods', 'directly', 'middlemen']
      },
      {
        id: 'e07_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Dệt vải trên khung cửi',
        productReward: 'outfit_cloth',
        vi: 'Tuy nhiên, xu hướng đồng hóa thị hiếu toàn cầu dễ khiến các phong tục nhỏ lẻ bị lãng quên.',
        modelEn: 'However, global cultural homogenization can easily push smaller regional customs toward extinction.',
        vocabHint: 'cultural homogenization, regional customs, toward extinction',
        frameHint: 'However, [A] can push [B] toward extinction.',
        keywords: ['however', 'global', 'cultural', 'homogenization', 'customs', 'extinction', 'regional']
      },
      {
        id: 'e07_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'May trang phục pastel mới',
        productReward: 'outfit_cloth',
        vi: 'Nội dung chạy theo lượt xem cũng có nguy cơ bóp méo ý nghĩa sâu xa của các lễ hội cổ truyền.',
        modelEn: 'View-driven content also risks distorting the deeper meaning behind ancient festivals and rituals.',
        vocabHint: 'view-driven content, distort, ancient festivals and rituals',
        frameHint: 'View-driven content also risks distorting ...',
        keywords: ['content', 'risks', 'distorting', 'meaning', 'ancient', 'festivals', 'rituals']
      },
      {
        id: 'e07_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Xếp cuộn vải lên xe giao',
        productReward: 'outfit_cloth',
        vi: 'Tóm lại, giáo dục văn hóa kết hợp sáng tạo nội dung có trách nhiệm sẽ bảo vệ tốt di sản cộng đồng.',
        modelEn: 'In conclusion, cultural education paired with responsible content creation safeguards community heritage effectively.',
        vocabHint: 'paired with, responsible content creation, safeguard heritage',
        frameHint: 'In conclusion, [A] paired with [B] safeguards ...',
        keywords: ['conclusion', 'cultural', 'education', 'responsible', 'content', 'heritage', 'safeguards']
      },
      {
        id: 'e07_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Xưởng Dệt May',
        productReward: 'outfit_cloth',
        vi: 'Một xã hội hiện đại chỉ thực sự giàu có khi vẫn nâng niu những câu chuyện cội nguồn của mình.',
        modelEn: 'A modern society is truly rich only when it continues to cherish the stories of its roots.',
        vocabHint: 'truly rich, cherish, stories of its roots',
        frameHint: 'A modern society is rich only when it cherishes ...',
        keywords: ['modern', 'society', 'rich', 'cherish', 'stories', 'roots']
      }
    ]
  },

  // ---------- LEVEL 8: Transport -> res_milo ----------
  {
    id: 'z1_e08_transport',
    zoneId: 'zone_1',
    level: 8,
    order: 8,
    topic: 'Transport',
    title: 'Bài 8: Giao thông Công cộng (Cư dân #1: Mèo Milo)',
    shortTitle: 'Lv.8 · Giao thông',
    unlockCost: 180,
    rewardType: 'resident',
    buildingId: 'res_milo',
    seedId: 'tomato',
    productReward: 'tomato_juice',
    deliverRewardCoins: 150,
    sentences: [
      {
        id: 'e08_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo vườn hoa trước nhà Milo',
        productReward: 'tomato',
        vi: 'Ùn tắc giao thông giờ cao điểm gây lãng phí thời gian và gia tăng ô nhiễm nghiêm trọng ở đô thị.',
        modelEn: 'Rush-hour traffic congestion wastes valuable time and severely worsens urban air pollution.',
        vocabHint: 'traffic congestion, severely worsen, urban air pollution',
        frameHint: 'Rush-hour congestion wastes ... and worsens ...',
        keywords: ['traffic', 'congestion', 'wastes', 'time', 'urban', 'air', 'pollution']
      },
      {
        id: 'e08_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Mở lối thư từ cho Milo',
        productReward: 'wheat',
        vi: 'Đầu tư đồng bộ vào tàu điện và xe buýt điện là giải pháp bền vững nhất hiện nay.',
        modelEn: 'Investing comprehensively in electric buses and rail networks offers the most sustainable solution today.',
        vocabHint: 'invest comprehensively, electric buses, rail networks',
        frameHint: 'Investing in [A] and [B] offers the most sustainable ...',
        keywords: ['investing', 'electric', 'buses', 'rail', 'networks', 'sustainable', 'solution']
      },
      {
        id: 'e08_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Xây mái nhà xanh cho Milo',
        productReward: 'tomato_juice',
        vi: 'Khi phương tiện công cộng đúng giờ và giá rẻ, người dân sẵn sàng để xe máy và ô tô ở nhà.',
        modelEn: 'When public transit is punctual and affordable, commuters willingly leave private vehicles at home.',
        vocabHint: 'public transit, punctual and affordable, private vehicles',
        frameHint: 'When [A] is punctual and affordable, commuters leave ...',
        keywords: ['public', 'transit', 'punctual', 'affordable', 'commuters', 'private', 'vehicles']
      },
      {
        id: 'e08_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Sơn hộp thư bưu điện',
        productReward: 'canned_tomato',
        vi: 'Điều này giúp giải phóng diện tích mặt đường và giảm hẳn căng thẳng cho người đi làm mỗi sáng.',
        modelEn: 'This frees up road space and significantly lowers daily stress for morning commuters.',
        vocabHint: 'free up road space, daily stress, morning commuters',
        frameHint: 'This frees up ... and lowers ... for commuters.',
        keywords: ['road', 'space', 'lowers', 'stress', 'daily', 'commuters', 'frees']
      },
      {
        id: 'e08_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Chuẩn bị xe đạp giao thư',
        productReward: 'bread',
        vi: 'Bên cạnh đó, mở rộng làn đường xe đạp an toàn khuyến khích lối di chuyển lành mạnh trong nội đô.',
        modelEn: 'In addition, expanding safe cycling lanes encourages healthier short-distance travel within city centres.',
        vocabHint: 'safe cycling lanes, short-distance travel, city centres',
        frameHint: 'In addition, expanding [A] encourages ... within ...',
        keywords: ['cycling', 'lanes', 'safe', 'encourages', 'travel', 'city', 'centres']
      },
      {
        id: 'e08_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Đặt bảng chỉ đường mới',
        productReward: 'cheese',
        vi: 'Thu phí ô tô vào trung tâm giờ cao điểm cũng tạo nguồn vốn quay lại nâng cấp hạ tầng giao thông.',
        modelEn: 'Charging congestion fees in peak hours also funds continuous upgrades to transport infrastructure.',
        vocabHint: 'congestion fees, peak hours, transport infrastructure',
        frameHint: 'Charging [fees] also funds upgrades to ...',
        keywords: ['congestion', 'fees', 'peak', 'hours', 'funds', 'upgrades', 'infrastructure']
      },
      {
        id: 'e08_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Trao túi thư cho Mèo Milo',
        productReward: 'fries',
        vi: 'Tóm lại, một thành phố đáng sống luôn ưu tiên di chuyển công cộng thay vì phương tiện cá nhân.',
        modelEn: 'In conclusion, a liveable city always prioritizes public mobility over excessive private car ownership.',
        vocabHint: 'liveable city, public mobility, private car ownership',
        frameHint: 'In conclusion, a liveable city prioritizes ... over ...',
        keywords: ['conclusion', 'liveable', 'city', 'prioritizes', 'public', 'mobility', 'car']
      },
      {
        id: 'e08_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Chào đón Mèo Milo về thị trấn',
        productReward: 'outfit_cloth',
        vi: 'Cư dân sẽ nhanh chóng ủng hộ chính sách nếu mạng lưới kết nối thuận tiện tới từng khu phố.',
        modelEn: 'Residents will eagerly embrace these policies once networks conveniently connect every neighbourhood.',
        vocabHint: 'eagerly embrace, conveniently connect, neighbourhood',
        frameHint: 'Residents will embrace ... once networks connect ...',
        keywords: ['residents', 'embrace', 'policies', 'networks', 'connect', 'neighbourhood']
      }
    ]
  },

  // ---------- LEVEL 9: Tourism -> res_pip ----------
  {
    id: 'z1_e09_tourism',
    zoneId: 'zone_1',
    level: 9,
    order: 9,
    topic: 'Tourism',
    title: 'Bài 9: Du lịch Bền vững (Cư dân #2: Bếp Trưởng Pip)',
    shortTitle: 'Lv.9 · Du lịch',
    unlockCost: 205,
    rewardType: 'resident',
    buildingId: 'res_pip',
    seedId: 'potato',
    productReward: 'fries',
    deliverRewardCoins: 170,
    sentences: [
      {
        id: 'e09_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Trồng thảo mộc quanh bếp Pip',
        productReward: 'potato',
        vi: 'Du lịch quốc tế đem lại nguồn thu ngoại tệ lớn nhưng cũng gây sức ép nặng nề lên môi trường địa phương.',
        modelEn: 'International tourism brings substantial foreign revenue yet places heavy pressure on local ecosystems.',
        vocabHint: 'foreign revenue, heavy pressure, local ecosystems',
        frameHint: 'International tourism brings ... yet places pressure on ...',
        keywords: ['international', 'tourism', 'revenue', 'pressure', 'local', 'ecosystems', 'substantial']
      },
      {
        id: 'e09_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Chuẩn bị thực đơn đặc sản',
        productReward: 'tomato',
        vi: 'Do đó, các điểm đến nổi tiếng cần chuyển hướng mạnh mẽ sang mô hình du lịch sinh thái có kiểm soát.',
        modelEn: 'Therefore, popular destinations must shift decisively toward well-regulated ecotourism models.',
        vocabHint: 'popular destinations, shift decisively, ecotourism models',
        frameHint: 'Therefore, destinations must shift toward ...',
        keywords: ['destinations', 'shift', 'ecotourism', 'models', 'regulated', 'popular']
      },
      {
        id: 'e09_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Dựng mái ngói đỏ nhà Chef Pip',
        productReward: 'tomato_juice',
        vi: 'Về kinh tế, khách du lịch tạo công ăn việc làm trực tiếp cho khách sạn, nhà hàng và hướng dẫn viên.',
        modelEn: 'Economically, visitors generate direct employment across hotels, restaurants, and local guide services.',
        vocabHint: 'generate direct employment, local guide services',
        frameHint: 'Economically, visitors generate ... across ...',
        keywords: ['visitors', 'employment', 'hotels', 'restaurants', 'guide', 'services', 'economically']
      },
      {
        id: 'e09_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Trang trí bảng hiệu quán ăn',
        productReward: 'cheese',
        vi: 'Thuế du lịch còn giúp địa phương có kinh phí tu bổ di tích lịch sử và đường giao thông.',
        modelEn: 'Tourism taxes also provide local councils with funds to restore historic monuments and roads.',
        vocabHint: 'tourism taxes, local councils, restore historic monuments',
        frameHint: 'Tourism taxes provide ... with funds to restore ...',
        keywords: ['tourism', 'taxes', 'councils', 'funds', 'restore', 'historic', 'monuments']
      },
      {
        id: 'e09_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Sắm lò nướng ngoài trời',
        productReward: 'bread',
        vi: 'Tuy nhiên, du lịch ồ ạt gây ra tình trạng rác thải nhựa và đẩy giá sinh hoạt tăng vọt.',
        modelEn: 'However, mass tourism triggers widespread plastic waste and drives up everyday living costs.',
        vocabHint: 'mass tourism, plastic waste, everyday living costs',
        frameHint: 'However, mass tourism triggers ... and drives up ...',
        keywords: ['mass', 'tourism', 'plastic', 'waste', 'drives', 'living', 'costs']
      },
      {
        id: 'e09_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Kiểm tra nguồn nguyên liệu sạch',
        productReward: 'candy',
        vi: 'Việc giới hạn số lượt khách mỗi ngày ở khu bảo tồn giúp thiên nhiên kịp thời phục hồi.',
        modelEn: 'Capping daily visitor numbers inside nature reserves allows fragile habitats sufficient time to recover.',
        vocabHint: 'cap daily visitor numbers, fragile habitats, recover',
        frameHint: 'Capping [A] allows [B] time to recover.',
        keywords: ['capping', 'visitor', 'numbers', 'reserves', 'fragile', 'habitats', 'recover']
      },
      {
        id: 'e09_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Dọn bàn tiệc đón khách',
        productReward: 'fries',
        vi: 'Tóm lại, phát triển du lịch phải đi đôi với bảo vệ tài nguyên và tôn trọng cộng đồng bản địa.',
        modelEn: 'In conclusion, tourism growth must go hand in hand with conservation and respect for host communities.',
        vocabHint: 'go hand in hand with, conservation, host communities',
        frameHint: 'In conclusion, [A] must go hand in hand with [B].',
        keywords: ['conclusion', 'tourism', 'conservation', 'respect', 'communities', 'host']
      },
      {
        id: 'e09_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Chào đón Chef Pip về thị trấn',
        productReward: 'outfit_cloth',
        vi: 'Chỉ khi cân bằng hai yếu tố này, ngành du lịch mới thịnh vượng bền vững cho thế hệ sau.',
        modelEn: 'Only by balancing both priorities can tourism prosper sustainably for future generations.',
        vocabHint: 'balancing both priorities, prosper sustainably',
        frameHint: 'Only by balancing ... can [industry] prosper ...',
        keywords: ['balancing', 'priorities', 'tourism', 'prosper', 'sustainably', 'future', 'generations']
      }
    ]
  },

  // ---------- LEVEL 10: Urbanization -> res_bina ----------
  {
    id: 'z1_e10_urbanization',
    zoneId: 'zone_1',
    level: 10,
    order: 10,
    topic: 'Urbanization',
    title: 'Bài 10: Đô thị hóa & Không gian Xanh (Cư dân #3: Bina)',
    shortTitle: 'Lv.10 · Đô thị hóa',
    unlockCost: 230,
    rewardType: 'resident',
    buildingId: 'res_bina',
    seedId: 'sugarcane',
    productReward: 'candy',
    deliverRewardCoins: 195,
    sentences: [
      {
        id: 'e10_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo cỏ xanh quảng trường',
        productReward: 'sugarcane',
        vi: 'Tốc độ đô thị hóa nhanh chóng đang thu hẹp đáng kể mảng xanh tại nhiều thành phố châu Á.',
        modelEn: 'Rapid urbanisation is dramatically shrinking green spaces across many Asian cities.',
        vocabHint: 'rapid urbanisation, dramatically shrink, green spaces',
        frameHint: 'Rapid urbanisation is shrinking ... across ...',
        keywords: ['rapid', 'urbanisation', 'shrinking', 'green', 'spaces', 'asian', 'cities']
      },
      {
        id: 'e10_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Trồng cây bóng mát ven đường',
        productReward: 'wheat',
        vi: 'Dù đất đô thị rất đắt đỏ, chính quyền vẫn nên ưu tiên giữ lại công viên và vườn cộng đồng.',
        modelEn: 'Despite soaring urban land prices, city councils should prioritize preserving parks and community gardens.',
        vocabHint: 'soaring urban land prices, preserve parks, community gardens',
        frameHint: 'Despite [A], councils should prioritize preserving ...',
        keywords: ['urban', 'land', 'prices', 'councils', 'parks', 'community', 'gardens', 'preserving']
      },
      {
        id: 'e10_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Dựng tiệm bánh hồng của Bina',
        productReward: 'bread',
        vi: 'Thứ nhất, cây xanh giúp hạ nhiệt độ mùa hè và giảm hiệu ứng đảo nhiệt trong khu dân cư đông đúc.',
        modelEn: 'Firstly, urban trees cool summer temperatures and mitigate the heat-island effect in dense neighbourhoods.',
        vocabHint: 'mitigate, heat-island effect, dense neighbourhoods',
        frameHint: 'Firstly, urban trees cool ... and mitigate ...',
        keywords: ['trees', 'cool', 'summer', 'temperatures', 'heat-island', 'effect', 'neighbourhoods']
      },
      {
        id: 'e10_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Sơn cửa sổ hình bánh kem',
        productReward: 'candy',
        vi: 'Công viên còn đóng vai trò lọc bụi mịn và hấp thụ nước mưa nhằm hạn chế ngập úng.',
        modelEn: 'Parks also act as natural filters for fine dust and absorb rainwater to limit urban flooding.',
        vocabHint: 'natural filters, absorb rainwater, urban flooding',
        frameHint: 'Parks act as ... and absorb ... to limit ...',
        keywords: ['parks', 'filters', 'dust', 'absorb', 'rainwater', 'flooding', 'urban']
      },
      {
        id: 'e10_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Xếp bàn ghế trà chiều ngoài sân',
        productReward: 'cheese',
        vi: 'Thứ hai, không gian ngoài trời thoáng đãng giúp cải thiện sức khỏe tinh thần và gắn kết hàng xóm.',
        modelEn: 'Secondly, open outdoor spaces improve mental wellbeing and strengthen ties among neighbours.',
        vocabHint: 'mental wellbeing, strengthen ties, neighbours',
        frameHint: 'Secondly, open spaces improve ... and strengthen ...',
        keywords: ['outdoor', 'spaces', 'mental', 'wellbeing', 'strengthen', 'ties', 'neighbours']
      },
      {
        id: 'e10_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Treo dây đèn lồng lễ hội',
        productReward: 'tomato_juice',
        vi: 'Những khu vườn trên mái nhà là giải pháp sáng tạo khi thành phố thiếu quỹ đất trống.',
        modelEn: 'Rooftop gardens provide a creative alternative whenever cities lack vacant ground-level land.',
        vocabHint: 'rooftop gardens, creative alternative, vacant land',
        frameHint: 'Rooftop gardens provide ... whenever cities lack ...',
        keywords: ['rooftop', 'gardens', 'creative', 'alternative', 'cities', 'vacant', 'land']
      },
      {
        id: 'e10_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Mở tiệc bánh ngọt quảng trường',
        productReward: 'candy',
        vi: 'Tóm lại, quy hoạch đô thị hiện đại cần đặt thiên nhiên ở vị trí trung tâm của sự phát triển.',
        modelEn: 'In conclusion, modern urban planning must place nature at the heart of sustainable city development.',
        vocabHint: 'modern urban planning, place nature at the heart of',
        frameHint: 'In conclusion, planning must place ... at the heart of ...',
        keywords: ['conclusion', 'urban', 'planning', 'nature', 'heart', 'sustainable', 'development']
      },
      {
        id: 'e10_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Chào đón Bina về thị trấn',
        productReward: 'outfit_cloth',
        vi: 'Những thành phố xanh luôn thu hút nhân tài và mang lại chất lượng sống cao hơn cho mọi người.',
        modelEn: 'Green cities consistently attract skilled talent and deliver a superior quality of life for everyone.',
        vocabHint: 'skilled talent, superior quality of life',
        frameHint: 'Green cities attract ... and deliver ...',
        keywords: ['green', 'cities', 'attract', 'talent', 'quality', 'life', 'superior']
      }
    ]
  },

  // ---------- LEVEL 11: Globalisation -> res_barnaby ----------
  {
    id: 'z1_e11_globalisation',
    zoneId: 'zone_1',
    level: 11,
    order: 11,
    topic: 'Globalisation',
    title: 'Bài 11: Toàn cầu hóa & Thương mại Công bằng (Cư dân #4: Barnaby)',
    shortTitle: 'Lv.11 · Toàn cầu hóa',
    unlockCost: 255,
    rewardType: 'resident',
    buildingId: 'res_barnaby',
    seedId: 'cotton',
    productReward: 'outfit_cloth',
    deliverRewardCoins: 220,
    sentences: [
      {
        id: 'e11_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Mở kho gỗ nhà bác Barnaby',
        productReward: 'cotton',
        vi: 'Toàn cầu hóa đã kết nối các thị trường thương mại nhưng cũng làm lộ rõ sự chênh lệch thu nhập.',
        modelEn: 'Globalisation has integrated trade markets closely while exposing stark income disparities.',
        vocabHint: 'integrate trade markets, expose stark income disparities',
        frameHint: 'Globalisation has integrated ... while exposing ...',
        keywords: ['globalisation', 'trade', 'markets', 'income', 'disparities', 'integrated', 'exposing']
      },
      {
        id: 'e11_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Sửa hàng rào gỗ nông trại',
        productReward: 'wheat',
        vi: 'Tôi tin rằng thương mại công bằng là chìa khóa giúp lợi ích toàn cầu hóa lan tỏa rộng khắp hơn.',
        modelEn: 'I believe fair trade is the key to spreading the rewards of globalisation more equitably.',
        vocabHint: 'fair trade, spread rewards, more equitably',
        frameHint: 'I believe fair trade is the key to ...',
        keywords: ['believe', 'fair', 'trade', 'rewards', 'globalisation', 'equitably', 'key']
      },
      {
        id: 'e11_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Đóng chuồng gỗ khang trang',
        productReward: 'canned_tomato',
        vi: 'Một mặt, người tiêu dùng được mua sản phẩm đa dạng hơn với mức giá cạnh tranh quanh năm.',
        modelEn: 'On the one hand, consumers gain access to diverse products at competitive prices all year round.',
        vocabHint: 'diverse products, competitive prices, year round',
        frameHint: 'On the one hand, consumers gain access to ... at ...',
        keywords: ['consumers', 'diverse', 'products', 'competitive', 'prices', 'year', 'access']
      },
      {
        id: 'e11_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Chạm khắc bảng gỗ cổng làng',
        productReward: 'cheese',
        vi: 'Doanh nghiệp nội địa cũng học hỏi được công nghệ tiên tiến và tiêu chuẩn quản lý quốc tế.',
        modelEn: 'Domestic firms also acquire advanced technologies and adopt international management standards.',
        vocabHint: 'domestic firms, acquire advanced technologies, management standards',
        frameHint: 'Domestic firms acquire ... and adopt ...',
        keywords: ['domestic', 'firms', 'technologies', 'international', 'management', 'standards', 'advanced']
      },
      {
        id: 'e11_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Hoàn thiện cối xay gió nhỏ',
        productReward: 'fries',
        vi: 'Mặt khác, nông dân và xưởng nhỏ tại các nước nghèo thường bị ép giá bởi các tập đoàn lớn.',
        modelEn: 'On the other hand, small farmers and workshops in poorer nations are often squeezed by multinational giants.',
        vocabHint: 'small farmers, squeezed by, multinational giants',
        frameHint: 'On the other hand, [A] are squeezed by [B].',
        keywords: ['small', 'farmers', 'poorer', 'nations', 'squeezed', 'multinational', 'giants']
      },
      {
        id: 'e11_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Kiểm định nông sản xuất khẩu',
        productReward: 'candy',
        vi: 'Chứng nhận thương mại công bằng bảo đảm người trồng nhận được mức thu nhập ổn định và an toàn.',
        modelEn: 'Fair-trade certification guarantees that growers receive stable earnings and safe working conditions.',
        vocabHint: 'fair-trade certification, stable earnings, safe working conditions',
        frameHint: 'Fair-trade certification guarantees that ... receive ...',
        keywords: ['fair-trade', 'certification', 'guarantees', 'growers', 'stable', 'earnings', 'safe']
      },
      {
        id: 'e11_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Bàn giao bộ nông cụ gỗ mới',
        productReward: 'outfit_cloth',
        vi: 'Tóm lại, hợp tác kinh tế toàn cầu chỉ bền vững khi người yếu thế cũng được hưởng thành quả xứng đáng.',
        modelEn: 'In conclusion, global economic cooperation endures only when vulnerable producers share fair rewards.',
        vocabHint: 'economic cooperation, endure, vulnerable producers',
        frameHint: 'In conclusion, cooperation endures only when ...',
        keywords: ['conclusion', 'global', 'economic', 'cooperation', 'vulnerable', 'producers', 'rewards']
      },
      {
        id: 'e11_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Chào đón Barnaby về thị trấn',
        productReward: 'outfit_cloth',
        vi: 'Người tiêu dùng thông thái có thể thúc đẩy thay đổi tích cực ngay từ từng lựa chọn mua sắm hằng ngày.',
        modelEn: 'Informed consumers can drive positive change through every everyday purchasing decision they make.',
        vocabHint: 'informed consumers, drive positive change, purchasing decision',
        frameHint: 'Informed consumers can drive ... through ...',
        keywords: ['informed', 'consumers', 'positive', 'change', 'purchasing', 'decision']
      }
    ]
  },

  // ---------- LEVEL 12: Art & Science -> res_flora ----------
  {
    id: 'z1_e12_art_science',
    zoneId: 'zone_1',
    level: 12,
    order: 12,
    topic: 'Art & Science',
    title: 'Bài 12: Nghệ thuật & Khoa học (Cư dân #5: Flora, Mở Vùng 2)',
    shortTitle: 'Lv.12 · Nghệ thuật',
    unlockCost: 280,
    rewardType: 'resident',
    buildingId: 'res_flora',
    seedId: 'cotton',
    productReward: 'outfit_cloth',
    deliverRewardCoins: 260,
    sentences: [
      {
        id: 'e12_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo vườn hoa tím nhà Flora',
        productReward: 'cotton',
        vi: 'Nhiều người cho rằng ngân sách công nên ưu tiên khoa học thực tiễn thay vì tài trợ cho nghệ thuật.',
        modelEn: 'Many argue that public budgets should prioritize practical science rather than funding the arts.',
        vocabHint: 'public budgets, practical science, funding the arts',
        frameHint: 'Many argue that budgets should prioritize ... rather than ...',
        keywords: ['public', 'budgets', 'practical', 'science', 'rather', 'funding', 'arts']
      },
      {
        id: 'e12_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Ươm chậu hoa hướng dương',
        productReward: 'tomato',
        vi: 'Tôi lại tin rằng cả nghệ thuật lẫn khoa học đều thiết yếu để nuôi dưỡng một xã hội văn minh.',
        modelEn: 'I believe, however, that both art and science are indispensable for nurturing a civilized society.',
        vocabHint: 'indispensable, nurture, civilized society',
        frameHint: 'I believe that both [A] and [B] are indispensable for ...',
        keywords: ['believe', 'both', 'art', 'science', 'indispensable', 'civilized', 'society']
      },
      {
        id: 'e12_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Dựng nhà kính hoa cho Flora',
        productReward: 'tomato_juice',
        vi: 'Rõ ràng nghiên cứu khoa học tạo ra thuốc chữa bệnh, năng lượng sạch và những đột phá công nghệ.',
        modelEn: 'Clearly, scientific research delivers life-saving medicines, clean energy, and technological breakthroughs.',
        vocabHint: 'life-saving medicines, technological breakthroughs',
        frameHint: 'Clearly, scientific research delivers ...',
        keywords: ['scientific', 'research', 'medicines', 'clean', 'energy', 'technological', 'breakthroughs']
      },
      {
        id: 'e12_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Lắp mái kính vòm pastel',
        productReward: 'cheese',
        vi: 'Những thành tựu đó trực tiếp kéo dài tuổi thọ và nâng cao năng suất lao động của toàn nhân loại.',
        modelEn: 'These achievements directly extend human lifespan and raise productivity across all of humanity.',
        vocabHint: 'extend human lifespan, raise productivity',
        frameHint: 'These achievements directly extend ... and raise ...',
        keywords: ['achievements', 'extend', 'lifespan', 'raise', 'productivity', 'humanity']
      },
      {
        id: 'e12_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Bó hoa tươi trang trí cổng Vùng 2',
        productReward: 'candy',
        vi: 'Song nghệ thuật lại truyền cảm hứng sáng tạo, giúp con người kết nối cảm xúc vượt qua mọi rào cản.',
        modelEn: 'Yet the arts inspire creative imagination and unite people emotionally beyond cultural barriers.',
        vocabHint: 'creative imagination, unite emotionally, cultural barriers',
        frameHint: 'Yet the arts inspire ... and unite ...',
        keywords: ['arts', 'inspire', 'creative', 'imagination', 'unite', 'emotionally', 'barriers']
      },
      {
        id: 'e12_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Thắp đèn hoa lễ tốt nghiệp Vùng 1',
        productReward: 'outfit_cloth',
        vi: 'Nhiều kỹ sư và nhà phát minh vĩ đại cũng tìm thấy ý tưởng đột phá nhờ âm nhạc và hội họa.',
        modelEn: 'Numerous great engineers and inventors also discovered breakthrough ideas through music and painting.',
        vocabHint: 'great engineers, breakthrough ideas, music and painting',
        frameHint: 'Numerous engineers discovered ... through ...',
        keywords: ['engineers', 'inventors', 'breakthrough', 'ideas', 'music', 'painting']
      },
      {
        id: 'e12_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Mở cổng lễ hội Vùng 1 hoàn tất',
        productReward: 'outfit_cloth',
        vi: 'Tóm lại, phân bổ nguồn lực hợp lý cho cả hai lĩnh vực tạo ra sự phát triển cân bằng và nhân văn.',
        modelEn: 'In conclusion, balanced funding for both fields fosters harmonious and truly humane progress.',
        vocabHint: 'balanced funding, harmonious, humane progress',
        frameHint: 'In conclusion, balanced funding for both ... fosters ...',
        keywords: ['conclusion', 'balanced', 'funding', 'both', 'harmonious', 'humane', 'progress']
      },
      {
        id: 'e12_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Chào đón Flora & Sẵn sàng Vùng 2',
        productReward: 'outfit_cloth',
        vi: 'Khoa học giúp chúng ta sống lâu hơn, còn nghệ thuật cho chúng ta thêm lý do để yêu cuộc sống.',
        modelEn: 'Science enables us to live longer, whereas art gives us richer reasons to cherish life itself.',
        vocabHint: 'enable us to live longer, richer reasons, cherish life',
        frameHint: 'Science enables ..., whereas art gives ...',
        keywords: ['science', 'live', 'longer', 'whereas', 'art', 'reasons', 'cherish', 'life']
      }
    ]
  },

  // ---------- ZONE 2, LEVEL 13: Wellbeing & Mindfulness -> zone2_tea_house ----------
  {
    id: 'z2_e01_tea_house',
    zoneId: 'zone_2',
    level: 13,
    order: 13,
    topic: 'Wellbeing',
    title: 'Vùng 2 · Bài 13: Cân bằng Tinh thần & Nghỉ ngơi (Nhà Kính Trà Xanh)',
    shortTitle: 'Lv.13 · Trà Xanh',
    unlockCost: 0,
    rewardType: 'factory',
    buildingId: 'zone2_tea_house',
    seedId: 'sugarcane',
    productReward: 'matcha_tea',
    deliverRewardCoins: 300,
    sentences: [
      {
        id: 'e13_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Gieo đồi chè xanh tươi',
        productReward: 'sugarcane',
        vi: 'Áp lực công việc hiện đại khiến tình trạng căng thẳng mãn tính ngày càng phổ biến ở người trẻ.',
        modelEn: 'Modern workplace pressure has made chronic stress increasingly widespread among young adults.',
        vocabHint: 'workplace pressure, chronic stress, widespread',
        frameHint: 'Modern pressure has made ... increasingly widespread among ...',
        keywords: ['modern', 'workplace', 'pressure', 'chronic', 'stress', 'young', 'adults']
      },
      {
        id: 'e13_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Tưới sương cho búp trà non',
        productReward: 'sugarcane',
        vi: 'Tôi tin rằng nghỉ ngơi chủ động và tiếp xúc với thiên nhiên là liều thuốc hiệu quả nhất.',
        modelEn: 'I believe that mindful rest and regular contact with nature provide the most effective remedy.',
        vocabHint: 'mindful rest, contact with nature, effective remedy',
        frameHint: 'I believe that ... provide the most effective remedy.',
        keywords: ['believe', 'rest', 'nature', 'contact', 'effective', 'remedy', 'mindful']
      },
      {
        id: 'e13_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Hái búp trà xanh buổi sớm',
        productReward: 'matcha_tea',
        vi: 'Trước hết, đi bộ trong không gian xanh giúp hạ nhịp tim và cải thiện chất lượng giấc ngủ sâu.',
        modelEn: 'Firstly, walking in green spaces lowers heart rates and substantially improves deep sleep quality.',
        vocabHint: 'lower heart rates, deep sleep quality',
        frameHint: 'Firstly, walking in ... lowers ... and improves ...',
        keywords: ['firstly', 'walking', 'green', 'spaces', 'heart', 'sleep', 'quality']
      },
      {
        id: 'e13_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Sao khô lá trà trong nhà kính',
        productReward: 'matcha_tea',
        vi: 'Những khoảng nghỉ ngắn giữa giờ làm cũng khôi phục khả năng tập trung bền bỉ hơn.',
        modelEn: 'Short breaks during working hours also restore sustained focus far more reliably than overtime.',
        vocabHint: 'short breaks, restore sustained focus, overtime',
        frameHint: 'Short breaks restore ... more reliably than ...',
        keywords: ['short', 'breaks', 'working', 'hours', 'restore', 'focus', 'overtime']
      },
      {
        id: 'e13_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Ủ trà thảo mộc thơm dịu',
        productReward: 'matcha_tea',
        vi: 'Thêm vào đó, doanh nghiệp áp dụng giờ làm linh hoạt sẽ giảm rõ rệt tỷ lệ nhân viên nghỉ việc.',
        modelEn: 'Furthermore, companies adopting flexible hours experience markedly lower rates of employee turnover.',
        vocabHint: 'flexible hours, employee turnover',
        frameHint: 'Furthermore, companies adopting ... experience lower ...',
        keywords: ['furthermore', 'companies', 'flexible', 'hours', 'employee', 'turnover', 'lower']
      },
      {
        id: 'e13_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Rót ấm trà xanh nóng hổi',
        productReward: 'matcha_tea',
        vi: 'Khi tinh thần thư thái, người lao động làm việc sáng tạo hơn và gắn bó với đồng nghiệp hơn.',
        modelEn: 'When employees feel mentally refreshed, they collaborate warmly and generate stronger creative ideas.',
        vocabHint: 'mentally refreshed, collaborate warmly, creative ideas',
        frameHint: 'When employees feel ..., they ... and ...',
        keywords: ['employees', 'mentally', 'refreshed', 'collaborate', 'creative', 'ideas']
      },
      {
        id: 'e13_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Đóng hộp trà quà tặng',
        productReward: 'matcha_tea',
        vi: 'Tóm lại, sức khỏe tinh thần cần được xem trọng ngang bằng với thành tích kinh tế.',
        modelEn: 'In conclusion, mental wellbeing deserves the same priority as measurable economic achievement.',
        vocabHint: 'mental wellbeing, deserve the same priority',
        frameHint: 'In conclusion, ... deserves the same priority as ...',
        keywords: ['conclusion', 'mental', 'wellbeing', 'priority', 'economic', 'achievement']
      },
      {
        id: 'e13_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Nhà Kính Trà Xanh',
        productReward: 'matcha_tea',
        vi: 'Một xã hội biết nghỉ ngơi đúng lúc luôn tiến xa và bền vững hơn về lâu dài.',
        modelEn: 'A society that values timely rest consistently progresses further and thrives sustainably over time.',
        vocabHint: 'timely rest, thrive sustainably',
        frameHint: 'A society that values ... progresses further and ...',
        keywords: ['society', 'rest', 'progresses', 'thrives', 'sustainably', 'time']
      }
    ]
  },

  // ---------- ZONE 2, LEVEL 14: Local Agriculture -> zone2_jam_house ----------
  {
    id: 'z2_e02_vineyard_winery',
    zoneId: 'zone_2',
    level: 14,
    order: 14,
    topic: 'Local Agriculture',
    title: 'Vùng 2 · Bài 14: Nông sản Địa phương & Thực phẩm Sạch (Xưởng Mứt Nho)',
    shortTitle: 'Lv.14 · Mứt Nho',
    unlockCost: 340,
    rewardType: 'factory',
    buildingId: 'zone2_jam_house',
    seedId: 'cotton',
    productReward: 'berry_jam',
    deliverRewardCoins: 360,
    sentences: [
      {
        id: 'e14_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Trồng giàn nho tím trên đồi',
        productReward: 'cotton',
        vi: 'Ngày càng nhiều người tiêu dùng ưu tiên mua nông sản địa phương thay vì thực phẩm nhập khẩu đường dài.',
        modelEn: 'Increasing numbers of consumers choose locally grown produce over long-distance imported food.',
        vocabHint: 'locally grown produce, long-distance imported food',
        frameHint: 'Increasing numbers of consumers choose ... over ...',
        keywords: ['consumers', 'locally', 'grown', 'produce', 'imported', 'food', 'choose']
      },
      {
        id: 'e14_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Buộc giàn dây leo đón nắng',
        productReward: 'cotton',
        vi: 'Thói quen này vừa bảo vệ môi trường vận chuyển vừa hỗ trợ sinh kế cho nông dân quanh vùng.',
        modelEn: 'This habit cuts transport emissions while sustaining reliable livelihoods for nearby family farms.',
        vocabHint: 'transport emissions, reliable livelihoods, family farms',
        frameHint: 'This habit cuts ... while sustaining ...',
        keywords: ['habit', 'transport', 'emissions', 'livelihoods', 'nearby', 'farms', 'sustaining']
      },
      {
        id: 'e14_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Thu hoạch chùm nho chín mọng',
        productReward: 'berry_jam',
        vi: 'Trước hết, trái cây theo mùa giữ trọn hương vị tươi ngon và hàm lượng dinh dưỡng tự nhiên.',
        modelEn: 'Firstly, seasonal fruit retains richer natural flavour and higher nutritional value for households.',
        vocabHint: 'seasonal fruit, natural flavour, nutritional value',
        frameHint: 'Firstly, seasonal fruit retains ... and ...',
        keywords: ['firstly', 'seasonal', 'fruit', 'flavour', 'nutritional', 'value', 'households']
      },
      {
        id: 'e14_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Rửa sạch nho & quả mọng',
        productReward: 'berry_jam',
        vi: 'Người mua cũng dễ dàng kiểm chứng nguồn gốc sạch và quy trình canh tác an toàn tại trang trại.',
        modelEn: 'Shoppers can also easily verify clean origins and safe organic farming practices directly.',
        vocabHint: 'verify clean origins, organic farming practices',
        frameHint: 'Shoppers can easily verify ... and ...',
        keywords: ['shoppers', 'verify', 'clean', 'origins', 'organic', 'farming', 'practices']
      },
      {
        id: 'e14_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Nấu mứt nho trong nồi đồng',
        productReward: 'berry_jam',
        vi: 'Về kinh tế, dòng tiền chi tiêu ở lại cộng đồng giúp các chợ nông sản địa phương thêm sôi động.',
        modelEn: 'Economically, spending stays within the community and keeps local farmers markets thriving.',
        vocabHint: 'local farmers markets, stays within the community',
        frameHint: 'Economically, spending stays ... and keeps ...',
        keywords: ['economically', 'spending', 'community', 'local', 'farmers', 'markets', 'thriving']
      },
      {
        id: 'e14_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Đóng hũ mứt tím pastel',
        productReward: 'berry_jam',
        vi: 'Rút ngắn quãng đường vận chuyển còn giảm đáng kể rác thải bao bì nhựa và khí thải lạnh.',
        modelEn: 'Shorter supply chains also substantially cut plastic packaging waste and refrigeration emissions.',
        vocabHint: 'shorter supply chains, plastic packaging waste',
        frameHint: 'Shorter supply chains cut ... and ...',
        keywords: ['shorter', 'supply', 'chains', 'plastic', 'packaging', 'waste', 'emissions']
      },
      {
        id: 'e14_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Xếp giỏ mứt nho lên xe',
        productReward: 'berry_jam',
        vi: 'Tóm lại, ủng hộ nông sản sạch bản địa là bước đi thực tế hướng tới tương lai xanh bền vững.',
        modelEn: 'In conclusion, supporting local organic agriculture is a practical step toward a greener future.',
        vocabHint: 'local organic agriculture, practical step, greener future',
        frameHint: 'In conclusion, supporting ... is a practical step toward ...',
        keywords: ['conclusion', 'supporting', 'local', 'organic', 'agriculture', 'greener', 'future']
      },
      {
        id: 'e14_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Xưởng Mứt Nho',
        productReward: 'berry_jam',
        vi: 'Mỗi bữa ăn lành mạnh hôm nay đều gieo mầm cho sức khỏe của cả cộng đồng ngày mai.',
        modelEn: 'Every wholesome meal chosen today nurtures lasting health across the wider community tomorrow.',
        vocabHint: 'wholesome meal, nurture lasting health',
        frameHint: 'Every wholesome meal chosen today nurtures ...',
        keywords: ['wholesome', 'meal', 'nurtures', 'health', 'community', 'tomorrow']
      }
    ]
  },

  // ---------- ZONE 3, LEVEL 15: International Trade -> zone3_cargo_ship ----------
  {
    id: 'z3_e01_cargo_ship',
    zoneId: 'zone_3',
    level: 15,
    order: 15,
    topic: 'International Trade',
    title: 'Vùng 3 · Bài 15: Giao thương Hàng hải & Xuất khẩu (Tàu Hàng Xuất Khẩu)',
    shortTitle: 'Lv.15 · Tàu Hàng',
    unlockCost: 0,
    rewardType: 'factory',
    buildingId: 'zone3_cargo_ship',
    seedId: 'wheat',
    productReward: 'export_crate',
    deliverRewardCoins: 420,
    sentences: [
      {
        id: 'e15_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Bốc hàng nông sản ra cầu cảng',
        productReward: 'wheat',
        vi: 'Vận tải biển đóng vai trò huyết mạch trong việc kết nối thương mại giữa các châu lục.',
        modelEn: 'Maritime shipping plays a vital role in connecting international trade across distant continents.',
        vocabHint: 'maritime shipping, vital role, distant continents',
        frameHint: 'Maritime shipping plays a vital role in ...',
        keywords: ['maritime', 'shipping', 'vital', 'role', 'international', 'trade', 'continents']
      },
      {
        id: 'e15_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Chuẩn bị buồm vải trắng cho tàu',
        productReward: 'wheat',
        vi: 'Tuy nhiên, ngành vận tải biển cũng cần nhanh chóng áp dụng nhiên liệu sạch để bảo vệ đại dương.',
        modelEn: 'Nevertheless, the shipping industry must swiftly adopt cleaner fuels to safeguard our oceans.',
        vocabHint: 'swiftly adopt, cleaner fuels, safeguard oceans',
        frameHint: 'Nevertheless, ... must swiftly adopt ... to safeguard ...',
        keywords: ['nevertheless', 'shipping', 'industry', 'cleaner', 'fuels', 'safeguard', 'oceans']
      },
      {
        id: 'e15_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Đóng kiện gỗ xuất khẩu chuẩn IELTS',
        productReward: 'export_crate',
        vi: 'Một mặt, tàu hàng chở được khối lượng khổng lồ với chi phí trên mỗi tấn thấp nhất.',
        modelEn: 'On the one hand, cargo vessels transport enormous volumes at the lowest cost per tonne.',
        vocabHint: 'cargo vessels, enormous volumes, cost per tonne',
        frameHint: 'On the one hand, cargo vessels transport ... at ...',
        keywords: ['cargo', 'vessels', 'transport', 'enormous', 'volumes', 'cost', 'tonne']
      },
      {
        id: 'e15_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Kiểm định thùng hàng tại bến',
        productReward: 'export_crate',
        vi: 'Nhờ đó, nông sản từ những thị trấn nhỏ vẫn tiếp cận được thị trường quốc tế rộng lớn.',
        modelEn: 'Consequently, harvests from small coastal towns can easily reach expansive international markets.',
        vocabHint: 'coastal towns, expansive international markets',
        frameHint: 'Consequently, harvests from ... can reach ...',
        keywords: ['consequently', 'harvests', 'coastal', 'towns', 'international', 'markets', 'reach']
      },
      {
        id: 'e15_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Nâng cấp động cơ xanh cho tàu',
        productReward: 'export_crate',
        vi: 'Mặt khác, khí thải lưu huỳnh và tiếng ồn tàu biển gây ảnh hưởng nghiêm trọng tới sinh vật biển.',
        modelEn: 'On the other hand, sulphur emissions and underwater noise severely disturb fragile marine wildlife.',
        vocabHint: 'sulphur emissions, underwater noise, marine wildlife',
        frameHint: 'On the other hand, ... severely disturb ...',
        keywords: ['sulphur', 'emissions', 'underwater', 'noise', 'marine', 'wildlife', 'disturb']
      },
      {
        id: 'e15_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Hạ thủy chuyến hàng đầu tiên',
        productReward: 'export_crate',
        vi: 'Công nghệ cánh buồm hỗ trợ bằng gió và pin điện đang mở ra kỷ nguyên cảng biển xanh.',
        modelEn: 'Wind-assisted sails and electric port power are ushering in a cleaner maritime trade era.',
        vocabHint: 'wind-assisted sails, electric port power, usher in',
        frameHint: '[A] and [B] are ushering in ...',
        keywords: ['wind', 'sails', 'electric', 'port', 'power', 'cleaner', 'maritime']
      },
      {
        id: 'e15_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Ghi sổ hải trình xuất khẩu',
        productReward: 'export_crate',
        vi: 'Tóm lại, đổi mới xanh trong vận tải biển sẽ giúp thương mại toàn cầu phát triển lâu dài.',
        modelEn: 'In conclusion, green innovation in sea transport ensures lasting prosperity for global trade.',
        vocabHint: 'green innovation, sea transport, lasting prosperity',
        frameHint: 'In conclusion, green innovation ensures ... for ...',
        keywords: ['conclusion', 'green', 'innovation', 'transport', 'prosperity', 'global', 'trade']
      },
      {
        id: 'e15_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Khánh thành Tàu Hàng Xuất Khẩu',
        productReward: 'export_crate',
        vi: 'Mọi quốc gia có bờ biển đều cần chung tay xây dựng các tuyến giao thương thân thiện thiên nhiên.',
        modelEn: 'Every coastal nation must cooperate closely to build eco-friendly maritime trade corridors.',
        vocabHint: 'coastal nation, eco-friendly, trade corridors',
        frameHint: 'Every coastal nation must cooperate to build ...',
        keywords: ['coastal', 'nation', 'cooperate', 'eco-friendly', 'maritime', 'trade', 'corridors']
      }
    ]
  },

  // ---------- ZONE 3, LEVEL 16: Ocean Conservation -> zone3_harbor_market ----------
  {
    id: 'z3_e02_seafood_bistro',
    zoneId: 'zone_3',
    level: 16,
    order: 16,
    topic: 'Ocean Conservation',
    title: 'Vùng 3 · Bài 16: Bảo tồn Đại dương & Đánh bắt Bền vững (Chợ Hải Sản)',
    shortTitle: 'Lv.16 · Chợ Cảng',
    unlockCost: 480,
    rewardType: 'factory',
    buildingId: 'zone3_harbor_market',
    seedId: 'potato',
    productReward: 'sushi_platter',
    deliverRewardCoins: 500,
    sentences: [
      {
        id: 'e16_s1', order: 1, section: 'Mở bài', phase: 'plant', actionLabel: 'Dựng mái sọc xanh Chợ Hải Sản',
        productReward: 'potato',
        vi: 'Đánh bắt quá mức và rác thải nhựa đang đe dọa nghiêm trọng hệ sinh thái đại dương trên toàn cầu.',
        modelEn: 'Overfishing and plastic pollution pose grave threats to marine ecosystems across the entire planet.',
        vocabHint: 'overfishing, plastic pollution, marine ecosystems',
        frameHint: '[A] and [B] pose grave threats to ...',
        keywords: ['overfishing', 'plastic', 'pollution', 'marine', 'ecosystems', 'threats', 'planet']
      },
      {
        id: 'e16_s2', order: 2, section: 'Mở bài', phase: 'plant', actionLabel: 'Bày giỏ sò ốc thủ công ven biển',
        productReward: 'potato',
        vi: 'Vì vậy, việc bảo tồn vùng biển cần kết hợp giữa quy định nghiêm ngặt và nhận thức người tiêu dùng.',
        modelEn: 'Therefore, ocean conservation requires both strict fishing regulations and informed consumer choices.',
        vocabHint: 'ocean conservation, fishing regulations, informed choices',
        frameHint: 'Therefore, conservation requires both ... and ...',
        keywords: ['therefore', 'ocean', 'conservation', 'regulations', 'consumer', 'choices', 'strict']
      },
      {
        id: 'e16_s3', order: 3, section: 'Thân bài 1', phase: 'process', actionLabel: 'Kiểm soát hạn ngạch hải sản tươi',
        productReward: 'seafood_platter',
        vi: 'Thứ nhất, thiết lập các khu bảo tồn biển giúp đàn cá và rạn san hô có thời gian phục hồi.',
        modelEn: 'Firstly, establishing marine protected areas grants fish stocks and coral reefs time to recover.',
        vocabHint: 'marine protected areas, fish stocks, coral reefs',
        frameHint: 'Firstly, establishing ... grants ... time to recover.',
        keywords: ['firstly', 'marine', 'protected', 'areas', 'fish', 'coral', 'reefs', 'recover']
      },
      {
        id: 'e16_s4', order: 4, section: 'Thân bài 1', phase: 'process', actionLabel: 'Thắp đèn lồng vàng cho bến cảng',
        productReward: 'seafood_platter',
        vi: 'Khi trữ lượng cá ổn định trở lại, chính ngư dân địa phương cũng hưởng lợi về lâu dài.',
        modelEn: 'Once fish populations stabilize, local fishing communities directly enjoy more secure incomes.',
        vocabHint: 'fish populations stabilize, secure incomes',
        frameHint: 'Once ... stabilize, local communities enjoy ...',
        keywords: ['fish', 'populations', 'stabilize', 'local', 'fishing', 'communities', 'incomes']
      },
      {
        id: 'e16_s5', order: 5, section: 'Thân bài 2', phase: 'process', actionLabel: 'Đổi túi giấy thân thiện môi trường',
        productReward: 'seafood_platter',
        vi: 'Thứ hai, giảm sử dụng nhựa dùng một lần giúp ngăn hàng triệu tấn rác trôi ra biển mỗi năm.',
        modelEn: 'Secondly, phasing out single-use plastics prevents millions of tonnes of waste from entering oceans.',
        vocabHint: 'phase out, single-use plastics, millions of tonnes',
        frameHint: 'Secondly, phasing out ... prevents ... from ...',
        keywords: ['secondly', 'single-use', 'plastics', 'millions', 'tonnes', 'waste', 'oceans']
      },
      {
        id: 'e16_s6', order: 6, section: 'Thân bài 2', phase: 'process', actionLabel: 'Chế biến thực đơn biển bền vững',
        productReward: 'seafood_platter',
        vi: 'Khách hàng thông thái có thể ưu tiên chọn hải sản có chứng nhận khai thác bền vững.',
        modelEn: 'Conscientious diners can prioritize seafood certified under sustainable harvesting labels.',
        vocabHint: 'conscientious diners, sustainable harvesting labels',
        frameHint: 'Conscientious diners can prioritize ... certified under ...',
        keywords: ['seafood', 'certified', 'sustainable', 'harvesting', 'labels', 'prioritize']
      },
      {
        id: 'e16_s7', order: 7, section: 'Kết bài', phase: 'deliver', actionLabel: 'Mở hội đèn lồng Bến Cảng Hải Âu',
        productReward: 'seafood_platter',
        vi: 'Tóm lại, đại dương khỏe mạnh chính là nền tảng cho khí hậu ổn định và an ninh lương thực.',
        modelEn: 'In conclusion, healthy oceans form the foundation of stable climates and global food security.',
        vocabHint: 'healthy oceans, stable climates, food security',
        frameHint: 'In conclusion, healthy oceans form the foundation of ...',
        keywords: ['conclusion', 'healthy', 'oceans', 'foundation', 'climates', 'food', 'security']
      },
      {
        id: 'e16_s8', order: 8, section: 'Kết bài', phase: 'deliver', actionLabel: 'Hoàn tất toàn bộ EssayTown!',
        productReward: 'seafood_platter',
        vi: 'Hành động nhỏ của mỗi chúng ta hôm nay sẽ gìn giữ sắc xanh biển cả cho muôn đời sau.',
        modelEn: 'Small actions taken by each citizen today preserve vibrant blue seas for generations to come.',
        vocabHint: 'vibrant blue seas, generations to come',
        frameHint: 'Small actions taken today preserve ... for ...',
        keywords: ['actions', 'citizen', 'preserve', 'blue', 'seas', 'generations', 'today']
      }
    ]
  }
];

export const ESSAY_TOWN_GUIDED_TUTORIAL = [
  {
    id: 'tut_plant',
    step: 1,
    total: 7,
    title: 'Bước 1: Gieo hạt Cà chua',
    speaker: 'Mèo Milo (Hướng dẫn)',
    message: 'Chào bạn! Hãy bấm vào Ô đất trống đang phát sáng trên bản đồ rồi chọn "Hạt Cà chua" để gieo trồng. Riêng hướng dẫn chỉ mất 2 giây!',
    ctaLabel: null
  },
  {
    id: 'tut_harvest',
    step: 2,
    total: 7,
    title: 'Bước 2: Đợi 2 giây & Thu hoạch',
    speaker: 'Mèo Milo (Hướng dẫn)',
    message: 'Cây đang lớn siêu nhanh (2 giây). Khi bóng vàng "Thu hoạch!" hiện lên trên ô đất, bấm vào để thu +3 Cà chua tươi vào kho!',
    ctaLabel: null
  },
  {
    id: 'tut_sell',
    step: 3,
    total: 7,
    title: 'Bước 3: Bán Cà chua kiếm Xu',
    speaker: 'Mèo Milo (Hướng dẫn)',
    message: 'Mở Cửa Hàng -> tab "Bán Nông Sản" và bán 1 quả Cà chua để kiếm thêm Xu (chừa 2 quả lát nữa bỏ vào nhà máy ép nhé!).',
    ctaLabel: 'Mở Cửa Hàng'
  },
  {
    id: 'tut_buy_factory',
    step: 4,
    total: 7,
    title: 'Bước 4: Mua Nhà máy Nước ép (25 Xu)',
    speaker: 'Mèo Milo (Hướng dẫn)',
    message: 'Vào tab "Xây Dựng & Công Trình" trong Cửa Hàng rồi bấm Mua "Nhà máy Nước ép" (25 Xu). Nhà máy sẽ vào Túi Xây!',
    ctaLabel: 'Mở tab Xây Dựng'
  },
  {
    id: 'tut_place_factory',
    step: 5,
    total: 7,
    title: 'Bước 5: Đặt Nhà máy lên bản đồ',
    speaker: 'Mèo Milo (Hướng dẫn)',
    message: 'Mở Túi Xây -> bấm "Đặt lên bản đồ" (có thể bấm Xoay hoặc phím R), chọn chỗ khung xanh để xây. Trong hướng dẫn xây chỉ 2 giây!',
    ctaLabel: 'Mở Túi Xây'
  },
  {
    id: 'tut_craft_collect',
    step: 6,
    total: 7,
    title: 'Bước 6: Bỏ nguyên liệu & Chế biến',
    speaker: 'Mèo Milo (Hướng dẫn)',
    message: 'Bấm vào Nhà máy Nước ép vừa xây -> bỏ 2 Cà chua tươi vào chế biến. Chờ 2 giây rồi bấm "Thu hoạch!" lấy Chai Nước ép!',
    ctaLabel: null
  },
  {
    id: 'tut_upgrade_essay',
    step: 7,
    total: 7,
    title: 'Bước 7: Nâng cấp nhà máy bằng Bài Luận!',
    speaker: 'Mèo Milo (Hướng dẫn)',
    message: 'Mỗi nhà máy có 3 Level (Lv.1 -> x1, Lv.2 -> x2, Lv.3 -> x3 sản lượng). Muốn nâng cấp lên Lv.2/Lv.3, hãy bấm vào nhà máy -> "Làm Bài Luận để Nâng Cấp"!',
    ctaLabel: 'Hoàn tất & Mở Bài Luận'
  }
];

// Backward-compatible aliases so any external import remains safe
export const ESSAY_TOWN_CHAINS = ESSAY_TOWN_ESSAYS;

export const ESSAY_TOWN_TUTORIAL_STEPS = [
  {
    id: 'step_essay',
    badge: 'Bước 1',
    title: 'Chọn Bài luận (1 Level = 1 Bài)',
    desc: 'Mỗi Level thị trấn tương ứng 1 bài luận IELTS hoàn chỉnh (8 câu). Bắt đầu ngay từ Bài 1 để khánh thành Nhà máy Nước ép Cà chua!',
    targetZone: 'translation'
  },
  {
    id: 'step_translate',
    badge: 'Bước 2',
    title: 'Dịch câu Việt sang Anh',
    desc: 'Mở bài giúp gieo hạt & tưới cây, Thân bài đưa nông sản vào nhà máy chạy băng chuyền, Kết bài đóng gói lên xe giao hàng.',
    targetZone: 'translation'
  },
  {
    id: 'step_deliver',
    badge: 'Bước 3',
    title: 'Giao Đơn Hàng & Lên Level',
    desc: 'Hoàn thành đủ 8/8 câu rồi bấm "Giao Đơn Hàng & Khánh Thành" để nhận Xu thưởng, dựng công trình hoặc đón cư dân Animal Crossing mới!',
    targetZone: 'truck'
  },
  {
    id: 'step_rewrite',
    badge: 'Bước 4',
    title: 'Viết lại câu để đủ Xu mở Vùng 2',
    desc: 'Không có tiền tự động! Mỗi câu chỉ trả tối đa 10 Xu trọn đời (viết lại từ 3 lên 9 nhận thêm +6 Xu). Hoàn thành 12/12 bài & đủ 1.800 Xu để mở Vùng 2.',
    targetZone: 'book'
  }
];

// NPC Demo Towns (Privacy-safe: ZERO sentenceTexts, ZERO essay content)
export const ESSAY_TOWN_NPC_TOWNS = {
  'ET-DEMO1': {
    friendCode: 'ET-DEMO1',
    username: '__npc_demo_1__',
    displayName: 'Nông trại Sơ cấp (NPC)',
    isNpc: true,
    townLevel: 2,
    totalCoins: 240,
    completedEssaysCount: 2,
    totalEssaysInZone1: 12,
    unlockedZones: ['zone_1'],
    unlockedFactories: ['juice_factory', 'can_factory'],
    unlockedResidents: [],
    livestockOwned: { chicken: 1, cow: 0, sheep: 0 },
    decorationsOwned: ['deco_flower_bed'],
    avgScore: 5.8,
    avatar: { gender: 'male', skin: 'warm', hairStyle: 'spiky', hairColor: 'black', outfit: 'farmer', accessory: 'straw_hat' }
  },
  'ET-DEMO2': {
    friendCode: 'ET-DEMO2',
    username: '__npc_demo_2__',
    displayName: 'Thị trấn Band 9.0 (NPC)',
    isNpc: true,
    townLevel: 12,
    totalCoins: 4250,
    completedEssaysCount: 12,
    totalEssaysInZone1: 12,
    unlockedZones: ['zone_1', 'zone_2'],
    unlockedFactories: ['juice_factory', 'can_factory', 'bakery_factory', 'dairy_factory', 'fries_factory', 'candy_factory', 'tailor_factory'],
    unlockedResidents: ['res_milo', 'res_pip', 'res_bina', 'res_barnaby', 'res_flora'],
    livestockOwned: { chicken: 4, cow: 3, sheep: 3 },
    decorationsOwned: ['deco_flower_bed', 'deco_wooden_bench', 'deco_street_lamp', 'deco_fountain', 'deco_windmill', 'deco_picnic_gazebo'],
    avgScore: 9.1,
    avatar: { gender: 'female', skin: 'light', hairStyle: 'wavy', hairColor: 'honey', outfit: 'mayor', accessory: 'flower_pin' }
  }
};

export function findEssayById(essayId, customList = null) {
  const list = Array.isArray(customList) && customList.length > 0 ? customList : ESSAY_TOWN_ESSAYS;
  return list.find(e => e.id === essayId) || list[0] || null;
}

export function findChainById(chainId, customList = null) {
  return findEssayById(chainId, customList);
}

export function getAllEssayTownSentenceMap(customList = null) {
  const map = new Map();
  const list = Array.isArray(customList) && customList.length > 0 ? customList : ESSAY_TOWN_ESSAYS;
  for (const essay of list) {
    for (const s of (essay.sentences || [])) {
      map.set(s.id, { ...s, essayId: essay.id, chainId: essay.id });
    }
  }
  return map;
}
