// ==========================================
// ESSAYTOWN ZONE 2 MANIFEST: HARBOR BAY (AUTUMN VALLEY)
// Data-driven ZoneManifest with Island/Chunk Expansion
// Zero em-dash policy in all strings and comments.
// ==========================================

export const ZONE_2_HARBOR_BAY = {
  id: 'zone_2',
  order: 2,
  name: 'Town 2: Harbor Bay - New Land',
  shortName: 'Town 2: Harbor Bay',
  desc: 'Golden European autumn valley with terracotta cobblestone roads, Tea House (Lv.16) and Berry Jam Mill (Lv.17).',
  comingSoon: false,
  allowsPlots: true,
  theme: {
    backdropColor: '#99c864',
    accentBg: '#fed7aa',
    accentBorder: '#9a3412',
    accentText: '#7c2d12'
  },
  bgSprite: 'world_zone2_autumn_bg',
  worldSize: { width: 1800, height: 1050 },
  ambientKind: 'autumn',
  unlockGate: {
    requiredZoneId: 'zone_1',
    requiredEssays: 15,
    unlockCost: 0,
    totalEssays: 2
  },
  chunks: [
    {
      id: 'z2_core',
      label: 'Autumn Valley',
      rect: { x: 100, y: 110, w: 960, h: 830 },
      fogLabel: 'Unlocked',
      cost: { coins: 0, wood: 0, stone: 0, grass: 0 },
      requiredLevel: 1,
      requiredEssays: 0,
      unlockedByDefault: true
    },
    {
      id: 'z2_east_orchard',
      label: 'Berry Ridge',
      rect: { x: 1060, y: 110, w: 640, h: 830 },
      polygon: [
        [1150, 0], [1800, 0], [1800, 520], [1465, 650], [1235, 520], [1395, 425], [990, 175], [1160, 80]
      ],
      borderEdge: [
        [1150, 0], [1160, 80], [990, 175], [1395, 425], [1235, 520], [1465, 650], [1800, 520]
      ],
      signPos: [1455, 315],
      fogLabel: 'Berry Ridge',
      cost: { coins: 420, wood: 6, stone: 6, grass: 4 },
      requiredLevel: 16,
      requiredEssays: 15,
      unlockedByDefault: false
    }
  ],
  reservedObstacles: [
    { id: 'z2_river_se', x: 1120, y: 690, w: 340, h: 175 },
    { id: 'z2_truck', x: 685, y: 785, w: 150, h: 135 }
  ],
  starterEntities: {
    house: {
      id: 'starter_house_z2',
      zoneId: 'zone_2',
      label: 'Harbor Lodge',
      desc: 'Your Harbor Bay starter home.',
      sprite: 'starter_house_z2',
      x: 652,
      y: 332,
      w: 148,
      h: 140
    },
    plots: [
      { id: 'z2_plot_1', zoneId: 'zone_2', x: 256, y: 480, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
    ]
  },
  landmarks: [
    {
      kind: 'delivery_truck',
      id: 'z2_truck',
      zoneId: 'zone_2',
      label: 'Harbor Bay Delivery Truck',
      desc: 'Click to sell crops & matcha tea',
      sprite: 'delivery_truck',
      x: 695,
      y: 788,
      w: 134,
      h: 128
    }
  ],
  factories: {
    zone2_tea_house: { x: 860, y: 420, w: 185, h: 175, sprite: 'zone2_tea_house', worker: 'worker_basket', wx: 146, wy: 112 },
    zone2_jam_house: { x: 1320, y: 390, w: 185, h: 175, sprite: 'zone2_jam_house', worker: 'worker_chef', wx: 146, wy: 112 }
  },
  pastures: [
    {
      id: 'sheep',
      label: 'Autumn Sheep Meadow',
      x: 280,
      y: 160,
      w: 152,
      h: 116,
      sprite: 'pasture_sheep',
      productId: 'wool',
      decorativeOnly: true
    }
  ],
  residents: {},
  resourceNodes: [
    { id: 'z2_wood_1', zoneId: 'zone_2', resourceId: 'wood', x: 125, y: 425, w: 96, h: 108 },
    { id: 'z2_stone_1', zoneId: 'zone_2', resourceId: 'stone', x: 1560, y: 265, w: 96, h: 78 },
    { id: 'z2_grass_1', zoneId: 'zone_2', resourceId: 'grass', x: 160, y: 760, w: 86, h: 72 }
  ]
};
