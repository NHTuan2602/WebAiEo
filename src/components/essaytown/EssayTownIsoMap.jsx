import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  ESSAY_TOWN_PLOT_COSTS,
  ESSAY_TOWN_REGION_ORDER,
  ESSAY_TOWN_REGIONS_META,
  ESSAY_TOWN_WARDROBE
} from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// 7-REGION CALIBRATED DIORAMA CONFIGS (1120x680)
// Visually derived from grid_*.png & verify_*.png
// ZERO NPCs shown by default - every NPC requires hiring!
// Zero em-dash policy in UI strings.
// ==========================================
const CHAIN_SENTENCE_IDS = {
  tomato_education: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10', 't11', 't12'],
  wheat_environment: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'],
  dairy_cheese: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'],
  coffee_cafe: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'],
  carrot_garden: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'],
  mushroom_forest: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'],
  vineyard_cellar: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6']
};

const ZONE_META = {
  tomato_field: { title: 'Ruộng Cà chua', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  juice_factory: { title: 'Máy Ép Nước Cà chua', hint: 'Bấm để chế biến & nâng cấp cấp độ' },
  can_factory: { title: 'Máy Đóng Lon & Xuất Hàng', hint: 'Bấm để đóng lon & xuất thùng ra xe tải' },
  wheat_field: { title: 'Ruộng Lúa mì Vàng', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  bakery: { title: 'Lò Bánh Mì Khổng Lồ', hint: 'Bấm để nướng bánh & nâng cấp lò' },
  dairy_field: { title: 'Đồng cỏ Sữa', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  cheese_factory: { title: 'Xưởng Ép Phô mai', hint: 'Bấm để ép phô mai & nâng cấp' },
  coffee_field: { title: 'Vườn Bí ngô & Cà phê', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  cafe_roastery: { title: 'Quán Rang Xay Cà phê', hint: 'Bấm để pha chế & nâng cấp' },
  carrot_field: { title: 'Luống Cà rốt', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  carrot_mill: { title: 'Xưởng Rửa & Ép Cà rốt', hint: 'Bấm để chế biến & nâng cấp' },
  mushroom_field: { title: 'Vườn Nấm rừng', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  mushroom_dryer: { title: 'Xưởng Sấy Đóng hũ Nấm', hint: 'Bấm để sấy nấm & nâng cấp' },
  vineyard_field: { title: 'Giàn Nho tím', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  grape_press: { title: 'Hầm Ép Nho Thùng gỗ', hint: 'Bấm để ép nho & nâng cấp' },
  delivery_truck: { title: 'Xe Tải Giao Hàng', hint: 'Bấm để mở Cửa hàng & bán nông sản kiếm Xu' }
};

const REGION_VISUALS = {
  tomato_education: {
    fieldZone: 'tomato_field',
    productKind: 'tomato',
    harvestColor: '#ef4444',
    chefPos: [388, 376],
    sellerPos: [872, 596],
    truckHit: { x: 832, y: 462, w: 265, h: 170, bx: 962, by: 456 },
    plots: [
      { poly: [[176, 68], [304, 152], [160, 224], [24, 150]], vineMask: { cx: 165, cy: 112, rx: 122, ry: 72, fill: '#b4c572' }, bx: 168, by: 76 },
      { poly: [[202, 464], [328, 532], [176, 622], [16, 540]], vineMask: { cx: 172, cy: 500, rx: 126, ry: 68, fill: '#b5c673' }, bx: 176, by: 468 },
      { poly: [[880, 62], [1036, 146], [910, 212], [762, 132]], vineMask: { cx: 898, cy: 100, rx: 118, ry: 66, fill: '#b3c470' }, bx: 898, by: 66 },
      { poly: [[1052, 240], [1118, 278], [1016, 418], [886, 336]], vineMask: { cx: 1020, cy: 286, rx: 104, ry: 70, fill: '#b4c572' }, bx: 998, by: 256 }
    ],
    belts: [
      { x1: 250, y1: 321, x2: 318, y2: 357, kind: 'tomato', facId: 'juice_factory' },
      { x1: 576, y1: 366, x2: 632, y2: 336, kind: 'juice', facId: 'can_factory' },
      { x1: 688, y1: 456, x2: 816, y2: 522, kind: 'crate', facId: 'can_factory' }
    ],
    factories: [
      { id: 'juice_factory', x: 472, y: 268, w: 108, h: 148, bx: 526, by: 260, product: 'juice' },
      { id: 'can_factory', x: 602, y: 268, w: 90, h: 106, bx: 648, by: 258, product: 'can' }
    ],
    graph: {
      nodes: {
        plot0_gate: [176, 252], nw_road: [108, 286], hub_west: [118, 354], w_curve: [182, 408],
        plot1_gate: [256, 444], sw_road: [382, 520], south_west: [438, 608], south_mid: [630, 626],
        truck_gate: [814, 594], se_curve: [882, 444], east_road: [858, 386], plot3_gate: [838, 344],
        east_north: [844, 254], plot2_gate: [814, 224], factory_entry: [568, 522], factory_desk: [478, 466], factory_can: [598, 412]
      },
      edges: [
        ['plot0_gate', 'nw_road'], ['nw_road', 'hub_west'], ['hub_west', 'w_curve'], ['w_curve', 'plot1_gate'],
        ['plot1_gate', 'sw_road'], ['sw_road', 'south_west'], ['south_west', 'south_mid'], ['south_mid', 'truck_gate'],
        ['truck_gate', 'se_curve'], ['se_curve', 'east_road'], ['east_road', 'plot3_gate'], ['plot3_gate', 'east_north'],
        ['east_north', 'plot2_gate'], ['south_mid', 'factory_entry'], ['factory_entry', 'factory_desk'], ['factory_desk', 'factory_can']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { tomato_field: 'plot0_gate', juice_factory: 'factory_desk', can_factory: 'factory_can', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'nw_road', 'hub_west', 'w_curve', 'plot1_gate', 'sw_road', 'south_west', 'south_mid', 'truck_gate', 'se_curve', 'east_road', 'plot3_gate', 'east_north', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'east_north', 'plot3_gate', 'east_road', 'se_curve', 'truck_gate', 'south_mid', 'south_west', 'sw_road', 'plot1_gate', 'w_curve', 'hub_west', 'nw_road', 'plot0_gate']
    }
  },
  wheat_environment: {
    fieldZone: 'wheat_field',
    productKind: 'wheat',
    harvestColor: '#eab308',
    chefPos: [586, 404],
    sellerPos: [766, 566],
    truckHit: { x: 760, y: 400, w: 280, h: 170, bx: 880, by: 392 },
    plots: [
      { poly: [[266, 72], [384, 132], [256, 204], [132, 138]], vineMask: null, bx: 260, by: 82 },
      { poly: [[136, 434], [254, 502], [134, 578], [22, 502]], vineMask: null, bx: 138, by: 444 },
      { poly: [[792, 62], [898, 120], [788, 186], [682, 126]], vineMask: null, bx: 790, by: 72 },
      { poly: [[1012, 272], [1118, 328], [992, 412], [878, 348]], vineMask: null, bx: 998, by: 280 }
    ],
    belts: [
      { x1: 142, y1: 272, x2: 318, y2: 368, kind: 'wheat', facId: 'bakery' },
      { x1: 466, y1: 370, x2: 584, y2: 312, kind: 'dough', facId: 'bakery' },
      { x1: 622, y1: 476, x2: 766, y2: 554, kind: 'bread', facId: 'bakery' }
    ],
    factories: [{ id: 'bakery', x: 405, y: 235, w: 335, h: 205, bx: 590, by: 248, product: 'bread' }],
    graph: {
      nodes: {
        plot0_gate: [266, 224], plot1_gate: [298, 496], sw_road: [370, 560], south_mid: [488, 588],
        bakery_door: [568, 498], factory_desk: [538, 442], factory_oven: [602, 408],
        plot2_gate: [802, 212], east_top: [840, 246], plot3_gate: [852, 316], east_mid: [832, 368], east_south: [802, 412]
      },
      edges: [
        ['plot1_gate', 'sw_road'], ['sw_road', 'south_mid'], ['south_mid', 'bakery_door'],
        ['bakery_door', 'factory_desk'], ['factory_desk', 'factory_oven'],
        ['plot2_gate', 'east_top'], ['east_top', 'plot3_gate'], ['plot3_gate', 'east_mid'], ['east_mid', 'east_south']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { wheat_field: 'plot1_gate', bakery: 'factory_oven', delivery_truck: 'south_mid' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot1_gate', 'sw_road', 'south_mid', 'bakery_door', 'factory_desk', 'factory_oven'],
      patrolPlanter: ['plot2_gate', 'east_top', 'plot3_gate', 'east_mid', 'east_south']
    }
  },
  dairy_cheese: {
    fieldZone: 'dairy_field',
    productKind: 'milk',
    harvestColor: '#f8fafc',
    chefPos: [548, 412],
    sellerPos: [846, 564],
    truckHit: { x: 752, y: 468, w: 230, h: 150, bx: 866, by: 460 },
    plots: [
      { poly: [[214, 68], [318, 122], [214, 178], [110, 124]], vineMask: null, bx: 214, by: 78 },
      { poly: [[158, 368], [296, 456], [154, 548], [36, 460]], vineMask: null, bx: 156, by: 382 },
      { poly: [[972, 188], [1092, 262], [956, 348], [842, 268]], vineMask: null, bx: 966, by: 202 },
      { poly: [[996, 342], [1112, 418], [984, 518], [868, 434]], vineMask: null, bx: 988, by: 356 }
    ],
    belts: [{ x1: 682, y1: 422, x2: 830, y2: 506, kind: 'cheese', facId: 'cheese_factory' }],
    factories: [{ id: 'cheese_factory', x: 332, y: 182, w: 368, h: 292, bx: 516, by: 204, product: 'cheese' }],
    graph: {
      nodes: {
        plot0_gate: [232, 214], plot1_gate: [248, 536], south_west: [364, 594], south_mid: [560, 610],
        truck_gate: [778, 566], east_low: [870, 486], plot3_gate: [856, 418], plot2_gate: [844, 282], factory_desk: [518, 432]
      },
      edges: [
        ['plot1_gate', 'south_west'], ['south_west', 'south_mid'], ['south_mid', 'truck_gate'],
        ['truck_gate', 'east_low'], ['east_low', 'plot3_gate'], ['plot3_gate', 'plot2_gate'], ['south_mid', 'factory_desk']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { dairy_field: 'plot1_gate', cheese_factory: 'factory_desk', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_low', 'plot3_gate', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'plot3_gate', 'east_low', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate']
    }
  },
  coffee_cafe: {
    fieldZone: 'coffee_field',
    productKind: 'pumpkin',
    harvestColor: '#f97316',
    chefPos: [548, 396],
    sellerPos: [846, 540],
    truckHit: { x: 780, y: 452, w: 230, h: 150, bx: 892, by: 444 },
    plots: [
      { poly: [[160, 126], [250, 174], [164, 226], [74, 176]], vineMask: null, bx: 162, by: 136 },
      { poly: [[118, 292], [226, 356], [106, 432], [22, 366]], vineMask: null, bx: 118, by: 306 },
      { poly: [[842, 140], [944, 196], [844, 254], [746, 198]], vineMask: null, bx: 844, by: 152 },
      { poly: [[994, 256], [1108, 322], [996, 406], [886, 336]], vineMask: null, bx: 994, by: 268 }
    ],
    belts: [
      { x1: 236, y1: 526, x2: 374, y2: 454, kind: 'pumpkin', facId: 'cafe_roastery' },
      { x1: 698, y1: 456, x2: 868, y2: 548, kind: 'crate', facId: 'cafe_roastery' }
    ],
    factories: [{ id: 'cafe_roastery', x: 350, y: 196, w: 365, h: 318, bx: 532, by: 208, product: 'coffee' }],
    graph: {
      nodes: {
        plot0_gate: [232, 236], plot1_gate: [238, 434], south_west: [396, 612], south_mid: [586, 618],
        truck_gate: [758, 578], east_mid: [882, 488], plot3_gate: [876, 358], plot2_gate: [834, 254], factory_desk: [524, 428]
      },
      edges: [
        ['plot1_gate', 'south_west'], ['south_west', 'south_mid'], ['south_mid', 'truck_gate'],
        ['truck_gate', 'east_mid'], ['east_mid', 'plot3_gate'], ['plot3_gate', 'plot2_gate'], ['south_mid', 'factory_desk']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { coffee_field: 'plot1_gate', cafe_roastery: 'factory_desk', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_mid', 'plot3_gate', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'plot3_gate', 'east_mid', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate']
    }
  },
  carrot_garden: {
    fieldZone: 'carrot_field',
    productKind: 'carrot',
    harvestColor: '#f97316',
    chefPos: [446, 378],
    sellerPos: [792, 574],
    truckHit: { x: 716, y: 458, w: 230, h: 155, bx: 830, by: 448 },
    plots: [
      { poly: [[214, 108], [352, 184], [210, 272], [72, 196]], vineMask: null, bx: 212, by: 120 },
      { poly: [[212, 442], [358, 526], [206, 620], [62, 534]], vineMask: null, bx: 212, by: 456 },
      { poly: [[856, 56], [1006, 136], [860, 218], [712, 138]], vineMask: null, bx: 856, by: 68 },
      { poly: [[978, 246], [1106, 320], [966, 416], [838, 338]], vineMask: null, bx: 974, by: 258 }
    ],
    belts: [{ x1: 598, y1: 404, x2: 750, y2: 486, kind: 'carrot', facId: 'carrot_mill' }],
    factories: [{ id: 'carrot_mill', x: 362, y: 224, w: 344, h: 258, bx: 534, by: 226, product: 'juice' }],
    graph: {
      nodes: {
        plot0_gate: [232, 286], west_mid: [198, 356], plot1_gate: [264, 426], south_west: [398, 522],
        south_mid: [562, 616], truck_gate: [748, 574], east_mid: [872, 472], plot3_gate: [808, 356], plot2_gate: [782, 256], factory_desk: [518, 412]
      },
      edges: [
        ['plot0_gate', 'west_mid'], ['west_mid', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'],
        ['south_mid', 'truck_gate'], ['truck_gate', 'east_mid'], ['east_mid', 'plot3_gate'], ['plot3_gate', 'plot2_gate'], ['south_mid', 'factory_desk']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { carrot_field: 'plot1_gate', carrot_mill: 'factory_desk', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'west_mid', 'plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_mid', 'plot3_gate', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'plot3_gate', 'east_mid', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate', 'west_mid', 'plot0_gate']
    }
  },
  mushroom_forest: {
    fieldZone: 'mushroom_field',
    productKind: 'mushroom',
    harvestColor: '#b45309',
    chefPos: [544, 346],
    sellerPos: [824, 572],
    truckHit: { x: 750, y: 472, w: 228, h: 155, bx: 862, by: 462 },
    plots: [
      { poly: [[228, 176], [344, 244], [230, 322], [108, 252]], vineMask: null, bx: 228, by: 188 },
      { poly: [[248, 426], [378, 504], [246, 592], [122, 506]], vineMask: null, bx: 248, by: 440 },
      { poly: [[856, 112], [998, 194], [854, 274], [714, 194]], vineMask: null, bx: 856, by: 124 },
      { poly: [[946, 288], [1084, 368], [942, 444], [808, 366]], vineMask: null, bx: 944, by: 300 }
    ],
    belts: [{ x1: 638, y1: 434, x2: 740, y2: 496, kind: 'mushroom', facId: 'mushroom_dryer' }],
    factories: [{ id: 'mushroom_dryer', x: 382, y: 156, w: 304, h: 330, bx: 526, by: 168, product: 'can' }],
    graph: {
      nodes: {
        plot0_gate: [312, 330], plot1_gate: [250, 398], south_west: [392, 510], south_mid: [512, 596],
        truck_gate: [690, 540], east_mid: [812, 470], plot3_gate: [782, 364], plot2_gate: [748, 266], factory_desk: [528, 398]
      },
      edges: [
        ['plot0_gate', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'], ['south_mid', 'truck_gate'],
        ['truck_gate', 'east_mid'], ['east_mid', 'plot3_gate'], ['plot3_gate', 'plot2_gate'], ['south_mid', 'factory_desk']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { mushroom_field: 'plot1_gate', mushroom_dryer: 'factory_desk', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_mid', 'plot3_gate', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'plot3_gate', 'east_mid', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate', 'plot0_gate']
    }
  },
  vineyard_cellar: {
    fieldZone: 'vineyard_field',
    productKind: 'grape',
    harvestColor: '#9333ea',
    chefPos: [462, 344],
    sellerPos: [842, 588],
    truckHit: { x: 782, y: 468, w: 235, h: 160, bx: 896, by: 458 },
    plots: [
      { poly: [[198, 96], [386, 196], [206, 304], [44, 200]], vineMask: null, bx: 206, by: 108 },
      { poly: [[224, 424], [410, 524], [236, 632], [42, 522]], vineMask: null, bx: 226, by: 438 },
      { poly: [[850, 48], [1012, 138], [856, 246], [678, 148]], vineMask: null, bx: 846, by: 60 },
      { poly: [[994, 252], [1116, 320], [980, 432], [846, 356]], vineMask: null, bx: 988, by: 266 }
    ],
    belts: [{ x1: 668, y1: 434, x2: 792, y2: 504, kind: 'grape', facId: 'grape_press' }],
    factories: [{ id: 'grape_press', x: 366, y: 178, w: 370, h: 314, bx: 548, by: 198, product: 'juice' }],
    graph: {
      nodes: {
        plot0_gate: [254, 322], plot1_gate: [214, 394], south_west: [396, 506], south_mid: [546, 594],
        truck_gate: [738, 572], east_mid: [848, 476], plot3_gate: [826, 380], plot2_gate: [766, 278], factory_desk: [528, 408]
      },
      edges: [
        ['plot0_gate', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'], ['south_mid', 'truck_gate'],
        ['truck_gate', 'east_mid'], ['east_mid', 'plot3_gate'], ['plot3_gate', 'plot2_gate'], ['south_mid', 'factory_desk']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { vineyard_field: 'plot1_gate', grape_press: 'factory_desk', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_mid', 'plot3_gate', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'plot3_gate', 'east_mid', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate', 'plot0_gate']
    }
  }
};

function findRoadPath(graph, fromNode, toNode) {
  if (!graph || !graph.nodes[toNode]) return [];
  if (!fromNode || !graph.nodes[fromNode] || fromNode === toNode) return [graph.nodes[toNode]];
  const adj = {};
  for (const k of Object.keys(graph.nodes)) adj[k] = [];
  for (const [a, b] of graph.edges) {
    adj[a]?.push(b);
    adj[b]?.push(a);
  }
  const queue = [[fromNode]];
  const visited = new Set([fromNode]);
  while (queue.length > 0) {
    const path = queue.shift();
    const cur = path[path.length - 1];
    if (cur === toNode) return path.map(n => graph.nodes[n]);
    for (const nxt of adj[cur] || []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push([...path, nxt]);
      }
    }
  }
  return [graph.nodes[fromNode], graph.nodes[toNode]];
}

function buildPolylineMetrics(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > 0.01) {
      segs.push({ x1, y1, x2, y2, len, start: total });
      total += len;
    }
  }
  return { segs, total };
}

function samplePolyline(metrics, dist) {
  if (!metrics.segs.length) return { x: 0, y: 0, dx: 1 };
  const clamped = Math.max(0, Math.min(metrics.total, dist));
  for (const s of metrics.segs) {
    if (clamped <= s.start + s.len) {
      const t = (clamped - s.start) / s.len;
      return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t, dx: s.x2 - s.x1 };
    }
  }
  const last = metrics.segs[metrics.segs.length - 1];
  return { x: last.x2, y: last.y2, dx: last.x2 - last.x1 };
}

function formatTimerShort(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function polyStr(poly) {
  return poly.map(([x, y]) => `${x},${y}`).join(' ');
}

function bilerpDiamond(poly, u, v) {
  const [N, E, S, W] = poly;
  const x = (1 - u) * (1 - v) * N[0] + u * (1 - v) * E[0] + u * v * S[0] + (1 - u) * v * W[0];
  const y = (1 - u) * (1 - v) * N[1] + u * (1 - v) * E[1] + u * v * S[1] + (1 - u) * v * W[1];
  return [x, y];
}

// ==========================================
// 1. PLAYER CUSTOM BEAN-CHIBI AVATAR (WITH CONTEXTUAL WORK ANIMATIONS)
// ==========================================
function ChibiAvatarArtwork({ avatar = {}, animated = false, workMode = 'idle_work', cropKind = 'tomato' }) {
  const skinHex = (ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar?.skin) || ESSAY_TOWN_WARDROBE.skins[0]).hex;
  const hairHex = (ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar?.hairColor) || ESSAY_TOWN_WARDROBE.hairColors[0]).hex;
  const outfit = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar?.outfit) || ESSAY_TOWN_WARDROBE.outfits[0];
  const hairStyle = avatar?.hairStyle || 'bob';
  const acc = avatar?.accessory || 'none';
  const ink = P.outline;
  const isFarmerPlaid = outfit.id === 'farmer';

  const bodyAnimClass = !animated
    ? undefined
    : workMode === 'walking' ? 'et-hero-walking'
      : workMode === 'harvesting' ? 'et-hero-harvest'
        : workMode === 'planting' ? 'et-hero-bend' : 'et-hero-waddle';

  const stepLClass = animated ? (workMode === 'walking' ? 'et-step-fast-l' : 'et-step-l') : undefined;
  const stepRClass = animated ? (workMode === 'walking' ? 'et-step-fast-r' : 'et-step-r') : undefined;
  const armLClass = animated ? (workMode === 'walking' ? 'et-arm-fast-l' : 'et-arm-l') : undefined;
  const armRClass = animated
    ? (workMode === 'walking' ? 'et-arm-fast-r' : (workMode === 'selling' ? 'et-arm-wave' : 'et-arm-work'))
    : undefined;

  return (
    <g className={bodyAnimClass}>
      <ellipse cx="32" cy="61" rx="15" ry="5" fill={ink} opacity="0.24" />
      <g className={stepLClass}><ellipse cx="24" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" /></g>
      <g className={stepRClass}><ellipse cx="40" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" /></g>
      <path d="M17 41 C17 34, 47 34, 47 41 L48 52 C48 56, 16 56, 16 52 Z" fill={isFarmerPlaid ? '#d96b52' : outfit.color} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
      {isFarmerPlaid ? (
        <g opacity="0.65">
          <line x1="25" y1="36" x2="25" y2="55" stroke="#fff8e7" strokeWidth="1.6" />
          <line x1="39" y1="36" x2="39" y2="55" stroke="#fff8e7" strokeWidth="1.6" />
          <line x1="17" y1="45" x2="47" y2="45" stroke="#7f1d1d" strokeWidth="1.6" />
          <circle cx="25" cy="40" r="1.6" fill="#fde047" />
          <circle cx="39" cy="40" r="1.6" fill="#fde047" />
        </g>
      ) : (
        <path d="M23 39 L41 39 L42 54 L22 54 Z" fill={outfit.accent} opacity="0.88" />
      )}
      <g className={armLClass}><ellipse cx="14.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" /></g>
      <g className={armRClass}>
        <ellipse cx="49.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
        {animated && workMode === 'watering' && (
          <g transform="translate(53, 44) rotate(26)">
            <rect x="-5" y="-5" width="12" height="9" rx="2.5" fill="#38bdf8" stroke={ink} strokeWidth="1.6" />
            <line x1="7" y1="-2" x2="14" y2="-5" stroke="#0284c7" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="15" cy="-5" r="2" fill="#7dd3fc" stroke={ink} strokeWidth="1" />
            <circle cx="17" cy="2" r="1.9" fill="#38bdf8" className="et-drop-fall" />
            <circle cx="19" cy="4" r="1.7" fill="#7dd3fc" className="et-drop-fall" style={{ animationDelay: '-0.25s' }} />
            <circle cx="15" cy="5" r="1.5" fill="#38bdf8" className="et-drop-fall" style={{ animationDelay: '-0.48s' }} />
          </g>
        )}
        {animated && workMode === 'planting' && (
          <g transform="translate(52, 46)">
            <circle cx="2" cy="1" r="2.2" fill="#fde047" stroke={ink} strokeWidth="1" className="et-seed-drop" />
            <circle cx="6" cy="0" r="2" fill="#eab308" stroke={ink} strokeWidth="1" className="et-seed-drop" style={{ animationDelay: '-0.28s' }} />
            <circle cx="4" cy="3" r="1.9" fill="#facc15" stroke={ink} strokeWidth="1" className="et-seed-drop" style={{ animationDelay: '-0.52s' }} />
          </g>
        )}
        {animated && workMode === 'crafting' && (
          <g transform="translate(53, 40) rotate(-18)">
            <rect x="-1.8" y="-8" width="3.6" height="14" rx="1.4" fill="#94a3b8" stroke={ink} strokeWidth="1.4" />
            <circle cx="0" cy="-9" r="3.6" fill="#cbd5e1" stroke={ink} strokeWidth="1.4" />
            <circle cx="4" cy="-12" r="2" fill="#fde047" className="et-sparkle" />
          </g>
        )}
        {animated && workMode === 'idle_work' && (
          <g transform="translate(52, 41) rotate(-14)">
            <rect x="-4" y="-6" width="8" height="10" rx="1.5" fill="#fff8e7" stroke={ink} strokeWidth="1.4" />
            <line x1="-2" y1="-2" x2="2" y2="-2" stroke="#0284c7" strokeWidth="1.3" />
            <line x1="-2" y1="1" x2="2" y2="1" stroke="#0284c7" strokeWidth="1.3" />
          </g>
        )}
        {animated && workMode === 'selling' && (
          <g transform="translate(56, 36)">
            <circle cx="0" cy="0" r="4.8" fill="#facc15" stroke={ink} strokeWidth="1.3" className="et-sparkle" />
            <text x="0" y="2.6" textAnchor="middle" fontSize="6.5" fontWeight="900" fill={ink}>$</text>
          </g>
        )}
      </g>
      {animated && workMode === 'harvesting' && (
        <g transform="translate(32, -2)">
          <circle cx="0" cy="0" r="6.8" fill={cropKind === 'grape' ? '#9333ea' : (cropKind === 'wheat' ? '#eab308' : (cropKind === 'carrot' || cropKind === 'pumpkin' ? '#f97316' : '#ef4444'))} stroke={ink} strokeWidth="1.7" />
          <circle cx="-11" cy="-3" r="2.2" fill="#fde047" className="et-sparkle" />
          <circle cx="11" cy="-4" r="2" fill="#fff8e7" className="et-sparkle" style={{ animationDelay: '-0.4s' }} />
        </g>
      )}
      {hairStyle === 'ponytail' && <ellipse cx="50" cy="24" rx="6.5" ry="9" fill={hairHex} stroke={ink} strokeWidth="2.1" transform="rotate(20 50 24)" />}
      {hairStyle === 'bob' && <rect x="11" y="13" width="42" height="25" rx="14" fill={hairHex} stroke={ink} strokeWidth="2.3" />}
      {hairStyle === 'bun' && <circle cx="32" cy="8.5" r="7.5" fill={hairHex} stroke={ink} strokeWidth="2.1" />}
      <rect x="13" y="12" width="38" height="27.5" rx="14" fill={skinHex} stroke={ink} strokeWidth="2.5" />
      <path d="M13 24 C13 10, 51 10, 51 24 C47 17.5, 42 18, 38 20 C34 15.5, 29 16, 25 20 C21 17.5, 16.5 18, 13 24 Z" fill={hairHex} stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
      <g className={animated ? 'et-eye-blink' : undefined}>
        <circle cx="24" cy="27.5" r="2.3" fill={ink} />
        <circle cx="40" cy="27.5" r="2.3" fill={ink} />
      </g>
      <ellipse cx="19.5" cy="31" rx="3" ry="1.6" fill="#fca5a5" opacity="0.85" />
      <ellipse cx="44.5" cy="31" rx="3" ry="1.6" fill="#fca5a5" opacity="0.85" />
      <path d="M29.5 32 Q32 34.5 34.5 32" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
      {acc === 'glasses' && (
        <g fill="none" stroke={ink} strokeWidth="1.9">
          <circle cx="24" cy="27.5" r="5" /><circle cx="40" cy="27.5" r="5" /><line x1="29" y1="27.5" x2="35" y2="27.5" />
        </g>
      )}
      {acc === 'straw_hat' && (
        <g>
          <ellipse cx="32" cy="14" rx="22" ry="6.2" fill="#f5c967" stroke={ink} strokeWidth="2.2" />
          <path d="M19 14 C19 3, 45 3, 45 14 Z" fill="#f2b84b" stroke={ink} strokeWidth="2.2" />
          <rect x="19" y="10.2" width="26" height="3.6" fill={P.roofRed} stroke={ink} strokeWidth="1.2" />
        </g>
      )}
      {acc === 'chef_hat' && (
        <g>
          <rect x="20" y="9" width="24" height="7" rx="2.5" fill="#fff8e7" stroke={ink} strokeWidth="2" />
          <circle cx="24" cy="7" r="5.5" fill="#fff8e7" stroke={ink} strokeWidth="2" />
          <circle cx="32" cy="5.5" r="6" fill="#fff8e7" stroke={ink} strokeWidth="2" />
          <circle cx="40" cy="7" r="5.5" fill="#fff8e7" stroke={ink} strokeWidth="2" />
        </g>
      )}
      {acc === 'crown' && (
        <path d="M19 14 L21 4 L28 10 L32 2 L36 10 L43 4 L45 14 Z" fill="#facc15" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      )}
    </g>
  );
}

export function ChibiAvatarSvg({ avatar = {}, size = 50, animated = false, workMode = 'idle_work', className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 68" className={className} aria-hidden="true">
      <ChibiAvatarArtwork avatar={avatar} animated={animated} workMode={workMode} />
    </svg>
  );
}

// ==========================================
// 2. DYNAMIC HARVESTER NPC (EMPTY BASKET GOING OUT, FULL BASKET RETURNING!)
// ==========================================
function HarvesterNpcArtwork({ cropColor = '#ef4444', fillRef = null }) {
  const ink = P.outline;
  return (
    <g transform="translate(-28, -42) scale(0.9)">
      <ellipse cx="32" cy="60" rx="16" ry="5" fill={ink} opacity="0.22" />
      <ellipse cx="24" cy="55" rx="5" ry="3.8" fill="#7a5030" stroke={ink} strokeWidth="2" />
      <ellipse cx="40" cy="55" rx="5" ry="3.8" fill="#7a5030" stroke={ink} strokeWidth="2" />
      <path d="M17 40 C17 34, 47 34, 47 40 L48 52 C48 55, 16 55, 16 52 Z" fill="#f472b6" stroke={ink} strokeWidth="2.3" />
      <path d="M23 39 L41 39 L42 53 L22 53 Z" fill="#fff8e7" opacity="0.92" />
      <rect x="13" y="13" width="38" height="26" rx="13" fill="#fde2cc" stroke={ink} strokeWidth="2.4" />
      <path d="M13 24 C13 10, 51 10, 51 24 C46 17, 41 18, 36 20 C32 16, 27 16, 22 20 C18 17, 15 19, 13 24 Z" fill="#7c2d12" stroke={ink} strokeWidth="2" />
      <circle cx="24" cy="27" r="2.2" fill={ink} />
      <circle cx="40" cy="27" r="2.2" fill={ink} />
      <ellipse cx="19.5" cy="30.5" rx="2.8" ry="1.5" fill="#fca5a5" />
      <ellipse cx="44.5" cy="30.5" rx="2.8" ry="1.5" fill="#fca5a5" />
      <path d="M29.5 31.5 Q32 34 34.5 31.5" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
      {/* Woven Basket held in front */}
      <g transform="translate(36, 40)">
        {/* Dynamic Crop Pile (toggled empty/full by RAF loop without re-render!) */}
        <g ref={fillRef} style={{ display: 'none' }}>
          <circle cx="6" cy="2" r="5" fill={cropColor} stroke={ink} strokeWidth="1.3" />
          <circle cx="13" cy="1" r="5.2" fill={cropColor} stroke={ink} strokeWidth="1.3" />
          <circle cx="19" cy="3" r="4.8" fill={cropColor} stroke={ink} strokeWidth="1.3" />
          <circle cx="10" cy="-2" r="4" fill="#fde047" opacity="0.45" />
        </g>
        <path d="M0 4 L25 4 L21 15 L4 15 Z" fill="#d49a68" stroke={ink} strokeWidth="1.9" strokeLinejoin="round" />
        <line x1="3" y1="8.5" x2="22" y2="8.5" stroke="#9c6b43" strokeWidth="1.4" />
        <line x1="9" y1="4" x2="9" y2="15" stroke="#9c6b43" strokeWidth="1.2" />
        <line x1="16" y1="4" x2="16" y2="15" stroke="#9c6b43" strokeWidth="1.2" />
        <path d="M3 4 Q12.5 -8 22 4" fill="none" stroke="#9c6b43" strokeWidth="1.8" />
      </g>
    </g>
  );
}

// ==========================================
// 3. REGION-SPECIFIC ANIMATED CHEF (UNIQUE WORK ANIMATION PER REGION!)
// ==========================================
function RegionChefArtwork({ regionId = 'tomato_education', x = 388, y = 376, level = 1 }) {
  const ink = P.outline;
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className="et-hero-waddle" style={{ animationDuration: '0.9s' }}>
        <g transform="translate(-28, -46) scale(0.92)">
          <ellipse cx="32" cy="60" rx="15" ry="5" fill={ink} opacity="0.24" />
          <ellipse cx="24" cy="55" rx="5" ry="3.8" fill="#475569" stroke={ink} strokeWidth="2" />
          <ellipse cx="40" cy="55" rx="5" ry="3.8" fill="#475569" stroke={ink} strokeWidth="2" />
          <path d="M17 40 C17 34, 47 34, 47 40 L48 52 C48 55, 16 55, 16 52 Z" fill="#fff8e7" stroke={ink} strokeWidth="2.3" />
          <path d="M23 41 L41 41 L42 53 L22 53 Z" fill="#dc2626" opacity="0.88" />
          <rect x="13" y="14" width="38" height="25" rx="13" fill="#fcd9b6" stroke={ink} strokeWidth="2.4" />
          <g className="et-eye-blink">
            <circle cx="24" cy="27.5" r="2.2" fill={ink} />
            <circle cx="40" cy="27.5" r="2.2" fill={ink} />
          </g>
          <path d="M29.5 32 Q32 34.5 34.5 32" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
          {/* Tall Chef Hat */}
          <rect x="19" y="10" width="26" height="7" rx="2.5" fill="#ffffff" stroke={ink} strokeWidth="2" />
          <circle cx="24" cy="7" r="5.8" fill="#ffffff" stroke={ink} strokeWidth="2" />
          <circle cx="32" cy="5" r="6.4" fill="#ffffff" stroke={ink} strokeWidth="2" />
          <circle cx="40" cy="7" r="5.8" fill="#ffffff" stroke={ink} strokeWidth="2" />

          {/* Unique animated workstation prop per region */}
          <g className="et-arm-work">
            {regionId === 'tomato_education' && (
              <g transform="translate(50, 44)">
                <circle cx="0" cy="0" r="6.2" fill="#ef4444" stroke={ink} strokeWidth="1.5" />
                <circle cx="-5" cy="-6" r="2.3" fill="#7dd3fc" stroke="#0284c7" strokeWidth="1" className="et-drop-fall" />
                <circle cx="5" cy="-5" r="2" fill="#bae6fd" stroke="#0284c7" strokeWidth="0.9" className="et-drop-fall" style={{ animationDelay: '-0.3s' }} />
                <circle cx="0" cy="-10" r="2.6" fill="#e0f2fe" opacity="0.9" className="et-steam" />
              </g>
            )}
            {regionId === 'wheat_environment' && (
              <g transform="translate(50, 45)">
                <ellipse cx="0" cy="1" rx="8" ry="5" fill="#fef3c7" stroke={ink} strokeWidth="1.6" />
                <circle cx="-4" cy="-6" r="3" fill="#ffffff" opacity="0.85" className="et-steam" />
                <circle cx="5" cy="-8" r="2.2" fill="#fb923c" className="et-sparkle" />
              </g>
            )}
            {regionId === 'dairy_cheese' && (
              <g transform="translate(50, 43)">
                <rect x="-5" y="-4" width="10" height="9" rx="2" fill="#facc15" stroke={ink} strokeWidth="1.5" />
                <line x1="0" y1="-11" x2="0" y2="-4" stroke="#7a5030" strokeWidth="2.5" />
                <circle cx="6" cy="-6" r="2" fill="#fef9c3" className="et-drop-fall" />
              </g>
            )}
            {regionId === 'coffee_cafe' && (
              <g transform="translate(50, 42)">
                <rect x="-5" y="-4" width="10" height="10" rx="2" fill="#78350f" stroke={ink} strokeWidth="1.5" />
                <path d="M5 -2 Q9 0 5 4" fill="none" stroke={ink} strokeWidth="1.5" />
                <circle cx="0" cy="-10" r="3" fill="#fff8e7" opacity="0.85" className="et-steam" />
                <circle cx="3" cy="-15" r="2.4" fill="#fff8e7" opacity="0.7" className="et-steam" style={{ animationDelay: '-0.8s' }} />
              </g>
            )}
            {regionId === 'carrot_garden' && (
              <g transform="translate(50, 44)">
                <ellipse cx="0" cy="0" rx="7" ry="3.2" fill="#f97316" stroke={ink} strokeWidth="1.4" />
                <circle cx="6" cy="-4" r="2.2" fill="#fb923c" stroke={ink} strokeWidth="0.9" className="et-seed-drop" />
                <circle cx="-4" cy="-6" r="2" fill="#7dd3fc" className="et-drop-fall" />
              </g>
            )}
            {regionId === 'mushroom_forest' && (
              <g transform="translate(50, 44)">
                <path d="M-6 2 Q0 -8 6 2 Z" fill="#b45309" stroke={ink} strokeWidth="1.4" />
                <rect x="-2" y="2" width="4" height="5" fill="#fef3c7" stroke={ink} strokeWidth="1.2" />
                <circle cx="0" cy="-9" r="2.2" fill="#fde047" className="et-sparkle" />
              </g>
            )}
            {regionId === 'vineyard_cellar' && (
              <g transform="translate(50, 44)">
                <circle cx="-2" cy="-2" r="3.4" fill="#9333ea" stroke={ink} strokeWidth="1.1" />
                <circle cx="3" cy="-2" r="3.4" fill="#7e22ce" stroke={ink} strokeWidth="1.1" />
                <circle cx="0.5" cy="2" r="3.4" fill="#a855f7" stroke={ink} strokeWidth="1.1" />
                <circle cx="4" cy="6" r="2" fill="#a855f7" className="et-drop-fall" />
              </g>
            )}
          </g>
        </g>
      </g>
      <AutoBadge label={`Bếp Lv.${level}`} color="#d97706" y={-58} />
    </g>
  );
}

// ==========================================
// 5-STAGE PROGRESSIVE CROP GROWTH OVERLAY
// ==========================================
function PlotSoilStageOverlay({ zone, plot, nowMs, kind = 'tomato' }) {
  const { poly, vineMask } = zone;
  const cx = poly.reduce((s, p) => s + p[0], 0) / 4;
  const cy = poly.reduce((s, p) => s + p[1], 0) / 4;

  if (plot && plot.unlocked && plot.state === 'growing') {
    const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
    if (remainMs <= 0) {
      return (
        <g style={{ pointerEvents: 'none' }}>
          <circle cx={cx - 32} cy={cy - 18} r="4.5" fill="#fde047" className="et-sparkle" />
          <circle cx={cx + 28} cy={cy - 10} r="3.5" fill="#fff8e7" className="et-sparkle" style={{ animationDelay: '-0.6s' }} />
          <circle cx={cx} cy={cy + 8} r="4" fill="#fde047" className="et-sparkle" style={{ animationDelay: '-1.1s' }} />
        </g>
      );
    }
  }

  const spots = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      spots.push(bilerpDiamond(poly, 0.22 + c * 0.28, 0.22 + r * 0.28));
    }
  }

  const renderMask = () => vineMask ? (
    <ellipse cx={vineMask.cx} cy={vineMask.cy} rx={vineMask.rx} ry={vineMask.ry} fill={vineMask.fill} opacity="0.96" />
  ) : null;

  const renderBackFence = () => {
    if (!vineMask) return null;
    const [N, E, , W] = poly;
    return (
      <g stroke={P.outline} strokeWidth="2" strokeLinecap="round">
        <line x1={W[0] + 6} y1={W[1] - 10} x2={N[0]} y2={N[1] - 10} stroke={P.fenceWood} strokeWidth="6" />
        <line x1={N[0]} y1={N[1] - 10} x2={E[0] - 6} y2={E[1] - 10} stroke={P.fenceWood} strokeWidth="6" />
        <line x1={W[0] + 6} y1={W[1] - 10} x2={N[0]} y2={N[1] - 10} stroke={P.outline} strokeWidth="1.5" />
        <line x1={N[0]} y1={N[1] - 10} x2={E[0] - 6} y2={E[1] - 10} stroke={P.outline} strokeWidth="1.5" />
      </g>
    );
  };

  if (!plot || !plot.unlocked) {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {renderMask()}
        {renderBackFence()}
        <polygon points={polyStr(poly)} fill="#8aa856" stroke="#5f7836" strokeWidth="2.5" opacity="0.96" />
        {spots.slice(0, 6).map(([sx, sy], idx) => (
          <g key={idx} transform={`translate(${sx}, ${sy})`}>
            <path d="M-8 4 Q-4 -8 0 4 Q4 -10 9 4 Z" fill="#6d8d3d" stroke="#4e342e" strokeWidth="1.2" opacity="0.9" />
          </g>
        ))}
        <g transform={`translate(${cx}, ${cy + 4})`}>
          <ellipse cx="0" cy="4" rx="14" ry="8" fill="#7a5030" stroke={P.outline} strokeWidth="2" />
          <ellipse cx="0" cy="0" rx="12" ry="6" fill="#c79563" stroke={P.outline} strokeWidth="1.8" />
          <ellipse cx="0" cy="0" rx="6" ry="3" fill="none" stroke="#8a5a32" strokeWidth="1.2" />
        </g>
      </g>
    );
  }

  if (plot.state === 'empty') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {renderMask()}
        {renderBackFence()}
        <polygon points={polyStr(poly)} fill="#c29563" stroke="#8c6239" strokeWidth="2.5" />
        {[0.22, 0.41, 0.60, 0.79].map((v, i) => {
          const [ax, ay] = bilerpDiamond(poly, 0.08, v);
          const [bx, by] = bilerpDiamond(poly, 0.92, v);
          return <line key={i} x1={ax} y1={ay} x2={bx} y2={by} stroke="#9c6b43" strokeWidth="4.5" strokeLinecap="round" opacity="0.72" />;
        })}
      </g>
    );
  }

  if (plot.state === 'planted') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {renderMask()}
        {renderBackFence()}
        <polygon points={polyStr(poly)} fill="#b1804f" stroke="#7d532d" strokeWidth="2.5" />
        {spots.map(([sx, sy], idx) => (
          <g key={idx} transform={`translate(${sx}, ${sy})`}>
            <ellipse cx="0" cy="2" rx="10" ry="5.5" fill="#825329" stroke="#5d3818" strokeWidth="1.2" />
            <circle cx="-2.5" cy="0" r="2.2" fill="#f3d28f" stroke={P.outline} strokeWidth="0.9" />
            <circle cx="2.5" cy="1" r="2" fill="#f3d28f" stroke={P.outline} strokeWidth="0.9" />
            <circle cx="0" cy="-2" r="2" fill="#e6b85c" stroke={P.outline} strokeWidth="0.9" />
          </g>
        ))}
      </g>
    );
  }

  const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
  const totalDur = Math.max(1000, Number(plot.durationMs) || 15000);
  const pct = Math.max(0, Math.min(1, 1 - remainMs / totalDur));
  const ripeColor = kind === 'grape' ? '#a855f7' : (kind === 'wheat' ? '#facc15' : (kind === 'carrot' || kind === 'pumpkin' ? '#fb923c' : '#facc15'));

  return (
    <g style={{ pointerEvents: 'none' }}>
      {renderMask()}
      {renderBackFence()}
      <polygon points={polyStr(poly)} fill="#8b5c34" stroke="#5c3a1e" strokeWidth="2.5" />
      {spots.map(([sx, sy], idx) => {
        if (pct < 0.35) {
          return (
            <g key={idx} transform={`translate(${sx}, ${sy})`}>
              <ellipse cx="0" cy="3" rx="8.5" ry="4.5" fill="#5e3a1c" opacity="0.85" />
              <line x1="0" y1="2" x2="0" y2="-8" stroke="#4ade80" strokeWidth="2.6" strokeLinecap="round" />
              <ellipse cx="-4.5" cy="-9" rx="4.5" ry="2.6" fill="#4ade80" stroke="#166534" strokeWidth="1.2" transform="rotate(-24 -4.5 -9)" />
              <ellipse cx="4.5" cy="-9" rx="4.5" ry="2.6" fill="#86efac" stroke="#166534" strokeWidth="1.2" transform="rotate(24 4.5 -9)" />
            </g>
          );
        }
        if (pct < 0.7) {
          return (
            <g key={idx} transform={`translate(${sx}, ${sy})`}>
              <ellipse cx="0" cy="4" rx="10" ry="5" fill="#5e3a1c" opacity="0.7" />
              <circle cx="-5" cy="-8" r="6.8" fill="#22c55e" stroke="#14532d" strokeWidth="1.4" />
              <circle cx="5" cy="-10" r="6.5" fill="#4ade80" stroke="#14532d" strokeWidth="1.4" />
              <circle cx="0" cy="-16" r="7" fill="#16a34a" stroke="#14532d" strokeWidth="1.4" />
            </g>
          );
        }
        return (
          <g key={idx} transform={`translate(${sx}, ${sy})`}>
            <ellipse cx="0" cy="4" rx="10" ry="5" fill="#5e3a1c" opacity="0.65" />
            <circle cx="-6" cy="-10" r="7.2" fill="#16a34a" stroke="#14532d" strokeWidth="1.4" />
            <circle cx="6" cy="-12" r="6.8" fill="#22c55e" stroke="#14532d" strokeWidth="1.4" />
            <circle cx="0" cy="-20" r="7.8" fill="#15803d" stroke="#14532d" strokeWidth="1.4" />
            <circle cx="-3" cy="-14" r="3.4" fill={ripeColor} stroke={P.outline} strokeWidth="1.1" />
            <circle cx="4" cy="-9" r="3" fill={ripeColor} stroke={P.outline} strokeWidth="1.1" />
          </g>
        );
      })}
    </g>
  );
}

// ==========================================
// BUBBLES, TIMERS, BELT ITEMS & HELPERS
// ==========================================
function CozyStatusBubble({ x, y, type = 'task', product = 'tomato', className = 'et-bob' }) {
  const bgMap = { task: '#fde047', harvest: '#fff8e7', happy: '#34d399', happy_blue: '#38bdf8', effort: '#fb923c', water: '#38bdf8' };
  const bg = bgMap[type] || '#fff8e7';
  const colorMap = { tomato: '#ef4444', wheat: '#eab308', milk: '#f8fafc', pumpkin: '#f97316', carrot: '#f97316', mushroom: '#b45309', grape: '#9333ea', juice: '#fb923c', can: '#ef4444', bread: '#e6a84c', cheese: '#facc15', coffee: '#78350f' };
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className={className}>
        <polygon points="-4,10 4,10 0,18" fill={bg} stroke={P.outline} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="0" cy="0" r="14" fill={bg} stroke={P.outline} strokeWidth="2.3" />
        {type === 'task' && <g><rect x="-2.2" y="-7.5" width="4.4" height="9.5" rx="2" fill={P.outline} /><circle cx="0" cy="5.8" r="2.2" fill={P.outline} /></g>}
        {type === 'water' && <path d="M0 -7.5 Q6.5 1 0 7.5 Q-6.5 1 0 -7.5 Z" fill="#e0f2fe" stroke={P.outline} strokeWidth="1.7" />}
        {(type === 'happy' || type === 'happy_blue') && (
          <g><circle cx="-4" cy="-2" r="1.7" fill={P.outline} /><circle cx="4" cy="-2" r="1.7" fill={P.outline} /><path d="M-5.5 2.5 Q0 7.5 5.5 2.5" fill="none" stroke={P.outline} strokeWidth="2" strokeLinecap="round" /></g>
        )}
        {type === 'effort' && (
          <g><circle cx="-4" cy="-2" r="1.6" fill={P.outline} /><circle cx="4" cy="-2" r="1.6" fill={P.outline} /><path d="M-4 4 Q0 2 4 4" fill="none" stroke={P.outline} strokeWidth="1.8" strokeLinecap="round" /><path d="M8 -8 Q11 -4 8 -2 Q5 -4 8 -8 Z" fill="#38bdf8" stroke={P.outline} strokeWidth="1" /></g>
        )}
        {type === 'harvest' && product === 'coin' && (
          <g><circle cx="0" cy="0" r="6.8" fill="#facc15" stroke={P.outline} strokeWidth="1.7" /><text x="0" y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={P.outline}>$</text></g>
        )}
        {type === 'harvest' && product !== 'coin' && (
          <circle cx="0" cy="0.5" r="6.4" fill={colorMap[product] || '#ef4444'} stroke={P.outline} strokeWidth="1.7" />
        )}
      </g>
    </g>
  );
}

function FarmPlotBadge({ x, y, plot, index, nowMs, productKind = 'tomato', showCost = true }) {
  if (!plot || !plot.unlocked) {
    const cost = ESSAY_TOWN_PLOT_COSTS[index] ?? 85;
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-42" y="-13" width="84" height="26" rx="10" fill="#9c6b43" stroke="#fff8e7" strokeWidth="2" />
        <rect x="-43" y="-14" width="86" height="28" rx="11" fill="none" stroke={P.outline} strokeWidth="2" />
        <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff8e7">
          {showCost ? `Mở · ${cost} Xu` : 'Chưa mở'}
        </text>
      </g>
    );
  }
  if (plot.state === 'empty') {
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-36" y="-11" width="72" height="20" rx="8" fill="#fff8e7" stroke={P.outline} strokeWidth="1.8" opacity="0.94" />
        <text x="0" y="2.5" textAnchor="middle" fontSize="10" fontWeight="800" fill={P.outline}>Đất trống</text>
        <CozyStatusBubble x={0} y={-28} type="task" />
      </g>
    );
  }
  if (plot.state === 'planted') {
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-36" y="-11" width="72" height="20" rx="8" fill="#e0f2fe" stroke={P.outline} strokeWidth="1.8" opacity="0.96" />
        <text x="0" y="2.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0369a1">Cần tưới</text>
        <CozyStatusBubble x={0} y={-28} type="water" />
      </g>
    );
  }
  const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
  if (remainMs > 0) {
    const totalDur = Math.max(1000, Number(plot.durationMs) || 15000);
    const pct = Math.max(0, Math.min(1, 1 - remainMs / totalDur));
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-38" y="-15" width="76" height="30" rx="11" fill="#14532d" stroke="#fff8e7" strokeWidth="2.2" />
        <rect x="-39" y="-16" width="78" height="32" rx="12" fill="none" stroke={P.outline} strokeWidth="1.9" />
        <text x="0" y="0" textAnchor="middle" fontSize="11" fontWeight="900" fill="#dcfce7">{formatTimerShort(remainMs)}</text>
        <rect x="-28" y="6" width="56" height="5" rx="2.5" fill="#052e16" />
        <rect x="-28" y="6" width={Math.max(4, Math.round(56 * pct))} height="5" rx="2.5" fill="#4ade80" />
      </g>
    );
  }
  return <CozyStatusBubble x={x} y={y} type="harvest" product={productKind} />;
}

function FactoryBadgePill({ x, y, level = 1, busy = false, ready = false, remainMs = 0, product = 'juice' }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <g transform={`translate(${x}, ${y})`}>
        <rect x="-24" y="-11" width="48" height="22" rx="9" fill={level >= 3 ? '#fde047' : '#fff8e7'} stroke={P.outline} strokeWidth="2.2" />
        <text x="0" y="4" textAnchor="middle" fontSize="10.5" fontWeight="900" fill={P.outline}>Lv.{level}</text>
      </g>
      {busy && (
        <g transform={`translate(${x}, ${y - 28})`}>
          <rect x="-28" y="-11" width="56" height="22" rx="9" fill="#14532d" stroke="#fff8e7" strokeWidth="2" />
          <text x="0" y="4" textAnchor="middle" fontSize="10" fontWeight="900" fill="#dcfce7">{formatTimerShort(remainMs)}</text>
        </g>
      )}
      {ready && <CozyStatusBubble x={x} y={y - 34} type="harvest" product={product} />}
    </g>
  );
}

function AnimatedBeltItems({ x1, y1, x2, y2, count = 3, duration = 2.6, kind = 'tomato' }) {
  const fillMap = {
    tomato: '#ef4444', juice: '#fb923c', crate: '#d49a68', wheat: '#eab308', dough: '#fef3c7',
    bread: '#e6a84c', cheese: '#facc15', pumpkin: '#f97316', carrot: '#f97316', mushroom: '#b45309', grape: '#9333ea'
  };
  return (
    <g style={{ pointerEvents: 'none' }}>
      {Array.from({ length: count }).map((_, i) => {
        const delay = `${-(duration / count) * i}s`;
        const style = { '--et-x1': `${x1}px`, '--et-y1': `${y1}px`, '--et-x2': `${x2}px`, '--et-y2': `${y2}px`, animationDuration: `${duration}s`, animationDelay: delay };
        return (
          <g key={i} className="et-conveyor-item" style={style}>
            {kind === 'crate' ? (
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="8.5" rx="10.5" ry="3.8" fill={P.outline} opacity="0.3" />
                <rect x="-10" y="-8.5" width="20" height="17" rx="2.8" fill="#d49a68" stroke={P.outline} strokeWidth="2" />
                <rect x="-6.5" y="-6.5" width="13" height="3.8" rx="1" fill="#ef4444" opacity="0.9" />
              </g>
            ) : kind === 'juice' ? (
              <g transform="translate(0, -1)">
                <rect x="-5.5" y="-6.5" width="11" height="14" rx="2.8" fill="#fb923c" stroke={P.outline} strokeWidth="1.8" />
                <rect x="-3" y="-10" width="6" height="4.2" rx="1.2" fill="#fde047" stroke={P.outline} strokeWidth="1.3" />
              </g>
            ) : (
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="6" rx="7.5" ry="2.8" fill={P.outline} opacity="0.28" />
                <circle cx="0" cy="-1" r="8" fill={fillMap[kind] || '#ef4444'} stroke={P.outline} strokeWidth="2" />
                <circle cx="-2.4" cy="-3.2" r="2" fill="#ffffff" opacity="0.55" />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

function AutoBadge({ label, color = '#16a34a', y = -52 }) {
  return (
    <g transform={`translate(0, ${y})`} style={{ pointerEvents: 'none' }}>
      <rect x="-27" y="-9" width="54" height="17" rx="8" fill={color} stroke="#fff8e7" strokeWidth="1.8" />
      <text x="0" y="3" textAnchor="middle" fontSize="9" fontWeight="900" fill="#ffffff">{label}</text>
    </g>
  );
}

// ==========================================
// MAIN 7-REGION ILLUSTRATED DIORAMA MAP
// - ZERO default NPCs (only appear when hired!)
// - Dynamic empty/full basket on Harvester
// - Unique animated Chef per region
// - Blurred locked scenes
// - Student fog-of-war (only shows unlocked + 1 next region + "+N vùng bí ẩn")
// ==========================================
export default function EssayTownIsoMap({
  activeRegionId = 'tomato_education',
  avatar = {},
  factories = {},
  helpers = {},
  inventory = {},
  isStaff = false,
  isVisitMode = false,
  lastAction = null,
  lastGradeScore = null,
  nowMs = 0,
  onClickLockedZone = null,
  onPlotClick = null,
  onSelectRegion = null,
  onSelectZone = null,
  plots = {},
  regionMastery = null,
  sentenceScores = {},
  topHud = null,
  unlockedChains = ['tomato_education']
}) {
  const [hoveredZone, setHoveredZone] = useState(null);
  const [regionOverride, setRegionOverride] = useState(null);
  const [heroWorkMode, setHeroWorkMode] = useState('idle_work');
  const currentRegion = ESSAY_TOWN_REGION_ORDER.includes(onSelectRegion ? activeRegionId : (regionOverride || activeRegionId))
    ? (onSelectRegion ? activeRegionId : (regionOverride || activeRegionId))
    : 'tomato_education';

  const visual = REGION_VISUALS[currentRegion] || REGION_VISUALS.tomato_education;
  const meta = ESSAY_TOWN_REGIONS_META[currentRegion] || ESSAY_TOWN_REGIONS_META.tomato_education;
  const isRegionUnlocked = unlockedChains.includes(currentRegion);
  const curIdx = ESSAY_TOWN_REGION_ORDER.indexOf(currentRegion);
  const prevId = curIdx > 0 ? ESSAY_TOWN_REGION_ORDER[curIdx - 1] : null;
  const prevMeta = prevId ? ESSAY_TOWN_REGIONS_META[prevId] : null;
  const prevMastery = prevId ? regionMastery?.[prevId] : null;

  // Refs for zero-rerender 60 FPS RAF movement & dynamic harvester basket
  const heroGroupRef = useRef(null);
  const heroFlipRef = useRef(null);
  const heroStateRef = useRef({
    region: 'tomato_education', node: 'factory_desk', x: 478, y: 466, facing: 1,
    path: [], segIdx: 0, segDist: 0, walkPhase: 0, isWalking: false, arrivalWork: 'idle_work', lastActionTs: 0
  });
  const npcCarrierGroupRef = useRef(null);
  const npcCarrierFlipRef = useRef(null);
  const harvesterFillRef = useRef(null);
  const npcPlanterGroupRef = useRef(null);
  const npcPlanterFlipRef = useRef(null);
  const npcStateRef = useRef({ carrierDist: 0, carrierDir: 1, planterDist: 0, planterDir: 1 });

  // Strict hired checks: ZERO NPCs until player hires them!
  const planterHired = Number(helpers?.auto_planter?.level || 0) >= 1 && Boolean(helpers?.auto_planter?.enabled);
  const harvesterHired = Number(helpers?.auto_harvester?.level || 0) >= 1 && Boolean(helpers?.auto_harvester?.enabled);
  const chefHired = Number(helpers?.auto_chef?.level || 0) >= 1 && Boolean(helpers?.auto_chef?.enabled);
  const sellerHired = Number(helpers?.auto_seller?.level || 0) >= 1 && Boolean(helpers?.auto_seller?.enabled);

  // Determine whether Harvester can carry produce on return trip
  const regionPlots = plots?.[currentRegion] || [];
  const hasRipeOrRaw =
    Number(inventory?.[meta.rawProductId] || 0) > 0 ||
    regionPlots.some(p => p?.unlocked && p.state === 'growing' && (p.readyAtMs || 0) <= nowMs);
  const hasRipeOrRawRef = useRef(hasRipeOrRaw);
  useEffect(() => {
    hasRipeOrRawRef.current = hasRipeOrRaw;
  }, [hasRipeOrRaw]);

  // Student Fog-of-War on bottom region bar
  const highestUnlockedIdx = ESSAY_TOWN_REGION_ORDER.reduce(
    (acc, rid, idx) => (unlockedChains.includes(rid) ? Math.max(acc, idx) : acc),
    0
  );
  const visibleRegionIds = isStaff
    ? ESSAY_TOWN_REGION_ORDER
    : ESSAY_TOWN_REGION_ORDER.slice(0, Math.min(ESSAY_TOWN_REGION_ORDER.length, highestUnlockedIdx + 2));
  const hiddenRegionCount = isStaff ? 0 : Math.max(0, ESSAY_TOWN_REGION_ORDER.length - visibleRegionIds.length);

  // Trigger Hero BFS road-path walk
  useEffect(() => {
    const graph = visual.graph;
    if (!graph) return;
    const st = heroStateRef.current;
    if (st.region !== currentRegion) {
      const def = graph.defaultNode;
      const [dx, dy] = graph.nodes[def];
      st.region = currentRegion;
      st.node = def;
      st.x = dx;
      st.y = dy;
      st.path = [];
      st.isWalking = false;
      st.arrivalWork = 'idle_work';
      if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${dx}, ${dy})`);
      npcStateRef.current = { carrierDist: 0, carrierDir: 1, planterDist: 0, planterDir: 1 };
    }
    if (lastAction && lastAction.regionId === currentRegion && lastAction.ts !== st.lastActionTs) {
      st.lastActionTs = lastAction.ts;
      let targetNode = graph.defaultNode;
      if (typeof lastAction.plotIndex === 'number' && graph.plotNodes[lastAction.plotIndex]) {
        targetNode = graph.plotNodes[lastAction.plotIndex];
      } else if (lastAction.zone && graph.zoneNodes[lastAction.zone]) {
        targetNode = graph.zoneNodes[lastAction.zone];
      }
      const pts = findRoadPath(graph, st.node, targetNode);
      st.arrivalWork = lastAction.actionType || 'idle_work';
      st.node = targetNode;
      if (pts.length > 1) {
        pts[0] = [st.x, st.y];
        st.path = pts;
        st.segIdx = 0;
        st.segDist = 0;
        st.isWalking = true;
        setHeroWorkMode('walking');
      } else {
        setHeroWorkMode(st.arrivalWork);
      }
    }
  }, [currentRegion, lastAction, visual.graph]);

  // Unified 60 FPS RAF loop for Hero & hired NPC road patrols + dynamic basket fill
  useEffect(() => {
    if (!isRegionUnlocked) return undefined;
    const graph = visual.graph;
    if (!graph) return undefined;
    const carrierMetrics = buildPolylineMetrics((graph.patrolCarrier || []).map(n => graph.nodes[n]).filter(Boolean));
    const planterMetrics = buildPolylineMetrics((graph.patrolPlanter || []).map(n => graph.nodes[n]).filter(Boolean));
    let rafId = 0;
    let prevTs = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
      prevTs = now;

      // Hero walk
      const st = heroStateRef.current;
      if (st.isWalking && st.path.length > 1) {
        let step = 255 * dt;
        while (step > 0 && st.segIdx < st.path.length - 1) {
          const [ax, ay] = st.path[st.segIdx];
          const [bx, by] = st.path[st.segIdx + 1];
          const segLen = Math.hypot(bx - ax, by - ay);
          if (segLen < 0.01) { st.segIdx += 1; st.segDist = 0; continue; }
          const remain = segLen - st.segDist;
          if (step < remain) {
            st.segDist += step;
            const t = st.segDist / segLen;
            st.x = ax + (bx - ax) * t;
            st.y = ay + (by - ay) * t;
            if (Math.abs(bx - ax) > 0.5) st.facing = bx >= ax ? 1 : -1;
            step = 0;
          } else {
            step -= remain;
            st.segIdx += 1;
            st.segDist = 0;
            st.x = bx;
            st.y = by;
            if (Math.abs(bx - ax) > 0.5) st.facing = bx >= ax ? 1 : -1;
          }
        }
        st.walkPhase += dt * 13;
        const hopY = -Math.abs(Math.sin(st.walkPhase)) * 5.2;
        if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(1)}, ${(st.y + hopY).toFixed(1)})`);
        if (heroFlipRef.current) heroFlipRef.current.setAttribute('transform', `scale(${st.facing}, 1)`);
        if (st.segIdx >= st.path.length - 1) {
          st.isWalking = false;
          st.path = [];
          if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(1)}, ${st.y.toFixed(1)})`);
          setHeroWorkMode(st.arrivalWork || 'idle_work');
        }
      } else if (heroGroupRef.current) {
        heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(1)}, ${st.y.toFixed(1)})`);
      }

      // Hired Harvester patrol + dynamic empty/full basket!
      const nSt = npcStateRef.current;
      if (carrierMetrics.total > 1 && npcCarrierGroupRef.current) {
        nSt.carrierDist += 66 * dt * nSt.carrierDir;
        if (nSt.carrierDist >= carrierMetrics.total) { nSt.carrierDist = carrierMetrics.total; nSt.carrierDir = -1; }
        else if (nSt.carrierDist <= 0) { nSt.carrierDist = 0; nSt.carrierDir = 1; }
        const p = samplePolyline(carrierMetrics, nSt.carrierDist);
        const hop = -Math.abs(Math.sin(nSt.carrierDist * 0.14)) * 4.2;
        const tilt = Math.sin(nSt.carrierDist * 0.14) * 3.5;
        const dir = (p.dx * nSt.carrierDir) >= 0 ? 1 : -1;
        npcCarrierGroupRef.current.setAttribute('transform', `translate(${p.x.toFixed(1)}, ${(p.y + hop).toFixed(1)})`);
        if (npcCarrierFlipRef.current) npcCarrierFlipRef.current.setAttribute('transform', `rotate(${tilt.toFixed(1)}) scale(${dir}, 1)`);
        // Empty basket going OUT to fields (dir===1), FULL basket returning when crops/raw stock exist!
        if (harvesterFillRef.current) {
          harvesterFillRef.current.style.display = (nSt.carrierDir === -1 && hasRipeOrRawRef.current) ? 'inline' : 'none';
        }
      }

      // Hired Planter patrol
      if (planterMetrics.total > 1 && npcPlanterGroupRef.current) {
        nSt.planterDist += 58 * dt * nSt.planterDir;
        if (nSt.planterDist >= planterMetrics.total) { nSt.planterDist = planterMetrics.total; nSt.planterDir = -1; }
        else if (nSt.planterDist <= 0) { nSt.planterDist = 0; nSt.planterDir = 1; }
        const p = samplePolyline(planterMetrics, nSt.planterDist);
        const hop = -Math.abs(Math.sin(nSt.planterDist * 0.14)) * 4.0;
        const tilt = Math.sin(nSt.planterDist * 0.14) * 3.2;
        const dir = (p.dx * nSt.planterDir) >= 0 ? 1 : -1;
        npcPlanterGroupRef.current.setAttribute('transform', `translate(${p.x.toFixed(1)}, ${(p.y + hop).toFixed(1)})`);
        if (npcPlanterFlipRef.current) npcPlanterFlipRef.current.setAttribute('transform', `rotate(${tilt.toFixed(1)}) scale(${dir}, 1)`);
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [currentRegion, isRegionUnlocked, visual.graph, harvesterHired, planterHired]);

  const activeFxBadge = lastAction && (nowMs - (lastAction.ts || 0) < 2600) && lastAction.text ? lastAction : null;
  const hasSellableStock = Object.values(inventory || {}).some(v => (Number(v) || 0) > 0);
  const playerBubbleType = lastGradeScore !== null && lastGradeScore < 6 ? 'effort' : 'happy';
  const activeSceneHref = ESSAY_TOWN_SPRITES[meta.spriteKey] || ESSAY_TOWN_SPRITES.scene_tomato_farm;
  const heroInitPos = visual.graph?.nodes?.[visual.graph.defaultNode] || [478, 466];

  const switchRegion = (rid) => {
    if (!onSelectRegion) setRegionOverride(rid);
    onSelectRegion?.(rid);
  };

  const tooltipContent = useMemo(() => {
    if (!hoveredZone || !ZONE_META[hoveredZone]) return null;
    return { ...ZONE_META[hoveredZone], badge: '' };
  }, [hoveredZone]);

  return (
    <div className="et-map relative w-full aspect-[1120/680] max-h-[640px] mx-auto rounded-2xl border-2 border-[#4e342e]/40 overflow-hidden select-none bg-[#b3c572] shadow-[0_6px_0_rgba(78,52,46,0.2)]">
      <style>{`
        @keyframes et-bob { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-4.5px); } }
        @keyframes et-waddle { 0%, 100% { transform: translateY(0px) rotate(-3deg); } 50% { transform: translateY(-4px) rotate(3deg); } }
        @keyframes et-hero-waddle { 0%, 100% { transform: translateY(0px) rotate(-2deg) scale(1, 1); } 50% { transform: translateY(-2.5px) rotate(2deg) scale(1.02, 0.98); } }
        @keyframes et-hero-walking { 0%, 100% { transform: rotate(-4deg) scale(0.98, 1.03); } 50% { transform: rotate(4deg) scale(1.03, 0.97); } }
        @keyframes et-hero-bend { 0%, 100% { transform: translateY(0px) rotate(0deg); } 50% { transform: translateY(5px) rotate(7deg) scale(1.02, 0.95); } }
        @keyframes et-hero-harvest { 0%, 100% { transform: translateY(0px) scale(1, 1); } 40% { transform: translateY(-7px) scale(0.96, 1.06); } 70% { transform: translateY(1px) scale(1.04, 0.95); } }
        @keyframes et-step-l { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-3px); } }
        @keyframes et-step-r { 0%, 100% { transform: translateY(-3px); } 50% { transform: translateY(0px); } }
        @keyframes et-step-fast-l { 0%, 100% { transform: translateY(1px); } 50% { transform: translateY(-5px); } }
        @keyframes et-step-fast-r { 0%, 100% { transform: translateY(-5px); } 50% { transform: translateY(1px); } }
        @keyframes et-arm-l { 0%, 100% { transform: translateY(0px) rotate(-8deg); transform-origin: 18px 44px; } 50% { transform: translateY(-2px) rotate(10deg); transform-origin: 18px 44px; } }
        @keyframes et-arm-work { 0%, 100% { transform: translateY(0px) rotate(-10deg); transform-origin: 46px 44px; } 50% { transform: translateY(-3px) rotate(18deg); transform-origin: 46px 44px; } }
        @keyframes et-arm-fast-l { 0%, 100% { transform: rotate(-18deg); transform-origin: 18px 44px; } 50% { transform: rotate(18deg); transform-origin: 18px 44px; } }
        @keyframes et-arm-fast-r { 0%, 100% { transform: rotate(18deg); transform-origin: 46px 44px; } 50% { transform: rotate(-18deg); transform-origin: 46px 44px; } }
        @keyframes et-arm-wave { 0%, 100% { transform: rotate(-28deg); transform-origin: 46px 44px; } 50% { transform: rotate(-52deg); transform-origin: 46px 44px; } }
        @keyframes et-drop-fall { 0% { transform: translate(0px, 0px); opacity: 0.95; } 100% { transform: translate(2px, 14px); opacity: 0; } }
        @keyframes et-seed-drop { 0% { transform: translate(0px, 0px); opacity: 1; } 100% { transform: translate(1px, 13px); opacity: 0; } }
        @keyframes et-eye-blink { 0%, 92%, 100% { transform: scaleY(1); transform-origin: 32px 27.5px; } 95% { transform: scaleY(0.12); transform-origin: 32px 27.5px; } }
        @keyframes et-sparkle { 0%, 100% { transform: scale(0.6); opacity: 0.35; } 50% { transform: scale(1.3); opacity: 1; } }
        @keyframes et-steam { 0% { transform: translateY(0px) scale(0.75); opacity: 0.85; } 100% { transform: translateY(-28px) scale(1.55); opacity: 0; } }
        @keyframes et-hero-ring { 0%, 100% { transform: scale(1); opacity: 0.45; } 50% { transform: scale(1.12); opacity: 0.72; } }
        @keyframes et-fx-float { 0% { transform: translate(0px, -64px) scale(0.8); opacity: 0; } 15% { transform: translate(0px, -78px) scale(1.06); opacity: 1; } 85% { transform: translate(0px, -96px) scale(1); opacity: 1; } 100% { transform: translate(0px, -110px) scale(0.9); opacity: 0; } }
        @keyframes et-conveyor-slide { 0% { transform: translate(var(--et-x1), var(--et-y1)); opacity: 0; } 8% { opacity: 1; } 92% { opacity: 1; } 100% { transform: translate(var(--et-x2), var(--et-y2)); opacity: 0; } }
        .et-bob { animation: et-bob 1.3s ease-in-out infinite; }
        .et-waddle { animation: et-waddle 0.95s ease-in-out infinite; transform-origin: center bottom; }
        .et-hero-waddle { animation: et-hero-waddle 1.3s ease-in-out infinite; transform-origin: 32px 58px; }
        .et-hero-walking { animation: et-hero-walking 0.3s ease-in-out infinite; transform-origin: 32px 58px; }
        .et-hero-bend { animation: et-hero-bend 0.65s ease-in-out infinite; transform-origin: 32px 58px; }
        .et-hero-harvest { animation: et-hero-harvest 0.6s ease-in-out infinite; transform-origin: 32px 58px; }
        .et-step-l { animation: et-step-l 0.6s ease-in-out infinite; }
        .et-step-r { animation: et-step-r 0.6s ease-in-out infinite; }
        .et-step-fast-l { animation: et-step-fast-l 0.28s ease-in-out infinite; }
        .et-step-fast-r { animation: et-step-fast-r 0.28s ease-in-out infinite; }
        .et-arm-l { animation: et-arm-l 0.95s ease-in-out infinite; }
        .et-arm-work { animation: et-arm-work 0.62s ease-in-out infinite; }
        .et-arm-fast-l { animation: et-arm-fast-l 0.28s ease-in-out infinite; }
        .et-arm-fast-r { animation: et-arm-fast-r 0.28s ease-in-out infinite; }
        .et-arm-wave { animation: et-arm-wave 0.45s ease-in-out infinite; }
        .et-drop-fall { animation: et-drop-fall 0.65s linear infinite; }
        .et-seed-drop { animation: et-seed-drop 0.72s ease-in infinite; }
        .et-eye-blink { animation: et-eye-blink 4.2s ease-in-out infinite; }
        .et-sparkle { animation: et-sparkle 1.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .et-hero-ring { animation: et-hero-ring 2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .et-fx-float { animation: et-fx-float 2.4s ease-out forwards; }
        .et-steam { animation: et-steam 2.3s ease-out infinite; }
        .et-conveyor-item { animation: et-conveyor-slide linear infinite; }
        .et-hotspot { fill: #fde047; fill-opacity: 0; stroke: #fde047; stroke-width: 0; transition: all 0.16s ease; }
        .et-hotspot:hover { fill-opacity: 0.14; stroke-width: 3; stroke-dasharray: 8 6; }
      `}</style>

      {/* Top Floating Cozy Game HUD Slot */}
      {topHud && <div className="absolute top-2.5 left-2.5 right-2.5 z-30 pointer-events-none">{topHud}</div>}

      {/* Uniform Bottom Region Progression Bar + Student Fog-of-War */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 z-30 flex items-center gap-1.5 overflow-x-auto pb-0.5" data-et-interactive="true">
        {visibleRegionIds.map(rid => {
          const rMeta = ESSAY_TOWN_REGIONS_META[rid];
          const isCurrent = currentRegion === rid;
          const isUnlocked = unlockedChains.includes(rid);
          const sIds = CHAIN_SENTENCE_IDS[rid] || [];
          const doneCount = sIds.filter(id => (sentenceScores?.[id] || 0) >= 1).length;
          const statusLabel = isUnlocked
            ? `${doneCount}/${sIds.length}`
            : `Max V${rMeta.order - 1}`;
          return (
            <button
              key={rid}
              type="button"
              onClick={() => switchRegion(rid)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold border-2 border-[#4e342e] shadow-[0_2px_0_#4e342e] whitespace-nowrap shrink-0 transition-all ${
                isCurrent
                  ? 'bg-[#fde047] text-[#4e342e] -translate-y-0.5'
                  : isUnlocked
                    ? 'bg-[#fff8e7]/95 hover:bg-[#fef3d6] text-[#4e342e]'
                    : 'bg-[#e7e5e4]/90 text-[#57534e] opacity-90'
              }`}
            >
              {!isUnlocked && <Lock className="w-3 h-3 shrink-0" />}
              <span>{rMeta.shortLabel}</span>
              <span className="text-[10px] sm:text-[11px] opacity-80">{statusLabel}</span>
            </button>
          );
        })}
        {hiddenRegionCount > 0 && (
          <span
            data-testid="hidden-regions-badge"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border-2 border-[#57534e]/60 bg-[#292524]/75 text-[#f5f5f4] whitespace-nowrap shrink-0"
          >
            <Lock className="w-3 h-3 shrink-0" />
            <span>+{hiddenRegionCount} vùng bí ẩn</span>
          </span>
        )}
      </div>

      {/* Hover Tooltip Pill */}
      {tooltipContent && isRegionUnlocked && (
        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] shadow-[0_3px_0_#4e342e] text-xs text-[#4e342e] flex items-center gap-2 whitespace-nowrap">
          <span className="font-extrabold">{tooltipContent.title}</span>
          <span className="hidden sm:inline opacity-80">{tooltipContent.hint}</span>
        </div>
      )}

      {/* 1:1 Aspect-Matched Illustrated Diorama Scene */}
      <svg viewBox="0 0 1120 680" preserveAspectRatio="xMidYMid meet" className="w-full h-full block">
        {/* Background scene blurred & dimmed when region is locked! */}
        <g style={!isRegionUnlocked ? { filter: 'blur(6px) saturate(0.55) brightness(0.75)' } : undefined}>
          <image href={activeSceneHref} x="0" y="0" width="1120" height="680" preserveAspectRatio="xMidYMid meet" />
        </g>

        {!isRegionUnlocked ? (
          <g>
            <rect width="1120" height="680" fill="#2b1d18" opacity="0.22" />
            <g data-et-interactive="true" className="cursor-pointer" transform="translate(560, 340)" onClick={() => onClickLockedZone?.(currentRegion)}>
              <rect x="-215" y="-66" width="430" height="132" rx="22" fill="#fff8e7" opacity="0.96" stroke={P.outline} strokeWidth="3.5" />
              <text x="0" y="-22" textAnchor="middle" fontSize="17" fontWeight="900" fill={P.outline}>
                {meta.title}
              </text>
              <text x="0" y="6" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#6d4c41">
                {prevMeta ? `Tự động mở ngay khi Max ${prevMeta.shortLabel} (4/4 ruộng + xưởng Lv.3)` : 'Khu vực đang bị khóa'}
              </text>
              <text x="0" y="34" textAnchor="middle" fontSize="12" fontWeight="800" fill={prevMastery?.isMastered ? '#15803d' : '#b45309'}>
                {prevMastery?.isMastered
                  ? `Đã đủ điều kiện! Bấm để mở (+30 Xu)`
                  : prevMastery
                    ? `Tiến độ ${prevMeta.shortLabel}: Ruộng ${prevMastery.plotsUnlocked}/4 · Xưởng ${(prevMastery.factories || []).map(f => `Lv.${f.level}/3`).join(' · ')}`
                    : 'Hoàn thành vùng trước để khám phá!'}
              </text>
            </g>
          </g>
        ) : (
          <g>
            {/* 4 Progressive 5-Stage Crop Overlays */}
            {visual.plots.map((z, idx) => {
              const plot = plots?.[currentRegion]?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return <PlotSoilStageOverlay key={`${currentRegion}-soil-${idx}`} zone={z} plot={plot} nowMs={nowMs} kind={visual.productKind} />;
            })}

            {/* Calibrated Animated Conveyor Belts */}
            {visual.belts.map((b, idx) => {
              const facLvl = Number(factories?.[b.facId]?.level || 1);
              return (
                <AnimatedBeltItems
                  key={`belt-${idx}`}
                  x1={b.x1} y1={b.y1} x2={b.x2} y2={b.y2}
                  count={Math.min(4, 1 + facLvl)}
                  duration={facLvl >= 3 ? 1.7 : facLvl === 2 ? 2.2 : 2.9}
                  kind={b.kind}
                />
              );
            })}

            {/* Hired NPC #3: Region-Specific Animated Chef (ONLY shown when hired!) */}
            {chefHired && (
              <RegionChefArtwork
                regionId={currentRegion}
                x={visual.chefPos[0]}
                y={visual.chefPos[1]}
                level={helpers.auto_chef.level}
              />
            )}

            {/* Hired NPC #4: Auto-Seller Engineer next to Truck (ONLY shown when hired!) */}
            {sellerHired && (
              <g transform={`translate(${visual.sellerPos[0]}, ${visual.sellerPos[1]})`} style={{ pointerEvents: 'none' }}>
                <g className="et-waddle">
                  <image href={ESSAY_TOWN_SPRITES.worker_engineer} x="-29" y="-34" width="58" height="58" preserveAspectRatio="xMidYMid meet" />
                </g>
                <AutoBadge label={`Bán Lv.${helpers.auto_seller.level}`} color="#0284c7" y={-40} />
              </g>
            )}

            {/* Hired NPC #2: Dynamic Empty/Full Basket Harvester (ONLY shown when hired!) */}
            {harvesterHired && (
              <g ref={npcCarrierGroupRef} transform={`translate(${visual.graph.nodes[visual.graph.patrolCarrier[0]][0]}, ${visual.graph.nodes[visual.graph.patrolCarrier[0]][1]})`} style={{ pointerEvents: 'none' }}>
                <g ref={npcCarrierFlipRef}>
                  <HarvesterNpcArtwork cropColor={visual.harvestColor} fillRef={harvesterFillRef} />
                </g>
                <AutoBadge label={`Hái Lv.${helpers.auto_harvester.level}`} color="#d97706" y={-48} />
              </g>
            )}

            {/* Hired NPC #1: Auto-Planter Patrol (ONLY shown when hired!) */}
            {planterHired && (
              <g ref={npcPlanterGroupRef} transform={`translate(${visual.graph.nodes[visual.graph.patrolPlanter[0]][0]}, ${visual.graph.nodes[visual.graph.patrolPlanter[0]][1]})`} style={{ pointerEvents: 'none' }}>
                <g ref={npcPlanterFlipRef}>
                  <ellipse cx="0" cy="24" rx="18" ry="6" fill={P.outline} opacity="0.22" />
                  <image href={ESSAY_TOWN_SPRITES.worker_farmer} x="-30" y="-34" width="60" height="60" preserveAspectRatio="xMidYMid meet" />
                </g>
                <AutoBadge label={`Gieo Lv.${helpers.auto_planter.level}`} color="#16a34a" y={-40} />
              </g>
            )}

            {/* LIVE Customized Player Hero (always present!) */}
            <g ref={heroGroupRef} transform={`translate(${heroInitPos[0]}, ${heroInitPos[1]})`} style={{ pointerEvents: 'none' }}>
              <ellipse cx="0" cy="14" rx="24" ry="8.5" fill="#fde047" opacity="0.45" className="et-hero-ring" />
              <ellipse cx="0" cy="14" rx="19" ry="6.5" fill="none" stroke="#f59e0b" strokeWidth="2.2" />
              <g ref={heroFlipRef}>
                <g transform="translate(-33.9, -55.1) scale(1.06)">
                  <ChibiAvatarArtwork avatar={avatar} animated workMode={heroWorkMode} cropKind={visual.productKind} />
                </g>
              </g>
              <g transform="translate(0, 26)">
                <rect x="-24" y="-9" width="48" height="17" rx="8" fill="#fde047" stroke={P.outline} strokeWidth="1.9" />
                <text x="0" y="3" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={P.outline}>
                  {isVisitMode ? 'Khách' : 'Bạn'}
                </text>
              </g>
              <CozyStatusBubble x={24} y={-50} type={playerBubbleType} className="et-bob" />
              {activeFxBadge && (
                <g key={activeFxBadge.ts} className="et-fx-float" transform="translate(0, -68)">
                  <rect x="-36" y="-12" width="72" height="24" rx="10" fill="#fff8e7" stroke="#f59e0b" strokeWidth="2.2" />
                  <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#b45309">{activeFxBadge.text}</text>
                </g>
              )}
            </g>

            {/* 4 Clickable Plot Hotspots + Badges */}
            {visual.plots.map((z, idx) => {
              const plot = plots?.[currentRegion]?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return (
                <g key={`${currentRegion}-hp-${idx}`}>
                  <polygon
                    points={polyStr(z.poly)}
                    className="et-hotspot cursor-pointer"
                    data-et-interactive="true"
                    onClick={() => (isVisitMode ? null : (onPlotClick ? onPlotClick(currentRegion, idx) : onSelectZone?.(visual.fieldZone)))}
                    onMouseEnter={() => setHoveredZone(visual.fieldZone)}
                    onMouseLeave={() => setHoveredZone(null)}
                  />
                  <FarmPlotBadge x={z.bx} y={z.by} plot={plot} index={idx} nowMs={nowMs} productKind={visual.productKind} showCost={!isVisitMode} />
                </g>
              );
            })}

            {/* Factory Hotspots + Badges */}
            {visual.factories.map(f => {
              const fac = factories?.[f.id] || { level: 1, state: 'idle' };
              const busy = fac.state === 'processing' && (fac.readyAtMs || 0) > nowMs;
              const ready = fac.state === 'processing' && (fac.readyAtMs || 0) <= nowMs;
              return (
                <g key={f.id}>
                  <rect
                    x={f.x} y={f.y} width={f.w} height={f.h} rx="18"
                    className="et-hotspot cursor-pointer"
                    data-et-interactive="true"
                    onClick={() => onSelectZone?.(f.id)}
                    onMouseEnter={() => setHoveredZone(f.id)}
                    onMouseLeave={() => setHoveredZone(null)}
                  />
                  <FactoryBadgePill x={f.bx} y={f.by} level={Number(fac.level || 1)} busy={busy} ready={ready} remainMs={(fac.readyAtMs || 0) - nowMs} product={f.product} />
                </g>
              );
            })}

            {/* Delivery Truck Hotspot */}
            <rect
              x={visual.truckHit.x} y={visual.truckHit.y} width={visual.truckHit.w} height={visual.truckHit.h} rx="20"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('delivery_truck')}
              onMouseEnter={() => setHoveredZone('delivery_truck')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            {hasSellableStock && !isVisitMode && <CozyStatusBubble x={visual.truckHit.bx} y={visual.truckHit.by} type="harvest" product="coin" />}

            {/* Quick upgrade CTA if current region mastered & next locked */}
            {!isVisitMode && regionMastery?.[currentRegion]?.isMastered && curIdx < ESSAY_TOWN_REGION_ORDER.length - 1 && !unlockedChains.includes(ESSAY_TOWN_REGION_ORDER[curIdx + 1]) && (
              <g className="cursor-pointer et-bob" data-et-interactive="true" transform="translate(560, 128)" onClick={() => onClickLockedZone?.(ESSAY_TOWN_REGION_ORDER[curIdx + 1])}>
                <rect x="-126" y="-22" width="252" height="44" rx="16" fill="#fde047" stroke={P.outline} strokeWidth="3" />
                <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill={P.outline}>
                  Mở Vùng {curIdx + 2} ngay (+30 Xu)
                </text>
              </g>
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
