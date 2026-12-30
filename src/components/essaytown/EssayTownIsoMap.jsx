import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  ESSAY_TOWN_HELPERS,
  ESSAY_TOWN_PLOT_COSTS,
  ESSAY_TOWN_REGION_ORDER,
  ESSAY_TOWN_REGIONS_META,
  ESSAY_TOWN_WARDROBE
} from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES } from './essayTownSprites';
import EssayTownMultiFloorFactory, { PaintedFactoryInteriorOverlay } from './EssayTownMultiFloorFactory';
import {
  buildPolylineMetrics,
  buildSmoothWalkPath,
  computeEasedWalkSpeed,
  computeSmoothWalkGait,
  computeWalkFacing,
  roundPolylineCorners,
  samplePolylineAt
} from './essayTownMotion';

const ESSAY_TOWN_MAP_CSS = `
  @keyframes et-bob { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-4.5px); } }
  @keyframes et-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  @keyframes et-leaf-drift { 0% { transform: translate(0, 0) rotate(0deg); opacity: 0.9; } 50% { transform: translate(-22px, 38px) rotate(110deg); opacity: 0.8; } 100% { transform: translate(12px, 76px) rotate(220deg); opacity: 0; } }
  @keyframes et-firefly { 0%, 100% { transform: translate(0, 0) scale(0.7); opacity: 0.25; } 50% { transform: translate(12px, -16px) scale(1.25); opacity: 0.95; } }
  @keyframes et-breathe { 0%, 100% { transform: scale(1, 1); } 50% { transform: scale(1.014, 0.986); } }
  @keyframes et-water-stream { 0% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: -11; } }
  @keyframes et-scrub-l { 0%, 100% { transform: translate(-2px, 0px); } 50% { transform: translate(2.5px, -1px); } }
  @keyframes et-scrub-r { 0%, 100% { transform: translate(2px, 0px); } 50% { transform: translate(-2.5px, 1px); } }
  @keyframes et-splash-l { 0% { transform: translate(0, 0) scale(0.7); opacity: 0.9; } 100% { transform: translate(-7px, -6px) scale(1.1); opacity: 0; } }
  @keyframes et-splash-r { 0% { transform: translate(0, 0) scale(0.7); opacity: 0.9; } 100% { transform: translate(7px, -6px) scale(1.1); opacity: 0; } }
  @keyframes et-bubble-rise { 0% { transform: translateY(0px) scale(0.7); opacity: 0.9; } 100% { transform: translateY(-13px) scale(1.25); opacity: 0; } }
  @keyframes et-knead-press { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(4px); } }
  @keyframes et-dough-squash { 0%, 100% { transform: scale(1, 1); transform-origin: 52px 46px; } 50% { transform: scale(1.12, 0.84); transform-origin: 52px 46px; } }
  @keyframes et-stir-paddle { 0% { transform: translate(-2.5px, 0px) rotate(-6deg); transform-origin: 52px 42px; } 50% { transform: translate(2.5px, 1px) rotate(6deg); transform-origin: 52px 42px; } 100% { transform: translate(-2.5px, 0px) rotate(-6deg); transform-origin: 52px 42px; } }
  @keyframes et-kettle-pour { 0%, 100% { transform: rotate(0deg); transform-origin: 45px 36px; } 50% { transform: rotate(12deg); transform-origin: 45px 36px; } }
  @keyframes et-press-pump { 0%, 100% { transform: translateY(-2px); } 50% { transform: translateY(5px); } }
  @keyframes et-trowel-dig { 0%, 100% { transform: rotate(-14deg) translateY(0px); transform-origin: 0px 0px; } 50% { transform: rotate(22deg) translateY(3px); transform-origin: 0px 0px; } }
  @keyframes et-lift-up { 0%, 100% { transform: translate(32px, -2px); } 50% { transform: translate(32px, -9px); } }
  @keyframes et-arm-wave { 0%, 100% { transform: rotate(-28deg); transform-origin: 46px 44px; } 50% { transform: rotate(-52deg); transform-origin: 46px 44px; } }
  @keyframes et-drop-fall { 0% { transform: translate(0px, 0px); opacity: 0.95; } 100% { transform: translate(2px, 14px); opacity: 0; } }
  @keyframes et-seed-drop { 0% { transform: translate(0px, 0px); opacity: 1; } 100% { transform: translate(1px, 13px); opacity: 0; } }
  @keyframes et-eye-blink { 0%, 92%, 100% { transform: scaleY(1); transform-origin: 32px 27.5px; } 95% { transform: scaleY(0.12); transform-origin: 32px 27.5px; } }
  @keyframes et-sparkle { 0%, 100% { transform: scale(0.6); opacity: 0.35; } 50% { transform: scale(1.3); opacity: 1; } }
  @keyframes et-steam { 0% { transform: translateY(0px) scale(0.75); opacity: 0.85; } 100% { transform: translateY(-28px) scale(1.55); opacity: 0; } }
  @keyframes et-hero-ring { 0%, 100% { transform: scale(1); opacity: 0.45; } 50% { transform: scale(1.12); opacity: 0.72; } }
  @keyframes et-fx-float { 0% { transform: translate(0px, -64px) scale(0.8); opacity: 0; } 15% { transform: translate(0px, -78px) scale(1.06); opacity: 1; } 85% { transform: translate(0px, -96px) scale(1); opacity: 1; } 100% { transform: translate(0px, -110px) scale(0.9); opacity: 0; } }
  @keyframes et-conveyor-slide { 0% { transform: translate(var(--et-x1), var(--et-y1)); opacity: 0; } 8% { opacity: 1; } 92% { opacity: 1; } 100% { transform: translate(var(--et-x2), var(--et-y2)); opacity: 0; } }
  @keyframes et-belt-flow { 0% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: -16; } }
  @keyframes et-dough-puff { 0%, 100% { transform: scale(0.92); } 50% { transform: scale(1.18); } }
  @keyframes et-autumn-wobble { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(7deg); } }
  @keyframes et-coin-burst { 0% { transform: translateY(0px) scale(0.75); opacity: 0; } 18% { transform: translateY(-16px) scale(1.12); opacity: 1; } 82% { transform: translateY(-42px) scale(1); opacity: 1; } 100% { transform: translateY(-60px) scale(0.9); opacity: 0; } }
  @keyframes et-coin-pop-stream { 0% { transform: translateY(0px) scale(0.68); opacity: 0; } 16% { transform: translateY(-14px) scale(1.14); opacity: 1; } 78% { transform: translateY(-46px) scale(1); opacity: 1; } 100% { transform: translateY(-66px) scale(0.92); opacity: 0; } }
  @keyframes et-guide-bounce { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }
  .et-belt-flow { animation: et-belt-flow 0.7s linear infinite; }
  .et-dough-puff { animation: et-dough-puff 1.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .et-autumn-wobble { animation: et-autumn-wobble 0.9s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .et-coin-burst { animation: et-coin-burst 2.6s ease-out forwards; }
  .et-coin-pop-stream { animation: et-coin-pop-stream 2.1s ease-out forwards; }
  .et-guide-bounce { animation: et-guide-bounce 0.85s ease-in-out infinite; }
  .et-bob { animation: et-bob 1.3s ease-in-out infinite; }
  .et-spin { animation: et-spin linear infinite; transform-box: fill-box; transform-origin: center; }
  .et-leaf-drift { animation: et-leaf-drift 4.8s ease-in-out infinite; }
  .et-firefly { animation: et-firefly 3.2s ease-in-out infinite; }
  .et-breathe { animation: et-breathe 2.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
  .et-water-stream { animation: et-water-stream 0.45s linear infinite; }
  .et-scrub-l { animation: et-scrub-l 0.34s ease-in-out infinite; }
  .et-scrub-r { animation: et-scrub-r 0.34s ease-in-out infinite; }
  .et-splash-l { animation: et-splash-l 0.65s ease-out infinite; }
  .et-splash-r { animation: et-splash-r 0.65s ease-out infinite; }
  .et-bubble-rise { animation: et-bubble-rise 1.35s ease-out infinite; }
  .et-knead-press { animation: et-knead-press 0.55s ease-in-out infinite; }
  .et-dough-squash { animation: et-dough-squash 0.55s ease-in-out infinite; }
  .et-stir-paddle { animation: et-stir-paddle 0.9s ease-in-out infinite; }
  .et-kettle-pour { animation: et-kettle-pour 1.4s ease-in-out infinite; }
  .et-press-pump { animation: et-press-pump 0.72s ease-in-out infinite; }
  .et-trowel-dig { animation: et-trowel-dig 0.62s ease-in-out infinite; }
  .et-lift-up { animation: et-lift-up 0.9s ease-in-out infinite; }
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
`;

const EssayTownMapStyles = memo(function EssayTownMapStyles() {
  return <style>{ESSAY_TOWN_MAP_CSS}</style>;
});

// ==========================================
// 7-REGION CALIBRATED DIORAMA CONFIGS (1120x680)
// - 100% Unified Mystery-Farm Storybook Chibi Vector Style across ALL 5 characters!
// - Unmistakable Female vs Male differentiation
// - Realistic Conveyor Belts & Chef (ONLY move when factories are actively processing!)
// - Living Ambient World Motion (rotating windmills, spinning gears, chimney smoke, water flow, fireflies, leaves)
// - Cozy wooden fences drawn cleanly on plots without painted fences (V3/V4)
// - Zero NPCs shown until hired!
// - Zero-CLS floatingNotice slot over the map
// - Zero em-dash policy in UI strings.
// ==========================================
const INK = '#5a392c';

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
  dairy_field: { title: 'Chuồng Bò Sữa', hint: 'Bấm để Mở chuồng / Cho ăn / Cho uống / Vắt sữa' },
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
    emptyPlotsSpriteKey: 'empty_plots_tomato',
    productKind: 'tomato',
    harvestColor: '#ef4444',
    chefPos: [424, 396],
    sellerPos: [884, 608],
    truckHit: { x: 832, y: 462, w: 265, h: 170, bx: 962, by: 456 },
    truckDrop: [962, 534],
    plots: [
      { poly: [[174, 86], [296, 158], [160, 224], [44, 156]], patchPoly: [[170, 36], [336, 152], [160, 260], [6, 154]], bx: 170, by: 118 },
      { poly: [[198, 474], [306, 536], [174, 616], [34, 540]], patchPoly: [[198, 400], [356, 534], [174, 650], [2, 542]], bx: 174, by: 468 },
      { poly: [[878, 76], [1024, 148], [906, 214], [776, 138]], patchPoly: [[878, 8], [1074, 134], [906, 250], [728, 132]], bx: 892, by: 114 },
      {
        poly: [[1048, 250], [1118, 288], [1118, 336], [1014, 408], [900, 340]],
        patchPoly: [[1048, 200], [1120, 244], [1120, 384], [1014, 444], [858, 336]],
        gridQuad: [[1048, 250], [1166, 312], [1014, 408], [900, 340]],
        bx: 1004,
        by: 248
      }
    ],
    belts: [
      { x1: 250, y1: 314, x2: 318, y2: 350, kind: 'tomato', facId: 'juice_factory', fx: 'rinse_spin' },
      { x1: 576, y1: 356, x2: 632, y2: 326, kind: 'juice', facId: 'can_factory', fx: 'cap_stamp' },
      { x1: 696, y1: 449, x2: 820, y2: 514, kind: 'crate', facId: 'can_factory', fx: 'qa_scan', toTruck: true }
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
        east_north: [844, 254], plot2_gate: [814, 224], factory_entry: [568, 522], factory_desk: [478, 466], chef_station: [424, 396], factory_can: [598, 412]
      },
      edges: [
        ['plot0_gate', 'nw_road'], ['nw_road', 'hub_west'], ['hub_west', 'w_curve'], ['w_curve', 'plot1_gate'],
        ['plot1_gate', 'sw_road'], ['sw_road', 'south_west'], ['south_west', 'south_mid'], ['south_mid', 'truck_gate'],
        ['truck_gate', 'se_curve'], ['se_curve', 'east_road'], ['east_road', 'plot3_gate'], ['plot3_gate', 'east_north'],
        ['east_north', 'plot2_gate'], ['south_mid', 'factory_entry'], ['factory_entry', 'factory_desk'], ['factory_desk', 'chef_station'], ['factory_desk', 'factory_can']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { tomato_field: 'plot0_gate', juice_factory: 'chef_station', can_factory: 'chef_station', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'nw_road', 'hub_west', 'w_curve', 'plot1_gate', 'sw_road', 'south_west', 'south_mid', 'truck_gate', 'se_curve', 'east_road', 'plot3_gate', 'east_north', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'east_north', 'plot3_gate', 'east_road', 'se_curve', 'truck_gate', 'south_mid', 'south_west', 'sw_road', 'plot1_gate', 'w_curve', 'hub_west', 'nw_road', 'plot0_gate']
    }
  },
  wheat_environment: {
    fieldZone: 'wheat_field',
    emptyPlotsSpriteKey: 'empty_plots_wheat',
    productKind: 'wheat',
    harvestColor: '#eab308',
    chefPos: [586, 404],
    sellerPos: [744, 594],
    truckHit: { x: 760, y: 400, w: 280, h: 170, bx: 880, by: 392 },
    truckDrop: [894, 512],
    plots: [
      { poly: [[264, 78], [382, 140], [256, 206], [134, 142]], patchPoly: [[264, 34], [412, 138], [256, 240], [106, 140]], bx: 260, by: 114 },
      { poly: [[136, 442], [252, 506], [134, 576], [22, 506]], patchPoly: [[136, 396], [282, 504], [134, 608], [0, 504]], bx: 136, by: 444 },
      { poly: [[792, 68], [898, 126], [786, 190], [682, 128]], patchPoly: [[792, 26], [928, 124], [786, 220], [652, 124]], bx: 790, by: 112 },
      { poly: [[1008, 280], [1114, 336], [992, 410], [880, 350]], patchPoly: [[1008, 232], [1120, 294], [1120, 368], [992, 446], [850, 348]], bx: 998, by: 280 }
    ],
    belts: [
      { x1: 158, y1: 257, x2: 320, y2: 346, kind: 'wheat', facId: 'bakery', fx: 'chaff_bob' },
      { x1: 478, y1: 364, x2: 574, y2: 306, kind: 'dough', facId: 'bakery', fx: 'dough_rise' },
      { x1: 636, y1: 462, x2: 774, y2: 539, kind: 'bread', facId: 'bakery', fx: 'hot_steam', toTruck: true }
    ],
    factories: [{ id: 'bakery', x: 405, y: 235, w: 335, h: 205, bx: 590, by: 248, product: 'bread' }],
    graph: {
      nodes: {
        plot0_gate: [266, 224], west_mid: [142, 344], plot1_gate: [298, 496], sw_road: [370, 560], south_mid: [488, 588],
        bakery_door: [568, 498], factory_desk: [538, 442], chef_station: [586, 404], factory_oven: [602, 408],
        plot2_gate: [802, 212], east_top: [840, 246], plot3_gate: [852, 316], east_mid: [832, 368], east_south: [802, 412]
      },
      edges: [
        ['plot0_gate', 'west_mid'], ['west_mid', 'plot1_gate'],
        ['plot1_gate', 'sw_road'], ['sw_road', 'south_mid'], ['south_mid', 'bakery_door'],
        ['bakery_door', 'factory_desk'], ['factory_desk', 'chef_station'], ['factory_desk', 'factory_oven'],
        ['bakery_door', 'east_south'], ['plot2_gate', 'east_top'], ['east_top', 'plot3_gate'], ['plot3_gate', 'east_mid'], ['east_mid', 'east_south']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { wheat_field: 'plot1_gate', bakery: 'chef_station', delivery_truck: 'south_mid' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'west_mid', 'plot1_gate', 'sw_road', 'south_mid', 'bakery_door', 'east_south', 'east_mid', 'plot3_gate', 'east_top', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'east_top', 'plot3_gate', 'east_mid', 'east_south', 'bakery_door', 'south_mid', 'sw_road', 'plot1_gate', 'west_mid', 'plot0_gate']
    }
  },
  dairy_cheese: {
    fieldZone: 'dairy_field',
    productKind: 'milk',
    harvestColor: '#f8fafc',
    chefPos: [388, 522],
    sellerPos: [894, 594],
    truckHit: { x: 704, y: 536, w: 204, h: 138, bx: 806, by: 532 },
    truckDrop: [766, 578],
    plots: [
      { poly: [[146, 224], [292, 310], [126, 408], [30, 308]], soilStyle: 'pasture', bx: 146, by: 222 },
      { poly: [[160, 498], [338, 594], [218, 672], [28, 580]], soilStyle: 'pasture', bx: 168, by: 496 },
      { poly: [[742, 142], [878, 214], [742, 298], [670, 222]], soilStyle: 'pasture', bx: 744, by: 140 },
      { poly: [[996, 278], [1098, 344], [1006, 480], [848, 380]], soilStyle: 'pasture', bx: 992, by: 278 }
    ],
    belts: [{ x1: 654, y1: 504, x2: 752, y2: 564, kind: 'cheese', facId: 'cheese_factory', fx: null, toTruck: true }],
    factories: [{ id: 'cheese_factory', x: 422, y: 26, w: 262, h: 604, bx: 552, by: 114, product: 'cheese' }],
    graph: {
      nodes: {
        plot0_gate: [272, 360], west_mid: [272, 424], plot1_gate: [324, 494], south_west: [390, 566], south_mid: [548, 636],
        truck_gate: [694, 598], east_low: [824, 466], plot3_gate: [844, 384], east_mid: [818, 304], plot2_gate: [776, 280],
        factory_desk: [400, 558], chef_station: [388, 522]
      },
      edges: [
        ['plot0_gate', 'west_mid'], ['west_mid', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'],
        ['south_mid', 'truck_gate'], ['truck_gate', 'east_low'], ['east_low', 'plot3_gate'], ['plot3_gate', 'east_mid'],
        ['east_mid', 'plot2_gate'], ['south_west', 'factory_desk'], ['factory_desk', 'chef_station']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { dairy_field: 'plot1_gate', cheese_factory: 'chef_station', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'west_mid', 'plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_low', 'plot3_gate', 'east_mid', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'east_mid', 'plot3_gate', 'east_low', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate', 'west_mid', 'plot0_gate']
    }
  },
  coffee_cafe: {
    fieldZone: 'coffee_field',
    emptyPlotsSpriteKey: 'empty_plots_coffee',
    productKind: 'pumpkin',
    harvestColor: '#f97316',
    chefPos: [488, 434],
    sellerPos: [624, 576],
    truckHit: { x: 780, y: 452, w: 230, h: 150, bx: 892, by: 444 },
    truckDrop: [924, 498],
    plots: [
      { poly: [[120, 294], [175, 324], [64, 388], [10, 354]], patchPoly: [[120, 252], [198, 296], [175, 324], [64, 388], [32, 408], [0, 356], [0, 324]], bx: 92, by: 306 },
      { poly: [[175, 324], [230, 354], [118, 422], [64, 388]], patchPoly: [[175, 324], [258, 352], [118, 456], [32, 408], [64, 388]], bx: 146, by: 344 },
      { poly: [[998, 290], [1053, 321], [938, 388], [882, 354]], patchPoly: [[998, 246], [1078, 292], [1053, 321], [938, 388], [908, 408], [852, 354], [852, 322]], bx: 968, by: 306 },
      { poly: [[1053, 321], [1108, 352], [994, 422], [938, 388]], patchPoly: [[1053, 321], [1120, 350], [1120, 384], [994, 456], [908, 408], [938, 388]], bx: 1022, by: 344 }
    ],
    belts: [
      { x1: 226, y1: 519, x2: 396, y2: 425, kind: 'pumpkin', facId: 'cafe_roastery', fx: 'autumn_roll' },
      { x1: 548, y1: 358, x2: 678, y2: 430, kind: 'coffee', facId: 'cafe_roastery', fx: 'latte_aroma' },
      { x1: 716, y1: 434, x2: 886, y2: 515, kind: 'crate', facId: 'cafe_roastery', fx: 'lantern_glow', toTruck: true }
    ],
    factories: [{ id: 'cafe_roastery', x: 350, y: 196, w: 365, h: 318, bx: 532, by: 208, product: 'coffee' }],
    graph: {
      nodes: {
        plot0_gate: [212, 416], plot1_gate: [248, 434], south_west: [396, 612], south_mid: [586, 618],
        truck_gate: [740, 580], east_mid: [882, 488], plot3_gate: [908, 416], plot2_gate: [866, 354], factory_desk: [524, 428], chef_station: [488, 434]
      },
      edges: [
        ['plot0_gate', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'], ['south_mid', 'truck_gate'],
        ['truck_gate', 'east_mid'], ['east_mid', 'plot3_gate'], ['plot3_gate', 'plot2_gate'], ['south_mid', 'factory_desk'], ['factory_desk', 'chef_station']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { coffee_field: 'plot0_gate', cafe_roastery: 'chef_station', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'south_west', 'south_mid', 'truck_gate', 'east_mid', 'plot3_gate', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'plot3_gate', 'east_mid', 'truck_gate', 'south_mid', 'south_west', 'plot0_gate']
    }
  },
  carrot_garden: {
    fieldZone: 'carrot_field',
    emptyPlotsSpriteKey: 'empty_plots_carrot',
    productKind: 'carrot',
    harvestColor: '#f97316',
    chefPos: [426, 536],
    sellerPos: [942, 608],
    truckHit: { x: 778, y: 514, w: 204, h: 148, bx: 882, by: 506 },
    truckDrop: [792, 566],
    plots: [
      { poly: [[252, 248], [394, 330], [234, 434], [94, 338]], patchPoly: [[252, 232], [412, 322], [234, 456], [76, 336]], bx: 244, by: 254 },
      { poly: [[240, 454], [388, 544], [236, 656], [70, 550]], patchPoly: [[240, 438], [404, 536], [236, 676], [54, 548]], bx: 234, by: 460 },
      { poly: [[796, 114], [960, 200], [826, 298], [690, 202]], patchPoly: [[796, 98], [976, 194], [826, 320], [674, 200]], bx: 816, by: 122 },
      { poly: [[918, 286], [1068, 370], [918, 480], [774, 384]], patchPoly: [[918, 270], [1084, 364], [918, 496], [762, 380]], bx: 918, by: 294 }
    ],
    belts: [{ x1: 644, y1: 492, x2: 760, y2: 562, kind: 'carrot_juice', facId: 'carrot_mill', fx: null, toTruck: true }],
    factories: [{ id: 'carrot_mill', x: 416, y: 112, w: 274, h: 424, bx: 552, by: 132, product: 'juice' }],
    graph: {
      nodes: {
        plot0_gate: [324, 412], west_mid: [332, 476], plot1_gate: [374, 520], south_west: [454, 558],
        south_mid: [612, 594], truck_gate: [736, 564], east_mid: [792, 466], plot3_gate: [754, 392], east_top: [722, 302], plot2_gate: [706, 250],
        factory_desk: [460, 558], chef_station: [426, 536]
      },
      edges: [
        ['plot0_gate', 'west_mid'], ['west_mid', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'],
        ['south_mid', 'truck_gate'], ['truck_gate', 'east_mid'], ['east_mid', 'plot3_gate'], ['plot3_gate', 'east_top'],
        ['east_top', 'plot2_gate'], ['south_west', 'factory_desk'], ['factory_desk', 'chef_station']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { carrot_field: 'plot1_gate', carrot_mill: 'chef_station', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'west_mid', 'plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_mid', 'plot3_gate', 'east_top', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'east_top', 'plot3_gate', 'east_mid', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate', 'west_mid', 'plot0_gate']
    }
  },
  mushroom_forest: {
    fieldZone: 'mushroom_field',
    emptyPlotsSpriteKey: 'empty_plots_mushroom',
    productKind: 'mushroom',
    harvestColor: '#b45309',
    chefPos: [426, 588],
    sellerPos: [942, 608],
    truckHit: { x: 766, y: 522, w: 194, h: 138, bx: 862, by: 512 },
    truckDrop: [786, 578],
    plots: [
      { poly: [[234, 212], [346, 268], [234, 356], [136, 268]], patchPoly: [[234, 158], [382, 262], [234, 386], [98, 266]], bx: 232, by: 214 },
      { poly: [[158, 386], [266, 448], [156, 540], [52, 462]], patchPoly: [[158, 336], [302, 444], [156, 572], [18, 460]], bx: 158, by: 390 },
      { poly: [[886, 188], [998, 250], [890, 336], [796, 248]], patchPoly: [[886, 134], [1032, 246], [890, 368], [756, 246]], bx: 890, by: 192 },
      { poly: [[994, 344], [1088, 404], [996, 492], [866, 412]], patchPoly: [[994, 292], [1120, 366], [1120, 440], [996, 524], [826, 408]], bx: 990, by: 348 }
    ],
    belts: [{ x1: 672, y1: 520, x2: 778, y2: 582, kind: 'mushroom_jar', facId: 'mushroom_dryer', fx: null, toTruck: true }],
    factories: [{ id: 'mushroom_dryer', x: 356, y: 42, w: 388, h: 560, bx: 556, by: 118, product: 'can' }],
    graph: {
      nodes: {
        plot0_gate: [298, 336], west_mid: [292, 422], plot1_gate: [218, 526], south_west: [256, 616], south_mid: [480, 646],
        truck_gate: [734, 628], east_low: [894, 532], plot3_gate: [866, 464], east_mid: [824, 368], plot2_gate: [792, 294],
        factory_desk: [460, 618], chef_station: [426, 588]
      },
      edges: [
        ['plot0_gate', 'west_mid'], ['west_mid', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'],
        ['south_mid', 'truck_gate'], ['truck_gate', 'east_low'], ['east_low', 'plot3_gate'], ['plot3_gate', 'east_mid'],
        ['east_mid', 'plot2_gate'], ['south_mid', 'factory_desk'], ['factory_desk', 'chef_station']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { mushroom_field: 'plot1_gate', mushroom_dryer: 'chef_station', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'west_mid', 'plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_low', 'plot3_gate', 'east_mid', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'east_mid', 'plot3_gate', 'east_low', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate', 'west_mid', 'plot0_gate']
    }
  },
  vineyard_cellar: {
    fieldZone: 'vineyard_field',
    emptyPlotsSpriteKey: 'empty_plots_vineyard',
    productKind: 'grape',
    harvestColor: '#9333ea',
    chefPos: [420, 616],
    sellerPos: [942, 608],
    truckHit: { x: 734, y: 526, w: 204, h: 142, bx: 836, by: 516 },
    truckDrop: [754, 574],
    plots: [
      { poly: [[146, 188], [324, 252], [152, 344], [26, 248]], patchPoly: [[136, 132], [350, 234], [164, 364], [0, 260], [0, 210]], bx: 158, by: 194 },
      { poly: [[156, 468], [322, 560], [166, 658], [20, 574]], patchPoly: [[146, 456], [356, 580], [356, 610], [196, 680], [0, 680], [0, 550]], bx: 158, by: 472 },
      { poly: [[918, 30], [1076, 130], [912, 232], [740, 136]], patchPoly: [[918, 0], [1098, 124], [912, 254], [722, 132]], bx: 914, by: 112 },
      {
        poly: [[1056, 228], [1118, 264], [1118, 392], [1058, 434], [888, 330]],
        patchPoly: [[1060, 210], [1120, 242], [1120, 420], [1058, 456], [868, 322]],
        gridQuad: [[1056, 228], [1180, 300], [1058, 434], [888, 330]],
        bx: 1028,
        by: 242
      }
    ],
    belts: [{ x1: 672, y1: 508, x2: 766, y2: 568, kind: 'grape_bottle', facId: 'grape_press', fx: null, toTruck: true }],
    factories: [{ id: 'grape_press', x: 378, y: 42, w: 356, h: 552, bx: 556, by: 118, product: 'juice' }],
    graph: {
      nodes: {
        plot0_gate: [262, 348], west_mid: [232, 434], plot1_gate: [298, 536], south_west: [398, 616], south_mid: [586, 636],
        truck_gate: [704, 618], east_low: [906, 520], plot3_gate: [884, 422], east_mid: [828, 314], plot2_gate: [818, 222],
        factory_desk: [524, 616], chef_station: [420, 616]
      },
      edges: [
        ['plot0_gate', 'west_mid'], ['west_mid', 'plot1_gate'], ['plot1_gate', 'south_west'], ['south_west', 'south_mid'],
        ['south_mid', 'truck_gate'], ['truck_gate', 'east_low'], ['east_low', 'plot3_gate'], ['plot3_gate', 'east_mid'],
        ['east_mid', 'plot2_gate'], ['south_mid', 'factory_desk'], ['factory_desk', 'chef_station']
      ],
      defaultNode: 'factory_desk',
      zoneNodes: { vineyard_field: 'plot1_gate', grape_press: 'chef_station', delivery_truck: 'truck_gate' },
      plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
      patrolCarrier: ['plot0_gate', 'west_mid', 'plot1_gate', 'south_west', 'south_mid', 'truck_gate', 'east_low', 'plot3_gate', 'east_mid', 'plot2_gate'],
      patrolPlanter: ['plot2_gate', 'east_mid', 'plot3_gate', 'east_low', 'truck_gate', 'south_mid', 'south_west', 'plot1_gate', 'west_mid', 'plot0_gate']
    }
  }
};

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

// Shared soft storybook eyes with specular dot & optional eyelashes/brows
function StorybookFace({ skinHex, isFemale = false, animated = false }) {
  return (
    <g>
      <rect x="13" y="13" width="38" height="26.5" rx="13.5" fill={skinHex} stroke={INK} strokeWidth="1.9" />
      <g className={animated ? 'et-eye-blink' : undefined}>
        <circle cx="24" cy="27.5" r="2.5" fill={INK} />
        <circle cx="40" cy="27.5" r="2.5" fill={INK} />
        <circle cx="23.2" cy="26.6" r="0.85" fill="#ffffff" />
        <circle cx="39.2" cy="26.6" r="0.85" fill="#ffffff" />
        {isFemale ? (
          <g stroke={INK} strokeWidth="1.25" strokeLinecap="round">
            <line x1="21.8" y1="25.6" x2="20.2" y2="24.2" />
            <line x1="42.2" y1="25.6" x2="43.8" y2="24.2" />
          </g>
        ) : (
          <g stroke={INK} strokeWidth="1.35" strokeLinecap="round" opacity="0.8">
            <line x1="21.5" y1="23.5" x2="26.5" y2="23.8" />
            <line x1="37.5" y1="23.8" x2="42.5" y2="23.5" />
          </g>
        )}
      </g>
      <ellipse cx="19.2" cy="31.2" rx="3.4" ry="1.8" fill="#fca5a5" opacity="0.82" />
      <ellipse cx="44.8" cy="31.2" rx="3.4" ry="1.8" fill="#fca5a5" opacity="0.82" />
      <path d="M29.4 32.2 Q32 34.8 34.6 32.2" fill="none" stroke={INK} strokeWidth="1.75" strokeLinecap="round" />
    </g>
  );
}

// Shared articulated hand/tool/particle animation at each region's work station
function StationWorkAnimation({ regionId = 'tomato_education' }) {
  if (regionId === 'tomato_education') {
    return (
      <g>
        <rect x="44" y="34" width="16" height="10" rx="2.5" fill="#cbd5e1" stroke={INK} strokeWidth="1.2" opacity="0.95" />
        <path d="M52 30 Q52 25 56 25 Q59 25 59 31" fill="none" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="59" y1="31" x2="59" y2="41" stroke="#38bdf8" strokeWidth="2.6" strokeDasharray="3 2.5" className="et-water-stream" />
        <g className="et-scrub-l">
          <ellipse cx="48" cy="41" rx="3.4" ry="2.8" fill="#fcd9b6" stroke={INK} strokeWidth="1.35" />
        </g>
        <g className="et-scrub-r">
          <ellipse cx="55" cy="41" rx="3.4" ry="2.8" fill="#fcd9b6" stroke={INK} strokeWidth="1.35" />
          <circle cx="52" cy="40" r="5" fill="#ef4444" stroke={INK} strokeWidth="1.4" />
          <path d="M50 35.5 L52 37 L54 35.5" fill="none" stroke="#16a34a" strokeWidth="1.3" strokeLinecap="round" />
        </g>
        <circle cx="47" cy="36" r="1.8" fill="#7dd3fc" stroke="#0284c7" strokeWidth="0.7" className="et-splash-l" />
        <circle cx="58" cy="36" r="1.9" fill="#bae6fd" stroke="#0284c7" strokeWidth="0.7" className="et-splash-r" />
        <circle cx="50" cy="34" r="2.2" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="0.8" opacity="0.9" className="et-bubble-rise" />
        <circle cx="56" cy="32" r="1.6" fill="#ffffff" stroke="#7dd3fc" strokeWidth="0.7" opacity="0.9" className="et-bubble-rise" style={{ animationDelay: '-0.6s' }} />
      </g>
    );
  }
  if (regionId === 'wheat_environment') {
    return (
      <g>
        <g className="et-dough-squash">
          <ellipse cx="52" cy="45" rx="9" ry="5" fill="#fef3c7" stroke={INK} strokeWidth="1.5" />
        </g>
        <g className="et-knead-press">
          <ellipse cx="47" cy="41" rx="3.4" ry="2.8" fill="#fcd9b6" stroke={INK} strokeWidth="1.3" />
          <ellipse cx="56" cy="41" rx="3.4" ry="2.8" fill="#fcd9b6" stroke={INK} strokeWidth="1.3" />
        </g>
        <circle cx="48" cy="38" r="2.6" fill="#ffffff" opacity="0.8" className="et-bubble-rise" />
        <circle cx="56" cy="37" r="2.1" fill="#ffffff" opacity="0.7" className="et-bubble-rise" style={{ animationDelay: '-0.5s' }} />
      </g>
    );
  }
  if (regionId === 'dairy_cheese') {
    return (
      <g>
        <ellipse cx="52" cy="44" rx="8.5" ry="4.2" fill="#f8fafc" stroke={INK} strokeWidth="1.4" />
        <ellipse cx="52" cy="44" rx="5" ry="2.2" fill="none" stroke="#fde68a" strokeWidth="1.2" strokeDasharray="3 2" />
        <g className="et-stir-paddle">
          <rect x="50.8" y="29" width="2.8" height="15" rx="1.2" fill="#a16207" stroke={INK} strokeWidth="1.2" />
          <ellipse cx="52.2" cy="33" rx="3.5" ry="2.8" fill="#fcd9b6" stroke={INK} strokeWidth="1.3" />
        </g>
        <circle cx="48" cy="40" r="1.8" fill="#ffffff" stroke="#fde047" strokeWidth="0.7" className="et-bubble-rise" />
        <circle cx="56" cy="39" r="1.5" fill="#ffffff" stroke="#fde047" strokeWidth="0.7" className="et-bubble-rise" style={{ animationDelay: '-0.7s' }} />
      </g>
    );
  }
  if (regionId === 'coffee_cafe') {
    return (
      <g>
        <rect x="52" y="41" width="9" height="8.5" rx="2" fill="#fff8e7" stroke={INK} strokeWidth="1.4" />
        <path d="M61 43 Q64.5 45 61 47.5" fill="none" stroke={INK} strokeWidth="1.3" />
        <ellipse cx="56.5" cy="41.5" rx="3.6" ry="1.4" fill="#78350f" />
        <g className="et-kettle-pour">
          <path d="M40 32 L49 32 L48 39 L41 39 Z" fill="#c2410c" stroke={INK} strokeWidth="1.3" />
          <path d="M49 34 Q54 34 55 37" fill="none" stroke="#ea580c" strokeWidth="2.1" strokeLinecap="round" />
          <line x1="55" y1="37" x2="56" y2="42" stroke="#78350f" strokeWidth="1.8" className="et-water-stream" />
        </g>
        <circle cx="56" cy="36" r="2.2" fill="#fff8e7" opacity="0.82" className="et-bubble-rise" />
        <circle cx="58" cy="33" r="1.8" fill="#fff8e7" opacity="0.7" className="et-bubble-rise" style={{ animationDelay: '-0.8s' }} />
      </g>
    );
  }
  if (regionId === 'carrot_garden') {
    return (
      <g>
        <line x1="52" y1="27" x2="52" y2="40" stroke="#38bdf8" strokeWidth="2.4" strokeDasharray="3 2.5" className="et-water-stream" />
        <g className="et-scrub-l">
          <path d="M45 43 L58 39 L59 44 L46 47 Z" fill="#f97316" stroke={INK} strokeWidth="1.3" />
          <path d="M58 40 L62 37 M59 42 L63 41" stroke="#16a34a" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="48" cy="40" rx="3.2" ry="2.6" fill="#fcd9b6" stroke={INK} strokeWidth="1.3" />
        </g>
        <circle cx="48" cy="35" r="1.8" fill="#7dd3fc" className="et-splash-l" />
        <circle cx="57" cy="36" r="1.8" fill="#bae6fd" className="et-splash-r" />
        <circle cx="55" cy="32" r="2" fill="#fde047" className="et-sparkle" />
      </g>
    );
  }
  if (regionId === 'mushroom_forest') {
    return (
      <g>
        <rect x="43" y="43" width="18" height="4.5" rx="1.5" fill="#9c6b43" stroke={INK} strokeWidth="1.3" />
        <g className="et-scrub-r">
          <path d="M46 42 Q50 34 54 42 Z" fill="#b45309" stroke={INK} strokeWidth="1.3" />
          <path d="M52 42 Q56 35 60 42 Z" fill="#92400e" stroke={INK} strokeWidth="1.3" />
          <ellipse cx="52" cy="39" rx="3.1" ry="2.5" fill="#fcd9b6" stroke={INK} strokeWidth="1.25" />
        </g>
        <circle cx="49" cy="35" r="2" fill="#fde047" opacity="0.8" className="et-bubble-rise" />
        <circle cx="57" cy="34" r="1.8" fill="#fef08a" opacity="0.75" className="et-bubble-rise" style={{ animationDelay: '-0.6s' }} />
      </g>
    );
  }
  return (
    <g>
      <rect x="46" y="41" width="13" height="9" rx="2" fill="#7a5030" stroke={INK} strokeWidth="1.35" />
      <ellipse cx="52.5" cy="41.5" rx="5.5" ry="2" fill="#9333ea" />
      <g className="et-press-pump">
        <line x1="44" y1="31" x2="60" y2="33" stroke="#92400e" strokeWidth="3.2" strokeLinecap="round" />
        <ellipse cx="53" cy="32" rx="3.3" ry="2.6" fill="#fcd9b6" stroke={INK} strokeWidth="1.3" />
      </g>
      <circle cx="51" cy="46" r="1.9" fill="#a855f7" className="et-drop-fall" />
      <circle cx="55" cy="45" r="1.7" fill="#c084fc" className="et-drop-fall" style={{ animationDelay: '-0.3s' }} />
    </g>
  );
}

// ==========================================
// 1. UNIFIED PLAYER HERO AVATAR (UNMISTAKABLE FEMALE VS MALE!)
// ==========================================
const ChibiAvatarArtwork = memo(function ChibiAvatarArtwork({
  avatar = {},
  animated = false,
  workMode = 'idle_work',
  cropKind = 'tomato',
  regionId = 'tomato_education',
  footLRef = null,
  footRRef = null,
  armLRef = null,
  armRRef = null
}) {
  const skinHex = (ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar?.skin) || ESSAY_TOWN_WARDROBE.skins[0]).hex;
  const hairHex = (ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar?.hairColor) || ESSAY_TOWN_WARDROBE.hairColors[0]).hex;
  const outfit = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar?.outfit) || ESSAY_TOWN_WARDROBE.outfits[0];
  const hairStyle = avatar?.hairStyle || 'bob';
  const acc = avatar?.accessory || 'none';
  const isFemale = avatar?.gender !== 'male';
  const isFarmerPlaid = outfit.id === 'farmer';

  // Single unified motion source: RAF drives gait while walking; CSS only gently breathes when idle/working!
  const bodyAnimClass = !animated ? undefined : (workMode === 'walking' ? undefined : 'et-breathe');
  const armRWaveClass = animated && workMode === 'selling' ? 'et-arm-wave' : undefined;

  return (
    <g className={bodyAnimClass}>
      <ellipse cx="32" cy="61" rx="15" ry="5" fill={INK} opacity="0.22" />
      <g ref={footLRef}><ellipse cx="24" cy="56" rx="5" ry="3.8" fill="#7a5030" stroke={INK} strokeWidth="1.85" /></g>
      <g ref={footRRef}><ellipse cx="40" cy="56" rx="5" ry="3.8" fill="#7a5030" stroke={INK} strokeWidth="1.85" /></g>

      {/* Distinct Female A-line Dress vs Male Overalls/Pants */}
      {isFemale ? (
        <g>
          <path d="M18 40 C18 35, 46 35, 46 40 L51 54 C42 57, 22 57, 13 54 Z" fill={isFarmerPlaid ? '#f472b6' : outfit.color} stroke={INK} strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M13 53 Q22 56.5 32 54.5 Q42 56.5 51 53" fill="none" stroke="#fff8e7" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M24 39 L40 39 L43 52 L21 52 Z" fill="#fff8e7" opacity="0.88" stroke={INK} strokeWidth="1.1" />
        </g>
      ) : (
        <g>
          <path d="M17 40 C17 34.5, 47 34.5, 47 40 L48 53 C48 56, 16 56, 16 53 Z" fill={isFarmerPlaid ? '#d96b52' : outfit.color} stroke={INK} strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M17 46 L47 46 L48 54 L16 54 Z" fill={isFarmerPlaid ? '#3b82f6' : outfit.accent} stroke={INK} strokeWidth="1.2" />
          <line x1="25" y1="38" x2="25" y2="46" stroke={INK} strokeWidth="2" />
          <line x1="39" y1="38" x2="39" y2="46" stroke={INK} strokeWidth="2" />
          <rect x="29.5" y="45" width="5" height="3.5" rx="1" fill="#fde047" stroke={INK} strokeWidth="1.1" />
        </g>
      )}

      {animated && workMode === 'station_work' ? (
        <StationWorkAnimation regionId={regionId} />
      ) : (
        <>
          <g ref={armLRef}><ellipse cx="14.5" cy="46" rx="4.4" ry="3.8" fill={skinHex} stroke={INK} strokeWidth="1.75" /></g>
          <g ref={armRRef} className={armRWaveClass}>
            <ellipse cx="49.5" cy="46" rx="4.4" ry="3.8" fill={skinHex} stroke={INK} strokeWidth="1.75" />
            {animated && workMode === 'watering' && (
              regionId === 'dairy_cheese' ? (
                <g transform="translate(52, 43) rotate(18)">
                  <path d="M-5 -4 L5 -4 L4 5 L-4 5 Z" fill="#b45309" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
                  <ellipse cx="0" cy="-4" rx="5" ry="1.8" fill="#7dd3fc" stroke={INK} strokeWidth="1" />
                  <path d="M-4 -4 Q0 -10 4 -4" fill="none" stroke={INK} strokeWidth="1.2" />
                  <circle cx="8" cy="2" r="1.8" fill="#38bdf8" className="et-drop-fall" />
                  <circle cx="11" cy="4" r="1.5" fill="#bae6fd" className="et-drop-fall" style={{ animationDelay: '-0.26s' }} />
                </g>
              ) : (
                <g transform="translate(52, 43) rotate(24)">
                  <rect x="-5" y="-5" width="12" height="9" rx="2.5" fill="#38bdf8" stroke={INK} strokeWidth="1.5" />
                  <line x1="7" y1="-2" x2="14" y2="-5" stroke="#0284c7" strokeWidth="2.3" strokeLinecap="round" />
                  <circle cx="16" cy="2" r="1.8" fill="#38bdf8" className="et-drop-fall" />
                  <circle cx="19" cy="4" r="1.6" fill="#7dd3fc" className="et-drop-fall" style={{ animationDelay: '-0.22s' }} />
                  <circle cx="14" cy="5" r="1.5" fill="#bae6fd" className="et-drop-fall" style={{ animationDelay: '-0.44s' }} />
                  <ellipse cx="17" cy="14" rx="5" ry="2" fill="#7dd3fc" opacity="0.5" className="et-hero-ring" />
                </g>
              )
            )}
            {animated && workMode === 'planting' && (
              regionId === 'dairy_cheese' ? (
                <g transform="translate(52, 43)">
                  <g className="et-trowel-dig">
                    <rect x="-2" y="-5" width="12" height="8" rx="2.5" fill="#facc15" stroke={INK} strokeWidth="1.35" />
                    <line x1="-2" y1="-1" x2="10" y2="-1" stroke="#b45309" strokeWidth="1.3" />
                    <line x1="1" y1="-5" x2="1" y2="3" stroke="#ca8a04" strokeWidth="1" />
                    <line x1="7" y1="-5" x2="7" y2="3" stroke="#ca8a04" strokeWidth="1" />
                  </g>
                  <circle cx="6" cy="4" r="1.6" fill="#fde047" className="et-seed-drop" />
                </g>
              ) : (
                <g transform="translate(51, 45)">
                  <g className="et-trowel-dig">
                    <rect x="0" y="-1" width="9" height="2.4" rx="1" fill="#78350f" stroke={INK} strokeWidth="1" />
                    <path d="M9 -3 L15 0 L9 3 Z" fill="#94a3b8" stroke={INK} strokeWidth="1.1" />
                  </g>
                  <circle cx="5" cy="3" r="2.1" fill="#fde047" stroke={INK} strokeWidth="0.9" className="et-seed-drop" />
                  <circle cx="9" cy="2" r="1.9" fill="#eab308" stroke={INK} strokeWidth="0.9" className="et-seed-drop" style={{ animationDelay: '-0.3s' }} />
                </g>
              )
            )}
            {animated && workMode === 'idle_work' && (
              <g transform="translate(52, 41) rotate(-12)">
                <rect x="-4" y="-6" width="8" height="10" rx="1.5" fill="#fff8e7" stroke={INK} strokeWidth="1.35" />
                <line x1="-2" y1="-2" x2="2" y2="-2" stroke="#0284c7" strokeWidth="1.25" />
                <line x1="-2" y1="1" x2="2" y2="1" stroke="#0284c7" strokeWidth="1.25" />
              </g>
            )}
            {animated && workMode === 'selling' && (
              <g transform="translate(56, 36)">
                <circle cx="0" cy="0" r="4.8" fill="#facc15" stroke={INK} strokeWidth="1.3" className="et-sparkle" />
                <text x="0" y="2.6" textAnchor="middle" fontSize="6.5" fontWeight="900" fill={INK}>$</text>
              </g>
            )}
          </g>
        </>
      )}

      {animated && workMode === 'harvesting' && (
        <g className="et-lift-up" transform="translate(32, -2)">
          {cropKind === 'milk' ? (
            <g>
              <rect x="-4.8" y="-6.5" width="9.6" height="12.5" rx="2.2" fill="#ffffff" stroke={INK} strokeWidth="1.5" />
              <rect x="-2.8" y="-10" width="5.6" height="3.8" rx="1" fill="#38bdf8" stroke={INK} strokeWidth="1.1" />
            </g>
          ) : (
            <circle cx="0" cy="0" r="6.8" fill={cropKind === 'grape' ? '#9333ea' : (cropKind === 'wheat' ? '#eab308' : (cropKind === 'carrot' || cropKind === 'pumpkin' ? '#f97316' : '#ef4444'))} stroke={INK} strokeWidth="1.6" />
          )}
          <circle cx="-11" cy="-3" r="2.2" fill="#fde047" className="et-sparkle" />
          <circle cx="11" cy="-4" r="2" fill="#fff8e7" className="et-sparkle" style={{ animationDelay: '-0.4s' }} />
        </g>
      )}

      {/* Back Hair Layer */}
      {isFemale && <rect x="10" y="15" width="44" height="24" rx="12" fill={hairHex} stroke={INK} strokeWidth="1.85" />}
      {hairStyle === 'ponytail' && <ellipse cx="51" cy="25" rx="6.2" ry="8.8" fill={hairHex} stroke={INK} strokeWidth="1.85" transform="rotate(20 51 25)" />}
      {hairStyle === 'bun' && <circle cx="32" cy="8.5" r="7.2" fill={hairHex} stroke={INK} strokeWidth="1.85" />}

      {/* Storybook Face */}
      <StorybookFace skinHex={skinHex} isFemale={isFemale} animated={animated} />

      {/* Front Fringe (softer for female, textured boyish crop for male) */}
      {isFemale ? (
        <path d="M13 24 C13 10.5, 51 10.5, 51 24 C46 17, 40 19, 32 18.5 C24 19, 18 17, 13 24 Z" fill={hairHex} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      ) : (
        <path d="M13 23 C13 9.5, 51 9.5, 51 23 L46 18 L41 21 L35 16.5 L28 21 L22 17 L13 23 Z" fill={hairHex} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      )}

      {/* Cute Female Ribbon Bow Clip */}
      {isFemale && acc === 'none' && (
        <g transform="translate(46, 15) rotate(18)">
          <ellipse cx="-4.5" cy="0" rx="4.5" ry="2.8" fill="#fb7185" stroke={INK} strokeWidth="1.2" />
          <ellipse cx="4.5" cy="0" rx="4.5" ry="2.8" fill="#fb7185" stroke={INK} strokeWidth="1.2" />
          <circle cx="0" cy="0" r="2.2" fill="#fda4af" stroke={INK} strokeWidth="1.1" />
        </g>
      )}

      {acc === 'glasses' && (
        <g fill="none" stroke={INK} strokeWidth="1.8">
          <circle cx="24" cy="27.5" r="5" /><circle cx="40" cy="27.5" r="5" /><line x1="29" y1="27.5" x2="35" y2="27.5" />
        </g>
      )}
      {acc === 'straw_hat' && (
        <g>
          <ellipse cx="32" cy="14" rx="22" ry="6" fill="#f5c967" stroke={INK} strokeWidth="1.9" />
          <path d="M19 14 C19 3, 45 3, 45 14 Z" fill="#f2b84b" stroke={INK} strokeWidth="1.9" />
          <rect x="19" y="10.2" width="26" height="3.5" fill={P.roofRed} stroke={INK} strokeWidth="1.1" />
        </g>
      )}
      {acc === 'chef_hat' && (
        <g>
          <rect x="20" y="9" width="24" height="7" rx="2.5" fill="#fff8e7" stroke={INK} strokeWidth="1.8" />
          <circle cx="24" cy="7" r="5.5" fill="#fff8e7" stroke={INK} strokeWidth="1.8" />
          <circle cx="32" cy="5.5" r="6" fill="#fff8e7" stroke={INK} strokeWidth="1.8" />
          <circle cx="40" cy="7" r="5.5" fill="#fff8e7" stroke={INK} strokeWidth="1.8" />
        </g>
      )}
      {acc === 'crown' && (
        <path d="M19 14 L21 4 L28 10 L32 2 L36 10 L43 4 L45 14 Z" fill="#facc15" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      )}
    </g>
  );
});

export function ChibiAvatarSvg({ avatar = {}, size = 50, animated = false, workMode = 'idle_work', className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 68" className={className} aria-hidden="true">
      <ChibiAvatarArtwork avatar={avatar} animated={animated} workMode={workMode} />
    </svg>
  );
}

// ==========================================
// 2. UNIFIED STORYBOOK NPC CHARACTERS (100% SAME ARTIST STYLE!)
// ==========================================
function PlanterNpcArtwork() {
  return (
    <g transform="translate(-28, -44) scale(0.9)">
      <ellipse cx="32" cy="60" rx="15" ry="5" fill={INK} opacity="0.22" />
      <ellipse cx="24" cy="55" rx="5" ry="3.8" fill="#7a5030" stroke={INK} strokeWidth="1.85" />
      <ellipse cx="40" cy="55" rx="5" ry="3.8" fill="#7a5030" stroke={INK} strokeWidth="1.85" />
      <path d="M17 40 C17 34.5, 47 34.5, 47 40 L48 53 C48 56, 16 56, 16 53 Z" fill="#16a34a" stroke={INK} strokeWidth="1.85" />
      <path d="M17 46 L47 46 L48 54 L16 54 Z" fill="#92400e" stroke={INK} strokeWidth="1.2" />
      <ellipse cx="14.5" cy="46" rx="4.2" ry="3.6" fill="#fcd9b6" stroke={INK} strokeWidth="1.7" />
      <ellipse cx="49.5" cy="46" rx="4.2" ry="3.6" fill="#fcd9b6" stroke={INK} strokeWidth="1.7" />
      <rect x="50" y="38" width="3.2" height="14" rx="1" fill="#78350f" stroke={INK} strokeWidth="1.1" />
      <ellipse cx="51.6" cy="36" rx="4.2" ry="2.8" fill="#94a3b8" stroke={INK} strokeWidth="1.2" />
      <StorybookFace skinHex="#fcd9b6" isFemale={false} />
      <path d="M13 22 C13 10, 51 10, 51 22 Z" fill="#78350f" stroke={INK} strokeWidth="1.6" />
      <ellipse cx="32" cy="14" rx="22" ry="5.8" fill="#f5c967" stroke={INK} strokeWidth="1.9" />
      <path d="M19 14 C19 4, 45 4, 45 14 Z" fill="#f2b84b" stroke={INK} strokeWidth="1.9" />
      <rect x="19" y="10.2" width="26" height="3.2" fill="#16a34a" stroke={INK} strokeWidth="1" />
    </g>
  );
}

function HarvesterNpcArtwork({ cropColor = '#ef4444', fillRef = null }) {
  return (
    <g transform="translate(-28, -44) scale(0.9)">
      <ellipse cx="32" cy="60" rx="16" ry="5" fill={INK} opacity="0.22" />
      <ellipse cx="24" cy="55" rx="5" ry="3.8" fill="#7a5030" stroke={INK} strokeWidth="1.85" />
      <ellipse cx="40" cy="55" rx="5" ry="3.8" fill="#7a5030" stroke={INK} strokeWidth="1.85" />
      <path d="M18 40 C18 35, 46 35, 46 40 L51 54 C42 57, 22 57, 13 54 Z" fill="#f472b6" stroke={INK} strokeWidth="1.85" />
      <path d="M23 39 L41 39 L43 52 L21 52 Z" fill="#fff8e7" opacity="0.9" stroke={INK} strokeWidth="1" />
      <rect x="10" y="15" width="44" height="23" rx="11.5" fill="#7c2d12" stroke={INK} strokeWidth="1.85" />
      <StorybookFace skinHex="#fde2cc" isFemale />
      <path d="M13 24 C13 10.5, 51 10.5, 51 24 C46 17, 40 19, 32 18.5 C24 19, 18 17, 13 24 Z" fill="#7c2d12" stroke={INK} strokeWidth="1.8" />
      <g transform="translate(36, 40)">
        <g ref={fillRef} style={{ display: 'none' }}>
          <circle cx="6" cy="2" r="5" fill={cropColor} stroke={INK} strokeWidth="1.25" />
          <circle cx="13" cy="1" r="5.2" fill={cropColor} stroke={INK} strokeWidth="1.25" />
          <circle cx="19" cy="3" r="4.8" fill={cropColor} stroke={INK} strokeWidth="1.25" />
          <circle cx="10" cy="-2" r="4" fill="#fde047" opacity="0.45" />
        </g>
        <path d="M0 4 L25 4 L21 15 L4 15 Z" fill="#d49a68" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <line x1="3" y1="8.5" x2="22" y2="8.5" stroke="#9c6b43" strokeWidth="1.3" />
        <path d="M3 4 Q12.5 -8 22 4" fill="none" stroke="#9c6b43" strokeWidth="1.7" />
      </g>
    </g>
  );
}

function SellerNpcArtwork() {
  return (
    <g transform="translate(-28, -44) scale(0.9)">
      <ellipse cx="32" cy="60" rx="15" ry="5" fill={INK} opacity="0.22" />
      <ellipse cx="24" cy="55" rx="5" ry="3.8" fill="#334155" stroke={INK} strokeWidth="1.85" />
      <ellipse cx="40" cy="55" rx="5" ry="3.8" fill="#334155" stroke={INK} strokeWidth="1.85" />
      <path d="M17 40 C17 34.5, 47 34.5, 47 40 L48 53 C48 56, 16 56, 16 53 Z" fill="#0284c7" stroke={INK} strokeWidth="1.85" />
      <path d="M23 40 L41 40 L41 53 L23 53 Z" fill="#f59e0b" opacity="0.9" stroke={INK} strokeWidth="1.1" />
      <StorybookFace skinHex="#fcd9b6" isFemale={false} />
      <path d="M12 20 C12 9, 52 9, 52 20 Z" fill="#0369a1" stroke={INK} strokeWidth="1.85" />
      <ellipse cx="38" cy="20" rx="15" ry="3.2" fill="#0284c7" stroke={INK} strokeWidth="1.5" />
      <g transform="translate(38, 41)">
        <rect x="0" y="0" width="18" height="14" rx="2.5" fill="#d49a68" stroke={INK} strokeWidth="1.6" />
        <line x1="0" y1="6.5" x2="18" y2="6.5" stroke="#9c6b43" strokeWidth="1.3" />
      </g>
    </g>
  );
}

// ==========================================
// 3. REGION-SPECIFIC ANIMATED CHEF (PAUSES CALMLY WHEN FACTORIES ARE IDLE!)
// ==========================================
function RegionChefArtwork({ regionId = 'tomato_education', x = 424, y = 396, level = 1, isWorking = false }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className="et-breathe" style={{ animationDuration: isWorking ? '1.4s' : '2.4s' }}>
        <g transform="translate(-28, -46) scale(0.92)">
          <ellipse cx="32" cy="60" rx="15" ry="5" fill={INK} opacity="0.24" />
          <ellipse cx="24" cy="55" rx="5" ry="3.8" fill="#475569" stroke={INK} strokeWidth="1.85" />
          <ellipse cx="40" cy="55" rx="5" ry="3.8" fill="#475569" stroke={INK} strokeWidth="1.85" />
          <path d="M17 40 C17 34, 47 34, 47 40 L48 52 C48 55, 16 55, 16 52 Z" fill="#fff8e7" stroke={INK} strokeWidth="1.85" />
          <path d="M23 41 L41 41 L42 53 L22 53 Z" fill="#dc2626" opacity="0.88" />
          <StorybookFace skinHex="#fcd9b6" isFemale={false} animated />
          <rect x="19" y="10" width="26" height="7" rx="2.5" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
          <circle cx="24" cy="7" r="5.8" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
          <circle cx="32" cy="5" r="6.4" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
          <circle cx="40" cy="7" r="5.8" fill="#ffffff" stroke={INK} strokeWidth="1.8" />

          {isWorking ? (
            <StationWorkAnimation regionId={regionId} />
          ) : (
            <g>
              <ellipse cx="14.5" cy="46" rx="4.2" ry="3.6" fill="#fcd9b6" stroke={INK} strokeWidth="1.7" />
              <ellipse cx="49.5" cy="46" rx="4.2" ry="3.6" fill="#fcd9b6" stroke={INK} strokeWidth="1.7" />
            </g>
          )}
        </g>
      </g>
      <AutoBadge label={isWorking ? `Bếp Lv.${level}` : `Chờ NL Lv.${level}`} color={isWorking ? '#d97706' : '#64748b'} y={-58} />
    </g>
  );
}

// Exported matching Shop portrait component so Shop & Map characters look 100% unified!
export function NpcRoleIcon({ roleId = 'auto_planter', size = 50 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 68" aria-hidden="true">
      {roleId === 'auto_planter' && <g transform="translate(29, 44)"><PlanterNpcArtwork /></g>}
      {roleId === 'auto_harvester' && <g transform="translate(28, 44)"><HarvesterNpcArtwork cropColor="#ef4444" /></g>}
      {roleId === 'auto_chef' && (
        <g>
          <ellipse cx="32" cy="60" rx="15" ry="5" fill={INK} opacity="0.22" />
          <path d="M17 40 C17 34, 47 34, 47 40 L48 53 C48 56, 16 56, 16 53 Z" fill="#fff8e7" stroke={INK} strokeWidth="1.85" />
          <path d="M23 41 L41 41 L42 53 L22 53 Z" fill="#dc2626" opacity="0.88" />
          <StorybookFace skinHex="#fcd9b6" isFemale={false} />
          <rect x="19" y="10" width="26" height="7" rx="2.5" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
          <circle cx="24" cy="7" r="5.8" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
          <circle cx="32" cy="5" r="6.4" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
          <circle cx="40" cy="7" r="5.8" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
        </g>
      )}
      {roleId === 'auto_seller' && <g transform="translate(28, 44)"><SellerNpcArtwork /></g>}
    </svg>
  );
}

// ==========================================
// 4. LIVING AMBIENT WORLD MOTION (WINDMILLS, GEARS, SMOKE, WATER, FIREFLIES, LEAVES)
// ==========================================
function AmbientWorldMotion({ regionId, factories = {}, nowMs = 0 }) {
  const juiceRunning = factories?.juice_factory?.state === 'processing' && (factories?.juice_factory?.readyAtMs || 0) > nowMs;
  const cafeRunning = factories?.cafe_roastery?.state === 'processing' && (factories?.cafe_roastery?.readyAtMs || 0) > nowMs;

  if (regionId === 'wheat_environment') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {/* Rotating Windmill Blades right over painted hub */}
        <g transform="translate(946, 134)">
          <g className="et-spin" style={{ animationDuration: '9s' }}>
            {[0, 90, 180, 270].map(deg => (
              <g key={deg} transform={`rotate(${deg})`}>
                <rect x="-4" y="-56" width="8" height="54" rx="2" fill="#f5e6c8" stroke={INK} strokeWidth="1.6" />
                <rect x="4" y="-52" width="12" height="36" rx="1.5" fill="#fff8e7" stroke={INK} strokeWidth="1.2" opacity="0.92" />
              </g>
            ))}
            <circle cx="0" cy="0" r="8" fill="#7a5030" stroke={INK} strokeWidth="2" />
          </g>
        </g>
        {/* Bakery chimney smoke */}
        <circle cx="624" cy="88" r="8" fill="#fff8e7" className="et-steam" />
        <circle cx="634" cy="76" r="10" fill="#fff8e7" className="et-steam" style={{ animationDelay: '-1.1s' }} />
      </g>
    );
  }

  if (regionId === 'dairy_cheese') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <g transform="translate(336, 98)">
          <g className="et-spin" style={{ animationDuration: '11s' }}>
            {[0, 90, 180, 270].map(deg => (
              <rect key={deg} x="-3" y="-34" width="6" height="32" rx="1.5" fill="#f5e6c8" stroke={INK} strokeWidth="1.3" transform={`rotate(${deg})`} />
            ))}
            <circle cx="0" cy="0" r="5" fill="#7a5030" stroke={INK} strokeWidth="1.5" />
          </g>
        </g>
      </g>
    );
  }

  if (regionId === 'tomato_education') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {juiceRunning && (
          <>
            <g transform="translate(548, 366)">
              <g className="et-spin" style={{ animationDuration: '2.8s' }}>
                <circle cx="0" cy="0" r="12" fill="none" stroke="#f59e0b" strokeWidth="3.5" strokeDasharray="5 4" />
              </g>
            </g>
            <circle cx="526" cy="272" r="8" fill="#fff8e7" className="et-steam" />
            <circle cx="536" cy="262" r="6.5" fill="#fff8e7" className="et-steam" style={{ animationDelay: '-1.1s' }} />
          </>
        )}
      </g>
    );
  }

  if (regionId === 'coffee_cafe') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx="578" cy="220" r="12" fill="#fde047" opacity="0.32" className="et-hero-ring" />
        <circle cx="584" cy="344" r="10" fill="#fde047" opacity="0.28" className="et-hero-ring" />
        {cafeRunning && (
          <g transform="translate(606, 224)">
            <g className="et-spin" style={{ animationDuration: '3.2s' }}>
              <circle cx="0" cy="0" r="11" fill="none" stroke="#eab308" strokeWidth="3.5" strokeDasharray="5 4" />
            </g>
          </g>
        )}
        <ellipse cx="180" cy="110" rx="6" ry="3.5" fill="#ea580c" className="et-leaf-drift" />
        <ellipse cx="920" cy="140" rx="5.5" ry="3.2" fill="#d97706" className="et-leaf-drift" style={{ animationDelay: '-2.1s' }} />
      </g>
    );
  }

  if (regionId === 'carrot_garden') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <line x1="490" y1="422" x2="490" y2="442" stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="4 4" className="et-drop-fall" />
        <circle cx="290" cy="140" r="3" fill="#e0f2fe" className="et-sparkle" />
        <circle cx="140" cy="210" r="2.8" fill="#e0f2fe" className="et-sparkle" style={{ animationDelay: '-0.8s' }} />
      </g>
    );
  }

  if (regionId === 'mushroom_forest') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {[[180, 140], [340, 290], [740, 180], [920, 420], [520, 560]].map(([fx, fy], i) => (
          <circle key={i} cx={fx} cy={fy} r="4.5" fill="#fef08a" className="et-firefly" style={{ animationDelay: `${-i * 0.7}s` }} />
        ))}
      </g>
    );
  }

  if (regionId === 'vineyard_cellar') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <ellipse cx="260" cy="95" rx="5.5" ry="3" fill="#65a30d" className="et-leaf-drift" />
        <ellipse cx="910" cy="120" rx="5" ry="3" fill="#84cc16" className="et-leaf-drift" style={{ animationDelay: '-1.8s' }} />
      </g>
    );
  }

  return null;
}

// ==========================================
// 5. PROGRESSIVE 5-STAGE CROP OVERLAY (PASTURE-FRIENDLY & ZERO FLOATING STICKERS!)
// ==========================================
function PlotSoilStageOverlay({ zone, plot, nowMs, kind = 'tomato', clipKey = 'p0', emptyPlotsHref = null }) {
  const { poly, patchPoly, gridQuad, soilStyle } = zone;
  const quad = gridQuad || poly;
  const clipId = `et-plot-clip-${clipKey}`;
  const patchClipId = `et-plot-patch-${clipKey}`;
  const isPasture = soilStyle === 'pasture';
  const useWatercolorEmpty = Boolean(emptyPlotsHref && !isPasture);
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;

  if (plot && plot.unlocked && plot.state === 'growing') {
    const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
    if (remainMs <= 0) {
      return (
        <g style={{ pointerEvents: 'none' }}>
          <circle cx={cx - 26} cy={cy - 14} r="4.5" fill="#fde047" className="et-sparkle" />
          <circle cx={cx + 22} cy={cy - 8} r="3.5" fill="#fff8e7" className="et-sparkle" style={{ animationDelay: '-0.6s' }} />
          <circle cx={cx} cy={cy + 8} r="4" fill="#fde047" className="et-sparkle" style={{ animationDelay: '-1.1s' }} />
        </g>
      );
    }
  }

  const spots = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) spots.push(bilerpDiamond(quad, 0.26 + c * 0.24, 0.26 + r * 0.24));
  }

  const renderWatercolorEmpty = () => (
    <>
      <defs><clipPath id={patchClipId}><polygon points={polyStr(patchPoly || poly)} /></clipPath></defs>
      <image href={emptyPlotsHref} x="0" y="0" width="1120" height="680" clipPath={`url(#${patchClipId})`} preserveAspectRatio="xMidYMid meet" />
    </>
  );

  if (!plot || !plot.unlocked) {
    if (useWatercolorEmpty) {
      return (
        <g style={{ pointerEvents: 'none' }}>
          {renderWatercolorEmpty()}
          {spots.slice(0, 5).map(([sx, sy], idx) => (
            <path key={idx} transform={`translate(${sx}, ${sy})`} d="M-7 3 Q-3 -7 0 3 Q3 -8 7 3 Z" fill="#6d8d3d" stroke={INK} strokeWidth="1.1" opacity="0.88" />
          ))}
          <g transform={`translate(${cx}, ${cy + 2})`}>
            <ellipse cx="0" cy="3" rx="11" ry="6" fill="#7a5030" stroke={INK} strokeWidth="1.6" />
            <ellipse cx="0" cy="0" rx="9" ry="4.5" fill="#c79563" stroke={INK} strokeWidth="1.4" />
          </g>
        </g>
      );
    }
    return (
      <g style={{ pointerEvents: 'none' }}>
        <polygon points={polyStr(poly)} fill={isPasture ? '#96bc62' : '#8aa856'} stroke="#5f7836" strokeWidth="1.5" strokeLinejoin="round" fillOpacity={isPasture ? 0.36 : 0.92} />
        {!isPasture && spots.slice(0, 5).map(([sx, sy], idx) => (
          <path key={idx} transform={`translate(${sx}, ${sy})`} d="M-7 3 Q-3 -7 0 3 Q3 -8 7 3 Z" fill="#6d8d3d" stroke={INK} strokeWidth="1.1" opacity="0.85" />
        ))}
        {!isPasture && (
          <g transform={`translate(${cx}, ${cy + 2})`}>
            <ellipse cx="0" cy="3" rx="11" ry="6" fill="#7a5030" stroke={INK} strokeWidth="1.6" />
            <ellipse cx="0" cy="0" rx="9" ry="4.5" fill="#c79563" stroke={INK} strokeWidth="1.4" />
          </g>
        )}
      </g>
    );
  }

  if (plot.state === 'empty') {
    if (useWatercolorEmpty) {
      return <g style={{ pointerEvents: 'none' }}>{renderWatercolorEmpty()}</g>;
    }
    return (
      <g style={{ pointerEvents: 'none' }}>
        {isPasture ? (
          <polygon points={polyStr(poly)} fill="#d9c88a" stroke="none" fillOpacity="0.10" />
        ) : (
          <>
            {gridQuad && (
              <defs><clipPath id={clipId}><polygon points={polyStr(poly)} /></clipPath></defs>
            )}
            <polygon points={polyStr(poly)} fill="#b98b5a" stroke="#7d5631" strokeWidth="1.5" strokeLinejoin="round" />
            <g clipPath={gridQuad ? `url(#${clipId})` : undefined}>
              {[0.24, 0.44, 0.64, 0.82].map((v, i) => {
                const [ax, ay] = bilerpDiamond(quad, 0.1, v);
                const [bx, by] = bilerpDiamond(quad, 0.9, v);
                return <line key={i} x1={ax} y1={ay} x2={bx} y2={by} stroke="#8f6138" strokeWidth="3.6" strokeLinecap="round" opacity="0.72" />;
              })}
            </g>
          </>
        )}
      </g>
    );
  }

  if (plot.state === 'planted') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {isPasture ? (
          <>
            <polygon points={polyStr(poly)} fill="#a3e635" stroke="#557b31" strokeWidth="1.5" strokeLinejoin="round" fillOpacity="0.16" />
            {[0.25, 0.5, 0.75].map((u, idx) => {
              const [hx, hy] = bilerpDiamond(quad, u, 0.86);
              return (
                <g key={idx} transform={`translate(${hx}, ${hy})`}>
                  <ellipse cx="0" cy="2" rx="10" ry="4.5" fill="#ca8a04" stroke={INK} strokeWidth="1.1" />
                  <ellipse cx="0" cy="-1" rx="8.5" ry="3.8" fill="#fde047" stroke={INK} strokeWidth="1" />
                  <line x1="-5" y1="-1" x2="5" y2="-1" stroke="#b45309" strokeWidth="1.1" />
                </g>
              );
            })}
          </>
        ) : (
          <>
            {useWatercolorEmpty ? renderWatercolorEmpty() : (
              <polygon points={polyStr(poly)} fill="#a67749" stroke="#7d5631" strokeWidth="1.5" strokeLinejoin="round" fillOpacity="0.96" />
            )}
            {gridQuad && (
              <defs><clipPath id={clipId}><polygon points={polyStr(poly)} /></clipPath></defs>
            )}
            <g clipPath={gridQuad ? `url(#${clipId})` : undefined}>
              {spots.map(([sx, sy], idx) => (
                <g key={idx} transform={`translate(${sx}, ${sy})`}>
                  <ellipse cx="0" cy="2" rx="8" ry="4.5" fill="#825329" stroke="#5d3818" strokeWidth="1" />
                  <circle cx="-2.2" cy="0" r="2" fill="#f3d28f" stroke={INK} strokeWidth="0.8" />
                  <circle cx="2.2" cy="1" r="1.8" fill="#f3d28f" stroke={INK} strokeWidth="0.8" />
                </g>
              ))}
            </g>
          </>
        )}
      </g>
    );
  }

  const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
  const totalDur = Math.max(1000, Number(plot.durationMs) || 15000);
  const pct = Math.max(0, Math.min(1, 1 - remainMs / totalDur));
  const ripeColor = kind === 'grape' ? '#a855f7' : (kind === 'wheat' ? '#facc15' : (kind === 'carrot' || kind === 'pumpkin' ? '#fb923c' : '#facc15'));

  if (isPasture) {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <polygon points={polyStr(poly)} fill="#86efac" stroke="#4e7724" strokeWidth="1.5" strokeLinejoin="round" fillOpacity="0.14" />
        {[[-32, -24], [24, -18], [0, 14]].map(([dx, dy], idx) => (
          <g key={idx} transform={`translate(${cx + dx}, ${cy + dy})`}>
            <circle cx="0" cy="0" r="3.4" fill="#fff8e7" stroke="#38bdf8" strokeWidth="1.1" className="et-bubble-rise" style={{ animationDelay: `${-idx * 0.45}s` }} />
          </g>
        ))}
        <circle cx={cx - 12} cy={cy - 8} r="2.6" fill="#fde047" className="et-sparkle" />
        <circle cx={cx + 16} cy={cy + 6} r="2.2" fill="#ffffff" className="et-sparkle" style={{ animationDelay: '-0.7s' }} />
      </g>
    );
  }

  return (
    <g style={{ pointerEvents: 'none' }}>
      {useWatercolorEmpty ? renderWatercolorEmpty() : (
        <polygon points={polyStr(poly)} fill="#845730" stroke="#5c3a1e" strokeWidth="1.5" strokeLinejoin="round" fillOpacity="0.95" />
      )}
      {gridQuad && (
        <defs><clipPath id={clipId}><polygon points={polyStr(poly)} /></clipPath></defs>
      )}
      <g clipPath={gridQuad ? `url(#${clipId})` : undefined}>
        {spots.map(([sx, sy], idx) => {
          if (pct < 0.35) {
            return (
              <g key={idx} transform={`translate(${sx}, ${sy})`}>
                <ellipse cx="0" cy="2.5" rx="7" ry="3.8" fill="#5e3a1c" opacity="0.7" />
                <line x1="0" y1="2" x2="0" y2="-7" stroke="#4ade80" strokeWidth="2.4" strokeLinecap="round" />
                <ellipse cx="-4" cy="-8" rx="4" ry="2.2" fill="#4ade80" stroke="#166534" strokeWidth="1.1" transform="rotate(-24 -4 -8)" />
                <ellipse cx="4" cy="-8" rx="4" ry="2.2" fill="#86efac" stroke="#166534" strokeWidth="1.1" transform="rotate(24 4 -8)" />
              </g>
            );
          }
          if (pct < 0.7) {
            return (
              <g key={idx} transform={`translate(${sx}, ${sy})`}>
                <ellipse cx="0" cy="3" rx="8" ry="4" fill="#5e3a1c" opacity="0.6" />
                <circle cx="-4.2" cy="-7" r="5.6" fill="#22c55e" stroke="#14532d" strokeWidth="1.2" />
                <circle cx="4.2" cy="-8.5" r="5.4" fill="#4ade80" stroke="#14532d" strokeWidth="1.2" />
                <circle cx="0" cy="-13.5" r="5.8" fill="#16a34a" stroke="#14532d" strokeWidth="1.2" />
              </g>
            );
          }
          return (
            <g key={idx} transform={`translate(${sx}, ${sy})`}>
              <ellipse cx="0" cy="3" rx="8" ry="4" fill="#5e3a1c" opacity="0.55" />
              <circle cx="-5" cy="-8.5" r="6" fill="#16a34a" stroke="#14532d" strokeWidth="1.2" />
              <circle cx="5" cy="-10" r="5.6" fill="#22c55e" stroke="#14532d" strokeWidth="1.2" />
              <circle cx="0" cy="-16.5" r="6.4" fill="#15803d" stroke="#14532d" strokeWidth="1.2" />
              <circle cx="-2.4" cy="-11.5" r="2.8" fill={ripeColor} stroke={INK} strokeWidth="0.9" />
              <circle cx="3.2" cy="-7.5" r="2.6" fill={ripeColor} stroke={INK} strokeWidth="0.9" />
            </g>
          );
        })}
      </g>
    </g>
  );
}

// ==========================================
// 6. STATUS BUBBLES, BADGES & REALISTIC CONVEYOR BELTS
// ==========================================
function CozyStatusBubble({ x, y, type = 'task', product = 'tomato', className = 'et-bob' }) {
  const bgMap = { task: '#fde047', harvest: '#fff8e7', happy: '#34d399', happy_blue: '#38bdf8', effort: '#fb923c', water: '#38bdf8' };
  const bg = bgMap[type] || '#fff8e7';
  const colorMap = { tomato: '#ef4444', wheat: '#eab308', milk: '#f8fafc', pumpkin: '#f97316', carrot: '#f97316', mushroom: '#b45309', grape: '#9333ea', juice: '#fb923c', can: '#ef4444', bread: '#e6a84c', cheese: '#facc15', coffee: '#78350f' };
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className={className}>
        <polygon points="-4,10 4,10 0,18" fill={bg} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="0" cy="0" r="14" fill={bg} stroke={INK} strokeWidth="2.1" />
        {type === 'task' && <g><rect x="-2.2" y="-7.5" width="4.4" height="9.5" rx="2" fill={INK} /><circle cx="0" cy="5.8" r="2.2" fill={INK} /></g>}
        {type === 'water' && <path d="M0 -7.5 Q6.5 1 0 7.5 Q-6.5 1 0 -7.5 Z" fill="#e0f2fe" stroke={INK} strokeWidth="1.6" />}
        {(type === 'happy' || type === 'happy_blue') && (
          <g><circle cx="-4" cy="-2" r="1.7" fill={INK} /><circle cx="4" cy="-2" r="1.7" fill={INK} /><path d="M-5.5 2.5 Q0 7.5 5.5 2.5" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" /></g>
        )}
        {type === 'effort' && (
          <g><circle cx="-4" cy="-2" r="1.6" fill={INK} /><circle cx="4" cy="-2" r="1.6" fill={INK} /><path d="M-4 4 Q0 2 4 4" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" /></g>
        )}
        {type === 'harvest' && product === 'coin' && (
          <g><circle cx="0" cy="0" r="6.8" fill="#facc15" stroke={INK} strokeWidth="1.6" /><text x="0" y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={INK}>$</text></g>
        )}
        {type === 'harvest' && product !== 'coin' && (
          <circle cx="0" cy="0.5" r="6.4" fill={colorMap[product] || '#ef4444'} stroke={INK} strokeWidth="1.6" />
        )}
      </g>
    </g>
  );
}

function FarmPlotBadge({ x, y, plot, index, nowMs, productKind = 'tomato', showCost = true, isPasture = false }) {
  if (!plot || !plot.unlocked) {
    const cost = ESSAY_TOWN_PLOT_COSTS[index] ?? 85;
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-42" y="-13" width="84" height="26" rx="10" fill="#9c6b43" stroke="#fff8e7" strokeWidth="2" />
        <rect x="-43" y="-14" width="86" height="28" rx="11" fill="none" stroke={INK} strokeWidth="2" />
        <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff8e7">{showCost ? `Mở · ${cost} Xu` : 'Chưa mở'}</text>
      </g>
    );
  }
  if (plot.state === 'empty') {
    const emptyW = isPasture ? 86 : 72;
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x={-emptyW / 2} y="-11" width={emptyW} height="20" rx="8" fill="#fff8e7" stroke={INK} strokeWidth="1.7" opacity="0.94" />
        <text x="0" y="2.5" textAnchor="middle" fontSize="10" fontWeight="800" fill={INK}>{isPasture ? 'Chưa cho ăn' : 'Đất trống'}</text>
        <CozyStatusBubble x={0} y={-28} type="task" />
      </g>
    );
  }
  if (plot.state === 'planted') {
    const waterW = isPasture ? 92 : 72;
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x={-waterW / 2} y="-11" width={waterW} height="20" rx="8" fill="#e0f2fe" stroke={INK} strokeWidth="1.7" opacity="0.96" />
        <text x="0" y="2.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0369a1">{isPasture ? 'Cần cho uống' : 'Cần tưới'}</text>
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
        <rect x="-38" y="-15" width="76" height="30" rx="11" fill="#14532d" stroke="#fff8e7" strokeWidth="2.1" />
        <rect x="-39" y="-16" width="78" height="32" rx="12" fill="none" stroke={INK} strokeWidth="1.8" />
        <text x="0" y="0" textAnchor="middle" fontSize="11" fontWeight="900" fill="#dcfce7">{formatTimerShort(remainMs)}</text>
        <rect x="-28" y="6" width="56" height="5" rx="2.5" fill="#052e16" />
        <rect x="-28" y="6" width={Math.max(4, Math.round(56 * pct))} height="5" rx="2.5" fill="#4ade80" />
      </g>
    );
  }
  return <CozyStatusBubble x={x} y={y} type="harvest" product={productKind} />;
}

function FactoryBadgePill({ x, y, level = 1, busy = false, ready = false, remainMs = 0, product = 'juice' }) {
  const placeBelow = y < 145;
  const timerY = placeBelow ? y + 22 : y - 24;
  const bubbleY = placeBelow ? y + 30 : y - 30;
  return (
    <g style={{ pointerEvents: 'none' }}>
      <g transform={`translate(${x}, ${y})`}>
        <rect x="-21" y="-9.5" width="42" height="19" rx="8.5" fill={level >= 3 ? '#fef08a' : '#fff8e7'} stroke={INK} strokeWidth="1.7" opacity="0.95" />
        <text x="0" y="3.5" textAnchor="middle" fontSize="9.8" fontWeight="900" fill={INK}>Lv.{level}</text>
      </g>
      {busy && (
        <g transform={`translate(${x}, ${timerY})`}>
          <rect x="-26" y="-9.5" width="52" height="19" rx="8.5" fill="#14532d" stroke="#fff8e7" strokeWidth="1.8" />
          <text x="0" y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#dcfce7">{formatTimerShort(remainMs)}</text>
        </g>
      )}
      {ready && <CozyStatusBubble x={x} y={bubbleY} type="harvest" product={product} />}
    </g>
  );
}

function BeltItemSprite({ kind = 'tomato' }) {
  if (kind === 'crate') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="8.5" rx="10.5" ry="3.8" fill={INK} opacity="0.3" />
        <rect x="-9.5" y="-8" width="19" height="16" rx="2.5" fill="#d49a68" stroke={INK} strokeWidth="1.8" />
        <line x1="-8.5" y1="6.5" x2="8.5" y2="-6.5" stroke="#9c6b43" strokeWidth="1.6" />
        <rect x="-6" y="-5.5" width="12" height="3.6" rx="1" fill="#ef4444" stroke={INK} strokeWidth="0.9" />
      </g>
    );
  }
  if (kind === 'juice') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="8" rx="6" ry="2.5" fill={INK} opacity="0.28" />
        <rect x="-5.5" y="-6" width="11" height="13.5" rx="3" fill="#fb923c" stroke={INK} strokeWidth="1.7" />
        <rect x="-3" y="-10" width="6" height="4.2" rx="1.2" fill="#fde047" stroke={INK} strokeWidth="1.2" />
        <line x1="-2.5" y1="-2" x2="-2.5" y2="4" stroke="#ffffff" strokeWidth="1.4" opacity="0.6" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'cheese') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="7" rx="10.5" ry="4" fill={INK} opacity="0.28" />
        <path d="M-10 -2 L-10 3 A10 4.8 0 0 0 10 3 L10 -2 Z" fill="#eab308" stroke={INK} strokeWidth="1.6" />
        <ellipse cx="0" cy="-2" rx="10" ry="4.8" fill="#fde047" stroke={INK} strokeWidth="1.6" />
        <circle cx="-4" cy="-2.2" r="1.7" fill="#ca8a04" opacity="0.7" />
        <circle cx="3.8" cy="-1" r="2.1" fill="#ca8a04" opacity="0.65" />
        <circle cx="0.5" cy="-4.2" r="1.2" fill="#ca8a04" opacity="0.7" />
      </g>
    );
  }
  if (kind === 'pumpkin') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="7" rx="9.5" ry="3.5" fill={INK} opacity="0.28" />
        <ellipse cx="-4.5" cy="0" rx="5.2" ry="6.4" fill="#ea580c" stroke={INK} strokeWidth="1.5" />
        <ellipse cx="4.5" cy="0" rx="5.2" ry="6.4" fill="#ea580c" stroke={INK} strokeWidth="1.5" />
        <ellipse cx="0" cy="0" rx="5.6" ry="7" fill="#fb923c" stroke={INK} strokeWidth="1.6" />
        <path d="M0 -6.5 Q1.5 -11 4 -10" fill="none" stroke="#15803d" strokeWidth="2.4" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'coffee') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="7.5" rx="7" ry="2.8" fill={INK} opacity="0.28" />
        <rect x="-5.5" y="-5" width="11" height="11" rx="2.2" fill="#fff8e7" stroke={INK} strokeWidth="1.6" />
        <path d="M5.5 -2.5 Q9.2 -0.5 5.5 2.5" fill="none" stroke={INK} strokeWidth="1.5" />
        <ellipse cx="0" cy="-4.5" rx="4.6" ry="1.8" fill="#78350f" />
        <path d="M-1.5 -8 Q0 -11 1.5 -13" fill="none" stroke="#fff8e7" strokeWidth="1.3" opacity="0.85" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'bread') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="6.5" rx="10" ry="3.4" fill={INK} opacity="0.26" />
        <ellipse cx="0" cy="0" rx="10" ry="6.2" fill="#e6a84c" stroke={INK} strokeWidth="1.6" />
        <line x1="-5" y1="-3" x2="-2" y2="2" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="0" y1="-3.5" x2="2.5" y2="2" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="5" y1="-3" x2="7" y2="1.5" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'wheat') {
    return (
      <g transform="translate(0, -1) rotate(-18)">
        <ellipse cx="0" cy="5.5" rx="8" ry="2.8" fill={INK} opacity="0.24" />
        <ellipse cx="-3" cy="-2" rx="3" ry="6" fill="#facc15" stroke={INK} strokeWidth="1.2" />
        <ellipse cx="3" cy="-2" rx="3" ry="6" fill="#eab308" stroke={INK} strokeWidth="1.2" />
        <rect x="-5" y="1" width="10" height="2.6" rx="1" fill="#b45309" stroke={INK} strokeWidth="1" />
      </g>
    );
  }
  if (kind === 'dough') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="6" rx="8.5" ry="3" fill={INK} opacity="0.24" />
        <ellipse cx="0" cy="0" rx="8.5" ry="5.5" fill="#fef3c7" stroke={INK} strokeWidth="1.6" />
        <ellipse cx="-2.5" cy="-2" rx="2.5" ry="1.4" fill="#ffffff" opacity="0.7" />
      </g>
    );
  }
  if (kind === 'carrot_juice') {
    return (
      <g transform="translate(0, -2)">
        <ellipse cx="0" cy="8" rx="6" ry="2.4" fill={INK} opacity="0.28" />
        <rect x="-5" y="-5" width="10" height="12" rx="3" fill="#fb923c" stroke={INK} strokeWidth="1.5" />
        <rect x="-2.4" y="-10" width="4.8" height="5.5" rx="1" fill="#fde68a" stroke={INK} strokeWidth="1.2" />
        <rect x="-2.6" y="-11.5" width="5.2" height="2.6" rx="0.8" fill="#78350f" stroke={INK} strokeWidth="0.9" />
        <rect x="-3.4" y="-1" width="6.8" height="4.2" rx="1" fill="#dcfce7" stroke="#166534" strokeWidth="0.8" />
        <line x1="-2.2" y1="-3" x2="-2.2" y2="4" stroke="#ffffff" strokeWidth="1.1" opacity="0.55" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'mushroom_jar') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="7.5" rx="6.8" ry="2.5" fill={INK} opacity="0.28" />
        <rect x="-5.8" y="-4.5" width="11.6" height="11" rx="2.8" fill="#fef3c7" stroke={INK} strokeWidth="1.5" />
        <circle cx="-2" cy="1.2" r="2.2" fill="#b45309" opacity="0.9" />
        <circle cx="2.2" cy="2.2" r="2" fill="#92400e" opacity="0.85" />
        <rect x="-5" y="-7.5" width="10" height="3.2" rx="1" fill="#92400e" stroke={INK} strokeWidth="1.2" />
        <line x1="-3.4" y1="-2.2" x2="-3.4" y2="3.8" stroke="#ffffff" strokeWidth="1.2" opacity="0.6" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'carrot') {
    return (
      <g transform="translate(0, -1) rotate(-22)">
        <path d="M-8 2 L6 -4 L7 2 L-7 6 Z" fill="#f97316" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M6 -3 L11 -6 M7 -1 L12 -2 M6 1 L10 3" stroke="#16a34a" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'mushroom') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="7" rx="6.5" ry="2.4" fill={INK} opacity="0.25" />
        <rect x="-3.2" y="0" width="6.4" height="6.8" rx="1.6" fill="#fef3c7" stroke={INK} strokeWidth="1.4" />
        <path d="M-8.5 1 Q0 -9.5 8.5 1 Z" fill="#b45309" stroke={INK} strokeWidth="1.5" />
        <circle cx="-3" cy="-2.5" r="1.3" fill="#fef3c7" />
        <circle cx="3" cy="-3.2" r="1.1" fill="#fef3c7" />
      </g>
    );
  }
  if (kind === 'grape_bottle') {
    return (
      <g transform="translate(0, -2)">
        <ellipse cx="0" cy="8.5" rx="6" ry="2.4" fill={INK} opacity="0.28" />
        <rect x="-5" y="-4" width="10" height="12" rx="3" fill="#7e22ce" stroke={INK} strokeWidth="1.6" />
        <rect x="-2.4" y="-11" width="4.8" height="7.5" rx="1.2" fill="#581c87" stroke={INK} strokeWidth="1.4" />
        <rect x="-2.6" y="-12.5" width="5.2" height="2.8" rx="0.8" fill="#d97706" stroke={INK} strokeWidth="1" />
        <rect x="-3.8" y="-0.5" width="7.6" height="5" rx="1" fill="#fde68a" stroke={INK} strokeWidth="0.9" />
        <line x1="-2.2" y1="-2.5" x2="-2.2" y2="5" stroke="#ffffff" strokeWidth="1.1" opacity="0.45" strokeLinecap="round" />
      </g>
    );
  }
  if (kind === 'grape') {
    return (
      <g transform="translate(0, -1)">
        <ellipse cx="0" cy="7.5" rx="6.8" ry="2.5" fill={INK} opacity="0.26" />
        <circle cx="-3.5" cy="-2" r="3.4" fill="#9333ea" stroke={INK} strokeWidth="1.2" />
        <circle cx="3.5" cy="-2" r="3.4" fill="#7e22ce" stroke={INK} strokeWidth="1.2" />
        <circle cx="0" cy="-1.5" r="3.2" fill="#a855f7" stroke={INK} strokeWidth="1.1" />
        <circle cx="-2" cy="2.5" r="3.1" fill="#7e22ce" stroke={INK} strokeWidth="1.2" />
        <circle cx="2" cy="2.5" r="3.1" fill="#9333ea" stroke={INK} strokeWidth="1.2" />
        <ellipse cx="3" cy="-6.8" rx="3.2" ry="1.8" fill="#4ade80" stroke={INK} strokeWidth="1" transform="rotate(-20 3 -6.8)" />
      </g>
    );
  }
  // Default: plump red tomato + green calyx
  return (
    <g transform="translate(0, -1)">
      <ellipse cx="0" cy="6.5" rx="7.8" ry="3" fill={INK} opacity="0.28" />
      <circle cx="0" cy="-0.5" r="7.5" fill="#ef4444" stroke={INK} strokeWidth="1.7" />
      <path d="M-4 -6.5 L0 -4.5 L4 -6.5 L1.5 -3 L0 -8.2 L-1.5 -3 Z" fill="#16a34a" stroke={INK} strokeWidth="0.9" strokeLinejoin="round" />
      <circle cx="-2.6" cy="-2.2" r="1.8" fill="#ffffff" opacity="0.55" />
    </g>
  );
}

function CreativeBeltTrack({ x1, y1, x2, y2, count = 3, duration = 2.6, kind = 'tomato', fx = null }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {/* Clean rolling track dashes along exact belt centerline */}
      <line
        x1={x1} y1={y1} x2={x2} y2={y2}
        stroke="#e2e8f0" strokeWidth="2.4" strokeDasharray="6 10" strokeLinecap="round"
        opacity="0.72" className="et-belt-flow"
      />
      <circle cx={x1} cy={y1} r="3" fill="#cbd5e1" stroke={INK} strokeWidth="1" opacity="0.75" />
      <circle cx={x2} cy={y2} r="3" fill="#cbd5e1" stroke={INK} strokeWidth="1" opacity="0.75" />

      {/* Moving bespoke mini-sprites with subtle natural steam on hot items */}
      {Array.from({ length: count }).map((_, i) => {
        const delay = `${-(duration / count) * i}s`;
        const style = { '--et-x1': `${x1}px`, '--et-y1': `${y1}px`, '--et-x2': `${x2}px`, '--et-y2': `${y2}px`, animationDuration: `${duration}s`, animationDelay: delay };
        return (
          <g key={i} className="et-conveyor-item" style={style}>
            <g className={fx === 'dough_rise' ? 'et-dough-puff' : (fx === 'autumn_roll' ? 'et-autumn-wobble' : undefined)}>
              <BeltItemSprite kind={kind} />
              {fx === 'hot_steam' && (
                <circle cx="0" cy="-9" r="2.2" fill="#fff8e7" opacity="0.78" className="et-bubble-rise" />
              )}
              {fx === 'latte_aroma' && (
                <circle cx="2" cy="-12" r="2" fill="#fef3c7" opacity="0.85" className="et-bubble-rise" />
              )}
            </g>
          </g>
        );
      })}
    </g>
  );
}

function getWorkMetaForRegion(arrivalWork, regionId) {
  if (regionId === 'dairy_cheese') {
    if (arrivalWork === 'watering') return { durationMs: 1400, label: 'Đang cho bò uống...', color: '#38bdf8' };
    if (arrivalWork === 'planting') return { durationMs: 1300, label: 'Đang cho bò ăn...', color: '#84cc16' };
    if (arrivalWork === 'harvesting') return { durationMs: 1100, label: 'Đang vắt sữa...', color: '#facc15' };
  }
  if (arrivalWork === 'watering') return { durationMs: 1500, label: 'Đang tưới nước...', color: '#38bdf8' };
  if (arrivalWork === 'planting') return { durationMs: 1300, label: 'Đang gieo hạt...', color: '#22c55e' };
  if (arrivalWork === 'harvesting') return { durationMs: 1100, label: 'Đang thu hoạch...', color: '#facc15' };
  if (arrivalWork === 'station_work') return { durationMs: 1200, label: 'Đang vận hành...', color: '#fb923c' };
  return { durationMs: 1000, label: 'Đang thao tác...', color: '#facc15' };
}

function AutoBadge({ label, color = '#16a34a', y = -52 }) {
  return (
    <g transform={`translate(0, ${y})`} style={{ pointerEvents: 'none' }}>
      <rect x="-33" y="-9" width="66" height="17" rx="8" fill={color} stroke="#fff8e7" strokeWidth="1.7" />
      <text x="0" y="3" textAnchor="middle" fontSize="8.8" fontWeight="900" fill="#ffffff">{label}</text>
    </g>
  );
}

// ==========================================
// MAIN 7-REGION DIORAMA MAP
// ==========================================
export default function EssayTownIsoMap({
  activeRegionId = 'tomato_education',
  avatar = {},
  chains = null,
  factories = {},
  floatingNotice = null,
  helpers = {},
  heroFx = null,
  inventory = {},
  isStaff = false,
  isVisitMode = false,
  lastAction = null,
  nowMs = 0,
  onClickLockedZone = null,
  onHeroArrive = null,
  onPlotClick = null,
  onSelectRegion = null,
  onSelectZone = null,
  pendingHeroTask = null,
  plots = {},
  regionMastery = null,
  sentenceScores = {},
  topHud = null,
  truckCoinPops = [],
  truckDeliveryFx = null,
  tutorialTarget = null,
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

  const heroGroupRef = useRef(null);
  const heroBodyRef = useRef(null);
  const heroFlipRef = useRef(null);
  const heroFootLRef = useRef(null);
  const heroFootRRef = useRef(null);
  const heroArmLRef = useRef(null);
  const heroArmRRef = useRef(null);
  const workBarGroupRef = useRef(null);
  const workBarFillRef = useRef(null);
  const workBarTextRef = useRef(null);
  const onHeroArriveRef = useRef(onHeroArrive);
  useEffect(() => { onHeroArriveRef.current = onHeroArrive; }, [onHeroArrive]);
  const heroStateRef = useRef({
    region: 'tomato_education',
    node: 'factory_desk',
    targetNode: 'factory_desk',
    x: 478,
    y: 466,
    facing: 1,
    metrics: null,
    dist: 0,
    walkPhase: 0,
    isWalking: false,
    isWorking: false,
    workStartMs: 0,
    workDurationMs: 0,
    workTask: null,
    arrivalWork: 'idle_work',
    arrivedAtMs: 0,
    handledTaskId: 0,
    pendingTask: null
  });
  const npcCarrierGroupRef = useRef(null);
  const npcCarrierFlipRef = useRef(null);
  const harvesterFillRef = useRef(null);
  const npcPlanterGroupRef = useRef(null);
  const npcPlanterFlipRef = useRef(null);
  const npcStateRef = useRef({ carrierDist: 0, carrierDir: 1, carrierFacing: 1, planterDist: 0, planterDir: 1, planterFacing: 1 });

  const planterLvl = Number(helpers?.auto_planter?.level || 0);
  const harvesterLvl = Number(helpers?.auto_harvester?.level || 0);
  const chefLvl = Number(helpers?.auto_chef?.level || 0);
  const sellerLvl = Number(helpers?.auto_seller?.level || 0);

  const planterHired = planterLvl >= 1 && Boolean(helpers?.auto_planter?.enabled);
  const harvesterHired = harvesterLvl >= 1 && Boolean(helpers?.auto_harvester?.enabled);
  const chefHired = chefLvl >= 1 && Boolean(helpers?.auto_chef?.enabled);
  const sellerHired = sellerLvl >= 1 && Boolean(helpers?.auto_seller?.enabled);
  const chefHiredRef = useRef(chefHired);
  useEffect(() => { chefHiredRef.current = chefHired; }, [chefHired]);

  // Speeds scale directly with NPC upgrade tier!
  const planterSpeed = (ESSAY_TOWN_HELPERS.auto_planter.levels.find(l => l.level === planterLvl) || {}).walkSpeed || 58;
  const harvesterSpeed = (ESSAY_TOWN_HELPERS.auto_harvester.levels.find(l => l.level === harvesterLvl) || {}).walkSpeed || 66;

  // Check if any factory in THIS region is actively processing
  const anyRegionFactoryProcessing = (meta.factoryIds || []).some(
    fid => factories?.[fid]?.state === 'processing' && (factories?.[fid]?.readyAtMs || 0) > nowMs
  );

  const regionPlots = plots?.[currentRegion] || [];
  const hasRipeOrRaw =
    Number(inventory?.[meta.rawProductId] || 0) > 0 ||
    regionPlots.some(p => p?.unlocked && p.state === 'growing' && (p.readyAtMs || 0) <= nowMs);
  const hasRipeOrRawRef = useRef(hasRipeOrRaw);
  useEffect(() => { hasRipeOrRawRef.current = hasRipeOrRaw; }, [hasRipeOrRaw]);

  const highestUnlockedIdx = ESSAY_TOWN_REGION_ORDER.reduce((acc, rid, idx) => (unlockedChains.includes(rid) ? Math.max(acc, idx) : acc), 0);
  const visibleRegionIds = isStaff
    ? ESSAY_TOWN_REGION_ORDER
    : ESSAY_TOWN_REGION_ORDER.slice(0, Math.min(ESSAY_TOWN_REGION_ORDER.length, highestUnlockedIdx + 2));
  const hiddenRegionCount = isStaff ? 0 : Math.max(0, ESSAY_TOWN_REGION_ORDER.length - visibleRegionIds.length);

  // Synchronous DOM transform init so React re-renders NEVER snap hero/NPC back 1 frame!
  useLayoutEffect(() => {
    const graph = visual.graph;
    if (!graph) return;
    const st = heroStateRef.current;
    if (st.region !== currentRegion) {
      const def = graph.defaultNode;
      const [dx, dy] = graph.nodes[def];
      st.region = currentRegion;
      st.node = def;
      st.targetNode = def;
      st.x = dx;
      st.y = dy;
      st.metrics = null;
      st.dist = 0;
      st.walkPhase = 0;
      st.isWalking = false;
      st.isWorking = false;
      st.workStartMs = 0;
      st.workDurationMs = 0;
      st.workTask = null;
      st.arrivalWork = 'idle_work';
      st.arrivedAtMs = 0;
      st.handledTaskId = 0;
      st.pendingTask = null;
      npcStateRef.current = { carrierDist: 0, carrierDir: 1, carrierFacing: 1, planterDist: 0, planterDir: 1, planterFacing: 1 };
      if (workBarGroupRef.current) workBarGroupRef.current.style.display = 'none';
      if (heroBodyRef.current) heroBodyRef.current.setAttribute('transform', 'translate(0, 0)');
      if (heroFootLRef.current) heroFootLRef.current.removeAttribute('transform');
      if (heroFootRRef.current) heroFootRRef.current.removeAttribute('transform');
      if (heroArmLRef.current) heroArmLRef.current.removeAttribute('transform');
      if (heroArmRRef.current) heroArmRRef.current.removeAttribute('transform');
    }
    if (heroGroupRef.current) {
      heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(2)}, ${st.y.toFixed(2)})`);
    }
    if (heroFlipRef.current) {
      heroFlipRef.current.setAttribute('transform', `scale(${st.facing}, 1)`);
    }
    if (harvesterHired && npcCarrierGroupRef.current && graph.patrolCarrier?.length) {
      const cMetrics = buildPolylineMetrics(roundPolylineCorners(graph.patrolCarrier.map(n => graph.nodes[n]).filter(Boolean), 20, 4));
      const cp = samplePolylineAt(cMetrics, npcStateRef.current.carrierDist || 0);
      npcCarrierGroupRef.current.setAttribute('transform', `translate(${cp.x.toFixed(2)}, ${cp.y.toFixed(2)})`);
    }
    if (planterHired && npcPlanterGroupRef.current && graph.patrolPlanter?.length) {
      const pMetrics = buildPolylineMetrics(roundPolylineCorners(graph.patrolPlanter.map(n => graph.nodes[n]).filter(Boolean), 20, 4));
      const pp = samplePolylineAt(pMetrics, npcStateRef.current.planterDist || 0);
      npcPlanterGroupRef.current.setAttribute('transform', `translate(${pp.x.toFixed(2)}, ${pp.y.toFixed(2)})`);
    }
  }, [currentRegion, isRegionUnlocked, visual.graph, harvesterHired, planterHired]);

  useEffect(() => {
    const graph = visual.graph;
    if (!graph) return;
    const st = heroStateRef.current;

    const resetNeutralPose = () => {
      if (heroBodyRef.current) heroBodyRef.current.setAttribute('transform', 'translate(0, 0)');
      if (heroFootLRef.current) heroFootLRef.current.removeAttribute('transform');
      if (heroFootRRef.current) heroFootRRef.current.removeAttribute('transform');
      if (heroArmLRef.current) heroArmLRef.current.removeAttribute('transform');
      if (heroArmRRef.current) heroArmRRef.current.removeAttribute('transform');
    };

    const beginTimedWork = (targetNode, arrivalWork, taskObj) => {
      const wm = getWorkMetaForRegion(arrivalWork, currentRegion);
      st.node = targetNode;
      st.targetNode = targetNode;
      st.isWalking = false;
      st.metrics = null;
      st.dist = 0;
      st.pendingTask = null;
      st.isWorking = true;
      st.workStartMs = performance.now();
      st.workDurationMs = wm.durationMs;
      st.workTask = taskObj;
      st.arrivalWork = arrivalWork;
      resetNeutralPose();
      if (workBarGroupRef.current) workBarGroupRef.current.style.display = 'inline';
      if (workBarTextRef.current) workBarTextRef.current.textContent = wm.label;
      if (workBarFillRef.current) {
        workBarFillRef.current.setAttribute('fill', wm.color);
        workBarFillRef.current.setAttribute('width', '2');
      }
      setHeroWorkMode(arrivalWork);
    };

    const startWalkTo = (targetNode, arrivalWork, taskObj = null) => {
      const [tx, ty] = graph.nodes[targetNode] || [st.x, st.y];
      if ((st.isWalking || st.isWorking) && st.targetNode === targetNode) {
        if (!st.isWorking) {
          st.arrivalWork = arrivalWork;
          if (taskObj) st.pendingTask = taskObj;
        }
        return;
      }
      if (!st.isWalking && Math.hypot(tx - st.x, ty - st.y) < 18) {
        if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(2)}, ${st.y.toFixed(2)})`);
        if (taskObj) {
          beginTimedWork(targetNode, arrivalWork, taskObj);
        } else {
          resetNeutralPose();
          st.node = targetNode;
          st.targetNode = targetNode;
          st.arrivedAtMs = Date.now();
          setHeroWorkMode(arrivalWork);
        }
        return;
      }
      if (st.isWorking) {
        st.isWorking = false;
        st.workTask = null;
        if (workBarGroupRef.current) workBarGroupRef.current.style.display = 'none';
      }
      const { metrics } = buildSmoothWalkPath(graph, st.x, st.y, targetNode, 24, 5);
      if (metrics.total > 2) {
        st.targetNode = targetNode;
        st.arrivalWork = arrivalWork;
        st.pendingTask = taskObj;
        st.metrics = metrics;
        st.dist = 0;
        st.isWalking = true;
        setHeroWorkMode('walking');
      } else {
        st.x = tx;
        st.y = ty;
        if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${tx.toFixed(2)}, ${ty.toFixed(2)})`);
        if (taskObj) {
          beginTimedWork(targetNode, arrivalWork, taskObj);
        } else {
          resetNeutralPose();
          st.node = targetNode;
          st.targetNode = targetNode;
          st.arrivedAtMs = Date.now();
          setHeroWorkMode(arrivalWork);
        }
      }
    };

    if (pendingHeroTask && pendingHeroTask.regionId === currentRegion && pendingHeroTask.id !== st.handledTaskId) {
      st.handledTaskId = pendingHeroTask.id;
      let targetNode = graph.defaultNode;
      if (pendingHeroTask.targetType === 'plot' && graph.plotNodes[pendingHeroTask.plotIndex]) {
        targetNode = graph.plotNodes[pendingHeroTask.plotIndex];
      } else if (pendingHeroTask.targetType === 'factory') {
        targetNode = chefHired ? 'factory_desk' : 'chef_station';
      }
      const arrivalWork = (pendingHeroTask.actionType === 'station_work' && chefHired)
        ? 'idle_work'
        : (pendingHeroTask.actionType || 'idle_work');
      startWalkTo(targetNode, arrivalWork, pendingHeroTask);
      return undefined;
    }

    if (!anyRegionFactoryProcessing && !st.isWalking && !st.isWorking && heroWorkMode === 'station_work') {
      const id = setTimeout(() => setHeroWorkMode('idle_work'), 0);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [currentRegion, pendingHeroTask, visual.graph, chefHired, anyRegionFactoryProcessing, heroWorkMode]);

  useEffect(() => {
    if (!isRegionUnlocked) return undefined;
    const graph = visual.graph;
    if (!graph) return undefined;
    const carrierMetrics = buildPolylineMetrics(
      roundPolylineCorners((graph.patrolCarrier || []).map(n => graph.nodes[n]).filter(Boolean), 20, 4)
    );
    const planterMetrics = buildPolylineMetrics(
      roundPolylineCorners((graph.patrolPlanter || []).map(n => graph.nodes[n]).filter(Boolean), 20, 4)
    );
    let rafId = 0;
    let prevTs = null;

    const resetNeutralLimbs = () => {
      if (heroBodyRef.current) heroBodyRef.current.setAttribute('transform', 'translate(0, 0)');
      if (heroFootLRef.current) heroFootLRef.current.removeAttribute('transform');
      if (heroFootRRef.current) heroFootRRef.current.removeAttribute('transform');
      if (heroArmLRef.current) heroArmLRef.current.removeAttribute('transform');
      if (heroArmRRef.current) heroArmRRef.current.removeAttribute('transform');
    };

    const tick = (now) => {
      if (typeof document !== 'undefined' && document.hidden) {
        prevTs = null;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = prevTs === null ? 0.016 : Math.min(0.033, Math.max(0.001, (now - prevTs) / 1000));
      prevTs = now;

      const st = heroStateRef.current;
      if (st.isWalking && st.metrics && st.metrics.total > 0.5) {
        const speed = computeEasedWalkSpeed(st.dist, st.metrics.total, 215);
        const stepPx = speed * dt;
        st.dist = Math.min(st.metrics.total, st.dist + stepPx);
        const p = samplePolylineAt(st.metrics, st.dist);
        const lookP = samplePolylineAt(st.metrics, Math.min(st.metrics.total, st.dist + 28));
        st.x = p.x;
        st.y = p.y;
        st.facing = computeWalkFacing(st.facing, p.dx, lookP.dx, 0.28);
        st.walkPhase += stepPx * 0.095;
        const gait = computeSmoothWalkGait(st.walkPhase);

        if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(2)}, ${st.y.toFixed(2)})`);
        if (heroBodyRef.current) heroBodyRef.current.setAttribute('transform', `translate(0, ${gait.bodyBobY.toFixed(2)}) rotate(${gait.bodyTiltDeg.toFixed(2)})`);
        if (heroFlipRef.current) heroFlipRef.current.setAttribute('transform', `scale(${st.facing}, 1)`);
        if (heroFootLRef.current) heroFootLRef.current.setAttribute('transform', `translate(0, ${gait.footLY.toFixed(2)})`);
        if (heroFootRRef.current) heroFootRRef.current.setAttribute('transform', `translate(0, ${gait.footRY.toFixed(2)})`);
        if (heroArmLRef.current) heroArmLRef.current.setAttribute('transform', `rotate(${gait.armLRot.toFixed(1)}, 14.5, 46)`);
        if (heroArmRRef.current) heroArmRRef.current.setAttribute('transform', `rotate(${gait.armRRot.toFixed(1)}, 49.5, 46)`);

        if (st.dist >= st.metrics.total - 0.5) {
          st.isWalking = false;
          st.metrics = null;
          st.dist = 0;
          st.node = st.targetNode;
          st.arrivedAtMs = Date.now();
          resetNeutralLimbs();
          if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(2)}, ${st.y.toFixed(2)})`);
          if (st.pendingTask) {
            const nextTask = st.pendingTask;
            st.pendingTask = null;
            const workMeta = getWorkMetaForRegion(st.arrivalWork, currentRegion);
            st.isWorking = true;
            st.workStartMs = now;
            st.workDurationMs = workMeta.durationMs;
            st.workTask = nextTask;
            if (workBarGroupRef.current) workBarGroupRef.current.style.display = 'inline';
            if (workBarTextRef.current) workBarTextRef.current.textContent = workMeta.label;
            if (workBarFillRef.current) {
              workBarFillRef.current.setAttribute('fill', workMeta.color);
              workBarFillRef.current.setAttribute('width', '2');
            }
            setHeroWorkMode(st.arrivalWork || 'planting');
          } else {
            setHeroWorkMode(st.arrivalWork || 'idle_work');
          }
        }
      } else if (st.isWorking) {
        if (heroGroupRef.current) heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(2)}, ${st.y.toFixed(2)})`);
        const pct = Math.min(1, (now - st.workStartMs) / Math.max(1, st.workDurationMs));
        if (workBarFillRef.current) {
          workBarFillRef.current.setAttribute('width', Math.max(2, Math.round(pct * 68)).toString());
        }
        if (pct >= 1) {
          st.isWorking = false;
          const doneTask = st.workTask;
          st.workTask = null;
          st.arrivedAtMs = Date.now();
          if (workBarGroupRef.current) workBarGroupRef.current.style.display = 'none';
          resetNeutralLimbs();
          setHeroWorkMode(st.arrivalWork === 'station_work' && !chefHiredRef.current ? 'station_work' : 'idle_work');
          if (doneTask) onHeroArriveRef.current?.(doneTask);
        }
      } else if (heroGroupRef.current) {
        heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(2)}, ${st.y.toFixed(2)})`);
      }

      const nSt = npcStateRef.current;
      if (carrierMetrics.total > 1 && npcCarrierGroupRef.current) {
        nSt.carrierDist += harvesterSpeed * dt * nSt.carrierDir;
        if (nSt.carrierDist >= carrierMetrics.total) { nSt.carrierDist = carrierMetrics.total; nSt.carrierDir = -1; }
        else if (nSt.carrierDist <= 0) { nSt.carrierDist = 0; nSt.carrierDir = 1; }
        const p = samplePolylineAt(carrierMetrics, nSt.carrierDist);
        const s = Math.sin(nSt.carrierDist * 0.095);
        const bob = -(s * s) * 2.2;
        const tilt = s * 1.8;
        nSt.carrierFacing = computeWalkFacing(nSt.carrierFacing || 1, p.dx * nSt.carrierDir, 0, 0.28);
        npcCarrierGroupRef.current.setAttribute('transform', `translate(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
        if (npcCarrierFlipRef.current) npcCarrierFlipRef.current.setAttribute('transform', `translate(0, ${bob.toFixed(2)}) rotate(${tilt.toFixed(2)}) scale(${nSt.carrierFacing}, 1)`);
        if (harvesterFillRef.current) harvesterFillRef.current.style.display = (nSt.carrierDir === -1 && hasRipeOrRawRef.current) ? 'inline' : 'none';
      }

      if (planterMetrics.total > 1 && npcPlanterGroupRef.current) {
        nSt.planterDist += planterSpeed * dt * nSt.planterDir;
        if (nSt.planterDist >= planterMetrics.total) { nSt.planterDist = planterMetrics.total; nSt.planterDir = -1; }
        else if (nSt.planterDist <= 0) { nSt.planterDist = 0; nSt.planterDir = 1; }
        const p = samplePolylineAt(planterMetrics, nSt.planterDist);
        const s = Math.sin(nSt.planterDist * 0.095);
        const bob = -(s * s) * 2.0;
        const tilt = s * 1.6;
        nSt.planterFacing = computeWalkFacing(nSt.planterFacing || 1, p.dx * nSt.planterDir, 0, 0.28);
        npcPlanterGroupRef.current.setAttribute('transform', `translate(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
        if (npcPlanterFlipRef.current) npcPlanterFlipRef.current.setAttribute('transform', `translate(0, ${bob.toFixed(2)}) rotate(${tilt.toFixed(2)}) scale(${nSt.planterFacing}, 1)`);
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [currentRegion, isRegionUnlocked, visual.graph, harvesterHired, planterHired, harvesterSpeed, planterSpeed]);

  const activeFxBadge = (heroFx && (nowMs - (heroFx.ts || 0) < 2400) && heroFx.text)
    ? heroFx
    : (lastAction && (nowMs - (lastAction.ts || 0) < 2400) && lastAction.text ? lastAction : null);
  const hasSellableStock = Object.values(inventory || {}).some(v => (Number(v) || 0) > 0);
  const activeSceneHref = ESSAY_TOWN_SPRITES[meta.spriteKey] || ESSAY_TOWN_SPRITES.scene_tomato_farm;

  const switchRegion = (rid) => {
    if (!onSelectRegion) setRegionOverride(rid);
    onSelectRegion?.(rid);
  };

  const tooltipContent = useMemo(() => {
    if (!hoveredZone || !ZONE_META[hoveredZone]) return null;
    const fac = factories?.[hoveredZone];
    const idleNote = fac && fac.state === 'idle' ? ' · Đang nghỉ (cần NL)' : '';
    return { ...ZONE_META[hoveredZone], idleNote };
  }, [hoveredZone, factories]);

  return (
    <div className="et-map relative w-full aspect-[1120/680] max-h-[640px] mx-auto rounded-2xl border-2 border-[#4e342e]/40 overflow-hidden select-none bg-[#b3c572] shadow-[0_6px_0_rgba(78,52,46,0.2)]">
      <EssayTownMapStyles />

      {/* Top Floating Cozy Game HUD Slot */}
      {topHud && <div className="absolute top-2.5 left-2.5 right-2.5 z-30 pointer-events-none">{topHud}</div>}

      {/* Regional Trait Pill (Unique Perk per Region!) */}
      {isRegionUnlocked && meta.perkTitle && (
        <div
          title={meta.perkDesc}
          className="hidden sm:inline-flex items-center gap-1.5 absolute top-14 left-3 z-20 px-2.5 py-1 rounded-full bg-[#fff8e7]/90 border border-[#5a392c] text-[11px] font-extrabold text-[#5a392c] shadow-sm pointer-events-auto"
        >
          <span>Đặc trưng: {meta.perkTitle}</span>
        </div>
      )}

      {/* Zero-CLS Floating Notice Slot (Replaces above-map banner so screen NEVER jumps!) */}
      {floatingNotice && (
        <div className="absolute top-14 right-3 z-30 max-w-xs sm:max-w-sm pointer-events-auto">
          {floatingNotice}
        </div>
      )}

      {/* Uniform Bottom Region Progression Bar + Student Fog-of-War */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 z-30 flex items-center gap-1.5 overflow-x-auto pb-0.5" data-et-interactive="true">
        {visibleRegionIds.map(rid => {
          const rMeta = ESSAY_TOWN_REGIONS_META[rid];
          const isCurrent = currentRegion === rid;
          const isUnlocked = unlockedChains.includes(rid);
          const dynamicChain = Array.isArray(chains) ? chains.find(c => c.id === rid) : null;
          const sIds = dynamicChain?.sentences?.length
            ? dynamicChain.sentences.map(s => s.id)
            : (CHAIN_SENTENCE_IDS[rid] || []);
          const doneCount = sIds.filter(id => (sentenceScores?.[id] || 0) >= 1).length;
          const statusLabel = isUnlocked ? `${doneCount}/${sIds.length}` : `Max V${rMeta.order - 1}`;
          return (
            <button
              key={rid}
              type="button"
              onClick={() => switchRegion(rid)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold border-2 border-[#4e342e] shadow-[0_2px_0_#4e342e] whitespace-nowrap shrink-0 transition-all ${
                isCurrent ? 'bg-[#fde047] text-[#4e342e] -translate-y-0.5' : isUnlocked ? 'bg-[#fff8e7]/95 hover:bg-[#fef3d6] text-[#4e342e]' : 'bg-[#e7e5e4]/90 text-[#57534e] opacity-90'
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
          <span className="hidden sm:inline opacity-80">{tooltipContent.hint}{tooltipContent.idleNote}</span>
        </div>
      )}

      <svg viewBox="0 0 1120 680" preserveAspectRatio="xMidYMid meet" className="w-full h-full block">
        <g style={!isRegionUnlocked ? { filter: 'blur(6px) saturate(0.55) brightness(0.75)' } : undefined}>
          <image href={activeSceneHref} x="0" y="0" width="1120" height="680" preserveAspectRatio="xMidYMid meet" />
        </g>

        {!isRegionUnlocked ? (
          <g>
            <rect width="1120" height="680" fill="#2b1d18" opacity="0.22" />
            <g data-et-interactive="true" className="cursor-pointer" transform="translate(560, 340)" onClick={() => onClickLockedZone?.(currentRegion)}>
              <rect x="-215" y="-66" width="430" height="132" rx="22" fill="#fff8e7" opacity="0.96" stroke={INK} strokeWidth="3.5" />
              <text x="0" y="-22" textAnchor="middle" fontSize="17" fontWeight="900" fill={INK}>{meta.title}</text>
              <text x="0" y="6" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#6d4c41">
                {prevMeta ? `Tự động mở ngay khi Max ${prevMeta.shortLabel} (4/4 ruộng + xưởng Lv.3)` : 'Khu vực đang bị khóa'}
              </text>
              <text x="0" y="34" textAnchor="middle" fontSize="12" fontWeight="800" fill={prevMastery?.isMastered ? '#15803d' : '#b45309'}>
                {prevMastery?.isMastered
                  ? 'Đã đủ điều kiện! Bấm để mở (+30 Xu)'
                  : prevMastery
                    ? `Tiến độ ${prevMeta.shortLabel}: Ruộng ${prevMastery.plotsUnlocked}/4 · Xưởng ${(prevMastery.factories || []).map(f => `Lv.${f.level}/3`).join(' · ')}`
                    : 'Hoàn thành vùng trước để khám phá!'}
              </text>
            </g>
          </g>
        ) : (
          <g>
            {visual.plots.map((z, idx) => {
              const plot = plots?.[currentRegion]?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              const emptyPlotsHref = visual.emptyPlotsSpriteKey ? (ESSAY_TOWN_SPRITES[visual.emptyPlotsSpriteKey] || null) : null;
              return <PlotSoilStageOverlay key={`${currentRegion}-soil-${idx}`} clipKey={`${currentRegion}-${idx}`} zone={z} plot={plot} nowMs={nowMs} kind={visual.productKind} emptyPlotsHref={emptyPlotsHref} />;
            })}

            {/* Multi-floor cutaway factories (V3 3-story bottle, V5 2-story carrot loft, V6 3-story mushroom, V7 3-story barrel) */}
            <EssayTownMultiFloorFactory regionId={currentRegion} factories={factories} nowMs={nowMs} />

            {/* Calm interior mini-workers & V4 2nd-floor bean drop pipe for painted .webp scenes */}
            <PaintedFactoryInteriorOverlay regionId={currentRegion} factories={factories} nowMs={nowMs} />

            {/* Clean exterior conveyor belts (zero goofy gadget overlays) */}
            {visual.belts.map((b, idx) => {
              const fac = factories?.[b.facId];
              const isRunning = fac?.state === 'processing' && (fac?.readyAtMs || 0) > nowMs;
              if (!isRunning) return null;
              const facLvl = Number(fac?.level || 1);
              return (
                <CreativeBeltTrack
                  key={`belt-${idx}`}
                  x1={b.x1} y1={b.y1} x2={b.x2} y2={b.y2}
                  count={Math.min(4, 1 + facLvl)}
                  duration={facLvl >= 3 ? 1.7 : facLvl === 2 ? 2.2 : 2.9}
                  kind={b.kind}
                  fx={b.fx}
                />
              );
            })}

            {/* Auto-Delivery Arc & Floating +Xu Burst at Truck */}
            {truckDeliveryFx && truckDeliveryFx.regionId === currentRegion && (nowMs - (truckDeliveryFx.ts || 0) < 3000) && (() => {
              const exitBelt = visual.belts.find(b => b.toTruck) || visual.belts[visual.belts.length - 1];
              const [tx, ty] = visual.truckDrop || [visual.truckHit.bx, visual.truckHit.by + 55];
              const sx = exitBelt ? exitBelt.x2 : tx - 70;
              const sy = exitBelt ? exitBelt.y2 : ty - 20;
              const cx = (sx + tx) / 2;
              const cy = Math.min(sy, ty) - 34;
              const showSummaryPill = !truckDeliveryFx.alreadyStreamed && !(truckCoinPops || []).some(p => p.regionId === currentRegion && nowMs - p.ts < 2200);
              return (
                <g key={`td-${truckDeliveryFx.ts}`} style={{ pointerEvents: 'none' }}>
                  <path d={`M ${sx} ${sy} Q ${cx} ${cy} ${tx} ${ty}`} fill="none" stroke="#facc15" strokeWidth="3.5" strokeDasharray="6 6" className="et-belt-flow" />
                  <circle cx={tx} cy={ty} r="18" fill="#fde047" opacity="0.45" className="et-hero-ring" />
                  {showSummaryPill && (
                    <g className="et-coin-burst" transform={`translate(${visual.truckHit.bx}, ${visual.truckHit.by - 8})`}>
                      <rect x="-46" y="-15" width="92" height="30" rx="14" fill="#fde047" stroke={INK} strokeWidth="2.4" />
                      <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill={INK}>+{truckDeliveryFx.totalCoins} Xu!</text>
                    </g>
                  )}
                </g>
              );
            })()}

            {/* Live Per-Item Streaming +Xu Coin Pops Rising Out of Truck Bed */}
            {(truckCoinPops || []).filter(p => p.regionId === currentRegion && nowMs - p.ts < 2250).map(pop => {
              const [tx, ty] = visual.truckDrop || [visual.truckHit.bx, visual.truckHit.by];
              return (
                <g key={`pop-${pop.id}`} transform={`translate(${tx + (pop.offsetX || 0)}, ${ty - 14})`} style={{ pointerEvents: 'none' }} data-testid="truck-coin-pop">
                  <g className="et-coin-pop-stream">
                    <rect x="-36" y="-13" width="72" height="26" rx="13" fill="#fef08a" stroke={INK} strokeWidth="2.2" />
                    <circle cx="-21" cy="0" r="7.5" fill="#facc15" stroke={INK} strokeWidth="1.5" />
                    <text x="-21" y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={INK}>$</text>
                    <text x="8" y="4.5" textAnchor="middle" fontSize="12" fontWeight="900" fill={INK}>+{pop.deltaCoins}</text>
                  </g>
                </g>
              );
            })}

            {/* Living Ambient Scenery (Windmills, Gears, Smoke, Water, Fireflies, Leaves) */}
            <AmbientWorldMotion regionId={currentRegion} factories={factories} nowMs={nowMs} />

            {/* Hired NPC #3: Region-Specific Animated Chef */}
            {chefHired && (
              <RegionChefArtwork regionId={currentRegion} x={visual.chefPos[0]} y={visual.chefPos[1]} level={chefLvl} isWorking={anyRegionFactoryProcessing} />
            )}

            {/* Hired NPC #4: Unified Vector Seller NPC on clear ground */}
            {sellerHired && (
              <g transform={`translate(${visual.sellerPos[0]}, ${visual.sellerPos[1]})`} style={{ pointerEvents: 'none' }}>
                <g className="et-breathe"><SellerNpcArtwork /></g>
                <AutoBadge label={`Bán Lv.${sellerLvl}`} color="#0284c7" y={-54} />
              </g>
            )}

            {/* Hired NPC #2: Dynamic Empty/Full Basket Harvester (NO JSX transform -> zero RAF snap!) */}
            {harvesterHired && (
              <g ref={npcCarrierGroupRef} style={{ pointerEvents: 'none' }}>
                <g ref={npcCarrierFlipRef}><HarvesterNpcArtwork cropColor={visual.harvestColor} fillRef={harvesterFillRef} /></g>
                <AutoBadge label={`Hái Lv.${harvesterLvl}`} color="#d97706" y={-54} />
              </g>
            )}

            {/* Hired NPC #1: Unified Vector Planter NPC (NO JSX transform -> zero RAF snap!) */}
            {planterHired && (
              <g ref={npcPlanterGroupRef} style={{ pointerEvents: 'none' }}>
                <g ref={npcPlanterFlipRef}><PlanterNpcArtwork /></g>
                <AutoBadge label={`Gieo Lv.${planterLvl}`} color="#16a34a" y={-54} />
              </g>
            )}

            {/* LIVE Customized Player Hero: steady ground ring/nameplate + unified 60fps RAF body gait */}
            <g ref={heroGroupRef} style={{ pointerEvents: 'none', willChange: 'transform' }}>
              <ellipse cx="0" cy="14" rx="22" ry="7.8" fill="#fde047" opacity="0.38" />
              <ellipse cx="0" cy="14" rx="18" ry="6" fill="none" stroke="#f59e0b" strokeWidth="2" />
              <g ref={heroBodyRef}>
                <g ref={heroFlipRef}>
                  <g transform="translate(-33.9, -55.1) scale(1.06)">
                    <ChibiAvatarArtwork
                      avatar={avatar}
                      animated
                      workMode={heroWorkMode}
                      cropKind={visual.productKind}
                      regionId={currentRegion}
                      footLRef={heroFootLRef}
                      footRRef={heroFootRRef}
                      armLRef={heroArmLRef}
                      armRRef={heroArmRRef}
                    />
                  </g>
                </g>
              </g>
              <g transform="translate(0, 24)">
                <rect x="-20" y="-7.5" width="40" height="15" rx="7.5" fill="#fff8e7" stroke={INK} strokeWidth="1.5" opacity="0.92" />
                <text x="0" y="3" textAnchor="middle" fontSize="8.8" fontWeight="800" fill={INK}>{isVisitMode ? 'Khách' : 'Bạn'}</text>
              </g>
              {/* Timed work progress pill updated smoothly at 60fps via DOM refs */}
              <g ref={workBarGroupRef} transform="translate(0, -68)" style={{ display: 'none', pointerEvents: 'none' }} data-testid="hero-work-progress">
                <rect x="-44" y="-14" width="88" height="26" rx="10" fill="#fff8e7" stroke={INK} strokeWidth="2" />
                <text ref={workBarTextRef} x="0" y="-3" textAnchor="middle" fontSize="8.2" fontWeight="900" fill={INK}>Đang làm...</text>
                <rect x="-34" y="2.5" width="68" height="5" rx="2.5" fill="#e2e8f0" stroke={INK} strokeWidth="0.6" />
                <rect ref={workBarFillRef} x="-34" y="2.5" width="2" height="5" rx="2.5" fill="#38bdf8" />
              </g>
              {activeFxBadge && (
                <g key={activeFxBadge.ts} className="et-fx-float" transform="translate(0, -68)">
                  <rect x="-36" y="-12" width="72" height="24" rx="10" fill="#fff8e7" stroke="#f59e0b" strokeWidth="2.2" />
                  <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#b45309">{activeFxBadge.text}</text>
                </g>
              )}
            </g>

            {visual.plots.map((z, idx) => {
              const plot = plots?.[currentRegion]?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              const isTargeted = Boolean(
                pendingHeroTask &&
                pendingHeroTask.regionId === currentRegion &&
                pendingHeroTask.targetType === 'plot' &&
                pendingHeroTask.plotIndex === idx
              );
              return (
                <g key={`${currentRegion}-hp-${idx}`}>
                  {isTargeted && (
                    <polygon
                      points={polyStr(z.poly)}
                      fill="#fde047"
                      fillOpacity="0.14"
                      stroke="#fde047"
                      strokeWidth="3.2"
                      strokeDasharray="7 5"
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
                  <polygon
                    points={polyStr(z.poly)}
                    className="et-hotspot cursor-pointer"
                    data-et-interactive="true"
                    onClick={() => (isVisitMode ? null : (onPlotClick ? onPlotClick(currentRegion, idx) : onSelectZone?.(visual.fieldZone)))}
                    onMouseEnter={() => setHoveredZone(visual.fieldZone)}
                    onMouseLeave={() => setHoveredZone(null)}
                  />
                  <FarmPlotBadge x={z.bx} y={z.by} plot={plot} index={idx} nowMs={nowMs} productKind={visual.productKind} showCost={!isVisitMode} isPasture={z.soilStyle === 'pasture'} />
                </g>
              );
            })}

            {visual.factories.map(f => {
              const fac = factories?.[f.id] || { level: 1, state: 'idle' };
              const busy = fac.state === 'processing' && (fac.readyAtMs || 0) > nowMs;
              const ready = fac.state === 'processing' && (fac.readyAtMs || 0) <= nowMs;
              const isTargeted = Boolean(
                pendingHeroTask &&
                pendingHeroTask.regionId === currentRegion &&
                pendingHeroTask.targetType === 'factory' &&
                pendingHeroTask.factoryId === f.id
              );
              return (
                <g key={f.id}>
                  {isTargeted && (
                    <rect
                      x={f.x} y={f.y} width={f.w} height={f.h} rx="18"
                      fill="#fde047"
                      fillOpacity="0.12"
                      stroke="#fde047"
                      strokeWidth="3.2"
                      strokeDasharray="7 5"
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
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

            <rect
              x={visual.truckHit.x} y={visual.truckHit.y} width={visual.truckHit.w} height={visual.truckHit.h} rx="20"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('delivery_truck')}
              onMouseEnter={() => setHoveredZone('delivery_truck')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            {hasSellableStock && !isVisitMode && <CozyStatusBubble x={visual.truckHit.bx} y={visual.truckHit.by} type="harvest" product="coin" />}

            {!isVisitMode && regionMastery?.[currentRegion]?.isMastered && curIdx < ESSAY_TOWN_REGION_ORDER.length - 1 && !unlockedChains.includes(ESSAY_TOWN_REGION_ORDER[curIdx + 1]) && (
              <g className="cursor-pointer et-bob" data-et-interactive="true" transform="translate(560, 128)" onClick={() => onClickLockedZone?.(ESSAY_TOWN_REGION_ORDER[curIdx + 1])}>
                <rect x="-126" y="-22" width="252" height="44" rx="16" fill="#fde047" stroke={INK} strokeWidth="3" />
                <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill={INK}>Mở Vùng {curIdx + 2} ngay (+30 Xu)</text>
              </g>
            )}

            {/* Guided Tutorial Bouncing Pointer */}
            {!isVisitMode && tutorialTarget && (() => {
              let px = 0;
              let py = 0;
              let label = 'Bấm đây!';
              if (tutorialTarget === 'plot0' && visual.plots[0]) {
                px = visual.plots[0].bx;
                py = visual.plots[0].by - 48;
                label = 'Bấm ô ruộng!';
              } else if (tutorialTarget === 'factory' && visual.factories[0]) {
                px = visual.factories[0].bx;
                py = visual.factories[0].by - 44;
                label = 'Bấm nhà máy!';
              } else if (tutorialTarget === 'truck') {
                px = visual.truckHit.bx;
                py = visual.truckHit.by - 42;
                label = 'Xe giao hàng!';
              } else {
                return null;
              }
              return (
                <g transform={`translate(${px}, ${py})`} style={{ pointerEvents: 'none' }} data-testid="tutorial-map-pointer">
                  <g className="et-guide-bounce">
                    <rect x="-46" y="-34" width="92" height="22" rx="10" fill="#fde047" stroke={INK} strokeWidth="2.2" />
                    <text x="0" y="-19" textAnchor="middle" fontSize="10.5" fontWeight="900" fill={INK}>{label}</text>
                    <polygon points="-9,-10 9,-10 0,4" fill="#fde047" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
                  </g>
                </g>
              );
            })()}
          </g>
        )}
      </svg>
    </div>
  );
}
