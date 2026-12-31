// ==========================================
// ESSAYTOWN ZONE 1 MANIFEST: SUNVALE VALLEY
// Data-driven ZoneManifest with Island/Chunk Expansion
// Zero em-dash policy in all strings and comments.
// ==========================================

export const ZONE_1_SUNVALE = {
  id: 'zone_1',
  order: 1,
  name: 'Town 1: Sunvale Valley',
  shortName: 'Town 1: Sunvale',
  desc: 'Sunny farming valley with the central Library, 10 factories, 5 animal barns, 5 villager cottages, and regenerating resource groves.',
  comingSoon: false,
  allowsPlots: true,
  theme: {
    backdropColor: '#99c864',
    accentBg: '#dcfce7',
    accentBorder: '#166534',
    accentText: '#14532d'
  },
  bgSprite: 'world_map_v2_bg',
  worldSize: { width: 1800, height: 1050 },
  ambientKind: 'sunvale',
  unlockGate: {
    requiredZoneId: null,
    requiredEssays: 0,
    unlockCost: 0,
    totalEssays: 15
  },
  chunks: [
    {
      id: 'z1_core',
      label: 'Sunvale Heart',
      rect: { x: 100, y: 110, w: 940, h: 830 },
      fogLabel: 'Unlocked',
      cost: { coins: 0, wood: 0, stone: 0, grass: 0 },
      requiredLevel: 1,
      requiredEssays: 0,
      unlockedByDefault: true
    },
    {
      id: 'z1_east_district',
      label: 'East Craft Quarter',
      rect: { x: 1040, y: 110, w: 660, h: 520 },
      polygon: [
        [1170, 0], [1800, 0], [1800, 415], [1400, 645], [1185, 515], [1345, 412], [985, 195], [1175, 75]
      ],
      borderEdge: [
        [1170, 0], [1175, 75], [985, 195], [1345, 412], [1185, 515], [1400, 645], [1800, 415]
      ],
      signPos: [1435, 305],
      fogLabel: 'East Craft Quarter',
      cost: { coins: 180, wood: 4, stone: 4, grass: 2 },
      requiredLevel: 4,
      requiredEssays: 3,
      unlockedByDefault: false
    },
    {
      id: 'z1_south_meadow',
      label: 'Riverside Meadow',
      rect: { x: 1040, y: 630, w: 660, h: 310 },
      polygon: [
        [1800, 595], [1800, 1050], [1040, 1050], [1285, 865], [1350, 795], [1560, 695]
      ],
      borderEdge: [
        [1040, 1050], [1285, 865], [1350, 795], [1560, 695], [1800, 595]
      ],
      signPos: [1515, 880],
      fogLabel: 'Riverside Meadow',
      cost: { coins: 320, wood: 6, stone: 6, grass: 4 },
      requiredLevel: 8,
      requiredEssays: 7,
      unlockedByDefault: false
    }
  ],
  reservedObstacles: [
    { id: 'z1_river_se', x: 1120, y: 690, w: 340, h: 175 },
    { id: 'z1_gate_truck', x: 545, y: 735, w: 280, h: 180 }
  ],
  starterEntities: {
    house: {
      id: 'starter_house_z1',
      zoneId: 'zone_1',
      label: 'Town Hall Cottage',
      desc: 'Your Sunvale starter home. Click to open your active essay.',
      sprite: 'starter_house_z1',
      x: 765,
      y: 140,
      w: 148,
      h: 140
    },
    plots: [
      { id: 'plot_1', zoneId: 'zone_1', x: 256, y: 480, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
    ]
  },
  landmarks: [
    {
      kind: 'library',
      id: 'town_library',
      zoneId: 'zone_1',
      label: 'Town Library',
      desc: 'Review completed essays, writing stats, and polish sentences.',
      sprite: 'building_library',
      x: 876,
      y: 438,
      w: 144,
      h: 138
    },
    {
      kind: 'archway_truck',
      id: 'z1_archway_truck',
      zoneId: 'zone_1',
      archwaySprite: 'town_archway',
      archwayX: 548,
      archwayY: 735,
      archwayW: 170,
      archwayH: 168,
      truckX: 705,
      truckY: 792,
      truckW: 126,
      truckH: 122,
      signPathD: 'M 606 780 Q 635 764 666 765',
      supportsRoadTrip: true
    }
  ],
  factories: {
    wind_mill_factory: { x: 590, y: 118, w: 134, h: 140, sprite: 'factory_windmill_mill', worker: 'worker_farmer', wx: 100, wy: 92 },
    juice_factory: { x: 654, y: 342, w: 136, h: 128, sprite: 'factory_juice', worker: 'worker_farmer', wx: 104, wy: 82 },
    can_factory: { x: 880, y: 236, w: 136, h: 128, sprite: 'factory_can', worker: 'worker_engineer', wx: 104, wy: 82 },
    bakery_factory: { x: 660, y: 560, w: 136, h: 128, sprite: 'factory_bakery', worker: 'worker_chef', wx: 104, wy: 82 },
    fries_factory: { x: 882, y: 662, w: 136, h: 128, sprite: 'factory_fries', worker: 'worker_chef', wx: 104, wy: 82 },
    dairy_factory: { x: 1085, y: 152, w: 136, h: 128, sprite: 'factory_dairy', worker: 'worker_basket', wx: 104, wy: 82 },
    candy_factory: { x: 1245, y: 215, w: 136, h: 128, sprite: 'factory_candy', worker: 'worker_basket', wx: 104, wy: 82 },
    tailor_factory: { x: 1310, y: 465, w: 136, h: 128, sprite: 'factory_tailor', worker: 'worker_engineer', wx: 104, wy: 82 },
    roastery_factory: { x: 1515, y: 382, w: 136, h: 128, sprite: 'factory_roastery', worker: 'worker_chef', wx: 104, wy: 82 },
    grand_station_factory: { x: 1410, y: 145, w: 136, h: 128, sprite: 'factory_station', worker: 'worker_engineer', wx: 104, wy: 82 }
  },
  pastures: [
    { id: 'chicken', label: 'Chicken Coop', x: 118, y: 195, w: 134, h: 110, sprite: 'pasture_chicken', productId: 'egg' },
    { id: 'cow', label: 'Dairy Barn', x: 254, y: 130, w: 142, h: 112, sprite: 'pasture_cow', productId: 'milk' },
    { id: 'sheep', label: 'Sheep Farm', x: 398, y: 98, w: 136, h: 108, sprite: 'pasture_sheep', productId: 'wool' },
    { id: 'pig', label: 'Pig Farm', x: 215, y: 240, w: 138, h: 110, sprite: 'pasture_pig', productId: 'bacon' },
    { id: 'bee', label: 'Beehive Apiary', x: 370, y: 182, w: 130, h: 104, sprite: 'pasture_bee', productId: 'honey' }
  ],
  residents: {
    res_milo: { x: 136, y: 740, w: 122, h: 120, sprite: 'resident_milo' },
    res_pip: { x: 274, y: 785, w: 122, h: 120, sprite: 'resident_pip' },
    res_bina: { x: 410, y: 805, w: 122, h: 120, sprite: 'resident_bina' },
    res_barnaby: { x: 1090, y: 340, w: 124, h: 122, sprite: 'resident_barnaby' },
    res_flora: { x: 1090, y: 558, w: 124, h: 122, sprite: 'resident_flora' }
  },
  resourceNodes: [
    { id: 'z1_wood_1', zoneId: 'zone_1', resourceId: 'wood', x: 38, y: 118, w: 88, h: 98 },
    { id: 'z1_wood_2', zoneId: 'zone_1', resourceId: 'wood', x: 44, y: 358, w: 88, h: 98 },
    { id: 'z1_wood_3', zoneId: 'zone_1', resourceId: 'wood', x: 1652, y: 185, w: 92, h: 102 },
    { id: 'z1_wood_4', zoneId: 'zone_1', resourceId: 'wood', x: 1676, y: 365, w: 92, h: 102 },
    { id: 'z1_stone_1', zoneId: 'zone_1', resourceId: 'stone', x: 1612, y: 710, w: 92, h: 74 },
    { id: 'z1_stone_2', zoneId: 'zone_1', resourceId: 'stone', x: 1568, y: 98, w: 92, h: 74 },
    { id: 'z1_stone_3', zoneId: 'zone_1', resourceId: 'stone', x: 1295, y: 895, w: 92, h: 74 },
    { id: 'z1_grass_1', zoneId: 'zone_1', resourceId: 'grass', x: 42, y: 670, w: 82, h: 68 },
    { id: 'z1_grass_2', zoneId: 'zone_1', resourceId: 'grass', x: 528, y: 932, w: 82, h: 68 },
    { id: 'z1_grass_3', zoneId: 'zone_1', resourceId: 'grass', x: 1548, y: 895, w: 82, h: 68 },
    { id: 'z1_grass_4', zoneId: 'zone_1', resourceId: 'grass', x: 942, y: 68, w: 82, h: 68 }
  ]
};
