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
export const ESSAY_TOWN_TOURNAMENT_MIN_AVG = 7.0;
export const ESSAY_TOWN_QUALITY_BONUS_COINS = 40;
export const ESSAY_TOWN_QUALITY_BONUS_MIN_AVG = 8.0;

export const ESSAY_TOWN_ZONES = [
  {
    id: 'zone_1',
    order: 1,
    name: 'Vùng 1: Thị Trấn EssayTown',
    shortName: 'Vùng 1: Trung tâm',
    desc: 'Trung tâm nông trại với 5 thửa ruộng, 3 chuồng thú, 7 nhà máy cắt mái và 5 cư dân Animal Crossing.',
    requiredEssays: 0,
    requiredZoneId: null,
    unlockCost: 0,
    totalEssays: 12
  },
  {
    id: 'zone_2',
    order: 2,
    name: 'Vùng 2: Thung Lũng Đồi Xanh',
    shortName: 'Vùng 2: Đồi Xanh',
    desc: 'Khu mở rộng phía Tây Bắc với nhà kính trà xanh, đồi nho và quảng trường lễ hội.',
    requiredEssays: 12,
    requiredZoneId: 'zone_1',
    unlockCost: 1800,
    totalEssays: 0
  },
  {
    id: 'zone_3',
    order: 3,
    name: 'Vùng 3: Bến Cảng Hải Âu',
    shortName: 'Vùng 3: Bến Cảng',
    desc: 'Cảng biển giao thương phía Đông Bắc với hải đăng cổ tích và đoàn tàu xuất khẩu IELTS.',
    requiredEssays: 12,
    requiredZoneId: 'zone_2',
    unlockCost: 5000,
    totalEssays: 0
  }
];

export const ESSAY_TOWN_SEEDS = {
  tomato: { id: 'tomato', label: 'Hạt Cà chua', cropProductId: 'tomato', cost: 10, unlockedAtLevel: 1, color: '#ef4444' },
  wheat: { id: 'wheat', label: 'Hạt Lúa mì', cropProductId: 'wheat', cost: 16, unlockedAtLevel: 3, color: '#eab308' },
  potato: { id: 'potato', label: 'Củ giống Khoai tây', cropProductId: 'potato', cost: 24, unlockedAtLevel: 5, color: '#c2884a' },
  sugarcane: { id: 'sugarcane', label: 'Hom Mía ngọt', cropProductId: 'sugarcane', cost: 32, unlockedAtLevel: 6, color: '#65a30d' },
  cotton: { id: 'cotton', label: 'Hạt Bông vải', cropProductId: 'cotton', cost: 42, unlockedAtLevel: 7, color: '#f1f5f9' }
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
  outfit_cloth: { id: 'outfit_cloth', label: 'Cuộn Vải & Áo len', sellPrice: 46, category: 'factory', factoryId: 'tailor_factory', color: '#8b5cf6' }
};

export const ESSAY_TOWN_BUILDINGS = [
  { id: 'juice_factory', type: 'factory', level: 1, label: 'Nhà máy Nước ép', productId: 'tomato_juice', essayId: 'z1_e01_education', color: '#e15f41' },
  { id: 'can_factory', type: 'factory', level: 2, label: 'Xưởng Lon Cà chua', productId: 'canned_tomato', essayId: 'z1_e02_health', color: '#d96b52' },
  { id: 'bakery_factory', type: 'factory', level: 3, label: 'Tiệm Bánh Mì', productId: 'bread', essayId: 'z1_e03_environment', color: '#d99a4e' },
  { id: 'dairy_factory', type: 'factory', level: 4, label: 'Xưởng Bơ Sữa & Phô mai', productId: 'cheese', essayId: 'z1_e04_technology', color: '#5c9ead' },
  { id: 'fries_factory', type: 'factory', level: 5, label: 'Tiệm Khoai Tây Chiên', productId: 'fries', essayId: 'z1_e05_work', color: '#e6a23c' },
  { id: 'candy_factory', type: 'factory', level: 6, label: 'Xưởng Đường & Kẹo Ngọt', productId: 'candy', essayId: 'z1_e06_society', color: '#e07a9a' },
  { id: 'tailor_factory', type: 'factory', level: 7, label: 'Xưởng Dệt May & Trang Phục', productId: 'outfit_cloth', essayId: 'z1_e07_culture', color: '#8b72be' }
];

export const ESSAY_TOWN_RESIDENTS = [
  { id: 'res_milo', level: 8, name: 'Milo', role: 'Chú Mèo Đưa Thư', desc: 'Chuyên chạy giao đơn hàng nhanh khắp thị trấn.', furColor: '#f5b971', accentColor: '#3b82f6', species: 'cat', essayId: 'z1_e08_transport', roofColor: '#5b9bd5' },
  { id: 'res_pip', level: 9, name: 'Chef Pip', role: 'Bếp Trưởng Cà Chua', desc: 'Quản lý khu ẩm thực và thực đơn nông trại.', furColor: '#f9e2c4', accentColor: '#ef4444', species: 'bear', essayId: 'z1_e09_tourism', roofColor: '#e15f41' },
  { id: 'res_bina', level: 10, name: 'Bina', role: 'Cô Thợ Bánh Ngọt', desc: 'Mở rộng thêm tiểu cảnh và lễ hội quảng trường.', furColor: '#f7d8b5', accentColor: '#ec4899', species: 'bunny', essayId: 'z1_e10_urbanization', roofColor: '#e07a9a' },
  { id: 'res_barnaby', level: 11, name: 'Barnaby', role: 'Bác Nông Dân Khéo Tay', desc: 'Chăm lo các tiểu cảnh gỗ và cây xanh nông trại.', furColor: '#b5845c', accentColor: '#16a34a', species: 'dog', essayId: 'z1_e11_globalisation', roofColor: '#6ab04c' },
  { id: 'res_flora', level: 12, name: 'Flora', role: 'Cô Chủ Tiệm Hoa', desc: 'Hoàn tất Vùng 1, thắp sáng cổng mở khóa Vùng 2.', furColor: '#fbe4d8', accentColor: '#a855f7', species: 'fox', essayId: 'z1_e12_art_science', roofColor: '#9b72cf' }
];

export const ESSAY_TOWN_DECORATIONS = [
  { id: 'deco_flower_bed', label: 'Luống Hoa Pastel', cost: 60, desc: 'Điểm xuyết hoa cúc & tulip ven đường đất.', x: 760, y: 495 },
  { id: 'deco_wooden_bench', label: 'Ghế Gỗ Công Viên', cost: 85, desc: 'Góc nghỉ chân ấm áp bên hồ nước nhỏ.', x: 1020, y: 545 },
  { id: 'deco_street_lamp', label: 'Đèn Lồng Cổ Tích', cost: 110, desc: 'Đèn vàng ấm soi sáng quảng trường thị trấn.', x: 890, y: 430 },
  { id: 'deco_fountain', label: 'Đài Phun Nước Đá', cost: 160, desc: 'Biểu tượng trung tâm quảng trường EssayTown.', x: 910, y: 560 },
  { id: 'deco_windmill', label: 'Cối Xoay Gió Gỗ', cost: 195, desc: 'Cối xay gió pastel quay đều trên đồi cỏ.', x: 565, y: 315 },
  { id: 'deco_picnic_gazebo', label: 'Chòi Trà Chiều', cost: 220, desc: 'Chòi gỗ mái ngói đỏ nơi cư dân tụ họp.', x: 1230, y: 500 }
];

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
