// ==========================================
// ESSAYTOWN ZONE 4 MANIFEST: SAKURA SPRINGS (FULLY PLAYABLE)
// Proves new zones require ZERO render changes in EssayTownIsoMap.jsx.
// Zero em-dash policy in all strings and comments.
// ==========================================

export const ZONE_4_SAKURA = {
  id: 'zone_4',
  order: 4,
  name: 'Town 4: Sakura Springs',
  shortName: 'Town 4: Sakura',
  desc: 'Snowy Hokkaido winter-spring valley with steaming hot springs, red wooden bridge, Mochi House (Lv.20) and Onsen Tea Spa (Lv.21).',
  comingSoon: false,
  allowsPlots: true,
  theme: {
    backdropColor: '#dbeafe',
    accentBg: '#fce7f3',
    accentBorder: '#be185d',
    accentText: '#831843'
  },
  bgSprite: 'world_zone4_sakura_bg',
  worldSize: { width: 1800, height: 1050 },
  ambientKind: 'winter_sakura',
  unlockGate: {
    requiredZoneId: 'zone_3',
    requiredEssays: 2,
    unlockCost: 3600,
    totalEssays: 2
  },
  chunks: [
    {
      id: 'z4_sakura_core',
      label: 'Blossom Village',
      rect: { x: 100, y: 110, w: 960, h: 830 },
      fogLabel: 'Unlocked',
      cost: { coins: 0, wood: 0, stone: 0, grass: 0 },
      requiredLevel: 1,
      requiredEssays: 0,
      unlockedByDefault: true
    },
    {
      id: 'z4_blossom_hill',
      label: 'Onsen Terrace',
      rect: { x: 1060, y: 110, w: 640, h: 450 },
      polygon: [
        [1180, 0], [1800, 0], [1800, 520], [1485, 650], [1230, 510], [1395, 405], [1005, 175], [1180, 80]
      ],
      borderEdge: [
        [1180, 0], [1180, 80], [1005, 175], [1395, 405], [1230, 510], [1485, 650], [1800, 520]
      ],
      signPos: [1475, 310],
      fogLabel: 'Onsen Terrace',
      cost: { coins: 650, wood: 10, stone: 8, grass: 6 },
      requiredLevel: 20,
      requiredEssays: 19,
      unlockedByDefault: false
    },
    {
      id: 'z4_petal_garden',
      label: 'Petal Sanctuary',
      rect: { x: 1060, y: 560, w: 640, h: 380 },
      polygon: [
        [1800, 610], [1800, 1050], [1095, 1050], [1315, 885], [1425, 835], [1615, 725]
      ],
      borderEdge: [
        [1095, 1050], [1315, 885], [1425, 835], [1615, 725], [1800, 610]
      ],
      signPos: [1545, 895],
      fogLabel: 'Petal Sanctuary',
      cost: { coins: 850, wood: 12, stone: 10, grass: 8 },
      requiredLevel: 21,
      requiredEssays: 20,
      unlockedByDefault: false
    }
  ],
  reservedObstacles: [
    { id: 'z4_river_se', x: 1120, y: 690, w: 340, h: 175 },
    { id: 'z4_truck', x: 685, y: 785, w: 150, h: 135 }
  ],
  starterEntities: {
    house: {
      id: 'starter_house_z4',
      zoneId: 'zone_4',
      label: 'Sakura Pavilion',
      desc: 'Your Sakura Springs starter home.',
      sprite: 'starter_house_z2',
      x: 652,
      y: 332,
      w: 148,
      h: 140
    },
    plots: [
      { id: 'z4_plot_1', zoneId: 'zone_4', x: 256, y: 480, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
    ]
  },
  landmarks: [
    {
      kind: 'delivery_truck',
      id: 'z4_truck',
      zoneId: 'zone_4',
      label: 'Sakura Delivery Truck',
      desc: 'Click to sell sakura mochi, blossom tea & crops',
      sprite: 'delivery_truck',
      x: 695,
      y: 788,
      w: 134,
      h: 128
    }
  ],
  factories: {
    zone4_mochi_house: { x: 860, y: 420, w: 185, h: 175, sprite: 'zone2_tea_house', worker: 'worker_chef', wx: 146, wy: 112 },
    zone4_onsen_spa: { x: 1330, y: 425, w: 185, h: 175, sprite: 'zone2_jam_house', worker: 'worker_basket', wx: 146, wy: 112 }
  },
  pastures: [],
  residents: {},
  resourceNodes: [
    { id: 'z4_wood_1', zoneId: 'zone_4', resourceId: 'wood', x: 125, y: 420, w: 96, h: 108 },
    { id: 'z4_stone_1', zoneId: 'zone_4', resourceId: 'stone', x: 1550, y: 260, w: 96, h: 78 },
    { id: 'z4_grass_1', zoneId: 'zone_4', resourceId: 'grass', x: 155, y: 760, w: 86, h: 72 }
  ]
};
