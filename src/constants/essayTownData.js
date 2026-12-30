// ==========================================
// ESSAYTOWN STATIC DATA - CHAINS, PRODUCTS, HINTS, WARDROBE & NPC DEMO TOWNS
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

export const ESSAY_TOWN_HARVEST_REWARDS = {
  tomato_education: { productId: 'tomato', qty: 2, bonusCoins: 12 },
  wheat_environment: { productId: 'wheat', qty: 2, bonusCoins: 18 }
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
  }
};

export function getPlotGrowDurationMs(totalHarvests = 0, regionId = 'tomato_education') {
  const idx = Math.max(0, Math.min(ESSAY_TOWN_GROW_SCHEDULE_MS.length - 1, Math.floor(Number(totalHarvests) || 0)));
  const base = ESSAY_TOWN_GROW_SCHEDULE_MS[idx];
  const regionExtra = regionId === 'wheat_environment' && idx >= 1 ? 60000 : 0;
  return base + regionExtra;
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
  return {
    juice_factory: { level: 1, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 0, pendingOutputQty: 0 },
    can_factory: { level: 1, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 0, pendingOutputQty: 0 },
    bakery: { level: 1, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 0, pendingOutputQty: 0 }
  };
}

export const ESSAY_TOWN_HELPERS = {
  auto_planter: {
    id: 'auto_planter',
    name: 'Bác Nông Dân Tự Gieo & Tưới',
    spriteKey: 'worker_farmer',
    roleLabel: 'Tự gieo hạt & tưới nước khi AFK',
    levels: [
      { level: 1, cost: 45, speedReductionPct: 0, desc: 'Tự động gieo hạt có sẵn & tưới nước mọi ô trống khi bạn AFK hoặc đang dịch bài.' },
      { level: 2, cost: 95, speedReductionPct: 10, desc: 'Tưới chăm kỹ hơn: cây trồng tự động nhanh chín hơn 10%.' },
      { level: 3, cost: 160, speedReductionPct: 20, desc: 'Bậc thầy làm vườn: cây trồng tự động nhanh chín hơn 20%.' }
    ]
  },
  auto_harvester: {
    id: 'auto_harvester',
    name: 'Cô Gái Thu Hoạch & Băng Chuyền',
    spriteKey: 'worker_basket',
    roleLabel: 'Tự thu hoạch & chạy nhà máy khi AFK',
    levels: [
      { level: 1, cost: 65, speedReductionPct: 0, desc: 'Tự động thu hoạch cây đã chín, gom thành phẩm nhà máy và nạp nguyên liệu vào xưởng rảnh.' },
      { level: 2, cost: 125, speedReductionPct: 10, desc: 'Vận hành băng chuyền mượt hơn: xưởng chạy tự động nhanh hơn 10%.' },
      { level: 3, cost: 190, speedReductionPct: 20, desc: 'Băng chuyền siêu tốc: xưởng chạy tự động nhanh hơn 20%.' }
    ]
  },
  auto_seller: {
    id: 'auto_seller',
    name: 'Tài Xế Giao Hàng Tự Động',
    spriteKey: 'worker_engineer',
    roleLabel: 'Tự bán thành phẩm dư kiếm Xu thụ động',
    levels: [
      { level: 1, cost: 110, priceBonusPct: 0, desc: 'Khi thành phẩm (Nước ép, Lon, Bánh mì) đạt từ 3 món trở lên, tự bán phần dư (giữ lại 2 món) để sinh Xu kể cả khi offline.' },
      { level: 2, cost: 190, priceBonusPct: 15, desc: 'Khách quen trả giá cao: tự động bán được thưởng thêm +15% Xu.' }
    ]
  }
};

export function createDefaultHelpers() {
  return {
    auto_planter: { level: 0, enabled: true },
    auto_harvester: { level: 0, enabled: true },
    auto_seller: { level: 0, enabled: true }
  };
}

export const ESSAY_TOWN_SHOP_BOOSTERS = [
  { id: 'seed_tomato_1', kind: 'seed', seedType: 'tomato', qty: 1, cost: 5, title: '1 Hạt Cà chua', desc: 'Gieo ngay tại ruộng Vùng 1.' },
  { id: 'seed_tomato_5', kind: 'seed', seedType: 'tomato', qty: 5, cost: 22, title: 'Gói 5 Hạt Cà chua', desc: 'Tiết kiệm 3 Xu, đủ cho NPC tự gieo khi AFK.' },
  { id: 'seed_wheat_1', kind: 'seed', seedType: 'wheat', qty: 1, cost: 5, requiresChain: 'wheat_environment', title: '1 Hạt Lúa mì', desc: 'Gieo ngay tại ruộng Vùng 2.' },
  { id: 'seed_wheat_5', kind: 'seed', seedType: 'wheat', qty: 5, cost: 22, requiresChain: 'wheat_environment', title: 'Gói 5 Hạt Lúa mì', desc: 'Tiết kiệm 3 Xu cho Vùng 2.' },
  { id: 'rain_cloud', kind: 'booster', cost: 18, speedupMs: 120000, title: 'Mây Mưa Thần Kỳ', desc: 'Tưới toàn bộ hạt mới gieo và giảm ngay 2 phút cho tất cả cây & xưởng đang chạy.' },
  { id: 'golden_fertilizer', kind: 'booster', cost: 35, title: 'Phân Bón Siêu Tốc', desc: 'Làm chín ngay 100% toàn bộ cây đang trồng và hoàn thành ngay mẻ nhà máy đang ép.' }
];

export const ESSAY_TOWN_VISIT_REWARD_COINS = 5;
export const ESSAY_TOWN_MAX_VISIT_REWARDS_PER_DAY = 5;
export const ESSAY_TOWN_TOURNAMENT_MIN_AVG = 7.0;
export const ESSAY_TOWN_RESCUE_FAIL_THRESHOLD = 3;

export const ESSAY_TOWN_PRODUCTS = {
  tomato: { id: 'tomato', label: 'Cà chua tươi', short: 'Cà chua', sellPrice: 8, emoji: 'tomato' },
  tomato_juice: { id: 'tomato_juice', label: 'Nước ép Cà chua', short: 'Nước ép', sellPrice: 18, emoji: 'juice' },
  tomato_can: { id: 'tomato_can', label: 'Lon Cà chua', short: 'Lon cà chua', sellPrice: 28, emoji: 'can' },
  wheat: { id: 'wheat', label: 'Lúa mì vàng', short: 'Lúa mì', sellPrice: 12, emoji: 'wheat' },
  bread: { id: 'bread', label: 'Bánh mì nóng', short: 'Bánh mì', sellPrice: 26, emoji: 'bread' }
};

export const ESSAY_TOWN_PREVIEW_ZONES = [
  { id: 'dairy_cheese', title: 'Trại Sữa & Xưởng Phô mai', unlockCost: 220, status: 'soon', tag: 'Sắp ra mắt · Chuỗi #3 (Health)' },
  { id: 'coffee_cafe', title: 'Đồn điền Cà phê & Quán Cà phê', unlockCost: 380, status: 'soon', tag: 'Sắp ra mắt · Chuỗi #4 (Technology)' }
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
      juice_factory: { level: 3, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 15000, pendingOutputQty: 0 },
      can_factory: { level: 3, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 18000, pendingOutputQty: 0 },
      bakery: { level: 3, state: 'idle', startedAtMs: 0, readyAtMs: 0, durationMs: 16000, pendingOutputQty: 0 }
    },
    buildingsBuilt: ['tomato_field', 'juice_factory', 'can_factory', 'wheat_field', 'bakery', 'delivery_truck'],
    sentenceScores: {
      t1: 10, t2: 9, t3: 10, t4: 9, t5: 10, t6: 9, t7: 10, t8: 9, t9: 10, t10: 9, t11: 10, t12: 9,
      w1: 9, w2: 10, w3: 9, w4: 10, w5: 9, w6: 10, w7: 9, w8: 10
    },
    sentenceTexts: Object.fromEntries(
      ESSAY_TOWN_CHAINS.flatMap(ch => ch.sentences.map(s => [s.id, s.modelEn]))
    ),
    inventory: { tomato: 4, tomato_juice: 5, tomato_can: 6, wheat: 4, bread: 5 },
    avgScore: 9.5,
    factoriesCount: 3,
    bio: 'Thị trấn mẫu Band 9 full 4/4 ruộng & nhà máy Lv.3 ở cả 2 vùng.'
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
