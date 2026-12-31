// ==========================================
// ESSAYTOWN ZONE 3 MANIFEST: SEAGULL PIER
// Data-driven ZoneManifest with Island/Chunk Expansion
// Zero em-dash policy in all strings and comments.
// ==========================================

export const ZONE_3_PIER = {
  id: 'zone_3',
  order: 3,
  name: 'Town 3: Seagull Pier',
  shortName: 'Town 3: Pier',
  desc: 'Mediterranean Santorini coastal harbor with timber fishing pier, Cargo Ship (Lv.18) and Sushi & Seafood Bistro (Lv.19).',
  comingSoon: false,
  allowsPlots: false,
  theme: {
    backdropColor: '#6fb9cb',
    accentBg: '#bae6fd',
    accentBorder: '#0369a1',
    accentText: '#0c4a6e'
  },
  bgSprite: 'world_zone3_harbor_bg',
  worldSize: { width: 1800, height: 1050 },
  ambientKind: 'harbor',
  unlockGate: {
    requiredZoneId: 'zone_2',
    requiredEssays: 2,
    unlockCost: 2400,
    totalEssays: 2
  },
  chunks: [
    {
      id: 'z3_harbor_core',
      label: 'Seagull Harbor',
      rect: { x: 100, y: 110, w: 1600, h: 430 },
      fogLabel: 'Unlocked',
      cost: { coins: 0, wood: 0, stone: 0, grass: 0 },
      requiredLevel: 1,
      requiredEssays: 0,
      unlockedByDefault: true
    },
    {
      id: 'z3_east_boardwalk',
      label: 'Pier Boardwalk',
      rect: { x: 640, y: 540, w: 1060, h: 400 },
      fogLabel: 'Unlocked',
      cost: { coins: 0, wood: 0, stone: 0, grass: 0 },
      requiredLevel: 1,
      requiredEssays: 0,
      unlockedByDefault: true
    },
    {
      id: 'z3_west_cove',
      label: 'Coral Cove',
      rect: { x: 100, y: 540, w: 540, h: 400 },
      polygon: [
        [0, 445], [260, 540], [565, 760], [670, 910], [600, 1050], [0, 1050]
      ],
      borderEdge: [
        [0, 445], [260, 540], [565, 760], [670, 910], [600, 1050]
      ],
      signPos: [295, 815],
      fogLabel: 'Coral Cove',
      cost: { coins: 500, wood: 8, stone: 6, grass: 4 },
      requiredLevel: 18,
      requiredEssays: 17,
      unlockedByDefault: false
    }
  ],
  reservedObstacles: [
    { id: 'z3_ocean_top', x: 100, y: 80, w: 1600, h: 120 },
    { id: 'z3_truck', x: 710, y: 775, w: 145, h: 130 }
  ],
  starterEntities: {
    house: {
      id: 'starter_house_z3',
      zoneId: 'zone_3',
      label: 'Pier Boathouse',
      desc: 'Your Seagull Pier starter home.',
      sprite: 'starter_house_z3',
      x: 1465,
      y: 540,
      w: 172,
      h: 166
    },
    plots: []
  },
  landmarks: [
    {
      kind: 'fishing_pier',
      id: 'z3_fishing_pier',
      zoneId: 'zone_3',
      label: 'Seagull Fishing Pier',
      desc: 'Click to catch Mackerel, Salmon, Tuna & Lobster for Sushi!',
      x: 905,
      y: 445,
      anglerX: 1030,
      anglerY: 430,
      badgeX: 1055,
      badgeY: 395
    },
    {
      kind: 'delivery_truck',
      id: 'z3_truck',
      zoneId: 'zone_3',
      label: 'Harbor Delivery Truck',
      desc: 'Click to sell fresh fish, sushi & export crates',
      sprite: 'delivery_truck',
      x: 830,
      y: 740,
      w: 136,
      h: 130
    }
  ],
  factories: {
    zone3_cargo_ship: { x: 350, y: 150, w: 310, h: 325, sprite: 'zone3_cargo_ship', worker: 'worker_engineer', wx: 248, wy: 205, isBoat: true },
    zone3_harbor_market: { x: 1125, y: 555, w: 280, h: 274, sprite: 'zone3_harbor_market', worker: 'worker_basket', wx: 222, wy: 174 }
  },
  pastures: [],
  residents: {},
  resourceNodes: [
    { id: 'z3_wood_1', zoneId: 'zone_3', resourceId: 'wood', x: 75, y: 570, w: 96, h: 108 },
    { id: 'z3_stone_1', zoneId: 'zone_3', resourceId: 'stone', x: 1550, y: 395, w: 96, h: 78 },
    { id: 'z3_grass_1', zoneId: 'zone_3', resourceId: 'grass', x: 270, y: 865, w: 86, h: 72 }
  ]
};
